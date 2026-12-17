import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

import type { AppState, FaturaCustodia } from '@/domain/types'

let estadoSimulado: AppState

vi.mock('@/server/state', () => ({
  mutateState: vi.fn(async (fn: (s: AppState) => unknown) => {
    const result = await fn(estadoSimulado)
    return { result, state: estadoSimulado }
  }),
  getState: vi.fn(async () => estadoSimulado),
}))

import { faturaBloqueia } from '@/domain/custody'

import { pagarFaturaCustodiaComSaldo, processarCicloFaturamento } from './faturamento'

/** 10/09/2026, 09:00 em Brasília — o dia em que as moedas do cenário foram aceitas. */
const AGORA = Date.UTC(2026, 8, 10, 12)
const DIA = 86_400_000

describe('server/custodia/faturamento', () => {
  beforeEach(() => {
    estadoSimulado = {
      users: {
        'com_saldo@teste.com': {
          name: 'Cliente Com Saldo',
          balance: 10_000, // R$ 100,00
          coins: [
            {
              id: 'RO-000001',
              tipoMoeda: 'Entrega da Bandeira Olímpica',
              ano: 2024,
              entrada: '10/09/2026',
              statusFisico: 'Armazenado',
              statusDigital: 'Validado',
              valorEstimado: 250000,
              protocolo: 'RO-ENV-0001',
              recibo: { codigo: 'REC-000001', hash: 'h1', dataEmissao: '01/01/2026', status: 'Ativo' },
            },
            {
              id: 'RO-000002',
              tipoMoeda: 'Entrega da Bandeira Olímpica',
              ano: 2024,
              entrada: '10/09/2026',
              statusFisico: 'Armazenado',
              statusDigital: 'Validado',
              valorEstimado: 250000,
              protocolo: 'RO-ENV-0001',
              recibo: { codigo: 'REC-000002', hash: 'h2', dataEmissao: '01/01/2026', status: 'Ativo' },
            },
          ],
        },
        'sem_saldo@teste.com': {
          name: 'Cliente Sem Saldo',
          balance: 100, // R$ 1,00 (menor que R$ 2,00)
          coins: [
            {
              id: 'RO-000003',
              tipoMoeda: 'Entrega da Bandeira Olímpica',
              ano: 2024,
              entrada: '10/09/2026',
              statusFisico: 'Armazenado',
              statusDigital: 'Validado',
              valorEstimado: 250000,
              protocolo: 'RO-ENV-0001',
              recibo: { codigo: 'REC-000003', hash: 'h3', dataEmissao: '01/01/2026', status: 'Ativo' },
            },
          ],
        },
        'sem_moeda@teste.com': {
          name: 'Cliente Sem Moeda',
          balance: 50_000,
          coins: [],
        },
      },
      sellOffers: [],
      buyOrders: [],
      trades: [],
      envios: [],
      seq: { coin: 3, envio: 1 },
      deposits: [],
      analises: [],
      saques: [],
      faturasCustodia: [],
      planosCustodia: [],
    }
  })

  it('debita automaticamente saldo se disponível e emite fatura paga', async () => {
    const rel = await processarCicloFaturamento(AGORA)

    expect(rel.competencia).toBe('2026-09')
    expect(rel.faturasGeradas).toBe(2)
    expect(rel.faturasLiquidadasComSaldo).toBe(1)
    expect(rel.faturasPendentes).toBe(1)

    // Cliente com saldo: 2 moedas = R$ 4,00 (400 cents)
    const userComSaldo = estadoSimulado.users['com_saldo@teste.com']
    expect(userComSaldo.balance).toBe(10_000 - 400) // 9600
    // Desde a E8 o ciclo não grava user.inadimplente: essa coluna é só a marca manual do painel.
    expect(userComSaldo.inadimplente).toBeFalsy()

    const faturaComSaldo = estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'com_saldo@teste.com')
    expect(faturaComSaldo).toBeDefined()
    expect(faturaComSaldo?.status).toBe('paga')
    expect(faturaComSaldo?.formaPagamento).toBe('saldo')
    expect(faturaComSaldo?.valorCents).toBe(400)

    // Cliente sem saldo: 1 moeda = R$ 2,00 (200 cents), saldo permanece 100
    const userSemSaldo = estadoSimulado.users['sem_saldo@teste.com']
    expect(userSemSaldo.balance).toBe(100)
    expect(userSemSaldo.inadimplente).toBeFalsy() // o ciclo não grava a coluna (E8)

    const faturaSemSaldo = estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'sem_saldo@teste.com')
    expect(faturaSemSaldo).toBeDefined()
    expect(faturaSemSaldo?.status).toBe('pendente')
    expect(faturaSemSaldo?.formaPagamento).toBeNull()
    expect(faturaSemSaldo?.valorCents).toBe(200)

    // Cliente sem moeda não ganha fatura
    const faturaSemMoeda = estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'sem_moeda@teste.com')
    expect(faturaSemMoeda).toBeUndefined()
  })

  // 26/10/2026: uma transação por conta. De 21/10 a 26/10 a recusa de UMA fatura pelo banco desfez a
  // cobrança de todas, porque a passada era uma transação só.
  it('a falha ao gravar uma conta não impede a cobrança das outras, e fica no relatório', async () => {
    const { mutateState } = await import('@/server/state')
    vi.mocked(mutateState).mockImplementationOnce(async () => {
      throw new Error('duplicate key value violates unique constraint "faturas_ciclo_uniq"')
    })

    const rel = await processarCicloFaturamento(AGORA)

    expect(rel.falhas).toEqual(['com_saldo@teste.com: duplicate key value violates unique constraint "faturas_ciclo_uniq"'])
    expect(estadoSimulado.users['com_saldo@teste.com'].balance).toBe(10_000)
    expect(estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'com_saldo@teste.com')).toBeUndefined()
    // A conta seguinte foi cobrada normalmente.
    expect(estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'sem_saldo@teste.com')?.status).toBe('pendente')
    expect(rel.faturasGeradas).toBe(1)
    expect(rel.totalProcessados).toBe(3)
  })

  // 17/12/2026: o Rogério creditou R$ 20,00 a clientes com a fatura de dezembro pendente e nada foi cobrado, porque o
  // débito automático só acontecia na emissão.
  describe('fatura que já estava em aberto é paga quando o saldo passa a cobrir (17/12/2026)', () => {
    const emAberto = (id: string, email: string, valorCents: number, emissao: number, extra: Partial<FaturaCustodia> = {}): FaturaCustodia => ({
      id,
      userEmail: email,
      competencia: '2026-09',
      quantidadeMoedas: valorCents / 200,
      moedaIds: [],
      valorCents,
      status: 'pendente',
      dataEmissao: emissao,
      dataVencimento: emissao + 30 * DIA,
      dataPagamento: null,
      formaPagamento: null,
      paymentIntentId: null,
      ...extra,
    })

    it('paga com o saldo a fatura pendente de uma conta que recebeu crédito depois', async () => {
      estadoSimulado.users['sem_saldo@teste.com'].balance = 2_000
      estadoSimulado.users['sem_saldo@teste.com'].coins = []
      estadoSimulado.faturasCustodia = [emAberto('FAT-A', 'sem_saldo@teste.com', 1_000, AGORA - 2 * DIA)]

      const rel = await processarCicloFaturamento(AGORA)

      const fatura = estadoSimulado.faturasCustodia[0]
      expect(fatura.status).toBe('paga')
      expect(fatura.formaPagamento).toBe('saldo')
      expect(estadoSimulado.users['sem_saldo@teste.com'].balance).toBe(1_000)
      expect(rel.faturasLiquidadasComSaldo).toBeGreaterThanOrEqual(1)
    })

    it('paga da mais antiga para a mais nova e para quando o saldo não cobre a próxima', async () => {
      estadoSimulado.users['sem_saldo@teste.com'].balance = 1_200
      estadoSimulado.users['sem_saldo@teste.com'].coins = []
      estadoSimulado.faturasCustodia = [
        emAberto('FAT-NOVA', 'sem_saldo@teste.com', 800, AGORA - 1 * DIA),
        emAberto('FAT-ANTIGA', 'sem_saldo@teste.com', 800, AGORA - 5 * DIA),
      ]

      await processarCicloFaturamento(AGORA)

      const porId = (id: string) => estadoSimulado.faturasCustodia?.find((f) => f.id === id)
      expect(porId('FAT-ANTIGA')?.status).toBe('paga')
      expect(porId('FAT-NOVA')?.status).toBe('pendente')
      expect(estadoSimulado.users['sem_saldo@teste.com'].balance).toBe(400)
    })

    it('não toca na fatura com cobrança em andamento no gateway nem na de quem continua sem saldo', async () => {
      estadoSimulado.users['sem_saldo@teste.com'].balance = 5_000
      estadoSimulado.users['sem_saldo@teste.com'].coins = []
      estadoSimulado.users['com_saldo@teste.com'].balance = 100
      estadoSimulado.users['com_saldo@teste.com'].coins = []
      estadoSimulado.faturasCustodia = [
        emAberto('FAT-PIX', 'sem_saldo@teste.com', 600, AGORA - 3 * DIA, { paymentIntentId: 'INT-1' }),
        emAberto('FAT-POBRE', 'com_saldo@teste.com', 600, AGORA - 3 * DIA),
      ]

      await processarCicloFaturamento(AGORA)

      expect(estadoSimulado.faturasCustodia[0].status).toBe('pendente')
      expect(estadoSimulado.faturasCustodia[1].status).toBe('pendente')
      expect(estadoSimulado.users['sem_saldo@teste.com'].balance).toBe(5_000)
      expect(estadoSimulado.users['com_saldo@teste.com'].balance).toBe(100)
    })

    it('é idempotente: a segunda passada não cobra de novo', async () => {
      estadoSimulado.users['sem_saldo@teste.com'].balance = 2_000
      estadoSimulado.users['sem_saldo@teste.com'].coins = []
      estadoSimulado.faturasCustodia = [emAberto('FAT-A', 'sem_saldo@teste.com', 1_000, AGORA - 2 * DIA)]

      await processarCicloFaturamento(AGORA)
      await processarCicloFaturamento(AGORA)

      expect(estadoSimulado.users['sem_saldo@teste.com'].balance).toBe(1_000)
    })
  })

  it('passada sem problema devolve a lista de falhas vazia', async () => {
    expect((await processarCicloFaturamento(AGORA)).falhas).toEqual([])
  })

  it('é idempotente para a mesma competência', async () => {
    await processarCicloFaturamento(AGORA)
    const totalFaturas1 = estadoSimulado.faturasCustodia?.length

    const rel2 = await processarCicloFaturamento(AGORA)
    const totalFaturas2 = estadoSimulado.faturasCustodia?.length

    expect(rel2.faturasGeradas).toBe(0)
    expect(totalFaturas1).toBe(totalFaturas2)
  })

  it('marca fatura como atrasada e usuário como inadimplente quando passa da data de tolerância', async () => {
    // 1. Gera a fatura do primeiro ciclo
    await processarCicloFaturamento(AGORA)
    const fatura = estadoSimulado.faturasCustodia?.find((f) => f.userEmail === 'sem_saldo@teste.com')
    expect(fatura?.status).toBe('pendente')

    // 2. Roda o ciclo depois do vencimento, que é o próximo aniversário da moeda
    //    (10/10). O bloqueio ainda espera mais um dia de carência.
    const aposVencimento = AGORA + 32 * DIA
    const rel = await processarCicloFaturamento(aposVencimento)

    expect(fatura?.status).toBe('atrasada')
    // A fatura vencida NÃO grava mais a coluna (E8) — quem lê calcula a partir das faturas —, mas o
    // contador do relatório continua somando as duas origens.
    expect(estadoSimulado.users['sem_saldo@teste.com'].inadimplente).toBeFalsy()
    expect(rel.usuariosInadimplentes).toBe(1)
  })

  it('permite o usuário pagar fatura pendente com saldo posterior e preserva a marca manual', async () => {
    // Fatura atrasada existente
    const agora = 1726000000000
    const faturaAtrasada: FaturaCustodia = {
      id: 'FAT-2026-08-sem_saldo',
      userEmail: 'sem_saldo@teste.com',
      competencia: '2026-08',
      quantidadeMoedas: 1,
      moedaIds: ['RO-000003'],
      valorCents: 200,
      status: 'atrasada',
      dataEmissao: agora - 20 * 86400000,
      dataVencimento: agora - 10 * 86400000,
      dataPagamento: null,
      formaPagamento: null,
      paymentIntentId: null,
    }
    estadoSimulado.faturasCustodia = [faturaAtrasada]
    estadoSimulado.users['sem_saldo@teste.com'].inadimplente = true

    // Adiciona saldo para pagar
    estadoSimulado.users['sem_saldo@teste.com'].balance = 5_000

    const res = await pagarFaturaCustodiaComSaldo('FAT-2026-08-sem_saldo', 'sem_saldo@teste.com')
    expect(res.ok).toBe(true)
    expect(estadoSimulado.users['sem_saldo@teste.com'].balance).toBe(4_800)
    expect(faturaAtrasada.status).toBe('paga')
    expect(faturaAtrasada.formaPagamento).toBe('saldo')
    // A marca posta à mão no setup continua lá: pagar fatura não apaga marca da equipe (E8).
    // A inadimplência POR FATURA sumiu sozinha, porque a fatura está paga.
    expect(estadoSimulado.users['sem_saldo@teste.com'].inadimplente).toBe(true)
  })

  it('recusa pagamento com saldo se o usuário não possuir saldo suficiente', async () => {
    const faturaPendente: FaturaCustodia = {
      id: 'FAT-2026-09-sem_saldo',
      userEmail: 'sem_saldo@teste.com',
      competencia: '2026-09',
      quantidadeMoedas: 1,
      moedaIds: ['RO-000003'],
      valorCents: 200,
      status: 'pendente',
      dataEmissao: 1000,
      dataVencimento: 2000,
      dataPagamento: null,
      formaPagamento: null,
      paymentIntentId: null,
    }
    estadoSimulado.faturasCustodia = [faturaPendente]
    estadoSimulado.users['sem_saldo@teste.com'].balance = 50 // insuficiente

    const res = await pagarFaturaCustodiaComSaldo('FAT-2026-09-sem_saldo', 'sem_saldo@teste.com')
    expect(res.ok).toBe(false)
    expect(res.error).toMatch(/Saldo insuficiente/)
    expect(faturaPendente.status).toBe('pendente')
  })

  it('a fatura de contratação ligada à moeda cobre o 1º ciclo dela; a outra moeda do acervo é cobrada', async () => {
    // com_saldo@teste.com tem 2 moedas, aceitas em 10/09. O pagamento antecipado do envio foi ligado só à
    // RO-000001 no aceite, com o primeiro ciclo dela (10/09 a 09/10 23:59).
    estadoSimulado.planosCustodia = [
      {
        id: 'PLC-000001',
        userEmail: 'com_saldo@teste.com',
        protocoloEnvio: 'RO-ENV-0001',
        modalidade: 'mensal',
        quantidadeContratada: 1,
        moedaIds: ['RO-000001'],
        valorPorMoedaCents: 200,
        valorTotalCents: 200,
        parcelasMax: 1,
        inicioCompetencia: '2026-09',
        pagoAteCompetencia: '2026-09',
        status: 'vigente',
        formaPagamento: 'saldo',
        paymentIntentRef: null,
        assinaturaId: null,
        estornadoCents: 0,
        criadoEm: AGORA,
        atualizadoEm: AGORA,
      },
    ]
    estadoSimulado.faturasCustodia = [
      {
        id: 'FAT-2026-09-com_saldo-CONTRATACAO',
        userEmail: 'com_saldo@teste.com',
        competencia: '2026-09',
        quantidadeMoedas: 1,
        moedaIds: ['RO-000001'],
        valorCents: 200,
        status: 'paga',
        dataEmissao: AGORA - DIA,
        dataVencimento: Date.UTC(2026, 9, 10, 3),
        coberturaAte: Date.UTC(2026, 9, 10, 3) - 1,
        dataPagamento: AGORA - DIA,
        formaPagamento: 'saldo',
        paymentIntentId: null,
        planoId: 'PLC-000001',
        origem: 'contratacao',
      },
    ]

    await processarCicloFaturamento(AGORA)

    const faturasComSaldo = estadoSimulado.faturasCustodia!.filter((f) => f.userEmail === 'com_saldo@teste.com')
    expect(faturasComSaldo).toHaveLength(2)

    const faturaCiclo = faturasComSaldo.find((f) => f.origem === 'ciclo_mensal')
    expect(faturaCiclo).toBeDefined()
    expect(faturaCiclo?.quantidadeMoedas).toBe(1)
    expect(faturaCiclo?.moedaIds).toEqual(['RO-000002'])
    expect(faturaCiclo?.valorCents).toBe(200)
    expect(faturaCiclo?.status).toBe('paga') // debitada com saldo
  })

  it('plano sozinho NÃO evita a cobrança do ciclo: sem fatura paga, o aniversário cobra (03/11/2026)', async () => {
    // Até 03/11 um plano "pago até 2027-08" cobria as moedas por mês do calendário. Plano não cobre mais nada.
    estadoSimulado.planosCustodia = [
      {
        id: 'PLC-000002',
        userEmail: 'com_saldo@teste.com',
        protocoloEnvio: 'RO-ENV-0001',
        modalidade: 'mensal',
        quantidadeContratada: 2,
        moedaIds: ['RO-000001','RO-000002'],
        valorPorMoedaCents: 200,
        valorTotalCents: 400,
        parcelasMax: 1,
        inicioCompetencia: '2026-09',
        pagoAteCompetencia: '2027-08',
        status: 'vigente',
        formaPagamento: 'saldo',
        paymentIntentRef: null,
        assinaturaId: null,
        estornadoCents: 0,
        criadoEm: AGORA,
        atualizadoEm: AGORA,
      },
    ]

    await processarCicloFaturamento(Date.UTC(2026, 9, 15, 12))

    const faturaComSaldo = estadoSimulado.faturasCustodia?.find(
      (f) => f.userEmail === 'com_saldo@teste.com' && f.competencia === '2026-10',
    )
    expect(faturaComSaldo).toMatchObject({ moedaIds: ['RO-000001', 'RO-000002'], origem: 'ciclo_mensal' })
  })

  it('NÃO EXISTE RENOVAÇÃO NO DIA 1º: em 01/11 o cron não emite nada para quem tem o ciclo pago (03/11/2026)', async () => {
    // O caso do Sidnei e do Rogério: plano "pago até 2026-10", moedas com o ciclo pago até depois de 01/11.
    // Em 01/11/2026 o cron antigo emitiu uma "renovação do plano" — e debitou a do Rogério do saldo.
    estadoSimulado.planosCustodia = [
      {
        id: 'PLC-000003',
        userEmail: 'com_saldo@teste.com',
        protocoloEnvio: 'RO-ENV-0001',
        modalidade: 'mensal',
        quantidadeContratada: 2,
        moedaIds: ['RO-000001','RO-000002'],
        valorPorMoedaCents: 200,
        valorTotalCents: 400,
        parcelasMax: 1,
        inicioCompetencia: '2026-09',
        pagoAteCompetencia: '2026-10',
        status: 'vigente',
        formaPagamento: 'saldo',
        paymentIntentRef: null,
        assinaturaId: null,
        estornadoCents: 0,
        criadoEm: AGORA,
        atualizadoEm: AGORA,
      },
    ]
    estadoSimulado.faturasCustodia = [
      {
        id: 'FAT-CICLO-OUT',
        userEmail: 'com_saldo@teste.com',
        competencia: '2026-10',
        quantidadeMoedas: 2,
        moedaIds: ['RO-000001', 'RO-000002'],
        valorCents: 400,
        status: 'paga',
        dataEmissao: Date.UTC(2026, 9, 10, 8),
        dataVencimento: Date.UTC(2026, 10, 10, 3),
        coberturaAte: Date.UTC(2026, 10, 10, 3) - 1,
        dataPagamento: Date.UTC(2026, 9, 10, 8),
        formaPagamento: 'saldo',
        paymentIntentId: null,
        planoId: null,
        origem: 'ciclo_mensal',
      },
    ]
    const saldoInicial = estadoSimulado.users['com_saldo@teste.com'].balance

    const rel = await processarCicloFaturamento(Date.UTC(2026, 10, 1, 8, 13))

    expect(estadoSimulado.faturasCustodia!.some((f) => f.origem === 'renovacao_anual')).toBe(false)
    expect(estadoSimulado.faturasCustodia!.filter((f) => f.userEmail === 'com_saldo@teste.com')).toHaveLength(1)
    expect(estadoSimulado.users['com_saldo@teste.com'].balance).toBe(saldoInicial)
    expect(rel.faturasGeradas).toBe(1) // só a da conta sem_saldo, cuja moeda nunca foi paga
  })

  describe('o ciclo é de cada moeda, não do mês-calendário (02/10/2026)', () => {
    // Aceita em 21/09, paga a guarda na entrada: é o caso do Rogério, que pagou em 25/09 e foi
    // cobrado de novo em 01/10.
    const ACEITE = '21/09/2026'
    const PAGA_NA_ENTRADA: FaturaCustodia = {
      id: 'FAT-2026-09-sem_saldo-ENT',
      userEmail: 'sem_saldo@teste.com',
      competencia: '2026-09',
      quantidadeMoedas: 1,
      moedaIds: ['RO-000003'],
      valorCents: 200,
      status: 'paga',
      dataEmissao: Date.UTC(2026, 8, 21, 12),
      dataVencimento: Date.UTC(2026, 9, 21, 3),
      dataPagamento: Date.UTC(2026, 8, 21, 12),
      formaPagamento: 'saldo',
      paymentIntentId: null,
      origem: 'entrada_no_acervo',
      coberturaAte: Date.UTC(2026, 9, 21, 3) - 1,
    }

    beforeEach(() => {
      estadoSimulado.users['sem_saldo@teste.com'].coins[0]!.entrada = ACEITE
      estadoSimulado.users['com_saldo@teste.com'].coins = []
      estadoSimulado.faturasCustodia = [{ ...PAGA_NA_ENTRADA }]
    })

    it('não cobra no dia 1º: quem pagou em 21/09 não é cobrado em 01/10', async () => {
      const rel = await processarCicloFaturamento(Date.UTC(2026, 9, 1, 8, 2))

      expect(rel.faturasGeradas).toBe(0)
      expect(estadoSimulado.faturasCustodia!).toHaveLength(1)
    })

    it('cobra no aniversário: 21/10, com vencimento em 21/11 e cobertura até 20/11', async () => {
      const aniversario = Date.UTC(2026, 9, 21, 8) // 05:00 em Brasília, o horário do cron
      const rel = await processarCicloFaturamento(aniversario)

      expect(rel.faturasGeradas).toBe(1)
      const nova = estadoSimulado.faturasCustodia!.find((f) => f.id !== PAGA_NA_ENTRADA.id)!
      expect(nova.competencia).toBe('2026-10')
      expect(nova.origem).toBe('ciclo_mensal')
      expect(nova.moedaIds).toEqual(['RO-000003'])
      expect(nova.status).toBe('pendente') // sem saldo
      expect(nova.dataVencimento).toBe(Date.UTC(2026, 10, 21, 3)) // 21/11, 00:00 de Brasília
      expect(nova.coberturaAte).toBe(Date.UTC(2026, 10, 21, 3) - 1) // até 20/11, 23:59

      // idempotente: a segunda passada do mesmo dia não encontra nada
      expect((await processarCicloFaturamento(aniversario + 3_600_000)).faturasGeradas).toBe(0)
    })

    it('só trava a moeda depois das 23:59 do dia do vencimento', async () => {
      await processarCicloFaturamento(Date.UTC(2026, 9, 21, 8))
      const nova = estadoSimulado.faturasCustodia!.find((f) => f.id !== PAGA_NA_ENTRADA.id)!

      const fimDoDia = Date.UTC(2026, 10, 22, 2, 59) // 21/11, 23:59 em Brasília
      const viradaDoDia = Date.UTC(2026, 10, 22, 3, 1) // 22/11, 00:01 em Brasília
      expect(faturaBloqueia(nova, fimDoDia)).toBe(false)
      expect(faturaBloqueia(nova, viradaDoDia)).toBe(true)
    })

    it('moedas aceitas em dias diferentes viram faturas diferentes, cada uma no seu dia', async () => {
      const u = estadoSimulado.users['sem_saldo@teste.com']
      u.coins.push({ ...u.coins[0]!, id: 'RO-000004', entrada: '28/09/2026' })
      estadoSimulado.faturasCustodia!.push({
        ...PAGA_NA_ENTRADA,
        id: 'FAT-2026-09-sem_saldo-ENT-2',
        moedaIds: ['RO-000004'],
        // aceita em 28/09: o primeiro ciclo dela vai até 27/10, 23:59
        dataVencimento: Date.UTC(2026, 9, 28, 3),
        coberturaAte: Date.UTC(2026, 9, 28, 3) - 1,
      })

      // 21/10: vence só a moeda de 21/09
      await processarCicloFaturamento(Date.UTC(2026, 9, 21, 8))
      let abertas = estadoSimulado.faturasCustodia!.filter((f) => f.status === 'pendente')
      expect(abertas.map((f) => f.moedaIds)).toEqual([['RO-000003']])

      // 28/10: vence a outra, em fatura própria, na mesma competência
      await processarCicloFaturamento(Date.UTC(2026, 9, 28, 8))
      abertas = estadoSimulado.faturasCustodia!.filter((f) => f.status === 'pendente')
      expect(abertas.map((f) => f.moedaIds)).toEqual([['RO-000003'], ['RO-000004']])
      expect(new Set(abertas.map((f) => f.competencia))).toEqual(new Set(['2026-10']))
    })
  })
})
