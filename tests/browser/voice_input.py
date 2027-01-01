"""Exercise the real Web Audio graph and inspect the uploaded Opus recording.

Run against npm run preview. Needs Chromium and FFmpeg with the flite filter.
The voice is generated locally and the transcription endpoint is mocked.
"""
import base64
import math
import subprocess
from array import array
from shutil import which
from playwright.sync_api import expect, sync_playwright
from voice import MEDIA, GREETING


def speech():
    return base64.b64encode(subprocess.check_output([
        'ffmpeg', '-v', 'error', '-f', 'lavfi', '-i',
        'flite=text=Can I make an appointment for Friday morning:voice=slt',
        '-f', 'wav', '-'
    ])).decode()


def energy_at(samples, hz):
    step = math.tau * hz / 16000
    x = sum(s * math.cos(step * i) for i, s in enumerate(samples))
    y = sum(s * math.sin(step * i) for i, s in enumerate(samples))
    return 2 * math.hypot(x, y) / len(samples)


def check(browser):
    page = browser.new_page(locale='en-US', viewport=dict(width=390, height=844),
                            is_mobile=True, has_touch=True)
    errors, uploads, turns = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(MEDIA.replace(
        'window.testTurn =', 'window.sink = dest; window.testTurn =') + """
        window.voices = [{name:'Male', lang:'en-US'}]
        window.quickReply = true
        window.tone = (frequency, level, seconds) => {
          const osc = testCtx.createOscillator()
          osc.frequency.value = frequency
          const gain = testCtx.createGain()
          gain.gain.value = level
          osc.connect(gain).connect(sink)
          osc.start()
          osc.stop(testCtx.currentTime + seconds)
        }
        window.noise = seconds => {
          const buffer = testCtx.createBuffer(1, testCtx.sampleRate * seconds, testCtx.sampleRate)
          const data = buffer.getChannelData(0)
          let seed = 13
          for (let i = 0; i < data.length; i++) {
            seed = (seed * 16807) % 2147483647
            data[i] = (seed / 2147483647 - .5) * .16
          }
          const src = testCtx.createBufferSource()
          src.buffer = buffer
          src.connect(sink)
          src.start()
        }
    """)
    active = {}

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='leak', muza_pending=False)
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING['en']))
        if body.get('voice') == 'transcribe':
            uploads.append(base64.b64decode(body['audio']))
            return route.fulfill(json=dict(text='Appointment'))
        if body:
            turns.append(body['messages'][-1]['content'])
            return route.fulfill(json=dict(**active, urgent=True))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    panel = page.locator('.vc-panel')
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute('data-phase', 'listen', timeout=9000)
    page.wait_for_timeout(600)
    page.evaluate("tone(55, .065, 1.2)")
    page.wait_for_timeout(2900)
    print('55 Hz uploads', len(uploads), flush=True)
    expect(panel).to_have_attribute('data-phase', 'listen')
    page.wait_for_timeout(450)
    page.evaluate('noise(1.2)')
    page.wait_for_timeout(2900)
    print('Total noise-only uploads', len(uploads), flush=True)
    expect(panel).to_have_attribute('data-phase', 'listen')
    page.wait_for_timeout(450)
    before = len(uploads)
    await_voice = """async encoded => {
        const signal = await testCtx.decodeAudioData(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)).buffer)
        const data = signal.getChannelData(0)
        const rms = Math.sqrt(data.reduce((a, v) => a + v * v, 0) / data.length)
        const src = testCtx.createBufferSource()
        src.buffer = signal
        const level = testCtx.createGain()
        level.gain.value = .008 / rms
        src.connect(level).connect(sink)
        tone(55, .025, signal.duration)
        src.start()
    }"""
    page.evaluate(await_voice, speech())
    expect(panel).to_have_attribute('data-phase', 'hearing', timeout=3500)
    expect(panel).to_have_attribute('data-phase', 'sent', timeout=6500)
    assert len(uploads) == before + 1
    pcm = array('f', subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', '-', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'
    ], input=uploads[-1]))
    hum = energy_at(pcm, 55)
    rms = math.sqrt(sum(s*s for s in pcm) / len(pcm))
    print('Recorded 55 Hz amplitude and overall RMS', round(hum, 5), round(rms, 5), flush=True)
    assert hum < .002 and rms > .002
    assert turns == ['Appointment'] and not errors, (turns, errors)
    page.locator('[data-call="end"]').click()
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser)
        browser.close()
