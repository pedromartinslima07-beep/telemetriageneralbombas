// src/routes/admin.routes.js
const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const path = require("path");
const { pool } = require("../db");
const { gerarPdfAvulso } = require("../services/orcamento-pdf.service");
const { sendOrcamentoCliente } = require("../services/email");
const { refletirStatusOrcamento } = require("../services/equipamento-bancada.service");
const omieCatalogo = require("../services/omie-produtos.service");

const { authRequired } = require("../middleware/authRequired");
const { adminOnly } = require("../middleware/adminOnly");
const { gestaoOnly } = require("../middleware/gestaoOnly");
const { masterAdminOnly } = require("../middleware/masterAdminOnly");
const { OFFLINE_MINUTES } = require("../config");
const { getAllConfigs, setConfig, CHAVES, getConfig, getConfigInt } = require("../services/config.service");
const { RESERVATORIOS: DEMO_RESERVATORIOS, lerCenario: lerCenarioDemo, modosDe: demoModosDe } = require("../services/demo.service");
const { jobDemo } = require("../jobs/demo.job");
const { checarStatusConexao } = require("../services/evolution.service");
const { SYSTEM_PROMPT_PADRAO } = require("../services/ia.service");
const { getOfflineJobStatus } = require("../jobs/offline.job");
const { getGpsCleanupStatus } = require("../jobs/gps-cleanup.job");
const { getLeiturasCleanupStatus, jobLimparLeituras } = require("../jobs/leituras-cleanup.job");
const { getAlertasCleanupStatus, jobLimparAlertas } = require("../jobs/alertas-cleanup.job");
const { getConversasCleanupStatus, jobLimparConversas } = require("../jobs/conversas-cleanup.job");

const router = express.Router();

// Liga/desliga o convite "Ver o orçamento e responder" no e-mail de orçamento.
//
// ⚠️ LIGADO POR PADRÃO desde 25/08/2026 — a variável virou kill-switch, não
// interruptor de estreia. Enquanto a tela do cliente não tinha sido vista com
// alguém logado, o padrão era desligado; validada a tela, o caminho normal
// passou a ser o painel. `ORCAMENTO_LINK_PAINEL=0` volta o e-mail ao formato
// antigo (PDF anexado, sem link) sem deploy.
//
// Lido a cada envio, e não uma vez na carga do módulo, para que mudar a
// variável no Railway não exija reiniciar o processo.
function _linkPainelLigado() {
  const v = String(process.env.ORCAMENTO_LINK_PAINEL ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "nao" || v === "não");
}

// ⚠️ O VENCIDO ARQUIVADO VOLTA QUANDO A VALIDADE MUDA (migration 103). O job
// orcamento-vencimento arquiva o enviado sem resposta cuja validade passou;
// quem dá validade nova (no futuro, ou tira a validade) está reabrindo o
// orçamento. Validade ainda no passado deixa como está. O parâmetro é o MESMO
// da coluna valido_ate, por isso o ::date em todos os usos (42P08, CLAUDE.md).
const _DESARQUIVA = (n) =>
  `arquivado_em = CASE WHEN $${n}::date IS NULL OR $${n}::date >= (NOW() AT TIME ZONE 'America/Sao_Paulo')::date THEN NULL ELSE arquivado_em END`;

// Origem pública do sistema, para montar link absoluto em e-mail.
// APP_URL manda (é a que o contrato/D4Sign já usa), PUBLIC_BASE_URL vem
// depois, e o último recurso é o próprio request — o app roda com
// `trust proxy`, então protocolo e host chegam corretos atrás do Railway.
// Antes isto exigia APP_URL configurada: sem ela o e-mail saía sem link
// nenhum, silenciosamente. Derivar do request é o que garante que o link
// exista mesmo com o ambiente pela metade.
function _baseUrlPublica(req) {
  const env = process.env.APP_URL || process.env.PUBLIC_BASE_URL;
  if (env) return String(env).replace(/\/+$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

// GET /admin/status  (AGRUPADO POR CONDOMÍNIO -> LISTA RESERVATÓRIOS)
router.get("/status", authRequired, adminOnly, async (req, res) => {
  try {
    const limiteMinutos = OFFLINE_MINUTES;
    const agora = new Date();

    // 1 query: condomínios + reservatórios + última leitura + count alertas abertos
    const q = await pool.query(`
      SELECT
        c.id   AS condominio_id,
        COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
        c.endereco AS condominio_endereco,
        c.bairro   AS condominio_bairro,
        c.cidade   AS condominio_cidade,
        c.uf       AS condominio_uf,
        c.cep      AS condominio_cep,
        c.lat      AS condominio_lat,
        c.lng      AS condominio_lng,
        c.zona     AS condominio_zona,

        r.id        AS reservatorio_id,
        r.nome      AS reservatorio_nome,
        r.tipo      AS reservatorio_tipo,
        r.device_id AS reservatorio_device_id,
        r.limiar_bomba AS reservatorio_limiar_bomba,
        r.last_seen AS last_seen,

        ul.nivel        AS ultima_nivel,
        ul.nivel_pct    AS ultima_nivel_pct,
        ul.bomba_ligada AS ultima_bomba_ligada,
        ul.criado_em    AS ultima_criado_em,

        COALESCE(a.alertas_abertos_count, 0) AS alertas_abertos_count

      FROM condominios c
      LEFT JOIN reservatorios r
        ON r.condominio_id = c.id AND r.ativo = true

      LEFT JOIN LATERAL (
        SELECT nivel, nivel_pct, bomba_ligada, criado_em
        FROM leituras
        WHERE device_id = r.device_id
        ORDER BY criado_em DESC
        LIMIT 1
      ) ul ON true

      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS alertas_abertos_count
        FROM alertas
        WHERE device_id = r.device_id
          AND status = 'aberto'
      ) a ON true

      ORDER BY c.id ASC, r.id ASC
    `);

    // Agrupar por condomínio
    const map = new Map();

    for (const row of q.rows) {
      if (!map.has(row.condominio_id)) {
        map.set(row.condominio_id, {
          condominio: {
            id: row.condominio_id,
            nome: row.condominio_nome,
            endereco: row.condominio_endereco,
            bairro: row.condominio_bairro,
            cidade: row.condominio_cidade,
            uf: row.condominio_uf,
            cep: row.condominio_cep,
            lat: row.condominio_lat != null ? Number(row.condominio_lat) : null,
            lng: row.condominio_lng != null ? Number(row.condominio_lng) : null,
            zona: row.condominio_zona || null,
          },
          reservatorios: [],
          resumo: {
            total_reservatorios: 0,
            offline_count: 0,
            alertas_abertos_total: 0,
          },
        });
      }

      const item = map.get(row.condominio_id);

      // condomínio sem reservatórios
      if (!row.reservatorio_id) continue;

      let minutos_sem_atualizar = null;
      let offline = true;

      if (row.last_seen) {
        const ultima = new Date(row.last_seen);
        const diffMs = agora - ultima;
        minutos_sem_atualizar = Math.floor(diffMs / 60000);
        offline = minutos_sem_atualizar > limiteMinutos;
      }

      item.reservatorios.push({
        id: row.reservatorio_id,
        nome: row.reservatorio_nome,
        tipo: row.reservatorio_tipo,
        device_id: row.reservatorio_device_id,
        limiar_bomba: row.reservatorio_limiar_bomba,

        ultima_leitura: row.ultima_criado_em
          ? {
              device_id: row.reservatorio_device_id,
              nivel: row.ultima_nivel,
              nivel_pct: row.ultima_nivel_pct,
              bomba_ligada: row.ultima_bomba_ligada,
              criado_em: row.ultima_criado_em,
            }
          : null,

        minutos_sem_atualizar,
        // Último CONTATO do aparelho (toda leitura atualiza). Diferente de
        // `ultima_leitura.criado_em`, que é a última GRAVADA — o
        // write-threshold só grava a cada 5% ou 10 min, e a tela que usava
        // esse carimbo dizia "há 9 min" com o sensor falando agora.
        last_seen: row.last_seen,
        offline,
        alertas_abertos_count: row.alertas_abertos_count,
      });

      // resumo do condomínio
      item.resumo.total_reservatorios += 1;
      item.resumo.alertas_abertos_total += row.alertas_abertos_count;
      if (offline) item.resumo.offline_count += 1;
    }

    return res.json([...map.values()]);
  } catch (error) {
    console.error("Erro ao buscar /admin/status:", error);
    return res.status(500).json({ error: "Erro ao buscar status geral" });
  }
});

// GET /admin/historico?device_ids=A,B,C&horas=24
// Retorna leituras agregadas em buckets para múltiplos reservatórios (até 10).
router.get("/historico", authRequired, adminOnly, async (req, res) => {
  const { device_ids: idsStr, horas: horasStr } = req.query;

  if (!idsStr) {
    return res.status(400).json({ error: "device_ids é obrigatório (separados por vírgula)" });
  }

  const deviceIds = idsStr.split(",").map(s => s.trim()).filter(Boolean).slice(0, 10);
  if (deviceIds.length === 0) {
    return res.status(400).json({ error: "Nenhum device_id válido" });
  }

  const horas = Math.min(Math.max(Number(horasStr) || 24, 1), 1440);

  // bucket conforme janela
  let bucketSec;
  if (horas <= 6)        bucketSec = 300;    // 5 min
  else if (horas <= 48)  bucketSec = 1800;   // 30 min
  else if (horas <= 168) bucketSec = 3600;   // 1 hora
  else if (horas <= 720) bucketSec = 14400;  // 4 horas
  else                   bucketSec = 86400;  // 1 dia (60d)

  try {
    const result = await pool.query(
      `SELECT
         device_id,
         TO_TIMESTAMP(FLOOR(EXTRACT(EPOCH FROM criado_em) / $2) * $2) AS bucket,
         ROUND(AVG(
           COALESCE(nivel_pct,
             CASE nivel
               WHEN 'alto'        THEN 85
               WHEN 'medio'       THEN 60
               WHEN 'baixo'       THEN 30
               WHEN 'muito_baixo' THEN 10
             END)
         ))::int AS nivel_pct_avg,
         BOOL_OR(bomba_ligada) AS bomba_ligada
       FROM leituras
       WHERE device_id = ANY($1::text[])
         AND criado_em >= NOW() - ($3 || ' hours')::interval
         AND (nivel_pct IS NOT NULL OR nivel IS NOT NULL)
       GROUP BY device_id, FLOOR(EXTRACT(EPOCH FROM criado_em) / $2)
       ORDER BY device_id ASC, bucket ASC`,
      [deviceIds, bucketSec, horas]
    );

    // agrupa por device
    const series = {};
    for (const id of deviceIds) series[id] = [];
    for (const row of result.rows) {
      series[row.device_id]?.push({ bucket: row.bucket, nivel_pct_avg: row.nivel_pct_avg, bomba_ligada: row.bomba_ligada });
    }

    return res.json({ horas, bucket_sec: bucketSec, series });
  } catch (error) {
    console.error("Erro ao buscar /admin/historico:", error);
    return res.status(500).json({ error: "Erro ao buscar histórico" });
  }
});

// ----------------------------------------------------------------------------
// GET /admin/geocode?q=<endereço>
// Proxy do Nominatim (OpenStreetMap) para geocoding.
// Respeita o rate-limit de 1 req/s exigido pelo serviço público.
// ----------------------------------------------------------------------------
let _geocodeFila = Promise.resolve();
function _geocodeAguardarVez() {
  // encadeia uma espera de 1100ms após o último request enfileirado
  const espera = new Promise((resolve) => setTimeout(resolve, 1100));
  const minhaVez = _geocodeFila;
  _geocodeFila = _geocodeFila.then(() => espera);
  return minhaVez;
}

// `gestaoOnly` (27/08/2026): os dois geocoders servem só ao mini-mapa do
// cadastro/edição de condomínio, que já é tela de gestão. O mapa principal usa
// as coordenadas que o cadastro gravou, não geocodifica nada.
router.get("/geocode", authRequired, gestaoOnly, async (req, res) => {
  // Aceita query livre (q=...) ou structured search (street/city/state/postalcode)
  const { q, street, city, state, postalcode } = req.query;

  const trim = (v) => (v ? String(v).trim() : "");
  const sStreet     = trim(street);
  const sCity       = trim(city);
  const sState      = trim(state);
  const sPostalcode = trim(postalcode).replace(/\D/g, "");
  const sQ          = trim(q);

  const isStructured = Boolean(sStreet || sCity || sState || sPostalcode);

  if (!isStructured && sQ.length < 3) {
    return res.status(400).json({ error: "Forneça 'q' (>=3 chars) ou parâmetros structured (street/city/state/postalcode)" });
  }

  await _geocodeAguardarVez();

  try {
    const params = {
      format: "json",
      addressdetails: "1",
      limit: "5",
      countrycodes: "br",
    };

    if (isStructured) {
      if (sStreet)     params.street     = sStreet;
      if (sCity)       params.city       = sCity;
      if (sState)      params.state      = sState;
      if (sPostalcode) params.postalcode = sPostalcode;
    } else {
      params.q = sQ;
    }

    const url = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams(params);

    const resp = await fetch(url, {
      headers: {
        "User-Agent": "TelemetriaGeneralBombas/1.0 (admin geocoding)",
        "Accept": "application/json",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });

    if (!resp.ok) {
      console.warn("[geocode] Nominatim respondeu", resp.status);
      return res.status(502).json({ error: "Geocoding indisponível (status " + resp.status + ")" });
    }

    const data = await resp.json();
    return res.json({
      query: isStructured ? { street: sStreet, city: sCity, state: sState, postalcode: sPostalcode } : sQ,
      results: (Array.isArray(data) ? data : []).map((r) => ({
        display_name: r.display_name,
        lat: Number(r.lat),
        lon: Number(r.lon),
        type: r.type,
        importance: r.importance,
        address: r.address || {},
      })),
    });
  } catch (err) {
    console.error("Erro geocode:", err);
    return res.status(500).json({ error: "Erro ao consultar geocoding" });
  }
});

// ----------------------------------------------------------------------------
// GET /admin/reverse-geocode?lat=X&lon=Y
// Reverse geocoding via Nominatim — usado quando o usuário arrasta o pino no
// mini-mapa, pra preencher de volta os campos endereço/bairro/cidade/UF/CEP.
// Mesma fila de rate-limit do /geocode (1 req/s).
// ----------------------------------------------------------------------------
router.get("/reverse-geocode", authRequired, gestaoOnly, async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ error: "Parâmetros 'lat' e 'lon' obrigatórios e válidos" });
  }

  await _geocodeAguardarVez();

  try {
    const url = "https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      format: "json",
      addressdetails: "1",
      zoom: "18", // detalhe nível rua/casa
    });

    const resp = await fetch(url, {
      headers: {
        "User-Agent": "TelemetriaGeneralBombas/1.0 (admin reverse-geocoding)",
        "Accept": "application/json",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });

    if (!resp.ok) {
      console.warn("[reverse-geocode] Nominatim respondeu", resp.status);
      return res.status(502).json({ error: "Reverse geocoding indisponível (status " + resp.status + ")" });
    }

    const data = await resp.json();
    if (data?.error) {
      return res.json({ display_name: "", address: {} });
    }
    return res.json({
      display_name: data.display_name || "",
      address: data.address || {},
    });
  } catch (err) {
    console.error("Erro reverse-geocode:", err);
    return res.status(500).json({ error: "Erro ao consultar reverse geocoding" });
  }
});

// GET /admin/usuarios?role=cliente
router.get("/usuarios", authRequired, gestaoOnly, async (req, res) => {
  const role = req.query.role || null;
  try {
    const result = await pool.query(
      `SELECT u.id, u.nome, u.email, u.role, u.criado_em,
              c.id AS condominio_id, COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome, c.cidade AS condominio_cidade
       FROM usuarios u
       LEFT JOIN condominios c ON c.id = u.condominio_id
       WHERE ($1::text IS NULL OR u.role = $1)
       ORDER BY u.criado_em DESC
       LIMIT 500`,
      [role]
    );
    return res.json(result.rows);
  } catch (err) {
    console.error("[admin] GET /usuarios:", err);
    return res.status(500).json({ error: "Erro ao buscar usuários" });
  }
});

// POST /admin/usuarios — cria novo usuário
// ⚠️ CLIENTE NÃO TEM SENHA (25/08/2026).
// O síndico entra pelo código de 6 dígitos que chega no e-mail dele
// (POST /auth/codigo) — em produção o OTP já era obrigatório em todo login,
// então a senha nunca foi o que protegia a conta: era só mais uma coisa para
// o escritório criar, mandar por e-mail (o pior lugar para uma senha estar) e
// o síndico esquecer, sem ter recuperação nenhuma no sistema.
//
// `usuarios.senha_hash` é NOT NULL e continua sendo: em vez de mexer no
// schema, o cliente nasce com um hash de 32 bytes aleatórios que ninguém
// conhece — senha que não existe, sem coluna nova e sem migration. O
// /auth/login com senha simplesmente nunca vai casar para ele.
//
// Usuário interno (admin, gerente, operador, técnico) segue com senha: essa
// gente entra pelo painel todo dia, e o código a cada login seria pedágio.
router.post("/usuarios", authRequired, masterAdminOnly, async (req, res) => {
  const bcrypt = require("bcrypt");
  const crypto = require("crypto");
  const { nome, email, senha, role, condominio_id } = req.body || {};
  const papel = role || "cliente";
  const ROLES = ["cliente", "admin", "gerente", "operador", "tecnico"];
  if (!ROLES.includes(papel)) return res.status(400).json({ error: "role inválido" });
  if (!nome || !email) return res.status(400).json({ error: "nome e email obrigatórios" });
  if (papel !== "cliente" && !senha) {
    return res.status(400).json({ error: "senha obrigatória para acesso interno" });
  }
  try {
    const hash = await bcrypt.hash(String(senha || crypto.randomBytes(32).toString("hex")), 10);
    const result = await pool.query(
      `INSERT INTO usuarios (nome, email, senha_hash, role, condominio_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nome, email, role, criado_em`,
      [nome, email.toLowerCase(), hash, papel, condominio_id || null]
    );
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Email já cadastrado" });
    console.error("[admin] POST /usuarios:", err);
    return res.status(500).json({ error: "Erro ao criar usuário" });
  }
});

// PATCH /admin/usuarios/:id — atualiza nome, email, role (master admin)
router.patch("/usuarios/:id", authRequired, masterAdminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const { nome, email, role, condominio_id } = req.body || {};
  const ROLES = ["cliente", "admin", "gerente", "operador", "tecnico"];
  if (role && !ROLES.includes(role)) return res.status(400).json({ error: "role inválido" });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "email inválido" });

  const sets = [];
  const vals = [];
  if (nome !== undefined)          { vals.push(nome);                       sets.push(`nome = $${vals.length}`); }
  if (email !== undefined)         { vals.push(String(email).toLowerCase()); sets.push(`email = $${vals.length}`); }
  if (role !== undefined)          { vals.push(role);                       sets.push(`role = $${vals.length}`); }
  if (condominio_id !== undefined) { vals.push(condominio_id || null);      sets.push(`condominio_id = $${vals.length}`); }

  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });
  vals.push(id);

  try {
    const result = await pool.query(
      `UPDATE usuarios SET ${sets.join(", ")} WHERE id = $${vals.length}
       RETURNING id, nome, email, role, condominio_id`,
      vals
    );
    if (!result.rows.length) return res.status(404).json({ error: "Não encontrado" });
    // Técnico tem o e-mail também em tecnicos, que é o que o app mostra em
    // "Seus dados". Sem isto, trocar o login por aqui não aparece no app.
    if (email) {
      await pool.query(
        `UPDATE tecnicos SET email = $1 WHERE usuario_id = $2`,
        [String(email).toLowerCase(), id]
      );
    }
    return res.json(result.rows[0]);
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Email já cadastrado" });
    console.error("[admin] PATCH /usuarios/:id:", err);
    return res.status(500).json({ error: "Erro ao atualizar" });
  }
});

// DELETE /admin/usuarios/:id — remove usuário (master admin, não pode deletar a si mesmo)
router.delete("/usuarios/:id", authRequired, masterAdminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  if (id === req.user.id) return res.status(400).json({ error: "Você não pode remover a si mesmo" });
  try {
    const r = await pool.query("DELETE FROM usuarios WHERE id = $1", [id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Não encontrado" });
    return res.json({ ok: true });
  } catch (err) {
    // 23503 = FK violation. A migration 073 converteu as FKs de autoria para
    // ON DELETE SET NULL, mas se alguma nova nascer sem cláusula ON DELETE o
    // erro volta — aqui ele vira mensagem legível em vez de 500 mudo.
    if (err.code === "23503") {
      console.error(`[admin] DELETE /usuarios/${id}: FK ${err.constraint} em ${err.table}`);
      return res.status(409).json({
        error: `Usuário vinculado a registros de "${err.table || "outra tabela"}" — não pode ser removido`,
      });
    }
    console.error("[admin] DELETE /usuarios/:id:", err);
    return res.status(500).json({ error: "Erro ao remover usuário" });
  }
});

// GET /admin/me — dados do usuário logado (role, nome, email, foto)
router.get("/me", authRequired, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT u.id, u.nome, u.email, u.role, t.foto_url
       FROM usuarios u
       LEFT JOIN tecnicos t ON t.usuario_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );
    return res.json(r.rows[0] || {});
  } catch (err) {
    return res.status(500).json({ error: "Erro ao buscar perfil" });
  }
});

// GET /admin/me/email-template — retorna template de e-mail do usuário logado
router.get("/me/email-template", authRequired, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT email_mensagem, assinatura_email_url FROM usuarios WHERE id = $1`,
      [req.user.id]
    );
    return res.json(r.rows[0] || {});
  } catch (err) {
    return res.status(500).json({ error: "Erro ao buscar template" });
  }
});

// PATCH /admin/me/email-template — salva mensagem e/ou URL de assinatura
router.patch("/me/email-template", authRequired, async (req, res) => {
  const { email_mensagem, assinatura_email_url } = req.body || {};
  try {
    const r = await pool.query(
      `UPDATE usuarios
          SET email_mensagem       = COALESCE($2, email_mensagem),
              assinatura_email_url = COALESCE($3, assinatura_email_url)
        WHERE id = $1
        RETURNING email_mensagem, assinatura_email_url`,
      [req.user.id, email_mensagem ?? null, assinatura_email_url ?? null]
    );
    return res.json(r.rows[0]);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao salvar template" });
  }
});

// POST /admin/me/assinatura — upload de imagem de assinatura (base64 → banco)
// Filesystem do Railway é efêmero; armazena em bytea no Postgres.
router.post("/me/assinatura", authRequired, async (req, res) => {
  const { base64 } = req.body || {};
  if (!base64 || !base64.startsWith("data:image/")) {
    return res.status(400).json({ error: "Envie a imagem em base64 (data:image/...)" });
  }
  try {
    const matches = base64.match(/^data:image\/(\w+);base64,(.+)$/s);
    if (!matches) return res.status(400).json({ error: "Formato base64 inválido" });
    const mimetype = `image/${matches[1]}`;
    const buffer   = Buffer.from(matches[2], "base64");
    await pool.query(
      `UPDATE usuarios SET assinatura_blob = $2, assinatura_mimetype = $3 WHERE id = $1`,
      [req.user.id, buffer, mimetype]
    );
    const url = `/admin/assinatura/${req.user.id}`;
    return res.json({ url });
  } catch (err) {
    console.error("[admin] POST /me/assinatura:", err);
    return res.status(500).json({ error: "Erro ao salvar assinatura" });
  }
});

// GET /admin/assinatura/:userId — serve a imagem de assinatura (pública, para e-mails)
router.get("/assinatura/:userId", async (req, res) => {
  const id = Number(req.params.userId);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).end();
  try {
    const r = await pool.query(
      `SELECT assinatura_blob, assinatura_mimetype FROM usuarios WHERE id = $1`,
      [id]
    );
    const row = r.rows[0];
    if (!row?.assinatura_blob) return res.status(404).end();
    res.setHeader("Content-Type", row.assinatura_mimetype || "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400");
    // Permite carregamento por clientes de e-mail (origins externos)
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    return res.send(row.assinatura_blob);
  } catch (err) {
    return res.status(500).end();
  }
});

// POST /admin/usuarios/:id/reset-senha — gera senha temporária aleatória (master admin)
// Retorna a senha gerada em texto puro UMA vez — admin deve compartilhar com o usuário.
router.post("/usuarios/:id/reset-senha", authRequired, masterAdminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    // Gera senha de 12 caracteres alfanuméricos
    const senha = crypto.randomBytes(9).toString("base64").replace(/[+/=]/g, "").slice(0, 12);
    const hash = await bcrypt.hash(senha, 10);
    const r = await pool.query(
      "UPDATE usuarios SET senha_hash = $1 WHERE id = $2 RETURNING id, nome, email",
      [hash, id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Não encontrado" });
    // Revoga dispositivos confiáveis do usuário pra forçar 2FA na próxima sessão
    await pool.query("DELETE FROM trusted_devices WHERE usuario_id = $1", [id]);
    return res.json({ ok: true, usuario: r.rows[0], senha_temporaria: senha });
  } catch (err) {
    console.error("[admin] POST /usuarios/:id/reset-senha:", err);
    return res.status(500).json({ error: "Erro ao resetar senha" });
  }
});

// GET /admin/usuarios/:id/dispositivos — lista dispositivos confiáveis de um usuário
router.get("/usuarios/:id/dispositivos", authRequired, masterAdminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `SELECT id, nome, criado_em
       FROM trusted_devices
       WHERE usuario_id = $1 AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY criado_em DESC`,
      [id]
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /usuarios/:id/dispositivos:", err);
    return res.status(500).json({ error: "Erro ao listar dispositivos" });
  }
});

// DELETE /admin/usuarios/:id/dispositivos/:tdId — revoga dispositivo específico
router.delete("/usuarios/:id/dispositivos/:tdId", authRequired, masterAdminOnly, async (req, res) => {
  const id   = Number(req.params.id);
  const tdId = Number(req.params.tdId);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(tdId) || tdId <= 0) {
    return res.status(400).json({ error: "ids inválidos" });
  }
  try {
    const r = await pool.query(
      "DELETE FROM trusted_devices WHERE id = $1 AND usuario_id = $2",
      [tdId, id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: "Dispositivo não encontrado" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("[admin] DELETE /usuarios/:id/dispositivos/:tdId:", err);
    return res.status(500).json({ error: "Erro ao revogar dispositivo" });
  }
});

// DELETE /admin/usuarios/:id/dispositivos — revoga todos os dispositivos de um usuário
router.delete("/usuarios/:id/dispositivos", authRequired, masterAdminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query("DELETE FROM trusted_devices WHERE usuario_id = $1", [id]);
    return res.json({ ok: true, revogados: r.rowCount });
  } catch (err) {
    console.error("[admin] DELETE /usuarios/:id/dispositivos:", err);
    return res.status(500).json({ error: "Erro ao revogar dispositivos" });
  }
});

// GET /admin/configuracoes — lê todas as chaves whitelistadas + metadata
router.get("/configuracoes", authRequired, masterAdminOnly, async (req, res) => {
  try {
    const valores = await getAllConfigs();
    return res.json({
      valores,
      definicoes: CHAVES,
      padroes: { "ia.system_prompt": SYSTEM_PROMPT_PADRAO },
    });
  } catch (err) {
    console.error("[admin] GET /configuracoes:", err);
    return res.status(500).json({ error: "Erro ao ler configurações" });
  }
});

// PATCH /admin/configuracoes — atualiza um conjunto de chaves
// Body: { chave1: valor1, chave2: valor2, ... }
router.patch("/configuracoes", authRequired, masterAdminOnly, async (req, res) => {
  const updates = req.body || {};
  const entradas = Object.entries(updates);
  if (!entradas.length) return res.status(400).json({ error: "Nenhuma configuração informada" });

  try {
    for (const [chave, valor] of entradas) {
      await setConfig(chave, String(valor), req.user.id);
    }
    const valores = await getAllConfigs();
    return res.json({ ok: true, valores });
  } catch (err) {
    console.error("[admin] PATCH /configuracoes:", err);
    return res.status(400).json({ error: err.message || "Erro ao atualizar configurações" });
  }
});

// ── Condomínio de demonstração (02/12/2026) ──────────────────────────────
// Cartão "Demonstração" em Configurações → Operacional: o nível de agora de
// cada reservatório do demo e o cenário escolhido. Ver src/jobs/demo.job.js.
async function _demoEstado() {
  const condoId = await getConfigInt("demo.condominio_id", 0);
  if (!condoId) return { ativo: false };
  const c = await pool.query("SELECT id, nome FROM condominios WHERE id = $1", [condoId]);
  if (!c.rows.length) return { ativo: false };
  const cenario = lerCenarioDemo(await getConfig("demo.cenario", ""));
  const r = await pool.query(
    `SELECT r.device_id, r.nome, l.nivel_pct, l.bomba_ligada, l.criado_em, r.extravasor_bomba_desde,
            (SELECT a.tipo FROM alertas a
              WHERE a.device_id = r.device_id AND a.status = 'aberto'
                AND a.tipo IN ('extravasamento','nivel_muito_baixo','nivel_baixo')
              ORDER BY CASE a.tipo WHEN 'extravasamento' THEN 0 WHEN 'nivel_muito_baixo' THEN 1 ELSE 2 END
              LIMIT 1) AS alerta
       FROM reservatorios r
       LEFT JOIN LATERAL (
         SELECT nivel_pct, bomba_ligada, criado_em FROM leituras
          WHERE device_id = r.device_id ORDER BY criado_em DESC LIMIT 1
       ) l ON true
      WHERE r.condominio_id = $1`,
    [condoId]
  );
  const porDev = new Map(r.rows.map((x) => [x.device_id, x]));
  const reservatorios = DEMO_RESERVATORIOS.filter((d) => porDev.has(d.device_id)).map((d) => {
    const x = porDev.get(d.device_id);
    return { device_id: d.device_id, nome: x.nome, nivel_pct: x.nivel_pct, bomba: x.bomba_ligada,
             leitura_em: x.criado_em, modo: cenario[d.device_id], modos: demoModosDe(d),
             alerta: x.alerta, extravasor_bomba_desde: x.extravasor_bomba_desde };
  });
  const ch = await pool.query(
    `SELECT id, titulo, status, prioridade FROM chamados
      WHERE condominio_id = $1 AND status NOT IN ('fechado','cancelado') ORDER BY id DESC`,
    [condoId]
  );
  return { ativo: true, condominio: c.rows[0], reservatorios, chamados: ch.rows };
}

// GET /admin/demo — estado do condomínio de demonstração
router.get("/demo", authRequired, masterAdminOnly, async (req, res) => {
  try {
    return res.json(await _demoEstado());
  } catch (err) {
    console.error("[admin] GET /demo:", err);
    return res.status(500).json({ error: "Erro ao ler a demonstração" });
  }
});

// POST /admin/demo/cenario — { device_id, modo: normal|baixo|vazio|extravasando (só o poço) }
// Grava o cenário e roda uma leitura na hora, para a água já começar a andar.
router.post("/demo/cenario", authRequired, masterAdminOnly, async (req, res) => {
  const { device_id, modo } = req.body || {};
  const demoRes = DEMO_RESERVATORIOS.find((d) => d.device_id === device_id);
  if (!demoRes) return res.status(400).json({ error: "Reservatório inválido" });
  if (!demoModosDe(demoRes).includes(modo)) return res.status(400).json({ error: "Cenário inválido" });
  try {
    if (!(await getConfigInt("demo.condominio_id", 0))) return res.status(409).json({ error: "Não há condomínio de demonstração ligado" });
    const cenario = lerCenarioDemo(await getConfig("demo.cenario", ""));
    cenario[device_id] = modo;
    const soForaDoNormal = Object.fromEntries(Object.entries(cenario).filter(([, m]) => m !== "normal"));
    await setConfig("demo.cenario", JSON.stringify(soForaDoNormal), req.user.id);
    await jobDemo();
    return res.json(await _demoEstado());
  } catch (err) {
    console.error("[admin] POST /demo/cenario:", err);
    return res.status(500).json({ error: "Erro ao mudar o cenário" });
  }
});

// GET /admin/integracoes/status — status das 4 integrações externas
router.get("/integracoes/status", authRequired, masterAdminOnly, async (req, res) => {
  const out = {};

  // 1. Postgres — se chegou aqui, já está conectado. Mede latência simples.
  try {
    const t0 = Date.now();
    await pool.query("SELECT 1");
    out.postgres = { ok: true, latencia_ms: Date.now() - t0 };
  } catch (err) {
    out.postgres = { ok: false, mensagem: err.message };
  }

  // 2. WhatsApp Evolution — checa estado da instância
  out.whatsapp = await checarStatusConexao();

  // 3. OpenAI — só checa se a key está setada (chamada real custa $, não vale o ping)
  out.openai = {
    ok: !!process.env.OPENAI_API_KEY,
    configurado: !!process.env.OPENAI_API_KEY,
    mensagem: process.env.OPENAI_API_KEY ? "API key configurada" : "OPENAI_API_KEY ausente",
  };

  // 4. Resend (email) — só checa se a key está setada
  out.resend = {
    ok: !!process.env.RESEND_API_KEY,
    configurado: !!process.env.RESEND_API_KEY,
    mensagem: process.env.RESEND_API_KEY ? "API key configurada" : "RESEND_API_KEY ausente",
  };

  // 5. Job offline — última execução + último resultado
  out.job_offline = getOfflineJobStatus();
  out.job_gps_cleanup = getGpsCleanupStatus();
  out.job_leituras_cleanup = getLeiturasCleanupStatus();
  out.job_alertas_cleanup = getAlertasCleanupStatus();
  out.job_conversas_cleanup = getConversasCleanupStatus();

  return res.json(out);
});

// POST /admin/jobs/leituras-cleanup/run — dispara a limpeza de leituras
// na hora, em vez de esperar o ciclo de 24h. Respeita o dry-run da config
// (se "leituras.cleanup_dry_run" = "true", só conta sem apagar). Útil pra
// confirmar volume antes de soltar o DELETE em produção.
router.post("/jobs/leituras-cleanup/run", authRequired, masterAdminOnly, async (req, res) => {
  try {
    const resultado = await jobLimparLeituras();
    return res.json(resultado);
  } catch (err) {
    console.error("[admin] /jobs/leituras-cleanup/run:", err);
    return res.status(500).json({ error: "Erro ao executar limpeza", detalhe: err.message });
  }
});

// POST /admin/jobs/alertas-cleanup/run — Fase 9E. Mesmo padrão do leituras.
router.post("/jobs/alertas-cleanup/run", authRequired, masterAdminOnly, async (req, res) => {
  try {
    const resultado = await jobLimparAlertas();
    return res.json(resultado);
  } catch (err) {
    console.error("[admin] /jobs/alertas-cleanup/run:", err);
    return res.status(500).json({ error: "Erro ao executar limpeza", detalhe: err.message });
  }
});

// POST /admin/jobs/conversas-cleanup/run — Fase 9E. Mesmo padrão.
router.post("/jobs/conversas-cleanup/run", authRequired, masterAdminOnly, async (req, res) => {
  try {
    const resultado = await jobLimparConversas();
    return res.json(resultado);
  } catch (err) {
    console.error("[admin] /jobs/conversas-cleanup/run:", err);
    return res.status(500).json({ error: "Erro ao executar limpeza", detalhe: err.message });
  }
});

// ── Fase 8B: SLA configurável ─────────────────────────────────────────────

const PRIORIDADES_ORDEM = ["p1", "p2", "p3", "p4"];

// GET /admin/sla — retorna definições de SLA por prioridade (master admin)
router.get("/sla", authRequired, masterAdminOnly, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT prioridade, ttfr_min, ttr_min, atualizado_em
       FROM sla_definicoes
       ORDER BY CASE prioridade
         WHEN 'p1' THEN 0 WHEN 'p2' THEN 1
         WHEN 'p3' THEN 2 WHEN 'p4' THEN 3 ELSE 4 END`
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /sla:", err);
    return res.status(500).json({ error: "Erro ao buscar SLA" });
  }
});

// PATCH /admin/sla/:prioridade — atualiza TTFR e/ou TTR de uma prioridade
// Body: { ttfr_min?: number, ttr_min?: number }
router.patch("/sla/:prioridade", authRequired, masterAdminOnly, async (req, res) => {
  const { prioridade } = req.params;
  if (!PRIORIDADES_ORDEM.includes(prioridade)) {
    return res.status(400).json({ error: "Prioridade inválida" });
  }

  const { ttfr_min, ttr_min } = req.body || {};
  const ttfr = ttfr_min != null ? Number(ttfr_min) : null;
  const ttr  = ttr_min  != null ? Number(ttr_min)  : null;

  if (ttfr !== null && (!Number.isInteger(ttfr) || ttfr <= 0)) {
    return res.status(400).json({ error: "ttfr_min deve ser inteiro positivo" });
  }
  if (ttr !== null && (!Number.isInteger(ttr) || ttr <= 0)) {
    return res.status(400).json({ error: "ttr_min deve ser inteiro positivo" });
  }
  if (ttfr !== null && ttr !== null && ttfr >= ttr) {
    return res.status(400).json({ error: "ttfr_min deve ser menor que ttr_min" });
  }
  if (ttfr === null && ttr === null) {
    return res.status(400).json({ error: "Informe ao menos ttfr_min ou ttr_min" });
  }

  try {
    const sets = ["atualizado_em = NOW()", `atualizado_por = (SELECT id FROM usuarios WHERE id = ${req.user.id} LIMIT 1)`];
    const vals = [prioridade];
    if (ttfr !== null) { vals.push(ttfr); sets.push(`ttfr_min = $${vals.length}`); }
    if (ttr  !== null) { vals.push(ttr);  sets.push(`ttr_min  = $${vals.length}`); }

    const r = await pool.query(
      `UPDATE sla_definicoes SET ${sets.join(", ")}
       WHERE prioridade = $1
       RETURNING prioridade, ttfr_min, ttr_min, atualizado_em`,
      vals
    );
    if (!r.rows.length) return res.status(404).json({ error: "Prioridade não encontrada" });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[admin] PATCH /sla/:prioridade:", err);
    return res.status(500).json({ error: "Erro ao salvar SLA" });
  }
});

// ============================================================
// ORÇAMENTOS (Migration 029: unificados na tabela `orcamentos`)
// ============================================================
//
// Modelo:
// - ordens_servico.orcamento_necessario (boolean) e .orcamento_observacoes (texto)
//   são input do TÉCNICO no app — sinalização "preciso de orçamento" + observação.
// - Orçamento formal vive em `orcamentos` (FK opcional `os_id` aponta para a OS
//   que originou). Itens em `orcamento_linhas`.
//
// As rotas /admin/orcamentos/* (sem "avulsos") mantém o contrato antigo com
// :os_id na URL para o frontend continuar funcionando, mas operam no novo schema.

// Status mapping: o sistema antigo usava "pendente" — agora é "rascunho".
// Aceita o valor antigo no query string por compat, mapeando ao novo.
function _orcStatusIn(status) {
  if (status === "pendente") return "rascunho";
  return status;
}

// Garante que existe um registro em `orcamentos` para a OS (cria se não tiver).
// Retorna { id, criado } do orçamento.
// `exigirPedido: false` (peças no orçamento, fase B, 20/11/2026): cobrar as
// peças USADAS na visita é orçamento da O.S. mesmo quando o técnico não
// marcou "preciso de orçamento" — a peça já foi trocada, falta cobrar.
async function _garantirOrcamentoDaOs(osId, userId, { exigirPedido = true } = {}) {
  const existente = await pool.query(
    "SELECT id FROM orcamentos WHERE os_id = $1 ORDER BY id LIMIT 1",
    [osId]
  );
  if (existente.rows.length) return { id: existente.rows[0].id, criado: false };

  const osRow = await pool.query(
    "SELECT id, condominio_id, orcamento_necessario, equipamento_id FROM ordens_servico WHERE id = $1",
    [osId]
  );
  if (!osRow.rows.length) throw Object.assign(new Error("O.S. não encontrada"), { status: 404 });
  if (exigirPedido && !osRow.rows[0].orcamento_necessario) {
    throw Object.assign(new Error("Esta O.S. não tem orçamento solicitado"), { status: 400 });
  }

  // A bancada pode ter pedido primeiro, pela etiqueta da bomba. Nesse caso o
  // orçamento já existe solto: esta O.S. o ADOTA em vez de abrir um segundo
  // para o mesmo serviço. É o espelho da checagem em
  // `POST /equipamentos/:id/orcamento`.
  if (osRow.rows[0].equipamento_id) {
    const daBancada = await pool.query(
      `SELECT id FROM orcamentos
        WHERE equipamento_id = $1 AND os_id IS NULL AND status IN ('rascunho', 'enviado')
        ORDER BY criado_em DESC LIMIT 1`,
      [osRow.rows[0].equipamento_id]
    );
    if (daBancada.rows.length) {
      await pool.query(`UPDATE orcamentos SET os_id = $1 WHERE id = $2`,
        [osId, daBancada.rows[0].id]);
      return { id: daBancada.rows[0].id, criado: false };
    }
  }

  const numSeq = (await pool.query(
    "SELECT 'OR-' || LPAD(nextval('orcamento_numero_seq')::text, 6, '0') AS n"
  )).rows[0].n;

  // `equipamento_id` viaja junto (migration 072): sem ele, aprovar o orçamento
  // de uma O.S. de conserto de bomba não moveria nada na bancada.
  const ins = await pool.query(
    // `origem = 'os'` explícito: o DEFAULT da coluna é 'admin' (migration 036),
    // então todo orçamento criado por aqui nascia marcado como avulso. O
    // backfill da 036 acertou os antigos e os novos voltavam a errar.
    `INSERT INTO orcamentos (os_id, numero, condominio_id, equipamento_id, origem, status, criado_por)
     VALUES ($1, $2, $3, $4, 'os', 'rascunho', $5)
     RETURNING id`,
    [osId, numSeq, osRow.rows[0].condominio_id, osRow.rows[0].equipamento_id || null, userId || null]
  );
  return { id: ins.rows[0].id, criado: true };
}

// ════════════════════════════════════════════════════════════════════════
// PEÇAS DA O.S. NO ORÇAMENTO (fase B, 20/11/2026, migration 094)
// ════════════════════════════════════════════════════════════════════════
// O técnico registra em os_pecas a peça que USOU e a que FALTA orçar; as duas
// são cobradas por orçamento, em blocos separados no PDF. A linha criada
// guarda a origem (os_peca_id) e se é peça usada (peca_usada).
//
// ⚠️ A TRAVA É NÃO COBRAR A MESMA PEÇA DUAS VEZES: peça que já está numa
// linha de orçamento NÃO recusado não entra de novo (recusado libera; apagar
// a linha libera). Feito dentro de transação com FOR UPDATE nas peças, para
// dois cliques seguidos não criarem a linha duas vezes.
// Ver docs/modulos/pecas-no-orcamento.md.

// As peças de uma O.S., cada uma com o orçamento em que está (o não recusado
// mais recente; senão o recusado, para a tela dizer "recusada no OR-…").
async function _pecasDaOs(osId, db = pool) {
  const r = await db.query(
    `SELECT p.id, p.os_id, p.descricao, p.quantidade, p.observacao, p.situacao,
            x.orcamento_id, x.orcamento_numero, x.orcamento_status
       FROM os_pecas p
       LEFT JOIN LATERAL (
         SELECT o.id AS orcamento_id, o.numero AS orcamento_numero, o.status AS orcamento_status
           FROM orcamento_linhas l JOIN orcamentos o ON o.id = l.orcamento_id
          WHERE l.os_peca_id = p.id
          ORDER BY (o.status <> 'rejeitado') DESC, o.criado_em DESC, o.id DESC
          LIMIT 1
       ) x ON true
      WHERE p.os_id = $1
      ORDER BY p.id`,
    [osId]
  );
  return r.rows.map(p => ({ ...p, orcada: !!p.orcamento_id && p.orcamento_status !== "rejeitado" }));
}

// Cria as linhas das peças pedidas no orçamento. Lança { status, message } nas
// recusas. Devolve as linhas no formato de sempre (_LINHA_SELECT).
async function _trazerPecas(orcId, pecaIds) {
  const ids = [...new Set((pecaIds || []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
  if (!ids.length) throw Object.assign(new Error("Nenhuma peça escolhida"), { status: 400 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const o = (await client.query("SELECT o.id, o.os_id, (SELECT status FROM notas WHERE orcamento_id = o.id) AS nota_status FROM orcamentos o WHERE o.id = $1 FOR UPDATE OF o", [orcId])).rows[0];
    if (!o) throw Object.assign(new Error("Orçamento não encontrado"), { status: 404 });
    if (!o.os_id) throw Object.assign(new Error("Este orçamento não está ligado a uma O.S."), { status: 400 });
    if (o.nota_status === "emitida" || o.nota_status === "processando") {
      throw Object.assign(new Error("A nota deste orçamento já foi emitida: não dá para trazer peças."), { status: 409 });
    }
    const pecas = (await client.query(
      "SELECT id, descricao, quantidade, observacao, situacao FROM os_pecas WHERE id = ANY($1::int[]) AND os_id = $2 ORDER BY id FOR UPDATE",
      [ids, o.os_id]
    )).rows;
    if (pecas.length !== ids.length) throw Object.assign(new Error("Alguma peça não é da O.S. deste orçamento."), { status: 400 });
    const ja = (await client.query(
      `SELECT l.os_peca_id, o2.numero FROM orcamento_linhas l JOIN orcamentos o2 ON o2.id = l.orcamento_id
        WHERE l.os_peca_id = ANY($1::int[]) AND o2.status <> 'rejeitado'`,
      [ids]
    )).rows;
    if (ja.length) {
      const lista = [...new Set(ja.map(x => x.numero || "outro orçamento"))].join(", ");
      throw Object.assign(new Error(`${ja.length === 1 ? "Uma peça já está" : ja.length + " peças já estão"} em ${lista}. Recuse aquele orçamento ou apague a linha de lá para trazer de novo.`), { status: 409 });
    }
    // Produto lembrado e preço: o mesmo da busca do editor (fase A). Sem
    // lembrado, a linha vem sem produto e a pessoa escolhe na lista.
    const novos = [];
    for (const p of pecas) {
      const lemb = await omieCatalogo.lembradoPara(p.descricao).catch(() => null);
      let valor = null;
      if (lemb) {
        const h = (await omieCatalogo.historico([lemb.codigo_produto], orcId).catch(() => new Map())).get(lemb.codigo_produto);
        valor = h && h.valor != null ? h.valor : (lemb.valor_unitario != null ? Math.round(lemb.valor_unitario * 100) / 100 : null);
      }
      const ins = await client.query(
        `INSERT INTO orcamento_linhas
           (orcamento_id, descricao, ficha_tecnica, quantidade, valor_unitario, natureza, omie_produto_codigo, os_peca_id, peca_usada)
         VALUES ($1, $2, $3, $4, $5, 'peca', $6, $7, $8) RETURNING id`,
        [orcId, String(p.descricao).slice(0, 500), p.observacao || null, p.quantidade || 1, valor,
         lemb ? lemb.codigo_produto : null, p.id, p.situacao === "usada"]
      );
      novos.push(ins.rows[0].id);
    }
    await client.query("COMMIT");
    return (await pool.query(_LINHA_SELECT + " WHERE l.id = ANY($1::int[]) ORDER BY l.id", [novos])).rows;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// As peças MARCADAS (usada / a orçar) e ainda livres de uma O.S.
async function _trazerPecasMarcadas(orcId, osId) {
  const livres = (await _pecasDaOs(osId)).filter(p => p.situacao && !p.orcada).map(p => p.id);
  return livres.length ? _trazerPecas(orcId, livres) : [];
}

// GET /admin/orcamentos/avulsos/:id/pecas-da-os — o bloco "Peças da O.S." do
// editor: a O.S. ligada e as peças dela, com a situação e onde já foram orçadas.
router.get("/orcamentos/avulsos/:id/pecas-da-os", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const o = (await pool.query("SELECT os_id FROM orcamentos WHERE id = $1", [id])).rows[0];
    if (!o) return res.status(404).json({ error: "Orçamento não encontrado" });
    if (!o.os_id) return res.json({ os: null, pecas: [] });
    const os = (await pool.query(
      `SELECT os.id, os.numero, os.chegada_em, os.finalizada_em, t.nome AS tecnico_nome
         FROM ordens_servico os LEFT JOIN tecnicos t ON t.id = os.tecnico_id WHERE os.id = $1`,
      [o.os_id]
    )).rows[0] || null;
    return res.json({ os, pecas: await _pecasDaOs(o.os_id) });
  } catch (err) {
    console.error("[admin] GET /orcamentos/avulsos/:id/pecas-da-os:", err);
    return res.status(500).json({ error: "Erro ao buscar as peças da O.S." });
  }
});

// POST /admin/orcamentos/avulsos/:id/linhas/da-os  { pecas: [ids] }
router.post("/orcamentos/avulsos/:id/linhas/da-os", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    return res.status(201).json({ linhas: await _trazerPecas(id, (req.body || {}).pecas) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[admin] POST /orcamentos/avulsos/:id/linhas/da-os:", err);
    return res.status(500).json({ error: "Erro ao trazer as peças da O.S." });
  }
});

// POST /admin/orcamentos/da-os/:os_id/cobrar-usadas — "Cobrar as peças usadas"
// da página da O.S.: garante o orçamento da O.S. (mesmo sem pedido do técnico)
// e traz as peças USADAS ainda não orçadas. Orçamento da O.S. que já saiu do
// rascunho não recebe linha nova (409): o cliente já viu aquele documento.
router.post("/orcamentos/da-os/:os_id/cobrar-usadas", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });
  try {
    const livres = (await _pecasDaOs(osId)).filter(p => p.situacao === "usada" && !p.orcada);
    if (!livres.length) return res.status(400).json({ error: "Nenhuma peça usada sem cobrança nesta O.S." });
    const atual = (await pool.query("SELECT id, numero, status FROM orcamentos WHERE os_id = $1 ORDER BY id LIMIT 1", [osId])).rows[0];
    if (atual && atual.status !== "rascunho") {
      return res.status(409).json({
        error: `O orçamento desta O.S. (${atual.numero || "sem número"}) já foi ${atual.status === "aprovado" ? "aprovado" : atual.status === "rejeitado" ? "recusado" : "enviado"}. Crie um orçamento novo, ligue à O.S. e traga as peças por ele.`,
        orcamento_id: atual.id,
      });
    }
    const { id: orcId, criado } = await _garantirOrcamentoDaOs(osId, req.user.id, { exigirPedido: false });
    const linhas = await _trazerPecas(orcId, livres.map(p => p.id));
    return res.status(201).json({ orcamento_id: orcId, criado, linhas });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[admin] POST /orcamentos/da-os/:os_id/cobrar-usadas:", err);
    return res.status(500).json({ error: "Erro ao cobrar as peças usadas" });
  }
});

// GET /admin/orcamentos/pecas-sem-cobranca — a fila do Hoje (fase C,
// 20/11/2026): as O.S. com peça USADA na visita que não está em nenhum
// orçamento não recusado. É dinheiro esquecido. A regra de "livre" é a mesma
// da trava acima (recusado libera; apagar a linha libera). Uma linha por O.S.
router.get("/orcamentos/pecas-sem-cobranca", authRequired, gestaoOnly, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT os.id AS os_id, os.numero, os.condominio_id,
              COALESCE(c.nome_fantasia, c.nome) AS condominio_nome,
              t.nome AS tecnico_nome, os.chegada_em, os.finalizada_em,
              COUNT(p.id)::int AS pecas,
              (ARRAY_AGG(p.descricao ORDER BY p.id))[1:3] AS descricoes
         FROM os_pecas p
         JOIN ordens_servico os ON os.id = p.os_id
         LEFT JOIN condominios c ON c.id = os.condominio_id
         LEFT JOIN tecnicos t ON t.id = os.tecnico_id
        WHERE p.situacao = 'usada'
          AND NOT EXISTS (
            SELECT 1 FROM orcamento_linhas l JOIN orcamentos o ON o.id = l.orcamento_id
             WHERE l.os_peca_id = p.id AND o.status <> 'rejeitado')
        GROUP BY os.id, c.id, t.id
        ORDER BY COALESCE(os.finalizada_em, os.chegada_em, os.criado_em)`
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /orcamentos/pecas-sem-cobranca:", err);
    return res.status(500).json({ error: "Erro ao buscar as peças usadas sem cobrança" });
  }
});

// Helpers de status: rascunho|enviado|aprovado|rejeitado (não há mais "pendente").
const ORC_STATUS_VALIDOS = ["rascunho", "enviado", "aprovado", "rejeitado"];

// ⚠️ PAGINADAS, NÃO CORTADAS (20/11/2026). As duas listas de orçamento
// tinham LIMIT fixo (300 documentos, 200 pedidos): acima disso os mais
// antigos sumiam da tela como se tivessem sido apagados — o defeito que a
// lista de O.S. teve até 13/11/2026. Agora quem chama pede a página
// (limit/offset) e o total vem no header X-Total-Count. SEM PARÂMETRO a
// resposta é a de antes (os mesmos 300/200 mais recentes), para não mudar
// quem já chamava assim (testes, ficha do condomínio, Hoje).
function _orcPagina(req, padrao) {
  const limit  = Math.min(Math.max(parseInt(req.query.limit, 10) || padrao, 1), 500);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  return { limit, offset };
}

// GET /admin/orcamentos?status=&condominio_id=&data_ini=&data_fim=&limit=&offset=
// Os PEDIDOS dos técnicos: O.S. com orcamento_necessario (com ou sem
// orçamento criado) + pedidos da bancada. São duas consultas, e cada uma
// pagina por conta própria com o MESMO limit/offset: os totais saem
// separados em X-Total-Count-OS e X-Total-Count-Bancada (e somados em
// X-Total-Count). Quem quer tudo segue até offset >= o maior dos dois.
router.get("/orcamentos", authRequired, gestaoOnly, async (req, res) => {
  const { limit, offset } = _orcPagina(req, 200);
  const { status: rawStatus, condominio_id, data_ini, data_fim } = req.query;
  const status = _orcStatusIn(rawStatus);

  // Só o pedido do técnico é obrigatório aqui. O orçamento em si pode ainda
  // não existir: era um INNER JOIN com `orcamentos`, então a O.S. marcada como
  // "precisa de orçamento" ficava invisível justamente enquanto ninguém tinha
  // criado o orçamento — que é o estado que esta aba precisa mostrar.
  const where = ["os.orcamento_necessario = TRUE"];
  const vals  = [];

  if (status && ORC_STATUS_VALIDOS.includes(status)) {
    vals.push(status);
    where.push(`o.status = $${vals.length}`);
  }
  if (condominio_id) {
    vals.push(Number(condominio_id));
    where.push(`os.condominio_id = $${vals.length}`);
  }
  if (data_ini) {
    vals.push(data_ini);
    where.push(`os.finalizada_em >= $${vals.length}::date`);
  }
  if (data_fim) {
    vals.push(data_fim);
    where.push(`os.finalizada_em < ($${vals.length}::date + interval '1 day')`);
  }

  try {
    const r = await pool.query(
      `SELECT
         COUNT(*) OVER()::int AS _total,
         os.id,
         os.numero,
         os.condominio_id,
         -- Fantasia na tela, razao social junto — mesmo contrato do PDF e da
         -- rota /orcamentos/avulsos. Esta rota alimenta a aba de pedidos, que
         -- agrupa por condominio_id: se cada uma das duas consultas escolhesse
         -- um nome, o mesmo condominio apareceria com rotulo diferente
         -- conforme a origem da linha.
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.nome              AS condominio_razao_social,
         os.tecnico_id,
         t.nome              AS tecnico_nome,
         os.chamado_id,
         os.finalizada_em,
         os.criado_em,
         os.orcamento_necessario,
         os.orcamento_observacoes,
         -- Mandado ao operador para aprofundar (116).
         os.orcamento_revisao_pedida_em, os.orcamento_revisao_motivo,
         os.orcamento_revisao_resposta,  os.orcamento_revisao_feita_em,
         urf.nome            AS orcamento_revisao_feita_por_nome,
         o.id                AS orcamento_id,
         o.valor             AS orcamento_valor,
         o.status            AS orcamento_status,
         o.valido_ate        AS orcamento_valido_ate,
         o.aprovado_em       AS orcamento_aprovado_em,
         o.motivo_rejeicao   AS orcamento_motivo_rejeicao,
         o.numero            AS orcamento_numero,
         o.constatacao       AS orcamento_constatacao,
         o.forma_pagamento   AS orcamento_forma_pagamento,
         o.prazo_entrega     AS orcamento_prazo_entrega,
         o.garantia          AS orcamento_garantia,
         o.disponibilidade   AS orcamento_disponibilidade,
         ua.nome             AS aprovado_por_nome,
         os.servico_realizado,
         os.tipos_servico
       FROM ordens_servico os
       LEFT JOIN orcamentos o  ON o.os_id = os.id
       LEFT JOIN condominios c ON c.id = os.condominio_id
       LEFT JOIN tecnicos t    ON t.id = os.tecnico_id
       LEFT JOIN usuarios ua   ON ua.id = o.aprovado_por
       LEFT JOIN usuarios urf  ON urf.id = os.orcamento_revisao_feita_por
       WHERE ${where.join(" AND ")}
       ORDER BY
         CASE WHEN o.id IS NULL THEN 0
              WHEN o.status = 'rascunho' THEN 1
              ELSE 2 END,
         os.finalizada_em DESC NULLS LAST,
         -- desempate estável: sem ele a mesma linha pode cair em duas páginas
         os.id DESC, o.id DESC NULLS LAST
       LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
      [...vals, limit, offset]
    );
    let totalOS = r.rows.length ? r.rows[0]._total : null;
    if (totalOS == null) {
      // Página vazia (offset além do fim): o total ainda precisa ser dito.
      const c = await pool.query(
        `SELECT count(*)::int AS n
           FROM ordens_servico os
           LEFT JOIN orcamentos o ON o.os_id = os.id
          WHERE ${where.join(" AND ")}`,
        vals
      );
      totalOS = c.rows[0].n;
    }

    // Orçamentos pedidos na bancada (origem 'bancada', migration 071). Também
    // foram solicitados por um técnico — só que sem O.S. por trás, então não
    // cabem na query acima, que é ancorada em `ordens_servico`.
    //
    // Duas consultas e concatenação em JS, e não um UNION: as 28 colunas do
    // SELECT acima teriam de ser espelhadas com NULLs, e qualquer campo novo
    // passaria a exigir manutenção nos dois lados.
    const valsB = [];
    // `os_id IS NULL`: quando o pedido da bancada é adotado por uma O.S., ele
    // passa a aparecer pela linha da O.S. — sem isto sairia duas vezes na aba.
    const whereB = ["o.origem = 'bancada'", "o.os_id IS NULL"];
    if (status && ORC_STATUS_VALIDOS.includes(status)) {
      valsB.push(status);
      whereB.push(`o.status = $${valsB.length}`);
    }
    if (condominio_id) {
      valsB.push(Number(condominio_id));
      whereB.push(`o.condominio_id = $${valsB.length}`);
    }
    if (data_ini) { valsB.push(data_ini); whereB.push(`o.criado_em >= $${valsB.length}::date`); }
    if (data_fim) { valsB.push(data_fim); whereB.push(`o.criado_em < ($${valsB.length}::date + interval '1 day')`); }

    const rb = await pool.query(
      `SELECT
         COUNT(*) OVER()::int AS _total,
         NULL::int           AS id,
         o.numero,
         o.condominio_id,
         -- Mesmo COALESCE da consulta de cima: os dois SELECTs desta rota sao
         -- concatenados em JS (r.rows + rb.rows) e caem na MESMA lista, entao
         -- precisam nomear o condominio do mesmo jeito.
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.nome              AS condominio_razao_social,
         NULL::int           AS tecnico_id,
         uc.nome             AS tecnico_nome,
         NULL::int           AS chamado_id,
         NULL::timestamptz   AS finalizada_em,
         o.criado_em,
         TRUE                AS orcamento_necessario,
         o.constatacao       AS orcamento_observacoes,
         o.id                AS orcamento_id,
         COALESCE(o.valor, SUM(l.quantidade * l.valor_unitario)) AS orcamento_valor,
         o.status            AS orcamento_status,
         o.valido_ate        AS orcamento_valido_ate,
         o.aprovado_em       AS orcamento_aprovado_em,
         o.motivo_rejeicao   AS orcamento_motivo_rejeicao,
         o.numero            AS orcamento_numero,
         o.constatacao       AS orcamento_constatacao,
         o.forma_pagamento   AS orcamento_forma_pagamento,
         o.prazo_entrega     AS orcamento_prazo_entrega,
         o.garantia          AS orcamento_garantia,
         o.disponibilidade   AS orcamento_disponibilidade,
         ua.nome             AS aprovado_por_nome,
         NULL::varchar       AS servico_realizado,
         NULL::text[]        AS tipos_servico,
         'bancada'           AS fonte,
         e.codigo            AS equipamento_codigo,
         e.apelido           AS equipamento_apelido
       FROM orcamentos o
       LEFT JOIN condominios c       ON c.id = o.condominio_id
       LEFT JOIN usuarios uc         ON uc.id = o.criado_por
       LEFT JOIN usuarios ua         ON ua.id = o.aprovado_por
       LEFT JOIN equipamentos e      ON e.id = o.equipamento_id
       LEFT JOIN orcamento_linhas l  ON l.orcamento_id = o.id
       WHERE ${whereB.join(" AND ")}
       -- c.nome_fantasia entra aqui porque passou a ser LIDA no SELECT: sem
       -- ela o Postgres recusa a query inteira com 42803 (coluna fora do
       -- GROUP BY). Nao ha agregacao sobre condominios — o unico SUM e o dos
       -- itens —, entao a linha por orcamento continua a mesma.
       GROUP BY o.id, c.nome, c.nome_fantasia, uc.nome, ua.nome, e.codigo, e.apelido
       ORDER BY o.criado_em DESC, o.id DESC
       LIMIT $${valsB.length + 1} OFFSET $${valsB.length + 2}`,
      [...valsB, limit, offset]
    );
    let totalB = rb.rows.length ? rb.rows[0]._total : null;
    if (totalB == null) {
      const c = await pool.query(
        `SELECT count(*)::int AS n FROM orcamentos o WHERE ${whereB.join(" AND ")}`,
        valsB
      );
      totalB = c.rows[0].n;
    }

    // Sem orçamento ainda vem primeiro (é o que a aba existe para cobrar),
    // depois rascunho, depois o resto — mesma regra do ORDER BY acima.
    const peso = (x) => (!x.orcamento_id ? 0 : x.orcamento_status === "rascunho" ? 1 : 2);
    const tira = ({ _total, ...x }) => x;
    const linhas = [...r.rows.map(x => ({ ...tira(x), fonte: "os" })), ...rb.rows.map(tira)]
      .sort((a, b) => peso(a) - peso(b) ||
        new Date(b.finalizada_em || b.criado_em) - new Date(a.finalizada_em || a.criado_em));

    res.set("X-Total-Count-OS", String(totalOS));
    res.set("X-Total-Count-Bancada", String(totalB));
    res.set("X-Total-Count", String(totalOS + totalB));
    return res.json(linhas);
  } catch (err) {
    console.error("[admin] GET /orcamentos:", err);
    return res.status(500).json({ error: "Erro ao buscar orçamentos" });
  }
});

// PATCH /admin/orcamentos/:os_id — aprovar, rejeitar ou salvar valor
// (mantém :os_id na URL por compat; resolve internamente para orcamentos.id)
router.patch("/orcamentos/:os_id", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) {
    return res.status(400).json({ error: "os_id inválido" });
  }

  const {
    acao, valor, valido_ate, motivo_rejeicao,
    numero, constatacao, forma_pagamento, prazo_entrega, garantia, disponibilidade,
  } = req.body || {};

  if (!["aprovar","rejeitar","salvar"].includes(acao)) {
    return res.status(400).json({ error: "acao inválida (aprovar | rejeitar | salvar)" });
  }

  try {
    const { id: orcId, criado } = await _garantirOrcamentoDaOs(osId, req.user.id);
    // "Fazer orçamento" de um pedido: as peças da O.S. já marcadas (usadas e
    // a orçar) entram sozinhas (peças no orçamento, fase B). As sem marcação
    // ficam no bloco "Peças da O.S." do editor, para alguém marcar.
    if (criado) await _trazerPecasMarcadas(orcId, osId).catch(e => console.error("[admin] trazer peças da O.S.:", e.message));

    let sets = [], vals = [orcId];

    if (acao === "aprovar") {
      sets = [
        "status = 'aprovado'",
        "aprovado_em = NOW()",
        `aprovado_por = ${req.user.id}`,
        "motivo_rejeicao = NULL",
      ];
      if (valor != null) {
        const v = Number(valor);
        if (isNaN(v) || v < 0) return res.status(400).json({ error: "valor inválido" });
        vals.push(v); sets.push(`valor = $${vals.length}`);
      }
      if (valido_ate) {
        vals.push(valido_ate); sets.push(`valido_ate = $${vals.length}::date`);
      }
    } else if (acao === "rejeitar") {
      sets = ["status = 'rejeitado'", "aprovado_em = NULL"];
      if (motivo_rejeicao) {
        const m = String(motivo_rejeicao).slice(0, 1000);
        vals.push(m); sets.push(`motivo_rejeicao = $${vals.length}`);
      }
    } else {
      // salvar: apenas valor/validade/campos sem mudar status
      if (valor != null) {
        const v = Number(valor);
        if (isNaN(v) || v < 0) return res.status(400).json({ error: "valor inválido" });
        vals.push(v); sets.push(`valor = $${vals.length}`);
      }
      if (valido_ate !== undefined) {
        vals.push(valido_ate || null);
        sets.push(`valido_ate = $${vals.length}::date`);
        sets.push(_DESARQUIVA(vals.length));
      }
    }

    // Campos do orçamento formal (aplicados em qualquer acao)
    if (numero !== undefined) {
      vals.push(String(numero || "").slice(0, 30) || null);
      sets.push(`numero = $${vals.length}`);
    }
    if (constatacao !== undefined) {
      vals.push(String(constatacao || "").slice(0, 1000) || null);
      sets.push(`constatacao = $${vals.length}`);
    }
    if (forma_pagamento !== undefined) {
      vals.push(String(forma_pagamento || "").slice(0, 255) || null);
      sets.push(`forma_pagamento = $${vals.length}`);
    }
    if (prazo_entrega !== undefined) {
      vals.push(String(prazo_entrega || "").slice(0, 100) || null);
      sets.push(`prazo_entrega = $${vals.length}`);
    }
    if (garantia !== undefined) {
      vals.push(String(garantia || "").slice(0, 100) || null);
      sets.push(`garantia = $${vals.length}`);
    }
    if (disponibilidade !== undefined) {
      vals.push(String(disponibilidade || "").slice(0, 100) || null);
      sets.push(`disponibilidade = $${vals.length}`);
    }

    if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });

    const r = await pool.query(
      `UPDATE orcamentos SET ${sets.join(", ")}
       WHERE id = $1
       RETURNING id              AS orcamento_id,
                 numero          AS orcamento_numero,
                 status          AS orcamento_status,
                 valor           AS orcamento_valor,
                 valido_ate      AS orcamento_valido_ate,
                 aprovado_em     AS orcamento_aprovado_em,
                 motivo_rejeicao AS orcamento_motivo_rejeicao,
                 constatacao     AS orcamento_constatacao,
                 forma_pagamento AS orcamento_forma_pagamento,
                 prazo_entrega   AS orcamento_prazo_entrega,
                 garantia        AS orcamento_garantia,
                 disponibilidade AS orcamento_disponibilidade`,
      vals
    );

    // Mesmo reflexo do orçamento avulso: se esta O.S. tem equipamento
    // vinculado, aprovar/rejeitar aqui move a bomba na bancada. Sem isto, o
    // caminho "orçamento nasceu de O.S." ficaria mudo para a oficina.
    if (acao === "aprovar" || acao === "rejeitar") {
      refletirStatusOrcamento(orcId, acao === "aprovar" ? "aprovado" : "rejeitado", req.user);
    }

    return res.json(r.rows[0]);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[admin] PATCH /orcamentos/:os_id:", err);
    return res.status(500).json({ error: "Erro ao atualizar orçamento" });
  }
});

// DELETE /admin/orcamentos/:os_id — APAGA O PEDIDO DO TÉCNICO, não só o papel.
//
// ⚠️ A LINHA DA ABA É A O.S., NÃO O ORÇAMENTO (03/09/2026). `GET /orcamentos`
// lista `ordens_servico` com `orcamento_necessario = TRUE` e faz LEFT JOIN em
// `orcamentos` — quem sustenta a linha na tela é a flag que o técnico marcou.
// Até aqui o único "excluir" do módulo era o do avulso, que apaga o DOCUMENTO:
// a flag continuava ligada e a linha voltava no F5, agora como SOLICITADO.
// O relato foi exatamente esse — "não consigo apagar ele nem a pau" — num
// pedido repetido, cujo orçamento já tinha sido enviado por fora.
//
// Uma statement só (CTE), porque as duas metades não podem se separar: pedido
// desligado com orçamento vivo some da aba e sobra na lista de avulsos;
// orçamento apagado com pedido ligado é o bug que esta rota fecha.
//
// ⚠️ SÓ APAGA ORÇAMENTO COM `os_id`. O avulso enviado por fora não tem vínculo
// com a O.S. e não é alcançado aqui — apagar junto o documento que o cliente
// já recebeu seria destruir histórico para limpar uma fila.
//
// A observação do técnico FICA. Ela não aparece em lugar nenhum com a flag
// desligada, e sobrevive para o caso de alguém religar o pedido na ficha da O.S.
router.delete("/orcamentos/:os_id", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) {
    return res.status(400).json({ error: "os_id inválido" });
  }
  try {
    const r = await pool.query(
      `WITH del AS (
         DELETE FROM orcamentos WHERE os_id = $1 RETURNING id
       )
       UPDATE ordens_servico
          SET orcamento_necessario = FALSE
        WHERE id = $1
       RETURNING id, (SELECT count(*)::int FROM del) AS orcamentos_apagados`,
      [osId]
    );
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    return res.json({ ok: true, orcamentos_apagados: r.rows[0].orcamentos_apagados });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/:os_id:", err);
    return res.status(500).json({ error: "Erro ao excluir o pedido" });
  }
});

// POST   /admin/orcamentos/:os_id/aprofundar — manda o pedido do técnico ao
//        operador para aprofundar. Body { motivo }.
// DELETE /admin/orcamentos/:os_id/aprofundar — desiste.
//
// Migration 116 (30/11/2026). O técnico às vezes escreve "trocar bomba" e
// mais nada; o operador liga para ele ou para o prédio e devolve o que apurou
// pela tela de Orçamentos dele (PUT /operador/orcamentos/aprofundar/:os_id).
// Só pedido de O.S. — o da bancada não tem O.S. por trás e quem pediu está
// na oficina.
const APROFUNDAR_MOTIVO_MAX = 500;
router.post("/orcamentos/:os_id/aprofundar", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });
  const motivo = String(req.body?.motivo || "").trim();
  if (motivo.length < 5) return res.status(400).json({ error: "Escreva o que o operador precisa descobrir." });
  if (motivo.length > APROFUNDAR_MOTIVO_MAX) {
    return res.status(400).json({ error: `Texto muito longo (máx. ${APROFUNDAR_MOTIVO_MAX}).` });
  }
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET orcamento_revisao_pedida_em  = NOW(),
              orcamento_revisao_motivo     = $1,
              orcamento_revisao_pedida_por = $2
        WHERE id = $3 AND orcamento_necessario = TRUE
        RETURNING id, orcamento_revisao_pedida_em, orcamento_revisao_motivo`,
      [motivo, req.user.id || null, osId]
    );
    if (!r.rows.length) {
      const existe = await pool.query("SELECT 1 FROM ordens_servico WHERE id = $1", [osId]);
      return existe.rows.length
        ? res.status(400).json({ error: "O técnico não pediu orçamento nesta O.S." })
        : res.status(404).json({ error: "O.S. não encontrada" });
    }
    console.log(`[admin] OS#${osId}: pedido de orçamento mandado ao operador por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[admin] POST /orcamentos/:os_id/aprofundar:", err);
    return res.status(500).json({ error: "Erro ao mandar ao operador" });
  }
});

router.delete("/orcamentos/:os_id/aprofundar", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET orcamento_revisao_pedida_em = NULL,
              orcamento_revisao_motivo = NULL,
              orcamento_revisao_pedida_por = NULL
        WHERE id = $1 RETURNING id`,
      [osId]
    );
    if (!r.rows.length) return res.status(404).json({ error: "O.S. não encontrada" });
    return res.json({ id: osId, orcamento_revisao_pedida_em: null });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/:os_id/aprofundar:", err);
    return res.status(500).json({ error: "Erro ao cancelar" });
  }
});

// POST   /admin/orcamentos/avulsos/:id/devolver-operador — devolve ao operador
//        o pedido que ELE fez (origem 'operador'), pedindo mais informação.
//        Body { motivo }.
// DELETE /admin/orcamentos/avulsos/:id/devolver-operador — desiste.
//
// Migration 122 (09/12/2026). Irmã do /aprofundar acima, para o pedido que
// não tem O.S. por trás: as colunas moram no próprio orçamento. Só enquanto
// é rascunho — depois de enviado ao cliente, a conversa é outra.
router.post("/orcamentos/avulsos/:id/devolver-operador", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const motivo = String(req.body?.motivo || "").trim();
  if (motivo.length < 5) return res.status(400).json({ error: "Escreva o que o operador precisa informar." });
  if (motivo.length > APROFUNDAR_MOTIVO_MAX) {
    return res.status(400).json({ error: `Texto muito longo (máx. ${APROFUNDAR_MOTIVO_MAX}).` });
  }
  try {
    const r = await pool.query(
      `UPDATE orcamentos
          SET revisao_pedida_em  = NOW(),
              revisao_motivo     = $1,
              revisao_pedida_por = $2
        WHERE id = $3 AND origem = 'operador' AND status = 'rascunho'
        RETURNING id, revisao_pedida_em, revisao_motivo`,
      [motivo, req.user.id || null, id]
    );
    if (!r.rows.length) {
      const existe = await pool.query("SELECT origem, status FROM orcamentos WHERE id = $1", [id]);
      if (!existe.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
      return res.status(400).json({
        error: existe.rows[0].origem !== "operador"
          ? "Este orçamento não foi pedido pelo operador."
          : "Só dá para devolver enquanto o orçamento não foi enviado ao cliente.",
      });
    }
    console.log(`[admin] orçamento #${id} devolvido ao operador por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/devolver-operador:", err);
    return res.status(500).json({ error: "Erro ao devolver ao operador" });
  }
});

router.delete("/orcamentos/avulsos/:id/devolver-operador", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `UPDATE orcamentos
          SET revisao_pedida_em = NULL,
              revisao_motivo = NULL,
              revisao_pedida_por = NULL
        WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
    return res.json({ id, revisao_pedida_em: null });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/avulsos/:id/devolver-operador:", err);
    return res.status(500).json({ error: "Erro ao cancelar" });
  }
});

// ── Itens do orçamento (mantém :os_id na URL; opera em orcamento_linhas) ──────

// GET /admin/orcamentos/:os_id/itens
router.get("/orcamentos/:os_id/itens", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });
  try {
    const r = await pool.query(
      `SELECT l.id, l.descricao, l.ficha_tecnica, l.quantidade, l.valor_unitario
       FROM orcamento_linhas l
       JOIN orcamentos o ON o.id = l.orcamento_id
       WHERE o.os_id = $1
       ORDER BY l.id ASC`,
      [osId]
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /orcamentos/:os_id/itens:", err);
    return res.status(500).json({ error: "Erro ao buscar itens" });
  }
});

// POST /admin/orcamentos/:os_id/itens
router.post("/orcamentos/:os_id/itens", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });

  const { descricao, ficha_tecnica, quantidade, valor_unitario } = req.body || {};
  if (!descricao || !String(descricao).trim()) return res.status(400).json({ error: "descricao obrigatória" });

  const qtd = Number(quantidade) || 1;
  const vu  = (valor_unitario === "" || valor_unitario == null) ? null : Number(valor_unitario);
  if (qtd <= 0)  return res.status(400).json({ error: "quantidade inválida" });
  if (vu != null && (isNaN(vu) || vu < 0)) return res.status(400).json({ error: "valor_unitario inválido" });

  try {
    const { id: orcId } = await _garantirOrcamentoDaOs(osId, req.user.id);
    const r = await pool.query(
      `INSERT INTO orcamento_linhas (orcamento_id, descricao, ficha_tecnica, quantidade, valor_unitario)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, descricao, ficha_tecnica, quantidade, valor_unitario`,
      [orcId, String(descricao).trim(), ficha_tecnica ? String(ficha_tecnica).trim() : null, qtd, vu]
    );
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[admin] POST /orcamentos/:os_id/itens:", err);
    return res.status(500).json({ error: "Erro ao criar item" });
  }
});

// PATCH /admin/orcamentos/itens/:item_id
router.patch("/orcamentos/itens/:item_id", authRequired, gestaoOnly, async (req, res) => {
  const itemId = Number(req.params.item_id);
  if (!Number.isInteger(itemId) || itemId <= 0) return res.status(400).json({ error: "item_id inválido" });

  const { descricao, ficha_tecnica, quantidade, valor_unitario } = req.body || {};
  const sets = []; const vals = [itemId];

  if (descricao !== undefined) {
    if (!String(descricao).trim()) return res.status(400).json({ error: "descricao não pode ser vazia" });
    vals.push(String(descricao).trim()); sets.push(`descricao = $${vals.length}`);
  }
  if (ficha_tecnica !== undefined) {
    vals.push(ficha_tecnica ? String(ficha_tecnica).trim() : null);
    sets.push(`ficha_tecnica = $${vals.length}`);
  }
  if (quantidade !== undefined) {
    const q = Number(quantidade);
    if (q <= 0) return res.status(400).json({ error: "quantidade inválida" });
    vals.push(q); sets.push(`quantidade = $${vals.length}`);
  }
  if (valor_unitario !== undefined) {
    if (valor_unitario === "" || valor_unitario === null) {
      vals.push(null); sets.push(`valor_unitario = $${vals.length}`);
    } else {
      const v = Number(valor_unitario);
      if (isNaN(v) || v < 0) return res.status(400).json({ error: "valor_unitario inválido" });
      vals.push(v); sets.push(`valor_unitario = $${vals.length}`);
    }
  }

  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });

  try {
    const r = await pool.query(
      `UPDATE orcamento_linhas SET ${sets.join(", ")} WHERE id = $1
       RETURNING id, descricao, ficha_tecnica, quantidade, valor_unitario`,
      vals
    );
    if (!r.rows.length) return res.status(404).json({ error: "Item não encontrado" });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[admin] PATCH /orcamentos/itens/:item_id:", err);
    return res.status(500).json({ error: "Erro ao atualizar item" });
  }
});

// DELETE /admin/orcamentos/itens/:item_id
router.delete("/orcamentos/itens/:item_id", authRequired, gestaoOnly, async (req, res) => {
  const itemId = Number(req.params.item_id);
  if (!Number.isInteger(itemId) || itemId <= 0) return res.status(400).json({ error: "item_id inválido" });
  try {
    await pool.query("DELETE FROM orcamento_linhas WHERE id = $1", [itemId]);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/itens/:item_id:", err);
    return res.status(500).json({ error: "Erro ao remover item" });
  }
});

// GET /admin/orcamentos/:os_id/pdf — resolve o orcamento.id da OS e gera PDF
router.get("/orcamentos/:os_id/pdf", authRequired, gestaoOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "os_id inválido" });
  try {
    const { id: orcId } = await _garantirOrcamentoDaOs(osId, req.user.id);
    const { fpath } = await gerarPdfAvulso(orcId);
    const fs = require("fs");
    if (!fs.existsSync(fpath)) return res.status(500).json({ error: "PDF não gerado" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="orcamento-${osId}.pdf"`);
    fs.createReadStream(fpath).pipe(res);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[admin] GET /orcamentos/:os_id/pdf:", err);
    return res.status(500).json({ error: err.message || "Erro ao gerar PDF" });
  }
});

// ── Orçamentos avulsos (criados direto no admin) ──────────────────────────────

// GET /admin/orcamentos/avulsos — lista
// GET /admin/orcamentos/avulsos?limit=&offset= — TODOS os orçamentos, de
// qualquer origem. Paginada (ver _orcPagina); total em X-Total-Count.
router.get("/orcamentos/avulsos", authRequired, gestaoOnly, async (req, res) => {
  const { limit, offset } = _orcPagina(req, 300);
  try {
    const r = await pool.query(
      `SELECT COUNT(*) OVER()::int AS _total,
              o.id, o.numero, o.status, o.valido_ate, o.data_documento, o.criado_em, o.origem, o.tipo,
              o.os_id, os.numero AS os_numero,
              -- ⚠️ O PEDIDO DO TÉCNICO VIAJA JUNTO (02/09/2026). Quando o
              -- orçamento nasceu de uma O.S., o modal mostra no trilho o que o
              -- técnico escreveu — é o material de consulta de quem está
              -- montando o documento, e antes só existia na outra aba. Vem
              -- desta rota porque ela já faz o LEFT JOIN com ordens_servico;
              -- buscar à parte seria uma request por abertura de modal.
              os.orcamento_observacoes,
              -- ⚠️ A FLAG DO PEDIDO VIAJA JUNTO (03/09/2026), e ela separa
              -- duas coisas que o modal tratava como uma: os_id diz que ESTE
              -- orçamento está VINCULADO a uma O.S.; orcamento_necessario diz
              -- que o TÉCNICO PEDIU orçamento. Só a segunda alimenta a aba
              -- "Solicitados pelos técnicos". Vincular um orçamento à mão a
              -- uma O.S. sem pedido fazia o trilho dizer "Marcou que precisa
              -- de orçamento" e mandar ligar para um técnico que nunca pediu
              -- nada — relato do Pedro.
              -- (Sem crase neste comentário: ele vive dentro de um template
              --  literal, e a crase FECHA o template. Errei isto agora.)
              os.orcamento_necessario AS os_orcamento_necessario,
              -- O que o operador apurou sobre o pedido (116), e se ainda
              -- esta com ele. O trilho mostra ao lado do texto do tecnico.
              os.orcamento_revisao_resposta AS os_orcamento_revisao_resposta,
              os.orcamento_revisao_pedida_em AS os_orcamento_revisao_pedida_em,
              os.chamado_id      AS os_chamado_id,
              os.finalizada_em   AS os_finalizada_em,
              tec.nome           AS os_tecnico_nome,
              o.constatacao, o.forma_pagamento, o.prazo_entrega,
              o.garantia, o.disponibilidade,
              -- NOME EXIBIDO = FANTASIA, igual ao PDF. Esta rota lia so c.nome
              -- (razao social) enquanto orcamento-pdf.service.js e o e-mail de
              -- envio ja usavam nome_fantasia desde a migration 044: o painel
              -- mostrava "ELVIRA FERRAZ EMPREENDIMENTOS IMOBILIARIOS LTDA" e o
              -- sindico recebia um PDF escrito "Auri Faria Lima". Mesmo
              -- orcamento, dois nomes, e ninguem achava o condominio na lista.
              -- O NULLIF nao e enfeite: fantasia salva como string vazia passa
              -- pelo COALESCE e apagaria o nome da tela.
              COALESCE(NULLIF(c.nome_fantasia,''), c.nome, o.cliente_nome) AS condominio_nome,
              -- Vai junto porque o nome de tela deixou de ser o nome juridico:
              -- alimenta a busca (quem procura por "Elvira" tem de achar) e a
              -- linha de razao social do painel.
              c.nome AS condominio_razao_social,
              c.id AS condominio_id, c.email AS condominio_email,
              o.cliente_nome, o.cliente_documento, o.cliente_endereco, o.cliente_email,
              o.enviado_em, o.enviado_para,
              -- A resposta que o CLIENTE deu pelo painel dele (migration 074).
              -- Separado de aprovado_por, que pode ser alguem do escritorio
              -- registrando por fora: sem essa distincao nao da para saber se
              -- o aprovado veio do sindico ou de quem digitou.
              -- (Sem crase neste comentario: ele vive dentro de um template
              --  literal, e crase aqui FECHA o template.)
              o.respondido_em, o.cliente_comentario, o.motivo_rejeicao,
              -- Quem assumiu a decisao, digitado na hora (migration 076).
              -- ur.nome e o nome da CONTA; estes sao a pessoa.
              o.respondido_nome, o.respondido_cargo, o.resposta_vista_em,
              -- A BAIXA (migration 078). Ver e tratar nao sao a mesma coisa:
              -- resposta_vista_em diz que alguem ABRIU, resposta_tratada_em diz
              -- que alguem RESOLVEU. O aviso do painel some com a segunda.
              -- (Sem crase: comentario dentro de template literal, ver acima.)
              o.resposta_tratada_em, ut.nome AS resposta_tratada_por_nome,
              ur.nome AS respondido_por_nome,
              -- Quem MONTOU o orcamento. A coluna existe desde sempre e sempre
              -- foi gravada; o que faltava era a ficha mostrar. Nao confundir
              -- com respondido_por (o sindico) nem com resposta_tratada_por
              -- (quem deu baixa): sao tres pessoas diferentes no mesmo papel de
              -- "quem fez o que" e a ficha precisa distinguir as tres.
              o.criado_por, uc.nome AS criado_por_nome,
              -- Pedido do operador devolvido a ele pedindo mais informacao
              -- (migration 122). Sem crase: comentario dentro de template.
              o.revisao_pedida_em, o.revisao_motivo, o.revisao_resposta, o.revisao_feita_em,
              urv.nome AS revisao_feita_por_nome,
              -- O pedido do operador como ele escreveu (123); a constatacao e
              -- o texto reescrito para o cliente. Sem crase: dentro de template.
              o.pedido_texto,
              -- CONTRATO COM O MODAL, NAO TIRE: o.valor e a COLUNA CRUA (total
              -- manual, NULL = somar os itens), e valor_total e o numero ja
              -- resolvido. O modal do admin le o.valor para saber se o modo
              -- manual esta ligado e para preencher o campo. Sem esta coluna na
              -- lista o campo nasce VAZIO mesmo com valor no banco, o trilho
              -- mostra a soma dos itens (R$ 0,00 quando nenhum item tem preco)
              -- e o proximo "Salvar" manda valor: null e APAGA o total manual
              -- - o PDF continuava certo ate alguem salvar, e foi assim que
              -- OR-000170, OR-000169 e OR-000105 chegaram a R$ 0,00 em producao.
              o.valor, o.desconto_tipo, o.desconto_valor, o.desconto_base, o.metodo_reservatorio,
              COALESCE(
                o.valor,
                (SELECT SUM(l.quantidade * l.valor_unitario)
                 FROM orcamento_linhas l WHERE l.orcamento_id = o.id), 0
              ) AS valor_total,
              -- O QUE ACONTECEU DEPOIS DO APROVADO (migrations 079 e 080).
              -- Ate 31/08 o admin nao tinha como responder "esse orcamento
              -- chegou a ser executado?": a informacao existia no banco e so a
              -- tela do operador lia. O selo da lista sai daqui.
              -- ⚠️ SO LEITURA. Nada nesta rota escreve executado_em, e o
              -- status continua sendo a unica coisa que o admin edita —
              -- "executado" e fato do atendimento, nao estado do documento.
              -- (Sem crase em comentario dentro de template literal: a crase
              --  FECHA o template. Ver CLAUDE.md — e eu acabei de errar isso
              --  duas vezes hoje.)
              o.executado_em, ue.nome AS executado_por_nome,
              -- A NOTA FISCAL pelo Omie. So o resumo: o trilho da ficha
              -- mostra situacao e numero; a pagina da nota le o resto.
              -- ⚠️ DESDE A 120 A NOTA MORA EM notas (07/12/2026), ligada pelo
              -- orcamento_id. Os nomes nota_* ficaram os de antes porque e
              -- deles que a lista, a ficha, o Hoje e o Financeiro leem.
              -- (Sem crase: comentario dentro de template literal.)
              nf.id AS nota_id,
              nf.tipo AS nota_tipo, nf.status AS nota_status, nf.numero_nf AS nota_numero, nf.url AS nota_url, nf.erro AS nota_erro,
              -- QUANDO E QUANTO (30/11/2026). Financeiro, aba Notas, filtra pelo
              -- mes da emissao: sem estas tres colunas a nota de orcamento nunca
              -- caia em mes nenhum e a lista De orcamento ficava vazia.
              -- (Sem crase: comentario dentro de template literal.)
              nf.emitida_em AS nota_emitida_em, nf.solicitada_em AS nota_solicitada_em, nf.valor AS nota_valor,
              -- O boleto que saiu junto com a nota (migration 101).
              nf.conta_corrente AS nota_conta_corrente, nf.boleto_status, nf.boleto_erro,
              -- COBRADO PELO OMIE, fora do sistema (migration 117). Tira o
              -- aprovado da fila de sem nota sem fingir que houve nota.
              o.cobrado_fora_em, o.cobrado_fora_obs, uf.nome AS cobrado_fora_por_nome,
              -- O VENCIDO ARQUIVADO e o lembrete (migration 103). Arquivado
              -- continua status enviado: quem tira da fila e esta coluna.
              o.arquivado_em,
              (SELECT MAX(lb.enviado_em) FROM orcamento_lembretes lb
                WHERE lb.orcamento_id = o.id AND lb.status = 'enviado') AS lembrete_em,
              ch.id     AS chamado_id,
              ch.status AS chamado_status
       FROM orcamentos o
       LEFT JOIN condominios c ON c.id = o.condominio_id
       LEFT JOIN ordens_servico os ON os.id = o.os_id
       LEFT JOIN tecnicos      tec ON tec.id = os.tecnico_id
       LEFT JOIN usuarios ur ON ur.id = o.respondido_por
       LEFT JOIN usuarios ut ON ut.id = o.resposta_tratada_por
       LEFT JOIN usuarios uc ON uc.id = o.criado_por
       LEFT JOIN usuarios ue ON ue.id = o.executado_por
       LEFT JOIN usuarios uf ON uf.id = o.cobrado_fora_por
       LEFT JOIN usuarios urv ON urv.id = o.revisao_feita_por
       LEFT JOIN notas nf ON nf.orcamento_id = o.id
       -- O chamado mais recente ligado a este orcamento, priorizando o aberto.
       -- Mesma juncao do GET /operador/orcamentos: se as duas telas mostram o
       -- mesmo selo, elas tem de escolher a mesma linha.
       LEFT JOIN LATERAL (
         SELECT c2.id, c2.status
           FROM chamados c2
          WHERE c2.orcamento_id = o.id
          ORDER BY (c2.status IN ('aberto','em_atendimento')) DESC, c2.criado_em DESC
          LIMIT 1
       ) ch ON true
       ORDER BY o.criado_em DESC, o.id DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    let total = r.rows.length ? r.rows[0]._total : null;
    if (total == null) total = (await pool.query("SELECT count(*)::int AS n FROM orcamentos")).rows[0].n;
    res.set("X-Total-Count", String(total));
    return res.json(r.rows.map(({ _total, ...o }) => o));
  } catch (err) {
    console.error("[admin] GET /orcamentos/avulsos:", err);
    return res.status(500).json({ error: "Erro ao listar orçamentos" });
  }
});

// POST /admin/orcamentos/avulsos — criar novo
router.post("/orcamentos/avulsos", authRequired, gestaoOnly, async (req, res) => {
  const { condominio_id, numero, os_id, tipo, constatacao, forma_pagamento, prazo_entrega, garantia, disponibilidade, valido_ate, data_documento,
          cliente_nome, cliente_documento, cliente_endereco, cliente_email, origem } = req.body || {};
  const TIPOS_VALIDOS = ["pecas", "limpeza_reservatorio", "dedetizacao", "limpeza_dedetizacao"];
  if (tipo != null && !TIPOS_VALIDOS.includes(tipo)) return res.status(400).json({ error: "tipo inválido" });
  // ⚠️ NOTA SEM ORÇAMENTO NÃO É MAIS ORÇAMENTO (07/12/2026, migration 120).
  // De 30/11 a 07/12 o origem 'nota' criava aqui um orçamento falso, já
  // aprovado, e ele vazou como serviço a executar na tela do técnico. Agora
  // ela é POST /admin/notas (nota-fiscal.routes.js).
  if (origem != null) return res.status(400).json({ error: "origem inválida (nota sem orçamento é POST /admin/notas)" });
  try {
    // número sequencial automático: OR-000001, OR-000002… (a nota sem
    // orçamento usa a mesma sequência com NT-, para nunca repetir número)
    const numSeq = (await pool.query(
      `SELECT 'OR-' || LPAD(nextval('orcamento_numero_seq')::text, 6, '0') AS n`
    )).rows[0].n;
    const num = numero ? String(numero).trim().slice(0, 30) : numSeq;
    const r = await pool.query(
      `INSERT INTO orcamentos
         (numero, condominio_id, os_id, tipo, constatacao, forma_pagamento, prazo_entrega,
          garantia, disponibilidade, valido_ate, data_documento, criado_por,
          cliente_nome, cliente_documento, cliente_endereco, cliente_email)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11::date,$12,$13,$14,$15,$16)
       RETURNING *`,
      [
        num,
        condominio_id ? Number(condominio_id) : null,
        os_id ? Number(os_id) : null,
        tipo || "pecas",
        constatacao ? String(constatacao).slice(0, 1000) : null,
        forma_pagamento ? String(forma_pagamento).slice(0, 255) : "Via boleto bancário",
        prazo_entrega ? String(prazo_entrega).slice(0, 100) : "5 dias úteis após aprovação",
        garantia ? String(garantia).slice(0, 100) : "12 meses por defeito de fabricação",
        disponibilidade ? String(disponibilidade).slice(0, 100) : "Total",
        valido_ate || null,
        data_documento || null,
        req.user.id,
        cliente_nome ? String(cliente_nome).slice(0, 200) : null,
        cliente_documento ? String(cliente_documento).slice(0, 30) : null,
        cliente_endereco ? String(cliente_endereco).slice(0, 255) : null,
        cliente_email ? String(cliente_email).slice(0, 255) : null,
      ]
    );
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos:", err);
    return res.status(500).json({ error: "Erro ao criar orçamento" });
  }
});

// PATCH /admin/orcamentos/avulsos/:id — atualizar
router.patch("/orcamentos/avulsos/:id", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const fields = ["numero","condominio_id","os_id","status","tipo","metodo_reservatorio","constatacao","forma_pagamento","prazo_entrega","garantia","disponibilidade","valido_ate","data_documento","valor","cliente_nome","cliente_documento","cliente_endereco","cliente_email"];
  const sets = []; const vals = [id];

  // DESCONTO (migration 105). Com desconto, o total (`valor`) é calculado no
  // banco (soma − desconto, fn_orcamento_aplicar_desconto) e o `valor` que
  // vier no corpo é ignorado. Tirar o desconto devolve o `valor` ao corpo:
  // null = somar os itens, número = total manual.
  const b0 = req.body || {};
  let comDesconto = false;
  if ("desconto_tipo" in b0) {
    const t = b0.desconto_tipo;
    if (t === "valor" || t === "percentual") {
      const n = Number(b0.desconto_valor);
      if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: "desconto inválido" });
      if (t === "percentual" && n > 100) return res.status(400).json({ error: "desconto acima de 100%" });
      vals.push(t); sets.push(`desconto_tipo = $${vals.length}::varchar`);
      vals.push(Math.round(n * 100) / 100); sets.push(`desconto_valor = $${vals.length}::numeric`);
      // Desconto em cima do total digitado (124): `desconto_base` é o valor
      // fechado ANTES do desconto, e o banco faz base − desconto. null = o
      // desconto é sobre a soma dos itens (105). Sem a chave, não mexe.
      if ("desconto_base" in b0) {
        const bv = b0.desconto_base;
        if (bv === "" || bv == null) sets.push("desconto_base = NULL");
        else {
          const nb = Number(bv);
          if (!Number.isFinite(nb) || nb < 0) return res.status(400).json({ error: "valor antes do desconto inválido" });
          vals.push(Math.round(nb * 100) / 100); sets.push(`desconto_base = $${vals.length}::numeric`);
        }
      }
      comDesconto = true;
    } else {
      sets.push("desconto_tipo = NULL", "desconto_valor = NULL", "desconto_base = NULL");
    }
  }

  for (const f of fields) {
    if (!(f in (req.body || {}))) continue;
    if (f === "valor" && comDesconto) continue;
    const v = req.body[f];
    // ⚠️ `os_id` ANDA COM `condominio_id`, E NÃO NO `else` GENÉRICO. Lá embaixo
    // o ramo padrão faz `String(v).slice(0, 255)` — o vínculo chegava como a
    // STRING "102" numa coluna integer. Hoje o Postgres salva pelo cast
    // implícito do parâmetro, mas string vazia (`""`) estoura `22P02` e
    // derruba o salvamento inteiro em 500.
    if (f === "condominio_id" || f === "os_id") { vals.push(v ? Number(v) : null); sets.push(`${f} = $${vals.length}`); }
    else if (f === "valido_ate") {
      vals.push(v || null); sets.push(`valido_ate = $${vals.length}::date`);
      // Validade nova no futuro (ou sem validade) desarquiva o vencido (103).
      sets.push(_DESARQUIVA(vals.length));
    }
    else if (f === "data_documento") { vals.push(v || null); sets.push(`data_documento = $${vals.length}::date`); }
    else if (f === "status") {
      if (!["rascunho","enviado","aprovado","rejeitado"].includes(v)) return res.status(400).json({ error: "status inválido" });
      vals.push(v); sets.push(`status = $${vals.length}`);
    }
    else if (f === "tipo") {
      if (!["pecas","limpeza_reservatorio","dedetizacao","limpeza_dedetizacao"].includes(v)) return res.status(400).json({ error: "tipo inválido" });
      vals.push(v); sets.push(`tipo = $${vals.length}`);
    }
    else if (f === "metodo_reservatorio") {
      // Migration 108: manual ou robô aspirador. Só muda o PDF dos tipos com
      // limpeza de reservatório; nos outros fica gravado e é ignorado.
      if (!["manual","robo"].includes(v)) return res.status(400).json({ error: "método inválido" });
      vals.push(v); sets.push(`metodo_reservatorio = $${vals.length}::varchar`);
    }
    else if (f === "valor") {
      // Override manual do valor total exibido no PDF — vazio/null volta a
      // usar a soma automática dos itens (útil quando algum item não tem
      // valor unitário lançado e a soma automática não reflete o total real).
      if (v === "" || v == null) { vals.push(null); sets.push(`valor = $${vals.length}`); }
      else {
        const n = Number(v);
        if (isNaN(n) || n < 0) return res.status(400).json({ error: "valor inválido" });
        vals.push(n); sets.push(`valor = $${vals.length}`);
      }
    }
    else {
      const max = f === "constatacao" ? 1000 : f === "cliente_documento" ? 30 : f === "cliente_nome" ? 200 : 255;
      vals.push(v != null ? String(v).slice(0, max) : null);
      sets.push(`${f} = $${vals.length}`);
    }
  }

  if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });

  try {
    const r = await pool.query(
      `UPDATE orcamentos SET ${sets.join(",")} WHERE id = $1
       RETURNING id, numero, status, condominio_id, os_id, tipo, metodo_reservatorio, constatacao,
                 forma_pagamento, prazo_entrega, garantia, disponibilidade, valido_ate, data_documento, valor,
                 cliente_nome, cliente_documento, cliente_endereco, cliente_email, desconto_tipo, desconto_valor, desconto_base`,
      vals
    );
    if (!r.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
    // Com desconto, o total sai do banco (soma − desconto) já recalculado.
    if (r.rows[0].desconto_tipo) {
      await pool.query("SELECT fn_orcamento_aplicar_desconto($1)", [id]);
      const v2 = await pool.query("SELECT valor FROM orcamentos WHERE id = $1", [id]);
      r.rows[0].valor = v2.rows[0].valor;
    }

    // Recalcula valor_total (soma dos itens) para retornar junto; se houver
    // override manual (`valor`), ele prevalece sobre a soma.
    const tot = await pool.query(
      `SELECT COALESCE(SUM(quantidade * valor_unitario),0) AS soma_itens
       FROM orcamento_linhas WHERE orcamento_id = $1`, [id]
    );
    const valorTotal = r.rows[0].valor != null ? Number(r.rows[0].valor) : Number(tot.rows[0].soma_itens);

    // ⚠️ OS CAMPOS DERIVADOS DA O.S. VIAJAM NA RESPOSTA, E ISSO É CONSERTO DE
    // BUG (03/09/2026). O `admin.js` faz `Object.assign(_avData[idx], j)` e
    // redesenha o modal a partir do estado local — e `Object.assign` **não
    // toca em chave ausente**. Sem `os_id` na resposta, o front continuava
    // com o valor de antes do salvamento e o `<select>` voltava para
    // "Nenhuma", como se o vínculo tivesse sido recusado. **Ele estava
    // gravado no banco o tempo todo**; quem mentia era a tela.
    //
    // O trilho "O que o técnico pediu" lê `orcamento_observacoes`,
    // `os_tecnico_nome` e `os_chamado_id`, que só existiam no LEFT JOIN do
    // GET da lista. Devolvê-los aqui é o que faz o bloco aparecer no mesmo
    // salvamento em vez de só no F5.
    //
    // ⚠️ AS CHAVES VÊM SEMPRE, com `null` quando não há O.S. — é o que faz
    // DESVINCULAR funcionar. Devolvidas só quando há vínculo, `Object.assign`
    // deixaria os valores antigos e o trilho continuaria mostrando o técnico
    // de uma O.S. que não está mais ligada.
    let derivados = { os_numero: null, os_chamado_id: null, os_finalizada_em: null,
                      os_tecnico_nome: null, orcamento_observacoes: null,
                      os_orcamento_necessario: false,
                      os_orcamento_revisao_resposta: null, os_orcamento_revisao_pedida_em: null };
    if (r.rows[0].os_id != null) {
      const os = await pool.query(
        `SELECT os.numero          AS os_numero,
                os.chamado_id      AS os_chamado_id,
                os.finalizada_em   AS os_finalizada_em,
                os.orcamento_observacoes,
                -- Ver o comentario no GET /avulsos: vinculo e pedido sao
                -- coisas diferentes, e o trilho depende desta.
                -- (Sem crase: comentario dentro de template literal.)
                os.orcamento_necessario AS os_orcamento_necessario,
                os.orcamento_revisao_resposta AS os_orcamento_revisao_resposta,
                os.orcamento_revisao_pedida_em AS os_orcamento_revisao_pedida_em,
                tec.nome           AS os_tecnico_nome
           FROM ordens_servico os
           LEFT JOIN tecnicos tec ON tec.id = os.tecnico_id
          WHERE os.id = $1`, [r.rows[0].os_id]
      );
      if (os.rows.length) derivados = { ...derivados, ...os.rows[0] };
    }

    // Orçamento da bancada: aprovar/recusar aqui move a bomba lá. Não é
    // aguardado nem quebra a resposta — o documento comercial é a fonte da
    // verdade, o estado do equipamento é consequência dele.
    if ("status" in (req.body || {})) {
      refletirStatusOrcamento(id, req.body.status, req.user);
    }

    return res.json({ ...r.rows[0], ...derivados, valor_total: valorTotal });
  } catch (err) {
    console.error("[admin] PATCH /orcamentos/avulsos/:id:", err);
    return res.status(500).json({ error: "Erro ao atualizar orçamento" });
  }
});

// POST /admin/orcamentos/avulsos/:id/cobrado-fora  { marcar: true|false }
// "Já cobrado pelo Omie" (migration 117): o aprovado que foi cobrado fora do
// sistema sai da fila de sem nota. Só marca aprovado SEM nota nenhuma (nem
// com erro: houve tentativa, e o Omie pode ter a OS). Desmarcar vale sempre.
// Não toca em nota_* nem grava no Omie.
router.post("/orcamentos/avulsos/:id/cobrado-fora", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const marcar = req.body?.marcar !== false;
  try {
    const r = marcar
      ? await pool.query(
          `UPDATE orcamentos SET cobrado_fora_em = NOW(), cobrado_fora_por = $2, cobrado_fora_obs = NULL
            WHERE id = $1 AND status = 'aprovado' AND cobrado_fora_em IS NULL
              AND NOT EXISTS (SELECT 1 FROM notas n WHERE n.orcamento_id = orcamentos.id AND n.status IS NOT NULL)
            RETURNING id, cobrado_fora_em,
              (SELECT nome FROM usuarios WHERE id = $2) AS cobrado_fora_por_nome`, [id, req.user.id])
      : await pool.query(
          `UPDATE orcamentos SET cobrado_fora_em = NULL, cobrado_fora_por = NULL, cobrado_fora_obs = NULL
            WHERE id = $1 RETURNING id, cobrado_fora_em`, [id]);
    if (!r.rowCount) {
      const ex = await pool.query(`SELECT o.status, n.status AS nota_status, o.cobrado_fora_em FROM orcamentos o LEFT JOIN notas n ON n.orcamento_id = o.id WHERE o.id = $1`, [id]);
      if (!ex.rowCount) return res.status(404).json({ error: "Orçamento não encontrado." });
      const o = ex.rows[0];
      if (o.cobrado_fora_em) return res.json({ ok: true, id, cobrado_fora_em: o.cobrado_fora_em, ja_estava: true });
      return res.status(409).json({ error: o.nota_status
        ? "Este orçamento já tem nota pelo sistema."
        : "Só orçamento aprovado pode ser marcado como cobrado." });
    }
    return res.json({ ok: true, ...r.rows[0] });
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/cobrado-fora:", err);
    return res.status(500).json({ error: "Erro ao marcar a cobrança." });
  }
});

// DELETE /admin/orcamentos/avulsos/:id
router.delete("/orcamentos/avulsos/:id", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    // Orçamento com nota já pedida ao Omie não some daqui: a nota (notas,
    // migration 120) cairia junto, e ela existe lá.
    const st = await pool.query("SELECT status FROM notas WHERE orcamento_id = $1", [id]);
    if (["emitida", "processando"].includes(st.rows[0]?.status)) {
      return res.status(409).json({ error: "A nota deste orçamento já foi pedida ao Omie: não dá para apagar." });
    }
    await pool.query("DELETE FROM orcamentos WHERE id = $1", [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/avulsos/:id:", err);
    return res.status(500).json({ error: "Erro ao deletar" });
  }
});

// GET /admin/orcamentos/avulsos/:id/linhas
router.get("/orcamentos/avulsos/:id/linhas", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(_LINHA_SELECT + ` WHERE l.orcamento_id = $1 ORDER BY l.id ASC`, [id]);
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /orcamentos/avulsos/:id/linhas:", err);
    return res.status(500).json({ error: "Erro ao buscar linhas" });
  }
});

// POST /admin/orcamentos/avulsos/:id/linhas
// `tipo_servico` (migration 068) marca a linha que representa um serviço, para
// o PDF achar a especificação da cláusula por chave em vez de por regex na
// descrição. Só o preset do tipo manda esse campo; item avulso vem sem ele.
const TIPOS_SERVICO_LINHA = new Set(["limpeza_reservatorio", "dedetizacao"]);

// ── O PRODUTO DO OMIE NA LINHA (peças no orçamento, fase A, 20/11/2026) ──
// A linha de peça passa a nascer ligada ao produto, quando é digitada, e não
// só no modal da nota. As colunas são as da nota (090: natureza; 091:
// omie_produto_codigo): o modal da nota lê a mesma escolha e só confere.
// Toda rota de linha devolve o MESMO formato (_LINHA_SELECT), com o produto
// junto, porque o editor troca a linha inteira pela resposta: uma rota que
// devolvesse menos colunas apagaria o produto da tela. Ver
// docs/modulos/pecas-no-orcamento.md.
const _LINHA_SELECT = `
  SELECT l.id, l.descricao, l.ficha_tecnica, l.quantidade, l.valor_unitario, l.tipo_servico,
         l.natureza, l.omie_produto_codigo, l.os_peca_id, l.peca_usada,
         p.codigo AS produto_codigo, p.descricao AS produto_descricao, p.ncm AS produto_ncm,
         p.unidade AS produto_unidade, p.inativo AS produto_inativo
    FROM orcamento_linhas l
    LEFT JOIN omie_produtos p ON p.codigo_produto = l.omie_produto_codigo`;
// Valida produto e natureza vindos do corpo (src/services/linha-produto.service.js:
// a nota sem orçamento usa a mesma regra nas linhas dela).
const { linhaProduto: _linhaProduto } = require("../services/linha-produto.service");

// ⚠️ NOTA EMITIDA (ou emitindo) TRAVA PRODUTO E NATUREZA. A nota já saiu
// com aquelas escolhas; trocar aqui deixaria o orçamento dizendo uma coisa e
// a nota outra. Descrição e valor continuam como sempre foram.
async function _notaTravaLinha(orcamentoId) {
  const r = await pool.query("SELECT status FROM notas WHERE orcamento_id = $1", [orcamentoId]);
  const st = r.rows[0]?.status;
  return st === "emitida" || st === "processando" ? st : null;
}
router.post("/orcamentos/avulsos/:id/linhas", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const { descricao, ficha_tecnica, quantidade, valor_unitario, tipo_servico } = req.body || {};
  if (!descricao || !String(descricao).trim()) return res.status(400).json({ error: "descricao obrigatória" });
  const qtd = Math.max(1, Number(quantidade) || 1);
  const vu  = (valor_unitario === "" || valor_unitario == null) ? null : Math.max(0, Number(valor_unitario) || 0);
  // Valor fora da lista vira NULL em vez de estourar o CHECK do banco.
  const ts  = TIPOS_SERVICO_LINHA.has(tipo_servico) ? tipo_servico : null;
  try {
    const pr = await _linhaProduto(req.body || {});
    if (pr.erro) return res.status(pr.status).json({ error: pr.erro });
    const prod = pr.campos;
    if (("omie_produto_codigo" in prod || "natureza" in prod) && await _notaTravaLinha(id)) {
      return res.status(409).json({ error: "A nota deste orçamento já foi emitida: não dá para mudar peça e serviço." });
    }
    const ins = await pool.query(
      `INSERT INTO orcamento_linhas (orcamento_id, descricao, ficha_tecnica, quantidade, valor_unitario, tipo_servico, natureza, omie_produto_codigo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id`,
      [id, String(descricao).trim(), ficha_tecnica ? String(ficha_tecnica).trim() : null, qtd, vu, ts,
       prod.natureza ?? null, prod.omie_produto_codigo ?? null]
    );
    const r = await pool.query(_LINHA_SELECT + " WHERE l.id = $1", [ins.rows[0].id]);
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/linhas:", err);
    return res.status(500).json({ error: "Erro ao criar linha" });
  }
});

// PATCH /admin/orcamentos/avulsos/linhas/:linha_id
router.patch("/orcamentos/avulsos/linhas/:linha_id", authRequired, gestaoOnly, async (req, res) => {
  const linhaId = Number(req.params.linha_id);
  if (!Number.isInteger(linhaId) || linhaId <= 0) return res.status(400).json({ error: "linha_id inválido" });

  const fields = ["descricao", "ficha_tecnica", "quantidade", "valor_unitario"];
  const sets = []; const vals = [linhaId];

  for (const f of fields) {
    if (!(f in (req.body || {}))) continue;
    const v = req.body[f];
    if (f === "descricao") {
      if (!v || !String(v).trim()) return res.status(400).json({ error: "descricao obrigatória" });
      vals.push(String(v).trim().slice(0, 500)); sets.push(`descricao = $${vals.length}`);
    } else if (f === "ficha_tecnica") {
      vals.push(v ? String(v).trim().slice(0, 1000) : null); sets.push(`ficha_tecnica = $${vals.length}`);
    } else if (f === "quantidade") {
      vals.push(Math.max(1, Number(v) || 1)); sets.push(`quantidade = $${vals.length}`);
    } else if (f === "valor_unitario") {
      vals.push(v === "" || v == null ? null : Math.max(0, Number(v) || 0));
      sets.push(`valor_unitario = $${vals.length}`);
    }
  }

  try {
    const pr = await _linhaProduto(req.body || {});
    if (pr.erro) return res.status(pr.status).json({ error: pr.erro });
    for (const [k, v] of Object.entries(pr.campos)) {
      vals.push(v);
      sets.push(k === "natureza" ? `natureza = $${vals.length}::varchar`
        : k === "peca_usada" ? `peca_usada = $${vals.length}::boolean`
        : `omie_produto_codigo = $${vals.length}::bigint`);
    }
    if (!sets.length) return res.status(400).json({ error: "Nenhum campo para atualizar" });
    // "Usada na visita" só muda o bloco do PDF: não trava com a nota.
    if ("natureza" in pr.campos || "omie_produto_codigo" in pr.campos) {
      const dono = await pool.query("SELECT orcamento_id FROM orcamento_linhas WHERE id = $1", [linhaId]);
      if (!dono.rows.length) return res.status(404).json({ error: "Linha não encontrada" });
      if (await _notaTravaLinha(dono.rows[0].orcamento_id)) {
        return res.status(409).json({ error: "A nota deste orçamento já foi emitida: não dá para mudar peça e serviço." });
      }
    }
    const u = await pool.query(`UPDATE orcamento_linhas SET ${sets.join(",")} WHERE id = $1 RETURNING id`, vals);
    if (!u.rows.length) return res.status(404).json({ error: "Linha não encontrada" });
    const r = await pool.query(_LINHA_SELECT + " WHERE l.id = $1", [linhaId]);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[admin] PATCH /orcamentos/avulsos/linhas/:linha_id:", err);
    return res.status(500).json({ error: "Erro ao atualizar linha" });
  }
});

// DELETE /admin/orcamentos/avulsos/linhas/:linha_id
router.delete("/orcamentos/avulsos/linhas/:linha_id", authRequired, gestaoOnly, async (req, res) => {
  const linhaId = Number(req.params.linha_id);
  if (!Number.isInteger(linhaId) || linhaId <= 0) return res.status(400).json({ error: "linha_id inválido" });
  try {
    await pool.query("DELETE FROM orcamento_linhas WHERE id = $1", [linhaId]);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[admin] DELETE /orcamentos/avulsos/linhas/:linha_id:", err);
    return res.status(500).json({ error: "Erro ao remover linha" });
  }
});

// GET /admin/orcamentos/avulsos/:id/pdf
router.get("/orcamentos/avulsos/:id/pdf", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const { fpath } = await gerarPdfAvulso(id);
    const fs = require("fs");
    if (!fs.existsSync(fpath)) return res.status(500).json({ error: "PDF não gerado" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="orcamento-${id}.pdf"`);
    fs.createReadStream(fpath).pipe(res);
  } catch (err) {
    console.error("[admin] GET /orcamentos/avulsos/:id/pdf:", err);
    return res.status(500).json({ error: err.message || "Erro ao gerar PDF" });
  }
});

const _EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * GET /admin/orcamentos/avulsos/:id/destinatarios
 *
 * Quem recebe o quê, para o modal de envio poder dizer isso na cara do
 * operador em vez de deixá-lo adivinhar. Devolve as DUAS listas, que são
 * diferentes de propósito:
 *
 *  - `usuarios`    → quem tem login de cliente neste condomínio. É a lista do
 *                    envio pelo painel: só quem consegue entrar recebe um
 *                    e-mail cujo único caminho é entrar.
 *  - `cadastrados` → `condominios.email`, o que a portaria/administração
 *                    informou. Pode conter gente sem conta nenhuma, e é a
 *                    lista do envio com carta e anexo.
 *
 * ⚠️ As duas listas existirem separadas é a correção de um furo real: até
 * 25/08/2026 o e-mail ia para `cadastrados` e o formato era escolhido por
 * "existe ALGUM usuário neste condomínio?". Num prédio com síndico, zelador e
 * administradora onde só o síndico tinha login, os três recebiam o e-mail sem
 * anexo — e dois deles não tinham como abrir o documento em lugar nenhum.
 */
router.get("/orcamentos/avulsos/:id/destinatarios", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `SELECT o.condominio_id, o.cliente_email, c.email AS condominio_email
         FROM orcamentos o
         LEFT JOIN condominios c ON c.id = o.condominio_id
        WHERE o.id = $1`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
    const orc = r.rows[0];

    let usuarios = [];
    if (orc.condominio_id) {
      const u = await pool.query(
        `SELECT nome, email FROM usuarios
          WHERE condominio_id = $1 AND role = 'cliente'
          ORDER BY nome`,
        [orc.condominio_id]
      );
      usuarios = u.rows;
    }

    const cadastrados = String(orc.condominio_email || orc.cliente_email || "")
      .split(",")
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);

    return res.json({
      usuarios,
      cadastrados,
      // O front usa para saber se a opção "pelo painel" pode ser oferecida.
      // Sem condomínio (avulso de pessoa física) ela não existe.
      tem_condominio: Boolean(orc.condominio_id),
    });
  } catch (err) {
    console.error("[admin] GET /orcamentos/avulsos/:id/destinatarios:", err);
    return res.status(500).json({ error: "Erro ao listar destinatários" });
  }
});

/**
 * POST /admin/orcamentos/avulsos/:id/resposta-vista
 *
 * Marca que alguém do escritório abriu a resposta do cliente.
 *
 * ⚠️ ISTO NÃO APAGA MAIS O AVISO (078). Até 26/08/2026 apagava, e um clique de
 * passagem matava o único sinal de que havia resposta nova. Hoje o aviso só sai
 * com a baixa explícita (`resposta-baixa`); o que se grava aqui é QUEM abriu e
 * QUANDO — é o que deixa o painel dizer "aberta há 2h e ninguém deu baixa".
 *
 * ⚠️ Idempotente e sem efeito quando não há resposta: o `WHERE` exige
 * `respondido_em IS NOT NULL`, então abrir a ficha de um rascunho não grava
 * nada. E `resposta_vista_em IS NULL` impede que reabrir a ficha reescreva a
 * data — o que interessa é QUANDO alguém viu pela primeira vez.
 */
router.post("/orcamentos/avulsos/:id/resposta-vista", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `UPDATE orcamentos
          SET resposta_vista_em = now()
        WHERE id = $1 AND respondido_em IS NOT NULL AND resposta_vista_em IS NULL
        RETURNING resposta_vista_em`,
      [id]
    );
    return res.json({ ok: true, resposta_vista_em: r.rows[0]?.resposta_vista_em || null });
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/resposta-vista:", err);
    return res.status(500).json({ error: "Erro ao marcar a resposta como vista" });
  }
});

/**
 * POST /admin/orcamentos/avulsos/:id/resposta-baixa
 *
 * Dá baixa na resposta do cliente — é ISTO que apaga o aviso da aba desde a
 * migration 078. Body `{ desfazer: true }` reabre a pendência.
 *
 * ⚠️ ABRIR A FICHA NÃO DÁ BAIXA, E ISSO É O PONTO. Até 26/08/2026 o aviso
 * sumia sozinho no primeiro clique (`resposta-vista` acima), e o relato foi
 * exatamente esse: *"alguém clica lá para ver uma vez e fecha, ou a tela
 * recarrega antes da pessoa ver qual o orçamento é, e a informação se perde"*.
 * A promessa que a tela do cliente faz é "entramos em contato para agendar o
 * serviço" — quem fecha essa promessa é o telefonema, não o clique.
 *
 * Idempotente: `resposta_tratada_em IS NULL` no WHERE impede que um segundo
 * clique reescreva a data e troque o autor da baixa. A leitura no fim devolve
 * o estado atual mesmo quando o UPDATE não pegou nada, para o painel não
 * precisar adivinhar o que ficou gravado.
 */
router.post("/orcamentos/avulsos/:id/resposta-baixa", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const desfazer = Boolean(req.body?.desfazer);
  try {
    if (desfazer) {
      await pool.query(
        `UPDATE orcamentos
            SET resposta_tratada_em = NULL, resposta_tratada_por = NULL
          WHERE id = $1`,
        [id]
      );
    } else {
      await pool.query(
        `UPDATE orcamentos
            SET resposta_tratada_em = now(), resposta_tratada_por = $2
          WHERE id = $1 AND respondido_em IS NOT NULL AND resposta_tratada_em IS NULL`,
        [id, req.user.id]
      );
    }
    const r = await pool.query(
      `SELECT o.resposta_tratada_em, u.nome AS resposta_tratada_por_nome
         FROM orcamentos o
         LEFT JOIN usuarios u ON u.id = o.resposta_tratada_por
        WHERE o.id = $1`,
      [id]
    );
    if (!r.rowCount) return res.status(404).json({ error: "Orçamento não encontrado" });
    console.log(`[admin] orcamento=${id} baixa=${desfazer ? "desfeita" : "dada"} usuario=${req.user.id}`);
    return res.json({ ok: true, ...r.rows[0] });
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/resposta-baixa:", err);
    return res.status(500).json({ error: "Erro ao dar baixa na resposta" });
  }
});

// POST /admin/orcamentos/avulsos/:id/enviar-email — envia o PDF ao cliente
router.post("/orcamentos/avulsos/:id/enviar-email", authRequired, gestaoOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  if (!process.env.RESEND_API_KEY) {
    return res.status(503).json({ error: "Envio de e-mail indisponível (provedor não configurado)" });
  }
  try {
    // Dados do orçamento
    const r = await pool.query(
      `SELECT o.id, o.numero, o.valido_ate, o.condominio_id,
              o.data_documento, o.criado_em,
              COALESCE(NULLIF(c.nome_fantasia,''), c.nome, o.cliente_nome) AS condominio_nome,
              COALESCE(
                o.valor,
                (SELECT SUM(l.quantidade * l.valor_unitario)
                 FROM orcamento_linhas l WHERE l.orcamento_id = o.id), 0
              ) AS valor_total
       FROM orcamentos o
       LEFT JOIN condominios c ON c.id = o.condominio_id
       WHERE o.id = $1`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
    const orc = r.rows[0];

    // ⚠️ DOIS MODOS DE ENVIO, E CADA UM TEM A SUA LISTA (25/08/2026).
    //
    // O furo que isto corrige: o e-mail ia para todos os endereços de
    // `condominios.email` e o FORMATO era escolhido por "existe ALGUM usuário
    // cliente neste condomínio?". Num prédio com síndico, zelador e
    // administradora onde só o síndico tem login, os três recebiam o e-mail
    // com link e sem anexo — e dois deles não conseguiam abrir o documento em
    // lugar nenhum. O acesso de um decidia pelos outros.
    //
    //  `painel` → vai SÓ para quem tem login de cliente, e o documento mora na
    //             tela dele. Corpo fixo, sem anexo. Um e-mail cujo único
    //             caminho é entrar não pode ser mandado a quem não entra.
    //  `carta`  → vai para os endereços informados, com a mensagem escrita
    //             pelo operador, a assinatura dele e o PDF em anexo. É o
    //             caminho de quem não tem conta — e o de quando se quer dizer
    //             alguma coisa junto.
    //
    // Sem `modo` no corpo, mantém o comportamento anterior: cliente com JS em
    // cache não pode começar a receber erro.
    const modo = String(req.body?.modo || "").trim().toLowerCase();
    if (modo && modo !== "painel" && modo !== "carta") {
      return res.status(400).json({ error: 'modo deve ser "painel" ou "carta"' });
    }

    let to;
    if (modo === "painel") {
      if (!orc.condominio_id) {
        return res.status(400).json({
          error: "Este orçamento não é de um condomínio — não há painel para onde mandar.",
        });
      }
      // ⚠️ A LISTA VEM DO BANCO, NÃO DO CORPO. O modal mostra os endereços,
      // mas quem os escolhe é o cadastro: aceitar a lista do cliente aqui
      // deixaria o envio "pelo painel" mandar link para qualquer endereço
      // digitado, que é exatamente o defeito que este modo existe para fechar.
      const u = await pool.query(
        `SELECT email FROM usuarios WHERE condominio_id = $1 AND role = 'cliente' ORDER BY nome`,
        [orc.condominio_id]
      );
      to = u.rows.map(x => String(x.email).trim().toLowerCase()).filter(Boolean);
      if (!to.length) {
        return res.status(400).json({
          error: "Nenhum usuário com acesso ao painel neste condomínio. Envie com carta e anexo.",
        });
      }
    } else {
      const emailsRaw = req.body?.emails != null ? String(req.body.emails).trim() : "";
      to = emailsRaw
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
      if (!to.length) {
        return res.status(400).json({ error: "Informe o e-mail do destinatário." });
      }
      const invalidos = to.filter(e => !_EMAIL_RE.test(e));
      if (invalidos.length) {
        return res.status(400).json({ error: `E-mail(s) inválido(s): ${invalidos.join(", ")}` });
      }
    }

    // ⚠️ MENSAGEM E ASSINATURA SÃO DO MODO `carta`, E SÓ DELE.
    //
    // Elas existiram até 24/08/2026, saíram quando o corpo do e-mail virou
    // fixo, e voltaram em 25/08 como metade de uma escolha — não como padrão.
    // No modo `painel` continuam fora: lá o e-mail é uma carta de
    // encaminhamento curta para quem vai clicar e responder na tela, e carta
    // reescrita a cada envio é carta que uma hora sai errada para cliente
    // real. No modo `carta` o documento vai anexo e o operador precisa poder
    // dizer alguma coisa junto — é o caminho de quem não tem painel.
    //
    // `assinatura_blob` é lido do usuário logado e vira data URI. Continua
    // valendo o limite do CLAUDE.md: imagem embutida acima de ~100 KB faz o
    // Gmail aparar a mensagem, e o front já redimensiona em
    // `_avPrepararAssinatura` antes de subir.
    let mensagem = null;
    let assinaturaDataUrl = null;
    if (modo === "carta") {
      const texto = req.body?.mensagem != null ? String(req.body.mensagem).trim() : "";
      mensagem = texto || null;

      if (req.body?.assinatura !== false) {
        const a = await pool.query(
          `SELECT assinatura_blob, assinatura_mimetype FROM usuarios WHERE id = $1`,
          [req.user.id]
        );
        const blob = a.rows[0]?.assinatura_blob;
        if (blob) {
          const mime = a.rows[0].assinatura_mimetype || "image/png";
          assinaturaDataUrl = `data:${mime};base64,${Buffer.from(blob).toString("base64")}`;
        }
      }
    }

    // ⚠️ O LINK É DECIDIDO ANTES DO PDF, PORQUE ELE DECIDE SE HÁ PDF.
    //
    // Três condições, e as três importam:
    //  1. O kill-switch (`_linkPainelLigado`) — desligar volta ao formato antigo.
    //  2. O orçamento ser de um condomínio: avulso de pessoa física não tem
    //     para onde apontar.
    //  3. O condomínio ter pelo menos um usuário `cliente`. Sem conta, o link
    //     leva a um /login onde ninguém entra — e um botão que não abre é pior
    //     que botão nenhum. Nesse caso o e-mail sai como antes, com o PDF.
    //
    // O link cai DIRETO no documento, não na lista: quem clica veio de um
    // e-mail sobre UM orçamento e não deve ter que procurá-lo. Sem sessão, a
    // tela manda para /login?next=… e devolve para cá depois de entrar.
    //
    // ⚠️ COM `modo` EXPLÍCITO, QUEM DECIDE É O MODO, não a existência de conta.
    // As três condições abaixo continuam valendo para a chamada SEM modo (o
    // cliente antigo), e é por isso que elas não sumiram. Mas quando o
    // operador escolheu `carta`, ele escolheu anexo — mesmo que o condomínio
    // tenha login —, porque a lista dele pode incluir gente que não tem.
    let temLoginNoPainel = false;
    if (orc.condominio_id) {
      const acesso = await pool.query(
        `SELECT 1 FROM usuarios WHERE condominio_id = $1 AND role = 'cliente' LIMIT 1`,
        [orc.condominio_id]
      );
      temLoginNoPainel = acesso.rowCount > 0;
    }
    const querLink = modo === "painel" ? true
                   : modo === "carta"  ? false
                   : temLoginNoPainel;
    const linkPainel = (_linkPainelLigado() && querLink)
      ? `${_baseUrlPublica(req)}/cliente/painel/orcamentos?orc=${orc.id}`
      : null;

    // ⚠️ COM PAINEL, O E-MAIL NÃO LEVA O PDF (25/08/2026).
    // O documento mora na tela do cliente, que tem o botão "Baixar o PDF" e é
    // onde a resposta é registrada. Anexo e link competindo davam ao síndico um
    // caminho que termina sem resposta: ele lê o anexo, fecha o e-mail, e a
    // decisão nunca chega. De quebra, o caminho comum deixou de depender do
    // Puppeteer — o PDF passa a ser gerado sob demanda, em
    // GET /cliente/orcamentos/:id/pdf.
    //
    // AS DUAS ETAPAS SEGUEM SEPARADAS DE PROPÓSITO. Quando havia PDF, este
    // endpoint podia falhar em dois lugares muito diferentes — gerar o
    // documento (Puppeteer, que consome memória e falha de forma intermitente
    // em container apertado) ou entregar ao provedor. Com os dois no mesmo
    // `catch`, o log dizia só "erro ao enviar" e não dava para saber qual.
    const fs = require("fs");
    let pdfBuffer = null;
    if (!linkPainel) {
      try {
        const { fpath } = await gerarPdfAvulso(id);
        if (!fs.existsSync(fpath)) throw new Error("PDF não encontrado após a geração");
        pdfBuffer = fs.readFileSync(fpath);
      } catch (errPdf) {
        console.error(`[email-orcamento] FALHA=pdf orcamento=${id} motivo=${errPdf.message}`);
        return res.status(500).json({
          error: `Não foi possível gerar o PDF do orçamento (${errPdf.message}). O e-mail não foi enviado.`,
          etapa: "pdf",
        });
      }
    }

    try {
      await sendOrcamentoCliente({
        to,
        numero: orc.numero,
        condominioNome: orc.condominio_nome,
        validoAte: orc.valido_ate,
        pdfBuffer,
        filename: `orcamento-${orc.numero || id}.pdf`,
        // As duas datas da caixa de informações do e-mail. `data_documento` é
        // DATE e `criado_em` é timestamptz — o serviço formata cada uma com o
        // seu formatador, por isso vão separadas em vez de já resolvidas aqui.
        dataDocumento: orc.data_documento,
        criadoEm: orc.criado_em,
        // Decidido lá em cima, junto com a existência (ou não) do anexo —
        // os dois são a mesma escolha. Ver sendOrcamentoCliente.
        linkPainel,
        // Só chegam preenchidos no modo `carta`.
        mensagem,
        assinaturaDataUrl,
        // ⚠️ O MODO VAI JUNTO PORQUE ELE ESCOLHE O FORMATO, não só o conteúdo
        // (27/08/2026). `carta` sai como carta mesmo — texto e assinatura, e
        // nada em volta. Sem modo (cliente com JS em cache), o serviço cai no
        // estruturado, que é o que esse cliente já recebia.
        modo: modo || null,
      });
    } catch (errEnvio) {
      // `resendCode` vem do helper `_enviar` em services/email.js. É ele que
      // diz o que fazer: cota, limite de taxa, domínio não verificado, anexo
      // grande demais. Linha compacta e greppável, para achar no log do
      // Railway sem precisar do stack.
      console.error(
        `[email-orcamento] FALHA=envio orcamento=${id} code=${errEnvio.resendCode || "?"} ` +
        `destinos=${to.length} anexo_kb=${pdfBuffer ? Math.round(pdfBuffer.length / 1024) : 0} link=${linkPainel ? "sim" : "nao"} motivo=${errEnvio.message}`
      );
      return res.status(500).json({ error: errEnvio.message, etapa: "envio", code: errEnvio.resendCode || null });
    }

    const enviadoPara = to.join(", ");
    console.log(
      `[email-orcamento] OK orcamento=${id} destinos=${to.length} ` +
      `anexo_kb=${pdfBuffer ? Math.round(pdfBuffer.length / 1024) : 0} link=${linkPainel ? "sim" : "nao"}`
    );
    const upd = await pool.query(
      `UPDATE orcamentos
         SET status = 'enviado', enviado_em = now(), enviado_para = $2,
             -- Reenviar desarquiva so com validade em dia (ou sem validade):
             -- reenviar documento vencido nao reabre nada (migration 103).
             arquivado_em = CASE WHEN valido_ate IS NULL OR valido_ate >= (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
                                 THEN NULL ELSE arquivado_em END
       WHERE id = $1
       RETURNING enviado_em`,
      [id, enviadoPara]
    );

    // `link_painel`/`anexo` contam à tela o que de fato foi enviado. O front
    // não tem como saber sozinho: a existência do link depende de o condomínio
    // ter usuário com login, que é consulta de servidor.
    return res.json({
      ok: true,
      enviado_para: enviadoPara,
      enviado_em: upd.rows[0]?.enviado_em,
      link_painel: Boolean(linkPainel),
      anexo: Boolean(pdfBuffer),
    });
  } catch (err) {
    console.error("[admin] POST /orcamentos/avulsos/:id/enviar-email:", err);
    return res.status(500).json({ error: err.message || "Erro ao enviar e-mail" });
  }
});

// ════════════════════════════════════════════════════════════════════════
// NOTAS E AVISOS DO PRÉDIO (redesenho, etapa 8 — 20/11/2026, migration 095)
// ════════════════════════════════════════════════════════════════════════
// A nota livre do histórico da página do prédio, e o aviso aos síndicos
// mandado em lote pela lista de Condomínios. As duas moram em
// condominio_notas (tipo 'nota' | 'aviso') e aparecem no histórico.
// Nota: o escritório inteiro (admin, gerente, operador) lê e escreve; só o
// autor ou a gestão apagam. Aviso: só a gestão manda, e não se apaga (é o
// registro do que foi dito ao cliente).

const _NOTA_SELECT = `SELECT n.id, n.condominio_id, n.tipo, n.texto, n.assunto, n.enviado_para,
       n.autor_id, u.nome AS autor_nome, n.criado_em
  FROM condominio_notas n LEFT JOIN usuarios u ON u.id = n.autor_id`;

// GET /admin/condominios/:id/notas
router.get("/condominios/:id/notas", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(_NOTA_SELECT + " WHERE n.condominio_id = $1 ORDER BY n.criado_em DESC, n.id DESC", [id]);
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /condominios/:id/notas:", err);
    return res.status(500).json({ error: "Erro ao buscar as notas do prédio" });
  }
});

// POST /admin/condominios/:id/notas  { texto }
router.post("/condominios/:id/notas", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const texto = String((req.body || {}).texto || "").trim();
  if (!texto) return res.status(400).json({ error: "Escreva a nota antes de salvar" });
  if (texto.length > 4000) return res.status(400).json({ error: "A nota passou de 4.000 caracteres" });
  try {
    const c = await pool.query("SELECT 1 FROM condominios WHERE id = $1", [id]);
    if (!c.rowCount) return res.status(404).json({ error: "Condomínio não encontrado" });
    const ins = await pool.query(
      "INSERT INTO condominio_notas (condominio_id, tipo, texto, autor_id) VALUES ($1, 'nota', $2, $3) RETURNING id",
      [id, texto, req.user.id]
    );
    const r = await pool.query(_NOTA_SELECT + " WHERE n.id = $1", [ins.rows[0].id]);
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    console.error("[admin] POST /condominios/:id/notas:", err);
    return res.status(500).json({ error: "Erro ao salvar a nota" });
  }
});

// DELETE /admin/condominios/notas/:nota_id — só nota (aviso fica), só autor ou gestão
router.delete("/condominios/notas/:nota_id", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.nota_id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const n = (await pool.query("SELECT id, tipo, autor_id FROM condominio_notas WHERE id = $1", [id])).rows[0];
    if (!n) return res.status(404).json({ error: "Nota não encontrada" });
    if (n.tipo !== "nota") return res.status(409).json({ error: "Aviso mandado ao síndico não se apaga: é o registro do que foi dito." });
    const gestao = ["admin", "gerente"].includes(req.user.role);
    if (!gestao && Number(n.autor_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: "Só quem escreveu a nota (ou a gestão) pode apagá-la." });
    }
    await pool.query("DELETE FROM condominio_notas WHERE id = $1", [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[admin] DELETE /condominios/notas/:nota_id:", err);
    return res.status(500).json({ error: "Erro ao apagar a nota" });
  }
});

// POST /admin/condominios/aviso  { condominio_ids: [], assunto, mensagem }
// Um e-mail por prédio, para o e-mail do cadastro (o mesmo destino da O.S.).
// Prédio sem e-mail não trava o lote: volta em sem_email. Cada envio que deu
// certo vira uma linha 'aviso' no histórico do prédio.
const _RE_EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
router.post("/condominios/aviso", authRequired, gestaoOnly, async (req, res) => {
  const b = req.body || {};
  const ids = [...new Set((Array.isArray(b.condominio_ids) ? b.condominio_ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
  const assunto = String(b.assunto || "").trim();
  const mensagem = String(b.mensagem || "").trim();
  if (!ids.length) return res.status(400).json({ error: "Escolha ao menos um condomínio" });
  if (ids.length > 300) return res.status(400).json({ error: "No máximo 300 condomínios por aviso" });
  if (!assunto) return res.status(400).json({ error: "Escreva o assunto" });
  if (assunto.length > 200) return res.status(400).json({ error: "O assunto passou de 200 caracteres" });
  if (!mensagem) return res.status(400).json({ error: "Escreva a mensagem" });
  if (mensagem.length > 5000) return res.status(400).json({ error: "A mensagem passou de 5.000 caracteres" });
  try {
    const condos = (await pool.query(
      "SELECT id, COALESCE(NULLIF(nome_fantasia, ''), nome) AS nome, email FROM condominios WHERE id = ANY($1::int[]) ORDER BY id",
      [ids]
    )).rows;
    if (condos.length !== ids.length) return res.status(400).json({ error: "Algum condomínio escolhido não existe" });
    const { sendAvisoCondominio } = require("../services/email");
    const enviados = [], semEmail = [], falhas = [];
    // Um de cada vez: lote de 300 e-mails de uma vez bate no limite do provedor.
    for (const c of condos) {
      const para = String(c.email || "").split(/[,;]/).map(s => s.trim().toLowerCase()).filter(s => _RE_EMAIL.test(s));
      if (!para.length) { semEmail.push({ condominio_id: c.id, nome: c.nome }); continue; }
      try {
        await sendAvisoCondominio({ to: para, condominioNome: c.nome, assunto, mensagem });
        await pool.query(
          "INSERT INTO condominio_notas (condominio_id, tipo, texto, assunto, enviado_para, autor_id) VALUES ($1, 'aviso', $2, $3, $4, $5)",
          [c.id, mensagem, assunto, para.join(", "), req.user.id]
        );
        enviados.push({ condominio_id: c.id, nome: c.nome, para: para.join(", ") });
      } catch (e) {
        falhas.push({ condominio_id: c.id, nome: c.nome, erro: e.message || "falha no envio" });
      }
    }
    return res.json({ enviados, sem_email: semEmail, falhas });
  } catch (err) {
    console.error("[admin] POST /condominios/aviso:", err);
    return res.status(500).json({ error: "Erro ao mandar o aviso" });
  }
});

// GET /admin/condominios/:id/historico — OS + orçamentos do condomínio
router.get("/condominios/:id/historico", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const [osRes, orcRes] = await Promise.all([
      pool.query(
        `SELECT os.id, os.numero, os.criado_em, os.finalizada_em,
                os.servico_realizado, os.tipos_servico,
                t.nome AS tecnico_nome,
                os.orcamento_necessario,
                orc.status  AS orcamento_status,
                orc.valor   AS orcamento_valor,
                orc.numero  AS orcamento_numero
         FROM ordens_servico os
         LEFT JOIN tecnicos t   ON t.id = os.tecnico_id
         LEFT JOIN orcamentos orc ON orc.os_id = os.id
         WHERE os.condominio_id = $1
         ORDER BY os.criado_em DESC
         LIMIT 200`,
        [id]
      ),
      pool.query(
        `SELECT o.id, o.numero, o.status, o.criado_em, o.valido_ate, o.os_id,
                os.numero AS os_numero,
                COALESCE(
                  o.valor,
                  (SELECT SUM(l.quantidade * l.valor_unitario)
                   FROM orcamento_linhas l WHERE l.orcamento_id = o.id), 0
                ) AS valor_total
         FROM orcamentos o
         LEFT JOIN ordens_servico os ON os.id = o.os_id
         WHERE o.condominio_id = $1
         ORDER BY o.criado_em DESC
         LIMIT 200`,
        [id]
      ),
    ]);
    return res.json({ os: osRes.rows, orcamentos: orcRes.rows });
  } catch (err) {
    console.error("[admin] GET /condominios/:id/historico:", err);
    return res.status(500).json({ error: "Erro ao buscar histórico" });
  }
});

// GET /admin/condominios/lista — lista simples para selects
// `email` entra aqui porque o modal de orçamento mostra o destinatário do
// envio ANTES do clique, e precisa atualizá-lo quando o operador troca o
// condomínio no select — sem isso só daria pra saber depois de salvar.
// GET /admin/condominios/:id/orcamentos-pendentes
//
// Os orçamentos APROVADOS daquele prédio que ainda esperam alguém executar.
// Alimenta o modal de novo chamado: escolhido o condomínio, o operador vê se
// há serviço já autorizado e pode amarrar o chamado a ele.
//
// ⚠️ "PENDENTE" AQUI NÃO É O `status`: é a chave `livre` de `execucao()`, a
// mesma regra com que a tela de Aprovados decide que um orçamento ainda espera
// alguém. Um orçamento com chamado vinculado — aberto ou fechado — já teve o
// seu despacho: o aberto está andando, e o fechado foi feito. Oferecer os dois
// no modal convidaria a abrir um segundo chamado para o mesmo serviço, que é o
// defeito que a rota do operador já evita com o `ja_existia`.
//
// ⚠️ O CANCELADO VOLTA A SER PENDENTE (10/09/2026, migration 083). Até aqui a
// condição era `NOT EXISTS (SELECT 1 FROM chamados ...)`, e um chamado
// cancelado é um chamado que existe: o orçamento sumia deste aviso para sempre
// justamente porque o serviço DEIXOU de ser feito. A tela de Aprovados já
// tratava esse caso (`execucao()` devolve `livre` com `cancelado: true`), e as
// duas contas do mesmo fato discordavam.
//
// ⚠️ ESTE ENDPOINT SERVE AS DUAS TELAS. O modal do admin e o diálogo de novo
// chamado do operador fazem a MESMA pergunta; um segundo endpoint para o
// operador foi escrito e descartado no mesmo dia, porque duas versões da regra
// divergem na primeira correção — como esta aqui acabou de mostrar.
//
// ⚠️ SEM VALOR. Mesma regra do `GET /operador/orcamentos`: quem despacha um
// serviço não precisa do preço na tela, e preço em tela de operação vaza para
// conversa que não é dele. O que identifica o orçamento aqui é o serviço.
router.get("/condominios/:id/orcamentos-pendentes", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  try {
    const r = await pool.query(
      `SELECT
         o.id, o.numero, o.tipo, o.constatacao,
         o.aprovado_em, o.respondido_em, o.criado_em,
         COALESCE(o.respondido_nome, ur.nome) AS aprovado_por_nome,
         COALESCE(
           (SELECT json_agg(json_build_object('descricao', l.descricao, 'quantidade', l.quantidade)
                            ORDER BY l.id)
              FROM orcamento_linhas l WHERE l.orcamento_id = o.id),
           '[]'::json
         ) AS linhas,
         -- O chamado cancelado que devolveu este orçamento à fila: a tela diz
         -- que houve um e o que houve com ele, senão quem lê acha que nunca
         -- foi aberto.
         ch.id AS chamado_cancelado_id
       FROM orcamentos o
       LEFT JOIN usuarios ur ON ur.id = o.respondido_por
       -- O MESMO LATERAL de GET /operador/orcamentos: o chamado aberto ganha,
       -- e na falta dele o mais recente. É ele que separa "andando" de
       -- "cancelado, logo livre de novo".
       LEFT JOIN LATERAL (
         SELECT c2.id, c2.status
           FROM chamados c2
          WHERE c2.orcamento_id = o.id
          ORDER BY (c2.status IN ('aberto','em_atendimento')) DESC, c2.criado_em DESC
          LIMIT 1
       ) ch ON true
       WHERE o.condominio_id = $1
         AND o.status = 'aprovado'
         AND o.executado_em IS NULL
         AND (ch.id IS NULL OR ch.status = 'cancelado')
       ORDER BY COALESCE(o.aprovado_em, o.respondido_em, o.criado_em) DESC
       LIMIT 20`,
      [id]
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[admin] GET /condominios/:id/orcamentos-pendentes:", err);
    return res.status(500).json({ error: "Erro ao buscar orçamentos do condomínio" });
  }
});

router.get("/condominios/lista", authRequired, adminOnly, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, COALESCE(NULLIF(nome_fantasia,''), nome) AS nome, email,
              -- o documento do orçamento (admin-orc-doc.js) mostra estes
              nome AS razao_social, cnpj, endereco, bairro, cidade, uf
         FROM condominios WHERE ativo = true ORDER BY nome ASC`
    );
    return res.json(r.rows);
  } catch (err) {
    return res.status(500).json({ error: "Erro ao listar condomínios" });
  }
});

module.exports = { adminRouter: router };