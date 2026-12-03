// Mandar uma mensagem de texto a um contato E gravar o que aconteceu com ela.
//
// ⚠️ EXISTE PORQUE O ENVIO ERA GRAVADO SEM SABER SE SAIU (até 03/12/2026).
// O controller, a central e o job gravavam a mensagem como saída e chamavam
// `enviarMensagem`, que não rejeita por erro HTTP — e ninguém olhava o `ok`.
// Resposta da central a quem não escreve há mais de 24h (a Meta recusa, erro
// 131047) aparecia na tela como enviada.
//
// Agora toda saída de texto do bot e da central passa por aqui: grava com
// `status_envio` 'enviada' (com o id da Meta em `evolution_message_id`, que o
// webhook de status usa para marcar entregue/lida/falhou) ou 'falhou' (com o
// motivo em `erro_envio`). Migration 118.
//
// `evolution.service` é lido na hora da chamada (não no require): os testes
// trocam `enviarMensagem` por uma Meta falsa.
const { pool } = require("../db");

const MSG_FORA_DA_JANELA =
  "Fora da janela de 24 horas: o cliente não escreve há mais de 24h, e a Meta só aceita mensagem por modelo aprovado.";

function _lerResposta(r) {
  let json = null;
  try { json = typeof r?.data === "string" ? JSON.parse(r.data) : r?.data || null; } catch (_) {}
  const wamid = json?.messages?.[0]?.id || null;
  const err = json?.error || null;
  return { wamid, codigo: err?.code ?? null, detalhe: err?.error_data?.details || err?.message || null };
}

// Texto curto e legível do motivo da falha (vai para a tela e para o banco).
function motivoFalha(r) {
  if (r?.configurado === false) return "WhatsApp não configurado para este número";
  if (r?.excecao) return `Sem resposta da Meta (${r.excecao})`;
  const { codigo, detalhe } = _lerResposta(r);
  if (Number(codigo) === 131047) return MSG_FORA_DA_JANELA;
  return detalhe ? `Meta recusou: ${detalhe}` : `Meta recusou (HTTP ${r?.http ?? "?"})`;
}

/**
 * Envia e grava na conversa. Nunca lança por falha de envio.
 * @returns {{ ok: boolean, erro: string|null, mensagem: object }}
 */
async function enviarEGravar(conversaId, telefone, texto, phoneNumberId = null) {
  const { enviarMensagem } = require("./evolution.service");
  return _enviarEGravar(conversaId, texto, () => enviarMensagem(telefone, texto, phoneNumberId));
}

// A central e o histórico recebem uma transcrição legível das opções. O
// formato entregue ao WhatsApp é interativo; o recibo usa a mesma trilha.
async function enviarInterativoEGravar(conversaId, telefone, interactive, transcricao, phoneNumberId = null) {
  const { enviarInterativo } = require("./evolution.service");
  return _enviarEGravar(conversaId, transcricao, () => enviarInterativo(telefone, interactive, phoneNumberId));
}

async function enviarDocumentoEGravar(conversaId, telefone, documento, transcricao, phoneNumberId = null) {
  const { enviarDocumento } = require("./evolution.service");
  return _enviarEGravar(conversaId, transcricao, () => enviarDocumento(telefone, documento, phoneNumberId), "document");
}

async function _enviarEGravar(conversaId, texto, enviar, tipo = "text") {
  let r;
  try {
    r = await enviar();
  } catch (err) {
    r = { ok: false, excecao: err.message };
  }
  if (r?.cancelado) return { ok: false, cancelado: true, erro: null, mensagem: null };
  const recibo = _lerResposta(r);
  const semReciboDocumento = !!r?.ok && tipo === "document" && !recibo.wamid;
  const ok = !!r?.ok && !semReciboDocumento;
  const erro = ok ? null : semReciboDocumento ? "Meta não confirmou o identificador do envio do documento" : motivoFalha(r);
  const wamid = ok ? recibo.wamid : null;
  const ins = await pool.query(
    `INSERT INTO mensagens_whatsapp
       (conversa_id, direcao, tipo, conteudo, evolution_message_id, status_envio, status_em, erro_envio)
     VALUES ($1, 'saida', $6, $2, $3, $4, NOW(), $5)
     ON CONFLICT (evolution_message_id) DO NOTHING
     RETURNING id, direcao, conteudo, tipo, criado_em, status_envio, erro_envio, origem`,
    [conversaId, texto, wamid, ok ? "enviada" : "falhou", erro, tipo]
  );
  if (!ok) console.warn(`[whatsapp] envio falhou na conversa ${conversaId}: ${erro}`);
  const { codigo } = _lerResposta(r);
  return { ok, erro, mensagem: ins.rows[0] || null,
    podeTentarTexto: !ok && r?.http === 400 && [100, 131008, 131009, 131051].includes(Number(codigo)) };
}

// Status que a Meta manda pelo webhook (value.statuses[]). Só avança
// (enviada → entregue → lida); 'falhou' vale sempre. Casado pelo id da Meta.
const STATUS_META = { sent: "enviada", delivered: "entregue", read: "lida", failed: "falhou" };

async function registrarStatus({ id, status, erro }) {
  const novo = STATUS_META[status];
  if (!id || !novo) return 0;
  const r = await pool.query(
    `UPDATE mensagens_whatsapp
        SET status_envio = $2::varchar, status_em = NOW(),
            erro_envio = CASE WHEN $2::varchar = 'falhou' THEN $3::text ELSE erro_envio END
      WHERE evolution_message_id = $1
        AND direcao = 'saida'
        AND ($2::varchar = 'falhou'
             OR COALESCE(status_envio, '') <> 'falhou'
                AND (CASE status_envio WHEN 'enviada' THEN 1 WHEN 'entregue' THEN 2 WHEN 'lida' THEN 3 ELSE 0 END)
                  < (CASE $2::varchar WHEN 'enviada' THEN 1 WHEN 'entregue' THEN 2 WHEN 'lida' THEN 3 ELSE 0 END))`,
    [String(id), novo, erro || null]
  );
  return r.rowCount;
}

module.exports = { enviarEGravar, enviarInterativoEGravar, enviarDocumentoEGravar, registrarStatus, motivoFalha, MSG_FORA_DA_JANELA };
