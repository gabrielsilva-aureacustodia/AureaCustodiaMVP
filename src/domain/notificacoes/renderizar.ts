/**
 * Do modelo ao e-mail pronto (02/12/2026): junta o texto vigente de uma notificação, os valores dos `{{campos}}` e a
 * moldura travada, e devolve tudo o que os canais precisam — assunto, HTML, texto puro e o resumo do sino.
 *
 * Duas funções de "o que vale agora" moram aqui e não na tela nem no servidor, porque as duas pontas (o painel que
 * mostra o estado e o despachante que decide enviar) precisam da MESMA resposta:
 *  - `textoVigente`: a coluna gravada pela equipe vence o padrão do código; coluna nula = padrão;
 *  - `canalAtivo`: um modelo "travado" não desliga (o painel nem oferece o interruptor), e um canal que o modelo não
 *    tem (e-mail de segurança antigo no sino) nunca está ativo.
 *
 * Pura, sem I/O. O endereço do site chega por parâmetro.
 */

import { layoutDoEmail, textoDoRodape } from './layout'
import { mdParaHtml, mdParaTexto, preencher, resumir, urlSegura, type ContextoDeCampos } from './texto'
import type { CanalDaNotificacao, DefinicaoDeNotificacao, ModeloGravado, RascunhoDoModelo } from './tipos'

/** O texto que vale agora: o gravado pela equipe, campo a campo, ou o padrão do código. */
export function textoVigente(def: DefinicaoDeNotificacao, gravado?: ModeloGravado | null): RascunhoDoModelo {
  const p = def.padrao
  return {
    assunto: gravado?.assunto ?? p.assunto,
    preheader: gravado?.preheader ?? p.preheader,
    titulo: gravado?.titulo ?? p.titulo,
    corpoMd: gravado?.corpoMd ?? p.corpoMd,
    botaoRotulo: gravado?.botaoRotulo ?? p.botaoRotulo,
    botaoUrl: gravado?.botaoUrl ?? p.botaoUrl,
    tom: gravado?.tom ?? def.tom,
  }
}

/** O canal está ligado? Travada = sempre; canal que o modelo não tem = nunca; fora isso, vale o interruptor. */
export function canalAtivo(def: DefinicaoDeNotificacao, gravado: ModeloGravado | null | undefined, canal: CanalDaNotificacao): boolean {
  if (!def.canais.includes(canal)) return false
  if (def.travada) return true
  const escolha = canal === 'email' ? gravado?.ativoEmail : gravado?.ativoApp
  return escolha ?? true
}

/** O modelo tem texto diferente do padrão? A tela usa para mostrar "Editado" e oferecer "Restaurar padrão". */
export function foiEditado(def: DefinicaoDeNotificacao, gravado: ModeloGravado | null | undefined): boolean {
  if (!gravado) return false
  const v = textoVigente(def, gravado)
  const p = def.padrao
  return (
    v.assunto !== p.assunto ||
    v.preheader !== p.preheader ||
    v.titulo !== p.titulo ||
    v.corpoMd !== p.corpoMd ||
    v.botaoRotulo !== p.botaoRotulo ||
    v.botaoUrl !== p.botaoUrl ||
    v.tom !== def.tom
  )
}

export interface NotificacaoRenderizada {
  assunto: string
  preheader: string
  titulo: string
  /** O miolo em markdown, já com os campos preenchidos. */
  corpoMd: string
  botao: { rotulo: string; url: string } | null
  /** O e-mail inteiro, com a moldura. */
  html: string
  /** A mesma mensagem sem marcação. */
  texto: string
  /** A primeira frase, para o sino. */
  resumo: string
}

/** Uma linha só: assunto e título não aceitam quebra de linha (cabeçalho de e-mail). */
function umaLinha(s: string): string {
  return s.replace(/\s*[\r\n]+\s*/g, ' ').trim()
}

export function renderizar(
  def: DefinicaoDeNotificacao,
  texto: RascunhoDoModelo,
  ctx: ContextoDeCampos,
  site: string,
): NotificacaoRenderizada {
  const raiz = site.replace(/\/$/, '')
  const campos: ContextoDeCampos = { site: raiz, ...ctx }

  const assunto = umaLinha(preencher(texto.assunto, campos))
  const preheader = umaLinha(preencher(texto.preheader, campos))
  const titulo = umaLinha(preencher(texto.titulo, campos))
  const corpoMd = preencher(texto.corpoMd, campos, { markdown: true })

  const rotulo = umaLinha(preencher(texto.botaoRotulo, campos))
  const urlCrua = umaLinha(preencher(texto.botaoUrl, campos))
  const url = urlCrua ? urlSegura(urlCrua, raiz) : null
  const botao = rotulo && url ? { rotulo, url } : null

  const html = layoutDoEmail({
    titulo,
    preheader,
    tom: texto.tom,
    corpoHtml: mdParaHtml(corpoMd, raiz),
    botao,
    rodape: def.rodape,
    site: raiz,
  })

  const rodape = textoDoRodape(def.rodape, raiz)
  const textoPuro = [
    titulo,
    mdParaTexto(corpoMd, raiz),
    botao ? `${botao.rotulo}: ${botao.url}` : '',
    `${rodape.texto} ${rodape.link.rotulo}: ${rodape.link.url}`,
    'Real Olímpico',
  ]
    .filter((p) => p !== '')
    .join('\n\n')

  return { assunto, preheader, titulo, corpoMd, botao, html, texto: textoPuro, resumo: resumir(corpoMd) }
}
