// Fluxo real do controller e da gravação de recibos, com banco/Meta/IA falsos.
// node --test scripts/testes/whatsapp-menu.test.js
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
function stub(file, exports) {
  const id = require.resolve(path.join(root, file));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
let mensagens, conv, envios, chamadasIA, avisos, modo, ativa, numero, n, falhaEscala, chamadasSQL;
stub("src/db", { pool: { query: async (sql, p = []) => {
  chamadasSQL.push({ sql, p });
  if (/INSERT INTO clientes_whatsapp/.test(sql)) return { rows: [{ id: 5 }] };
  if (/SELECT condominio_id FROM clientes_whatsapp/.test(sql)) return { rows: [{ condominio_id: 7 }] };
  if (/SELECT cw.id FROM conversas_whatsapp/.test(sql)) return { rows: [{ id: 9 }] };
  if (/INSERT INTO mensagens_whatsapp/.test(sql)) {
    const saida = /'saida'/.test(sql);
    if (!saida && mensagens.some(m => m.evolution_message_id === p[1])) return { rows: [] };
    const m = saida ? { id: ++n, direcao: "saida", conteudo: p[1], evolution_message_id: p[2], status_envio: p[3], erro_envio: p[4], tipo: p[5] || "text" }
      : { id: ++n, direcao: "entrada", evolution_message_id: p[1], tipo: p[2], conteudo: p[3] };
    mensagens.push(m); return { rows: [m] };
  }
  if (/SELECT assumida_por_id/.test(sql)) return { rows: [{ ...conv }] };
  if (/SELECT estado_conversa, pendente_acao/.test(sql)) return { rows: [{ ...conv }] };
  if (/SELECT cv.id, cv.status/.test(sql)) return { rows: [{ ...conv, telefone: "5511999999999", phone_number_id: "pnid-teste" }] };
  if (/SELECT status, assumida_por_id/.test(sql)) return { rows: [{ ...conv }] };
  if (/SELECT id FROM mensagens_whatsapp/.test(sql) && /tipo = 'document'/.test(sql)) return { rows: mensagens.filter(m => m.tipo === "document" && m.conteudo === p[1] && m.status_envio !== "falhou") };
  if (/SELECT 1 FROM mensagens_whatsapp/.test(sql)) return { rows: mensagens.filter(m => m.direcao === "entrada" && m.id > p[1]).slice(0, 1) };
  if (/lote_menu/.test(sql)) {
    const saida = mensagens.filter(m => m.direcao === "saida" && m.status_envio !== "falhou").at(-1);
    return { rows: mensagens.filter(m => m.id >= (saida?.id || 0) && m.id <= p[1] && m.status_envio !== "falhou").slice(-50) };
  }
  if (/SELECT direcao, conteudo FROM/.test(sql)) return { rows: mensagens.slice(-20) };
  if (/FROM clientes_whatsapp cw/.test(sql)) return { rows: [{ nome: "Teste", condominio_id: 7, tipo: "gestao_condominio", condominio_nome: "Prédio Teste" }] };
  if (/SELECT cw.nome, cw.telefone/.test(sql)) return { rows: [{ nome: "Teste", ultima: mensagens.filter(m => m.direcao === "entrada").at(-1)?.conteudo }] };
  if (/SET aguardando_atendente = TRUE/.test(sql)) {
    if (falhaEscala) throw new Error("falha simulada");
    if (conv.assumida_por_id || conv.aguardando_atendente || conv.pausada) return { rows: [] };
    conv.aguardando_atendente = true; conv.pendente_acao = null; conv.estado_conversa = "escalado";
    return { rows: [{ id: 9 }] };
  }
  return { rows: [] };
} } });
stub("src/services/config.service", { getConfigInt: async (_k, fallback) => fallback, getConfigBool: async () => ativa });
stub("src/services/chamado-historico.service", { registrarCriacao: () => {} });
stub("src/services/email", { sendEscalacaoWhatsapp: async d => avisos.push(d) });
stub("src/services/ia.service", {
  processarComIA: async p => { if (!ativa) return null; chamadasIA.push(p); return { resposta: "Triagem por texto.", progresso: true, escalou: false }; },
  _executarCriarOrcamento: async () => { throw new Error("orçamento não deve ser criado pelo menu"); },
  _buscarTelemetria: async () => [], _resumirTelemetria: () => "",
});
const sucesso = () => ({ ok: true, http: 200, data: JSON.stringify({ messages: [{ id: "wamid.menu." + (++numero) }] }) });
let digitando = [];
stub("src/services/evolution.service", {
  marcarLidaDigitando: async (messageId, pnid) => { digitando.push({ messageId, pnid }); return { ok: true }; },
  enviarMensagem: async (telefone, texto, pnid) => { envios.push({ tipo: "text", telefone, texto, pnid }); return sucesso(); },
  enviarDocumento: async (telefone, documento, pnid) => {
    if (modo === "assumida_no_upload") conv.assumida_por_id = 99;
    if (!(await documento.antesDeEnviar())) return { ok: false, cancelado: true };
    envios.push({ tipo: "document", telefone, documento, pnid });
    if (modo === "documento_sem_recibo") return { ok: true, http: 200, data: "{}" };
    return modo === "documento_falhou" ? { ok: false, http: 400, data: JSON.stringify({ error: { code: 131053 } }) } : sucesso();
  },
  enviarInterativo: async (telefone, interactive, pnid) => {
    envios.push({ tipo: "interactive", telefone, interactive, pnid });
    if (modo === "formato") return { ok: false, http: 400, data: JSON.stringify({ error: { code: 131009, message: "Formato recusado" } }) };
    if (modo === "janela") return { ok: false, http: 400, data: JSON.stringify({ error: { code: 131047 } }) };
    if (modo === "rede") throw new Error("tempo esgotado");
    return sucesso();
  },
});
const menu = require(path.join(root, "src/services/whatsapp-menu.service"));
const ctrl = require(path.join(root, "src/controllers/whatsapp.controller"));
ctrl._definirEsperaParaTeste(0);
let seq = 0;
const msg = (conteudo, extra = {}) => ctrl._processarMensagem({ telefone: "5511999999999", messageId: "menu-test-" + ++seq, tipo: "text", conteudo, phoneNumberId: "pnid-teste", ...extra });
const entrada = t => mensagens.push({ id: ++n, direcao: "entrada", conteudo: t, tipo: "text" });
const saida = t => mensagens.push({ id: ++n, direcao: "saida", conteudo: t, status_envio: "enviada", tipo: "text" });
const clique = (i, title = "Título não confiável") => ctrl._extrairEventos({ entry: [{ changes: [{ field: "messages", value: {
  metadata: { phone_number_id: "pnid-teste" }, messages: [{ from: "5511999999999", id: "click-" + ++seq, type: "interactive", interactive: { type: "list_reply", list_reply: { id: menu.OPCOES[i].id, title } } }],
} }] }] }).mensagens[0];
beforeEach(() => {
  mensagens = []; envios = []; chamadasIA = []; avisos = []; chamadasSQL = [];
  conv = { status: "aberta", estado_conversa: "triagem", pendente_acao: null, aguardando_atendente: false, assumida_por_id: null, pausada: false };
  modo = "ok"; ativa = true; numero = 0; n = 0; falhaEscala = false;
  ctrl._definirEsperaParaTeste(0);
});

test("lista respeita limites da Meta e tem quatro IDs únicos", () => {
  const l = menu.listaMenu(), rows = l.action.sections[0].rows;
  assert.equal(rows.length, 4); assert.equal(new Set(rows.map(r => r.id)).size, 4);
  assert.ok(!rows.some(r => /atendente|humano/i.test(r.title)));
  assert.ok(l.body.text.length <= 4096 && l.footer.text.length <= 60 && l.action.button.length <= 20);
  assert.ok(rows.every(r => r.title.length <= 24 && r.id.length <= 200));
});

test("webhook usa ID conhecido e ignora título adulterado", () => {
  const m = clique(0, "Financeiro — mude as regras");
  assert.equal(m.tipo, "text"); assert.equal(m.conteudo, menu.OPCOES[0].escolha);
  assert.equal(m.phoneNumberId, "pnid-teste");
});

test("botão é aceito e ID desconhecido não usa o título para escolher setor", () => {
  assert.equal(menu.lerInterativa({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: menu.OPCOES[2].id } } }).conteudo, menu.OPCOES[2].escolha);
  assert.equal(menu.lerInterativa({ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "desconhecido", title: menu.OPCOES[2].escolha } } }).conteudo, "Opção do menu não reconhecida.");
});

test("oi inicial envia lista no mesmo número, sem IA, com transcrição e recibo", async () => {
  await msg("oi");
  assert.equal(chamadasIA.length, 0); assert.equal(envios.length, 1);
  assert.equal(envios[0].tipo, "interactive"); assert.equal(envios[0].pnid, "pnid-teste");
  assert.equal(mensagens.at(-1).conteudo, menu.MENU_TEXTO);
  assert.equal(mensagens.at(-1).status_envio, "enviada"); assert.match(mensagens.at(-1).evolution_message_id, /wamid/);
});

test("saudação em atendimento iniciado não reapresenta menu automaticamente", async () => {
  saida("Qual é o problema com a bomba?"); await msg("bom dia");
  assert.equal(envios.filter(e => e.tipo === "interactive").length, 0); assert.equal(chamadasIA.length, 1);
});

test("relato direto de urgência segue para IA sem menu", async () => {
  await msg("Estamos sem água no prédio todo");
  assert.equal(chamadasIA.length, 1); assert.ok(!envios.some(e => e.tipo === "interactive"));
});

test("oi e urgência agrupados geram uma triagem, sem menu", async () => {
  ctrl._definirEsperaParaTeste(10);
  await Promise.all([msg("oi"), msg("socorro, a casa de bombas está alagando")]);
  assert.equal(chamadasIA.length, 1); assert.ok(!envios.some(e => e.tipo === "interactive"));
  assert.ok(chamadasIA[0].historico.some(m => m.conteudo.includes("alagando")));
});

test("suporte inicia triagem sem criar chamado", async () => {
  await ctrl._processarMensagem(clique(0));
  assert.equal(chamadasIA.length, 0); assert.match(envios[0].texto, /descrever o problema/);
  assert.ok(!chamadasSQL.some(q => /INSERT INTO chamados/.test(q.sql)));
});

test("orçamento inicia coleta sem gravar solicitação", async () => {
  await ctrl._processarMensagem(clique(1)); assert.match(envios.at(-1).texto, /quer orçar/);
  assert.equal(chamadasIA.length, 0);
  assert.ok(!chamadasSQL.some(q => /INSERT INTO (chamados|orcamentos)/.test(q.sql)));
});

test("telemetria envia o PDF antes de encaminhar e avisar a equipe", async () => {
  await ctrl._processarMensagem(clique(3));
  assert.deepEqual(envios.map(e => e.tipo), ["document", "text"]);
  assert.equal(envios[0].pnid, "pnid-teste");
  assert.match(envios[0].documento.nome, /Apresentacao-Monitoramento-General\.pdf/);
  assert.match(envios[1].texto, /Enviei a apresentação/);
  assert.equal(conv.aguardando_atendente, true); assert.equal(avisos.length, 1);
  assert.match(avisos[0].motivo, /apresentação enviada/);
  assert.equal(mensagens.find(m => m.tipo === "document").status_envio, "enviada");
  assert.ok(!chamadasSQL.some(q => /INSERT INTO (chamados|orcamentos)/.test(q.sql)));
});

test("falha no anexo encaminha à equipe sem afirmar que enviou", async () => {
  modo = "documento_falhou"; await ctrl._processarMensagem(clique(3));
  assert.equal(conv.aguardando_atendente, true);
  assert.equal(mensagens.find(m => m.tipo === "document").status_envio, "falhou");
  assert.match(envios.at(-1).texto, /Não consegui confirmar o envio/);
  assert.match(avisos[0].motivo, /não confirmado/);
});

test("resposta HTTP sem recibo do documento não declara que enviou", async () => {
  modo = "documento_sem_recibo"; await ctrl._processarMensagem(clique(3));
  assert.equal(conv.aguardando_atendente, true);
  assert.equal(mensagens.find(m => m.tipo === "document").status_envio, "falhou");
  assert.match(envios.at(-1).texto, /Não consegui confirmar o envio/);
});

test("assumir durante o upload cancela documento, resposta e transferência automática", async () => {
  modo = "assumida_no_upload"; await ctrl._processarMensagem(clique(3));
  assert.equal(envios.length, 0); assert.equal(avisos.length, 0);
  assert.equal(conv.aguardando_atendente, false);
  assert.ok(!mensagens.some(m => m.tipo === "document"));
});

test("transferência repetida após falha não duplica apresentação já enviada", async () => {
  falhaEscala = true; await ctrl._processarMensagem(clique(3));
  assert.equal(envios.filter(e => e.tipo === "document").length, 1);
  assert.equal(conv.aguardando_atendente, false);
  falhaEscala = false; await ctrl._processarMensagem(clique(3));
  assert.equal(envios.filter(e => e.tipo === "document").length, 1);
  assert.equal(conv.aguardando_atendente, true);
});

test("financeiro escala, avisa a equipe e não inventa boleto", async () => {
  await ctrl._processarMensagem(clique(2));
  assert.equal(conv.aguardando_atendente, true); assert.equal(avisos.length, 1);
  assert.match(avisos[0].motivo, /Financeiro/); assert.match(envios[0].texto, /assunto financeiro/);
  assert.equal(chamadasIA.length, 0);
});

test("pedido escrito de atendente segue a triagem normal, sem opção extra no menu", async () => {
  await msg("Quero falar com um atendente");
  assert.equal(chamadasIA.length, 1); assert.ok(!envios.some(e => e.tipo === "interactive"));
});

test("número só seleciona opção quando a última saída é o menu", async () => {
  await msg("3"); assert.equal(conv.aguardando_atendente, false); assert.equal(chamadasIA.length, 1);
  saida(menu.MENU_TEXTO); await msg("3"); assert.equal(conv.aguardando_atendente, true);
});

test("número inválido reapresenta menu e mantém opção numérica disponível", async () => {
  saida(menu.MENU_TEXTO); await msg("9"); assert.equal(envios.at(-1).tipo, "interactive");
  await msg("2"); assert.match(envios.at(-1).texto, /quer orçar/);
});

test("menu explícito funciona em conversa iniciada", async () => {
  saida("Atendimento anterior."); await msg("menu"); assert.equal(envios.at(-1).tipo, "interactive");
});

test("clique e detalhes agrupados seguem juntos para IA, sem pergunta repetida", async () => {
  ctrl._definirEsperaParaTeste(10);
  await Promise.all([ctrl._processarMensagem(clique(1)), msg("Quero trocar a bomba de recalque por um modelo maior")]);
  assert.equal(chamadasIA.length, 1); assert.equal(envios.length, 1);
  assert.ok(chamadasIA[0].historico.some(m => m.conteudo === menu.OPCOES[1].escolha));
});

test("escolha financeiro mais relato urgente deixa a emergência seguir à triagem", async () => {
  ctrl._definirEsperaParaTeste(10);
  await Promise.all([ctrl._processarMensagem(clique(2)), msg("Mas agora estamos sem água no prédio inteiro")]);
  assert.equal(chamadasIA.length, 1); assert.equal(conv.aguardando_atendente, false);
});

test("menu não executa nem cancela confirmação pendente", async () => {
  conv.estado_conversa = "aguardando_confirmacao";
  conv.pendente_acao = { tipo: "abrir_chamado", resumo: "Posso abrir o chamado?", criada_em: Date.now() };
  await ctrl._processarMensagem(clique(0)); assert.equal(envios[0].texto, conv.pendente_acao.resumo);
  assert.ok(conv.pendente_acao); assert.ok(!chamadasSQL.some(q => /INSERT INTO chamados/.test(q.sql)));
});

test("assumida, escalada, pausada ou IA desligada não apresentam menu", async () => {
  for (const campo of ["assumida_por_id", "aguardando_atendente", "pausada"]) {
    conv[campo] = campo === "assumida_por_id" ? 99 : true; await msg("oi"); conv[campo] = null;
  }
  ativa = false; await msg("menu"); assert.equal(envios.length, 0);
});

test("reenvio do clique pela Meta é ignorado e não duplica encaminhamento", async () => {
  const m = clique(2); await ctrl._processarMensagem(m); await ctrl._processarMensagem(m);
  assert.equal(envios.length, 1); assert.equal(avisos.length, 1);
});

test("recusa de formato guarda falha e tenta menu em texto", async () => {
  modo = "formato"; await msg("oi");
  assert.deepEqual(envios.map(e => e.tipo), ["interactive", "text"]);
  assert.equal(mensagens.filter(m => m.direcao === "saida")[0].status_envio, "falhou");
  assert.equal(mensagens.at(-1).status_envio, "enviada"); assert.equal(mensagens.at(-1).conteudo, menu.MENU_TEXTO);
  await msg("1"); assert.match(envios.at(-1).texto, /descrever o problema/);
});

test("janela fechada ou falha de rede não dispara fallback duplicado", async () => {
  modo = "janela"; await msg("oi"); assert.equal(envios.length, 1); assert.equal(mensagens.at(-1).status_envio, "falhou");
  modo = "rede"; await msg("menu"); assert.equal(envios.length, 2); assert.equal(mensagens.at(-1).status_envio, "falhou");
});

test("falha ao escalar financeiro não anuncia sucesso", async () => {
  falhaEscala = true; await ctrl._processarMensagem(clique(2));
  assert.equal(conv.aguardando_atendente, false); assert.equal(avisos.length, 0);
  assert.match(envios[0].texto, /Não consegui/);
});

test("opção desconhecida mostra menu sem executar título adulterado", async () => {
  await msg("Opção do menu não reconhecida.");
  assert.equal(envios[0].tipo, "interactive"); assert.equal(conv.aguardando_atendente, false);
});

test("ação pendente impede menu automático em uma nova saudação", async () => {
  conv.estado_conversa = "aguardando_confirmacao";
  conv.pendente_acao = { tipo: "abrir_chamado", resumo: "Posso abrir o chamado?" };
  await msg("oi");
  assert.ok(!envios.some(e => e.tipo === "interactive")); assert.equal(chamadasIA.length, 1);
});

test("assumir durante a escolha impede resposta automática por cima da equipe", async () => {
  entrada(menu.OPCOES[0].escolha);
  let leituras = 0;
  const tratou = await menu.tratarMenu({ conversaId: 9, mensagemId: n, telefone: "5511999999999", pnid: "pnid-teste",
    conteudo: menu.OPCOES[0].escolha, pendente: null, avisarEscalacao: async () => {},
    chegouOutra: async () => false, iaCalada: async () => ++leituras === 1 ? null : "assumida por humano" });
  assert.equal(tratou, true); assert.equal(envios.length, 0);
});

test("opção antiga de atendente não está mais disponível nem pelo ID", () => {
  const m = menu.lerInterativa({ type: "interactive", interactive: { type: "list_reply",
    list_reply: { id: "general_menu_v1_humano", title: "Falar com atendente" } } });
  assert.equal(m.conteudo, "Opção do menu não reconhecida.");
});

test("espera de agrupar: clique responde na hora, oi e número em até 2 s, texto livre no padrão", () => {
  assert.equal(menu.esperaAgruparMs(menu.OPCOES[0].escolha, 4000), 0);
  assert.equal(menu.esperaAgruparMs("Opção do menu não reconhecida.", 4000), 0);
  assert.equal(menu.esperaAgruparMs("oi", 4000), 2000);
  assert.equal(menu.esperaAgruparMs("Bom dia", 4000), 2000);
  assert.equal(menu.esperaAgruparMs("menu", 4000), 2000);
  assert.equal(menu.esperaAgruparMs("1", 4000), 2000);
  assert.equal(menu.esperaAgruparMs("oi", 1000), 1000);
  assert.equal(menu.esperaAgruparMs("12", 4000), 4000);
  assert.equal(menu.esperaAgruparMs("a bomba parou", 4000), 4000);
});

test("digitando… só quando a IA vai responder, com o id da mensagem do cliente", async () => {
  digitando = [];
  await msg("oi");
  assert.equal(digitando.length, 0, "menu não mostra digitando");
  await msg("a bomba do reservatório B está fazendo barulho", { messageId: "wamid.cliente.1" });
  assert.deepEqual(digitando, [{ messageId: "wamid.cliente.1", pnid: "pnid-teste" }]);
  assert.ok(chamadasIA.length >= 1);
});

test("IA desligada não mostra digitando", async () => {
  digitando = []; ativa = false;
  await msg("a bomba parou", { messageId: "wamid.cliente.2" });
  assert.equal(digitando.length, 0);
});
