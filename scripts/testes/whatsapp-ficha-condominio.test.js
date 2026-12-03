// Bot do WhatsApp: o telefone da ficha do condomínio reconhece o contato.
//
//   node scripts/testes/whatsapp-ficha-condominio.test.js
//
// Trava (03/12/2026): quem escreve de um número cadastrado pela equipe na
// ficha do condomínio entra vinculado (a IA o trata como gestão do prédio).
// Casa com máscara, sem 55 e sem o nono dígito; ficha com dois números vale
// para os dois; número em dois condomínios NÃO vincula; condomínio inativo
// não conta; contato já vinculado não muda.
//
// OpenAI e Meta FALSAS; e-mail falso. Banco de TESTE, dados criados e apagados.
require("dotenv").config();
require("../../src/services/email").sendEscalacaoWhatsapp = async () => {};

const evo = require("../../src/services/evolution.service");
evo.enviarMensagem = async () => ({ ok: true, http: 200, data: "{}" });

const ia = require("../../src/services/ia.service");
const ctrl = require("../../src/controllers/whatsapp.controller");
const { _processarMensagem, _chaveTelefone, _chavesDaFicha } = ctrl;
const { pool } = require("../../src/db");
const { resolverDatabaseUrl } = require("../../src/db-url");

const r = [];
const ok = (nome, cond) => r.push([nome, !!cond]);

(async () => {
  if (resolverDatabaseUrl().alvo !== "TESTE") {
    console.error("Recusando rodar: o alvo não é TESTE.");
    process.exit(1);
  }
  process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || "chave-falsa-de-teste";
  ctrl._definirEsperaParaTeste(0);
  const chamadas = [];
  ia._definirClienteParaTeste({ chat: { completions: { create: async (p) => {
    chamadas.push(JSON.parse(JSON.stringify(p)));
    return { choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Certo, vou verificar isso para você." } }] };
  } } } });

  // Chaves puras
  ok("chave: com 55 e nono dígito", _chaveTelefone("5599987654321") === "9987654321");
  ok("chave: sem nono dígito casa com o com", _chaveTelefone("559987654321") === _chaveTelefone("(99) 98765-4321"));
  ok("chave: fixo de 10 dígitos", _chaveTelefone("(99) 2038-8679") === "9920388679");
  ok("chave: curto demais não vale", _chaveTelefone("98765-4321") === null);
  ok("ficha com dois números: as duas chaves",
    JSON.stringify(_chavesDaFicha("(99) 98765-4321 / (99) 2038-8679")) === JSON.stringify(["9987654321", "9920388679"]));

  // DDD 99 + 8 dígitos do relógio: não colide com o que já está no banco de teste.
  const base = String(Date.now()).slice(-7);
  const num = (k) => `9${k}${base.slice(-6)}`;   // 8 dígitos
  const condos = [], fones = [];
  const condo = async (nome, telefone, ativo = true) => {
    const id = (await pool.query(`INSERT INTO condominios (nome, telefone, ativo) VALUES ($1, $2, $3) RETURNING id`, [nome, telefone, ativo])).rows[0].id;
    condos.push(id);
    return id;
  };
  let n = 0;
  const msg = (telefone, conteudo) => {
    fones.push(telefone);
    return _processarMensagem({ telefone, messageId: `teste-wfc-${base}-${++n}`, tipo: "text", conteudo, nomeContato: "Teste" });
  };
  const cliente = async (telefone) => (await pool.query(
    `SELECT id, condominio_id, condominio_informado_id, tipo FROM clientes_whatsapp WHERE telefone = $1`, [telefone])).rows[0];

  try {
    const cA = await condo("TESTE wfc Alfa", `(99) 9${num(1)}`);                       // celular com nono dígito, mascarado
    const cB = await condo("TESTE wfc Beta", `99 ${num(2)} / (99) 9${num(3)}`);         // dois números, o 1º sem nono dígito
    await condo("TESTE wfc Gama 1", `99${num(4)}`);
    await condo("TESTE wfc Gama 2", `(99) ${num(4).slice(0, 4)}-${num(4).slice(4)}`);   // mesmo número em dois prédios
    await condo("TESTE wfc Inativo", `99${num(5)}`, false);

    // 1. Celular da ficha, chega com 55 e nono dígito.
    await msg(`55999${num(1)}`, "a bomba está fazendo barulho");
    let c = await cliente(`55999${num(1)}`);
    ok("número da ficha: vinculado ao condomínio", c?.condominio_id === cA && c.tipo === "gestao_condominio");
    ok("…e a IA já recebe o condomínio no contexto", /TESTE wfc Alfa/.test(chamadas.at(-1)?.messages?.[0]?.content || ""));

    // 2. WhatsApp manda sem o nono dígito; a ficha também está sem.
    await msg(`5599${num(2)}`, "preciso de um orçamento de limpeza");
    ok("ficha com dois números: o primeiro vale", (await cliente(`5599${num(2)}`))?.condominio_id === cB);
    // 3. O segundo número da ficha, chegando SEM o nono dígito que a ficha tem.
    await msg(`5599${num(3)}`, "o nível baixou muito hoje");
    ok("…o segundo também, e sem o nono dígito", (await cliente(`5599${num(3)}`))?.condominio_id === cB);

    // 4. Mesmo número em dois condomínios: não vincula.
    await msg(`5599${num(4)}`, "bom dia, tudo certo por aí");
    ok("número em dois condomínios: fica sem vínculo", (await cliente(`5599${num(4)}`))?.condominio_id == null);

    // 5. Condomínio inativo não conta.
    await msg(`5599${num(5)}`, "bom dia, tudo certo por aí");
    ok("condomínio inativo: fica sem vínculo", (await cliente(`5599${num(5)}`))?.condominio_id == null);

    // 6. Contato já vinculado a outro prédio pela equipe: não muda.
    const tel6 = `55999${num(6)}`;
    fones.push(tel6);
    await pool.query(`INSERT INTO clientes_whatsapp (telefone, nome, condominio_id) VALUES ($1, 'Teste', $2)`, [tel6, cB]);
    await pool.query(`UPDATE condominios SET telefone = $2 WHERE id = $1`, [cA, `(99) 9${num(1)} / (99) 9${num(6)}`]);
    await msg(tel6, "a bomba está fazendo barulho");
    ok("já vinculado: o vínculo da equipe fica", (await cliente(tel6))?.condominio_id === cB);

    // 7. Número desconhecido: nada muda.
    await msg(`55999${num(7)}`, "quero saber sobre a telemetria");
    ok("número fora das fichas: sem vínculo", (await cliente(`55999${num(7)}`))?.condominio_id == null);
  } catch (err) {
    ok("sem exceção: " + err.stack, false);
  } finally {
    for (const t of fones) {
      const cli = (await pool.query(`SELECT id FROM clientes_whatsapp WHERE telefone = $1`, [t])).rows[0];
      if (!cli) continue;
      await pool.query(`DELETE FROM chamados WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [cli.id]).catch(() => {});
      await pool.query(`DELETE FROM mensagens_whatsapp WHERE conversa_id IN (SELECT id FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1)`, [cli.id]).catch(() => {});
      await pool.query(`DELETE FROM conversas_whatsapp WHERE cliente_whatsapp_id = $1`, [cli.id]).catch(() => {});
      await pool.query(`DELETE FROM clientes_whatsapp WHERE id = $1`, [cli.id]).catch(() => {});
    }
    for (const id of condos) {
      await pool.query(`DELETE FROM chamados WHERE condominio_id = $1`, [id]).catch(() => {});
      await pool.query(`DELETE FROM orcamentos WHERE condominio_id = $1`, [id]).catch(() => {});
      await pool.query(`DELETE FROM condominios WHERE id = $1`, [id]).catch((e) => console.error("limpeza:", e.message));
    }
    await pool.end();
  }

  let falhas = 0;
  for (const [nome, cond] of r) if (!cond) { console.log("✗ " + nome); falhas++; }
  console.log(`\n${r.length - falhas}/${r.length}`);
  process.exit(falhas ? 1 : 0);
})();
