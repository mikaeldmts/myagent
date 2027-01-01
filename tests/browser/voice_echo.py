"""Simulate speaker leakage in the waiting room, with the actual hold audio."""
from shutil import which
import os
from pathlib import Path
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
        window.recordings = 0
        window.MediaRecorder = class extends MediaRecorder {
          start(...args) { recordings++; super.start(...args) }
        }
        const now = Date.now.bind(Date)
        window.offset = 0
        Date.now = () => now() + offset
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
    replies = iter(['E aí', 'Obrigado.', 'E AÍ?', 'Quero falar com a Muza', 'Obrigada!', 'E ai!'])

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='muza', muza_pending=True)
            page.evaluate('window.leakMusic = true')
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING['pt'], command='@muza'))
        if body.get('voice') == 'transcribe':
            uploads.append(body['duration'])
            return route.fulfill(json=dict(text=next(replies)))
        if body:
            turns.append(body['messages'][-1]['content'])
            return route.fulfill(json=dict(**active, urgent=True))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    panel = page.locator('.vc-panel')
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute('data-music', 'on', timeout=10000)
    history = page.locator('#ot-history')
    action = panel.locator('.vc-action')
    hint = panel.locator('.vc-hint')
    sound = panel.locator('[data-call="sound"]')
    mic = panel.locator('[data-call="mic"]')
    expect(panel).to_have_attribute('data-mic', 'standby')
    page.wait_for_timeout(5500)
    # Reproduce a long wait with the phone speaker feeding the microphone.
    # Also inject loud bursts with sound off and after a fresh microphone.
    page.evaluate('offset += 105000')
    for toggle in [sound, sound, mic]:
        toggle.click()
        if toggle == mic:
            mic.click()
        expect(panel).to_have_attribute('data-mic', 'standby')
        assert page.evaluate('!tracks.at(-1).enabled')
        page.evaluate('testTurn(.65)')
        page.wait_for_timeout(2050)
    assert not uploads and not turns and page.evaluate('recordings === 0'), (uploads, turns)
    expect(panel).to_have_attribute('data-music', 'on')
    print('OK standby, 0 recordings, 0 uploads, 0 turns', flush=True)
    page.evaluate('window.leakMusic = false')
    active.update(muza_pending=False, messages=[dict(id=4, role='muza', content='Posso ajudar?')])
    expect(history).to_contain_text('Posso ajudar?', timeout=10000)

    def say():
        expect(panel).to_have_attribute('data-mic', 'input')
        assert page.evaluate('tracks.at(-1).enabled')
        page.wait_for_timeout(550)
        page.evaluate('testTurn(.65)')
        expect(panel).to_have_attribute('data-phase', 'hearing')

    def review(text):
        say()
        expect(action).to_have_attribute('data-option', 'confirm', timeout=7000)
        expect(hint).to_contain_text(text)
        expect(history).not_to_contain_text(text)

    review('E aí')
    if folder := os.getenv('CHAT_SHOTS'):
        page.screenshot(path=Path(folder)/'review-pt.png')
    panel.locator('.vc-discard').click()
    review('Obrigado.')
    # A timeout discards the preview and must never act like pressing Send.
    expect(action).to_have_attribute('data-option', 'record', timeout=18000)
    assert not turns
    review('E AÍ?')
    say()
    expect(history).to_contain_text('Quero falar com a Muza', timeout=7000)
    expect(action).to_have_attribute('data-option', 'record')
    assert turns == ['Quero falar com a Muza']
    review('Obrigada!')
    action.click()
    expect(history).to_contain_text('Obrigada!')
    expect(action).to_have_attribute('data-option', 'record')
    assert turns == ['Quero falar com a Muza', 'Obrigada!']
    review('E ai!')
    page.locator('[data-call="end"]').click()
    expect(history).not_to_contain_text('E ai!')
    assert len(uploads) == 6 and len(turns) == 2
    assert not errors, errors
    page.close()
    print('OK review, discard, timeout, next utterance, explicit send and hangup', flush=True)


def check_greeting(browser):
    """Interrupt Leak before the session exists, then reconnect on hold."""
    page = browser.new_page(locale='en', viewport=dict(width=1280, height=800))
    page.add_init_script(MEDIA + """
        window.voices = [{name: 'Male Enhanced', lang: 'en'}]
        const originalSpeak = speechSynthesis.speak
        speechSynthesis.speak = line => {
          originalSpeak(line)
          if (line.text.trim()) clearTimeout(window.utteranceTimer)
        }
    """)
    active, uploads, turns = {}, [], []

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='muza', muza_pending=True, agent_busy=True)
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING['en'], command='@muza'))
        if body.get('voice') == 'transcribe':
            uploads.append(body['duration'])
            return route.fulfill(json=dict(text='This came from the greeting' if len(uploads) == 1 else 'Thank you.'))
        if body:
            turns.append(body['messages'][-1]['content'])
            return route.fulfill(json=dict(**active, urgent=True))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    panel = page.locator('.vc-panel')
    action = panel.locator('.vc-action')
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute('data-phase', 'welcome', timeout=8000)
    page.wait_for_timeout(400)
    page.evaluate('testTurn(.75)')
    expect(action).to_have_attribute('data-option', 'confirm', timeout=8500)
    expect(panel.locator('.vc-hint')).to_contain_text('Did you say')
    expect(panel).to_have_attribute('data-mic', 'standby')
    page.context.set_offline(True)
    expect(panel).to_have_attribute('data-phase', 'reconnect')
    page.context.set_offline(False)
    expect(panel).to_have_attribute('data-mic', 'standby', timeout=8500)
    expect(action).to_have_attribute('data-option', 'speak')
    assert not turns and len(uploads) == 1
    action.click()
    page.wait_for_timeout(400)
    page.evaluate('testTurn(.6)')
    page.wait_for_timeout(900)
    assert not turns and len(uploads) == 1
    action.click()
    expect(action).to_have_attribute('data-option', 'speak', timeout=8500)
    assert turns == ['Thank you.'] and len(uploads) == 2
    page.locator('[data-call="end"]').click()
    assert page.evaluate("tracks.every(t => t.readyState === 'ended')")
    page.close()
    print('OK greeting interruption, reconnect and explicit send', flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser)
        check_greeting(browser)
        browser.close()
