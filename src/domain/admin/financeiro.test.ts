import { describe, expect, it } from 'vitest'

import { periodoMensal, periodoTrimestral } from '@/domain/dre'
import type { LedgerEntry, LedgerTipo, Sinal } from '@/domain/ledger'
import type { FaturaCustodia, Saque } from '@/domain/types'

import { resumirFinanceiro, resumoDeSaldos, saldoDosClientes, somarColunasDeDinheiro } from './financeiro'

const EM = (mes: number, dia: number): number => new Date(2026, mes - 1, dia, 12).getTime()

function l(tipo: LedgerTipo, valor: number, createdAt: number, sinal: Sinal, refExterna: string | null = null, refInterna: string | null = null): LedgerEntry {
  return {
    createdAt,
    userEmail: 'a@x.com',
    tipo,
    valor,
    sinal,
    tipoMoeda: null,
    quantidade: null,
    refInterna,
    refExterna,
    descricao: '',
    saldoApos: 0,
    hashAnterior: '0',
    hash: '1',
  }
}

function saque(id: string, status: Saque['status'], valorLiquido: number, taxa: number, pagoEm: number | null): Saque {
  return {
    id,
    userEmail: 'a@x.com',
    valorTotal: valorLiquido + taxa,
    taxa,
    valorLiquido,
    dadosBancarios: {},
    status,
    criadoEm: EM(8, 1),
    previsaoPagamentoEm: EM(8, 4),
    pagoEm,
    atualizadoEm: EM(8, 4),
  }
}

function fatura(id: string, status: FaturaCustodia['status'], valorCents: number, dataEmissao: number): FaturaCustodia {
  return { id, userEmail: 'a@x.com', competencia: '2026-08', quantidadeMoedas: 1, moedaIds: [], valorCents, status, dataEmissao, dataVencimento: dataEmissao + 1 }
}

describe('resumirFinanceiro', () => {
  const ledger = [
    l('deposito', 10000, EM(7, 30), 1),
    l('deposito', 5000, EM(8, 2), 1),
    l('deposito', 7000, EM(8, 3), 1, 'mp-123'),
    l('saque', 4500, EM(8, 4), -1),
    l('taxa_saque', 500, EM(8, 4), -1),
    l('comissao', 250, EM(8, 10), -1),
    l('custodia', 400, EM(8, 1), 0),
    l('custodia', 400, EM(8, 12), -1),
    l('taxa_retirada', 5000, EM(9, 1), -1),
    l('compra', 20000, EM(8, 10), -1),
  ]

  it('cartões do mês: depósitos (e quanto veio pelo gateway), saques pagos e pendentes, custódia faturada', () => {
    const r = resumirFinanceiro({
      ledger,
      saques: [saque('S1', 'pago', 4500, 500, EM(8, 4)), saque('S2', 'pago', 900, 500, EM(7, 4)), saque('S3', 'solicitado', 1500, 500, null)],
      faturas: [fatura('F1', 'paga', 400, EM(8, 1)), fatura('F2', 'pendente', 600, EM(8, 1)), fatura('F3', 'cancelada', 999, EM(8, 1)), fatura('F4', 'paga', 400, EM(7, 1))],
      periodo: periodoMensal(2026, 8),
    })
    expect(r.depositos).toEqual({ quantidade: 2, valor: 12000, peloGateway: { quantidade: 1, valor: 7000 } })
    expect(r.saquesPagos).toEqual({ quantidade: 1, valorLiquido: 4500, tarifas: 500 })
    expect(r.saquesPendentes).toEqual({ quantidade: 1, valorLiquido: 1500 })
    expect(r.custodiaFaturada).toEqual({ faturas: 2, valor: 1000, pago: 400 })
  })

  it('fluxo mês a mês: custódia só conta quando saiu dinheiro; compra e venda não são receita', () => {
    const r = resumirFinanceiro({ ledger, saques: [], faturas: [], periodo: periodoTrimestral(2026, 3) })
    expect(r.fluxoMensal).toEqual([
      { mes: '2026-07', depositos: 10000, saques: 0, comissoes: 0, custodiaPaga: 0, tarifas: 0, receita: 0 },
      { mes: '2026-08', depositos: 12000, saques: 4500, comissoes: 250, custodiaPaga: 400, tarifas: 500, receita: 1150 },
      { mes: '2026-09', depositos: 0, saques: 0, comissoes: 0, custodiaPaga: 0, tarifas: 5000, receita: 5000 },
    ])
  })
})

describe('resumirFinanceiro — fatura paga e depois cancelada (11/12/2026)', () => {
  it('o débito de uma fatura cancelada não entra na receita do fluxo: o dinheiro voltou ao cliente', () => {
    const ledger = [
      l('custodia', 400, EM(8, 12), -1, null, 'FAT-A'),
      // paga e depois cancelada por engano; o livro guarda o débito (não se reescreve), a fatura diz "cancelada"
      l('custodia', 21_200, EM(8, 13), -1, null, 'FAT-B'),
      l('estorno', 200, EM(8, 20), 1, null, 'FAT-C'),
      l('custodia', 200, EM(8, 14), -1, null, 'FAT-C'),
      // sem fatura conhecida (cobrança antiga): continua valendo
      l('custodia', 300, EM(8, 15), -1, null, 'PLC-1'),
    ]
    const faturas = [fatura('FAT-A', 'paga', 400, EM(8, 12)), fatura('FAT-B', 'cancelada', 21_200, EM(8, 13)), fatura('FAT-C', 'cancelada', 200, EM(8, 14))]
    const r = resumirFinanceiro({ ledger, saques: [], faturas, periodo: periodoMensal(2026, 8) })
    expect(r.fluxoMensal).toEqual([{ mes: '2026-08', depositos: 0, saques: 0, comissoes: 0, custodiaPaga: 700, tarifas: 0, receita: 700 }])
  })
})

describe('resumoDeSaldos (11/12/2026)', () => {
  it('diz o que deixou de fora, para a soma por fora chegar ao saldo de todas as contas', () => {
    const r = resumoDeSaldos({
      usuarios: { 'a@x.com': { balance: 1_000 }, 'aurea@x.com': { balance: 540 } },
      ofertasDeCompra: [],
      saques: [],
      excluir: (e) => e === 'aurea@x.com',
    })
    expect(r).toMatchObject({ contas: 1, disponivel: 1_000, total: 1_000, fora: { contas: 1, disponivel: 540 } })
  })

  it('reserva só conta para quem está no conjunto', () => {
    const r = resumoDeSaldos({
      usuarios: { 'a@x.com': { balance: 1_000 } },
      ofertasDeCompra: [{ buyer: 'b@x.com', modalidade: 'prepago', pagoAntecipadoCents: 700 }],
      saques: [saque('S1', 'solicitado', 500, 100, null)],
    })
    expect(r.reservas).toEqual({ ofertasPrePagas: 0, saquesACaminho: 600 })
  })
})

describe('resumirFinanceiro — saque recusado (14/10/2026)', () => {
  it('o estorno devolve líquido e tarifa: a coluna de saques perde o líquido e a de tarifas perde a tarifa', () => {
    const ledger = [
      l('saque', 9500, EM(8, 4), -1, null, 'SAQ-A'),
      l('taxa_saque', 500, EM(8, 4), -1, null, 'SAQ-A'),
      l('saque', 4500, EM(8, 5), -1, null, 'SAQ-B'),
      l('taxa_saque', 500, EM(8, 5), -1, null, 'SAQ-B'),
      l('estorno', 10000, EM(8, 9), 1, null, 'SAQ-A'),
      // estorno de custódia (outra referência) não é saque
      l('estorno', 200, EM(8, 9), 1, null, 'PLC-1'),
    ]
    const r = resumirFinanceiro({ ledger, saques: [], faturas: [], periodo: periodoMensal(2026, 8) })
    expect(r.fluxoMensal).toEqual([{ mes: '2026-08', depositos: 0, saques: 4500, comissoes: 0, custodiaPaga: 0, tarifas: 500, receita: 500 }])
  })
})

describe('somarColunasDeDinheiro', () => {
  it('acha a coluna pelo nome, soma em reais e devolve centavos; coluna ausente é null', () => {
    const soma = somarColunasDeDinheiro(
      ['Data', 'Valor_Bruto', 'Tarifa_Gateway', 'Valor_Liquido'],
      [
        { Data: 'x', Valor_Bruto: 50, Tarifa_Gateway: 0.99, Valor_Liquido: 49.01 },
        { Data: 'y', Valor_Bruto: 202.1, Tarifa_Gateway: 2.02, Valor_Liquido: '' },
      ],
      { bruto: /bruto/i, tarifa: /tarifa/i, liquido: /liquido/i, parcelas: /parcela/i },
    )
    expect(soma).toEqual({ bruto: 25210, tarifa: 301, liquido: 4901, parcelas: null })
  })
})


describe('saldoDosClientes', () => {
  const lanc = (email: string, tipo: LedgerTipo, valor: number, sinal: Sinal): LedgerEntry => ({ ...l(tipo, valor, EM(8, 1), sinal), userEmail: email })

  it('soma disponível e reservas, fecha com o livro-razão e deixa a conta da Áurea de fora', () => {
    const ledger = [
      lanc('a@x.com', 'deposito', 10_000, 1),
      lanc('a@x.com', 'compra', 6_000, -1),
      lanc('a@x.com', 'comissao', 100, -1),
      lanc('a@x.com', 'saque', 2_000, -1),
      lanc('b@x.com', 'deposito', 500, 1),
      lanc('aurea@x.com', 'deposito', 99_999, 1),
    ]
    const r = saldoDosClientes({
      usuarios: { 'a@x.com': { balance: 1_900 }, 'b@x.com': { balance: 500 }, 'aurea@x.com': { balance: 99_999 } },
      ofertasDeCompra: [{ buyer: 'a@x.com', modalidade: 'prepago', pagoAntecipadoCents: 700 }, { buyer: 'b@x.com', modalidade: 'pospago', pagoAntecipadoCents: 50 }],
      saques: [saque('SAQ-1', 'solicitado', 1_500, 500, null), saque('SAQ-2', 'pago', 300, 0, EM(8, 2))],
      ledger,
      excluir: (e) => e === 'aurea@x.com',
    })
    expect(r.contas).toBe(2)
    expect(r.disponivel).toBe(2_400)
    expect(r.reservas).toEqual({ ofertasPrePagas: 700, saquesACaminho: 2_000 })
    expect(r.total).toBe(5_100)
    expect(r.reconciliacao.somaDosLancamentos).toBe(2_400)
    expect(r.reconciliacao.diferencaAExplicar).toBe(0)
  })

  it('mostra a diferença a explicar quando o livro não fecha com os saldos', () => {
    const r = saldoDosClientes({ usuarios: { 'a@x.com': { balance: 1_000 } }, ofertasDeCompra: [], saques: [], ledger: [lanc('a@x.com', 'deposito', 900, 1)] })
    expect(r.reconciliacao.diferencaAExplicar).toBe(100)
  })
})
