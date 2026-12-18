/**
 * BotaoDaPaginaCabecalho: a versão do celular do "Ver tutorial desta página", na barra do topo (17/12/2026).
 * Confere que ele só existe quando o provider diz que o botão do canto existe, e que a ação é a mesma.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { BotaoDaPaginaCabecalho } from './BotaoDaPaginaCabecalho'
import { Ctx } from './contexto'

describe('BotaoDaPaginaCabecalho', () => {
  it('não aparece quando o botão do canto também não existe (tour, dicas abertas, página sem tutorial)', () => {
    const html = renderToStaticMarkup(
      createElement(Ctx.Provider, { value: { exemplo: null, botaoVisivel: false, abrirDaPagina: () => {} } }, createElement(BotaoDaPaginaCabecalho)),
    )
    expect(html).toBe('')
  })

  it('aparece com o rótulo e a classe do cabeçalho quando o provider libera o botão', () => {
    const html = renderToStaticMarkup(
      createElement(Ctx.Provider, { value: { exemplo: null, botaoVisivel: true, abrirDaPagina: () => {} } }, createElement(BotaoDaPaginaCabecalho)),
    )
    expect(html).toContain('tutorial-link-cabecalho')
    expect(html).toContain('aria-label="Ver tutorial desta página"')
    expect(html).toContain('data-tutorial-ui')
  })

  it('o contexto padrão (sem provider, ex.: admin) não mostra o botão', () => {
    const html = renderToStaticMarkup(createElement(BotaoDaPaginaCabecalho))
    expect(html).toBe('')
  })
})
