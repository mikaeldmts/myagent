"""Run with npm run preview on port 4173. Only the HTTP endpoints are fixtures."""
import os
from itertools import product
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright


def check(browser, mobile, lang, theme):
    width, height = (390, 844) if mobile else (1366, 768)
    page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=mobile,
                            has_touch=mobile, locale=lang, color_scheme=theme)
    page.add_init_script("localStorage.nb_ot_tutorial='done'")
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    urgent = {}
    pt = lang == 'pt'
    greeting = "Olá, tudo bem?" if pt else "Hi, how are you?"
    paragraph = ("Vou conferir os horários, combinar o local e avisar quando tudo estiver pronto. "
                 if pt else "I'll check the dates, agree on a place and let you know when everything is ready. ")
    title = 'Próximos passos' if pt else 'Next steps'
    reply = (f"## {title}\n\n**{greeting}** 👩🏽‍💻\n\n" + (paragraph * 6 + "\n\n") * 5
             + "- Café ☕\n- [Site](https://example.org)\n\n`17:30`\n\n" + "x" * 145 + " ✓")
    seed = [dict(id=i, role="visitor" if i % 2 else "leak", content=f"{i} " + (greeting if i % 2 else paragraph))
            for i in range(1, 121)]

    def api(route):
        body = route.request.post_data_json if route.request.method == 'POST' else {}
        if body.get('resume_token'):
            urgent.update(active=True, active_agent='leak')
            return route.fulfill(json={**urgent, 'messages': seed, 'token': 'ABCD-EFGH'})
        if body:
            requests.append(route)
            return
        route.fulfill(json=dict(enabled=True, adminExists=True, urgent=urgent))

    page.route("**/api/**", api)
    page.goto("http://localhost:4173/")
    expect(page.locator('html')).to_have_attribute('data-theme', theme)
    expect(page.locator('.boot')).to_have_count(0)
    if theme == 'dark':
        expect(page.locator('.ot-page')).to_have_css('background-color', 'rgb(0, 0, 0)')
    history = page.locator('#ot-history')
    latest = page.locator('#ot-latest')
    stage = page.locator('#ot-agent')
    field = page.locator('#ot-input')
    thinking = page.locator('#ot-thinking')
    rows = history.locator(':scope > *')
    end = """() => {
        const el = document.querySelector('#ot-messages')
        return el.scrollHeight - el.clientHeight - el.scrollTop <= 1
    }"""

    def shot(name):
        if folder := os.getenv('CHAT_SHOTS'):
            page.screenshot(path=Path(folder) / f'{width}-{lang}-{theme}-{name}.png')

    def send(agent, text):
        field.fill(text)
        field.press('Enter')
        expect(thinking).to_be_visible()
        expect(thinking).to_have_attribute('data-agent', agent)
        expect(thinking).to_have_text('Pensando' if pt else 'Thinking')
        expect(rows.last).to_have_text(text)
        expect(rows.last).to_have_attribute('data-agent', agent)
        page.wait_for_function(end)
        assert len(requests) == 1
        return requests.pop()

    page.locator('#ot-token-btn').click()
    page.locator('#ot-token-input').fill('ABCD-EFGH')
    page.locator('#ot-token-send').click()
    expect(rows).to_have_count(120)
    page.wait_for_function(end)
    assert history.locator('.msg-enter').count() == 0
    page.evaluate("""() => {
        window.list = document.querySelector('#ot-messages')
        window.firstRow = document.querySelector('#ot-history').firstElementChild
        window.announcements = []
        const status = document.getElementById('ot-status')
        new MutationObserver(() => announcements.push(status.textContent)).observe(status, {childList:true})
    }""")
    post = send('leak', greeting + '\n' + paragraph.strip())
    shot('thinking')
    post.fulfill(json=dict(urgent=True, active_agent='leak', reply=reply, agentRole='leak'))
    expect(stage).to_have_attribute('data-state', 'speaking')
    page.wait_for_function("""() => {
        const el = document.querySelector('[data-type]')
        return el?.dataset.type.length > 120 && el.querySelector('.ot-phrase:not(.shown)')
    }""")
    expect(rows.last.locator('h4')).to_have_text(title)
    assert page.evaluate("""announcements.length === 1 && announcements[0].endsWith('✓') &&
        !announcements[0].includes('**') && !announcements[0].includes('https://')""")
    page.evaluate('list.scrollTop = 420')
    expect(latest).to_be_visible()
    expect(stage).to_have_attribute('data-state', 'idle', timeout=7500)
    assert page.evaluate("""list.scrollTop === 420 && list.scrollWidth === list.clientWidth &&
        firstRow === document.querySelector('#ot-history').firstElementChild && announcements.length === 1""")
    expect(history.locator('.ot-phrase')).to_have_count(0)
    latest.press('Enter')
    expect(page.locator('#ot-messages')).to_be_focused()
    page.wait_for_function(end)
    expect(latest).to_be_hidden()
    assert page.evaluate('list.scrollHeight > innerHeight * 8')
    post = send('leak', '@muza')
    urgent.update(active_agent='muza', muza_pending=True)
    post.fulfill(json={**urgent, 'urgent': True, 'command': '@muza', 'agentRole': 'leak'})
    expect(stage).to_have_attribute('data-agent', 'muza')
    expect(rows.last).to_have_attribute('data-to', 'muza')
    post = send('muza', greeting)
    post.fulfill(json={**urgent, 'urgent': True})
    expect(thinking).to_be_hidden()
    urgent.update(muza_pending=False, messages=[dict(id=150, role='muza', content=reply)])
    expect(stage).to_have_attribute('data-state', 'speaking', timeout=7000)
    page.wait_for_function("document.querySelector('.muza [data-type]')?.dataset.type.length > 150")
    shot('muza')
    # Keyboard navigation to a link reveals the complete formatted reply.
    link = rows.last.get_by_role('link', name='Site')
    link.focus()
    expect(link).to_be_focused()
    expect(rows.last.locator('[data-type]')).to_have_count(0)
    assert link.evaluate("a => getComputedStyle(a).outlineStyle !== 'none'")
    page.emulate_media(reduced_motion='reduce')
    urgent.update(active_agent='leak', messages=[dict(id=151, role='muza', content='@leak', kind='comando')])
    expect(stage).to_have_attribute('data-agent', 'leak', timeout=7000)
    expect(rows.last).to_have_attribute('data-to', 'leak')
    post = send('leak', greeting)
    post.fulfill(json=dict(urgent=True, active_agent='leak', reply=reply))
    expect(rows.last).to_contain_text('✓')
    expect(history.locator('[data-type], .ot-phrase')).to_have_count(0)
    assert not history.evaluate("el => el.getAnimations({subtree:true}).some(a => a.playState === 'running')")
    page.wait_for_function(end)
    urgent.update(active=False, status='closed', messages=[])
    expect(stage).to_have_attribute('data-state', 'done', timeout=7000)
    expect(rows.last).to_have_attribute('role', 'note')
    assert not errors and not requests, (errors, requests)
    page.close()
    print("OK", width, lang, theme, flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for case in product([True, False], ['pt', 'en'], ['dark', 'light']):
            check(browser, *case)
        browser.close()
