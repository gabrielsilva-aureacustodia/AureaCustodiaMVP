'use server'

/**
 * Server Actions de /admin/notificacoes (02/12/2026).
 *
 * Mesma regra de toda ação do painel: a permissão é conferida AQUI, por conta própria — `notificacoes.editar` para
 * editar, ligar/desligar e mandar teste; `notificacoes.enviar` para disparar a campanha, que fala com muitas contas de
 * uma vez e por isso é uma permissão à parte. Toda ação grava `admin.notificacoes.<verbo>` na trilha, dentro da mesma
 * transação da escrita (`src/server/admin/notificacoes.ts`).
 *
 * O TESTE vai SEMPRE para o e-mail de quem clicou, nunca para um endereço digitado: o botão "mandar um teste" não pode
 * virar uma forma de disparar e-mail com a marca do Real Olímpico para qualquer pessoa.
 */

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { validarRascunho } from '@/domain/notificacoes/validar'
import type { RascunhoDoModelo } from '@/domain/notificacoes/tipos'
import type { ChavePermissao, MembroAdmin } from '@/domain/admin/permissoes'
import type { ActionResult } from '@/domain/types'
import { enviarEmail } from '@/lib/email'
import { permissaoParaAcao } from '@/server/admin/acesso'
import { registrarAcaoAdmin } from '@/server/admin/auditar'
import {
  alternarCanal,
  dispararCampanhaDoCadastro,
  restaurarModelo,
  salvarModelo,
  type ResultadoDoDisparo,
} from '@/server/admin/notificacoes'
import { executorOuNulo } from '@/server/admin/portas'
import { agendarEnvioDeEmails } from '@/server/emails/agendar'
import { montarNotificacao } from '@/server/emails/modelos'
import { getState } from '@/server/state'

const FALHA = 'Falha ao salvar dados. Tente novamente.'

async function comPermissao<T>(chave: ChavePermissao, acao: (membro: MembroAdmin) => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  const acesso = await permissaoParaAcao(chave)
  if (!acesso.ok) return { ok: false, error: acesso.erro }
  try {
    return await acao(acesso.membro)
  } catch (err) {
    console.error(`[admin] falha na ação de notificações que pede ${chave}:`, err)
    return { ok: false, error: FALHA }
  }
}

function traduzir<T>(r: { ok: true; mensagem: string; dados?: T } | { ok: false; erro: string }): ActionResult<T> {
  return r.ok ? { ok: true, message: r.mensagem, data: r.dados } : { ok: false, error: r.erro }
}

export async function salvarModeloDeNotificacao(chave: string, rascunho: RascunhoDoModelo): Promise<ActionResult> {
  return comPermissao('notificacoes.editar', async (membro) => traduzir(await salvarModelo(executorOuNulo(), membro.email, chave, rascunho)))
}

export async function restaurarModeloDeNotificacao(chave: string): Promise<ActionResult> {
  return comPermissao('notificacoes.editar', async (membro) => traduzir(await restaurarModelo(executorOuNulo(), membro.email, chave)))
}

export async function alternarCanalDeNotificacao(chave: string, canal: 'email' | 'app', ligado: boolean): Promise<ActionResult<{ ligado: boolean }>> {
  return comPermissao('notificacoes.editar', async (membro) => traduzir(await alternarCanal(executorOuNulo(), membro.email, chave, canal, ligado)))
}

/** Manda o texto que está na tela (mesmo sem salvar) para o e-mail de quem pediu, com os valores de exemplo. */
export async function enviarTesteDeNotificacao(chave: string, rascunho: RascunhoDoModelo): Promise<ActionResult> {
  return comPermissao('notificacoes.editar', async (membro) => {
    const def = typeof chave === 'string' ? definicaoDe(chave) : undefined
    if (!def) return { ok: false, error: 'Esta notificação não existe.' }
    const erros = validarRascunho(def, rascunho)
    if (erros.length > 0) return { ok: false, error: erros[0] }

    const montado = montarNotificacao(def.chave, def.exemplo, { [def.chave]: { chave: def.chave, ativoEmail: null, ativoApp: null, ...rascunho, atualizadoEm: 0, atualizadoPor: membro.email } })
    const envio = await enviarEmail({ para: membro.email, assunto: `[TESTE] ${montado.assunto}`, texto: montado.texto, html: montado.html })
    if (!envio.ok) return { ok: false, error: 'O provedor de e-mail recusou o envio do teste. Tente de novo em instantes.' }

    const executar = executorOuNulo()
    if (executar) {
      await executar((tx) => registrarAcaoAdmin(tx, { ator: membro.email, area: 'notificacoes', verbo: 'testar', entidade: 'notificacao', entidadeId: def.chave })).catch((err: unknown) => {
        console.error('[admin] falha ao gravar a trilha do teste de notificação:', err)
      })
    }
    return {
      ok: true,
      message: envio.simulado
        ? 'Sem chave do provedor de e-mail neste ambiente: o teste só foi registrado no log do servidor.'
        : `Teste enviado para ${membro.email}. Confira a caixa de entrada (e o spam).`,
    }
  })
}

/** Dispara o lembrete do cadastro incompleto para as `quantidade` contas mais recentes que ainda não foram avisadas. */
export async function dispararCampanhaDeCadastro(quantidade: number): Promise<ActionResult<ResultadoDoDisparo>> {
  return comPermissao('notificacoes.enviar', async (membro) => {
    const r = traduzir(await dispararCampanhaDoCadastro(executorOuNulo(), await getState(), membro.email, quantidade))
    if (r.ok && (r.data?.enfileirados ?? 0) > 0) agendarEnvioDeEmails()
    return r
  })
}
