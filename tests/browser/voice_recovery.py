"""Additional call lifecycle checks against the local production build."""
from shutil import which
from playwright.sync_api import expect, sync_playwright
from voice import MEDIA, GREETING


def check(browser, mobile):
    lang = 'en' if mobile else 'pt'
    page = browser.new_page(locale=lang, is_mobile=mobile, has_touch=mobile,
                            viewport=dict(width=360 if mobile else 1280, height=760),
                            color_scheme='light' if mobile else 'dark', reduced_motion='reduce')
    errors, uploads, turns, starts = [], [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(MEDIA + """
        window.voices = ['Male Enhanced','Female Neural'].map(name => ({name, lang}))
        window.quickReply = true
        const now = Date.now.bind(Date)
        window.offset = 0
        Date.now = () => now() + offset
    """)

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        urgent = dict(active=True, active_agent='muza', muza_pending=False)
        if body.get('voice') == 'start':
            starts.append(body)
            return route.fulfill(json=dict(**urgent, urgent=True, token='ABCD-EFGH',
                                 session=dict(expires=expires), reply=GREETING[lang], command='@muza'))
        if body.get('voice') == 'transcribe':
            uploads.append(body['audio'])
            if len(uploads) == 1:
                return route.abort('connectionreset')
            return route.fulfill(json=dict(text='Book a visit' if mobile else 'Marcar visita'))
        if body:
            turns.append(body['messages'])
            return route.fulfill(json=dict(**urgent, urgent=True, reply='OK!', agentRole='muza'))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=urgent if starts else {}))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    expires = page.evaluate('Date.now() + 3600000')
    panel = page.locator('.vc-panel')

    def phase(name):
        expect(panel).to_have_attribute('data-phase', name, timeout=10000)

    def click(key):
        page.locator(f'[data-call="{key}"]').click()

    click('start')
    phase('listen')
    expect(page.locator('[data-call="end"]')).to_be_in_viewport(ratio=1)
    if not mobile:
        assert page.locator('.ot-page').evaluate('el => getComputedStyle(el).backgroundColor') == 'rgb(0, 0, 0)'
    page.context.set_offline(True)
    phase('reconnect')
    page.context.set_offline(False)
    phase('listen')
    page.wait_for_timeout(600)
    page.evaluate('testTurn(.6)')
    expect(page.locator('#ot-history')).to_contain_text('Book a visit' if mobile else 'Marcar visita', timeout=11000)
    phase('listen')
    assert len(uploads) == 2 and uploads[0] == uploads[1]
    assert len(turns) == len(starts) == 1
    page.evaluate('offset += 46000')
    prompt = 'Are you still there?' if mobile else 'Você ainda está aí?'
    page.wait_for_function('text => calls.some(line => line[0] === text)', arg=prompt, timeout=4000)
    phase('listen')
    page.evaluate('offset += 3300000')
    page.wait_for_timeout(1800)
    assert page.evaluate('text => calls.filter(line => line[0] === text).length', prompt) == 1
    assert int(panel.locator('time').inner_text().split(':')[0]) >= 55
    page.evaluate('offset += 300000')
    expect(page.locator('.vc-hint')).to_contain_text('expired' if mobile else 'expirou')
    assert page.evaluate("tracks.every(t => t.readyState === 'ended')")
    click('type')
    expect(page.locator('#ot-input')).to_be_editable()
    click('end')
    summary = page.locator('.vc-summary')
    expect(summary).to_be_visible()
    page.locator('#ot-input').fill('Follow up')
    page.locator('#ot-send').click()
    expect(page.locator('#ot-input')).to_be_editable()
    assert len(turns) == 2
    assert all(message['content'] != summary.inner_text() for message in turns[-1])
    # Hang up while the permission prompt is still pending. A late stream must
    # be stopped and the old call must never post another start or speak.
    page.evaluate('''() => {
        const acquire = navigator.mediaDevices.getUserMedia
        navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
            window.grant = () => resolve(acquire())
        })
    }''')
    click('start')
    page.wait_for_function('typeof grant === "function"')
    click('end')
    count = page.evaluate('calls.length')
    page.evaluate('grant()')
    page.wait_for_timeout(1800)
    assert page.evaluate("tracks.length > 1 && tracks.every(t => t.readyState === 'ended')")
    assert page.evaluate('calls.length') == count and len(starts) == 1
    assert not errors, errors
    page.close()
    print('OK recovery', lang, flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser, True)
        check(browser, False)
        browser.close()
