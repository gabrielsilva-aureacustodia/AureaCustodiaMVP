/**
 * O CATÁLOGO das notificações do Real Olímpico (02/12/2026): 21 modelos, cada um com o gatilho, os canais, os campos
 * que aceita e o TEXTO PADRÃO. A equipe edita o texto em /admin/notificacoes; o que ela grava sobrepõe este padrão
 * (aurea.notificacoes_modelos), e "restaurar padrão" volta a ler daqui.
 *
 * COMO O TEXTO FOI ESCRITO. A moldura do e-mail (cabeçalho, faixa dourada, rodapé com CNPJ) já é institucional o
 * bastante — por isso o miolo não é. Seguimos a cartilha de copy do Veluna: abrir pelo resultado concreto, e não
 * por "Prezado cliente"; dizer o que aconteceu antes de qualquer explicação; fechar com UM próximo passo pequeno
 * e uma curiosidade (o "cool follow-up"), em vez de "qualquer dúvida, estamos à disposição". Negrito só no que o
 * leitor precisa achar de relance. Cada afirmação aqui é um fato que o sistema sabe; nenhuma promete prazo, ganho ou
 * regra que o código não cumpra.
 *
 * O QUE ESTE ARQUIVO NÃO FAZ: não monta valores (isso é de `src/server/notificacoes/contextos.ts`, que transforma os
 * fatos de cada evento nos `{{campos}}` abaixo) e não envia nada. Domínio puro.
 *
 * VOCABULÁRIO. Marca no masculino ("o Real Olímpico"), e nenhuma das palavras que o jurídico proibiu — a suíte
 * (definicoes.test.ts) varre todos os textos padrão atrás delas.
 */

import type { ChaveDeNotificacao, DefinicaoDeNotificacao, CampoDoModelo } from './tipos'

const f = (chave: string, rotulo: string): CampoDoModelo => ({ chave, rotulo })

const NOME = f('nome', 'Primeiro nome do cliente (vazio se a conta não for achada)')
const MOEDAS = f('moedas', 'Quantidade com a palavra: "2 moedas"')
const MOEDA = f('moeda', 'Tipo da moeda')
const DATA = f('data', 'Data e hora, no fuso de Brasília')
const NOTA_CUSTODIA = f('nota_custodia', 'Frase sobre o 1º mês de custódia incluso (vazia quando não houve)')
const LINHA_RASTREIO = f('linha_rastreio', 'Linha "Código de rastreio: …" (vazia se ainda não há código)')

const EXEMPLO_COMPRA = {
  nome: 'Ana',
  moedas: '2 moedas',
  moeda: 'Entrega da Bandeira Olímpica',
  valor_moedas: 'R$ 400,00',
  comissao: 'R$ 4,00',
  nota_custodia: 'O primeiro mês de custódia (R$ 4,00) já está incluso nesse total.',
  total: 'R$ 408,00',
  data: '02/12/2026 às 14:32',
} as const

const EXEMPLO_VENDA = {
  nome: 'Ana',
  moedas: '2 moedas',
  moeda: 'Entrega da Bandeira Olímpica',
  valor: 'R$ 400,00',
  comissao: 'R$ 4,00',
  liquido: 'R$ 396,00',
  data: '02/12/2026 às 14:32',
} as const

const CAMPOS_COMPRA = [
  NOME,
  MOEDAS,
  MOEDA,
  f('valor_moedas', 'Valor das moedas'),
  f('comissao', 'Comissão do Real Olímpico'),
  NOTA_CUSTODIA,
  f('total', 'Total pago'),
  DATA,
]

const CAMPOS_VENDA = [NOME, MOEDAS, MOEDA, f('valor', 'Valor da venda'), f('comissao', 'Comissão do Real Olímpico'), f('liquido', 'Quanto o cliente recebeu'), DATA]

export const DEFINICOES: readonly DefinicaoDeNotificacao[] = [
  /* ===================== Negociação ===================== */
  {
    chave: 'compra',
    grupo: 'negociacao',
    rotulo: 'Compra concluída',
    gatilho: 'O cliente compra moedas (compra direta, ou o lance dele aceito por ele mesmo na hora).',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro saindo da conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'fila',
    campos: CAMPOS_COMPRA,
    exemplo: EXEMPLO_COMPRA,
    padrao: {
      assunto: 'Compra fechada: {{moedas}} de {{moeda}}',
      preheader: 'Total de {{total}}. Veja por dentro do valor e o que dá para fazer agora.',
      titulo: 'Fechou! Tem moeda nova na sua conta',
      corpoMd: `{{nome|Oi}}, deu certo: **{{moedas}}** de *{{moeda}}* já estão na sua conta.

- Valor das moedas: {{valor_moedas}}
- Comissão do Real Olímpico: {{comissao}}
- **Total pago: {{total}}**

{{nota_custodia}}

Compra registrada em {{data}}.

Agora ela é sua para guardar ou anunciar de novo. Qual vai ser?`,
      botaoRotulo: 'Ver no extrato',
      botaoUrl: '/conta/extrato',
    },
  },
  {
    chave: 'venda',
    grupo: 'negociacao',
    rotulo: 'Venda concluída',
    gatilho: 'O cliente vende moedas (aceita um lance, ou a venda dele é fechada na hora).',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro entrando na conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'fila',
    campos: CAMPOS_VENDA,
    exemplo: EXEMPLO_VENDA,
    padrao: {
      assunto: 'Vendeu! {{liquido}} já estão no seu saldo',
      preheader: '{{moedas}} de {{moeda}} vendidas. O valor já é seu.',
      titulo: 'Vendido. O dinheiro já é seu',
      corpoMd: `{{nome|Oi}}, a sua venda fechou: **{{moedas}}** de *{{moeda}}* por {{valor}}.

- Valor da venda: {{valor}}
- Comissão do Real Olímpico: {{comissao}}
- **Você recebeu: {{liquido}}**

O valor já está no seu saldo, desde {{data}}. Dá para usar em uma compra, na custódia ou num pedido de saque.

Ainda tem moeda parada que poderia estar no mercado?`,
      botaoRotulo: 'Ver meu saldo',
      botaoUrl: '/conta/extrato',
    },
  },
  {
    chave: 'compra_automatica',
    grupo: 'negociacao',
    rotulo: 'Compra no automático',
    gatilho: 'A oferta de compra do cliente, que já estava no mercado, é atendida por um vendedor — sem o cliente estar online.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro saindo da conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'fila',
    campos: CAMPOS_COMPRA,
    exemplo: EXEMPLO_COMPRA,
    padrao: {
      assunto: 'Sua oferta de compra pegou: {{moedas}} de {{moeda}}',
      preheader: 'Alguém aceitou a sua oferta. Total de {{total}}.',
      titulo: 'Sua oferta pegou. A moeda é sua',
      corpoMd: `{{nome|Oi}}, enquanto você estava fora, alguém aceitou a sua oferta de compra. **{{moedas}}** de *{{moeda}}* já estão na sua conta.

- Valor das moedas: {{valor_moedas}}
- Comissão do Real Olímpico: {{comissao}}
- **Total pago: {{total}}**

{{nota_custodia}}

O negócio fechou sozinho, em {{data}}. Você não precisou estar aqui.

Quer deixar outra oferta armada para a próxima?`,
      botaoRotulo: 'Ver minha compra',
      botaoUrl: '/conta/extrato',
    },
  },
  {
    chave: 'venda_automatica',
    grupo: 'negociacao',
    rotulo: 'Venda no automático',
    gatilho: 'A oferta de venda do cliente, que já estava no mercado, é aceita por um comprador — sem o cliente estar online.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro entrando na conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'fila',
    campos: CAMPOS_VENDA,
    exemplo: EXEMPLO_VENDA,
    padrao: {
      assunto: 'Sua oferta de venda pegou: {{liquido}} no saldo',
      preheader: 'Alguém comprou a sua moeda. O valor já está na conta.',
      titulo: 'Alguém comprou a sua moeda',
      corpoMd: `{{nome|Oi}}, a sua oferta de venda foi aceita sem você precisar fazer nada: **{{moedas}}** de *{{moeda}}* por {{valor}}.

- Valor da venda: {{valor}}
- Comissão do Real Olímpico: {{comissao}}
- **Você recebeu: {{liquido}}**

O dinheiro está no seu saldo desde {{data}}.

Sobrou moeda no acervo? Dá para anunciar outra agora.`,
      botaoRotulo: 'Ver meu saldo',
      botaoUrl: '/conta/extrato',
    },
  },

  /* ===================== Dinheiro e custódia ===================== */
  {
    chave: 'deposito',
    grupo: 'dinheiro',
    rotulo: 'Depósito confirmado',
    gatilho: 'O Pix ou o cartão do depósito é confirmado e o valor entra no saldo.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro entrando na conta: quem pagou um Pix e não vê aviso fica na pior dúvida do produto.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'fila',
    campos: [NOME, f('valor', 'Valor depositado'), f('metodo_texto', 'Forma, já com a preposição: " por Pix", " no cartão" ou vazio'), DATA],
    exemplo: { nome: 'Ana', valor: 'R$ 500,00', metodo_texto: ' por Pix', data: '02/12/2026 às 14:32' },
    padrao: {
      assunto: 'Entrou: {{valor}} na sua conta',
      preheader: 'Depósito confirmado. O saldo já está pronto para usar.',
      titulo: 'Dinheiro na conta',
      corpoMd: `{{nome|Oi}}, o seu depósito de **{{valor}}**{{metodo_texto}} foi confirmado em {{data}}.

O saldo já está disponível. Dá para comprar moeda, pagar a custódia ou deixar uma oferta armada.

Já sabe qual moeda vai buscar primeiro?`,
      botaoRotulo: 'Ir para o mercado',
      botaoUrl: '/mercado',
    },
  },
  {
    chave: 'fatura_paga',
    grupo: 'dinheiro',
    rotulo: 'Custódia paga',
    gatilho: 'Uma fatura de custódia passa a paga (saldo, Pix ou cartão).',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'sucesso',
    destinoNoApp: '/conta/faturas',
    origem: 'fila',
    campos: [
      NOME,
      f('valor', 'Valor pago'),
      MOEDAS,
      f('competencia', 'Mês de referência (MM/AAAA)'),
      f('forma', 'Forma de pagamento (vazia se não houver)'),
      DATA,
    ],
    exemplo: { nome: 'Ana', valor: 'R$ 4,00', moedas: '2 moedas', competencia: '12/2026', forma: 'Pix', data: '02/12/2026 às 14:32' },
    padrao: {
      assunto: 'Custódia paga: {{valor}}',
      preheader: 'Recebemos o pagamento da custódia de {{moedas}}. Está tudo em dia.',
      titulo: 'Custódia em dia',
      corpoMd: `{{nome|Oi}}, recebemos **{{valor}}** pela custódia de {{moedas}}, referente a {{competencia}}. Está tudo em dia.

- Forma de pagamento: {{forma|não informada}}
- Pago em: {{data}}

Moeda com a custódia paga fica livre para negociar.

Quer ver quando vence a próxima? A data de cada moeda está na tela de custódia.`,
      botaoRotulo: 'Ver a custódia',
      botaoUrl: '/conta/custodia',
    },
  },
  {
    chave: 'saque_pedido',
    grupo: 'dinheiro',
    rotulo: 'Pedido de saque recebido',
    gatilho: 'O cliente pede um saque: o valor sai do saldo e o pedido entra na fila da equipe.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro saindo da conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'info',
    destinoNoApp: '/conta/extrato',
    origem: 'direto',
    campos: [NOME, f('valor_total', 'Total que saiu do saldo'), f('tarifa', 'Tarifa de saque'), f('valor_liquido', 'Valor que o cliente recebe'), f('prazo', 'Data limite prometida')],
    exemplo: { nome: 'Ana', valor_total: 'R$ 205,00', tarifa: 'R$ 5,00', valor_liquido: 'R$ 200,00', prazo: '07/12/2026' },
    padrao: {
      assunto: 'Recebemos o seu pedido de saque de {{valor_total}}',
      preheader: 'Você recebe {{valor_liquido}} na chave Pix cadastrada, até {{prazo}}.',
      titulo: 'Pedido de saque recebido',
      corpoMd: `{{nome|Oi}}, o seu pedido de saque entrou na fila da nossa equipe.

- Sai do seu saldo: {{valor_total}}
- Tarifa de saque: {{tarifa}}
- **Você recebe na chave Pix: {{valor_liquido}}**
- Prazo: até {{prazo}} (3 dias úteis)

O valor já saiu do saldo e fica reservado para este saque. Cada pedido é conferido pela equipe antes do envio. Se for recusado, o valor volta inteiro para o seu saldo.

Quando o Pix sair, você recebe outro aviso.`,
      botaoRotulo: '',
      botaoUrl: '',
    },
  },
  {
    chave: 'saque_pago',
    grupo: 'dinheiro',
    rotulo: 'Saque pago',
    gatilho: 'A equipe confirma o pagamento do saque (Pix enviado).',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'É dinheiro saindo da conta: o aviso sai sempre.',
    rodape: 'conta',
    tom: 'sucesso',
    destinoNoApp: '/conta/extrato',
    origem: 'direto',
    campos: [NOME, f('valor_liquido', 'Valor pago')],
    exemplo: { nome: 'Ana', valor_liquido: 'R$ 200,00' },
    padrao: {
      assunto: 'Seu saque foi pago: {{valor_liquido}}',
      preheader: 'O Pix já foi enviado para a sua chave.',
      titulo: 'Pix enviado',
      corpoMd: `{{nome|Oi}}, o Pix de **{{valor_liquido}}** foi enviado para a chave que você cadastrou.

Se o valor não aparecer na sua conta, fale com a gente que resolvemos junto: [atendimento](/atendimento).`,
      botaoRotulo: '',
      botaoUrl: '',
    },
  },
  {
    chave: 'saque_recusado',
    grupo: 'dinheiro',
    rotulo: 'Saque recusado',
    gatilho: 'A equipe recusa o pedido de saque (o valor total volta ao saldo).',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'O cliente precisa saber que o pedido não andou e por quê.',
    rodape: 'conta',
    tom: 'atencao',
    destinoNoApp: '/conta',
    origem: 'direto',
    campos: [NOME, f('valor_total', 'Valor do pedido'), f('motivo', 'Motivo informado pela equipe (vazio se não houver)')],
    exemplo: { nome: 'Ana', valor_total: 'R$ 205,00', motivo: 'A chave Pix não pertence ao titular da conta.' },
    padrao: {
      assunto: 'Seu saque de {{valor_total}} não foi concluído',
      preheader: 'O dinheiro não sumiu: voltou inteiro para o seu saldo.',
      titulo: 'O saque não foi concluído',
      corpoMd: `{{nome|Oi}}, não conseguimos concluir o seu saque de **{{valor_total}}**.

> Motivo: {{motivo|não informado}}

O seu dinheiro não sumiu: o valor voltou inteiro para o saldo. Confira os dados de recebimento na sua conta e peça de novo.`,
      botaoRotulo: 'Conferir meus dados',
      botaoUrl: '/conta',
    },
  },

  /* ===================== Envios, análise e retirada ===================== */
  {
    chave: 'envio_postado',
    grupo: 'envios',
    rotulo: 'Envio postado',
    gatilho: 'O envio do cliente para a custódia é postado nos Correios.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'info',
    destinoNoApp: '/envios',
    origem: 'fila',
    campos: [NOME, f('protocolo', 'Protocolo do envio'), MOEDAS, MOEDA, LINHA_RASTREIO],
    exemplo: { nome: 'Ana', protocolo: 'ENV-0042', moedas: '3 moedas', moeda: 'Direitos Humanos', linha_rastreio: 'Código de rastreio: AB123456789BR' },
    padrao: {
      assunto: 'Seu envio {{protocolo}} foi postado',
      preheader: '{{moedas}} a caminho da custódia. A gente avisa quando chegar.',
      titulo: 'Suas moedas estão a caminho',
      corpoMd: `{{nome|Oi}}, os Correios registraram a postagem do envio **{{protocolo}}**: {{moedas}} de *{{moeda}}* a caminho da nossa custódia.

{{linha_rastreio}}

Não precisa ficar conferindo. Quando elas chegarem, você é o primeiro a saber.`,
      botaoRotulo: 'Acompanhar o envio',
      botaoUrl: '/envios',
    },
  },
  {
    chave: 'envio_recebido',
    grupo: 'envios',
    rotulo: 'Envio recebido',
    gatilho: 'A custódia marca o envio como recebido.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'info',
    destinoNoApp: '/envios',
    origem: 'fila',
    campos: [NOME, f('protocolo', 'Protocolo do envio'), MOEDAS, MOEDA],
    exemplo: { nome: 'Ana', protocolo: 'ENV-0042', moedas: '3 moedas', moeda: 'Direitos Humanos' },
    padrao: {
      assunto: 'Chegou: o envio {{protocolo}} está na custódia',
      preheader: 'Agora entra na fila de análise física.',
      titulo: 'Suas moedas chegaram',
      corpoMd: `{{nome|Oi}}, o envio **{{protocolo}}** chegou: {{moedas}} de *{{moeda}}* estão com a gente.

Agora elas entram na fila de análise física. Cada moeda é conferida e você recebe o resultado de uma por uma.

Próximo aviso: o resultado da análise.`,
      botaoRotulo: 'Acompanhar o envio',
      botaoUrl: '/envios',
    },
  },
  {
    chave: 'moeda_aceita',
    grupo: 'envios',
    rotulo: 'Moeda aprovada',
    gatilho: 'A análise física aprova uma ou mais moedas do envio (ou o cadastro direto pelo painel as aceita).',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'sucesso',
    destinoNoApp: '/recibos',
    origem: 'fila',
    campos: [
      NOME,
      f('protocolo', 'Protocolo do envio'),
      MOEDAS,
      MOEDA,
      f('linha_codigos', 'Linha "Códigos: …" com o código de cada moeda (vazia se não houver)'),
      f('nota_primeiro_mes', 'Frase "O primeiro mês de custódia já está pago." (vazia quando não vale)'),
    ],
    exemplo: {
      nome: 'Ana',
      protocolo: 'ENV-0042',
      moedas: '3 moedas',
      moeda: 'Direitos Humanos',
      linha_codigos: 'Códigos: RO-0101, RO-0102, RO-0103',
      nota_primeiro_mes: 'O primeiro mês de custódia já está pago.',
    },
    padrao: {
      assunto: 'Aprovada: {{moedas}} na custódia',
      preheader: 'Passou na análise física. O recibo já está emitido.',
      titulo: 'Passou na análise',
      corpoMd: `{{nome|Oi}}, boa notícia: a análise física aprovou **{{moedas}}** do envio {{protocolo}} (*{{moeda}}*).

{{linha_codigos}}

Elas já estão guardadas na custódia, com recibo emitido. {{nota_primeiro_mes}}

O recibo de cada moeda já está na sua conta. Quer ver?`,
      botaoRotulo: 'Ver meus recibos',
      botaoUrl: '/recibos',
    },
  },
  {
    chave: 'moeda_recusada',
    grupo: 'envios',
    rotulo: 'Moeda não aprovada',
    gatilho: 'A análise física não aprova uma ou mais moedas do envio.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'atencao',
    destinoNoApp: '/envios',
    origem: 'fila',
    campos: [NOME, f('protocolo', 'Protocolo do envio'), MOEDAS, MOEDA, f('motivo', 'Motivos da recusa (vazio se não houver)')],
    exemplo: { nome: 'Ana', protocolo: 'ENV-0042', moedas: '1 moeda', moeda: 'Direitos Humanos', motivo: 'Marcas de oxidação na face principal.' },
    padrao: {
      assunto: 'Resultado da análise do envio {{protocolo}}',
      preheader: 'Uma parte do envio não foi aprovada. Veja o motivo.',
      titulo: 'Nem toda moeda passou na análise',
      corpoMd: `{{nome|Oi}}, a análise física do envio **{{protocolo}}** terminou. Sobre {{moedas}} de *{{moeda}}*: não foi aprovada.

> Motivo: {{motivo|não informado}}

Sabemos que não é a notícia que você queria. Se algo não bateu com o que você conhece da moeda, comece pelo [atendimento](/atendimento).`,
      botaoRotulo: 'Ver o envio',
      botaoUrl: '/envios',
    },
  },
  {
    chave: 'retirada_postada',
    grupo: 'envios',
    rotulo: 'Retirada postada',
    gatilho: 'A moeda sai da custódia e é postada nos Correios para o endereço do cliente.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'opcional',
    tom: 'info',
    destinoNoApp: '/retirada',
    origem: 'fila',
    campos: [NOME, f('retirada_id', 'Identificador da retirada'), f('moeda_id', 'Código da moeda'), LINHA_RASTREIO],
    exemplo: { nome: 'Ana', retirada_id: 'RET-0007', moeda_id: 'RO-0101', linha_rastreio: 'Código de rastreio: AB123456789BR' },
    padrao: {
      assunto: 'Sua moeda saiu da custódia e está a caminho',
      preheader: 'Postada nos Correios para o endereço que você informou.',
      titulo: 'Moeda a caminho de você',
      corpoMd: `{{nome|Oi}}, a moeda **{{moeda_id}}** saiu da custódia e foi postada nos Correios, no endereço que você informou (retirada {{retirada_id}}).

{{linha_rastreio}}

Quando o carteiro tocar, ela estará de volta com você.`,
      botaoRotulo: 'Acompanhar a retirada',
      botaoUrl: '/retirada',
    },
  },

  /* ===================== Segurança e acesso ===================== */
  {
    chave: 'seguranca_senha',
    grupo: 'seguranca',
    rotulo: 'Senha alterada',
    gatilho: 'A senha da conta é trocada.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'Aviso de segurança: sai sempre, para o dono da conta poder reagir.',
    rodape: 'conta',
    tom: 'alerta',
    destinoNoApp: '/conta/configuracoes',
    origem: 'fila',
    campos: [NOME, f('quando', 'Data e hora da alteração')],
    exemplo: { nome: 'Ana', quando: '02/12/2026 às 14:32' },
    padrao: {
      assunto: 'A senha da sua conta foi alterada',
      preheader: 'Foi você? Então está tudo certo. Se não foi, fale com a gente agora.',
      titulo: 'Sua senha mudou',
      corpoMd: `{{nome|Oi}}, a senha da sua conta no Real Olímpico foi alterada em {{quando}}.

**Foi você?** Então não precisa fazer nada.

**Não foi você?** Fale com a gente agora: [atendimento](/atendimento). Quanto mais rápido, melhor.`,
      botaoRotulo: '',
      botaoUrl: '',
    },
  },
  {
    chave: 'seguranca_email',
    grupo: 'seguranca',
    rotulo: 'E-mail da conta alterado',
    gatilho: 'O e-mail da conta é trocado. O aviso vai para o endereço ANTERIOR.',
    canais: ['email'],
    travada: true,
    motivoDaTrava: 'Aviso de segurança: sai sempre, para o dono da conta poder reagir.',
    rodape: 'conta',
    tom: 'alerta',
    destinoNoApp: '/conta/configuracoes',
    origem: 'fila',
    campos: [NOME, f('quando', 'Data e hora da alteração')],
    exemplo: { nome: 'Ana', quando: '02/12/2026 às 14:32' },
    padrao: {
      assunto: 'O e-mail da sua conta foi alterado',
      preheader: 'Você está recebendo este aviso no endereço anterior.',
      titulo: 'O e-mail da sua conta mudou',
      corpoMd: `{{nome|Oi}}, o e-mail da sua conta no Real Olímpico foi alterado em {{quando}}. Você está recebendo este aviso no endereço anterior.

**Foi você?** Então não precisa fazer nada.

**Não foi você?** Fale com a gente agora: [atendimento](/atendimento).`,
      botaoRotulo: '',
      botaoUrl: '',
    },
  },
  {
    chave: 'seguranca_pix',
    grupo: 'seguranca',
    rotulo: 'Chave Pix alterada',
    gatilho: 'A chave Pix de recebimento da conta é trocada.',
    canais: ['email', 'app'],
    travada: true,
    motivoDaTrava: 'Aviso de segurança: é por essa chave que o dinheiro sai da conta.',
    rodape: 'conta',
    tom: 'alerta',
    destinoNoApp: '/conta',
    origem: 'fila',
    campos: [NOME, f('quando', 'Data e hora da alteração'), f('chave_mascarada', 'A nova chave, já mascarada ("terminada em 1234")')],
    exemplo: { nome: 'Ana', quando: '02/12/2026 às 14:32', chave_mascarada: 'terminada em 1234' },
    padrao: {
      assunto: 'A chave Pix da sua conta foi alterada',
      preheader: 'Nova chave {{chave_mascarada}}. Foi você?',
      titulo: 'Sua chave Pix mudou',
      corpoMd: `{{nome|Oi}}, a chave Pix de recebimento da sua conta foi alterada em {{quando}}. A nova chave está {{chave_mascarada}}.

**Foi você?** Então não precisa fazer nada.

**Não foi você?** Fale com a gente agora, antes de qualquer saque: [atendimento](/atendimento).`,
      botaoRotulo: '',
      botaoUrl: '',
    },
  },
  {
    chave: 'redefinir_senha',
    grupo: 'seguranca',
    rotulo: 'Link para criar senha nova',
    gatilho: 'O cliente pede "Esqueci minha senha" na tela de entrada.',
    canais: ['email'],
    travada: true,
    motivoDaTrava: 'Sem este e-mail ninguém recupera a conta.',
    rodape: 'conta',
    tom: 'info',
    destinoNoApp: '/entrar',
    origem: 'supabase',
    campos: [f('link', 'O link de redefinição (o Supabase preenche)')],
    exemplo: { link: 'https://realolimpico.com.br/auth/exemplo' },
    padrao: {
      assunto: 'Crie uma senha nova para a sua conta',
      preheader: 'Um clique e você escolhe a senha nova.',
      titulo: 'Vamos criar a sua senha nova',
      corpoMd: `Pediram um link para criar uma senha nova na sua conta do Real Olímpico. Se foi você, é só clicar no botão abaixo.

Se não foi você, ignore este e-mail: nada muda na sua conta e a senha de hoje continua valendo.

O link vale por tempo limitado e funciona uma vez só.`,
      botaoRotulo: 'Criar senha nova',
      botaoUrl: '{{link}}',
    },
  },
  {
    chave: 'link_de_acesso',
    grupo: 'seguranca',
    rotulo: 'Link de acesso por e-mail',
    gatilho: 'O cliente pede o link de acesso (confirmar o e-mail ou entrar sem senha).',
    canais: ['email'],
    travada: true,
    motivoDaTrava: 'Sem este e-mail quem entra por link fica do lado de fora.',
    rodape: 'conta',
    tom: 'info',
    destinoNoApp: '/entrar',
    origem: 'supabase',
    campos: [f('link', 'O link de acesso (o Supabase preenche)')],
    exemplo: { link: 'https://realolimpico.com.br/auth/exemplo' },
    padrao: {
      assunto: 'Seu link para entrar no Real Olímpico',
      preheader: 'Um clique e você está dentro, sem digitar senha.',
      titulo: 'Um clique e você entra',
      corpoMd: `Você pediu um link para entrar na sua conta do Real Olímpico. Clique no botão e pronto: sem senha para lembrar.

Se não foi você, ignore este e-mail. Ninguém entra na sua conta só com ele na caixa de entrada.

O link vale por tempo limitado e funciona uma vez só.`,
      botaoRotulo: 'Entrar na minha conta',
      botaoUrl: '{{link}}',
    },
  },

  /* ===================== Conta e cadastro ===================== */
  {
    chave: 'boas_vindas',
    grupo: 'conta',
    rotulo: 'Boas-vindas',
    gatilho: 'Uma conta nova é criada.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'cadastro',
    tom: 'info',
    destinoNoApp: '/conta',
    origem: 'fila',
    campos: [NOME],
    exemplo: { nome: 'Ana' },
    padrao: {
      assunto: 'Sua conta no Real Olímpico está pronta',
      preheader: 'Três coisas para fazer agora, a primeira abre todas as outras.',
      titulo: 'Bem-vindo ao Real Olímpico',
      corpoMd: `{{nome|Oi}}, a sua conta está criada. A partir de agora, as moedas olímpicas que você guarda ficam com a gente, em custódia física, e você acompanha tudo pelo site.

Três coisas para fazer agora:

1. **Completar o cadastro.** É ele que libera depósito, compra, venda e saque.
2. **Enviar suas moedas para a custódia.** O frete dos Correios é pago no site e a etiqueta sai pronta para você imprimir.
3. **Dar uma volta pelo mercado.** Dá para ver o que está à venda antes de decidir qualquer coisa.

Comece pelo cadastro: ele abre o resto.`,
      botaoRotulo: 'Completar meu cadastro',
      botaoUrl: '/conta',
    },
  },
  {
    chave: 'cadastro_incompleto',
    grupo: 'conta',
    rotulo: 'Cadastro incompleto (campanha)',
    gatilho:
      'A equipe dispara a campanha em /admin/notificacoes para as contas com cadastro incompleto. Cada conta recebe uma vez por disparo.',
    canais: ['email', 'app'],
    travada: false,
    rodape: 'cadastro',
    tom: 'atencao',
    destinoNoApp: '/conta',
    origem: 'campanha',
    campos: [NOME, f('faltam', 'Lista (uma linha "- item" por pendência) do que falta no cadastro da conta')],
    exemplo: { nome: 'Ana', faltam: '- CPF\n- Telefone\n- Endereço completo\n- Chave Pix para saque' },
    padrao: {
      assunto: 'Sua conta ainda só olha. Falta pouco para ela operar',
      preheader: 'Sem o cadastro completo, não dá para comprar, vender nem sacar. Veja o que falta.',
      titulo: 'Sua conta está a poucos dados de operar',
      corpoMd: `{{nome|Oi}}, você criou a conta no Real Olímpico, mas ela ainda **só consegue olhar**. Comprar, vender, depositar, enviar moeda para a custódia e sacar: nada disso abre enquanto o cadastro não estiver completo.

O que falta no seu:

{{faltam}}

## Por que pedimos isso

A gente guarda moeda e movimenta dinheiro de verdade. Cada moeda e cada Pix precisam ter um dono identificado, e o saque só vai para uma chave Pix do titular da conta. O cadastro completo é o que garante que a moeda e o dinheiro cheguem à pessoa certa: quem compra, quem vende e quem recebe.

## E se eu só quiser olhar?

Tudo bem, é uma escolha. Só vale saber que, com a conta só olhando, você não consegue aceitar uma oferta no momento em que ela aparece.

Completar o cadastro não custa nada, não obriga você a enviar moeda e não cria nenhuma cobrança.

Quando o último dado for salvo, a conta abre por inteiro. Qual vai ser a primeira moeda?`,
      botaoRotulo: 'Liberar minha conta',
      botaoUrl: '/conta',
    },
  },
]

const POR_CHAVE: ReadonlyMap<ChaveDeNotificacao, DefinicaoDeNotificacao> = new Map(DEFINICOES.map((d) => [d.chave, d]))

export function definicaoDe(chave: string): DefinicaoDeNotificacao | undefined {
  return POR_CHAVE.get(chave as ChaveDeNotificacao)
}

export function chavesDeNotificacao(): ChaveDeNotificacao[] {
  return DEFINICOES.map((d) => d.chave)
}
