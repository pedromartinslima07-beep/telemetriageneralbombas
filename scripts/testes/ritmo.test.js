// Ritmo do reservatório: tendência da última hora + autonomia (02/12/2026).
//
//   node scripts/testes/ritmo.test.js
//
// 1. A regra pura (`ritmo.service.js`): cada motivo para NÃO mostrar número.
// 2. GET /cliente/status de verdade contra o banco de TESTE, no condomínio de
//    demonstração (scripts/demo-reuniao.js) — só leitura, não grava nada.
require("dotenv").config();
const express = require("express");
const jwt = require("jsonwebtoken");
const { calcularRitmo } = require("../../src/services/ritmo.service");

const r = [];
const ok = (nome, cond) => r.push([nome, !!cond]);

const agora = new Date("2026-12-02T15:00:00Z").getTime();
// série a cada `passo` min nos últimos `min` minutos, com nível f(minutosAtras)
const serie = (min, passo, f, bomba = () => false) => {
  const out = [];
  for (let m = min; m >= 0; m -= passo) out.push({ criado_em: new Date(agora - m * 60e3), nivel_pct: f(m), bomba_ligada: bomba(m) });
  return out;
};
const calc = (l) => calcularRitmo(l, { agora });

// ── 1. Regra pura ─────────────────────────────────────────────────────────
{
  // queda limpa de 6 pts/h a partir de 42% → 7 h
  let x = calc(serie(60, 10, m => 36 + m / 10));
  ok("queda limpa vira autonomia (36% a 6 pts/h ≈ 6 h)", x && x.tendencia === "desce" && Math.abs(x.autonomia_min - 360) <= 5);
  ok("delta da hora é -6", x && x.delta_pts === -6);

  x = calc(serie(60, 10, m => 50 + (m % 20 === 0 ? 0 : 0.5)));
  ok("parado é estável e sem autonomia", x && x.tendencia === "estavel" && x.autonomia_min === null);

  x = calc(serie(60, 10, m => 36 + m / 10, m => m === 30));
  ok("bomba ligada no meio da janela: sem autonomia", x && x.tendencia === "desce" && x.autonomia_min === null);

  x = calc(serie(60, 10, m => (m === 30 ? 50 : 36 + m / 10)));
  ok("salto para cima no meio (reposição): sem autonomia", x && x.autonomia_min === null);

  x = calc(serie(60, 10, m => 90 + m * 0.06));
  ok("queda de 3,6 pts/h a 90% passa de 24 h mas fica abaixo de 48 h", x && x.autonomia_min > 24 * 60 && x.autonomia_min <= 48 * 60);

  x = calc(serie(60, 10, m => 80 + m * 0.03));
  ok("queda de 2 pts na hora é estável: sem autonomia", x && x.tendencia === "estavel" && x.autonomia_min === null);

  ok("menos de 45 min de leitura: null", calc(serie(30, 10, m => 40 + m)) === null);
  ok("lista vazia: null", calc([]) === null);

  // enchendo: 24 h com topo de 93; bomba ligada há 20 min subindo 1,5 pt/min
  const dia = serie(24 * 60, 10, m => (m > 60 ? 80 : 60 - (60 - m) * 0 ));
  dia.find(p => p.nivel_pct === 80).nivel_pct = 93;
  const enchendo = [
    ...dia.filter(p => agora - p.criado_em.getTime() > 60 * 60e3),
    ...serie(60, 5, m => (m > 20 ? 52 : 52 + (20 - m) * 1.5), m => m <= 20),
  ];
  x = calc(enchendo);
  ok("enchendo: tendência sobe", x && x.tendencia === "sobe");
  ok("enchendo: cheia em ≈ 7 min (82 → 93 a 1,5 pt/min)", x && x.cheia_em_min >= 5 && x.cheia_em_min <= 10);
  ok("enchendo: sem autonomia", x && x.autonomia_min === null);

  x = calc(serie(60, 10, m => 40 + (60 - m) / 5));
  ok("subindo sem bomba ligada: sem 'cheia em'", x && x.tendencia === "sobe" && x.cheia_em_min === null);
  // virada: caiu de 90 a 12 e a bomba enche há 3 min — a hora diz "desce",
  // mas subida_recente_pts mostra que voltou a subir (02/12/2026)
  x = calc(serie(60, 1, m => (m > 8 ? 90 - (60 - m) * 1.5 : m > 3 ? 12 : 12 + (3 - m) * 6), m => m <= 3));
  ok("virada: a hora desce mas subiu desde o fundo", x && x.tendencia === "desce" && x.subida_recente_pts >= 15, JSON.stringify(x));
}

// ── 2. A rota de verdade ──────────────────────────────────────────────────
(async () => {
  const { pool } = require("../../src/db");
  try {
    const u = (await pool.query(
      `SELECT u.id, u.role, u.condominio_id FROM usuarios u
         JOIN condominios c ON c.id = u.condominio_id
        WHERE c.nome = 'Residencial Jardim Botânico' AND u.role = 'cliente' LIMIT 1`)).rows[0];
    if (!u) {
      ok("condomínio de demonstração no banco de teste (rode scripts/demo-reuniao.js)", false);
    } else {
      const app = express();
      app.use(express.json());
      app.use("/cliente", require("../../src/routes/cliente.routes").clienteRouter);
      const srv = app.listen(0);
      const porta = srv.address().port;
      const token = jwt.sign({ id: u.id, role: u.role, condominio_id: u.condominio_id }, process.env.JWT_SECRET, { expiresIn: "5m" });
      const resp = await fetch(`http://127.0.0.1:${porta}/cliente/status`, { headers: { Authorization: `Bearer ${token}` } });
      const j = await resp.json();
      srv.close();
      ok("GET /cliente/status responde 200", resp.status === 200);
      ok("todo reservatório traz o campo ritmo", Array.isArray(j.reservatorios) && j.reservatorios.length === 4 && j.reservatorios.every(x => "ritmo" in x));
      const comRitmo = j.reservatorios.filter(x => x.ritmo);
      ok("reservatório online com leitura na última hora tem ritmo calculado", comRitmo.length >= 1);
      console.log(j.reservatorios.map(x => `  ${x.nome}: ${x.ultima_leitura?.nivel_pct}% → ${JSON.stringify(x.ritmo)}`).join("\n"));
    }
  } catch (e) {
    ok("rota sem erro: " + e.message, false);
  } finally {
    await pool.end();
    for (const [n, c] of r) console.log(`${c ? "✓" : "✗"} ${n}`);
    const f = r.filter(([, c]) => !c).length;
    console.log(`\n${r.length - f}/${r.length}`);
    process.exit(f ? 1 : 0);
  }
})();
