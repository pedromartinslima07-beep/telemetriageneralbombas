// Painel do operador (`/operador/painel`) — a fila do turno.
//
// UMA request monta a tela inteira. O painel admin compõe a mesma informação
// a partir de cinco endpoints e junta no browser; aqui não dá: a ordenação é
// o SLA restante, e ela precisa ser calculada com o relógio do SERVIDOR. O
// relógio do navegador do operador pode estar minutos fora, e um turno
// ordenado por "o que estoura primeiro" não pode depender disso.
//
// Fluxo do módulo: docs/modulos/painel-operador.md

const express = require("express");
const { pool } = require("../db");
const { authRequired } = require("../middleware/authRequired");
const { adminOnly } = require("../middleware/adminOnly");
const { getConfigInt } = require("../services/config.service");
// O mesmo registro de auditoria que `POST /chamados` grava. Um chamado que
// nasce aqui não pode ficar de fora do histórico só por ter outra porta.
const { registrarCriacao, registrarMudancas } = require("../services/chamado-historico.service");
const { resolverTecnico } = require("../services/chamado-atribuicao.service");
const {
  competenciaValida, competenciaDe, mesDe, estadoDa, origemDoTecnico, rotulosSistemas,
} = require("../services/preventivas.service");

const router = express.Router();

// Faixas de nível — a mesma cópia do alerta (src/config.js). O front do
// operador não carrega admin.js e as recebe na resposta (`limiares`).
const { LIMIARES_NIVEL } = require("../config");
const NIVEL_BAIXO = LIMIARES_NIVEL.baixo;
const NIVEL_CRITICO = LIMIARES_NIVEL.critico;

// Minutos sem leitura a partir dos quais o reservatório é considerado mudo.
// Mesmo valor de `OFFLINE_MINUTES` em src/config.js — importado de lá para
// não virar um segundo número de verdade.
const { OFFLINE_MINUTES } = require("../config");

/* A EQUIPE QUE PODE RECEBER UM CHAMADO — uma consulta, dois consumidores:
   `GET /operador/fila` (que a desenha no mapa e no diálogo de despacho) e
   `GET /operador/tecnicos` (que a lista nos diálogos de abrir chamado). Escrita
   uma vez porque divergir aqui teria o pior sintoma possível: um técnico que
   aparece para escolher numa tela e some na outra.

   ⚠️ A coluna de tempo é `atualizada_em` (feminino) e a posição só vale por 30
   minutos — a mesma janela de `GET /tecnicos/localizacao`, para um pin não
   ficar preso onde o técnico esteve de manhã.

   ⚠️ O que NÃO foi copiado de lá: a janela de expediente, que zera a lista
   inteira fora do horário. Ali ela existe para o mapa não mostrar ninguém
   depois das 18h; aqui a lista serve para DESPACHAR, e um chamado P1 às 18h10
   precisa saber quem ainda está em campo. Se essa diferença incomodar, o lugar
   de resolver é aqui, não no outro endpoint.

   ⚠️ O `WHERE` é a MESMA regra do `resolverTecnico` (ativo + cargo técnico):
   esta consulta diz quem a tela oferece, e aquele serviço diz quem o banco
   aceita. As duas precisam responder igual, senão a tela oferece quem a
   gravação recusa. */
const SQL_EQUIPE = `
  SELECT
    t.id, t.nome, t.disponivel, t.usuario_id,
    tl.lat, tl.lng, tl.atualizada_em AS gps_em,
    COUNT(ch.id) FILTER (
      WHERE ch.status IN ('aberto','em_atendimento')
    )::int AS abertos
  FROM tecnicos t
  LEFT JOIN tecnico_localizacoes tl
         ON tl.tecnico_id = t.id
        AND tl.atualizada_em > NOW() - INTERVAL '30 minutes'
  LEFT JOIN chamados ch ON ch.tecnico_id = t.id
  WHERE t.ativo = true AND COALESCE(t.cargo, 'tecnico') = 'tecnico'
  GROUP BY t.id, t.nome, t.disponivel, t.usuario_id, tl.lat, tl.lng, tl.atualizada_em
  ORDER BY t.disponivel DESC NULLS LAST, t.nome
`;

/**
 * GET /operador/fila
 *
 * Devolve os chamados abertos com o SLA já resolvido, os reservatórios do
 * condomínio de cada um (quando existem) e a equipe com posição atual.
 *
 * ⚠️ A ORDENAÇÃO É O SLA RESTANTE, não a prioridade. Um P3 com 20 minutos de
 * prazo vem antes de um P2 recém-aberto — é assim que quem está de turno
 * trabalha, e é o que separa esta tela da lista de chamados do admin, que
 * ordena por data.
 */
router.get("/fila", authRequired, adminOnly, async (req, res) => {
  try {
    const [chamadosRes, reservRes, tecnicosRes, condosRes, agendaHoje] = await Promise.all([
      pool.query(`
        WITH base AS (
          SELECT
            ch.id, ch.titulo, ch.descricao, ch.categoria, ch.prioridade,
            ch.status, ch.criado_em, ch.conversa_id, ch.plano_manutencao_id,
            ch.primeira_resposta_em, ch.tecnico_a_caminho_em, ch.tecnico_chegou_em,
            ch.condominio_id,
            ch.escritorio_motivo, ch.escritorio_em,
            (SELECT nome FROM usuarios WHERE id = ch.escritorio_por) AS escritorio_por_nome,
            ch.pede_escritorio_motivo, ch.pede_escritorio_em,
            (SELECT nome FROM usuarios WHERE id = ch.pede_escritorio_por) AS pede_escritorio_por_nome,
            c.nome, c.nome_fantasia, c.bairro, c.cidade, c.lat, c.lng,
            t.id AS tecnico_id, t.nome AS tecnico_nome,
            vis.visita_em, vis.visita_dia_inteiro,
            sd.ttfr_min, sd.ttr_min, sd.sla_chegada_min,
            ROUND(EXTRACT(EPOCH FROM (NOW() - ch.criado_em)) / 60.0)::int AS minutos_abertos
          FROM chamados ch
          LEFT JOIN condominios    c  ON c.id  = ch.condominio_id
          LEFT JOIN tecnicos       t  ON t.id  = ch.tecnico_id
          LEFT JOIN sla_definicoes sd ON sd.prioridade = ch.prioridade AND ch.plano_manutencao_id IS NULL
          -- A proxima visita marcada na agenda (27/11/2026): o item da fila
          -- mostra "visita sex 28/11, 9h" sem o operador abrir a Agenda.
          -- De hoje em diante, no relogio de Sao Paulo.
          LEFT JOIN LATERAL (
            SELECT cp.inicio AS visita_em, cp.dia_inteiro AS visita_dia_inteiro
              FROM compromissos cp
             WHERE cp.chamado_id = ch.id AND cp.apagado_em IS NULL
               AND cp.inicio >= (date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')
             ORDER BY cp.inicio LIMIT 1
          ) vis ON TRUE
          WHERE ch.status IN ('aberto', 'em_atendimento')
            -- ⚠️ A PREVENTIVA SO ENTRA NA FILA QUANDO ALGUEM COMECA (04/09/2026).
            -- (Sem crase nos comentarios desta query: template literal. CLAUDE.md.)
            --
            -- Pedido do Pedro: "nao e pra as preventivas ficar na tela do turno
            -- igual esta agora, quero que apareca so no momento que o tecnico
            -- comecar a rota para atender, ate la tem que ficar so na pagina de
            -- preventivas mesmo".
            --
            -- O numero que da razao a ele: medido em 04/09, a fila tinha 73
            -- itens e 69 eram preventiva recem-gerada pelo job. As 4 que pedem
            -- alguem de verdade ficavam enterradas sob 95% de ruido — e a tese
            -- desta tela e "o que estoura primeiro". Preventiva do mes nao
            -- estoura: ela tem o mes inteiro, e ja tem tela propria
            -- (/operador/painel/preventivas) que existe justamente para isso.
            --
            -- ⚠️ O SINAL DE "COMECOU" E O em_atendimento, e ele e o UNICO que
            -- existe: quem o poe e o POST /chamados/:id/iniciar-atendimento, o
            -- "Iniciar" do app do tecnico, que grava chegada e abre a O.S.
            -- rascunho. Nao ha evento de "sai para a rota" no sistema — se um
            -- dia houver, o lugar de trocar e esta linha.
            --
            -- ⚠️ NAO E FILTRO DE PRIORIDADE. Preventiva e P4, mas nem todo P4 e
            -- preventiva: filtrar por prioridade esconderia servico avulso de
            -- baixa urgencia, que o operador precisa ver. Quem manda e a origem
            -- (plano_manutencao_id), nao o peso.
            AND (ch.plano_manutencao_id IS NULL OR ch.status = 'em_atendimento')
        )
        SELECT *,
          -- Qual relógio ainda corre, e quanto falta nele.
          --
          -- TTFR  → só até alguém responder pela primeira vez.
          -- Chegada → só até o técnico chegar no prédio.
          -- TTR   → sempre, até fechar.
          --
          -- O que vale para a fila é o MENOR restante entre os que ainda
          -- correm: é esse que estoura primeiro, e é ele que ordena.
          CASE WHEN primeira_resposta_em IS NULL AND ttfr_min IS NOT NULL
               THEN ttfr_min - minutos_abertos END AS resta_ttfr,
          CASE WHEN tecnico_chegou_em IS NULL AND sla_chegada_min IS NOT NULL
               THEN sla_chegada_min - minutos_abertos END AS resta_chegada,
          CASE WHEN ttr_min IS NOT NULL
               THEN ttr_min - minutos_abertos END AS resta_ttr
        FROM base
      `),

      // Reservatórios com a última leitura, só dos condomínios que têm.
      // ⚠️ DISTINCT ON precisa que o ORDER BY comece pela mesma expressão —
      // é o que faz o Postgres devolver a linha mais recente por device.
      pool.query(`
        SELECT DISTINCT ON (r.id)
          r.id, r.condominio_id, r.nome, r.device_id, r.last_seen,
          l.nivel_pct, l.criado_em AS leitura_em
        FROM reservatorios r
        LEFT JOIN leituras l ON l.device_id = r.device_id
        WHERE r.ativo = true
        ORDER BY r.id, l.criado_em DESC NULLS LAST
      `),

      pool.query(SQL_EQUIPE),

      // ⚠️ A CARTEIRA INTEIRA, para o mapa nunca ser um retângulo vazio
      // (31/08/2026). Ele só tinha o que desenhar quando havia chamado com
      // prédio geocodificado OU técnico com GPS dos últimos 30 min — e hoje,
      // em produção, `tecnico_localizacoes` tem 3 linhas no total. Num turno
      // calmo o operador abria a tela e via uma frase no lugar do mapa.
      //
      // ⚠️ ISTO NÃO TRANSFORMA A PEÇA NO "Mapa de Condomínios" DO ADMIN, e a
      // diferença é de PAPEL: lá cada prédio é o assunto e a cor dele é o
      // estado da telemetria; aqui a carteira é FUNDO — de onde a decisão
      // acontece —, e quem tem cor e clique continua sendo o chamado. O
      // enquadramento também segue mandado pela decisão, nunca pelo fundo
      // (ver `enquadrarMapa` no operador.js).
      //
      // ⚠️ Só os ATIVOS e só com coordenada: prédio sem geocodificação não
      // vira ponto nenhum, e fingir um centro para ele poria a carteira no
      // lugar errado.
      pool.query(`
        SELECT id, COALESCE(nome_fantasia, nome) AS nome, bairro, lat, lng
          FROM condominios
         WHERE ativo = true AND lat IS NOT NULL AND lng IS NOT NULL
      `),

      // A agenda de hoje (20/11/2026): o que o escritório marcou na Agenda.
      // Erro aqui não derruba a fila: a tela do turno vem primeiro.
      agendaDoDia().catch((e) => { console.error("[operador] agenda do dia:", e.message); return null; }),
    ]);

    // Reservatórios agrupados por condomínio.
    const agora = Date.now();
    const porCondo = new Map();
    for (const r of reservRes.rows) {
      const visto = r.last_seen ? new Date(r.last_seen).getTime() : null;
      const mudo = !visto || (agora - visto) / 60000 > OFFLINE_MINUTES;
      const pct = r.nivel_pct == null ? null : Number(r.nivel_pct);
      if (!porCondo.has(r.condominio_id)) porCondo.set(r.condominio_id, []);
      porCondo.get(r.condominio_id).push({
        id: r.id,
        nome: r.nome,
        nivel_pct: mudo ? null : pct,
        mudo,
        banda: mudo ? "mudo"
             : pct == null ? "mudo"
             : pct < NIVEL_CRITICO ? "critico"
             : pct < NIVEL_BAIXO ? "baixo" : "ok",
      });
    }

    const fila = chamadosRes.rows.map((c) => {
      // Os relógios que ainda correm, com o nome de cada um. O menor manda.
      const relogios = [
        { nome: "primeira resposta", resta: c.resta_ttfr },
        { nome: "chegada",           resta: c.resta_chegada },
        { nome: "resolução",         resta: c.resta_ttr },
      ].filter((r) => r.resta !== null && r.resta !== undefined);

      const menor = relogios.length
        ? relogios.reduce((a, b) => (Number(a.resta) <= Number(b.resta) ? a : b))
        : null;

      const reservatorios = porCondo.get(c.condominio_id) || [];

      return {
        id: c.id,
        titulo: c.titulo,
        descricao: c.descricao,
        categoria: c.categoria,
        prioridade: c.prioridade,
        status: c.status,
        criado_em: c.criado_em,
        minutos_abertos: c.minutos_abertos,
        origem: origemDe(c),
        sla: menor
          ? { relogio: menor.nome, resta_min: Number(menor.resta),
              estourado: Number(menor.resta) < 0 }
          : null,
        condominio: c.condominio_id ? {
          id: c.condominio_id,
          nome: c.nome_fantasia || c.nome,
          bairro: c.bairro,
          cidade: c.cidade,
          lat: c.lat == null ? null : Number(c.lat),
          lng: c.lng == null ? null : Number(c.lng),
        } : null,
        tecnico: c.tecnico_id ? { id: c.tecnico_id, nome: c.tecnico_nome } : null,
        // A próxima visita marcada na agenda (null = nenhuma).
        visita: c.visita_em ? { inicio: c.visita_em, dia_inteiro: !!c.visita_dia_inteiro } : null,
        // As marcas da migration 098. O pedido do escritório é só selo: não
        // entra na ordenação logo abaixo.
        escritorio: c.escritorio_motivo
          ? { motivo: c.escritorio_motivo, em: c.escritorio_em, por: c.escritorio_por_nome } : null,
        pede_escritorio: c.pede_escritorio_motivo
          ? { motivo: c.pede_escritorio_motivo, em: c.pede_escritorio_em, por: c.pede_escritorio_por_nome } : null,
        a_caminho_em: c.tecnico_a_caminho_em,
        chegou_em: c.tecnico_chegou_em,
        reservatorios,
        tem_telemetria: reservatorios.length > 0,
      };
    });

    // A ordenação da tela. Sem SLA definido vai para o fim: não dá para
    // prometer prazo que não existe, e fingir um número seria pior.
    fila.sort((a, b) => {
      if (!a.sla && !b.sla) return a.id - b.id;
      if (!a.sla) return 1;
      if (!b.sla) return -1;
      return a.sla.resta_min - b.sla.resta_min;
    });

    // Pedidos de técnico que o escritório mandou para o operador aprofundar
    // (116). Só a contagem: vira o número no link "Aprovados" da barra, para
    // o pedido não esperar alguém abrir a tela por acaso. Falhar aqui não
    // derruba a fila (null = não deu para ler).
    let orcAprofundar = null;
    try {
      // + os pedidos do próprio operador que o escritório devolveu (122).
      orcAprofundar = (await pool.query(
        `SELECT (SELECT count(*) FROM ordens_servico
                  WHERE orcamento_revisao_pedida_em IS NOT NULL AND orcamento_necessario = TRUE)
              + (SELECT count(*) FROM orcamentos
                  WHERE revisao_pedida_em IS NOT NULL AND origem = 'operador' AND status = 'rascunho')
                AS n`
      )).rows[0].n;
      orcAprofundar = Number(orcAprofundar);
    } catch (e) {
      console.error("[operador] /fila contagem para aprofundar:", e.message);
    }

    return res.json({
      agora: new Date().toISOString(),
      orcamentos_aprofundar: orcAprofundar,
      fila,
      tecnicos: tecnicosRes.rows.map((t) => ({
        id: t.id,
        nome: t.nome,
        disponivel: !!t.disponivel,
        lat: t.lat == null ? null : Number(t.lat),
        lng: t.lng == null ? null : Number(t.lng),
        gps_em: t.gps_em,
        abertos: Number(t.abertos) || 0,
        // A Agenda do turno põe a visita na linha do técnico também pelo
        // responsável do compromisso (usuário), como o Quadro do admin.
        usuario_id: t.usuario_id ?? null,
      })),
      // O fundo do mapa. Nomes curtos porque a lista viaja a cada 30s: com a
      // carteira real (86 prédios) são ~4 KB por ciclo.
      //
      // ⚠️ CADA PRÉDIO LEVA A PIOR BANDA DOS RESERVATÓRIOS DELE, e isso é o
      // que salva a camada de virar poluição. Na primeira versão os 86 pontos
      // eram cinzas idênticos: diziam "temos prédios" e nada mais, e o Pedro
      // mandou o print — a Grande São Paulo coberta de quadradinhos anônimos.
      // Com a banda, o mapa fica quieto onde está tudo em ordem e ACENDE onde
      // tem alguma coisa. É A Regra do Crítico Silencioso: estado não aparece
      // em repouso.
      //
      // ⚠️ NÃO CUSTA CONSULTA NENHUMA: `porCondo` já foi montado acima, para
      // os reservatórios da fila. Prédio sem reservatório fica com banda nula
      // e continua neutro — "sem telemetria" não é um estado ruim, é ausência
      // de instrumento, e pintá-lo diria que há problema onde não há.
      condominios: condosRes.rows.map((c) => ({
        id: c.id, nome: c.nome, bairro: c.bairro,
        lat: Number(c.lat), lng: Number(c.lng),
        banda: piorBanda(porCondo.get(c.id)),
      })),
      limiares: { baixo: NIVEL_BAIXO, critico: NIVEL_CRITICO },
      // null = não deu para ler (a tela diz isso); [] = nada marcado hoje.
      agenda_hoje: agendaHoje,
    });
  } catch (err) {
    console.error("[operador] GET /fila:", err);
    return res.status(500).json({ error: "Erro ao carregar a fila do turno" });
  }
});

/**
 * A agenda de hoje para o turno (20/11/2026, pedido do Pedro).
 *
 * O que o escritório marcou na Agenda do admin e cai hoje (no relógio de São
 * Paulo): os compromissos lançados à mão, com as repetições, e os retornos
 * pedidos nas O.S. A pergunta que responde no trilho é "quem já tem
 * compromisso hoje", para o líder não despachar alguém que tem visita marcada.
 *
 * ⚠️ O que é "só do admin" (so_admin) NÃO vem: reunião interna, pagamento e o
 * faturamento do Omie não são assunto do turno. Também ficam fora contratos
 * que terminam e o resumo das preventivas, que a Agenda mostra para a gestão.
 *
 * ⚠️ A REPETIÇÃO É A MESMA DA AGENDA: usa o _ocorrencias do agenda.routes.js.
 * Duas regras de "repete toda semana" divergiriam no primeiro mês de 31 dias.
 */
async function agendaDoDia() {
  const { _ocorrencias } = require("./agenda.routes");
  const SP = 3 * 60 * 60 * 1000;
  const dia = new Date(Date.now() - SP).toISOString().slice(0, 10);
  const ini = new Date(`${dia}T00:00:00-03:00`);
  const fim = new Date(ini.getTime() + 86400000);
  const [rc, ro] = await Promise.all([
    pool.query(
      `SELECT c.id, c.titulo, c.tipo, c.inicio, c.fim, c.dia_inteiro, c.repeticao, c.repete_ate,
              c.condominio_id, COALESCE(NULLIF(cd.nome_fantasia,''), cd.nome) AS condominio_nome,
              u.nome AS responsavel_nome, c.chamado_id, t.nome AS tecnico_nome
         FROM compromissos c
         LEFT JOIN condominios cd ON cd.id = c.condominio_id
         LEFT JOIN usuarios u ON u.id = c.responsavel_id
         LEFT JOIN chamados ch ON ch.id = c.chamado_id
         LEFT JOIN tecnicos t ON t.id = ch.tecnico_id
        WHERE c.apagado_em IS NULL AND NOT c.so_admin
          AND c.inicio < $2
          AND (c.repeticao <> 'nenhuma' OR COALESCE(c.fim, c.inicio) >= $1)`,
      [ini.toISOString(), fim.toISOString()]
    ),
    pool.query(
      `SELECT os.id, os.numero, os.condominio_id,
              COALESCE(NULLIF(cd.nome_fantasia,''), cd.nome) AS condominio_nome
         FROM ordens_servico os
         LEFT JOIN condominios cd ON cd.id = os.condominio_id
        WHERE os.necessario_retorno = TRUE AND os.finalizada_em IS NOT NULL
          AND os.retorno_sugerido_em = $1::date`,
      [dia]
    ),
  ]);
  const itens = [];
  // As exceções da série (migration 111, 27/11/2026): a vez apagada ou
  // remarcada para outro dia some de hoje; a remarcada no próprio dia vem na
  // hora nova. (A vez trazida de OUTRO dia para hoje não aparece aqui — a
  // tela da Agenda do turno mostra; este é só o resumo do trilho.)
  const ids = rc.rows.map((c) => c.id);
  const rx = ids.length ? await pool.query(
    `SELECT compromisso_id, ocorrencia_em, cancelada, inicio, fim, titulo
       FROM compromisso_ocorrencias WHERE compromisso_id = ANY($1::int[])`, [ids]
  ) : { rows: [] };
  const exc = new Map(rx.rows.map((o) => [`${o.compromisso_id}|${new Date(o.ocorrencia_em).getTime()}`, o]));
  for (const c of rc.rows) {
    const dur = c.fim ? new Date(c.fim) - new Date(c.inicio) : 0;
    for (const d0 of _ocorrencias(c, ini, fim)) {
      const ex = exc.get(`${c.id}|${d0.getTime()}`);
      if (ex?.cancelada) continue;
      const d = ex?.inicio ? new Date(ex.inicio) : d0;
      if (d < ini || d >= fim) continue;
      itens.push({
        tipo: c.tipo, titulo: ex?.titulo || c.titulo, inicio: d.toISOString(),
        fim: ex?.fim ? new Date(ex.fim).toISOString() : c.fim ? new Date(d.getTime() + dur).toISOString() : null,
        dia_inteiro: !!c.dia_inteiro,
        condominio: c.condominio_id ? { id: c.condominio_id, nome: c.condominio_nome } : null,
        // Quem vai: o técnico do chamado ligado à visita; sem chamado, o
        // responsável marcado no compromisso.
        quem: c.tecnico_nome || c.responsavel_nome || null,
        chamado_id: c.chamado_id || null,
      });
    }
  }
  for (const o of ro.rows) {
    itens.push({
      tipo: "retorno", titulo: `Retorno pedido na ${o.numero}`, inicio: ini.toISOString(), fim: null,
      dia_inteiro: true, condominio: o.condominio_id ? { id: o.condominio_id, nome: o.condominio_nome } : null,
      quem: null, chamado_id: null,
    });
  }
  // Dia inteiro primeiro, depois pela hora.
  itens.sort((a, b) => (b.dia_inteiro - a.dia_inteiro) || (new Date(a.inicio) - new Date(b.inicio)));
  return itens;
}

/**
 * A pior banda entre os reservatórios de um prédio.
 *
 * ⚠️ A ORDEM É A DA GRAVIDADE, não a alfabética: crítico ganha de baixo, que
 * ganha de mudo. Um prédio com uma caixa em 12% e outra sem leitura é um
 * prédio em crítico — mostrar "mudo" ali esconderia o que importa.
 *
 * ⚠️ E `mudo` NÃO é o pior. Não saber é diferente de saber que está ruim, e a
 * tela do cliente já trata os dois separados desde 14/08 ("isso não quer dizer
 * que falta água — quer dizer que não estamos conseguindo medir").
 */
function piorBanda(reservatorios) {
  if (!reservatorios || !reservatorios.length) return null;
  for (const b of ["critico", "baixo", "mudo"]) {
    if (reservatorios.some((r) => r.banda === b)) return b;
  }
  return "ok";
}

/**
 * De onde o chamado veio.
 *
 * ⚠️ HEURÍSTICA, não dado. `chamados` não tem coluna `origem` — o
 * `abrirChamadoAuto` não marca a procedência, e as cinco origens listadas em
 * chamados-sla.md só se distinguem por efeito colateral:
 *   `conversa_id`          → nasceu de uma conversa de WhatsApp (IA)
 *   `plano_manutencao_id`  → nasceu do job de preventiva
 *   categoria automática   → nasceu da telemetria (nível ou offline)
 *   resto                  → alguém digitou
 *
 * O caso ambíguo é real e conhecido: um chamado de `nivel_baixo` aberto à mão
 * por um operador aparece como "telemetria". Resolver de verdade pede uma
 * coluna `origem` — está no roadmap, e até lá esta função é a fonte única
 * dessa leitura, para o erro ficar num lugar só.
 */
const CATEGORIAS_AUTOMATICAS = new Set(["nivel_baixo", "bomba_falha"]);

function origemDe(c) {
  if (c.conversa_id) return "whatsapp";
  if (c.plano_manutencao_id) return "preventiva";
  if (CATEGORIAS_AUTOMATICAS.has(c.categoria)) return "telemetria";
  return "manual";
}

/**
 * GET /operador/orcamentos
 *
 * Os orçamentos APROVADOS, para o operador saber o que foi autorizado em cada
 * prédio. Página: `/operador/painel/orcamentos`.
 *
 * ⚠️ NENHUM VALOR SAI DAQUI, e isto é a regra do endpoint, não um detalhe do
 * front. Não há `valor`, `valor_unitario`, soma de linhas nem coluna que dê
 * para derivar preço — o operador precisa saber O QUE foi aprovado e ONDE,
 * não quanto custou. Esconder no CSS deixaria o número viajando na resposta,
 * visível na aba Network de qualquer navegador. **Ao mexer nesta query, não
 * traga coluna de dinheiro "porque é fácil somar depois".**
 *
 * ⚠️ A ORDEM SAI DE UM `COALESCE` de três datas, e isso é dado de produção,
 * não paranoia: dos 7 aprovados no banco de teste, **6 têm `aprovado_em`
 * nulo** — a coluna só passou a ser preenchida quando a resposta pelo painel
 * do cliente entrou. Ordenar só por ela jogaria quase tudo para o fim.
 *
 * O guard é o mesmo do `/fila`: `adminOnly` já inclui o perfil `operador`
 * (o corte de 27/08 tirou o operador do `gestaoOnly`, que é o que protege as
 * rotas de orçamento do admin — inclusive as que devolvem valor).
 */
router.get("/orcamentos", authRequired, adminOnly, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT
        o.id, o.numero, o.tipo, o.status,
        o.constatacao, o.os_id, os.numero AS os_numero,
        -- As três datas, para o front escolher a que existe (ver acima).
        o.aprovado_em, o.respondido_em, o.criado_em,
        -- Quem respondeu: o nome digitado na hora vale mais que o da conta,
        -- porque é a pessoa do condomínio que assumiu a decisão.
        COALESCE(o.respondido_nome, ur.nome) AS aprovado_por_nome,
        o.respondido_cargo,
        -- Cliente avulso (pessoa física) não tem condomínio: o nome dele
        -- ocupa o mesmo lugar na tela, como já faz no PDF.
        COALESCE(c.nome, o.cliente_nome) AS condominio_nome,
        c.bairro, c.cidade,
        -- O SERVIÇO. Em orçamento por cláusula quem diz é a coluna tipo; em
        -- orçamento de peças são as LINHAS, e é por isso que elas vêm aqui
        -- (só descrição e quantidade — quantidade não é preço).
        -- (Sem crase neste comentário: ele vive dentro de um template
        --  literal, e crase aqui FECHA o template. Ver CLAUDE.md.)
        COALESCE(
          (SELECT json_agg(json_build_object('descricao', l.descricao, 'quantidade', l.quantidade)
                           ORDER BY l.id)
             FROM orcamento_linhas l WHERE l.orcamento_id = o.id),
          '[]'::json
        ) AS linhas,
        -- O CHAMADO QUE JÁ EXECUTA ESTE ORÇAMENTO (079), se existir.
        -- ⚠️ O MAIS RECENTE, não "o aberto": um orçamento pode ter gerado um
        -- chamado que já foi fechado, e a tela precisa dizer "já foi feito"
        -- em vez de oferecer abrir de novo como se nada tivesse acontecido.
        -- Quem decide entre reabrir e avisar é o front, com o status na mão.
        ch.id     AS chamado_id,
        ch.status AS chamado_status,
        -- A O.S. QUE EXECUTOU O SERVIÇO (03/09/2026). O vínculo sempre existiu
        -- em duas pernas — orcamentos <- chamados.orcamento_id, e
        -- ordens_servico.chamado_id -> chamados — e ninguém percorria a
        -- segunda. Sem ela a tela falava de "chamado #73 fechado", que é
        -- detalhe interno, quando o que aconteceu foi uma O.S. assinada no
        -- prédio.
        -- (Sem crase neste comentario: ele vive dentro de um template literal.)
        ose.id            AS exec_os_id,
        ose.numero        AS exec_os_numero,
        ose.finalizada_em AS exec_os_finalizada_em,
        -- Executado SEM chamado (080). É o caso mais comum no mundo real: o
        -- técnico já estava no prédio e resolveu na hora. Ver a rota
        -- POST /orcamentos/:id/executado lá embaixo.
        o.executado_em,
        ue.nome AS executado_por_nome
      FROM orcamentos o
      LEFT JOIN usuarios ue ON ue.id = o.executado_por
      LEFT JOIN LATERAL (
        SELECT c2.id, c2.status
          FROM chamados c2
         WHERE c2.orcamento_id = o.id
         ORDER BY (c2.status IN ('aberto','em_atendimento')) DESC, c2.criado_em DESC
         LIMIT 1
      ) ch ON true
      -- ⚠️ DEPENDE DO LATERAL ACIMA e por isso vem DEPOIS dele: um LATERAL só
      -- enxerga o que já foi juntado à sua esquerda. Invertida a ordem, a coluna
      -- ch.id ainda nao existe e o Postgres recusa a query.
      -- (Sem crase aqui: comentario dentro de template literal. Ver CLAUDE.md.)
      LEFT JOIN LATERAL (
        SELECT os2.id, os2.numero, os2.finalizada_em
          FROM ordens_servico os2
         WHERE os2.chamado_id = ch.id
         ORDER BY (os2.finalizada_em IS NOT NULL) DESC, os2.finalizada_em DESC, os2.id DESC
         LIMIT 1
      ) ose ON true
      LEFT JOIN condominios     c  ON c.id  = o.condominio_id
      LEFT JOIN ordens_servico  os ON os.id = o.os_id
      LEFT JOIN usuarios        ur ON ur.id = o.respondido_por
      WHERE o.status = 'aprovado'
      ORDER BY COALESCE(o.aprovado_em, o.respondido_em, o.criado_em) DESC
      LIMIT 300
    `);
    return res.json(r.rows);
  } catch (err) {
    console.error("[operador] GET /orcamentos:", err);
    return res.status(500).json({ error: "Erro ao listar os orçamentos aprovados" });
  }
});

/* ══════════════════════════════════════════════════════════════════════
   ORÇAMENTOS SOLICITADOS (migration 116, 30/11/2026)

   A segunda parte da tela de orçamentos do operador. Duas listas, uma request:

     aprofundar — pedidos de orçamento de TÉCNICO que o admin mandou ao
                  operador porque vieram genéricos demais. O pedido mora na
                  O.S. (`orcamento_necessario`), e a devolução também.
     pedidos    — o que o próprio operador (qualquer um da equipe) pediu ao
                  escritório: `orcamentos` com `origem = 'operador'`.

   ⚠️ SEM VALOR, como o GET /orcamentos lá em cima: o operador acompanha O QUE
   foi pedido e em que pé está, não quanto custa. Não traga `valor` nem soma
   de linhas para cá.
   ══════════════════════════════════════════════════════════════════════ */

const PEDIDO_TEXTO_MIN = 10;
const PEDIDO_TEXTO_MAX = 4000;

router.get("/orcamentos/solicitados", authRequired, adminOnly, async (req, res) => {
  try {
    const [aprof, ped] = await Promise.all([
      pool.query(`
        SELECT os.id AS os_id, os.numero AS os_numero, os.chamado_id,
               os.finalizada_em, os.criado_em AS os_criado_em,
               COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
               c.bairro, c.cidade,
               t.nome AS tecnico_nome,
               os.orcamento_observacoes,
               os.orcamento_revisao_pedida_em, os.orcamento_revisao_motivo,
               up.nome AS revisao_pedida_por_nome,
               -- A resposta anterior, quando o admin mandou de novo: o campo
               -- abre preenchido com ela.
               os.orcamento_revisao_resposta
          FROM ordens_servico os
          LEFT JOIN condominios c ON c.id = os.condominio_id
          LEFT JOIN tecnicos    t ON t.id = os.tecnico_id
          LEFT JOIN usuarios   up ON up.id = os.orcamento_revisao_pedida_por
         WHERE os.orcamento_revisao_pedida_em IS NOT NULL
           AND os.orcamento_necessario = TRUE
         ORDER BY os.orcamento_revisao_pedida_em ASC
         LIMIT 200`),
      // O pedido some da lista 30 dias depois de decidido; enquanto está em
      // rascunho ou com o cliente, fica.
      pool.query(`
        SELECT o.id, o.numero, o.status, o.constatacao, o.pedido_texto, o.criado_em,
               o.enviado_em, o.respondido_em, o.aprovado_em, o.arquivado_em,
               uc.nome AS criado_por_nome,
               -- Devolvido pelo escritório pedindo mais informação (122).
               -- Só conta como pendente enquanto ainda é rascunho.
               CASE WHEN o.status = 'rascunho' THEN o.revisao_pedida_em END AS revisao_pedida_em,
               o.revisao_motivo, o.revisao_resposta, o.revisao_feita_em,
               up.nome AS revisao_pedida_por_nome,
               COALESCE(NULLIF(c.nome_fantasia,''), c.nome, o.cliente_nome) AS condominio_nome,
               c.bairro, c.cidade
          FROM orcamentos o
          LEFT JOIN condominios c  ON c.id  = o.condominio_id
          LEFT JOIN usuarios    uc ON uc.id = o.criado_por
          LEFT JOIN usuarios    up ON up.id = o.revisao_pedida_por
         WHERE o.origem = 'operador'
           AND (o.status IN ('rascunho','enviado')
                OR COALESCE(o.respondido_em, o.aprovado_em, o.criado_em) > NOW() - INTERVAL '30 days')
         ORDER BY (o.status = 'rascunho' AND o.revisao_pedida_em IS NOT NULL) DESC, o.criado_em DESC
         LIMIT 200`),
    ]);
    return res.json({ aprofundar: aprof.rows, pedidos: ped.rows });
  } catch (err) {
    console.error("[operador] GET /orcamentos/solicitados:", err);
    return res.status(500).json({ error: "Erro ao listar os orçamentos solicitados" });
  }
});

/**
 * POST /operador/orcamentos/pedir — o operador pede orçamento ao escritório.
 * Body: { condominio_id, texto }
 *
 * Vira um `orcamentos` em rascunho, origem 'operador', com o texto na
 * constatação — a mesma forma do pedido que a IA registra pelo WhatsApp. No
 * admin ele aparece na lista de Orçamentos como rascunho "via operador", e
 * quem monta o documento reescreve a constatação para o cliente.
 */
router.post("/orcamentos/pedir", authRequired, adminOnly, async (req, res) => {
  const condominioId = Number(req.body?.condominio_id);
  const texto = String(req.body?.texto || "").trim();
  if (!Number.isInteger(condominioId) || condominioId <= 0) {
    return res.status(400).json({ error: "Escolha o prédio." });
  }
  if (texto.length < PEDIDO_TEXTO_MIN) {
    return res.status(400).json({ error: "Descreva o que precisa ser orçado." });
  }
  if (texto.length > PEDIDO_TEXTO_MAX) {
    return res.status(400).json({ error: `Texto muito longo (máx. ${PEDIDO_TEXTO_MAX}).` });
  }
  try {
    const c = await pool.query("SELECT id FROM condominios WHERE id = $1", [condominioId]);
    if (!c.rows.length) return res.status(404).json({ error: "Prédio não encontrado." });
    const num = (await pool.query(
      "SELECT 'OR-' || LPAD(nextval('orcamento_numero_seq')::text, 6, '0') AS n"
    )).rows[0].n;
    const r = await pool.query(
      // O texto vai para os dois: `constatacao` é o rascunho que quem orça
      // reescreve para o cliente; `pedido_texto` (123) é o pedido como o
      // operador escreveu e nunca é editado — reescrever a constatação
      // apagava o pedido sem volta.
      `INSERT INTO orcamentos (numero, condominio_id, status, origem, constatacao, pedido_texto, criado_por)
       VALUES ($1, $2, 'rascunho', 'operador', $3, $3, $4)
       RETURNING id, numero, status, criado_em`,
      [num, condominioId, texto, req.user.id || null]
    );
    console.log(`[operador] orçamento ${num} pedido por ${req.user.role}#${req.user.id}`);
    return res.status(201).json(r.rows[0]);
  } catch (err) {
    console.error("[operador] POST /orcamentos/pedir:", err);
    return res.status(500).json({ error: "Erro ao registrar o pedido de orçamento" });
  }
});

/**
 * PUT /operador/orcamentos/pedidos/:id/responder — o operador responde o que
 * o escritório perguntou sobre um pedido que ELE fez (122). Body: { resposta }
 *
 * A resposta vai para `revisao_resposta` — a constatação (o texto original do
 * pedido, que quem orça reescreve para o cliente) não é tocada.
 *
 * Também é o "Acrescentar informação" (09/12/2026): o operador completa o
 * pedido por conta própria, SEM o escritório ter devolvido — o caso do
 * operador que pede e diz "vou buscar as especificações". Vale enquanto o
 * pedido for rascunho (depois de enviado ao cliente, não muda mais). O texto
 * novo SUBSTITUI o anterior: o diálogo abre com o que já foi mandado, para
 * editar e completar. Se havia devolução aberta, ela é fechada.
 */
router.put("/orcamentos/pedidos/:id/responder", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Pedido inválido" });
  const resposta = String(req.body?.resposta || "").trim();
  if (resposta.length < PEDIDO_TEXTO_MIN) {
    return res.status(400).json({ error: "Escreva a informação que o escritório pediu." });
  }
  if (resposta.length > PEDIDO_TEXTO_MAX) {
    return res.status(400).json({ error: `Texto muito longo (máx. ${PEDIDO_TEXTO_MAX}).` });
  }
  try {
    const r = await pool.query(
      `UPDATE orcamentos
          SET revisao_resposta  = $1,
              revisao_feita_em  = NOW(),
              revisao_feita_por = $2,
              revisao_pedida_em = NULL
        WHERE id = $3 AND origem = 'operador' AND status = 'rascunho'
        RETURNING id, revisao_feita_em`,
      [resposta, req.user.id || null, id]
    );
    if (!r.rows.length) {
      return res.status(409).json({ error: "Este pedido já foi enviado ao cliente e não recebe mais informação. Fale com o escritório." });
    }
    console.log(`[operador] orçamento #${id}: informação devolvida por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[operador] PUT /orcamentos/pedidos/:id/responder:", err);
    return res.status(500).json({ error: "Erro ao gravar a resposta" });
  }
});

/**
 * PUT /operador/orcamentos/aprofundar/:os_id — o operador devolve ao
 * escritório o que apurou sobre o pedido do técnico. Body: { resposta }
 *
 * ⚠️ SÓ COM O PEDIDO ABERTO: sem isto qualquer O.S. ganharia um "o operador
 * apurou" que ninguém pediu. Grava a resposta e fecha a pendência.
 * O texto do técnico (`orcamento_observacoes`) não é tocado.
 */
router.put("/orcamentos/aprofundar/:os_id", authRequired, adminOnly, async (req, res) => {
  const osId = Number(req.params.os_id);
  if (!Number.isInteger(osId) || osId <= 0) return res.status(400).json({ error: "O.S. inválida" });
  const resposta = String(req.body?.resposta || "").trim();
  if (resposta.length < PEDIDO_TEXTO_MIN) {
    return res.status(400).json({ error: "Escreva o que você apurou." });
  }
  if (resposta.length > PEDIDO_TEXTO_MAX) {
    return res.status(400).json({ error: `Texto muito longo (máx. ${PEDIDO_TEXTO_MAX}).` });
  }
  try {
    const r = await pool.query(
      `UPDATE ordens_servico
          SET orcamento_revisao_resposta  = $1,
              orcamento_revisao_feita_em  = NOW(),
              orcamento_revisao_feita_por = $2,
              orcamento_revisao_pedida_em = NULL
        WHERE id = $3 AND orcamento_revisao_pedida_em IS NOT NULL
        RETURNING id, orcamento_revisao_feita_em`,
      [resposta, req.user.id || null, osId]
    );
    if (!r.rows.length) {
      return res.status(409).json({ error: "Este pedido não está mais com o operador — o escritório pode ter cancelado." });
    }
    console.log(`[operador] OS#${osId}: pedido de orçamento aprofundado por ${req.user.role}#${req.user.id}`);
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[operador] PUT /orcamentos/aprofundar/:os_id:", err);
    return res.status(500).json({ error: "Erro ao gravar o que você apurou" });
  }
});

/**
 * GET /operador/tecnicos
 *
 * A equipe que pode receber um chamado — id, nome, se está livre, quantos
 * chamados carrega. É a lista do seletor "Técnico" dos diálogos de abrir
 * chamado (31/08/2026).
 *
 * ⚠️ EXISTE PARA A TELA DE APROVADOS NÃO CHAMAR `GET /tecnicos`, e o motivo é
 * privacidade, não gosto: aquele endpoint devolve a ficha inteira do
 * funcionário — CPF, RG, endereço, data de nascimento — porque serve o cadastro
 * do admin. Uma tela que só precisa de nomes não tem por que receber isso, e
 * dado que não trafega não vaza.
 *
 * ⚠️ A tela da FILA não usa este endpoint: lá a equipe já vem no `/operador/fila`
 * (a tese da superfície: uma request monta a tela). Aqui é o mesmo raciocínio
 * do `/prazos` — é diálogo, e diálogo não entra no caminho crítico da lista.
 */
router.get("/tecnicos", authRequired, adminOnly, async (req, res) => {
  try {
    const r = await pool.query(SQL_EQUIPE);
    return res.json(r.rows);
  } catch (err) {
    console.error("[operador] GET /tecnicos:", err);
    return res.status(500).json({ error: "Erro ao buscar a equipe" });
  }
});

/**
 * GET /operador/prazos
 *
 * O que a AJUDA da tela explica: os prazos de cada prioridade e as faixas de
 * nível. Página: o diálogo "Como esta tela funciona", nas duas telas.
 *
 * ⚠️ ESTE ENDPOINT EXISTE PARA A AJUDA NÃO MENTIR. Os prazos moram em
 * `sla_definicoes` e são editáveis pelo admin; escritos à mão no front, eles
 * viram documentação que envelhece em silêncio — e é exatamente o que já
 * tinha acontecido: a dica do "Novo chamado" dizia "P2 24–48h" quando o
 * `ttr_min` de P2 é 1440 (24h), e "P4 conforme agenda" quando P4 tem 14400
 * (10 dias). Ajuda errada é pior que ajuda nenhuma, ainda mais para quem
 * abriu a ajuda justamente por não saber.
 *
 * ⚠️ E É PEDIDO SÓ QUANDO A AJUDA ABRE, não na carga da tela. A tese da
 * superfície ("uma request monta a tela inteira") é sobre MONTAR A TELA; um
 * diálogo que a maioria dos turnos nunca abre não entra no caminho crítico
 * da fila.
 */
router.get("/prazos", authRequired, adminOnly, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT prioridade, ttfr_min, sla_chegada_min, ttr_min
        FROM sla_definicoes
       ORDER BY prioridade
    `);
    return res.json({
      prazos: r.rows,
      // As faixas e a janela do sensor mudo saem daqui pelo mesmo motivo dos
      // prazos: são as MESMAS constantes que classificam a fila, no topo
      // deste arquivo. A ajuda não pode ter a sua própria versão delas.
      limiares: { baixo: NIVEL_BAIXO, critico: NIVEL_CRITICO },
      offline_min: OFFLINE_MINUTES,
    });
  } catch (err) {
    console.error("[operador] GET /prazos:", err);
    return res.status(500).json({ error: "Erro ao carregar os prazos" });
  }
});


/* ═══ Preventivas do mês ══════════════════════════════════════════════════
 *
 * A terceira tela do operador (`/operador/painel/preventivas`), no molde de
 * Aprovados. Pedido do Pedro (03/09/2026): *"preciso que em operador fique
 * todas as preventivas do mês, separada bonitinho as que já foram feitas e as
 * que faltam fazer, tem que dar para enviar esses chamados para o técnico por
 * região [...] ou escolher condomínio por condomínio qual vai para cada
 * técnico"*.
 *
 * ⚠️ O QUE ESTA TELA LISTA SÃO PLANOS, NÃO CHAMADOS — mesma escolha do
 * `meu-roteiro`. O chamado P4 só nasce quando o serviço começa
 * (`executarPlano`); listar chamados mostraria só o que já foi iniciado, e o
 * que a tela precisa responder é justamente o que FALTA.
 */

// GET /operador/preventivas?mes=YYYY-MM
//
// Uma request monta a tela inteira — mesma regra do painel do turno: os planos
// do mês com estado e responsável, mais os técnicos para o diálogo de escala.
router.get("/preventivas", authRequired, adminOnly, async (req, res) => {
  const mes = req.query.mes;
  if (mes != null && mes !== "" && !competenciaValida(mes)) {
    return res.status(400).json({ error: "mes inválido (use YYYY-MM)" });
  }
  const competencia = competenciaDe(mes);

  try {
    // ⚠️ A JANELA É O MÊS DA COMPETÊNCIA, e `proxima_em` é quem manda. Todo
    // plano de produção hoje é mensal, mas os de 90/180/365 dias existem no
    // schema: um semestral que vence em setembro É uma preventiva de setembro.
    //
    // ⚠️ O VENCIDO DE MESES ANTERIORES ENTRA JUNTO (`proxima_em` menor que o
    // dia 1), e é metade do ponto da tela: preventiva que passou do mês não
    // vira passado, vira dívida. Aparece com `atrasada` e sobe na lista.
    //
    // ⚠️ `$1::date` EM TODOS OS USOS. O mesmo parâmetro entra como valor e
    // dentro de comparação — é o 42P08 do CLAUDE.md, e a competência aparece
    // em seis lugares nesta query.
    const r = await pool.query(
      `SELECT
         pm.id, pm.titulo, pm.descricao, pm.periodicidade_dias,
         pm.proxima_em, pm.ultima_em, pm.sistemas,
         c.id     AS condominio_id,
         COALESCE(NULLIF(c.nome_fantasia,''), c.nome) AS condominio_nome,
         c.nome   AS condominio_razao_social,
         c.bairro, c.cidade, c.zona,
         -- ⚠️ ATRASADA E CONTRA O MES CORRENTE, NAO CONTRA O MES OLHADO
         -- (04/09/2026). Comparar com $1 (a competencia selecionada) fazia a
         -- tela mentir assim que alguem navegava para a frente: em novembro ela
         -- marcava 77 de 77 planos como atrasados, e o Pedro viu — "como algo no
         -- mes de dezembro pode estar vencido em setembro?".
         --
         -- Nao pode mesmo: atraso e uma pergunta sobre o RELOGIO, nao sobre a
         -- pagina que se esta lendo. Um plano so deve o mes depois que o mes
         -- passou de verdade.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         --
         -- ⚠️ E ISSO VALE OLHANDO PARA TRAS TAMBEM: em agosto, o que venceu em
         -- agosto e nao foi feito continua atrasado hoje — a comparacao com o
         -- mes corrente acerta os dois sentidos, e a competencia selecionada
         -- so acertava por acaso quando era o mes de hoje.
         pm.proxima_em < date_trunc('month', CURRENT_DATE)::date AS atrasada,

         pa.tecnico_id            AS atribuido_tecnico_id,
         ta.nome                  AS atribuido_tecnico_nome,
         pa.atribuido_em,
         ua.nome                  AS atribuido_por_nome,

         zr.tecnico_id            AS zona_tecnico_id,
         tz.nome                  AS zona_tecnico_nome,

         cha.id         AS chamado_aberto_id,
         cha.status     AS chamado_aberto_status,
         -- ⚠️ QUEM ESTA NO CHAMADO ABERTO (04/09/2026). "Em campo" so e verdade
         -- se alguem foi: o job cria o chamado do mes sozinho, sem tecnico, e
         -- sem esta coluna o estadoDa lia 69 planos como "em campo" com NINGUEM
         -- em campo — e a tela esconde o despacho nesse estado. Ver estadoDa.
         cha.tecnico_id AS chamado_aberto_tecnico_id,
         -- ⚠️ OS DOIS CARIMBOS QUE SEPARAM "TEM DONO" DE "ESTA LA" (14/09/2026).
         -- Ter tecnico nao e estar em campo: o estadoDa le estes dois para
         -- dizer escalada / a caminho / em campo, e sem eles a tela voltava a
         -- chamar de "em campo" um plano que so mudou de dono. Ver estadoDa.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         cha.tecnico_a_caminho_em AS chamado_aberto_a_caminho_em,
         chf.id     AS chamado_fechado_id,
         chf.fechado_em,
         (pm.ultima_em IS NOT NULL
          AND pm.ultima_em >= $1::date
          AND pm.ultima_em < ($1::date + INTERVAL '1 month')) AS feita_no_mes,

         -- A O.S. que deu a baixa, quando a preventiva foi APROVEITADA numa
         -- visita de outro chamado (migration 084). Sem isto a placa diz
         -- "Feita" e nao ha nada na tela que explique quem a fez — e ninguem
         -- consegue desfazer um engano.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         osb.id     AS baixa_os_id,
         osb.numero AS baixa_os_numero,
         -- ⚠️ E QUEM ASSINOU ESSA O.S. (21/09/2026). Regra do Pedro: preventiva
         -- fechada tem origem, ponto — ou uma O.S. com preventiva mensal, e
         -- entao tem o tecnico que a fez, ou o "Ja foi feito" do operador, que
         -- tem nome e hora. A placa dizia "sem tecnico definido" nas que foram
         -- aproveitadas porque so olhava atribuicao e zona, e a visita nao
         -- passou por nenhuma das duas: quem foi esta na O.S.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         tosb.nome  AS baixa_os_tecnico_nome,
         tose.nome  AS exec_os_tecnico_nome,

         -- A BAIXA MARCADA A MAO nesta competencia (migration 085). E o
         -- "Ja foi feito" de Aprovados trazido para ca: visita que aconteceu
         -- sem passar pelo sistema — sem chamado, ou com o chamado do mes
         -- orfao — e que sem isto ficaria cobrada para sempre.
         -- ⚠️ QUEM DECIDE O ESTADO CONTINUA SENDO O estadoDa. Estas colunas
         -- so alimentam ele e o rodape da placa; a regra de "feita" nao pode
         -- ter uma segunda versao dentro desta query.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         -- ⚠️ A ULTIMA DEVOLUCAO DO CHAMADO ABERTO (14/09/2026). O tecnico
         -- devolve, o chamado volta para a fila, e a tela nao tinha NADA que
         -- contasse isso: o plano voltava a "a fazer" identico a um que ninguem
         -- tocou, e pior, se o operador reescalasse ele voltava a dizer
         -- "em campo". Pedido do Pedro: *"nao fica claro que o tecnico
         -- devolveu"*.
         --
         -- O dado sempre existiu em historico_chamados com campo_alterado =
         -- 'devolvido' (valor_novo = o motivo em texto, escrito pelo tecnico).
         -- Faltava alguem ler.
         --
         -- ⚠️ SO A ULTIMA, e do chamado que esta ABERTO. Devolucao de um ciclo
         -- passado nao e informacao sobre este mes; e historia, e o lugar dela
         -- e a ficha do chamado.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         dev.alterado_em AS devolvido_em,
         dev.valor_novo  AS devolvido_motivo,
         udev.nome       AS devolvido_por_nome,

         bm.marcada_em AS baixa_manual_em,
         ubm.nome      AS baixa_manual_por_nome,

         -- A O.S. QUE EXECUTOU A PREVENTIVA (10/09/2026), quando ela foi feita
         -- pelo caminho normal: o tecnico finaliza a O.S. no predio e isso
         -- FECHA o chamado do plano. O vinculo sempre existiu em duas pernas —
         -- chamados.plano_manutencao_id e ordens_servico.chamado_id — e
         -- ninguem percorria a segunda: a placa dizia "Feita" e o documento
         -- que prova a visita nao tinha como ser aberto.
         --
         -- ⚠️ E A MESMA REGRA DE APROVADOS: UMA O.S. POR PLACA. Quando existem
         -- as duas, quem aparece e a que EXECUTOU; a aproveitada (osb, via
         -- ultima_os_id) so entra quando e a unica. Quem escolhe e o front.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         ose.id            AS exec_os_id,
         ose.numero        AS exec_os_numero,
         ose.finalizada_em AS exec_os_finalizada_em
       FROM planos_manutencao pm
       JOIN condominios c ON c.id = pm.condominio_id AND c.ativo = TRUE
       LEFT JOIN planos_atribuicoes pa
              ON pa.plano_id = pm.id AND pa.competencia = $1::date
       LEFT JOIN tecnicos ta ON ta.id = pa.tecnico_id
       LEFT JOIN usuarios ua ON ua.id = pa.atribuido_por
       LEFT JOIN LATERAL (
         SELECT pzr.tecnico_id
           FROM planos_zona_responsavel pzr
          WHERE pzr.zona = c.zona
          ORDER BY pzr.tecnico_id
          LIMIT 1
       ) zr ON TRUE
       LEFT JOIN tecnicos tz ON tz.id = zr.tecnico_id
       LEFT JOIN ordens_servico osb ON osb.id = pm.ultima_os_id
       LEFT JOIN planos_baixas_manuais bm
              ON bm.plano_id = pm.id AND bm.competencia = $1::date
       LEFT JOIN usuarios ubm ON ubm.id = bm.marcada_por
       LEFT JOIN LATERAL (
         SELECT ch.id, ch.status, ch.tecnico_id, ch.tecnico_a_caminho_em
           FROM chamados ch
          WHERE ch.plano_manutencao_id = pm.id
            AND ch.status NOT IN ('fechado', 'cancelado')
            -- ⚠️ MES FUTURO NAO HERDA O CHAMADO ABERTO (30/11/2026). O chamado
            -- aberto de hoje e do ciclo corrente (ou divida); o plano so aparece
            -- no mes seguinte porque o job ja rolou proxima_em. Sem este corte,
            -- dezembro mostrava a devolucao de novembro do Collori. O Pedro:
            -- "pq esta aparecendo em dezembro que foi devolvida".
            -- Com cha nulo, a devolucao (dev) tambem some sozinha.
            -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
            AND $1::date <= date_trunc('month', CURRENT_DATE)::date
          ORDER BY ch.id DESC LIMIT 1
       ) cha ON TRUE
       -- ⚠️ DEPENDE DO cha E POR ISSO VEM DEPOIS DELE (mesma regra do ose com
       -- o chf, logo abaixo): um LATERAL so enxerga o que ja foi juntado a sua
       -- esquerda.
       LEFT JOIN LATERAL (
         SELECT h.alterado_em, h.valor_novo, h.alterado_por
           FROM historico_chamados h
          WHERE h.chamado_id = cha.id
            AND h.campo_alterado = 'devolvido'
          ORDER BY h.alterado_em DESC LIMIT 1
       ) dev ON TRUE
       LEFT JOIN usuarios udev ON udev.id = dev.alterado_por
       LEFT JOIN LATERAL (
         SELECT ch.id, ch.fechado_em FROM chamados ch
          WHERE ch.plano_manutencao_id = pm.id
            AND ch.status = 'fechado'
            AND ch.fechado_em >= $1::date
            AND ch.fechado_em <  ($1::date + INTERVAL '1 month')
          ORDER BY ch.fechado_em DESC LIMIT 1
       ) chf ON TRUE
       -- ⚠️ DEPENDE DO chf E POR ISSO VEM DEPOIS DELE: um LATERAL so enxerga o
       -- que ja foi juntado a sua esquerda. Invertida a ordem, chf.id ainda
       -- nao existe e o Postgres recusa a query — o mesmo cuidado que o
       -- GET /operador/orcamentos ja registra entre os dois laterais dele.
       LEFT JOIN LATERAL (
         SELECT os2.id, os2.numero, os2.finalizada_em, os2.tecnico_id
           FROM ordens_servico os2
          WHERE os2.chamado_id = chf.id
          ORDER BY (os2.finalizada_em IS NOT NULL) DESC, os2.finalizada_em DESC, os2.id DESC
          LIMIT 1
       ) ose ON TRUE
       LEFT JOIN tecnicos tosb ON tosb.id = osb.tecnico_id
       LEFT JOIN tecnicos tose ON tose.id = ose.tecnico_id
       WHERE pm.ativo = TRUE
         -- ⚠️ DUAS PORTAS PARA O MES, E A SEGUNDA FALTAVA (04/09/2026).
         -- (Sem crase em nenhum comentario daqui: eles vivem dentro de um
         --  template literal, e a crase FECHA a string. Ver CLAUDE.md — e sim,
         --  eu cai nessa de novo escrevendo justamente este comentario.)
         --
         -- proxima_em e a data da PROXIMA visita, e o job a ROLA para o ciclo
         -- seguinte no instante em que abre o chamado (executarPlano). Com so a
         -- primeira condicao, a preventiva saia desta tela exatamente quando o
         -- trabalho dela COMECAVA: em 04/09 o job rodou as 15h24, rolou os 73
         -- planos para 04/10, e setembro — com 69 chamados abertos — passou a
         -- listar ZERO. O Pedro: "na pagina do operador esta tudo no mes de
         -- outubro".
         --
         -- A pergunta da tela e "o que e o trabalho DESTE mes", e um plano e
         -- desta competencia de dois jeitos: ou ele VENCE aqui (ou antes, que e
         -- divida — por isso nao ha limite inferior), ou ele JA RODOU aqui.
         -- ultima_em e a segunda porta: executarPlano grava
         -- ultima_em = CURRENT_DATE na mesma transacao em que abre o chamado.
         --
         -- ⚠️ Nao e a mesma coisa que feita_no_mes la em cima: aquilo decide o
         -- ESTADO da linha; isto decide se a linha EXISTE. Um plano que rodou e
         -- cujo chamado ainda esta aberto entra por aqui e sai como "em campo".
         -- ⚠️ MES FUTURO NAO ACUMULA DIVIDA (04/09/2026, ideia do Pedro:
         -- "talvez o que faça sentido é que nos meses seguintes não apareça
         -- nada até o plano do mês em questão entrar em vigor").
         --
         -- Ele esta certo, e o argumento e melhor que o meu conserto anterior.
         -- A ausencia de limite inferior existe para a DIVIDA: preventiva que
         -- passou do mes nao vira passado, vira cobranca, e por isso sobe na
         -- lista do mes corrente. Mas divida so existe para tras.
         --
         -- Numa competencia FUTURA a mesma regra virava outra coisa: olhando
         -- novembro, todo plano de outubro entrava — e a pagina de novembro
         -- mostrava 77 predios que nao sao trabalho de novembro. O plano so
         -- passa a ser de novembro quando o de outubro for executado e a data
         -- rolar; ate la, novembro nao tem nada.
         -- (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
         --
         -- Entao a regra muda de lado conforme o mes olhado:
         --   passado ou corrente → vence nela OU ANTES (divida), ou ja rodou nela;
         --   futuro              → so o que vence NELA.
         AND (
           (
             $1::date <= date_trunc('month', CURRENT_DATE)::date
             AND (pm.proxima_em < ($1::date + INTERVAL '1 month')
                  OR (pm.ultima_em >= $1::date
                      AND pm.ultima_em <  ($1::date + INTERVAL '1 month')))
           )
           OR
           (
             $1::date > date_trunc('month', CURRENT_DATE)::date
             AND pm.proxima_em >= $1::date
             AND pm.proxima_em <  ($1::date + INTERVAL '1 month')
           )
         )
       ORDER BY pm.proxima_em ASC, c.zona NULLS LAST, 8`,
      [competencia]
    );

    const planos = r.rows.map((p) => ({
      ...p,
      // O que a preventiva cobre, já em texto (migration 110).
      sistemas_rotulos: rotulosSistemas(p.sistemas),
      estado: estadoDa(p),
      // ⚠️ UM OBJETO, NAO TRES CAMPOS SOLTOS: a tela pergunta "houve
      // devolucao?" uma vez so, e `devolucao && ...` e mais dificil de
      // esquecer do que conferir tres colunas que podem vir meio preenchidas.
      devolucao: p.devolvido_em
        ? { em: p.devolvido_em, motivo: p.devolvido_motivo, tecnico_nome: p.devolvido_por_nome }
        : null,
      tecnico_id:   p.atribuido_tecnico_id || p.zona_tecnico_id || null,
      tecnico_nome: p.atribuido_tecnico_nome || p.zona_tecnico_nome || null,
      tecnico_origem: origemDoTecnico(p),
      // ⚠️ QUEM FEZ NAO E QUEM E O DONO (21/09/2026). `tecnico_nome` responde
      // "de quem e este mes" — atribuicao ou zona — e e o que a barra de
      // despacho usa. Numa preventiva JA FEITA a pergunta e outra, e a resposta
      // nao esta em nenhuma das duas: esta na O.S. assinada no predio, ou na
      // assinatura do "Ja foi feito". Sem este campo a placa dizia "sem tecnico
      // definido" numa visita que aconteceu e tem documento.
      // Campo proprio, e nao um fallback dentro de `tecnico_nome`, porque
      // misturar os dois faria a tela oferecer para despachar quem ja foi.
      feita_por_nome:
        p.exec_os_tecnico_nome || p.baixa_os_tecnico_nome || p.baixa_manual_por_nome || null,
    }));

    // A equipe, para o diálogo de escala. `abertos` deixa a tela dizer quem já
    // está carregado antes de somar mais um prédio.
    //
    // ⚠️ `cargo = 'tecnico'`, E ISSO FALTAVA (04/09/2026). A tabela `tecnicos`
    // guarda o QUADRO INTEIRO, não só quem vai a campo: em produção são 11
    // ativos — 6 técnicos, 3 gestores e 2 do administrativo —, e a barra de
    // despacho desta tela oferecia os 11. Relato do Pedro: "está aparecendo
    // todos os colaboradores, não apenas os técnicos".
    //
    // ⚠️ A REGRA É A DO `resolverTecnico`, e o `SQL_EQUIPE` no topo deste
    // arquivo já a escreve com o aviso de que "as duas precisam responder
    // igual, senão a tela oferece quem a gravação recusa". Esta query nasceu
    // depois e copiou só metade — é exatamente a divergência que aquele aviso
    // existe para impedir. `COALESCE` porque a coluna nasceu depois das linhas
    // e o nulo é técnico.
    const tec = await pool.query(
      `SELECT t.id, t.nome,
              (SELECT count(*)::int FROM chamados ch
                WHERE ch.tecnico_id = t.id
                  AND ch.status IN ('aberto','em_atendimento')) AS abertos
         FROM tecnicos t
        WHERE t.ativo = TRUE
          AND COALESCE(t.cargo, 'tecnico') = 'tecnico'
        ORDER BY t.nome`
    );

    // ⚠️ A META É DA EQUIPE, NÃO VENCIMENTO DO PRÉDIO: "normalmente fazemos
    // todas antes do dia 10". Passar dela é sinal de ritmo; o vermelho fica
    // reservado para o mês que virou sem a visita. Configurável em
    // `PATCH /admin/configuracoes` (`preventivas.dia_meta`).
    const diaMeta = await getConfigInt("preventivas.dia_meta", 10);

    return res.json({
      mes: mesDe(competencia),
      competencia,
      dia_meta: diaMeta,
      planos,
      tecnicos: tec.rows,
    });
  } catch (err) {
    console.error("[operador] GET /preventivas:", err);
    return res.status(500).json({ error: "Erro ao carregar as preventivas do mês" });
  }
});

// POST /operador/preventivas/atribuir
// Body: { plano_ids: [1,2,3], tecnico_id: 5|null, mes?: "YYYY-MM" }
//
// Escala (ou desescala, com `tecnico_id` nulo) um lote de preventivas. É a
// mesma rota para os dois caminhos que o Pedro pediu — "por região" é a tela
// mandando os ids de uma zona, "condomínio por condomínio" é ela mandando os
// que a pessoa marcou. O backend não precisa saber a diferença.
//
// ⚠️ EM LOTE E NUMA TRANSAÇÃO. Despachar uma zona é uma decisão só; metade
// escalada e metade não deixaria a tela mentir sobre o que foi enviado.
router.post("/preventivas/atribuir", authRequired, adminOnly, async (req, res) => {
  const { plano_ids, tecnico_id, mes } = req.body || {};

  if (!Array.isArray(plano_ids) || !plano_ids.length) {
    return res.status(400).json({ error: "Escolha ao menos uma preventiva" });
  }
  if (plano_ids.length > 200) {
    return res.status(400).json({ error: "No máximo 200 preventivas por vez" });
  }
  const ids = plano_ids.map(Number);
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) {
    return res.status(400).json({ error: "plano_ids inválido" });
  }
  if (mes != null && mes !== "" && !competenciaValida(mes)) {
    return res.status(400).json({ error: "mes inválido (use YYYY-MM)" });
  }
  const competencia = competenciaDe(mes);

  // Nulo desescala — é como a tela devolve um prédio para a régua da zona, e é
  // o `id: null` que o `resolverTecnico` já devolve para entrada vazia.
  //
  // ⚠️ QUEM VALIDA É O SERVIÇO, não esta rota (04/09/2026). A checagem que
  // estava aqui era `WHERE id = $1 AND ativo = TRUE` — sem o `cargo` —, então
  // a gravação aceitava escalar uma preventiva para um gestor ou para o
  // administrativo. Era o mesmo furo do `SELECT` da listagem, e a existência
  // do `chamado-atribuicao.service.js` é a resposta registrada para ele: a
  // regra é de NEGÓCIO e mora num lugar só.
  const alvo = await resolverTecnico(tecnico_id);
  if (!alvo.ok) return res.status(400).json({ error: alvo.erro });
  const tecId = alvo.id;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // ⚠️ SÓ PLANOS ATIVOS, e o filtro é aqui e não no front: a tela lista o mês
    // corrente, mas a requisição chega com ids que podem ter sido desativados
    // entre o carregamento e o clique.
    const validos = await client.query(
      "SELECT id FROM planos_manutencao WHERE id = ANY($1::int[]) AND ativo = TRUE",
      [ids]
    );
    const idsOk = validos.rows.map((x) => x.id);
    if (!idsOk.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Nenhuma preventiva válida entre as escolhidas" });
    }

    if (tecId === null) {
      await client.query(
        "DELETE FROM planos_atribuicoes WHERE plano_id = ANY($1::int[]) AND competencia = $2::date",
        [idsOk, competencia]
      );
    } else {
      // ⚠️ UPSERT, não INSERT. Reescalar um prédio já escalado é o caso comum
      // (técnico entrou de férias no meio do mês); um INSERT cru estouraria na
      // chave primária e o operador levaria "erro" para uma ação que faz sentido.
      await client.query(
        `INSERT INTO planos_atribuicoes (plano_id, competencia, tecnico_id, atribuido_por)
         SELECT id, $2::date, $3::int, $4::int FROM unnest($1::int[]) AS t(id)
         ON CONFLICT (plano_id, competencia) DO UPDATE
            SET tecnico_id    = EXCLUDED.tecnico_id,
                atribuido_em  = NOW(),
                atribuido_por = EXCLUDED.atribuido_por`,
        [idsOk, competencia, tecId, req.user.id]
      );
    }

    // ⚠️ O DESPACHO ADOTA O CHAMADO QUE JA EXISTE (04/09/2026).
    //
    // O job cria o chamado P4 do mes sozinho e SEM tecnico. Ate aqui, escalar
    // gravava so em `planos_atribuicoes` — o chamado continuava orfao, o
    // tecnico nao via o servico no app dele, e o proprio chamado sumia da fila
    // do turno (o filtro de 04/09 so mostra preventiva `em_atendimento`).
    // Ou seja: o operador despachava e o servico nao chegava a ninguem.
    //
    // ⚠️ SO O CHAMADO ABERTO, e so o do plano escalado. Fechado e cancelado
    // ficam como estao: sao passado, e reescrever o tecnico neles reescreveria
    // a historia de quem fez o servico.
    //
    // ⚠️ NA MESMA TRANSACAO da escala. Meio despachado — escala gravada e
    // chamado sem dono, ou o contrario — e a divergencia que esta tela existe
    // para nao ter.
    //
    // Desescalar (`tecId` nulo) tambem limpa: o chamado volta a esperar alguem,
    // que e o que a tela passa a mostrar.
    //
    // ⚠️ E SÓ O CHAMADO DESTA COMPETÊNCIA (02/10/2026, migration 087). A busca
    // era por plano e status, de qualquer mês — e em 01/10 escalar outubro do
    // AGUIA DE HAIA adotou um chamado aberto em setembro: o Alex recebeu no app
    // um serviço com data de 28/09 de um prédio visitado naquele dia, e
    // estranhou com razão. Chamado de outro mês fica onde está; o de mês
    // vencido a virada cancela, o de mês futuro espera a escala dele.
    const chamados = await client.query(
      `SELECT ch.id, ch.tecnico_id
         FROM chamados ch
        WHERE ch.plano_manutencao_id = ANY($1::int[])
          AND ch.status IN ('aberto', 'em_atendimento')
          AND ch.competencia = $3::date
          AND ch.tecnico_id IS DISTINCT FROM $2::int
        FOR UPDATE`,
      [idsOk, tecId, competencia]
    );
    if (chamados.rows.length) {
      await client.query(
        `UPDATE chamados SET tecnico_id = $2::int WHERE id = ANY($1::int[])`,
        [chamados.rows.map((c) => c.id), tecId]
      );
      // O historico do chamado e a memoria de quem mandou quem — despacho que
      // nao passa pela tela do chamado sumiria dele.
      for (const c of chamados.rows) {
        await registrarMudancas({
          client,
          chamadoId: c.id,
          antes: { tecnico_id: c.tecnico_id },
          depois: { tecnico_id: tecId },
          alteradoPor: req.user.id,
        });
      }
    }

    await client.query("COMMIT");
    return res.json({
      ok: true,
      competencia,
      mes: mesDe(competencia),
      atribuidos: idsOk.length,
      // Quantos chamados ja existentes mudaram de dono junto — a tela usa para
      // dizer que o servico foi mesmo parar no app de alguem.
      chamados_atualizados: chamados.rows.length,
      // Os ids que a tela mandou e não existem mais: ela some com eles em vez
      // de deixar linha fantasma marcada.
      ignorados: ids.filter((n) => !idsOk.includes(n)),
      tecnico_id: tecId,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[operador] POST /preventivas/atribuir:", err);
    return res.status(500).json({ error: "Erro ao escalar as preventivas" });
  } finally {
    client.release();
  }
});

/**
 * POST /operador/orcamentos/:id/chamado
 *
 * Abre um chamado para EXECUTAR um orçamento aprovado, já vinculado a ele
 * (`chamados.orcamento_id`, migration 079).
 *
 * ⚠️ POR QUE NÃO REUSAR `POST /chamados`. Aquela rota é a porta genérica e
 * não conhece orçamento: ela não sabe de qual prédio o orçamento é, não
 * escreve o vínculo e não tem como impedir o clique duplo. Repetir o
 * `INSERT` aqui é o preço de a ligação existir — e é um `INSERT` só, com a
 * mesma validação de título e descrição.
 *
 * ⚠️ E NÃO APLICA O BUMP DE RECORRÊNCIA de `POST /chamados`. Lá, dois
 * chamados da mesma categoria no mesmo prédio em 30 dias sobem um nível —
 * é detecção de problema que volta. Aqui o chamado nasce de um serviço
 * AUTORIZADO: subir a prioridade de uma limpeza agendada porque houve outra
 * limpeza no mês passado inverteria a fila do turno com trabalho de rotina.
 *
 * O prédio NÃO vem do corpo da requisição: vem do orçamento. Deixar o front
 * mandar permitiria abrir, a partir do orçamento de um prédio, um chamado em
 * outro — e o vínculo passaria a mentir.
 */
// ⚠️ A lista mora no `prioridade.service.js` — ver o cabeçalho de lá.
const { CATEGORIAS: CATEGORIAS_CHAMADO } = require("../services/prioridade.service");
const PRIORIDADES_CHAMADO = ["p1", "p2", "p3", "p4"];

router.post("/orcamentos/:id/chamado", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "Orçamento inválido" });

  const { titulo, descricao, categoria, prioridade, tecnico_id } = req.body || {};
  if (!titulo || typeof titulo !== "string" || !titulo.trim())
    return res.status(400).json({ error: "Escreva um título para o chamado" });
  if (!descricao || typeof descricao !== "string" || descricao.trim().length < 5)
    return res.status(400).json({ error: "Descreva o serviço com pelo menos 5 caracteres" });
  if (categoria && !CATEGORIAS_CHAMADO.includes(categoria))
    return res.status(400).json({ error: "Categoria inválida" });
  if (prioridade && !PRIORIDADES_CHAMADO.includes(prioridade))
    return res.status(400).json({ error: "Prioridade inválida" });

  try {
    const tec = await resolverTecnico(tecnico_id);
    if (!tec.ok) return res.status(400).json({ error: tec.erro });

    const orc = await pool.query(
      `SELECT id, numero, status, condominio_id FROM orcamentos WHERE id = $1`, [id]
    );
    if (!orc.rows.length)
      return res.status(404).json({ error: "Orçamento não encontrado" });

    const o = orc.rows[0];
    // A tela lista só aprovados; a checagem existe porque a rota é uma porta
    // e portas se abrem por URL. Um chamado que promete executar um orçamento
    // recusado é pior que um erro.
    if (o.status !== "aprovado")
      return res.status(409).json({ error: "Este orçamento não está aprovado." });

    // ⚠️ CLIQUE DUPLO É O CASO NORMAL, não a exceção: a lista não recarrega
    // sozinha (ver o comentário no operador-orcamentos.js) e o operador está
    // ao telefone. Havendo chamado ABERTO deste orçamento, devolve o que já
    // existe com 200 e `ja_existia` — o front leva para ele em vez de mostrar
    // erro. Chamado FECHADO não bloqueia: o serviço pode voltar.
    const aberto = await pool.query(
      `SELECT id, tecnico_id FROM chamados
        WHERE orcamento_id = $1 AND status IN ('aberto','em_atendimento')
        ORDER BY criado_em DESC LIMIT 1`, [id]
    );
    if (aberto.rows.length) {
      const ja = aberto.rows[0];
      // ⚠️ O TÉCNICO ESCOLHIDO NÃO SE PERDE NO CLIQUE DUPLO — mas só PREENCHE
      // VAZIO, nunca troca. Quem clicou de novo escolhendo alguém quis
      // despachar este serviço; devolver "já existia" e ignorar a escolha faria
      // a tela dizer que registrou algo que não registrou. Trocar um técnico
      // que já estava lá seria o outro extremo: o segundo clique desfazendo,
      // sem aviso, o despacho do primeiro (ou o de outro operador).
      let atribuido = false;
      if (tec.id && !ja.tecnico_id) {
        const upd = await pool.query(
          `UPDATE chamados
              SET tecnico_id = $2,
                  primeira_resposta_em = COALESCE(primeira_resposta_em, NOW()),
                  atualizado_em = NOW()
            WHERE id = $1 AND tecnico_id IS NULL
        RETURNING id, tecnico_id`,
          [ja.id, tec.id]
        );
        atribuido = upd.rows.length > 0;
        if (atribuido) {
          registrarMudancas({
            chamadoId: ja.id,
            antes: { tecnico_id: null },
            depois: { tecnico_id: tec.id },
            alteradoPor: req.user.id,
          });
        }
      }
      return res.json({ id: ja.id, ja_existia: true, tecnico_atribuido: atribuido });
    }

    // ⚠️ `$7::int` NAS DUAS APARIÇÕES: o mesmo parâmetro como valor de coluna e
    // dentro de um CASE deduz tipos diferentes e o Postgres recusa a query no
    // parse (42P08). Ver CLAUDE.md — e a rota de responder orçamento, que
    // nasceu quebrada exatamente assim.
    // ⚠️ Atribuir marca o TTFR (mesma regra do PATCH) e NÃO mexe no status:
    // `em_atendimento` continua sendo só do app do técnico.
    const ins = await pool.query(
      `INSERT INTO chamados
         (condominio_id, titulo, descricao, prioridade, categoria, orcamento_id,
          tecnico_id, primeira_resposta_em, status)
       VALUES ($1, $2, $3, $4, $5, $6,
               $7::int, CASE WHEN $7::int IS NULL THEN NULL ELSE NOW() END, 'aberto')
       RETURNING id, status, prioridade, categoria, titulo, condominio_id, orcamento_id,
                 tecnico_id, criado_em`,
      [
        o.condominio_id || null,
        titulo.trim().slice(0, 255),
        descricao.trim().slice(0, 4000),
        prioridade || "p4",
        categoria || "manutencao",
        id,
        tec.id,
      ]
    );
    const novo = ins.rows[0];
    registrarCriacao({ chamadoId: novo.id, alteradoPor: req.user.id });
    if (novo.tecnico_id) {
      registrarMudancas({
        chamadoId: novo.id,
        antes: { tecnico_id: null },
        depois: { tecnico_id: novo.tecnico_id },
        alteradoPor: req.user.id,
      });
    }
    return res.status(201).json({ ...novo, ja_existia: false });
  } catch (err) {
    console.error("[operador] POST /orcamentos/:id/chamado:", err);
    return res.status(500).json({ error: "Erro ao abrir o chamado deste orçamento" });
  }
});

/**
 * POST   /operador/orcamentos/:id/executado   — marca como feito
 * DELETE /operador/orcamentos/:id/executado   — desfaz
 *
 * O quarto estado da tela "Aprovados": o serviço foi feito **sem chamado
 * nenhum**. Migration 080.
 *
 * ⚠️ NÃO ACEITA DATA NEM AUTOR DO CORPO. `executado_em` é `NOW()` e
 * `executado_por` é quem está logado. Deixar o front mandar transformaria um
 * registro de atendimento em campo livre — e o valor dele é justamente ser
 * carimbo, não digitação.
 *
 * ⚠️ E NÃO MEXE EM `status`, que continua `aprovado`. Ver o comentário da
 * migration: "executado" é fato do atendimento, não estado do documento.
 *
 * ⚠️ O DELETE existe porque a marcação é de um clique e sem confirmação —
 * essa é a troca. Confirmação a cada marcação cobra de todo mundo o preço do
 * erro de alguns; desfazer cobra só de quem errou. Sem ele, a única saída de
 * um clique errado seria mexer no banco.
 */
router.post("/orcamentos/:id/executado", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "Orçamento inválido" });
  try {
    // ⚠️ `COALESCE(executado_em, NOW())`: marcar duas vezes não reescreve a
    // data da primeira. É a mesma regra de `primeira_resposta_em` no SLA
    // (chamados-sla.md) — a primeira escrita ganha.
    const r = await pool.query(
      `UPDATE orcamentos
          SET executado_em  = COALESCE(executado_em, NOW()),
              executado_por = COALESCE(executado_por, $2)
        WHERE id = $1 AND status = 'aprovado'
        RETURNING id, executado_em`,
      [id, req.user.id]
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "Orçamento aprovado não encontrado" });
    return res.json(r.rows[0]);
  } catch (err) {
    console.error("[operador] POST /orcamentos/:id/executado:", err);
    return res.status(500).json({ error: "Erro ao marcar o orçamento como feito" });
  }
});

router.delete("/orcamentos/:id/executado", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "Orçamento inválido" });
  try {
    const r = await pool.query(
      `UPDATE orcamentos
          SET executado_em = NULL, executado_por = NULL
        WHERE id = $1
        RETURNING id`,
      [id]
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "Orçamento não encontrado" });
    return res.json({ id: r.rows[0].id, executado_em: null });
  } catch (err) {
    console.error("[operador] DELETE /orcamentos/:id/executado:", err);
    return res.status(500).json({ error: "Erro ao desfazer" });
  }
});

/**
 * POST   /operador/preventivas/:id/feita   — a visita deste mês já aconteceu
 * DELETE /operador/preventivas/:id/feita   — desfaz
 *
 * O "Já foi feito" de Aprovados, na tela de Preventivas (10/09/2026,
 * migration 085). Pedido do Pedro: *"quero implementar na tela de preventiva
 * do operador para ele marcar q a preventiva já foi feita, igual tem em
 * orçamentos aprovados"*.
 *
 * O caso real: o técnico foi ao prédio, fez a visita e nada disso passou pelo
 * sistema — não houve chamado, ou o chamado do mês nasceu órfão pelo job e
 * ninguém tocou nele. Sem esta rota a preventiva fica cobrada até o fim dos
 * tempos, e a única saída seria mexer no banco.
 *
 * ⚠️ MARCAR ROLA O CICLO DO PLANO — `ultima_em`, `proxima_em` e
 * `ultima_os_id`, a mesma aritmética de `executarPlano` e `darBaixaPorOS`
 * (meses de calendário). Gravar só a linha da baixa deixaria `proxima_em` no
 * passado, e o job reabriria o chamado do mês na madrugada seguinte: a
 * preventiva marcada como feita voltaria como "em campo".
 *
 * ⚠️ E CANCELA O CHAMADO DO MÊS, quando existe um aberto. Ele pede um serviço
 * que já aconteceu: deixá-lo de pé mantém o prédio no roteiro do técnico e na
 * fila. O id fica guardado na baixa para o desfazer reabri-lo.
 *
 * ⚠️ MAS NÃO QUANDO ALGUÉM JÁ SAIU PARA ELE. O serviço que está andando agora
 * é encerrado pela O.S. que o técnico assina no prédio; marcar por fora criaria
 * duas verdades sobre a mesma visita — a mesma razão pela qual o "Já foi feito"
 * de Aprovados só aparece no estado livre.
 *
 * ⚠️ E "ANDANDO" PASSOU A EXIGIR DESLOCAMENTO (14/09/2026). Este guard recusava
 * por `tecnico_id` preenchido, que era a definição antiga de "em campo" — e ter
 * dono não é estar no prédio. Mantê-lo assim abriria uma divergência com a
 * tela: `escalada` mostra a caixa "Já foi feita" (o front decide por
 * `andando()`), e a rota responderia 409 dizendo que a preventiva está em
 * campo. Caixa que aparece e recusa é pior que caixa que não aparece.
 *
 * Agora o corte é o mesmo dos dois lados: recusa com `em_atendimento` ou com
 * `tecnico_a_caminho_em`. Com dono e parado, o operador pode marcar — é
 * exatamente o caso do técnico que devolveu e ninguém foi.
 *
 * ⚠️ NÃO ACEITA DATA NEM AUTOR DO CORPO — só a competência. `marcada_em` é
 * `NOW()` e `marcada_por` é quem está logado: o valor do registro é ser
 * carimbo, não digitação. Mesma regra do `executado_em` do orçamento.
 */
router.post("/preventivas/:id/feita", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "Preventiva inválida" });

  const mes = req.body?.mes;
  if (mes != null && mes !== "" && !competenciaValida(mes)) {
    return res.status(400).json({ error: "mes inválido (use YYYY-MM)" });
  }
  const competencia = competenciaDe(mes);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const planoRes = await client.query(
      `SELECT id, condominio_id, periodicidade_dias, proxima_em, ultima_em, ultima_os_id
         FROM planos_manutencao
        WHERE id = $1 AND ativo = TRUE
        FOR UPDATE`,
      [id]
    );
    if (!planoRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Plano de manutenção não encontrado ou inativo" });
    }
    const plano = planoRes.rows[0];

    // ⚠️ O CHAMADO ABERTO DECIDE SE ESTA ROTA PODE AGIR. Com técnico dentro, o
    // serviço está andando e quem o encerra é a O.S.; sem técnico, é o chamado
    // órfão do job e ele sai de cena junto com a baixa.
    //
    // ⚠️ O CHAMADO DA COMPETÊNCIA MARCADA, não "o aberto do plano" (02/10/2026,
    // migration 087). Marcar setembro como feito cancelaria o chamado de
    // OUTUBRO, se fosse ele o aberto — e o técnico escalado perderia o
    // serviço do mês por causa de um mês que já passou.
    const chRes = await client.query(
      `SELECT id, status, tecnico_id, tecnico_a_caminho_em FROM chamados
        WHERE plano_manutencao_id = $1
          AND competencia = $2::date
          AND status NOT IN ('fechado', 'cancelado')
        ORDER BY id DESC LIMIT 1
        FOR UPDATE`,
      [id, competencia]
    );
    const chamado = chRes.rows[0] || null;
    const andando = !!chamado && !!chamado.tecnico_id
      && (chamado.status === "em_atendimento" || !!chamado.tecnico_a_caminho_em);
    if (andando) {
      const emCampo = chamado.status === "em_atendimento";
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: emCampo
          ? "Esta preventiva já está em campo. Quem a fecha é a O.S. do técnico."
          : "O técnico já saiu para esta preventiva. Quem a fecha é a O.S. dele.",
        chamado_id: chamado.id,
      });
    }

    // ⚠️ UPSERT COM AS DATAS DA PRIMEIRA VEZ. Marcar duas vezes o mesmo mês não
    // pode reescrever `proxima_em_anterior` com a data JÁ ROLADA — o desfazer
    // devolveria o plano para o mês seguinte e o prédio pularia uma visita.
    // `DO NOTHING` porque a segunda marcação não tem nada a acrescentar.
    await client.query(
      `INSERT INTO planos_baixas_manuais
         (plano_id, competencia, marcada_por,
          proxima_em_anterior, ultima_em_anterior, ultima_os_id_anterior,
          chamado_cancelado_id)
       VALUES ($1, $2::date, $3, $4::date, $5::date, $6, $7)
       ON CONFLICT (plano_id, competencia) DO NOTHING`,
      [id, competencia, req.user.id,
       plano.proxima_em, plano.ultima_em, plano.ultima_os_id,
       chamado ? chamado.id : null]
    );

    if (chamado) {
      await client.query(
        "UPDATE chamados SET status = 'cancelado' WHERE id = $1",
        [chamado.id]
      );
      // O histórico é a memória de quem mexeu no chamado. Cancelamento que não
      // passa pela tela do chamado sumiria dele.
      await registrarMudancas({
        client,
        chamadoId: chamado.id,
        antes: { status: chamado.status },
        depois: { status: "cancelado" },
        alteradoPor: req.user.id,
      });
    }

    // ⚠️ A DATA DA VISITA CAI DENTRO DA COMPETÊNCIA MARCADA, não em NOW(). Um
    // operador que fecha agosto no dia 3 de setembro está dizendo que a visita
    // foi em AGOSTO; gravar hoje faria feita_no_mes responder pelo mês errado
    // nas duas telas. LEAST porque no mês corrente a data é hoje mesmo — o
    // último dia do mês ainda não chegou.
    // (Sem crase nos comentarios: template literal. Ver CLAUDE.md.)
    const meses = Math.max(1, Math.round(plano.periodicidade_dias / 30));
    const upd = await client.query(
      `UPDATE planos_manutencao
          SET ultima_em    = LEAST(CURRENT_DATE,
                                   ($1::date + INTERVAL '1 month' - INTERVAL '1 day')::date),
              ultima_os_id = NULL,
              proxima_em   = ($1::date + ($2::int * INTERVAL '1 month'))::date
        WHERE id = $3
        RETURNING proxima_em, ultima_em`,
      [competencia, meses, id]
    );

    const marcada = await client.query(
      `SELECT bm.marcada_em, u.nome AS marcada_por_nome
         FROM planos_baixas_manuais bm
         LEFT JOIN usuarios u ON u.id = bm.marcada_por
        WHERE bm.plano_id = $1 AND bm.competencia = $2::date`,
      [id, competencia]
    );

    await client.query("COMMIT");
    return res.json({
      ok: true,
      plano_id: id,
      mes: mesDe(competencia),
      competencia,
      baixa_manual_em: marcada.rows[0]?.marcada_em || null,
      baixa_manual_por_nome: marcada.rows[0]?.marcada_por_nome || null,
      proxima_em: upd.rows[0].proxima_em,
      chamado_cancelado_id: chamado ? chamado.id : null,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[operador] POST /preventivas/:id/feita:", err);
    return res.status(500).json({ error: "Erro ao marcar a preventiva como feita" });
  } finally {
    client.release();
  }
});

// ⚠️ O DESFAZER DEVOLVE O PLANO INTEIRO, não só apaga a linha. As três datas
// anteriores estão na baixa justamente para isto (ver migration 085): sem elas
// o plano ficaria com `proxima_em` no mês seguinte, e a preventiva que voltou a
// ser devida não apareceria em mês nenhum.
router.delete("/preventivas/:id/feita", authRequired, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "Preventiva inválida" });

  const mes = req.query.mes;
  if (mes != null && mes !== "" && !competenciaValida(mes)) {
    return res.status(400).json({ error: "mes inválido (use YYYY-MM)" });
  }
  const competencia = competenciaDe(mes);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const bm = await client.query(
      `DELETE FROM planos_baixas_manuais
        WHERE plano_id = $1 AND competencia = $2::date
        RETURNING proxima_em_anterior, ultima_em_anterior,
                  ultima_os_id_anterior, chamado_cancelado_id`,
      [id, competencia]
    );
    if (!bm.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Esta preventiva não foi marcada à mão neste mês" });
    }
    const antes = bm.rows[0];

    await client.query(
      `UPDATE planos_manutencao
          SET proxima_em   = $1::date,
              ultima_em    = $2::date,
              ultima_os_id = $3
        WHERE id = $4`,
      [antes.proxima_em_anterior, antes.ultima_em_anterior, antes.ultima_os_id_anterior, id]
    );

    // ⚠️ E REABRE O CHAMADO QUE A BAIXA CANCELOU — mas só se ele continuar
    // cancelado. Alguém pode tê-lo reaberto ou fechado no meio do caminho, e
    // reescrever esse status apagaria uma decisão mais nova que a nossa.
    let reaberto = null;
    if (antes.chamado_cancelado_id) {
      const r = await client.query(
        `UPDATE chamados SET status = 'aberto'
          WHERE id = $1 AND status = 'cancelado'
          RETURNING id`,
        [antes.chamado_cancelado_id]
      );
      if (r.rows.length) {
        reaberto = r.rows[0].id;
        await registrarMudancas({
          client,
          chamadoId: reaberto,
          antes: { status: "cancelado" },
          depois: { status: "aberto" },
          alteradoPor: req.user.id,
        });
      }
    }

    await client.query("COMMIT");
    return res.json({
      ok: true,
      plano_id: id,
      mes: mesDe(competencia),
      competencia,
      baixa_manual_em: null,
      chamado_reaberto_id: reaberto,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[operador] DELETE /preventivas/:id/feita:", err);
    return res.status(500).json({ error: "Erro ao desfazer" });
  } finally {
    client.release();
  }
});

module.exports = { operadorRouter: router };
