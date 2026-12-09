-- Migration 122 — Devolver ao operador o pedido de orçamento dele (09/12/2026)
--
-- Pedido do Pedro: "tem que dar para mandar de volta para o operador pedindo
-- mais informações". O pedido que o OPERADOR faz ao escritório (origem
-- 'operador', migration 116) às vezes chega curto demais para orçar. O admin
-- devolve com o que quer saber; o operador liga para o prédio e responde pela
-- aba Solicitados dele.
--
-- É a mesma conversa do "mandar ao operador para aprofundar" do pedido do
-- técnico (116), mas aquele mora na O.S. e este pedido não tem O.S.: as
-- colunas vêm para o próprio orçamento, com a mesma forma.
--
--   revisao_pedida_em   quando o escritório devolveu. NULL = nada com o operador.
--   revisao_motivo      o que o admin quer saber.
--   revisao_pedida_por  quem devolveu.
--   revisao_resposta    o que o operador respondeu. ⚠️ SEPARADO da constatação:
--                       ela é reescrita para o cliente por quem orça; o pedido
--                       original e a resposta ficam como o operador escreveu.
--   revisao_feita_em    quando o operador respondeu (a última).
--   revisao_feita_por   quem respondeu.
--
-- Idempotente. ⚠️ O código lê as colunas novas: rodar em PRODUÇÃO ANTES do push.

ALTER TABLE orcamentos
  ADD COLUMN IF NOT EXISTS revisao_pedida_em  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revisao_motivo     TEXT,
  ADD COLUMN IF NOT EXISTS revisao_pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revisao_resposta   TEXT,
  ADD COLUMN IF NOT EXISTS revisao_feita_em   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revisao_feita_por  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orcamentos_revisao_pendente
  ON orcamentos (revisao_pedida_em)
  WHERE revisao_pedida_em IS NOT NULL;
