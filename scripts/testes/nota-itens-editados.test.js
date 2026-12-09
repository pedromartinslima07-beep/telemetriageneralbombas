// Itens editados só na nota (30/11/2026).
//
//   node scripts/testes/nota-itens-editados.test.js
//
// O que prova, pelas rotas de verdade (banco de TESTE):
//   - sem edição, a nota segue o orçamento (total manual rateado);
//   - PUT /nota/rascunho { itens } troca descrição, serviços, quantidade e
//     unitário NA NOTA: a prévia, o total e a cobrança usam os itens editados,
//     e as linhas do orçamento não mudam;
//   - a OS que iria ao Omie leva a descrição editada;
//   - lista com outro tamanho é 409; quantidade ou unitário inválidos são 400;
//   - mudou o orçamento depois: a edição deixa de valer ("velho");
//   - itens: null volta a seguir o orçamento.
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
  let orcId = null;
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, email FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const H = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin", email: adm.email }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };

    // Orçamento aprovado de 2.290,00 com total manual de 2.175,50 (o caso do print).
    orcId = (await pool.query(
      `INSERT INTO orcamentos (numero, condominio_id, status, criado_por, tipo, valor, origem, forma_pagamento)
       VALUES ('TESTE-ITED-1', $1, 'aprovado', $2, 'pecas', 2175.50, 'admin', 'Via boleto bancário') RETURNING id`, [condo, adm.id])).rows[0].id;
    const linha = (await pool.query(
      `INSERT INTO orcamento_linhas (orcamento_id, descricao, ficha_tecnica, quantidade, valor_unitario, natureza)
       VALUES ($1, 'Bomba de recalque Thebe', 'Desmontagem\nTroca de selo', 1, 2290, 'servico') RETURNING id`, [orcId])).rows[0].id;

    // A nota do orçamento (migration 120): as rotas são pela nota.
    const notaId = (await pool.query(`INSERT INTO notas (orcamento_id, omie_integracao) VALUES ($1, 'ORC-' || $1::int) RETURNING id`, [orcId])).rows[0].id;
    const ver = async () => (await fetch(`${base}/admin/notas/${notaId}`, { headers: H })).json();
    const put = (corpo) => fetch(`${base}/admin/notas/${notaId}/rascunho`, { method: "PUT", headers: H, body: JSON.stringify(corpo) });

    let p = await ver();
    ok("sem edição: segue o orçamento, rateado", p.tipo === "nfse" && p.itens.length === 1 && p.total === 2175.5 && p.rateado === true && p.itens_editados === null, p);

    let x = await put({ itens: [{ descricao: "Conserto da bomba Thebe", ficha_tecnica: "Desmontagem\nRebobinamento", quantidade: 2, valor_unitario: 1000.25 }] });
    ok("PUT itens: 200", x.status === 200, await x.json());

    p = await ver();
    const i = p.itens[0] || {};
    ok("a prévia usa os itens editados", i.descricao === "Conserto da bomba Thebe" && i.ficha_tecnica === "Desmontagem\nRebobinamento" && i.quantidade === 2 && i.valor_unitario === 1000.25 && i.total === 2000.5, i);
    ok("total da nota = soma editada; o do orçamento segue à parte", p.total === 2000.5 && p.total_do_orcamento === 2175.5 && p.itens_editados === "ativo" && p.rateado === false, { total: p.total, orc: p.total_do_orcamento, ed: p.itens_editados });
    const somaParc = Math.round((p.pagamento.lista || []).reduce((a, q) => a + Number(q.valor), 0) * 100) / 100;
    ok("a cobrança fecha com o total editado", somaParc === 2000.5, p.pagamento.lista);

    const l = (await pool.query("SELECT descricao, ficha_tecnica, quantidade, valor_unitario FROM orcamento_linhas WHERE id = $1", [linha])).rows[0];
    const o = (await pool.query("SELECT valor FROM orcamentos WHERE id = $1", [orcId])).rows[0];
    ok("o orçamento não mudou", l.descricao === "Bomba de recalque Thebe" && l.ficha_tecnica === "Desmontagem\nTroca de selo" && Number(l.quantidade) === 1 && Number(l.valor_unitario) === 2290 && Number(o.valor) === 2175.5, { l, o });

    // A OS que iria ao Omie (a emissão monta os itens assim em _emitirNfse).
    const conf = await nf.preparar(notaId);
    const os = nf.montarOs({ orc: { id: notaId, omie_integracao: `ORC-${orcId}` }, itens: conf.itens.map(y => ({ descricao: y.descricao, ficha_tecnica: y.ficha_tecnica || null, quantidade: y.quantidade, unitCent: Math.round(y.valor_unitario * 100) })), nCodCli: 1, pagamento: null, emails: [] });
    const sv = os.ServicosPrestados[0];
    ok("a OS leva a descrição, a quantidade e o unitário editados", sv.cDescServ === "CONSERTO DA BOMBA THEBE|DESMONTAGEM|REBOBINAMENTO" && sv.nQtde === 2 && sv.nValUnit === 1000.25, sv);

    x = await put({ itens: [] });
    ok("lista com outro tamanho: 409", x.status === 409);
    x = await put({ itens: [{ descricao: "X", quantidade: 0, valor_unitario: 10 }] });
    ok("quantidade zero: 400", x.status === 400);
    x = await put({ itens: [{ descricao: "X", quantidade: 1, valor_unitario: "abc" }] });
    ok("unitário inválido: 400", x.status === 400);
    x = await put({ itens: [{ descricao: "  ", quantidade: 1, valor_unitario: 10 }] });
    ok("descrição vazia: 400", x.status === 400);
    p = await ver();
    ok("as recusas não apagam a edição salva", p.itens_editados === "ativo" && p.total === 2000.5);

    // O orçamento mudou depois: a edição deixa de valer.
    await pool.query("UPDATE orcamento_linhas SET descricao = 'Bomba de recalque Thebe 7,5KW' WHERE id = $1", [linha]);
    p = await ver();
    ok("orçamento mudou: a edição fica 'velho' e a nota volta ao orçamento", p.itens_editados === "velho" && p.itens[0].descricao === "Bomba de recalque Thebe 7,5KW" && p.total === 2175.5, { ed: p.itens_editados, total: p.total });

    x = await put({ itens: null });
    p = await ver();
    ok("itens: null volta a seguir o orçamento", x.status === 200 && p.itens_editados === null && p.total === 2175.5);
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    if (orcId) {
      await pool.query("DELETE FROM orcamento_linhas WHERE orcamento_id = $1", [orcId]);
      await pool.query("DELETE FROM orcamentos WHERE id = $1", [orcId]);
    }
    srv.close();
    await pool.end();
    const n = r.filter(Boolean).length;
    console.log(`\n${n}/${r.length} passaram`);
    process.exit(n === r.length ? 0 : 1);
  }
})();
