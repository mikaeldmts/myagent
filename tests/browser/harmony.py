"""Run after npm run build and npm run preview. Only the API, mic and OS voices
are fixtures. Probe the synthesized signal at the real Chromium destination.
"""
from itertools import product
from shutil import which

from playwright.sync_api import expect, sync_playwright
from voice import GREETING, MEDIA

PROBE = """
sessionStorage.clear()
window.outputs = []
window.created = 0
window.AudioContext = class extends AudioContext {
  constructor(...args) { super(...args); created++ }
  createGain() {
    const bus = super.createGain()
    const connect = bus.connect.bind(bus)
    bus.connect = (target, ...args) => {
      if (target === this.destination) {
        const meter = this.createAnalyser()
        connect(meter)
        outputs.push({bus, meter, notes:[]})
      }
      return connect(target, ...args)
    }
    return bus
  }
  createOscillator() {
    const osc = super.createOscillator()
    const start = osc.start.bind(osc)
    osc.start = (...args) => {
      if (osc.type === 'custom') {
        const output = outputs.find(o => o.bus.context === this)
        output.notes.push(Math.round(69 + 12 * Math.log2(osc.frequency.value / 440)))
      }
      return start(...args)
    }
    return osc
  }
}
window.peak = () => {
  const samples = new Float32Array(2048)
  current.meter.getFloatTimeDomainData(samples)
  return Math.max(...samples.map(Math.abs))
}
window.voices = ['Female Neural', 'Male Enhanced'].map(name => ({name, lang:navigator.language}))
"""


def check(browser, mobile, lang, theme):
    size = (390, 844) if mobile else (1366, 768)
    page = browser.new_page(viewport=dict(zip(['width', 'height'], size)),
                            has_touch=mobile, is_mobile=mobile, locale=lang, color_scheme=theme)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(MEDIA.replace("localStorage.setItem('nb_ot_audio', 'off')", "") + PROBE)
    urgent = {}
    responses = []

    def api(route):
        body = route.request.post_data_json if route.request.method == "POST" else {}
        if body.get("voice") == "start":
            urgent.update(active=True, active_agent="muza", muza_pending=True)
            return route.fulfill(json=dict(**urgent, urgent=True, command="@muza", token="ABCD-EFGH",
                                          session=dict(signature="mock"), reply=GREETING[lang], agentRole="leak"))
        if body:
            status, data = responses.pop()
            if data.get('active_agent'):
                urgent.update(active=True, active_agent=data['active_agent'])
            return route.fulfill(status=status, json=data)
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=urgent))

    page.route("**/api/**", api)
    page.goto("http://localhost:4173")
    toggle = page.locator("#ot-audio-toggle")
    volume = page.locator("#ot-volume")
    stage = page.locator("#ot-agent")
    panel = page.locator(".vc-panel")
    field = page.locator("#ot-input")
    expect(toggle).to_have_accessible_name("Desativar sons harmônicos" if lang == 'pt' else "Turn off harmonic sounds")
    expect(volume).to_have_accessible_name("Volume dos sons harmônicos" if lang == 'pt' else "Harmonic sound volume")
    expect(volume).to_have_value('24')
    expect(page.locator('html')).to_have_attribute('data-theme', theme)
    expect(page.locator('.boot')).to_have_count(0)
    if theme == "dark":
        expect(page.locator(".ot-page")).to_have_css("background-color", "rgb(0, 0, 0)")
    assert page.evaluate("document.querySelector('.ot-rail').scrollWidth <= innerWidth")
    # A handoff from polling and a scripted event must never unlock sound.
    page.evaluate("window.dispatchEvent(new Event('pointerup'))")
    urgent.update(active=True, active_agent="muza")
    expect(stage).to_have_attribute("data-agent", "muza", timeout=6500)
    assert page.evaluate("created") == 0
    urgent.clear()
    toggle.tap() if mobile else toggle.click()
    assert page.evaluate("created") == 0
    page.reload()
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    toggle.press('Space')
    expect(toggle).to_have_attribute('aria-pressed', 'true')
    page.wait_for_function("outputs.length && (window.current = outputs.at(-1)) && peak() > .001")
    assert page.evaluate("current.notes.length") == 8
    page.keyboard.press("Tab")
    expect(volume).to_be_focused()
    volume.press("Home")
    expect(volume).to_have_value('0')
    page.wait_for_function("current.bus.context.state === 'closed'")
    volume.press("End")
    expect(volume).to_have_value('100')
    page.wait_for_function("(window.current = outputs.at(-1)) && current.bus.gain.value > .99 && peak() > .003")
    page.reload()
    expect(volume).to_have_value("100")
    expect(page.locator(".boot")).to_have_count(0)
    assert page.evaluate("created") == 0
    field.tap() if mobile else field.click()
    page.wait_for_function("outputs.length && (window.current = outputs[0]) && peak() > .001")
    page.wait_for_timeout(1900)
    peaks = page.evaluate("""async () => {
        const values = []
        for(let i=0;i<15;i++) {
          await new Promise(resolve => setTimeout(resolve,100))
          values.push(peak())
        }
        return values
    }""")
    assert .001 < min(peaks) < max(peaks) < .1, peaks
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_function("peak() < .00001")
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_function("peak() > .002")

    def send(data, status=200):
        field.fill('Oi')
        responses.append((status, data))
        with page.expect_response("**/api/ai"):
            field.press('Enter')

    send(dict(reply="A resposta do Leak. " * 12))
    expect(stage).to_have_attribute("data-state", "speaking")
    expect(stage).to_have_attribute("data-state", "idle")
    assert page.evaluate("current.notes.slice(-9)") == [57, 64, 69, 62, 66, 71, 66, 62, 57]
    send(dict(error="Oops"), 503)
    expect(page.locator(".overthinker-error")).to_be_visible()
    assert page.evaluate("current.notes.slice(-3)") == [59, 54, 50]
    for key, other, notes in [('muza', 'leak', [69, 62, 62, 57, 54]), ('leak', 'muza', [54, 62, 62, 69, 76])]:
        send(dict(active_agent=key, urgent=True, command='@' + key, agentRole=other))
        expect(stage).to_have_attribute('data-agent', key)
        assert page.evaluate("current.notes.slice(-5)") == notes
    urgent.clear()
    send(dict(urgent=True, closed=True))
    expect(stage).to_have_attribute("data-state", "done")
    assert page.evaluate("current.notes.slice(-4)") == [69, 66, 57, 50]
    page.locator('#ot-reset').click()
    page.wait_for_function("(window.current = outputs.at(-1)) && current.bus.context.state === 'running' && peak() > .0001")
    assert page.evaluate("current.notes.slice(-4)") == [69, 66, 57, 50]
    page.locator('[data-call="start"]').click()
    expect(panel).to_have_attribute("data-phase", "waiting", timeout=12000)
    expect(panel).to_have_attribute("data-music", "on")
    expect(volume).to_be_in_viewport()
    assert page.evaluate("current.bus.gain.value < .00001 && peak() < .00001")
    urgent.update(muza_pending=False, messages=[dict(id=50, role='muza', content='Hello!')])
    expect(panel).to_have_attribute("data-phase", "talking", timeout=6500)
    expect(panel).to_have_attribute("data-music", "off")
    assert page.evaluate("peak() < .00001")
    page.locator('.vc-action[data-option=cut]').click()
    expect(panel).to_have_attribute("data-phase", "listen")
    page.wait_for_function("current.bus.gain.value > .13 && current.bus.gain.value < .15 && peak() > .0001")
    page.wait_for_timeout(1100)
    page.evaluate("testTurn(3)")
    expect(panel).to_have_attribute("data-phase", "hearing")
    page.wait_for_function("peak() < .00001", timeout=1100)
    page.locator('[data-call="end"]').click()
    page.wait_for_function("current.bus.gain.value > .99 && peak() > .002")
    toggle.click()
    page.wait_for_function("current.bus.context.state === 'closed'")
    assert not errors, errors
    page.close()
    print("OK", size, lang, theme, flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        for args in product([False, True], ['pt', 'en'], ['dark', 'light']):
            check(browser, *args)
        browser.close()
