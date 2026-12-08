/**
 * Glossário de bolso: tocar em "o que é…?" abre uma explicação curta ali mesmo.
 * Para quem nunca ouviu falar em graduar, bloco 0, honeypot e companhia.
 */
import { useState } from 'react'
import { Text, View } from 'react-native'
import { t } from '../lib/i18n'
import { C, F, S } from '../theme'
import { Tap } from './ui'

export type Term = 'graduar' | 'curva' | 'bloco0' | 'honeypot' | 'mint' | 'freeze' | 'wash' | 'fdv' | 'oi' | 'funding'

const WORD = (): Record<Term, string> => ({
  graduar: t('graduar'),
  curva: t('curva de lançamento'),
  bloco0: t('bloco 0'),
  honeypot: t('honeypot'),
  mint: t('autoridade de criação'),
  freeze: t('congelamento'),
  wash: t('wash trading'),
  fdv: 'FDV',
  oi: t('open interest'),
  funding: t('funding'),
})

const TEXT = (): Record<Term, string> => ({
  graduar: t('Tokens da pump.fun nascem numa curva de lançamento: o preço sobe sozinho a cada compra e ainda não existe uma pool de verdade. Quando o valor de mercado bate a meta, a curva se completa e o token "gradua": o dinheiro juntado vira uma pool aberta (PumpSwap ou Raydium) e ele passa a ser negociado como qualquer outro. É o momento de mais atenção, e quando o criador e os primeiros compradores costumam vender.'),
  curva: t('Fase inicial dos tokens da pump.fun: quem compra e vende negocia direto com o contrato, e o preço sobe a cada compra. A porcentagem mostra quanto falta para graduar e virar uma pool aberta.'),
  bloco0: t('As carteiras que compraram no mesmo bloco da criação do token, na mesma fração de segundo. Gente comum não chega tão rápido: costumam ser robôs (snipers) ou carteiras ligadas ao próprio criador.'),
  honeypot: t('Token-armadilha: o contrato deixa comprar, mas impede ou taxa quase 100% a venda. O dinheiro entra e não sai.'),
  mint: t('A permissão de fabricar tokens novos. Se o criador ainda tem, pode aumentar a oferta quando quiser e diluir quem comprou. Em tokens sérios ela é renunciada.'),
  freeze: t('A permissão de congelar o token na carteira de alguém. Se está ativa, quem controla pode travar o seu saldo e você não consegue vender.'),
  wash: t('Comprar e vender para si mesmo (ou entre carteiras combinadas) para inflar o volume. O token parece movimentado, mas o dinheiro só está girando em círculo.'),
  fdv: t('Valor do token se todos os tokens que podem existir já estivessem circulando: preço × oferta total. Quando é bem maior que o valor de mercado, ainda há muito token para entrar.'),
  oi: t('O dinheiro em apostas alavancadas ainda abertas em contratos perpétuos (Binance, Hyperliquid): quem aposta na alta (long) e quem aposta na queda (short). Com alavancagem, uma variação pequena de preço força o fechamento das posições (liquidação), e essas vendas ou compras forçadas empurram o preço ainda mais. Quanto maior em relação ao valor do token, maior o risco de efeito dominó.'),
  funding: t('Taxa que um lado paga ao outro para manter a aposta aberta. Positiva: quem aposta na alta paga, sinal de euforia e de muita gente comprada com dinheiro emprestado. Negativa: quem aposta na queda paga, e uma subida pode forçar esses vendidos a recomprar de uma vez (short squeeze).'),
})

export function Explain({ term, color = C.mute }: { term: Term; color?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ marginTop: 2, width: open ? '100%' : undefined }}>
      <Tap onPress={() => setOpen((x) => !x)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} style={{ alignSelf: 'flex-start', minHeight: 26, justifyContent: 'center' }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: 12, color, textDecorationLine: 'underline' }}>
          {open ? '− ' : 'ⓘ '}
          {t('O que é {w}?', { w: WORD()[term] })}
        </Text>
      </Tap>
      {open ? (
        <View style={{ backgroundColor: C.note, borderLeftWidth: 3, borderLeftColor: C.gold, padding: S.s, marginTop: 2, borderRadius: 6 }}>
          <Text style={{ fontFamily: F.sans, fontSize: 13, color: C.body, lineHeight: 18 }}>{TEXT()[term]}</Text>
        </View>
      ) : null}
    </View>
  )
}
