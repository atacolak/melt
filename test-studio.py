"""Optional Playwright checks against a running MELT, in an empty browser profile."""
import os
from playwright.sync_api import sync_playwright

url = os.environ.get('MELT_STUDIO_URL', 'http://127.0.0.1:8765').rstrip('/')

def check(browser):
    context = browser.new_context()
    errors = []

    def open_studio(query):
        page = context.new_page()
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(url+'/?'+query)
        page.wait_for_function('!!loaded', timeout=90000)
        return page

    page = open_studio('profile=Serona')
    page.evaluate("""() => {
        const profiles = JSON.parse(localStorage.land8)
        profiles.Second = {...profiles.Serona, voice: 'Onyx'}
        localStorage.land8 = JSON.stringify(profiles)
        list()
    }""")
    saved = page.evaluate('localStorage.land8')
    repeats = 'button[data-tab="7"] + .bypass'
    articulation = 'button[data-tab="3"] + .bypass'

    def enabled(selector):
        return page.locator(selector).get_attribute('aria-checked') == 'true'

    page.click(repeats)
    page.click(articulation)
    assert not enabled(repeats) and not enabled(articulation)
    page.keyboard.press('Control+z')
    assert not enabled(repeats) and enabled(articulation)
    page.keyboard.press('Control+y')
    assert not enabled(articulation)
    page.click('#undoEdit')
    page.select_option('#profiles', value='Second')
    assert enabled(repeats) and page.is_disabled('#undoEdit')
    page.click(articulation)
    page.select_option('#profiles', value='Serona')
    assert not enabled(repeats) and enabled(articulation)
    page.keyboard.press('Control+Shift+z')
    assert not enabled(articulation)
    page.keyboard.press('Control+z')
    page.click('button[data-tab="3"]')
    page.fill('#fvowel', '45')
    page.press('#fvowel', 'Enter')
    assert page.is_disabled('#redoEdit')
    page.close()

    page = open_studio('profile=Serona')
    assert not enabled(repeats) and enabled(articulation)
    page.click('button[data-tab="3"]')
    assert page.input_value('#fvowel') == '45'
    page.click('#reset')
    assert enabled(repeats)
    page.keyboard.press('Control+z')
    assert not enabled(repeats)
    assert page.evaluate('localStorage.land8') == saved
    page.goto(url+'/?voice=serona')
    page.wait_for_function('!!loaded', timeout=90000)
    assert page.locator('#profiles option:checked').get_attribute('data-voice') == 'serona'
    assert enabled(repeats)
    assert not errors, errors
    context.close()

if __name__ == '__main__':
    with sync_playwright() as pw:
        check(pw.firefox.launch())
    print('PASS: per-character edits, undo, redo, draft recovery and API isolation')
