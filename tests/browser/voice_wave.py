"""Regression: loud microphone input must not push the stage SVG out of view."""
from shutil import which
from playwright.sync_api import expect, sync_playwright
from voice import MEDIA, GREETING


def check(browser, mobile):
    page = browser.new_page(locale='pt-BR', is_mobile=mobile, has_touch=mobile,
                            viewport=dict(width=390 if mobile else 1366, height=844 if mobile else 768),
                            color_scheme='light' if mobile else 'dark')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(MEDIA + "window.voices = [{name:'Felipe', lang:'pt-BR'}]")
    active = {}

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('voice') == 'start':
            active.update(active=True, active_agent='muza' if mobile else 'leak', muza_pending=False)
            return route.fulfill(json=dict(**active, urgent=True, token='ABCD-EFGH',
                                 session=dict(signature='mock'), reply=GREETING['pt']))
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=active))

    page.route('**/api/**', api)
    page.goto('http://localhost:4173')
    page.locator('[data-call="start"]').click()
    panel = page.locator('.vc-panel')
    expect(panel).to_have_attribute('data-phase', 'listen', timeout=10000)
    page.wait_for_timeout(1200)
    page.evaluate('testTurn(5)')
    expect(panel).to_have_attribute('data-phase', 'hearing')
    stats = page.evaluate("""async () => {
        const stage = document.querySelector('.ot-waves')
        const svg = stage.querySelector('.ot-line-' + stage.parentElement.dataset.agent)
        const stroke = svg.querySelector('.ot-line-stroke')
        let drift = 0, visible = 1
        const start = performance.now()
        while (performance.now() - start < 2200) {
            await new Promise(requestAnimationFrame)
            const box = stage.getBoundingClientRect()
            const line = svg.getBoundingClientRect()
            const path = stroke.getBoundingClientRect()
            drift = Math.max(drift, Math.abs(line.top + line.height / 2 - box.top - box.height / 2))
            visible = Math.min(visible, Math.max(0, Math.min(path.bottom, box.bottom) -
                Math.max(path.top, box.top)) / path.height)
        }
        return {drift, visible}
    }""")
    print('mobile' if mobile else 'desktop', stats, flush=True)
    assert stats['drift'] < 1 and stats['visible'] > .95
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    path = page.locator('.ot-waves .ot-line:visible path')
    still = path.get_attribute('d')
    page.wait_for_timeout(350)
    assert path.get_attribute('d') == still
    page.locator('[data-call="end"]').click()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check(browser, True)
        check(browser, False)
        browser.close()
