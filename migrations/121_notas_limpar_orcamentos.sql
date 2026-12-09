-- Migration 121 — Tira a nota de dentro do orçamento (07/12/2026)
--
-- Segunda metade da 120. ⚠️ SÓ DEPOIS DO DEPLOY do código que lê `notas`:
-- o código antigo ainda lê estas colunas, e sem elas toda tela de orçamento
-- quebra. Ordem em produção: 120 → push (deploy) → 121.
--
-- Antes de apagar, confere que a 120 copiou tudo: um orçamento com rastro de
-- nota e sem linha em `notas` aborta a migration inteira (nada é apagado).

BEGIN;

DO $$
DECLARE faltando INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_name = 'orcamentos' AND column_name = 'nota_status') THEN
    EXECUTE $q$
      SELECT count(*) FROM orcamentos o
       WHERE (o.nota_status IS NOT NULL OR o.nota_rascunho IS NOT NULL OR o.boleto_status IS NOT NULL
              OR o.omie_os_codigo IS NOT NULL OR o.omie_pedido_codigo IS NOT NULL)
         AND NOT EXISTS (SELECT 1 FROM notas n WHERE n.omie_integracao = 'ORC-' || o.id)
    $q$ INTO faltando;
    IF faltando > 0 THEN
      RAISE EXCEPTION '121: % orçamento(s) com nota que a 120 não copiou. Rode a 120 de novo antes.', faltando;
    END IF;
    EXECUTE $q$ SELECT count(*) FROM orcamentos WHERE origem = 'nota' $q$ INTO faltando;
    IF faltando > 0 THEN
      RAISE EXCEPTION '121: ainda há % orçamento(s) com origem nota. Rode a 120 de novo antes.', faltando;
    END IF;
  END IF;
END $$;

ALTER TABLE orcamentos
  DROP COLUMN IF EXISTS nota_tipo,
  DROP COLUMN IF EXISTS nota_status,
  DROP COLUMN IF EXISTS nota_numero,
  DROP COLUMN IF EXISTS nota_url,
  DROP COLUMN IF EXISTS nota_valor,
  DROP COLUMN IF EXISTS nota_erro,
  DROP COLUMN IF EXISTS nota_solicitada_em,
  DROP COLUMN IF EXISTS nota_emitida_em,
  DROP COLUMN IF EXISTS nota_emitida_por,
  DROP COLUMN IF EXISTS nota_conta_corrente,
  DROP COLUMN IF EXISTS nota_emails,
  DROP COLUMN IF EXISTS nota_rascunho,
  DROP COLUMN IF EXISTS boleto_status,
  DROP COLUMN IF EXISTS boleto_erro,
  DROP COLUMN IF EXISTS boleto_atualizado_em,
  DROP COLUMN IF EXISTS omie_os_codigo,
  DROP COLUMN IF EXISTS omie_pedido_codigo,
  DROP COLUMN IF EXISTS omie_nf_codigo;

DROP TABLE IF EXISTS orcamento_boletos;

-- Orçamento não tem mais a origem 'nota' (a 113 tinha posto).
ALTER TABLE orcamentos DROP CONSTRAINT IF EXISTS orcamentos_origem_check;
ALTER TABLE orcamentos
  ADD CONSTRAINT orcamentos_origem_check
  CHECK (origem IN ('admin', 'ia', 'os', 'bancada', 'operador'));

COMMIT;
