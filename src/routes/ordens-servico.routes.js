const express = require("express");
const path = require("path");
const fs = require("fs/promises");
const { pool } = require("../db");
const { authRequired } = require("../middleware/authRequired");
const { gestaoOnly } = require("../middleware/gestaoOnly");
const { gerarPdfOS } = require("../services/os-pdf.service");
const { registrarMudancas } = require("../services/chamado-historico.service");
const { sendOrdemServicoCliente } = require("../services/email");
// A preventiva aproveitada: o técnico foi ao prédio por outro chamado, marcou
// "Preventiva mensal" na O.S., e isso dá baixa no plano do mês. Ver o bloco
// longo em `preventivas.service.js`.
const { MARCA_PREVENTIVA, darBaixaPorOS } = require("../services/preventivas.service");
// "Tem assinatura" é ter TINTA, não ter o campo preenchido — ver o serviço.
const { assinaturaTemTinta } = require("../services/assinatura-tinta.service");

const router = express.Router();

const TIPOS_SERVICO = [
  "retirada_equipamento", "vistoria_contrato", "visita_tecnica", "devolucao",
  "limpeza_piscina", "limpeza_caixas", "chamado_emergencial",
  "preventiva_mensal", "instalacao_pecas",
];

const RECEBIDO_TIPOS = ["gestor", "sindico", "portaria"];
const SERVICO_RESULTADOS = ["resolvido", "paliativo", "agravado"];
// Mínimo da descrição do que foi feito (observacoes) para finalizar (30/11/2026).
const OBS_MIN = 10;
const FOTO_TIPOS = ["antes", "depois", "geral"];

const UPLOAD_ROOT = path.join(__dirname, "../../uploads/os");

// O PDF da O.S. e um arquivo em disco (`uploads/os/<id>/os-<numero>.pdf`), e
// `GET /:id/pdf` so o regenera quando o arquivo NAO existe. Sem isto, qualquer
// edicao depois da finalizacao (tipos de servico, resultado, retorno, pecas,
// fotos, assinatura) fica so no banco: o cliente continua recebendo o PDF
// velho enquanto a tela do admin mostra o dado novo -- o que faz parecer que a
// edicao "nao salvou no PDF". Aconteceu com uma O.S. marcada como paliativa e
// sem retorno necessario: corrigida no banco, PDF antigo no e-mail do cliente.
// Toda rota que altera o conteudo impresso chama isto depois de gravar.
// Nunca lanca: perder o cache e recuperavel, derrubar a edicao nao.
async function invalidarPdfOS(id) {
  try {
    const dir = path.join(UPLOAD_ROOT, String(id));
    let arquivos = [];
    try { arquivos = await fs.readdir(dir); } catch { return; }
    for (const nome of arquivos) {
      if (nome.toLowerCase().endsWith(".pdf")) {
        await fs.unlink(path.join(dir, nome)).catch(() => {});
      }
    }
    await pool.query(`UPDATE ordens_servico SET pdf_url = NULL WHERE id = $1`, [id]);
    console.log(`[ordens-servico] PDF invalidado OS#${id}`);
  } catch (err) {
    console.error(`[ordens-servico] falha ao invalidar PDF OS#${id}:`, err.message);
  }
}

// Validação de e-mail do envio da O.S. ao cliente. Deliberadamente frouxa: o
// que ela pega é dedo errado (vírgula sobrando, endereço sem arroba), não
// conformidade com a RFC — quem valida de verdade é o provedor, e recusar um
// endereço estranho porém real seria pior.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Middleware fábrica: permite admin/gerente OU o técnico dono da O.S.
// `forWrite=true` bloqueia escrita em O.S. finalizada / chamado fechado.
function osDonoOuAdmin({ forWrite = false } = {}) {
  return async function (req, res, next) {
    const role = req.user?.role;
    if (role === "admin" || role === "gerente") return next();

    // ⚠️ O OPERADOR LÊ, MAS NÃO ESCREVE (03/09/2026). O RBAC de 27/08 deixou
    // toda O.S. fora do alcance dele, e isso furou quando a tela de Aprovados
    // passou a nomear a O.S. que executou cada orçamento: o operador via o
    // número escrito na placa e tomava 403 ao tentar abrir o documento do
    // serviço que ele mesmo despachou.
    //
    // ⚠️ SÓ LEITURA, e a linha é o `forWrite`. Editar O.S. é do técnico que
    // esteve no prédio — quem não foi lá não corrige o que foi medido lá.
    if (role === "operador" && !forWrite) return next();

    if (role !== "tecnico") {
      return res.status(403).json({ error: "Apenas técnicos ou admin" });
    }

    const osId = Number(req.params.id);
    if (!Number.isInteger(osId) || osId <= 0) {
      return res.status(400).json({ error: "id inválido" });
    }

    try {
      const r = await pool.query(
        `SELECT os.id, os.tecnico_id, os.finalizada_em, os.chamado_id,
                t.usuario_id, ch.status AS chamado_status
         FROM ordens_servico os
         LEFT JOIN tecnicos t ON t.id = os.tecnico_id
         LEFT JOIN chamados ch ON ch.id = os.chamado_id
         WHERE os.id = $1`,
        [osId]
      );
      if (r.rows.length === 0) {
        return res.status(404).json({ error: "O.S. não encontrada" });
      }
      const os = r.rows[0];
      if (!os.usuario_id || os.usuario_id !== req.user.id) {
        return res.status(403).json({ error: "Esta O.S. não pertence a você" });
      }
      if (forWrite) {
        if (os.finalizada_em) {
          return res.status(400).json({ error: "O.S. já finalizada — não pode ser editada" });
        }
        if (os.chamado_status && os.chamado_status !== "em_atendimento") {
          return res.status(400).json({ error: "Só é possível editar a O.S. com chamado em_atendimento" });
        }
      }
      req.osMeta = os;
      next();
    } catch (err) {
      console.error("[ordens-servico] osDonoOuAdmin:", err);
      return res.status(500).json({ error: "Erro ao validar permissão" });
    }
  };
}

// POST /ordens-servico — cria rascunho. Aceita { chamado_id } ou { condominio_id, tecnico_id? }
router.post("/", authRequired, gestaoOnly, async (req, res) => {
  const { chamado_id, condominio_id, tecnico_id } = req.body || {};

  const cid = chamado_id ? Number(chamado_id) : null;
  const condInicial = condominio_id ? Number(condominio_id) : null;
  const tecInicial = tecnico_id ? Number(tecnico_id) : null;

  if (!cid && !condInicial) {
    return res.status(400).json({ error: "É necessário chamado_id ou condominio_id" });
  }

  try {
    let condFinal = condInicial;
    let tecFinal = tecInicial;

    if (cid) {
      const ch = await pool.query(
        `SELECT condominio_id, tecnico_id FROM chamados WHERE id = $1`,
        [cid]
      );
      if (ch.rows.length === 0) {
        return res.status(400).json({ error: "chamado_id não existe" });
      }
      if (!condFinal) condFinal = ch.rows[0].condominio_id;
      if (!tecFinal) tecFinal = ch.rows[0].tecnico_id;
    }

    const result = await pool.query(
      `INSERT INTO ordens_servico (numero, chamado_id, condominio_id, tecnico_id)
       VALUES (
         'OS-' || EXTRACT(YEAR FROM NOW())::text || '-' || LPAD(nextval('os_numero_seq')::text, 4, '0'),
         $1, $2, $3
       )
       RETURNING *`,
      [cid, condFinal, tecFinal]
    );

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] POST /:", err);
    return res.status(500).json({ error: "Erro ao criar O.S." });
  }
});

// GET /ordens-servico — lista com filtros opcionais
router.get("/", authRequired, gestaoOnly, async (req, res) => {
  const { chamado_id, condominio_id, tecnico_id, finalizada } = req.query;
  const conditions = [];
  const values = [];

  if (chamado_id) { values.push(Number(chamado_id)); conditions.push(`os.chamado_id = $${values.length}`); }
  if (condominio_id) { values.push(Number(condominio_id)); conditions.push(`os.condominio_id = $${values.length}`); }
  if (tecnico_id) { values.push(Number(tecnico_id)); conditions.push(`os.tecnico_id = $${values.length}`); }
  if (finalizada === "true") conditions.push("os.finalizada_em IS NOT NULL");
  if (finalizada === "false") conditions.push("os.finalizada_em IS NULL");

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  // ⚠️ PAGINADA, NÃO CORTADA (13/11/2026). Antes era um LIMIT 200 fixo: com 226
  // O.S. em produção, as 26 mais antigas sumiram da tela e pareciam apagadas.
  // Agora quem chama pede a página (limit/offset) e o total vem no header
  // X-Total-Count. Sem parâmetro continua devolvendo as 200 mais recentes.
  const limit  = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  values.push(limit);  const pLimit  = values.length;
  values.push(offset); const pOffset = values.length;

  try {
    const result = await pool.query(
      `SELECT
         COUNT(*) OVER()::int AS _total,
         os.id, os.numero, os.chamado_id, os.condominio_id, os.tecnico_id,
         os.tipos_servico, os.servico_realizado, os.necessario_retorno,
         os.chegada_em, os.saida_em, os.criado_em, os.finalizada_em,
         -- ⚠️ O ESTADO DO ENVIO VEM NA LISTA, não só no detalhe (10/09/2026).
         -- Sem ele a tela não tem como dizer o que já foi para o cliente, e
         -- "qual eu já mandei?" só se responde abrindo uma por uma.
         os.enviado_em, os.enviado_para,
         -- O e-mail do cadastro decide se a O.S. PODE ser enviada em lote: sem
         -- endereço não há para onde mandar, e a tela precisa dizer isso antes
         -- do clique, não depois.
         c.email AS condominio_email,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         t.nome AS tecnico_nome
       FROM ordens_servico os
       LEFT JOIN condominios c ON c.id = os.condominio_id
       LEFT JOIN tecnicos    t ON t.id = os.tecnico_id
       ${where}
       ORDER BY os.criado_em DESC, os.id DESC
       LIMIT $${pLimit} OFFSET $${pOffset}`,
      values
    );
    let total = result.rows.length ? result.rows[0]._total : null;
    if (total == null) {
      // Página vazia (offset além do fim): o total ainda precisa ser dito.
      const c = await pool.query(
        `SELECT count(*)::int AS n FROM ordens_servico os ${where}`,
        values.slice(0, pLimit - 1)
      );
      total = c.rows[0].n;
    }
    res.set("X-Total-Count", String(total));
    return res.json(result.rows.map(({ _total, ...o }) => o));
  } catch (err) {
    console.error("[ordens-servico] GET /:", err);
    return res.status(500).json({ error: "Erro ao listar O.S." });
  }
});

// GET /ordens-servico/:id — detalhe completo (com fotos e peças)
router.get("/:id", authRequired, osDonoOuAdmin(), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    // `assinatura_b64` fica DE FORA de propósito: é uma imagem base64 de ~120KB
    // que o os.* arrastava em toda abertura da O.S. — no 4G do técnico isso é
    // download puro a cada visita. Aqui vai só o "existe ou não"; a imagem em si
    // sai por GET /:id/assinatura, quando a seção de assinatura precisa dela.
    const osRes = await pool.query(
      `SELECT
         os.id, os.numero, os.chamado_id, os.condominio_id, os.tecnico_id,
         os.tipos_servico, os.itens_verificados, os.correntes,
         os.servico_realizado, os.observacoes, os.recebido_nome, os.recebido_tipo,
         os.orcamento_necessario, os.orcamento_observacoes,
         os.necessario_retorno, os.retorno_sugerido_em,
         os.equipamento_id,
         os.chegada_em, os.chegada_lat, os.chegada_lng,
         os.saida_em, os.saida_lat, os.saida_lng,
         os.finalizada_em, os.criado_em, os.pdf_url,
         -- Rastreio do envio ao cliente (086): o modal de e-mail diz "já
         -- enviada em ... para ..." antes de mandar de novo.
         os.enviado_em, os.enviado_para,
         (os.assinatura_b64 IS NOT NULL) AS tem_assinatura,
         -- Pedido de nova assinatura (088). O app do técnico e o modal do
         -- admin leem daqui.
         os.assinatura_refazer_em, os.assinatura_refeita_em,
         -- Devolução para corrigir (115).
         os.correcao_pedida_em, os.correcao_motivo, os.correcao_feita_em,
         -- A imagem só vem da O.S. FINALIZADA, e só para medir a tinta aqui
         -- dentro (sai do objeto antes da resposta). Na O.S. em preenchimento,
         -- que é a que o técnico abre no 4G, não vem.
         CASE WHEN os.finalizada_em IS NOT NULL THEN os.assinatura_b64 END AS _assinatura_final,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.endereco, c.bairro, c.cidade, c.uf, c.cep,
         t.nome AS tecnico_nome,
         t.telefone AS tecnico_telefone
       FROM ordens_servico os
       LEFT JOIN condominios c ON c.id = os.condominio_id
       LEFT JOIN tecnicos    t ON t.id = os.tecnico_id
       WHERE os.id = $1`,
      [id]
    );
    if (osRes.rows.length === 0) return res.status(404).json({ error: "O.S. não encontrada" });

    const [fotos, pecas] = await Promise.all([
      pool.query(`SELECT id, os_id, url, tipo, legenda, criado_em FROM os_fotos WHERE os_id = $1 ORDER BY criado_em ASC`, [id]),
      // Cada peça com o orçamento em que está (peças no orçamento, fase B,
      // 094): a O.S. diz "orçada no OR-…" e a tela não oferece trazer de novo.
      pool.query(
        `SELECT p.*, x.orcamento_id, x.orcamento_numero, x.orcamento_status
           FROM os_pecas p
           LEFT JOIN LATERAL (
             SELECT o.id AS orcamento_id, o.numero AS orcamento_numero, o.status AS orcamento_status
               FROM orcamento_linhas l JOIN orcamentos o ON o.id = l.orcamento_id
              WHERE l.os_peca_id = p.id
              ORDER BY (o.status <> 'rejeitado') DESC, o.criado_em DESC, o.id DESC
              LIMIT 1
           ) x ON true
          WHERE p.os_id = $1 ORDER BY p.id ASC`, [id]),
    ]);

    // `assinatura_em_branco`: finalizada com o campo preenchido e sem tinta — o
    // caso da OS-2026-0139. É o que faz o admin acusar o defeito antes de o
    // documento ir para o cliente.
    const { _assinatura_final, ...osRow } = osRes.rows[0];
    osRow.assinatura_em_branco = !!_assinatura_final && !assinaturaTemTinta(_assinatura_final);

    return res.json({ ...osRow, fotos: fotos.rows, pecas: pecas.rows });
  } catch (err) {
    console.error("[ordens-servico] GET /:id:", err);
    return res.status(500).json({ error: "Erro ao buscar O.S." });
  }
});

// GET /ordens-servico/:id/assinatura — imagem da assinatura, sob demanda.
// Separada do GET /:id porque são ~120KB que só a seção de assinatura usa.
router.get("/:id/assinatura", authRequired, osDonoOuAdmin(), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    const r = await pool.query("SELECT assinatura_b64 FROM ordens_servico WHERE id = $1", [id]);
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    return res.json({ assinatura_b64: r.rows[0].assinatura_b64 || null });
  } catch (err) {
    console.error("[ordens-servico] GET /:id/assinatura:", err);
    return res.status(500).json({ error: "Erro ao buscar assinatura" });
  }
});

// ── Nova assinatura de O.S. JÁ FINALIZADA (088, 05/10/2026) ─────────────────
//
// O.S. finalizada continua só leitura para o técnico — o `forWrite` do
// `osDonoOuAdmin` não muda. Isto é uma porta estreita ao lado dela: o
// escritório PEDE a nova assinatura de uma O.S. específica, e só a partir daí
// o técnico dono consegue gravar assinatura + nome de quem recebeu naquela O.S.
// Nada além desses três campos passa por aqui.
//
// Existe porque a assinatura original pode ter sido apagada (o app gravava um
// quadro vazio por cima dela — OS-2026-0139), e nesse caso a única saída
// honesta é colher de novo com o cliente. Por isso `assinatura_refeita_em`
// fica gravado para sempre e o PDF imprime a data.

// POST /ordens-servico/:id/pedir-assinatura — acende o pedido para o técnico.
router.post("/:id/pedir-assinatura", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET assinatura_refazer_em = COALESCE(assinatura_refazer_em, NOW())
        WHERE id = $1 AND finalizada_em IS NOT NULL
        RETURNING id, assinatura_refazer_em`,
      [id]
    );
    if (!r.rows.length) {
      const existe = await pool.query("SELECT 1 FROM ordens_servico WHERE id = $1", [id]);
      return existe.rows.length
        ? res.status(400).json({ error: "A O.S. ainda está em preenchimento — a assinatura se colhe no próprio formulário." })
        : res.status(404).json({ error: "O.S. não encontrada" });
    }
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] POST /:id/pedir-assinatura:", err);
    return res.status(500).json({ error: "Erro ao pedir nova assinatura" });
  }
});

// DELETE /ordens-servico/:id/pedir-assinatura — desiste do pedido.
router.delete("/:id/pedir-assinatura", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `UPDATE ordens_servico SET assinatura_refazer_em = NULL WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    return res.json({ id, assinatura_refazer_em: null });
  } catch (err) {
    console.error("[ordens-servico] DELETE /:id/pedir-assinatura:", err);
    return res.status(500).json({ error: "Erro ao cancelar o pedido" });
  }
});

// ── Devolver a O.S. finalizada ao técnico para corrigir (115, 30/11/2026) ────
//
// A mesma porta estreita do pedido de assinatura, para o outro defeito que
// impede mandar a O.S.: a descrição do que foi feito. O escritório devolve com
// o motivo escrito; o técnico dono vê o motivo no app e reescreve SÓ as
// observações daquela O.S. fechada (PUT /:id/correcao). Peças, tipos e
// horários o admin corrige pela edição da ficha, que ele já tinha.
//
// Enquanto a devolução está aberta a O.S. não sai por e-mail
// (`_assinaturaImpedeEnvio`): o motivo de devolver é justamente não mandar.

const CORRECAO_MOTIVO_MAX = 500;

// POST /ordens-servico/:id/devolver — body { motivo }
router.post("/:id/devolver", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const motivo = String(req.body?.motivo || "").trim();
  if (motivo.length < 5) {
    return res.status(400).json({ error: "Escreva o que o técnico precisa corrigir." });
  }
  if (motivo.length > CORRECAO_MOTIVO_MAX) {
    return res.status(400).json({ error: `Motivo muito longo (máx. ${CORRECAO_MOTIVO_MAX}).` });
  }
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET correcao_pedida_em  = NOW(),
              correcao_motivo     = $1,
              correcao_pedida_por = $2
        WHERE id = $3 AND finalizada_em IS NOT NULL
        RETURNING id, correcao_pedida_em, correcao_motivo`,
      [motivo, req.user.id || null, id]
    );
    if (!r.rows.length) {
      const existe = await pool.query("SELECT 1 FROM ordens_servico WHERE id = $1", [id]);
      return existe.rows.length
        ? res.status(400).json({ error: "A O.S. ainda está em preenchimento — o técnico ainda pode corrigir no próprio formulário." })
        : res.status(404).json({ error: "O.S. não encontrada" });
    }
    console.log(`[ordens-servico] OS#${id}: devolvida ao técnico por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] POST /:id/devolver:", err);
    return res.status(500).json({ error: "Erro ao devolver a O.S." });
  }
});

// DELETE /ordens-servico/:id/devolver — desiste da devolução.
router.delete("/:id/devolver", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET correcao_pedida_em = NULL, correcao_motivo = NULL, correcao_pedida_por = NULL
        WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    return res.json({ id, correcao_pedida_em: null });
  } catch (err) {
    console.error("[ordens-servico] DELETE /:id/devolver:", err);
    return res.status(500).json({ error: "Erro ao cancelar a devolução" });
  }
});

// PUT /ordens-servico/:id/correcao — o técnico manda a descrição corrigida.
// Body: { observacoes }
//
// ⚠️ TÉCNICO SÓ COM DEVOLUÇÃO ABERTA, como no PUT /:id/assinatura. Sem isto
// ele reescreveria, depois do serviço, a descrição de qualquer O.S. dele.
router.put("/:id/correcao", authRequired, osDonoOuAdmin(), async (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role === "operador") {
    return res.status(403).json({ error: "O operador só lê a O.S." });
  }
  const obs = String(req.body?.observacoes || "").trim();
  if (obs.length < OBS_MIN) {
    return res.status(400).json({ error: `Descreva o que foi feito no serviço (pelo menos ${OBS_MIN} caracteres).` });
  }
  if (obs.length > 5000) {
    return res.status(400).json({ error: "Descrição muito longa (máx. 5000)." });
  }
  try {
    const atual = await pool.query(
      "SELECT finalizada_em, correcao_pedida_em FROM ordens_servico WHERE id = $1",
      [id]
    );
    if (!atual.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    const { finalizada_em, correcao_pedida_em } = atual.rows[0];
    if (!finalizada_em) {
      return res.status(400).json({ error: "A O.S. ainda está em preenchimento — corrija no próprio formulário." });
    }
    if (!correcao_pedida_em) {
      return res.status(403).json({ error: "O escritório não devolveu esta O.S. para correção." });
    }
    const r = await pool.query(
      `UPDATE ordens_servico
          SET observacoes        = $1,
              correcao_pedida_em = NULL,
              correcao_feita_em  = NOW()
        WHERE id = $2
        RETURNING id, observacoes, correcao_feita_em`,
      [obs, id]
    );
    // O PDF em disco tem a descrição antiga; o próximo download/e-mail regenera.
    await invalidarPdfOS(id);
    console.log(`[ordens-servico] OS#${id}: correção enviada por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] PUT /:id/correcao:", err);
    return res.status(500).json({ error: "Erro ao gravar a correção" });
  }
});

// PUT /ordens-servico/:id/assinatura — grava a nova assinatura da O.S. finalizada.
// Body: { assinatura_b64, recebido_nome, recebido_tipo? }
//
// ⚠️ TÉCNICO SÓ COM PEDIDO ABERTO. Sem isto ele poderia trocar, depois do
// serviço, a assinatura de qualquer O.S. dele — exatamente o tipo de edição
// que o `forWrite` existe para impedir. Admin e gerente gravam sem pedido.
router.put("/:id/assinatura", authRequired, osDonoOuAdmin(), async (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role === "operador") {
    return res.status(403).json({ error: "O operador só lê a O.S." });
  }

  const b = req.body || {};
  const nome = String(b.recebido_nome || "").trim();
  if (!nome) return res.status(400).json({ error: "Informe o nome de quem assinou." });
  if (nome.length > 120) return res.status(400).json({ error: "Nome muito longo (máx. 120)." });
  if (b.recebido_tipo && !RECEBIDO_TIPOS.includes(b.recebido_tipo)) {
    return res.status(400).json({ error: `recebido_tipo deve ser: ${RECEBIDO_TIPOS.join(", ")}` });
  }
  if (!assinaturaTemTinta(b.assinatura_b64)) {
    return res.status(400).json({ error: "A assinatura está em branco ou pequena demais. Peça para assinar de novo, ocupando o quadro." });
  }

  try {
    const atual = await pool.query(
      "SELECT finalizada_em, assinatura_refazer_em FROM ordens_servico WHERE id = $1",
      [id]
    );
    if (!atual.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    const { finalizada_em, assinatura_refazer_em } = atual.rows[0];
    if (!finalizada_em) {
      return res.status(400).json({ error: "A O.S. ainda está em preenchimento — a assinatura se colhe no próprio formulário." });
    }
    if (req.user.role === "tecnico" && !assinatura_refazer_em) {
      return res.status(403).json({ error: "O escritório não pediu nova assinatura para esta O.S." });
    }

    const r = await pool.query(
      `UPDATE ordens_servico
          SET assinatura_b64        = $1,
              recebido_nome         = $2,
              recebido_tipo         = COALESCE($3, recebido_tipo),
              assinatura_refazer_em = NULL,
              assinatura_refeita_em = NOW()
        WHERE id = $4
        RETURNING id, recebido_nome, recebido_tipo, assinatura_refeita_em`,
      [b.assinatura_b64, nome, b.recebido_tipo || null, id]
    );
    // O PDF em disco tem o quadro antigo; o próximo download/e-mail regenera.
    await invalidarPdfOS(id);
    console.log(`[ordens-servico] OS#${id}: nova assinatura gravada por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] PUT /:id/assinatura:", err);
    return res.status(500).json({ error: "Erro ao gravar a assinatura" });
  }
});

// PATCH /ordens-servico/:id — atualiza campos do formulário
router.patch("/:id", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const b = req.body || {};
  const sets = [];
  const values = [];

  if (b.tipos_servico !== undefined) {
    if (!Array.isArray(b.tipos_servico)) {
      return res.status(400).json({ error: "tipos_servico deve ser array" });
    }
    for (const t of b.tipos_servico) {
      if (!TIPOS_SERVICO.includes(t)) {
        return res.status(400).json({ error: `tipo_servico inválido: ${t}` });
      }
    }
    values.push(b.tipos_servico);
    sets.push(`tipos_servico = $${values.length}`);
  }

  for (const f of ["chegada_em", "saida_em"]) {
    if (b[f] !== undefined) {
      const v = b[f] || null;
      if (v !== null && isNaN(new Date(v).getTime())) {
        return res.status(400).json({ error: `${f} inválido` });
      }
      values.push(v);
      sets.push(`${f} = $${values.length}`);
    }
  }

  for (const f of ["chegada_lat", "chegada_lng", "saida_lat", "saida_lng"]) {
    if (b[f] !== undefined) {
      const n = b[f] !== null ? Number(b[f]) : null;
      if (n !== null && !Number.isFinite(n)) {
        return res.status(400).json({ error: `${f} inválido` });
      }
      values.push(n);
      sets.push(`${f} = $${values.length}`);
    }
  }

  // Equipamento desta O.S. (migration 072). É o vínculo que faz o orçamento
  // nascido daqui chegar na bancada: `_garantirOrcamentoDaOs` propaga o
  // `equipamento_id`, e a aprovação passa a mover a bomba.
  if (b.equipamento_id !== undefined) {
    values.push(b.equipamento_id ? Number(b.equipamento_id) : null);
    sets.push(`equipamento_id = $${values.length}`);
  }

  if (b.recebido_nome !== undefined) {
    values.push(b.recebido_nome || null);
    sets.push(`recebido_nome = $${values.length}`);
  }
  if (b.recebido_tipo !== undefined) {
    if (b.recebido_tipo && !RECEBIDO_TIPOS.includes(b.recebido_tipo)) {
      return res.status(400).json({ error: `recebido_tipo deve ser: ${RECEBIDO_TIPOS.join(", ")}` });
    }
    values.push(b.recebido_tipo || null);
    sets.push(`recebido_tipo = $${values.length}`);
  }

  if (b.itens_verificados !== undefined) {
    if (typeof b.itens_verificados !== "object" || Array.isArray(b.itens_verificados)) {
      return res.status(400).json({ error: "itens_verificados deve ser objeto" });
    }
    values.push(JSON.stringify(b.itens_verificados));
    sets.push(`itens_verificados = $${values.length}::jsonb`);
  }
  if (b.correntes !== undefined) {
    if (b.correntes !== null && (typeof b.correntes !== "object" || Array.isArray(b.correntes))) {
      return res.status(400).json({ error: "correntes deve ser objeto ou null" });
    }
    values.push(b.correntes ? JSON.stringify(b.correntes) : null);
    sets.push(`correntes = $${values.length}::jsonb`);
  }

  if (b.observacoes !== undefined) {
    values.push(b.observacoes || null);
    sets.push(`observacoes = $${values.length}`);
  }

  if (b.servico_realizado !== undefined) {
    if (b.servico_realizado && !SERVICO_RESULTADOS.includes(b.servico_realizado)) {
      return res.status(400).json({ error: `servico_realizado deve ser: ${SERVICO_RESULTADOS.join(", ")}` });
    }
    values.push(b.servico_realizado || null);
    sets.push(`servico_realizado = $${values.length}`);
  }

  if (b.necessario_retorno !== undefined) {
    values.push(!!b.necessario_retorno);
    sets.push(`necessario_retorno = $${values.length}`);
  }
  if (b.retorno_sugerido_em !== undefined) {
    values.push(b.retorno_sugerido_em || null);
    sets.push(`retorno_sugerido_em = $${values.length}`);
  }
  if (b.assinatura_b64 !== undefined) {
    // ⚠️ QUADRO SEM TINTA VIRA NULL, não 400. Recusar aqui travaria o
    // formulário inteiro de APK antigo: o app devolve o patch recusado à fila
    // e o reenvia junto com todo campo digitado depois. Gravando NULL, o
    // `/finalizar` explica o que falta e a O.S. reaberta pede a assinatura de
    // novo. O app novo nem chega a mandar quadro vazio.
    let assin = b.assinatura_b64 || null;
    if (assin && !assinaturaTemTinta(assin)) {
      console.warn(`[ordens-servico] OS#${id}: assinatura sem tinta recebida no PATCH — gravada como vazia`);
      assin = null;
    }
    values.push(assin);
    sets.push(`assinatura_b64 = $${values.length}`);
  }

  if (b.orcamento_necessario !== undefined) {
    values.push(!!b.orcamento_necessario);
    sets.push(`orcamento_necessario = $${values.length}`);
  }
  if (b.orcamento_observacoes !== undefined) {
    const s = b.orcamento_observacoes ? String(b.orcamento_observacoes) : null;
    if (s && s.length > 4000) {
      return res.status(400).json({ error: "orcamento_observacoes muito longo (max 4000)" });
    }
    values.push(s);
    sets.push(`orcamento_observacoes = $${values.length}`);
  }

  if (sets.length === 0) return res.status(400).json({ error: "Nenhum campo para atualizar" });

  values.push(id);

  try {
    const result = await pool.query(
      `UPDATE ordens_servico SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "O.S. não encontrada" });
    await invalidarPdfOS(id);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] PATCH /:id:", err);
    return res.status(500).json({ error: "Erro ao atualizar O.S." });
  }
});

// POST /ordens-servico/:id/fotos/upload — recebe foto em base64, persiste no banco.
// Body: { image_base64, tipo?, legenda? }
// image_base64 deve ser data URL ("data:image/jpeg;base64,...") ou só o base64.
// Armazenamos no banco (não em disco) para sobreviver a restarts do Railway.
router.post("/:id/fotos/upload", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  const { image_base64, tipo, legenda } = req.body || {};

  if (!image_base64 || typeof image_base64 !== "string") {
    return res.status(400).json({ error: "image_base64 é obrigatório" });
  }
  if (tipo && !FOTO_TIPOS.includes(tipo)) {
    return res.status(400).json({ error: `tipo deve ser: ${FOTO_TIPOS.join(", ")}` });
  }

  // Extrai mime + base64 puro
  let mime = "image/jpeg";
  let b64 = image_base64;
  const m = image_base64.match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/i);
  if (m) {
    mime = m[1].toLowerCase();
    b64 = m[3];
  }

  // Sanity: limita tamanho (~6 MB de base64 = ~4.5 MB de arquivo)
  if (b64.length > 6 * 1024 * 1024) {
    return res.status(413).json({ error: "Foto muito grande (limite ~4 MB)" });
  }

  try {
    const buf = Buffer.from(b64, "base64");
    if (buf.length < 1024) throw new Error("imagem inválida ou muito pequena");
  } catch (e) {
    return res.status(400).json({ error: "image_base64 inválido" });
  }

  const dataUrl = `data:${mime};base64,${b64}`;

  try {
    // Insere sem URL; atualiza logo após para incluir o ID gerado no path.
    const r1 = await pool.query(
      `INSERT INTO os_fotos (os_id, url, dados_base64, legenda, tipo)
       VALUES ($1, '', $2, $3, $4) RETURNING id, os_id, tipo, legenda, criado_em`,
      [id, dataUrl, legenda || null, tipo || "geral"]
    );
    const fotoId = r1.rows[0].id;
    const urlServico = `/ordens-servico/${id}/fotos/${fotoId}/imagem`;
    await pool.query(`UPDATE os_fotos SET url = $1 WHERE id = $2`, [urlServico, fotoId]);
    await invalidarPdfOS(id);
    return res.status(201).json({ ...r1.rows[0], url: urlServico });
  } catch (err) {
    console.error("[ordens-servico] POST /:id/fotos/upload:", err);
    return res.status(500).json({ error: "Erro ao salvar foto" });
  }
});

// GET /ordens-servico/:osId/fotos/:fotoId/imagem — serve a imagem armazenada no banco.
// Público (sem authRequired) para compatibilidade com <img src="..."> sem header de auth.
router.get("/:osId/fotos/:fotoId/imagem", async (req, res) => {
  const osId   = Number(req.params.osId);
  const fotoId = Number(req.params.fotoId);
  if (!Number.isFinite(osId) || !Number.isFinite(fotoId)) {
    return res.status(400).json({ error: "id inválido" });
  }
  try {
    const result = await pool.query(
      `SELECT dados_base64 FROM os_fotos WHERE id = $1 AND os_id = $2`,
      [fotoId, osId]
    );
    if (!result.rows.length || !result.rows[0].dados_base64) {
      return res.status(404).json({ error: "Foto não encontrada" });
    }
    const dataUrl = result.rows[0].dados_base64;
    const match = dataUrl.match(/^data:(image\/[^;]+);base64,(.+)$/s);
    if (!match) return res.status(500).json({ error: "Dados corrompidos" });
    const [, mimetype, encoded] = match;
    const buf = Buffer.from(encoded, "base64");
    res.set("Content-Type", mimetype);
    res.set("Cache-Control", "private, max-age=86400");
    return res.send(buf);
  } catch (err) {
    console.error("[ordens-servico] GET foto imagem:", err);
    return res.status(500).json({ error: "Erro ao servir foto" });
  }
});

// POST /ordens-servico/:id/fotos — registra metadado de uma foto já uploadada
router.post("/:id/fotos", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const { url, legenda, tipo } = req.body || {};
  if (!url) return res.status(400).json({ error: "url é obrigatório" });
  if (tipo && !FOTO_TIPOS.includes(tipo)) {
    return res.status(400).json({ error: `tipo deve ser: ${FOTO_TIPOS.join(", ")}` });
  }

  try {
    const result = await pool.query(
      `INSERT INTO os_fotos (os_id, url, legenda, tipo)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, url, legenda || null, tipo || "geral"]
    );
    await invalidarPdfOS(id);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] POST /:id/fotos:", err);
    return res.status(500).json({ error: "Erro ao registrar foto" });
  }
});

// DELETE /ordens-servico/:id/fotos/:foto_id
router.delete("/:id/fotos/:foto_id", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  const fotoId = Number(req.params.foto_id);
  if (!Number.isInteger(id) || !Number.isInteger(fotoId)) {
    return res.status(400).json({ error: "id inválido" });
  }
  try {
    await pool.query(`DELETE FROM os_fotos WHERE id = $1 AND os_id = $2`, [fotoId, id]);
    await invalidarPdfOS(id);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[ordens-servico] DELETE foto:", err);
    return res.status(500).json({ error: "Erro ao excluir foto" });
  }
});

// A situação da peça (094): "usada" na visita ou "a_orcar" (falta, precisa
// orçar). null = não se sabe; false = valor inválido.
function _situacaoPeca(v) {
  if (v == null || v === "") return null;
  return v === "usada" || v === "a_orcar" ? v : false;
}

// POST /ordens-servico/:id/pecas — adiciona peça usada/substituída
router.post("/:id/pecas", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const { descricao, quantidade, observacao } = req.body || {};
  if (!descricao) return res.status(400).json({ error: "descricao é obrigatório" });
  // "Usei na visita" / "Falta, precisa orçar" (094). Vazio = não se sabe.
  const sit = _situacaoPeca((req.body || {}).situacao);
  if (sit === false) return res.status(400).json({ error: "situacao deve ser usada, a_orcar ou vazia" });
  const qtd = quantidade != null ? Number(quantidade) : 1;
  if (!Number.isInteger(qtd) || qtd <= 0) {
    return res.status(400).json({ error: "quantidade inválida" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO os_pecas (os_id, descricao, quantidade, observacao, situacao)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, descricao, qtd, observacao || null, sit]
    );
    await invalidarPdfOS(id);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] POST /:id/pecas:", err);
    return res.status(500).json({ error: "Erro ao adicionar peça" });
  }
});

// PATCH /ordens-servico/:id/pecas/:peca_id — edita descrição/quantidade/observação
router.patch("/:id/pecas/:peca_id", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  const pecaId = Number(req.params.peca_id);
  if (!Number.isInteger(id) || !Number.isInteger(pecaId)) {
    return res.status(400).json({ error: "id inválido" });
  }

  const b = req.body || {};
  const sets = [];
  const values = [];

  if (b.descricao !== undefined) {
    const d = String(b.descricao || "").trim();
    if (!d) return res.status(400).json({ error: "descricao não pode ser vazia" });
    if (d.length > 255) return res.status(400).json({ error: "descricao muito longa (max 255)" });
    values.push(d);
    sets.push(`descricao = $${values.length}`);
  }
  if (b.quantidade !== undefined) {
    const q = Number(b.quantidade);
    if (!Number.isInteger(q) || q <= 0) return res.status(400).json({ error: "quantidade inválida" });
    values.push(q);
    sets.push(`quantidade = $${values.length}`);
  }
  if (b.observacao !== undefined) {
    values.push(b.observacao || null);
    sets.push(`observacao = $${values.length}`);
  }
  if (b.situacao !== undefined) {
    const sit = _situacaoPeca(b.situacao);
    if (sit === false) return res.status(400).json({ error: "situacao deve ser usada, a_orcar ou vazia" });
    values.push(sit);
    sets.push(`situacao = $${values.length}`);
  }

  if (sets.length === 0) return res.status(400).json({ error: "Nenhum campo para atualizar" });

  values.push(pecaId, id);
  try {
    const result = await pool.query(
      `UPDATE os_pecas SET ${sets.join(", ")}
       WHERE id = $${values.length - 1} AND os_id = $${values.length}
       RETURNING *`,
      values
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Peça não encontrada" });
    await invalidarPdfOS(id);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error("[ordens-servico] PATCH peca:", err);
    return res.status(500).json({ error: "Erro ao atualizar peça" });
  }
});

// DELETE /ordens-servico/:id/pecas/:peca_id
router.delete("/:id/pecas/:peca_id", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  const pecaId = Number(req.params.peca_id);
  if (!Number.isInteger(id) || !Number.isInteger(pecaId)) {
    return res.status(400).json({ error: "id inválido" });
  }
  try {
    await pool.query(`DELETE FROM os_pecas WHERE id = $1 AND os_id = $2`, [pecaId, id]);
    await invalidarPdfOS(id);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[ordens-servico] DELETE peca:", err);
    return res.status(500).json({ error: "Erro ao excluir peça" });
  }
});

// POST /ordens-servico/:id/finalizar — valida obrigatórios, grava GPS de saída,
// finaliza, fecha o chamado. Body opcional: { lat, lng, precisao_m }.
router.post("/:id/finalizar", authRequired, osDonoOuAdmin({ forWrite: true }), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const { lat, lng, finalizada_em } = req.body || {};
  let latN = null, lngN = null;
  if (lat != null && lng != null) {
    latN = Number(lat);
    lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN) ||
        latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      return res.status(400).json({ error: "lat/lng inválidos" });
    }
  }

  // ── Horário vindo do app (O.S. finalizada sem sinal) ───────────────────
  // O app manda `finalizada_em` quando o técnico fechou a O.S. offline e a
  // sincronização só aconteceu depois. Sem isto, uma O.S. terminada às 14h no
  // subsolo e enviada às 17h ficaria registrada como 17h — e é esse valor que
  // alimenta o `tempo_resolucao_seg`, ou seja, o SLA.
  //
  // ⚠️ ISTO É O RELÓGIO DO CELULAR, que pode estar errado. Por isso passa por
  // sanidade abaixo, e por isso a coluna `sincronizada_em` existe (migration
  // 081): ela guarda quando o servidor RECEBEU, para dar como auditar depois.
  let quandoCliente = null;
  if (finalizada_em != null) {
    const t = new Date(finalizada_em);
    if (!Number.isNaN(t.getTime())) quandoCliente = t;
  }
  const veioDoApp = quandoCliente != null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const osRes = await client.query(
      `SELECT * FROM ordens_servico WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (osRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "O.S. não encontrada" });
    }
    const os = osRes.rows[0];

    if (os.finalizada_em) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "O.S. já finalizada" });
    }

    if (!os.tipos_servico || os.tipos_servico.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Pelo menos 1 tipo de serviço é obrigatório" });
    }
    if (!os.servico_realizado) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Resultado do serviço é obrigatório (resolvido / paliativo / agravado)" });
    }
    // ⚠️ O QUE FOI FEITO É OBRIGATÓRIO (30/11/2026, pedido do Pedro). Antes a
    // O.S. fechava só com o tipo marcado e "resolvido", sem uma linha sobre o
    // serviço. Mínimo de 10 caracteres para "ok" e "feito" não passarem.
    // O APK antigo não mostra o campo como obrigatório: o técnico só vê esta
    // mensagem ao finalizar, preenche Observações e finaliza de novo (a
    // assinatura já está salva na O.S.).
    if (String(os.observacoes || "").trim().length < OBS_MIN) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Descreva o que foi feito no serviço (campo Observações, pelo menos ${OBS_MIN} caracteres).` });
    }
    if (!os.assinatura_b64 || !os.recebido_nome) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Assinatura e nome de quem recebeu são obrigatórios" });
    }
    // ⚠️ PREENCHIDO NÃO É ASSINADO. Um PNG transparente passava na linha de
    // cima, e foi assim que a OS-2026-0139 virou documento com o quadro vazio.
    if (!assinaturaTemTinta(os.assinatura_b64)) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "A assinatura chegou em branco. Abra a O.S., colha a assinatura de novo e finalize.",
      });
    }

    // Fotos obrigatórias quando tipo for instalacao_pecas ou chamado_emergencial
    const tiposObrigamFoto = os.tipos_servico.some((t) =>
      t === "instalacao_pecas" || t === "chamado_emergencial"
    );
    if (tiposObrigamFoto) {
      const fc = await client.query(
        `SELECT COUNT(*)::int AS n FROM os_fotos WHERE os_id = $1`,
        [id]
      );
      if (fc.rows[0].n === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: "Pelo menos 1 foto é obrigatória para Instalação de peças ou Chamado emergencial.",
        });
      }
    }

    // Sanidade do horário do app. Precisa do `os` em mãos (a chegada), por isso
    // acontece aqui e não lá em cima.
    //
    // ⚠️ HORÁRIO INVÁLIDO NÃO RECUSA O ENVIO. Se recusássemos, o trabalho do
    // técnico ficaria preso na fila do aparelho para sempre — o pior desfecho
    // possível. Ele cai para NOW(), e `sincronizada_em` continua marcado, então
    // a auditoria enxerga que veio do app com horário descartado.
    let quando = null; // null => NOW()
    if (quandoCliente) {
      const agora = Date.now();
      const ms = quandoCliente.getTime();
      const futuro   = ms > agora + 5 * 60 * 1000;                 // 5 min de folga
      const antigo   = ms < agora - 7 * 24 * 60 * 60 * 1000;       // 7 dias
      const anterior = os.chegada_em && ms < new Date(os.chegada_em).getTime();
      if (futuro || antigo || anterior) {
        console.warn(
          `[ordens-servico] OS#${id}: horário do app descartado (${quandoCliente.toISOString()}) — ` +
          `${futuro ? "futuro" : antigo ? "antigo demais" : "anterior à chegada"}`);
      } else {
        quando = quandoCliente.toISOString();
      }
    }

    // ⚠️ `$1::timestamptz` EM TODOS OS USOS. O mesmo parâmetro é valor de duas
    // colunas aqui e entra num cálculo no UPDATE de chamados logo abaixo —
    // exatamente o caso que o Postgres recusa no PARSE com
    // `42P08 inconsistent types deduced for parameter`. Ver CLAUDE.md.
    const upd = await client.query(
      `UPDATE ordens_servico
          SET finalizada_em   = COALESCE($1::timestamptz, NOW()),
              saida_em        = COALESCE($1::timestamptz, NOW()),
              sincronizada_em = CASE WHEN $2::boolean THEN NOW() ELSE NULL END,
              saida_lat       = COALESCE($3, saida_lat),
              saida_lng       = COALESCE($4, saida_lng)
        WHERE id = $5
        RETURNING *`,
      [quando, veioDoApp, latN, lngN, id]
    );

    if (os.chamado_id) {
      // Snapshot pre-UPDATE para audit log
      const antesCh = await client.query(
        `SELECT status, prioridade, categoria, responsavel_id, tecnico_id, condominio_id
         FROM chamados WHERE id = $1`,
        [os.chamado_id]
      );
      // Fase 8A: o técnico chegou pra atender (status já passou de 'aberto'),
      // então primeira_resposta_em normalmente já está preenchida. COALESCE
      // garante backfill se por algum motivo ainda for NULL.
      // ⚠️ O chamado fecha NO MESMO INSTANTE da O.S., não em NOW(). Se ele
      // fechasse na hora da sincronização, o `tempo_resolucao_seg` — que É o
      // SLA — contaria as horas que o técnico passou sem sinal como tempo de
      // atendimento. Uma O.S. resolvida em 40 minutos no subsolo apareceria
      // como 3h40 só porque o sinal demorou a voltar.
      //
      // ⚠️ `$2::timestamptz` nos DOIS usos (valor de coluna e dentro do
      // EXTRACT). É o caso do 42P08 descrito no CLAUDE.md.
      await client.query(
        `UPDATE chamados
           SET status = 'fechado',
               fechado_em = COALESCE($2::timestamptz, NOW()),
               primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
               tempo_resolucao_seg = GREATEST(0, EXTRACT(EPOCH FROM (
                 COALESCE($2::timestamptz, NOW()) - criado_em))::int),
               atualizado_em = NOW()
         WHERE id = $1`,
        [os.chamado_id, quando]
      );
      if (antesCh.rows.length > 0) {
        await registrarMudancas({
          client,
          chamadoId: os.chamado_id,
          antes: antesCh.rows[0],
          depois: { ...antesCh.rows[0], status: "fechado" },
          alteradoPor: req.user.id,
        });
      }
    }

    /* ── A preventiva aproveitada (04/09/2026) ─────────────────────────────
       O técnico foi ao prédio por outro chamado e marcou "Preventiva mensal".
       A caixa existia desde a migration 015 e não fazia nada; aqui ela passa a
       dar baixa no plano do mês.

       ⚠️ DENTRO DA TRANSAÇÃO, e DEPOIS do fechamento do chamado desta O.S.: a
       baixa da preventiva e a finalização são o mesmo fato. Se uma falhar, as
       duas voltam — uma O.S. finalizada com a preventiva por dar (ou o
       contrário) é pior que nenhuma das duas.

       ⚠️ A DATA É A DA O.S., não `NOW()`. Uma O.S. sincronizada no dia 1 de
       outubro sobre um serviço feito em 30 de setembro fecha SETEMBRO — é a
       mesma razão pela qual o chamado fecha em `quando` logo acima. */
    let baixaPreventiva = null;
    if (os.tipos_servico.includes(MARCA_PREVENTIVA)) {
      baixaPreventiva = await darBaixaPorOS(client, {
        osId: id,
        condominioId: os.condominio_id,
        quando,
      });

      // ⚠️ O CHAMADO DA PREVENTIVA TAMBÉM FECHA (decisão do Pedro). O serviço
      // foi feito; deixar aberto faria a fila do turno e a tela de Preventivas
      // mostrarem "em campo" para sempre, e alguém teria de limpar à mão.
      // Ele NÃO é o chamado desta O.S. — aquele já fechou lá em cima —, então
      // fecha aqui, com o histórico dizendo quem resolveu.
      const chPrev = baixaPreventiva?.chamadoPreventivaAberto;
      if (chPrev && chPrev !== os.chamado_id) {
        const antesPrev = await client.query(
          `SELECT status, prioridade, categoria, responsavel_id, tecnico_id, condominio_id
             FROM chamados WHERE id = $1`,
          [chPrev]
        );
        await client.query(
          `UPDATE chamados
              SET status = 'fechado',
                  fechado_em = COALESCE($2::timestamptz, NOW()),
                  primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
                  tempo_resolucao_seg = GREATEST(0, EXTRACT(EPOCH FROM (
                    COALESCE($2::timestamptz, NOW()) - criado_em))::int),
                  atualizado_em = NOW()
            WHERE id = $1`,
          [chPrev, quando]
        );
        if (antesPrev.rows.length > 0) {
          await registrarMudancas({
            client,
            chamadoId: chPrev,
            antes: antesPrev.rows[0],
            depois: { ...antesPrev.rows[0], status: "fechado" },
            alteradoPor: req.user.id,
          });
        }
        // ⚠️ FECHA MESMO SEM BAIXA (21/09/2026). Quando o ciclo do plano já
        // avançou na ABERTURA do chamado, `darBaixaPorOS` não mexe nas datas —
        // mas o chamado que esperava a visita fecha do mesmo jeito, senão a
        // tela do operador cobra o mês para sempre. Ver o comentário longo no
        // `preventivas.service.js` e o caso do chamado #102.
        console.log(
          baixaPreventiva.baixou
            ? `[ordens-servico] OS#${id} deu baixa na preventiva do plano ` +
              `${baixaPreventiva.planoId} e fechou o chamado #${chPrev} que a esperava.`
            : `[ordens-servico] OS#${id} fechou o chamado de preventiva #${chPrev} ` +
              `sem mexer nas datas (${baixaPreventiva.motivo}).`
        );
      }
    }

    // ⚠️ COMMIT DE TRANSAÇÃO ABORTADA NÃO DÁ ERRO: o Postgres responde
    // ROLLBACK e o node-pg devolve sucesso. Foi assim que esta rota disse 200
    // sem ter finalizado (ver chamado-historico.service.js). O savepoint de lá
    // fecha aquele caminho; esta trava pega qualquer outro erro engolido
    // dentro da transação no futuro. Melhor 500 do que o app tirar da fila uma
    // O.S. que não foi gravada.
    const fim = await client.query("COMMIT");
    if (fim.command === "ROLLBACK") {
      throw new Error("COMMIT virou ROLLBACK: algum comando falhou dentro da transação");
    }

    // Dispara geração de PDF em background — não bloqueia o response.
    // Falha aqui não impede a finalização; GET /:id/pdf regenera on-demand.
    setImmediate(() => {
      gerarPdfOS(id).catch((err) => {
        console.error(`[ordens-servico] PDF background OS#${id} falhou:`, err.message);
      });
    });

    return res.json(upd.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[ordens-servico] POST /:id/finalizar:", err);
    return res.status(500).json({ error: "Erro ao finalizar O.S." });
  } finally {
    client.release();
  }
});

// GET /ordens-servico/:id/pdf — serve o PDF.
// Se ainda não foi gerado (ou o arquivo sumiu do disco), gera on-demand.
// Só admin/gerente OU técnico dono.
router.get("/:id/pdf", authRequired, osDonoOuAdmin(), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    const r = await pool.query(
      `SELECT id, numero, finalizada_em, pdf_url FROM ordens_servico WHERE id = $1`,
      [id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: "O.S. não encontrada" });
    const os = r.rows[0];

    if (!os.finalizada_em) {
      return res.status(400).json({ error: "O.S. ainda não foi finalizada" });
    }

    const expectedPath = path.join(UPLOAD_ROOT, String(id), `os-${os.numero}.pdf`);
    let exists = false;
    try { await fs.access(expectedPath); exists = true; } catch {}

    if (!exists) {
      console.log(`[ordens-servico] PDF on-demand OS#${id}`);
      await gerarPdfOS(id);
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="os-${os.numero}.pdf"`);
    return res.sendFile(expectedPath);
  } catch (err) {
    console.error("[ordens-servico] GET /:id/pdf:", err);
    return res.status(500).json({ error: "Erro ao servir PDF da O.S." });
  }
});

// A O.S. com o que o e-mail precisa dizer. Uma consulta só, usada pelo envio
// individual e pelo lote — se divergirem, um dos dois manda e-mail com dado
// que o outro não tem.
const _SQL_OS_PARA_EMAIL = `
  SELECT os.id, os.numero, os.finalizada_em, os.chegada_em, os.condominio_id,
         os.assinatura_b64, os.assinatura_refazer_em, os.correcao_pedida_em,
         COALESCE(NULLIF(c.nome_fantasia, ''), c.nome) AS condominio_nome,
         c.email AS condominio_email,
         t.nome AS tecnico_nome
    FROM ordens_servico os
    LEFT JOIN condominios c ON c.id = os.condominio_id
    LEFT JOIN tecnicos    t ON t.id = os.tecnico_id`;

// Por que esta O.S. não pode ir ao cliente por causa da assinatura (ou null).
// ⚠️ É a assinatura que faz o papel valer como comprovante; mandar o PDF com o
// quadro vazio é entregar o defeito ao cliente — e com e-mail não há volta.
function _assinaturaImpedeEnvio(os) {
  // Devolvida ao técnico (115): ainda não é o documento que vai ao cliente.
  if (os.correcao_pedida_em) {
    return "Devolvida ao técnico para corrigir e a correção ainda não chegou — envie depois que ele corrigir.";
  }
  if (os.assinatura_refazer_em) {
    return "Nova assinatura pedida ao técnico e ainda não colhida — envie depois que ela chegar.";
  }
  if (!assinaturaTemTinta(os.assinatura_b64)) {
    return "A assinatura desta O.S. está em branco — peça uma nova assinatura na ficha antes de enviar.";
  }
  return null;
}

// Lista de e-mails vinda de texto separado por vírgula, normalizada.
function _listaEmails(raw) {
  return String(raw || "")
    .split(",")
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Manda UMA O.S. para UMA lista de endereços, e registra o envio.
 *
 * Devolve `{ ok: true, enviado_para }` ou `{ ok: false, etapa, erro, code }` —
 * **não lança**. É o que permite o lote seguir depois de uma falha: no envio
 * de dez O.S. para dez prédios, a nona falhar não pode apagar as oito que já
 * saíram nem impedir a décima.
 *
 * ⚠️ AS DUAS ETAPAS SÃO SEPARADAS. Gerar o PDF (Puppeteer, que consome memória
 * e falha de forma intermitente em container apertado) e entregar ao provedor
 * são problemas diferentes; com os dois no mesmo `catch`, o log diria só "erro
 * ao enviar" e não daria para saber qual.
 */
async function _enviarUmaOS(os, to, mensagem) {
  // Etapa 1 — o PDF. Reaproveita o arquivo gerado na finalização; só regenera
  // quando ele sumiu (o filesystem do Railway é efêmero).
  let pdfBuffer;
  try {
    const fpath = path.join(UPLOAD_ROOT, String(os.id), `os-${os.numero}.pdf`);
    let existe = false;
    try { await fs.access(fpath); existe = true; } catch {}
    if (!existe) {
      console.log(`[email-os] PDF on-demand OS#${os.id}`);
      await gerarPdfOS(os.id);
    }
    pdfBuffer = await fs.readFile(fpath);
  } catch (errPdf) {
    console.error(`[email-os] FALHA=pdf os=${os.id} motivo=${errPdf.message}`);
    return {
      ok: false,
      etapa: "pdf",
      erro: `Não foi possível gerar o PDF (${errPdf.message}). O e-mail não foi enviado.`,
    };
  }

  // Etapa 2 — a entrega.
  try {
    await sendOrdemServicoCliente({
      to,
      numero: os.numero,
      condominioNome: os.condominio_nome,
      tecnicoNome: os.tecnico_nome,
      atendimentoEm: os.chegada_em,
      finalizadaEm: os.finalizada_em,
      pdfBuffer,
      filename: `os-${os.numero || os.id}.pdf`,
      mensagem: mensagem || null,
    });
  } catch (errEnvio) {
    // `resendCode` vem do helper `_enviar` em services/email.js: é ele que diz
    // o que fazer (cota, limite de taxa, domínio não verificado, anexo grande
    // demais). Linha compacta e greppável no log do Railway.
    console.error(
      `[email-os] FALHA=envio os=${os.id} code=${errEnvio.resendCode || "?"} ` +
      `destinos=${to.length} anexo_kb=${Math.round(pdfBuffer.length / 1024)} motivo=${errEnvio.message}`
    );
    return { ok: false, etapa: "envio", erro: errEnvio.message, code: errEnvio.resendCode || null };
  }

  const enviadoPara = to.join(", ");
  const up = await pool.query(
    `UPDATE ordens_servico SET enviado_em = NOW(), enviado_para = $2 WHERE id = $1
      RETURNING enviado_em, enviado_para`,
    [os.id, enviadoPara]
  );

  console.log(`[email-os] OK os=${os.id} destinos=${to.length} anexo_kb=${Math.round(pdfBuffer.length / 1024)}`);
  return { ok: true, ...up.rows[0] };
}

/**
 * GET /ordens-servico/:id/destinatarios
 *
 * Para quem o modal de envio propõe mandar. Vem de `condominios.email` — a
 * lista que a portaria/administração informou —, e é EDITÁVEL no modal: ao
 * contrário do orçamento, aqui não existe uma segunda lista "só quem tem
 * login", porque não há painel de O.S. para onde mandar o cliente. O documento
 * vai anexo, e anexo qualquer endereço consegue abrir.
 */
router.get("/:id/destinatarios", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `SELECT os.condominio_id, c.email AS condominio_email
         FROM ordens_servico os
         LEFT JOIN condominios c ON c.id = os.condominio_id
        WHERE os.id = $1`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });

    const cadastrados = String(r.rows[0].condominio_email || "")
      .split(",")
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);

    return res.json({ cadastrados, tem_condominio: Boolean(r.rows[0].condominio_id) });
  } catch (err) {
    console.error("[ordens-servico] GET /:id/destinatarios:", err);
    return res.status(500).json({ error: "Erro ao listar destinatários" });
  }
});

/**
 * POST /ordens-servico/:id/enviar-email
 *
 * Manda a O.S. finalizada ao cliente com o PDF em anexo, no mesmo desenho do
 * e-mail de orçamento (ver `_molduraEstruturada` em services/email.js).
 *
 * body: { emails: "a@x.com, b@y.com", mensagem?: string }
 *
 * ⚠️ SÓ O.S. FINALIZADA SAI DAQUI. Rascunho é documento pela metade — sem
 * assinatura do responsável, e é justamente a assinatura que faz o papel valer
 * como comprovante do atendimento. O próprio `gerarPdfOS` recusa, mas a
 * checagem fica aqui também para o operador receber a explicação em vez de um
 * "erro ao gerar PDF".
 */
router.post("/:id/enviar-email", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    const r = await pool.query(`${_SQL_OS_PARA_EMAIL} WHERE os.id = $1`, [id]);
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    const os = r.rows[0];

    if (!os.finalizada_em) {
      return res.status(400).json({
        error: "Esta O.S. ainda não foi finalizada — só depois da assinatura ela vira documento para o cliente.",
      });
    }
    const travaAssinatura = _assinaturaImpedeEnvio(os);
    if (travaAssinatura) return res.status(400).json({ error: travaAssinatura });

    // ⚠️ A LISTA VEM DO CORPO, e isso é diferente do orçamento de propósito.
    // Lá o modo "pelo painel" monta a lista no backend porque o e-mail leva um
    // link que só usuário com login consegue abrir. Aqui vai anexo: quem
    // recebe abre, tendo conta ou não, e quem escolhe é o operador.
    const to = _listaEmails(req.body?.emails);
    if (!to.length) return res.status(400).json({ error: "Informe o e-mail do destinatário." });

    const invalidos = to.filter(e => !EMAIL_RE.test(e));
    if (invalidos.length) {
      return res.status(400).json({ error: `E-mail(s) inválido(s): ${invalidos.join(", ")}` });
    }

    const mensagem = req.body?.mensagem != null ? String(req.body.mensagem).trim() : "";
    const resultado = await _enviarUmaOS(os, to, mensagem);

    // A resposta leva `etapa` para o modal poder dizer o que aconteceu — gerar
    // o documento e entregá-lo falham por motivos diferentes.
    if (!resultado.ok) {
      return res.status(500).json({ error: resultado.erro, etapa: resultado.etapa, code: resultado.code || null });
    }
    return res.json({ ok: true, enviado_em: resultado.enviado_em, enviado_para: resultado.enviado_para });
  } catch (err) {
    console.error("[ordens-servico] POST /:id/enviar-email:", err);
    return res.status(500).json({ error: "Erro ao enviar a O.S. por e-mail" });
  }
});

/**
 * POST /ordens-servico/enviar-email-lote
 *
 * Manda VÁRIAS O.S. de uma vez, **cada uma para o e-mail do seu próprio
 * condomínio**. É o fechamento de mês: o escritório seleciona as O.S. da
 * semana, de prédios diferentes, e dispara.
 *
 * body: { ids: number[], mensagem?: string }
 *
 * ⚠️ É UM E-MAIL POR O.S., não um e-mail com tudo dentro. Cada prédio recebe
 * só o que é dele — juntar O.S. de condomínios diferentes num envio mandaria o
 * documento de um cliente para a caixa de entrada de outro.
 *
 * ⚠️ A LISTA DE DESTINO VEM DO CADASTRO, e aqui não se digita endereço. No
 * envio individual o operador escolhe para quem vai porque está olhando UMA
 * O.S.; no lote são dezenas de prédios, e um campo de texto só poderia valer
 * para todos — que é exatamente o erro que este endpoint não pode permitir.
 * Quem precisa mandar para um endereço diferente do cadastro usa o envio
 * individual, que continua editável.
 *
 * ⚠️ UMA FALHA NÃO DERRUBA O LOTE. Responde **200 com o relatório**, não erro:
 * quando a nona de dez falha, as outras nove foram de verdade, e um 500 faria a
 * tela dizer que nada saiu. As falhas vêm nomeadas — "18 de 20" sem dizer quais
 * obriga a conferir 20 linhas à mão.
 */
router.post("/enviar-email-lote", authRequired, gestaoOnly, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
  if (!ids.length) return res.status(400).json({ error: "Informe as O.S. a enviar." });

  // Teto: cada envio gera PDF e chama o provedor, e o request tem que terminar.
  if (ids.length > 40) {
    return res.status(400).json({ error: "Envie no máximo 40 O.S. por vez." });
  }

  const mensagem = req.body?.mensagem != null ? String(req.body.mensagem).trim() : "";

  try {
    const r = await pool.query(`${_SQL_OS_PARA_EMAIL} WHERE os.id = ANY($1::int[])`, [ids]);
    const porId = new Map(r.rows.map(row => [row.id, row]));

    const enviadas = [];
    const falhas = [];
    const registrarFalha = (id, numero, condominio, motivo, etapa) =>
      falhas.push({ id, numero: numero || null, condominio_nome: condominio || null, erro: motivo, etapa: etapa || "validacao" });

    // ⚠️ EM SÉRIE, não em Promise.all. São dezenas de PDFs pelo Puppeteer e
    // dezenas de chamadas ao provedor: em paralelo isso derruba a memória do
    // container e esbarra no limite de taxa do Resend, e o lote falharia todo
    // por excesso de pressa.
    for (const id of ids) {
      const os = porId.get(id);
      if (!os) { registrarFalha(id, null, null, "O.S. não encontrada"); continue; }
      if (!os.finalizada_em) {
        registrarFalha(id, os.numero, os.condominio_nome, "Ainda não finalizada — só depois da assinatura ela vira documento para o cliente.");
        continue;
      }
      const travaAssinatura = _assinaturaImpedeEnvio(os);
      if (travaAssinatura) {
        registrarFalha(id, os.numero, os.condominio_nome, travaAssinatura);
        continue;
      }

      const to = _listaEmails(os.condominio_email).filter(e => EMAIL_RE.test(e));
      if (!to.length) {
        registrarFalha(id, os.numero, os.condominio_nome,
          os.condominio_id
            ? "Sem e-mail válido no cadastro do condomínio — cadastre em Clientes ou envie pela ficha."
            : "O.S. sem condomínio: o destinatário precisa ser digitado na ficha.");
        continue;
      }

      const resultado = await _enviarUmaOS(os, to, mensagem);
      if (resultado.ok) {
        enviadas.push({
          id, numero: os.numero, condominio_nome: os.condominio_nome,
          enviado_em: resultado.enviado_em, enviado_para: resultado.enviado_para,
        });
      } else {
        registrarFalha(id, os.numero, os.condominio_nome, resultado.erro, resultado.etapa);
      }
    }

    console.log(`[email-os] LOTE pedidas=${ids.length} enviadas=${enviadas.length} falhas=${falhas.length}`);
    return res.json({ ok: true, enviadas, falhas });
  } catch (err) {
    console.error("[ordens-servico] POST /enviar-email-lote:", err);
    return res.status(500).json({ error: "Erro ao enviar as O.S. por e-mail" });
  }
});

module.exports = { ordensServicoRouter: router };
