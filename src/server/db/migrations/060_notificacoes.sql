-- ---------------------------------------------------------------------------
-- 060 — módulo de notificações (02/12/2026)
--
-- POR QUE EXISTE. Toda mensagem do Real Olímpico ao cliente passa a sair de UM catálogo de modelos
-- (src/domain/notificacoes/definicoes.ts), em dois canais: e-mail e o sino dentro do app. A equipe edita o texto,
-- liga e desliga cada canal e dispara campanhas em /admin/notificacoes. Três pedaços novos de banco:
--
--   1. `notificacoes_modelos` — o que a equipe GRAVOU de diferente do padrão do código. Coluna nula = vale o
--      padrão; "restaurar padrão" é apagar a linha. É o mesmo desenho de `config_plataforma`: linha gravada sobrepõe
--      o código, e sem linha o código vale. Nada aqui é obrigatório para o site funcionar.
--   2. `notificacoes` — a caixa de entrada do cliente (o sino). `chave` é a identidade do evento e é UNIQUE: o
--      despacho pode rodar duas vezes para o mesmo evento e a notificação nasce uma só.
--   3. `emails_pendentes.status` ganha 'desligado': o modelo foi desligado no painel DEPOIS de o evento entrar na
--      fila, então o e-mail não sai — mas fica registrado por quê, em vez de sumir.
--
-- ADITIVA. O código anterior ao deploy não lê as tabelas novas e não conhece o status novo. Aplicar junto do commit
-- que cria o código (git push e db:migrate são um passo só).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS aurea.notificacoes_modelos (
  chave           text PRIMARY KEY,
  ativo_email     boolean,
  ativo_app       boolean,
  assunto         text,
  preheader       text,
  titulo          text,
  corpo_md        text,
  botao_rotulo    text,
  botao_url       text,
  tom             text CHECK (tom IS NULL OR tom IN ('info', 'sucesso', 'atencao', 'alerta')),
  atualizado_em   bigint NOT NULL,
  atualizado_por  text NOT NULL
);

CREATE TABLE IF NOT EXISTS aurea.notificacoes (
  id          bigserial PRIMARY KEY,
  -- A identidade do evento (a mesma chave da fila de e-mails, ex.: 'compra:maria@x.com:42').
  chave       text NOT NULL UNIQUE,
  user_email  text NOT NULL,
  tipo        text NOT NULL,
  titulo      text NOT NULL,
  resumo      text NOT NULL,
  -- Para onde o clique leva: sempre um caminho interno ("/conta/extrato").
  destino     text NOT NULL,
  tom         text NOT NULL CHECK (tom IN ('info', 'sucesso', 'atencao', 'alerta')),
  criado_em   bigint NOT NULL,
  lida_em     bigint
);

CREATE INDEX IF NOT EXISTS notificacoes_user_idx ON aurea.notificacoes (user_email, criado_em DESC);
CREATE INDEX IF NOT EXISTS notificacoes_nao_lidas_idx ON aurea.notificacoes (user_email) WHERE lida_em IS NULL;

ALTER TABLE aurea.notificacoes_modelos ENABLE ROW LEVEL SECURITY;
ALTER TABLE aurea.notificacoes ENABLE ROW LEVEL SECURITY;

ALTER TABLE aurea.emails_pendentes DROP CONSTRAINT IF EXISTS emails_pendentes_status_check;
ALTER TABLE aurea.emails_pendentes ADD CONSTRAINT emails_pendentes_status_check
  CHECK (status IN ('pendente', 'enviado', 'simulado', 'expirado', 'desistido', 'desligado'));

-- Permissões novas do painel. O catálogo vive no código e é upsertado na primeira leitura, mas as concessões iniciais
-- valem uma vez só — sem este bloco o papel Sócio, já criado, não enxergaria a tela. O desenvolvimento recebe o
-- catálogo inteiro pelo próprio código. Disparar campanha para os clientes fica só com o desenvolvimento por padrão.
INSERT INTO aurea.admin_permissoes (chave, modulo, rotulo, descricao) VALUES
  ('notificacoes.ver', 'notificacoes', 'Ver notificações', 'O catálogo de mensagens, a pré-visualização e o histórico de envios.'),
  ('notificacoes.editar', 'notificacoes', 'Editar notificações', 'Mudar o texto de cada mensagem, ligar e desligar o e-mail e o sino, e mandar um teste para si.'),
  ('notificacoes.enviar', 'notificacoes', 'Disparar campanhas', 'Mandar uma mensagem para várias contas de uma vez (por exemplo, o lembrete do cadastro incompleto).')
ON CONFLICT (chave) DO NOTHING;

INSERT INTO aurea.admin_papel_permissoes (papel_id, permissao_chave)
SELECT p.id, c.chave
  FROM aurea.admin_papeis p
 CROSS JOIN (VALUES ('notificacoes.ver'), ('notificacoes.editar')) AS c (chave)
 WHERE p.slug = 'socio'
ON CONFLICT DO NOTHING;
