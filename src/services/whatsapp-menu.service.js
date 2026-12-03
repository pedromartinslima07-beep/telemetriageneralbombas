// Menu opcional: o texto livre continua no fluxo normal de triagem.
// IDs são nossos; o título recebido no webhook nunca determina a operação.
const OPCOES = Object.freeze([
  { id: "general_menu_v1_suporte", numero: "1", titulo: "Suporte e chamados", resposta: "Pode descrever o problema ou informar qual chamado deseja acompanhar?" },
  { id: "general_menu_v1_orcamento", numero: "2", titulo: "Solicitar orçamento", resposta: "Qual serviço ou equipamento você quer orçar? Pode descrever o que precisa." },
  { id: "general_menu_v1_financeiro", numero: "3", titulo: "Financeiro", humano: true },
  { id: "general_menu_v1_telemetria", numero: "4", titulo: "Conhecer telemetria" },
].map(o => Object.freeze({ ...o, escolha: `${o.numero} — ${o.titulo}` })));
// As opções vão escritas no corpo (03/12/2026): na lista do WhatsApp elas só
// aparecem depois do toque no botão, e o cliente não sabia o que havia ali.
const ABERTURA = "Olá! Você está falando com a General Bombas. Como podemos ajudar?";
const LISTA_OPCOES = OPCOES.map(o => o.escolha).join("\n");
const MENU_TEXTO = ABERTURA + "\n\n" + LISTA_OPCOES
  + "\n\nResponda com o número da opção ou escreva o que precisa.";
const CORPO_LISTA = ABERTURA + "\n\n" + LISTA_OPCOES
  + "\n\nToque em \"Escolher assunto\" ou escreva o que precisa.";
const normalizar = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const saudacao = t => /^(?:(?:oi+|ola|opa|alo|bom dia|boa tarde|boa noite|tudo bem|tudo bom)\s*)+$/.test(normalizar(t));
const pedidoMenu = t => /^(menu|inicio|opcoes|ver menu|mostrar menu|voltar ao menu)$/.test(normalizar(t));
const encerramento = t => /^(ok|obrigado|obrigada|valeu|tchau)$/.test(normalizar(t));
const risco = t => /\b(sem agua|falta de agua|alagamento|alagando|alagou|inundacao|inundando|cheiro de queimado|fumaca|choque|socorro|emergencia|urgente)\b/.test(normalizar(t));
const porId = id => OPCOES.find(o => o.id === id) || null;
const porTexto = (t, numeros = false) => OPCOES.find(o => t === o.escolha || (numeros && String(t).trim() === o.numero)) || null;

// Quanto esperar antes de responder (03/12/2026). A espera de agrupar existe
// para juntar "oi" + "a bomba parou" numa resposta só; mas o clique numa opção
// da lista é uma escolha fechada (responde na hora), e saudação, pedido de
// menu ou número de opção esperam no máximo 2 s. O resto usa o padrão.
const ESPERA_CURTA_MS = 2000;
function esperaAgruparMs(conteudo, padraoMs) {
  const t = String(conteudo || "").trim();
  if (t === "Opção do menu não reconhecida." || OPCOES.some(o => t === o.escolha)) return 0;
  if (saudacao(t) || pedidoMenu(t) || /^[1-4]$/.test(t)) return Math.min(padraoMs, ESPERA_CURTA_MS);
  return padraoMs;
}

function listaMenu() {
  return { type: "list", body: { text: CORPO_LISTA },
    footer: { text: "Também dá para responder com o número." },
    action: { button: "Escolher assunto", sections: [{ title: "Como podemos ajudar?", rows: OPCOES.map(o => ({ id: o.id, title: `${o.numero} · ${o.titulo}` })) }] },
  };
}

function lerInterativa(msg) {
  if (msg.type !== "interactive") return null;
  const i = msg.interactive;
  const reply = i?.type === "list_reply" ? i.list_reply : i?.type === "button_reply" ? i.button_reply : null;
  if (!reply) return null;
  const opcao = porId(reply.id);
  return { tipo: "text", conteudo: opcao ? opcao.escolha : "Opção do menu não reconhecida." };
}

async function enviarMenu(conversaId, telefone, pnid) {
  const envio = require("./whatsapp-envio.service");
  const r = await envio.enviarInterativoEGravar(conversaId, telefone, listaMenu(), MENU_TEXTO, pnid);
  // Só tenta texto após recusa de formato/parâmetros. Falha de rede pode ser
  // um envio aceito sem recibo; não duplica. Janela, credencial e limite também
  // não se resolvem tentando o mesmo conteúdo como texto.
  if (!r.ok && r.podeTentarTexto) return envio.enviarEGravar(conversaId, telefone, MENU_TEXTO, pnid);
  return r;
}

async function tratarMenu({ conversaId, mensagemId, telefone, pnid, conteudo, pendente, avisarEscalacao, iaCalada, chegouOutra }) {
  const { pool } = require("../db");
  const { getConfigBool } = require("./config.service");
  const { enviarEGravar } = require("./whatsapp-envio.service");
  // Última saída aceita + entradas ainda sem resposta. Assim, "oi" seguido
  // de uma urgência ou clique seguido de detalhes não perde o texto anterior.
  const r = await pool.query(
    `SELECT id, direcao, conteudo FROM (
       SELECT id, direcao, conteudo FROM mensagens_whatsapp
        WHERE conversa_id = $1 AND id <= $2
          AND id >= COALESCE((SELECT MAX(id) FROM mensagens_whatsapp
            WHERE conversa_id = $1 AND direcao = 'saida' AND status_envio IS DISTINCT FROM 'falhou'), 0)
          AND (direcao = 'entrada' OR status_envio IS DISTINCT FROM 'falhou')
        ORDER BY id DESC LIMIT 50
     ) lote_menu ORDER BY id ASC`, [conversaId, mensagemId]);
  const ultimaSaida = r.rows.find(m => m.direcao === "saida");
  const entradas = r.rows.filter(m => m.direcao === "entrada");
  if (!entradas.length) entradas.push({ conteudo });
  const numeros = ultimaSaida?.conteudo === MENU_TEXTO && !pendente;
  const escolhas = entradas.map(m => porTexto(m.conteudo, numeros)).filter(Boolean);
  const escolha = escolhas.at(-1);
  const livre = entradas.filter(m => !porTexto(m.conteudo, numeros) && !saudacao(m.conteudo)
    && !encerramento(m.conteudo) && !pedidoMenu(m.conteudo));
  // Menu não classifica emergência: deixa o relato seguir à triagem existente.
  if (livre.some(m => risco(m.conteudo))) return false;
  const mostrar = !livre.length && !escolha && (entradas.some(m => pedidoMenu(m.conteudo))
    || (!pendente && !ultimaSaida && entradas.every(m => saudacao(m.conteudo) || encerramento(m.conteudo)) && entradas.some(m => saudacao(m.conteudo))));
  const invalido = conteudo === "Opção do menu não reconhecida."
    || (numeros && /^\d+$/.test(String(conteudo).trim()) && !porTexto(conteudo, true));
  if (!escolha && !mostrar && !invalido) return false;
  if (!(await getConfigBool("ia.enabled", true))) return true;
  if (await iaCalada() || await chegouOutra()) return true;
  if (mostrar || invalido) { await enviarMenu(conversaId, telefone, pnid); return true; }
  if (escolha.humano) {
    const assumida = await pool.query(
      `UPDATE conversas_whatsapp SET aguardando_atendente = TRUE, estado_conversa = 'escalado',
          pendente_acao = NULL, ia_sem_avanco = 0
        WHERE id = $1 AND assumida_por_id IS NULL AND NOT aguardando_atendente
          AND (ia_pausada_ate IS NULL OR ia_pausada_ate <= NOW()) RETURNING id`, [conversaId]);
    if (!assumida.rows.length) return true;
    const caladaDepois = await iaCalada();
    if (caladaDepois && caladaDepois !== "aguardando atendente") return true;
    const financeiro = escolha.numero === "3";
    await enviarEGravar(conversaId, telefone, financeiro
      ? "Seu atendimento foi encaminhado para a equipe, com o assunto financeiro. Pode escrever aqui o que precisa."
      : "Seu atendimento foi encaminhado para uma pessoa da equipe. Pode escrever aqui o que precisa.", pnid);
    await avisarEscalacao(financeiro ? "Financeiro — opção escolhida no menu." : "Pedido de atendimento humano pelo menu.");
    return true;
  }
  if (livre.length) return false; // clique + descrição: a IA vê os dois no histórico
  if (escolha.numero === "4") {
    const { enviarApresentacaoEEncaminhar } = require("./whatsapp-apresentacao.service");
    const resultado = await enviarApresentacaoEEncaminhar({ conversa_id: conversaId });
    if (resultado.cancelado) return true;
    if (resultado.erro) throw new Error(resultado.erro);
    const caladaDepois = await iaCalada();
    if (caladaDepois && caladaDepois !== "aguardando atendente") return true;
    await enviarEGravar(conversaId, telefone, resultado.resposta, pnid);
    await avisarEscalacao(resultado.motivo_escalacao);
    return true;
  }
  if (pendente) {
    if (pendente.resumo) { await enviarEGravar(conversaId, telefone, pendente.resumo, pnid); return true; }
    return false;
  }
  await pool.query(`UPDATE conversas_whatsapp SET ia_sem_avanco = 0 WHERE id = $1`, [conversaId]);
  if (await iaCalada()) return true;
  await enviarEGravar(conversaId, telefone, escolha.resposta, pnid);
  return true;
}

module.exports = { OPCOES, MENU_TEXTO, listaMenu, lerInterativa, tratarMenu, esperaAgruparMs };
