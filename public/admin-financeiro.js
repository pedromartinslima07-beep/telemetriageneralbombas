// ============================================================
// FINANCEIRO — pelo caminho do dinheiro (30/11/2026)
// ============================================================
//
// Maquete aprovada pelo Pedro em 30/11/2026 (/dev/_financeiro-preview.html),
// depois de ele não achar como emitir as notas dos contratos: a entrada era o
// número "77 de 83 · ver" da faixa, e o lote abria numa janela. A tela tinha
// crescido uma aba por módulo (Notas · Em atraso · Avisos · Guias); agora
// segue o caminho do dinheiro, como os sistemas de gestão:
//
//   Visão geral  quatro valores em R$ (faturado, a receber em 30 dias,
//                vencido, a pagar) + a fila "Para fazer", um botão por linha
//   Faturar      o lote dos contratos do mês, virado página
//                (admin-faturamento-lote.js) + os orçamentos aprovados sem nota
//   Notas        TODAS as notas do mês: de contrato (cópia do Omie) e de
//                orçamento. Antes só as de orçamento apareciam
//   A receber    os títulos vencidos e a vencer (admin-cobranca.js) e os
//                avisos de cobrança (admin-cobranca-avisos.js)
//   A pagar      as guias de tributos (admin-guias.js)
//
// O mês (‹ Novembro de 2026 ›) vale para Visão geral, Faturar e Notas. A
// receber e A pagar mostram o que está em aberto hoje, então não têm mês.
//
// Endereços: #/financeiro/<aba>[/<sub>]. Os antigos continuam levando ao
// lugar certo: notas → Notas, atraso → A receber, avisos → A receber/avisos,
// guias → A pagar, contratos → tela Contratos.
//
// A tela antiga de Notas (#/notas, renderNotas em admin-carteira.js) continua
// existindo por endereço, com o conteúdo dela; o Financeiro não a hospeda mais.
//
// Só o admin vê o que é do Omie (faturamento, cobrança, guias); o gerente vê
// as notas e os orçamentos aprovados. O operador não vê a tela.
//
// ⚠️ NADA DE CRASE DENTRO DOS TEMPLATES (ver CLAUDE.md).

(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icones = raiz => window.lucide?.createIcons?.({ root: raiz });
  const moeda = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const dataBr = s => {
    if (!s) return "";
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : new Date(s).toLocaleDateString("pt-BR");
  };
  const ymd = s => (s ? String(s).slice(0, 10) : "");
  const compAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const compTxt = c => { const [a, m] = c.split("-").map(Number); return `${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} de ${a}`; };
  const mesNome = c => MESES[Number(c.split("-")[1]) - 1];
  const somaMes = (c, n) => { const [a, m] = c.split("-").map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

  // Nome do Omie em CAIXA ALTA ("AMARAL FURLAN") vira "Amaral Furlan" na tela
  // (30/11/2026). Só quando o nome inteiro está em maiúsculas; sigla curta fica.
  const MINUSC = new Set(["de", "da", "do", "das", "dos", "e"]);
  const nomeBonito = t => {
    const s = String(t || "");
    if (s.length < 4 || s !== s.toUpperCase() || !/[A-ZÀ-Ú]/.test(s)) return s;
    return s.toLowerCase().split(/(\s+|-)/).map((w, i) => {
      if (!w.trim() || w === "-") return w;
      if (i > 0 && MINUSC.has(w)) return w;
      if (/^(ltda|me|epp|s\/a|sa)$/.test(w)) return w.toUpperCase();
      return w[0].toUpperCase() + w.slice(1);
    }).join("");
  };

  const ABAS = [
    ["geral", "layout-dashboard", "Visão geral"],
    ["faturar", "receipt", "Faturar"],
    ["notas", "file-text", "Notas"],
    ["receber", "arrow-down-left", "A receber", true],
    ["pagar", "arrow-up-right", "A pagar", true],
  ];
  const ANTIGOS = { atraso: ["receber", "titulos"], avisos: ["receber", "avisos"], guias: ["pagar", null] };

  const st = {
    aba: "geral",
    sub: { faturar: "contratos", receber: "titulos" },
    comp: compAtual(),
    // por mês: { resumo, retrato, erro }
    mes: {},
    buscando: {},
  };
  const ehAdmin = () => typeof _myRole !== "undefined" && _myRole === "admin";
  const abasVisiveis = () => ABAS.filter(a => ehAdmin() || !a[3]);

  // ===== dados =====
  const contratos = () => (typeof _ctrsLista !== "undefined" && Array.isArray(_ctrsLista) ? _ctrsLista : []);
  const orcs = () => (typeof _avData !== "undefined" && Array.isArray(_avData) ? _avData : []);
  const doMes = () => st.mes[st.comp] || {};
  const nomeOrc = o => (typeof _icNomeCondo === "function" ? _icNomeCondo(o.condominio_id, o.condominio_nome || o.cliente_nome) : (o.condominio_nome || o.cliente_nome)) || "—";
  // O cobrado pelo Omie fora do sistema não entra (migration 117, _orcFaltaNota no admin.js).
  const aprovadosSemNota = () => orcs().filter(o => (typeof _orcFaltaNota === "function" ? _orcFaltaNota(o) : o.status === "aprovado" && !o.nota_status));
  // As notas fiscais têm tabela própria (migration 120): _nfData (admin.js),
  // com orçamento ou sem. id = o da NOTA; orcamento_numero = o OR-… dela.
  const notasTodas = () => (typeof _nfData !== "undefined" && Array.isArray(_nfData) ? _nfData : []);
  const notasOrc = () => notasTodas().filter(n => n.nota_status);
  // Nota sem orçamento salva e ainda não emitida (02/12/2026): rascunho. Mora
  // aqui, em Notas → Rascunhos; não é "aprovado sem nota" (_orcFaltaNota).
  const rascunhos = () => notasTodas().filter(n => !n.orcamento_id && !n.nota_status);
  const refNota = n => n.orcamento_numero || n.numero || "";

  async function carregarMes(comp, { forcar = false } = {}) {
    if (!ehAdmin()) return;
    if (st.buscando[comp]) return st.buscando[comp];
    const m = st.mes[comp];
    if (m && !forcar && Date.now() - m.em < 60000) return;
    st.buscando[comp] = (async () => {
      const novo = { ...(st.mes[comp] || {}), em: Date.now(), erro: null };
      try {
        // O lote só do mês corrente: é ele que separa quem está pronto de quem
        // pede conferência, para a linha "Faturar os contratos" (30/11/2026).
        const [r1, r2, r3] = await Promise.all([
          fetch(`/admin/financeiro/resumo?competencia=${comp}`, { headers: authHeaders() }),
          fetch(`/agenda/faturamento?competencia=${comp}`, { headers: authHeaders() }),
          comp === compAtual() ? fetch(`/agenda/faturamento/lote?competencia=${comp}`, { headers: authHeaders() }).catch(() => null) : null,
        ]);
        const [j1, j2, j3] = await Promise.all([r1.json().catch(() => ({})), r2.json().catch(() => ({})), r3 && r3.ok ? r3.json().catch(() => null) : null]);
        if (!r1.ok) throw new Error(j1.error || "Não consegui ler o resumo do mês.");
        novo.resumo = j1;
        novo.retrato = r2.ok ? j2 : null;
        novo.lote = j3 && Array.isArray(j3.itens) ? j3 : null;
      } catch (e) {
        novo.erro = e.message;
      }
      st.mes[comp] = novo;
      st.buscando[comp] = null;
      if (ativa()) atualizarVisivel();
    })();
    return st.buscando[comp];
  }

  async function garantirDados() {
    const tarefas = [];
    // Contratos assinados (vencidos/vencendo no "Para fazer") e o total do Omie.
    if (typeof _ctrsBindEventos === "function") _ctrsBindEventos();
    if (typeof _ctrsCarregar === "function") tarefas.push(Promise.resolve(_ctrsCarregar()).catch(() => {}));
    // Orçamentos (as notas de orçamento moram neles): a mesma carga do Hoje.
    if (typeof _icGarantirDados === "function") tarefas.push(Promise.resolve(_icGarantirDados()).catch(() => {}));
    if (ehAdmin()) {
      tarefas.push(carregarMes(st.comp));
      if (window.GBCobranca) tarefas.push(Promise.resolve(window.GBCobranca.carregar()).catch(() => {}));
      if (window.GBGuias) tarefas.push(Promise.resolve(window.GBGuias.carregar()).catch(() => {}));
      if (window.GBAvisos) tarefas.push(Promise.resolve(window.GBAvisos.carregar()).catch(() => {}));
    }
    await Promise.all(tarefas);
    if (ativa()) atualizarVisivel();
  }

  // ===== números =====
  function numeros() {
    const comp = st.comp;
    const m = doMes();
    const ret = m.retrato;
    const notasDoMes = notasOrc().filter(o => o.nota_status === "emitida" && ymd(o.nota_emitida_em || o.nota_solicitada_em).slice(0, 7) === comp);
    const avulsoFat = notasDoMes.reduce((s, o) => s + (Number(o.nota_valor || o.valor_total) || 0), 0);
    const semNota = aprovadosSemNota();
    const semNotaValor = semNota.reduce((s, o) => s + (Number(o.valor_total) || 0), 0);
    const contrFat = ret ? Number(ret.valor_faturado || 0) : 0;
    const contrEsp = ret ? Number(ret.valor_esperado || 0) : 0;
    const faturado = contrFat + avulsoFat;
    const previsto = contrEsp + avulsoFat + (comp === compAtual() ? semNotaValor : 0);
    const pendentes = ret ? (ret.pendentes || []).filter(c => !c.vigencia_vencida) : [];
    return {
      faturado, previsto, contrFat, contrEsp, avulsoFat,
      nContrFat: ret ? ret.faturados : null, nContrEsp: ret ? ret.esperados : null,
      pendentes, pendentesValor: pendentes.reduce((s, c) => s + (Number(c.valor_mensal) || 0), 0),
      diaFat: ret ? ret.dia_faturamento : null,
      semNota, semNotaValor,
      comErro: notasOrc().filter(o => o.nota_status === "erro"),
      receber: m.resumo ? m.resumo.receber : null,
    };
  }

  // ===== cabeçalho =====
  function contadorAba(id) {
    if (id === "faturar") {
      const n = numeros();
      const lote = window.GBLote?.resumo?.();
      const lm = doMes().lote;
      const nContr = lote && lote.comp === st.comp ? lote.n
        : lm ? lm.itens.filter(i => i.estado === "entra" || i.estado === "erro").length : n.pendentes.length;
      const t = (ehAdmin() && st.comp === compAtual() ? nContr : 0) + n.semNota.length;
      return t ? `<span class="fi-cont is-alerta">${t}</span>` : "";
    }
    if (id === "notas") {
      const e = notasOrc().filter(o => o.nota_status === "erro").length;
      return e ? `<span class="fi-cont is-alerta">${e}</span>` : "";
    }
    if (id === "receber") {
      const r = window.GBCobranca?.resumo?.();
      return r && r.n ? `<span class="fi-cont is-alerta">${r.n}</span>` : "";
    }
    if (id === "pagar") {
      const g = window.GBGuias?.resumo?.();
      return g && g.n ? `<span class="fi-cont${g.urgentes ? " is-alerta" : ""}">${g.n}</span>` : "";
    }
    return "";
  }
  function abasHtml() {
    return abasVisiveis().map(([id, ic, nome]) =>
      `<button type="button" role="tab" data-fi-aba="${id}" class="${st.aba === id ? "is-on" : ""}" aria-selected="${st.aba === id}">${ico(ic)}${nome}${contadorAba(id)}</button>`).join("");
  }
  function cabHtml() {
    const comMes = ["geral", "faturar", "notas"].includes(st.aba);
    const futuro = st.comp >= compAtual();
    return `
      <div class="fi-cab">
        ${comMes ? `<div class="fi-mes" role="group" aria-label="Mês">
          <button type="button" data-fi-mes="-1" aria-label="Mês anterior">${ico("chevron-left")}</button>
          <span>${compTxt(st.comp)}</span>
          <button type="button" data-fi-mes="1" aria-label="Próximo mês" ${futuro ? `disabled title="Este é o mês atual: não há o que ver de um mês que ainda não começou."` : ""}>${ico("chevron-right")}</button>
        </div>` : `<div class="fi-mes is-hoje"><span>Em aberto hoje</span></div>`}
        <nav class="fi-abas" role="tablist" aria-label="Financeiro" data-fi-abas>${abasHtml()}</nav>
      </div>`;
  }

  // ===== VISÃO GERAL =====
  function geralHtml() {
    const n = numeros();
    const adm = ehAdmin();
    const m = doMes();
    const carregando = adm && !m.resumo && !m.erro;
    const esq = `<i class="fi-esq"></i>`;
    const mes = mesNome(st.comp);
    const atual = st.comp === compAtual();
    const pct = n.previsto ? Math.min(100, Math.round(100 * n.faturado / n.previsto)) : 0;
    const guiasMes = window.GBGuias?.doMes?.(st.comp);
    const cob = window.GBCobranca?.resumo?.();
    const rec = n.receber;

    const kpis = `
      <div class="fi-kpis${adm ? "" : " is-1"}">
        <button type="button" class="fi-kpi" data-fi-ir="notas">
          <span>Faturado em ${mes}</span>
          <b>${adm && !m.retrato && !m.erro ? esq : moeda(n.faturado)}</b>
          ${adm ? `<div class="fi-barra" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ""}
          <small>${adm
            ? `de ${moeda(n.previsto)} previstos${n.nContrEsp != null ? ` · ${n.nContrFat} de ${n.nContrEsp} contratos com nota` : ""}`
            : `${pl(notasOrc().filter(o => o.nota_status === "emitida" && ymd(o.nota_emitida_em || o.nota_solicitada_em).slice(0, 7) === st.comp).length, "nota de orçamento", "notas de orçamento")}`}</small>
        </button>
        ${adm ? `
        <button type="button" class="fi-kpi" data-fi-ir="receber" data-fi-sub="titulos" data-fi-visao="avencer" title="Conta só os títulos das notas que o sistema emitiu (orçamentos e o lote dos contratos). Nota feita direto na tela do Omie não entra: o recebimento dela fica no Omie.">
          <span>A receber em 30 dias</span>
          <b>${carregando ? esq : rec ? moeda(rec.avencer_30.valor) : "—"}</b>
          <small>${rec ? `${pl(rec.avencer_30.n, "título", "títulos")} · só notas emitidas pelo sistema` : m.erro ? "não consegui ler" : "carregando…"}</small>
        </button>
        <button type="button" class="fi-kpi${rec && rec.vencido.n ? " is-risco" : ""}" data-fi-ir="receber" data-fi-sub="titulos" data-fi-visao="cobrar" title="Conta só os títulos das notas que o sistema emitiu (orçamentos e o lote dos contratos). Nota feita direto na tela do Omie não entra: o recebimento dela fica no Omie.">
          <span>${rec && rec.vencido.n ? ico("alarm-clock") : ""}Vencido</span>
          <b>${carregando ? esq : rec ? moeda(rec.vencido.valor) : "—"}</b>
          <small>${rec ? (rec.vencido.n ? `${pl(rec.vencido.n, "título", "títulos")} · o mais antigo há ${pl(rec.vencido.dias_max, "dia", "dias")} · só notas emitidas pelo sistema` : "nada vencido nas notas emitidas pelo sistema") : m.erro ? "não consegui ler" : "carregando…"}</small>
        </button>
        <button type="button" class="fi-kpi" data-fi-ir="pagar">
          <span>A pagar em ${mes}</span>
          <b>${guiasMes ? moeda(guiasMes.valor) : window.GBGuias ? esq : "—"}</b>
          <small>${guiasMes ? (guiasMes.n ? `${pl(guiasMes.n, "guia", "guias")}${guiasMes.proxima ? ` · a próxima vence ${dataBr(guiasMes.proxima.vencimento).slice(0, 5)}` : ""}` : "nenhuma guia que vence no mês") : "carregando…"}</small>
        </button>` : ""}
      </div>`;

    // A fila "Para fazer": o que era o "Pede ação", uma linha por pendência.
    const fila = [];
    const linha = ({ ic, tom, tit, tag, sub, bt, pri, ir, visao, sub2, acao }) => fila.push(`
      <li class="${tom ? "is-" + tom : ""}">
        <span class="fi-fila-ico">${ico(ic)}</span>
        <div class="fi-fila-txt"><b>${tit}${tag || ""}</b><small>${sub}</small></div>
        <button type="button" class="ls-bt${pri ? " is-pri" : ""}" ${ir ? `data-fi-ir="${ir}"` : ""} ${visao ? `data-fi-visao="${visao}"` : ""} ${sub2 ? `data-fi-sub="${sub2}"` : ""} ${acao ? `data-fi-acao="${acao}"` : ""}>${bt}${pri ? ico("arrow-right") : ""}</button>
      </li>`);

    // Só os PRONTOS chamam para faturar (30/11/2026): contrato com aviso (nota
    // em dobro, primeira cobrança, sem preventiva) não deve ser empurrado —
    // ele vira uma linha de conferir, separada.
    const loteM = m.lote;
    const doLote = loteM ? loteM.itens.filter(i => i.estado === "entra" || i.estado === "erro") : null;
    const prontos = doLote ? doLote.filter(i => !(i.avisos || []).length) : null;
    const conferir = doLote ? doLote.filter(i => (i.avisos || []).length) : null;
    const nomeLote = i => i.condominio_nome || i.cliente || i.numero;
    if (adm && atual && (prontos ? prontos.length : n.pendentes.length)) {
      const hoje = new Date().getDate();
      const tag = n.diaFat && hoje === n.diaFat ? `<span class="fi-tag is-hoje">HOJE</span>`
        : n.diaFat && hoje > n.diaFat ? `<span class="fi-tag is-at">desde o dia ${n.diaFat}</span>` : "";
      const qtd = prontos ? prontos.length : n.pendentes.length;
      const valor = prontos ? prontos.reduce((s, i) => s + (Number(i.valor) || 0), 0) : n.pendentesValor;
      linha({ ic: "receipt", tom: tag ? "hoje" : "", tit: `Faturar os contratos de ${mes}`, tag,
        sub: `${pl(qtd, "contrato pronto", "contratos prontos")} · ${moeda(valor)}`,
        bt: "Conferir e faturar", pri: true, ir: "faturar", sub2: "contratos" });
    }
    if (adm && atual && conferir && conferir.length) {
      linha({ ic: "triangle-alert", tom: "at", tit: `${pl(conferir.length, "contrato de " + mes + " pede", "contratos de " + mes + " pedem")} conferência`,
        sub: esc(conferir.slice(0, 3).map(nomeLote).join(", ") + (conferir.length > 3 ? ` e mais ${conferir.length - 3}` : "")) + " · leia o aviso antes de faturar",
        bt: "Conferir", ir: "faturar", sub2: "contratos" });
    }
    if (n.semNota.length) {
      const antigo = n.semNota.map(o => ymd(o.respondido_em || o.aprovado_em || o.criado_em)).filter(Boolean).sort()[0];
      linha({ ic: "file-check-2", tit: `${pl(n.semNota.length, "orçamento aprovado sem nota", "orçamentos aprovados sem nota")}`,
        sub: `${moeda(n.semNotaValor)}${antigo ? ` · o mais antigo é de ${dataBr(antigo).slice(0, 5)}` : ""}`,
        bt: "Emitir notas", ir: "faturar", sub2: "orcamentos" });
    }
    if (n.comErro.length) {
      const e = n.comErro[0];
      linha({ ic: "file-x-2", tom: "risco", tit: `${pl(n.comErro.length, "nota com erro na emissão", "notas com erro na emissão")}`,
        sub: esc(`${nomeOrc(e)} · ${refNota(e)}${e.nota_erro ? " · " + e.nota_erro : ""}`).slice(0, 160),
        bt: "Ver o erro", ir: "notas", visao: "erro" });
    }
    if (adm && cob && cob.n) {
      const av = window.GBAvisos?.resumo?.();
      linha({ ic: "alarm-clock", tom: "risco", tit: `${pl(cob.n, "título em atraso", "títulos em atraso")}`, tag: `<span class="fi-tag is-risco">${moeda(cob.valor)}</span>`,
        sub: av && av.n ? `${pl(av.n, "aviso de cobrança", "avisos de cobrança")} na fila para enviar` : "Títulos das notas que o sistema emitiu",
        bt: "Cobrar", ir: "receber", sub2: "titulos", visao: "cobrar" });
    }
    const av = adm ? window.GBAvisos?.resumo?.() : null;
    if (av && av.n && !(cob && cob.n)) {
      linha({ ic: "mail", tit: `${pl(av.n, "aviso de cobrança", "avisos de cobrança")} para enviar`, sub: "Lembretes antes do vencimento e do dia",
        bt: "Revisar e enviar", ir: "receber", sub2: "avisos" });
    }
    const gu = adm ? window.GBGuias?.resumo?.() : null;
    if (gu && gu.n) {
      linha({ ic: "landmark", tom: gu.urgentes ? "at" : "", tit: `${pl(gu.n, "guia para lançar no Omie", "guias para lançar no Omie")}`,
        sub: `${moeda(gu.valor)}${gu.urgentes ? ` · ${pl(gu.urgentes, "vence", "vencem")} em até 5 dias` : ""}`, bt: "Lançar", ir: "pagar" });
    }
    const chave = typeof _ctrsGetStatusKey === "function" ? _ctrsGetStatusKey : () => "ativo";
    const venc = contratos().filter(c => chave(c) === "vencido").length;
    const vencendo = contratos().filter(c => chave(c) === "vencendo").length;
    if (venc || vencendo) {
      linha({ ic: "file-signature", tom: venc ? "at" : "", tit: [venc ? pl(venc, "contrato assinado vencido", "contratos assinados vencidos") : "", vencendo ? pl(vencendo, "vencendo em 30 dias", "vencendo em 30 dias") : ""].filter(Boolean).join(" · "),
        sub: "Contratos assinados no sistema", bt: "Ver contratos", acao: venc ? "contratos:vencido" : "contratos:vencendo" });
    }

    const filaHtml = `
      <section class="fi-bloco">
        <div class="fi-bloco-cab"><h2>Para fazer</h2><span class="ls-esp"></span><p>${fila.length ? pl(fila.length, "item", "itens") : ""}</p></div>
        ${fila.length ? `<ul class="fi-fila">${fila.join("")}</ul>` : `<div class="fi-tudo-ok">${ico("circle-check")}<b>Tudo em dia.</b><span>Nada para faturar, cobrar ou lançar agora.</span></div>`}
      </section>`;

    // Lateral: o que vai entrar e o total dos contratos.
    const prox = rec ? rec.proximos : [];
    const ladoProx = adm ? `
      <section class="fi-bloco">
        <div class="fi-bloco-cab"><h2>Entra nos próximos dias</h2></div>
        ${carregando ? `<div class="fi-mini-esq">${esq}${esq}${esq}</div>` : prox.length ? `<ul class="fi-mini">${prox.map(t => {
          const d = ymd(t.vencimento);
          return `<li><span class="fi-dia"><b>${d.slice(8, 10)}</b><small>${MES_CURTO[Number(d.slice(5, 7)) - 1]}</small></span>
            <span class="fi-quem"><b>${esc(t.nome || "Cliente do Omie")}</b><small>${t.numero_nf ? "nota " + esc(t.numero_nf) : ""}${t.dias === 0 ? " · vence hoje" : ""}</small></span>
            <span class="fi-val">${moeda(t.valor)}</span></li>`;
        }).join("")}</ul>` : `<p class="fi-vazio">Nenhum título do sistema a vencer.</p>`}
        <div class="fi-bloco-pe"><button type="button" class="ls-bt is-p is-ghost" data-fi-ir="receber" data-fi-sub="titulos" data-fi-visao="avencer">Ver tudo o que vai entrar ${ico("arrow-right")}</button></div>
      </section>` : "";

    const ativos = contratos().filter(c => c.ativo);
    let receita = ativos.reduce((s, c) => s + (Number(c.valor_mensal) || 0), 0), nAtivos = ativos.length, fonte = "no sistema";
    if (window.GBOmie?.carregado?.()) { const r = window.GBOmie.resumo(); if (r.ativos) { receita = r.valor; nAtivos = r.ativos; fonte = "no Omie"; } }
    const ladoContr = `
      <section class="fi-bloco">
        <div class="fi-bloco-cab"><h2>Contratos por mês</h2></div>
        <div class="fi-contr"><b>${moeda(receita)}</b><small>${pl(nAtivos, "contrato ativo", "contratos ativos")} ${fonte}</small></div>
        <div class="fi-bloco-pe"><button type="button" class="ls-bt is-p is-ghost" data-fi-acao="contratos:${fonte === "no Omie" ? "omie" : "sistema"}">Ver contratos ${ico("arrow-right")}</button></div>
      </section>`;

    const erro = m.erro ? `<div class="fi-aviso" role="alert">${ico("cloud-off")}<span>${esc(m.erro)}</span><button type="button" class="ls-bt is-p" data-fi-acao="recarregar">Tentar de novo</button></div>` : "";

    return `${erro}${kpis}<div class="fi-duas">${filaHtml}<div class="fi-lado">${ladoProx}${ladoContr}</div></div>`;
  }

  // ===== FATURAR =====
  function faturarHtml() {
    const adm = ehAdmin();
    const sub = adm ? st.sub.faturar : "orcamentos";
    const n = numeros();
    const lote = window.GBLote?.resumo?.();
    const nContr = lote && lote.comp === st.comp ? lote.n : n.pendentes.length;
    const chips = `<div class="fi-sub" role="group" aria-label="O que faturar">
        ${adm ? `<button type="button" data-fi-sub="contratos" class="${sub === "contratos" ? "is-on" : ""}" aria-pressed="${sub === "contratos"}">${ico("file-signature")}Contratos do mês <span class="fi-n">${nContr}</span></button>` : ""}
        <button type="button" data-fi-sub="orcamentos" class="${sub === "orcamentos" ? "is-on" : ""}" aria-pressed="${sub === "orcamentos"}">${ico("file-check-2")}Orçamentos aprovados sem nota <span class="fi-n">${n.semNota.length}</span></button>
      </div>`;
    return chips + (sub === "contratos" ? `<div id="flRoot" class="fl-pag"></div>` : `<div id="fiOrcRoot" class="ls fi-ls"></div>`);
  }

  // ===== NOTAS (todas: contrato e orçamento) =====
  function linhasNotas() {
    const comp = st.comp;
    const SIT = { emitida: ["Emitida", "ok"], processando: ["Processando", "at"], erro: ["Erro na emissão", "ri"], cancelada: ["Cancelada", "info"] };
    const orc = notasOrc()
      .filter(o => ["erro", "processando"].includes(o.nota_status) || ymd(o.nota_emitida_em || o.nota_solicitada_em).slice(0, 7) === comp)
      .map(o => ({
        k: "n" + o.id, tipo: "orcamento", id: o.id, orcamento_id: o.orcamento_id || null, direta: !o.orcamento_id,
        numero: o.nota_numero || "", doc: o.nota_tipo === "nfe" ? "DANFE" : "NFS-e",
        predio: nomeOrc(o), condominio_id: o.condominio_id, ref: refNota(o),
        data: ymd(o.nota_emitida_em || o.nota_solicitada_em), valor: Number(o.nota_valor || o.valor_total) || 0,
        sit: o.nota_status, sitTxt: (SIT[o.nota_status] || [o.nota_status])[0], tom: (SIT[o.nota_status] || [, "info"])[1],
        erro: o.nota_status === "erro" ? o.nota_erro : "",
        url: o.nota_url || null,
      }));
    const ctr = ((doMes().resumo || {}).notas_contrato || []).map(x => ({
      k: "c" + x.omie_nfse, tipo: "contrato", omie_contrato: x.omie_contrato,
      numero: x.numero || "", doc: "NFS-e",
      predio: nomeBonito(x.condominio_nome || x.cliente_nome || `Contrato ${x.contrato_numero || ""}`), condominio_id: x.condominio_id,
      ref: x.contrato_numero || "", data: ymd(x.emitida_em), valor: x.valor,
      sit: x.cancelada ? "cancelada" : "emitida", sitTxt: x.cancelada ? "Cancelada" : "Emitida", tom: x.cancelada ? "info" : "ok",
      competencia: comp,
      pelo: x.pelo_sistema ? "pelo sistema" : "pela tela do Omie",
      omie_nfse: x.omie_nfse, tem_link: x.tem_link, titulo: x.titulo,
    }));
    const rasc = rascunhos().map(o => ({
      k: "n" + o.id, tipo: "orcamento", id: o.id, orcamento_id: null, direta: true,
      numero: "", doc: "rascunho", predio: nomeOrc(o), condominio_id: o.condominio_id, ref: refNota(o),
      data: ymd(o.criado_em), valor: Number(o.valor_total) || 0,
      sit: "rascunho", sitTxt: "Rascunho", tom: "cz", erro: "", url: null, criado_em: o.criado_em,
    }));
    return [...orc, ...ctr, ...rasc];
  }

  // Recebimento da nota (30/11/2026): o título em aberto que a cobrança
  // conhece (só nota emitida pelo sistema). Sem título em aberto e emitida
  // pelo sistema = baixado no Omie (recebido) ou sem título; feita pela tela
  // do Omie = o recebimento mora lá.
  function recebimentoDe(x) {
    if (x.sit !== "emitida") return null;
    if (x.tipo === "contrato" && x.pelo !== "pelo sistema") return { txt: "no Omie", tom: "cz", ord: 5 };
    const cob = window.GBCobranca;
    if (!cob?.carregado?.()) return null;
    const ts = x.tipo === "orcamento" ? cob.titulosDe({ nota_id: x.id }) : cob.titulosDe({ omie_contrato: x.omie_contrato, competencia: x.competencia });
    const abertos = ts.filter(t => !t.pago);
    if (abertos.some(t => t.situacao !== "avencer")) {
      const d = Math.max(...abertos.filter(t => t.situacao !== "avencer").map(t => t.dias || 0));
      return { txt: `vencido há ${pl(d, "dia", "dias")}`, tom: "ri", ord: 0 };
    }
    if (abertos.length) {
      const v = abertos.map(t => ymd(t.vencimento)).sort()[0];
      return { txt: `a vencer em ${dataBr(v).slice(0, 5)}`, tom: "info", ord: 1 };
    }
    if (ts.some(t => t.pago)) return { txt: "pago (marcado aqui)", tom: "ok", ord: 3 };
    if (x.tipo === "contrato" && x.titulo && /RECEB|LIQUID/i.test(x.titulo.status || "")) return { txt: "recebido", tom: "ok", ord: 3 };
    return { txt: "sem título em aberto", tom: "ok", ord: 2 };
  }

  let listaNotas = null, listaOrc = null;
  function criarListas() {
    if (!window.GBLista || listaNotas) return;
    listaNotas = window.GBLista.criar({
      id: "fin-notas",
      raiz: "fiNotasRoot",
      titulo: "Notas",
      nomePlural: "as notas",
      buscaDica: "Número, prédio, contrato ou orçamento",
      dados: linhasNotas,
      chave: x => x.k,
      texto: x => `${x.numero} ${x.predio} ${x.ref} ${x.doc} ${x.sitTxt} ${x.tipo === "contrato" ? "contrato" : "orçamento"}`,
      estado: () => (ehAdmin() && !doMes().resumo ? (doMes().erro ? "erro" : "carregando") : "pronto"),
      recarregar: () => carregarMes(st.comp, { forcar: true }),
      filtros: [
        { id: "predio", rot: "Prédio", tipo: "lista", busca: true, valor: x => x.predio },
        { id: "origem", rot: "Origem", tipo: "lista", valor: x => (x.tipo === "contrato" ? "Contrato" : "Orçamento") },
        { id: "data", rot: "Emitida", tipo: "periodo", valor: x => x.data },
        { id: "valor", rot: "Valor", tipo: "faixa", moeda: true, valor: x => x.valor },
      ],
      visoes: [
        ["todas", "Todas", x => x.sit !== "cancelada" && x.sit !== "rascunho"],
        ["contrato", "De contrato", x => x.tipo === "contrato" && x.sit !== "cancelada", "", d => d.some(x => x.tipo === "contrato")],
        ["orcamento", "De orçamento", x => x.tipo === "orcamento" && x.sit !== "cancelada" && x.sit !== "rascunho"],
        ["rascunhos", "Rascunhos", x => x.sit === "rascunho", "", d => d.some(x => x.sit === "rascunho")],
        ["processando", "Processando", x => x.sit === "processando", "at", d => d.some(x => x.sit === "processando")],
        ["erro", "Com erro", x => x.sit === "erro", "ri", d => d.some(x => x.sit === "erro")],
        ["canceladas", "Canceladas", x => x.sit === "cancelada", "", d => d.some(x => x.sit === "cancelada")],
      ],
      vazios: {
        todas: "Nenhuma nota neste mês.",
        contrato: "Nenhuma nota de contrato neste mês.",
        orcamento: "Nenhuma nota de orçamento neste mês.",
        processando: "Nenhuma nota processando.",
        erro: "Nenhuma nota com erro.",
        rascunhos: "Nenhum rascunho. Nota sem orçamento salva e não emitida aparece aqui.",
        canceladas: "Nenhuma nota cancelada neste mês.",
      },
      icVazio: "file-text",
      acoes: () => botaoNovaNota(),
      frase: (d, estado) => {
        if (estado !== "pronto") return `As notas de ${mesNome(st.comp)}, de contrato e de orçamento.`;
        const ok = d.filter(x => x.sit === "emitida");
        const c = ok.filter(x => x.tipo === "contrato"), o = ok.filter(x => x.tipo === "orcamento");
        const soma = ok.reduce((s, x) => s + x.valor, 0);
        const nr = d.filter(x => x.sit === "rascunho").length;
        const rasc = nr ? ` · ${pl(nr, "rascunho", "rascunhos")}` : "";
        return ok.length
          ? `<b>${pl(ok.length, "nota emitida", "notas emitidas")}</b> em ${mesNome(st.comp)} · <b>${moeda(soma)}</b> · ${pl(c.length, "de contrato", "de contrato")}, ${pl(o.length, "de orçamento", "de orçamento")}${rasc}`
          : `Nenhuma nota emitida em ${mesNome(st.comp)}.${rasc}`;
      },
      colunas: [
        { chave: "nota", h: "Nota", w: "118px", cls: "fi-nw", dir: "desc", ord: x => x.data || null,
          td: x => `<b class="ls-mono">${esc(x.numero || "—")}</b><span class="ls-sub">${esc([x.doc, x.data ? dataBr(x.data) : ""].filter(Boolean).join(" · "))}</span>` },
        { chave: "predio", h: "Prédio", ord: x => x.predio.toLowerCase(),
          td: x => `<b>${x.condominio_id ? `<button type="button" class="ls-lk is-forte" data-fi-condo="${x.condominio_id}">${esc(x.predio)}</button>` : esc(x.predio)}</b>${x.erro ? `<span class="ls-sub ls-txt-ri">${esc(x.erro)}</span>` : ""}` },
        { chave: "origem", h: "Origem", cls: "ls-c-om fi-nw", w: "176px", ord: x => x.tipo,
          td: x => `${x.tipo === "contrato" ? "Contrato" : x.direta ? "Sem orçamento" : "Orçamento"} <span class="ls-mono">${esc(x.ref)}</span>${x.pelo ? `<span class="ls-sub">${esc(x.pelo)}</span>` : ""}` },
        { chave: "sit", h: "Situação", w: "120px", ord: x => x.sit,
          td: x => `<span class="ls-selo is-${x.tom}">${esc(x.sitTxt)}</span>` },
        { chave: "receb", h: "Recebimento", cls: "ls-c-om", w: "160px", ord: x => recebimentoDe(x)?.ord ?? null,
          td: x => { const r = recebimentoDe(x); return r ? `<span class="ls-selo is-${r.tom}">${esc(r.txt)}</span>` : `<span class="ls-mudo">—</span>`; } },
        { chave: "valor", h: "Valor", cls: "ls-num fi-nw", w: "118px", dir: "desc", ord: x => x.valor,
          td: x => `<span class="ls-mono">${moeda(x.valor)}</span>` },
      ],
      classeLinha: x => (x.sit === "erro" ? "is-risco" : x.sit === "cancelada" ? "is-inativo" : ""),
      exportar: [
        ["Nota", x => x.numero], ["Tipo", x => x.doc], ["Emitida", x => dataBr(x.data)], ["Prédio", x => x.predio],
        ["Origem", x => (x.tipo === "contrato" ? "Contrato " : x.direta ? "Sem orçamento " : "Orçamento ") + x.ref], ["Situação", x => x.sitTxt],
        ["Recebimento", x => recebimentoDe(x)?.txt || ""],
        ["Valor", x => x.valor],
      ],
      // O painel ao lado (30/11/2026): a nota de contrato tinha só o contrato
      // para abrir. Agora as duas mostram a nota, o link e o recebimento.
      detalhe: detalheNota,
      icLado: "file-text",
      ladoVazio: "Escolha uma nota na lista.",
      aoAbrir: k => abrirNota(k),
      aoClicar: e => {
        let el;
        if ((el = e.target.closest("[data-fi-condo]"))) { if (typeof abrirFichaCondominio === "function") abrirFichaCondominio(Number(el.dataset.fiCondo), "notas"); return true; }
        if ((el = e.target.closest("[data-fi-pdf]"))) { if (typeof _nfpAbrirPdf === "function") _nfpAbrirPdf(Number(el.dataset.fiPdf), el); return true; }
        if ((el = e.target.closest("[data-fi-nfse]"))) { abrirNfseContrato(Number(el.dataset.fiNfse), el); return true; }
        if ((el = e.target.closest("[data-fi-descartar]"))) { descartarRascunho(Number(el.dataset.fiDescartar), el); return true; }
        if ((el = e.target.closest("[data-fi-pagina]"))) { if (typeof _nfAbrirNota === "function") _nfAbrirNota(Number(el.dataset.fiPagina)); return true; }
        if ((el = e.target.closest("[data-fi-contrato]"))) { if (window.GBOmie?.abrir) window.GBOmie.abrir(Number(el.dataset.fiContrato)); return true; }
        return false;
      },
    });

    listaOrc = window.GBLista.criar({
      id: "fin-aprovados",
      raiz: "fiOrcRoot",
      titulo: "Orçamentos aprovados sem nota",
      nomePlural: "os orçamentos aprovados",
      buscaDica: "Prédio ou número do orçamento",
      dados: aprovadosSemNota,
      chave: o => o.id,
      texto: o => `${nomeOrc(o)} ${o.numero || ""} ${o.cliente_nome || ""}`,
      estado: () => (typeof _avData === "undefined" || !Array.isArray(_avData) ? "carregando" : "pronto"),
      filtros: [
        { id: "predio", rot: "Prédio", tipo: "lista", busca: true, valor: o => nomeOrc(o) },
        { id: "aprov", rot: "Aprovado", tipo: "periodo", valor: o => o.respondido_em || o.aprovado_em || o.criado_em },
        { id: "valor", rot: "Valor", tipo: "faixa", moeda: true, valor: o => Number(o.valor_total) || 0 },
      ],
      visoes: [["todos", "Todos", () => true]],
      vazios: { todos: "Todo orçamento aprovado já tem nota." },
      acoes: () => botaoNovaNota(),
      icVazio: "circle-check",
      frase: (d, estado) => (estado !== "pronto" ? "" : d.length
        ? `<b>${pl(d.length, "orçamento", "orçamentos")}</b> · <b>${moeda(d.reduce((s, o) => s + (Number(o.valor_total) || 0), 0))}</b>. Cada um vira uma nota: só serviço sai NFS-e; com peça, DANFE com o serviço rateado nas peças.`
        : "Todo orçamento aprovado já tem nota."),
      colunas: [
        { chave: "num", h: "Orçamento", w: "140px", ord: o => o.numero || "",
          td: o => `<b class="ls-mono">${esc(o.numero || "#" + o.id)}</b>` },
        { chave: "predio", h: "Prédio", ord: o => nomeOrc(o).toLowerCase(),
          td: o => `<b>${esc(nomeOrc(o))}</b>` },
        // Aprovado aqui dentro não tem data de resposta (30/11/2026): cai na
        // data em que o orçamento foi criado, dito como tal.
        { chave: "aprov", h: "Aprovado", w: "140px", dir: "desc", ord: o => ymd(o.respondido_em || o.aprovado_em || o.criado_em) || null,
          td: o => (o.respondido_em || o.aprovado_em)
            ? dataBr(o.respondido_em || o.aprovado_em)
            : o.criado_em ? `<span class="ls-mudo">${dataBr(o.criado_em)}</span><span class="ls-sub">criado em</span>` : "—" },
        { chave: "valor", h: "Valor", cls: "ls-num", w: "130px", dir: "desc", ord: o => Number(o.valor_total) || 0,
          td: o => `<span class="ls-mono">${moeda(o.valor_total)}</span>` },
        // "Já cobrado" (02/12/2026, migration 117): o que foi cobrado à mão
        // pelo Omie sai da lista. Pede confirmação; desfaz-se na ficha.
        { chave: "acao", h: "", rotulo: "Emitir", w: "260px", cls: "ls-num fi-nw",
          td: o => `<button type="button" class="ls-bt is-p is-ghost" data-fi-cobrado="${o.id}" title="Já foi cobrado direto pelo Omie: sai desta lista. Nada muda no Omie; desfaz na ficha do orçamento.">Já cobrado</button>
            <button type="button" class="ls-bt is-p is-pri" data-fi-emitir="${o.id}">${ico("receipt")}Emitir nota</button>` },
      ],
      exportar: [["Orçamento", o => o.numero], ["Prédio", nomeOrc], ["Aprovado", o => dataBr(o.respondido_em || o.aprovado_em)], ["Criado", o => dataBr(o.criado_em)], ["Valor", o => o.valor_total]],
      aoAbrir: id => { if (typeof _nfAbrirPagina === "function") _nfAbrirPagina(Number(id)); },
      aoClicar: e => {
        const cob = e.target.closest("[data-fi-cobrado]");
        if (cob) {
          const id = Number(cob.dataset.fiCobrado);
          const o = orcs().find(x => x.id === id);
          if (!confirm(`Marcar ${o?.numero || "este orçamento"} (${o ? nomeOrc(o) : ""}) como já cobrado pelo Omie?\n\nEle sai desta lista. Nada muda no Omie, e dá para desfazer na ficha do orçamento.`)) return true;
          cob.disabled = true; cob.textContent = "Marcando…";
          if (typeof _orcMarcarCobrado === "function") {
            _orcMarcarCobrado(id, true).catch(err => { alert(err.message); cob.disabled = false; cob.textContent = "Já cobrado"; });
          }
          return true;
        }
        const el = e.target.closest("[data-fi-emitir]");
        if (el) { if (typeof _nfAbrirPagina === "function") _nfAbrirPagina(Number(el.dataset.fiEmitir)); return true; }
        const tr = e.target.closest("[data-ls-linha]");
        if (tr && !e.target.closest("a, button, input, select, label")) { if (typeof _nfAbrirPagina === "function") _nfAbrirPagina(Number(tr.dataset.lsLinha)); return true; }
        return false;
      },
    });
  }

  // ── o painel da nota ──
  const sec = (t, html) => `<section class="ls-sec"><h3>${t}</h3>${html}</section>`;
  const fatos = arr => `<dl class="ls-fatos">${arr.filter(Boolean).map(([k, v, largo]) => `<div${largo ? ` class="is-largo"` : ""}><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  function recebimento(x) {
    if (x.tipo !== "contrato") return "";
    const t = x.titulo;
    if (!t) return sec("Recebimento", `<p class="ls-nada">Esta nota saiu pela tela do Omie: o título e o boleto dela ficam no Omie, e ela não entra no A receber daqui.</p>`);
    const st = String(t.status || "").toUpperCase();
    const selo = st === "RECEBIDO" || st === "LIQUIDADO" ? `<span class="ls-selo is-ok">recebido</span>`
      : st === "ATRASADO" ? `<span class="ls-selo is-ri">vencido</span>`
      : st === "CANCELADO" ? `<span class="ls-selo is-cz">cancelado</span>`
      : `<span class="ls-selo is-info">${esc((t.status || "em aberto").toLowerCase())}</span>`;
    return sec("Recebimento", fatos([
      ["Situação", selo],
      ["Vencimento", dataBr(t.vencimento) || "—"],
      t.valor != null ? ["Valor do título", `<span class="ls-mono">${moeda(t.valor)}</span>`] : null,
      t.nosso_numero ? ["Nosso número", `<span class="ls-mono">${esc(t.nosso_numero)}</span>`] : null,
    ]));
  }
  function detalheNota(x) {
    if (x.sit === "rascunho") {
      return `
        <div class="ls-l-cab">
          <div class="ls-l-sup">${ico("file-pen-line")}<span>Rascunho de nota</span></div>
          <h2>${esc(x.predio)}</h2>
          <div class="ls-l-selo"><span class="ls-selo is-cz">Rascunho</span><span class="ls-mudo">${moeda(x.valor)}</span></div>
        </div>
        <div class="oc-bts fi-nota-acoes">
          <button type="button" class="ls-bt is-p is-pri" data-fi-pagina="${x.id}">${ico("file-pen-line")}Continuar</button>
          <button type="button" class="ls-bt is-p" data-fi-descartar="${x.id}">${ico("trash-2")}Descartar</button>
        </div>
        ${sec("Rascunho", fatos([
          ["Registro", `<span class="ls-mono">${esc(x.ref || "—")}</span>`],
          ["Valor", `<span class="ls-mono">${moeda(x.valor)}</span>`],
          ["Salvo em", x.criado_em ? esc(new Date(x.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })) : "—"],
        ]))}
        <section class="ls-sec"><p class="ls-nada">Rascunho não é pendência: não entra em "aprovados sem nota" nem no Hoje. Fica aqui até alguém emitir ou descartar.</p></section>`;
    }
    const ehC = x.tipo === "contrato";
    const acoes = ehC
      ? `${x.tem_link ? `<button type="button" class="ls-bt is-p is-pri" data-fi-nfse="${x.omie_nfse}">${ico("file-down")}Abrir a NFS-e</button>` : ""}
         <button type="button" class="ls-bt is-p" data-fi-contrato="${x.omie_contrato}">${ico("file-signature")}Abrir o contrato</button>`
      : `<button type="button" class="ls-bt is-p is-pri" data-fi-pagina="${x.id}">${ico("receipt")}Abrir a página da nota</button>
         ${x.url ? `<button type="button" class="ls-bt is-p" data-fi-pdf="${x.id}">${ico("file-down")}Abrir o PDF</button>` : ""}`;
    return `
      <div class="ls-l-cab">
        <div class="ls-l-sup">${ico(ehC ? "file-signature" : "file-text")}<span>${ehC ? "Nota de contrato" : x.direta ? "Nota sem orçamento" : "Nota de orçamento"}</span></div>
        <h2>${esc(x.predio)}</h2>
        <div class="ls-l-selo"><span class="ls-selo is-${x.tom}">${esc(x.sitTxt)}</span><span class="ls-mudo">${moeda(x.valor)}</span></div>
      </div>
      <div class="oc-bts fi-nota-acoes">${acoes}</div>
      ${x.erro ? `<p class="ls-txt-ri fi-nota-erro">${esc(x.erro)}</p>` : ""}
      ${sec("Nota", fatos([
        ["Número", `<span class="ls-mono">${esc(x.numero || "—")}</span>`],
        ["Tipo", esc(x.doc)],
        ["Emitida em", dataBr(x.data) || "—"],
        ["Valor", `<span class="ls-mono">${moeda(x.valor)}</span>`],
        [ehC ? "Contrato" : x.direta ? "Registro" : "Orçamento", `<span class="ls-mono">${esc(x.ref || "—")}</span>`],
        ehC ? ["Saiu", esc(x.pelo)] : null,
      ]))}
      ${recebimento(x)}`;
  }
  // O link da NFS-e de contrato: a janela abre no clique (senão o bloqueador
  // de pop-up segura) e recebe o endereço quando o servidor responde.
  async function abrirNfseContrato(nfse, el) {
    const w = window.open("", "_blank");
    el.disabled = true;
    try {
      const r = await fetch(`/admin/financeiro/notas-contrato/${nfse}/link`, { headers: authHeaders() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não consegui o link da nota.");
      if (w) w.location.href = j.link; else window.open(j.link, "_blank", "noopener");
    } catch (e) {
      if (w) w.close();
      alert(e.message);
    } finally { el.disabled = false; }
  }

  // ── Nova nota (sem orçamento) ──
  // Desde 02/12/2026 abre a página da nota em branco (admin-nota-nova.js):
  // nada é criado no clique, só ao salvar. Antes criava o NT-… vazio aqui.
  const botaoNovaNota = () => `<button type="button" class="ls-bt is-pri" data-fi-nova-nota>${ico("plus")}Nova nota</button>`;
  function novaNota() {
    if (typeof _nfnAbrir === "function") _nfnAbrir();
  }

  async function descartarRascunho(id, el) {
    const o = notasTodas().find(x => Number(x.id) === id);
    if (!confirm(`Descartar o rascunho ${o?.numero || ""} (${o ? nomeOrc(o) : ""})?

O rascunho e os itens são apagados. Nada foi emitido.`)) return;
    el.disabled = true;
    try {
      const r = await fetch(`/admin/notas/${id}`, { method: "DELETE", headers: authHeaders() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não consegui descartar.");
      const lista = notasTodas(); const i = lista.findIndex(x => Number(x.id) === id); if (i >= 0) lista.splice(i, 1);
      atualizarVisivel();
    } catch (e) { alert(e.message); el.disabled = false; }
  }

  function abrirNota(k) {
    const x = linhasNotas().find(n => n.k === String(k));
    if (!x) return;
    if (x.tipo === "orcamento") { if (typeof _nfAbrirNota === "function") _nfAbrirNota(x.id, { orcId: x.orcamento_id }); return; }
    if (window.GBOmie?.abrir) window.GBOmie.abrir(x.omie_contrato);
  }

  // ===== A RECEBER e A PAGAR (as listas que já existiam) =====
  function receberHtml() {
    const sub = st.sub.receber;
    const av = window.GBAvisos?.resumo?.();
    return `<div class="fi-sub" role="group" aria-label="O que ver">
        <button type="button" data-fi-sub="titulos" class="${sub === "titulos" ? "is-on" : ""}" aria-pressed="${sub === "titulos"}">${ico("receipt")}Títulos</button>
        ${window.GBAvisos ? `<button type="button" data-fi-sub="avisos" class="${sub === "avisos" ? "is-on" : ""}" aria-pressed="${sub === "avisos"}">${ico("mail")}Avisos de cobrança${av && av.n ? ` <span class="fi-n is-alerta">${av.n}</span>` : ""}</button>` : ""}
      </div>
      ${sub === "avisos" ? `<div id="caLsRoot" class="ls fi-ls"></div>` : `<div id="cobLsRoot" class="ls fi-ls"></div>`}`;
  }

  // ===== desenho =====
  function palcoHtml() {
    if (st.aba === "faturar") return faturarHtml();
    if (st.aba === "notas") return `<div id="fiNotasRoot" class="ls fi-ls"></div>`;
    if (st.aba === "receber") return receberHtml();
    if (st.aba === "pagar") return `<div id="guLsRoot" class="ls fi-ls"></div>`;
    return geralHtml();
  }

  // Liga as listas que moram no palco desta aba.
  function montarPalco() {
    criarListas();
    if (st.aba === "faturar") {
      if (ehAdmin() && st.sub.faturar === "contratos") window.GBLote?.montar(st.comp);
      else listaOrc?.montar();
    }
    if (st.aba === "notas") listaNotas?.montar();
    if (st.aba === "receber") {
      if (st.sub.receber === "avisos") window.GBAvisos?.montar();
      else { window.GBCobranca?.montar(); aplicarVisaoPendente("cobranca"); }
    }
    if (st.aba === "pagar") window.GBGuias?.montar();
    if (st.aba === "notas") aplicarVisaoPendente("fin-notas");
  }

  // Um atalho ("Ver o erro", "Vencido") pede uma visão da lista de destino:
  // depois de montar, aplicarVisaoPendente clica no chip dela (o do "Mais"
  // também existe no DOM, escondido). A visão não mora mais no navegador
  // desde 07/12/2026: a lista abre sempre em "Todos".
  let visaoPendente = null;
  function pedirVisao(lista, visao) {
    visaoPendente = { lista, visao };
  }
  function aplicarVisaoPendente(lista) {
    if (!visaoPendente || visaoPendente.lista !== lista) return;
    const v = visaoPendente.visao;
    visaoPendente = null;
    setTimeout(() => document.querySelector(`[data-ls-visao="${v}"]`)?.click(), 0);
  }

  function render() {
    const root = document.getElementById("finRoot");
    if (!root) return;
    if (!abasVisiveis().some(a => a[0] === st.aba)) st.aba = "geral";
    root.innerHTML = `${cabHtml()}<div class="fi-palco" id="finPalco" data-aba="${st.aba}">${palcoHtml()}</div>`;
    icones(root);
    montarPalco();
    guardarEndereco();
  }

  // Redesenha só o que depende de dados (sem remontar as listas de outras abas).
  function atualizarVisivel() {
    const root = document.getElementById("finRoot");
    if (!root || !root.querySelector("#finPalco")) return render();
    const nav = root.querySelector("[data-fi-abas]");
    if (nav) { nav.innerHTML = abasHtml(); icones(nav); }
    const palco = root.querySelector("#finPalco");
    if (st.aba === "geral") { palco.innerHTML = geralHtml(); icones(palco); }
    if (st.aba === "notas") listaNotas?.desenhar();
    if (st.aba === "faturar") {
      if (st.sub.faturar === "orcamentos" || !ehAdmin()) listaOrc?.desenhar();
      const chips = palco.querySelector(".fi-sub");
      if (chips) { const tmp = document.createElement("div"); tmp.innerHTML = faturarHtml(); chips.replaceWith(tmp.querySelector(".fi-sub")); icones(palco); }
    }
  }

  function guardarEndereco() {
    const sub = st.aba === "faturar" ? (ehAdmin() ? st.sub.faturar : "orcamentos") : st.aba === "receber" ? st.sub.receber : null;
    const alvo = `#/financeiro/${st.aba}${sub ? "/" + sub : ""}`;
    if (location.hash !== alvo) history.replaceState(null, "", alvo);
  }

  const ativa = () => document.querySelector('.section[data-section="financeiro"]')?.classList.contains("is-active");

  // Ir para uma aba (de fora: Agenda, Hoje, cobrança).
  function ir(aba, { comp, sub, visao } = {}) {
    if (aba && ABAS.some(a => a[0] === aba)) st.aba = aba;
    if (comp && /^\d{4}-\d{2}$/.test(comp)) st.comp = comp;
    if (sub && st.sub[st.aba] !== undefined) st.sub[st.aba] = sub;
    if (visao) pedirVisao(st.aba === "notas" ? "fin-notas" : "cobranca", visao);
    if (!ativa()) {
      history.pushState(null, "", `#/financeiro/${st.aba}`);
      showSection("financeiro");
      return;
    }
    render();
    if (ehAdmin()) carregarMes(st.comp);
  }

  // ===== eventos =====
  document.addEventListener("click", (e) => {
    if (!e.target.closest('.section[data-section="financeiro"]')) return;
    let el;
    if ((el = e.target.closest("[data-fi-nova-nota]"))) { novaNota(el); return; }
    if ((el = e.target.closest("[data-fi-aba]"))) {
      if (st.aba !== el.dataset.fiAba) { st.aba = el.dataset.fiAba; render(); window.scrollTo(0, 0); }
      return;
    }
    if ((el = e.target.closest("[data-fi-mes]"))) {
      const novo = somaMes(st.comp, Number(el.dataset.fiMes));
      if (novo > compAtual()) return;
      st.comp = novo;
      render();
      carregarMes(st.comp);
      return;
    }
    if ((el = e.target.closest("[data-fi-ir]"))) {
      ir(el.dataset.fiIr, { sub: el.dataset.fiSub, visao: el.dataset.fiVisao });
      window.scrollTo(0, 0);
      return;
    }
    if ((el = e.target.closest(".fi-sub [data-fi-sub]"))) {
      if (st.sub[st.aba] !== el.dataset.fiSub) { st.sub[st.aba] = el.dataset.fiSub; render(); }
      return;
    }
    if ((el = e.target.closest("[data-fi-acao]"))) {
      const [a, b] = el.dataset.fiAcao.split(":");
      if (a === "contratos") irParaContratos(b === "vencido" || b === "vencendo" ? b : null, b === "omie" || b === "sistema" ? b : null);
      if (a === "recarregar") carregarMes(st.comp, { forcar: true });
    }
  });

  // Leva à tela Contratos (Carteira); com `aba`, já no filtro dos contratos
  // assinados (vencido, vencendo). "omie" abre na aba da cobrança.
  function irParaContratos(aba, qual) {
    history.pushState(null, "", "#/contratos");
    showSection("contratos");
    const alvo = aba ? "sistema" : qual;
    if (alvo) window.GBContratosAba?.mostrar(alvo);
    if (aba) setTimeout(() => document.querySelector(`.section[data-section="contratos"] [data-ctrs-tab="${aba}"]`)?.click(), 0);
  }

  // Dados que chegam depois: as contagens das abas e a Visão geral acompanham.
  for (const ev of ["gb:omie-contratos", "gb:cobranca", "gb:guias", "gb:avisos", "gb:lote"]) {
    document.addEventListener(ev, () => {
      if (!ativa()) return;
      const nav = document.querySelector("#finRoot [data-fi-abas]");
      if (nav) { nav.innerHTML = abasHtml(); icones(nav); }
      if (st.aba === "geral") atualizarVisivel();
      if (st.aba === "notas" && ev === "gb:cobranca") listaNotas?.desenhar();
    });
  }
  // O lote terminou de enviar: o retrato do mês e as notas mudaram.
  document.addEventListener("gb:faturou", () => carregarMes(st.comp, { forcar: true }));

  // ===== ganchos =====
  (function () {
    const origShow = window.showSection;
    window.showSection = function (name, ...resto) {
      const partes = location.hash.replace(/^#\/?/, "").split("/");
      const alvo = partes[0] === "financeiro" ? partes[1] : null;
      const sub = partes[0] === "financeiro" ? partes[2] : null;
      const r = origShow.call(this, name, ...resto);
      if (name === "financeiro") {
        // Endereço antigo (#/financeiro/contratos): a tela agora é Contratos.
        if (alvo === "contratos") { setTimeout(() => irParaContratos(), 0); return r; }
        if (ANTIGOS[alvo]) { st.aba = ANTIGOS[alvo][0]; if (ANTIGOS[alvo][1]) st.sub[st.aba] = ANTIGOS[alvo][1]; }
        else if (ABAS.some(a => a[0] === alvo)) { st.aba = alvo; if (sub && st.sub[alvo] !== undefined) st.sub[alvo] = sub; }
        render();
        garantirDados();
      } else if (name === "notas") {
        if (typeof renderNotas === "function") renderNotas();
      }
      return r;
    };
    // Gravou orçamento, nota ou contrato: a tela acompanha.
    for (const nome of ["_avRenderTudo", "_ctrRefrescarListas", "_ctrsRender"]) {
      const orig = window[nome];
      if (typeof orig !== "function") continue;
      window[nome] = function (...a) {
        const p = orig.apply(this, a);
        Promise.resolve(p).then(() => { if (ativa()) atualizarVisivel(); });
        return p;
      };
    }
  })();

  window.GBFinanceiro = { ir };
})();
