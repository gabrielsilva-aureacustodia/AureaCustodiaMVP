/* ============================================================================
 * ATENÇÃO — MÓDULO EXCLUSIVO DE SERVIDOR.
 *
 * Avalia a isenção de contas da equipe para bloqueios de custódia.
 * Não importe de Client Component.
 * ==========================================================================*/

import 'server-only'

import type { UserEmail } from '@/domain/types'
import { ehIsentoDeCustodia } from '@/domain/isencao'
import { getState } from '@/server/state'
import { vendedoresComPendencia } from '@/domain/bloqueio-por-debito'

/**
 * Avalia se uma conta pode ser bloqueada por pendência de custódia.
 *
 * ATÉ 17/12/2026 toda conta da equipe (membros do painel, `AUREA_ADMIN_EMAILS` e contas do seed) era isenta do bloqueio —
 * uma terceira isenção, além das duas que valem. O Gabriel decidiu em 17/12/2026 que só a conta da Áurea e a do CEO
 * (Rogério) têm isenção de custódia, para ninguém ficar com regra especial: cliente, sócio ou equipe, quem tem moeda e
 * não paga a custódia fica travado como qualquer outro. Quem responde "esta conta é isenta?" é `ehIsentoDeCustodia`
 * (`src/domain/isencao.ts`), a mesma pergunta que o domínio faz ao cobrar e ao travar a moeda.
 *
 * Continua `async` só para os chamadores não mudarem; não há mais consulta nenhuma.
 */
export async function contaBloqueavel(email: UserEmail): Promise<boolean> {
  if (!email) return false
  return !ehIsentoDeCustodia(email)
}

/**
 * Das contas recebidas, retorna o subconjunto das que PODEM ser bloqueadas
 * (onde `carregarMembro` respondeu null).
 */
export async function contasBloqueaveis(emails: Iterable<UserEmail>): Promise<Set<UserEmail>> {
  const bloqueaveis = new Set<UserEmail>()
  for (const email of emails) {
    if (await contaBloqueavel(email)) {
      bloqueaveis.add(email)
    }
  }
  return bloqueaveis
}

/**
 * Lê o estado da aplicação, identifica os vendedores com ofertas no livro que possuem
 * pendência de custódia e devolve aqueles que são bloqueáveis (não isentos).
 * Qualquer falha na leitura ou consulta devolve um Set vazio (liberado).
 */
export async function vendedoresBloqueaveis(): Promise<Set<UserEmail>> {
  try {
    const state = await getState()
    const candidatos = vendedoresComPendencia(state, Date.now())
    return await contasBloqueaveis(candidatos)
  } catch (err) {
    console.error('[custodia] falha ao listar vendedores bloqueáveis; liberando:', err)
    return new Set<UserEmail>()
  }
}
