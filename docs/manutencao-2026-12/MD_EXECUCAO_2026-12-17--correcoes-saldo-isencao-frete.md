# MD de execução — manutenção de 17/12/2026

Chat: CONTROLE da manutenção. Repositório `C:\dev\AureaCustodiaMVP`, branch `main`.
Este arquivo organiza tudo o que foi pedido em 17/12/2026, para ninguém se perder, e **não se mistura** com o que já foi feito antes (ver "O que já estava feito").

## 0. Para não misturar — o que já estava feito antes de hoje

| Quando | O quê | Onde está registrado |
|---|---|---|
| 11/12/2026 | Saldo dos clientes igual nas três telas do Admin; "Receita mês a mês" fecha com a DRE; testes de notificações com data congelada; contagem de envios da bancada; recibo com caixa e posição | `docs/diario/2026-12-11/RELATORIO_CORRECOES_1_PAGINA.html` (e `.pdf`) |
| 22/11 a 02/12/2026 | Isenção da Áurea e do CEO (taxas e custódia), cotação única, e-mails ligados (Resend), notificações editáveis, negociação sem senha, seção Features | `Central de Organização/02_planos_de_execucao/manutencao-2026-11/STATUS_VERIFICADO_23-11.md` e `Central de Organização/01_continuidade/PENDENCIAS_DO_SISTEMA.md` |
| 17 e 18/11/2026 | Os 16 itens do Rogério (frentes A a L): frete +R$ 4,00, notas do cliente, cancelar envio, segurança com senha, e-mails de movimentação | `docs/manutencao-2026-11/registro/_QUADRO.md` |

**Uma coisa de 11/12 foi DESFEITA hoje, de propósito:** a decisão "Áurea e CEO ficam fora do saldo dos clientes" (commits `9aeaa5a` e `60a086f`). O Rogério e o Gabriel mandaram voltar: o dinheiro das duas contas existe no banco, e tirá-lo da soma faz parecer que o dinheiro sumiu.

## 1. O que foi pedido hoje (Gabriel, 17/12/2026, com os áudios do Rogério)

Áudios do Rogério (transcritos aqui, na máquina; o 4º áudio, de 15/12 às 16:02, é um recado pessoal e não pede nada):

- **12/12 16:21** — "em algumas contas está dando como paga a fatura de dezembro, mas o efeito no saldo é zero".
- **15/12 15:44:13** — "tudo que é saldo dentro do site tem que ser uma coisa única. Não tem que separar Rogério, Sidnei e Áurea. Aquela soma ser uma só. Eu não quero aquela observação no administrativo."
- **15/12 15:44:47** — "No Financeiro, saldo de clientes tem que ser uma coisa só, não pode ter separado Áurea, separado Rogério. A Áurea é cliente dela nesse caso; o dinheiro da Áurea e do Rogério dentro do site está guardado num banco separado."

Pedidos do Gabriel, na ordem:

| # | Pedido | Estado |
|---|---|---|
| 1 | Conferir se os subchats de novembro foram todos resolvidos (repositório, admin e plataforma de verdade) | **feito** — seção 3 |
| 2 | Resolver o que o Rogério pediu nos áudios | itens 4 e 5 acima (saldo único; fatura de dezembro) |
| 3 | "Isenta" no 1º mês de custódia (print 1): ver se existe para outros clientes; se existir, retirar. Só o Rogério (CEO) e a conta da Áurea podem ter isenção | **feito** — seção 2.A |
| 4 | Movimentações do CEO e da Áurea aparecem normalmente no financeiro, sem observação à parte | **feito** — seção 2.B |
| 5 | Fatura de custódia de dezembro paga sem efeito no saldo | **feito** — seção 2.C; as 4 contas foram **cobradas às 19:56 de 17/12** (seção 2.E) |
| 6 | Frete dos Correios grátis no 1º envio de quem nunca enviou moeda, até 31/12; a Áurea paga o preço puro do contrato | **feito** — seção 2.D |
| 7 | Este MD e um documento de uma página no brandbook | este arquivo + `docs/diario/2026-12-17/RELATORIO_CORRECOES_1_PAGINA.html` |
| 8 | Tudo em produção, com migrations | fim da lista — seção 4 |
| 9 | *(20h)* Rodar agora a cobrança das 4 contas com saldo | **feito** — seção 2.E |
| 10 | *(20h)* "A fatura deve sumir se após 3 dias o envio não acontecer de verdade" (print da Cristiana) | **feito** — seção 2.F |
| 11 | *(20h)* Corrigir o Mercado vazio para o cliente | **feito** — seção 2.G |
| 12 | *(20h)* Atualizar o relatório de execução e a Central de Organização | **feito** — `RELATORIO_EXECUCAO_2026-12-17.md` (+ PDF/HTML) e cópias na Central |
| 13 | *(20h40)* Extrato com os ajustes na data certa, "Cliente e Admin" | **feito** — seção 2.H |

## 2. O que foi feito, item a item

### A. Isenção do 1º mês de custódia — só CEO e Áurea
- O print 1 era a conta do **próprio Rogério** (saldo R$ 719,05, "Taxa de compra R$ 17,00", "Custódia (1º mês) Isenta"): a isenção de custódia do CEO funciona como combinado em 22/11.
- **Outros clientes: não existe.** No código, só dois e-mails (variáveis da Vercel `…_CONTA_PROPRIA_EMAIL` e `…_CONTA_CEO_EMAIL`) são isentos (`src/domain/isencao.ts`). No banco de produção (leitura), toda compra feita depois de 21/10/2026 por qualquer outra conta tem a fatura do 1º mês; as únicas compras sem ela são de antes da regra e a do CEO (74 moedas em 23/11).
- **Achado e corrigido:** havia uma terceira isenção escondida — as contas da **equipe** (Rozane, Sidnei e a de papel 3) eram isentas do **bloqueio por fatura vencida** (`contaBloqueavel`). Agora só a Áurea e o CEO são isentos; equipe e sócios travam como qualquer cliente. Arquivos: `src/server/custodia/isencao-da-equipe.ts`, teste em `src/server/actions/bloqueio-por-debito.test.ts`.
- ⚠️ Efeito prático: se algum sócio tiver custódia vencida, a moeda dele passa a travar até pagar. Se o Gabriel quiser a regra antiga de volta para a equipe, é reverter esse arquivo.

### B. Saldo dos clientes numa soma só
- `resumoDeSaldos` e `saldoDosClientes` (`src/domain/admin/financeiro.ts`) somam **todas** as contas. Saiu o parâmetro `excluir`, o campo `fora` e a função `ehContaDaEmpresa`.
- Saíram as observações: linha "Contas da própria empresa" do Financeiro, "fora: contas da empresa" da lista de Usuários, selo "fora do saldo dos clientes" da tabela, e a observação da exportação "Contas".
- Indicadores (KPIs) contam as duas contas em "contas com saldo" e no saldo total.
- Isenção de taxa **não mudou**: segue em `isencao.ts`. O Rogério foi claro: "não faturar" é uma coisa; o dinheiro real na conta é outra.
- Teste que vigia: `src/domain/admin/saldo-unico.test.ts`.

### C. Fatura de dezembro "paga" com efeito zero no saldo
**O que foi medido em produção (somente leitura, 17/12):**
- As **225 contas** fecham ao centavo com a soma do livro-razão (0 divergências), Áurea e CEO incluídos. Saldo total R$ 2.952,05.
- **Nenhuma** fatura paga ficou sem o débito correspondente no livro-razão. O dinheiro das faturas pagas saiu do saldo.
- O que dava "efeito R$ 0,00" no extrato eram as faturas **em aberto** (a linha de uma fatura pendente não move saldo) e o par "ajuste da equipe + custódia paga" do evento de 07/11 (entra R$ 10,00, sai R$ 10,00).
- **O defeito real:** 4 contas (5 faturas) tinham a fatura de dezembro **em aberto com saldo suficiente** (die…, sil… com 2 faturas, geo…, bru…). O débito automático só rodava na **emissão** (05:13 do dia do ciclo): quem recebia crédito depois — como o ajuste de R$ 20,00 que o Rogério lançou em 12/12 para geo e sil — ficava com a fatura pendente e a moeda travada, e o saldo parado. É exatamente "o crédito não cobra a fatura". O mesmo aconteceu em novembro com ali… e peg… (fatura de 06/11 paga só em 07/12).

**O que foi corrigido:**
1. O cron diário (`cobrarConta`, `src/server/custodia/faturamento.ts`) passa a **quitar com o saldo as faturas que já estavam em aberto**, da mais antiga à mais nova e só enquanto o saldo cobre; nunca toca em fatura com cobrança aberta no gateway (Pix/cartão). Testes em `faturamento.test.ts`. As 4 contas são cobradas na **próxima passada (05:13 de 18/12)**; as outras 11 faturas pendentes continuam pendentes porque o saldo delas é zero.
2. A linha de fatura em aberto no extrato (cliente e Admin) agora diz "em aberto, aguardando pagamento (nada saiu do saldo)" / "vencida, aguardando pagamento (nada saiu do saldo)", em vez de só "pendente" (`custodia-texto.ts`).
3. A tabela do extrato no celular já rola para o lado com a data fixa (`.tabela-fixa`); não houve mudança de layout.

⚠️ É uma regra de cobrança aplicada por mim a partir do relato do Rogério: se a decisão for outra (por exemplo, só quitar quando o cliente pedir), basta remover o bloco "Faturas que JÁ estavam em aberto" de `cobrarConta`.

### D. Frete grátis no 1º envio, até 31/12/2026
Regra em `src/domain/frete-gratis.ts` (código puro, com teste):
1. vale até 23:59 de 31/12/2026 (Brasília);
2. só para quem **nunca enviou moeda**: sem outro envio postado, adiante de "Protocolo gerado", com frete pago ou com etiqueta viva. Envio que expirou sem postar não conta;
3. **um benefício por vez** por cliente (dois protocolos abertos não ganham duas etiquetas);
4. o servidor decide e **confere de novo dentro da transação** ao pagar; a tela só anuncia.

Como funciona: o cliente cota o frete, o servidor grava o frete com preço **zero** e guarda o custo da Áurea (preço puro do contrato, **sem** os R$ 4,00) em `frete.patrocinio.custoCents`. O 1º mês de custódia continua cobrado (o pedido foi isenção dos Correios). Sem nada a pagar, o botão vira "Gerar etiqueta grátis dos Correios". A etiqueta nasce normalmente na API dos Correios.

**Quem paga os Correios:** a pré-postagem nasce no contrato (Platinum 1) e os Correios cobram a Áurea na fatura do contrato — é assim desde 22/10. Por isso a Áurea "paga o frete" simplesmente não cobrando o cliente. **Não há pagamento pelo saldo do Mercado Pago**: a API dos Correios não recebe pagamento por ali, e o dinheiro do Mercado Pago não paga fatura de contrato por API. Se o Gabriel quiser reservar dinheiro do Mercado Pago para a fatura dos Correios, é um passo à parte, fora do sistema.

Aparece em: tela de envios (aviso, "Grátis", botão), Admin → Financeiro (cartão "Frete grátis (custo da Áurea)"). Não aparece no extrato do cliente (não é dinheiro que se move). Sem migration: `envios.frete` já é `jsonb`.

Pergunta ao contador: nº 37 em `docs/fiscal-contabil/LACUNAS_E_PERGUNTAS.md` (como classificar o frete patrocinado). Hoje o sistema só **mostra** o custo; não lança na DRE.

### E. Cobrança das 4 contas, agora (19:56 de 17/12)
Executada `processarCicloFaturamento()` (a função do cron) pelo executor `scripts/faturar-custodia.test.ts`. As **5 faturas** de die…, geo…, bru… e sil… (2) viraram `paga` por `saldo`: **R$ 24,00, 12 moedas**; saldos R$ 4→2, 4→2, 20→10, 20→10; cada uma com o débito de custódia no livro-razão e a NFS-e `pendente` (sai no cron de 18/12). Fatura pendente com saldo que cobre: 0. Seguem abertas 11 faturas (10 contas, R$ 36,00) porque o saldo é zero. Detalhe em `RELATORIO_EXECUCAO_2026-12-17.md`, seção 2.5.1.

### F. Envio que não acontece em 3 dias leva a fatura do 1º mês embora
Caso: Cristiana (`RO-ENV-0045`, 16/11, sem moeda) "Inadimplente" por fatura atrasada de R$ 2,00. A varredura diária (`desconsiderarEnviosVencidos`) passou a cancelar a fatura de contratação pendente/atrasada e o plano `aguardando_pagamento` de **qualquer** envio vencido sem postagem, novo ou antigo — sem mover saldo e sem nota (`temPrimeiroMesEmAberto` e `cancelarPrimeiroMesEmAbertoDoEnvio`, `src/domain/envios.ts`). O 1º mês **pago** de envio anterior ao corte D-H5 continua com a equipe (hoje só o `RO-ENV-0017`, R$ 2,00). Aplicado em produção às 20:02 por executor de uso único que conferiu antes que só o `RO-ENV-0045` seria tocado; era a única fatura nessa situação. Regra registrada em `CLAUDE.md`.

### G. Mercado e Compras vazios para o cliente
O B01 (22/11) passou a entregar ao navegador só a própria conta; `lotsFromOffers` seguiu refazendo a conta da custódia para a moeda de terceiros, sem dado, e escondia toda oferta alheia (165 ofertas no banco, "0 anúncios" na tela). Agora `estadoDoUsuario` (servidor) corta da visão a oferta que a custódia impede, e `lotsFromOffers` só reconfere a moeda que o navegador tem. Conferido ao vivo: 17 lotes, Bandeira 16 anúncios (a partir de R$ 190,00) e Direitos Humanos 1 (R$ 350,00). Teste: `src/domain/mercado-na-visao-do-cliente.test.ts`. Commit `d614090`; **toca `market.ts`, superfície protegida, com o OK do Gabriel de 17/12**.

### H. Extrato com o ajuste da equipe na data dele (3ª rodada, 20h40)
Caso: a conta do Carlos Afonso levou R$ 10,00 em 07/11 e R$ 20,00 em 12/12, e o extrato mostrava uma linha de R$ 30,00 em 07/11 (parecia que a fatura de dezembro não descontou nada). `userStatement` agora recebe os ajustes que a **equipe** fez (`ajustesDoLivro`, `src/domain/statement.ts`) e cada um vira linha na data do livro-razão; o resto (saldo anterior e os 7 ajustes do sistema de outubro, gravados no dia em que alguém notou) fica numa linha só no começo. O cliente lê o texto do livro-razão **com o motivo** (Gabriel, 17/12, 20h55: primeiro aprovou sem, depois mandou mostrar; commit `ecc6719`); o motivo é texto livre, então o formulário "Ajustar saldo" do painel avisa que o cliente o lê, e os 41 motivos gravados foram conferidos (só citam o Rogério e o Mercado Livre/Pago). Admin e relatório de extratos leem o mesmo texto. Campo novo `AppState.ajustesDoLivro` (`types.ts`, opcional, só da visão do cliente, não persistido: sem migration, sem rotação de chave), lido por `src/server/extrato-ajustes.ts` no layout e em `/api/state`. Medido na produção (só leitura): 225 contas fecham com o saldo, 27 com ajuste datado. Conferido na ficha do Carlos Afonso: 07/11 +10, 07/11 −10, 12/12 +20, 17/12 −10, saldo R$ 10,00. Commit `aa900d1`, deploy READY. Teste: `statement-ajustes-datados.test.ts`. Regra registrada em `CLAUDE.md`.

## 3. Conferência dos subchats de novembro

Conferido em 17/12/2026, só leitura:
- **Repositório:** as 5 branches das frentes que ficaram em worktree (cancelar envio e nota, e-mails de movimentação, frete +R$ 4,00, notas do cliente, segurança com senha) estão **todas mescladas na `main`**. As worktrees seguem em disco (nada apagado).
- **Banco de produção:** as migrations vão até a **060** (a última do repositório), 53 aplicadas. Envio cancelado funciona (1 registro). NFS-e: 99 autorizadas, 12 rejeitadas, 2 canceladas. E-mails: **31 enviados de verdade** e 24 simulados (de antes de o Resend ser ligado).
- **Site:** deploy de produção `4d791ab` READY, sem erro de runtime nas últimas 48 h; `/`, `/entrar`, `/cadastrar`, `/painel` e o manifesto do PWA respondem 200; `/conta/notas`, `/conta/extrato` e `/envios` sem sessão mandam para `/entrar`.
- **Atualização de 17/12 à noite:** as telas logadas (Admin e cliente) foram conferidas ao vivo no navegador interno; o resultado e os achados novos (sobra de texto no Indicadores, Mercado sem anúncios para o cliente, datas dos ajustes no extrato) estão em `RELATORIO_EXECUCAO_2026-12-17.md`. **Segunda rodada (20h):** a sobra de texto e o Mercado foram corrigidos, a fatura do envio que não aconteceu some em 3 dias e as 4 contas foram cobradas (seções 2.E, 2.F e 2.G). **O extrato com os ajustes datados foi corrigido na terceira rodada (seção 2.H); não há mais achado técnico aberto.**
- **Não conferido por mim:** o frete com +R$ 4,00 em uso real (**nenhum envio** tem o acréscimo gravado ainda: só código e testes); as 12 NFS-e rejeitadas seguem por "cliente sem cadastro completo" (pendência antiga).

## 4. Publicação
- Antes do push: `npm run typecheck`, `npx eslint src scripts --quiet`, `npx vitest run --maxWorkers=2`, `npm run build`; conta do GitHub `gabrielsilva-aureacustodia`.
- Migrations: **nenhuma** nova (o frete grátis vive no `jsonb` de `envios.frete`). `npm run db:migrate` roda por precaução e deve responder "nada a aplicar".
- Depois do deploy: conferir `/admin/resultados/financeiro` e `/admin/usuarios` (saldo igual nas duas telas, sem observação), um envio de conta elegível (frete "Grátis") e o log de erros da Vercel.
- Volta atrás: Deployments → deploy anterior READY → Promote to Production.

## 5. Decisões do Gabriel que valem a partir de hoje
- Só a conta do **Rogério (CEO)** e a da **Áurea Custódia** têm isenções e regras especiais.
- Saldo dentro do site é um número só, de todas as contas.
- Frete do 1º envio grátis até 31/12/2026, com a Áurea pagando o preço puro dos Correios.
- O cron diário continua quitando com o saldo a fatura que já estava em aberto ("Manter", 17/12).
- **Envio que não acontece em 3 dias leva a fatura do 1º mês em aberto embora**, de qualquer envio (17/12, 20h). O 1º mês **pago** de envio antigo segue com a equipe.
- O Mercado do cliente volta a mostrar as ofertas; a trava de custódia se confere no servidor (17/12, 20h; toca `market.ts`, com o OK do Gabriel).

## 6. Segunda e terceira rodadas (17/12, 19h56 a 20h45) — publicação
- Commit `d614090` (Mercado + regra dos 3 dias + `CLAUDE.md`), deploy `dpl_42WXRcNnsZLBa6w9b2Fmw2A1Tq2y` READY. Antes do push: `typecheck`, `eslint`, **222 arquivos / 2623 testes passando (1 pulado)**, `build`. Nenhuma migration.
- Dados em produção tocados: 5 faturas pagas pelo saldo (19:56) e 1 fatura + 1 plano cancelados (20:02). Os dois executores de uso único foram rodados a partir de `scripts/` (o de cobrança é o `faturar-custodia.test.ts`; o da varredura foi apagado depois de usado).
- Volta atrás do código: `62f8c19` (`dpl_3fsER53e12U6zoQrASJ1EC7ZGY38`). Os dados não voltam com o deploy: ver `RELATORIO_EXECUCAO_2026-12-17.md`, seção 7.
- Terceira rodada: commit `aa900d1` (extrato), deploy `dpl_CPEdGgpsBg1qvemW3TsWcRiampJR` READY; 223 arquivos / 2636 testes passando (1 pulado), `typecheck`, `eslint` e `build` ok; nenhuma migration. Quarto commit (`ecc6719`): o cliente vê o motivo; mesmos testes, `build` ok. Volta atrás só do motivo: deploy de `4bdb5c5` (`dpl_6NJdoEZ4MJy9gQSTb5ggsJKvV1SR`); do extrato inteiro: `27a020a` (`dpl_5oKmqQJmmQ8K1ghZ7MuaT3HqPeLk`), que leva junto o polimento do Início de outra sessão; não há dado a desfazer.
