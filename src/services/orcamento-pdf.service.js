// Geração de PDF de Orçamento Formal (Fase 7K)
// HTML+CSS → Puppeteer → PDF. Segue template: OR XXXXXX, itens com ficha técnica, condições.

const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const puppeteer = require("puppeteer");
const { pool } = require("../db");

const UPLOAD_ROOT = path.join(__dirname, "../../uploads/orcamentos");
const PUBLIC_ROOT  = path.join(__dirname, "../../public");

const MM_PER_PX = 25.4 / 96; // 1 CSS px = 0.2646mm (96dpi)

// Orçamento sem garantia = o texto literal "Sem garantia" em `garantia`, gravado
// pela caixa do editor do admin. Vazio NÃO é sem garantia (cai no padrão de 12
// meses). Sem garantia, a informação some do PDF — não sai "Garantia: Sem
// garantia". Mesmo teste em public/admin.js e public/cliente-orcamentos.js.
function semGarantia(os) {
  return /^\s*sem garantia\s*$/i.test(os.orcamento_garantia || "");
}

function escapeHtml(s) {
  if (s == null) return "";
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Para colunas timestamptz (criado_em): o valor É um instante, então converter
// para o fuso de São Paulo está certo.
function fmtDateBR(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

// Para colunas DATE (valido_ate, data_documento): o valor NÃO tem fuso — é um
// dia de calendário. Passá-lo por toLocaleDateString com timeZone joga a data
// um dia pra trás: o servidor roda em UTC, o driver entrega 2026-07-29 como
// meia-noite UTC, e converter pra America/Sao_Paulo (UTC-3) devolve 28/07.
// Por isso aqui os componentes são lidos crus, sem conversão nenhuma.
// Mesmo problema que `_orcFmtDataSemFuso` resolve no admin.js.
function fmtDateOnlyBR(v) {
  if (!v) return "—";
  // O driver pg entrega DATE como Date à meia-noite LOCAL do processo, então
  // os getters locais devolvem exatamente o dia gravado, seja qual for o TZ.
  if (v instanceof Date) {
    const d = String(v.getDate()).padStart(2, "0");
    const m = String(v.getMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${v.getFullYear()}`;
  }
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
}

// A data impressa no PDF vem de data_documento (DATE, definida pelo admin) e
// cai em criado_em (timestamptz, auditoria) quando não preenchida. São tipos
// diferentes e cada um exige seu formatador — por isso a escolha não pode ser
// um `||` cru.
function fmtDataDocumento(os) {
  return os.data_documento
    ? fmtDateOnlyBR(os.data_documento)
    : fmtDateBR(os.finalizada_em || os.criado_em);
}

// ── Validade do orçamento ───────────────────────────────────────────────────
// Não existe coluna de "validade em dias": o banco só guarda `valido_ate`
// (DATE). O prazo em dias é derivado da data do documento até essa data.
// Antes o template dizia "60 dias" fixo, então um orçamento com validade de 30
// dias saía com o texto e a data se contradizendo.

// [ano, mês(0-11), dia] de uma coluna DATE — sem conversão de fuso.
function _ymdDeDate(v) {
  if (!v) return null;
  if (v instanceof Date) return [v.getFullYear(), v.getMonth(), v.getDate()];
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? [+m[1], +m[2] - 1, +m[3]] : null;
}

// [ano, mês(0-11), dia] de um timestamptz, no dia de calendário em São Paulo.
// "en-CA" formata como YYYY-MM-DD, o que torna o parse trivial.
function _ymdDeTimestamptz(v) {
  if (!v) return null;
  const s = new Date(v).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? [+m[1], +m[2] - 1, +m[3]] : null;
}

// Diferença em dias de calendário. Date.UTC evita que fuso ou horário de verão
// entrem na subtração — os dois lados viram meia-noite UTC do respectivo dia.
function _diasEntre(a, b) {
  return Math.round((Date.UTC(...b) - Date.UTC(...a)) / 86_400_000);
}

function validadeTexto(os) {
  const ate = _ymdDeDate(os.orcamento_valido_ate);
  // Sem data definida, mantém o prazo comercial padrão da empresa.
  if (!ate) return "60 dias";

  const base = _ymdDeDate(os.data_documento) || _ymdDeTimestamptz(os.criado_em);
  const dataStr = fmtDateOnlyBR(os.orcamento_valido_ate);
  if (!base) return `até ${dataStr}`;

  const dias = _diasEntre(base, ate);
  // Validade no passado (orçamento antigo) ou no mesmo dia: afirmar "X dias"
  // seria errado, então imprime só a data.
  if (dias <= 0) return `até ${dataStr}`;
  return `${dias} ${dias === 1 ? "dia" : "dias"} (até ${dataStr})`;
}

function fmtMoeda(v) {
  if (v == null || v === "") return "—";
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function timbradoBase64() {
  try {
    const buf = fs.readFileSync(path.join(PUBLIC_ROOT, "papel-timbrado.png"));
    return "data:image/png;base64," + buf.toString("base64");
  } catch { return null; }
}

async function buscarDadosAvulso(orcamentoId) {
  const r = await pool.query(
    `SELECT
       o.id,
       o.numero,
       o.status,
       o.tipo,
       o.metodo_reservatorio,
       o.constatacao,
       o.forma_pagamento,
       o.prazo_entrega,
       o.garantia,
       o.disponibilidade,
       o.valido_ate,
       o.data_documento,
       o.criado_em,
       o.valor,
       o.desconto_tipo,
       o.desconto_valor,
       o.desconto_base,
       o.condominio_id,
       COALESCE(NULLIF(c.nome_fantasia,''), c.nome, o.cliente_nome) AS condominio_nome,
       c.nome      AS condominio_razao_social,
       COALESCE(c.endereco, o.cliente_endereco) AS endereco,
       c.bairro, c.cidade, c.uf, c.cep,
       COALESCE(c.cnpj, o.cliente_documento) AS condominio_cnpj
     FROM orcamentos o
     LEFT JOIN condominios c ON c.id = o.condominio_id
     WHERE o.id = $1`,
    [orcamentoId]
  );
  if (!r.rows.length) throw new Error("Orçamento não encontrado");

  // `peca_usada` (094): a peça já foi trocada na visita. O PDF separa essas
  // linhas num bloco próprio — o síndico está aprovando a COBRANÇA do que já
  // foi feito, não um serviço a fazer. A data da visita vem da O.S. da peça.
  const linhasRes = await pool.query(
    `SELECT l.id, l.descricao, l.ficha_tecnica, l.quantidade, l.valor_unitario, l.tipo_servico,
            l.peca_usada, COALESCE(s.chegada_em, s.finalizada_em) AS visita_em
     FROM orcamento_linhas l
     LEFT JOIN os_pecas p ON p.id = l.os_peca_id
     LEFT JOIN ordens_servico s ON s.id = p.os_id
     WHERE l.orcamento_id = $1
     ORDER BY l.id ASC`,
    [orcamentoId]
  );

  const o = r.rows[0];
  // Rótulo do documento: condomínio sempre CNPJ; cliente avulso (sem
  // condomínio) mostra CPF quando tem até 11 dígitos, senão CNPJ.
  const docDigits = String(o.condominio_cnpj || "").replace(/\D/g, "");
  const docLabel = o.condominio_id ? "CNPJ" : (docDigits.length > 0 && docDigits.length <= 11 ? "CPF" : "CNPJ");
  // normalise para mesmo formato que buscarDadosOrcamento usa
  const os = {
    ...o,
    doc_label: docLabel,
    os_numero:                o.numero,
    orcamento_numero:         o.numero,
    orcamento_constatacao:    o.constatacao,
    orcamento_forma_pagamento: o.forma_pagamento,
    orcamento_prazo_entrega:  o.prazo_entrega,
    orcamento_garantia:       o.garantia,
    orcamento_disponibilidade: o.disponibilidade,
    orcamento_valido_ate:     o.valido_ate,
    orcamento_status:         o.status,
    // data_documento permite ao admin corrigir/definir a data exibida no PDF
    // sem mexer em criado_em (auditoria — quando o registro foi criado).
    finalizada_em:            o.data_documento || o.criado_em,
  };
  return { os, itens: linhasRes.rows, fotos: await _fotosDoOrcamento(orcamentoId) };
}

// As fotos que vão no orçamento (migration 105): as próprias e as da O.S.
// escolhidas. Só as que têm a imagem no banco (data URI) — foto antiga de
// O.S. que só tinha URL em disco não sobreviveu aos deploys.
async function _fotosDoOrcamento(orcamentoId) {
  try {
    const r = await pool.query(
      `SELECT COALESCE(f.legenda, osf.legenda) AS legenda,
              COALESCE(f.dados_base64, osf.dados_base64) AS dados
         FROM orcamento_fotos f
         LEFT JOIN os_fotos osf ON osf.id = f.os_foto_id
        WHERE f.orcamento_id = $1
        ORDER BY f.ordem, f.id`,
      [orcamentoId]
    );
    return r.rows.filter(x => x.dados && /^data:image\/(jpeg|png|webp);base64,/i.test(x.dados));
  } catch (e) {
    // Sem a tabela (105 não aplicada) o PDF sai como antes.
    console.error("[orcamento-pdf] fotos:", e.message);
    return [];
  }
}

// Valor fechado no total = sem preço por item no PDF. Total manual sem
// desconto, ou desconto em cima do valor digitado (migration 124). Com
// desconto sobre a soma dos itens (105), os preços continuam.
function _fechadoNoTotal(os) {
  return os.valor != null && (!os.desconto_tipo || os.desconto_base != null);
}

// Subtotal / desconto / total (migration 105). null = sem desconto.
function _resumoDesconto(os, itens) {
  if (!os.desconto_tipo) return null;
  // Desconto sobre o total digitado (124): a base é o valor antes do desconto,
  // e não a soma dos itens (que nesse caso nem aparecem com preço).
  const soma = os.desconto_base != null
    ? Number(os.desconto_base)
    : itens.reduce((acc, it) => acc + Number(it.valor_unitario || 0) * Number(it.quantidade), 0);
  const pct = os.desconto_tipo === "percentual";
  const desc = pct ? soma * Number(os.desconto_valor || 0) / 100 : Number(os.desconto_valor || 0);
  const rot = pct ? `Desconto (${String(Number(os.desconto_valor)).replace(".", ",")}%)` : "Desconto";
  return { soma, desc: Math.min(desc, soma), rot };
}

function _blocoDescontoHtml(r) {
  if (!r) return "";
  return `<div class="sub-row"><div class="sub-box">
    <div class="sub-l"><span>Subtotal</span><b>${escapeHtml(fmtMoeda(r.soma))}</b></div>
    <div class="sub-l sub-desc"><span>${escapeHtml(r.rot)}</span><b>− ${escapeHtml(fmtMoeda(r.desc))}</b></div>
  </div></div>`;
}

// Fotos: grade de 2 × 2, legenda embaixo. O CSS vem junto (FOTOS_CSS).
function _fotosHtml(fotos, num) {
  if (!fotos || !fotos.length) return "";
  const cel = fotos.map(f => `<figure class="foto"><div class="foto-img"><img src="${f.dados}" alt=""></div>${f.legenda ? `<figcaption>${escapeHtml(f.legenda)}</figcaption>` : ""}</figure>`).join("");
  return `<div class="sec fotos-sec"><div class="sec-title">${num ? `<span class="sec-num">${num}</span>` : ""}Fotos</div><div class="fotos-grid">${cel}</div></div>`;
}

const FOTOS_CSS = `
  .sub-row { display: flex; justify-content: flex-end; margin-top: 6px; }
  .sub-box { min-width: 230px; font-size: 11px; }
  .sub-l { display: flex; justify-content: space-between; gap: 18px; padding: 2px 4px; color: #4a5568; }
  .sub-l b { color: #1a1f2e; }
  .sub-desc b { color: #9b2c2c; }
  .fotos-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
  .foto { margin: 0; page-break-inside: avoid; break-inside: avoid; }
  .foto-img { height: 82mm; border: 1px solid #e2e8f0; border-radius: 4px; background: #f7fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .foto-img img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
  .foto figcaption { font-size: 10.5px; color: #2d3748; margin-top: 3px; line-height: 1.35; }
`;

const TIPO_SUBTITULO = {
  limpeza_reservatorio: "Limpeza e Higienização de Reservatório de Água Potável",
  dedetizacao: "Dedetização e Controle de Pragas Urbanas",
  limpeza_dedetizacao: "Limpeza de Reservatório de Água Potável + Dedetização",
};

function renderHTML({ os, itens, fotos }, areaP1, medidas = {}) {
  const timbrado = timbradoBase64();

  const orcNumero   = os.orcamento_numero || os.os_numero || String(os.id);
  const dataOrc     = fmtDataDocumento(os);
  const endParts    = [os.endereco, os.bairro, os.cidade && os.uf ? `${os.cidade}/${os.uf}` : (os.cidade || ""), os.cep ? `CEP ${os.cep}` : ""].filter(Boolean);
  const enderecoStr = endParts.join(" – ");
  const totalGeral  = os.valor != null
    ? Number(os.valor)
    : itens.reduce((acc, it) => acc + Number(it.valor_unitario || 0) * Number(it.quantidade), 0);
  const validadeStr = validadeTexto(os);
  // Total definido manualmente (`orcamentos.valor`) = o preço não vem da soma
  // dos itens. Nesse caso as colunas de valor unitário/total por item saem do
  // PDF (ficariam vazias ou contradiriam o total) — só o VALOR TOTAL aparece.
  // Com desconto (105), `valor` é a soma menos o desconto, e não um total
  // manual: os preços por item continuam no PDF.
  const totalManual = _fechadoNoTotal(os);
  const resumoDesc  = _resumoDesconto(os, itens);

  // ── Paginação ────────────────────────────────────────────────────────────────
  // AREA_P1 vem medido em mm pela passagem 1 do Puppeteer (altura real do cabeçalho)
  const AREA_P2   = 224; // mm = pagina-body das págs seguintes (297-48-25)
  const RODAPE_MM = os.desconto_tipo ? 42 : 30;  // total-box (+ subtotal e desconto) + sec condições + margens

  // Usa medidas reais do Puppeteer se disponíveis; fallback conservador caso contrário
  const ohP1       = medidas.ohP1       ?? 15;
  const ohPn       = medidas.ohPn       ?? 7;
  const mmBase     = medidas.mmItemBase  ?? 6;
  const mmFicha1   = medidas.mmItemFicha1 ?? 5;

  function mmItem(it) {
    if (!it.ficha_tecnica) return mmBase;
    return mmBase + it.ficha_tecnica.trim().split("\n").length * mmFicha1;
  }

  function paginar(lista) {
    const pags = [];
    let rest = lista.slice();

    const rowsP1 = Math.max(7, areaP1 - ohP1);

    let acc1 = 0;
    const p1 = [];
    for (const it of rest) {
      const h = mmItem(it);
      if (acc1 + h > rowsP1) break;
      p1.push(it);
      acc1 += h;
    }
    rest = rest.slice(p1.length);

    if (rest.length === 0 && acc1 + RODAPE_MM <= rowsP1) {
      pags.push({ itens: p1, showRodape: true });
      return pags;
    }
    pags.push({ itens: p1, showRodape: false });

    const rowsPN = Math.max(7, AREA_P2 - ohPn);
    while (rest.length > 0) {
      const alturaRest = rest.reduce((s, it) => s + mmItem(it), 0);
      if (alturaRest + RODAPE_MM <= rowsPN) {
        pags.push({ itens: rest.splice(0), showRodape: true });
      } else {
        let accN = 0;
        let count = 0;
        for (const it of rest) {
          const h = mmItem(it);
          if (accN + h > rowsPN) break;
          accN += h;
          count++;
        }
        pags.push({ itens: rest.splice(0, Math.max(1, count)), showRodape: false });
      }
    }

    if (!pags[pags.length - 1].showRodape) {
      pags.push({ itens: [], showRodape: true });
    }
    return pags;
  }

  // ── Peças usadas na visita × a instalar (094) ───────────────────────────
  // Só quando há alguma linha de peça usada: sem ela o PDF é o de sempre.
  // Os títulos de bloco entram na lista como pseudo-itens (`_grupo`), para a
  // paginação contar a altura deles como a de um item.
  let lista = itens;
  if (itens.some(it => it.peca_usada)) {
    const usadas = itens.filter(it => it.peca_usada);
    const resto = itens.filter(it => !it.peca_usada);
    // visita_em é timestamptz (chegada/finalização da O.S.): formatador COM fuso.
    const dias = [...new Set(usadas.map(it => it.visita_em && fmtDateBR(it.visita_em)).filter(Boolean))];
    const tituloUsadas = dias.length === 1 ? `Peças utilizadas na visita de ${dias[0]}` : "Peças utilizadas na visita";
    lista = [{ _grupo: tituloUsadas }, ...usadas, ...(resto.length ? [{ _grupo: "Peças e serviços a executar" }, ...resto] : [])];
  }
  const estrutura = paginar(lista);
  const bgStyle   = timbrado ? `background-image:url('${timbrado}');` : "";
  let   itemIdx   = 0;

  // ── HTML de cada página ────────────────────────────────────────────────────
  const paginasHtml = estrutura.map((pag, pgIdx) => {
    const isFirst = pgIdx === 0;
    let c = "";

    if (isFirst) {
      c += `
<div class="doc-info">
  <div class="doc-info-box">
    <div class="doc-title">ORÇAMENTO</div>
    <div class="doc-num">Nº ${escapeHtml(orcNumero)}</div>
    <div class="doc-date">Data: ${escapeHtml(dataOrc)}</div>
  </div>
</div>
<div class="cliente-box">
  <div class="sec-title">Cliente</div>
  <div class="cliente-nome">${escapeHtml(os.condominio_nome || "—")}</div>
  ${os.condominio_razao_social && os.condominio_razao_social !== os.condominio_nome ? `<div class="cliente-det">Razão social: ${escapeHtml(os.condominio_razao_social)}</div>` : ""}
  ${os.condominio_cnpj ? `<div class="cliente-det">${os.doc_label || "CNPJ"}: ${escapeHtml(os.condominio_cnpj)}</div>` : ""}
  ${enderecoStr ? `<div class="cliente-det">${escapeHtml(enderecoStr)}</div>` : ""}
</div>
<div class="sec">
  <div class="sec-title"><span class="sec-num">1</span>Constatação</div>
  <div class="constata-text">${escapeHtml(os.orcamento_constatacao || "")}</div>
</div>`;
    }

    // Tabela de itens
    if (pag.itens.length > 0 || isFirst) {
      c += `<div class="sec">`;
      if (isFirst) c += `<div class="sec-title"><span class="sec-num">2</span>Itens do Orçamento</div>`;
      c += `<table class="tabela-itens">
<thead><tr>
  <th class="it-idx">#</th>
  <th>Descrição / Especificações</th>
  <th class="it-num" style="width:44px;">Qtd</th>
  ${totalManual ? "" : `<th class="it-num" style="width:90px;">Valor Unit.</th>
  <th class="it-num" style="width:90px;">Total</th>`}
</tr></thead>
<tbody>`;
      if (itens.length === 0) {
        c += `<tr><td colspan="${totalManual ? 3 : 5}" class="it-vazio">Nenhum item adicionado ao orçamento.</td></tr>`;
      } else {
        pag.itens.forEach(it => {
          if (it._grupo) {
            c += `<tr class="it-grupo"><td colspan="${totalManual ? 3 : 5}">${escapeHtml(it._grupo)}</td></tr>`;
            return;
          }
          itemIdx++;
          const tot = it.valor_unitario == null ? null : Number(it.valor_unitario) * Number(it.quantidade);
          const fichaHtml = it.ficha_tecnica
            ? `<div class="ficha">${escapeHtml(it.ficha_tecnica).replace(/\n/g, "<br>")}</div>`
            : "";
          c += `<tr>
  <td class="it-idx">${itemIdx}</td>
  <td class="it-desc"><div class="it-desc-text">${escapeHtml(it.descricao)}</div>${fichaHtml}</td>
  <td class="it-num">${it.quantidade}</td>
  ${totalManual ? "" : `<td class="it-num">${fmtMoeda(it.valor_unitario)}</td>
  <td class="it-num">${fmtMoeda(tot)}</td>`}
</tr>`;
        });
      }
      c += `</tbody></table>`;
      if (pag.showRodape) {
        c += _blocoDescontoHtml(resumoDesc);
        c += `<div class="total-row"><div class="total-box">VALOR TOTAL<span>${escapeHtml(fmtMoeda(totalGeral))}</span></div></div>`;
      }
      c += `</div>`;
    } else if (pag.showRodape) {
      // Página só de rodapé (os itens encheram a anterior): sem isto o total
      // sumia, porque ele só era desenhado junto da tabela.
      c += `<div class="sec">${_blocoDescontoHtml(resumoDesc)}<div class="total-row"><div class="total-box">VALOR TOTAL<span>${escapeHtml(fmtMoeda(totalGeral))}</span></div></div></div>`;
    }

    // Condições Comerciais (última página)
    if (pag.showRodape) {
      c += `<div class="sec">
  <div class="sec-title"><span class="sec-num">3</span>Condições Comerciais</div>
  <div class="cond-grid">
    <div class="cond-item">
      <div class="cond-key">Forma de Pagamento</div>
      <div class="cond-val">${escapeHtml(os.orcamento_forma_pagamento || "Via boleto bancário")}</div>
    </div>
    <div class="cond-item">
      <div class="cond-key">Prazo de Entrega</div>
      <div class="cond-val">${escapeHtml(os.orcamento_prazo_entrega || "5 dias úteis após aprovação")}</div>
    </div>
    ${semGarantia(os) ? "" : `<div class="cond-item">
      <div class="cond-key">Garantia</div>
      <div class="cond-val">${escapeHtml(os.orcamento_garantia || "12 meses por defeito de fabricação")}</div>
    </div>`}
    <div class="cond-item">
      <div class="cond-key">Validade da Proposta</div>
      <div class="cond-val">${escapeHtml(validadeStr)}</div>
    </div>
  </div>
</div>`;
    }

    const extraClass = isFirst ? " pagina--primeira" : "";
    return `<div class="pagina${extraClass}" style="${bgStyle}"><div class="pagina-body">${c}</div></div>`;
  }).join("\n");

  // Fotos (migration 105): páginas próprias depois das condições, 4 por página.
  let fotosPaginas = "";
  for (let i = 0; i < (fotos || []).length; i += 4) {
    fotosPaginas += `\n<div class="pagina" style="${bgStyle}"><div class="pagina-body">${_fotosHtml(fotos.slice(i, i + 4), i === 0 ? 4 : null)}</div></div>`;
  }

  // ── Documento completo ─────────────────────────────────────────────────────
  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<title>Orçamento ${escapeHtml(orcNumero)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #ccc; }

  .pagina {
    width: 210mm;
    height: 297mm;
    overflow: hidden;
    position: relative;
    background-size: 100% 100%;
    background-repeat: no-repeat;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    padding: 48mm 20mm 25mm 20mm;
    page-break-after: always;
    font-family: Arial, Helvetica, sans-serif;
    color: #1a1f2e;
    font-size: 10px;
    line-height: 1.4;
  }
  .pagina:last-child { page-break-after: avoid; }
  .pagina--primeira { padding-top: 28mm; padding-bottom: 25mm; }
  /* Garante que o conteúdo nunca invade o endereço do timbrado (padding-bottom) */
  .pagina--primeira .pagina-body { height: 244mm; overflow: hidden; }
  .pagina:not(.pagina--primeira) .pagina-body { height: 224mm; overflow: hidden; }

  /* ── Número / data do orçamento ── */
  .doc-info { display: flex; justify-content: flex-end; margin-bottom: 24px; }
  .doc-info-box { text-align: right; }
  .doc-info-box .doc-title { font-size: 14px; font-weight: bold; color: #1a1f2e; letter-spacing: 1px; }
  .doc-info-box .doc-num   { font-size: 11px; color: #c07a00; font-weight: bold; margin-top: 2px; }
  .doc-info-box .doc-date  { font-size: 11px; color: #4a5568; margin-top: 2px; }

  /* ── Cliente ── */
  .cliente-box {
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 7px 11px;
    margin-bottom: 8px;
    background: rgba(248,250,252,0.92);
  }
  .cliente-box .sec-title { font-size: 15px; font-weight: bold; color: #1e3a5f; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
  .cliente-nome { font-size: 14px; font-weight: bold; color: #1a1f2e; }
  .cliente-det  { font-size: 11px; color: #4a5568; margin-top: 2px; }

  /* ── Seções ── */
  .sec { margin-bottom: 8px; }
  .sec-title {
    font-size: 15px;
    font-weight: bold;
    color: #1e3a5f;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    padding: 3px 0;
    border-bottom: 1.5px solid #f0b014;
    margin-bottom: 5px;
  }
  .sec-num {
    display: inline-block;
    background: #f0b014;
    color: #fff;
    font-size: 10px;
    font-weight: bold;
    padding: 1px 4px;
    border-radius: 3px;
    margin-right: 4px;
  }

  /* ── Constatação ── */
  .constata-text {
    font-size: 13.5px;
    color: #2d3748;
    white-space: pre-wrap;
    word-break: break-word;
    overflow-wrap: break-word;
    padding: 4px 6px;
    border: 1px dashed #cbd5e0;
    border-radius: 4px;
    background: rgba(250,251,252,0.92);
    min-height: 24px;
  }

  /* ── Tabela de itens ── */
  .tabela-itens { width: 100%; border-collapse: collapse; font-size: 11px; }
  .tabela-itens thead tr { background: #1e3a5f; color: #fff; }
  .tabela-itens th {
    padding: 4px 6px;
    text-align: left;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
  .tabela-itens th.it-num { text-align: right; }
  .tabela-itens tbody tr:nth-child(even) { background: rgba(247,250,252,0.9); }
  .tabela-itens td { padding: 4px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .tabela-itens tr.it-grupo td { padding: 7px 6px 4px; background: #fff; color: #1e3a5f; font-weight: 700; font-size: 10.5px; border-bottom: 1px solid #1e3a5f; }
  .it-idx  { width: 22px; text-align: center; color: #718096; }
  .it-desc-text { font-weight: 700; font-size: 12px; }
  .it-num  { text-align: right; white-space: nowrap; }
  .ficha {
    margin-top: 2px;
    font-size: 9.5px;
    color: #4a5568;
    background: rgba(240,244,248,0.95);
    border-left: 3px solid #f0b014;
    padding: 2px 4px;
    border-radius: 0 3px 3px 0;
  }
  .it-vazio { text-align: center; color: #a0aec0; font-style: italic; padding: 14px; }

  /* ── Total ── */
  .total-row { display: flex; justify-content: flex-end; margin-top: 5px; }
  .total-box {
    background: #1e3a5f;
    color: #fff;
    padding: 6px 16px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: bold;
    letter-spacing: 0.5px;
  }
  .total-box span { color: #f0b014; margin-left: 10px; }

  /* ── Condições ── */
  .cond-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 16px; }
  .cond-item { font-size: 11.5px; }
  .cond-key  { color: #4a5568; font-weight: bold; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; }
  .cond-val  { color: #1a1f2e; margin-top: 1px; }
</style>
</head>
<style>${FOTOS_CSS}</style>
<body>
${paginasHtml}${fotosPaginas}
</body></html>`;
}

// Renderiza apenas o cabeçalho fixo da pág 1 (doc-info + cliente + constatação)
// num div #measure de 170mm de largura para medir a altura real via page.evaluate().
function renderMeasureHTML({ os }) {
  const orcNumero   = os.orcamento_numero || os.os_numero || String(os.id);
  const dataOrc     = fmtDataDocumento(os);
  const endParts    = [os.endereco, os.bairro, os.cidade && os.uf ? `${os.cidade}/${os.uf}` : (os.cidade || ""), os.cep ? `CEP ${os.cep}` : ""].filter(Boolean);
  const enderecoStr = endParts.join(" – ");

  // Precisa espelhar exatamente a tabela do renderHTML: com total manual as
  // colunas de valor somem, a descrição fica mais larga e a altura da linha
  // medida aqui muda — se divergir, a paginação erra.
  const totalManual = _fechadoNoTotal(os);

  const theadHtml = `<thead><tr>
    <th class="it-idx">#</th>
    <th>Descrição / Especificações</th>
    <th class="it-num" style="width:44px;">Qtd</th>
    ${totalManual ? "" : `<th class="it-num" style="width:90px;">Valor Unit.</th>
    <th class="it-num" style="width:90px;">Total</th>`}
  </tr></thead>`;

  const tdsMoeda = totalManual ? "" : `<td class="it-num">R$&nbsp;0,00</td><td class="it-num">R$&nbsp;0,00</td>`;

  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8">
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { width: 210mm; background: white; font-family: Arial, Helvetica, sans-serif; color: #1a1f2e; font-size: 10px; line-height: 1.4; }
.measure-box { width: 170mm; overflow: hidden; }
.doc-info { display: flex; justify-content: flex-end; margin-bottom: 24px; }
.doc-info-box { text-align: right; }
.doc-info-box .doc-title { font-size: 14px; font-weight: bold; letter-spacing: 1px; }
.doc-info-box .doc-num   { font-size: 11px; color: #c07a00; font-weight: bold; margin-top: 2px; }
.doc-info-box .doc-date  { font-size: 11px; color: #4a5568; margin-top: 2px; }
.cliente-box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 11px; margin-bottom: 8px; background: rgba(248,250,252,0.92); }
.cliente-box .sec-title { font-size: 15px; font-weight: bold; color: #1e3a5f; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
.cliente-nome { font-size: 14px; font-weight: bold; }
.cliente-det  { font-size: 11px; color: #4a5568; margin-top: 2px; }
.sec { margin-bottom: 8px; }
.sec-title { font-size: 15px; font-weight: bold; color: #1e3a5f; text-transform: uppercase; letter-spacing: 0.5px; padding: 3px 0; border-bottom: 1.5px solid #f0b014; margin-bottom: 5px; }
.sec-num { display: inline-block; background: #f0b014; color: #fff; font-size: 10px; font-weight: bold; padding: 1px 4px; border-radius: 3px; margin-right: 4px; }
.constata-text { font-size: 13.5px; color: #2d3748; white-space: pre-wrap; word-break: break-word; overflow-wrap: break-word; padding: 4px 6px; border: 1px dashed #cbd5e0; border-radius: 4px; background: rgba(250,251,252,0.92); min-height: 24px; }
.tabela-itens { width: 100%; border-collapse: collapse; font-size: 11px; }
.tabela-itens th { padding: 4px 6px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; }
.tabela-itens th.it-num { text-align: right; }
.tabela-itens td { padding: 4px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
.it-idx { width: 22px; text-align: center; color: #718096; }
.it-desc-text { font-weight: 700; font-size: 12px; }
.it-num { text-align: right; white-space: nowrap; }
.ficha { margin-top: 2px; font-size: 9.5px; color: #4a5568; background: rgba(240,244,248,0.95); border-left: 3px solid #f0b014; padding: 2px 4px; border-radius: 0 3px 3px 0; }
</style>
</head>
<body>
<div id="measure" class="measure-box">
<div class="doc-info">
  <div class="doc-info-box">
    <div class="doc-title">ORÇAMENTO</div>
    <div class="doc-num">Nº ${escapeHtml(orcNumero)}</div>
    <div class="doc-date">Data: ${escapeHtml(dataOrc)}</div>
  </div>
</div>
<div class="cliente-box">
  <div class="sec-title">Cliente</div>
  <div class="cliente-nome">${escapeHtml(os.condominio_nome || "—")}</div>
  ${os.condominio_razao_social && os.condominio_razao_social !== os.condominio_nome ? `<div class="cliente-det">Razão social: ${escapeHtml(os.condominio_razao_social)}</div>` : ""}
  ${os.condominio_cnpj ? `<div class="cliente-det">${os.doc_label || "CNPJ"}: ${escapeHtml(os.condominio_cnpj)}</div>` : ""}
  ${enderecoStr ? `<div class="cliente-det">${escapeHtml(enderecoStr)}</div>` : ""}
</div>
<div class="sec">
  <div class="sec-title"><span class="sec-num">1</span>Constatação</div>
  <div class="constata-text">${escapeHtml(os.orcamento_constatacao || "")}</div>
</div>
</div>

<!-- Overhead da seção de itens na pág 1: sec-title + thead (sem margin-bottom do .sec — ela fica na cauda e é clipada pelo overflow:hidden) -->
<div id="items-oh-p1" class="measure-box">
  <div class="sec" style="margin-bottom:0">
    <div class="sec-title"><span class="sec-num">2</span>Itens do Orçamento</div>
    <table class="tabela-itens">${theadHtml}</table>
  </div>
</div>

<!-- Overhead da seção de itens nas págs 2+: só thead (sem sec-title, sem margin-bottom) -->
<div id="items-oh-pn" class="measure-box">
  <div class="sec" style="margin-bottom:0">
    <table class="tabela-itens">${theadHtml}</table>
  </div>
</div>

<!-- Linha de item sem ficha técnica -->
<div id="item-base" class="measure-box">
  <table class="tabela-itens">
    <tbody><tr>
      <td class="it-idx">1</td>
      <td class="it-desc"><div class="it-desc-text">Serviço de manutenção preventiva</div></td>
      <td class="it-num">1</td>${tdsMoeda}
    </tr></tbody>
  </table>
</div>

<!-- Linha de item com 1 linha de ficha técnica -->
<div id="item-ficha1" class="measure-box">
  <table class="tabela-itens">
    <tbody><tr>
      <td class="it-idx">1</td>
      <td class="it-desc"><div class="it-desc-text">Serviço de manutenção preventiva</div><div class="ficha">Especificação técnica do serviço realizado na unidade</div></td>
      <td class="it-num">1</td>${tdsMoeda}
    </tr></tbody>
  </table>
</div>
</body></html>`;
}

// ─── Orçamento de serviço (limpeza de reservatório / dedetização / combo) ───
// Diferente do orçamento de peças: em vez de tabela de itens, o conteúdo é
// descritivo (cláusulas), com os valores aparecendo separados só no final.
// Conteúdo flui naturalmente entre páginas (sem paginação manual) usando o
// mesmo esquema de timbrado via header/footer do Puppeteer que
// `contrato-pdf.service.js` já usa para conteúdo de tamanho variável.

// `especificacao` é texto livre digitado pelo admin na "ficha técnica" da
// linha do reservatório (ex.: "2 superiores e 1 inferior") — se vazio, a
// cláusula fica com o texto genérico de sempre.
function clausulasLimpezaReservatorio(especificacao) {
  const espHtml = especificacao
    ? `<p><strong>Especificação:</strong> ${escapeHtml(especificacao)}.</p>`
    : "";
  return `
<div class="clausula">
  <div class="clausula-titulo">Cláusula Primeira – Objeto</div>
  <p>O presente orçamento tem por objeto a prestação de serviços de limpeza e higienização de reservatório(s) de água potável (caixa d'água) do condomínio acima identificado, com mão de obra especializada e produtos saneantes registrados nos órgãos competentes.</p>
  ${espHtml}
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Segunda – Escopo dos Serviços</div>
  <p>Esvaziamento total do(s) reservatório(s); remoção mecânica de sedimentos, lodo e materiais depositados; escovação e lavagem das paredes, fundo e tampa; desinfecção com hipoclorito de sódio em dosagem técnica adequada; enxágue e preenchimento; verificação da vedação da tampa de acesso.</p>
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Terceira – Normas, Periodicidade e Garantia</div>
  <p>Serviço executado em conformidade com a NBR 5626 (instalações prediais de água fria) e normas da Vigilância Sanitária. Periodicidade recomendada: a cada 6 (seis) meses. Será emitido Laudo Técnico de Limpeza com ART (Anotação de Responsabilidade Técnica) ao final do serviço.</p>
</div>`;
}

// Mesma limpeza, feita com robô aspirador subaquático (migration 108,
// `orcamentos.metodo_reservatorio = 'robo'`). Não esvazia o reservatório nem
// corta o abastecimento — é justamente o que o cliente compra nesta versão,
// então a frase aparece já no Objeto.
function clausulasLimpezaReservatorioRobo(especificacao) {
  const espHtml = especificacao
    ? `<p><strong>Especificação:</strong> ${escapeHtml(especificacao)}.</p>`
    : "";
  return `
<div class="clausula">
  <div class="clausula-titulo">Cláusula Primeira – Objeto</div>
  <p>O presente orçamento tem por objeto a prestação de serviços de limpeza e higienização de reservatório(s) de água potável (caixa d'água) do condomínio acima identificado por sistema robotizado de aspiração subaquática, sem necessidade de esvaziamento e sem interrupção do abastecimento de água, com mão de obra especializada e produtos saneantes registrados nos órgãos competentes.</p>
  ${espHtml}
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Segunda – Escopo dos Serviços</div>
  <p>Inspeção do(s) reservatório(s); aspiração robotizada de sedimentos, lodo e materiais depositados; descarte do material aspirado; desinfecção com hipoclorito de sódio em dosagem técnica adequada; verificação da vedação da tampa de acesso.</p>
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Terceira – Normas, Periodicidade e Garantia</div>
  <p>Serviço executado em conformidade com a NBR 5626 (instalações prediais de água fria) e normas da Vigilância Sanitária. Periodicidade recomendada: a cada 6 (seis) meses. Será emitido Laudo Técnico de Limpeza com ART (Anotação de Responsabilidade Técnica) ao final do serviço.</p>
</div>`;
}

function _clausulasReservatorio(os, itens) {
  const esp = acharEspecificacaoReservatorio(itens);
  return os.metodo_reservatorio === "robo"
    ? clausulasLimpezaReservatorioRobo(esp)
    : clausulasLimpezaReservatorio(esp);
}

// Recebe especificação pelo mesmo caminho da limpeza. Antes não recebia nada,
// e o campo que o admin oferecia para dedetização não aparecia em lugar nenhum
// do documento — o texto ia pro banco e morria ali.
// `semGar`: a cláusula de normas carrega a garantia de 90 dias de retratamento;
// orçamento marcado sem garantia tira a frase e o "Garantia" do título.
function clausulasDedetizacao(especificacao, semGar = false) {
  const espHtml = especificacao
    ? `<p><strong>Especificação:</strong> ${escapeHtml(especificacao)}.</p>`
    : "";
  return `
<div class="clausula">
  <div class="clausula-titulo">Cláusula Primeira – Objeto</div>
  <p>O presente orçamento tem por objeto a prestação de serviços de dedetização (controle de pragas urbanas) nas áreas comuns do condomínio acima identificado, com mão de obra especializada e produtos saneantes desinfestantes registrados nos órgãos competentes.</p>
  ${espHtml}
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Segunda – Escopo dos Serviços</div>
  <p>Aplicação de produtos saneantes desinfestantes registrados no Ministério da Saúde e no MAPA (Ministério da Agricultura, Pecuária e Abastecimento), com foco no controle de baratas, formigas, aranhas, grilos, mosquitos e demais pragas urbanas nas áreas comuns.</p>
</div>
<div class="clausula">
  <div class="clausula-titulo">Cláusula Terceira – ${semGar ? "Normas" : "Normas e Garantia"}</div>
  <p>Serviço executado em conformidade com a legislação sanitária vigente. Será emitido Laudo Técnico com ART, relacionando os produtos aplicados (nome comercial, registro e concentração).${semGar ? "" : " Garantia de 90 (noventa) dias para retratamento sem custo adicional em caso de reinfestação."}</p>
</div>`;
}

// Acha a linha de "limpeza de reservatório" entre os itens do orçamento pra
// puxar a especificação (ficha_tecnica) digitada pelo admin — funciona tanto
// sozinho quanto no combo (a linha de dedetização não bate no regex).
// A especificação que entra na Cláusula Primeira mora no `ficha_tecnica` da
// linha do serviço. Achá-la por REGEX na descrição era frágil: bastava alguém
// reescrever "Limpeza e Higienização de Reservatório…" como "Higienização da
// caixa d'água" e a especificação sumia do PDF em silêncio — sem erro, sem
// aviso, e o cliente recebia a cláusula incompleta.
//
// Desde a migration 068 a linha carrega `tipo_servico`, então a busca é por
// chave. O regex fica como fallback para as linhas gravadas antes da migration
// que o backfill não alcançou (descrição fora do padrão) — exatamente os casos
// em que ele já era a única pista disponível.
function _especificacaoDaLinha(itens, chave, regexLegado) {
  const lista = itens || [];
  const porChave = lista.find(it => it.tipo_servico === chave);
  const item = porChave || lista.find(it => regexLegado.test(it.descricao || ""));
  return item?.ficha_tecnica ? String(item.ficha_tecnica).trim() : null;
}

function acharEspecificacaoReservatorio(itens) {
  return _especificacaoDaLinha(itens, "limpeza_reservatorio", /reservat[oó]rio/i);
}

function acharEspecificacaoDedetizacao(itens) {
  return _especificacaoDaLinha(itens, "dedetizacao", /dedetiza|praga/i);
}

const CLAUSULAS_POR_TIPO = {
  limpeza_reservatorio: (itens, semGar, os) => _clausulasReservatorio(os, itens),
  dedetizacao: (itens, semGar) => clausulasDedetizacao(acharEspecificacaoDedetizacao(itens), semGar),
  limpeza_dedetizacao: (itens, semGar, os) => `
<div class="servico-header">Serviço 1 – Limpeza de Reservatório de Água Potável${os.metodo_reservatorio === "robo" ? " (Robô Aspirador)" : ""}</div>
${_clausulasReservatorio(os, itens)}
<div class="servico-header">Serviço 2 – Dedetização</div>
${clausulasDedetizacao(acharEspecificacaoDedetizacao(itens), semGar)}`,
};

function renderHTMLServico({ os, itens, fotos }, timbrado) {
  const orcNumero     = os.orcamento_numero || os.os_numero || String(os.id);
  const dataOrc       = fmtDataDocumento(os);
  const endParts      = [os.endereco, os.bairro, os.cidade && os.uf ? `${os.cidade}/${os.uf}` : (os.cidade || ""), os.cep ? `CEP ${os.cep}` : ""].filter(Boolean);
  const enderecoStr   = endParts.join(" – ");
  const tipoSubtitulo = TIPO_SUBTITULO[os.tipo] || "";
  const clausulasHtml = (CLAUSULAS_POR_TIPO[os.tipo] || (() => ""))(itens, semGarantia(os), os);
  const validadeStr   = validadeTexto(os);
  const totalGeral    = os.valor != null
    ? Number(os.valor)
    : itens.reduce((acc, it) => acc + Number(it.valor_unitario || 0) * Number(it.quantidade), 0);

  // Mesma regra do orçamento de peças: total manual (`orcamentos.valor`) tira o
  // valor por linha — a lista vira só a relação dos serviços cobertos.
  const totalManual = _fechadoNoTotal(os);
  const resumoDesc  = _resumoDesconto(os, itens);

  const valoresHtml = itens.length
    ? itens.map(it => {
        const tot       = it.valor_unitario == null ? null : Number(it.valor_unitario) * Number(it.quantidade);
        const qtdSuffix = Number(it.quantidade) > 1 ? ` (${it.quantidade}x)` : "";
        const numHtml   = totalManual ? "" : `<span class="valor-num">${escapeHtml(fmtMoeda(tot))}</span>`;
        return `<div class="valor-row"><span class="valor-desc">${escapeHtml(it.descricao)}${qtdSuffix}</span>${numHtml}</div>`;
      }).join("")
    : `<div class="valor-row valor-vazio">Nenhum valor lançado.</div>`;

  const pc = "-webkit-print-color-adjust:exact;print-color-adjust:exact;";
  const timbradoTag = timbrado
    ? `<div class="timbrado-bg"><img class="timbrado-img" src="${timbrado}" /></div>`
    : "";

  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<title>Orçamento ${escapeHtml(orcNumero)}</title>
<style>
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: Arial, Helvetica, sans-serif;
  font-size: 11px;
  line-height: 1.55;
  color: #1a1f2e;
  padding: 0 22mm;
}

.timbrado-bg { position: fixed; top: 0; left: 0; right: 0; bottom: 0; overflow: hidden; z-index: -1; ${pc} }
.timbrado-img { position: absolute; top: -38mm; left: 0; width: 210mm; height: 297mm; display: block; ${pc} }

.doc-info { display: flex; justify-content: flex-end; margin-bottom: 16px; }
.doc-info-box { text-align: right; }
.doc-info-box .doc-title    { font-size: 14px; font-weight: bold; color: #1a1f2e; letter-spacing: 1px; }
.doc-info-box .doc-subtitle { font-size: 9.5px; color: #1e3a5f; font-weight: 600; margin-top: 2px; }
.doc-info-box .doc-num      { font-size: 11px; color: #c07a00; font-weight: bold; margin-top: 2px; }
.doc-info-box .doc-date     { font-size: 9px; color: #4a5568; margin-top: 2px; }

.cliente-box {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 7px 11px;
  margin-bottom: 14px;
  background: rgba(248,250,252,0.92);
}
.cliente-box .sec-title { font-size: 9px; font-weight: bold; color: #1e3a5f; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; }
.cliente-nome { font-size: 12px; font-weight: bold; color: #1a1f2e; }
.cliente-det  { font-size: 9px; color: #4a5568; margin-top: 2px; }

.obs-box {
  font-size: 10px; color: #2d3748; white-space: pre-wrap; word-break: break-word;
  padding: 6px 8px; border: 1px dashed #cbd5e0; border-radius: 4px;
  background: rgba(250,251,252,0.92); margin-bottom: 14px;
}

.servico-header {
  font-size: 10.5px; font-weight: bold; color: #fff; background: #1e3a5f;
  padding: 5px 10px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.5px;
  margin: 16px 0 10px 0; page-break-after: avoid;
}
.servico-header:first-of-type { margin-top: 2px; }

.clausula { margin-bottom: 12px; page-break-inside: avoid; }
.clausula-titulo { font-size: 11px; font-weight: bold; color: #1a1f2e; margin-bottom: 4px; text-decoration: underline; page-break-after: avoid; }
.clausula p { margin: 0; text-align: justify; }

.sec { margin-bottom: 14px; }
.sec-title {
  font-size: 9.5px; font-weight: bold; color: #1e3a5f; text-transform: uppercase;
  letter-spacing: 0.5px; padding: 3px 0; border-bottom: 1.5px solid #f0b014; margin-bottom: 8px;
  page-break-after: avoid;
}

.valores-sec { page-break-inside: avoid; }
.valores-box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; background: rgba(248,250,252,0.92); }
.valor-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; page-break-inside: avoid; }
.valor-row:last-child { border-bottom: none; }
.valor-desc { color: #2d3748; }
.valor-num  { font-weight: 600; color: #1a1f2e; white-space: nowrap; margin-left: 12px; }
.valor-vazio { color: #a0aec0; font-style: italic; justify-content: center; }

.total-row { display: flex; justify-content: flex-end; margin-top: 10px; page-break-inside: avoid; }
.total-box { background: #1e3a5f; color: #fff; padding: 6px 16px; border-radius: 6px; font-size: 12px; font-weight: bold; letter-spacing: 0.5px; }
.total-box span { color: #f0b014; margin-left: 10px; }

.cond-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 16px; page-break-inside: avoid; }
.cond-item { font-size: 9.5px; }
.cond-key  { color: #4a5568; font-weight: bold; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.3px; }
.cond-val  { color: #1a1f2e; margin-top: 1px; }
</style>
</head>
<body>
${timbradoTag}

<div class="doc-info">
  <div class="doc-info-box">
    <div class="doc-title">ORÇAMENTO</div>
    ${tipoSubtitulo ? `<div class="doc-subtitle">${escapeHtml(tipoSubtitulo)}</div>` : ""}
    <div class="doc-num">Nº ${escapeHtml(orcNumero)}</div>
    <div class="doc-date">Data: ${escapeHtml(dataOrc)}</div>
  </div>
</div>

<div class="cliente-box">
  <div class="sec-title">Cliente</div>
  <div class="cliente-nome">${escapeHtml(os.condominio_nome || "—")}</div>
  ${os.condominio_razao_social && os.condominio_razao_social !== os.condominio_nome ? `<div class="cliente-det">Razão social: ${escapeHtml(os.condominio_razao_social)}</div>` : ""}
  ${os.condominio_cnpj ? `<div class="cliente-det">${os.doc_label || "CNPJ"}: ${escapeHtml(os.condominio_cnpj)}</div>` : ""}
  ${enderecoStr ? `<div class="cliente-det">${escapeHtml(enderecoStr)}</div>` : ""}
</div>

${os.orcamento_constatacao ? `<div class="obs-box">${escapeHtml(os.orcamento_constatacao).replace(/\n/g, "<br>")}</div>` : ""}

${clausulasHtml}

<div class="sec valores-sec">
  <div class="sec-title">Valores dos Serviços</div>
  <div class="valores-box">${valoresHtml}</div>
  ${_blocoDescontoHtml(resumoDesc)}
  <div class="total-row"><div class="total-box">VALOR TOTAL<span>${escapeHtml(fmtMoeda(totalGeral))}</span></div></div>
</div>

<div class="sec">
  <div class="sec-title">Condições Comerciais</div>
  <div class="cond-grid">
    <div class="cond-item">
      <div class="cond-key">Forma de Pagamento</div>
      <div class="cond-val">${escapeHtml(os.orcamento_forma_pagamento || "Via boleto bancário")}</div>
    </div>
    <div class="cond-item">
      <div class="cond-key">Prazo de Execução</div>
      <div class="cond-val">${escapeHtml(os.orcamento_prazo_entrega || "5 dias úteis após aprovação")}</div>
    </div>
    <div class="cond-item">
      <div class="cond-key">Validade da Proposta</div>
      <div class="cond-val">${escapeHtml(validadeStr)}</div>
    </div>
  </div>
</div>

${_fotosHtml(fotos, null)}
<style>${FOTOS_CSS} .fotos-sec { page-break-before: always; } .fotos-sec .foto-img { height: 78mm; }</style>
</body></html>`;
}

const PUPPETEER_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--no-zygote",
];

let _browser = null;

async function getBrowser() {
  if (_browser) {
    try {
      // Valida que o processo ainda está vivo
      await _browser.version();
      return _browser;
    } catch {
      _browser = null;
    }
  }
  _browser = await puppeteer.launch({ args: PUPPETEER_ARGS, headless: true });
  return _browser;
}

async function _gerarPdf(dados, subdir, idStr) {
  const { os } = dados;
  const orcNumero = os.orcamento_numero || os.os_numero || idStr;

  const dir  = path.join(UPLOAD_ROOT, subdir, idStr);
  await fsp.mkdir(dir, { recursive: true });
  const filename   = `orcamento-${orcNumero}.pdf`;
  const fpath      = path.join(dir, filename);
  const urlPublica = `/uploads/orcamentos/${subdir}/${idStr}/${filename}`;

  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    // Passagem 1: medir alturas reais via DOM (cabeçalho, overhead itens, item row)
    await page.setViewport({ width: 794, height: 2000, deviceScaleFactor: 1 });
    await page.setContent(renderMeasureHTML(dados), { waitUntil: "domcontentloaded", timeout: 30000 });
    const m = await page.evaluate(() => ({
      headerPx:    document.getElementById("measure").offsetHeight,
      ohP1Px:      document.getElementById("items-oh-p1").offsetHeight,
      ohPnPx:      document.getElementById("items-oh-pn").offsetHeight,
      itemBasePx:  document.getElementById("item-base").offsetHeight,
      itemFichaPx: document.getElementById("item-ficha1").offsetHeight,
    }));
    const areaP1       = Math.max(14, Math.round(244 - m.headerPx * MM_PER_PX));
    const ohP1         = m.ohP1Px   * MM_PER_PX;
    const ohPn         = m.ohPnPx   * MM_PER_PX;
    const mmItemBase   = m.itemBasePx  * MM_PER_PX;
    const mmItemFicha1 = (m.itemFichaPx - m.itemBasePx) * MM_PER_PX;
    console.log(`[orcamento-pdf] headerMm=${(m.headerPx*MM_PER_PX).toFixed(1)} areaP1=${areaP1} ohP1=${ohP1.toFixed(1)} ohPn=${ohPn.toFixed(1)} itemBase=${mmItemBase.toFixed(1)} itemFicha1=${mmItemFicha1.toFixed(1)} itens=${dados.itens.length}`);

    // Passagem 2: gerar PDF com medidas exatas
    const html = renderHTML(dados, areaP1, { ohP1, ohPn, mmItemBase, mmItemFicha1 });
    await page.setViewport({ width: 1200, height: 1600, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 30000 });
    const pdfBuf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
      displayHeaderFooter: false,
    });
    const buf = Buffer.isBuffer(pdfBuf) ? pdfBuf : Buffer.from(pdfBuf);
    await fsp.writeFile(fpath, buf);
  } finally {
    await page.close();
  }

  return { pdf_url: urlPublica, fpath };
}

async function _gerarPdfServico(dados, subdir, idStr) {
  const { os } = dados;
  const orcNumero = os.orcamento_numero || os.os_numero || idStr;

  const dir  = path.join(UPLOAD_ROOT, subdir, idStr);
  await fsp.mkdir(dir, { recursive: true });
  const filename   = `orcamento-${orcNumero}.pdf`;
  const fpath      = path.join(dir, filename);
  const urlPublica = `/uploads/orcamentos/${subdir}/${idStr}/${filename}`;

  const timbrado = timbradoBase64();
  const html     = renderHTMLServico(dados, timbrado);
  const pc = "-webkit-print-color-adjust:exact;print-color-adjust:exact;";

  // Timbrado dividido em header/footer do Puppeteer (conteúdo flui
  // naturalmente entre páginas — mesmo esquema de contrato-pdf.service.js).
  // Margens calibradas medindo os pixels reais de public/papel-timbrado.png:
  // logo termina a ~36mm do topo, endereço do rodapé começa a ~22,5mm do
  // fundo — 38mm/25mm dão folga sem desperdiçar espaço de conteúdo útil.
  const headerTemplate = timbrado
    ? `<style>*{margin:0!important;padding:0!important;}</style><div style="width:210mm;height:38mm;overflow:hidden;${pc}"><img src="${timbrado}" style="width:210mm;height:297mm;display:block;${pc}" /></div>`
    : "<span></span>";
  const footerTemplate = timbrado
    ? `<style>*{margin:0!important;padding:0!important;}</style><div style="width:210mm;height:25mm;overflow:hidden;position:relative;${pc}"><img src="${timbrado}" style="position:absolute;bottom:0;left:0;width:210mm;height:297mm;display:block;${pc}" /></div>`
    : "<span></span>";

  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1200, height: 1600, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 30000 });
    const pdfBuf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "38mm", right: "0", bottom: "25mm", left: "0" },
      displayHeaderFooter: true,
      headerTemplate,
      footerTemplate,
    });
    const buf = Buffer.isBuffer(pdfBuf) ? pdfBuf : Buffer.from(pdfBuf);
    await fsp.writeFile(fpath, buf);
  } finally {
    await page.close();
  }

  return { pdf_url: urlPublica, fpath };
}

async function gerarPdfAvulso(orcamentoId) {
  const dados = await buscarDadosAvulso(orcamentoId);
  if (dados.os.tipo && dados.os.tipo !== "pecas") {
    return _gerarPdfServico(dados, "avulso", String(orcamentoId));
  }
  return _gerarPdf(dados, "avulso", String(orcamentoId));
}

// _paraTeste: o HTML do PDF sem o Puppeteer (scripts/testes/pecas-da-os.test.js
// confere os blocos "utilizadas na visita" × "a executar").
module.exports = { gerarPdfAvulso, _paraTeste: { buscarDadosAvulso, renderHTML } };
