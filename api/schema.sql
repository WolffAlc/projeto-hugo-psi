-- Schema PostgreSQL (Neon / Supabase / Vercel Postgres)
-- Plataforma Digital: Hugo Henrique Amâncio Nascimento (CRP 02/34808)
-- Nota LGPD/CFP: Armazena exclusivamente dados administrativos e de agendamento.
-- Não contém prontuário eletrônico, diagnósticos ou dados clínicos sensíveis.

CREATE TABLE IF NOT EXISTS service_config (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  abordagem TEXT NOT NULL,
  descricao TEXT NOT NULL,
  duracao_minutos INTEGER NOT NULL DEFAULT 60,
  valor_reais NUMERIC(10, 2) NOT NULL DEFAULT 120.00,
  modalidades_ativas JSONB NOT NULL DEFAULT '["Presencial", "Online"]'::jsonb,
  publicos_atendidos JSONB NOT NULL DEFAULT '["Crianças", "Adolescentes", "Adultos", "Idosos"]'::jsonb,
  diferencial TEXT NOT NULL,
  pacotes JSONB NOT NULL DEFAULT '[{"id":"individual","nome":"Sessão individual","sessoes":1,"valorReais":120,"descricao":"Atendimento avulso com duração de 60 minutos, presencial ou online.","destaque":false,"ativo":true},{"id":"mensal-4","nome":"Pacote mensal (4 sessões)","sessoes":4,"valorReais":440,"descricao":"Acompanhamento semanal com 4 sessões mensais (R$ 110,00 por sessão).","destaque":true,"ativo":true},{"id":"mensal-8","nome":"Pacote mensal (8 sessões)","sessoes":8,"valorReais":840,"descricao":"Acompanhamento intensivo com 8 sessões mensais (R$ 105,00 por sessão).","destaque":false,"ativo":true}]'::jsonb,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS availability_rules (
  day_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  horarios JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  protocolo TEXT NOT NULL UNIQUE,
  paciente_nome TEXT NOT NULL,
  paciente_telefone TEXT NOT NULL,
  paciente_email TEXT NOT NULL,
  publico TEXT NOT NULL,
  modalidade TEXT NOT NULL,
  data_iso DATE NOT NULL,
  horario TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  pagamento_status TEXT NOT NULL DEFAULT 'pendente',
  valor_reais NUMERIC(10, 2) NOT NULL DEFAULT 120.00,
  pacote_nome TEXT NOT NULL DEFAULT 'Sessão individual',
  payment_provider TEXT NOT NULL DEFAULT '',
  payment_id TEXT NOT NULL DEFAULT '',
  payment_url TEXT NOT NULL DEFAULT '',
  pago_em_iso TIMESTAMPTZ NULL,
  observacao_logistica TEXT NOT NULL DEFAULT '',
  criado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Impede reserva simultânea do mesmo horário ativo (pendente, confirmada ou remarcada)
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_active_slot
  ON appointments (data_iso, horario)
  WHERE status IN ('pendente', 'confirmada', 'remarcada');

CREATE TABLE IF NOT EXISTS admin_patients (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  publico TEXT NOT NULL,
  modalidade_preferida TEXT NOT NULL,
  cadastrado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_notifications (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  tipo TEXT NOT NULL,
  lida BOOLEAN NOT NULL DEFAULT FALSE,
  criado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
