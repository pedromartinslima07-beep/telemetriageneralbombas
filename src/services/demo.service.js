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
      // Entrada da rua não dá conta: faixa baixa, 31–39%, seguindo o dia.
      const dia = Math.sin(((horaSP(ts) - 3) / 24) * 2 * Math.PI);
      return { pct: 35 + 4 * dia, bomba: false };
    },
  },
  {
    device_id: "JB-INCENDIO",
    nome: "Reserva de Incêndio",
    tipo: "outro",
    altura_total_m: 2.5,
    curva() {
      return { pct: 96, bomba: false };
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

module.exports = { RESERVATORIOS, leituraDemo, ADC_ZERO, ADC_POR_METRO };
