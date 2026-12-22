"""Exercise Words against a disposable MELT instance with the bundled voices."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


def check(browser):
    page = browser.new_page(viewport={'width': 1320, 'height': 940})
    page.set_default_timeout(22000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    line = json.loads(Path(__file__).with_name('examples').joinpath('english.json').read_text())[4]['text']
    page.add_init_script("sessionStorage['melt.try.en']=" + json.dumps(line) + ";localStorage.meltFlow='repeat'")
    page.goto(os.environ['MELT_STUDIO_URL'].rstrip('/') + '/?voice=serona-flow')
    js, click = page.evaluate, page.click

    def ready():
        page.wait_for_function("!!loaded && !rendering && !$('wav').disabled && loaded.hash===JSON.stringify(payload())", timeout=90000)

    def edit(layer):
        page.locator('#directionDialog select').first.select_option(str(layer))

    def number(key, value):
        field = page.locator(f'[data-edit="{key}"]')
        field.fill(str(value))
        field.press('Tab')

    def drag(first, last):
        def point(i, fraction):
            b = page.locator('#phrase button').nth(i).bounding_box()
            return b['x']+b['width']*fraction, b['y']+b['height']*.58
        page.mouse.move(*point(first, .17))
        page.mouse.down()
        page.mouse.move(*point(last, .83), steps=12)
        page.mouse.up()
        click('#direct')

    ready()
    js("window.original=loaded;window.voiceState=JSON.stringify(snapshot())")
    assert page.is_hidden('#direct')
    click('[data-tab="0"]')
    assert all(page.is_visible('#fields .primaryFields #f'+k) for k in ('scope','jump','follow','center','span'))
    original_size = js('async()=> (await renderOutput()).size')
    drag(5, 6)
    assert page.inner_text('.directWords') == 'tiny pulse'
    number('rate', 70)
    edit(0)
    number('pitchEnd', 5)
    edit(5)
    number('p11', 15)
    edit(8)
    number('fade', -8)
    click('#directApply')
    ready()
    page.wait_for_function('playing')
    click('#halt')
    assert js('!selection && !two && JSON.stringify(snapshot())===voiceState && loaded.zones.length===1')
    assert js("loaded.zones[0].p[11]===15 && settings()[11]===91 && !('directions' in demoRequest('Other text.'))")
    assert js("loaded.tr.ticks.reduce((a,b)=>a+b,0)*600===loaded.x.length && loaded.tr.f.length*300===loaded.x.length")
    assert js("""()=>[0,1].every(ch=>{
        const a=original.x.getChannelData(ch),b=loaded.x.getChannelData(ch),z=loaded.zones[0]
        return b.length>a.length && z.from===5 && z.to===7 &&
          b.slice(0,z.lo).every((v,i)=>v===a[i]) &&
          b.slice(z.hi).every((v,i)=>v===a[i+z.hi+a.length-b.length])
    })""")
    assert js('async()=> (await renderOutput()).size') > original_size
    assert page.locator('#phrase .directed').count() == 2
    click('#undoEdit')
    ready()
    assert js('!loaded.zones.length && original.hash===loaded.hash')
    click('#redoEdit')
    ready()
    assert js('loaded.zones.length===1')
    # A second, independent edit disables the repeat only at the start.
    drag(0, 1)
    edit(7)
    page.uncheck('#directionDialog input[type=checkbox]')
    click('#directApply')
    ready()
    click('#halt')
    assert js('loaded.zones.length===2 && loaded.zones[0].p[86]===1 && !events.some(e=>e.i<2)')
    assert js("JSON.stringify(snapshot())===voiceState && !two")
    js("compare('a')")
    ready()
    assert js("!loaded.zones.length && !payload().directions")
    js("compare('b')")
    ready()
    assert js('loaded.zones.length===2')
    drag(1, 6)
    assert page.locator('.directionLink').count() == 2
    page.keyboard.press('Escape')
    click('#halt')
    for _ in range(2):
        click('#direct')
        page.locator('.directionLink').first.click()
        click('#directRemove')
        ready()
        click('#halt')
    assert js('original.hash===loaded.hash && JSON.stringify(snapshot())===voiceState')
    assert js('async()=> (await renderOutput()).size') == original_size
    page.set_viewport_size({'width': 390, 'height': 830})
    js("commitLoop(.2, .65)")
    click('#direct')
    assert js("$('directionDialog').scrollWidth<=$('directionDialog').clientWidth+1")
    page.keyboard.press('Escape')
    assert js("!directionList().length && !two")
    # A neutral character has no automatic repeat chance. Enabling Stutter
    # locally should offer the same starting odds as the main switch.
    js("pause();repeatIndex.slice(1).forEach(i=>mix[i]=0);mix[86]=1;audition()")
    ready()
    js("commitLoop(.2, .65)")
    click('#direct')
    edit(7)
    page.check('#directionDialog input[type=checkbox]')
    assert js("Array.from(document.querySelectorAll('[data-edit]')).some(el=>repeatIndex.includes(+el.dataset.edit.slice(1))&&+el.value>0)")
    page.keyboard.press('Escape')
    assert js('!hasRepeatChance() && !directionList().length')
    page.close()
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.firefox.launch() as browser:
            check(browser)
    print('PASS: word direction, clocks, voice isolation, WAV, overlap, comparison and undo')
