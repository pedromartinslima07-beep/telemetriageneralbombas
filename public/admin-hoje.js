// ============================================================
// HOJE — mapa do dia, linha do dia por técnico e os próximos dias
// (10/12/2026, maquete /dev/_hoje-preview.html aprovada com "Semana")
// ============================================================
//
// A tela Hoje é montada por renderInicio (admin-carteira.js). Este arquivo
// só entrega três pedaços dela e cuida do mapa:
//   · _hjCamadasHtml / _hjMapaDepois — "O dia no mapa": os prédios da fila
//     (o pino Gota de Condomínios, pela cor da linha mais grave), as visitas de
//     hoje com o horário embaixo do pino e os técnicos pelo GPS;
//   · _hjDiaHtml — "Equipe hoje" como linha do tempo, um trilho por técnico;
//   · _hjSemanaHtml — "Próximos dias": a agenda de hoje a +6 dias.
//
// ⚠️ NENHUMA REGRA NOVA. A cor do pino vem de _icFila (as mesmas regras da
// fila), a visita é do técnico pelo mesmo critério da antiga "Equipe hoje"
// (técnico do chamado ou responsável = tecnicos.usuario_id), e a semana é o
// GET /agenda que a tela Agenda já usa.
//
// ⚠️ O MAPA NÃO É REFEITO A CADA DESENHO. renderInicio troca o innerHTML da
// tela quando o dado muda (o polling é de 7 s). O mapa mora num elemento
// próprio (_hjMapaCx) que é recolocado no lugar marcado (.hj-mapa-slot) depois
// de cada troca; os pinos só são refeitos quando o que eles mostram mudou.
//
// ⚠️ Fundo: o mesmo MapLibre + OpenFreeMap de Condomínios, carregado só quando
// a Hoje abre (GBMapaBase, exportado por admin-condo-mapa.js). Se não carregar
// em 12 s, o quadro diz que o mapa não veio e o resto da tela continua.

let _hjMapaCx = null;          // o elemento que sobrevive aos redesenhos
let _hjMapa = null;            // maplibregl.Map
let _hjMapaEstado = "nada";    // nada · carregando · ok · erro
let _hjMarcas = [];
let _hjAssinatura = "";
let _hjTam = "";
let _hjSel = null;             // condomínio com o balão aberto
let _hjRota = null;            // técnico com o caminho desenhado
let _hjQuente = null;
let _hjEnquadrado = false;
const _hjCam = (() => {
  // "resolver" (10/12/2026): a papelada (O.S. a enviar, nota a emitir,
  // contrato vencido) virou camada própria, desligada. Com ela no "Pede ação",
  // o mapa da carteira real ficou com ~40 gotas cinza e escondia o urgente.
  const pad = { acao: true, visitas: true, tec: true, resolver: false, carteira: false };
  try { return Object.assign(pad, JSON.parse(localStorage.getItem("gb_hj_camadas") || "{}")); } catch (_) { return pad; }
})();
const _HJ_CAMADAS = [["acao", "Pede ação", "triangle-alert"], ["visitas", "Visitas de hoje", "wrench"], ["tec", "Técnicos", "hard-hat"],
  ["resolver", "Para resolver", "clipboard-list"], ["carteira", "Carteira toda", "building-2"]];

const _hjEsc = (s) => (typeof _cfEsc === "function" ? _cfEsc(s) : String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
const _hjIco = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
const _HJ_SP = 3 * 3600 * 1000;  // São Paulo, -03:00 fixo desde 2019
const _hjDiaSP = (iso) => new Date(new Date(iso).getTime() - _HJ_SP).toISOString().slice(0, 10);
// Hora decimal no relógio de São Paulo (14:30 → 14.5).
function _hjHoraSP(iso) {
  const d = new Date(new Date(iso).getTime() - _HJ_SP);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
}
const _hjHM = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const _hjHMdec = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const _hjLimpo = (t) => String(t || "").replace(/^\[exemplo\]\s*/i, "");

// ===== a equipe do dia (usado pelo trilho e pelo mapa) =====

// Cada técnico com o estado de agora e as visitas de hoje; o que sobra da
// agenda do dia vai para `resto`. Mesmo critério da antiga "Equipe hoje".
function _hjEquipe() {
  const tecs = (Array.isArray(_tecnicosData) ? _tecnicosData : []).filter(t => t.cargo === "tecnico" && t.ativo !== false);
  const agenda = Array.isArray(_icAgendaHoje) ? _icAgendaHoje : [];
  const abertos = (_chamadosData || []).filter(ch => _chEmAberto(ch.status) && !(typeof _chEhPreventiva === "function" && _chEhPreventiva(ch)));
  const locs = Array.isArray(_tecLocs) ? _tecLocs : [];
  const usados = new Set();
  const lista = tecs.map(t => {
    const meus = abertos.filter(ch => Number(ch.tecnico_id) === Number(t.id));
    const agora = meus.find(ch => ch.tecnico_chegou_em) || meus.find(ch => ch.tecnico_a_caminho_em);
    const loc = locs.find(l => Number(l.tecnico_id) === Number(t.id));
    const ag = agenda.filter(it => !usados.has(it) && (
      (it.chamado_tecnico_id != null && Number(it.chamado_tecnico_id) === Number(t.id))
      || (t.usuario_id != null && it.responsavel_id != null && Number(it.responsavel_id) === Number(t.usuario_id))));
    ag.forEach(it => usados.add(it));
    let estado, cor;
    if (agora?.tecnico_chegou_em) { estado = `Em atendimento · ${agora.condominio_nome || "prédio"}`; cor = "info"; }
    else if (agora) { estado = `A caminho · ${agora.condominio_nome || "prédio"}`; cor = "at"; }
    else if (meus.length) { estado = `${meus.length} chamado${meus.length === 1 ? "" : "s"} com ele`; cor = "cz"; }
    else { estado = ag.length ? "Livre agora" : "Livre"; cor = "ok"; }
    const ini = String(t.nome || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
    return { t, ini, estado, cor, loc, ag };
  });
  return { lista, resto: agenda.filter(it => !usados.has(it)) };
}

function _hjEstadoVisita(it) {
  if (it.concluido) return "feita";
  if (it.dia_inteiro || !it.inicio) return "depois";
  const ini = new Date(it.inicio).getTime();
  const fim = it.fim ? new Date(it.fim).getTime() : ini + 3600000;
  const agora = Date.now();
  return agora >= ini && agora < fim ? "agora" : agora >= fim ? "passou" : "depois";
}

// ===== EQUIPE HOJE: a linha do dia =====

function _hjDiaHtml() {
  const verAgenda = typeof _navSecaoVisivel !== "function" || _navSecaoVisivel("agenda");
  const { lista, resto } = _hjEquipe();
  if (!lista.length && !verAgenda) return "";
  const comHora = (it) => !it.dia_inteiro && it.inicio;
  const todos = lista.flatMap(x => x.ag).filter(comHora);
  // 8h às 18h, crescendo só se houver visita fora: cada hora a mais aperta
  // os blocos, e o nome do prédio é o que se lê primeiro.
  let h0 = 8, h1 = 18;
  for (const it of todos) {
    h0 = Math.min(h0, Math.floor(_hjHoraSP(it.inicio)));
    h1 = Math.max(h1, Math.ceil(_hjHoraSP(it.fim || new Date(new Date(it.inicio).getTime() + 3600000).toISOString())));
  }
  h1 = Math.min(h1, 24);
  const pos = (h) => Math.max(0, Math.min(100, ((h - h0) / (h1 - h0)) * 100));
  const agoraH = _hjHoraSP(new Date().toISOString());

  const horas = [];
  for (let h = h0 + 1; h < h1; h++) horas.push(`<span style="left:${pos(h)}%">${h}h</span>`);

  const bloco = (it) => {
    const e = _hjEstadoVisita(it);
    const a = _hjHoraSP(it.inicio);
    const b = it.fim ? _hjHoraSP(it.fim) : a + 1;
    const urg = !it.concluido && String(it.chamado_prioridade || "").toLowerCase() === "p1";
    const acao = it.chamado_id ? `data-ic-chamado="${it.chamado_id}"` : `data-ic-secao="agenda"`;
    const titulo = _hjLimpo(it.titulo);
    return `<button type="button" class="hj-bl is-${e}${urg ? " is-urg" : ""}" ${acao}${it.condominio_id ? ` data-hj-c="${it.condominio_id}"` : ""}
        style="left:${pos(a)}%;width:calc(${Math.max(pos(b) - pos(a), 2.5)}% - 3px)" title="${_hjEsc(`${_hjHM(it.inicio)} · ${it.condominio_nome ? it.condominio_nome + " · " : ""}${titulo}`)}">
        <span class="hj-bl-h">${e === "feita" ? _hjIco("check") : ""}${_hjHM(it.inicio)}</span>
        <span class="hj-bl-n">${_hjEsc(it.condominio_nome || titulo)}</span>
        ${it.condominio_nome ? `<span class="hj-bl-t">${_hjEsc(titulo)}</span>` : ""}
      </button>`;
  };

  const feitas = todos.filter(it => it.concluido).length;
  // Quem tem visita hoje primeiro; quem está livre e sem nada, embaixo.
  const peso = (x) => (x.ag.some(comHora) ? 0 : 1);
  const lanes = [...lista].sort((a, b) => peso(a) - peso(b)).map(x => {
    const blocos = x.ag.filter(comHora).sort((a, b) => new Date(a.inicio) - new Date(b.inicio)).map(bloco).join("");
    return `<div class="hj-lane${blocos ? "" : " is-vazia"}" data-hj-tec="${x.t.id}">
        <div class="hj-lane-quem">
          <span class="hj-av">${_hjEsc(x.ini)}</span>
          <span class="hj-lane-txt"><b>${_hjEsc(x.t.nome)}</b>
            <small><i class="hj-pt is-${x.cor}"></i>${_hjEsc(x.estado)}</small>
            ${x.loc?.capturada_em ? `<small class="hj-visto">visto ${_icHa(x.loc.capturada_em)}</small>` : ""}</span>
        </div>
        <div class="hj-trilho">${blocos || (verAgenda ? `<span class="hj-trilho-vazio">Nada marcado hoje</span>` : "")}</div>
      </div>`;
  }).join("");

  // O dia todo (de qualquer um) e o que não é de técnico nenhum.
  const soltos = [...lista.flatMap(x => x.ag.filter(it => !comHora(it)).map(it => ({ it, quem: x.t.nome }))), ...resto.map(it => ({ it, quem: null }))]
    .sort((a, b) => (a.it.dia_inteiro ? 0 : 1) - (b.it.dia_inteiro ? 0 : 1) || new Date(a.it.inicio || 0) - new Date(b.it.inicio || 0));
  let rodape = "";
  if (verAgenda) {
    if (_icAgendaHoje === null && !_icErros.has("agenda")) {
      rodape = `<div class="hj-esq is-curto" aria-busy="true"><div class="hj-esq-linha"><span class="hj-esq-txt"><i></i><i></i></span></div></div>`;
    } else if (_icErros.has("agenda")) {
      rodape = `<p class="hj-nada">Não consegui carregar a agenda.</p>`;
    } else if (soltos.length) {
      rodape = `<div class="hj-soltos"><span class="hj-eq-rot">Sem hora ou sem técnico</span><ul>${soltos.slice(0, 6).map(({ it, quem }) =>
        `<li><button type="button" ${it.chamado_id ? `data-ic-chamado="${it.chamado_id}"` : `data-ic-secao="agenda"`}${it.condominio_id ? ` data-hj-c="${it.condominio_id}"` : ""} class="${it.concluido ? "is-feito" : ""}">
          ${_hjIco(_HJ_TIPO[it.tipo]?.ic || "calendar")}${it.dia_inteiro || !it.inicio ? `<em>dia todo</em>` : `<time>${_hjHM(it.inicio)}</time>`}
          <span>${_hjEsc(_hjLimpo(it.titulo))}${it.condominio_nome ? ` · ${_hjEsc(it.condominio_nome)}` : ""}${quem ? ` · ${_hjEsc(quem.split(/\s+/)[0])}` : ""}</span></button></li>`).join("")}
        ${soltos.length > 6 ? `<li><button type="button" class="hj-link" data-ic-secao="agenda">e mais ${soltos.length - 6}</button></li>` : ""}</ul></div>`;
    } else if (!todos.length) {
      rodape = `<p class="hj-nada">Nada marcado na agenda para hoje.</p>`;
    }
  }
  const mostraAgora = agoraH > h0 && agoraH < h1 && lanes;
  return `<section class="hj-bloco hj-dia-bloco" aria-labelledby="hjEqT">
      <div class="hj-bloco-cab"><h3 id="hjEqT">Equipe hoje</h3>
        ${todos.length ? `<span class="hj-sub">${feitas} de ${todos.length} visita${todos.length === 1 ? "" : "s"} feita${todos.length === 1 ? "" : "s"}</span>` : ""}
        ${verAgenda ? `<button type="button" class="hj-link" data-ic-secao="agenda">Agenda${_hjIco("arrow-right")}</button>` : ""}</div>
      ${lanes ? `<div class="hj-dia-rolo"><div class="hj-dia-corpo" style="--h:${h1 - h0};--x:${mostraAgora ? pos(agoraH) : 0}">
          <div class="hj-horas"><div></div><div class="hj-horas-reg">${horas.join("")}</div></div>
          ${lanes}
          ${mostraAgora ? `<div class="hj-agora"><time>${_hjHMdec(agoraH)}</time></div>` : ""}
        </div></div>` : ""}
      ${rodape}
    </section>`;
}

// ===== PRÓXIMOS DIAS: a semana =====

const _HJ_TIPO = {
  visita: { ic: "wrench" }, reuniao: { ic: "users" }, pagamento: { ic: "landmark" }, financeiro: { ic: "landmark" },
  faturamento: { ic: "receipt" }, retorno: { ic: "rotate-ccw" }, contrato: { ic: "file-signature" },
  preventiva: { ic: "repeat" }, outro: { ic: "calendar" },
};
const _HJ_DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function _hjSemanaHtml() {
  if (typeof _navSecaoVisivel === "function" && !_navSecaoVisivel("agenda")) return "";
  const hoje = _icHojeISO();
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${hoje}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d;
  });
  const ult = dias[6];
  const cab = `<div class="hj-bloco-cab"><h3 id="hjSemT">Próximos dias</h3>
      <span class="hj-sub">de hoje a ${_HJ_DIAS[ult.getUTCDay()]}, ${ult.getUTCDate()}</span>
      <button type="button" class="hj-link" data-ic-secao="agenda">Agenda completa${_hjIco("arrow-right")}</button></div>`;
  let corpo;
  if (_icAgendaSemana === null && !_icErros.has("agenda")) {
    corpo = `<div class="hj-esq" aria-busy="true" aria-label="Carregando"><div class="hj-esq-linha"><span class="hj-esq-ic"></span><span class="hj-esq-txt"><i></i><i></i></span><span class="hj-esq-bt"></span></div></div>`;
  } else if (_icErros.has("agenda")) {
    corpo = `<p class="hj-nada">Não consegui carregar a agenda.</p>`;
  } else {
    const porDia = new Map();
    for (const it of _icAgendaSemana || []) {
      const k = _hjDiaSP(it.inicio);
      if (!porDia.has(k)) porDia.set(k, []);
      porDia.get(k).push(it);
    }
    const MAX = 6;
    corpo = `<div class="hj-semana">${dias.map((d, i) => {
      const k = d.toISOString().slice(0, 10);
      const itens = (porDia.get(k) || []).sort((a, b) => (b.dia_inteiro - a.dia_inteiro) || new Date(a.inicio) - new Date(b.inicio));
      const fds = d.getUTCDay() === 0 || d.getUTCDay() === 6;
      const li = (it) => {
        const acao = it.chamado_id ? `data-ic-chamado="${it.chamado_id}"` : it.contrato_id && it.condominio_id
          ? `data-ic-contrato="${it.contrato_id}" data-ic-contrato-condo="${it.condominio_id}"` : `data-ic-secao="agenda"`;
        const alerta = !it.concluido && (it.tipo === "contrato" || String(it.chamado_prioridade || "").toLowerCase() === "p1");
        return `<li><button type="button" class="is-${_hjEsc(it.tipo || "outro")}${it.concluido ? " is-feito" : ""}${alerta ? " is-alerta" : ""}" ${acao}${it.condominio_id ? ` data-hj-c="${it.condominio_id}"` : ""}>
            ${_hjIco(_HJ_TIPO[it.tipo]?.ic || "calendar")}
            <span>${it.dia_inteiro || !it.inicio ? "" : `<time>${_hjHM(it.inicio)}</time> `}${_hjEsc(_hjLimpo(it.titulo))}${it.condominio_nome ? `<small>${_hjEsc(it.condominio_nome)}</small>` : ""}</span>
          </button></li>`;
      };
      return `<div class="hj-sd${i === 0 ? " is-hoje" : ""}${fds ? " is-fds" : ""}">
          <div class="hj-sd-cab"><span>${i === 0 ? "Hoje" : i === 1 ? "Amanhã" : _HJ_DIAS[d.getUTCDay()]}</span><b>${d.getUTCDate()}</b></div>
          ${itens.length ? `<ul>${itens.slice(0, MAX).map(li).join("")}${itens.length > MAX
            ? `<li><button type="button" class="hj-sd-mais" data-ic-secao="agenda">e mais ${itens.length - MAX}</button></li>` : ""}</ul>`
            : `<p class="hj-sd-nada">Nada marcado</p>`}
        </div>`;
    }).join("")}</div>`;
  }
  return `<section class="hj-bloco hj-sem-bloco" aria-labelledby="hjSemT">${cab}${corpo}</section>`;
}

// ===== O DIA NO MAPA =====

function _hjCamadasHtml() {
  return `<div class="hj-camadas" role="group" aria-label="Mostrar no mapa">${_HJ_CAMADAS.map(([k, n, i]) =>
    `<button type="button" class="hj-cam${_hjCam[k] ? " is-on" : ""}" data-hj-cam="${k}" aria-pressed="${_hjCam[k]}">${_hjIco(i)}${n}</button>`).join("")}</div>`;
}

// A coordenada do cadastro; sem ela, a que veio no status da telemetria
// (o mesmo critério do mapa de Condomínios).
function _hjCoord(id) {
  const c = (Array.isArray(_condominios) ? _condominios : []).find(x => Number(x.id) === Number(id));
  let la = Number(c?.lat), lo = Number(c?.lng);
  if (c?.lat == null || !Number.isFinite(la) || !Number.isFinite(lo)) {
    const g = (Array.isArray(_statusData) ? _statusData : []).find(x => Number(x.condominio?.id) === Number(id));
    la = Number(g?.condominio?.lat); lo = Number(g?.condominio?.lng);
    if (g?.condominio?.lat == null || !Number.isFinite(la) || !Number.isFinite(lo)) return null;
  }
  return [lo, la];
}

// condominio_id → { nome, pend[], vis[], est }
function _hjPredios() {
  const m = new Map();
  const pega = (id, nome) => {
    const k = Number(id);
    if (!k) return null;
    if (!m.has(k)) m.set(k, { id: k, nome: nome || _icNomeCondo(k), pend: [], vis: [] });
    return m.get(k);
  };
  let fila = [];
  try { fila = _icDadosProntos() ? _icFila() : []; } catch (e) { console.warn("[hoje] fila:", e); }
  for (const it of fila) pega(it.condo, it.condoNome)?.pend.push(it);
  const { lista } = _hjEquipe();
  for (const x of lista) for (const it of x.ag) pega(it.condominio_id, it.condominio_nome)?.vis.push({ it, tec: x });
  for (const p of m.values()) {
    // No mapa, "pede ação" é só vermelho e amarelo; o cinza da fila é papelada
    // e vai para a camada "Para resolver".
    p.urg = p.pend.filter(f => f.cor === "ri" || f.cor === "at");
    p.papel = p.pend.filter(f => f.cor !== "ri" && f.cor !== "at");
    p.est = p.urg.some(f => f.cor === "ri") ? "ri" : p.urg.length ? "at" : "ok";
    p.prox = p.vis.filter(v => !v.it.concluido && !v.it.dia_inteiro && v.it.inicio && _hjEstadoVisita(v.it) !== "passou")
      .sort((a, b) => new Date(a.it.inicio) - new Date(b.it.inicio))[0] || null;
  }
  return m;
}

function _hjLegendaHtml() {
  const g = window.GBMapaBase?.gota;
  if (!g) return "";
  return `<span>${g("ri", 12)}Urgente</span><span>${g("at", 12)}Atenção</span><span>${g("ok", 12)}Visita de hoje</span><span><i class="hj-leg-tec"></i>Técnico</span>${_hjCam.resolver ? `<span><i class="hj-leg-papel"></i>Para resolver</span>` : ""}`;
}

// Chamado por renderInicio depois de cada desenho (e quando o HTML não mudou).
function _hjMapaDepois(root) {
  const slot = root.querySelector(".hj-mapa-slot");
  if (slot) {
    if (!_hjMapaCx) {
      _hjMapaCx = document.createElement("div");
      _hjMapaCx.className = "hj-mapa-cx";
      _hjMapaCx.innerHTML = `<div class="hj-mapa" role="region" aria-label="Mapa do dia"></div>
        <div class="hj-leg" aria-label="Legenda"></div>
        <div class="hj-balao" hidden aria-live="polite"></div>`;
    }
    slot.replaceWith(_hjMapaCx);
  }
  if (!_hjMapaCx || !_hjMapaCx.isConnected) return;
  if (_hjMapaEstado === "nada") _hjCriarMapa();
  if (_hjMapaEstado !== "ok") return;
  const tam = `${_hjMapaCx.clientWidth}x${_hjMapaCx.clientHeight}`;
  if (tam !== _hjTam) { _hjTam = tam; _hjMapa.resize(); }
  _hjPinos();
}

async function _hjCriarMapa() {
  _hjMapaEstado = "carregando";
  const el = _hjMapaCx.querySelector(".hj-mapa");
  const B = window.GBMapaBase;
  try {
    if (!B) throw new Error("GBMapaBase ausente");
    await B.carregarMapLibre();
    maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
    const r = await fetch("https://tiles.openfreemap.org/styles/positron");
    if (!r.ok) throw new Error("estilo " + r.status);
    _hjMapa = new maplibregl.Map({
      container: el, style: B.estiloNosso(await r.json()), center: [-46.64, -23.57], zoom: 10.6, maxZoom: 18, minZoom: 6,
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    });
    _hjMapa.touchZoomRotate.disableRotation();
    _hjMapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    await new Promise((ok, falha) => {
      const t = setTimeout(() => falha(new Error("mapa não carregou em 12 s")), 12000);
      _hjMapa.once("load", () => { clearTimeout(t); ok(); });
    });
    _hjMapa.addSource("hj-rota", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    _hjMapa.addLayer({ id: "hj-rota-feita", type: "line", source: "hj-rota", filter: ["==", ["get", "f"], 1],
      paint: { "line-color": "#0d2775", "line-width": 2.5, "line-opacity": 0.35, "line-dasharray": [1, 1.6] } });
    _hjMapa.addLayer({ id: "hj-rota-falta", type: "line", source: "hj-rota", filter: ["==", ["get", "f"], 0],
      paint: { "line-color": "#0d2775", "line-width": 3, "line-opacity": 0.85, "line-dasharray": [2, 1.4] } });
    _hjMapaEstado = "ok";
    _hjMapaCx.querySelector(".hj-leg").innerHTML = _hjLegendaHtml();
    _hjTam = "";
    _hjAssinatura = "";
    if (_hjMapaCx.isConnected) { _hjMapa.resize(); _hjPinos(); }
  } catch (err) {
    console.warn("[hoje] o mapa não carregou:", err);
    try { _hjMapa?.remove(); } catch (_) {}
    _hjMapa = null;
    _hjMapaEstado = "erro";
    el.innerHTML = `<div class="hj-mapa-erro">${_hjIco("map-pin-off")}<b>O mapa não carregou.</b>
      <span>O servidor do mapa não respondeu. O resto da tela continua certo.</span>
      <button type="button" class="hj-bt" data-hj-mapa-tentar>Tentar de novo</button></div>`;
    window.lucide?.createIcons?.({ root: el });
  }
}

function _hjPinos() {
  if (!_hjMapa || _hjMapaEstado !== "ok") return;
  const B = window.GBMapaBase;
  const predios = _hjPredios();
  const tecs = (Array.isArray(_tecLocs) ? _tecLocs : [])
    .map(l => ({ ...l, lat: Number(l.lat), lng: Number(l.lng) })).filter(l => Number.isFinite(l.lat) && Number.isFinite(l.lng));
  const equipe = _hjEquipe().lista;
  const corTec = (id) => equipe.find(x => Number(x.t.id) === Number(id))?.cor || "ok";

  // Só refaz quando o que os pinos mostram mudou.
  const ass = JSON.stringify([_hjCam, _hjSel, [...predios.values()].map(p => [p.id, p.est, p.urg.length, p.papel.length, p.prox?.it.inicio || ""]),
    tecs.map(t => [t.tecnico_id, t.lat.toFixed(4), t.lng.toFixed(4), corTec(t.tecnico_id)]),
    _hjCam.carteira ? (_condominios || []).length : 0]);
  if (ass === _hjAssinatura) return;
  _hjAssinatura = ass;
  const leg = _hjMapaCx.querySelector(".hj-leg");
  if (leg) leg.innerHTML = _hjLegendaHtml();

  _hjMarcas.forEach(m => m.remove());
  _hjMarcas = [];
  const add = (html, ll, ancora, data, z) => {
    const el = document.createElement("div");
    el.className = "hj-mk";
    Object.assign(el.dataset, data || {});
    el.style.zIndex = String(z || 1);
    el.innerHTML = html;
    _hjMarcas.push(new maplibregl.Marker({ element: el, anchor: ancora }).setLngLat(ll).addTo(_hjMapa));
    return el;
  };
  const pts = [];
  const postos = new Set();   // prédios que já têm marca: a "Carteira toda" não repete
  const ORD = { ok: 0, at: 2, ri: 3 };
  for (const p of [...predios.values()].sort((a, b) => ORD[a.est] - ORD[b.est])) {
    const acao = p.urg.length > 0 && _hjCam.acao;
    const visita = p.vis.length > 0 && _hjCam.visitas;
    const papel = p.papel.length > 0 && _hjCam.resolver;
    if (!acao && !visita && !papel) continue;
    const ll = _hjCoord(p.id);
    if (!ll) continue;
    postos.add(p.id);
    if (!acao && !visita) {
      // Só papelada: ponto pequeno, como a carteira, mas em cinza-azulado.
      add(`<span class="hj-papel${_hjSel === p.id ? " is-sel" : ""}" title="${_hjEsc(p.nome)} · ${p.papel.length} para resolver">${p.papel.length > 1 ? p.papel.length : ""}</span>`,
        ll, "center", { hjC: p.id }, 5);
      continue;
    }
    const est = acao ? p.est : "ok";
    const w = acao ? 30 : 22, h = Math.round(w * 1.3);
    const hora = visita && p.prox ? `<span class="hj-pin-hora">${_hjHM(p.prox.it.inicio)}</span>` : "";
    const badge = acao && p.urg.length > 1 ? `<b class="hj-badge">${p.urg.length}</b>` : "";
    add(`<span class="hj-pin${_hjSel === p.id ? " is-sel" : ""}${_hjQuente === p.id ? " is-quente" : ""}" style="width:${w}px;height:${h}px">${B.gota(est, w)}${badge}${hora}<span class="hj-pin-nome">${_hjEsc(p.nome)}</span></span>`,
      ll, "bottom", { hjC: p.id }, 10 + ORD[est]);
    pts.push(ll);
  }
  if (_hjCam.carteira) {
    for (const c of (_condominios || [])) {
      if (c.ativo === false || postos.has(Number(c.id))) continue;
      const ll = _hjCoord(c.id);
      if (ll) add(`<span class="hj-quieto" title="${_hjEsc(c.nome_fantasia || c.nome)}"></span>`, ll, "center", { hjC: c.id, hjQuieto: "1" }, 1);
    }
  }
  if (_hjCam.tec) {
    for (const t of tecs) {
      const nome = t.nome || "Técnico";
      const ini = nome.split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase();
      add(`<span class="hj-tec is-${corTec(t.tecnico_id)}" title="${_hjEsc(nome)}${t.capturada_em ? " · visto " + _icHa(t.capturada_em) : ""}">${_hjEsc(ini)}</span>`,
        [t.lng, t.lat], "center", { hjTecMk: t.tecnico_id }, 30);
      pts.push([t.lng, t.lat]);
    }
  }
  if (!_hjEnquadrado && pts.length) {
    const b = new maplibregl.LngLatBounds();
    pts.forEach(p => b.extend(p));
    _hjMapa.fitBounds(b, { padding: { top: 60, bottom: 50, left: 60, right: 60 }, maxZoom: 13.5, duration: 0 });
    _hjEnquadrado = true;
  }
  if (_hjRota) _hjDesenharRota(_hjRota);
}

// Passar o mouse num técnico desenha o caminho do dia dele: o que já fez em
// tracejado claro, de lá até onde ele está agora, e o que falta em escuro.
function _hjDesenharRota(tecId) {
  _hjRota = tecId;
  if (!_hjMapa || _hjMapaEstado !== "ok" || !_hjMapa.getSource("hj-rota")) return;
  const feats = [];
  if (tecId) {
    const x = _hjEquipe().lista.find(y => Number(y.t.id) === Number(tecId));
    const vs = (x?.ag || []).filter(it => it.condominio_id && it.inicio).sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    const loc = (Array.isArray(_tecLocs) ? _tecLocs : []).find(l => Number(l.tecnico_id) === Number(tecId));
    const aqui = loc && Number.isFinite(Number(loc.lat)) ? [Number(loc.lng), Number(loc.lat)] : null;
    const ll = (it) => _hjCoord(it.condominio_id);
    const feitas = vs.filter(it => it.concluido).map(ll).filter(Boolean);
    const faltam = vs.filter(it => !it.concluido).map(ll).filter(Boolean);
    const a = aqui ? [...feitas, aqui] : feitas;
    const b = aqui ? [aqui, ...faltam] : (feitas.length ? [feitas[feitas.length - 1], ...faltam] : faltam);
    if (a.length > 1) feats.push({ type: "Feature", properties: { f: 1 }, geometry: { type: "LineString", coordinates: a } });
    if (b.length > 1) feats.push({ type: "Feature", properties: { f: 0 }, geometry: { type: "LineString", coordinates: b } });
    const meus = new Set(vs.map(it => String(it.condominio_id)));
    _hjMapaCx.querySelectorAll(".hj-mk[data-hj-c]").forEach(m => m.classList.toggle("is-apagado", !meus.has(m.dataset.hjC)));
    _hjMapaCx.querySelectorAll(".hj-mk[data-hj-tec-mk]").forEach(m => m.classList.toggle("is-apagado", m.dataset.hjTecMk !== String(tecId)));
  } else {
    _hjMapaCx?.querySelectorAll(".hj-mk.is-apagado").forEach(m => m.classList.remove("is-apagado"));
  }
  _hjMapa.getSource("hj-rota").setData({ type: "FeatureCollection", features: feats });
}

function _hjAcender(id, on) {
  _hjQuente = on ? Number(id) : null;
  _hjMapaCx?.querySelectorAll(`.hj-mk[data-hj-c="${id}"]`).forEach(m => {
    m.querySelector(".hj-pin")?.classList.toggle("is-quente", on);
    m.classList.toggle("is-frente", on);
  });
  document.querySelectorAll(`#icRoot [data-hj-c="${id}"]:not(.hj-mk)`).forEach(e => e.classList.toggle("is-par", on));
}

// O balão do prédio, dentro do mapa: o que pede ação (com o mesmo botão da
// fila) e as visitas de hoje.
function _hjBalao(id) {
  const b = _hjMapaCx?.querySelector(".hj-balao");
  if (!b) return;
  const p = _hjPredios().get(Number(id));
  if (!p) { _hjFecharBalao(); return; }
  _hjSel = p.id;
  b.innerHTML = `<button type="button" class="hj-balao-x" data-hj-fechar aria-label="Fechar">${_hjIco("x")}</button>
    <b>${_hjEsc(p.nome)}</b>
    ${p.pend.length ? `<ul>${p.pend.map(f => `<li><span class="hj-item-ic is-${f.cor}">${_hjIco(f.ic)}</span><span>${_hjEsc(f.t)}</span><button type="button" class="hj-bt" ${f.attr}>${_hjEsc(f.acao)}</button></li>`).join("")}</ul>` : ""}
    ${p.vis.length ? `<div class="hj-balao-vis">${p.vis.map(v => `<span class="is-${_hjEstadoVisita(v.it)}">${v.it.dia_inteiro ? "dia" : _hjHM(v.it.inicio)} · ${_hjEsc(String(v.tec.t.nome || "").split(/\s+/)[0])}</span>`).join("")}</div>` : ""}
    <button type="button" class="hj-link" data-ic-condo="${p.id}">Abrir a ficha${_hjIco("arrow-right")}</button>`;
  b.hidden = false;
  window.lucide?.createIcons?.({ root: b });
  _hjAssinatura = "";
  _hjPinos();
}
function _hjFecharBalao() {
  const b = _hjMapaCx?.querySelector(".hj-balao");
  if (b) b.hidden = true;
  _hjSel = null;
  _hjAssinatura = "";
  _hjPinos();
}

// ===== eventos (a seção Hoje inteira; o mapa mora dentro dela) =====
document.addEventListener("DOMContentLoaded", () => {
  const sec = document.querySelector('.section[data-section="inicio"]');
  if (!sec) return;
  sec.addEventListener("click", (e) => {
    const cam = e.target.closest("[data-hj-cam]");
    if (cam) {
      _hjCam[cam.dataset.hjCam] = !_hjCam[cam.dataset.hjCam];
      try { localStorage.setItem("gb_hj_camadas", JSON.stringify(_hjCam)); } catch (_) {}
      renderInicio({ forcar: true });
      return;
    }
    if (e.target.closest("[data-hj-fechar]")) { _hjFecharBalao(); return; }
    if (e.target.closest("[data-hj-mapa-tentar]")) {
      const el = _hjMapaCx?.querySelector(".hj-mapa");
      if (el) el.innerHTML = "";
      _hjMapaEstado = "nada"; _hjEnquadrado = false; _hjAssinatura = "";
      _hjMapaDepois(document.getElementById("icRoot"));
      return;
    }
    // Clique no pino abre o balão; num item com prédio, o mapa vai até ele
    // (a ação do próprio item continua com admin-carteira.js).
    const mk = e.target.closest(".hj-mk[data-hj-c]");
    if (mk && !mk.dataset.hjQuieto) { e.stopPropagation(); _hjBalao(mk.dataset.hjC); return; }
    if (mk) { abrirFichaCondominio(Number(mk.dataset.hjC), "resumo"); return; }
  });
  let quente = null, rota = null;
  sec.addEventListener("mouseover", (e) => {
    const c = e.target.closest("[data-hj-c]")?.dataset.hjC || null;
    if (c !== quente) { if (quente) _hjAcender(quente, false); quente = c; if (c) _hjAcender(c, true); }
    const t = e.target.closest("[data-hj-tec]")?.dataset.hjTec || null;
    if (t !== rota) { rota = t; _hjDesenharRota(t ? Number(t) : null); }
  });
  sec.addEventListener("mouseleave", () => {
    if (quente) { _hjAcender(quente, false); quente = null; }
    if (rota) { rota = null; _hjDesenharRota(null); }
  });
});
