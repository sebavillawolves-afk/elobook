"""Recorrido completo con las fuentes reales: buscar, ver la ficha, traducir y guardar.
Uso: python3 pruebas/navegador/real.py [carpeta de capturas] [dirección]. Necesita conexión."""
import functools, http.server, json, pathlib, sys, threading, time
from playwright.sync_api import sync_playwright
RAIZ = pathlib.Path(__file__).resolve().parents[2] / 'app'
CAPTURAS = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'capturas'); CAPTURAS.mkdir(exist_ok=True)
if len(sys.argv) > 2: URL = sys.argv[2]
else:
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(RAIZ)))
    threading.Thread(target=s.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{s.server_port}/'
with sync_playwright() as pw:
    nav = pw.chromium.launch(); c = {k: v for k, v in pw.devices['iPhone 13'].items() if k != 'default_browser_type'}
    p = nav.new_context(locale='es-CL', **c).new_page(); p.set_default_timeout(60000)
    errores = []; p.on('pageerror', lambda e: errores.append(str(e)))
    for i, (texto, titulo) in enumerate([('habitos ato', 'Hábitos'), ('cien años de so', 'Cien años de soledad'), ('la asistenta', 'La asistenta'), ('the housemaid', 'La empleada'), ('crimen y castigo', 'Crimen')]):
        p.goto(URL + '#/'); p.goto(URL + '#/buscar'); p.wait_for_selector('#q')
        t = time.time(); p.keyboard.type(texto, delay=60)
        p.wait_for_selector('.grande, #lista .boton'); p.wait_for_timeout(600); t1 = time.time() - t
        if i < 2: p.wait_for_selector('.grande img'); p.wait_for_timeout(1500)
        p.screenshot(path=str(CAPTURAS / f'{i}-sugerencias.png'))
        if i >= 2:
            t = time.time(); p.keyboard.press('Enter'); p.wait_for_selector('#lista:has-text("Por ahora solo"), h1'); p.wait_for_timeout(1500); p.screenshot(path=str(CAPTURAS / f'{i}-resultados.png'))
            print(texto, 'resultados', round(time.time() - t, 1), 's:', p.locator('#destacado').inner_text().replace('\n', ' / '), '|', [x.replace('\n', ' / ') for x in p.locator('.fila').all_inner_texts()][:6])
        t = time.time(); p.locator('.grande').click(); p.wait_for_selector('.libro-cuerpo')
        p.wait_for_function("!/Cargando la sinopsis|Traduciendo/.test(document.querySelector('.libro-cuerpo').innerText)")
        print(texto, 'sugerencia', round(t1, 1), 's, ficha', round(time.time() - t, 1), 's\n', p.locator('.libro-cuerpo').inner_text()[:1500], '\n')
        assert 'no tiene una sinopsis' not in p.locator('.libro-cuerpo').inner_text() or texto == 'la asistenta'
        assert titulo.lower() in p.locator('h1').inner_text().lower(), p.locator('h1').inner_text()
        p.get_by_role('button', name='Por leer', exact=True).click(); p.wait_for_timeout(2500)
        p.screenshot(path=str(CAPTURAS / f'{i}-ficha.png'), full_page=True)
    p.goto(URL + '#/biblioteca/porleer'); p.wait_for_timeout(2500); p.screenshot(path=str(CAPTURAS / 'biblioteca.png'))
    b = json.loads(p.evaluate("localStorage['elobook:biblioteca']")); print('guardadas', len(b['lecturas']), 'fichas', len(b['fichas']), 'bytes', len(json.dumps(b)), [f['color'] for f in b['fichas'].values()])
    assert len(b['lecturas']) == len(b['fichas']) == 5; assert not errores, errores
    nav.close()
