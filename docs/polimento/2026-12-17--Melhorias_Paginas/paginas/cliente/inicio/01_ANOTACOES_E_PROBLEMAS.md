# /inicio — anotações e problemas (capturas de produção, 17/12/2026)

> Página: `/inicio`, painel do cliente logado. Arquivo de código: `src/app/(app)/inicio/page.tsx`.
> Capturas: `prints/anonimizados/` (nome e saudação tapados) e `prints/anotados/` (com os números desta legenda).
> Captura feita no navegador interno, **só leitura**, na conta real do sócio que testa (saldo R$ 0,00). Nenhum botão de ação foi clicado.

## Legenda das marcações

| nº | Onde | Problema | Gravidade |
|---|---|---|---|
| **1** | cabeçalho e faixa | **Saldo aparece duas vezes na mesma tela**: "SALDO R$ 0,00" no cabeçalho e "Saldo disponível R$ 0,00" na faixa. Quem lê não sabe qual é o certo, e a faixa já diz tudo. | média |
| **2** | faixa e "O mercado hoje" | **Mesmo rótulo, dois números diferentes**: "Moedas em custódia" da conta (0, a conta do cliente) e "Moedas em custódia" da plataforma (263, total de todos). O cliente lê os dois como se fossem o mesmo. | **alta** |
| **3** | cartão "Enviar moeda para custódia" | **Promessa proibida**: "com total segurança". O brandbook §1.3 diz "confiança se mostra, não se promete". | **alta** (texto jurídico) |
| **4** | canto inferior direito | **Botão flutuante de atendimento cobre conteúdo**: no celular cobre o fim do texto de "Meus recibos" e o cartão de última negociação; no desktop, a ponta do cartão de última negociação. | média |
| **5** | canto inferior direito | **Botão "?" e pílula "Ver tutorial desta página" sobrepostos**: no celular, o botão "?" cai em cima da borda do cartão de última negociação; no desktop, a pílula fica no rodapé da área de conteúdo. | média |
| **6** | cartão "Última negociação" | **Jargão técnico**: "10s" com um ponto verde. É o intervalo de atualização, não uma informação para o cliente. Além disso, o valor "R$ 150,00 · Entrega da Bandeira Olímpica" quebra em duas linhas. | média |
| **7** | cartões de moeda | **Jargão**: "Mediana dos anúncios à venda". O brandbook §11 pede "valor estimado", e a regra do produto diz "mediana de 24 h". | média |
| **8** | cartões de moeda | **Rótulo longo e fonte pequena**: "Referência de mercado externo — flor de cunho", com a fonte e a data em texto de 11 px. Difícil de ler e sem ação. | baixa |
| **9** | celular, meio da página | **Faixa "Instale o Real Olímpico" fica por cima do conteúdo**: ocupa a parte de baixo da tela e esconde "Última negociação" e a foto das moedas. Tem os botões "Como instalar" e "Agora não" e não se fecha ao rolar. | **alta** (no celular) |

## Detalhe por problema

### 1. Saldo repetido
- Onde no código: `components/shell/Topbar.tsx` (chip do usuário, linha `ubal`) e `components/home/ResumoDaConta.tsx` (`ro-valor`).
- Por que existe: a topbar mostra o saldo em todas as telas logadas; o `/inicio` repete o mesmo número em destaque.
- Decisão proposta: **o saldo fica no destaque do `/inicio`** (é o dado mais importante da tela, brandbook §1.3 item 1). A topbar mostra só o nome, em telas que não são o painel. No `/inicio`, o chip do cabeçalho não repete o saldo.

### 2. Dois "Moedas em custódia"
- Onde no código: `components/home/ResumoDaConta.tsx` (conta do cliente, `me.coins.length`) e `components/home/HomeStats.tsx` (total da plataforma, `state.publico.totalMoedas`).
- Decisão proposta: o da plataforma muda para **"Moedas guardadas no Real Olímpico"** (número de todos, deixa claro que é o total), e o da conta fica "Moedas em custódia" (o que é meu). Os dois ficam em seções diferentes e com sobretítulo próprio.

### 3. "com total segurança"
- Onde no código: `components/home/HomeBlocks.tsx`, cartão "Enviar moeda para custódia".
- Texto novo proposto: **"Envie suas moedas para o cofre. Você recebe o recibo de custódia."** (sem promessa; mostra o que acontece, brandbook §1.3 item 2).
- Revisar com a regra de vocabulário (§11): nenhuma palavra proibida.

### 4 e 5. Flutuantes sobre o conteúdo
- Onde no código: `components/atendimento/BotaoAtendimento.tsx` (flutuante do atendimento, presente em todo o `(app)/layout.tsx`); `components/tutorial/*` (pílula "Ver tutorial desta página" e o botão "?" do celular).
- Decisão proposta: **um único flutuante** no celular (atendimento), recolhido por padrão, com a área inferior da tela reservada (`padding-bottom` do conteúdo). O tutorial sai do canto e vai para o cabeçalho da página, como item de ajuda, sem sobrepor cartão.

### 6. "10s" e valor da última negociação
- Onde no código: `components/home/HomeStats.tsx`, rótulo `sync-dot`.
- Decisão proposta: remover "10s" e o ponto verde. Rótulo "Última negociação" e, abaixo, o valor e o nome da moeda em linhas separadas, para não quebrar no meio.

### 7 e 8. Rótulos da mediana e da referência externa
- Onde no código: `components/home/BlocosDeMoedas.tsx`.
- Textos propostos: **"Valor estimado (mediana de 24 h)"**; **"Referência externa: flor de cunho"** com a fonte e a data em 13 px, na mesma linha do valor.
- O cálculo não muda (vem de `destaqueDeMercado`, regra de domínio).

### 9. Faixa de instalação sobre o conteúdo
- Onde no código: `components/pwa/AvisoDeInstalacao.tsx`.
- Decisão proposta: a faixa vira **um aviso pequeno no fim da página** (não fixo) e só aparece depois que a pessoa já viu o `/inicio` uma vez. "Agora não" continua valendo 7 dias (regra existente).
- Não tira o recurso: só sai do caminho da leitura.

## Textos e erros (resumo; detalhe em `05_TEXTOS_ERROS_E_LEGIBILIDADE.md`)
- "com total segurança" (promessa proibida).
- "Moedas em custódia" repetido com significados diferentes.
- "Mediana dos anúncios à venda" (jargão).
- "10s" (detalhe técnico).
- "Acesse e gerencie seus recibos digitais de forma fácil" (enchimento: "de forma fácil" não diz nada).

## Medidas que valem para a página toda
- Alvos de toque: os flutuantes têm 44 px ou mais (ok); a pílula de tutorial é o que mais se aproxima da borda de outro cartão.
- Contraste: texto secundário "Veja ofertas de venda e de compra" é `--ro-texto-suave` (ok no escuro, 7,05:1).
- Hierarquia: um botão dourado ("Ver o mercado agora" / "Enviar minha primeira moeda") — ok, cumpre §4.5.
- Ouro em números: "R$ 200,00" e "R$ 130,00" nos cartões de moeda são dourados em serifa (permitido, §4.5: número principal em serifa). Só observado, não mexer agora.
