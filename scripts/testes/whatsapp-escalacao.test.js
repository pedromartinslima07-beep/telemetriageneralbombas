// Bot do WhatsApp: escalação, mensagem repetida e as rotas da central.
//
//   node scripts/testes/whatsapp-escalacao.test.js
//
// Trava seis coisas (03/12/2026):
//   1. Quando a PRÓPRIA IA escala, a despedida dela chega ao cliente (era
//      descartada: o controller lia o `aguardando_atendente` que ela acabara
//      de marcar como "alguém assumiu").
//   2. Depois da escalação, a mensagem do cliente entra na MESMA conversa e a
//      IA fica quieta (abria conversa nova e a IA recomeçava do zero).
//   3. A mesma mensagem reenviada pela Meta não chama a IA de novo.
//   4. GET /whatsapp/conversas/export responde (casava com /conversas/:id → 400).
//   5. Responder pela central limpa a escalação; devolver à IA solta tudo que
//      cala a IA — e ela volta a responder na mesma conversa.
//   6. Resumir/sugerir leem as 40 ÚLTIMAS mensagens (eram as 40 primeiras).
//
// A OpenAI e a Meta são FALSAS aqui: nada sai do computador. O banco é o de
// TESTE, num condomínio e num telefone criados aqui e apagados no fim.
require("dotenv").config();

// E-mail de escalação FALSO aqui (03/12/2026): nada sai para a caixa da equipe.
const emailsEscalacao = [];
require("../../src/services/email").sendEscalacaoWhatsapp = async (d) => { emailsEscalacao.push(d); };

// ── A Meta falsa: troca as funções do serviço ANTES de quem as usa carregar ──
const evo = require("../../src/services/evolution.service");
const enviados = [];
evo.enviarMensagem = async (telefone, texto) => { enviados.push({ telefone, texto }); return { ok: true }; };

// ── A OpenAI falsa das rotas (resumir/sugerir fazem `new OpenAI()`) ──
const chamadasRotas = [];
const openaiFalsa = function () {
  return { chat: { completions: { create: async (params) => {
    chamadasRotas.push(params);
    return { choices: [{ finish_reason: "stop", message: { role: "assistant", content: "texto falso" } }] };
  } } } };
};
require("openai");
require.cache[require.resolve("openai")].exports = openaiFalsa;

const express = require("express");
const jwt = require("jsonwebtoken");
const ia = require("../../src/services/ia.service");
const { _processarMensagem } = require("../../src/controllers/whatsapp.controller");
require("../../src/controllers/whatsapp.controller")._definirEsperaParaTeste(0);
const { whatsappRouter } = require("../../src/routes/whatsapp.routes");
const { pool } = require("../../src/db");
const { resolverDatabaseUrl } = require("../../src/db-url");

const r = [];
const ok = (nome, cond) => r.push([nome, !!cond]);

function clienteFalso(responder) {
  const chamadas = [];
  return {
    chamadas,
    chat: { completions: { create: async (params) => { chamadas.push(params); return responder(params, chamadas.length); } } },
  };
}
const texto = (t) => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: t } }] });
const escala = () => ({ choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null,
  tool_calls: [{ id: "c" + Math.random(), type: "function", function: { name: "escalar_para_atendente", arguments: "{}" } }] } }] });

(async () => {
  if (resolverDatabaseUrl().alvo !== "TESTE") {
    console.error("Recusando rodar: o alvo não é TESTE.");
    process.exit(1);
  }
  process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || "chave-falsa-de-teste";

  const app = express();
  app.use(express.json());
  app.use("/whatsapp", whatsappRouter);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/whatsapp`;

  const sufixo = String(Date.now()).slice(-8);
  const telefone = "5502" + sufixo;
  let condoId = null, clienteId = null, n = 0;
  const msg = (conteudo, messageId = `teste-wae-${sufixo}-${++n}`) =>
    _processarMensagem({ telefone, messageId, tipo: "text", conteudo, nomeContato: "Teste" });
  const conversas = async () => (await pool.query(
    `SELECT id, aguardando_atendente, assumida_por_id, ia_pausada_ate, estado_conversa, status
       FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1 ORDER BY id`, [clienteId])).rows;
  const msgs = async (cid) => (await pool.query(
    `SELECT direcao, conteudo FROM mensagens_whatsapp WHERE conversa_id = $1 ORDER BY id`, [cid])).rows;
  const fecharTudo = () => pool.query(
    `UPDATE conversas_whatsapp SET status = 'fechada', fechado_em = NOW() WHERE cliente_whatsapp_id = $1`, [clienteId]);

  try {
    const gestor = await pool.query(`SELECT id, role FROM usuarios WHERE role IN ('admin','gerente') ORDER BY id LIMIT 1`);
    const H = {
      Authorization: "Bearer " + jwt.sign({ id: gestor.rows[0].id, role: gestor.rows[0].role }, process.env.JWT_SECRET, { expiresIn: "10m" }),
      "Content-Type": "application/json",
    };

    condoId = (await pool.query(`INSERT INTO condominios (nome) VALUES ('TESTE whatsapp escalação') RETURNING id`)).rows[0].id;
    clienteId = (await pool.query(
      `INSERT INTO clientes_whatsapp (telefone, nome, condominio_id) VALUES ($1, 'Teste', $2) RETURNING id`, [telefone, condoId])).rows[0].id;

    // 1. A IA escala e escreve a despedida: ela chega.
    let f = clienteFalso((_p, i) => (i === 1 ? escala() : texto("Vou passar você para um atendente agora.")));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    await msg("quero falar com uma pessoa por favor");
    let cs = await conversas();
    const cid = cs[0]?.id;
    ok("a IA escalou (aguardando atendente)", cs.length === 1 && cs[0].aguardando_atendente === true);
    ok("a despedida confirmada pelo servidor é enviada ao cliente", /encaminhar você para um de nossos atendentes/.test(enviados.at(-1)?.texto || ""));
    ok("a despedida fica gravada na conversa", (await msgs(cid)).at(-1)?.conteudo === enviados.at(-1)?.texto);

    // 2. O cliente responde depois da escalação: mesma conversa, IA quieta.
    f = clienteFalso(() => texto("NÃO DEVIA RESPONDER"));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    await msg("ok vou aguardar então");
    cs = await conversas();
    ok("depois da escalação não abre conversa nova", cs.length === 1);
    ok("a mensagem entra na conversa escalada", (await msgs(cid)).at(-1)?.conteudo === "ok vou aguardar então");
    ok("a IA não é chamada nem responde", f.chamadas.length === 0 && enviados.length === 0);

    // 5a. Atendente responde pela central: a escalação sai.
    let res = await fetch(`${base}/conversas/${cid}/responder`, { method: "POST", headers: H, body: JSON.stringify({ texto: "Oi, aqui é a equipe." }) });
    cs = await conversas();
    ok("responder pela central: 200", res.status === 200);
    ok("responder limpa aguardando_atendente e assume", cs[0].aguardando_atendente === false && cs[0].assumida_por_id != null);

    // 5b. Devolver à IA solta tudo (inclusive pausa do celular e escalação).
    await pool.query(`UPDATE conversas_whatsapp SET aguardando_atendente = TRUE, estado_conversa = 'escalado',
                        ia_pausada_ate = NOW() + interval '5 hours' WHERE id = $1`, [cid]);
    res = await fetch(`${base}/conversas/${cid}/devolver-ia`, { method: "PATCH", headers: H });
    cs = await conversas();
    ok("devolver-ia: 200", res.status === 200);
    ok("devolver-ia solta assumida, escalação e pausa", cs[0].assumida_por_id == null && cs[0].aguardando_atendente === false
      && cs[0].ia_pausada_ate == null && cs[0].estado_conversa === "triagem");
    f = clienteFalso(() => texto("De volta com a IA."));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    await msg("a bomba voltou a fazer barulho");
    cs = await conversas();
    ok("depois de devolvida, a IA responde na mesma conversa", cs.length === 1 && enviados.at(-1)?.texto === "De volta com a IA.");

    // 3. Mensagem repetida pela Meta: a IA só é chamada uma vez.
    f = clienteFalso(() => texto("Resposta única."));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    const idRepetido = `teste-wae-${sufixo}-repetida`;
    await msg("o nível está baixo de novo", idRepetido);
    await msg("o nível está baixo de novo", idRepetido);
    ok("mensagem repetida: a IA é chamada uma vez", f.chamadas.length === 1 && enviados.length === 1);

    // 1b. A IA escala sem escrever nada: vai a despedida padrão, não "pode repetir?".
    await fecharTudo();
    f = clienteFalso((_p, i) => (i === 1 ? escala() : texto("")));
    ia._definirClienteParaTeste(f);
    enviados.length = 0;
    await msg("isso não está resolvendo nada");
    ok("escalou sem texto: vai a despedida padrão", /encaminhar você para um de nossos atendentes/.test(enviados.at(-1)?.texto || ""));

    // 6. Resumir lê as 40 últimas.
    const cLonga = (await pool.query(`INSERT INTO conversas_whatsapp (cliente_whatsapp_id) VALUES ($1) RETURNING id`, [clienteId])).rows[0].id;
    for (let i = 1; i <= 45; i++) {
      await pool.query(`INSERT INTO mensagens_whatsapp (conversa_id, direcao, tipo, conteudo, criado_em)
                        VALUES ($1, 'entrada', 'text', $2, NOW() - make_interval(mins => $3))`, [cLonga, `mensagem ${i}`, 100 - i]);
    }
    chamadasRotas.length = 0;
    res = await fetch(`${base}/conversas/${cLonga}/resumir`, { method: "POST", headers: H });
    const enviadas = (chamadasRotas[0]?.messages || []).map((m) => m.content);
    ok("resumir: 200", res.status === 200);
    ok("resumir vê a última mensagem e não a primeira", enviadas.includes("mensagem 45") && !enviadas.includes("mensagem 1")
      && enviadas.includes("mensagem 6"));
    chamadasRotas.length = 0;
    await fetch(`${base}/conversas/${cLonga}/sugerir-resposta`, { method: "POST", headers: H });
    const sug = (chamadasRotas[0]?.messages || []).map((m) => m.content);
    ok("sugerir vê a última mensagem", sug.includes("mensagem 45") && !sug.includes("mensagem 5"));

    // 4. Exportação.
    await pool.query(`INSERT INTO mensagens_whatsapp (conversa_id, direcao, tipo, conteudo) VALUES ($1, 'saida', 'text', 'resposta')`, [cLonga]);
    await pool.query(`UPDATE conversas_whatsapp SET qualidade_atendimento = 'excelente', qualidade_avaliada_em = NOW() WHERE id = $1`, [cLonga]);
    res = await fetch(`${base}/conversas/export?qualidade=excelente`, { headers: H });
    const corpo = await res.text();
    ok("export: 200 (não cai em /conversas/:id)", res.status === 200);
    ok("export traz a conversa avaliada", corpo.includes(`"_conversa_id":${cLonga}`));
    res = await fetch(`${base}/conversas/curadoria/stats`, { headers: H });
    ok("curadoria/stats: 200", res.status === 200 && (await res.json()).excelente >= 1);
  } catch (err) {
    ok("sem exceção: " + err.message, false);
  } finally {
    server.close();
    if (clienteId) {
      await pool.query(`DELETE FROM chamados WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [clienteId]).catch(() => {});
      await pool.query(`DELETE FROM mensagens_whatsapp WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [clienteId]).catch(() => {});
      await pool.query(`DELETE FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1`, [clienteId]).catch(() => {});
      await pool.query(`DELETE FROM clientes_whatsapp WHERE id = $1`, [clienteId]).catch(() => {});
    }
    if (condoId) {
      await pool.query(`DELETE FROM chamados WHERE condominio_id = $1`, [condoId]).catch(() => {});
      await pool.query(`DELETE FROM condominios WHERE id = $1`, [condoId]).catch((e) => console.error("limpeza:", e.message));
    }
    await pool.end();
  }

  let falhas = 0;
  for (const [nome, cond] of r) if (!cond) { console.log("✗ " + nome); falhas++; }
  console.log(`\n${r.length - falhas}/${r.length}`);
  process.exit(falhas ? 1 : 0);
})();
