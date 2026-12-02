/**
 * Tipos do módulo de notificações (02/12/2026).
 *
 * O que o módulo resolve: toda mensagem que o Real Olímpico manda ao cliente — e-mail e sino dentro do app — passa
 * por UM catálogo de modelos. Cada modelo tem um texto em markdown com `{{campos}}`, um gatilho (o que o causa) e
 * dois interruptores (e-mail e app) que a equipe liga e desliga em /admin/notificacoes. O texto padrão mora no
 * código (`definicoes.ts`); o que a equipe edita grava só a diferença no banco (`aurea.notificacoes_modelos`) e
 * sobrepõe o padrão — o mesmo desenho da configuração do site (`src/server/config/`).
 *
 * O LAYOUT NÃO É EDITÁVEL, de propósito: cabeçalho, faixa dourada, tipografia, botão e rodapé são fixos
 * (`layout.ts`). A equipe escreve o miolo; a moldura da marca sai igual em todo e-mail.
 *
 * Domínio PURO: sem React, sem Next, sem I/O.
 */

/** O visual do aviso: a cor da barrinha sob o título e do ícone no sino. */
export type TomDaNotificacao = 'info' | 'sucesso' | 'atencao' | 'alerta'

export const TONS: readonly TomDaNotificacao[] = ['info', 'sucesso', 'atencao', 'alerta']

export const ROTULO_DO_TOM: Record<TomDaNotificacao, string> = {
  info: 'Informação (dourado)',
  sucesso: 'Deu certo (verde)',
  atencao: 'Atenção (laranja)',
  alerta: 'Alerta (vermelho)',
}

export type CanalDaNotificacao = 'email' | 'app'

/** Todas as notificações que o catálogo conhece. As quatro últimas chaves nascem fora da fila de movimentação. */
export type ChaveDeNotificacao =
  | 'compra'
  | 'venda'
  | 'compra_automatica'
  | 'venda_automatica'
  | 'deposito'
  | 'fatura_paga'
  | 'saque_pedido'
  | 'saque_pago'
  | 'saque_recusado'
  | 'envio_postado'
  | 'envio_recebido'
  | 'moeda_aceita'
  | 'moeda_recusada'
  | 'retirada_postada'
  | 'seguranca_senha'
  | 'seguranca_email'
  | 'seguranca_pix'
  | 'redefinir_senha'
  | 'link_de_acesso'
  | 'boas_vindas'
  | 'cadastro_incompleto'

export type GrupoDeNotificacao = 'negociacao' | 'dinheiro' | 'envios' | 'seguranca' | 'conta'

export const GRUPOS_DE_NOTIFICACAO: ReadonlyArray<{ grupo: GrupoDeNotificacao; rotulo: string; descricao: string }> = [
  { grupo: 'negociacao', rotulo: 'Negociação', descricao: 'Compra e venda de moedas, na hora ou no automático.' },
  { grupo: 'dinheiro', rotulo: 'Dinheiro e custódia', descricao: 'Depósito, pagamento da custódia e saque.' },
  { grupo: 'envios', rotulo: 'Envios, análise e retirada', descricao: 'O caminho da moeda até a custódia, e de volta.' },
  { grupo: 'seguranca', rotulo: 'Segurança e acesso', descricao: 'Senha, e-mail, Pix e os links de entrada.' },
  { grupo: 'conta', rotulo: 'Conta e cadastro', descricao: 'Boas-vindas e o empurrão para completar o cadastro.' },
]

/** Um campo `{{assim}}` que o modelo pode usar: o nome, o que ele traz e como se chama na tela. */
export interface CampoDoModelo {
  chave: string
  rotulo: string
}

/** O texto de um modelo — o padrão do código e o que a equipe edita têm o mesmo formato. */
export interface TextoDoModelo {
  /** Assunto do e-mail. Texto puro com `{{campos}}`. */
  assunto: string
  /** Pré-visualização que a caixa de entrada mostra ao lado do assunto. */
  preheader: string
  /** Título grande do e-mail e título do aviso no sino. */
  titulo: string
  /** O miolo, em markdown (negrito, itálico, listas, citação, link) com `{{campos}}`. */
  corpoMd: string
  /** Botão depois do miolo. Vazio nos dois = sem botão. `botaoUrl` aceita `{{site}}/caminho`, `/caminho` ou https. */
  botaoRotulo: string
  botaoUrl: string
}

export interface DefinicaoDeNotificacao {
  chave: ChaveDeNotificacao
  grupo: GrupoDeNotificacao
  /** O nome na lista do painel. */
  rotulo: string
  /** O gatilho: o que, no sistema, faz esta mensagem existir. É o que a equipe lê para saber quando ela sai. */
  gatilho: string
  /** Em quais canais o modelo existe. Segurança de e-mail antigo, por exemplo, não vai para o sino. */
  canais: readonly CanalDaNotificacao[]
  /**
   * Não pode ser desligada: sem ela, um fluxo da conta quebra (link de senha) ou a regra é "sempre" (aviso de
   * segurança, dinheiro entrando). O painel mostra o interruptor travado e diz por quê.
   */
  travada: boolean
  /** Quando `travada`, o motivo, em uma frase. */
  motivoDaTrava?: string
  /**
   * Rodapé do e-mail: "opcional" leva o caminho para escolher quais avisos receber; "conta" é aviso de segurança da
   * conta; "cadastro" é a mensagem de quem acabou de abrir conta (boas-vindas e o empurrão do cadastro).
   */
  rodape: RodapeDaNotificacao
  tom: TomDaNotificacao
  /** Para onde o clique no sino leva (caminho interno). */
  destinoNoApp: string
  /**
   * Por onde a mensagem sai:
   *  - `fila`: a fila de e-mails (`aurea.emails_pendentes`), disparada pelas movimentações da conta;
   *  - `direto`: o servidor envia na hora, sem fila (os avisos de saque, que já tinham o próprio caminho);
   *  - `supabase`: quem envia é o Supabase Auth (link de senha e de acesso). O painel mostra o texto e o HTML para
   *    colar no modelo do Supabase, mas editar aqui não muda o e-mail que já está no ar;
   *  - `campanha`: a equipe dispara em /admin/notificacoes, para uma lista de contas.
   */
  origem: 'fila' | 'direto' | 'supabase' | 'campanha'
  campos: readonly CampoDoModelo[]
  /** Valores de exemplo, um por campo: a pré-visualização do painel e a suíte usam. Nunca dado de cliente real. */
  exemplo: Readonly<Record<string, string>>
  padrao: TextoDoModelo
}

export type RodapeDaNotificacao = 'opcional' | 'conta' | 'cadastro'

/** O que a equipe gravou de diferente do padrão. Coluna `null` = vale o padrão do código. */
export interface ModeloGravado {
  chave: string
  ativoEmail: boolean | null
  ativoApp: boolean | null
  assunto: string | null
  preheader: string | null
  titulo: string | null
  corpoMd: string | null
  botaoRotulo: string | null
  botaoUrl: string | null
  tom: TomDaNotificacao | null
  atualizadoEm: number
  atualizadoPor: string
}

export type ModelosGravados = Readonly<Record<string, ModeloGravado>>

/** O que a tela e o servidor mandam ao editar um modelo. */
export interface RascunhoDoModelo extends TextoDoModelo {
  tom: TomDaNotificacao
}
