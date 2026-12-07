// Motor da simulação de uso: faz o que uma pessoa faria no app (versão web, mesmo código do APK)
// e, a cada passo, guarda o print, o texto da tela, erros da página, respostas do servidor com erro
// e problemas de layout (texto vazando da tela, texto espremido em coluna, "undefined"/"NaN"/"{x}").
// Uso: node jornada.js <url-do-app> <pasta-de-saída> [jornada…]  → imprime uma linha JSON por passo.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const [, , BASE, OUT, ...only] = process.argv
const PROXY = 'https://geckobrain.gustacria.workers.dev'
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const BIRB = 'G7vQWurMkMMm2dU3iZpXYFTHT9Biio4F4gZCrwFpKNwG'

const until = (p, re, ms = 40000) => p.getByText(re).first().waitFor({ timeout: ms })
const center = async (p, re) => { await p.getByText(re).first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400) }

// Tokens reais buscados pelo nome, como uma pessoa faria no Raio-X.
const BUSCAS = ['bonk', 'popcat', 'trump', 'fartcoin', 'pengu', 'jupiter', 'raydium', 'dogwifhat', 'render', 'ai16z', 'goatseus', 'moo deng', 'chill guy', 'peanut', 'pyth', 'jito', 'usdc', 'mew', 'bome', 'griffain']
const busca = (q) => [
  [`busca "${q}"`, async (p) => { await p.goto(BASE + '/raiox'); await p.waitForTimeout(2000); await p.getByLabel('Buscar token').fill(q); await p.waitForTimeout(4000) }],
  [`abre o 1º resultado de "${q}"`, async (p) => {
    await p.getByText(/ · [1-9A-HJ-NP-Za-km-z]{4}…[1-9A-HJ-NP-Za-km-z]{4}$/).first().click({ timeout: 8000 })
    await p.waitForTimeout(16000)
  }],
  [`rola o caso de "${q}"`, async (p) => { for (let k = 0; k < 6; k++) { await p.mouse.wheel(0, 900); await p.waitForTimeout(250) } }],
]

const JOURNEYS = {
  primeira_visita: [
    ['abre o app', async (p) => { await p.goto(BASE + '/'); await until(p, /Paper Trail/) ; await p.waitForTimeout(6000) }],
    ['abre a carteira de exemplo', async (p) => { await p.getByText('Exemplo · Solana 1').first().click(); await until(p, /RASTRO/i); await p.waitForTimeout(4000) }],
    ['lê o rastro', async (p) => center(p, /RASTRO/)],
    ['abre as operações', async (p) => { await p.getByText(/Abrir as \d+ operações/).first().click(); await p.waitForTimeout(9000) }],
  ],
  buscar_token: [
    ['abre o Raio-X', async (p) => { await p.goto(BASE + '/raiox'); await p.waitForTimeout(3000) }],
    ['digita "bonk"', async (p) => { await p.getByLabel('Buscar token').fill('bonk'); await until(p, /BONK/); await p.waitForTimeout(1500) }],
    ['abre o resultado', async (p) => { await p.getByText(/^BONK$|Bonk/).first().click(); await p.waitForTimeout(15000) }],
    ['salva com a estrela', async (p) => { await p.getByLabel('Salvar no Raio-X').first().click(); await p.waitForTimeout(500) }],
    ['vê nos salvos', async (p) => { await p.goto(BASE + '/raiox'); await until(p, /BONK|Bonk/); await p.waitForTimeout(1000) }],
  ],
  caso_token: [
    ['abre o caso do WIF', async (p) => { await p.goto(`${BASE}/pistas?token=${WIF}`); await until(p, /ATENÇÃO/); await p.waitForTimeout(3000) }],
    ['troca para 3 dias', async (p) => { await p.getByText('3 DIAS', { exact: true }).click(); await p.waitForTimeout(2500) }],
    ['troca para 30 dias', async (p) => { await p.getByText('30 DIAS', { exact: true }).click(); await p.waitForTimeout(2500) }],
    ['lê a anatomia', async (p) => center(p, /ANATOMIA DO TOKEN/)],
    ['abre "o que é funding"', async (p) => { await center(p, /O que é funding/); await p.getByText(/O que é funding/).first().click(); await p.waitForTimeout(500) }],
    ['lê o giro e a pool', async (p) => center(p, /PARA QUEM PÕE LIQUIDEZ/)],
    ['abre a prévia para o X', async (p) => { await center(p, /Compartilhar a trilha no X/); await p.getByText(/Compartilhar a trilha no X/).first().click(); await until(p, /PRÉVIA DA IMAGEM/, 8000); await p.waitForTimeout(800) }],
    ['fecha a prévia', async (p) => { await p.getByText('Fechar', { exact: true }).first().click(); await p.waitForTimeout(500) }],
  ],
  radar: [
    ['abre o app', async (p) => { await p.goto(BASE + '/'); await until(p, /RADAR/); await p.waitForTimeout(3000) }],
    ['abre tokens quentes do dia', async (p) => { await center(p, /Tokens quentes do dia/); await p.getByText('Tokens quentes do dia').first().click(); await until(p, /TOKENS QUENTES DO DIA/); await p.waitForTimeout(1500) }],
    ['abre o 1º do ranking', async (p) => {
      const r = await (await fetch(PROXY + '/radar')).json()
      const sym = r.hot[0].name.split(' / ')[0]
      await p.getByLabel(sym, { exact: true }).first().click(); await until(p, /ATENÇÃO/); await p.waitForTimeout(3000)
    }],
    ['volta e vê as pistas quentes', async (p) => { await p.goto(BASE + '/radar'); await until(p, /PISTAS QUENTES/); await p.waitForTimeout(1000) }],
  ],
  etiquetas: [
    ['abre a carteira de exemplo', async (p) => { await p.goto(BASE + '/'); await p.waitForTimeout(6000); await p.getByText('Exemplo · Solana 1').first().click(); await until(p, /RASTRO/i); await p.waitForTimeout(4000) }],
    ['abre "+ etiqueta"', async (p) => { await center(p, /\+ etiqueta/); await p.getByText('+ etiqueta').first().click(); await p.waitForTimeout(600) }],
    ['escreve e salva', async (p) => { await p.getByPlaceholder('Nome da etiqueta').fill('Minha reserva'); await p.getByText('Salvar', { exact: true }).click(); await p.waitForTimeout(700) }],
    ['vê o grupo', async (p) => center(p, /SUAS ETIQUETAS/)],
    ['tira a etiqueta', async (p) => { await p.getByText('MINHA RESERVA', { exact: true }).first().click(); await p.waitForTimeout(500); await p.getByText('Tirar etiqueta').click(); await p.waitForTimeout(600) }],
  ],
  idioma: [
    ['abre o perfil', async (p) => { await p.goto(BASE + '/perfil'); await p.waitForTimeout(3000) }],
    ['muda para inglês', async (p) => { await p.getByText('English (US)').click(); await p.waitForTimeout(800); await p.goto(BASE + '/'); await p.waitForTimeout(6000) }],
    ['caso em inglês', async (p) => { await p.goto(`${BASE}/pistas?token=${BIRB}`); await until(p, /ATTENTION|CASE/); await p.waitForTimeout(3000) }],
    ['muda para espanhol', async (p) => { await p.goto(BASE + '/perfil'); await p.waitForTimeout(2500); await p.getByText('Español').click(); await p.waitForTimeout(800); await p.goto(`${BASE}/pistas?token=${BIRB}`); await p.waitForTimeout(15000) }],
  ],
  endereco_errado: [
    ['cola um endereço que não existe', async (p) => { await p.goto(`${BASE}/pistas?token=11111111111111111111111111111111111`); await p.waitForTimeout(12000) }],
  ],
  comunidade_sem_login: [
    ['abre o caso do BIRB', async (p) => { await p.goto(`${BASE}/pistas?token=${BIRB}`); await until(p, /ATENÇÃO/); await p.waitForTimeout(2000) }],
    ['tenta marcar "Volume falso"', async (p) => { await center(p, /Volume falso/); await p.getByText('Volume falso').first().click(); await p.waitForTimeout(800) }],
  ],
}

for (let i = 0; i < BUSCAS.length; i += 5) JOURNEYS['varredura_' + (i / 5 + 1)] = BUSCAS.slice(i, i + 5).flatMap(busca)

async function inspect(p) {
  return p.evaluate(() => {
    const W = window.innerWidth
    const issues = []
    const els = [...document.querySelectorAll('div,span')].filter((e) => e.childElementCount === 0 && (e.textContent || '').trim().length > 0)
    for (const e of els) {
      const r = e.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const txt = e.textContent.trim().replace(/\s+/g, ' ')
      if (r.right > W + 2 && r.left < W) issues.push(`vaza da tela: "${txt.slice(0, 50)}"`)
      if (txt.length >= 6 && r.width < 24 && r.height > 70) issues.push(`texto espremido em coluna: "${txt.slice(0, 40)}"`)
      if (/\bundefined\b|\bNaN\b|\bnull\b|\{[a-z]\}|Infinity/.test(txt)) issues.push(`texto quebrado: "${txt.slice(0, 80)}"`)
      const cs = getComputedStyle(e)
      if (cs.overflow === 'hidden' && e.scrollWidth > e.clientWidth + 4 && cs.textOverflow !== 'ellipsis' && cs.whiteSpace === 'nowrap') issues.push(`texto cortado: "${txt.slice(0, 50)}"`)
    }
    return { issues: [...new Set(issues)].slice(0, 20), text: document.body.innerText }
  })
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const b = await chromium.launch()
  const names = only.length ? only : Object.keys(JOURNEYS)
  const run = async (name) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await c.addInitScript(() => { if (!sessionStorage.getItem('sim')) { sessionStorage.setItem('sim', '1'); localStorage.setItem('papertrail.profile.v1', JSON.stringify({ name: '', lang: 'pt', wallets: [], alerts: {}, follows: [] })) } })
    const p = await c.newPage()
    let errs = []
    p.on('pageerror', (e) => errs.push('página: ' + e.message.slice(0, 160)))
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)) })
    p.on('response', (r) => { if (/workers\.dev/.test(r.url()) && r.status() >= 400) errs.push(`servidor ${r.status()}: ${r.url().replace(PROXY, '').slice(0, 110)}`) })
    let i = 0
    for (const [step, fn] of JOURNEYS[name]) {
      i++
      const t0 = Date.now()
      let ok = true, fail = ''
      try { await fn(p) } catch (e) { ok = false; fail = String(e.message).split('\n')[0].slice(0, 160) }
      const ms = Date.now() - t0
      const shot = path.join(OUT, `${name}_${i}.png`)
      await p.screenshot({ path: shot }).catch(() => {})
      const { issues, text } = await inspect(p).catch(() => ({ issues: [], text: '' }))
      fs.writeFileSync(path.join(OUT, `${name}_${i}.txt`), text)
      console.log(JSON.stringify({ journey: name, n: i, step, ok, fail, ms, errors: errs, issues, shot }))
      errs = []
    }
    await c.close()
  }
  for (let k = 0; k < names.length; k += 3) await Promise.all(names.slice(k, k + 3).map(run))
  await b.close()
})()
