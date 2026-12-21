-- 124 — Orçamento: desconto em cima do total digitado (21/12/2026).
-- docs/modulos/orcamento-documento.md
--
-- Pedido do Pedro: o cliente quis "só o total" (sem preço por item) E o
-- desconto de 3% visível. Até aqui as duas coisas eram exclusivas (105): o
-- desconto era calculado sobre a SOMA DOS ITENS, e o total manual não tinha
-- desconto. Com os itens zerados, dar desconto virava 3% de zero.
--
-- `desconto_base` = o valor digitado à mão, ANTES do desconto. Preenchido só
-- quando há desconto e o operador fechou o valor no total:
--
--   desconto_tipo | desconto_base | valor (o total, que todos os leitores usam)
--   --------------+---------------+--------------------------------------------
--   NULL          | NULL          | NULL = soma dos itens · número = total manual
--   preenchido    | NULL          | soma dos itens − desconto (105)
--   preenchido    | preenchido    | desconto_base − desconto  (NOVO)
--
-- "Sem preço por item" (PDF, painel do cliente) passa a ser:
--   valor IS NOT NULL AND (desconto_tipo IS NULL OR desconto_base IS NOT NULL)
--
-- `valor` continua sendo O total: lista, e-mail, relatórios e nota fiscal não
-- mudam. A função do 105 só troca a base do cálculo.
--
-- Aditiva e idempotente. ⚠️ O código lê a coluna: rodar em PRODUÇÃO antes do
-- push (o push na main é o deploy).

ALTER TABLE orcamentos
  ADD COLUMN IF NOT EXISTS desconto_base NUMERIC(12,2);

CREATE OR REPLACE FUNCTION fn_orcamento_aplicar_desconto(p_orc INTEGER) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_tipo  VARCHAR(10);
  v_desc  NUMERIC(12,2);
  v_base  NUMERIC(12,2);
  v_soma  NUMERIC(14,2);
BEGIN
  SELECT desconto_tipo, desconto_valor, desconto_base INTO v_tipo, v_desc, v_base
    FROM orcamentos WHERE id = p_orc;
  IF v_tipo IS NULL THEN RETURN; END IF;
  IF v_base IS NOT NULL THEN
    v_soma := v_base;
  ELSE
    SELECT COALESCE(SUM(quantidade * COALESCE(valor_unitario, 0)), 0) INTO v_soma
      FROM orcamento_linhas WHERE orcamento_id = p_orc;
  END IF;
  UPDATE orcamentos
     SET valor = GREATEST(0, ROUND(v_soma - CASE WHEN v_tipo = 'percentual'
                                                 THEN v_soma * COALESCE(v_desc, 0) / 100
                                                 ELSE COALESCE(v_desc, 0) END, 2))
   WHERE id = p_orc;
END $$;
