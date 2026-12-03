const jwt = require("jsonwebtoken");
const { pool } = require("../db");

const JWT_SECRET = process.env.JWT_SECRET;

// ⚠️ TOKEN DE TÉCNICO VALE UM ANO (30/11/2026, ver `_expiracaoDoToken` em
// `auth.routes.js`). O JWT sozinho não sabe que o usuário foi apagado — com 7
// dias isso era uma janela curta, com 365 seria o técnico desligado entrando no
// app o ano inteiro. Por isso, só para técnico, conferimos no banco se o
// usuário ainda existe com esse papel.
//
// Cache curto em memória para não ir ao banco a cada ping de GPS: apagar um
// técnico derruba o acesso dele em até um minuto. Falha de banco NÃO desloga
// ninguém — deixa passar, para que um soluço do Postgres não jogue todos os
// técnicos na tela de login (que era justamente o problema).
const CACHE_MS = 60 * 1000;
const _tecnicoVisto = new Map(); // usuario_id -> { existe, em }

async function _tecnicoAindaExiste(id) {
  const c = _tecnicoVisto.get(id);
  if (c && Date.now() - c.em < CACHE_MS) return c.existe;
  try {
    const r = await pool.query(
      "SELECT 1 FROM usuarios WHERE id = $1 AND role = 'tecnico' LIMIT 1",
      [id]
    );
    const existe = r.rows.length > 0;
    _tecnicoVisto.set(id, { existe, em: Date.now() });
    return existe;
  } catch (e) {
    console.error("[authRequired] falha ao conferir técnico:", e.message);
    return true;
  }
}

async function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return res.status(401).json({ error: "Token ausente" });
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return res.status(401).json({ error: "Token inválido ou expirado" });
  }

  if (payload.role === "tecnico" && !(await _tecnicoAindaExiste(payload.id))) {
    return res.status(401).json({ error: "Acesso removido" });
  }

  req.user = payload; // {id, role, condominio_id, email}
  next();
}

module.exports = { authRequired };
