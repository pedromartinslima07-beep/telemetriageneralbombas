// O resumo do mês do Financeiro (30/11/2026).
//
// A tela Financeiro foi reorganizada pelo caminho do dinheiro (Visão geral ·
// Faturar · Notas · A receber · A pagar). Quase tudo o que ela mostra já tinha
// rota própria (o lote, a cobrança, os avisos, as guias). Faltavam duas coisas,
// que saem daqui, só lendo as cópias do Omie no banco (nada chama o Omie):
//
// - as NOTAS DE CONTRATO do mês (omie_contrato_notas): a lista de notas só
//   conhecia as de orçamento e dizia "Nenhuma nota emitida" num mês com 77;
// - os números do A receber: o que vence em 30 dias, o vencido, e os próximos
//   títulos a entrar.
//
// ⚠️ Os títulos são só os que o sistema emitiu (a mesma regra da cobrança:
// notas de orçamento e o lote dos contratos). Nota de contrato feita pela tela
// do Omie aparece em Notas, mas o título dela não entra no A receber.

const { pool } = require("../db");
const omie = require("./omie.service");

function _hojeSP() {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// O prédio do cliente do Omie: o vínculo feito à mão, senão o CNPJ igual
// (quando só um prédio tem aquele CNPJ). A mesma regra do omie-receber.
const _PREDIO = `
  LEFT JOIN omie_cliente_vinculos v ON v.omie_cliente = c.omie_cliente
  LEFT JOIN LATERAL (
    SELECT MIN(p.id) AS condominio_id, COUNT(*)::int AS n FROM condominios p
     WHERE cl.documento IS NOT NULL AND cl.documento <> ''
       AND regexp_replace(COALESCE(p.cnpj, ''), '[^0-9]', '', 'g') = cl.documento
  ) auto ON TRUE
  LEFT JOIN condominios cd ON cd.id = COALESCE(v.condominio_id, CASE WHEN auto.n = 1 THEN auto.condominio_id END)`;

async function notasDeContrato(competencia) {
  const r = await pool.query(
    `SELECT n.omie_nfse, n.numero_nfse, n.emitida_em, n.valor, n.status, n.omie_contrato, n.omie_os,
            fi.titulo_vencimento, fi.titulo_valor, fi.titulo_status, fi.boleto_bancario,
            c.numero AS contrato_numero, c.valor_mensal,
            COALESCE(NULLIF(cl.nome_fantasia, ''), cl.razao_social) AS cliente_nome,
            cd.id AS condominio_id, COALESCE(NULLIF(cd.nome_fantasia, ''), cd.nome) AS condominio_nome,
            (fi.id IS NOT NULL) AS pelo_sistema
       FROM omie_contrato_notas n
       -- A nota que saiu pelo lote: o item traz o título (vencimento, situação, boleto).
       LEFT JOIN omie_faturamento_itens fi ON fi.omie_contrato = n.omie_contrato AND fi.competencia = n.competencia
                                         AND fi.status = 'faturado'
       LEFT JOIN omie_contratos c ON c.omie_codigo = n.omie_contrato
       LEFT JOIN omie_clientes cl ON cl.omie_codigo = c.omie_cliente
       ${_PREDIO}
      WHERE n.competencia = $1
      ORDER BY n.emitida_em DESC NULLS LAST, n.numero_nfse DESC`,
    [competencia]
  );
  return r.rows.map(x => ({
    omie_nfse: Number(x.omie_nfse),
    numero: x.numero_nfse || null,
    emitida_em: x.emitida_em,
    valor: Number(x.valor != null ? x.valor : x.valor_mensal || 0),
    cancelada: x.status === "C",
    omie_contrato: Number(x.omie_contrato),
    contrato_numero: x.contrato_numero || null,
    cliente_nome: x.cliente_nome || null,
    condominio_id: x.condominio_id || null,
    condominio_nome: x.condominio_nome || null,
    pelo_sistema: !!x.pelo_sistema,
    tem_link: !!x.omie_os,
    // Só a nota que saiu pelo sistema tem o título copiado; a feita pela tela
    // do Omie fica sem (o recebimento dela mora no Omie).
    titulo: x.titulo_vencimento || x.titulo_status ? {
      vencimento: x.titulo_vencimento, valor: x.titulo_valor == null ? null : Number(x.titulo_valor),
      status: x.titulo_status || null, nosso_numero: x.boleto_bancario || null,
    } : null,
  }));
}

async function receber() {
  const hoje = _hojeSP();
  const naoPago = `NOT EXISTS (SELECT 1 FROM omie_receber_pagos p WHERE p.omie_titulo = t.omie_codigo)`;
  const [venc, av, prox] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS n, COALESCE(SUM(valor), 0) AS valor, COALESCE(MAX($1::date - vencimento), 0)::int AS dias_max
         FROM omie_receber_atrasados t WHERE ${naoPago}`, [hoje]),
    pool.query(
      `SELECT COUNT(*)::int AS n, COALESCE(SUM(valor), 0) AS valor
         FROM omie_receber_avencer t
        WHERE ${naoPago} AND vencimento <= $1::date + 30
          AND NOT EXISTS (SELECT 1 FROM omie_receber_atrasados x WHERE x.omie_codigo = t.omie_codigo)`, [hoje]),
    pool.query(
      `SELECT t.omie_codigo, t.numero_nf, t.documento, t.valor, t.vencimento, (t.vencimento - $1::date)::int AS dias,
              COALESCE(NULLIF(cd.nome_fantasia, ''), cd.nome, NULLIF(cl.nome_fantasia, ''), cl.razao_social) AS nome
         FROM omie_receber_avencer t
         LEFT JOIN omie_clientes cl ON cl.omie_codigo = t.omie_cliente
         LEFT JOIN orcamentos o ON o.id = t.orcamento_id
         LEFT JOIN notas nt ON nt.id = t.nota_id
         LEFT JOIN omie_cliente_vinculos v ON v.omie_cliente = t.omie_cliente
         LEFT JOIN condominios cd ON cd.id = COALESCE(o.condominio_id, nt.condominio_id, v.condominio_id)
        WHERE ${naoPago}
          AND NOT EXISTS (SELECT 1 FROM omie_receber_atrasados x WHERE x.omie_codigo = t.omie_codigo)
        ORDER BY t.vencimento, t.valor DESC
        LIMIT 6`, [hoje]),
  ]);
  const v = venc.rows[0], a = av.rows[0];
  return {
    hoje,
    vencido: { n: v.n, valor: Number(v.valor), dias_max: v.dias_max },
    avencer_30: { n: a.n, valor: Number(a.valor) },
    proximos: prox.rows.map(x => ({
      omie_codigo: Number(x.omie_codigo),
      nome: x.nome || null,
      numero_nf: x.numero_nf || x.documento || null,
      valor: Number(x.valor),
      vencimento: x.vencimento,
      dias: x.dias,
    })),
  };
}

// O link da NFS-e de uma nota de contrato (30/11/2026): a nota guarda a OS de
// onde saiu (omie_contrato_notas.omie_os) e o StatusOS do Omie devolve o
// cUrlNfse. Só leitura. Guardado 6 h em memória: o Omie recusa a mesma
// consulta repetida em menos de ~1 min, e o link não muda.
const _links = new Map(); // omie_nfse → { url, em }
const LINK_MS = 6 * 60 * 60 * 1000;

class FinanceiroErro extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function linkNotaContrato(omieNfse) {
  const cod = Number(omieNfse);
  if (!Number.isSafeInteger(cod) || cod <= 0) throw new FinanceiroErro(400, "Nota inválida.");
  const g = _links.get(cod);
  if (g && Date.now() - g.em < LINK_MS) return { link: g.url };
  const r = await pool.query(`SELECT omie_os FROM omie_contrato_notas WHERE omie_nfse = $1`, [cod]);
  if (!r.rowCount) throw new FinanceiroErro(404, "Nota não está na cópia do Omie.");
  const os = Number(r.rows[0].omie_os);
  if (!os) throw new FinanceiroErro(404, "A cópia desta nota não tem a OS de origem; abra pela tela do Omie.");
  let st;
  try { st = await omie.statusOs(os); }
  catch (e) { throw new FinanceiroErro(502, "O Omie não respondeu: " + e.message); }
  const url = ((st && st.ListaRpsNfse) || []).map(x => x.cUrlNfse).find(Boolean) || null;
  if (!url) throw new FinanceiroErro(404, "O Omie não devolveu o link desta NFS-e.");
  _links.set(cod, { url, em: Date.now() });
  return { link: url };
}

async function resumoDoMes(competencia) {
  const [notas, rec] = await Promise.all([notasDeContrato(competencia), receber()]);
  return { competencia, notas_contrato: notas, receber: rec };
}

module.exports = { resumoDoMes, notasDeContrato, receber, linkNotaContrato, FinanceiroErro };
