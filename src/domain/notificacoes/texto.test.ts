import { describe, expect, it } from 'vitest'

import { camposCitados, escaparHtml, escaparMd, mdParaHtml, mdParaTexto, preencher, resumir, urlSegura } from './texto'

const SITE = 'https://realolimpico.com.br'

describe('preencher', () => {
  it('troca {{campo}} e usa a reserva quando o campo falta ou está vazio', () => {
    expect(preencher('Oi {{nome|amigo}}!', { nome: 'Ana' })).toBe('Oi Ana!')
    expect(preencher('Oi {{nome|amigo}}!', {})).toBe('Oi amigo!')
    expect(preencher('Oi {{nome|amigo}}!', { nome: '' })).toBe('Oi amigo!')
    expect(preencher('Oi {{nome}}!', {})).toBe('Oi !')
  })

  it('aceita espaços e maiúsculas no nome do campo', () => {
    expect(preencher('{{ Nome }}', { nome: 'Ana' })).toBe('Ana')
  })

  it('no modo markdown, o valor perde o poder de formatar', () => {
    expect(preencher('{{nome}}', { nome: 'Ana *Maria* [x](http://x)' }, { markdown: true })).toBe(
      'Ana \\*Maria\\* \\[x\\]\\(http://x\\)',
    )
  })

  it('camposCitados lista cada campo uma vez', () => {
    expect(camposCitados('{{a}} {{b|x}} {{A}} texto {{ c }}').sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('markdown para HTML', () => {
  it('nunca interpreta HTML cru', () => {
    const html = mdParaHtml('<script>alert(1)</script> **ok**', SITE)
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('<strong>ok</strong>')
  })

  it('valor escapado não vira itálico nem link', () => {
    const md = preencher('Cliente {{nome}}', { nome: 'Ana *Maria* [x](http://mau.com)' }, { markdown: true })
    const html = mdParaHtml(md, SITE)
    expect(html).not.toContain('<em>')
    expect(html).not.toContain('<a ')
    expect(html).toContain('Ana *Maria* [x](http://mau.com)')
  })

  it('link: só http, https, mailto e caminho interno', () => {
    expect(mdParaHtml('[a](https://x.com/a?b=1&c=2)', SITE)).toContain('href="https://x.com/a?b=1&amp;c=2"')
    expect(mdParaHtml('[a](/conta)', SITE)).toContain(`href="${SITE}/conta"`)
    expect(mdParaHtml('[a](mailto:a@b.com)', SITE)).toContain('href="mailto:a@b.com"')
    const mau = mdParaHtml('[a](javascript:alert)', SITE)
    expect(mau).not.toContain('href')
    expect(mau).toContain('>a<')
    expect(mdParaHtml('[a](//mau.com)', SITE)).not.toContain('href')
  })

  it('negrito, itálico, listas, citação, subtítulo e linha', () => {
    const html = mdParaHtml('## Título\n\nTexto **forte** e *leve*\n\n- um\n- dois\n\n1. a\n2. b\n\n> destaque\n\n---', SITE)
    expect(html).toContain('<h2')
    expect(html).toContain('<strong>forte</strong>')
    expect(html).toContain('<em>leve</em>')
    expect(html.match(/<ul /g)).toHaveLength(1)
    expect(html.match(/<li /g)).toHaveLength(4)
    expect(html).toContain('<ol ')
    expect(html).toContain('border-left:4px solid #c9a24b')
    expect(html).toContain('<hr')
  })

  it('linha em branco separa parágrafo; quebra simples vira <br>', () => {
    const html = mdParaHtml('a\nb\n\nc', SITE)
    expect(html.match(/<p /g)).toHaveLength(2)
    expect(html).toContain('a<br>b')
  })

  it('campo vazio sozinho na linha some sem deixar parágrafo vazio', () => {
    const md = preencher('Oi\n\n{{nota}}\n\nFim', { nota: '' }, { markdown: true })
    expect(mdParaHtml(md, SITE).match(/<p /g)).toHaveLength(2)
  })
})

describe('markdown para texto e resumo', () => {
  it('tira a marcação e deixa o link visível', () => {
    const t = mdParaTexto('**Oi** *você*\n\n- um\n- dois\n\n[veja](/conta)', SITE)
    expect(t).toBe(`Oi você\n\n- um\n- dois\n\nveja: ${SITE}/conta`)
  })

  it('escapes voltam a ser o caractere', () => {
    expect(mdParaTexto(escaparMd('a*b*'), SITE)).toBe('a*b*')
  })

  it('resumir pega o primeiro parágrafo e corta sem quebrar palavra', () => {
    expect(resumir('**Oi**, tudo bem?\n\nsegundo')).toBe('Oi, tudo bem?')
    const longo = resumir(`${'palavra '.repeat(40)}fim`, 50)
    expect(longo.length).toBeLessThanOrEqual(50)
    expect(longo.endsWith('…')).toBe(true)
    expect(longo).not.toMatch(/palav…$/)
  })
})

describe('utilitários', () => {
  it('escaparHtml cobre os cinco caracteres perigosos', () => {
    expect(escaparHtml(`<a href="x">&`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;')
  })

  it('urlSegura recusa esquemas perigosos', () => {
    expect(urlSegura('data:text/html,x', SITE)).toBeNull()
    expect(urlSegura(' /conta ', SITE)).toBe(`${SITE}/conta`)
  })
})
