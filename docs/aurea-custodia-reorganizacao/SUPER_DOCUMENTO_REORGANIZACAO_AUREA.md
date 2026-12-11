# Super documento — Reorganização Áurea Custódia (multiproduto)

```
Versão:      0.1 — 11/12/2026 (rascunho-base para preencher; main 6e45ba6)
Escopo:      (1) plataforma + admin + domínio passam a ser Áurea Custódia; (2) Real Olímpico vira seção/produto dentro dela;
             (3) novo produto: obras de arte com tokenização fracionada em 100 partes
Fontes:      conversa com o Gabriel (11/12/2026) · PDF do Rogério (fontes/) · CLAUDE.md · docs/marca/BRANDBOOK_REAL_OLIMPICO.md ·
             docs/INDICE_VEGA.md · leitura do código em 11/12/2026
Prazo:       31/01/2027 (proposta comercial desta pasta)
Regra:       acrescente, não apague; decisão nova entra no §14 com data. O que ainda é suposição está marcado ⚠ e listado no §12.
```

Este documento é o contexto vivo da mudança. Quem for mexer em qualquer coisa da reorganização lê o §1, o §3 e o §11 e, só então, o código.

---

## 1. Em uma tela

- **Decisão (Gabriel, 11/12/2026):** a **Áurea Custódia** volta a ser a marca de toda a empresa e do site. O **Real Olímpico** deixa de ser o nome da plataforma e passa a ser **um dos produtos/marcas** dentro dela (custódia e negociação de moedas olímpicas). Nasce um **segundo produto**: obras de arte, com cada obra dividida em **100 partes** (1% cada) que podem ser vendidas e revendidas.
- **O que o Rogério propôs e foi descartado:** fazer a arte virar "produto do Real Olímpico" (o PDF dele diz "Dois produtos no mesmo site: Real Olímpico"). Fica a **lógica de negócio** do PDF; some o **enquadramento de marca**.
- **Três módulos de trabalho:**
  1. **M1 — Plataforma Áurea:** site, app logado e admin redesenhados para comportar vários produtos, nova narrativa e **troca de domínio** para o da Áurea.
  2. **M2 — Real Olímpico como seção:** o produto de moedas vive dentro da Áurea, de forma natural, sem fricção (mesma conta, mesmo saldo, mesma sessão).
  3. **M3 — Produto Arte:** marca/nome do produto, regras, recibos, livro-razão, telas do cliente e do admin.
- **O que já existe e se reaproveita:** conta única, saldo em reais, pagamentos (Mercado Pago), ledger com hash encadeado, recibo com hash SHA-256, NFS-e, notificações, atendimento, admin com papéis, logística (Correios), PWA. Tudo no mesmo Next.js 15 + Supabase + Vercel.
- **O que NÃO existe:** qualquer noção de "produto" no modelo de dados. Hoje o sistema é de moedas de ponta a ponta (`Coin`, `Trade`, `Envio`, `PlanoCustodia`…). Esse é o trabalho estrutural do M1.
- **Riscos que não são de código** (§9): enquadramento CVM/regulatório da oferta de partes de obra, vocabulário proibido pelo jurídico (token, ativo, investimento), custódia/seguro de obra, tributação. O Rogério já escreve isso no PDF (§7 dele): **a arte não abre ao público antes de parecer jurídico.** A construção técnica pode ir até o piloto fechado.

---

## 2. Estrutura de marcas — antes e depois

| | Hoje (desde 20/09/2026) | Depois |
|---|---|---|
| Marca do site e da plataforma | **Real Olímpico** (masculino: "o Real Olímpico") | **Áurea Custódia** (feminino: "a Áurea", "da Áurea Custódia") |
| Moedas olímpicas | é o site inteiro | **produto** da Áurea, com marca própria preservada (Real Olímpico) |
| Obras de arte | não existe | **produto** da Áurea, **nome a definir** (§12, D-01) |
| Razão social | AUREA CUSTODIA LTDA, CNPJ 68.071.452/0001-06 | igual — e agora coincide com a marca; some a distinção "marca de produto × empresa que assina" do Brandbook §1.4 |
| Logo | `logo-real-olimpico-marca/emblema.webp` (intocáveis, registro em andamento) | **logo Áurea** (`public/brand/logo-aurea.webp`, 420×420: monograma "A" dourado em círculo, "ÁUREA CUSTÓDIA", fundo azul-noite). Logo do Real Olímpico segue existindo como marca do produto |
| Domínio | `realolimpico.com.br` | domínio da Áurea (⚠ confirmar qual — o e-mail corporativo já é `@aureacustodia.com.br`) |

**Atenção:** o `CLAUDE.md` hoje diz que `logo-aurea.webp` é "marca antiga, mantida só como histórico" e que "todo texto de interface diz Real Olímpico". Essas duas frases **passam a ser falsas** quando o M1 entrar em produção e precisam ser reescritas (§10).

**Identidade visual:** a paleta do Brandbook (azul-noite + ouro + pergaminho; Newsreader + Inter; "cofre e vitrine") foi amostrada da logo do Real Olímpico, mas a logo da Áurea é da mesma família: fundo azul-noite `#001937` e ouro `#bb954a` (medidos em 11/12/2026 no `logo-aurea.webp`; o ouro do sistema `--ro-ouro-500` é `#c9a24b`). A hipótese de trabalho é: **o sistema de tokens `--ro-*` serve à Áurea quase sem mudança**; muda o nome do prefixo (⚠ decidir se renomeia `--ro-*` → `--ac-*` ou mantém por custo, §12 D-08) e o Brandbook ganha uma versão Áurea (§8).

---

## 3. Os três módulos

### M1 — Redesenho da plataforma como Áurea Custódia
**Entregas**
1. **Nova narrativa** da landing e do app: "custódia física + negociação" para vários tipos de bem, em vez de "custódia de moedas olímpicas".
2. **Navegação por produto:** seletor/menu de produtos (Moedas · Arte) na landing pública, no app logado e no admin; conta e saldo únicos.
3. **Admin multiproduto:** áreas por produto, permissões por produto (catálogo em `src/domain/admin/permissoes.ts` ganha o eixo produto), resultados/DRE separados por produto e consolidados.
4. **Migração de domínio:** DNS, Vercel, Supabase Auth (URLs de redirecionamento), Google OAuth, Mercado Pago (webhooks e `back_urls`), Resend/e-mails, Meta Pixel/CAPI, PWA (`manifest`, escopo do service worker), links dentro de e-mails e de documentos legais, `robots`/sitemap, redirecionamento 301 do domínio antigo. Checklist no §6.
5. **Troca de marca em ~133 arquivos / ~416 ocorrências** de "Real Olímpico" em `src/` (medido em 11/12/2026): termos de uso (117 só em `termos-de-uso-v1.ts`), e-mails, notificações, PDF do recibo, manifest, tutorial, academy. Estratégia: **centralizar o nome** em constantes da marca (hoje está espalhado em string) para a troca ser uma só.
6. **Documentos legais com versão nova** (Termos, Privacidade, Tabela de Taxas, Cláusula de Arbitragem) e **novo aceite** dos usuários — o sistema já versiona e coleta aceite (`aceite.ts`, `documentos-legais/`).

**Pronto quando:** a Áurea abre no domínio novo, um usuário antigo entra com a mesma conta e vê o saldo e as moedas, nenhum texto de interface diz que a plataforma "é" o Real Olímpico, o domínio antigo redireciona sem quebrar link de e-mail já enviado.

### M2 — Real Olímpico como seção da Áurea
**Entregas**
1. Rotas do produto sob um prefixo (proposta: `/moedas/*`; ⚠ nome a decidir, §12 D-02), com o Real Olímpico como **marca do produto** (logo, vitrine das duas moedas, cartão de moeda, taxas).
2. **Zero atrito:** o cliente que hoje usa `/mercado`, `/vender`, `/compras`, `/envios`, `/recibos`, `/retirada` continua com tudo funcionando; URLs antigas redirecionam.
3. Landing do produto dentro do site da Áurea (a landing atual vira a página do produto; a landing da Áurea passa a ser institucional e apresenta os dois).
4. Regras de negócio das moedas **não mudam** (§4.3). É reorganização de casca, não de regra.

**Pronto quando:** cliente existente não percebe perda; testes de domínio das moedas (`npm test`) passam sem alteração de expectativa.

### M3 — Produto Arte (tokenização fracionada em 100 partes)
**Entregas:** nome e branding do produto; modelo de dados e regras; telas do cliente (vitrine de obras, página da obra, compra de partes, minhas obras, revenda); telas do admin (recebimento, análise, dossiê, publicação, ocorrências); **recibo da parte** (tela + PDF); **livro-razão** do produto; cobrança de custódia rateada; NFS-e; e-mails/notificações. Detalhe nos §5–§8.

**Pronto quando (piloto técnico):** uma obra de teste é cadastrada, analisada, publicada com N partes, comprada em partes por duas contas, revendida, e o quadro de coproprietários, o ledger e os recibos batem — tudo em ambiente de teste, sem cliente real.

---

## 4. Estado atual do projeto (foto de 11/12/2026)

### 4.1 Stack e infraestrutura
Next.js 15 (App Router) + React 19 + TypeScript strict · Supabase (Postgres + Auth; 60 migrations, 001–060) · Vercel (região gru1; crons diários `/api/cron/faturamento` 08:00 UTC e `/api/cron/shipping` 09:00 UTC) · Mercado Pago (Pix/cartão, saque por Payouts) · Correios CWS (frete) · Resend (e-mail) · Evolution (WhatsApp, atendimento) · Meta Pixel/CAPI · NFS-e Sefin Nacional · PWA instalável. Site: `https://realolimpico.com.br`.

### 4.2 Arquitetura (regra inviolável do CLAUDE.md)
`src/domain` (regra pura, sem I/O) → `src/server` (só servidor; `mutateState()` + Server Actions) → `src/app` (rotas) → `src/components` (UI cliente) → `src/lib` (integrações) → `src/styles`. **Nada de `@/server/*` em Client Component.** Toda mutação passa por `mutateState()`. Com Postgres, toda mutação grava também o ledger (hash SHA-256 encadeado) e a trilha de auditoria na mesma transação (`src/server/db/derivar.ts`).

### 4.3 O que é regra de moeda e NÃO muda nesta reorganização
Comissão 0,5% + R$ 1,00/moeda (ambos os lados) · custódia R$ 2,00/moeda/mês, ciclo por moeda desde a aceitação, trava só depois do vencimento, "paga até" por moeda (`custodia-da-moeda.ts`) · primeiro mês de custódia entra na compra · saque aprovado só pela equipe · casamento preço-tempo por tipo · dinheiro em centavos inteiros · frete Correios por contrato +R$ 4,00 · NFS-e na mesma transação. **Superfície protegida:** `constants.ts`, `fees.ts`, `market.ts`, `types.ts`, contrato de `store/types.ts` e Server Actions — mexer exige decisão dos sócios. A reorganização **vai tocar `types.ts`** (campo de produto): isso é decisão do Gabriel, registrar no §14.

### 4.4 Mapa de rotas atual
Públicas: `/` (landing), `/entrar`, `/cadastrar`, `/termos`, `/privacidade`, `/taxas`, `/suporte`, `/academy`, `/painel` (entrada da equipe). Logado `(app)`: `/inicio`, `/mercado`, `/vender`, `/compras`, `/envios`, `/recibos`, `/retirada`, `/relatorios`, `/conta`, `/atendimento`. Admin `(admin)/admin`: bancada, casos, configuracao, cs, equipe, logistica, moedas, resultados, saques, usuarios, notificacoes. API: `/api/{admin,atendimento,cron,envios,estacao,eventos,rastreios,relatorios,retiradas,state,webhooks}`.

### 4.5 Marca no código hoje
`src/brand/` (tokens `--ro-*`, fontes Newsreader + Inter, `ativos.ts`, `Logo.tsx` com `LogoMarca`/`LogoEmblema`) · `public/brand/` (5 arquivos; só `logo-aurea.webp` é da Áurea) · `public/visuais/` (renders das moedas) · `docs/marca/BRANDBOOK_REAL_OLIMPICO.md` (518 linhas, v1.0 de 25/10/2026). Não existe brandbook da Áurea separado: **o Brandbook atual é a base** para o da Áurea (§8).

### 4.6 Pontos do código que tratam "moeda" como o único bem
Modelo (`src/domain/types.ts`: `Coin`, `Trade`, `Envio`, `PlanoCustodia`, `Fatura`…), caixas do cofre (`admin/caixas.ts`), catálogo (`COIN_TYPES`, `isNegociavel`), recibo (`Certificate.tsx`, `recibo-pdf.ts`), custódia (família `custodia-*.ts`), mercado (`market.ts`), cotação (`coingecko`), logística, bancada de análise (estação Electron). **Esses não são generalizados:** o produto Arte terá módulos próprios ao lado, compartilhando só a infraestrutura do §6.2.

---

## 5. O documento do Rogério (resumo fiel) e onde divergimos

Fonte integral em `fontes/`. Resumo:

- Plataforma única, **cadastro e infraestrutura comuns**, regras/ativos/contratos/taxas/indicadores **específicos por produto**.
- **Arte:** receber obra de artista ou proprietário/colecionador (legitimidade comprovada), custódia física, **venda inicial** de participações de propriedade direta (1%–100%, passo de 1 p.p.) e **mercado secundário** entre titulares.
- Ofertante define **valor pedido** e **percentual à venda**; o resto fica com ele; a obra não precisa ser vendida inteira; soma de titularidades **nunca passa de 100%**.
- Entrada: identificar depositante, titularidade, procedência, autenticidade, fotos/dimensões/técnica/estado, **contrato de depósito/custódia e copropriedade**, protocolo de recebimento. Cada obra: ID único e **dossiê digital** (imagens, laudos, histórico de custódia, localização, seguro, movimentações).
- Compra: escolhe o percentual (mín. 1%), pagamento, **comprovante eletrônico** com obra, percentual, valor, data, titular e referência ao contrato.
- Revenda: titular anuncia toda ou parte, **preço livre**; **comissão de 3%** sobre o valor realizado; histórico distingue preço inicial × anunciado × negociado.
- Custódia: **cobrança mensal fixa por obra, rateada** entre coproprietários (valor e critério de rateio **pendentes**). Comissão da venda inicial **pendente**.
- Retirada física só em duas hipóteses: **exposição temporária** (titularidade não muda) e **consolidação de 100%** por um só titular (retira ou mantém em custódia pagando a guarda).
- Dados sugeridos: `obras_arte, depositos_arte, documentos_obra, laudos_arte, custodia_arte, participacoes_arte, titularidade_arte, ofertas_arte, transacoes_arte, cobrancas_custodia, exposicoes_arte, movimentacoes_obra, consolidacoes_arte, ocorrencias_arte`.
- Jurídico: copropriedade a formalizar; **possível enquadramento CVM** ("chamar de copropriedade ou recibo não afasta a análise"); direitos autorais/imagem; PLD/KYC; tributação; seguro; consumo. **Parecer de advogado de mercado de capitais e civil antes de abrir ao público.**
- Implantação em 7 etapas, terminando em piloto fechado e lançamento controlado. Sem prometer valorização ou liquidez.

### 5.1 Onde o Gabriel decidiu diferente do PDF (11/12/2026)
| Tema | PDF | Decisão atual |
|---|---|---|
| Marca | arte é produto do Real Olímpico | **Arte é produto da Áurea, separado do Real Olímpico** |
| Mecânica de fração | percentual livre de 1% a 100% | **Obra = 100 partes iguais (1% cada), "tokenização fracionada em 100 partes".** ⚠ Interpretação de trabalho: é compatível com o PDF (passo de 1 p.p.) — o ofertante escolhe **quantas das 100 partes** coloca à venda (1 a 100) e a **parte** é a menor unidade negociável. Confirmar com o Gabriel/Rogério (D-03) |
| Termo | "participação", "registro digital" | usa-se "tokenização". ⚠ Conflita com o vocabulário vigente — ver §9.2 |

---

## 6. Arquitetura-alvo

### 6.1 Princípio
**Uma conta, uma carteira, vários produtos.** Infraestrutura comum (§6.2) + módulos de produto isolados (Moedas, Arte) que não importam um do outro. O "produto" é uma dimensão da navegação, do ledger, da cobrança, do admin e dos relatórios.

### 6.2 O que é comum e o que é de cada produto
| Comum (já existe) | Moedas (já existe) | Arte (novo) |
|---|---|---|
| Cadastro, login (Supabase Auth), sessão, aceite de termos | `Coin`, catálogo, caixas, análise de moeda | `Obra`, depósito, dossiê, laudos |
| Saldo em reais, depósito/saque, Mercado Pago | Mercado preço-tempo por tipo | Oferta de partes, compra inicial, revenda |
| Ledger append-only com hash, auditoria, DRE | Custódia por moeda e ciclo | Custódia por obra, rateio |
| NFS-e, e-mails, notificações, atendimento | Frete Correios, retirada | Exposição temporária, consolidação |
| Admin com papéis/permissões, relatórios | Recibo da moeda | Recibo da parte, quadro de coproprietários |

### 6.3 Dados
- Coluna/dimensão `produto` (`moedas` \| `arte`) nas tabelas de **ledger, faturas, NFS-e, notificações, casos de atendimento** e nas permissões de admin. Migration **061 em diante** (a 060 é a última). Regra da casa: migration nova se aplica com o commit que a cria.
- Tabelas da arte em **schema/prefixo próprio** (`arte_*` ou schema `arte`), seguindo a lista do PDF (§5) — ver modelo no §7.
- **`STORE_KEY` não muda:** com Postgres o estado vive em tabelas.
- O estado do cliente (`AppState`) hoje carrega só moedas; a arte **não entra no `AppState`** inicial: leitura por Server Components/consultas próprias, para não inflar o estado nem tocar a superfície protegida mais que o necessário (⚠ decisão técnica, D-09).

### 6.4 Rotas-alvo (proposta)
```
/                         Áurea institucional (apresenta os produtos)
/moedas                   landing do produto Real Olímpico (a landing atual)
/arte                     landing do produto Arte
/entrar /cadastrar /termos /privacidade /taxas /suporte /academy     compartilhadas
(app)/inicio              resumo da conta: saldo + cartões "Moedas" e "Arte"
(app)/moedas/{mercado,vender,compras,envios,recibos,retirada}        ← hoje na raiz de (app)
(app)/arte/{obras,obra/[id],minhas-obras,compras,revenda,recibos,custodia}
(admin)/admin/moedas/*    e   (admin)/admin/arte/*   + áreas comuns (usuarios, equipe, saques, cs, resultados, configuracao)
```
Redirects 301 das URLs antigas (`/mercado` → `/moedas/mercado` …) e do domínio antigo. ⚠ Nomes de rota em D-02.

### 6.5 Checklist da troca de domínio (M1)
- [ ] Domínio novo comprado/apontado (DNS) e adicionado ao projeto Vercel; certificado TLS ativo
- [ ] `AUREA_SITE_URL` / `NEXT_PUBLIC_SITE_URL` (Vercel e `.env.local`) e SITE_PADRAO no código
- [ ] Supabase Auth: Site URL e Redirect URLs (login, recuperação de senha, confirmação)
- [ ] Google OAuth: origens e URIs de redirecionamento autorizados
- [ ] Mercado Pago: `notification_url` (webhook), `back_urls`, credenciais; descritor da fatura de cartão **continua razão social**
- [ ] Resend: domínio de envio, SPF/DKIM/DMARC; remetente; links nos modelos (`src/server/emails/modelos.ts`)
- [ ] Meta Pixel/CAPI: domínio verificado, eventos
- [ ] PWA: `manifest.ts` (nome, `start_url`, `id`), `sw.js`, ícones (`public/pwa/`; script `gerar-icones-pwa.mjs`) — **mudar o `id` do manifest faz o navegador tratar como outro app instalado**, avisar usuários
- [ ] Correios/NFS-e/estação Electron: URLs de API configuradas
- [ ] Documentos legais: nova versão + novo aceite
- [ ] 301 do domínio antigo por pelo menos 12 meses; **manter o domínio antigo vivo** (links de e-mail e QR de etiquetas já emitidas apontam para ele)
- [ ] Atendimento: canais (WhatsApp, e-mail) e assinatura institucional
- [ ] Rodar `/publicar` (skill do repo) e conferir o deploy

---

## 7. Produto Arte — modelo (rascunho para refinar)

### 7.1 Conceitos
- **Obra:** bem físico único, ID próprio, dossiê, localização controlada. Sempre dividida em **100 partes** numeradas (1–100) — ⚠ numeradas ou fungíveis? (D-04). Se numeradas, cada parte tem identidade; se fungíveis, só a contagem por titular importa. Recomendação de trabalho: **fungíveis, com contagem por titular** (mais simples, bate com "1% = 1% do mesmo bem") e numeração só no recibo, se o jurídico quiser.
- **Parte:** 1% da obra. Menor unidade de venda e revenda. Soma das partes de todos os titulares **= 100, nunca mais**.
- **Ofertante:** artista ou proprietário que deposita. Define **valor pedido** (preço da obra inteira ⇒ preço da parte = valor/100) e **quantas partes oferta** (1–100). As não ofertadas ficam com ele.
- **Titular/coproprietário:** quem tem ≥1 parte. **Quadro de titularidade** sempre atual.
- **Venda inicial:** o ofertante vende ao primeiro comprador. **Revenda:** titular a titular, preço livre.
- **Consolidação:** um titular chega a 100 partes. **Exposição:** retirada temporária autorizada.

### 7.2 Tabelas (nomes do PDF; campos a detalhar na execução)
`obras_arte` · `depositos_arte` (depositante, legitimidade, status da análise) · `documentos_obra` · `laudos_arte` · `custodia_arte` (local, seguro, caixa/sala) · `participacoes_arte` (as 100 partes ou o saldo por titular) · `titularidade_arte` (histórico) · `ofertas_arte` · `transacoes_arte` (inicial/revenda; preço inicial × anunciado × efetivo) · `cobrancas_custodia` (rateio) · `exposicoes_arte` · `movimentacoes_obra` · `consolidacoes_arte` · `ocorrencias_arte`.

### 7.3 Regras de integridade (do PDF, a transformar em teste)
Soma ≤ 100 por obra · **reserva** da parte durante a compra (o projeto já tem o padrão: `reserva-de-compra.ts`) · transação atômica (`SELECT … FOR UPDATE`, como já fazem as moedas) · **venda duplicada impossível** · toda movimentação no ledger e na auditoria · reconciliação financeira · permissões do admin por ação. Domínio puro em `src/domain/arte/` com testes antes das telas.

### 7.4 Dinheiro
Centavos inteiros (`Cents`). Divisão de preço por 100 e rateio de custódia **geram resto**: definir a regra do centavo que sobra (ex.: vai para o titular com mais partes / para a Áurea). ⚠ D-05.

### 7.5 Fluxos (do PDF)
Entrada: cadastro do ofertante → documentos e imagens → análise (titularidade, procedência, autenticidade) → avaliação e conservação → contrato → recebimento físico → confirmação de custódia → publicação.
Venda inicial: escolhe obra → nº de partes → cálculo → custos e termos → pagamento → atualiza coproprietários → recibo.
Revenda: titular anuncia partes e preço → valida disponibilidade → comprador aceita e paga → **comissão 3%** → liquidação → transferência de titularidade → histórico.
Exposição: pedido → aprovação → transporte e seguro → saída → acompanhamento → retorno e inspeção.
Consolidação: reúne 100 → confirma titularidade integral → escolhe manter em custódia ou retirar.

### 7.6 Recibos e livro-razão da arte
- **Recibo da parte:** código + hash SHA-256 (mesmo padrão do recibo da moeda, sem QR, **fora do enquadramento VASP** como hoje), com obra, nº de partes, valor, data, titular, referência ao contrato de copropriedade. Eficácia jurídica depende do contrato (PDF §3.4). Reaproveita `hash.ts`; gera PDF por `recibo-pdf.ts` ampliado ou módulo irmão.
- **Livro-razão do produto:** lançamentos `arte_*` no mesmo ledger append-only (`ledger.ts`), com dimensão `produto = arte`. A DRE (`dre.ts`) lê receita desses lançamentos — **sem alíquota no código**; percentuais vêm de `parametros_contabeis`. Receitas da arte: comissão 3% da revenda; custódia mensal por obra; taxa da venda inicial (**pendente**); serviços (avaliação, seguro, transporte, exposição — **pendentes**).
- **Quadro de coproprietários** é o "registro de titularidade" e precisa de histórico imutável (padrão append-only do ledger).

### 7.7 Fiscal
NFS-e para comissão e custódia da arte **exige código de serviço e regra do contador** (hoje só existem os de moeda, em `src/domain/nfse/codigos.ts`). **Nenhuma lógica de imposto ou de cobrança é codificada sem o Gabriel e o contador** (CLAUDE.md). Registrar como pergunta nova em `docs/fiscal-contabil/LACUNAS_E_PERGUNTAS.md` quando começar o M3.

### 7.8 Telas
**Cliente:** vitrine de obras (filtros, status), página da obra (dossiê, quadro de partes: ofertadas/vendidas/disponíveis, preço da parte, custos, documentos), compra de partes (seletor 1..N com custo e comissão visíveis antes de confirmar), minhas obras (partes por obra, valor, custódia a pagar), anunciar revenda, recibos, solicitar exposição/retirada. **Admin:** fila de depósitos, análise e dossiê, publicação, ocorrências, exposições, consolidações, cobranças de custódia, indicadores (lista do PDF §9). Estilo: registro **cofre** no painel, **vitrine** na obra (Brandbook §1.2); a obra é a protagonista, como a moeda é hoje.

---

## 8. Branding Áurea e Arte

1. **Brandbook Áurea v1.0** (`docs/marca/BRANDBOOK_AUREA_CUSTODIA.md`), derivado do atual: mantém sistema de tokens, tipografia, grade, componentes, movimento e acessibilidade (contrastes medidos); troca essência, arquitetura de marcas (Áurea = marca-mãe; Real Olímpico e Arte = produtos), logo, tom de voz e vocabulário. Registrar no atual (§15) que ele passa a ser **o brandbook do produto Real Olímpico**, não da plataforma.
2. **Logo:** usar só os arquivos de `/brand/` (regra do CLAUDE.md: nunca gerar nem redesenhar). Hoje só há a logo Áurea em 420×420 `.webp`: ⚠ faltam **recorte horizontal, emblema isolado e fundo claro** (D-06). Pedir à agência/designer ou autorizar recorte, como se fez com a prancha do Real Olímpico.
3. **Nome e identidade do produto Arte** (D-01): nome, assinatura visual própria dentro da Áurea, registro de marca (o Real Olímpico tem registro em andamento).
4. **Fotografia de obra:** regra equivalente à da moeda (§8.1 do Brandbook): a obra mostrada é a obra real, nunca gerada; ativos gerados só para cenário.
5. **Voz:** continua "curador" — calmo, exato, sem promessa. Para arte: "obra", "parte", "titular", "coproprietário"; nunca "investimento", "retorno", "ativo".

---

## 9. Conflitos com regras vigentes e riscos

### 9.1 Regulatório (não é código)
CVM: oferta pública de partes de obra com negociação organizada e expectativa de valorização **pode** ser enquadrada como valor mobiliário/contrato de investimento coletivo, **independentemente do nome**. O PDF do Rogério (§7) já exige parecer. Também: Res. BCB 519–521/2026 e IN RFB 1888/2019 se o "token" for tratado como ativo virtual; PLD/KYC; direitos autorais; seguro. **Recomendação:** contratar o parecer **já**, em paralelo ao M1/M2 — é o item de maior prazo e é o que decide se o M3 abre ao público.

### 9.2 Vocabulário e arquitetura "tokenização" ⚠
- O jurídico (reunião de 09/09/2026, memória `terminologia-juridica-aurea`) **proibiu** token, NFT, cripto, ativo (digital), investimento, investidor, rentabilidade, retorno **em qualquer texto do produto**; o CLAUDE.md diz "**Não sugerir tokenização, NFT on-chain ou DApp**".
- O Gabriel usa "tokenização fracionada em 100 partes". **Preciso que ele diga qual das duas coisas quer** (D-07): **(a) tokenização = registro digital centralizado** das partes no nosso ledger (o que o PDF descreve: "registro digital", "comprovante eletrônico"), ou **(b) tokens em blockchain**.
- **Recomendação de trabalho: (a).** É a única que cabe na arquitetura atual (ledger hash-encadeado, comprovante) e nas regras do CLAUDE.md. Se a resposta for (b), é **mudança de produto, de jurídico e de custo** (carteira, custódia de chaves, VASP) e o CLAUDE.md precisa ser revogado nesse ponto com data.
- Mesmo em (a): **nos textos públicos usar "parte" / "participação" / "fração" e "recibo"**, e deixar "tokenização" como termo interno **até o jurídico liberar**. Ajustar o §11 do Brandbook e a memória.

### 9.3 Outros riscos
| Risco | Mitigação |
|---|---|
| Quebrar o app de moedas na reorganização (tem dinheiro real) | M2 é casca, não regra; suíte de domínio sem alteração; deploy por etapas; redirects testados |
| Troca de domínio derrubar login, pagamento ou e-mail | checklist §6.5 + ensaio em preview; Supabase/MP/Google configurados **antes** do corte |
| `types.ts` e Server Actions são superfície protegida | decisão registrada do Gabriel antes de tocar; arte em módulos próprios |
| Marca Real Olímpico em registro | manter a marca viva como produto; não alterar a logo |
| NFS-e/tributação da arte indefinida | só codificar depois do contador; começar o produto sem emissão automática |
| Obra física: seguro, avaliação, sinistro | fora do software — definir procedimento antes do piloto |
| Prazo (31/01/2027) | M3 entregue como **piloto técnico fechado**, não como lançamento público |

---

## 10. Arquivos de contexto que precisam mudar (quando o módulo entrar em produção)
| Arquivo | Mudança |
|---|---|
| `CLAUDE.md` | seção "O que é este projeto"; marca (Áurea; Real Olímpico produto); logos; vocabulário/tokenização; domínio; lista de rotas; este diretório em "Documentos de referência". **Só depois de confirmado em produção** — hoje o CLAUDE.md descreve o sistema que está no ar |
| `docs/INDICE_VEGA.md` | mapa novo (rotas por produto) |
| `docs/marca/BRANDBOOK_REAL_OLIMPICO.md` | nota de que é do produto; novo `BRANDBOOK_AUREA_CUSTODIA.md` |
| `docs/marca/README.md` | índice |
| Memórias `marca-real-olimpico-no-site`, `dominio-vercel-ate-o-fim`, `terminologia-juridica-aurea` | atualizar/revogar com data (ficam **erradas** depois do M1) |
| `README.md`, `src/app/README.md`, `src/domain/README.md`, `src/brand/README.md` | rotas e domínio |
| Termos, Privacidade, Taxas, Arbitragem (`documentos-legais/`) | versão nova e aceite |
| `RISCOS_ASSUMIDOS.md` | todo atalho de teste da arte entra aqui **e** no `ATALHOS.md` da pasta, no mesmo commit |

---

## 11. Plano e cronograma (hoje 11/12/2026 → entrega 31/01/2027 ≈ 7 semanas)

Respeitando o processo da casa: branches por tema, plano antes de editar, `npm run build` + `typecheck` + `npm test` no fim do bloco, commit só depois do merge, nenhum worktree/sessão paralela aberta por mim (você cola o prompt no outro agente).

| Fase | Quando (alvo) | O que | Saída |
|---|---|---|---|
| **F0 — Fundação** | 11–18/12 | decidir D-01…D-09 (§12); brandbook Áurea v1.0 (tokens, logo, narrativa); inventário final de strings de marca; domínio escolhido | decisões no §14; brandbook; lista de arquivos |
| **F1 — Marca-mãe e domínio (M1)** | 18/12–08/01 | constantes de marca centralizadas; landing/app/admin com narrativa Áurea; seletor de produto; documentos legais v2; **ensaio de domínio em preview**; corte do domínio com 301 | site Áurea no ar, moedas intactas |
| **F2 — Real Olímpico como seção (M2)** | 05–15/01 (sobreposta) | rotas `/moedas/*` + redirects; landing do produto; admin `moedas/`; `/inicio` multiproduto | cliente antigo sem fricção |
| **F3 — Domínio da arte (M3a)** | 18/12–15/01 (paralelo, só domínio puro e banco) | `src/domain/arte/` + testes; migrations 061+; ledger `produto`; hash/recibo da parte | regras provadas por teste |
| **F4 — Telas e admin da arte (M3b)** | 12–27/01 | vitrine, página da obra, compra, revenda, minhas obras, recibo (tela+PDF); admin de recebimento/análise/publicação; e-mails e notificações | piloto técnico em teste |
| **F5 — Fechamento** | 27–31/01 | testes ponta a ponta, auditoria, relatório, CLAUDE.md/índices atualizados, memória salva | entrega + relatório |
| **Fora do prazo / dependente de terceiros** | — | parecer CVM/jurídico, contratos de copropriedade e custódia, seguro, contador (NFS-e da arte), definição das taxas da arte | **condição para abrir a arte ao público** |

⚠ Janela apertada: o prazo só fecha se as decisões do §12 saírem na primeira semana e se o domínio novo já estiver disponível para apontar.

---

## 12. Decisões abertas (preciso do Gabriel / Rogério)
| # | Pergunta | Recomendação de trabalho |
|---|---|---|
| D-01 | Nome do produto de arte (e registro) | a definir; não usar "Real Olímpico" |
| D-02 | Prefixo de rota do produto de moedas (`/moedas`? `/real-olimpico`?) e da arte (`/arte`?) | `/real-olimpico` mantém a marca na URL; `/arte` curto |
| D-03 | "100 partes" = o ofertante escolhe 1–100 partes à venda (interpretação do §5.1)? | sim |
| D-04 | Partes numeradas ou fungíveis? | fungíveis, contagem por titular |
| D-05 | Regra do centavo que sobra (preço÷100 e rateio) | a definir com o contador |
| D-06 | Arquivos de logo Áurea (horizontal, emblema, fundo claro) | pedir à agência |
| D-07 | Tokenização = registro centralizado ou blockchain? | centralizado (§9.2) |
| D-08 | Renomear prefixo `--ro-*` → `--ac-*` ou manter? | manter durante o prazo; renomear depois |
| D-09 | Arte fora do `AppState` (consultas próprias)? | sim |
| D-10 | Domínio novo oficial (`aureacustodia.com.br`?) e destino do antigo | `aureacustodia.com.br`; antigo em 301 |
| D-11 | Valor mensal da custódia por obra, critério de rateio, taxa da venda inicial, taxas de serviços | do Rogério; PDF §11.1 |
| D-12 | Política de inadimplência da custódia da arte; governança da copropriedade | do jurídico/Rogério |
| D-13 | Quem contrata o parecer CVM e quando | **agora** |
| D-14 | Moedas e arte compartilham o **mesmo saldo** em reais? | sim (conta única) |

---

## 13. Como começar uma sessão sobre este tema
1. `CLAUDE.md` → este documento (§1, §3, §11).
2. Pedido direto se atende sem nada além (Regras de eficiência v1.1).
3. Plano antes de editar; uma tarefa por sessão; branch por tema.
4. Ao terminar: atualizar este documento (§14) e o MD de execução em `docs/diario/execucoes/`, salvar memória em `docs/memorias/`.

## 14. Registro de decisões e mudanças
| Data | Decisão / mudança | Quem |
|---|---|---|
| 11/12/2026 | Áurea Custódia volta a ser a marca de todo o site e da empresa; Real Olímpico vira produto | Gabriel |
| 11/12/2026 | Arte é produto da Áurea, **separado** do Real Olímpico (descartada a proposta do PDF de ser produto do Real Olímpico) | Gabriel e Rogério |
| 11/12/2026 | Arte: obra fracionada em **100 partes** (tokenização fracionada) | Gabriel |
| 11/12/2026 | Pasta criada; proposta comercial de R$ 3.000,00 (50% início / 50% fim), prazo 31/01/2027 | Gabriel |
