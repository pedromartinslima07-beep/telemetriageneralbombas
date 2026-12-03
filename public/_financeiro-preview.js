// Maquete do Financeiro (30/11/2026). Dados de exemplo, sem API.
// Cinco abas no caminho do dinheiro: Visao geral, Faturar, Notas,
// A receber, A pagar. Ver public/_financeiro-preview.html.
(function () {
  const $ = (s) => document.querySelector(s);
  const ico = (n) => `<i data-lucide="${n}"></i>`;
  const R = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  const st = { aba: "geral", mes: 11, faturarFiltro: "contratos", notasFiltro: "todas", receberFiltro: "vencidos", sel: 0, pagarFiltro: "lancar", marcados: null };

  // ===== dados =====
  const CONTRATOS = [
    ["Edifício For You", "2025/00031", 1290.0],
    ["Nex One Vila Nova", "2025/00044", 980.0],
    ["Edge Vila Olímpia", "2024/00112", 1150.0],
    ["Malbec Residencial", "2025/00008", 860.0],
    ["Parkway Morumbi", "2024/00087", 720.0],
    ["Air Club 990", "2025/00019", 1480.0],
    ["Atua 1600", "2025/00026", 640.0],
    ["Maison Jardins", "2024/00061", 597.5],
    ["Maison Campo Belo", "2025/00052", 597.5],
    ["Bem Moema", "2024/00073", 1320.0],
    ["Habita Sustentável", "2025/00037", 540.0],
    ["Praça das Águas", "2024/00095", 890.0],
    ["Videre Pinheiros", "2025/00011", 1760.0],
    ["Bradesco JF (RPS)", "2026/00020", 597.5],
    ["Residencial Aurora", "2024/00040", 780.0],
    ["Condomínio Ipê Roxo", "2025/00063", 690.0],
    ["Vila Madalena Studios", "2025/00058", 820.0],
    ["Jardim Europa 410", "2024/00102", 1240.0],
    ["Brooklin Park", "2025/00070", 760.0],
    ["Alto da Lapa Office", "2025/00074", 930.0],
  ];
  const AVISOS = {
    "2026/00009": "Habitat Bradesco: primeira cobrança deste contrato (começou em 09/11).",
    "2024/00099": "Bradesco JF antigo: o prédio já fatura pelo 2026/00020. Encerre no Omie.",
  };
  const COM_AVISO = [
    ["Bradesco - Habitat", "2026/00009", 1290.0, false],
    ["Bradesco - Joaquim Floriano", "2024/00099", 597.5, true],
  ];
  const FORA = [
    ["Iconyc Comercial", "2024/00088", 750.0, "A vigência acabou em 30/04/2025. Renove no Omie ou encerre."],
    ["Iconyc Residencial", "2024/00072", 750.0, "A vigência acabou em 30/04/2025. Renove no Omie ou encerre."],
    ["Praça 144", "2024/00080", 360.0, "A vigência acabou em 31/05/2025. Renove no Omie ou encerre."],
    ["Praça 144 Torre B", "2024/00081", 360.0, "Conta de cobrança fora do Sicredi/Bradesco."],
  ];
  const APROVADOS = [
    ["ORC-0412", "Edge Vila Olímpia", "Troca do selo mecânico da bomba 2", 2340.0, "NFS-e + peças", "26/11"],
    ["ORC-0409", "Air Club 990", "Limpeza de reservatório (robô)", 1980.0, "NFS-e", "25/11"],
    ["ORC-0405", "Malbec Residencial", "Motor do exaustor da churrasqueira", 3120.0, "DANFE", "21/11"],
    ["ORC-0401", "Bem Moema", "Boia elétrica da cisterna", 480.0, "DANFE", "19/11"],
    ["ORC-0398", "Parkway Morumbi", "Rebobinamento do motor da piscina", 1250.0, "NFS-e", "18/11"],
    ["ORC-0396", "Nex One Vila Nova", "Pressostato da pressurizadora", 390.0, "DANFE", "17/11"],
    ["ORC-0391", "Condomínio Ipê Roxo", "Visita técnica extra", 280.0, "NFS-e", "12/11"],
  ];
  const NOTAS = [
    ["4512", "NFS-e", "contrato", "Edifício For You", "2025/00031", "03/11", 1290.0, "pago"],
    ["4511", "NFS-e", "contrato", "Nex One Vila Nova", "2025/00044", "03/11", 980.0, "pago"],
    ["4510", "NFS-e", "contrato", "Edge Vila Olímpia", "2024/00112", "03/11", 1150.0, "vencido"],
    ["4509", "NFS-e", "contrato", "Malbec Residencial", "2025/00008", "03/11", 860.0, "pago"],
    ["4508", "NFS-e", "contrato", "Parkway Morumbi", "2024/00087", "03/11", 720.0, "vencido"],
    ["4507", "DANFE", "orcamento", "Videre Pinheiros", "ORC-0388", "10/11", 4870.0, "aberto"],
    ["4506", "NFS-e", "contrato", "Air Club 990", "2025/00019", "03/11", 1480.0, "pago"],
    ["4505", "NFS-e", "orcamento", "Jardim Europa 410", "ORC-0385", "07/11", 1650.0, "aberto"],
    ["—", "NFS-e", "orcamento", "Brooklin Park", "ORC-0380", "06/11", 920.0, "erro"],
    ["4504", "NFS-e", "contrato", "Atua 1600", "2025/00026", "03/11", 640.0, "pago"],
    ["4503", "NFS-e", "contrato", "Maison Jardins", "2024/00061", "03/11", 597.5, "pago"],
    ["4502", "NFS-e", "contrato", "Bem Moema", "2024/00073", "03/11", 1320.0, "vencido"],
  ];
  // titulos a receber: predio, nota, vencimento (dd/mm), dias (negativo = em atraso), valor, ultimo aviso
  const TITULOS = [
    ["Edge Vila Olímpia", "4510", "10/11", -21, 1150.0, "Aviso de 10 dias enviado em 20/11", "pedro@edge…"],
    ["Bem Moema", "4502", "10/11", -21, 1320.0, "Aviso de 10 dias enviado em 20/11", "sindico@bemmoema…"],
    ["Parkway Morumbi", "4508", "15/11", -16, 720.0, "Aviso do dia enviado em 15/11", "adm@parkway…"],
    ["Residencial Aurora", "4498", "20/11", -11, 780.0, "Nenhum aviso ainda", "aurora@…"],
    ["Condomínio Ipê Roxo", "4495", "25/11", -6, 690.0, "Aviso do dia enviado em 25/11", "iperoxo@…"],
    ["Vila Madalena Studios", "4491", "28/11", -3, 820.0, "Nenhum aviso ainda", "vmstudios@…"],
  ];
  const A_VENCER = [
    ["Videre Pinheiros", "4507", "04/12", 3, 4870.0, "Aviso de 3 dias antes: sai hoje", ""],
    ["Jardim Europa 410", "4505", "07/12", 6, 1650.0, "", ""],
    ["Alto da Lapa Office", "4500", "10/12", 9, 930.0, "", ""],
    ["Brooklin Park", "4499", "10/12", 9, 760.0, "", ""],
  ];
  const GUIAS = [
    ["DAS", "Simples Nacional", "11/2026", "20/12", 3184.27, "lancar"],
    ["ISS", "Prefeitura de São Paulo", "11/2026", "04/12", 1027.9, "lancar"],
    ["FGTS", "Caixa", "11/2026", "05/12", 2210.4, "omie"],
    ["INSS", "Receita Federal", "11/2026", "20/12", 1890.33, "omie"],
    ["DAS", "Simples Nacional", "10/2026", "20/11", 3011.12, "paga"],
    ["ISS", "Prefeitura de São Paulo", "10/2026", "05/11", 968.4, "paga"],
  ];

  const totalContratos = 60922.66;
  const nContratos = 81;
  // os prontos que a maquete nao desenha (todos marcados): 81 - 2 com aviso - 4 fora - 20 na tela
  const soma = (l) => l.reduce((s, c) => s + c[2], 0);
  const OCULTOS = nContratos - COM_AVISO.length - FORA.length - CONTRATOS.length;
  const VAL_OCULTOS = totalContratos - soma(CONTRATOS) - soma(COM_AVISO) - soma(FORA);
  const naLeva = () => st.marcados.size + OCULTOS;
  const valLeva = () => CONTRATOS.concat(COM_AVISO).filter((c) => st.marcados.has(c[1])).reduce((s, c) => s + c[2], 0) + VAL_OCULTOS;

  // ===== cabeçalho =====
  function cab() {
    const abas = [
      ["geral", "layout-dashboard", "Visão geral", ""],
      ["faturar", "receipt", "Faturar", `<span class="mf-cont is-alerta">${nContratos + APROVADOS.length}</span>`],
      ["notas", "file-text", "Notas", ""],
      ["receber", "arrow-down-left", "A receber", `<span class="mf-cont is-alerta">${TITULOS.length}</span>`],
      ["pagar", "arrow-up-right", "A pagar", `<span class="mf-cont">${GUIAS.filter((g) => g[5] === "lancar").length}</span>`],
    ];
    const nomeMes = MESES[st.mes];
    return `
      <div class="mf-cab">
        <div class="mf-mes" role="group" aria-label="Mês">
          <button type="button" data-mes="-1" aria-label="Mês anterior">${ico("chevron-left")}</button>
          <span>${nomeMes[0].toUpperCase() + nomeMes.slice(1)} de 2026</span>
          <button type="button" data-mes="1" aria-label="Próximo mês" ${st.mes >= 11 ? "disabled" : ""}>${ico("chevron-right")}</button>
        </div>
        <nav class="mf-abas" role="tablist">${abas.map(([id, i, t, c]) =>
          `<button type="button" role="tab" data-aba="${id}" class="${st.aba === id ? "is-on" : ""}" aria-selected="${st.aba === id}">${ico(i)}${t}${c}</button>`).join("")}
        </nav>
      </div>`;
  }

  // ===== VISÃO GERAL =====
  function geral() {
    const vencido = TITULOS.reduce((s, t) => s + t[4], 0);
    const aPagar = GUIAS.filter((g) => g[5] !== "paga").reduce((s, g) => s + g[4], 0);
    const aprovTot = APROVADOS.reduce((s, a) => s + a[3], 0);
    return `
      <div class="mf-kpis">
        <button type="button" class="mf-kpi" data-ir="notas">
          <span>Faturado em dezembro</span>
          <b class="mf-num">${R(0)}</b>
          <div class="mf-barra"><i style="width:0%"></i></div>
          <small class="mf-num">previsto ${R(totalContratos + aprovTot)} · contratos ${R(totalContratos)} + avulsos ${R(aprovTot)}</small>
        </button>
        <button type="button" class="mf-kpi" data-ir="receber">
          <span>A receber em 30 dias</span>
          <b class="mf-num">${R(8210 + totalContratos)}</b>
          <small>4 títulos abertos + os contratos de dezembro</small>
        </button>
        <button type="button" class="mf-kpi is-risco" data-ir="receber">
          <span>${ico("alarm-clock")}Vencido</span>
          <b class="mf-num">${R(vencido)}</b>
          <small>${TITULOS.length} títulos · o mais antigo há 21 dias</small>
        </button>
        <button type="button" class="mf-kpi" data-ir="pagar">
          <span>A pagar em dezembro</span>
          <b class="mf-num">${R(aPagar)}</b>
          <small>4 guias · ISS vence dia 4</small>
        </button>
      </div>

      <div class="mf-duas">
        <section class="mf-bloco">
          <div class="mf-bloco-cab"><h2>Para fazer</h2><span class="mf-esp"></span><p>5 itens</p></div>
          <ul class="mf-fila">
            <li class="is-hoje">
              <span class="mf-fila-ico">${ico("receipt")}</span>
              <div class="mf-fila-txt"><b>Faturar os contratos de dezembro<span class="mf-tag is-hoje">HOJE</span></b>
                <small class="mf-num">${nContratos} contratos · ${R(totalContratos)} · 2 pedem conferência antes</small></div>
              <button type="button" class="mf-bt is-pri" data-ir="faturar" data-filtro="contratos">Conferir e faturar ${ico("arrow-right")}</button>
            </li>
            <li>
              <span class="mf-fila-ico">${ico("file-check-2")}</span>
              <div class="mf-fila-txt"><b>${APROVADOS.length} orçamentos aprovados sem nota</b>
                <small class="mf-num">${R(aprovTot)} · o mais antigo aprovado em 12/11</small></div>
              <button type="button" class="mf-bt" data-ir="faturar" data-filtro="orcamentos">Emitir notas</button>
            </li>
            <li class="is-risco">
              <span class="mf-fila-ico">${ico("alarm-clock")}</span>
              <div class="mf-fila-txt"><b>${TITULOS.length} títulos em atraso<span class="mf-tag is-risco">${R(vencido)}</span></b>
                <small>2 ainda sem nenhum aviso · 1 aviso de 3 dias antes sai hoje</small></div>
              <button type="button" class="mf-bt" data-ir="receber">Cobrar</button>
            </li>
            <li>
              <span class="mf-fila-ico">${ico("landmark")}</span>
              <div class="mf-fila-txt"><b>2 guias para lançar no Omie</b>
                <small>ISS vence quinta, dia 4 · DAS no dia 20</small></div>
              <button type="button" class="mf-bt" data-ir="pagar">Lançar</button>
            </li>
            <li>
              <span class="mf-fila-ico">${ico("file-x-2")}</span>
              <div class="mf-fila-txt"><b>1 nota com erro na emissão</b>
                <small>Brooklin Park · ORC-0380 · o Omie recusou o código de serviço</small></div>
              <button type="button" class="mf-bt" data-ir="notas" data-filtro="erro">Ver o erro</button>
            </li>
          </ul>
        </section>

        <div style="display:grid; gap:18px">
          <section class="mf-bloco">
            <div class="mf-bloco-cab"><h2>Entra nos próximos dias</h2></div>
            <ul class="mf-mini">
              ${A_VENCER.map((t) => `<li>
                <span class="mf-dia"><b>${t[2].slice(0, 2)}</b><small>dez</small></span>
                <span class="mf-quem"><b>${t[0]}</b><small>nota ${t[1]}</small></span>
                <span class="mf-val mf-num">${R(t[4])}</span></li>`).join("")}
            </ul>
            <div class="mf-bloco-pe"><button type="button" class="mf-bt is-leve is-sm" data-ir="receber" data-filtro="avencer">Ver tudo o que vai entrar ${ico("arrow-right")}</button></div>
          </section>
          <section class="mf-bloco">
            <div class="mf-bloco-cab"><h2>Recebido nos últimos dias</h2></div>
            <ul class="mf-mini">
              <li><span class="mf-dia"><b>28</b><small>nov</small></span><span class="mf-quem"><b>Edifício For You</b><small>nota 4512 · boleto Sicredi</small></span><span class="mf-val is-ok mf-num">+ ${R(1290)}</span></li>
              <li><span class="mf-dia"><b>27</b><small>nov</small></span><span class="mf-quem"><b>Air Club 990</b><small>nota 4506 · boleto Sicredi</small></span><span class="mf-val is-ok mf-num">+ ${R(1480)}</span></li>
              <li><span class="mf-dia"><b>27</b><small>nov</small></span><span class="mf-quem"><b>Maison Jardins</b><small>nota 4503 · boleto Bradesco</small></span><span class="mf-val is-ok mf-num">+ ${R(597.5)}</span></li>
            </ul>
          </section>
        </div>
      </div>`;
  }

  // ===== FATURAR =====
  function faturar() {
    const ehContr = st.faturarFiltro === "contratos";
    if (st.marcados === null) st.marcados = new Set(CONTRATOS.map((c) => c[1]).concat(COM_AVISO.filter((c) => !c[3]).map((c) => c[1])));
    const linhasContr = CONTRATOS.map(([p, n, v]) => `
      <tr><td class="mf-ck"><input type="checkbox" data-marca="${n}" ${st.marcados.has(n) ? "checked" : ""} aria-label="Faturar ${p}"></td>
        <td class="mf-cel-t"><b>${p}</b><small class="mf-mono">${n}</small></td>
        <td class="mf-esconde-cel">Preventiva mensal</td>
        <td class="mf-esconde-cel">Sicredi</td>
        <td class="mf-esconde-cel mf-num">10/12</td>
        <td class="mf-dir">${R(v)}</td></tr>`).join("");
    const linhasAviso = COM_AVISO.map(([p, n, v]) => `
      <tr><td class="mf-ck"><input type="checkbox" data-marca="${n}" ${st.marcados.has(n) ? "checked" : ""} aria-label="Faturar ${p}"></td>
        <td class="mf-cel-t"><b>${p}</b><small class="mf-mono">${n}</small>
          <span class="mf-sub-aviso">${ico("triangle-alert")}${AVISOS[n]}</span></td>
        <td class="mf-esconde-cel">Preventiva mensal</td>
        <td class="mf-esconde-cel">Sicredi</td>
        <td class="mf-esconde-cel mf-num">10/12</td>
        <td class="mf-dir">${R(v)}</td></tr>`).join("");
    const linhasFora = FORA.map(([p, n, v, m]) => `
      <tr class="is-fora"><td class="mf-ck"></td>
        <td class="mf-cel-t" colspan="4"><b>${p}</b><small class="mf-mono">${n}</small>
          <span class="mf-sub-aviso mf-sub-risco">${ico("circle-slash")}${m}</span></td>
        <td class="mf-dir">${R(v)}</td></tr>`).join("");

    const contr = `
      <div class="mf-passos">
        <div class="mf-passo"><span>Vão nesta leva</span><b class="mf-num">${naLeva()}</b><small class="mf-num">${R(valLeva())}</small></div>
        <div class="mf-passo is-at"><span>Pedem conferência</span><b>2</b><small>aviso na linha</small></div>
        <div class="mf-passo"><span>Fora do lote</span><b>${FORA.length}</b><small>motivo na linha</small></div>
        <div class="mf-passo"><span>Já faturados</span><b>0</b><small>de ${nContratos} esperados</small></div>
      </div>
      <div class="mf-alerta">${ico("info")}<div><b>Primeira vez pelo sistema:</b> fature um contrato só, confira a nota e o boleto no Omie, e depois mande o resto. A partir daqui ninguém fatura contrato pela tela do Omie.</div></div>
      <section class="mf-bloco">
        <div class="mf-ferr">
          ${pills()}
          <span class="mf-esp"></span>
          <label class="mf-procura">${ico("search")}<input placeholder="Prédio ou contrato"></label>
          <button type="button" class="mf-bt is-sm">${ico("download")}Lista do mês</button>
        </div>
        <table class="mf-tab">
          <thead><tr><th class="mf-ck"><input type="checkbox" checked aria-label="Marcar todos"></th><th>Prédio e contrato</th><th class="mf-esconde-cel">Serviço</th><th class="mf-esconde-cel">Conta</th><th class="mf-esconde-cel">Vencimento</th><th class="mf-dir">Valor</th></tr></thead>
          <tbody>
            <tr class="mf-grupo-cab"><td colspan="6">Pedem conferência (2)</td></tr>
            ${linhasAviso}
            <tr class="mf-grupo-cab"><td colspan="6">Prontos (${nContratos - 2 - FORA.length})</td></tr>
            ${linhasContr}
            <tr class="mf-mais"><td colspan="6">+ ${OCULTOS} contratos prontos, todos marcados · <button type="button" class="mf-bt is-leve is-sm" style="display:inline-flex">Mostrar</button></td></tr>
            <tr class="mf-grupo-cab"><td colspan="6">Fora do lote (${FORA.length})</td></tr>
            ${linhasFora}
          </tbody>
        </table>
      </section>`;

    const orc = `
      <div class="mf-alerta" style="background:#e9eff9;color:#22325c">${ico("info")}<div>Cada orçamento vira <b>uma nota</b>: só serviço sai NFS-e; com peça, sai DANFE com o serviço rateado nas peças. Clique na linha para abrir a página da nota (rascunho, impostos, parcelas e boleto).</div></div>
      <section class="mf-bloco">
        <div class="mf-ferr">${pills()}<span class="mf-esp"></span><label class="mf-procura">${ico("search")}<input placeholder="Prédio ou orçamento"></label></div>
        <table class="mf-tab">
          <thead><tr><th>Orçamento</th><th>Prédio e serviço</th><th class="mf-esconde-cel">Nota sugerida</th><th class="mf-esconde-cel">Aprovado</th><th class="mf-dir">Valor</th><th></th></tr></thead>
          <tbody>${APROVADOS.map((a) => `
            <tr><td class="mf-mono">${a[0]}</td>
              <td class="mf-cel-t"><b>${a[1]}</b><small>${a[2]}</small></td>
              <td class="mf-esconde-cel"><span class="mf-selo neutro">${a[4]}</span></td>
              <td class="mf-esconde-cel mf-num">${a[5]}</td>
              <td class="mf-dir">${R(a[3])}</td>
              <td class="mf-dir"><button type="button" class="mf-bt is-sm">Emitir</button></td></tr>`).join("")}
          </tbody>
        </table>
      </section>`;
    return ehContr ? contr : orc;
  }
  function pills() {
    return `<div class="mf-pills">
      <button type="button" data-ff="contratos" class="${st.faturarFiltro === "contratos" ? "is-on" : ""}">Contratos do mês <i>${nContratos}</i></button>
      <button type="button" data-ff="orcamentos" class="${st.faturarFiltro === "orcamentos" ? "is-on" : ""}">Orçamentos aprovados <i>${APROVADOS.length}</i></button>
    </div>`;
  }
  function rodapeFaturar() {
    const el = $("#mfRodape");
    if (st.aba !== "faturar" || st.faturarFiltro !== "contratos") { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `
      <div class="mf-rodape-tot"><b class="mf-num">${naLeva()} contratos · ${R(valLeva())}</b><small>Notas de dezembro, vencimento dia 10, boleto junto</small></div>
      <span class="mf-esp"></span>
      <select class="mf-select" aria-label="Banco do boleto"><option>Boleto pelo Sicredi</option><option>Boleto pelo Bradesco</option></select>
      <button type="button" class="mf-bt is-pri">${ico("send")}Faturar ${naLeva()}</button>`;
    lucide.createIcons({ root: el });
  }

  // ===== NOTAS =====
  function notas() {
    const f = st.notasFiltro;
    const lista = NOTAS.filter((n) => f === "todas" || (f === "erro" ? n[7] === "erro" : n[2] === f));
    const sit = { pago: ["Paga", "ok"], aberto: ["Em aberto", "azul"], vencido: ["Vencida", "risco"], erro: ["Erro na emissão", "risco"] };
    const cont = (k) => NOTAS.filter((n) => (k === "erro" ? n[7] === "erro" : n[2] === k)).length;
    return `
      <section class="mf-bloco">
        <div class="mf-ferr">
          <div class="mf-pills">
            <button type="button" data-nf="todas" class="${f === "todas" ? "is-on" : ""}">Todas <i>${NOTAS.length}</i></button>
            <button type="button" data-nf="contrato" class="${f === "contrato" ? "is-on" : ""}">De contrato <i>${cont("contrato")}</i></button>
            <button type="button" data-nf="orcamento" class="${f === "orcamento" ? "is-on" : ""}">De orçamento <i>${cont("orcamento")}</i></button>
            <button type="button" data-nf="erro" class="${f === "erro" ? "is-on" : ""}">Com erro <i>${cont("erro")}</i></button>
          </div>
          <span class="mf-esp"></span>
          <label class="mf-procura">${ico("search")}<input placeholder="Número, prédio, contrato ou orçamento"></label>
          <button type="button" class="mf-bt is-sm">${ico("download")}Exportar</button>
        </div>
        <table class="mf-tab">
          <thead><tr><th>Nota</th><th>Prédio</th><th class="mf-esconde-cel">Origem</th><th class="mf-esconde-cel">Emitida</th><th>Situação</th><th class="mf-dir">Valor</th></tr></thead>
          <tbody>${lista.map((n) => `
            <tr><td class="mf-cel-t"><b class="mf-mono">${n[0]}</b><small>${n[1]}</small></td>
              <td class="mf-cel-t"><b>${n[3]}</b>${n[7] === "erro" ? `<span class="mf-sub-aviso mf-sub-risco">${ico("circle-alert")}O Omie recusou o código de serviço 7.02</span>` : ""}</td>
              <td class="mf-esconde-cel"><span class="mf-origem">${ico(n[2] === "contrato" ? "file-signature" : "file-text")}${n[2] === "contrato" ? "Contrato" : "Orçamento"} <span class="mf-mono">${n[4]}</span></span></td>
              <td class="mf-esconde-cel mf-num">${n[5]}</td>
              <td><span class="mf-selo ${sit[n[7]][1]}">${sit[n[7]][0]}</span></td>
              <td class="mf-dir">${R(n[6])}</td></tr>`).join("")}
          </tbody>
        </table>
      </section>`;
  }

  // ===== A RECEBER =====
  function receber() {
    const f = st.receberFiltro;
    const lista = f === "vencidos" ? TITULOS : f === "avencer" ? A_VENCER : TITULOS.concat(A_VENCER);
    const t = lista[Math.min(st.sel, lista.length - 1)];
    const quando = (d) => (d < 0 ? `<span class="mf-selo risco">há ${-d} dias</span>` : `<span class="mf-selo azul">em ${d} dias</span>`);
    return `
      <section class="mf-bloco">
        <div class="mf-ferr">
          <div class="mf-pills">
            <button type="button" data-rf="vencidos" class="${f === "vencidos" ? "is-on" : ""}">Vencidos <i>${TITULOS.length}</i></button>
            <button type="button" data-rf="avencer" class="${f === "avencer" ? "is-on" : ""}">A vencer <i>${A_VENCER.length}</i></button>
            <button type="button" data-rf="todos" class="${f === "todos" ? "is-on" : ""}">Todos em aberto <i>${TITULOS.length + A_VENCER.length}</i></button>
          </div>
          <span class="mf-esp"></span>
          <label class="mf-procura">${ico("search")}<input placeholder="Prédio, nota ou e-mail"></label>
          <button type="button" class="mf-bt is-sm">${ico("sliders-horizontal")}Regras dos avisos</button>
        </div>
        <div class="mf-ld">
          <div>
            <table class="mf-tab">
              <thead><tr><th>Prédio</th><th class="mf-esconde-cel">Vencimento</th><th>Situação</th><th class="mf-esconde-cel">Último aviso</th><th class="mf-dir">Valor</th></tr></thead>
              <tbody>${lista.map((x, i) => `
                <tr data-sel="${i}" class="${x === t ? "is-sel" : ""}"><td class="mf-cel-t"><b>${x[0]}</b><small>nota ${x[1]}</small></td>
                  <td class="mf-esconde-cel mf-num">${x[2]}</td>
                  <td>${quando(x[3])}</td>
                  <td class="mf-esconde-cel" style="color:var(--tinta-2);font-size:12.5px">${x[5] || "—"}</td>
                  <td class="mf-dir">${R(x[4])}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
          <aside class="mf-det">
            <h3>${t[0]}</h3>
            <p class="mf-det-sub">Nota ${t[1]} · NFS-e · preventiva de novembro</p>
            <dl>
              <dt>Valor</dt><dd class="mf-num">${R(t[4])}</dd>
              <dt>Vencimento</dt><dd class="mf-num">${t[2]}/2026</dd>
              <dt>Situação</dt><dd>${quando(t[3])}</dd>
              <dt>Boleto</dt><dd>Sicredi · nosso nº 2611048</dd>
              <dt>Cobrança para</dt><dd>${t[6] || "síndico e administradora"}</dd>
            </dl>
            <div class="mf-acoes">
              <button type="button" class="mf-bt is-pri">${ico("mail")}Enviar aviso de cobrança</button>
              <button type="button" class="mf-bt">${ico("file-down")}Segunda via do boleto</button>
              <button type="button" class="mf-bt is-leve">${ico("building-2")}Abrir a ficha do prédio</button>
            </div>
            <h4>Histórico</h4>
            <ul class="mf-hist">
              <li class="is-ok">Nota emitida e boleto gerado<small>03/11 · pelo faturamento dos contratos</small></li>
              <li class="is-ok">Aviso de 3 dias antes<small>07/11 · e-mail aberto</small></li>
              <li>${t[5] || "Nenhum aviso depois do vencimento"}<small>${t[3] < 0 ? "o próximo aviso automático sai com 10 dias de atraso" : ""}</small></li>
            </ul>
          </aside>
        </div>
      </section>`;
  }

  // ===== A PAGAR =====
  function pagar() {
    const f = st.pagarFiltro;
    const lista = GUIAS.filter((g) => f === "todas" || g[5] === f);
    const sit = { lancar: ["A lançar", "at"], omie: ["No Omie", "azul"], paga: ["Paga", "ok"] };
    const cont = (k) => GUIAS.filter((g) => g[5] === k).length;
    return `
      <section class="mf-bloco">
        <div class="mf-ferr">
          <div class="mf-pills">
            <button type="button" data-pf="lancar" class="${f === "lancar" ? "is-on" : ""}">A lançar <i>${cont("lancar")}</i></button>
            <button type="button" data-pf="omie" class="${f === "omie" ? "is-on" : ""}">No Omie, a pagar <i>${cont("omie")}</i></button>
            <button type="button" data-pf="paga" class="${f === "paga" ? "is-on" : ""}">Pagas <i>${cont("paga")}</i></button>
            <button type="button" data-pf="todas" class="${f === "todas" ? "is-on" : ""}">Todas <i>${GUIAS.length}</i></button>
          </div>
          <span class="mf-esp"></span>
          <button type="button" class="mf-bt is-sm">${ico("download")}Exportar</button>
        </div>
        <div class="mf-solta">${ico("file-up")}<div><b>Arraste aqui os PDFs das guias</b> que o contador publicou no Onvio, ou <button type="button" class="mf-bt is-leve is-sm" style="display:inline-flex">escolha os arquivos</button></div></div>
        <table class="mf-tab">
          <thead><tr><th>Guia</th><th class="mf-esconde-cel">Competência</th><th>Vencimento</th><th>Situação</th><th class="mf-dir">Valor</th><th></th></tr></thead>
          <tbody>${lista.map((g) => `
            <tr><td class="mf-cel-t"><b>${g[0]}</b><small>${g[1]}</small></td>
              <td class="mf-esconde-cel mf-num">${g[2]}</td>
              <td class="mf-num">${g[3]}</td>
              <td><span class="mf-selo ${sit[g[5]][1]}">${sit[g[5]][0]}</span></td>
              <td class="mf-dir">${R(g[4])}</td>
              <td class="mf-dir">${g[5] === "lancar" ? `<button type="button" class="mf-bt is-sm">Lançar no Omie</button>` : ""}</td></tr>`).join("")}
          </tbody>
        </table>
      </section>`;
  }

  const NOTA_MAQ = {
    geral: "<b>Visão geral</b> troca a faixa de hoje (que mistura R$, contagem e o \"Pede ação\") por quatro valores em reais, e transforma o \"Pede ação\" numa fila com um botão em cada linha. No dia do faturamento, faturar os contratos é a primeira linha, em amarelo, com o botão principal.",
    faturar: "<b>Faturar</b> é o lote de hoje virado página (não janela), junto com os orçamentos aprovados sem nota. As travas contra nota em dobro continuam as mesmas; o total e o banco ficam fixos no rodapé, e só o botão \"Faturar N\" chama o Omie, depois da confirmação.",
    notas: "<b>Notas</b> mostra todas as notas do mês, de contrato e de orçamento. Hoje a lista só tem as de orçamento e diz \"Nenhuma nota emitida\" num mês com 77 notas de contrato.",
    receber: "<b>A receber</b> junta o Em atraso e os Avisos de hoje: é o mesmo título, visto como cobrança. O aviso vira um botão no detalhe, e as regras dos avisos ficam num botão no topo.",
    pagar: "<b>A pagar</b> é a aba Guias com outro nome, pronta para receber outras contas no futuro.",
  };

  // ===== desenhar =====
  function desenhar() {
    const corpo = { geral, faturar, notas, receber, pagar }[st.aba]();
    $("#mf").innerHTML = cab() + corpo + `<p class="mf-nota-maq">${NOTA_MAQ[st.aba]}</p>`;
    lucide.createIcons();
    rodapeFaturar();
  }

  document.addEventListener("click", (e) => {
    let el;
    if ((el = e.target.closest("[data-aba]"))) { st.aba = el.dataset.aba; st.sel = 0; desenhar(); scrollTo(0, 0); return; }
    if ((el = e.target.closest("[data-ir]"))) {
      st.aba = el.dataset.ir;
      const f = el.dataset.filtro;
      if (f && st.aba === "faturar") st.faturarFiltro = f;
      if (f && st.aba === "notas") st.notasFiltro = f;
      if (f && st.aba === "receber") st.receberFiltro = f;
      st.sel = 0; desenhar(); scrollTo(0, 0); return;
    }
    if ((el = e.target.closest("[data-mes]"))) { st.mes = Math.max(0, Math.min(11, st.mes + Number(el.dataset.mes))); desenhar(); return; }
    if ((el = e.target.closest("[data-ff]"))) { st.faturarFiltro = el.dataset.ff; desenhar(); return; }
    if ((el = e.target.closest("[data-nf]"))) { st.notasFiltro = el.dataset.nf; desenhar(); return; }
    if ((el = e.target.closest("[data-rf]"))) { st.receberFiltro = el.dataset.rf; st.sel = 0; desenhar(); return; }
    if ((el = e.target.closest("[data-pf]"))) { st.pagarFiltro = el.dataset.pf; desenhar(); return; }
    if ((el = e.target.closest("tr[data-sel]"))) { st.sel = Number(el.dataset.sel); desenhar(); return; }
  });
  document.addEventListener("change", (e) => {
    const n = e.target.dataset && e.target.dataset.marca;
    if (!n) return;
    if (e.target.checked) st.marcados.add(n); else st.marcados.delete(n);
    desenhar();
  });

  desenhar();
})();
