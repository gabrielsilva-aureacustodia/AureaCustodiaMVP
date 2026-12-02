/**
 * O LAYOUT TRAVADO do e-mail do Real Olímpico (02/12/2026).
 *
 * Todo e-mail do sistema sai por esta função — o aviso de compra, o link de senha, a campanha de cadastro. A
 * equipe edita o título e o miolo (markdown), nunca a moldura: cabeçalho escuro com o emblema, faixa dourada,
 * tipografia, botão e rodapé são fixos aqui. É o mesmo princípio do layout único de e-mail do IOCUS: um modelo
 * novo não tem como destoar dos que já existem.
 *
 * AS CORES SÃO DA MARCA (src/brand/tokens.css, camada 1): noite-950 #081226 no cabeçalho, ouro-500 #c9a24b na faixa
 * e no botão, pergaminho no fundo. Cliente de e-mail ignora folha de estilo e variável CSS, então os valores vão
 * por extenso e inline, dentro de tabelas (Outlook só confia nelas). A fonte do título é a serifada do site com
 * reserva (Georgia); o corpo usa a pilha do sistema, que todo cliente tem.
 *
 * O LOGO é o arquivo oficial `/brand/logo-real-olimpico-emblema.png` do próprio site — PNG, e não o WebP do app,
 * porque o Outlook não desenha WebP. Nada de logo gerado ou redesenhado.
 *
 * Pura: recebe o endereço do site por parâmetro (não lê `process.env`).
 */

import type { RodapeDaNotificacao, TomDaNotificacao } from './tipos'
import { escaparHtml } from './texto'

export const COR_DO_TOM: Record<TomDaNotificacao, string> = {
  info: '#c9a24b',
  sucesso: '#3fae6a',
  atencao: '#e8913a',
  alerta: '#d05555',
}

export const RAZAO_SOCIAL_NO_RODAPE = 'Real Olímpico · AUREA CUSTODIA LTDA · CNPJ 68.071.452/0001-06'

export type RodapeDoEmail = RodapeDaNotificacao

export function textoDoRodape(rodape: RodapeDoEmail, site: string): { texto: string; link: { rotulo: string; url: string } } {
  const raiz = site.replace(/\/$/, '')
  if (rodape === 'opcional') {
    return {
      texto: 'Você recebe este aviso porque tem uma conta no Real Olímpico. Quer receber menos? Escolha quais avisos chegam até você',
      link: { rotulo: 'nas configurações da conta', url: `${raiz}/conta/configuracoes` },
    }
  }
  if (rodape === 'cadastro') {
    return {
      texto: 'Você recebe esta mensagem porque criou uma conta no Real Olímpico. Alguma dúvida? Fale com a gente',
      link: { rotulo: 'pelo atendimento', url: `${raiz}/atendimento` },
    }
  }
  return {
    texto: 'Este aviso fala da sua conta e sai sempre, por segurança. Não reconhece o que aconteceu? Fale com a gente',
    link: { rotulo: 'pelo atendimento', url: `${raiz}/atendimento` },
  }
}

/** O botão, na tabela que o Outlook entende: fundo no `td`, link por dentro. */
export function botaoDoEmail(rotulo: string, url: string): string {
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px;"><tr>' +
    `<td align="center" bgcolor="#c9a24b" style="background:#c9a24b;border-radius:8px;">` +
    `<a href="${escaparHtml(url)}" style="display:inline-block;padding:14px 30px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#0d1b35;text-decoration:none;">${escaparHtml(rotulo)}</a>` +
    '</td></tr></table>'
  )
}

export interface EntradaDoLayout {
  titulo: string
  /** O texto que a caixa de entrada mostra ao lado do assunto. */
  preheader: string
  tom: TomDaNotificacao
  /** O miolo JÁ em HTML (`mdParaHtml`). Quem chama é responsável por ter escapado o que inseriu. */
  corpoHtml: string
  botao?: { rotulo: string; url: string } | null
  rodape: RodapeDoEmail
  /** Endereço do site, sem barra final. */
  site: string
}

export function layoutDoEmail(e: EntradaDoLayout): string {
  const raiz = e.site.replace(/\/$/, '')
  const rodape = textoDoRodape(e.rodape, raiz)
  const fonteCorpo = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
  const fonteTitulo = "Georgia,'Times New Roman',serif"
  // O preenchimento invisível impede que a caixa de entrada puxe texto do corpo para o lado do assunto.
  const preenchimento = '&nbsp;&zwnj;'.repeat(40)

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escaparHtml(e.titulo)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f1e9;font-family:${fonteCorpo};color:#1b2540;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escaparHtml(e.preheader)}${preenchimento}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1e9;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5dcc4;">
<tr><td bgcolor="#081226" style="background:#081226;padding:20px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:12px;"><img src="${escaparHtml(raiz)}/brand/logo-real-olimpico-emblema.png" width="40" height="40" alt="" style="display:block;border:0;width:40px;height:40px;"></td>
<td style="font-family:${fonteTitulo};font-size:21px;letter-spacing:1px;color:#e3b95c;">Real Olímpico</td>
</tr></table>
</td></tr>
<tr><td height="4" bgcolor="#c9a24b" style="background:#c9a24b;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:34px 28px 6px;">
<h1 style="margin:0;font-family:${fonteTitulo};font-size:27px;line-height:1.25;font-weight:700;color:#0d1b35;">${escaparHtml(e.titulo)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 4px;"><tr><td width="44" height="4" bgcolor="${COR_DO_TOM[e.tom]}" style="background:${COR_DO_TOM[e.tom]};border-radius:2px;font-size:0;line-height:0;">&nbsp;</td></tr></table>
</td></tr>
<tr><td style="padding:14px 28px 8px;font-size:16px;line-height:1.65;color:#1b2540;">
${e.corpoHtml}
${e.botao ? botaoDoEmail(e.botao.rotulo, e.botao.url) : ''}
</td></tr>
<tr><td bgcolor="#f7f5f0" style="background:#f7f5f0;border-top:1px solid #e5dcc4;padding:20px 28px 24px;font-size:12px;line-height:1.6;color:#5b6477;">
<p style="margin:0 0 8px;">${escaparHtml(rodape.texto)} <a href="${escaparHtml(rodape.link.url)}" style="color:#7a5d1c;text-decoration:underline;">${escaparHtml(rodape.link.rotulo)}</a>.</p>
<p style="margin:0;color:#7a8296;">${escaparHtml(RAZAO_SOCIAL_NO_RODAPE)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`
}
