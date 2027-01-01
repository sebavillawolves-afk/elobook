"""Compara traductores sin clave. Los textos de prueba fueron escritos para Elobook (no son de ninguna fuente)."""
import json, re, time, pathlib, traceback
import requests, torch
D = pathlib.Path(__file__).parent
T = [
 "Seventeen-year-old Ren has one rule: never stay in the same town for more than a month. But when a mysterious girl claims she can see the curse that follows him, he finds himself dragged into a centuries-old war between rival clans. To survive, he will have to trust the last person he should.",
 "After her sister vanishes without a trace, detective Clara Voss returns to the fishing village she swore she would never set foot in again. The locals are tight-lipped, the police chief is hiding something, and the tide keeps bringing back things that were meant to stay buried.",
 "The high school basketball team hasn't won a single game in three years. Enter Daichi, a hot-headed transfer student who has never touched a ball in his life. He only joined to impress the coach's daughter, but soon he's the one staying late to practice his shots.",
 "In a kingdom where magic is taxed and dragons are kept as livestock, a broke apprentice accidentally signs a contract with the most wanted demon in the land. What could possibly go wrong?",
 "Winner of the National Book Prize, this sweeping family saga follows four generations of women as they build, lose and rebuild a bakery in the shadow of war. Tender, funny and unflinching, it asks what we owe to those who came before us.",
 "Mei is an office worker by day and an anonymous webcomic artist by night. Her cold, perfectionist boss happens to be her biggest fan, and he has no idea who she is. (Includes one-shot.)",
]
frases = lambda t: re.findall(r'.+?[.?!](?:\)|(?=\s)|$)\s*', t) or [t]
def por_frases(f): return lambda t: ' '.join(f([x.strip() for x in frases(t)]))

def mymemory():
    def una(t):
        out = []
        for x in frases(t):  # límite de 500 bytes por consulta
            r = requests.get('https://api.mymemory.translated.net/get', params={'q': x.strip(), 'langpair': 'en|es'}, timeout=30).json()
            if str(r.get('responseStatus')) != '200': raise RuntimeError(r.get('responseDetails'))
            out.append(r['responseData']['translatedText']); time.sleep(1)
        return ' '.join(out)
    return una
def opus(nombre, prefijo=''):
    from transformers import MarianMTModel, MarianTokenizer
    tk, m = MarianTokenizer.from_pretrained(nombre), MarianMTModel.from_pretrained(nombre)
    def f(l):
        b = tk([prefijo + x for x in l], return_tensors='pt', padding=True)
        return tk.batch_decode(m.generate(**b, num_beams=4, max_length=400), skip_special_tokens=True)
    return por_frases(f)
def m2m():
    from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer
    n = 'facebook/m2m100_1.2B'
    tk, m = M2M100Tokenizer.from_pretrained(n, src_lang='en'), M2M100ForConditionalGeneration.from_pretrained(n, torch_dtype=torch.bfloat16)
    def f(l):
        b = tk(l, return_tensors='pt', padding=True)
        return tk.batch_decode(m.generate(**b, forced_bos_token_id=tk.get_lang_id('es'), num_beams=4, max_length=400), skip_special_tokens=True)
    return por_frases(f)
def nllb():
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
    n = 'facebook/nllb-200-distilled-600M'
    tk, m = AutoTokenizer.from_pretrained(n, src_lang='eng_Latn'), AutoModelForSeq2SeqLM.from_pretrained(n)
    def f(l):
        b = tk(l, return_tensors='pt', padding=True)
        return tk.batch_decode(m.generate(**b, forced_bos_token_id=tk.convert_tokens_to_ids('spa_Latn'), num_beams=4, max_length=400), skip_special_tokens=True)
    return por_frases(f)
def argos():
    import argostranslate.package as p, argostranslate.translate as t
    p.update_package_index()
    p.install_from_path(next(x for x in p.get_available_packages() if x.from_code == 'en' and x.to_code == 'es').download())
    return lambda x: t.translate(x, 'en', 'es')

R = {}
for nombre, crear in [('MyMemory', mymemory), ('Opus-MT grande', lambda: opus('Helsinki-NLP/opus-mt-tc-big-en-es')),
                      ('M2M100 1.2B (modelo de Cloudflare)', m2m), ('NLLB 600M', nllb), ('Argos', argos)]:
    try:
        t0 = time.time(); f = crear(); carga = time.time() - t0
        t0 = time.time(); R[nombre] = {'textos': [f(t) for t in T], 'segundosPorTexto': round((time.time() - t0) / len(T), 1), 'carga': round(carga)}
    except Exception as e:
        traceback.print_exc(); R[nombre] = {'error': str(e)[:300]}
    import gc, shutil; f = None; gc.collect(); shutil.rmtree(pathlib.Path.home() / '.cache/huggingface', ignore_errors=True)
    print(nombre, json.dumps(R[nombre], ensure_ascii=False), flush=True)
md = '# Prueba de traducción\n\nTextos de ejemplo propios, del inglés al español.\n\n'
for i, t in enumerate(T):
    md += f'## Texto {i+1}\n\n**Original:** {t}\n\n' + ''.join(f"**{n}:** {r['textos'][i]}\n\n" for n, r in R.items() if 'textos' in r)
md += '## Tiempos y fallas\n\n' + ''.join(f"- {n}: " + (f"{r['segundosPorTexto']} s por texto\n" if 'textos' in r else f"falló ({r['error']})\n") for n, r in R.items())
(D / 'resultados.md').write_text(md); (D / 'resultados.json').write_text(json.dumps(R, ensure_ascii=False, indent=1))
