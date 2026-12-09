// ============================================================
// NOTA SEM ORÇAMENTO EM UMA PÁGINA (02/12/2026)
// ============================================================
//
// Maquete aprovada: /dev/_nota-avulsa-preview.html. Antes, "Nova nota" criava
// um registro NT-… vazio no clique e abria o EDITOR DE ORÇAMENTO; quem
// desistia deixava um "aprovado sem nota" para trás (NT-000354/355). Agora:
//
//   #/financeiro/notas/nova   a página da nota em branco, só no navegador:
//                             prédio escolhido ali, itens lançados ali (Peça |
//                             Serviço, produto do Omie da peça). Nada é gravado
//                             até "Salvar rascunho" ou "Continuar para emitir"
//                             (POST /admin/notas, que só aceita prédio + itens,
//                             numa transação; a nota tem tabela própria desde a
//                             migration 120, não é mais um orçamento).
//   depois de salvo           a página da nota de sempre (admin-nota.js), com
//                             os itens editáveis no próprio papel (a tabela
//                             compartilhada daqui, GBNotaItens).
//
// O rascunho mora em Financeiro → Notas → Rascunhos. Não é pendência: não
// entra em "aprovados sem nota" nem no Hoje (_orcFaltaNota no admin.js).
// Desenho e porquê em docs/modulos/nota-fiscal.md, seção "Nota sem orçamento".
//
// ⚠️ NADA DE CRASE DENTRO DOS TEMPLATES (ver CLAUDE.md).

// ── A tabela de itens (compartilhada com a página da nota salva) ──────────
// Quem desenha a tabela registra o "dono" (o que fazer em cada mudança). As
// linhas: { k, natureza, descricao, quantidade, valor_unitario, produto }.
window.GBNotaItens = (function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const moeda = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const X = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  let dono = null;

  const qtdNum = s => { const n = Number(String(s ?? "").trim().replace(",", ".")); return Number.isInteger(n) && n > 0 ? n : NaN; };
  const valNum = s => {
    if (typeof s === "number") return s;
    const n = typeof _avParseMoeda === "function" ? _avParseMoeda(s) : Number(String(s || "").replace(/\./g, "").replace(",", "."));
    return n == null || !Number.isFinite(n) ? NaN : n;
  };
  const valTxt = v => (v == null || v === "" ? "" : typeof v === "number"
    ? (typeof _avFmtMoedaInput === "function" ? _avFmtMoedaInput(v) : v.toFixed(2).replace(".", ","))
    : String(v));
  const total = l => { const q = qtdNum(l.quantidade), u = valNum(l.valor_unitario); return q > 0 && u > 0 ? Math.round(q * u * 100) / 100 : NaN; };
  const completa = l => String(l.descricao || "").trim() && qtdNum(l.quantidade) > 0 && valNum(l.valor_unitario) > 0;

  function linhaHtml(l, travado) {
    const peca = l.natureza === "peca";
    const t = total(l);
    const prod = !peca ? "" : l.produto
      ? `<div class="nfi-prod"><span class="nfi-cod">${esc(l.produto.codigo || l.produto.codigo_produto || "")}</span>${l.produto.ncm ? " · NCM " + esc(l.produto.ncm) : ""}${l.produto.inativo ? ' <span class="pp-marca">produto inativo no Omie</span>' : ""}${travado ? "" : ' <button type="button" class="nfp-lk" data-nfi-prod>trocar</button>'}</div>`
      : `<div class="nfi-prod is-falta"><span class="pp-marca">sem produto do Omie</span>${travado ? "" : ' <button type="button" class="nfp-lk" data-nfi-prod>escolher no catálogo</button>'}</div>`;
    if (travado) {
      return `<tr data-nfi-k="${esc(l.k)}"><td><span class="nfi-tipo is-${peca ? "peca" : "serv"}">${peca ? "PEÇA" : "SERVIÇO"}</span></td>
        <td>${esc(l.descricao)}${prod}</td><td class="n">${esc(l.quantidade)}</td><td class="n">${moeda(valNum(l.valor_unitario))}</td>
        <td class="n"><b>${Number.isFinite(t) ? moeda(t) : "—"}</b></td><td></td></tr>`;
    }
    const novo = l.novo ? " is-novo" : "";
    return `
      <tr data-nfi-k="${esc(l.k)}" class="${peca && !l.produto ? "is-falta" : ""}${novo}">
        <td><span class="nfi-seg" role="group" aria-label="Peça ou serviço"><button type="button" data-nfi-nat="servico" class="${peca ? "" : "is-on"}" aria-pressed="${!peca}">Serviço</button><button type="button" data-nfi-nat="peca" class="${peca ? "is-on" : ""}" aria-pressed="${peca}">Peça</button></span></td>
        <td class="nfi-desc"><input class="input" type="text" maxlength="500" data-nfi-campo="descricao" value="${esc(l.descricao)}" placeholder="${peca ? "Digite para buscar no catálogo do Omie" : "Descreva o serviço (vai na nota como está escrito)"}" aria-label="Descrição" autocomplete="off">${prod}</td>
        <td class="n"><input class="input" type="text" inputmode="numeric" data-nfi-campo="quantidade" value="${esc(l.quantidade)}" aria-label="Quantidade"></td>
        <td class="n"><input class="input" type="text" inputmode="decimal" data-nfi-campo="valor_unitario" value="${esc(valTxt(l.valor_unitario))}" placeholder="0,00" aria-label="Valor unitário"></td>
        <td class="n"><b data-nfi-tot>${Number.isFinite(t) ? moeda(t) : "—"}</b></td>
        <td>${l.novo ? "" : `<button type="button" class="nfi-x" data-nfi-tirar title="Tirar o item" aria-label="Tirar o item">${X}</button>`}</td>
      </tr>`;
  }

  // novo: a linha em branco do fim (página salva: grava quando completa).
  function html(linhas, { travado = false, vazio = "", maisTxt = "Adicionar item", novo = null } = {}) {
    const corpo = linhas.length || novo
      ? linhas.map(l => linhaHtml(l, travado)).join("") + (novo ? linhaHtml({ ...novo, novo: true }, false) : "")
      : `<tr><td colspan="6" class="nfi-vazio">${vazio}</td></tr>`;
    return `
      <div class="nfp-tab-wrap"><table class="nfp-tab pp-tab nfi-tab${travado ? "" : " is-editando"}">
        <thead><tr><th class="nfi-c-tipo">Tipo</th><th>Descrição</th><th class="n">Qtd</th><th class="n">Unitário</th><th class="n">Total</th><th class="nfi-c-x"></th></tr></thead>
        <tbody>${corpo}</tbody>
      </table></div>
      ${travado || novo ? "" : `<button type="button" class="nfp-lk nfi-mais" data-nfi-mais>+ ${esc(maisTxt)}</button>`}`;
  }

  // ── a busca do produto do Omie (a mesma rota e o mesmo desenho do orçamento) ──
  const drop = { el: null, input: null, k: null, itens: [], ativo: -1, timer: null, seq: 0, estado: null };
  function garantirDrop() {
    if (drop.el) return drop.el;
    const el = document.createElement("div");
    el.className = "av-pc-drop nfi-drop";
    el.setAttribute("role", "listbox");
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener("mousedown", e => {
      const it = e.target.closest("[data-nfi-i]");
      if (!it) return;
      e.preventDefault();
      escolher(Number(it.dataset.nfiI));
    });
    drop.el = el;
    return el;
  }
  // A página redesenha (o campo é outro elemento, com o mesmo k): a lista
  // segue o campo novo em vez de ficar presa no que saiu da tela.
  function reancorar() {
    if (!drop.input || drop.input.isConnected || drop.k == null) return;
    const novo = document.querySelector(`[data-nfi-k="${drop.k}"] [data-nfi-campo="descricao"]`);
    if (novo) drop.input = novo; else fechar();
  }
  function posicionar() {
    reancorar();
    if (!drop.el || drop.el.hidden || !drop.input) return;
    const r = drop.input.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) { fechar(); return; }
    const larg = Math.min(Math.max(r.width, 460), innerWidth - 24);
    drop.el.style.width = larg + "px";
    drop.el.style.left = Math.max(12, Math.min(r.left, innerWidth - 12 - larg)) + "px";
    const embaixo = innerHeight - r.bottom;
    if (embaixo < 240 && r.top > embaixo) {
      drop.el.style.top = ""; drop.el.style.bottom = (innerHeight - r.top + 4) + "px";
      drop.el.style.maxHeight = Math.max(120, Math.min(340, r.top - 16)) + "px";
    } else {
      drop.el.style.bottom = ""; drop.el.style.top = (r.bottom + 4) + "px";
      drop.el.style.maxHeight = Math.max(120, Math.min(340, embaixo - 16)) + "px";
    }
  }
  function fechar() {
    if (drop.el) drop.el.hidden = true;
    drop.itens = []; drop.ativo = -1; drop.input = null; drop.k = null;
    clearTimeout(drop.timer);
  }
  function desenhar(carregando) {
    const el = garantirDrop();
    const q = drop.input?.value.trim() || "";
    let h;
    if (carregando && !drop.itens.length) h = `<div class="av-pc-msg">Procurando no catálogo do Omie…</div>`;
    else if (drop.estado && !drop.estado.total) h = `<div class="av-pc-msg">O catálogo do Omie ainda não foi copiado para cá${drop.estado.sincronizando ? " (copiando agora, cerca de 1 minuto)" : ""}. A peça fica como texto; escolha o produto antes de emitir.</div>`;
    else if (!drop.itens.length) h = `<div class="av-pc-msg">Nada parecido com "${esc(q)}" no catálogo do Omie. Fica como texto; para a DANFE, cadastre a peça no Omie e atualize o catálogo na página da nota.</div>`;
    else {
      h = drop.itens.map((p, i) => {
        const uv = p.ultima_vez;
        return `<div class="av-pc-it${i === drop.ativo ? " is-ativo" : ""}" role="option" aria-selected="${i === drop.ativo}" data-nfi-i="${i}">
          <div class="av-pc-l1"><span class="av-pc-cod">${esc(p.codigo || p.codigo_produto)}</span><span class="av-pc-nome">${esc(p.descricao)}</span><b>${p.valor_unitario != null ? moeda(p.valor_unitario) : ""}</b></div>
          <div class="av-pc-l2"><span>NCM ${esc(p.ncm || "—")}${p.vezes_faturado ? " · faturado " + p.vezes_faturado + "×" : ""}</span>${p.lembrado ? '<span class="av-pc-lemb">usado da última vez</span>' : ""}<span class="av-pc-esp"></span>${uv && uv.valor != null ? `<span class="av-pc-uv">última vez ${moeda(uv.valor)}</span>` : ""}</div>
        </div>`;
      }).join("") + `<div class="av-pc-rodape"><div class="av-pc-pe"><span>↑↓ e Enter escolhem</span><span>Esc deixa como texto</span></div></div>`;
    }
    el.innerHTML = h;
    el.hidden = false;
    posicionar();
  }
  async function buscar(input, k) {
    const q = input.value.trim();
    if (q.length < 2) { fechar(); return; }
    const seq = ++drop.seq;
    drop.input = input; drop.k = k;
    desenhar(true);
    try {
      const r = await fetch(`/admin/omie/produtos?historico=1&limite=6&q=${encodeURIComponent(q)}`, { headers: authHeaders() });
      reancorar();
      if (seq !== drop.seq || drop.k !== k) return;
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      drop.itens = j.produtos || []; drop.estado = j.catalogo || null;
      drop.ativo = drop.itens.length ? 0 : -1;
    } catch (_) {
      if (seq !== drop.seq) return;
      drop.itens = []; drop.estado = { total: 1 };
    }
    desenhar(false);
  }
  function escolher(i) {
    const p = drop.itens[i];
    const k = drop.k;
    if (!p || k == null) return;
    fechar();
    const preco = p.ultima_vez && p.ultima_vez.valor != null ? Number(p.ultima_vez.valor) : (p.valor_unitario != null ? Number(p.valor_unitario) : null);
    dono?.produto?.(k, { codigo_produto: p.codigo_produto, codigo: p.codigo, descricao: String(p.descricao || "").trim().slice(0, 500), ncm: p.ncm, preco });
  }

  function linhaDe(el) { return el.closest("[data-nfi-k]")?.dataset.nfiK ?? null; }
  function somarLinha(tr) {
    const l = {
      quantidade: tr.querySelector('[data-nfi-campo="quantidade"]')?.value,
      valor_unitario: tr.querySelector('[data-nfi-campo="valor_unitario"]')?.value,
    };
    const b = tr.querySelector("[data-nfi-tot]");
    const t = total(l);
    if (b) b.textContent = Number.isFinite(t) ? moeda(t) : "—";
  }

  // Um ouvinte por raiz (a raiz nunca é recriada; o conteúdo, sim).
  function ligar(raiz) {
    if (!raiz || raiz._nfiLigado) return;
    raiz._nfiLigado = true;
    raiz.addEventListener("click", e => {
      if (!dono || !raiz.querySelector(".nfi-tab")) return;
      let el;
      if ((el = e.target.closest("[data-nfi-nat]"))) { const k = linhaDe(el); if (k != null) dono.natureza?.(k, el.dataset.nfiNat); return; }
      if ((el = e.target.closest("[data-nfi-tirar]"))) { const k = linhaDe(el); if (k != null) dono.tirar?.(k); return; }
      if ((el = e.target.closest("[data-nfi-mais]"))) { dono.adicionar?.(); return; }
      if ((el = e.target.closest("[data-nfi-prod]"))) {
        const tr = el.closest("[data-nfi-k]");
        const inp = tr?.querySelector('[data-nfi-campo="descricao"]');
        if (inp) { inp.focus(); if (inp.value.trim().length >= 2) buscar(inp, tr.dataset.nfiK); }
      }
    });
    raiz.addEventListener("input", e => {
      const el = e.target.closest("[data-nfi-campo]");
      if (!el || !dono) return;
      const tr = el.closest("[data-nfi-k]");
      if (!tr) return;
      somarLinha(tr);
      dono.digitou?.(tr.dataset.nfiK, el.dataset.nfiCampo, el.value);
      // Peça: a descrição busca no catálogo enquanto se digita.
      if (el.dataset.nfiCampo === "descricao" && tr.querySelector('[data-nfi-nat="peca"].is-on')) {
        clearTimeout(drop.timer);
        drop.timer = setTimeout(() => buscar(el, tr.dataset.nfiK), 250);
      }
    });
    raiz.addEventListener("change", e => {
      const el = e.target.closest("[data-nfi-campo]");
      if (!el || !dono) return;
      const tr = el.closest("[data-nfi-k]");
      if (tr) dono.mudou?.(tr.dataset.nfiK, el.dataset.nfiCampo, el.value);
    });
    raiz.addEventListener("keydown", e => {
      reancorar();
      if (!drop.el || drop.el.hidden || e.target !== drop.input) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!drop.itens.length) return;
        drop.ativo = (drop.ativo + (e.key === "ArrowDown" ? 1 : -1) + drop.itens.length) % drop.itens.length;
        desenhar(false);
      } else if (e.key === "Enter") {
        if (drop.ativo >= 0) { e.preventDefault(); escolher(drop.ativo); }
      } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
    });
    raiz.addEventListener("focusout", e => { if (e.target === drop.input) setTimeout(() => { if (document.activeElement !== drop.input) fechar(); }, 150); });
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
  }

  return {
    html, ligar, fechar, reancorar: posicionar, completa, total, qtdNum, valNum,
    set dono(d) { dono = d; }, get dono() { return dono; },
  };
})();

// ── A página em branco ─────────────────────────────────────────────────────
let _nfn = null; // { condo, busca, sel, linhas, info, salvando, aviso } — só no navegador
let _nfnSeq = 0;

function _nfnAtiva() {
  return Boolean(_nfn) && Boolean(document.querySelector('.section[data-section="nota-detalhe"].is-active'));
}

function _nfnEsc(s) { return _waEscaparHtml(s == null ? "" : String(s)); }

function _nfnLinhaVazia(natureza = "servico") {
  return { k: "n" + (++_nfnSeq), natureza, descricao: "", quantidade: "1", valor_unitario: "", produto: null };
}

async function _nfnAbrir({ daRota = false } = {}) {
  // Outra página da nota estava aberta: esta não é ela.
  if (typeof _nfpId !== "undefined") { _nfpId = null; _nfpDados = null; }
  if (typeof _gbNotaAberta !== "undefined") _gbNotaAberta = -1; // acende o Financeiro
  const de = typeof _pgOrigemAtual === "function" ? _pgOrigemAtual() : null;
  _rotaAplicando = true;
  try { showSection("nota-detalhe"); } finally { _rotaAplicando = false; }
  if (!daRota && location.hash !== "#/financeiro/notas/nova") history.pushState(typeof _pgEstado === "function" ? _pgEstado(de) : null, "", "#/financeiro/notas/nova");
  for (const tid of ["topbarTitle", "topbarTitleDesktop"]) { const t = document.getElementById(tid); if (t) t.textContent = "Nova nota"; }
  if (typeof _navSincronizar === "function") _navSincronizar();
  window.scrollTo?.(0, 0);
  _nfn = { condo: null, busca: "", sel: 0, linhas: [_nfnLinhaVazia()], info: "", salvando: false, aviso: null };
  if (typeof _condominios === "undefined" || !Array.isArray(_condominios) || !_condominios.length) {
    try { if (typeof carregarCondominios === "function") await carregarCondominios(); } catch (_) { /* a busca avisa */ }
  }
  _nfnRender();
  document.querySelector("[data-nfn-busca]")?.focus();
}

// Prédio sem nada digitado: nenhum. Com texto: nome, fantasia, endereço, CNPJ.
function _nfnCondos() {
  const lista = (typeof _condominios !== "undefined" && Array.isArray(_condominios) ? _condominios : []).filter(c => c.ativo !== false);
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = norm(_nfn.busca).trim();
  if (!q) return [];
  const qd = q.replace(/\D/g, "");
  return lista.filter(c => {
    const txt = norm([c.nome, c.nome_fantasia, c.endereco, c.bairro].join(" "));
    return q.split(/\s+/).every(p => txt.includes(p)) || (qd.length >= 4 && String(c.cnpj || "").replace(/\D/g, "").includes(qd));
  }).slice(0, 8);
}
const _nfnNome = c => (c.nome_fantasia && c.nome_fantasia.trim()) || c.nome || "Prédio";

function _nfnFaltas() {
  const n = _nfn;
  const out = [];
  if (!n.condo) out.push("predio");
  const ls = n.linhas;
  if (!ls.length || ls.some(l => !GBNotaItens.completa(l))) out.push("itens");
  return out;
}

function _nfnRender() {
  const raiz = document.getElementById("nfPagina");
  if (!raiz || !_nfn) return;
  const n = _nfn;
  const ls = n.linhas;
  const temPeca = ls.some(l => l.natureza === "peca");
  const algumItem = ls.some(l => String(l.descricao).trim());
  const faltas = _nfnFaltas();
  const pronto = !faltas.length && !n.salvando;
  const somaDe = nat => ls.filter(l => l.natureza === nat).reduce((s, l) => s + (GBNotaItens.total(l) || 0), 0);
  const serv = somaDe("servico"), pecas = somaDe("peca");
  const moeda = v => _orcFmtValor(v);
  const c = n.condo;
  const ICO = {
    ok: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>',
    falta: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>',
    espera: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 3" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg>',
  };
  const it = (estado, txt) => `<li class="is-${estado}">${ICO[estado]}<span>${txt}</span></li>`;
  const incompletas = ls.filter(l => !GBNotaItens.completa(l)).length;
  const semProd = ls.filter(l => l.natureza === "peca" && !l.produto).length;
  const semCnpj = c && !String(c.cnpj || "").replace(/\D/g, "");

  const tipoTit = !algumItem ? "NFS-e ou DANFE" : temPeca ? "DANFE" : "NFS-e";
  const tipoSub = !algumItem ? "decide sozinho pelos itens" : temPeca ? "Nota de produto · as peças" : "Nota de serviço · São Paulo";

  let para;
  if (c) {
    const end = [c.endereco, c.bairro, c.cidade && c.uf ? c.cidade + "/" + c.uf : c.cidade].filter(Boolean).join(" · ");
    para = `
      <h4 class="pp-h">${temPeca ? "Destinatário" : "Tomador"}<span class="nfp-lks"><button type="button" class="nfp-lk" data-nfn="trocar">trocar o prédio</button><a class="nfp-lk" href="#/condominios/${c.id}">abrir o cadastro</a></span></h4>
      <div class="pp-l">
        <div class="pp-c pp-2"><span>Razão social</span><b>${_nfnEsc(c.nome || _nfnNome(c))}</b>${c.nome_fantasia && c.nome_fantasia !== c.nome ? `<small>${_nfnEsc(c.nome_fantasia)}</small>` : ""}</div>
        <div class="pp-c${semCnpj ? " is-falta" : ""}"><span>CPF/CNPJ</span><b class="nfp-num">${semCnpj ? "falta no cadastro" : _nfnEsc(c.cnpj)}</b></div>
      </div>
      <div class="pp-l"><div class="pp-c"><span>Endereço</span><b>${_nfnEsc(end || "—")}</b></div></div>`;
  } else {
    const achados = _nfnCondos();
    const sel = Math.min(n.sel, Math.max(0, achados.length - 1));
    para = `
      <h4 class="pp-h"><label for="nfnBusca">Para quem</label></h4>
      <div class="nfn-para">
        <label class="nfn-para-campo"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4"/></svg>
          <input id="nfnBusca" type="text" data-nfn-busca value="${_nfnEsc(n.busca)}" placeholder="Nome, endereço ou CNPJ do prédio" autocomplete="off" aria-label="Prédio da nota"></label>
        ${n.busca.trim() ? (achados.length
          ? `<ul class="nfn-para-lista" role="listbox">${achados.map((x, i) => {
              const doc = String(x.cnpj || "").replace(/\D/g, "");
              return `<li role="option" aria-selected="${i === sel}" class="${i === sel ? "is-sel" : ""}" data-nfn-condo="${x.id}"><b>${_nfnEsc(_nfnNome(x))}</b><small>${_nfnEsc([x.endereco, x.bairro].filter(Boolean).join(" · ") || "sem endereço")}${doc ? " · CNPJ " + _nfnEsc(x.cnpj) : ""}</small>${doc ? "" : '<em class="is-falta">sem CNPJ no cadastro</em>'}</li>`;
            }).join("")}</ul>`
          : `<p class="nfp-nota nfn-para-nada">Nenhum prédio com "${_nfnEsc(n.busca.trim())}".</p>`) : ""}
      </div>`;
  }

  const como = !algumItem ? ""
    : temPeca
      ? `<div class="nfn-como"><b>Com peça: sai DANFE.</b> ${serv ? `O serviço (<span data-nfn-soma="serv">${moeda(serv)}</span>) não sai como linha: entra no preço das peças, na proporção de cada uma.` : "Cada peça precisa do produto do Omie para emitir."}</div>`
      : `<div class="nfn-como"><b>Só serviço: sai NFS-e.</b> Lance uma peça e a nota vira DANFE, com o serviço rateado nas peças.</div>`;

  raiz.innerHTML = `
    ${_pgVoltarHtml("nfn", "Notas")}
    <section class="nfp-topo">
      <header class="nfp-cab">
        <div class="nfp-cab-txt">
          <h1 class="nfp-t">Nova nota <span class="nfp-selo is-rasc">Não salva</span></h1>
          <p class="nfp-sub">Sem orçamento · escolha o prédio e lance os itens. Nada fica gravado até você salvar.</p>
        </div>
        <div class="nfp-acoes">
          <button class="btn" type="button" data-nfn="descartar">Descartar</button>
          <button class="btn" type="button" data-nfn="salvar"${pronto ? "" : " disabled"}>${n.salvando === "salvar" ? "Salvando…" : "Salvar rascunho"}</button>
          ${faltas.length ? `<button type="button" class="nfp-falta" data-nfn="ir-falta">${ICO.falta}${faltas.length === 1 ? "Falta 1 coisa" : "Faltam " + faltas.length + " coisas"}</button>` : ""}
          <button class="btn btnAccent" type="button" data-nfn="seguir"${pronto ? "" : " disabled"}>${n.salvando === "seguir" ? "Salvando…" : "Continuar para emitir"}</button>
        </div>
      </header>
      ${n.aviso ? `<div class="nfp-aviso${n.aviso.erro ? " is-erro" : ""}" role="status">${_nfnEsc(n.aviso.txt)}</div>` : ""}
      <ol class="os-tempo av-tempo nfp-tempo" style="--n:4" aria-label="Situação da nota">
        <li class="is-atual"><span class="os-tempo-rot">Rascunho</span><span class="os-tempo-em">em preenchimento</span></li>
        <li><span class="os-tempo-rot">${temPeca ? "Impostos conferidos" : "Pronta para emitir"}</span><span class="os-tempo-em"></span></li>
        <li><span class="os-tempo-rot">${temPeca ? "Autorizada pela SEFAZ" : algumItem ? "Autorizada pela prefeitura" : "Autorizada"}</span><span class="os-tempo-em"></span></li>
        <li><span class="os-tempo-rot">Boletos gerados</span><span class="os-tempo-em"></span></li>
      </ol>
    </section>
    <div class="nfp-grade">
      <div class="nfp-col">
        <article class="nfp-papel" aria-label="A nota">
          <div class="pp-l pp-topo">
            <div class="pp-c pp-emit"><span>Emitente</span><b>General Bombas</b></div>
            <div class="pp-c pp-tit"><b>${tipoTit}</b><small>${tipoSub}</small><small>Número na emissão</small></div>
          </div>
          ${para}
          <h4 class="pp-h">Itens</h4>
          ${GBNotaItens.html(ls, { vazio: "Nenhum item ainda." })}
          ${como}
          <div class="pp-l pp-tot">
            <div class="pp-c"><span>Serviços</span><b class="nfp-num" data-nfn-soma="serv">${moeda(serv)}</b></div>
            <div class="pp-c"><span>Peças</span><b class="nfp-num" data-nfn-soma="pecas">${moeda(pecas)}</b></div>
            <div class="pp-c"><span>Impostos</span><b class="nfp-num">${temPeca ? "a conferir" : "na emissão"}</b></div>
            <div class="pp-c pp-total"><span>Total da nota</span><b class="nfp-num" data-nfn-soma="total">${moeda(serv + pecas)}</b></div>
          </div>
          <h4 class="pp-h"><label for="nfnInfo">Informações adicionais</label></h4>
          <textarea id="nfnInfo" class="input nfp-larga" rows="3" maxlength="1500" data-nfn-info placeholder="Opcional. Ex.: referente à troca do selo mecânico da bomba 2.">${_nfnEsc(n.info)}</textarea>
          <p class="nfp-nota">Vai no campo de informações complementares da nota.</p>
        </article>
      </div>
      <aside class="nfp-trilho">
        <section class="card nfp-card nfp-emitir" id="nfnParaEmitir" tabindex="-1">
          <h3 class="nfp-h">Para emitir</h3>
          <ul class="nfp-check">
            ${c ? (semCnpj ? it("falta", "CNPJ no cadastro do prédio (só a emissão exige; dá para salvar)") : it("ok", temPeca ? "Destinatário completo" : "Tomador completo")) : it("falta", "Escolher o prédio")}
            ${!algumItem ? it("falta", "Lançar ao menos um item")
              : incompletas ? it("falta", incompletas === 1 ? "1 item sem descrição, quantidade ou valor" : incompletas + " itens sem descrição, quantidade ou valor")
              : it("ok", ls.length === 1 ? "1 item lançado" : ls.length + " itens lançados")}
            ${temPeca ? (semProd ? it("falta", semProd === 1 ? "Produto do Omie em 1 peça" : `Produto do Omie em ${semProd} peças`) : it("ok", "Produto do Omie em todas as peças")) : ""}
            ${it("espera", "Cobrança, e-mails e impostos: na próxima etapa, depois de salvar")}
          </ul>
          ${semProd ? '<p class="nfp-nota">A peça sem produto pode ser salva assim; só a emissão da DANFE exige o produto.</p>' : ""}
          <p class="nfp-nota">Saiu da página sem salvar? Não fica nada para trás: nem rascunho, nem pendência.</p>
        </section>
        <section class="card nfp-card">
          <h3 class="nfp-h">Depois de salvar</h3>
          <p class="nfp-nota">O rascunho fica em Financeiro → Notas → Rascunhos até alguém emitir ou descartar. Ele não conta como orçamento aprovado sem nota.</p>
        </section>
      </aside>
    </div>`;
  _nfnAtualizarSoTotais._chave = _nfnChave();
}

// Os itens da página em branco vivem em _nfn.linhas.
const _nfnDono = {
  digitou(k, campo, valor) {
    const l = _nfn?.linhas.find(x => x.k === k);
    if (!l) return;
    l[campo] = valor;
    // A descrição mudou depois de escolher o produto: o produto continua (o
    // nome é editável, como no orçamento).
    _nfnAtualizarSoTotais();
  },
  mudou() { _nfnRenderMantendoFoco(); },
  natureza(k, nat) {
    const l = _nfn?.linhas.find(x => x.k === k);
    if (!l || l.natureza === nat) return;
    l.natureza = nat;
    if (nat === "servico") l.produto = null;
    _nfnRender();
    document.querySelector(`[data-nfi-k="${k}"] [data-nfi-campo="descricao"]`)?.focus();
  },
  tirar(k) {
    if (!_nfn) return;
    _nfn.linhas = _nfn.linhas.filter(x => x.k !== k);
    if (!_nfn.linhas.length) _nfn.linhas.push(_nfnLinhaVazia());
    _nfnRender();
  },
  adicionar() {
    if (!_nfn) return;
    const ult = _nfn.linhas[_nfn.linhas.length - 1];
    const l = _nfnLinhaVazia(ult ? ult.natureza : "servico");
    _nfn.linhas.push(l);
    _nfnRender();
    document.querySelector(`[data-nfi-k="${l.k}"] [data-nfi-campo="descricao"]`)?.focus();
  },
  produto(k, p) {
    const l = _nfn?.linhas.find(x => x.k === k);
    if (!l) return;
    l.produto = { codigo_produto: p.codigo_produto, codigo: p.codigo, ncm: p.ncm };
    l.natureza = "peca";
    if (p.descricao) l.descricao = p.descricao;
    if (!(GBNotaItens.valNum(l.valor_unitario) > 0) && p.preco > 0) l.valor_unitario = p.preco;
    _nfnRender();
    document.querySelector(`[data-nfi-k="${k}"] [data-nfi-campo="quantidade"]`)?.focus();
  },
};

// Digitar não redesenha a página (o campo perderia o foco): só os números
// do rodapé e o estado dos botões, quando mudam.
function _nfnChave() {
  const n = _nfn;
  const temPeca = n.linhas.some(l => l.natureza === "peca");
  const algum = n.linhas.some(l => String(l.descricao).trim());
  return _nfnFaltas().join(",") + "|" + temPeca + "|" + algum + "|" + n.linhas.filter(l => !GBNotaItens.completa(l)).length;
}
function _nfnAtualizarSoTotais() {
  const n = _nfn;
  const antes = _nfnAtualizarSoTotais._chave;
  const chave = _nfnChave();
  if (chave !== antes) { _nfnRenderMantendoFoco(); return; }
  const soma = nat => n.linhas.filter(l => l.natureza === nat).reduce((s, l) => s + (GBNotaItens.total(l) || 0), 0);
  const serv = soma("servico"), pecas = soma("peca");
  const pos = { serv, pecas, total: serv + pecas };
  document.querySelectorAll("[data-nfn-soma]").forEach(el => { el.textContent = _orcFmtValor(pos[el.dataset.nfnSoma]); });
}

function _nfnRenderMantendoFoco() {
  const a = document.activeElement;
  const k = a?.closest?.("[data-nfi-k]")?.dataset.nfiK;
  const campo = a?.dataset?.nfiCampo;
  const ehInfo = a?.hasAttribute?.("data-nfn-info");
  const ini = a?.selectionStart, fim = a?.selectionEnd;
  _nfnRender();
  let alvo = null;
  if (k && campo) alvo = document.querySelector(`[data-nfi-k="${k}"] [data-nfi-campo="${campo}"]`);
  else if (ehInfo) alvo = document.querySelector("[data-nfn-info]");
  if (alvo) { alvo.focus({ preventScroll: true }); try { if (ini != null) alvo.setSelectionRange(ini, fim); } catch (_) { /* number */ } }
  GBNotaItens.reancorar();
}

async function _nfnSalvar(modo) {
  const n = _nfn;
  if (!n || n.salvando || _nfnFaltas().length) return;
  n.salvando = modo; n.aviso = null; _nfnRender();
  try {
    const corpo = {
      condominio_id: n.condo.id,
      linhas: n.linhas.map(l => ({
        natureza: l.natureza, descricao: String(l.descricao).trim(),
        quantidade: GBNotaItens.qtdNum(l.quantidade), valor_unitario: GBNotaItens.valNum(l.valor_unitario),
        omie_produto_codigo: l.natureza === "peca" && l.produto ? l.produto.codigo_produto : null,
      })),
    };
    const r = await fetch("/admin/notas", {
      method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    });
    const j = await lerRespostaJson(r, "Salvar nota");
    if (!r.ok) throw new Error(j.error || "Não consegui salvar a nota.");
    const nome = _nfnNome(n.condo);
    if (typeof _nfData !== "undefined" && Array.isArray(_nfData)) {
      _nfData.unshift({ id: j.id, numero: j.numero, orcamento_id: null, orcamento_numero: null, condominio_id: n.condo.id,
        condominio_nome: nome, cliente_nome: null, nota_status: null, criado_em: new Date().toISOString(), valor_total: j.valor_total });
    }
    // As informações adicionais moram no rascunho da nota.
    if (n.info.trim()) {
      await fetch(`/admin/notas/${j.id}/rascunho`, {
        method: "PUT", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ info_adicional: n.info }),
      }).catch(() => {});
    }
    _nfn = null;
    window.dispatchEvent(new CustomEvent("gb:orcamentos-mudou"));
    if (modo === "salvar" && window.GBFinanceiro) {
      history.replaceState(null, "", "#/financeiro/notas");
      window.GBFinanceiro.ir("notas", { visao: "rascunhos" });
    } else if (typeof _nfAbrirNota === "function") {
      history.replaceState(null, "", `#/financeiro/notas/${j.id}`);
      await _nfAbrirNota(j.id, { daRota: true, orcId: null });
    }
  } catch (e) {
    if (_nfn) { _nfn.salvando = false; _nfn.aviso = { txt: e.message, erro: true }; _nfnRender(); }
  }
}

function _nfnSair() {
  const n = _nfn;
  const mexeu = n && (n.condo || n.info.trim() || n.linhas.some(l => String(l.descricao).trim() || GBNotaItens.valNum(l.valor_unitario) > 0));
  if (mexeu && !confirm("Descartar esta nota? Nada foi salvo.")) return;
  _nfn = null;
  GBNotaItens.fechar();
  if (typeof _pgVoltarOuIr === "function") _pgVoltarOuIr(() => { location.hash = "#/financeiro/notas"; });
  else location.hash = "#/financeiro/notas";
}

document.addEventListener("DOMContentLoaded", () => {
  const raiz = document.getElementById("nfPagina");
  if (!raiz) return;
  GBNotaItens.ligar(raiz);

  raiz.addEventListener("click", e => {
    if (!_nfnAtiva()) return;
    GBNotaItens.dono = _nfnDono;
    let el;
    if ((el = e.target.closest("[data-nfn]"))) {
      const a = el.dataset.nfn;
      if (a === "descartar") _nfnSair();
      else if (a === "salvar") _nfnSalvar("salvar");
      else if (a === "seguir") _nfnSalvar("seguir");
      else if (a === "trocar") { _nfn.condo = null; _nfn.busca = ""; _nfnRender(); document.querySelector("[data-nfn-busca]")?.focus(); }
      else if (a === "ir-falta") {
        const alvo = document.getElementById("nfnParaEmitir");
        alvo?.scrollIntoView({ behavior: "smooth", block: "start" });
        alvo?.focus({ preventScroll: true });
      }
      return;
    }
    if ((el = e.target.closest("[data-nfn-condo]"))) {
      const c = (_condominios || []).find(x => Number(x.id) === Number(el.dataset.nfnCondo));
      if (!c) return;
      _nfn.condo = c; _nfn.busca = "";
      _nfnRender();
      document.querySelector('[data-nfi-campo="descricao"]')?.focus();
    }
  });

  raiz.addEventListener("input", e => {
    if (!_nfnAtiva()) return;
    GBNotaItens.dono = _nfnDono;
    let el;
    if ((el = e.target.closest("[data-nfn-busca]"))) {
      _nfn.busca = el.value; _nfn.sel = 0;
      const pos = el.selectionStart;
      _nfnRender();
      const nv = document.querySelector("[data-nfn-busca]");
      if (nv) { nv.focus(); try { nv.setSelectionRange(pos, pos); } catch (_) { /* */ } }
    } else if ((el = e.target.closest("[data-nfn-info]"))) {
      _nfn.info = el.value;
    }
  });

  raiz.addEventListener("keydown", e => {
    if (!_nfnAtiva() || !e.target.closest("[data-nfn-busca]")) return;
    const achados = _nfnCondos();
    if (!achados.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      _nfn.sel = (_nfn.sel + (e.key === "ArrowDown" ? 1 : -1) + achados.length) % achados.length;
      const pos = e.target.selectionStart;
      _nfnRender();
      const nv = document.querySelector("[data-nfn-busca]");
      if (nv) { nv.focus(); try { nv.setSelectionRange(pos, pos); } catch (_) { /* */ } }
    } else if (e.key === "Enter") {
      e.preventDefault();
      _nfn.condo = achados[Math.min(_nfn.sel, achados.length - 1)]; _nfn.busca = "";
      _nfnRender();
      document.querySelector('[data-nfi-campo="descricao"]')?.focus();
    }
  });

  // Os ouvintes da tabela de itens perguntam ao dono; a página em branco
  // assume o dono antes de qualquer evento dela (captura).
  for (const tipo of ["input", "change", "click", "keydown"]) {
    raiz.addEventListener(tipo, () => { if (_nfnAtiva()) GBNotaItens.dono = _nfnDono; }, true);
  }
});
