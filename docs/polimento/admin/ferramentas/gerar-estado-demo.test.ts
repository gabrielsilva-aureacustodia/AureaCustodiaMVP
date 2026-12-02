/**
 * Gera o estado de DEMONSTRAÇÃO do servidor de teste do admin (sem banco): o `seedState()` do
 * próprio projeto (sete contas, acervo e negociações) mais quatro pedidos de saque em situações
 * diferentes, para a fila de saques ter linhas. Não é teste do projeto — o `vitest.config.mts`
 * só inclui `src/**`; este arquivo roda só pela config de `ferramentas/vitest.demo.mts`.
 *
 * Saída: o caminho em DEMO_SAIDA (JSON do AppState), lido por `preload-estado-demo.mjs`.
 */

import { writeFileSync } from 'node:fs'

import { it } from 'vitest'

import { seedState } from '@/domain/seed'
import type { Saque } from '@/domain/types'

const DIA = 86_400_000

it('gera o estado de demonstração', () => {
  const s = seedState()
  const agora = Date.now()
  const contas = Object.keys(s.users)
  const saque = (i: number, email: string, liquido: number, status: Saque['status'], diasAtras: number, extra: Partial<Saque> = {}): Saque => ({
    id: `SAQ-DEMO-${String(i).padStart(3, '0')}`,
    userEmail: email,
    valorTotal: liquido + 500,
    taxa: 500,
    valorLiquido: liquido,
    dadosBancarios: { chavePix: `${email}`, tipoChavePix: 'email' } as Saque['dadosBancarios'],
    status,
    criadoEm: agora - diasAtras * DIA,
    previsaoPagamentoEm: agora - diasAtras * DIA + 3 * DIA,
    atualizadoEm: agora - diasAtras * DIA,
    ...extra,
  })
  s.saques = [
    saque(1, contas[2] ?? contas[0]!, 125_000, 'solicitado', 5),
    saque(2, contas[3] ?? contas[0]!, 48_000, 'solicitado', 1),
    saque(3, contas[4] ?? contas[0]!, 210_000, 'em_processamento', 2, { canal: 'mercadopago', payoutId: 'POP-DEMO', aprovadoPor: 'gabrielsilva@testeaurea.com.br', aprovadoEm: agora - DIA }),
    saque(4, contas[5] ?? contas[0]!, 30_000, 'pago', 9, { canal: 'manual', comprovanteRef: 'E-DEMO-123', pagoEm: agora - 7 * DIA }),
  ]
  writeFileSync(process.env.DEMO_SAIDA ?? 'estado-demo.json', JSON.stringify(s))
})
