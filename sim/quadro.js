#!/usr/bin/env node
/**
 * Mede o quadro do caso: abre tokens consagrados (controle) e os tokens quentes do radar,
 * lê o nível e as evidências com peso. Se as evidências separam bem, o controle sai quase todo BAIXA
 * e os quentes se espalham entre BAIXA, MÉDIA e ALTA conforme o que cada um tem.
 *   node quadro.js [app] [saida.md]
 */
const { chromium } = require('playwright')
const fs = require('fs')
const BASE = process.argv[2] || 'http://localhost:8765'
const OUT = process.argv[3] || __dirname + '/out/quadro.md'
const PROXY = 'https://geckobrain.gustacria.workers.dev'
const CONTROLE = {
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', POPCAT: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
  PYTH: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', JTO: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  RAY: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', TRUMP: '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN',
  FARTCOIN: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump', PENGU: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', JITOSOL: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
}

async function read(p, addr) {
  await p.goto(`${BASE}/pistas?token=${addr}`)
  await p.waitForFunction(() => /ATENÇÃO (ALTA|MÉDIA|BAIXA)/.test(document.body.innerText), null, { timeout: 45000 })
  await p.waitForTimeout(4000) // trades e tipos de conta chegam depois
  const txt = await p.evaluate(() => document.body.innerText)
  const a = txt.indexOf('QUADRO DO CASO'), b = txt.indexOf('Compartilhar a trilha no X', a)
  const box = txt.slice(a, b)
  const level = (box.match(/ATENÇÃO (ALTA|MÉDIA|BAIXA)/) || [])[1]
  const score = (box.match(/(\d+) pontos?/) || [])[1]
  const ev = []
  const lines = box.split('\n').map((x) => x.trim()).filter(Boolean)
  for (let i = 0; i < lines.length; i++) if (/^\+\d$/.test(lines[i])) ev.push(`${lines[i]} ${lines[i + 1]}`)
  return { level, score: +score || 0, ev }
}

;(async () => {
  const hot = (await (await fetch(PROXY + '/radar')).json()).hot.slice(0, 12).map((h) => [h.name.split(' / ')[0], h.token ?? h.address])
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 412, height: 900 }, locale: 'pt-BR' })
  await p.addInitScript(() => localStorage.setItem('papertrail.profile.v1', JSON.stringify({ name: '', lang: 'pt', wallets: [], alerts: {}, follows: [] })))
  const rows = []
  for (const [grp, list] of [['controle', Object.entries(CONTROLE)], ['quentes', hot]]) {
    for (const [sym, addr] of list) {
      if (!addr) continue
      try { rows.push({ grp, sym, ...(await read(p, addr)) }) } catch (e) { rows.push({ grp, sym, level: 'ERRO', score: 0, ev: [String(e.message).slice(0, 80)] }) }
      const r = rows.at(-1); console.log(grp, sym, r.level, r.score, r.ev.join(' | '))
    }
  }
  await b.close()
  const md = ['# Quadro do caso · controle × quentes', '']
  for (const g of ['controle', 'quentes']) {
    const rs = rows.filter((r) => r.grp === g)
    const n = (l) => rs.filter((r) => r.level === l).length
    md.push(`## ${g}: ${n('BAIXA')} baixa · ${n('MÉDIA')} média · ${n('ALTA')} alta`, '')
    for (const r of rs) md.push(`- **${r.sym}** ${r.level} (${r.score}) ${r.ev.length ? '— ' + r.ev.join('; ') : ''}`)
    md.push('')
  }
  fs.mkdirSync(require('path').dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, md.join('\n'))
})()
