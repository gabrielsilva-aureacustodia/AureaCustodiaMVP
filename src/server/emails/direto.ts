/* ============================================================================
 * ATENÇÃO — MÓDULO EXCLUSIVO DE SERVIDOR.
 * ==========================================================================*/

import 'server-only'

import { definicaoDe } from '@/domain/notificacoes/definicoes'
import { canalAtivo } from '@/domain/notificacoes/renderizar'
import type { ContextoDeCampos } from '@/domain/notificacoes/texto'
import type { ModelosGravados } from '@/domain/notificacoes/tipos'
import { enviarEmail } from '@/lib/email'
import { bancoConfigurado, executarNoBanco } from '@/server/db/client'

import { montarNotificacao } from './modelos'
import { gravarNotificacaoDoApp, lerModelosGravados } from './notificacoes-repo'

/**
 * Notificação que NÃO passa pela fila: o servidor monta e manda na hora (os avisos de saque, que já tinham o
 * próprio caminho antes do módulo — `src/server/saques/avisos.ts`). Usa o MESMO catálogo, os mesmos modelos
 * editados e os mesmos interruptores do painel; só não tem fila nem nova tentativa, porque quem chama já roda
 * depois de o fato estar gravado e dentro de try/catch.
 *
 * Nunca lança: aviso que não saiu jamais desfaz o saque. Devolve se o e-mail foi entregue ao provedor.
 */
export async function enviarNotificacaoDireta(pedido: {
  chave: string
  /** A identidade do evento, para o sino não nascer duas vezes ("saque-pago:SAQ-1"). */
  eventoId: string
  para: string
  campos: ContextoDeCampos
}): Promise<boolean> {
  try {
    const def = definicaoDe(pedido.chave)
    if (!def) return false
    let modelos: ModelosGravados = {}
    if (bancoConfigurado()) modelos = await executarNoBanco((tx) => lerModelosGravados(tx))
    const montado = montarNotificacao(pedido.chave, pedido.campos, modelos)

    if (bancoConfigurado() && canalAtivo(def, modelos[pedido.chave], 'app')) {
      try {
        await executarNoBanco((tx) =>
          gravarNotificacaoDoApp(
            tx,
            { chave: pedido.eventoId, userEmail: pedido.para, tipo: pedido.chave, titulo: montado.titulo, resumo: montado.resumo, destino: montado.destino, tom: montado.tom },
            Date.now(),
          ),
        )
      } catch (err) {
        console.error(`[notificacoes] o sino de ${pedido.eventoId} não foi criado:`, err)
      }
    }

    if (!canalAtivo(def, modelos[pedido.chave], 'email')) return false
    const r = await enviarEmail({ para: pedido.para, assunto: montado.assunto, texto: montado.texto, html: montado.html, idempotencyKey: pedido.eventoId })
    return r.ok
  } catch (err) {
    console.error(`[notificacoes] aviso ${pedido.eventoId} não saiu:`, err)
    return false
  }
}
