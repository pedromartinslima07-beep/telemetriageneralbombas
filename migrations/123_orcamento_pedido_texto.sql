-- Migration 123 — O pedido do operador em coluna própria (09/12/2026)
--
-- O texto que o operador escreve ao pedir orçamento (origem 'operador',
-- migration 116) ia só para `constatacao` — o mesmo campo que quem orça
-- reescreve para o cliente. Reescrever apagava o pedido original sem volta
-- (aconteceu com um pedido em 09/12/2026). O do técnico nunca teve isso: mora
-- na O.S. e o orçamento só lê.
--
--   pedido_texto   o que o operador escreveu ao pedir. Gravado uma vez pelo
--                  POST /operador/orcamentos/pedir e NUNCA editado pelo admin.
--                  A constatação continua livre para reescrever.
--
-- Backfill: só os pedidos do operador ainda em RASCUNHO, onde a constatação
-- tende a ser o texto dele. O que já foi enviado ao cliente tem a constatação
-- reescrita para o cliente — copiar seria chamar de "pedido" o texto do
-- escritório; ficam nulos.
--
-- Idempotente. ⚠️ O código lê a coluna nova: rodar em PRODUÇÃO ANTES do push.

ALTER TABLE orcamentos
  ADD COLUMN IF NOT EXISTS pedido_texto TEXT;

UPDATE orcamentos
   SET pedido_texto = constatacao
 WHERE origem = 'operador'
   AND status = 'rascunho'
   AND pedido_texto IS NULL
   AND constatacao IS NOT NULL;
