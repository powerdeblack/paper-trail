"""Saúde do servidor: cada rota que o app usa responde 200 com o formato esperado."""
import json, sys, urllib.request
P = sys.argv[1] if len(sys.argv) > 1 else 'https://geckobrain.gustacria.workers.dev'
WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
W = '4DKqZuLPUjVZoYEZFPwqQHasMaMqbWuj5773xcZuf8kx'  # carteira pública de exemplo do app
USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
checks = [
    ('ficha do token', f'/cg/onchain/networks/solana/tokens/{WIF}/info', lambda d: d['data']['attributes']['symbol']),
    ('pools do token', f'/cg/onchain/networks/solana/tokens/{WIF}/pools', lambda d: len(d['data']) > 0),
    ('maiores carteiras', f'/cg/onchain/networks/solana/tokens/{WIF}/top_holders', lambda d: len(d['data']['attributes']['holders']) > 0),
    ('saldos da carteira', f'/cg/onchain/wallets/{W}/balances?networks=solana', lambda d: 'balances' in d['data']['attributes']),
    ('resultado da carteira', f'/cg/onchain/wallets/{W}/pnl?networks=solana', lambda d: 'token_stats' in d['data']['attributes']),
    ('negociações da carteira', f'/cg/onchain/networks/solana/wallets/{W}/trades', lambda d: isinstance(d['data'], list)),
    ('radar', '/radar', lambda d: d is not None),
    ('narrativas', '/narratives', lambda d: d is not None),
    ('primeira entrada (blockchain)', f'/entry?w={W}&m={USDC}', lambda d: d is None or 'at' in d),
]
bad = 0
for name, path, ok in checks:
    try:
        with urllib.request.urlopen(urllib.request.Request(P + path, headers={'user-agent': 'paper-trail-debug'}), timeout=40) as r:
            d = json.load(r)
            assert ok(d), 'formato inesperado'
        print(f'OK    {name}')
    except Exception as e:
        bad += 1
        print(f'FALHA {name}: {str(e)[:120]}')
sys.exit(1 if bad else 0)
