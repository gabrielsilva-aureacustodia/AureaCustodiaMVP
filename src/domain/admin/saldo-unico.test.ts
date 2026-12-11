/**
 * O "Saldo dos clientes" é UM número só no Admin (Rogério e Gabriel, 11/12/2026).
 *
 * O Financeiro dizia R$ 2.089,30 (221 contas) e a lista de Usuários R$ 2.629,30 (222 contas): a lista somava o `balance` de
 * todas as contas, o Financeiro deixava de fora a conta da própria Áurea (R$ 540,00 de venda das moedas dela). Depois, no
 * mesmo dia, o Gabriel mandou tirar também a conta do CEO. Este arquivo põe as três telas — Financeiro, lista de Usuários
 * e Indicadores — diante do MESMO estado e exige o MESMO número. Se alguém voltar a somar `balance` por conta própria numa
 * tela, aqui quebra.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { periodoMensal } from '@/domain/dre'
import { ehContaDaAurea, ehContaDaEmpresa, ehContaDoCeo } from '@/domain/isencao'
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

describe('saldo dos clientes: Financeiro, Usuários e Indicadores dão o mesmo número', () => {
  it('as contas da empresa (Áurea e CEO) são reconhecidas pelo e-mail configurado — e só elas', () => {
    expect(ehContaDaAurea(AUREA)).toBe(true)
    expect(ehContaDoCeo(CEO)).toBe(true)
    expect(ehContaDaEmpresa(AUREA)).toBe(true)
    expect(ehContaDaEmpresa(CEO)).toBe(true)
    expect(ehContaDaEmpresa('ana@x.com')).toBe(false)
    expect(ehContaDaEmpresa(null)).toBe(false)
  })

  it('Financeiro (com o livro), lista de Usuários sem filtro e Indicadores batem ao centavo', () => {
    const s = cenario()

    const financeiro = saldoDosClientes({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [], ledger: [], excluir: ehContaDaEmpresa })

    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), SEM_FILTRO)
    const lista = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
      excluir: ehContaDaEmpresa,
    })

    const kpis = montarKpis({ state: s, retiradas: [], periodo: periodoMensal(2026, 12), agora: AGORA, historicoDaFila: null, planos: null })

    // 150.000 de disponível (Ana + Bia) + 15.500 de oferta pré-paga + 5.500 de saque a caminho, sem os 54.000 da Áurea
    // nem os 71.905 do CEO.
    expect(financeiro.disponivel).toBe(150_000)
    expect(financeiro.emReserva).toBe(21_000)
    expect(financeiro.total).toBe(171_000)
    expect(lista.total).toBe(financeiro.total)
    expect(kpis.contas.saldoTotal).toBe(financeiro.total)

    // O que ficou de fora está dito, e a soma por fora chega ao saldo de todas as contas.
    expect(financeiro.fora).toEqual({ contas: 2, disponivel: 54_000 + 71_905 })
    expect(lista.fora).toEqual(financeiro.fora)
    const somaDeTodasAsContas = Object.values(s.users).reduce((t, u) => t + u.balance, 0)
    expect(financeiro.disponivel + financeiro.fora.disponivel).toBe(somaDeTodasAsContas)

    // Contagem de contas com saldo: as da empresa não são clientes.
    expect(kpis.contas.comSaldo).toBe(2)
    expect(kpis.contas.total).toBe(5)
    expect(financeiro.contas).toBe(3)
  })

  it('lista filtrada soma só as contas filtradas — e a reserva só de quem está nela', () => {
    const s = cenario()
    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), { ...SEM_FILTRO, busca: 'bia' })
    const r = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
      excluir: ehContaDaEmpresa,
    })
    expect(r.contas).toBe(1)
    expect(r.disponivel).toBe(50_000)
    // A oferta pré-paga é da Ana, que não está na lista: só o saque da Bia entra.
    expect(r.reservas).toEqual({ ofertasPrePagas: 0, saquesACaminho: 5_500 })
    expect(r.total).toBe(55_500)
  })

  it('a linha de cada conta da empresa vem marcada, para a tabela dizer que ela fica fora', () => {
    const linhas = linhasDeUsuarios(cenario(), {}, new Set(), AGORA)
    expect(linhas.filter((l) => l.contaDaEmpresa === 'aurea').map((l) => l.email)).toEqual([AUREA])
    expect(linhas.filter((l) => l.contaDaEmpresa === 'ceo').map((l) => l.email)).toEqual([CEO])
    expect(linhas.filter((l) => l.contaDaEmpresa === null)).toHaveLength(3)
  })

  it('sem conta da empresa configurada, ninguém é excluído e o número é a soma de todas as contas', () => {
    for (const v of VARIAVEIS) delete process.env[v]
    const s = cenario()
    const r = resumoDeSaldos({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [], excluir: ehContaDaEmpresa })
    expect(r.fora).toEqual({ contas: 0, disponivel: 0 })
    expect(r.disponivel).toBe(275_905)
  })

  it('tirar a conta do CEO do saldo não tira a isenção nem cria taxa: é só apresentação', () => {
    // Uma conta pode estar fora do "Saldo dos clientes" e ainda assim ser comum nas taxas (o CEO paga comissão com
    // clientes). Aqui só se garante que as duas perguntas continuam separadas.
    expect(ehContaDaEmpresa(CEO)).toBe(true)
    expect(ehContaDaAurea(CEO)).toBe(false)
  })
})
