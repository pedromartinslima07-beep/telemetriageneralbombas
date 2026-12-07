// MAQUETE — filtros das listas (07/12/2026). Dados de exemplo, sem API.
// Ver o comentário no _filtros-preview.html. ⚠️ Nada de crase dentro de
// template (CLAUDE.md).
(function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = n => '<i data-lucide="' + n + '" aria-hidden="true"></i>';
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dt = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

  // ===== dados de exemplo (determinísticos) =====
  let semente = 7;
  const rnd = () => (semente = (semente * 9301 + 49297) % 233280) / 233280;
  const um = a => a[Math.floor(rnd() * a.length)];
  const CONDOS = ["Residencial Jardim Botânico", "Edifício Solar das Palmeiras", "Condomínio Vista Verde", "Edifício Marquês", "Residencial Bela Aurora", "Condomínio Parque das Águas", "Edifício Monte Azul", "Residencial Jardim Europa", "Condomínio Recanto do Sol", "Edifício Atlântico"];
  const TECS = ["Carlos", "Marcos", "Rafael", "Diego", "Anderson"];
  const SERV = ["Troca de bomba", "Limpeza de reservatório", "Reparo de boia", "Revisão do quadro", "Troca de selo mecânico", "Instalação de sensor", "Desentupimento de recalque"];
  const HOJE = new Date(2026, 11, 7);
  const diasAtras = n => new Date(HOJE.getTime() - n * 864e5);

  const ORC = Array.from({ length: 64 }, (_, i) => {
    const st = um(["rascunho", "pedido", "enviado", "enviado", "aprovado", "aprovado", "recusado", "arquivado"]);
    return { id: "ORC-" + (1480 - i), condo: um(CONDOS), tec: um(TECS), serv: um(SERV), valor: Math.round(300 + rnd() * 9200), data: diasAtras(Math.floor(rnd() * 150)), st };
  });
  const OS = Array.from({ length: 72 }, (_, i) => {
    const st = um(["andamento", "andamento", "enviar", "enviada", "enviada", "enviada", "sememail"]);
    return { id: "OS-" + (3920 - i), condo: um(CONDOS), tec: um(TECS), serv: um(SERV), data: diasAtras(Math.floor(rnd() * 120)), st };
  });
  const PREV = CONDOS.concat(["Edifício Horizonte", "Residencial Ipê Amarelo", "Condomínio Serra Azul", "Edifício Boa Vista"]).map((c, i) => {
    const st = um(["semdono", "comdono", "comdono", "campo", "feitas", "feitas", "atrasadas", "inativas"]);
    return { id: "PV-" + (200 + i), condo: c, tec: st === "semdono" ? "" : um(TECS), serv: um(["Limpeza semestral", "Revisão mensal de bombas", "Revisão trimestral"]), data: diasAtras(Math.floor(rnd() * 60) - 20), st, bairro: um(["Centro", "Jardins", "Vila Nova", "Boa Viagem", "Aldeota"]) };
  });

  const SEL = {
    rascunho: ["Rascunho", "cz"], pedido: ["Pedido do técnico", "at"], enviado: ["Esperando o cliente", "info"], aprovado: ["Aprovado", "ok"], recusado: ["Recusado", "ri"], arquivado: ["Arquivado", "cz"],
    andamento: ["Em andamento", "info"], enviar: ["Falta enviar", "at"], enviada: ["Enviada", "ok"], sememail: ["Sem e-mail", "cz"],
    semdono: ["Sem responsável", "at"], comdono: ["Com responsável", "cz"], campo: ["Em campo", "info"], feitas: ["Feita", "ok"], atrasadas: ["Atrasada", "ri"], inativas: ["Inativa", "cz"],
  };

  // ===== configuração por tela (é o que cada GBLista.criar passaria) =====
  const TELAS = {
    orc: {
      titulo: "Orçamentos", dados: ORC, busca: "Número, serviço ou observação",
      visoes: [
        ["todos", "Todos", () => true],
        ["acao", "Pede ação", x => ["rascunho", "pedido"].includes(x.st)],
        ["enviado", "Esperando o cliente", x => x.st === "enviado", "info"],
        ["aprovado", "Aprovados", x => x.st === "aprovado", "ok"],
        // dentro do "Mais"
        ["pedido", "Pedidos dos técnicos", x => x.st === "pedido", "at"],
        ["rascunho", "Rascunhos", x => x.st === "rascunho"],
        ["recusado", "Recusados", x => x.st === "recusado", "cz"],
        ["arquivado", "Arquivados", x => x.st === "arquivado", "cz"],
      ],
      filtros: ["condo", "tec", "periodo", "valor"],
      periodoRot: "Criado",
      colunas: [["Nº", x => '<span class="ls-mono">' + x.id + "</span>"], ["Condomínio", x => "<b>" + esc(x.condo) + '</b><span class="ls-sub">' + esc(x.serv) + "</span>"], ["Técnico", x => esc(x.tec)], ["Situação", x => selo(x.st)], ["Criado", x => '<span class="ls-mono">' + dt(x.data) + "</span>"], ["Valor", x => '<span class="ls-mono">' + brl(x.valor) + "</span>", "ls-num"]],
    },
    os: {
      titulo: "Ordens de serviço", dados: OS, busca: "Número ou serviço",
      visoes: [
        ["todas", "Todas", () => true],
        ["pede", "Pede ação", x => x.st !== "enviada"],
        ["andamento", "Em andamento", x => x.st === "andamento", "info"],
        ["enviar", "Falta enviar", x => x.st === "enviar", "at"],
        ["sememail", "Sem e-mail", x => x.st === "sememail", "cz"],
      ],
      filtros: ["condo", "tec", "periodo"],
      periodoRot: "Aberta",
      colunas: [["Nº", x => '<span class="ls-mono">' + x.id + "</span>"], ["Condomínio", x => "<b>" + esc(x.condo) + '</b><span class="ls-sub">' + esc(x.serv) + "</span>"], ["Técnico", x => esc(x.tec)], ["Situação", x => selo(x.st)], ["Aberta", x => '<span class="ls-mono">' + dt(x.data) + "</span>"]],
    },
    prev: {
      titulo: "Manutenção preventiva", dados: PREV, busca: "Prédio, bairro ou serviço",
      visoes: [
        ["todas", "Todas", x => x.st !== "inativas"],
        ["mes", "Este mês", x => !["inativas"].includes(x.st)],
        ["semdono", "Sem responsável", x => x.st === "semdono", "at"],
        ["atrasadas", "Atrasadas", x => x.st === "atrasadas", "ri"],
        ["comdono", "Com responsável", x => x.st === "comdono"],
        ["campo", "Em campo", x => x.st === "campo", "info"],
        ["feitas", "Feitas", x => x.st === "feitas", "ok"],
        ["inativas", "Inativas", x => x.st === "inativas"],
      ],
      filtros: ["condo", "tec", "bairro"],
      colunas: [["Condomínio", x => "<b>" + esc(x.condo) + '</b><span class="ls-sub">' + esc(x.bairro) + "</span>"], ["Serviço", x => esc(x.serv)], ["Responsável", x => x.tec ? esc(x.tec) : '<span class="ls-mudo">ninguém</span>'], ["Situação", x => selo(x.st)], ["Visita", x => '<span class="ls-mono">' + dt(x.data) + "</span>"]],
    },
  };
  const VIS_FORA = 4; // chips à vista; o resto vai para o "Mais"
  // A tela abre SEMPRE no primeiro chip, que é o "Todos": nada escondido de saída.

  function selo(st) { const s = SEL[st]; return '<span class="ls-selo is-' + s[1] + '">' + s[0] + "</span>"; }

  // ===== estado (lembrado por tela, busca inclusive) =====
  // Memória SÓ da visita: sessionStorage, apagada ao entrar na tela pelo
  // menu. Abrir um item e voltar (aqui, o F5) mantém; entrar de novo, limpo.
  const LS = "fp:filtros:";
  const vazio = () => ({ visao: null, busca: "", condo: [], tec: [], bairro: [], periodo: null, de: "", ate: "", vmin: "", vmax: "" });
  const estados = {};
  function est(t) {
    if (!estados[t]) { try { estados[t] = Object.assign(vazio(), JSON.parse(sessionStorage.getItem(LS + t) || "{}")); } catch (_) { estados[t] = vazio(); } }
    if (!estados[t].visao) estados[t].visao = TELAS[t].visoes[0][0];
    return estados[t];
  }
  const guardar = t => { try { sessionStorage.setItem(LS + t, JSON.stringify(estados[t])); } catch (_) { /* sem storage */ } };

  let tela = sessionStorage.getItem("fp:tela") || "orc";
  if (!TELAS[tela]) tela = "orc";
  let aberto = null; // "filtros" | "mais" | null
  let buscaCondo = "";

  // ===== períodos =====
  const PERIODOS = [["mes", "Este mês"], ["passado", "Mês passado"], ["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"], ["custom", "Escolher datas"]];
  function intervalo(s) {
    const a = HOJE.getFullYear(), m = HOJE.getMonth();
    if (s.periodo === "mes") return [new Date(a, m, 1), HOJE];
    if (s.periodo === "passado") return [new Date(a, m - 1, 1), new Date(a, m, 0)];
    if (s.periodo === "30") return [diasAtras(30), HOJE];
    if (s.periodo === "90") return [diasAtras(90), HOJE];
    if (s.periodo === "custom") return [s.de ? new Date(s.de + "T00:00") : null, s.ate ? new Date(s.ate + "T23:59") : null];
    return null;
  }
  function rotPeriodo(s) {
    if (s.periodo !== "custom") return (PERIODOS.find(p => p[0] === s.periodo) || [])[1];
    const f = v => v ? v.split("-").reverse().slice(0, 2).join("/") : "…";
    return f(s.de) + " a " + f(s.ate);
  }

  // ===== filtragem: tudo menos a visão (para os contadores) e com a visão =====
  function semVisao(t) {
    const c = TELAS[t], s = est(t), q = norm(s.busca.trim());
    const iv = intervalo(s);
    return c.dados.filter(x =>
      (!s.condo.length || s.condo.includes(x.condo)) &&
      (!s.tec.length || s.tec.includes(x.tec || "(ninguém)")) &&
      (!s.bairro.length || s.bairro.includes(x.bairro)) &&
      (!iv || ((!iv[0] || x.data >= iv[0]) && (!iv[1] || x.data <= iv[1]))) &&
      (s.vmin === "" || x.valor >= Number(s.vmin)) &&
      (s.vmax === "" || x.valor <= Number(s.vmax)) &&
      (!q || norm([x.id, x.condo, x.tec, x.serv, x.bairro].join(" ")).includes(q)));
  }
  const fnVisao = (t, k) => (TELAS[t].visoes.find(v => v[0] === k) || TELAS[t].visoes[0])[2];

  function etiquetas(t) {
    const s = est(t), e = [];
    s.condo.forEach(v => e.push(["condo", v, "Condomínio", v]));
    s.tec.forEach(v => e.push(["tec", v, "Técnico", v]));
    s.bairro.forEach(v => e.push(["bairro", v, "Bairro", v]));
    if (s.periodo) e.push(["periodo", "", TELAS[t].periodoRot || "Período", rotPeriodo(s)]);
    if (s.vmin !== "" || s.vmax !== "") e.push(["valor", "", "Valor", (s.vmin !== "" ? brl(+s.vmin) : "…") + " a " + (s.vmax !== "" ? brl(+s.vmax) : "…")]);
    return e;
  }

  // ===== desenho =====
  const raiz = document.getElementById("fpRaiz");
  function desenhar() {
    const c = TELAS[tela], s = est(tela);
    const base = semVisao(tela);
    const lista = base.filter(fnVisao(tela, s.visao));
    const cont = k => base.filter(fnVisao(tela, k)).length;
    const fora = c.visoes.slice(0, VIS_FORA), dentro = c.visoes.slice(VIS_FORA);
    const naMais = dentro.find(v => v[0] === s.visao);
    const etq = etiquetas(tela);
    const nFiltros = etq.length;

    const chip = v => '<button type="button" class="ls-chip' + (s.visao === v[0] ? " is-on" : "") + '" data-fp-v="' + v[0] + '" aria-pressed="' + (s.visao === v[0]) + '">' +
      (v[3] ? '<span class="ls-pt is-' + v[3] + '"></span>' : "") + esc(v[1]) + ' <span class="ls-n">' + cont(v[0]) + "</span></button>";

    raiz.innerHTML =
      '<header class="ls-cab"><div class="ls-tit"><h1>' + esc(c.titulo) + '</h1><p class="ls-frase">' + frase(base, lista) + '</p></div><span class="ls-esp"></span>' +
      '<div class="ls-cab-acoes"><button type="button" class="ls-bt is-pri">' + ico("plus") + "Novo</button></div></header>" +
      '<div class="ls-placa fp-placa">' +
        '<div class="ls-barra fp-barra">' +
          '<div class="ls-chips" role="group" aria-label="Situação">' + fora.map(chip).join("") +
            (dentro.length ? '<div class="fp-ancora"><button type="button" class="ls-chip fp-mais' + (naMais ? " is-on" : "") + '" data-fp-abrir="mais" aria-expanded="' + (aberto === "mais") + '">' +
              (naMais ? esc(naMais[1]) + ' <span class="ls-n">' + cont(naMais[0]) + "</span>" : "Mais") + ico("chevron-down") + "</button>" +
              (aberto === "mais" ? '<div class="fp-pop fp-pop-mais" role="menu">' + dentro.map(v =>
                '<button type="button" role="menuitemradio" aria-checked="' + (s.visao === v[0]) + '" class="fp-op' + (s.visao === v[0] ? " is-on" : "") + '" data-fp-v="' + v[0] + '">' +
                (v[3] ? '<span class="ls-pt is-' + v[3] + '"></span>' : '<span class="ls-pt is-cz"></span>') + "<span>" + esc(v[1]) + '</span><span class="ls-n">' + cont(v[0]) + "</span></button>").join("") + "</div>" : "") +
            "</div>" : "") +
          "</div>" +
          '<span class="ls-esp"></span>' +
          '<div class="fp-ancora"><button type="button" class="ls-bt fp-bt-filtros' + (nFiltros ? " is-ativo" : "") + '" data-fp-abrir="filtros" aria-expanded="' + (aberto === "filtros") + '">' + ico("sliders-horizontal") + "Filtros" + (nFiltros ? '<span class="fp-badge">' + nFiltros + "</span>" : "") + "</button>" +
            (aberto === "filtros" ? painelFiltros(c, s) : "") + "</div>" +
          '<label class="ls-busca">' + ico("search") + '<input type="search" id="fpBusca" placeholder="' + esc(c.busca) + '" value="' + esc(s.busca) + '" aria-label="Buscar"></label>' +
          '<button type="button" class="ls-bt" title="Exporta o que está filtrado">' + ico("download") + "Exportar</button>" +
        "</div>" +
        (etq.length || s.busca ? '<div class="fp-etqs">' +
          etq.map(e => '<span class="fp-etq"><span class="fp-etq-r">' + esc(e[2]) + ':</span> ' + esc(e[3]) + '<button type="button" aria-label="Tirar ' + esc(e[2] + " " + e[3]) + '" data-fp-tirar="' + e[0] + '" data-fp-val="' + esc(e[1]) + '">' + ico("x") + "</button></span>").join("") +
          (s.busca ? '<span class="fp-etq is-busca"><span class="fp-etq-r">Busca:</span> “' + esc(s.busca) + '”<button type="button" aria-label="Tirar a busca" data-fp-tirar="busca">' + ico("x") + "</button></span>" : "") +
          '<button type="button" class="fp-limpar" data-fp-limpar>Limpar tudo</button>' +
          '<span class="ls-esp"></span><span class="fp-total"><b>' + lista.length + "</b> de " + c.dados.length + "</span></div>" : "") +
        '<div class="ls-rolagem">' + tabela(c, lista) + "</div>" +
      "</div>";

    window.lucide?.createIcons?.({ root: raiz });
    const b = document.getElementById("fpBusca");
    if (focoBusca) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); focoBusca = false; }
    const bc = document.getElementById("fpCondoQ");
    if (bc && focoCondo) { bc.focus(); bc.setSelectionRange(bc.value.length, bc.value.length); focoCondo = false; }
  }
  let focoBusca = false, focoCondo = false;

  function frase(base, lista) {
    const s = est(tela);
    if (!etiquetas(tela).length && !s.busca) return "Mostrando <b>" + lista.length + "</b> nesta situação.";
    return "<b>" + lista.length + "</b> com os filtros ligados.";
  }

  function tabela(c, lista) {
    if (!lista.length) return '<div class="fp-vazio">' + ico("search-x") + "<b>Nada com esses filtros.</b><span>Tire uma etiqueta ou limpe tudo para ver de novo.</span>" +
      '<button type="button" class="ls-bt" data-fp-limpar>Limpar filtros</button></div>';
    return '<table class="ls-tab"><thead><tr>' + c.colunas.map(k => "<th" + (k[2] ? ' class="' + k[2] + '"' : "") + ">" + k[0] + "</th>").join("") + "</tr></thead><tbody>" +
      lista.slice(0, 60).map(x => "<tr>" + c.colunas.map(k => "<td" + (k[2] ? ' class="' + k[2] + '"' : "") + ">" + k[1](x) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
  }

  function painelFiltros(c, s) {
    const caixa = (campo, v) => '<label class="fp-cx"><input type="checkbox" data-fp-cx="' + campo + '" value="' + esc(v) + '"' + (s[campo].includes(v) ? " checked" : "") + "><span>" + esc(v) + "</span></label>";
    const unicos = campo => [...new Set(c.dados.map(x => x[campo] || (campo === "tec" ? "(ninguém)" : "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const blocos = [];
    if (c.filtros.includes("condo")) {
      const q = norm(buscaCondo);
      const todos = unicos("condo");
      const vis = todos.filter(v => !q || norm(v).includes(q));
      // marcados sempre no topo, para não sumirem quando a busca muda
      const ord = s.condo.filter(v => vis.includes(v)).concat(vis.filter(v => !s.condo.includes(v)));
      blocos.push('<section class="fp-bloco"><h3>Condomínio' + (s.condo.length ? ' <span class="fp-qt">' + s.condo.length + "</span>" : "") + "</h3>" +
        '<label class="fp-mini-busca">' + ico("search") + '<input type="search" id="fpCondoQ" placeholder="Procurar condomínio" value="' + esc(buscaCondo) + '"></label>' +
        '<div class="fp-lista-cx">' + (ord.length ? ord.map(v => caixa("condo", v)).join("") : '<span class="ls-mudo fp-nada">Nenhum com esse nome.</span>') + "</div></section>");
    }
    if (c.filtros.includes("tec")) blocos.push('<section class="fp-bloco"><h3>' + (tela === "prev" ? "Responsável" : "Técnico") + "</h3><div class=\"fp-lista-cx is-curta\">" + unicos("tec").map(v => caixa("tec", v)).join("") + "</div></section>");
    if (c.filtros.includes("bairro")) blocos.push('<section class="fp-bloco"><h3>Bairro</h3><div class="fp-lista-cx is-curta">' + unicos("bairro").map(v => caixa("bairro", v)).join("") + "</div></section>");
    if (c.filtros.includes("periodo")) blocos.push('<section class="fp-bloco"><h3>' + esc(c.periodoRot) + ' em</h3><div class="fp-seg">' +
      PERIODOS.map(p => '<button type="button" data-fp-per="' + p[0] + '" class="' + (s.periodo === p[0] ? "is-on" : "") + '">' + p[1] + "</button>").join("") + "</div>" +
      (s.periodo === "custom" ? '<div class="fp-datas"><label>De<input type="date" data-fp-data="de" value="' + s.de + '"></label><label>Até<input type="date" data-fp-data="ate" value="' + s.ate + '"></label></div>' : "") + "</section>");
    if (c.filtros.includes("valor")) blocos.push('<section class="fp-bloco"><h3>Valor</h3><div class="fp-datas"><label>De R$<input type="number" min="0" step="100" inputmode="numeric" data-fp-valor="vmin" value="' + s.vmin + '" placeholder="0"></label><label>Até R$<input type="number" min="0" step="100" inputmode="numeric" data-fp-valor="vmax" value="' + s.vmax + '" placeholder="sem limite"></label></div></section>');

    const n = semVisao(tela).filter(fnVisao(tela, s.visao)).length;
    return '<div class="fp-pop fp-pop-filtros" role="dialog" aria-label="Filtros"><div class="fp-pop-cab"><b>Filtros</b><span class="ls-esp"></span><button type="button" class="ls-ib" data-fp-fechar aria-label="Fechar">' + ico("x") + "</button></div>" +
      '<div class="fp-pop-corpo">' + blocos.join("") + "</div>" +
      '<div class="fp-pop-pe"><button type="button" class="ls-bt is-ghost" data-fp-limpar>Limpar tudo</button><span class="ls-esp"></span><button type="button" class="ls-bt is-pri" data-fp-fechar>Ver ' + n + "</button></div></div>";
  }

  // ===== eventos =====
  function mudou() { guardar(tela); desenhar(); }

  document.addEventListener("click", e => {
    const t = e.target;
    let el;
    if ((el = t.closest("[data-fp-tela]"))) {
      tela = el.dataset.fpTela; sessionStorage.setItem("fp:tela", tela); sessionStorage.removeItem(LS + tela); delete estados[tela]; aberto = null; buscaCondo = "";
      document.querySelectorAll("[data-fp-tela]").forEach(b => { b.classList.toggle("is-on", b === el); b.setAttribute("aria-selected", b === el); });
      return desenhar();
    }
    const s = est(tela);
    if ((el = t.closest("[data-fp-v]"))) { s.visao = el.dataset.fpV; aberto = null; return mudou(); }
    if ((el = t.closest("[data-fp-abrir]"))) { aberto = aberto === el.dataset.fpAbrir ? null : el.dataset.fpAbrir; buscaCondo = ""; return desenhar(); }
    if (t.closest("[data-fp-fechar]")) { aberto = null; return desenhar(); }
    if ((el = t.closest("[data-fp-per]"))) { s.periodo = s.periodo === el.dataset.fpPer ? null : el.dataset.fpPer; return mudou(); }
    if ((el = t.closest("[data-fp-tirar]"))) {
      const k = el.dataset.fpTirar, v = el.dataset.fpVal;
      if (k === "busca") s.busca = "";
      else if (k === "periodo") { s.periodo = null; s.de = s.ate = ""; }
      else if (k === "valor") s.vmin = s.vmax = "";
      else s[k] = s[k].filter(x => x !== v);
      return mudou();
    }
    if (t.closest("[data-fp-limpar]")) { const v = s.visao; estados[tela] = Object.assign(vazio(), { visao: v }); buscaCondo = ""; return mudou(); }
    // clique fora fecha o pop
    if (aberto && !t.closest(".fp-ancora")) { aberto = null; desenhar(); }
  });

  document.addEventListener("change", e => {
    const t = e.target, s = est(tela);
    if (t.dataset.fpCx) { const k = t.dataset.fpCx; s[k] = t.checked ? s[k].concat(t.value) : s[k].filter(x => x !== t.value); return mudou(); }
    if (t.dataset.fpData) { s[t.dataset.fpData] = t.value; return mudou(); }
    if (t.dataset.fpValor) { s[t.dataset.fpValor] = t.value; return mudou(); }
  });

  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "fpBusca") { est(tela).busca = t.value; focoBusca = true; return mudou(); }
    if (t.id === "fpCondoQ") { buscaCondo = t.value; focoCondo = true; return desenhar(); }
  });

  document.addEventListener("keydown", e => { if (e.key === "Escape" && aberto) { aberto = null; desenhar(); } });

  document.querySelectorAll("[data-fp-tela]").forEach(b => { b.classList.toggle("is-on", b.dataset.fpTela === tela); b.setAttribute("aria-selected", b.dataset.fpTela === tela); });
  desenhar();
})();
