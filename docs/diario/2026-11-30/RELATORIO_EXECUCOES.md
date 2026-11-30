# Relatório de Execuções (detalhado) | 31/10 a 30/11/2026

```
Projeto:     Real Olímpico (AUREA CUSTODIA LTDA) — repositório AureaCustodiaMVP
Família:     Execução · Tipo 1 de 5 (detalhado) · público: próximo agente
Janela:      31/10/2026 00:00 a 30/11/2026 (último commit da janela: 25/11 19:39)
Base:        c9af27a (último commit antes da janela) → alvo 9a7c31a (main = origin/main)
Volume:      126 commits (112 sem merge) · 968 arquivos · +86.351 / −2.872 linhas
             código (src): 394 arquivos, +30.736 / −2.870 · docs: 188 · Central de Organização: 375
Fonte:       git log/diff; MDs de execução (docs/diario/execucoes/); relatórios de 22/11; STATUS_VERIFICADO_23-11;
             PENDENCIAS_DO_SISTEMA (25/11); banco de produção em leitura (30/11); Vercel
Gerado em:   30/11/2026 · formato: Sintetica/processo/base_standard_rituals_v2/13_RELATORIOS.md
```

> Regra deste relatório: **verificado** = medido em produção, no banco ou no teste; **informado** = escrito por outro chat
> e não medido de novo aqui.

## 1. Tópicos na ordem real

### T01 · 31/10 — Atendimento ao cliente (casos)
Botão flutuante "Atendimento" e tela **Meus pedidos** (`/atendimento`) na área do cliente; seção **Casos** no painel
(`/admin/casos`) com contador no menu; tutorial do Admin na versão 2. Banco: migration **048** (casos, mensagens, anexos).
Anexos servidos por `api/atendimento/anexo/[id]`. Migration aplicada em produção (informado no MD de execução de 30/10).

### T02 · 03/11 — Custódia numa regra só
Saiu o plano por mês do calendário e a cobrança no dia 1º (a moeda do Sidnei travou em 01/11 tendo pago em 27/10; o
Rogério foi cobrado pela renovação de um envio sem moeda). Agora cada moeda tem **uma** data "paga até"
(`src/domain/custodia-da-moeda.ts`), um único caminho para pagar fatura (`quitar-fatura.ts`) e estorno de fatura paga com
cancelamento da nota. Migration **049**: toda entrada de dinheiro diz de onde veio; acabou o "depósito simulado".

### T03 · 05/11 — App instalável (PWA)
Botão "Baixar o app", aviso e passo a passo Android/iPhone; service worker (`src/app/sw.js/route.ts`) só guarda estáticos e
tela offline, nunca HTML, API ou saldo; cada deploy troca o `/sw.js`. RA-60.

### T04 · 09/11 — Continuidade
`docs/INDICE_VEGA.md`, ritual de sessão, `ESTADO-GERAL-2026-11-09--MD_EXECUCAO.md` e memória R11. Só documentação.

### T05 · 10/11 — Edição cadastral no painel
Ficha do usuário passa a só avisar, nunca recusar; troca de e-mail e senha direto no Supabase Auth
(`trocarEmailNoPainel`), com trilha de auditoria.

### T06 · 14 e 15/11 — Pixel e API de Conversões da Meta
Pixel e evento de cadastro pelo servidor (`src/lib/meta/`, `MetaPixel.tsx`); retirado do painel, recibos e relatórios;
contagem automática de navegação desligada (não vazar URL de área restrita). API de Conversões **comprovada em produção em
15/11** com código de teste temporário, depois removido; contas de teste apagadas (informado no relatório do Pixel).

### T07 · 14/11 — Cadastro sem envio com 1º mês já pago
Caixa "Primeiro mês de custódia já pago" (`Envio.primeiroMesPago`, migration **050**): só as moedas aprovadas ganham a
fatura de entrada já paga e a entrada `custodia_recebida_fora` no livro-razão. Corrigiu o improviso do evento de lançamento
(ajuste de saldo sem origem).

### T08 · 17 e 18/11 — Manutenção dos 16 itens do Rogério (frentes A a L, uma worktree por frente)
| Frente | Entrega | Onde |
|---|---|---|
| I | Número da moeda no recibo (tela, cartão, PDF e "Ver como o cliente vê") | `components/recibo/numero-da-moeda.ts`, `lib/pdf/recibo-pdf.ts` |
| D | Cadastro e entrada com Google primeiro; e-mail e senha recolhidos | `components/login/*` |
| C | E-mails de movimentação: fila no banco, catálogo de avisos, reenvio no cron | `lib/email/`, `server/emails/`, migration **053** |
| B | Frete + 1º mês de custódia numa cobrança; recusa devolve o mês da moeda | `domain/primeiro-mes-do-envio.ts`, `payments/conciliacao.ts` |
| E | App no iPhone: metatags, painel de instalação, diagnóstico | `components/pwa/*`, `lib/pwa/metadados.ts` |
| H | Cancelar envio não postado (cliente, equipe, bancada): devolve frete e 1º mês, cancela nota e etiqueta | `components/envios/CancelarEnvio.tsx`, migration **056** |
| A | Confirmação por senha (ou código) nas ações sensíveis, evento `seguranca.*` | `server/auth/reautenticacao.ts`, RA-50 |
| K | Frete cobrado = contrato dos Correios + R$ 4,00 (parâmetro editável) | `lib/shipping/acrescimo*.ts`, `domain/admin/configuracao.ts` |
| F | Extrato fecha com o saldo; coluna "Saldo depois"; reserva no topo | `domain/statement.ts`, `conta/extrato/page.tsx` |
| L | Relatório de armazenamento de vídeos e script de medição (só leitura) | `scripts/medir-armazenamento.mjs` |
| G | Notas fiscais do cliente em `/conta/notas` (XML e PDF auxiliar, só do dono) | `domain/nfse/notas-do-cliente.ts`, RA-62 |
| J | KPIs do conselho em `/admin/resultados/kpis` (CAC, funil, gasto de marketing) | `domain/kpis.ts`, migration **057** |

Fechamento 18/11 19:07: correções da bateria pesada (nome duplicado no export do extrato; tabela `marketing_gastos` no teste
do banco). Nota nº 41 do Rogério cancelada em 14/11 (item 10; informado). A frente M (auditoria de marketing) foi adiada.

### T09 · 22/11 — Manutenção 22-11 e QA do Davi (54 commits num dia)
- **T1 Financeiro:** saldo dos clientes no painel; taxas pagas somam custódia; troca de e-mail deixa de reescrever o
  livro-razão (migration **058**, histórico de e-mail).
- **T2/T3:** isenção da conta Áurea e do CEO (`domain/isencao.ts`, duas variáveis na Vercel); CPF ou CNPJ; peso padrão do
  balcão em gramas (mínimo 1 g); gravador de vídeo guarda o caminho por protocolo.
- **T5:** KPIs do conselho reescritos (pagante, churn por 3 motivos, margem por moeda) e código da moeda em cada negociação
  (migration **059**).
- **T6:** login do Google no app instalado.
- **R1 segurança:** cada cliente recebe só o próprio estado (B01), teste de regressão; cookie do Supabase `Secure`; CSP
  bloqueante; Pixel e API de Conversões só depois do aceite, depois revisto para uso presumido com aviso que some.
- **R2 cadastro:** validação de nome, nascimento (18+), telefone e Pix; conta nasce confirmada e entra direto (B02 revisto
  pelo Gabriel).
- **R3 dinheiro:** previsão de saque em dias úteis; depósito, oferta sem saldo, ano da moeda e CEP com motivo na tela.
- **R4 textos:** Termos 2.3, Arbitragem 2.2, Política 2.1, Tabela de Taxas 2.5 publicados pelo executor de uso único;
  404 em português; plural; tutorial; promessas que o sistema não cumpre retiradas.
- **Tester:** 15 rodadas no site; achados corrigidos no mesmo dia.
- **Central de Organização** criada e atualizada (11 commits de docs).
- **Dados em produção (informado nos MDs de 22/11):** vídeos de 4 envios religados; cadeia das análises refeita do
  GENESIS; fatura de R$ 52,00 da conta Áurea cancelada; peso de 11 envios 7 mg → 7.000 mg; 18 posições reordenadas e depois
  devolvidas ao lugar físico ("Opção A" do Gabriel); 132 hashes do livro-razão recalculados sem mudar valor.

### T10 · 23/11 — Saldo e isenção nas telas
Cartões do Financeiro somam o saldo ("Ajustes e outros"; "Sacado" sem a tarifa contada duas vezes) — pedido do Rogério
sobre Gerais, Laeticia, Leonardo e Pegge. Telas mostram "Isenta" para Áurea e CEO; **cotação única**
(`src/domain/cotacao.ts`): tela e servidor pedem o mesmo valor; trava de teste impede tela calcular taxa sem a isenção.
Conferência item a item do relatório de 22/11 (`STATUS_VERIFICADO_23-11.md`) com 3 ajustes de dado em produção:
fatura pendente de R$ 190,00 do CEO cancelada; pesos de RO-ENV-0003/0048/0014 corrigidos pela pesagem das análises;
5 notas fiscais presas recolocadas na fila.

### T11 · 25/11 — Negociação sem senha e seção Features
Confirmação por senha na negociação **desligada por padrão** (pedido do Gabriel, temporário, RA-62); saque, senha, e-mail,
Pix, dados e retirada continuam pedindo. `/admin/features` (só papel dev) liga e desliga 4 recursos, com histórico.

## 2. Arquivos tocados (os que mudam regra; um porquê cada)
| Arquivo | Por quê |
|---|---|
| `src/domain/custodia-da-moeda.ts` | uma data "paga até" por moeda; trava, telas e cron leem a mesma função |
| `src/domain/quitar-fatura.ts` | único caminho para fatura virar paga |
| `src/domain/isencao.ts` | quem não paga: conta Áurea (nada) e CEO (custódia; comissão só com a Áurea) |
| `src/domain/cotacao.ts` | todo valor de compra e venda vem de um lugar, tela e servidor |
| `src/domain/statement.ts` | extrato fecha com o saldo; taxas pagas com custódia |
| `src/domain/primeiro-mes-do-envio.ts` | frete + 1º mês numa cobrança, devolução na recusa |
| `src/server/auth/reautenticacao.ts` | senha nas ações sensíveis; negociação sob interruptor |
| `src/server/estado-do-usuario.ts` | navegador recebe só o estado do dono |
| `src/lib/shipping/acrescimo*.ts` | R$ 4,00 sobre o contrato dos Correios, editável |
| `src/server/emails/*`, `src/lib/email/*` | fila e catálogo de avisos (envio depende da chave) |
| `src/domain/nfse/notas-do-cliente.ts` | cliente vê só as próprias notas |
| `src/domain/kpis.ts` | indicadores do conselho |
| `src/server/db/migrations/048…059` | 8 migrations (ver Relatório de Modificações) |

## 3. Testes
- 25/11 (informado no `PENDENCIAS_DO_SISTEMA.md`): **2.416 testes e build verdes** antes do push de `0ac2480`.
- 23/11 (verificado): `tsc --noEmit` sem erro; `src/domain` 74 arquivos / 902 testes verdes; testes de `src/server`
  **não rodaram** (máquina sem memória).
- 30/11 (verificado, banco em leitura): 72 notas autorizadas, 8 rejeitadas, 2 canceladas; as 5 notas recolocadas na fila
  em 23/11 saíram autorizadas (nº 62 a 66). 219 contas, saldo total R$ 12.380,00.
- Este relatório não rodou teste novo: é documentação.

## 4. Bloqueios deixados para o humano
1. **E-mails:** `RESEND_API_KEY` não existia na Vercel em 23/11; **20 e-mails parados na fila, 0 enviados** (30/11). Sem
   "Esqueci minha senha" para o cliente.
2. **8 notas fiscais rejeitadas** (cliente sem CPF/nome; uma com e-mail digitado errado). **Hoje (30/11) fecha a
   competência de novembro.**
3. Negociação sem senha é **temporária** (RA-62): decidir quando religar em `/admin/features`.
4. Teste do app no iPhone e no Android.
5. Contador: pergunta nº 21 (como classificar o acréscimo de R$ 4,00 do frete); perguntas da frente B.
6. Aprovar o texto da tela do frete; vídeo "Veja como se cadastrar"; plano do Supabase para vídeos; CPF por API;
   horizonte do LTV; custódia que o CEO pagou antes da isenção (devolver ou não).
7. Conferir logado: Financeiro do admin, isenção nas telas, botão de vídeo na ficha.

## 5. O que os MDs de execução já cobrem (não recopiado)
`docs/diario/execucoes/2026-11-17--manut-*` (frentes A–L) · `docs/diario/execucoes/2026-11-22--*` (T1–T6, R1–R4) ·
`docs/diario/2026-11-22/RELATORIO_*` · `docs/manutencao-2026-11/garantias/` · `docs/manutencao-2026-11/STATUS_VERIFICADO_23-11.md`
· `docs/manutencao-2026-11/PENDENCIAS_DO_SISTEMA.md` · `Central de Organização/README.md`.

## 6. Próximo ato (um)
Ligar o envio de e-mails (chave do Resend na Vercel, DNS conferido) e esvaziar a fila de 20 avisos — é o único item que o
cliente sente todo dia e que não depende do contador.
