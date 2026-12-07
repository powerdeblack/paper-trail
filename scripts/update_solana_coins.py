"""Atualiza app/src/data/solana-coins.json: id da CoinGecko -> endereço do token na Solana.
Uso: python3 scripts/update_solana_coins.py  (precisa de acesso à API pela variável CG_BASE, ex. o proxy)"""
import json, os, urllib.request
base = os.environ.get("CG_BASE", "https://geckobrain.gustacria.workers.dev/cg")
d = json.load(urllib.request.urlopen(base + "/coins/list?include_platform=true"))
m = {c["id"]: c["platforms"]["solana"] for c in d if (c.get("platforms") or {}).get("solana")}
m["solana"] = "So11111111111111111111111111111111111111112"
json.dump(m, open(os.path.join(os.path.dirname(__file__), "../app/src/data/solana-coins.json"), "w"), separators=(",", ":"))
print(len(m), "tokens")
