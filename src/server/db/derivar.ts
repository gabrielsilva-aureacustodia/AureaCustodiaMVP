/**
 * Deriva, de uma mutação já planejada, o que vai para o ledger e para a
 * trilha de auditoria. MÓDULO PURO — sem I/O, sem `server-only` — testado
 * contra o Postgres embutido em db.test.ts através de estado.ts.
 *
 * POR QUE O LEDGER É DERIVADO AQUI, E NÃO ESCRITO PELAS SERVER ACTIONS
 * --------------------------------------------------------------------
 * As Server Actions são superfície protegida, e cada uma mexe no saldo do seu
 * jeito (`buyer.balance -= price`). Pedir a cada ação que também gravasse o
 * lançamento correspondente seria abrir a porta para a ação que esquece — e
 * um ledger com buracos não fecha. Derivar do DIFF fecha a porta por
 * construção: o que mudou de saldo entre o estado que entrou e o que saiu
 * precisa ser explicado por negociações, depósitos e contas novas; o que
 * sobrar vira um `ajuste` explícito, visível no relatório, em vez de sumir.
 *
 * A INVARIANTE que `derivarLancamentos` garante: para toda conta,
 * saldo_antes + soma(valor × sinal dos lançamentos novos) = saldo_depois.
 *
 * A SEMEADURA. Num banco vazio, `depois` é o seed inteiro: sete contas com
 * saldo e ~32 negociações passadas. As contas ganham um `saldo_inicial`
 * calculado para que, somado às negociações do histórico, o livro chegue
 * exatamente ao saldo do seed — assim o histórico de demonstração também tem
 * ledger, com saldo resultante linha a linha, e a DRE mostra a receita dele.
 */

import { fdate } from '@/domain/dates'
import { tradeFee } from '@/domain/fees'
import {
  encadear,
  lancamentoDeAjuste,
  lancamentoDeCustodia,
  lancamentoDeDeposito,
  lancamentoDeEstorno,
  lancamentoDeFrete,
  lancamentoDeSaldoInicial,
  lancamentoDeSaque,
  lancamentoDeTaxaRetirada,
  lancamentoDeTaxaSaque,
  lancamentosDeTrade,
  type LancamentoPendente,
  type LedgerEntry,
} from '@/domain/ledger'
import type { AppState, Cents, UserEmail } from '@/domain/types'

import type { Operacao } from './diff'
import type { RegistroHistoricoOferta } from './repositories/ofertas-historico'

export interface ContextoDerivacao {
  antes: AppState
  depois: AppState
  ops: readonly Operacao[]
  /** true quando `antes` estava vazio e `depois` é o seed. */
  semeadura: boolean
  agora: number
  hashAnterior: string
  /**
   * O motivo escrito por uma pessoa da equipe para o ajuste de UMA conta (21/10/2026). Vai para a descrição
   * do próprio lançamento, que não se reescreve depois: sem isto o `ajuste` nascia com um texto genérico
   * ("variação não explicada") mesmo quando o painel sabia exatamente o que tinha acontecido.
   */
  motivoDoAjuste?: { email: UserEmail; texto: string }
}

/**
 * O histórico do `ajuste` que o sistema gera sozinho, quando o saldo muda sem fato gerador (21/10/2026).
 *
 * A ITG 2000 (R1) exige que o histórico do lançamento represente a ESSÊNCIA ECONÔMICA da transação (item 6, d,
 * e item 8) e não admite "variação sem explicação" como natureza de lançamento: o que sobra é uma diferença
 * A REGULARIZAR, que se corrige por retificação — estorno, transferência ou complementação (itens 31 a 35).
 * Até 20/10 o texto era "Variação de saldo não explicada por negociação, depósito ou abertura".
 */
export const DESCRICAO_DA_DIFERENCA_A_REGULARIZAR =
  'Diferença de saldo a regularizar, sem negociação, depósito ou abertura que a justifique — pendente de retificação (ITG 2000)'

export interface Derivado {
  lancamentos: LedgerEntry[]
  /** Contas cujo saldo mudou sem explicação — cada uma virou um `ajuste`. */
  ajustes: Array<{ email: UserEmail; diferenca: Cents }>
}

export function derivarLancamentos(ctx: ContextoDerivacao): Derivado {
  const { antes, depois, ops, semeadura, agora, hashAnterior, motivoDoAjuste } = ctx
  const nomes: Record<UserEmail, string> = {}
  for (const [email, u] of Object.entries(depois.users)) nomes[email] = u.name

  const pendentes: LancamentoPendente[] = []

  /* negociações novas — ref = posição no histórico, que é o id em aurea.trades */
  const tradesNovos = depois.trades.slice(antes.trades.length)
  tradesNovos.forEach((t, i) => {
    const qty = t.qty || 1
    const feeComprador = t.feeComprador ?? 0
    const feeVendedor = t.feeVendedor ?? (t.fee !== undefined ? t.fee - feeComprador : tradeFee(t.price) * qty)
    pendentes.push(
      ...lancamentosDeTrade(
        t,
        { comprador: feeComprador, vendedor: feeVendedor },
        `TRADE-${antes.trades.length + i + 1}`,
        nomes,
      ),
    )
  })

  /* depósitos novos */
  const depositsNovos = depois.deposits.slice(antes.deposits.length)
  depositsNovos.forEach((d, i) => {
    pendentes.push(lancamentoDeDeposito(d, `DEP-${antes.deposits.length + i + 1}`))
  })

  /* saques novos */
  const saquesNovos = (depois.saques ?? []).slice((antes.saques ?? []).length)
  saquesNovos.forEach((s) => {
    pendentes.push(lancamentoDeSaque(s.userEmail, s.valorLiquido, s.criadoEm, s.id, s.comprovanteRef ?? null))
    pendentes.push(lancamentoDeTaxaSaque(s.userEmail, s.taxa, s.criadoEm, s.id))
  })

  /* saque recusado: o valor total (líquido + tarifa) volta ao saldo.
   *
   * Sem este lançamento o saldo subiria sem negociação, depósito ou conta nova e cairia na rede
   * de segurança como `ajuste` — visível, mas sem dizer que foi um saque recusado. Só a TRANSIÇÃO
   * para 'falhou' conta: um saque que já estava recusado e foi regravado não estorna de novo. */
  const saquesAntes = new Map((antes.saques ?? []).map((s) => [s.id, s]))
  for (const s of depois.saques ?? []) {
    const anterior = saquesAntes.get(s.id)
    if (anterior && anterior.status !== 'falhou' && s.status === 'falhou') {
      pendentes.push(
        lancamentoDeEstorno(s.userEmail, s.valorTotal, agora, s.id, `Estorno de saque recusado (${s.id})${s.motivoFalha ? ` — ${s.motivoFalha}` : ''}`),
      )
    }
  }

  /* faturas mensais de custódia
   *
   * Um lançamento por fatura NOVA, e um quando ela passa a ser liquidada com
   * saldo. `lancamentoDeCustodia` decide o sinal: -1 quando o dinheiro saiu da
   * conta, zero quando é só registro.
   *
   * O laço de `custodyCharge.gravar` saiu em 11/09/2026 junto com o mecanismo
   * antigo de custódia. */
  const faturasAntes = new Map((antes.faturasCustodia ?? []).map((f) => [f.id, f]))
  for (const op of ops) {
    if (op.tipo !== 'fatura.inserir' && op.tipo !== 'fatura.atualizar') continue
    const f = op.fatura
    const antesFat = faturasAntes.get(f.id)
    const eraPaga = antesFat?.status === 'paga'
    const virouPaga = f.status === 'paga' && !eraPaga
    // Fatura nova entra como registro; fatura que acabou de ser liquidada entra
    // como saída. As duas passam pela mesma função, que decide o sinal.
    if (!antesFat || virouPaga) {
      const quando = f.dataPagamento || f.dataEmissao || agora
      pendentes.push(lancamentoDeCustodia(f.userEmail, f, semeadura ? quando : agora, f.id))
    }
    // Fatura PAGA que passou a cancelada é custódia cobrada por engano e devolvida ao saldo
    // (`estornarFaturaPaga`, 03/11/2026): o dinheiro volta como estorno, não como `ajuste`.
    if (eraPaga && f.status === 'cancelada') {
      pendentes.push(
        lancamentoDeEstorno(f.userEmail, f.valorCents, agora, f.id, `Estorno de custódia cobrada por engano (${f.id})`),
      )
    }
  }

  /* estornos de planos de custódia por moedas recusadas na análise */
  const planosAntes = new Map((antes.planosCustodia ?? []).map((p) => [p.id, p]))
  for (const p of depois.planosCustodia ?? []) {
    const pAntes = planosAntes.get(p.id)
    const estornadoAntes = pAntes?.estornadoCents ?? 0
    const estornadoDepois = p.estornadoCents ?? 0
    const diffEstorno = estornadoDepois - estornadoAntes
    if (diffEstorno > 0) {
      pendentes.push(lancamentoDeEstorno(p.userEmail, diffEstorno, agora, p.id))
    }
  }

  /* taxas de retirada física (lançada pela transição para 'paga' com valorTaxaCents) */
  const retiradasAntes = new Map((antes.retiradas ?? []).map((r) => [r.id, r]))
  const moedasComTaxaLancada = new Set<string>()

  for (const r of depois.retiradas ?? []) {
    const rAntes = retiradasAntes.get(r.id)
    const eraPaga = rAntes?.status === 'paga'
    const virouPaga = r.status === 'paga' && !eraPaga
    if (virouPaga) {
      moedasComTaxaLancada.add(r.coinId)
      const quando = r.pagoEm || agora
      pendentes.push(
        lancamentoDeTaxaRetirada(r.userEmail, r.valorTaxaCents, semeadura ? quando : agora, r.coinId),
      )
    }
  }

  // Retrocompatibilidade: se a retirada não estava no array state.retiradas mas o recibo foi extinto nesta mutação
  for (const op of ops) {
    if (op.tipo !== 'coin.atualizar') continue
    if (moedasComTaxaLancada.has(op.registro.coin.id)) continue
    const moedaAntes = antes.users[op.registro.owner]?.coins.find((c) => c.id === op.registro.coin.id)
    if (moedaAntes?.recibo.status === 'Ativo' && op.registro.coin.recibo.status === 'Extinto') {
      const email = op.registro.owner
      const ret = (depois.retiradas ?? []).find((r) => r.coinId === op.registro.coin.id)
      const taxa = ret ? ret.valorTaxaCents : (antes.users[email]?.balance ?? 0) - (depois.users[email]?.balance ?? 0)
      if (taxa > 0) {
        pendentes.push(lancamentoDeTaxaRetirada(email, taxa, agora, op.registro.coin.id))
      }
    }
  }

  /* frete do envio pago pelo cliente (22/10/2026)
   *
   * Lança na TRANSIÇÃO para 'pago' — saldo debitado (pagarFreteComSaldo) ou depósito do gateway
   * entrando e saindo na mesma mutação (liquidarFreteEnvio). E devolve na transição de 'pago' para
   * 'estornado' (envio desconsiderado sem postar, desconsiderarEnvio), com a mesma referência — o
   * protocolo —, que é como a DRE tira o frete devolvido do repasse. Regravar um frete que já estava
   * pago (ou já estornado) não lança nada: sem isso, cada edição do envio debitaria de novo. */
  const enviosAntes = new Map((antes.envios ?? []).map((e) => [e.protocolo, e]))
  for (const e of depois.envios ?? []) {
    const frete = e.frete
    // Frete grátis do 1º envio (17/12/2026): valor zero não move saldo e não gera lançamento — o mesmo critério do extrato.
    if (!frete || frete.valorCents <= 0) continue
    const statusAntes = enviosAntes.get(e.protocolo)?.frete?.status
    if (frete.status === 'pago' && statusAntes !== 'pago') {
      const quando = frete.pagoEm || agora
      pendentes.push(
        lancamentoDeFrete(e.userEmail, frete.valorCents, semeadura ? quando : agora, e.protocolo, {
          modalidade: frete.modalidade,
          quantidade: e.quantidade,
          tipoMoeda: e.tipoMoeda,
          refExterna: frete.paymentIntentRef ?? null,
        }),
      )
    } else if (frete.status === 'estornado' && statusAntes === 'pago') {
      pendentes.push(
        lancamentoDeEstorno(
          e.userEmail,
          frete.valorCents,
          agora,
          e.protocolo,
          `Estorno do frete do envio ${e.protocolo} — desconsiderado sem postagem`,
        ),
      )
    }
  }

  /* efeito líquido dos lançamentos acima, por conta */
  const efeito: Record<UserEmail, Cents> = {}
  for (const p of pendentes) efeito[p.userEmail] = (efeito[p.userEmail] ?? 0) + p.valor * p.sinal

  /* contas novas: saldo_inicial = saldo final − o que os lançamentos já explicam */
  const saldosIniciais: Record<UserEmail, Cents> = {}
  for (const [email, u] of Object.entries(antes.users)) saldosIniciais[email] = u.balance

  const primeiroFato = pendentes.reduce((min, p) => Math.min(min, p.createdAt), agora)
  const aberturas: LancamentoPendente[] = []
  for (const [email, u] of Object.entries(depois.users)) {
    if (email in antes.users) continue
    const abertura = u.balance - (efeito[email] ?? 0)
    saldosIniciais[email] = 0
    aberturas.push(
      lancamentoDeSaldoInicial(
        email,
        abertura,
        // Antes de qualquer fato desta mutação: o livro da conta começa aqui.
        semeadura ? primeiroFato - 1 : agora,
        semeadura ? 'Saldo inicial da conta de demonstração (seed)' : 'Saldo inicial da conta',
      ),
    )
  }

  /* ordem do livro: abertura primeiro; o resto na ordem cronológica dos fatos */
  const ordenados = [...aberturas, ...pendentes.slice().sort((a, b) => a.createdAt - b.createdAt)]

  const { lancamentos, saldos } = encadear(ordenados, saldosIniciais, hashAnterior)

  /* o que sobrou sem explicação vira ajuste, na ponta da cadeia */
  const ajustes: Derivado['ajustes'] = []
  let hashCorrente = lancamentos.length ? lancamentos[lancamentos.length - 1].hash : hashAnterior
  for (const [email, u] of Object.entries(depois.users)) {
    const calculado = saldos[email] ?? saldosIniciais[email] ?? 0
    const diferenca = u.balance - calculado
    if (diferenca === 0) continue
    ajustes.push({ email, diferenca })
    const { lancamentos: extra } = encadear(
      [
        lancamentoDeAjuste(
          email,
          diferenca,
          agora,
          motivoDoAjuste && motivoDoAjuste.email === email
            ? motivoDoAjuste.texto
            : DESCRICAO_DA_DIFERENCA_A_REGULARIZAR,
        ),
      ],
      { [email]: calculado },
      hashCorrente,
    )
    lancamentos.push(...extra)
    hashCorrente = extra[0].hash
  }

  return { lancamentos, ajustes }
}

/* ---------- auditoria ---------- */

export interface ResumoAuditoria {
  acao: string
  usuariosAfetados: string[]
  detalhes: Record<string, unknown>
}

/**
 * Resume as operações gravadas numa linha de auditoria: a ação inferida, as
 * contas tocadas e a contagem por tipo de operação com as chaves envolvidas.
 * Não guarda valores — o ledger já os tem, com hash.
 */
export function resumirParaAuditoria(ops: readonly Operacao[], semeadura: boolean, ajustes: Derivado['ajustes']): ResumoAuditoria {
  const contagem: Record<string, number> = {}
  const chaves: Record<string, string[]> = {}
  const afetados = new Set<string>()

  const anotar = (op: Operacao, chave: string, ...emails: string[]): void => {
    contagem[op.tipo] = (contagem[op.tipo] ?? 0) + 1
    ;(chaves[op.tipo] ??= []).push(chave)
    for (const e of emails) afetados.add(e)
  }

  for (const op of ops) {
    switch (op.tipo) {
      case 'user.inserir':
      case 'user.atualizar':
      case 'user.remover':
        anotar(op, op.email, op.email)
        break
      case 'coin.inserir':
      case 'coin.atualizar':
        anotar(op, op.registro.coin.id, op.registro.owner)
        break
      case 'coin.remover':
        anotar(op, op.id)
        break
      case 'sellOffer.inserir':
      case 'sellOffer.atualizar':
        anotar(op, op.oferta.id, op.oferta.seller)
        break
      case 'sellOffer.remover':
      case 'buyOrder.remover':
        anotar(op, op.id)
        break
      case 'buyOrder.inserir':
      case 'buyOrder.atualizar':
        anotar(op, op.ordem.id, op.ordem.buyer)
        break
      case 'trade.inserir':
        anotar(op, `${op.trade.tipoMoeda} ×${op.trade.qty}`, op.trade.buyer, op.trade.seller)
        break
      case 'envio.inserir':
      case 'envio.atualizar':
        anotar(op, op.envio.protocolo, op.envio.userEmail)
        break
      case 'envio.remover':
        anotar(op, op.protocolo)
        break
      case 'deposit.inserir':
        anotar(op, String(op.deposito.valor), op.deposito.userEmail)
        break
      case 'analise.inserir':
        anotar(op, op.analise.protocolo, op.analise.operador)
        break
      case 'saque.inserir':
        anotar(op, op.saque.id, op.saque.userEmail)
        break
      case 'saque.atualizar':
        anotar(op, op.saque.id, op.saque.userEmail)
        break
      case 'fatura.inserir':
      case 'fatura.atualizar':
        anotar(op, op.fatura.id, op.fatura.userEmail)
        break
      case 'seq.atualizar':
        anotar(op, `${op.seq.coin}/${op.seq.envio}`)
        break
    }
  }

  const tem = (t: Operacao['tipo']): boolean => (contagem[t] ?? 0) > 0
  let acao = 'mutacao'
  if (semeadura) acao = 'semeadura'
  else if (tem('trade.inserir')) acao = 'negociacao'
  else if (tem('deposit.inserir')) acao = 'deposito'
  else if (tem('saque.inserir')) acao = 'saque.solicitar'
  else if (tem('saque.atualizar')) acao = 'saque.atualizar'
  else if (tem('fatura.inserir')) acao = 'custodia.faturar'
  else if (tem('fatura.atualizar')) acao = 'custodia.atualizar_fatura'
  else if (ops.some((op) => op.tipo === 'coin.atualizar' && op.registro.coin.recibo.status === 'Extinto')) acao = 'retirada.solicitar'
  else if (ops.some((op) => op.tipo === 'coin.atualizar' && op.registro.coin.recibo.status === 'Bloqueado')) acao = 'recibo.bloquear'
  else if (tem('user.inserir')) acao = 'conta.criar'
  else if (tem('envio.inserir')) acao = 'envio.criar'
  else if (tem('envio.atualizar')) acao = 'envio.atualizar'
  else if (tem('sellOffer.inserir')) acao = 'anuncio.publicar'
  else if (tem('sellOffer.atualizar')) acao = 'anuncio.editar'
  else if (tem('sellOffer.remover')) acao = 'anuncio.remover'
  else if (tem('buyOrder.inserir')) acao = 'bid.publicar'
  else if (tem('buyOrder.atualizar')) acao = 'bid.editar'
  else if (tem('buyOrder.remover')) acao = 'bid.remover'
  else if (tem('user.atualizar')) acao = 'conta.atualizar'

  // Chaves limitadas: a semeadura toca ~90 moedas e a linha não precisa listá-las.
  const chavesResumidas: Record<string, string[]> = {}
  for (const [tipo, lista] of Object.entries(chaves)) chavesResumidas[tipo] = lista.slice(0, 20)

  return {
    acao,
    usuariosAfetados: [...afetados].sort(),
    detalhes: {
      operacoes: contagem,
      chaves: chavesResumidas,
      ...(ajustes.length ? { ajustes: ajustes.map((a) => ({ email: a.email, diferenca: a.diferenca })) } : {}),
      registradoEm: fdate(Date.now()),
    },
  }
}

/**
 * Deriva, de uma mutação no estado, os eventos append-only para `aurea.ofertas_historico`.
 *
 * Módulo PURO (Decisão F-3, 13/09/2026):
 * Registra 'publicada', 'editada' (com perdeu_a_vez), 'cancelada' e 'executada'.
 */
export function derivarHistoricoOfertas(ctx: ContextoDerivacao): RegistroHistoricoOferta[] {
  const { antes, depois, semeadura, agora } = ctx
  if (semeadura) return []

  const historico: RegistroHistoricoOferta[] = []
  const tradesNovos = depois.trades.slice(antes.trades.length)

  /* 1. Ofertas de venda (sell offers) */

  // Publicadas: existem em depois mas não em antes
  for (const o of depois.sellOffers) {
    if (!antes.sellOffers.some((x) => x.id === o.id)) {
      historico.push({
        createdAt: agora,
        lado: 'venda',
        ofertaId: o.id,
        lotId: o.lotId,
        conta: o.seller,
        tipoMoeda: o.tipoMoeda,
        evento: 'publicada',
        precoAntes: null,
        precoDepois: o.price,
        qtdAntes: null,
        qtdDepois: 1,
        prioridadeAntes: null,
        prioridadeDepois: o.prioridadeEm ?? o.createdAt,
        perdeuAVez: false,
      })
    }
  }

  // Removidas: existiam em antes mas não em depois (executada vs cancelada)
  for (const o of antes.sellOffers) {
    if (!depois.sellOffers.some((x) => x.id === o.id)) {
      // Se a moeda não está mais com o vendedor, foi vendida (executada); se ainda está, o anúncio foi cancelado
      const moedaComVendedor = depois.users[o.seller]?.coins.some((c) => c.id === o.coinId)
      const evento = moedaComVendedor ? 'cancelada' : 'executada'
      historico.push({
        createdAt: agora,
        lado: 'venda',
        ofertaId: o.id,
        lotId: o.lotId,
        conta: o.seller,
        tipoMoeda: o.tipoMoeda,
        evento,
        precoAntes: o.price,
        precoDepois: null,
        qtdAntes: 1,
        qtdDepois: null,
        prioridadeAntes: o.prioridadeEm ?? o.createdAt,
        prioridadeDepois: null,
        perdeuAVez: false,
      })
    }
  }

  // Editadas: existem em antes e depois com preço ou prioridade alterados
  for (const depoisO of depois.sellOffers) {
    const antesO = antes.sellOffers.find((x) => x.id === depoisO.id)
    if (antesO) {
      const prioridadeAntes = antesO.prioridadeEm ?? antesO.createdAt
      const prioridadeDepois = depoisO.prioridadeEm ?? depoisO.createdAt
      if (antesO.price !== depoisO.price || prioridadeAntes !== prioridadeDepois) {
        historico.push({
          createdAt: agora,
          lado: 'venda',
          ofertaId: depoisO.id,
          lotId: depoisO.lotId,
          conta: depoisO.seller,
          tipoMoeda: depoisO.tipoMoeda,
          evento: 'editada',
          precoAntes: antesO.price,
          precoDepois: depoisO.price,
          qtdAntes: 1,
          qtdDepois: 1,
          prioridadeAntes,
          prioridadeDepois,
          perdeuAVez: prioridadeDepois > prioridadeAntes,
        })
      }
    }
  }

  /* 2. Ofertas de compra (buy orders) */

  // Publicadas: existem em depois mas não em antes
  for (const b of depois.buyOrders) {
    if (!antes.buyOrders.some((x) => x.id === b.id)) {
      historico.push({
        createdAt: agora,
        lado: 'compra',
        ofertaId: b.id,
        lotId: null,
        conta: b.buyer,
        tipoMoeda: b.tipoMoeda,
        evento: 'publicada',
        precoAntes: null,
        precoDepois: b.price,
        qtdAntes: null,
        qtdDepois: b.qty,
        prioridadeAntes: null,
        prioridadeDepois: b.prioridadeEm ?? b.createdAt,
        perdeuAVez: false,
      })
    }
  }

  // Removidas: existiam em antes mas não em depois (executada vs cancelada)
  for (const b of antes.buyOrders) {
    if (!depois.buyOrders.some((x) => x.id === b.id)) {
      const executouTrade = tradesNovos.some((t) => t.buyer === b.buyer && t.tipoMoeda === b.tipoMoeda)
      const evento = executouTrade ? 'executada' : 'cancelada'
      historico.push({
        createdAt: agora,
        lado: 'compra',
        ofertaId: b.id,
        lotId: null,
        conta: b.buyer,
        tipoMoeda: b.tipoMoeda,
        evento,
        precoAntes: b.price,
        precoDepois: null,
        qtdAntes: b.qty,
        qtdDepois: null,
        prioridadeAntes: b.prioridadeEm ?? b.createdAt,
        prioridadeDepois: null,
        perdeuAVez: false,
      })
    }
  }

  // Editadas: existem em ambos e sofreram alteração manual de preço, prioridade ou quantidade
  for (const depoisB of depois.buyOrders) {
    const antesB = antes.buyOrders.find((x) => x.id === depoisB.id)
    if (antesB) {
      const prioridadeAntes = antesB.prioridadeEm ?? antesB.createdAt
      const prioridadeDepois = depoisB.prioridadeEm ?? depoisB.createdAt
      const precoMudou = antesB.price !== depoisB.price
      const prioridadeMudou = prioridadeAntes !== prioridadeDepois

      const qtdExecutadaEmTrades = tradesNovos
        .filter((t) => t.buyer === depoisB.buyer && t.tipoMoeda === depoisB.tipoMoeda)
        .reduce((acc, t) => acc + (t.qty || 1), 0)
      const qtdMudouPorEdicao = antesB.qty !== depoisB.qty && antesB.qty - depoisB.qty !== qtdExecutadaEmTrades

      if (precoMudou || prioridadeMudou || qtdMudouPorEdicao) {
        historico.push({
          createdAt: agora,
          lado: 'compra',
          ofertaId: depoisB.id,
          lotId: null,
          conta: depoisB.buyer,
          tipoMoeda: depoisB.tipoMoeda,
          evento: 'editada',
          precoAntes: antesB.price,
          precoDepois: depoisB.price,
          qtdAntes: antesB.qty,
          qtdDepois: depoisB.qty,
          prioridadeAntes,
          prioridadeDepois,
          perdeuAVez: prioridadeDepois > prioridadeAntes,
        })
      }
    }
  }

  return historico
}

