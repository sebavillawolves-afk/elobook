"""Prueba la app en un navegador real, en celular y computador.
Requiere Python con playwright. Uso: python3 pruebas/app/navegador.py [carpeta de capturas] [dirección]"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parents[2] / 'app'
CAPTURAS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

class Callado(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

if len(sys.argv) > 2:
    URL = sys.argv[2]
else:
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Callado, directory=str(RAIZ)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{s.server_port}/'

def totales(p):
    p.goto(URL + '#/biblioteca')
    return [int(x) for x in p.locator('.secciones b').all_inner_texts()]

def probar(nav, nombre, opciones):
    ctx = nav.new_context(locale='es-CL', timezone_id='America/Santiago', accept_downloads=True, **opciones)
    p = ctx.new_page()
    errores = []
    p.on('pageerror', lambda e: errores.append(str(e)))
    p.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    def foto(n):
        if CAPTURAS: p.screenshot(path=str(CAPTURAS / f'{nombre}-{n}.png'))
    def sin_desborde():
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'hay desborde horizontal en ' + p.url

    def repisas_bien():
        malas = p.evaluate('''() => [...document.querySelectorAll('.repisa')].filter(r => {
            const caja = r.getBoundingClientRect(), t = [...r.querySelectorAll('.portada')].map(x => x.getBoundingClientRect());
            const pad = parseFloat(getComputedStyle(r).paddingLeft);
            return Math.abs(t[0].left - caja.left - pad) > 1 || t.some(x => Math.abs(x.bottom - t[0].bottom) > 1 || Math.abs(x.width - t[0].width) > 1);
        }).length''')
        assert malas == 0, f'{malas} repisas desalineadas en {p.url}'

    p.goto(URL); p.wait_for_selector('.vacio'); foto('vacio')
    assert totales(p) == [0, 0, 0, 0]

    # Libro: un toque por estado, y fecha de término
    p.goto(URL + '#/libro/ej-anden')
    for e in ['Por leer', 'Leyendo', 'Abandonado', 'Leído']:
        p.get_by_role('button', name=e, exact=True).click()
        p.wait_for_selector(f'.estados [aria-pressed=true]:text-is("{e}")')
    assert 'Terminado el' in p.locator('.bajo-estado').inner_text()
    p.get_by_role('button', name='Cambiar fecha').click()
    p.fill('dialog input[type=date]', '2026-06-28')
    p.get_by_role('button', name='Guardar fecha').click()
    p.wait_for_selector('text=Terminado el 28 de junio de 2026'); p.wait_for_timeout(100)
    foto('libro'); sin_desborde()
    assert totales(p) == [0, 0, 1, 0]

    # Serie: uno a uno, por rango y deshacer
    p.goto(URL + '#/serie/ej-kuro')
    t6 = p.locator('[data-foco=tomo-6]')
    for e in ['Por leer', 'Leyendo', 'Leído']:
        t6.click(); p.wait_for_selector(f'[data-foco=tomo-6]:text-is("{e}")')
    p.select_option('[name=desde]', '1'); p.select_option('[name=hasta]', '4')
    p.get_by_role('button', name='Marcar 4').click()
    p.wait_for_selector('text=5 de 6 leídos'); foto('serie'); sin_desborde()
    if CAPTURAS: p.screenshot(path=str(CAPTURAS / f'{nombre}-serie-larga.png'), full_page=True)
    assert totales(p) == [0, 0, 6, 0]
    p.goto(URL + '#/serie/ej-kuro')
    p.select_option('[name=desde]', '5'); p.select_option('[name=hasta]', '5')
    p.get_by_role('button', name='Marcar 1').click(); p.wait_for_selector('text=6 de 6 leídos')
    p.get_by_role('button', name='Deshacer').click(); p.wait_for_selector('text=5 de 6 leídos')
    p.locator('[data-foco=tapa-1]').click(); p.wait_for_selector('dialog[open]'); foto('tomo')
    p.get_by_role('button', name='Abandonado', exact=True).click()
    assert totales(p) == [0, 0, 5, 1]

    # Persistencia, respaldo e importación
    p.reload(); assert totales(p) == [0, 0, 5, 1]
    p.goto(URL + '#/respaldo'); foto('respaldo'); sin_desborde()
    with p.expect_download() as d: p.get_by_role('button', name='Exportar 6 lecturas').click()
    archivo = d.value.path(); assert len(json.loads(pathlib.Path(archivo).read_text())['lecturas']) == 6
    p.get_by_role('button', name='Vaciar biblioteca').click(); p.get_by_role('button', name='Vaciar', exact=True).click()
    assert totales(p) == [0, 0, 0, 0]
    p.goto(URL + '#/respaldo'); p.set_input_files('#archivo', archivo)
    p.get_by_role('button', name='Importar', exact=True).click()
    p.wait_for_selector('text=Respaldo importado: 6 lecturas')
    assert totales(p) == [0, 0, 5, 1]

    # Lecturas de ejemplo: cada total coincide con las portadas que se ven
    p.goto(URL + '#/respaldo'); p.get_by_role('button', name='Cargar lecturas de ejemplo').click()
    p.get_by_role('button', name='Cargar ejemplo').click()
    t = totales(p); assert t == [3, 6, 9, 2], t
    for i, e in enumerate(['leyendo', 'porleer', 'leido', 'abandonado']):
        p.goto(URL + '#/biblioteca/' + e); p.wait_for_selector(f'.secciones [data-foco=sec-{e}][aria-current]')
        assert p.locator('.ejemplar').count() == t[i], e
    p.wait_for_timeout(7200)
    for r, n in [('', 'inicio'), ('biblioteca/leido', 'biblioteca'), ('explorar', 'explorar'), ('estadisticas', 'estadisticas'), ('serie/ej-espada', 'serie24')]:
        p.goto(URL + '#/' + r); p.wait_for_timeout(150); foto(n); sin_desborde(); repisas_bien()
    chicos = p.evaluate('''() => [...document.querySelectorAll('button, .menu a, select, input')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.outerHTML.slice(0, 80))''')
    assert not chicos, chicos

    # Volver regresa a la pantalla anterior
    p.goto(URL + '#/explorar'); p.locator('.titulo').first.click(); p.wait_for_selector('.ficha')
    p.get_by_role('button', name='Volver').click(); p.wait_for_selector('h1:text-is("Explorar")')
    assert not errores, errores
    ctx.close(); print(nombre, 'bien')

with sync_playwright() as pw:
    nav = pw.chromium.launch()
    c = pw.devices['iPhone 13']
    probar(nav, 'celular', {k: v for k, v in c.items() if k != 'default_browser_type'})
    probar(nav, 'chico', {'viewport': {'width': 320, 'height': 568}, 'has_touch': True, 'is_mobile': True})
    probar(nav, 'computador', {'viewport': {'width': 1280, 'height': 800}})
    nav.close()
