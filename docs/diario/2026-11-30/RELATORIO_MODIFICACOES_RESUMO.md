# Relatório de Modificações (resumo) | 31/10 a 30/11/2026

```
Tipo 4 de 5 · público: quem precisa autorizar ou clicar
```

**Estrutural no período**
- 8 migrations no banco (048, 049, 050, 053, 056, 057, 058, 059), todas em produção.
- Custódia numa regra só: o plano por mês e a cobrança do dia 1º saíram do código.
- Isenção da conta Áurea e do CEO, ligada por duas variáveis na Vercel.
- Cada cliente recebe só os próprios dados; ações sensíveis pedem senha.
- Recursos ligáveis sem deploy em `/admin/features`.
- Integrações: Meta (Pixel e API de Conversões) ativa; e-mail montado, mas parado.
- Pasta nova na raiz: `Central de Organização/`.
- Dados corrigidos direto no banco em 14, 15, 22 e 23/11 (lista no detalhado).

**Você precisa clicar / autorizar**
- Colocar a chave do Resend na Vercel (e-mails).
- Decidir quando religar a senha na negociação (`/admin/features`).
- Responder ao contador a pergunta nº 21 e aprovar o texto do frete.
- Testar o app no iPhone e no Android.
