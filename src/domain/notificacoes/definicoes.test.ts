import { describe, expect, it } from 'vitest'

import { DEFINICOES, definicaoDe } from './definicoes'
import { layoutDoEmail } from './layout'
import { canalAtivo, foiEditado, renderizar, textoVigente } from './renderizar'
import { camposCitados } from './texto'
import type { ChaveDeNotificacao, ModeloGravado } from './tipos'

const SITE = 'https://realolimpico.com.br'

/** As palavras que o jurídico proibiu (CLAUDE.md, "Restrições de marca"). */
const PROIBIDAS = /\b(token|tokens|nft|cripto\w*|ativos? digitais?|investimentos?|investir|rentabilidade)\b/i

const TODAS: ChaveDeNotificacao[] = [
  'compra', 'venda', 'compra_automatica', 'venda_automatica', 'deposito', 'fatura_paga', 'saque_pedido', 'saque_pago',
  'saque_recusado', 'envio_postado', 'envio_recebido', 'moeda_aceita', 'moeda_recusada', 'retirada_postada',
  'seguranca_senha', 'seguranca_email', 'seguranca_pix', 'redefinir_senha', 'link_de_acesso', 'boas_vindas', 'cadastro_incompleto',
]

function gravado(extra: Partial<ModeloGravado>): ModeloGravado {
  return {
    chave: 'compra', ativoEmail: null, ativoApp: null, assunto: null, preheader: null, titulo: null, corpoMd: null,
    botaoRotulo: null, botaoUrl: null, tom: null, atualizadoEm: 0, atualizadoPor: 'teste', ...extra,
  }
}

describe('o catálogo', () => {
  it('tem as 21 notificações, sem repetir chave', () => {
    expect(DEFINICOES.map((d) => d.chave).sort()).toEqual([...TODAS].sort())
    expect(new Set(DEFINICOES.map((d) => d.chave)).size).toBe(21)
  })

  it.each(DEFINICOES.map((d) => [d.chave, d] as const))('%s: todo campo citado no texto existe e tem exemplo', (_chave, d) => {
    const conhecidos = new Set(d.campos.map((c) => c.chave))
    const citados = new Set<string>()
    for (const texto of [d.padrao.assunto, d.padrao.preheader, d.padrao.titulo, d.padrao.corpoMd, d.padrao.botaoRotulo, d.padrao.botaoUrl]) {
      for (const c of camposCitados(texto)) citados.add(c)
    }
    for (const c of citados) expect(conhecidos.has(c), `campo {{${c}}} não declarado em ${d.chave}`).toBe(true)
    for (const c of d.campos) expect(d.exemplo[c.chave], `exemplo de ${c.chave} em ${d.chave}`).toBeTypeOf('string')
  })

  it.each(DEFINICOES.map((d) => [d.chave, d] as const))('%s: renderiza sem sobrar {{campo}} e sem palavra proibida', (_chave, d) => {
    const r = renderizar(d, textoVigente(d), d.exemplo, SITE)
    for (const parte of [r.assunto, r.preheader, r.titulo, r.corpoMd, r.texto, r.html]) {
      expect(parte).not.toMatch(/\{\{/)
      expect(parte).not.toMatch(PROIBIDAS)
    }
    expect(r.assunto.length).toBeGreaterThan(5)
    expect(r.assunto.length).toBeLessThanOrEqual(90)
    expect(r.resumo.length).toBeGreaterThan(10)
    expect(r.html).toContain('Real Olímpico')
    expect(r.html).toContain('68.071.452/0001-06')
  })

  it.each(DEFINICOES.map((d) => [d.chave, d] as const))('%s: botão e links só apontam para endereço válido', (_chave, d) => {
    const r = renderizar(d, textoVigente(d), d.exemplo, SITE)
    if (d.padrao.botaoRotulo) {
      expect(r.botao, 'o botão deveria existir').not.toBeNull()
      expect(r.botao?.url).toMatch(/^https?:\/\//)
    }
    for (const href of r.html.matchAll(/href="([^"]*)"/g)) expect(href[1]).toMatch(/^(https?:\/\/|mailto:)/)
    expect(d.destinoNoApp.startsWith('/')).toBe(true)
  })

  it('só os modelos de e-mail de segurança antigo ficam fora do sino', () => {
    const semApp = DEFINICOES.filter((d) => !d.canais.includes('app')).map((d) => d.chave).sort()
    expect(semApp).toEqual(['link_de_acesso', 'redefinir_senha', 'seguranca_email'])
  })

  it('dinheiro, segurança e acesso são travados; envios, boas-vindas e cadastro não', () => {
    const travadas = DEFINICOES.filter((d) => d.travada).map((d) => d.chave)
    for (const k of ['compra', 'venda', 'deposito', 'saque_pedido', 'saque_pago', 'seguranca_senha', 'seguranca_pix', 'redefinir_senha']) {
      expect(travadas).toContain(k)
    }
    for (const k of ['envio_postado', 'fatura_paga', 'boas_vindas', 'cadastro_incompleto', 'moeda_aceita']) {
      expect(travadas).not.toContain(k)
    }
    for (const d of DEFINICOES) expect(Boolean(d.travada) === Boolean(d.motivoDaTrava)).toBe(true)
  })
})

describe('texto vigente e interruptores', () => {
  const compra = definicaoDe('compra')!
  const envio = definicaoDe('envio_postado')!

  it('sem gravação vale o padrão; com gravação, a coluna preenchida vence só no que mudou', () => {
    expect(textoVigente(compra).assunto).toBe(compra.padrao.assunto)
    const v = textoVigente(compra, gravado({ assunto: 'Novo assunto', tom: 'alerta' }))
    expect(v.assunto).toBe('Novo assunto')
    expect(v.titulo).toBe(compra.padrao.titulo)
    expect(v.tom).toBe('alerta')
  })

  it('foiEditado só acusa o que difere do padrão', () => {
    expect(foiEditado(compra, null)).toBe(false)
    expect(foiEditado(compra, gravado({ assunto: compra.padrao.assunto }))).toBe(false)
    expect(foiEditado(compra, gravado({ assunto: 'Outro' }))).toBe(true)
  })

  it('modelo travado não desliga; o resto respeita o interruptor; canal que não existe nunca liga', () => {
    expect(canalAtivo(compra, gravado({ ativoEmail: false }), 'email')).toBe(true)
    expect(canalAtivo(envio, gravado({ ativoEmail: false }), 'email')).toBe(false)
    expect(canalAtivo(envio, gravado({ ativoEmail: false }), 'app')).toBe(true)
    expect(canalAtivo(envio, null, 'email')).toBe(true)
    expect(canalAtivo(definicaoDe('seguranca_email')!, null, 'app')).toBe(false)
  })
})

describe('a moldura travada', () => {
  const entrada = {
    titulo: 'Título <b>x</b>', preheader: 'pré', tom: 'sucesso' as const, corpoHtml: '<p>miolo</p>',
    botao: { rotulo: 'Clique "aqui"', url: 'https://x.com/?a=1&b=2' }, rodape: 'opcional' as const, site: SITE,
  }

  it('leva a marca, o emblema oficial, a razão social e o botão', () => {
    const html = layoutDoEmail(entrada)
    expect(html).toContain(`${SITE}/brand/logo-real-olimpico-emblema.png`)
    expect(html).toContain('#081226')
    expect(html).toContain('#c9a24b')
    expect(html).toContain('AUREA CUSTODIA LTDA')
    expect(html).toContain('href="https://x.com/?a=1&amp;b=2"')
    expect(html).toContain('Clique &quot;aqui&quot;')
  })

  it('escapa o título e a cor da barra segue o tom', () => {
    const html = layoutDoEmail(entrada)
    expect(html).toContain('Título &lt;b&gt;x&lt;/b&gt;')
    expect(html).toContain('bgcolor="#3fae6a"')
    expect(layoutDoEmail({ ...entrada, tom: 'alerta' })).toContain('bgcolor="#d05555"')
  })

  it('rodapés: o opcional ensina a escolher avisos; o da conta e o do cadastro levam ao atendimento', () => {
    expect(layoutDoEmail(entrada)).toContain('/conta/configuracoes')
    expect(layoutDoEmail({ ...entrada, rodape: 'conta' })).toContain('/atendimento')
    expect(layoutDoEmail({ ...entrada, rodape: 'cadastro' })).toContain('criou uma conta')
    expect(layoutDoEmail({ ...entrada, botao: null })).not.toContain('border-radius:8px')
  })
})

describe('os textos mais sensíveis', () => {
  it('o do cadastro incompleto nomeia o que falta e promete só o que o sistema cumpre', () => {
    const d = definicaoDe('cadastro_incompleto')!
    const r = renderizar(d, textoVigente(d), d.exemplo, SITE)
    expect(r.corpoMd).toContain('- CPF')
    expect(r.html.match(/<li /g)?.length).toBe(4)
    expect(r.corpoMd).toContain('não custa nada')
    expect(r.botao?.url).toBe(`${SITE}/conta`)
  })

  it('a compra mostra a nota de custódia só quando ela existe', () => {
    const d = definicaoDe('compra')!
    const com = renderizar(d, textoVigente(d), d.exemplo, SITE)
    const sem = renderizar(d, textoVigente(d), { ...d.exemplo, nota_custodia: '' }, SITE)
    expect(com.texto).toContain('primeiro mês de custódia')
    expect(sem.texto).not.toContain('primeiro mês de custódia')
  })

  it('um nome malicioso não vira marcação no e-mail', () => {
    const d = definicaoDe('venda')!
    const r = renderizar(d, textoVigente(d), { ...d.exemplo, nome: '<img src=x onerror=alert(1)> **mau**' }, SITE)
    expect(r.html).not.toContain('<img src=x')
    expect(r.html).not.toContain('<strong>mau</strong>')
  })
})
