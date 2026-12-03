// Bot do WhatsApp: segurança dos dados, envio conferido, fila e escalação.
//
//   node scripts/testes/whatsapp-seguranca-envio.test.js
//
// Trava (03/12/2026, migration 118):
//   1. Segurança: a IA não lê dado de condomínio sem vínculo CONFIRMADO; o
//      servidor ganha nos argumentos (condomínio, contato); "vincular" só
//      anota o condomínio informado; status de técnico só de chamado do
//      contato; busca de condomínio exige termo.
//   2. Envio: o que a Meta recusa fica gravado como 'falhou' (com o motivo),
//      a central recebe 502; o aceito guarda o id da Meta, e o webhook de
//      status avança enviada → entregue → lida sem voltar.
//   3. Fila: mensagens seguidas recebem UMA resposta; dois "sim" seguidos
//      abrem UM chamado.
//   4. Escalação: a equipe é avisada; o job de inatividade não fecha a
//      escalada em 8 h e, quando solta, não pede avaliação.
//   5. Áudio sem texto recebe "só leio texto"; foto com legenda vai para a IA.
//   6. Rotas: verificação do webhook sem token recusa; reabrir volta o estado;
//      vincular pela central confirma e limpa o informado; lista pela última
//      atividade.
//
// OpenAI e Meta FALSAS; e-mail falso. Banco de TESTE, dados criados e apagados.
require("dotenv").config();

const emailsEscalacao = [];
require("../../src/services/email").sendEscalacaoWhatsapp = async (d) => { emailsEscalacao.push(d); };

// ── Meta falsa ──
const evo = require("../../src/services/evolution.service");
const enviados = [];
const meta = { recusa: false, n: 0 };
evo.enviarMensagem = async (telefone, texto) => {
  if (meta.recusa) return { ok: false, http: 400, data: JSON.stringify({ error: { code: 131047, message: "Re-engagement message" } }) };
  const id = `wamid.teste.${Date.now()}.${++meta.n}`;
  enviados.push({ telefone, texto, id });
  return { ok: true, http: 200, data: JSON.stringify({ messages: [{ id }] }) };
};

const express = require("express");
const jwt = require("jsonwebtoken");
const ia = require("../../src/services/ia.service");
const ctrl = require("../../src/controllers/whatsapp.controller");
const { _processarMensagem, _processarStatus, verificarWebhook } = ctrl;
const { whatsappRouter } = require("../../src/routes/whatsapp.routes");
const { jobFecharConversasInativas } = require("../../src/jobs/conversas-timeout.job");
const { MSG_FORA_DA_JANELA } = require("../../src/services/whatsapp-envio.service");
const { pool } = require("../../src/db");
const { resolverDatabaseUrl } = require("../../src/db-url");

const r = [];
const ok = (nome, cond) => r.push([nome, !!cond]);

function clienteFalso(responder) {
  const chamadas = [];
  return {
    chamadas,
    chat: { completions: { create: async (params) => { chamadas.push(JSON.parse(JSON.stringify(params))); return responder(params, chamadas.length); } } },
  };
}
const texto = (t) => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: t } }] });
const ferramenta = (name, args) => ({ choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null,
  tool_calls: [{ id: "c" + Math.random(), type: "function", function: { name, arguments: JSON.stringify(args) } }] } }] });
// Chama `name(args)` na 1ª volta e responde texto na 2ª; guarda o que a ferramenta devolveu.
function umaFerramenta(name, args) {
  const f = clienteFalso((_p, i) => (i === 1 ? ferramenta(name, args) : texto("ok, entendi o que você precisa")));
  f.resultado = () => {
    const msgs = f.chamadas[1]?.messages || [];
    const t = msgs.find((m) => m.role === "tool");
    try { return JSON.parse(t?.content); } catch (_) { return null; }
  };
  return f;
}

(async () => {
  if (resolverDatabaseUrl().alvo !== "TESTE") {
    console.error("Recusando rodar: o alvo não é TESTE.");
    process.exit(1);
  }
  process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || "chave-falsa-de-teste";
  ctrl._definirEsperaParaTeste(0);

  const app = express();
  app.use(express.json());
  app.use("/whatsapp", whatsappRouter);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/whatsapp`;

  const sufixo = String(Date.now()).slice(-8);
  const tel = (k) => `5503${k}${sufixo}`;
  const condos = [], clientes = [];
  let n = 0;
  const msg = (telefone, conteudo, extra = {}) =>
    _processarMensagem({ telefone, messageId: `teste-wse-${sufixo}-${++n}`, tipo: "text", conteudo, nomeContato: "Teste", ...extra });
  const conversaDe = async (cli) => (await pool.query(
    `SELECT * FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1 ORDER BY id DESC LIMIT 1`, [cli])).rows[0];
  const saidas = async (cid) => (await pool.query(
    `SELECT conteudo, status_envio, erro_envio, evolution_message_id FROM mensagens_whatsapp
      WHERE conversa_id = $1 AND direcao = 'saida' ORDER BY id`, [cid])).rows;
  const novoCliente = async (k, condo = null) => {
    const id = (await pool.query(`INSERT INTO clientes_whatsapp (telefone, nome, condominio_id) VALUES ($1, 'Teste', $2) RETURNING id`,
      [tel(k), condo])).rows[0].id;
    clientes.push(id);
    return id;
  };

  try {
    const gestor = await pool.query(`SELECT id, role FROM usuarios WHERE role IN ('admin','gerente') ORDER BY id LIMIT 1`);
    const H = {
      Authorization: "Bearer " + jwt.sign({ id: gestor.rows[0].id, role: gestor.rows[0].role }, process.env.JWT_SECRET, { expiresIn: "10m" }),
      "Content-Type": "application/json",
    };
    for (const nome of ["TESTE wse Alfa", "TESTE wse Beta"]) {
      condos.push((await pool.query(`INSERT INTO condominios (nome) VALUES ($1) RETURNING id`, [nome])).rows[0].id);
    }
    const [A, B] = condos;
    const chB = (await pool.query(
      `INSERT INTO chamados (condominio_id, titulo, descricao, prioridade, categoria) VALUES ($1, 'Chamado secreto do Beta', 'x', 'p3', 'outro') RETURNING id`, [B])).rows[0].id;
    await pool.query(`INSERT INTO chamados (condominio_id, titulo, descricao, prioridade, categoria) VALUES ($1, 'Chamado do Alfa', 'x', 'p3', 'outro')`, [A]);

    // ── 1. Segurança ──
    const cliSem = await novoCliente(1);          // sem condomínio
    const cliA   = await novoCliente(2, A);       // confirmado no Alfa

    let f = umaFerramenta("buscar_telemetria", { condominio_id: B });
    ia._definirClienteParaTeste(f);
    await msg(tel(1), "como está o nível do prédio");
    ok("sem vínculo: telemetria recusada", /sem condomínio confirmado/i.test(f.resultado()?.erro || ""));

    f = umaFerramenta("buscar_chamados_abertos", { condominio_id: B });
    ia._definirClienteParaTeste(f);
    await msg(tel(2), "quais chamados estão abertos aí");
    const lista = f.resultado();
    ok("com vínculo: o condomínio do servidor ganha do da IA",
      Array.isArray(lista) && lista.some((c) => c.titulo === "Chamado do Alfa") && !lista.some((c) => c.titulo === "Chamado secreto do Beta"));

    f = umaFerramenta("buscar_status_tecnico", { chamado_id: chB });
    ia._definirClienteParaTeste(f);
    await msg(tel(2), "cadê o técnico do chamado");
    ok("status de técnico de chamado de outro condomínio: recusado", /não encontrado/i.test(f.resultado()?.erro || ""));

    f = umaFerramenta("vincular_cliente_condominio", { condominio_id: B, cliente_whatsapp_id: cliA });
    ia._definirClienteParaTeste(f);
    await msg(tel(1), "sou do condomínio beta");
    let c1 = (await pool.query(`SELECT condominio_id, condominio_informado_id FROM clientes_whatsapp WHERE id = $1`, [cliSem])).rows[0];
    const cA = (await pool.query(`SELECT condominio_id, condominio_informado_id FROM clientes_whatsapp WHERE id = $1`, [cliA])).rows[0];
    ok("vincular pela IA só anota o informado", c1.condominio_id == null && c1.condominio_informado_id === B);
    ok("a IA não mexe em outro contato", cA.condominio_id === A && cA.condominio_informado_id == null);

    f = umaFerramenta("buscar_telemetria", {});
    ia._definirClienteParaTeste(f);
    await msg(tel(1), "e agora como está o nível");
    ok("informado não libera telemetria", /sem condomínio confirmado/i.test(f.resultado()?.erro || ""));
    ok("a IA sabe do informado (contexto)", /AINDA NÃO CONFIRMADO/.test(f.chamadas[0]?.messages?.[0]?.content || ""));

    f = umaFerramenta("buscar_condominio", { nome: "" });
    ia._definirClienteParaTeste(f);
    await msg(tel(1), "procura meu prédio aí");
    ok("busca de condomínio sem termo: recusada", /3 letras/.test(f.resultado()?.erro || ""));

    f = umaFerramenta("abrir_chamado", { titulo: "Falta de água total", descricao: "sem água", prioridade: "p1", categoria: "sem_agua" });
    ia._definirClienteParaTeste(f);
    await msg(tel(1), "estamos totalmente sem água no prédio");
    const chNovo = (await pool.query(`SELECT condominio_id FROM chamados WHERE conversa_id = $1`, [(await conversaDe(cliSem)).id])).rows[0];
    ok("chamado do contato não confirmado vai com o condomínio informado", chNovo?.condominio_id === B);

    // ── 6a. Vincular pela central confirma e limpa o informado ──
    let res = await fetch(`${base}/conversas/${(await conversaDe(cliSem)).id}/vincular-condominio`, { method: "PATCH", headers: H, body: JSON.stringify({ condominio_id: B }) });
    c1 = (await pool.query(`SELECT condominio_id, condominio_informado_id, tipo FROM clientes_whatsapp WHERE id = $1`, [cliSem])).rows[0];
    ok("vincular pela central confirma e limpa o informado", res.status === 200 && c1.condominio_id === B && c1.condominio_informado_id == null && c1.tipo === "gestao_condominio");

    // ── 2. Envio conferido + status ──
    const cliE = await novoCliente(3, A);
    ia._definirClienteParaTeste(clienteFalso(() => texto("Resposta que a Meta vai recusar.")));
    meta.recusa = true;
    await msg(tel(3), "preciso de ajuda com a bomba");
    meta.recusa = false;
    const convE = await conversaDe(cliE);
    let s = (await saidas(convE.id)).at(-1);
    ok("IA recusada pela Meta: gravada como falhou, com o motivo", s?.status_envio === "falhou" && s.erro_envio === MSG_FORA_DA_JANELA);

    meta.recusa = true;
    res = await fetch(`${base}/conversas/${convE.id}/responder`, { method: "POST", headers: H, body: JSON.stringify({ texto: "Oi, aqui é a equipe." }) });
    meta.recusa = false;
    const corpo = await res.json();
    s = (await saidas(convE.id)).at(-1);
    ok("central recusada: 502 com o motivo", res.status === 502 && corpo.error === MSG_FORA_DA_JANELA);
    ok("central recusada: fica na conversa como falhou", s?.conteudo === "Oi, aqui é a equipe." && s.status_envio === "falhou");

    res = await fetch(`${base}/conversas/${convE.id}/responder`, { method: "POST", headers: H, body: JSON.stringify({ texto: "Agora vai." }) });
    s = (await saidas(convE.id)).at(-1);
    ok("central aceita: 200, enviada, com o id da Meta", res.status === 200 && s.status_envio === "enviada" && /^wamid\.teste/.test(s.evolution_message_id || ""));
    const wamid = s.evolution_message_id;
    const statusDe = async () => (await pool.query(`SELECT status_envio, erro_envio FROM mensagens_whatsapp WHERE evolution_message_id = $1`, [wamid])).rows[0];
    await _processarStatus({ id: wamid, status: "delivered" });
    ok("status: entregue", (await statusDe()).status_envio === "entregue");
    await _processarStatus({ id: wamid, status: "read" });
    await _processarStatus({ id: wamid, status: "sent" });
    ok("status: lida, e um 'sent' atrasado não volta", (await statusDe()).status_envio === "lida");
    await _processarStatus({ id: wamid, status: "failed", erro: "Meta: teste (1)" });
    ok("status: falhou vale sempre, com o motivo", (await statusDe()).status_envio === "falhou" && (await statusDe()).erro_envio === "Meta: teste (1)");
    const ev = ctrl._extrairEventos({ entry: [{ changes: [{ field: "messages", value: { statuses: [
      { id: "wamid.x", status: "failed", errors: [{ code: 131047, title: "Re-engagement" }] }] } }] }] });
    ok("webhook: status de falha 131047 vira o motivo legível", ev.statuses[0]?.erro === MSG_FORA_DA_JANELA);

    // ── 3. Fila: mensagens seguidas, uma resposta ──
    const cliF = await novoCliente(4, A);
    ctrl._definirEsperaParaTeste(400);
    f = clienteFalso(() => texto("Uma resposta só, vendo tudo."));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    await Promise.all([msg(tel(4), "oi tudo bem com vocês"), msg(tel(4), "a bomba parou de funcionar"), msg(tel(4), "desde ontem à noite")]);
    const vistas = (f.chamadas[0]?.messages || []).map((m) => m.content);
    ok("três mensagens seguidas: a IA é chamada uma vez", f.chamadas.length === 1 && enviados.length === 1);
    ok("…e vê as três", ["oi tudo bem com vocês", "a bomba parou de funcionar", "desde ontem à noite"].every((t) => vistas.includes(t)));

    const convF = await conversaDe(cliF);
    await pool.query(`UPDATE conversas_whatsapp SET estado_conversa = 'aguardando_confirmacao', pendente_acao = $2 WHERE id = $1`,
      [convF.id, JSON.stringify({ tipo: "abrir_chamado", params: { condominio_id: A, titulo: "Bomba parada", descricao: "x", prioridade: "p2", categoria: "bomba_falha" } })]);
    await Promise.all([msg(tel(4), "sim"), msg(tel(4), "sim")]);
    const nCh = (await pool.query(`SELECT COUNT(*)::int n FROM chamados WHERE conversa_id = $1`, [convF.id])).rows[0].n;
    ok("dois 'sim' seguidos: um chamado só", nCh === 1);
    ctrl._definirEsperaParaTeste(0);

    // ── 4. Escalação: aviso e job de inatividade ──
    const cliX = await novoCliente(5, A);
    ia._definirClienteParaTeste(clienteFalso((_p, i) => (i === 1 ? ferramenta("escalar_para_atendente", {}) : texto("Vou passar para a equipe."))));
    emailsEscalacao.length = 0;
    await msg(tel(5), "quero falar com uma pessoa");
    const convX = await conversaDe(cliX);
    ok("escalação: a equipe é avisada por e-mail", emailsEscalacao.length === 1 && emailsEscalacao[0].conversaId === convX.id);

    const envelhecer = (cid, horas) => pool.query(
      `UPDATE mensagens_whatsapp SET criado_em = NOW() - make_interval(hours => $2::int) WHERE conversa_id = $1`, [cid, horas]);
    await envelhecer(convX.id, 10);
    await jobFecharConversasInativas();
    ok("job: escalada não fecha com as 8 h da sessão", (await conversaDe(cliX)).status !== "fechada");
    await msg(tel(5), "ainda estou esperando aqui");
    ok("escalada há 10 h: a mensagem do cliente entra nela", (await conversaDe(cliX)).id === convX.id);
    await envelhecer(convX.id, 50);
    enviados.length = 0;
    await jobFecharConversasInativas();
    const xFim = await pool.query(`SELECT status, aguardando_avaliacao FROM conversas_whatsapp WHERE id = $1`, [convX.id]);
    ok("job: escalada sai da fila depois de 48 h, sem pedir avaliação",
      xFim.rows[0].status === "fechada" && xFim.rows[0].aguardando_avaliacao === false && !enviados.some((e) => e.telefone === tel(5)));

    // a normal fecha em 8 h e a avaliação fica gravada
    const convE2 = await conversaDe(cliA); // ninguém assumiu (a de cliE foi assumida pela central)
    await envelhecer(convE2.id, 10);
    await jobFecharConversasInativas();
    ok("job: conversa normal fecha e a avaliação fica gravada",
      (await saidas(convE2.id)).some((m) => /Como você avalia/.test(m.conteudo) && m.status_envio === "enviada"));
    await msg(tel(2), "2");
    ok("o agradecimento da avaliação fica gravado",
      (await saidas(convE2.id)).some((m) => /Obrigado pela avaliação/.test(m.conteudo)));

    // ── 5. Mídia ──
    const cliM = await novoCliente(6, A);
    f = clienteFalso(() => texto("NÃO DEVIA"));
    ia._definirClienteParaTeste(f);
    await msg(tel(6), null, { tipo: "audio" });
    const convM = await conversaDe(cliM);
    ok("áudio sem texto: 'só leio texto', sem chamar a IA",
      f.chamadas.length === 0 && /só consigo ler texto/.test((await saidas(convM.id)).at(-1)?.conteudo || ""));
    f = clienteFalso(() => texto("Vi a foto pela legenda."));
    ia._definirClienteParaTeste(f);
    const evImg = ctrl._extrairEventos({ entry: [{ changes: [{ field: "messages", value: { messages: [
      { from: tel(6), id: `teste-wse-${sufixo}-img`, type: "image", image: { caption: "olha o painel da bomba" } }] } }] }] });
    ok("webhook: legenda da foto vira o conteúdo", evImg.mensagens[0]?.conteudo === "olha o painel da bomba");
    await _processarMensagem(evImg.mensagens[0]);
    ok("foto com legenda vai para a IA", f.chamadas.length === 1);

    // ── 6. Rotas ──
    const resFalso = () => { const o = { code: null, sendStatus(c) { o.code = c; return o; }, status(c) { o.code = c; return o; }, send() { return o; } }; return o; };
    const salvo = process.env.WHATSAPP_VERIFY_TOKEN;
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    let rf = resFalso();
    verificarWebhook({ query: { "hub.mode": "subscribe", "hub.challenge": "x" } }, rf);
    ok("verificação do webhook sem token configurado: 403", rf.code === 403);
    process.env.WHATSAPP_VERIFY_TOKEN = "tok-teste";
    rf = resFalso();
    verificarWebhook({ query: { "hub.mode": "subscribe", "hub.verify_token": "tok-teste", "hub.challenge": "x" } }, rf);
    ok("verificação com o token certo: 200", rf.code === 200);
    if (salvo === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN; else process.env.WHATSAPP_VERIFY_TOKEN = salvo;

    res = await fetch(`${base}/conversas/${convX.id}/reabrir`, { method: "PATCH", headers: H });
    const xr = (await pool.query(`SELECT status, estado_conversa FROM conversas_whatsapp WHERE id = $1`, [convX.id])).rows[0];
    ok("reabrir: aberta e fora de 'finalizado'", res.status === 200 && xr.status === "aberta" && xr.estado_conversa !== "finalizado");

    // lista: a conversa criada antes, com mensagem agora, vem antes
    await pool.query(`UPDATE conversas_whatsapp SET criado_em = NOW() - interval '30 days' WHERE id = $1`, [convM.id]);
    await pool.query(`INSERT INTO mensagens_whatsapp (conversa_id, direcao, tipo, conteudo) VALUES ($1, 'entrada', 'text', 'mensagem nova')`, [convM.id]);
    res = await fetch(`${base}/conversas`, { headers: H });
    const ids = (await res.json()).map((c) => c.id);
    ok("lista pela última atividade", res.status === 200 && ids.indexOf(convM.id) === 0);

    res = await fetch(`${base}/conversas/${convE.id}`, { headers: H });
    const det = await res.json();
    ok("detalhe traz status e motivo de cada mensagem", det.mensagens.some((m) => m.status_envio === "falhou" && m.erro_envio));
  } catch (err) {
    ok("sem exceção: " + err.stack, false);
  } finally {
    server.close();
    for (const cli of clientes) {
      await pool.query(`DELETE FROM chamados WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [cli]).catch(() => {});
      await pool.query(`DELETE FROM mensagens_whatsapp WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [cli]).catch(() => {});
      await pool.query(`DELETE FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1`, [cli]).catch(() => {});
      await pool.query(`DELETE FROM clientes_whatsapp WHERE id = $1`, [cli]).catch(() => {});
    }
    for (const c of condos) {
      await pool.query(`DELETE FROM chamado_historico WHERE chamado_id IN (SELECT id FROM chamados WHERE condominio_id = $1)`, [c]).catch(() => {});
      await pool.query(`DELETE FROM chamados WHERE condominio_id = $1`, [c]).catch(() => {});
      await pool.query(`DELETE FROM condominios WHERE id = $1`, [c]).catch((e) => console.error("limpeza:", e.message));
    }
    await pool.end();
  }

  let falhas = 0;
  for (const [nome, cond] of r) if (!cond) { console.log("✗ " + nome); falhas++; }
  console.log(`\n${r.length - falhas}/${r.length}`);
  process.exit(falhas ? 1 : 0);
})();
