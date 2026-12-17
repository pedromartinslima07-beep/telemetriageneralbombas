// A nota sem orçamento em UMA página (17/12/2026, maquete
// /dev/_nota-unica-preview.html).
//
//   node scripts/testes/nota-pagina-unica.test.js
//
// O que prova, pelas rotas de verdade (banco de TESTE):
//   - POST /admin/notas/nova/previa monta a prévia da nota AINDA NÃO SALVA
//     (prédio + itens da tela) sem gravar nada: tipo, serviço (código)
//     sugerido pela descrição, cobrança com vencimentos, linhas com a chave
//     da tela; "nova" não cai na rota /notas/:id;
//   - o que a tela decidiu (serviço, ISS retido, cobrança) muda a prévia;
//   - POST /admin/notas/nova/impostos: NFS-e sem Omie; DANFE pelo
//     SimularImpostos (dublê), guardado — a mesma consulta não vai duas vezes;
//   - POST /admin/notas com `rascunho` grava serviço, ISS retido, cobrança,
//     e-mails e informações adicionais junto, e a nota salva herda a
//     simulação feita antes de salvar.
//
// ⚠️ O OMIE É DUBLÊ: chamar, procurar cliente e e-mails não saem daqui.
// Apaga o que criou.
require("dotenv").config({ quiet: true });
const express = require("express");
const jwt = require("jsonwebtoken");
const { resolverDatabaseUrl } = require("../../src/db-url");
if (resolverDatabaseUrl().alvo !== "TESTE") { console.error("Recusando: o banco não é o de TESTE."); process.exit(1); }

const omie = require("../../src/services/omie.service");
const emailsOmie = require("../../src/services/omie-emails.service");
const catalogo = require("../../src/services/omie-produtos.service");
let simulacoes = 0;
omie.chamar = async (rota, metodo) => {
  if (metodo !== "SimularImpostos") throw new Error("dublê: só SimularImpostos aqui, veio " + metodo);
  simulacoes++;
  return { det_simul_resp: [{ produto_simul_resp: { codigo_item_integracao: "n2-1", cfop: "5.102", valor_total: 970 },
    imposto: { icms_sn: { cod_sit_trib_icms_sn: "102", valor_icms_sn: 0 }, pis_padrao: { cod_sit_trib_pis: "08" }, cofins_padrao: { cod_sit_trib_cofins: "08" } } }] };
};
omie.acharClientePorDocumento = async () => null;
emailsOmie.doCliente = async () => ({ emails: ["sindico@exemplo.invalid"], fonte: "os", numero: "1", data: "2026-12-01" });
catalogo.sincronizarSeVelho = async () => null;

const { pool } = require("../../src/db");
const app = express();
app.use(express.json());
app.use("/admin", require("../../src/routes/nota-fiscal.routes").notaFiscalRouter);

const r = [];
const ok = (nome, cond, extra) => { r.push(!!cond); console.log((cond ? "✓ " : "✗ ") + nome); if (!cond && extra !== undefined) console.log("   ↳", JSON.stringify(extra).slice(0, 600)); };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const notas = [];
  try {
    const condo = (await pool.query(
      `SELECT id FROM condominios WHERE ativo IS DISTINCT FROM FALSE AND COALESCE(cnpj, '') <> '' AND upper(COALESCE(uf, 'SP')) = 'SP' ORDER BY id LIMIT 1`)).rows[0]?.id
      || (await pool.query("SELECT id FROM condominios ORDER BY id LIMIT 1")).rows[0].id;
    const adm = (await pool.query("SELECT id FROM usuarios WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const H = { Authorization: "Bearer " + jwt.sign({ id: adm.id, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "10m" }), "Content-Type": "application/json" };
    const chamar = async (url, corpo) => {
      const res = await fetch(base + url, { method: "POST", headers: H, body: JSON.stringify(corpo) });
      const j = await res.json();
      if (url === "/admin/notas" && j && j.id) notas.push(j.id);
      return { status: res.status, j };
    };
    const contaNotas = async () => (await pool.query("SELECT count(*)::int AS n FROM notas")).rows[0].n;
    const antes = await contaNotas();

    // ── prévia da nota não salva ──
    let x = await chamar("/admin/notas/nova/previa", { linhas: [] });
    ok("prévia sem prédio: 400 (e não 'id inválido' do :id)", x.status === 400 && /prédio/.test(x.j.error), x.j);

    const lavagem = { ref: "n1", natureza: "servico", descricao: "Lavagem e desinfecção de caixa d'água", quantidade: 1, valor_unitario: 980 };
    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: [lavagem] });
    const p = x.j;
    ok("prévia NFS-e: 200, sem id, sem orçamento", x.status === 200 && p.id === null && p.sem_orcamento === true && p.tipo === "nfse", p);
    ok("serviço sugerido pela descrição: 7.10 / 071002", p.servico?.id === "limpeza" && p.servico.cCodServMun === "071002" && p.servico.escolhido === false, p.servico);
    ok("linhas voltam com a chave da tela", p.linhas?.[0]?.id === "n1", p.linhas);
    ok("cobrança com vencimento (à vista, +5 dias)", p.pagamento?.parcelas === 1 && /^\d{4}-\d{2}-\d{2}$/.test(p.pagamento.lista[0].vencimento) && p.pagamento.lista[0].valor === 980, p.pagamento);
    // Com cliente no Omie, os da última nota; sem, os do cadastro do prédio.
    ok("e-mails na prévia (Omie ou cadastro do prédio)", Array.isArray(p.emails?.lista) && ["os", "predio"].includes(p.emails.fonte)
      && (p.emails.fonte !== "os" || p.emails.lista.includes("sindico@exemplo.invalid")), p.emails);
    ok("nada foi gravado", (await contaNotas()) === antes);

    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: [lavagem],
      rascunho: { servico: "conserto", iss_retido: true, pagamento: { parcelas: 2 } } });
    ok("a escolha da tela muda a prévia: 14.01, ISS retido, 2x", x.j.servico?.id === "conserto" && x.j.servico.escolhido === true
      && x.j.iss_retido === true && x.j.pagamento?.lista?.length === 2, { s: x.j.servico, i: x.j.iss_retido, pg: x.j.pagamento });
    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: [lavagem], rascunho: { servico: "inventado" } });
    ok("serviço desconhecido é ignorado (volta à sugestão)", x.status === 200 && x.j.servico?.id === "limpeza", x.j.servico);

    // ── impostos ──
    x = await chamar("/admin/notas/nova/impostos", { condominio_id: condo, linhas: [lavagem], rascunho: { iss_retido: true } });
    ok("impostos NFS-e: sem Omie, diz serviço e ISS", x.status === 200 && x.j.tipo === "nfse" && x.j.iss_retido === true && simulacoes === 0, x.j);

    const prod = (await pool.query("SELECT codigo_produto FROM omie_produtos WHERE NOT inativo ORDER BY codigo_produto LIMIT 1")).rows[0];
    if (!prod) { ok("catálogo do Omie no banco de teste (para a DANFE)", false); throw new Error("sem omie_produtos no teste"); }
    const danfe = [
      { ref: "n2", natureza: "peca", descricao: "SELO MECÂNICO", quantidade: 2, valor_unitario: 185, omie_produto_codigo: prod.codigo_produto },
      { ref: "n3", natureza: "servico", descricao: "Mão de obra da troca do selo", quantidade: 1, valor_unitario: 600 },
    ];
    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: danfe });
    ok("prévia DANFE: serviço embutido nas peças, total 970", x.j.tipo === "nfe" && x.j.total === 970 && x.j.servico_embutido === 600
      && x.j.itens.length === 1 && x.j.itens[0].codigo_produto != null && x.j.impostos === null, { t: x.j.tipo, tot: x.j.total, it: x.j.itens, imp: x.j.impostos });
    x = await chamar("/admin/notas/nova/impostos", { condominio_id: condo, linhas: danfe });
    ok("impostos DANFE pelo SimularImpostos (dublê): Simples, nada destacado", x.status === 200 && x.j.tipo === "nfe"
      && x.j.simples_nacional === true && x.j.totais?.destacado === 0 && simulacoes === 1, x.j);
    x = await chamar("/admin/notas/nova/impostos", { condominio_id: condo, linhas: danfe });
    ok("a mesma consulta não vai de novo ao Omie", x.status === 200 && simulacoes === 1);
    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: danfe });
    ok("a prévia já traz a simulação guardada", x.j.impostos?.tipo === "nfe", x.j.impostos);
    x = await chamar("/admin/notas/nova/previa", { condominio_id: condo, linhas: [{ ...danfe[0], quantidade: 3 }, danfe[1]] });
    ok("item mudou: a prévia volta sem impostos", x.j.impostos === null);
    ok("nada foi gravado (prévias e simulações)", (await contaNotas()) === antes);

    // ── salvar com o rascunho ──
    x = await chamar("/admin/notas", { condominio_id: condo, linhas: [lavagem],
      rascunho: { servico: "limpeza", iss_retido: true, pagamento: { parcelas: 2 }, emails: "a@exemplo.invalid", info_adicional: "Referente à lavagem de 17/12." } });
    ok("salvar: 201, NT-…", x.status === 201 && /^NT-/.test(x.j.numero), x.j);
    const rasc = (await pool.query("SELECT rascunho FROM notas WHERE id = $1", [x.j.id])).rows[0]?.rascunho || {};
    ok("o rascunho nasce com serviço, ISS, cobrança, e-mails e informações", rasc.servico === "limpeza" && rasc.iss_retido === true
      && rasc.pagamento?.parcelas === 2 && rasc.emails === "a@exemplo.invalid" && rasc.info_adicional === "Referente à lavagem de 17/12." && Boolean(rasc.salvo_em), rasc);
    const g = await fetch(`${base}/admin/notas/${x.j.id}`, { headers: H }).then(res => res.json());
    ok("a nota salva mostra o mesmo: 7.10 escolhido, ISS retido, 2 parcelas", g.servico?.id === "limpeza" && g.servico.escolhido === true
      && g.iss_retido === true && g.pagamento?.lista?.length === 2 && g.rascunho?.emails === "a@exemplo.invalid", { s: g.servico, i: g.iss_retido });

    x = await chamar("/admin/notas", { condominio_id: condo, linhas: [lavagem] });
    const semRasc = (await pool.query("SELECT rascunho FROM notas WHERE id = $1", [x.j.id])).rows[0];
    ok("sem nada decidido: sem rascunho, como antes", x.status === 201 && semRasc.rascunho === null, semRasc);

    x = await chamar("/admin/notas", { condominio_id: condo, linhas: danfe });
    const h = (await pool.query("SELECT rascunho FROM notas WHERE id = $1", [x.j.id])).rows[0]?.rascunho;
    ok("DANFE salva herda a simulação feita antes de salvar", h?.impostos?.tipo === "nfe" && simulacoes === 1, h);
    const gd = await fetch(`${base}/admin/notas/${x.j.id}`, { headers: H }).then(res => res.json());
    ok("e a página da nota salva já mostra os impostos", gd.impostos?.tipo === "nfe" && gd.impostos_vencidos === false, { imp: gd.impostos, v: gd.impostos_vencidos });
  } catch (e) {
    console.error("ERRO:", e);
    r.push(false);
  } finally {
    if (notas.length) await pool.query("DELETE FROM notas WHERE id = ANY($1::int[])", [notas]);
    srv.closeAllConnections?.();
    await new Promise(res => srv.close(res));
    await pool.end();
    const bons = r.filter(Boolean).length;
    console.log(`\n${bons}/${r.length} passaram`);
    process.exit(bons === r.length ? 0 : 1);
  }
})();
