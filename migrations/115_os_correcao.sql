-- Migration 115 — Devolver a O.S. finalizada ao técnico para corrigir
--
-- O caso (30/11/2026): o técnico finalizou várias O.S. do dia sem descrever o
-- que fez, e o escritório não tinha como mandá-las ao cliente assim. A única
-- porta de volta ao técnico era o pedido de nova assinatura (088), que só
-- deixa gravar assinatura e nome.
--
-- Mesma forma da 088: O.S. finalizada continua só leitura para o técnico. O
-- escritório DEVOLVE uma O.S. específica com o motivo escrito, e só então o
-- técnico dono consegue reescrever a descrição do serviço (observacoes)
-- daquela O.S. fechada. Nada além disso passa por essa porta — o resto da
-- correção (peças, tipos, horários) o admin faz pela edição da ficha.
--
--   correcao_pedida_em   quando o escritório devolveu. NULL = nada pendente.
--                        É o que põe a O.S. de volta na aba Hoje do técnico e
--                        trava o envio ao cliente.
--   correcao_motivo      o que o escritório pediu, nas palavras dele.
--   correcao_pedida_por  quem devolveu.
--   correcao_feita_em    quando a correção chegou. Fica gravado (a última).
--
-- Idempotente.

ALTER TABLE ordens_servico
  ADD COLUMN IF NOT EXISTS correcao_pedida_em  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS correcao_motivo     TEXT,
  ADD COLUMN IF NOT EXISTS correcao_pedida_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS correcao_feita_em   TIMESTAMPTZ;
