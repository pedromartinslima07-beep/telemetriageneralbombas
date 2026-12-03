// src/jobs/demo.job.js — alimenta o condomínio de demonstração
//
// Se a config `demo.condominio_id` > 0, grava uma leitura em cada reservatório
// daquele condomínio cujo device_id tem curva em src/services/demo.service.js.
// Com a config em 0 não faz nada (só lê a config).
//
// O cenário de cada reservatório (`demo.cenario`, escolhido no admin em
// Configurações → Operacional) desvia a curva: "baixo"/"vazio" fazem a água
// descer até o alvo, e cruzar os limiares abre alerta e chamado [AUTO] como a
// telemetria de verdade — para a síndica ver o chamado nascer ao vivo.
//
// ⚠️ O alerta só é avaliado para reservatório FORA do normal. A Cisterna da
// demonstração vive entre 31% e 39% (abaixo dos 45%) no modo normal; avaliar
// sempre abriria um chamado sozinho no minuto do deploy.
//
// Extravasamento (o poço, 02/12/2026): reservatório com ladrão cadastrado
// passa pela MESMA regra da telemetria (`avaliarExtravasor`, com as configs
// `telemetria.extravasor_*`): nível no ladrão com a bomba ligada por 3 min
// abre alerta e chamado de vazamento P2. Avaliado sempre — no modo normal o
// poço não passa de 88%, longe do ladrão (95%).
//
// ⚠️ Sem e-mail. A rota real (POST /telemetria) manda o e-mail de alerta para
// a equipe; aqui é só alerta + chamado, que o --apagar do script remove.
//
// Ver o cabeçalho de demo.service.js para o porquê de não usar POST /telemetria.

const { pool } = require("../db");
const { getConfig, getConfigInt } = require("../services/config.service");
const { upsertAlertaAberto } = require("../services/alertas.service");
const { abrirChamadoAuto } = require("../services/chamados.service");
const { RESERVATORIOS, leituraComCenario, lerCenario } = require("../services/demo.service");
const { avaliarExtravasor, alturaAguaM } = require("../services/extravasor.service");
const { LIMIARES_NIVEL } = require("../config");

const INTERVALO_MS = 60_000;
const INTERVALO_TRANSICAO_MS = 10_000; // enquanto a água anda, leitura a cada 10 s (o painel da síndica lê a cada 10 s)
const RESOLVE_PCT = LIMIARES_NIVEL.baixo + 5; // mesma histerese da rota real
const DEMO_EXTRAVASOR_MIN = 2;       // real: telemetria.extravasor_minutos (10)
const DEMO_EXTRAVASOR_BOMBA_MIN = 1; // real: telemetria.extravasor_bomba_minutos (3)

const TIPOS_NIVEL = ["nivel_baixo", "nivel_muito_baixo"];

async function alertasDemo(condoId, res, pct, modo, sincronizado) {
  const abertos = (await pool.query(
    `SELECT tipo FROM alertas WHERE device_id = $1 AND status = 'aberto' AND tipo = ANY($2::text[])`,
    [res.device_id, TIPOS_NIVEL]
  )).rows.map((r) => r.tipo);

  if (modo === "normal") {
    if (abertos.length && (pct >= RESOLVE_PCT || sincronizado)) {
      await pool.query(
        `UPDATE alertas SET status = 'resolvido'
          WHERE device_id = $1 AND status = 'aberto' AND tipo = ANY($2::text[])`,
        [res.device_id, TIPOS_NIVEL]
      );
    } else if (abertos.includes("nivel_muito_baixo") && pct >= LIMIARES_NIVEL.critico + 5) {
      // Enchendo de volta: desce um degrau aos 25%, como a histerese da rota
      // real. Sem isto o painel dizia "abaixo de 20%, urgência" a 30%.
      await pool.query(
        `UPDATE alertas SET status = 'resolvido'
          WHERE device_id = $1 AND status = 'aberto' AND tipo = 'nivel_muito_baixo'`,
        [res.device_id]
      );
      await upsertAlertaAberto(res.device_id, "nivel_baixo", `Nível baixo detectado no dispositivo ${res.device_id}`);
    }
    return;
  }

  const alvo = pct < LIMIARES_NIVEL.critico ? "nivel_muito_baixo"
             : pct < LIMIARES_NIVEL.baixo   ? "nivel_baixo"
             : null;
  if (!alvo) return;
  // Fora do normal a água só desce: nunca "melhora" de muito baixo para baixo.
  if (alvo === "nivel_baixo" && abertos.includes("nivel_muito_baixo")) return;

  const outros = TIPOS_NIVEL.filter((t) => t !== alvo && abertos.includes(t));
  if (outros.length) {
    await pool.query(
      `UPDATE alertas SET status = 'resolvido'
        WHERE device_id = $1 AND status = 'aberto' AND tipo = ANY($2::text[])`,
      [res.device_id, outros]
    );
  }

  // Mesmos textos e prioridades de POST /telemetria.
  const msg = alvo === "nivel_baixo"
    ? `Nível baixo detectado no dispositivo ${res.device_id}`
    : `NÍVEL MUITO BAIXO detectado no dispositivo ${res.device_id}`;
  const r = await upsertAlertaAberto(res.device_id, alvo, msg);
  if (r.action !== "inserted") return;
  await abrirChamadoAuto({
    condominio_id: condoId,
    titulo: `[AUTO] ${msg}`,
    descricao: `Alerta automático de telemetria — ${msg} (reservatório ${res.nome}, ${pct}%).`,
    prioridade: alvo === "nivel_baixo" ? "p3" : "p2",
    categoria: "nivel_baixo",
  });
}

async function extravasamentoDemo(condoId, res, linha, l) {
  if (linha.altura_extravasor_m == null) return;
  // Mesma regra, relógio de reunião: 1 min no ladrão com a bomba ligada (a
  // telemetria real usa 3) e 2 min sem ela (real: 10). Tolerância e histerese
  // seguem as configs de verdade.
  const cfg = {
    minutos:      DEMO_EXTRAVASOR_MIN,
    bombaMinutos: DEMO_EXTRAVASOR_BOMBA_MIN,
    toleranciaCm: await getConfigInt("telemetria.extravasor_tolerancia_cm", 2),
    histereseCm:  await getConfigInt("telemetria.extravasor_histerese_cm", 3),
  };
  const ext = avaliarExtravasor({
    alturaAgua: alturaAguaM(l.adc, linha),
    ladrao:     linha.altura_extravasor_m,
    bombaLigada: l.bomba,
    desde:      linha.extravasor_desde,
    bombaDesde: linha.extravasor_bomba_desde,
    lastSeen:   linha.last_seen,
    agora:      l.ts,
    cfg,
  });
  const _t = (x) => (x ? new Date(x).getTime() : null);
  if (_t(ext.desde) !== _t(linha.extravasor_desde) || _t(ext.bombaDesde) !== _t(linha.extravasor_bomba_desde)) {
    await pool.query(
      `UPDATE reservatorios SET extravasor_desde = $2::timestamptz, extravasor_bomba_desde = $3::timestamptz
        WHERE device_id = $1`,
      [res.device_id, ext.desde, ext.bombaDesde]
    );
  }
  if (ext.disparo) {
    // Mesmos textos, categoria e prioridade de POST /telemetria.
    const comBomba = ext.disparo === "bomba";
    const msg = comBomba
      ? `EXTRAVASAMENTO: nível no ladrão com a bomba ligada no dispositivo ${res.device_id}`
      : `Extravasamento: nível no ladrão no dispositivo ${res.device_id}`;
    const r = await upsertAlertaAberto(res.device_id, "extravasamento", msg);
    if (r.action === "inserted") {
      await abrirChamadoAuto({
        condominio_id: condoId,
        titulo: `[AUTO] ${msg}`,
        descricao: `Alerta automático de telemetria — ${msg} (reservatório ${res.nome}).`,
        prioridade: comBomba ? "p2" : "p3",
        categoria: "vazamento",
      });
    }
  } else if (!ext.noLadrao) {
    await pool.query(
      `UPDATE alertas SET status = 'resolvido'
        WHERE device_id = $1 AND tipo = 'extravasamento' AND status = 'aberto'`,
      [res.device_id]
    );
  }
}

async function jobDemo() {
  const condoId = await getConfigInt("demo.condominio_id", 0);
  if (!condoId) return { ok: true, ativo: false, transicao: false };

  const cenario = lerCenario(await getConfig("demo.cenario", ""));
  const devices = RESERVATORIOS.map((r) => r.device_id);
  const existentes = await pool.query(
    `SELECT r.device_id, r.last_seen, r.adc_zero, r.adc_por_metro, r.altura_extravasor_m,
            r.extravasor_desde, r.extravasor_bomba_desde,
            (SELECT l.nivel_pct FROM leituras l WHERE l.device_id = r.device_id
              ORDER BY l.criado_em DESC LIMIT 1) AS ultimo_pct
       FROM reservatorios r
      WHERE r.condominio_id = $1 AND r.device_id = ANY($2)`,
    [condoId, devices]
  );
  const linhas = new Map(existentes.rows.map((r) => [r.device_id, r]));

  const ts = Date.now();
  let gravadas = 0;
  let transicao = false;
  for (const [k, res] of RESERVATORIOS.entries()) {
    if (!linhas.has(res.device_id)) continue;
    const modo = cenario[res.device_id];
    const u = linhas.get(res.device_id).ultimo_pct;
    const l = leituraComCenario(res, ts, k, u == null ? null : Number(u), modo);
    if (!l.sincronizado) transicao = true;
    await pool.query(
      `INSERT INTO leituras (device_id, nivel, nivel_pct, bomba_ligada, adc_raw, bomba_rms, criado_em)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [res.device_id, l.nivel, l.pct, l.bomba, l.adc, l.rms, l.ts]
    );
    await pool.query("UPDATE reservatorios SET last_seen = $2 WHERE device_id = $1", [res.device_id, l.ts]);
    gravadas++;
    try {
      if (modo !== "extravasando") await alertasDemo(condoId, res, l.pct, modo, l.sincronizado);
      await extravasamentoDemo(condoId, res, linhas.get(res.device_id), l);
    } catch (e) {
      console.error(`[demo] alerta ${res.device_id}:`, e.message);
    }
  }
  return { ok: true, ativo: true, condominio_id: condoId, gravadas, transicao };
}

function startDemoScheduler() {
  async function tick() {
    let espera = INTERVALO_MS;
    try {
      const r = await jobDemo();
      if (r.transicao) espera = INTERVALO_TRANSICAO_MS;
    } catch (e) {
      console.error("❌ Job DEMO falhou:", e.message);
    } finally {
      setTimeout(tick, espera);
    }
  }
  setTimeout(tick, 5_000);
}

module.exports = { jobDemo, startDemoScheduler };
