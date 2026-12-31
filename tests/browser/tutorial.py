"""Com o build local em npm run preview, rode python3 tests/browser/tutorial.py.
Requer Playwright para Python e Chromium. As chamadas à API são simuladas.
"""
from shutil import which

from playwright.sync_api import expect, sync_playwright


def check(browser, width, height, theme):
    mobile = width < 700
    page = browser.new_page(
        viewport={"width": width, "height": height}, color_scheme=theme, locale="pt-BR",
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
    page.keyboard.press("ArrowRight")
    expect(number).to_have_text("02")
    back.click()
    expect(number).to_have_text("01")
    y = forward.bounding_box()["y"]
    for i in range(1, 8):
        expect(number).to_have_text(f"{i:02}")
        expect(tutorial.locator("p:visible")).to_have_count(1)
        expect(tutorial.locator("nav button").nth(i - 1)).to_have_attribute("aria-current", "step")
        expect(forward).to_be_in_viewport(ratio=1)
        assert abs(forward.bounding_box()["y"] - y) < 1
        assert tutorial.evaluate("el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight")
        if i in (3, 4):
            agent = "leak" if i == 3 else "muza"
            expect(tutorial.locator(f".ot-line-{agent}")).to_have_attribute("data-state", "calling")
        if i < 7:
            forward.click()

    expect(tutorial.locator("p:visible")).to_contain_text("visitar meu portfólio profissional")
    home = tutorial.locator(".ot-home-link")
    expect(home).to_be_visible()
    link = home.evaluate("el => el.outerHTML")
    expect(forward).to_have_text("seguir")
    forward.click()
    expect(page.locator("#ot-hero-mascot .ot-line-leak")).to_have_attribute("data-state", "idle")
    expect(page.locator("#ot-messages")).to_have_text("")
    assert page.locator(".ot-rail .ot-home-link").evaluate("el => el.outerHTML") == link
    page.reload()
    draft = page.locator("#ot-input")
    draft.fill("meu rascunho")
    help_button = page.locator("#ot-help")
    help_button.click()
    expect(number).to_have_text("01")
    tutorial.locator("nav button").last.click()
    forward.click()
    expect(draft).to_have_value("meu rascunho")
    help_button.click()
    page.keyboard.press("Escape")
    expect(tutorial).to_have_count(0)
    expect(draft).to_have_value("meu rascunho")

    page.emulate_media(reduced_motion="reduce")
    page.evaluate("localStorage.removeItem('nb_ot_tutorial')")
    page.reload()
    tutorial.locator(".tutorial-skip").click()
    page.reload()
    expect(page.locator("#ot-input")).to_be_visible()
    expect(tutorial).to_have_count(0)
    assert not errors, errors
    page.close()
    print(f"OK {width}x{height} {theme}")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        for size in [(1366, 768), (390, 844)]:
            for theme in ("dark", "light"):
                check(browser, *size, theme)
        browser.close()
