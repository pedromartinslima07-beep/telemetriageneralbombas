// src/routes/nota-fiscal.routes.js
//
// Nota fiscal do orçamento aprovado, emitida pelo Omie. Montado em /admin
// (o SW já trata /admin como network first). Regra e molde em
// src/services/nota-fiscal.service.js; fluxo em docs/modulos/nota-fiscal.md.
//
// ⚠️ TUDO PELO ID DA NOTA (07/12/2026, migration 120). A nota era um
// punhado de colunas do orçamento; agora é `notas`, com orcamento_id opcional.
//
//   GET    /admin/notas                         a lista (Financeiro → Notas)
//   POST   /admin/notas                         nota sem orçamento: prédio + itens (+ rascunho), numa transação
//   POST   /admin/notas/nova/previa             prévia da nota ainda não salva (prédio + itens da tela)
//   POST   /admin/notas/nova/impostos           impostos da nota ainda não salva (SimularImpostos, só leitura)
//   DELETE /admin/notas/:id                     descarta a nota sem orçamento ainda não pedida ao Omie
//   POST   /admin/orcamentos/avulsos/:id/nota   a nota do orçamento: acha ou cria (vazia) → { id }
//   GET    /admin/notas/:id                     prévia (não fala com o Omie)
//   POST   /admin/notas/:id/previa              prévia com o que está marcado na página
//   POST   /admin/notas/:id/emitir              emite (exige OMIE_EMISSAO=1)
//   PUT    /admin/notas/:id/rascunho            cobrança, e-mails, informações adicionais, itens editados, serviço e ISS retido
//   DELETE /admin/notas/:id/rascunho            descarta o rascunho
//   POST   /admin/notas/:id/impostos            impostos antes de emitir (SimularImpostos, só leitura)
//   POST   /admin/notas/:id/atualizar           relê o status no Omie (e gera o boleto pendente)
//   POST   /admin/notas/:id/boletos             gera o boleto das parcelas (exige OMIE_EMISSAO=1)
//   GET    /admin/notas/:id/boletos/:titulo/link  PDF do boleto (só leitura)
//   GET    /admin/notas/:id/link                PDF da nota (só leitura)
//   POST   /admin/notas/:id/linhas · PATCH/DELETE /admin/notas/linhas/:linha_id  itens da nota sem orçamento
//   GET  /admin/omie/produtos?q=                       busca no catálogo local (DANFE)
//   POST /admin/omie/produtos/sincronizar              recarrega o catálogo do Omie (só leitura lá)

const express = require("express");
const { authRequired } = require("../middleware/authRequired");
const { gestaoOnly } = require("../middleware/gestaoOnly");
// Emitir nota grava no Omie: só os logins do painel novo (PAINEL_NOVO).
const { painelNovoOnly } = require("../services/painel-novo.service");
const nota = require("../services/nota-fiscal.service");
const catalogo = require("../services/omie-produtos.service");
const { pool } = require("../db");
const { linhaProduto } = require("../services/linha-produto.service");

const router = express.Router();

function _id(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "id inválido" }); return null; }
  return id;
}

function _obj(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

// { parcelas: 1..12, vencimentos?: ["AAAA-MM-DD", ...], banco?: 'bradesco'|'sicredi',
//   boleto?: bool } — o resto é validado em montarPagamento (datas em ordem,
// nenhuma antes de hoje; banco desconhecido vira o padrão).
function _pagamento(v) {
  if (!v || typeof v !== "object") return null;
  const parcelas = Number(v.parcelas);
  const vencimentos = Array.isArray(v.vencimentos) ? v.vencimentos.slice(0, 12).map(x => String(x).slice(0, 10)) : null;
  const banco = typeof v.banco === "string" ? v.banco.slice(0, 20) : undefined;
  const boleto = v.boleto === false ? false : undefined;
  return Number.isInteger(parcelas) ? { parcelas, vencimentos, banco, boleto } : null;
}

function _falha(res, rota, err) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(`[nota] ${rota}:`, err);
  return res.status(status).json({ error: err.message || "Erro na nota fiscal", call: err.call || undefined });
}

// ── A lista e a nota sem orçamento ──────────────────────────────────────────
// A lista do Financeiro → Notas. Entram as notas pedidas ao Omie (qualquer
// situação) e os rascunhos SEM orçamento; a nota de orçamento ainda não pedida
// é só a página aberta, e o orçamento dela já aparece em "aprovados sem nota".
// Os nomes nota_* são os de antes da 120: é deles que a tela sempre leu.
router.get("/notas", authRequired, gestaoOnly, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT n.id, n.numero, n.orcamento_id, o.numero AS orcamento_numero,
              COALESCE(o.condominio_id, n.condominio_id) AS condominio_id,
              COALESCE(NULLIF(c.nome_fantasia, ''), c.nome, o.cliente_nome) AS condominio_nome,
              o.cliente_nome,
              n.tipo AS nota_tipo, n.status AS nota_status, n.numero_nf AS nota_numero, n.url AS nota_url,
              n.erro AS nota_erro, n.valor AS nota_valor, n.solicitada_em AS nota_solicitada_em,
              n.emitida_em AS nota_emitida_em, n.criado_em,
              COALESCE(n.valor, o.valor,
                (SELECT SUM(l.quantidade * l.valor_unitario) FROM orcamento_linhas l WHERE l.orcamento_id = o.id),
                (SELECT SUM(l.quantidade * l.valor_unitario) FROM nota_linhas l WHERE l.nota_id = n.id), 0) AS valor_total
         FROM notas n
         LEFT JOIN orcamentos o ON o.id = n.orcamento_id
         LEFT JOIN condominios c ON c.id = COALESCE(o.condominio_id, n.condominio_id)
        WHERE n.status IS NOT NULL OR n.orcamento_id IS NULL
        ORDER BY COALESCE(n.emitida_em, n.solicitada_em, n.criado_em) DESC, n.id DESC
        LIMIT 2000`
    );
    return res.json(r.rows);
  } catch (err) { return _falha(res, "GET notas", err); }
});

// ⚠️ A NOTA SEM ORÇAMENTO SÓ NASCE COM PRÉDIO E ITENS (02/12/2026, maquete
// /dev/_nota-avulsa-preview.html). A página em branco fica só no navegador e
// o registro nasce no "Salvar", inteiro: prédio + linhas (peça/serviço,
// produto do Omie da peça). Desde 07/12/2026 (migration 120) ela é uma
// `notas` com `nota_linhas`, e não mais um orçamento falso aprovado.
// Prédio + itens da página em branco, validados. Devolve { dados } ou
// { status, error }. `ref` de cada linha é a chave dela na tela (a prévia da
// nota não salva devolve as linhas com ela, no lugar do id).
async function _lerNotaNova(b) {
  const condo = Number(b.condominio_id);
  if (!Number.isInteger(condo) || condo <= 0) return { status: 400, error: "Escolha o prédio da nota." };
  const brutas = Array.isArray(b.linhas) ? b.linhas : [];
  if (!brutas.length) return { status: 400, error: "Lance pelo menos um item." };
  if (brutas.length > 60) return { status: 400, error: "Itens demais para uma nota." };
  const linhas = [];
  for (let k = 0; k < brutas.length; k++) {
    const l = brutas[k] || {};
    const descricao = String(l.descricao || "").trim().slice(0, 500);
    const qtd = Number(l.quantidade);
    const vu = Number(l.valor_unitario);
    if (!descricao) return { status: 400, error: `Item ${k + 1}: falta a descrição.` };
    if (!Number.isInteger(qtd) || qtd <= 0) return { status: 400, error: `Item ${k + 1}: a quantidade é um número inteiro.` };
    if (!(vu > 0)) return { status: 400, error: `Item ${k + 1}: falta o valor.` };
    const pr = await linhaProduto({ natureza: l.natureza === "peca" ? "peca" : "servico",
      ...(l.omie_produto_codigo ? { omie_produto_codigo: l.omie_produto_codigo } : {}) });
    if (pr.erro) return { status: pr.status, error: `Item ${k + 1}: ${pr.erro}` };
    linhas.push({ ref: String(l.ref ?? k + 1).slice(0, 20), descricao, qtd, vu: Math.round(vu * 100) / 100,
      natureza: pr.campos.natureza, produto: pr.campos.omie_produto_codigo ?? null });
  }
  return { dados: { condominioId: condo, linhas, rascunho: _rascunhoNovo(b.rascunho) } };
}

// O que a página em branco já decidiu (17/12/2026): só as chaves que vieram;
// o resto segue o padrão, como na nota salva.
function _rascunhoNovo(v) {
  const r = {};
  if (!v || typeof v !== "object") return r;
  const pag = v.pagamento ? _pagamento(v.pagamento) : null;
  if (pag) r.pagamento = pag;
  if (typeof v.emails === "string") r.emails = v.emails.slice(0, 1000);
  if (typeof v.info_adicional === "string" && v.info_adicional.trim()) r.info_adicional = v.info_adicional.slice(0, 1500);
  if (typeof v.servico === "string" && nota.SERVICOS_NFSE[v.servico]) r.servico = v.servico;
  if (v.iss_retido === true) r.iss_retido = true;
  return r;
}

router.post("/notas", authRequired, gestaoOnly, async (req, res) => {
  try {
    const lido = await _lerNotaNova(req.body || {});
    if (lido.error) return res.status(lido.status).json({ error: lido.error });
    const { condominioId, linhas, rascunho } = lido.dados;
    const n = await nota.criarSemOrcamento({ condominioId, linhas, usuarioId: req.user.id, rascunho });
    // A simulação de impostos feita antes de salvar vale para a nota gravada.
    await nota.herdarImpostosDaNova(n.id).catch(e => console.error("[nota] herdar impostos:", e.message));
    const total = linhas.reduce((s, l) => s + l.qtd * l.vu, 0);
    return res.status(201).json({ ...n, valor_total: Math.round(total * 100) / 100 });
  } catch (err) { return _falha(res, "POST notas", err); }
});

// A nota ainda não salva (17/12/2026): a mesma prévia da página da nota,
// montada do prédio e dos itens da tela. POST só porque leva corpo; não grava
// nada. Antes de /notas/:id, senão "nova" cai no :id.
router.post("/notas/nova/previa", authRequired, gestaoOnly, async (req, res) => {
  try {
    const lido = await _lerNotaNova(req.body || {});
    if (lido.error) return res.status(lido.status).json({ error: lido.error });
    return res.json(await nota.prepararNova(lido.dados));
  } catch (err) { return _falha(res, "POST notas/nova/previa", err); }
});

// Impostos da nota não salva (SimularImpostos, só leitura no Omie).
router.post("/notas/nova/impostos", authRequired, gestaoOnly, async (req, res) => {
  try {
    const lido = await _lerNotaNova(req.body || {});
    if (lido.error) return res.status(lido.status).json({ error: lido.error });
    return res.json(await nota.conferirImpostosNova(lido.dados));
  } catch (err) { return _falha(res, "POST notas/nova/impostos", err); }
});

router.delete("/notas/:id", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try { return res.json(await nota.apagarSemOrcamento(id)); }
  catch (err) { return _falha(res, "DELETE notas/:id", err); }
});

// A nota do orçamento: a página pede o id ao abrir. Cria a linha em `notas`
// (vazia: rascunho) se ainda não houver; uma por orçamento.
router.post("/orcamentos/avulsos/:id/nota", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try { return res.json({ id: await nota.notaDoOrcamento(id, req.user.id) }); }
  catch (err) { return _falha(res, "POST orcamentos/:id/nota", err); }
});

// ── A página da nota ────────────────────────────────────────────────────────
router.get("/notas/:id", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    return res.json(await nota.preparar(id));
  } catch (err) { return _falha(res, "GET nota", err); }
});

// Prévia com a classificação e os produtos marcados na página e ainda não
// gravados. POST só porque leva corpo; não grava nada.
router.post("/notas/:id/previa", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    const b = req.body || {};
    return res.json(await nota.preparar(id, _obj(b.naturezas), _obj(b.produtos), _pagamento(b.pagamento)));
  } catch (err) { return _falha(res, "POST nota/previa", err); }
});

router.post("/notas/:id/emitir", authRequired, gestaoOnly, painelNovoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    const b = req.body || {};
    const info = typeof b.info_adicional === "string" ? b.info_adicional : undefined;
    // O que foi emitido fica no rascunho: a página da nota mostra depois.
    await nota.salvarRascunho(id, req.user, {
      ...(b.pagamento ? { pagamento: _pagamento(b.pagamento) } : {}),
      ...(b.emails !== undefined ? { emails: b.emails } : {}),
      ...(info !== undefined ? { info_adicional: info } : {}),
    });
    const r = await nota.emitir(id, req.user.id, _obj(b.naturezas), _obj(b.produtos), _pagamento(b.pagamento), b.emails === undefined ? null : b.emails, info);
    console.log(`[nota] nota=${id} emitir usuario=${req.user.id} -> ${r.nota_status} ${r.nota_numero || ""}`);
    return res.json(r);
  } catch (err) { return _falha(res, "POST nota/emitir", err); }
});

// O rascunho (migration 104) só existe antes de pedir a nota ao Omie (ou
// depois de uma tentativa que falhou).
router.put("/notas/:id/rascunho", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    const b = req.body || {};
    const campos = {};
    if (b.pagamento !== undefined) campos.pagamento = _pagamento(b.pagamento);
    if (b.emails !== undefined) campos.emails = b.emails == null ? null : String(b.emails);
    if (b.info_adicional !== undefined) campos.info_adicional = b.info_adicional == null ? null : String(b.info_adicional);
    // Itens editados só na nota (30/11/2026): lista na ordem da página, ou null.
    if (b.itens !== undefined) campos.itens = b.itens === null ? null : Array.isArray(b.itens) ? b.itens.slice(0, 200) : [];
    // Serviço da NFS-e (conserto · limpeza · dedetizacao, ou null) e ISS retido (16/12/2026).
    if (b.servico !== undefined) campos.servico = b.servico == null || b.servico === "" ? null : String(b.servico);
    if (b.iss_retido !== undefined) campos.iss_retido = b.iss_retido === true;
    return res.json(await nota.salvarRascunho(id, req.user, campos));
  } catch (err) { return _falha(res, "PUT nota/rascunho", err); }
});

router.delete("/notas/:id/rascunho", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try { return res.json(await nota.descartarRascunho(id)); }
  catch (err) { return _falha(res, "DELETE nota/rascunho", err); }
});

// Só leitura no Omie (SimularImpostos), com cache pelo conteúdo da nota.
router.post("/notas/:id/impostos", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try { return res.json(await nota.conferirImpostos(id)); }
  catch (err) { return _falha(res, "POST nota/impostos", err); }
});

router.post("/notas/:id/atualizar", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    return res.json(await nota.atualizar(id));
  } catch (err) { return _falha(res, "POST nota/atualizar", err); }
});

// ⚠️ GRAVA NO OMIE (GerarBoleto). O boleto de cada parcela da nota emitida;
// o Atualizar já tenta sozinho quando a nota sai, isto é o "tentar de novo".
router.post("/notas/:id/boletos", authRequired, gestaoOnly, painelNovoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try {
    const r = await nota.gerarBoletos(id);
    console.log(`[nota] nota=${id} boletos usuario=${req.user.id} -> ${r.boleto_status}`);
    return res.json(r);
  } catch (err) { return _falha(res, "POST nota/boletos", err); }
});

// O PDF do boleto de uma parcela (ObterBoleto, só leitura no Omie).
router.get("/notas/:id/boletos/:titulo/link", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  const t = String(req.params.titulo || "");
  if (!/^\d{1,18}$/.test(t)) return res.status(400).json({ error: "título inválido" });
  try { return res.json(await nota.linkBoleto(id, t)); }
  catch (err) { return _falha(res, "GET nota/boletos/link", err); }
});

// O PDF da nota (ObterNfe, só leitura no Omie). O link do Omie vence em 24 h,
// então é lido no clique em vez de servir o gravado.
router.get("/notas/:id/link", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  try { return res.json(await nota.linkPdf(id)); }
  catch (err) { return _falha(res, "GET nota/link", err); }
});

// ── Os itens da nota sem orçamento (nota_linhas) ────────────────────────────
// A nota de orçamento não tem itens próprios: os dela são as linhas do
// orçamento, editadas pelas rotas do orçamento. Estas recusam nota de
// orçamento e nota já pedida ao Omie (os itens foram com ela).
const _LINHA_NOTA = `
  SELECT l.id, l.descricao, l.ficha_tecnica, l.quantidade, l.valor_unitario, NULL::text AS tipo_servico,
         l.natureza, l.omie_produto_codigo,
         p.codigo AS produto_codigo, p.descricao AS produto_descricao, p.ncm AS produto_ncm,
         p.unidade AS produto_unidade, p.inativo AS produto_inativo
    FROM nota_linhas l
    LEFT JOIN omie_produtos p ON p.codigo_produto = l.omie_produto_codigo`;

async function _notaEditavel(notaId) {
  const r = await pool.query(`SELECT orcamento_id, status FROM notas WHERE id = $1`, [notaId]);
  if (!r.rowCount) return { status: 404, error: "Nota não encontrada." };
  if (r.rows[0].orcamento_id) return { status: 409, error: "Os itens desta nota são os do orçamento: edite no orçamento." };
  if (["emitida", "processando"].includes(r.rows[0].status)) return { status: 409, error: "Esta nota já foi pedida ao Omie: os itens não mudam mais." };
  return null;
}

router.post("/notas/:id/linhas", authRequired, gestaoOnly, async (req, res) => {
  const id = _id(req, res); if (!id) return;
  const { descricao, ficha_tecnica, quantidade, valor_unitario } = req.body || {};
  if (!descricao || !String(descricao).trim()) return res.status(400).json({ error: "descricao obrigatória" });
  try {
    const trava = await _notaEditavel(id);
    if (trava) return res.status(trava.status).json({ error: trava.error });
    const pr = await linhaProduto(req.body || {});
    if (pr.erro) return res.status(pr.status).json({ error: pr.erro });
    const qtd = Math.max(1, Math.floor(Number(quantidade)) || 1);
    const vu = valor_unitario === "" || valor_unitario == null ? null : Math.max(0, Number(valor_unitario) || 0);
    const ins = await pool.query(
      `INSERT INTO nota_linhas (nota_id, descricao, ficha_tecnica, quantidade, valor_unitario, natureza, omie_produto_codigo)
       VALUES ($1, $2, $3, $4, $5, $6::varchar, $7::bigint) RETURNING id`,
      [id, String(descricao).trim().slice(0, 500), ficha_tecnica ? String(ficha_tecnica).trim().slice(0, 1000) : null, qtd, vu,
       pr.campos.natureza ?? null, pr.campos.omie_produto_codigo ?? null]);
    const r = await pool.query(_LINHA_NOTA + " WHERE l.id = $1", [ins.rows[0].id]);
    return res.status(201).json(r.rows[0]);
  } catch (err) { return _falha(res, "POST notas/:id/linhas", err); }
});

router.patch("/notas/linhas/:linha_id", authRequired, gestaoOnly, async (req, res) => {
  const linhaId = Number(req.params.linha_id);
  if (!Number.isInteger(linhaId) || linhaId <= 0) return res.status(400).json({ error: "linha_id inválido" });
  const b = req.body || {};
  const sets = []; const vals = [linhaId];
  if ("descricao" in b) {
    if (!b.descricao || !String(b.descricao).trim()) return res.status(400).json({ error: "descricao obrigatória" });
    vals.push(String(b.descricao).trim().slice(0, 500)); sets.push(`descricao = $${vals.length}`);
  }
  if ("ficha_tecnica" in b) { vals.push(b.ficha_tecnica ? String(b.ficha_tecnica).trim().slice(0, 1000) : null); sets.push(`ficha_tecnica = $${vals.length}`); }
  if ("quantidade" in b) { vals.push(Math.max(1, Math.floor(Number(b.quantidade)) || 1)); sets.push(`quantidade = $${vals.length}`); }
  if ("valor_unitario" in b) {
    vals.push(b.valor_unitario === "" || b.valor_unitario == null ? null : Math.max(0, Number(b.valor_unitario) || 0));
    sets.push(`valor_unitario = $${vals.length}`);
  }
  try {
    const dono = await pool.query(`SELECT nota_id FROM nota_linhas WHERE id = $1`, [linhaId]);
    if (!dono.rowCount) return res.status(404).json({ error: "Linha não encontrada" });
    const trava = await _notaEditavel(dono.rows[0].nota_id);
    if (trava) return res.status(trava.status).json({ error: trava.error });
    const pr = await linhaProduto(b);
    if (pr.erro) return res.status(pr.status).json({ error: pr.erro });
    for (const [k, v] of Object.entries(pr.campos)) {
      if (k === "peca_usada") continue;
      vals.push(v);
      sets.push(k === "natureza" ? `natureza = $${vals.length}::varchar` : `omie_produto_codigo = $${vals.length}::bigint`);
    }
    if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });
    await pool.query(`UPDATE nota_linhas SET ${sets.join(", ")} WHERE id = $1`, vals);
    const r = await pool.query(_LINHA_NOTA + " WHERE l.id = $1", [linhaId]);
    return res.json(r.rows[0]);
  } catch (err) { return _falha(res, "PATCH notas/linhas", err); }
});

router.delete("/notas/linhas/:linha_id", authRequired, gestaoOnly, async (req, res) => {
  const linhaId = Number(req.params.linha_id);
  if (!Number.isInteger(linhaId) || linhaId <= 0) return res.status(400).json({ error: "linha_id inválido" });
  try {
    const dono = await pool.query(`SELECT nota_id FROM nota_linhas WHERE id = $1`, [linhaId]);
    if (!dono.rowCount) return res.json({ ok: true });
    const trava = await _notaEditavel(dono.rows[0].nota_id);
    if (trava) return res.status(trava.status).json({ error: trava.error });
    await pool.query(`DELETE FROM nota_linhas WHERE id = $1`, [linhaId]);
    return res.json({ ok: true });
  } catch (err) { return _falha(res, "DELETE notas/linhas", err); }
});

// ?historico=1 é o modo do EDITOR DE ITENS do orçamento (peças no orçamento,
// fase A, 20/11/2026): cada produto vem com `ultima_vez` (o preço que a
// General cobrou num orçamento aprovado), o produto lembrado para o texto
// sobe para o topo com `lembrado: true`, e catálogo vazio NÃO dispara a
// sincronização (1 min) no meio da digitação — devolve lista vazia e o
// estado, e a tela diz que o catálogo não está carregado.
// ?orcamento_id= tira o próprio orçamento do "última vez".
router.get("/omie/produtos", authRequired, gestaoOnly, async (req, res) => {
  try {
    const q = String(req.query.q || "").slice(0, 120);
    if (req.query.historico !== "1") {
      return res.json({ produtos: await catalogo.buscar(q, 15), catalogo: await catalogo.estado() });
    }

    // A busca do orçamento também mantém o catálogo vivo: vazio ou com mais
    // de 24 h, dispara a cópia em segundo plano SEM esperar (era só o modal da
    // nota que disparava — e produção ficou com o catálogo vazio, 23/11/2026).
    const estado = await catalogo.sincronizarSeVelho();
    if (!estado.total) return res.json({ produtos: [], catalogo: estado });
    const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 6, 1), 15);
    const orcId = Number(req.query.orcamento_id) || null;
    let produtos = await catalogo.buscar(q, limite);
    const lemb = await catalogo.lembradoPara(q);
    if (lemb) produtos = [lemb, ...produtos.filter(p => p.codigo_produto !== lemb.codigo_produto)].slice(0, limite);
    const hist = await catalogo.historico(produtos.map(p => p.codigo_produto), orcId);
    produtos = produtos.map(p => ({ ...p, ultima_vez: hist.get(p.codigo_produto) || null }));
    return res.json({ produtos, catalogo: estado });
  } catch (err) { return _falha(res, "GET omie/produtos", err); }
});

router.post("/omie/produtos/sincronizar", authRequired, gestaoOnly, async (req, res) => {
  try {
    return res.json(await catalogo.sincronizar());
  } catch (err) { return _falha(res, "POST omie/produtos/sincronizar", err); }
});

module.exports = { notaFiscalRouter: router };
