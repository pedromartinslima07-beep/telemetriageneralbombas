const path = require("path");
const { pool } = require("../db");
const { getConfigBool } = require("./config.service");

const APRESENTACAO = Object.freeze({
  arquivo: path.join(__dirname, "../../materiais/whatsapp/apresentacao-monitoramento-general.pdf"),
  nome: "Apresentacao-Monitoramento-General.pdf",
  legenda: "Conheça o monitoramento de água da General Bombas.",
});
const TRANSCRICAO = "Apresentação do monitoramento General Bombas — PDF";
const livre = c => c && ["aberta", "em_atendimento"].includes(c.status) && !c.assumida_por_id
  && !c.aguardando_atendente && (!c.ia_pausada_ate || new Date(c.ia_pausada_ate).getTime() <= Date.now());

async function enviarApresentacaoEEncaminhar({ conversa_id }) {
  // Telefone e conta sempre vêm da conversa, nunca dos argumentos da IA.
  const r = await pool.query(
    `SELECT cv.id, cv.status, cv.assumida_por_id, cv.aguardando_atendente, cv.ia_pausada_ate,
            cv.phone_number_id, cw.telefone
       FROM conversas_whatsapp cv JOIN clientes_whatsapp cw ON cw.id = cv.cliente_whatsapp_id
      WHERE cv.id = $1`, [conversa_id]);
  const c = r.rows[0];
  if (!c?.telefone) return { erro: "Conversa indisponível para enviar a apresentação." };
  if (!livre(c) || !(await getConfigBool("ia.enabled", true))) return { cancelado: true };
  const antesDeEnviar = async () => {
    const atual = await pool.query(`SELECT status, assumida_por_id, aguardando_atendente, ia_pausada_ate
      FROM conversas_whatsapp WHERE id = $1`, [conversa_id]);
    return livre(atual.rows[0]) && await getConfigBool("ia.enabled", true);
  };
  // Se o anexo saiu e somente a transferência falhou, a repetição transfere
  // sem mandar o mesmo PDF de novo. Falha real registrada permite nova tentativa.
  const anterior = await pool.query(`SELECT id FROM mensagens_whatsapp
    WHERE conversa_id = $1 AND direcao = 'saida' AND tipo = 'document' AND conteudo = $2
      AND status_envio IN ('enviada', 'entregue', 'lida') LIMIT 1`, [conversa_id, TRANSCRICAO]);
  let envio = { ok: anterior.rows.length > 0 };
  if (!envio.ok) {
    const { enviarDocumentoEGravar } = require("./whatsapp-envio.service");
    try {
      envio = await enviarDocumentoEGravar(conversa_id, c.telefone,
        { ...APRESENTACAO, antesDeEnviar }, TRANSCRICAO, c.phone_number_id);
    } catch (err) {
      console.error(`[whatsapp] apresentação da conversa ${conversa_id}: não foi possível confirmar o envio`, err.message);
      envio = { ok: false };
    }
    if (envio.cancelado) return { cancelado: true };
  }
  const encaminhada = await pool.query(
    `UPDATE conversas_whatsapp SET aguardando_atendente = TRUE, estado_conversa = 'escalado',
        pendente_acao = NULL, ia_sem_avanco = 0
      WHERE id = $1 AND status IN ('aberta', 'em_atendimento') AND assumida_por_id IS NULL
        AND NOT aguardando_atendente AND (ia_pausada_ate IS NULL OR ia_pausada_ate <= NOW()) RETURNING id`, [conversa_id]);
  if (!encaminhada.rows.length) return { cancelado: true };
  return {
    ok: true, apresentacao_enviada: envio.ok,
    resposta: envio.ok
      ? "Enviei a apresentação do monitoramento. Seu contato entrou na fila da equipe para uma pessoa continuar o atendimento por aqui."
      : "Não consegui confirmar o envio da apresentação. Seu contato entrou na fila da equipe para uma pessoa continuar o atendimento por aqui.",
    motivo_escalacao: envio.ok
      ? "Interesse em telemetria — apresentação enviada; continuar atendimento comercial."
      : "Interesse em telemetria — envio da apresentação não confirmado; conferir o histórico e continuar atendimento.",
  };
}

module.exports = { APRESENTACAO, TRANSCRICAO, enviarApresentacaoEEncaminhar };
