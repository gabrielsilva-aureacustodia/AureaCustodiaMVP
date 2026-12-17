/**
 * O Mercado vazio para o cliente (achado de 17/12/2026, na conferência ao vivo logado como cliente).
 *
 * O SINTOMA: `/mercado` e `/compras` diziam "0 anúncios à venda" para toda conta de cliente, com 165 ofertas no
 * livro do banco. A causa veio com o B01 (22/11/2026): o navegador passou a receber só a PRÓPRIA conta e as próprias
 * faturas, e `lotsFromOffers` seguiu refazendo a pergunta "a custódia impede negociar esta moeda?" para a moeda de
 * terceiros — sobre dado que o navegador já não tem. Sem a moeda e sem a fatura do dono, a resposta é sempre "sim,
 * impede", e toda oferta alheia sumia da vitrine.
 *
 * A REGRA QUE ESTES TESTES FIXAM: quem confere a custódia da moeda de OUTRA pessoa é o servidor, na hora de montar a
 * visão (`estadoDoUsuario`); o navegador só confere a moeda que ele tem. A trava continua valendo — a oferta de moeda
 * com custódia vencida não aparece para ninguém —, só deixou de ser aplicada duas vezes, a segunda sem dado.
 */

import { describe, expect, it } from 'vitest'

import { estadoDoUsuario } from '@/domain/estado-do-usuario'
import { lotsFromOffers } from '@/domain/market'
import { BAN, estado, moeda, usuario, venda } from '@/domain/testing/fixtures'
import type { AppState } from '@/domain/types'

const VENDEDOR = 'vendedor@exemplo.com.br'
const CLIENTE = 'cliente@exemplo.com.br'
const COIN = 'RO-000301'
const COIN_DO_CLIENTE = 'RO-000302'

const pseudo = (e: string): string => `anon-${e.length}-${e.charCodeAt(0)}`

/** O livro com uma oferta do vendedor e uma do próprio cliente. A custódia de todos nasce em dia (`estado()`). */
function livro(): AppState {
  const s = estado({
    [VENDEDOR]: usuario('Vendedor', 0, [moeda(COIN, BAN)]),
    [CLIENTE]: usuario('Cliente', 0, [moeda(COIN_DO_CLIENTE, BAN)]),
  })
  s.sellOffers = [
    venda('OF-V', COIN, VENDEDOR, 28_500, BAN, 1000),
    venda('OF-C', COIN_DO_CLIENTE, CLIENTE, 30_000, BAN, 2000),
  ]
  return s
}

/** Tira a fatura paga de uma conta: a moeda dela passa a ter a custódia nunca paga, que trava a negociação. */
function semCustodiaPaga(s: AppState, email: string): AppState {
  s.faturasCustodia = (s.faturasCustodia ?? []).filter((f) => f.userEmail !== email)
  return s
}

describe('Mercado na visão do cliente — a oferta de terceiro com custódia em dia aparece', () => {
  it('o estado completo mostra os dois lotes (comportamento que sempre existiu)', () => {
    expect(lotsFromOffers(livro(), BAN).map((l) => l.lotId)).toHaveLength(2)
  })

  it('a visão do cliente mostra o lote do vendedor, que o navegador não tem como conferir sozinho', () => {
    const visao = estadoDoUsuario(livro(), CLIENTE, pseudo)

    // A premissa do bug: o navegador NÃO tem a moeda nem as faturas do vendedor.
    expect(Object.keys(visao.users)).toEqual([CLIENTE])
    expect(visao.faturasCustodia?.every((f) => f.userEmail === CLIENTE)).toBe(true)

    const lotes = lotsFromOffers(visao, BAN)
    expect(lotes).toHaveLength(2)
    const doVendedor = lotes.find((l) => l.price === 28_500)
    expect(doVendedor?.seller).toBe(pseudo(VENDEDOR)) // o e-mail do vendedor continua sendo um pseudônimo
    expect(doVendedor?.coinIds).toEqual([COIN])
  })

  it('o lote do próprio cliente continua aparecendo para ele', () => {
    const lotes = lotsFromOffers(estadoDoUsuario(livro(), CLIENTE, pseudo), BAN)
    expect(lotes.some((l) => l.seller === CLIENTE)).toBe(true)
  })
})

describe('Mercado na visão do cliente — a trava da custódia continua valendo', () => {
  it('moeda de terceiro sem custódia paga NÃO chega à visão do cliente: a oferta é cortada no servidor', () => {
    const s = semCustodiaPaga(livro(), VENDEDOR)
    const visao = estadoDoUsuario(s, CLIENTE, pseudo)

    expect(visao.sellOffers.map((o) => o.id)).toEqual(['OF-C'])
    expect(lotsFromOffers(visao, BAN).map((l) => l.price)).toEqual([30_000])
    // E no estado completo (o do servidor) a oferta segue travada, como antes.
    expect(lotsFromOffers(s, BAN).map((l) => l.price)).toEqual([30_000])
  })

  it('a moeda do PRÓPRIO cliente sem custódia paga segue escondida da vitrine dele, porque o navegador tem os dados dela', () => {
    const s = semCustodiaPaga(livro(), CLIENTE)
    const visao = estadoDoUsuario(s, CLIENTE, pseudo)

    // O servidor mantém a oferta própria na visão (o "é minha?" depende dela)…
    expect(visao.sellOffers.map((o) => o.id)).toContain('OF-C')
    // …e a vitrine do cliente a esconde, como sempre escondeu.
    expect(lotsFromOffers(visao, BAN).map((l) => l.price)).toEqual([28_500])
  })

  it('custódia paga até o fim do ciclo: a oferta aparece; passado o ciclo sem pagar, sai da visão', () => {
    const s = livro()
    const fatura = s.faturasCustodia!.find((f) => f.userEmail === VENDEDOR)!
    // Paga só até 01/01/2026: já passou da trava, e a visão de hoje não pode levar a oferta.
    fatura.coberturaAte = Date.UTC(2026, 0, 1) - 1
    const visao = estadoDoUsuario(s, CLIENTE, pseudo)
    expect(visao.sellOffers.map((o) => o.id)).toEqual(['OF-C'])
  })
})
