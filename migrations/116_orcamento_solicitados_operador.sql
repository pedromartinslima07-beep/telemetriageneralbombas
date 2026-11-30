-- Migration 116 — Orçamentos solicitados na tela do operador (30/11/2026)
--
-- Pedido do Pedro: "uma parte em orçamentos na tela de operador para
-- orçamentos solicitados", com duas portas:
--
--   1. O OPERADOR PEDE orçamento ao escritório (o síndico ligou pedindo
--      preço, por exemplo). O pedido é um `orcamentos` em rascunho com
--      `origem = 'operador'` — a mesma forma do pedido da IA ('ia') e da
--      bancada ('bancada'): o texto do pedido vai na constatação, e o admin
--      monta o documento em cima dele, na lista de Orçamentos de sempre.
--
--   2. O ADMIN MANDA AO OPERADOR um pedido de técnico genérico demais
--      ("trocar a bomba", sem dizer qual nem o defeito) para ele aprofundar —
--      ligar para o técnico ou para o prédio e escrever o que apurou. O pedido
--      do técnico mora na O.S. (`orcamento_necessario`), então a devolução
--      também mora lá, na mesma forma da devolução para corrigir (115):
--
--        orcamento_revisao_pedida_em   quando o escritório mandou. NULL = nada
--                                      pendente com o operador.
--        orcamento_revisao_motivo      o que o admin quer saber, nas palavras dele.
--        orcamento_revisao_pedida_por  quem mandou.
--        orcamento_revisao_resposta    o que o operador apurou. ⚠️ SEPARADO de
--                                      orcamento_observacoes: o texto do técnico
--                                      fica como ele escreveu, e as duas vozes
--                                      aparecem lado a lado para quem orça.
--        orcamento_revisao_feita_em    quando o operador respondeu (a última).
--        orcamento_revisao_feita_por   quem respondeu.
--
-- Idempotente. ⚠️ O código grava origem 'operador' e lê as colunas novas:
-- rodar em PRODUÇÃO ANTES do push.

ALTER TABLE orcamentos DROP CONSTRAINT IF EXISTS orcamentos_origem_check;
ALTER TABLE orcamentos
  ADD CONSTRAINT orcamentos_origem_check
  CHECK (origem IN ('admin', 'ia', 'os', 'bancada', 'nota', 'operador'));

ALTER TABLE ordens_servico
  ADD COLUMN IF NOT EXISTS orcamento_revisao_pedida_em  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS orcamento_revisao_motivo     TEXT,
  ADD COLUMN IF NOT EXISTS orcamento_revisao_pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS orcamento_revisao_resposta   TEXT,
  ADD COLUMN IF NOT EXISTS orcamento_revisao_feita_em   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS orcamento_revisao_feita_por  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;

-- A tela do operador lista só o que está pendente com ele.
CREATE INDEX IF NOT EXISTS idx_os_orcamento_revisao_pendente
  ON ordens_servico (orcamento_revisao_pedida_em)
  WHERE orcamento_revisao_pedida_em IS NOT NULL;
