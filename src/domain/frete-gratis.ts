/**
 * FRETE GRÁTIS NO PRIMEIRO ENVIO, ATÉ 31/12/2026 (Gabriel, 17/12/2026).
 *
 * A REGRA, EM UMA FRASE: quem nunca enviou moeda não paga o frete dos Correios no primeiro envio que fizer até o fim do
 * ano; a Áurea paga o frete — pelo preço PURO do contrato, sem o acréscimo de R$ 4,00, que existe para dar lucro e aqui
 * seria cobrar de si mesma.
 *
 * ONDE ISSO MEXE E ONDE NÃO MEXE
 *  - Mexe só no frete (`Envio.frete.valorCents`, o que o cliente paga). O 1º mês de custódia do envio continua cobrado: o
 *    pedido foi isenção "do valor dos Correios", e a custódia é outra coisa.
 *  - O custo da Áurea fica gravado em `frete.patrocinio.custoCents` (o preço do contrato): é o número que a equipe
 *    confere com a fatura dos Correios e que o Financeiro mostra. Quem paga os Correios é a Áurea, pela fatura do
 *    contrato — a pré-postagem nasce no contrato e é cobrada de lá, não do cliente.
 *  - Regra pura: sem I/O, sem relógio próprio. Quem chama passa `agora`. Serve à tela (para anunciar) e ao servidor
 *    (para valer), e é o servidor que decide: a tela nunca manda "sou elegível".
 *
 * QUEM TEM DIREITO ("APENAS usuários que nunca enviaram moeda")
 *  1. o relógio ainda está dentro de 31/12/2026 (fuso de Brasília);
 *  2. o envio é postal e ainda está em "Protocolo gerado", sem postagem e sem ter sido encerrado;
 *  3. o cliente NÃO tem outro envio "de verdade": postado, adiante de "Protocolo gerado", com frete pago ou com etiqueta
 *     emitida. Envio que expirou sem postar (frete devolvido, etiqueta cancelada) não conta: a moeda nunca saiu de casa;
 *  4. o benefício não está em uso: outro envio do mesmo cliente com frete patrocinado já pago, ou cotado com cobrança
 *     aberta no gateway, ocupa o direito — um benefício por vez, para dois protocolos abertos ao mesmo tempo não
 *     ganharem duas etiquetas grátis.
 *
 * Cadastro feito pela equipe sem envio (`cadastro_sem_envio`) não é envio do cliente: não tira o direito de ninguém.
 */

import { prePostagemAtiva } from '@/domain/envios'
import type { AppState, Cents, Envio, FreteEnvio, Timestamp, UserEmail } from '@/domain/types'

/** Último instante da promoção: 31/12/2026 às 23:59:59,999, horário de Brasília (UTC-3). */
export const FRETE_GRATIS_ATE: Timestamp = Date.UTC(2027, 0, 1, 2, 59, 59, 999)

/** Etiqueta da regra, gravada no frete patrocinado: se a campanha mudar, os fretes antigos continuam explicáveis. */
export const REGRA_FRETE_GRATIS = 'primeiro_envio_ate_2026_12_31'

export const AVISO_FRETE_GRATIS = 'Frete grátis no seu primeiro envio, até 31/12. Quem paga os Correios é o Real Olímpico.'

export interface DireitoAoFreteGratis {
  elegivel: boolean
  /** Por que não — para o log e para o teste; a tela só diz "grátis" ou mostra o preço. */
  motivo: 'ok' | 'fora_do_prazo' | 'envio_nao_elegivel' | 'ja_enviou' | 'beneficio_em_uso'
}

/** O envio é do cliente (não é cadastro da equipe) e continua aberto, esperando o frete. */
function envioAbertoParaFrete(envio: Envio): boolean {
  if (envio.origem === 'cadastro_sem_envio') return false
  if (envio.desconsideradoEm || envio.canceladoEm) return false
  if (envio.dataPostagem !== null || envio.etapaAtual !== 'Protocolo gerado') return false
  if (prePostagemAtiva(envio)) return false
  return envio.frete?.status !== 'pago'
}

/** Este OUTRO envio do cliente conta como "já enviou moeda"? */
function envioContaComoJaEnviado(envio: Envio): boolean {
  if (envio.origem === 'cadastro_sem_envio') return false
  // Postado, ou já adiante de "Protocolo gerado" (recebido, em análise, concluído…): a moeda saiu de casa.
  if (envio.dataPostagem !== null || envio.etapaAtual !== 'Protocolo gerado') return true
  // Ainda em "Protocolo gerado": só conta se há compromisso real — frete pago (não devolvido) ou etiqueta viva.
  if (envio.desconsideradoEm || envio.canceladoEm) return false
  return envio.frete?.status === 'pago' || prePostagemAtiva(envio) !== null
}

/** Outro envio do cliente já está usando o benefício? (frete patrocinado pago, ou cobrança aberta no gateway) */
function envioUsaOBeneficio(envio: Envio): boolean {
  const f = envio.frete
  if (!f?.patrocinio || envio.desconsideradoEm || envio.canceladoEm) return false
  if (f.status === 'pago') return true
  return f.status === 'cotado' && Boolean(f.paymentIntentRef)
}

/**
 * O cliente tem direito ao frete grátis neste envio? Devolve o motivo para o "não", para o teste e o log.
 * `protocolo` é o envio que está sendo cotado ou pago.
 */
export function direitoAoFreteGratis(
  state: Pick<AppState, 'envios'>,
  email: UserEmail,
  protocolo: string,
  agora: Timestamp,
): DireitoAoFreteGratis {
  if (agora > FRETE_GRATIS_ATE) return { elegivel: false, motivo: 'fora_do_prazo' }

  const envio = state.envios.find((e) => e.protocolo === protocolo && e.userEmail === email)
  if (!envio || !envioAbertoParaFrete(envio)) return { elegivel: false, motivo: 'envio_nao_elegivel' }

  const outros = state.envios.filter((e) => e.userEmail === email && e.protocolo !== protocolo)
  if (outros.some(envioContaComoJaEnviado)) return { elegivel: false, motivo: 'ja_enviou' }
  if (outros.some(envioUsaOBeneficio)) return { elegivel: false, motivo: 'beneficio_em_uso' }
  return { elegivel: true, motivo: 'ok' }
}

/**
 * A tela pode ANUNCIAR o frete grátis a este cliente? Mesmas regras de `direitoAoFreteGratis`, menos o protocolo (ele ainda
 * não existe no passo 1). É só um aviso: quem concede é o servidor, ao cotar o frete.
 */
export function podeAnunciarFreteGratis(state: Pick<AppState, 'envios'>, email: UserEmail, agora: Timestamp): boolean {
  if (agora > FRETE_GRATIS_ATE) return false
  const meus = state.envios.filter((e) => e.userEmail === email)
  return !meus.some(envioContaComoJaEnviado) && !meus.some(envioUsaOBeneficio)
}

/**
 * O frete que o cliente de fato paga. Sem direito, devolve o frete como veio da cotação. Com direito, o preço cobrado
 * vai a zero e o preço do contrato — sem o acréscimo — vira o custo da Áurea, gravado em `patrocinio`.
 *
 * O custo é o `valorContratoCents` (o contrato à parte). Frete cotado antes da frente K não o tem; ali o contrato era o
 * próprio `valorCents` (ver `dividirFreteCobrado`), e é esse o custo. Nunca soma o acréscimo.
 */
export function freteComPatrocinio(frete: FreteEnvio, direito: DireitoAoFreteGratis, agora: Timestamp): FreteEnvio {
  if (!direito.elegivel) return frete
  const custo: Cents = frete.valorContratoCents ?? Math.max(0, frete.valorCents - (frete.acrescimoCents ?? 0))
  return {
    ...frete,
    valorCents: 0,
    valorContratoCents: custo,
    acrescimoCents: 0,
    patrocinio: { custoCents: custo, concedidoEm: agora, regra: REGRA_FRETE_GRATIS },
  }
}

/** O que o Real Olímpico pagou aos Correios em fretes patrocinados que valeram (pagos, não devolvidos). */
export function resumoDoFretePatrocinado(envios: readonly Envio[]): { envios: number; custoCents: Cents } {
  const validos = envios.filter((e) => e.frete?.patrocinio && e.frete.status === 'pago')
  return { envios: validos.length, custoCents: validos.reduce((s, e) => s + (e.frete?.patrocinio?.custoCents ?? 0), 0) }
}
