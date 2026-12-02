// src/jobs/demo.job.js — alimenta o condomínio de demonstração
//
// A cada minuto, se a config `demo.condominio_id` > 0, grava uma leitura em
// cada reservatório daquele condomínio cujo device_id tem curva em
// src/services/demo.service.js. Com a config em 0 não faz nada (só lê a config).
//
// Ver o cabeçalho de demo.service.js para o porquê de não usar POST /telemetria.

const { pool } = require("../db");
const { getConfigInt } = require("../services/config.service");
const { RESERVATORIOS, leituraDemo } = require("../services/demo.service");

const INTERVALO_MS = 60_000;

async function jobDemo() {
  const condoId = await getConfigInt("demo.condominio_id", 0);
  if (!condoId) return { ok: true, ativo: false };

  const devices = RESERVATORIOS.map((r) => r.device_id);
  const existentes = await pool.query(
    "SELECT device_id FROM reservatorios WHERE condominio_id = $1 AND device_id = ANY($2)",
    [condoId, devices]
  );
  const presentes = new Set(existentes.rows.map((r) => r.device_id));

  const ts = Date.now();
  let gravadas = 0;
  for (const [k, res] of RESERVATORIOS.entries()) {
    if (!presentes.has(res.device_id)) continue;
    const l = leituraDemo(res, ts, k);
    await pool.query(
      `INSERT INTO leituras (device_id, nivel, nivel_pct, bomba_ligada, adc_raw, bomba_rms, criado_em)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [res.device_id, l.nivel, l.pct, l.bomba, l.adc, l.rms, l.ts]
    );
    await pool.query("UPDATE reservatorios SET last_seen = $2 WHERE device_id = $1", [res.device_id, l.ts]);
    gravadas++;
  }
  return { ok: true, ativo: true, condominio_id: condoId, gravadas };
}

function startDemoScheduler() {
  async function tick() {
    try {
      await jobDemo();
    } catch (e) {
      console.error("❌ Job DEMO falhou:", e.message);
    } finally {
      setTimeout(tick, INTERVALO_MS);
    }
  }
  setTimeout(tick, 5_000);
}

module.exports = { jobDemo, startDemoScheduler };
