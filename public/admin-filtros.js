// ============================================================
// FILTROS DAS LISTAS (07/12/2026)
// ============================================================
//
// A peça do botão "Filtros" que o molde de lista (admin-lista.js) e a fila do
// Atendimento usam. Aprovada na maquete /dev/_filtros-preview.html:
//
//   - o botão abre um painel com os campos da tela (condomínio, técnico,
//     período, valor...), escolhidos de LISTA, não digitados;
//   - cada filtro ligado vira uma etiqueta removível embaixo da barra, com
//     "Limpar tudo";
//   - aplica na hora em que marca; o "Ver N" do rodapé só fecha o painel;
//   - um condomínio por etiqueta (tira um de cada vez).
//
// ⚠️ A TELA ABRE SEMPRE LIMPA (decisão do Pedro, 07/12/2026). Nada de guardar
// filtro no navegador de um dia para o outro: abrir já num recorte escondia
// coisa sem ele perceber. O filtro vale durante a visita (abrir um item e
// voltar). Clicar no MENU zera tudo: ver aoEntrarPeloMenu, no fim do arquivo.
//
// Tipos de campo (defs):
//   { id, rot, tipo: "lista",   valor: x => texto | [textos] | null, vazio: "Sem técnico" }
//   { id, rot, tipo: "periodo", valor: x => data/ISO | null }   rot = "Aberta", "Criado"...
//   { id, rot, tipo: "faixa",   valor: x => número, moeda: true }
//
// ⚠️ NADA DE CRASE DENTRO DOS TEMPLATES (ver CLAUDE.md).

(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icones = raiz => window.lucide?.createIcons?.({ root: raiz });
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const celular = () => matchMedia("(max-width: 768px)").matches;
  const moeda = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

  const PERIODOS = [["mes", "Este mês"], ["passado", "Mês passado"], ["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"], ["datas", "Escolher datas"]];
  function intervalo(v) {
    if (!v || !v.p) return null;
    const h = new Date(), a = h.getFullYear(), m = h.getMonth();
    const dias = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
    if (v.p === "mes") return [new Date(a, m, 1), null];
    if (v.p === "passado") return [new Date(a, m - 1, 1), new Date(a, m, 1)];
    if (v.p === "30") return [dias(30), null];
    if (v.p === "90") return [dias(90), null];
    if (v.p === "datas") {
      const ini = v.de ? new Date(v.de + "T00:00:00") : null;
      const fim = v.ate ? new Date(v.ate + "T00:00:00") : null;
      if (fim) fim.setDate(fim.getDate() + 1); // "até" inclui o dia inteiro
      return ini || fim ? [ini, fim] : null;
    }
    return null;
  }
  const dataCurta = s => (s ? s.split("-").reverse().join("/") : "…");
  function rotPeriodo(v) {
    if (v.p !== "datas") return (PERIODOS.find(p => p[0] === v.p) || [])[1] || "";
    if (v.de && v.ate) return `${dataCurta(v.de)} a ${dataCurta(v.ate)}`;
    return v.de ? `desde ${dataCurta(v.de)}` : `até ${dataCurta(v.ate)}`;
  }
  const comoData = v => {
    if (v == null || v === "") return null;
    const d = v instanceof Date ? v : new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? v + "T00:00:00" : v);
    return Number.isFinite(d.getTime()) ? d : null;
  };

  const instancias = new Map();
  let popAberto = null; // { inst, el }

  function criar(cfg) {
    const id = cfg.id;
    const val = {}; // id do campo → [textos] | { p, de, ate } | { min, max }
    const def = k => cfg.defs.find(d => d.id === k);

    function vazioDe(d) {
      if (d.tipo === "lista") return [];
      if (d.tipo === "periodo") return { p: null, de: "", ate: "" };
      return { min: "", max: "" };
    }
    function zerar() { cfg.defs.forEach(d => { val[d.id] = vazioDe(d); }); fecharPop(); }
    zerar();

    const ligado = d => {
      const v = val[d.id];
      if (d.tipo === "lista") return v.length > 0;
      if (d.tipo === "periodo") return !!intervalo(v);
      return v.min !== "" || v.max !== "";
    };

    // Texto do item no campo "lista" (o que aparece na caixinha e na etiqueta).
    const textosDe = (d, x) => {
      let r = d.valor(x);
      if (!Array.isArray(r)) r = [r];
      r = r.map(t => (t == null || String(t).trim() === "" ? (d.vazio || null) : String(t).trim())).filter(Boolean);
      return r.length ? r : [];
    };

    function passa(x, ignorar) {
      for (const d of cfg.defs) {
        if (d.id === ignorar || !ligado(d)) continue;
        const v = val[d.id];
        if (d.tipo === "lista") {
          const t = textosDe(d, x);
          if (!t.some(s => v.includes(s))) return false;
        } else if (d.tipo === "periodo") {
          const iv = intervalo(v), dt = comoData(d.valor(x));
          if (!dt) return false;
          if (iv[0] && dt < iv[0]) return false;
          if (iv[1] && dt >= iv[1]) return false;
        } else {
          const n = Number(d.valor(x));
          if (!Number.isFinite(n)) return false;
          if (v.min !== "" && n < Number(v.min)) return false;
          if (v.max !== "" && n > Number(v.max)) return false;
        }
      }
      return true;
    }
    const aplicar = lista => (algum() ? lista.filter(x => passa(x)) : lista);

    // Etiquetas: uma por valor da lista (tira um de cada vez), uma por período/faixa.
    function etiquetas() {
      const e = [];
      cfg.defs.forEach(d => {
        if (!ligado(d)) return;
        const v = val[d.id];
        if (d.tipo === "lista") v.forEach(t => e.push([d.id, t, d.rot, t]));
        else if (d.tipo === "periodo") e.push([d.id, "", d.rot, rotPeriodo(v)]);
        else {
          const f = n => (d.moeda ? moeda(n) : String(n));
          const txt = v.min !== "" && v.max !== "" ? `${f(v.min)} a ${f(v.max)}` : (v.min !== "" ? `a partir de ${f(v.min)}` : `até ${f(v.max)}`);
          e.push([d.id, "", d.rot, txt]);
        }
      });
      return e;
    }
    const algum = () => cfg.defs.some(ligado);
    const quantos = () => etiquetas().length;

    // ===== html que a tela põe na barra dela =====
    function botao(cls) {
      const n = quantos();
      return `<button type="button" class="gf-bt${n ? " is-ativo" : ""}${cls ? " " + cls : ""}" data-gf-abrir="${esc(id)}" aria-haspopup="dialog" aria-expanded="${popAberto?.inst === api}">${ico("sliders-horizontal")}<span class="gf-bt-txt">Filtros</span>${n ? `<span class="gf-badge">${n}</span>` : ""}</button>`;
    }
    // A linha das etiquetas; "" quando não há filtro ligado. extra = html à direita (ex.: total).
    function linha(extra) {
      const e = etiquetas();
      if (!e.length) return "";
      return `<div class="gf-etqs" data-gf="${esc(id)}">
          ${e.map(([k, v, rot, txt]) => `<span class="gf-etq"><span class="gf-etq-r">${esc(rot)}:</span> ${esc(txt)}<button type="button" data-gf-tirar="${esc(k)}" data-gf-val="${esc(v)}" aria-label="Tirar ${esc(rot + " " + txt)}" title="Tirar">${ico("x")}</button></span>`).join("")}
          <button type="button" class="gf-limpar" data-gf-limpar>Limpar tudo</button>
          ${extra ? `<span class="gf-esp"></span>${extra}` : ""}
        </div>`;
    }

    // ===== o painel (mora no body, fora da tela: redesenhar a lista não o apaga) =====
    function opcoesLista(d) {
      const cont = new Map();
      (cfg.dados() || []).forEach(x => textosDe(d, x).forEach(t => cont.set(t, (cont.get(t) || 0) + 1)));
      val[d.id].forEach(t => { if (!cont.has(t)) cont.set(t, 0); });
      let ops = [...cont.entries()];
      if (d.ordem) ops.sort((a, b) => d.ordem.indexOf(a[0]) - d.ordem.indexOf(b[0]));
      else ops.sort((a, b) => (a[0] === d.vazio) - (b[0] === d.vazio) || a[0].localeCompare(b[0], "pt-BR", { sensitivity: "base", numeric: true }));
      // marcados primeiro: não somem lá embaixo quando a lista é longa
      return ops.filter(o => val[d.id].includes(o[0])).concat(ops.filter(o => !val[d.id].includes(o[0])));
    }
    function blocoHtml(d) {
      const v = val[d.id];
      const qt = d.tipo === "lista" && v.length ? `<span class="gf-qt">${v.length}</span>` : "";
      let corpo = "";
      if (d.tipo === "lista") {
        const ops = opcoesLista(d);
        const curta = ops.length <= 6 && !d.busca;
        const cx = ([t, n]) => `<label class="gf-cx" data-gf-txt="${esc(norm(t))}"><input type="checkbox" data-gf-cx="${esc(d.id)}" value="${esc(t)}"${v.includes(t) ? " checked" : ""}><span class="gf-cx-t">${esc(t)}</span>${curta ? "" : `<span class="gf-cx-n">${n}</span>`}</label>`;
        corpo = !ops.length ? `<p class="gf-nada">Nada para escolher ainda.</p>`
          : (ops.length > 8 || d.busca ? `<label class="gf-mini-busca">${ico("search")}<input type="search" data-gf-procurar="${esc(d.id)}" placeholder="Procurar ${esc(d.rot.toLowerCase())}" aria-label="Procurar ${esc(d.rot.toLowerCase())}"></label>` : "")
            + `<div class="gf-lista${curta ? " is-curta" : ""}" data-gf-lista="${esc(d.id)}">${ops.map(cx).join("")}<p class="gf-nada" data-gf-nenhum hidden>Nenhum com esse nome.</p></div>`;
      } else if (d.tipo === "periodo") {
        corpo = `<div class="gf-seg">${PERIODOS.map(([k, t]) => `<button type="button" data-gf-per="${esc(d.id)}" data-p="${k}" class="${v.p === k ? "is-on" : ""}" aria-pressed="${v.p === k}">${t}</button>`).join("")}</div>
          <div class="gf-par" data-gf-datas="${esc(d.id)}"${v.p === "datas" ? "" : " hidden"}>
            <label>De<input type="date" data-gf-data="${esc(d.id)}" data-k="de" value="${esc(v.de)}"></label>
            <label>Até<input type="date" data-gf-data="${esc(d.id)}" data-k="ate" value="${esc(v.ate)}"></label>
          </div>`;
      } else {
        corpo = `<div class="gf-par">
            <label>De${d.moeda ? " R$" : ""}<input type="number" min="0" step="any" inputmode="decimal" data-gf-faixa="${esc(d.id)}" data-k="min" value="${esc(v.min)}" placeholder="0"></label>
            <label>Até${d.moeda ? " R$" : ""}<input type="number" min="0" step="any" inputmode="decimal" data-gf-faixa="${esc(d.id)}" data-k="max" value="${esc(v.max)}" placeholder="sem limite"></label>
          </div>`;
      }
      return `<section class="gf-bloco"><h3>${esc(d.tipo === "periodo" ? d.rot + " em" : d.rot)}<span data-gf-qt="${esc(d.id)}">${qt}</span></h3>${corpo}</section>`;
    }
    function abrirPop() {
      fecharPop();
      const el = document.createElement("div");
      el.className = "gf-pop";
      el.dataset.gf = id;
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", "Filtros");
      el.innerHTML = `
        <div class="gf-pop-cab"><b>Filtros</b><span class="gf-esp"></span><button type="button" class="gf-ib" data-gf-fechar aria-label="Fechar">${ico("x")}</button></div>
        <div class="gf-pop-corpo">${cfg.defs.map(blocoHtml).join("")}</div>
        <div class="gf-pop-pe"><button type="button" class="gf-bt-txt-only" data-gf-limpar>Limpar tudo</button><span class="gf-esp"></span><button type="button" class="gf-ver" data-gf-fechar></button></div>`;
      document.body.appendChild(el);
      popAberto = { inst: api, el };
      refrescarPop();
      posicionar();
      icones(el);
      document.querySelectorAll(`[data-gf-abrir="${CSS.escape(id)}"]`).forEach(b => b.setAttribute("aria-expanded", "true"));
      el.querySelector("[data-gf-procurar], input, button")?.focus({ preventScroll: true });
    }
    function posicionar() {
      if (popAberto?.inst !== api) return;
      const el = popAberto.el;
      if (celular()) { el.style.left = el.style.top = el.style.maxHeight = ""; return; }
      const b = [...document.querySelectorAll(`[data-gf-abrir="${CSS.escape(id)}"]`)].find(x => x.offsetParent);
      if (!b) return fecharPop();
      const r = b.getBoundingClientRect();
      const w = el.offsetWidth || 380;
      el.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
      el.style.top = (r.bottom + 6) + "px";
      el.style.maxHeight = Math.max(260, window.innerHeight - r.bottom - 18) + "px";
    }
    // Atualiza o painel no lugar (sem redesenhar: não perde foco nem rolagem).
    function refrescarPop() {
      if (popAberto?.inst !== api) return;
      const el = popAberto.el;
      cfg.defs.forEach(d => {
        const v = val[d.id];
        const q = el.querySelector(`[data-gf-qt="${CSS.escape(d.id)}"]`);
        if (q) q.innerHTML = d.tipo === "lista" && v.length ? `<span class="gf-qt">${v.length}</span>` : "";
        if (d.tipo === "lista") el.querySelectorAll(`[data-gf-cx="${CSS.escape(d.id)}"]`).forEach(i => { i.checked = v.includes(i.value); });
        if (d.tipo === "periodo") {
          el.querySelectorAll(`[data-gf-per="${CSS.escape(d.id)}"]`).forEach(b => { b.classList.toggle("is-on", b.dataset.p === v.p); b.setAttribute("aria-pressed", b.dataset.p === v.p); });
          const ds = el.querySelector(`[data-gf-datas="${CSS.escape(d.id)}"]`);
          if (ds) ds.hidden = v.p !== "datas";
          el.querySelectorAll(`[data-gf-data="${CSS.escape(d.id)}"]`).forEach(i => { if (document.activeElement !== i) i.value = v[i.dataset.k] || ""; });
        }
        if (d.tipo === "faixa") el.querySelectorAll(`[data-gf-faixa="${CSS.escape(d.id)}"]`).forEach(i => { if (document.activeElement !== i) i.value = v[i.dataset.k]; });
      });
      const ver = el.querySelector(".gf-ver");
      if (ver) { const n = cfg.contar ? cfg.contar() : null; ver.textContent = n == null ? "Pronto" : (n === 1 ? "Ver 1" : `Ver ${n}`); }
    }
    function mudou() {
      cfg.aoMudar?.();
      refrescarPop();
      posicionar();
    }

    // ===== ações (chamadas pelos ouvintes globais lá embaixo) =====
    function tirar(k, v) {
      const d = def(k);
      if (!d) return;
      if (d.tipo === "lista") val[k] = val[k].filter(t => t !== v);
      else val[k] = vazioDe(d);
      mudou();
    }
    function limpar() { cfg.defs.forEach(d => { val[d.id] = vazioDe(d); }); cfg.aoLimparTudo?.(); mudou(); }

    const api = {
      id, cfg, val, def, aplicar, passa, botao, linha, etiquetas, algum, quantos, zerar, limpar, tirar, mudou,
      abrirPop, posicionar, refrescarPop,
    };
    instancias.set(id, api);
    return api;
  }

  function fecharPop() {
    if (!popAberto) return;
    const { inst, el } = popAberto;
    popAberto = null;
    el.remove();
    document.querySelectorAll(`[data-gf-abrir="${CSS.escape(inst.id)}"]`).forEach(b => b.setAttribute("aria-expanded", "false"));
  }

  // ===== ouvintes (uma vez, para todas as instâncias) =====
  document.addEventListener("click", e => {
    const t = e.target;
    let el;
    if ((el = t.closest?.("[data-gf-abrir]"))) {
      const inst = instancias.get(el.dataset.gfAbrir);
      if (!inst) return;
      if (popAberto?.inst === inst) fecharPop(); else inst.abrirPop();
      return;
    }
    const dono = t.closest?.("[data-gf]");
    const inst = dono && instancias.get(dono.dataset.gf);
    if (inst) {
      if ((el = t.closest("[data-gf-tirar]"))) { inst.tirar(el.dataset.gfTirar, el.dataset.gfVal); return; }
      if (t.closest("[data-gf-limpar]")) { inst.limpar(); return; }
      if (t.closest("[data-gf-fechar]")) { fecharPop(); return; }
      if ((el = t.closest("[data-gf-per]"))) {
        const v = inst.val[el.dataset.gfPer];
        v.p = v.p === el.dataset.p ? null : el.dataset.p;
        // "Escolher datas" sem data nenhuma ainda não filtra: só abre os campos.
        inst.mudou();
        if (v.p === "datas") popAberto?.el.querySelector(`[data-gf-data="${CSS.escape(el.dataset.gfPer)}"][data-k="de"]`)?.focus();
        return;
      }
      return;
    }
    // clique fora fecha
    if (popAberto && !popAberto.el.contains(t)) fecharPop();
  });
  document.addEventListener("change", e => {
    const t = e.target;
    const dono = t.closest?.("[data-gf]");
    const inst = dono && instancias.get(dono.dataset.gf);
    if (!inst) return;
    if (t.dataset.gfCx) {
      const k = t.dataset.gfCx, v = inst.val[k];
      inst.val[k] = t.checked ? (v.includes(t.value) ? v : v.concat(t.value)) : v.filter(x => x !== t.value);
      inst.mudou();
    } else if (t.dataset.gfData) {
      inst.val[t.dataset.gfData][t.dataset.k] = t.value || "";
      inst.mudou();
    } else if (t.dataset.gfFaixa) {
      const n = t.value === "" ? "" : Number(t.value);
      inst.val[t.dataset.gfFaixa][t.dataset.k] = Number.isFinite(n) ? n : "";
      inst.mudou();
    }
  });
  // Procurar dentro da lista de opções: só esconde, não redesenha.
  document.addEventListener("input", e => {
    const t = e.target;
    if (!t.dataset?.gfProcurar || !popAberto) return;
    const q = norm(t.value.trim());
    const lista = popAberto.el.querySelector(`[data-gf-lista="${CSS.escape(t.dataset.gfProcurar)}"]`);
    if (!lista) return;
    let n = 0;
    lista.querySelectorAll(".gf-cx").forEach(l => {
      const ok = !q || l.dataset.gfTxt.includes(q) || l.querySelector("input").checked;
      l.hidden = !ok;
      if (ok) n++;
    });
    const nada = lista.querySelector("[data-gf-nenhum]");
    if (nada) nada.hidden = n > 0;
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && popAberto) { e.stopPropagation(); fecharPop(); }
  }, true);
  window.addEventListener("resize", () => popAberto?.inst.posicionar());
  document.addEventListener("scroll", e => {
    if (popAberto && !popAberto.el.contains(e.target)) popAberto.inst.posicionar();
  }, true);

  // ===== entrar pelo menu = tela limpa =====
  // O clique no menu (lateral, subabas do topo, barra do celular) zera TODA
  // tela registrada, antes de o menu trocar de tela (fase de captura). Atalho
  // que leva a uma visão (um card do Hoje, "Ver o erro" do Financeiro) não é
  // menu e continua levando para onde aponta.
  const zeradores = [];
  const MENU = ".gb-sb [data-grupo], .gb-sb [data-sb-secao], #navSub [data-sub], .mob-nav-item, .nav-item[data-section]";
  document.addEventListener("click", e => {
    if (!e.target.closest?.(MENU)) return;
    fecharPop();
    zeradores.forEach(f => { try { f(); } catch (_) { /* uma tela com defeito não segura as outras */ } });
  }, true);
  const aoEntrarPeloMenu = f => zeradores.push(f);

  window.GBFiltros = { criar, fecharPop, aoEntrarPeloMenu };
})();
