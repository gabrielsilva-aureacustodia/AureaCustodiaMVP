# Notificações — o catálogo de mensagens do Real Olímpico (02/12/2026)

Pedido do Gabriel: o mesmo módulo que ele fez na IOCUS — mensagens por e-mail e no sino do app, texto editável em
markdown, gatilho de cada uma, liga/desliga a qualquer momento, e um layout travado com a marca — agora na Áurea, com
seção própria no admin, os e-mails mais comuns escritos como modelos e um e-mail de campanha para quem não completou o
cadastro. Copy no tom do Veluna_Useful: gancho concreto, nada institucional (a moldura já é institucional).

## Onde está cada coisa

| O quê | Onde |
|---|---|
| Os 21 modelos (texto padrão, gatilho, campos, exemplo) | `src/domain/notificacoes/definicoes.ts` |
| Markdown → HTML/texto, campos `{{assim}}`, link seguro | `src/domain/notificacoes/texto.ts` |
| A moldura travada (cabeçalho, faixa, botão, rodapé) | `src/domain/notificacoes/layout.ts` |
| Texto vigente, canal ligado?, renderização | `src/domain/notificacoes/renderizar.ts` |
| Validação do que a equipe digita | `src/domain/notificacoes/validar.ts` |
| Público da campanha do cadastro | `src/domain/notificacoes/campanha.ts`, `src/domain/cadastro.ts` (`pendenciasDoCadastro`) |
| Banco (modelos, sino, histórico) | migration `060_notificacoes.sql`, `src/server/emails/notificacoes-repo.ts` |
| Fatos do evento → campos do modelo | `src/server/emails/contextos.ts` |
| Despacho (e-mail + sino) | `src/server/emails/despachar.ts`, `despacho.ts` |
| Painel | `/admin/notificacoes` (`src/app/(admin)/admin/notificacoes/`, `src/components/admin/notificacoes/`) |
| Sino do cliente | `src/components/shell/SinoDeNotificacoes.tsx`, `src/server/actions/notificacoes.ts` |

## Como funciona

- O texto padrão mora no código; a edição da equipe grava **só a diferença** (`aurea.notificacoes_modelos`, coluna nula
  = vale o padrão). "Restaurar padrão" apaga a diferença.
- Cada modelo tem dois interruptores (e-mail e sino). Modelos `travada` (redefinir senha, link de acesso, segurança)
  não desligam. A decisão vale **na hora do envio**, não da mutação.
- O sino nasce no despacho, a partir do mesmo evento e do mesmo texto, idempotente pela chave do evento; falha no sino
  nunca bloqueia o e-mail.
- Preenchimento automático × normal: o gancho olha o `ator` da mutação (`foiNoAutomatico`).
- Permissões: `notificacoes.ver`, `notificacoes.editar`, `notificacoes.enviar` (a campanha). A migration 060 dá ver e
  editar ao sócio; `enviar` fica só com o `dev` (superadmin).
- Trilha: `admin.notificacoes.{editar,restaurar,ligar,desligar,testar,disparar}`.

## A campanha do cadastro incompleto

- O público é calculado no servidor; a tela só pede "N contas" (máx. 90 por disparo).
- Quem recebeu o lembrete nos últimos 7 dias fica de fora; a chave do evento tem o dia (`cadastro-incompleto:<e-mail>:<AAAA-MM-DD>`),
  então apertar duas vezes no mesmo dia não manda duas vezes.
- Ordem: as contas de acesso mais recente primeiro.
- O despacho espera 450 ms depois de cada envio real (limite de 2 req/s do plano gratuito do Resend).

## O que NÃO está feito / limites (dizer com franqueza)

1. **Migration 060 ainda não foi aplicada no banco real.** Sem ela a tela mostra o catálogo mas não grava edição, e o sino fica vazio.
2. **Redefinição de senha e link de acesso são enviados pelo Supabase Auth**, não por aqui. O painel mostra o texto e tem o botão
   "Copiar HTML para o Supabase", mas editar no painel **não muda** o e-mail que já está no ar: o HTML tem de ser colado
   em Authentication → Email Templates. Os modelos que já estão lá foram colados em 01/12.
3. **Plano gratuito do Resend: ~100 e-mails por dia.** A campanha tem teto de 90 por disparo; a base de contas sem cadastro pode
   exigir vários dias ou o plano pago.
4. A tela não foi vista no navegador por mim; foi conferida por tipos, lint e 404 testes das áreas tocadas.
5. Nenhuma campanha foi disparada. O disparo em massa só acontece com o "sim" explícito do Gabriel.
