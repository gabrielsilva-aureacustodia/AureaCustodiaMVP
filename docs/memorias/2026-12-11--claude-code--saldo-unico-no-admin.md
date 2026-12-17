# Saldo dos clientes: um número só no Admin — memória do agente

- **Data:** 2026-12-11 · **Agente:** claude-code · **Projeto/branch:** `main` (pasta completa), tudo só no working tree, sem commit.

## 1. Estado em uma tela
`resumoDeSaldos` (`src/domain/admin/financeiro.ts`) é a única conta do "Saldo dos clientes": Financeiro, lista de Usuários e Indicadores a chamam. **[SUPERADO em 17/12/2026: a Áurea e o CEO voltaram para dentro da soma — ver 2026-12-17--claude-code--saldo-unico-isencao-e-frete-gratis.md]** Ela deixava as contas da empresa — a da Áurea e a do CEO — de fora (`excluir: ehContaDaEmpresa`, em `isencao.ts`; o Gabriel mandou tirar a do CEO em 11/12/2026, no mesmo dia), soma a reserva (oferta pré-paga, saque a caminho) e devolve `fora` com o que excluiu. `saldo-unico.test.ts` quebra se uma tela voltar a somar `balance` por conta própria.

## 2. Decisões e o porquê
- O susto (R$ 2.089,30 × R$ 2.629,30; 221 × 222 contas) era a conta da Áurea (R$ 540,00): só o Financeiro a excluía. Os saldos em si estavam certos: toda conta bate com a soma do seu livro-razão.
- O fluxo "Receita mês a mês" lia o livro e contava o débito de custódia de fatura paga e depois cancelada (5 faturas, R$ 266,00); a DRE lê faturas pagas. Agora o fluxo ignora débito de fatura cancelada.
- A exportação "Contas" não mudou de colunas (contrato de `API_RELATORIOS.md`); ganhou uma observação sobre a Áurea.

## 3. O que aprendi (armadilhas, comandos, caminhos)
- Qualquer número novo de saldo no Admin sai de `resumoDeSaldos`; nunca `reduce` sobre `balance`.
- Para ler produção: script avulso na pasta temporária da sessão, `BEGIN READ ONLY` + `ROLLBACK`, e-mails mascarados. A coluna de `buy_orders` é `pago_antecipado` (não `_cents`).
- Em aberto, não codificado: ajustes manuais de R$ 23.989,90 contra R$ 1.524,60 de depósitos do gateway (dois de R$ 11.100,00); venda das moedas da Áurea fora da DRE; 13 faturas pagas sem pedido de NFS-e. São decisões do Gabriel e do contador. Relacionada: [[regra-de-negocio-so-com-pergunta]].
