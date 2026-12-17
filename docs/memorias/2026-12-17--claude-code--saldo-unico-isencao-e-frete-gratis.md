# Saldo único, isenção só CEO/Áurea, frete grátis e fatura em aberto — memória do agente

- **Data:** 2026-12-17 · **Agente:** claude-code (chat Controle da manutenção) · **Projeto/branch:** `main` (pasta completa). MD de execução: `docs/manutencao-2026-12/MD_EXECUCAO_2026-12-17--correcoes-saldo-isencao-frete.md`.

## 1. Estado em uma tela
- **Saldo dos clientes é um número só, com Áurea e CEO dentro** (Rogério, 15/12, desfazendo 11/12). `resumoDeSaldos` soma tudo; não existe `excluir`, `fora` nem `ehContaDaEmpresa`. Teste: `saldo-unico.test.ts`.
- **Só Áurea e CEO têm isenções** (taxas, custódia, bloqueio). A equipe perdeu a isenção do bloqueio por fatura vencida (`contaBloqueavel`). Nenhum outro cliente tinha isenção de 1º mês: conferido em produção.
- **Frete grátis no 1º envio até 31/12/2026** (`src/domain/frete-gratis.ts`): `frete.valorCents` = 0, custo da Áurea em `frete.patrocinio.custoCents` (preço puro do contrato, sem os R$ 4,00), sem ledger e sem extrato; Financeiro mostra o custo. Pergunta ao contador nº 37.
- **Cron diário quita com saldo a fatura já em aberto** (`cobrarConta`): o débito automático só existia na emissão e deixava 4 contas com fatura de dezembro pendente e moeda travada mesmo com saldo.

## 2. Decisões e o porquê
- "Fatura paga, efeito zero" não era erro de ledger: as 225 contas fecham com o livro e toda fatura paga tem o débito. Eram faturas em aberto (linha com efeito R$ 0,00) e o par ajuste+custódia do evento. O defeito real foi a fatura que nunca era cobrada depois do crédito.
- A Áurea "paga os Correios" sem Mercado Pago: a pré-postagem nasce no contrato e a fatura vai para a Áurea. Não existe pagamento por API do saldo do Mercado Pago para isso.
- O 1º mês de custódia do envio continua cobrado no frete grátis (o pedido foi só o valor dos Correios).

## 3. O que aprendi (armadilhas, comandos, caminhos)
- **Teste que mexe com data de promoção precisa fixar o relógio** (`vi.useFakeTimers({ toFake: ['Date'] })`): os testes de frete rodam DEPOIS de 31/12/2026; o bloco do grátis fixa dezembro de propósito.
- `vi.stubEnv` vaza para os testes seguintes do arquivo: desfaça com `vi.unstubAllEnvs()` em `afterEach` (o e-mail do CEO transformou a conta de teste em isenta).
- Arquivos do repositório são CRLF no disco: edição por script precisa preservar (`abrir()` normaliza e regrava). Strings no shell com crases e `$`: gravar o script em arquivo.
- Leitura de produção: `BEGIN READ ONLY`, e-mails mascarados; as tabelas usam `created_at`/`criado_em` bigint (ms).
- Estado da conferência dos subchats de novembro: tudo mesclado; migrations até 060 aplicadas; e-mails saem de verdade (31 enviados); falta ver o frete +R$ 4,00 em uso real (nenhum envio tem o acréscimo ainda). Relacionadas: [[regra-de-negocio-so-com-pergunta]], [[commit-so-depois-do-merge]].
