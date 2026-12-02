/**
 * Monta o e-mail de um evento: texto vigente do modelo + campos do evento + a moldura travada da marca.
 *
 * ATÉ 02/12/2026 os textos moravam aqui, uma função por tipo, em texto puro. Agora moram no catálogo
 * (`src/domain/notificacoes/definicoes.ts`) e a equipe os edita em /admin/notificacoes; este arquivo só junta as
 * peças: `definicaoDe` (o padrão), `textoVigente` (o que a equipe gravou sobrepõe o padrão), `contextoDe` (os fatos do
 * evento viram `{{campos}}`) e `renderizar` (markdown, HTML, moldura). A assinatura `montarEmail(tipo, dados)` não
 * mudou — o despacho e os testes seguem chamando do mesmo jeito; o segundo parâmetro, opcional, são os modelos
 * gravados (o despacho os lê do banco uma vez por lote).
 *
 * REGRAS DE ESCRITA, que agora valem no catálogo e são conferidas lá (definicoes.test.ts): português, curto,
 * marca "Real Olímpico" no masculino, nenhuma palavra que o jurídico proibiu, nada sensível (a chave Pix e o e-mail
 * já chegam mascarados), dinheiro por `brl()` e datas no fuso de Brasília.
 */

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { renderizar, textoVigente } from '@/domain/notificacoes/renderizar'
import type { ContextoDeCampos } from '@/domain/notificacoes/texto'
import type { ModelosGravados } from '@/domain/notificacoes/tipos'

import { contextoDe } from './contextos'
import type { DadosPorTipo, EmailMontado, TipoDeEmail } from './tipos'

/** Endereço do site, sem a barra final. Em produção: https://realolimpico.com.br. */
export function enderecoDoSite(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '')
}

/**
 * Monta a mensagem de QUALQUER modelo do catálogo a partir dos campos já prontos — é o que os avisos que não passam
 * pela fila (saque, o teste do painel) usam. A chave é do catálogo inteiro, não só dos tipos da fila.
 */
export function montarNotificacao(chave: string, campos: ContextoDeCampos, modelos: ModelosGravados = {}): EmailMontado {
  const def = definicaoDe(chave)
  if (!def) throw new Error(`tipo de e-mail desconhecido: ${chave}`)
  const texto = textoVigente(def, modelos[chave])
  const r = renderizar(def, texto, campos, enderecoDoSite())
  return {
    assunto: r.assunto,
    texto: r.texto,
    html: r.html,
    titulo: r.titulo,
    resumo: r.resumo,
    destino: def.destinoNoApp,
    tom: texto.tom,
  }
}

/**
 * Monta o e-mail de um evento. `dados` chega do banco como JSON solto, e o tipo diz qual modelo vale — o
 * chamador (despachar.ts) já trata exceção, então um registro malformado vira falha registrada, não queda.
 */
export function montarEmail<K extends TipoDeEmail>(tipo: K, dados: DadosPorTipo[K], modelos: ModelosGravados = {}): EmailMontado {
  if (!definicaoDe(tipo)) throw new Error(`tipo de e-mail desconhecido: ${String(tipo)}`)
  return montarNotificacao(tipo, contextoDe(tipo, dados), modelos)
}
