// ============================================================
// NÚMEROS DO WHATSAPP — cadastro incorporado da Meta (03/12/2026)
// ============================================================
//
// Cartão da seção Configurações › Integrações. Lista os números conectados
// (whatsapp_contas, migration 108) e abre a janela do cadastro incorporado da
// Meta para conectar um número. Só admin master: a trava de verdade é o
// masterAdminOnly de /whatsapp/contas.
//
// Como funciona a janela (SDK do Facebook, FB.login com config_id):
//   1. a janela devolve um `code` no callback do FB.login (vale ~30 s);
//   2. em paralelo, manda por postMessage o waba_id e o phone_number_id
//      (evento WA_EMBEDDED_SIGNUP). Na coexistência o phone_number_id às vezes
//      não vem: o backend acha o número na WABA;
//   3. com o code e o waba_id em mãos, POST /whatsapp/contas/conectar — que
//      troca o code pelo token, inscreve o app e, em coexistência, NÃO chama
//      /register e pede a sincronização (24 h, uma vez só).
//
// ⚠️ COEXISTÊNCIA = featureType "whatsapp_business_app_onboarding". É o que
// faz a janela pedir o número que já está no WhatsApp Business do celular e
// mostrar o QR code (Menu › Conta › Plataforma). Sem ele, a janela segue o
// caminho de número novo, que TIRA o número do celular — foi o que aconteceu
// com o +55 11 92209-3834 pela Etapa 2 do painel. Ver
// docs/modulos/meta-tech-provider.md, "Regras (aprendidas no Petzu)".
//
// ⚠️ A janela é um popup do facebook.com. Ela só consegue falar com esta página
// porque o servidor manda Cross-Origin-Opener-Policy same-origin-allow-popups
// e a CSP libera connect.facebook.net / facebook.com (src/app.js).

(function () {
  const SDK_URL = "https://connect.facebook.net/pt_BR/sdk.js";
  let _cfg = null;          // { appId, configId, graphVersao, faltando }
  let _sdkPromessa = null;
  let _sessao = null;       // o que o postMessage da janela trouxe
  let _ocupado = false;

  const esc = (s) => (typeof escapeHtml === "function" ? escapeHtml(s) : String(s ?? ""));
  const dataHora = (d) => (d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "");

  function _msg(texto, cls) {
    const el = document.getElementById("waContasMsg");
    if (!el) return;
    el.textContent = texto || "";
    el.className = "cfg-msg" + (cls ? " " + cls : "");
  }

  // ── SDK do Facebook, carregado só quando a tela abre ──────────────────────
  function _carregarSdk() {
    if (_sdkPromessa) return _sdkPromessa;
    _sdkPromessa = new Promise((resolve, reject) => {
      if (window.FB) return resolve(window.FB);
      window.fbAsyncInit = function () {
        window.FB.init({ appId: _cfg.appId, autoLogAppEvents: true, xfbml: false, version: _cfg.graphVersao || "v27.0" });
        resolve(window.FB);
      };
      const s = document.createElement("script");
      s.src = SDK_URL;
      s.async = true;
      s.defer = true;
      s.crossOrigin = "anonymous";
      s.onerror = () => { _sdkPromessa = null; reject(new Error("Não carregou o SDK da Meta (rede ou bloqueio do navegador).")); };
      document.head.appendChild(s);
    });
    return _sdkPromessa;
  }

  // Eventos da janela: FINISH* traz waba_id/phone_number_id; CANCEL traz a
  // etapa em que a pessoa desistiu; ERROR traz a mensagem da Meta.
  window.addEventListener("message", (ev) => {
    let host = "";
    try { host = new URL(ev.origin).hostname; } catch { return; }
    if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return;
    let dado;
    try { dado = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data; } catch { return; }
    if (!dado || dado.type !== "WA_EMBEDDED_SIGNUP") return;
    if (String(dado.event || "").startsWith("FINISH")) {
      _sessao = { waba_id: dado.data?.waba_id || null, phone_number_id: dado.data?.phone_number_id || null, evento: dado.event };
    } else if (dado.event === "CANCEL") {
      _sessao = { cancelado: true, etapa: dado.data?.current_step || null };
    } else if (dado.event === "ERROR") {
      _sessao = { erro: dado.data?.error_message || "erro na janela da Meta" };
    }
  });

  // O callback do FB.login pode chegar antes do postMessage: espera até 5 s.
  async function _esperarSessao() {
    for (let i = 0; i < 50 && !_sessao; i++) await new Promise((r) => setTimeout(r, 100));
    return _sessao;
  }

  async function _conectar(coexistencia) {
    if (_ocupado) return;
    if (!_cfg || _cfg.faltando?.length) return;
    _ocupado = true;
    _sessao = null;
    _msg("Abrindo a janela da Meta…");
    try {
      const FB = await _carregarSdk();
      const resp = await new Promise((resolve) => {
        FB.login(resolve, {
          config_id: _cfg.configId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            setup: {},
            sessionInfoVersion: "3",
            ...(coexistencia ? { featureType: "whatsapp_business_app_onboarding" } : {}),
          },
        });
      });
      const code = resp?.authResponse?.code;
      const sessao = await _esperarSessao();
      if (!code) {
        if (sessao?.erro) return _msg(`A Meta recusou: ${sessao.erro}`, "err");
        return _msg(sessao?.etapa ? `Cancelado na etapa ${sessao.etapa}.` : "Janela fechada sem conectar.", "err");
      }
      if (!sessao?.waba_id) return _msg("A janela não informou a conta do WhatsApp (waba_id). Tente de novo.", "err");

      _msg("Conectando o número…");
      const r = await fetch("/whatsapp/contas/conectar", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          waba_id: sessao.waba_id,
          phone_number_id: sessao.phone_number_id || undefined,
          coexistencia,
          padrao: document.getElementById("waContasPadrao")?.checked === true,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return _msg(j.error || `Erro ${r.status}`, "err");
      _msg(coexistencia
        ? "Número conectado em coexistência. A sincronização com o celular foi pedida."
        : "Número conectado.", "ok");
      await carregar();
    } catch (e) {
      _msg(e.message || "Erro ao conectar", "err");
    } finally {
      _ocupado = false;
    }
  }

  async function _desconectar(id, rotulo) {
    if (!confirm(`Desconectar ${rotulo}?\n\nO sistema para de receber e mandar mensagens por esse número e o token é apagado. Para voltar, é preciso passar pela janela da Meta de novo.`)) return;
    const r = await fetch(`/whatsapp/contas/${id}/desconectar`, { method: "POST", headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return _msg(j.error || `Erro ${r.status}`, "err");
    _msg("Número desconectado.", "ok");
    carregar();
  }

  async function _tornarPadrao(id) {
    const r = await fetch(`/whatsapp/contas/${id}/padrao`, { method: "PATCH", headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return _msg(j.error || `Erro ${r.status}`, "err");
    carregar();
  }

  // ── Desenho ───────────────────────────────────────────────────────────────
  function _linhaSync(c) {
    if (!c.coexistencia || c.status !== "ativa") return "";
    const ok = c.sync_contatos_em && c.sync_historico_em;
    if (ok) return `<span class="wac-sync ok">Celular sincronizado em ${esc(dataHora(c.sync_historico_em > c.sync_contatos_em ? c.sync_historico_em : c.sync_contatos_em))}</span>`;
    return `<span class="wac-sync warn">Sincronização com o celular pendente (${Number(c.sync_tentativas) || 0} de 5 tentativas; prazo de 24 h desde ${esc(dataHora(c.conectado_em))})</span>`;
  }

  function _linha(c) {
    const rotulo = c.telefone_exibicao || c.phone_number_id;
    const ativa = c.status === "ativa";
    const etiquetas = [
      ativa ? `<span class="cfg-int-badge ok">Conectado</span>` : `<span class="cfg-int-badge bad">Desconectado</span>`,
      c.coexistencia ? `<span class="wac-tag">Coexistência</span>` : `<span class="wac-tag">Só API</span>`,
      c.padrao ? `<span class="wac-tag is-padrao">Padrão</span>` : "",
    ].join("");
    const acoes = ativa ? `
        ${c.padrao ? "" : `<button class="btn btn-sm" data-wac-padrao="${c.id}">Tornar padrão</button>`}
        <button class="btn btn-sm wac-perigo" data-wac-desconectar="${c.id}" data-wac-rotulo="${esc(rotulo)}">Desconectar</button>` : "";
    return `<div class="wac-linha${ativa ? "" : " is-off"}">
      <div class="wac-num">
        <strong>${esc(rotulo)}</strong>
        <span>${esc(c.nome || "")}</span>
      </div>
      <div class="wac-tags">${etiquetas}</div>
      <div class="wac-info">
        ${_linhaSync(c)}
        ${c.ultimo_erro ? `<span class="wac-sync bad">${esc(c.ultimo_erro)}</span>` : ""}
        <span class="wac-quando">${ativa ? `Conectado em ${esc(dataHora(c.conectado_em))}` : `Desconectado em ${esc(dataHora(c.desconectado_em))}`}</span>
      </div>
      <div class="wac-acoes">${acoes}</div>
    </div>`;
  }

  function _desenhar(contas) {
    const corpo = document.getElementById("waContasCorpo");
    if (!corpo) return;
    const faltando = _cfg?.faltando || [];
    const aviso = faltando.length
      ? `<div class="wac-aviso">Para conectar, falta configurar no servidor: <strong>${faltando.map(esc).join(", ")}</strong>.</div>`
      : "";
    const lista = contas.length
      ? contas.map(_linha).join("")
      : `<div class="cfg-empty">Nenhum número conectado pela janela da Meta. Enquanto isso, o sistema fala pelo número configurado no servidor.</div>`;
    const desabilita = faltando.length ? " disabled" : "";
    corpo.innerHTML = `
      ${aviso}
      <div class="wac-lista">${lista}</div>
      <div class="wac-conectar">
        <div class="wac-conectar-txt">
          <strong>Conectar um número</strong>
          <p>Coexistência: o número continua no WhatsApp Business do celular e a IA responde pelo sistema no mesmo número. Na janela, escolha criar um número novo, digite o número que já está no app e leia o QR code no celular (Menu › Conta › Plataforma).</p>
          <label class="wac-check"><input type="checkbox" id="waContasPadrao"${contas.some((c) => c.status === "ativa" && c.padrao) ? "" : " checked"}> Usar como número padrão (avisos de sensor)</label>
        </div>
        <div class="wac-conectar-acoes">
          <button class="btn btnAccent btn-sm" data-wac-conectar="coexistencia"${desabilita}>Conectar WhatsApp Business (coexistência)</button>
          <button class="btn btn-sm" data-wac-conectar="novo"${desabilita} title="O número sai do celular e passa a existir só no sistema.">Conectar número novo (só API)</button>
        </div>
      </div>`;
  }

  async function carregar() {
    const corpo = document.getElementById("waContasCorpo");
    if (!corpo) return;
    if (typeof _isMaster !== "undefined" && !_isMaster) { corpo.closest(".cfg-card")?.remove(); return; }
    try {
      const [rc, rl] = await Promise.all([
        fetch("/whatsapp/contas/config", { headers: authHeaders() }),
        fetch("/whatsapp/contas", { headers: authHeaders() }),
      ]);
      if (!rc.ok || !rl.ok) throw new Error(`${rc.status}/${rl.status}`);
      _cfg = await rc.json();
      const { contas } = await rl.json();
      _desenhar(contas || []);
    } catch (e) {
      corpo.innerHTML = `<div class="cfg-empty">Erro ao carregar os números do WhatsApp.</div>`;
    }
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-wac-conectar],[data-wac-desconectar],[data-wac-padrao]");
    if (!b || !b.closest("#waContasCorpo")) return;
    if (b.dataset.wacConectar) {
      const coex = b.dataset.wacConectar === "coexistencia";
      if (!coex && !confirm("Número novo tira o número do WhatsApp do celular: ele passa a existir só no sistema.\n\nPara manter no celular, use Coexistência. Continuar mesmo assim?")) return;
      return _conectar(coex);
    }
    if (b.dataset.wacDesconectar) return _desconectar(b.dataset.wacDesconectar, b.dataset.wacRotulo || "este número");
    if (b.dataset.wacPadrao) return _tornarPadrao(b.dataset.wacPadrao);
  });

  window._waContasCarregar = carregar;
})();
