// Condomínio de demonstração para reunião com síndico.
//
// Cria (ou recria) o "Residencial Jardim Botânico" com quatro reservatórios,
// 7 dias de histórico e um login de cliente, e liga a config
// `demo.condominio_id`. Daí em diante o PRÓPRIO SERVIDOR (src/jobs/demo.job.js)
// grava uma leitura por minuto — não precisa deixar nada rodando aqui — e o
// offline.job ignora esse condomínio. Curvas e regras: src/services/demo.service.js.
//
//   node scripts/demo-reuniao.js --email <e-mail>          → banco de TESTE
//   node scripts/demo-reuniao.js --email <e-mail> --prod   → PRODUÇÃO
//   node scripts/demo-reuniao.js --apagar [--prod]         → remove tudo e desliga
//   node scripts/demo-reuniao.js --reservatorios [--prod]  → só refaz reservatórios e histórico
//   node scripts/demo-reuniao.js --orcamentos [--prod]     → só (re)cria os 3 orçamentos
//                                                            (não mexe no login nem na senha)
//
// O e-mail é o login do cliente. Em produção o login pede código por e-mail,
// então tem que ser uma caixa que você lê (ex.: um alias +demo do seu Gmail).
// A senha é impressa no fim.
//
// De propósito NÃO cria alerta nem manutenção preventiva: alerta aparece na
// fila da equipe, e preventiva vira O.S., agenda e faturamento no Omie. Alerta
// e chamado nascem AO VIVO quando o admin põe um reservatório em "Baixo" ou
// "Sem água" (Configurações → Operacional → Demonstração).
//
// Cria 3 orçamentos (número DEMO-…, fora da sequência OR- de verdade): dois
// aguardando resposta e um aprovado já marcado como "cobrado pelo Omie", para
// não cair na fila de faturar. ⚠️ Se a síndica aprovar um ao vivo, a equipe
// recebe o e-mail de resposta e ele aparece como aprovado sem nota até o
// --apagar.
//
// ⚠️ "Preciso de ajuda" no painel do cliente abre chamado DE VERDADE. Se for
//    tocado na demonstração, o --apagar remove os chamados desse condomínio.

require("dotenv").config();

const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { Pool } = require("pg");
const { resolverDatabaseUrl, descreverAlvo } = require("../src/db-url");
const { RESERVATORIOS, leituraDemo, ADC_ZERO, ADC_POR_METRO } = require("../src/services/demo.service");

const CONDO = {
  nome: "Residencial Jardim Botânico",
  endereco: "Rua das Magnólias, 210",
  bairro: "Vila Mariana",
  zona: "Zona Sul",
  lat: -23.588,
  lng: -46.636,
  responsavel: "Síndica",
};
const NOME_LOGIN = "Síndica Jardim Botânico";

const DIAS_HISTORICO = 7;
const PASSO_HIST_MIN = 10;
const H = 3600_000;

const args = process.argv.slice(2);
const arg = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : null;
};

async function setDemoConfig(pool, valor) {
  await pool.query(
    `INSERT INTO configuracoes (chave, valor, atualizado_em)
     VALUES ('demo.condominio_id', $1, NOW())
     ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = NOW()`,
    [String(valor)]
  );
}

// ── Orçamentos ────────────────────────────────────────────────────────────
const DIA = 24 * H;
const ORCAMENTOS = [
  {
    numero: "DEMO-0001", tipo: "limpeza_reservatorio", status: "enviado", enviadoHa: 2 * DIA,
    constatacao: "Limpeza e desinfecção semestral dos quatro reservatórios do condomínio.",
    prazo: "Agendado em comum acordo",
    linhas: [
      { descricao: "Limpeza e desinfecção de reservatórios", quantidade: 4, valor: 650, natureza: "servico",
        tipo_servico: "limpeza_reservatorio",
        ficha: [
          "Esvaziamento com aproveitamento da água",
          "Remoção de lodo e incrustações",
          "Desinfecção com hipoclorito de sódio",
          "Enxágue e reabastecimento",
          "Laudo com fotos de antes e depois",
        ].join("\n") },
    ],
  },
  {
    numero: "DEMO-0002", tipo: "pecas", status: "enviado", enviadoHa: 1 * DIA,
    constatacao: "A boia elétrica da Caixa Superior Torre B está travando e o contator da bomba apresenta desgaste nos contatos. Recomendamos a troca dos dois antes que a bomba deixe de ligar.",
    linhas: [
      { descricao: "Boia elétrica de nível", quantidade: 1, valor: 189.9, natureza: "peca" },
      { descricao: "Contator tripolar 25 A", quantidade: 1, valor: 164, natureza: "peca" },
      { descricao: "Mão de obra de instalação e testes", quantidade: 1, valor: 280, natureza: "servico" },
    ],
  },
  {
    numero: "DEMO-0003", tipo: "pecas", status: "aprovado", enviadoHa: 20 * DIA, aprovadoHa: 18 * DIA, executadoHa: 12 * DIA,
    constatacao: "O relé de nível do quadro de comando da bomba de recalque queimou, e a bomba só ligava no manual.",
    linhas: [
      { descricao: "Relé de nível", quantidade: 1, valor: 128.5, natureza: "peca" },
      { descricao: "Disjuntor motor", quantidade: 1, valor: 212, natureza: "peca" },
      { descricao: "Mão de obra do reparo no quadro de comando", quantidade: 1, valor: 320, natureza: "servico" },
    ],
  },
];

async function criarOrcamentos(pool, condoId) {
  await pool.query("DELETE FROM orcamentos WHERE condominio_id = $1 AND numero LIKE 'DEMO-%'", [condoId]);
  const agora = Date.now();
  const em = (ha) => (ha == null ? null : new Date(agora - ha));
  const resumo = [];
  for (const o of ORCAMENTOS) {
    const enviado = em(o.enviadoHa);
    const validade = new Date(enviado.getTime() + 30 * DIA).toISOString().slice(0, 10);
    const aprovado = em(o.aprovadoHa);
    const executado = em(o.executadoHa);
    const r = await pool.query(
      `INSERT INTO orcamentos
         (numero, condominio_id, status, tipo, origem, constatacao, prazo_entrega, valido_ate,
          criado_em, enviado_em, enviado_para, data_documento,
          aprovado_em, respondido_em, respondido_nome, respondido_cargo, resposta_vista_em, resposta_tratada_em,
          executado_em, cobrado_fora_em, cobrado_fora_obs)
       VALUES ($1,$2,$3::varchar,$4,'admin',$5,COALESCE($6,'5 dias úteis após aprovação'),$7::date,
               $8::timestamptz,$8::timestamptz,'demonstração',$8::timestamptz::date,
               $9::timestamptz,$9::timestamptz,$10::varchar,$10::varchar,$9::timestamptz,$9::timestamptz,
               $11,$12,$13)
       RETURNING id`,
      [o.numero, condoId, o.status, o.tipo, o.constatacao, o.prazo || null, validade,
       enviado, aprovado, aprovado ? "Síndica" : null,
       executado, aprovado ? new Date(agora) : null, aprovado ? "Condomínio de demonstração" : null]
    );
    const id = r.rows[0].id;
    for (const l of o.linhas) {
      await pool.query(
        `INSERT INTO orcamento_linhas (orcamento_id, descricao, ficha_tecnica, quantidade, valor_unitario, natureza, tipo_servico)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [id, l.descricao, l.ficha || null, l.quantidade, l.valor, l.natureza, l.tipo_servico || null]
      );
    }
    const total = o.linhas.reduce((t, l) => t + l.quantidade * l.valor, 0);
    resumo.push({ numero: o.numero, status: o.status, total: total.toFixed(2) });
  }
  console.table(resumo);
}

async function criar(pool, email) {
  const devices = RESERVATORIOS.map((r) => r.device_id);

  // Não sequestra device de outro condomínio, nem e-mail de outro usuário.
  const conflitoDev = await pool.query(
    `SELECT r.device_id, c.nome FROM reservatorios r JOIN condominios c ON c.id = r.condominio_id
      WHERE r.device_id = ANY($1) AND c.nome <> $2`,
    [devices, CONDO.nome]
  );
  if (conflitoDev.rows.length) throw new Error(`device_id já usado por outro condomínio: ${JSON.stringify(conflitoDev.rows)}`);

  // ── Condomínio ──
  let r = await pool.query("SELECT id FROM condominios WHERE nome = $1", [CONDO.nome]);
  let condoId;
  if (r.rows.length) {
    condoId = r.rows[0].id;
    await pool.query(
      `UPDATE condominios SET endereco=$2, bairro=$3, cidade='São Paulo', uf='SP', zona=$4,
              lat=$5, lng=$6, responsavel=$7, email=NULL, telefone=NULL, ativo=TRUE WHERE id=$1`,
      [condoId, CONDO.endereco, CONDO.bairro, CONDO.zona, CONDO.lat, CONDO.lng, CONDO.responsavel]
    );
  } else {
    r = await pool.query(
      `INSERT INTO condominios (nome, endereco, bairro, cidade, uf, zona, lat, lng, ativo, responsavel)
       VALUES ($1,$2,$3,'São Paulo','SP',$4,$5,$6,TRUE,$7) RETURNING id`,
      [CONDO.nome, CONDO.endereco, CONDO.bairro, CONDO.zona, CONDO.lat, CONDO.lng, CONDO.responsavel]
    );
    condoId = r.rows[0].id;
  }

  // ── Login do cliente ──
  const senha = "demo-" + crypto.randomBytes(3).toString("hex");
  const hash = await bcrypt.hash(senha, 10);
  r = await pool.query("SELECT id, role, condominio_id FROM usuarios WHERE email = $1", [email]);
  if (r.rows.length) {
    const u = r.rows[0];
    if (u.role !== "cliente" || u.condominio_id !== condoId) {
      throw new Error(`o e-mail ${email} já é de outro usuário (role ${u.role}) — use outro`);
    }
    await pool.query("UPDATE usuarios SET nome=$2, senha_hash=$3 WHERE id=$1", [u.id, NOME_LOGIN, hash]);
  } else {
    await pool.query(
      "INSERT INTO usuarios (nome, email, senha_hash, role, condominio_id) VALUES ($1,$2,$3,'cliente',$4)",
      [NOME_LOGIN, email, hash, condoId]
    );
  }

  await criarReservatorios(pool, condoId);

  // Sobras da versão anterior deste script (planos só existiam no banco de teste).
  await pool.query("DELETE FROM planos_manutencao WHERE condominio_id = $1 AND descricao = 'Plano da demonstração.'", [condoId])
    .catch(() => {});

  await setDemoConfig(pool, condoId);
  await pool.query("UPDATE configuracoes SET valor = '' WHERE chave = 'demo.cenario'");

  await criarOrcamentos(pool, condoId);
  console.log(`\n✓ ${CONDO.nome} (id ${condoId}) com ${DIAS_HISTORICO} dias de histórico`);
  console.log(`✓ demo.condominio_id = ${condoId} — o servidor grava 1 leitura/min (até ~30s para pegar a config)`);
  console.log(`\n  Login:  ${email}`);
  console.log(`  Senha:  ${senha}`);
}

// Reservatórios + 7 dias de histórico. Tira do condomínio o que não está mais
// em RESERVATORIOS (a Reserva de Incêndio virou o poço em 02/12/2026).
async function criarReservatorios(pool, condoId) {
  const devices = RESERVATORIOS.map((r) => r.device_id);
  const velhos = (await pool.query(
    "SELECT device_id FROM reservatorios WHERE condominio_id = $1 AND device_id <> ALL($2)", [condoId, devices]
  )).rows.map((r) => r.device_id);
  if (velhos.length) {
    await pool.query("DELETE FROM leituras WHERE device_id = ANY($1)", [velhos]);
    await pool.query("DELETE FROM alertas WHERE device_id = ANY($1)", [velhos]);
    await pool.query("DELETE FROM reservatorios WHERE device_id = ANY($1)", [velhos]);
    console.log(`✓ removidos: ${velhos.join(", ")}`);
  }

  const agora = Date.now();
  const inicio = agora - DIAS_HISTORICO * 24 * H;
  const resumo = [];

  for (const [k, res] of RESERVATORIOS.entries()) {
    const existe = await pool.query("SELECT id FROM reservatorios WHERE device_id = $1", [res.device_id]);
    if (existe.rows.length) {
      await pool.query(
        `UPDATE reservatorios SET condominio_id=$2, nome=$3, tipo=$4, altura_total_m=$5, adc_zero=$6,
                adc_por_metro=$7, limiar_bomba=200, ativo=TRUE, altura_extravasor_m=$8,
                extravasor_desde=NULL, extravasor_bomba_desde=NULL WHERE device_id=$1`,
        [res.device_id, condoId, res.nome, res.tipo, res.altura_total_m, ADC_ZERO, ADC_POR_METRO, res.ladrao_m ?? null]
      );
    } else {
      await pool.query(
        `INSERT INTO reservatorios (condominio_id, nome, tipo, device_id, device_key, altura_total_m, adc_zero, adc_por_metro, limiar_bomba, altura_extravasor_m)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,200,$9)`,
        [condoId, res.nome, res.tipo, res.device_id, crypto.randomBytes(16).toString("hex"),
         res.altura_total_m, ADC_ZERO, ADC_POR_METRO, res.ladrao_m ?? null]
      );
    }

    const cols = { n: [], p: [], b: [], a: [], r: [], c: [] };
    let ultima;
    for (let ts = inicio; ts <= agora; ts += PASSO_HIST_MIN * 60_000) {
      ultima = leituraDemo(res, ts, k);
      cols.n.push(ultima.nivel); cols.p.push(ultima.pct); cols.b.push(ultima.bomba);
      cols.a.push(ultima.adc); cols.r.push(ultima.rms); cols.c.push(ultima.ts);
    }
    await pool.query("DELETE FROM leituras WHERE device_id = $1", [res.device_id]);
    await pool.query(
      `INSERT INTO leituras (device_id, nivel, nivel_pct, bomba_ligada, adc_raw, bomba_rms, criado_em)
       SELECT $1, n, p, b, a, r, c
       FROM UNNEST($2::text[], $3::smallint[], $4::boolean[], $5::int[], $6::int[], $7::timestamptz[])
            AS t(n, p, b, a, r, c)`,
      [res.device_id, cols.n, cols.p, cols.b, cols.a, cols.r, cols.c]
    );
    await pool.query("UPDATE reservatorios SET last_seen = $2 WHERE device_id = $1", [res.device_id, ultima.ts]);
    await pool.query("DELETE FROM alertas WHERE device_id = $1", [res.device_id]);

    resumo.push({ reservatorio: res.nome, device: res.device_id, nivel: `${ultima.pct}%`,
                  bomba: ultima.bomba ? "ligada" : "desligada", leituras: cols.c.length });
  }

  console.table(resumo);
}

async function apagar(pool) {
  const r = await pool.query("SELECT id FROM condominios WHERE nome = $1", [CONDO.nome]);
  if (!r.rows.length) {
    await setDemoConfig(pool, 0);
    console.log("Nada para apagar. demo.condominio_id = 0.");
    return;
  }
  const condoId = r.rows[0].id;
  const devices = RESERVATORIOS.map((x) => x.device_id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const cont = {};
    // Todo device do condomínio, inclusive os que saíram de RESERVATORIOS.
    const doCondo = (await client.query("SELECT device_id FROM reservatorios WHERE condominio_id = $1", [condoId])).rows.map((x) => x.device_id);
    const todos = [...new Set([...devices, ...doCondo])];
    cont.leituras = (await client.query("DELETE FROM leituras WHERE device_id = ANY($1)", [todos])).rowCount;
    cont.alertas = (await client.query("DELETE FROM alertas WHERE device_id = ANY($1)", [todos])).rowCount;
    cont.chamados = (await client.query("DELETE FROM chamados WHERE condominio_id = $1", [condoId])).rowCount;
    cont.orcamentos = (await client.query("DELETE FROM orcamentos WHERE condominio_id = $1", [condoId])).rowCount;
    cont.reservatorios = (await client.query("DELETE FROM reservatorios WHERE condominio_id = $1", [condoId])).rowCount;
    const us = await client.query("SELECT id FROM usuarios WHERE condominio_id = $1 AND role = 'cliente'", [condoId]);
    const ids = us.rows.map((u) => u.id);
    // Dentro de transação um erro aborta tudo — então só toca tabela que existe.
    for (const t of ["trusted_devices", "login_codes"]) {
      const ex = await client.query("SELECT to_regclass($1) AS t", [t]);
      if (ex.rows[0].t) await client.query(`DELETE FROM ${t} WHERE usuario_id = ANY($1)`, [ids]);
    }
    cont.usuarios = (await client.query("DELETE FROM usuarios WHERE id = ANY($1)", [ids])).rowCount;
    cont.condominios = (await client.query("DELETE FROM condominios WHERE id = $1", [condoId])).rowCount;
    await client.query(
      `INSERT INTO configuracoes (chave, valor, atualizado_em) VALUES ('demo.condominio_id', '0', NOW())
       ON CONFLICT (chave) DO UPDATE SET valor = '0', atualizado_em = NOW()`
    );
    await client.query("UPDATE configuracoes SET valor = '' WHERE chave = 'demo.cenario'");
    await client.query("COMMIT");
    console.table([cont]);
    console.log(`✓ ${CONDO.nome} removido e demo.condominio_id = 0.`);
  } catch (e) {
    await client.query("ROLLBACK");
    throw new Error(`nada foi apagado (rollback): ${e.message}`);
  } finally {
    client.release();
  }
}

async function main() {
  const prod = args.includes("--prod");
  const { url, alvo } = resolverDatabaseUrl({ forcarProducao: prod });
  if (alvo === "PRODUÇÃO" && !prod) {
    console.error("✗ O alvo resolveu para PRODUÇÃO sem --prod. Abortado.");
    process.exit(1);
  }
  if (!url) {
    console.error("✗ Nenhum banco resolvido — confira o .env");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
  console.log(`→ ${alvo} — ${descreverAlvo(url)}\n`);
  try {
    if (args.includes("--apagar")) return await apagar(pool);
    if (args.includes("--reservatorios")) {
      const c = await pool.query("SELECT id FROM condominios WHERE nome = $1", [CONDO.nome]);
      if (!c.rows.length) throw new Error(`${CONDO.nome} não existe — crie com --email primeiro`);
      await criarReservatorios(pool, c.rows[0].id);
      await pool.query("UPDATE configuracoes SET valor = '' WHERE chave = 'demo.cenario'");
      console.log(`✓ reservatórios refeitos em ${CONDO.nome} (id ${c.rows[0].id}); cenário de volta ao normal`);
      return;
    }
    if (args.includes("--orcamentos")) {
      const c = await pool.query("SELECT id FROM condominios WHERE nome = $1", [CONDO.nome]);
      if (!c.rows.length) throw new Error(`${CONDO.nome} não existe — crie com --email primeiro`);
      await criarOrcamentos(pool, c.rows[0].id);
      console.log(`✓ 3 orçamentos em ${CONDO.nome} (id ${c.rows[0].id})`);
      return;
    }
    const email = (arg("--email") || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      console.error("✗ Informe --email <e-mail do login do cliente>");
      process.exitCode = 1;
      return;
    }
    await criar(pool, email);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("✗ Falhou:", e.message);
  process.exit(1);
});
