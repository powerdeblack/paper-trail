// Abre as telas principais em pt/en/es, abre as seções fechadas e relata:
// erros de JavaScript, "undefined/NaN" na tela, texto saindo da tela e português nas versões en/es.
// Uso: node sweep.js http://127.0.0.1:8765 pt,en,es   (sai com código 1 se houver erro de JavaScript ou texto quebrado)
const { chromium } = require('playwright')
const BASE = process.argv[2] || 'http://127.0.0.1:8765'
const LANGS = (process.argv[3] || 'pt,en,es').split(',')
const W = '4DKqZuLPUjVZoYEZFPwqQHasMaMqbWuj5773xcZuf8kx', WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const routes = ['/', '/raiox', '/pistas', '/pistas?token=' + WIF, '/pistas?token=' + USDC, '/pistas?wallet=' + W, '/story/' + W, '/sell/' + WIF, '/investigar?token=' + WIF + '&title=T&wallets=' + W, '/radar', '/perfil']
const PT = /\b(você|carteira|compra|venda|não|também|então|preço|dinheiro|ainda|agora|vezes)\b|ção\b|ões\b/i
;(async () => {
  const b = await chromium.launch()
  let fail = 0
  for (const lang of LANGS) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await c.addInitScript((l) => localStorage.setItem('papertrail.profile.v1', JSON.stringify({ name: '', lang: l, wallets: [], alerts: {}, follows: [] })), lang)
    const p = await c.newPage()
    let errs = []
    p.on('pageerror', (e) => errs.push('JS: ' + e.message.slice(0, 160)))
    for (const r of routes) {
      errs = []
      await p.goto(BASE + r).catch(() => {})
      await p.waitForTimeout(12000)
      for (let i = 0; i < 8; i++) { const plus = p.locator('text="+"'); if (!(await plus.count())) break; await plus.first().click().catch(() => {}); await p.waitForTimeout(1200) }
      const res = await p.evaluate(() => {
        const out = { overflow: [], text: document.body.innerText }
        for (const el of document.querySelectorAll('div')) {
          if (el.children.length) continue
          const t = (el.innerText || '').trim(); if (!t) continue
          const r = el.getBoundingClientRect()
          if (r.width > 0 && r.right > window.innerWidth + 2 && r.left >= 0 && r.left < window.innerWidth) {
            let scroll = false, e = el.parentElement
            while (e) { const s = getComputedStyle(e); if (s.overflowX === 'auto' || s.overflowX === 'scroll') { scroll = true; break } e = e.parentElement }
            if (!scroll) out.overflow.push(t.slice(0, 50))
          }
        }
        return out
      })
      const lines = res.text.split('\n').map((s) => s.trim()).filter(Boolean)
      const odd = lines.filter((l) => /undefined|NaN|\[object|\{[a-z]+\}|Infinity/.test(l))
      const pt = lang === 'pt' ? [] : lines.filter((l) => PT.test(l) && !/Paper Trail|Exemplo/.test(l))
      // Tela vazia ou só com o carregando: o app não abriu.
      if (lines.length < 8) errs.push('tela vazia (' + lines.length + ' linhas)')
      const hard = errs.length + odd.length
      fail += hard
      const flag = hard ? 'FALHA' : res.overflow.length || pt.length ? 'AVISO' : 'OK   '
      console.log(`${flag} [${lang}] ${r.slice(0, 50)}` + (hard || res.overflow.length || pt.length ? ' ' + JSON.stringify({ errs: errs.slice(0, 3), odd: odd.slice(0, 4), saindo_da_tela: [...new Set(res.overflow)].slice(0, 4), portugues: [...new Set(pt)].slice(0, 6) }) : ''))
    }
    await c.close()
  }
  await b.close()
  process.exit(fail ? 1 : 0)
})()
