# Relatório de Execuções (resumo) | 31/10 a 30/11/2026

```
Tipo 2 de 5 · público: humano ou agente com pressa · máximo uma página
Branch:   main (= origin/main, 9a7c31a) · 126 commits · em produção
```

**Feito**
- T01 31/10 Atendimento ao cliente: botão, Meus pedidos, Casos no painel (migration 048).
- T02 03/11 Custódia numa regra só: uma data "paga até" por moeda; sem cobrança no dia 1º (049).
- T03 05/11 App instalável (PWA).
- T04 09/11 Índices de continuidade.
- T05 10/11 Edição cadastral e troca de e-mail/senha pelo painel.
- T06 14–15/11 Pixel e API de Conversões da Meta, comprovados em produção.
- T07 14/11 Cadastro sem envio com 1º mês já pago (050).
- T08 17–18/11 Frentes A–L: senha nas ações sensíveis, 1º mês no envio, fila de e-mails (053), Google primeiro, PWA no
  iPhone, extrato = saldo, notas do cliente, cancelar envio (056), nº da moeda no recibo, KPIs (057), frete + R$ 4,00,
  relatório de vídeos.
- T09 22/11 Financeiro, isenção Áurea/CEO, CPF ou CNPJ, peso do balcão, KPIs refeitos (058, 059), segurança (B01, CSP,
  cookies), cadastro que entra direto, documentos legais novos, 15 rodadas de Tester, Central de Organização.
- T10 23/11 Cartões do Financeiro somam o saldo; "Isenta" nas telas; cotação única; 3 ajustes de dado.
- T11 25/11 Negociação sem senha (temporário) e `/admin/features`.

**Não feito**
- Envio de e-mail (20 parados na fila, 0 enviados) e "Esqueci minha senha".
- 8 notas fiscais rejeitadas por cadastro incompleto.
- Teste no iPhone/Android; texto do frete; vídeo do cadastro; frente M (marketing).

**Bloqueio para você**
- Chave do Resend na Vercel · cobrar CPF dos 8 clientes **hoje (fim da competência)** · religar a senha na negociação
  quando quiser · pergunta nº 21 ao contador.

**Próximo ato:** ligar o envio de e-mails e esvaziar a fila.

**Teste:** verde (2.416 testes e build em 25/11; informado) · domínio 902/902 em 23/11 (verificado).
