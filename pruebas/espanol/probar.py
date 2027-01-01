"""Compara fuentes de sinopsis en español y mide las portadas, desde la app publicada (mismos permisos que un usuario)."""
import json, sys
from playwright.sync_api import sync_playwright
L = [('Cien años de soledad','García Márquez'),('Hábitos atómicos','James Clear'),('La casa de los espíritus','Isabel Allende'),('El nombre del viento','Patrick Rothfuss'),('Dune','Frank Herbert'),('La asistenta','Freida McFadden'),('Alas de sangre','Rebecca Yarros'),('Sapiens','Yuval Noah Harari'),('1984','George Orwell'),('Crimen y castigo','Dostoievski'),('El psicoanalista','John Katzenbach'),('Los detectives salvajes','Roberto Bolaño'),('La tregua','Mario Benedetti'),('Harry Potter y la piedra filosofal','Rowling'),('El alquimista','Paulo Coelho'),('Poeta chileno','Alejandro Zambra'),('Tokio blues','Murakami'),('La paciente silenciosa','Alex Michaelides'),('El infinito en un junco','Irene Vallejo'),('Proyecto Hail Mary','Andy Weir')]
with sync_playwright() as pw:
    n = pw.chromium.launch(); p = n.new_page(); p.goto('https://sebavillawolves-afk.github.io/elobook/')
    get = """async (u) => { const t = performance.now(); try { const r = await fetch(u); const x = await r.text(); let j; try { j = JSON.parse(x) } catch {} return { s: r.status, ms: Math.round(performance.now()-t), j, x: j ? '' : x.slice(0,200) } } catch (e) { return { s: 0, e: String(e), ms: Math.round(performance.now()-t) } } }"""
    from urllib.parse import urlencode as q
    for t, a in L:
        print('##', t)
        for pais in ('cl', 'es', 'mx'):
            r = p.evaluate(get, 'https://itunes.apple.com/search?' + q({'term': f'{t} {a}', 'country': pais, 'media': 'ebook', 'limit': 8}))
            print(' apple', pais, r['s'], r['ms'], r.get('e',''), r.get('x',''), [(x.get('trackName'), x.get('artistName'), len(x.get('description') or ''), (x.get('description') or '')[:60]) for x in (r.get('j') or {}).get('results', [])[:3]])
            p.wait_for_timeout(1500)
        r = p.evaluate(get, 'https://es.wikipedia.org/w/api.php?' + q({'action':'query','generator':'search','gsrsearch':f'{t} {a} novela libro','gsrlimit':2,'prop':'extracts','explaintext':1,'format':'json','origin':'*'}))
        for x in sorted(((r.get('j') or {}).get('query') or {}).get('pages', {}).values(), key=lambda x: x['index']):
            e = x.get('extract', ''); print(' wiki', r['ms'], x['title'], len(e), [s.strip() for s in e.split('\n') if s.startswith('== ')][:6])
    for u in ['https://www.googleapis.com/books/v1/volumes?q=intitle:dune&langRestrict=es', 'https://inventaire.io/api/search?types=works&search=dune&lang=es&limit=3', 'https://hardcover.app/', 'https://openlibrary.org/search/authors.json?q=zambra&limit=8', 'https://openlibrary.org/search/authors.json?q=murakami&limit=8']:
        r = p.evaluate(get, u); print('otra', u, r['s'], r['ms'], r.get('e',''), json.dumps(r.get('j'), ensure_ascii=False)[:1500])
    ids = p.evaluate("async () => (await (await fetch('https://openlibrary.org/search.json?q=isabel+allende&limit=40&fields=cover_i')).json()).docs.map(d => d.cover_i).filter(Boolean)")
    for tam in 'SML':
        r = p.evaluate("""async ([ids, tam]) => { const t0 = performance.now(); const r = await Promise.all(ids.slice(0, 12).map(async (i) => { const t = performance.now(); try { const r = await fetch(`https://covers.openlibrary.org/b/id/${i}-${tam}.jpg`); const b = await r.blob(); return [Math.round(performance.now()-t), b.size, r.redirected, r.type, r.headers.get('cache-control')] } catch (e) { return String(e) } })); return [Math.round(performance.now()-t0), r] }""", [ids, tam])
        print('portadas', tam, r)
    n.close()
