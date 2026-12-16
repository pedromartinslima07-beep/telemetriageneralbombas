// O serviço da NFS-e escolhido na nota (16/12/2026).
//
//   node scripts/testes/nota-servico-nfse.test.js
//
// Até aqui toda NFS-e saía 14.01 (conserto de máquinas), inclusive lavagem de
// caixa d'água. O que prova, pelas rotas de verdade (banco de TESTE):
//   - orçamento de conserto sugere 14.01 / 140101 / NBS 120029000 (o de antes);
//   - orçamento de peças só com "lavagem de caixa d'água" sugere 7.10 / 071002;
//   - uma linha de conserto no meio volta a sugerir 14.01;
//   - orçamento do tipo limpeza_reservatorio deixou de ser bloqueado e sai 7.10;
//   - PUT /rascunho { servico } troca o serviço; inválido é 400; null volta à sugestão;
//   - PUT /rascunho { iss_retido } marca o ISS retido;
//   - a OS que iria ao Omie leva o código, o NBS e o cRetemISS escolhidos;
//   - linha com tipo_servico (preset) leva o código dela, seja qual for o da nota.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const { pool } = require("../../src/db");
const nf = require("../../src/services/nota-fiscal.service");
const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/nota-fiscal.routes").notaFiscalRouter);

const r = [];
const ok = (nome, cond, extra) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome + (cond || extra === undefined ? "" : "  → " + JSON.stringify(extra))); };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const orcs = [];
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, email FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const H = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin", email: adm.email }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };

    // Cria um orçamento aprovado com as linhas dadas e a nota dele.
    const criar = async (numero, tipo, linhas) => {
      const id = (await pool.query(
        `INSERT INTO orcamentos (numero, condominio_id, status, criado_por, tipo, origem, forma_pagamento)
         VALUES ($1, $2, 'aprovado', $3, $4, 'admin', 'À vista') RETURNING id`, [numero, condo, adm.id, tipo])).rows[0].id;
      orcs.push(id);
      for (const [descricao, valor, tipoServico] of linhas) {
        await pool.query(
          `INSERT INTO orcamento_linhas (orcamento_id, descricao, quantidade, valor_unitario, natureza, tipo_servico)
           VALUES ($1, $2, 1, $3, 'servico', $4)`, [id, descricao, valor, tipoServico || null]);
      }
      const notaId = (await pool.query(`INSERT INTO notas (orcamento_id, omie_integracao) VALUES ($1, 'ORC-' || $1::int) RETURNING id`, [id])).rows[0].id;
      return notaId;
    };
    const ver = async (notaId) => (await fetch(`${base}/admin/notas/${notaId}`, { headers: H })).json();
    const put = (notaId, corpo) => fetch(`${base}/admin/notas/${notaId}/rascunho`, { method: "PUT", headers: H, body: JSON.stringify(corpo) });
    const osDe = async (notaId) => {
      const conf = await nf.preparar(notaId);
      return nf.montarOs({
        orc: { id: notaId, omie_integracao: "ORC-x" }, nCodCli: 1, pagamento: null, emails: [], issRetido: conf.iss_retido,
        itens: conf.itens.map(y => ({ descricao: y.descricao, quantidade: y.quantidade, unitCent: Math.round(y.valor_unitario * 100), servico: y.servico })),
      }).ServicosPrestados;
    };

    // 1. Conserto: o mesmo de antes.
    const nConserto = await criar("TESTE-SRV-1", "pecas", [["Conserto da bomba de recalque", 1500]]);
    let p = await ver(nConserto);
    ok("conserto sugere 14.01", p.tipo === "nfse" && p.servico?.id === "conserto" && p.servico.cCodServLC116 === "14.01" && !p.servico.escolhido, p.servico);
    let sv = (await osDe(nConserto))[0];
    ok("OS de conserto: 140101 / 14.01 / 120029000 / ISS N", sv.cCodServMun === "140101" && sv.cCodServLC116 === "14.01" && sv.cNbs === "120029000" && sv.cRetemISS === "N", sv);

    // 2. Peças com só lavagem de caixa d'água: sugere limpeza.
    const nLav = await criar("TESTE-SRV-2", "pecas", [["Lavagem e desinfecção das caixas d'água superiores", 1200], ["Limpeza do reservatório inferior", 800]]);
    p = await ver(nLav);
    ok("lavagem de caixa d'água sugere 7.10", p.servico?.id === "limpeza" && p.servico.cCodServMun === "071002", p.servico);
    sv = (await osDe(nLav))[0];
    ok("OS de lavagem: 071002 / 7.10 / 118031000", sv.cCodServMun === "071002" && sv.cCodServLC116 === "7.10" && sv.cNbs === "118031000", sv);

    // 3. Uma linha de conserto no meio: conserto.
    const nMisto = await criar("TESTE-SRV-3", "pecas", [["Lavagem da caixa d'água", 1000], ["Conserto da boia elétrica", 300]]);
    p = await ver(nMisto);
    ok("com uma linha de conserto, sugere 14.01", p.servico?.id === "conserto", p.servico);

    // 4. Escolha na página, inválido, ISS retido, null volta.
    let x = await put(nMisto, { servico: "limpeza" });
    p = await ver(nMisto);
    ok("PUT servico=limpeza: escolhido", x.status === 200 && p.servico.id === "limpeza" && p.servico.escolhido === true, p.servico);
    x = await put(nMisto, { servico: "xyz" });
    ok("serviço inválido: 400", x.status === 400);
    x = await put(nMisto, { iss_retido: true });
    p = await ver(nMisto);
    ok("ISS retido marcado", x.status === 200 && p.iss_retido === true && p.servico.id === "limpeza");
    sv = await osDe(nMisto);
    ok("OS leva 7.10 e cRetemISS S em todos os itens", sv.length === 2 && sv.every(s => s.cCodServLC116 === "7.10" && s.cRetemISS === "S"), sv);
    await put(nMisto, { servico: null, iss_retido: false });
    p = await ver(nMisto);
    ok("servico null volta à sugestão", p.servico.id === "conserto" && !p.servico.escolhido && p.iss_retido === false, p.servico);

    // 5. Tipo limpeza_reservatorio: não é mais bloqueado.
    const nTipo = await criar("TESTE-SRV-4", "limpeza_reservatorio", [["Limpeza de reservatório de água potável", 900, "limpeza_reservatorio"]]);
    p = await ver(nTipo);
    ok("orçamento de limpeza não bloqueia mais e sai 7.10", !/outro código de serviço/.test(p.bloqueio || "") && p.servico?.id === "limpeza", { b: p.bloqueio, s: p.servico });

    // 6. Linha com tipo_servico de dedetização leva o código dela.
    const nComb = await criar("TESTE-SRV-5", "limpeza_dedetizacao", [["Limpeza de reservatório", 900, "limpeza_reservatorio"], ["Dedetização das áreas comuns", 400, "dedetizacao"]]);
    sv = await osDe(nComb);
    ok("combinado: limpeza 7.10 e dedetização 7.13", sv[0].cCodServLC116 === "7.10" && sv[1].cCodServLC116 === "7.13" && sv[1].cCodServMun === "071301" && sv[1].cNbs === "118032100", sv);
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    for (const id of orcs) {
      await pool.query("DELETE FROM notas WHERE orcamento_id = $1", [id]);
      await pool.query("DELETE FROM orcamento_linhas WHERE orcamento_id = $1", [id]);
      await pool.query("DELETE FROM orcamentos WHERE id = $1", [id]);
    }
    srv.close();
    await pool.end();
    const n = r.filter(Boolean).length;
    console.log(`\n${n}/${r.length} passaram`);
    process.exit(n === r.length ? 0 : 1);
  }
})();
