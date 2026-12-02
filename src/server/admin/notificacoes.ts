/**
 * O painel de notificações — a lógica de /admin/notificacoes (02/12/2026).
 *
 * Nada aqui é 'use server': são funções que recebem o executor do banco e o estado POR PARÂMETRO, como o resto de
 * `src/server/admin/`, e por isso rodam na suíte contra o Postgres embutido. Quem as expõe ao navegador é
 * `src/server/actions/admin/notificacoes.ts`, que confere a permissão de cada uma antes de chegar aqui.
 *
 * O QUE O PAINEL FAZ
 *  - lê o catálogo, o que a equipe editou, o histórico e o quadro de envios;
 *  - grava o texto de um modelo (só a diferença do padrão) e liga/desliga cada canal, tudo na trilha `admin.notificacoes.*`;
 *  - dispara a campanha do cadastro incompleto, com o público decidido AQUI no servidor (a tela só pede "N contas"):
 *    o cliente nunca manda uma lista de e-mails.
 *
 * TRÊS SALVAGUARDAS DA CAMPANHA — a equipe pediu para NÃO insistir com quem já foi avisado:
 *  1. quem recebeu o lembrete nos últimos `JANELA_DA_CAMPANHA_DIAS` dias fica de fora;
 *  2. a chave do evento carrega o dia (`cadastro-incompleto:<e-mail>:<AAAA-MM-DD>`): apertar o botão duas vezes no mesmo
 *     dia não manda duas vezes;
 *  3. o disparo é em LOTE (`quantidade`), porque o plano gratuito do provedor tem teto diário de envios.
 */

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { montarPublicoDoCadastro, type PublicoDaCampanha } from '@/domain/notificacoes/campanha'
import { canalAtivo } from '@/domain/notificacoes/renderizar'
import type { CanalDaNotificacao, ModelosGravados, RascunhoDoModelo } from '@/domain/notificacoes/tipos'
import { diferencaDoPadrao, validarRascunho } from '@/domain/notificacoes/validar'
import type { AppState } from '@/domain/types'
import { enfileirarEmails } from '@/server/emails/fila'
import {
  contarPorTipoESituacao,
  gravarInterruptor,
  gravarTextoDoModelo,
  jaAvisadosDesde,
  lerModelosGravados,
  listarHistoricoDeEnvios,
  restaurarTextoPadrao,
  type LinhaDoHistorico,
} from '@/server/emails/notificacoes-repo'
import type { EventoDeEmail } from '@/server/emails/tipos'
import type { Executor } from '@/server/db/sql'

import { registrarAcaoAdmin } from './auditar'
import type { ResultadoAdmin } from './contabil'

/** Quantos dias o lembrete do cadastro espera antes de poder ir de novo à mesma conta. */
export const JANELA_DA_CAMPANHA_DIAS = 7
const DIA_MS = 86_400_000

/** Teto de um disparo: o plano gratuito do provedor de e-mail limita os envios por dia. */
export const TETO_DO_DISPARO = 90

/* ---------- leitura ---------- */

export interface ResumoDeEnvios {
  /** Por tipo: quantos e-mails de cada situação já passaram pela fila. */
  porTipo: Record<string, Record<string, number>>
}

export interface PainelDeNotificacoes {
  /** `false` num ambiente sem banco: o catálogo aparece, mas ninguém edita nem dispara. */
  comBanco: boolean
  modelos: ModelosGravados
  resumo: ResumoDeEnvios
  historico: LinhaDoHistorico[]
  campanha: Pick<PublicoDaCampanha, 'contasSemCadastro' | 'jaAvisadas' | 'semEmailValido' | 'porPendencia'> & { aAvisar: number }
}

export async function carregarPainel(executar: Executor | null, estado: AppState): Promise<PainelDeNotificacoes> {
  const publico = montarPublicoDoCadastro(estado.users, new Set())
  const vazio: PainelDeNotificacoes = {
    comBanco: executar !== null,
    modelos: {},
    resumo: { porTipo: {} },
    historico: [],
    campanha: {
      contasSemCadastro: publico.contasSemCadastro,
      jaAvisadas: 0,
      semEmailValido: publico.semEmailValido,
      porPendencia: publico.porPendencia,
      aAvisar: publico.alvos.length,
    },
  }
  if (!executar) return vazio

  try {
    const { modelos, quadro, historico, avisados } = await executar(async (tx) => ({
      modelos: await lerModelosGravados(tx),
      quadro: await contarPorTipoESituacao(tx),
      historico: await listarHistoricoDeEnvios(tx, { limite: 40 }),
      avisados: await jaAvisadosDesde(tx, 'cadastro_incompleto', Date.now() - JANELA_DA_CAMPANHA_DIAS * DIA_MS),
    }))
    const porTipo: Record<string, Record<string, number>> = {}
    for (const l of quadro) (porTipo[l.tipo] ??= {})[l.status] = l.quantidade
    const pub = montarPublicoDoCadastro(estado.users, avisados)
    return {
      comBanco: true,
      modelos,
      resumo: { porTipo },
      historico,
      campanha: { contasSemCadastro: pub.contasSemCadastro, jaAvisadas: pub.jaAvisadas, semEmailValido: pub.semEmailValido, porPendencia: pub.porPendencia, aAvisar: pub.alvos.length },
    }
  } catch (err) {
    // Migration 060 ainda não aplicada: o catálogo aparece com os textos padrão, e a edição avisa por quê.
    console.error('[admin] notificações: não consegui ler o banco (migration 060 aplicada?):', err)
    return { ...vazio, comBanco: false }
  }
}

/* ---------- edição ---------- */

const SEM_BANCO = 'Sem banco de dados configurado, não há onde gravar a edição.'

export async function salvarModelo(
  executar: Executor | null,
  ator: string,
  chave: unknown,
  rascunho: RascunhoDoModelo,
): Promise<ResultadoAdmin> {
  if (!executar) return { ok: false, erro: SEM_BANCO }
  const def = typeof chave === 'string' ? definicaoDe(chave) : undefined
  if (!def) return { ok: false, erro: 'Esta notificação não existe.' }
  const erros = validarRascunho(def, rascunho)
  if (erros.length > 0) return { ok: false, erro: erros[0] }

  const diferenca = diferencaDoPadrao(def, rascunho)
  const mudou = Object.entries(diferenca).filter(([, v]) => v !== null).map(([k]) => k)
  await executar(async (tx) => {
    const agora = Date.now()
    await gravarTextoDoModelo(tx, { chave: def.chave, ...diferenca }, ator, agora)
    await registrarAcaoAdmin(tx, { ator, area: 'notificacoes', verbo: 'editar', entidade: 'notificacao', entidadeId: def.chave, detalhes: { camposEditados: mudou }, agora })
  })
  return { ok: true, mensagem: mudou.length === 0 ? 'Texto igual ao padrão.' : 'Texto salvo. Vale para as próximas mensagens.' }
}

export async function restaurarModelo(executar: Executor | null, ator: string, chave: unknown): Promise<ResultadoAdmin> {
  if (!executar) return { ok: false, erro: SEM_BANCO }
  const def = typeof chave === 'string' ? definicaoDe(chave) : undefined
  if (!def) return { ok: false, erro: 'Esta notificação não existe.' }
  await executar(async (tx) => {
    const agora = Date.now()
    await restaurarTextoPadrao(tx, def.chave, ator, agora)
    await registrarAcaoAdmin(tx, { ator, area: 'notificacoes', verbo: 'restaurar', entidade: 'notificacao', entidadeId: def.chave, agora })
  })
  return { ok: true, mensagem: 'Texto padrão restaurado.' }
}

export async function alternarCanal(
  executar: Executor | null,
  ator: string,
  chave: unknown,
  canal: unknown,
  ligado: unknown,
): Promise<ResultadoAdmin<{ ligado: boolean }>> {
  if (!executar) return { ok: false, erro: SEM_BANCO }
  const def = typeof chave === 'string' ? definicaoDe(chave) : undefined
  if (!def) return { ok: false, erro: 'Esta notificação não existe.' }
  if (canal !== 'email' && canal !== 'app') return { ok: false, erro: 'Canal desconhecido.' }
  if (!def.canais.includes(canal)) return { ok: false, erro: `Esta notificação não existe no canal ${canal === 'email' ? 'e-mail' : 'sino do app'}.` }
  if (def.travada) return { ok: false, erro: def.motivoDaTrava ?? 'Esta notificação não pode ser desligada.' }
  const novo = ligado === true
  await executar(async (tx) => {
    const agora = Date.now()
    await gravarInterruptor(tx, def.chave, canal as CanalDaNotificacao, novo, ator, agora)
    await registrarAcaoAdmin(tx, {
      ator, area: 'notificacoes', verbo: novo ? 'ligar' : 'desligar', entidade: 'notificacao', entidadeId: def.chave, detalhes: { canal }, agora,
    })
  })
  return { ok: true, mensagem: novo ? 'Ligada.' : 'Desligada. Os avisos que já estavam na fila deixam de sair.', dados: { ligado: novo } }
}

/* ---------- campanha do cadastro incompleto ---------- */

/** O dia de Brasília (AAAA-MM-DD) de um instante: a chave de "uma vez por dia por conta". */
export function diaDeBrasilia(ts: number): string {
  return new Date(ts - 3 * 3_600_000).toISOString().slice(0, 10)
}

export interface ResultadoDoDisparo {
  /** Quantos e-mails entraram na fila agora. */
  enfileirados: number
  /** Quantas contas continuam sem receber (ficam para o próximo disparo). */
  restantes: number
}

export async function dispararCampanhaDoCadastro(
  executar: Executor | null,
  estado: AppState,
  ator: string,
  quantidade: unknown,
  agora: number = Date.now(),
): Promise<ResultadoAdmin<ResultadoDoDisparo>> {
  if (!executar) return { ok: false, erro: SEM_BANCO }
  const def = definicaoDe('cadastro_incompleto')
  if (!def) return { ok: false, erro: 'Esta notificação não existe.' }
  const n = typeof quantidade === 'number' ? Math.floor(quantidade) : Number.NaN
  if (!Number.isFinite(n) || n < 1) return { ok: false, erro: 'Escolha para quantas contas enviar.' }
  if (n > TETO_DO_DISPARO) return { ok: false, erro: `Um disparo vai para no máximo ${TETO_DO_DISPARO} contas (limite diário do plano de e-mail).` }

  const resultado = await executar(async (tx): Promise<ResultadoAdmin<ResultadoDoDisparo>> => {
    const modelos = await lerModelosGravados(tx)
    if (!canalAtivo(def, modelos[def.chave], 'email') && !canalAtivo(def, modelos[def.chave], 'app')) {
      return { ok: false, erro: 'Esta notificação está desligada nos dois canais. Ligue antes de disparar.' }
    }
    const avisados = await jaAvisadosDesde(tx, 'cadastro_incompleto', agora - JANELA_DA_CAMPANHA_DIAS * DIA_MS)
    const publico = montarPublicoDoCadastro(estado.users, avisados)
    if (publico.alvos.length === 0) return { ok: false, erro: 'Não há ninguém para avisar: todas as contas sem cadastro já receberam o lembrete há pouco.' }

    const escolhidos = publico.alvos.slice(0, n)
    const dia = diaDeBrasilia(agora)
    const eventos: EventoDeEmail[] = escolhidos.map((a) => ({
      chave: `cadastro-incompleto:${a.email}:${dia}`,
      tipo: 'cadastro_incompleto' as const,
      para: a.email,
      dados: { nome: a.nome || null, pendencias: a.pendencias },
    }))
    const entraram = await enfileirarEmails(tx, eventos, agora)
    await registrarAcaoAdmin(tx, {
      ator, area: 'notificacoes', verbo: 'disparar', entidade: 'notificacao', entidadeId: def.chave,
      usuariosAfetados: escolhidos.map((a) => a.email),
      detalhes: { pedidas: n, enfileirados: entraram, publicoTotal: publico.alvos.length },
      agora,
    })
    return { ok: true, mensagem: `${entraram} e-mail(s) na fila de envio.`, dados: { enfileirados: entraram, restantes: publico.alvos.length - entraram } }
  })
  return resultado
}
