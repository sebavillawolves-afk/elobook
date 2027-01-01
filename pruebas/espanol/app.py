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
    ver = "() => [...document.querySelectorAll('.grande, .fila')].slice(0, 9).map(e => { const i = e.querySelector('img.portada'); return e.querySelector('b').innerText + ' [' + (i ? (i.src.includes('mzstatic') ? 'A' : 'OL') + (i.complete && i.naturalWidth ? '' : '?') : 'dibujada') + ' ' + (e.querySelector('.puntaje')?.innerText ?? '') + ']' })"
    ver = "() => [...document.querySelectorAll('.grande, .fila')].map(e => e.querySelector('b').innerText + ' [' + (e.getAttribute('href').match(/ap-|ol-|autor/)?.[0]) + ' ' + (e.querySelector('.puntaje')?.innerText ?? '') + ']' })".replace(' })', ')')
    for b, abrir in [('isabel allende/autor', 'hora antes del alba'), ('murakami/autor', 'muros inciertos'), ('freida mcfadden/autor', None), ('la hora antes del alba', 'hora antes del alba'), ('cien años de soledad', None), ('dune', None), ('poeta chileno', None)]:
        t = time.time(); p.goto(URL + '#/buscar/' + b); p.wait_for_function("() => document.querySelector('.grande') || /No hay|No enc/.test(document.querySelector('#destacado')?.innerText)")
        p.wait_for_function("() => !/Buscando|Completando|parecidos/.test(document.querySelector('#destacado').innerText)"); t2 = time.time() - t; p.wait_for_timeout(9000 if '/autor' in b else 800)
        x = p.evaluate(ver); print('FICHA', b, round(t2, 1), 's', len(x), 'libros |', x[:12], '| SOLO APPLE', [y for y in x if '[ap-' in y])
        e = p.locator(f'.grande:has-text("{abrir}"), .fila:has-text("{abrir}")') if abrir else None
        if not e or not e.count(): continue
        e.first.click(); p.wait_for_selector('[data-foco=actualizar], [data-foco=reintentar]'); print('FICHA   ->', p.url[-16:], p.locator('.libro-cuerpo').inner_text().replace('\n', ' ')[:420])
    p.goto(URL + '#/buscar/isabel allende/autor'); p.wait_for_selector('.grande img'); p.wait_for_timeout(6000)
    n = p.evaluate("(async () => (await (await caches.open('elobook-portadas-vistas')).keys()).length)()"); print('PORTADAS vistas guardadas', n)
    p.get_by_role('button', name='Inicio') ; p.locator('.grande').click(); p.wait_for_selector('.estados'); p.get_by_role('button', name='Leyendo', exact=True).click(); p.wait_for_selector('[data-foco=actualizar]'); p.wait_for_timeout(8000)
    ctx.set_offline(True); t = time.time(); p.reload(); p.wait_for_selector('.libro-cuerpo .sinopsis'); p.wait_for_selector('[data-foco=actualizar]')
    print('SIN CONEXION ficha', round(time.time() - t, 2), 's'); p.goto(URL + '#/'); p.wait_for_selector('.tapa img'); p.wait_for_timeout(500)
    print('SIN CONEXION portada', p.locator('.tapa img').first.evaluate('e => [e.complete, e.naturalWidth]')); p.screenshot(path=str(F / 'offline.png'))
    print('ERRORES', err); nav.close()
