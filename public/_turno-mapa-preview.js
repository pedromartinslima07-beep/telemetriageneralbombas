/* Maquete — o mapa do Turno com o fundo vetorial (10/12/2026).
   Dados de exemplo; nada aqui fala com a API. Os pinos são as MESMAS classes
   do operador.css (.pin-ch, .pin-base, .pin-tec), para a comparação ser só
   do fundo — a não ser que a opção "Gota" esteja ligada. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const PREDIO = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><rect x="4" y="3" width="16" height="18"/><path d="M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01M8 15h.01M16 15h.01"/><path d="M10 21v-4h4v4"/></svg>`;

  // ── Dados de exemplo ───────────────────────────────────────────────
  function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const BAIRROS = [["Moema", -23.601, -46.665], ["Pinheiros", -23.566, -46.692], ["Vila Mariana", -23.589, -46.634], ["Santana", -23.502, -46.625],
    ["Tatuapé", -23.54, -46.576], ["Mooca", -23.558, -46.6], ["Campo Belo", -23.624, -46.669], ["Perdizes", -23.536, -46.678],
    ["Santo Amaro", -23.652, -46.71], ["Butantã", -23.571, -46.719], ["Saúde", -23.617, -46.638], ["Ipiranga", -23.589, -46.607],
    ["Lapa", -23.523, -46.703], ["Vila Prudente", -23.582, -46.581], ["Brooklin", -23.613, -46.693], ["Jabaquara", -23.646, -46.642]];
  const NOMES = ["Ed. Aurora", "Res. Ipê", "Cond. Solar", "Ed. Mirante", "Res. Jacarandá", "Ed. Bosque Verde", "Cond. Atlântico", "Ed. Paineiras",
    "Res. Flamboyant", "Ed. Monte Azul", "Cond. Vila Rica", "Ed. Primavera", "Res. Jardim Europa", "Ed. Tulipa", "Cond. Riviera", "Ed. Copacabana"];
  const r = rnd(7);
  const carteira = Array.from({ length: 46 }, (_, i) => {
    const [bairro, la, lo] = BAIRROS[i % BAIRROS.length];
    const x = r();
    return { id: i + 1, nome: `${NOMES[i % NOMES.length]}${i >= NOMES.length ? " " + (Math.floor(i / NOMES.length) + 1) : ""}`, bairro,
      lat: la + (r() - 0.5) * 0.024, lng: lo + (r() - 0.5) * 0.026,
      banda: x < 0.06 ? "critico" : x < 0.14 ? "baixo" : x < 0.2 ? "mudo" : "ok" };
  });
  const CHAMADOS = [
    { id: 18, condo: 3, titulo: "Bomba não liga — caixa superior", prio: "P1", g: "estourado", sla: "-2h", tec: null },
    { id: 1316, condo: 9, titulo: "Vazamento na casa de bombas", prio: "P2", g: "apertado", sla: "25min", tec: null },
    { id: 1317, condo: 22, titulo: "Preventiva mensal — dezembro/26", prio: "P4", g: "atencao", sla: "1h40", tec: null },
    { id: 1320, condo: 14, titulo: "Boia travada, reservatório transbordando", prio: "P2", g: "atencao", sla: "1h50", tec: "Carlos Técnico" },
    { id: 1322, condo: 31, titulo: "Painel elétrico desarmando", prio: "P3", g: "folgado", sla: "5h", tec: null },
  ];
  const EQUIPE = [
    { nome: "Carlos Técnico", lat: -23.596, lng: -46.651, livre: false, abertos: 2, gps: 1 },
    { nome: "Marina Técnica", lat: -23.546, lng: -46.588, livre: true, abertos: 0, gps: 3 },
    { nome: "Rafael Souza", lat: -23.628, lng: -46.7, livre: true, abertos: 0, gps: 22 },
    { nome: "Téc Outro", lat: null, lng: null, livre: true, abertos: 0, gps: null },
  ];
  const ini = (n) => n.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  const condo = (id) => carteira.find((c) => c.id === id);

  const st = { motor: "novo", pino: "placa", cena: "cheio", sel: null, fs: false };
  const fila = () => (st.cena === "cheio" ? CHAMADOS : []);

  // ── Pinos (iguais ao operador.css, ou a gota) ──────────────────────
  const COR_G = { estourado: "#ff5a4d", apertado: "#ff5a4d", atencao: "#fbb329", folgado: "#1a3a9e", semsla: "#8294c2" };
  const COR_B = { ok: "#63d8a0", baixo: "#fbb329", critico: "#ff5a4d", mudo: "#a6b5dc" };
  function gota(cor, w, comPredio, tinta) {
    const h = Math.round(w * 1.3);
    const p = comPredio
      ? `<g transform="translate(${w / 2 - 7},${w * 0.5 - 8}) scale(.6)" fill="none" stroke="${tinta}" stroke-width="2.4" stroke-linecap="square"><rect x="4" y="3" width="16" height="18"/><path d="M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01M10 21v-4h4v4"/></g>`
      : `<circle cx="${w / 2}" cy="${w * 0.48}" r="${w * 0.17}" fill="#030a26" opacity=".55"/>`;
    return [`<svg class="tm-gota" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="M${w / 2} ${h - 1} C${w * 0.18} ${h * 0.62} 1.5 ${h * 0.47} 1.5 ${w * 0.48} A${w / 2 - 1.5} ${w / 2 - 1.5} 0 1 1 ${w - 1.5} ${w * 0.48} C${w - 1.5} ${h * 0.47} ${w * 0.82} ${h * 0.62} ${w / 2} ${h - 1}Z" fill="${cor}" stroke="#030a26" stroke-width="1.5"/>${p}</svg>`, w, h, [w / 2, h]];
  }
  function pinoCarteira(c) {
    if (st.pino === "gota") return gota(COR_B[c.banda], 16, false);
    return [`<div class="pin pin-base" data-b="${c.banda}">${PREDIO}</div>`, 22, 22, [11, 11]];
  }
  function pinoChamado(ch) {
    if (st.pino === "gota") {
      const [h, w, hh, a] = gota(COR_G[ch.g], 30, true, ch.g === "folgado" ? "#fff" : "#030a26");
      return [h, w, hh, a];
    }
    return [`<div class="pin pin-ch" data-g="${ch.g}">${PREDIO}</div>`, 28, 28, [14, 14]];
  }
  function pinoTec(t) {
    const parado = t.gps >= 10;
    return [`<div class="pin pin-tec${parado ? " is-stale" : ""}" data-liv="${t.livre && !t.abertos ? 1 : 0}">${ini(t.nome)}</div>`, 26, 26, [13, 13]];
  }
  const ROT_B = { critico: "nível crítico", baixo: "nível baixo", mudo: "sem leitura" };

  // ── Motores ────────────────────────────────────────────────────────
  let mapa = null, motor = null;
  const pts = () => {
    const p = fila().map((ch) => condo(ch.condo)).map((c) => [c.lat, c.lng]);
    EQUIPE.filter((t) => t.lat != null).forEach((t) => p.push([t.lat, t.lng]));
    return p;
  };
  const med = (ns) => { const s = [...ns].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const centro = () => [med(carteira.map((c) => c.lat)), med(carteira.map((c) => c.lng))];

  const motorAtual = {
    criar() {
      mapa = L.map(div(), { zoomControl: false, attributionControl: true }).setView(centro(), 12);
      L.tileLayer("https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, className: "map-tiles-dark", attribution: "© Esri · © OpenStreetMap", keepBuffer: 4, updateWhenIdle: false, updateInterval: 100 }).addTo(mapa);
      this.g = L.layerGroup().addTo(mapa);
      return Promise.resolve();
    },
    destruir() { mapa.remove(); mapa = null; },
    limpar() { this.g.clearLayers(); },
    pino(ll, [html, w, h, a], z, dica, clique) {
      const m = L.marker(ll, { zIndexOffset: z, icon: L.divIcon({ className: "", html, iconSize: [w, h], iconAnchor: a }) })
        .bindTooltip(dica, { className: "pin-rot", direction: "top", offset: [0, -h / 2 - 1] }).addTo(this.g);
      if (clique) m.on("click", clique);
    },
    enquadrar(p, largo) {
      if (p.length) mapa.fitBounds(L.latLngBounds(p), { padding: [40, 40], maxZoom: 13 });
      else if (largo) mapa.fitBounds(L.latLngBounds(carteira.map((c) => [c.lat, c.lng])), { padding: [60, 60], maxZoom: 13 });
      else mapa.setView(centro(), 12);
    },
    voar(ll) { mapa.flyTo(ll, Math.max(mapa.getZoom(), 14), { duration: 0.6 }); },
    medir() { mapa.invalidateSize(); },
  };

  const motorNovo = {
    marcas: [],
    async criar() {
      maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
      const r = await fetch("https://tiles.openfreemap.org/styles/positron");
      if (!r.ok) throw new Error("estilo " + r.status);
      const [la, lo] = centro();
      mapa = new maplibregl.Map({ container: div(), style: estiloTurno(await r.json()), center: [lo, la], zoom: 11.4,
        maxZoom: 18.5, minZoom: 8, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false });
      mapa.touchZoomRotate.disableRotation();
      mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      await new Promise((ok) => mapa.once("load", ok));
    },
    destruir() { this.marcas = []; mapa.remove(); mapa = null; },
    limpar() { this.marcas.forEach((m) => m.remove()); this.marcas = []; },
    pino(ll, [html, w, h, a], z, dica, clique) {
      const el = document.createElement("div");
      el.className = "tm-mk";
      el.style.width = w + "px"; el.style.height = h + "px"; el.style.zIndex = String(1000 + z);
      el.innerHTML = html + `<span class="tm-dica">${dica}</span>`;
      if (clique) el.addEventListener("click", (e) => { e.stopPropagation(); clique(); });
      this.marcas.push(new maplibregl.Marker({ element: el, anchor: "top-left", offset: [-a[0], -a[1]] }).setLngLat([ll[1], ll[0]]).addTo(mapa));
    },
    enquadrar(p, largo) {
      const b = new maplibregl.LngLatBounds();
      if (p.length) { p.forEach(([la, lo]) => b.extend([lo, la])); mapa.fitBounds(b, { padding: 40, maxZoom: 13, duration: 0 }); }
      else if (largo) { carteira.forEach((c) => b.extend([c.lng, c.lat])); mapa.fitBounds(b, { padding: 60, maxZoom: 13, duration: 0 }); }
      else { const [la, lo] = centro(); mapa.jumpTo({ center: [lo, la], zoom: 11.4 }); }
    },
    voar(ll) { mapa.flyTo({ center: [ll[1], ll[0]], zoom: Math.max(mapa.getZoom(), 14), duration: 700, essential: true }); },
    medir() { mapa.resize(); },
  };

  // O positron repintado no marinho do operador: a rua é um fio claro sobre
  // o mar, a água um degrau acima do fundo, e o texto em --muted. Cor forte
  // só nos pinos — a mesma regra do admin, na folha escura.
  function estiloTurno(s) {
    const P = { fundo: "#07112f", quadra: "#0a1538", agua: "#0d2a5c", parque: "#0a1d36", predio: "#0e1a46",
      rua: "#16275a", ruaBorda: "#0a1538", via: "#223874", viaBorda: "#0c1844", texto: "#7f8fbd", halo: "#030a26" };
    const fora = /shield|aeroway|airport|railway|path|ice_shelf|glacier|boundary_disputed|waterway_line_label|pier|label_country|label_state/;
    s.layers = s.layers.filter((l) => !fora.test(l.id));
    for (const l of s.layers) {
      const p = l.paint = l.paint || {};
      const id = l.id;
      if (id === "background") p["background-color"] = P.fundo;
      else if (id === "water") p["fill-color"] = P.agua;
      else if (id === "waterway") p["line-color"] = P.agua;
      else if (id === "park" || id === "landcover_wood") { p["fill-color"] = P.parque; p["fill-opacity"] = 0.9; }
      else if (id === "landuse_residential") { p["fill-color"] = P.quadra; p["fill-opacity"] = 0.8; }
      else if (id === "building") { p["fill-color"] = P.predio; p["fill-outline-color"] = "#13235a"; }
      else if (/casing/.test(id)) p["line-color"] = /motorway/.test(id) ? P.viaBorda : P.ruaBorda;
      else if (/motorway_(inner|subtle)|bridge_inner/.test(id)) p["line-color"] = P.via;
      else if (/highway_(minor|major)/.test(id)) p["line-color"] = P.rua;
      else if (/boundary/.test(id)) p["line-color"] = "#24346b";
      if (l.type === "symbol") {
        const forte = /label_city|label_town/.test(id);
        p["text-color"] = forte ? "#a6b5dc" : P.texto;
        if (forte && l.layout) l.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 8, 11, 12, 13, 15, 14];
        p["text-halo-color"] = P.halo;
        p["text-halo-width"] = 1.3;
        if (l.layout && l.layout["text-font"]) l.layout["text-font"] = [forte ? "Noto Sans Bold" : "Noto Sans Regular"];
      }
    }
    return s;
  }

  function div() {
    const t = $("#mapaTela");
    t.innerHTML = '<div class="tm-mapa"></div>';
    t.classList.toggle("is-novo", st.motor === "novo");
    return t.firstChild;
  }

  async function trocarMotor() {
    if (mapa) motor.destruir();
    motor = st.motor === "novo" ? motorNovo : motorAtual;
    try { await motor.criar(); } catch (e) { console.warn("[maquete] vetorial falhou, Esri:", e); st.motor = "atual"; motor = motorAtual; await motor.criar(); marcar(); }
    pinos(true);
  }

  function pinos(enquadrar) {
    motor.limpar();
    const naFila = new Set(fila().map((ch) => ch.condo));
    carteira.filter((c) => !naFila.has(c.id)).forEach((c) => {
      const rot = ROT_B[c.banda];
      motor.pino([c.lat, c.lng], pinoCarteira(c), c.banda === "ok" ? 0 : 400, `${esc(c.nome)} · ${esc(c.bairro)}${rot ? ` <b>${rot}</b>` : ""}`);
    });
    EQUIPE.filter((t) => t.lat != null).forEach((t) => {
      motor.pino([t.lat, t.lng], pinoTec(t), 500, `${esc(t.nome)} <b>${t.abertos}</b>${t.gps >= 10 ? ` <b>sem sinal há ${t.gps} min</b>` : ""}`);
    });
    fila().forEach((ch) => {
      const c = condo(ch.condo);
      motor.pino([c.lat, c.lng], pinoChamado(ch), 1000, `${esc(c.nome)} <b>${ch.prio}</b> <b>${esc(ch.sla)}</b>`, () => escolher(ch.id));
    });
    if (enquadrar) motor.enquadrar(pts(), st.fs);
  }

  function escolher(id) {
    st.sel = id;
    document.querySelectorAll(".tm-it").forEach((el) => el.classList.toggle("is-sel", Number(el.dataset.id) === id));
    const ch = CHAMADOS.find((x) => x.id === id), c = condo(ch.condo);
    motor.voar([c.lat, c.lng]);
  }

  function listas() {
    const f = fila();
    $("#tmConta").textContent = f.length ? `${f.length} chamados` : "nada na fila";
    $("#tmFila").innerHTML = f.length ? f.map((ch) => {
      const c = condo(ch.condo);
      return `<article class="tm-it" data-id="${ch.id}"><div class="tm-sla" data-g="${ch.g}"><b>${esc(ch.sla)}</b><small>${ch.prio}</small></div>
        <div><h3>${esc(ch.titulo)}</h3><p>${esc(c.nome)} · ${esc(c.bairro)}${ch.tec ? ` · <span class="tm-tec">${esc(ch.tec)} a caminho</span>` : ""}</p></div></article>`;
    }).join("") : `<p class="tm-nota">Turno calmo: sem chamado, o mapa centra na carteira (zoom de bairro na coluna; a carteira inteira na tela cheia).</p>`;
    $("#tmEquipe").innerHTML = EQUIPE.map((t) => `<div class="tm-eq">${esc(t.nome)}<span>${t.livre ? '<b class="livre">Livre agora</b>' : `${t.abertos} chamados`} · ${
      t.lat == null ? "sem posição" : t.gps >= 10 ? `sem sinal há ${t.gps} min` : "no mapa"}</span></div>`).join("");
    $("#tmNota").textContent = st.motor === "novo"
      ? "Fundo novo: vetorial (OpenFreeMap), pintado no marinho do Turno. Zoom contínuo, sem quadrado vazio ao arrastar."
      : "Fundo de hoje: Esri Topo claro, invertido por filtro CSS. Ao dar zoom, carrega imagem por imagem.";
  }

  function marcar() {
    document.querySelectorAll("[data-motor]").forEach((b) => b.classList.toggle("is-on", b.dataset.motor === st.motor));
    document.querySelectorAll("[data-pino]").forEach((b) => b.classList.toggle("is-on", b.dataset.pino === st.pino));
    document.querySelectorAll("[data-cena]").forEach((b) => b.classList.toggle("is-on", b.dataset.cena === st.cena));
  }

  function telaCheia(ligar) {
    st.fs = ligar;
    $("#mapaTurno").classList.toggle("is-fs", ligar);
    document.body.classList.toggle("com-mapa-fs", ligar);
    requestAnimationFrame(() => { motor.medir(); motor.enquadrar(pts(), ligar); });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-motor],[data-pino],[data-cena]");
    if (b) {
      if (b.dataset.motor && b.dataset.motor !== st.motor) { st.motor = b.dataset.motor; marcar(); listas(); trocarMotor(); }
      if (b.dataset.pino) { st.pino = b.dataset.pino; marcar(); pinos(false); }
      if (b.dataset.cena) { st.cena = b.dataset.cena; st.sel = null; marcar(); listas(); pinos(true); }
      return;
    }
    const it = e.target.closest(".tm-it");
    if (it) escolher(Number(it.dataset.id));
    if (e.target.closest("#tmFs")) telaCheia(!st.fs);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && st.fs) telaCheia(false); });

  marcar(); listas(); trocarMotor();
})();
