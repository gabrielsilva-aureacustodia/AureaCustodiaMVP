/**
 * Servidor — os ajustes de saldo de uma conta, com a data em que o livro-razão os gravou (17/12/2026).
 *
 * POR QUE EXISTE: o extrato do cliente é montado no navegador a partir do estado, e o estado não carrega o
 * livro-razão (ele vive só no Postgres). Sem isto o ajuste da equipe — como os R$ 10,00 de 07/11 e os R$ 20,00 de
 * 12/12 do Carlos Afonso — chegava ao extrato somado numa linha só, datada do primeiro movimento, e parecia que a
 * conta tinha saldo antes de ter. Aqui só leio os lançamentos `ajuste` da PRÓPRIA conta e entrego data, valor e um
 * texto fixo: o motivo escrito pela equipe fica de fora, porque pode citar outra pessoa (regra de 10/09/2026).
 *
 * Leitura opcional: sem banco ou com o banco instável o extrato cai na linha única de antes, em vez de a tela falhar.
 */

import 'server-only'

import { ajustesDoLivro } from '@/domain/statement'
import type { AjusteDeSaldo, UserEmail } from '@/domain/types'
import { bancoConfigurado, executarNoBanco } from '@/server/db/client'
import { listarLancamentos } from '@/server/db/repositories/ledger'

export async function ajustesDeSaldoDaConta(email: UserEmail): Promise<AjusteDeSaldo[]> {
  if (!bancoConfigurado()) return []
  try {
    const lancamentos = await executarNoBanco((tx) => listarLancamentos(tx, { userEmail: email, tipo: 'ajuste' }), { somenteLeitura: true })
    return ajustesDoLivro(lancamentos, true)
  } catch (err) {
    console.error('[extrato] ajustes de saldo indisponíveis, o extrato usa a linha única:', err)
    return []
  }
}
