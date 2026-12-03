-- 114 — Guias: registrar o pagamento (a baixa no Omie) (30/11/2026)
-- docs/modulos/guias-tributos.md#o-pagamento-30112026
--
-- Pedido do Pedro: "como coloca se a conta foi paga e quanto foi". A guia
-- lançada pelo sistema vira conta a pagar no Omie; agora dá para registrar o
-- pagamento na mesma tela, e o sistema dá a baixa no Omie
-- (financas/contapagar LancarPagamento), com data, valor, conta e
-- juros/desconto.
--
-- - `pago_estado`: NULL (não pago) → enviando → pago | incerto | erro.
--   `incerto` = o Omie não respondeu: a nova tentativa consulta o título
--   antes e não dá duas baixas.
-- - `pago_origem`: 'sistema' (baixa dada daqui) ou 'omie' (o título já
--   estava pago lá quando alguém tentou registrar; só se marca aqui).
-- - `pago_seq`: entra no código de integração da baixa (GBPAG<id>N<seq>). O
--   Omie não aceita repetir esse código; desfazer o pagamento sobe o seq.
--
-- Aditiva e idempotente. ⚠️ O código lê estas colunas: rodar em PRODUÇÃO
-- ANTES do push (push na main = deploy).

ALTER TABLE guias_tributos
  ADD COLUMN IF NOT EXISTS pago_estado   VARCHAR(10),
  ADD COLUMN IF NOT EXISTS pago_origem   VARCHAR(8),
  ADD COLUMN IF NOT EXISTS pago_data     DATE,
  ADD COLUMN IF NOT EXISTS pago_valor    NUMERIC(12,2),   -- o que saiu do banco
  ADD COLUMN IF NOT EXISTS pago_juros    NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS pago_desconto NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS pago_conta    BIGINT,
  ADD COLUMN IF NOT EXISTS pago_obs      VARCHAR(200),
  ADD COLUMN IF NOT EXISTS pago_baixa    BIGINT,          -- codigo_baixa do Omie
  ADD COLUMN IF NOT EXISTS pago_seq      INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS pago_resposta JSONB,
  ADD COLUMN IF NOT EXISTS pago_erro     TEXT,
  ADD COLUMN IF NOT EXISTS pago_em       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pago_por      INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;
