'use server'

/**
 * Server Actions do sino de notificações do cliente (02/12/2026).
 *
 * O cliente só lê e marca como lidas as notificações DA PRÓPRIA CONTA: o e-mail vem sempre da sessão, nunca do
 * parâmetro — passar o `id` de outra conta não muda nada (o `UPDATE` filtra por e-mail e id juntos).
 *
 * Tolerante a banco sem a migration 060: sem a tabela, o sino aparece vazio em vez de quebrar a barra de cima de toda
 * página do app.
 */

import type { NotificacaoDoApp } from '@/server/emails/notificacoes-repo'
import { contarNaoLidas, listarNotificacoesDoApp, marcarComoLidas } from '@/server/emails/notificacoes-repo'
import { bancoConfigurado, executarNoBanco } from '@/server/db/client'
import { getSessionEmail } from '@/server/session'

export interface CaixaDeEntrada {
  naoLidas: number
  itens: NotificacaoDoApp[]
}

const VAZIA: CaixaDeEntrada = { naoLidas: 0, itens: [] }

export async function carregarCaixaDeEntrada(): Promise<CaixaDeEntrada> {
  try {
    const email = await getSessionEmail()
    if (!email || !bancoConfigurado()) return VAZIA
    return await executarNoBanco(async (tx) => ({
      naoLidas: await contarNaoLidas(tx, email),
      itens: await listarNotificacoesDoApp(tx, email, 30),
    }))
  } catch {
    return VAZIA
  }
}

/** Marca uma notificação (`id`) ou todas (sem `id`) como lidas. Devolve a caixa já atualizada. */
export async function marcarNotificacoesComoLidas(id?: number): Promise<CaixaDeEntrada> {
  try {
    const email = await getSessionEmail()
    if (!email || !bancoConfigurado()) return VAZIA
    const alvo = typeof id === 'number' && Number.isInteger(id) ? id : undefined
    await executarNoBanco((tx) => marcarComoLidas(tx, email, Date.now(), alvo))
    return await carregarCaixaDeEntrada()
  } catch {
    return VAZIA
  }
}
