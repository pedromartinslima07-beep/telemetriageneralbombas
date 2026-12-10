// Maquete — Condomínios no mapa (visão da carteira). Dados de exemplo, sem API.
// As regras de "pede ação" imitam as da Hoje/ficha (admin-carteira.js,
// admin-condominio.js); na implementação, reaproveitar as de lá.
(function () {
  "use strict";

  const BAIRROS = [
    ["Moema", -23.6009, -46.6658], ["Vila Mariana", -23.5893, -46.6346], ["Pinheiros", -23.5670, -46.6930],
    ["Perdizes", -23.5360, -46.6770], ["Santana", -23.5020, -46.6250], ["Tatuapé", -23.5400, -46.5760],
    ["Mooca", -23.5610, -46.5990], ["Ipiranga", -23.5890, -46.6080], ["Saúde", -23.6180, -46.6390],
    ["Jabaquara", -23.6440, -46.6420], ["Campo Belo", -23.6210, -46.6720], ["Brooklin", -23.6100, -46.6930],
    ["Morumbi", -23.6000, -46.7200], ["Butantã", -23.5710, -46.7080], ["Lapa", -23.5230, -46.7040],
    ["Vila Leopoldina", -23.5290, -46.7300], ["Santo Amaro", -23.6520, -46.7100], ["Campo Limpo", -23.6400, -46.7600],
    ["Higienópolis", -23.5450, -46.6580], ["Bela Vista", -23.5600, -46.6450], ["Aclimação", -23.5720, -46.6300],
    ["Vila Prudente", -23.5850, -46.5800], ["Penha", -23.5270, -46.5440], ["Itaquera", -23.5400, -46.4560],
    ["Freguesia do Ó", -23.4990, -46.6960], ["Casa Verde", -23.5090, -46.6560], ["Tucuruvi", -23.4800, -46.6040],
    ["Guarulhos", -23.4630, -46.5330], ["Santo André", -23.6630, -46.5380], ["São Bernardo", -23.6940, -46.5650],
    ["São Caetano", -23.6230, -46.5550], ["Osasco", -23.5320, -46.7920], ["Alphaville", -23.5050, -46.8490],
    ["Diadema", -23.6860, -46.6230], ["Vila Olímpia", -23.5960, -46.6860], ["Jardim Paulista", -23.5710, -46.6600],
    ["Cambuci", -23.5700, -46.6200], ["Água Branca", -23.5230, -46.6870], ["Vila Sônia", -23.5970, -46.7370],
    ["Interlagos", -23.6800, -46.6800],
  ];
  const NOMES = ["Aurora", "Ipê Amarelo", "Solar das Palmeiras", "Maison Lumière", "Villa Toscana", "Parque das Flores",
    "Torres do Sol", "Jardim Europa", "Bosque Imperial", "Atlântico", "Mirante", "Pátio Verde", "Monte Carlo",
    "Portal do Sol", "Vila Real", "Recanto das Águas", "Bela Vista", "Primavera", "Saint Germain", "Itapuã",
    "Jacarandá", "Lago Azul", "Barcelona", "San Marino", "Morada Nobre", "Alameda dos Ipês", "Cidade Jardim",
    "Vitória Régia", "Costa Brava", "Serra Dourada", "Ilha Bela", "Champs Élysées", "Oásis", "Belvedere",
    "Riviera", "Camélias", "Tamarindo", "Maracanã", "Paineiras", "Copacabana", "Veneza", "Florença", "Monte Verde",
    "Topázio", "Esmeralda", "Safira", "Turmalina", "Âmbar", "Coral", "Pérola", "Cristal", "Granada", "Ônix",
    "Acácias", "Magnólias", "Hortênsias", "Orquídeas", "Gardênias", "Violetas", "Begônias", "Azaleias", "Tulipas",
    "Bromélias", "Lírios", "Girassóis", "Margaridas", "Jasmins", "Dálias", "Gérberas", "Cerejeiras", "Laranjeiras",
    "Mangueiras", "Figueiras", "Oliveiras", "Palmeiras", "Coqueiros", "Pinheiros", "Cedros", "Carvalhos", "Sequoias"];
  const PREF = ["Ed.", "Residencial", "Cond.", "Edifício"];

  // Gerador com semente: a maquete é a mesma a cada recarga.
  function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function carteira(n, seed) {
    const r = rnd(seed);
    const out = [];
    for (let i = 0; i < n; i++) {
      const [bairro, la, lo] = BAIRROS[Math.floor(r() * BAIRROS.length)];
      const contrato = r() < 0.78;
      out.push({
        id: i + 1,
        nome: `${PREF[Math.floor(r() * PREF.length)]} ${NOMES[i % NOMES.length]}`,
        bairro,
        lat: la + (r() - 0.5) * 0.022, lng: lo + (r() - 0.5) * 0.022,
        semLocal: false,
        contrato: contrato ? { fim: mesAno(3 + Math.floor(r() * 18)), dias: 90 + Math.floor(r() * 400) } : null,
        prev: contrato ? { proxima: dia(2 + Math.floor(r() * 26)), atraso: 0 } : null,
        chamados: [], orcs: [],
        agua: r() < 0.16 ? [{ nome: "Superior", nivel: 60 + Math.floor(r() * 38), sit: "ok" }, { nome: "Inferior", nivel: 55 + Math.floor(r() * 40), sit: "ok" }] : null,
        ultimaVisita: dia(-Math.floor(4 + r() * 40)),
      });
    }
    return out;
  }
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function mesAno(mais) { const d = new Date(2026, 11, 1); d.setMonth(d.getMonth() + mais); return `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`; }
  function dia(mais) { const d = new Date(2026, 11, 9); d.setDate(d.getDate() + mais); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; }

  // Casos escritos à mão por cima da carteira gerada.
  function casos(lista, tipo) {
    const c = (i) => lista[i];
    if (tipo === "emdia") return lista;
    c(0).nome = "Ed. Aurora"; c(0).bairro = "Moema";
    c(0).agua = [{ nome: "Superior", nivel: 14, sit: "ri" }, { nome: "Inferior", nivel: 71, sit: "ok" }];
    c(0).chamados = [{ num: "#1873", tit: "Nível crítico na caixa superior", prio: "P1", desde: "há 40 min", quem: "Carlos" }];
    c(3).contrato = { fim: "nov/26", dias: -9 }; c(3).prev = { proxima: "—", atraso: 0 };
    c(5).prev = { proxima: dia(-12), atraso: 12 };
    c(7).contrato = { fim: "dez/26", dias: 22 };
    c(9).orcs = [{ num: "ORC-2026/0412", valor: "R$ 3.480,00", dias: 11, tit: "Troca do pressostato" }];
    c(9).prev = { proxima: dia(-5), atraso: 5 };
    c(12).chamados = [{ num: "#1869", tit: "Bomba 2 fazendo barulho", prio: "P3", desde: "ontem", quem: null }];
    c(15).agua = [{ nome: "Superior", nivel: null, sit: "mudo" }];
    c(15).chamados = [{ num: "#1871", tit: "Sensor sem sinal", prio: "P2", desde: "há 3 h", quem: null }];
    c(20).semLocal = true; c(27).semLocal = true;
    if (tipo === "ruim") {
      c(2).agua = [{ nome: "Superior", nivel: 38, sit: "at" }];
      c(4).chamados = [{ num: "#1876", tit: "Sem água no 12º andar", prio: "P1", desde: "há 15 min", quem: null }];
      c(8).prev = { proxima: dia(-20), atraso: 20 }; c(8).orcs = [{ num: "ORC-2026/0398", valor: "R$ 1.250,00", dias: 16, tit: "Limpeza do reservatório" }];
      c(11).contrato = { fim: "dez/26", dias: 8 };
      c(14).chamados = [{ num: "#1875", tit: "Vazamento no barrilete", prio: "P2", desde: "há 1 h", quem: "Rafael" }];
      c(18).prev = { proxima: dia(-3), atraso: 3 };
      c(22).orcs = [{ num: "ORC-2026/0420", valor: "R$ 6.900,00", dias: 9, tit: "Reforma do quadro de comando" }];
    }
    return lista;
  }

  // ===== regras de "pede ação" (as da Hoje/ficha) =====
  function pend(c) {
    const p = [];
    for (const r of c.agua || []) {
      if (r.sit === "ri") p.push({ g: "ri", ic: "droplet", t: `Caixa ${r.nome.toLowerCase()} em ${r.nivel}%` });
      else if (r.sit === "mudo") p.push({ g: "ri", ic: "radio-tower", t: `Sensor da caixa ${r.nome.toLowerCase()} sem sinal` });
      else if (r.sit === "at") p.push({ g: "at", ic: "droplet", t: `Caixa ${r.nome.toLowerCase()} baixa, ${r.nivel}%` });
    }
    for (const ch of c.chamados) p.push({ g: ch.prio === "P1" || ch.prio === "P2" ? "ri" : "at", ic: "siren", t: `Chamado ${ch.num} ${ch.prio}${ch.quem ? "" : ", sem técnico"}` });
    if (c.contrato && c.contrato.dias < 0) p.push({ g: "ri", ic: "file-signature", t: `Contrato venceu em ${c.contrato.fim}` });
    else if (c.contrato && c.contrato.dias <= 30) p.push({ g: "at", ic: "file-signature", t: `Contrato vence em ${c.contrato.dias} dias` });
    if (c.prev && c.prev.atraso > 0) p.push({ g: "at", ic: "repeat", t: `Preventiva atrasada ${c.prev.atraso} dia${c.prev.atraso === 1 ? "" : "s"}` });
    for (const o of c.orcs) if (o.dias > 7) p.push({ g: "at", ic: "file-text", t: `Orçamento sem resposta há ${o.dias} dias` });
    return p.sort((a, b) => (a.g === "ri" ? 0 : 1) - (b.g === "ri" ? 0 : 1));
  }
  function estado(c) {
    const p = pend(c);
    if (p.some(x => x.g === "ri")) return "ri";
    if (p.length) return "at";
    return c.contrato ? "ok" : "av";
  }

  // ===== estado da tela =====
  const st = { pino: "gota", cen: "hoje",filtro: "todos", busca: "", sel: null, quente: null, tec: true, dados: [] };
  let mapa, camada, camTec, marcadores = new Map();

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const ico = (n) => `<i data-lucide="${n}"></i>`;
  const icones = () => window.lucide && lucide.createIcons();

  function montarDados() {
    const n = st.cen === "cheia" ? 80 : 38;
    st.dados = casos(carteira(n, st.cen === "cheia" ? 77 : 21), st.cen);
    for (const c of st.dados) { c.pend = pend(c); c.est = estado(c); }
  }

  function filtrados() {
    const q = norm(st.busca.trim());
    return st.dados.filter(c => {
      if (q && !norm(`${c.nome} ${c.bairro}`).includes(q)) return false;
      if (st.filtro === "acao") return c.est === "ri" || c.est === "at";
      if (st.filtro === "semctr") return !c.contrato;
      return true;
    });
  }
  const ordem = (a, b) => ({ ri: 0, at: 1, ok: 2, av: 3 }[a.est] - { ri: 0, at: 1, ok: 2, av: 3 }[b.est]) || (b.pend.length - a.pend.length) || a.nome.localeCompare(b.nome);

  // ===== cabeça =====
  function cabeca() {
    const d = st.dados, ri = d.filter(c => c.est === "ri").length, at = d.filter(c => c.est === "at").length;
    const acao = ri + at, semCtr = d.filter(c => !c.contrato).length;
    const t = $("#vTitulo"), s = $("#vSub");
    if (!acao) { t.className = "is-ok"; t.innerHTML = `Os <span class="n">${d.length}</span> condomínios estão em dia`; }
    else { t.className = ri ? "is-ri" : "is-at"; t.innerHTML = `<span class="n">${acao}</span> de ${d.length} condomínios ${acao === 1 ? "pede" : "pedem"} ação`; }
    const partes = [];
    if (ri) partes.push(`${ri} urgente${ri === 1 ? "" : "s"}`);
    if (at) partes.push(`${at} de atenção`);
    partes.push(`${d.length - acao} em dia`);
    s.textContent = `${partes.join(" · ")}. ${semCtr} sem contrato.`;
    const n = { todos: d.length, acao, semctr: semCtr };
    $("#filtros").innerHTML = [["todos", "Todos"], ["acao", "Pedem ação"], ["semctr", "Sem contrato"]]
      .map(([k, nm]) => `<button type="button" data-f="${k}" class="${st.filtro === k ? "on" : ""}" aria-pressed="${st.filtro === k}">${nm} <b>${n[k]}</b></button>`).join("");
  }

  // ===== lista =====
  // ===== pinos: três estilos para comparar (seletor "Pino" na barra de exemplo) =====
  const COR = { ri: "#c4372a", at: "#fbb329", ok: "#0d2775", av: "#ffffff" };
  const TINTA = { ri: "#ffffff", at: "#030a26", ok: "#ffffff", av: "#0d2775" };
  const acao = (c) => c.est === "ri" || c.est === "at";
  // Silhueta de prédio, cheia, desenhada para leitura em 14–30 px.
  const PREDIO = "M8 3h8a1 1 0 0 1 1 1v18H7V4a1 1 0 0 1 1-1zM3 10h4v12H2V11a1 1 0 0 1 1-1zM17 13h4a1 1 0 0 1 1 1v8h-5z";
  const JANELAS = "M9.5 6h1.6v1.8H9.5zM12.9 6h1.6v1.8h-1.6zM9.5 10h1.6v1.8H9.5zM12.9 10h1.6v1.8h-1.6zM9.5 14h1.6v1.8H9.5zM12.9 14h1.6v1.8h-1.6zM10.8 18.5h2.4V22h-2.4z";

  function svgGota(c, w) {
    const h = Math.round(w * 1.3), cor = COR[c.est], tin = TINTA[c.est];
    const borda = c.est === "av" ? `stroke="#0d2775" stroke-width="2.4"` : `stroke="#fff" stroke-width="2"`;
    return `<svg class="cm-svg" width="${w}" height="${h}" viewBox="0 0 28 36" aria-hidden="true">
      <path d="M14 34.5S25 22.6 25 13.6A11 11 0 0 0 3 13.6C3 22.6 14 34.5 14 34.5z" fill="${cor}" ${borda}/>
      <g transform="translate(7.6 6.6) scale(.53)"><path d="${PREDIO}" fill="${tin}"/><path d="${JANELAS}" fill="${cor}"/></g></svg>`;
  }
  function svgPredio(c, w) {
    const cor = COR[c.est], borda = c.est === "av" ? "#0d2775" : "#fff";
    return `<svg class="cm-svg" width="${w}" height="${w}" viewBox="0 0 24 24" aria-hidden="true">
      <path d="${PREDIO}" fill="${cor}" stroke="${borda}" stroke-width="${c.est === "av" ? 1.6 : 1.4}" stroke-linejoin="round" paint-order="stroke"/>
      ${w >= 20 ? `<path d="${JANELAS}" fill="${c.est === "av" ? "#0d2775" : "#fff"}" opacity=".9"/>` : ""}</svg>`;
  }
  const badge = (c) => acao(c) && c.pend.length > 1 ? `<b class="cm-badge">${c.pend.length}</b>` : "";

  // O marcador da lista é o mesmo do mapa, menor: quem olha a lista aprende o mapa.
  function mk(c, extra = "") {
    if (st.pino === "etiqueta") return `<span class="cm-sq is-${c.est} ${extra}">${acao(c) ? c.pend.length : ""}</span>`;
    const svg = st.pino === "gota" ? svgGota(c, acao(c) ? 16 : 13) : svgPredio(c, acao(c) ? 20 : 15);
    return `<span class="cm-mkw ${extra}">${svg}</span>`;
  }
  function atualizarLegenda() {
    const ex = (est, n) => ({ est, pend: Array(n).fill({}) });
    document.querySelector(".cm-leg").innerHTML = [[ex("ok", 0), "Em dia"], [ex("av", 0), "Sem contrato"], [ex("at", 2), "Atenção"], [ex("ri", 1), "Urgente"]]
      .map(([c, t]) => `<span>${mk(c, "cm-leg-mk")}${t}</span>`).join("");
  }
  // Faixa de comparação no topo: os três estilos lado a lado, no tamanho do mapa.
  function opcoes() {
    const ex = (est, n, nome) => ({ est, nome, pend: Array(n).fill({}) });
    const amostras = [ex("ri", 1, "Ed. Aurora"), ex("at", 2, "Res. Atlântico"), ex("ok", 0), ex("av", 0)];
    const salva = st.pino;
    const cards = [["gota", "Gota", "Pino clássico com o prédio dentro"], ["predio", "Prédio", "A silhueta do prédio é o marcador"], ["etiqueta", "Etiqueta", "O problema vira placa com o nome"]].map(([k, nm, d]) => {
      st.pino = k;
      const pinos = amostras.map(c => {
        if (k === "etiqueta" && acao(c)) return `<span class="cm-op-tag"><span class="cm-tag is-${c.est}">${esc(c.nome)}<b>${c.pend.length}</b></span></span>`;
        if (k === "etiqueta") return `<span class="cm-sq is-${c.est}"></span>`;
        const g = acao(c);
        const w = k === "gota" ? (g ? 30 : 18) : (g ? 32 : 17);
        const svg = k === "gota" ? svgGota(c, w) : svgPredio(c, w);
        return `<span class="cm-op-pin">${svg}${badge(c)}</span>`;
      }).join("");
      return `<button type="button" class="cm-op${salva === k ? " on" : ""}" data-pino="${k}" aria-pressed="${salva === k}">
        <span class="cm-op-amostra">${pinos}</span><span class="cm-op-txt"><b>${nm}</b>${d}</span></button>`;
    });
    st.pino = salva;
    document.getElementById("opcoes").innerHTML = `<span class="cm-op-tit">Escolha o pino<small>só na maquete</small></span>${cards.join("")}`;
  }
  // Devolve [html, largura, altura, âncora] do pino no mapa.
  function pinoMapa(c) {
    const g = acao(c), sel = st.sel === c.id ? " is-sel" : "", nome = `<span class="cm-pin-nome">${esc(c.nome)}</span>`;
    if (st.pino === "etiqueta") {
      if (!g) return [`<span class="cm-pin is-pq${sel}"><span class="cm-sq is-${c.est}"></span>${nome}</span>`, 12, 12, [6, 6]];
      const html = `<span class="cm-pin is-tag${sel}"><span class="cm-tag is-${c.est}">${esc(c.nome)}<b>${c.pend.length}</b></span></span>`;
      return [html, 0, 0, [0, 0]];
    }
    if (st.pino === "gota") {
      const w = g ? 30 : 18, h = Math.round(w * 1.3);
      return [`<span class="cm-pin is-gota ${g ? "" : "is-pq"}${sel}" style="width:${w}px;height:${h}px">${svgGota(c, w)}${badge(c)}${nome}</span>`, w, h, [w / 2, h]];
    }
    const w = g ? 32 : 17;
    return [`<span class="cm-pin is-predio ${g ? "" : "is-pq"}${sel}" style="width:${w}px;height:${w}px">${svgPredio(c, w)}${badge(c)}${nome}</span>`, w, w, [w / 2, w - 1]];
  }
  function linha(c) {
    let txt;
    if (c.pend.length) {
      const p = c.pend[0];
      txt = `<span class="cm-it-txt is-${p.g}">${esc(p.t)}${c.pend.length > 1 ? ` <em>e mais ${c.pend.length - 1}</em>` : ""}</span>`;
    } else if (c.contrato) txt = `<span class="cm-it-txt">Contrato até ${c.contrato.fim} · próxima preventiva ${c.prev.proxima}</span>`;
    else txt = `<span class="cm-it-txt">Sem contrato · última visita ${c.ultimaVisita}</span>`;
    return `<button type="button" class="cm-it${st.sel === c.id ? " is-sel" : ""}" data-id="${c.id}">
      ${mk(c, "cm-it-mk")}<span class="cm-it-nome">${esc(c.nome)}</span><span class="cm-it-bairro">${esc(c.bairro)}</span>${txt}</button>`;
  }
  function lista() {
    const l = filtrados().sort(ordem);
    const noMapa = l.filter(c => !c.semLocal), sem = l.filter(c => c.semLocal);
    const acao = noMapa.filter(c => c.est === "ri" || c.est === "at"), resto = noMapa.filter(c => c.est === "ok" || c.est === "av");
    let h = "";
    if (!l.length) h = `<div class="cm-vazio"><b>${st.busca ? "Nenhum condomínio com esse nome ou bairro." : st.filtro === "acao" ? "Nada pedindo ação agora." : "Nenhum condomínio aqui."}</b>${st.busca ? "Confira a grafia ou limpe a busca." : ""}</div>`;
    if (acao.length) h += `<h3 class="cm-grupo">Pedem ação <b>${acao.length}</b></h3>` + acao.map(linha).join("");
    if (resto.length) h += `<h3 class="cm-grupo">${acao.length ? "Em dia" : "Condomínios"} <b>${resto.length}</b></h3>` + resto.map(linha).join("");
    if (sem.length) h += `<div class="cm-sem"><b>${sem.length} sem endereço no mapa</b><ul>${sem.map(c => `<li><span>${esc(c.nome)}</span><a href="#" data-cad="${c.id}">Cadastrar endereço</a></li>`).join("")}</ul></div>`;
    $("#lista").innerHTML = h;
    icones();
  }

  // ===== mapa: dois motores atrás da mesma interface =====
  // "atual" = Leaflet + imagens da Esri (o de hoje). "novo" = MapLibre +
  // OpenFreeMap, vetorial, com as cores pintadas por nós (estiloNosso).
  const Z = { ri: 900, at: 600, ok: 0, av: -100 };
  const TECS = [["Carlos Técnico", -23.598, -46.655, "há 2 min"], ["Rafael Souza", -23.531, -46.58, "há 6 min"], ["Marcos Lima", -23.65, -46.56, "há 1 h"]];
  let motor = null;
  const largo = () => $("#mapa").clientWidth > 560;

  const motorAtual = {
    criar() {
      mapa = L.map("mapa", { zoomControl: true, attributionControl: true, zoomSnap: 0.5 }).setView([-23.57, -46.64], 11);
      L.tileLayer("https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "© Esri · © OpenStreetMap", className: "cm-esri" }).addTo(mapa);
      camada = L.layerGroup().addTo(mapa);
      camTec = L.layerGroup();
      mapa.on("zoomend", () => this.perto());
      mapa.on("moveend zoomend", () => requestAnimationFrame(rotulos));
      this.perto();
      return Promise.resolve();
    },
    perto() { $("#mapa").classList.toggle("is-perto", mapa.getZoom() >= 13.5); },
    destruir() { mapa.remove(); mapa = null; },
    limpar() { camada.clearLayers(); },
    pino(c, html, w, h, ancora, z) {
      const m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: "", html, iconSize: [w, h], iconAnchor: ancora }), keyboard: true, title: c.nome, zIndexOffset: z }).addTo(camada);
      m.on("click", () => escolher(c.id, false));
      m.on("mouseover", () => acender(c.id, true));
      m.on("mouseout", () => acender(c.id, false));
      return { el: () => m.getElement(), z: (n) => m.setZIndexOffset(n) };
    },
    enquadrar(pts) {
      mapa.fitBounds(pts, largo() ? { paddingTopLeft: [50, 60], paddingBottomRight: [190, 60], maxZoom: 14 } : { padding: [24, 24], maxZoom: 14 });
    },
    voar(c) {
      const z = Math.max(mapa.getZoom(), 14);
      const pt = mapa.project([c.lat, c.lng], z).add(largo() ? [190, 0] : [0, 120]);
      mapa.flyTo(mapa.unproject(pt, z), z, { duration: 0.6 });
    },
    tecnicos(on) {
      camTec.clearLayers();
      if (!on) { camTec.remove(); return; }
      TECS.forEach(([nome, la, lo, visto]) => {
        L.marker([la, lo], { icon: L.divIcon({ className: "", html: tecHtml(nome, visto), iconSize: [26, 26], iconAnchor: [13, 13] }), zIndexOffset: 1000 }).addTo(camTec);
      });
      camTec.addTo(mapa);
    },
  };

  const motorNovo = {
    marcas: [], tecs: [],
    async criar() {
      maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
      const r = await fetch("https://tiles.openfreemap.org/styles/positron");
      if (!r.ok) throw new Error("estilo " + r.status);
      const estilo = estiloNosso(await r.json());
      mapa = new maplibregl.Map({
        container: "mapa", style: estilo, center: [-46.64, -23.57], zoom: 10.6, maxZoom: 18.5, minZoom: 8,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      });
      mapa.touchZoomRotate.disableRotation();
      mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      mapa.on("zoom", () => this.perto());
      mapa.on("moveend", () => requestAnimationFrame(rotulos));
      this.perto();
      await new Promise((ok) => mapa.once("load", ok));
    },
    perto() { $("#mapa").classList.toggle("is-perto", mapa.getZoom() >= 13.5); },
    destruir() { this.marcas = []; this.tecs = []; mapa.remove(); mapa = null; },
    limpar() { this.marcas.forEach(m => m.remove()); this.marcas = []; },
    pino(c, html, w, h, ancora, z) {
      const el = document.createElement("div");
      el.className = "cm-ml-mk";
      el.innerHTML = html;
      el.title = c.nome;
      el.style.width = w + "px"; el.style.height = h + "px";
      el.style.zIndex = String(1000 + z);
      el.addEventListener("click", (e) => { e.stopPropagation(); escolher(c.id, false); });
      el.addEventListener("mouseenter", () => acender(c.id, true));
      el.addEventListener("mouseleave", () => acender(c.id, false));
      const m = new maplibregl.Marker({ element: el, anchor: "top-left", offset: [-ancora[0], -ancora[1]] }).setLngLat([c.lng, c.lat]).addTo(mapa);
      this.marcas.push(m);
      return { el: () => el, z: (n) => { el.style.zIndex = String(1000 + n); } };
    },
    enquadrar(pts) {
      const b = new maplibregl.LngLatBounds();
      pts.forEach(([la, lo]) => b.extend([lo, la]));
      mapa.fitBounds(b, { padding: largo() ? { top: 60, left: 50, bottom: 60, right: 190 } : 24, maxZoom: 14, duration: 0 });
    },
    voar(c) {
      mapa.flyTo({ center: [c.lng, c.lat], zoom: Math.max(mapa.getZoom(), 14), offset: largo() ? [-190, 0] : [0, -120], duration: 700, essential: true });
    },
    tecnicos(on) {
      this.tecs.forEach(m => m.remove()); this.tecs = [];
      if (!on) return;
      TECS.forEach(([nome, la, lo, visto]) => {
        const el = document.createElement("div");
        el.className = "cm-ml-mk"; el.style.zIndex = "3000";
        el.innerHTML = tecHtml(nome, visto);
        this.tecs.push(new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([lo, la]).addTo(mapa));
      });
    },
  };

  // O positron do OpenFreeMap repintado com a paleta do admin: o fundo some,
  // a água e as ruas ficam como referência, e cor forte só nos nossos pinos.
  function estiloNosso(s) {
    const P = {
      fundo: "#eef0f4", quadra: "#e7eaf0", agua: "#c8d4e6", parque: "#e1e7e2", predio: "#dfe3ea",
      rua: "#ffffff", ruaBorda: "#d7dce5", via: "#ffffff", viaBorda: "#c9d0dc",
      texto: "#6b7799", textoForte: "#414f74", halo: "#f3f5f9",
    };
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
      else if (/boundary/.test(id)) { p["line-color"] = "#b9c1d0"; }
      if (l.type === "symbol") {
        // Nome de cidade e bairro é referência, não assunto: claro e pequeno,
        // para não disputar com o nome dos condomínios.
        const forte = /label_city|label_town/.test(id);
        p["text-color"] = forte ? "#7c87a6" : P.texto;
        if (forte && l.layout) l.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 8, 11, 12, 13, 15, 14];
        p["text-halo-color"] = P.halo;
        p["text-halo-width"] = 1.4;
        if (l.layout && l.layout["text-font"]) l.layout["text-font"] = [forte ? "Noto Sans Bold" : "Noto Sans Regular"];
      }
    }
    return s;
  }
  function tecHtml(nome, visto) {
    const ini = nome.split(" ").map(x => x[0]).join("");
    return `<span class="cm-tec-w"><span class="cm-tec">${esc(ini)}</span><span class="cm-tec-dica">${esc(nome)} · visto ${esc(visto)}</span></span>`;
  }

  async function trocarMotor(qual) {
    if (motor) { motor.destruir(); $("#mapa").innerHTML = ""; $("#mapa").className = "cm-mapa"; }
    st.motor = qual;
    document.querySelectorAll("[data-motor]").forEach(b => { b.classList.toggle("on", b.dataset.motor === qual); b.setAttribute("aria-pressed", b.dataset.motor === qual); });
    $("#mapa").classList.toggle("is-novo", qual === "novo");
    motor = qual === "novo" ? motorNovo : motorAtual;
    try { await motor.criar(); }
    catch (err) {
      // Reserva: o fundo novo não carregou, volta para o de hoje sem quebrar a tela.
      console.warn("mapa novo falhou, usando o atual:", err);
      if (mapa) { try { motor.destruir(); } catch (_) {} }
      $("#mapa").innerHTML = ""; $("#mapa").className = "cm-mapa";
      motor = motorAtual; st.motor = "atual";
      document.querySelectorAll("[data-motor]").forEach(b => b.classList.toggle("on", b.dataset.motor === "atual"));
      await motor.criar();
    }
    pinos(true);
    motor.tecnicos(st.tec);
  }

  function pinos(enquadrar) {
    motor.limpar(); marcadores.clear();
    const l = filtrados().filter(c => !c.semLocal).sort(ordem).reverse();   // urgentes por cima
    for (const c of l) {
      const [html, w, h, ancora] = pinoMapa(c);
      marcadores.set(c.id, motor.pino(c, html, w, h, ancora, Z[c.est]));
    }
    if (enquadrar && l.length) motor.enquadrar(l.map(c => [c.lat, c.lng]));
    requestAnimationFrame(rotulos);
  }
  // Nome escrito só onde cabe: urgente primeiro; o que encostaria num nome
  // já escrito fica para o hover (ou para o zoom).
  function rotulos() {
    const vistos = [];
    const els = [...document.querySelectorAll(".cm-pin-nome")].reverse();   // camada vem do fim para o começo: urgentes primeiro
    for (const el of els) {
      el.classList.remove("is-cede");
      if (getComputedStyle(el).display === "none") continue;
      const r = el.getBoundingClientRect();
      if (vistos.some(v => r.left < v.right + 4 && r.right + 4 > v.left && r.top < v.bottom + 2 && r.bottom + 2 > v.top)) { el.classList.add("is-cede"); continue; }
      vistos.push(r);
    }
  }
  // Lista ↔ mapa: o mesmo condomínio acende nos dois.
  function acender(id, on) {
    st.quente = on ? id : null;
    const m = marcadores.get(id);
    m?.el()?.querySelector(".cm-pin")?.classList.toggle("is-quente", on);
    document.querySelector(`.cm-it[data-id="${id}"]`)?.classList.toggle("is-quente", on);
    if (on && m) m.z(2000); else if (m) { const c = st.dados.find(x => x.id === id); m.z(Z[c.est]); }
  }

  function escolher(id, voar) {
    st.sel = id;
    const c = st.dados.find(x => x.id === id);
    document.querySelectorAll(".cm-it.is-sel").forEach(e => e.classList.remove("is-sel"));
    const it = document.querySelector(`.cm-it[data-id="${id}"]`);
    it?.classList.add("is-sel");
    it?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    document.querySelectorAll(".cm-pin.is-sel").forEach(e => e.classList.remove("is-sel"));
    marcadores.get(id)?.el()?.querySelector(".cm-pin")?.classList.add("is-sel");
    ficha(c);
    // Desloca o centro para a esquerda: a ficha ocupa a direita do mapa.
    if (voar && !c.semLocal) motor.voar(c);
  }
  function fechar() {
    st.sel = null;
    $("#ficha").hidden = true;
    document.querySelectorAll(".is-sel").forEach(e => e.classList.remove("is-sel"));
  }

  function ficha(c) {
    const f = $("#ficha");
    const frase = c.pend.length
      ? `<p class="cm-f-frase is-${c.est}">${c.pend.map(p => esc(p.t)).join("<br>")}</p>`
      : `<p class="cm-f-frase is-ok">${c.contrato ? "Tudo em dia" : "Sem pendências · cliente sem contrato"}</p>`;
    const g = (ics) => (c.pend.find(p => ics.includes(p.ic)) || {}).g || "";
    const lin = (cls, ic, rot, val) => `<div class="cm-f-lin ${cls ? "is-" + cls : ""}">${ico(ic)}<span class="cm-f-rot">${rot}</span><div class="cm-f-val">${val}</div></div>`;

    const ctr = c.contrato
      ? (c.contrato.dias < 0 ? `<b>Venceu em ${c.contrato.fim}</b><small>Renovar ou encerrar</small>` : c.contrato.dias <= 30 ? `<b>Vence em ${c.contrato.dias} dias</b><small>Até ${c.contrato.fim}</small>` : `Ativo até ${c.contrato.fim}`)
      : `Sem contrato<small>Atendido por orçamento avulso · última visita ${c.ultimaVisita}</small>`;
    const prev = c.prev ? (c.prev.atraso ? `<b>Atrasada ${c.prev.atraso} dia${c.prev.atraso === 1 ? "" : "s"}</b><small>Era para ${c.prev.proxima}</small>` : `Próxima em ${c.prev.proxima}`) : `Nenhuma cadastrada`;
    const chs = c.chamados.length
      ? c.chamados.map(ch => `<b>${esc(ch.num)} ${esc(ch.prio)}</b> · ${esc(ch.tit)}<small>Aberto ${esc(ch.desde)} · ${ch.quem ? `com ${esc(ch.quem)}` : "ninguém assumiu"}</small>`).join("")
      : "Nenhum aberto";
    const orcs = c.orcs.length
      ? c.orcs.map(o => `${o.dias > 7 ? "<b>" : ""}${esc(o.tit)}${o.dias > 7 ? "</b>" : ""} · <span class="num">${esc(o.valor)}</span><small>${esc(o.num)} · enviado há ${o.dias} dias, sem resposta</small>`).join("")
      : "Nenhum esperando resposta";
    const agua = c.agua
      ? `<div class="cm-f-res">${c.agua.map(r => `<span class="cm-f-tq is-${r.sit}"><i style="--n:${r.nivel ?? 100}%"></i>${esc(r.nome)} <b>${r.nivel == null ? "—" : r.nivel + "%"}</b></span>`).join("")}</div>`
      : `Sem telemetria`;

    f.innerHTML = `
      <header class="cm-f-cab"><h3>${esc(c.nome)}</h3><p>${esc(c.bairro)} · São Paulo</p>
        <button type="button" class="bt fant fechar" data-fechar aria-label="Fechar">${ico("x")}</button></header>
      ${frase}
      <div class="cm-f-corpo">
        ${lin(g(["file-signature"]), "file-signature", "Contrato", ctr)}
        ${lin(g(["repeat"]), "repeat", "Preventiva", prev)}
        ${lin(g(["siren"]), "siren", "Chamados", chs)}
        ${lin(g(["file-text"]), "file-text", "Orçamentos", orcs)}
        ${lin(g(["droplet", "radio-tower"]), "droplet", "Água", agua)}
      </div>
      <footer class="cm-f-pe">
        <button type="button" class="bt pri">Abrir ficha completa${ico("arrow-right")}</button>
        <button type="button" class="bt">${ico("plus")}Chamado</button>
      </footer>`;
    f.hidden = false;
    icones();
  }

  // ===== eventos =====
  function tudo(enquadrar) { cabeca(); lista(); pinos(enquadrar); if (st.sel) { const c = st.dados.find(x => x.id === st.sel); if (c && filtrados().includes(c)) ficha(c); else fechar(); } }

  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-f]");
    if (f) { st.filtro = f.dataset.f; tudo(true); return; }
    const it = e.target.closest(".cm-it");
    if (it) { escolher(Number(it.dataset.id), true); return; }
    if (e.target.closest("[data-fechar]")) { fechar(); return; }
    if (e.target.closest("[data-cad]")) { e.preventDefault(); return; }
    const pn = e.target.closest("[data-pino]");
    if (pn) {
      document.querySelectorAll("[data-pino]").forEach(b => b.classList.toggle("on", b === pn));
      st.pino = pn.dataset.pino; opcoes(); atualizarLegenda(); lista(); pinos(false);
      document.querySelectorAll("[data-pino]").forEach(b => { b.classList.toggle("on", b.dataset.pino === st.pino); b.setAttribute("aria-pressed", b.dataset.pino === st.pino); });
      return;
    }
    const cen = e.target.closest("[data-cen]");
    if (cen) {
      document.querySelectorAll("[data-cen]").forEach(b => b.classList.toggle("on", b === cen));
      st.cen = cen.dataset.cen; st.sel = null; $("#ficha").hidden = true; montarDados(); tudo(true);
    }
  });
  $("#lista").addEventListener("mouseover", (e) => { const it = e.target.closest(".cm-it"); if (it && Number(it.dataset.id) !== st.quente) { if (st.quente) acender(st.quente, false); acender(Number(it.dataset.id), true); } });
  $("#lista").addEventListener("mouseleave", () => { if (st.quente) acender(st.quente, false); });
  $("#busca").addEventListener("input", (e) => { st.busca = e.target.value; tudo(false); });
  $("#btTec").addEventListener("click", (e) => {
    st.tec = !st.tec; e.currentTarget.setAttribute("aria-pressed", st.tec);
    motor.tecnicos(st.tec);
  });
  document.querySelectorAll("[data-motor]").forEach(b => b.addEventListener("click", () => { if (b.dataset.motor !== st.motor) trocarMotor(b.dataset.motor); }));
  $("#btTudo").addEventListener("click", () => { fechar(); pinos(true); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && st.sel) fechar(); });

  montarDados();
  atualizarLegenda();
  opcoes();
  icones();
  cabeca(); lista();
  trocarMotor("novo");
})();
