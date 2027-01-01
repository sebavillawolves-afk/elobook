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
    for b in ['cien años de soledad', 'la asistenta', 'dune', 'harry potter', 'sombra del viento', 'sapiens', 'isabel allende', 'habitos atomicos', 'murakami/autor', 'stephen king/autor', 'alejandro zambra/autor', 'julio verne/autor']:
        t = time.time(); p.goto(URL + '#/buscar/' + b); p.wait_for_function("() => document.querySelector('.grande') || /No hay|No enc/.test(document.querySelector('#destacado')?.innerText)"); t1 = time.time() - t
        x = [y.split('\n')[0] for y in p.locator('.grande, .fila').all_inner_texts()][:12]
        p.wait_for_function("() => !/Buscando|Completando|parecidos/.test(document.querySelector('#destacado').innerText)"); t2 = time.time() - t; p.wait_for_timeout(300)
        print('FICHA', b, '| primero', round(t1, 1), 's, completo', round(t2, 1), 's |', x, '=>', [y.split('\n')[0] for y in p.locator('.grande b, .fila b').all_inner_texts()][:6])
    p.goto(URL + '#/buscar/isabel allende/autor'); p.wait_for_selector('.grande img'); p.wait_for_timeout(6000)
    n = p.evaluate("(async () => (await (await caches.open('elobook-portadas-vistas')).keys()).length)()"); print('PORTADAS vistas guardadas', n)
    p.get_by_role('button', name='Inicio') ; p.locator('.grande').click(); p.wait_for_selector('.estados'); p.get_by_role('button', name='Leyendo', exact=True).click(); p.wait_for_selector('[data-foco=actualizar]'); p.wait_for_timeout(8000)
    ctx.set_offline(True); t = time.time(); p.reload(); p.wait_for_selector('.libro-cuerpo .sinopsis'); p.wait_for_selector('[data-foco=actualizar]')
    print('SIN CONEXION ficha', round(time.time() - t, 2), 's'); p.goto(URL + '#/'); p.wait_for_selector('.tapa img'); p.wait_for_timeout(500)
    print('SIN CONEXION portada', p.locator('.tapa img').first.evaluate('e => [e.complete, e.naturalWidth]')); p.screenshot(path=str(F / 'offline.png'))
    print('ERRORES', err); nav.close()
