const { pool } = require("../db");
const { getConfigInt } = require("../services/config.service");
const { enviarEGravar } = require("../services/whatsapp-envio.service");

const INTERVALO_MS = 15 * 60 * 1000; // verifica a cada 15 minutos

const MSG_AVALIACAO =
  "Seu atendimento foi encerrado automaticamente por inatividade.\n\n" +
  "Como você avalia o atendimento que recebeu?\n\n" +
  "1 — Ótimo\n2 — Bom\n3 — Regular\n4 — Ruim\n\n" +
  "Responda apenas com o número.";

let _lastRun = null;
let _lastResult = null;

async function jobFecharConversasInativas() {
  const horas = await getConfigInt("whatsapp.sessao_timeout_horas", 8);
  const horasEscalada = await getConfigInt("whatsapp.escalacao_max_horas", 48);

  // Só fecha conversas onde nenhum humano assumiu.
  // Só pede avaliação quando a IA respondeu pelo menos uma vez (direcao='saida').
  //
  // ⚠️ A ESCALADA (esperando atendente, ninguém assumiu) NÃO fecha com as 8 h
  // da sessão: ela espera alguém da equipe, que foi avisado por e-mail. Só
  // depois de `whatsapp.escalacao_max_horas` (padrão 48) ela sai da fila — e
  // SEM pedir avaliação. Até 03/12/2026 fechava em 8 h e mandava ao cliente
  // que pediu uma pessoa: "avalie o atendimento".
  const r = await pool.query(
    `UPDATE conversas_whatsapp cw
        SET status             = 'fechada',
            fechado_em         = NOW(),
            estado_conversa    = 'finalizado',
            aguardando_avaliacao = NOT cw.aguardando_atendente AND EXISTS (
              SELECT 1 FROM mensagens_whatsapp
              WHERE conversa_id = cw.id AND direcao = 'saida'
            )
      WHERE cw.status IN ('aberta', 'em_atendimento')
        AND cw.assumida_por_id IS NULL
        AND COALESCE(
          (SELECT MAX(m.criado_em) FROM mensagens_whatsapp m WHERE m.conversa_id = cw.id),
          cw.criado_em
        ) < NOW() - make_interval(hours => CASE WHEN cw.aguardando_atendente THEN $2::int ELSE $1::int END)
      RETURNING cw.id, cw.cliente_whatsapp_id, cw.aguardando_avaliacao, cw.phone_number_id`,
    [horas, horasEscalada]
  );

  if (r.rowCount === 0) return { fechadas: 0, avaliacoes_enviadas: 0, timeout_horas: horas };

  // Envia mensagem de avaliação para cada conversa onde a IA respondeu
  let avaliacoes = 0;
  for (const row of r.rows) {
    if (!row.aguardando_avaliacao) continue;
    try {
      const cRes = await pool.query(
        `SELECT telefone FROM clientes_whatsapp WHERE id = $1`,
        [row.cliente_whatsapp_id]
      );
      const telefone = cRes.rows[0]?.telefone;
      if (telefone) {
        // Gravado na conversa, com o resultado do envio. Só conta o que a
        // Meta aceitou (antes contava tudo e não gravava nada).
        const env = await enviarEGravar(row.id, telefone, MSG_AVALIACAO, row.phone_number_id);
        if (env.ok) avaliacoes++;
        else await pool.query(`UPDATE conversas_whatsapp SET aguardando_avaliacao = FALSE WHERE id = $1`, [row.id]);
      }
    } catch (err) {
      console.error(`[conversas-timeout] avaliação da conversa ${row.id}:`, err.message);
    }
  }

  return { fechadas: r.rowCount, avaliacoes_enviadas: avaliacoes, timeout_horas: horas };
}

async function _tick() {
  try {
    _lastRun = new Date().toISOString();
    _lastResult = await jobFecharConversasInativas();
    if (_lastResult.fechadas > 0) {
      console.log(
        `[conversas-timeout] ${_lastResult.fechadas} conversa(s) fechada(s) por inatividade` +
        ` (>${_lastResult.timeout_horas}h), ${_lastResult.avaliacoes_enviadas} avaliação(ões) enviada(s)`
      );
    }
  } catch (err) {
    console.error("[conversas-timeout] erro:", err.message);
    _lastResult = { erro: err.message };
  }
  setTimeout(_tick, INTERVALO_MS);
}

function startConversasTimeoutScheduler() {
  setTimeout(_tick, 25 * 60 * 1000);
  console.log("[conversas-timeout] agendado (primeira execução em 25min, depois a cada 15min)");
}

function getConversasTimeoutJobStatus() {
  return { lastRun: _lastRun, lastResult: _lastResult };
}

module.exports = { startConversasTimeoutScheduler, getConversasTimeoutJobStatus, jobFecharConversasInativas };
