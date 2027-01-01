"""Simulate speaker leakage in the waiting room, with the actual hold audio."""
from shutil import which
from playwright.sync_api import expect, sync_playwright
from voice import MEDIA, GREETING


def check(browser):
    page = browser.new_page(locale='pt-BR', is_mobile=True, has_touch=True,
                            viewport=dict(width=390, height=844))
    errors, uploads, turns = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Route the app's own output back to its microphone within one audio graph.
    media = MEDIA.replace('window.testCtx ||= new AudioContext()', 'window.callContext').replace(
        'const dest = ctx.createMediaStreamDestination()', 'const dest = window.loopback = ctx.createMediaStreamDestination()')
    page.add_init_script(media + """
        window.AudioContext = class extends AudioContext {
          constructor() { super(); window.callContext = this }
        }
        window.voices = [{name: 'Felipe', lang: 'pt-BR'}]
        window.quickReply = true
        const connect = AudioNode.prototype.connect
        AudioNode.prototype.connect = function(target, ...args) {
          if (window.leakMusic && target === this.context.destination) {
            const gain = this.context.createGain()
            gain.gain.value = 2
            connect.call(this, gain)
            gain.connect(window.loopback)
          }
          return connect.call(this, target, ...args)
        }
    """)
    active = {}

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='muza', muza_pending=True)
            page.evaluate('window.leakMusic = true')
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING['pt'], command='@muza'))
        if body.get('voice') == 'transcribe':
            uploads.append(body['duration'])
            return route.fulfill(json=dict(text=['E aí', 'E ai!', 'E AÍ?', 'Quero falar com a Muza'][min(3, len(uploads)-1)]))
        if body:
            turns.append(body['messages'][-1]['content'])
            return route.fulfill(json=dict(**active, urgent=True))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    panel = page.locator('.vc-panel')
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute('data-music', 'on', timeout=10000)
    page.wait_for_timeout(8000)
    print('Loopback uploads and chat', uploads, turns, flush=True)
    assert not errors, errors
    assert not uploads and not turns
    expect(panel).to_have_attribute('data-music', 'off')
    page.evaluate('window.leakMusic = false')
    # Restore music, then verify that a visitor can still speak over it.
    sound = page.locator('[data-call="sound"]')
    sound.click()
    sound.click()
    expect(panel).to_have_attribute('data-music', 'on')
    for i in range(4):
        expect(panel).to_have_attribute('data-mic', 'input')
        page.wait_for_timeout(650)
        page.evaluate('testTurn(.65)')
        expect(panel).to_have_attribute('data-phase', 'hearing')
        expect(panel).to_have_attribute('data-phase', 'waiting', timeout=7000)
        assert len(uploads) == i + 1
    assert turns == ['E aí', 'Quero falar com a Muza'], turns
    page.locator('[data-call="end"]').click()
    assert not errors, errors
    page.close()
    print('OK hold echo and duplicate transcripts', flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser)
        browser.close()
