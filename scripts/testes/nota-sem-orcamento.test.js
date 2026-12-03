// A nota sem orçamento (30/11/2026, migration 113; em uma página desde
// 02/12/2026: só nasce com prédio + itens).
//
//   node scripts/testes/nota-sem-orcamento.test.js
//
// O que prova, pelas rotas de verdade (banco de TESTE):
//   - POST /admin/orcamentos/avulsos com origem 'nota' cria NT-…, já
//     aprovado, Peças/Serviço, sem condições comerciais; origem desconhecida
//     é 400; sem origem continua criando OR-… em rascunho;
//   - a lista do admin traz a nota com origem 'nota' (o Financeiro lê dela);
//   - o CLIENTE do condomínio não vê a nota: nem na lista, nem no detalhe,
//     nem no PDF, nem consegue responder; o orçamento comum aprovado do mesmo
//     prédio continua aparecendo para ele;
//   - a nota sem orçamento não leva "Orçamento NT-…" nas informações
//     adicionais da nota fiscal;
//   - (02/12) sem prédio ou sem itens nada é criado; prédio + itens nascem
//     numa transação, com natureza e produto do Omie de cada linha; o
//     "Descartar" (DELETE) apaga o rascunho, mas não nota pedida ao Omie.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const { pool } = require("../../src/db");
const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/admin.routes").adminRouter);
app.use("/cliente", require("../../src/routes/cliente.routes").clienteRouter);

const r = [];
const ok = (nome, cond) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome); };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const criados = [];
  try {
    const condo = (await pool.query("SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id, role FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const HA = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };
    const HC = { Authorization: "Bearer " + jwt.sign({ id: 999999, role: "cliente", condominio_id: condo }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };

    let x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ origem: "nota", condominio_id: condo, tipo: "dedetizacao", forma_pagamento: "x",
      linhas: [{ natureza: "servico", descricao: "Visita técnica", quantidade: 1, valor_unitario: 100 }] }) });
    const nota = await x.json();
    if (nota.id) criados.push(nota.id);
    ok("origem 'nota' cria NT-…, aprovado, Peças/Serviço", x.status === 201 && /^NT-\d{6}$/.test(nota.numero) && nota.status === "aprovado" && nota.origem === "nota" && nota.tipo === "pecas" && !!nota.aprovado_em);
    ok("sem condições comerciais", nota.forma_pagamento === null && nota.prazo_entrega === null && nota.garantia === null);

    x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ origem: "qualquer" }) });
    ok("origem desconhecida: 400", x.status === 400);

    x = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: HA, body: JSON.stringify({ condominio_id: condo }) });
    const orc = await x.json();
    if (orc.id) criados.push(orc.id);
    ok("sem origem: continua OR-… em rascunho", x.status === 201 && /^OR-/.test(orc.numero) && orc.status === "rascunho" && orc.origem === "admin");
    // o orçamento comum aprovado: o cliente tem de continuar vendo
    await pool.query("UPDATE orcamentos SET status = 'aprovado' WHERE id = $1", [orc.id]);

    x = await fetch(`${base}/admin/orcamentos/avulsos?limit=300`, { headers: HA });
    const lista = await x.json();
    const arr = Array.isArray(lista) ? lista : (lista.itens || lista.orcamentos || []);
    ok("a lista do admin traz a nota com origem 'nota'", arr.some(o => o.id === nota.id && o.origem === "nota"));

    x = await fetch(`${base}/cliente/orcamentos`, { headers: HC });
    const cl = await x.json();
    const ids = (cl.orcamentos || []).map(o => o.id);
    ok("o cliente não vê a nota na lista", x.status === 200 && !ids.includes(nota.id));
    ok("o cliente continua vendo o orçamento aprovado comum", ids.includes(orc.id));
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}`, { headers: HC });
    ok("o cliente não abre a nota (404)", x.status === 404);
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}/pdf`, { headers: HC });
    ok("o cliente não baixa o PDF da nota (404)", x.status === 404);
    x = await fetch(`${base}/cliente/orcamentos/${nota.id}/responder`, { method: "POST", headers: HC, body: JSON.stringify({ decisao: "aprovar", nome: "Teste", cargo: "Síndico" }) });
    ok("o cliente não responde a nota (404)", x.status === 404);

    const nf = require("../../src/services/nota-fiscal.service");
    const row = (await pool.query("SELECT * FROM orcamentos WHERE id = $1", [nota.id])).rows[0];
    const rowOrc = (await pool.query("SELECT * FROM orcamentos WHERE id = $1", [orc.id])).rows[0];
    ok("informação adicional: vazia na nota sem orçamento, \"Orçamento OR-…\" no comum",
      nf._infoPadrao(row) === "" && nf._infoPadrao(rowOrc) === `Orçamento ${orc.numero}`);

    // ── Em uma página (02/12/2026) ──
    const prod = (await pool.query("SELECT codigo_produto FROM omie_produtos WHERE NOT inativo LIMIT 1")).rows[0];
    const H = HA;
    const post = async corpo => {
      const res = await fetch(`${base}/admin/orcamentos/avulsos`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
      const j = await res.json();
      if (j && j.id) criados.push(j.id);
      return { status: res.status, corpo: j };
    };
    const conta = async () => (await pool.query("SELECT count(*)::int AS n FROM orcamentos WHERE origem = 'nota'")).rows[0].n;
    const antes = await conta();
    x = await post({ origem: "nota" });
    ok("sem prédio: 400 e nada criado", x.status === 400 && (await conta()) === antes);
    x = await post({ origem: "nota", condominio_id: condo, linhas: [] });
    ok("sem itens: 400 e nada criado", x.status === 400 && /item/.test(x.corpo.error) && (await conta()) === antes);
    x = await post({ origem: "nota", condominio_id: condo, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1, valor_unitario: 0 }] });
    ok("item sem valor: 400", x.status === 400 && /valor/.test(x.corpo.error));
    x = await post({ origem: "nota", condominio_id: condo, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1.5, valor_unitario: 10 }] });
    ok("quantidade fracionada: 400", x.status === 400);
    x = await post({ origem: "nota", condominio_id: condo, linhas: [{ natureza: "peca", descricao: "X", quantidade: 1, valor_unitario: 10, omie_produto_codigo: 999999999999 }] });
    ok("produto fora do catálogo: 422 e nada criado", x.status === 422 && (await conta()) === antes);
    x = await post({ origem: "nota", condominio_id: 999999999, linhas: [{ natureza: "servico", descricao: "Visita", quantidade: 1, valor_unitario: 10 }] });
    ok("prédio inexistente: 400 e nada criado", x.status === 400 && (await conta()) === antes);

    const linhas = [
      { natureza: "servico", descricao: "Troca do selo mecânico", quantidade: 1, valor_unitario: 450 },
      { natureza: "servico", descricao: "Visita técnica", quantidade: 2, valor_unitario: 90.5 },
      ...(prod ? [{ natureza: "peca", descricao: "Peça do catálogo", quantidade: 2, valor_unitario: 38, omie_produto_codigo: prod.codigo_produto }] : []),
      { natureza: "peca", descricao: "Peça sem produto", quantidade: 1, valor_unitario: 12 },
    ];
    x = await post({ origem: "nota", condominio_id: condo, linhas });
    const o = x.corpo;
    ok("cria com prédio e itens (201)", x.status === 201 && o.id && o.origem === "nota" && o.status === "aprovado" && /^NT-\d{6}$/.test(o.numero));
    ok("nasce sem nota (rascunho)", o.nota_status == null && o.condominio_id === condo);
    const esperado = 450 + 181 + (prod ? 76 : 0) + 12;
    ok("devolve o total dos itens", Math.abs(Number(o.valor_total) - esperado) < 0.001);
    const ls = (await pool.query("SELECT descricao, quantidade, valor_unitario, natureza, omie_produto_codigo FROM orcamento_linhas WHERE orcamento_id = $1 ORDER BY id", [o.id])).rows;
    ok("grava todas as linhas, na ordem", ls.length === linhas.length && ls[0].descricao === "Troca do selo mecânico" && ls[1].quantidade === 2);
    ok("natureza de cada linha", ls.map(l => l.natureza).join(",") === linhas.map(l => l.natureza).join(","));
    if (prod) ok("produto do Omie na peça", String(ls[2].omie_produto_codigo) === String(prod.codigo_produto));
    ok("peça sem produto fica sem produto", ls[ls.length - 1].omie_produto_codigo === null);

    // Descartar (DELETE) apaga o rascunho; nota já pedida ao Omie, não.
    const outro = await post({ origem: "nota", condominio_id: condo, linhas: [linhas[0]] });
    await pool.query("UPDATE orcamentos SET nota_status = 'processando' WHERE id = $1", [outro.corpo.id]);
    let d = await fetch(`${base}/admin/orcamentos/avulsos/${outro.corpo.id}`, { method: "DELETE", headers: H });
    ok("não apaga nota processando (409)", d.status === 409 && (await pool.query("SELECT 1 FROM orcamentos WHERE id = $1", [outro.corpo.id])).rows.length === 1);
    await pool.query("UPDATE orcamentos SET nota_status = NULL WHERE id = $1", [outro.corpo.id]);
    d = await fetch(`${base}/admin/orcamentos/avulsos/${o.id}`, { method: "DELETE", headers: H });
    ok("descartar apaga o rascunho e as linhas", d.status === 200
      && !(await pool.query("SELECT 1 FROM orcamentos WHERE id = $1", [o.id])).rows.length
      && !(await pool.query("SELECT 1 FROM orcamento_linhas WHERE orcamento_id = $1", [o.id])).rows.length);

  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    if (criados.length) await pool.query("DELETE FROM orcamentos WHERE id = ANY($1::int[])", [criados]);
    srv.closeAllConnections?.();
    await new Promise(res => srv.close(res));
    await pool.end();
    const bons = r.filter(Boolean).length;
    console.log(`\n${bons}/${r.length} passaram`);
    process.exit(bons === r.length ? 0 : 1);
  }
})();
