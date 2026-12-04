// Fechar chamado com O.S. aberta: recusado.
//
//   node scripts/testes/fechar-chamado-os-aberta.test.js
//
// ⚠️ POR QUE EXISTE (04/12/2026): o operador fechou o chamado 546 com a
// OS-2026-0337 do Alex ainda aberta. A O.S. só aceita gravação com o chamado
// em_atendimento, então ficou "em andamento" para sempre e o app respondia
// "Só é possível editar a O.S. com chamado em_atendimento".
//
// ⚠️ ESCREVE NO BANCO DE TESTE e limpa o que criou no `finally`.
require("dotenv").config();
const express = require("express");
const jwt = require("jsonwebtoken");
const { pool } = require("../../src/db");
const { resolverDatabaseUrl } = require("../../src/db-url");

const { alvo } = resolverDatabaseUrl();
if (alvo !== "TESTE") {
  console.error("Recusando rodar: o banco resolvido é " + alvo + ", não TESTE.");
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use("/chamados", require("../../src/routes/chamados.routes").chamadosRouter);

const r = [];
const ok = (nome, cond) => r.push([nome, cond]);

(async () => {
  const server = app.listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const lixo = { chamados: [], os: [] };

  try {
    const condos = await pool.query("SELECT id FROM condominios ORDER BY id LIMIT 1");
    if (!condos.rows.length) throw new Error("preciso de 1 condomínio no banco de teste");
    const condoId = condos.rows[0].id;

    const gestor = await pool.query(
      "SELECT id, role FROM usuarios WHERE role IN ('admin','gerente') ORDER BY id LIMIT 1"
    );
    if (!gestor.rows.length) throw new Error("nenhum usuário admin/gerente no banco de teste");
    const H = {
      Authorization: "Bearer " + jwt.sign(
        { id: gestor.rows[0].id, role: gestor.rows[0].role },
        process.env.JWT_SECRET, { expiresIn: "10m" }),
      "Content-Type": "application/json",
    };
    // Foi o operador quem fechou no caso real.
    const HO = {
      Authorization: "Bearer " + jwt.sign(
        { id: gestor.rows[0].id, role: "operador" },
        process.env.JWT_SECRET, { expiresIn: "10m" }),
      "Content-Type": "application/json",
    };

    const criar = async (titulo) => {
      const res = await fetch(base + "/chamados", {
        method: "POST", headers: H,
        body: JSON.stringify({
          condominio_id: condoId, titulo, categoria: "outro", prioridade: "p3",
          descricao: "chamado de teste do fechamento com O.S. aberta",
        }),
      });
      const ch = await res.json();
      if (!ch.id) throw new Error("POST /chamados falhou: " + JSON.stringify(ch));
      lixo.chamados.push(ch.id);
      return ch;
    };
    const criarOS = async (chamadoId) => {
      const os = await pool.query(
        `INSERT INTO ordens_servico (numero, chamado_id, condominio_id)
         VALUES ('OS-TESTE-' || $3::text, $1::int, $2) RETURNING id, numero`,
        [chamadoId, condoId, String(chamadoId)]
      );
      lixo.os.push(os.rows[0].id);
      return os.rows[0];
    };
    const patch = (id, body, headers) => fetch(base + "/chamados/" + id, {
      method: "PATCH", headers: headers || H, body: JSON.stringify(body),
    });

    // ── O caso do Alex: em atendimento, O.S. aberta ───────────────────────
    const ch = await criar("Fechar com O.S. aberta");
    await pool.query("UPDATE chamados SET status = 'em_atendimento' WHERE id = $1", [ch.id]);
    const os = await criarOS(ch.id);

    const res1 = await patch(ch.id, { status: "fechado" }, HO);
    const d1 = await res1.json();
    ok("operador é recusado com 409", res1.status === 409);
    ok("a mensagem nomeia a O.S.", (d1.error || "").includes(os.numero));
    ok("gestor também é recusado (409)", (await patch(ch.id, { status: "fechado" })).status === 409);
    const st1 = await pool.query("SELECT status, fechado_em FROM chamados WHERE id=$1", [ch.id]);
    ok("o chamado continua em_atendimento", st1.rows[0].status === "em_atendimento");
    ok("e sem fechado_em", st1.rows[0].fechado_em === null);
    const h1 = await pool.query(
      "SELECT 1 FROM historico_chamados WHERE chamado_id=$1 AND valor_novo='fechado'", [ch.id]);
    ok("nada entra no histórico", h1.rows.length === 0);

    // ── O resto do PATCH continua funcionando com a O.S. aberta ───────────
    const res2 = await patch(ch.id, { prioridade: "p2" });
    ok("mudar prioridade ainda passa (200)", res2.status === 200);

    // ── Com a O.S. finalizada, fecha ──────────────────────────────────────
    await pool.query("UPDATE ordens_servico SET finalizada_em = NOW() WHERE id=$1", [os.id]);
    const res3 = await patch(ch.id, { status: "fechado" }, HO);
    ok("O.S. finalizada: fecha (200)", res3.status === 200 && (await res3.json()).status === "fechado");

    // ── Chamado sem O.S. fecha como sempre ────────────────────────────────
    const ch2 = await criar("Fechar sem O.S.");
    ok("sem O.S.: fecha (200)", (await patch(ch2.id, { status: "fechado" }, HO)).status === 200);
  } catch (e) {
    console.error("ERRO:", e.message);
    process.exitCode = 1;
  } finally {
    for (const id of lixo.os) {
      await pool.query("DELETE FROM ordens_servico WHERE id=$1", [id]).catch(() => {});
    }
    for (const id of lixo.chamados) {
      await pool.query("DELETE FROM historico_chamados WHERE chamado_id=$1", [id]).catch(() => {});
      await pool.query("DELETE FROM chamados WHERE id=$1", [id]).catch(() => {});
    }
    server.close();
    await pool.end();
  }

  const falhas = r.filter(([, c]) => !c);
  for (const [n, c] of r) console.log((c ? "OK  " : "FALHOU  ") + n);
  console.log("\n" + (r.length - falhas.length) + "/" + r.length + " passaram");
  if (falhas.length) process.exitCode = 1;
})();
