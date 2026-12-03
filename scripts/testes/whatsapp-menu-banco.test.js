// Consultas e recibos do menu no banco de TESTE. Meta/avisos simulados; sem IA.
// node scripts/testes/whatsapp-menu-banco.test.js
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") throw new Error("Recusando rodar fora do banco de TESTE");
const { pool } = require("../../src/db");
require("../../src/services/config.service").getConfigBool = async () => true;
const evo = require("../../src/services/evolution.service");
const enviados = [], avisos = [], conversas = [];
let seq = 0, clienteId, passou = 0;
const sucesso = () => ({ ok: true, http: 200, data: JSON.stringify({ messages: [{ id: `wamid.menu.db.${Date.now()}.${++seq}` }] }) });
evo.enviarMensagem = async (_t, texto, pnid) => { enviados.push({ texto, pnid }); return sucesso(); };
evo.enviarInterativo = async (_t, interactive, pnid) => { enviados.push({ interactive, pnid }); return sucesso(); };
evo.enviarDocumento = async (_t, documento, pnid) => {
  if (!(await documento.antesDeEnviar())) return { ok: false, cancelado: true };
  enviados.push({ documento, pnid }); return sucesso();
};
const menu = require("../../src/services/whatsapp-menu.service");
const nova = async () => {
  const id = (await pool.query(`INSERT INTO conversas_whatsapp (cliente_whatsapp_id) VALUES ($1) RETURNING id`, [clienteId])).rows[0].id;
  conversas.push(id); return id;
};
const entrada = async (cid, texto) => (await pool.query(`INSERT INTO mensagens_whatsapp (conversa_id, direcao, tipo, conteudo)
  VALUES ($1, 'entrada', 'text', $2) RETURNING id`, [cid, texto])).rows[0].id;
const rodar = async (cid, texto, extra = {}) => menu.tratarMenu({ conversaId: cid, mensagemId: await entrada(cid, texto),
  telefone: "5599999999999", pnid: "menu-numero-teste", conteudo: texto, pendente: null,
  avisarEscalacao: async motivo => avisos.push(motivo), iaCalada: async () => null, chegouOutra: async () => false, ...extra });
async function confere(nome, executar) { await executar(); passou++; console.log("ok " + nome); }
(async () => {
  clienteId = (await pool.query(`INSERT INTO clientes_whatsapp (telefone, nome) VALUES ($1, 'TESTE menu') RETURNING id`,
    ["5599menu" + Date.now()])).rows[0].id;
  await confere("saudação grava menu aceito, transcrição e id da Meta no mesmo número", async () => {
    const cid = await nova(); assert.equal(await rodar(cid, "oi"), true);
    const m = (await pool.query(`SELECT * FROM mensagens_whatsapp WHERE conversa_id = $1 AND direcao = 'saida'`, [cid])).rows[0];
    assert.equal(m.conteudo, menu.MENU_TEXTO); assert.equal(m.status_envio, "enviada"); assert.match(m.evolution_message_id, /wamid.menu.db/);
    assert.equal(enviados.at(-1).pnid, "menu-numero-teste");
    assert.equal(await rodar(cid, "bom dia"), false);
  });
  await confere("texto numérico usa somente o menu aguardando escolha", async () => {
    const cid = await nova(); await rodar(cid, "oi");
    assert.equal(await rodar(cid, "2"), true); assert.match(enviados.at(-1).texto, /quer orçar/);
    assert.equal(await rodar(cid, "3"), false);
  });
  await confere("saudação seguida de urgência passa à triagem livre", async () => {
    const cid = await nova(); await entrada(cid, "oi"); const antes = enviados.length;
    assert.equal(await rodar(cid, "O prédio está sem água"), false); assert.equal(enviados.length, antes);
  });
  await confere("financeiro entra na fila com aviso e sem confirmar execução inexistente", async () => {
    const cid = await nova(); assert.equal(await rodar(cid, menu.OPCOES[2].escolha), true);
    const c = (await pool.query(`SELECT aguardando_atendente, estado_conversa FROM conversas_whatsapp WHERE id = $1`, [cid])).rows[0];
    assert.equal(c.aguardando_atendente, true); assert.equal(c.estado_conversa, "escalado"); assert.match(avisos.at(-1), /Financeiro/);
  });
  await confere("conversa assumida não é escalada novamente", async () => {
    const cid = await nova(); const antes = enviados.length;
    assert.equal(await rodar(cid, "menu", { iaCalada: async () => "assumida por humano" }), true);
    assert.equal(enviados.length, antes);
  });
  await confere("escolha de suporte preserva pendência existente", async () => {
    const cid = await nova(); const pendente = { tipo: "abrir_chamado", resumo: "Posso registrar esse chamado?", criada_em: Date.now() };
    await pool.query(`UPDATE conversas_whatsapp SET pendente_acao = $1, estado_conversa = 'aguardando_confirmacao' WHERE id = $2`, [JSON.stringify(pendente), cid]);
    assert.equal(await rodar(cid, menu.OPCOES[0].escolha, { pendente }), true);
    assert.equal(enviados.at(-1).texto, pendente.resumo);
    const c = (await pool.query(`SELECT pendente_acao FROM conversas_whatsapp WHERE id = $1`, [cid])).rows[0];
    assert.deepEqual(c.pendente_acao, pendente);
  });
  await confere("telemetria grava documento aceito antes de transferir à equipe", async () => {
    const cid = await nova(); assert.equal(await rodar(cid, menu.OPCOES[3].escolha), true);
    const docs = (await pool.query(`SELECT tipo, conteudo, status_envio FROM mensagens_whatsapp
      WHERE conversa_id = $1 AND tipo = 'document'`, [cid])).rows;
    assert.equal(docs.length, 1); assert.equal(docs[0].status_envio, "enviada");
    const c = (await pool.query(`SELECT aguardando_atendente, estado_conversa FROM conversas_whatsapp WHERE id = $1`, [cid])).rows[0];
    assert.equal(c.aguardando_atendente, true); assert.equal(c.estado_conversa, "escalado");
    assert.match(avisos.at(-1), /apresentação enviada/);
  });
  console.log(`${passou}/7`);
})().catch(e => { console.error("Falhou:", e.message); process.exitCode = 1; }).finally(async () => {
  if (clienteId) {
    await pool.query(`DELETE FROM mensagens_whatsapp WHERE conversa_id = ANY($1::int[])`, [conversas]);
    await pool.query(`DELETE FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1`, [clienteId]);
    await pool.query(`DELETE FROM clientes_whatsapp WHERE id = $1`, [clienteId]);
  }
  await pool.end();
});
