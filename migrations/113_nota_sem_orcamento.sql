-- 113 — Nota sem orçamento (30/11/2026)
--
-- Pedido do Pedro: "sinto falta de conseguir fazer uma nota que não tem
-- orçamento" — serviço ou peça, ligada só ao condomínio.
--
-- Toda a emissão (NFS-e ou DANFE, impostos, parcelas, boleto, e-mail do Omie)
-- mora na página da nota, que lê as linhas de um `orcamentos`. Em vez de uma
-- segunda estrutura de nota (reescrever a emissão inteira, e a primeira nota
-- real sairia de código novo), a nota sem orçamento é um `orcamentos` com
-- `origem = 'nota'`: nasce APROVADO, numerado NT-…, não aparece na lista de
-- Orçamentos nem para o cliente (cliente.routes exclui), e usa o mesmo editor
-- de itens (Peça/Serviço e o produto do Omie) e a mesma página da nota.
--
-- Só o CHECK da origem muda (cabe em VARCHAR(10)). Idempotente.
-- ⚠️ O código grava origem 'nota': rodar em PRODUÇÃO ANTES do push.

ALTER TABLE orcamentos DROP CONSTRAINT IF EXISTS orcamentos_origem_check;
ALTER TABLE orcamentos
  ADD CONSTRAINT orcamentos_origem_check
  CHECK (origem IN ('admin', 'ia', 'os', 'bancada', 'nota'));
