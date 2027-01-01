"""Run against npm run preview. Chromium records a synthetic microphone through the
real Web Audio and MediaRecorder stack. Only the remote API and OS voices are mocked.
A second run simulates Safari's MP4 MediaRecorder container with a real fixture.
"""
import base64
import os
import json
import subprocess
from pathlib import Path
from shutil import which
from playwright.sync_api import expect, sync_playwright

GREETING = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import {greeting} from './shared/voice.js'; console.log(JSON.stringify(greeting))"
]))

MEDIA = """
localStorage.setItem('nb_ot_tutorial', 'done')
localStorage.setItem('nb_ot_audio', 'off')
const lang = navigator.language.startsWith('pt') ? 'pt' : 'en'
sessionStorage.setItem(lang==='pt'?'nb_ot_chat':'nb_ot_chat_en', JSON.stringify(
    Array.from({length: 26}, (_,i) => ({role:i%2?'assistant':'user', content:'Histórico ' + (i+1)}))))
window.calls = []
window.attempts = []
window.cancelled = 0
window.tracks = []
window.voices = []
window.primeCalls = 0
window.primeActivation = null
window.failOnce = null
window.micError = null
const synth = new EventTarget()
synth.paused = false
synth.speaking = false
synth.pending = false
synth.getVoices = () => voices
synth.speak = line => {
  if (!line.text?.trim()) {
    primeCalls++
    primeActivation = navigator.userActivation ? navigator.userActivation.isActive : null
    line.onstart?.()
    line.onend?.()
    return
  }
  if (window.blocked) {
    attempts.push([line.text, line.voice?.name, 'blocked'])
    return line.onerror?.({error:'not-allowed'})
  }
  if (window.failOnce && line.text === window.failOnce) {
    window.failOnce = null
    attempts.push([line.text, line.voice?.name, 'failed'])
    return line.onerror?.({error:'voice-unavailable'})
  }
  attempts.push([line.text, line.voice?.name, 'ok'])
  calls.push([line.text, line.voice?.name, line.lang])
  synth.speaking = true
  line.onstart()
  line.onboundary?.({name:"word",charIndex:0})
  window.utteranceTimer = setTimeout(() => {
    synth.speaking = false
    line.onend()
  }, line.voice?.name.includes('Female') && !window.quickReply ? 5000 : 180)
}
synth.cancel = () => { clearTimeout(utteranceTimer); synth.speaking = false; cancelled++ }
synth.resume = () => { synth.paused = false }
Object.defineProperty(window, 'speechSynthesis', {value:synth})
window.SpeechSynthesisUtterance = class { constructor(text) { this.text=text } }
navigator.mediaDevices.getUserMedia = async () => {
  if (window.denied) throw new DOMException('denied','NotAllowedError')
  if (window.micError) throw new DOMException('busy', window.micError)
  const ctx = window.testCtx ||= new AudioContext()
  const dest = ctx.createMediaStreamDestination()
  const track = dest.stream.getAudioTracks()[0]
  track.getSettings = () => ({echoCancellation:lang==='en'})
  tracks.push(track)
  window.testTurn = (seconds=.66) => {
    const osc = ctx.createOscillator()
    osc.connect(dest)
    osc.start()
    osc.stop(ctx.currentTime + seconds)
  }
  return dest.stream
}
"""


def observe_phases(page):
    page.evaluate("""() => {
        window.phases = []
        const panel = document.querySelector('.vc-panel')
        const note = () => {
            const p = panel.dataset.phase
            if (p && window.phases.at(-1) !== p) window.phases.push(p)
        }
        note()
        new MutationObserver(note).observe(panel, {attributes: true, attributeFilter: ['data-phase']})
    }""")


def check(browser, mobile):
    lang = "pt" if mobile else "en"
    page = browser.new_page(viewport={"width": 390 if mobile else 1366, "height": 844 if mobile else 768},
                            has_touch=mobile, is_mobile=mobile, locale=lang, color_scheme="dark" if mobile else "light")
    errors, audio, meta, messages = [], [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    urgent = {}
    waiting_text = "Mensagem na espera" if mobile else "Message while waiting"

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            urgent.update(active=True, active_agent='muza', muza_pending=True)
            return route.fulfill(json={**urgent, "urgent": True, "command": "@muza", "token": "ABCD-EFGH",
                                       "session": {"signature": "mock"}, "command_message_id": 3,
                                       "reply": GREETING[lang], "reply_message_id": 2, "agentRole": "leak"})
        if body.get('voice') == 'transcribe':
            assert body['urgent_token'] == 'ABCD-EFGH' and body['session']['signature'] == 'mock'
            meta.append({"mime": body.get('mime'), "duration": body.get('duration')})
            audio.append(base64.b64decode(body['audio']))
            if len(audio) == 2:
                return route.fulfill(status=422, json={"error": "retry", "code": "speech"})
            if len(audio) == 3:
                return route.fulfill(json={"text": waiting_text})
            return route.fulfill(json={"text": "Olá, tudo bem?"})
        if body:
            messages.append(body['messages'][-1])
            return route.fulfill(json={**urgent, "urgent": True, "reply": ""})
        route.fulfill(json={"enabled": True, "adminExists": True, "urgent": urgent})

    def shot(name):
        if folder := os.getenv("CHAT_SHOTS"):
            page.screenshot(path=Path(folder)/f"call-{lang}-{name}.png")

    def btn(key):
        return page.locator(f'[data-call="{key}"]')

    def phase(key):
        expect(panel).to_have_attribute("data-phase", key, timeout=10000)

    page.route("**/api/**", api)
    page.add_init_script(MEDIA)
    page.goto("http://localhost:4173")
    panel = page.locator('.vc-panel')
    stage = page.locator('#ot-agent')
    expect(btn('start')).to_be_visible()
    observe_phases(page)
    assert page.evaluate('tracks.length') == 0
    shot('before')
    btn('start').click()
    assert page.evaluate('primeCalls === 1 && primeActivation === true')
    phase('ring')
    page.evaluate("""() => {
        window.voices = ['Female Neural','Male Enhanced'].map(name => ({name,lang:navigator.language}))
        speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    }""")
    shot('ring')
    phase('welcome')
    expect(stage).to_have_attribute('data-agent','leak')
    phase('waiting')
    # Before pickup, only an explicit recording may reach transcription.
    expect(panel).to_have_attribute('data-mic', 'standby')
    expect(panel.locator('.vc-hint')).to_contain_text('Falar agora' if mobile else 'Speak now')
    expect(panel).to_have_attribute('data-music', 'on')
    assert page.evaluate('calls.every(c => c[1] === "Male Enhanced") && calls.length > 1')
    btn('sound').click()
    expect(btn('sound')).to_have_attribute('aria-pressed','false')
    expect(panel).to_have_attribute('data-music', 'off')
    btn('sound').click()
    expect(panel).to_have_attribute('data-music', 'on')
    expect(page.locator('#ot-history')).to_contain_text(GREETING[lang])
    assert page.evaluate("calls.length") == 4
    shot('wait')
    hello = "**Olá**, sou a Muza! 🌿" if mobile else "**Hi**, it’s Muza! 🌿"
    urgent.update(muza_pending=False, messages=[{"id": 4, "role": "mikael", "content": hello}])
    phase('talking')
    expect(stage).to_have_attribute('data-agent','muza')
    expect(panel).to_have_attribute('data-music', 'off')
    expect(panel).to_have_attribute('data-mic', 'output')
    expect(page.locator('.vc-copy mark')).to_contain_text(hello.split('!')[0])
    assert page.evaluate("attempts.some(a => a[2] === 'ok' && a[1] === 'Female Neural' && !a[0].includes('*'))")
    page.wait_for_function('''() => {
        const list = document.querySelector('#ot-messages')
        return list.scrollHeight - list.clientHeight - list.scrollTop < 2
    }''')
    page.wait_for_timeout(430)
    shot('muza')
    btn('cc').click()
    expect(page.locator('.vc-copy')).to_be_hidden()
    btn('cc').click()
    if mobile:
        # The mobile mock has no echo cancellation, so nothing may be captured while Muza speaks.
        page.evaluate("testTurn(.4)")
        page.wait_for_timeout(800)
        assert not audio
        phase('talking')
        expect(panel).to_have_attribute('data-mic', 'output')
        page.locator('.vc-action').click()
    else:
        page.evaluate("testTurn(.9)")
        expect(panel).to_have_attribute('data-phase', 'hearing', timeout=800)
        assert page.evaluate('!speechSynthesis.speaking')
        expect(page.locator('#ot-history')).to_contain_text("Olá, tudo bem?", timeout=6000)
        assert len(audio) == 1 and len(messages) == 1
    phase('listen')
    expect(panel).to_have_attribute('data-mic', 'input')
    assert page.evaluate("cancelled > 0")
    assert len(audio) == (0 if mobile else 1)
    btn('mic').click()
    phase('muted')
    assert page.evaluate("tracks.every(t => t.readyState === 'ended')")
    btn('mic').click()
    phase('listen')
    if mobile:
        page.wait_for_timeout(550)
        page.evaluate("testTurn()")
        expect(page.locator('#ot-history')).to_contain_text("Olá, tudo bem?", timeout=9000)
    assert messages == [{"role":"user","content":"Olá, tudo bem?"}]
    assert len(audio) == 1 and audio[0][:4] == b'\x1aE\xdf\xa3' and len(audio[0]) < 2500000
    assert meta[0]['mime'] == 'audio/webm' and meta[0]['duration'] >= 0.2
    page.wait_for_function("phases.includes('hearing') && phases.includes('transcribe') && phases.includes('sent')")
    phase('listen')
    page.wait_for_timeout(600)
    page.evaluate("testTurn()")
    expect(page.locator('.vc-action')).to_have_attribute('data-option','retry',timeout=8000)
    expect(page.locator('.vc-hint')).to_contain_text("Não ouvi" if mobile else "didn’t hear")
    assert len(audio) == 2 and len(messages) == 1
    page.locator('.vc-action').click()
    phase('listen')
    # A second response arrives together with @leak and Leak's reply.
    # One utterance fails with a voice error; the fallback must keep the queue alive.
    page.evaluate("window.quickReply=true; window.failOnce='Estou de volta.'")
    urgent.update(active_agent='leak', messages=[
        {"id": 7, "role":"mikael","content":"OK!"},
        {"id": 8, "role":"mikael","content":"@leak","kind":"comando"},
        {"id": 9, "role":"leak","content":"Estou de volta."}])
    expect(stage).to_have_attribute('data-agent','leak',timeout=8000)
    page.wait_for_function("attempts.some(a=>a[0]==='Estou de volta.' && a[2]==='ok')")
    assert page.evaluate("attempts.some(a=>a[0]==='Estou de volta.' && a[1]==='Male Enhanced' && a[2]==='failed')")
    assert page.evaluate("attempts.some(a=>a[0]==='Estou de volta.' && !a[1] && a[2]==='ok')")
    assert page.evaluate("calls.some(c=>c[0]==='OK!' && c[1]==='Female Neural')")
    assert page.evaluate("calls.every(c=>!c[0].includes('@'))")
    phase('listen')
    # After Muza has spoken once, later waits (Muza or Mikael) stay silent.
    urgent.update(active_agent='muza', muza_pending=True, needs_mikael=True, messages=[])
    phase('mikael')
    expect(panel).to_have_attribute('data-music', 'off')
    urgent.update(active_agent='muza', muza_pending=True, needs_mikael=False)
    phase('waiting')
    expect(panel).to_have_attribute('data-music', 'off')
    # The visitor can still speak while Muza is pending, and the turn enters the thread.
    expect(panel).to_have_attribute('data-mic', 'input')
    page.wait_for_timeout(550)
    page.evaluate("testTurn(.5)")
    expect(page.locator('#ot-history')).to_contain_text(waiting_text, timeout=9000)
    phase('waiting')
    expect(panel).to_have_attribute('data-mic', 'input')
    urgent.update(active_agent='leak', muza_pending=False, needs_mikael=False)
    phase('listen')
    page.evaluate('''() => {
        Object.defineProperty(document, 'hidden', {value:true, configurable:true})
        document.dispatchEvent(new Event('visibilitychange'))
    }''')
    phase('paused')
    assert page.evaluate("tracks.every(t=>t.readyState==='ended')")
    page.evaluate("delete document.hidden")
    page.locator('.vc-action').click()
    phase('listen')
    expect(panel).to_have_attribute('data-music', 'off')
    btn('type').click()
    if mobile:
        page.set_viewport_size({"width": 320, "height": 380})
        expect(btn('end')).to_be_in_viewport(ratio=1)
        expect(page.locator('#ot-input')).to_be_in_viewport(ratio=1)
        page.set_viewport_size({"width": 390, "height": 844})
    expect(page.locator('#ot-input')).to_be_visible()
    assert page.evaluate("tracks.every(t=>t.readyState==='ended')")
    btn('type').click()
    phase('listen')
    btn('end').click()
    expect(panel).to_be_hidden()
    expect(page.locator('#ot-input')).to_be_visible()
    expect(page.locator('#ot-history')).to_contain_text("Estou de volta.")
    summary = page.locator('.vc-summary')
    expect(summary).to_contain_text(waiting_text)
    expect(summary).to_contain_text("Estou de volta.")
    assert '@muza' not in summary.inner_text()
    assert page.evaluate("tracks.every(t=>t.readyState==='ended')")
    urgent.clear()
    page.evaluate("window.denied=true; window.voices=[]; window.calls=[]; window.attempts=[]")
    btn('start').click()
    phase('waiting')
    expect(panel).to_have_attribute('data-music', 'on')
    page.wait_for_function("calls.length > 1")
    assert page.evaluate("calls.every(c => !c[1] && c[2].toLowerCase().startsWith('%s'))" % lang)
    expect(page.locator('.vc-hint')).to_contain_text("Microfone" if mobile else "Microphone")
    btn('type').click()
    expect(page.locator('#ot-input')).to_be_in_viewport(ratio=1)
    shot('denied')
    btn('end').click()
    # Microphone busy by another app must also explain and keep the call usable.
    page.evaluate("window.denied=false; window.micError='NotReadableError'")
    btn('start').click()
    phase('waiting')
    expect(page.locator('.vc-hint')).to_contain_text("ocupado" if mobile else "in use")
    btn('type').click()
    expect(page.locator('#ot-input')).to_be_in_viewport(ratio=1)
    btn('end').click()
    page.evaluate('window.micError=null; window.blocked=true')
    btn('start').click()
    phase('waiting')
    expect(panel).to_have_attribute('data-music', 'on')
    expect(page.locator('.vc-hint')).to_contain_text('Som' if mobile else 'Audio')
    expect(page.locator('.vc-copy')).to_have_text(GREETING[lang])
    page.evaluate('window.blocked=false')
    btn('sound').click()
    btn('sound').click()
    phase('talking')
    btn('end').click()
    assert page.evaluate("tracks.every(t=>t.readyState==='ended')")
    assert not errors, errors
    page.close()
    print('OK', lang, flush=True)


def check_safari_mp4(browser):
    """Simulated iPhone Safari recorder: MediaRecorder emits a real MP4/AAC fixture.
    Web Audio capture, voice detection and the upload path are real in Chromium."""
    mp4 = base64.b64encode(Path('tests/fixtures/turn.mp4').read_bytes()).decode()
    safari = """
window.__safari = true
const MP4 = '%s'
class SafariRecorder {
  static isTypeSupported(type) { return /mp4|m4a/.test(type) }
  constructor(stream, opts) {
    this.stream = stream
    this.mimeType = (opts && opts.mimeType) || 'audio/mp4'
    this.state = 'inactive'
  }
  start() { this.state = 'recording' }
  stop() {
    if (this.state !== 'recording') return
    this.state = 'inactive'
    const bin = atob(MP4)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    setTimeout(() => {
      this.ondataavailable?.({data: new Blob([bytes], {type: 'audio/mp4'})})
      this.onstop?.()
    }, 0)
  }
}
Object.defineProperty(window, 'MediaRecorder', {value: SafariRecorder, configurable: true})
""" % mp4
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True,
                            locale="pt", color_scheme="dark")
    errors, audio, meta, messages = [], [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    urgent = {}

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            urgent.update(active=True, active_agent='muza', muza_pending=True)
            return route.fulfill(json={**urgent, "urgent": True, "command": "@muza", "token": "ABCD-EFGH",
                                       "session": {"signature": "mock"}, "command_message_id": 3,
                                       "reply": GREETING['pt'], "reply_message_id": 2, "agentRole": "leak"})
        if body.get('voice') == 'transcribe':
            meta.append({"mime": body.get('mime'), "duration": body.get('duration')})
            audio.append(base64.b64decode(body['audio']))
            return route.fulfill(json={"text": "Teste Safari"})
        if body:
            messages.append(body['messages'][-1])
            return route.fulfill(json={**urgent, "urgent": True, "reply": ""})
        route.fulfill(json={"enabled": True, "adminExists": True, "urgent": urgent})

    page.route("**/api/**", api)
    page.add_init_script(MEDIA)
    page.add_init_script(safari)
    page.goto("http://localhost:4173")
    panel = page.locator('.vc-panel')
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute("data-phase", "waiting", timeout=12000)
    expect(panel).to_have_attribute("data-mic", "standby")
    panel.locator('.vc-action[data-option="speak"]').click()
    page.wait_for_timeout(550)
    page.evaluate("testTurn(.6)")
    page.wait_for_timeout(900)
    panel.locator('.vc-action[data-option="submit"]').click()
    expect(page.locator('#ot-history')).to_contain_text("Teste Safari", timeout=10000)
    assert messages == [{"role": "user", "content": "Teste Safari"}]
    assert len(audio) == 1 and audio[0][4:8] == b'ftyp'
    assert meta[0]['mime'] == 'audio/mp4' and meta[0]['duration'] >= 0.2
    assert not errors, errors
    page.close()
    print('OK safari-mp4', flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser, True)
        check(browser, False)
        check_safari_mp4(browser)
        browser.close()
