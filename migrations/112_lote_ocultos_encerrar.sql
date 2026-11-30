-- 112 — Lote dos contratos: ocultar e encerrar no Omie (30/11/2026)
--
-- Pedido do Pedro, olhando o Financeiro → Faturar: Iconyc e Praça 144 não são
-- mais clientes, mas o contrato continua "ativo" no Omie (com a vigência
-- vencida em 2025) e aparece todo mês em "Fora do lote". "Seria bom ter como
-- resolver elas" sem abrir o Omie.
--
--   1. `omie_contratos_ocultos`: "Ocultar do lote", SÓ NO SISTEMA. O contrato
--      sai da lista do lote (fica num "Ocultos (N)" com "Mostrar de novo").
--      O Omie não muda. Tabela própria porque a cópia `omie_contratos` é
--      refeita pela sincronização.
--   2. `omie_contratos_alteracoes`: o registro de cada vez que o sistema
--      trocou a situação de um contrato no Omie ("Encerrar no Omie",
--      AlterarContrato com cCodSit 99). Quem, quando, de qual para qual, e o
--      que o Omie respondeu — é escrita no ERP, tem de deixar rastro.
--
-- Aditiva e idempotente. ⚠️ O lote lê `omie_contratos_ocultos`: rodar em
-- PRODUÇÃO ANTES do push (push na main = deploy).

CREATE TABLE IF NOT EXISTS omie_contratos_ocultos (
  omie_contrato  BIGINT PRIMARY KEY,           -- omie_contratos.omie_codigo (sem FK: a cópia é refeita)
  por_usuario    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ocultado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS omie_contratos_alteracoes (
  id               SERIAL PRIMARY KEY,
  omie_contrato    BIGINT      NOT NULL,
  numero           VARCHAR(40),
  situacao_antes   VARCHAR(4),
  situacao_depois  VARCHAR(4)  NOT NULL,
  -- ok = o Omie aceitou e a consulta seguinte confirmou a situação nova
  -- erro = o Omie recusou ou a consulta não confirmou
  resultado        VARCHAR(10) NOT NULL,
  omie_status      VARCHAR(40),
  omie_mensagem    TEXT,
  por_usuario      INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_omie_contratos_alteracoes_ctr ON omie_contratos_alteracoes (omie_contrato);
