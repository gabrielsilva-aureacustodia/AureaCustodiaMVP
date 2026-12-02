/**
 * O despacho: tira da fila o que está pendente, monta o texto, manda e registra o resultado.
 *
 * O executor do banco e a função de envio chegam POR PARÂMETRO — o mesmo desenho de `mutarEstado` e do
 * processamento de NFS-e. Dois ganhos: a suíte roda tudo no PGlite com um "provedor" que só anota o que recebeu,
 * e este arquivo não tem `server-only` nem importa o provedor (quem o liga é `despacho.ts`).
 *
 * FALHA DE E-MAIL NUNCA DERRUBA NADA. O despacho roda DEPOIS da resposta (`after()` em agendar.ts) e cada linha é
 * tentada dentro de `try/catch`: provedor fora do ar, texto malformado ou erro de gravação viram `ultimo_erro` na
 * linha e uma linha de log — e a próxima linha segue. A linha que falha volta para a fila e é tentada de novo
 * (até `TENTATIVAS_MAXIMAS`, dentro da validade de 24 h).
 *
 * `despacharAgora` é o ramo SEM banco (Redis/memória, só desenvolvimento): não há fila durável, então envia na
 * hora e guarda as chaves já vistas na memória do processo para o mesmo evento não sair duas vezes. Em produção
 * há sempre `POSTGRES_URL`, e este ramo não roda.
 */

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { canalAtivo } from '@/domain/notificacoes/renderizar'
import type { ModelosGravados } from '@/domain/notificacoes/tipos'
import type { MensagemDeEmail, ResultadoDeEnvio } from '@/lib/email/tipos'
import type { Executor } from '@/server/db/sql'

import { expirarAntigos, marcarDesligado, marcarEnviado, registrarFalha, reivindicar } from './fila'
import { montarEmail } from './modelos'
import { gravarNotificacaoDoApp, lerModelosGravados } from './notificacoes-repo'
import type { DadosPorTipo, EventoDeEmail, TipoDeEmail } from './tipos'

export type Enviar = (m: MensagemDeEmail) => Promise<ResultadoDeEnvio>

export interface ResumoDoDespacho {
  /** O provedor aceitou. */
  enviados: number
  /** Não havia provedor configurado: o texto foi só para o log do servidor. */
  simulados: number
  /** O provedor recusou ou o texto não montou; a linha volta para a fila (ou desiste). */
  falhas: number
  /** Pendentes que passaram de 24 h e foram descartadas. */
  expirados: number
  /** O modelo estava desligado no painel: o e-mail não saiu (o sino pode ter sido criado). */
  desligados: number
}

export interface OpcoesDoDespacho {
  agora?: number
  /** Linhas por lote. */
  limite?: number
  /** Teto de linhas por chamada: o `after()` de uma mutação não pode virar um processo longo. */
  maximo?: number
  /** Os modelos gravados. Sem isto, o despacho os lê do banco. */
  modelos?: ModelosGravados
  /**
   * Espera, em ms, depois de cada envio de verdade. O provedor limita as requisições por segundo (plano gratuito: 2/s), e
   * um disparo de campanha põe dezenas de e-mails na fila de uma vez. Padrão 0 para a suíte não esperar; o despacho real
   * (`despacho.ts`) liga. Envio simulado e e-mail desligado não esperam — não falaram com o provedor.
   */
  pausaEntreEnviosMs?: number
}

function mensagemDeErro(e: unknown): string {
  return e instanceof Error ? e.message : 'falha ao enviar e-mail'
}

type EventoSolto = { chave: string; tipo: TipoDeEmail; para: string; dados: unknown }

/**
 * Decide o que o evento pede (e-mail, sino, os dois ou nenhum) e monta o texto. `dados` chega solto do banco; o tipo
 * diz qual modelo vale. Quem muda de ideia depois (a equipe desliga o modelo) vale na HORA do envio, e não na da
 * mutação — por isso a decisão mora aqui e não no gancho que grava a fila.
 */
function preparar(evento: EventoSolto, modelos: ModelosGravados) {
  const def = definicaoDe(evento.tipo)
  if (!def) throw new Error(`tipo de e-mail desconhecido: ${String(evento.tipo)}`)
  const gravado = modelos[evento.tipo]
  return {
    email: canalAtivo(def, gravado, 'email'),
    app: canalAtivo(def, gravado, 'app'),
    montado: montarEmail(evento.tipo, evento.dados as DadosPorTipo[typeof evento.tipo], modelos),
  }
}

function mandar(enviar: Enviar, evento: EventoSolto, montado: ReturnType<typeof preparar>['montado']): Promise<ResultadoDeEnvio> {
  return enviar({
    para: evento.para,
    assunto: montado.assunto,
    texto: montado.texto,
    html: montado.html,
    idempotencyKey: evento.chave,
  })
}

/** Esvazia a fila, um lote por vez, até `maximo` linhas. */
export async function despacharPendentes(
  executar: Executor,
  enviar: Enviar,
  opcoes: OpcoesDoDespacho = {},
): Promise<ResumoDoDespacho> {
  const agora = opcoes.agora ?? Date.now()
  const limite = opcoes.limite ?? 20
  const maximo = opcoes.maximo ?? 100
  const pausa = opcoes.pausaEntreEnviosMs ?? 0
  const resumo: ResumoDoDespacho = { enviados: 0, simulados: 0, falhas: 0, expirados: 0, desligados: 0 }

  resumo.expirados = await executar((tx) => expirarAntigos(tx, agora))
  // Os modelos que a equipe editou, lidos uma vez por chamada. Sem a tabela (migration 060 pendente), valem os padrões.
  const modelos = opcoes.modelos ?? (await executar((tx) => lerModelosGravados(tx)).catch((): ModelosGravados => ({})))

  let processadas = 0
  while (processadas < maximo) {
    const lote = await executar((tx) => reivindicar(tx, { limite: Math.min(limite, maximo - processadas), agora }))
    if (lote.length === 0) break
    for (const linha of lote) {
      processadas += 1
      let resultado: ResultadoDeEnvio
      let desligado = false
      try {
        const p = preparar(linha, modelos)
        // O sino nasce primeiro e à parte: se ele falhar (migration 060 pendente, banco instável), o e-mail ainda sai.
        if (p.app) {
          try {
            await executar((tx) =>
              gravarNotificacaoDoApp(
                tx,
                { chave: linha.chave, userEmail: linha.para, tipo: linha.tipo, titulo: p.montado.titulo, resumo: p.montado.resumo, destino: p.montado.destino, tom: p.montado.tom },
                Date.now(),
              ),
            )
          } catch (e) {
            console.error(`[notificacoes] o sino de ${linha.chave} não foi criado:`, e)
          }
        }
        if (p.email) {
          resultado = await mandar(enviar, linha, p.montado)
        } else {
          desligado = true
          resultado = { ok: true }
        }
      } catch (e) {
        resultado = { ok: false, erro: mensagemDeErro(e) }
      }
      try {
        if (desligado) {
          await executar((tx) => marcarDesligado(tx, linha.id, Date.now()))
          resumo.desligados += 1
        } else if (resultado.ok) {
          await executar((tx) =>
            marcarEnviado(tx, linha.id, { agora: Date.now(), idProvedor: resultado.id ?? null, simulado: Boolean(resultado.simulado) }),
          )
          if (resultado.simulado) resumo.simulados += 1
          else {
            resumo.enviados += 1
            if (pausa > 0) await new Promise((r) => setTimeout(r, pausa))
          }
        } else {
          resumo.falhas += 1
          await executar((tx) => registrarFalha(tx, linha.id, { erro: resultado.erro ?? 'erro desconhecido', agora: Date.now() }))
        }
      } catch (e) {
        // Não conseguir nem anotar o resultado: a reserva expira sozinha e a linha volta à fila.
        console.error(`[emails] não consegui registrar o resultado de ${linha.chave}:`, e)
      }
    }
    if (lote.length < limite) break
  }
  return resumo
}

/** As chaves que este processo já mandou sem fila. `globalThis`: o Next tem mais de um grafo de bundle por processo. */
function chavesVistas(): Set<string> {
  const g = globalThis as typeof globalThis & { __aureaEmailsEnviados?: Set<string> }
  g.__aureaEmailsEnviados ??= new Set<string>()
  return g.__aureaEmailsEnviados
}

/**
 * Sem fila durável: manda cada evento na hora e lembra a chave. Nunca lança.
 * Devolve quantos foram entregues ao provedor (ou ao registro local, que conta como entregue).
 */
export async function despacharAgora(eventos: readonly EventoDeEmail[], enviar: Enviar): Promise<number> {
  const vistas = chavesVistas()
  let entregues = 0
  for (const e of eventos) {
    if (vistas.has(e.chave)) continue
    vistas.add(e.chave)
    try {
      const p = preparar(e, {})
      if (!p.email) continue
      const r = await mandar(enviar, e, p.montado)
      if (r.ok) entregues += 1
      else console.error(`[emails] ${e.chave} não saiu: ${r.erro ?? 'erro desconhecido'}`)
    } catch (err) {
      console.error(`[emails] ${e.chave} não saiu:`, err)
    }
  }
  return entregues
}

/** Só para a suíte: esquece as chaves do ramo sem banco. */
export function esquecerChavesEmMemoria(): void {
  chavesVistas().clear()
}
