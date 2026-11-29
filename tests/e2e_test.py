"""Browser-Test: Bibliothek, Lesen, Markieren, Lesezeichen, Suche, Einstellungen, Fortschritt nach Neuladen, PDF.

Start: python3 tests/e2e_test.py   (braucht Python-Playwright und Chrome)
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

PORT = 8799
BASE = f'http://127.0.0.1:{PORT}'
EPUB_ID = 'b' * 32
PDF_ID = 'c' * 32
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.environ.get('LF_SHOTS')


def server_state():
    req = urllib.request.Request(BASE + '/__state', data=b'{}', method='POST', headers={'Authorization': 'MediaBrowser Token="tok"'})
    return json.loads(urllib.request.urlopen(req).read())


def wait_for(fn, what, timeout=8):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(0.2)
    raise AssertionError('Zeitüberschreitung: ' + what)


def chrome_on(page):
    if page.evaluate("document.querySelector('.lf-reader').classList.contains('lf-chrome-off')"):
        page.mouse.click(640, 430)   # Mitte: Leisten einblenden
    page.wait_for_selector('.lf-reader:not(.lf-chrome-off) .lf-top', timeout=3000)
    time.sleep(0.3)


def shot(page, name):
    if SHOTS:
        page.screenshot(path=os.path.join(SHOTS, name + '.png'))


def main():
    srv = subprocess.Popen([sys.executable, os.path.join(HERE, 'mock_server.py'), str(PORT)])
    time.sleep(0.8)
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            page = browser.new_page(viewport={'width': 1280, 'height': 860})
            page.on('pageerror', lambda e: errors.append(str(e)))

            # 1. Bibliothek
            page.goto(BASE + '/web/index.html#/books?topParentId=' + 'a' * 32 + '&collectionType=books')
            page.wait_for_selector('#lf-app.lf-on .lf-book', timeout=8000)
            assert page.locator('.lf-book').count() == 2, 'zwei Bücher erwartet'
            assert 'Testautor' in page.inner_text('.lf-grid')
            shot(page, '1-bibliothek')

            # 2. Buch öffnen
            page.locator('.lf-book', has_text='Der Wal').first.click()
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready', timeout=10000)
            assert page.evaluate('window.__lfEvil') is None, 'Script im Buch wurde ausgeführt'
            urls = page.evaluate("performance.getEntriesByType('resource').map(e => e.name).filter(n => n.indexOf('/Lesefin/foliate/') >= 0)")
            assert urls and all('/Lesefin/foliate/v1.0.0.0/' in u for u in urls), 'Reader-Dateien ohne Version: ' + str([u for u in urls if '/v1.0.0.0/' not in u][:3])
            shot(page, '2-reader')

            # 3. Blättern speichert den Fortschritt
            page.keyboard.press('ArrowRight')
            page.keyboard.press('ArrowRight')
            wait_for(lambda: (server_state()['books'].get(EPUB_ID) or {}).get('progress'), 'Fortschritt gespeichert')
            frac1 = page.evaluate('Lesefin.reader.view.lastLocation.fraction')
            assert frac1 > 0, 'Fortschritt sollte > 0 sein'

            # 4. Text markieren -> Menü -> gelb
            page.evaluate('''() => {
                const { doc } = Lesefin.reader.view.renderer.getContents()[0];
                const p = doc.querySelectorAll('p')[2];
                const r = doc.createRange(); r.setStart(p.firstChild, 0); r.setEnd(p.firstChild, 26);
                const s = doc.defaultView.getSelection(); s.removeAllRanges(); s.addRange(r);
                doc.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
            }''')
            page.wait_for_selector('.lf-pop', timeout=4000)
            shot(page, '3-auswahl')
            page.click('.lf-pop .lf-dot[data-color=yellow]')
            wait_for(lambda: any(a['color'] == 'yellow' and not a.get('deleted') for a in (server_state()['books'][EPUB_ID].get('annotations') or [])), 'Markierung gespeichert')

            # 5. Notiz zur Markierung über Inhalte -> Notizen
            chrome_on(page)
            page.click('[data-act=contents]')
            page.click('.lf-tabs button[data-tab=notes]')
            page.wait_for_selector('.lf-note')
            assert 'Der Wal schwamm' in page.inner_text('.lf-note')
            page.click('.lf-note [data-act=edit]')
            page.fill('.lf-dialog textarea', 'Meine Notiz')
            page.click('.lf-dialog .lf-btn:not(.lf-ghost)')
            wait_for(lambda: any(a.get('note') == 'Meine Notiz' for a in server_state()['books'][EPUB_ID]['annotations']), 'Notiz gespeichert')
            shot(page, '4-notizen')
            page.click('.lf-scrim', position={'x': 640, 'y': 20})

            # 6. Lesezeichen
            chrome_on(page)
            page.click('[data-act=bookmark]')
            wait_for(lambda: server_state()['books'][EPUB_ID].get('bookmarks'), 'Lesezeichen gespeichert')
            page.wait_for_selector('.lf-bm-flag:not(.lf-hidden)')

            # 7. Suche
            page.click('[data-act=search]')
            page.fill('.lf-side input', 'Kueste')
            page.keyboard.press('Enter')
            page.wait_for_selector('.lf-side .lf-item', timeout=8000)
            shot(page, '5-suche')
            page.click('.lf-scrim', position={'x': 640, 'y': 20})

            # 8. Einstellungen
            chrome_on(page)
            page.click('[data-act=settings]')
            page.click('.lf-sheet [data-theme=sepia]')
            page.click('.lf-sheet [data-size=up]')
            wait_for(lambda: 'sepia' in server_state()['settings'], 'Einstellungen gespeichert')
            shot(page, '6-einstellungen')
            page.click('.lf-scrim', position={'x': 640, 'y': 20})

            # 9. Neu laden: gleiche Stelle, Markierung wieder da
            cfi_before = page.evaluate('Lesefin.reader.view.lastLocation.cfi')
            time.sleep(2.5)
            page.goto(BASE + '/web/index.html#/details?id=' + EPUB_ID)
            page.reload()
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready', timeout=10000)
            frac2 = page.evaluate('Lesefin.reader.view.lastLocation.fraction')
            assert abs(frac2 - frac1) < 0.05, f'Position nicht wiederhergestellt ({frac1} -> {frac2}, {cfi_before})'
            assert page.evaluate('Lesefin.reader.annotationCount()') == 1
            assert page.evaluate("document.getElementById('lf-app').classList.contains('lf-sepia')")

            # 10. Zurück zur Bibliothek zeigt Fortschritt
            page.keyboard.press('Escape')
            page.go_back()
            page.goto(BASE + '/web/index.html#/books?topParentId=' + 'a' * 32)
            page.wait_for_selector('.lf-continue', timeout=6000)
            assert 'Der Wal' in page.inner_text('.lf-continue')
            shot(page, '7-weiterlesen')

            # 11. PDF
            page.goto(BASE + '/web/index.html#/details?id=' + PDF_ID)
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready && Lesefin.reader.id === "' + PDF_ID + '"', timeout=15000)
            page.keyboard.press('ArrowRight')
            wait_for(lambda: (server_state()['books'].get(PDF_ID) or {}).get('progress'), 'PDF-Fortschritt gespeichert')
            shot(page, '8-pdf')

            # 11b. PDF: Text markieren, Markierung wird gezeichnet und gespeichert
            pdf_select = '''() => {
                const c = Lesefin.reader.view.renderer.getContents().find(x => x.doc.querySelector('.textLayer span'));
                const doc = c.doc; const span = doc.querySelector('.textLayer span');
                const t = span.firstChild; const r = doc.createRange(); r.setStart(t, 0); r.setEnd(t, 5);
                const s = doc.defaultView.getSelection(); s.removeAllRanges(); s.addRange(r);
                doc.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
            }'''
            page.wait_for_function("Lesefin.reader.view.renderer.getContents().some(x => x.doc.querySelector('.textLayer span'))", timeout=8000)
            page.evaluate(pdf_select)
            page.wait_for_selector('.lf-pop', timeout=4000)
            page.click('.lf-pop .lf-dot[data-color=green]')
            wait_for(lambda: any(a['color'] == 'green' for a in (server_state()['books'][PDF_ID].get('annotations') or [])), 'PDF-Markierung gespeichert')
            drawn = "Lesefin.reader.view.renderer.getContents().some(x => x.doc.querySelector('svg.lf-pdf-hl rect'))"
            page.wait_for_function(drawn, timeout=4000)
            shot(page, '8b-pdf-markierung')

            # 11c. PDF: Lesezeichen und Suche
            chrome_on(page)
            page.click('[data-act=bookmark]')
            wait_for(lambda: server_state()['books'][PDF_ID].get('bookmarks'), 'PDF-Lesezeichen gespeichert')
            page.wait_for_selector('.lf-bm-flag:not(.lf-hidden)')
            page.click('[data-act=search]')
            page.fill('.lf-side input', 'Seite 1')
            page.keyboard.press('Enter')
            page.wait_for_selector('.lf-side .lf-item', timeout=8000)
            page.click('.lf-side .lf-item')
            page.wait_for_function("document.querySelector('.lf-foot').textContent.indexOf('Seite 1 ') === 0", timeout=5000)

            # 11d. PDF neu laden: Markierung kommt wieder
            time.sleep(2)
            page.reload()
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready', timeout=15000)
            pdf_cfi = [x for x in server_state()['books'][PDF_ID]['annotations'] if x['color'] == 'green'][0]['cfi']
            assert pdf_cfi.startswith('epubcfi(/6/') and '~' in pdf_cfi, pdf_cfi
            page_index = int(pdf_cfi.split('/')[2].split('!')[0]) // 2 - 1
            page.evaluate(f"Lesefin.reader.view.goTo({page_index})")
            page.wait_for_function(drawn, timeout=6000)

            # 11d2. PDF mit Lesezeichen (verschachtelt, benanntes Ziel, Web-Link, Seitenzahl): öffnet, Inhaltsverzeichnis springt
            page.goto(BASE + '/web/index.html#/details?id=' + 'f' * 32)
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready && Lesefin.reader.id === "' + 'f' * 32 + '"', timeout=15000)
            chrome_on(page)
            page.click('[data-act=contents]')
            page.wait_for_selector('.lf-toc .lf-item')
            assert page.locator('.lf-toc .lf-item').count() == 6, page.inner_text('.lf-toc')
            page.click('.lf-toc .lf-item:has-text("Kapitel 1")')
            page.wait_for_function("document.querySelector('.lf-foot').textContent.indexOf('Seite 11 ') === 0", timeout=5000)
            page.goto(BASE + '/web/index.html#/details?id=' + PDF_ID)
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready && Lesefin.reader.id === "' + PDF_ID + '"', timeout=15000)

            # 11e. Eigene Farben, pro Konto auf dem Server, nach Neuladen wieder da
            chrome_on(page)
            page.click('[data-act=settings]')
            page.click('.lf-sheet [data-act=colors]')
            page.click('.lf-sheet [data-theme=custom]')
            page.evaluate('''() => { const i = document.querySelector('.lf-sheet input[data-color-key=appBg]');
                i.value = '#203040'; i.dispatchEvent(new Event('input', { bubbles: true })); }''')
            page.evaluate('''() => { const i = document.querySelector('.lf-sheet input[data-color-key=accent]');
                i.value = '#ff8800'; i.dispatchEvent(new Event('input', { bubbles: true })); }''')
            wait_for(lambda: '#203040' in server_state()['settings'] and '#ff8800' in server_state()['settings'], 'Farben gespeichert')
            shot(page, '8c-farben')
            page.click('.lf-scrim', position={'x': 640, 'y': 20})
            page.evaluate("localStorage.clear()")
            page.reload()
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready', timeout=15000)
            page.wait_for_function("getComputedStyle(document.getElementById('lf-app')).getPropertyValue('--lf-bg').trim() === '#203040'", timeout=5000)
            assert page.evaluate("getComputedStyle(document.getElementById('lf-app')).getPropertyValue('--lf-accent').trim()") == '#ff8800'
            page.evaluate('''() => fetch('/Lesefin/Settings', { method: 'POST', headers: { 'Authorization': 'MediaBrowser Token="tok"' }, body: '{"theme":"light"}' })''')

            # 11f. Polyfill von jellyfin-web wird erst nach Lesefin geladen (Reihenfolge wie in der Android-App)
            page.goto(BASE + '/web/late.html#/details?id=' + EPUB_ID)
            page.wait_for_function('window.Lesefin && Lesefin.reader && Lesefin.reader.ready', timeout=15000)
            assert page.evaluate("!!(window.CustomElements && document.createElement.toString().indexOf('foliate-') < 0)"), 'Polyfill nicht aktiv'

            # 12. Fehlerfall: Datei fehlt -> Meldung nennt Schritt und Grund, Protokoll zeigt ihn auch
            page.goto(BASE + '/web/index.html#/details?id=' + 'e' * 32)
            page.wait_for_selector('.lf-loading .lf-err', timeout=8000)
            err = page.inner_text('.lf-loading .lf-err')
            assert 'Datei laden' in err and '404' in err, 'Fehlermeldung ohne Grund: ' + err
            page.click('.lf-loading [data-act=log]')
            page.wait_for_selector('.lf-log pre')
            log = page.inner_text('.lf-log pre')
            assert 'Datei laden' in log and '404' in log and 'tok' not in log and '127.0.0.1' not in log, log
            shot(page, '10-protokoll')
            page.click('.lf-log [data-act=close]')

            # 13. Protokoll über das Menü der Bibliothek, bleibt nach Neuladen erhalten
            page.goto(BASE + '/web/index.html#/books?topParentId=' + 'a' * 32)
            page.reload()
            page.wait_for_selector('.lf-book')
            page.click('.lf-head [data-act=menu]')
            page.click('.lf-menu button:has-text("Protokoll")')
            page.wait_for_selector('.lf-log pre')
            assert '404' in page.inner_text('.lf-log pre'), 'Protokoll nach Neuladen leer'
            page.click('.lf-log [data-act=close]')

            # 14. Mobilansicht
            page.set_viewport_size({'width': 390, 'height': 800})
            page.goto(BASE + '/web/index.html#/books?topParentId=' + 'a' * 32)
            page.wait_for_selector('.lf-book')
            shot(page, '9-mobil')
            browser.close()
    finally:
        srv.terminate()
    real = [e for e in errors if 'ResizeObserver' not in e]
    assert not real, 'JavaScript-Fehler: ' + '; '.join(real)
    print('OK: alle Browser-Tests bestanden')


if __name__ == '__main__':
    main()
