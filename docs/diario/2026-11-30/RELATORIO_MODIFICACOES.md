# Relatório de Modificações (detalhado) | 31/10 a 30/11/2026

```
Tipo 3 de 5 · público: próximo agente · filtro: estrutural, crítico, pasta nova na raiz, integração, banco, variável
Comparado com:  c9af27a (31/10, antes da janela) → 9a7c31a (main = origin/main, 25/11)
Volume:         968 arquivos (+86.351 / −2.872) · src 394 · docs 188 · Central de Organização 375 · scripts 4 · public 4
```

## 1. Tabela

| Item | Tipo | Path | Consequência |
|---|---|---|---|
| Migration 048 — casos de atendimento | infra (banco) | `src/server/db/migrations/048_casos_de_atendimento.sql` | tabelas de casos, mensagens e anexos; base do `/atendimento` e `/admin/casos` |
| Migration 049 — origem do depósito | infra (banco) | `049_origem_do_deposito.sql` | `Deposit.origem/metodo/refExterna`; extrato diz de onde veio cada entrada |
| Migration 050 — 1º mês pago no cadastro | infra (banco) | `050_primeiro_mes_pago_no_envio.sql` | `Envio.primeiroMesPago`; entrada `custodia_recebida_fora` no livro |
| Migration 053 — e-mails pendentes | infra (banco) | `053_emails_pendentes.sql` | fila de avisos; reenvio no cron diário |
| Migration 056 — envio cancelado | infra (banco) | `056_envio_cancelado.sql` | cancelar envio não postado com devolução e trilha |
| Migration 057 — gasto de marketing | infra (banco) | `057_gasto_de_marketing.sql` | base do CAC nos KPIs |
| Migration 058 — histórico de e-mail | crítico (banco) | `058_historico_de_email.sql` | **remove a FK** do livro-razão para e-mail; trocar e-mail não reescreve o livro |
| Migration 059 — código da moeda na negociação | contrato (protegido) | `059_trades_codigo_da_moeda.sql`, `Trade.coinIds` | comissão por moeda; negociações antigas sem código |
| Regra única da custódia | crítico (domínio) | `src/domain/custodia-da-moeda.ts`, `quitar-fatura.ts`, `cobranca-de-entrada.ts` | plano por mês do calendário e cobrança do dia 1º **saíram do código** |
| Isenção Áurea e CEO | env + regra (protegido) | `src/domain/isencao.ts`, `cotacao.ts`, `market.ts`; `NEXT_PUBLIC_AUREA_CONTA_PROPRIA_EMAIL`, `NEXT_PUBLIC_AUREA_CONTA_CEO_EMAIL` | sem as variáveis não há isenção; reconhecimento só por e-mail, nunca por CNPJ |
| Cotação única | contrato | `src/domain/cotacao.ts` + trava de teste | tela que calcula taxa sem passar pela cotação quebra o teste |
| Estado por usuário | crítico (segurança) | `src/server/estado-do-usuario.ts`, `estado-nao-vaza.test.ts` | navegador recebe só o estado do dono; rota nova que chama `getState()` quebra o teste |
| Confirmação por senha | crítico (segurança) | `src/server/auth/reautenticacao.ts` (RA-50) | ações sensíveis pedem senha; **negociação desligada por padrão desde 25/11 (RA-62)** |
| Interruptores de recurso | contrato | `src/server/config/features.ts`, `/admin/features` | 4 recursos ligáveis sem deploy, só papel dev, com histórico |
| CSP bloqueante e cookie Secure | infra (cabeçalho) | `next.config.mjs`, `src/lib/seguranca/csp.mjs`, `src/server/auth/client.ts` | origens liberadas: Meta, Supabase, Mercado Pago |
| Pixel e API de Conversões da Meta | integração | `src/lib/meta/`, `src/components/meta/MetaPixel.tsx`; `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` | uso presumido com aviso que some (RA-61); fora do painel, recibos e relatórios |
| E-mails transacionais | integração | `src/lib/email/`, `src/server/emails/`; `EMAIL_REMETENTE` | **sem `RESEND_API_KEY` nada sai** |
| PWA | infra | `src/app/sw.js/route.ts`, `public/offline.html`, `public/pwa/*`, `scripts/gerar-icones-pwa.mjs` | service worker sem cache de HTML/API; middleware libera manifesto e ícones (RA-60) |
| Rotas novas | contrato | `/atendimento`, `/conta/notas`, `/admin/casos`, `/admin/features`, `api/atendimento/*` | segmento novo precisa entrar na lista de rotas protegidas |
| Documentos legais | contrato (jurídico) | Termos 2.3, Arbitragem 2.2, Política 2.1, Tabela de Taxas 2.5; `scripts/publicar-documentos-legais.test.ts` | cada cliente aceita de novo; publicação por executor de uso único |
| Central de Organização | pasta (raiz) | `Central de Organização/` (375 arquivos) | cópias e índices; **o original manda** |
| Dados de produção | crítico (dados) | `aurea.ledger_entries`, `analises`, `recibos`, `envios`, `faturas_custodia`, `nfse_emissoes` | ver §3 |

## 2. O que NÃO mudou de estrutura
Stack (Next.js 15, React 19, TypeScript strict), as três camadas, persistência plugável, comissão (0,5% + R$ 1,00 por
lado), preço da custódia (R$ 2,00 por moeda por mês), casamento preço-tempo por tipo de moeda. `fees.ts`, `constants.ts`
e o contrato de `store/types.ts` não foram tocados.

## 3. Escritas em produção fora do código (dados)
| Data | O quê | Fonte |
|---|---|---|
| 14/11 | nota nº 41 do Rogério cancelada | informado |
| 15/11 | contas de teste do Pixel apagadas | informado |
| 22/11 | vídeos de RO-ENV-0012/0024/0037/0044 religados; cadeia das análises refeita; recibos com hash novo | informado (MD T3) |
| 22/11 | fatura de R$ 52,00 da conta Áurea cancelada | informado (Garantia §2) |
| 22/11 | peso inicial de 11 envios 7 mg → 7.000 mg | informado (MD T3) |
| 22/11 | 18 posições reordenadas e devolvidas ao lugar físico ("Opção A") | informado (MD T3) |
| 22/11 | 132 hashes do livro-razão recalculados (valores iguais) | informado |
| 22/11 | versões novas dos documentos legais gravadas | informado |
| 23/11 | fatura pendente de R$ 190,00 do CEO cancelada; pesos de RO-ENV-0003/0048/0014; 5 notas recolocadas na fila | verificado (backup em arquivo) |

## 4. Atualizações de MD de pasta
`src/server/db/migrations/README.md` (048–059) · `RISCOS_ASSUMIDOS.md` (RA-50, RA-60, RA-61, RA-62) ·
`src/server/config/ATALHOS.md` · `src/lib/shipping/README.md` · `docs/INDICE_VEGA.md` e `ESTADO-GERAL` · `CLAUDE.md`
(frete + R$ 4,00, regra única da custódia, 1º mês pago no cadastro).

## 5. Observações
- **Número RA-62 repetido** em `RISCOS_ASSUMIDOS.md` (PDF auxiliar da nota e negociação sem senha). Renumerar o segundo.
- Fora do Git: `corrigir-videos-e-posicoes.cjs` na raiz (só com `--so-videos`), `.agents/`, partes de `docs/polimento/`.
- A edição de 25/11 do `PENDENCIAS_DO_SISTEMA.md` tirou a seção de 23/11 que apontava para `STATUS_VERIFICADO_23-11.md`;
  o arquivo continua no repositório.
