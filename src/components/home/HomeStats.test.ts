/**
 * HomeStats: a linha "Última negociação" mostra o preço, a moeda e a data e hora da última negociação, no fuso de
 * Brasília (plano v4 §3.6, 17/12/2026). Sem negociação não há data: a linha fica com o travessão de sempre.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { seedState } from '@/domain/seed'

const { useAppMock } = vi.hoisted(() => ({ useAppMock: vi.fn() }))
vi.mock('@/components/providers/AppProvider', () => ({ useApp: useAppMock }))

import { HomeStats } from './HomeStats'

describe('HomeStats — última negociação', () => {
  it('mostra a data e a hora da negociação no fuso de Brasília', () => {
    const state = seedState()
    const base = state.trades[0]
    if (!base) throw new Error('seed sem negociação: o teste precisa de uma base')
    // 13:42 em UTC são 10:42 em Brasília (UTC-3).
    state.trades = [{ ...base, price: 15_000, qty: 1, date: Date.UTC(2026, 11, 17, 13, 42), tipoMoeda: 'Entrega da Bandeira Olímpica' }]
    useAppMock.mockReturnValue({ state })

    const html = renderToStaticMarkup(createElement(HomeStats))

    expect(html).toContain('class="ultima-data"')
    expect(html).toContain('17/12')
    expect(html).toContain('10:42')
    expect(html).toContain('Entrega da Bandeira Olímpica')
  })

  it('sem nenhuma negociação não mostra data', () => {
    const state = seedState()
    state.trades = []
    useAppMock.mockReturnValue({ state })

    const html = renderToStaticMarkup(createElement(HomeStats))

    expect(html).not.toContain('ultima-data')
    expect(html).toContain('—')
  })
})
