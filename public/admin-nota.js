// ============================================================
// PÁGINA DA NOTA FISCAL (23/11/2026, migration 104)
// ============================================================
//
// Opção B da maquete /dev/_nota-preview.html, escolhida pelo Pedro: a nota é
// um DOCUMENTO com endereço próprio (#/orcamentos/<id>/nota), no molde dos
// ERPs (Omie, Bling, Tiny), e não mais um modal por cima do orçamento.
// Desenho e porquê em docs/modulos/nota-fiscal.md, seção "A página da nota".
//
//   antes de emitir   rascunho salvo sozinho (cobrança, e-mails, informações
//                     adicionais), impostos conferidos no Omie (DANFE), o que
//                     falta no orçamento com o atalho, espelho da nota
//   depois            número, situação, PDF, boletos, histórico
//
// Peça/Serviço e o produto do Omie de cada peça continuam sendo do ORÇAMENTO:
// aqui só aparecem como pendência, com o atalho que grava na linha (mesma
// rota do editor) ou que leva até ela.
//
// ⚠️ A PÁGINA É DA NOTA, NÃO DO ORÇAMENTO (07/12/2026, migration 120). Tudo
// aqui usa o id da nota (`notas.id`, rotas /admin/notas/:id). O orçamento é
// só um jeito de chegar: _nfAbrirPagina(orcId) pede ao servidor a nota dele
// (acha ou cria) e abre por ela. A nota sem orçamento abre direto
// (_nfAbrirNota) e mora no Financeiro: #/financeiro/notas/<id da nota>.
//
// ⚠️ NADA DE CRASE DENTRO DOS TEMPLATES (ver CLAUDE.md).

let _nfpId = null;        // a NOTA da página aberta (notas.id)
let _nfpOrcId = null;     // o orçamento dela, ou null (nota sem orçamento)
let _nfpDados = null;     // a prévia do servidor (GET /nota)
let _nfpPag = null;       // a cobrança na tela
let _nfpOcupado = false;  // gravando, conferindo ou emitindo
let _nfpAviso = null;     // { txt, erro }
let _nfpSalvoEm = null;   // hora do último rascunho salvo
let _nfpSalvando = null;  // timer do salvar
let _nfpImpErro = null;   // por que os impostos não vieram
let _nfpCarregando = null; // id sendo carregado agora (trava pedido repetido)
// Itens editados só na nota (30/11/2026): { id, lista: [{ descricao,
// ficha_tecnica, quantidade, valor_unitario }] } enquanto a tabela está em
// edição — os campos como texto, do jeito que se digita.
let _nfpEdit = null;
// Nota sem orçamento (02/12/2026): a linha nova, ainda sem id, que grava
// sozinha quando fica completa (descrição, quantidade, valor).
let _nfpNovo = null;

const _NFP_STATUS = {
  processando: ["Processando", "is-proc"],
  emitida: ["Autorizada", "is-ok"],
  erro: ["Falhou", "is-erro"],
  cancelada: ["Cancelada no Omie", "is-erro"],
};

function _nfpEsc(s) { return _waEscaparHtml(s == null ? "" : String(s)); }
const _nfpMoeda = (v) => _orcFmtValor(v);
const _nfpDataBr = (d) => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "";
const _nfpHora = (d) => d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";

function _nfpNaPagina() {
  return Boolean(document.querySelector('.section[data-section="nota-detalhe"].is-active'));
}

// A nota sem orçamento (migration 120): itens próprios, mora no Financeiro.
function _nfpDireta() {
  if (_nfpDados && Number(_nfpDados.id) === Number(_nfpId)) return Boolean(_nfpDados.sem_orcamento);
  const n = (typeof _nfData !== "undefined" && Array.isArray(_nfData) ? _nfData : []).find(x => Number(x.id) === Number(_nfpId));
  return !!n && !n.orcamento_id;
}

// A nota de um orçamento (de um botão ou do endereço #/orcamentos/<id>/nota).
// O servidor acha a nota dele ou cria uma vazia (rascunho); a página abre
// pela nota.
async function _nfAbrirPagina(orcId, { daRota = false } = {}) {
  orcId = Number(orcId);
  if (!Number.isInteger(orcId) || orcId <= 0) return;
  // Já é a nota deste orçamento: não pergunta de novo.
  if (_nfpOrcId === orcId && _nfpId) return _nfAbrirNota(_nfpId, { daRota, orcId });
  const conhecida = (typeof _avData !== "undefined" && Array.isArray(_avData) ? _avData : []).find(o => o.id === orcId)?.nota_id;
  if (conhecida) return _nfAbrirNota(conhecida, { daRota, orcId });
  try {
    const r = await fetch(`/admin/orcamentos/avulsos/${orcId}/nota`, { method: "POST", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Nota fiscal");
    if (!r.ok || !j.id) throw new Error(j.error || "Não consegui abrir a nota deste orçamento.");
    const o = (typeof _avData !== "undefined" && Array.isArray(_avData) ? _avData : []).find(x => x.id === orcId);
    if (o) o.nota_id = j.id;
    return _nfAbrirNota(j.id, { daRota, orcId });
  } catch (e) { alert(e.message); }
}

// Abre a página pela nota. `orcId` = o orçamento dela, quando quem chama sabe
// (decide o endereço antes de a nota chegar do servidor).
async function _nfAbrirNota(notaId, { daRota = false, orcId } = {}) {
  notaId = Number(notaId);
  if (!Number.isInteger(notaId) || notaId <= 0) return;
  // A página em branco (admin-nota-nova.js) divide a seção com esta.
  if (typeof _nfn !== "undefined") _nfn = null;
  if (_nfpId !== notaId) _nfpNovo = null;
  if (orcId === undefined) {
    const n = (typeof _nfData !== "undefined" && Array.isArray(_nfData) ? _nfData : []).find(x => Number(x.id) === notaId);
    orcId = n ? (n.orcamento_id || null) : (_nfpId === notaId ? _nfpOrcId : null);
  }
  orcId = orcId ? Number(orcId) : null;
  // Nota sem orçamento: mora no Financeiro (menu, barra, endereço).
  const direta = !orcId;
  if (typeof _gbNotaAberta !== "undefined") _gbNotaAberta = direta ? notaId : null;
  const destino = direta ? `#/financeiro/notas/${notaId}` : `#/orcamentos/${orcId}/nota`;
  const de = _pgOrigemAtual();
  if (!_nfpNaPagina()) {
    _rotaAplicando = true;
    try { showSection("nota-detalhe"); } finally { _rotaAplicando = false; }
    document.querySelector(".content")?.scrollTo?.(0, 0);
    window.scrollTo?.(0, 0);
  }
  // Vindo da página em branco (ou de outra nota) a seção já está aberta, sem
  // showSection: o menu e a barra acompanham daqui (de orçamento acende
  // Orçamentos; sem orçamento, Financeiro).
  if (typeof _navSincronizar === "function") _navSincronizar();
  for (const tid of ["topbarTitle", "topbarTitleDesktop"]) { const t = document.getElementById(tid); if (t) t.textContent = "Nota fiscal"; }
  if (!daRota && location.hash !== destino) history.pushState(_pgEstado(de), "", destino);
  // O roteador pode chamar de novo para o mesmo endereço (boot, hashchange):
  // a mesma nota já aberta ou a caminho não é pedida outra vez.
  if (daRota && _nfpId === notaId && (_nfpDados || _nfpCarregando === notaId)) return;
  if (_nfpId !== notaId) { _nfpDados = null; _nfpPag = null; _nfpAviso = null; _nfpImpErro = null; _nfpSalvoEm = null; }
  _nfpId = notaId;
  _nfpOrcId = orcId;
  const raiz = document.getElementById("nfPagina");
  // Esboço (26/11/2026): voltar, cabeçalho, linha do tempo, o papel e o
  // trilho no lugar, no formato final (ver _esq no admin.js).
  if (raiz && !_nfpDados) {
    const num = orcId ? (typeof _avData !== "undefined" ? _avData : []).find(o => o.id === orcId)?.numero : null;
    raiz.innerHTML = `${_pgVoltarHtml("nf", num || (direta ? "Notas" : "Orçamento"))}
      <div class="esq-cx" aria-busy="true" aria-label="Carregando a nota">
        <section class="nfp-topo">
          <header class="nfp-cab"><div class="nfp-cab-txt">${_esq("300px", 22)}${_esq("360px", 12, "esq-mt")}</div><div class="nfp-acoes">${_esq("130px", 34)}</div></header>
          <div class="nfp-tempo-esq">${_esqTempo(4)}</div>
        </section>
        <div class="nfp-grade">
          <div class="nfp-col"><article class="nfp-papel">${_esq("100%", 64)}${_esq("100%", 40, "esq-mt")}${_esq("30%", 13, "esq-mt2")}${_esq("100%", 46, "esq-mt")}${_esq("30%", 13, "esq-mt2")}${_esq("100%", 120, "esq-mt")}</article></div>
          <aside class="nfp-trilho"><section class="card nfp-card">${_esqBloco(4)}</section><section class="card nfp-card">${_esqBloco(3)}</section></aside>
        </div>
      </div>`;
  }
  await _nfpCarregar();
}

async function _nfpCarregar() {
  const id = _nfpId;
  _nfpCarregando = id;
  try {
    const r = await fetch(`/admin/notas/${id}`, { headers: authHeaders() });
    const j = await lerRespostaJson(r, "Nota fiscal");
    if (!r.ok) throw new Error(j.error || "Erro ao abrir a nota");
    if (id !== _nfpId) return;
    _nfpDados = j;
    _nfpOrcId = j.orcamento?.id || null;
    // A nota sem orçamento muda os itens aqui: a lista de Rascunhos lê o
    // valor de _nfData.
    _nfpSincronizarLista();
    _nfpSincPag();
    _nfpSalvoEm = j.rascunho?.salvo_em || null;
    _nfpRender();
    _nfpConferirSozinho();
  } catch (e) {
    const raiz = document.getElementById("nfPagina");
    if (raiz) raiz.innerHTML = `${_pgVoltarHtml("nf", "Orçamento")}${_pgVazioHtml("Não consegui abrir a nota", e.message, true)}`;
  } finally { if (_nfpCarregando === id) _nfpCarregando = null; }
}

function _nfpSincPag() {
  const p = _nfpDados?.pagamento;
  _nfpPag = p ? { parcelas: p.parcelas, vencimentos: p.lista.map(x => x.vencimento), banco: p.banco, boleto: p.boleto } : null;
}

// ── Estado derivado ────────────────────────────────────────────────────────
function _nfpEstado() {
  const st = _nfpDados?.nota?.nota_status || null;
  return { st, editavel: !st || st === "erro" };
}

function _nfpPendencias() {
  const p = _nfpDados;
  const efetiva = l => l.natureza || l.natureza_sugerida;
  const out = [];
  const cob = p.linhas.filter(l => l.cobravel);
  const semMarca = cob.filter(l => !l.natureza);
  if (semMarca.length) out.push({ tipo: "marca", linhas: semMarca });
  if (p.tipo === "nfe") {
    for (const l of cob) {
      if (efetiva(l) !== "peca") continue;
      if (!l.omie_produto_codigo) out.push({ tipo: "produto", linha: l, lembrado: (l.sugestoes || []).find(s => s.lembrado) || null });
      else if (l.produto?.inativo) out.push({ tipo: "inativo", linha: l });
    }
  }
  return out;
}

// Bloqueio que não é pendência do orçamento (status, CNPJ, UF…).
function _nfpBloqueio(pend) {
  const p = _nfpDados;
  if (!p.bloqueio) return null;
  if (pend.length && p.bloqueio_pendencia) return null;
  if (p.nota?.nota_status === "emitida" || p.nota?.nota_status === "processando") return null;
  return p.bloqueio;
}

// ── Desenho ────────────────────────────────────────────────────────────────
function _nfpRender() {
  const raiz = document.getElementById("nfPagina");
  const p = _nfpDados;
  if (!raiz || !p) return;
  const { st, editavel } = _nfpEstado();
  const nfe = p.tipo === "nfe";
  const pend = editavel ? _nfpPendencias() : [];
  const bloq = editavel ? _nfpBloqueio(pend) : null;
  const n = p.nota || {};
  const tipoNome = nfe ? "DANFE · NF-e de produto" : "NFS-e · nota de serviço";
  const rotEmitir = nfe ? "Emitir DANFE" : "Emitir NFS-e";
  const [stRot, stCls] = st ? (_NFP_STATUS[st] || [st, ""]) : ["Rascunho", "is-rasc"];
  const podeEmitir = editavel && !bloq && !pend.length && p.emissao_ligada && !_nfpOcupado;
  // Nota sem orçamento: o número dela (NT-…); de orçamento: o OR-… dele.
  const orcNum = p.orcamento?.numero || p.numero || ("#" + _nfpId);

  let sub;
  if (st === "emitida") sub = `Nº ${_nfpEsc(n.nota_numero || "—")} · autorizada${n.nota_emitida_em ? " em " + _nfpHora(n.nota_emitida_em) : ""}${n.nota_emitida_por_nome ? " · pedida por " + _nfpEsc(n.nota_emitida_por_nome) : ""}`;
  else if (st === "processando") sub = `Pedida ao Omie${n.nota_solicitada_em ? " em " + _nfpHora(n.nota_solicitada_em) : ""}. ${nfe ? "A SEFAZ" : "A prefeitura"} está processando.`;
  else if (st === "cancelada") sub = `Cancelada no Omie. Uma nota nova ${_nfpDireta() ? "" : "para este orçamento "}precisa ser emitida por lá.`;
  else sub = `${_nfpDireta() ? "Sem orçamento · " + _nfpEsc(orcNum) : "Do " + _nfpEsc(orcNum)} · ${_nfpEsc(p.cliente?.nome || "—")} · ${_nfpSalvoEm ? "rascunho salvo " + _nfpHora(_nfpSalvoEm) + (p.rascunho?.salvo_por_nome ? " por " + _nfpEsc(p.rascunho.salvo_por_nome) : "") : "nada alterado ainda"}`;

  // O MOTIVO DO EMITIR APAGADO FICA AO LADO DELE (26/11/2026, maquete
  // /dev/_documentos-preview.html). Antes ele ficava apagado sem dizer por
  // quê, e a resposta estava num cartão vermelho mais abaixo.
  const falta = editavel ? _nfpFaltaContar(pend, bloq) : 0;
  let acoes = "";
  if (editavel) {
    acoes = `
      ${_nfpDireta() && !st ? `<button class="btn" type="button" data-nfp="excluir">Descartar</button>`
        : p.rascunho?.salvo_em ? `<button class="btn" type="button" data-nfp="descartar">Descartar rascunho</button>` : ""}
      <button class="btn nfp-bt-esp" type="button" data-nfp="espelho"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Espelho</button>
      ${falta && !podeEmitir ? `<button type="button" class="nfp-falta" data-nfp="ir-pendencias"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>${falta === 1 ? "Falta 1 coisa" : "Faltam " + falta + " coisas"}</button>` : ""}
      <button class="btn btnAccent" type="button" data-nfp="emitir"${podeEmitir ? "" : " disabled"}>${_nfpOcupado === "emitindo" ? "Emitindo…" : (st === "erro" ? "Tentar de novo" : rotEmitir)}</button>`;
  } else {
    acoes = `
      ${n.nota_url || (nfe && st === "emitida") ? `<button class="btn" type="button" data-nfp="pdf">${nfe ? "DANFE (PDF)" : "Ver a NFS-e"}</button>` : ""}
      ${st === "processando" || st === "emitida" ? `<button class="btn" type="button" data-nfp="atualizar">Atualizar</button>` : ""}`;
  }

  const temBoleto = !!(_nfpPag ? _nfpPag.boleto : n.boleto_status);
  // A linha do tempo é a .os-tempo das outras páginas (chamado, O.S.,
  // orçamento, contrato): bolinha cheia no que foi feito, aro âmbar no que
  // vem a seguir, e uma linha embaixo dizendo a situação. Até 26/11/2026 era
  // uma barra de traços própria, só com o nome da etapa.
  const autorizada = st === "emitida";
  const passos = [
    { rot: "Rascunho", feito: true,
      txt: _nfpSalvoEm ? "salvo " + _nfpHora(_nfpSalvoEm) : (_nfpDireta() ? _nfpEsc(orcNum) : "do " + _nfpEsc(orcNum)) },
    { rot: "Impostos conferidos", feito: Boolean(p.impostos) || autorizada || st === "processando",
      txt: p.impostos ? (p.impostos_vencidos ? "itens mudaram, conferir de novo" : "simulados no Omie") : "" },
    { rot: nfe ? "Autorizada pela SEFAZ" : "Autorizada pela prefeitura", feito: autorizada,
      alerta: st === "erro",
      txt: autorizada ? (n.nota_numero ? "nº " + _nfpEsc(n.nota_numero) : "autorizada")
        : st === "processando" ? "processando no Omie" : st === "erro" ? "a última tentativa falhou"
        : st === "cancelada" ? "cancelada" : "" },
    ...(temBoleto || n.boleto_status ? [{ rot: "Boletos gerados", feito: n.boleto_status === "gerado",
      alerta: Boolean(n.boleto_erro), txt: n.boleto_status === "gerado" ? "gerados no Omie" : n.boleto_erro ? "erro no boleto" : "" }] : []),
  ];
  const atual = passos.findIndex(e => !e.feito);
  const tempoHtml = `<ol class="os-tempo av-tempo nfp-tempo" style="--n:${passos.length}" aria-label="Situação da nota">${passos.map((e, i) => {
    const cls = [e.feito ? "is-feito" : i === atual ? "is-atual" : "", e.alerta ? "is-alerta" : ""].filter(Boolean).join(" ");
    const txt = e.txt || (i === atual ? "a seguir" : "");
    return `<li class="${cls}"><span class="os-tempo-rot">${e.rot}</span><span class="os-tempo-em">${txt}</span></li>`;
  }).join("")}</ol>`;

  raiz.innerHTML = `
    ${_pgVoltarHtml("nf", _nfpDireta() ? "Notas" : (orcNum || "Orçamento"))}
    <section class="nfp-topo">
      <header class="nfp-cab">
        <div class="nfp-cab-txt">
          <h1 class="nfp-t">${tipoNome} <span class="nfp-selo ${stCls}">${_nfpEsc(stRot)}</span></h1>
          <p class="nfp-sub">${sub}</p>
        </div>
        <div class="nfp-acoes">${acoes}</div>
      </header>
      ${_nfpAviso ? `<div class="nfp-aviso${_nfpAviso.erro ? " is-erro" : ""}" role="status">${_nfpEsc(_nfpAviso.txt)}</div>` : ""}
      ${tempoHtml}
    </section>
    <!-- A NOTA É A COLUNA PRINCIPAL (26/11/2026): o espelho, que se
         escondia atrás de um botão, virou o documento da página, com o que
         falta marcado onde falta. O trilho ficou com o que se decide:
         Para emitir, impostos, cobrança, envio. -->
    <div class="nfp-grade">
      <div class="nfp-col">
        ${st === "erro" && n.nota_erro ? `<div class="nfp-caixa is-erro"><b>A última tentativa falhou</b><span>${_nfpEsc(n.nota_erro)}</span></div>` : ""}
        ${_nfpPapelHtml(editavel, pend, bloq)}
        ${_nfpHistHtml()}
      </div>
      <aside class="nfp-trilho">
        ${_nfpParaEmitirHtml(editavel, pend, bloq)}
        ${p.tipo !== "nfe" || p.impostos ? _nfpImpostosHtml(editavel, pend) : ""}
        ${_nfpCobrancaHtml(editavel)}
        ${_nfpEnvioHtml(editavel)}
        ${st === "emitida" ? `<div class="card nfp-card"><h3 class="nfp-h">Corrigir ou cancelar</h3><p class="nfp-nota">Carta de correção e cancelamento são feitos no Omie. Depois, use Atualizar aqui.</p></div>` : ""}
      </aside>
    </div>`;
}

// ── Para emitir (26/11/2026) ─────────────────────────────────────────────
// Uma lista que vai ficando verde até o Emitir acender. Junta o que antes
// eram três caixas soltas no meio da página: "Não dá para emitir" (o
// bloqueio), "Antes de emitir" (as pendências do orçamento, com os mesmos
// botões de resolver) e o "Ainda não conferidos" dos impostos.
function _nfpImpostosOk() {
  const p = _nfpDados;
  return p.tipo !== "nfe" || (Boolean(p.impostos) && !p.impostos_vencidos);
}

function _nfpFaltaContar(pend, bloq) {
  const prod = pend.some(x => x.tipo !== "marca");
  return (bloq ? 1 : 0) + (pend.some(x => x.tipo === "marca") ? 1 : 0) + (prod ? 1 : 0)
    + (!_nfpImpostosOk() && !bloq && !pend.length ? 1 : 0);
}

function _nfpParaEmitirHtml(editavel, pend, bloq) {
  const p = _nfpDados;
  // Emitida, processando ou cancelada: não há o que resolver (o Envio do
  // trilho já diz para quem o Omie mandou).
  if (!editavel) return "";
  const nfe = p.tipo === "nfe";
  const d = p.destinatario || {};
  const marca = pend.find(x => x.tipo === "marca");
  const prod = pend.filter(x => x.tipo === "produto" || x.tipo === "inativo");
  const impOk = _nfpImpostosOk();
  const cadastro = bloq && /CNPJ|cadastro/i.test(bloq) && d.condominio_id
    ? `<a class="nfp-lk" href="#/condominios/${d.condominio_id}">abrir o cadastro do prédio</a>` : "";
  const ICO = {
    ok: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>',
    falta: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>',
    espera: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 3" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg>',
  };
  const it = (estado, txt, extra = "") => `<li class="is-${estado}">${ICO[estado]}<span>${txt}${extra}</span></li>`;
  const linhas = [
    bloq ? it("falta", _nfpEsc(bloq), cadastro) : it("ok", nfe ? "Destinatário completo" : "Tomador completo"),
    marca ? it("falta", `Peça ou serviço em ${marca.linhas.length === 1 ? "1 linha" : marca.linhas.length + " linhas"}`) : it("ok", "Linhas marcadas como peça ou serviço"),
  ];
  if (nfe) {
    linhas.push(prod.length
      ? it("falta", prod.length === 1 ? "Produto do Omie em 1 peça" : `Produto do Omie em ${prod.length} peças`)
      : it("ok", "Produto do Omie em todas as peças"));
    linhas.push(impOk ? it("ok", "Impostos simulados no Omie")
      : _nfpOcupado === "conferindo" ? it("espera", "Conferindo os impostos no Omie…")
      : bloq || pend.length ? it("espera", "Impostos: simulam sozinhos quando o resto estiver certo")
      : it("falta", p.impostos_vencidos ? "Impostos: os itens mudaram desde a última simulação" : "Impostos ainda não conferidos",
          `${_nfpImpErro ? `<small class="nfp-erro">${_nfpEsc(_nfpImpErro)}</small>` : ""}<button type="button" class="nfp-lk" data-nfp="impostos">conferir agora</button>`));
  }
  return `
    <section class="card nfp-card nfp-emitir" id="nfpParaEmitir" tabindex="-1" aria-labelledby="nfpEmitirT">
      <h3 class="nfp-h" id="nfpEmitirT">Para emitir</h3>
      <ul class="nfp-check">${linhas.join("")}</ul>
      ${!p.emissao_ligada ? `<p class="nfp-nota">Emissão desligada neste ambiente (OMIE_EMISSAO). Dá para preparar e conferir tudo; o botão não emite.</p>` : ""}
      ${pend.length ? _nfpPendHtml(pend) : ""}
    </section>`;
}

// As pendências do orçamento, com os botões de resolver. Desde 26/11/2026
// moram dentro do "Para emitir", sem cartão próprio.
function _nfpPendHtml(pend) {
  const ROT = { peca: "peça", servico: "serviço" };
  const itens = pend.map(x => {
    if (x.tipo === "marca") {
      const k = x.linhas.length;
      return `
        <li class="nfp-pend-it">
          <div class="nfp-pend-txt">
            <b>Peça ou serviço?</b>
            <span>${k === 1 ? "Uma linha do orçamento está" : k + " linhas do orçamento estão"} sem marcação. Pelo texto, o sistema sugere:</span>
            <ul class="nfp-sug">${x.linhas.map(l => `
              <li><span>${_nfpEsc(l.descricao)}</span><b>${ROT[l.natureza_sugerida] || "—"}</b>
                <button type="button" class="nfp-lk" data-nfp-linha="${l.id}">corrigir</button></li>`).join("")}
            </ul>
          </div>
          <div class="nfp-pend-acoes"><button type="button" class="btn btn-sm" data-nfp="confirmar">${k === 1 ? "Confirmar a sugestão" : "Confirmar as " + k + " sugestões"}</button></div>
        </li>`;
    }
    const l = x.linha;
    if (x.tipo === "produto") {
      const s = x.lembrado;
      return `
        <li class="nfp-pend-it">
          <div class="nfp-pend-txt">
            <b>Qual produto do Omie é esta peça?</b>
            <span>${_nfpEsc(l.descricao)}</span>
            ${s ? `<span>Da última vez foi <span class="nfp-cod">${_nfpEsc(s.codigo || s.codigo_produto)}</span> ${_nfpEsc(s.descricao || "")}${s.ncm ? " · NCM " + _nfpEsc(s.ncm) : ""}</span>` : ""}
          </div>
          <div class="nfp-pend-acoes">
            ${s ? `<button type="button" class="btn btn-sm" data-nfp-usar="${l.id}" data-cod="${_nfpEsc(s.codigo_produto)}">Usar este</button>` : ""}
            <button type="button" class="btn btn-sm" data-nfp-linha="${l.id}" data-buscar>${s ? "Escolher outro" : _nfpDireta() ? "Escolher nos itens" : "Escolher no orçamento"}</button>
          </div>
        </li>`;
    }
    return `
      <li class="nfp-pend-it">
        <div class="nfp-pend-txt"><b>Produto inativo no Omie</b><span>${_nfpEsc(l.descricao)} · <span class="nfp-cod">${_nfpEsc(l.produto?.codigo || l.omie_produto_codigo)}</span></span></div>
        <div class="nfp-pend-acoes"><button type="button" class="btn btn-sm" data-nfp-linha="${l.id}" data-buscar>${_nfpDireta() ? "Trocar nos itens" : "Trocar no orçamento"}</button></div>
      </li>`;
  }).join("");
  const cat = _nfpDados.catalogo;
  const catTxt = pend.some(x => x.tipo !== "marca") && cat
    ? `<p class="nfp-nota nfp-cat">${cat.sincronizando ? "Atualizando o catálogo do Omie (cerca de 1 min)…" : `Peça nova no Omie? Cadastre lá e atualize a cópia do catálogo${cat.atualizado_em ? " (de " + _nfpHora(cat.atualizado_em) + ")" : ""}.`}
        ${cat.sincronizando ? "" : `<button type="button" class="nfp-lk" data-nfp="catalogo">Atualizar catálogo</button>`}</p>` : "";
  return `
    <div class="nfp-pend">
      <p class="nfp-nota nfp-pend-sub">Resolva aqui; fica gravado ${_nfpDireta() ? "nos itens da nota" : "no orçamento"}.</p>
      <ul class="nfp-pend-lista">${itens}</ul>
      ${catTxt}
    </div>`;
}

// ── A nota como papel (26/11/2026) ───────────────────────────────────────
// O mesmo conteúdo do espelho (_nfpEspelho), no desenho do painel e com o
// que falta marcado no lugar: o CNPJ vazio, a peça sem produto do Omie. O
// espelho fiel, no formato da DANFE, continua a um clique ("Ver no formato
// da DANFE"). Substitui os cartões Destinatário, Itens, Informações
// adicionais e Resumo, que diziam o mesmo em quatro caixas.
function _nfpPapelHtml(editavel, pend, bloq) {
  const p = _nfpDados;
  const nfe = p.tipo === "nfe";
  const d = p.destinatario || {};
  const n = p.nota || {};
  const imp = p.impostos && p.impostos.tipo === "nfe" ? p.impostos : null;
  const t = imp?.totais || {};
  const faltaDe = new Map(pend.filter(x => x.linha).map(x => [String(x.linha.id), x.tipo]));
  const semMarca = new Set((pend.find(x => x.tipo === "marca")?.linhas || []).map(l => String(l.id)));
  const marca = (id) => {
    const f = faltaDe.get(String(id));
    const txt = f === "produto" ? "sem produto do Omie" : f === "inativo" ? "produto inativo no Omie" : semMarca.has(String(id)) ? "peça ou serviço?" : "";
    return txt ? ` <span class="pp-marca">${txt}</span>` : "";
  };
  const end = [d.endereco, d.bairro, d.cidade && d.uf ? d.cidade + "/" + d.uf : d.cidade, d.cep].filter(Boolean).join(" · ");
  const semDoc = !d.documento;
  const tribDe = (i, k) => {
    if (!imp) return "";
    const x = imp.itens.find(y => y.item === `${i.linha_id}-${k + 1}`) || imp.itens[k];
    return x ? (x.icms_cst || "") : "";
  };
  // Sem itens calculados (o que falta no orçamento impede a conta), o papel
  // mostra as linhas do orçamento, marcadas.
  let linhas;
  const editando = _nfpEditando();
  if (editando) {
    // Itens editados só na nota (30/11/2026): os campos no lugar das células.
    linhas = p.itens.map((i, k) => {
      const e = _nfpEdit.lista[k];
      return `
      <tr class="nfp-ed-l">
        ${nfe ? `<td class="nfp-cod">${_nfpEsc(i.codigo || "—")}</td>` : ""}
        <td>${nfe
          ? `${_nfpEsc(i.descricao)}<div class="nfp-ficha">A descrição é a do produto no Omie.</div>`
          : `<input type="text" class="input nfp-ed-desc" data-nfp-ed="descricao" data-k="${k}" maxlength="500" value="${_nfpEsc(e.descricao)}" aria-label="Descrição do item ${k + 1}">
             <textarea class="input nfp-ed-ficha" data-nfp-ed="ficha_tecnica" data-k="${k}" rows="${Math.min(12, Math.max(2, String(e.ficha_tecnica || "").split("\n").length + 1))}" maxlength="3000" placeholder="Um serviço por linha (opcional)" aria-label="Serviços do item ${k + 1}">${_nfpEsc(e.ficha_tecnica)}</textarea>`}</td>
        ${nfe ? `<td class="nfp-num">${_nfpEsc(i.ncm || "—")}</td><td class="nfp-num">${_nfpEsc(i.cfop || "")}</td>` : ""}
        <td class="n"><input type="text" class="input nfp-ed-num" data-nfp-ed="quantidade" data-k="${k}" inputmode="decimal" value="${_nfpEsc(e.quantidade)}" aria-label="Quantidade do item ${k + 1}"></td>
        <td class="n"><input type="text" class="input nfp-ed-num" data-nfp-ed="valor_unitario" data-k="${k}" inputmode="decimal" value="${_nfpEsc(e.valor_unitario)}" aria-label="Unitário do item ${k + 1}"></td>
        <td class="n"><b data-nfp-ed-tot="${k}">${_nfpEdTotal(e)}</b></td>
        ${imp ? "<td></td>" : ""}
      </tr>`;
    }).join("");
  } else if ((p.itens || []).length) {
    linhas = p.itens.map((i, k) => `
      <tr${faltaDe.has(String(i.linha_id)) ? ' class="is-falta"' : ""}>
        ${nfe ? `<td class="nfp-cod">${_nfpEsc(i.codigo || "—")}</td>` : ""}
        <td>${_nfpEsc(i.descricao)}${marca(i.linha_id)}${i.ficha_tecnica ? `<div class="nfp-ficha">${_nfpEsc(i.ficha_tecnica)}</div>` : ""}</td>
        ${nfe ? `<td class="nfp-num">${_nfpEsc(i.ncm || "—")}</td><td class="nfp-num">${_nfpEsc(i.cfop || "")}</td>` : ""}
        <td class="n">${_nfpEsc(i.quantidade)}</td>
        <td class="n">${_nfpMoeda(i.valor_unitario)}</td>
        <td class="n"><b>${_nfpMoeda(i.total)}</b></td>
        ${imp ? `<td class="nfp-num">${_nfpEsc(tribDe(i, k))}</td>` : ""}
      </tr>`).join("");
  } else {
    linhas = (p.linhas || []).filter(l => l.cobravel).map(l => `
      <tr${marca(l.id) ? ' class="is-falta"' : ""}>
        ${nfe ? `<td class="nfp-cod">—</td>` : ""}
        <td>${_nfpEsc(l.descricao)}${marca(l.id)}</td>
        ${nfe ? `<td class="nfp-num">—</td><td class="nfp-num">—</td>` : ""}
        <td class="n">${_nfpEsc(l.quantidade)}</td>
        <td class="n">${_nfpMoeda(l.valor_unitario)}</td>
        <td class="n"><b>${_nfpMoeda(Number(l.valor_unitario || 0) * Number(l.quantidade || 0))}</b></td>
        ${imp ? "<td></td>" : ""}
      </tr>`).join("");
  }
  // Nota sem orçamento (02/12/2026): o papel mostra as LINHAS lançadas,
  // editáveis ali mesmo (Peça | Serviço, produto do Omie, valores), com a
  // tabela da página em branco (GBNotaItens). Os itens calculados (rateio da
  // DANFE) aparecem nos totais e no espelho.
  const diretaEd = _nfpDireta() && editavel && !editando && Boolean(window.GBNotaItens);
  const tabDireta = diretaEd ? GBNotaItens.html(_nfpLinhasDireta(), { vazio: "Nenhum item.", novo: _nfpNovo }) : "";
  const notas = [];
  const sv = p.servico;
  if (p.itens_editados === "ativo" && !editando) notas.push(`Itens editados só na nota. O ${_nfpEsc(p.orcamento?.numero || "orçamento")} continua como foi aprovado (${_nfpMoeda(p.total_do_orcamento)}). ${editavel ? `<button type="button" class="nfp-lk" data-nfp="itens-voltar">Voltar a seguir o orçamento</button>` : ""}`);
  if (p.itens_editados === "velho" && editavel && !editando) notas.push(`<b>O orçamento mudou depois que a nota foi editada:</b> a edição deixou de valer e a nota voltou a seguir o orçamento. Confira e edite de novo, se precisar.`);
  if (nfe && p.servico_embutido > 0) notas.push(`O serviço (${_nfpMoeda(p.servico_embutido)}) não sai como linha: entra no preço das peças, na proporção de cada uma.`);
  if (p.rateado && !(nfe && p.servico_embutido > 0)) notas.push(`O orçamento tem valor total manual: ele foi distribuído entre ${nfe ? "as peças" : "as linhas"}, na proporção de cada uma.`);
  if ((p.linhas || []).some(l => !l.cobravel)) notas.push("Linhas sem valor não entram na nota.");
  if (!nfe && sv && (p.itens || []).some(i => i.servico && i.servico !== sv.id)) notas.push("Os itens de limpeza ou dedetização do orçamento saem com o código deles.");
  const soma = (p.itens || []).reduce((a, i) => a + Number(i.total || 0), 0);
  const info = p.rascunho?.info_adicional ?? p.info_adicional_padrao ?? "";
  const totais = nfe
    ? `<div class="pp-c"><span>Total dos produtos</span><b class="nfp-num">${_nfpMoeda(soma || p.total)}</b></div>
       <div class="pp-c"><span>ICMS</span><b class="nfp-num">${imp ? _nfpMoeda(t.icms) : "a conferir"}</b></div>
       <div class="pp-c"><span>IPI</span><b class="nfp-num">${imp ? _nfpMoeda(t.ipi) : "a conferir"}</b></div>
       <div class="pp-c"><span>Frete</span><b class="nfp-num">${_nfpMoeda(0)}</b></div>`
    : `<div class="pp-c"><span>Valor dos serviços</span><b class="nfp-num">${_nfpMoeda(soma || p.total)}</b></div>
       <div class="pp-c"><span>ISS</span><b>Simples · ${p.iss_retido ? "retido" : "não retido"}</b></div>`;
  return `
    <article class="nfp-papel" aria-label="A nota">
      <div class="pp-l pp-topo">
        <div class="pp-c pp-emit"><span>Emitente</span><b>General Bombas</b></div>
        <div class="pp-c pp-tit"><b>${nfe ? "DANFE" : "NFS-e"}</b><small>${nfe ? "Documento auxiliar da NF-e · 1 - saída" : "Nota fiscal de serviço eletrônica"}</small><small>${n.nota_numero ? "Nº " + _nfpEsc(n.nota_numero) : "Número na emissão"}</small></div>
      </div>
      <div class="pp-l">
        ${nfe ? `<div class="pp-c pp-2"><span>Natureza da operação</span><b>Venda de mercadoria</b></div>` : _nfpServicoHtml(p, editavel)}
        <div class="pp-c"><span>Emissão</span><b class="nfp-num">${n.nota_emitida_em ? _nfpDataBr(String(n.nota_emitida_em).slice(0, 10)) : new Date().toLocaleDateString("pt-BR")}</b></div>
      </div>

      <h4 class="pp-h">${nfe ? "Destinatário" : "Tomador"}${editavel && d.condominio_id ? `<a class="nfp-lk" href="#/condominios/${d.condominio_id}">abrir o cadastro</a>` : ""}</h4>
      <div class="pp-l">
        <div class="pp-c pp-2"><span>Razão social</span><b>${_nfpEsc(d.nome || "—")}</b>${d.fantasia && d.fantasia !== d.nome ? `<small>${_nfpEsc(d.fantasia)}</small>` : ""}</div>
        <div class="pp-c${semDoc && editavel ? " is-falta" : ""}"><span>CPF/CNPJ</span><b class="nfp-num">${semDoc ? (editavel ? "falta no cadastro" : "—") : _nfpEsc(d.documento)}</b></div>
        <div class="pp-c"><span>No Omie</span><b>${d.omie_codigo ? "já cadastrado" : "cadastrado na emissão"}</b></div>
      </div>
      <div class="pp-l"><div class="pp-c"><span>Endereço</span><b>${_nfpEsc(end || "—")}</b></div></div>

      <h4 class="pp-h">${diretaEd ? "Itens" : nfe ? "Produtos" : "Serviços"}${editavel && !editando && !diretaEd ? `<span class="nfp-lks">${!_nfpDireta() && (p.itens || []).length ? `<button type="button" class="nfp-lk" data-nfp="itens-editar">editar na nota</button>` : ""}<a class="nfp-lk" href="${_nfpDireta() ? `#/financeiro/notas/${_nfpId}` : `#/orcamentos/${_nfpOrcId}`}">${_nfpDireta() ? "editar os itens" : "editar no orçamento"}</a></span>` : ""}</h4>
      ${diretaEd ? tabDireta + (_nfpNovo ? `<p class="nfp-nota">O item novo entra sozinho quando tiver descrição, quantidade e valor. <button type="button" class="nfp-lk" data-nfp="novo-cancelar">desistir dele</button></p>` : "") : linhas ? `
        <div class="nfp-tab-wrap"><table class="nfp-tab pp-tab${editando ? " is-editando" : ""}">
          <thead><tr>${nfe ? "<th>Código</th>" : ""}<th>Descrição</th>${nfe ? "<th>NCM</th><th>CFOP</th>" : ""}<th class="n">Qtd</th><th class="n">Unitário</th><th class="n">Total</th>${imp ? "<th>ICMS</th>" : ""}</tr></thead>
          <tbody>${linhas}</tbody>
        </table></div>` : `<p class="nfp-nota">Nenhuma linha com valor no orçamento.</p>`}
      ${editando ? `<div class="nfp-ed-pe">
          <span>Total da nota: <b data-nfp-ed-soma>${_nfpMoeda(_nfpEdSoma())}</b><small>Muda só a nota. O ${_nfpEsc(p.orcamento?.numero || "orçamento")} continua como foi aprovado.</small></span>
          <span class="nfp-ed-bts"><button type="button" class="btn" data-nfp="itens-cancelar">Cancelar</button><button type="button" class="btn btnAccent" data-nfp="itens-salvar">Salvar na nota</button></span>
        </div>` : ""}
      ${notas.map(x => `<p class="nfp-nota">${x}</p>`).join("")}

      <div class="pp-l pp-tot">
        ${totais}
        <div class="pp-c pp-total"><span>Total da nota</span><b class="nfp-num">${_nfpMoeda(p.nota?.nota_valor || p.total)}</b></div>
      </div>

      <h4 class="pp-h"><label for="nfpInfo">Informações adicionais</label></h4>
      <textarea id="nfpInfo" class="input nfp-larga" rows="3" maxlength="1500" data-nfp-info${editavel ? "" : " readonly"}>${_nfpEsc(info)}</textarea>
      <p class="nfp-nota">Vai no campo de informações complementares da nota${nfe ? " (DANFE)" : ""}.</p>
      <p class="pp-pe"><button type="button" class="nfp-lk" data-nfp="espelho">Ver no formato da ${nfe ? "DANFE" : "NFS-e"}</button></p>
    </article>`;
}

function _nfpHistHtml() {
  const p = _nfpDados;
  const n = p.nota || {};
  const ev = [];
  if (p.rascunho?.salvo_em) ev.push([p.rascunho.salvo_em, `Rascunho salvo${p.rascunho.salvo_por_nome ? " por " + _nfpEsc(p.rascunho.salvo_por_nome) : ""}`]);
  if (p.impostos?.em) ev.push([p.impostos.em, p.impostos.tipo === "nfe" ? "Impostos simulados no Omie" : "Tributação conferida"]);
  if (n.nota_solicitada_em) ev.push([n.nota_solicitada_em, `Nota pedida ao Omie${n.nota_emitida_por_nome ? " por " + _nfpEsc(n.nota_emitida_por_nome) : ""}`]);
  if (n.nota_emitida_em) ev.push([n.nota_emitida_em, `Autorizada${n.nota_numero ? " · nº " + _nfpEsc(n.nota_numero) : ""}${n.nota_emails ? " · enviada para " + _nfpEsc(n.nota_emails) : ""}`]);
  if (n.boleto_status === "gerado") ev.push([null, `Boletos gerados${n.banco ? " no " + _nfpEsc(n.banco) : ""}`]);
  if (ev.length < 2) return "";
  ev.sort((a, b) => (a[0] ? new Date(a[0]) : Infinity) - (b[0] ? new Date(b[0]) : Infinity));
  return `
    <section class="card nfp-card">
      <h3 class="nfp-h">Histórico</h3>
      <ul class="nfp-hist">${ev.map(([d, t]) => `<li><span class="nfp-hora">${d ? _nfpHora(d) : ""}</span>${t}</li>`).join("")}</ul>
    </section>`;
}

// O serviço (código) da NFS-e no próprio papel (17/12/2026, maquete
// /dev/_nota-unica-preview.html): o seletor fica logo abaixo do emitente, com
// o código municipal e o NBS ao lado. Usado também pela página em branco.
function _nfpServicoHtml(p, editavel) {
  const sv = p.servico || {};
  if (!editavel) {
    return `<div class="pp-c pp-2"><span>Serviço</span><b>${sv.id ? `${_nfpEsc(sv.cCodServLC116)} · ${_nfpEsc(sv.rotulo)}` : "—"}</b></div>
      <div class="pp-c"><span>Código municipal</span><b class="nfp-num">${_nfpEsc(sv.cCodServMun || "—")}</b>${sv.cNbs ? `<small>NBS ${_nfpEsc(sv.cNbs)}</small>` : ""}</div>`;
  }
  const ops = (p.servicos_opcoes || []).map(o =>
    `<option value="${_nfpEsc(o.id)}"${o.id === sv.id ? " selected" : ""}>${_nfpEsc(o.cCodServLC116)} · ${_nfpEsc(o.curto || o.rotulo)}</option>`).join("");
  const origem = sv.escolhido ? "" : `<em class="nfp-sug">sugerido</em>`;
  const dica = sv.escolhido ? "Escolhido aqui." : p.sem_orcamento ? "Pela descrição dos itens." : "Pelo orçamento.";
  return `<div class="pp-c pp-2 nfp-serv"><span><label for="nfpServico">Serviço da nota</label>${origem}</span>
      <select class="select" id="nfpServico" data-nfp-servico aria-label="Serviço da nota">${ops}</select>
      <small>${dica} Lavagem de caixa d'água é 7.10; conserto de bomba, 14.01.</small></div>
    <div class="pp-c"><span>Código municipal</span><b class="nfp-num">${_nfpEsc(sv.cCodServMun || "—")}</b>${sv.cNbs ? `<small>NBS ${_nfpEsc(sv.cNbs)}</small>` : ""}</div>`;
}

// `p` = a prévia (a da nota salva, ou a da página em branco); `st` = se está
// conferindo e por que falhou.
function _nfpImpostosHtml(editavel, pend, p = _nfpDados, st = { ocupado: _nfpOcupado, erro: _nfpImpErro }) {
  const imp = p.impostos;
  if (p.tipo !== "nfe") {
    // O serviço da NFS-e (16/12/2026): até aqui toda nota saía 14.01. A
    // escolha mora no papel (_nfpServicoHtml); aqui, o ISS.
    const sv = p.servico || {};
    return `
      <section class="card nfp-card">
        <h3 class="nfp-h">Impostos</h3>
        <p class="nfp-regime">Simples Nacional</p>
        ${editavel ? `<label class="nfp-chk"><input type="checkbox" data-nfp-iss${p.iss_retido ? " checked" : ""}> ISS retido pelo tomador</label>` : ""}
        <ul class="nfp-kv">
          <li><span>Serviço</span><b>${_nfpEsc(sv.cCodServLC116 || "—")} · ${_nfpEsc(sv.cCodServMun || "—")}</b></li>
          <li><span>NBS</span><b>${_nfpEsc(sv.cNbs || "—")}</b></li>
          <li><span>ISS</span><b>${p.iss_retido ? "retido" : "não retido"}</b></li>
          <li><span>CBS / IBS</span><b>o Omie calcula</b></li>
        </ul>
        <p class="nfp-nota">O Omie não simula a O.S.: o valor do ISS em reais sai com a nota, pela tributação cadastrada lá.${sv.id && sv.id !== "conserto" ? " Neste serviço o ISS é do município do prédio." : ""}</p>
      </section>`;
  }
  let corpo;
  if (imp) {
    const t = imp.totais || {};
    const pis = imp.itens?.[0]?.pis_cst, cof = imp.itens?.[0]?.cofins_cst;
    corpo = `
      ${imp.simples_nacional ? `<p class="nfp-regime">Simples Nacional · ${_nfpEsc(imp.itens?.[0]?.icms_cst || "")}</p>` : ""}
      <ul class="nfp-kv">
        <li><span>ICMS</span><b>${_nfpMoeda(t.icms)}</b></li>
        ${t.icms_st ? `<li><span>ICMS-ST</span><b>${_nfpMoeda(t.icms_st)}</b></li>` : ""}
        <li><span>IPI</span><b>${_nfpMoeda(t.ipi)}</b></li>
        <li><span>PIS${pis ? " · CST " + _nfpEsc(pis) : ""}</span><b>${_nfpMoeda(t.pis)}</b></li>
        <li><span>COFINS${cof ? " · CST " + _nfpEsc(cof) : ""}</span><b>${_nfpMoeda(t.cofins)}</b></li>
        <li class="is-sep"><span>Destacado na nota</span><b>${_nfpMoeda(t.destacado)}</b></li>
      </ul>
      <p class="nfp-nota">${imp.simples_nacional && !t.destacado ? "Do Simples Nacional: a nota não destaca imposto. " : ""}Simulado pelo Omie ${_nfpHora(imp.em)}, com o cenário fiscal das notas feitas à mão.</p>`;
  } else if (st.ocupado === "conferindo") {
    corpo = `<p class="nfp-nota">Conferindo no Omie…</p>`;
  } else if (pend.some(x => x.tipo !== "marca")) {
    corpo = `<p class="nfp-nota">A simulação do Omie roda quando cada peça tiver o produto escolhido.</p>`;
  } else {
    corpo = `
      ${st.erro ? `<p class="nfp-nota nfp-erro">${_nfpEsc(st.erro)}</p>` : `<p class="nfp-nota">${p.impostos_vencidos ? "Os itens mudaram desde a última simulação." : "Ainda não conferidos."}</p>`}
      ${editavel ? `<button type="button" class="btn btn-sm" data-nfp="impostos">Conferir impostos no Omie</button>` : ""}`;
  }
  return `<section class="card nfp-card"><h3 class="nfp-h">Impostos</h3>${corpo}</section>`;
}

function _nfpCobrancaHtml(editavel, p = _nfpDados) {
  const n = p.nota || {};
  if (!editavel) {
    const bol = (n.boletos || []).map(b => `
      <li><span>${_nfpEsc(b.parcela || "")}${b.vencimento ? " · " + _nfpDataBr(b.vencimento) : ""}</span>
        <b>${b.valor != null ? _nfpMoeda(b.valor) : ""}</b>
        ${b.gerado ? `<button type="button" class="btn btn-sm" data-nfp-boleto="${_nfpEsc(b.omie_titulo)}">Boleto</button>` : `<i class="nfp-erro">${_nfpEsc(b.erro || "sem boleto")}</i>`}</li>`).join("");
    const pedir = n.nota_status === "emitida" && (n.boleto_status === "pendente" || n.boleto_status === "erro");
    return `
      <section class="card nfp-card">
        <h3 class="nfp-h">Cobrança${n.banco ? " · " + _nfpEsc(n.banco) : ""}</h3>
        ${bol ? `<ul class="nfp-parc">${bol}</ul>` : `<p class="nfp-nota">${n.boleto_status === "pendente" ? "O boleto sai quando a nota for autorizada." : "Sem boleto pedido junto com a nota."}</p>`}
        ${n.boleto_erro ? `<p class="nfp-nota nfp-erro">${_nfpEsc(n.boleto_erro)}</p>` : ""}
        ${n.boleto_status === "gerado" && n.remessa ? `<p class="nfp-nota">Falta a remessa: gere no Omie e suba no Net Empresa.</p>` : ""}
        ${pedir ? `<button type="button" class="btn btn-sm" data-nfp="boletos">Gerar boletos</button>` : ""}
      </section>`;
  }
  const pg = p.pagamento;
  if (!pg) return "";
  const opcoes = Array.from({ length: 12 }, (_, k) => k + 1)
    .map(q => `<option value="${q}"${q === pg.parcelas ? " selected" : ""}>${q === 1 ? "À vista" : q + "x no boleto"}</option>`).join("");
  const bancos = (pg.bancos || []).map(b => `<option value="${_nfpEsc(b.id)}"${b.id === pg.banco ? " selected" : ""}>${_nfpEsc(b.nome)}</option>`).join("");
  const nomeBanco = (pg.bancos || []).find(b => b.id === pg.banco)?.nome || "";
  const doOrc = pg.forma_pagamento ? `No orçamento: "${_nfpEsc(pg.forma_pagamento)}"${pg.parcelas !== pg.do_orcamento ? " (alterado aqui)" : ""}` : p.sem_orcamento ? "Escolha a condição de pagamento." : "O orçamento não diz a forma de pagamento.";
  const dica = !pg.boleto ? "Sem boleto: a nota sai com as parcelas, e o boleto fica para gerar depois."
    : pg.remessa ? `No ${_nfpEsc(nomeBanco)} o boleto só vale depois da remessa, tirada no Omie.`
    : `O ${_nfpEsc(nomeBanco)} registra o boleto sozinho.`;
  return `
    <section class="card nfp-card">
      <h3 class="nfp-h">Cobrança</h3>
      <label class="nfp-campo"><span>Condição</span><select class="select" data-nfp-qtd>${opcoes}</select><small>${doOrc}</small></label>
      <label class="nfp-campo"><span>Banco do boleto</span><select class="select" data-nfp-banco>${bancos}</select></label>
      <label class="nfp-chk"><input type="checkbox" data-nfp-boleto-chk${pg.boleto ? " checked" : ""}> gerar o boleto junto com a nota</label>
      <ul class="nfp-parc">
        ${pg.lista.map(x => `
          <li><span>${pg.parcelas === 1 ? "Vencimento" : x.numero + "ª"}</span>
            <input class="input" type="date" data-nfp-venc="${x.numero - 1}" value="${_nfpEsc(x.vencimento || "")}" aria-label="Vencimento${pg.parcelas === 1 ? "" : " da parcela " + x.numero}">
            <b>${_nfpMoeda(x.valor)}</b></li>`).join("")}
      </ul>
      <p class="nfp-nota">${dica}</p>
    </section>`;
}

function _nfpEnvioHtml(editavel, p = _nfpDados) {
  const n = p.nota || {};
  if (!editavel) {
    return `
      <section class="card nfp-card">
        <h3 class="nfp-h">Envio</h3>
        <p class="nfp-nota">${n.nota_emails ? "O Omie mandou para " + _nfpEsc(n.nota_emails) + "." : "Nenhum e-mail na emissão: o Omie não mandou a nota ao cliente."}</p>
      </section>`;
  }
  const em = p.emails || { lista: [] };
  const valor = p.rascunho?.emails ?? (em.lista || []).join(", ");
  const fonte = em.fonte === "os" ? `Os mesmos da O.S.${em.numero ? " " + _nfpEsc(em.numero) : ""}${em.data ? " de " + _nfpDataBr(em.data) : ""} no Omie`
    : em.fonte === "pedido" ? `Os mesmos do pedido${em.numero ? " " + _nfpEsc(em.numero) : ""}${em.data ? " de " + _nfpDataBr(em.data) : ""} no Omie`
    : em.fonte === "cadastro" ? "Do cadastro do cliente no Omie"
    : em.fonte === "predio" ? "Do cadastro do prédio aqui (o cliente ainda não tem nota no Omie)" : "";
  const alterado = p.rascunho?.emails != null && p.rascunho.emails !== (em.lista || []).join(", ");
  return `
    <section class="card nfp-card">
      <h3 class="nfp-h"><label for="nfpEmails">Envio</label></h3>
      <label class="nfp-campo"><span>O Omie manda a nota${p.pagamento?.boleto ? " e o boleto" : ""} para</span>
        <textarea id="nfpEmails" class="input" rows="3" data-nfp-emails placeholder="sindico@exemplo.com, financeiro@exemplo.com">${_nfpEsc(valor)}</textarea>
        <small>${alterado ? "Alterados aqui." : fonte ? fonte + "." : "Nenhum e-mail achado no Omie nem no cadastro."}</small>
        <small class="nfp-erro" data-nfp-sem-email${String(valor).trim() ? " hidden" : ""}>Sem e-mail, o Omie não manda nada ao cliente.</small>
        ${em.erro ? `<small class="nfp-erro">Não consegui ler o Omie agora: ${_nfpEsc(em.erro)}</small>` : ""}
      </label>
    </section>`;
}

// ── Espelho da nota (gerado aqui, sem valor fiscal) ────────────────────────
// `p` = a prévia (a da nota salva ou a da página em branco); `info` = o texto
// das informações adicionais que está na tela.
function _nfpEspelho(p = _nfpDados, info) {
  const nfe = p.tipo === "nfe";
  const d = p.destinatario || {};
  const n = p.nota || {};
  if (info == null) info = document.querySelector("[data-nfp-info]")?.value ?? p.rascunho?.info_adicional ?? p.info_adicional_padrao ?? "";
  const imp = p.impostos?.totais || {};
  const parcelas = (p.pagamento?.lista || []).map(x => `<div class="df-c"><span>${String(x.numero).padStart(3, "0")} · ${_nfpDataBr(x.vencimento)}</span><b>${_nfpMoeda(x.valor)}</b></div>`).join("");
  const itens = (p.itens || []).map(i => `<tr>${nfe ? `<td>${_nfpEsc(i.codigo || "")}</td>` : ""}<td>${_nfpEsc(i.descricao)}${i.ficha_tecnica ? `<div class="nfp-ficha">${_nfpEsc(i.ficha_tecnica)}</div>` : ""}</td>${nfe ? `<td>${_nfpEsc(String(i.ncm || "").replace(/\D/g, ""))}</td><td>${_nfpEsc(String(i.cfop || "").replace(/\D/g, ""))}</td>` : ""}<td>${_nfpEsc(i.quantidade)}</td><td>${_nfpMoeda(i.valor_unitario)}</td><td>${_nfpMoeda(i.total)}</td></tr>`).join("");
  const ov = document.createElement("div");
  ov.className = "modalOverlay nfp-esp-veu";
  ov.style.display = "flex";
  ov.innerHTML = `
    <div class="modalBox nfp-esp-box" role="dialog" aria-modal="true" aria-labelledby="nfpEspT">
      <div class="modalHead">
        <div><div class="modalTitle" id="nfpEspT">Espelho da nota</div><div class="modalSub">Gerado pelo sistema com os dados da tela${p.id ? "" : ", mesmo sem salvar"} · sem valor fiscal${n.nota_url ? " · o documento oficial é o PDF do Omie" : ""}</div></div>
        <button class="btn btn-sm" type="button" data-esp-fechar>Fechar</button>
      </div>
      <div class="modalBody">
        <div class="df">
          <div class="df-l df-cab">
            <div class="df-c df-2"><b class="df-emit">GENERAL BOMBAS</b><span>Emitente</span></div>
            <div class="df-c df-tit"><b>${nfe ? "DANFE" : "NFS-e"}</b><span>${nfe ? "Documento auxiliar da NF-e · 1 - saída" : "Nota fiscal de serviço eletrônica"}</span><span>${n.nota_numero ? "Nº " + _nfpEsc(n.nota_numero) : "Número na emissão"}</span></div>
            <div class="df-c df-2"><span>SITUAÇÃO</span><b>${n.nota_status === "emitida" ? "AUTORIZADA" : "ESPELHO · SEM VALOR FISCAL"}</b></div>
          </div>
          <div class="df-l"><div class="df-c df-2"><span>${nfe ? "NATUREZA DA OPERAÇÃO" : "SERVIÇO"}</span><b>${nfe ? "VENDA DE MERCADORIA" : p.servico ? `${_nfpEsc(p.servico.cCodServLC116)} · ${_nfpEsc(p.servico.rotulo.toUpperCase())}` : "—"}</b></div>${!nfe && p.servico ? `<div class="df-c"><span>CÓD. MUNICIPAL</span><b>${_nfpEsc(p.servico.cCodServMun)}</b></div>` : ""}<div class="df-c"><span>EMISSÃO</span><b>${n.nota_emitida_em ? _nfpDataBr(String(n.nota_emitida_em).slice(0, 10)) : new Date().toLocaleDateString("pt-BR")}</b></div></div>
          <div class="df-tt">${nfe ? "DESTINATÁRIO" : "TOMADOR"}</div>
          <div class="df-l"><div class="df-c df-2"><span>NOME / RAZÃO SOCIAL</span><b>${_nfpEsc((d.nome || "").toUpperCase())}</b></div><div class="df-c"><span>CPF/CNPJ</span><b>${_nfpEsc(d.documento || "")}</b></div></div>
          <div class="df-l"><div class="df-c df-2"><span>ENDEREÇO</span><b>${_nfpEsc([d.endereco, d.bairro].filter(Boolean).join(" · "))}</b></div><div class="df-c"><span>MUNICÍPIO / UF</span><b>${_nfpEsc([d.cidade, d.uf].filter(Boolean).join(" / "))}</b></div></div>
          ${parcelas ? `<div class="df-tt">FATURA</div><div class="df-l">${parcelas}</div>` : ""}
          ${nfe ? `<div class="df-tt">CÁLCULO DO IMPOSTO</div><div class="df-l"><div class="df-c"><span>VALOR ICMS</span><b>${_nfpMoeda(imp.icms || 0)}</b></div><div class="df-c"><span>VALOR IPI</span><b>${_nfpMoeda(imp.ipi || 0)}</b></div><div class="df-c"><span>TOTAL PRODUTOS</span><b>${_nfpMoeda(p.total)}</b></div><div class="df-c"><span>TOTAL DA NOTA</span><b>${_nfpMoeda(p.nota?.nota_valor || p.total)}</b></div></div>`
            : `<div class="df-tt">VALORES</div><div class="df-l"><div class="df-c"><span>VALOR DOS SERVIÇOS</span><b>${_nfpMoeda(p.total)}</b></div><div class="df-c"><span>ISS RETIDO</span><b>${p.iss_retido ? "SIM" : "NÃO"}</b></div><div class="df-c"><span>VALOR LÍQUIDO</span><b>${p.iss_retido ? "MENOS O ISS RETIDO (NA EMISSÃO)" : _nfpMoeda(p.total)}</b></div></div>`}
          <div class="df-tt">${nfe ? "DADOS DOS PRODUTOS" : "DISCRIMINAÇÃO DOS SERVIÇOS"}</div>
          <table class="df-tab"><thead><tr>${nfe ? "<th>CÓDIGO</th>" : ""}<th>DESCRIÇÃO</th>${nfe ? "<th>NCM</th><th>CFOP</th>" : ""}<th>QTD</th><th>V. UNIT</th><th>V. TOTAL</th></tr></thead><tbody>${itens}</tbody></table>
          <div class="df-tt">DADOS ADICIONAIS</div>
          <div class="df-l"><div class="df-c df-adic"><span>INFORMAÇÕES COMPLEMENTARES</span><b>${_nfpEsc(info)}</b></div></div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const fechar = () => { document.removeEventListener("keydown", onKey, true); ov.remove(); };
  const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); fechar(); } };
  document.addEventListener("keydown", onKey, true);
  ov.addEventListener("click", e => { if (e.target === ov || e.target.closest("[data-esp-fechar]")) fechar(); });
}

// ── Itens editados só na nota (30/11/2026) ─────────────────────────────────
// Descrição, serviços, quantidade e unitário mudam AQUI, sem tocar o
// orçamento. O servidor guarda no rascunho e a nota (prévia, impostos,
// cobrança, emissão) passa a usar estes itens; se o orçamento mudar depois, a
// edição deixa de valer e a página avisa.
function _nfpEditando() {
  return Boolean(_nfpEdit && _nfpEdit.id === _nfpId && _nfpEstado().editavel && (_nfpDados?.itens || []).length === _nfpEdit.lista.length);
}
const _nfpEdQtd = (s) => { const n = Number(String(s ?? "").trim().replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const _nfpEdUnit = (s) => { const n = _avParseMoeda(s); return n == null ? NaN : n; };
function _nfpEdTotalNum(e) {
  const q = _nfpEdQtd(e.quantidade), u = _nfpEdUnit(e.valor_unitario);
  return q > 0 && u > 0 ? Math.round(q * Math.round(u * 100)) / 100 : NaN;
}
const _nfpEdTotal = (e) => { const t = _nfpEdTotalNum(e); return Number.isFinite(t) ? _nfpMoeda(t) : "—"; };
const _nfpEdSoma = () => (_nfpEdit?.lista || []).reduce((a, e) => a + (_nfpEdTotalNum(e) || 0), 0);

function _nfpItensEditar() {
  const itens = _nfpDados?.itens || [];
  if (!itens.length) return;
  _nfpEdit = {
    id: _nfpId,
    lista: itens.map(i => ({
      descricao: i.descricao || "", ficha_tecnica: i.ficha_tecnica || "",
      quantidade: String(i.quantidade).replace(".", ","), valor_unitario: _avFmtMoedaInput(i.valor_unitario),
    })),
  };
  _nfpRender();
  document.querySelector("[data-nfp-ed]")?.focus();
}

async function _nfpItensGravar(itens) {
  const id = _nfpId;
  _nfpOcupado = "gravando"; _nfpAviso = null; _nfpRender();
  try {
    const r = await fetch(`/admin/notas/${id}/rascunho`, {
      method: "PUT", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ itens }),
    });
    const j = await lerRespostaJson(r, "Itens da nota");
    if (!r.ok) throw new Error(j.error || "Não consegui salvar os itens");
    _nfpEdit = null;
    _nfpAviso = { txt: itens ? "Itens salvos na nota." : "A nota voltou a seguir o orçamento." };
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; }
  _nfpOcupado = false;
  if (id !== _nfpId) return;
  await _nfpCarregar();
}

function _nfpItensSalvar() {
  const nfe = _nfpDados?.tipo === "nfe";
  const lista = _nfpEdit.lista;
  for (let k = 0; k < lista.length; k++) {
    const e = lista[k];
    if (!nfe && !String(e.descricao).trim()) { _nfpAviso = { txt: `Item ${k + 1}: a descrição não pode ficar vazia.`, erro: true }; _nfpRender(); return; }
    if (!(_nfpEdQtd(e.quantidade) > 0)) { _nfpAviso = { txt: `Item ${k + 1}: quantidade inválida.`, erro: true }; _nfpRender(); return; }
    if (!(_nfpEdUnit(e.valor_unitario) > 0)) { _nfpAviso = { txt: `Item ${k + 1}: unitário inválido.`, erro: true }; _nfpRender(); return; }
  }
  _nfpItensGravar(lista.map(e => ({
    descricao: String(e.descricao).trim(), ficha_tecnica: String(e.ficha_tecnica).trim(),
    quantidade: _nfpEdQtd(e.quantidade), valor_unitario: _nfpEdUnit(e.valor_unitario),
  })));
}

// ── Ações ──────────────────────────────────────────────────────────────────
// O rascunho salva sozinho, um instante depois da última mudança.
function _nfpSalvarDepois(campos, { recarregar = false } = {}) {
  _nfpSalvarDepois._pend = { ...(_nfpSalvarDepois._pend || {}), ...campos };
  _nfpSalvarDepois._recarregar = _nfpSalvarDepois._recarregar || recarregar;
  clearTimeout(_nfpSalvando);
  _nfpSalvando = setTimeout(_nfpSalvarAgora, recarregar ? 150 : 700);
}

async function _nfpSalvarAgora() {
  const campos = _nfpSalvarDepois._pend;
  const recarregar = _nfpSalvarDepois._recarregar;
  _nfpSalvarDepois._pend = null; _nfpSalvarDepois._recarregar = false;
  if (!campos) return;
  const id = _nfpId;
  try {
    const r = await fetch(`/admin/notas/${id}/rascunho`, {
      method: "PUT", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify(campos),
    });
    const j = await lerRespostaJson(r, "Salvar rascunho");
    if (!r.ok) throw new Error(j.error || "Não consegui salvar o rascunho");
    if (id !== _nfpId) return;
    _nfpSalvoEm = j.salvo_em;
    if (_nfpDados) {
      _nfpDados.rascunho = { ...(_nfpDados.rascunho || {}), ...("emails" in campos ? { emails: campos.emails } : {}),
        ...("info_adicional" in campos ? { info_adicional: campos.info_adicional } : {}), salvo_em: j.salvo_em, salvo_por_nome: j.salvo_por_nome };
    }
    if (recarregar) await _nfpCarregar();
    else {
      const sub = document.querySelector(".nfp-sub");
      if (sub && _nfpDados && _nfpEstado().editavel) {
        sub.textContent = `${_nfpDados.orcamento ? "Do " + (_nfpDados.orcamento.numero || "") : "Sem orçamento · " + (_nfpDados.numero || "")} · ${_nfpDados.cliente?.nome || "—"} · rascunho salvo ${_nfpHora(j.salvo_em)}${j.salvo_por_nome ? " por " + j.salvo_por_nome : ""}`;
      }
    }
  } catch (e) {
    _nfpAviso = { txt: e.message, erro: true };
    _nfpRender();
  }
}

// DANFE sem impostos para a versão atual: confere sozinho ao abrir (uma
// consulta; o servidor guarda e não repete para os mesmos itens).
function _nfpConferirSozinho() {
  const p = _nfpDados;
  if (!p || p.tipo !== "nfe" || p.impostos || _nfpImpErro || _nfpOcupado) return;
  if (!_nfpEstado().editavel) return;
  if (_nfpPendencias().some(x => x.tipo !== "marca")) return;
  if (!(p.itens || []).length || (p.itens || []).some(i => !i.codigo_produto)) return;
  _nfpConferir();
}

async function _nfpConferir() {
  const id = _nfpId;
  _nfpOcupado = "conferindo"; _nfpImpErro = null; _nfpRender();
  try {
    const r = await fetch(`/admin/notas/${id}/impostos`, { method: "POST", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Impostos");
    if (!r.ok) throw new Error(j.error || "Não consegui conferir os impostos");
    if (id !== _nfpId) return;
    _nfpDados.impostos = j; _nfpDados.impostos_vencidos = false;
  } catch (e) { _nfpImpErro = e.message; }
  finally { _nfpOcupado = false; _nfpRender(); }
}

// As linhas são as do orçamento ou, na nota sem orçamento, as da nota.
async function _nfpGravarLinhas(mudancas) {
  const direta = _nfpDireta();
  _nfpOcupado = "gravando"; _nfpAviso = { txt: direta ? "Gravando nos itens…" : "Gravando no orçamento…" }; _nfpRender();
  try {
    for (const [id, corpo] of mudancas) {
      const r = await fetch(direta ? `/admin/notas/linhas/${id}` : `/admin/orcamentos/avulsos/linhas/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify(corpo),
      });
      const j = await lerRespostaJson(r, "Atualizar item");
      if (!r.ok) throw new Error(j.error || "Não foi possível atualizar o item.");
    }
    _nfpAviso = null;
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; }
  _nfpOcupado = false;
  await _nfpCarregar();
}

// Vai ao orçamento, destaca a linha e (buscar) abre a busca do Omie dela.
function _nfpIrParaLinha(linhaId, buscar) {
  const orcId = _nfpOrcId;
  if (_nfpDireta() && document.querySelector(`#nfPagina [data-nfi-k="${linhaId}"]`)) {
    const tr = document.querySelector(`#nfPagina [data-nfi-k="${linhaId}"]`);
    tr.scrollIntoView({ block: "center", behavior: "smooth" });
    tr.classList.add("nf-alvo");
    setTimeout(() => tr.classList.remove("nf-alvo"), 2600);
    const bt = buscar ? tr.querySelector("[data-nfi-prod]") : null;
    if (bt) bt.click(); else tr.querySelector('[data-nfi-campo="descricao"]')?.focus({ preventScroll: true });
    return;
  }
  if (!orcId) return;
  location.hash = `#/orcamentos/${orcId}`;
  let tentativas = 0;
  const achar = () => {
    const tr = document.querySelector(`#avItensWrap tr[data-av-linha-id="${linhaId}"]`);
    if (!tr) { if (++tentativas < 40) setTimeout(achar, 100); return; }
    tr.scrollIntoView({ block: "center", behavior: "smooth" });
    tr.classList.add("nf-alvo");
    setTimeout(() => tr.classList.remove("nf-alvo"), 2600);
    const bt = buscar ? tr.querySelector("[data-pc-trocar]") : null;
    if (bt) bt.click();
    else tr.querySelector('input[data-av-linha-field="descricao"]')?.focus({ preventScroll: true });
  };
  setTimeout(achar, 150);
}

async function _nfpEmitir() {
  const p = _nfpDados;
  const nfe = p.tipo === "nfe";
  const emails = document.querySelector("[data-nfp-emails]")?.value ?? p.rascunho?.emails ?? (p.emails?.lista || []).join(", ");
  const info = document.querySelector("[data-nfp-info]")?.value ?? null;
  const quem = p.cliente?.nome || "o cliente";
  let msg = `Emitir ${nfe ? "a DANFE" : "a NFS-e"} de ${_nfpMoeda(p.total)} para ${quem}?\n\nGera uma nota real ${nfe ? "na SEFAZ" : "na prefeitura"}. Depois de emitida, cancelar é no Omie.`;
  if (!String(emails).trim()) msg += "\n\nSem e-mail: o Omie não vai mandar a nota ao cliente.";
  if (!confirm(msg)) return;
  clearTimeout(_nfpSalvando);
  _nfpOcupado = "emitindo"; _nfpAviso = { txt: "Emitindo no Omie… pode levar alguns segundos." }; _nfpRender();
  try {
    const r = await fetch(`/admin/notas/${_nfpId}/emitir`, {
      method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ pagamento: _nfpPag, emails, info_adicional: info }),
    });
    const j = await lerRespostaJson(r, "Emitir nota");
    if (!r.ok) {
      console.error(`[nota] FALHA nota=${_nfpId} call=${j.call || "-"}\n${j.error || "sem detalhe"}`);
      _nfpAviso = { txt: j.error || "Erro ao emitir", erro: true };
    } else {
      _nfpAviso = { txt: j.nota_status === "emitida" ? `${nfe ? "DANFE" : "NFS-e"} nº ${j.nota_numero} autorizada.` : `Enviada ao Omie. ${nfe ? "A SEFAZ" : "A prefeitura"} está processando: use Atualizar em instantes.` };
    }
  } catch (e) { _nfpAviso = { txt: "Erro: " + e.message, erro: true }; }
  _nfpOcupado = false;
  await _nfpCarregar();
  _nfpSincronizarOrcamento();
}

// A lista de orçamentos (e o trilho dele) leem nota_* de _avData.
function _nfpSincronizarOrcamento() {
  _nfpSincronizarLista();
}

// As listas leem a nota de _nfData (Financeiro, ficha, busca) e, quando ela
// é de um orçamento, os nota_* de _avData (lista e trilho do orçamento).
function _nfpSincronizarLista() {
  const p = _nfpDados;
  if (!p || Number(p.id) !== Number(_nfpId)) return;
  const n = p.nota || {};
  if (typeof _nfData !== "undefined" && Array.isArray(_nfData)) {
    let e = _nfData.find(x => Number(x.id) === Number(p.id));
    if (!e && (n.nota_status || p.sem_orcamento)) {
      e = { id: p.id, numero: p.numero, orcamento_id: p.orcamento?.id || null, orcamento_numero: p.orcamento?.numero || null,
        condominio_id: p.condominio_id, condominio_nome: p.cliente?.nome || null, cliente_nome: p.cliente?.nome || null, criado_em: p.criado_em };
      _nfData.unshift(e);
    }
    if (e) Object.assign(e, n, { valor_total: p.total });
  }
  if (p.orcamento?.id && typeof _avData !== "undefined" && Array.isArray(_avData)) {
    const o = _avData.find(x => x.id === p.orcamento.id);
    if (o) Object.assign(o, n, { nota_id: p.id });
  }
}

async function _nfpAtualizar() {
  _nfpOcupado = "atualizando"; _nfpAviso = { txt: "Consultando o Omie…" }; _nfpRender();
  try {
    const r = await fetch(`/admin/notas/${_nfpId}/atualizar`, { method: "POST", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Atualizar nota");
    if (!r.ok) throw new Error(j.error || "Erro ao consultar o Omie");
    _nfpAviso = null;
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; }
  _nfpOcupado = false;
  await _nfpCarregar();
  _nfpSincronizarOrcamento();
}

async function _nfpGerarBoletos() {
  _nfpOcupado = "boletos"; _nfpAviso = { txt: "Pedindo o boleto ao Omie…" }; _nfpRender();
  try {
    const r = await fetch(`/admin/notas/${_nfpId}/boletos`, { method: "POST", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Gerar boletos");
    if (!r.ok) throw new Error(j.error || "Erro ao gerar o boleto");
    _nfpAviso = null;
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; }
  _nfpOcupado = false;
  await _nfpCarregar();
}

// O PDF da nota (pelo id da nota). O link do Omie vence em 24 h (ver linkPdf em
// nota-fiscal.service.js), então o servidor o pede ao Omie a cada clique. A
// janela abre já no clique (senão o bloqueador de pop-up segura) e recebe o
// endereço quando o servidor responde. Usado também pelo Financeiro e pelo
// trilho do orçamento (admin.js).
async function _nfpAbrirPdf(notaId, el) {
  const w = window.open("", "_blank");
  if (el) el.disabled = true;
  try {
    const r = await fetch(`/admin/notas/${notaId}/link`, { headers: authHeaders() });
    const j = await lerRespostaJson(r, "PDF da nota");
    if (!r.ok) throw new Error(j.error || "Não consegui o PDF da nota");
    if (w) w.location.href = j.link; else window.open(j.link, "_blank", "noopener");
  } catch (e) { if (w) w.close(); alert(e.message); }
  finally { if (el) el.disabled = false; }
}

async function _nfpAbrirBoleto(titulo, el) {
  const w = window.open("", "_blank");
  if (el) el.disabled = true;
  try {
    const r = await fetch(`/admin/notas/${_nfpId}/boletos/${encodeURIComponent(titulo)}/link`, { headers: authHeaders() });
    const j = await lerRespostaJson(r, "Boleto");
    if (!r.ok) throw new Error(j.error || "Não consegui o link do boleto");
    if (w) w.location.href = j.link; else window.open(j.link, "_blank", "noopener");
  } catch (e) { if (w) w.close(); alert(e.message); }
  finally { if (el) el.disabled = false; }
}

async function _nfpDescartar() {
  if (!confirm("Descartar o rascunho desta nota? Cobrança, e-mails, informações adicionais e itens editados voltam ao padrão do orçamento.")) return;
  try {
    const r = await fetch(`/admin/notas/${_nfpId}/rascunho`, { method: "DELETE", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Descartar rascunho");
    if (!r.ok) throw new Error(j.error || "Não consegui descartar");
    _nfpDados = j; _nfpSincPag(); _nfpSalvoEm = null; _nfpImpErro = null; _nfpAviso = { txt: "Rascunho descartado." };
    _nfpRender();
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; _nfpRender(); }
}

async function _nfpCatalogo(bt) {
  bt.disabled = true; bt.textContent = "Atualizando… (cerca de 1 min)";
  try {
    const r = await fetch(`/admin/omie/produtos/sincronizar`, { method: "POST", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Atualizar catálogo");
    if (!r.ok) throw new Error(j.error || "Erro ao atualizar o catálogo");
    await _nfpCarregar();
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; _nfpRender(); }
}

// ── Itens da nota sem orçamento (02/12/2026) ───────────────────────────────
// A tabela é a da página em branco (GBNotaItens, admin-nota-nova.js); cada
// mudança grava na linha (as rotas de linha de sempre) e a nota recarrega.
function _nfpLinhasDireta() {
  return (_nfpDados?.linhas || []).map(l => ({
    k: String(l.id), natureza: l.natureza || l.natureza_sugerida || "servico",
    descricao: l.descricao || "", quantidade: String(l.quantidade ?? 1), valor_unitario: l.valor_unitario == null ? "" : Number(l.valor_unitario),
    produto: l.omie_produto_codigo ? { codigo_produto: l.omie_produto_codigo, codigo: l.produto?.codigo, ncm: l.produto?.ncm, inativo: l.produto?.inativo } : null,
  }));
}

// Grava e recarrega sem tirar o foco de quem já foi para o próximo campo.
async function _nfpLinhaGravar(url, metodo, corpo) {
  const id = _nfpId;
  try {
    const r = await fetch(url, { method: metodo, headers: { "Content-Type": "application/json", ...authHeaders() }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
    const j = await lerRespostaJson(r, "Item da nota");
    if (!r.ok) throw new Error(j.error || "Não consegui gravar o item.");
    _nfpAviso = null;
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; }
  if (id !== _nfpId) return;
  const a = document.activeElement;
  const k = a?.closest?.("[data-nfi-k]")?.dataset.nfiK, campo = a?.dataset?.nfiCampo;
  const ini = a?.selectionStart, fim = a?.selectionEnd;
  await _nfpCarregar();
  const alvo = k && campo ? document.querySelector(`#nfPagina [data-nfi-k="${k}"] [data-nfi-campo="${campo}"]`) : null;
  if (alvo) { alvo.focus({ preventScroll: true }); try { if (ini != null) alvo.setSelectionRange(ini, fim); } catch (_) { /* */ } }
}

function _nfpNovoGravarSeCompleto() {
  const l = _nfpNovo;
  if (!l || !GBNotaItens.completa(l)) return;
  _nfpNovo = null;
  _nfpLinhaGravar(`/admin/notas/${_nfpId}/linhas`, "POST", {
    descricao: String(l.descricao).trim(), quantidade: GBNotaItens.qtdNum(l.quantidade), valor_unitario: GBNotaItens.valNum(l.valor_unitario),
    natureza: l.natureza, ...(l.natureza === "peca" && l.produto ? { omie_produto_codigo: l.produto.codigo_produto } : {}),
  });
}

const _nfpDonoItens = {
  digitou(k, campo, valor) { if (k === "novo" && _nfpNovo) _nfpNovo[campo] = valor; },
  mudou(k, campo, valor) {
    if (k === "novo") { if (_nfpNovo) { _nfpNovo[campo] = valor; _nfpNovoGravarSeCompleto(); } return; }
    let v;
    if (campo === "descricao") { v = String(valor).trim(); if (!v) { _nfpAviso = { txt: "A descrição não pode ficar vazia.", erro: true }; _nfpRender(); return; } }
    else if (campo === "quantidade") { v = GBNotaItens.qtdNum(valor); if (!(v > 0)) { _nfpAviso = { txt: "A quantidade é um número inteiro maior que zero.", erro: true }; _nfpRender(); return; } }
    else { v = GBNotaItens.valNum(valor); if (!(v > 0)) { _nfpAviso = { txt: "Valor inválido.", erro: true }; _nfpRender(); return; } }
    _nfpLinhaGravar(`/admin/notas/linhas/${k}`, "PATCH", { [campo]: v });
  },
  natureza(k, nat) {
    if (k === "novo") { if (_nfpNovo) { _nfpNovo.natureza = nat; if (nat === "servico") _nfpNovo.produto = null; _nfpRender(); } return; }
    _nfpLinhaGravar(`/admin/notas/linhas/${k}`, "PATCH", nat === "servico" ? { natureza: "servico", omie_produto_codigo: null } : { natureza: "peca" });
  },
  tirar(k) {
    if ((_nfpDados?.linhas || []).length <= 1) { _nfpAviso = { txt: "A nota precisa de pelo menos um item. Para desistir dela, use Descartar.", erro: true }; _nfpRender(); return; }
    _nfpLinhaGravar(`/admin/notas/linhas/${k}`, "DELETE");
  },
  adicionar() {
    const ult = (_nfpDados?.linhas || []).slice(-1)[0];
    _nfpNovo = { k: "novo", natureza: ult?.natureza || "servico", descricao: "", quantidade: "1", valor_unitario: "", produto: null };
    _nfpRender();
    document.querySelector('#nfPagina [data-nfi-k="novo"] [data-nfi-campo="descricao"]')?.focus();
  },
  produto(k, p) {
    if (k === "novo") {
      if (!_nfpNovo) return;
      Object.assign(_nfpNovo, { natureza: "peca", produto: { codigo_produto: p.codigo_produto, codigo: p.codigo, ncm: p.ncm }, descricao: p.descricao || _nfpNovo.descricao });
      if (!(GBNotaItens.valNum(_nfpNovo.valor_unitario) > 0) && p.preco > 0) _nfpNovo.valor_unitario = p.preco;
      _nfpRender();
      _nfpNovoGravarSeCompleto();
      return;
    }
    _nfpLinhaGravar(`/admin/notas/linhas/${k}`, "PATCH", { natureza: "peca", omie_produto_codigo: p.codigo_produto, ...(p.descricao ? { descricao: p.descricao } : {}) });
  },
};

// Descartar a nota sem orçamento ainda não emitida: o registro sai.
async function _nfpExcluirDireta() {
  const p = _nfpDados;
  if (!confirm(`Descartar a nota ${p?.numero || ""} para ${p?.cliente?.nome || "este prédio"}?\n\nO rascunho e os itens são apagados. Nada foi emitido.`)) return;
  const id = _nfpId;
  try {
    const r = await fetch(`/admin/notas/${id}`, { method: "DELETE", headers: authHeaders() });
    const j = await lerRespostaJson(r, "Descartar nota");
    if (!r.ok) throw new Error(j.error || "Não consegui descartar a nota.");
    if (typeof _nfData !== "undefined" && Array.isArray(_nfData)) { const i = _nfData.findIndex(n => Number(n.id) === Number(id)); if (i >= 0) _nfData.splice(i, 1); }
    _nfpId = null; _nfpOrcId = null; _nfpDados = null; _nfpNovo = null;
    window.dispatchEvent(new CustomEvent("gb:orcamentos-mudou"));
    history.replaceState(null, "", "#/financeiro/notas");
    if (window.GBFinanceiro) window.GBFinanceiro.ir("notas", { visao: "rascunhos" });
    else location.hash = "#/financeiro/notas";
  } catch (e) { _nfpAviso = { txt: e.message, erro: true }; _nfpRender(); }
}

// ── Eventos (um ouvinte na raiz, que nunca é recriada) ─────────────────────
document.addEventListener("DOMContentLoaded", () => {
  const raiz = document.getElementById("nfPagina");
  if (!raiz) return;

  // A tabela de itens (GBNotaItens) pergunta ao dono: aqui, a nota salva.
  for (const tipo of ["input", "change", "click", "keydown"]) {
    raiz.addEventListener(tipo, () => {
      if (window.GBNotaItens && _nfpId && !(typeof _nfnAtiva === "function" && _nfnAtiva())) GBNotaItens.dono = _nfpDonoItens;
    }, true);
  }

  // A página em branco (admin-nota-nova.js) divide a raiz e os data-nfp-* com
  // esta: enquanto ela está aberta, quem responde é ela.
  const daNova = () => typeof _nfnAtiva === "function" && _nfnAtiva();

  raiz.addEventListener("click", e => {
    if (_nfpOcupado || daNova()) return;
    let el;
    if ((el = e.target.closest("[data-nfp]"))) {
      const a = el.dataset.nfp;
      if (a === "emitir") _nfpEmitir();
      else if (a === "espelho") _nfpEspelho();
      else if (a === "ir-pendencias") {
        const alvo = document.getElementById("nfpParaEmitir");
        alvo?.scrollIntoView({ behavior: "smooth", block: "start" });
        alvo?.focus({ preventScroll: true });
      }
      else if (a === "descartar") _nfpDescartar();
      else if (a === "excluir") _nfpExcluirDireta();
      else if (a === "novo-cancelar") { _nfpNovo = null; _nfpRender(); }
      else if (a === "atualizar") _nfpAtualizar();
      else if (a === "pdf") _nfpAbrirPdf(_nfpId, el);
      else if (a === "boletos") _nfpGerarBoletos();
      else if (a === "impostos") _nfpConferir();
      else if (a === "catalogo") _nfpCatalogo(el);
      else if (a === "itens-editar") _nfpItensEditar();
      else if (a === "itens-cancelar") { _nfpEdit = null; _nfpAviso = null; _nfpRender(); }
      else if (a === "itens-salvar") _nfpItensSalvar();
      else if (a === "itens-voltar") {
        if (confirm(`Desfazer a edição dos itens? A nota volta a ter os itens e o total do ${_nfpDados?.orcamento?.numero || "orçamento"}.`)) _nfpItensGravar(null);
      }
      else if (a === "confirmar") {
        const sem = _nfpDados.linhas.filter(l => l.cobravel && !l.natureza && l.natureza_sugerida);
        _nfpGravarLinhas(sem.map(l => [l.id, { natureza: l.natureza_sugerida }]));
      }
      return;
    }
    if ((el = e.target.closest("[data-nfp-usar]"))) {
      _nfpGravarLinhas([[el.dataset.nfpUsar, { natureza: "peca", omie_produto_codigo: Number(el.dataset.cod) }]]);
      return;
    }
    if ((el = e.target.closest("[data-nfp-linha]"))) { _nfpIrParaLinha(el.dataset.nfpLinha, el.hasAttribute("data-buscar")); return; }
    if ((el = e.target.closest("[data-nfp-boleto]"))) { _nfpAbrirBoleto(el.dataset.nfpBoleto, el); return; }
  });

  raiz.addEventListener("change", e => {
    if (daNova()) return;
    let el;
    // Serviço da NFS-e e ISS retido: gravam no rascunho e a página recarrega.
    if ((el = e.target.closest("[data-nfp-servico]"))) { _nfpSalvarDepois({ servico: el.value }, { recarregar: true }); return; }
    if ((el = e.target.closest("[data-nfp-iss]"))) { _nfpSalvarDepois({ iss_retido: el.checked }, { recarregar: true }); return; }
    if (!_nfpPag) return;
    if ((el = e.target.closest("[data-nfp-qtd]"))) {
      // Outra quantidade: o servidor refaz o calendário padrão.
      _nfpPag = { ..._nfpPag, parcelas: Number(el.value), vencimentos: null };
    } else if ((el = e.target.closest("[data-nfp-banco]"))) {
      _nfpPag = { ..._nfpPag, banco: el.value };
    } else if ((el = e.target.closest("[data-nfp-boleto-chk]"))) {
      _nfpPag = { ..._nfpPag, boleto: el.checked };
    } else if ((el = e.target.closest("[data-nfp-venc]"))) {
      const v = [...(_nfpPag.vencimentos || [])];
      v[Number(el.dataset.nfpVenc)] = el.value;
      _nfpPag = { ..._nfpPag, vencimentos: v };
    } else return;
    _nfpSalvarDepois({ pagamento: _nfpPag }, { recarregar: true });
  });

  raiz.addEventListener("input", e => {
    if (daNova()) return;
    let el;
    if ((el = e.target.closest("[data-nfp-ed]"))) {
      if (!_nfpEditando()) return;
      const k = Number(el.dataset.k);
      const item = _nfpEdit.lista[k];
      if (!item) return;
      item[el.dataset.nfpEd] = el.value;
      const tot = raiz.querySelector(`[data-nfp-ed-tot="${k}"]`);
      if (tot) tot.textContent = _nfpEdTotal(item);
      const soma = raiz.querySelector("[data-nfp-ed-soma]");
      if (soma) soma.textContent = _nfpMoeda(_nfpEdSoma());
      return;
    }
    if ((el = e.target.closest("[data-nfp-emails]"))) {
      const av = raiz.querySelector("[data-nfp-sem-email]");
      if (av) av.hidden = Boolean(el.value.trim());
      _nfpSalvarDepois({ emails: el.value });
    } else if ((el = e.target.closest("[data-nfp-info]"))) {
      _nfpSalvarDepois({ info_adicional: el.value });
    }
  });
});
