"""Com o build local em npm run preview, rode python3 tests/browser/tutorial.py.
Requer Playwright para Python e Chromium. As chamadas à API são simuladas.
"""
from shutil import which

from playwright.sync_api import expect, sync_playwright


TITLES = {
    "pt": ["O que é este site?", "Fale comigo", "O leak", "A muza", "No meu ouvido", "O experimento", "Meu portfólio"],
    "en": ["What is this site?", "Talk to me", "Meet leak", "Meet muza", "In my ear", "The experiment", "My portfolio"],
}


def swipe(page, start, end):
    bounds = page.locator(".tutorial-lines").bounding_box()
    y = bounds["y"] + bounds["height"] / 2
    session = page.context.new_cdp_session(page)
    for i in range(6):
        x = start + (end - start) * i / 5
        session.send("Input.dispatchTouchEvent", {
            "type": "touchMove" if i else "touchStart", "touchPoints": [{"x": x, "y": y}],
        })
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    session.detach()


def check(browser, width, height, theme, lang):
    pt = lang == "pt"
    other = "en" if pt else "pt"
    tag = "pt-BR" if pt else "en"
    mobile = width < 700
    page = browser.new_page(
        viewport={"width": width, "height": height}, color_scheme=theme, locale="en-US" if pt else "pt-BR",
        is_mobile=mobile, has_touch=mobile,
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/**", lambda route: route.fulfill(json={"adminExists": True, "enabled": True}))
    page.goto("http://localhost:4173/")
    tutorial = page.locator(".tutorial")
    expect(tutorial).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    page.evaluate("document.fonts.ready")
    forward = tutorial.locator(".tutorial-next")
    back = tutorial.locator(".tutorial-back")
    number = tutorial.locator(".tutorial-number")
    expect(back).to_be_disabled()
    expect(tutorial).to_have_attribute("aria-label", TITLES[other][0])
    if mobile:
        swipe(page, width - 60, 60)
    else:
        page.keyboard.press("ArrowRight")
    expect(number).to_have_text("02")
    choose = tutorial.locator(f'[data-lang="{lang}"]')
    if mobile:
        choose.tap()
        back.tap()
        expect(number).to_have_text("01")
        forward.tap()
    else:
        choose.click()
    expect(choose).to_have_attribute("aria-pressed", "true")
    expect(tutorial).to_have_attribute("lang", tag)
    expect(page.locator("html")).to_have_attribute("lang", tag)
    expect(number).to_have_text("02")
    expect(tutorial.locator("h1")).to_contain_text(TITLES[lang][1])
    expect(tutorial.locator(".tutorial-skip")).to_have_text("pular" if pt else "skip")
    expect(back).to_have_accessible_name("Voltar" if pt else "Back")
    assert page.evaluate("localStorage.getItem('nb_ot_lang')") == lang
    if mobile:
        swipe(page, 60, width - 60)
    else:
        back.click()
    expect(number).to_have_text("01")
    waves = tutorial.locator(".tutorial-lines")
    page.wait_for_function("""() => +document.querySelector(
        '.tutorial .ot-line-leak .ot-line-spark').getAttribute('stroke-opacity') === 0""")
    position = {"x": width // 4, "y": int(waves.bounding_box()["height"] / 2)}
    if mobile:
        waves.tap(position=position)
    else:
        waves.hover(position=position)
    page.wait_for_function("""() => +document.querySelector(
        '.tutorial .ot-line-leak .ot-line-spark').getAttribute('stroke-opacity') > 0""", timeout=2500)
    y = forward.bounding_box()["y"]
    for i in range(1, 8):
        expect(number).to_have_text(f"{i:02}")
        expect(tutorial.locator("h1")).to_contain_text(TITLES[lang][i - 1])
        expect(tutorial.locator("p:visible")).to_have_count(1)
        expect(tutorial.locator("nav button").nth(i - 1)).to_have_attribute("aria-current", "step")
        expect(forward).to_be_in_viewport(ratio=1)
        assert abs(forward.bounding_box()["y"] - y) < 1
        assert tutorial.evaluate("el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight")
        if i in (3, 4):
            agent = "leak" if i == 3 else "muza"
            expect(tutorial.locator(f".ot-line-{agent}")).to_have_attribute("data-state", "calling")
        if i < 7:
            expect(forward).to_have_text("avançar" if pt else "next")
            forward.click()

    portfolio = (
        "você também pode visitar meu portfólio profissional clicando no ícone {home} quando quiser. se estiver de acordo, clica em seguir."
        if pt else "You can also visit my professional portfolio by clicking the {home} icon whenever you like. If you agree, click continue."
    )
    assert tutorial.locator("p:visible").evaluate("""p => {
        const clone = p.cloneNode(true)
        clone.querySelector("a").replaceWith("{home}")
        return clone.textContent
    }""") == portfolio
    home = tutorial.locator(".ot-home-link")
    expect(home).to_be_visible()
    expect(home).to_have_accessible_name("Ir para o site principal" if pt else "Go to the main site")
    expect(home).to_have_attribute("href", "https://datazeromi.vercel.app")
    link = home.evaluate("el => el.outerHTML")
    expect(forward).to_have_text("seguir" if pt else "continue")
    forward.click()
    expect(page.locator("#ot-hero-mascot .ot-line-leak")).to_have_attribute("data-state", "idle")
    expect(page.locator("#ot-messages")).to_have_text("")
    assert page.locator(".ot-rail .ot-home-link").evaluate("el => el.outerHTML") == link
    page.reload()
    expect(page.locator("html")).to_have_attribute("lang", tag)
    draft = page.locator("#ot-input")
    draft.fill("meu rascunho")
    help_button = page.locator("#ot-help")
    expect(help_button).to_have_accessible_name(TITLES[lang][0])
    help_button.click()
    expect(tutorial).to_have_attribute("lang", tag)
    expect(tutorial.locator(".tutorial-skip")).to_have_text("fechar" if pt else "close")
    expect(number).to_have_text("01")
    tutorial.locator("nav button").last.click()
    forward.click()
    expect(draft).to_have_value("meu rascunho")
    help_button.click()
    tutorial.locator(f'[data-lang="{other}"]').click()
    page.keyboard.press("Escape")
    expect(tutorial).to_have_count(0)
    expect(draft).to_have_value("meu rascunho")

    expect(help_button).to_have_accessible_name(TITLES[other][0])
    help_button.click()
    expect(tutorial).to_have_attribute("aria-label", TITLES[other][0])
    choose.click()
    tutorial.locator(".tutorial-skip").click()
    expect(help_button).to_have_accessible_name(TITLES[lang][0])
    expect(draft).to_have_value("meu rascunho")

    page.emulate_media(reduced_motion="reduce")
    page.evaluate("localStorage.removeItem('nb_ot_tutorial')")
    page.reload()
    expect(tutorial).to_have_attribute("lang", tag)
    expect(choose).to_have_attribute("aria-pressed", "true")
    forward.click()
    assert tutorial.evaluate("el => !el.getAnimations({subtree:true}).some(a => a.playState === 'running')")
    tutorial.locator(".tutorial-skip").click()
    page.reload()
    expect(page.locator("#ot-input")).to_be_visible()
    expect(tutorial).to_have_count(0)
    assert not errors, errors
    page.close()
    print(f"OK {width}x{height} {theme} {lang}", flush=True)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        for size in [(1366, 768), (390, 844)]:
            for theme in ("dark", "light"):
                for lang in ("pt", "en"):
                    check(browser, *size, theme, lang)
        browser.close()
