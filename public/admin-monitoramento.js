// ============================================================
// MONITORAMENTO — quadros de comando por prédio (03/12/2026)
// ============================================================
//
// Substitui a lista + painel lateral da etapa 2 (19/11). Cada prédio é um
// QUADRO: os reservatórios desenhados como colunas d'água, com a bomba entre
// a cisterna e a caixa, como na casa de máquinas. O prédio que pede atenção
// vem primeiro e ABERTO na largura toda (o caso escrito, o gráfico, os
// alertas); os normais ficam em quadros compactos, que abrem no clique.
// Maquete aprovada: public/_monitoramento-preview.html (só em /dev/).
//
// Nenhuma regra de alerta nova: faixas iguais ao backend (baixo < 45 %,
// crítico < 20 %), "sem sinal" = `offline` do /admin/status. Novo só o
// "Assumir" (PATCH /alertas/:id/assumir, migration 119), que grava quem está
// cuidando; o quadro para de piscar e mostra o nome.
//
// ⚠️ O que continua igual e é usado de fora: `gbMonEscolher(idReservatório)`
// (Ctrl+K e Hoje), o endereço #/monitoramento/<id>, o mapa com os técnicos,
// o "Histórico e PDF" (modal da Telemetria) e os comentários (tela Alertas).
//
// ⚠️ O polling (7 s) redesenha por quadro e só troca o que mudou: o HTML de
// cada quadro é comparado com o da última pintura. Sem isso a tela inteira
// piscava, e o foco do teclado se perdia a cada 7 segundos.
//
// Roda depois do admin.js (lê os globais dele).

(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icones = raiz => window.lucide?.createIcons?.({ root: raiz });

  const st = {
    modo: "quadros",        // quadros | mapa
    filtro: "todos",        // todos | atencao | mudo
    condo: "",
    busca: "",
    abertos: new Set(),     // prédios abertos à mão
    fechados: new Set(),    // prédios com problema recolhidos à mão
    foco: {},               // condoId → id do reservatório no gráfico
    horas: 168,
    hist: new Map(),        // `${device}:${horas}` → { ts, pontos } | { erro } | { carregando }
    histAlertas: new Map(), // device → { ts, itens } | { erro } | { carregando }
    pintado: new Map(),     // condoId → HTML da última pintura
    ordem: "",
    encheu: false,          // a água sobe uma vez, na primeira pintura
    mapa: null, camada: null,
    grafW: 0,               // largura útil da coluna do gráfico, em px
  };

  // Faixas — as mesmas de src/config.js (LIMIARES_NIVEL), que o alerta usa.
  const FAIXA = { baixo: 45, critico: 20 };
  const PESO = { mudo: 0, ri: 0, at: 1, ok: 2 };

  // ===== DADOS =====
  // ⚠️ A SITUAÇÃO É O PIOR ENTRE O NÚMERO E O ALERTA ABERTO. O alerta tem
  // histerese (para "melhorar" o nível precisa subir 5 pontos além da faixa):
  // a 47% com nivel_baixo aberto, o reservatório continua "Nível baixo".
  function predios() {
    const mapa = new Map();
    for (const g of (typeof _statusData !== "undefined" && Array.isArray(_statusData) ? _statusData : [])) {
      const cid = g.condominio?.id;
      if (!mapa.has(cid)) {
        mapa.set(cid, {
          id: cid,
          nome: g.condominio?.nome_fantasia || g.condominio?.nome || "Condomínio",
          bairro: [g.condominio?.bairro, g.condominio?.cidade].filter(Boolean).join(" · "),
          lat: g.condominio?.lat, lng: g.condominio?.lng,
          res: [],
        });
      }
      const p = mapa.get(cid);
      for (const r of (g.reservatorios || [])) {
        const pct = r.ultima_leitura?.nivel_pct;
        const nivel = pct != null ? Math.round(Number(pct)) : null;
        const alertas = alertasDe(r.device_id);
        const tipos = new Set(alertas.map(a => a.tipo));
        let sit = "ok", motivo = "Normal";
        if (r.offline) { sit = "mudo"; motivo = "Sem sinal"; }
        else if (nivel == null) { sit = "mudo"; motivo = "Sem leitura"; }
        else if (nivel < FAIXA.critico || tipos.has("nivel_muito_baixo")) { sit = "ri"; motivo = "Nível crítico"; }
        else if (nivel < FAIXA.baixo || tipos.has("nivel_baixo")) { sit = "at"; motivo = "Nível baixo"; }
        else if (tipos.has("extravasamento")) { sit = "at"; motivo = "Extravasando"; }
        const b = r.ultima_leitura?.bomba_ligada;
        p.res.push({ ...r, nivel, sit, motivo, alertas, bomba: r.offline || b == null ? null : !!b });
      }
    }
    const out = [...mapa.values()].filter(p => p.res.length);
    for (const p of out) {
      p.pior = p.res.reduce((a, r) => (PESO[r.sit] < PESO[a.sit] ? r : a), p.res[0]);
      p.sit = p.pior.sit;
      p.alertas = p.res.flatMap(r => r.alertas.map(a => ({ ...a, res: r })));
    }
    return out;
  }
  const alertasDe = device => (typeof _alertasAbertos !== "undefined" ? _alertasAbertos || [] : []).filter(a => a.device_id === device);
  const problema = p => p.sit !== "ok";
  // Alguém cuidando = alerta assumido ou chamado aberto para o prédio. Só então
  // a lâmpada para de piscar e o veredito deixa de dizer "ninguém assumiu".
  const temDono = p => p.alertas.some(a => a.assumido_por) || !!chamadoAberto(p.id);
  const estaAberto = p => (problema(p) && !st.fechados.has(p.id)) || st.abertos.has(p.id);
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function filtrados(lista) {
    const q = norm(st.busca.trim());
    return lista
      .filter(p => st.filtro === "todos" || (st.filtro === "atencao" ? problema(p) : p.res.some(r => r.sit === "mudo")))
      .filter(p => !st.condo || String(p.id) === String(st.condo))
      .filter(p => !q || norm(`${p.nome} ${p.bairro} ${p.res.map(r => `${r.nome} ${r.device_id}`).join(" ")}`).includes(q))
      .sort((a, b) => PESO[a.sit] - PESO[b.sit] || (a.pior.nivel ?? 999) - (b.pior.nivel ?? 999) || a.nome.localeCompare(b.nome));
  }

  function rel(iso) {
    if (!iso) return "";
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return "agora";
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
    const d = Math.floor(s / 86400);
    if (d <= 30) return `há ${d} dia${d === 1 ? "" : "s"}`;
    return "em " + new Date(iso).toLocaleDateString("pt-BR");
  }
  // "hoje às 09:40", "ontem às 14:10", "02/12 às 08:00"
  function quando(iso) {
    const d = new Date(iso), h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const hoje = new Date(); const ontem = new Date(Date.now() - 86400e3);
    if (d.toDateString() === hoje.toDateString()) return `hoje às ${h}`;
    if (d.toDateString() === ontem.toDateString()) return `ontem às ${h}`;
    return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${h}`;
  }
  const TIPO_ALERTA = {
    dispositivo_offline: "Sem sinal", nivel_baixo: "Nível baixo", nivel_muito_baixo: "Nível muito baixo",
    extravasamento: "Extravasamento",
    bomba_desligada: "Bomba parada", bomba_ligada_continuo: "Bomba ligada sem parar",
  };
  const tipoAlerta = t => TIPO_ALERTA[t] || String(t || "Alerta").replaceAll("_", " ");
  // O banco guarda superior | inferior | outro; caixa/cisterna são valores antigos.
  const TIPO_NOME = { superior: "Caixa superior", inferior: "Cisterna (inferior)", outro: "Outro", caixa: "Caixa d'água", cisterna: "Cisterna" };
  // ⚠️ Cadastro antigo usa tipo "caixa" até para a cisterna: o nome desempata.
  const ehInferior = r => r.tipo === "inferior" || r.tipo === "cisterna"
    || (r.tipo !== "superior" && /cisterna|inferior/i.test(r.nome || ""));
  const ehSuperior = r => !ehInferior(r) && (r.tipo === "superior" || r.tipo === "caixa" || r.tipo == null);
  // Ordem do desenho: cisterna, caixas e, à parte, os outros (poço, reserva).
  // O "outro" não é água potável: no meio da linha, o cano parecia sair dele.
  const ehOutro = r => !ehInferior(r) && !ehSuperior(r);
  const ordemSin = r => (ehInferior(r) ? 0 : ehSuperior(r) ? 1 : 2);
  // Último CONTATO do aparelho (last_seen), não a última leitura gravada.
  const sinal = r => r.last_seen || r.ultima_leitura?.criado_em || null;
  const chamadoAberto = cid => (typeof _chamadosData !== "undefined" ? _chamadosData || [] : [])
    .filter(ch => Number(ch.condominio_id) === Number(cid) && typeof _chEmAberto === "function" && _chEmAberto(ch.status) && ch.plano_manutencao_id == null)
    .sort((a, b) => new Date(b.criado_em || 0) - new Date(a.criado_em || 0))[0] || null;
  const chNum = id => `CH-${String(id).padStart(4, "0")}`;

  // ===== LEITURA DO HISTÓRICO =====
  // Tendência das últimas 6 horas e se a bomba ligou desde o alerta, tiradas
  // da série do gráfico (buckets de 1 h em 7 dias, 30 min em 24 h).
  function leituraHist(r, desdeIso) {
    const c = st.hist.get(`${r.device_id}:${st.horas}`);
    if (!c?.pontos || c.pontos.length < 2) return null;
    const ult = c.pontos.filter(p => p.t >= Date.now() - 6 * 3600e3);
    let tend = null;
    if (ult.length >= 2) {
      const dv = ult[ult.length - 1].v - ult[0].v, dh = Math.max(1, (ult[ult.length - 1].t - ult[0].t) / 3600e3);
      const min = Math.min(...ult.map(p => p.v)), max = Math.max(...ult.map(p => p.v));
      if (max - min <= 3) tend = { tipo: "parado", min, max };
      else tend = { tipo: dv < 0 ? "caindo" : "subindo", taxa: Math.max(1, Math.round(Math.abs(dv) / dh)) };
    }
    const desde = desdeIso ? new Date(desdeIso).getTime() : Date.now() - 6 * 3600e3;
    const trecho = c.pontos.filter(p => p.t >= desde && p.b != null);
    const bombaLigou = trecho.length ? trecho.some(p => p.b) : null;
    return { tend, bombaLigou };
  }

  // ===== O CASO: o que está acontecendo, em frases =====
  function caso(p) {
    const r = p.pior;
    const a = r.alertas.find(x => x.tipo === "nivel_muito_baixo") || r.alertas.find(x => x.tipo === "nivel_baixo")
      || r.alertas.find(x => x.tipo === "dispositivo_offline") || r.alertas[0] || null;
    const fatos = [];
    let dica = "", estranha = false;
    if (r.sit === "mudo") {
      const s = sinal(r);
      fatos.push(["wifi-off", s ? `Sem sinal desde <b>${quando(s)}</b>` : "O aparelho <b>nunca enviou leitura</b>"]);
      if (r.nivel != null) fatos.push(["check", `A última leitura era <b>${r.nivel}%</b>${r.nivel >= FAIXA.baixo ? ", dentro do normal" : `, abaixo de ${FAIXA.baixo}%`}`]);
      dica = "Sem sinal costuma ser queda de Wi-Fi ou de energia no prédio. Vale ligar para a portaria antes de mandar técnico.";
      return { fatos, dica, estranha, alerta: a };
    }
    const h = leituraHist(r, a?.criado_em);
    if (r.motivo === "Extravasando") {
      const ax = r.alertas.find(x => x.tipo === "extravasamento");
      fatos.push(["waves", `Água acima do ladrão${ax ? ` desde <b>${quando(ax.criado_em)}</b>` : ""}`]);
      dica = "Água passando do ladrão: a bomba pode não estar desligando na hora certa.";
    } else if (a) {
      fatos.push(["clock", `${tipoAlerta(a.tipo)} desde <b>${quando(a.criado_em)}</b>`]);
    } else {
      fatos.push(["clock", `Em <b>${r.nivel}%</b>, abaixo de ${r.sit === "ri" ? FAIXA.critico : FAIXA.baixo}%`]);
    }
    if (h?.tend) {
      const t = h.tend;
      fatos.push(t.tipo === "parado" ? ["minus", `Parado entre ${Math.round(t.min)}% e ${Math.round(t.max)}% nas últimas 6 horas`]
        : t.tipo === "caindo" ? ["trending-down", `Caindo cerca de <b>${t.taxa}% por hora</b>`]
        : ["trending-up", `Subindo cerca de <b>${t.taxa}% por hora</b>`]);
    }
    if (r.bomba != null) {
      if (r.bomba) fatos.push(["fan", `A bomba está <b>ligada</b>${h?.tend && h.tend.tipo !== "subindo" ? ", mas o nível não sobe" : ""}`]);
      else if (h?.bombaLigou === false) fatos.push(["fan", `A bomba <b>não ligou</b> ${a ? "desde o alerta" : "nas últimas horas"}`]);
      else fatos.push(["fan", "A bomba está <b>desligada</b> agora"]);
    }
    const subindo = h?.tend?.tipo === "subindo";
    if (r.motivo !== "Extravasando" && (r.sit === "at" || r.sit === "ri")) {
      if (subindo) dica = "O nível já está subindo; pode ter sido só consumo alto. Vale acompanhar antes de mandar técnico.";
      else if (r.bomba === true) { estranha = true; dica = "Bomba ligada e o nível não sobe: a entrada não está vencendo o consumo. Conferir a cisterna e o recalque."; }
      else if (r.bomba === false) { estranha = true; dica = "Nível baixo com a bomba desligada: conferir se a bomba está recebendo comando e se a cisterna tem água."; }
    }
    return { fatos, dica, estranha, alerta: a };
  }

  // ===== PEÇAS =====
  function tanque(r, p, grande) {
    const foco = grande && focoDe(p) === r.id;
    const tag = grande ? "button" : "div";
    const pct = r.nivel == null ? "—" : `${r.nivel}%`;
    return `<${tag} ${grande ? `type="button" data-mn-tq="${p.id}:${r.id}" aria-pressed="${foco}" title="Ver o gráfico de ${esc(r.nome || r.device_id)}"` : ""} class="mn-tq is-${r.sit}${foco ? " is-foco" : ""}">
      <span class="mn-tq-corpo" role="img" aria-label="${esc(r.nome || r.device_id)}: ${pct}, ${esc(r.motivo)}">
        <span class="mn-tq-z is-ri"></span><span class="mn-tq-z is-at"></span>
        <span class="mn-tq-agua" style="height:${r.nivel == null ? 0 : Math.max(0, Math.min(100, r.nivel))}%"></span>
        <span class="mn-tq-m" style="bottom:${FAIXA.baixo}%"></span><span class="mn-tq-m" style="bottom:${FAIXA.critico}%"></span>
      </span>
      <span class="mn-tq-pct">${pct}</span>
      <span class="mn-tq-nome">${esc(r.nome || r.device_id)}</span>
    </${tag}>`;
  }
  // Cisterna primeiro; a bomba entra antes do reservatório que manda o estado
  // dela (a caixa). Prédio sem cisterna cadastrada: o cano vem da rua.
  function sinotico(p, grande, estranhaId) {
    const ord = [...p.res].sort((a, b) => ordemSin(a) - ordemSin(b));
    const sups = ord.filter(ehSuperior);
    if (sups.length >= 2) return sinoticoRamal(p, grande, estranhaId, ord, sups);
    let html = "";
    ord.filter(r => !ehOutro(r)).forEach((r, i) => {
      // Cada aparelho mede a bomba que enche o próprio reservatório; ela é
      // desenhada antes das caixas (quem recebe água bombeada).
      if (ehSuperior(r) && (r.bomba != null || r.offline)) html += cano(r, r.id === estranhaId);
      else if (i > 0) html += `<span class="mn-cano is-vazio"></span>`;
      html += tanque(r, p, grande);
    });
    html += aParte(ord, p, grande, !!html);
    return `<div class="mn-sin${p.res.length > 2 ? " is-largo" : ""}">${html}</div>`;
  }
  // Poço (chuva, reúso), reserva etc. não abastecem nem recebem das caixas de
  // água potável: ficam depois de um divisor, sem cano ligando à linha.
  function aParte(ord, p, grande, temAntes) {
    const outros = ord.filter(ehOutro);
    if (!outros.length) return "";
    return (temAntes ? `<span class="mn-sep" aria-hidden="true"></span>` : "")
      + outros.map((r, i) => (i > 0 ? `<span class="mn-cano is-vazio"></span>` : "") + tanque(r, p, grande)).join("");
  }
  // Duas ou mais caixas superiores (torres): cada uma tem a própria bomba e o
  // próprio recalque, lado a lado. Um cano só sai da casa de máquinas, cada
  // bomba sobe para uma altura e o ramal passa POR CIMA das caixas mais perto
  // até descer na sua. Não se liga caixa a caixa (uma torre não enche a outra)
  // e o tronco sai dos inferiores (cisterna); o "outro" fica fora da linha.
  function sinoticoRamal(p, grande, estranhaId, ord, sups) {
    const n = sups.length;
    const temBomba = r => r.bomba != null || r.offline;
    const xB = j => 100 * (n - j - 0.5) / n;          // bomba da caixa j (0 = a mais perto)
    const yR = j => (j === 0 ? 7 : -12 * j);           // altura do ramal da caixa j
    const ligada = r => r.bomba === true && r.id !== estranhaId;
    // j = -1 é o tronco comum: corre água se qualquer bomba está ligada.
    const on = j => ((j < 0 ? sups.some(ligada) : ligada(sups[j])) ? " is-on" : "");
    const linha = (d, j) => `<path d="${d}"/><path class="mn-fluxo${on(j)}" d="${d}"/>`;
    let html = "";
    ord.filter(ehInferior).forEach((r, i) => {
      if (i > 0) html += `<span class="mn-cano is-vazio"></span>`;
      html += tanque(r, p, grande);
    });
    let tubo = linha(`M0,82 H${xB(0)}`, -1), bombas = "";
    sups.forEach((r, j) => {
      tubo += linha(`M${xB(j)},82 V${yR(j)} H100`, j);
      if (!temBomba(r)) return;
      const k = cano(r, r.id === estranhaId, true);
      bombas += `<span class="mn-bomba-ramal ${k.cls}" style="left:${xB(j)}%" title="Bomba de ${esc(r.nome || r.device_id)}">
        <span class="mn-bomba ${k.cls}">${ico(r.bomba == null ? "circle-help" : "fan")}</span>
        <span class="mn-bomba-txt">${k.txt}</span></span>`;
    });
    html += `<span class="mn-cano is-multi" style="--n:${n}">
      <svg class="mn-tubo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${tubo}</svg>${bombas}</span>`;
    sups.forEach((r, i) => {
      let d = "";
      for (let j = i + 1; j < n; j++) d += linha(`M0,${yR(j)} H100`, j);
      if (i > 0) d += linha(`M0,${yR(i)} H50 V0`, i);
      html += `<span class="mn-ramal"><svg class="mn-tubo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${d}</svg>${tanque(r, p, grande)}</span>`;
    });
    html += aParte(ord, p, grande, true);
    return `<div class="mn-sin is-ramal${p.res.length > 2 ? " is-largo" : ""}" style="--ramais:${n}">${html}</div>`;
  }
  function cano(r, estranha, soPartes) {
    const b = r.bomba;
    const cls = b == null ? "is-mudo" : estranha ? "is-estranha" : b ? "is-on" : "";
    const txt = b == null ? "sem leitura" : estranha ? `bomba ${b ? "ligada" : "desligada"}<br>${b ? "e não enche" : "e não liga"}` : `bomba ${b ? "ligada" : "desligada"}`;
    if (soPartes) return { cls, txt };
    const d = "M0,82 H50 V7 H100";
    return `<span class="mn-cano ${cls}">
      <svg class="mn-tubo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><path class="mn-fluxo" d="${d}"/></svg>
      <span class="mn-bomba ${cls}">${ico(b == null ? "circle-help" : "fan")}</span>
      <span class="mn-bomba-txt">${txt}</span>
    </span>`;
  }
  const focoDe = p => {
    const f = st.foco[p.id];
    if (f != null && p.res.some(r => r.id === f)) return f;
    return (p.res.find(r => r.sit !== "ok") || p.res.find(r => !ehInferior(r)) || p.res[0]).id;
  };
  function selo(p, comTempo) {
    const a = p.alertas.slice().sort((x, y) => new Date(x.criado_em) - new Date(y.criado_em))[0];
    const aceso = problema(p) && !temDono(p);
    return `<span class="mn-selo is-${p.sit}${aceso ? " is-aceso" : ""}"><i></i>${esc(p.pior.motivo)}${comTempo && a ? ` · ${rel(a.criado_em)}` : ""}</span>`;
  }

  function compacto(p) {
    const ref = p.res.find(r => !ehInferior(r)) || p.res[0];
    const s = sinal(ref);
    return `<article class="mn-q is-compacto is-${p.sit}${p.res.length > 3 ? " is-largo" : ""}" data-mn-q="${p.id}">
      <button type="button" class="mn-q-cab" data-mn-abrir="${p.id}" aria-expanded="false">
        <span class="mn-q-nome"><span class="mn-q-tit"><h3>${esc(p.nome)}</h3></span>${p.bairro ? `<span class="mn-q-sub">${esc(p.bairro)}</span>` : ""}</span>
        ${selo(p, true)}
      </button>
      ${sinotico(p, false)}
      <div class="mn-q-rod"><span>${ref.offline ? "Último sinal" : "Sinal"} <b>${s ? rel(s) : "nunca"}</b></span><span>${p.res.length} reservatório${p.res.length > 1 ? "s" : ""}</span></div>
    </article>`;
  }

  function aberto(p) {
    const fid = focoDe(p);
    const r = p.res.find(x => x.id === fid);
    const cs = problema(p) ? caso(p) : null;
    const ch = chamadoAberto(p.id);
    const semDono = p.alertas.filter(a => !a.assumido_por);
    const acoes = `
      ${ch ? `<button type="button" class="mn-bt is-pri" data-mn-ver-ch="${ch.id}">${ico("arrow-right")}Ver ${chNum(ch.id)}</button>`
        : `<button type="button" class="mn-bt${problema(p) ? " is-pri" : ""}" data-mn-chamado="${p.id}">${ico("plus")}Abrir chamado</button>`}
      ${semDono.length ? `<button type="button" class="mn-bt" data-mn-assumir="${semDono.map(a => a.id).join(",")}">${ico("hand")}Assumir</button>` : ""}
      <button type="button" class="mn-bt is-ghost" data-mn-hist-completo="${p.id}:${r.id}">${ico("history")}Histórico e PDF</button>
      <button type="button" class="mn-bt is-ghost mn-fechar" data-mn-fechar="${p.id}" aria-label="Recolher o quadro" title="Recolher">${ico("chevron-up")}</button>`;
    const donos = [...new Map(p.alertas.filter(a => a.assumido_por).map(a => [a.assumido_por, a])).values()];
    const dono = !problema(p) ? ""
      : donos.length ? `<div class="mn-dono"><span class="mn-av">${esc((donos[0].assumido_por_nome || "?").trim()[0] || "?")}</span><span><b>${esc(donos[0].assumido_por_nome || "Alguém")}</b> assumiu ${rel(donos[0].assumido_em)}${ch ? ` · chamado ${chNum(ch.id)} aberto` : ""}</span></div>`
      : `<div class="mn-dono"><span class="mn-av is-vazio">${ico("user")}</span><span>Ninguém assumiu${ch ? ` · chamado ${chNum(ch.id)} aberto` : " · nenhum chamado aberto"}</span></div>`;

    const secCaso = cs ? `
      <h4>O que está acontecendo</h4>
      <ul class="mn-fatos-l">${cs.fatos.map(([i, t]) => `<li>${ico(i)}<span>${t}</span></li>`).join("")}</ul>
      ${cs.dica ? `<p class="mn-dica">${cs.dica}</p>` : ""}
      ${dono}`
      : `
      <h4>Tudo normal</h4>
      <ul class="mn-fatos-l">
        <li>${ico("radio")}<span>Sinal <b>${sinal(r) ? rel(sinal(r)) : "nunca"}</b>${p.res.length > 1 ? " em todos os reservatórios" : ""}</span></li>
        <li>${ico("check")}<span>Todos acima de ${FAIXA.baixo}%, nenhum alerta aberto</span></li>
      </ul>`;

    return `<article class="mn-q is-aberto is-${p.sit}" data-mn-q="${p.id}">
      <div class="mn-q-cab">
        <span class="mn-q-nome">
          <span class="mn-q-tit"><h3>${esc(p.nome)}</h3>${selo(p, true)}</span>
          <span class="mn-q-sub">${p.bairro ? esc(p.bairro) + " · " : ""}<button type="button" class="mn-link" data-mn-predio="${p.id}">ficha do prédio</button></span>
        </span>
        <span class="mn-q-acoes">${acoes}</span>
      </div>
      <div class="mn-q-corpo${p.res.length > 2 ? " is-largo" : ""}">
        ${sinotico(p, true, cs?.estranha ? p.pior.id : null)}
        <section class="mn-caso">${secCaso}${secAlertas(p)}</section>
        <section class="mn-graf">
          <h4><span>${esc(r.nome || r.device_id)}</span>
            <span class="mn-seg mn-seg-p" role="group" aria-label="Período">
              ${[[24, "24 h"], [168, "7 dias"], [720, "30 dias"]].map(([h, n]) => `<button type="button" data-mn-horas="${h}" class="${st.horas === h ? "is-on" : ""}" aria-pressed="${st.horas === h}">${n}</button>`).join("")}
            </span>
          </h4>
          ${grafico(r)}
          <p class="mn-aparelho"><span class="mn-mono">${esc(r.device_id || "—")}</span> · ${esc(TIPO_NOME[r.tipo] || r.tipo || "—")} · ${r.offline ? "último sinal" : "sinal"} ${sinal(r) ? rel(sinal(r)) : "nunca"}</p>
        </section>
      </div>
    </article>`;
  }

  // Alertas abertos do prédio (um por linha, com Resolver e comentários) e os
  // já resolvidos do reservatório do gráfico.
  function secAlertas(p) {
    const abertos = p.alertas;
    const r = p.res.find(x => x.id === focoDe(p));
    const h = st.histAlertas.get(r.device_id);
    if (!h) carregarHistAlertas(r);
    const fechados = h?.itens ? h.itens.filter(a => a.status !== "aberto").slice(0, 4) : [];
    return `
      ${abertos.length ? `<h5>Alertas abertos <span class="mn-n">${abertos.length}</span></h5>
      <ul class="mn-als">${abertos.map(a => `
        <li><i class="mn-pt is-${a.tipo === "dispositivo_offline" ? "cz" : a.tipo === "nivel_muito_baixo" ? "ri" : "at"}"></i>
          <span><b>${esc(tipoAlerta(a.tipo))}</b><small>${esc(a.res.nome || a.res.device_id)} · ${rel(a.criado_em)}${a.assumido_por ? ` · ${esc(a.assumido_por_nome || "assumido")}` : ""}</small></span>
          <span class="mn-als-acoes">
            <button type="button" class="mn-bt is-p" data-mn-resolver="${a.id}">Resolver</button>
            <button type="button" class="mn-bt is-p is-ghost" data-mn-comentar="${a.id}" title="Comentários e análise por IA" aria-label="Comentários e análise por IA">${ico("message-square")}</button>
          </span></li>`).join("")}</ul>` : ""}
      ${fechados.length ? `<h5>Alertas anteriores · ${esc(r.nome || r.device_id)}</h5>
      <ul class="mn-hist">${fechados.map(a => {
        const dur = a.atualizado_em && a.criado_em ? Math.max(0, (new Date(a.atualizado_em) - new Date(a.criado_em)) / 60000) : null;
        const durTxt = dur == null ? "" : dur < 60 ? `${Math.round(dur)} min` : dur < 1440 ? `${Math.round(dur / 60)} h` : `${Math.round(dur / 1440)} dias`;
        return `<li>${esc(tipoAlerta(a.tipo))}<small>${new Date(a.criado_em).toLocaleDateString("pt-BR")}${durTxt ? " · resolvido em " + durTxt : ""}</small></li>`;
      }).join("")}</ul>` : ""}`;
  }

  function grafico(r) {
    const c = st.hist.get(`${r.device_id}:${st.horas}`);
    if (!c || (!c.pontos && !c.erro)) { carregarGrafico(r); return `<div class="mn-graf-esq"></div>`; }
    if (c.erro) return `<div class="mn-graf-msg">Não consegui carregar o histórico. <button type="button" class="mn-link" data-mn-graf-tentar="${esc(r.device_id)}">Tentar de novo</button></div>`;
    const pts = c.pontos;
    if (pts.length < 2) return `<div class="mn-graf-msg">Sem leituras ${st.horas === 24 ? "nas últimas 24 horas" : st.horas === 168 ? "na última semana" : "nos últimos 30 dias"}.</div>`;
    // Desenhado na largura real da coluna (medida depois da pintura), com
    // altura fixa: com viewBox fixo o gráfico crescia em altura na coluna larga.
    const W = Math.max(300, st.grafW || 520), Hh = 200, pl = 34, pr = 66, pt = 10, pb = 22;
    // A janela anda de minuto em minuto, não a cada polling: com Date.now()
    // cru o desenho mudava a cada 7 s e o quadro era repintado sem dado novo.
    const t1 = Math.ceil(Date.now() / 60000) * 60000, t0 = t1 - st.horas * 3600e3;
    const x = t => pl + Math.max(0, (t - t0) / (t1 - t0)) * (W - pl - pr);
    const y = v => pt + (1 - Math.max(0, Math.min(100, v)) / 100) * (Hh - pt - pb);
    const d = pts.map((q, i) => `${i ? "L" : "M"}${x(q.t).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
    const ult = pts[pts.length - 1];
    const cor = { ok: "#1a3a9e", at: "#b07a10", ri: "#c4372a", mudo: "#8a94ad" }[r.sit] || "#1a3a9e";
    const lim = [[FAIXA.baixo, "baixo", "#886116"], [FAIXA.critico, "crítico", "#790000"]];
    const n = st.horas === 24 ? 4 : st.horas === 168 ? 7 : 5;
    const marcas = [...Array(n)].map((_, i) => t0 + ((i + (st.horas === 168 ? 1 : 0)) / (st.horas === 168 ? n : n - 1)) * (t1 - t0));
    const fmt = (t, i) => {
      if (i === marcas.length - 1) return "agora";
      const dt = new Date(t);
      if (st.horas === 24) return dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      if (st.horas === 168) return dt.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
      return dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    };
    const min = Math.round(Math.min(...pts.map(q => q.v))), max = Math.round(Math.max(...pts.map(q => q.v)));
    return `<svg class="mn-svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Nível de ${esc(r.nome || r.device_id)}: entre ${min}% e ${max}% no período, agora ${Math.round(ult.v)}%">
      ${[0, 50, 100].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(6,16,51,.08)"/><text x="${pl - 8}" y="${y(v) + 3.5}" text-anchor="end">${v}%</text>`).join("")}
      ${lim.map(([v, nm, c2]) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${c2}" stroke-opacity=".55" stroke-dasharray="5 4"/><text class="mn-rot" x="${W - pr + 8}" y="${y(v) + 4}" style="fill:${c2}">${nm} ${v}%</text>`).join("")}
      <path d="${d}L${x(ult.t).toFixed(1)},${y(0)}L${x(pts[0].t).toFixed(1)},${y(0)}Z" fill="${cor}" fill-opacity=".07"/>
      <path d="${d}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(ult.t)}" cy="${y(ult.v)}" r="4.5" fill="${cor}" stroke="#fff" stroke-width="2"/>
      ${marcas.map((t, i) => `<text x="${x(t)}" y="${Hh - 4}" text-anchor="${i === 0 && st.horas !== 168 ? "start" : i === marcas.length - 1 ? "end" : "middle"}">${fmt(t, i)}</text>`).join("")}
    </svg>
    <p class="mn-graf-rodape">Entre <b>${min}%</b> e <b>${max}%</b> ${st.horas === 24 ? "nas últimas 24 horas" : st.horas === 168 ? "nos últimos 7 dias" : "nos últimos 30 dias"}.</p>`;
  }

  async function carregarGrafico(r) {
    const chave = `${r.device_id}:${st.horas}`;
    const c0 = st.hist.get(chave);
    if (c0?.carregando) return;
    st.hist.set(chave, { carregando: true });
    let c;
    try {
      const resp = await fetch(`/admin/historico?device_ids=${encodeURIComponent(r.device_id)}&horas=${st.horas}`, { headers: authHeaders() });
      if (!resp.ok) throw new Error(String(resp.status));
      const j = await resp.json();
      // ⚠️ A resposta é { horas, bucket_sec, series: { <device>: [...] } }.
      c = { ts: Date.now(), pontos: (j.series?.[r.device_id] || []).map(p => ({ t: new Date(p.bucket).getTime(), v: p.nivel_pct_avg, b: p.bomba_ligada ?? null })).filter(p => p.v != null) };
    } catch (e) {
      c = { erro: true, ts: Date.now() };
    }
    st.hist.set(chave, c);
    if (ativa() && st.modo === "quadros") desenharQuadros();
  }
  async function carregarHistAlertas(r) {
    if (st.histAlertas.get(r.device_id)?.carregando) return;
    st.histAlertas.set(r.device_id, { carregando: true });
    let c;
    try {
      const resp = await fetch(`/alertas/${encodeURIComponent(r.device_id)}`, { headers: authHeaders() });
      if (!resp.ok) throw new Error(String(resp.status));
      c = { ts: Date.now(), itens: await resp.json() };
    } catch (e) { c = { erro: true, ts: Date.now(), itens: [] }; }
    st.histAlertas.set(r.device_id, c);
    if (ativa() && st.modo === "quadros") desenharQuadros();
  }
  // Cache de 60 s: o polling não refaz o fetch a cada 7 s.
  function expirarCaches() {
    const agora = Date.now();
    for (const [k, c] of st.hist) if (c.ts && agora - c.ts > 60000) st.hist.delete(k);
    for (const [k, c] of st.histAlertas) if (c.ts && agora - c.ts > 60000) st.histAlertas.delete(k);
  }

  // ===== TELA =====
  function render() {
    const root = document.getElementById("monRoot");
    if (!root) return;
    const btnNovo = document.getElementById("btnNovoReservatorio");
    const podeNovo = btnNovo && btnNovo.style.display !== "none";
    st.pintado.clear(); st.ordem = "";
    root.innerHTML = `
      <section class="mn-veredito">
        <div class="mn-v-txt" aria-live="polite"><h2 id="monTitulo"></h2><p id="monSub"></p></div>
        <div class="mn-v-ctl">
          <div class="mn-seg" role="group" aria-label="Mostrar" id="monFiltros"></div>
          <select class="mn-select" id="monCondo" aria-label="Condomínio"></select>
          <label class="mn-busca">${ico("search")}<input type="search" id="monBusca" placeholder="Prédio, reservatório ou aparelho" value="${esc(st.busca)}" aria-label="Buscar prédio, reservatório ou aparelho"></label>
          <div class="mn-seg" role="group" aria-label="Modo de ver">
            <button type="button" data-mn-modo="quadros" class="${st.modo === "quadros" ? "is-on" : ""}" aria-pressed="${st.modo === "quadros"}">${ico("layout-grid")}Quadros</button>
            <button type="button" data-mn-modo="mapa" class="${st.modo === "mapa" ? "is-on" : ""}" aria-pressed="${st.modo === "mapa"}">${ico("map")}Mapa</button>
          </div>
          ${podeNovo ? `<button type="button" class="mn-bt" data-mn-novo>${ico("plus")}Reservatório</button>` : ""}
        </div>
      </section>
      <div class="mn-quadros" id="monQuadros">${carregando() ? esqueleto() : ""}</div>`;
    icones(root);
    if (!carregando()) desenharTudo(true);
  }
  const carregando = () => typeof _statusData === "undefined" || !Array.isArray(_statusData) || !_statusData.length;
  const esqueleto = () => `<div class="mn-esq" aria-busy="true" aria-label="Carregando">${Array.from({ length: 3 }, () => `<div class="mn-esq-q"><i></i><i></i><i></i></div>`).join("")}</div>`;

  function desenharTudo(primeira) {
    desenharCabeca();
    if (st.modo === "mapa") desenharMapa(filtrados(predios()));
    else desenharQuadros(primeira);
  }

  function desenharCabeca() {
    const todos = predios();
    const base = todos.filter(p => !st.condo || String(p.id) === String(st.condo));
    const ruins = base.filter(problema);
    const t = document.getElementById("monTitulo"), s = document.getElementById("monSub");
    if (t && s) {
      if (!todos.length) { t.className = ""; t.textContent = "Nenhum reservatório monitorado ainda"; s.textContent = "Quando um aparelho for instalado e cadastrado, ele aparece aqui com o nível ao vivo."; }
      else if (!ruins.length) {
        const nRes = base.reduce((a, p) => a + p.res.length, 0);
        t.className = "is-ok";
        t.innerHTML = base.length === 1 ? `Tudo normal no prédio` : `Tudo normal nos <span class="mn-n0">${base.length}</span> prédios`;
        s.textContent = `${nRes} reservatório${nRes === 1 ? "" : "s"} com sinal e acima de ${FAIXA.baixo}%.`;
      } else {
        t.className = ruins.some(p => p.sit === "ri" || p.sit === "mudo") ? "is-ri" : "is-at";
        t.innerHTML = `<span class="mn-n0">${ruins.length}</span> ${ruins.length === 1 ? "prédio pede" : "prédios pedem"} atenção`;
        const semDono = ruins.filter(p => !temDono(p)).length;
        const ok = base.length - ruins.length;
        s.textContent = `${!semDono ? "Todos já têm alguém cuidando." : semDono === ruins.length ? "Ninguém assumiu ainda." : `${semDono} sem ninguém cuidando.`}${ok ? ` ${ok === 1 ? "O outro está normal." : `Os outros ${ok} estão normais.`}` : ""}`;
      }
    }
    const f = document.getElementById("monFiltros");
    if (f) {
      const n = { todos: base.length, atencao: ruins.length, mudo: base.filter(p => p.res.some(r => r.sit === "mudo")).length };
      const html = [["todos", "Todos"], ["atencao", "Pedem atenção"], ["mudo", "Sem sinal"]]
        .map(([k, nm]) => `<button type="button" data-mn-f="${k}" class="${st.filtro === k ? "is-on" : ""}" aria-pressed="${st.filtro === k}">${nm} <b>${n[k]}</b></button>`).join("");
      if (f.innerHTML !== html) f.innerHTML = html;
    }
    const sel = document.getElementById("monCondo");
    if (sel && document.activeElement !== sel) {
      const ops = `<option value="">Todos os condomínios</option>${[...todos].sort((a, b) => a.nome.localeCompare(b.nome)).map(p => `<option value="${p.id}" ${String(st.condo) === String(p.id) ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}`;
      if (sel.dataset.ops !== ops) { sel.innerHTML = ops; sel.dataset.ops = ops; }
    }
  }

  function desenharQuadros(primeira) {
    const alvo = document.getElementById("monQuadros");
    if (!alvo || st.modo !== "quadros") return;
    expirarCaches();
    const todos = predios();
    const lista = filtrados(todos);
    if (!lista.length) {
      const bom = todos.length && st.filtro !== "todos" && !st.busca && !st.condo;
      const html = !todos.length ? `<div class="mn-vazio">${ico("radio-tower")}<b>Nenhum reservatório monitorado ainda.</b><span>Quando um aparelho for instalado e cadastrado, ele aparece aqui com o nível ao vivo.</span></div>`
        : `<div class="mn-vazio">${ico(bom ? "circle-check" : "search")}<b>${bom ? (st.filtro === "mudo" ? "Todos os aparelhos estão mandando sinal." : "Nada pedindo atenção agora.") : "Nenhum prédio com esse filtro."}</b>
          <span>${bom ? `Todos os reservatórios com sinal e acima de ${FAIXA.baixo}%.` : "Mude o filtro ou a busca."}</span>${bom ? "" : `<button type="button" class="mn-bt" data-mn-limpar>Limpar filtros</button>`}</div>`;
      st.pintado.clear(); st.ordem = "";
      alvo.innerHTML = html; icones(alvo); return;
    }
    const abertosL = lista.filter(estaAberto), compactos = lista.filter(p => !estaAberto(p));
    const pecas = abertosL.map(p => [`q${p.id}`, aberto(p)]);
    if (compactos.length) {
      if (abertosL.length) pecas.push(["tit", `<h2 class="mn-grupo">${compactos.every(p => !problema(p)) ? "Normais" : "Os outros"} <b>${compactos.length}</b></h2>`]);
      pecas.push(...compactos.map(p => [`q${p.id}`, compacto(p)]));
    }
    const ordem = pecas.map(([k]) => k).join(",");
    if (ordem !== st.ordem) {
      // Mudou a composição (filtro, abriu/fechou, prédio mudou de grupo): pinta tudo.
      alvo.innerHTML = pecas.map(([k, h]) => `<div class="mn-slot" data-mn-slot="${k}">${h}</div>`).join("");
      st.pintado = new Map(pecas);
      st.ordem = ordem;
      icones(alvo);
    } else {
      for (const [k, h] of pecas) {
        if (st.pintado.get(k) === h) continue;
        const slot = alvo.querySelector(`[data-mn-slot="${k}"]`);
        if (!slot) continue;
        const foco = document.activeElement && slot.contains(document.activeElement) ? focoChave(document.activeElement) : null;
        slot.innerHTML = h;
        st.pintado.set(k, h);
        icones(slot);
        if (foco) slot.querySelector(foco)?.focus();
      }
    }
    const g = alvo.querySelector(".mn-graf");
    if (g) {
      const w = Math.round(g.clientWidth - 44);
      if (w > 0 && Math.abs(w - st.grafW) > 24) { st.grafW = w; desenharQuadros(primeira); return; }
    }
    // O único movimento autorado: a água sobe até o nível na primeira pintura.
    if (primeira && !st.encheu) {
      st.encheu = true;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const aguas = [...alvo.querySelectorAll(".mn-tq-agua")];
        const alvos = aguas.map(a => a.style.height);
        aguas.forEach(a => { a.style.transition = "none"; a.style.height = "0%"; });
        alvo.offsetHeight;
        requestAnimationFrame(() => aguas.forEach((a, i) => { a.style.transition = ""; a.style.height = alvos[i]; }));
      }
    }
  }
  // Para devolver o foco do teclado ao mesmo botão depois de repintar.
  function focoChave(el) {
    for (const at of ["data-mn-tq", "data-mn-horas", "data-mn-assumir", "data-mn-resolver", "data-mn-chamado", "data-mn-ver-ch", "data-mn-abrir", "data-mn-fechar", "data-mn-hist-completo"]) {
      if (el.hasAttribute?.(at)) return `[${at}="${CSS.escape(el.getAttribute(at))}"]`;
    }
    return null;
  }

  function desenharMapa(lista) {
    const alvo = document.getElementById("monQuadros");
    if (!alvo || typeof L === "undefined") return;
    if (!st.mapa || !document.getElementById("monMapa")) {
      st.pintado.clear(); st.ordem = "";
      alvo.innerHTML = `<div class="mn-mapa-wrap"><div id="monMapa" class="mn-mapa"></div><div class="mn-mapa-nota" id="monMapaNota" hidden></div>
        <div class="mn-legenda"><span><i class="mn-pt is-ok"></i>normal</span><span><i class="mn-pt is-at"></i>baixo</span><span><i class="mn-pt is-ri"></i>crítico</span><span><i class="mn-pt is-cz"></i>sem sinal</span><span><i class="mn-pt is-sem"></i>sem telemetria</span><span><i class="mn-pin-tec-leg">T</i>técnico</span></div></div>`;
      st.mapa = L.map("monMapa", { zoomControl: true }).setView([-23.55, -46.64], 11);
      const url = typeof TILE_URL !== "undefined" ? TILE_URL : "https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
      L.tileLayer(url, { maxZoom: 19, attribution: typeof TILE_ATTR !== "undefined" ? TILE_ATTR : "© Esri · © OpenStreetMap" }).addTo(st.mapa);
      st.camada = L.layerGroup().addTo(st.mapa);
      st.primeiroAjuste = true;
      setTimeout(() => st.mapa?.invalidateSize(), 60);
    }
    st.camada.clearLayers();
    const cor = { ok: "#1f9d57", at: "#d99411", ri: "#d23a2c", mudo: "#8a94ad" };
    const pontos = [];
    let semLocal = 0;
    for (const p of lista) {
      if (p.lat == null || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) { semLocal++; continue; }
      const ll = [Number(p.lat), Number(p.lng)];
      pontos.push(ll);
      const m = L.marker(ll, {
        icon: L.divIcon({ className: "", html: `<span class="mn-pino" style="background:${cor[p.sit]}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
        title: p.nome, keyboard: true,
      }).addTo(st.camada);
      m.bindTooltip(`<b>${esc(p.nome)}</b><br>${esc(p.pior.motivo)}${p.pior.nivel != null ? " · " + p.pior.nivel + "%" : ""}`, { direction: "top", offset: [0, -8] });
      m.on("click", () => escolher(p.pior.id));
    }
    // ⚠️ A carteira inteira, não só quem tem sensor. O mapa antigo mostrava
    // todos os condomínios; desenhando só os com telemetria, a produção ficou
    // com UM pino (03/12/2026). Sem sensor = pino branco pequeno, sem cor de
    // estado (não há nível para julgar); borda amarela se há chamado aberto.
    // Some nos filtros "Pedem atenção"/"Sem sinal", que são de telemetria.
    if (st.filtro === "todos") {
      const comSensor = new Set(predios().map(p => String(p.id)));
      const q = norm(st.busca.trim());
      for (const g of (typeof _statusData !== "undefined" && Array.isArray(_statusData) ? _statusData : [])) {
        const c = g.condominio || {};
        if (c.id == null || comSensor.has(String(c.id))) continue;
        if (st.condo && String(st.condo) !== String(c.id)) continue;
        const nome = c.nome_fantasia || c.nome || "Condomínio";
        if (q && !norm(`${nome} ${c.bairro || ""} ${c.cidade || ""}`).includes(q)) continue;
        const lat = Number(c.lat), lng = Number(c.lng);
        if (c.lat == null || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        pontos.push([lat, lng]);
        const ch = chamadoAberto(c.id);
        const m = L.marker([lat, lng], {
          icon: L.divIcon({ className: "", html: `<span class="mn-pino is-sem${ch ? " is-ch" : ""}"></span>`, iconSize: [12, 12], iconAnchor: [6, 6] }),
          title: nome, keyboard: true, zIndexOffset: -500,
        }).addTo(st.camada);
        m.bindTooltip(`<b>${esc(nome)}</b><br>Sem telemetria${ch ? ` · ${chNum(ch.id)} aberto` : ""}`, { direction: "top", offset: [0, -6] });
        if (typeof abrirFichaCondominio === "function") m.on("click", () => abrirFichaCondominio(Number(c.id)));
      }
    }
    for (const t of (typeof _tecLocs !== "undefined" && Array.isArray(_tecLocs) ? _tecLocs : [])) {
      const lat = Number(t.lat), lng = Number(t.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const ini = String(t.nome || "T").split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase();
      L.marker([lat, lng], { icon: L.divIcon({ className: "", html: `<span class="mn-pino-tec">${esc(ini)}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }) })
        .addTo(st.camada).bindTooltip(`${esc(t.nome || "Técnico")} · visto ${rel(t.capturada_em)}`, { direction: "top" });
    }
    const nota = document.getElementById("monMapaNota");
    if (nota) {
      nota.hidden = !semLocal;
      nota.textContent = `${semLocal} ${semLocal === 1 ? "prédio sem localização cadastrada não aparece" : "prédios sem localização cadastrada não aparecem"} no mapa.`;
    }
    // Muitos pinos: zoom fixo no centro mediano (um condomínio isolado não
    // afasta o mapa; ver _mcCentroMediano em admin.js). Poucos: enquadra.
    if (st.primeiroAjuste && pontos.length) {
      if (pontos.length > 3 && typeof _mcCentroMediano === "function") st.mapa.setView(_mcCentroMediano(pontos), 11);
      else st.mapa.fitBounds(pontos, { padding: [40, 40], maxZoom: 14 });
      st.primeiroAjuste = false;
    }
  }

  // Abre o quadro do prédio do reservatório, com ele no gráfico.
  function escolher(resId) {
    const p = predios().find(x => x.res.some(r => r.id === resId));
    if (!p) return;
    st.abertos.add(p.id); st.fechados.delete(p.id); st.foco[p.id] = resId;
    history.replaceState(null, "", `#/monitoramento/${resId}`);
    if (st.modo === "mapa") { st.modo = "quadros"; if (st.mapa) { st.mapa.remove(); st.mapa = null; } render(); }
    else desenharQuadros();
    requestAnimationFrame(() => document.querySelector(`[data-mn-slot="q${p.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  function ativa() { return document.querySelector('.section[data-section="monitoramento"]')?.classList.contains("is-active"); }

  async function chamar(url, el, txt) {
    el.disabled = true;
    const antes = el.innerHTML;
    el.textContent = txt;
    try {
      const r = await fetch(url, { method: "PATCH", headers: authHeaders() });
      if (!r.ok) throw new Error(await r.text());
      await carregarTelemetria();
      return true;
    } catch (err) {
      el.disabled = false; el.innerHTML = antes; icones(el);
      return false;
    }
  }

  // ===== EVENTOS =====
  document.addEventListener("click", async (e) => {
    const sec = e.target.closest('.section[data-section="monitoramento"]');
    if (!sec) return;
    const t = e.target;
    let el;
    if ((el = t.closest("[data-mn-modo]"))) {
      if (st.modo === el.dataset.mnModo) return;
      st.modo = el.dataset.mnModo;
      if (st.mapa) { st.mapa.remove(); st.mapa = null; }
      render();
      return;
    }
    if ((el = t.closest("[data-mn-f]"))) { st.filtro = el.dataset.mnF; desenharTudo(); return; }
    if (t.closest("[data-mn-limpar]")) { st.filtro = "todos"; st.busca = ""; st.condo = ""; render(); return; }
    if ((el = t.closest("[data-mn-abrir]"))) {
      const id = Number(el.dataset.mnAbrir);
      st.abertos.add(id); st.fechados.delete(id);
      desenharQuadros();
      document.querySelector(`[data-mn-slot="q${id}"] [data-mn-fechar]`)?.focus({ preventScroll: true });
      return;
    }
    if ((el = t.closest("[data-mn-fechar]"))) {
      const id = Number(el.dataset.mnFechar);
      st.abertos.delete(id); st.fechados.add(id);
      desenharQuadros();
      document.querySelector(`[data-mn-slot="q${id}"] [data-mn-abrir]`)?.focus({ preventScroll: true });
      return;
    }
    if ((el = t.closest("[data-mn-tq]"))) {
      const [c, r] = el.dataset.mnTq.split(":").map(Number);
      st.foco[c] = r;
      history.replaceState(null, "", `#/monitoramento/${r}`);
      desenharQuadros();
      return;
    }
    if ((el = t.closest("[data-mn-horas]"))) { st.horas = Number(el.dataset.mnHoras); desenharQuadros(); return; }
    if ((el = t.closest("[data-mn-graf-tentar]"))) { st.hist.delete(`${el.dataset.mnGrafTentar}:${st.horas}`); desenharQuadros(); return; }
    if ((el = t.closest("[data-mn-predio]"))) { abrirFichaCondominio(Number(el.dataset.mnPredio), "telemetria"); return; }
    if ((el = t.closest("[data-mn-hist-completo]"))) {
      const [c, r] = el.dataset.mnHistCompleto.split(":");
      if (typeof _telSelecionarNoHistorico === "function") _telSelecionarNoHistorico(c, r);
      return;
    }
    if ((el = t.closest("[data-mn-ver-ch]"))) { if (typeof _chAbrirPagina === "function") _chAbrirPagina(Number(el.dataset.mnVerCh)); return; }
    if ((el = t.closest("[data-mn-chamado]"))) {
      const btn = document.getElementById("btnNovoChamado");
      if (!btn) { showSection("chamados"); return; }
      btn.click();
      window.CondoPicker?.montar({ campo: "ncCondo", itens: (typeof _condominios !== "undefined" ? _condominios : []) })?.definir(Number(el.dataset.mnChamado));
      return;
    }
    if ((el = t.closest("[data-mn-assumir]"))) {
      const ids = el.dataset.mnAssumir.split(",").map(Number).filter(Boolean);
      el.disabled = true;
      el.textContent = "Assumindo…";
      try {
        for (const id of ids) {
          const r = await fetch(`/alertas/${id}/assumir`, { method: "PATCH", headers: authHeaders() });
          if (!r.ok) throw new Error(await r.text());
        }
        await carregarTelemetria();
      } catch (err) {
        el.disabled = false;
        el.innerHTML = `${ico("hand")}Assumir`; icones(el);
        alert("Não consegui assumir o alerta. Tente de novo.");
      }
      return;
    }
    if ((el = t.closest("[data-mn-resolver]"))) {
      const id = Number(el.dataset.mnResolver);
      if (!confirm("Marcar este alerta como resolvido?")) return;
      const a = (typeof _alertasAbertos !== "undefined" ? _alertasAbertos : []).find(x => x.id === id);
      if (a) st.histAlertas.delete(a.device_id);
      if (!(await chamar(`/alertas/${id}/fechar`, el, "Resolvendo…"))) alert("Não consegui resolver o alerta. Tente de novo.");
      return;
    }
    if ((el = t.closest("[data-mn-comentar]"))) {
      showSection("alertas");
      if (typeof _alSelecionadoKey !== "undefined") {
        _alSelecionadoKey = `al-${el.dataset.mnComentar}`;
        if (typeof renderAlertas === "function") renderAlertas();
      }
      return;
    }
    if (t.closest("[data-mn-novo]")) { document.getElementById("btnNovoReservatorio")?.click(); return; }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "monBusca") { st.busca = e.target.value; desenharTudo(); }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "monCondo") { st.condo = e.target.value; st.primeiroAjuste = true; desenharTudo(); }
  });

  // ===== GANCHOS =====
  (function () {
    const origShow = window.showSection;
    window.showSection = function (name, ...resto) {
      // Lido ANTES: o showSection reescreve o endereço para "#/monitoramento"
      // e o F5 em "#/monitoramento/5" perderia o reservatório.
      const partes = location.hash.replace(/^#\/?/, "").split("/");
      const id = partes[0] === "monitoramento" ? Number(partes[1]) : NaN;
      const r = origShow.call(this, name, ...resto);
      if (name === "monitoramento") {
        render();
        if (Number.isInteger(id) && id > 0) escolher(id);
      } else if (st.mapa) {
        st.mapa.remove(); st.mapa = null;
      }
      return r;
    };
    // carregarTudo é a carga do boot (e do botão Atualizar); carregarTelemetria
    // é o polling. Os dois trazem o _statusData e os alertas.
    for (const nome of ["carregarTudo", "carregarTelemetria"]) {
      const orig = window[nome];
      if (typeof orig !== "function") continue;
      window[nome] = function (...a) {
        const p = orig.apply(this, a);
        Promise.resolve(p).then(() => {
          if (!ativa()) return;
          if (!document.getElementById("monFiltros") || document.querySelector("#monQuadros .mn-esq")) { render(); return; }
          desenharTudo();
        });
        return p;
      };
    }
  })();

  let tResize = 0;
  window.addEventListener("resize", () => {
    if (st.mapa) st.mapa.invalidateSize();
    clearTimeout(tResize);
    tResize = setTimeout(() => { if (ativa() && st.modo === "quadros") desenharQuadros(); }, 150);
  });

  window.gbMonEscolher = (id) => { showSection("monitoramento"); escolher(Number(id)); };
})();
