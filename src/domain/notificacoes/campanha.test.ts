import { describe, expect, it } from 'vitest'

import { cadastroCompleto } from '@/domain/testing/fixtures'
import type { User } from '@/domain/types'

import { montarPublicoDoCadastro, primeiroNomeDe } from './campanha'

const conta = (over: Partial<User> = {}): User => ({ name: 'Ana Souza', balance: 0, coins: [], ...over })

describe('montarPublicoDoCadastro', () => {
  const users: Record<string, User> = {
    'completa@x.com': conta({ cadastro: cadastroCompleto() }),
    'sem@x.com': conta({ lastAccess: 100 }),
    'recente@x.com': conta({ name: 'Bia Lima', lastAccess: 900 }),
    'parcial@x.com': conta({ name: 'Caio Dias', lastAccess: 500, cadastro: { ...cadastroCompleto(), telefone: '' } }),
    'avisada@x.com': conta(),
    'quebrado': conta(),
  }

  it('só entra quem tem o cadastro incompleto, e a conta completa fica de fora', () => {
    const p = montarPublicoDoCadastro(users, new Set())
    expect(p.alvos.map((a) => a.email)).not.toContain('completa@x.com')
    expect(p.contasSemCadastro).toBe(5)
  })

  it('e-mail sem cara de e-mail não entra', () => {
    const p = montarPublicoDoCadastro(users, new Set())
    expect(p.semEmailValido).toBe(1)
    expect(p.alvos.map((a) => a.email)).not.toContain('quebrado')
  })

  it('quem já foi avisado há pouco fica de fora e é contado à parte', () => {
    const p = montarPublicoDoCadastro(users, new Set(['avisada@x.com']))
    expect(p.jaAvisadas).toBe(1)
    expect(p.alvos.map((a) => a.email)).not.toContain('avisada@x.com')
    expect(p.alvos).toHaveLength(3)
  })

  it('a ordem é de quem entrou mais recentemente para quem entrou há mais tempo', () => {
    const p = montarPublicoDoCadastro(users, new Set(['avisada@x.com']))
    expect(p.alvos.map((a) => a.email)).toEqual(['recente@x.com', 'parcial@x.com', 'sem@x.com'])
  })

  it('cada alvo leva só o que falta no cadastro dele', () => {
    const p = montarPublicoDoCadastro(users, new Set(['avisada@x.com']))
    expect(p.alvos.find((a) => a.email === 'parcial@x.com')?.pendencias).toEqual(['Telefone com DDD'])
    expect(p.alvos.find((a) => a.email === 'sem@x.com')?.pendencias).toHaveLength(6)
  })

  it('conta o que mais trava', () => {
    const p = montarPublicoDoCadastro(users, new Set(['avisada@x.com']))
    expect(p.porPendencia.find((x) => x.rotulo === 'Telefone com DDD')?.quantidade).toBe(3)
    expect(p.porPendencia[0].quantidade).toBeGreaterThanOrEqual(p.porPendencia[p.porPendencia.length - 1].quantidade)
  })

  it('o e-mail é normalizado (maiúsculas e espaços) antes de comparar com quem já foi avisado', () => {
    const p = montarPublicoDoCadastro({ ' SEM@X.com ': conta() }, new Set(['sem@x.com']))
    expect(p.jaAvisadas).toBe(1)
  })
})

describe('primeiroNomeDe', () => {
  it('pega o primeiro nome e ignora o "nome" que veio do e-mail', () => {
    expect(primeiroNomeDe('Ana Souza')).toBe('Ana')
    expect(primeiroNomeDe('joao123')).toBe('')
    expect(primeiroNomeDe(' ')).toBe('')
    expect(primeiroNomeDe(undefined)).toBe('')
  })
})
