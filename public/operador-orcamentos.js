// operador-orcamentos.js — Aprovados (/operador/painel/orcamentos).
//
// A tela do operador para os orçamentos JÁ APROVADOS: o que foi autorizado,
// em qual prédio. Fluxo do módulo em docs/modulos/painel-operador.md.
//
// ⚠️ NÃO importa nada de `admin.js` nem de `operador.js`. É a mesma regra do
// painel do turno, e o motivo é o mesmo: foi compartilhando helper que o
// painel do cliente virou refém do admin até 13/08/2026. Os quatro helpers
// abaixo são cópia deliberada, não descuido.
//
// ⚠️ E NÃO EXISTE VALOR AQUI. Não é que a tela esconda o preço — o endpoint
// não devolve. Se um dia alguém precisar do valor nesta tela, a mudança é no
// backend e é uma decisão do Pedro, não um `display:none`.

/* ── Sessão ──────────────────────────────────────────────────────────── */
function getToken() { return localStorage.getItem("token"); }
function authHeaders() {
  const t = getToken();
  return t ? { Authorization: "Bearer " + t } : {};
}
if (!getToken()) window.location.href = "/login";

// 401 desloga; 403 NÃO — tratar os dois igual produz o loop silencioso que
// derrubou o painel do cliente em 30/07/2026.
(function _redirectSessaoExpirada() {
  const nativo = window.fetch.bind(window);
  let indo = false;
  window.fetch = async function (input, init) {
    const r = await nativo(input, init);
    if (r.status === 401 && init?.headers?.Authorization && !indo) {
      indo = true;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("userRole");
      window.location.href = "/login?motivo=expirado";
    }
    return r;
  };
})();

// Resposta em HTML (413, 404, 502 do proxy) estoura `Unexpected token '<'` no
// `.json()` e esconde o erro real. Ver CLAUDE.md.
async function lerJson(resp, contexto) {
  const txt = await resp.text();
  try { return txt ? JSON.parse(txt) : {}; }
  catch {
    console.error(`[${contexto}] resposta não-JSON (${resp.status}):`, txt.slice(0, 300));
    return { error: `O servidor respondeu ${resp.status} em vez de dados.` };
  }
}

function escapar(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ── Vocabulário ─────────────────────────────────────────────────────── */

// ⚠️ Os rótulos são os MESMOS do admin e do PDF. Um orçamento de limpeza que
// aparece como "Limpeza de reservatório" no documento assinado e como outra
// coisa aqui obriga o operador a traduzir no telefone.
const TIPO_ROT = {
  pecas: "Peças e serviços",
  limpeza_reservatorio: "Limpeza de reservatório",
  dedetizacao: "Dedetização",
  limpeza_dedetizacao: "Limpeza e dedetização",
};

// Data curta, como a barra do turno: o operador lê hora o dia inteiro e a
// data por extenso rouba a linha.
function dia(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ⚠️ TRÊS DATAS, NESTA ORDEM, e isso é dado de produção e não paranoia: dos
// aprovados no banco, a maioria tem `aprovado_em` NULO — a coluna só passou a
// ser preenchida quando a resposta pelo painel do cliente entrou (074).
// Ordenar ou exibir só por ela deixaria a maior parte da tela sem data.
function quando(o) {
  return dia(o.aprovado_em) || dia(o.respondido_em) || dia(o.criado_em);
}

/* ── A tela ──────────────────────────────────────────────────────────── */
let DADOS = [];

// ⚠️ O QUE JÁ FOI FEITO SAI DA LISTA (31/08, decisão do Pedro: "se não vai
// ficar pra sempre e vai ficar tudo poluído"). Ele está certo — a tela
// responde "o que a gente pode executar aqui", e um orçamento executado não
// responde mais nada. Sem isso a lista vira um cemitério que o operador
// aprende a ignorar, que é o começo de não ler a tela.
//
// ⚠️ MAS NÃO SOME PARA SEMPRE, e essa é a parte que não pode ser cortada:
// a marcação é de UM CLIQUE e sem confirmação. Se o que sai não tem volta, o
// erro de clique só se conserta no banco. São duas saídas, e as duas moram
// nesta tela:
//   1. a faixa que aparece na hora, com "Desfazer" dentro dela;
//   2. a linha "N já feitos · mostrar" no fim da lista, que é permanente.
let VER_FEITOS = false;

async function carregar() {
  const r = await fetch("/operador/orcamentos", { headers: authHeaders() });
  const d = await lerJson(r, "Orçamentos aprovados");
  if (!r.ok) throw new Error(d.error || "Erro ao carregar os orçamentos");
  DADOS = Array.isArray(d) ? d : [];
  APROV_OK = true;
  render();
}

/* ══════════════════════════════════════════════════════════════════
   A PLACA DO ORÇAMENTO — registro de LEITURA, não de operação (31/08/2026)

   ⚠️ ESTA TELA SAIU DO REGISTRO DA FILA, e a decisão é do Pedro. Ele pôs
   lado a lado o print da lista de orçamentos do painel do CLIENTE
   (`/cliente/painel/orcamentos`) e esta, e a diferença de acabamento era
   gritante. Medido antes: a tela inteira vivia numa faixa de 12 a 17px, o
   maior tipo dela era o nome do prédio, e não havia UMA superfície clara —
   marinho sobre marinho sobre marinho, num painel de 7 itens que não tem a
   densidade da fila para justificar isso.

   A gramática agora é a daquele print, elemento por elemento:

     manchete branca com UMA palavra em âmbar   →  o "aguardam" de lá
     lede em --sobre-2, duas linhas curtas      →  idem
     placa CLARA (--chapa) por orçamento        →  o cartão de lá
     a leitura grande dentro da placa           →  o "R$ 2.332,00" de lá
     selo preenchido só quando pede ação        →  o "AGUARDANDO VOCÊ" de lá
     ação em âmbar cheio sobre a placa clara    →  o "Aprovar orçamento"

   ⚠️ E POR QUE ISSO NÃO QUEBRA "A REGRA DA SUPERFÍCIE" do DESIGN.md
   ("placa clara é o que ABRE POR CIMA"). A regra existe para impedir uma
   COLUNA clara permanente ao lado de conteúdo escuro — duas metades que
   competem, e nenhuma vence. Aqui não há lado a lado: a placa clara É o
   conteúdo da tela, com o marinho de campo em volta, que é exatamente o
   arranjo do painel do cliente e da landing. O que continua marinho é a
   fila do turno, que é tabela.

   ⚠️ SOBRE A PLACA CLARA O ÂMBAR NUNCA É TEXTO (Regra do Amarelo Cego,
   ~2:1). Ele entra só como PREENCHIMENTO com tinta marinho por cima — o
   botão e o selo. A palavra âmbar da manchete vive no campo marinho, acima
   das placas, que é onde o print de referência a põe também. */

/* ⚠️ A HIERARQUIA ESTAVA INVERTIDA (31/08, apontado pelo Pedro: "a
   visualização do orçamento em si não está tão boa do jeito que você está
   mostrando as informações").

   O que a placa mostrava como LEITURA GRANDE era "Peças e serviços" — rótulo
   de categoria do banco, que não informa nada — enquanto o texto mais útil
   da tela ficava no fim, em itálico cinza:

     "Bomba 3 — recalque. Faz barulho alto e desarma o disjuntor depois de
      10 minutos."

   Essa frase diz o EQUIPAMENTO, o DEFEITO e o SINTOMA. É por ela que o
   operador entende o serviço e é o que ele repete ao telefone. Estava
   tratada como nota de rodapé.

   A ordem agora é a da pergunta que a tela responde:

     1. o que foi diagnosticado  → a constatação, na leitura grande
     2. o que foi autorizado     → os itens, sob a etiqueta ITENS
     3. quando e por quem        → o rodapé

   ⚠️ SEM CONSTATAÇÃO, a leitura grande volta a ser o serviço: em orçamento
   por cláusula o próprio tipo informa ("Limpeza de reservatório"), e em
   orçamento de peças com uma linha só a peça É o serviço. O genérico "Peças
   e serviços" só aparece quando não há nem constatação nem uma peça única —
   ou seja, quando não existe frase melhor no banco. */

// Os ITENS aprovados. Em orçamento por cláusula não há lista: quem responde
// é o tipo, e ele já está no título.
//
// ⚠️ A LISTA APARECE MESMO COM UMA LINHA SÓ quando a constatação ocupou o
// título. Antes ela sumia abaixo de dois itens porque a peça virava o
// título; com o diagnóstico em cima, esconder a única peça aprovada
// esconderia justamente o que foi autorizado.
function itens(o) {
  const linhas = Array.isArray(o.linhas) ? o.linhas : [];
  if (o.tipo && o.tipo !== "pecas") return "";
  if (!linhas.length) return "";
  // Com a peça única no título, não repetir embaixo.
  if (linhas.length === 1 && !o.constatacao) return "";
  // ⚠️ A quantidade aparece só quando é MAIOR QUE UM. "1× Selo mecânico" põe
  // um número na frente de toda linha para não informar nada, e numa lista
  // inteira isso vira uma coluna de "1×" que o olho tem de pular.
  return `<div class="orc-aprov">
    <span class="orc-aprov-rot">Itens</span>
    <ul class="orc-itens">${linhas.map((l) => `
      <li>${l.quantidade > 1 ? `<b>${escapar(l.quantidade)}×</b> ` : ""}${escapar(l.descricao || "—")}</li>`).join("")}</ul>
  </div>`;
}

// A LEITURA GRANDE da placa. Ver o bloco acima para a ordem e o porquê.
function titulo(o) {
  if (o.constatacao) return o.constatacao;
  if (o.tipo && o.tipo !== "pecas") return TIPO_ROT[o.tipo] || o.tipo;
  const linhas = Array.isArray(o.linhas) ? o.linhas : [];
  if (linhas.length === 1) return linhas[0].descricao || TIPO_ROT.pecas;
  return TIPO_ROT.pecas;
}

/* ── O chamado que executa o orçamento ───────────────────────
   Migration 079: `chamados.orcamento_id`. O `GET /operador/orcamentos`
   devolve o chamado mais recente de cada orçamento, quando existe. */
const ABERTO = new Set(["aberto", "em_atendimento"]);

// O estado do orçamento diante da execução. QUATRO, e cada um pede uma placa
// diferente — é o que decide se há botão e o que o selo diz.
//
// ⚠️ "MARCADO À MÃO" VEM PRIMEIRO, antes de olhar chamado. Alguém disse, com
// nome e hora, que o serviço foi feito; isso é afirmação de gente e ganha de
// qualquer dedução a partir do estado de um chamado. O caso concreto: o
// operador marca como feito e, semanas depois, abre um chamado novo do mesmo
// orçamento porque o serviço voltou — com a ordem invertida, a placa
// esqueceria que a primeira execução aconteceu.
function execucao(o) {
  if (o.executado_em) {
    return { chave: "marcado", quando: dia(o.executado_em), quem: o.executado_por_nome };
  }
  if (!o.chamado_id) return { chave: "livre" };
  if (ABERTO.has(o.chamado_status)) return { chave: "andando", id: o.chamado_id };
  // ⚠️ CANCELADO VOLTA PRA "LIVRE" (04/09/2026, migration 083). O chamado
  // cancelado não é aberto nem fechado, e sem esta linha ele caía no `feito`
  // lá embaixo: o orçamento sumia da lista como executado exatamente porque o
  // serviço deixou de ser feito. Volta como `livre` — de propósito, e não como
  // uma chave nova: as ações que o operador precisa aqui ("Abrir chamado",
  // "Já foi feito") são as mesmas do orçamento que nunca teve chamado. Só o
  // selo muda, para ele saber que já houve um e o que houve com ele.
  if (o.chamado_status === "cancelado") {
    return { chave: "livre", cancelado: true, id: o.chamado_id };
  }
  // ⚠️ A O.S. VEM ANTES DO CHAMADO NA HORA DE DIZER O QUE ACONTECEU
  // (03/09/2026). O chamado fechado é consequência: finalizar a O.S. fecha o
  // chamado sozinho (ordens-servico.routes.js). Dizer "chamado #73 fechado"
  // para um serviço com O.S. assinada no prédio é contar o detalhe interno e
  // esconder o documento — e é o documento que o operador cita ao telefone.
  if (o.exec_os_finalizada_em) {
    return { chave: "executado", id: o.chamado_id,
             os: o.exec_os_numero, osId: o.exec_os_id, quando: dia(o.exec_os_finalizada_em) };
  }
  return { chave: "feito", id: o.chamado_id };
}

/* ⚠️ O QUE ESTÁ FEITO SAI DA LISTA — E "FEITO" NÃO É SÓ O CLIQUE (03/09/2026).
   Até aqui `render()` separava por `executado_em` e mais nada: um orçamento
   cujo técnico já foi, fez e fechou a O.S. continuava na lista principal e na
   manchete, pedindo execução. A placa já dizia "Chamado #73 fechado" ao lado —
   a tela sabia e a conta não usava.

   Relato do Pedro (03/09): *"um técnico foi ao condomínio fez o serviço,
   tínhamos a O.S. no sistema porém estava lá em aprovados como se o serviço
   ainda estivesse em aberto"*.

   São três formas de estar feito, e nenhuma vale mais que a outra aqui:
   alguém marcou à mão, a O.S. foi finalizada, ou o chamado que executava
   fechou.

   ⚠️ O CANCELADO NÃO ESTÁ AQUI, E É O PONTO (04/09/2026). Até a migration 083
   o chamado só tinha três status e este comentário dizia que "cancelado" não
   existia. Agora existe — e ele é a única saída da fila que NÃO é estar feito:
   fechado é serviço encerrado, cancelado é serviço desistido. `execucao()`
   devolve `livre` para ele, então o orçamento volta a pedir execução. */
const FEITO = new Set(["marcado", "executado", "feito"]);
function estaFeito(o) { return FEITO.has(execucao(o).chave); }

// O texto do serviço em UMA linha, para o título do chamado e o cabeçalho do
// diálogo. Diferente de `titulo()`: aqui o operador precisa saber que há mais
// de uma peça, porque é o que ele vai mandar o técnico fazer.
function servicoTxt(o) {
  if (o.tipo && o.tipo !== "pecas") return TIPO_ROT[o.tipo] || o.tipo;
  const linhas = Array.isArray(o.linhas) ? o.linhas : [];
  if (!linhas.length) return TIPO_ROT.pecas;
  const p = linhas[0].descricao || TIPO_ROT.pecas;
  return linhas.length > 1 ? `${p} e mais ${linhas.length - 1}` : p;
}

// A linha de rodapé da placa — o "1 item · enviado em 26/08/2026" do print,
// com o que esta tela tem a mais: quem assumiu a decisão e a O.S. de origem.
// ⚠️ Uma FRASE, não uma pilha de metadados: era uma coluna de quatro linhas
// em mono à direita, e ela mandava na altura de toda a linha.
function rodape(o) {
  const linhas = Array.isArray(o.linhas) ? o.linhas : [];
  const partes = [];
  // ⚠️ "itens", não "items". O plural saía em inglês desde que esta linha
  // nasceu — `item` + `s`. Ninguém lê "2 items" e entende outra coisa, mas
  // é a tela de um produto em português e o erro estava em toda placa.
  if (linhas.length) partes.push(`${linhas.length} ${linhas.length > 1 ? "itens" : "item"}`);
  const q = quando(o);
  if (q) partes.push(`aprovado em ${q}`);
  if (o.aprovado_por_nome) {
    partes.push(`por ${o.aprovado_por_nome}${
      o.respondido_cargo ? ` · ${o.respondido_cargo}` : ""}`);
  }
  // ⚠️ "PEDIDO NA", e não "O.S. XXX" seco (03/09/2026). Esta é a O.S. de
  // ORIGEM — aquela em que o técnico marcou "precisa de orçamento". Desde que
  // o selo passou a nomear a O.S. que EXECUTOU, um rodapé dizendo só "O.S.
  // OS-2026-0038" ao lado de "Executado · O.S. OS-2026-0051" põe dois números
  // de O.S. na mesma placa sem dizer qual é qual.
  // ⚠️ UMA O.S. POR PLACA, e quando existem as duas quem fica é a que
  // EXECUTOU. Com as duas juntas o rodapé quebrava em duas linhas — visto no
  // screenshot da prévia (03/09/2026) — e pedia que o operador distinguisse
  // "pedido na OS-2026-0031" de "executado na OS-2026-0051" numa frase corrida.
  // A de origem responde "de onde veio este orçamento", pergunta que já não se
  // faz depois do serviço pronto; ela continua no sistema, na ficha do
  // orçamento. A de execução é o documento que se cita ao telefone, e é a que
  // o botão ao lado abre.
  const execOs = o.exec_os_finalizada_em && o.exec_os_numero;
  if (execOs) partes.push(`executado na O.S. ${o.exec_os_numero}`);
  else if (o.os_numero) partes.push(`pedido na O.S. ${o.os_numero}`);
  // Quem marcou como feito entra na MESMA frase, no fim: é o dado mais
  // recente da linha do tempo do orçamento, e o operador que abre a tela
  // amanhã precisa saber que foi alguém que disse, não o sistema que deduziu.
  if (o.executado_em && o.executado_por_nome) {
    partes.push(`marcado como feito por ${o.executado_por_nome}`);
  }
  return escapar(partes.join(" · "));
}

// UMA PLACA CLARA por orçamento — o cartão do print de referência.
//
// ⚠️ A PLACA NÃO É UM `<button>`, e isto é uma correção sobre o mesmo dia.
// A linha inteira virou botão de manhã; à tarde a placa ganhou a ação em
// âmbar cheio dentro dela, e botão dentro de botão é HTML inválido — o
// navegador desmonta a árvore. Não é perda: um botão âmbar escrito
// "Abrir chamado" é MAIS claro para quem tem pouca familiaridade do que uma
// área grande que reage ao clique sem dizer onde começa.
function placa(o) {
  const ex = execucao(o);
  const t = titulo(o);

  // O selo de estado. Regra do Selo: preenchido pede ação, de fio em
  // repouso — e sobre placa clara o preenchimento usa o token CRU
  // (`--amarelo`) com tinta marinho por cima, nunca o semântico, que ali
  // vira tinta escura e daria escuro sobre escuro.
  const selo = ex.chave === "marcado"
    ? `<span class="orc-selo" data-e="marcado">Feito${ex.quando ? " em " + escapar(ex.quando) : ""}</span>`
    : ex.chave === "andando"
      ? `<span class="orc-selo" data-e="andando">Chamado #${ex.id} aberto</span>`
      // ⚠️ O SELO NÃO CARREGA O NÚMERO DA O.S. Ele carregava, e media 379px
    // contra os 175-184 dos irmãos — mais de um terço da largura da placa,
    // em mono e caixa alta, roubando a linha do número do orçamento. Medido
    // no screenshot da prévia (03/09/2026). O selo diz o ESTADO e o QUANDO,
    // que é a gramática dos outros quatro; o NÚMERO desceu para o rodapé, ao
    // lado do botão que o abre — que é onde ele é acionável.
    : ex.chave === "executado"
      ? `<span class="orc-selo" data-e="feito">Executado${
          ex.quando ? " · " + escapar(ex.quando) : ""}</span>`
    : ex.chave === "feito"
        ? `<span class="orc-selo" data-e="feito">Chamado #${ex.id} fechado</span>`
        : ex.cancelado
          ? `<span class="orc-selo" data-e="livre">Chamado #${ex.id} cancelado</span>`
          : `<span class="orc-selo" data-e="livre">Pode executar</span>`;

  // As ações de cada estado:
  //
  //   livre    → abrir chamado (âmbar) + "Já foi feito" (link)
  //   andando  → NENHUMA. Não há segundo chamado para abrir, e um botão que
  //              não faz nada é pior que nenhum botão. Quem encerra é o
  //              chamado, na fila do turno — dois lugares para dizer a mesma
  //              coisa é o começo de dois estados divergentes.
  //   feito    → abrir de novo, de fio: o serviço pode voltar, mas não é o
  //              que a tela está pedindo.
  //   marcado  → só "Desfazer".
  //
  // ⚠️ "JÁ FOI FEITO" SÓ APARECE NO ESTADO LIVRE. Com chamado aberto, quem
  // conclui é o chamado; oferecer os dois caminhos criaria duas verdades
  // sobre o mesmo serviço.
  // ⚠️ A O.S. DE ORIGEM TAMBÉM ABRE (04/09/2026), e até aqui não abria. O
  // botão "Ver O.S." só existia no estado `executado`, que depende da O.S.
  // achada PELO CHAMADO (`ordens_servico.chamado_id`) — e a maioria dos
  // orçamentos aprovados não tem chamado nenhum: o técnico já estava no
  // prédio, abriu a O.S., pediu o orçamento ali e depois alguém marcou
  // "Já foi feito". Nesses o rodapé escrevia "pedido na O.S. OS-2026-0023" e
  // não havia como abrir o documento.
  //
  // Relato do Pedro: *"o OR 204 tem O.S. vinculada, acredito q era pra dar
  // para ver a O.S."*. Em produção: `os_id=21` (OS-2026-0023, finalizada, com
  // PDF), zero chamados, `executado_em` preenchido — estado `marcado`, cuja
  // única ação era "Desfazer".
  //
  // ⚠️ A REGRA DE UMA O.S. POR PLACA CONTINUA VALENDO. Quando existem as duas
  // quem aparece — no rodapé e neste botão — é a que EXECUTOU; a de origem só
  // entra quando é a única, e é por isso que a condição olha `ex.osId` antes.
  // Isto NÃO põe dois números de O.S. na mesma placa.
  //
  // ⚠️ O `andando` continua sem ação nenhuma, por decisão registrada logo
  // acima — não abri exceção nele.
  const osOrig = !ex.osId && o.os_id && o.os_numero
    ? `<button type="button" class="orc-veros" data-acao="ver-os" data-id="${o.os_id}"
         title="Abrir a O.S. ${escapar(o.os_numero)} em PDF">Ver O.S.</button>`
    : "";

  const acao =
    ex.chave === "marcado"
      ? `${osOrig}
         <button type="button" class="orc-desfaz" data-acao="desfazer-feito" data-id="${o.id}">Desfazer</button>`
    : ex.chave === "andando" ? ""
    : ex.chave === "executado"
      ? `<button type="button" class="orc-veros" data-acao="ver-os" data-id="${ex.osId}"
           title="Abrir a O.S. ${escapar(ex.os || "")} em PDF">Ver O.S.</button>
         <button type="button" class="btn btn-fio" data-acao="chamado" data-id="${o.id}">Abrir de novo</button>`
    : ex.chave === "feito"
      ? `${osOrig}
         <button type="button" class="btn btn-fio" data-acao="chamado" data-id="${o.id}">Abrir de novo</button>`
      : `${osOrig}
         <button type="button" class="orc-jafoi" data-acao="feito" data-id="${o.id}">Já foi feito</button>
         <button type="button" class="btn" data-acao="chamado" data-id="${o.id}">Abrir chamado</button>`;

  return `
  <article class="orc" data-e="${ex.chave}">
    <div class="orc-cab">
      <span class="orc-num">${escapar(o.numero || ("#" + o.id))}</span>
      ${selo}
    </div>
    <h3 class="orc-t">${escapar(t)}</h3>
    ${itens(o)}
    <div class="orc-pe">
      <span class="orc-meta">${rodape(o)}</span>
      ${acao}
    </div>
  </article>`;
}

// ⚠️ AGRUPADO POR PRÉDIO, e isso não é organização: é a pergunta que a tela
// responde. O operador é cobrado por prédio ao telefone — "o que foi aprovado
// no Bosque Verde?" —, nunca por número de orçamento. Numa lista plana, dois
// orçamentos do mesmo prédio escreviam o nome dele duas vezes seguidas.
//
// A ordem dos grupos é a do orçamento mais recente de cada prédio — a
// resposta chega ordenada por data, então basta preservar a ordem de chegada.
function agrupar(lista) {
  const grupos = new Map();
  for (const o of lista) {
    const chave = o.condominio_nome || "—";
    if (!grupos.has(chave)) {
      grupos.set(chave, { nome: chave, bairro: o.bairro, cidade: o.cidade, itens: [] });
    }
    grupos.get(chave).itens.push(o);
  }
  return [...grupos.values()];
}

// O prédio é CABEÇALHO no campo marinho, acima das placas — nunca título de
// cartão. É a mesma relação do print: o texto vive no escuro, o que se lê
// vive no claro.
function grupo(g) {
  const onde = [g.bairro, g.cidade].filter(Boolean).map(escapar).join(" · ");
  return `
  <section class="orc-grupo">
    <div class="orc-predio-cab">
      <h2 class="orc-predio">${escapar(g.nome)}</h2>
      ${onde ? `<span class="orc-onde">${onde}</span>` : ""}
    </div>
    ${g.itens.map(placa).join("")}
  </section>`;
}

function renderAprovados(tela) {
  const feitos  = DADOS.filter(estaFeito);
  const abertos = DADOS.filter((o) => !estaFeito(o));

  if (!DADOS.length) {
    // Estado vazio é estado, não ausência de peça — a mesma regra do dia
    // calmo no painel do turno.
    tela.innerHTML = abas() + `
      <section class="calmo">
        <h1>Nenhum orçamento aprovado ainda.</h1>
        <p>Quando um orçamento for aprovado, ele aparece aqui com o prédio e o
           serviço autorizado.</p>
      </section>`;
    return;
  }

  const grupos = agrupar(abertos);
  const n = abertos.length, p = grupos.length;

  // ⚠️ A MANCHETE CONTA O QUE ESTÁ NA TELA, não o total do banco. Ela dizia
  // "7 orçamentos aprovados" enquanto a lista mostrava 5 — número que não
  // bate com o que se vê embaixo dele é pior que número nenhum.
  // A palavra âmbar é "aprovados": é o assunto da tela, não realce
  // decorativo. É o "aguardam" do print de referência.
  const manchete = n
    ? `<h1>${n} orçamento${n > 1 ? "s" : ""} <b>aprovado${n > 1 ? "s" : ""}</b>
         em ${p} prédio${p > 1 ? "s" : ""}</h1>
       <p class="orc-lede">Do mais recente para o mais antigo. O chamado que
         executa o serviço abre por aqui.</p>`
    : `<h1>Nada <b>esperando</b> execução.</h1>
       <p class="orc-lede">Todo orçamento aprovado já virou chamado ou já foi
         marcado como feito.</p>`;

  // A linha dos que saíram. Só existe a partir de um, e é o caminho de volta
  // permanente — ver o comentário em VER_FEITOS.
  const linhaFeitos = feitos.length ? `
    <div class="orc-feitos-cab">
      <span>${feitos.length} já ${feitos.length > 1 ? "feitos" : "feito"}</span>
      <button type="button" class="orc-verfeitos" data-acao="ver-feitos"
        aria-expanded="${VER_FEITOS ? "true" : "false"}">${
        VER_FEITOS ? "esconder" : "mostrar"}</button>
    </div>
    ${VER_FEITOS ? `<div class="orc-lista orc-lista-feitos">${
      agrupar(feitos).map(grupo).join("")}</div>` : ""}` : "";

  tela.innerHTML = abas() + `
    <header class="orc-topo">${manchete}</header>
    <div class="orc-lista">${grupos.map(grupo).join("")}</div>
    ${linhaFeitos}`;
}

/* ══════════════════════════════════════════════════════════════════
   SOLICITADOS (migration 116, 30/11/2026)

   A segunda parte desta tela, a pedido do Pedro: os orçamentos que ainda
   NÃO são documento aprovado. Duas listas, uma request
   (GET /operador/orcamentos/solicitados):

     Para aprofundar — pedido de TÉCNICO que o escritório achou genérico
                       demais e mandou para cá. O operador liga para o
                       técnico ou para o prédio e devolve o que apurou. O texto
                       do técnico não é reescrito: a resposta vai ao lado.
     Pedidos ao escritório — o que a equipe do turno pediu ("o síndico ligou
                       pedindo preço"), e em que pé está.

   ⚠️ SEM VALOR, como o resto da tela: o endpoint não devolve dinheiro.

   ⚠️ A ABA É UM ESTADO DA MESMA TELA, não uma quinta tela na barra. A barra
   do celular já está no limite medido (ver o comentário da marca no HTML), e
   "Aprovados" continua sendo o nome que leva até aqui. A aba fica no hash
   (#solicitados), para o F5 não jogar a pessoa de volta. */
let ABA = location.hash === "#solicitados" ? "solicitados" : "aprovados";
let SOLIC = null;          // { aprofundar: [], pedidos: [] } — null = ainda não chegou
let SOLIC_ERRO = null;

function abas() {
  // Pedidos de técnico para aprofundar + pedidos do operador devolvidos (122).
  const n = SOLIC ? SOLIC.aprofundar.length + SOLIC.pedidos.filter((p) => p.revisao_pedida_em).length : 0;
  return `
  <nav class="orc-abas" aria-label="Orçamentos">
    <button type="button" class="orc-aba" data-acao="aba" data-aba="aprovados"
      aria-pressed="${ABA === "aprovados"}">Aprovados</button>
    <button type="button" class="orc-aba" data-acao="aba" data-aba="solicitados"
      aria-pressed="${ABA === "solicitados"}">Solicitados${
      n ? ` <span class="orc-aba-n" title="${n} para responder">${n}</span>` : ""}</button>
  </nav>`;
}

function render() {
  const tela = document.getElementById("tela");
  const nome = ABA === "solicitados" ? "Solicitados" : "Aprovados";
  document.title = "GENERAL • " + nome;
  const marca = document.querySelector(".barra .marca > span");
  if (marca) marca.textContent = nome;
  if (ABA === "solicitados") return renderSolicitados(tela);
  return renderAprovados(tela);
}

async function carregarSolicitados() {
  try {
    const r = await fetch("/operador/orcamentos/solicitados", { headers: authHeaders() });
    const d = await lerJson(r, "Orçamentos solicitados");
    if (!r.ok) throw new Error(d.error || "Erro ao carregar os solicitados");
    SOLIC = {
      aprofundar: Array.isArray(d.aprofundar) ? d.aprofundar : [],
      pedidos: Array.isArray(d.pedidos) ? d.pedidos : [],
    };
    SOLIC_ERRO = null;
  } catch (e) {
    SOLIC_ERRO = e.message || "Erro ao carregar os solicitados";
  }
  // A contagem da aba vale nas duas abas. Em Aprovados, só redesenha depois
  // que os aprovados chegaram — antes disso o "Carregando" é dele.
  if (ABA === "solicitados" || APROV_OK) render();
}
let APROV_OK = false;

// Em que pé está o pedido feito pelo operador. Todos DE FIO: nenhum pede
// ação do operador (Regra do Selo — o âmbar cheio é só o "Aprofundar").
function estadoPedido(p) {
  if (p.status === "aprovado") return { e: "marcado", rot: "Aprovado" };
  if (p.status === "rejeitado") return { e: "feito", rot: "Recusado" };
  if (p.status === "enviado" && p.arquivado_em && !p.respondido_em) return { e: "feito", rot: "Arquivado" };
  if (p.status === "enviado") return { e: "andando", rot: "Com o cliente" };
  return { e: "andando", rot: "Com o escritório" };
}

function placaAprofundar(a) {
  const onde = [a.bairro, a.cidade].filter(Boolean).map(escapar).join(" · ");
  const quem = [a.os_numero, a.tecnico_nome ? "técnico " + a.tecnico_nome : ""]
    .filter(Boolean).map(escapar).join(" · ");
  const mandado = [
    "Mandado",
    dia(a.orcamento_revisao_pedida_em) ? "em " + dia(a.orcamento_revisao_pedida_em) : "",
    a.revisao_pedida_por_nome ? "por " + escapar(a.revisao_pedida_por_nome) : "",
  ].filter(Boolean).join(" ");
  return `
  <article class="orc" data-e="livre">
    <div class="orc-cab">
      <span class="orc-num">${quem || "Pedido de técnico"}</span>
      <span class="orc-selo" data-e="livre">Aprofundar</span>
    </div>
    <h3 class="orc-t">${escapar(a.condominio_nome || "Sem prédio vinculado")}${
      onde ? ` <span class="orc-sol-onde">${onde}</span>` : ""}</h3>
    <div class="orc-aprov">
      <span class="orc-aprov-rot">O técnico escreveu</span>
      <p class="orc-sol-txt">${a.orcamento_observacoes
        ? escapar(a.orcamento_observacoes)
        : "Marcou que precisa de orçamento e não escreveu o quê."}</p>
    </div>
    ${a.orcamento_revisao_motivo ? `
    <div class="orc-aprov">
      <span class="orc-aprov-rot">O escritório quer saber</span>
      <p class="orc-sol-txt">${escapar(a.orcamento_revisao_motivo)}</p>
    </div>` : ""}
    <div class="orc-pe">
      <span class="orc-meta">${mandado}</span>
      <button type="button" class="btn" data-acao="aprofundar" data-id="${a.os_id}">Responder</button>
    </div>
  </article>`;
}

// O escritório devolveu o pedido pedindo mais informação (122). Esta é a
// ÚNICA placa de pedido com selo âmbar cheio: aqui quem age é o operador.
function placaPedidoDevolvido(p) {
  const onde = [p.bairro, p.cidade].filter(Boolean).map(escapar).join(" · ");
  const devolvido = [
    "Devolvido",
    dia(p.revisao_pedida_em) ? "em " + dia(p.revisao_pedida_em) : "",
    p.revisao_pedida_por_nome ? "por " + escapar(p.revisao_pedida_por_nome) : "",
  ].filter(Boolean).join(" ");
  return `
  <article class="orc" data-e="livre">
    <div class="orc-cab">
      <span class="orc-num">${escapar(p.numero || "#" + p.id)}</span>
      <span class="orc-selo" data-e="livre">Responder</span>
    </div>
    <h3 class="orc-t">${escapar(p.condominio_nome || "Sem prédio vinculado")}${
      onde ? ` <span class="orc-sol-onde">${onde}</span>` : ""}</h3>
    <div class="orc-aprov">
      <span class="orc-aprov-rot">Você pediu</span>
      <p class="orc-sol-txt">${pedidoTexto(p) ? escapar(pedidoTexto(p)) : "—"}</p>
    </div>
    ${p.revisao_motivo ? `
    <div class="orc-aprov">
      <span class="orc-aprov-rot">O escritório quer saber</span>
      <p class="orc-sol-txt">${escapar(p.revisao_motivo)}</p>
    </div>` : ""}
    <div class="orc-pe">
      <span class="orc-meta">${devolvido}</span>
      <button type="button" class="btn" data-acao="responder-pedido" data-id="${p.id}">Responder</button>
    </div>
  </article>`;
}

// O pedido como o operador escreveu (123). A constatação é o texto que o
// escritório reescreve para o cliente; só serve de reserva para pedido
// antigo, de antes da coluna, que já tinha saído do rascunho.
const pedidoTexto = (p) => p.pedido_texto || p.constatacao || "";

function placaPedido(p) {
  if (p.revisao_pedida_em) return placaPedidoDevolvido(p);
  const est = estadoPedido(p);
  const onde = [p.bairro, p.cidade].filter(Boolean).map(escapar).join(" · ");
  const quando = [
    "Pedido em " + (dia(p.criado_em) || "—"),
    p.criado_por_nome ? "por " + escapar(p.criado_por_nome) : "",
  ].filter(Boolean).join(" ");
  return `
  <article class="orc" data-e="${est.e}">
    <div class="orc-cab">
      <span class="orc-num">${escapar(p.numero || "#" + p.id)}</span>
      <span class="orc-selo" data-e="${est.e}">${est.rot}</span>
    </div>
    <h3 class="orc-t">${escapar(p.condominio_nome || "Sem prédio vinculado")}${
      onde ? ` <span class="orc-sol-onde">${onde}</span>` : ""}</h3>
    ${pedidoTexto(p) ? `<p class="orc-sol-txt">${escapar(pedidoTexto(p))}</p>` : ""}
    ${p.revisao_resposta ? `
    <div class="orc-aprov">
      <span class="orc-aprov-rot">Você acrescentou</span>
      <p class="orc-sol-txt">${escapar(p.revisao_resposta)}</p>
    </div>` : ""}
    <div class="orc-pe">
      <span class="orc-meta">${quando}</span>
      ${p.status === "rascunho" ? `<button type="button" class="btn btn-fio" data-acao="responder-pedido" data-id="${p.id}">${
        p.revisao_resposta ? "Editar informação" : "Acrescentar informação"}</button>` : ""}
    </div>
  </article>`;
}

function renderSolicitados(tela) {
  if (!SOLIC) {
    tela.innerHTML = abas() + `<div class="carregando">${
      SOLIC_ERRO ? escapar(SOLIC_ERRO) : "Carregando os orçamentos solicitados…"}</div>`;
    return;
  }
  const { aprofundar, pedidos } = SOLIC;
  const nDev = pedidos.filter((p) => p.revisao_pedida_em).length;
  const n = aprofundar.length + nDev;
  const manchete = n
    ? `<h1>${n} pedido${n > 1 ? "s" : ""} para <b>responder</b></h1>
       <p class="orc-lede">${aprofundar.length
        ? "O escritório precisa de mais detalhes para orçar. Ligue para o técnico ou para o prédio e responda o que descobriu."
        : "O escritório devolveu o seu pedido: falta informação para orçar. Ligue para o prédio e responda."}</p>`
    : `<h1>Orçamentos <b>solicitados</b></h1>
       <p class="orc-lede">O que a equipe pediu ao escritório, e os pedidos de
         técnico que o escritório mandar para você aprofundar.</p>`;

  const secAprof = aprofundar.length ? `
    <section class="orc-grupo">
      <div class="orc-predio-cab"><h2 class="orc-predio">Para aprofundar</h2></div>
      ${aprofundar.map(placaAprofundar).join("")}
    </section>` : "";

  const secPedidos = `
    <section class="orc-grupo">
      <div class="orc-predio-cab">
        <h2 class="orc-predio">Pedidos ao escritório</h2>
        <span class="orc-onde">últimos 30 dias</span>
      </div>
      ${pedidos.length ? pedidos.map(placaPedido).join("")
        : `<p class="orc-lede orc-sol-vazio">Nenhum pedido ainda. Quando um cliente
            pedir preço por telefone, use <b>Pedir orçamento</b>.</p>`}
    </section>`;

  tela.innerHTML = abas() + `
    <header class="orc-topo">
      ${manchete}
      <button type="button" class="btn orc-pedir" data-acao="pedir">Pedir orçamento</button>
    </header>
    <div class="orc-lista">${secAprof}${secPedidos}</div>`;
}

/* ── Pedir orçamento ao escritório ─────────────────────────────────── */
function dlgPedir() {
  abrirFundo(`<div class="ficha" style="width:min(620px,100%)" role="dialog" aria-label="Pedir orçamento">
    <div class="ficha-cab">
      <div><h2>Pedir orçamento</h2></div>
      <button class="ficha-x" data-acao="fechar" aria-label="Fechar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
      </button>
    </div>
    <div class="form">
      <div class="campo largo">
        <label for="pdCondo">Prédio</label>
        <select id="pdCondo"><option value="">Carregando os prédios…</option></select>
      </div>
      <div class="campo largo">
        <label for="pdTexto">O que precisa ser orçado</label>
        <textarea id="pdTexto" rows="6" maxlength="4000"
          placeholder="Ex.: o síndico pediu preço para trocar a boia da caixa superior e revisar a bomba 2, que está fazendo barulho. Falar com o zelador."></textarea>
      </div>
      <p class="dica" style="grid-column:1 / -1">O pedido vai para o escritório como
        rascunho de orçamento. Escreva o que o cliente pediu, o equipamento e com quem falar.</p>
    </div>
    <div class="ficha-pe">
      <p id="pdMsg"></p>
      <button class="btn btn-fio" data-acao="fechar">Cancelar</button>
      <button class="btn" data-acao="salvar-pedido">Pedir orçamento</button>
    </div>
  </div>`);

  // A carteira inteira, não só os prédios com orçamento: o pedido costuma
  // ser de um prédio que não tem nada aberto. Mesmo campo de busca do
  // "Novo chamado" do turno (condo-picker.js).
  fetch("/condominios", { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : []))
    .then((lista) => {
      const arr = Array.isArray(lista) ? lista : [];
      if (!document.getElementById("pdCondo")) return;
      if (window.CondoPicker) {
        window.CondoPicker.montar({
          campo: "pdCondo", itens: arr, permiteVazio: false,
          placeholder: "Buscar por nome, bairro ou cidade…",
        });
        return;
      }
      document.getElementById("pdCondo").innerHTML = `<option value="">Selecione o prédio…</option>` +
        arr.map((c) => `<option value="${c.id}">${escapar(c.nome_fantasia || c.nome)}</option>`).join("");
    })
    .catch(() => {
      const sel = document.getElementById("pdCondo");
      if (sel) sel.innerHTML = `<option value="">Não consegui carregar os prédios</option>`;
    });
}

async function salvarPedido(btn) {
  const condominio_id = Number(document.getElementById("pdCondo")?.value) || null;
  const texto = (document.getElementById("pdTexto")?.value || "").trim();
  const msg = document.getElementById("pdMsg");
  if (!condominio_id) { if (msg) msg.textContent = "Escolha o prédio."; return; }
  if (texto.length < 10) { if (msg) msg.textContent = "Descreva o que precisa ser orçado."; return; }
  btn.disabled = true; btn.textContent = "Enviando…";
  if (msg) msg.textContent = "";
  try {
    const r = await fetch("/operador/orcamentos/pedir", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ condominio_id, texto }),
    });
    const d = await lerJson(r, "Pedir orçamento");
    if (!r.ok) throw new Error(d.error || "Erro ao pedir o orçamento");
    fechar();
    avisarOk(`Pedido ${d.numero || ""} enviado ao escritório.`);
    carregarSolicitados();
  } catch (e) {
    btn.disabled = false; btn.textContent = "Pedir orçamento";
    if (msg) msg.textContent = e.message;
  }
}

/* ── Responder o que apurou ────────────────────────────────────────── */
function dlgAprofundar(osId) {
  const a = (SOLIC?.aprofundar || []).find((x) => x.os_id === osId);
  if (!a) return;
  abrirFundo(`<div class="ficha" style="width:min(640px,100%)" role="dialog" aria-label="Aprofundar o pedido">
    <div class="ficha-cab">
      <div><h2>Aprofundar o pedido</h2>
        <div class="onde" style="margin-top:7px">
          <b class="onde-nome">${escapar(a.condominio_nome || "Sem prédio vinculado")}</b>
          <span class="num">${escapar(a.os_numero || "")}</span>
        </div></div>
      <button class="ficha-x" data-acao="fechar" aria-label="Fechar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
      </button>
    </div>
    <div class="form">
      <p class="dica" style="grid-column:1 / -1"><b>${escapar(a.tecnico_nome || "O técnico")} escreveu:</b>
        ${a.orcamento_observacoes ? escapar(a.orcamento_observacoes) : "nada além de marcar que precisa de orçamento."}
        ${a.orcamento_revisao_motivo ? `<br><b>O escritório quer saber:</b> ${escapar(a.orcamento_revisao_motivo)}` : ""}</p>
      <div class="campo largo">
        <label for="apResp">O que você apurou</label>
        <textarea id="apResp" rows="7" maxlength="4000"
          placeholder="Ex.: falei com o técnico. É a bomba 2 do recalque, rolamento fazendo barulho; precisa trocar rolamento e selo mecânico.">${escapar(a.orcamento_revisao_resposta || "")}</textarea>
      </div>
    </div>
    <div class="ficha-pe">
      <p id="apMsg"></p>
      <button class="btn btn-fio" data-acao="fechar">Cancelar</button>
      <button class="btn" data-acao="salvar-aprofundar" data-id="${a.os_id}">Mandar ao escritório</button>
    </div>
  </div>`);
}

async function salvarAprofundar(osId, btn) {
  const resposta = (document.getElementById("apResp")?.value || "").trim();
  const msg = document.getElementById("apMsg");
  if (resposta.length < 10) { if (msg) msg.textContent = "Escreva o que você apurou."; return; }
  btn.disabled = true; btn.textContent = "Enviando…";
  if (msg) msg.textContent = "";
  try {
    const r = await fetch(`/operador/orcamentos/aprofundar/${osId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ resposta }),
    });
    const d = await lerJson(r, "Aprofundar");
    if (!r.ok) throw new Error(d.error || "Erro ao enviar");
    fechar();
    avisarOk("Enviado ao escritório.");
    carregarSolicitados();
  } catch (e) {
    btn.disabled = false; btn.textContent = "Mandar ao escritório";
    if (msg) msg.textContent = e.message;
  }
}

/* ── Responder o pedido que o escritório devolveu (122) ───────────────
   Mesmo diálogo do "Acrescentar informação" (09/12/2026): sem devolução
   aberta, o operador completa o pedido por conta própria enquanto ele é
   rascunho. O texto abre preenchido com o que já foi mandado e o novo
   substitui o anterior. */
function dlgResponderPedido(id) {
  const p = (SOLIC?.pedidos || []).find((x) => x.id === id);
  if (!p) return;
  const devolvido = !!p.revisao_pedida_em;
  const titulo = devolvido ? "Responder ao escritório" : "Acrescentar informação";
  abrirFundo(`<div class="ficha" style="width:min(640px,100%)" role="dialog" aria-label="${titulo}">
    <div class="ficha-cab">
      <div><h2>${titulo}</h2>
        <div class="onde" style="margin-top:7px">
          <b class="onde-nome">${escapar(p.condominio_nome || "Sem prédio vinculado")}</b>
          <span class="num">${escapar(p.numero || "")}</span>
        </div></div>
      <button class="ficha-x" data-acao="fechar" aria-label="Fechar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
      </button>
    </div>
    <div class="form">
      <p class="dica" style="grid-column:1 / -1"><b>Você pediu:</b>
        ${pedidoTexto(p) ? escapar(pedidoTexto(p)) : "—"}
        ${devolvido && p.revisao_motivo ? `<br><b>O escritório quer saber:</b> ${escapar(p.revisao_motivo)}` : ""}</p>
      <div class="campo largo">
        <label for="rpResp">${devolvido ? "Sua resposta" : "O que você descobriu"}</label>
        <textarea id="rpResp" rows="7" maxlength="4000"
          placeholder="${devolvido
            ? "Ex.: falei com o zelador. É a boia da caixa superior do bloco B; a bomba 2 faz barulho só na partida."
            : "Ex.: os contatores são de 9 A, bobina 220 V; o relé térmico é de 7 a 10 A."}">${escapar(p.revisao_resposta || "")}</textarea>
      </div>
    </div>
    <div class="ficha-pe">
      <p id="rpMsg"></p>
      <button class="btn btn-fio" data-acao="fechar">Cancelar</button>
      <button class="btn" data-acao="salvar-resposta-pedido" data-id="${p.id}">Mandar ao escritório</button>
    </div>
  </div>`);
}

async function salvarRespostaPedido(id, btn) {
  const resposta = (document.getElementById("rpResp")?.value || "").trim();
  const msg = document.getElementById("rpMsg");
  if (resposta.length < 10) { if (msg) msg.textContent = "Escreva a informação para o escritório."; return; }
  btn.disabled = true; btn.textContent = "Enviando…";
  if (msg) msg.textContent = "";
  try {
    const r = await fetch(`/operador/orcamentos/pedidos/${id}/responder`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ resposta }),
    });
    const d = await lerJson(r, "Responder ao escritório");
    if (!r.ok) throw new Error(d.error || "Erro ao enviar");
    fechar();
    avisarOk("Enviado ao escritório.");
    carregarSolicitados();
  } catch (e) {
    btn.disabled = false; btn.textContent = "Mandar ao escritório";
    if (msg) msg.textContent = e.message;
  }
}

// Confirmação sem ação: a `avisar` só pinta de confirmação quando há ação.
function avisarOk(texto) {
  document.getElementById("aviso")?.remove();
  document.body.insertAdjacentHTML("beforeend",
    `<div class="aviso" id="aviso" data-t="ok" role="status">${escapar(texto)}</div>`);
  setTimeout(() => document.getElementById("aviso")?.remove(), 6000);
}

/* ── O diálogo ────────────────────────────────────────────────────────
   ⚠️ CÓPIA DELIBERADA do `operador.js`, como os helpers de sessão lá em
   cima e pela mesma razão registrada no topo deste arquivo. As regras
   valem inteiras e não podem divergir: `<dialog>` com `showModal()` (top
   layer), `cancel` tratado à mão para o Esc passar pela mesma limpeza,
   `body.com-ficha` travando a rolagem de trás, o foco entrando no diálogo
   (não no primeiro botão) e VOLTANDO para quem o abriu — sem isso, quem
   navega por teclado recomeça do topo da lista a cada chamado aberto. */
let _focoAnterior = null;
const FOCAVEIS = 'button:not([disabled]),select,input,textarea,a[href],[tabindex]:not([tabindex="-1"])';

function fechar() {
  const f = document.getElementById("fundo");
  if (!f) return;
  // `close()` antes de remover: é o que tira o diálogo do top layer. Remover
  // o nó sem fechar deixa o navegador achando que ainda há um modal aberto.
  if (typeof f.close === "function" && f.open) f.close();
  f.remove();
  document.body.classList.remove("com-ficha");
  if (_focoAnterior && _focoAnterior.isConnected) _focoAnterior.focus();
  _focoAnterior = null;
}

function abrirFundo(html) {
  _focoAnterior = document.activeElement;
  fechar();
  document.body.insertAdjacentHTML("beforeend",
    `<dialog class="fundo" id="fundo">${html}</dialog>`);
  const dlg = document.getElementById("fundo");
  dlg.showModal();
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  document.body.classList.add("com-ficha");
  const cx = document.querySelector("#fundo .ficha");
  if (cx) {
    cx.setAttribute("aria-modal", "true");
    cx.tabIndex = -1;
    cx.focus({ preventScroll: true });
  }
}

function _prenderFoco(e) {
  const cx = document.querySelector("#fundo .ficha");
  if (!cx || e.key !== "Tab") return;
  const alvos = [...cx.querySelectorAll(FOCAVEIS)].filter((x) => x.offsetParent !== null);
  if (!alvos.length) return;
  const primeiro = alvos[0], ultimo = alvos[alvos.length - 1];
  if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === cx)) {
    e.preventDefault(); ultimo.focus();
  } else if (!e.shiftKey && document.activeElement === ultimo) {
    e.preventDefault(); primeiro.focus();
  }
}

// Faixa de erro, nunca `alert()` — a mesma regra do painel do turno, e o
// mesmo motivo de ela ir para DENTRO do diálogo quando há um: o `<dialog>`
// vive no top layer, e nenhum `z-index` põe algo do `<body>` acima dele.
// ⚠️ A FAIXA ACEITA UMA AÇÃO (31/08), e ela existe para um caso só: desfazer
// a marcação de "já foi feito", que tira a placa da tela. Ação destrutiva de
// um clique precisa da volta no MESMO lugar e no mesmo instante — mandar
// procurar no fim da lista é pedir que a pessoa saiba de algo que ela não tem
// como saber.
// ⚠️ 10s quando há ação, 6 quando não há: ler a frase é rápido, decidir que
// clicou errado e mirar num botão não é.
function avisar(texto, acao) {
  document.getElementById("aviso")?.remove();
  const botao = acao
    ? `<button type="button" class="aviso-acao" data-acao="desfazer-feito"
         data-id="${acao.id}">${escapar(acao.rot)}</button>` : "";
  (document.getElementById("fundo") || document.body).insertAdjacentHTML("beforeend",
    // ⚠️ `data-t` separa CONFIRMAÇÃO de ERRO. A faixa era vermelha sempre; com
    // a confirmação do "já foi feito" o vermelho passaria a significar duas
    // coisas opostas, e ensinaria a não olhar para ele. Ver `.aviso[data-t]`.
    // `status` e não `alert` quando é confirmação: leitor de tela não deve
    // interromper quem está lendo para dizer que deu certo.
    `<div class="aviso" id="aviso" data-t="${acao ? "ok" : "erro"}"
       role="${acao ? "status" : "alert"}">${escapar(texto)}${botao}</div>`);
  setTimeout(() => document.getElementById("aviso")?.remove(), acao ? 10000 : 6000);
}

/* ── Abrir o chamado do orçamento ─────────────────────────────────────
   ⚠️ O DIÁLOGO NÃO PERGUNTA O PRÉDIO. Ele vem do orçamento, e o backend
   nem aceita outro (ver `POST /operador/orcamentos/:id/chamado`): abrir,
   a partir do orçamento do Bosque Verde, um chamado em outro prédio faria
   o vínculo mentir. O que o operador edita é o que o técnico vai LER. */

// O texto que o técnico recebe. Sai todo de dado real do orçamento — número,
// constatação e itens aprovados —, e é editável antes de gravar.
function descricaoPadrao(o) {
  const partes = [
    `Serviço aprovado no orçamento ${o.numero || "#" + o.id}${
      o.aprovado_por_nome ? `, por ${o.aprovado_por_nome}` : ""}.`,
  ];
  if (o.constatacao) partes.push(`O que foi constatado: ${o.constatacao}`);
  const linhas = Array.isArray(o.linhas) ? o.linhas : [];
  if (linhas.length) {
    partes.push("Itens aprovados:\n" + linhas
      .map((l) => `- ${l.quantidade > 1 ? l.quantidade + "x " : ""}${l.descricao || "—"}`)
      .join("\n"));
  }
  return partes.join("\n\n");
}

function dlgChamado(id) {
  const o = DADOS.find((x) => x.id === id);
  if (!o) return;
  const serv = servicoTxt(o);
  const ex = execucao(o);

  abrirFundo(`<div class="ficha" style="width:min(660px,100%)" role="dialog" aria-label="Abrir chamado do orçamento">
    <div class="ficha-cab">
      <div><h2>Abrir chamado</h2>
        <div class="onde" style="margin-top:7px">
          <b class="onde-nome">${escapar(o.condominio_nome || "Sem prédio vinculado")}</b>
          <span class="num">${escapar(o.numero || "#" + o.id)}</span>
        </div></div>
      <button class="ficha-x" data-acao="fechar" aria-label="Fechar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>
      </button>
    </div>
    <form class="form" id="formChamado">
      <div class="campo largo">
        <label for="cmTitulo">Título</label>
        <input id="cmTitulo" required maxlength="120" value="${escapar(serv)}">
      </div>
      <div class="campo">
        <label for="cmCat">Categoria</label>
        <select id="cmCat">
          <option value="manutencao" selected>Manutenção</option>
          <option value="vazamento">Vazamento</option>
          <option value="bomba_falha">Falha de bomba</option>
          <option value="nivel_baixo">Nível baixo</option>
          <option value="sem_agua">Sem água</option>
          <option value="ruido">Ruído</option>
          <option value="outro">Outro</option>
        </select>
      </div>
      <div class="campo">
        <label>Prioridade</label>
        ${/* ⚠️ P4 É O PADRÃO AQUI, e não o P2 do "novo chamado". Serviço
              aprovado é trabalho AGENDADO, não incidente: entrando como P2
              ele passaria na frente de bomba parada na fila do turno, que é
              ordenada pelo prazo que estoura primeiro. */""}
        <div class="prio-fila" id="cmPrio">
          <button type="button" class="prio" data-p="p1" aria-pressed="false">P1</button>
          <button type="button" class="prio" data-p="p2" aria-pressed="false">P2</button>
          <button type="button" class="prio" data-p="p3" aria-pressed="false">P3</button>
          <button type="button" class="prio" data-p="p4" aria-pressed="true">P4</button>
        </div>
      </div>
      <div class="campo largo">
        <label for="cmDesc">O que o técnico precisa saber</label>
        <textarea id="cmDesc" rows="7">${escapar(descricaoPadrao(o))}</textarea>
      </div>
      <!-- Serviço aprovado quase sempre JÁ TEM DONO — foi combinado com
           alguém antes de o síndico aprovar. Ter de abrir o chamado aqui e
           depois procurá-lo na fila do turno para despachar era o passo a
           mais que este seletor tira.
           (Sem crase neste comentario: template literal. Ver CLAUDE.md.) -->
      <div class="campo largo">
        <label for="cmTec">Técnico</label>
        <select id="cmTec"><option value="">Despachar depois</option></select>
      </div>
      ${ex.chave === "feito" ? `<p class="dica">Este orçamento já teve o chamado
        <b>#${ex.id}</b>, que está fechado. Abrir outro registra um novo atendimento
        no mesmo prédio, ligado ao mesmo orçamento.</p>` : `<p class="dica">O chamado
        nasce <b>aberto</b> e aparece na fila do turno. A prioridade define o prazo —
        o botão <b>Ajuda</b>, no alto da tela, mostra a tabela completa. O técnico é
        opcional: sem ele, o chamado espera despacho na fila.</p>`}
    </form>
    <div class="ficha-pe">
      <p id="cmMsg"></p>
      <button class="btn btn-fio" data-acao="fechar">Cancelar</button>
      <button class="btn" data-acao="salvar-chamado" data-id="${o.id}">Abrir chamado</button>
    </div>
  </div>`);

  carregarTecnicos();
}

/* A equipe, buscada QUANDO O DIÁLOGO ABRE e não na carga da tela — mesmo
   raciocínio do `/operador/prazos`: esta lista serve a um diálogo, e diálogo
   não entra no caminho crítico da tela que o operador vê primeiro.

   ⚠️ `/operador/tecnicos` e NÃO `/tecnicos`: o segundo devolve a ficha inteira
   do funcionário (CPF, RG, endereço) porque serve o cadastro do admin. Uma
   tela que só precisa de nomes não tem por que receber isso.

   ⚠️ Falhando, o seletor DIZ que falhou e o resto do diálogo continua
   funcionando — abrir o chamado sem técnico é um caminho legítimo, e travar o
   formulário inteiro por causa da lista seria transformar um extra em
   requisito.

   ⚠️ Helpers duplicados do `operador.js` de propósito: esta superfície não
   importa nada de lá (ver o comentário no topo do arquivo). O que não pode
   divergir — quem entra na lista e em que ordem — é decidido pelo SERVIDOR, no
   `SQL_EQUIPE`, que é a mesma consulta das duas telas. */
function tecEstado(t) {
  const n = t.abertos || 0;
  const carga = n === 1 ? "1 chamado" : n + " chamados";
  if (!t.disponivel) return n ? "ocupado · " + carga : "ocupado";
  return n ? carga : "livre agora";
}
async function carregarTecnicos() {
  const sel = document.getElementById("cmTec");
  if (!sel) return;
  try {
    const r = await fetch("/operador/tecnicos", { headers: authHeaders() });
    const d = await lerJson(r, "Equipe");
    if (!r.ok) throw new Error(d.error || "Erro ao buscar a equipe");
    const arr = (Array.isArray(d) ? d : []).sort(
      (a, b) => (b.disponivel - a.disponivel) || (a.abertos - b.abertos));
    // O diálogo pode ter fechado durante a espera.
    if (!document.getElementById("cmTec")) return;
    sel.innerHTML = `<option value="">Despachar depois</option>` + arr
      .map((t) => `<option value="${t.id}">${escapar(t.nome)} · ${tecEstado(t)}</option>`)
      .join("");
  } catch {
    if (document.getElementById("cmTec"))
      sel.innerHTML = `<option value="">Não consegui carregar a equipe — abra sem técnico</option>`;
  }
}

async function salvarChamado(id) {
  const titulo = document.getElementById("cmTitulo")?.value.trim();
  const descricao = document.getElementById("cmDesc")?.value.trim();
  const categoria = document.getElementById("cmCat")?.value;
  const prioridade = document.querySelector('#cmPrio .prio[aria-pressed="true"]')?.dataset.p || "p4";
  const tecnico_id = Number(document.getElementById("cmTec")?.value) || null;
  // O nome é lido AGORA porque a faixa de confirmação aparece depois de
  // `fechar()`, quando o seletor já não existe. A opção é "Nome · livre";
  // para a frase, o que serve é o nome.
  const tecNome = (document.getElementById("cmTec")?.selectedOptions[0]?.textContent || "")
    .split(" · ")[0].trim();
  const msg = document.getElementById("cmMsg");
  const btn = document.querySelector('[data-acao="salvar-chamado"]');

  if (!titulo) { if (msg) msg.textContent = "Escreva um título."; return; }
  if (!descricao || descricao.length < 5) {
    if (msg) msg.textContent = "Escreva o que o técnico precisa saber."; return;
  }

  // Trava o botão enquanto grava: sem isto, dois cliques na mesma linha
  // disparam duas requisições, e a segunda só é barrada porque o endpoint
  // devolve o chamado que a primeira criou. Depender disso seria contar com
  // a rede para não duplicar.
  if (btn) { btn.disabled = true; btn.textContent = "Abrindo…"; }
  if (msg) msg.textContent = "";
  try {
    const r = await fetch(`/operador/orcamentos/${id}/chamado`, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ titulo, descricao, categoria, prioridade, tecnico_id }),
    });
    const d = await lerJson(r, "Chamado do orçamento");
    if (!r.ok) throw new Error(d.error || "Erro ao abrir o chamado");
    fechar();

    // ⚠️ A PLACA VIRA NA HORA, e não quando a lista voltar do servidor.
    // A primeira versão fazia `await carregar()` e só então avisava: entre o
    // clique e a troca havia o tempo inteiro da consulta — medido em 31/08
    // contra o banco de teste (Railway, via proxy), **mais de 2,5s** com o
    // diálogo já fechado e a placa ainda dizendo "Abrir chamado". Do lado de
    // quem clicou, o botão simplesmente não fez nada.
    // O dado para virar já está aqui: o endpoint devolve o id do chamado.
    const alvo = DADOS.find((x) => x.id === id);
    if (alvo) { alvo.chamado_id = d.id; alvo.chamado_status = "aberto"; render(); }
    // ⚠️ A FAIXA CONTA O QUE FOI FEITO COM A ESCOLHA, inclusive quando ela não
    // foi usada. O clique duplo é o caso normal aqui, e o segundo clique pode
    // trazer um técnico para um chamado que já tem outro — dizer só "já tinha
    // o chamado #N" deixaria o operador achando que despachou quem escolheu.
    avisar(d.ja_existia
      ? (d.tecnico_atribuido
          ? `Este orçamento já tinha o chamado #${d.id} aberto — ${tecNome} foi despachado para ele.`
          : tecnico_id
            ? `Este orçamento já tinha o chamado #${d.id} aberto, e ele já tem técnico. Nada foi trocado.`
            : `Este orçamento já tinha o chamado #${d.id} aberto.`)
      : (d.tecnico_id
          ? `Chamado #${d.id} aberto com ${tecNome}. Ele já está na fila do turno.`
          : `Chamado #${d.id} aberto. Ele já está na fila do turno.`));

    // E a recarga de verdade vai atrás, para reconciliar (outro operador pode
    // ter mexido na lista enquanto este diálogo estava aberto).
    // ⚠️ `.catch` OBRIGATÓRIO aqui: o diálogo já fechou, então o `catch` lá
    // embaixo escreveria em `#cmMsg`, que não existe mais — a falha sumiria
    // sem deixar rastro. Foi exatamente o que aconteceu na primeira versão.
    carregar().catch(() => avisar(
      "O chamado foi aberto, mas não consegui atualizar a lista. Recarregue a página."));
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = "Abrir chamado"; }
    // Se o diálogo já não existe, a faixa é o único lugar que sobrou.
    if (msg) msg.textContent = e.message; else avisar(e.message);
  }
}


/* ── A AJUDA ──────────────────────────────────────────────────────────
   Pedido do Pedro em 31/08: *"tem como colocar um botão de ajuda em algum
   canto explicando o que é P1, P2 etc, quanto tempo essas coisas têm... quem
   vai usar são pessoas que não são tão entendidas"*.

   ⚠️ OS PRAZOS VÊM DO BANCO, sempre (`GET /operador/prazos`). Escritos à mão
   aqui, eles viram documentação que envelhece em silêncio — e isso JÁ tinha
   acontecido: a dica do "Novo chamado" dizia "P2 24–48h" quando o `ttr_min`
   de P2 é 1440 (24h), e "P4 conforme agenda" quando P4 tem 14400 (10 dias).
   Se o admin mudar um prazo em `sla_definicoes`, a ajuda muda junto na
   próxima vez que alguém a abrir. Ajuda errada é pior que ajuda nenhuma,
   ainda mais para quem a abriu justamente por não saber.

   ⚠️ A busca é PREGUIÇOSA — só quando o diálogo abre. A tese da superfície
   ("uma request monta a tela inteira") é sobre montar a tela; um diálogo que
   a maioria dos turnos nunca abre não entra no caminho crítico da fila. */

const PRIO_AJUDA = [
  { p: "p1", rot: "Crítico" },
  { p: "p2", rot: "Alta" },
  { p: "p3", rot: "Controlado" },
  { p: "p4", rot: "Agendado" },
];

// Prazo em palavra de gente. ⚠️ 1440 sai como "24h", não "1 dia": prazo de
// chegada se fala em horas até o fim do primeiro dia, e "1 dia" ao lado de
// "3 dias" faz o operador comparar dia com hora de cabeça.
function prazoTxt(min) {
  if (min == null) return "—";
  if (min < 60) return min + " min";
  if (min <= 1440) return Math.round(min / 60) + "h";
  const d = min / 1440;
  const n = Number.isInteger(d) ? d : Math.round(d * 10) / 10;
  return String(n).replace(".", ",") + (n > 1 ? " dias" : " dia");
}

// A tabela de prazos. É a MESMA nas duas telas, e de propósito: o operador
// que abre a ajuda em Aprovados está escolhendo prioridade num diálogo, e
// precisa da mesma referência que a fila dá.
function tabelaPrazos(prazos) {
  const porPrio = new Map((prazos || []).map((x) => [x.prioridade, x]));
  const linhas = PRIO_AJUDA.map(({ p, rot }) => {
    const s = porPrio.get(p) || {};
    return `<tr>
      <td><span class="ajuda-prio"><span class="selo" data-s="${p}">${p.toUpperCase()}</span>${rot}</span></td>
      <td>${prazoTxt(s.ttfr_min)}</td>
      <td>${prazoTxt(s.sla_chegada_min)}</td>
      <td>${prazoTxt(s.ttr_min)}</td>
    </tr>`;
  }).join("");
  // ⚠️ O `overflow-x` é do INVÓLUCRO, não da tabela: no celular a tabela
  // rola sozinha em vez de esticar o diálogo e a página inteira junto.
  return `<div class="ajuda-rolagem"><table class="ajuda-tab">
    <thead><tr><th>Prioridade</th><th>Responder</th><th>Técnico chegar</th><th>Resolver</th></tr></thead>
    <tbody>${linhas}</tbody>
  </table></div>`;
}

// Abre o diálogo já com a moldura e troca só o miolo quando os prazos
// chegam: abrir instantâneo e preencher é melhor que um botão que não
// responde enquanto a rede pensa.
async function dlgAjuda() {
  abrirFundo(`<div class="ficha" style="width:min(760px,100%)" role="dialog" aria-label="Ajuda">
    <div class="ficha-cab">
      ${/* ⚠️ A SUBLINHA SAIU junto com o bloco "O que é esta tela". Ela dizia
             "os prazos abaixo são os que estão valendo no sistema agora" — uma
             garantia sobre a PROCEDÊNCIA do dado, que é assunto de quem
             mantém, não de quem opera. Para quem abre a ajuda, ela era mais
             uma linha antes da resposta. */""}
      <div><h2>Como esta tela funciona</h2></div>
      <button class="ficha-x" data-acao="fechar" aria-label="Fechar"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
    </div>
    <div class="ajuda" id="ajudaCorpo"><p class="ajuda-carregando">Carregando os prazos…</p></div>
    <div class="ficha-pe"><button class="btn" data-acao="fechar">Entendi</button></div>
  </div>`);
  let d = {};
  try {
    const r = await fetch("/operador/prazos", { headers: authHeaders() });
    d = await lerJson(r, "Prazos");
    if (!r.ok) throw new Error(d.error || "Erro ao carregar os prazos");
  } catch (e) {
    d = { erro: e.message };
  }
  const alvo = document.getElementById("ajudaCorpo");
  // O diálogo pode ter sido fechado enquanto a resposta vinha.
  if (alvo) alvo.innerHTML = ajudaCorpo(d);
}

// ⚠️ TEXTO CURTO É REQUISITO, NÃO ESTILO (31/08). A primeira versão desta
// ajuda explicava certo e explicava demais: frases de três orações, travessão
// no meio, e o "porquê" de cada regra junto com o "o quê". O Pedro pediu "da
// maneira mais simples possível", e o público é o mesmo de 28/08 — gente com
// pouca familiaridade com computador, lendo com o telefone tocando.
// A regra aqui: **uma ideia por frase, e nada que não sirva para usar a
// tela**. Se a frase explica por que o sistema é assim, ela não é ajuda: é
// documentação, e o lugar dela é o docs/.
//
// ⚠️ O BLOCO "O QUE É ESTA TELA" SAIU, a pedido do Pedro. Quem abre a ajuda
// já está olhando a tela; descrevê-la de volta gasta a primeira dobra do
// diálogo com o que a pessoa não veio buscar. A ajuda começa no que ela não
// consegue deduzir sozinha: o que os selos querem dizer.
function ajudaCorpo(d) {
  if (d.erro) return `<p class="ajuda-carregando">${escapar(d.erro)}</p>`;
  return `
  <section>
    <h3>O selo do canto direito</h3>
    <ul class="ajuda-lista">
      <li><span class="selo" data-s="p2">Pode executar</span> ninguém abriu
        chamado ainda.</li>
      <li><b>Chamado #N aberto</b>: já tem chamado. Não precisa abrir outro.</li>
      <li><b>Chamado #N fechado</b>: o serviço já foi feito. Se voltar, dá para
        abrir de novo.</li>
      <li><b>Feito em DD/MM</b>: alguém marcou à mão que o serviço já foi
        feito, sem abrir chamado.</li>
    </ul>
  </section>
  <section>
    <h3>Já foi feito</h3>
    <p>Use quando o serviço já foi executado e não teve chamado. Acontece
      quando o técnico resolveu na hora, no mesmo dia da visita.</p>
    <p>O orçamento <b>sai da lista</b>. A tela mostra o que ainda falta fazer.</p>
    <p>Marcou errado? Aparece um <b>Desfazer</b> na faixa, na hora. Depois, use
      a linha <b>“já feitos”</b> no fim da lista.</p>
  </section>
  <section>
    <h3>Abrir chamado</h3>
    <p>O botão abre um chamado para fazer o serviço.</p>
    <p>O título e o texto já vêm prontos, com o que está no orçamento. Dá para
      mudar antes de salvar.</p>
    <p>O chamado entra na fila do turno, aberto e sem técnico.</p>
  </section>
  <section>
    <h3>As prioridades e os prazos</h3>
    ${tabelaPrazos(d.prazos)}
    <p>Aqui o normal é <b>P4</b>. Serviço aprovado é trabalho agendado, não é
      urgência.</p>
    <p>Se você subir a prioridade, ele passa na frente da fila do turno.</p>
  </section>`;
}

/* ── Marcar como feito, e desfazer ───────────────────────────────────
   O quarto estado (migration 080): o serviço foi executado SEM chamado
   nenhum — o técnico já estava no prédio, ou o orçamento é anterior a esta
   tela existir. Sem isso a placa fica dizendo "Pode executar" para sempre.

   ⚠️ SEM CONFIRMAÇÃO, COM DESFAZER — e a troca é deliberada. Uma caixa de
   "tem certeza?" a cada marcação cobra de todo mundo o preço do erro de
   alguns; o desfazer cobra só de quem errou. E o desfazer fica na própria
   placa, visível, não escondido num menu.

   ⚠️ A PLACA VIRA NA HORA, como no "Abrir chamado" — pelo mesmo motivo
   medido em 31/08: a lista leva mais de 2,5s para voltar do servidor, e
   até lá o botão parece não ter feito nada. */
async function marcarFeito(id, feito) {
  const o = DADOS.find((x) => x.id === id);
  if (!o) return;
  const antes = { em: o.executado_em, quem: o.executado_por_nome };
  // Otimista: escreve, desenha, e só então fala com o servidor.
  o.executado_em = feito ? new Date().toISOString() : null;
  o.executado_por_nome = feito ? (meuNome() || null) : null;
  render();
  try {
    const r = await fetch(`/operador/orcamentos/${id}/executado`, {
      method: feito ? "POST" : "DELETE",
      headers: authHeaders(),
    });
    const d = await lerJson(r, "Marcar como feito");
    if (!r.ok) throw new Error(d.error || "Não foi possível salvar");
    // A data boa é a do servidor, não a do relógio deste navegador.
    if (feito && d.executado_em) { o.executado_em = d.executado_em; render(); }
    // ⚠️ O DESFAZER VIAJA NA FAIXA, não num menu. A placa acabou de sair da
    // tela: sem isto, a única pista de que dá para voltar seria a linha no
    // fim da lista, e quem clicou errado não sabe que ela existe.
    if (feito) {
      avisar(`${o.numero || "#" + o.id} saiu da lista.`,
        { rot: "Desfazer", id: o.id });
    }
  } catch (e) {
    // ⚠️ DESFAZ O OTIMISMO. Sem isto a placa fica dizendo "Feito" com o banco
    // dizendo o contrário, e ninguém descobre até a próxima recarga.
    o.executado_em = antes.em;
    o.executado_por_nome = antes.quem;
    render();
    avisar(e.message);
  }
}

/* ── Abrir a O.S. que executou o serviço (03/09/2026) ──────────────────
   ⚠️ `fetch` + blob, NÃO um `<a href>`. O PDF sai de
   `GET /ordens-servico/:id/pdf`, que exige `Authorization: Bearer` — link
   direto no href não carrega header nenhum e o operador receberia o JSON de
   "Token ausente" numa aba em branco. É o mesmo caminho do PDF do orçamento
   no `admin.js`.

   ⚠️ ISTO SÓ FUNCIONA PORQUE O OPERADOR PASSOU A LER O.S. — `osDonoOuAdmin`
   liberou a leitura para a role em 03/09. Antes, o botão daria 403 e a tela
   nomearia um documento que ela mesma não abre.

   ⚠️ O BOTÃO SE DESABILITA ENQUANTO BUSCA. O PDF é gerado sob demanda quando
   não existe em disco, e isso demora o suficiente para o operador clicar
   três vezes e abrir três abas. */
async function verOS(osId, btn) {
  if (!osId || !btn || btn.disabled) return;
  const txt = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Abrindo…";
  try {
    const r = await fetch("/ordens-servico/" + osId + "/pdf", { headers: authHeaders() });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      avisar(j.error || "Não foi possível abrir a O.S.");
      return;
    }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    // ⚠️ O revoke é ATRASADO. Revogar na hora corre com a aba que está
    // abrindo, e ela nasce em branco.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    avisar("Erro ao abrir a O.S.: " + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = txt;
  }
}

// O nome de quem está logado, para a placa não ficar sem autor até a
// próxima recarga. Só enfeite otimista: quem manda é o servidor.
function meuNome() {
  try { return JSON.parse(localStorage.getItem("user") || "{}").nome || null; }
  catch { return null; }
}

/* ── Eventos ─────────────────────────────────────────────────────────── */
document.addEventListener("click", (e) => {
  if (e.target.closest("#btnSair")) return logout();
  const b = e.target.closest("[data-acao]");
  if (b) {
    const a = b.dataset.acao;
    if (a === "fechar") return fechar();
    if (a === "ajuda") return dlgAjuda();
    if (a === "feito") return marcarFeito(Number(b.dataset.id), true);
    if (a === "desfazer-feito") {
      document.getElementById("aviso")?.remove();
      return marcarFeito(Number(b.dataset.id), false);
    }
    if (a === "ver-feitos") { VER_FEITOS = !VER_FEITOS; return render(); }
    if (a === "ver-os") return verOS(Number(b.dataset.id), b);
    if (a === "chamado") return dlgChamado(Number(b.dataset.id));
    if (a === "salvar-chamado") return salvarChamado(Number(b.dataset.id));
    if (a === "aba") {
      ABA = b.dataset.aba === "solicitados" ? "solicitados" : "aprovados";
      history.replaceState(null, "", ABA === "solicitados" ? "#solicitados" : location.pathname + location.search);
      if (ABA === "aprovados" && !APROV_OK) {
        document.getElementById("tela").innerHTML = abas() +
          `<div class="carregando">Carregando os orçamentos aprovados…</div>`;
        return;
      }
      return render();
    }
    if (a === "pedir") return dlgPedir();
    if (a === "salvar-pedido") return salvarPedido(b);
    if (a === "aprofundar") return dlgAprofundar(Number(b.dataset.id));
    if (a === "salvar-aprofundar") return salvarAprofundar(Number(b.dataset.id), b);
    if (a === "responder-pedido") return dlgResponderPedido(Number(b.dataset.id));
    if (a === "salvar-resposta-pedido") return salvarRespostaPedido(Number(b.dataset.id), b);
  }
  const prio = e.target.closest(".prio");
  if (prio) {
    prio.parentElement.querySelectorAll(".prio").forEach((x) => x.setAttribute("aria-pressed", "false"));
    prio.setAttribute("aria-pressed", "true");
    return;
  }
  if (e.target.id === "fundo") fechar();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.getElementById("fundo")) return fechar();
  _prenderFoco(e);
});

/* ── Sair ────────────────────────────────────────────────────────────
   ⚠️ O MESMO `logout()` das telas irmãs (`cliente.js`, `admin.js`): apaga o
   que identifica a sessão e manda para o `/login`. Sem `confirm()` — sair
   não destrói nada e desfazer é entrar de novo; perguntar "tem certeza?"
   numa ação reversível gasta a pergunta que devia ficar guardada para as
   irreversíveis.
   ⚠️ `userRole` VAI JUNTO. O `cliente.js` só limpa token e user porque nunca
   grava a role; aqui ela é gravada no login e, deixada para trás, o próximo
   a entrar nesta máquina começa com a role de quem saiu. */
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("userRole");
  window.location.href = "/login";
}

/* Quem está na barra — primeiro nome, como no painel do turno. */
(function nomeNaBarra() {
  const el = document.getElementById("barraEu");
  if (!el) return;
  try {
    const u = JSON.parse(localStorage.getItem("user") || "{}");
    if (u.nome) { el.textContent = String(u.nome).trim().split(/\s+/)[0]; el.title = u.nome; }
  } catch { /* localStorage pode estourar em aba anônima; a barra sem nome não quebra a tela */ }
})();

/* ⚠️ A BARRA ENDURECE AO ROLAR — e ISTO FALTAVA AQUI (31/08). A folha define
   `.barra` translúcida (`--mar-900` a 88% + `blur(14px)`) e `.barra.is-rolada`
   sólida com fio inferior; quem troca a classe é este listener, que existia no
   `operador.js` e nunca foi copiado para cá.
   O efeito: a barra desta tela ficava translúcida PARA SEMPRE. Com as placas
   claras passando por baixo — que é o que esta tela tem e o painel do turno
   não —, o texto do cabeçalho ficava sobre um borrão claro, e o topo da placa
   aparecia atravessando a marca.
   Mesmo limiar (12px) e mesma classe das três irmãs: as barras da landing, do
   painel do cliente e daqui trocam de estado na mesma rolagem. */
// ⚠️ E O ESTADO INICIAL, não só o listener. O navegador RESTAURA a posição
// de rolagem ao recarregar: quem dá F5 no meio da lista volta com a página
// rolada e um `scroll` que nunca aconteceu — a barra nascia translúcida,
// com o conteúdo passando por baixo dela, até a pessoa rolar de novo.
function _barraRolada() {
  document.querySelector(".barra")?.classList.toggle("is-rolada", scrollY > 12);
}
addEventListener("scroll", _barraRolada, { passive: true });
_barraRolada();

/* ── Boot ────────────────────────────────────────────────────────────── */
// ⚠️ SEM RECARGA PERIÓDICA, ao contrário do painel do turno. Lá o ciclo de
// 30s existe porque a fila muda sozinha e atrasar é perder prazo; aqui a
// lista só muda quando alguém aprova um orçamento, e uma tela que se redesenha
// sob a mão de quem está lendo é ruído, não frescor.
// Os solicitados vêm junto: a contagem "para aprofundar" aparece na aba
// mesmo para quem entra em Aprovados.
if (ABA === "solicitados") render();
carregarSolicitados();
carregar().catch((e) => {
  if (ABA !== "aprovados") return;
  document.getElementById("tela").innerHTML = abas() +
    `<div class="carregando">${escapar(e.message || "Erro ao carregar.")}</div>`;
});
