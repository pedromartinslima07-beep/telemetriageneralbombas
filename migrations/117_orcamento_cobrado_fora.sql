-- Migration 117 — Orçamento "cobrado pelo Omie" (fora do sistema) (02/12/2026)
--
-- Quando a emissão de nota entrou no sistema (primeira nota em 24/11/2026),
-- todo orçamento aprovado sem `nota_status` passou a aparecer como "aprovado
-- sem nota" (Financeiro, carteira, ficha do prédio, lista de orçamentos). Os
-- de julho a outubro já tinham sido cobrados pelo Omie na época, à mão.
--
-- A marca diz só isso: a cobrança deste orçamento foi feita fora do sistema.
-- NÃO é nota (as colunas nota_* continuam vazias: o sistema não emitiu nada,
-- e a aba Notas e a cobrança não devem achar que emitiu). Marcar e desmarcar
-- é pela tela (POST /admin/orcamentos/avulsos/:id/cobrado-fora).
--   cobrado_fora_por NULO com cobrado_fora_em preenchido = marcado em lote
--   (os anteriores a 24/11/2026, ver docs/modulos/omie-integracao.md).

BEGIN;

ALTER TABLE orcamentos
  ADD COLUMN IF NOT EXISTS cobrado_fora_em  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cobrado_fora_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cobrado_fora_obs VARCHAR(200);

COMMIT;
