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

    page = open_studio('')
    assert page.evaluate("publishedId === 'serona-flow' && !current && !two")
    page.evaluate("""() => {
        const profiles = {Serona: snapshot()}
        profiles.Second = {...profiles.Serona, voice: 'Onyx'}
        localStorage.land8 = JSON.stringify(profiles)
        list()
    }""")
    page.select_option('#profiles', value='Serona')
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
    assert page.locator('#profiles option:checked').get_attribute('data-voice') == 'serona-flow'
    assert enabled(repeats)
    page.click('button[data-tab="3"]')
    page.click('#recipeLabel')
    def preset(name):
        return page.locator(f'[data-preset="{name}"]')
    def save(name):
        page.click('#layerNew')
        page.fill('#name', name)
        page.press('#name', 'Enter')
    for name in ('Model', 'Flow', 'Relay', 'Veil'):
        assert preset(name).is_visible()
    assert preset('Flow').get_attribute('aria-pressed') == 'true'
    before = page.evaluate('order.filter(i=>i!==3).map(i=>layerValues(i))')
    preset('Relay').click()
    assert page.evaluate("cfg.rate===107 && cfg.asidePitch===-3 && cfg.vowelMax===5")
    assert page.evaluate('order.filter(i=>i!==3).map(i=>layerValues(i))') == before
    page.keyboard.press('Control+z')
    assert page.evaluate("cfg.rate===100 && cfg.vowelMax===75")
    page.keyboard.press('Control+y')
    assert page.evaluate('cfg.rate===107')
    page.fill('#fvowel', '-27')
    page.press('#fvowel', 'Enter')
    assert page.is_hidden('#layerUpdate')
    save('Relay')
    assert page.is_visible('#savebox') and page.inner_text('#warning')
    page.click('#cancel')
    save('Pulse A')
    assert preset('Pulse A').is_visible()
    page.fill('#fvowel', '-31')
    page.press('#fvowel', 'Enter')
    assert page.is_hidden('#layerUpdate')
    save('Pulse B')
    for name, n in [('Relay', -12), ('Pulse A', -27), ('Pulse B', -31)]:
        preset(name).click()
        assert page.evaluate('cfg.vowel') == n
    assert page.evaluate('localStorage.land8') == saved
    page.click('#language')
    preset('Veil').click()
    assert page.evaluate('cfg.rate===99 && cfg.vowelMax===38 && cfg.asidePitch===1')
    page.click('#language')
    page.reload()
    page.wait_for_function('!!loaded', timeout=90000)
    page.click('button[data-tab="3"]')
    page.click('#recipeLabel')
    preset('Pulse A').click()
    assert page.evaluate('cfg.vowel===-27')
    page.select_option('#profiles', value='viera-veil')
    assert page.evaluate("cfg.vowel===20 && cfg.vowelMax===38 && $('voice').value==='Nova'")
    page.click('#compare')
    page.select_option('#reference', value='entropy-relay')
    assert page.evaluate("reference.voice==='Lewis' && reference.cfg.rate===107")
    page.click('button[data-tab="0"]')
    assert page.is_visible('#layerPick')
    # Check shared saves without writing to a real user's voice library.
    page.select_option('#profiles', value='serona-flow')
    assert page.evaluate('two && cfg.vowel===-27')  # Unsaved Pulse A survived switching voices.
    page.click('#reset')
    assert page.is_visible('#copy') and page.is_disabled('#save')
    before = page.evaluate('snapshot()')
    assert page.locator('[data-step-range]').count()==0
    for field, value in [('#fjump','-5'),('#fjumpMax','2')]:
        page.fill(field,value)
        page.press(field,'Enter')
    after = page.evaluate('snapshot()')
    assert (after['synthesis']['jump'], after['synthesis']['jumpMax']) == (-5,2)
    after['synthesis'].update(jump=before['synthesis']['jump'],jumpMax=before['synthesis']['jumpMax'])
    assert after == before
    requests = []
    def intercept(route):
        if route.request.method != 'POST':
            route.continue_()
            return
        requests.append(route.request.post_data_json)
        route.fulfill(json={'id':'serona-flow','revision':'new'})
    page.route('**/v1/voices',intercept)
    page.keyboard.press('Control+s')
    page.wait_for_function('!two && !savingVoices.size')
    assert len(requests)==1 and requests[0]['controlsOnly']
    assert requests[0]['id']=='serona-flow' and requests[0]['revision']
    assert requests[0]['profile']['synthesis']['jump']==-5
    assert requests[0]['profile']['synthesis']['jumpMax']==2
    assert page.evaluate('localStorage.land8') == saved
    page.click('#copy')
    assert page.is_visible('#savebox')
    page.click('#cancel')
    page.click('button[data-tab="3"]')
    page.click('#recipeLabel')
    preset('Model').click()
    assert page.evaluate('cfg.rate===100 && cfg.vowel===0 && cfg.sentenceTimeMax===100')
    assert page.is_hidden('#layerPick')
    assert not errors, errors
    context.close()

if __name__ == '__main__':
    with sync_playwright() as pw:
        check(pw.firefox.launch(executable_path=pw.firefox.executable_path))
    print('PASS: per-character edits, undo, redo, draft recovery and API isolation')
