"""Gera app/src/i18n/en.ts e es.ts a partir de tr1.py e tr2.py (pt, en, es).
Uso (na pasta app/):  python3 ../scripts/i18n/keys.py /tmp/keys.json && python3 ../scripts/i18n/gen.py /tmp/keys.json
Mostra as chaves usadas no código que ainda não têm tradução."""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from tr1 import T
from tr2 import T2
rows = T + T2
keys = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else []
have = {r[0] for r in rows}
missing = [k for k in keys if k not in have]
print('missing', len(missing))
for m in missing:
    print(' ', m)
out_dir = os.path.join(here, '..', '..', 'app', 'src', 'i18n')
for i, lang in ((1, 'en'), (2, 'es')):
    d = {r[0]: r[i] for r in rows}
    body = json.dumps(d, ensure_ascii=False, indent=2)
    open(os.path.join(out_dir, f'{lang}.ts'), 'w').write(
        f'/** Gerado por scripts/i18n/gen.py. A chave é o texto em português. */\nconst {lang}: Record<string, string> = {body}\nexport default {lang}\n')
