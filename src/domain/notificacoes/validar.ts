/**
 * O que a equipe pode gravar num modelo, conferido ANTES de gravar (02/12/2026) — a Server Action e a tela usam a
 * mesma função, então o que a tela barra é o que o servidor barra.
 *
 * Três proteções:
 *  1. CAMPO DESCONHECIDO. `{{valro}}` (erro de digitação) sairia "vazio" no e-mail de um cliente. Aqui vira erro com o
 *     nome do campo e a lista dos que o modelo aceita.
 *  2. PALAVRA PROIBIDA. O jurídico proibiu token, NFT, cripto, ativo digital, investimento e rentabilidade em texto
 *     de cliente (CLAUDE.md). A suíte varre o texto padrão; esta função varre o que a equipe digita, porque um
 *     texto editado no painel não passa por nenhuma suíte.
 *  3. TAMANHO e FORMATO. Assunto de uma linha, botão com rótulo E endereço (ou nenhum dos dois), endereço que só pode ser
 *     caminho interno, https, mailto ou um campo.
 *
 * Pura, sem I/O.
 */

import { camposCitados } from './texto'
import { TONS, type DefinicaoDeNotificacao, type RascunhoDoModelo, type TextoDoModelo } from './tipos'

/** O que o jurídico proibiu (memória terminologia-juridica-aurea). */
export const PALAVRAS_PROIBIDAS = /\b(token\w*|nft\w*|cripto\w*|ativos? digita\w+|investiment\w+|investir|rentabilidade)\b/i

export const LIMITES = {
  assunto: 150,
  preheader: 200,
  titulo: 120,
  corpoMd: 8000,
  botaoRotulo: 60,
  botaoUrl: 300,
} as const

const CAMPOS_DE_TEXTO: ReadonlyArray<keyof TextoDoModelo> = ['assunto', 'preheader', 'titulo', 'corpoMd', 'botaoRotulo', 'botaoUrl']

const ROTULO_DO_CAMPO: Record<keyof TextoDoModelo, string> = {
  assunto: 'O assunto',
  preheader: 'A pré-visualização',
  titulo: 'O título',
  corpoMd: 'O texto',
  botaoRotulo: 'O texto do botão',
  botaoUrl: 'O endereço do botão',
}

export function validarRascunho(def: DefinicaoDeNotificacao, r: RascunhoDoModelo): string[] {
  const erros: string[] = []

  for (const c of CAMPOS_DE_TEXTO) {
    if (typeof r[c] !== 'string') return [`${ROTULO_DO_CAMPO[c]} está faltando.`]
  }
  if (!TONS.includes(r.tom)) erros.push('O tom escolhido não existe.')

  if (r.assunto.trim() === '') erros.push('O assunto não pode ficar vazio.')
  if (r.titulo.trim() === '') erros.push('O título não pode ficar vazio.')
  if (r.corpoMd.trim() === '') erros.push('O texto não pode ficar vazio.')
  if (/[\r\n]/.test(r.assunto)) erros.push('O assunto precisa caber numa linha só.')
  if (/[\r\n]/.test(r.titulo)) erros.push('O título precisa caber numa linha só.')

  for (const c of CAMPOS_DE_TEXTO) {
    if (r[c].length > LIMITES[c]) erros.push(`${ROTULO_DO_CAMPO[c]} passa de ${LIMITES[c]} caracteres.`)
  }

  const conhecidos = new Set(def.campos.map((c) => c.chave))
  // `site` é sempre aceito: o renderizador o injeta em todo modelo.
  conhecidos.add('site')
  const desconhecidos = new Set<string>()
  for (const c of CAMPOS_DE_TEXTO) for (const campo of camposCitados(r[c])) if (!conhecidos.has(campo)) desconhecidos.add(campo)
  if (desconhecidos.size > 0) {
    const lista = def.campos.map((c) => `{{${c.chave}}}`).join(', ')
    erros.push(`Campo que este modelo não conhece: ${[...desconhecidos].map((c) => `{{${c}}}`).join(', ')}. Os que existem: ${lista}.`)
  }

  const proibida = CAMPOS_DE_TEXTO.map((c) => r[c].match(PALAVRAS_PROIBIDAS)?.[0]).find(Boolean)
  if (proibida) erros.push(`A palavra "${proibida}" não pode aparecer em texto para cliente (orientação do jurídico).`)

  const temRotulo = r.botaoRotulo.trim() !== ''
  const temUrl = r.botaoUrl.trim() !== ''
  if (temRotulo !== temUrl) erros.push('O botão precisa de texto E de endereço — ou de nenhum dos dois.')
  if (temUrl && !/^(\{\{\s*[a-z_][a-z0-9_]*\s*(\|[^}]*)?\}\}|\/(?!\/)|https:\/\/|mailto:)/i.test(r.botaoUrl.trim())) {
    erros.push('O endereço do botão deve começar com "/" (uma página do site), "https://" ou "mailto:".')
  }

  return erros
}

/** As colunas a gravar: cada campo igual ao padrão vira `null`, para melhorias futuras do padrão chegarem ao modelo. */
export function diferencaDoPadrao(def: DefinicaoDeNotificacao, r: RascunhoDoModelo): {
  assunto: string | null
  preheader: string | null
  titulo: string | null
  corpoMd: string | null
  botaoRotulo: string | null
  botaoUrl: string | null
  tom: RascunhoDoModelo['tom'] | null
} {
  const p = def.padrao
  const quando = <T>(valor: T, padrao: T): T | null => (valor === padrao ? null : valor)
  return {
    assunto: quando(r.assunto, p.assunto),
    preheader: quando(r.preheader, p.preheader),
    titulo: quando(r.titulo, p.titulo),
    corpoMd: quando(r.corpoMd, p.corpoMd),
    botaoRotulo: quando(r.botaoRotulo, p.botaoRotulo),
    botaoUrl: quando(r.botaoUrl, p.botaoUrl),
    tom: quando(r.tom, def.tom),
  }
}
