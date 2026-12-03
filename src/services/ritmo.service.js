// src/services/ritmo.service.js — para onde o reservatório está indo
//
// Alimenta o painel do cliente (GET /cliente/status → reservatorios[].ritmo):
// a tendência da última hora e, quando a conta é confiável, quanto tempo a
// água dura no ritmo de agora ou quanto falta para encher.
//
// ⚠️ NÚMERO DE AUTONOMIA ERRADO É PIOR QUE NENHUM. O síndico lê "dura cerca
// de 14 h" como promessa. Por isso cada regra abaixo é um motivo para NÃO
// mostrar, e na dúvida o campo volta null e o painel cala.
//
// Função pura (recebe as leituras, não consulta o banco): testável sem
// Postgres — ver scripts/testes/ritmo.test.js.

const JANELA_MIN = 60;          // tendência e ritmo olham a última hora
const COBERTURA_MIN = 45;       // a janela precisa ter pelo menos isto de leitura
const MIN_PONTOS = 3;
const ESTAVEL_PTS = 3;          // menos que isto de variação na hora = estável
const RITMO_MIN_PTS_H = 1;      // queda mais lenta que 1 pt/h não vira autonomia
const AUTONOMIA_MAX_MIN = 48 * 60;
const SALTO_PTS = 4;            // subida entre leituras vizinhas = reposição no meio
const CHEIA_FOLGA_PTS = 5;
const RECENTE_MIN = 10;

// Regressão linear simples: inclinação em pontos percentuais por hora.
function inclinacaoPtsHora(pts) {
  const n = pts.length;
  const t0 = pts[0].t;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of pts) {
    const x = (p.t - t0) / 3600e3;
    sx += x; sy += p.v; sxx += x * x; sxy += x * p.v;
  }
  const den = n * sxx - sx * sx;
  return den === 0 ? 0 : (n * sxy - sx * sy) / den;
}

/**
 * @param {Array<{criado_em: Date|string, nivel_pct: number, bomba_ligada: boolean|null}>} leituras
 *        das últimas 24 h, em ordem crescente de tempo
 * @param {{ agora?: number }} [opts]
 * @returns {null | { tendencia: 'sobe'|'desce'|'estavel', delta_pts: number,
 *                    autonomia_min: number|null, cheia_em_min: number|null,
 *                    subida_recente_pts: number }}
 */
function calcularRitmo(leituras, { agora = Date.now() } = {}) {
  if (!Array.isArray(leituras) || leituras.length < MIN_PONTOS) return null;

  const todos = leituras
    .map(l => ({ t: new Date(l.criado_em).getTime(), v: Number(l.nivel_pct), b: l.bomba_ligada ?? null }))
    .filter(p => Number.isFinite(p.t) && Number.isFinite(p.v))
    .sort((a, b) => a.t - b.t);

  const janela = todos.filter(p => p.t >= agora - JANELA_MIN * 60e3);
  if (janela.length < MIN_PONTOS) return null;
  const cobertura = (janela[janela.length - 1].t - janela[0].t) / 60e3;
  if (cobertura < COBERTURA_MIN) return null;

  const ultimo = janela[janela.length - 1];
  const delta = Math.round(ultimo.v - janela[0].v);
  const tendencia = Math.abs(delta) < ESTAVEL_PTS ? "estavel" : delta > 0 ? "sobe" : "desce";

  let autonomia_min = null;
  let cheia_em_min = null;

  if (tendencia === "desce") {
    // A queda tem de ser limpa: bomba desligada (ou sem sensor de bomba) na
    // janela inteira, e nenhum salto para cima entre leituras vizinhas —
    // senão o ritmo mistura consumo com reposição e o número mente.
    const bombaLigou = janela.some(p => p.b === true);
    let salto = false;
    for (let i = 1; i < janela.length; i++) {
      if (janela[i].v - janela[i - 1].v > SALTO_PTS) { salto = true; break; }
    }
    const ritmo = inclinacaoPtsHora(janela); // negativo
    if (!bombaLigou && !salto && ritmo <= -RITMO_MIN_PTS_H) {
      const min = Math.round((ultimo.v / -ritmo) * 60);
      if (min > 0 && min <= AUTONOMIA_MAX_MIN) autonomia_min = min;
    }
  } else if (tendencia === "sobe" && ultimo.b === true) {
    // Enchendo: o ritmo é o da bomba ligada agora, e "cheia" é o ponto mais
    // alto que a caixa atingiu nas últimas 24 h (onde a boia costuma cortar),
    // não 100% — caixa d'água raramente para em 100.
    const rodada = [];
    for (let i = janela.length - 1; i >= 0 && janela[i].b === true; i--) rodada.unshift(janela[i]);
    const duracao = rodada.length ? (rodada[rodada.length - 1].t - rodada[0].t) / 60e3 : 0;
    const topo = Math.max(...todos.map(p => p.v));
    if (rodada.length >= MIN_PONTOS && duracao >= 10 && topo - ultimo.v >= CHEIA_FOLGA_PTS) {
      const ritmo = inclinacaoPtsHora(rodada);
      if (ritmo > 0) {
        const min = Math.round(((topo - ultimo.v) / ritmo) * 60);
        if (min > 0 && min <= 6 * 60) cheia_em_min = min;
      }
    }
  }

  // A virada recente (02/12/2026): a hora inteira pode dizer "caiu 60
  // pontos" com a bomba já enchendo há 5 min. `subida_recente_pts` é quanto
  // subiu desde o ponto mais baixo dos últimos 10 min — o painel usa para
  // dizer "voltou a subir". (Comparar com o começo dos 10 min não serve: a
  // descida antes do fundo engole a subida.)
  const ultimos = janela.filter(p => p.t >= ultimo.t - RECENTE_MIN * 60e3);
  const fundo = Math.min(...ultimos.map(p => p.v));
  const subida_recente_pts = Math.round(ultimo.v - fundo);

  return { tendencia, delta_pts: delta, autonomia_min, cheia_em_min, subida_recente_pts };
}

module.exports = { calcularRitmo };
