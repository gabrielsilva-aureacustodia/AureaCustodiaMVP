# Saldo dos clientes: um número só no Admin | Execução — 11/12/2026

## RETOMADA
Só no working tree da `main` (nada commitado, nada em produção). Feito: o cálculo central (`resumoDeSaldos`), a lista de Usuários, os Indicadores, o Financeiro, a exportação "Contas" e o fluxo mês a mês. Testes novos verdes; typecheck e lint limpos.
Pendente: conferir as telas logado no site publicado depois do deploy (não abri o painel no navegador).
Decisões que são do Gabriel: ver "Perguntas" no fim.

## O que o Rogério viu e a causa
Financeiro: **R$ 2.089,30 · 221 contas**. Usuários: **R$ 2.629,30 · 222 contas**. Diferença: **R$ 540,00 e 1 conta** = a conta da própria Áurea.
- O Financeiro (`carregarFinanceiro`) passa `excluir: ehContaDaAurea` para `saldoDosClientes`: o dinheiro da Áurea não é de terceiros.
- A lista de Usuários somava `l.saldo` de todas as linhas, e os Indicadores somavam `u.balance` de todas as contas. Ninguém mandava a Áurea ficar de fora ali.
- Os R$ 540,00 vêm de 3 moedas vendidas por R$ 180,00 a clientes (negociações #77 e #78, 07/12/2026). O livro confere: venda +540,00 na conta da Áurea.

## Conferência no banco (leitura, `BEGIN READ ONLY`, 11/12/2026)
- 222 contas, soma R$ 2.618,30; sem a Áurea, R$ 2.078,30 em 221 contas. (Os números dos prints eram um pouco mais velhos; os dois se mexeram juntos, R$ 11,00 a menos.)
- **Nenhuma conta com saldo diferente da soma do livro-razão.** Nenhum lançamento de e-mail inexistente. O saldo está certo; o erro era de apresentação.
- Reservas em 11/12: nenhuma oferta pré-paga aberta, nenhum saque a caminho.

## O que mudou
| Onde | Antes | Agora |
|---|---|---|
| `src/domain/admin/financeiro.ts` | `saldoDosClientes` calculava tudo junto, com o livro | nova `resumoDeSaldos` (sem livro) é a única conta; `saldoDosClientes` a usa e soma a reconciliação. Devolve também `fora` (quantas contas e quanto ficou de fora) |
| Usuários (`page.tsx`, `ficha.ts`) | "Saldo somado", todas as contas, sem reserva | "Saldo dos clientes": mesma função, sem a Áurea, com reserva; detalhe diz quanto a Áurea tem e que ficou de fora. Linha da Áurea ganha o selo "Conta da Áurea · fora do saldo dos clientes" |
| Indicadores (`kpis.ts`, `Indicadores.tsx`) | "Contas com saldo" e `saldoTotal` incluíam a Áurea | mesma função; a Áurea não conta como "com saldo" |
| Financeiro (`Financeiro.tsx`) | só dizia 221 contas | diz "fora: conta da Áurea R$ …" e tem uma linha na conta que fecha o saldo com a soma de todas as contas |
| Exportação "Contas" (`relatorios/dados.ts`) | a soma da coluna Saldo passava do painel sem explicação | observação no topo do relatório explicando a conta da Áurea (colunas não mudam: contrato de `API_RELATORIOS.md`) |
| Fluxo "Receita mês a mês" (`resumirFinanceiro`) | somava o débito do livro de fatura **paga e depois cancelada** | ignora débito de fatura cancelada |

### O segundo erro, achado na auditoria
"Receita mês a mês" usava o livro-razão (débitos de custódia); a "Receita bruta" da DRE usa as faturas pagas. Em produção: **5 faturas pagas e depois canceladas (R$ 266,00)** — o livro guarda o débito (não se reescreve) e o dinheiro voltou ao cliente por estorno (2) ou por ajuste manual (3). O fluxo passava a receita em R$ 266,00. Ligadas ao livro pela referência da fatura (`FAT-…`).

## Teste vermelho que não era meu
`src/server/admin/notificacoes.test.ts` (2 testes) falhava desde 09/12/2026: o teste fixa `AGORA` em 02/12 mas `carregarPainel` e `despacharPendentes` leem o relógio real, e a janela de 7 dias dos disparos fechou. Corrigido só no teste (`vi.useFakeTimers({ toFake: ['Date'] })` nesses dois casos); nenhum código de notificação mudou. Mesma família do `frete-envio.test.ts` de 22/11.

## Testes
Suíte completa: 2.573 verdes, 2 vermelhos (os de notificações, já corrigidos e reexecutados: 14/14). Lint dos arquivos alterados limpo; typecheck limpo.
`src/domain/admin/saldo-unico.test.ts` (novo): Financeiro, lista de Usuários e Indicadores diante do MESMO estado têm de dar o mesmo número, ao centavo, com reserva e com a Áurea. `financeiro.test.ts`: fatura cancelada fora do fluxo; `resumoDeSaldos` (o que ficou de fora; reserva só de quem está no conjunto).

## Achados que NÃO mexi (decisão do Gabriel, do contador ou de outra frente)
1. **Ajustes manuais somam R$ 23.989,90 (41 lançamentos)** contra R$ 1.524,60 de depósitos pelo gateway. Dois deles são de R$ 11.100,00 ("Saldo para compra de moedas", na conta da Áurea, e "Deposito em conta", na do CEO), e o CEO sacou R$ 21.090,00. Se foram transferências reais por fora do Mercado Pago, o cartão "Depósitos de clientes" subestima o que entrou: depósito por fora está sendo lançado como `ajuste`. O Financeiro já avisa "ajustes a regularizar (ITG 2000)".
2. ~~A conta do CEO continua dentro do "Saldo dos clientes"~~ — **resolvido no mesmo dia (11/12/2026): o Gabriel mandou tirar.** Ver "Conta do CEO" abaixo.
3. **Venda das moedas da Áurea** (os R$ 540,00) não entra na DRE, que só lê comissão, custódia e tarifas. Como se classifica é do contador.
4. **NFS-e:** 13 faturas pagas sem pedido de nota (R$ 326,00) e 12 notas de custódia rejeitadas (R$ 26,00); notas de comissão somam R$ 52,50 contra R$ 81,60 no livro. Prováveis negociações e faturas de antes de 23/10 (início das notas). Decisão fiscal: não toquei.
5. `src/server/admin/resultados.ts` tem uma alteração de outra frente no working tree (contagem da fila da bancada) — não é minha e não foi mexida.

## Conta do CEO (decisão do Gabriel, 11/12/2026: "Tira a conta do CEO do saldo dos clientes")
`ehContaDaEmpresa` (`src/domain/isencao.ts`) = conta da Áurea **ou** do CEO, pelos mesmos e-mails de ambiente de sempre. Financeiro, lista de Usuários, Indicadores e a observação da exportação "Contas" usam ela no lugar de `ehContaDaAurea`. A linha do CEO em Usuários ganha o selo "Conta do CEO · fora do saldo dos clientes" (`LinhaUsuario.contaDaEmpresa: 'aurea' | 'ceo' | null`). `fora` soma as duas contas, e os textos dizem "contas da empresa (Áurea e CEO)".
**Só apresentação:** nenhuma taxa mudou. O CEO continua sem custódia e paga comissão normal com clientes (regra de 22/11, `isencao.ts`). Teste novo garante que as duas perguntas ("é conta da empresa?" e "é a conta da Áurea?") seguem separadas.

## Perguntas ao Gabriel
1. ~~Tirar também a conta do CEO do "Saldo dos clientes"?~~ Respondida: tirar (acima).
2. Depósito por fora do gateway deve ganhar um tipo próprio no livro (em vez de `ajuste`)? É mudança de contabilização, fica com o contador.
