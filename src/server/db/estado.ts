/**
 * O ciclo carregar -> mutar -> gravar sobre tabelas, com a MESMA semântica que
 * `state.ts` sempre ofereceu: `fn` recebe o AppState, muta no lugar, devolve um
 * resultado, e a gravação acontece quando ela retorna.
 *
 * Este módulo é parametrizado pelo `Executor` — quem abre a transação — em vez
 * de importar o cliente `pg` direto. É o que permite à suíte de testes rodar
 * exatamente este código contra um Postgres embutido (db.test.ts) e ao
 * `state.ts` rodá-lo contra o Supabase. Sem `server-only` pelo mesmo motivo:
 * aqui não há credencial, só a orquestração.
 *
 * O QUE MUDOU EM RELAÇÃO AO BLOB, E O QUE NÃO MUDOU
 * -------------------------------------------------
 *  - Não mudou: uma transação, uma trava, `fn` roda no meio, commit no fim.
 *    Duas compras simultâneas da mesma oferta continuam entrando em fila; a
 *    segunda revalida contra o estado que a primeira gravou e recebe a recusa
 *    ('Este anúncio não está mais disponível.'), não uma cobrança dupla.
 *  - Mudou: a gravação é do DIFF, não do documento inteiro. Uma compra grava
 *    duas linhas de usuário, uma de moeda, uma de negociação e apaga uma
 *    oferta — em vez de reescrever um JSON de 100 KB.
 *  - Mudou: a semeadura. O blob semeava quando `get` devolvia null; aqui, quando
 *    a tabela de usuários está vazia. O gatilho é diferente, o efeito é o mesmo:
 *    banco recém-migrado sobe com as 7 contas na primeira requisição.
 *  - Mudou (M4, 03/09/2026): a MESMA transação grava o ledger e a trilha de
 *    auditoria, derivados do diff (ver derivar.ts). Não existe saldo alterado
 *    sem lançamento: ou os dois commitam, ou nenhum.
 */

import { estadoVazio } from '@/domain/estado-vazio'
import { cancelamentosDeNfse, pedidosDeNfse } from '@/domain/nfse/pedidos'
import { seedState } from '@/domain/seed'
import type { AppState } from '@/domain/types'
import { pedirEmailsDaMutacao } from '@/server/emails/gancho'

import { derivarHistoricoOfertas, derivarLancamentos, resumirParaAuditoria } from './derivar'
import { normalizarTrade } from './diff'
import { registrarAuditoria } from './repositories/auditoria'
import { inserirLancamentos, ultimoHash } from './repositories/ledger'
import { inserirPedidosNfse, marcarParaCancelar } from './repositories/nfse'
import { inserirHistoricoOfertas } from './repositories/ofertas-historico'
import { carregarEstado, estaVazio, persistirEstado } from './repositories/state'
import type { Executor } from './sql'

/**
 * Leitura. Transação somente leitura com instantâneo consistente, sem trava —
 * o polling de 10 s de todas as contas não pode enfileirar atrás das escritas.
 * Banco vazio cai na semeadura, que passa pela trava para que duas primeiras
 * requisições simultâneas não semeiem duas vezes.
 */
export async function lerEstado(executar: Executor): Promise<AppState> {
  const state = await executar((tx) => carregarEstado(tx), { somenteLeitura: true })
  if (!estaVazio(state)) return state
  return (await mutarEstado(executar, (s) => s, { ator: 'sistema' })).state
}

export interface ContextoMutacao {
  /** Quem está fazendo: e-mail da sessão, 'sistema', 'webhook:…', 'cron:…'. */
  ator: string
  /**
   * Quando o ajuste de saldo foi decisão de uma pessoa da equipe, o texto que descreve o lançamento (21/10/2026).
   * Recebe o resultado da mutação, porque o motivo só existe depois de a regra validar o pedido.
   */
  descreverAjuste?: (resultado: unknown) => { email: string; texto: string } | undefined
}

/**
 * Escrita. A ordem dentro da transação é a garantia:
 *   1. trava (`seq` FOR UPDATE) — quem chegar depois espera aqui;
 *   2. carrega o estado JÁ com o commit de quem passou antes;
 *   3. `fn` muta uma cópia;
 *   4. grava a diferença entre o carregado e a cópia;
 *   5. deriva e grava o ledger e a linha de auditoria (M4);
 *   6. commit — e a trava solta.
 */
export async function mutarEstado<T>(
  executar: Executor,
  fn: (state: AppState) => T | Promise<T>,
  contexto: ContextoMutacao = { ator: 'sistema' },
): Promise<{ state: AppState; result: T; nfsePedidas: number; emailsPedidos: number }> {
  return executar(async (tx) => {
    const antes = await carregarEstado(tx, { travar: true })
    const semeadura = estaVazio(antes)
    // `structuredClone` em vez de mutar `antes`: o planejador de diff precisa
    // dos dois retratos.
    //
    // BANCO VAZIO NÃO RENASCE COM DADOS DE DEMONSTRAÇÃO. Até 20/09/2026 esta
    // linha era `semeadura ? seedState() : ...`, e `seedState()` traz sete
    // contas com saldo de milhares de reais, dezenas de moedas e um histórico
    // de negociações inventado. Era o caminho do Postgres, ou seja, PRODUÇÃO:
    // bastava o banco ficar vazio uma vez — limpeza, restauração, projeto novo —
    // para a plataforma inteira renascer com dinheiro que ninguém depositou e
    // moeda que ninguém enviou. Fora de teste o estado nasce vazio, e tudo entra
    // por operação real.
    const inicial = process.env.NODE_ENV === 'test' ? seedState() : estadoVazio()
    const state = semeadura ? inicial : structuredClone(antes)
    const result = await fn(state)
    const ops = await persistirEstado(tx, antes, state)
    congelarComissoes(state, antes.trades.length)

    // Nada gravado (recusa, leitura disfarçada de mutação): nem ledger nem
    // auditoria. Uma trilha cheia de "nada aconteceu" esconde o que aconteceu.
    let nfsePedidas = 0
    let emailsPedidos = 0
    if (ops.length > 0) {
      const agora = Date.now()
      const hashAnterior = await ultimoHash(tx)
      const ctxDerivacao = { antes, depois: state, ops, semeadura, agora, hashAnterior, motivoDoAjuste: contexto.descreverAjuste?.(result) }
      const { lancamentos, ajustes } = derivarLancamentos(ctxDerivacao)
      await inserirLancamentos(tx, lancamentos)
      if (ajustes.length) {
        console.warn(
          `[aurea] ledger: ${ajustes.length} ajuste(s) gravado(s) — saldo alterado sem negociação, depósito ou abertura: ` +
            ajustes.map((a) => `${a.email} (${a.diferenca})`).join(', '),
        )
      }

      const historicoOfertas = derivarHistoricoOfertas(ctxDerivacao)
      if (historicoOfertas.length > 0) {
        await inserirHistoricoOfertas(tx, historicoOfertas)
      }

      // NFS-e (23/10/2026): toda comissão e toda fatura de custódia PAGA pede a sua nota na mesma
      // transação que grava o dinheiro — ou os dois commitam, ou nenhum. O envio à Sefin é depois,
      // fora daqui (src/server/nfse/emissao.ts): o governo fora do ar não desfaz uma negociação.
      // A semeadura de teste não pede nota: aquelas negociações são fixture, não receita.
      if (!semeadura) {
        nfsePedidas = await inserirPedidosNfse(tx, pedidosDeNfse(antes, state, agora), agora)
        // Saque recusado: a tarifa volta ao saldo e a nota dela é cancelada (serviço não prestado).
        const cancelamentos = cancelamentosDeNfse(antes, state)
        if (cancelamentos.length) nfsePedidas += await marcarParaCancelar(tx, cancelamentos, agora)

        // E-mails de movimentação (17/11/2026): o aviso ao cliente nasce na MESMA transação, como a nota —
        // se a mutação desfaz, o e-mail some junto. O envio é depois, fora daqui (src/server/emails/); e
        // `pedirEmailsDaMutacao` nunca derruba a operação (derivação em try/catch, fila num SAVEPOINT).
        emailsPedidos = await pedirEmailsDaMutacao(tx, antes, state, agora, contexto.ator)
      }

      const resumo = resumirParaAuditoria(ops, semeadura, ajustes)
      await registrarAuditoria(tx, {
        createdAt: agora,
        ator: contexto.ator,
        acao: resumo.acao,
        entidade: null,
        entidadeId: null,
        usuariosAfetados: resumo.usuariosAfetados,
        detalhes: { ...resumo.detalhes, lancamentos: lancamentos.length, ...(nfsePedidas ? { nfsePedidas } : {}) },
      })
    }

    return { state, result, nfsePedidas, emailsPedidos }
  })
}

/**
 * As negociações novas ganham a comissão congelada TAMBÉM no objeto devolvido,
 * não só na linha gravada. Sem isto, o estado que a Server Action recebe de
 * volta (e a primeira leitura de um banco recém-semeado) teria Trades sem
 * `fee`, e a leitura seguinte os traria com — o mesmo dado com duas caras,
 * dependendo de quem perguntou. Achado pelo teste de ida e volta.
 *
 * Roda ANTES da derivação do ledger: o lançamento de comissão lê `t.fee`.
 */
function congelarComissoes(state: AppState, aPartirDe: number): void {
  for (const t of state.trades.slice(aPartirDe)) {
    const normalizado = normalizarTrade(t)
    if (t.fee === undefined) t.fee = normalizado.fee
    if (t.feeComprador === undefined) t.feeComprador = normalizado.feeComprador
    if (t.feeVendedor === undefined) t.feeVendedor = normalizado.feeVendedor
  }
}
