"""Comprueba, desde la dirección real de la app, qué permite cada fuente al navegador.
Imprime los resultados; no guarda nada. Uso: python3 pruebas/navegador/fuentes.py"""
import json
from playwright.sync_api import sync_playwright
URL = 'https://sebavillawolves-afk.github.io/elobook/'
JS = r'''async () => {
  const out = [];
  const pedir = async (nombre, url, ver) => { const t = performance.now(); try { const r = await fetch(url); const x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} out.push([nombre, r.status, Math.round(performance.now() - t), ver && j ? ver(j) : x.slice(0, 300)]); return j; } catch (e) { out.push([nombre, 'FALLA', String(e)]); } await new Promise(r => setTimeout(r, 1100)); };
  const mm = (q, p) => 'https://api.mymemory.translated.net/get?' + new URLSearchParams({ q, langpair: p });
  await pedir('mymemory en|es', mm('The boy opened the old door and found a garden nobody remembered.', 'en|es'), j => j);
  await pedir('mymemory autodetect', mm("Le garçon ouvrit la vieille porte et trouva un jardin oublié.", 'Autodetect|es'), j => [j.responseData, j.quotaFinished, j.responseStatus, j.responseDetails]);
  await pedir('mymemory mas de 500', mm('word '.repeat(130), 'en|es'), j => [j.responseData, j.quotaFinished, j.responseStatus, j.responseDetails]);
  await pedir('mymemory es|es', mm('La casa.', 'es|es'), j => [j.responseData, j.quotaFinished, j.responseStatus, j.responseDetails]);
  const f = 'key,title,author_name,author_key,cover_i,edition_count,first_publish_year,number_of_pages_median,ratings_average,ratings_count,language,subject,editions,editions.key,editions.title,editions.language,editions.cover_i,editions.publisher';
  for (const p of [{ q: 'poeta chileno' }, { q: 'tokio blues murakami' }, { q: 'crimen y castigo' }, { q: 'la asistenta' }, { title: 'dune' }, { q: 'alas de sangre' }])
    await pedir('OL ' + JSON.stringify(p), 'https://openlibrary.org/search.json?' + new URLSearchParams({ ...p, fields: f, lang: 'es', limit: 6 }), j => [j.numFound, j.docs.map(d => ({ ...d, subject: d.subject?.slice(0, 8), language: d.language?.length }))]);
  await pedir('OL obra', 'https://openlibrary.org/works/OL8479867W.json', j => j);
  await pedir('OL ediciones', 'https://openlibrary.org/works/OL8479867W/editions.json?limit=200', j => [j.size, j.links, j.entries.length, j.entries.filter(e => (e.languages || []).some(l => l.key === '/languages/spa')).slice(0, 6)]);
  await pedir('OL obra redirigida/asistenta', 'https://openlibrary.org/works/OL27729743W.json', j => j);
  await pedir('OL obra harry', 'https://openlibrary.org/works/OL82563W/editions.json?limit=1000', j => [j.size, j.entries.length]);
  await pedir('OL ratings', 'https://openlibrary.org/works/OL8479867W/ratings.json', j => j);
  await pedir('OL autores', 'https://openlibrary.org/search/authors.json?q=alejandro%20zambra&limit=3', j => j);
  await pedir('wiki prefijo', 'https://es.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', generator: 'prefixsearch', gpssearch: 'habitos ato', gpslimit: 10, gpsprofile: 'fuzzy', prop: 'description|pageprops', ppprop: 'wikibase_item', redirects: 1, format: 'json', origin: '*' }), j => j);
  const color = async (u) => new Promise(s => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 4, 4); s(['ok', i.naturalWidth, i.naturalHeight, [...x.getImageData(0, 0, 1, 1).data]]); } catch (e) { s(String(e)); } }; i.onerror = () => s('no carga con CORS'); i.src = u; });
  out.push(['color de portada por id', await color('https://covers.openlibrary.org/b/id/8739161-M.jpg')]);
  out.push(['portada inexistente', await color('https://covers.openlibrary.org/b/id/99999999999-M.jpg?default=false')]);
  return out; }'''
with sync_playwright() as pw:
    nav = pw.chromium.launch(); p = nav.new_page()
    p.on('console', lambda m: print('consola:', m.text[:200]))
    p.goto(URL)
    for r in p.evaluate(JS): print(json.dumps(r, ensure_ascii=False)[:5000], '\n')
