# Relatório de execução — manutenção de 17/12/2026

Chat: CONTROLE da manutenção · repositório `C:\dev\AureaCustodiaMVP`, branch `main`.
Complementa o plano `MD_EXECUCAO_2026-12-17--correcoes-saldo-isencao-frete.md` (o "o que" e o "porquê" de cada item) e o relatório de uma página `docs/diario/2026-12-17/RELATORIO_CORRECOES_1_PAGINA.html`.
Este arquivo é o fechamento: **tudo o que foi executado, tudo o que foi conferido no site de verdade e o que ainda falta.**

## 0. Em uma frase

Os pedidos do Gabriel e do Rogério de 17/12 estão **no ar** (commit `b3374bc`, deploy READY, sem erro de runtime). A conferência de hoje à noite, feita no navegador logado, achou **uma sobra de texto** (corrigida) e **dois defeitos antigos** que dependem de decisão do Gabriel antes de mexer (Mercado sem anúncios para o cliente; datas dos ajustes no extrato). A cobrança automática das faturas de dezembro em aberto só aparece depois da passada do cron de **18/12 às 05:13**.

## 1. Pedidos × o que foi entregue

| # | Pedido (17/12/2026) | Entrega | Estado |
|---|---|---|---|
| 1 | Conferir se os subchats de novembro foram resolvidos (repositório, admin e plataforma de verdade) | 5 branches mescladas na `main`; migrations até a 060 aplicadas (53); NFS-e, e-mails, envio cancelado e acréscimo de frete conferidos no banco e, hoje à noite, nas telas do Admin e do cliente | **Feito** |
| 2 | Áudios do Rogério — saldo dentro do site é um número só (15/12, dois áudios) | `resumoDeSaldos` soma todas as contas; sumiram "Contas da própria empresa", "fora do saldo dos clientes" e o selo da lista; Financeiro e Usuários mostram o mesmo número | **Feito** (sobra no Indicadores corrigida hoje, ver 4.1) |
| 3 | Print 1: isenção do 1º mês de custódia — existe para outros? Só Rogério (CEO) e a Áurea podem | Era a conta do próprio Rogério. Banco: nenhum outro cliente tem o 1º mês isento. A única isenção a mais (equipe fora do bloqueio por fatura vencida) foi retirada | **Feito** |
| 4 | Movimentações do CEO e da Áurea aparecem normalmente no Financeiro | Contas incluídas em saldo, KPIs e fichas; a isenção de taxa segue só no cálculo da taxa | **Feito** |
| 5 | Áudio de 12/12 e prints 6 e 7 — fatura de custódia de dezembro paga, mas saldo não muda | Defeito real: fatura em aberto nunca era cobrada depois que o cliente recebia crédito. O cron diário agora quita com o saldo as faturas já em aberto. O extrato passou a dizer "nada saiu do saldo" | **Corrigido; efeito em 18/12 05:13** (ver 4.3) |
| 6 | Frete dos Correios grátis no 1º envio de quem nunca enviou moeda, até 31/12, a Áurea pagando o preço puro do contrato | Regra em `src/domain/frete-gratis.ts`, com 14 testes de envio e os de domínio; custo da Áurea (sem os R$ 4,00) no cartão do Financeiro | **Feito**, com a ressalva do Mercado Pago (6.1) |
| 7 | Organizar tudo num MD; documento de uma página no brandbook; ler o último documento de modificações | MD de execução, PDF de uma página enviado, cópias na Central de Organização, memória e índices atualizados | **Feito** |
| 8 | Tudo em produção, com migrations | Push e deploy feitos; **nenhuma migration nova** (o frete grátis vive no `jsonb` de `envios.frete`) | **Feito** |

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

## 3. Conferência ao vivo (navegador interno, conta de desenvolvimento do Gabriel, 17/12 por volta das 21h)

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

## 4. O que faltou — achados desta releitura

### 4.1 Sobra de texto no Indicadores — **corrigida**
`src/components/admin/resultados/Indicadores.tsx:176` ainda dizia "(sem as contas da Áurea e do CEO)" ao lado de um valor que já as incluía: exatamente a "observação no administrativo" que o Rogério não quer. Removida.

### 4.2 Mercado e Compras mostram "0 anúncios à venda" para o cliente — **decisão do Gabriel**
- **O que se vê:** na conta do Gabriel, `/mercado` e `/compras` mostram "0 anúncios à venda · Sem oferta de venda" nos dois tipos de moeda. O banco tem **165 ofertas de venda** (Áurea 97, CEO 58, mais 10 de 5 clientes); `/admin/resultados/kpis` mostra "À venda 158" e "7".
- **Causa (reproduzida em teste):** `lotsFromOffers` (`src/domain/market.ts:179`) descarta a oferta cuja moeda tem a custódia vencida, perguntando ao estado do navegador. Desde o B01 (22/11/2026) o navegador recebe só a própria conta e as próprias faturas (`src/domain/estado-do-usuario.ts`), então, para a moeda de outra pessoa, a pergunta não acha dono nem fatura e responde "impede". Resultado: o cliente só vê as próprias ofertas. Com o estado completo o teste devolve 1 lote; com a visão do cliente, 0.
- **Não é de hoje:** nenhum arquivo dessa cadeia mudou no commit de 17/12. A compra por oferta de compra (que casa no servidor) continua funcionando, por isso passou despercebido.
- **Correção proposta (pequena):** o servidor, que tem o estado completo, tira da visão do cliente as ofertas que a custódia impede; o navegador deixa de refazer essa conta. Toca em `market.ts`, que é superfície protegida: **só com o OK do Gabriel.**

### 4.3 Extrato junta os ajustes numa linha só, com a data errada (prints 6 e 7) — **decisão do Gabriel**
- Exemplo real (conta do Carlos Afonso): o livro-razão tem +R$ 10,00 em 07/11 (ajuste, "custódia paga no evento"), a fatura de novembro paga, a fatura de dezembro emitida em 07/12 com saldo zero (por isso ficou em aberto) e +R$ 20,00 em 12/12 ("Depositado em conta"). O extrato mostra uma linha "Saldo anterior e ajustes feitos pela equipe R$ 30,00" datada 07/11, o que faz parecer que havia R$ 20,00 de saldo na emissão da fatura e que nada foi descontado.
- **Causa:** `userStatement` (`src/domain/statement.ts:442`) calcula o "ajuste" como o resto da conta e o põe dois segundos antes do primeiro evento; a data real dos ajustes só existe no livro-razão, que a tela do cliente (feita no navegador) não recebe.
- **Correção proposta:** passar ao extrato os ajustes datados do livro-razão (com o motivo) e deixar a linha "saldo anterior" só para o que sobrar. Para o extrato do cliente isso exige um campo novo no estado entregue ao navegador (`types.ts`, superfície protegida). Só no Admin dá para fazer sem tocar em `types.ts`, mas aí a tela do cliente e a da equipe passariam a divergir. **Pede decisão.**
- Hoje o problema do saldo em si está resolvido (o cron cobra a fatura em aberto); o que sobra é a leitura do extrato.

### 4.4 Observação sem ação: "Custódia paga R$ 1.264,00" × DRE "R$ 998,00"
O quadro "de onde vem cada centavo" soma os débitos brutos de custódia no saldo; a DRE soma só faturas pagas. A diferença de R$ 266,00 são devoluções feitas como ajuste da equipe (R$ 234,00 da cobrança indevida de 01/10, antes do estorno automático existir, mais R$ 32,00 de estornos). Fecha; só não é óbvio.

## 5. O que não consegui conferir
- **Pagamento e etiqueta do frete grátis em produção:** exigiria criar um envio real e uma pré-postagem no contrato dos Correios. Está coberto por testes (domínio e servidor) e o anúncio aparece na tela; o primeiro envio real é a prova que falta.
- **Cobrança automática das 4 contas:** só roda em 18/12 às 05:13. A conferência é uma consulta ao banco depois dessa hora.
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

## 7. Como voltar atrás
Vercel → projeto → Deployments → deploy anterior READY (`4d791ab`, `dpl_DspVc8789VvvyHEJ4GuiBirk3zs8`) → ⋯ → **Promote to Production**. Sem migration, sem chave de estado.
