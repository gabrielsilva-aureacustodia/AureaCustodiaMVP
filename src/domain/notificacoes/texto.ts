/**
 * O texto das notificações: preencher `{{campos}}`, e converter o markdown em HTML de e-mail ou em texto puro.
 *
 * O markdown aqui é um SUBCONJUNTO de propósito — o que um aviso precisa e nada que abra brecha:
 *   parágrafo (linha em branco separa) · **negrito** · *itálico* · [texto](link) · lista com "- " ou "1. " ·
 *   citação com "> " (vira o quadro de destaque do e-mail) · subtítulo com "## " · linha solta com "---".
 *
 * SEGURANÇA. O markdown é digitado pela equipe, mas vai para a caixa de entrada de um cliente; e os valores
 * que entram nos `{{campos}}` vêm de dentro do sistema (nome de cliente, motivo de recusa). Duas regras:
 *  1. HTML cru nunca é interpretado: tudo é escapado ANTES de o markdown virar marcação.
 *  2. Link só sai se for http, https, mailto ou caminho interno ("/…"); qualquer outra coisa vira só o texto.
 *
 * O valor de um campo entra no corpo já "escapado para markdown" (`escaparMd`): um nome como "Ana *Maria*" não
 * vira itálico nem abre link. Assunto, título e botão não passam por markdown, então o valor entra cru.
 *
 * Funções puras, sem I/O — a suíte confere cada uma sem banco.
 */

export type ContextoDeCampos = Readonly<Record<string, string>>

/** `{{campo}}` ou `{{campo|reserva}}`: a reserva vale quando o campo não existe ou está vazio. */
const CAMPO = /\{\{\s*([a-z_][a-z0-9_]*)\s*(?:\|([^}]*))?\}\}/gi

/** Todos os campos que um texto cita — a tela usa para avisar de campo que o modelo não conhece. */
export function camposCitados(texto: string): string[] {
  const achados = new Set<string>()
  for (const m of texto.matchAll(CAMPO)) achados.add(m[1].toLowerCase())
  return [...achados]
}

const ESPECIAIS_DO_MD = /([\\*_[\]()`])/g

/** Tira o poder de formatação de um valor que vai para dentro de um texto em markdown. */
export function escaparMd(valor: string): string {
  return valor.replace(ESPECIAIS_DO_MD, '\\$1')
}

export function preencher(texto: string, ctx: ContextoDeCampos, opcoes: { markdown?: boolean } = {}): string {
  return texto.replace(CAMPO, (_inteiro, nome: string, reserva?: string) => {
    const valor = ctx[nome.toLowerCase()]
    const final = valor && valor.length > 0 ? valor : (reserva ?? '')
    return opcoes.markdown ? escaparMd(final) : final
  })
}

/* ---------- HTML ---------- */

export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Estilos inline: cliente de e-mail ignora folha de estilo. As cores são da marca (src/brand/tokens.css). */
export const ESTILO_DO_LINK = 'color:#7a5d1c;text-decoration:underline;font-weight:600;'

const SENTINELA = 0xe000

/** Só http, https, mailto e caminho interno. Devolve `null` para o que não passa. */
export function urlSegura(url: string, site: string): string | null {
  const u = url.trim()
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u
  if (u.startsWith('/') && !u.startsWith('//')) return `${site.replace(/\/$/, '')}${u}`
  return null
}

function protegerEscapes(htmlJaEscapado: string): string {
  return htmlJaEscapado.replace(/\\([\\*_[\]()`])/g, (_m, c: string) => String.fromCharCode(SENTINELA + c.charCodeAt(0)))
}

function restaurarEscapes(texto: string): string {
  return texto.replace(/[-]/g, (c) => String.fromCharCode(c.charCodeAt(0) - SENTINELA))
}

function inlineParaHtml(linha: string, site: string): string {
  let t = protegerEscapes(escaparHtml(linha))
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, rotulo: string, url: string) => {
    // A url já passou por escaparHtml: `&amp;` volta a `&` para validar, e sai escapada de novo no atributo.
    const limpa = urlSegura(url.replace(/&amp;/g, '&'), site)
    return limpa ? `<a href="${escaparHtml(limpa)}" style="${ESTILO_DO_LINK}">${rotulo}</a>` : rotulo
  })
  t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  t = t.replace(/(^|[^*\w])\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, '$1<em>$2</em>')
  return restaurarEscapes(t)
}

const P = 'margin:0 0 16px;'
const LISTA = 'margin:0 0 16px;padding-left:22px;'
const ITEM = 'margin:0 0 6px;'
const SUBTITULO = 'margin:24px 0 8px;font-size:17px;line-height:1.35;color:#0d1b35;font-family:Georgia,\'Times New Roman\',serif;'
const DESTAQUE =
  'margin:0 0 16px;padding:14px 16px;background:#fdf6e3;border-left:4px solid #c9a24b;border-radius:6px;color:#0d1b35;'

type Bloco =
  | { tipo: 'p'; linhas: string[] }
  | { tipo: 'ul' | 'ol'; itens: string[] }
  | { tipo: 'citacao'; linhas: string[] }
  | { tipo: 'subtitulo'; texto: string }
  | { tipo: 'hr' }

function blocosDe(md: string): Bloco[] {
  const blocos: Bloco[] = []
  let atual: Bloco | null = null
  const fechar = (): void => {
    if (atual) blocos.push(atual)
    atual = null
  }
  for (const bruta of md.replace(/\r\n?/g, '\n').split('\n')) {
    const linha = bruta.trimEnd()
    if (linha.trim() === '') {
      fechar()
      continue
    }
    if (/^---+$/.test(linha.trim())) {
      fechar()
      blocos.push({ tipo: 'hr' })
      continue
    }
    const sub = linha.match(/^#{1,3}\s+(.+)$/)
    if (sub) {
      fechar()
      blocos.push({ tipo: 'subtitulo', texto: sub[1] })
      continue
    }
    const item = linha.match(/^\s*[-*]\s+(.+)$/)
    if (item) {
      if (atual?.tipo !== 'ul') {
        fechar()
        atual = { tipo: 'ul', itens: [] }
      }
      atual.itens.push(item[1])
      continue
    }
    const numerado = linha.match(/^\s*\d+[.)]\s+(.+)$/)
    if (numerado) {
      if (atual?.tipo !== 'ol') {
        fechar()
        atual = { tipo: 'ol', itens: [] }
      }
      atual.itens.push(numerado[1])
      continue
    }
    const cit = linha.match(/^>\s?(.*)$/)
    if (cit) {
      if (atual?.tipo !== 'citacao') {
        fechar()
        atual = { tipo: 'citacao', linhas: [] }
      }
      atual.linhas.push(cit[1])
      continue
    }
    if (atual?.tipo !== 'p') {
      fechar()
      atual = { tipo: 'p', linhas: [] }
    }
    atual.linhas.push(linha)
  }
  fechar()
  return blocos
}

/** O miolo do e-mail: HTML com estilo inline, pronto para ir dentro do layout. */
export function mdParaHtml(md: string, site: string): string {
  return blocosDe(md)
    .map((b) => {
      switch (b.tipo) {
        case 'p':
          return `<p style="${P}">${b.linhas.map((l) => inlineParaHtml(l, site)).join('<br>')}</p>`
        case 'ul':
        case 'ol':
          return `<${b.tipo} style="${LISTA}">${b.itens.map((i) => `<li style="${ITEM}">${inlineParaHtml(i, site)}</li>`).join('')}</${b.tipo}>`
        case 'citacao':
          return `<div style="${DESTAQUE}">${b.linhas.map((l) => inlineParaHtml(l, site)).join('<br>')}</div>`
        case 'subtitulo':
          return `<h2 style="${SUBTITULO}">${inlineParaHtml(b.texto, site)}</h2>`
        case 'hr':
          return '<hr style="border:none;border-top:1px solid #e5dcc4;margin:20px 0;">'
      }
    })
    .join('\n')
}

/* ---------- texto puro ---------- */

function inlineParaTexto(linha: string, site: string): string {
  let t = protegerEscapes(linha)
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, rotulo: string, url: string) => {
    const limpa = urlSegura(url, site)
    return limpa ? `${rotulo}: ${limpa}` : rotulo
  })
  t = t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|[^*\w])\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, '$1$2')
  return restaurarEscapes(t)
}

/** O mesmo texto sem marcação — a parte "texto" do e-mail e o resumo do sino. */
export function mdParaTexto(md: string, site: string): string {
  return blocosDe(md)
    .map((b) => {
      switch (b.tipo) {
        case 'p':
          return b.linhas.map((l) => inlineParaTexto(l, site)).join('\n')
        case 'ul':
          return b.itens.map((i) => `- ${inlineParaTexto(i, site)}`).join('\n')
        case 'ol':
          return b.itens.map((i, n) => `${n + 1}. ${inlineParaTexto(i, site)}`).join('\n')
        case 'citacao':
          return b.linhas.map((l) => inlineParaTexto(l, site)).join('\n')
        case 'subtitulo':
          return inlineParaTexto(b.texto, site)
        case 'hr':
          return ''
      }
    })
    .filter((t) => t !== '')
    .join('\n\n')
}

/** A primeira frase do aviso, para o sino: o primeiro parágrafo em texto puro, cortado sem quebrar palavra. */
export function resumir(md: string, max = 160): string {
  const primeiro = blocosDe(md).find((b) => b.tipo === 'p' || b.tipo === 'citacao')
  if (!primeiro || (primeiro.tipo !== 'p' && primeiro.tipo !== 'citacao')) return ''
  const t = primeiro.linhas.map((l) => inlineParaTexto(l, '')).join(' ').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const corte = t.slice(0, max - 1)
  const ultimoEspaco = corte.lastIndexOf(' ')
  return `${(ultimoEspaco > max * 0.6 ? corte.slice(0, ultimoEspaco) : corte).replace(/[\s,.;:!?-]+$/, '')}…`
}
