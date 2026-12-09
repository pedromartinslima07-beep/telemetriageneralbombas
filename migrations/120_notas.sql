-- Migration 120 — A nota fiscal vira uma coisa própria (07/12/2026)
--
-- Até aqui não existia "nota" no banco: a nota fiscal era um punhado de
-- colunas em `orcamentos` (nota_tipo, nota_status, nota_numero, nota_rascunho,
-- nota_emails, nota_conta_corrente, boleto_*, omie_*_codigo) e os boletos em
-- `orcamento_boletos`. Quando veio a nota sem orçamento (113), ela não tinha
-- onde morar e nasceu como um orçamento falso: `origem = 'nota'`, NT-…, já
-- APROVADO. Toda consulta que perguntava "o que está aprovado?" levava a nota
-- junto, e cada tela tinha de lembrar de excluir `origem = 'nota'`. A lista
-- de Aprovados do técnico esqueceu, e o NT-000354/355/356 apareceu lá como
-- "Pode executar" (07/12/2026). Pedro: "nota é nota, orçamento é orçamento".
--
-- O que muda:
--   · `notas` — a nota. `orcamento_id` é opcional (UNIQUE: uma nota por
--     orçamento, a regra de 17/11/2026). Sem orçamento, `numero` = NT-… e os
--     itens moram em `nota_linhas`.
--   · `nota_boletos` — o que era `orcamento_boletos`, ligado à nota.
--   · `cobranca_avisos`, `omie_receber_atrasados`, `omie_receber_avencer`
--     ganham `nota_id` (o título do Omie nasceu desta nota).
--   · Os orçamentos falsos (`origem = 'nota'`) viram notas e são apagados.
--
-- ⚠️ `omie_integracao` É O CÓDIGO QUE JÁ FOI PARA O OMIE. A OS / o pedido de
-- cada nota emitida foi criado com `ORC-<id do orçamento>` (cCodIntOS /
-- codigo_pedido_integracao) e é por ele que a retomada acha o documento. A
-- nota que veio de um orçamento falso continua `ORC-<id antigo>`, mesmo com o
-- orçamento apagado: trocar o código perderia o vínculo com o que está lá.
-- Nota nova sem orçamento usa o próprio NT-….
--
-- As colunas antigas de `orcamentos` e `orcamento_boletos` saem na 121,
-- DEPOIS do deploy (o código no ar até lá ainda as lê). Não emitir nota entre
-- esta migration e o deploy: o que o código antigo gravar não vem para cá.
--
-- Idempotente: roda de novo sem duplicar (ON CONFLICT / IF NOT EXISTS), e a
-- cópia só acontece enquanto as colunas antigas existirem.

BEGIN;

CREATE TABLE IF NOT EXISTS notas (
  id                   SERIAL PRIMARY KEY,
  numero               VARCHAR(20) UNIQUE,          -- NT-… (só sem orçamento)
  orcamento_id         INTEGER UNIQUE REFERENCES orcamentos(id) ON DELETE CASCADE,
  condominio_id        INTEGER REFERENCES condominios(id) ON DELETE SET NULL,
  omie_integracao      VARCHAR(30) NOT NULL UNIQUE, -- ORC-<orçamento> ou NT-…
  tipo                 VARCHAR(5)  CHECK (tipo IS NULL OR tipo IN ('nfse', 'nfe')),
  status               VARCHAR(15) CHECK (status IS NULL OR status IN ('processando', 'emitida', 'erro', 'cancelada')),
  numero_nf            VARCHAR(20),                 -- o número fiscal (nNfse / nNF)
  url                  TEXT,
  valor                NUMERIC(12,2),
  erro                 TEXT,
  solicitada_em        TIMESTAMPTZ,
  emitida_em           TIMESTAMPTZ,
  emitida_por          INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  conta_corrente       BIGINT,
  emails               TEXT,
  rascunho             JSONB,
  boleto_status        VARCHAR(20),
  boleto_erro          TEXT,
  boleto_atualizado_em TIMESTAMPTZ,
  omie_os_codigo       BIGINT,
  omie_pedido_codigo   BIGINT,
  omie_nf_codigo       BIGINT,
  criado_por           INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- A nota sem orçamento precisa do prédio; a do orçamento usa o dele.
  CONSTRAINT notas_dono_check CHECK (orcamento_id IS NOT NULL OR condominio_id IS NOT NULL OR numero IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_notas_condominio ON notas(condominio_id);
CREATE INDEX IF NOT EXISTS idx_notas_status ON notas(status);

CREATE TABLE IF NOT EXISTS nota_linhas (
  id                  SERIAL PRIMARY KEY,
  nota_id             INTEGER NOT NULL REFERENCES notas(id) ON DELETE CASCADE,
  descricao           TEXT NOT NULL,
  ficha_tecnica       TEXT,
  quantidade          INTEGER NOT NULL DEFAULT 1 CHECK (quantidade > 0),
  valor_unitario      NUMERIC(10,2) CHECK (valor_unitario IS NULL OR valor_unitario >= 0),
  natureza            VARCHAR(10) CHECK (natureza IS NULL OR natureza IN ('servico', 'peca')),
  omie_produto_codigo BIGINT,
  criado_em           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_nota_linhas_nota ON nota_linhas(nota_id);

CREATE TABLE IF NOT EXISTS nota_boletos (
  omie_titulo    BIGINT PRIMARY KEY,                -- codigo_lancamento_omie
  nota_id        INTEGER NOT NULL REFERENCES notas(id) ON DELETE CASCADE,
  parcela        VARCHAR(20),
  vencimento     DATE,
  valor          NUMERIC(12,2),
  conta_corrente BIGINT,
  nosso_numero   VARCHAR(40),
  gerado         BOOLEAN NOT NULL DEFAULT FALSE,
  erro           TEXT,
  gerado_em      TIMESTAMPTZ,
  atualizado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_nota_boletos_nota ON nota_boletos(nota_id);

ALTER TABLE cobranca_avisos        ADD COLUMN IF NOT EXISTS nota_id INTEGER;
ALTER TABLE omie_receber_atrasados ADD COLUMN IF NOT EXISTS nota_id INTEGER;
ALTER TABLE omie_receber_avencer   ADD COLUMN IF NOT EXISTS nota_id INTEGER;

-- ── A cópia (só enquanto as colunas antigas existem) ────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'orcamentos' AND column_name = 'nota_status') THEN
    RAISE NOTICE '120: colunas nota_* já saíram de orcamentos — nada a copiar.';
    RETURN;
  END IF;

  -- 1. Nota de orçamento: todo orçamento de verdade com qualquer rastro de nota.
  EXECUTE $q$
    INSERT INTO notas (orcamento_id, omie_integracao, tipo, status, numero_nf, url, valor, erro,
                       solicitada_em, emitida_em, emitida_por, conta_corrente, emails, rascunho,
                       boleto_status, boleto_erro, boleto_atualizado_em,
                       omie_os_codigo, omie_pedido_codigo, omie_nf_codigo, criado_por, criado_em)
    SELECT o.id, 'ORC-' || o.id, o.nota_tipo, o.nota_status, o.nota_numero, o.nota_url, o.nota_valor, o.nota_erro,
           o.nota_solicitada_em, o.nota_emitida_em, o.nota_emitida_por, o.nota_conta_corrente, o.nota_emails, o.nota_rascunho,
           o.boleto_status, o.boleto_erro, o.boleto_atualizado_em,
           o.omie_os_codigo, o.omie_pedido_codigo, o.omie_nf_codigo, o.nota_emitida_por,
           COALESCE(o.nota_solicitada_em, (o.nota_rascunho->>'salvo_em')::timestamptz, NOW())
      FROM orcamentos o
     WHERE o.origem IS DISTINCT FROM 'nota'
       AND (o.nota_status IS NOT NULL OR o.nota_rascunho IS NOT NULL OR o.boleto_status IS NOT NULL
            OR o.omie_os_codigo IS NOT NULL OR o.omie_pedido_codigo IS NOT NULL
            OR EXISTS (SELECT 1 FROM orcamento_boletos b WHERE b.orcamento_id = o.id))
    ON CONFLICT DO NOTHING
  $q$;

  -- 2. Nota sem orçamento: o orçamento falso vira nota, com o mesmo NT-….
  EXECUTE $q$
    INSERT INTO notas (numero, condominio_id, omie_integracao, tipo, status, numero_nf, url, valor, erro,
                       solicitada_em, emitida_em, emitida_por, conta_corrente, emails, rascunho,
                       boleto_status, boleto_erro, boleto_atualizado_em,
                       omie_os_codigo, omie_pedido_codigo, omie_nf_codigo, criado_por, criado_em)
    SELECT o.numero, o.condominio_id, 'ORC-' || o.id, o.nota_tipo, o.nota_status, o.nota_numero, o.nota_url, o.nota_valor, o.nota_erro,
           o.nota_solicitada_em, o.nota_emitida_em, o.nota_emitida_por, o.nota_conta_corrente, o.nota_emails, o.nota_rascunho,
           o.boleto_status, o.boleto_erro, o.boleto_atualizado_em,
           o.omie_os_codigo, o.omie_pedido_codigo, o.omie_nf_codigo, o.criado_por, o.criado_em
      FROM orcamentos o
     WHERE o.origem = 'nota'
    ON CONFLICT DO NOTHING
  $q$;

  -- 2b. Os itens dela (só se a nota ainda não tem nenhum: rodar de novo não duplica).
  EXECUTE $q$
    INSERT INTO nota_linhas (nota_id, descricao, ficha_tecnica, quantidade, valor_unitario, natureza, omie_produto_codigo, criado_em)
    SELECT n.id, l.descricao, l.ficha_tecnica, l.quantidade, l.valor_unitario, l.natureza, l.omie_produto_codigo, l.criado_em
      FROM orcamento_linhas l
      JOIN orcamentos o ON o.id = l.orcamento_id AND o.origem = 'nota'
      JOIN notas n ON n.omie_integracao = 'ORC-' || o.id
     WHERE NOT EXISTS (SELECT 1 FROM nota_linhas x WHERE x.nota_id = n.id)
     ORDER BY l.id
  $q$;

  -- 3. Os boletos.
  EXECUTE $q$
    INSERT INTO nota_boletos (omie_titulo, nota_id, parcela, vencimento, valor, conta_corrente, nosso_numero, gerado, erro, gerado_em, atualizado_em)
    SELECT b.omie_titulo, n.id, b.parcela, b.vencimento, b.valor, b.conta_corrente, b.nosso_numero, b.gerado, b.erro, b.gerado_em, b.atualizado_em
      FROM orcamento_boletos b
      JOIN notas n ON n.omie_integracao = 'ORC-' || b.orcamento_id
    ON CONFLICT (omie_titulo) DO NOTHING
  $q$;

  -- 4. Cobrança: o título aponta para a nota. O que vinha de orçamento falso
  --    perde o orcamento_id (o orçamento deixa de existir) e vira origem 'nota'.
  EXECUTE $q$
    UPDATE cobranca_avisos a
       SET nota_id = n.id,
           orcamento_id = n.orcamento_id,
           origem = CASE WHEN n.orcamento_id IS NULL THEN 'nota' ELSE a.origem END
      FROM notas n
     WHERE a.origem = 'orcamento' AND a.orcamento_id IS NOT NULL AND a.nota_id IS NULL
       AND n.omie_integracao = 'ORC-' || a.orcamento_id
  $q$;
  -- As cópias de títulos são refeitas inteiras a cada hora; basta limpar o
  -- que apontaria para orçamento falso até a próxima volta.
  EXECUTE $q$
    UPDATE omie_receber_atrasados t SET nota_id = n.id, orcamento_id = n.orcamento_id,
           origem = CASE WHEN n.orcamento_id IS NULL THEN 'nota' ELSE t.origem END
      FROM notas n WHERE t.origem = 'orcamento' AND t.orcamento_id IS NOT NULL AND t.nota_id IS NULL
       AND n.omie_integracao = 'ORC-' || t.orcamento_id
  $q$;
  EXECUTE $q$
    UPDATE omie_receber_avencer t SET nota_id = n.id, orcamento_id = n.orcamento_id,
           origem = CASE WHEN n.orcamento_id IS NULL THEN 'nota' ELSE t.origem END
      FROM notas n WHERE t.origem = 'orcamento' AND t.orcamento_id IS NOT NULL AND t.nota_id IS NULL
       AND n.omie_integracao = 'ORC-' || t.orcamento_id
  $q$;

  -- 5. O orçamento falso some. Itens, boletos, fotos e lembretes dele vão
  --    junto (CASCADE); chamado e movimentação de equipamento ficam (SET NULL).
  EXECUTE $q$ DELETE FROM orcamentos WHERE origem = 'nota' $q$;
END $$;

-- O NT- continua saindo da mesma sequência do OR-: nunca repete número.

COMMIT;
