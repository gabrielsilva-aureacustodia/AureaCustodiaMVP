/**
 * O banco das notificações (migration 060): os modelos que a equipe editou, a caixa de entrada do cliente (o sino) e o
 * histórico de envios que o painel mostra.
 *
 * Tudo recebe uma `Consulta` (a transação de quem chama), como a fila (`fila.ts`). Sem `server-only`, para a suíte
 * rodar a SQL de verdade no PGlite.
 *
 * `lerModelosGravados` é tolerante de propósito: se a migration 060 ainda não foi aplicada, a tabela não existe e a
 * leitura devolve "nenhum modelo editado" — o envio segue com os textos padrão em vez de parar. É a mesma defesa do
 * gancho da fila (savepoint), só que aqui basta um `try`: a leitura roda fora da transação do dinheiro.
 */

import type { CanalDaNotificacao, ModeloGravado, ModelosGravados, TomDaNotificacao } from '@/domain/notificacoes/tipos'
import { nomeDoSchema, num, type Consulta } from '@/server/db/sql'

import type { StatusDoEmail } from './fila'

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
const bool = (v: unknown): boolean | null => (v === null || v === undefined ? null : Boolean(v))

function modeloDe(r: Record<string, unknown>): ModeloGravado {
  return {
    chave: String(r.chave),
    ativoEmail: bool(r.ativo_email),
    ativoApp: bool(r.ativo_app),
    assunto: str(r.assunto),
    preheader: str(r.preheader),
    titulo: str(r.titulo),
    corpoMd: str(r.corpo_md),
    botaoRotulo: str(r.botao_rotulo),
    botaoUrl: str(r.botao_url),
    tom: str(r.tom) as TomDaNotificacao | null,
    atualizadoEm: num(r.atualizado_em),
    atualizadoPor: String(r.atualizado_por),
  }
}

/** Todos os modelos que a equipe gravou. Tabela ausente (migration pendente) = nenhum. */
export async function lerModelosGravados(tx: Consulta): Promise<ModelosGravados> {
  const S = nomeDoSchema()
  try {
    const { rows } = await tx.query(`SELECT * FROM ${S}.notificacoes_modelos`)
    return Object.fromEntries(rows.map((r) => [String(r.chave), modeloDe(r)]))
  } catch {
    return {}
  }
}

export interface GravacaoDoModelo {
  chave: string
  /** Colunas já reduzidas à diferença do padrão: `null` = vale o padrão do código. */
  assunto: string | null
  preheader: string | null
  titulo: string | null
  corpoMd: string | null
  botaoRotulo: string | null
  botaoUrl: string | null
  tom: TomDaNotificacao | null
}

/** Grava o texto de um modelo, preservando os interruptores que já estavam gravados. */
export async function gravarTextoDoModelo(tx: Consulta, g: GravacaoDoModelo, ator: string, agora: number): Promise<void> {
  const S = nomeDoSchema()
  await tx.query(
    `INSERT INTO ${S}.notificacoes_modelos
       (chave, assunto, preheader, titulo, corpo_md, botao_rotulo, botao_url, tom, atualizado_em, atualizado_por)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (chave) DO UPDATE SET
       assunto = EXCLUDED.assunto, preheader = EXCLUDED.preheader, titulo = EXCLUDED.titulo,
       corpo_md = EXCLUDED.corpo_md, botao_rotulo = EXCLUDED.botao_rotulo, botao_url = EXCLUDED.botao_url,
       tom = EXCLUDED.tom, atualizado_em = EXCLUDED.atualizado_em, atualizado_por = EXCLUDED.atualizado_por`,
    [g.chave, g.assunto, g.preheader, g.titulo, g.corpoMd, g.botaoRotulo, g.botaoUrl, g.tom, agora, ator],
  )
}

/** Liga ou desliga um canal, preservando o texto gravado. */
export async function gravarInterruptor(
  tx: Consulta,
  chave: string,
  canal: CanalDaNotificacao,
  ligado: boolean,
  ator: string,
  agora: number,
): Promise<void> {
  const S = nomeDoSchema()
  const coluna = canal === 'email' ? 'ativo_email' : 'ativo_app'
  await tx.query(
    `INSERT INTO ${S}.notificacoes_modelos (chave, ${coluna}, atualizado_em, atualizado_por)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (chave) DO UPDATE SET ${coluna} = EXCLUDED.${coluna},
       atualizado_em = EXCLUDED.atualizado_em, atualizado_por = EXCLUDED.atualizado_por`,
    [chave, ligado, agora, ator],
  )
}

/** "Restaurar padrão": apaga o texto gravado. Os interruptores ficam como a equipe os deixou. */
export async function restaurarTextoPadrao(tx: Consulta, chave: string, ator: string, agora: number): Promise<void> {
  const S = nomeDoSchema()
  await tx.query(
    `UPDATE ${S}.notificacoes_modelos
        SET assunto = NULL, preheader = NULL, titulo = NULL, corpo_md = NULL, botao_rotulo = NULL, botao_url = NULL,
            tom = NULL, atualizado_em = $2, atualizado_por = $3
      WHERE chave = $1`,
    [chave, agora, ator],
  )
}

/* ---------- a caixa de entrada do cliente (o sino) ---------- */

export interface NotificacaoDoApp {
  id: number
  tipo: string
  titulo: string
  resumo: string
  destino: string
  tom: TomDaNotificacao
  criadoEm: number
  lida: boolean
}

export interface NovaNotificacaoDoApp {
  chave: string
  userEmail: string
  tipo: string
  titulo: string
  resumo: string
  destino: string
  tom: TomDaNotificacao
}

/** Cria a notificação do sino. A mesma chave de evento nunca cria duas. */
export async function gravarNotificacaoDoApp(tx: Consulta, n: NovaNotificacaoDoApp, agora: number): Promise<boolean> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(
    `INSERT INTO ${S}.notificacoes (chave, user_email, tipo, titulo, resumo, destino, tom, criado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (chave) DO NOTHING
     RETURNING id`,
    [n.chave, n.userEmail, n.tipo, n.titulo.slice(0, 200), n.resumo.slice(0, 400), n.destino, n.tom, agora],
  )
  return rows.length > 0
}

export async function listarNotificacoesDoApp(tx: Consulta, email: string, limite = 30): Promise<NotificacaoDoApp[]> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(
    `SELECT id, tipo, titulo, resumo, destino, tom, criado_em, lida_em
       FROM ${S}.notificacoes WHERE user_email = $1 ORDER BY criado_em DESC, id DESC LIMIT $2`,
    [email, limite],
  )
  return rows.map((r) => ({
    id: num(r.id),
    tipo: String(r.tipo),
    titulo: String(r.titulo),
    resumo: String(r.resumo),
    destino: String(r.destino),
    tom: String(r.tom) as TomDaNotificacao,
    criadoEm: num(r.criado_em),
    lida: r.lida_em !== null && r.lida_em !== undefined,
  }))
}

export async function contarNaoLidas(tx: Consulta, email: string): Promise<number> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(`SELECT count(*) AS n FROM ${S}.notificacoes WHERE user_email = $1 AND lida_em IS NULL`, [email])
  return num(rows[0]?.n ?? 0)
}

/** Marca uma (`id`) ou todas as notificações da conta como lidas. Só mexe nas dela. */
export async function marcarComoLidas(tx: Consulta, email: string, agora: number, id?: number): Promise<void> {
  const S = nomeDoSchema()
  if (id !== undefined) {
    await tx.query(`UPDATE ${S}.notificacoes SET lida_em = $3 WHERE user_email = $1 AND id = $2 AND lida_em IS NULL`, [email, id, agora])
  } else {
    await tx.query(`UPDATE ${S}.notificacoes SET lida_em = $2 WHERE user_email = $1 AND lida_em IS NULL`, [email, agora])
  }
}

/* ---------- o histórico que o painel mostra ---------- */

export interface LinhaDoHistorico {
  id: number
  tipo: string
  para: string
  status: StatusDoEmail
  tentativas: number
  ultimoErro: string | null
  criadoEm: number
  enviadoEm: number | null
}

export async function listarHistoricoDeEnvios(tx: Consulta, opcoes: { tipo?: string; limite?: number } = {}): Promise<LinhaDoHistorico[]> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(
    `SELECT id, tipo, para, status, tentativas, ultimo_erro, criado_em, enviado_em
       FROM ${S}.emails_pendentes
      WHERE ($1::text IS NULL OR tipo = $1)
      ORDER BY id DESC LIMIT $2`,
    [opcoes.tipo ?? null, opcoes.limite ?? 40],
  )
  return rows.map((r) => ({
    id: num(r.id),
    tipo: String(r.tipo),
    para: String(r.para),
    status: String(r.status) as StatusDoEmail,
    tentativas: num(r.tentativas),
    ultimoErro: str(r.ultimo_erro),
    criadoEm: num(r.criado_em),
    enviadoEm: r.enviado_em === null || r.enviado_em === undefined ? null : num(r.enviado_em),
  }))
}

/** Quantos e-mails de cada tipo e situação existem — o quadro de resumo do painel. */
export async function contarPorTipoESituacao(tx: Consulta): Promise<Array<{ tipo: string; status: string; quantidade: number }>> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(`SELECT tipo, status, count(*) AS n FROM ${S}.emails_pendentes GROUP BY tipo, status`)
  return rows.map((r) => ({ tipo: String(r.tipo), status: String(r.status), quantidade: num(r.n) }))
}

/**
 * Quem já recebeu (ou está para receber) um e-mail deste tipo desde `desde`. É o que impede a campanha de insistir:
 * `simulado` (sem chave do provedor) e `desligado` NÃO contam, porque nesses casos o cliente não recebeu nada.
 */
export async function jaAvisadosDesde(tx: Consulta, tipo: string, desde: number): Promise<Set<string>> {
  const S = nomeDoSchema()
  const { rows } = await tx.query(
    `SELECT DISTINCT para FROM ${S}.emails_pendentes WHERE tipo = $1 AND criado_em >= $2 AND status IN ('pendente', 'enviado')`,
    [tipo, desde],
  )
  return new Set(rows.map((r) => String(r.para).trim().toLowerCase()))
}
