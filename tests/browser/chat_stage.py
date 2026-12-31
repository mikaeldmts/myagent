"""Com npm run preview ativo, rode python3 tests/browser/chat_stage.py.
As rotas são simuladas. CHAT_SHOTS permite salvar capturas em um diretório existente.
"""
import os
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright


def check_layout(page):
    expect(page.locator("#ot-send")).to_be_in_viewport(ratio=1)
    assert page.evaluate("""() => {
        const history = document.querySelector('#ot-messages')
        const input = document.querySelector('#ot-input').getBoundingClientRect()
        const rail = document.querySelector('.ot-rail')
        return scrollY === 0 && document.documentElement.scrollHeight <= innerHeight &&
            input.bottom <= visualViewport.height + visualViewport.offsetTop + 1 &&
            history.getBoundingClientRect().bottom <= input.top &&
            history.clientHeight > 40 && history.scrollWidth === history.clientWidth &&
            rail.scrollWidth <= rail.clientWidth
    }""")


def check(browser, width, height, lang):
    mobile = width < 640
    page = browser.new_page(
        viewport={"width": width, "height": height}, is_mobile=mobile,
        has_touch=mobile, color_scheme="dark", locale=lang,
    )
    errors, posts = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    urgent = {}

    def route_api(route):
        if route.request.url.endswith("/api/ai"):
            posts.append(route)
        elif "urgent=" in route.request.url:
            route.fulfill(json={"urgent": urgent})
        else:
            route.fulfill(json={"adminExists": True, "enabled": True})

    def shot(key):
        if folder := os.getenv("CHAT_SHOTS"):
            page.screenshot(path=Path(folder) / f"{width}-{key}.png")

    page.route("**/api/**", route_api)
    page.add_init_script("""
        localStorage.setItem('nb_ot_tutorial', 'done')
        localStorage.setItem('nb_ot_audio', 'off')
        const messages = Array.from({length: 14}, (_, i) => [
            {role:'user', content: 'Mensagem ' + i},
            {role:'assistant', content: 'Um texto longo. '.repeat(26) + 'x'.repeat(180)}
        ]).flat()
        sessionStorage.setItem('nb_ot_chat' + (navigator.language === 'en' ? '_en' : ''), JSON.stringify(messages))
    """)
    page.goto("http://localhost:4173/")
    def at_end():
        page.wait_for_function('''() => {
            const list = document.querySelector('#ot-messages')
            const last = document.querySelector('#ot-history > :last-child')
            return last && list.scrollHeight - list.scrollTop - list.clientHeight <= 1 &&
                last.getBoundingClientRect().bottom <= document.querySelector('.ot-dock').getBoundingClientRect().top - 14
        }''', timeout=3500)

    stage = page.locator("#ot-agent")
    waves = stage.locator(".ot-waves")
    field = page.locator("#ot-input")
    history = page.locator("#ot-messages")
    status = stage.locator(".ot-presence span")
    expect(stage).to_have_attribute("data-agent", "leak")
    expect(status).to_have_text("Ouvindo" if mobile else "Listening")
    expect(page.locator(".boot")).to_have_count(0)
    page.evaluate("document.fonts.ready")
    ratio = stage.bounding_box()["height"] / height
    assert (0.32 <= ratio <= 0.38) if mobile else (0.38 <= ratio <= 0.45)
    check_layout(page)
    assert history.evaluate("n => n.scrollTop > 1000")
    at_end()
    field.fill("@muza")
    if mobile:
        waves.tap()
    else:
        waves.hover()
    page.wait_for_function("""() => +document.querySelector(
        '.ot-waves .ot-line-leak .ot-line-spark').getAttribute('stroke-opacity') > 0""")
    expect(stage).to_have_attribute("data-agent", "leak")
    expect(field).to_be_focused()
    expect(page.locator("#ot-history > *")).to_have_count(28)
    assert not posts
    field.press("Enter")
    expect(stage).to_have_attribute("data-state", "thinking")
    expect(status).to_have_text("Pensando" if mobile else "Thinking")
    assert len(posts) == 1
    posts.pop().fulfill(json={"reply": "Posso ajudar com isso. " * 32})
    expect(stage).to_have_attribute("data-state", "speaking")
    expect(page.locator("[data-type]")).not_to_be_empty()
    page.wait_for_function("document.querySelector('[data-type]').textContent.length > 260")
    at_end()
    history.evaluate("n => n.scrollTop = 400")
    expect(stage).to_have_attribute("data-state", "idle", timeout=10000)
    assert history.evaluate("n => n.scrollTop === 400")
    check_layout(page)
    field.fill("Chame a Muza, por favor.")
    field.press("Enter")
    expect(stage).to_have_attribute("data-state", "thinking")
    at_end()
    urgent.update(active=True, active_agent="muza", muza_pending=True)
    posts.pop().fulfill(json={
        **urgent, "urgent": True, "agentRole": "leak", "command": "@muza",
        "reply": "Vou chamar a Muza para te ajudar.", "reply_message_id": 30, "command_message_id": 31,
    })
    expect(stage).to_have_attribute("data-agent", "muza")
    expect(status).to_have_text("Aguardando a Muza" if mobile else "Waiting for Muza")
    page.wait_for_timeout(1150)
    expect(waves.locator(".ot-line-leak")).to_be_hidden()
    expect(waves.locator(".ot-line-muza")).to_be_visible()
    shot("muza")
    check_layout(page)
    urgent.update(needs_mikael=True, muza_pending=False)
    expect(status).to_have_text("Aguardando o Mikael" if mobile else "Waiting for Mikael")
    at_end()
    history.evaluate("n => n.scrollTop -= 96")
    urgent.update(needs_mikael=False, messages=[{"id": 32, "role": "muza", "content": "Já avisei o Mikael."}])
    expect(stage).to_have_attribute("data-state", "speaking")
    at_end()
    shot("reply")
    page.set_viewport_size({"width": width, "height": 390})
    at_end()
    page.set_viewport_size({"width": width, "height": height})
    at_end()
    # Crescimento tardio, como ao carregar uma imagem.
    history.evaluate("""n => {
        const image = new Image()
        n.querySelector('#ot-history > :last-child').append(image)
        image.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="200"/>'
    }""")
    page.wait_for_function("document.querySelector('#ot-history img').naturalHeight === 200")
    at_end()
    history.evaluate("n => n.scrollTop = 400")
    latest = page.locator("#ot-latest")
    urgent.update(messages=[{"id": 34, "role": "mikael", "content": "Recebi o recado."}])
    expect(history).to_contain_text("Recebi o recado.")
    assert history.evaluate("n => n.scrollTop === 400")
    expect(latest).to_have_accessible_name("Ir para a mensagem mais recente" if mobile else "Go to the latest message")
    expect(latest).to_be_visible()
    shot("reading")
    if mobile:
        latest.tap()
    else:
        latest.press("Enter")
    at_end()
    expect(latest).to_be_hidden()
    history.evaluate("n => n.scrollTop = 400")
    expect(latest).to_be_visible()
    history.evaluate("n => n.scrollTop = n.scrollHeight")
    expect(latest).to_be_hidden()
    urgent.update(active_agent="leak", messages=[{"id": 35, "role": "muza", "kind": "comando", "content": "@leak"}])
    expect(stage).to_have_attribute("data-agent", "leak")
    page.wait_for_timeout(1100)
    expect(waves.locator(".ot-line-muza")).to_be_hidden()
    at_end()
    shot("leak")
    urgent.update(active=False, status="closed", messages=[])
    expect(stage).to_have_attribute("data-state", "done")
    field.fill("Olá")
    field.press("Enter")
    expect(stage).to_have_attribute("data-state", "thinking")
    posts.pop().fulfill(status=503, json={"error": "Tente novamente"})
    expect(history.locator('[role="alert"]')).to_be_visible()
    expect(stage).to_have_attribute("data-state", "idle")
    field.fill("linha\n" * 40)
    for size in [(320, 568), (844, 390), (650, 214), (width, height)]:
        page.set_viewport_size(dict(zip(["width", "height"], size)))
        check_layout(page)
    page.evaluate("""() => {
        Object.defineProperty(visualViewport, 'height', {configurable:true, value:370})
        visualViewport.dispatchEvent(new Event('resize'))
    }""")
    check_layout(page)
    assert stage.bounding_box()["height"] < 100
    page.evaluate("""() => {
        delete visualViewport.height
        visualViewport.dispatchEvent(new Event('resize'))
    }""")
    check_layout(page)
    page.locator("#ot-theme-toggle").click()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))")
    path = waves.locator(".ot-line-leak path")
    still = path.get_attribute("d")
    page.wait_for_timeout(250)
    assert still == path.get_attribute("d")
    assert not stage.evaluate("n => n.getAnimations({subtree:true}).some(a => a.playState === 'running')")
    shot("light")
    page.locator("#ot-reset").click()
    expect(page.locator("#ot-history")).to_be_empty()
    page.locator("#ot-token-btn").click()
    page.locator("#ot-token-input").fill("ABCD-EFGH")
    with page.expect_request("**/api/ai"):
        page.locator("#ot-token-send").click()
    posts.pop().fulfill(json={"active": True, "active_agent": "muza", "messages": [
        {"id": i, "role": "visitor" if i % 2 else "muza", "content": f"Retomada {i}"} for i in range(1, 41)
    ]})
    expect(history).to_contain_text("Retomada 40")
    at_end()
    assert not posts and not errors, errors
    page.close()
    print(f"OK {width}x{height} {lang}", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        check(browser, 390, 844, "pt")
        check(browser, 1366, 768, "en")
        browser.close()
