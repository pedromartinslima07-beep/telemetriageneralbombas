// src/services/demo.service.js — condomínio de demonstração (reunião com síndico)
//
// Um condomínio "de mentira" que vive no banco de verdade, para mostrar o
// painel do cliente funcionando em qualquer celular, sem notebook. Quem liga é
// a config `demo.condominio_id` (0 = desligado):
//
//   - src/jobs/demo.job.js grava uma leitura por minuto em cada reservatório
//     desse condomínio, seguindo as curvas abaixo;
//   - src/jobs/offline.job.js PULA esse condomínio — se o job de demo parar,
//     ninguém recebe chamado [AUTO] nem WhatsApp de um prédio que não existe.
//
// As leituras são gravadas direto em `leituras`, sem passar por
// POST /telemetria: a rota de verdade dispara e-mail de alerta e abre chamado.
//
// Criar e apagar o condomínio: scripts/demo-reuniao.js.
//
// As curvas são função do RELÓGIO, então o histórico semeado pelo script e as
// leituras do job emendam sem degrau.

const { LIMIARES_NIVEL } = require("../config");

const H = 3600_000;
const fase = (ts, periodoMs, deslocMs = 0) =>
  ((((ts + deslocMs) % periodoMs) + periodoMs) % periodoMs) / periodoMs;
// Hora do dia em São Paulo (UTC-3), 0..24.
const horaSP = (ts) => (((ts / H - 3) % 24) + 24) % 24;
// Oscilação determinística (sem Math.random: gráfico repetível).
const ruido = (ts, k) => Math.sin((ts / 600_000) * 1.7 + k) * 0.6 + Math.sin(ts / 1_800_000 + k * 2) * 0.4;

const ADC_ZERO = 620;
const ADC_POR_METRO = 1000;

const RESERVATORIOS = [
  {
    device_id: "JB-TORRE-A",
    nome: "Caixa Superior Torre A",
    tipo: "superior",
    altura_total_m: 2.0,
    curva(ts) {
      // 4h: enche em 30 min (68→93), consome em 3h30
      const f = fase(ts, 4 * H);
      const enche = 0.125;
      if (f < enche) return { pct: 68 + 25 * (f / enche), bomba: true };
      return { pct: 93 - 25 * ((f - enche) / (1 - enche)), bomba: false };
    },
  },
  {
    device_id: "JB-TORRE-B",
    nome: "Caixa Superior Torre B",
    tipo: "superior",
    altura_total_m: 2.0,
    curva(ts) {
      // 90 min: enche em 20 min (52→88), consome em 70 min. Período curto de
      // propósito: numa reunião de 1h a bomba liga na tela.
      const f = fase(ts, 1.5 * H, 0.4 * H);
      const enche = 20 / 90;
      if (f < enche) return { pct: 52 + 36 * (f / enche), bomba: true };
      return { pct: 88 - 36 * ((f - enche) / (1 - enche)), bomba: false };
    },
  },
  {
    device_id: "JB-CISTERNA",
    nome: "Cisterna",
    tipo: "inferior",
    altura_total_m: 3.0,
    curva(ts) {
      // Enchida pela rua: 64–76%, seguindo o consumo do dia. Até 02/12/2026
      // ficava em 31–39% (abaixo dos 45%) e virava a manchete do painel o
      // tempo todo — o alerta que o Pedro gera no admin ficava escondido
      // atrás dela. Agora o prédio nasce "abastecido" e o problema da
      // reunião é o que vira manchete.
      const dia = Math.sin(((horaSP(ts) - 3) / 24) * 2 * Math.PI);
      return { pct: 70 + 6 * dia, bomba: false };
    },
  },
  {
    // Caixa enchida pela bomba do poço artesiano (troca da Reserva de
    // Incêndio, 02/12/2026). O risco típico é a boia falhar e a bomba seguir
    // ligada: a água sobe até o ladrão e sai pelo cano — extravasamento.
    device_id: "JB-POCO",
    nome: "Reservatório do Poço",
    tipo: "outro",
    altura_total_m: 2.0,
    ladrao_m: 1.9, // altura_extravasor_m (95%): liga a detecção real de extravasamento
    modos: ["normal", "extravasando"],
    curva(ts) {
      // 2h: a bomba do poço enche em 20 min (62→88), consome em 1h40.
      const f = fase(ts, 2 * H, 0.7 * H);
      const enche = 20 / 120;
      if (f < enche) return { pct: 62 + 26 * (f / enche), bomba: true };
      return { pct: 88 - 26 * ((f - enche) / (1 - enche)), bomba: false };
    },
  },
];

const nivelFromPct = (pct) => {
  if (pct >= 70) return "alto";
  if (pct >= LIMIARES_NIVEL.baixo) return "medio";
  if (pct >= LIMIARES_NIVEL.critico) return "baixo";
  return "muito_baixo";
};

// Leitura simulada de um reservatório (índice k) no instante ts.
function leituraDemo(res, ts, k) {
  const b = res.curva(ts);
  const pct = Math.round(Math.max(0, Math.min(100, b.pct + ruido(ts, k))));
  const adc = Math.round(ADC_ZERO + (pct / 100) * res.altura_total_m * ADC_POR_METRO);
  const rms = b.bomba
    ? 420 + Math.round(Math.abs(ruido(ts, k + 9)) * 40)
    : Math.round(Math.abs(ruido(ts, k + 5)) * 6);
  return { ts: new Date(ts), pct, nivel: nivelFromPct(pct), bomba: b.bomba, adc, rms };
}

// ── Cenário escolhido no admin (02/12/2026) ───────────────────────────────
// Na reunião o Pedro escolhe, por reservatório, "normal" (a curva acima),
// "baixo" ou "vazio" (sem água) — ou, no poço, "extravasando" (a boia falhou,
// a bomba não desliga e a água fica no ladrão). A água NÃO salta para o alvo: desce ou sobe
// alguns pontos por leitura, para a síndica ver o tubo andar no celular e o
// chamado abrir quando cruza 45% — como numa falta de água de verdade, só que
// em minutos. Voltar para "normal" enche com a bomba ligada até reencontrar
// a curva.
const MODOS = ["normal", "baixo", "vazio", "extravasando"];
const MODOS_PADRAO = ["normal", "baixo", "vazio"];
const ALVO_MODO = { baixo: 30, vazio: 3 };
const PCT_NO_LADRAO = 96; // 1,92 m numa caixa de 2 m com ladrão a 1,90 m
const modosDe = (res) => res.modos || MODOS_PADRAO;
const PASSO_DESCE = 7; // pontos por leitura (a cada 10 s no modo de transição): 80% → 45% em ~50 s
const PASSO_SOBE = 10; // a bomba enche mais rápido do que o consumo esvazia (02/12: era 3, ~10 min para voltar; a reunião pede menos de 1 min)

// "demo.cenario" é JSON {device_id: modo}. Qualquer coisa inválida = normal.
function lerCenario(texto) {
  let obj = {};
  try { obj = JSON.parse(texto || "{}") || {}; } catch { obj = {}; }
  const out = {};
  for (const r of RESERVATORIOS) {
    const m = obj[r.device_id];
    out[r.device_id] = modosDe(r).includes(m) ? m : "normal";
  }
  return out;
}

function _leituraEm(res, ts, k, pct, bomba) {
  pct = Math.round(Math.max(0, Math.min(100, pct)));
  const adc = Math.round(ADC_ZERO + (pct / 100) * res.altura_total_m * ADC_POR_METRO);
  const rms = bomba
    ? 420 + Math.round(Math.abs(ruido(ts, k + 9)) * 40)
    : Math.round(Math.abs(ruido(ts, k + 5)) * 6);
  return { ts: new Date(ts), pct, nivel: nivelFromPct(pct), bomba, adc, rms };
}

// Próxima leitura considerando o cenário. `ultimoPct` = a última gravada
// (null = sem histórico). `sincronizado` = está seguindo a curva normal.
function leituraComCenario(res, ts, k, ultimoPct, modo) {
  const curva = leituraDemo(res, ts, k);
  if (ultimoPct == null) return { ...curva, sincronizado: modo === "normal" };

  if (modo === "extravasando") {
    // Bomba ligada o tempo todo; a água sobe até o ladrão e para ali (o
    // excesso sai pelo cano), oscilando 1 ponto.
    if (ultimoPct < PCT_NO_LADRAO - PASSO_SOBE) {
      return { ..._leituraEm(res, ts, k, ultimoPct + PASSO_SOBE, true), sincronizado: false };
    }
    return { ..._leituraEm(res, ts, k, PCT_NO_LADRAO + Math.round(ruido(ts, k)), true), sincronizado: false };
  }

  const alvo = ALVO_MODO[modo];
  if (alvo == null) {
    const dif = curva.pct - ultimoPct;
    if (Math.abs(dif) <= PASSO_SOBE + 1) return { ...curva, sincronizado: true };
    return dif > 0
      ? { ..._leituraEm(res, ts, k, ultimoPct + PASSO_SOBE, true), sincronizado: false }
      : { ..._leituraEm(res, ts, k, ultimoPct - PASSO_DESCE, false), sincronizado: false };
  }
  if (ultimoPct > alvo + PASSO_DESCE) {
    return { ..._leituraEm(res, ts, k, ultimoPct - PASSO_DESCE, false), sincronizado: false };
  }
  return { ..._leituraEm(res, ts, k, alvo + Math.round(ruido(ts, k)), false), sincronizado: false };
}

module.exports = {
  RESERVATORIOS, leituraDemo, leituraComCenario, lerCenario, modosDe, MODOS, ADC_ZERO, ADC_POR_METRO,
};
