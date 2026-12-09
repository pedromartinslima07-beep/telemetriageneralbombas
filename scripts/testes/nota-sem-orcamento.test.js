// A nota sem orçamento (30/11/2026; em uma página desde 02/12/2026; tabela
// própria desde a migration 120, 07/12/2026: nota é nota, orçamento é
// orçamento).
//
//   node scripts/testes/nota-sem-orcamento.test.js
//
// O que prova, pelas rotas de verdade (banco de TESTE):
//   - POST /admin/notas cria a nota em `notas` (NT-…, sem orçamento, itens em
//     nota_linhas); NADA entra em `orcamentos`;
//   - POST /admin/orcamentos/avulsos não aceita mais origem nenhuma (nota
//     não se cria por ali); sem origem continua criando OR-… em rascunho;
//   - a lista de orçamentos do admin não traz a nota; GET /admin/notas traz;
//   - o técnico (operador) e o cliente não têm como ver a nota: ela não é
//     orçamento aprovado (o NT-000354/355/356 em "PODE EXECUTAR" de 07/12);
//   - a nota sem orçamento não leva "Orçamento NT-…" nas informações
//     adicionais da nota fiscal;
//   - sem prédio ou sem itens nada é criado; prédio + itens nascem numa
//     transação, com natureza e produto do Omie de cada linha;
//   - os itens se editam pelas rotas da nota; a nota de orçamento recusa
//     (os itens dela são os do orçamento);
//   - o "Descartar" (DELETE /admin/notas/:id) apaga o rascunho, mas não nota
//     pedida ao Omie nem a nota de orçamento.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const { pool } = require("../../src/db");
const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/nota-fiscal.routes").notaFiscalRouter);
app.use("/admin", require("../../src/routes/admin.routes").adminRouter);

const r = [];
const ok = (nome, cond) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome); };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const notas = [], orcs = [];
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const H = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };
    const post = async corpo => {
      const res = await fetch(`${base}/admin/notas`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
      const j = await res.json();
      if (j && j.id) notas.push(j.id);
      return { status: res.status, corpo: j };
    };
    const contaNotas = async () => (await pool.query("SELECT count(*)::int AS n FROM notas")).rows[0].n;
    const contaOrcs = async () => (await pool.query("SELECT count(*)::int AS n FROM orcamentos")).rows[0].n;

    // ── a rota de orçamento não cria nota ──
    let x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: H, body: JSON.stringify({ origem: "nota", condominio_id: condo }) });
    ok("orçamento com origem 'nota': 400", x.status === 400);
    x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: H, body: JSON.stringify({ condominio_id: condo }) });
    const orc = await x.json();
    if (orc.id) orcs.push(orc.id);
    ok("sem origem: continua OR-… em rascunho", x.status === 201 && /^OR-/.test(orc.numero) && orc.status === "rascunho" && orc.origem === "admin");

    // ── validação: nada criado ──
    const prod = (await pool.query("SELECT codigo_produto FROM omie_produtos WHERE NOT inativo LIMIT 1")).rows[0];
    const antes = await contaNotas();
    x = await post({});
    ok("sem prédio: 400 e nada criado", x.status === 400 && (await contaNotas()) === antes);
    x = await post({ condominio_id: condo, linhas: [] });
    ok("sem itens: 400 e nada criado", x.status === 400 && /item/.test(x.corpo.error) && (await contaNotas()) === antes);
    x = await post({ condominio_id: condo, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1, valor_unitario: 0 }] });
    ok("item sem valor: 400", x.status === 400 && /valor/.test(x.corpo.error));
    x = await post({ condominio_id: condo, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1.5, valor_unitario: 10 }] });
    ok("quantidade fracionada: 400", x.status === 400);
    x = await post({ condominio_id: condo, linhas: [{ natureza: "peca", descricao: "X", quantidade: 1, valor_unitario: 10, omie_produto_codigo: 999999999999 }] });
    ok("produto fora do catálogo: 422 e nada criado", x.status === 422 && (await contaNotas()) === antes);
    x = await post({ condominio_id: 999999999, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1, valor_unitario: 10 }] });
    ok("prédio inexistente: 400 e nada criado", x.status === 400 && (await contaNotas()) === antes);

    // ── cria ──
    const linhas = [
      { natureza: "servico", descricao: "Troca do selo mecânico", quantidade: 1, valor_unitario: 450 },
      { natureza: "servico", descricao: "Visita técnica", quantidade: 2, valor_unitario: 90.5 },
      ...(prod ? [{ natureza: "peca", descricao: "Peça do catálogo", quantidade: 2, valor_unitario: 38, omie_produto_codigo: prod.codigo_produto }] : []),
      { natureza: "peca", descricao: "Peça sem produto", quantidade: 1, valor_unitario: 12 },
    ];
    const orcsAntes = await contaOrcs();
    x = await post({ condominio_id: condo, linhas });
    const o = x.corpo;
    ok("cria com prédio e itens (201), NT-…", x.status === 201 && o.id && /^NT-\d{6}$/.test(o.numero));
    ok("nenhum orçamento nasce junto", (await contaOrcs()) === orcsAntes);
    const row = (await pool.query("SELECT * FROM notas WHERE id = $1", [o.id])).rows[0];
    ok("a nota: sem orçamento, do prédio, rascunho, integração = NT", row && row.orcamento_id === null && row.condominio_id === condo
      && row.status === null && row.omie_integracao === o.numero);
    const esperado = 450 + 181 + (prod ? 76 : 0) + 12;
    ok("devolve o total dos itens", Math.abs(Number(o.valor_total) - esperado) < 0.001);
    const ls = (await pool.query("SELECT id, descricao, quantidade, valor_unitario, natureza, omie_produto_codigo FROM nota_linhas WHERE nota_id = $1 ORDER BY id", [o.id])).rows;
    ok("grava todas as linhas, na ordem", ls.length === linhas.length && ls[0].descricao === "Troca do selo mecânico" && ls[1].quantidade === 2);
    ok("natureza de cada linha", ls.map(l => l.natureza).join(",") === linhas.map(l => l.natureza).join(","));
    if (prod) ok("produto do Omie na peça", String(ls[2].omie_produto_codigo) === String(prod.codigo_produto));
    ok("peça sem produto fica sem produto", ls[ls.length - 1].omie_produto_codigo === null);

    // ── as listas ──
    x = await fetch(`${base}/admin/orcamentos/avulsos?limit=300`, { headers: H });
    const lista = await x.json();
    const arr = Array.isArray(lista) ? lista : (lista.itens || lista.orcamentos || []);
    ok("a lista de orçamentos não traz a nota", !arr.some(z => z.numero === o.numero));
    x = await fetch(`${base}/admin/notas`, { headers: H });
    const ln = await x.json();
    const e = (Array.isArray(ln) ? ln : []).find(z => z.id === o.id);
    ok("GET /admin/notas traz o rascunho, com prédio e total", x.status === 200 && e && e.orcamento_id === null && e.condominio_id === condo
      && Math.abs(Number(e.valor_total) - esperado) < 0.001);
    ok("nenhum orçamento aprovado com número NT- (o técnico não vê nota)",
      !(await pool.query("SELECT 1 FROM orcamentos WHERE numero LIKE 'NT-%' AND status = 'aprovado'")).rows.length);

    // ── a página ──
    x = await fetch(`${base}/admin/notas/${o.id}`, { headers: H });
    const pg = await x.json();
    ok("GET /admin/notas/:id: sem orçamento, NT, itens", x.status === 200 && pg.sem_orcamento === true && pg.orcamento === null
      && pg.numero === o.numero && pg.id === o.id && (pg.linhas || []).length === linhas.length);
    ok("informação adicional padrão vazia (não cita orçamento)", pg.info_adicional_padrao === "");
    const nf = require("../../src/services/nota-fiscal.service");
    ok("_infoPadrao: vazio sem orçamento, \"Orçamento OR-…\" com",
      nf._infoPadrao({ orcamento_id: null, numero: null }) === "" && nf._infoPadrao({ orcamento_id: orc.id, numero: orc.numero }) === `Orçamento ${orc.numero}`);

    // ── itens pelas rotas da nota ──
    x = await fetch(`${base}/admin/notas/${o.id}/linhas`, { method: "POST", headers: H, body: JSON.stringify({ descricao: "Item novo", quantidade: 1, valor_unitario: 5, natureza: "servico" }) });
    const nova = await x.json();
    ok("POST /notas/:id/linhas cria o item", x.status === 201 || x.status === 200);
    const novaId = nova.id || (await pool.query("SELECT id FROM nota_linhas WHERE nota_id = $1 AND descricao = 'Item novo'", [o.id])).rows[0]?.id;
    x = await fetch(`${base}/admin/notas/linhas/${novaId}`, { method: "PATCH", headers: H, body: JSON.stringify({ quantidade: 3 }) });
    ok("PATCH /notas/linhas/:id muda o item", x.status === 200
      && (await pool.query("SELECT quantidade FROM nota_linhas WHERE id = $1", [novaId])).rows[0].quantidade === 3);
    x = await fetch(`${base}/admin/notas/linhas/${novaId}`, { method: "DELETE", headers: H });
    ok("DELETE /notas/linhas/:id tira o item", x.status === 200 && !(await pool.query("SELECT 1 FROM nota_linhas WHERE id = $1", [novaId])).rows.length);

    // ── a nota do orçamento: acha ou cria; itens são os do orçamento ──
    x = await fetch(`${base}/admin/orcamentos/avulsos/${orc.id}/nota`, { method: "POST", headers: H });
    const nOrc = await x.json();
    if (nOrc.id) notas.push(nOrc.id);
    x = await fetch(`${base}/admin/orcamentos/avulsos/${orc.id}/nota`, { method: "POST", headers: H });
    const nOrc2 = await x.json();
    ok("POST /orcamentos/avulsos/:id/nota: cria uma vez, depois acha a mesma", nOrc.id && nOrc.id === nOrc2.id
      && (await pool.query("SELECT omie_integracao FROM notas WHERE id = $1", [nOrc.id])).rows[0].omie_integracao === `ORC-${orc.id}`);
    x = await fetch(`${base}/admin/notas/${nOrc.id}/linhas`, { method: "POST", headers: H, body: JSON.stringify({ descricao: "X", quantidade: 1, valor_unitario: 5 }) });
    ok("nota de orçamento não ganha item próprio (409)", x.status === 409);
    x = await fetch(`${base}/admin/notas/${nOrc.id}`, { method: "DELETE", headers: H });
    ok("nota de orçamento não se descarta por ali (409)", x.status === 409);

    // ── descartar ──
    const outro = await post({ condominio_id: condo, linhas: [linhas[0]] });
    await pool.query("UPDATE notas SET status = 'processando' WHERE id = $1", [outro.corpo.id]);
    let d = await fetch(`${base}/admin/notas/${outro.corpo.id}`, { method: "DELETE", headers: H });
    ok("não apaga nota processando (409)", d.status === 409 && (await pool.query("SELECT 1 FROM notas WHERE id = $1", [outro.corpo.id])).rows.length === 1);
    x = await fetch(`${base}/admin/notas/linhas/${(await pool.query("SELECT id FROM nota_linhas WHERE nota_id = $1 LIMIT 1", [outro.corpo.id])).rows[0].id}`,
      { method: "PATCH", headers: H, body: JSON.stringify({ quantidade: 2 }) });
    ok("nota processando não muda item (409)", x.status === 409);
    await pool.query("UPDATE notas SET status = NULL WHERE id = $1", [outro.corpo.id]);
    d = await fetch(`${base}/admin/notas/${o.id}`, { method: "DELETE", headers: H });
    ok("descartar apaga o rascunho e as linhas", d.status === 200
      && !(await pool.query("SELECT 1 FROM notas WHERE id = $1", [o.id])).rows.length
      && !(await pool.query("SELECT 1 FROM nota_linhas WHERE nota_id = $1", [o.id])).rows.length);
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    if (notas.length) await pool.query("DELETE FROM notas WHERE id = ANY($1::int[])", [notas]);
    if (orcs.length) await pool.query("DELETE FROM orcamentos WHERE id = ANY($1::int[])", [orcs]);
    srv.closeAllConnections?.();
    await new Promise(res => srv.close(res));
    await pool.end();
    const bons = r.filter(Boolean).length;
    console.log(`\n${bons}/${r.length} passaram`);
    process.exit(bons === r.length ? 0 : 1);
  }
})();
