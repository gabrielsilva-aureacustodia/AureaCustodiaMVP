/**
 * BlocosDeMoedas: os dois cartões das moedas negociáveis no Início. Confere o
 * texto, a tiragem vinda de COIN_TYPES, a média vinda da mediana por tipo, a
 * MAIOR OFERTA DE COMPRA em destaque e a referência de mercado externo (flor de
 * cunho) — 21/10/2026 — e que as fotos referenciadas existem em public/moedas.
 */
import { existsSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { brl } from '@/domain/money'
import { seedState } from '@/domain/seed'

const { useAppMock } = vi.hoisted(() => ({ useAppMock: vi.fn() }))
vi.mock('@/components/providers/AppProvider', () => ({ useApp: useAppMock }))

import { BlocosDeMoedas } from './BlocosDeMoedas'

describe('BlocosDeMoedas', () => {
  it('mostra os dois cartões com tiragem, valor médio e fotos existentes', () => {
    const state = seedState()
    state.sellOffers = [
      { ...state.sellOffers[0], tipoMoeda: 'Direitos Humanos', price: 45000, createdAt: Date.now() },
    ]
    state.trades = []
    useAppMock.mockReturnValue({ state })
    const html = renderToStaticMarkup(createElement(BlocosDeMoedas))

    expect(html).toContain('Moeda dos Direitos Humanos')
    expect(html).toContain('Moeda da Entrega da Bandeira')
    expect(html).toContain('Tiragem 600.000')
    expect(html).toContain('Tiragem 2.016.000')
    // a média de mercado de Direitos Humanos vem da única oferta de venda; a Bandeira não tem negociação
    // Rótulo novo (17/12): "mediana" sozinha é jargão; o brandbook §11 pede "valor estimado".
    expect(html).toContain('Valor estimado (mediana de 24 h)')
    expect(html).toContain(brl(45000))
    expect(html).toContain('Sem negociações ainda')
    // sem oferta de compra de nenhum tipo: o destaque diz isso
    expect(html).toContain('Sem ofertas de compra no momento')

    // As fotos dos cartões são os recortes ¾ aprovados (Brandbook §8.1 e §13.4.3): um por moeda, e o arquivo tem que existir.
    // O next/image entrega o caminho codificado (%2Fvisuais%2Fmoedas%2F...), então aceito a barra e o %2F.
    const nomes = new Set([...html.matchAll(/(?:\/|%2F)visuais(?:\/|%2F)moedas(?:\/|%2F)([a-z0-9-]+\.webp)/gi)].map((m) => m[1]))
    expect([...nomes].sort()).toEqual([
      'moedas-bandeira-tres-quartos-transparente-640.webp',
      'moedas-direitos-humanos-tres-quartos-transparente-640.webp',
    ])
    for (const nome of nomes) {
      expect(existsSync(`public/visuais/moedas/${nome}`)).toBe(true)
    }
  })

  it('cada moeda mostra a MAIOR oferta de compra do próprio tipo em destaque, e a referência externa com o rótulo exato', () => {
    const state = seedState()
    state.sellOffers = []
    state.trades = []
    const base = { buyer: 'x', createdAt: 1, qty: 1 }
    state.buyOrders = [
      { ...base, id: 'B1', price: 27_500, tipoMoeda: 'Entrega da Bandeira Olímpica' },
      { ...base, id: 'B2', price: 31_000, tipoMoeda: 'Entrega da Bandeira Olímpica' },
      { ...base, id: 'B3', price: 61_000, tipoMoeda: 'Direitos Humanos' },
    ]
    useAppMock.mockReturnValue({ state })
    const html = renderToStaticMarkup(createElement(BlocosDeMoedas))

    expect(html.match(/data-destaque="maior-oferta-de-compra"/g)).toHaveLength(2)
    expect(html).toContain(brl(31_000)) // a maior da Bandeira, não a menor
    expect(html).toContain(brl(61_000))
    expect(html).not.toContain(brl(27_500))
    expect(html).toContain('Referência de mercado externo — flor de cunho')
    expect(html).toContain(brl(26_000))
    expect(html).toContain(brl(60_000))
  })
})
