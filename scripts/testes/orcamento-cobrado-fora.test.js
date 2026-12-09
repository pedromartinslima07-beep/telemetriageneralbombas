// "Cobrado pelo Omie" (migration 117, 02/12/2026): a rota que tira o aprovado
// da fila de sem nota, a lista que devolve a marca e o contador do Relatórios.
//
//   node scripts/testes/orcamento-cobrado-fora.test.js
//
// ⚠️ ESCREVE NO BANCO DE TESTE (recusa outro) e apaga o que criou.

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
app.use("/admin", require("../../src/routes/admin.routes").adminRouter);

const r = [];
const ok = (nome, cond) => r.push([nome, cond]);

(async () => {
  const server = app.listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const lixo = [];
  try {
    const condo = (await pool.query("SELECT id FROM condominios ORDER BY id LIMIT 1")).rows[0].id;
    const user = (await pool.query("SELECT id, nome FROM usuarios WHERE role='admin' LIMIT 1")).rows[0];
    const sufixo = String(Date.now()).slice(-8);
    const criar = async (status, nota = null) => {
      const q = await pool.query(
        `INSERT INTO orcamentos (numero, condominio_id, status, criado_por, tipo)
         VALUES ($1, $2, $3::varchar, $4, 'limpeza_reservatorio') RETURNING id`,
        ["OR-C" + sufixo + lixo.length, condo, status, user.id]);
      lixo.push(q.rows[0].id);
      // A nota mora em notas (migration 120).
      if (nota) await pool.query(`INSERT INTO notas (orcamento_id, omie_integracao, status) VALUES ($1, 'ORC-' || $1::int, $2)`, [q.rows[0].id, nota]);
      return q.rows[0].id;
    };
    const token = jwt.sign({ id: user.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "10m" });
    const post = async (id, corpo) => {
      const res = await fetch(`${base}/admin/orcamentos/avulsos/${id}/cobrado-fora`, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      return { status: res.status, corpo: await res.json() };
    };
    const linha = async id => (await pool.query(`SELECT o.cobrado_fora_em, o.cobrado_fora_por, (SELECT n.status FROM notas n WHERE n.orcamento_id = o.id) AS nota_status FROM orcamentos o WHERE o.id = $1`, [id])).rows[0];

    const aprov = await criar("aprovado");
    const enviado = await criar("enviado");
    const comNota = await criar("aprovado", "emitida");
    const comErro = await criar("aprovado", "erro");

    let x = await post(aprov, { marcar: true });
    let l = await linha(aprov);
    ok("marca o aprovado sem nota (200)", x.status === 200 && x.corpo.cobrado_fora_em && l.cobrado_fora_em && l.cobrado_fora_por === user.id);
    ok("devolve quem marcou", x.corpo.cobrado_fora_por_nome === user.nome);
    ok("não mexe na nota", l.nota_status === null);

    x = await post(aprov, { marcar: true });
    ok("marcar de novo não falha e avisa que já estava", x.status === 200 && x.corpo.ja_estava === true);

    x = await post(enviado, { marcar: true });
    ok("orçamento não aprovado: 409", x.status === 409 && !(await linha(enviado)).cobrado_fora_em);
    x = await post(comNota, { marcar: true });
    ok("aprovado com nota: 409", x.status === 409 && /nota/.test(x.corpo.error));
    x = await post(comErro, { marcar: true });
    ok("aprovado com nota em erro também não (houve tentativa): 409", x.status === 409);
    x = await post(999999999, { marcar: true });
    ok("inexistente: 404", x.status === 404);
    const res = await fetch(`${base}/admin/orcamentos/avulsos/abc/cobrado-fora`, { method: "POST", headers: { Authorization: "Bearer " + token } });
    ok("id inválido: 400", res.status === 400);

    // A lista do admin traz a marca e o nome (alimenta Financeiro, carteira, ficha).
    const lst = await fetch(`${base}/admin/orcamentos/avulsos?limit=500`, { headers: { Authorization: "Bearer " + token } });
    const arr = await lst.json();
    const nela = Array.isArray(arr) ? arr.find(o => o.id === aprov) : null;
    ok("a lista devolve cobrado_fora_em e o nome", lst.status === 200 && nela && nela.cobrado_fora_em && nela.cobrado_fora_por_nome === user.nome);

    x = await post(aprov, { marcar: false });
    l = await linha(aprov);
    ok("desfazer limpa a marca", x.status === 200 && !l.cobrado_fora_em && l.cobrado_fora_por === null);

    // Sem token não passa.
    const semToken = await fetch(`${base}/admin/orcamentos/avulsos/${aprov}/cobrado-fora`, { method: "POST" });
    ok("sem login: 401", semToken.status === 401);
  } catch (e) {
    ok("sem exceção: " + e.message, false);
  } finally {
    if (lixo.length) await pool.query(`DELETE FROM orcamentos WHERE id = ANY($1::int[])`, [lixo]);
    server.close();
    let falhas = 0;
    for (const [n, c] of r) { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; }
    console.log(`${r.length - falhas}/${r.length} passaram`);
    await pool.end();
    process.exit(falhas ? 1 : 0);
  }
})();
