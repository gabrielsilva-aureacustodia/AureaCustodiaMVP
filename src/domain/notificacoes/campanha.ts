/**
 * Quem recebe o lembrete de "cadastro incompleto" (02/12/2026) — a regra de público da campanha, pura e testável.
 *
 * O PÚBLICO. Toda conta cujo cadastro ainda não libera depósito, compra, venda nem saque (`temCadastroCompleto` é a
 * mesma pergunta, via `pendenciasDoCadastro`). Duas exclusões, e só duas:
 *  - e-mail que não parece e-mail (conta de teste sem endereço de verdade) — o provedor recusaria e queimaria tentativas;
 *  - quem JÁ recebeu o lembrete há pouco (`jaAvisados`, decidido por quem chama com a janela de dias): mandar de
 *    novo a quem acabou de receber é insistir, e foi a insistência que a equipe pediu para NÃO fazer.
 *
 * A ORDEM. Quem entrou no site mais recentemente vem primeiro: é quem ainda está por perto, e o e-mail chega a quem
 * tem mais chance de abrir — importante porque o envio sai em lotes (o plano gratuito do provedor limita por dia).
 */

import { normalizarEmail } from '@/domain/email'
import { pendenciasDoCadastro } from '@/domain/cadastro'
import type { User } from '@/domain/types'

export interface AlvoDaCampanha {
  email: string
  /** Primeiro nome; vazio quando a conta não tem nome utilizável. */
  nome: string
  pendencias: string[]
  ultimoAcesso: number
}

export interface PublicoDaCampanha {
  /** Contas com o cadastro incompleto, antes de qualquer exclusão. */
  contasSemCadastro: number
  /** Dessas, as que já receberam o lembrete há pouco e ficam de fora. */
  jaAvisadas: number
  /** Dessas, as que não têm e-mail utilizável e ficam de fora. */
  semEmailValido: number
  /** Quem recebe se a equipe disparar agora, na ordem do envio. */
  alvos: AlvoDaCampanha[]
  /** Quantas contas do público faltam cada item — "o que mais trava", para a equipe ver de relance. */
  porPendencia: Array<{ rotulo: string; quantidade: number }>
}

const EMAIL_PLAUSIVEL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

export function primeiroNomeDe(nome: string | undefined): string {
  const t = (nome ?? '').trim().split(/\s+/)[0] ?? ''
  // O cadastro por e-mail sem nome grava o pedaço antes do "@" como nome ("joao123"): não é um nome para saudar.
  return /\d/.test(t) || t.length < 2 ? '' : t
}

export function montarPublicoDoCadastro(users: Readonly<Record<string, User>>, jaAvisados: ReadonlySet<string>): PublicoDaCampanha {
  const alvos: AlvoDaCampanha[] = []
  const porPendencia = new Map<string, number>()
  let contasSemCadastro = 0
  let jaAvisadas = 0
  let semEmailValido = 0

  for (const [chave, u] of Object.entries(users)) {
    const pendencias = pendenciasDoCadastro(u)
    if (pendencias.length === 0) continue
    contasSemCadastro += 1
    const email = normalizarEmail(chave)
    if (!EMAIL_PLAUSIVEL.test(email)) {
      semEmailValido += 1
      continue
    }
    if (jaAvisados.has(email)) {
      jaAvisadas += 1
      continue
    }
    for (const p of pendencias) porPendencia.set(p, (porPendencia.get(p) ?? 0) + 1)
    alvos.push({ email, nome: primeiroNomeDe(u.name), pendencias, ultimoAcesso: u.lastAccess ?? 0 })
  }

  alvos.sort((a, b) => b.ultimoAcesso - a.ultimoAcesso || a.email.localeCompare(b.email))
  return {
    contasSemCadastro,
    jaAvisadas,
    semEmailValido,
    alvos,
    porPendencia: [...porPendencia.entries()].map(([rotulo, quantidade]) => ({ rotulo, quantidade })).sort((a, b) => b.quantidade - a.quantidade),
  }
}
