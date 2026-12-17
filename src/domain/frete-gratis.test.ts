/**
 * Frete grátis no 1º envio, até 31/12/2026 — a regra pura (src/domain/frete-gratis.ts).
 *
 * O que as Server Actions fazem com ela está em src/server/actions/frete-envio.test.ts; aqui se prova só a decisão:
 * quem tem direito, por que não, e qual número vira o custo da Áurea.
 */

import { describe, expect, it } from 'vitest'

import {
  FRETE_GRATIS_ATE,
  REGRA_FRETE_GRATIS,
  direitoAoFreteGratis,
  freteComPatrocinio,
  podeAnunciarFreteGratis,
  resumoDoFretePatrocinado,
} from '@/domain/frete-gratis'
import type { Envio, FreteEnvio } from '@/domain/types'

const EMAIL = 'cliente@exemplo.com.br'
const OUTRO = 'outro@exemplo.com.br'
const AGORA = Date.UTC(2026, 11, 17, 15) // 17/12/2026, 12:00 em Brasília

function envio(parciais: Partial<Envio> = {}): Envio {
  return {
    protocolo: 'RO-ENV-0001',
    userEmail: EMAIL,
    tipoMoeda: 'Entrega da Bandeira Olímpica',
    ano: 2016,
    quantidade: 1,
    codigoRastreio: null,
    dataPostagem: null,
    dataRecebimento: null,
    etapaAtual: 'Protocolo gerado',
    createdAt: AGORA,
    codigosAtivosGerados: [],
    origem: 'envio_postal',
    ...parciais,
  }
}

function frete(parciais: Partial<FreteEnvio> = {}): FreteEnvio {
  return {
    modalidade: 'PAC',
    codigoServico: '03301',
    valorCents: 2_514,
    valorContratoCents: 2_114,
    acrescimoCents: 400,
    valorDeclaradoCents: 30_000,
    prazoDiasUteis: 5,
    cotadoEm: AGORA,
    status: 'cotado',
    ...parciais,
  }
}

const direito = (envios: Envio[], quando = AGORA, protocolo = 'RO-ENV-0001') => direitoAoFreteGratis({ envios }, EMAIL, protocolo, quando)

describe('direitoAoFreteGratis', () => {
  it('cliente sem outro envio, dentro do prazo: tem direito', () => {
    expect(direito([envio()])).toEqual({ elegivel: true, motivo: 'ok' })
  })

  it('o prazo termina às 23:59:59,999 de 31/12/2026 (Brasília)', () => {
    expect(FRETE_GRATIS_ATE).toBe(Date.UTC(2027, 0, 1, 2, 59, 59, 999))
    expect(direito([envio()], FRETE_GRATIS_ATE).elegivel).toBe(true)
    expect(direito([envio()], FRETE_GRATIS_ATE + 1)).toEqual({ elegivel: false, motivo: 'fora_do_prazo' })
  })

  it('envio de outro cliente, inexistente ou já postado não é elegível', () => {
    expect(direitoAoFreteGratis({ envios: [envio({ userEmail: OUTRO })] }, EMAIL, 'RO-ENV-0001', AGORA).motivo).toBe('envio_nao_elegivel')
    expect(direito([envio()], AGORA, 'RO-ENV-9999').motivo).toBe('envio_nao_elegivel')
    expect(direito([envio({ dataPostagem: AGORA })]).motivo).toBe('envio_nao_elegivel')
    expect(direito([envio({ desconsideradoEm: AGORA })]).motivo).toBe('envio_nao_elegivel')
    expect(direito([envio({ canceladoEm: AGORA })]).motivo).toBe('envio_nao_elegivel')
  })

  it('só quem NUNCA enviou: outro envio postado, adiante de "Protocolo gerado" ou com frete pago tira o direito', () => {
    expect(direito([envio(), envio({ protocolo: 'B', dataPostagem: AGORA })]).motivo).toBe('ja_enviou')
    expect(direito([envio(), envio({ protocolo: 'B', etapaAtual: 'Recibo emitido' })]).motivo).toBe('ja_enviou')
    expect(direito([envio(), envio({ protocolo: 'B', frete: frete({ status: 'pago' }) })]).motivo).toBe('ja_enviou')
    expect(
      direito([envio(), envio({ protocolo: 'B', prePostagem: { id: 'PRI', codigoObjeto: 'AP1BR', codigoServico: '03301', criadaEm: AGORA, prazoPostagem: null } })]).motivo,
    ).toBe('ja_enviou')
  })

  it('envio que expirou sem postar, cadastro da equipe e envio de outro cliente NÃO tiram o direito', () => {
    expect(direito([envio(), envio({ protocolo: 'B', desconsideradoEm: AGORA, frete: frete({ status: 'estornado' }) })]).elegivel).toBe(true)
    expect(direito([envio(), envio({ protocolo: 'B', canceladoEm: AGORA })]).elegivel).toBe(true)
    expect(direito([envio(), envio({ protocolo: 'B', origem: 'cadastro_sem_envio', etapaAtual: 'Recibo emitido' })]).elegivel).toBe(true)
    expect(direito([envio(), envio({ protocolo: 'B', userEmail: OUTRO, dataPostagem: AGORA })]).elegivel).toBe(true)
  })

  it('um benefício por vez: outro protocolo com frete patrocinado pago, ou com cobrança aberta, ocupa o direito', () => {
    const patrocinado = (status: FreteEnvio['status'], extra: Partial<FreteEnvio> = {}) =>
      frete({ status, valorCents: 0, patrocinio: { custoCents: 2_114, concedidoEm: AGORA, regra: REGRA_FRETE_GRATIS }, ...extra })
    // Pago: a etiqueta ainda está viva e a moeda não foi postada — já conta como "ja_enviou" pelo frete pago.
    expect(direito([envio(), envio({ protocolo: 'B', frete: patrocinado('pago') })]).elegivel).toBe(false)
    // Cotado com Pix aberto: ocupa o benefício.
    expect(direito([envio(), envio({ protocolo: 'B', frete: patrocinado('cotado', { paymentIntentRef: 'FRT-1' }) })]).motivo).toBe('beneficio_em_uso')
    // Cotado sem cobrança aberta: só cotação, não ocupa.
    expect(direito([envio(), envio({ protocolo: 'B', frete: patrocinado('cotado') })]).elegivel).toBe(true)
  })
})

describe('podeAnunciarFreteGratis', () => {
  it('anuncia a quem nunca enviou, dentro do prazo, e para depois', () => {
    expect(podeAnunciarFreteGratis({ envios: [] }, EMAIL, AGORA)).toBe(true)
    expect(podeAnunciarFreteGratis({ envios: [envio({ dataPostagem: AGORA })] }, EMAIL, AGORA)).toBe(false)
    expect(podeAnunciarFreteGratis({ envios: [] }, EMAIL, FRETE_GRATIS_ATE + 1)).toBe(false)
  })
})

describe('freteComPatrocinio', () => {
  const ok = { elegivel: true, motivo: 'ok' } as const

  it('zera o que o cliente paga e guarda o preço PURO do contrato como custo da Áurea, sem o acréscimo de R$ 4,00', () => {
    const f = freteComPatrocinio(frete(), ok, AGORA)
    expect(f).toMatchObject({
      valorCents: 0,
      valorContratoCents: 2_114,
      acrescimoCents: 0,
      patrocinio: { custoCents: 2_114, concedidoEm: AGORA, regra: REGRA_FRETE_GRATIS },
    })
  })

  it('frete cotado antes da frente K (sem valorContratoCents): o contrato era o próprio valor', () => {
    const f = freteComPatrocinio(frete({ valorCents: 2_114, valorContratoCents: undefined, acrescimoCents: undefined }), ok, AGORA)
    expect(f.patrocinio?.custoCents).toBe(2_114)
  })

  it('sem direito, devolve o mesmo frete', () => {
    const original = frete()
    expect(freteComPatrocinio(original, { elegivel: false, motivo: 'ja_enviou' }, AGORA)).toBe(original)
  })
})

describe('resumoDoFretePatrocinado', () => {
  it('soma só o frete patrocinado PAGO: cotado e estornado não valem', () => {
    const patro = (status: FreteEnvio['status'], custo: number) =>
      frete({ status, valorCents: 0, patrocinio: { custoCents: custo, concedidoEm: AGORA, regra: REGRA_FRETE_GRATIS } })
    const r = resumoDoFretePatrocinado([
      envio({ protocolo: 'A', frete: patro('pago', 2_114) }),
      envio({ protocolo: 'B', frete: patro('pago', 3_159) }),
      envio({ protocolo: 'C', frete: patro('cotado', 9_999) }),
      envio({ protocolo: 'D', frete: patro('estornado', 9_999) }),
      envio({ protocolo: 'E', frete: frete({ status: 'pago' }) }),
    ])
    expect(r).toEqual({ envios: 2, custoCents: 5_273 })
  })
})
