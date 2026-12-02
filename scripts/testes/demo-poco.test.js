// Demonstração: o poço extravasando pelo admin (02/12/2026).
//
//   node scripts/demo-reuniao.js --reservatorios     (banco de TESTE, uma vez)
//   node scripts/testes/demo-poco.test.js            (leva ~4 min: a regra real
//                                                     pede 3 min de bomba no ladrão)
//
// POST /admin/demo/cenario "extravasando" no JB-POCO → a água sobe até o
// ladrão com a bomba ligada → alerta `extravasamento` + chamado `vazamento` P2
// → o painel da síndica mostra "extravasando". Volta ao normal e o alerta
// resolve. Fecha o chamado no fim.
require("dotenv").config();
const express = require("express");
const jwt = require("jsonwebtoken");

const r = [];
const ok = (nome, cond, extra = "") => r.push([nome + (extra ? ` (${extra})` : ""), !!cond]);
const espera = (ms) => new Promise((res) => setTimeout(res, ms));

(async () => {
  const { pool } = require("../../src/db");
  const { jobDemo } = require("../../src/jobs/demo.job");
  let srv;
  const DEV = "JB-POCO";
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE nome = 'Residencial Jardim Botânico'")).rows[0];
    const cli = (await pool.query("SELECT id FROM usuarios WHERE condominio_id = $1 AND role = 'cliente' LIMIT 1", [condo.id])).rows[0];
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];

    const app = express();
    app.use(express.json());
    app.use("/admin", require("../../src/routes/admin.routes").adminRouter);
    app.use("/cliente", require("../../src/routes/cliente.routes").clienteRouter);
    srv = app.listen(0);
    const base = `http://127.0.0.1:${srv.address().port}`;
    const tAdm = jwt.sign({ id: adm.id, role: adm.role }, process.env.JWT_SECRET, { expiresIn: "15m" });
    const tCli = jwt.sign({ id: cli.id, role: "cliente", condominio_id: condo.id }, process.env.JWT_SECRET, { expiresIn: "15m" });
    const H = (t) => ({ Authorization: `Bearer ${t}`, "Content-Type": "application/json" });
    const cenario = (device_id, modo) =>
      fetch(`${base}/admin/demo/cenario`, { method: "POST", headers: H(tAdm), body: JSON.stringify({ device_id, modo }) });
    const alerta = async () => (await pool.query(
      "SELECT id FROM alertas WHERE device_id = $1 AND tipo = 'extravasamento' AND status = 'aberto'", [DEV])).rows[0];
    const chamado = async () => (await pool.query(
      "SELECT id, prioridade, titulo FROM chamados WHERE condominio_id = $1 AND categoria = 'vazamento' AND status NOT IN ('fechado','cancelado')",
      [condo.id])).rows[0];

    await pool.query("UPDATE chamados SET status = 'fechado' WHERE condominio_id = $1 AND categoria = 'vazamento' AND status NOT IN ('fechado','cancelado')", [condo.id]);

    const d = await (await fetch(`${base}/admin/demo`, { headers: H(tAdm) })).json();
    const poco = d.reservatorios.find((x) => x.device_id === DEV);
    ok("o poço aparece no admin com Normal e Extravasando", poco && JSON.stringify(poco.modos) === '["normal","extravasando"]');
    ok("a Reserva de Incêndio saiu", !d.reservatorios.some((x) => x.device_id === "JB-INCENDIO") && d.reservatorios.length === 4);
    ok("poço não aceita Sem água", (await cenario(DEV, "vazio")).status === 400);
    ok("Torre não aceita Extravasando", (await cenario("JB-TORRE-A", "extravasando")).status === 400);

    ok("POST extravasando responde 200", (await cenario(DEV, "extravasando")).status === 200);
    const t0 = Date.now();
    let chegouNoLadrao = null, abriu = null;
    while (Date.now() - t0 < 7 * 60e3) {
      await jobDemo();
      const u = (await pool.query("SELECT nivel_pct, bomba_ligada FROM leituras WHERE device_id = $1 ORDER BY criado_em DESC LIMIT 1", [DEV])).rows[0];
      if (!chegouNoLadrao && u.nivel_pct >= 94) chegouNoLadrao = Date.now();
      if (await alerta()) { abriu = Date.now(); break; }
      await espera(15_000);
    }
    ok("a água subiu até o ladrão com a bomba ligada", !!chegouNoLadrao);
    ok("abriu o alerta de extravasamento depois de ~3 min no ladrão", abriu && (abriu - chegouNoLadrao) >= 2.5 * 60e3,
      abriu ? `${Math.round((abriu - chegouNoLadrao) / 1000)} s no ladrão` : "não abriu");
    const ch = await chamado();
    ok("chamado [AUTO] de vazamento P2", ch && ch.prioridade === "p2", ch?.titulo);

    const st = await (await fetch(`${base}/cliente/status`, { headers: H(tCli) })).json();
    ok("o painel da síndica recebe o alerta aberto", (st.alertas_abertos || []).some((a) => a.device_id === DEV && a.tipo === "extravasamento"));

    await cenario(DEV, "normal");
    let resolveu = false;
    for (let i = 0; i < 10; i++) {
      await jobDemo();
      if (!(await alerta())) { resolveu = true; break; }
    }
    ok("de volta ao normal a água desce e o alerta resolve", resolveu);

    await pool.query("UPDATE chamados SET status = 'fechado' WHERE condominio_id = $1 AND categoria = 'vazamento' AND status NOT IN ('fechado','cancelado')", [condo.id]);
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
