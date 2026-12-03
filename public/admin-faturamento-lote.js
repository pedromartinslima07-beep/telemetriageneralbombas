// ============================================================
// O LOTE DO FATURAMENTO DOS CONTRATOS (Omie, fase 2 — 20/11/2026)
// ============================================================
//
// ⚠️ O SISTEMA NUNCA FATURA SOZINHO (decisão do Pedro). Esta tela mostra o
// lote do mês que o servidor monta (GET /agenda/faturamento/lote): quem
// entra, quem ficou de fora e por quê, quem já foi faturado. O Pedro marca
// quem vai agora, tira quem quiser e confirma; só o "Sim, faturar" chama o
// Omie (POST /confirmar, com a lista e o total que a tela mostrou — se o
// lote mudou no meio, o servidor recusa e nada sai).
//
// VIROU PÁGINA (30/11/2026). Era uma janela por cima da Agenda/Financeiro,
// aberta por um número da faixa ("77 de 83 · ver"), e o Pedro não achou como
// emitir. Agora mora na aba Faturar do Financeiro (#/financeiro/faturar):
// GBLote.montar(raiz, competencia) desenha dentro da raiz; GBLote.abrir(comp),
// chamado pela Agenda, leva até lá. O total, os bancos e o "Faturar N" ficam
// num rodapé grudado no fim da tela.
//
// RESOLVER SEM ABRIR O OMIE (30/11/2026, migration 112): "Ocultar" tira o
// contrato da lista só no sistema; "Encerrar no Omie" muda a situação dele
// lá para 99 (pede confirmação e exige OMIE_EMISSAO). Contrato com aviso de
// nota em dobro chega DESMARCADO: só vai se o Pedro marcar.
//
// Só o admin (as rotas são masterAdminOnly).
//
// ⚠️ NADA DE CRASE DENTRO DOS TEMPLATES (ver CLAUDE.md).

(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const moeda = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const dataBr = v => { if (!v) return "—"; const d = new Date(String(v).slice(0, 10) + "T12:00:00"); return d.toLocaleDateString("pt-BR"); };
  const diaSemana = v => { const d = new Date(String(v).slice(0, 10) + "T12:00:00"); return `${SEMANA[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`; };
  const json = async r => r.json().catch(() => ({}));
  const post = (url, corpo) => fetch(url, { method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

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

  let st = null; // { comp, dados, marcados:Set, confirmando, erro, ok, timer, mudandoDia }
  const raiz = () => document.getElementById("flRoot");

  function parar() {
    if (st?.timer) clearTimeout(st.timer);
    st = null;
  }

  function nome(i) {
    const n = nomeBonito(i.condominio_nome || i.cliente || `Contrato ${i.numero}`);
    return i.condominio_id
      ? `<button type="button" class="fl-nome" data-fl-predio="${i.condominio_id}">${esc(n)}</button>`
      : `<button type="button" class="fl-nome" data-fl-contrato="${i.omie_codigo}">${esc(n)}</button>`;
  }
  const contrato = i => `<span class="fl-sub">${esc(i.numero || "")}${i.cliente && i.condominio_nome && i.cliente !== i.condominio_nome ? " · " + esc(nomeBonito(i.cliente)) : ""}</span>`;
  // Os avisos do servidor (migration 109). Nota em dobro em vermelho; o resto
  // (preventiva faltando ou por escolher, sem prédio) em âmbar. Aviso não tira
  // ninguém do lote: quem decide é o Pedro.
  const avisosDe = i => (i.avisos || []).map(a => `<span class="${a.tipo === "dobro" ? "fl-msg" : "fl-av"}">${ico(a.tipo === "dobro" ? "octagon-alert" : "triangle-alert")}${esc(a.texto)}</span>`).join("");

  function linhaLote(i) {
    const d = st.dados;
    return `<tr class="${i.estado === "erro" ? "is-erro" : ""}">
      <td class="fl-ck"><input type="checkbox" data-fl-marca="${i.omie_codigo}" ${st.marcados.has(i.omie_codigo) ? "checked" : ""} ${st.confirmando || d.rodando ? "disabled" : ""} aria-label="Faturar agora"></td>
      <td>${nome(i)}${contrato(i)}${i.estado === "erro" && i.mensagem ? `<span class="fl-msg">${ico("circle-x")}Da última vez: ${esc(i.mensagem)}</span>` : ""}${avisosDe(i)}</td>
      <td class="fl-c-om">${esc(i.banco || "—")}</td>
      <td class="fl-num">${moeda(i.valor)}</td>
      <td class="fl-acao">${ehDobro(i) ? resolver(i, { ocultar: false }) : ""}<button type="button" class="ls-bt is-p is-ghost" data-fl-tirar="${i.omie_codigo}" ${d.rodando ? "disabled" : ""} title="Este contrato não vai nesta leva. Vale só para este mês; no próximo ele volta ao lote. O Omie não muda.">Não faturar este mês</button></td>
    </tr>`;
  }
  // Ocultar (só no sistema) e Encerrar no Omie (grava lá; pede confirmação).
  const ehDobro = i => (i.avisos || []).some(a => a.tipo === "dobro");
  // Chega desmarcado: nota em dobro e primeira cobrança antes da hora (30/11/2026).
  const foraDoPadrao = i => (i.avisos || []).some(a => a.tipo === "dobro" || a.tipo === "inicio");
  function resolver(i, { ocultar = true } = {}) {
    const d = st.dados;
    const enc = `<button type="button" class="ls-bt is-p is-ghost" data-fl-encerrar="${i.omie_codigo}" ${d.emissao_ligada && !d.rodando ? "title=\"Muda a situação do contrato no Omie para Cancelado (99). Ele deixa de ser faturado e some daqui. Para reativar, só pela tela do Omie.\"" : "disabled title=\"Escrita no Omie desligada neste ambiente (OMIE_EMISSAO)\""}>Encerrar no Omie</button>`;
    const oc = ocultar ? `<button type="button" class="ls-bt is-p is-ghost" data-fl-ocultar="${i.omie_codigo}" ${d.rodando ? "disabled" : ""} title="Tira da lista todo mês, só no sistema. O Omie não muda. Volta em Ocultos do lote → Mostrar de novo.">Ocultar</button>` : "";
    return oc + enc;
  }
  const grupo = (txt, cols = 5, cls = "") => `<tr class="fl-grupo ${cls}"><td colspan="${cols}">${txt}</td></tr>`;

  // A coluna Boleto dos faturados: o boleto, ou o aviso "sem boleto" com o
  // botão (que pede confirmação e só então chama o Omie).
  function boletoHtml(i) {
    const t = i.titulo;
    if (!t) return `<span class="fl-sub">${i.nfse ? "aguardando a cópia" : "—"}</span>`;
    const venc = `vence ${esc(dataBr(t.vencimento))}`;
    const sit = t.status ? `<span class="fl-sub">${esc(t.status.toLowerCase())}</span>` : "";
    if (t.pode_gerar_boleto) {
      const pedido = t.boleto_pedido_em && Date.now() - new Date(t.boleto_pedido_em).getTime() < 10 * 60 * 1000;
      return `${venc}<span class="fl-msg">Sem boleto no Omie.</span>${sit}
        ${pedido ? `<span class="fl-sub">boleto pedido às ${esc(new Date(t.boleto_pedido_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }))}, aguardando o Omie</span>`
          : `<button type="button" class="ls-bt is-p fl-bt-boleto" data-fl-boleto="${i.omie_codigo}" ${st.dados.emissao_ligada ? "" : "disabled title=\"Desligado neste ambiente (OMIE_EMISSAO)\""}>Gerar boleto</button>`}`;
    }
    return `${venc}${t.nosso_numero ? `<span class="fl-sub">nosso nº ${esc(t.nosso_numero)}</span>` : ""}${sit}`;
  }

  function corpoHtml() {
    const d = st.dados;
    const [, mes] = d.competencia.split("-").map(Number);
    const de = e => d.itens.filter(i => e.includes(i.estado));
    const lote = de(["entra", "erro"]), atencao = de(["incerto", "enviando"]), tirados = de(["tirado"]), feitos = de(["faturado"]);
    const fora = de(["fora"]).filter(i => i.motivo_tipo !== "nota"), noOmie = de(["fora"]).filter(i => i.motivo_tipo === "nota");
    const conferir = lote.filter(i => i.avisos?.length || i.estado === "erro"), prontos = lote.filter(i => !(i.avisos?.length || i.estado === "erro"));
    const marc = lote.filter(i => st.marcados.has(i.omie_codigo));
    const totalMarc = Math.round(marc.reduce((s, i) => s + (i.valor || 0), 0) * 100) / 100;
    const marcAviso = marc.filter(i => i.avisos?.length), marcDobro = marc.filter(i => i.avisos?.some(a => a.tipo === "dobro"));
    const semContrato = d.preventivas_sem_contrato || [];
    const comNota = d.resumo.faturados + d.resumo.com_nota_omie;
    const sinc = d.sincronizacao?.ultima_em ? new Date(d.sincronizacao.ultima_em).toLocaleString("pt-BR") : "nunca";
    const bancos = [...new Set(marc.map(i => i.banco).filter(Boolean))].join(" e ");

    const avisos = [];
    if (!d.emissao_ligada) avisos.push(`<div class="fl-aviso">${ico("power-off")}<span>O faturamento está desligado neste ambiente (OMIE_EMISSAO). Dá para conferir e montar o lote; confirmar não envia nada.</span></div>`);
    if (!d.competencia_atual) avisos.push(`<div class="fl-aviso">${ico("calendar-x")}<span>Este não é o mês corrente. O Omie fatura o contrato no mês em que é chamado, então daqui só se acompanha.</span></div>`);
    if (st.erro) avisos.push(`<div class="fl-aviso is-risco" role="alert">${ico("circle-x")}<span>${esc(st.erro)}</span></div>`);
    if (st.ok) avisos.push(`<div class="fl-aviso is-ok" role="status">${ico("circle-check")}<span>${esc(st.ok)}</span></div>`);
    if (d.resumo.sem_boleto) avisos.push(`<div class="fl-aviso is-risco">${ico("receipt")}<span><b>${pl(d.resumo.sem_boleto, "nota sem boleto", "notas sem boleto")}.</b> O Omie gerou a nota e o título, mas não o boleto. Veja em "Faturados pelo sistema" e use "Gerar boleto".</span></div>`);
    if (lote.length && !d.resumo.faturados && d.emissao_ligada && d.competencia_atual) avisos.push(`<div class="fl-aviso is-info">${ico("info")}<span><b>Primeira vez pelo sistema:</b> fature um contrato só, confira a nota e o boleto no Omie, e depois mande o resto. A partir daqui ninguém fatura contrato pela tela do Omie.</span></div>`);

    const rodando = d.rodando
      ? `<div class="fl-rodando" role="status">${ico("loader")}Enviando ao Omie: ${d.rodando.feitos} de ${d.rodando.total}. Pode deixar a tela aberta; a lista se atualiza sozinha.</div>` : "";

    const pode = d.emissao_ligada && d.competencia_atual && !d.rodando;
    const pe = !lote.length ? "" : st.confirmando
      ? `<div class="fl-pe is-conf" role="alertdialog" aria-labelledby="flConfTit">
          <div class="fl-pe-txt">
            <b id="flConfTit">Faturar ${pl(marc.length, "contrato", "contratos")} no Omie, total ${moeda(totalMarc)}${bancos ? `, cobrando no ${esc(bancos)}` : ""}?</b>
            ${marcAviso.length ? `<span class="${marcDobro.length ? "fl-msg" : "fl-av"}">${marcAviso.length} dos marcados ${marcAviso.length === 1 ? "tem" : "têm"} aviso${marcDobro.length ? `, ${marcDobro.length} de possível nota em dobro` : ""}. Volte e confira se não tiver certeza.</span>` : ""}
            <small>O Omie gera a nota de cada um na prefeitura e o boleto do cliente. Isso não se desfaz por aqui: cancelar nota é no Omie.</small>
          </div>
          <div class="fl-bts"><button type="button" class="ls-bt" data-fl="voltar">Voltar</button>
            <button type="button" class="ls-bt is-pri" data-fl="faturar">${ico("send")}Sim, faturar ${marc.length}</button></div>
        </div>`
      : `<div class="fl-pe">
          <div class="fl-pe-txt"><b>${pl(marc.length, "contrato", "contratos")} · ${moeda(totalMarc)}</b>
            <small>${marc.length ? `Notas de ${MESES[mes - 1]}${bancos ? `, boleto pelo ${esc(bancos)}` : ""}` : "Marque quem vai nesta leva"}</small></div>
          <div class="fl-bts">
            <button type="button" class="ls-bt is-pri" data-fl="confirmar" ${pode && marc.length ? "" : "disabled"}>${ico("send")}Faturar ${marc.length}</button></div>
        </div>`;

    const tabLote = `<table class="fl-tab">
        <thead><tr><th class="fl-ck"><input type="checkbox" data-fl-todos ${lote.length && marc.length === lote.length ? "checked" : ""} ${st.confirmando || d.rodando ? "disabled" : ""} aria-label="Marcar todos"></th>
          <th>Prédio e contrato</th><th class="fl-c-om">Conta</th><th class="fl-num">Valor</th><th class="fl-acao"><span class="sr-only">Ação</span></th></tr></thead>
        <tbody>
          ${conferir.length ? grupo(`Confira antes de faturar (${conferir.length}): leia o aviso embaixo do nome.${conferir.some(foraDoPadrao) ? " Os de nota em dobro e de primeira cobrança já vêm desmarcados." : ""}`, 5, "is-at") + conferir.map(linhaLote).join("") : ""}
          ${prontos.length ? grupo(`Prontos (${prontos.length})`) + prontos.map(linhaLote).join("") : ""}
        </tbody></table>`;

    return `
      <div class="fl-faixa">
        <div><span>Vão nesta leva</span><b>${marc.length}</b><small>${moeda(totalMarc)}</small></div>
        <div class="${conferir.length ? "is-at" : ""}"><span>Conferir antes</span><b>${conferir.length}</b><small>aviso embaixo do nome</small></div>
        <div><span>Fora do lote</span><b>${fora.length + tirados.length}</b><small>${tirados.length ? `${tirados.length} que você deixou para outro mês` : "motivo na linha"}</small></div>
        <div class="${comNota === d.resumo.esperados && d.resumo.esperados ? "is-ok" : ""}"><span>Com nota no mês</span><b>${comNota} de ${d.resumo.esperados}</b><small>${d.resumo.faturados} pelo sistema · ${d.resumo.com_nota_omie} pela tela do Omie</small></div>
      </div>
      ${avisos.join("")}
      ${rodando}
      ${atencao.length ? `<section class="fl-bloco is-risco"><h3 class="fl-h">Envio sem resposta (${atencao.length})</h3>
        <p class="fl-exp">A chamada ao Omie caiu sem resposta, então não dá para saber se a nota saiu. Nenhum destes vai de novo sozinho. Se a nota saiu, a próxima cópia do Omie resolve. Se você conferiu no Omie e não saiu, libere para o lote.</p>
        <table class="fl-tab"><tbody>${atencao.map(i => `<tr><td>${nome(i)}${contrato(i)}${i.mensagem ? `<span class="fl-msg">${esc(i.mensagem)}</span>` : ""}</td>
          <td class="fl-num">${moeda(i.valor)}</td>
          <td class="fl-acao">${d.rodando ? "" : `<button type="button" class="ls-bt is-p" data-fl-liberar="${i.omie_codigo}">Não saiu, liberar</button>`}</td></tr>`).join("")}</tbody></table></section>` : ""}
      <section class="fl-bloco">
        <div class="fl-bloco-cab"><h3 class="fl-h">No lote de ${MESES[mes - 1]} (${lote.length})</h3><span class="ls-esp"></span>
          ${lote.length ? `<button type="button" class="fl-link" data-fl="todos">Marcar todos</button><button type="button" class="fl-link" data-fl="nenhum">Desmarcar todos</button>` : ""}</div>
        ${lote.length ? tabLote : `<p class="fl-vazio">${feitos.length ? "Todos os contratos do mês já foram faturados ou estão fora do lote." : "Nenhum contrato para faturar neste mês."}</p>`}
      </section>
      ${tirados.length ? `<section class="fl-bloco"><h3 class="fl-h">Não vão este mês (${tirados.length})</h3>
        <p class="fl-exp">Você tirou do lote de agora. No mês que vem eles voltam sozinhos; "Faturar este mês" devolve já.</p>
        <table class="fl-tab"><tbody>${tirados.map(i => `<tr><td>${nome(i)}${contrato(i)}${avisosDe(i)}</td><td class="fl-num">${moeda(i.valor)}</td>
          <td class="fl-acao">${resolver(i, { ocultar: false })}<button type="button" class="ls-bt is-p" data-fl-devolver="${i.omie_codigo}" ${d.rodando ? "disabled" : ""} title="Volta para o lote deste mês">Faturar este mês</button></td></tr>`).join("")}</tbody></table></section>` : ""}
      ${fora.length ? `<section class="fl-bloco"><h3 class="fl-h">Fora do lote (${fora.length})</h3>
        <p class="fl-exp">Não é mais cliente? <b>Ocultar</b> tira daqui todo mês, só no sistema; <b>Encerrar no Omie</b> muda a situação do contrato lá e ele para de aparecer.</p>
        <table class="fl-tab"><tbody>${fora.map(i => `<tr class="is-fora"><td>${nome(i)}${contrato(i)}<span class="fl-msg">${ico("circle-slash")}${esc(i.motivo)}</span></td><td class="fl-num">${moeda(i.valor)}</td>
          <td class="fl-acao">${i.motivo_tipo === "situacao" ? "" : resolver(i)}</td></tr>`).join("")}</tbody></table></section>` : ""}
      ${(d.ocultos || []).length ? `<details class="fl-bloco fl-det"><summary class="fl-h">Ocultos do lote (${d.ocultos.length})</summary>
        <p class="fl-exp">Tirados da lista só no sistema: no Omie continuam como estão. "Mostrar de novo" devolve ao lote.</p>
        <table class="fl-tab"><tbody>${d.ocultos.map(i => `<tr class="is-fora"><td>${nome(i)}${contrato(i)}<span class="fl-sub">oculto${i.por ? " por " + esc(i.por) : ""}${i.ocultado_em ? " em " + esc(dataBr(i.ocultado_em)) : ""}${i.vigencia_fim ? " · vigência até " + esc(dataBr(i.vigencia_fim)) : ""}</span></td><td class="fl-num">${moeda(i.valor)}</td>
          <td class="fl-acao"><button type="button" class="ls-bt is-p is-ghost" data-fl-mostrar="${i.omie_codigo}" ${d.rodando ? "disabled" : ""}>Mostrar de novo</button>${resolver(i, { ocultar: false })}</td></tr>`).join("")}</tbody></table></details>` : ""}
      ${feitos.length ? `<section class="fl-bloco is-ok"><h3 class="fl-h">Faturados pelo sistema (${feitos.length})</h3>
        <table class="fl-tab"><thead><tr><th>Prédio</th><th>Nota</th><th>Boleto</th><th class="fl-num">Valor</th></tr></thead>
        <tbody>${feitos.map(i => `<tr><td>${nome(i)}${contrato(i)}<span class="fl-sub">${i.enviado_em ? "em " + esc(new Date(i.enviado_em).toLocaleString("pt-BR")) : ""}${i.por ? " · " + esc(i.por) : ""}</span>${avisosDe(i)}</td>
          <td>${i.nfse ? `NFS-e ${esc(i.nfse)}` : `<span class="fl-sub">aguardando a prefeitura (OS ${esc(i.omie_os || "")})</span>`}</td>
          <td>${boletoHtml(i)}</td>
          <td class="fl-num">${moeda(i.valor)}</td></tr>`).join("")}</tbody></table></section>` : ""}
      ${noOmie.length ? `<details class="fl-bloco fl-det"><summary class="fl-h">Já faturados pela tela do Omie (${noOmie.length})</summary>
        <p class="fl-exp">Têm nota do mês feita direto no Omie. Ficam fora do lote para não sair nota em dobro.</p>
        <table class="fl-tab"><tbody>${noOmie.map(i => `<tr><td>${nome(i)}${contrato(i)}<span class="fl-sub">${esc(i.motivo)}</span>${avisosDe(i)}</td><td class="fl-num">${moeda(i.valor)}</td></tr>`).join("")}</tbody></table></details>` : ""}
      ${semContrato.length ? `<details class="fl-bloco fl-det"><summary class="fl-h">Preventivas sem contrato no Omie (${semContrato.length})</summary>
        <p class="fl-exp">Preventiva ativa no sistema que nenhum contrato em vigor neste mês paga, e que ainda não foi cobrada no mês: o técnico vai e ninguém cobra. Ou o contrato foi suspenso, encerrado ou venceu e a preventiva ficou ligada, ou o contrato está no Omie e não foi ligado ao prédio (veja em Contratos).</p>
        <table class="fl-tab"><tbody>${semContrato.map(p => `<tr><td><button type="button" class="fl-nome" data-fl-predio="${p.condominio_id}">${esc(p.condominio_nome)}</button><span class="fl-sub">${esc(p.titulo)} · preventiva nº ${p.plano_id}${p.motivo ? " · " + esc(p.motivo) : ""}</span></td></tr>`).join("")}</tbody></table></details>` : ""}
      <p class="fl-sinc">Copiado do Omie em ${esc(sinc)}${d.sincronizacao?.ultimo_erro ? ` · último erro: ${esc(d.sincronizacao.ultimo_erro)}` : ""}</p>
      ${pe}`;
  }

  function cabecalho() {
    const d = st.dados;
    if (!d) return "";
    const dia = st.mudandoDia
      ? `<label class="fl-dia">Propor o lote todo dia <input type="number" min="1" max="28" value="${d.dia_configurado}" data-fl-dia> do mês
          <button type="button" class="ls-bt is-p" data-fl="salvar-dia">Salvar</button> <button type="button" class="fl-link" data-fl="cancelar-dia">cancelar</button></label>
          <span class="fl-sub">Se cair em fim de semana ou feriado, passa para o próximo dia útil.</span>`
      : `Dia proposto: <b>${esc(diaSemana(d.dia_proposto))}</b> (todo dia ${d.dia_configurado}, ou o próximo dia útil) · <button type="button" class="fl-link" data-fl="mudar-dia">mudar o dia</button>. Nada sai sem a sua confirmação.`;
    return `<div class="fl-cab">
        <p class="fl-cab-txt">${dia}</p>
        <span class="ls-esp"></span>
        <button type="button" class="ls-bt" data-fl="baixar">${ico("download")}Lista do mês</button>
        <button type="button" class="ls-bt" data-fl="atualizar">${ico("refresh-cw")}Atualizar do Omie</button>
      </div>`;
  }

  function desenhar() {
    const r = raiz();
    if (!r || !st) return;
    r.innerHTML = st.dados
      ? cabecalho() + corpoHtml()
      : st.erro ? `<div class="fl-aviso is-risco" role="alert">${ico("circle-x")}<span>${esc(st.erro)}</span></div>`
        : `<div class="ls-esq" aria-busy="true" aria-label="Carregando">${Array.from({ length: 6 }, () => `<div class="ls-esq-l"><i></i><i></i><i></i><i></i></div>`).join("")}</div>`;
    window.lucide?.createIcons?.({ root: r });
    document.dispatchEvent(new CustomEvent("gb:lote"));
  }

  async function carregar({ manterMarcas = true } = {}) {
    if (!st) return;
    // Saiu da aba (a raiz sumiu): para de acompanhar.
    if (!raiz()) { parar(); return; }
    const comp = st.comp;
    const r = await fetch(`/agenda/faturamento/lote?competencia=${comp}`, { headers: authHeaders() });
    const j = await json(r);
    if (!st || st.comp !== comp) return;
    if (!r.ok) { st.erro = j.error || "Não consegui montar o lote."; desenhar(); return; }
    const antes = st.dados;
    st.dados = j;
    const noLote = j.itens.filter(i => i.estado === "entra" || i.estado === "erro").map(i => i.omie_codigo);
    // Aviso de nota em dobro chega DESMARCADO (30/11/2026): só vai se marcar.
    const dobro = new Set(j.itens.filter(foraDoPadrao).map(i => i.omie_codigo));
    const padrao = c => !dobro.has(c);
    // Primeira carga: todos marcados, menos os de dobro. Depois: mantém as
    // marcas de quem segue no lote; quem entrou agora segue o padrão.
    st.marcados = !antes || !manterMarcas ? new Set(noLote.filter(padrao)) : new Set(noLote.filter(c => st.marcados.has(c) || (padrao(c) && !antes.itens.some(i => i.omie_codigo === c && (i.estado === "entra" || i.estado === "erro")))));
    desenhar();
    if (st.timer) clearTimeout(st.timer);
    if (j.rodando) st.timer = setTimeout(() => carregar(), 2000);
    else if (antes?.rodando) {
      if (typeof _agInvalidar === "function") _agInvalidar();
      document.dispatchEvent(new CustomEvent("gb:faturou"));
    }
  }

  async function acao(b) {
    const qual = b.dataset.fl;
    const d = st.dados;
    st.erro = null; st.ok = null;
    if (qual === "todos" || qual === "nenhum") {
      st.marcados = new Set(qual === "todos" ? d.itens.filter(i => i.estado === "entra" || i.estado === "erro").map(i => i.omie_codigo) : []);
      return desenhar();
    }
    if (qual === "baixar") return baixar();
    if (qual === "mudar-dia") { st.mudandoDia = true; return desenhar(); }
    if (qual === "cancelar-dia") { st.mudandoDia = false; return desenhar(); }
    if (qual === "salvar-dia") {
      const v = Number(raiz()?.querySelector("[data-fl-dia]")?.value);
      if (!Number.isInteger(v) || v < 1 || v > 28) { st.erro = "O dia vai de 1 a 28."; return desenhar(); }
      b.disabled = true;
      const r = await fetch("/admin/configuracoes", { method: "PATCH", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ "omie.faturamento_dia": v }) });
      const j = await json(r);
      if (!r.ok) { st.erro = j.error || "Não consegui salvar o dia."; return desenhar(); }
      st.mudandoDia = false;
      if (typeof _agInvalidar === "function") _agInvalidar();
      return carregar();
    }
    if (qual === "atualizar") {
      b.disabled = true; b.textContent = "Atualizando…";
      const r = await post("/agenda/faturamento/atualizar", {});
      const j = await json(r);
      if (!r.ok) st.erro = j.error || "Não consegui atualizar do Omie.";
      document.dispatchEvent(new CustomEvent("gb:faturou"));
      return carregar();
    }
    if (qual === "confirmar") { st.confirmando = true; return desenhar(); }
    if (qual === "voltar") { st.confirmando = false; return desenhar(); }
    if (qual === "faturar") {
      const lote = d.itens.filter(i => (i.estado === "entra" || i.estado === "erro") && st.marcados.has(i.omie_codigo));
      const total = Math.round(lote.reduce((s, i) => s + (i.valor || 0), 0) * 100) / 100;
      b.disabled = true; b.textContent = "Enviando…";
      const r = await post("/agenda/faturamento/lote/confirmar", { competencia: st.comp, contratos: lote.map(i => i.omie_codigo), valor_total: total });
      const j = await json(r);
      st.confirmando = false;
      if (!r.ok) st.erro = j.error || "O Omie não foi chamado.";
      return carregar();
    }
  }

  // A lista do mês em planilha (27/11/2026): o que era a "NF PREV <MÊS>" feita
  // à mão no Dropbox, agora tirada do que o sistema já sabe — cada contrato,
  // o valor, o que aconteceu no mês e os avisos. CSV com ";" e vírgula decimal,
  // com BOM, para o Excel em português abrir direto.
  function baixar() {
    const d = st.dados;
    if (!d) return;
    const SIT = { entra: "No lote", erro: "No lote (erro da última vez)", tirado: "Não vai este mês", enviando: "Enviando", incerto: "Envio sem resposta" };
    const sit = i => i.estado === "faturado" ? `Faturado pelo sistema${i.nfse ? ` (NFS-e ${i.nfse})` : ""}`
      : i.motivo_tipo === "nota" ? `Nota pela tela do Omie: ${i.motivo}` : i.estado === "fora" ? `Fora do lote: ${i.motivo}` : SIT[i.estado] || i.estado;
    const cel = v => { const s = String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const num = v => (v == null ? "" : Number(v).toFixed(2).replace(".", ","));
    const linhas = [["Prédio", "Cliente no Omie", "Contrato", "Valor", "No mês", "Preventiva", "Avisos"]];
    for (const i of d.itens) {
      linhas.push([i.condominio_nome || "", i.cliente || "", i.numero || "", num(i.valor), sit(i),
        i.plano_id ? `${i.plano_titulo || "Preventiva"} nº ${i.plano_id}` : "", (i.avisos || []).map(a => a.texto).join(" | ")]);
    }
    for (const p of d.preventivas_sem_contrato || []) linhas.push([p.condominio_nome, "", "", "", "Preventiva sem contrato no Omie", `${p.titulo} nº ${p.plano_id}`, p.motivo || ""]);
    const csv = "﻿" + linhas.map(l => l.map(cel).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `contratos-${d.competencia}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function porItem(url, corpo) {
    st.erro = null;
    const r = await post(url, corpo);
    const j = await json(r);
    if (!r.ok) st.erro = j.error || "Não deu certo.";
    return carregar();
  }

  // Cliques e marcas: um ouvinte só, no documento, que age dentro da raiz.
  document.addEventListener("click", async (e) => {
    const r = raiz();
    if (!r || !st || !r.contains(e.target)) return;
    const t = e.target;
    const b = t.closest("[data-fl]");
    if (b) return acao(b);
    const pr = t.closest("[data-fl-predio]");
    if (pr && typeof abrirFichaCondominio === "function") return abrirFichaCondominio(Number(pr.dataset.flPredio), "contrato");
    const ct = t.closest("[data-fl-contrato]");
    if (ct && window.GBOmie?.abrir) return window.GBOmie.abrir(Number(ct.dataset.flContrato));
    const tirar = t.closest("[data-fl-tirar]");
    if (tirar) { tirar.disabled = true; return porItem("/agenda/faturamento/lote/tirar", { competencia: st.comp, omie_contrato: Number(tirar.dataset.flTirar), tirar: true }); }
    const dev = t.closest("[data-fl-devolver]");
    if (dev) { dev.disabled = true; return porItem("/agenda/faturamento/lote/tirar", { competencia: st.comp, omie_contrato: Number(dev.dataset.flDevolver), tirar: false }); }
    const bol = t.closest("[data-fl-boleto]");
    if (bol) {
      const it = st.dados.itens.find(x => x.omie_codigo === Number(bol.dataset.flBoleto));
      const quem = it ? (it.condominio_nome || it.cliente || "contrato " + it.numero) : "este contrato";
      const valor = it?.titulo?.valor != null ? moeda(it.titulo.valor) : moeda(it?.valor);
      if (!confirm(`Gerar no Omie o boleto de ${quem}, ${valor}, vencimento ${it?.titulo ? dataBr(it.titulo.vencimento) : "—"}, ${it?.banco ? "no " + it.banco : "na conta do contrato"}? O boleto fica registrado no banco.`)) return;
      bol.disabled = true; bol.textContent = "Gerando…";
      st.erro = null; st.ok = null;
      const resp = await post("/agenda/faturamento/lote/boleto", { competencia: st.comp, omie_contrato: it.omie_codigo });
      const j = await json(resp);
      if (!resp.ok) st.erro = j.error || "O boleto não foi gerado.";
      else st.ok = j.ja_tinha ? `O título de ${quem} já tinha boleto no Omie (nosso nº ${j.nosso_numero || "—"}). Nada foi gerado.` : `Boleto de ${quem} gerado (nosso nº ${j.nosso_numero || "—"}).`;
      return carregar();
    }
    const ocl = t.closest("[data-fl-ocultar]");
    if (ocl) { ocl.disabled = true; return porItem("/agenda/faturamento/lote/ocultar", { omie_contrato: Number(ocl.dataset.flOcultar), ocultar: true }); }
    const mos = t.closest("[data-fl-mostrar]");
    if (mos) { mos.disabled = true; return porItem("/agenda/faturamento/lote/ocultar", { omie_contrato: Number(mos.dataset.flMostrar), ocultar: false }); }
    const enc = t.closest("[data-fl-encerrar]");
    if (enc) {
      const cod = Number(enc.dataset.flEncerrar);
      const it = st.dados.itens.find(x => x.omie_codigo === cod) || (st.dados.ocultos || []).find(x => x.omie_codigo === cod);
      const quem = it ? `${it.numero || ""} (${it.condominio_nome || it.cliente || "sem nome"})` : "este contrato";
      if (!confirm(`Encerrar no Omie o contrato ${quem}?\n\nA situação dele no Omie muda para "Cancelado" (99): ele deixa de ser faturado e some daqui. Para reativar, só pela tela do Omie.`)) return;
      enc.disabled = true; enc.textContent = "Encerrando…";
      st.erro = null; st.ok = null;
      const resp = await post("/agenda/faturamento/lote/encerrar", { competencia: st.comp, omie_contrato: cod });
      const j = await json(resp);
      if (!resp.ok) st.erro = j.error || "O contrato não foi encerrado.";
      else st.ok = j.ja_estava ? `O contrato ${j.numero || ""} já estava encerrado no Omie. A lista foi atualizada.` : `Contrato ${j.numero || ""} encerrado no Omie.`;
      document.dispatchEvent(new CustomEvent("gb:faturou"));
      return carregar();
    }
    const lib = t.closest("[data-fl-liberar]");
    if (lib) {
      if (!confirm("Você conferiu no Omie que a nota deste contrato NÃO saiu? Ele volta para o lote e pode ser faturado de novo.")) return;
      lib.disabled = true;
      return porItem("/agenda/faturamento/lote/liberar", { competencia: st.comp, omie_contrato: Number(lib.dataset.flLiberar) });
    }
  });
  document.addEventListener("change", (e) => {
    const r = raiz();
    if (!r || !st?.dados || !r.contains(e.target)) return;
    const marca = e.target.closest("[data-fl-marca]");
    if (marca) {
      const c = Number(marca.dataset.flMarca);
      if (marca.checked) st.marcados.add(c); else st.marcados.delete(c);
      return desenhar();
    }
    if (e.target.matches("[data-fl-todos]")) {
      st.marcados = new Set(e.target.checked ? st.dados.itens.filter(i => i.estado === "entra" || i.estado === "erro").map(i => i.omie_codigo) : []);
      return desenhar();
    }
  });

  // Desenha o lote do mês dentro de #flRoot (a aba Faturar do Financeiro).
  function montar(comp) {
    if (!comp) { const d = new Date(); comp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; }
    if (st && st.comp === comp && st.dados) { desenhar(); return carregar(); }
    parar();
    st = { comp, dados: null, marcados: new Set(), confirmando: false, erro: null, ok: null, timer: null, mudandoDia: false };
    desenhar();
    return carregar({ manterMarcas: false });
  }

  // Quem chamava a janela (a Agenda, o Hoje) agora vai até a página.
  function abrir(comp) {
    if (typeof _agFecharForm === "function") _agFecharForm();
    if (window.GBFinanceiro) return window.GBFinanceiro.ir("faturar", { comp, sub: "contratos" });
  }

  // Quantos ainda vão e quanto, para a aba e a Visão geral.
  function resumo() {
    if (!st?.dados) return null;
    const lote = st.dados.itens.filter(i => i.estado === "entra" || i.estado === "erro");
    return { comp: st.comp, n: lote.length, valor: lote.reduce((s, i) => s + (i.valor || 0), 0), conferir: lote.filter(i => i.avisos?.length).length };
  }

  window.GBLote = { montar, abrir, fechar: parar, resumo };
})();
