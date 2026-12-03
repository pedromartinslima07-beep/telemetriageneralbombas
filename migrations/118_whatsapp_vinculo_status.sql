-- Migration 118 — WhatsApp: condomínio informado (a confirmar) e status de envio
--
-- 1. clientes_whatsapp.condominio_informado_id
--    O condomínio que o CONTATO DISSE ser o dele, achado pela IA. Não libera
--    nada: telemetria, chamados e técnico só saem para o `condominio_id`, que
--    agora só a equipe preenche (Vincular / Confirmar na central). Até
--    03/12/2026 a IA gravava direto em `condominio_id`: bastava escrever "sou
--    do condomínio X" para receber os dados dele.
--
-- 2. mensagens_whatsapp.status_envio / status_em / erro_envio
--    O que a Meta disse da mensagem de saída: 'enviada' (aceita), 'entregue',
--    'lida', 'falhou'. Vem da resposta do envio e depois do webhook
--    (value.statuses[]), casado pelo id da Meta em `evolution_message_id`.
--    NULL = mensagem antiga, de entrada, ou do celular. Até aqui a falha (ex.:
--    fora da janela de 24h, erro 131047) não ficava em lugar nenhum e a central
--    mostrava a mensagem como enviada.
--
-- Idempotente.

BEGIN;

ALTER TABLE clientes_whatsapp
  ADD COLUMN IF NOT EXISTS condominio_informado_id INTEGER REFERENCES condominios(id) ON DELETE SET NULL;

ALTER TABLE mensagens_whatsapp
  ADD COLUMN IF NOT EXISTS status_envio VARCHAR(12),
  ADD COLUMN IF NOT EXISTS status_em    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS erro_envio   TEXT;

-- A lista da central ordena pela última mensagem de cada conversa.
CREATE INDEX IF NOT EXISTS idx_mensagens_wpp_conversa_criado
  ON mensagens_whatsapp (conversa_id, criado_em DESC);

COMMIT;
