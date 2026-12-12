"""Run from repo root with Python Playwright and Chromium. All network responses are fixtures."""
from pathlib import Path
from shutil import which
import re
from playwright.sync_api import sync_playwright, expect

csp = re.search(r"'Content-Security-Policy':\"([^\"]+)", Path('worker/index.js').read_text())[1]
def route(r):
    url = r.request.url
    if url.startswith('https://lite.test/'):
        name = url.split('/', 3)[3].split('?')[0] or 'index.html'
        path = Path('public') / name
        if path.is_file():
            return r.fulfill(path=path, headers={'Content-Security-Policy': csp})
        return r.fulfill(json={})
    if url.startswith('https://slow.test/'):
        return pending.append(r)
    headers = {'X-Frame-Options': 'DENY'} if url.startswith('https://deny.test/') else {}
    r.fulfill(content_type='text/html', body='<p>Fixture page</p>', headers=headers)

pending = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    context = browser.new_context()
    context.route('**/*', route)
    page = context.new_page()
    page.on('pageerror', lambda error: print('ERROR',error))
    page.goto('https://lite.test/')
    page.set_default_timeout(4000)
    page.locator('[data-action="task"][data-app="browser"]').click()
    bar = page.locator('[data-form="browser"] input')
    frame = page.locator('[data-browser-page]')
    status = page.locator('.browser-status [role=status]')
    def go(value):
        bar.fill(value)
        bar.press('Enter')
    go('example.org/path with spaces')
    expect(frame).to_have_attribute('src','https://example.org/path%20with%20spaces')
    expect(frame.content_frame.locator('p')).to_have_text('Fixture page')
    print('PASS ordinary cross-origin iframe and encoded path')
    go('bad..test')
    expect(page.locator('#toasts')).to_contain_text('Check the address')
    expect(frame).to_have_attribute('src','https://example.org/path%20with%20spaces')
    print('PASS invalid input keeps current frame')
    go('cats & dogs')
    expect(frame).to_have_attribute('src',re.compile(r'https://www.google.com/search.*q=cats\+%26\+dogs'))
    page.locator('[data-action=browser-back]').click()
    expect(bar).to_have_value('example.org/path with spaces')
    page.locator('[data-action=browser-forward]').click()
    expect(bar).to_have_value('cats & dogs')
    print('PASS search and history')
    go('youtube.com')
    page.locator('[data-action=youtube-example]').click()
    expect(frame).to_have_attribute('src','https://www.youtube.com/embed/M7lc1UVf-VE')
    go('youtu.be/M7lc1UVf-VE?t=1m2s')
    expect(frame).to_have_attribute('src','https://www.youtube.com/embed/M7lc1UVf-VE?start=62')
    expect(frame).to_have_attribute('referrerpolicy','strict-origin-when-cross-origin')
    print('PASS YouTube sample and timed player routing')
    go('slow.test')
    expect(status).to_contain_text('Loading')
    expect(status).to_contain_text('Still waiting',timeout=14500)
    pending.pop().fulfill(body='Late response')
    expect(status).to_contain_text('Blank or refused')
    print('PASS loading, timeout and delayed response')
    go('deny.test')
    expect(status).to_contain_text('Blank or refused')
    assert not any(f.url == 'https://deny.test/' for f in page.frames)
    assert len(context.pages)==1
    with context.expect_page() as opened:
        page.get_by_text('Open in new tab',exact=True).click()
    opened.value.wait_for_url('https://deny.test/')
    print('PASS denied frame, no automatic tabs, explicit fallback')
    browser.close()
