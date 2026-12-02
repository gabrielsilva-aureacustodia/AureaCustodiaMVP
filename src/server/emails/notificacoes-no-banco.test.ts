/**
 * O módulo de notificações contra um Postgres de verdade (PGlite): o sino nasce do mesmo evento do e-mail, os dois
 * interruptores do painel valem na hora do envio, o modelo travado não desliga, e o repositório guarda só a diferença
 * do padrão. Uma instância de PGlite para o arquivo inteiro.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { MensagemDeEmail, ResultadoDeEnvio } from '@/lib/email/tipos'
import { bancoDeTeste, type BancoDeTeste } from '@/server/admin/testing/pglite'

import { despacharPendentes } from './despachar'
import { buscarPorChave, enfileirarEmails } from './fila'
import {
  contarNaoLidas,
  gravarInterruptor,
  gravarNotificacaoDoApp,
  gravarTextoDoModelo,
  lerModelosGravados,
  listarHistoricoDeEnvios,
  listarNotificacoesDoApp,
  marcarComoLidas,
  restaurarTextoPadrao,
} from './notificacoes-repo'
import type { EventoDeEmail } from './tipos'

let banco: BancoDeTeste
const MARIA = 'maria@x.com'
const JOSE = 'jose@x.com'
const QUANDO = Date.UTC(2026, 10, 17, 15, 0)

function provedorFalso() {
  const recebidas: MensagemDeEmail[] = []
  return {
    recebidas,
    enviar: async (m: MensagemDeEmail): Promise<ResultadoDeEnvio> => {
      recebidas.push(m)
      return { ok: true, id: 'msg_1' }
    },
  }
}

const deposito = (chave: string, para = MARIA): EventoDeEmail => ({
  chave,
  tipo: 'deposito',
  para,
  dados: { nome: 'Maria', valorCents: 10_000, metodo: 'pix', data: QUANDO },
})

const fatura = (chave: string, para = MARIA): EventoDeEmail => ({
  chave,
  tipo: 'fatura_paga',
  para,
  dados: { nome: 'Maria', faturaId: 'F1', valorCents: 200, quantidadeMoedas: 1, competencia: '2026-12', forma: 'pix', data: QUANDO },
})

const enfileirar = (...e: EventoDeEmail[]) => banco.executar((tx) => enfileirarEmails(tx, e, Date.now()))
const sino = (email = MARIA) => banco.executar((tx) => listarNotificacoesDoApp(tx, email))
const status = async (chave: string) => (await banco.executar((tx) => buscarPorChave(tx, chave)))?.status

describe('notificações no banco', () => {
  beforeAll(async () => {
    banco = await bancoDeTeste()
  }, 120_000)
  afterAll(async () => {
    await banco.fechar()
  })

  it('o mesmo evento vira e-mail e sino, com o título e o destino do modelo', async () => {
    await enfileirar(deposito('dep:1'))
    const p = provedorFalso()
    const r = await despacharPendentes(banco.executar, p.enviar)
    expect(r.enviados).toBe(1)
    expect(p.recebidas[0].html).toContain('Dinheiro na conta')
    const [n] = await sino()
    expect(n).toMatchObject({ tipo: 'deposito', titulo: 'Dinheiro na conta', destino: '/conta/extrato', tom: 'sucesso', lida: false })
    expect(n.resumo).toContain('R$')
  })

  it('despachar de novo não cria um segundo sino (a chave do evento é única)', async () => {
    const antes = (await sino()).length
    await banco.executar((tx) =>
      gravarNotificacaoDoApp(tx, { chave: 'dep:1', userEmail: MARIA, tipo: 'deposito', titulo: 'x', resumo: 'y', destino: '/', tom: 'info' }, Date.now()),
    )
    expect((await sino()).length).toBe(antes)
  })

  it('e-mail desligado no painel: não sai e-mail, a linha fica "desligado", e o sino continua', async () => {
    await banco.executar((tx) => gravarInterruptor(tx, 'fatura_paga', 'email', false, 'ana@x.com', Date.now()))
    await enfileirar(fatura('fat:1'))
    const p = provedorFalso()
    const r = await despacharPendentes(banco.executar, p.enviar)
    expect(r).toMatchObject({ enviados: 0, desligados: 1 })
    expect(p.recebidas).toHaveLength(0)
    expect(await status('fat:1')).toBe('desligado')
    expect((await sino()).map((n) => n.tipo)).toContain('fatura_paga')
  })

  it('sino desligado: o e-mail sai e nada aparece no app', async () => {
    await banco.executar((tx) => gravarInterruptor(tx, 'fatura_paga', 'email', true, 'ana@x.com', Date.now()))
    await banco.executar((tx) => gravarInterruptor(tx, 'fatura_paga', 'app', false, 'ana@x.com', Date.now()))
    await enfileirar(fatura('fat:2', JOSE))
    const p = provedorFalso()
    const r = await despacharPendentes(banco.executar, p.enviar)
    expect(r.enviados).toBe(1)
    expect(await sino(JOSE)).toEqual([])
  })

  it('modelo travado ignora o interruptor: dinheiro entrando sempre avisa', async () => {
    await banco.executar((tx) => gravarInterruptor(tx, 'deposito', 'email', false, 'ana@x.com', Date.now()))
    await banco.executar((tx) => gravarInterruptor(tx, 'deposito', 'app', false, 'ana@x.com', Date.now()))
    await enfileirar(deposito('dep:2', JOSE))
    const p = provedorFalso()
    expect((await despacharPendentes(banco.executar, p.enviar)).enviados).toBe(1)
    expect((await sino(JOSE)).map((n) => n.tipo)).toEqual(['deposito'])
  })

  it('o texto que a equipe gravou vale no e-mail e no sino', async () => {
    await banco.executar((tx) =>
      gravarTextoDoModelo(
        tx,
        { chave: 'deposito', assunto: 'Caiu {{valor}}', preheader: null, titulo: 'Caiu!', corpoMd: 'Entrou **{{valor}}**.', botaoRotulo: null, botaoUrl: null, tom: null },
        'ana@x.com',
        Date.now(),
      ),
    )
    await enfileirar(deposito('dep:3', 'carlos@x.com'))
    const p = provedorFalso()
    await despacharPendentes(banco.executar, p.enviar)
    expect(p.recebidas[0].assunto).toMatch(/^Caiu R\$/)
    expect((await sino('carlos@x.com'))[0]).toMatchObject({ titulo: 'Caiu!' })
    expect((await sino('carlos@x.com'))[0].resumo).toMatch(/^Entrou R\$/)
  })

  it('restaurar o padrão apaga o texto e preserva os interruptores', async () => {
    await banco.executar((tx) => restaurarTextoPadrao(tx, 'deposito', 'ana@x.com', Date.now()))
    const m = (await banco.executar((tx) => lerModelosGravados(tx))).deposito
    expect(m).toMatchObject({ assunto: null, corpoMd: null, titulo: null, ativoEmail: false, ativoApp: false })
  })

  it('o sino: contar, marcar uma e marcar todas como lidas, sempre só da própria conta', async () => {
    const lista = await sino()
    expect(await banco.executar((tx) => contarNaoLidas(tx, MARIA))).toBe(lista.length)
    await banco.executar((tx) => marcarComoLidas(tx, JOSE, Date.now(), lista[0].id))
    expect(await banco.executar((tx) => contarNaoLidas(tx, MARIA))).toBe(lista.length)
    await banco.executar((tx) => marcarComoLidas(tx, MARIA, Date.now(), lista[0].id))
    expect(await banco.executar((tx) => contarNaoLidas(tx, MARIA))).toBe(lista.length - 1)
    await banco.executar((tx) => marcarComoLidas(tx, MARIA, Date.now()))
    expect(await banco.executar((tx) => contarNaoLidas(tx, MARIA))).toBe(0)
  })

  it('o histórico lista os envios, do mais novo ao mais antigo, e filtra por tipo', async () => {
    const todos = await banco.executar((tx) => listarHistoricoDeEnvios(tx))
    expect(todos.length).toBeGreaterThanOrEqual(5)
    expect(todos[0].id).toBeGreaterThan(todos[todos.length - 1].id)
    const so = await banco.executar((tx) => listarHistoricoDeEnvios(tx, { tipo: 'fatura_paga' }))
    expect(so.every((l) => l.tipo === 'fatura_paga')).toBe(true)
    expect(so.map((l) => l.status)).toContain('desligado')
  })
})
