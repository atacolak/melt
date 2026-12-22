"""Playwright acceptance test. Run against a disposable English installation."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(browser):
    url = os.environ['MELT_STUDIO_URL'].rstrip('/')
    errors = []

    def open_page(width=1052, height=962):
        page = browser.new_page(viewport={'width':width,'height':height},accept_downloads=True)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(22000)
        page.goto(url)
        ready(page)
        return page

    def ready(page):
        page.wait_for_function("!!loaded && !rendering && !$('wav').disabled && loaded.hash===JSON.stringify(payload())", timeout=90000)

    page = open_page()
    js = page.evaluate
    click = page.click
    assert js("!playing && !!$('analysisPanel').hidden && loaded.after-loaded.first===1")
    assert js("document.querySelector('#machineHere').getBoundingClientRect().bottom < innerHeight")
    assert js("flow==='next' && !loop")
    assert page.inner_text('#flow summary') == 'Continuous'
    click('#flow summary')
    assert len(set(js("Array.from(document.querySelectorAll('#flow button svg'),el=>el.innerHTML)")))==3
    click('#flow [data-flow=once]')
    page.reload()
    ready(page)
    assert js("flow==='once' && !loop")
    click('#flow summary')
    page.keyboard.press('Escape')
    assert js("!$('flow').open")
    click('#flow summary')
    click('#flow [data-flow=next]')
    saved = js("snapshot()")
    line = page.input_value('#tryText')
    assert line == js("payload().text") and js("part===0")
    click('#browse')
    click('#cast button:has-text("Entropy")')
    ready(page)
    assert js("publishedId==='entropy-relay' && playing") and js("payload().text") == line
    click('#halt')
    click('#cast button:has-text("Serona")')
    ready(page)
    click('#halt')
    click('#closeLibrary')
    assert js('snapshot()') == saved
    click('#buildUp')
    ready(page)
    assert js("mainStages.every(i=>muted.has(i))")
    click('button[data-tab="4"] + .bypass')
    ready(page)
    assert js("mainStages.filter(layerActive).join()==='4'")
    click('#undoEdit')
    ready(page)
    assert js("mainStages.every(i=>muted.has(i))")
    click('#undoEdit')
    ready(page)
    assert js('snapshot()') == saved
    page.reload()
    ready(page)
    assert js('loaded.after-loaded.first===1')
    assert page.is_visible('#phrase') and page.is_hidden('#tryText')
    click('#analysis')
    def point(i,fraction):
        r = page.locator('#phrase button').nth(i).bounding_box()
        return (r['x']+r['width']*fraction, r['y']+r['height']/2)
    page.mouse.move(*point(1,.45))
    page.mouse.down()
    page.mouse.move(*point(7,.54),steps=8)
    page.mouse.up()
    page.wait_for_function("selection && loop && playing && document.querySelectorAll('#phrase .inLoop').length===7")
    assert js("loaded.m[1][1]<selection[0]*1000 && selection[0]*1000<loaded.m[1][2]")
    assert js("loaded.m[7][1]<selection[1]*1000 && selection[1]*1000<loaded.m[7][2]")
    assert js("$('timeWords').childElementCount===loaded.m.length && $('timeWords').querySelectorAll('.inLoop').length===7")
    original = js('selection')
    page.press('#trimStart','ArrowRight')
    assert abs(js('selection[0]')-original[0]-.025)<.001
    grip = page.locator('#trimEnd').bounding_box()
    page.mouse.move(grip['x']+grip['width']/2,grip['y']+grip['height']/2)
    page.mouse.down()
    page.mouse.move(grip['x']+30,grip['y']+grip['height']/2,steps=4)
    page.mouse.up()
    assert js('selection[1]')>original[1]
    click('#loop')
    click('#halt')
    click('#analysis')
    page.locator('#phrase button').first.click(modifiers=['Shift'])
    assert page.is_visible('#readings') and page.is_hidden('#readings details')
    assert 'techno capital' not in (page.get_attribute('#pronEntry','placeholder') or '')
    page.keyboard.press('Escape')
    click('#textToggle')
    page.fill('#tryText','A different test sentence.')
    ready(page)
    assert js("payload().text==='A different test sentence.' && !localStorage.meltScriptEN")
    page.press('#tryText','Enter')
    page.wait_for_function('playing && pos>0')
    click('#halt')
    click('#restoreScript')
    ready(page)
    click('#designTab')
    assert js("payload().text") == line
    page.locator('#machineHere').focus()
    page.keyboard.press('ArrowLeft')
    ready(page)
    edited = js('snapshot()')
    assert edited['values'][11] == saved['values'][11]-1
    click('#compare')
    assert not any('API' in name or name.startswith('+') for name in page.locator('#reference option').all_text_contents())
    click('#a')
    ready(page)
    assert js("settings()[11]") == saved['values'][11]
    click('#useMenu summary')
    with page.expect_download() as reference:
        click('#exportVoice')
    exported = json.loads(Path(reference.value.path()).read_text())
    assert all(exported[k]==v for k,v in saved.items()), [k for k,v in saved.items() if exported[k]!=v]
    assert not {'cfg','mix','lex'} & exported.keys()
    page.select_option('#reference',value='')
    ready(page)
    assert page.is_disabled('#exportVoice') and not page.is_disabled('#wav')
    click('#b')
    ready(page)
    assert js('snapshot()') == edited
    click('#copy')
    page.fill('#name','Saved trial')
    page.press('#name','Enter')
    assert js("!publishedId && current==='Saved trial'")
    click('#analysis')
    assert page.is_visible('#mixer')
    click('#mixer')
    assert page.is_visible('#mixGrid')
    click('#closeMix')
    click('#analysis')
    click('#useMenu summary')
    with page.expect_download() as dl:
        click('#exportVoice')
    profile = json.loads(Path(dl.value.path()).read_text())
    assert 'lex' not in profile
    assert all(profile[k]==v for k,v in edited.items())
    click('#useMenu summary')
    with page.expect_download() as wav:
        click('#wav')
    assert Path(wav.value.path()).read_bytes().startswith(b'RIFF')
    other = open_page()
    other.set_input_files('#voiceFile', dl.value.path())
    other.wait_for_function("draftName==='Saved trial'")
    ready(other)
    assert other.evaluate('snapshot()') == edited
    other.click('#browse')
    other.click('#cast button:has-text("New design")')
    ready(other)
    other.click('button[data-tab="4"]')
    other.select_option('#voice',label='Heart')
    assert other.evaluate("cfg.weights[voices.indexOf('Kore')]===10000")
    other.click('#fields button:has-text("Use Heart alone")')
    assert other.evaluate("cfg.weights[voices.indexOf('Heart')]===10000")
    other.click('button[data-tab="7"]')
    switch='button[data-tab="7"] + .bypass'
    assert other.get_attribute(switch,'aria-checked')=='false'
    other.click(switch)
    assert other.get_attribute(switch,'aria-checked')=='true' and other.evaluate("hasRepeatChance()")
    assert other.is_visible('#fp36')
    other.click('#undoEdit')
    assert other.get_attribute(switch,'aria-checked')=='false'
    other.close()
    click('#openText')
    page.fill('#readingText','This is temporary.')
    click('#readScriptNow')
    ready(page)
    click('#exitRead')
    ready(page)
    assert js("!reading && current==='Saved trial'") and js('payload().text')==line
    click('#inboxTab')
    assert page.is_visible('#listenLive')
    req=page.request.post(url+'/v1/readings',data={'input':'A short message.','sender':'offline-test'})
    assert req.ok
    page.locator('.queueItem:has-text("offline-test") .queuePlay').first.click(timeout=15000)
    page.wait_for_function("reading?.sender==='offline-test'")
    ready(page)
    assert js("reading.sender==='offline-test'")
    click('#skipRead')
    page.wait_for_function('!reading')
    ready(page)
    assert js('snapshot()') == edited and js('payload().text')==line
    click('#designTab')
    # End of script goes back to the first chapter without changing the voice.
    assert js('passages.length>10 && passages.every(p=>p.text.length>=100) && new Set(passages.map(p=>p.section)).size>=10')
    click('#flow summary')
    click('#flow [data-flow=next]')
    click('#scriptMenu summary')
    page.select_option('#pieces',value=str(js('passages.length-1')))
    if js("$('scriptMenu').open"):
        click('#scriptMenu summary')
    ready(page)
    assert js('loaded.after===passages.length')
    js('seek(loaded.x.duration-.2)')
    click('#play')
    page.wait_for_function("part===0 && playing && loaded?.part===0",timeout=90000)
    click('#halt')
    click('#flow summary')
    click('#flow [data-flow=repeat]')
    assert js("flow==='repeat' && loop")
    assert js('snapshot()') == edited
    for width, height in [(1366,768),(1052,962),(820,900),(390,844),(350,775)]:
        page.set_viewport_size({'width':width,'height':height})
        for i in [4,3,0,1,5,6,7,8]:
            js(f'chooseStage({i})')
            assert js('document.documentElement.scrollWidth<=innerWidth'), (width,i)
            assert js("$('editor').scrollWidth<=$('editor').clientWidth+2"),(width,i,'editor')
    page.click('#layerList')
    click('button[data-tab="3"]')
    assert page.is_visible('#fvowel')
    assert page.is_hidden('#fcommaTime')
    click('.fineTune summary')
    assert page.is_visible('#fcommaTime')
    click('#language')
    assert page.inner_text('#inboxTab').startswith('Gelenler')
    assert page.inner_text('#flow summary')=='Pasaj'
    assert not errors, errors
    page.close()

    page=open_page(900,820)
    page.goto(url+'/?voice=pip&part=0')
    ready(page)
    click=page.click
    js=page.evaluate
    click('#textToggle')
    page.fill('#tryText','A tiny door. Another tiny door!')
    page.wait_for_function("loaded?.m[1][0]==='tiny' && !rendering",timeout=75000)
    click('#textToggle')
    saved=js('snapshot()')
    assert js("spansOf(loaded.m[1]).map(v=>v[0])")==['taɪ','ni']
    page.mouse.move(*point(1,.69))
    page.mouse.down()
    page.mouse.move(*point(1,.99),steps=6)
    page.mouse.up()
    page.wait_for_function("selection && playing")
    click('#wordStutter')
    assert page.is_visible('#syllableDialog')
    assert page.inner_text('.syllableChips [aria-pressed=true]').startswith('/ni/')
    assert page.is_hidden('.stutterChance')
    click('.stutterActions .primary')
    click('#halt')
    assert js("!selection && events.some(e=>e.i===1 && e.pair==='ni' && e.odds.here)")
    assert js('snapshot()')==saved and not js('two')
    click('#undoEdit')
    assert js('!hereMarks()?.size')
    click('#redoEdit')
    assert js('hereMarks().size===1')
    click('#useMenu summary')
    with page.expect_download() as local:
        click('#exportVoice')
    assert 'wordStutters' not in json.loads(Path(local.value.path()).read_text())['synthesis']
    page.locator('#phrase button').nth(1).click(button='right')
    click('.stutterScope button:last-child')
    click('.syllableChips button:first-child')
    click('.stutterActions .primary')
    click('#halt')
    assert js("two && !hereMarks().size && events.filter(e=>e.odds?.pin && e.pair==='taɪ').length===2")
    click('#undoEdit')
    assert js("!two && hereMarks().size===1 && !cfg.wordStutters")
    click('#redoEdit')
    assert js("two && !hereMarks().size && cfg.wordStutters.length===1")
    click('#useMenu summary')
    with page.expect_download() as export:
        click('#exportVoice')
    rule=[{'word':'tiny','syllable':0,'chance':100}]
    assert json.loads(Path(export.value.path()).read_text())['synthesis']['wordStutters']==rule
    click('button[data-tab="7"]')
    click('summary:has-text("Word rules")')
    page.locator('.wordRule input').press('Home')
    assert js("cfg.wordStutters[0].chance===0 && !events.some(e=>e.label==='tiny')")
    click('.wordRule button')
    assert js('!cfg.wordStutters')
    page.set_input_files('#voiceFile',export.value.path())
    page.wait_for_function("!!cfg.wordStutters")
    ready(page)
    assert js('cfg.wordStutters')==rule
    click('button[data-tab="7"] + .bypass')
    assert js("muted.has(7) && !events.length")
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.firefox.launch(executable_path=pw.firefox.executable_path) as browser:
            check(browser)
    print('PASS: workspace, auditions, drafts, WAV, JSON, readings, inbox and narrow layouts')
