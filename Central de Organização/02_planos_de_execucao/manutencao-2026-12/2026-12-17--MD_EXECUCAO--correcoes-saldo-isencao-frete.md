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
| 5 | Fatura de custódia de dezembro paga sem efeito no saldo | **feito** — seção 2.C (4 contas serão cobradas na passada de 18/12 05:13) |
| 6 | Frete dos Correios grátis no 1º envio de quem nunca enviou moeda, até 31/12; a Áurea paga o preço puro do contrato | **feito** — seção 2.D |
| 7 | Este MD e um documento de uma página no brandbook | este arquivo + `docs/diario/2026-12-17/RELATORIO_CORRECOES_1_PAGINA.html` |
| 8 | Tudo em produção, com migrations | fim da lista — seção 4 |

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

## 3. Conferência dos subchats de novembro

Conferido em 17/12/2026, só leitura:
- **Repositório:** as 5 branches das frentes que ficaram em worktree (cancelar envio e nota, e-mails de movimentação, frete +R$ 4,00, notas do cliente, segurança com senha) estão **todas mescladas na `main`**. As worktrees seguem em disco (nada apagado).
- **Banco de produção:** as migrations vão até a **060** (a última do repositório), 53 aplicadas. Envio cancelado funciona (1 registro). NFS-e: 99 autorizadas, 12 rejeitadas, 2 canceladas. E-mails: **31 enviados de verdade** e 24 simulados (de antes de o Resend ser ligado).
- **Site:** deploy de produção `4d791ab` READY, sem erro de runtime nas últimas 48 h; `/`, `/entrar`, `/cadastrar`, `/painel` e o manifesto do PWA respondem 200; `/conta/notas`, `/conta/extrato` e `/envios` sem sessão mandam para `/entrar`.
- **Atualização de 17/12 à noite:** as telas logadas (Admin e cliente) foram conferidas ao vivo no navegador interno; o resultado e os achados novos (sobra de texto no Indicadores, Mercado sem anúncios para o cliente, datas dos ajustes no extrato) estão em `RELATORIO_EXECUCAO_2026-12-17.md`.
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
