"""Manual turns, audio route loss and native recorder fallback."""
import json
import os
import subprocess
from pathlib import Path
from shutil import which
from playwright.sync_api import expect, sync_playwright
from voice import MEDIA, GREETING


def check(browser, mobile):
    lang = 'pt' if mobile else 'en'
    page = browser.new_page(locale=lang, viewport=dict(width=390 if mobile else 1280,
                                                        height=844 if mobile else 720),
                            is_mobile=mobile, has_touch=mobile,
                            color_scheme='light' if mobile else 'dark')
    errors, uploads, turns = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(MEDIA + """
        window.voices = [{name:'Male', lang:navigator.language}]
        window.quickReply = true
        window.filtered = []
        window.nativeRecordings = 0
        const NativeRecorder = window.MediaRecorder
        window.MediaRecorder = class extends NativeRecorder {
          constructor(stream, options) {
            const track = stream.getAudioTracks()[0]
            if (tracks.includes(track)) nativeRecordings++
            else {
              filtered.push(track)
              if (lang === 'en') throw new DOMException('device only', 'NotSupportedError')
            }
            super(stream, options)
          }
        }
    """)
    active = {}

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='muza', muza_pending=True)
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING[lang], command='@muza'))
        if body.get('voice') == 'transcribe':
            # Exercise the same byte and duration checks used in production.
            validation = subprocess.check_output(['node', '--input-type=module', '-e', '''
                import { inspectAudio } from './api/_lib/audio.js'
                import { readFileSync } from 'node:fs'
                const { audio, duration, mime } = JSON.parse(readFileSync(0, 'utf8'))
                const result = inspectAudio(audio, duration, mime)
                console.log(result.ok ? 'ok' : result.code)
            '''], input=json.dumps(body), text=True)
            assert validation.strip() == 'ok', validation
            uploads.append(body['duration'])
            return route.fulfill(json=dict(text='Manual'))
        if body:
            turns.append(body['messages'][-1]['content'])
            return route.fulfill(json=dict(**active, urgent=True))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    def shot(name):
        if folder := os.getenv("CHAT_SHOTS"):
            page.screenshot(path=Path(folder)/f"manual-{lang}-{name}.png")

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    panel = page.locator('.vc-panel')
    action = page.locator('.vc-action')
    cancel = page.locator('.vc-discard')
    page.locator('[data-call="start"]').click()
    expect(action).to_have_attribute('data-option', 'speak', timeout=10000)
    expect(panel).to_have_attribute('data-music', 'on')
    shot('wait')
    action.click()
    expect(panel).to_have_attribute('data-phase', 'recording')
    expect(panel).to_have_attribute('data-music', 'off')
    expect(action).to_have_attribute('data-option', 'submit')
    page.wait_for_timeout(400)
    page.evaluate('testTurn(.6)')
    page.wait_for_timeout(2500)
    assert not uploads
    shot('record')
    if mobile:
        page.set_viewport_size(dict(width=320, height=380))
        expect(cancel).to_be_in_viewport(ratio=1)
        expect(action).to_be_in_viewport(ratio=1)
        expect(page.locator('[data-call="end"]')).to_be_in_viewport(ratio=1)
        page.set_viewport_size(dict(width=390, height=844))
    cancel.click()
    expect(action).to_have_attribute('data-option', 'speak')
    assert not uploads
    page.evaluate("""() => {
        const track = tracks.at(-1)
        Object.defineProperty(track, 'muted', {value:true})
        track.dispatchEvent(new Event('mute'))
    }""")
    page.wait_for_function("tracks.length === 2 && tracks[0].readyState === 'ended'", timeout=6000)
    expect(action).to_have_attribute('data-option', 'speak')
    action.click()
    page.wait_for_timeout(450)
    page.evaluate('testTurn(.55)')
    page.wait_for_timeout(1950)
    if mobile:
        expect(panel).to_have_attribute('data-phase', 'recorded', timeout=26000)
        expect(panel).to_have_attribute('data-mic', 'off')
        shot('ready')
        assert page.evaluate("[...filtered,...tracks].every(t=>t.readyState==='ended')")
    assert not uploads
    action.click()
    expect(page.locator('#ot-history')).to_contain_text('Manual', timeout=6000)
    # The local bubble appears before the POST completes.
    expect(action).to_have_attribute('data-option', 'speak')
    assert len(uploads) == 1 and turns == ['Manual'], (uploads, turns)
    if mobile:
        assert 24 <= uploads[0] <= 26
    else:
        assert page.evaluate('nativeRecordings > 0')
    action.click()
    page.wait_for_timeout(450)
    page.evaluate('testTurn(.4)')
    page.wait_for_timeout(500)
    page.locator('[data-call="type"]').click()
    expect(page.locator('#ot-input')).to_be_visible()
    page.locator('[data-call="end"]').click()
    assert page.evaluate("filtered.length && [...filtered,...tracks].every(t=>t.readyState==='ended')")
    assert len(uploads) == 1 and not errors, (uploads, errors)
    page.close()
    print('OK manual', lang, flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser, False)
        check(browser, True)
        browser.close()
