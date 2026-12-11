/**
 * O painel de notificações contra um Postgres de verdade (PGlite): editar, ligar/desligar, restaurar, a trilha, e a
 * campanha do cadastro incompleto com as três salvaguardas (janela de dias, uma vez por dia, teto do lote).
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { textoVigente } from '@/domain/notificacoes/renderizar'
import { cadastroCompleto } from '@/domain/testing/fixtures'
import type { AppState, User } from '@/domain/types'
import { listarAuditoria } from '@/server/db/repositories/auditoria'
import { despacharPendentes } from '@/server/emails/despachar'
import { enfileirarEmails } from '@/server/emails/fila'
import { listarNotificacoesDoApp } from '@/server/emails/notificacoes-repo'
import type { MensagemDeEmail, ResultadoDeEnvio } from '@/lib/email/tipos'

import { bancoDeTeste, type BancoDeTeste } from './testing/pglite'
import { alternarCanal, carregarPainel, dispararCampanhaDoCadastro, diaDeBrasilia, restaurarModelo, salvarModelo, TETO_DO_DISPARO } from './notificacoes'

let banco: BancoDeTeste
const ATOR = 'gabriel@exemplo.com.br'
const AGORA = Date.UTC(2026, 11, 2, 15, 0) // 02/12/2026 12:00 em Brasília
const DIA = 86_400_000

const conta = (over: Partial<User> = {}): User => ({ name: 'Ana Souza', balance: 0, coins: [], ...over })
const estado = (users: Record<string, User>): AppState => ({ users }) as unknown as AppState

const USUARIOS: Record<string, User> = {
  'completa@x.com': conta({ cadastro: cadastroCompleto() }),
  'a@x.com': conta({ lastAccess: 3 }),
  'b@x.com': conta({ name: 'Bia', lastAccess: 2 }),
  'c@x.com': conta({ name: 'Caio', lastAccess: 1 }),
}

const acoes = async () => (await banco.executar((tx) => listarAuditoria(tx, { limite: 50 }))).map((l) => l.acao)
const fila = () => banco.executar(async (tx) => (await tx.query('SELECT para, status, chave FROM aurea.emails_pendentes ORDER BY id')).rows)

describe('painel de notificações', () => {
  beforeAll(async () => {
    banco = await bancoDeTeste()
  }, 120_000)
  afterAll(async () => {
    await banco.fechar()
  })

  it('sem banco, o painel mostra o catálogo mas não deixa gravar', async () => {
    const p = await carregarPainel(null, estado(USUARIOS))
    expect(p.comBanco).toBe(false)
    expect(p.campanha.aAvisar).toBe(3)
    const def = definicaoDe('compra')!
    expect((await salvarModelo(null, ATOR, 'compra', textoVigente(def))).ok).toBe(false)
    expect((await dispararCampanhaDoCadastro(null, estado(USUARIOS), ATOR, 3)).ok).toBe(false)
  })

  it('salva só a diferença, valida e registra na trilha', async () => {
    const def = definicaoDe('deposito')!
    const r = await salvarModelo(banco.executar, ATOR, 'deposito', { ...textoVigente(def), assunto: 'Caiu {{valor}}!' })
    expect(r.ok).toBe(true)
    const p = await carregarPainel(banco.executar, estado(USUARIOS))
    expect(p.modelos.deposito).toMatchObject({ assunto: 'Caiu {{valor}}!', titulo: null, corpoMd: null, atualizadoPor: ATOR })
    expect(await acoes()).toContain('admin.notificacoes.editar')
  })

  it('recusa texto com campo desconhecido, palavra proibida ou notificação inexistente', async () => {
    const def = definicaoDe('deposito')!
    const base = textoVigente(def)
    expect(await salvarModelo(banco.executar, ATOR, 'deposito', { ...base, corpoMd: 'Oi {{valro}}' })).toMatchObject({ ok: false })
    expect(await salvarModelo(banco.executar, ATOR, 'deposito', { ...base, corpoMd: 'Seu token chegou' })).toMatchObject({ ok: false })
    expect(await salvarModelo(banco.executar, ATOR, 'nao_existe', base)).toMatchObject({ ok: false, erro: 'Esta notificação não existe.' })
    expect(await salvarModelo(banco.executar, ATOR, { x: 1 }, base)).toMatchObject({ ok: false })
  })

  it('restaurar apaga o texto e registra na trilha', async () => {
    expect((await restaurarModelo(banco.executar, ATOR, 'deposito')).ok).toBe(true)
    const p = await carregarPainel(banco.executar, estado(USUARIOS))
    expect(p.modelos.deposito.assunto).toBeNull()
    expect(await acoes()).toContain('admin.notificacoes.restaurar')
  })

  it('liga e desliga um canal; a travada, o canal que não existe e a entrada malformada recusam', async () => {
    expect(await alternarCanal(banco.executar, ATOR, 'envio_postado', 'email', false)).toMatchObject({ ok: true, dados: { ligado: false } })
    expect((await carregarPainel(banco.executar, estado(USUARIOS))).modelos.envio_postado.ativoEmail).toBe(false)
    expect(await acoes()).toContain('admin.notificacoes.desligar')
    expect(await alternarCanal(banco.executar, ATOR, 'envio_postado', 'email', true)).toMatchObject({ ok: true, dados: { ligado: true } })

    const travada = await alternarCanal(banco.executar, ATOR, 'compra', 'email', false)
    expect(travada).toMatchObject({ ok: false })
    expect(travada.ok === false && travada.erro).toContain('dinheiro')
    expect(await alternarCanal(banco.executar, ATOR, 'seguranca_email', 'app', true)).toMatchObject({ ok: false })
    expect(await alternarCanal(banco.executar, ATOR, 'envio_postado', 'sms', true)).toMatchObject({ ok: false })
    expect(await alternarCanal(banco.executar, ATOR, 'nao_existe', 'email', true)).toMatchObject({ ok: false })
  })

  describe('a campanha do cadastro incompleto', () => {
    it('recusa quantidade inválida e acima do teto do lote', async () => {
      for (const q of [0, -1, 'x', null, Number.NaN]) {
        expect(await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, q, AGORA)).toMatchObject({ ok: false })
      }
      const r = await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, TETO_DO_DISPARO + 1, AGORA)
      expect(r).toMatchObject({ ok: false })
    })

    it('enfileira só quem tem o cadastro incompleto, os mais recentes primeiro, e deixa o resto para depois', async () => {
      const r = await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, 2, AGORA)
      expect(r).toMatchObject({ ok: true, dados: { enfileirados: 2, restantes: 1 } })
      const linhas = (await fila()).filter((l) => String(l.chave).startsWith('cadastro-incompleto:'))
      expect(linhas.map((l) => l.para)).toEqual(['a@x.com', 'b@x.com'])
      expect(linhas[0].chave).toBe(`cadastro-incompleto:a@x.com:${diaDeBrasilia(AGORA)}`)
      expect(await acoes()).toContain('admin.notificacoes.disparar')
    })

    it('apertar de novo no mesmo dia não manda duas vezes, e o resto do público sai no disparo seguinte', async () => {
      const r = await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, 3, AGORA + 60_000)
      // a@x.com e b@x.com já estão na fila (janela de 7 dias): sobra só c@x.com.
      expect(r).toMatchObject({ ok: true, dados: { enfileirados: 1, restantes: 0 } })
      expect((await fila()).filter((l) => String(l.chave).startsWith('cadastro-incompleto:'))).toHaveLength(3)
    })

    it('com todos já avisados há pouco, diz que não há ninguém e não enfileira nada', async () => {
      const r = await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, 3, AGORA + 2 * DIA)
      expect(r).toMatchObject({ ok: false })
      expect(r.ok === false && r.erro).toContain('Não há ninguém')
    })

    it('o painel conta quem já foi avisado e quem ainda falta', async () => {
      // `carregarPainel` lê o relógio real para a janela de 7 dias; sem congelar a data, este teste passou a falhar em
      // 09/12/2026, quando a janela dos disparos de 02/12 fechou (11/12/2026).
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(AGORA + 60_000)
      try {
        const p = await carregarPainel(banco.executar, estado(USUARIOS))
        expect(p.campanha).toMatchObject({ contasSemCadastro: 3, jaAvisadas: 3, aAvisar: 0 })
        expect(p.resumo.porTipo.cadastro_incompleto?.pendente).toBe(3)
      } finally {
        vi.useRealTimers()
      }
    })

    it('o e-mail e o sino saem com o que falta no cadastro DAQUELA conta', async () => {
      // O despacho também compara a idade do pedido com o relógio real: mesma razão do teste acima.
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(AGORA + 60_000)
      try {
        const recebidas: MensagemDeEmail[] = []
        const enviar = async (m: MensagemDeEmail): Promise<ResultadoDeEnvio> => {
          recebidas.push(m)
          return { ok: true, id: 'x' }
        }
        await despacharPendentes(banco.executar, enviar)
        const paraA = recebidas.find((m) => m.para === 'a@x.com')!
        expect(paraA.assunto).toContain('Sua conta ainda só olha')
        expect(paraA.texto).toContain('- Chave Pix para receber saques')
        expect(paraA.html).toContain('Liberar minha conta')
        const sino = await banco.executar((tx) => listarNotificacoesDoApp(tx, 'a@x.com'))
        expect(sino.map((n) => n.tipo)).toContain('cadastro_incompleto')
      } finally {
        vi.useRealTimers()
      }
    })

    it('depois que a janela passa, a conta que continua sem cadastro pode receber de novo', async () => {
      // O disparo mais novo foi em AGORA + 60 s; a janela fecha 7 dias depois.
      await banco.executar((tx) => tx.query("UPDATE aurea.emails_pendentes SET criado_em = criado_em - $1 WHERE tipo = 'cadastro_incompleto'", [30 * DIA]))
      const r = await dispararCampanhaDoCadastro(banco.executar, estado(USUARIOS), ATOR, 10, AGORA + 8 * DIA)
      expect(r).toMatchObject({ ok: true, dados: { enfileirados: 3 } })
    })

    it('desligada nos dois canais, a campanha não dispara', async () => {
      await alternarCanal(banco.executar, ATOR, 'cadastro_incompleto', 'email', false)
      await alternarCanal(banco.executar, ATOR, 'cadastro_incompleto', 'app', false)
      const r = await dispararCampanhaDoCadastro(banco.executar, estado({ 'z@x.com': conta() }), ATOR, 1, AGORA + 20 * DIA)
      expect(r).toMatchObject({ ok: false })
      expect(r.ok === false && r.erro).toContain('desligada')
    })
  })

  it('o histórico do painel traz os envios mais novos primeiro', async () => {
    await banco.executar((tx) => enfileirarEmails(tx, [{ chave: 'x:1', tipo: 'deposito', para: 'h@x.com', dados: { nome: null, valorCents: 1, metodo: null, data: AGORA } }], AGORA))
    const p = await carregarPainel(banco.executar, estado(USUARIOS))
    expect(p.historico[0].para).toBe('h@x.com')
  })
})
