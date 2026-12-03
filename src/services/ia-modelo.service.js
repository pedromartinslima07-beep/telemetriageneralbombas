// Luna com raciocínio e ferramentas usa Responses. Os modelos anteriores
// continuam em Chat Completions. Nada é executado por este adaptador.
function criarSessaoModelo(client, { modelo, messages, tools = [] }) {
  const luna = modelo === "gpt-6-luna";
  const input = messages.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content }));
  const instructions = messages.filter(m => m.role === "system").map(m => m.content).join("\n\n");
  return {
    async gerar(ultimaVolta = false) {
      if (!luna) {
        const r = await client.chat.completions.create({
          model: modelo, messages, store: false,
          ...(tools.length ? { tools, tool_choice: ultimaVolta ? "none" : "auto", parallel_tool_calls: false } : {}),
        });
        const choice = r.choices?.[0];
        if (!choice?.message || !["stop", "tool_calls"].includes(choice.finish_reason)) {
          throw new Error("Resposta da IA incompleta ou inválida");
        }
        if (ultimaVolta && choice.message.tool_calls?.length) throw new Error("Limite de ferramentas excedido");
        return choice;
      }
      const r = await client.responses.create({
        model: modelo, instructions, input, store: false,
        reasoning: { effort: "low" }, max_output_tokens: 3000,
        // store:false exige preservar também os itens de raciocínio no ciclo.
        include: ["reasoning.encrypted_content"],
        ...(tools.length ? {
          tools: tools.map(t => ({ type: "function", ...t.function, strict: false })),
          tool_choice: ultimaVolta ? "none" : "auto", parallel_tool_calls: false,
        } : {}),
      });
      if (r.status !== "completed" || !Array.isArray(r.output)
          || r.output.some(i => i.status && i.status !== "completed")) {
        throw new Error("Resposta da IA incompleta ou inválida");
      }
      input.push(...r.output);
      const calls = r.output.filter(i => i.type === "function_call");
      if (ultimaVolta && calls.length) throw new Error("Limite de ferramentas excedido");
      const content = r.output_text || r.output.flatMap(i => i.content || [])
        .filter(b => b.type === "output_text").map(b => b.text).join("");
      return { finish_reason: calls.length ? "tool_calls" : "stop", message: {
        role: "assistant", content: content || null,
        ...(calls.length ? { tool_calls: calls.map(c => ({
          id: c.call_id, type: "function", function: { name: c.name, arguments: c.arguments },
        })) } : {}),
      } };
    },
    resultado(call, resultado) {
      const content = JSON.stringify(resultado);
      messages.push({ role: "tool", tool_call_id: call.id, content });
      if (luna) input.push({ type: "function_call_output", call_id: call.id, output: content });
    },
  };
}

module.exports = { criarSessaoModelo };
