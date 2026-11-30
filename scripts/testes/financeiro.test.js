// O resumo do Financeiro e o link da NFS-e de contrato (30/11/2026).
//
//   node scripts/testes/financeiro.test.js
//
// ⚠️ O OMIE É SIMULADO: `omie.chamar` estoura e `statusOs` é trocado antes de
// qualquer coisa. ESCREVE NO BANCO DE TESTE e apaga o que criou (códigos
// acima de 9e14).
//
// O que prova: a nota de contrato vem no resumo do mês com `tem_link` e, se
// saiu pelo lote, com o título; o link da NFS-e sai do StatusOS pela OS da
// nota, fica guardado (a segunda vez não chama o Omie) e nota sem OS ou
// inexistente responde 404; a rota recusa o gerente.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const omie = require("../../src/services/omie.service");
omie.chamar = async (rota, call) => { throw new Error("chamada real ao Omie no teste: " + call); };
const chamadas = [];
omie.statusOs = async (os) => { chamadas.push(os); return { ListaRpsNfse: [{ nNfse: "77", cUrlNfse: "https://nfse.exemplo.invalid/" + os }] }; };

const { pool } = require("../../src/db");
const fin = require("../../src/services/financeiro.service");

const r = [];
const ok = (nome, cond) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome); };
const B = 930000000000001;
const CTR = B, NF_OS = B + 1, NF_SEM = B + 2, OS = B + 3, NF_LOTE = B + 4, CTR2 = B + 5;
const comp = "2026-11";

async function limpar() {
  await pool.query(`DELETE FROM omie_faturamento_itens WHERE omie_contrato = ANY($1::bigint[])`, [[CTR, CTR2]]);
  await pool.query(`DELETE FROM omie_contrato_notas WHERE omie_nfse = ANY($1::bigint[])`, [[NF_OS, NF_SEM, NF_LOTE]]);
  await pool.query(`DELETE FROM omie_contratos WHERE omie_codigo = ANY($1::bigint[])`, [[CTR, CTR2]]);
}

async function main() {
  await limpar();
  await pool.query(`INSERT INTO omie_contratos (omie_codigo, numero, situacao, valor_mensal, dia_faturamento) VALUES ($1, 'FIN/1', '10', 500, 1), ($2, 'FIN/2', '10', 300, 1)`, [CTR, CTR2]);
  await pool.query(
    `INSERT INTO omie_contrato_notas (omie_nfse, omie_contrato, numero_nfse, competencia, emitida_em, valor, status, omie_os) VALUES
       ($1, $4, '9101', $5, '2026-11-03', 500, 'F', $6),
       ($2, $4, '9102', $5, '2026-11-04', 500, 'F', NULL),
       ($3, $7, '9103', $5, '2026-11-05', 300, 'F', $6)`,
    [NF_OS, NF_SEM, NF_LOTE, CTR, comp, OS, CTR2]);
  await pool.query(
    `INSERT INTO omie_faturamento_itens (competencia, omie_contrato, status, valor, titulo_vencimento, titulo_valor, titulo_status, boleto_bancario)
     VALUES ($1, $2, 'faturado', 300, '2026-11-10', 300, 'A VENCER', 'NN1')`, [comp, CTR2]);

  const res = await fin.resumoDoMes(comp);
  const n = x => res.notas_contrato.find(y => y.omie_nfse === x);
  ok("a nota com OS vem com tem_link", n(NF_OS)?.tem_link === true && n(NF_OS).pelo_sistema === false && n(NF_OS).titulo === null);
  ok("a nota sem OS vem sem link", n(NF_SEM)?.tem_link === false);
  ok("a nota que saiu pelo lote traz o título", n(NF_LOTE)?.pelo_sistema === true && n(NF_LOTE).titulo?.status === "A VENCER" && n(NF_LOTE).titulo.nosso_numero === "NN1");

  const l1 = await fin.linkNotaContrato(NF_OS);
  ok("o link sai do StatusOS pela OS da nota", l1.link === "https://nfse.exemplo.invalid/" + OS && chamadas.length === 1 && chamadas[0] === OS);
  await fin.linkNotaContrato(NF_OS);
  ok("a segunda vez vem do guardado (o Omie não é chamado de novo)", chamadas.length === 1);
  let e = null; try { await fin.linkNotaContrato(NF_SEM); } catch (x) { e = x; }
  ok("nota sem OS: 404", e?.status === 404);
  e = null; try { await fin.linkNotaContrato(B + 99); } catch (x) { e = x; }
  ok("nota que não existe: 404", e?.status === 404);

  const app = express();
  app.use(express.json());
  app.use("/admin", require("../../src/routes/cobranca.routes"));
  const srv = app.listen(0);
  const base = "http://127.0.0.1:" + srv.address().port;
  const H = role => ({ Authorization: "Bearer " + jwt.sign({ id: 1, role, email: "x@exemplo.invalid" }, process.env.JWT_SECRET, { expiresIn: "5m" }) });
  try {
    let x = await fetch(`${base}/admin/financeiro/notas-contrato/${NF_OS}/link`, { headers: H("admin") });
    const j = await x.json();
    ok("rota do link responde ao admin", x.status === 200 && /exemplo\.invalid/.test(j.link));
    x = await fetch(`${base}/admin/financeiro/notas-contrato/${NF_OS}/link`, { headers: H("gerente") });
    ok("gerente não lê o link (403)", x.status === 403);
    x = await fetch(`${base}/admin/financeiro/notas-contrato/${NF_SEM}/link`, { headers: H("admin") });
    ok("rota devolve o 404 da nota sem OS", x.status === 404);
  } finally {
    srv.closeAllConnections?.();
    await new Promise(res2 => srv.close(res2));
  }
}

main()
  .then(() => { const bons = r.filter(Boolean).length; console.log(`\n${bons}/${r.length} passaram`); process.exitCode = bons === r.length ? 0 : 1; })
  .catch(e => { console.error("ERRO:", e); process.exitCode = 1; })
  .finally(async () => { try { await limpar(); await pool.end(); } catch (_) { /* já fechado */ } process.exit(process.exitCode || 0); });
