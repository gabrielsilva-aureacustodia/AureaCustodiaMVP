/**
 * O "Saldo dos clientes" é UM número só no Admin (Rogério e Gabriel, 11/12/2026).
 *
 * O Financeiro dizia R$ 2.089,30 (221 contas) e a lista de Usuários R$ 2.629,30 (222 contas): a lista somava o `balance` de
 * todas as contas, o Financeiro deixava de fora a conta da própria Áurea (R$ 540,00 de venda das moedas dela). Este arquivo
 * põe as três telas — Financeiro, lista de Usuários e Indicadores — diante do MESMO estado e exige o MESMO número. Se alguém
 * voltar a somar `balance` por conta própria numa tela, aqui quebra.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { periodoMensal } from '@/domain/dre'
import { ehContaDaAurea } from '@/domain/isencao'
import { montarKpis } from '@/domain/kpis'
import { estado, usuario } from '@/domain/testing/fixtures'
import type { AppState, BuyOrder, Saque } from '@/domain/types'

import { resumoDeSaldos, saldoDosClientes } from './financeiro'
import { filtrarUsuarios, linhasDeUsuarios, type FiltroUsuarios } from './usuarios'

const AUREA = 'aurea@empresa.com.br'
const SEM_FILTRO: FiltroUsuarios = { busca: '', cadastro: null, inadimplente: false, comSaldo: false, comMoeda: false, criadoDe: null, criadoAte: null }
const AGORA = new Date(2026, 11, 11, 12).getTime()

let anterior: string | undefined
beforeEach(() => {
  anterior = process.env.AUREA_CONTA_PROPRIA_EMAIL
  process.env.AUREA_CONTA_PROPRIA_EMAIL = AUREA
})
afterEach(() => {
  if (anterior === undefined) delete process.env.AUREA_CONTA_PROPRIA_EMAIL
  else process.env.AUREA_CONTA_PROPRIA_EMAIL = anterior
})

function cenario(): AppState {
  const s = estado({
    'ana@x.com': usuario('Ana', 100_000, []),
    'bia@x.com': usuario('Bia', 50_000, []),
    'cris@x.com': usuario('Cris', 0, []),
    [AUREA]: usuario('Áurea Custódia', 54_000, []),
  })
  // Oferta de compra pré-paga da Ana (dinheiro que saiu do disponível) e saque da Bia a caminho: as duas reservas.
  s.buyOrders = [{ id: 'B1', buyer: 'ana@x.com', price: 15_000, qty: 1, createdAt: AGORA, tipoMoeda: 'T', modalidade: 'prepago', pagoAntecipadoCents: 15_500 } as BuyOrder]
  s.saques = [
    { id: 'SAQ-1', userEmail: 'bia@x.com', valorTotal: 5_500, taxa: 500, valorLiquido: 5_000, dadosBancarios: {}, status: 'solicitado', criadoEm: AGORA, previsaoPagamentoEm: AGORA, pagoEm: null, atualizadoEm: AGORA } as Saque,
  ]
  return s
}

describe('saldo dos clientes: Financeiro, Usuários e Indicadores dão o mesmo número', () => {
  it('a conta da Áurea é reconhecida pelo e-mail configurado', () => {
    expect(ehContaDaAurea(AUREA)).toBe(true)
    expect(ehContaDaAurea('ana@x.com')).toBe(false)
  })

  it('Financeiro (com o livro), lista de Usuários sem filtro e Indicadores batem ao centavo', () => {
    const s = cenario()

    const financeiro = saldoDosClientes({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [], ledger: [], excluir: ehContaDaAurea })

    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), SEM_FILTRO)
    const lista = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
      excluir: ehContaDaAurea,
    })

    const kpis = montarKpis({ state: s, retiradas: [], periodo: periodoMensal(2026, 12), agora: AGORA, historicoDaFila: null, planos: null })

    // 150.000 de disponível (Ana + Bia) + 15.500 de oferta pré-paga + 5.500 de saque a caminho, sem os 54.000 da Áurea.
    expect(financeiro.disponivel).toBe(150_000)
    expect(financeiro.emReserva).toBe(21_000)
    expect(financeiro.total).toBe(171_000)
    expect(lista.total).toBe(financeiro.total)
    expect(kpis.contas.saldoTotal).toBe(financeiro.total)

    // O que ficou de fora está dito, e a soma por fora chega ao saldo de todas as contas.
    expect(financeiro.fora).toEqual({ contas: 1, disponivel: 54_000 })
    expect(lista.fora).toEqual(financeiro.fora)
    const somaDeTodasAsContas = Object.values(s.users).reduce((t, u) => t + u.balance, 0)
    expect(financeiro.disponivel + financeiro.fora.disponivel).toBe(somaDeTodasAsContas)

    // Contagem de contas com saldo: a da Áurea não é cliente.
    expect(kpis.contas.comSaldo).toBe(2)
    expect(kpis.contas.total).toBe(4)
    expect(financeiro.contas).toBe(3)
  })

  it('lista filtrada soma só as contas filtradas — e a reserva só de quem está nela', () => {
    const s = cenario()
    const linhas = filtrarUsuarios(linhasDeUsuarios(s, {}, new Set(), AGORA), { ...SEM_FILTRO, busca: 'bia' })
    const r = resumoDeSaldos({
      usuarios: Object.fromEntries(linhas.map((l) => [l.email, { balance: l.saldo }])),
      ofertasDeCompra: s.buyOrders,
      saques: s.saques ?? [],
      excluir: ehContaDaAurea,
    })
    expect(r.contas).toBe(1)
    expect(r.disponivel).toBe(50_000)
    // A oferta pré-paga é da Ana, que não está na lista: só o saque da Bia entra.
    expect(r.reservas).toEqual({ ofertasPrePagas: 0, saquesACaminho: 5_500 })
    expect(r.total).toBe(55_500)
  })

  it('a linha da conta da Áurea vem marcada, para a tabela dizer que ela fica fora', () => {
    const linhas = linhasDeUsuarios(cenario(), {}, new Set(), AGORA)
    expect(linhas.filter((l) => l.contaDaAurea).map((l) => l.email)).toEqual([AUREA])
  })

  it('sem conta da Áurea configurada, ninguém é excluído e o número é a soma de todas as contas', () => {
    delete process.env.AUREA_CONTA_PROPRIA_EMAIL
    delete process.env.NEXT_PUBLIC_AUREA_CONTA_PROPRIA_EMAIL
    const s = cenario()
    const r = resumoDeSaldos({ usuarios: s.users, ofertasDeCompra: s.buyOrders, saques: s.saques ?? [], excluir: ehContaDaAurea })
    expect(r.fora).toEqual({ contas: 0, disponivel: 0 })
    expect(r.disponivel).toBe(204_000)
  })
})
