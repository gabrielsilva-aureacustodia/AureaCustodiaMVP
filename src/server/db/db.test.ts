/**
 * Testes de integração da camada de banco — contra um Postgres DE VERDADE.
 *
 * O `server-only` do CD-04 impedia testar qualquer coisa de src/server/ (RA-04).
 * A saída foi separar o que carrega segredo (client.ts, o único com a barreira)
 * do que orquestra (estado.ts, repositórios, diff), e parametrizar a
 * orquestração pelo `Executor`. Aqui o executor vem do PGlite — o Postgres
 * compilado para WebAssembly, rodando dentro do processo do Vitest, sem
 * Docker, sem instalação, sem rede. É Postgres mesmo: a migration é a mesma
 * SQL que vai para o Supabase, com schema, chaves estrangeiras, CHECKs e RLS.
 *
 * O que o PGlite NÃO prova: a fila de escrita sob concorrência real. Ele é
 * uma conexão só, e enfileira transações concorrentes por construção — os
 * testes "simultâneos" abaixo exercitam o caminho da recusa (a segunda
 * transação enxerga o commit da primeira), mas quem prova o `FOR UPDATE`
 * com duas conexões é o mesmo conjunto rodando contra um banco real:
 *
 *   AUREA_DB_TEST_URL="postgresql://..." npm test
 *
 * Com a variável definida, a suíte roda também contra esse banco, num schema
 * descartável `aurea_test` que ela mesma cria e apaga no fim. Sem a variável,
 * esse bloco é pulado.
 */

import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { nextEnvioCode } from '@/domain/codes'
import { tradeFee } from '@/domain/fees'
import { matchOrders, transferCoin } from '@/domain/market'
import { comCustodiaEmDia } from '@/domain/testing/fixtures'
import { mkCoin } from '@/domain/seed'
import type { Envio } from '@/domain/types'

import { montarDre, periodoAnual } from '@/domain/dre'
import { GENESIS } from '@/domain/hash'
import { saldoPorSoma, verificarCadeia } from '@/domain/ledger'

import { diagnosticar } from '../../../scripts/db-check.mjs'

import { normalizarTrade } from './diff'
import { lerEstado, mutarEstado } from './estado'
import { aplicarMigrations } from './migrar'
import { listarAuditoria } from './repositories/auditoria'
import {
  carregarParametros,
  garantirCatalogos,
  gravarParametro,
  inserirLancamentoManual,
  listarContas,
  listarLancamentosVigentes,
} from './repositories/contabil'
import { listarLancamentos, saldosPeloLedger } from './repositories/ledger'
import {
  atualizarRetirada,
  buscarRetiradaPorCoinId,
  buscarRetiradaPorId,
  buscarRetiradasPorUsuario,
  inserirRetirada,
  listarTodasRetiradas,
} from './repositories/retiradas'
import { verificarCadeiaAceites } from '@/domain/aceite'
import {
  buscarAceitePorId,
  buscarUltimoAceitePorDocumento,
  inserirAceites,
  listarAceitesPorUsuario,
  listarTodosAceites,
  ultimoHashAceite,
} from './repositories/aceites'
import {
  buscarDocumentoPorChaveEVersao,
  buscarDocumentoVigente,
  garantirDocumentosVigentes,
  listarHistoricoDocumento,
} from './repositories/documentos'
import { carregarEstado, persistirEstado } from './repositories/state'
import type { Consulta, Executor } from './sql'
import type { Retirada } from '@/domain/types'

const BANDEIRA = 'Entrega da Bandeira Olímpica'

/* ---------- os dois executores ---------- */

/** PGlite: uma transação por chamada; instruções sem parâmetro podem ser várias (migrations). */
function executorPGlite(db: PGlite): Executor {
  return (fn) =>
    db.transaction(async (tx) => {
      const consulta: Consulta = {
        async query<R extends Record<string, unknown>>(texto: string, valores?: readonly unknown[]) {
          if (!valores || valores.length === 0) {
            const resultados = await tx.exec(texto)
            const ultimo = resultados[resultados.length - 1]
            return { rows: (ultimo?.rows ?? []) as R[] }
          }
          const r = await tx.query<R>(texto, [...valores])
          return { rows: r.rows }
        },
      }
      return fn(consulta)
    })
}

/** `pg` contra um banco real, com a mesma disciplina de client.ts. */
async function executorPg(url: string): Promise<{ executar: Executor; fechar: () => Promise<void> }> {
  const { Pool } = await import('pg')
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false }, max: 4 })
  const executar: Executor = async (fn, opcoes) => {
    const client = await pool.connect()
    try {
      await client.query(opcoes?.somenteLeitura ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN')
      const saida = await fn({
        async query<R extends Record<string, unknown>>(texto: string, valores?: readonly unknown[]) {
          const r = await client.query<R>(texto, valores ? [...valores] : undefined)
          return { rows: r.rows }
        },
      })
      await client.query('COMMIT')
      return saida
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw err
    } finally {
      client.release()
    }
  }
  return { executar, fechar: () => pool.end() }
}

/* ---------- a suíte, escrita uma vez, rodada por executor ---------- */

interface Alvo {
  nome: string
  schema: string
  preparar: () => Promise<Executor>
  encerrar: () => Promise<void>
}

function suite(alvo: Alvo): void {
  describe(`camada de banco — ${alvo.nome}`, () => {
    let executar: Executor

    beforeAll(async () => {
      process.env.AUREA_DB_SCHEMA = alvo.schema
      executar = await alvo.preparar()
      await aplicarMigrations(executar)
      // Subir o PGlite e aplicar as 25 migrations passa de 10 s com a suíte inteira em paralelo.
    }, 60_000)

    afterAll(async () => {
      await alvo.encerrar()
      delete process.env.AUREA_DB_SCHEMA
    })

    /** Zera as tabelas entre testes; a próxima leitura semeia de novo. */
    beforeEach(async () => {
      const S = alvo.schema
      await executar(async (tx) => {
        await tx.query(
          // As três tabelas da migration 002 apontam para `users` e `envios`, e
          // `retiradas` (migration 009) aponta para `coins` e `users`. O Postgres
          // recusa truncar uma tabela referenciada se quem a referencia ficar de
          // fora da mesma instrução.
          `TRUNCATE ${S}.retiradas, ${S}.payment_events, ${S}.payment_intents, ${S}.rastreios,
                    ${S}.recebimentos_gateway, ${S}.planos_custodia,
                    ${S}.ledger_entries, ${S}.audit_log, ${S}.lancamentos_manuais, ${S}.exportacoes,
                    ${S}.trades, ${S}.deposits, ${S}.envios, ${S}.ofertas_historico,
                    ${S}.saques, ${S}.faturas_custodia, ${S}.aceites_documentos, ${S}.documentos_legais,
                    ${S}.sell_offers, ${S}.buy_orders, ${S}.recibos, ${S}.coins, ${S}.users`,
        )
        await tx.query(`UPDATE ${S}.seq SET coin = 0, envio = 0, plano_custodia = 0 WHERE id = 1`)
      })
    })

    it('a migration cria tudo no schema certo, nada em public, RLS em todas as tabelas', async () => {
      const S = alvo.schema
      const { rows: emPublic } = await executar((tx) =>
        tx.query<{ table_name: string }>(
          `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
        ),
      )
      expect(emPublic).toEqual([])

      const { rows: tabelas } = await executar((tx) =>
        tx.query<{ relname: string; relrowsecurity: boolean }>(
          `SELECT c.relname, c.relrowsecurity
             FROM pg_class c
             JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = $1 AND c.relkind = 'r'
            ORDER BY c.relname`,
          [S],
        ),
      )
      expect(tabelas.map((t) => t.relname)).toEqual([
        // Migration 016 — documentos legais e aceites formais (A3).
        'aceites_documentos',
        // Migration 020 — papéis, permissões e membros do painel (frente C, C1).
        'admin_membros',
        // Migration 023 — notas internas e situação da conta (frente C, C2).
        'admin_notas_usuario',
        'admin_papeis',
        'admin_papel_permissoes',
        'admin_permissoes',
        'admin_situacao_contas',
        // Migration 004 — a estação de validação física (frente E).
        'analises',
        // Migration 003 — ledger, auditoria e DRE (M4/M7).
        'audit_log',
        'buy_orders',
        // Migration 025 — caixas físicas do cofre (frente C, C3).
        'caixas',
        // Migration 048 — casos de atendimento ao cliente.
        'casos',
        'casos_anexos',
        'casos_mensagens',
        'coins',
        // Migration 024 — configuração do site e catálogo editáveis (frente C, C3).
        'config_historico',
        'config_plataforma',
        'contas_contabeis',
        // Migrations 022 e 023 — atendimento por WhatsApp (frente C, C2).
        'cs_canais',
        'cs_contatos',
        'cs_conversa_etiquetas',
        'cs_conversas',
        'cs_etiquetas',
        'cs_mensagens',
        'cs_notas',
        'deposits',
        // Migration 016 — documentos legais e aceites formais (A3).
        'documentos_legais',
        // Migration 058 — de/para das trocas de e-mail, para o livro-razão não ser reescrito (22/11/2026).
        'email_historico',
        // Migration 053 — a fila de e-mails de movimentação (frente C da manutenção de novembro/2026).
        'emails_pendentes',
        'envios',
        // Migration 021 — registro de uso da plataforma (frente C, C1).
        'eventos_uso',
        'exportacoes',
        // Migration 010 — faturamento de custódia (Sessão B-5).
        'faturas_custodia',
        'lancamentos_manuais',
        // Migration 046 — controle financeiro: custos e receitas recorrentes por setor (25/10/2026).
        'lancamentos_recorrentes',
        'ledger_entries',
        // Migration 057 — gasto de marketing digitado pela equipe, base do CAC (frente J, 18/11/2026).
        'marketing_gastos',
        // Migration 044 — a fila das NFS-e e a numeração das DPS (23/10/2026).
        'nfse_emissoes',
        'nfse_numeracao',
        // Migration 060 — o catálogo de notificações editável e a caixa de entrada (sino) do cliente (02/12/2026).
        'notificacoes',
        'notificacoes_modelos',
        // Migration 015 — histórico append-only da fila de ofertas (A2).
        'ofertas_historico',
        'parametros_contabeis',
        // Migration 002 — pagamentos e rastreio (frente C).
        'payment_events',
        'payment_intents',
        // Migration 018 — planos de custódia (Passo B2.2).
        'planos_custodia',
        'rastreios',
        // Migration 017 — recebimentos do gateway com tarifa e líquido (Passo B1.3).
        'recebimentos_gateway',
        // Migration 005 — `nfts` renomeada para `recibos` (D-4, 10/09/2026).
        'recibos',
        // Migration 036 — oferta de compra sem saldo (pré-pago e pós-pago).
        'reservas_compra',
        // Migration 011 — retiradas físicas da custódia (frente C).
        'retiradas',
        // Migration 009 — saques de recursos (Sessão B-4).
        'saques',
        'schema_migrations',
        'sell_offers',
        'seq',
        'setores_financeiros',
        'tipos_moeda',
        'trades',
        'users',
      ])
      expect(tabelas.every((t) => t.relrowsecurity)).toBe(true)
    })

    it('rodar a migration de novo não aplica nada', async () => {
      expect(await aplicarMigrations(executar)).toEqual([])
    })

    it('migration 014: trades aceita fee_comprador e fee_vendedor e recusa soma inconsistente', async () => {
      const S = alvo.schema
      const semeado = await lerEstado(executar)
      const [vendedor, comprador] = Object.keys(semeado.users)

      // Soma divergente viola trades_fee_soma_check
      await expect(
        executar((tx) =>
          tx.query(
            `INSERT INTO ${S}.trades (price, qty, date, buyer, seller, tipo_moeda, fee, fee_comprador, fee_vendedor)
             VALUES (30000, 1, $1, $2, $3, $4, 500, 200, 200)`,
            [Date.now(), comprador, vendedor, BANDEIRA],
          ),
        ),
      ).rejects.toThrow()

      // Soma correta (250 + 250 = 500) grava normalmente
      const res = await executar((tx) =>
        tx.query<{ id: number; fee: number; fee_comprador: number; fee_vendedor: number }>(
          `INSERT INTO ${S}.trades (price, qty, date, buyer, seller, tipo_moeda, fee, fee_comprador, fee_vendedor)
           VALUES (30000, 1, $1, $2, $3, $4, 500, 250, 250)
           RETURNING id, fee, fee_comprador, fee_vendedor`,
          [Date.now(), comprador, vendedor, BANDEIRA],
        ),
      )
      expect(res.rows[0]).toMatchObject({ fee: 500, fee_comprador: 250, fee_vendedor: 250 })
    })

    // A constraint do banco continua aceitando 'bienal' — linha gravada antes de
    // 20/09/2026 não pode virar inválida de repente. O que mudou é que o domínio
    // não emite mais essa modalidade.
    it('migration 026: planos_custodia ainda aceita bienal gravado antes e recusa modalidade desconhecida', async () => {
      const S = alvo.schema
      const semeado = await lerEstado(executar)
      const [dono] = Object.keys(semeado.users)

      const inserir = (id: string, modalidade: string): Promise<unknown> =>
        executar((tx) =>
          tx.query(
            `INSERT INTO ${S}.planos_custodia
               (id, user_email, protocolo_envio, modalidade, quantidade_contratada,
                valor_por_moeda, valor_total, parcelas_max, inicio_competencia, status,
                criado_em, atualizado_em)
             VALUES ($1, $2, 'ENV-CHECK', $3, 1, 3600, 3600, 12, '2026-09', 'aguardando_pagamento', 1, 1)`,
            [id, dono, modalidade],
          ),
        )

      // O plano de 24 meses é o que a tela contrata desde 18/09/2026.
      await inserir('PLC-BIENAL', 'bienal')
      // 'mensal' continua aceito só para não travar UPDATE nos planos antigos.
      await inserir('PLC-LEGADO', 'mensal')
      await expect(inserir('PLC-INVALIDO', 'trienal')).rejects.toThrow()

      await executar((tx) => tx.query(`DELETE FROM ${S}.planos_custodia WHERE protocolo_envio = 'ENV-CHECK'`))
    })

    it('migration 035: desmonta a transferência proporcional (colunas removidas e origem transferencia rejeitada)', async () => {
      const S = alvo.schema
      const semeado = await lerEstado(executar)
      const [dono] = Object.keys(semeado.users)

      // 1. Tentar inserir com meses_contratados deve falhar (coluna não existe mais)
      await expect(
        executar((tx) =>
          tx.query(
            `INSERT INTO ${S}.planos_custodia
               (id, user_email, protocolo_envio, modalidade, quantidade_contratada,
                valor_por_moeda, valor_total, parcelas_max, inicio_competencia, status,
                criado_em, atualizado_em, meses_contratados)
             VALUES ('PLC-TR-TEST', $1, 'ENV-TR', 'mensal', 1, 200, 200, 1, '2026-10', 'aguardando_pagamento',
                     1, 1, 11)`,
            [dono],
          ),
        ),
      ).rejects.toThrow()

      // 2. Tentar inserir fatura com origem 'transferencia' deve falhar (CHECK faturas_origem_check)
      await expect(
        executar((tx) =>
          tx.query(
            `INSERT INTO ${S}.faturas_custodia
               (id, user_email, competencia, quantidade_moedas, moeda_ids, valor_cents,
                status, data_emissao, data_vencimento, origem)
             VALUES ('FAT-TR-TEST', $1, '2026-10', 1, '{}', 200,
                     'pendente', 1, 2, 'transferencia')`,
            [dono],
          ),
        ),
      ).rejects.toThrow()
    })

    it('banco vazio semeia na primeira leitura, e a segunda leitura é idêntica à primeira', async () => {
      const primeira = await lerEstado(executar)
      expect(Object.keys(primeira.users)).toHaveLength(7)
      expect(primeira.trades).toHaveLength(32)
      expect(primeira.seq.coin).toBeGreaterThan(0)
      expect(primeira.seq.envio).toBe(primeira.seq.coin) // cada moeda do seed consome um protocolo

      const segunda = await lerEstado(executar)
      expect(segunda).toEqual(primeira)
    })

    it('ida e volta: o que sai do banco é o que entrou, com a comissão congelada nas negociações', async () => {
      const { state: semeado } = await mutarEstado(executar, (s) => s)
      const lido = await lerEstado(executar)

      expect(lido).toEqual({ ...semeado, trades: semeado.trades.map(normalizarTrade) })
      // toda negociação que sai do banco carrega a comissão que foi cobrada
      expect(lido.trades.every((t) => t.fee === tradeFee(t.price) * t.qty)).toBe(true)
    })

    it('depósito grava só o diff: uma atualização de usuário e um depósito', async () => {
      await lerEstado(executar)
      const ops = await executar(async (tx) => {
        const antes = await carregarEstado(tx, { travar: true })
        const depois = structuredClone(antes)
        const email = Object.keys(depois.users)[0]
        depois.users[email].balance += 5_000
        depois.deposits.push({ userEmail: email, valor: 5_000, date: Date.now() })
        return persistirEstado(tx, antes, depois)
      })
      expect(ops.map((o) => o.tipo)).toEqual(['user.atualizar', 'deposit.inserir'])

      const lido = await lerEstado(executar)
      expect(lido.deposits).toHaveLength(1)
      expect(lido.deposits[0].valor).toBe(5_000)
    })

    it('anúncio + bid casam pelo motor e a releitura bate com a memória', async () => {
      const semeado = await lerEstado(executar)
      const [vendedor, comprador] = Object.keys(semeado.users)
      const coinId = semeado.users[vendedor].coins.find((c) => c.tipoMoeda === BANDEIRA)!.id

      const { state: depoisDaCompra, result } = await mutarEstado(executar, (s) => {
        const now = Date.now()
        s.sellOffers.push({
          id: 'OF-1',
          coinId,
          seller: vendedor,
          price: 30_000,
          obs: 'teste',
          lotId: 'LOT-1',
          createdAt: now,
          tipoMoeda: BANDEIRA,
        })
        s.buyOrders.push({ id: 'BID-1', buyer: comprador, price: 30_000, qty: 1, createdAt: now, tipoMoeda: BANDEIRA })
        return comCustodiaEmDia(s, () => matchOrders(s))
      })
      expect(result.matched).toBe(true)

      const lido = await lerEstado(executar)
      expect(lido).toEqual({ ...depoisDaCompra, trades: depoisDaCompra.trades.map(normalizarTrade) })
      expect(lido.sellOffers).toEqual([])
      expect(lido.buyOrders).toEqual([])
      expect(lido.users[comprador].coins.some((c) => c.id === coinId)).toBe(true)
      expect(lido.users[vendedor].coins.some((c) => c.id === coinId)).toBe(false)
      // preço + comissão + o 1º mês de custódia (R$ 2,00), desde 21/10/2026
      expect(lido.users[comprador].balance).toBe(semeado.users[comprador].balance - 30_000 - tradeFee(30_000, 'comprador') - 200)
      expect(lido.users[vendedor].balance).toBe(semeado.users[vendedor].balance + 30_000 - tradeFee(30_000, 'vendedor'))
      // e a fatura da custódia, paga, vai para o banco junto com a negociação
      expect(lido.faturasCustodia?.some((f) => f.userEmail === comprador && f.moedaIds.includes(coinId) && f.origem === 'compra' && f.status === 'paga')).toBe(true)
      expect(lido.trades).toHaveLength(33)
      expect(lido.trades[32]).toMatchObject({
        price: 30_000,
        qty: 1,
        buyer: comprador,
        seller: vendedor,
        fee: tradeFee(30_000, 'comprador') + tradeFee(30_000, 'vendedor'),
        feeComprador: tradeFee(30_000, 'comprador'),
        feeVendedor: tradeFee(30_000, 'vendedor'),
      })
    })

    it('duas compras simultâneas da mesma oferta: uma vence, a outra recebe recusa clara', async () => {
      const semeado = await lerEstado(executar)
      const [vendedor, c1, c2] = Object.keys(semeado.users)
      const coinId = semeado.users[vendedor].coins.find((c) => c.tipoMoeda === BANDEIRA)!.id
      await mutarEstado(executar, (s) => {
        s.sellOffers.push({
          id: 'OF-1',
          coinId,
          seller: vendedor,
          price: 30_000,
          obs: '',
          lotId: 'LOT-1',
          createdAt: Date.now(),
          tipoMoeda: BANDEIRA,
        })
      })

      // O mesmo molde de buyLot: revalida contra o estado carregado DENTRO da trava.
      const comprar = (comprador: string) =>
        mutarEstado(executar, (s) => {
          const offers = s.sellOffers.filter((o) => o.lotId === 'LOT-1')
          if (!offers.length) return 'Este anúncio não está mais disponível.'
          const o = offers[0]
          const buyer = s.users[comprador]
          const seller = s.users[o.seller]
          if (!transferCoin(seller, buyer, o.coinId)) return 'Este anúncio não está mais disponível.'
          buyer.balance -= o.price
          seller.balance += o.price - tradeFee(o.price)
          s.sellOffers = s.sellOffers.filter((x) => x.id !== o.id)
          s.trades.push({ price: o.price, qty: 1, date: Date.now(), buyer: comprador, seller: o.seller, tipoMoeda: BANDEIRA })
          return 'ok'
        }).then((r) => r.result)

      const resultados = await Promise.all([comprar(c1), comprar(c2)])
      expect([...resultados].sort()).toEqual(['Este anúncio não está mais disponível.', 'ok'])

      const lido = await lerEstado(executar)
      const donos = Object.entries(lido.users).filter(([, u]) => u.coins.some((c) => c.id === coinId))
      expect(donos).toHaveLength(1)
      expect([c1, c2]).toContain(donos[0][0])
      expect(lido.trades).toHaveLength(33)
      expect(lido.users[vendedor].balance).toBe(semeado.users[vendedor].balance + 30_000 - tradeFee(30_000))
    })

    it('dois envios simultâneos não recebem o mesmo protocolo', async () => {
      const semeado = await lerEstado(executar)
      const email = Object.keys(semeado.users)[0]
      const criar = () =>
        mutarEstado(executar, (s) => {
          const protocolo = nextEnvioCode(s.seq)
          s.envios.push({
            protocolo,
            userEmail: email,
            tipoMoeda: BANDEIRA,
            ano: 2016,
            quantidade: 1,
            codigoRastreio: null,
            dataPostagem: null,
            dataRecebimento: null,
            etapaAtual: 'Protocolo gerado',
            createdAt: Date.now(),
            codigosAtivosGerados: [],
          })
          return protocolo
        }).then((r) => r.result)

      const [a, b] = await Promise.all([criar(), criar()])
      expect(a).not.toBe(b)

      const lido = await lerEstado(executar)
      expect(lido.envios.map((e) => e.protocolo).sort()).toEqual([a, b].sort())
      expect(lido.seq.envio).toBe(semeado.seq.envio + 2)
    })

    it('primeiroMesPago (migration 050) vai e volta do banco, e fica ausente quando desligado', async () => {
      const semeado = await lerEstado(executar)
      const email = Object.keys(semeado.users)[0]
      const novo = (ligado: boolean) =>
        mutarEstado(executar, (s) => {
          const protocolo = nextEnvioCode(s.seq)
          s.envios.push({
            protocolo,
            userEmail: email,
            tipoMoeda: BANDEIRA,
            ano: 2012,
            quantidade: 1,
            codigoRastreio: null,
            dataPostagem: null,
            dataRecebimento: null,
            etapaAtual: 'Recebido pela custódia',
            createdAt: Date.now(),
            codigosAtivosGerados: [],
            origem: 'cadastro_sem_envio',
            ...(ligado ? { primeiroMesPago: true } : {}),
          })
          return protocolo
        }).then((r) => r.result)

      const ligado = await novo(true)
      const desligado = await novo(false)
      const lido = await lerEstado(executar)
      expect(lido.envios.find((e) => e.protocolo === ligado)?.primeiroMesPago).toBe(true)
      expect(lido.envios.find((e) => e.protocolo === desligado)).not.toHaveProperty('primeiroMesPago')
    })

    it('wizard completo: postagem, recebimento e recibo emitido criam moedas e a cobrança pendente', async () => {
      const semeado = await lerEstado(executar)
      const email = Object.keys(semeado.users)[3]
      const moedasAntes = semeado.users[email].coins.length

      const { result: protocolo } = await mutarEstado(executar, (s) => {
        const p = nextEnvioCode(s.seq)
        const envio: Envio = {
          protocolo: p,
          userEmail: email,
          tipoMoeda: BANDEIRA,
          ano: 2016,
          quantidade: 2,
          codigoRastreio: null,
          dataPostagem: null,
          dataRecebimento: null,
          etapaAtual: 'Protocolo gerado',
          createdAt: Date.now(),
          codigosAtivosGerados: [],
        }
        s.envios.push(envio)
        return p
      })

      await mutarEstado(executar, (s) => {
        const e = s.envios.find((x) => x.protocolo === protocolo)!
        e.codigoRastreio = 'BR123BR'
        e.dataPostagem = Date.now()
        e.etapaAtual = 'Envio postado'
      })

      await mutarEstado(executar, (s) => {
        const e = s.envios.find((x) => x.protocolo === protocolo)!
        const u = s.users[email]
        e.etapaAtual = 'Recibo emitido'
        e.dataRecebimento = Date.now()
        for (let i = 0; i < e.quantidade; i++) {
          const coin = mkCoin(s.seq, BANDEIRA, 2016, '02/09/2026', 28_500)
          coin.protocolo = e.protocolo
          coin.statusFisico = 'Recebido'
          u.coins.push(coin)
          e.codigosAtivosGerados.push(coin.id)
        }
      })

      const lido = await lerEstado(executar)
      const e = lido.envios.find((x) => x.protocolo === protocolo)!
      expect(e.etapaAtual).toBe('Recibo emitido')
      expect(e.codigoRastreio).toBe('BR123BR')
      expect(e.codigosAtivosGerados).toHaveLength(2)
      expect(lido.users[email].coins).toHaveLength(moedasAntes + 2)
      expect(lido.users[email].coins.slice(-2).map((c) => c.id)).toEqual(e.codigosAtivosGerados)
      expect(lido.users[email].coins.slice(-2).every((c) => c.statusFisico === 'Recebido')).toBe(true)
    })

    it('editar e cancelar ordens: atualização e remoção chegam ao banco', async () => {
      const semeado = await lerEstado(executar)
      const [vendedor, comprador] = Object.keys(semeado.users)
      const coinId = semeado.users[vendedor].coins.find((c) => c.tipoMoeda === BANDEIRA)!.id

      await mutarEstado(executar, (s) => {
        s.sellOffers.push({
          id: 'OF-1',
          coinId,
          seller: vendedor,
          price: 50_000,
          obs: '',
          lotId: 'LOT-1',
          createdAt: Date.now(),
          tipoMoeda: BANDEIRA,
        })
        s.buyOrders.push({ id: 'BID-1', buyer: comprador, price: 10_000, qty: 2, createdAt: Date.now(), tipoMoeda: BANDEIRA })
      })
      await mutarEstado(executar, (s) => {
        s.sellOffers[0].price = 45_000
        s.buyOrders = s.buyOrders.filter((b) => b.id !== 'BID-1')
      })

      const lido = await lerEstado(executar)
      expect(lido.sellOffers).toHaveLength(1)
      expect(lido.sellOffers[0].price).toBe(45_000)
      expect(lido.buyOrders).toEqual([])
    })

    it('senha, acessos e preferências sobrevivem à ida e volta', async () => {
      const semeado = await lerEstado(executar)
      const email = Object.keys(semeado.users)[5]
      await mutarEstado(executar, (s) => {
        const u = s.users[email]
        u.pass = 'senhaNova123'
        u.prevAccess = u.lastAccess
        u.lastAccess = 1_700_000_000_000
        u.settings = { twoFA: true, notifEnvios: true, notifNegociacoes: false, notifNovidades: true }
      })
      const lido = await lerEstado(executar)
      expect(lido.users[email]).toMatchObject({
        pass: 'senhaNova123',
        lastAccess: 1_700_000_000_000,
        settings: { twoFA: true, notifNegociacoes: false },
      })
      expect('prevAccess' in lido.users[email]).toBe(false) // era undefined: fica ausente, não null
    })

    it('cadastro formal: persiste e recarrega dados cadastrais sem afetar contas sem cadastro', async () => {
      const semeado = await lerEstado(executar)
      const [emailSemCadastro, emailComCadastro] = Object.keys(semeado.users)
      expect(semeado.users[emailSemCadastro].cadastro).toBeUndefined()

      await mutarEstado(executar, (s) => {
        const u = s.users[emailComCadastro]
        u.cadastro = {
          cpf: '52998224725',
          nomeCompleto: 'Investidor Teste Silva',
          dataNascimento: '1985-05-15',
          telefone: '11987654321',
          endereco: {
            logradouro: 'Rua das Flores',
            numero: '123',
            complemento: 'Apto 45',
            bairro: 'Jardins',
            cidade: 'São Paulo',
            uf: 'SP',
            cep: '01234000',
          },
          dadosBancarios: {
            chavePix: '52998224725',
            tipoChavePix: 'cpf',
            banco: '001',
            agencia: '1234',
            conta: '56789-0',
            tipoConta: 'corrente',
          },
          completadoEm: 1_700_000_000_000,
          confirmadoEm: 1_700_000_000_000,
        }
      })

      const lido = await lerEstado(executar)
      // Conta sem cadastro continua intacta sem campo cadastro
      expect(lido.users[emailSemCadastro].cadastro).toBeUndefined()

      // Conta com cadastro tem todos os campos preservados
      expect(lido.users[emailComCadastro].cadastro).toEqual({
        cpf: '52998224725',
        nomeCompleto: 'Investidor Teste Silva',
        dataNascimento: '1985-05-15',
        telefone: '11987654321',
        endereco: {
          logradouro: 'Rua das Flores',
          numero: '123',
          complemento: 'Apto 45',
          bairro: 'Jardins',
          cidade: 'São Paulo',
          uf: 'SP',
          cep: '01234000',
        },
        dadosBancarios: {
          chavePix: '52998224725',
          tipoChavePix: 'cpf',
          banco: '001',
          agencia: '1234',
          conta: '56789-0',
          tipoConta: 'corrente',
        },
        completadoEm: 1_700_000_000_000,
        confirmadoEm: 1_700_000_000_000,
      })
    })

    it('saques: persiste solicitação, atualiza para pago e recarrega do banco fielmente', async () => {
      await lerEstado(executar)
      const email = 'gabrielsilva@testeaurea.com.br'

      await mutarEstado(executar, (s) => {
        s.saques = [
          {
            id: 'SAQ-PG-001',
            userEmail: email,
            valorTotal: 10_000,
            taxa: 500,
            valorLiquido: 9_500,
            dadosBancarios: {
              chavePix: '52998224725',
              tipoChavePix: 'cpf',
            },
            status: 'solicitado',
            criadoEm: 1_700_000_000_000,
            previsaoPagamentoEm: 1_700_259_200_000,
            atualizadoEm: 1_700_000_000_000,
          },
        ]
      })

      let lido = await lerEstado(executar)
      expect(lido.saques).toHaveLength(1)
      expect(lido.saques?.[0]).toMatchObject({
        id: 'SAQ-PG-001',
        userEmail: email,
        valorTotal: 10_000,
        taxa: 500,
        valorLiquido: 9_500,
        status: 'solicitado',
      })

      // Atualiza status para pago
      await mutarEstado(executar, (s) => {
        const sq = s.saques?.find((item) => item.id === 'SAQ-PG-001')
        if (sq) {
          sq.status = 'pago'
          sq.pagoEm = 1_700_100_000_000
          sq.comprovanteRef = 'PIX-123456'
          sq.atualizadoEm = 1_700_100_000_000
        }
      })

      lido = await lerEstado(executar)
      expect(lido.saques?.[0].status).toBe('pago')
      expect(lido.saques?.[0].comprovanteRef).toBe('PIX-123456')
      expect(lido.saques?.[0].pagoEm).toBe(1_700_100_000_000)
    })

    it('saques: aprovação pelo painel grava canal, aprovador e ids do payout; recusar estorna no ledger sem ajuste', async () => {
      await lerEstado(executar)
      const email = 'gabrielsilva@testeaurea.com.br'
      const dados = { chavePix: '52998224725', tipoChavePix: 'cpf' as const }
      const base = { userEmail: email, valorTotal: 10_000, taxa: 500, valorLiquido: 9_500, dadosBancarios: dados, criadoEm: 1_700_000_000_000, previsaoPagamentoEm: 1_700_259_200_000, atualizadoEm: 1_700_000_000_000 }

      await mutarEstado(executar, (s) => {
        s.users[email].balance -= 20_000
        s.saques = [
          { ...base, id: 'SAQ-APR-1', status: 'solicitado' },
          { ...base, id: 'SAQ-REC-1', status: 'solicitado' },
        ]
      })

      await mutarEstado(executar, (s) => {
        const sq = s.saques!.find((x) => x.id === 'SAQ-APR-1')!
        sq.status = 'em_processamento'
        sq.canal = 'mercadopago'
        sq.aprovadoPor = 'socio@aureacustodia.com.br'
        sq.aprovadoEm = 1_700_050_000_000
        sq.payoutId = 'POP123'
        sq.payoutTransacaoId = 'TOP456'
        sq.tentativas = 1
        sq.detalheGateway = 'aceito pelo Mercado Pago'
      })
      let lido = await lerEstado(executar)
      expect(lido.saques!.find((x) => x.id === 'SAQ-APR-1')).toMatchObject({
        status: 'em_processamento',
        canal: 'mercadopago',
        aprovadoPor: 'socio@aureacustodia.com.br',
        aprovadoEm: 1_700_050_000_000,
        payoutId: 'POP123',
        payoutTransacaoId: 'TOP456',
        tentativas: 1,
        detalheGateway: 'aceito pelo Mercado Pago',
      })

      const saldoAntes = lido.users[email].balance
      await mutarEstado(executar, (s) => {
        const sq = s.saques!.find((x) => x.id === 'SAQ-REC-1')!
        sq.status = 'falhou'
        sq.motivoFalha = 'Chave Pix de outra titularidade'
        s.users[email].balance += sq.valorTotal
      })
      lido = await lerEstado(executar)
      expect(lido.users[email].balance).toBe(saldoAntes + 10_000)

      const ledger = await executar((tx) => listarLancamentos(tx))
      const estornos = ledger.filter((l) => l.tipo === 'estorno' && l.refInterna === 'SAQ-REC-1')
      expect(estornos).toHaveLength(1)
      expect(estornos[0].valor).toBe(10_000)
      expect(ledger.filter((l) => l.tipo === 'ajuste' && l.userEmail === email && l.descricao.includes('SAQ'))).toHaveLength(0)
    })

    it('faturas: persiste fatura de custódia, liquidação e recarrega fielmente', async () => {
      await lerEstado(executar)
      const email = 'gabrielsilva@testeaurea.com.br'

      await mutarEstado(executar, (s) => {
        s.faturasCustodia = [
          {
            id: 'FAT-2026-09-gabriel',
            userEmail: email,
            competencia: '2026-09',
            quantidadeMoedas: 3,
            moedaIds: ['RO-000001', 'RO-000002', 'RO-000003'],
            valorCents: 600,
            status: 'pendente',
            dataEmissao: 1_700_000_000_000,
            dataVencimento: 1_700_864_000_000,
            dataPagamento: null,
            formaPagamento: null,
            paymentIntentId: null,
          },
        ]
      })

      let lido = await lerEstado(executar)
      expect(lido.faturasCustodia).toHaveLength(1)
      expect(lido.faturasCustodia?.[0]).toMatchObject({
        id: 'FAT-2026-09-gabriel',
        userEmail: email,
        competencia: '2026-09',
        quantidadeMoedas: 3,
        valorCents: 600,
        status: 'pendente',
      })

      // Liquida a fatura com saldo
      await mutarEstado(executar, (s) => {
        const f = s.faturasCustodia?.find((x) => x.id === 'FAT-2026-09-gabriel')
        if (f) {
          f.status = 'paga'
          f.dataPagamento = 1_700_050_000_000
          f.formaPagamento = 'saldo'
          s.users[email].balance -= f.valorCents
        }
        s.users[email].inadimplente = false
      })

      lido = await lerEstado(executar)
      expect(lido.faturasCustodia?.[0]).toMatchObject({
        id: 'FAT-2026-09-gabriel',
        status: 'paga',
        formaPagamento: 'saldo',
      })
    })

    it('apagar histórico é erro, e a transação inteira volta atrás', async () => {
      const semeado = await lerEstado(executar)
      await expect(
        mutarEstado(executar, (s) => {
          s.users[Object.keys(s.users)[0]].balance += 1 // gravação que NÃO pode sobreviver
          s.trades.pop()
        }),
      ).rejects.toThrow(/append-only/)

      const lido = await lerEstado(executar)
      expect(lido).toEqual(semeado)
    })

    it('o diagnóstico do `npm run db:check` aprova um banco migrado', async () => {
      // O comando que decide se o cutover pode acontecer, rodando de verdade.
      // Sem isto, um erro de digitação na SQL dele só apareceria no cutover.
      const { achados, pronto } = await executar((tx) => diagnosticar(tx, alvo.schema))

      expect(achados.filter((a) => a.nivel === 'falha')).toEqual([])
      expect(pronto).toBe(true)
      expect(achados.map((a) => a.texto)).toEqual(
        expect.arrayContaining([
          expect.stringContaining('migrations aplicadas'),
          expect.stringContaining('tabelas do M1 existem'),
          expect.stringContaining('RLS ligada'),
          expect.stringContaining('nenhuma tabela em public'),
        ]),
      )
    })

    /* ---------- M4: ledger e auditoria ---------- */

    it('a semeadura grava o ledger do histórico: a soma por conta bate com o saldo, e a cadeia confere', async () => {
      const semeado = await lerEstado(executar)
      const livro = await executar((tx) => listarLancamentos(tx))

      // 7 aberturas + 4 lançamentos por negociação (compra, comissão comprador, venda, comissão vendedor).
      //
      // As 7 cobranças de custódia saíram em 11/09/2026: o seed não grava mais
      // cobrança nenhuma, e quem cobra é o ciclo mensal, que só roda depois.
      expect(livro).toHaveLength(7 + semeado.trades.length * 4)
      expect(livro.filter((l) => l.tipo === 'saldo_inicial')).toHaveLength(7)
      expect(livro.filter((l) => l.tipo === 'ajuste')).toEqual([])
      expect(livro[0].hashAnterior).toBe(GENESIS)
      expect(verificarCadeia(livro, GENESIS).ok).toBe(true)

      for (const [email, u] of Object.entries(semeado.users)) {
        expect(saldoPorSoma(livro, email)).toBe(u.balance)
        // e o saldo resultante da ÚLTIMA linha da conta é o saldo atual
        const daConta = livro.filter((l) => l.userEmail === email)
        expect(daConta[daConta.length - 1].saldoApos).toBe(u.balance)
      }
      expect(await executar((tx) => saldosPeloLedger(tx))).toEqual(
        Object.fromEntries(Object.entries(semeado.users).map(([e, u]) => [e, u.balance])),
      )

      const trilha = await executar((tx) => listarAuditoria(tx))
      expect(trilha).toHaveLength(1)
      expect(trilha[0]).toMatchObject({ ator: 'sistema', acao: 'semeadura' })
      expect(trilha[0].usuariosAfetados).toHaveLength(7)
    })

    it('negociação e depósito viram lançamentos com a comissão congelada, e a auditoria diz quem fez', async () => {
      const semeado = await lerEstado(executar)
      const [vendedor, comprador] = Object.keys(semeado.users)
      const coinId = semeado.users[vendedor].coins.find((c) => c.tipoMoeda === BANDEIRA)!.id
      const antes = await executar((tx) => listarLancamentos(tx))

      await mutarEstado(
        executar,
        (s) => {
          const now = Date.now()
          s.sellOffers.push({ id: 'OF-1', coinId, seller: vendedor, price: 30_000, obs: '', lotId: 'LOT-1', createdAt: now, tipoMoeda: BANDEIRA })
          s.buyOrders.push({ id: 'BID-1', buyer: comprador, price: 30_000, qty: 1, createdAt: now, tipoMoeda: BANDEIRA })
          comCustodiaEmDia(s, () => matchOrders(s))
        },
        { ator: comprador },
      )
      await mutarEstado(
        executar,
        (s) => {
          s.users[comprador].balance += 5_000
          s.deposits.push({ userEmail: comprador, valor: 5_000, date: Date.now() })
        },
        { ator: comprador },
      )

      const livro = await executar((tx) => listarLancamentos(tx))
      const novos = livro.slice(antes.length)
      // O 6º lançamento é o 1º mês de custódia embutido na compra (21/10/2026): fatura paga do comprador.
      expect(novos.map((l) => l.tipo)).toEqual(['compra', 'comissao', 'venda', 'comissao', 'custodia', 'deposito'])
      expect(novos[0]).toMatchObject({ userEmail: comprador, valor: 30_000, sinal: -1, refInterna: 'TRADE-33' })
      expect(novos[1]).toMatchObject({ userEmail: comprador, valor: tradeFee(30_000, 'comprador'), sinal: -1, refInterna: 'TRADE-33' })
      expect(novos[2]).toMatchObject({ userEmail: vendedor, valor: 30_000, sinal: 1, refInterna: 'TRADE-33' })
      expect(novos[3]).toMatchObject({ userEmail: vendedor, valor: tradeFee(30_000, 'vendedor'), sinal: -1, refInterna: 'TRADE-33' })
      expect(novos[4]).toMatchObject({ userEmail: comprador, tipo: 'custodia', valor: 200, sinal: -1 })
      expect(novos[5]).toMatchObject({ userEmail: comprador, valor: 5_000, sinal: 1, refInterna: 'DEP-1' })
      expect(verificarCadeia(livro, GENESIS).ok).toBe(true)

      const lido = await lerEstado(executar)
      expect(saldoPorSoma(livro, comprador)).toBe(lido.users[comprador].balance)
      expect(saldoPorSoma(livro, vendedor)).toBe(lido.users[vendedor].balance)

      const trilha = await executar((tx) => listarAuditoria(tx))
      expect(trilha.map((t) => t.acao)).toEqual(['deposito', 'negociacao', 'semeadura'])
      expect(trilha[1]).toMatchObject({ ator: comprador })
      expect(trilha[1].usuariosAfetados).toEqual([comprador, vendedor].sort())
      expect(trilha[1].detalhes).toMatchObject({ operacoes: { 'trade.inserir': 1 } })
    })

    it('saldo alterado sem fato gerador vira um `ajuste` visível, e o livro continua fechando', async () => {
      const semeado = await lerEstado(executar)
      const email = Object.keys(semeado.users)[2]
      await mutarEstado(executar, (s) => {
        s.users[email].balance += 777 // nenhuma ação real faz isto; é o caso que o ledger precisa denunciar
      })
      const livro = await executar((tx) => listarLancamentos(tx, { userEmail: email }))
      const ultimo = livro[livro.length - 1]
      expect(ultimo).toMatchObject({ tipo: 'ajuste', valor: 777, sinal: 1 })
      expect(ultimo.saldoApos).toBe(semeado.users[email].balance + 777)
      expect(verificarCadeia(await executar((tx) => listarLancamentos(tx)), GENESIS).ok).toBe(true)
      const trilha = await executar((tx) => listarAuditoria(tx, { limite: 1 }))
      expect(trilha[0].detalhes).toMatchObject({ ajustes: [{ email, diferenca: 777 }] })
    })

    it('conta nova ganha saldo_inicial, e uma mutação que não grava nada não deixa rastro', async () => {
      await lerEstado(executar)
      const trilhaAntes = await executar((tx) => listarAuditoria(tx))
      await mutarEstado(executar, (s) => {
        if (!s.users['ninguem@x.com']) return 'recusado' // nada mudou
        return 'ok'
      })
      expect(await executar((tx) => listarAuditoria(tx))).toHaveLength(trilhaAntes.length)

      await mutarEstado(executar, (s) => {
        s.users['novo@x.com'] = { name: 'Novo', balance: 500_000, coins: [] }
      }, { ator: 'novo@x.com' })
      const livro = await executar((tx) => listarLancamentos(tx, { userEmail: 'novo@x.com' }))
      expect(livro).toHaveLength(1)
      expect(livro[0]).toMatchObject({ tipo: 'saldo_inicial', valor: 500_000, sinal: 1, saldoApos: 500_000 })
      const trilha = await executar((tx) => listarAuditoria(tx, { limite: 1 }))
      expect(trilha[0]).toMatchObject({ acao: 'conta.criar', ator: 'novo@x.com' })
    })

    /* ---------- M7: catálogos, lançamentos manuais e a DRE a partir do banco ---------- */

    it('os catálogos contábeis nascem do domínio, os parâmetros nascem nulos e o contador os preenche', async () => {
      await executar((tx) => garantirCatalogos(tx))
      const contas = await executar((tx) => listarContas(tx))
      expect(contas.map((c) => c.codigo)).toContain('3.1.01')
      expect(contas.find((c) => c.codigo === '3.1.01')?.automatica).toBe(true)

      const vazios = await executar((tx) => carregarParametros(tx))
      expect(Object.values(vazios).every((v) => v === null)).toBe(true)

      await executar((tx) => gravarParametro(tx, 'issBp', 500, 'contador@x.com', Date.now()))
      // rodar de novo os catálogos NÃO apaga o que o contador preencheu
      await executar((tx) => garantirCatalogos(tx))
      expect((await executar((tx) => carregarParametros(tx))).issBp).toBe(500)
    })

    it('lançamento manual estornado some da DRE junto com o estorno; a DRE lê a receita do ledger', async () => {
      const semeado = await lerEstado(executar)
      await executar((tx) => garantirCatalogos(tx))
      const ano = new Date().getFullYear()
      const idErrado = await executar((tx) =>
        inserirLancamentoManual(tx, { data: Date.now(), contaCodigo: '4.1.03', descricao: 'Aluguel (errado)', valor: 900_000, criadoPor: 'x' }, Date.now()),
      )
      await executar((tx) =>
        inserirLancamentoManual(tx, { data: Date.now(), contaCodigo: '4.1.03', descricao: 'estorno', valor: 900_000, criadoPor: 'x', estornaId: idErrado }, Date.now()),
      )
      await executar((tx) =>
        inserirLancamentoManual(tx, { data: Date.now(), contaCodigo: '4.1.03', descricao: 'Aluguel', valor: 100_000, criadoPor: 'x' }, Date.now()),
      )

      const vigentes = await executar((tx) => listarLancamentosVigentes(tx))
      expect(vigentes.map((l) => l.valor)).toEqual([100_000])

      const ledger = await executar((tx) => listarLancamentos(tx))
      const parametros = await executar((tx) => carregarParametros(tx))
      const dre = montarDre({ ledger, manuais: vigentes, parametros, periodo: periodoAnual(ano) })

      // a receita de comissões é a soma das comissões congeladas do seed — o dado gravado, não recalculado
      const esperado = semeado.trades.reduce((s, t) => s + (t.fee ?? 0), 0)
      expect(dre.totais.receitaComissoes).toBe(esperado)
      expect(dre.totais.despesasOperacionais).toBe(100_000)
      expect(dre.analise.numNegociacoes).toBe(semeado.trades.length)
      expect(dre.pendencias.length).toBeGreaterThan(0) // nenhuma alíquota configurada
    })

    it('a lista de moedas é lida na ordem do array, e sellToBid vende as mesmas moedas de antes', async () => {
      const semeado = await lerEstado(executar)
      const [vendedor, comprador] = Object.keys(semeado.users)
      const primeiraLivre = semeado.users[vendedor].coins.find((c) => c.tipoMoeda === BANDEIRA)!.id

      await mutarEstado(executar, (s) => {
        // a "primeira disponível" vista pela mutação tem de ser a mesma do retrato lido
        const c = s.users[vendedor].coins.find((x) => x.tipoMoeda === BANDEIRA)!
        expect(c.id).toBe(primeiraLivre)
        transferCoin(s.users[vendedor], s.users[comprador], c.id)
      })

      const lido = await lerEstado(executar)
      const idsAntes = semeado.users[vendedor].coins.map((c) => c.id).filter((id) => id !== primeiraLivre)
      expect(lido.users[vendedor].coins.map((c) => c.id)).toEqual(idsAntes)
      expect(lido.users[comprador].coins[lido.users[comprador].coins.length - 1].id).toBe(primeiraLivre)
    })

    it('retiradas: insere, busca por id, usuário, coin_id, atualiza status e lista', async () => {
      const semeado = await lerEstado(executar)
      const userEmail = Object.keys(semeado.users)[0]
      const coinId = semeado.users[userEmail].coins[0].id
      const agora = Date.now()

      const r: Retirada = {
        id: 'RET-TEST-001',
        coinId,
        reciboCodigo: `REC-${coinId}`,
        userEmail,
        modalidade: 'comum',
        status: 'solicitada',
        valorTaxaCents: 5000,
        endereco: {
          nome: 'Destinatário Teste',
          cpfOuCnpj: '123.456.789-00',
          logradouro: 'Rua Teste',
          numero: '100',
          complemento: undefined,
          bairro: 'Centro',
          cidade: 'Belo Horizonte',
          uf: 'MG',
          cep: '30130-000',
          telefone: '(31) 99999-9999',
        },
        solicitadoEm: agora,
        pagoEm: undefined,
        dataLimiteD30: agora + 30 * 86400000,
        codigoRastreio: undefined,
        historico: [{ data: agora, de: 'solicitada', para: 'solicitada', motivo: 'Criação', autor: userEmail }],
        createdAt: agora,
        updatedAt: agora,
      }

      await executar((tx) => inserirRetirada(tx, r))

      const porId = await executar((tx) => buscarRetiradaPorId(tx, 'RET-TEST-001'))
      expect(porId).not.toBeNull()
      expect(porId?.coinId).toBe(coinId)
      expect(porId?.valorTaxaCents).toBe(5000)
      expect(porId?.endereco.cidade).toBe('Belo Horizonte')

      const porUser = await executar((tx) => buscarRetiradasPorUsuario(tx, userEmail))
      expect(porUser).toHaveLength(1)
      expect(porUser[0].id).toBe('RET-TEST-001')

      const porCoin = await executar((tx) => buscarRetiradaPorCoinId(tx, coinId))
      expect(porCoin?.id).toBe('RET-TEST-001')

      r.status = 'paga'
      r.pagoEm = agora + 1000
      r.formaPagamento = 'pix'
      r.paymentIntentRef = 'RET-INT-001'
      r.parcelas = 1
      r.updatedAt = agora + 1000
      await executar((tx) => atualizarRetirada(tx, r))

      const atualizado = await executar((tx) => buscarRetiradaPorId(tx, 'RET-TEST-001'))
      expect(atualizado?.status).toBe('paga')
      expect(atualizado?.pagoEm).toBe(agora + 1000)
      expect(atualizado?.formaPagamento).toBe('pix')
      expect(atualizado?.paymentIntentRef).toBe('RET-INT-001')
      expect(atualizado?.parcelas).toBe(1)

      const todas = await executar((tx) => listarTodasRetiradas(tx))
      expect(todas.map((x) => x.id)).toContain('RET-TEST-001')
    })

    it('migration 016: documentos legais vigentes são publicados de forma idempotente', async () => {
      // Primeira execução publica os 4 documentos vigentes
      await executar((tx) => garantirDocumentosVigentes(tx))

      const termos = await executar((tx) => buscarDocumentoVigente(tx, 'termos_de_uso'))
      expect(termos).not.toBeNull()
      expect(termos?.chave).toBe('termos_de_uso')
      expect(termos?.versao).toBe("2.3")
      expect(termos?.hashConteudo).toBe('6dded04739e6c7e2f67a6a636e17ff47d92303321ee79401354f2260a64320fd')

      const arbitragem = await executar((tx) => buscarDocumentoPorChaveEVersao(tx, 'clausula_arbitragem', '2.2'))
      expect(arbitragem).not.toBeNull()
      expect(arbitragem?.chave).toBe('clausula_arbitragem')

      const historicoTaxas = await executar((tx) => listarHistoricoDocumento(tx, 'tabela_de_taxas'))
      expect(historicoTaxas).toHaveLength(1)

      // Segunda execução idempotente não duplica linhas nem falha
      await expect(executar((tx) => garantirDocumentosVigentes(tx))).resolves.not.toThrow()
      const historicoTaxas2 = await executar((tx) => listarHistoricoDocumento(tx, 'tabela_de_taxas'))
      expect(historicoTaxas2).toHaveLength(1)
    })

    it('migration 016: aceites são encadeados com SHA-256 e provam integridade', async () => {
      const hashInicial = await executar((tx) => ultimoHashAceite(tx))
      expect(hashInicial).toBe(GENESIS)

      const agora = Date.now()
      const gravados = await executar((tx) =>
        inserirAceites(tx, [
          {
            createdAt: agora,
            userEmail: 'cliente1@aurea.test',
            documentoChave: 'termos_de_uso',
            documentoVersao: '1.0',
            hashConteudo: 'hash-termos',
            canal: 'cadastro_email',
            metodo: 'clique_no_botao',
            textoExibido: 'Aceito os Termos',
            nomeDigitado: null,
            ip: '127.0.0.1',
            userAgent: 'Vitest/Test',
          },
          {
            createdAt: agora + 10,
            userEmail: 'cliente1@aurea.test',
            documentoChave: 'clausula_arbitragem',
            documentoVersao: '1.0',
            hashConteudo: 'hash-arbitragem',
            canal: 'cadastro_email',
            metodo: 'caixa_e_nome_digitado',
            textoExibido: 'Aceito Arbitragem',
            nomeDigitado: 'Cliente Um',
            ip: '127.0.0.1',
            userAgent: 'Vitest/Test',
          },
        ]),
      )

      expect(gravados).toHaveLength(2)
      expect(gravados[0].hashAnterior).toBe(GENESIS)
      expect(gravados[1].hashAnterior).toBe(gravados[0].hash)

      // Buscar por ID e por usuário
      const porId = await executar((tx) => buscarAceitePorId(tx, gravados[0].id))
      expect(porId).toMatchObject({
        userEmail: 'cliente1@aurea.test',
        documentoChave: 'termos_de_uso',
        hashAnterior: GENESIS,
      })

      const porUsuario = await executar((tx) => listarAceitesPorUsuario(tx, 'cliente1@aurea.test'))
      expect(porUsuario).toHaveLength(2)

      const ultimoArbitragem = await executar((tx) =>
        buscarUltimoAceitePorDocumento(tx, 'cliente1@aurea.test', 'clausula_arbitragem'),
      )
      expect(ultimoArbitragem?.nomeDigitado).toBe('Cliente Um')

      // Verificação da cadeia inteira
      const todos = await executar((tx) => listarTodosAceites(tx))
      expect(verificarCadeiaAceites(todos)).toBe(true)

      // Encadeamento de um terceiro aceite a partir do último gravado
      const gravado3 = await executar((tx) =>
        inserirAceites(tx, [
          {
            createdAt: agora + 20,
            userEmail: 'cliente2@aurea.test',
            documentoChave: 'politica_privacidade',
            documentoVersao: '1.0',
            hashConteudo: 'hash-privacidade',
            canal: 'cadastro_google',
            metodo: 'clique_no_botao',
            textoExibido: 'Aceito Política',
            nomeDigitado: null,
            ip: null,
            userAgent: null,
          },
        ]),
      )
      expect(gravado3[0].hashAnterior).toBe(gravados[1].hash)

      const todos3 = await executar((tx) => listarTodosAceites(tx))
      expect(verificarCadeiaAceites(todos3)).toBe(true)

      // Adulteração manual no array quebra a validação
      const adulterados = [...todos3]
      adulterados[1] = { ...adulterados[1], userEmail: 'hacker@aurea.test' }
      expect(verificarCadeiaAceites(adulterados)).toBe(false)
    })
  })
}

/* ---------- o outro lado do diagnóstico: banco sem migration ---------- */

describe('db:check — banco ainda não migrado', () => {
  /**
   * O caso que o comando existe para pegar, e que o cutover não pode viver sem:
   * publicar antes de aplicar a migration derruba o site inteiro, porque
   * `aurea.seq` não existe e toda requisição falha. Aqui o banco está vazio de
   * propósito, e o diagnóstico precisa RECUSAR.
   */
  it('recusa, dizendo qual comando resolve', async () => {
    const vazio = new PGlite()
    await vazio.waitReady
    try {
      const { achados, pronto } = await executorPGlite(vazio)((tx) => diagnosticar(tx, 'aurea'))
      expect(pronto).toBe(false)
      const falhas = achados.filter((a) => a.nivel === 'falha')
      expect(falhas).toHaveLength(1)
      expect(falhas[0].texto).toContain('migration NÃO aplicada')
      expect(falhas[0].texto).toContain('npm run db:migrate')
    } finally {
      await vazio.close()
    }
  })
})

/* ---------- PGlite: sempre ---------- */

let pglite: PGlite | null = null
suite({
  nome: 'PGlite (Postgres embutido)',
  schema: 'aurea',
  preparar: async () => {
    pglite = new PGlite()
    await pglite.waitReady
    return executorPGlite(pglite)
  },
  encerrar: async () => {
    await pglite?.close()
  },
})

/* ---------- banco real: só com AUREA_DB_TEST_URL ---------- */

const urlReal = process.env.AUREA_DB_TEST_URL
if (urlReal) {
  let conexao: Awaited<ReturnType<typeof executorPg>> | null = null
  suite({
    nome: 'Postgres real (AUREA_DB_TEST_URL)',
    schema: 'aurea_test',
    preparar: async () => {
      conexao = await executorPg(urlReal)
      await conexao.executar((tx) => tx.query('DROP SCHEMA IF EXISTS aurea_test CASCADE'))
      return conexao.executar
    },
    encerrar: async () => {
      await conexao?.executar((tx) => tx.query('DROP SCHEMA IF EXISTS aurea_test CASCADE'))
      await conexao?.fechar()
    },
  })
} else {
  describe.skip('camada de banco — Postgres real (defina AUREA_DB_TEST_URL para rodar)', () => {
    it('pulado', () => undefined)
  })
}
