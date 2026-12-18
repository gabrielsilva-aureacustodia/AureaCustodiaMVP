/**
 * O extrato mostra cada ajuste de saldo na data em que o livro-razão o lançou (17/12/2026).
 *
 * O caso que motivou: a conta do Carlos Afonso levou R$ 10,00 em 07/11 e R$ 20,00 em 12/12, pagou duas faturas de
 * R$ 10,00, e o extrato mostrava UMA linha de R$ 30,00 datada de 07/11. Quem lia concluía que havia saldo na
 * emissão da fatura de dezembro e que nada foi descontado. O saldo estava certo; a leitura, não.
 */

import { describe, expect, it } from 'vitest'

import { estadoDoUsuario } from '@/domain/estado-do-usuario'
import {
  ajustesDoLivro,
  DESCRICAO_DO_AJUSTE,
  DESCRICAO_DO_SALDO_ANTERIOR_E_OUTROS,
  statementTotals,
  userStatement,
} from '@/domain/statement'
import { estado, usuario } from '@/domain/testing/fixtures'
import type { AjusteDeSaldo, AppState, FaturaCustodia } from '@/domain/types'

const EU = 'eu'
const DIA = 86_400_000
const T_07_11 = Date.UTC(2026, 10, 7, 18, 54)
const T_20_11 = Date.UTC(2026, 10, 20, 12, 0)
const T_12_12 = Date.UTC(2026, 11, 12, 15, 30)
const T_17_12 = Date.UTC(2026, 11, 17, 22, 56)

function faturaPaga(id: string, quando: number): FaturaCustodia {
  return {
    id,
    userEmail: EU,
    competencia: '2026-11',
    quantidadeMoedas: 5,
    moedaIds: [],
    valorCents: 1_000,
    status: 'paga',
    formaPagamento: 'saldo',
    dataEmissao: quando,
    dataVencimento: quando + 30 * DIA,
    dataPagamento: quando,
    origem: 'ciclo_mensal',
    planoId: null,
  }
}

/** Duas faturas de R$ 10,00 pagas com o saldo e um saldo final de R$ 10,00: sobra o que os ajustes explicam (R$ 30,00). */
function contaDoCarlos(): AppState {
  const s = estado({ [EU]: usuario('Carlos', 1_000, []) })
  s.faturasCustodia = [faturaPaga('FAT-1', T_20_11), faturaPaga('FAT-2', T_17_12)]
  return s
}

const AJUSTES: AjusteDeSaldo[] = [
  { date: T_07_11, impacto: 1_000, descricao: 'Ajuste manual de saldo autorizado pela equipe — depositado em conta' },
  { date: T_12_12, impacto: 2_000, descricao: 'Ajuste manual de saldo autorizado pela equipe — depositado em conta' },
]

describe('extrato com os ajustes na data do livro-razão', () => {
  it('cada ajuste vira a própria linha, na data dele, e o saldo corrente conta a história de verdade', () => {
    const linhas = userStatement(contaDoCarlos(), EU, Date.now(), AJUSTES)

    expect(linhas.map((l) => [l.dateBR, l.kind, l.impacto, l.saldoApos])).toEqual([
      ['07/11/2026', 'Ajuste de saldo', 1_000, 1_000],
      ['20/11/2026', 'Taxa de custódia', -1_000, 0],
      ['12/12/2026', 'Ajuste de saldo', 2_000, 2_000],
      ['17/12/2026', 'Taxa de custódia', -1_000, 1_000],
    ])
    // O invariante de sempre: a soma é o saldo, e a última linha termina nele.
    expect(statementTotals(linhas).variacaoSaldo).toBe(1_000)
    expect(linhas[linhas.length - 1].saldoApos).toBe(1_000)
    // Nunca passa por um saldo negativo que a conta não teve.
    expect(Math.min(...linhas.map((l) => l.saldoApos))).toBeGreaterThanOrEqual(0)
  })

  it('o saldo da fatura de dezembro aparece: havia R$ 20,00 na conta e R$ 10,00 saíram', () => {
    const linhas = userStatement(contaDoCarlos(), EU, Date.now(), AJUSTES)
    const dezembro = linhas.find((l) => l.dateBR === '17/12/2026')
    expect(dezembro?.impacto).toBe(-1_000)
    expect(dezembro?.saldoApos).toBe(1_000)
  })

  it('sem ajustes do livro, vale a linha única de sempre (conta sem banco, ou leitura que falhou)', () => {
    const linhas = userStatement(contaDoCarlos(), EU, Date.now())
    const ajustes = linhas.filter((l) => l.kind === 'Ajuste de saldo')
    expect(ajustes).toHaveLength(1)
    expect(ajustes[0].descricao).toBe(DESCRICAO_DO_AJUSTE)
    expect(ajustes[0].impacto).toBe(3_000)
    expect(linhas[linhas.length - 1].saldoApos).toBe(1_000)
  })

  it('se os ajustes do livro passam da diferença, nada se chuta: volta a linha única inteira', () => {
    // O estado já explica mais do que o livro (o resto daria negativo): datar seria inventar um saldo inicial negativo.
    const passam: AjusteDeSaldo[] = [...AJUSTES, { date: T_12_12 + 1_000, impacto: 20_200, descricao: 'x' }]
    const linhas = userStatement(contaDoCarlos(), EU, Date.now(), passam)
    const ajustes = linhas.filter((l) => l.kind === 'Ajuste de saldo')
    expect(ajustes).toHaveLength(1)
    expect(ajustes[0].descricao).toBe(DESCRICAO_DO_AJUSTE)
    expect(ajustes[0].impacto).toBe(3_000)
    expect(linhas[linhas.length - 1].saldoApos).toBe(1_000)
  })

  it('o que o livro não data (saldo anterior, ajuste do sistema) fica numa linha só no começo, e a conta fecha', () => {
    // A conta tinha R$ 50,00 antes do livro-razão existir; a equipe ajustou R$ 10,00 em 07/11 e R$ 20,00 em 12/12.
    const s = estado({ [EU]: usuario('Eu', 6_000, []) })
    s.faturasCustodia = [faturaPaga('FAT-1', T_20_11), faturaPaga('FAT-2', T_17_12)]
    const linhas = userStatement(s, EU, Date.now(), AJUSTES)

    expect(linhas.map((l) => [l.kind, l.descricao, l.impacto, l.saldoApos])).toEqual([
      ['Ajuste de saldo', DESCRICAO_DO_SALDO_ANTERIOR_E_OUTROS, 5_000, 5_000],
      ['Ajuste de saldo', 'Ajuste manual de saldo autorizado pela equipe — depositado em conta', 1_000, 6_000],
      ['Taxa de custódia', expect.any(String), -1_000, 5_000],
      ['Ajuste de saldo', 'Ajuste manual de saldo autorizado pela equipe — depositado em conta', 2_000, 7_000],
      ['Taxa de custódia', expect.any(String), -1_000, 6_000],
    ])
    expect(Math.min(...linhas.map((l) => l.saldoApos))).toBeGreaterThanOrEqual(0)
  })

  it('dois ajustes da equipe que se anulam aparecem os dois, nas datas deles, sem linha de resto', () => {
    const s = estado({ [EU]: usuario('Eu', 500, []) })
    s.deposits.push({ userEmail: EU, valor: 500, date: T_07_11 })
    const seAnulam: AjusteDeSaldo[] = [
      { date: T_12_12, impacto: -200, descricao: 'a' },
      { date: T_12_12 + 5_000, impacto: 200, descricao: 'b' },
    ]
    const linhas = userStatement(s, EU, Date.now(), seAnulam)
    expect(linhas.filter((l) => l.kind === 'Ajuste de saldo').map((l) => l.impacto)).toEqual([-200, 200])
    expect(linhas.some((l) => l.descricao === DESCRICAO_DO_SALDO_ANTERIOR_E_OUTROS || l.descricao === DESCRICAO_DO_AJUSTE)).toBe(false)
    expect(linhas[linhas.length - 1].saldoApos).toBe(500)
  })

  it('conta sem nenhuma diferença e sem ajuste da equipe não ganha linha de ajuste', () => {
    const s = estado({ [EU]: usuario('Eu', 500, []) })
    s.deposits.push({ userEmail: EU, valor: 500, date: T_07_11 })
    expect(userStatement(s, EU, Date.now(), []).some((l) => l.kind === 'Ajuste de saldo')).toBe(false)
  })

  it('ajuste com sinal negativo (a equipe tirou saldo) também entra, com o sinal certo', () => {
    const s = estado({ [EU]: usuario('Eu', 800, []) })
    s.deposits.push({ userEmail: EU, valor: 1_000, date: T_07_11 })
    const linhas = userStatement(s, EU, Date.now(), [{ date: T_12_12, impacto: -200, descricao: 'Ajuste manual de saldo autorizado pela equipe — depositado em conta' }])
    expect(linhas.map((l) => [l.kind, l.impacto, l.saldoApos])).toEqual([
      ['Depósito', 1_000, 1_000],
      ['Ajuste de saldo', -200, 800],
    ])
  })

  it('na visão do cliente, os ajustes vão no estado e o extrato os usa sem argumento extra', () => {
    const completo = contaDoCarlos()
    const visao = estadoDoUsuario(completo, EU, (e) => `anon-${e}`, AJUSTES)
    expect(visao.ajustesDoLivro).toHaveLength(2)

    const linhas = userStatement(visao, EU)
    expect(linhas.filter((l) => l.kind === 'Ajuste de saldo').map((l) => l.dateBR)).toEqual(['07/11/2026', '12/12/2026'])
  })

  it('sem ajustes a entregar, a visão do cliente nem leva o campo', () => {
    expect(estadoDoUsuario(contaDoCarlos(), EU, (e) => e).ajustesDoLivro).toBeUndefined()
    expect(estadoDoUsuario(contaDoCarlos(), EU, (e) => e, []).ajustesDoLivro).toBeUndefined()
  })
})

describe('ajustesDoLivro — do lançamento do livro-razão para a linha do extrato', () => {
  const lancamentos = [
    { tipo: 'ajuste', createdAt: T_12_12, valor: 2_000, sinal: 1, descricao: 'Ajuste manual de saldo autorizado pela equipe — depositado por Rogério' },
    { tipo: 'ajuste', createdAt: T_07_11, valor: 1_000, sinal: 1, descricao: 'Variação de saldo não explicada por negociação, depósito ou abertura' },
    { tipo: 'ajuste', createdAt: T_20_11, valor: 300, sinal: -1, descricao: 'Ajuste manual de saldo autorizado pela equipe — correção' },
    { tipo: 'custodia', createdAt: T_20_11, valor: 1_000, sinal: -1, descricao: 'Ajuste manual de saldo autorizado pela equipe — não é ajuste' },
    { tipo: 'ajuste', createdAt: T_20_11, valor: 0, sinal: 0, descricao: 'Ajuste manual de saldo autorizado pela equipe — zero' },
  ]

  it('guarda só o ajuste que a EQUIPE fez, com o sinal aplicado e em ordem de data', () => {
    // O ajuste do sistema (a variação de 07/11 acima) fica de fora: foi gravado no dia em que alguém notou, não no dia do dinheiro.
    const saida = ajustesDoLivro(lancamentos)
    expect(saida.map((a) => [a.date, a.impacto])).toEqual([
      [T_20_11, -300],
      [T_12_12, 2_000],
    ])
  })

  it('o texto é o do livro, com o motivo que a equipe escreveu: o cliente e o Admin leem o mesmo (Gabriel, 17/12/2026)', () => {
    const saida = ajustesDoLivro(lancamentos)
    expect(saida[1].descricao).toBe('Ajuste manual de saldo autorizado pela equipe — depositado por Rogério')
    expect(saida[0].descricao).toBe('Ajuste manual de saldo autorizado pela equipe — correção')
  })

  it('o motivo chega ao extrato do cliente pela visão', () => {
    const doLivro = ajustesDoLivro(lancamentos)
    const visao = estadoDoUsuario(contaDoCarlos(), EU, (e) => `anon-${e}`, doLivro)
    expect(JSON.stringify(visao.ajustesDoLivro)).toContain('depositado por Rogério')
  })
})
