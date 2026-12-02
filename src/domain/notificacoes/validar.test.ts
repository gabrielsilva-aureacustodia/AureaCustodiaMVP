import { describe, expect, it } from 'vitest'

import { definicaoDe } from './definicoes'
import { textoVigente } from './renderizar'
import { diferencaDoPadrao, LIMITES, validarRascunho } from './validar'

const def = definicaoDe('compra')!
const bom = () => ({ ...textoVigente(def) })

describe('validarRascunho', () => {
  it('o padrão de cada modelo é válido', async () => {
    const { DEFINICOES } = await import('./definicoes')
    for (const d of DEFINICOES) expect(validarRascunho(d, textoVigente(d)), d.chave).toEqual([])
  })

  it('campo desconhecido vira erro com o nome e a lista dos que existem', () => {
    const erros = validarRascunho(def, { ...bom(), corpoMd: 'Olá {{valro}}' })
    expect(erros).toHaveLength(1)
    expect(erros[0]).toContain('{{valro}}')
    expect(erros[0]).toContain('{{total}}')
  })

  it('{{site}} é aceito em qualquer modelo', () => {
    expect(validarRascunho(def, { ...bom(), corpoMd: '[veja]({{site}}/conta)' })).toEqual([])
  })

  it('palavra que o jurídico proibiu é barrada onde estiver', () => {
    expect(validarRascunho(def, { ...bom(), assunto: 'Seu token chegou' })[0]).toContain('token')
    expect(validarRascunho(def, { ...bom(), corpoMd: 'Bom investimento!' })[0]).toContain('investimento')
    expect(validarRascunho(def, { ...bom(), titulo: 'Seu NFT' })[0]).toContain('NFT')
    expect(validarRascunho(def, { ...bom(), botaoRotulo: 'Ver cripto' }).join(' ')).toContain('cripto')
  })

  it('vazio, quebra de linha e tamanho', () => {
    expect(validarRascunho(def, { ...bom(), assunto: '  ' })).toContain('O assunto não pode ficar vazio.')
    expect(validarRascunho(def, { ...bom(), titulo: 'a\nb' })).toContain('O título precisa caber numa linha só.')
    expect(validarRascunho(def, { ...bom(), corpoMd: 'x'.repeat(LIMITES.corpoMd + 1) }).join(' ')).toContain('passa de')
  })

  it('o botão precisa de texto e endereço juntos, e só de endereço seguro', () => {
    expect(validarRascunho(def, { ...bom(), botaoRotulo: '', botaoUrl: '/mercado' })).toContain('O botão precisa de texto E de endereço — ou de nenhum dos dois.')
    expect(validarRascunho(def, { ...bom(), botaoRotulo: '', botaoUrl: '' })).toEqual([])
    expect(validarRascunho(def, { ...bom(), botaoUrl: 'javascript:alert(1)' }).join(' ')).toContain('deve começar com')
    expect(validarRascunho(def, { ...bom(), botaoUrl: '//mau.com' }).join(' ')).toContain('deve começar com')
    for (const ok of ['/mercado', 'https://x.com/a', 'mailto:a@b.com', '{{site}}/conta']) {
      expect(validarRascunho(def, { ...bom(), botaoUrl: ok }), ok).toEqual([])
    }
  })

  it('tom inválido e entrada malformada não lançam', () => {
    expect(validarRascunho(def, { ...bom(), tom: 'roxo' as never })).toContain('O tom escolhido não existe.')
    expect(validarRascunho(def, { assunto: 1 } as never)[0]).toContain('faltando')
  })
})

describe('diferencaDoPadrao', () => {
  it('campo igual ao padrão vira null; o que mudou fica', () => {
    const d = diferencaDoPadrao(def, { ...bom(), assunto: 'Outro', tom: 'alerta' })
    expect(d).toMatchObject({ assunto: 'Outro', titulo: null, corpoMd: null, botaoRotulo: null, tom: 'alerta' })
    expect(Object.values(diferencaDoPadrao(def, bom())).every((v) => v === null)).toBe(true)
  })
})
