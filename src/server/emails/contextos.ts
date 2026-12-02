/**
 * Dos fatos de um evento aos `{{campos}}` do modelo (02/12/2026).
 *
 * `eventos.ts` guarda na fila só FATOS: centavos, quantidades, códigos, instantes. O texto que o cliente lê vive no
 * catálogo (`src/domain/notificacoes/definicoes.ts`), com `{{campos}}` — e esta função é a ponte: transforma cada fato
 * no texto que entra no campo ("R$ 400,00", "2 moedas", "02/12/2026 às 14:32"). Uma função por tipo, e o TypeScript
 * obriga a cobrir todos os tipos da central.
 *
 * Os campos opcionais (`nota_custodia`, `linha_rastreio`…) saem como texto vazio quando não se aplicam: o markdown do
 * modelo põe cada um sozinho numa linha, e a linha vazia some do e-mail sem deixar buraco.
 *
 * Datas no fuso de Brasília: o servidor roda em UTC, e uma venda das 22h de terça não pode sair datada de quarta.
 * Pura e sem `server-only`: a suíte confere cada campo sem banco.
 */

import { brl } from '@/domain/money'
import type { ContextoDeCampos } from '@/domain/notificacoes/texto'

import type { DadosPorTipo, TipoDeEmail } from './tipos'

export function dataHora(ts: number): string {
  const d = new Date(ts)
  const opcoes = { timeZone: 'America/Sao_Paulo' } as const
  const data = d.toLocaleDateString('pt-BR', opcoes)
  const hora = d.toLocaleTimeString('pt-BR', { ...opcoes, hour: '2-digit', minute: '2-digit' })
  return `${data} às ${hora}`
}

function competenciaBR(c: string): string {
  const [ano, mes] = c.split('-')
  return mes && ano ? `${mes}/${ano}` : c
}

export function moedas(n: number): string {
  return n === 1 ? '1 moeda' : `${n} moedas`
}

const FORMA: Record<'saldo' | 'pix' | 'cartao', string> = {
  saldo: 'saldo da conta',
  pix: 'Pix',
  cartao: 'cartão',
}

const linhaRastreio = (codigo: string | null): string => (codigo ? `Código de rastreio: ${codigo}` : '')

function deCompra(d: DadosPorTipo['compra']): ContextoDeCampos {
  return {
    nome: d.nome ?? '',
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
    valor_moedas: brl(d.valorMoedasCents),
    comissao: brl(d.comissaoCents),
    nota_custodia: d.custodiaCents > 0 ? `O primeiro mês de custódia (${brl(d.custodiaCents)}) já está incluso nesse total.` : '',
    total: brl(d.totalCents),
    data: dataHora(d.data),
  }
}

function deVenda(d: DadosPorTipo['venda']): ContextoDeCampos {
  return {
    nome: d.nome ?? '',
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
    valor: brl(d.valorCents),
    comissao: brl(d.comissaoCents),
    liquido: brl(d.liquidoCents),
    data: dataHora(d.data),
  }
}

const CONTEXTOS: { [K in TipoDeEmail]: (d: DadosPorTipo[K]) => ContextoDeCampos } = {
  compra: deCompra,
  compra_automatica: deCompra,
  venda: deVenda,
  venda_automatica: deVenda,

  deposito: (d) => ({
    nome: d.nome ?? '',
    valor: brl(d.valorCents),
    metodo_texto: d.metodo === 'pix' ? ' por Pix' : d.metodo === 'cartao' ? ' no cartão' : '',
    data: dataHora(d.data),
  }),

  envio_postado: (d) => ({
    nome: d.nome ?? '',
    protocolo: d.protocolo,
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
    linha_rastreio: linhaRastreio(d.codigoRastreio),
  }),

  envio_recebido: (d) => ({
    nome: d.nome ?? '',
    protocolo: d.protocolo,
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
  }),

  moeda_aceita: (d) => ({
    nome: d.nome ?? '',
    protocolo: d.protocoloEnvio,
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
    linha_codigos: d.codigos.length > 0 ? `Código${d.codigos.length === 1 ? '' : 's'}: ${d.codigos.join(', ')}` : '',
    nota_primeiro_mes: d.primeiroMesPago ? 'O primeiro mês de custódia já está pago.' : '',
  }),

  moeda_recusada: (d) => ({
    nome: d.nome ?? '',
    protocolo: d.protocoloEnvio,
    moedas: moedas(d.quantidade),
    moeda: d.tipoMoeda,
    motivo: d.motivos.join('; '),
  }),

  fatura_paga: (d) => ({
    nome: d.nome ?? '',
    valor: brl(d.valorCents),
    moedas: moedas(d.quantidadeMoedas),
    competencia: competenciaBR(d.competencia),
    forma: d.forma ? FORMA[d.forma] : '',
    data: dataHora(d.data),
  }),

  retirada_postada: (d) => ({
    nome: d.nome ?? '',
    retirada_id: d.retiradaId,
    moeda_id: d.coinId,
    linha_rastreio: linhaRastreio(d.codigoRastreio),
  }),

  seguranca_senha: (d) => ({ nome: d.nome ?? '', quando: dataHora(d.quando) }),
  seguranca_email: (d) => ({ nome: d.nome ?? '', quando: dataHora(d.quando) }),
  seguranca_pix: (d) => ({ nome: d.nome ?? '', quando: dataHora(d.quando), chave_mascarada: d.chaveMascarada }),

  boas_vindas: (d) => ({ nome: d.nome ?? '' }),

  cadastro_incompleto: (d) => ({
    nome: d.nome ?? '',
    faltam: d.pendencias.map((p) => `- ${p}`).join('\n'),
  }),
}

/** Os campos de um evento. `dados` chega do banco como JSON solto: o tipo diz qual função vale. */
export function contextoDe<K extends TipoDeEmail>(tipo: K, dados: DadosPorTipo[K]): ContextoDeCampos {
  const fazer = CONTEXTOS[tipo] as ((d: DadosPorTipo[K]) => ContextoDeCampos) | undefined
  if (!fazer) throw new Error(`tipo de e-mail desconhecido: ${String(tipo)}`)
  return fazer(dados)
}
