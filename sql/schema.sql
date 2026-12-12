-- Esquema Oficial PostgreSQL (Supabase) - RPG Híbrido V2 Online
-- As 4 tabelas oficiais conforme Especificação Técnica V2.0

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_usuario VARCHAR(60) UNIQUE NOT NULL,
  senha_hash VARCHAR(255) NOT NULL,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS salas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_convite VARCHAR(10) UNIQUE NOT NULL,
  nome_mundo VARCHAR(100) NOT NULL,
  fase_atual VARCHAR(20) NOT NULL DEFAULT 'CRIACAO',
  estado_jogo JSONB NOT NULL,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jogadores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sala_id UUID REFERENCES salas (id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  slot SMALLINT NOT NULL CHECK (slot BETWEEN 1 AND 3),
  eh_lider BOOLEAN DEFAULT FALSE,
  nome_usuario VARCHAR(60) NOT NULL,
  ficha_personagem JSONB,
  vivo BOOLEAN DEFAULT TRUE,
  acao_pendente TEXT,
  pronto BOOLEAN DEFAULT FALSE,
  UNIQUE (sala_id, slot),
  UNIQUE (sala_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS historico_mensagens (
  id BIGSERIAL PRIMARY KEY,
  sala_id UUID REFERENCES salas (id) ON DELETE CASCADE,
  autor VARCHAR(60) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  conteudo TEXT NOT NULL,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);
