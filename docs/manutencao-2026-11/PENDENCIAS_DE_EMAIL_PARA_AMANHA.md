# TAREFA GRANDE PENDENTE — tudo de e-mail

> ## ESTADO EM 01/12/2026 — ENVIO LIGADO
> **Feito hoje (Gabriel pediu; HostGator e Resend abertos no navegador interno):**
> 1. Os 3 registros DNS do Resend foram criados no HostGator sob `avisos.realolimpico.com.br` (DKIM, `rsend`, `send`). Sem DMARC e sem MX, como decidido em 18/11. Domínio **verificado** no Resend em 01/12 às 20:40.
> 2. Chave `real-olimpico-producao` (só envio) criada no Resend. Está na Vercel (`RESEND_API_KEY`, produção, segredo) e no `.env.local`. `EMAIL_REMETENTE` já existia.
> 3. Teste real pelo Resend entregue na caixa do Gabriel (status Delivered).
> 4. **Supabase Auth em SMTP próprio** (Authentication > Emails > SMTP Settings): `smtp.resend.com:465`, usuário `resend`, senha = a mesma chave, remetente `Real Olímpico <nao-responda@avisos.realolimpico.com.br>`. O limite de envio do Supabase sobe para 30 por hora.
> 5. Modelos do Supabase em português com a marca: **Reset password** ("Crie uma nova senha no Real Olímpico") e **Magic link or OTP** ("Seu link de acesso ao Real Olímpico"). O restante (Confirm sign up, Invite, Change email, Reauthentication e os de segurança) segue no padrão em inglês porque o produto não os usa: a conta nasce confirmada.
> 6. "Esqueci minha senha" já existia na tela de entrar (`LoginForm`) e usa `solicitarRedefinicaoDeSenha`; só faltava o remetente, agora ligado.
>
> **Fila `aurea.emails_pendentes`:** 24 linhas, todas `simulado` (19/11 a 30/11), 0 pendentes. Por desenho (migration 053) o simulado **não** se reenvia: avisos velhos de compra confundem o cliente. Os e-mails passam a sair para os eventos novos, depois do deploy que carrega a chave.
>
> **Ainda falta:** conferir no ar o primeiro e-mail de evento real (compra ou fatura paga) e o "Esqueci minha senha" ponta a ponta com uma caixa de teste; modelos visuais em HTML para os avisos de movimentação (hoje saem em texto puro); decidir qual dos dois contatos vale (A14); voltar o texto do saque para "você recebe um e-mail" (A06) depois do primeiro aviso de saque real; custo do plano do Resend (Free = 3.000 e-mails por mês).
> **Atenção fora do e-mail:** o painel do Supabase mostra aviso de cota excedida da organização (plano Free): "Projects will be restricted from 23 Dec, 2026" se continuar acima. Ver `docs/manutencao-2026-11/registro/DNS_RESEND_avisos.md`, seção Observações.

(Abaixo, o texto original de 22/11/2026, mantido como histórico.)

Documento ÚNICO de e-mail. Quem abrir isto em qualquer conta/chat sabe o que falta, em ordem. Todo item novo de e-mail entra aqui na hora.

## DECISÕES JÁ TOMADAS (22/11/2026, Gabriel)
- **A conta NASCE CONFIRMADA. Não há confirmação de e-mail no cadastro, nunca.** "As pessoas não conseguem usar a confirmação." O código do B02 (R2) foi revertido: `registerWithEmail` cria a conta e deixa entrar; sem marca `email_pendente`; `salvarCadastro` sem bloqueio; `situacaoDoEmailDaConta` sempre confirmado. O autoconfirm do Supabase (`mailer_autoconfirm: true`) **fica ligado** — não desligar.
- **Regra geral: nunca criar limitação para cadastro.** A pessoa cadastra rápido e fácil.
- E-mail serve só para: troca/recuperação de senha, avisos de segurança, confirmação de compra/movimentação e demais trâmites.
- Nada de e-mail foi feito em 22/11; tudo abaixo é de 23/11.

## Destrava tudo
1. Gabriel + Rogério: registros DNS do Resend em `avisos.realolimpico.com.br` (HostGator). Depois a `RESEND_API_KEY` — o Controle cria na Vercel por MCP/CLI e confere (`EMAIL_REMETENTE` já existe: `Real Olímpico <nao-responda@avisos.realolimpico.com.br>`).
2. Desenhar os **modelos de e-mail** (visual, texto, marca Real Olímpico, sem palavras proibidas pelo jurídico).

## O que falta (depende do item 1)
| Origem | Item | Estado |
|---|---|---|
| Docx 3 | E-mail de confirmação de compra e movimentação (frente C) | código pronto (`src/server/emails/`, fila `aurea.emails_pendentes`, migration 053); não envia sem a chave |
| Docx 1 | Aviso de segurança (troca de senha, e-mail, Pix; frente A) | código pronto; idem |
| QA Davi S01 / docx 1 | "Esqueci minha senha": link real nunca testado; modelo Magic Link do Supabase com `{{ .Token }}` | pendente |
| QA Davi A06 | Promessa "Você recebe um e-mail quando o saque for pago" | texto trocado por "Acompanhe o andamento no Extrato"; voltar ao texto de e-mail quando o envio ligar |
| QA Davi (R2) | "Aguarde 1 minuto" no reenvio de link | texto pronto; testar com e-mail real (o reenvio de link de acesso/senha segue existindo) |
| QA Davi A14 | Dois e-mails de contato (contato@ × suporte@) | decidir qual vale; depende da caixa no Google Workspace |
| QA T6 | A tela de entrar NÃO tem "Esqueci minha senha" ("Esqueci minha senha" na tela de entrar não existe); o cliente não pede link, só a equipe envia | decidir se o botão nasce junto com o e-mail |
| Docx 3 | Custo do envio | Resend: levantar o plano quando a chave existir |
| QA Davi B02 | ~~Confirmação de e-mail no cadastro~~ | **ENCERRADO por decisão: não existe.** Contas antigas com marca pendente não são mais barradas |

## Roteiro de amanhã
1. DNS no HostGator → verificar domínio no Resend. 2. Chave → Vercel. 3. Testar "esqueci minha senha" e avisos com e-mail de teste do Gabriel (autoconfirm continua ligado). 4. Modelos de e-mail. 5. Religar textos do saque (A06). 6. Tester reconfere no ar.
