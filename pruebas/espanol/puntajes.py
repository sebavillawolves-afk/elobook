"""Compara cuántas personas puntúan cada libro en Open Library y en Apple Books por país."""
import json
from urllib.parse import urlencode as q
from playwright.sync_api import sync_playwright
L = [('Cien años de soledad','García Márquez','One Hundred Years of Solitude'),('Hábitos atómicos','James Clear','Atomic Habits'),('La casa de los espíritus','Isabel Allende','The House of the Spirits'),('El nombre del viento','Patrick Rothfuss','The Name of the Wind'),('Dune','Frank Herbert','Dune'),('La asistenta','Freida McFadden','The Housemaid'),('Alas de sangre','Rebecca Yarros','Fourth Wing'),('Sapiens','Yuval Noah Harari','Sapiens'),('1984','George Orwell','1984'),('Crimen y castigo','Dostoyevsky','Crime and Punishment'),('El psicoanalista','John Katzenbach','The Analyst'),('Los detectives salvajes','Roberto Bolaño','The Savage Detectives'),('La tregua','Mario Benedetti','The Truce'),('Poeta chileno','Alejandro Zambra','Chilean Poet'),('Tokio blues','Haruki Murakami','Norwegian Wood'),('La paciente silenciosa','Alex Michaelides','The Silent Patient'),('El infinito en un junco','Irene Vallejo','Papyrus')]
with sync_playwright() as pw:
    n = pw.chromium.launch(); p = n.new_page(); p.goto('https://sebavillawolves-afk.github.io/elobook/')
    g = "async (u) => { try { const r = await fetch(u); return [r.status, await r.json()] } catch (e) { return [0, String(e)] } }"
    for es, a, en in L:
        r = p.evaluate(g, 'https://openlibrary.org/search.json?' + q({'q': f'{es} {a}', 'limit': 3, 'fields': 'title,ratings_average,ratings_count,readinglog_count,id_goodreads,id_librarything'}))
        d = (r[1].get('docs') or [{}])[0] if r[0] == 200 else {}
        print('OL |', es, '|', d.get('title'), d.get('ratings_average'), d.get('ratings_count'), 'registros', d.get('readinglog_count'), 'goodreads', len(d.get('id_goodreads') or []))
        for c, t in [('cl', es), ('es', es), ('mx', es), ('us', en), ('gb', en)]:
            r = p.evaluate(g, 'https://itunes.apple.com/search?' + q({'term': f'{t} {a}', 'country': c, 'media': 'ebook', 'limit': 10}))
            x = sorted([(y.get('userRatingCount') or 0, y.get('averageUserRating'), y.get('trackName')) for y in (r[1].get('results') or [])], key=lambda z: -z[0])[:2] if r[0] == 200 else r
            print('  AP', c, x); p.wait_for_timeout(2500)
    r = p.evaluate(g, 'https://itunes.apple.com/search?term=dune+frank+herbert&country=cl&media=ebook&limit=1'); print('CRUDO', json.dumps(r[1], ensure_ascii=False)[:1800])
    n.close()
