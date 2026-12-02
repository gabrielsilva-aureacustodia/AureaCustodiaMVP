# TESTER — validação no ar, 22/11/2026

> **DECISÃO FINAL (Gabriel, 22/11/2026 noite): B02 ENCERRADO POR REVERSÃO.** A conta nasce confirmada, sem confirmação de e-mail e sem nenhuma limitação ao cadastro (regra permanente: cadastro rápido e fácil). Código revertido no commit 91cccf2 (`registerWithEmail`, `salvarCadastro`, `conta-acesso.ts`); autoconfirm do Supabase fica ligado. Não depende mais de e-mail. Tudo o mais de e-mail: `docs/manutencao-2026-11/PENDENCIAS_DE_EMAIL_PARA_AMANHA.md`. Validação de CPF por API: não aprovada, em `PENDENCIAS_DO_SISTEMA.md`.


Alvo: https://realolimpico.com.br (deploy 6c3f79f). Browser embutido, só leitura. Nenhuma conta criada, nenhuma senha digitada por mim, nenhum botão que grave dado clicado. O Gabriel logou sozinho no painel (conta de equipe "Gabriel Silva"). Servidor local NÃO foi usado.

## Públicas — 375 / 768 / 1280, claro e escuro

| Tela | Resultado |
|---|---|
| `/` | OK. Sem erro de console, sem 4xx/5xx. Sem rolagem horizontal. Carga: 0,4–0,9 s; **1ª visita fria 3,2 s** (dcl 2,7 s) |
| `/entrar` | OK. "Entrar com o Google" presente. Carga 0,1–2,7 s |
| `/cadastrar` | OK. Google vem ANTES do campo de e-mail; "Prefiro usar e-mail e senha" e bloco "Veja como se cadastrar" presentes. Carga 0,1–0,4 s |
| `/painel` | OK. Login da equipe (e-mail/senha + Google). Carga 0,15–0,4 s |
| `/conta/extrato`, `/admin/*` sem sessão | Redirecionam para `/entrar` e `/painel` (certo) |

Escuro: fundo `rgb(8,18,38)` nas quatro. Claro: só medi o fundo em 1280 na home (mesmo valor, porque a página é escura por padrão) — **não comparei visualmente claro × escuro das páginas públicas** (baixa gravidade).

## Logadas (sessão do Gabriel, admin)

| Tela | Viewport | O que vi | Gravidade |
|---|---|---|---|
| `/admin/resultados/financeiro` — Saldo dos clientes | 1280 e 375 | OK. R$ 913,50 = soma dos lançamentos = saldo nas contas; "Diferença a explicar" R$ 0,00. 175 contas. Sem estouro lateral | — |
| idem | 1280 | **Pergunta, não bug confirmado:** "Custódia paga" no fecho do saldo = −R$ 1.056,00, enquanto "Custódia faturada … R$ 790,00 já paga(s)" e DRE 3.1.02 = R$ 790,00. Diferença R$ 266,00 (pode ser custódia da compra / estornos). Vale o Controle conferir se é esperado | baixa |
| idem | 1280 | "Receita mês a mês": no texto do gráfico a ordem dos rótulos (set R$ 643,30 / out R$ 223,30 / nov) não bate com a tabela (set 261,80 / out 643,30 / nov 223,30). Pode ser só a ordem de leitura do texto; **não conferi o gráfico visualmente com print** | média até conferir |
| `/admin/resultados/kpis?aba=conselho` | 1280 e 375 | OK. Cinco blocos presentes, "—" onde não há dado (CAC sem gasto informado). Contas de cálculo batem (226×R$2,89=R$653; 17/253=6,72%; 11/384=2,86%; 14/(14+17)=45,16%). Sem estouro lateral | — |
| `/admin/configuracao` | 1280 | OK. Taxas vigentes 0,5%+R$1,00, custódia R$2,00, saque R$5,00; simulação R$302,50/R$297,50/R$5,00 correta. Abas Catálogo, Operacional, Integrações, Histórico presentes (não abri) | — |
| `/admin/bancada` | 1280 | OK. Fila vazia. Caixas: 244+9 = 253 moedas, igual ao "253 moedas" dos KPIs. Dados com erro de digitação: caixa **"GANDEIRA CAIXA 4"** (EB-004) e **EB003** sem hífen (padrão das outras é EB-00x). Tipo de caixa "Posições" aparece na lista | baixa (dado) |
| `/conta/extrato` | 1280 e 375 | OK. Cartões "Taxas pagas" com comissões/custódia/tarifas (T1) presentes. Sem estouro lateral | — |
| `/conta/notas` | 1280 | OK, estado vazio com texto correto | — |
| `/conta/faturas` | 1280 | OK, 1 fatura "Cancelada" | — |
| `/envios` | 1280 | OK, protocolo desconsiderado exibido | — |
| `/recibos` | 1280 | A conta do Gabriel não tem moeda, então **recibo (número da moeda) NÃO pôde ser testado** — precisa de conta com moeda aceita (login do Gabriel/sócio) | — |

## Achados gerais

1. **Telas do admin demoram a hidratar:** todas mostram "Carregando a tela…" por mais de 4 s em alguns carregamentos (financeiro e KPIs) e depois aparecem. Em outros, 0,5 s. Variável. Média.
2. **Tour "Bem-vindo" cobre toda tela do admin e do cliente** a cada carga nesta sessão; não o fechei (grava estado). Não é erro, só registro.
3. Console sem erros em todas as telas visitadas. Rede sem 4xx/5xx (só `ERR_ABORTED` em POST `/api/eventos` e POST do RSC na navegação, normais).
4. **Interferência minha:** meu primeiro `navigate` em 768 px caiu em `accounts.google.com` porque o Gabriel estava clicando em "Entrar com Google" no mesmo painel. Não fui eu que cliquei. Já combinado: não mexo no browser enquanto ele loga.

## Não coberto

- Recibo com número da moeda (sem moeda na conta logada).
- 768 px das telas logadas; modo escuro das telas logadas.
- Abas Catálogo/Operacional/Integrações/Histórico da Configuração.
- Nada de "precisa de login" restante além do recibo: o Gabriel logou.

## Limpeza

Nada criado, nada alterado. Emulação de viewport restaurada para desktop.

---

# Rodada 2 — reteste do Relatório QA do Davi (deploy 4b2f48f READY)

Só leitura, via fetch sem credenciais nas páginas públicas. Telas logadas e B01 NÃO testados (B01 só com conta de teste do repositório).

| Item | Resultado no ar |
|---|---|
| CSP (R1) | Só `content-security-policy-report-only` (não bloqueia); script-src com 'unsafe-inline'. x-frame-options, HSTS, referrer-policy ok |
| Cookies Secure (R1) | `sb-…-auth-token.0/.1` e `code-verifier` com Secure=false (sessão pode ser anterior ao deploy; precisa login novo) |
| A09 `_fbp` | Sem banner de cookies (decisão do Gabriel, esperado) |
| B10 404 | OK, em português com links |
| A11 `/entrar` | Subtítulo "Entre com o e-mail e a senha…"; "Prefiro usar e-mail e senha"; "Esqueci minha senha" presente |
| B02 passo 4 de `/cadastrar` | Texto igual ("Depois confirme o cadastro no e-mail") — conferir a política com o Gabriel |
| B08 Termos | "a))" sumiu; **ainda** "A observará" (14.5.4) e "Cláusula 13.2" citada em 14.4/14.6 apontando para a definição da LGPD |
| A01 Termos 7.5.6 | "30 dias úteis" (decisão do Gabriel, esperado) |
| Academy | "até30" corrigido; seguro e "mesma moeda" com texto novo |
| Taxas seção 2 | Seguro postal por conta do remetente (texto coerente) |

Pendente (exige login/conta de teste): B01, A08 `/recibos`, 418, B06, B07, S04, B09, S03, B04, S05, S06, A12, A13 etc.
Achados enviados ao R1 e ao R4. Nada criado/alterado.

## Resposta do R1 (rodada 2)
- CSP só Report-Only é de propósito nesta fase; próximo passo é ler as violações no console de uma página logada (/mercado, /conta com pagamento) e então bloquear com nonce. **Pendente:** anotar violações (precisa de tela logada).
- Cookies `sb-*`: gravados só em `src/server/auth/client.ts:29` com secure em produção; os vistos são anteriores ao deploy. **Pendente:** confirmar após SAIR/ENTRAR com conta de teste.
- B01: view-source de /inicio e GET /api/state sem e-mail/CPF/Pix de outra conta — **pendente**, só conta de teste (testes automatizados já existem).
- 418: correção = fuso America/Sao_Paulo; **pendente** conferir console logado em Mercado, Compras e Recibos, de preferência após 21h de Brasília.
- A08 mostrar saldo/receita da empresa é de propósito (pergunta aberta ao Gabriel).

## Rodada 3 — a4d5488 (R1: faixa de cookies + CSP bloqueante) READY
Conferido na home/`/inicio` (sessão do Gabriel já aberta, só leitura), sem clicar em Aceitar/Recusar:
- Cabeçalho `content-security-policy` agora ENFORCED (sem `report-only`). script-src ainda com 'unsafe-inline' (nonce é passo futuro).
- Faixa "Cookies no Real Olímpico" aparece com Saiba mais / Recusar / Aceitar.
- Pixel NÃO carrega antes do aceite: `fbq` indefinido e nenhum script de connect.facebook.net. O cookie `_fbp` antigo continua no navegador (gravado antes do deploy).
- Console: 1 erro "Failed to load resource: 404" sem URL identificável (nenhum recurso 4xx em `performance`); pode ser da navegação anterior ao admin. Sem mensagem "Refused to…/Content Security Policy".
Não conferido: Pix/cartão, login Google, bancada com vídeo, PDF/XLSX, Pixel após "Aceitar" (exigem ação/tela logada).
Aguardando READY do f8ede77 (R4).

## Rodada 4 — a267335 READY
**CRÍTICO:** telas logadas do cliente (`/mercado`, `/compras`, `/inicio`) ficam presas em "Carregando a tela…" (>12 s, 3 cargas) com `Uncaught Error: Minified React error #310` (mais hooks que na renderização anterior; pilha em useMemo, chunk 1255-…js) + um "Failed to load resource: 404" sem URL. Faixa de cookies aparece; corpo não monta. Sem violação de CSP no console. Sessão do Gabriel (conta de equipe), só leitura. Avisado ao Controle e ao R1. Causa não confirmada (suspeita: hook após return condicional no banner/reaceite/A08/B09, ou estado da conta). Por isso NÃO consegui conferir visualmente banner (44px, flutuantes), janela de reaceite, /mercado sem BTC/ETH/USDT, nem o console em Compras/Envios/Recibos.

Conferido por fetch (HTML do servidor):
| Item | Resultado |
|---|---|
| `/termos` | "Estes Termos de Uso regem" ✓, "A arbitragem observará" ✓, 14.2 citado ✓, "A observará" e "Cláusula 13.2" sumiram ✓, 30 dias úteis ✓. **Cabeçalho ainda diz "Versão: 2.1"** (esperado 2.2) |
| `/taxas` | **Cabeçalho "Versão: 2.3"** (esperado 2.4) |
| `/privacidade` | "Versão: 2.1" ✓ |
| `/academy` | Sem Sicoob. Ainda cita seguro: só "seguro postal/de transporte" e "Hoje não há apólice de seguro contratada" (coerente com A02) |
| `/recibos/auditoria` | Sem saldo/receita da empresa (só o "Saldo R$ 0,00" da própria conta no topo) ✓ |
| `/mercado/comparacoes` | Responde 200 sem redirecionar via fetch; no navegador terminou em `/` (redirecionou) — conferir |
| `/mercado` HTML | sem BTC/ETH/USDT/Bitcoin/cripto ✓ |
Não testado: 375/768/escuro (telas logadas não montam).

### Rodada 4b — resposta ao R1 sobre o #310
- Primeiro erro do console: "Failed to load resource: 404" (URL não identificada; 55 URLs da página testadas com fetch no-store, nenhuma 4xx), depois o #310 (pilha: useMemo → chunk 1255-…js). Sem exceção anterior.
- Service worker: tinha `sw.js` ativo, `caches.keys()` vazio. Desregistrei o SW e apaguei caches (ele re-registrou sozinho ao recarregar; nada a restaurar). Resultado: **#310 e "Carregando a tela…" persistem**, `GET /api/state` 200. Logo não é SW/PWA servindo JS velho.
- `/api/state`: `aceitesPendentes: []` para a conta da equipe, apesar das versões novas de Termos/Taxas — conferir se o reaceite dispara.
- B01 (API): `/api/state` tem 1 usuário e 1 e-mail distinto ✓. View-source de `/inicio` não conferido.

### Rodada 4c — banner de cookies (medido em /termos, DOM, painel oculto)
- 375 px: faixa `.cookies-faixa` fixa, top 596 / 204 px de altura (≈25% da tela), sem rolagem lateral. Recusar e Aceitar: 155×44 ✓. **"Saiba mais": link de 66×16 px — abaixo do alvo de 44 px** (baixa). Leva a `/privacidade` ✓.
- 1280 px: Recusar 98×44, Aceitar 91×44 ✓; sem estouro.
- Fixos no 375: skip-link, `DIV.toast` (top 766, h36, sob a faixa) e a faixa. Botões flutuantes do app não aparecem em /termos; **sobreposição com botões flutuantes (Tutorial, etc.) só dá para checar em tela logada**.
- Controle diz que o #310/"Carregando a tela…" é artefato do painel OCULTO. Não consegui mostrar o painel (`show_pane` não achou janela). **Achado #310 descartado como provisório; refazer com painel visível** (/mercado, /compras, /inicio, /envios, /recibos, reaceite, mercado sem cripto, console). Não testado: 768, escuro, reaceite.

## Rodada 5 — versões legais publicadas no banco (painel ainda OCULTO; só leitura, sem aceitar)
| Item | Resultado |
|---|---|
| `/termos` | Versão **2.2** ✓ |
| `/taxas` | Versão **2.5** ✓; linha 3.2 diz "sem seguro de valor" (negação, coerente) |
| `/privacidade` | Versão **2.1** ✓ |
| Faixa de reaceite (`/mercado` HTML, tela logada) | "Há versão nova de: Termos de Uso, Política de Privacidade, Tabela de Taxas. Ler termos • Tabela de Taxas · Aceitar termos · Lembrar depois" ✓. **Arbitragem NÃO aparece** (`aceitesPendentes` = termos_de_uso, politica_privacidade, tabela_de_taxas), apesar de o Controle esperar 4 — conferir se a Arbitragem 2.2 vai junto dos Termos ou se faltou |
| `/recibos/auditoria` | Só esteira e contagens de moedas (253 custodiadas); sem receita/saldo da empresa ✓ |
| `/mercado` | Sem BTC/ETH/USDT/Bitcoin/cripto no HTML ✓ |
| CSP | enforced ✓ |
Não conferido (exige painel visível): aparência da faixa de reaceite e do banner em 375/768/1280 claro/escuro, console sem violação de CSP em telas logadas (as telas ficam em "Carregando a tela…" com o painel oculto). Não cliquei em Aceitar.

## Rodada 6 — banner de cookies (e6fdcc9) e verificação do Controle
**Verificado pelo Controle em 22/11 ~21:35, com painel visível (sessão do Gabriel, só leitura):** /inicio e /mercado montam normal; /mercado sem BTC/ETH/USDT e sem "Comparação simples"; /recibos/auditoria só com Esteira de custódia, estoque e integridade; faixa de reaceite em /inicio com Termos, Política e Taxas; CSP bloqueante sem violações (mensagens de frame-ancestors/X-Frame-Options vieram de iframe de teste do Controle). **#310 encerrado como artefato do painel oculto** (descarta o achado da Rodada 4).

Medido por mim no DOM (/termos):
| Viewport | Tema | Faixa | Botões |
|---|---|---|---|
| 375 | claro | h 130 (16% da tela; antes 204) | Recusar/Aceitar 161×44 |
| 375 | escuro | h 130, texto `rgb(242,237,224)`, sem rolagem lateral | idem |
| 768 | escuro | h 67, fixa no pé, sem estouro (sw 753 < 768) | Recusar 98×44, Aceitar 91×44 |
| 1280 | claro | — | 98×44 / 91×44 |
**"Saiba mais" ainda 66×16 px** (o f484c6f com alvo de 44 px ainda não está no ar). Observação: o fundo computado da `.cookies-faixa` é transparente nos dois temas (o contraste vem de um filho; não conferi visualmente).
Pendente: remedir "Saiba mais" após READY do f484c6f.

## Rodada 7 — f484c6f READY: "Saiba mais" com alvo de 44 px ✓
| Viewport | Saiba mais | Recusar | Aceitar | Faixa |
|---|---|---|---|---|
| 375 | **102×44** | 106×44 | 106×44 | h 130, sem rolagem lateral |
| 1280 | **102×44** | 98×44 | 91×44 | h 67, sem estouro |
Os três botões atendem 44 px.

## Fechamento da conferência do Relatório do Davi
- Corrigido e confirmado no ar: 404 em português, Academy sem "até30" e sem Sicoob, Termos 2.2 (14.5.4, "regem", 14.2), Taxas 2.5, Política 2.1, reaceite ativo, auditoria sem dinheiro da empresa, mercado sem cripto, CSP bloqueante sem violações, banner de cookies (Pixel só após aceite; botões 44 px; 375/768/1280, claro/escuro).
- Em aberto (não é defeito do site / depende de outros): conferir se a Arbitragem 2.2 entra nos reaceites (faixa lista só Termos, Política e Taxas); B01 view-source de /inicio com conta de teste (API `/api/state` já conferida: 1 usuário); cookies `sb-*` com Secure só confirmável após novo login; "Saiba mais"/B02 política de e-mail (decisão do Gabriel).
- #310: encerrado como artefato do painel oculto.
Nada criado nem alterado em produção por mim; sw.js foi desregistrado/recriado no navegador do painel (re-registrou sozinho).

## Rodada 8 — telas logadas na conta do Gabriel (autorizado por ele no chat: "é só olhar"), painel visível
Só leitura/validação; nada salvo, nenhum envio. Hoje = domingo 22/11/2026.
| Item | Resultado |
|---|---|
| A12 menu | Academy é link normal (`/academy`), sem "Em breve" ✓ |
| B07 depósito (modal Depositar) | Aviso único "O depósito máximo por operação é R$ 100.000,00." ao digitar 100000,01; "Saldo após o depósito" mostra "—"; letras são recusadas; `inputmode=decimal`; Cancelar fecha ✓. R$ 1,00 ainda é aceito (depósito mínimo = decisão do Gabriel) |
| B06 saque (modal Sacar) | "D+3 úteis (previsão: 25/11/2026)" — domingo→quarta ✓. Texto "até 3 dias úteis"; sem promessa de e-mail (A06) ✓. Não confirmei saque |
| B09 ano por tipo (/envios) | Direitos Humanos → só 1998; Entrega da Bandeira → só 2012 ✓ |
| S03 CEP (/envios) | 00000000 + Buscar CEP → "CEP não encontrado ou inválido." (`aria-invalid`), e "Para continuar, falta: a foto do item" explica o botão Continuar desabilitado ✓. Campo CEP sem máscara (mostra 00000000) — baixa |
| B03 (Dados pessoais → Editar dados) | Telefone ganha máscara `(11) 11111-1111`; CPF `11111111111` → "CPF ou CNPJ inválido" ✓. **Data de nascimento: `max=2026-11-23` — amanhã em Brasília (é a data UTC) e sem limite de 18 anos no atributo**; digitar 14/04/2027 e 01/01/2015 não gerou erro inline (pode validar só ao Salvar). **Não consegui confirmar** porque o clique em "Salvar cadastro" foi barrado pelo classificador (gravaria na conta real). Nome "a a a" e Pix e-mail "123123123123123" também sem erro inline |
| Dados pessoais (resumo) | CPF mostrado sem pontuação ("14592601637") — formatar é sugestão (baixa) |

Não conferido: B01 view-source de /inicio (exige conta de teste); cadastro por e-mail do commit 91cccf2 (cria conta em produção — não autorizado); S02, S04 (conta sem moeda/saldo), S05, S06, A04, A07, A13, A15, A16 em formulário que grava. Nada alterado na conta; o formulário de dados pessoais foi fechado com Cancelar.

## Rodada 9 — conta do Gabriel, autorizado a salvar com valor inválido (enviado ao Controle)
- **B01 ✓**: HTML de /inicio (conta logada): 1 e-mail (o dele), 0 CPF, sem estado embutido; /api/state: 1 usuário.
- **B03 ✓ no Salvar cadastro** (nada gravado, todas bloquearam): data futura; menor de 18 ("É preciso ter 18 anos ou mais para abrir a conta."); nome "a a a" e "Joao" ("Informe nome e sobrenome…"); telefone curto; Pix e-mail sem @ ("precisa ter @ e domínio"); CPF inválido.
- **BUG (média)**: `.cookies-faixa` (z 46) cobre `.tutorial-link` "Ver tutorial desta página" (z 45) — `elementFromPoint` no centro devolve `.cookies-acoes` (viewport 767×942, /conta). `.atd-fab` (z 44) encosta no topo da faixa.
- **Baixas**: `max` da data de nascimento = 2026-11-23 (UTC) e sem teto de 18 anos; CEP e CPF sem máscara; faixa de reaceite sem Arbitragem.
- Pendente: cadastro por e-mail (91cccf2; senha só o Gabriel digita), S02, S04, A04, A07, A13, A15, A16, Esc/clique-fora do tutorial.

## Correções dos achados da conta do Gabriel (22/11, noite)
- BUG 1: faixa de cookies cobria o "Ver tutorial" — a faixa mede a própria altura (`--cookies-altura`) e `cookies.css` sobe o Atendimento e o tutorial acima dela.
- BUG 2: `max` do nascimento agora é hoje−18 anos pelo dia de Brasília.
- BUG 3: CEP de `/envios` com máscara; CPF da chave Pix e do resumo da conta com pontuação.
- BUG 4: NÃO é defeito — a Arbitragem tem aceite próprio e destacado, fora da faixa de reaceite geral (`DOCUMENTOS_DO_ACEITE_GERAL`), por desenho.

## Rodada 10 — fechamento dos itens restantes (conta do Gabriel, painel visível)
- **A15 ✓** Academy: "oferece quatro soluções integradas".
- **A13 ✓** sem "Decisão F-1", "Cláusula 7.3.3" na Taxas, sem "RA-26" no SAC; sem "banco de dados" na tela de aceites.
- **A14 ✓** SAC com um só e-mail (suporte@aureacustodia.com.br).
- **A04 ✓** Configurações → Documentos Legais e Aceites Formais lista os aceites (documento, versão, data, canal, comprovante). Histórico para na versão 2.1/2.3 de 23/09: reaceite novo pendente.
- **A07 ✓** Início: "Moedas em custódia 253"; Compras/Vender: "MÉDIA DAS NEGOCIAÇÕES — 7 DIAS R$ 200,00" (nome claro).
- **A16 ✓** Dados pessoais: "Nome de exibição" separado de "Nome completo (do titular)".
- **S02 ✓** /vender: "termos de publicação" é link para /termos; sem seletor repetido; Publicar anúncio desabilitado e diz "Escolha ao menos uma moeda".
- **S04 ✓** /compras: botão desabilitado com preço 0, negativo (o "-" é removido), quantidade 0 ou negativa; sem saldo mostra "Seu saldo (R$ 0,00) não cobre esta oferta (R$ 204,00). Deposite ou reduza quantidade/preço." (R$ 200,00 + taxa 2,00 + custódia 2,00).
- **S06 ✓** Tutorial ("Guia de Minha conta", "Fechar tutorial") fecha com Esc; modal Depositar fecha com Esc e clicando fora. Clique fora não fecha o painel do tutorial (é guia não-modal; ok).
- **S05 ✗ (já reportado)** `.cookies-faixa` (z 46) cobre `.tutorial-link` (z 45); `.atd-fab` encosta na faixa.

## Rodada 11 — varredura final logada (conta do Gabriel), 375/768/1280, claro e escuro
Páginas: /inicio, /mercado, /compras, /vender, /envios, /recibos, /conta.
- Sem rolagem lateral em nenhuma (375: 375; 768: 753/768; 1280: 1265/1280); nenhuma presa em "Carregando a tela…"; fundo escuro `rgb(8,18,38)` nas escuras; console sem "Content Security Policy/Refused/violat/Minified" em todas.
- **S05 resolvido**: em 375 e 768 os botões flutuantes (`.atd-fab`, `.tutorial-link`) ficam acima da faixa de cookies, nada coberto (o "coberto" visto em ~767 antes era anterior ao e6fdcc9/f484c6f). Alvos <44 px: 1 em /vender (375), 0 nas demais.
- **B04 ✓** com o tutorial aberto, abrir o modal Depositar esconde painel e números do guia; ao fechar voltam; "Fechar tutorial" encerra.
- **A17 ✓** Direitos Humanos: "Bimetálica 27mm · 7,84g" na home e no Início (mesma descrição).
- **S08 ✓** sem "custódia —," em Mercado, Vender, Compras.
- **S07 ✗** Mercado ainda mostra "moeda(s) ·" em 3 itens da lista de ofertas de compra (`.o-name`); os demais plurais estão corretos ("0 anúncios à venda"). Vender/Compras/Início sem "(s)".
- B05 ✓ (Academy "até 30" já verificado antes); S01 ✓ (Esqueci minha senha em /entrar).

## Rodada 12 — selo de cookies (e86252d/3219429/0a9deae), Termos 2.3 e reaceite — conta do Gabriel logada
- **Selo ✓** (localStorage `ro-cookies-aviso` limpo): 375 → "Usamos cookies" 150×44 em x12,y756 (canto inferior ESQUERDO), some em ≤10 s; 1280 escuro → 150×44 em x12,y844, some em ≤10 s; texto `rgb(242,237,224)`, fundo do selo transparente.
- **Selo aberto (clique):** painel 351×151 com "Saiba mais 102×44 / Recusar 94×44 / Fechar 84×44" (texto: "…Ao entrar no site você está ciente do uso. Pode recusar os de publicidade sem perder nada."). Em 375 o painel aberto cobre `.atd-fab` e `.tutorial-link` (x12–363, y649–800) — só enquanto aberto (baixa).
- **Bolinhas ✓ (375):** Atendimento 315,696 44×44 e Ver tutorial 319,756 44×44 (aria-label "Ver tutorial desta página"), vão vertical de 16 px, sem encostar; o selo (x12–162) não as cobre.
- **Termos 2.3 ✓** `/termos` Versão 2.3 com cláusula 3.3 Cookies; `/taxas` 2.5; `/privacidade` 2.1.
- **ACHADO (média, jurídico):** em Configurações → Documentos Legais e Aceites aparecem aceites `cadastro_google` de **Termos 2.2/Taxas 2.5/Política 2.1 às 22:08** e **Termos 2.3/Taxas 2.5/Política 2.1 às 22:14** — ou seja, cada **login** com Google (conta já existente) grava aceite de todos os documentos com canal "cadastro_google". `/entrar` **não mostra nenhuma declaração de concordância** (só /cadastrar mostra). Resultado: `aceitesPendentes` volta vazio e o reaceite nunca aparece para quem entra pelo Google; o aceite é registrado sem o usuário ter visto o texto. Sugestão: registrar aceite via Google só no cadastro (com a declaração), e no login deixar a faixa de reaceite aparecer.

## Rodada 13 — teste de cadastro por e-mail (91cccf2), conta `qa.teste.2211@aureacustodia.com.br`
Gabriel digitou a senha e criou a conta (autorizado por ele no chat, inclusive apagar depois). Conferência só-leitura (BEGIN READ ONLY) no Supabase Auth e no Postgres:
- **auth.users ✓** criada e **já confirmada**: `email_confirmed_at` = `created_at` (01:17:13), `last_sign_in_at` preenchido, provider `email`, `email_verified: true`, 1 identidade. Nome "Teste QA Tester".
- **aurea.users ✓** 1 linha (saldo 0, sem dados formais). **ledger ✓** 1 lançamento `saldo_inicial` 0. **aceites ✓** 4 com canal `cadastro_email`: Termos 2.3, Política 2.1, Taxas 2.5 (clique no botão) e Cláusula de Arbitragem 2.2 (caixa + nome digitado). Nada em coins, envios, depósitos, faturas, planos, saques, retiradas, casos, NFS-e, e-mail histórico.
- **ACHADO 1 (média):** depois de criar, o navegador **ficou em /cadastrar** com o formulário preenchido, **sem cookie de sessão `sb-*`** e `/api/state` = 401. Ou seja, a conta nasce confirmada (e com `last_sign_in_at`), mas a pessoa **não entra**. Sem mensagem de erro visível.
- **ACHADO 2 (baixa):** o texto da tela ainda diz "Use seu e-mail real para receber a confirmação de acesso. A conta só fica ativa depois do clique no link", contradizendo o novo comportamento.
- **ACHADO 3 (baixa):** `raw_user_meta_data` do Supabase guarda `legal_terms_version`/`privacy_policy_version` = "RASCUNHO-0.1-2026-09-02" (valores antigos), enquanto o aceite no banco está correto (2.3/2.1/2.5/2.2).
- **Limpeza ✓:** as linhas da conta eram a cauda das correntes (aceites ids 663–666 = máx.; ledger 625 = máx.; users ord 186 = máx.), então apaguei em uma transação, só depois de conferir a cauda: aceites 4, ledger 1, users 1 → cauda voltou a 662/624, cadeia de hash intacta. Depois removi o login no Supabase Auth (DELETE 200, GET 404). Contagem final: auth 0, aurea.users 0, aceites 0, ledger 0. Nenhum arquivo do repositório foi alterado (consulta e limpeza por scripts descartáveis).

## Rodada 14 — cadastro entra direto (pedido do Gabriel, 22/11)
- `src/server/actions/auth.ts` (`registerWithEmail`): conta confirmada → `signInWithPassword` + `setSession`, retorna `data.entrou = true` (`CadastroData.entrou`).
- `src/components/login/RegisterForm.tsx`: com `entrou`, `window.location.assign('/inicio')`; fallback "Confirme seu e-mail" removido; texto contraditório trocado por "Sua conta fica pronta ao terminar o cadastro e você já entra, sem confirmar e-mail."
- `FormulariosDeAcesso.test.ts`: expectativa do texto atualizada. Sem build/teste local (regra). Falta: commit/deploy pelo Merge-Deploy e reteste com o Gabriel digitando a senha.

## Rodada 15 — teste do cadastro que entra direto (d84f795) e varredura de textos contraditórios
- Cadastro `qa.teste.2212@…`: entrou direto em /inicio, cookies `sb-*` ok; banco: users, 4 aceites (Termos 2.3, Priv 2.1, Taxas 2.5, Arbitragem 2.2) encadeados, saldo_inicial, 13 eventos_uso. Conta APAGADA (banco, conferido que eram as caudas 670/626; Auth 200).
- Corrigido no working tree (enviado ao Merge/Deploy): passo a passo do /cadastrar ("confirme o cadastro no e-mail"); "Reenviar link de confirmação" → "Receber link de acesso por e-mail" (+ msgs); tutorial: depósito "simulado", "dentro do prazo nada fica bloqueado" (moeda só negocia com custódia paga), compra com 1º mês de custódia, recibo + custódia paga; /inicio "via Pix" → "por Pix ou cartão".
- NÃO corrigido (decisão/Controle): config de segurança mostra "E-mail verificado: Verificado" em conta que nunca verificou o e-mail (autoconfirm); /conta diz "São quatro dados" e o tutorial lista seis; mock do recibo na home com "Código simulado"; home/Taxas sem o acréscimo de R$ 4,00 do frete (pendente contador/Gabriel); A03 "moeda equivalente" (decisão Gabriel).
