/* Maquete da Hoje (10/12/2026) — só /dev/_hoje-preview.html.
   Dados de exemplo; nada vem da API. Ver o comentário DIREÇÃO no HTML. */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ico = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icones = () => window.lucide && lucide.createIcons();

  // "Agora" fixo, para o cenário bater com a linha do dia.
  const AGORA_H = 14 + 20 / 60;
  const HOJE = new Date();
  HOJE.setHours(14, 20, 0, 0);

  // ===== carteira de exemplo =====
  const CONDOS = {
    1: { nome: "Ed. Bosque Verde", bairro: "Vila Mariana", ll: [-46.6370, -23.5880] },
    2: { nome: "Cond. Parque das Árvores", bairro: "Morumbi", ll: [-46.7200, -23.6000] },
    3: { nome: "Res. Jardim Europa", bairro: "Jardim Europa", ll: [-46.6800, -23.5780] },
    4: { nome: "Ed. Mooca Plaza", bairro: "Mooca", ll: [-46.5990, -23.5560] },
    5: { nome: "Cond. Alto de Santana", bairro: "Santana", ll: [-46.6290, -23.4980] },
    6: { nome: "Ed. Fradique", bairro: "Pinheiros", ll: [-46.6880, -23.5650] },
    7: { nome: "Res. Saúde Prime", bairro: "Saúde", ll: [-46.6390, -23.6180] },
    8: { nome: "Cond. Vila Leopoldina", bairro: "Vila Leopoldina", ll: [-46.7290, -23.5290] },
    9: { nome: "Ed. Tatuapé Garden", bairro: "Tatuapé", ll: [-46.5760, -23.5400] },
    10: { nome: "Res. Campo Belo", bairro: "Campo Belo", ll: [-46.6680, -23.6230] },
    11: { nome: "Ed. Perdizes", bairro: "Perdizes", ll: [-46.6770, -23.5370] },
    12: { nome: "Cond. Ipiranga", bairro: "Ipiranga", ll: [-46.6060, -23.5890] },
  };
  // O resto da carteira (em dia), só para a camada "Carteira toda".
  const QUIETOS = [
    [-46.655, -23.561], [-46.700, -23.545], [-46.612, -23.523], [-46.590, -23.575], [-46.645, -23.605],
    [-46.690, -23.610], [-46.735, -23.575], [-46.560, -23.560], [-46.660, -23.520], [-46.625, -23.640],
    [-46.705, -23.630], [-46.585, -23.600], [-46.640, -23.510], [-46.715, -23.555], [-46.670, -23.585],
  ];

  const TECS = [
    { id: 1, nome: "Carlos Silva", ini: "CS", ll: [-46.6377, -23.5872], estado: "atend", onde: 1, visto: "há 2 min" },
    { id: 2, nome: "Rafael Souza", ini: "RS", ll: [-46.7050, -23.5930], estado: "caminho", onde: 2, visto: "há 1 min" },
    { id: 3, nome: "Márcio Lima", ini: "ML", ll: [-46.5820, -23.5440], estado: "livre", onde: null, visto: "há 6 min" },
  ];

  // Visitas do dia por técnico (agenda + chamados dele). h = hora decimal.
  const VISITAS = [
    { tec: 1, c: 7, h: 8, d: 1.25, t: "Preventiva mensal", tipo: "prev" },
    { tec: 1, c: 10, h: 10.5, d: 1.5, t: "Chamado #209 · pressurizadora", tipo: "ch" },
    { tec: 1, c: 1, h: 13.5, d: 1.75, t: "Chamado #212 · bomba ruidosa", tipo: "ch" },
    { tec: 1, c: 12, h: 16, d: 1.25, t: "Preventiva mensal", tipo: "prev" },
    { tec: 2, c: 6, h: 9, d: 1, t: "Preventiva mensal", tipo: "prev" },
    { tec: 2, c: 3, h: 11, d: 1.5, t: "Orçamento · visita técnica", tipo: "ch" },
    { tec: 2, c: 2, h: 14.5, d: 1.5, t: "Chamado #215 · cisterna sem sinal", tipo: "ch", urg: true },
    { tec: 2, c: 8, h: 16.5, d: 1, t: "Preventiva trimestral", tipo: "prev" },
    { tec: 3, c: 4, h: 8.5, d: 1, t: "Preventiva mensal", tipo: "prev" },
    { tec: 3, c: 9, h: 10, d: 1.75, t: "Chamado #207 · troca de selo", tipo: "ch" },
    { tec: 3, c: 5, h: 15.5, d: 1.25, t: "Retorno · chamado #201", tipo: "ch" },
  ];
  const SEM_TEC = [
    { h: null, t: "4 preventivas previstas para hoje", ic: "repeat" },
    { h: 17, t: "Faturar contratos de dezembro", ic: "landmark" },
  ];

  // A fila (as mesmas regras de _icFila). q: agora · resolver · parado · depois
  const FILA = [
    { c: 2, q: "agora", cor: "ri", ic: "wifi-off", tipo: "agua", t: "Cisterna sem sinal", m: "Última leitura há 2 h · chamado #215 · Rafael a caminho", idade: "2 h", acao: "Ver água" },
    { c: 11, q: "agora", cor: "ri", ic: "droplet", tipo: "agua", t: "Caixa superior em 14%", m: "Abaixo do crítico (20%) · nenhum chamado aberto", idade: "35 min", acao: "Ver água", calmo: true },
    { c: 7, q: "agora", cor: "ri", ic: "clock", tipo: "chamados", t: "Vazamento no barrilete", m: "Urgente · #218 · sem técnico", idade: "1 h", acao: "Atribuir técnico" },
    { c: 1, q: "agora", cor: "at", ic: "hand-helping", tipo: "chamados", t: "O turno pediu: síndico quer orçamento da bomba reserva", m: "#212 · por Carlos Silva", idade: "20 min", acao: "Abrir chamado" },
    { c: 3, q: "resolver", cor: "at", ic: "circle-check", tipo: "faturamento", t: "Cliente aprovou ORC-2026-0184", m: "R$ 3.480,00 · falta dar baixa", idade: "1 dia", acao: "Dar baixa", calmo: true },
    { c: 4, q: "resolver", cor: "cz", ic: "receipt", tipo: "faturamento", t: "ORC-2026-0171 aprovado, sem nota fiscal", m: "R$ 1.250,00 · aprovado há 3 dias", idade: "3 dias", acao: "Emitir nota" },
    { c: 6, q: "resolver", cor: "at", ic: "package", tipo: "faturamento", t: "OS-2026-0409: 2 peças usadas sem cobrança", m: "Selo mecânico, rolamento · Rafael Souza", idade: "1 dia", acao: "Cobrar" },
    { c: 9, q: "resolver", cor: "cz", ic: "send", tipo: "os", t: "OS-2026-0412 finalizada, não enviada", m: "Por Márcio Lima · há 4 h", idade: "4 h", acao: "Enviar ao cliente" },
    { c: 5, q: "parado", cor: "cz", ic: "receipt", tipo: "faturamento", t: "ORC-2026-0098 aprovado, sem nota fiscal", m: "R$ 640,00 · aprovado há 2 meses", idade: "2 meses", acao: "Emitir nota" },
    { c: 10, q: "depois", cor: "cz", ic: "file-signature", tipo: "contratos", t: "Contrato vence em 12 dias", m: "CT-2025/014 · R$ 890,00 por mês · 22/12/2026", idade: "", acao: "Renovar", calmo: true },
  ];
  const QUANDO = { agora: "Agora", resolver: "Para resolver", parado: "Parado há mais de 30 dias", depois: "Nos próximos dias" };
  const TIPOS = [["tudo", "Tudo"], ["agua", "Água"], ["chamados", "Chamados"], ["faturamento", "Orçamentos e notas"], ["os", "O.S."], ["contratos", "Contratos"]];

  // Próximos dias: /agenda de hoje a +6 e os contratos a vencer. k = tipo do item.
  const K = {
    visita: { ic: "wrench", n: "Visitas" }, prev: { ic: "repeat", n: "Preventivas" }, reuniao: { ic: "users", n: "Reunião" },
    fin: { ic: "landmark", n: "Financeiro" }, contrato: { ic: "file-signature", n: "Contrato" }, plantao: { ic: "moon", n: "Plantão" },
  };
  const SEMANA = [
    [{ k: "visita", t: "11 visitas", n: 11 }, { k: "prev", t: "4 preventivas", n: 4 }, { k: "fin", t: "17:00 Faturar contratos" }],
    [{ k: "visita", t: "08:00 Retorno · Ed. Perdizes", c: 11 }, { k: "visita", t: "10:00 Res. Saúde Prime", c: 7 }, { k: "prev", t: "5 preventivas", n: 5 }, { k: "fin", t: "Pagamento da equipe" }],
    [{ k: "plantao", t: "Plantão · Márcio Lima" }],
    [{ k: "plantao", t: "Plantão · Rafael Souza" }],
    [{ k: "reuniao", t: "10:00 Síndico · Ed. Bosque Verde", c: 1 }, { k: "prev", t: "6 preventivas", n: 6 }, { k: "visita", t: "14:00 Cond. Ipiranga", c: 12 }],
    [{ k: "visita", t: "09:00 Ed. Fradique", c: 6 }, { k: "visita", t: "13:30 Cond. Parque das Árvores", c: 2 }, { k: "prev", t: "3 preventivas", n: 3 }],
    [{ k: "prev", t: "5 preventivas", n: 5 }, { k: "fin", t: "Guias de tributos vencem" }, { k: "reuniao", t: "15:00 Síndico · Res. Jardim Europa", c: 3 }],
  ];

  const ATIV = [
    { ic: "clipboard-check", t: "<b>OS-2026-0414</b> finalizada por Carlos Silva", r: "40 min" },
    { ic: "wifi-off", t: "Alerta: dispositivo offline · <b>Cond. Parque das Árvores</b>", r: "2 h" },
    { ic: "inbox", t: "Chamado aberto em <b>Res. Saúde Prime</b>: Vazamento no barrilete", r: "1 h" },
    { ic: "circle-check", t: "Cliente aprovou <b>ORC-2026-0184</b>", r: "1 dia" },
    { ic: "check", t: "Chamado #205 resolvido em <b>Ed. Tatuapé Garden</b>", r: "1 dia" },
  ];

  // ===== estado =====
  const st = { cena: "cheio", cal: "semana", filtro: "tudo", camadas: { acao: true, visitas: true, tec: true, carteira: false }, sel: null, rota: null };

  const cena = () => {
    if (st.cena === "cheio") return { fila: FILA, visitas: VISITAS };
    return { fila: FILA.filter((f) => f.calmo), visitas: VISITAS.filter((v) => v.tipo === "prev" || v.c === 3 || v.c === 9) };
  };

  // ===== utilidades =====
  const hm = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
  const estVisita = (v) => (v.h + v.d <= AGORA_H ? "feita" : v.h <= AGORA_H ? "agora" : "depois");

  // O que o prédio tem hoje: pendências da fila e visitas.
  function predios() {
    const { fila, visitas } = cena();
    const m = new Map();
    const pega = (id) => { if (!m.has(id)) m.set(id, { id, ...CONDOS[id], pend: [], vis: [] }); return m.get(id); };
    fila.forEach((f) => pega(f.c).pend.push(f));
    visitas.forEach((v) => pega(v.c).vis.push(v));
    for (const p of m.values()) {
      p.est = p.pend.some((f) => f.cor === "ri") ? "ri" : p.pend.some((f) => f.cor === "at") ? "at" : p.pend.length ? "cz" : "ok";
      p.prox = p.vis.filter((v) => estVisita(v) !== "feita").sort((a, b) => a.h - b.h)[0] || null;
    }
    return [...m.values()];
  }

  // ===== pino gota (o mesmo de Condomínios) =====
  const COR = { ri: "#d23a2c", at: "#fbb329", cz: "#5c6a91", ok: "#0d2775", av: "#ffffff" };
  const TINTA = { ri: "#ffffff", at: "#030a26", cz: "#ffffff", ok: "#ffffff", av: "#0d2775" };
  const PREDIO = "M8 3h8a1 1 0 0 1 1 1v18H7V4a1 1 0 0 1 1-1zM3 10h4v12H2V11a1 1 0 0 1 1-1zM17 13h4a1 1 0 0 1 1 1v8h-5z";
  const JANELAS = "M9.5 6h1.6v1.8H9.5zM12.9 6h1.6v1.8h-1.6zM9.5 10h1.6v1.8H9.5zM12.9 10h1.6v1.8h-1.6zM9.5 14h1.6v1.8H9.5zM12.9 14h1.6v1.8h-1.6zM10.8 18.5h2.4V22h-2.4z";
  function gota(est, w) {
    const h = Math.round(w * 1.3), cor = COR[est];
    return `<svg class="hj2-svg" width="${w}" height="${h}" viewBox="0 0 28 36" aria-hidden="true">
      <path d="M14 34.5S25 22.6 25 13.6A11 11 0 0 0 3 13.6C3 22.6 14 34.5 14 34.5z" fill="${cor}" stroke="#fff" stroke-width="2"/>
      <g transform="translate(7.6 6.6) scale(.53)"><path d="${PREDIO}" fill="${TINTA[est]}"/><path d="${JANELAS}" fill="${cor}"/></g></svg>`;
  }

  // ===== cabeçalho =====
  function cabecalho() {
    const d = HOJE.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    $("#data").textContent = d.charAt(0).toUpperCase() + d.slice(1);
    const calmo = st.cena === "calmo";
    const tot = 58, crit = calmo ? 0 : 1, baixo = 2, mudo = calmo ? 0 : 1, ok = tot - crit - baixo - mudo;
    const seg = (n, c) => (n ? `<i style="flex:${n};background:${c}"></i>` : "");
    $("#agua").innerHTML = `
      <div class="hj2-agua-frase"><span><b>${ok} de ${tot}</b> reservatórios normais</span>
        ${crit ? `<span><i class="pt ri"></i><b>${crit}</b> crítico</span>` : ""}
        <span><i class="pt at"></i><b>${baixo}</b> baixos</span>
        ${mudo ? `<span><i class="pt mudo"></i><b>${mudo}</b> sem sinal</span>` : ""}</div>
      <div class="hj2-barra" role="img" aria-label="${ok} normais, ${baixo} baixos, ${crit} crítico, ${mudo} sem sinal">
        ${seg(ok, "var(--agua)")}${seg(baixo, "var(--agua-at)")}${seg(crit, "var(--agua-ri)")}${seg(mudo, "var(--agua-mudo)")}</div>`;
  }

  // ===== fila =====
  function fila() {
    const f = cena().fila;
    const cont = (k) => (k === "tudo" ? f.length : f.filter((i) => i.tipo === k).length);
    if (st.filtro !== "tudo" && !cont(st.filtro)) st.filtro = "tudo";
    $("#filaN").textContent = f.length;
    $("#chips").innerHTML = TIPOS.filter(([k]) => k === "tudo" || cont(k)).map(([k, n]) =>
      `<button type="button" class="hj2-chip${st.filtro === k ? " is-on" : ""}" data-f="${k}" aria-pressed="${st.filtro === k}">${n}<span>${cont(k)}</span></button>`).join("");
    let q = "", html = "";
    for (const it of f.filter((i) => st.filtro === "tudo" || i.tipo === st.filtro)) {
      if (it.q !== q) { q = it.q; html += `<div class="hj2-grupo${q === "parado" ? " is-parado" : ""}">${QUANDO[q]}</div>`; }
      html += `<div class="hj2-item" data-c="${it.c}">
          <span class="hj2-item-ic is-${it.cor}">${ico(it.ic)}</span>
          <span class="hj2-item-txt">
            <span class="hj2-item-t"><button type="button" class="hj2-predio">${esc(CONDOS[it.c].nome)}</button></span>
            <span class="hj2-item-o">${esc(it.t)}</span>
            <span class="hj2-item-m">${esc(it.m)}</span>
          </span>
          <span class="hj2-item-lado"><span class="hj2-item-idade">${esc(it.idade)}</span>
          <button type="button" class="hj2-bt">${esc(it.acao)}</button></span>
        </div>`;
    }
    $("#fila").innerHTML = html || `<div class="hj2-vazio">${ico("circle-check")}<b>Nada esperando por você.</b></div>`;
  }

  // ===== equipe hoje: a linha do dia por técnico =====
  const H0 = 7, H1 = 19;
  const pos = (h) => ((h - H0) / (H1 - H0)) * 100;
  function dia() {
    const { visitas } = cena();
    const ESTADO = {
      atend: (t) => ["info", `Em atendimento · ${CONDOS[t.onde].nome}`],
      caminho: (t) => ["at", `A caminho · ${CONDOS[t.onde].nome}`],
      livre: () => ["ok", "Livre agora"],
    };
    const horas = [];
    for (let h = H0 + 1; h < H1; h++) horas.push(`<span style="left:${pos(h)}%">${h}h</span>`);
    const nVis = visitas.length, feitas = visitas.filter((v) => estVisita(v) === "feita").length;
    $("#diaSub").textContent = `${feitas} de ${nVis} visitas feitas`;

    const lanes = TECS.map((t) => {
      const [cor, txt] = ESTADO[t.estado](t);
      const meus = visitas.filter((v) => v.tec === t.id).sort((a, b) => a.h - b.h);
      const blocos = meus.map((v) => {
        const e = estVisita(v);
        return `<button type="button" class="hj2-bl is-${e}${v.urg ? " is-urg" : ""}${v.tipo === "prev" ? " is-prev" : ""}" data-c="${v.c}"
            style="left:${pos(v.h)}%;width:calc(${pos(v.h + v.d) - pos(v.h)}% - 3px)" title="${hm(v.h)} · ${esc(CONDOS[v.c].nome)} · ${esc(v.t)}">
            <span class="hj2-bl-h">${e === "feita" ? ico("check") : ""}${hm(v.h)}</span>
            <span class="hj2-bl-n">${esc(CONDOS[v.c].nome)}</span>
            <span class="hj2-bl-t">${esc(v.t)}</span>
          </button>`;
      }).join("");
      return `<div class="hj2-lane" data-tec="${t.id}">
          <div class="hj2-lane-quem">
            <span class="hj2-av">${t.ini}</span>
            <span class="hj2-lane-txt"><b>${esc(t.nome)}</b><small><i class="pt ${cor}"></i>${esc(txt)}</small><small class="hj2-visto">visto ${t.visto}</small></span>
          </div>
          <div class="hj2-trilho">${blocos || `<span class="hj2-trilho-vazio">Nada marcado</span>`}</div>
        </div>`;
    }).join("");

    const sem = SEM_TEC.map((s) => `<li>${ico(s.ic)}<time>${s.h == null ? "dia" : hm(s.h)}</time><span>${esc(s.t)}</span></li>`).join("");

    $("#dia").innerHTML = `
      <div class="hj2-dia-rolo">
        <div class="hj2-dia-corpo">
          <div class="hj2-horas"><div class="hj2-lane-quem"></div><div class="hj2-horas-reg">${horas.join("")}</div></div>
          ${lanes}
          <div class="hj2-agora" style="--x:${pos(AGORA_H)}"><time>${hm(AGORA_H)}</time></div>
        </div>
      </div>
      <div class="hj2-semtec"><span class="hj2-rot">Sem técnico</span><ul>${sem}</ul></div>`;
  }

  // ===== próximos dias: semana ou mês =====
  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  function calendario() {
    const el = $("#cal");
    if (st.cal === "semana") {
      $("#calSub").textContent = "de hoje a quarta, 16";
      el.className = "hj2-semana";
      el.innerHTML = SEMANA.map((itens, i) => {
        const d = new Date(HOJE); d.setDate(d.getDate() + i);
        const fds = d.getDay() === 0 || d.getDay() === 6;
        const lista = (st.cena === "calmo" && i === 0) ? itens.filter((x) => x.k !== "visita").concat([{ k: "visita", t: "5 visitas" }]) : itens;
        return `<div class="hj2-sd${i === 0 ? " is-hoje" : ""}${fds ? " is-fds" : ""}">
            <div class="hj2-sd-cab"><span>${i === 0 ? "Hoje" : DIAS[d.getDay()]}</span><b>${d.getDate()}</b></div>
            <ul>${lista.map((x) => `<li class="is-${x.k}${x.alerta ? " is-alerta" : ""}"${x.c ? ` data-c="${x.c}"` : ""}>${ico(K[x.k].ic)}<span>${esc(x.t)}</span></li>`).join("")}</ul>
          </div>`;
      }).join("");
    } else {
      $("#calSub").textContent = "dezembro de 2026";
      el.className = "hj2-mes";
      const ano = HOJE.getFullYear(), mes = HOJE.getMonth();
      const primeiro = new Date(ano, mes, 1), ult = new Date(ano, mes + 1, 0).getDate();
      let html = DIAS.map((d) => `<div class="hj2-md-cab">${d}</div>`).join("");
      for (let i = 0; i < primeiro.getDay(); i++) html += `<div class="hj2-md is-fora"></div>`;
      for (let n = 1; n <= ult; n++) {
        const d = new Date(ano, mes, n), dow = d.getDay();
        const idx = n - HOJE.getDate();
        let itens;
        if (idx >= 0 && idx < SEMANA.length) itens = SEMANA[idx];
        else if (dow === 0 || dow === 6) itens = n % 2 ? [{ k: "plantao", t: "Plantão" }] : [];
        else itens = [{ k: "prev", t: `${3 + (n * 7) % 4} preventivas` }].concat(n % 3 === 0 ? [{ k: "visita", t: `${1 + n % 3} visitas` }] : []).concat(n === 22 ? [{ k: "contrato", t: "Contrato vence · Res. Campo Belo", alerta: true }] : n === 20 ? [{ k: "fin", t: "Guias vencem" }] : []);
        const passado = idx < 0;
        html += `<div class="hj2-md${idx === 0 ? " is-hoje" : ""}${passado ? " is-passado" : ""}${dow === 0 || dow === 6 ? " is-fds" : ""}">
            <b>${n}</b>${itens.slice(0, 3).map((x) => `<span class="is-${x.k}${x.alerta ? " is-alerta" : ""}">${ico(K[x.k].ic)}${esc(x.t.replace(/^\d\d:\d\d /, ""))}</span>`).join("")}
            ${itens.length > 3 ? `<em>+${itens.length - 3}</em>` : ""}</div>`;
      }
      el.innerHTML = html;
    }
  }

  function atividade() {
    $("#ativ").innerHTML = ATIV.map((a) => `<li><button type="button">${ico(a.ic)}<span>${a.t}</span><time>${a.r}</time></button></li>`).join("");
  }

  // ===== mapa =====
  let mapa = null, marcas = [];
  const CAMADAS = [["acao", "Pede ação", "alert-triangle"], ["visitas", "Visitas de hoje", "wrench"], ["tec", "Técnicos", "hard-hat"], ["carteira", "Carteira toda", "building-2"]];

  function camadasHtml() {
    $("#camadas").innerHTML = CAMADAS.map(([k, n, i]) =>
      `<button type="button" class="hj2-cam${st.camadas[k] ? " is-on" : ""}" data-cam="${k}" aria-pressed="${st.camadas[k]}">${ico(i)}${n}</button>`).join("");
    $("#leg").innerHTML = `<span>${gota("ri", 12)}Urgente</span><span>${gota("at", 12)}Atenção</span><span>${gota("cz", 12)}Para resolver</span><span>${gota("ok", 12)}Só visita</span><span><i class="hj2-leg-tec"></i>Técnico</span>`;
  }

  function estiloNosso(s) {
    const P = { fundo: "#eef0f4", quadra: "#e7eaf0", agua: "#c8d4e6", parque: "#e1e7e2", predio: "#dfe3ea",
      rua: "#ffffff", ruaBorda: "#d7dce5", via: "#ffffff", viaBorda: "#c9d0dc", texto: "#6b7799", halo: "#f3f5f9" };
    const fora = /shield|aeroway|airport|railway|path|ice_shelf|glacier|boundary_disputed|waterway_line_label|pier|label_country|label_state/;
    s.layers = s.layers.filter((l) => !fora.test(l.id));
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
        const forte = /label_city|label_town/.test(id);
        p["text-color"] = forte ? "#7c87a6" : P.texto;
        p["text-halo-color"] = P.halo;
        p["text-halo-width"] = 1.4;
        if (l.layout && l.layout["text-font"]) l.layout["text-font"] = [forte ? "Noto Sans Bold" : "Noto Sans Regular"];
      }
    }
    return s;
  }

  async function criarMapa() {
    const el = $("#mapa");
    try {
      if (typeof maplibregl === "undefined") throw new Error("sem maplibre");
      maplibregl.setWorkerUrl("/static/maplibre-gl-worker.js");
      const r = await fetch("https://tiles.openfreemap.org/styles/positron");
      if (!r.ok) throw new Error("estilo " + r.status);
      mapa = new maplibregl.Map({
        container: el, style: estiloNosso(await r.json()), center: [-46.655, -23.565], zoom: 10.9, maxZoom: 18, minZoom: 8,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: false,
      });
      mapa.touchZoomRotate.disableRotation();
      mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
      await new Promise((ok, falha) => { mapa.once("load", ok); setTimeout(() => falha(new Error("tempo")), 12000); });
      mapa.addSource("rota", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      mapa.addLayer({ id: "rota-feita", type: "line", source: "rota", filter: ["==", ["get", "f"], 1],
        paint: { "line-color": "#0d2775", "line-width": 2.5, "line-opacity": 0.35, "line-dasharray": [1, 1.6] } });
      mapa.addLayer({ id: "rota-falta", type: "line", source: "rota", filter: ["==", ["get", "f"], 0],
        paint: { "line-color": "#0d2775", "line-width": 3, "line-opacity": 0.85, "line-dasharray": [2, 1.4] } });
      pinos(true);
    } catch (err) {
      console.warn("[maquete] mapa não carregou:", err);
      el.innerHTML = `<div class="hj2-mapa-erro">${ico("map-off")}<b>O mapa não carregou.</b><span>Sem conexão com o servidor do mapa. O resto da tela continua certo.</span></div>`;
      icones();
    }
  }

  function pinos(enquadrar) {
    if (!mapa) return;
    marcas.forEach((m) => m.remove());
    marcas = [];
    const add = (html, ll, anc, cls, data) => {
      const el = document.createElement("div");
      el.className = "hj2-mk " + (cls || "");
      Object.assign(el.dataset, data || {});
      el.innerHTML = html;
      const m = new maplibregl.Marker({ element: el, anchor: anc }).setLngLat(ll).addTo(mapa);
      marcas.push(m);
      return el;
    };
    if (st.camadas.carteira) QUIETOS.forEach((ll) => add(`<span class="hj2-quieto"></span>`, ll, "center", "is-quieto"));
    const ps = predios();
    const ordem = { ok: 0, cz: 1, at: 2, ri: 3 };
    const bounds = new maplibregl.LngLatBounds();
    for (const p of ps.sort((a, b) => ordem[a.est] - ordem[b.est])) {
      const temAcao = p.pend.length > 0;
      if (temAcao ? !st.camadas.acao && !(st.camadas.visitas && p.vis.length) : !st.camadas.visitas || !p.vis.length) continue;
      const est = temAcao && st.camadas.acao ? p.est : "ok";
      const w = temAcao && st.camadas.acao ? 30 : 22, h = Math.round(w * 1.3);
      const hora = st.camadas.visitas && p.prox ? `<span class="hj2-pin-hora">${hm(p.prox.h)}</span>` : "";
      const badge = temAcao && st.camadas.acao && p.pend.length > 1 ? `<b class="hj2-badge">${p.pend.length}</b>` : "";
      const el = add(`<span class="hj2-pin${st.sel === p.id ? " is-sel" : ""}" style="width:${w}px;height:${h}px">${gota(est, w)}${badge}${hora}<span class="hj2-pin-nome">${esc(p.nome)}</span></span>`,
        p.ll, "bottom", "", { c: p.id });
      el.style.zIndex = String(10 + ordem[est]);
      bounds.extend(p.ll);
    }
    if (st.camadas.tec) {
      for (const t of TECS) {
        const cor = t.estado === "atend" ? "info" : t.estado === "caminho" ? "at" : "ok";
        add(`<span class="hj2-tec is-${cor}">${t.ini}</span>`, t.ll, "center", "is-tec", { tec: t.id }).style.zIndex = "30";
        bounds.extend(t.ll);
      }
    }
    if (enquadrar && !bounds.isEmpty()) mapa.fitBounds(bounds, { padding: { top: 60, bottom: 50, left: 60, right: 60 }, maxZoom: 13, duration: 0 });
  }

  // Passar o mouse num técnico desenha o caminho do dia dele.
  function rota(tecId) {
    if (!mapa || !mapa.getSource("rota")) return;
    st.rota = tecId;
    const feats = [];
    if (tecId) {
      const t = TECS.find((x) => x.id === tecId);
      const vs = cena().visitas.filter((v) => v.tec === tecId).sort((a, b) => a.h - b.h);
      const feitas = vs.filter((v) => estVisita(v) === "feita").map((v) => CONDOS[v.c].ll);
      const faltam = vs.filter((v) => estVisita(v) !== "feita").map((v) => CONDOS[v.c].ll);
      if (feitas.length) feats.push({ type: "Feature", properties: { f: 1 }, geometry: { type: "LineString", coordinates: [...feitas, t.ll] } });
      if (faltam.length) feats.push({ type: "Feature", properties: { f: 0 }, geometry: { type: "LineString", coordinates: [t.ll, ...faltam] } });
      document.querySelectorAll(".hj2-mk[data-c]").forEach((m) => m.classList.toggle("is-apagado", !vs.some((v) => String(v.c) === m.dataset.c)));
      document.querySelectorAll(".hj2-mk[data-tec]").forEach((m) => m.classList.toggle("is-apagado", m.dataset.tec !== String(tecId)));
    } else {
      document.querySelectorAll(".hj2-mk.is-apagado").forEach((m) => m.classList.remove("is-apagado"));
    }
    mapa.getSource("rota").setData({ type: "FeatureCollection", features: feats });
  }

  function acender(c, on) {
    document.querySelectorAll(`.hj2-mk[data-c="${c}"] .hj2-pin`).forEach((p) => p.classList.toggle("is-quente", on));
    document.querySelectorAll(`[data-c="${c}"]:not(.hj2-mk)`).forEach((p) => p.classList.toggle("is-par", on));
  }

  function balao(c) {
    const p = predios().find((x) => x.id === Number(c));
    const b = $("#balao");
    if (!p) { b.hidden = true; return; }
    st.sel = p.id;
    b.innerHTML = `<button type="button" class="hj2-balao-x" aria-label="Fechar">${ico("x")}</button>
      <b>${esc(p.nome)}</b><small>${esc(p.bairro)}</small>
      ${p.pend.length ? `<ul>${p.pend.map((f) => `<li><span class="hj2-item-ic is-${f.cor}">${ico(f.ic)}</span><span>${esc(f.t)}</span></li>`).join("")}</ul>` : ""}
      ${p.vis.length ? `<div class="hj2-balao-vis">${p.vis.map((v) => `<span class="is-${estVisita(v)}">${hm(v.h)} · ${esc(TECS.find((t) => t.id === v.tec).nome.split(" ")[0])}</span>`).join("")}</div>` : ""}
      <button type="button" class="hj2-bt">Abrir ficha${ico("arrow-right")}</button>`;
    b.hidden = false;
    icones();
    pinos(false);
  }

  // ===== tudo =====
  function desenhar() {
    cabecalho(); fila(); dia(); calendario(); atividade(); camadasHtml();
    icones();
    pinos(false);
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button,[data-c]");
    if (!t) return;
    if (t.dataset.cena) { st.cena = t.dataset.cena; st.sel = null; $("#balao").hidden = true; marcar("cena", t); desenhar(); pinos(true); return; }
    if (t.dataset.cal) { st.cal = t.dataset.cal; marcar("cal", t); calendario(); icones(); return; }
    if (t.dataset.f) { st.filtro = t.dataset.f; fila(); icones(); return; }
    if (t.dataset.cam) { st.camadas[t.dataset.cam] = !st.camadas[t.dataset.cam]; camadasHtml(); icones(); pinos(false); return; }
    if (t.classList.contains("hj2-balao-x")) { st.sel = null; $("#balao").hidden = true; pinos(false); return; }
    const c = t.closest("[data-c]")?.dataset.c;
    if (c) { balao(c); if (mapa) mapa.easeTo({ center: CONDOS[c].ll, zoom: Math.max(mapa.getZoom(), 12.5), duration: 600 }); }
  });
  function marcar(k, el) { document.querySelectorAll(`[data-${k}]`).forEach((b) => b.classList.toggle("is-on", b === el)); }

  document.addEventListener("mouseover", (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c;
    const lane = e.target.closest(".hj2-lane")?.dataset.tec;
    if (c !== hov.c) { if (hov.c) acender(hov.c, false); hov.c = c; if (c) acender(c, true); }
    const tid = lane ? Number(lane) : null;
    if (tid !== st.rota) rota(tid);
  });
  const hov = { c: null };

  desenhar();
  criarMapa();
})();
