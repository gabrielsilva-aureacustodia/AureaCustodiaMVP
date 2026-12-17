/**
 * O "Saldo dos clientes" é UM número só no Admin, somando TODAS as contas (Rogério e Gabriel, 11 e 15/12/2026).
 *
 * O Financeiro dizia R$ 2.089,30 (221 contas) e a lista de Usuários R$ 2.629,30 (222 contas): a lista somava o `balance` de
 * todas as contas, o Financeiro deixava de fora a conta da própria Áurea. Em 11/12 a solução foi tirar a Áurea e o CEO de
 * todas as telas — e o Rogério reclamou em 15/12: o dinheiro que ele depositou na Áurea existe de verdade no banco, e
 * tirá-lo da soma "faz parecer que o dinheiro sumiu". A regra de hoje: nenhuma conta é separada, nenhuma observação de
 * "contas de fora". Este arquivo põe as três telas — Financeiro, lista de Usuários e Indicadores — diante do MESMO estado e
 * exige o MESMO número, com a conta da Áurea e a do CEO dentro. Isenção de taxa é outra pergunta e não mexe aqui.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { periodoMensal } from '@/domain/dre'
import { ehContaDaAurea, ehContaDoCeo } from '@/domain/isencao'
import { montarKpis } from '@/domain/kpis'
import { estado, usuario } from '@/domain/testing/fixtures'
import type { AppState, BuyOrder, Saque } from '@/domain/types'

import { resumoDeSaldos, saldoDosClientes } from './financeiro'
import { filtrarUsuarios, linhasDeUsuarios, type FiltroUsuarios } from './usuarios'

const AUREA = 'aurea@empresa.com.br'
const CEO = 'ceo@empresa.com.br'
const SEM_FILTRO: FiltroUsuarios = { busca: '', cadastro: null, inadimplente: false, comSaldo: false, comMoeda: false, criadoDe: null, criadoAte: null }
const AGORA = new Date(2026, 11, 11, 12).getTime()

const VARIAVEIS = ['AUREA_CONTA_PROPRIA_EMAIL', 'NEXT_PUBLIC_AUREA_CONTA_PROPRIA_EMAIL', 'AUREA_CONTA_CEO_EMAIL', 'NEXT_PUBLIC_AUREA_CONTA_CEO_EMAIL'] as const
let anteriores: Partial<Record<(typeof VARIAVEIS)[number], string | undefined>> = {}
beforeEach(() => {
  anteriores = Object.fromEntries(VARIAVEIS.map((v) => [v, process.env[v]]))
  for (const v of VARIAVEIS) delete process.env[v]
  process.env.AUREA_CONTA_PROPRIA_EMAIL = AUREA
  process.env.AUREA_CONTA_CEO_EMAIL = CEO
})
afterEach(() => {
  for (const v of VARIAVEIS) {
    if (anteriores[v] === undefined) delete process.env[v]
    else process.env[v] = anteriores[v]
  }
})

function cenario(): AppState {
  const s = estado({
    'ana@x.com': usuario('Ana', 100_000, []),
    'bia@x.com': usuario('Bia', 50_000, []),
    'cris@x.com': usuario('Cris', 0, []),
    [AUREA]: usuario('Áurea Custódia', 54_000, []),
    [CEO]: usuario('CEO', 71_905, []),
  })
  // Oferta de compra pré-paga da Ana (dinheiro que saiu do disponível) e saque da Bia a caminho: as duas reservas.
  s.buyOrders = [{ id: 'B1', buyer: 'ana@x.com', price: 15_000, qty: 1, createdAt: AGORA, tipoMoeda: 'T', modalidade: 'prepago', pagoAntecipadoCents: 15_500 } as BuyOrder]
  s.saques = [
    { id: 'SAQ-1', userEmail: 'bia@x.com', valorTotal: 5_500, taxa: 500, valorLiquido: 5_000, dadosBancarios: {}, status: 'solicitado', criadoEm: AGORA, previsaoPagamentoEm: AGORA, pagoEm: null, atualizadoEm: AGORA } as Saque,
  ]
  return s
}

describe('saldo dos clientes: Financeiro, Usuários e Indicadores dão o mesmo número, com todas as contas', () => {
  it('Financeiro (com o livro), lista de Usuários sem filtro e Indicadores batem ao centavo — Áurea e CEO dentro', () => {
    const s = cenario()

    const financeiro = saldoDosClientes({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [], ledger: [] })

    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), SEM_FILTRO)
    const lista = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
    })

    const kpis = montarKpis({ state: s, retiradas: [], periodo: periodoMensal(2026, 12), agora: AGORA, historicoDaFila: null, planos: null })

    // 275.905 de disponível (Ana + Bia + Áurea + CEO) + 15.500 de oferta pré-paga + 5.500 de saque a caminho.
    const somaDeTodasAsContas = Object.values(s.users).reduce((t, u) => t + u.balance, 0)
    expect(somaDeTodasAsContas).toBe(275_905)
    expect(financeiro.disponivel).toBe(somaDeTodasAsContas)
    expect(financeiro.emReserva).toBe(21_000)
    expect(financeiro.total).toBe(296_905)
    expect(lista.total).toBe(financeiro.total)
    expect(kpis.contas.saldoTotal).toBe(financeiro.total)

    // Contas com saldo: todas as que têm dinheiro, as duas da empresa inclusive.
    expect(kpis.contas.comSaldo).toBe(4)
    expect(kpis.contas.total).toBe(5)
    expect(financeiro.contas).toBe(5)
  })

  it('o resumo não tem mais "contas de fora": não existe separação nem observação sobre Áurea ou CEO', () => {
    const s = cenario()
    const r = resumoDeSaldos({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [] })
    expect('fora' in r).toBe(false)
    expect(Object.keys(linhasDeUsuarios(s, {}, new Set(), AGORA)[0])).not.toContain('contaDaEmpresa')
  })

  it('o livro-razão também soma todas as contas: a diferença a explicar considera a Áurea e o CEO', () => {
    const s = cenario()
    const lancamento = (userEmail: string, valor: number) => ({ userEmail, tipo: 'deposito', valor, sinal: 1 }) as unknown as import('@/domain/ledger').LedgerEntry
    const r = saldoDosClientes({
      usuarios: s.users,
      ofertasDeCompra: [],
      saques: [],
      ledger: [lancamento('ana@x.com', 100_000), lancamento('bia@x.com', 50_000), lancamento(AUREA, 54_000), lancamento(CEO, 71_905)],
    })
    expect(r.reconciliacao.somaDosLancamentos).toBe(275_905)
    expect(r.reconciliacao.diferencaAExplicar).toBe(0)
  })

  it('lista filtrada soma só as contas filtradas — e a reserva só de quem está nela', () => {
    const s = cenario()
    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), { ...SEM_FILTRO, busca: 'bia' })
    const r = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
    })
    expect(r.contas).toBe(1)
    expect(r.disponivel).toBe(50_000)
    // A oferta pré-paga é da Ana, que não está na lista: só o saque da Bia entra.
    expect(r.reservas).toEqual({ ofertasPrePagas: 0, saquesACaminho: 5_500 })
    expect(r.total).toBe(55_500)
  })

  it('a isenção de taxa continua das duas contas, sem relação com o saldo', () => {
    expect(ehContaDaAurea(AUREA)).toBe(true)
    expect(ehContaDoCeo(CEO)).toBe(true)
    expect(ehContaDaAurea(CEO)).toBe(false)
    expect(ehContaDoCeo('ana@x.com')).toBe(false)
  })
})
