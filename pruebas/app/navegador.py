"""Prueba la app en un navegador real, en celular y computador.
Requiere Python con playwright. Uso: python3 pruebas/app/navegador.py [carpeta de capturas] [dirección]"""
import base64, functools, http.server, json, pathlib, sys, threading, time
from urllib.parse import parse_qs, urlparse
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
    p.wait_for_selector('.secciones b')  # sin esto podía leer antes de que se dibujara
    r = [int(x) for x in p.locator('.secciones b').all_inner_texts()]
    return r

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
    # Compra: se marca aparte, sobrevive al cambio de estado y de fecha, y se ve en la biblioteca sin línea negra
    compra = lambda n: p.locator('.compra').get_by_role('button', name=n, exact=True)
    compra('Por comprar').click(); p.wait_for_selector('.compra [aria-pressed=true]:text-is("Por comprar")')
    assert 'Terminado el 28 de junio de 2026' in p.locator('.bajo-estado').inner_text()
    p.get_by_role('button', name='Abandonado', exact=True).click(); p.wait_for_selector('.estados [aria-pressed=true]:text-is("Abandonado")')
    p.get_by_role('button', name='Leído', exact=True).click(); p.wait_for_selector('.estados [aria-pressed=true]:text-is("Leído")')
    compra('Comprado').click(); p.wait_for_selector('.compra [aria-pressed=true]:text-is("Comprado")')
    foto('libro'); sin_desborde()
    p.goto(URL + '#/biblioteca/leido'); p.wait_for_selector('.pie small:text-is("Comprado")'); foto('compra')
    assert p.evaluate("getComputedStyle(document.querySelector('.repisa'), '::before').display") == 'none'
    p.reload(); p.wait_for_selector('.pie small:text-is("Comprado")')
    filtrar = lambda n: p.locator('.filtro-compra button', has_text=n).click()
    filtrar('Por comprar'); p.wait_for_selector('h2:text-is("No hay nada por comprar en esta sección")'); foto('filtro-vacio')
    filtrar('Comprados'); p.wait_for_selector('.filtro-compra [aria-pressed=true]:has-text("Comprados 1")')
    assert p.locator('.ejemplar').count() == 1; sin_desborde()
    filtrar('Todos'); p.wait_for_selector('.filtro-compra [aria-pressed=true]:has-text("Todos 1")')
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
    p.goto(URL + '#/biblioteca/leido'); p.wait_for_selector('[data-foco=sec-leido][aria-current]')
    p.select_option('#orden', 'autor'); p.wait_for_selector('.anio')
    autores = p.locator('.orden h2, .anio').all_inner_texts()
    assert len(autores) == len(set(autores)) > 2 and p.locator('.ejemplar').count() == t[2], autores
    foto('por-autor-biblioteca'); sin_desborde(); repisas_bien(); p.select_option('#orden', 'fecha')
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

# ---------- Buscador, con respuestas simuladas de cada fuente ----------
PIXEL = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAEElEQVR4nGOQsV4BRwzIHAA0YAThCtjVhQAAAABJRU5ErkJggg==')
def doc(n, titulo, autor='Ana Prado', clave='OL7A', **k):
    return {'key': f'/works/OL{n}W', 'title': titulo, 'author_name': [autor], 'author_key': [clave], 'edition_count': 9, 'first_publish_year': 2001, 'number_of_pages_median': 320, 'ratings_average': 4.2, 'ratings_count': 50, 'cover_i': n, 'subject': ['Fantasy'], **k}
FARO = doc(1, 'The Lighthouse', editions={'docs': [{'title': 'El faro dormido', 'language': ['spa'], 'cover_i': 1}]})
OTRO = doc(2, 'El puerto', cover_i=404)
FRANCES = doc(5, 'Le phare endormi', language=['fre'])
CATALAN = doc(6, 'El far adormit', language=['cat'])
CONTRA = '«Una joya.» <b>El Diario</b><br /><br />Marina vuelve al pueblo para cuidar el faro que dejó su padre, y descubre que alguien escribe por las noches en el libro de guardia.<br /><br />La crítica ha dicho:<br /><br />«Brillante.»'
INGLES = 'The old lighthouse keeper finds a letter that was written by his own hand. He does not remember it, and the sea is rising.'

def simular(ctx, estado):
    def responder(ruta):
        u = urlparse(ruta.request.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}; h = u.netloc
        estado['pedidos'].append(h + u.path)
        dar = lambda j, s=200: ruta.fulfill(status=s, body=json.dumps(j), headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'})
        if 'mzstatic' in h: return ruta.fulfill(body=PIXEL, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/png'})
        if h == 'covers.openlibrary.org':
            return ruta.fulfill(status=404) if '404' in u.path else ruta.fulfill(body=PIXEL, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/png'})
        if estado.get('caidas'): return ruta.abort()
        if h == 'es.wikipedia.org':
            t = q.get('gpssearch', '')
            paginas = [{'index': 1, 'title': 'El faro dormido', 'description': 'novela de Ana Prado', 'pageprops': {'wikibase_item': 'Q1'}}, {'index': 2, 'title': 'Ana Prado', 'description': 'escritora chilena', 'pageprops': {'wikibase_item': 'Q2'}}] if t.startswith(('el f', 'el pharo')) else []
            return dar({'query': {'pages': {str(x['index']): x for x in paginas}}})
        if u.path == '/search.json' and estado.get('lenta'): time.sleep(1.5)
        if h == 'openlibrary.org' and estado.get('sinOL'): return ruta.abort()
        if u.path == '/lookup' and estado.get('apple'): return dar({'results': [{'kind': 'ebook', 'trackName': 'La boya (Costa 1)', 'artistName': 'Ana Prado', 'trackViewUrl': 'https://books.apple.com/cl/book/id77', 'description': 'Una mujer encuentra una boya en la playa y decide seguir su rastro por la costa.', 'genres': ['Libros', 'Ficción'], 'releaseDate': '2026-11-02T08:00:00Z', 'artworkUrl100': 'https://is1-ssl.mzstatic.com/image/thumb/P1/v4/b.jpg/100x100bb.jpg'}]})
        if h == 'itunes.apple.com':
            return dar({'results': [
                {'trackName': 'El faro dormido', 'artistName': 'Ana Prado', 'trackViewUrl': 'https://books.apple.com/cl/book/id1', 'description': CONTRA, 'userRatingCount': 1000, 'averageUserRating': 4.5, 'artworkUrl100': 'https://is1-ssl.mzstatic.com/image/thumb/P1/v4/a.jpg/100x100bb.jpg'},
                {'kind': 'ebook', 'trackName': 'La boya', 'artistName': 'Ana Prado', 'trackViewUrl': 'https://books.apple.com/cl/book/id77', 'description': 'Una mujer encuentra una boya en la playa y decide seguir su rastro por la costa, hasta que el mar le devuelve una historia que no quería recordar.', 'userRatingCount': 20, 'averageUserRating': 4, 'genres': ['Libros', 'Ficción'], 'releaseDate': '2026-11-02T08:00:00Z', 'artworkUrl100': 'https://is1-ssl.mzstatic.com/image/thumb/P1/v4/b.jpg/100x100bb.jpg'},
                {'trackName': 'El far adormit', 'artistName': 'Ana Prado', 'trackViewUrl': 'https://books.apple.com/cl/book/id2', 'description': 'La Marina torna al poble.'}] if estado.get('apple') else []})
        if u.path == '/search/authors.json':
            return dar({'docs': [{'key': 'OL8A', 'name': 'Luis Prado', 'readinglog_count': 2, 'work_count': 3, 'top_work': 'Otro'}, {'key': 'OL7A', 'name': 'Ana Prado', 'readinglog_count': 90, 'work_count': 2, 'top_work': 'El faro dormido'}] if 'prado' in q['q'].lower() else []})
        if h == 'www.wikidata.org' and q.get('list') == 'search':
            s = q['srsearch']; ids = ['Q1'] if 'P648=OL1W' in s else ['Q1', 'Q11', 'Q13'] if 'P179=Q50' in s else []
            return dar({'query': {'searchinfo': {'totalhits': len(ids)}, 'search': [{'title': x} for x in ids]}})
        if h == 'www.wikidata.org' and q.get('action') == 'wbgetentities':
            v = lambda x: {'rank': 'normal', 'mainsnak': {'datavalue': {'value': x}}}
            tomo = lambda t, n, ol: {'labels': {'es': {'value': t}}, 'claims': {'P50': [v({'id': 'Q2'})], 'P648': [v(ol)] if ol else [], 'P179': [{**v({'id': 'Q50'}), 'qualifiers': {'P1545': [{'datavalue': {'value': n}}]}}]}}
            todo = {'Q50': {'labels': {'es': {'value': 'Costa'}}}, 'Q1': tomo('El faro dormido', '2', 'OL1W'), 'Q11': tomo('El puerto', '1', 'OL2W'), 'Q13': tomo('La marea & el <fin>', '3', None)}
            return dar({'entities': {x: todo[x] for x in q['ids'].split('|')}})
        if h == 'www.wikidata.org':
            return dar({'claims': {'P648': [{'mainsnak': {'datavalue': {'value': 'OL1W' if q.get('entity') == 'Q1' else 'OL7A'}}}]}})
        if h == 'api.mymemory.translated.net':
            if estado.get('cuota'): return dar({'responseData': {'translatedText': 'MYMEMORY WARNING: YOU USED ALL'}, 'responseStatus': 200})
            return dar({'responseData': {'translatedText': 'El viejo farero encuentra una carta <b>escrita</b> por su propia mano.'}, 'responseStatus': 200})
        if u.path == '/search.json':
            b = q['q']
            return dar({'docs': [FARO] if 'OL1W' in b else [OTRO] if 'OL2W' in b else [FARO, OTRO, FRANCES, CATALAN] if 'author_key' in b else [FARO, {**FARO, 'key': '/works/OL3W', 'edition_count': 1}] if 'faro dormido' in b and 'pharo' not in b else []})
        if u.path.endswith('editions.json'): return dar({'entries': [{'title': 'El faro dormido', 'languages': [{'key': '/languages/spa'}], 'publishers': ['Alba'], 'number_of_pages': 311}] if 'OL1W' in u.path else []})
        return dar({'title': 'The Lighthouse', 'description': INGLES, 'subjects': ['Fantasy'], 'type': {'key': '/type/work'}})
    ctx.route(lambda u: not u.startswith(URL), responder)

def probar_buscador(nav, nombre, opciones):
    ctx = nav.new_context(locale='es-CL', timezone_id='America/Santiago', accept_downloads=True, service_workers='block', **opciones)
    estado = {'pedidos': []}; simular(ctx, estado)
    p = ctx.new_page(); errores = []
    p.on('pageerror', lambda e: errores.append(str(e)))
    def foto(n, larga=False):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'hay desborde en ' + n
        if CAPTURAS: p.screenshot(path=str(CAPTURAS / f'{nombre}-{n}.png'), full_page=larga)
    veces = lambda t: sum(t in x for x in estado['pedidos'])

    # Sugerencias mientras se escribe: no pregunta por cada letra, y trae la portada del primero
    p.goto(URL); p.locator('.ir-buscar').click(); p.wait_for_selector('#q:focus'); foto('buscar-vacio')
    p.keyboard.type('el f', delay=40); p.wait_for_selector('.grande:has-text("El faro dormido")')
    assert veces('wikipedia') == 1, estado['pedidos']
    p.wait_for_selector('.grande img'); assert p.locator('#q').input_value() == 'el f'
    assert p.locator('mark').first.inner_text() == 'El'
    p.wait_for_function("document.querySelector('.buscar-arriba').style.background.includes('rgb')"); foto('sugerencias')
    p.locator('.fila:has-text("Ana Prado")').click(); p.wait_for_selector('h1:text-is("Libros de Ana Prado")'); foto('autor')
    assert 'phare' not in p.locator('.buscar').inner_text() and 'adormit' not in p.locator('.buscar').inner_text(), 'aparecen libros en otros idiomas'
    assert p.locator('.modos [aria-pressed=true]').inner_text() == 'Solo autor'
    p.get_by_role('button', name='Volver').click(); p.wait_for_selector('.grande:has-text("El faro dormido")')
    assert p.locator('#q').input_value() == 'el f'

    # Quizás quisiste decir
    p.goto(URL + '#/buscar/el pharo dormido'); p.wait_for_selector('h1:text-is("Quizás quisiste decir")')
    assert 'El faro dormido' in p.locator('.grande').inner_text() and 'El puerto' in p.locator('#lista').inner_text()
    p.wait_for_selector('.fila svg.portada'); foto('quizas')  # portada que no carga: se dibuja
    p.goto(URL + '#/buscar/xyzxyz qwerty'); p.wait_for_selector('#destacado:has-text("No hay resultados para")'); p.wait_for_selector('#lista:has-text("apellido")'); foto('nada')

    # Buscar, sin duplicados, abrir la ficha, traducir y guardar
    p.goto(URL + '#/buscar'); p.fill('#q', 'faro dormido'); p.keyboard.press('Enter'); p.wait_for_selector('#lista:has-text("Por ahora solo hay libros")')
    assert p.locator('.grande').count() == 1 and p.locator('.fila').count() == 0
    p.locator('.grande').click(); p.wait_for_selector('.libro-cuerpo'); assert 'no tiene una sinopsis' not in p.locator('.libro-cuerpo').inner_text()
    p.wait_for_selector('text=Traducido automáticamente'); p.wait_for_selector('.seccion .ejemplar')
    cuerpo = p.locator('.libro-cuerpo').inner_text()
    assert '<b>escrita</b>' in cuerpo and '(50 lectores, Open Library)' in cuerpo and '311' in cuerpo and 'Fantasía' in cuerpo, cuerpo
    p.get_by_role('button', name='Ver texto original').click(); p.wait_for_selector('text=lighthouse keeper')
    p.get_by_role('button', name='Ver traducción').click()
    p.get_by_role('button', name='Por leer', exact=True).click(); p.wait_for_selector('[aria-pressed=true]:text-is("Por leer")')
    p.wait_for_timeout(300); foto('ficha-real', True)
    assert totales(p) == [0, 1, 0, 0]
    f = p.evaluate("JSON.parse(localStorage['elobook:biblioteca']).fichas['ol-OL1W']")
    assert f['titulo'] == 'El faro dormido' and f['traducida'] and f['color'] and f['paginas'] == 311, f

    # Quitar y deshacer conserva los datos
    p.goto(URL + '#/libro/ol-OL1W'); p.get_by_role('button', name='Quitar de mi biblioteca').click()
    p.get_by_role('button', name='Deshacer').click(); p.wait_for_selector('[aria-pressed=true]:text-is("Por leer")')
    assert p.evaluate("JSON.parse(localStorage['elobook:biblioteca']).fichas['ol-OL1W'].titulo") == 'El faro dormido'

    # Respaldo: otro equipo, sin conexión a las fuentes, abre la ficha con su traducción
    p.goto(URL + '#/respaldo')
    with p.expect_download() as d: p.get_by_role('button', name='Exportar 1 lectura').click()
    archivo = d.value.path()
    ctx2 = nav.new_context(locale='es-CL', service_workers='block', **opciones); estado2 = {'pedidos': [], 'caidas': True}; simular(ctx2, estado2)
    p2 = ctx2.new_page(); p2.on('pageerror', lambda e: errores.append(str(e)))
    p2.goto(URL + '#/respaldo'); p2.set_input_files('#archivo', archivo); p2.get_by_role('button', name='Importar', exact=True).click()
    p2.wait_for_selector('text=Respaldo importado: 1 lectura'); assert totales(p2) == [0, 1, 0, 0]
    p2.goto(URL + '#/libro/ol-OL1W'); p2.wait_for_selector('text=El viejo farero')
    p2.goto(URL + '#/buscar/faro'); p2.wait_for_selector('text=Open Library no responde ahora', timeout=60000)
    assert 'El faro dormido' in p2.locator('.grande').inner_text()
    if CAPTURAS: p2.screenshot(path=str(CAPTURAS / f'{nombre}-caida.png'))
    p2.goto(URL + '#/libro/ol-OL9W'); p2.wait_for_selector('text=No pudimos abrir este libro', timeout=60000)
    # Al volver la fuente, Reintentar funciona. Con la cuota agotada se ve el texto original.
    estado2.update(caidas=False, cuota=True)
    p2.goto(URL + '#/libro/ol-OL2W'); p2.wait_for_selector('text=No se pudo traducir por ahora'); assert 'lighthouse keeper' in p2.locator('.sinopsis').inner_text()
    n = sum('mymemory' in x for x in estado2['pedidos']); assert n == 1, n
    ctx2.close()
    chicos = p.evaluate('''() => [...document.querySelectorAll('button, .fila, input')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.outerHTML.slice(0, 80))''')
    assert not chicos, chicos
    assert not errores, errores
    ctx.close(); print(nombre, 'buscador bien')

def probar_mejoras(nav, nombre, opciones):
    '''Contraportada en español, autor, mantener apretado, descargas e Inicio sin línea.'''
    ctx = nav.new_context(locale='es-CL', timezone_id='America/Santiago', service_workers='block', **opciones)
    estado = {'pedidos': [], 'apple': True}; simular(ctx, estado)
    p = ctx.new_page(); errores = []; p.on('pageerror', lambda e: errores.append(str(e)))
    def foto(n):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'hay desborde en ' + n
        if CAPTURAS: p.screenshot(path=str(CAPTURAS / f'{nombre}-{n}.png'))
    veces = lambda t: sum(t in x for x in estado['pedidos'])
    def esperar(js):
        for _ in range(100):
            if p.evaluate(js): return
            p.wait_for_timeout(100)
        raise AssertionError('no se cumplió: ' + js[:90])
    def apretar(sel):
        c = p.locator(sel).first.bounding_box(); p.mouse.move(c['x'] + 20, c['y'] + 30); p.mouse.down(); p.wait_for_selector('dialog[open]'); p.mouse.up(); p.wait_for_timeout(80)
        assert p.locator('dialog[open]').count() == 1, 'la ventana se cerró al soltar'

    # Por autor: se escribe solo el apellido y se ofrecen los otros con ese nombre
    p.goto(URL + '#/buscar'); p.get_by_role('button', name='Solo autor').click(); p.fill('#q', 'prado'); p.keyboard.press('Enter')
    p.wait_for_selector('h1:text-is("Libros de Ana Prado")'); assert 'Luis Prado' in p.locator('#lista').inner_text(); foto('por-autor')
    # Mantener apretada la portada guarda sin abrir la ficha, y la descarga queda hecha
    antes = p.url; apretar('.grande'); foto('apretada'); assert p.url == antes
    p.locator('dialog').get_by_role('button', name='Leyendo', exact=True).click(); p.wait_for_selector('.grande .estado-ya:text-is("Leyendo")')
    esperar('''async () => { const b = await new Promise(r => { const q = indexedDB.open('elobook-cache'); q.onsuccess = () => r(q.result) }); return await new Promise(r => { const q = b.transaction('datos').objectStore('datos').get('ficha2:ol-OL1W'); q.onsuccess = () => r(Boolean(q.result?.valor?.t && q.result.vence === null)) }) }''')
    esperar("async () => (await (await caches.open('elobook-portadas-guardadas')).keys()).length === 2")
    # Un libro que solo tiene Apple no desaparece: se abre, se guarda y queda en el respaldo
    assert p.locator('.fila:has-text("La boya")').count() == 1
    p.locator('.fila:has-text("La boya")').click(); p.wait_for_selector('text=No encontramos este libro en Open Library'); p.wait_for_selector('text=Una mujer encuentra una boya')
    assert p.url.endswith('/libro/ap-77') and '2026' in p.locator('.datos').inner_text() and 'Ficción' in p.locator('.datos').inner_text(); foto('solo-apple')
    p.get_by_role('button', name='Por leer', exact=True).click(); p.wait_for_selector('[aria-pressed=true]:text-is("Por leer")'); p.wait_for_timeout(300); p.reload(); assert totales(p) == [1, 1, 0, 0]
    assert p.evaluate("JSON.parse(localStorage['elobook:biblioteca']).fichas['ap-77'].fuente") == 'Apple Books'
    p.goto(URL + '#/libro/ap-77'); p.wait_for_selector('[data-foco=actualizar]'); p.wait_for_timeout(5000); p.get_by_role('button', name='Quitar de mi biblioteca').click(); p.wait_for_timeout(200)
    # Un toque normal sigue abriendo la ficha: texto de la editorial, justificado y sin traducir
    estado['caidas'] = True; n = len([x for x in estado['pedidos'] if 'covers' not in x and 'mzstatic' not in x]); p.reload(); p.goto(URL + '#/libro/ol-OL1W'); p.wait_for_selector('text=Marina vuelve al pueblo')
    t = p.locator('.libro-cuerpo').inner_text(); assert 'joya' not in t and 'Brillante' not in t and 'Ver en Apple Books' in t and '311' in t and '(4.000 lectores, Apple Books)' in t, t
    assert 'mzstatic' in p.locator('.libro-tapa img').get_attribute('src')
    assert p.locator('.sinopsis').evaluate('e => getComputedStyle(e).textAlign') == 'justify' and veces('mymemory') == 0
    assert len([x for x in estado['pedidos'] if 'covers' not in x and 'mzstatic' not in x]) == n, 'la ficha descargada volvió a pedir datos'
    # Saga: antes y después, en orden, también sin conexión
    p.wait_for_selector('.saga'); saga = p.locator('.saga').inner_text()
    assert saga.index('Libro 2 de la saga Costa') < saga.index('Antes de este') < saga.index('El puerto') < saga.index('Después de este') < saga.index('La marea & el <fin>'), saga
    assert p.locator('.saga a:text-is("El puerto")').get_attribute('href') == '#/libro/ol-OL2W'
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.locator('.saga').scroll_into_view_if_needed(); foto('saga')
    foto('contraportada'); estado['caidas'] = False
    p.locator('.autor a').click(); p.wait_for_selector('h1:text-is("Libros de Ana Prado")')
    p.goto(URL + '#/'); p.wait_for_selector('.ejemplar'); assert p.locator('.repisa').evaluate("e => getComputedStyle(e, '::before').display") == 'none'; foto('inicio-real')
    apretar('.tapa'); p.locator('dialog').get_by_role('button', name='Leído', exact=True).click(); assert totales(p) == [0, 0, 1, 0]
    assert not errores, errores
    ctx.close()
    # Con Open Library lenta, los títulos de Apple aparecen antes y se reemplazan; también se pueden abrir
    ctx = nav.new_context(locale='es-CL', service_workers='block', **opciones); estado = {'pedidos': [], 'apple': True, 'lenta': True}; simular(ctx, estado)
    p = ctx.new_page(); p.on('pageerror', lambda e: errores.append(str(e)))
    p.goto(URL + '#/buscar/faro dormido'); p.wait_for_selector('#destacado:has-text("Completando la lista") .grande img[src*=mzstatic]'); foto('adelanto')
    assert 'adormit' not in p.locator('.buscar').inner_text()
    p.wait_for_selector('.grande em:has-text("320")'); assert 'mzstatic' in p.locator('.grande img').get_attribute('src') and p.locator('.grande').count() == 1
    p.goto(URL + '#/buscar/prado/autor'); p.wait_for_selector('#destacado:has-text("Completando la lista") .grande'); p.locator('.grande').click()
    p.wait_for_url('**/libro/ol-OL1W'); p.wait_for_selector('text=Marina vuelve al pueblo')
    estado.update(sinOL=True, lenta=False); p.goto(URL + '#/buscar/ana prado faro'); p.wait_for_selector('#lista:has-text("Open Library no responde ahora")', timeout=60000); assert 'El faro dormido' in p.locator('.grande').inner_text()
    assert not errores, errores
    ctx.close(); print(nombre, 'mejoras bien')

with sync_playwright() as pw:
    nav = pw.chromium.launch()
    c = pw.devices['iPhone 13']
    probar(nav, 'celular', {k: v for k, v in c.items() if k != 'default_browser_type'})
    probar(nav, 'chico', {'viewport': {'width': 320, 'height': 568}, 'has_touch': True, 'is_mobile': True})
    probar(nav, 'computador', {'viewport': {'width': 1280, 'height': 800}})
    probar_buscador(nav, 'celular', {k: v for k, v in c.items() if k != 'default_browser_type'})
    probar_buscador(nav, 'chico', {'viewport': {'width': 320, 'height': 568}, 'has_touch': True, 'is_mobile': True})
    probar_buscador(nav, 'computador', {'viewport': {'width': 1280, 'height': 800}})
    probar_mejoras(nav, 'celular', {k: v for k, v in c.items() if k != 'default_browser_type'})
    probar_mejoras(nav, 'chico', {'viewport': {'width': 320, 'height': 568}, 'has_touch': True, 'is_mobile': True})
    probar_mejoras(nav, 'computador', {'viewport': {'width': 1280, 'height': 800}})
    nav.close()
