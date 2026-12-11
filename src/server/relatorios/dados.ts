/* ============================================================================
 * ATENÇÃO — MÓDULO EXCLUSIVO DE SERVIDOR.
 *
 * Monta os relatórios da empresa a partir do banco e do estado. Importa o
 * cliente do banco — carrega a barreira.
 * ==========================================================================*/

import { explicarAjuste } from '@/domain/admin/explicar-ajustes'
import 'server-only'

import { fdate } from '@/domain/dates'
import {
  PARAMETROS_VAZIOS,
  montarDre,
  periodoAnual,
  periodoMensal,
  periodoTrimestral,
  type Dre,
  type LancamentoManual,
  type ParametrosContabeis,
  type Periodo,
} from '@/domain/dre'
import { GENESIS } from '@/domain/hash'
import { ehContaDaAurea, ehContaDoCeo } from '@/domain/isencao'
import { verificarCadeia, type LedgerEntry } from '@/domain/ledger'
import { medianSellPrice } from '@/domain/market'
import { allCoinsFlat, coinStatusDigital, envioDateFor } from '@/domain/selectors'
import { statementTotals, userStatement } from '@/domain/statement'
import { tradeFee } from '@/domain/fees'
import { descreverDadosBancarios } from '@/domain/cadastro'
import type { AppState, Retirada } from '@/domain/types'
import { repositorioRetiradas } from '@/server/shipping/retiradas'
import { bancoConfigurado, executarNoBanco } from '@/server/db/client'
import { listarAuditoria, type EntradaAuditoriaGravada } from '@/server/db/repositories/auditoria'
import {
  carregarParametros,
  garantirCatalogos,
  listarExportacoes,
  listarLancamentosManuais,
  listarLancamentosVigentes,
  listarParametros,
  type LancamentoManualGravado,
  type ParametroGravado,
} from '@/server/db/repositories/contabil'
import { listarLancamentos, saldosPeloLedger, type LedgerEntryGravado } from '@/server/db/repositories/ledger'
import { calcularReceitaDiferida } from '@/domain/competencia'
import {
  listarTodosRecebimentos,
  listarTodosRecebimentosBanco,
  type RecebimentoGateway,
} from '@/server/payments/recebimentos'
import { getState } from '@/server/state'

/* ---------- o formato comum de todo relatório ---------- */

export type Celula = string | number | boolean | null

/**
 * Um relatório é uma tabela: colunas nomeadas e linhas com os mesmos nomes.
 * É o que vira aba de planilha, CSV, JSON e intervalo do Google Sheets. Os
 * nomes de coluna são sem acento e com underline, como nos exportadores
 * existentes — alguém vai ler isto por script.
 *
 * DINHEIRO SAI EM REAIS, com duas casas, porque o destino é gente e contador;
 * quem precisa do inteiro exato tem o banco. A conversão acontece em `reais()`
 * e em nenhum outro lugar deste arquivo.
 */
export interface Relatorio {
  nome: string
  titulo: string
  geradoEm: number
  periodo: string | null
  colunas: string[]
  linhas: Array<Record<string, Celula>>
  observacoes: string[]
}

export const NOMES_RELATORIOS = [
  'dre',
  'analise',
  'ledger',
  'auditoria',
  'extratos',
  'negociacoes',
  'custodia',
  'estoque',
  'contas',
  'lancamentos-manuais',
  'parametros',
  'exportacoes',
  'saques',
  'retiradas',
  'recebimentos-gateway',
  'planos-custodia',
  'receita-diferida',
  'faturas-custodia',
] as const

export type NomeRelatorio = (typeof NOMES_RELATORIOS)[number]

export function ehNomeDeRelatorio(x: string): x is NomeRelatorio {
  return (NOMES_RELATORIOS as readonly string[]).includes(x)
}

export const TITULOS: Record<NomeRelatorio, string> = {
  dre: 'DRE — Demonstração do Resultado',
  analise: 'Análise contábil básica',
  ledger: 'Livro-razão (ledger)',
  auditoria: 'Trilha de auditoria',
  extratos: 'Extratos de todas as contas',
  negociacoes: 'Negociações',
  custodia: 'Cobranças de custódia',
  estoque: 'Auditoria de estoque',
  contas: 'Contas e saldos',
  'lancamentos-manuais': 'Lançamentos manuais',
  parametros: 'Parâmetros contábeis',
  exportacoes: 'Registro de exportações',
  saques: 'Solicitações de saque',
  retiradas: 'Retiradas físicas de custódia',
  'recebimentos-gateway': 'Recebimentos pelo gateway',
  'planos-custodia': 'Planos de custódia',
  'receita-diferida': 'Receita diferida de custódia',
  'faturas-custodia': 'Faturas de custódia',
}

/** Centavos -> reais com duas casas. 28500 -> 285 */
function reais(c: number): number {
  return Math.round(c) / 100
}

function dataHora(ts: number): string {
  const d = new Date(ts)
  return `${fdate(ts)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/* ---------- período ---------- */

export interface ParametrosPeriodo {
  ano?: string | null
  mes?: string | null
  trimestre?: string | null
}

/**
 * Período pedido na consulta: `ano` obrigatório para recortar; `mes` ou
 * `trimestre` refinam. Sem nada, o exercício corrente — é o que o contador
 * quer ver por padrão.
 */
export function periodoDaConsulta(p: ParametrosPeriodo): Periodo {
  const hoje = new Date()
  const ano = clampInt(p.ano, 2000, 2100) ?? hoje.getFullYear()
  const mes = clampInt(p.mes, 1, 12)
  const tri = clampInt(p.trimestre, 1, 4)
  if (mes) return periodoMensal(ano, mes)
  if (tri) return periodoTrimestral(ano, tri)
  return periodoAnual(ano)
}

function clampInt(v: string | null | undefined, min: number, max: number): number | null {
  if (!v) return null
  const n = parseInt(v, 10)
  if (!Number.isInteger(n) || n < min || n > max) return null
  return n
}

/* ---------- as fontes ---------- */

export interface Fontes {
  state: AppState
  ledger: LedgerEntryGravado[]
  auditoria: EntradaAuditoriaGravada[]
  manuaisTodos: LancamentoManualGravado[]
  manuaisVigentes: LancamentoManualGravado[]
  parametros: ParametrosContabeis
  parametrosLista: ParametroGravado[]
  saldosLedger: Record<string, number>
  exportacoes: Array<{ id: number; createdAt: number; relatorio: string; formato: string; destino: string; ator: string; linhas: number; ok: boolean; detalhe: string | null }>
  retiradas: Retirada[]
  recebimentos: RecebimentoGateway[]
  semBanco: boolean
}

/**
 * Lê tudo de uma vez. Sem `POSTGRES_URL` (npm run dev sem banco) o estado vem
 * do blob e as tabelas do M4 não existem: o ledger, a trilha e os catálogos
 * voltam vazios e o relatório diz isso em `observacoes` em vez de falhar.
 */
async function carregarFontes(): Promise<Fontes> {
  const state = await getState()
  const retiradas = await repositorioRetiradas().listarTodas()
  if (!bancoConfigurado()) {
    const recebimentos = await listarTodosRecebimentos()
    return {
      state,
      ledger: [],
      auditoria: [],
      manuaisTodos: [],
      manuaisVigentes: [],
      parametros: PARAMETROS_VAZIOS,
      parametrosLista: [],
      saldosLedger: {},
      exportacoes: [],
      retiradas,
      recebimentos,
      semBanco: true,
    }
  }
  return executarNoBanco(async (tx) => {
    await garantirCatalogos(tx)
    const [ledger, auditoria, manuaisTodos, manuaisVigentes, parametros, parametrosLista, saldosLedger, exportacoes, recebimentos] =
      await Promise.all([
        listarLancamentos(tx),
        listarAuditoria(tx, { limite: 2000 }),
        listarLancamentosManuais(tx),
        listarLancamentosVigentes(tx),
        carregarParametros(tx),
        listarParametros(tx),
        saldosPeloLedger(tx),
        listarExportacoes(tx, 500),
        listarTodosRecebimentosBanco(tx),
      ])
    return { state, ledger, auditoria, manuaisTodos, manuaisVigentes, parametros, parametrosLista, saldosLedger, exportacoes, retiradas, recebimentos, semBanco: false }
  })
}

const SEM_BANCO =
  'Sem POSTGRES_URL neste ambiente: ledger, trilha de auditoria e catálogos contábeis não existem. O estado veio do blob em memória.'

/* ---------- os relatórios ---------- */

function base(nome: NomeRelatorio, fontes: Fontes, periodo: Periodo | null): Relatorio {
  return {
    nome,
    titulo: TITULOS[nome],
    geradoEm: Date.now(),
    periodo: periodo ? periodo.rotulo : null,
    colunas: [],
    linhas: [],
    observacoes: fontes.semBanco ? [SEM_BANCO] : [],
  }
}

function comLinhas(r: Relatorio, linhas: Array<Record<string, Celula>>, colunas: string[]): Relatorio {
  r.colunas = colunas
  r.linhas = linhas
  return r
}

export function montarDreDasFontes(fontes: Fontes, periodo: Periodo): Dre {
  const manuais: LancamentoManual[] = fontes.manuaisVigentes.map((m) => ({
    data: m.data,
    contaCodigo: m.contaCodigo,
    descricao: m.descricao,
    valor: m.valor,
    criadoPor: m.criadoPor,
  }))
  return montarDre({
    ledger: fontes.ledger,
    manuais,
    parametros: fontes.parametros,
    periodo,
    recebimentosGateway: fontes.recebimentos,
    faturasCustodia: fontes.state.faturasCustodia,
    planosCustodia: fontes.state.planosCustodia,
    ajustesExplicados: ajustesExplicadosPelaTrilha(fontes),
  })
}

/** Os `ajuste` do ledger cujo motivo a trilha do painel registra (ver `explicarAjuste`), por hash. */
function ajustesExplicadosPelaTrilha(fontes: Fontes): Set<string> {
  const explicados = new Set<string>()
  for (const l of fontes.ledger) {
    if (l.tipo === 'ajuste' && explicarAjuste(l, fontes.auditoria)) explicados.add(l.hash)
  }
  return explicados
}

function relatorioDre(fontes: Fontes, periodo: Periodo): Relatorio {
  const dre = montarDreDasFontes(fontes, periodo)
  const r = base('dre', fontes, periodo)
  r.observacoes.push(...dre.pendencias)
  r.observacoes.push('Receita de comissões e de custódia lidas do ledger (valores congelados na gravação). Impostos só com alíquota configurada pelo contador.')
  return comLinhas(
    r,
    dre.linhas.map((l) => ({
      Codigo: l.codigo,
      Descricao: l.nivel === 2 ? '    ' + l.descricao : l.descricao,
      Valor: reais(l.valor),
      Nivel: l.nivel,
      Observacao: l.observacao ?? '',
    })),
    ['Codigo', 'Descricao', 'Valor', 'Nivel', 'Observacao'],
  )
}

function relatorioAnalise(fontes: Fontes, periodo: Periodo): Relatorio {
  const dre = montarDreDasFontes(fontes, periodo)
  const a = dre.analise
  const r = base('analise', fontes, periodo)
  const pct = (bp: number | null): Celula => (bp === null ? '' : bp / 100)
  const linhas: Array<Record<string, Celula>> = [
    { Indicador: 'Receita bruta (R$)', Valor: reais(dre.totais.receitaBruta), Detalhe: '' },
    { Indicador: 'Resultado líquido (R$)', Valor: reais(dre.totais.resultadoLiquido), Detalhe: '' },
    { Indicador: 'Margem operacional (%)', Valor: pct(a.margemOperacionalBp), Detalhe: 'resultado operacional / receita bruta' },
    { Indicador: 'Margem líquida (%)', Valor: pct(a.margemLiquidaBp), Detalhe: 'resultado líquido / receita bruta' },
    { Indicador: 'Carga tributária (%)', Valor: pct(a.cargaTributariaBp), Detalhe: 'deduções + IRPJ + CSLL / receita bruta' },
    { Indicador: 'Negociações no período', Valor: a.numNegociacoes, Detalhe: '' },
    { Indicador: 'Volume negociado (R$)', Valor: reais(a.volumeNegociado), Detalhe: 'soma das vendas' },
    { Indicador: 'Comissão média por negociação (R$)', Valor: a.ticketMedioComissao === null ? '' : reais(a.ticketMedioComissao), Detalhe: '' },
    { Indicador: 'Ajustes não explicados (R$)', Valor: reais(a.ajustesNaoExplicados), Detalhe: 'precisa ser zero' },
    { Indicador: 'Ajustes explicados pela trilha (qtd)', Valor: a.ajustesExplicados, Detalhe: 'motivo gravado pela equipe no painel' },
  ]
  for (const t of a.receitaPorTipo) {
    linhas.push({ Indicador: `Comissões — ${t.tipoMoeda} (R$)`, Valor: reais(t.receita), Detalhe: `${t.negociacoes} negociação(ões)` })
  }
  for (const m of a.porMes) {
    linhas.push({ Indicador: `Mês ${m.mes} — comissões (R$)`, Valor: reais(m.comissoes), Detalhe: `custódia ${reais(m.custodia)} · despesas ${reais(m.despesas)}` })
  }
  return comLinhas(r, linhas, ['Indicador', 'Valor', 'Detalhe'])
}

function relatorioLedger(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('ledger', fontes, periodo)
  const cadeia = verificarCadeia(fontes.ledger, GENESIS)
  r.observacoes.push(
    cadeia.ok
      ? `Cadeia de hashes íntegra (${fontes.ledger.length} lançamentos).`
      : `⚠ CADEIA QUEBRADA no lançamento de índice ${cadeia.primeiraQuebra}: ${cadeia.motivo}`,
  )
  const nomes = nomesDe(fontes.state)
  const linhas = fontes.ledger
    .filter((l) => !periodo || (l.createdAt >= periodo.inicio && l.createdAt < periodo.fim))
    .map((l) => ({
      Id: l.id,
      Data: dataHora(l.createdAt),
      Conta: l.userEmail,
      Nome: nomes[l.userEmail] ?? '',
      Tipo: l.tipo,
      Valor: reais(l.valor * l.sinal),
      Saldo_Apos: reais(l.saldoApos),
      Moeda: l.tipoMoeda ?? '',
      Quantidade: l.quantidade ?? '',
      Ref_Interna: l.refInterna ?? '',
      Ref_Externa: l.refExterna ?? '',
      Descricao: l.descricao,
      Hash: l.hash,
      // Última coluna, para não deslocar as que as planilhas já leem. Só os `ajuste` têm motivo na trilha.
      Motivo_Trilha: (l.tipo === 'ajuste' && explicarAjuste(l, fontes.auditoria)) || '',
    }))
  return comLinhas(r, linhas, ['Id', 'Data', 'Conta', 'Nome', 'Tipo', 'Valor', 'Saldo_Apos', 'Moeda', 'Quantidade', 'Ref_Interna', 'Ref_Externa', 'Descricao', 'Hash', 'Motivo_Trilha'])
}

function relatorioAuditoria(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('auditoria', fontes, periodo)
  const linhas = fontes.auditoria
    .filter((a) => !periodo || (a.createdAt >= periodo.inicio && a.createdAt < periodo.fim))
    .map((a) => ({
      Id: a.id,
      Data: dataHora(a.createdAt),
      Ator: a.ator,
      Acao: a.acao,
      Usuarios_Afetados: a.usuariosAfetados.join(', '),
      Operacoes: JSON.stringify((a.detalhes as { operacoes?: unknown }).operacoes ?? {}),
      Lancamentos: Number((a.detalhes as { lancamentos?: number }).lancamentos ?? 0),
      Detalhes: JSON.stringify(a.detalhes),
    }))
  return comLinhas(r, linhas, ['Id', 'Data', 'Ator', 'Acao', 'Usuarios_Afetados', 'Operacoes', 'Lancamentos', 'Detalhes'])
}

function relatorioExtratos(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('extratos', fontes, periodo)
  r.observacoes.push('Uma linha por movimentação de cada conta, no mesmo formato do extrato individual. Leva dados de proprietário: uso interno.')
  const linhas: Array<Record<string, Celula>> = []
  for (const [email, u] of Object.entries(fontes.state.users)) {
    const rows = userStatement(fontes.state, email).filter(
      (l) => !periodo || (l.date >= periodo.inicio && l.date < periodo.fim),
    )
    const tot = statementTotals(rows)
    for (const l of rows) {
      linhas.push({
        Conta: email,
        Nome: u.name,
        Data: l.dateBR,
        Tipo: l.kind,
        Moeda: l.tipoMoeda,
        Descricao: l.descricao,
        Quantidade: l.quantidade ?? '',
        Valor_Unitario: l.valorUnitario === null ? '' : reais(l.valorUnitario),
        Taxa: l.taxa === null ? '' : reais(l.taxa),
        Impacto_Saldo: reais(l.impacto),
        Saldo_Atual: reais(u.balance),
        Variacao_Periodo: reais(tot.variacaoSaldo),
      })
    }
  }
  return comLinhas(r, linhas, ['Conta', 'Nome', 'Data', 'Tipo', 'Moeda', 'Descricao', 'Quantidade', 'Valor_Unitario', 'Taxa', 'Impacto_Saldo', 'Saldo_Atual', 'Variacao_Periodo'])
}

function relatorioNegociacoes(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('negociacoes', fontes, periodo)
  const nomes = nomesDe(fontes.state)
  const linhas = fontes.state.trades
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => !periodo || (t.date >= periodo.inicio && t.date < periodo.fim))
    .map(({ t, i }) => {
      const feeTotal = t.fee ?? ((t.feeComprador ?? 0) + (t.feeVendedor ?? tradeFee(t.price) * t.qty))
      return {
        Ref: `TRADE-${i + 1}`,
        Data: dataHora(t.date),
        Moeda: t.tipoMoeda,
        Quantidade: t.qty,
        Preco_Unitario: reais(t.price),
        Valor_Bruto: reais(t.price * t.qty),
        Comissao: t.fee === undefined ? '' : reais(t.fee),
        Comissao_Comprador: t.feeComprador === undefined ? '' : reais(t.feeComprador),
        Comissao_Vendedor: t.feeVendedor === undefined ? '' : reais(t.feeVendedor),
        Comissao_Total: feeTotal === undefined ? '' : reais(feeTotal),
        Comprador: t.buyer,
        Nome_Comprador: nomes[t.buyer] ?? '',
        Vendedor: t.seller,
        Nome_Vendedor: nomes[t.seller] ?? '',
      }
    })
  if (fontes.state.trades.some((t) => t.fee === undefined)) {
    r.observacoes.push('Negociações sem comissão gravada vêm do blob (sem banco); o valor congelado só existe em aurea.trades.')
  }
  return comLinhas(r, linhas, ['Ref', 'Data', 'Moeda', 'Quantidade', 'Preco_Unitario', 'Valor_Bruto', 'Comissao', 'Comissao_Comprador', 'Comissao_Vendedor', 'Comissao_Total', 'Comprador', 'Nome_Comprador', 'Vendedor', 'Nome_Vendedor'])
}

function relatorioCustodia(fontes: Fontes): Relatorio {
  const r = base('custodia', fontes, null)
  r.observacoes.push('Uma linha por fatura do ciclo mensal de custódia, a R$ 2,00 por moeda por mês (D-3).')
  // Até 11/09/2026 este relatório lia `custodyCharges` — uma cobrança única por
  // conta, com a coluna chamada `Valor_Anual` e valor da tabela de faixas. As
  // três coisas saíram junto com o mecanismo antigo.
  const linhas = (fontes.state.faturasCustodia ?? []).map((f) => ({
    Conta: f.userEmail,
    Nome: fontes.state.users[f.userEmail]?.name ?? '',
    Competencia: f.competencia,
    Moedas: f.quantidadeMoedas,
    Valor_Mensal: reais(f.valorCents),
    Data_Emissao: dataHora(f.dataEmissao),
    Data_Vencimento: dataHora(f.dataVencimento),
    Data_Pagamento: f.dataPagamento ? dataHora(f.dataPagamento) : '',
    Forma_Pagamento: f.formaPagamento ?? '',
    Status: f.status,
  }))
  return comLinhas(r, linhas, [
    'Conta',
    'Nome',
    'Competencia',
    'Moedas',
    'Valor_Mensal',
    'Data_Emissao',
    'Data_Vencimento',
    'Data_Pagamento',
    'Forma_Pagamento',
    'Status',
  ])
}

function relatorioEstoque(fontes: Fontes): Relatorio {
  const r = base('estoque', fontes, null)
  r.observacoes.push('Inventário completo com proprietário e valor estimado — versão interna da auditoria pública, que não leva dono.')
  const s = fontes.state
  const medianas: Record<string, number | null> = {}
  const linhas = allCoinsFlat(s).map(({ owner, ownerName, coin }) => {
    if (!(coin.tipoMoeda in medianas)) medianas[coin.tipoMoeda] = medianSellPrice(s, coin.tipoMoeda)
    return {
      Codigo_Moeda: coin.id,
      Tipo_Moeda: coin.tipoMoeda,
      Ano: coin.ano,
      Proprietario: owner,
      Nome: ownerName,
      Status_Fisico: coin.statusFisico,
      Status_Digital: coinStatusDigital(s, coin),
      Data_Envio: envioDateFor(s, coin),
      Data_Entrada: coin.entrada,
      Recibo: coin.recibo.codigo,
      Recibo_Status: coin.recibo.status,
      Valor_Estimado: reais(coin.valorEstimado),
      Valor_Mercado: medianas[coin.tipoMoeda] === null ? '' : reais(medianas[coin.tipoMoeda] as number),
      Protocolo: coin.protocolo,
    }
  })
  return comLinhas(r, linhas, ['Codigo_Moeda', 'Tipo_Moeda', 'Ano', 'Proprietario', 'Nome', 'Status_Fisico', 'Status_Digital', 'Data_Envio', 'Data_Entrada', 'Recibo', 'Recibo_Status', 'Valor_Estimado', 'Valor_Mercado', 'Protocolo'])
}

function relatorioContas(fontes: Fontes): Relatorio {
  const r = base('contas', fontes, null)
  r.observacoes.push('Saldo_Ledger é a soma do livro-razão; Diferenca precisa ser zero em toda conta.')
  const s = fontes.state
  // A soma da coluna Saldo passa do "Saldo dos clientes" do painel exatamente pelo saldo das contas da própria empresa
  // (Áurea e CEO), que ficam de fora de lá. Dizer isso aqui evita o mesmo susto de 11/12/2026.
  for (const [email, u] of Object.entries(s.users)) {
    const de = ehContaDaAurea(email) ? 'a da própria Áurea' : ehContaDoCeo(email) ? 'a do CEO' : null
    if (!de) continue
    r.observacoes.push(
      `A conta "${u.name}" (${de}, saldo R$ ${reais(u.balance).toFixed(2).replace('.', ',')}) está nesta lista, mas não entra no "Saldo dos clientes" do painel: o dinheiro dela é da empresa, não de terceiros.`,
    )
  }
  const linhas = Object.entries(s.users).map(([email, u]) => {
    const peloLedger = fontes.saldosLedger[email]
    return {
      Conta: email,
      Nome: u.name,
      Saldo: reais(u.balance),
      Saldo_Ledger: peloLedger === undefined ? '' : reais(peloLedger),
      Diferenca: peloLedger === undefined ? '' : reais(u.balance - peloLedger),
      Moedas: u.coins.length,
      Ofertas_Venda: s.sellOffers.filter((o) => o.seller === email).length,
      Ordens_Compra: s.buyOrders.filter((b) => b.buyer === email).reduce((n, b) => n + b.qty, 0),
      Ultimo_Acesso: u.lastAccess ? dataHora(u.lastAccess) : '',
    }
  })
  return comLinhas(r, linhas, ['Conta', 'Nome', 'Saldo', 'Saldo_Ledger', 'Diferenca', 'Moedas', 'Ofertas_Venda', 'Ordens_Compra', 'Ultimo_Acesso'])
}

function relatorioLancamentosManuais(fontes: Fontes): Relatorio {
  const r = base('lancamentos-manuais', fontes, null)
  const estornados = new Set(fontes.manuaisTodos.filter((l) => l.estornaId !== null).map((l) => l.estornaId))
  const linhas = fontes.manuaisTodos.map((l) => ({
    Id: l.id,
    Data: fdate(l.data),
    Conta_Codigo: l.contaCodigo,
    Descricao: l.descricao,
    Valor: reais(l.valor),
    Criado_Por: l.criadoPor,
    Criado_Em: dataHora(l.createdAt),
    Estorna_Id: l.estornaId ?? '',
    Situacao: l.estornaId !== null ? 'estorno' : estornados.has(l.id) ? 'estornado' : 'vigente',
  }))
  return comLinhas(r, linhas, ['Id', 'Data', 'Conta_Codigo', 'Descricao', 'Valor', 'Criado_Por', 'Criado_Em', 'Estorna_Id', 'Situacao'])
}

function relatorioParametros(fontes: Fontes): Relatorio {
  const r = base('parametros', fontes, null)
  r.observacoes.push('Valores em pontos-base (3200 = 32%) ou centavos. Nulo = não configurado: a DRE zera a linha e declara a pendência.')
  const linhas = fontes.parametrosLista.map((p) => ({
    Chave: p.chave,
    Rotulo: p.rotulo,
    Unidade: p.unidade,
    Valor: p.valor ?? '',
    Valor_Legivel: p.valor === null ? 'não configurado' : p.unidade === 'bp' ? `${p.valor / 100}%` : `R$ ${reais(p.valor)}`,
    Atualizado_Em: p.atualizadoEm ? dataHora(p.atualizadoEm) : '',
    Atualizado_Por: p.atualizadoPor ?? '',
    Descricao: p.descricao,
  }))
  return comLinhas(r, linhas, ['Chave', 'Rotulo', 'Unidade', 'Valor', 'Valor_Legivel', 'Atualizado_Em', 'Atualizado_Por', 'Descricao'])
}

function relatorioExportacoes(fontes: Fontes): Relatorio {
  const r = base('exportacoes', fontes, null)
  const linhas = fontes.exportacoes.map((e) => ({
    Id: e.id,
    Data: dataHora(e.createdAt),
    Relatorio: e.relatorio,
    Formato: e.formato,
    Destino: e.destino,
    Ator: e.ator,
    Linhas: e.linhas,
    Ok: e.ok,
    Detalhe: e.detalhe ?? '',
  }))
  return comLinhas(r, linhas, ['Id', 'Data', 'Relatorio', 'Formato', 'Destino', 'Ator', 'Linhas', 'Ok', 'Detalhe'])
}

function relatorioSaques(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('saques', fontes, periodo)
  const nomes = nomesDe(fontes.state)
  const todosSaques = fontes.state.saques ?? []
  const saques = todosSaques.filter((s) => {
    if (!periodo) return true
    return s.criadoEm >= periodo.inicio && s.criadoEm < periodo.fim
  })

  const linhas = saques.map((s) => ({
    Id: s.id,
    Data_Solicitacao: dataHora(s.criadoEm),
    Email_Usuario: s.userEmail,
    Nome_Usuario: nomes[s.userEmail] ?? s.userEmail,
    Valor_Total: reais(s.valorTotal),
    Taxa: reais(s.taxa),
    Valor_Liquido: reais(s.valorLiquido),
    Forma_Recebimento: descreverDadosBancarios(s.dadosBancarios),
    Status: s.status,
    Previsao_Pagamento: fdate(s.previsaoPagamentoEm),
    Data_Pagamento: s.pagoEm ? dataHora(s.pagoEm) : '',
    Comprovante_Ref: s.comprovanteRef ?? '',
    Motivo_Falha: s.motivoFalha ?? '',
  }))

  return comLinhas(r, linhas, [
    'Id',
    'Data_Solicitacao',
    'Email_Usuario',
    'Nome_Usuario',
    'Valor_Total',
    'Taxa',
    'Valor_Liquido',
    'Forma_Recebimento',
    'Status',
    'Previsao_Pagamento',
    'Data_Pagamento',
    'Comprovante_Ref',
    'Motivo_Falha',
  ])
}

function relatorioRetiradas(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('retiradas', fontes, periodo)
  const todas = fontes.retiradas
  const filtradas = periodo
    ? todas.filter((x) => x.solicitadoEm >= periodo.inicio && x.solicitadoEm < periodo.fim)
    : todas
  const linhas = filtradas.map((ret) => ({
    Id: ret.id,
    Coin_Id: ret.coinId,
    Recibo_Codigo: ret.reciboCodigo,
    User_Email: ret.userEmail,
    Modalidade: ret.modalidade,
    Status: ret.status,
    Valor_Taxa: reais(ret.valorTaxaCents),
    Destinatario_Nome: ret.endereco.nome,
    Destinatario_Cidade: ret.endereco.cidade,
    Destinatario_UF: ret.endereco.uf,
    Destinatario_CEP: ret.endereco.cep,
    Solicitado_Em: dataHora(ret.solicitadoEm),
    Pago_Em: ret.pagoEm ? dataHora(ret.pagoEm) : '',
    Data_Limite_D30: dataHora(ret.dataLimiteD30),
    Codigo_Rastreio: ret.codigoRastreio ?? '',
  }))
  return comLinhas(r, linhas, [
    'Id',
    'Coin_Id',
    'Recibo_Codigo',
    'User_Email',
    'Modalidade',
    'Status',
    'Valor_Taxa',
    'Destinatario_Nome',
    'Destinatario_Cidade',
    'Destinatario_UF',
    'Destinatario_CEP',
    'Solicitado_Em',
    'Pago_Em',
    'Data_Limite_D30',
    'Codigo_Rastreio',
  ])
}

function relatorioRecebimentosGateway(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('recebimentos-gateway', fontes, periodo)
  r.observacoes.push('Registro individual de cada pagamento recebido pelo Mercado Pago, com segregação de tarifa e valor líquido.')
  const todos = fontes.recebimentos
  const filtrados = periodo
    ? todos.filter((rec) => rec.aprovadoEm >= periodo.inicio && rec.aprovadoEm < periodo.fim)
    : todos
  const agora = Date.now()
  const linhas = filtrados.map((rec) => ({
    Data: dataHora(rec.aprovadoEm),
    Tipo: rec.tipoOperacao,
    Conta: rec.userEmail,
    Metodo: rec.metodo,
    Parcelas: rec.parcelas,
    Bruto: reais(rec.valorBruto),
    Tarifa: reais(rec.tarifaGateway),
    Liquido: reais(rec.valorLiquido),
    Liberacao_Prevista: rec.liberacaoPrevista ? dataHora(rec.liberacaoPrevista) : '',
    Situacao: !rec.liberacaoPrevista || agora >= rec.liberacaoPrevista ? 'liberado' : 'a receber',
    Competencia: rec.competencia,
  }))
  return comLinhas(r, linhas, [
    'Data',
    'Tipo',
    'Conta',
    'Metodo',
    'Parcelas',
    'Bruto',
    'Tarifa',
    'Liquido',
    'Liberacao_Prevista',
    'Situacao',
    'Competencia',
  ])
}

function relatorioPlanosCustodia(fontes: Fontes): Relatorio {
  const r = base('planos-custodia', fontes, null)
  r.observacoes.push('Planos de custódia contratados (mensais e anuais).')
  const planos = fontes.state.planosCustodia ?? []
  const linhas = planos.map((p) => ({
    Plano: p.id,
    Conta: p.userEmail,
    Modalidade: p.modalidade,
    Moedas: p.quantidadeContratada,
    Valor: reais(p.valorTotalCents),
    Inicio: p.inicioCompetencia,
    Pago_Ate: p.pagoAteCompetencia ?? '',
    Situacao: p.status,
    Forma: p.formaPagamento ?? '',
  }))
  return comLinhas(r, linhas, [
    'Plano',
    'Conta',
    'Modalidade',
    'Moedas',
    'Valor',
    'Inicio',
    'Pago_Ate',
    'Situacao',
    'Forma',
  ])
}

function relatorioReceitaDiferida(fontes: Fontes): Relatorio {
  const r = base('receita-diferida', fontes, null)
  r.observacoes.push('Demonstrativo de apropriação futura dos planos de custódia (receita diferida).')
  // Desde 20/09/2026 há um prazo só, e o anual difere receita por 12 meses. A
  // coluna se chamava `Plano_Anual` e passou a `Plano` + `Modalidade`: mantê-la com o
  // nome antigo carregando outro prazo seria o tipo de rótulo que o contador lê
  // errado uma vez e nunca mais confia.
  const planos = fontes.state.planosCustodia ?? []
  const linhas = planos.map((p) => {
    const dif = calcularReceitaDiferida(p)
    return {
      Plano: p.id,
      Modalidade: p.modalidade,
      Valor_Pago: reais(dif.valorPago),
      Ja_Apropriado: reais(dif.jaApropriado),
      A_Apropriar: reais(dif.aApropriar),
      Meses_Restantes: dif.mesesRestantes,
    }
  })
  return comLinhas(r, linhas, [
    'Plano',
    'Modalidade',
    'Valor_Pago',
    'Ja_Apropriado',
    'A_Apropriar',
    'Meses_Restantes',
  ])
}

function relatorioFaturasCustodia(fontes: Fontes, periodo: Periodo | null): Relatorio {
  const r = base('faturas-custodia', fontes, periodo)
  r.observacoes.push('Registro de faturas de custódia emitidas (ciclo mensal, contratação e renovação).')
  const todas = fontes.state.faturasCustodia ?? []
  const filtradas = periodo
    ? todas.filter((f) => f.dataEmissao >= periodo.inicio && f.dataEmissao < periodo.fim)
    : todas
  const linhas = filtradas.map((f) => ({
    Fatura: f.id,
    Conta: f.userEmail,
    Competencia: f.competencia,
    Origem: f.origem ?? 'ciclo_mensal',
    Moedas: f.quantidadeMoedas,
    Valor: reais(f.valorCents),
    Vencimento: dataHora(f.dataVencimento),
    Situacao: f.status,
    Forma: f.formaPagamento ?? '',
    Pagamento: f.dataPagamento ? dataHora(f.dataPagamento) : '',
  }))
  return comLinhas(r, linhas, [
    'Fatura',
    'Conta',
    'Competencia',
    'Origem',
    'Moedas',
    'Valor',
    'Vencimento',
    'Situacao',
    'Forma',
    'Pagamento',
  ])
}

function nomesDe(state: AppState): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [e, u] of Object.entries(state.users)) out[e] = u.name
  return out
}

/* ---------- a porta de entrada ---------- */

export interface OpcoesRelatorio extends ParametrosPeriodo {
  /** Relatórios sem recorte natural (ledger, auditoria) só recortam se `recortar` for true. */
  recortar?: boolean
}

export async function gerarRelatorio(nome: NomeRelatorio, opcoes: OpcoesRelatorio = {}): Promise<Relatorio> {
  const fontes = await carregarFontes()
  return montarRelatorio(nome, fontes, opcoes)
}

/** Todos de uma vez, para a pasta de trabalho completa e para o Google Sheets. */
export async function gerarTodosRelatorios(opcoes: OpcoesRelatorio = {}): Promise<Relatorio[]> {
  const fontes = await carregarFontes()
  return NOMES_RELATORIOS.map((nome) => montarRelatorio(nome, fontes, opcoes))
}

export function montarRelatorio(nome: NomeRelatorio, fontes: Fontes, opcoes: OpcoesRelatorio = {}): Relatorio {
  const periodo = periodoDaConsulta(opcoes)
  const recorte = opcoes.recortar ? periodo : null
  switch (nome) {
    case 'dre':
      return relatorioDre(fontes, periodo)
    case 'analise':
      return relatorioAnalise(fontes, periodo)
    case 'ledger':
      return relatorioLedger(fontes, recorte)
    case 'auditoria':
      return relatorioAuditoria(fontes, recorte)
    case 'extratos':
      return relatorioExtratos(fontes, recorte)
    case 'negociacoes':
      return relatorioNegociacoes(fontes, recorte)
    case 'custodia':
      return relatorioCustodia(fontes)
    case 'estoque':
      return relatorioEstoque(fontes)
    case 'contas':
      return relatorioContas(fontes)
    case 'lancamentos-manuais':
      return relatorioLancamentosManuais(fontes)
    case 'parametros':
      return relatorioParametros(fontes)
    case 'exportacoes':
      return relatorioExportacoes(fontes)
    case 'saques':
      return relatorioSaques(fontes, recorte)
    case 'retiradas':
      return relatorioRetiradas(fontes, recorte)
    case 'recebimentos-gateway':
      return relatorioRecebimentosGateway(fontes, recorte)
    case 'planos-custodia':
      return relatorioPlanosCustodia(fontes)
    case 'receita-diferida':
      return relatorioReceitaDiferida(fontes)
    case 'faturas-custodia':
      return relatorioFaturasCustodia(fontes, recorte)
  }
}

/** A DRE estruturada (para a tela), com os parâmetros e os lançamentos que a alimentam. */
export async function dreCompleta(opcoes: ParametrosPeriodo = {}): Promise<{
  dre: Dre
  parametros: ParametroGravado[]
  lancamentos: LancamentoManualGravado[]
  ledger: LedgerEntry[]
  cadeiaOk: boolean
  semBanco: boolean
}> {
  const fontes = await carregarFontes()
  const periodo = periodoDaConsulta(opcoes)
  return {
    dre: montarDreDasFontes(fontes, periodo),
    parametros: fontes.parametrosLista,
    lancamentos: fontes.manuaisTodos,
    ledger: fontes.ledger,
    cadeiaOk: verificarCadeia(fontes.ledger, GENESIS).ok,
    semBanco: fontes.semBanco,
  }
}
