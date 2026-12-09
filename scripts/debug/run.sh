#!/usr/bin/env bash
# Debug completo do Paper Trail: código, traduções, servidor e telas.
# Uso: bash scripts/debug/run.sh   (precisa de Node, Python 3 e Playwright com Chromium)
set -uo pipefail
cd "$(dirname "$0")/../.."
ROOT=$PWD; TMP=$(mktemp -d); fail=0
step() { echo; echo "== $1"; }

step "1. Tipos (TypeScript)"
(cd app && npx tsc --noEmit) && echo OK || fail=1

step "2. Regras dos hooks (evita tela quebrando ao carregar)"
(cd app && npx eslint src -f json > "$TMP/lint.json" 2>/dev/null; python3 - "$TMP/lint.json" <<'PY'
import json, sys
bad = [(f['filePath'].split('src/')[-1], m['line'], m['message'][:100]) for f in json.load(open(sys.argv[1])) for m in f['messages'] if m.get('ruleId') == 'react-hooks/rules-of-hooks']
for b in bad: print('FALHA', *b)
print('OK' if not bad else f'{len(bad)} problema(s)'); sys.exit(1 if bad else 0)
PY
) || fail=1

step "3. Traduções (pt, en, es)"
(cd app && python3 ../scripts/i18n/keys.py "$TMP/keys.json" >/dev/null && python3 ../scripts/i18n/gen.py "$TMP/keys.json" | tail -1 | tee "$TMP/i18n.txt"; grep -q "missing 0" "$TMP/i18n.txt" && echo OK) || fail=1

step "4. Servidor e CoinGecko"
python3 scripts/debug/health.py "${PROXY_URL:-https://geckobrain.gustacria.workers.dev}" || fail=1

step "5. Telas (navegador)"
(cd app && EXPO_PUBLIC_PROXY_URL="${PROXY_URL:-https://geckobrain.gustacria.workers.dev}" npx expo export -p web --output-dir "$TMP/web" > "$TMP/build.log" 2>&1) || { echo "FALHA build web:"; grep -iE "error|unable|cannot|failed|not found" "$TMP/build.log" | head -20; echo "--- fim do log:"; tail -15 "$TMP/build.log"; fail=1; }
PORT=${PORT:-8765}; python3 scripts/debug/serve.py "$TMP/web" $PORT & SRV=$!
sleep 2
node scripts/debug/sweep.js http://127.0.0.1:$PORT "${LANGS:-pt,en,es}" || fail=1
kill $SRV 2>/dev/null

echo; [ $fail = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: há falhas acima"
rm -rf "$TMP"; exit $fail
