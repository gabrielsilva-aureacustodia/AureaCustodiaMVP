# Relatório de execução — manutenção de 17/12/2026

Chat: CONTROLE da manutenção · repositório `C:\dev\AureaCustodiaMVP`, branch `main`.
Complementa o plano `MD_EXECUCAO_2026-12-17--correcoes-saldo-isencao-frete.md` (o "o que" e o "porquê" de cada item) e o relatório de uma página `docs/diario/2026-12-17/RELATORIO_CORRECOES_1_PAGINA.html`.
Este arquivo é o fechamento: **tudo o que foi executado, tudo o que foi conferido no site de verdade e o que ainda falta.**

## 0. Em uma frase

Os pedidos do Gabriel e do Rogério de 17/12 estão **no ar** (commit `b3374bc`, deploy READY, sem erro de runtime). A conferência de hoje à noite, feita no navegador logado, achou **uma sobra de texto** e **dois defeitos antigos**; depois da resposta do Gabriel, a **segunda rodada (20h, commit `d614090`)** cobrou agora as 5 faturas de dezembro que o saldo já cobria, corrigiu o **Mercado vazio para o cliente** e fez a **fatura do 1º mês de um envio que não acontece sumir** (caso da Cristiana). Na **terceira rodada (20h40, commit `aa900d1`)**, com a resposta "Cliente e Admin", o **extrato passou a mostrar cada ajuste da equipe na data dele** (2.6). **Não há mais nenhum achado técnico aberto: sobram só decisões do Gabriel e do contador (seção 6).**

> **Segunda rodada, 17/12 às 20h** (resposta do Gabriel ao relatório): "rode a cobrança dessas contas agora", "a fatura deve sumir se após 3 dias o envio não acontecer de verdade" e "sim, corrija o Mercado". O que foi feito está em 2.5; o que foi conferido, em 3.1. **Terceira rodada, às 20h40:** o Gabriel respondeu "Cliente e Admin" à pergunta sobre o extrato; o que foi feito está em 2.6 e o que foi conferido, em 3.2.

## 1. Pedidos × o que foi entregue

| # | Pedido (17/12/2026) | Entrega | Estado |
|---|---|---|---|
| 1 | Conferir se os subchats de novembro foram resolvidos (repositório, admin e plataforma de verdade) | 5 branches mescladas na `main`; migrations até a 060 aplicadas (53); NFS-e, e-mails, envio cancelado e acréscimo de frete conferidos no banco e, hoje à noite, nas telas do Admin e do cliente | **Feito** |
| 2 | Áudios do Rogério — saldo dentro do site é um número só (15/12, dois áudios) | `resumoDeSaldos` soma todas as contas; sumiram "Contas da própria empresa", "fora do saldo dos clientes" e o selo da lista; Financeiro e Usuários mostram o mesmo número | **Feito** (sobra no Indicadores corrigida hoje, ver 4.1) |
| 3 | Print 1: isenção do 1º mês de custódia — existe para outros? Só Rogério (CEO) e a Áurea podem | Era a conta do próprio Rogério. Banco: nenhum outro cliente tem o 1º mês isento. A única isenção a mais (equipe fora do bloqueio por fatura vencida) foi retirada | **Feito** |
| 4 | Movimentações do CEO e da Áurea aparecem normalmente no Financeiro | Contas incluídas em saldo, KPIs e fichas; a isenção de taxa segue só no cálculo da taxa | **Feito** |
| 5 | Áudio de 12/12 e prints 6 e 7 — fatura de custódia de dezembro paga, mas saldo não muda | Defeito real: fatura em aberto nunca era cobrada depois que o cliente recebia crédito. O cron diário agora quita com o saldo as faturas já em aberto. O extrato passou a dizer "nada saiu do saldo" | **Corrigido e cobrado às 19:56** (2.5.1); a leitura do extrato é o 4.3 |
| 6 | Frete dos Correios grátis no 1º envio de quem nunca enviou moeda, até 31/12, a Áurea pagando o preço puro do contrato | Regra em `src/domain/frete-gratis.ts`, com 14 testes de envio e os de domínio; custo da Áurea (sem os R$ 4,00) no cartão do Financeiro | **Feito**, com a ressalva do Mercado Pago (6.1) |
| 7 | Organizar tudo num MD; documento de uma página no brandbook; ler o último documento de modificações | MD de execução, PDF de uma página enviado, cópias na Central de Organização, memória e índices atualizados | **Feito** |
| 8 | Tudo em produção, com migrations | Push e deploy feitos; **nenhuma migration nova** (o frete grátis vive no `jsonb` de `envios.frete`) | **Feito** |
| 9 | *(2ª rodada)* "Rode a cobrança dessas contas agora mesmo" | Executado às 19:56: as 5 faturas das 4 contas (R$ 24,00, 12 moedas) viraram pagas pelo saldo, com o débito no livro-razão e a NFS-e na fila (2.5.1) | **Feito** |
| 10 | *(2ª rodada)* "A fatura deve sumir se após 3 dias o envio não acontecer de verdade" (print da Cristiana, sem moeda e "Inadimplente") | Regra nova na varredura diária: cancela a fatura e o plano em aberto de qualquer envio vencido sem postagem, novo ou antigo (2.5.2). A fatura da Cristiana saiu e o selo de inadimplente também | **Feito** |
| 11 | *(2ª rodada)* "Sim, corrija o Mercado" | O servidor corta da visão do cliente só a oferta que a custódia impede; o navegador deixa de refazer a conta sem dado (2.5.3) | **Feito** (conferir ao vivo, 3.1) |
| 12 | *(2ª rodada)* Atualizar este relatório e a Central de Organização | Este arquivo, o PDF/HTML de 3 páginas, o MD de execução, os índices e a Central | **Feito** |
| 13 | *(3ª rodada)* Extrato com os ajustes na data certa, "Cliente e Admin" | Cada ajuste que a equipe fez vira linha na data do livro-razão, no extrato do cliente e na ficha do Admin; o resto (saldo anterior, ajustes do sistema de outubro) fica numa linha no começo. Detalhe em 2.6 | **Feito e no ar** |

## 2. O que foi executado (commit `b3374bc`, 46 arquivos)

### 2.1 Saldo único e isenção só para CEO e Áurea
- `src/domain/admin/financeiro.ts`: `resumoDeSaldos` e `saldoDosClientes` somam todas as contas (saiu `excluir`, `fora` e `ehContaDaEmpresa`).
- Telas: `Financeiro.tsx`, `TabelaDeUsuarios.tsx`, `usuarios/page.tsx`, `ficha.ts`, `kpis.ts`, `relatorios/dados.ts`.
- `src/server/custodia/isencao-da-equipe.ts`: `contaBloqueavel` = quem não é a Áurea nem o CEO. Equipe e sócios travam como qualquer cliente. Reversível em um arquivo.
- Teste que vigia: `src/domain/admin/saldo-unico.test.ts`.

### 2.2 Fatura de dezembro
- `src/server/custodia/faturamento.ts` (`cobrarConta`): da mais antiga à mais nova, só enquanto o saldo cobre, nunca fatura com cobrança aberta no gateway. 4 testes novos.
- `src/domain/custodia-texto.ts`: "em aberto, aguardando pagamento (nada saiu do saldo)" / "vencida, aguardando pagamento (nada saiu do saldo)".
- Medido em produção, só leitura: 225 contas fecham ao centavo com o livro-razão (0 divergências); toda fatura paga tem o débito no livro; 4 contas (5 faturas) tinham saldo para pagar e não foram cobradas; as outras 11 faturas pendentes têm saldo zero.

### 2.3 Frete grátis no 1º envio
- Vale até 23:59 de 31/12/2026 (Brasília); só quem nunca enviou moeda; um benefício por cliente por vez; o servidor confere de novo dentro do pagamento; envio que expira sem postar devolve o direito.
- `Envio.frete.valorCents` fica zero e o custo vai em `frete.patrocinio.custoCents` (preço do contrato, sem os R$ 4,00). Sem lançamento no ledger e sem linha no extrato do cliente.
- Telas: aviso, "Grátis" e "Gerar etiqueta grátis dos Correios" em `/envios`; cartão "Frete grátis (custo da Áurea)" no Financeiro.
- Pergunta nº 37 ao contador (classificação do frete patrocinado) em `docs/fiscal-contabil/LACUNAS_E_PERGUNTAS.md`.

### 2.4 Verificações antes do push
`npm run typecheck` limpo · `npx eslint src scripts --quiet` limpo · `npx vitest run --maxWorkers=2`: 221 arquivos, 2610 testes passaram, 1 pulado · `npm run build` ok · `npm run db:migrate`: nada a aplicar.

### 2.5 Segunda rodada (17/12, 19h56 a 20h30) — commit `d614090`

**2.5.1 Cobrança das 4 contas, agora (ordem do Gabriel).** Rodei `processarCicloFaturamento()` — a mesma função do cron — contra a produção, pelo executor `scripts/faturar-custodia.test.ts`. O código que quita fatura em aberto já estava no ar desde `b3374bc`, então não precisou de deploy. Resultado conferido no banco (somente leitura):

| Conta | Faturas pagas | Saldo antes → depois | Livro-razão | NFS-e |
|---|---|---|---|---|
| bru…gmail.com | R$ 2,00 (1 moeda) | R$ 4,00 → R$ 2,00 | débito de custódia | pendente, sai no cron de 18/12 |
| die…hotmail.com | R$ 2,00 (1 moeda) | R$ 4,00 → R$ 2,00 | débito de custódia | pendente |
| geo…gmail.com (Carlos Afonso, prints 6 e 7) | R$ 10,00 (5 moedas) | R$ 20,00 → R$ 10,00 | débito de custódia | pendente |
| sil…gmail.com | R$ 8,00 (4 moedas) + R$ 2,00 (1 moeda) | R$ 20,00 → R$ 10,00 | dois débitos de custódia | pendente (2) |

Total: **5 faturas, R$ 24,00, 12 moedas**, todas `paga` por `saldo` às 19:56. Fatura pendente com saldo que cobre: **0**. Seguem abertas **11 faturas de 10 contas (R$ 36,00, 18 moedas)**, todas de contas com saldo zero: só saem quando entrar crédito (o cron de todo dia tenta). As NFS-e vão à Sefin na rodada diária do cron, com a data e a hora do pagamento de hoje.

**2.5.2 A fatura do 1º mês de um envio que não acontece some em 3 dias (ordem do Gabriel).**
- **O caso (print do Rogério):** Cristiana da Silva Lima, envio `RO-ENV-0045` de 16/11, "Protocolo gerado", **0 moedas**, e mesmo assim "Inadimplente" com a fatura de R$ 2,00 "atrasada".
- **Por que não saía sozinha:** a regra dos 3 dias já devolvia frete e 1º mês pago, mas só para envio criado depois do corte D-H5 (17/11/2026 23:00). Envio antigo sem frete nem etiqueta nunca entrava na varredura, e a fatura em aberto ficava para sempre.
- **O que mudou:** `src/domain/envios.ts` ganhou `temPrimeiroMesEmAberto` e `cancelarPrimeiroMesEmAbertoDoEnvio`; `desconsiderarEnvio` e a varredura diária (`desconsiderarEnviosVencidos`, `src/server/shipping/frete-envio.ts`, cron `/api/cron/shipping`) cancelam a **fatura de contratação pendente ou atrasada e o plano `aguardando_pagamento`** de **qualquer** envio vencido sem postagem. Sem mexer em saldo e sem nota (fatura em aberto nunca teve). O motivo gravado diz: "A fatura do 1º mês de custódia, que não chegou a ser paga, foi cancelada." Débito recorrente no cartão do plano cancelado é cancelado no gateway pela rotina que já existia.
- **O que NÃO mudou:** o 1º mês **pago** de envio anterior ao corte continua com a equipe (dinheiro e nota são decisão do Gabriel) — hoje só o `RO-ENV-0017` (R$ 2,00 pagos em 20/10, sem nota). Envio ainda dentro dos 3 dias não perde nada.
- **Em produção (20:02):** um executor de uso único (`scripts/`, apagado depois de usado) conferiu **antes de gravar** que a varredura tocaria só o `RO-ENV-0045` e a rodou. Banco depois: envio desconsiderado; fatura `cancelada`; plano `cancelado`; saldo R$ 0,00; **nenhum lançamento no livro-razão e nenhuma NFS-e**. No Admin, a ficha dela mostra "Faturas em aberto R$ 0,00 · 0 fatura(s)" e sem o selo de inadimplente. Era a **única** fatura nessa situação: das 17 abertas, as outras 16 são do ciclo mensal de contas que têm moeda.

**2.5.3 Mercado e Compras vazios para o cliente (ordem do Gabriel).**
- `src/domain/estado-do-usuario.ts`: ao montar a visão do cliente, o servidor tira as ofertas de **terceiros** cuja moeda a custódia impede (conferência sobre o estado completo). A oferta do próprio cliente fica na visão, para o "é minha?".
- `src/domain/market.ts` (`lotsFromOffers`, superfície protegida, com o OK do Gabriel): na visão do cliente (`state.publico` preenchido) a custódia da moeda que o navegador **não tem** deixa de ser reconferida. A moeda que ele tem (a própria) segue conferida, como sempre. Com o estado completo (servidor, testes) nada mudou.
- A trava da custódia continua valendo: a oferta de moeda com custódia vencida não aparece para ninguém; só deixou de ser aplicada duas vezes, a segunda sem dado.
- Teste novo `src/domain/mercado-na-visao-do-cliente.test.ts` (6 casos): contra o `market.ts` antigo, 2 deles **falham**; contra o novo, passam. Uma fixture do B01 (`estado-do-usuario.test.ts`) ganhou a custódia em dia, porque agora a oferta de moeda sem custódia paga não vai à visão.

**2.5.4 Verificações da segunda rodada:** `npm run typecheck` limpo · `eslint` dos arquivos mexidos limpo · `npx vitest run --maxWorkers=2`: **222 arquivos, 2623 testes passaram, 1 pulado** (eram 2610; +13: 6 do Mercado, 4 de domínio e 3 de servidor da regra dos 3 dias) · `npm run build` ok · push na `main` e deploy de produção `dpl_42WXRcNnsZLBa6w9b2Fmw2A1Tq2y`. **Nenhuma migration nova.**

### 2.6 Terceira rodada (17/12, 20h10 a 20h45) — extrato com o ajuste na data dele (commit `aa900d1`)

**Pedido:** o Gabriel respondeu "Cliente e Admin" à pergunta sobre corrigir o extrato (achado 4.3).

**O que mudou**
- `userStatement` (`src/domain/statement.ts`) recebe, opcionalmente, os ajustes que **a equipe** fez na conta (`ajustesDoLivro`) e cada um vira uma linha na data em que o livro-razão o lançou. O que o livro não data fica numa linha só no começo ("Saldo anterior e outros ajustes"). Se os ajustes passarem da diferença da conta, nada se chuta: vale a linha única de antes.
- **Só o ajuste da equipe é datado.** O livro tem 48 ajustes: 41 da equipe (R$ 23.627,00) e 7 do sistema (R$ 721,65, todos de 05 a 21/10, quando o livro-razão começou). Os 7 foram gravados no dia em que alguém notou a diferença, não no dia em que o dinheiro mexeu; datá-los fazia a conta do "ger…" aparecer com R$ -202,00 antes de ter saldo. Por isso ficam no resto, como já ficavam.
- **Cliente e Admin veem as mesmas linhas, com o motivo.** O texto é o do livro-razão ("Ajuste manual de saldo autorizado pela equipe — custodia paga no evento"). *Esta parte mudou no fim da rodada (20h55, commit `ecc6719`):* o primeiro envio (`aa900d1`) mostrava ao cliente só "Ajuste de saldo feito pela equipe", sem o motivo, por cuidado com a regra de anonimato de 10/09/2026 (o motivo é texto livre e pode citar outra pessoa); o Gabriel aprovou essa versão e logo depois mandou **mostrar o motivo**. Para o risco que sobra, conferi os 41 motivos já gravados (só citam o Rogério e o Mercado Livre/Pago, nenhum cliente) e o formulário "Ajustar saldo" do painel agora avisa: "O cliente lê este motivo no extrato dele: escreva só o que pode ser lido pela própria pessoa, sem nome de outro cliente".
- **Como o dado chega ao cliente:** `AppState.ajustesDoLivro` (campo opcional de `types.ts`, só da visão do cliente, **não persistido**: sem migration e **sem rotação da chave de estado**). O servidor lê os ajustes da própria conta em `src/server/extrato-ajustes.ts` e os entrega no layout do app e em `/api/state`; sem banco ou com falha de leitura, volta a linha única de antes e a tela não cai. O livro-razão em si continua sem ir ao navegador: só data, valor e texto.
- A tela do extrato ganhou as notas certas para cada forma da linha; o teste de segurança `estado-nao-vaza.test.ts` teve a frase fixa afrouxada para aceitar o terceiro argumento (continua exigindo que a rota devolva a visão).

**Medido na produção antes de publicar (só leitura, 225 contas):** todas as contas fecham com o saldo (`saldoApos` da última linha = saldo); **27 contas** passam a ter ajuste datado; 6 ficam com a linha única ou com o resto (as de ajuste do sistema, e duas em que o livro e o estado explicam a mesma devolução e a soma passa da diferença); e a única conta com saldo corrente negativo é a da "roz…", que **já era assim antes** (linha de saldo anterior de R$ -20,00, sem ajuste no livro).

**Verificações:** `typecheck` limpo · `eslint` dos arquivos mexidos limpo · `npx vitest run --maxWorkers=2`: **223 arquivos, 2636 testes passaram, 1 pulado** (+13: todos do arquivo novo `statement-ajustes-datados.test.ts`, que inclui o caso do Carlos Afonso) · `npm run build` ok (a primeira tentativa colidiu com o servidor de desenvolvimento de outra sessão que usava a mesma pasta `.next`; refeito depois que ele parou) · push na `main` e deploy `dpl_CPEdGgpsBg1qvemW3TsWcRiampJR` READY. **Nenhuma migration.**

## 3. Conferência ao vivo (navegador interno, conta de desenvolvimento do Gabriel, 17/12 por volta das 18h)

| Tela | O que conferi | Resultado |
|---|---|---|
| `/admin/resultados/financeiro` | Saldo dos clientes, quadro "de onde vem cada centavo", cartão de frete grátis | R$ 2.952,05 em 225 contas; **diferença a explicar R$ 0,00**; sem linha de "contas da empresa"; cartão do frete grátis presente (0 envios até agora) |
| `/admin/usuarios` | Número do topo, soma da lista, selos | R$ 2.952,05; as 225 linhas somam exatamente R$ 2.952,05; Áurea (R$ 540,00) e CEO (R$ 1.015,55) listados como qualquer conta; sem selo "fora do saldo"; 1 inadimplente (marca manual) |
| Ficha do CEO (aba Financeiro) | Extrato, cartões, faturas | Abre e fecha as contas; movimentações normais |
| Ficha de uma conta com fatura de dezembro em aberto | Texto do extrato | "em aberto, aguardando pagamento (nada saiu do saldo)" |
| `/admin/resultados/kpis` | "Contas com saldo" | Número certo, **texto ainda dizia "sem as contas da Áurea e do CEO"** (corrigido, 4.1) |
| `/admin/resultados/fiscal` | Notas | 99 autorizadas, 12 recusadas, 2 canceladas, fila vazia; notas de hoje (TRADE-23, custódia do Renê e do Sidnei) autorizadas |
| `/admin/resultados/controle`, `/admin/logistica`, `/admin/bancada`, `/admin/configuracao` | Carga e conteúdo | Carregam sem erro; a configuração tem o campo "Frete do envio — acréscimo sobre o contrato dos Correios" |
| `/envios` | Anúncio do frete grátis | "Até 31/12, quem ainda não enviou moedas não paga o frete dos Correios — o Real Olímpico paga. Frete grátis no seu primeiro envio." |
| `/compras`, `/conta/notas`, `/conta/extrato` | Carga | Carregam; a compra mostra "Total com taxa e custódia" (sem "Isenta" para conta comum) |

Console do navegador interno: só o aviso do service worker (o painel embutido não registra service worker; `/sw.js` responde 200). Não é defeito do site.

### 3.1 Conferência da segunda rodada (20h10, depois do deploy `dpl_42WXRcNnsZLBa6w9b2Fmw2A1Tq2y` READY)

| Tela / consulta | O que conferi | Resultado |
|---|---|---|
| `/mercado` (conta de cliente) | Antes: "0 anúncios à venda" nos dois tipos. Agora: **Entrega da Bandeira Olímpica 16 anúncios, a partir de R$ 190,00; Direitos Humanos 1 anúncio, R$ 350,00; "Ofertas de venda (17)"**, com o vendedor como pseudônimo (#8B49, #D689…) | **Corrigido.** 17 lotes = os 17 lotes do banco (165 ofertas por moeda); nenhum foi cortado pela custódia |
| `/compras` | "Direitos Humanos — 1 anúncio à venda" (antes 0) | Certo |
| `/admin/usuarios/<Cristiana>` | Sem o selo "Inadimplente"; "Faturas em aberto R$ 0,00 · 0 fatura(s)"; envio `RO-ENV-0045` "Protocolo gerado · não postado" | Certo |
| Banco, só leitura: faturas das 4 contas | 5 faturas `paga`/`saldo` às 19:56; saldos R$ 2,00, R$ 2,00, R$ 10,00 e R$ 10,00; livro-razão com o débito de cada uma; fatura pendente com saldo que cobre: 0 | Certo |
| Banco, só leitura: envio da Cristiana | Envio desconsiderado, fatura `cancelada`, plano `cancelado`, saldo R$ 0,00, nenhum lançamento novo no livro-razão | Certo |
| `/admin/resultados/kpis` | "Contas com saldo — R$ 2.952,05 de saldo dos clientes", sem o texto "(sem as contas da Áurea e do CEO)" | Certo |

Uma observação de rotina: o primeiro carregamento depois do deploy registrou, no console, um erro de "Server Action não encontrada" vindo de uma aba que ainda tinha o código da versão anterior. É o comportamento normal do Next.js numa aba aberta durante um deploy; recarregar resolve, e depois do recarregamento o console ficou limpo.

### 3.2 Conferência da terceira rodada (20h45, deploy `dpl_CPEdGgpsBg1qvemW3TsWcRiampJR` READY)

| Tela / consulta | O que conferi | Resultado |
|---|---|---|
| Admin › ficha do Carlos Afonso › Financeiro | Cinco linhas: 07/11 envio, **07/11 ajuste +R$ 10,00 "custódia paga no evento"**, 07/11 custódia −R$ 10,00 (saldo R$ 0,00), **12/12 ajuste +R$ 20,00 "Depositado em conta"** (saldo R$ 20,00), **17/12 custódia −R$ 10,00 (saldo R$ 10,00)** | **Corrigido.** Agora se vê que havia R$ 20,00 e R$ 10,00 saíram |
| Extrato do cliente, para a conta dele (sem entrar nela) | Executei, só leitura, a mesma montagem do servidor (`visaoDoUsuario` com os ajustes lidos do banco) e o `userStatement` da tela: as mesmas 5 linhas, os ajustes na data certa e o mesmo saldo corrente (nesta conferência, ainda com o texto sem motivo; o motivo entrou no commit seguinte, `ecc6719`, conferido na linha abaixo) | Certo |
| `/api/state` (conta do Gabriel) | Status 200; a conta não tem ajuste da equipe, então o campo nem vai | Certo |
| `/conta/extrato` (conta do Gabriel) | Carrega, sem erro; as linhas e os totais de sempre | Certo |
| Vercel | Sem erro de runtime depois do deploy | Certo |

**O que não vi:** o extrato do cliente na tela de um cliente que tenha ajuste, porque não entro em conta de cliente. O caminho todo (leitura do banco, visão, montagem das linhas) foi executado na produção para a conta do Carlos Afonso, e a tela usa a mesma função.

## 4. O que faltou — achados desta releitura

### 4.1 Sobra de texto no Indicadores — **corrigida**
`src/components/admin/resultados/Indicadores.tsx:176` ainda dizia "(sem as contas da Áurea e do CEO)" ao lado de um valor que já as incluía: exatamente a "observação no administrativo" que o Rogério não quer. Removida.

### 4.2 Mercado e Compras mostravam "0 anúncios à venda" para o cliente — **CORRIGIDO na 2ª rodada (2.5.3)**
*O texto abaixo é o diagnóstico original da releitura, mantido como registro; a correção proposta foi a que o Gabriel aprovou e foi feita.*
- **O que se vê:** na conta do Gabriel, `/mercado` e `/compras` mostram "0 anúncios à venda · Sem oferta de venda" nos dois tipos de moeda. O banco tem **165 ofertas de venda** (Áurea 97, CEO 58, mais 10 de 5 clientes); `/admin/resultados/kpis` mostra "À venda 158" e "7".
- **Causa (reproduzida em teste):** `lotsFromOffers` (`src/domain/market.ts:179`) descarta a oferta cuja moeda tem a custódia vencida, perguntando ao estado do navegador. Desde o B01 (22/11/2026) o navegador recebe só a própria conta e as próprias faturas (`src/domain/estado-do-usuario.ts`), então, para a moeda de outra pessoa, a pergunta não acha dono nem fatura e responde "impede". Resultado: o cliente só vê as próprias ofertas. Com o estado completo o teste devolve 1 lote; com a visão do cliente, 0.
- **Não é de hoje:** nenhum arquivo dessa cadeia mudou no commit de 17/12. A compra por oferta de compra (que casa no servidor) continua funcionando, por isso passou despercebido.
- **Correção proposta (pequena):** o servidor, que tem o estado completo, tira da visão do cliente as ofertas que a custódia impede; o navegador deixa de refazer essa conta. Toca em `market.ts`, que é superfície protegida: **só com o OK do Gabriel.**

### 4.3 Extrato junta os ajustes numa linha só, com a data errada (prints 6 e 7) — **CORRIGIDO na 3ª rodada (2.6)**
*O diagnóstico original, mantido como registro:* a conta do Carlos Afonso tem +R$ 10,00 em 07/11 e +R$ 20,00 em 12/12 no livro-razão, e o extrato mostrava uma linha de R$ 30,00 datada de 07/11, o que parecia "havia R$ 20,00 de saldo na emissão da fatura de dezembro e nada foi descontado". A **causa** era `userStatement` pôr a diferença da conta numa linha só, dois segundos antes do primeiro evento, porque a data real dos ajustes só existe no livro-razão, que a tela do cliente não recebia. O saldo em si já estava certo desde as 19:56 (fatura de dezembro paga, saldo R$ 10,00).

**Resolvido** com o campo `AppState.ajustesDoLivro` (2.6); conferido na ficha do Admin e na montagem do extrato do cliente (3.2).

### 4.4 Observação sem ação: "Custódia paga R$ 1.264,00" × DRE "R$ 998,00"
O quadro "de onde vem cada centavo" soma os débitos brutos de custódia no saldo; a DRE soma só faturas pagas. A diferença de R$ 266,00 são devoluções feitas como ajuste da equipe (R$ 234,00 da cobrança indevida de 01/10, antes do estorno automático existir, mais R$ 32,00 de estornos). Fecha; só não é óbvio.

## 5. O que não consegui conferir
- **Pagamento e etiqueta do frete grátis em produção:** exigiria criar um envio real e uma pré-postagem no contrato dos Correios. Está coberto por testes (domínio e servidor) e o anúncio aparece na tela; o primeiro envio real é a prova que falta.
- **Envio das NFS-e das 5 faturas pagas às 19:56:** os pedidos estão `pendente` no banco; saem na rodada do cron de 18/12 (por volta das 05:00). Depois dela, uma consulta ao banco confirma que viraram "autorizada".
- **Frete +R$ 4,00 em uso real:** nenhum envio com o acréscimo gravado ainda (a configuração e o código estão no ar).
- **Telas do cliente de outras contas:** só vi a conta do Gabriel (sem moedas); as de terceiros conferi pela ficha do Admin e pelo banco.

## 6. Decisões e pendências abertas

### 6.1 Mercado Pago e o frete grátis
O pedido era a Áurea "pagar direto na API, com o saldo do Mercado Pago". Isso não existe: a pré-postagem nasce no contrato dos Correios (Platinum 1) e eles cobram a Áurea na fatura do contrato. A Áurea "paga" o frete por não cobrar o cliente, e o custo aparece no Financeiro para reservar o dinheiro. Se o Gabriel quiser reservar saldo do Mercado Pago para essa fatura, é um passo fora do sistema.

### 6.2 Outras
- Contador: pergunta nº 37 (classificação do frete patrocinado) e nº 21 (acréscimo de R$ 4,00). Hoje nada fiscal foi codificado para nenhum dos dois.
- 12 NFS-e recusadas por "cliente sem cadastro completo" (pendência antiga).
- Worktrees das 5 frentes de novembro seguem em disco; nada foi apagado. Limpar só com o OK do Gabriel.
- Regra da equipe: se algum sócio tiver custódia vencida, a moeda dele passa a travar. Reverter é um arquivo (`isencao-da-equipe.ts`).
- Regra do cron: o Gabriel confirmou em 17/12 ("Manter") que o cron diário continua quitando com o saldo as faturas em aberto.
- **`RO-ENV-0017` (siq…, R$ 2,00 pagos em 20/10, envio de 16/10 que nunca foi postado, sem nota):** é o único 1º mês **pago** de envio parado que ficou fora da regra nova, por ser anterior ao corte D-H5. Devolver o dinheiro e decidir a nota é decisão do Gabriel; a equipe pode cancelar o envio à mão em `/admin/logistica` (o cancelamento manual não tem corte).
- **Ajustes datados no extrato:** resolvido na 3ª rodada, e o Gabriel decidiu que o cliente **vê o motivo** (`ecc6719`). Risco que fica: o motivo é texto livre da equipe. O formulário do painel avisa, e os 41 motivos de hoje não citam nenhum cliente; vale a equipe seguir a regra.
- **Duas contas antigas sem nada a fazer:** `RO-ENV-0050` e `RO-ENV-0051` (26/11) estão há mais de 3 dias em "Protocolo gerado", mas nunca tiveram fatura nem frete: a leitura já os trata como desconsiderados e não há o que cancelar.

## 7. Como voltar atrás
Vercel → projeto → Deployments → deploy anterior READY → ⋯ → **Promote to Production**. Sem migration, sem chave de estado.
- Para desfazer só o motivo no extrato do cliente: o deploy do commit `4bdb5c5` (`dpl_6NJdoEZ4MJy9gQSTb5ggsJKvV1SR`). Para desfazer o extrato inteiro: o de `27a020a` (`dpl_5oKmqQJmmQ8K1ghZ7MuaT3HqPeLk`), que também desfaz o polimento do Início, trabalho de outra sessão que entrou no meio. Não há dado a desfazer: o extrato só lê.
- Para desfazer a segunda e a terceira rodadas (Mercado, regra dos 3 dias e extrato): `62f8c19` (`dpl_3fsER53e12U6zoQrASJ1EC7ZGY38`).
- Para desfazer tudo de 17/12: `4d791ab` (`dpl_DspVc8789VvvyHEJ4GuiBirk3zs8`).
- **O que a volta de deploy NÃO desfaz são os dados:** as 5 faturas pagas às 19:56 (cada uma tem o débito no livro-razão e uma NFS-e na fila; se alguma estiver errada, o caminho é `estornarFaturaPaga`, que devolve o saldo e cancela a nota) e a fatura/plano cancelados da Cristiana (fatura em aberto, sem dinheiro e sem nota; recriar é emitir de novo).
