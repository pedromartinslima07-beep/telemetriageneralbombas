/* Fundo vetorial (MapLibre + OpenFreeMap) DENTRO de um mapa Leaflet.
   (10/12/2026, primeiro usuário: o mapa do Turno do operador.)

   ⚠️ POR QUE UMA CAMADA E NÃO TROCAR O LEAFLET PELO MAPLIBRE, como o admin
   fez em Condomínios → Mapa: o mapa do Turno tem meses de comportamento
   afinado em cima do Leaflet — balão (`L.popup`) que sobrevive ao ciclo de
   30s, gesto do operador que congela o enquadramento, tela cheia, voo até o
   chamado novo, tooltips. Reescrever tudo isso para trocar o FUNDO seria
   arriscar a tela de despacho por um ganho que é só do fundo. Aqui o
   Leaflet continua mandando em tudo, e o MapLibre só desenha o chão por
   baixo, sem interação (`interactive: false`), seguindo a vista do Leaflet.

   Como segue: o contêiner do MapLibre mora no `tilePane` e, a cada `move`,
   volta para o canto da vista (`containerPointToLayerPoint([0,0])`) e repete
   o centro e o zoom do Leaflet. O zoom do MapLibre é o do Leaflet MENOS 1
   (tile de 512 contra 256). Na animação de zoom do Leaflet (`zoomanim`) o
   contêiner é escalado por CSS, como uma tile — o mesmo truque do plugin
   oficial maplibre-gl-leaflet, que não baixamos por ser 1 arquivo a mais
   para ~60 linhas.

   ⚠️ RESERVA: o OpenFreeMap vive de doação (o mesmo arranjo que derrubou o
   OSM em 11/09/2026). Se o MapLibre ou o estilo não chegarem em 12 s, quem
   chama recebe `null` e põe a camada de imagem de sempre (Esri). */
(function () {
  "use strict";

  const ESTILO_URL = "https://tiles.openfreemap.org/styles/positron";
  const PRAZO_MS = 12000;

  // As paletas da casa. "turno" = marinho do operador.css.
  const PALETAS = {
    turno: { fundo: "#07112f", quadra: "#0a1538", agua: "#0d2a5c", parque: "#0a1d36", predio: "#0e1a46", predioFio: "#13235a",
      rua: "#16275a", ruaBorda: "#0a1538", via: "#223874", viaBorda: "#0c1844", limite: "#24346b",
      texto: "#7f8fbd", textoForte: "#a6b5dc", halo: "#030a26" },
  };

  function repintar(s, P) {
    // Fora: placa de rodovia, ferrovia, aeroporto, nome de estado e país.
    // O que sobra é referência; cor forte, só nos pinos.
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
      else if (id === "building") { p["fill-color"] = P.predio; p["fill-outline-color"] = P.predioFio; }
      else if (/casing/.test(id)) p["line-color"] = /motorway/.test(id) ? P.viaBorda : P.ruaBorda;
      else if (/motorway_(inner|subtle)|bridge_inner/.test(id)) p["line-color"] = P.via;
      else if (/highway_(minor|major)/.test(id)) p["line-color"] = P.rua;
      else if (/boundary/.test(id)) p["line-color"] = P.limite;
      if (l.type === "symbol") {
        const forte = /label_city|label_town/.test(id);
        p["text-color"] = forte ? P.textoForte : P.texto;
        if (forte && l.layout) l.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 8, 11, 12, 13, 15, 14];
        p["text-halo-color"] = P.halo;
        p["text-halo-width"] = 1.3;
        if (l.layout && l.layout["text-font"]) l.layout["text-font"] = [forte ? "Noto Sans Bold" : "Noto Sans Regular"];
      }
    }
    return s;
  }

  // Carrega o MapLibre (script + css, ~950 KB, só uma vez) e o estilo cru.
  let _pronto = null;
  function carregar() {
    if (_pronto) return _pronto;
    const script = () => new Promise((ok, falha) => {
      if (window.maplibregl) return ok();
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "/static/maplibre-gl.css?v=1";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = "/static/maplibre-gl.js?v=1";
      s.onload = () => (window.maplibregl ? ok() : falha(new Error("maplibregl ausente")));
      s.onerror = () => falha(new Error("maplibre-gl.js não carregou"));
      document.head.appendChild(s);
    });
    const estilo = fetch(ESTILO_URL).then((r) => { if (!r.ok) throw new Error("estilo " + r.status); return r.json(); });
    const tudo = Promise.all([script(), estilo]).then(([, s]) => {
      maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
      return s;
    });
    const prazo = new Promise((_, falha) => setTimeout(() => falha(new Error("prazo de 12 s")), PRAZO_MS));
    _pronto = Promise.race([tudo, prazo]);
    // Falhou uma vez, falhou para a sessão: não tenta de novo a cada mapa.
    _pronto.catch((e) => console.warn("[mapa] fundo vetorial indisponível, usando o Esri:", e && e.message));
    return _pronto;
  }

  function camada(estiloCru, paleta) {
    const P = PALETAS[paleta] || PALETAS.turno;
    return L.Layer.extend({
      options: { attribution: "© OpenFreeMap · © OpenStreetMap" },
      onAdd(map) {
        const c = this._c = L.DomUtil.create("div", "fundo-gl leaflet-zoom-animated");
        c.style.pointerEvents = "none";
        map.getPane("tilePane").appendChild(c);
        this._medir();
        const ce = map.getCenter();
        this._gl = new maplibregl.Map({
          container: c, style: repintar(JSON.parse(JSON.stringify(estiloCru)), P),
          interactive: false, attributionControl: false, fadeDuration: 0,
          center: [ce.lng, ce.lat], zoom: map.getZoom() - 1,
        });
        map.on("move zoomend moveend", this._mover, this);
        map.on("zoomanim", this._zoomAnim, this);
        map.on("resize", this._tamanho, this);
        this._mover();
      },
      onRemove(map) {
        map.off("move zoomend moveend", this._mover, this);
        map.off("zoomanim", this._zoomAnim, this);
        map.off("resize", this._tamanho, this);
        this._gl.remove();
        L.DomUtil.remove(this._c);
      },
      _medir() {
        const s = this._map.getSize();
        this._c.style.width = s.x + "px";
        this._c.style.height = s.y + "px";
      },
      _mover() {
        const m = this._map;
        if (!m || !this._gl) return;
        L.DomUtil.setPosition(this._c, m.containerPointToLayerPoint([0, 0]));
        const ce = m.getCenter();
        this._gl.jumpTo({ center: [ce.lng, ce.lat], zoom: m.getZoom() - 1 });
      },
      _zoomAnim(e) {
        const m = this._map;
        const escala = m.getZoomScale(e.zoom);
        const canto = m._latLngBoundsToNewLayerBounds(m.getBounds(), e.zoom, e.center).min;
        L.DomUtil.setTransform(this._c, canto, escala);
      },
      _tamanho() {
        this._medir();
        this._gl.resize();
        this._mover();
      },
    });
  }

  /* Põe o fundo no mapa Leaflet. `reserva()` devolve a camada de imagem de
     sempre e é chamada se o vetorial não vier. O mapa pode ter sido
     destruído enquanto o MapLibre carregava: aí não faz nada. */
  function fundoVetorial(mapa, paleta, reserva) {
    let vivo = true;
    mapa.once("unload", () => { vivo = false; });  // o Leaflet dispara no remove()
    carregar().then((estilo) => {
      if (!vivo) return;
      const Camada = camada(estilo, paleta);
      new Camada().addTo(mapa);
    }).catch(() => {
      if (vivo) reserva();
    });
  }

  window.GBFundoVetorial = { fundoVetorial, carregar };
  // Começa a baixar já: quando o primeiro mapa pedir, o estilo está a caminho.
  if (window.L) carregar();
})();
