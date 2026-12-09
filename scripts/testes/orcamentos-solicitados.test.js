// Orçamentos solicitados na tela do operador (migration 116).
//
//   node scripts/testes/orcamentos-solicitados.test.js
//
// O que prova, com router + JWT + banco de TESTE:
//   - o admin manda o pedido do técnico ao operador (POST /admin/orcamentos/
//     :os_id/aprofundar); O.S. sem pedido é 400; gerente/admin só (operador 403);
//   - o pedido aparece em GET /operador/orcamentos/solicitados (aprofundar) e
//     conta no /operador/fila (orcamentos_aprofundar);
//   - o operador responde (PUT /operador/orcamentos/aprofundar/:os_id): a
//     resposta grava SEPARADA do texto do técnico, a pendência fecha, e
//     responder de novo é 409;
//   - o admin vê a resposta em GET /admin/orcamentos;
//   - cancelar (DELETE) tira da tela do operador;
//   - o operador pede orçamento (POST /operador/orcamentos/pedir): vira
//     rascunho origem 'operador' e aparece em "pedidos"; sem prédio é 400;
//   - o operador acrescenta informação ao pedido dele sem devolução enquanto
//     é rascunho (o texto novo substitui); enviado ou do escritório é 409;
//   - nenhuma coluna de dinheiro na resposta do operador.
//
// ⚠️ ESCREVE NO BANCO DE TESTE e apaga o que criou no fim.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");

const { alvo } = resolverDatabaseUrl();
if (alvo !== "TESTE") {
  console.error("Recusando rodar: o banco resolvido é " + alvo + ", não TESTE.");
  process.exit(1);
}
const { pool } = require("../../src/db");

const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/admin.routes").adminRouter);
app.use("/operador", require("../../src/routes/operador.routes").operadorRouter);

const r = [];
const ok = (nome, cond, extra) => {
  r.push(!!cond);
  console.log((cond ? "✓ " : "✗ ") + nome + (cond || extra === undefined ? "" : "  → " + JSON.stringify(extra)));
};

(async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const criados = { os: [], orc: [] };
  try {
    const condoId = (await pool.query("SELECT id FROM condominios ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role IN ('admin','gerente') ORDER BY id LIMIT 1")).rows[0];
    const opr = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'operador' ORDER BY id LIMIT 1")).rows[0]
      || { id: adm.id, role: "operador" };
    const tok = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: "10m" });
    const HA = { Authorization: "Bearer " + tok(adm), "Content-Type": "application/json" };
    const HO = { Authorization: "Bearer " + tok({ id: opr.id, role: "operador" }), "Content-Type": "application/json" };
    const req = async (m, url, H, body) => {
      const resp = await fetch(base + url, { method: m, headers: H, body: body ? JSON.stringify(body) : undefined });
      return { s: resp.status, j: await resp.json().catch(() => ({})) };
    };

    const suf = String(Date.now()).slice(-8);
    const osId = (await pool.query(
      `INSERT INTO ordens_servico (numero, condominio_id, orcamento_necessario, orcamento_observacoes)
       VALUES ($1, $2, TRUE, 'trocar bomba') RETURNING id`, [`OS-TS-${suf}`, condoId])).rows[0].id;
    criados.os.push(osId);
    const osSem = (await pool.query(
      `INSERT INTO ordens_servico (numero, condominio_id, orcamento_necessario)
       VALUES ($1, $2, FALSE) RETURNING id`, [`OS-TN-${suf}`, condoId])).rows[0].id;
    criados.os.push(osSem);

    // ── admin manda ao operador ───────────────────────────────────────
    let x = await req("POST", `/admin/orcamentos/${osId}/aprofundar`, HO, { motivo: "qual bomba?" });
    ok("operador não manda (403)", x.s === 403, x);
    x = await req("POST", `/admin/orcamentos/${osSem}/aprofundar`, HA, { motivo: "qual bomba?" });
    ok("O.S. sem pedido é 400", x.s === 400, x);
    x = await req("POST", `/admin/orcamentos/${osId}/aprofundar`, HA, { motivo: "ab" });
    ok("motivo curto é 400", x.s === 400, x);
    x = await req("POST", `/admin/orcamentos/${osId}/aprofundar`, HA, { motivo: "Qual bomba e qual o defeito?" });
    ok("admin manda (200)", x.s === 200 && x.j.orcamento_revisao_pedida_em, x);

    // ── aparece para o operador ───────────────────────────────────────
    x = await req("GET", "/operador/orcamentos/solicitados", HO);
    const item = (x.j.aprofundar || []).find((a) => a.os_id === osId);
    ok("aparece em aprofundar", x.s === 200 && item && item.orcamento_revisao_motivo === "Qual bomba e qual o defeito?", x.s);
    ok("traz o texto do técnico", item && item.orcamento_observacoes === "trocar bomba");
    x = await req("GET", "/operador/fila", HO);
    ok("conta no /fila", x.s === 200 && x.j.orcamentos_aprofundar >= 1, { s: x.s, n: x.j.orcamentos_aprofundar });

    // ── operador responde ─────────────────────────────────────────────
    x = await req("PUT", `/operador/orcamentos/aprofundar/${osId}`, HO, { resposta: "curto" });
    ok("resposta curta é 400", x.s === 400, x);
    x = await req("PUT", `/operador/orcamentos/aprofundar/${osId}`, HO,
      { resposta: "Bomba 2 do recalque, rolamento com ruído. Trocar rolamento e selo." });
    ok("operador responde (200)", x.s === 200, x);
    const db = (await pool.query("SELECT * FROM ordens_servico WHERE id = $1", [osId])).rows[0];
    ok("texto do técnico intacto", db.orcamento_observacoes === "trocar bomba");
    ok("resposta gravada à parte", /Bomba 2/.test(db.orcamento_revisao_resposta));
    ok("pendência fechada", db.orcamento_revisao_pedida_em === null && db.orcamento_revisao_feita_em);
    x = await req("PUT", `/operador/orcamentos/aprofundar/${osId}`, HO, { resposta: "de novo, mais um texto" });
    ok("responder sem pendência é 409", x.s === 409, x);

    x = await req("GET", "/admin/orcamentos?limit=500", HA);
    const naLista = (Array.isArray(x.j) ? x.j : []).find((o) => o.id === osId);
    ok("admin vê a resposta na lista", naLista && /Bomba 2/.test(naLista.orcamento_revisao_resposta), x.s);

    // ── cancelar ──────────────────────────────────────────────────────
    await req("POST", `/admin/orcamentos/${osId}/aprofundar`, HA, { motivo: "Mais um detalhe, por favor" });
    x = await req("DELETE", `/admin/orcamentos/${osId}/aprofundar`, HA);
    ok("admin cancela (200)", x.s === 200, x);
    x = await req("GET", "/operador/orcamentos/solicitados", HO);
    ok("some da tela do operador", !(x.j.aprofundar || []).some((a) => a.os_id === osId));

    // ── operador pede orçamento ───────────────────────────────────────
    x = await req("POST", "/operador/orcamentos/pedir", HO, { texto: "sem prédio, mas com texto" });
    ok("sem prédio é 400", x.s === 400, x);
    x = await req("POST", "/operador/orcamentos/pedir", HO,
      { condominio_id: condoId, texto: "TESTE-PEDIDO síndico pediu preço da boia" });
    ok("pede orçamento (201)", x.s === 201 && /^OR-/.test(x.j.numero), x);
    if (x.j.id) criados.orc.push(x.j.id);
    const orc = (await pool.query("SELECT origem, status, criado_por FROM orcamentos WHERE id = $1", [x.j.id])).rows[0];
    ok("rascunho origem operador", orc && orc.origem === "operador" && orc.status === "rascunho" && orc.criado_por === opr.id, orc);
    x = await req("GET", "/operador/orcamentos/solicitados", HO);
    const ped = (x.j.pedidos || []).find((p) => p.id === criados.orc[0]);
    ok("aparece em pedidos", !!ped);
    ok("123: pedido_texto gravado e devolvido ao operador", ped && ped.pedido_texto === "TESTE-PEDIDO síndico pediu preço da boia", ped);

    // ── 123: reescrever a constatação não apaga o pedido ────────────────
    x = await req("PATCH", `/admin/orcamentos/avulsos/${criados.orc[0]}`, HA, { constatacao: "Texto reescrito para o cliente." });
    ok("123: admin reescreve a constatação (200)", x.s === 200, x);
    const pt = (await pool.query("SELECT constatacao, pedido_texto FROM orcamentos WHERE id = $1", [criados.orc[0]])).rows[0];
    ok("123: pedido_texto intacto", pt.constatacao === "Texto reescrito para o cliente." && pt.pedido_texto === "TESTE-PEDIDO síndico pediu preço da boia", pt);
    x = await req("GET", "/admin/orcamentos/avulsos?limit=300", HA);
    const naLista123 = (Array.isArray(x.j) ? x.j : []).find((o) => o.id === criados.orc[0]);
    ok("123: admin recebe pedido_texto", naLista123 && naLista123.pedido_texto === "TESTE-PEDIDO síndico pediu preço da boia", x.s);
    await pool.query("UPDATE orcamentos SET constatacao = pedido_texto WHERE id = $1", [criados.orc[0]]);

    // ── operador acrescenta informação sem devolução (09/12/2026) ──────
    x = await req("PUT", `/operador/orcamentos/pedidos/${criados.orc[0]}/responder`, HO,
      { resposta: "Contatores de 9 A, bobina 220 V; relé térmico 7 a 10 A." });
    ok("acrescentar sem devolução (200)", x.s === 200, x);
    const acr = (await pool.query("SELECT constatacao, revisao_resposta, revisao_pedida_em, revisao_feita_por FROM orcamentos WHERE id = $1", [criados.orc[0]])).rows[0];
    ok("acrescentado à parte, constatação intacta",
      acr.constatacao === "TESTE-PEDIDO síndico pediu preço da boia" && /9 A/.test(acr.revisao_resposta)
      && acr.revisao_pedida_em === null && acr.revisao_feita_por === opr.id, acr);
    x = await req("PUT", `/operador/orcamentos/pedidos/${criados.orc[0]}/responder`, HO,
      { resposta: "Contatores de 12 A, bobina 220 V; relé térmico 7 a 10 A." });
    const acr2 = (await pool.query("SELECT revisao_resposta FROM orcamentos WHERE id = $1", [criados.orc[0]])).rows[0];
    ok("editar substitui o texto", x.s === 200 && /12 A/.test(acr2.revisao_resposta) && !/9 A/.test(acr2.revisao_resposta), acr2);
    const chaves = JSON.stringify(x.j);
    ok("sem dinheiro na resposta", !/"valor|valor_unitario|valor_total/.test(chaves));

    // ── admin devolve o pedido do operador (122) ──────────────────────
    const pedId = criados.orc[0];
    x = await req("POST", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HO, { motivo: "qual boia?" });
    ok("122: operador não devolve (403)", x.s === 403, x);
    x = await req("POST", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HA, { motivo: "ab" });
    ok("122: motivo curto é 400", x.s === 400, x);
    const orcAdm = (await pool.query(
      `INSERT INTO orcamentos (numero, condominio_id, status, origem) VALUES ($1, $2, 'rascunho', 'admin') RETURNING id`,
      [`OR-TS-${suf}`, condoId])).rows[0].id;
    criados.orc.push(orcAdm);
    x = await req("POST", `/admin/orcamentos/avulsos/${orcAdm}/devolver-operador`, HA, { motivo: "Qual boia e onde?" });
    ok("122: orçamento que não é do operador é 400", x.s === 400, x);
    x = await req("POST", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HA, { motivo: "Qual boia e de qual caixa?" });
    ok("122: admin devolve (200)", x.s === 200 && x.j.revisao_pedida_em, x);
    x = await req("GET", "/operador/orcamentos/solicitados", HO);
    const dev = (x.j.pedidos || []).find((p) => p.id === pedId);
    ok("122: operador vê pendente com o motivo", dev && dev.revisao_pedida_em && dev.revisao_motivo === "Qual boia e de qual caixa?", dev);
    x = await req("GET", "/operador/fila", HO);
    ok("122: conta no /fila", x.s === 200 && x.j.orcamentos_aprofundar >= 1, { s: x.s, n: x.j.orcamentos_aprofundar });
    x = await req("PUT", `/operador/orcamentos/pedidos/${pedId}/responder`, HO, { resposta: "curto" });
    ok("122: resposta curta é 400", x.s === 400, x);
    x = await req("PUT", `/operador/orcamentos/pedidos/${pedId}/responder`, HO,
      { resposta: "Boia elétrica da caixa superior, bloco B. Falar com o zelador Zé." });
    ok("122: operador responde (200)", x.s === 200, x);
    const dbo = (await pool.query("SELECT * FROM orcamentos WHERE id = $1", [pedId])).rows[0];
    ok("122: constatação intacta", dbo.constatacao === "TESTE-PEDIDO síndico pediu preço da boia");
    ok("122: resposta à parte e pendência fechada",
      /bloco B/.test(dbo.revisao_resposta) && dbo.revisao_pedida_em === null && dbo.revisao_feita_por === opr.id, dbo);
    x = await req("GET", "/admin/orcamentos/avulsos?limit=300", HA);
    const naAv = (Array.isArray(x.j) ? x.j : []).find((o) => o.id === pedId);
    ok("122: admin vê a resposta", naAv && /bloco B/.test(naAv.revisao_resposta) && naAv.revisao_feita_em, x.s);
    await req("POST", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HA, { motivo: "Mais um detalhe, por favor" });
    x = await req("DELETE", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HA);
    ok("122: admin cancela (200)", x.s === 200, x);
    x = await req("GET", "/operador/orcamentos/solicitados", HO);
    ok("122: deixa de estar pendente", !((x.j.pedidos || []).find((p) => p.id === pedId) || {}).revisao_pedida_em);
    await pool.query("UPDATE orcamentos SET status = 'enviado' WHERE id = $1", [pedId]);
    x = await req("POST", `/admin/orcamentos/avulsos/${pedId}/devolver-operador`, HA, { motivo: "Qual boia e de qual caixa?" });
    ok("122: enviado ao cliente não volta (400)", x.s === 400, x);
    x = await req("PUT", `/operador/orcamentos/pedidos/${pedId}/responder`, HO, { resposta: "mais um texto depois de enviado" });
    ok("enviado ao cliente não recebe informação (409)", x.s === 409, x);
    x = await req("PUT", `/operador/orcamentos/pedidos/${orcAdm}/responder`, HO, { resposta: "texto num orçamento do escritório" });
    ok("orçamento do escritório não recebe (409)", x.s === 409, x);
  } catch (e) {
    ok("sem exceção", false, e.message);
  } finally {
    if (criados.orc.length) await pool.query("DELETE FROM orcamentos WHERE id = ANY($1)", [criados.orc]);
    if (criados.os.length) await pool.query("DELETE FROM ordens_servico WHERE id = ANY($1)", [criados.os]);
    server.close();
    await pool.end();
    const falhas = r.filter((c) => !c).length;
    console.log(`\n${r.length - falhas}/${r.length} ok`);
    process.exit(falhas ? 1 : 0);
  }
})();
