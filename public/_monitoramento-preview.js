// Maquete 2 do Monitoramento: dados de exemplo e três cenários. Nada aqui vira
// código como está; o que vale é a estrutura. Faixas iguais ao backend.
(function () {
  const FAIXA = { baixo: 45, critico: 20 };
  const H = 3600e3, AGORA = Date.now();
  const serie = (fn, horas = 168, passo = 1) => { const p = []; for (let h = horas; h >= 0; h -= passo) { const v = fn(h); if (v != null) p.push([AGORA - h * H, Math.max(0, Math.min(100, v))]); } return p; };
  const ruido = (h, a = 1) => Math.sin(h * 1.7) * a + Math.sin(h * .37) * a * .5;
  const ciclo = (h, base, amp, fase = 0) => base + Math.sin((h + fase) / 3.2) * amp + ruido(h, 1.2);

  // ── reservatórios ──
  const R = {
    jbCis: { id: "jbCis", nome: "Cisterna", tipo: "inferior", nivel: 82, sit: "ok", sinal: "agora", serie: serie(h => 82 + ruido(h, 2)) },
    jbA: {
      id: "jbA", nome: "Caixa Torre A", tipo: "superior", nivel: 30, sit: "at", sinal: "agora", bomba: "desligada", estranha: true,
      serie: serie(h => h > 26 ? ciclo(h, 76, 13) : h > 25 ? 50 : 30 + ruido(h, .5)),
      caso: {
        desde: "ontem às 14:10", ha: "há 1 dia", dono: null,
        fatos: [
          ["clock", "Abaixo de 45% desde <b>ontem às 14:10</b>"],
          ["minus", "Parado entre 29% e 31% há 26 horas: não encheu nem esvaziou"],
          ["fan", "A bomba <b>não ligou</b> nesse tempo"],
        ],
        dica: "Nível parado com a bomba desligada pode ser consumo baixo, a bomba sem comando ou a leitura travada. Vale uma visita.",
      },
    },
    auCx: { id: "auCx", nome: "Caixa d'água", tipo: "superior", nivel: 71, sit: "ok", sinal: "há 2 min", bomba: "desligada", serie: serie(h => ciclo(h, 70, 14)), ligou: 5 },
    ipCis: { id: "ipCis", nome: "Cisterna", tipo: "inferior", nivel: 91, sit: "ok", sinal: "agora", serie: serie(h => 90 + ruido(h, 2)) },
    ipT1: { id: "ipT1", nome: "Caixa Torre 1", tipo: "superior", nivel: 64, sit: "ok", sinal: "agora", bomba: "ligada", serie: serie(h => ciclo(h, 66, 15, 2)), ligou: 4 },
  };
  const C = (id, nome, bairro, res) => ({ id, nome, bairro, res });
  const HOJE = [
    C(154, "Residencial Jardim Botânico", "Vila Mariana · São Paulo", [R.jbCis, R.jbA]),
    C(12, "Edifício Aurora", "Moema · São Paulo", [R.auCx]),
    C(31, "Residencial Ipê Amarelo", "Saúde · São Paulo", [R.ipCis, R.ipT1]),
  ];

  const ruim = structuredClone(HOJE);
  ruim[0].res[1] = {
    ...structuredClone(R.jbA), nivel: 14, sit: "ri", bomba: "ligada", estranha: true,
    serie: serie(h => h > 9 ? ciclo(h, 72, 12) : 14 + h * 3.1),
    caso: {
      desde: "hoje às 09:40", ha: "há 7 h", dono: { nome: "Cleber", quando: "há 40 min", chamado: "CH-1182" },
      fatos: [
        ["clock", "Abaixo de 20% desde <b>hoje às 09:40</b>"],
        ["trending-down", "Caindo cerca de <b>3% por hora</b>"],
        ["fan", "A bomba está <b>ligada</b>, mas o nível não sobe"],
      ],
      dica: "Bomba ligada e nível caindo: a entrada não vence o consumo. Conferir a cisterna e o recalque.",
    },
  };
  ruim.push(C(77, "Condomínio Solar", "Ipiranga · São Paulo", [{
    id: "slB", nome: "Caixa Bloco B", tipo: "superior", nivel: 58, sit: "mudo", sinal: "há 3 h", bomba: null,
    serie: serie(h => h > 3 ? ciclo(h, 60, 10) : null),
    caso: {
      desde: "hoje às 13:32", ha: "há 3 h", dono: null,
      fatos: [["wifi-off", "Sem sinal desde <b>hoje às 13:32</b>"], ["check", "A última leitura era <b>58%</b>, dentro do normal"]],
      dica: "Costuma ser queda de Wi-Fi ou de energia no prédio. Ligar para a portaria antes de mandar técnico.",
    },
  }]));

  const nomes = [["Edifício Montreal", "Paraíso"], ["Residencial Bela Vista", "Bela Vista"], ["Condomínio Parque das Flores", "Jabaquara"], ["Edifício São Lucas", "Aclimação"], ["Residencial Villa Lobos", "Alto de Pinheiros"], ["Edifício Atlântico", "Brooklin"], ["Condomínio Vale Verde", "Butantã"]];
  const cheia = [...structuredClone(HOJE), ...nomes.map(([n, b], i) => {
    const duas = i % 3 !== 1;
    const base = 58 + (i * 7) % 30;
    const res = [];
    if (duas) res.push({ id: "c" + i, nome: "Cisterna", tipo: "inferior", nivel: 80 + i % 4 * 4, sit: "ok", sinal: "agora", serie: serie(h => 82 + ruido(h + i, 2)) });
    res.push({ id: "s" + i, nome: i % 2 ? "Caixa superior" : "Caixa Torre 1", tipo: "superior", nivel: base, sit: "ok", sinal: i % 3 ? "agora" : "há 1 min", bomba: i % 2 ? "ligada" : "desligada", ligou: 3 + i % 4, serie: serie(h => ciclo(h, base, 13, i)) });
    return C(200 + i, n, b + " · São Paulo", res);
  })];
  const CEN = { hoje: HOJE, ruim, cheia };

  // ── estado ──
  const st = { cen: "hoje", filtro: "todos", busca: "", abertos: new Set(), fechados: new Set(), foco: {}, janela: 168, assumidos: new Set() };
  const PESO = { ri: 0, mudo: 1, at: 2, ok: 3 };
  const pior = c => c.res.reduce((a, r) => (PESO[r.sit] < PESO[a] ? r.sit : a), "ok");
  const SELO = { ok: "Normal", at: "Nível baixo", ri: "Nível crítico", mudo: "Sem sinal" };
  const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  function dados() {
    return CEN[st.cen].map(c => {
      const assumido = st.assumidos.has(c.id);
      return { ...c, sit: pior(c), res: c.res.map(r => (r.caso && assumido && !r.caso.dono ? { ...r, caso: { ...r.caso, dono: { nome: "Pedro", quando: "agora", chamado: null } } } : r)) };
    });
  }
  const problema = c => c.sit !== "ok";
  const estaAberto = c => (problema(c) && !st.fechados.has(c.id)) || st.abertos.has(c.id);

  // ── veredito ──
  function veredito(todos) {
    const ruins = todos.filter(problema);
    const nRes = todos.reduce((s, c) => s + c.res.length, 0);
    const t = document.getElementById("vTitulo"), s = document.getElementById("vSub");
    const temRi = ruins.some(c => c.sit === "ri");
    if (!ruins.length) {
      t.className = "is-ok";
      t.innerHTML = `Tudo normal nos <span class="n">${todos.length}</span> prédios`;
      s.textContent = `${nRes} reservatórios com sinal e acima de ${FAIXA.baixo}%.`;
    } else {
      t.className = temRi ? "is-ri" : "is-at";
      t.innerHTML = `<span class="n">${ruins.length}</span> ${ruins.length === 1 ? "prédio pede" : "prédios pedem"} atenção`;
      const ok = todos.length - ruins.length;
      const semDono = ruins.filter(c => c.res.some(r => r.caso && !r.caso.dono)).length;
      s.textContent = `${semDono ? (semDono === ruins.length ? (ruins.length === 1 ? "Ninguém assumiu ainda. " : "Ninguém assumiu ainda. ") : `${semDono} sem ninguém cuidando. `) : "Todos já têm alguém cuidando. "}Os outros ${ok} estão normais.`;
    }
    const sb = document.getElementById("sbN");
    sb.textContent = ruins.length || "";
    const nMudo = todos.filter(c => c.sit === "mudo").length;
    document.getElementById("filtros").innerHTML = [["todos", "Todos", todos.length], ["atencao", "Pedem atenção", ruins.length], ["mudo", "Sem sinal", nMudo]]
      .map(([k, n, q]) => `<button type="button" data-f="${k}" class="${st.filtro === k ? "on" : ""}" aria-pressed="${st.filtro === k}">${n} <b>${q}</b></button>`).join("");
  }

  // ── peças ──
  function tanque(r, c, grande) {
    const tag = grande ? "button" : "div";
    const foco = grande && (st.foco[c.id] || focoPadrao(c)) === r.id;
    return `<${tag} ${grande ? `type="button" data-tq="${c.id}:${r.id}" aria-pressed="${foco}" title="Ver o gráfico deste reservatório"` : ""} class="tq ${r.sit}${foco ? " foco" : ""}">
      <span class="tq-corpo" role="img" aria-label="${r.nome}: ${r.nivel}%">
        <span class="tq-z ri"></span><span class="tq-z at"></span>
        <span class="tq-agua" data-n="${r.nivel}"></span>
        <span class="tq-m" style="bottom:${FAIXA.baixo}%"></span><span class="tq-m" style="bottom:${FAIXA.critico}%"></span>
      </span>
      <span class="tq-pct">${r.nivel}%</span>
      <span class="tq-nome">${r.nome}</span>
    </${tag}>`;
  }
  // Cisterna primeiro, depois a bomba que a leva até a caixa. Prédio sem
  // cisterna cadastrada: o cano vem da rua.
  function sinotico(c, grande) {
    const ord = [...c.res].sort((a, b) => (a.tipo === "inferior" ? 0 : 1) - (b.tipo === "inferior" ? 0 : 1));
    let html = "";
    ord.forEach((r, i) => {
      if ("bomba" in r) html += cano(r);
      else if (i > 0) html += `<span class="cano vazio"></span>`;
      html += tanque(r, c, grande);
    });
    return `<div class="sin">${html}</div>`;
  }
  function cano(r) {
    const b = r.bomba;
    const cls = b == null ? "mudo" : r.estranha ? "estranha" : b === "ligada" ? "on" : "";
    const txt = b == null ? "bomba<br>sem leitura" : r.estranha ? `bomba ${b}<br>${b === "ligada" ? "e não enche" : "e não liga"}` : `bomba ${b}`;
    const d = "M0,82 H50 V7 H100";
    return `<span class="cano ${cls}">
      <svg class="tubo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><path class="fluxo" d="${d}"/></svg>
      <span class="bomba ${cls}">${ico(b == null ? "help-circle" : "fan")}</span>
      <span class="bomba-txt">${txt}</span>
    </span>`;
  }
  const focoPadrao = c => (c.res.find(r => r.sit !== "ok") || c.res.find(r => r.tipo === "superior") || c.res[0]).id;

  function selo(c, r) {
    const aceso = r?.caso && !r.caso.dono;
    return `<span class="selo ${c.sit}${aceso ? " aceso" : ""}"><i></i>${SELO[c.sit]}${r?.caso ? ` · ${r.caso.ha}` : ""}</span>`;
  }

  function compacto(c) {
    const sup = c.res.find(r => r.tipo === "superior") || c.res[0];
    return `<article class="q compacto ${c.sit}">
      <button type="button" class="q-cab" data-abrir="${c.id}" aria-expanded="false">
        <span class="q-nome"><h3>${c.nome}</h3><span>${c.bairro}</span></span>
        ${selo(c)}
      </button>
      ${sinotico(c, false)}
      <div class="q-rod"><span>Sinal <b>${sup.sinal}</b></span>${sup.ligou ? `<span>Bomba ligou <b>${sup.ligou}×</b> hoje</span>` : `<span>${c.res.length} reservatório${c.res.length > 1 ? "s" : ""}</span>`}</div>
    </article>`;
  }

  function aberto(c) {
    const fid = st.foco[c.id] || focoPadrao(c);
    const r = c.res.find(x => x.id === fid);
    const comCaso = c.res.find(x => x.caso);
    const caso = comCaso?.caso;
    const acoes = caso
      ? caso.dono
        ? `${caso.dono.chamado ? `<button type="button" class="bt pri">${ico("arrow-right")}Ver ${caso.dono.chamado}</button>` : `<button type="button" class="bt pri">${ico("plus")}Abrir chamado</button>`}<button type="button" class="bt fant">Resolver alerta</button>`
        : `<button type="button" class="bt pri">${ico("plus")}Abrir chamado</button><button type="button" class="bt" data-assumir="${c.id}">${ico("hand")}Assumir</button><button type="button" class="bt fant">Resolver alerta</button>`
      : `<button type="button" class="bt">${ico("plus")}Abrir chamado</button>`;
    const fecha = `<button type="button" class="bt fant fechar" data-fechar="${c.id}" aria-label="Recolher">${ico("chevron-up")}</button>`;
    return `<article class="q aberto ${c.sit}">
      <div class="q-cab">
        <span class="q-nome"><span class="q-tit"><h3>${c.nome}</h3>${selo(c, comCaso)}</span><span>${c.bairro} · <a href="#" style="color:inherit">ficha do prédio</a></span></span>
        <span class="q-acoes">${acoes}${fecha}</span>
      </div>
      <div class="q-corpo">
        ${sinotico(c, true)}
        <section class="caso">${caso ? `
          <h4>O que está acontecendo</h4>
          <ul>${caso.fatos.map(([i, t]) => `<li>${ico(i)}<span>${t}</span></li>`).join("")}</ul>
          <p class="dica">${caso.dica}</p>
          <div class="dono">${caso.dono
            ? `<span class="av">${caso.dono.nome[0]}</span><span><b style="color:var(--tinta)">${caso.dono.nome}</b> assumiu ${caso.dono.quando}${caso.dono.chamado ? ` · chamado ${caso.dono.chamado} aberto` : ""}</span>`
            : `<span class="av vazio">${ico("user")}</span><span>Ninguém assumiu · nenhum chamado aberto</span>`}</div>`
          : `
          <h4>Tudo normal</h4>
          <ul>
            <li>${ico("radio")}<span>Sinal <b>${r.sinal}</b> em todos os reservatórios</span></li>
            ${c.res.find(x => x.ligou) ? `<li>${ico("fan")}<span>A bomba ligou <b>${c.res.find(x => x.ligou).ligou} vezes</b> hoje, sempre desligando cheia</span></li>` : ""}
            <li>${ico("check")}<span>Nenhum alerta nos últimos 30 dias</span></li>
          </ul>`}
        </section>
        <section class="graf">
          <h4>${r.nome}
            <span class="seg" role="group" aria-label="Período">
              <button type="button" data-j="24" class="${st.janela === 24 ? "on" : ""}">24 h</button>
              <button type="button" data-j="168" class="${st.janela === 168 ? "on" : ""}">7 dias</button>
            </span>
            <button type="button" class="bt fant" style="height:28px;padding:0 8px" title="Histórico completo e PDF">${ico("file-down")}PDF</button>
          </h4>
          ${grafico(r)}
        </section>
      </div>
    </article>`;
  }

  function grafico(r) {
    const W = 520, Hh = 190, pl = 34, pr = 62, pt = 10, pb = 22;
    const t0 = AGORA - st.janela * H, t1 = AGORA;
    const p = r.serie.filter(q => q[0] >= t0);
    if (p.length < 2) return `<p class="graf-rod">Sem leituras no período.</p>`;
    const x = t => pl + (t - t0) / (t1 - t0) * (W - pl - pr), y = v => pt + (1 - v / 100) * (Hh - pt - pb);
    const d = p.map((q, i) => `${i ? "L" : "M"}${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join("");
    const ult = p[p.length - 1];
    const cor = { ok: "#1a3a9e", at: "#b07a10", ri: "#c4372a", mudo: "#8a94ad" }[r.sit];
    const lim = [[FAIXA.baixo, "baixo", "#886116"], [FAIXA.critico, "crítico", "#790000"]];
    const marcas = st.janela > 24 ? [...Array(7)].map((_, i) => AGORA - (6 - i) * 24 * H) : [AGORA - 24 * H, AGORA - 16 * H, AGORA - 8 * H, AGORA];
    const fmt = (t, i, n) => i === n - 1 ? "agora" : st.janela > 24 ? new Date(t).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") : new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const min = Math.round(Math.min(...p.map(q => q[1]))), max = Math.round(Math.max(...p.map(q => q[1])));
    return `<svg class="graf-svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Nível de ${r.nome}: entre ${min}% e ${max}% no período, agora ${r.nivel}%">
      ${[0, 50, 100].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(6,16,51,.08)"/><text x="${pl - 8}" y="${y(v) + 3.5}" text-anchor="end">${v}%</text>`).join("")}
      ${lim.map(([v, n, c]) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-opacity=".55" stroke-dasharray="5 4"/><text class="rot" x="${W - pr + 8}" y="${y(v) + 4}" style="fill:${c}">${n} ${v}%</text>`).join("")}
      <path d="${d}L${x(ult[0])},${y(0)}L${x(p[0][0])},${y(0)}Z" fill="${cor}" fill-opacity=".07"/>
      <path d="${d}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(ult[0])}" cy="${y(ult[1])}" r="4.5" fill="${cor}" stroke="#fff" stroke-width="2"/>
      ${marcas.map((t, i) => `<text x="${x(t)}" y="${Hh - 4}" text-anchor="${i === 0 ? "start" : i === marcas.length - 1 ? "end" : "middle"}">${fmt(t, i, marcas.length)}</text>`).join("")}
    </svg>
    <p class="graf-rod">Entre <b>${min}%</b> e <b>${max}%</b> ${st.janela > 24 ? "nos últimos 7 dias" : "nas últimas 24 horas"}.</p>`;
  }

  // ── tela ──
  function desenhar(animar) {
    const todos = dados();
    veredito(todos);
    const q = norm(st.busca.trim());
    let lista = todos
      .filter(c => st.filtro === "todos" || (st.filtro === "atencao" ? problema(c) : c.sit === "mudo"))
      .filter(c => !q || norm(c.nome + " " + c.bairro + " " + c.res.map(r => r.nome).join(" ")).includes(q))
      .sort((a, b) => PESO[a.sit] - PESO[b.sit] || a.nome.localeCompare(b.nome));
    const abertosL = lista.filter(estaAberto), compactos = lista.filter(c => !estaAberto(c));
    let html = "";
    if (!lista.length) {
      html = st.filtro === "todos" || q
        ? `<div class="calmo">${ico("search")}<div><b>Nenhum prédio com essa busca.</b><span>Confira o nome ou limpe o campo.</span></div></div>`
        : `<div class="calmo">${ico("circle-check")}<div><b>${st.filtro === "mudo" ? "Todos os aparelhos estão mandando sinal." : "Nada pedindo atenção agora."}</b><span>Todos os reservatórios com sinal e acima de ${FAIXA.baixo}%.</span></div></div>`;
    } else {
      html += abertosL.map(aberto).join("");
      if (compactos.length) {
        if (abertosL.length) html += `<h2 class="grupo-tit">${compactos.every(c => !problema(c)) ? "Normais" : "Os outros"} <b>${compactos.length}</b></h2>`;
        html += compactos.map(compacto).join("");
      }
    }
    const alvo = document.getElementById("quadros");
    alvo.innerHTML = html;
    window.lucide?.createIcons();
    // O único movimento autorado: a água sobe até o nível na primeira pintura.
    const aguas = alvo.querySelectorAll(".tq-agua");
    const encher = () => aguas.forEach(a => { a.style.height = a.dataset.n + "%"; });
    if (animar) requestAnimationFrame(() => requestAnimationFrame(encher));
    else { aguas.forEach(a => { a.style.transition = "none"; }); encher(); }
  }

  document.addEventListener("click", e => {
    const t = e.target;
    let el;
    if ((el = t.closest("[data-cen]"))) {
      st.cen = el.dataset.cen; st.filtro = "todos"; st.abertos.clear(); st.fechados.clear(); st.assumidos.clear(); st.foco = {};
      document.querySelectorAll("[data-cen]").forEach(b => b.classList.toggle("on", b === el));
      desenhar(true); return;
    }
    if ((el = t.closest("[data-f]"))) { st.filtro = el.dataset.f; desenhar(false); return; }
    if ((el = t.closest("[data-abrir]"))) { const id = Number(el.dataset.abrir); st.abertos.add(id); st.fechados.delete(id); desenhar(false); return; }
    if ((el = t.closest("[data-fechar]"))) { const id = Number(el.dataset.fechar); st.abertos.delete(id); st.fechados.add(id); desenhar(false); return; }
    if ((el = t.closest("[data-tq]"))) { const [c, r] = el.dataset.tq.split(":"); st.foco[c] = r; desenhar(false); return; }
    if ((el = t.closest("[data-j]"))) { st.janela = Number(el.dataset.j); desenhar(false); return; }
    if ((el = t.closest("[data-assumir]"))) { st.assumidos.add(Number(el.dataset.assumir)); desenhar(false); return; }
    if (t.closest('a[href="#"]')) e.preventDefault();
  });
  document.getElementById("busca").addEventListener("input", e => { st.busca = e.target.value; desenhar(false); });

  desenhar(true);
})();
