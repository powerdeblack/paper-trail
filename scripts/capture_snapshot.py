"""Captura um retrato real da CoinGecko para o modo demonstração do app.
Uso: python3 scripts/capture_snapshot.py --wallets [rede:]A [rede:]B --tokens X Y > app/src/data/snapshot.json
A chave é injetada pelo ambiente; nunca vai para o repositório.
"""
import json, sys, time, argparse, urllib.request
B = "https://pro-api.coingecko.com/api/v3"
def get(p):
    err = None
    for _ in range(4):
        try:
            r = urllib.request.Request(B + p, headers={"x-cg-pro-api-key": "proxy-injected", "accept": "application/json"})
            return json.load(urllib.request.urlopen(r, timeout=40))
        except Exception as e:
            err = e; time.sleep(2)
    print("ERR", p, err, file=sys.stderr); return None
ap = argparse.ArgumentParser(); ap.add_argument("--wallets", nargs="+"); ap.add_argument("--tokens", nargs="+", help="endereço[:pool_da_curva]")
a = ap.parse_args()
out = {"capturedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "wallets": {}, "tokens": {}}
out["fx"] = get("/simple/price?ids=solana&vs_currencies=brl,usd")
for spec in a.wallets:
    net, _, w = spec.partition(":") if ":" in spec else ("solana", "", spec)
    rec = {"network": net, "wallet_address": w, "balances": [], "total_value_usd": 0}
    d = get(f"/onchain/wallets/{w}/balances?networks={net}") if net == "solana" else None
    if d: rec.update(d["data"]["attributes"]); rec["network"] = net
    pn = get(f"/onchain/wallets/{w}/pnl?networks={net}")
    if pn: rec["pnl"] = pn["data"]["attributes"]
    wt = get(f"/onchain/networks/{net}/wallets/{w}/trades")
    if wt: rec["trades"] = wt.get("data", [])[:60]
    out["wallets"][w] = rec
def compact(tr):
    x = tr["attributes"]
    return [x["block_number"], x["block_timestamp"], x["kind"], round(float(x["volume_in_usd"]), 2), x["tx_from_address"]]
for spec in a.tokens:
    tok, _, curve_addr = spec.partition(":")
    t = f"/onchain/networks/solana/tokens/{tok}"
    rec = {"info": (get(t + "/info") or {}).get("data", {}).get("attributes"),
           "holders": ((get(t + "/top_holders?holders=20") or {}).get("data", {}).get("attributes") or {}).get("holders", [])}
    pools = (get(t + "/pools?page=1") or {}).get("data", [])
    rec["pools"] = [{"address": p["attributes"]["address"], "name": p["attributes"]["name"], "dex": p["relationships"]["dex"]["data"]["id"],
                     "reserveUsd": float(p["attributes"]["reserve_in_usd"] or 0), "createdAt": p["attributes"]["pool_created_at"],
                     "volume24h": float(p["attributes"]["volume_usd"]["h24"] or 0)} for p in pools]
    swap = max((p for p in rec["pools"] if p["dex"] == "pumpswap"), key=lambda p: p["reserveUsd"], default=None)
    rec["swapTrades"] = []; rec["curveTrades"] = []; rec["liqEvents"] = []; rec["devTrades"] = []
    rec["curvePool"] = curve_addr or None
    if swap:
        d = get(f"/onchain/networks/solana/pools/{swap['address']}/trades?trade_volume_in_usd_greater_than=100")
        rec["swapTrades"] = [compact(x) for x in (d or {}).get("data", [])]
        ev = get(f"/onchain/networks/solana/pools/{swap['address']}/liquidity_events?kind=remove")
        rec["liqEvents"] = (ev or {}).get("data", [])[:15]
    if curve_addr:
        cur = ""; trades = []
        for _ in range(45):
            d = get(f"/onchain/networks/solana/pools/{curve_addr}/trades" + (f"?cursor={cur}" if cur else ""))
            if not d: break
            trades += [compact(x) for x in d.get("data", [])]
            cur = (d.get("meta") or {}).get("next_cursor")
            if not cur: break
        trades.sort(key=lambda t: (t[0], t[1]))
        rec["curveTrades"] = trades[:250] + [t for t in trades[250:] if t[3] >= 50]
        rec["curveTradeCount"] = len(trades)
    dev = (rec["info"] or {}).get("developer_address")
    if dev:
        d = get(f"/onchain/networks/solana/wallets/{dev}/trades")
        rec["devTrades"] = (d or {}).get("data", [])[:30]
    out["tokens"][tok] = rec
json.dump(out, sys.stdout, ensure_ascii=False)
