// Upload e documento sem rede real: usa o PDF versionado e transportes falsos.
const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const alvo = require.resolve("../../src/services/whatsapp-media.service");
const evoAlvo = require.resolve("../../src/services/evolution.service");
const arquivo = path.resolve(__dirname, "../../materiais/whatsapp/apresentacao-monitoramento-general.pdf");
let media, uploads, mensagens, fetchAnterior, token, semCredencial, rejeitarUpload, rejeitarEnvio, semId;
beforeEach(() => {
  uploads = []; mensagens = []; token = "token-ficticio"; semCredencial = false;
  rejeitarUpload = false; rejeitarEnvio = false; semId = false;
  fetchAnterior = global.fetch;
  global.fetch = async (url, req) => {
    uploads.push({ url, req });
    return new Response(JSON.stringify(rejeitarUpload ? { error: { code: 131053 } } : semId ? {} : { id: "media-" + uploads.length }),
      { status: rejeitarUpload ? 400 : 200 });
  };
  require.cache[evoAlvo] = { id: evoAlvo, filename: evoAlvo, loaded: true, exports: {
    GRAPH_VERSAO: "v27.0", _credenciais: async pnid => semCredencial ? null : { phoneNumberId: pnid, token },
    graph: async (metodo, rota, req) => { mensagens.push({ metodo, rota, req }); return { ok: !rejeitarEnvio, http: rejeitarEnvio ? 400 : 200, data: "{}" }; },
  } };
  delete require.cache[alvo]; media = require(alvo);
});
afterEach(() => { global.fetch = fetchAnterior; });
const doc = () => ({ arquivo, nome: "Apresentacao-Monitoramento-General.pdf", legenda: "Apresentação" });

test("upload envia o PDF exato como multipart e documento usa o media ID do mesmo número", async () => {
  const r = await media.enviarPdf("5511999999999", doc(), "numero-A");
  assert.equal(r.ok, true); assert.equal(uploads.length, 1); assert.equal(mensagens.length, 1);
  assert.match(uploads[0].url, /v27\.0\/numero-A\/media$/);
  const form = uploads[0].req.body;
  assert.equal(form.get("messaging_product"), "whatsapp"); assert.equal(form.get("type"), "application/pdf");
  const enviado = Buffer.from(await form.get("file").arrayBuffer());
  assert.deepEqual(enviado, await fs.readFile(arquivo));
  assert.equal(mensagens[0].rota, "/numero-A/messages");
  assert.equal(mensagens[0].req.corpo.type, "document");
  assert.equal(mensagens[0].req.corpo.document.id, "media-1");
  assert.equal(mensagens[0].req.corpo.document.filename, doc().nome);
});

test("cache reutiliza upload no número certo e separa número e credencial", async () => {
  await media.enviarPdf("cliente-A", doc(), "numero-A");
  await media.enviarPdf("cliente-B", doc(), "numero-A");
  assert.equal(uploads.length, 1); assert.equal(mensagens.length, 2);
  await media.enviarPdf("cliente-C", doc(), "numero-B"); assert.equal(uploads.length, 2);
  token = "outro-token-ficticio";
  await media.enviarPdf("cliente-D", doc(), "numero-A"); assert.equal(uploads.length, 3);
});

test("duas conversas simultâneas compartilham upload, mas recebem documentos próprios", async () => {
  await Promise.all([media.enviarPdf("A", doc(), "numero-A"), media.enviarPdf("B", doc(), "numero-A")]);
  assert.equal(uploads.length, 1); assert.equal(mensagens.length, 2);
  assert.deepEqual(mensagens.map(m => m.req.corpo.to).sort(), ["A", "B"]);
});

test("sem credencial não sobe nem envia arquivo", async () => {
  semCredencial = true;
  const r = await media.enviarPdf("A", doc(), "desconhecido");
  assert.equal(r.configurado, false); assert.equal(uploads.length, 0); assert.equal(mensagens.length, 0);
});

test("upload recusado ou sem ID não anuncia envio de documento", async () => {
  rejeitarUpload = true;
  assert.equal((await media.enviarPdf("A", doc(), "numero-A")).ok, false);
  rejeitarUpload = false; semId = true;
  assert.equal((await media.enviarPdf("A", doc(), "numero-A")).ok, false);
  assert.equal(mensagens.length, 0);
});

test("assunção durante upload cancela o envio", async () => {
  const r = await media.enviarPdf("A", { ...doc(), antesDeEnviar: async () => false }, "numero-A");
  assert.equal(r.cancelado, true); assert.equal(uploads.length, 1); assert.equal(mensagens.length, 0);
});

test("recusa no envio invalida cache sem retentativa duplicada", async () => {
  rejeitarEnvio = true;
  const r = await media.enviarPdf("A", doc(), "numero-A");
  assert.equal(r.ok, false); assert.equal(mensagens.length, 1);
  rejeitarEnvio = false;
  await media.enviarPdf("A", doc(), "numero-A"); assert.equal(uploads.length, 2);
});

test("arquivo versionado mantém os bytes do original fornecido", async () => {
  const hash = createHash("sha256").update(await fs.readFile(arquivo)).digest("hex");
  assert.equal(hash, "b85490ece3108ba12d246ee143e8cbc8d8c38891dd7c8846e32a3dc7e32880b1");
});
