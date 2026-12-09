// O cliente no Omie pelo CNPJ antes da primeira nota (30/11/2026, caso LK2).
//
//   node scripts/testes/nota-cliente-omie.test.js
//
// O que prova (banco de TESTE, Omie simulado — nenhuma chamada real):
//   - prédio novo, sem o código do Omie, mas com CNPJ: a página da nota acha
//     o cliente no Omie pelo CNPJ, grava o código no prédio e traz os e-mails;
//   - a prévia já diz que o cliente está no Omie;
//   - CNPJ que o Omie não conhece: sem e-mail, nada gravado, e a segunda
//     abertura não pergunta de novo ao Omie (10 min);
//   - Omie fora do ar: a página abre do mesmo jeito.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const { pool } = require("../../src/db");
const omie = require("../../src/services/omie.service");
const nf = require("../../src/services/nota-fiscal.service");
omie.chamar = async (rota, call) => { throw new Error("chamada real ao Omie no teste: " + call); };

const r = [];
const ok = (nome, cond, extra) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome + (cond || extra === undefined ? "" : "  → " + JSON.stringify(extra))); };

const COD = 930000000000001;
const CNPJ_OK = "11222333000181", CNPJ_NAO = "99888777000166", CNPJ_FORA = "55444333000122";

(async () => {
  const criados = { condos: [], orcs: [] };
  try {
    const adm = (await pool.query("SELECT id FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0].id;
    const novoCaso = async (cnpj) => {
      const c = (await pool.query(`INSERT INTO condominios (nome, cnpj, cidade, uf) VALUES ('TESTE LK2 ' || $1, $1, 'São Paulo', 'SP') RETURNING id`, [cnpj])).rows[0].id;
      criados.condos.push(c);
      const o = (await pool.query(`INSERT INTO orcamentos (numero, condominio_id, status, criado_por, tipo, origem) VALUES ('TESTE-CLOMIE-' || $1, $2, 'aprovado', $3, 'pecas', 'admin') RETURNING id`, [cnpj, c, adm])).rows[0].id;
      criados.orcs.push(o);
      await pool.query(`INSERT INTO orcamento_linhas (orcamento_id, descricao, quantidade, valor_unitario, natureza) VALUES ($1, 'Conserto', 1, 100, 'servico')`, [o]);
      // A nota do orçamento (migration 120): a página abre por ela.
      const n = await nf.notaDoOrcamento(o, adm);
      return { c, o, n };
    };

    const chamadas = [];
    omie.acharClientePorDocumento = async (doc) => {
      chamadas.push(doc);
      if (doc === CNPJ_FORA) throw new Error("Omie fora do ar");
      return doc === CNPJ_OK ? { codigo_cliente_omie: COD, cnpj_cpf: doc } : null;
    };
    // Os e-mails do cliente, como a cópia do Omie guardaria (omie-emails.service).
    await pool.query(`INSERT INTO omie_cliente_emails (omie_cliente, emails, fonte, lido_em) VALUES ($1, 'financeiro@lk2.com.br', 'cadastro', NOW())
      ON CONFLICT (omie_cliente) DO UPDATE SET emails = EXCLUDED.emails, fonte = EXCLUDED.fonte, lido_em = NOW()`, [COD]);

    // 1. Achado pelo CNPJ.
    const a = await novoCaso(CNPJ_OK);
    let p = await nf.preparar(a.n);
    ok("acha o cliente pelo CNPJ e traz os e-mails do Omie", p.emails.lista.join() === "financeiro@lk2.com.br" && p.emails.fonte === "cadastro", p.emails);
    const cod = (await pool.query("SELECT omie_cliente_codigo FROM condominios WHERE id = $1", [a.c])).rows[0].omie_cliente_codigo;
    ok("grava o código do Omie no prédio", Number(cod) === COD, cod);
    ok("a prévia já diz que o cliente está no Omie", Number(p.destinatario.omie_codigo) === COD && Number(p.cliente.omie_codigo) === COD, { d: p.destinatario.omie_codigo, c: p.cliente.omie_codigo });
    const n1 = chamadas.length;
    await nf.preparar(a.n);
    ok("com o código gravado, não procura de novo", chamadas.length === n1);

    // 2. O Omie não conhece o CNPJ.
    const b = await novoCaso(CNPJ_NAO);
    p = await nf.preparar(b.n);
    const codB = (await pool.query("SELECT omie_cliente_codigo FROM condominios WHERE id = $1", [b.c])).rows[0].omie_cliente_codigo;
    ok("CNPJ desconhecido: sem e-mail e nada gravado", p.emails.lista.length === 0 && codB == null, { e: p.emails, codB });
    const n2 = chamadas.filter(d => d === CNPJ_NAO).length;
    await nf.preparar(b.n);
    ok("a segunda abertura não pergunta de novo ao Omie", chamadas.filter(d => d === CNPJ_NAO).length === n2);

    // 3. O Omie fora do ar.
    const c = await novoCaso(CNPJ_FORA);
    let erro = null;
    try { p = await nf.preparar(c.n); } catch (e) { erro = e.message; }
    ok("Omie fora do ar: a página abre, sem e-mail", !erro && p.emails.lista.length === 0, erro);
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    for (const o of criados.orcs) {
      await pool.query("DELETE FROM orcamento_linhas WHERE orcamento_id = $1", [o]);
      await pool.query("DELETE FROM orcamentos WHERE id = $1", [o]);
    }
    for (const c of criados.condos) await pool.query("DELETE FROM condominios WHERE id = $1", [c]);
    await pool.query("DELETE FROM omie_cliente_emails WHERE omie_cliente = $1", [COD]);
    await pool.end();
    const n = r.filter(Boolean).length;
    console.log(`\n${n}/${r.length} passaram`);
    process.exit(n === r.length ? 0 : 1);
  }
})();
