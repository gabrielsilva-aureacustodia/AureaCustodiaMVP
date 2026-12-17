/**
 * Textos e valores da custódia como funções puras de domínio.
 *
 * Evita dois erros históricos mapeados na pendência A-4:
 * 1. `descricaoDaFaturaDeCustodia`: evita que contratações de plano ou renovações
 *    apareçam rotuladas como "Custódia mensal" no extrato enquanto cobram o valor
 *    cheio do período (ex: R$ 72,00 por 3 moedas).
 * 2. `custodiaDoEnvio`: evita que o passo 5 do fluxo de envios calcule a
 *    taxa com base no campo do formulário do passo 1 (que volta a '1' ao recarregar
 *    a página), congelando a quantidade real pelo protocolo do envio e
 *    respeitando o prazo do plano contratado (12 meses).
 */

import type { Cents, Envio, FaturaCustodia, PlanoCustodia } from '@/domain/types'
import { custodiaMensalPorMoeda, type TabelaDeTaxas } from '@/domain/fees'
import { quantidadeComUnidade } from './plural'

/**
 * A situação da fatura no jeito que o cliente lê. Fatura em aberto não move saldo, e a linha do extrato dela tem
 * efeito R$ 0,00; escrever só "pendente" fazia a linha parecer uma cobrança que não cobrou (o relato do Rogério de
 * 12/12/2026, sobre a fatura de dezembro). Agora a própria descrição diz que nada saiu do saldo.
 */
function situacaoDaFatura(status: FaturaCustodia['status']): string {
  switch (status) {
    case 'pendente':
      return 'em aberto, aguardando pagamento (nada saiu do saldo)'
    case 'atrasada':
      return 'vencida, aguardando pagamento (nada saiu do saldo)'
    default:
      return status
  }
}

/**
 * Monta a descrição amigável de uma fatura de custódia para o extrato.
 */
export function descricaoDaFaturaDeCustodia(
  fatura: FaturaCustodia,
  _plano: PlanoCustodia | undefined,
): string {
  const { competencia, quantidadeMoedas, origem } = fatura
  const status = situacaoDaFatura(fatura.status)

  if (origem === 'contratacao') {
    return `Custódia do 1º mês, paga no envio · ${quantidadeComUnidade(quantidadeMoedas, 'moeda', 'moedas')} — ${status}`
  }

  if (origem === 'renovacao_anual') {
    // Só em faturas antigas: a renovação do plano saiu do código em 03/11/2026.
    return `Renovação do plano de custódia (regra antiga) ${competencia} · ${quantidadeComUnidade(quantidadeMoedas, 'moeda', 'moedas')} — ${status}`
  }

  // Origem ausente ou 'ciclo_mensal' mantém o formato exato histórico do extrato
  return `Custódia mensal ${competencia} · ${quantidadeComUnidade(quantidadeMoedas, 'moeda', 'moedas')} — ${status}`
}

/**
 * Calcula a taxa e o rótulo da custódia a exibir no resumo do envio.
 */
export function custodiaDoEnvio(
  envio: Envio,
  plano: PlanoCustodia | undefined,
  taxas: TabelaDeTaxas,
): { rotulo: string; valorCents: Cents; periodo: 'mês' } {
  const quantidade = envio.quantidade

  return {
    rotulo: 'Plano mensal destas moedas',
    valorCents: plano ? plano.valorTotalCents : custodiaMensalPorMoeda(quantidade, taxas),
    periodo: 'mês',
  }
}
