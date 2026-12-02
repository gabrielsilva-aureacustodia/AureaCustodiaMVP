/**
 * Os e-mails montados: cada tipo monta, o tom é o da marca, nada proibido e nada sensível sai, e o que a equipe edita
 * em /admin/notificacoes vale no lugar do padrão.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { DEFINICOES } from '@/domain/notificacoes/definicoes'
import type { ModeloGravado } from '@/domain/notificacoes/tipos'
import { brl } from '@/domain/money'

import { CATALOGO } from './catalogo'
import { montarEmail } from './modelos'
import type { DadosPorTipo, TipoDeEmail } from './tipos'

// Quinta-feira 18/11/2026, 01:30 UTC = quarta-feira 17/11/2026, 22:30 em Brasília.
const QUANDO = Date.UTC(2026, 10, 18, 1, 30)

const AMOSTRAS: { [K in TipoDeEmail]: DadosPorTipo[K] } = {
  compra: { nome: 'Maria', quantidade: 2, tipoMoeda: 'Direitos Humanos', valorMoedasCents: 40_000, comissaoCents: 400, custodiaCents: 400, totalCents: 40_800, data: QUANDO },
  venda: { nome: 'Maria', quantidade: 1, tipoMoeda: 'Direitos Humanos', valorCents: 20_000, comissaoCents: 200, liquidoCents: 19_800, data: QUANDO },
  compra_automatica: { nome: 'Maria', quantidade: 2, tipoMoeda: 'Direitos Humanos', valorMoedasCents: 40_000, comissaoCents: 400, custodiaCents: 400, totalCents: 40_800, data: QUANDO },
  venda_automatica: { nome: 'Maria', quantidade: 1, tipoMoeda: 'Direitos Humanos', valorCents: 20_000, comissaoCents: 200, liquidoCents: 19_800, data: QUANDO },
  deposito: { nome: 'Maria', valorCents: 50_000, metodo: 'pix', data: QUANDO },
  envio_postado: { nome: 'Maria', protocolo: 'RO-ENV-0007', quantidade: 3, tipoMoeda: 'Direitos Humanos', codigoRastreio: 'AP123456789BR' },
  envio_recebido: { nome: 'Maria', protocolo: 'RO-ENV-0007', quantidade: 3, tipoMoeda: 'Direitos Humanos' },
  moeda_aceita: { nome: 'Maria', protocoloEnvio: 'RO-ENV-0007', quantidade: 2, tipoMoeda: 'Direitos Humanos', codigos: ['RO-000900', 'RO-000901'], primeiroMesPago: true },
  moeda_recusada: { nome: 'Maria', protocoloEnvio: 'RO-ENV-0007', quantidade: 1, tipoMoeda: 'Direitos Humanos', motivos: ['Peso fora da tolerância'] },
  fatura_paga: { nome: 'Maria', faturaId: 'FAT-1', valorCents: 600, quantidadeMoedas: 3, competencia: '2026-11', forma: 'saldo', data: QUANDO },
  retirada_postada: { nome: 'Maria', retiradaId: 'RET-000007', coinId: 'RO-000900', codigoRastreio: 'AP987654321BR' },
  seguranca_senha: { nome: 'Maria', quando: QUANDO },
  seguranca_email: { nome: 'Maria', quando: QUANDO },
  seguranca_pix: { nome: 'Maria', quando: QUANDO, chaveMascarada: 'terminada em 8909' },
  boas_vindas: { nome: 'Maria' },
  cadastro_incompleto: { nome: 'Maria', pendencias: ['CPF', 'Telefone', 'Chave Pix para saque'] },
}

const TODOS = Object.keys(AMOSTRAS) as TipoDeEmail[]

/** O que o jurídico proibiu em texto de cliente (memória terminologia-juridica-aurea). */
const PROIBIDAS = /\b(token\w*|nft\w*|cripto\w*|ativos? digita\w+|investiment\w+|rentabilidade)\b/i

const montar = <K extends TipoDeEmail>(t: K) => montarEmail(t, AMOSTRAS[t])

function gravado(chave: string, extra: Partial<ModeloGravado>): ModeloGravado {
  return {
    chave, ativoEmail: null, ativoApp: null, assunto: null, preheader: null, titulo: null, corpoMd: null,
    botaoRotulo: null, botaoUrl: null, tom: null, atualizadoEm: 0, atualizadoPor: 'teste', ...extra,
  }
}

let guardado: string | undefined
beforeEach(() => {
  guardado = process.env.NEXT_PUBLIC_APP_URL
  process.env.NEXT_PUBLIC_APP_URL = 'https://realolimpico.com.br'
})
afterEach(() => {
  if (guardado === undefined) delete process.env.NEXT_PUBLIC_APP_URL
  else process.env.NEXT_PUBLIC_APP_URL = guardado
})

describe('os e-mails da fila', () => {
  it('a central cobre exatamente os tipos do catálogo que saem pela fila', () => {
    const daFila = DEFINICOES.filter((d) => d.origem === 'fila' || d.origem === 'campanha').map((d) => d.chave).sort()
    expect([...TODOS].sort()).toEqual(daFila)
    expect(Object.keys(CATALOGO).sort()).toEqual(daFila)
  })

  it.each(TODOS)('%s: monta assunto, HTML com a moldura, texto puro e o link do site', (tipo) => {
    const m = montar(tipo)
    expect(m.assunto.length).toBeGreaterThan(5)
    expect(m.assunto.length).toBeLessThanOrEqual(90)
    expect(m.html.startsWith('<!doctype html>')).toBe(true)
    expect(m.html).toContain('https://realolimpico.com.br/brand/logo-real-olimpico-emblema.png')
    expect(m.texto).toContain('Real Olímpico')
    expect(m.texto).toContain('https://realolimpico.com.br/')
    expect(m.titulo.length).toBeGreaterThan(3)
    expect(m.resumo.length).toBeGreaterThan(10)
    expect(m.destino.startsWith('/')).toBe(true)
  })

  it.each(TODOS)('%s: nenhuma palavra que o jurídico proibiu, nem sobra {{campo}}', (tipo) => {
    const m = montar(tipo)
    const tudo = `${m.assunto}\n${m.texto}\n${m.html}`
    expect(tudo).not.toMatch(PROIBIDAS)
    expect(tudo).not.toMatch(/\{\{|\}\}/)
  })

  it('só os avisos opcionais oferecem o caminho para escolher quais receber', () => {
    for (const tipo of TODOS) {
      const tem = montar(tipo).texto.includes('/conta/configuracoes')
      const def = DEFINICOES.find((d) => d.chave === tipo)!
      expect(tem, tipo).toBe(def.rodape === 'opcional')
      expect(def.rodape === 'opcional', tipo).toBe(!CATALOGO[tipo].sempre)
    }
  })

  it('sem nome na conta, o texto cai em "Oi" sem quebrar', () => {
    const m = montarEmail('deposito', { ...AMOSTRAS.deposito, nome: null })
    expect(m.texto).toContain('Oi, o seu depósito')
  })

  it('tipo desconhecido falha com mensagem clara (o despacho trata como falha registrada)', () => {
    expect(() => montarEmail('nao_existe' as TipoDeEmail, {} as never)).toThrow(/desconhecido/)
  })
})

describe('o conteúdo de cada e-mail', () => {
  it('compra: moedas, comissão, custódia do primeiro mês e o total', () => {
    const { assunto, texto } = montar('compra')
    expect(assunto).toBe('Compra fechada: 2 moedas de Direitos Humanos')
    expect(texto).toContain(`Valor das moedas: ${brl(40_000)}`)
    expect(texto).toContain(`Comissão do Real Olímpico: ${brl(400)}`)
    expect(texto).toContain(`O primeiro mês de custódia (${brl(400)}) já está incluso`)
    expect(texto).toContain(`Total pago: ${brl(40_800)}`)
  })

  it('compra sem custódia embutida não inventa a frase', () => {
    const { texto } = montarEmail('compra', { ...AMOSTRAS.compra, custodiaCents: 0, totalCents: 40_400 })
    expect(texto).not.toContain('primeiro mês de custódia')
  })

  it('venda: o líquido recebido', () => {
    const { assunto, texto } = montar('venda')
    expect(assunto).toBe(`Vendeu! ${brl(19_800)} já estão no seu saldo`)
    expect(texto).toContain(`Você recebeu: ${brl(19_800)}`)
  })

  it('no automático: o texto diz que ninguém precisou estar na tela', () => {
    expect(montar('compra_automatica').texto).toContain('enquanto você estava fora')
    expect(montar('venda_automatica').texto).toContain('sem você precisar fazer nada')
    expect(montar('compra_automatica').assunto).toContain('Sua oferta de compra pegou')
  })

  it('a data sai no horário de Brasília, não no do servidor (UTC)', () => {
    expect(montar('compra').texto).toContain('17/11/2026 às 22:30')
    expect(montar('seguranca_senha').texto).toContain('17/11/2026 às 22:30')
  })

  it('depósito: valor e método', () => {
    expect(montar('deposito').texto).toContain(`${brl(50_000)} por Pix`)
    expect(montarEmail('deposito', { ...AMOSTRAS.deposito, metodo: 'cartao' }).texto).toContain('no cartão')
    expect(montarEmail('deposito', { ...AMOSTRAS.deposito, metodo: null }).texto).not.toMatch(/por Pix|no cartão/)
  })

  it('envio postado: protocolo e rastreio; sem rastreio não inventa a linha', () => {
    const { assunto, texto } = montar('envio_postado')
    expect(assunto).toBe('Seu envio RO-ENV-0007 foi postado')
    expect(texto).toContain('Código de rastreio: AP123456789BR')
    expect(montarEmail('envio_postado', { ...AMOSTRAS.envio_postado, codigoRastreio: null }).texto).not.toContain('Código de rastreio')
  })

  it('moeda aprovada: os códigos e, quando é o caso, o primeiro mês pago', () => {
    const { assunto, texto } = montar('moeda_aceita')
    expect(assunto).toBe('Aprovada: 2 moedas na custódia')
    expect(texto).toContain('Códigos: RO-000900, RO-000901')
    expect(texto).toContain('O primeiro mês de custódia já está pago.')
    expect(montarEmail('moeda_aceita', { ...AMOSTRAS.moeda_aceita, primeiroMesPago: false }).texto).not.toContain('primeiro mês')
  })

  it('moeda recusada: o motivo', () => {
    const { texto } = montar('moeda_recusada')
    expect(texto).toContain('Motivo: Peso fora da tolerância')
  })

  it('fatura paga: valor, competência e forma de pagamento', () => {
    const { assunto, texto } = montar('fatura_paga')
    expect(assunto).toBe(`Custódia paga: ${brl(600)}`)
    expect(texto).toContain('referente a 11/2026')
    expect(texto).toContain('Forma de pagamento: saldo da conta')
  })

  it('retirada postada: a retirada, a moeda e o rastreio', () => {
    const { texto } = montar('retirada_postada')
    expect(texto).toContain('RO-000900')
    expect(texto).toContain('RET-000007')
    expect(texto).toContain('AP987654321BR')
  })

  it('segurança: todos dizem o que fazer se NÃO foi o cliente', () => {
    for (const tipo of ['seguranca_senha', 'seguranca_email', 'seguranca_pix'] as const) {
      expect(montar(tipo).texto, tipo).toContain('Não foi você?')
      expect(montar(tipo).texto, tipo).toContain('/atendimento')
    }
  })

  it('troca de e-mail avisa que o aviso vai para o endereço anterior', () => {
    expect(montar('seguranca_email').texto).toContain('endereço anterior')
  })

  it('cadastro incompleto: lista o que falta e leva ao cadastro', () => {
    const m = montar('cadastro_incompleto')
    expect(m.texto).toContain('- CPF')
    expect(m.texto).toContain('- Chave Pix para saque')
    expect(m.html.match(/<li /g)).toHaveLength(3)
    expect(m.html).toContain('href="https://realolimpico.com.br/conta"')
    expect(m.tom).toBe('atencao')
  })

  it('boas-vindas: leva ao cadastro', () => {
    expect(montar('boas_vindas').html).toContain('href="https://realolimpico.com.br/conta"')
  })
})

describe('o que a equipe edita vale no lugar do padrão', () => {
  it('assunto e corpo gravados sobrepõem o padrão, com os mesmos campos', () => {
    const m = montarEmail('deposito', AMOSTRAS.deposito, {
      deposito: gravado('deposito', { assunto: 'Caiu! {{valor}}', corpoMd: 'Valor **{{valor}}**{{metodo_texto}}.', tom: 'alerta' }),
    })
    expect(m.assunto).toBe(`Caiu! ${brl(50_000)}`)
    expect(m.texto).toContain(`Valor ${brl(50_000)} por Pix.`)
    expect(m.tom).toBe('alerta')
    expect(m.html).toContain('bgcolor="#d05555"')
  })

  it('o que não foi editado segue no padrão', () => {
    const padrao = montar('deposito')
    const m = montarEmail('deposito', AMOSTRAS.deposito, { deposito: gravado('deposito', { assunto: 'Outro' }) })
    expect(m.titulo).toBe(padrao.titulo)
    expect(m.assunto).toBe('Outro')
  })

  it('o nome do cliente não consegue injetar marcação no e-mail', () => {
    const m = montarEmail('deposito', { ...AMOSTRAS.deposito, nome: '<b>x</b> *y*' })
    expect(m.html).not.toContain('<b>x</b>')
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
})

describe('nada sensível sai por e-mail', () => {
  it('a chave Pix aparece só mascarada, nunca inteira', () => {
    const texto = montar('seguranca_pix').texto
    expect(texto).toContain('terminada em 8909')
    expect(texto).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/)
  })

  it('nenhum link carrega token ou dado do cliente: só o endereço da tela', () => {
    for (const tipo of TODOS) {
      const links = montar(tipo).texto.match(/https?:\/\/[^\s)]+/g) ?? []
      for (const l of links) {
        expect(l, tipo).not.toMatch(/[?&=]|token|senha=|@/i)
      }
    }
  })

  it('sem NEXT_PUBLIC_APP_URL o link cai no endereço local, sem barra duplicada', () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    expect(montar('deposito').html).toContain('http://localhost:3000/mercado')
    process.env.NEXT_PUBLIC_APP_URL = 'https://realolimpico.com.br/'
    expect(montar('deposito').html).toContain('https://realolimpico.com.br/mercado')
    expect(montar('deposito').html).not.toContain('br//mercado')
  })
})
