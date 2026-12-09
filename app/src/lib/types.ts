export type Balance = {
  address: string
  name: string
  symbol: string
  token_type: string
  balance: string
  balance_raw?: string
  decimals?: number
  price_usd: string | null
  value_usd: string | null
  h24_price_change_percentage: string | null
  total_reserve_in_usd: string | null
  /** Ícone do token (CoinGecko), quando conhecido. */
  img?: string
}
export type PnlStat = {
  address: string
  name: string
  symbol: string
  realized_pnl_usd: string | null
  unrealized_pnl_usd: string | null
  average_buy_price_usd: string | null
  average_sell_price_usd: string | null
  total_buy_count: number
  total_sell_count: number
  total_buy_token_amount: string
  total_sell_token_amount: string
  total_buy_usd: string
  total_sell_usd: string
}
export type WalletData = {
  network?: string
  trades?: any[]
  wallet_address: string
  total_value_usd: number | string
  balances: Balance[]
  pnl?: { total_realized_pnl_usd: string; total_unrealized_pnl_usd: string; total_tokens?: number; token_stats: PnlStat[] }
}
// [block, timestamp, kind, usd, wallet]
export type Trade = [number, string, 'buy' | 'sell', number, string]
export type HolderRow = { rank: number; address: string; label: string | null; percentage: string; value: string | null }
export type PoolRow = { address: string; name: string; dex: string; reserveUsd: number; createdAt: string; volume24h: number }
export type TokenReport = {
  info: {
    name: string
    symbol: string
    image_url?: string | null
    websites?: string[] | null
    twitter_handle?: string | null
    telegram_handle?: string | null
    discord_url?: string | null
    description?: string | null
    developer_address?: string | null
    developer_holding_percentage?: string | null
    launchpad_details?: { graduation_percentage: number | null; completed: boolean; completed_at?: string; migrated_destination_pool_address?: string } | null
    holders?: { count: number; distribution_percentage?: { top_10?: string; '11_20'?: string; '21_40'?: string; rest?: string } }
    /** Quem ainda pode criar tokens novos ou congelar carteiras ("no" quando ninguém pode). */
    mint_authority?: string | null
    freeze_authority?: string | null
    is_honeypot?: string | null
    gt_score?: number | null
    gt_score_details?: Record<string, number> | null
    gt_verified?: boolean
  } | null
  holders: HolderRow[]
  pools: PoolRow[]
  swapTrades: Trade[]
  curveTrades: Trade[]
  curveTradeCount?: number
  curvePool?: string | null
  /** 'launch': negociações desde o lançamento (curva); '24h': só as últimas 24 horas */
  scope?: 'launch' | 'recent' | '24h'
  devTrades: any[]
  liqEvents: any[]
  /** Velas diárias da maior pool: [início do dia (s), abertura, máxima, mínima, fechamento, volume US$] */
  candles?: Candle[]
  /** Velas horárias, quando a pool tem poucos dias. */
  hourly?: Candle[]
  mainPool?: { name: string; dex: string; address?: string } | null
  /** Mercado do token agora (CoinGecko): preço, oferta, valor de mercado e quem negociou em 24h. */
  market?: TokenMarket | null
  /** Retrato das pools da Solana agora (do radar), para comparar. */
  base?: { n: number; at: string; ratio: number[]; perTrader: number[]; tradesPer: number[] }
  /** Alavancagem: apostas abertas em contratos perpétuos (Binance, Hyperliquid) e funding. */
  leverage?: { oi: number; funding: number | null; venues: { name: string; oi: number; funding: number | null }[] } | null
  /** Ficha da moeda na CoinGecko, quando listada. */
  coin?: CoinFacts | null
}
export type Candle = [number, number, number, number, number, number]
export type CoinFacts = { id: string; rank: number | null; high24?: number | null; low24?: number | null; ath: number | null; athDate: string | null; athChange: number | null; atl: number | null; atlDate: string | null; price: number | null; mcap: number | null; categories: string[]; circ?: number | null; total?: number | null; max?: number | null; maxInfinite?: boolean; circAgo?: { d30: number; d90: number | null; days: number } | null; links?: CoinLinks; desc?: string | null }
export type CoinLinks = { home: string[]; whitepaper: string | null; x: string | null; telegram: string | null; chat: string[]; github: string[] }
export type Snapshot = {
  capturedAt: string
  fx: { solana: { brl: number; usd: number } }
  wallets: Record<string, WalletData>
  tokens: Record<string, TokenReport>
}

export type TokenMarket = { price: number; supply: number; mcap: number | null; fdv: number | null; vol24: number; trades24: number; traders24: number; buyers24: number; sellers24: number }
