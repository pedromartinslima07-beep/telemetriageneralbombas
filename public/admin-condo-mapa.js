// ============================================================
// CONDOMÍNIOS NO MAPA — a visão da carteira (10/12/2026)
// ============================================================
//
// "Lista | Mapa" no topo da tela Condomínios (#/cadastros). Decidido pelo
// Pedro em 09–10/12/2026 a partir da maquete /dev/_carteira-mapa-preview.html:
// o mapa responde "como está a minha carteira", e por isso saiu do
// Monitoramento (que ficou só com a água ao vivo).
//
// ⚠️ NENHUMA REGRA NOVA. O que "pede ação" num prédio é a fila da Hoje
// (_icFila, admin-carteira.js) agrupada por condomínio, mais a preventiva
// atrasada na régua da lista (GBCondo.prev, admin-condo-lista.js). Os botões
// de ação da ficha usam os mesmos data-ic-* da Hoje e abrem as mesmas telas.
//
// O fundo é vetorial: MapLibre + OpenFreeMap (positron repintado em
// estiloNosso). Se ele não carregar, a tela cai sozinha no Esri/Leaflet de
// sempre — o OpenFreeMap vive de doação, o mesmo tipo de risco que tirou o
// OpenStreetMap do ar em 11/09/2026 (ver docs/modulos/mapa-geocoding.md).

(function () {
  "use strict";
  if (!window.GBCondo) return;
  const G = window.GBCondo;

  const st = { modo: "lista", sel: null, quente: null, filtro: "todos", busca: "", tec: true, motor: null, enquadrado: false };
  try { if (localStorage.getItem("gb_cli_modo") === "mapa") st.modo = "mapa"; } catch (_) {}
  const marcas = new Map();   // condominio_id → { el(), z(n) }
  let mapa = null, motor = null, montado = false;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const ico = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icones = (r) => window.lucide?.createIcons?.(r ? { root: r } : undefined);
  const raiz = () => document.getElementById("cliMapaRoot");
  const ativa = () => document.querySelector('.section[data-section="cadastros"]')?.classList.contains("is-active");
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // ===== dados =====
  const condos = () => (typeof _condominios !== "undefined" && Array.isArray(_condominios) ? _condominios : []).filter(c => c.ativo !== false);
  // A coordenada do cadastro; sem ela, a que veio no status da telemetria.
  function coord(c) {
    let la = Number(c.lat), lo = Number(c.lng);
    if (c.lat == null || !Number.isFinite(la) || !Number.isFinite(lo)) {
      const g = (typeof _statusData !== "undefined" && Array.isArray(_statusData) ? _statusData : []).find(x => Number(x.condominio?.id) === Number(c.id));
      la = Number(g?.condominio?.lat); lo = Number(g?.condominio?.lng);
      if (g?.condominio?.lat == null || !Number.isFinite(la) || !Number.isFinite(lo)) return null;
    }
    return [la, lo];
  }

  // condominio_id → [{ g: "ri"|"at", ic, t, m, acao, attr }]
  function pendencias() {
    const por = new Map();
    const add = (id, p) => { const k = Number(id); if (!k) return; if (!por.has(k)) por.set(k, []); por.get(k).push(p); };
    let fila = [];
    try { fila = typeof _icFila === "function" ? _icFila() : []; } catch (e) { console.warn("[mapa] fila da Hoje:", e); }
    for (const it of fila) add(it.condo, { g: it.cor === "ri" ? "ri" : "at", ic: it.ic, t: it.t, m: it.m, acao: it.acao, attr: it.attr });
    for (const c of condos()) {
      const p = G.prev(c);
      if (p && p.txt === "atrasada") add(c.id, { g: "at", ic: "repeat", t: "Preventiva atrasada", m: p.sub || "", acao: "Ver preventivas", attr: 'data-cm-ir="planos"' });
    }
    for (const l of por.values()) l.sort((a, b) => (a.g === "ri" ? 0 : 1) - (b.g === "ri" ? 0 : 1));
    return por;
  }

  let _cache = null;
  function dados() {
    const pend = pendencias();
    _cache = condos().map(c => {
      const p = pend.get(Number(c.id)) || [];
      const ct = G.contrato(c);
      const est = p.some(x => x.g === "ri") ? "ri" : p.length ? "at" : ct ? "ok" : "av";
      return { id: Number(c.id), c, nome: G.nome(c), local: G.local(c), ll: coord(c), pend: p, ct, est };
    });
    return _cache;
  }
  const ORD = { ri: 0, at: 1, ok: 2, av: 3 };
  const ordem = (a, b) => (ORD[a.est] - ORD[b.est]) || (b.pend.length - a.pend.length) || a.nome.localeCompare(b.nome, "pt-BR");
  function filtrados(d) {
    const q = norm(st.busca.trim());
    return d.filter(x => {
      if (q && !norm(`${x.nome} ${x.c.nome || ""} ${x.c.bairro || ""} ${x.c.cidade || ""}`).includes(q)) return false;
      if (st.filtro === "acao") return x.est === "ri" || x.est === "at";
      if (st.filtro === "semct") return !x.ct;
      return true;
    });
  }
  const acao = (x) => x.est === "ri" || x.est === "at";

  // ===== pino gota (escolhido pelo Pedro em 10/12/2026) =====
  const COR = { ri: "#d23a2c", at: "#fbb329", ok: "#0d2775", av: "#ffffff" };
  const TINTA = { ri: "#ffffff", at: "#030a26", ok: "#ffffff", av: "#0d2775" };
  const PREDIO = "M8 3h8a1 1 0 0 1 1 1v18H7V4a1 1 0 0 1 1-1zM3 10h4v12H2V11a1 1 0 0 1 1-1zM17 13h4a1 1 0 0 1 1 1v8h-5z";
  const JANELAS = "M9.5 6h1.6v1.8H9.5zM12.9 6h1.6v1.8h-1.6zM9.5 10h1.6v1.8H9.5zM12.9 10h1.6v1.8h-1.6zM9.5 14h1.6v1.8H9.5zM12.9 14h1.6v1.8h-1.6zM10.8 18.5h2.4V22h-2.4z";
  function gota(est, w) {
    const h = Math.round(w * 1.3), cor = COR[est];
    const borda = est === "av" ? 'stroke="#0d2775" stroke-width="2.4"' : 'stroke="#fff" stroke-width="2"';
    return `<svg class="cm-svg" width="${w}" height="${h}" viewBox="0 0 28 36" aria-hidden="true">
      <path d="M14 34.5S25 22.6 25 13.6A11 11 0 0 0 3 13.6C3 22.6 14 34.5 14 34.5z" fill="${cor}" ${borda}/>
      <g transform="translate(7.6 6.6) scale(.53)"><path d="${PREDIO}" fill="${TINTA[est]}"/><path d="${JANELAS}" fill="${cor}"/></g></svg>`;
  }
  const badge = (x) => (acao(x) && x.pend.length > 1 ? `<b class="cm-badge">${x.pend.length}</b>` : "");
  function pinoHtml(x, sel = st.sel === x.id) {
    const g = acao(x), w = g ? 30 : 18, h = Math.round(w * 1.3);
    return [`<span class="cm-pin ${g ? "" : "is-pq"}${sel ? " is-sel" : ""}" style="width:${w}px;height:${h}px">${gota(x.est, w)}${badge(x)}<span class="cm-pin-nome">${esc(x.nome)}</span></span>`, w, h, [w / 2, h]];
  }

  // ===== motores: MapLibre (novo) e Leaflet (reserva) =====
  const Z = { ri: 900, at: 600, ok: 0, av: -100 };
  const largo = () => (document.getElementById("cmMapa")?.clientWidth || 0) > 560;

  const motorNovo = {
    nome: "novo", marcas: [], tecs: [],
    async criar(el) {
      await carregarMapLibre();
      maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
      const r = await fetch("https://tiles.openfreemap.org/styles/positron");
      if (!r.ok) throw new Error("estilo " + r.status);
      const estilo = estiloNosso(await r.json());
      mapa = new maplibregl.Map({
        container: el, style: estilo, center: [-46.64, -23.57], zoom: 10.6, maxZoom: 18.5, minZoom: 6,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      });
      mapa.touchZoomRotate.disableRotation();
      mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      mapa.on("zoom", perto);
      mapa.on("moveend", () => requestAnimationFrame(rotulos));
      // Sem "load" em 12 s (rede presa): trata como falha e cai na reserva.
      await new Promise((ok, falha) => {
        const t = setTimeout(() => falha(new Error("mapa novo não carregou em 12 s")), 12000);
        mapa.once("load", () => { clearTimeout(t); ok(); });
        mapa.once("error", (e) => { if (!mapa.loaded()) { clearTimeout(t); falha(e?.error || new Error("erro no mapa novo")); } });
      });
    },
    zoom: () => mapa.getZoom(),
    destruir() { this.marcas = []; this.tecs = []; try { mapa.remove(); } catch (_) {} mapa = null; },
    redimensionar() { mapa?.resize(); },
    limpar() { this.marcas.forEach(m => m.remove()); this.marcas = []; },
    pino(x, html, w, h, ancora, z) {
      const el = document.createElement("div");
      el.className = "cm-ml-mk";
      el.innerHTML = html;
      el.title = x.nome;
      el.style.width = w + "px"; el.style.height = h + "px"; el.style.zIndex = String(1000 + z);
      el.addEventListener("click", (e) => { e.stopPropagation(); escolher(x.id, false); });
      el.addEventListener("mouseenter", () => acender(x.id, true));
      el.addEventListener("mouseleave", () => acender(x.id, false));
      this.marcas.push(new maplibregl.Marker({ element: el, anchor: "top-left", offset: [-ancora[0], -ancora[1]] }).setLngLat([x.ll[1], x.ll[0]]).addTo(mapa));
      return { el: () => el, z: (n) => { el.style.zIndex = String(1000 + n); } };
    },
    enquadrar(pts) {
      const b = new maplibregl.LngLatBounds();
      pts.forEach(([la, lo]) => b.extend([lo, la]));
      mapa.fitBounds(b, { padding: largo() ? { top: 60, left: 50, bottom: 60, right: 60 } : 24, maxZoom: 14, duration: 0 });
    },
    voar(x) { mapa.flyTo({ center: [x.ll[1], x.ll[0]], zoom: Math.max(mapa.getZoom(), 14), offset: largo() ? [-190, 0] : [0, -120], duration: 700, essential: true }); },
    tecnicos(lista) {
      this.tecs.forEach(m => m.remove()); this.tecs = [];
      for (const t of lista) {
        const el = document.createElement("div");
        el.className = "cm-ml-mk"; el.style.zIndex = "3000";
        el.innerHTML = tecHtml(t);
        this.tecs.push(new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([t.lng, t.lat]).addTo(mapa));
      }
    },
  };

  const motorAtual = {
    nome: "atual", camada: null, camTec: null,
    async criar(el) {
      mapa = L.map(el, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 }).setView([-23.57, -46.64], 11);
      L.tileLayer("https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "© Esri · © OpenStreetMap", className: "cm-esri", keepBuffer: 4 }).addTo(mapa);
      this.camada = L.layerGroup().addTo(mapa);
      this.camTec = L.layerGroup().addTo(mapa);
      mapa.on("zoomend", perto);
      mapa.on("moveend zoomend", () => requestAnimationFrame(rotulos));
    },
    zoom: () => mapa.getZoom(),
    destruir() { try { mapa.remove(); } catch (_) {} mapa = null; },
    redimensionar() { mapa?.invalidateSize(); },
    limpar() { this.camada.clearLayers(); },
    pino(x, html, w, h, ancora, z) {
      const m = L.marker(x.ll, { icon: L.divIcon({ className: "", html, iconSize: [w, h], iconAnchor: ancora }), keyboard: true, title: x.nome, zIndexOffset: z }).addTo(this.camada);
      m.on("click", () => escolher(x.id, false));
      m.on("mouseover", () => acender(x.id, true));
      m.on("mouseout", () => acender(x.id, false));
      return { el: () => m.getElement(), z: (n) => m.setZIndexOffset(n) };
    },
    enquadrar(pts) { mapa.fitBounds(pts, largo() ? { paddingTopLeft: [50, 60], paddingBottomRight: [60, 60], maxZoom: 14 } : { padding: [24, 24], maxZoom: 14 }); },
    voar(x) {
      const z = Math.max(mapa.getZoom(), 14);
      const pt = mapa.project(x.ll, z).add(largo() ? [190, 0] : [0, 120]);
      mapa.flyTo(mapa.unproject(pt, z), z, { duration: 0.6 });
    },
    tecnicos(lista) {
      this.camTec.clearLayers();
      for (const t of lista) L.marker([t.lat, t.lng], { icon: L.divIcon({ className: "", html: tecHtml(t), iconSize: [26, 26], iconAnchor: [13, 13] }), zIndexOffset: 1000 }).addTo(this.camTec);
    },
  };

  // O MapLibre (~950 KB) só desce quando alguém abre o mapa, não no boot do admin.
  let _mlCarregando = null;
  function carregarMapLibre() {
    if (typeof maplibregl !== "undefined") return Promise.resolve();
    if (_mlCarregando) return _mlCarregando;
    _mlCarregando = new Promise((ok, falha) => {
      if (!document.querySelector('link[data-maplibre]')) {
        const l = document.createElement("link");
        l.rel = "stylesheet"; l.href = "/static/maplibre-gl.css?v=1"; l.dataset.maplibre = "1";
        document.head.appendChild(l);
      }
      const s = document.createElement("script");
      s.src = "/static/maplibre-gl.js?v=1";
      s.onload = () => ok();
      s.onerror = () => { _mlCarregando = null; falha(new Error("não baixou o maplibre-gl.js")); };
      document.head.appendChild(s);
    });
    return _mlCarregando;
  }

  // O positron do OpenFreeMap com a paleta do admin: o fundo some, água e
  // ruas ficam de referência, e cor forte só nos nossos pinos.
  function estiloNosso(s) {
    const P = { fundo: "#eef0f4", quadra: "#e7eaf0", agua: "#c8d4e6", parque: "#e1e7e2", predio: "#dfe3ea",
      rua: "#ffffff", ruaBorda: "#d7dce5", via: "#ffffff", viaBorda: "#c9d0dc", texto: "#6b7799", halo: "#f3f5f9" };
    const fora = /shield|aeroway|airport|railway|path|ice_shelf|glacier|boundary_disputed|waterway_line_label|pier|label_country|label_state/;
    s.layers = s.layers.filter(l => !fora.test(l.id));
    for (const l of s.layers) {
      const p = l.paint = l.paint || {};
      const id = l.id;
      if (id === "background") p["background-color"] = P.fundo;
      else if (id === "water") p["fill-color"] = P.agua;
      else if (id === "waterway") p["line-color"] = P.agua;
      else if (id === "park" || id === "landcover_wood") { p["fill-color"] = P.parque; p["fill-opacity"] = 0.9; }
      else if (id === "landuse_residential") { p["fill-color"] = P.quadra; p["fill-opacity"] = 0.7; }
      else if (id === "building") { p["fill-color"] = P.predio; p["fill-outline-color"] = "#d3d8e1"; }
      else if (/casing/.test(id)) p["line-color"] = /motorway/.test(id) ? P.viaBorda : P.ruaBorda;
      else if (/motorway_(inner|subtle)|bridge_inner/.test(id)) p["line-color"] = P.via;
      else if (/highway_(minor|major)/.test(id)) p["line-color"] = P.rua;
      else if (/boundary/.test(id)) p["line-color"] = "#b9c1d0";
      if (l.type === "symbol") {
        // Nome de cidade e bairro é referência: claro e pequeno, para não
        // disputar com o nome dos condomínios.
        const forte = /label_city|label_town/.test(id);
        p["text-color"] = forte ? "#7c87a6" : P.texto;
        p["text-halo-color"] = P.halo;
        p["text-halo-width"] = 1.4;
        if (l.layout && l.layout["text-font"]) l.layout["text-font"] = [forte ? "Noto Sans Bold" : "Noto Sans Regular"];
        if (forte && l.layout) l.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 8, 11, 12, 13, 15, 14];
      }
    }
    return s;
  }

  // A Hoje (admin-hoje.js, 10/12/2026) usa o mesmo fundo e o mesmo pino.
  // A Hoje desenha o mesmo mapa com estas peças: mesmo estado, mesmo pino,
  // mesma legenda. Pedro: "exatamente igual ao de Condomínios" (10/12/2026).
  const legendaHtml = () => `<span>${gota("ok", 12)}Em dia</span><span>${gota("av", 12)}Sem contrato</span><span>${gota("at", 14)}Atenção</span><span>${gota("ri", 14)}Urgente</span>`;
  window.GBMapaBase = { carregarMapLibre, estiloNosso, gota, dados, ordem, pinoHtml, tecHtml, tecLista, legendaHtml, miolo, rotulos, Z };

  // ===== técnicos (o GPS do app; _tecLocs vem do polling do Atendimento) =====
  function tecLista() {
    const l = typeof _tecLocs !== "undefined" && Array.isArray(_tecLocs) ? _tecLocs : [];
    return l.map(t => ({ ...t, lat: Number(t.lat), lng: Number(t.lng) })).filter(t => Number.isFinite(t.lat) && Number.isFinite(t.lng));
  }
  function tecHtml(t) {
    const nome = t.nome || "Técnico";
    const ini = nome.split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase();
    const visto = t.capturada_em && typeof _icHa === "function" ? " · visto " + _icHa(t.capturada_em) : "";
    return `<span class="cm-tec-w"><span class="cm-tec">${esc(ini)}</span><span class="cm-tec-dica">${esc(nome)}${esc(visto)}</span></span>`;
  }

  // ===== tela =====
  function seletorModo() {
    return `<div class="cm-modo" role="group" aria-label="Modo de ver">
      <button type="button" data-cli-modo="lista" class="${st.modo === "lista" ? "on" : ""}" aria-pressed="${st.modo === "lista"}">${ico("list")}Lista</button>
      <button type="button" data-cli-modo="mapa" class="${st.modo === "mapa" ? "on" : ""}" aria-pressed="${st.modo === "mapa"}">${ico("map")}Mapa</button></div>`;
  }
  // A lista (admin-condo-lista.js) põe o mesmo seletor no cabeçalho dela.
  window.GBCondoMapa = { seletorModo };

  function montar() {
    const r = raiz();
    if (!r) return;
    const gestao = typeof _isOperador === "undefined" || !_isOperador;
    r.innerHTML = `
      <header class="ls-cab">
        <div class="ls-tit"><h1>Condomínios</h1><p class="ls-frase" id="cmFrase"></p></div>
        <span class="ls-esp"></span>
        <div class="ls-cab-acoes">${seletorModo()}${gestao ? `<button type="button" class="ls-bt is-pri viewer-only-hide" data-cm-novo>${ico("plus")}Novo condomínio</button>` : ""}</div>
      </header>
      <div class="cm">
        <aside class="cm-lado" aria-label="Condomínios">
          <div class="cm-ctl">
            <label class="ls-busca cm-busca">${ico("search")}<input type="search" id="cmBusca" placeholder="Nome, bairro ou cidade" aria-label="Buscar por nome, bairro ou cidade" value="${esc(st.busca)}"></label>
            <div class="cm-filtros" role="group" aria-label="Mostrar" id="cmFiltros"></div>
          </div>
          <div class="cm-lista" id="cmLista"></div>
        </aside>
        <div class="cm-mapa-wrap">
          <div id="cmMapa" class="cm-mapa" role="region" aria-label="Mapa dos condomínios"></div>
          <div class="cm-camadas">
            <button type="button" class="cm-chip" id="cmTec" aria-pressed="${st.tec}">${ico("hard-hat")}Técnicos</button>
            <button type="button" class="cm-chip" id="cmTudo" title="Enquadrar a carteira toda">${ico("maximize")}Carteira toda</button>
          </div>
          <div class="cm-leg" aria-label="Legenda">${legendaHtml()}</div>
          <section class="cm-ficha" id="cmFicha" hidden aria-live="polite"></section>
        </div>
      </div>`;
    montado = true;
    icones(r);
    r.querySelector("#cmBusca").addEventListener("input", (e) => { st.busca = e.target.value; desenhar({ enquadrar: false }); });
    criarMapa();
  }

  async function criarMapa() {
    const el = document.getElementById("cmMapa");
    if (!el) return;
    if (motor) { motor.destruir(); el.innerHTML = ""; }
    el.className = "cm-mapa is-novo";
    motor = motorNovo;
    try { await motor.criar(el); }
    catch (err) {
      console.warn("[mapa] fundo vetorial falhou, usando o Esri:", err);
      try { motor.destruir(); } catch (_) {}
      el.innerHTML = ""; el.className = "cm-mapa";
      motor = motorAtual;
      await motor.criar(el);
    }
    st.motor = motor.nome;
    perto();
    st.enquadrado = false;
    desenhar({ enquadrar: true });
  }

  function perto() { document.getElementById("cmMapa")?.classList.toggle("is-perto", !!mapa && motor && motor.zoom() >= 13.5); }

  function desenhar({ enquadrar } = {}) {
    if (!montado || !raiz()?.querySelector("#cmLista")) return;
    const todos = dados();
    cabeca(todos);
    lista(todos);
    pinos(todos, enquadrar && !st.enquadrado);
    if (st.sel) { const x = todos.find(y => y.id === st.sel); if (x) ficha(x); else fechar(); }
  }

  function cabeca(d) {
    const ri = d.filter(x => x.est === "ri").length, at = d.filter(x => x.est === "at").length, semCt = d.filter(x => !x.ct).length;
    const semLocal = d.filter(x => !x.ll).length;
    const fr = document.getElementById("cmFrase");
    if (fr) {
      const partes = [];
      if (ri + at) partes.push(`<b>${ri + at} de ${d.length}</b> ${ri + at === 1 ? "pede" : "pedem"} ação`);
      else partes.push(`<b>Os ${d.length}</b> condomínios estão em dia`);
      if (ri) partes.push(`<span class="ls-txt-ri">${pl(ri, "urgente", "urgentes")}</span>`);
      if (at) partes.push(`${at} de atenção`);
      if (semCt) partes.push(`${pl(semCt, "sem contrato", "sem contrato")}`);
      if (semLocal) partes.push(`${pl(semLocal, "sem endereço no mapa", "sem endereço no mapa")}`);
      fr.innerHTML = partes.join(" · ");
    }
    const n = { todos: d.length, acao: ri + at, semct: semCt };
    const f = document.getElementById("cmFiltros");
    const html = [["todos", "Todos"], ["acao", "Pedem ação"], ["semct", "Sem contrato"]]
      .map(([k, nm]) => `<button type="button" class="ls-chip${st.filtro === k ? " is-on" : ""}" data-cm-f="${k}" aria-pressed="${st.filtro === k}">${nm} <span class="ls-n">${n[k]}</span></button>`).join("");
    if (f && f.innerHTML !== html) f.innerHTML = html;
  }

  function mk(x) { return `<span class="cm-mkw">${gota(x.est, acao(x) ? 16 : 13)}</span>`; }
  function linha(x) {
    let txt;
    if (x.pend.length) {
      const p = x.pend[0];
      txt = `<span class="cm-it-txt is-${p.g}">${esc(p.t)}${x.pend.length > 1 ? ` <em>e mais ${x.pend.length - 1}</em>` : ""}</span>`;
    } else if (x.ct) {
      const p = G.prev(x.c);
      txt = `<span class="cm-it-txt">Contrato${x.ct.fim_em ? " até " + new Date(x.ct.fim_em).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }) : " sem fim"}${p ? " · preventiva " + esc(p.txt) : ""}</span>`;
    } else txt = `<span class="cm-it-txt">Sem contrato</span>`;
    return `<button type="button" class="cm-it${st.sel === x.id ? " is-sel" : ""}" data-cm-id="${x.id}">
      ${mk(x)}<span class="cm-it-nome">${esc(x.nome)}</span><span class="cm-it-bairro">${x.ll ? esc(x.c.bairro || x.c.cidade || "") : `<span class="cm-sem-end">sem endereço</span>`}</span>${txt}</button>`;
  }
  function lista(todos) {
    const el = document.getElementById("cmLista");
    if (!el) return;
    const l = filtrados(todos).sort(ordem);
    // Quem pede ação fica no grupo dele mesmo sem endereço (com a marca
    // "sem endereço"): o urgente não pode sumir numa caixa no fim da lista.
    const ac = l.filter(acao), resto = l.filter(x => !acao(x) && x.ll), sem = l.filter(x => !acao(x) && !x.ll);
    let h = "";
    if (!todos.length) h = `<div class="cm-vazio"><b>Carregando os condomínios…</b></div>`;
    else if (!l.length) h = `<div class="cm-vazio"><b>${st.busca ? "Nenhum condomínio com esse nome ou bairro." : st.filtro === "acao" ? "Nada pedindo ação agora." : "Todo condomínio ativo tem contrato."}</b>${st.busca ? "Confira a grafia ou limpe a busca." : ""}</div>`;
    if (ac.length) h += `<h3 class="cm-grupo">Pedem ação <b>${ac.length}</b></h3>` + ac.map(linha).join("");
    if (resto.length) h += `<h3 class="cm-grupo">${ac.length ? "Em dia" : "Condomínios"} <b>${resto.length}</b></h3>` + resto.map(linha).join("");
    if (sem.length) h += `<div class="cm-sem"><b>${pl(sem.length, "sem endereço no mapa", "sem endereço no mapa")}</b><ul>${sem.map(x => `<li><span>${esc(x.nome)}</span><button type="button" class="ls-lk" data-cm-cad="${x.id}">Cadastrar endereço</button></li>`).join("")}</ul></div>`;
    el.innerHTML = h;
  }

  function pinos(todos, enquadrar) {
    if (!motor || !mapa) return;
    motor.limpar(); marcas.clear();
    const l = filtrados(todos).filter(x => x.ll).sort(ordem).reverse();   // urgentes por cima
    for (const x of l) {
      const [html, w, h, ancora] = pinoHtml(x);
      marcas.set(x.id, motor.pino(x, html, w, h, ancora, Z[x.est]));
    }
    motor.tecnicos(st.tec ? tecLista() : []);
    if (enquadrar && l.length) {
      // Muitos pinos: o retângulo de todos fica refém do mais distante
      // (docs/modulos/mapa-geocoding.md). Enquadra o miolo: tira 5% de cada ponta.
      const pts = l.map(x => x.ll);
      motor.enquadrar(pts.length > 8 ? miolo(pts) : pts);
      st.enquadrado = true;
    }
    requestAnimationFrame(rotulos);
  }
  function miolo(pts) {
    const corta = (arr) => { const s = [...arr].sort((a, b) => a - b), k = Math.floor(s.length * 0.05); return [s[k], s[s.length - 1 - k]]; };
    const [la0, la1] = corta(pts.map(p => p[0])), [lo0, lo1] = corta(pts.map(p => p[1]));
    return [[la0, lo0], [la1, lo1]];
  }

  // Nome escrito só onde cabe: urgente primeiro; o resto aparece no hover.
  // sel: a Hoje passa o seletor dela; aqui chega o carimbo do requestAnimationFrame.
  function rotulos(sel) {
    const vistos = [];
    const els = [...document.querySelectorAll(typeof sel === "string" ? sel : "#cmMapa .cm-pin-nome")].reverse();
    for (const el of els) {
      el.classList.remove("is-cede");
      if (getComputedStyle(el).display === "none") continue;
      const r = el.getBoundingClientRect();
      if (vistos.some(v => r.left < v.right + 4 && r.right + 4 > v.left && r.top < v.bottom + 2 && r.bottom + 2 > v.top)) { el.classList.add("is-cede"); continue; }
      vistos.push(r);
    }
  }

  function acender(id, on) {
    st.quente = on ? id : null;
    const m = marcas.get(id);
    m?.el()?.querySelector(".cm-pin")?.classList.toggle("is-quente", on);
    document.querySelector(`.cm-it[data-cm-id="${id}"]`)?.classList.toggle("is-quente", on);
    if (m) { const x = _cache?.find(y => y.id === id); m.z(on ? 2000 : Z[x?.est || "ok"]); }
  }

  function escolher(id, voar) {
    st.sel = id;
    const x = _cache?.find(y => y.id === id);
    if (!x) return;
    document.querySelectorAll(".cm-it.is-sel, #cmMapa .cm-pin.is-sel").forEach(e => e.classList.remove("is-sel"));
    const it = document.querySelector(`.cm-it[data-cm-id="${id}"]`);
    it?.classList.add("is-sel");
    // No celular a lista fica embaixo do mapa: tocar nela sobe até o mapa,
    // onde a ficha abre. No largo, quem rola é a lista.
    if (voar && !largo()) document.querySelector(".cm-mapa-wrap")?.scrollIntoView({ block: "start", behavior: "smooth" });
    else it?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    marcas.get(id)?.el()?.querySelector(".cm-pin")?.classList.add("is-sel");
    ficha(x);
    // A ficha ocupa a direita do mapa: o prédio vai para a esquerda dela.
    if (voar && x.ll && motor) motor.voar(x);
  }
  function fechar() {
    st.sel = null;
    const f = document.getElementById("cmFicha");
    if (f) f.hidden = true;
    document.querySelectorAll(".cm-it.is-sel, #cmMapa .cm-pin.is-sel").forEach(e => e.classList.remove("is-sel"));
  }

  // ===== a ficha resumida (ao lado do mapa; a página do prédio fica a um clique) =====
  function ficha(x) {
    const f = document.getElementById("cmFicha");
    if (!f) return;
    const c = x.c;
    const pend = x.pend.length
      ? `<ul class="cm-f-pend">${x.pend.map(p => `<li class="is-${p.g}">${ico(p.ic || "circle-alert")}<div><b>${esc(p.t)}</b>${p.m ? `<small>${esc(p.m)}</small>` : ""}</div>${p.acao && p.attr ? `<button type="button" class="ls-bt is-p" ${p.attr}>${esc(p.acao)}</button>` : ""}</li>`).join("")}</ul>`
      : `<p class="cm-f-frase is-ok">${x.ct ? "Tudo em dia" : "Sem pendências · condomínio sem contrato"}</p>`;
    const lin = (ic, rot, val) => `<div class="cm-f-lin">${ico(ic)}<span class="cm-f-rot">${rot}</span><div class="cm-f-val">${val}</div></div>`;

    let ctr = "Sem contrato";
    if (x.ct) {
      const s = typeof _ctrStatusVisual === "function" ? _ctrStatusVisual(x.ct) : { texto: "Ativo", cls: "ok" };
      const valor = x.ct.valor_mensal ? Number(x.ct.valor_mensal).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) + " por mês" : "";
      ctr = `${s.cls === "ok" ? "" : `<b class="is-${s.cls === "bad" ? "ri" : "at"}">${esc(s.texto)}</b> · `}${valor || "Ativo"}${x.ct.fim_em ? `<small>${x.ct._omie ? "no Omie · " : ""}até ${new Date(x.ct.fim_em).toLocaleDateString("pt-BR")}</small>` : ""}`;
    }
    const p = G.prev(c);
    const prev = p ? `${esc(p.txt.charAt(0).toUpperCase() + p.txt.slice(1))}${p.sub ? `<small>${esc(p.sub)}</small>` : ""}` : "Nenhuma cadastrada";
    const chs = (typeof _chamadosData !== "undefined" ? _chamadosData : []).filter(ch => Number(ch.condominio_id) === x.id && typeof _chEmAberto === "function" && _chEmAberto(ch.status));
    const chHtml = chs.length
      ? chs.slice(0, 4).map(ch => `<button type="button" class="cm-f-ch" data-ic-chamado="${ch.id}"><b>#${ch.id}</b> ${esc(ch.titulo || "Chamado")}<small>${esc((typeof _chPrioTxt === "function" ? _chPrioTxt(ch) : typeof _CF_PRIO !== "undefined" && _CF_PRIO[ch.prioridade]) || "")}${ch.tecnico_nome ? " · " + esc(ch.tecnico_nome) : " · sem técnico"}</small></button>`).join("") + (chs.length > 4 ? `<small>e mais ${chs.length - 4}</small>` : "")
      : "Nenhum aberto";
    const g = (typeof _statusData !== "undefined" && Array.isArray(_statusData) ? _statusData : []).find(y => Number(y.condominio?.id) === x.id);
    const res = g?.reservatorios || [];
    const agua = res.length
      ? `<div class="cm-f-res">${res.map(r => {
          const pct = r.ultima_leitura?.nivel_pct, s = r.offline ? "mudo" : typeof _situacaoAgua === "function" ? _situacaoAgua(r) : "";
          const cls = r.offline ? "mudo" : s === "critico" ? "ri" : s === "baixo" || s === "extravasando" ? "at" : "ok";
          return `<span class="cm-f-tq is-${cls}"><i style="--n:${pct == null || r.offline ? 100 : Math.max(0, Math.min(100, Math.round(pct)))}%"></i>${esc(r.nome || "Reservatório")} <b>${r.offline ? "sem sinal" : pct == null ? "—" : Math.round(pct) + "%"}</b></span>`;
        }).join("")}</div>`
      : "Sem telemetria";

    f.innerHTML = `
      <header class="cm-f-cab"><h3>${esc(x.nome)}</h3><p>${esc(x.local || "Sem endereço")}</p>
        <button type="button" class="ls-ib" data-cm-fechar aria-label="Fechar">${ico("x")}</button></header>
      ${pend}
      <div class="cm-f-corpo">
        ${lin("file-signature", "Contrato", ctr)}
        ${lin("repeat", "Preventiva", prev)}
        ${lin("inbox", "Chamados abertos", chHtml)}
        ${lin("droplet", "Água", agua)}
      </div>
      <footer class="cm-f-pe"><button type="button" class="ls-bt is-pri" data-ic-condo="${x.id}">Abrir página do condomínio${ico("arrow-right")}</button></footer>`;
    f.hidden = false;
    icones(f);
  }

  // ===== modo lista | mapa =====
  function aplicarModo() {
    const lsRoot = document.getElementById("cliLsRoot"), r = raiz();
    if (!lsRoot || !r) return;
    const mapaOn = st.modo === "mapa";
    lsRoot.hidden = mapaOn;
    r.hidden = !mapaOn;
    if (!mapaOn) return;
    if (!montado || !r.querySelector("#cmMapa")) montar();
    else { motor?.redimensionar(); desenhar(); }
    // A fila da Hoje lê O.S., orçamentos e contratos que só a Hoje buscava.
    if (typeof _icGarantirDados === "function") Promise.resolve(_icGarantirDados()).then(() => { if (st.modo === "mapa" && ativa()) desenhar(); });
    if (typeof carregarPlanos === "function" && !(typeof _pmData !== "undefined" && _pmData?.length) && !st.planosPedidos && (typeof _isOperador === "undefined" || !_isOperador)) {
      st.planosPedidos = true;
      Promise.resolve(carregarPlanos()).then(() => { if (st.modo === "mapa" && ativa()) desenhar(); }).catch(() => {});
    }
  }
  function trocarModo(m) {
    st.modo = m;
    try { localStorage.setItem("gb_cli_modo", m); } catch (_) {}
    aplicarModo();
    document.querySelectorAll("[data-cli-modo]").forEach(b => { b.classList.toggle("on", b.dataset.cliModo === m); b.setAttribute("aria-pressed", b.dataset.cliModo === m); });
  }

  // ===== cliques =====
  document.addEventListener("click", (e) => {
    const modo = e.target.closest("[data-cli-modo]");
    if (modo) { trocarModo(modo.dataset.cliModo); return; }
    const r = raiz();
    if (!r || !r.contains(e.target)) return;
    const t = e.target;
    const f = t.closest("[data-cm-f]");
    if (f) { st.filtro = f.dataset.cmF; st.enquadrado = false; desenhar({ enquadrar: true }); return; }
    const it = t.closest("[data-cm-id]");
    if (it) { escolher(Number(it.dataset.cmId), true); return; }
    if (t.closest("[data-cm-fechar]")) { fechar(); return; }
    if (t.closest("#cmTec")) { st.tec = !st.tec; t.closest("#cmTec").setAttribute("aria-pressed", st.tec); motor?.tecnicos(st.tec ? tecLista() : []); return; }
    if (t.closest("#cmTudo")) { fechar(); st.enquadrado = false; desenhar({ enquadrar: true }); return; }
    if (t.closest("[data-cm-novo]")) { document.querySelector('#cliLsRoot [data-action="novo-cliente"], [data-action="novo-cliente"]')?.click(); return; }
    const cad = t.closest("[data-cm-cad]");
    if (cad) { if (typeof abrirFichaCondominio === "function") abrirFichaCondominio(Number(cad.dataset.cmCad)); return; }
    const ir = t.closest("[data-cm-ir]");
    if (ir) { showSection(ir.dataset.cmIr); return; }
    // As ações da Hoje, com os mesmos atributos e as mesmas telas.
    const a = t.closest("[data-ic-chamado],[data-ic-orc],[data-ic-os],[data-ic-contrato],[data-ic-condo],[data-nf-orc],[data-nf-nota]");
    if (!a) return;
    const ds = a.dataset;
    if (ds.icChamado) { if (typeof gbAtEscolher === "function") gbAtEscolher(Number(ds.icChamado)); else if (typeof _cfAbrirChamado === "function") _cfAbrirChamado(Number(ds.icChamado)); return; }
    if (ds.nfOrc && typeof _nfAbrirPagina === "function") { _nfAbrirPagina(Number(ds.nfOrc)); return; }
    if (ds.nfNota && typeof _nfAbrirNota === "function") { _nfAbrirNota(Number(ds.nfNota)); return; }
    if (ds.icOrc && typeof _cfAbrirOrcamento === "function") { _cfAbrirOrcamento(Number(ds.icOrc)); return; }
    if (ds.icOs && typeof abrirOSDetalhe === "function") { abrirOSDetalhe(Number(ds.icOs)); return; }
    if (ds.icContrato && typeof _ctrAbrirModal === "function") { _ctrAbrirModal({ condoId: Number(ds.icContratoCondo), contratoId: Number(ds.icContrato) }); return; }
    if (ds.icCondo && typeof abrirFichaCondominio === "function") { abrirFichaCondominio(Number(ds.icCondo), ds.icAba || "resumo"); return; }
  });
  document.addEventListener("mouseover", (e) => {
    const it = e.target.closest?.(".cm-it[data-cm-id]");
    if (!it) { if (st.quente && !e.target.closest?.(".cm-ml-mk, .leaflet-marker-icon")) acender(st.quente, false); return; }
    const id = Number(it.dataset.cmId);
    if (id === st.quente) return;
    if (st.quente) acender(st.quente, false);
    acender(id, true);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && st.sel && ativa() && st.modo === "mapa" && !document.querySelector(".modalOverlay")) fechar(); });

  // ===== ganchos =====
  const origShow = window.showSection;
  window.showSection = function (name, ...resto) {
    // A antiga tela "Mapa" (e o link "Mapa" da Hoje) abre o mapa daqui.
    if (name === "mapa") { st.modo = "mapa"; try { localStorage.setItem("gb_cli_modo", "mapa"); } catch (_) {} name = "cadastros"; }
    const r = origShow.call(this, name, ...resto);
    if (name === "cadastros") setTimeout(aplicarModo, 0);
    return r;
  };
  // Cada atualização da telemetria e do atendimento redesenha o mapa aberto
  // (sem mexer no enquadramento de quem está olhando).
  for (const nomeFn of ["renderVisuaisCombinados", "renderCliTabela"]) {
    const orig = window[nomeFn];
    if (typeof orig !== "function") continue;
    window[nomeFn] = function (...a) {
      const r = orig.apply(this, a);
      if (st.modo === "mapa" && montado && ativa()) desenhar();
      return r;
    };
  }
  window.addEventListener("resize", () => { if (st.modo === "mapa" && ativa()) motor?.redimensionar(); });
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => { if (ativa()) aplicarModo(); }, 0));
})();
