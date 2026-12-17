// src/services/nota-fiscal.service.js
//
// Emissão da nota do orçamento aprovado, pelo Omie.
//
// REGRA (Pedro, 17/11/2026): UMA nota por orçamento.
//   • só serviço    → NFS-e: OS no Omie + FaturarOS
//   • qualquer peça → só DANFE: pedido de venda + FaturarPedidoVenda, com o
//                     serviço embutido no preço das peças (rateio)
//
// NA DANFE CADA LINHA DE PEÇA PRECISA SER UM PRODUTO DO OMIE. A linha do
// orçamento é texto livre; quem emite escolhe o produto no modal (com
// sugestão — ver omie-produtos.service.js) e a escolha fica em
// `orcamento_linhas.omie_produto_codigo` (migration 091).
//
// O MOLDE DA OS NÃO FOI INVENTADO: é cópia das OS que a General fatura à mão
// (levantadas pela API em 17/11/2026). A linha de serviço NÃO aponta para o
// cadastro de serviços do Omie (`nCodServico: 0` em 7 de 10 OS recentes) — vai
// com os códigos direto. Seguir o cadastro (há três serviços com 140101 lá)
// mudaria o que sai na nota em relação ao que já sai hoje.
//
// O Omie calcula CBS/IBS sozinho na OS (0,9% / 0,1% em 2026); aqui não se
// calcula imposto nenhum.

const crypto = require("crypto");
const { pool } = require("../db");
const omie = require("./omie.service");
const catalogo = require("./omie-produtos.service");
const emailsOmie = require("./omie-emails.service");

// ── Molde (copiado das OS reais) ────────────────────────────────────────────
// O código do serviço (LC 116, municipal e NBS) não está mais aqui: vem de
// SERVICOS_NFSE, escolhido na página da nota (16/12/2026).
const MOLDE_NFSE = Object.freeze({
  cTribServ: "01",
  cRetemISS: "N",              // padrão; a página da nota pode marcar ISS retido
  cCodCateg: "1.01.02",
  nCodCC: 6109178168,          // conta corrente usada nas OS faturadas
  cCodParc: "000",             // à vista, 1 parcela
});

// ── O serviço da NFS-e (16/12/2026) ─────────────────────────────────────────
// ⚠️ ATÉ AQUI TODA NFS-e SAÍA 14.01 (conserto de máquinas), inclusive lavagem
// de caixa d'água. Limpeza de reservatório é LC 116 item 7.10 (limpeza e
// conservação de imóveis); dedetização/desinfecção é 7.13.
// - Municipal no formato da NFS-e nacional (item+subitem+desdobro): 7.10 tem
//   dois desdobros, 071001 (vias e logradouros públicos) e 071002 (imóveis,
//   piscinas). Caixa d'água é do imóvel: 071002, o mesmo que as O.S. de
//   piscina 3290/3291 (03/12/2026) usaram à mão.
// - NBS: o da família de limpeza (1.1803), como os serviços 2 (limpeza) e 1
//   (dedetização) do cadastro do Omie. O 120029000 é de reparo.
// - 7.10 e 7.13: o ISS é do município do prédio (LC 116, art. 3º), que vai em
//   cCidPrestServ; pode haver retenção pelo tomador (a página marca).
const SERVICOS_NFSE = Object.freeze({
  conserto: Object.freeze({ id: "conserto", rotulo: "Conserto e manutenção de máquinas e equipamentos", curto: "Conserto de bomba e equipamento", cCodServLC116: "14.01", cCodServMun: "140101", cNbs: "120029000" }),
  limpeza: Object.freeze({ id: "limpeza", rotulo: "Limpeza e conservação de imóveis (caixa d'água, reservatório)", curto: "Limpeza de caixa d'água", cCodServLC116: "7.10", cCodServMun: "071002", cNbs: "118031000" }),
  dedetizacao: Object.freeze({ id: "dedetizacao", rotulo: "Dedetização, desinfecção e higienização", curto: "Dedetização", cCodServLC116: "7.13", cCodServMun: "071301", cNbs: "118032100" }),
});
// A linha que nasceu do preset de limpeza ou dedetização (tipo_servico,
// migration 068) é desse serviço, seja qual for o da nota.
const _SERVICO_DA_LINHA = { limpeza_reservatorio: "limpeza", dedetizacao: "dedetizacao" };
const _RX_LIMPEZA = /lavagem|limpeza|higieniza|desinfec/i;
const _RX_RESERVATORIO = /caixas?\s+d.?\s*[áa]gua|reservat[óo]rio|cisterna/i;

// O serviço que a nota sugere quando ninguém escolheu: pelo tipo do
// orçamento; num orçamento de peças, limpeza só se TODA linha cobrável é
// limpeza de caixa/reservatório (uma linha de conserto no meio = conserto).
function sugerirServico(orc, cobraveis) {
  const t = orc.tipo || "pecas";
  if (t === "limpeza_reservatorio" || t === "limpeza_dedetizacao") return "limpeza";
  if (t === "dedetizacao") return "dedetizacao";
  const ehLimpeza = (l) => l.tipo_servico
    || (_RX_LIMPEZA.test(`${l.descricao || ""} ${l.ficha_tecnica || ""}`) && _RX_RESERVATORIO.test(`${l.descricao || ""} ${l.ficha_tecnica || ""}`));
  if (cobraveis.length && cobraveis.every(ehLimpeza)) {
    const servs = new Set(cobraveis.map(l => _SERVICO_DA_LINHA[l.tipo_servico] || "limpeza"));
    return servs.size === 1 ? [...servs][0] : "limpeza";
  }
  return "conserto";
}

// Molde do pedido de venda (DANFE), copiado dos 77 pedidos faturados à mão
// lidos em 18/11/2026: o MESMO cenário fiscal em todos (o Omie calcula o
// imposto a partir dele — aqui não se calcula nada), categoria 1.01.02, a
// conta e o vendedor dos pedidos recentes, sem frete, sem baixar estoque.
// CFOP: 5.102 (venda dentro de SP) salvo o produto ter saído da última vez
// com outro — os itens com ST saem 5.405. Ver `ultimo_cfop` na migration 091.
const MOLDE_NFE = Object.freeze({
  cenario: 5961933817,
  cCodCateg: "1.01.02",
  nCodCC: 6109178168,
  codVend: 6103322480,
  cCodParc: "000",
  cfopPadrao: "5.102",
  freteModalidade: "9",        // sem frete
});

// ── Banco do boleto (23/11/2026, migration 101) ─────────────────────────────
// Quem emite escolhe. As duas contas que cobram no Omie (lidas pela API em
// 20/11/2026, docs/modulos/omie-integracao.md). Sicredi registra o boleto no
// banco sozinho (integração por API no Omie); Bradesco só depois da remessa,
// que o Pedro tira no Omie e sobe no Net Empresa — o sistema não gera remessa.
// Padrão Bradesco: é a conta das notas avulsas feitas à mão (o molde).
const BANCOS = Object.freeze({
  bradesco: { conta: 6109178168, nome: "Bradesco", remessa: true },
  sicredi:  { conta: 5960922842, nome: "Sicredi",  remessa: false },
});
const BANCO_PADRAO = "bradesco";
const bancoDaConta = (cc) => Object.keys(BANCOS).find(k => BANCOS[k].conta === Number(cc)) || null;

// ── Kill-switch ─────────────────────────────────────────────────────────────
// ⚠️ O Omie NÃO TEM AMBIENTE DE TESTE. Com as chaves no .env, um servidor
// local apontando para o banco de teste emitiria nota REAL na prefeitura para
// um orçamento de mentira. Por isso emitir exige OMIE_EMISSAO=1 explícito;
// preparar, conferir e atualizar continuam funcionando sem ele.
function emissaoLigada() {
  return String(process.env.OMIE_EMISSAO || "").trim() === "1";
}

class NotaErro extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    Object.assign(this, extra);
  }
}

// ── Classificação peça × serviço ────────────────────────────────────────────
// Só SUGESTÃO para o modal; o que vale é o que quem emite confirma e fica
// gravado em `orcamento_linhas.natureza` (migration 090).
//
// ⚠️ QUEM DECIDE É O COMEÇO DA LINHA, não uma palavra em qualquer lugar.
// Até 18/11/2026 bastava "limpeza" aparecer: "Zeolita Areia Limpeza E
// Filtragem De Piscina - Pct 25kg" (OR-000201) saía como serviço, quando é um
// saco de areia. A linha de serviço começa pelo serviço ("Conserto de…",
// "Mão de obra…", "Limpeza e regulagem…"); a de peça, pela peça. O que vem
// antes da primeira palavra ("Opção 01:", "01", "-") é pulado.
//
// "Pressostato — reparo" é serviço: depois de um travessão, o serviço pode
// vir no fim. "Fornecimento de…" é peça (é o material); "Fornecimento e
// instalação de…" é misto, e a sugestão diz peça — quem emite confirma.
// Testado contra as 507 linhas de orçamento de produção em 18/11/2026.
//
// ⚠️ "USINAGEM DO EIXO" NÃO entra: no Omie ela é produto (PRD00449) e sai
// em DANFE junto com rolamento e selo, como a General fatura hoje.
const _RX_SERVICO = /^(conserto|m[ãa]o\s+de\s+obra|manuten[çc][ãa]o|instala[çc][ãa]o|servi[çc]o|limpeza|higieniza|dedetiza|restaura|reparo|recupera|rebobina|visita|diagn[óo]stic|desentup|substitui[çc][ãa]o|troca\b|retirada|montagem|desmontagem|regulagem|ajuste|teste\s+d[eao]|calibra|vistoria|inspe[çc][ãa]o|laudo|nivelamento|despressuriza|repressuriza|drenagem|isolamento\s+e\s+despressuriza|emiss[ãa]o\s+de\s+art\b)/i;
const _RX_PREFIXO = /^(\s*(op[çc][ãa]o|item)\s*\d*\s*[:.\-–]?|\s*\d+\s*[-–.)]?\s+|\s*[-–•*]\s*)+/i;

function sugerirNatureza(linha) {
  if (linha.tipo_servico) return "servico";
  const partes = String(linha.descricao || "").split(/\s+[—–-]\s+/).map(p => p.replace(_RX_PREFIXO, "").trim());
  return partes.some(p => _RX_SERVICO.test(p)) ? "servico" : "peca";
}

// ── Valores ─────────────────────────────────────────────────────────────────
const _cent = (v) => Math.round(Number(v) * 100);

// Linhas que entram na nota: com preço e quantidade. Linha sem preço
// (valor_unitario NULL, migration 062) não é cobrada no orçamento e não pode
// ir para a nota com R$ 0,00.
function linhasCobraveis(linhas) {
  return linhas.filter(l => l.valor_unitario != null && Number(l.valor_unitario) > 0 && Number(l.quantidade) > 0);
}

// Distribui `totalCent` entre as linhas na proporção do valor de cada uma.
// O centavo que sobra do arredondamento vai para a ÚLTIMA linha, e a soma
// fecha exata. Serve aos dois casos: o valor manual do orçamento (`o.valor`,
// que sobrepõe a soma dos itens no PDF) e, na etapa 3, embutir o serviço
// nas peças.
//
// ⚠️ QUANTIDADE > 1: nota tem `qtd × unitário`, e um total rateado nem sempre
// divide pela quantidade em centavos. Quando não divide, a linha vai com
// quantidade 1 e a quantidade escrita na descrição — o valor da linha é o
// que importa e ele fecha exato; um unitário de 3 casas viraria centavo
// fantasma na soma da nota.
function _distribuir(itens, totalCent) {
  const base = itens.map(i => _cent(i.valor_unitario) * Number(i.quantidade));
  const soma = base.reduce((a, b) => a + b, 0);
  if (soma <= 0) throw new NotaErro(422, "Nenhuma linha com valor para a nota.");
  const linhaCent = base.map(b => Math.floor((b * totalCent) / soma));
  const resto = totalCent - linhaCent.reduce((a, b) => a + b, 0);
  linhaCent[linhaCent.length - 1] += resto;
  return linhaCent;
}

function ratear(itens, totalCent) {
  const linhaCent = _distribuir(itens, totalCent);
  return itens.map((i, k) => {
    const q = Number(i.quantidade);
    const tot = linhaCent[k];
    if (tot % q === 0) return { ...i, quantidade: q, unitCent: tot / q, totalCent: tot };
    return { ...i, descricao: `${q} un. — ${i.descricao}`, quantidade: 1, unitCent: tot, totalCent: tot };
  });
}

// Rateio da DANFE: o total do orçamento (peças + serviço) é distribuído SÓ
// entre as peças, na proporção do valor de cada uma — é o "serviço embutido".
//
// ⚠️ A QUANTIDADE NÃO PODE VIRAR 1 AQUI, como na NFS-e: na NF-e o item é o
// produto do cadastro (a descrição é a dele, não a nossa), e 26 válvulas
// precisam sair como 26. Quando o total da linha não divide pela quantidade
// em centavos, a linha vira DOIS itens do mesmo produto: (q−1) a u e 1 a
// u + o resto. Ex.: 26 válvulas por R$ 6.690,00 → 25 × 257,30 + 1 × 257,50.
// Unitário com centavo fracionado dependeria da configuração de casas
// decimais do Omie, que não dá para conferir sem emitir.
function ratearNfe(itens, totalCent) {
  const linhaCent = _distribuir(itens, totalCent);
  const out = [];
  itens.forEach((i, k) => {
    const q = Number(i.quantidade);
    const tot = linhaCent[k];
    if (tot % q === 0) { out.push({ ...i, quantidade: q, unitCent: tot / q, totalCent: tot }); return; }
    const u = Math.floor(tot / q);
    out.push({ ...i, quantidade: q - 1, unitCent: u, totalCent: u * (q - 1) });
    out.push({ ...i, quantidade: 1, unitCent: tot - u * (q - 1), totalCent: tot - u * (q - 1) });
  });
  return out;
}

// ── Parcelas ────────────────────────────────────────────────────────────────
// A quantidade vem do texto livre do orçamento ("Via boleto bancário
// parcelado em 2x", "em 02 vezes", "em duas vezes", "até 03 vezes" — os que
// existem em produção em 18/11/2026). É só o ponto de partida: o modal deixa
// mudar a quantidade e cada vencimento.
//
// O CALENDÁRIO PADRÃO É O DAS NOTAS FEITAS À MÃO (OS 3198–3207 e pedidos
// 854–864): 1ª parcela 5 dias depois da emissão; as seguintes, uma por mês
// no dia da emissão. Valores iguais, o centavo que sobra na última. Boleto.
//
// Parcela única segue à vista (`000`), como até aqui. Mais de uma vai com o
// código `999`, o único que o Omie aceita com a lista de vencimentos.
const MAX_PARCELAS = 12;
const _NUM_EXTENSO = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

function parcelasDoTexto(txt) {
  const s = String(txt || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let m = s.match(/(\d{1,2})\s*(x\b|vezes|parcelas)/);
  let n = m ? Number(m[1]) : null;
  if (!n) {
    m = s.match(/\b(uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(vezes|parcelas)/);
    n = m ? _NUM_EXTENSO[m[1]] : null;
  }
  return n && n >= 1 && n <= MAX_PARCELAS ? n : 1;
}

function _hojeIso() {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function _isoMaisDias(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  const x = new Date(Date.UTC(a, m - 1, d + n));
  return x.toISOString().slice(0, 10);
}
// Mesmo dia, N meses depois; dia que não existe no mês cai no último (31/01 → 28/02).
function _isoMaisMeses(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  const x = new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo)));
  return x.toISOString().slice(0, 10);
}
const _isoBR = (iso) => iso.split("-").reverse().join("/");

function vencimentosPadrao(n, hoje = _hojeIso()) {
  return Array.from({ length: n }, (_, k) => (k === 0 ? _isoMaisDias(hoje, 5) : _isoMaisMeses(hoje, k)));
}

// `pedido` = { parcelas, vencimentos?, banco?, boleto? } do modal, ou nada
// (vale o texto do orçamento, o calendário padrão, o Bradesco e o boleto
// ligado). Devolve a lista pronta e, se houver, o erro que bloqueia a emissão.
//
// ⚠️ A PARCELA ÚNICA TAMBÉM TEM VENCIMENTO (23/11/2026). Antes, à vista ia
// com `000` e o Omie decidia a data; com o boleto junto, quem emite escolhe
// (padrão: 5 dias, como a 1ª parcela das notas feitas à mão) e ela vai com
// `999` e uma parcela só. A primeira nota à vista em produção confirma.
function montarPagamento(orc, totalCent, pedido, hoje = _hojeIso()) {
  const doOrcamento = parcelasDoTexto(orc.forma_pagamento);
  let n = Number(pedido?.parcelas);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PARCELAS) n = doOrcamento;
  const veio = Array.isArray(pedido?.vencimentos) && pedido.vencimentos.length === n ? pedido.vencimentos.map(String) : null;
  const venc = veio || vencimentosPadrao(n, hoje);
  const banco = BANCOS[pedido?.banco] ? pedido.banco : BANCO_PADRAO;
  const boleto = pedido?.boleto !== false;

  let erro = null;
  for (let k = 0; k < n && !erro; k++) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(venc[k]) || Number.isNaN(Date.parse(venc[k]))) erro = `Vencimento da parcela ${k + 1} inválido.`;
    else if (venc[k] < hoje) erro = n === 1 ? "O vencimento é antes de hoje." : `A parcela ${k + 1} vence antes de hoje.`;
    else if (k > 0 && venc[k] <= venc[k - 1]) erro = `A parcela ${k + 1} precisa vencer depois da ${k}.`;
  }

  const base = Math.floor(Math.max(totalCent, 0) / n);
  const lista = Array.from({ length: n }, (_, k) => ({
    numero: k + 1,
    vencimento: venc[k],
    valorCent: k === n - 1 ? Math.max(totalCent, 0) - base * (n - 1) : base,
  }));
  // Percentual com 4 casas; o da última fecha 100 exato.
  let acum = 0;
  for (const p of lista) {
    if (p.numero < n) { p.percentual = totalCent > 0 ? Math.round((p.valorCent / totalCent) * 1e6) / 1e4 : 0; acum += p.percentual; }
    else p.percentual = Math.round((100 - acum) * 1e4) / 1e4;
  }
  return {
    parcelas: n,
    do_orcamento: doOrcamento,
    banco,
    conta: BANCOS[banco].conta,
    boleto,
    erro,
    lista: lista.map(p => ({ numero: p.numero, vencimento: p.vencimento, valor: p.valorCent / 100, percentual: p.percentual })),
  };
}

function totalDoOrcamentoCent(orc, cobraveis) {
  if (orc.valor != null) return _cent(orc.valor);
  return cobraveis.reduce((a, l) => a + _cent(l.valor_unitario) * Number(l.quantidade), 0);
}

// ── Itens editados só na nota (30/11/2026) ──────────────────────────────────
// Pedido do Pedro: editar descrição, quantidade e unitário NA NOTA, sem mudar
// o orçamento (que o cliente aprovou). A edição mora no rascunho
// (`nota_rascunho.itens_editados = { base, lista }`), item por item na ordem
// dos itens calculados, e vale só enquanto o orçamento produzir os MESMOS
// itens (`base`): mudou uma linha, o tipo, o produto ou o total manual, a
// edição para de valer e a página avisa. Sem isso uma linha nova no orçamento
// ficaria fora da nota sem ninguém ver.
// DANFE: a descrição é a do produto do Omie, então só quantidade e unitário.
function _baseItens(tipo, itens) {
  const base = JSON.stringify({
    t: tipo,
    i: itens.map(i => [i.id, i.descricao, i.ficha_tecnica || null, i.omie_produto_codigo || null, Number(i.quantidade), i.unitCent]),
  });
  return crypto.createHash("sha1").update(base).digest("hex").slice(0, 16);
}

function _aplicarEditados(tipo, itens, base, ed) {
  if (!ed || !Array.isArray(ed.lista)) return { estado: null, itens };
  if (ed.base !== base || ed.lista.length !== itens.length) return { estado: "velho", itens };
  return {
    estado: "ativo",
    itens: itens.map((i, k) => {
      const e = ed.lista[k];
      const q = Number(e.quantidade);
      const u = Number(e.unitCent);
      return {
        ...i,
        ...(tipo === "nfse" ? { descricao: e.descricao, ficha_tecnica: e.ficha_tecnica || null } : {}),
        quantidade: q, unitCent: u, totalCent: Math.round(q * u),
      };
    }),
  };
}

// A lista que veio da página, conferida. `calc` = os itens calculados agora.
function _lerEditados(tipo, lista, calc) {
  if (!Array.isArray(lista) || lista.length !== calc.length) {
    throw new NotaErro(409, "Os itens da nota mudaram enquanto você editava. Recarregue a página e edite de novo.");
  }
  return lista.map((e, k) => {
    const q = Number(String(e?.quantidade ?? "").replace(",", "."));
    if (!Number.isFinite(q) || q <= 0 || q > 1e6 || Math.round(q * 10000) !== q * 10000) throw new NotaErro(400, `Item ${k + 1}: quantidade inválida.`);
    const v = Number(String(e?.valor_unitario ?? "").replace(",", "."));
    const u = Math.round(v * 100);
    if (!Number.isFinite(v) || u <= 0 || u > 1e11) throw new NotaErro(400, `Item ${k + 1}: unitário inválido.`);
    if (tipo === "nfe") return { quantidade: q, unitCent: u };
    const descricao = String(e?.descricao ?? "").trim();
    if (!descricao) throw new NotaErro(400, `Item ${k + 1}: a descrição não pode ficar vazia.`);
    if (descricao.length > 500) throw new NotaErro(400, `Item ${k + 1}: descrição longa demais (até 500 caracteres).`);
    const ficha = String(e?.ficha_tecnica ?? "").trim();
    if (ficha.length > 3000) throw new NotaErro(400, `Item ${k + 1}: a lista de serviços passou de 3.000 caracteres.`);
    return { descricao, ficha_tecnica: ficha || null, quantidade: q, unitCent: u };
  });
}

// ── A nota e o orçamento dela (migration 120) ───────────────────────────────
// ⚠️ NOTA É NOTA, ORÇAMENTO É ORÇAMENTO (07/12/2026). Até a 120 a nota era um
// punhado de colunas em `orcamentos`, e a nota sem orçamento era um orçamento
// falso já aprovado — que apareceu como "Pode executar" na tela do técnico.
// Agora tudo aqui trabalha com o id da NOTA (`notas.id`). O que é do
// orçamento (status, total manual, forma de pagamento, cliente avulso, as
// linhas) vem dele quando a nota tem um; a nota sem orçamento tem os itens
// em `nota_linhas`.
//
// O objeto `orc` que as funções recebem é a nota com o orçamento por baixo,
// e os campos da nota mantêm o nome antigo (`nota_status`, `nota_numero`…),
// que é o que a página e as listas sempre leram. `id` é o da nota;
// `orcamento_id` o do orçamento (NULL = sem orçamento); `numero` o do
// orçamento (OR-…) e `nota_codigo` o NT-… da nota sem orçamento.
const _SELECT_NOTA = `
  SELECT n.id, n.orcamento_id, n.numero AS nota_codigo, n.omie_integracao, n.criado_em AS nota_criada_em,
         n.tipo AS nota_tipo, n.status AS nota_status, n.numero_nf AS nota_numero, n.url AS nota_url,
         n.valor AS nota_valor, n.erro AS nota_erro, n.solicitada_em AS nota_solicitada_em,
         n.emitida_em AS nota_emitida_em, n.emitida_por AS nota_emitida_por,
         n.conta_corrente AS nota_conta_corrente, n.emails AS nota_emails, n.rascunho AS nota_rascunho,
         n.boleto_status, n.boleto_erro, n.boleto_atualizado_em,
         n.omie_os_codigo, n.omie_pedido_codigo, n.omie_nf_codigo,
         o.numero, o.status, o.valor, o.tipo, o.forma_pagamento,
         o.cliente_nome, o.cliente_documento, o.cliente_endereco, o.cliente_email,
         COALESCE(o.condominio_id, n.condominio_id) AS condominio_id,
         c.nome AS condo_nome, c.nome_fantasia AS condo_fantasia, c.cnpj AS condo_cnpj,
         c.endereco AS condo_endereco, c.bairro AS condo_bairro, c.cidade AS condo_cidade,
         c.uf AS condo_uf, c.cep AS condo_cep, c.email AS condo_email,
         c.omie_cliente_codigo, u.nome AS nota_emitida_por_nome
    FROM notas n
    LEFT JOIN orcamentos o ON o.id = n.orcamento_id
    LEFT JOIN condominios c ON c.id = COALESCE(o.condominio_id, n.condominio_id)
    LEFT JOIN usuarios u ON u.id = n.emitida_por`;

// Onde moram as linhas desta nota: as do orçamento, ou as dela.
function _tabLinhas(orc) {
  return orc.orcamento_id
    ? { tabela: "orcamento_linhas", dono: "orcamento_id", id: orc.orcamento_id }
    : { tabela: "nota_linhas", dono: "nota_id", id: orc.id };
}

async function _carregar(notaId, db = pool) {
  const r = await db.query(`${_SELECT_NOTA} WHERE n.id = $1`, [notaId]);
  if (!r.rowCount) throw new NotaErro(404, "Nota não encontrada.");
  const orc = r.rows[0];
  const t = _tabLinhas(orc);
  const l = await db.query(
    `SELECT id, descricao, ficha_tecnica, quantidade, valor_unitario,
            ${t.tabela === "orcamento_linhas" ? "tipo_servico" : "NULL::text AS tipo_servico"}, natureza, omie_produto_codigo
       FROM ${t.tabela} WHERE ${t.dono} = $1 ORDER BY id`,
    [t.id]
  );
  const b = await db.query(
    `SELECT omie_titulo, parcela, to_char(vencimento, 'YYYY-MM-DD') AS vencimento, valor, nosso_numero, gerado, erro
       FROM nota_boletos WHERE nota_id = $1 ORDER BY parcela, omie_titulo`,
    [notaId]
  );
  orc._boletos = b.rows;
  return { orc, linhas: l.rows };
}

// A nota do orçamento: acha a que existe ou cria a dele (vazia, em rascunho).
// Uma por orçamento (UNIQUE). O código de integração é ORC-<orçamento>, o
// mesmo que as notas emitidas antes da 120 usaram no Omie.
async function notaDoOrcamento(orcId, usuarioId = null) {
  const o = await pool.query(`SELECT id FROM orcamentos WHERE id = $1`, [orcId]);
  if (!o.rowCount) throw new NotaErro(404, "Orçamento não encontrado.");
  await pool.query(
    `INSERT INTO notas (orcamento_id, omie_integracao, criado_por) VALUES ($1, 'ORC-' || $1::int, $2)
     ON CONFLICT DO NOTHING`,
    [orcId, usuarioId]
  );
  const r = await pool.query(`SELECT id FROM notas WHERE orcamento_id = $1`, [orcId]);
  if (!r.rowCount) throw new NotaErro(409, "Não consegui abrir a nota deste orçamento.");
  return r.rows[0].id;
}

// Nota sem orçamento (02/12/2026, maquete /dev/_nota-avulsa-preview.html):
// nasce no "Salvar", inteira, numa transação — prédio + itens. Numerada NT-…
// pela mesma sequência do OR- (nunca repete número). `linhas` já validadas
// pela rota: { descricao, qtd, vu, natureza, produto }.
// `rascunho` (17/12/2026, página única): o que a página em branco já decidiu —
// serviço da NFS-e, ISS retido, cobrança, e-mails, informações adicionais —
// grava junto, na mesma transação; vazio = sem rascunho, como antes.
async function criarSemOrcamento({ condominioId, linhas, usuarioId, rascunho = null }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const c = await client.query("SELECT 1 FROM condominios WHERE id = $1", [condominioId]);
    if (!c.rowCount) throw new NotaErro(400, "Prédio não encontrado.");
    const num = (await client.query(`SELECT 'NT-' || LPAD(nextval('orcamento_numero_seq')::text, 6, '0') AS n`)).rows[0].n;
    let rasc = null;
    if (rascunho && Object.keys(rascunho).length) {
      const nome = usuarioId ? (await client.query("SELECT nome FROM usuarios WHERE id = $1", [usuarioId])).rows[0]?.nome || null : null;
      rasc = { ...rascunho, salvo_em: new Date().toISOString(), salvo_por: usuarioId || null, salvo_por_nome: nome };
    }
    const n = await client.query(
      `INSERT INTO notas (numero, condominio_id, omie_integracao, criado_por, rascunho) VALUES ($1, $2, $1, $3, $4::jsonb) RETURNING id`,
      [num, condominioId, usuarioId, rasc ? JSON.stringify(rasc) : null]);
    for (const l of linhas) {
      await client.query(
        `INSERT INTO nota_linhas (nota_id, descricao, quantidade, valor_unitario, natureza, omie_produto_codigo)
         VALUES ($1, $2, $3, $4, $5::varchar, $6::bigint)`,
        [n.rows[0].id, l.descricao, l.qtd, l.vu, l.natureza, l.produto]);
    }
    await client.query("COMMIT");
    return { id: n.rows[0].id, numero: num };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally { client.release(); }
}

// Descartar a nota sem orçamento (o rascunho em Financeiro → Notas). Nota já
// pedida ao Omie não some. A nota de orçamento não se apaga por aqui: o
// rascunho dela se descarta (descartarRascunho) e ela continua do orçamento.
async function apagarSemOrcamento(notaId) {
  const r = await pool.query(`SELECT orcamento_id, status FROM notas WHERE id = $1`, [notaId]);
  if (!r.rowCount) throw new NotaErro(404, "Nota não encontrada.");
  if (r.rows[0].orcamento_id) throw new NotaErro(409, "Esta nota é de um orçamento: descarte o rascunho em vez de apagar.");
  if (["emitida", "processando"].includes(r.rows[0].status)) throw new NotaErro(409, "Esta nota já foi pedida ao Omie: não dá para apagar.");
  await pool.query(`DELETE FROM notas WHERE id = $1`, [notaId]);
  return { ok: true };
}

function _resumoNota(orc) {
  const banco = bancoDaConta(orc.nota_conta_corrente);
  return {
    nota_tipo: orc.nota_tipo, nota_status: orc.nota_status, nota_numero: orc.nota_numero,
    nota_url: orc.nota_url, nota_valor: orc.nota_valor, nota_erro: orc.nota_erro,
    nota_solicitada_em: orc.nota_solicitada_em, nota_emitida_em: orc.nota_emitida_em,
    nota_emitida_por_nome: orc.nota_emitida_por_nome || null, omie_os_codigo: orc.omie_os_codigo,
    omie_pedido_codigo: orc.omie_pedido_codigo || null,
    nota_conta_corrente: orc.nota_conta_corrente || null,
    nota_emails: orc.nota_emails || null,
    banco: banco ? BANCOS[banco].nome : null,
    remessa: banco ? BANCOS[banco].remessa : null,
    boleto_status: orc.boleto_status || null, boleto_erro: orc.boleto_erro || null,
    boletos: (orc._boletos || []).map(b => ({
      omie_titulo: String(b.omie_titulo), parcela: b.parcela, vencimento: b.vencimento, valor: b.valor == null ? null : Number(b.valor),
      nosso_numero: b.nosso_numero, gerado: b.gerado, erro: b.erro,
    })),
  };
}

// Tudo o que o modal precisa para mostrar a prévia, SEM falar com o Omie.
// `bloqueio` é a frase que explica por que não dá para emitir — o modal
// mostra e desabilita o botão; a rota de emitir repete a mesma checagem.
//
// `naturezas` e `escolhas` ({ [linha_id]: ... }) são o que está marcado no
// modal e ainda não foi gravado; sem eles vale o que está no banco.
// `prodInfo` = Map codigo_produto → produto do catálogo (para a prévia mostrar
// o que é e o CFOP); a função é síncrona e não consulta nada.
// `pagamento` = { parcelas, vencimentos? } marcado no modal (ver montarPagamento).
function _conferir(orc, linhas, naturezas, escolhas, prodInfo = new Map(), pagamento = null) {
  const comNatureza = linhas.map(l => {
    const escolhido = escolhas && Object.prototype.hasOwnProperty.call(escolhas, l.id) ? escolhas[l.id] : l.omie_produto_codigo;
    const cod = escolhido ? Number(escolhido) : null;
    return {
      ...l,
      natureza: naturezas?.[l.id] || l.natureza || null,
      natureza_sugerida: sugerirNatureza(l),
      omie_produto_codigo: cod,
      produto: cod ? prodInfo.get(cod) || { codigo_produto: cod, descricao: null } : null,
    };
  });
  const cobraveis = linhasCobraveis(comNatureza);
  let totalCent = totalDoOrcamentoCent(orc, cobraveis);
  const efetiva = (l) => l.natureza || l.natureza_sugerida;
  const pecas = cobraveis.filter(l => efetiva(l) === "peca");
  const temPeca = pecas.length > 0;
  const tipo = temPeca ? "nfe" : "nfse";

  let bloqueio = null;
  // O produto da peça é do ORÇAMENTO: o modal mostra esses dois como
  // pendência, com o atalho para resolver, e não como bloqueio (23/11/2026).
  let bloqueioPendencia = false;
  // Nota sem orçamento não tem aprovação a conferir: quem a lança é o escritório.
  if (orc.orcamento_id && orc.status !== "aprovado") bloqueio = "Só orçamento aprovado vira nota.";
  else if (orc.nota_status === "emitida") bloqueio = "Esta nota já foi emitida.";
  // O código de integração (ORC-<id> / NT-…) já pertence à OS/pedido
  // cancelado no Omie; reemitir pelo sistema acharia ele de novo. Nota nova é no Omie.
  else if (orc.nota_status === "cancelada") bloqueio = "Esta nota foi cancelada no Omie — uma nova precisa ser emitida por lá.";
  else if (orc.nota_status === "processando") bloqueio = "Esta nota está sendo processada — use Atualizar.";
  else if (!cobraveis.length || totalCent <= 0) bloqueio = "Nenhuma linha com valor para a nota.";
  // Uma tentativa anterior que falhou deixou uma OS (ou um pedido) no Omie, e
  // agora a classificação pede a outra nota. Seguir criaria o segundo
  // documento para o mesmo orçamento — duas notas.
  else if (tipo === "nfe" && orc.omie_os_codigo) bloqueio = "Uma tentativa anterior já criou uma OS (NFS-e) no Omie para esta nota. Confira no Omie antes de emitir como DANFE.";
  else if (tipo === "nfse" && orc.omie_pedido_codigo) bloqueio = "Uma tentativa anterior já criou um pedido de venda (DANFE) no Omie para esta nota. Confira no Omie antes de emitir como NFS-e.";
  else if (!orc.condominio_id && !String(orc.cliente_documento || "").replace(/\D/g, "")) bloqueio = "Cliente sem CPF/CNPJ.";
  else if (orc.condominio_id && !String(orc.condo_cnpj || "").replace(/\D/g, "")) bloqueio = "Condomínio sem CNPJ no cadastro.";
  // CFOP 5.xxx é venda dentro do estado. Fora de SP seria 6.xxx, com outra
  // tributação — não está no molde, e errar isso é nota errada.
  else if (tipo === "nfe" && orc.condominio_id && orc.condo_uf && String(orc.condo_uf).toUpperCase() !== "SP") bloqueio = "Cliente fora de SP: a DANFE muda de CFOP (6.xxx) — por enquanto, emita no Omie.";
  else if (tipo === "nfe" && pecas.some(l => !l.omie_produto_codigo)) { bloqueio = "Escolha o produto do Omie de cada peça."; bloqueioPendencia = true; }
  else if (tipo === "nfe" && pecas.some(l => l.produto?.inativo)) { bloqueio = "Um dos produtos escolhidos está inativo no Omie — escolha outro."; bloqueioPendencia = true; }

  let itens = [];
  if (totalCent > 0) {
    if (tipo === "nfe") itens = ratearNfe(pecas, totalCent);
    else if (cobraveis.length) itens = ratear(cobraveis, totalCent);
  }
  // Itens editados só na nota (30/11/2026): por cima dos calculados, enquanto
  // o orçamento não mudar. O total da nota passa a ser a soma deles — e a
  // cobrança (parcelas, boleto) é montada depois, já com esse total.
  const itensBase = _baseItens(tipo, itens);
  const ed = _aplicarEditados(tipo, itens, itensBase, orc.nota_rascunho && orc.nota_rascunho.itens_editados);
  const totalCalcCent = totalCent;
  if (ed.estado === "ativo") {
    itens = ed.itens;
    totalCent = itens.reduce((a, i) => a + i.totalCent, 0);
  }

  const pag = montarPagamento(orc, totalCent, pagamento);
  if (!bloqueio && pag.erro) bloqueio = pag.erro;

  // O serviço da NFS-e: o escolhido na página (rascunho) ou o sugerido.
  const rascServ = orc.nota_rascunho && orc.nota_rascunho.servico;
  const servicoSugerido = sugerirServico(orc, cobraveis);
  const servicoNota = SERVICOS_NFSE[rascServ] ? rascServ : servicoSugerido;
  const servicoDoItem = (i) => _SERVICO_DA_LINHA[i.tipo_servico] || servicoNota;
  const base = (ls) => ls.reduce((a, l) => a + _cent(l.valor_unitario) * Number(l.quantidade), 0);
  const somaLinhasCent = base(cobraveis);
  const servicoCent = tipo === "nfe" ? base(cobraveis.filter(l => efetiva(l) !== "peca")) : 0;

  return {
    tipo,
    bloqueio,
    bloqueio_pendencia: bloqueioPendencia,
    linhas: comNatureza.map(l => ({
      id: l.id, descricao: l.descricao, quantidade: l.quantidade, valor_unitario: l.valor_unitario,
      natureza: l.natureza, natureza_sugerida: l.natureza_sugerida,
      cobravel: cobraveis.some(c => c.id === l.id),
      omie_produto_codigo: l.omie_produto_codigo, produto: l.produto,
    })),
    itens: itens.map(i => ({
      linha_id: i.id, descricao: tipo === "nfe" && i.produto?.descricao ? i.produto.descricao : i.descricao,
      quantidade: i.quantidade, valor_unitario: i.unitCent / 100, total: i.totalCent / 100,
      // NFS-e: a ficha técnica vai junto na nota (descServNfse); a prévia mostra.
      ...(tipo === "nfse" && i.ficha_tecnica ? { ficha_tecnica: i.ficha_tecnica } : {}),
      ...(tipo === "nfse" ? { servico: servicoDoItem(i) } : {}),
      ...(tipo === "nfe" ? {
        codigo_produto: i.omie_produto_codigo || null, codigo: i.produto?.codigo || null,
        ncm: i.produto?.ncm || null, cfop: i.produto?.cfop || MOLDE_NFE.cfopPadrao,
      } : {}),
    })),
    // O serviço da NFS-e (16/12/2026): o da nota, se foi escolhido ou
    // sugerido, e se o ISS vai retido. Item com tipo_servico leva o dele.
    servico: tipo === "nfse" ? {
      ...SERVICOS_NFSE[servicoNota], sugerido: servicoSugerido, escolhido: Boolean(SERVICOS_NFSE[rascServ]),
    } : null,
    servicos_opcoes: Object.values(SERVICOS_NFSE),
    iss_retido: Boolean(orc.nota_rascunho && orc.nota_rascunho.iss_retido),
    total: totalCent / 100,
    // NFS-e: o valor manual do orçamento sobrepõe a soma. DANFE: além disso,
    // o serviço some como linha e entra no preço das peças.
    rateado: ed.estado === "ativo" ? false
      : tipo === "nfe" ? totalCent !== base(pecas) : orc.valor != null && somaLinhasCent !== totalCent,
    // "ativo": a nota usa os itens editados nela; "velho": havia edição, mas
    // o orçamento mudou depois e ela deixou de valer (a nota voltou a seguir
    // o orçamento); null: sem edição.
    itens_editados: ed.estado,
    itens_base: itensBase,
    total_do_orcamento: totalCalcCent / 100,
    servico_embutido: servicoCent / 100,
    pagamento: {
      parcelas: pag.parcelas, do_orcamento: pag.do_orcamento, forma_pagamento: orc.forma_pagamento || null, lista: pag.lista,
      banco: pag.banco, conta: pag.conta, boleto: pag.boleto, remessa: BANCOS[pag.banco].remessa,
      bancos: Object.entries(BANCOS).map(([k, b]) => ({ id: k, nome: b.nome, remessa: b.remessa })),
    },
    cliente: orc.condominio_id
      ? { nome: orc.condo_fantasia || orc.condo_nome, documento: orc.condo_cnpj, omie_codigo: orc.omie_cliente_codigo || null }
      : { nome: orc.cliente_nome, documento: orc.cliente_documento, omie_codigo: null },
    emissao_ligada: emissaoLigada(),
    nota: _resumoNota(orc),
  };
}

// Prévia completa: a conferência + o que só o catálogo sabe (o produto
// escolhido e as sugestões de cada peça). Ainda não fala com o Omie — o
// catálogo é a cópia local; se passou de 24 h, ela se atualiza por trás.
async function preparar(notaId, naturezas, escolhas, pagamento) {
  const { orc, linhas } = await _carregar(notaId);
  return _prepararDe(orc, linhas, naturezas, escolhas, pagamento);
}

// O corpo da prévia, para a nota gravada (preparar) e para a que ainda está
// só na tela (prepararNova).
async function _prepararDe(orc, linhas, naturezas, escolhas, pagamento) {
  // Sem cobrança na chamada, vale a do rascunho salvo (migration 104).
  const rasc = orc.nota_rascunho || null;
  if (!pagamento && rasc && rasc.pagamento) pagamento = rasc.pagamento;
  const cods = linhas.map(l => (escolhas && escolhas[l.id]) || l.omie_produto_codigo).filter(Boolean);
  let prodInfo = new Map();
  let cat = null;
  try {
    cat = await catalogo.sincronizarSeVelho();
    prodInfo = await catalogo.porCodigos(cods);
  } catch (e) {
    // Sem a tabela (091 não aplicada) ou sem Omie, a NFS-e continua.
    console.error("[nota] catálogo indisponível:", e.message);
  }
  const conf = _conferir(orc, linhas, naturezas, escolhas, prodInfo, pagamento);

  // Sugestões só para as linhas que hoje contam como peça.
  const pecas = conf.linhas.filter(l => l.cobravel && (l.natureza || l.natureza_sugerida) === "peca");
  if (cat && pecas.length) {
    try {
      const sug = await catalogo.sugerir(pecas.map(l => l.descricao));
      for (const l of pecas) l.sugestoes = sug[l.descricao] || [];
    } catch (e) {
      console.error("[nota] sugestão falhou:", e.message);
    }
  }
  conf.catalogo = cat;
  conf.emails = await destinatarios(orc);
  // O cliente pode ter sido achado no Omie agora, pelo CNPJ (destinatarios).
  if (orc.condominio_id && orc.omie_cliente_codigo && conf.cliente && !conf.cliente.omie_codigo) conf.cliente.omie_codigo = orc.omie_cliente_codigo;
  // A página da nota (23/11/2026): cabeçalho do orçamento, destinatário
  // completo, o rascunho salvo e a simulação de impostos ainda válida.
  // A nota (migration 120) e o orçamento dela, se houver. Sem orçamento,
  // `orcamento` é null e `numero` é o NT-….
  conf.id = orc.id;
  conf.numero = orc.nota_codigo || null;
  conf.sem_orcamento = !orc.orcamento_id;
  conf.criado_em = orc.nota_criada_em || null;
  conf.condominio_id = orc.condominio_id || null;
  conf.orcamento = orc.orcamento_id
    ? { id: orc.orcamento_id, numero: orc.numero || null, status: orc.status, condominio_id: orc.condominio_id || null }
    : null;
  conf.destinatario = _destinatario(orc);
  conf.rascunho = rasc ? {
    emails: rasc.emails ?? null,
    info_adicional: rasc.info_adicional ?? null,
    salvo_em: rasc.salvo_em || null,
    salvo_por_nome: rasc.salvo_por_nome || null,
    tem_pagamento: Boolean(rasc.pagamento),
  } : null;
  conf.info_adicional_padrao = _infoPadrao(orc);
  const imp = rasc && rasc.impostos;
  conf.impostos = imp && imp.assinatura === _assinaturaImpostos(orc, conf) ? imp : null;
  conf.impostos_vencidos = Boolean(imp && !conf.impostos);
  return conf;
}

// ── Página da nota: rascunho e impostos (23/11/2026, migration 104) ─────────
function _infoPadrao(orc) {
  // Nota sem orçamento: não há orçamento para citar na nota.
  if (!orc.orcamento_id) return "";
  return orc.numero ? `Orçamento ${orc.numero}` : "";
}

function _destinatario(orc) {
  if (orc.condominio_id) {
    return {
      nome: orc.condo_nome || null, fantasia: orc.condo_fantasia || null, documento: orc.condo_cnpj || null,
      endereco: orc.condo_endereco || null, bairro: orc.condo_bairro || null, cidade: orc.condo_cidade || null,
      uf: orc.condo_uf || null, cep: orc.condo_cep || null, omie_codigo: orc.omie_cliente_codigo || null,
      condominio_id: orc.condominio_id,
    };
  }
  return {
    nome: orc.cliente_nome || null, documento: orc.cliente_documento || null,
    endereco: orc.cliente_endereco || null, omie_codigo: null, condominio_id: null,
  };
}

// O que muda o imposto: o cliente, o tipo e cada item (produto, quantidade,
// valor). A simulação guardada só vale para a mesma assinatura.
function _assinaturaImpostos(orc, conf) {
  const base = JSON.stringify({
    c: orc.omie_cliente_codigo || null, uf: orc.condo_uf || null, t: conf.tipo,
    ...(conf.tipo === "nfse" ? { s: (conf.itens || []).map(i => i.servico || null), r: Boolean(conf.iss_retido) } : {}),
    i: (conf.itens || []).map(i => [i.codigo_produto || null, Number(i.quantidade), Number(i.valor_unitario)]),
  });
  return crypto.createHash("sha1").update(base).digest("hex").slice(0, 16);
}

const _RASC_EDITAVEL = (orc) => !orc.nota_status || orc.nota_status === "erro";

// Salva o que a página tem (cobrança, e-mails, informações adicionais) por
// cima do rascunho, sem apagar a simulação de impostos.
async function salvarRascunho(notaId, usuario, { pagamento, emails, info_adicional, itens, servico, iss_retido } = {}) {
  const { orc, linhas } = await _carregar(notaId);
  if (!_RASC_EDITAVEL(orc)) throw new NotaErro(409, "Esta nota já foi pedida ao Omie: o rascunho não muda mais.");
  // Itens editados só na nota: null volta a seguir o orçamento. A lista é
  // conferida contra os itens que o orçamento produz agora (sem a edição).
  let itensEditados;
  if (itens === null) itensEditados = null;
  else if (itens !== undefined) {
    const calc = _conferir({ ...orc, nota_rascunho: null }, linhas, null, null, new Map(), null);
    if (!calc.itens.length) throw new NotaErro(409, "Nenhum item com valor para editar.");
    itensEditados = { base: calc.itens_base, lista: _lerEditados(calc.tipo, itens, calc.itens) };
  }
  let nome = usuario?.nome || null;
  if (!nome && usuario?.id) nome = (await pool.query("SELECT nome FROM usuarios WHERE id = $1", [usuario.id])).rows[0]?.nome || null;
  const patch = { salvo_em: new Date().toISOString(), salvo_por: usuario?.id || null, salvo_por_nome: nome };
  if (pagamento !== undefined) patch.pagamento = pagamento;
  if (emails !== undefined) patch.emails = emails == null ? null : String(emails).slice(0, 1000);
  if (info_adicional !== undefined) patch.info_adicional = info_adicional == null ? null : String(info_adicional).slice(0, 1500);
  if (itensEditados !== undefined) patch.itens_editados = itensEditados;
  // O serviço da NFS-e: null volta à sugestão.
  if (servico !== undefined) {
    if (servico !== null && !SERVICOS_NFSE[servico]) throw new NotaErro(400, "Serviço inválido.");
    patch.servico = servico;
  }
  if (iss_retido !== undefined) patch.iss_retido = Boolean(iss_retido);
  await pool.query(
    `UPDATE notas SET rascunho = COALESCE(rascunho, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
    [notaId, JSON.stringify(patch)]
  );
  return { salvo_em: patch.salvo_em, salvo_por_nome: patch.salvo_por_nome };
}

async function descartarRascunho(notaId) {
  const { orc } = await _carregar(notaId);
  if (!_RASC_EDITAVEL(orc)) throw new NotaErro(409, "Esta nota já foi pedida ao Omie: não há rascunho para descartar.");
  await pool.query(`UPDATE notas SET rascunho = NULL WHERE id = $1`, [notaId]);
  return preparar(notaId);
}

// Os impostos antes de emitir.
// DANFE: SimularImpostos do Omie (só leitura, não cria nada lá), com o
// cliente do Omie e o MESMO cenário fiscal do pedido. Testado em 23/11/2026:
// a General é do Simples Nacional, o Omie devolve CSOSN 102 e PIS/COFINS
// CST 08, tudo zerado — a nota não destaca imposto. A tela mostra isso.
// NFS-e: o Omie não tem simulação da OS (o ISS sai no ConsultarOS, depois
// de incluída). A tela diz o que é sabido (o serviço escolhido na página e
// se o ISS vai retido) e que o valor vem com a nota.
async function conferirImpostos(notaId) {
  const conf = await preparar(notaId);
  const { orc } = await _carregar(notaId);
  const assinatura = _assinaturaImpostos(orc, conf);
  const antes = orc.nota_rascunho && orc.nota_rascunho.impostos;
  if (antes && antes.assinatura === assinatura) return antes;
  if (conf.tipo === "nfe" && antes && antes.em && Date.now() - new Date(antes.em).getTime() < 65e3) {
    throw new NotaErro(429, "O Omie recusa a mesma consulta em menos de um minuto. Tente de novo em instantes.");
  }
  const imp = await _impostosDe(orc, conf, assinatura);
  await pool.query(
    `UPDATE notas SET rascunho = COALESCE(rascunho, '{}'::jsonb) || jsonb_build_object('impostos', $2::jsonb) WHERE id = $1`,
    [notaId, JSON.stringify(imp)]
  );
  return imp;
}

// A simulação (DANFE) ou o que se sabe (NFS-e), sem gravar nada.
async function _impostosDe(orc, conf, assinatura) {
  let imp;
  if (conf.tipo === "nfse") {
    imp = {
      tipo: "nfse", assinatura, em: new Date().toISOString(),
      servico: conf.servico ? `${conf.servico.cCodServLC116} · código municipal ${conf.servico.cCodServMun}` : null,
      iss_retido: Boolean(conf.iss_retido),
    };
  } else {
    if (conf.itens.some(i => !i.codigo_produto)) throw new NotaErro(409, "Escolha o produto do Omie de cada peça antes de conferir os impostos.");
    if (!conf.itens.length) throw new NotaErro(409, "Nenhum item para conferir.");
    const param = {
      consumidor_final: "S",
      frete_simul: { valor_frete: 0, valor_seguro: 0, outras_despesas: 0 },
      det_simul: conf.itens.map((i, k) => ({
        codigo_cenario_impostos_item: MOLDE_NFE.cenario,
        produto_simul: { codigo_produto: Number(i.codigo_produto), codigo_item_integracao: `${i.linha_id}-${k + 1}`, quantidade: i.quantidade, valor_unitario: i.valor_unitario },
      })),
    };
    if (orc.omie_cliente_codigo) param.codigo_cliente = Number(orc.omie_cliente_codigo);
    else {
      // Sem o cliente no Omie (ele é cadastrado na emissão), a simulação
      // precisa do município pelo código IBGE. Só São Paulo é conhecido aqui.
      const cid = String(orc.condo_cidade || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
      if (String(orc.condo_uf || "").toUpperCase() !== "SP" || cid !== "SAO PAULO") {
        throw new NotaErro(409, "O cliente ainda não está no Omie (é cadastrado na emissão): a simulação de impostos fica para depois.");
      }
      param.cliente_simul = { clientes_contribuinte: "N", clientes_estado: "SP", cidades_codmunibge: "3550308", optante_simples_nacional: "N" };
    }
    const r = await omie.chamar("produtos/pedido/", "SimularImpostos", param);
    imp = { tipo: "nfe", assinatura, em: new Date().toISOString(), ..._lerSimulacao(r) };
  }
  return imp;
}

// ── A nota ainda não salva (17/12/2026, maquete /dev/_nota-unica-preview.html)
// A página em branco mostra, ANTES de salvar, o mesmo que a nota salva: o
// serviço (código) da NFS-e, os impostos, a cobrança, os e-mails e o
// espelho. A prévia é montada do prédio e dos itens que vieram da tela, com
// o mesmo _conferir da nota gravada; nada é gravado (só o código do cliente
// achado no Omie pelo CNPJ, como a página da nota salva já fazia).
//
// A simulação da DANFE (só leitura no Omie) fica guardada aqui pela
// assinatura: o "Salvar" leva para o rascunho a que bater com a nota gravada,
// e a mesma consulta não vai duas vezes ao Omie (ele recusa em < 60 s).
const _impostosNova = new Map();   // assinatura → { imp, em }
const _tentouNova = new Map();     // assinatura → hora da última consulta ao Omie
const _NOVA_VALIDADE = 2 * 3600e3;

function _guardarNova(mapa, chave, valor) {
  mapa.set(chave, valor);
  if (mapa.size > 300) mapa.delete(mapa.keys().next().value);
}

// `linhas` já validadas pela rota: { ref, descricao, qtd, vu, natureza, produto }.
// `rascunho` = { pagamento?, emails?, info_adicional?, servico?, iss_retido? }.
async function _carregarNova({ condominioId, linhas, rascunho }) {
  const r = await pool.query(
    `SELECT c.id AS condominio_id, c.nome AS condo_nome, c.nome_fantasia AS condo_fantasia, c.cnpj AS condo_cnpj,
            c.endereco AS condo_endereco, c.bairro AS condo_bairro, c.cidade AS condo_cidade,
            c.uf AS condo_uf, c.cep AS condo_cep, c.email AS condo_email, c.omie_cliente_codigo
       FROM condominios c WHERE c.id = $1`,
    [condominioId]
  );
  if (!r.rowCount) throw new NotaErro(400, "Prédio não encontrado.");
  const orc = {
    id: null, orcamento_id: null, nota_codigo: null, nota_criada_em: null, omie_integracao: null,
    nota_tipo: null, nota_status: null, nota_numero: null, nota_url: null, nota_valor: null, nota_erro: null,
    nota_solicitada_em: null, nota_emitida_em: null, nota_emitida_por: null, nota_emitida_por_nome: null,
    nota_conta_corrente: null, nota_emails: null, boleto_status: null, boleto_erro: null,
    omie_os_codigo: null, omie_pedido_codigo: null, omie_nf_codigo: null,
    numero: null, status: null, valor: null, tipo: null, forma_pagamento: null,
    cliente_nome: null, cliente_documento: null, cliente_endereco: null, cliente_email: null,
    ...r.rows[0],
    nota_rascunho: rascunho && Object.keys(rascunho).length ? rascunho : null,
    _boletos: [],
  };
  return {
    orc,
    linhas: linhas.map(l => ({
      id: l.ref, descricao: l.descricao, ficha_tecnica: null, quantidade: l.qtd, valor_unitario: l.vu,
      tipo_servico: null, natureza: l.natureza, omie_produto_codigo: l.produto,
    })),
  };
}

async function prepararNova(dados) {
  const { orc, linhas } = await _carregarNova(dados);
  const conf = await _prepararDe(orc, linhas);
  const c = _impostosNova.get(_assinaturaImpostos(orc, conf));
  conf.impostos = c && Date.now() - c.em < _NOVA_VALIDADE ? c.imp : null;
  conf.impostos_vencidos = false;
  return conf;
}

async function conferirImpostosNova(dados) {
  const { orc, linhas } = await _carregarNova(dados);
  const conf = _conferir(orc, linhas, null, null, new Map(), orc.nota_rascunho && orc.nota_rascunho.pagamento);
  const assinatura = _assinaturaImpostos(orc, conf);
  const c = _impostosNova.get(assinatura);
  if (c && Date.now() - c.em < _NOVA_VALIDADE) return c.imp;
  if (conf.tipo === "nfe") {
    const t = _tentouNova.get(assinatura);
    if (t && Date.now() - t < 65e3) throw new NotaErro(429, "O Omie recusa a mesma consulta em menos de um minuto. Tente de novo em instantes.");
    _guardarNova(_tentouNova, assinatura, Date.now());
  }
  const imp = await _impostosDe(orc, conf, assinatura);
  _guardarNova(_impostosNova, assinatura, { imp, em: Date.now() });
  return imp;
}

// Depois do "Salvar": a simulação feita na página em branco vira a do
// rascunho, se a nota gravada tiver a mesma assinatura.
async function herdarImpostosDaNova(notaId) {
  const { orc, linhas } = await _carregar(notaId);
  const conf = _conferir(orc, linhas, null, null, new Map(), orc.nota_rascunho && orc.nota_rascunho.pagamento);
  const c = _impostosNova.get(_assinaturaImpostos(orc, conf));
  if (!c || Date.now() - c.em >= _NOVA_VALIDADE) return false;
  await pool.query(
    `UPDATE notas SET rascunho = COALESCE(rascunho, '{}'::jsonb) || jsonb_build_object('impostos', $2::jsonb) WHERE id = $1`,
    [notaId, JSON.stringify(c.imp)]
  );
  return true;
}

// O que interessa da resposta do SimularImpostos, por item e somado.
function _lerSimulacao(r) {
  const n = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const itens = (r.det_simul_resp || []).map(d => {
    const im = d.imposto || {};
    const p = d.produto_simul_resp || {};
    const sn = im.icms_sn && im.icms_sn.cod_sit_trib_icms_sn ? im.icms_sn : null;
    const icms = im.icms && Object.keys(im.icms).length ? im.icms : null;
    return {
      item: p.codigo_item_integracao || null,
      codigo_produto: p.codigo_produto || null,
      cfop: String(p.cfop || "").trim() || null,
      valor_total: n(p.valor_total),
      icms_cst: sn ? `CSOSN ${sn.cod_sit_trib_icms_sn}` : icms && icms.cod_sit_trib_icms ? `CST ${icms.cod_sit_trib_icms}` : null,
      icms: n(sn ? sn.valor_icms_sn : icms ? icms.valor_icms : 0),
      icms_st: n(im.icms_st && im.icms_st.valor_icms_st),
      ipi: n(im.ipi && im.ipi.valor_ipi),
      pis: n(im.pis_padrao && im.pis_padrao.valor_pis),
      pis_cst: (im.pis_padrao && im.pis_padrao.cod_sit_trib_pis) || null,
      cofins: n(im.cofins_padrao && im.cofins_padrao.valor_cofins),
      cofins_cst: (im.cofins_padrao && im.cofins_padrao.cod_sit_trib_cofins) || null,
      ibs: n(im.ibs && im.ibs.valor_ibs),
      cbs: n(im.cbs && im.cbs.valor_cbs),
    };
  });
  const soma = (k) => n(itens.reduce((a, i) => a + i[k], 0));
  const totais = { icms: soma("icms"), icms_st: soma("icms_st"), ipi: soma("ipi"), pis: soma("pis"), cofins: soma("cofins"), ibs: soma("ibs"), cbs: soma("cbs") };
  totais.destacado = n(totais.icms + totais.icms_st + totais.ipi);
  const simples = itens.length && itens.every(i => /^CSOSN/.test(i.icms_cst || ""));
  return { itens, totais, simples_nacional: Boolean(simples) };
}

// Para quem o Omie vai mandar a nota (migration 102, ver
// src/services/omie-emails.service.js). Nota já emitida: os que foram.
// Cliente já no Omie: os da nota mais recente dele lá. Sem cliente no Omie
// (prédio que vai ser criado agora): o e-mail do cadastro do prédio.
// O cliente no Omie pelo CPF/CNPJ, ANTES da primeira nota (30/11/2026).
// Até aqui o código do Omie só era gravado no prédio na emissão
// (_garantirCliente), e os e-mails só eram lidos com o código: cliente novo,
// cadastrado no Omie à mão, aparecia "sem e-mail" justo na primeira nota (LK2).
// Só leitura no Omie (ListarClientes). Achado num prédio, o código fica
// gravado nele — é o mesmo vínculo que a emissão faria. Não achado, a
// resposta fica guardada por 10 min para não perguntar a cada abertura.
const _semClienteOmie = new Map();
async function _codigoOmiePeloDocumento(orc) {
  const doc = String(orc.condominio_id ? orc.condo_cnpj : orc.cliente_documento || "").replace(/\D/g, "");
  if (doc.length !== 11 && doc.length !== 14) return null;
  const visto = _semClienteOmie.get(doc);
  if (visto && Date.now() - visto < 10 * 60e3) return null;
  let achado = null;
  try { achado = await omie.acharClientePorDocumento(doc); }
  catch (e) { console.error(`[nota] nota=${orc.id} não consegui procurar o cliente no Omie:`, e.message); return null; }
  const cod = achado && achado.codigo_cliente_omie ? Number(achado.codigo_cliente_omie) : null;
  if (!cod) { _semClienteOmie.set(doc, Date.now()); return null; }
  if (orc.condominio_id) {
    await pool.query(`UPDATE condominios SET omie_cliente_codigo = $2 WHERE id = $1 AND omie_cliente_codigo IS NULL`, [orc.condominio_id, cod]);
    orc.omie_cliente_codigo = cod;
  }
  return cod;
}

async function destinatarios(orc) {
  if (orc.nota_emails) return { lista: emailsOmie.separar(orc.nota_emails), fonte: "emitida" };
  let cod = orc.condominio_id ? orc.omie_cliente_codigo : null;
  if (!cod) cod = await _codigoOmiePeloDocumento(orc);
  if (cod) {
    const r = await emailsOmie.doCliente(Number(cod));
    if (r.emails.length) return { lista: r.emails, fonte: r.fonte, numero: r.numero || null, data: r.data || null, erro: r.erro || null };
    if (r.erro) return { lista: emailsOmie.separar(orc.condo_email), fonte: orc.condo_email ? "predio" : null, erro: r.erro };
  }
  const l = emailsOmie.separar(orc.condominio_id ? orc.condo_email : orc.cliente_email);
  return { lista: l, fonte: l.length ? "predio" : null };
}

// ── Cliente no Omie ─────────────────────────────────────────────────────────
function _separarEndereco(txt) {
  const s = String(txt || "").trim();
  const m = s.match(/^(.*?)[,\s]+(n[º°o.]?\s*)?(\d+[A-Za-z]?|s\/?n)\b\s*[,\-–]?\s*(.*)$/i);
  if (!m) return { endereco: s.slice(0, 60) || "Não informado", numero: "S/N", complemento: "" };
  return { endereco: m[1].trim().slice(0, 60), numero: m[3].toUpperCase(), complemento: (m[4] || "").trim().slice(0, 60) };
}

function _fmtDoc(d) {
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return d;
}

async function _garantirCliente(orc) {
  if (orc.condominio_id && orc.omie_cliente_codigo) return Number(orc.omie_cliente_codigo);

  const doc = String(orc.condominio_id ? orc.condo_cnpj : orc.cliente_documento || "").replace(/\D/g, "");
  const achado = await omie.acharClientePorDocumento(doc);
  let codigo = achado?.codigo_cliente_omie || null;

  if (!codigo) {
    // ⚠️ SÓ CONDOMÍNIO É CRIADO AUTOMATICAMENTE. O cadastro tem endereço em
    // campos (bairro, cidade, UF, CEP), que a prefeitura exige na nota. O
    // cliente avulso tem endereço em texto livre; inventar bairro e CEP a
    // partir dele seria pôr dado errado em documento fiscal.
    if (!orc.condominio_id) {
      throw new NotaErro(422, "Cliente avulso não encontrado no Omie pelo CPF/CNPJ. Cadastre-o no Omie e tente de novo.");
    }
    const end = _separarEndereco(orc.condo_endereco);
    const r = await omie.upsertCliente({
      codigo_cliente_integracao: `COND-${orc.condominio_id}`,
      razao_social: String(orc.condo_nome || "").slice(0, 60),
      nome_fantasia: String(orc.condo_fantasia || orc.condo_nome || "").slice(0, 100),
      cnpj_cpf: _fmtDoc(doc),
      pessoa_fisica: doc.length === 11 ? "S" : "N",
      email: String(orc.condo_email || "").split(/[,;\s]+/).filter(Boolean)[0] || "",
      endereco: end.endereco,
      endereco_numero: end.numero,
      complemento: end.complemento,
      bairro: orc.condo_bairro || "",
      cidade: orc.condo_cidade || "",
      estado: orc.condo_uf || "",
      cep: String(orc.condo_cep || "").replace(/\D/g, ""),
    });
    codigo = r.codigo_cliente_omie;
    if (!codigo) throw new NotaErro(502, "O Omie não devolveu o código do cliente criado.");
  }

  if (orc.condominio_id) {
    await pool.query(`UPDATE condominios SET omie_cliente_codigo = $2 WHERE id = $1`, [orc.condominio_id, codigo]);
  }
  return Number(codigo);
}

// ── OS no molde ─────────────────────────────────────────────────────────────
function _hojeBR() {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

// Parcelas: com a lista de vencimentos (1 ou mais) = 999 com a lista, boleto
// (meio 15), como nas OS parceladas feitas à mão. Sem lista = 000 (o Omie
// preenche) — só acontece em quem chama sem passar pelo montarPagamento.
// A conta corrente é a do banco escolhido (BANCOS); sem ela, a do molde.
// ⚠️ O BLOCO Email É O QUE FAZ O OMIE MANDAR A NOTA (23/11/2026). Sem ele a
// O.S. emitida pelo sistema saía sem e-mail nenhum. É o mesmo das O.S. feitas
// na tela do Omie: link da NFS-e e boleto (cEnvBoleto e cEnvPix são
// excludentes; aqui só boleto), para a lista conferida no modal.
function _blocoEmailOs(emails, pagamento) {
  if (!emails || !emails.length) return {};
  return { Email: { cEnvLink: "S", cEnvBoleto: pagamento && pagamento.boleto === false ? "N" : "S", cEnvRecibo: "N", cEnviarPara: emails.join(", ") } };
}

// Texto do item na NFS-e: o nome da linha e, embaixo, a ficha técnica
// (o texto detalhado do editor do orçamento). Pedido do Pedro, 24/11/2026.
// ⚠️ A QUEBRA DE LINHA É "|", NÃO "\n". Conferido nas O.S. feitas à mão no
// Omie (ex.: 3209, "CONSERTO ...:|BOMBA 01 ...|BOMBA 2 ..."): nenhuma das 41
// linhas recentes tinha "\n", e o "|" é a quebra que a prefeitura de SP
// entende na discriminação.
function descServNfse(i) {
  const nome = String(i.descricao || "").trim();
  const ficha = String(i.ficha_tecnica || "")
    .split(/\r?\n|\|/).map(s => s.trim()).filter(Boolean);
  return [nome, ...ficha].join("|").toUpperCase();
}

function montarOs({ orc, itens, nCodCli, pagamento, emails, issRetido = false }) {
  const parc = pagamento && pagamento.lista?.length && pagamento.lista.every(p => p.vencimento) ? pagamento : null;
  return {
    ..._blocoEmailOs(emails, pagamento),
    Cabecalho: {
      cCodIntOS: orc.omie_integracao,
      nCodCli,
      cEtapa: "50",
      dDtPrevisao: _hojeBR(),
      cCodParc: parc ? "999" : MOLDE_NFSE.cCodParc,
      nQtdeParc: parc ? parc.parcelas : 1,
    },
    ...(parc ? {
      Parcelas: parc.lista.map(p => ({
        nParcela: p.numero, dDtVenc: _isoBR(p.vencimento), nValor: p.valor, nPercentual: p.percentual,
        tipo_documento: "BOL", meio_pagamento: "15",
      })),
    } : {}),
    InformacoesAdicionais: {
      cCodCateg: MOLDE_NFSE.cCodCateg,
      nCodCC: pagamento?.conta || MOLDE_NFSE.nCodCC,
      cCidPrestServ: orc.condo_cidade && orc.condo_uf ? `${String(orc.condo_cidade).toUpperCase()} (${orc.condo_uf})` : "SAO PAULO (SP)",
      cDadosAdicNF: orc._info_adicional != null ? orc._info_adicional : _infoPadrao(orc),
    },
    ServicosPrestados: itens.map((i, k) => {
      // Sem serviço no item (quem chama direto), conserto: o molde antigo.
      const sv = SERVICOS_NFSE[i.servico] || SERVICOS_NFSE.conserto;
      return {
      nSeqItem: k + 1,
      cCodServMun: sv.cCodServMun,
      cCodServLC116: sv.cCodServLC116,
      cTribServ: MOLDE_NFSE.cTribServ,
      cNbs: sv.cNbs,
      cRetemISS: issRetido ? "S" : MOLDE_NFSE.cRetemISS,
      cDescServ: descServNfse(i),
      nQtde: i.quantidade,
      nValUnit: i.unitCent / 100,
      };
    }),
  };
}

// ── Pedido de venda no molde (vira DANFE) ───────────────────────────────────
// `itens` = os itens da prévia (já rateados, com o produto e o CFOP).
// O código de item é `<linha>-<seq>`: a mesma linha pode virar dois itens
// (ver ratearNfe), e o Omie limita o campo a 30 caracteres.
function montarPedido({ orc, itens, nCodCli, pagamento, emails }) {
  const parc = pagamento && pagamento.lista?.length && pagamento.lista.every(p => p.vencimento) ? pagamento : null;
  return {
    cabecalho: {
      codigo_pedido_integracao: orc.omie_integracao,
      codigo_cliente: nCodCli,
      data_previsao: _hojeBR(),
      etapa: "50",                       // "Faturar", como o cEtapa 50 da OS
      codigo_parcela: parc ? "999" : MOLDE_NFE.cCodParc,
      qtde_parcelas: parc ? parc.parcelas : 1,
      codigo_cenario_impostos: MOLDE_NFE.cenario,
      quantidade_itens: itens.length,
    },
    det: itens.map((i, k) => ({
      ide: { codigo_item_integracao: `${i.linha_id}-${k + 1}` },
      produto: {
        codigo_produto: Number(i.codigo_produto),
        cfop: i.cfop || MOLDE_NFE.cfopPadrao,
        quantidade: i.quantidade,
        valor_unitario: i.valor_unitario,
      },
      inf_adic: {
        codigo_categoria_item: MOLDE_NFE.cCodCateg,
        codigo_cenario_impostos_item: MOLDE_NFE.cenario,
        nao_movimentar_estoque: "S",
      },
    })),
    ...(parc ? {
      lista_parcelas: {
        parcela: parc.lista.map(p => ({
          numero_parcela: p.numero, data_vencimento: _isoBR(p.vencimento), valor: p.valor, percentual: p.percentual,
          tipo_documento: "BOL", meio_pagamento: "15",
        })),
      },
    } : {}),
    frete: { modalidade: MOLDE_NFE.freteModalidade },
    informacoes_adicionais: {
      codigo_categoria: MOLDE_NFE.cCodCateg,
      codigo_conta_corrente: pagamento?.conta || MOLDE_NFE.nCodCC,
      codVend: MOLDE_NFE.codVend,
      consumidor_final: "S",
      dados_adicionais_nf: orc._info_adicional != null ? orc._info_adicional : _infoPadrao(orc),
      // O e-mail da DANFE (o mesmo papel do bloco Email da O.S.): DANFE, XML
      // e o boleto do faturamento, para a lista conferida no modal.
      ...(emails && emails.length ? { enviar_email: "S", utilizar_emails: emails.join(",") } : {}),
    },
  };
}

// ── Emitir ──────────────────────────────────────────────────────────────────
// `naturezas` = { [linha_id]: 'servico'|'peca' } e `escolhas` =
// { [linha_id]: codigo_produto } confirmados no modal. Gravados ANTES de
// tudo: a classificação e a escolha do produto são trabalho de quem emitiu e
// valem mesmo que a emissão falhe adiante.
// `pagamento` = { parcelas, vencimentos } do modal; não é gravado (a retomada
// acha a OS/pedido já criado, com as parcelas que foram).
// `info` = as informações adicionais da página da nota (migration 104);
// sem ela, a do rascunho; sem rascunho, "Orçamento OR-…".
async function emitir(notaId, usuarioId, naturezas = {}, escolhas = {}, pagamento = null, emails = null, info = undefined) {
  // Os destinatários conferidos no modal. Lista digitada com endereço
  // inválido é recusada antes de tudo (melhor que nota sem e-mail).
  let lista = null;
  if (emails != null) {
    const txt = Array.isArray(emails) ? emails.join(",") : String(emails);
    const ruins = emailsOmie.invalidos(txt);
    if (ruins.length) throw new NotaErro(400, `E-mail inválido: ${ruins.join(", ")}`);
    lista = emailsOmie.separar(txt);
  }
  // As linhas são as do orçamento (ou as da nota sem orçamento).
  const t = _tabLinhas((await _carregar(notaId)).orc);
  for (const [id, nat] of Object.entries(naturezas || {})) {
    if (nat !== "servico" && nat !== "peca") continue;
    await pool.query(`UPDATE ${t.tabela} SET natureza = $3 WHERE id = $1 AND ${t.dono} = $2`, [Number(id), t.id, nat]);
  }
  const codsEscolhidos = Object.values(escolhas || {}).map(Number).filter(c => Number.isSafeInteger(c) && c > 0);
  const validos = codsEscolhidos.length ? await catalogo.porCodigos(codsEscolhidos) : new Map();
  for (const [id, cod] of Object.entries(escolhas || {})) {
    const c = cod == null || cod === "" ? null : Number(cod);
    if (c != null && !validos.has(c)) throw new NotaErro(422, "Produto escolhido não está no catálogo do Omie — atualize o catálogo e escolha de novo.");
    await pool.query(`UPDATE ${t.tabela} SET omie_produto_codigo = $3 WHERE id = $1 AND ${t.dono} = $2`, [Number(id), t.id, c]);
  }

  const { orc, linhas } = await _carregar(notaId);
  const prodInfo = await catalogo.porCodigos(linhas.map(l => l.omie_produto_codigo).filter(Boolean));
  const conf = _conferir(orc, linhas, null, null, prodInfo, pagamento);
  // Sem lista vinda do modal (quem chama direto), vale a mesma da prévia.
  conf.emails = lista != null ? lista : (await destinatarios(orc)).lista;
  const rascInfo = orc.nota_rascunho && orc.nota_rascunho.info_adicional;
  orc._info_adicional = info !== undefined && info !== null ? String(info).slice(0, 1500)
    : rascInfo != null ? String(rascInfo) : null;
  // Toda linha cobrável precisa estar CONFIRMADA — sugestão não emite nota.
  const semConfirmar = conf.linhas.filter(l => l.cobravel && !l.natureza);
  if (semConfirmar.length) throw new NotaErro(422, "Confirme se cada linha é serviço ou peça antes de emitir.");
  if (conf.bloqueio) throw new NotaErro(409, conf.bloqueio);
  if (!emissaoLigada()) throw new NotaErro(503, "Emissão de nota desligada neste ambiente (OMIE_EMISSAO).");

  // Trava contra clique duplo / duas abas. "processando" sem OS/pedido e
  // parado há mais de 5 min é emissão que morreu no meio (deploy, queda) —
  // pode retomar.
  const trava = await pool.query(
    `UPDATE notas
        SET tipo = $3, status = 'processando', erro = NULL,
            solicitada_em = now(), emitida_por = $2,
            conta_corrente = $4, boleto_status = $5, boleto_erro = NULL,
            emails = $6
      WHERE id = $1
        AND (status IS NULL OR status = 'erro'
             OR (status = 'processando' AND omie_os_codigo IS NULL AND omie_pedido_codigo IS NULL
                 AND solicitada_em < now() - interval '5 minutes'))
      RETURNING id`,
    [notaId, usuarioId, conf.tipo, conf.pagamento.conta, conf.pagamento.boleto ? "pendente" : null, conf.emails.length ? conf.emails.join(", ") : null]
  );
  if (!trava.rowCount) throw new NotaErro(409, "Já existe uma emissão em andamento para esta nota.");

  try {
    const nCodCli = await _garantirCliente(orc);
    if (conf.tipo === "nfe") await _emitirDanfe(orc, conf, nCodCli, linhas);
    else await _emitirNfse(orc, conf, nCodCli);
    return await atualizar(notaId);
  } catch (e) {
    const msg = e.message || "Falha ao emitir.";
    await pool.query(`UPDATE notas SET status = 'erro', erro = $2 WHERE id = $1`, [notaId, msg.slice(0, 1000)]);
    console.error(`[nota] nota=${notaId} FALHA call=${e.call || "-"} code=${e.faultcode || "-"}: ${msg}`);
    throw e instanceof NotaErro || e instanceof omie.OmieErro ? e : new NotaErro(500, msg);
  }
}

async function _emitirNfse(orc, conf, nCodCli) {
  // Retomável: o código de integração é determinístico, então uma OS criada
  // numa tentativa que caiu é ACHADA aqui em vez de duplicada.
  const os = await omie.consultarOsPorIntegracao(orc.omie_integracao);
  let nCodOS = os?.Cabecalho?.nCodOS || null;
  if (!nCodOS) {
    // Os itens são OS MESMOS da prévia que quem emitiu viu e confirmou.
    const itens = conf.itens.map(i => ({ descricao: i.descricao, ficha_tecnica: i.ficha_tecnica || null, quantidade: i.quantidade, unitCent: Math.round(i.valor_unitario * 100), servico: i.servico }));
    const novo = await omie.incluirOs(montarOs({ orc, itens, nCodCli, pagamento: conf.pagamento, emails: conf.emails, issRetido: conf.iss_retido }));
    nCodOS = novo.nCodOS;
    if (!nCodOS) throw new NotaErro(502, "O Omie não devolveu o código da OS criada.");
  }
  await pool.query(`UPDATE notas SET omie_os_codigo = $2, valor = $3 WHERE id = $1`, [orc.id, nCodOS, conf.total]);

  const st0 = await omie.statusOs(nCodOS);
  if (st0.cFaturada !== "S") await omie.faturarOs(nCodOS);
}

async function _emitirDanfe(orc, conf, nCodCli, linhas) {
  // Mesma retomada da OS: ORC-<id> acha o pedido de uma tentativa que caiu.
  const ped = await omie.consultarPedidoPorIntegracao(orc.omie_integracao);
  let nCodPed = ped?.cabecalho?.codigo_pedido || null;
  let etapa = ped?.cabecalho?.etapa || null;
  if (!nCodPed) {
    // Condomínio tem UF no cadastro e a prévia já barrou fora de SP. O
    // avulso só tem endereço em texto: a UF vem do cadastro dele no Omie.
    if (!orc.condominio_id) {
      const cli = await omie.acharClientePorDocumento(orc.cliente_documento);
      if (cli?.estado && String(cli.estado).toUpperCase() !== "SP") {
        throw new NotaErro(409, "Cliente fora de SP: a DANFE muda de CFOP (6.xxx) — por enquanto, emita no Omie.");
      }
    }
    const novo = await omie.incluirPedido(montarPedido({ orc, itens: conf.itens, nCodCli, pagamento: conf.pagamento, emails: conf.emails }));
    nCodPed = novo.codigo_pedido;
    if (!nCodPed) throw new NotaErro(502, "O Omie não devolveu o código do pedido criado.");
    // O Omie aceitou estes produtos para estas descrições: aprende.
    await catalogo.lembrar(
      linhas.filter(l => l.omie_produto_codigo && conf.itens.some(i => i.linha_id === l.id))
        .map(l => ({ descricao: l.descricao, codigo_produto: l.omie_produto_codigo }))
    ).catch(e => console.error("[nota] não gravou o vínculo de produto:", e.message));
  }
  await pool.query(`UPDATE notas SET omie_pedido_codigo = $2, valor = $3 WHERE id = $1`, [orc.id, nCodPed, conf.total]);

  // Etapa 60 = faturado (o pedido de uma tentativa anterior pode já estar).
  if (etapa !== "60") await omie.faturarPedido(nCodPed);
}

// ── Atualizar (consulta o Omie, não muda nada lá) ───────────────────────────
// A prefeitura (NFS-e) e a SEFAZ (DANFE) processam depois do faturamento,
// então o número pode chegar minutos depois. Lê e grava o que tiver.
async function atualizar(notaId) {
  const { orc } = await _carregar(notaId);
  let r;
  if (orc.nota_tipo === "nfe") {
    if (!orc.omie_pedido_codigo) return _resumoNota(orc);
    r = await _lerDanfe(orc);
  } else {
    if (!orc.omie_os_codigo) return _resumoNota(orc);
    r = await _lerNfse(orc);
  }

  // ⚠️ $2 aparece duas vezes no UPDATE abaixo (valor e comparação): cast
  // explícito nos dois, senão 42P08 no parse (ver CLAUDE.md).
  //
  // ⚠️ `nota_emitida_em` é a hora da EMISSÃO NO OMIE (NFS-e: dDtFat/cHrFat do
  // StatusOS; DANFE: ide.dEmi/hEmi), não a hora em que o sistema descobriu a
  // nota. Até 01/12/2026 gravava now() no primeiro Atualizar que via a nota
  // emitida: a DANFE 808 (OR-000342), autorizada em 30/11 às 16h25, apareceu
  // "autorizada em 01/12, 12:46" — e o prazo de 24 h para cancelar foi lido
  // errado. Sem a data do Omie, fica a hora da descoberta (comportamento antigo).
  await pool.query(
    `UPDATE notas
        SET status = $2::varchar, numero_nf = COALESCE($3, numero_nf), url = COALESCE($4, url),
            erro = $5, omie_nf_codigo = COALESCE($6, omie_nf_codigo),
            emitida_em = CASE WHEN $2::varchar = 'emitida' THEN COALESCE($7::timestamptz, emitida_em, now()) ELSE emitida_em END
      WHERE id = $1`,
    [notaId, r.status, r.numero, r.url, r.status === "erro" ? (r.erro || "").slice(0, 1000) : null, r.nfCodigo || null, r.emitidaEm || null]
  );
  console.log(`[nota] nota=${notaId} tipo=${orc.nota_tipo || "nfse"} status=${r.status} numero=${r.numero || "-"}`);

  // O boleto pedido junto com a nota sai quando a nota existe: antes disso o
  // Omie ainda não criou os títulos. Falha aqui não derruba a nota — fica
  // registrada no boleto, e o botão "Gerar boletos" tenta de novo.
  if (r.status === "emitida" && orc.boleto_status === "pendente" && emissaoLigada()) {
    try { await gerarBoletos(notaId, { automatico: true }); }
    catch (e) { console.error(`[nota] nota=${notaId} boleto automático: ${e.message}`); }
  }
  const { orc: depois } = await _carregar(notaId);
  return _resumoNota(depois);
}

// ── Boleto das parcelas (23/11/2026, migration 101) ─────────────────────────
// ⚠️ GRAVA NO OMIE (GerarBoleto). Acha os títulos que o faturamento criou
// (ListarContasReceber pela data de emissão, casados pelo nCodOS / nCodPedido
// — o mesmo casamento da cobrança) e gera o boleto de cada um que ainda não
// tem. Título que já tem boleto (o Omie pode ter gerado sozinho, ou alguém
// pela tela de lá) só é guardado: nunca se pede duas vezes.
//
// No Bradesco o boleto existe no Omie mas só vale no banco depois da remessa,
// que o Pedro tira no Omie (o sistema não gera remessa — decisão de 23/11).
//
// Trava de 70 s: o Omie recusa a mesma chamada repetida em menos de 60 s
// ("Consumo redundante") e o clique duplo pediria o boleto em dobro.
const _brData = (d) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const _isoDeBr = (s) => { const m = String(s || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

async function gerarBoletos(notaId, { automatico = false } = {}) {
  const { orc } = await _carregar(notaId);
  if (orc.nota_status !== "emitida") throw new NotaErro(409, "O boleto sai depois que a nota é emitida. Use Atualizar na nota antes.");
  if (!orc.omie_os_codigo && !orc.omie_pedido_codigo) throw new NotaErro(409, "Esta nota não tem OS nem pedido no Omie.");
  if (orc.boleto_status === "gerado") return _resumoNota(orc);
  if (!emissaoLigada()) throw new NotaErro(503, "Geração de boleto desligada neste ambiente (OMIE_EMISSAO). Nada foi enviado.");

  const trava = await pool.query(
    `UPDATE notas SET boleto_atualizado_em = now()
      WHERE id = $1 AND (boleto_atualizado_em IS NULL OR boleto_atualizado_em < now() - interval '70 seconds')
      RETURNING id`,
    [notaId]
  );
  if (!trava.rowCount) {
    if (automatico) return _resumoNota(orc);
    throw new NotaErro(409, "O Omie foi consultado há menos de um minuto. Espere um pouco e tente de novo.");
  }

  const marcar = (status, erro) => pool.query(
    `UPDATE notas SET boleto_status = $2, boleto_erro = $3 WHERE id = $1`, [notaId, status, erro ? String(erro).slice(0, 1000) : null]);

  // Um dia antes da solicitação: a virada da meia-noite não esconde o título.
  const de = _brData(new Date(new Date(orc.nota_solicitada_em || Date.now()).getTime() - 86400000));
  const ate = _brData(Date.now());
  let titulos;
  try {
    titulos = await omie.listarContasReceber({ de, ate });
  } catch (e) {
    await marcar("pendente", `Não consegui ler os títulos no Omie: ${e.message}`);
    throw e instanceof NotaErro || e instanceof omie.OmieErro ? e : new NotaErro(502, e.message);
  }
  const nossos = titulos.filter(t =>
    (orc.omie_os_codigo && String(t.nCodOS || "") === String(orc.omie_os_codigo)) ||
    (orc.omie_pedido_codigo && String(t.nCodPedido || "") === String(orc.omie_pedido_codigo)))
    .filter(t => !["CANCELADO"].includes(String(t.status_titulo || "").toUpperCase()))
    .sort((a, b) => String(a.numero_parcela || "").localeCompare(String(b.numero_parcela || "")));

  if (!nossos.length) {
    await marcar("pendente", "Os títulos da nota ainda não apareceram no Omie. Tente de novo em alguns minutos.");
    console.log(`[nota] nota=${notaId} boleto: títulos ainda não apareceram`);
    const { orc: o2 } = await _carregar(notaId);
    return _resumoNota(o2);
  }

  const guardar = (t, { gerado, nosso, erro }) => pool.query(
    `INSERT INTO nota_boletos (omie_titulo, nota_id, parcela, vencimento, valor, conta_corrente, nosso_numero, gerado, erro, gerado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::boolean, $9, CASE WHEN $8::boolean THEN now() END)
     ON CONFLICT (omie_titulo) DO UPDATE SET
       parcela = EXCLUDED.parcela, vencimento = EXCLUDED.vencimento, valor = EXCLUDED.valor,
       conta_corrente = EXCLUDED.conta_corrente, nosso_numero = COALESCE(EXCLUDED.nosso_numero, nota_boletos.nosso_numero),
       gerado = nota_boletos.gerado OR EXCLUDED.gerado, erro = EXCLUDED.erro,
       gerado_em = COALESCE(nota_boletos.gerado_em, EXCLUDED.gerado_em), atualizado_em = now()`,
    [t.codigo_lancamento_omie, notaId, t.numero_parcela || null, _isoDeBr(t.data_vencimento), t.valor_documento ?? null,
     t.id_conta_corrente || null, nosso || null, !!gerado, erro ? String(erro).slice(0, 500) : null]);

  // O que este sistema já gerou vale mesmo que a listagem do Omie ainda não
  // mostre o boleto: nunca pedir duas vezes o mesmo título.
  const jaGerados = new Map((orc._boletos || []).filter(b => b.gerado).map(b => [String(b.omie_titulo), b.nosso_numero]));
  const falhas = [];
  for (const t of nossos) {
    const jaTem = t.boleto?.cGerado === "S" || !!t.boleto?.cNumBancario;
    if (jaTem) { await guardar(t, { gerado: true, nosso: t.boleto.cNumBancario || t.boleto.cNumBoleto }); continue; }
    if (jaGerados.has(String(t.codigo_lancamento_omie))) { await guardar(t, { gerado: true, nosso: jaGerados.get(String(t.codigo_lancamento_omie)) }); continue; }
    if (String(t.status_titulo || "").toUpperCase() === "RECEBIDO") { await guardar(t, { gerado: false, erro: "Título já recebido: sem boleto." }); continue; }
    try {
      const b = await omie.gerarBoleto(Number(t.codigo_lancamento_omie));
      await guardar(t, { gerado: true, nosso: b.cNumBancario || b.cNumBoleto || null });
      console.log(`[nota] nota=${notaId} boleto gerado titulo=${t.codigo_lancamento_omie} nosso=${b.cNumBancario || "-"}`);
    } catch (e) {
      // Sem resposta, o boleto pode ter saído: a próxima volta lê o título e,
      // se ele já tiver boleto, só guarda. Recusa fica com o motivo do Omie.
      const msg = e.status === 504 ? "O Omie não respondeu — o boleto pode ter saído; a próxima tentativa confere antes." : `O Omie recusou: ${e.message}`;
      await guardar(t, { gerado: false, erro: msg });
      falhas.push(`parcela ${t.numero_parcela || t.codigo_lancamento_omie}: ${msg}`);
      console.error(`[nota] nota=${notaId} boleto FALHA titulo=${t.codigo_lancamento_omie}: ${e.message}`);
    }
  }
  await marcar(falhas.length ? "erro" : "gerado", falhas.length ? falhas.join(" · ") : null);
  const { orc: depois } = await _carregar(notaId);
  return _resumoNota(depois);
}

// O PDF do boleto de uma parcela (ObterBoleto; o link vale 24 h, então não
// se guarda). Só leitura no Omie.
async function linkBoleto(notaId, omieTitulo) {
  const r = await pool.query(`SELECT gerado FROM nota_boletos WHERE nota_id = $1 AND omie_titulo = $2`, [notaId, omieTitulo]);
  if (!r.rowCount) throw new NotaErro(404, "Esta parcela não é desta nota.");
  const b = await omie.obterBoleto(Number(omieTitulo));
  if (!b || !b.cLinkBoleto) throw new NotaErro(404, "O Omie não devolveu o link do boleto desta parcela.");
  return { link: b.cLinkBoleto };
}

// O PDF da nota, lido na hora do clique (03/12/2026). O `cPdf` do ObterNfe é
// um atalho click.omie.com que redireciona para o cdn.omie.com.br com
// assinatura da AWS de 24 h (Expires = agora + 86400, medido em 03/12). Até
// aqui o sistema gravava esse atalho em `nota_url` e servia direto: no dia
// seguinte o botão "DANFE (PDF)" caía na tela "Você não tem permissão para
// acessar essa URL" do Omie. Cada ObterNfe gera um atalho novo.
//
// `nota_url` da NF-e passa a guardar o `cLinkPortal` (a página pública da
// nota, que o próprio Omie manda ao cliente) — é o que vai no e-mail de
// cobrança. A NFS-e não muda: o `cUrlNfse` é o link da prefeitura.
async function linkPdf(notaId) {
  const { orc } = await _carregar(notaId);
  if (orc.nota_tipo !== "nfe") {
    if (!orc.nota_url) throw new NotaErro(404, "Esta nota ainda não tem link.");
    return { link: orc.nota_url };
  }
  if (!orc.omie_nf_codigo) throw new NotaErro(404, "A DANFE ainda não saiu — use o Atualizar.");
  const docs = await omie.documentosNfe(Number(orc.omie_nf_codigo));
  const link = docs.cPdf || docs.cLinkPortal || null;
  if (!link) throw new NotaErro(404, "O Omie não devolveu o PDF desta nota.");
  if (docs.cLinkPortal && docs.cLinkPortal !== orc.nota_url) {
    await pool.query(`UPDATE notas SET url = $2 WHERE id = $1`, [orc.id, docs.cLinkPortal])
      .catch(e => console.error(`[nota] nota=${orc.id} não regravou o link do portal: ${e.message}`));
  }
  return { link };
}

// Data e hora do Omie ("30/11/2026", "16:25:40") → ISO com o fuso de São
// Paulo (o Omie responde no horário de Brasília). null se faltar ou não casar.
function _quandoOmie(data, hora) {
  const d = String(data || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!d) return null;
  const h = String(hora || "").match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  return `${d[3]}-${d[2]}-${d[1]}T${h ? `${h[1]}:${h[2]}:${h[3] || "00"}` : "12:00:00"}-03:00`;
}

async function _lerNfse(orc) {
  const st = await omie.statusOs(Number(orc.omie_os_codigo));
  const rps = (st.ListaRpsNfse || [])[0] || {};
  const numero = rps.nNfse ? String(Number(rps.nNfse)) : null;
  const msgs = (rps.mensagens || []).map(m => m.cMensagem || m.mensagem || JSON.stringify(m)).filter(Boolean).join(" · ");
  let status = "processando";
  if (st.cCancelada === "S") status = "cancelada";
  else if (st.cFaturada === "S" && numero) status = "emitida";
  else if (msgs && !numero) status = "erro";
  return { status, numero, url: rps.cUrlNfse || null, erro: msgs, emitidaEm: _quandoOmie(st.dDtFat, st.cHrFat) };
}

// DANFE: a NF-e existe depois que o faturamento gera a nota. Antes disso o
// ConsultarNF responde "NF não cadastrada para o pedido" → processando.
// Com a nota, ObterNfe dá o PDF; `cCodStatus` "0" = documentos gerados
// (lido em 18/11/2026 na NF 794 do pedido 879).
async function _lerDanfe(orc) {
  const nf = await omie.nfPorPedido(Number(orc.omie_pedido_codigo));
  if (!nf) return { status: "processando", numero: null, url: null };
  const ide = nf.ide || {};
  const numero = ide.nNF ? String(Number(ide.nNF)) : null;
  const nfCodigo = nf.compl?.nIdNF || null;
  if (ide.dCan) return { status: "cancelada", numero, url: null, nfCodigo };
  if (ide.cDeneg === "S") return { status: "erro", numero, url: null, nfCodigo, erro: "NF-e denegada pela SEFAZ — confira no Omie." };
  let url = null;
  let status = "processando";
  if (nfCodigo) {
    try {
      const docs = await omie.documentosNfe(Number(nfCodigo));
      // O portal, não o cPdf: o cPdf vence em 24 h (ver linkPdf).
      url = docs.cLinkPortal || null;
      if (String(docs.cCodStatus) === "0" && numero) status = "emitida";
    } catch (e) {
      // Sem os documentos ainda: a nota existe mas a SEFAZ não devolveu. Fica
      // processando e o Atualizar tenta de novo.
      console.error(`[nota] nota=${orc.id} ObterNfe: ${e.message}`);
    }
  }
  return { status, numero, url, nfCodigo, emitidaEm: _quandoOmie(ide.dEmi, ide.hEmi) };
}

module.exports = {
  _infoPadrao, // para o teste da nota sem orçamento
  notaDoOrcamento,
  criarSemOrcamento,
  apagarSemOrcamento,
  salvarRascunho,
  descartarRascunho,
  conferirImpostos,
  prepararNova,
  conferirImpostosNova,
  herdarImpostosDaNova,
  NotaErro,
  MOLDE_NFSE,
  SERVICOS_NFSE,
  sugerirServico,
  MOLDE_NFE,
  emissaoLigada,
  sugerirNatureza,
  linhasCobraveis,
  ratear,
  ratearNfe,
  parcelasDoTexto,
  vencimentosPadrao,
  montarPagamento,
  montarOs,
  montarPedido,
  destinatarios,
  preparar,
  emitir,
  atualizar,
  gerarBoletos,
  linkBoleto,
  linkPdf,
  BANCOS,
  _conferir,
  _separarEndereco,
};
