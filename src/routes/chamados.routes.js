const express = require("express");
const { pool } = require("../db");
const { authRequired } = require("../middleware/authRequired");
const { adminOnly } = require("../middleware/adminOnly");
const { GESTAO_ROLES, gestaoOnly } = require("../middleware/gestaoOnly");
const { salvarFotoMensagemChamado } = require("../services/chamado-mensagens.service");
const { registrarCriacao, registrarMudancas } = require("../services/chamado-historico.service");
const { resolverTecnico } = require("../services/chamado-atribuicao.service");

const router = express.Router();

// ⚠️ A LISTA MORA NO `prioridade.service.js` — ela estava repetida em quatro
// arquivos, e acrescentar uma categoria pedia lembrar dos quatro.
const {
  CATEGORIAS, CATEGORIA_ROTULO, CATEGORIA_PRIORIDADE, PRIORIDADES, ENQUADRAMENTO,
  prioridadeSugerida, subirUmNivel,
} = require("../services/prioridade.service");

// ⚠️ UM ATENDIMENTO POR VEZ (14/09/2026) — o helper das duas travas abaixo.
//
// Pergunta do Pedro: *"não tem como; para ele finalizar a O.S. e pegar a
// assinatura ele tem que estar no cliente ainda, então não tem como ele estar a
// caminho de outro"*.
//
// `em_atendimento` não é um rótulo de intenção: `POST /ordens-servico/:id/finalizar`
// recusa sem `assinatura_b64` e `recebido_nome`, colhidos no local. Enquanto o
// chamado está nesse estado, o técnico está FISICAMENTE no prédio — e o app
// deixava ele marcar "A caminho" de um segundo, gravando um deslocamento que não
// existe e pondo dois prédios no workload de uma pessoa só.
//
// ⚠️ NÃO TRAVA A ATRIBUIÇÃO. A gestão continua podendo enfileirar quantos
// chamados quiser no técnico (`PATCH /chamados/:id`) — despacho é planejamento.
// O que passa a ser um por vez é ACEITAR: sair para o prédio e chegar nele.
//
// ⚠️ A VÁLVULA DE ESCAPE JÁ EXISTE e é por isso que não há exceção para P1:
// quem precisa largar o atendimento atual por uma emergência usa
// `POST /chamados/:id/devolver` (11/09). Ele não precisa poder aceitar dois;
// precisa poder largar um — e largar deixa rastro no histórico, enquanto
// acumular em silêncio não deixava nenhum.
//
// ⚠️ O COMPROMISSO COMEÇA AO SAIR, NÃO AO CHEGAR (corrigido em 14/09/2026, no
// mesmo dia). A primeira versão desta função só olhava `em_atendimento` — e
// `POST /:id/a-caminho` NÃO muda o status (grava só `tecnico_a_caminho_em`, o
// chamado segue `aberto`). Resultado: a trava fechava a segunda porta e deixava
// a primeira escancarada. O Pedro testou à mão e marcou "A caminho" em dois
// chamados; a regra dizia uma coisa e o código fazia outra.
//
// Segura o técnico, então, qualquer chamado dele que já tenha ganhado
// deslocamento: `em_atendimento`, ou ainda `aberto` mas com `tecnico_a_caminho_em`.
//
// ⚠️ SEM EXCEÇÃO PARA O MESMO CONDOMÍNIO — e isso foi perguntado e respondido
// (Pedro, 14/09): *"não é para aceitar os dois mesmo que seja no mesmo
// condomínio"*. Para a preventiva do prédio onde ele já está o caminho é OUTRO e
// já existe desde 04/09: marcar `preventiva_mensal` nos `tipos_servico` da O.S.
// dá baixa no plano e fecha o chamado da preventiva sozinho
// (`darBaixaPorOS` em `src/services/preventivas.service.js`). Um serviço, uma
// O.S., uma assinatura — aceitar dois chamados seria o mesmo trabalho contado
// duas vezes.
//
// Devolve o chamado que está segurando o técnico, ou null se ele está livre.
async function compromissoEmAberto(executor, tecnicoId, exceto) {
  const r = await executor.query(
    // Nome de tela é o fantasia (regra do projeto, ver nome-fantasia.test.js):
    // é o que o técnico lê no celular para saber onde ficou preso.
    `SELECT ch.id, ch.titulo, ch.status,
            COALESCE(NULLIF(c.nome_fantasia, ''), c.nome) AS condominio_nome
       FROM chamados ch
       LEFT JOIN condominios c ON c.id = ch.condominio_id
      WHERE ch.tecnico_id = $1
        AND ch.id <> $2
        AND (ch.status = 'em_atendimento'
             OR (ch.status = 'aberto' AND ch.tecnico_a_caminho_em IS NOT NULL))
      ORDER BY (ch.status = 'em_atendimento') DESC, ch.id
      LIMIT 1`,
    [tecnicoId, exceto || 0]
  );
  return r.rows[0] || null;
}

// A mesma frase nas duas rotas: quem lê é o técnico no celular, e ele precisa
// saber ONDE ficou o chamado preso, não só que existe um. O verbo muda com o
// estado — dizer "em atendimento" para quem só saiu de casa faria ele procurar
// uma O.S. que não existe.
function erroCompromissoEmAberto(aberto) {
  const onde = aberto.condominio_nome || aberto.titulo || ("chamado #" + aberto.id);
  const emCampo = aberto.status === "em_atendimento";
  return {
    error: (emCampo ? "Você ainda está em atendimento em " : "Você já está a caminho de ") + onde +
           (emCampo
             ? ". Finalize a O.S. (ou devolva o chamado para a fila) antes de pegar outro."
             : ". Conclua ou devolva esse chamado antes de pegar outro."),
    chamado_em_atendimento: {
      id: aberto.id,
      condominio_nome: aberto.condominio_nome || null,
      status: aberto.status,
    },
  };
}

// POST /chamados — cria chamado manualmente (admin, gerente, operador)
//
// ⚠️ `tecnico_id` É OPCIONAL E NASCEU DEPOIS (31/08/2026, pedido do Pedro:
// "quando fosse criar o chamado já desse para atribuir o técnico"). Antes o
// chamado nascia sempre sem ninguém e o operador tinha de achá-lo na fila para
// despachar — dois passos para uma decisão que, no telefone, já estava tomada.
//
// ⚠️ NÃO CONFUNDIR COM `responsavel_id`: aquele é o USUÁRIO interno que
// responde pelo chamado; este é o TÉCNICO de campo que vai ao prédio. São
// colunas diferentes e telas diferentes.
// GET /chamados/prioridades
//
// A régua do contrato, montada para a tela: as quatro prioridades com rótulo,
// enquadramento e PRAZO, mais o mapa categoria → prioridade.
//
// ⚠️ O PRAZO VEM DE `sla_definicoes`, NÃO DO HTML. Os botões P1–P4 do modal
// traziam "≤ 3h", "24-48h", "≤ 72h" escritos à mão — e o "24-48h" prometia uma
// janela que a cláusula 7 não dá (ela diz "até 48 horas"). Pior: editar o SLA
// em Configurações não mudava o que a tela dizia. Agora é uma fonte só.
//
// ⚠️ `adminOnly` e não `masterAdminOnly`: quem abre chamado precisa ler isto.
// A EDIÇÃO do SLA continua sendo do admin master, em `PATCH /admin/sla`.
//
// ⚠️ `sla_chegada_min` nulo é o P4 — "Agendamento" na minuta, não zero. A tela
// tem de dizer "conforme agenda", e para isso precisa distinguir nulo de 0.
router.get("/prioridades", authRequired, adminOnly, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT prioridade, ttfr_min, ttr_min, sla_chegada_min
         FROM sla_definicoes
        WHERE prioridade = ANY($1::varchar[])`,
      [PRIORIDADES]
    );
    const porId = Object.fromEntries(r.rows.map((x) => [x.prioridade, x]));
    return res.json({
      prioridades: PRIORIDADES.map((id) => ({
        id,
        rotulo: ENQUADRAMENTO[id].rotulo,
        enquadramento: ENQUADRAMENTO[id].enquadramento,
        plantao: ENQUADRAMENTO[id].plantao,
        sla_chegada_min: porId[id] ? porId[id].sla_chegada_min : null,
        ttfr_min: porId[id] ? porId[id].ttfr_min : null,
      })),
      categorias: CATEGORIAS.map((id) => ({
        id,
        rotulo: CATEGORIA_ROTULO[id],
        prioridade: CATEGORIA_PRIORIDADE[id] || "p3",
      })),
    });
  } catch (err) {
    console.error("[chamados] GET /prioridades:", err);
    return res.status(500).json({ error: "Erro ao buscar a régua de prioridade" });
  }
});

router.post("/", authRequired, adminOnly, async (req, res) => {
  const { titulo, descricao, categoria, prioridade, condominio_id, responsavel_id, tecnico_id,
          orcamento_id } = req.body || {};

  if (!titulo || typeof titulo !== "string" || !titulo.trim())
    return res.status(400).json({ error: "Título obrigatório" });
  if (!descricao || typeof descricao !== "string" || descricao.trim().length < 5)
    return res.status(400).json({ error: "Descreva o problema com pelo menos 5 caracteres" });
  if (categoria && !CATEGORIAS.includes(categoria))
    return res.status(400).json({ error: `categoria inválida` });
  if (prioridade && !PRIORIDADES.includes(prioridade))
    return res.status(400).json({ error: `prioridade inválida` });

  try {
    const tec = await resolverTecnico(tecnico_id);
    if (!tec.ok) return res.status(400).json({ error: tec.erro });

    // ⚠️ O CHAMADO QUE EXECUTA UM ORÇAMENTO (03/09/2026). A coluna
    // `chamados.orcamento_id` existe desde a migration 079, mas até aqui só a
    // rota do painel do OPERADOR a preenchia — o botão dentro da placa do
    // orçamento aprovado. Chamado aberto pelo admin, que é o caminho normal,
    // nascia sem vínculo nenhum: o técnico ia, fazia, fechava a O.S., e o
    // orçamento seguia em "Aprovados" dizendo "Pode executar" para sempre,
    // porque não havia uma linha no banco ligando o serviço ao documento.
    //
    // Relato do Pedro (03/09): *"um técnico foi ao condomínio fez o serviço,
    // tínhamos a O.S. no sistema porém estava lá em aprovados como se o
    // serviço ainda estivesse em aberto"*.
    let orcFinal = null;
    if (orcamento_id != null && orcamento_id !== "") {
      const oid = Number(orcamento_id);
      if (!Number.isInteger(oid) || oid <= 0) {
        return res.status(400).json({ error: "orcamento_id inválido" });
      }
      const orc = await pool.query(
        "SELECT id, status, condominio_id FROM orcamentos WHERE id = $1", [oid]
      );
      if (!orc.rows.length) return res.status(404).json({ error: "Orçamento não encontrado" });
      // Mesma porta, mesma tranca da rota do operador: um chamado que promete
      // executar um orçamento não aprovado é pior que um erro.
      if (orc.rows[0].status !== "aprovado") {
        return res.status(409).json({ error: "Este orçamento não está aprovado." });
      }
      // ⚠️ O PRÉDIO TEM DE SER O MESMO. Sem esta checagem, um clique errado no
      // modal amarra o serviço de um condomínio ao orçamento de outro — e o
      // erro não aparece em lugar nenhum até alguém cobrar a nota.
      const condoChamado = condominio_id ? Number(condominio_id) : null;
      if (orc.rows[0].condominio_id && orc.rows[0].condominio_id !== condoChamado) {
        return res.status(409).json({ error: "Este orçamento é de outro condomínio." });
      }
      orcFinal = oid;
    }

    // ⚠️ SEM PRIORIDADE NO CORPO, QUEM DECIDE É A CATEGORIA (03/09/2026) — e
    // não mais um "p3" fixo. A régua está no `prioridade.service.js`, ancorada
    // na cláusula 7 da minuta, e é a mesma que o painel do cliente usa desde
    // sempre. O painel do admin manda a prioridade explícita (a categoria
    // apenas MOVE o seletor lá, porque a cláusula 7.1.c prevê reclassificação
    // pela triagem); este default cobre quem não manda — integrações e o
    // corpo enxuto.
    const prioPedida = prioridade || prioridadeSugerida(categoria);
    let prioFinal = prioPedida;

    // Detecção de recorrência: mesma categoria no mesmo condomínio nos últimos
    // 30 dias → sobe 1 nível (P4→P3→P2→P1).
    //
    // ⚠️ ISSO ERA MUDO ATÉ 03/09/2026, e mudo é o pior jeito de uma regra
    // automática existir: o operador escolhia P2, o banco gravava P1 e a tela
    // não dizia nada — quem visse a fila depois concluiria que alguém tinha
    // errado a classificação. Agora a resposta carrega `prioridade_ajustada`,
    // e a tela conta o que aconteceu.
    let ajuste = null;
    if (categoria && condominio_id) {
      const recorrencia = await pool.query(
        `SELECT 1 FROM chamados
         WHERE condominio_id = $1 AND categoria = $2
           AND criado_em >= NOW() - INTERVAL '30 days'
           AND prioridade <> 'p4'
         LIMIT 1`,
        [Number(condominio_id), categoria]
      );
      if (recorrencia.rows.length > 0) {
        prioFinal = subirUmNivel(prioPedida);
        if (prioFinal !== prioPedida) {
          ajuste = {
            de: prioPedida,
            para: prioFinal,
            motivo: "recorrencia_30_dias",
            texto: "Já houve chamado desta categoria neste prédio nos últimos 30 dias — " +
                   "a prioridade subiu um nível.",
          };
        }
      }
    }

    // ⚠️ NASCER COM TÉCNICO MARCA O TTFR, e é a mesma regra do PATCH ("atribuir
    // técnico marca o TTFR, tirar o técnico não"). O relógio da primeira
    // resposta mede quanto a equipe demorou a responder; se o operador já
    // despachou no ato de abrir, a resposta foi imediata e o relógio nasce
    // parado. Deixá-lo correndo faria a fila cobrar uma resposta que já veio.
    //
    // ⚠️ `$7::int` NAS DUAS APARIÇÕES — o mesmo `$n` usado como valor de coluna
    // e dentro de uma comparação deduz tipos diferentes e o Postgres recusa a
    // query no parse (42P08). Ver CLAUDE.md.
    //
    // ⚠️ E O STATUS CONTINUA `aberto`. `em_atendimento` é do app do técnico
    // (`/iniciar-atendimento`, com GPS) — atribuir não é começar.
    const ins = await pool.query(
      `INSERT INTO chamados (condominio_id, titulo, descricao, prioridade, categoria, responsavel_id,
                             tecnico_id, primeira_resposta_em, status, orcamento_id)
       VALUES ($1, $2, $3, $4, $5, $6,
               $7::int, CASE WHEN $7::int IS NULL THEN NULL ELSE NOW() END, 'aberto', $8)
       RETURNING id, status, prioridade, categoria, titulo, descricao, condominio_id, responsavel_id,
                 tecnico_id, criado_em, orcamento_id`,
      [
        condominio_id ? Number(condominio_id) : null,
        titulo.trim().slice(0, 255),
        descricao.trim().slice(0, 4000),
        prioFinal,
        categoria || "outro",
        responsavel_id ? Number(responsavel_id) : null,
        tec.id,
        orcFinal,
      ]
    );
    const row = ins.rows[0];
    // Informa se houve bump de recorrência
    if (row.prioridade !== (prioridade || "p3")) {
      row._recorrencia_bump = true;
    }
    registrarCriacao({ chamadoId: row.id, alteradoPor: req.user.id });
    // A atribuição entra no histórico como qualquer outra, e de propósito: a
    // ficha responde "quem mandou o técnico e quando" da mesma forma, tenha
    // sido no nascimento ou no despacho depois. `antes` é o chamado que teria
    // existido sem a escolha — é o que torna a linha legível ("— → 3").
    if (row.tecnico_id) {
      registrarMudancas({
        chamadoId: row.id,
        antes: { tecnico_id: null },
        depois: { tecnico_id: row.tecnico_id },
        alteradoPor: req.user.id,
      });
    }
    // `prioridade_ajustada` só existe quando a recorrência mexeu — chave ausente
    // é o caso normal, e o front não precisa testar nada além da presença dela.
    return res.status(201).json(ajuste ? { ...row, prioridade_ajustada: ajuste } : row);
  } catch (e) {
    console.error("[chamados] POST /:", e);
    return res.status(500).json({ error: "Erro ao criar chamado" });
  }
});

// GET /chamados — lista chamados (com filtros opcionais)
router.get("/", authRequired, adminOnly, async (req, res) => {
  const { status, prioridade, categoria, condominio_id } = req.query;

  const conditions = [];
  const values = [];

  if (status) {
    values.push(status);
    conditions.push(`ch.status = $${values.length}`);
  }
  if (prioridade) {
    values.push(prioridade);
    conditions.push(`ch.prioridade = $${values.length}`);
  }
  if (categoria) {
    values.push(categoria);
    conditions.push(`ch.categoria = $${values.length}`);
  }
  if (condominio_id) {
    values.push(Number(condominio_id));
    conditions.push(`ch.condominio_id = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const result = await pool.query(
      `SELECT
         ch.id,
         ch.status,
         ch.prioridade,
         ch.categoria,
         ch.titulo,
         ch.descricao,
         ch.condominio_id,
         ch.tecnico_id,
         ch.criado_em,
         ch.atualizado_em,
         ch.fechado_em,
         ch.cancelado_em,
         ch.cancelado_motivo,
         ch.primeira_resposta_em,
         ch.tecnico_a_caminho_em,
         ch.tecnico_chegou_em,
         ch.escritorio_motivo, ch.escritorio_em,
         (SELECT nome FROM usuarios WHERE id = ch.escritorio_por) AS escritorio_por_nome,
         ch.pede_escritorio_motivo, ch.pede_escritorio_em,
         (SELECT nome FROM usuarios WHERE id = ch.pede_escritorio_por) AS pede_escritorio_por_nome,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         u.nome  AS responsavel_nome,
         t.nome  AS tecnico_nome,
         cw.telefone AS cliente_telefone,
         cw.nome     AS cliente_nome,
         os.id       AS ordem_servico_id,
         ch.avaliacao_nota,
         os.orcamento_necessario,
         os.orcamento_observacoes,
         os.finalizada_em       AS os_finalizada_em,
         ch.plano_manutencao_id,
         pm.titulo               AS plano_titulo,
         -- Fase 8B: SLA estourado em tempo real
         -- sla_ttfr_estourado: sem resposta + passou do ttfr_min da prioridade
         --
         -- ⚠️ PREVENTIVA NAO TEM O QUE RESPONDER (14/09/2026).
         -- (Sem crase nos comentarios desta query: template literal. CLAUDE.md.)
         --
         -- TTFR mede demanda reativa: alguem pede, o relogio comeca. Chamado
         -- nascido de plano de manutencao nao tem pedido — tem calendario, e o
         -- job o abriu sozinho na data que ja estava combinada. Com ttfr_min de
         -- 1440 no P4, 24h depois cada preventiva do mes acendia "⚠ SLA" na
         -- tela de Chamados — por sistematico, o selo que devia gritar virava
         -- papel de parede.
         --
         -- A pagina de Alertas ja cortava a preventiva desde 08/09, e pela
         -- mesma regra da origem (_alContaComoAlerta no admin.js, coberto por
         -- scripts/testes/alertas-so-o-que-e-alerta.test.js). O que faltava era
         -- a flag nao nascer verdadeira aqui. O filtro de la fica: duas telas,
         -- duas defesas.
         --
         -- A propria clausula 7 ja dizia isso do outro lado: o P4 tem
         -- sla_chegada_min NULL porque e "agendamento". O TTFR foi o unico dos
         -- tres relogios que ficou com numero.
         --
         -- ⚠️ O CORTE E POR ORIGEM, NAO POR PRIORIDADE — mesma regra da fila do
         -- operador (ver operador.routes.js). Preventiva e P4, mas melhoria e
         -- manutencao pedidas por gente tambem sao: zerar o P4 inteiro tiraria
         -- o retorno devido a quem abriu o pedido.
         --
         -- ⚠️ PREVENTIVA NAO TEM SLA NENHUM (15/12/2026, decisao do Pedro).
         -- O sla_ttr_risco tambem valia para ela, contado da abertura: o job
         -- abre as do mes no dia 1, o ttr_min do P4 e 19400 (13,5 dias), e em
         -- 14/12 as 59 preventivas de dezembro viraram "fora do prazo" juntas
         -- — 59 predios vermelhos no mapa, nenhum atrasado de verdade. A
         -- preventiva tem relogio proprio: o mes (competencia), o atrasada
         -- do plano (_pmAtrasada, amarelo no mapa) e a virada do mes.
         -- O corte e no JOIN do sla_definicoes (plano_manutencao_id IS NULL),
         -- igual em todas as consultas de prazo: sem linha de SLA, nenhum dos
         -- relogios corre. O P4 de verdade (pedido por gente) segue igual.
         CASE WHEN ch.status IN ('aberto', 'em_atendimento')
                   AND ch.plano_manutencao_id IS NULL
                   AND ch.primeira_resposta_em IS NULL
                   AND sd.ttfr_min IS NOT NULL
                   AND ch.criado_em < NOW() - (sd.ttfr_min || ' minutes')::interval
              THEN true ELSE false END AS sla_ttfr_estourado,
         -- sla_ttr_risco: não fechado + passou do ttr_min (ainda que já respondido)
         CASE WHEN ch.status IN ('aberto', 'em_atendimento')
                   AND sd.ttr_min IS NOT NULL
                   AND ch.criado_em < NOW() - (sd.ttr_min || ' minutes')::interval
              THEN true ELSE false END AS sla_ttr_risco,
         sd.ttfr_min AS sla_ttfr_min,
         sd.ttr_min  AS sla_ttr_min
       FROM chamados ch
       LEFT JOIN condominios c  ON c.id  = ch.condominio_id
       LEFT JOIN usuarios u     ON u.id  = ch.responsavel_id
       LEFT JOIN tecnicos t     ON t.id  = ch.tecnico_id
       LEFT JOIN conversas_whatsapp cv ON cv.id = ch.conversa_id
       LEFT JOIN clientes_whatsapp cw  ON cw.id = cv.cliente_whatsapp_id
       LEFT JOIN ordens_servico os     ON os.chamado_id = ch.id
       LEFT JOIN planos_manutencao pm  ON pm.id = ch.plano_manutencao_id
       LEFT JOIN sla_definicoes sd     ON sd.prioridade = ch.prioridade AND ch.plano_manutencao_id IS NULL
       ${where}
       ORDER BY ch.criado_em DESC
       LIMIT 200`,
      values
    );

    return res.json(result.rows);
  } catch (err) {
    console.error("[chamados] GET /chamados:", err);
    return res.status(500).json({ error: "Erro ao buscar chamados" });
  }
});

// GET /chamados/meus — chamados atribuídos ao técnico autenticado (app mobile)
// Resolve `tecnicos.id` via `tecnicos.usuario_id = req.user.id`.
// Filtros opcionais:
//   ?status=aberto,em_atendimento  (csv)
//   ?abertos=1  (atalho: status NOT IN ('fechado','cancelado'))
//   ?desde=ISO  (criado_em >= desde)
router.get("/meus", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }

  try {
    const tec = await pool.query(
      `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
      [req.user.id]
    );
    if (tec.rows.length === 0) {
      return res.status(403).json({ error: "Sua conta não está vinculada a um técnico ativo" });
    }
    const tecnicoId = tec.rows[0].id;

    const conditions = ["ch.tecnico_id = $1"];
    const values = [tecnicoId];

    if (req.query.status) {
      const statuses = String(req.query.status)
        .split(",")
        .map((s) => s.trim())
        .filter((s) => ["aberto", "em_atendimento", "fechado"].includes(s));
      if (statuses.length) {
        values.push(statuses);
        conditions.push(`ch.status = ANY($${values.length}::text[])`);
      }
    } else if (req.query.abertos === "1") {
      // Cancelado não é "aberto": o chamado saiu da fila. Sem isto o chamado
      // que o admin cancelou continuava na tela do técnico pedindo atendimento.
      conditions.push(`ch.status NOT IN ('fechado', 'cancelado')`);
    }

    if (req.query.desde) {
      const d = new Date(req.query.desde);
      if (!isNaN(d.getTime())) {
        values.push(d);
        conditions.push(`ch.criado_em >= $${values.length}`);
      }
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    const result = await pool.query(
      `SELECT
         ch.id,
         ch.status,
         ch.prioridade,
         ch.categoria,
         ch.titulo,
         ch.descricao,
         ch.condominio_id,
         ch.tecnico_id,
         ch.criado_em,
         ch.atualizado_em,
         ch.fechado_em,
         ch.tecnico_a_caminho_em,
         ch.tecnico_chegou_em,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.endereco AS condominio_endereco,
         c.bairro   AS condominio_bairro,
         c.cidade   AS condominio_cidade,
         c.uf       AS condominio_uf,
         c.lat      AS condominio_lat,
         c.lng      AS condominio_lng,
         cw.telefone AS cliente_telefone,
         cw.nome     AS cliente_nome,
         -- ⚠️ DE ONDE VEIO O CHAMADO, e a lista precisava disto para separar
         -- preventiva do resto (04/09/2026, pedido do Pedro: "na tela de
         -- chamados do admin separe preventiva do restante, porque hoje esta
         -- poluindo"). O campo existe na tabela e no GET /chamados/:id desde
         -- sempre; era a LISTAGEM que nao o trazia, entao o front nao tinha
         -- como distinguir e mostrava tudo junto.
         --
         -- ⚠️ NAO E FILTRO DE PRIORIDADE: preventiva e P4, mas nem todo P4 e
         -- preventiva. Quem manda e a ORIGEM. Mesma decisao do filtro da fila
         -- do turno, no operador.routes.js.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         ch.plano_manutencao_id,
         -- O escritorio pediu nova assinatura da O.S. deste chamado (088).
         -- O chamado esta fechado, mas volta para a aba Hoje do tecnico ate
         -- a assinatura chegar.
         os.id                    AS ordem_servico_id,
         os.assinatura_refazer_em AS os_assinatura_refazer_em,
         -- Devolvida para corrigir (115): tambem volta para Hoje.
         os.correcao_pedida_em    AS os_correcao_pedida_em,
         -- O app novo (26/11/2026) mostra o Historico por dia, com o numero
         -- e o resultado de cada O.S., e a fila de Hoje com o prazo. O APK
         -- antigo ignora estes campos.
         os.numero                AS os_numero,
         os.servico_realizado     AS os_resultado,
         os.finalizada_em         AS os_finalizada_em,
         sd.ttr_min               AS sla_ttr_min
       FROM chamados ch
       LEFT JOIN condominios c ON c.id = ch.condominio_id
       LEFT JOIN conversas_whatsapp cv ON cv.id = ch.conversa_id
       LEFT JOIN clientes_whatsapp cw  ON cw.id = cv.cliente_whatsapp_id
       LEFT JOIN ordens_servico os     ON os.chamado_id = ch.id
       LEFT JOIN sla_definicoes sd     ON sd.prioridade = ch.prioridade AND ch.plano_manutencao_id IS NULL
       ${where}
       ORDER BY
         CASE ch.status
           WHEN 'em_atendimento' THEN 0
           WHEN 'aberto' THEN 1
           ELSE 2
         END,
         CASE ch.prioridade
           WHEN 'p1' THEN 0
           WHEN 'p2' THEN 1
           WHEN 'p3' THEN 2
           WHEN 'p4' THEN 3
           ELSE 4
         END,
         ch.criado_em DESC
       LIMIT 500`,
      values
    );

    return res.json(result.rows);
  } catch (err) {
    console.error("[chamados] GET /chamados/meus:", err);
    return res.status(500).json({ error: "Erro ao buscar chamados" });
  }
});

// GET /chamados/meus/:id — detalhe do chamado pro técnico autenticado.
// Inclui: chamado completo + reservatórios do condomínio + última leitura +
// O.S. vinculada (se houver) + últimas mensagens WhatsApp (se houver).
router.get("/meus/:id", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  try {
    const tec = await pool.query(
      `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
      [req.user.id]
    );
    if (tec.rows.length === 0) {
      return res.status(403).json({ error: "Sua conta não está vinculada a um técnico ativo" });
    }
    const tecnicoId = tec.rows[0].id;

    const chRes = await pool.query(
      `SELECT
         ch.id, ch.status, ch.prioridade, ch.categoria,
         ch.titulo, ch.descricao,
         ch.condominio_id, ch.tecnico_id, ch.conversa_id,
         os.id AS ordem_servico_id,
         ch.criado_em, ch.atualizado_em, ch.fechado_em,
         ch.tecnico_a_caminho_em, ch.tecnico_chegou_em,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.endereco AS condominio_endereco,
         c.bairro   AS condominio_bairro,
         c.cidade   AS condominio_cidade,
         c.uf       AS condominio_uf,
         c.cep      AS condominio_cep,
         c.lat      AS condominio_lat,
         c.lng      AS condominio_lng,
         c.telefone AS condominio_telefone,
         c.responsavel AS condominio_responsavel,
         cw.telefone AS cliente_telefone,
         cw.nome     AS cliente_nome,
         -- O mesmo prazo da lista (26/11/2026), senão a lista diz "vence em
         -- 45 h" e o chamado aberto diz outra coisa.
         sd.ttr_min  AS sla_ttr_min
       FROM chamados ch
       LEFT JOIN condominios c ON c.id = ch.condominio_id
       LEFT JOIN conversas_whatsapp cv ON cv.id = ch.conversa_id
       LEFT JOIN clientes_whatsapp cw  ON cw.id = cv.cliente_whatsapp_id
       LEFT JOIN ordens_servico os     ON os.chamado_id = ch.id
       LEFT JOIN sla_definicoes sd     ON sd.prioridade = ch.prioridade AND ch.plano_manutencao_id IS NULL
       WHERE ch.id = $1 AND ch.tecnico_id = $2`,
      [id, tecnicoId]
    );

    if (chRes.rows.length === 0) {
      return res.status(404).json({ error: "Chamado não encontrado ou não atribuído a você" });
    }
    const chamado = chRes.rows[0];

    // Reservatórios + última leitura (limite 5 min sem leitura = offline)
    let reservatorios = [];
    if (chamado.condominio_id) {
      const r = await pool.query(
        `SELECT
           r.id, r.nome, r.tipo, r.device_id, r.altura_total_m,
           ul.nivel         AS ultima_nivel,
           ul.nivel_pct     AS ultima_nivel_pct,
           ul.bomba_ligada  AS ultima_bomba_ligada,
           ul.criado_em     AS ultima_criado_em,
           CASE
             WHEN r.last_seen IS NULL THEN true
             WHEN (NOW() - r.last_seen) > interval '15 minutes' THEN true
             ELSE false
           END AS offline,
           COALESCE(a.alertas_abertos_count, 0) AS alertas_abertos_count
         FROM reservatorios r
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
           WHERE device_id = r.device_id AND status = 'aberto'
         ) a ON true
         WHERE r.condominio_id = $1
         ORDER BY r.id`,
        [chamado.condominio_id]
      );
      reservatorios = r.rows;
    }

    // O.S. vinculada
    let ordemServico = null;
    if (chamado.ordem_servico_id) {
      const os = await pool.query(
        `SELECT id, numero, chegada_em, chegada_lat, chegada_lng,
                saida_em, finalizada_em,
                recebido_nome, recebido_tipo,
                assinatura_refazer_em, assinatura_refeita_em,
                correcao_pedida_em, correcao_motivo, observacoes
         FROM ordens_servico WHERE chamado_id = $1`,
        [chamado.id]
      );
      ordemServico = os.rows[0] || null;
    }

    // Últimas 10 mensagens da conversa WhatsApp (se houver)
    let mensagens = [];
    if (chamado.conversa_id) {
      const m = await pool.query(
        `SELECT direcao, tipo, conteudo, ia_resumo, criado_em
         FROM mensagens_whatsapp
         WHERE conversa_id = $1
         ORDER BY criado_em DESC
         LIMIT 10`,
        [chamado.conversa_id]
      );
      mensagens = m.rows.reverse();
    }

    // Última visita a este prédio (26/11/2026): a O.S. finalizada mais
    // recente do condomínio, de qualquer técnico, fora a deste chamado. O
    // técnico chega sabendo o que já foi feito lá.
    let ultimaVisita = null;
    if (chamado.condominio_id) {
      const uv = await pool.query(
        `SELECT os.numero, os.finalizada_em, os.servico_realizado,
                os.tipos_servico, LEFT(os.observacoes, 160) AS observacoes,
                t.nome AS tecnico_nome
           FROM ordens_servico os
           LEFT JOIN tecnicos t ON t.id = os.tecnico_id
          WHERE os.condominio_id = $1
            AND os.finalizada_em IS NOT NULL
            AND os.chamado_id IS DISTINCT FROM $2
          ORDER BY os.finalizada_em DESC
          LIMIT 1`,
        [chamado.condominio_id, chamado.id]
      );
      ultimaVisita = uv.rows[0] || null;
    }

    return res.json({
      ...chamado, reservatorios, ordem_servico: ordemServico, mensagens,
      ultima_visita: ultimaVisita,
    });
  } catch (err) {
    console.error("[chamados] GET /chamados/meus/:id:", err);
    return res.status(500).json({ error: "Erro ao buscar chamado" });
  }
});

// ============================================================
// Mensagens do chamado para o técnico (thread cliente↔técnico).
// Persistidas em alerta_comentarios (alerta_origem='chamado').
// Acesso só para o técnico atribuído ao chamado.
// ============================================================

async function _tecnicoDoChamado(userId, chamadoId) {
  const tec = await pool.query(
    `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
    [userId]
  );
  if (tec.rows.length === 0) return null;
  const tecnicoId = tec.rows[0].id;

  const ch = await pool.query(
    `SELECT id FROM chamados WHERE id = $1 AND tecnico_id = $2 LIMIT 1`,
    [chamadoId, tecnicoId]
  );
  if (ch.rows.length === 0) return null;
  return tecnicoId;
}

// GET /chamados/meus/:id/mensagens
router.get("/meus/:id/mensagens", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    const tecnicoId = await _tecnicoDoChamado(req.user.id, id);
    if (!tecnicoId) return res.status(404).json({ error: "Chamado não encontrado" });

    const r = await pool.query(
      `SELECT c.id, c.texto, c.foto_url, c.criado_em,
              c.autor_id, u.nome AS autor_nome, u.role AS autor_role
       FROM alerta_comentarios c
       LEFT JOIN usuarios u ON u.id = c.autor_id
       WHERE c.alerta_origem = 'chamado' AND c.alerta_id = $1
       ORDER BY c.criado_em ASC`,
      [id]
    );
    return res.json(r.rows);
  } catch (e) {
    console.error("[chamados] GET /meus/:id/mensagens:", e);
    return res.status(500).json({ error: "Erro ao buscar mensagens" });
  }
});

// POST /chamados/meus/:id/mensagens   body: { texto?, foto_base64? }
router.post("/meus/:id/mensagens", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  const { texto, foto_base64 } = req.body || {};
  const t = texto && typeof texto === "string" ? texto.trim() : "";
  if (!t && !foto_base64) return res.status(400).json({ error: "Envie texto ou foto" });
  if (t.length > 2000) return res.status(400).json({ error: "Texto muito longo (máx 2000)" });

  try {
    const tecnicoId = await _tecnicoDoChamado(req.user.id, id);
    if (!tecnicoId) return res.status(404).json({ error: "Chamado não encontrado" });

    let fotoUrl = null;
    if (foto_base64) {
      try {
        ({ url: fotoUrl } = await salvarFotoMensagemChamado(id, foto_base64));
      } catch (e) {
        const code = e.code === "muito_grande" ? 413 : 400;
        return res.status(code).json({ error: e.message });
      }
    }

    const ins = await pool.query(
      `INSERT INTO alerta_comentarios (alerta_origem, alerta_id, autor_id, texto, foto_url)
       VALUES ('chamado', $1, $2, $3, $4)
       RETURNING id, texto, foto_url, criado_em, autor_id`,
      [id, req.user.id, t || null, fotoUrl]
    );
    const row = ins.rows[0];
    // Fase 8A: técnico mandando msg conta como primeira resposta humana.
    pool.query(
      `UPDATE chamados SET primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()) WHERE id = $1`,
      [id]
    ).catch((e) => console.error("[chamados] hook primeira_resposta_em msg-tec:", e.message));
    return res.status(201).json({
      ...row,
      autor_nome: req.user.nome || null,
      autor_role: req.user.role || "tecnico",
    });
  } catch (e) {
    console.error("[chamados] POST /meus/:id/mensagens:", e);
    return res.status(500).json({ error: "Erro ao enviar mensagem" });
  }
});

// POST /chamados/:id/iniciar-atendimento — técnico inicia atendimento.
// Recebe {lat?, lng?, precisao_m?} — a coordenada é OPCIONAL desde 11/09/2026
// (o porquê está no bloco de validação). Idempotente: se já existe O.S. pra esse
// chamado (UNIQUE em ordens_servico.chamado_id), retorna ela. Caso contrário
// muda status pra em_atendimento e cria O.S. rascunho com chegada_em/lat/lng.
router.post("/:id/iniciar-atendimento", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }

  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  // ⚠️ A COORDENADA DEIXOU DE SER OBRIGATÓRIA EM 11/09/2026, de propósito.
  //
  // Ela nasceu obrigatória como prova de presença física: `em_atendimento` diz
  // "tem gente no prédio agora", e por isso o `PATCH /chamados/:id` recusa esse
  // status até hoje — não pode haver caminho sem evidência (decisions.md).
  // Só que a bomba mora em casa de máquinas e subsolo, que é exatamente onde o
  // sinal não chega. Na prática a regra travava o técnico honesto sem sinal e
  // não segurava ninguém disposto a mentir com o app aberto na calçada: o app
  // aceita posição em cache de qualquer idade e aqui nunca se conferiu a
  // coordenada contra o endereço do condomínio.
  //
  // Agora a ausência é INFORMAÇÃO, não bloqueio: `chegada_lat/lng` ficam NULL
  // (a coluna já aceitava — migration 015) e a ficha da O.S. no admin mostra
  // "sem GPS" em vez de omitir a linha. Quem quiser a garantia de presença de
  // verdade precisa comparar coordenada com endereço; recusar o atendimento
  // quando ela falta nunca foi essa garantia.
  //
  // O par continua indivisível: `lat` sem `lng` é payload quebrado, não
  // "sem GPS" — por isso os dois, ou nenhum.
  const { lat, lng, precisao_m } = req.body || {};
  const semGeo = (lat === undefined || lat === null || lat === "") &&
                 (lng === undefined || lng === null || lng === "");
  let latN = null;
  let lngN = null;
  if (!semGeo) {
    latN = Number(lat);
    lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN)) {
      return res.status(400).json({
        error: "lat/lng inválidos — envie os dois como número, ou nenhum dos dois",
      });
    }
    if (latN < -90 || latN > 90 || lngN < -180 || lngN > 180) {
      return res.status(400).json({ error: "lat/lng fora de range" });
    }
  }

  const client = await pool.connect();
  try {
    const tec = await client.query(
      `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
      [req.user.id]
    );
    if (tec.rows.length === 0) {
      return res.status(403).json({ error: "Sua conta não está vinculada a um técnico ativo" });
    }
    const tecnicoId = tec.rows[0].id;

    const ch = await client.query(
      `SELECT id, status, prioridade, categoria, responsavel_id,
              condominio_id, tecnico_id
       FROM chamados WHERE id = $1`,
      [id]
    );
    if (ch.rows.length === 0) {
      return res.status(404).json({ error: "Chamado não encontrado" });
    }
    const chamado = ch.rows[0];
    const antesIniciar = {
      status: chamado.status,
      prioridade: chamado.prioridade,
      categoria: chamado.categoria,
      responsavel_id: chamado.responsavel_id,
      tecnico_id: chamado.tecnico_id,
      condominio_id: chamado.condominio_id,
    };
    if (chamado.tecnico_id !== tecnicoId) {
      return res.status(403).json({ error: "Chamado não está atribuído a você" });
    }
    if (chamado.status === "fechado") {
      return res.status(400).json({ error: "Chamado já fechado" });
    }

    // Um atendimento por vez (ver `atendimentoEmAberto` no topo do arquivo).
    // ⚠️ `exceto: id` é o que preserva a IDEMPOTÊNCIA desta rota: reenviar
    // `iniciar-atendimento` do chamado que ELE JÁ está atendendo tem de seguir
    // devolvendo a O.S. existente, e não 409 — o app reenvia em reconexão.
    const ocupado = await compromissoEmAberto(client, tecnicoId, id);
    if (ocupado) {
      return res.status(409).json(erroCompromissoEmAberto(ocupado));
    }

    await client.query("BEGIN");

    // Idempotência: UNIQUE em ordens_servico.chamado_id garante 1:1.
    // Se já existe O.S., retorna ela sem criar outra.
    const existing = await client.query(
      `SELECT id, numero, chegada_em, chegada_lat, chegada_lng, finalizada_em
       FROM ordens_servico WHERE chamado_id = $1`,
      [id]
    );
    let osRow = existing.rows[0] || null;

    if (!osRow) {
      const novaOs = await client.query(
        `INSERT INTO ordens_servico
           (numero, chamado_id, condominio_id, tecnico_id,
            chegada_em, chegada_lat, chegada_lng)
         VALUES (
           'OS-' || EXTRACT(YEAR FROM NOW())::text || '-' || LPAD(nextval('os_numero_seq')::text, 4, '0'),
           $1, $2, $3,
           NOW(), $4, $5
         )
         RETURNING id, numero, chegada_em, chegada_lat, chegada_lng, finalizada_em`,
        [id, chamado.condominio_id, tecnicoId, latN, lngN]
      );
      osRow = novaOs.rows[0];

      await client.query(
        `UPDATE chamados
            SET status = 'em_atendimento',
                primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
                atualizado_em = NOW()
          WHERE id = $1`,
        [id]
      );
    } else if (chamado.status !== "em_atendimento") {
      // O.S. já existe (foi criada manualmente ou ficou pendente),
      // mas chamado ainda não está em_atendimento — só atualiza status.
      await client.query(
        `UPDATE chamados
            SET status = 'em_atendimento',
                primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
                atualizado_em = NOW()
          WHERE id = $1`,
        [id]
      );
    }

    // Também grava a primeira posição em tecnico_localizacoes
    // (independe se o tracking contínuo subiu — ao menos a chegada fica).
    //
    // ⚠️ Só quando há coordenada. `tecnico_localizacoes.lat/lng` são NOT NULL
    // (migration 016): mandar NULL aqui estoura a query, cai no catch e o
    // ROLLBACK desfaz a O.S. que acabou de nascer — o atendimento sem GPS
    // falharia inteiro por causa de uma escrita acessória.
    const precN = precisao_m != null ? Number(precisao_m) : null;
    if (!semGeo) await client.query(
      `INSERT INTO tecnico_localizacoes
         (tecnico_id, lat, lng, precisao_m, capturada_em, atualizada_em)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       ON CONFLICT (tecnico_id) DO UPDATE SET
         lat = EXCLUDED.lat, lng = EXCLUDED.lng,
         precisao_m = EXCLUDED.precisao_m,
         capturada_em = NOW(), atualizada_em = NOW()`,
      [tecnicoId, latN, lngN, Number.isFinite(precN) ? precN : null]
    );

    // Audit log: status transitou pra em_atendimento (se de fato mudou).
    const depoisIniciar = { ...antesIniciar, status: "em_atendimento" };
    await registrarMudancas({
      client,
      chamadoId: id,
      antes: antesIniciar,
      depois: depoisIniciar,
      alteradoPor: req.user.id,
    });

    await client.query("COMMIT");

    return res.json({
      chamado_id: id,
      status: "em_atendimento",
      ordem_servico: osRow,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[chamados] POST /:id/iniciar-atendimento:", err);
    return res.status(500).json({ error: "Erro ao iniciar atendimento" });
  } finally {
    client.release();
  }
});

// POST /chamados/:id/devolver — técnico devolve o chamado para a fila.
//
// ⚠️ ACEITAR NÃO PODE SER PORTA DE MÃO ÚNICA (11/09/2026, pedido do Pedro:
// "o técnico está no condomínio, não consegue finalizar, e hoje não dá para
// cancelar — o chamado fica em atendimento até ele conseguir voltar").
// Sem esta rota o único caminho para fora do `em_atendimento` era finalizar a
// O.S. — ou seja, AFIRMAR que o serviço foi feito. O chamado ficava mentindo
// "em atendimento" por dias, segurando o técnico na fila de trabalho do painel
// ao vivo e o prédio fora da fila de despacho.
//
// Vale em QUALQUER ponto: a caminho ou já em atendimento. Exige motivo.
//
// O que ele faz, e por quê cada coisa:
//  - `status` volta a `aberto` e `tecnico_id` vira NULL → o chamado volta para
//    a fila e outro técnico pode pegá-lo.
//  - `tecnico_a_caminho_em` é LIMPO. É o campo que o app do técnico lê para
//    decidir o botão (`configurarCTA` em `app/public/app.js`): mantê-lo faria o
//    próximo técnico abrir o chamado já vendo "Iniciar atendimento" sem ter
//    saído de casa.
//  - `tecnico_chegou_em` e `primeira_resposta_em` FICAM. Se um técnico chegou
//    de verdade dentro do prazo da cláusula 7, o SLA de chegada foi cumprido;
//    zerar isso seria reescrever a história a favor da empresa.
//  - A O.S. rascunho é APAGADA (decisão do Pedro, 11/09/2026). Ela tem UNIQUE
//    em `chamado_id`: deixá-la colada travaria o `/iniciar-atendimento` do
//    próximo técnico, e mantê-la faria ele herdar chegada e GPS de outra
//    pessoa. Filhas (`os_fotos`, `os_pecas`) saem por CASCADE; quem só aponta
//    (`orcamentos.os_id`, `equipamentos`, planos) vira NULL.
//  - **O cliente não é avisado** (decisão do Pedro, 11/09/2026): sem
//    notificação e sem motivo no painel dele — ao contrário do cancelamento,
//    onde o motivo VAI para o cliente. Isto aqui é rodízio interno de equipe.
//    O que ele vê é o chamado voltar a "Aberto" sem técnico.
router.post("/:id/devolver", authRequired, async (req, res) => {
  if (req.user.role !== "tecnico") {
    return res.status(403).json({ error: "Apenas técnicos" });
  }

  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  const motivo = String((req.body || {}).motivo || "").trim();
  if (motivo.length < 5) {
    return res.status(400).json({ error: "Informe o motivo (mínimo 5 caracteres)" });
  }

  const client = await pool.connect();
  try {
    const tec = await client.query(
      `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
      [req.user.id]
    );
    if (tec.rows.length === 0) {
      return res.status(403).json({ error: "Sua conta não está vinculada a um técnico ativo" });
    }
    const tecnicoId = tec.rows[0].id;

    const ch = await client.query(
      `SELECT id, status, prioridade, categoria, responsavel_id,
              condominio_id, tecnico_id
       FROM chamados WHERE id = $1`,
      [id]
    );
    if (ch.rows.length === 0) {
      return res.status(404).json({ error: "Chamado não encontrado" });
    }
    const chamado = ch.rows[0];
    if (chamado.tecnico_id !== tecnicoId) {
      return res.status(403).json({ error: "Chamado não está atribuído a você" });
    }
    if (chamado.status === "fechado" || chamado.status === "cancelado") {
      return res.status(409).json({ error: `Chamado já está ${chamado.status}` });
    }

    await client.query("BEGIN");

    // A O.S. rascunho morre junto. A finalizada não: a essa altura o serviço
    // foi prestado e o chamado não deveria mais estar aberto — devolver aqui
    // apagaria um atendimento que aconteceu.
    const os = await client.query(
      `SELECT id, numero, finalizada_em FROM ordens_servico WHERE chamado_id = $1`,
      [id]
    );
    const osRow = os.rows[0] || null;
    if (osRow && osRow.finalizada_em) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "A O.S. deste chamado já foi finalizada — não é possível devolver",
      });
    }
    if (osRow) {
      // Motivo que fica na cópia em registros_apagados (migration 089).
      await client.query("SELECT set_config('app.contexto', $1, true)", [
        `devolução do chamado ${id} pelo técnico ${tecnicoId} (O.S. rascunho)`,
      ]);
      await client.query(`DELETE FROM ordens_servico WHERE id = $1`, [osRow.id]);
    }

    const upd = await client.query(
      `UPDATE chamados
          SET status               = 'aberto',
              tecnico_id           = NULL,
              tecnico_a_caminho_em = NULL,
              atualizado_em        = NOW()
        WHERE id = $1
        RETURNING id, status, prioridade, categoria, responsavel_id,
                  condominio_id, tecnico_id`,
      [id]
    );

    await registrarMudancas({
      client,
      chamadoId: id,
      antes: {
        status: chamado.status,
        prioridade: chamado.prioridade,
        categoria: chamado.categoria,
        responsavel_id: chamado.responsavel_id,
        tecnico_id: chamado.tecnico_id,
        condominio_id: chamado.condominio_id,
      },
      depois: upd.rows[0],
      alteradoPor: req.user.id,
    });

    // A linha que conta O PORQUÊ. `registrarMudancas` só sabe dizer que o
    // status voltou e o técnico saiu — sem esta, o histórico do admin mostraria
    // a devolução como se fosse uma desatribuição qualquer do painel.
    await client.query(
      `INSERT INTO historico_chamados
         (chamado_id, campo_alterado, valor_anterior, valor_novo, alterado_por)
       VALUES ($1, 'devolvido', $2, $3, $4)`,
      [id, osRow ? osRow.numero : null, motivo, req.user.id]
    );

    await client.query("COMMIT");

    return res.json({
      chamado_id: id,
      status: "aberto",
      os_descartada: osRow ? osRow.numero : null,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[chamados] POST /:id/devolver:", err);
    return res.status(500).json({ error: "Erro ao devolver o chamado" });
  } finally {
    client.release();
  }
});

// GET /chamados/:id/historico — timeline cronológica de mudanças do chamado.
// Retorna linhas de historico_chamados + nome do autor (LEFT JOIN usuarios).
// alterado_por = NULL significa "sistema" (IA, jobs).
// ═══ O escritório e o turno conversando pelo chamado (migration 098) ═══
//
// PUT/DELETE /chamados/:id/escritorio      — "Pedido do escritório" (gestão)
// PUT/DELETE /chamados/:id/pede-escritorio — "Precisa do escritório" (o turno
//                                            marca; quem resolve é qualquer um
//                                            do adminOnly: o turno desfaz o que
//                                            marcou por engano, o escritório dá
//                                            como resolvido)
//
// ⚠️ O pedido do escritório NÃO reordena a fila do turno: ela é ordenada pelo
// prazo que estoura primeiro, e essa é a tese da tela (painel-operador.md). A
// marca é um selo com o motivo, nada mais. Quem quer mais pressa sobe a
// prioridade, que já muda o prazo.
//
// Só chamado em aberto recebe marca (fechado ou cancelado: 409). Marcar e
// desmarcar ficam no historico_chamados.
const _MARCAS = {
  escritorio:        { col: "escritorio",      campo: "pedido_escritorio" },
  "pede-escritorio": { col: "pede_escritorio", campo: "precisa_escritorio" },
};

async function _marcar(req, res, tipo, ligar) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });
  const m = _MARCAS[tipo];
  const motivo = String(req.body?.motivo || "").trim();
  if (ligar && !motivo) return res.status(400).json({ error: "Escreva o motivo." });
  if (ligar && motivo.length > 300) return res.status(400).json({ error: "Motivo com mais de 300 caracteres." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const a = await client.query(
      `SELECT status, ${m.col}_motivo AS motivo FROM chamados WHERE id = $1 FOR UPDATE`, [id]);
    if (!a.rows.length) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Chamado não encontrado" }); }
    const antes = a.rows[0];
    if (ligar && !["aberto", "em_atendimento"].includes(antes.status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Este chamado não está mais em aberto." });
    }
    if (!ligar && !antes.motivo) { await client.query("ROLLBACK"); return res.json({ ok: true, ja_estava: true }); }
    if (ligar) {
      await client.query(
        `UPDATE chamados SET ${m.col}_motivo = $2::varchar, ${m.col}_por = $3::int, ${m.col}_em = NOW(), atualizado_em = NOW()
          WHERE id = $1`, [id, motivo, req.user.id]);
    } else {
      await client.query(
        `UPDATE chamados SET ${m.col}_motivo = NULL, ${m.col}_por = NULL, ${m.col}_em = NULL, atualizado_em = NOW()
          WHERE id = $1`, [id]);
    }
    await client.query(
      `INSERT INTO historico_chamados (chamado_id, campo_alterado, valor_anterior, valor_novo, alterado_por)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, m.campo, antes.motivo || null, ligar ? motivo : null, req.user.id]);
    await client.query("COMMIT");
    return res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`[chamados] ${ligar ? "PUT" : "DELETE"} /:id/${tipo}:`, err);
    return res.status(500).json({ error: "Erro ao gravar a marca do chamado" });
  } finally {
    client.release();
  }
}

router.put("/:id/escritorio", authRequired, gestaoOnly, (req, res) => _marcar(req, res, "escritorio", true));
router.delete("/:id/escritorio", authRequired, gestaoOnly, (req, res) => _marcar(req, res, "escritorio", false));
router.put("/:id/pede-escritorio", authRequired, adminOnly, (req, res) => _marcar(req, res, "pede-escritorio", true));
router.delete("/:id/pede-escritorio", authRequired, adminOnly, (req, res) => _marcar(req, res, "pede-escritorio", false));

router.get("/:id/historico", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }
  try {
    const r = await pool.query(
      `SELECT h.id, h.campo_alterado, h.valor_anterior, h.valor_novo,
              h.alterado_em, h.alterado_por,
              u.nome AS alterado_por_nome,
              u.role AS alterado_por_role
       FROM historico_chamados h
       LEFT JOIN usuarios u ON u.id = h.alterado_por
       WHERE h.chamado_id = $1
       ORDER BY h.alterado_em ASC, h.id ASC`,
      [id]
    );
    return res.json(r.rows);
  } catch (err) {
    console.error("[chamados] GET /:id/historico:", err);
    return res.status(500).json({ error: "Erro ao buscar histórico" });
  }
});

// GET /chamados/:id — detalhe do chamado
router.get("/:id", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  try {
    const chamado = await pool.query(
      `SELECT
         ch.*,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         u.nome  AS responsavel_nome,
         t.nome  AS tecnico_nome,
         cw.telefone AS cliente_telefone,
         cw.nome     AS cliente_nome,
         pm.titulo   AS plano_titulo,
         os.id       AS ordem_servico_id,
         (SELECT nome FROM usuarios WHERE id = ch.escritorio_por)      AS escritorio_por_nome,
         (SELECT nome FROM usuarios WHERE id = ch.pede_escritorio_por) AS pede_escritorio_por_nome
       FROM chamados ch
       LEFT JOIN condominios c  ON c.id  = ch.condominio_id
       LEFT JOIN usuarios u     ON u.id  = ch.responsavel_id
       LEFT JOIN tecnicos t     ON t.id  = ch.tecnico_id
       LEFT JOIN conversas_whatsapp cv ON cv.id = ch.conversa_id
       LEFT JOIN clientes_whatsapp cw  ON cw.id = cv.cliente_whatsapp_id
       LEFT JOIN planos_manutencao pm  ON pm.id = ch.plano_manutencao_id
       LEFT JOIN ordens_servico os     ON os.chamado_id = ch.id
       WHERE ch.id = $1`,
      [id]
    );

    if (chamado.rows.length === 0) {
      return res.status(404).json({ error: "Chamado não encontrado" });
    }

    // Busca mensagens da conversa vinculada
    let mensagens = [];
    if (chamado.rows[0].conversa_id) {
      const msgs = await pool.query(
        `SELECT direcao, tipo, conteudo, ia_categoria, ia_urgencia, ia_resumo, criado_em
         FROM mensagens_whatsapp
         WHERE conversa_id = $1
         ORDER BY criado_em ASC`,
        [chamado.rows[0].conversa_id]
      );
      mensagens = msgs.rows;
    }

    return res.json({ ...chamado.rows[0], mensagens });
  } catch (err) {
    console.error("[chamados] GET /chamados/:id:", err);
    return res.status(500).json({ error: "Erro ao buscar chamado" });
  }
});

// PATCH /chamados/:id — atualiza status, prioridade ou responsável
//
// ⚠️ `cancelado` NÃO É `fechado` (04/09/2026). Fechar diz "o serviço foi
// feito" e alimenta `tempo_resolucao_seg`, a taxa de resolução e o tempo médio
// do painel. Chamado aberto por engano, duplicado ou desistido pelo cliente
// não é nada disso — e até aqui a única saída dele era fechar, o que enfiava
// cada engano na métrica como atendimento cumprido. Cancelar tira o chamado da
// fila SEM entrar em conta nenhuma.
router.patch("/:id", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido" });
  }

  const { status, prioridade, categoria, responsavel_id, condominio_id, tecnico_id, motivo } = req.body || {};

  const STATUSES   = ["aberto", "fechado", "cancelado"];
  const PRIORIDADES = ["p1", "p2", "p3", "p4"];

  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: `status deve ser: ${STATUSES.join(", ")} — em_atendimento só é permitido via /iniciar-atendimento` });
  }

  // ⚠️ CANCELAR É DE GESTÃO, FECHAR É DE OPERAÇÃO. `adminOnly` deixa o
  // operador passar (ver `middleware/gestaoOnly.js`): fechar chamado é o dia
  // dele, mas apagar da métrica um chamado que existiu é decisão de negócio.
  let motivoCancelamento = null;
  if (status === "cancelado") {
    if (!GESTAO_ROLES.includes(req.user?.role)) {
      return res.status(403).json({ error: "Cancelar chamado é restrito à gestão (admin ou gerente)" });
    }
    // Chamado cancelado sem o porquê recria a ambiguidade que o `fechado`
    // tinha: quem olhar depois não sabe se foi engano, duplicata ou desistência.
    motivoCancelamento = String(motivo || "").trim();
    if (motivoCancelamento.length < 5) {
      return res.status(400).json({ error: "Descreva o motivo do cancelamento (mínimo 5 caracteres)" });
    }
    if (motivoCancelamento.length > 500) {
      return res.status(400).json({ error: "Motivo muito longo (máx 500 caracteres)" });
    }
  }
  if (prioridade && !PRIORIDADES.includes(prioridade)) {
    return res.status(400).json({ error: `prioridade deve ser: ${PRIORIDADES.join(", ")}` });
  }
  if (categoria && !CATEGORIAS.includes(categoria)) {
    return res.status(400).json({ error: `categoria deve ser: ${CATEGORIAS.join(", ")}` });
  }

  const sets = ["atualizado_em = NOW()"];
  const values = [];

  // Fase 8A: o que conta como "primeira resposta da equipe" (TTFR). Marcado
  // no fim, uma vez só — o COALESCE no SQL garante que a primeira escrita
  // ganha, então reatribuições posteriores não mexem no valor já gravado.
  let tocouOChamado = false;

  if (status) {
    values.push(status);
    sets.push(`status = $${values.length}`);
    if (status === "fechado") {
      sets.push("fechado_em = NOW()");
      // Fase 8A: tempo_resolucao_seg = quanto demorou pra resolver, em segundos.
      sets.push("tempo_resolucao_seg = GREATEST(0, EXTRACT(EPOCH FROM (NOW() - criado_em))::int)");
    } else if (status === "cancelado") {
      // ⚠️ NEM `fechado_em` NEM `tempo_resolucao_seg`. Cancelar não é resolver:
      // o chamado sai da fila sem produzir tempo de resolução nenhum, senão o
      // engano volta pela porta dos fundos na média do painel.
      values.push(motivoCancelamento);
      sets.push(`cancelado_motivo = $${values.length}`);
      sets.push("cancelado_em = NOW()");
    } else {
      // Reabertura (status saindo de 'fechado'): zera o tempo de resolução
      // pra ser recalculado no próximo fechamento. fechado_em fica como
      // memória do último fechamento.
      // Reabertura vinda de 'cancelado' não zera nada — não havia tempo de
      // resolução para zerar; `cancelado_em`/`cancelado_motivo` ficam como
      // memória do último cancelamento, pelo mesmo motivo do `fechado_em`.
      sets.push("tempo_resolucao_seg = CASE WHEN status = 'fechado' THEN NULL ELSE tempo_resolucao_seg END");
    }
    // Qualquer transição saindo de 'aberto' conta como primeira resposta.
    //
    // ⚠️ MENOS O CANCELAMENTO. Cancelar não é responder: marcar TTFR aqui faria
    // o chamado que ninguém atendeu sair do relatório como atendido dentro do
    // prazo — e `primeira_resposta_em` vai cru no CSV de `GET /relatorios/chamados`.
    if (status !== "aberto" && status !== "cancelado") tocouOChamado = true;
  }
  if (prioridade) {
    values.push(prioridade);
    sets.push(`prioridade = $${values.length}`);
  }
  if (categoria) {
    values.push(categoria);
    sets.push(`categoria = $${values.length}`);
  }
  if (responsavel_id !== undefined) {
    values.push(responsavel_id || null);
    sets.push(`responsavel_id = $${values.length}`);
    // Assumir o chamado é toque humano tanto quanto responder. Desatribuir
    // (null) não conta — ninguém passou a olhar pro chamado por causa disso.
    if (responsavel_id) tocouOChamado = true;
  }
  if (condominio_id !== undefined) {
    const cid = condominio_id ? Number(condominio_id) : null;
    if (cid !== null && (!Number.isInteger(cid) || cid <= 0)) {
      return res.status(400).json({ error: "condominio_id inválido" });
    }
    values.push(cid);
    sets.push(`condominio_id = $${values.length}`);
  }
  if (tecnico_id !== undefined) {
    const tid = tecnico_id ? Number(tecnico_id) : null;
    if (tid !== null && (!Number.isInteger(tid) || tid <= 0)) {
      return res.status(400).json({ error: "tecnico_id inválido" });
    }
    values.push(tid);
    sets.push(`tecnico_id = $${values.length}`);
    // Idem: atribuir técnico marca o TTFR, tirar o técnico não.
    if (tid !== null) tocouOChamado = true;
  }

  if (tocouOChamado) {
    sets.push("primeira_resposta_em = COALESCE(primeira_resposta_em, NOW())");
  }

  if (values.length === 0) {
    return res.status(400).json({ error: "Nenhum campo para atualizar" });
  }

  values.push(id);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const antesRes = await client.query(
      `SELECT status, prioridade, categoria, responsavel_id, tecnico_id, condominio_id
       FROM chamados WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (antesRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Chamado não encontrado" });
    }
    const antes = antesRes.rows[0];

    // ⚠️ CHAMADO FECHADO NÃO SE CANCELA. Fechado é serviço prestado — tem
    // `tempo_resolucao_seg` gravado, provavelmente O.S. finalizada e talvez
    // avaliação do cliente. Cancelar apagaria da métrica um atendimento que
    // aconteceu de verdade. Se foi fechado por engano, o caminho é reabrir e
    // então cancelar — duas decisões, duas linhas no histórico.
    if (status === "cancelado" && antes.status === "fechado") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "Chamado fechado não pode ser cancelado. Reabra primeiro, se foi fechado por engano.",
      });
    }

    // ⚠️ CHAMADO COM O.S. ABERTA NÃO SE FECHA (04/12/2026). A O.S. só aceita
    // gravação com o chamado em_atendimento (`osDonoOuAdmin` em
    // ordens-servico.routes.js): fechar o chamado por cima dela deixa a O.S.
    // "em andamento" para sempre, e o técnico toma "Só é possível editar a
    // O.S. com chamado em_atendimento" ao tentar terminar. Aconteceu com a
    // OS-2026-0337 (chamado 546), fechada pelo operador às 18:35 com o Alex
    // ainda no meio do relatório. Quem encerra é a finalização da O.S. — ela
    // já fecha o chamado sozinha.
    if (status === "fechado" && antes.status !== "fechado") {
      const osAberta = await client.query(
        `SELECT numero FROM ordens_servico
          WHERE chamado_id = $1 AND finalizada_em IS NULL
          ORDER BY id LIMIT 1`,
        [id]
      );
      if (osAberta.rows.length) {
        await client.query("ROLLBACK");
        const num = osAberta.rows[0].numero || "deste chamado";
        return res.status(409).json({
          error: `A O.S. ${num} ainda está aberta. Finalize a O.S. primeiro — ela fecha o chamado sozinha.`,
        });
      }
    }

    const result = await client.query(
      `UPDATE chamados SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    const depois = result.rows[0];

    await registrarMudancas({
      client,
      chamadoId: id,
      antes,
      depois,
      alteradoPor: req.user.id,
    });

    await client.query("COMMIT");
    return res.json(depois);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[chamados] PATCH /chamados/:id:", err);
    return res.status(500).json({ error: "Erro ao atualizar chamado" });
  } finally {
    client.release();
  }
});

// POST /chamados/:id/a-caminho — técnico registra que está a caminho
router.post("/:id/a-caminho", authRequired, async (req, res) => {
  if (!["tecnico", "admin"].includes(req.user.role)) {
    return res.status(403).json({ error: "Sem permissão" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    // Um atendimento por vez (ver `atendimentoEmAberto` no topo do arquivo).
    // Sair para um prédio enquanto se está dentro de outro é impossível no
    // mundo, e era possível aqui.
    //
    // ⚠️ SÓ PARA O TÉCNICO. O `admin` também alcança esta rota (registro
    // retroativo pela gestão, quando o técnico avisou por telefone) e não é ele
    // que está na rua — travá-lo seria impedir a correção do registro.
    if (req.user.role === "tecnico") {
      const tec = await pool.query(
        `SELECT id FROM tecnicos WHERE usuario_id = $1 AND ativo = true LIMIT 1`,
        [req.user.id]
      );
      if (tec.rows.length) {
        // ⚠️ ESTA ROTA NÃO CONFERIA DONO (corrigido em 14/09/2026), e era a
        // única da família sem a checagem: `/iniciar-atendimento`, `/devolver` e
        // a finalização da O.S. todas recusam quem não é o técnico do chamado.
        //
        // Medido no banco de teste: um técnico marcava "A caminho" num chamado
        // SEM DONO e recebia 200, gravando `tecnico_a_caminho_em` nele — e o
        // mesmo valia para o chamado de outro técnico. O carimbo alimenta o SLA
        // de chegada, o CTA do app e, desde hoje, o estado "a caminho" da tela
        // de Preventivas: escrever nele em nome de outra pessoa suja as três.
        //
        // ⚠️ O ADMIN CONTINUA PASSANDO (o `if` acima). Ele alcança esta rota
        // para registro retroativo — o técnico avisou por telefone — e não é
        // ele que está na rua.
        const dono = await pool.query(
          `SELECT tecnico_id FROM chamados WHERE id = $1`,
          [id]
        );
        if (!dono.rows.length) {
          return res.status(404).json({ error: "Chamado não encontrado" });
        }
        if (dono.rows[0].tecnico_id !== tec.rows[0].id) {
          return res.status(403).json({ error: "Chamado não está atribuído a você" });
        }

        const ocupado = await compromissoEmAberto(pool, tec.rows[0].id, id);
        if (ocupado) {
          return res.status(409).json(erroCompromissoEmAberto(ocupado));
        }
      }
    }

    const r = await pool.query(
      `UPDATE chamados
       SET tecnico_a_caminho_em = COALESCE(tecnico_a_caminho_em, NOW()),
           atualizado_em = NOW()
       WHERE id = $1
       RETURNING id, tecnico_a_caminho_em, tecnico_chegou_em`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Chamado não encontrado" });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[chamados] POST /:id/a-caminho:", err);
    return res.status(500).json({ error: "Erro ao registrar deslocamento" });
  }
});

// POST /chamados/:id/chegou — técnico registra chegada (marca SLA de chegada)
router.post("/:id/chegou", authRequired, async (req, res) => {
  if (!["tecnico", "admin"].includes(req.user.role)) {
    return res.status(403).json({ error: "Sem permissão" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "id inválido" });

  try {
    const r = await pool.query(
      `UPDATE chamados
       SET tecnico_chegou_em    = COALESCE(tecnico_chegou_em, NOW()),
           tecnico_a_caminho_em = COALESCE(tecnico_a_caminho_em, NOW()),
           primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
           atualizado_em        = NOW()
       WHERE id = $1
       RETURNING id, tecnico_a_caminho_em, tecnico_chegou_em`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Chamado não encontrado" });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[chamados] POST /:id/chegou:", err);
    return res.status(500).json({ error: "Erro ao registrar chegada" });
  }
});

module.exports = { chamadosRouter: router };
