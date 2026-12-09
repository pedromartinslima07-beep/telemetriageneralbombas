// src/services/linha-produto.service.js
//
// Peça ou serviço, e o produto do Omie, de uma linha — do orçamento
// (`orcamento_linhas`) ou da nota sem orçamento (`nota_linhas`, migration
// 120). As duas telas gravam a mesma escolha com a mesma regra; ela morava
// em admin.routes.js até a nota virar uma coisa própria (07/12/2026).
//
// Valida produto e natureza vindos do corpo. Devolve { campos } com o que
// gravar, ou { erro, status }. Só olha as chaves que vieram.

const { pool } = require("../db");

const NATUREZAS_LINHA = new Set(["servico", "peca"]);

async function linhaProduto(body) {
  const campos = {};
  if ("natureza" in body) {
    const n = body.natureza == null || body.natureza === "" ? null : String(body.natureza);
    if (n !== null && !NATUREZAS_LINHA.has(n)) return { erro: "natureza deve ser servico, peca ou vazia", status: 400 };
    campos.natureza = n;
  }
  if ("peca_usada" in body) campos.peca_usada = body.peca_usada === true || body.peca_usada === "true";
  if ("omie_produto_codigo" in body) {
    const v = body.omie_produto_codigo;
    if (v == null || v === "") campos.omie_produto_codigo = null;
    else {
      const cod = Number(v);
      if (!Number.isSafeInteger(cod) || cod <= 0) return { erro: "omie_produto_codigo inválido", status: 400 };
      const pr = await pool.query("SELECT inativo FROM omie_produtos WHERE codigo_produto = $1", [cod]);
      if (!pr.rows.length) return { erro: "Produto não está no catálogo do Omie. Atualize o catálogo e tente de novo.", status: 422 };
      if (pr.rows[0].inativo) return { erro: "Este produto está inativo no Omie.", status: 422 };
      campos.omie_produto_codigo = cod;
      // Produto escolhido é peça: o produto do Omie só existe na DANFE.
      if (!("natureza" in campos)) campos.natureza = "peca";
    }
  }
  return { campos };
}

module.exports = { linhaProduto, NATUREZAS_LINHA };
