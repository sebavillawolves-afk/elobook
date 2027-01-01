"""Prueba la app con las fuentes reales: contraportadas, autores, idiomas y descargas."""
import functools, http.server, pathlib, threading, time
from playwright.sync_api import sync_playwright
RAIZ = pathlib.Path(__file__).resolve().parents[2] / 'app'
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(RAIZ)))
threading.Thread(target=s.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{s.server_port}/'
F = pathlib.Path('capturas'); F.mkdir(exist_ok=True)
with sync_playwright() as pw:
    nav = pw.chromium.launch(); c = {k: v for k, v in pw.devices['iPhone 13'].items() if k != 'default_browser_type'}
    ctx = nav.new_context(locale='es-CL', **c); p = ctx.new_page(); p.set_default_timeout(60000)
    err = []; p.on('pageerror', lambda e: err.append(str(e)))
    p.goto(URL); p.wait_for_timeout(1500)
    for clave in ['OL382524A', 'OL2162284A']:
        for filtro in ['', ' AND language:(spa OR eng)']:
            for n, campos in [(100, 'x'), (40, 'x'), (40, 'sin')]:
                r = p.evaluate('''async ([q, n, c]) => { const m = await import('/js/openlibrary.js'); const t = performance.now(); let f = 'key,title,author_name,author_key,cover_i,edition_count,first_publish_year,language,number_of_pages_median,ratings_average,ratings_count,editions,editions.key,editions.title,editions.language,editions.cover_i,editions.publisher'; if (c === 'x') f += ',subject,author_alternative_name'; const r = await fetch('https://openlibrary.org/search.json?' + new URLSearchParams({ q, fields: f, lang: 'es', sort: 'editions', limit: n })); const x = await r.text(); return [r.status, Math.round(performance.now() - t), x.length] }''', [f'(author_key:{clave}){filtro}', n, campos]); print('SIN-', clave, filtro, n, campos, r); p.wait_for_timeout(1500)
    for a in ['garcia marques', 'julio verne']:
        t = time.time(); p.goto(URL + '#/buscar/' + a + '/autor'); p.wait_for_function("t => !/Buscando/.test(document.querySelector('#destacado').innerText) && document.querySelector('#lista').innerText.length > 20", arg=a); p.wait_for_timeout(200)
        print('AUTOR', a, round(time.time() - t, 1), 's |', p.locator('#destacado').inner_text().replace('\n', ' / ')[:90], '|', [x.split('\n')[0] for x in p.locator('.fila').all_inner_texts()][:45])
        if a == 'murakami': p.wait_for_timeout(1500); p.screenshot(path=str(F / 'autor.png'))
    for b in ['la sombra del viento', 'el principito', 'persepolis', 'los miserables']:
        p.goto(URL + '#/buscar/' + b); p.wait_for_selector('.grande img, #destacado:has-text("No hay")')
        if not p.locator('.grande').count(): print('FICHA', b, 'sin resultados'); continue
        p.wait_for_timeout(1500); t = time.time(); p.locator('.grande').click(); p.wait_for_selector('.libro-cuerpo'); p.wait_for_selector('.libro-cuerpo .sinopsis, .libro-cuerpo:has-text("no tiene una sinopsis")'); t1 = time.time() - t
        p.wait_for_selector('[data-foco=actualizar]'); t2 = time.time() - t
        x = p.locator('.libro-cuerpo').inner_text()
        print('FICHA', b, '->', p.locator('h1').inner_text(), '| texto', round(t1, 1), 's, completa', round(t2, 1), 's |', 'APPLE' if 'Apple Books' in x else 'TRADUCIDO' if 'Traducido' in x else 'OPEN LIBRARY', '|', p.locator('.sinopsis').first.inner_text().replace('\n', ' ¶ ')[:260] if p.locator('.sinopsis').count() else '')
    p.screenshot(path=str(F / 'ficha.png'))
    p.goto(URL + '#/buscar/isabel allende/autor'); p.wait_for_selector('.grande img'); p.wait_for_timeout(6000)
    n = p.evaluate("(async () => (await (await caches.open('elobook-portadas-vistas')).keys()).length)()"); print('PORTADAS vistas guardadas', n)
    p.get_by_role('button', name='Inicio') ; p.locator('.grande').click(); p.wait_for_selector('.estados'); p.get_by_role('button', name='Leyendo', exact=True).click(); p.wait_for_selector('[data-foco=actualizar]'); p.wait_for_timeout(8000)
    ctx.set_offline(True); t = time.time(); p.reload(); p.wait_for_selector('.libro-cuerpo .sinopsis'); p.wait_for_selector('[data-foco=actualizar]')
    print('SIN CONEXION ficha', round(time.time() - t, 2), 's'); p.goto(URL + '#/'); p.wait_for_selector('.tapa img'); p.wait_for_timeout(500)
    print('SIN CONEXION portada', p.locator('.tapa img').first.evaluate('e => [e.complete, e.naturalWidth]')); p.screenshot(path=str(F / 'offline.png'))
    print('ERRORES', err); nav.close()
