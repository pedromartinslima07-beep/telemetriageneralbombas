const crypto = require("crypto");
const { pool } = require("../db");
const { processarComIA, _executarCriarOrcamento, _buscarTelemetria, _resumirTelemetria } = require("../services/ia.service");
const { getConfigInt, getConfigBool } = require("../services/config.service");
const { registrarCriacao } = require("../services/chamado-historico.service");
const { enviarEGravar, registrarStatus, MSG_FORA_DA_JANELA } = require("../services/whatsapp-envio.service");
const { lerInterativa, tratarMenu, esperaAgruparMs } = require("../services/whatsapp-menu.service");

// Sim / não à ação pendente: regra em whatsapp-aceite.service.js (aceite
// inequívoco, recusa primeiro). As duas regex soltas que moravam aqui abriam
// o chamado com "não, pode deixar" e "não quero".
const { classificarResposta } = require("../services/whatsapp-aceite.service");

// O que o cliente lê quando a IA falha (tempo esgotado, erro, resposta vazia).
const MSG_FALHA_IA = "Desculpe, tive um problema para responder agora. Pode repetir sua mensagem em instantes? Se for urgente, ligue para (11) 2038-8679.";
const MSG_FALHA_ACAO = "Não consegui confirmar o registro agora. Tente novamente; se for urgente, ligue para (11) 2038-8679.";

// Despedida quando a conversa passa para um atendente (anti-loop, ou a IA
// escalou sem escrever nada).
const MSG_ESCALACAO = "Vou encaminhar você para um de nossos atendentes para que possam te ajudar melhor.";

// Áudio, foto, documento… com a IA atendendo: ela só lê texto. Até 03/12/2026
// o cliente que mandava áudio ficava sem resposta nenhuma.
const MSG_SO_TEXTO = "Recebi sua mensagem, mas por aqui ainda só consigo ler texto. Pode escrever o que precisa? Se preferir, peça para falar com um atendente.";

// Só agradecimentos/encerramentos conhecidos podem ficar sem resposta.
// Uma palavra também pode ser uma demanda urgente: "socorro", "vazamento".
const _RE_ENCERRAMENTO = /^(?:ok|obrigad[oa]|valeu|tchau|👍)[.!\s]*$/i;

// ─── Fila por conversa + agrupar mensagens seguidas (03/12/2026) ────────────
// O webhook dispara cada mensagem em paralelo. Três mensagens rápidas ("oi" /
// "a bomba parou" / "desde ontem") recebiam três respostas da IA, e dois
// "sim" seguidos podiam abrir dois chamados (a checagem de duplicata não
// trava nada). Agora:
//   - a mensagem é GRAVADA na hora (fora da fila);
//   - a resposta roda numa fila por conversa, uma de cada vez;
//   - antes de chamar a IA, espera `whatsapp.agrupar_segundos` (padrão 4) e,
//     se chegou outra mensagem do cliente nesse meio tempo, deixa para ela —
//     que responde vendo todas.
// ⚠️ A fila é do processo: vale com UMA instância do serviço no Railway.
const _filas = new Map();
function _naFila(conversaId, tarefa) {
  const anterior = _filas.get(conversaId) || Promise.resolve();
  const atual = anterior.then(tarefa, tarefa);
  const fim = atual.catch(() => {}).finally(() => { if (_filas.get(conversaId) === fim) _filas.delete(conversaId); });
  _filas.set(conversaId, fim);
  return atual;
}
let _esperaTesteMs = null;
// Só para teste: espera fixa (0 = não agrupa).
function _definirEsperaParaTeste(ms) { _esperaTesteMs = ms; }
// Com o texto, a espera encurta para o que é escolha do menu (ver
// `esperaAgruparMs`): clique numa opção responde na hora, "oi" e "1" em até 2 s.
async function _esperarAgrupar(conteudo = null) {
  let ms = _esperaTesteMs ?? (await getConfigInt("whatsapp.agrupar_segundos", 4)) * 1000;
  if (conteudo != null) ms = esperaAgruparMs(conteudo, ms);
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}
async function _chegouOutra(conversaId, mensagemId) {
  const r = await pool.query(
    `SELECT 1 FROM mensagens_whatsapp WHERE conversa_id = $1 AND direcao = 'entrada' AND id > $2 LIMIT 1`,
    [conversaId, mensagemId]
  );
  return r.rows.length > 0;
}

// ─── Aviso à equipe quando a conversa vai para um atendente ─────────────────
// Melhor esforço: e-mail que falha não pode derrubar a conversa. Lido na hora
// (não no require): os testes trocam a função.
async function _avisarEscalacao(conversaId, motivo) {
  try {
    const r = await pool.query(
      `SELECT cw.nome, cw.telefone, COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio,
              (SELECT conteudo FROM mensagens_whatsapp m
                WHERE m.conversa_id = cv.id AND m.direcao = 'entrada' AND m.conteudo IS NOT NULL
                ORDER BY m.criado_em DESC, m.id DESC LIMIT 1) AS ultima
         FROM conversas_whatsapp cv
         JOIN clientes_whatsapp cw ON cw.id = cv.cliente_whatsapp_id
         LEFT JOIN condominios c ON c.id = cw.condominio_id
        WHERE cv.id = $1`,
      [conversaId]
    );
    const d = r.rows[0] || {};
    await require("../services/email").sendEscalacaoWhatsapp({
      conversaId, contato: d.nome, telefone: d.telefone, condominio: d.condominio,
      ultimaMensagem: d.ultima, motivo,
    });
  } catch (err) {
    console.error(`[whatsapp] aviso de escalação da conversa ${conversaId} falhou:`, err.message);
  }
}

// Executa a ação pendente quando o cliente confirma (backend como juiz final — P3)
// `pnid`: o número da empresa por onde a conversa acontece (a resposta sai por ele).
async function _executarAcaoPendente(conversaId, pendente, telefone, pnid = null) {
  const { tipo, params } = pendente;

  if (tipo === "abrir_chamado") {
    const { condominio_id, titulo, descricao, prioridade, categoria } = params;

    // Guard anti-duplicata: se já existe chamado aberto nesta conversa, não cria outro.
    const dup = await pool.query(
      `SELECT id FROM chamados WHERE conversa_id = $1 AND status NOT IN ('fechado', 'cancelado') LIMIT 1`,
      [conversaId]
    );
    if (dup.rows.length) {
      await pool.query(
        `UPDATE conversas_whatsapp SET pendente_acao = NULL, estado_conversa = 'chamado_aberto' WHERE id = $1`,
        [conversaId]
      );
      console.log(`[whatsapp] duplicata bloqueada: chamado ${dup.rows[0].id} já existe para conversa ${conversaId}`);
      await enviarEGravar(conversaId, telefone, `Já existe um chamado aberto nesta conversa. Número: CH-${String(dup.rows[0].id).padStart(4, "0")}.`, pnid);
      return;
    }

    let descricaoFinal = descricao;
    if (condominio_id) {
      try {
        const tel = await _buscarTelemetria({ condominio_id });
        if (tel.length) {
          const linhas = tel.map(t => `• ${_resumirTelemetria(t)}`);
          descricaoFinal += `\n\n📊 Últimas leituras disponíveis na abertura:\n${linhas.join("\n")}`;
        }
      } catch (_) {}
    }

    const r = await pool.query(
      `INSERT INTO chamados (conversa_id, condominio_id, titulo, descricao, prioridade, categoria)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [conversaId, condominio_id || null, titulo, descricaoFinal, prioridade, categoria || "outro"]
    );
    registrarCriacao({ chamadoId: r.rows[0].id, alteradoPor: null });

    await pool.query(
      `UPDATE conversas_whatsapp
          SET pendente_acao   = NULL,
              estado_conversa = 'chamado_aberto',
              ia_sem_avanco   = 0
        WHERE id = $1`,
      [conversaId]
    );

    const msg = `Chamado registrado! Nossa equipe vai entrar em contato em breve. Número: CH-${String(r.rows[0].id).padStart(4, "0")}.`;
    await enviarEGravar(conversaId, telefone, msg, pnid);
    console.log(`[whatsapp] ação pendente executada: chamado CH-${r.rows[0].id} aberto`);

  } else if (tipo === "criar_solicitacao_orcamento") {
    const resultado = await _executarCriarOrcamento(params);
    await pool.query(
      `UPDATE conversas_whatsapp
          SET pendente_acao   = NULL,
              estado_conversa = 'triagem',
              ia_sem_avanco   = 0
        WHERE id = $1`,
      [conversaId]
    );
    const msg = `Pedido de orçamento registrado! Nossa equipe comercial vai entrar em contato com uma proposta. Número: ${resultado.numero}.`;
    await enviarEGravar(conversaId, telefone, msg, pnid);
    console.log(`[whatsapp] ação pendente executada: orçamento ${resultado.numero} criado`);
  }
}

// GET /whatsapp/webhook — verificação do webhook pela Meta
// A Meta envia hub.verify_token que deve bater com WHATSAPP_VERIFY_TOKEN.
// ⚠️ Sem a variável, recusa: antes `undefined === undefined` aprovava quem
// chamasse sem token (03/12/2026).
function verificarWebhook(req, res) {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  const esperado  = String(process.env.WHATSAPP_VERIFY_TOKEN || "").trim();

  if (esperado && mode === "subscribe" && token === esperado) {
    console.log("[whatsapp] webhook verificado pela Meta");
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
}

// Separa o payload da Meta (pode vir em lote) por tipo. Com a coexistência
// chegam campos novos além de "messages"; separar aqui é o que impede um deles
// de cair por engano no caminho que chama a IA. Formatos (doc da Meta, mesmos
// do Petzu):
//   messages            value.messages[] e value.statuses[] (enviada/entregue/
//                       lida/falhou das NOSSAS mensagens — migration 118)
//   smb_message_echoes  value.message_echoes[]: o que a equipe mandou PELO
//                       CELULAR. `from` é o número da empresa; o cliente está
//                       em `to`. Mensagem enviada pela API não gera eco.
//   history             value.history[]: conversa antiga, logo depois de conectar
//   smb_app_state_sync  value.state_sync[]: contatos da agenda do celular
//   account_update      value.event = 'PARTNER_REMOVED': a empresa tirou o app
//                       pelo celular. O entry.id é a WABA.
// Em todos, value.metadata.phone_number_id é o número da empresa.
function _extrairEventos(payload) {
  const mensagens = [], ecos = [], parceiroRemovido = [], statuses = [];
  let historico = 0, estadoApp = 0;
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change.value || {};
      const pnid = value.metadata?.phone_number_id ? String(value.metadata.phone_number_id) : null;
      if (change.field === "messages") {
        for (const msg of value.messages || []) {
          const interativa = lerInterativa(msg);
          mensagens.push({
            telefone:      msg.from,
            messageId:     msg.id,
            tipo:          interativa?.tipo || msg.type,    // seleções válidas viram texto canônico
            conteudo:      interativa?.conteudo || msg.text?.body || msg[msg.type]?.caption || null,
            nomeContato:   value.contacts?.[0]?.profile?.name || null,
            phoneNumberId: pnid,
          });
        }
        for (const st of value.statuses || []) {
          const e = st.errors?.[0];
          statuses.push({
            id: st.id,
            status: st.status,
            erro: e ? (Number(e.code) === 131047 ? MSG_FORA_DA_JANELA
              : `Meta: ${e.error_data?.details || e.message || e.title || "falha"}${e.code ? ` (${e.code})` : ""}`) : null,
          });
        }
      } else if (change.field === "smb_message_echoes") {
        for (const eco of value.message_echoes || []) {
          ecos.push({
            telefone:      eco.to,
            messageId:     eco.id,
            tipo:          eco.type,
            conteudo:      eco.text?.body || null,
            phoneNumberId: pnid,
          });
        }
      } else if (change.field === "history") {
        historico += (value.history || []).length;
      } else if (change.field === "smb_app_state_sync") {
        estadoApp += (value.state_sync || []).length;
      } else if (change.field === "account_update" && value.event === "PARTNER_REMOVED") {
        const waba = value.waba_info?.waba_id || entry.id;
        if (waba) parceiroRemovido.push(String(waba));
      }
    }
  }
  return { mensagens, ecos, parceiroRemovido, statuses, historico, estadoApp };
}

// Mantido para quem só quer as mensagens de cliente.
const _extrairMensagens = (payload) => _extrairEventos(payload).mensagens;

// A conversa aberta (dentro do tempo de sessão) daquele cliente NAQUELE número
// da empresa, ou uma nova. O mesmo cliente falando com dois números são duas
// conversas: a resposta tem de sair por onde ele escreveu.
//
// ⚠️ A conversa escalada (esperando atendente) CONTINUA sendo a conversa dele,
// e sem prazo de sessão: ela espera alguém assumir (o job de inatividade só a
// solta depois de `whatsapp.escalacao_max_horas`). Até 03/12/2026 ela era
// pulada aqui: o "ok, aguardo" depois da escalação abria uma conversa nova, a
// IA se apresentava de novo do zero, e a escalada ficava na fila sem a
// mensagem.
async function _conversaAberta(clienteId, pnid) {
  const timeoutHoras = await getConfigInt("whatsapp.sessao_timeout_horas", 8);
  const existente = await pool.query(
    `SELECT cw.id FROM conversas_whatsapp cw
     WHERE cw.cliente_whatsapp_id = $1
       AND cw.status IN ('aberta','em_atendimento')
       AND cw.phone_number_id IS NOT DISTINCT FROM $3::varchar
       AND (
         (cw.aguardando_atendente = TRUE AND cw.assumida_por_id IS NULL)
         OR COALESCE(
           (SELECT MAX(m.criado_em) FROM mensagens_whatsapp m WHERE m.conversa_id = cw.id),
           cw.criado_em
         ) > NOW() - make_interval(hours => $2)
       )
     ORDER BY cw.criado_em DESC LIMIT 1`,
    [clienteId, timeoutHoras, pnid]
  );
  if (existente.rows.length) return existente.rows[0].id;
  const nova = await pool.query(
    `INSERT INTO conversas_whatsapp (cliente_whatsapp_id, phone_number_id) VALUES ($1, $2::varchar) RETURNING id`,
    [clienteId, pnid]
  );
  return nova.rows[0].id;
}

async function _clienteDoTelefone(telefone, nome = null) {
  const r = await pool.query(
    `INSERT INTO clientes_whatsapp (telefone, nome)
     VALUES ($1, $2)
     ON CONFLICT (telefone)
     DO UPDATE SET nome = COALESCE(EXCLUDED.nome, clientes_whatsapp.nome)
     RETURNING id`,
    [telefone, nome]
  );
  return r.rows[0].id;
}

// ─── Reconhecer o contato pelo telefone da ficha do condomínio (03/12/2026) ─
// O número que a EQUIPE pôs no cadastro do condomínio vale como confirmação:
// quem escreve dele entra vinculado, e a IA já fala com ele como gestão do
// prédio (telemetria, chamados). Antes esse campo não era lido, e o síndico
// cadastrado era tratado como desconhecido.
//
// Chave de comparação: DDD + 8 últimos dígitos. Cobre o 55 na frente, a
// máscara e o nono dígito (o WhatsApp às vezes manda sem ele). A ficha pode
// ter mais de um número ("(11) 9999-0000 / 2038-8679"): vale cada um.
// ⚠️ Número que bate com MAIS DE UM condomínio (administradora, zelador de
// dois prédios) não vincula sozinho — fica para a equipe escolher.
function _chaveTelefone(bruto) {
  let d = String(bruto || "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return d.slice(0, 2) + d.slice(-8);
}
function _chavesDaFicha(campo) {
  return String(campo || "")
    .split(/[\/,;|]|\s+(?:e|ou)\s+/i)
    .map(_chaveTelefone)
    .filter(Boolean);
}
async function _reconhecerPelaFicha(clienteId, telefone) {
  const chave = _chaveTelefone(telefone);
  if (!chave) return null;
  const cli = await pool.query(`SELECT condominio_id FROM clientes_whatsapp WHERE id = $1`, [clienteId]);
  if (!cli.rows.length || cli.rows[0].condominio_id) return null;
  // Filtro grosso no banco (os 8 últimos dígitos aparecem no campo), o fino aqui.
  const fim = chave.slice(-8);
  const r = await pool.query(
    `SELECT id, telefone FROM condominios
      WHERE ativo IS NOT FALSE AND telefone IS NOT NULL
        AND regexp_replace(telefone, '\\D', '', 'g') LIKE '%' || $1 || '%'`,
    [fim]
  );
  const achados = r.rows.filter((c) => _chavesDaFicha(c.telefone).includes(chave));
  if (achados.length !== 1) {
    if (achados.length > 1) console.log(`[whatsapp] contato ${clienteId}: telefone em ${achados.length} condomínios — vínculo fica para a equipe`);
    return null;
  }
  const condoId = achados[0].id;
  await pool.query(
    `UPDATE clientes_whatsapp
        SET condominio_id = $1, condominio_informado_id = NULL,
            tipo = CASE WHEN tipo = 'desconhecido' THEN 'gestao_condominio' ELSE tipo END
      WHERE id = $2 AND condominio_id IS NULL`,
    [condoId, clienteId]
  );
  console.log(`[whatsapp] contato ${clienteId} reconhecido pelo telefone da ficha do condomínio ${condoId}`);
  return condoId;
}

// A IA está quieta nesta conversa? Assumida pela central, esperando
// atendente, ou alguém da equipe respondeu pelo celular há pouco (eco).
async function _iaCalada(conversaId) {
  const r = await pool.query(
    `SELECT assumida_por_id, aguardando_atendente, (ia_pausada_ate > NOW()) AS pausada
       FROM conversas_whatsapp WHERE id = $1`,
    [conversaId]
  );
  const c = r.rows[0] || {};
  if (c.assumida_por_id) return "assumida por humano";
  if (c.aguardando_atendente) return "aguardando atendente";
  if (c.pausada) return "equipe respondendo pelo celular";
  return null;
}

// Eco da coexistência: alguém da equipe respondeu pelo WhatsApp Business do
// celular. Grava na conversa como saída da equipe e cala a IA ali por
// `whatsapp.coexistencia_pausa_horas` (padrão 12 h); cada eco renova o prazo.
// Sem isso, a IA e a pessoa respondem o mesmo cliente ao mesmo tempo.
async function processarEco(eco) {
  try {
    const { telefone, messageId, tipo, conteudo, phoneNumberId } = eco;
    if (!telefone) return;
    const clienteId = await _clienteDoTelefone(telefone);
    const conversaId = await _conversaAberta(clienteId, phoneNumberId || null);
    await pool.query(
      `INSERT INTO mensagens_whatsapp (conversa_id, evolution_message_id, direcao, tipo, conteudo, origem)
       VALUES ($1, $2, 'saida', $3, $4, 'celular')
       ON CONFLICT (evolution_message_id) DO NOTHING`,
      [conversaId, messageId || null, tipo || "text", conteudo]
    );
    const horas = await getConfigInt("whatsapp.coexistencia_pausa_horas", 12);
    await pool.query(
      `UPDATE conversas_whatsapp
          SET ia_pausada_ate = NOW() + make_interval(hours => $2),
              pendente_acao  = NULL,
              estado_conversa = CASE WHEN estado_conversa = 'aguardando_confirmacao' THEN 'triagem' ELSE estado_conversa END
        WHERE id = $1`,
      [conversaId, horas]
    );
    console.log(`[whatsapp] eco do celular → conversa ${conversaId}: IA pausada por ${horas}h`);
  } catch (err) {
    console.error("[whatsapp] erro ao processar eco:", err);
  }
}

// Status de entrega das nossas mensagens (enviada → entregue → lida, ou falhou).
async function processarStatus(st) {
  try {
    await registrarStatus(st);
  } catch (err) {
    console.error("[whatsapp] erro ao registrar status:", err.message);
  }
}

// Grava a mensagem do cliente e põe a resposta na fila da conversa. A
// promessa só termina quando a resposta termina (os testes esperam por ela).
async function processarMensagem(msg) {
  try {
    const { telefone, messageId, tipo, conteudo, nomeContato } = msg;
    const pnid = msg.phoneNumberId || null;
    if (!telefone) return;

    // Cria ou atualiza cliente
    const clienteId = await _clienteDoTelefone(telefone, nomeContato);

    // Sem condomínio confirmado? O telefone da ficha do condomínio confirma.
    await _reconhecerPelaFicha(clienteId, telefone).catch((err) =>
      console.error(`[whatsapp] reconhecer pela ficha (contato ${clienteId}):`, err.message));

    // Captura avaliação pendente (resposta 1-4 após fechamento por timeout)
    if (conteudo && /^[1-4]$/.test(conteudo.trim())) {
      const MAPA = { "1": "excelente", "2": "boa", "3": "aceitavel", "4": "ruim" };
      const pendente = await pool.query(
        `SELECT id FROM conversas_whatsapp
         WHERE cliente_whatsapp_id = $1 AND aguardando_avaliacao = TRUE
         ORDER BY fechado_em DESC LIMIT 1`,
        [clienteId]
      );
      if (pendente.rows.length > 0) {
        const qualidade = MAPA[conteudo.trim()];
        const avaliadaId = pendente.rows[0].id;
        await pool.query(
          `UPDATE conversas_whatsapp
              SET qualidade_atendimento = $1,
                  qualidade_avaliada_em = NOW(),
                  aguardando_avaliacao  = FALSE
            WHERE id = $2`,
          [qualidade, avaliadaId]
        );
        // A nota e o agradecimento ficam na conversa avaliada (antes o
        // agradecimento saía e não ficava gravado em lugar nenhum).
        await pool.query(
          `INSERT INTO mensagens_whatsapp (conversa_id, evolution_message_id, direcao, tipo, conteudo)
           VALUES ($1, $2, 'entrada', 'text', $3) ON CONFLICT (evolution_message_id) DO NOTHING`,
          [avaliadaId, messageId || null, conteudo.trim()]
        );
        await enviarEGravar(avaliadaId, telefone, "Obrigado pela avaliação! Se precisar de mais alguma coisa, é só chamar.", pnid);
        console.log(`[whatsapp] avaliação "${qualidade}" salva na conversa ${avaliadaId}`);
        return;
      }
    }

    // Limpa flag de avaliação pendente se cliente mandou outra coisa
    await pool.query(
      `UPDATE conversas_whatsapp SET aguardando_avaliacao = FALSE
       WHERE cliente_whatsapp_id = $1 AND aguardando_avaliacao = TRUE`,
      [clienteId]
    );

    // Acha (ou cria) a conversa e grava a mensagem — UMA de cada vez por
    // telefone. Sem isso, três mensagens simultâneas de quem não tinha
    // conversa aberta criavam três conversas (03/12/2026). É rápido: a
    // espera de agrupar fica fora daqui.
    const { conversaId, gravada } = await _naFila(`tel:${telefone}:${pnid || ""}`, async () => {
      // Busca conversa aberta dentro do timeout de sessão, neste número
      const conversaId = await _conversaAberta(clienteId, pnid);

      // Salva mensagem — ON CONFLICT garante idempotência.
      // ⚠️ E PARA AQUI se ela já estava gravada: a Meta reenvia o mesmo evento
      // (resposta lenta, retentativa dela), e até 03/12/2026 o reenvio seguia
      // para a IA e o cliente recebia a resposta duas vezes.
      const gravada = await pool.query(
        `INSERT INTO mensagens_whatsapp
           (conversa_id, evolution_message_id, direcao, tipo, conteudo)
         VALUES ($1, $2, 'entrada', $3, $4)
         ON CONFLICT (evolution_message_id) DO NOTHING
         RETURNING id`,
        [conversaId, messageId, tipo, conteudo]
      );
      return { conversaId, gravada };
    });
    if (!gravada.rows.length) {
      console.log(`[whatsapp] mensagem ${messageId} repetida pela Meta — ignorada`);
      return;
    }

    console.log(`[whatsapp] ${telefone} → conversa ${conversaId} | tipo: ${tipo}`);

    await _naFila(conversaId, () => _responder({
      conversaId, mensagemId: gravada.rows[0].id, messageId, clienteId, telefone, pnid, tipo, conteudo,
    }));
  } catch (err) {
    console.error("[whatsapp] erro ao processar mensagem:", err);
  }
}

// A resposta a UMA mensagem do cliente. Roda na fila da conversa.
async function _responder({ conversaId, mensagemId, messageId, clienteId, telefone, pnid, tipo, conteudo }) {
  try {
    // Checa estado da conversa (assumida, aguardando atendente, equipe no
    // celular)
    const calada = await _iaCalada(conversaId);
    if (calada) {
      console.log(`[whatsapp] conversa ${conversaId}: ${calada} — IA não responde`);
      return;
    }

    // Áudio, foto, documento… sem texto: a IA não lê. Diz isso ao cliente —
    // a não ser que ele mande mais alguma coisa logo em seguida (uma foto e
    // depois o texto explicando: quem responde é o texto).
    const temTexto = !!(conteudo && conteudo.trim());
    if (tipo !== "text" && !temTexto) {
      await _esperarAgrupar();
      if (await _chegouOutra(conversaId, mensagemId)) return;
      if (await _iaCalada(conversaId)) return;
      await enviarEGravar(conversaId, telefone, MSG_SO_TEXTO, pnid);
      return;
    }
    if (!temTexto) return;

    const convRes = await pool.query(
      `SELECT estado_conversa, pendente_acao FROM conversas_whatsapp WHERE id = $1`,
      [conversaId]
    );
    const convData = convRes.rows[0] || {};

    // State machine: ação pendente aguardando confirmação do cliente (Prioridade 3)
    //
    // ⚠️ VEM ANTES DO FILTRO DE UMA PALAVRA. Ele ficava acima daqui, e "Sim"
    // — a resposta mais comum a "Posso abrir o chamado?" — era descartada sem
    // resposta nenhuma: o chamado nunca abria (24/11/2026).
    // E antes da espera de agrupar: o "sim" vale na hora, mesmo que venha um
    // "obrigado" logo atrás.
    if (convData.estado_conversa === "aguardando_confirmacao" && convData.pendente_acao) {
      const respostaCliente = classificarResposta(conteudo);
      if (respostaCliente === "aceite") {
        const p = convData.pendente_acao;
        // Confirmação fica ligada ao último resumo realmente enviado. Após
        // duas horas, ou uma pergunta intermediária, reapresenta para aceite.
        if (p.resumo) {
          const ultima = await pool.query(
            `SELECT conteudo, status_envio FROM mensagens_whatsapp
              WHERE conversa_id = $1 AND direcao = 'saida' ORDER BY id DESC LIMIT 1`, [conversaId]);
          if (Date.now() - p.criada_em > 2 * 60 * 60 * 1000
              || ultima.rows[0]?.conteudo !== p.resumo || ultima.rows[0]?.status_envio === "falhou") {
            const renovada = { ...p, criada_em: Date.now() };
            await pool.query(`UPDATE conversas_whatsapp SET pendente_acao = $1 WHERE id = $2`, [JSON.stringify(renovada), conversaId]);
            await enviarEGravar(conversaId, telefone, p.resumo, pnid);
            return;
          }
        }
        try {
          await _executarAcaoPendente(conversaId, convData.pendente_acao, telefone, pnid);
        } catch (err) {
          console.error(`[whatsapp] confirmação falhou na conversa ${conversaId}:`, err.message);
          await enviarEGravar(conversaId, telefone, MSG_FALHA_ACAO, pnid);
        }
        return;
      }
      if (respostaCliente === "recusa") {
        await pool.query(
          `UPDATE conversas_whatsapp SET pendente_acao = NULL, estado_conversa = 'triagem' WHERE id = $1`,
          [conversaId]
        );
        const oQue = convData.pendente_acao?.tipo === "criar_solicitacao_orcamento"
          ? "registrar o pedido de orçamento" : "abrir o chamado";
        await enviarEGravar(conversaId, telefone, `Tudo bem, não vou ${oQue}. Se precisar de mais alguma coisa, é só falar.`, pnid);
        return;
      }
      // Cliente mandou outra coisa — deixa a IA responder mantendo o estado
    }

    // Não descarta demandas curtas nem respostas que podem completar a triagem.
    const _txt = conteudo.trim();
    if (_RE_ENCERRAMENTO.test(_txt)) {
      // "Socorro" + "obrigado" no mesmo agrupamento ainda precisa de resposta.
      const anteriores = await pool.query(
        `SELECT conteudo FROM mensagens_whatsapp
          WHERE conversa_id = $1 AND direcao = 'entrada' AND id < $2
            AND id > COALESCE((SELECT MAX(id) FROM mensagens_whatsapp WHERE conversa_id = $1 AND direcao = 'saida'), 0)
          ORDER BY id DESC LIMIT 20`, [conversaId, mensagemId]);
      if (!anteriores.rows.some(m => m.conteudo?.trim() && !_RE_ENCERRAMENTO.test(m.conteudo.trim()))) return;
    }

    // Agrupa: se o cliente ainda está digitando, a próxima mensagem responde.
    await _esperarAgrupar(_txt);
    if (await _chegouOutra(conversaId, mensagemId)) {
      console.log(`[whatsapp] conversa ${conversaId}: outra mensagem chegou — respondo a ela, vendo as duas`);
      return;
    }
    if (await _iaCalada(conversaId)) return;

    try {
      if (await tratarMenu({ conversaId, mensagemId, telefone, pnid, conteudo,
        pendente: convData.pendente_acao,
        avisarEscalacao: motivo => _avisarEscalacao(conversaId, motivo),
        iaCalada: () => _iaCalada(conversaId),
        chegouOutra: () => _chegouOutra(conversaId, mensagemId),
      })) return;
    } catch (err) {
      console.error(`[whatsapp] menu falhou na conversa ${conversaId}:`, err.message);
      await enviarEGravar(conversaId, telefone, MSG_FALHA_ACAO, pnid);
      return;
    }

    // A IA vai responder: "lida" + "digitando…" no WhatsApp do cliente
    // enquanto ela pensa (uns segundos). Sem await: não atrasa a resposta.
    // Com a IA desligada não há resposta: sem "digitando…" à toa.
    if (await getConfigBool("ia.enabled", true)) {
      Promise.resolve(require("../services/evolution.service").marcarLidaDigitando?.(messageId, pnid)).catch(() => {});
    }

    // Busca histórico + contexto do contato
    const [historicoRes, clienteRes] = await Promise.all([
      // ⚠️ As 20 ÚLTIMAS, em ordem. Era `ORDER BY ASC LIMIT 20` — as 20
      // PRIMEIRAS: da 21ª mensagem em diante a IA respondia sem ver o que o
      // cliente acabou de escrever (24/11/2026).
      pool.query(
        `SELECT direcao, conteudo FROM (
           SELECT direcao, conteudo, criado_em, id FROM mensagens_whatsapp
            WHERE conversa_id = $1 ORDER BY criado_em DESC, id DESC LIMIT 20
         ) ult ORDER BY criado_em ASC, id ASC`,
        [conversaId]
      ),
      pool.query(
        `SELECT cw.nome, cw.condominio_id, cw.tipo, cw.observacoes,
                COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
                cw.condominio_informado_id,
                COALESCE(NULLIF(ci.nome_fantasia,''), ci.nome) AS condominio_informado_nome
           FROM clientes_whatsapp cw
           LEFT JOIN condominios c  ON c.id  = cw.condominio_id
           LEFT JOIN condominios ci ON ci.id = cw.condominio_informado_id
          WHERE cw.id = $1`,
        [clienteId]
      ),
    ]);

    const ctx = clienteRes.rows[0] || {};

    // ⚠️ FALHA DA IA NÃO PODE VIRAR SILÊNCIO. Antes, OpenAI lenta, fora do ar
    // ou resposta vazia caíam no catch do fim e o cliente ficava sem nada —
    // achando que foi ignorado. Agora ele recebe um "pode repetir?", e a falha
    // conta no mesmo anti-loop abaixo: na 3ª seguida, a conversa vai para um
    // atendente (ideia do bot do Petzu).
    let resultado;
    try {
      resultado = await processarComIA({
        conversa_id:               conversaId,
        condominio_id:             ctx.condominio_id ?? null,
        condominio_nome:           ctx.condominio_nome ?? null,
        cliente_whatsapp_id:       clienteId,
        contato_nome:              ctx.nome ?? null,
        contato_tipo:              ctx.tipo ?? "desconhecido",
        contato_observacoes:       ctx.observacoes ?? null,
        condominio_informado_id:   ctx.condominio_informado_id ?? null,
        condominio_informado_nome: ctx.condominio_informado_nome ?? null,
        acao_pendente:             convData.pendente_acao ?? null,
        historico:                 historicoRes.rows,
      });
    } catch (err) {
      console.error(`[whatsapp] IA falhou na conversa ${conversaId}:`, err.message);
      resultado = { resposta: null, progresso: false, falhou: true };
    }

    if (!resultado) return; // IA desligada em Configurações: silêncio é o combinado

    // A IA leva segundos. Se nesse meio tempo alguém assumiu a conversa (pela
    // central ou respondendo pelo celular), a resposta dela vai para o lixo.
    //
    // ⚠️ Menos quando foi a PRÓPRIA IA que escalou: o `aguardando_atendente`
    // é dela, e a resposta é a despedida ("vou te passar para um atendente").
    // Até 03/12/2026 ela caía aqui e o cliente ficava sem nada.
    const caladaDepois = await _iaCalada(conversaId);
    const escalouAgora = resultado.escalou && caladaDepois === "aguardando atendente";
    if (caladaDepois && !escalouAgora) {
      console.log(`[whatsapp] conversa ${conversaId}: ${caladaDepois} enquanto a IA pensava — resposta descartada`);
      return;
    }
    const { progresso } = resultado;
    let respostaIA = resultado.resposta;
    if (!respostaIA || !String(respostaIA).trim()) {
      if (!resultado.falhou && !escalouAgora) console.error(`[whatsapp] IA respondeu vazio na conversa ${conversaId}`);
      respostaIA = escalouAgora ? MSG_ESCALACAO : MSG_FALHA_IA;
    }

    // Anti-loop: sem progresso incrementa contador; com progresso reseta.
    // Ao atingir 3 trocas sem avanço → escalação automática para humano.
    if (progresso) {
      await pool.query(
        `UPDATE conversas_whatsapp SET ia_sem_avanco = 0 WHERE id = $1`,
        [conversaId]
      );
    } else {
      const upd = await pool.query(
        `UPDATE conversas_whatsapp
            SET ia_sem_avanco = ia_sem_avanco + 1
          WHERE id = $1
          RETURNING ia_sem_avanco`,
        [conversaId]
      );
      if ((upd.rows[0]?.ia_sem_avanco ?? 0) >= 3) {
        await pool.query(
          `UPDATE conversas_whatsapp SET aguardando_atendente = TRUE, estado_conversa = 'escalado', ia_sem_avanco = 0 WHERE id = $1`,
          [conversaId]
        );
        await enviarEGravar(conversaId, telefone, MSG_ESCALACAO, pnid);
        console.log(`[whatsapp] anti-loop: conversa ${conversaId} escalada após 3 trocas sem progresso`);
        await _avisarEscalacao(conversaId, resultado.falhou
          ? "A IA falhou três vezes seguidas nesta conversa."
          : "Três trocas seguidas sem avanço: a IA não conseguiu resolver.");
        return;
      }
    }

    await enviarEGravar(conversaId, telefone, respostaIA, pnid);
    if (escalouAgora) await _avisarEscalacao(conversaId, resultado.motivoEscalacao || "A IA passou a conversa para um atendente.");
  } catch (err) {
    console.error("[whatsapp] erro ao responder mensagem:", err);
  }
}

// Confere se o POST veio mesmo da Meta: X-Hub-Signature-256 é o HMAC-SHA256
// do corpo cru com a chave secreta do app (WHATSAPP_APP_SECRET). Sem a chave
// configurada, recusa tudo — webhook aberto deixaria qualquer um falar com a IA.
function _assinaturaValida(req) {
  const segredo = String(process.env.WHATSAPP_APP_SECRET || "").trim();
  if (!segredo) return { ok: false, motivo: "WHATSAPP_APP_SECRET não configurada" };
  const recebida = String(req.get("x-hub-signature-256") || "");
  if (!recebida.startsWith("sha256=")) return { ok: false, motivo: "sem assinatura" };
  if (!Buffer.isBuffer(req.rawBody)) return { ok: false, motivo: "sem corpo cru" };
  const esperada = "sha256=" + crypto.createHmac("sha256", segredo).update(req.rawBody).digest("hex");
  const a = Buffer.from(recebida);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, motivo: "assinatura não confere" };
  return { ok: true };
}

// POST /whatsapp/webhook — recebe eventos da Meta
async function receberWebhook(req, res) {
  const assinatura = _assinaturaValida(req);
  if (!assinatura.ok) {
    console.warn(`[whatsapp] webhook recusado: ${assinatura.motivo}`);
    return res.sendStatus(403);
  }

  // Meta exige 200 imediato, senão reenvia
  res.sendStatus(200);

  const ev = _extrairEventos(req.body);
  for (const msg of ev.mensagens) setImmediate(() => processarMensagem(msg));
  for (const eco of ev.ecos) setImmediate(() => processarEco(eco));
  for (const st of ev.statuses) setImmediate(() => processarStatus(st));
  for (const waba of ev.parceiroRemovido) {
    setImmediate(async () => {
      try {
        const n = await require("../services/whatsapp-cadastro.service").soltarPorWaba(waba);
        console.log(`[whatsapp] PARTNER_REMOVED na WABA ${waba}: ${n} número(s) desconectado(s)`);
      } catch (err) {
        console.error(`[whatsapp] PARTNER_REMOVED na WABA ${waba}:`, err.message);
      }
    });
  }
  // Histórico e contatos da coexistência: a Meta manda logo depois de
  // conectar. Por ora só confirmamos o recebimento (como no Petzu); o que
  // importa é que a sincronização foi pedida, senão a Meta desconecta.
  if (ev.historico || ev.estadoApp) {
    console.log(`[whatsapp] coexistência: ${ev.historico} lote(s) de histórico e ${ev.estadoApp} de contatos recebidos (descartados)`);
  }
}

module.exports = {
  receberWebhook, verificarWebhook,
  _processarMensagem: processarMensagem, _processarEco: processarEco, _processarStatus: processarStatus,
  _extrairEventos, _extrairMensagens, _definirEsperaParaTeste, _chaveTelefone, _chavesDaFicha,
};
