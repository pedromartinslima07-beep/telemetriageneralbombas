// Condomínio de demonstração: cenário do admin + orçamentos (02/12/2026).
//
//   node scripts/demo-reuniao.js --email demo-sindica@teste.local   (uma vez)
//   node scripts/testes/demo-cenario.test.js
//
// Roda contra o banco de TESTE, nas rotas de verdade (Express + JWT):
// 1. leituraComCenario (regra pura): desce, para no alvo, volta enchendo.
// 2. POST /admin/demo/cenario "vazio" → a água desce a cada job, abre alerta e
//    chamado [AUTO] ao cruzar 45%, escala ao cruzar 20%; "normal" → enche com
//    a bomba e resolve o alerta.
// 3. Os 3 orçamentos DEMO- no GET /cliente/orcamentos, detalhe e PDF.
// Deixa o cenário em normal e fecha o chamado que abriu.
require("dotenv").config();
const express = require("express");
const jwt = require("jsonwebtoken");
const { RESERVATORIOS, leituraComCenario } = require("../../src/services/demo.service");

const r = [];
const ok = (nome, cond, extra = "") => r.push([nome + (extra ? ` (${extra})` : ""), !!cond]);

// ── 1. Regra pura ─────────────────────────────────────────────────────────
{
  const res = RESERVATORIOS[0];
  const ts = Date.UTC(2026, 11, 2, 15);
  let l = leituraComCenario(res, ts, 0, 80, "vazio");
  ok("vazio: desce 4 pontos por leitura, bomba desligada", l.pct === 76 && l.bomba === false && !l.sincronizado);
  l = leituraComCenario(res, ts, 0, 5, "vazio");
  ok("vazio: para perto de 3%", l.pct >= 2 && l.pct <= 4);
  l = leituraComCenario(res, ts, 0, 10, "normal");
  ok("normal abaixo da curva: enche com a bomba ligada", l.pct === 13 && l.bomba === true && !l.sincronizado);
  l = leituraComCenario(res, ts, 0, 33, "baixo");
  ok("baixo: fica perto de 30%", l.pct >= 29 && l.pct <= 31);
}

(async () => {
  const { pool } = require("../../src/db");
  const { jobDemo } = require("../../src/jobs/demo.job");
  let srv;
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE nome = 'Residencial Jardim Botânico'")).rows[0];
    const cli = condo && (await pool.query("SELECT id FROM usuarios WHERE condominio_id = $1 AND role = 'cliente' LIMIT 1", [condo.id])).rows[0];
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    if (!condo || !cli || !adm) throw new Error("rode scripts/demo-reuniao.js --email demo-sindica@teste.local antes");

    const app = express();
    app.use(express.json());
    app.use("/admin", require("../../src/routes/admin.routes").adminRouter);
    app.use("/cliente", require("../../src/routes/cliente.routes").clienteRouter);
    srv = app.listen(0);
    const base = `http://127.0.0.1:${srv.address().port}`;
    const tAdm = jwt.sign({ id: adm.id, role: adm.role }, process.env.JWT_SECRET, { expiresIn: "5m" });
    const tCli = jwt.sign({ id: cli.id, role: "cliente", condominio_id: condo.id }, process.env.JWT_SECRET, { expiresIn: "5m" });
    const H = (t) => ({ Authorization: `Bearer ${t}`, "Content-Type": "application/json" });
    const cenario = (device_id, modo) =>
      fetch(`${base}/admin/demo/cenario`, { method: "POST", headers: H(tAdm), body: JSON.stringify({ device_id, modo }) });

    const DEV = "JB-TORRE-A";
    const pctDe = (d) => d.reservatorios.find((x) => x.device_id === DEV).nivel_pct;
    const alertas = async () => (await pool.query(
      "SELECT tipo FROM alertas WHERE device_id = $1 AND status = 'aberto' AND tipo LIKE 'nivel_%'", [DEV])).rows.map((x) => x.tipo);
    const chamadoNivel = async () => (await pool.query(
      "SELECT id, prioridade FROM chamados WHERE condominio_id = $1 AND categoria = 'nivel_baixo' AND status NOT IN ('fechado','cancelado')",
      [condo.id])).rows[0];

    // Começa limpo: cenário normal, sem chamado de nível aberto.
    await cenario(DEV, "normal");
    await pool.query("UPDATE chamados SET status = 'fechado' WHERE condominio_id = $1 AND categoria = 'nivel_baixo' AND status NOT IN ('fechado','cancelado')", [condo.id]);

    // ── 2. Cenário ──
    let resp = await fetch(`${base}/admin/demo`, { headers: H(tAdm) });
    let d = await resp.json();
    ok("GET /admin/demo lista os 4 reservatórios", resp.status === 200 && d.ativo && d.reservatorios.length === 4);
    ok("cenário inválido é recusado", (await cenario(DEV, "seco")).status === 400);

    resp = await cenario(DEV, "vazio");
    d = await resp.json();
    const p0 = pctDe(d);
    ok("POST vazio responde 200 e já desce", resp.status === 200 && d.reservatorios.find((x) => x.device_id === DEV).modo === "vazio", `${p0}%`);

    let viuBaixo = false;
    for (let i = 0; i < 40; i++) {
      await jobDemo();
      const pct = (await pool.query("SELECT nivel_pct FROM leituras WHERE device_id = $1 ORDER BY criado_em DESC LIMIT 1", [DEV])).rows[0].nivel_pct;
      if (pct < 45 && pct >= 20 && (await alertas()).includes("nivel_baixo")) viuBaixo = true;
      if (pct <= 4) break;
    }
    const ch = await chamadoNivel();
    ok("abaixo de 45% abriu alerta nivel_baixo", viuBaixo);
    ok("abaixo de 20% ficou só o nivel_muito_baixo", JSON.stringify(await alertas()) === '["nivel_muito_baixo"]');
    ok("chamado [AUTO] aberto e escalado para p2", ch && ch.prioridade === "p2");

    resp = await fetch(`${base}/cliente/status`, { headers: H(tCli) });
    const st = await resp.json();
    const torre = st.reservatorios.find((x) => x.device_id === DEV);
    ok("o painel da síndica vê a Torre A vazia", torre && torre.ultima_leitura.nivel_pct <= 4, `${torre?.ultima_leitura?.nivel_pct}%`);

    await cenario(DEV, "normal");
    let sinc = false;
    for (let i = 0; i < 40; i++) {
      const j = await jobDemo();
      const ultima = (await pool.query("SELECT nivel_pct, bomba_ligada FROM leituras WHERE device_id = $1 ORDER BY criado_em DESC LIMIT 1", [DEV])).rows[0];
      if (i === 0) ok("voltar ao normal enche com a bomba ligada", ultima.bomba_ligada === true);
      if ((await alertas()).length === 0) { sinc = true; break; }
      if (!j.transicao) break;
    }
    ok("de volta ao normal o alerta resolve", sinc);
    ok("o chamado continua aberto até a equipe fechar", !!(await chamadoNivel()));

    // ── 3. Orçamentos ──
    resp = await fetch(`${base}/cliente/orcamentos`, { headers: H(tCli) });
    const lo = await resp.json();
    const demo = (lo.orcamentos || []).filter((o) => o.numero.startsWith("DEMO-"));
    ok("a síndica vê os 3 orçamentos", demo.length === 3, demo.map((o) => `${o.numero} ${o.status} ${o.valor_total}`).join(" · "));
    ok("dois aguardando resposta vêm primeiro", demo[0].status === "enviado" && demo[1].status === "enviado");
    for (const o of demo) {
      const det = await fetch(`${base}/cliente/orcamentos/${o.id}`, { headers: H(tCli) });
      const pdf = await fetch(`${base}/cliente/orcamentos/${o.id}/pdf`, { headers: H(tCli) });
      const ct = pdf.headers.get("content-type") || "";
      ok(`${o.numero}: detalhe e PDF`, det.status === 200 && pdf.status === 200 && ct.includes("pdf"), `${det.status}/${pdf.status} ${ct}`);
    }

    // Limpa o chamado deste teste.
    await pool.query("UPDATE chamados SET status = 'fechado' WHERE condominio_id = $1 AND categoria = 'nivel_baixo' AND status NOT IN ('fechado','cancelado')", [condo.id]);
  } catch (e) {
    ok("sem erro: " + e.message, false);
  } finally {
    if (srv) srv.close();
    await pool.end();
    for (const [n, c] of r) console.log(`${c ? "✓" : "✗"} ${n}`);
    const f = r.filter(([, c]) => !c).length;
    console.log(`\n${r.length - f}/${r.length}`);
    process.exit(f ? 1 : 0);
  }
})();
