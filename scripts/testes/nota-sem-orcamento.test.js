// A nota sem orçamento (30/11/2026, migration 113).
//
//   node scripts/testes/nota-sem-orcamento.test.js
//
// O que prova, pelas rotas de verdade (banco de TESTE):
//   - POST /admin/orcamentos/avulsos com origem 'nota' cria NT-…, já
//     aprovado, Peças/Serviço, sem condições comerciais; origem desconhecida
//     é 400; sem origem continua criando OR-… em rascunho;
//   - a lista do admin traz a nota com origem 'nota' (o Financeiro lê dela);
//   - o CLIENTE do condomínio não vê a nota: nem na lista, nem no detalhe,
//     nem no PDF, nem consegue responder; o orçamento comum aprovado do mesmo
//     prédio continua aparecendo para ele;
//   - a nota sem orçamento não leva "Orçamento NT-…" nas informações
//     adicionais da nota fiscal.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const { pool } = require("../../src/db");
const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/admin.routes").adminRouter);
app.use("/cliente", require("../../src/routes/cliente.routes").clienteRouter);

const r = [];
const ok = (nome, cond) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome); };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const criados = [];
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const HA = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };
    const HC = { Authorization: "Bearer " + jwt.sign({ id: 999999, role: "cliente", condominio_id: condo }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };

    let x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ origem: "nota", condominio_id: condo, tipo: "dedetizacao", forma_pagamento: "x" }) });
    const nota = await x.json();
    if (nota.id) criados.push(nota.id);
    ok("origem 'nota' cria NT-…, aprovado, Peças/Serviço", x.status === 201 && /^NT-\d{6}$/.test(nota.numero) && nota.status === "aprovado" && nota.origem === "nota" && nota.tipo === "pecas" && !!nota.aprovado_em);
    ok("sem condições comerciais", nota.forma_pagamento === null && nota.prazo_entrega === null && nota.garantia === null);

    x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ origem: "qualquer" }) });
    ok("origem desconhecida: 400", x.status === 400);

    x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ condominio_id: condo }) });
    const orc = await x.json();
    if (orc.id) criados.push(orc.id);
    ok("sem origem: continua OR-… em rascunho", x.status === 201 && /^OR-/.test(orc.numero) && orc.status === "rascunho" && orc.origem === "admin");
    // o orçamento comum aprovado: o cliente tem de continuar vendo
    await pool.query("UPDATE orcamentos SET status = 'aprovado' WHERE id = $1", [orc.id]);

    x = await fetch(`${base}/admin/orcamentos/avulsos?limit=300`, { headers: HA });
    const lista = await x.json();
    const arr = Array.isArray(lista) ? lista : (lista.itens || lista.orcamentos || []);
    ok("a lista do admin traz a nota com origem 'nota'", arr.some(o => o.id === nota.id && o.origem === "nota"));

    x = await fetch(`${base}/cliente/orcamentos`, { headers: HC });
    const cl = await x.json();
    const ids = (cl.orcamentos || []).map(o => o.id);
    ok("o cliente não vê a nota na lista", x.status === 200 && !ids.includes(nota.id));
    ok("o cliente continua vendo o orçamento aprovado comum", ids.includes(orc.id));
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}`, { headers: HC });
    ok("o cliente não abre a nota (404)", x.status === 404);
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}/pdf`, { headers: HC });
    ok("o cliente não baixa o PDF da nota (404)", x.status === 404);
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}/responder`, { method: "POST", headers: HC, body: JSON.stringify({ decisao: "aprovar", nome: "Teste", cargo: "Síndico" }) });
    ok("o cliente não responde a nota (404)", x.status === 404);

    const nf = require("../../src/services/nota-fiscal.service");
    const row = (await pool.query("SELECT * FROM orcamentos WHERE id = $1", [nota.id])).rows[0];
    const rowOrc = (await pool.query("SELECT * FROM orcamentos WHERE id = $1", [orc.id])).rows[0];
    ok("informação adicional: vazia na nota sem orçamento, \"Orçamento OR-…\" no comum",
      nf._infoPadrao(row) === "" && nf._infoPadrao(rowOrc) === `Orçamento ${orc.numero}`);
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    if (criados.length) await pool.query("DELETE FROM orcamentos WHERE id = ANY($1::int[])", [criados]);
    srv.closeAllConnections?.();
    await new Promise(res => srv.close(res));
    await pool.end();
    const bons = r.filter(Boolean).length;
    console.log(`\n${bons}/${r.length} passaram`);
    process.exit(bons === r.length ? 0 : 1);
  }
})();
