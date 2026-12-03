// PDF local -> upload autenticado na Meta -> documento pelo mesmo número.
// Nenhuma URL pública ou caminho escolhido pela IA é necessário.
const fs = require("fs/promises");
const { createHash } = require("crypto");
const cache = new Map();
const subindo = new Map();
const VALIDADE_MS = 24 * 60 * 60 * 1000; // menor que os 30 dias da Meta

async function enviarPdf(telefone, { arquivo, nome, legenda, antesDeEnviar }, phoneNumberId = null) {
  const evo = require("./evolution.service");
  const cred = await evo._credenciais(phoneNumberId);
  if (!cred) return { ok: false, configurado: false };
  const bytes = await fs.readFile(arquivo);
  if (bytes.subarray(0, 5).toString() !== "%PDF-" || bytes.length > 100 * 1024 * 1024) throw new Error("PDF inválido ou acima do limite");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const acesso = createHash("sha256").update(cred.token).digest("hex");
  const chave = `${cred.phoneNumberId}:${acesso}:${hash}`;
  let media = cache.get(chave);
  if (!media || media.vence <= Date.now()) {
    if (!subindo.has(chave)) {
      const upload = (async () => {
        const form = new FormData();
        form.append("messaging_product", "whatsapp");
        form.append("type", "application/pdf");
        form.append("file", new Blob([bytes], { type: "application/pdf" }), nome);
        const r = await fetch(`https://graph.facebook.com/${evo.GRAPH_VERSAO}/${encodeURIComponent(cred.phoneNumberId)}/media`, {
          method: "POST", headers: { Authorization: `Bearer ${cred.token}` }, body: form,
          signal: AbortSignal.timeout(15000),
        });
        const data = await r.text();
        let json;
        try { json = JSON.parse(data); } catch (_) {}
        if (!r.ok || !json?.id) return { ok: false, http: r.ok ? 502 : r.status, data };
        const registro = { ok: true, id: String(json.id), vence: Date.now() + VALIDADE_MS };
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(chave, registro);
        return registro;
      })().finally(() => subindo.delete(chave));
      subindo.set(chave, upload);
    }
    media = await subindo.get(chave);
    if (!media.ok) return media;
  }
  // Uma pessoa pode assumir enquanto o PDF sobe. Nesse caso não há envio,
  // nem mensagem falsa de falha no histórico.
  if (antesDeEnviar && !(await antesDeEnviar())) return { ok: false, cancelado: true };
  const r = await evo.graph("POST", `/${cred.phoneNumberId}/messages`, { token: cred.token, corpo: {
    messaging_product: "whatsapp", to: telefone, type: "document",
    document: { id: media.id, filename: nome, ...(legenda ? { caption: legenda } : {}) },
  } });
  if (!r.ok) cache.delete(chave); // próxima tentativa sobe de novo; não reenvia automaticamente
  return { ok: r.ok, http: r.http, data: r.data };
}

module.exports = { enviarPdf };
