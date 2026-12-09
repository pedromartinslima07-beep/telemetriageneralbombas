// ============================================================
// ORÇAMENTOS no molde de lista (redesenho estrutural, 20/11/2026)
// ============================================================
//
// A tela #/orcamentos como a maquete desenhou (Jobber Quotes): UMA lista, do
// pedido do técnico até o aprovado. As duas abas antigas ("Orçamentos" e
// "Solicitados pelos técnicos") viraram uma: o pedido que ninguém começou é
// um ESTADO da lista ("Pedido do técnico", com "Fazer orçamento" na linha),
// e o orçamento que nasceu de um pedido aparece uma vez só, como documento,
// com o que o técnico escreveu no painel.
//
// De onde vem cada linha:
//   - documento: _avData (GET /admin/orcamentos/avulsos, que lista TODOS os
//     orçamentos, de qualquer origem);
//   - pedido sem documento: _orcData (GET /admin/orcamentos) com
//     orcamento_id nulo. O pedido que já tem documento NÃO entra de novo.
//
// ⚠️ AS AÇÕES SÃO AS DE SEMPRE, do admin.js: _avAcao("novo"),
// _orcMaterializarEAbrir (Fazer orçamento), _cfAbrirOrcamento (página),
// _avAbrirEnvioEmail, _avAbrirNota, _avDarBaixa, _orcExcluirPedido,
// _avMarcarRespostaVista. Os dois cartões antigos saíram do HTML em
// 20/11/2026: _avRenderTudo e _orcRenderTudo no admin.js são vazios, e os
// embrulhos no fim são quem desenha esta tela; quem grava continua chamando
// eles.

(function () {
  if (!window.GBLista) return;
  const { esc, ico } = window.GBLista;

  const st = {
    avCarregando: false, orcCarregando: false, avOk: false, orcOk: false, avDesenhou: false, orcDesenhou: false,
    itens: new Map(), buscando: new Set(),
    // O.S. do pedido com o formulário "mandar ao operador" aberto (116).
    aprofundando: null,
    // Pedido do operador com o formulário "devolver ao operador" aberto (122).
    devolvendo: null,
  };
  // A nota sem orçamento tem tabela própria (migration 120) e mora no
  // Financeiro: não chega a _avData.
  const docs = () => (typeof _avData !== "undefined" && Array.isArray(_avData) ? _avData : []);
  const pedidosOs = () => (typeof _orcData !== "undefined" && Array.isArray(_orcData) ? _orcData : []);
  const podeGravar = () => typeof _myRole === "undefined" || _myRole === "admin";

  // ===== a linha unificada =====
  // k: "d<id>" (documento) ou "p<osId>" (pedido sem documento).
  let cache = null, cacheDe = null;
  function dados() {
    const a = docs(), b = pedidosOs();
    if (cache && cacheDe && cacheDe[0] === a && cacheDe[1] === b && cacheDe[2] === a.length && cacheDe[3] === b.length) return cache;
    const linhas = [
      ...b.filter(o => !o.orcamento_id && o.id != null).map(o => ({ k: "p" + o.id, pedido: true, r: o })),
      ...a.map(o => ({ k: "d" + o.id, pedido: false, r: o })),
    ];
    cache = linhas; cacheDe = [a, b, a.length, b.length];
    return linhas;
  }
  const invalidar = () => { cache = null; };

  // ===== estado de cada linha =====
  const hojeIso = () => new Date().toISOString().slice(0, 10);
  // ARQUIVADO (migration 103): o enviado que venceu sem resposta. O job
  // orcamento-vencimento arquiva; mudar a validade para o futuro ou reenviar
  // traz de volta. O status continua enviado, por isso o teste é a coluna.
  const arquivado = r => r.status === "enviado" && !!r.arquivado_em && !r.respondido_em;
  const venceu = r => r.status === "enviado" && !arquivado(r) && r.valido_ate && String(r.valido_ate).slice(0, 10) < hojeIso();
  const pendente = r => !!(r.respondido_em && !r.resposta_tratada_em);
  function sit(x) {
    if (x.pedido) return "pedido";
    const r = x.r;
    if (pendente(r)) return "resposta";
    if (arquivado(r)) return "arquivado";
    // O pedido do operador (116) nasce rascunho no banco, mas não é rascunho
    // do escritório: ninguém montou nada ainda. Estado próprio, fora de
    // "Rascunhos" (pedido do Pedro, 09/12/2026). Enviado, segue o fluxo comum.
    if (r.status === "rascunho" && r.origem === "operador") return "operador";
    if (r.status === "rascunho") return "rascunho";
    if (r.status === "enviado") return "enviado";
    if (r.status === "aprovado") return "aprovado";
    if (r.status === "rejeitado") return "recusado";
    return "outro";
  }
  const SIT = {
    pedido: ["at", "Pedido do técnico"],
    operador: ["at", "Pedido do operador"],
    rascunho: ["cz", "Rascunho"],
    enviado: ["info", "Esperando o cliente"],
    resposta: ["at", "Cliente respondeu"],
    aprovado: ["ok", "Aprovado"],
    recusado: ["cz", "Recusado"],
    arquivado: ["cz", "Arquivado"],
    outro: ["cz", "—"],
  };
  const ORDEM_SIT = ["pedido", "operador", "resposta", "rascunho", "enviado", "aprovado", "recusado", "arquivado", "outro"];
  const rotulo = x => (sit(x) === "outro" ? (x.r.status ? x.r.status[0].toUpperCase() + x.r.status.slice(1) : "—") : SIT[sit(x)][1]);
  const pedeAcao = x => ["pedido", "operador", "rascunho", "resposta"].includes(sit(x)) || venceu(x.r) || (sit(x) === "aprovado" && x.r.nota_status === "erro");

  // ===== textos =====
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const dt = (iso, hora) => {
    if (!iso) return "";
    const d = new Date(iso);
    const dia = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: d.getFullYear() === new Date().getFullYear() ? undefined : "2-digit" });
    return hora ? `${dia} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : dia;
  };
  const dtSemFuso = iso => { if (!iso) return ""; const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}/${m}${Number(y) === new Date().getFullYear() ? "" : "/" + y.slice(2)}`; };
  const moeda = v => v == null || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const rel = iso => (typeof _tempoRelativo === "function" ? _tempoRelativo(iso) : dt(iso));
  const TIPOS = () => (typeof _avTipoLabels !== "undefined" ? _avTipoLabels : {});

  function origem(x) {
    if (x.pedido) return x.r.fonte === "bancada" ? "oficina" : "técnico";
    const o = x.r.origem;
    if (o === "ia") return "via IA";
    if (o === "os") return "técnico";
    if (o === "bancada") return "oficina";
    // Pedido feito pelo operador na tela de Orçamentos dele (116).
    if (o === "operador") return "via operador";
    return "escritório";
  }
  function descricao(x) {
    const r = x.r;
    const linha1 = s => String(s || "").split(/\r?\n/).map(t => t.trim()).find(Boolean) || "";
    if (x.pedido) return linha1(r.orcamento_observacoes) || "Sem observação do técnico";
    return linha1(r.constatacao) || TIPOS()[r.tipo] || (r.os_numero ? `Orçamento da ${r.os_numero}` : "Peças e serviços");
  }
  const numero = x => (x.pedido ? (x.r.numero || `OS ${x.r.id}`) : (x.r.numero || "Sem número"));
  const quando = x => (x.pedido ? (x.r.finalizada_em || x.r.criado_em) : x.r.criado_em);
  const valor = x => (x.pedido ? null : Number(x.r.valor_total ?? 0));

  function apoio(x) {
    const r = x.r, s = sit(x);
    if (s === "pedido") {
      // Mandado ao operador para aprofundar (116).
      if (r.orcamento_revisao_pedida_em) return "com o operador para aprofundar";
      if (r.orcamento_revisao_feita_em) return "o operador aprofundou · ninguém começou";
      return "ninguém começou ainda";
    }
    if (s === "operador") {
      const quem = r.criado_por_nome ? ` · ${esc(r.criado_por_nome)}` : "";
      // Devolvido pedindo mais informação (122).
      if (r.revisao_pedida_em) return `devolvido ao operador · esperando resposta${quem}`;
      if (r.revisao_feita_em && !(Number(r.valor_total || 0) > 0)) return `o operador ${r.revisao_motivo ? "respondeu" : "acrescentou informação"} · ninguém montou ainda${quem}`;
      return Number(r.valor_total || 0) > 0 ? `em montagem · falta enviar ao cliente${quem}` : `ninguém montou ainda${quem}`;
    }
    if (s === "rascunho") return "falta enviar ao cliente";
    if (s === "enviado") {
      const base = venceu(r) ? `<span class="ls-txt-ri">validade venceu em ${dtSemFuso(r.valido_ate)}</span>` : (r.valido_ate ? `válido até ${dtSemFuso(r.valido_ate)}` : (r.enviado_em ? `enviado ${dt(r.enviado_em)}` : "sem prazo de validade"));
      return r.lembrete_em ? `${base} · lembrete ${dt(r.lembrete_em)}` : base;
    }
    if (s === "arquivado") return `venceu em ${dtSemFuso(r.valido_ate)} sem resposta · arquivado ${dt(r.arquivado_em)}`;
    if (s === "resposta") return `${esc(r.respondido_nome || "o cliente")} ${r.status === "rejeitado" ? "recusou" : "aprovou"} · ${rel(r.respondido_em)} · falta dar baixa`;
    if (s === "aprovado") {
      const nota = r.nota_status === "emitida" ? `nota ${esc(r.nota_numero || "emitida")}`
        : r.nota_status === "erro" ? `<span class="ls-txt-ri">nota com erro</span>`
        : r.nota_status ? "nota processando" : r.cobrado_fora_em ? "cobrado pelo Omie" : "sem nota · segue para o Financeiro";
      const feito = r.executado_em ? "feito" : (r.chamado_id ? (r.chamado_status === "cancelado" ? `chamado #${r.chamado_id} cancelado` : `chamado #${r.chamado_id}`) : "");
      return [feito, nota].filter(Boolean).join(" · ");
    }
    if (s === "recusado") return r.respondido_em ? `${esc(r.respondido_nome || "o cliente")} recusou · ${dt(r.respondido_em)}` : "registrado pelo escritório";
    return "";
  }

  const linkCondo = (r, cls) => r.condominio_id
    ? `<button type="button" class="ls-lk${cls ? " " + cls : ""}" data-orc-condo="${r.condominio_id}" title="Abrir a ficha do condomínio">${esc(r.condominio_nome || "Sem condomínio")}</button>`
    : esc(r.condominio_nome || r.cliente_nome || "Sem condomínio");

  function acaoLinha(x) {
    if (!podeGravar()) return "";
    const s = sit(x), r = x.r;
    if (s === "pedido") return `<button type="button" class="ls-bt is-p viewer-only-hide" data-orc-fazer="${r.id}">${ico("file-plus")}Fazer orçamento</button>`;
    if (s === "operador") return `<button type="button" class="ls-bt is-p viewer-only-hide" data-orc-abrir="${r.id}">${ico("file-plus")}Fazer orçamento</button>`;
    if (s === "rascunho") return `<button type="button" class="ls-bt is-p viewer-only-hide" data-orc-enviar="${r.id}">${ico("send")}Enviar</button>`;
    if (s === "resposta") return `<button type="button" class="ls-bt is-p viewer-only-hide" data-orc-baixa="${r.id}">${ico("check")}Dar baixa</button>`;
    return "";
  }

  // ===== o painel =====
  const timeline = etapas => `<ol class="ls-tl">${etapas.map(([n, q, k]) =>
    `<li class="${k || ""}"><i></i><div><b>${n}</b>${q ? `<small>${q}</small>` : ""}</div></li>`).join("")}</ol>`;
  const sec = (t, html) => `<section class="ls-sec"><h3>${t}</h3>${html}</section>`;
  const fatos = arr => `<dl class="ls-fatos">${arr.filter(Boolean).map(([k, v, largo]) => `<div${largo ? ` class="is-largo"` : ""}><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

  function andamento(x) {
    const r = x.r;
    if (x.pedido) {
      return timeline([
        ["Técnico pediu", `${dt(quando(x), true)}${r.tecnico_nome ? " · " + esc(r.tecnico_nome) : ""}`, "feita"],
        ["Orçamento criado", "a seguir", "atual"],
        ["Enviado ao cliente", "", ""],
        ["Aprovado", "", ""],
      ]);
    }
    const enviado = !!r.enviado_em || ["enviado", "aprovado", "rejeitado"].includes(r.status);
    const decidido = r.status === "aprovado" || r.status === "rejeitado";
    const etapas = [
      [r.origem === "operador" ? "Operador pediu" : "Criado", `${dt(r.criado_em, true)}${r.criado_por_nome ? " · " + esc(r.criado_por_nome) : ""}`, "feita"],
      ["Enviado ao cliente", r.enviado_em ? `${dt(r.enviado_em, true)}${r.enviado_para ? " · " + esc(r.enviado_para) : ""}` : (enviado ? "sem envio por e-mail" : "a seguir"), enviado ? "feita" : "atual"],
    ];
    if (r.status === "rejeitado") {
      etapas.push(["Recusado", r.respondido_em ? `${dt(r.respondido_em, true)} · ${esc(r.respondido_nome || "cliente")}` : "registrado pelo escritório", "erro"]);
      return timeline(etapas);
    }
    if (r.lembrete_em) etapas.push(["Lembrete ao cliente", `${dt(r.lembrete_em, true)} · validade perto do fim`, "feita"]);
    if (arquivado(r)) {
      etapas.push(["Arquivado", `${dt(r.arquivado_em, true)} · venceu em ${dtSemFuso(r.valido_ate)} sem resposta. Para reabrir, dê uma validade nova.`, "erro"]);
      return timeline(etapas);
    }
    etapas.push(["Aprovado",
      decidido ? (r.respondido_em ? `${dt(r.respondido_em, true)} · ${esc(r.respondido_nome || "cliente")}` : "registrado pelo escritório")
        : (venceu(r) ? `validade venceu em ${dtSemFuso(r.valido_ate)}` : (enviado ? "esperando o cliente" : "")),
      decidido ? "feita" : (enviado ? (venceu(r) ? "erro" : "atual") : "")]);
    const feito = r.executado_em ? `${dt(r.executado_em)}${r.executado_por_nome ? " · " + esc(r.executado_por_nome) : ""}`
      : r.chamado_id ? (r.chamado_status === "cancelado" ? `chamado #${r.chamado_id} cancelado` : `chamado #${r.chamado_id}${["fechado", "resolvido"].includes(r.chamado_status) ? " fechado" : " em andamento"}`) : "";
    const feitoOk = !!r.executado_em || (r.chamado_id && ["fechado", "resolvido"].includes(r.chamado_status));
    etapas.push(["Serviço feito", feito || (r.status === "aprovado" ? "a seguir" : ""), feitoOk ? "feita" : (r.status === "aprovado" ? "atual" : "")]);
    etapas.push(["Nota fiscal",
      r.nota_status === "emitida" ? esc(r.nota_numero || "emitida") : r.nota_status === "erro" ? esc(r.nota_erro || "com erro") : r.nota_status ? "processando" : (r.status === "aprovado" ? (r.cobrado_fora_em ? "cobrado pelo Omie" : "no Financeiro") : ""),
      r.nota_status === "emitida" || r.cobrado_fora_em ? "feita" : r.nota_status === "erro" ? "erro" : (r.nota_status ? "atual" : "")]);
    return timeline(etapas);
  }

  function itensHtml(x) {
    if (x.pedido) return "";
    const r = x.r;
    const it = st.itens.get(r.id);
    if (!it) return sec("Itens", `<div class="ls-esq-sec"><i></i><i></i><i></i></div>`);
    if (it.erro) return sec("Itens", `<p class="ls-nada">Não consegui ler os itens. <button type="button" class="ls-lk" data-orc-rebuscar="${r.id}">Tentar de novo</button></p>`);
    const linhas = it.linhas || [];
    const soma = linhas.reduce((s, l) => s + (Number(l.quantidade) || 0) * (Number(l.valor_unitario) || 0), 0);
    const manual = r.valor != null && r.valor !== "";
    const corpo = linhas.length
      ? linhas.map(l => `<tr><td>${Number(l.quantidade) > 1 ? `<span class="ls-mudo">${l.quantidade}×</span> ` : ""}${esc(l.descricao || "—")}</td><td class="ls-num ls-mono">${moeda((Number(l.quantidade) || 0) * (Number(l.valor_unitario) || 0))}</td></tr>`).join("")
      : `<tr><td colspan="2" class="ls-mudo">Nenhum item ainda.</td></tr>`;
    return sec("Itens", `<table class="ls-mini"><tbody>${corpo}
      ${manual ? `<tr class="is-sub"><td>Soma dos itens</td><td class="ls-num ls-mono">${moeda(soma)}</td></tr>` : ""}
      <tr class="is-tot"><td>Total${manual ? " <span class=\"ls-mudo\">(digitado no orçamento)</span>" : ""}</td><td class="ls-num ls-mono">${moeda(r.valor_total)}</td></tr></tbody></table>`);
  }

  // ===== mandar ao operador para aprofundar (116, 30/11/2026) =====
  // O técnico às vezes escreve "trocar bomba" e mais nada. O admin manda o
  // pedido ao operador com o que quer saber; ele apura (liga para o técnico ou
  // para o prédio) e devolve pela tela de Orçamentos dele, em Solicitados.
  // Só pedido de O.S.: o da bancada não tem O.S. e quem pediu está na oficina.
  function blocoAprofundar(r, g) {
    if (!r.id || r.fonte === "bancada") return "";
    if (r.orcamento_revisao_pedida_em) {
      return `<div class="ls-aviso is-at">${ico("phone-forwarded")}<span><b>Com o operador desde ${dt(r.orcamento_revisao_pedida_em, true)}.</b> ${r.orcamento_revisao_motivo ? "Pedimos: " + esc(r.orcamento_revisao_motivo) : ""}${g ? ` · <button type="button" class="ls-lk viewer-only-hide" data-orc-aprof-desistir="${r.id}">Cancelar</button>` : ""}</span></div>`;
    }
    if (!g) return "";
    if (st.aprofundando === r.id) {
      return `<div class="orc-aprof-form">
        <label class="ls-mudo" for="orcAprofMotivo">O que o operador precisa descobrir?</label>
        <textarea class="input" id="orcAprofMotivo" rows="3" maxlength="500">Qual equipamento, qual o defeito e o que precisa ser trocado ou feito.</textarea>
        <span class="ls-txt-ri" id="orcAprofErro" hidden></span>
        <div class="ls-l-acoes">
          <button type="button" class="ls-bt is-pri is-p" data-orc-aprof-enviar="${r.id}">${ico("send")}Mandar ao operador</button>
          <button type="button" class="ls-bt is-p is-ghost" data-orc-aprof-fechar>Cancelar</button>
        </div>
      </div>`;
    }
    return `<p class="ls-nada"><button type="button" class="ls-lk viewer-only-hide" data-orc-aprof="${r.id}">Genérico demais? Mandar ao operador para aprofundar</button></p>`;
  }

  // ===== devolver ao operador o pedido DELE (122, 09/12/2026) =====
  // O pedido que o operador faz ao escritório às vezes chega curto demais
  // para orçar. O admin devolve com o que quer saber; o operador liga para o
  // prédio e responde pela aba Solicitados. Só enquanto é rascunho.
  function blocoDevolver(r, g) {
    if (r.status !== "rascunho") return "";
    if (r.revisao_pedida_em) {
      return `<div class="ls-aviso is-at">${ico("phone-forwarded")}<span><b>Devolvido ao operador em ${dt(r.revisao_pedida_em, true)}.</b> ${r.revisao_motivo ? "Pedimos: " + esc(r.revisao_motivo) : ""}${g ? ` · <button type="button" class="ls-lk viewer-only-hide" data-orc-dev-desistir="${r.id}">Cancelar</button>` : ""}</span></div>`;
    }
    if (!g) return "";
    if (st.devolvendo === r.id) {
      return `<div class="orc-aprof-form">
        <label class="ls-mudo" for="orcDevMotivo">O que falta para orçar?</label>
        <textarea class="input" id="orcDevMotivo" rows="3" maxlength="500">Qual equipamento, qual o problema e com quem falar no prédio.</textarea>
        <span class="ls-txt-ri" id="orcDevErro" hidden></span>
        <div class="ls-l-acoes">
          <button type="button" class="ls-bt is-pri is-p" data-orc-dev-enviar="${r.id}">${ico("undo-2")}Devolver ao operador</button>
          <button type="button" class="ls-bt is-p is-ghost" data-orc-dev-fechar>Cancelar</button>
        </div>
      </div>`;
    }
    return `<p class="ls-nada"><button type="button" class="ls-lk viewer-only-hide" data-orc-dev="${r.id}">Falta informação? Devolver ao operador</button></p>`;
  }

  async function devolver(id, motivo) {
    try {
      const r = await fetch(`/admin/orcamentos/avulsos/${id}/devolver-operador`, {
        method: motivo ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: motivo ? JSON.stringify({ motivo }) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      st.devolvendo = null;
      if (typeof carregarAvulsos === "function") await carregarAvulsos();
      return true;
    } catch (e) {
      alert("Não foi possível " + (motivo ? "devolver ao operador" : "cancelar") + ": " + e.message);
      return false;
    }
  }

  async function aprofundar(osId, motivo) {
    try {
      const r = await fetch(`/admin/orcamentos/${osId}/aprofundar`, {
        method: motivo ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: motivo ? JSON.stringify({ motivo }) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      st.aprofundando = null;
      if (typeof carregarOrcamentos === "function") await carregarOrcamentos();
      return true;
    } catch (e) {
      alert("Não foi possível " + (motivo ? "mandar ao operador" : "cancelar") + ": " + e.message);
      return false;
    }
  }

  function detalhe(x) {
    const r = x.r, s = sit(x);
    const [cls] = SIT[s];
    const val = valor(x);
    const g = podeGravar();
    const acoes = x.pedido
      ? [
        g ? `<button type="button" class="ls-bt is-pri is-p viewer-only-hide" data-orc-fazer="${r.id}">${ico("file-plus")}Fazer orçamento</button>` : "",
        r.id ? `<button type="button" class="ls-bt is-p is-ghost" data-orc-os="${r.id}">${ico("clipboard-check")}Ver a O.S.</button>` : "",
        g ? `<button type="button" class="ls-bt is-p is-ghost is-perigo viewer-only-hide" data-orc-excluir="${r.id}">${ico("trash-2")}Excluir pedido</button>` : "",
      ]
      : [
        g && s === "operador" ? `<button type="button" class="ls-bt is-pri is-p viewer-only-hide" data-orc-abrir="${r.id}">${ico("file-plus")}Fazer orçamento</button>` : "",
        g && s === "rascunho" ? `<button type="button" class="ls-bt is-pri is-p viewer-only-hide" data-orc-enviar="${r.id}">${ico("send")}Enviar ao cliente</button>` : "",
        g && s === "resposta" ? `<button type="button" class="ls-bt is-pri is-p viewer-only-hide" data-orc-baixa="${r.id}">${ico("check")}Dar baixa</button>` : "",
        g && s === "aprovado" && ((!r.nota_status && !r.cobrado_fora_em) || r.nota_status === "erro") ? `<button type="button" class="ls-bt is-pri is-p viewer-only-hide" data-orc-nota="${r.id}">${ico("receipt")}${r.nota_status === "erro" ? "Ver a nota com erro" : "Emitir nota"}</button>` : "",
        g && (s === "enviado" || s === "arquivado") ? `<button type="button" class="ls-bt is-p viewer-only-hide" data-orc-enviar="${r.id}">${ico("send")}Reenviar</button>` : "",
        `<button type="button" class="ls-bt is-p" data-orc-pdf="${r.id}">${ico("file-down")}PDF</button>`,
        `<button type="button" class="ls-bt is-p is-ghost" data-orc-abrir="${r.id}">${ico("external-link")}Abrir página</button>`,
      ];

    // O que o técnico escreveu: no pedido é o próprio pedido; no documento,
    // só quando a O.S. de origem marcou que precisava de orçamento.
    const obs = x.pedido ? r.orcamento_observacoes : (r.os_orcamento_necessario ? r.orcamento_observacoes : "");
    const quemPediu = x.pedido
      ? [r.tecnico_nome, r.numero, r.chamado_id ? `chamado #${r.chamado_id}` : ""]
      : [r.os_tecnico_nome, r.os_numero, r.os_chamado_id ? `chamado #${r.os_chamado_id}` : ""];
    const blocoPedido = (x.pedido || r.os_orcamento_necessario)
      ? sec(x.pedido && r.fonte === "bancada" ? "O que a oficina pediu" : "O que o técnico pediu",
        (obs ? `<blockquote class="ls-cita">${esc(obs)}</blockquote>` : `<p class="ls-nada">Sem observação. Vale falar com o técnico antes de orçar.</p>`) +
        `<p class="ls-cita-de">${quemPediu.filter(Boolean).map(esc).join(" · ")}</p>` +
        (x.pedido ? blocoAprofundar(r, g) : ""))
      : "";
    // O que o operador apurou (116): fica ao lado do texto do técnico, que
    // não é reescrito. No documento, chega pela O.S. de origem.
    const apurado = x.pedido ? r.orcamento_revisao_resposta : (r.os_orcamento_necessario ? r.os_orcamento_revisao_resposta : "");
    // O pedido que o operador fez (116) e a conversa de devolução (122). O
    // texto original fica na constatação até alguém reescrevê-la para o cliente.
    const doOperador = !x.pedido && r.origem === "operador";
    // O pedido vem de pedido_texto (123), que ninguém edita: reescrever a
    // constatação para o cliente apagava o pedido. A constatação só serve de
    // reserva para o pedido antigo ainda em rascunho, de antes da coluna.
    const pedidoOp = doOperador ? (r.pedido_texto || (s === "operador" ? r.constatacao : "")) : "";
    const blocoOperador = doOperador && (pedidoOp || s === "operador" || r.revisao_resposta)
      ? sec("O que o operador pediu",
        (pedidoOp || s === "operador"
          ? (pedidoOp ? `<blockquote class="ls-cita">${esc(pedidoOp)}</blockquote>` : `<p class="ls-nada">Sem descrição.</p>`) +
            `<p class="ls-cita-de">${[r.criado_por_nome, dt(r.criado_em, true)].filter(Boolean).map(esc).join(" · ")}</p>`
          : "") +
        blocoDevolver(r, g))
      : "";
    const blocoRespOp = doOperador && r.revisao_resposta
      // Sem pergunta do escritório, foi o operador que completou por conta
      // própria ("Acrescentar informação", 09/12/2026).
      ? sec(r.revisao_motivo ? "O que o operador respondeu" : "O que o operador acrescentou",
        `<blockquote class="ls-cita">${esc(r.revisao_resposta)}</blockquote>` +
        (r.revisao_motivo ? `<p class="ls-cita-de">Pergunta: ${esc(r.revisao_motivo)}</p>` : "") +
        `<p class="ls-cita-de">${[r.revisao_feita_por_nome, dt(r.revisao_feita_em, true)].filter(Boolean).map(esc).join(" · ")}</p>`)
      : "";
    const blocoApurado = apurado
      ? sec("O que o operador apurou",
        `<blockquote class="ls-cita">${esc(apurado)}</blockquote>` +
        (x.pedido && r.orcamento_revisao_feita_em
          ? `<p class="ls-cita-de">${[r.orcamento_revisao_feita_por_nome, dt(r.orcamento_revisao_feita_em, true)].filter(Boolean).map(esc).join(" · ")}</p>` : ""))
      : "";

    const resposta = r.respondido_em ? sec("Resposta do cliente",
      fatos([
        ["Quem", `${esc(r.respondido_nome || "cliente")}${r.respondido_cargo ? ` <span class="ls-mudo">· ${esc(r.respondido_cargo)}</span>` : ""}`],
        ["Quando", dt(r.respondido_em, true)],
        r.cliente_comentario ? ["Comentário", esc(r.cliente_comentario), true] : null,
        r.motivo_rejeicao ? ["Motivo", esc(r.motivo_rejeicao), true] : null,
      ]) +
      (pendente(r)
        ? `<div class="ls-aviso is-at">${ico("bell-ring")}<span><b>Espera o escritório.</b> ${r.resposta_vista_em ? `Aberta ${rel(r.resposta_vista_em)}, sem baixa.` : "Ninguém tinha aberto ainda."} Dê baixa depois de falar com o cliente ou agendar o serviço.</span></div>`
        : `<p class="ls-nada">Baixa dada${r.resposta_tratada_por_nome ? ` por ${esc(r.resposta_tratada_por_nome)}` : ""} · ${dt(r.resposta_tratada_em, true)}${g ? ` · <button type="button" class="ls-lk viewer-only-hide" data-orc-reabrir="${r.id}">Reabrir</button>` : ""}</p>`)) : "";

    const os = x.pedido ? (r.id ? { id: r.id, numero: r.numero } : null) : (r.os_id ? { id: r.os_id, numero: r.os_numero } : null);
    const chamado = x.pedido ? r.chamado_id : (r.chamado_id || r.os_chamado_id);
    const ligados = [
      os ? `<div class="ls-ligado">${ico("clipboard-check")}<button type="button" class="ls-lk" data-orc-os="${os.id}">${esc(os.numero || "O.S.")}</button><span class="ls-esp"></span><span class="ls-mudo">${x.pedido ? "O.S. do pedido" : "O.S. de origem"}</span></div>` : "",
      chamado ? `<div class="ls-ligado">${ico("inbox")}<button type="button" class="ls-lk" data-orc-chamado="${chamado}">Chamado #${chamado}</button><span class="ls-esp"></span><span class="ls-mudo">${r.chamado_id && !x.pedido ? "execução" : "de origem"}</span></div>` : "",
      r.condominio_id ? `<div class="ls-ligado">${ico("building-2")}${linkCondo(r)}<span class="ls-esp"></span><span class="ls-mudo">ficha do prédio</span></div>` : "",
    ].join("") || `<p class="ls-nada">Nada ligado a este orçamento.</p>`;

    return `
      <div class="ls-l-cab">
        <div class="ls-l-sup">${ico(x.pedido ? "file-question" : "file-text")}<span class="ls-mono">${esc(x.pedido ? "Pedido" : numero(x))}</span><span>·</span>${linkCondo(r)}</div>
        <h2>${esc(x.pedido ? (r.numero ? "Pedido de orçamento da " + r.numero : "Pedido de orçamento") : descricao(x))}</h2>
        <div class="ls-l-selo"><span class="ls-selo is-${cls}">${rotulo(x)}</span>${val != null ? `<b class="ls-mono ls-valor">${moeda(val)}</b>` : ""}<span class="ls-mudo">${esc(origem(x))}</span></div>
        <div class="ls-l-acoes">${acoes.join("")}</div>
      </div>
      ${blocoPedido}
      ${blocoOperador}
      ${blocoRespOp}
      ${blocoApurado}
      ${resposta}
      ${sec("Andamento", andamento(x))}
      ${itensHtml(x)}
      ${sec("Ligado a este orçamento", ligados)}`;
  }

  async function buscarItens(id, forcar) {
    if (!id || st.buscando.has(id) || (st.itens.has(id) && !forcar)) return;
    st.buscando.add(id);
    try {
      const r = await fetch(`/admin/orcamentos/avulsos/${id}/linhas`, { headers: authHeaders() });
      if (!r.ok) throw new Error("HTTP " + r.status);
      st.itens.set(id, { linhas: await r.json() });
    } catch (_) {
      st.itens.set(id, { erro: true });
    } finally {
      st.buscando.delete(id);
    }
    const sel = lista.estado.sel;
    if (sel === "d" + id) lista.desenharLado();
  }

  // ===== ações =====
  const doc = id => docs().find(o => o.id === Number(id));
  async function abrirDoc(id) {
    if (typeof _cfAbrirOrcamento === "function") await _cfAbrirOrcamento(Number(id));
  }
  async function enviar(id) {
    await abrirDoc(id);
    if (typeof _avSelecionado !== "undefined" && _avSelecionado?.id === Number(id) && typeof _avAbrirEnvioEmail === "function") _avAbrirEnvioEmail();
  }
  // A nota tem página própria (23/11/2026): vai direto, sem abrir o orçamento.
  async function nota(id) {
    if (typeof _nfAbrirPagina === "function") _nfAbrirPagina(Number(id));
  }
  async function pdf(id) {
    try {
      const r = await fetch(`/admin/orcamentos/avulsos/${id}/pdf`, { headers: authHeaders() });
      if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || "Não foi possível gerar o PDF."); return; }
      const url = URL.createObjectURL(await r.blob());
      const o = doc(id);
      const a = Object.assign(document.createElement("a"), { href: url, download: `${(o && o.numero) || "orcamento-" + id}.pdf` });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { alert("Erro ao gerar o PDF: " + e.message); }
  }

  // ===== a lista =====
  const lista = window.GBLista.criar({
    id: "orc",
    raiz: "orcLsRoot",
    titulo: "Orçamentos",
    nomePlural: "os orçamentos",
    buscaDica: "Número, prédio ou técnico",
    icVazio: "circle-check",
    dados,
    chave: x => x.k,
    texto: x => [numero(x), x.r.condominio_nome, x.r.condominio_razao_social, x.r.cliente_nome, x.r.tecnico_nome, x.r.os_tecnico_nome, x.r.os_numero, descricao(x), x.r.orcamento_observacoes].filter(Boolean).join(" "),
    // Carregando: ainda não chegou nada. Erro: as duas rotas terminaram e
    // nenhuma respondeu (os carregadores do admin.js engolem a falha calados).
    estado: () => {
      if (st.avOk || st.orcOk) return "pronto";
      if (st.avCarregando || st.orcCarregando || !st.tentou) return "carregando";
      return "erro";
    },
    recarregar: () => entrar(true),
    filtros: [
      { id: "condo", rot: "Condomínio", tipo: "lista", busca: true, valor: x => x.r.condominio_nome || x.r.cliente_nome, vazio: "Sem condomínio" },
      { id: "tec", rot: "Técnico", tipo: "lista", valor: x => x.r.tecnico_nome || x.r.os_tecnico_nome, vazio: "Sem técnico" },
      { id: "criado", rot: "Criado", tipo: "periodo", valor: x => quando(x) },
      { id: "valor", rot: "Valor", tipo: "faixa", moeda: true, valor: x => valor(x) },
    ],
    visoes: [
      // Arquivado não entra em "Todos": fica só na visão própria, no "Mais"
      // (pedido do Pedro, 09/12/2026). É o vencido que ninguém respondeu.
      ["todos", "Todos", x => sit(x) !== "arquivado"],
      ["acao", "Pede ação", pedeAcao],
      ["enviado", "Esperando o cliente", x => sit(x) === "enviado", "info"],
      ["aprovado", "Aprovados", x => !x.pedido && x.r.status === "aprovado", "ok"],
      // dali para baixo, no "Mais" (o molde mostra 4 chips)
      ["pedido", "Pedidos dos técnicos", x => sit(x) === "pedido", "at"],
      // Tudo o que o operador pediu, em qualquer estado (116). O que ainda
      // não foi montado é "Pedido do operador", nunca "Rascunho".
      ["operador", "Via operador", x => !x.pedido && x.r.origem === "operador", "at"],
      ["rascunho", "Rascunhos", x => sit(x) === "rascunho"],
      ["respondidos", "Respondidos", x => !x.pedido && !!x.r.respondido_em],
      ["recusado", "Recusados", x => !x.pedido && x.r.status === "rejeitado", "cz", d => d.some(x => !x.pedido && x.r.status === "rejeitado")],
      ["arquivado", "Arquivados", x => sit(x) === "arquivado", "cz", d => d.some(x => sit(x) === "arquivado")],
    ],
    vazios: {
      acao: "Nada pedindo ação: nenhum pedido parado, rascunho por enviar ou resposta sem baixa.",
      pedido: "Nenhum pedido dos técnicos esperando orçamento.",
      operador: "Nenhum orçamento pedido pelo operador.",
      rascunho: "Nenhum rascunho por enviar.",
      enviado: "Nenhum orçamento esperando o cliente.",
      respondidos: "Nenhum cliente respondeu pelo painel ainda.",
      aprovado: "Nenhum orçamento aprovado.",
      recusado: "Nenhum orçamento recusado.",
      arquivado: "Nenhum orçamento arquivado. O enviado que vence sem resposta vem para cá sozinho.",
      todos: "Nenhum orçamento ainda. Comece pelo \"Novo orçamento\".",
    },
    frase: (d, estado) => {
      if (estado !== "pronto") return "Do pedido do técnico até o aprovado. A nota fiscal é no Financeiro.";
      const ds = d.filter(x => !x.pedido && sit(x) !== "arquivado");
      const esperando = ds.filter(x => sit(x) === "enviado").length;
      const ini = new Date(); ini.setDate(1); ini.setHours(0, 0, 0, 0);
      const aprovMes = ds.filter(x => x.r.status === "aprovado" && new Date(x.r.respondido_em || x.r.aprovado_em || x.r.criado_em) >= ini);
      const semBaixa = ds.filter(x => pendente(x.r)).length;
      return [
        `<b>${pl(ds.length, "orçamento", "orçamentos")}</b>`,
        esperando ? `<b>${esperando}</b> esperando o cliente` : "",
        `<b>${moeda(aprovMes.reduce((s, x) => s + Number(x.r.valor_total || 0), 0))}</b> aprovados em ${MESES[ini.getMonth()]}`,
        semBaixa ? `<button type="button" class="ls-lk" data-ls-visao="respondidos">${pl(semBaixa, "resposta sem baixa", "respostas sem baixa")}</button>` : "",
      ].filter(Boolean).join(" · ");
    },
    acoes: () => podeGravar() ? `<button type="button" class="ls-bt is-pri viewer-only-hide" data-orc-novo>${ico("plus")}Novo orçamento</button>` : "",
    colunas: [
      { chave: "numero", h: "Nº", w: "160px", dir: "desc", ord: x => (quando(x) ? new Date(quando(x)).getTime() : null),
        td: x => `<b class="ls-mono">${esc(x.pedido ? "Pedido" : numero(x))}</b><span class="ls-sub">${dt(quando(x))} · ${esc(origem(x))}</span>` },
      { chave: "condo", h: "Condomínio", ord: x => x.r.condominio_nome || null,
        td: x => `${linkCondo(x.r, "is-forte")}<span class="ls-sub ls-corta" title="${esc(descricao(x))}">${esc(descricao(x))}</span>` },
      { chave: "situacao", h: "Situação", cls: "ls-c-sit", w: "300px", ord: x => ORDEM_SIT.indexOf(sit(x)),
        td: x => `<span class="ls-selo is-${SIT[sit(x)][0]}">${rotulo(x)}</span><span class="ls-sub">${apoio(x)}</span>` },
      { chave: "valor", h: "Valor", cls: "ls-c-val ls-num", w: "130px", dir: "desc", ord: x => valor(x),
        td: x => valor(x) == null ? `<span class="ls-mudo">—</span>` : `<span class="ls-mono">${moeda(valor(x))}</span>` },
      { chave: "acao", h: "", rotulo: "Ação", cls: "ls-c-om ls-num", w: "160px", td: acaoLinha },
    ],
    classeLinha: x => (["pedido", "operador", "resposta"].includes(sit(x)) ? "is-pede" : (venceu(x.r) ? "is-risco" : "")),
    podeMarcar: x => !x.pedido,
    lote: sel => [
      ["pdf", "Baixar PDFs", "file-down", sel.length],
      podeGravar() ? ["baixa", "Dar baixa nas respostas", "check", sel.filter(x => pendente(x.r)).length] : null,
    ].filter(Boolean),
    aoLote: async (k, sel, limpar) => {
      if (k === "pdf") { for (const x of sel) await pdf(x.r.id); limpar(); return; }
      if (k === "baixa") {
        const alvo = sel.filter(x => pendente(x.r));
        if (!alvo.length || !confirm(`Dar baixa em ${pl(alvo.length, "resposta", "respostas")} de cliente?\n\nFaça isto depois de falar com o cliente ou agendar o serviço.`)) return;
        for (const x of alvo) await _avDarBaixa(x.r, false);
        limpar();
      }
    },
    exportar: [
      ["Nº", x => (x.pedido ? "" : x.r.numero)],
      ["Criado em", x => (quando(x) ? new Date(quando(x)).toLocaleString("pt-BR") : "")],
      ["Condomínio", x => x.r.condominio_nome],
      ["Razão social", x => x.r.condominio_razao_social],
      ["Origem", origem],
      ["Descrição", descricao],
      ["Situação", rotulo],
      ["Valor", x => (valor(x) == null ? "" : valor(x).toFixed(2).replace(".", ","))],
      ["Enviado em", x => (x.r.enviado_em ? new Date(x.r.enviado_em).toLocaleString("pt-BR") : "")],
      ["Válido até", x => (x.r.valido_ate ? dtSemFuso(x.r.valido_ate) : "")],
      ["Respondido por", x => x.r.respondido_nome],
      ["Respondido em", x => (x.r.respondido_em ? new Date(x.r.respondido_em).toLocaleString("pt-BR") : "")],
      ["Nota fiscal", x => x.r.nota_numero || x.r.nota_status || (x.r.cobrado_fora_em ? "cobrado pelo Omie" : "")],
      ["O.S.", x => (x.pedido ? x.r.numero : x.r.os_numero)],
      ["Técnico", x => x.r.tecnico_nome || x.r.os_tecnico_nome],
    ],
    detalhe,
    icLado: "file-text",
    ladoVazio: "Escolha um orçamento na lista.",
    aoSelecionar: x => {
      if (x.pedido) return;
      buscarItens(x.r.id);
      // Ver a resposta no painel É ter visto (a baixa continua sendo à parte).
      if (x.r.respondido_em && !x.r.resposta_vista_em && typeof _avMarcarRespostaVista === "function") _avMarcarRespostaVista(x.r);
    },
    aoAbrir: k => { const x = dados().find(y => y.k === k); if (!x) return; if (x.pedido) { if (podeGravar()) _orcMaterializarEAbrir(x.r.id); } else abrirDoc(x.r.id); },
    aoClicar: e => {
      let el;
      if ((el = e.target.closest("[data-orc-condo]"))) { abrirFichaCondominio(Number(el.dataset.orcCondo), "orcamentos"); return true; }
      if ((el = e.target.closest("[data-orc-fazer]"))) { _orcMaterializarEAbrir(Number(el.dataset.orcFazer)); return true; }
      if ((el = e.target.closest("[data-orc-enviar]"))) { enviar(el.dataset.orcEnviar); return true; }
      if ((el = e.target.closest("[data-orc-baixa]"))) { const o = doc(el.dataset.orcBaixa); if (o) _avDarBaixa(o, false); return true; }
      if ((el = e.target.closest("[data-orc-reabrir]"))) { const o = doc(el.dataset.orcReabrir); if (o) _avDarBaixa(o, true); return true; }
      if ((el = e.target.closest("[data-orc-nota]"))) { nota(el.dataset.orcNota); return true; }
      if ((el = e.target.closest("[data-orc-pdf]"))) { pdf(el.dataset.orcPdf); return true; }
      if ((el = e.target.closest("[data-orc-abrir]"))) { abrirDoc(el.dataset.orcAbrir); return true; }
      if ((el = e.target.closest("[data-orc-os]"))) { abrirOSDetalhe(Number(el.dataset.orcOs)); return true; }
      if ((el = e.target.closest("[data-orc-chamado]"))) { _cfAbrirChamado(Number(el.dataset.orcChamado)); return true; }
      if ((el = e.target.closest("[data-orc-aprof]"))) {
        st.aprofundando = Number(el.dataset.orcAprof);
        lista.desenharLado();
        const ta = document.getElementById("orcAprofMotivo");
        if (ta) { ta.focus(); ta.select(); }
        return true;
      }
      if (e.target.closest("[data-orc-aprof-fechar]")) { st.aprofundando = null; lista.desenharLado(); return true; }
      if ((el = e.target.closest("[data-orc-aprof-enviar]"))) {
        const motivo = (document.getElementById("orcAprofMotivo")?.value || "").trim();
        const erro = document.getElementById("orcAprofErro");
        if (motivo.length < 5) { if (erro) { erro.textContent = "Escreva o que o operador precisa descobrir."; erro.hidden = false; } return true; }
        el.disabled = true;
        aprofundar(Number(el.dataset.orcAprofEnviar), motivo).then(ok => { if (!ok) el.disabled = false; });
        return true;
      }
      if ((el = e.target.closest("[data-orc-aprof-desistir]"))) {
        if (confirm("Cancelar o pedido ao operador? Ele some da tela dele.")) aprofundar(Number(el.dataset.orcAprofDesistir), null);
        return true;
      }
      // Devolver ao operador o pedido que ele fez (122).
      if ((el = e.target.closest("[data-orc-dev]"))) {
        st.devolvendo = Number(el.dataset.orcDev);
        lista.desenharLado();
        const ta = document.getElementById("orcDevMotivo");
        if (ta) { ta.focus(); ta.select(); }
        return true;
      }
      if (e.target.closest("[data-orc-dev-fechar]")) { st.devolvendo = null; lista.desenharLado(); return true; }
      if ((el = e.target.closest("[data-orc-dev-enviar]"))) {
        const motivo = (document.getElementById("orcDevMotivo")?.value || "").trim();
        const erro = document.getElementById("orcDevErro");
        if (motivo.length < 5) { if (erro) { erro.textContent = "Escreva o que o operador precisa informar."; erro.hidden = false; } return true; }
        el.disabled = true;
        devolver(Number(el.dataset.orcDevEnviar), motivo).then(ok => { if (!ok) el.disabled = false; });
        return true;
      }
      if ((el = e.target.closest("[data-orc-dev-desistir]"))) {
        if (confirm("Cancelar a devolução? O pedido some da lista de pendências do operador.")) devolver(Number(el.dataset.orcDevDesistir), null);
        return true;
      }
      if ((el = e.target.closest("[data-orc-excluir]"))) { _orcExcluirPedido(Number(el.dataset.orcExcluir)); return true; }
      if ((el = e.target.closest("[data-orc-rebuscar]"))) { const id = Number(el.dataset.orcRebuscar); st.itens.delete(id); lista.desenharLado(); buscarItens(id, true); return true; }
      if (e.target.closest("[data-orc-novo]")) {
        if (typeof _avBindEventos === "function") _avBindEventos();
        if (typeof _avAcao === "function") _avAcao("novo");
        return true;
      }
      return false;
    },
  });

  const ativa = () => document.querySelector('.section[data-section="orcamentos"]')?.classList.contains("is-active");
  function redesenhar() { invalidar(); if (ativa()) lista.desenhar(); }

  async function entrar(forcar) {
    lista.montar();
    if (forcar) { carregarAvulsos(); carregarOrcamentos(); }
  }

  // ===== ganchos =====
  // Carga: os dois carregadores do admin.js. "Desenhou" = a rota respondeu
  // (eles só chamam o render quando o fetch dá certo).
  for (const [nome, chave] of [["carregarAvulsos", "av"], ["carregarOrcamentos", "orc"]]) {
    const orig = window[nome];
    if (typeof orig !== "function") continue;
    window[nome] = async function (...a) {
      st[chave + "Carregando"] = true;
      st[chave + "Desenhou"] = false;
      st.tentou = true;
      if (ativa()) lista.desenhar();
      try { return await orig.apply(this, a); }
      finally {
        st[chave + "Carregando"] = false;
        st[chave + "Ok"] = st[chave + "Desenhou"] || st[chave + "Ok"];
        redesenhar();
      }
    };
  }
  // Redesenho: quem grava (baixa, envio, excluir pedido, fazer orçamento,
  // salvar na página) chama um destes dois.
  for (const [nome, chave] of [["_avRenderTudo", "av"], ["_orcRenderTudo", "orc"]]) {
    const orig = window[nome];
    if (typeof orig !== "function") continue;
    window[nome] = function (...a) {
      const r = orig.apply(this, a);
      st[chave + "Desenhou"] = true;
      st[chave + "Ok"] = true;
      // Gravou: os itens podem ter mudado.
      st.itens.clear();
      redesenhar();
      return r;
    };
  }
  // Entrada na tela: o admin.js liga os eventos do documento e chama os dois
  // carregadores; aqui só se monta a casca com o esqueleto.
  const origShow = window.showSection;
  if (typeof origShow === "function") {
    window.showSection = function (name, ...resto) {
      const r = origShow.call(this, name, ...resto);
      if (name === "orcamentos") { invalidar(); lista.montar(); }
      return r;
    };
  }
})();
