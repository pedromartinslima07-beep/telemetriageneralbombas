// General Bombas — App mobile (Capacitor)
// Fase 7B: login + OTP + home placeholder. Armazenamento via localStorage
// (será trocado por Capacitor Preferences quando empacotarmos pro Android).

// ============== CONFIG ==============
const API_BASE = (() => {
  const proto = window.location.protocol;
  const origin = window.location.origin;
  if (proto === "capacitor:" || proto === "file:" || origin === "https://localhost") {
    return window.GB_API_BASE || "https://telemetria.generalbombas.com";
  }
  return origin;
})();

const IS_CAPACITOR = window.location.protocol === "capacitor:";

// Versão do app, mostrada na Conta (26/11/2026). O APK é instalado à mão, e é
// esta linha que diz se o celular já está na versão nova.
// ⚠️ Ao gerar APK novo: suba este número E o `versionName`/`versionCode` de
// `android/app/build.gradle`, juntos.
const APP_VERSAO = "1.3";

// ⚠️ "FORA DA FILA" SÃO DOIS ESTADOS DESDE A MIGRATION 083 (04/09/2026):
// `fechado` (serviço feito) e `cancelado` (serviço desistido, cancelado no
// painel do admin). Todo `status !== "fechado"` deste arquivo — as duas telas,
// a do técnico e a do cliente — contava chamado cancelado como pendente: ele
// aparecia na aba "Hoje" do turno, no contador da home e deixava o formulário
// de resposta aberto num chamado que ninguém mais lê.
//
// ⚠️ `GET /chamados/meus` SEM QUERY DEVOLVE TUDO, cancelado incluído — só o
// atalho `?abertos=1` filtra no servidor, e a tela do técnico não o usa (ela
// precisa do histórico fechado nas outras abas). Quem separa é este helper.
const chEmAberto = st => st !== "fechado" && st !== "cancelado";

// ============== STORAGE ==============
// Wrapper fino: trocar por Capacitor Preferences quando empacotarmos.
const Storage = {
  getToken() { return localStorage.getItem("gb_token") || null; },
  setToken(t) { localStorage.setItem("gb_token", t); },
  clearToken() { localStorage.removeItem("gb_token"); },
  getUser() {
    const s = localStorage.getItem("gb_user");
    return s ? JSON.parse(s) : null;
  },
  setUser(u) { localStorage.setItem("gb_user", JSON.stringify(u)); },
  clearUser() { localStorage.removeItem("gb_user"); },
  // device_token persiste entre sessões — NÃO é limpo no logout.
  // Só o admin pode revogar via painel.
  getDeviceToken() { return localStorage.getItem("gb_device_token") || null; },
  setDeviceToken(t) { localStorage.setItem("gb_device_token", t); },
  clear() { this.clearToken(); this.clearUser(); },
};

// ============== API ==============
// Fetch com Bearer token automático. Em caso de 401, limpa storage e
// volta pra login.
async function api(path, opts = {}) {
  const token = Storage.getToken();
  const headers = {
    "Accept": "application/json",
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { "Authorization": `Bearer ${token}` } : {}),
    ...opts.headers,
  };

  // `timeoutMs` (opcional): corta a requisição que ficou pendurada. O sinal de
  // subsolo não derruba a conexão — ela fica minutos sem resposta, e quem
  // espera em fila (o auto-save da O.S.) ficaria travado junto. O corte cai no
  // `catch` como falha de REDE (sem `httpStatus`), então volta para a fila.
  const { timeoutMs, ...fetchOpts } = opts;
  const ctrl = timeoutMs ? new AbortController() : null;
  const corte = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  // ⚠️ UMA SEGUNDA TENTATIVA PARA A PRIMEIRA FALHA DE REDE (30/11/2026). O
  // "Failed to fetch" na primeira vez que se abre a aba Mês, ou no login, e que
  // some ao tentar de novo, é a WebView reaproveitando uma conexão que a rede
  // móvel já derrubou em silêncio depois de um tempo parada. A requisição nem
  // saiu do celular, então repetir é seguro — mas só repetimos o que não grava
  // nada (GET) e o login: um POST que chegou ao servidor e perdeu só a
  // resposta não pode ser enviado duas vezes. O corte por `timeoutMs` (abort)
  // não repete: ali o problema é sinal ruim, e a fila da O.S. já cuida disso.
  const metodo = String(fetchOpts.method || "GET").toUpperCase();
  // O verify-otp fica de fora: se o código chegou e só a resposta se perdeu,
  // ele já foi queimado, e a repetição mostraria "código inválido".
  const podeRepetir = metodo === "GET" || path === "/auth/login";
  const corpo = opts.body && typeof opts.body === "object" ? JSON.stringify(opts.body) : opts.body;
  let r;
  try {
    for (let tentativa = 1; ; tentativa++) {
      try {
        r = await fetch(`${API_BASE}${path}`, {
          ...fetchOpts,
          headers,
          body: corpo,
          ...(ctrl ? { signal: ctrl.signal } : {}),
        });
        break;
      } catch (e) {
        if (tentativa >= 2 || !podeRepetir || e?.name === "AbortError") throw e;
        await new Promise((ok) => setTimeout(ok, 400));
      }
    }
  } finally {
    if (corte) clearTimeout(corte);
  }

  if (r.status === 401 && token) {
    if (typeof gpsStop === "function") gpsStop();
    Storage.clear();
    showScreen("login");
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  let data = null;
  try { data = await r.json(); } catch {}

  if (!r.ok) {
    const msg = data?.error || `Erro HTTP ${r.status}`;
    const err = new Error(msg);
    // ⚠️ MARCA QUE ISTO VEIO DO SERVIDOR, não da rede. Sem essa distinção quem
    // chama não consegue separar "estamos sem sinal, vale tentar de novo" de
    // "o servidor recusou, tentar de novo vai recusar igual". O `fetch` estoura
    // `TypeError` quando não há rede, e aí este ponto nem é alcançado — então a
    // ausência de `httpStatus` é o sinal de falha de rede.
    err.httpStatus = r.status;
    throw err;
  }
  return data;
}

// "Isto foi a rede, não o servidor?" — usado pelo rascunho da O.S. para decidir
// entre guardar para reenviar e mostrar o erro de verdade.
function ehFalhaDeRede(err) {
  return !err || err.httpStatus === undefined;
}

// ============== SCREEN ROUTER ==============
function showScreen(name) {
  document.querySelectorAll("[data-screen]").forEach((el) => {
    if (el.dataset.screen === name) {
      el.setAttribute("data-active", "");
    } else {
      el.removeAttribute("data-active");
    }
  });
  // Banner de GPS só aparece em telas do técnico — reavalia ao trocar de tela.
  if (typeof gpsRenderAviso === "function") gpsRenderAviso();
}

// ============== HELPERS UI ==============
// ⚠️ O BOTÃO CARREGANDO DIZ O QUE ESTÁ FAZENDO (26/11/2026). O spinner do
// `app.css` mora no `::after` do botão — e o `tecnico.css` usa o mesmo
// `::after` para o efeito de toque, então no app do técnico o spinner nunca
// aparecia: o rótulo ficava transparente e o botão virava um retângulo vazio
// por até 15 s (o "Iniciar atendimento" esperando o GPS). Agora o rótulo troca
// por um texto. Na volta, só restaura se ninguém trocou o rótulo no meio — o
// `renderDetalhe` costuma escrever o rótulo da fase seguinte antes do `finally`.
function setBtnLoading(btn, loading, texto) {
  if (!btn) return;
  btn.disabled = loading;
  btn.classList.toggle("is-loading", loading);
  const lbl = btn.querySelector(".btn-label");
  if (!lbl) return;
  if (loading) {
    if (btn.dataset.rotulo == null) btn.dataset.rotulo = lbl.textContent;
    btn.dataset.carregando = texto || "Aguarde…";
    lbl.textContent = btn.dataset.carregando;
  } else if (btn.dataset.rotulo != null) {
    if (lbl.textContent === btn.dataset.carregando) lbl.textContent = btn.dataset.rotulo;
    delete btn.dataset.rotulo;
    delete btn.dataset.carregando;
  }
}

function showAlert(el, msg, type = "error") {
  el.className = `alert ${type}`;
  el.textContent = msg;
  el.hidden = false;
}

function hideAlert(el) {
  el.hidden = true;
}

const ROLE_LABEL = {
  admin: "Admin",
  admin_viewer: "Admin (somente leitura)",
  cliente: "Cliente / Síndico",
  tecnico: "Técnico",
};

// ============== LOGIN ==============
const formLogin = document.getElementById("formLogin");
const loginAlert = document.getElementById("loginAlert");
const loginBtn = document.getElementById("loginBtn");

let otpContext = null; // { otp_token, email }

formLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(loginAlert);

  const email = document.getElementById("loginEmail").value.trim();
  const senha = document.getElementById("loginSenha").value;
  if (!email || !senha) {
    showAlert(loginAlert, "Preencha email e senha.");
    return;
  }

  setBtnLoading(loginBtn, true);
  try {
    const body = { email, senha };
    const dt = Storage.getDeviceToken();
    if (dt) body.device_token = dt;
    const r = await api("/auth/login", { method: "POST", body });

    if (r.pending && r.otp_token) {
      otpContext = { otp_token: r.otp_token, email };
      document.getElementById("otpEmail").textContent = email;
      document.getElementById("otpCode").value = "";
      hideAlert(document.getElementById("otpAlert"));
      showScreen("otp");
    } else if (r.token && r.user) {
      Storage.setToken(r.token);
      Storage.setUser(r.user);
      mostrarPosLogin(r.user);
    } else {
      throw new Error("Resposta inesperada do servidor.");
    }
  } catch (err) {
    showAlert(loginAlert, err.message);
  } finally {
    setBtnLoading(loginBtn, false);
  }
});

// ============== OTP ==============
const formOtp = document.getElementById("formOtp");
const otpAlert = document.getElementById("otpAlert");
const otpBtn = document.getElementById("otpBtn");
const otpCodeInput = document.getElementById("otpCode");

document.getElementById("otpBack").addEventListener("click", () => {
  otpContext = null;
  showScreen("login");
});

// Mantém só dígitos no input
otpCodeInput.addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/\D+/g, "").slice(0, 6);
});

formOtp.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(otpAlert);

  if (!otpContext) {
    showScreen("login");
    return;
  }

  const code = otpCodeInput.value.trim();
  if (code.length !== 6) {
    showAlert(otpAlert, "Digite os 6 dígitos do código.");
    return;
  }

  const confiar = document.getElementById("otpConfiar").checked;

  setBtnLoading(otpBtn, true);
  try {
    const r = await api("/auth/verify-otp", {
      method: "POST",
      body: {
        otp_token: otpContext.otp_token,
        code,
        confiar,
        nome_dispositivo: "App General Bombas",
      },
    });

    Storage.setToken(r.token);
    Storage.setUser(r.user);
    if (r.device_token) Storage.setDeviceToken(r.device_token);
    otpContext = null;
    mostrarPosLogin(r.user);
  } catch (err) {
    showAlert(otpAlert, err.message);
  } finally {
    setBtnLoading(otpBtn, false);
  }
});

// ============== ROTEAMENTO PÓS-LOGIN ==============
// Decide qual tela abrir baseado no role do usuário.
function mostrarPosLogin(user) {
  if (user.role === "tecnico") {
    abrirTelaTecnico(user);
  } else if (user.role === "cliente") {
    abrirTelaCliente(user);
  } else {
    mostrarHome(user);
  }
}

// ============== HOME (admin / cliente — placeholder) ==============
function mostrarHome(user) {
  document.getElementById("homeUserName").textContent = user.nome || "—";
  document.getElementById("homeUserRole").textContent = ROLE_LABEL[user.role] || user.role;
  document.getElementById("homeGreeting").textContent = `Olá, ${(user.nome || "").split(" ")[0] || "!"}`;
  document.getElementById("homeEmail").textContent = user.email || "—";

  const roleEl = document.getElementById("homeRoleBadge");
  roleEl.innerHTML = `<span class="role-badge ${user.role}">${ROLE_LABEL[user.role] || user.role}</span>`;

  showScreen("home");
}

// ============== TÉCNICO — MEUS CHAMADOS (Fase 7C) ==============
const TC = {
  user: null,
  chamados: [],
  tab: "hoje",           // hoje | proximos | historico
  sort: "proximidade",   // proximidade | prioridade | data — o que foi PEDIDO
  ordemReal: null,       // o que foi APLICADO (ver ordenarChamados)
  geo: null,             // {lat, lng, capturada_em}
  syncedAt: null,
  polling: null,
};

const PRI_RANK = { p1: 0, p2: 1, p3: 2, p4: 3 };
const PRI_LABEL = { p1: "P1 Crítico", p2: "P2 Alta", p3: "P3 Controlado", p4: "P4 Agendado" };
const CAT_LABEL = {
  vazamento: "Vazamento",
  bomba_falha: "Falha de bomba",
  nivel_baixo: "Nível baixo",
  sem_agua: "Sem água",
  ruido: "Ruído",
  manutencao: "Manutenção",
  outro: "Outro",
};

// "Bom dia, Carlos" — o cabeçalho de Hoje (26/11/2026). Só o primeiro nome:
// o nome completo não cabia ao lado do logo numa tela de 360.
function saudacaoTecnico(nome) {
  const h = new Date().getHours();
  const oi = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const primeiro = String(nome || "").trim().split(/\s+/)[0];
  return primeiro ? `${oi}, ${primeiro}` : oi;
}

function dataPorExtenso(d = new Date()) {
  const s = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  // "quarta-feira, 26 de novembro" → "Quarta, 26 de novembro"
  return s.replace("-feira", "").replace(/^./, (c) => c.toUpperCase());
}

function abrirTelaTecnico(user) {
  TC.user = user;
  document.getElementById("tcUserName").textContent = saudacaoTecnico(user.nome);
  showScreen("tecnico-chamados");
  carregarMeusChamados();
  // Carrega o roteiro em silêncio já no login: é o que alimenta o badge da
  // aba Roteiro (quantas preventivas esperam por ele) sem precisar abrir a tela.
  carregarRoteiro(true);
  iniciarPollingTecnico();
  // Busca perfil completo (foto_url, especialidade) da tabela tecnicos
  api("/tecnicos/me").then(perfil => {
    TC.user = { ...TC.user, ...perfil };
    document.getElementById("tcUserName").textContent = saudacaoTecnico(TC.user.nome);
  }).catch(() => {});
  // Busca config operacional (frequência do GPS) — não bloqueia o resto.
  // Se falhar, GPS usa o default de 60s já hardcoded no módulo.
  aplicarConfigOperacional();
  // GPS fica ativo o tempo todo enquanto logado — o admin precisa saber
  // onde o técnico está para decidir designação por proximidade, não só
  // durante atendimento. Para no logout.
  gpsStart();
  // Solicita isenção de bateria só para técnicos (clientes não precisam).
  // Diálogo aparece uma única vez; depois de concedido, a chamada é no-op.
  window.Capacitor?.Plugins?.NativeGpsTracker?.requestBatteryExemption?.();
  // GPS rápido (one-shot) só pra ordenar a lista por proximidade
  pedirGPSOportunista();
}

// Aplica configurações operacionais vindas do backend (Fase 7I). Hoje
// só ajusta a frequência do GPS, mas é o ponto de entrada pra outras
// configs que o app vai consumir no futuro.
async function aplicarConfigOperacional() {
  if (IS_DEMO) return;
  try {
    const cfg = await api("/tecnicos/config");
    const freq = Number(cfg?.gps?.frequencia_segundos);
    if (Number.isFinite(freq) && freq >= 30 && freq <= 300) {
      const novoMs = freq * 1000;
      if (novoMs !== GPS.PING_MS) {
        GPS.PING_MS = novoMs;
        // Se o GPS já estava rodando com o pingTimer no valor antigo,
        // reabre o watch pra aplicar o novo intervalo imediatamente.
        if (GPS.active) {
          _gpsFecharWatch();
          _gpsAbrirWatch();
        }
      }
    }

    // Janela de expediente do GPS (ambiente de teste roda 0–24, sem janela)
    const ini = Number(cfg?.gps?.expediente_inicio);
    const fim = Number(cfg?.gps?.expediente_fim);
    if (Number.isInteger(ini) && Number.isInteger(fim) && ini >= 0 && fim <= 24 && ini < fim) {
      const mudou = ini !== GPS_HORA_INI || fim !== GPS_HORA_FIM;
      // Lido ANTES do _gpsAplicarJanela: ele pode abrir o watch (que já sai com
      // a janela nova) e aí um restart aqui seria redundante. `_gpsAbrirWatch`
      // é async e só liga `GPS.active` depois de um await, então checar depois
      // daria um resultado dependente de timing.
      const jaEstavaAtivo = GPS.active;
      GPS_HORA_INI = ini;
      GPS_HORA_FIM = fim;
      // Reavalia a janela na hora. Sem isto quem corrige é o horarioTimer, que
      // só roda a cada 60s — o app ficava até um minuto dizendo "fora do
      // expediente" depois de já ter recebido a config que diz o contrário.
      if (typeof _gpsAplicarJanela === "function") _gpsAplicarJanela();
      // Reabre o watch pra levar a janela nova até o serviço nativo, que a
      // recebe por Intent no start(). Sem isto ele seguiria com a janela antiga
      // gravada em SharedPreferences — e como ele é quem posta em background,
      // seria a antiga que valeria de verdade.
      if (mudou && jaEstavaAtivo && GPS.active) {
        _gpsFecharWatch();
        _gpsAbrirWatch();
      }
    }
  } catch (e) {
    console.warn("[cfg] tecnicos/config:", e.message);
  }
}

function pararPollingTecnico() {
  if (TC.polling) { clearInterval(TC.polling); TC.polling = null; }
}

function iniciarPollingTecnico() {
  pararPollingTecnico();
  // refresh silencioso a cada 30s
  TC.polling = setInterval(() => carregarMeusChamados(true), 30000);
}

async function carregarMeusChamados(silent = false) {
  const list = document.getElementById("tcList");
  const empty = document.getElementById("tcEmpty");
  const alertEl = document.getElementById("tcAlert");
  const refresh = document.getElementById("tcRefresh");

  if (!silent) {
    list.innerHTML = Array.from({ length: 4 })
      .map(() => `<div class="tc-skel"></div>`).join("");
    empty.hidden = true;
    hideAlert(alertEl);
  }
  refresh.classList.add("is-refreshing");

  let houveRede = false;
  try {
    const r = await apiComCache("/chamados/meus", "chamados_meus");
    TC.chamados = Array.isArray(r.dados) ? r.dados : [];
    TC.doCache = r.doCache;
    TC.cacheEm = r.em;
    houveRede = !r.doCache;
    if (!r.doCache) {
      TC.syncedAt = new Date();
      // Com rede em mãos, guarda o miolo de cada chamado para o caso de o sinal
      // cair depois — é isto que faz a O.S. abrir no subsolo.
      //
      // `forcar` no refresh manual: quando o técnico toca em atualizar, ele
      // normalmente está prestes a sair — é o momento em que garantir o cache
      // vale o tráfego. No polling silencioso, vale o freio.
      _preCarregarParaOffline({ forcar: !silent }).catch(() => {});
    }
  } catch (err) {
    TC.doCache = true; // nem servidor nem cache: a tela está com o que já tinha
    if (!silent) showAlert(alertEl, err.message, "error");
  } finally {
    // ⚠️ UMA CHAMADA QUE DEU CERTO É A PROVA DE QUE HÁ REDE — e é este o
    // gatilho da sincronização, não o evento `online`.
    //
    // Antes, o que estava guardado só subia pelo evento `online` ou ao reabrir
    // a O.S. No aparelho isso não basta: no subsolo o rádio continua
    // "conectado" (`navigator.onLine` fica true) e só os dados é que não
    // passam — quando voltam, NÃO HÁ TRANSIÇÃO, logo não há evento. O técnico
    // finalizava, voltava para a lista, ligava a internet, e ficava para sempre
    // em "Aguardando envio". Relatado pelo Pedro em 01/09/2026, na terceira
    // instalação.
    //
    // A lista já faz polling a cada 30s. Cada volta bem-sucedida dela é uma
    // prova de conectividade melhor que qualquer flag do navegador.
    if (houveRede) { try { await _osSincronizarTudoPendente(); } catch {} }

    // ⚠️ ISTO RODA MESMO QUANDO O `GET` FALHA, e é de propósito.
    //
    // O servidor ainda acha que estes chamados estão abertos, porque a
    // finalização está guardada no aparelho. Sem a marca, o técnico que fecha
    // uma O.S. no subsolo e volta para a lista vê o chamado como "Em
    // atendimento" — e refaz o serviço.
    //
    // E é justamente no subsolo que o `GET` falha. Se a marcação dependesse
    // dele, ela só apareceria quando já não fosse necessária.
    TC.finalizadasPendentes = new Set(
      (await _osTodasFinalizacoes()).map((f) => f.chamadoId).filter((x) => x != null));
    renderTecnicoChamados();
    refresh.classList.remove("is-refreshing");
  }
}

function filtroDaTab(c) {
  // Hoje: ativos (não fechados) — chamado atual do técnico
  // Histórico: fechados
  // + o chamado FECHADO cuja O.S. o escritório mandou reassinar: é trabalho
  // pendente dele, e no Histórico ninguém procura trabalho pendente.
  //
  // "Próximos" saiu em 26/11/2026: era um provisório que repetia os abertos de
  // Hoje. O que vem pela frente é o roteiro de preventivas, na aba Mês.
  // Idem para a O.S. que o escritório devolveu para corrigir (115).
  if (TC.tab === "hoje") return chEmAberto(c.status) || !!c.os_assinatura_refazer_em || !!c.os_correcao_pedida_em;
  if (TC.tab === "historico") return c.status === "fechado";
  return true;
}

// O chamado que está ANDANDO agora: em atendimento, ou de saída para o prédio.
// É ele que vira a peça grande de Hoje. A finalização guardada no aparelho
// não conta: para o técnico, aquele já acabou.
function chamadoEmCurso() {
  const pend = TC.finalizadasPendentes;
  const andando = (TC.chamados || []).filter((c) => !(pend && pend.has(c.id)));
  return andando.find((c) => c.status === "em_atendimento")
      || andando.find((c) => c.status === "aberto" && c.tecnico_a_caminho_em)
      || null;
}

// Tempo humano: "40 min", "3 h", "5 dias", "4 meses". Era "121d".
function duracaoHumana(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 60) return `${d} dias`;
  const m = Math.round(d / 30);
  return m === 1 ? "1 mês" : `${m} meses`;
}

// O prazo do chamado: criado_em + o tempo de resolução da prioridade (a mesma
// tabela `sla_definicoes` do painel). Sem SLA, diz há quanto tempo está aberto.
function prazoDoChamado(c) {
  const criado = new Date(c.criado_em).getTime();
  if (c.sla_ttr_min && Number.isFinite(criado)) {
    const falta = criado + Number(c.sla_ttr_min) * 60000 - Date.now();
    if (falta < 0) return { txt: `Prazo vencido há ${duracaoHumana(-falta)}`, cls: "is-vencido" };
    return { txt: `Prazo vence em ${duracaoHumana(falta)}`, cls: falta < 4 * 3600000 ? "is-perto" : "" };
  }
  return { txt: Number.isFinite(criado) ? `Aberto há ${duracaoHumana(Date.now() - criado)}` : "", cls: "" };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function distanciaParaChamado(c) {
  if (!TC.geo || c.condominio_lat == null || c.condominio_lng == null) return null;
  return haversineKm(
    Number(TC.geo.lat), Number(TC.geo.lng),
    Number(c.condominio_lat), Number(c.condominio_lng)
  );
}

const porPrioridade = (a, b) =>
  (PRI_RANK[a.prioridade] ?? 9) - (PRI_RANK[b.prioridade] ?? 9);

// ⚠️ "MAIS PRÓXIMOS" SEM GPS MENTIA, e era o caso comum, não a exceção.
//
// A condição era `if (TC.sort === "proximidade" && TC.geo)`. Sem `TC.geo` o
// código caía no `else` final — que é o ramo da ordenação POR DATA. Ou seja: o
// controle dizia "Mais próximos", a lista vinha por mais recente, e nada na
// tela avisava. E "proximidade" é o padrão do app.
//
// Não é um caso de canto: o GPS só opera das 8h às 18h (`gpsDentroDoHorario`),
// então **toda** abertura fora do expediente caía nisso — e também toda
// abertura sem a permissão concedida, que hoje é quase todo aparelho.
//
// Agora o ramo é explícito, a queda é para PRIORIDADE (data é ordem arbitrária
// para quem está com a van na rua; prioridade é a ordem operacional), e
// `TC.ordemReal` registra o que de fato foi aplicado para a tela poder dizer.
function ordenarChamados(arr) {
  const copy = arr.slice();

  if (TC.sort === "proximidade") {
    if (TC.geo) {
      TC.ordemReal = "proximidade";
      copy.sort((a, b) => {
        const da = distanciaParaChamado(a);
        const db = distanciaParaChamado(b);
        // sem coords vai pro final
        if (da == null && db == null) return 0;
        if (da == null) return 1;
        if (db == null) return -1;
        return da - db;
      });
    } else {
      TC.ordemReal = "prioridade-sem-gps";
      copy.sort(porPrioridade);
    }
  } else if (TC.sort === "prioridade") {
    TC.ordemReal = "prioridade";
    copy.sort(porPrioridade);
  } else {
    TC.ordemReal = "data";
    // data: mais recentes primeiro
    copy.sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
  }
  return copy;
}

function tempoAbertoLabel(criado_em) {
  const ms = Date.now() - new Date(criado_em).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

function enderecoLinha(c) {
  const parts = [c.condominio_endereco, c.condominio_bairro, c.condominio_cidade]
    .map((s) => (s || "").trim())
    .filter(Boolean);
  if (parts.length === 0) return "Endereço não cadastrado";
  return parts.join(", ");
}

function syncLabel(d) {
  if (!d) return "—";
  const now = new Date();
  const sec = Math.floor((now - d) / 1000);
  if (sec < 60) return `Sync ${sec}s atrás`;
  const min = Math.floor(sec / 60);
  return `Sync ${min}m atrás`;
}

function renderTecnicoChamados() {
  // Aviso de críticos no topo da lista
  renderTecnicoCriticos();

  const ehHist = TC.tab === "historico";

  // Sync label
  document.getElementById("tcSync").textContent = syncLabel(TC.syncedAt);

  // Cabeçalho: Hoje cumprimenta e diz a data; Histórico diz o que é.
  const nomeEl = document.getElementById("tcUserName");
  if (nomeEl) nomeEl.textContent = ehHist ? "Histórico" : saudacaoTecnico(TC.user?.nome);
  const txt = document.getElementById("tcStatusText");
  if (txt) txt.textContent = ehHist ? "Suas O.S. finalizadas" : dataPorExtenso();

  // O menu de baixo desta tela serve duas abas: marca a certa.
  document.querySelectorAll('[data-screen="tecnico-chamados"] [data-tec-tab]').forEach((b) => {
    b.classList.toggle("active", b.dataset.tecTab === (ehHist ? "historico" : "chamados"));
  });

  // Peças que só existem numa das duas abas.
  const sortbar = document.getElementById("tcSortbar");
  if (sortbar) sortbar.hidden = ehHist;
  const busca = document.getElementById("tcBuscaWrap");
  if (busca) busca.hidden = !ehHist;

  // Hoje: o atendimento em curso vira a peça grande, fora da fila.
  const emCurso = ehHist ? null : chamadoEmCurso();
  renderTecnicoEmCurso(emCurso);

  // Lista filtrada + ordenada
  let filtrados = TC.chamados.filter(filtroDaTab);
  if (emCurso) filtrados = filtrados.filter((c) => c.id !== emCurso.id);

  if (ehHist) {
    renderTecnicoHistorico(filtrados);
    return;
  }
  const ordenados = ordenarChamados(filtrados);
  // ⚠️ DEPOIS do `ordenarChamados`, nunca antes: é ele que define
  // `TC.ordemReal`. Chamado no topo da função, o aviso mostraria o resultado do
  // render ANTERIOR — e ficaria um passo atrás a cada troca de ordenação.
  renderTecnicoAvisoOrdem(ordenados.length);

  const list = document.getElementById("tcList");
  const empty = document.getElementById("tcEmpty");

  // Rodapé: total + GPS + relógio
  atualizarFooterTecnico(ordenados.length);

  const filaTit = document.getElementById("tcFilaTit");
  if (filaTit) {
    filaTit.hidden = ordenados.length === 0;
    filaTit.innerHTML = `<h4>Fila de hoje</h4><span>${ordenados.length} chamado${ordenados.length === 1 ? "" : "s"}</span>`;
  }

  if (ordenados.length === 0) {
    list.innerHTML = "";
    const msg = document.getElementById("tcEmptyMsg");
    const sub = document.getElementById("tcEmptySub");
    // Com um atendimento em curso a fila vazia não é "em dia": é só que não
    // há mais nada depois dele. O destaque acima já diz o que fazer.
    if (emCurso) { empty.hidden = true; return; }
    // A palavra em amarelo: o mesmo gesto da tela de orçamentos do cliente
    // ("2 orçamentos **aguardam** sua resposta"), que o Pedro mandou como
    // referência. UMA por tela, e só sobre o campo marinho — sobre placa clara
    // o amarelo não é tinta (Regra do Amarelo Cego). Este é o único lugar da
    // lista onde uma frase é o conteúdo, então é aqui que ela cabe.
    // Strings fixas, sem dado de usuário — `innerHTML` é seguro aqui.
    if (msg) msg.innerHTML = 'Você está <span class="realce">em dia</span>';
    // Linha secundária: sem chamado, o trabalho do dia está no roteiro —
    // é a única pista na tela de que existe algo pendente em outro lugar.
    if (sub) {
      const pendentes = typeof RT !== "undefined"
        ? (RT.planos || []).filter(p => !p.chamado_aberto_id).length
        : 0;
      sub.textContent = pendentes > 0
        ? `${pendentes} preventiva${pendentes === 1 ? "" : "s"} esperando na aba Mês`
        : "";
    }
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  list.innerHTML = ordenados.map(renderCardChamado).join("");
}

// O atendimento em curso, em destaque no topo de Hoje (26/11/2026). Antes ele
// era só mais um cartão da lista, com um selo "Em atendimento" do mesmo tamanho
// dos outros — e era a única coisa que importava naquela hora.
function renderTecnicoEmCurso(c) {
  const el = document.getElementById("tcEmCurso");
  if (!el) return;
  if (!c) { el.hidden = true; el.innerHTML = ""; return; }

  const emAtend = c.status === "em_atendimento";
  const desde = emAtend ? (c.tecnico_chegou_em || c.atualizado_em) : c.tecnico_a_caminho_em;
  const ha = desde ? `há ${duracaoHumana(Date.now() - new Date(desde).getTime())}` : "";
  el.innerHTML = `
    <button type="button" class="tec-em-curso-card" data-em-curso="${c.id}">
      <span class="tec-em-curso-rot">
        <span>${emAtend ? "Em atendimento" : "A caminho"}</span>
        <span>${escapeHtml(ha)}</span>
      </span>
      <strong class="tec-em-curso-nome">${escapeHtml(c.condominio_nome || "—")}</strong>
      <span class="tec-em-curso-prob">${escapeHtml(c.titulo || c.descricao || "Sem descrição")}</span>
      <span class="tec-em-curso-bt">${emAtend ? "Continuar a O.S." : "Abrir o chamado"}</span>
    </button>`;
  el.hidden = false;
}

// Histórico por dia, com busca (26/11/2026). A ordem por distância e o aviso
// de GPS não servem para olhar o passado, então não aparecem aqui.
function renderTecnicoHistorico(fechados) {
  const list = document.getElementById("tcList");
  const empty = document.getElementById("tcEmpty");
  const filaTit = document.getElementById("tcFilaTit");
  if (filaTit) filaTit.hidden = true;
  const aviso = document.getElementById("tcAvisoOrdem");
  if (aviso) aviso.hidden = true;
  atualizarFooterTecnico();

  const termo = (document.getElementById("tcBusca")?.value || "").trim().toLowerCase();
  const quando = (c) => new Date(c.os_finalizada_em || c.fechado_em || c.atualizado_em || c.criado_em);
  let linhas = fechados.slice().sort((a, b) => quando(b) - quando(a));
  if (termo) {
    linhas = linhas.filter((c) =>
      [c.condominio_nome, c.os_numero, `ch-${c.id}`, String(c.id)]
        .some((v) => String(v || "").toLowerCase().includes(termo)));
  }

  if (!linhas.length) {
    list.innerHTML = "";
    const msg = document.getElementById("tcEmptyMsg");
    const sub = document.getElementById("tcEmptySub");
    if (msg) msg.innerHTML = termo
      ? 'Nada <span class="realce">encontrado</span>'
      : 'Nenhuma O.S. <span class="realce">finalizada</span> ainda';
    if (sub) sub.textContent = termo ? "Confira o nome do prédio ou o número da O.S." : "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  const hojeIni = new Date(); hojeIni.setHours(0, 0, 0, 0);
  const rotDia = (d) => {
    const dia = new Date(d); dia.setHours(0, 0, 0, 0);
    const diff = Math.round((hojeIni - dia) / 86400000);
    if (diff === 0) return "Hoje";
    if (diff === 1) return "Ontem";
    return dataPorExtenso(d);
  };
  const RES = { resolvido: ["Resolvido", "is-ok"], paliativo: ["Paliativo", "is-pal"], agravado: ["Agravado", "is-agr"] };

  let html = "";
  let diaAtual = null;
  for (const c of linhas) {
    const d = quando(c);
    const rot = rotDia(d);
    if (rot !== diaAtual) {
      if (diaAtual !== null) html += `</div>`;
      html += `<div class="tec-hist-dia">${escapeHtml(rot)}</div><div class="tec-hist-grupo">`;
      diaAtual = rot;
    }
    const res = RES[c.os_resultado];
    const meta = [
      c.os_numero || `Chamado ${c.id}`,
      CAT_LABEL[c.categoria] || c.categoria,
      d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    ].filter(Boolean).join(" · ");
    html += `
      <button type="button" class="tec-hist-linha" data-chamado="${c.id}">
        <span class="tec-hist-txt">
          <strong>${escapeHtml(c.condominio_nome || "—")}</strong>
          <small>${escapeHtml(meta)}</small>
        </span>
        ${res ? `<span class="tec-hist-res ${res[1]}">${res[0]}</span>` : ""}
      </button>`;
  }
  html += `</div>`;
  list.innerHTML = html;
}

// A contagem de chamados saiu do rodapé (os contadores das tabs já dizem
// quantos são em cada aba); o que sobrou aqui é manter a linha de status do
// cabeçalho em dia a cada render da lista.
function atualizarFooterTecnico() {
  gpsRenderChip();
  atualizarRelogio();
}

// O aviso de críticos — herdeiro do placar de 4 números que saiu em
// 01/09/2026 (autorizado pelo Pedro).
//
// ⚠️ O placar dizia Abertos · Atend. · Críticos · Fechados hoje. Dois desses
// números eram repetição literal dos contadores das abas 40px abaixo (Hoje ·
// Próximos · Histórico), e ele ocupava o topo da tela cuja razão de existir é
// a LISTA. É o mesmo padrão que saiu do painel do operador em 31/08, pelo
// mesmo motivo. "Críticos" era o único que não se repetia — sobrou só ele, e
// agora com o rótulo dizendo o que fazer, não só quanto.
//
// Num dia calmo a linha não existe: `hidden` some com ela por completo.
function renderTecnicoCriticos() {
  const el = document.getElementById("tcCriticos");
  if (!el) return;

  const criticos = TC.chamados.filter((c) =>
    c.prioridade === "p1" && chEmAberto(c.status)).length;

  if (criticos === 0) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.textContent = criticos === 1
    ? "1 chamado crítico esperando"
    : `${criticos} chamados críticos esperando`;
  el.hidden = false;
}

// O aviso de ordenação. Só existe quando o técnico PEDIU "Mais próximos" e o
// app não conseguiu entregar — ver a nota grande em `ordenarChamados`.
//
// ⚠️ É BOTÃO, não texto. O erro tem conserto (pedir a posição de novo), e a
// regra é que um aviso nomeia o problema E a saída. Como texto solto ele
// contaria a má notícia e deixaria o técnico sem o que fazer.
function renderTecnicoAvisoOrdem(qtd) {
  const el = document.getElementById("tcAvisoOrdem");
  if (!el) return;

  // ⚠️ UMA LINHA SÓ, e ela prioriza. Sem sinal os DOIS avisos são verdadeiros
  // (a lista veio do cache E o GPS não respondeu), e duas barras âmbar
  // empilhadas no topo da tela não são o dobro do aviso — são metade da
  // atenção. "Você está sem sinal" explica o outro; o contrário não.
  if (TC.doCache) {
    el.innerHTML =
      `<span class="tec-aviso-txt">Sem sinal &middot; lista de ${_idadeCache(TC.cacheEm)}</span>` +
      `<span class="tec-aviso-acao">Tentar de novo</span>`;
    el.disabled = false;
    el.hidden = false;
    return;
  }

  // Lista vazia não precisa explicar ordenação: não há nada ordenado.
  if (TC.ordemReal !== "prioridade-sem-gps" || qtd === 0) {
    el.hidden = true;
    return;
  }

  // Com a faixa de localização no topo, este aviso seria a segunda mensagem
  // sobre o mesmo GPS na mesma tela (26/11/2026). A faixa já diz e já tem o
  // botão; a ordem por prioridade é consequência, não notícia.
  const faixa = document.getElementById("gpsAviso");
  if (faixa && !faixa.hidden) {
    el.hidden = true;
    return;
  }

  // Fora do expediente o GPS não roda por decisão do backend (8h–18h), então
  // tocar não resolveria — o texto muda para não prometer o que não cumpre.
  const foraDoHorario = typeof gpsDentroDoHorario === "function" && !gpsDentroDoHorario();
  el.innerHTML = foraDoHorario
    ? '<span class="tec-aviso-txt">Sem GPS fora do expediente &middot; ordenado por prioridade</span>'
    : '<span class="tec-aviso-txt">Sem GPS &middot; ordenado por prioridade</span>' +
      '<span class="tec-aviso-acao">Tentar de novo</span>';
  el.disabled = foraDoHorario;
  el.hidden = false;
}

// Renderiza um chamado no mundo "Chapa" (01/09/2026).
//
// Duas colunas: a RÉGUA (urgência + distância) e o CORPO. É a gramática do
// item do painel do operador, comprimida para 390px — a régua responde às
// duas perguntas de quem está com a van na rua: quão urgente, e quão longe.
//
// ⚠️ A PRIORIDADE VIROU TEXTO, e essa é a mudança que importa. Antes ela
// existia **só como cor**: um filete de 3px na lateral e o tom do ícone. A
// regra do DESIGN.md é que estado nunca aparece sem rótulo escrito — a cor é
// reforço, nunca a informação. Agora o selo diz "P1".
//
// ⚠️ SÓ O SELO DE PRIORIDADE PREENCHE (Regra do Selo). Antes categoria e
// status vinham os dois preenchidos lado a lado; categoria é classificação,
// não estado, e nunca preenche — virou etiqueta gravada. Status ficou de fio.
//
// ⚠️ O ícone de prédio saiu: toda linha é um condomínio, então ele não
// distinguia nada e custava 44px de uma tela de 390.
// ⚠️ 26/11/2026: o corpo do cartão passou a dizer O PROBLEMA e O PRAZO, no
// lugar do endereço completo e do "há 121d". O endereço continua a um toque, no
// chamado; o bairro fica na linha de baixo para dar a ideia de onde é.
function renderCardChamado(c) {
  const condoNome = escapeHtml(c.condominio_nome || "—");
  const desc      = escapeHtml(c.titulo || c.descricao || "Sem descrição");
  const bairro    = escapeHtml(c.condominio_bairro || c.condominio_cidade || "");
  const prazo     = prazoDoChamado(c);
  const dist      = distanciaParaChamado(c);
  const distLabel = dist != null
    ? (dist < 1 ? `${Math.round(dist * 1000)} m` : `${dist.toFixed(1)} km`)
    : null;
  const cat       = CAT_LABEL[c.categoria] || c.categoria || "—";
  const stLabel   = c.status === "em_atendimento"
    ? "Em atendimento"
    : c.status === "fechado" ? "Resolvido"
    : c.status === "cancelado" ? "Cancelado" : "Aberto";

  const pri = String(c.prioridade || "p4").toLowerCase();
  // Fechado por este aparelho, ainda não confirmado pelo servidor.
  const aguardando = !!(TC.finalizadasPendentes && TC.finalizadasPendentes.has(c.id));

  return `
    <button type="button" class="ch-row-mob${aguardando ? " is-aguardando" : ""}" data-chamado="${c.id}" data-pri="${escapeHtml(pri)}" data-status="${escapeHtml(aguardando ? "fechado" : c.status)}">
      <div class="ch-regua">
        <span class="ch-pri" data-p="${escapeHtml(pri)}">${escapeHtml(pri.toUpperCase())}</span>
        ${distLabel
          ? `<span class="ch-dist">${distLabel}</span>`
          : `<span class="ch-dist-vazio" title="Sem posição para calcular">—</span>`}
      </div>
      <div class="ch-corpo">
        <div class="ch-row-mob-head">
          <span class="ch-row-mob-title">${condoNome}</span>
        </div>
        <div class="ch-row-mob-prob">${desc}</div>
        <div class="ch-row-mob-pills">
          ${aguardando
            ? `<span class="ch-st ch-st-aguardando">Aguardando envio</span>`
            : c.os_correcao_pedida_em
              ? `<span class="ch-st ch-st-assinatura">Corrigir a O.S.</span>`
            : c.os_assinatura_refazer_em
              ? `<span class="ch-st ch-st-assinatura">Recolher assinatura</span>`
              : c.status === "aberto"
                ? `<span class="ch-prazo ${prazo.cls}">${escapeHtml(prazo.txt)}</span>`
                : `<span class="ch-st ch-st-${escapeHtml(c.status)}">${stLabel}</span>`}
          <span class="ch-row-mob-meta">${[bairro, escapeHtml(cat)].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
    </button>
  `;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

// GPS: pede uma vez, cacheia por 5 min
async function obterGPS({ force = false } = {}) {
  if (!force && TC.geo && (Date.now() - TC.geo.capturada_em < 5 * 60 * 1000)) {
    return TC.geo;
  }
  if (!navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        TC.geo = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          capturada_em: Date.now(),
        };
        resolve(TC.geo);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  });
}

// Eventos da tela do técnico
// (As abas de cima Hoje · Próximos · Histórico saíram em 26/11/2026; quem
// troca entre Hoje e Histórico agora é o menu de baixo — ver _bindTecnicoUI.)

// Clique num cartão da fila ou numa linha do histórico → abre o chamado
document.getElementById("tcList").addEventListener("click", (e) => {
  const row = e.target.closest("[data-chamado]");
  if (!row) return;
  const id = Number(row.dataset.chamado);
  if (Number.isFinite(id)) abrirDetalheChamado(id);
});

// O destaque do atendimento em curso vai direto para onde o trabalho está:
// a O.S., se ela já existe; senão, o chamado.
document.getElementById("tcEmCurso")?.addEventListener("click", (e) => {
  const card = e.target.closest("[data-em-curso]");
  if (!card) return;
  const id = Number(card.dataset.emCurso);
  const c = (TC.chamados || []).find((x) => x.id === id);
  if (c && c.status === "em_atendimento" && c.ordem_servico_id) {
    abrirFormularioOS(id, c.ordem_servico_id);
  } else {
    abrirDetalheChamado(id);
  }
});

document.getElementById("tcBusca")?.addEventListener("input", () => renderTecnicoChamados());

document.getElementById("tcSort").addEventListener("change", async (e) => {
  TC.sort = e.target.value;
  if (TC.sort === "proximidade" && !TC.geo) {
    await obterGPS();
  }
  renderTecnicoChamados();
});

document.getElementById("tcRefresh").addEventListener("click", () => {
  carregarMeusChamados();
});

// O aviso de "sem GPS" é a própria tentativa de conserto: `force` porque o
// cache de 5 min do `obterGPS` faria o toque não fazer nada visível.
document.getElementById("tcAvisoOrdem").addEventListener("click", async (e) => {
  const el = e.currentTarget;
  if (el.disabled) return;
  el.classList.add("is-buscando");
  try {
    // Sem sinal, "tentar de novo" é recarregar a lista — pedir GPS não
    // adiantaria nada e daria a impressão de que o app travou.
    if (TC.doCache) await carregarMeusChamados();
    else await obterGPS({ force: true });
  } finally {
    el.classList.remove("is-buscando");
    if (!TC.doCache) renderTecnicoChamados();
  }
});


// GPS oportunista no boot da tela (sort default = proximidade)
// — só dispara prompt depois que o técnico já está autenticado
function pedirGPSOportunista() {
  obterGPS().then((g) => { if (g) renderTecnicoChamados(); });
}

// Atualiza o "Sync Xs atrás" + relógio + GPS no rodapé a cada 30s
setInterval(() => {
  if (TC.syncedAt) {
    const el = document.getElementById("tcSync");
    if (el) el.textContent = syncLabel(TC.syncedAt);
  }
  // Footer só atualiza se a tela do técnico estiver ativa
  if (document.querySelector('[data-screen="tecnico-chamados"][data-active]')) {
    const filtrados = TC.chamados.filter(filtroDaTab);
    atualizarFooterTecnico(filtrados.length);
  }
}, 30000);

document.getElementById("btnLogout").addEventListener("click", () => {
  gpsStop();
  Storage.clear();
  document.getElementById("loginSenha").value = "";
  hideAlert(loginAlert);
  showScreen("login");
});

document.getElementById("btnPing").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const alertEl = document.getElementById("homeAlert");
  hideAlert(alertEl);
  setBtnLoading(btn, true);
  try {
    const data = await api("/chamados");
    showAlert(alertEl, `✓ ${Array.isArray(data) ? data.length : "?"} chamados acessíveis com seu papel.`, "success");
  } catch (err) {
    showAlert(alertEl, `✗ ${err.message}`, "error");
  } finally {
    setBtnLoading(btn, false);
  }
});

// Relogio no rodape da home
function atualizarRelogio() {
  const now = new Date();
  const el = document.getElementById("now");
  if (el) el.textContent = `${now.toLocaleDateString("pt-BR")} ${now.toLocaleTimeString("pt-BR")}`;

  // Relógio da linha de status do técnico (veio do rodapé do card)
  const hdr = document.getElementById("tcHdrClock");
  if (hdr) hdr.textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
atualizarRelogio();
setInterval(atualizarRelogio, 1000);

// ============== TÉCNICO — DETALHE DO CHAMADO (Fase 7D) ==============
const TD = {
  chamado: null,
  timer: null,        // setInterval id pro timer "Em atendimento há HH:MM:SS"
  loading: false,
  mensagens: [],      // thread cliente ↔ técnico (Fase 7H — UI no técnico)
};

const ST_LABEL = {
  aberto: "Aberto",
  em_atendimento: "Em atendimento",
  fechado: "Resolvido",
  cancelado: "Cancelado",
};

async function abrirDetalheChamado(id) {
  showScreen("tecnico-detalhe");
  document.getElementById("tdSkel").hidden = false;
  document.getElementById("tdContent").hidden = true;
  document.getElementById("tdCtaBar").hidden = true;
  hideAlert(document.getElementById("tdAlert"));

  // Modo demo: pega da lista local em vez de fetch
  if (IS_DEMO) {
    const c = TC.chamados.find((x) => x.id === id);
    if (!c) {
      showAlert(document.getElementById("tdAlert"), "Chamado não encontrado", "error");
      return;
    }
    TD.chamado = enriquecerDemoChamado(c);
    setTimeout(() => renderDetalhe(), 300); // pequeno delay pro feel de loading
    return;
  }

  try {
    const rDet = await apiComCache(`/chamados/meus/${id}`);
    TD.chamado = rDet.dados;
    TD.doCache = rDet.doCache;
    TD.cacheEm = rDet.em;
    // Thread em paralelo — tolera falha sem derrubar a tela.
    // Em chamados fechados a thread some pra dar lugar à avaliação no app
    // do cliente; aqui no técnico não temos esse equivalente, então só
    // pula o fetch pra economizar bandwidth.
    if (chEmAberto(TD.chamado.status)) {
      try {
        TD.mensagens = await api(`/chamados/meus/${id}/mensagens`);
      } catch (e) {
        console.warn("[td] mensagens:", e.message);
        TD.mensagens = [];
      }
    } else {
      TD.mensagens = [];
    }
    // Se o técnico voltou pro app com atendimento em andamento (refresh, app
    // fechado e reaberto), liga o GPS automaticamente.
    if (TD.chamado.status === "em_atendimento") gpsStart(TD.chamado.id);
    renderDetalhe();
    // Equipamentos do prédio (26/11/2026): o técnico chega sabendo o que tem
    // lá. Vem depois da tela pronta e sem travar nada — sem sinal ou sem bomba
    // etiquetada, o bloco simplesmente não aparece.
    TD.equipamentos = [];
    if (TD.chamado.condominio_id) {
      const pedido = TD.chamado.id;
      apiComCache(`/equipamentos?condominio_id=${encodeURIComponent(TD.chamado.condominio_id)}`)
        .then((r) => {
          if (!TD.chamado || TD.chamado.id !== pedido) return;
          TD.equipamentos = Array.isArray(r.dados) ? r.dados : [];
          _tdRenderEquipamentos();
        })
        .catch(() => {});
    }
  } catch (err) {
    showAlert(document.getElementById("tdAlert"), err.message, "error");
    document.getElementById("tdSkel").hidden = true;
  }
}

// Modo demo: injeta reservatórios fake pro chamado selecionado
function enriquecerDemoChamado(c) {
  return {
    ...c,
    reservatorios: [
      {
        id: 1, nome: "Reservatório Superior", tipo: "superior", device_id: "DEV-001",
        altura_total_m: 3.5,
        ultima_nivel: "baixo", ultima_nivel_pct: 32, ultima_bomba_ligada: true,
        ultima_criado_em: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        offline: false, alertas_abertos_count: 1,
      },
      {
        id: 2, nome: "Reservatório Inferior", tipo: "inferior", device_id: "DEV-002",
        altura_total_m: 4.0,
        ultima_nivel: "alto", ultima_nivel_pct: 78, ultima_bomba_ligada: false,
        ultima_criado_em: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        offline: false, alertas_abertos_count: 0,
      },
    ],
    ordem_servico: c.status === "em_atendimento" ? {
      id: 1, numero: "OS-2026-0042",
      chegada_em: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
      chegada_lat: -23.5613, chegada_lng: -46.6562,
    } : null,
    mensagens: c.categoria === "vazamento" ? [
      {
        direcao: "entrada", tipo: "text",
        conteudo: "Boa tarde, tem um vazamento grande no subsolo, está saindo muita água da parede",
        criado_em: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      },
      {
        direcao: "saida", tipo: "text",
        conteudo: "Entendi. Vou abrir um chamado de emergência. Um técnico vai até aí.",
        criado_em: new Date(Date.now() - 44 * 60 * 1000).toISOString(),
      },
    ] : [],
  };
}

function renderDetalhe() {
  const c = TD.chamado;
  if (!c) return;

  // Header
  document.getElementById("tdCondoNome").textContent = c.condominio_nome || "Chamado";
  document.getElementById("tdChamadoId").textContent = `Chamado ${c.id}`;
  const pill = document.getElementById("tdStatusPill");
  pill.textContent = ST_LABEL[c.status] || c.status;
  pill.className = `td-status-pill td-status-${c.status}`;

  const content = document.getElementById("tdContent");

  const endereco = enderecoLinhaCompleta(c);
  const priLabel = PRI_LABEL[c.prioridade] || c.prioridade;
  const catLabel = CAT_LABEL[c.categoria] || c.categoria || "—";

  // Timer só aparece se em atendimento e tem chegada_em
  const chegada = c.ordem_servico?.chegada_em;
  const timerHtml = (c.status === "em_atendimento" && chegada)
    ? `
      <div class="td-card">
        <div class="td-card-body">
          <div class="td-timer-box">
            <div class="td-timer-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
            </div>
            <div class="td-timer-meta">
              <div class="td-timer-label">Em atendimento há</div>
              <div class="td-timer-value" id="tdTimer">00:00</div>
            </div>
          </div>
          <div class="td-info-row">
            <span class="td-info-lbl">O.S.</span>
            <span class="td-info-val">${escapeHtml(c.ordem_servico.numero || "—")}</span>
          </div>
          <div class="td-info-row">
            <span class="td-info-lbl">Chegada</span>
            <span class="td-info-val">${formatarHoraCurta(chegada)}</span>
          </div>
        </div>
      </div>` : "";

  // WhatsApp messages (se houver)
  const msgsHtml = (c.mensagens && c.mensagens.length)
    ? `
      <div class="td-card">
        <div class="cardHead">
          <h2>
            <svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            Conversa WhatsApp
          </h2>
        </div>
        <div class="td-card-body">
          <div class="td-msg-list">
            ${c.mensagens.map(renderMsg).join("")}
          </div>
        </div>
      </div>` : "";

  // Reservatórios
  const resHtml = (c.reservatorios && c.reservatorios.length)
    ? `
      <div class="td-card">
        <div class="cardHead">
          <h2>
            <svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 21h18"/><rect x="5"  y="10" width="3" height="9"/><rect x="10" y="5"  width="3" height="14"/><rect x="15" y="13" width="3" height="6"/>
            </svg>
            Telemetria
          </h2>
        </div>
        <div class="td-card-body">
          <div class="td-res-list">
            ${c.reservatorios.map(renderRes).join("")}
          </div>
        </div>
      </div>` : "";

  // ⚠️ A ORDEM DA TELA MUDOU (26/11/2026): primeiro O PROBLEMA, depois quem
  // procurar e onde, depois o que já se sabe do prédio. Antes o endereço vinha
  // no topo e a descrição era o terceiro cartão, com rótulo "Descrição".
  const prazo = prazoDoChamado(c);
  const telefone = c.condominio_telefone || c.cliente_telefone || "";
  const contatoNome = c.condominio_responsavel || c.cliente_nome || "";
  const telFmt = telefone.replace(/\D+/g, "").replace(/^55(?=\d{10,11}$)/, "")
    .replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
  const aberto = c.criado_em
    ? new Date(c.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    : "";
  const uv = c.ultima_visita;
  const RES_TXT = { resolvido: "Resolvido", paliativo: "Paliativo", agravado: "Agravado" };
  const uvHtml = uv ? `
      <div class="td-uv">
        <div class="td-rot">Última visita aqui</div>
        <p><b>${escapeHtml(new Date(uv.finalizada_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }))}${uv.tecnico_nome ? `, ${escapeHtml(String(uv.tecnico_nome).split(/\s+/)[0])}` : ""}:</b>
          ${escapeHtml(uv.observacoes || (uv.tipos_servico || []).map((t) => (OS_TIPOS.find(([k]) => k === t) || [])[1] || t).join(", ") || uv.numero)}${uv.servico_realizado ? `. ${escapeHtml(RES_TXT[uv.servico_realizado] || uv.servico_realizado)}.` : ""}</p>
      </div>` : "";

  content.innerHTML = `
    <!-- O problema -->
    <div class="td-card td-problema">
      <div class="td-card-body">
        <h3 class="td-prob-tit">${escapeHtml(c.titulo || c.descricao || "Sem descrição")}</h3>
        ${(c.titulo && c.descricao && c.titulo !== c.descricao)
          ? `<p class="td-prob-desc">${escapeHtml(c.descricao)}</p>`
          : ""}
        <div class="td-pills">
          <span class="ch-prio ch-prio-${escapeHtml(c.prioridade)}">${escapeHtml(priLabel)}</span>
          ${chEmAberto(c.status) && prazo.txt ? `<span class="ch-prazo ${prazo.cls}">${escapeHtml(prazo.txt)}</span>` : ""}
          <span class="ch-cat-badge">${escapeHtml(catLabel)}</span>
          ${aberto ? `<span class="td-aberto-em">aberto em ${aberto}</span>` : ""}
        </div>
      </div>
    </div>

    ${timerHtml}

    <!-- Quem procurar e onde -->
    <div class="td-card td-contatos">
      <div class="td-card-body">
        <button type="button" class="td-contato" id="tdBtnLigar" ${telefone ? "" : "disabled"}>
          <span class="td-contato-ic">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          </span>
          <span class="td-contato-txt">
            <strong>${escapeHtml(contatoNome || (telefone ? "Telefone do prédio" : "Sem telefone cadastrado"))}</strong>
            <small>${escapeHtml(telefone ? telFmt : "Peça ao escritório o contato do prédio")}</small>
          </span>
          ${telefone ? `<span class="td-contato-acao">Ligar</span>` : ""}
        </button>
        <button type="button" class="td-contato" id="tdBtnMaps">
          <span class="td-contato-ic">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          </span>
          <span class="td-contato-txt">
            <strong>${escapeHtml(c.condominio_endereco || "Endereço não cadastrado")}</strong>
            <small>${escapeHtml([c.condominio_bairro, [c.condominio_cidade, c.condominio_uf].filter(Boolean).join("/")].filter(Boolean).join(" — "))}</small>
          </span>
          <span class="td-contato-acao">Maps</span>
        </button>
      </div>
    </div>

    <!-- O que já se sabe do prédio: a última visita e os equipamentos. O
         bloco de equipamentos é preenchido depois (_tdRenderEquipamentos). -->
    <div class="td-card td-predio" id="tdPredio" ${uv ? "" : "hidden"}>
      <div class="td-card-body">
        ${uvHtml}
        <div class="td-equip" id="tdEquip" hidden></div>
      </div>
    </div>

    ${resHtml}
    ${chEmAberto(c.status) ? tdRenderMensagensCard() : ""}
    ${msgsHtml}
  `;

  document.getElementById("tdSkel").hidden = true;
  content.hidden = false;

  // CTA: muda por status
  configurarCTA(c);

  // Timer (se em atendimento)
  pararTimerTec();
  if (c.status === "em_atendimento" && chegada) {
    iniciarTimerTec(chegada);
  }

  // Botões hero
  document.getElementById("tdBtnMaps")?.addEventListener("click", () => abrirMaps(c));
  document.getElementById("tdBtnLigar")?.addEventListener("click", () => ligarPara(c));

  // Thread de mensagens (Fase 7H — UI no técnico)
  if (chEmAberto(c.status)) tdBindMensagensForm();

  // Equipamentos já carregados (o render pode rodar de novo depois do "A
  // caminho"): redesenha o bloco sem esperar outra requisição.
  _tdRenderEquipamentos();
}

// Equipamentos do prédio no detalhe do chamado (26/11/2026). São as bombas
// etiquetadas do condomínio — o mesmo cadastro da seção "Bomba atendida" da O.S.
function _tdRenderEquipamentos() {
  const el = document.getElementById("tdEquip");
  const card = document.getElementById("tdPredio");
  if (!el || !card) return;
  const eqs = TD.equipamentos || [];
  if (!eqs.length) { el.hidden = true; card.hidden = !TD.chamado?.ultima_visita; return; }
  el.innerHTML = `
    <div class="td-rot">Equipamentos do prédio</div>
    <div class="td-equip-lista">${eqs.map((eq) =>
      `<span>${escapeHtml(_osNomeEquipamento(eq))}</span>`).join("")}</div>`;
  el.hidden = false;
  card.hidden = false;
}

// =====================================================================
// MENSAGENS — thread cliente ↔ técnico (Fase 7H, UI do técnico)
// Reusa as classes CSS .cli-msg-* já existentes (mesmo visual do app
// do cliente). IDs com prefixo `tdMsg` pra não conflitar com o card do
// cliente (eles nunca renderizam simultaneamente, mas mantém limpo).
// =====================================================================

let _tdEnviandoMsg = false;
let _tdFotoMsgPending = null; // data URL aguardando envio

function tdRenderMensagensCard() {
  if (TD.mensagens.length === 0) return "";
  const svgChat = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  return `
    <section class="card tec-card cli-msg-card">
      <div class="cardHead">
        <h2>${svgChat}Mensagens do cliente</h2>
        <span class="hint" id="tdMsgCount">${TD.mensagens.length} ${TD.mensagens.length === 1 ? "mensagem" : "mensagens"}</span>
      </div>
      <div class="cli-msg-list" id="tdMsgList">
        ${tdRenderMensagensList()}
      </div>
      <form id="tdMsgForm" class="cli-msg-composer" novalidate>
        <div class="cli-msg-preview" id="tdMsgPreview" hidden></div>
        <div class="cli-msg-input-row">
          <label class="cli-msg-photo-btn" for="tdMsgFoto" aria-label="Anexar foto">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            <input type="file" id="tdMsgFoto" accept="image/*" hidden>
          </label>
          <textarea class="input cli-msg-input" id="tdMsgTexto" rows="1" maxlength="2000"
            placeholder="Responder ao cliente…"></textarea>
          <button type="submit" class="cli-msg-send" id="tdMsgSend" aria-label="Enviar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>
        <div class="alert error" id="tdMsgAlert" hidden></div>
      </form>
    </section>`;
}

function tdRenderMensagensList() {
  if (TD.mensagens.length === 0) {
    return `<div class="cli-empty-section" style="padding:18px 16px">
      Nenhuma mensagem ainda. Use o campo abaixo para responder ao cliente.
    </div>`;
  }
  return TD.mensagens.map(tdRenderMensagemItem).join("");
}

function tdRenderMensagemItem(m) {
  // "Minha" = mensagem do técnico logado (autor_id bate com TC.user.id)
  const mine = m.autor_id && TC.user?.id === m.autor_id;
  const role = m.autor_role || (mine ? "tecnico" : "cliente");
  const lado = mine ? "is-mine" : "is-other";
  const nome = m.autor_nome || (role === "cliente" ? "Cliente" : role === "admin" ? "Atendimento" : "Você");
  const fotoHtml = m.foto_url
    ? `<a class="cli-msg-photo" href="${escapeHtml(_apiUrl(m.foto_url))}" target="_blank" rel="noopener">
         <img src="${escapeHtml(_apiUrl(m.foto_url))}" alt="foto" loading="lazy">
       </a>`
    : "";
  const textoHtml = m.texto ? `<div class="cli-msg-text">${escapeHtml(m.texto)}</div>` : "";
  return `
    <div class="cli-msg-item ${lado}" data-role="${escapeHtml(role)}">
      <div class="cli-msg-bubble">
        <div class="cli-msg-header">
          <span class="cli-msg-author">${escapeHtml(nome)}</span>
          <span class="cli-msg-time">${fmtDataCli(m.criado_em)}</span>
        </div>
        ${fotoHtml}
        ${textoHtml}
      </div>
    </div>`;
}

function tdBindMensagensForm() {
  const form = document.getElementById("tdMsgForm");
  if (!form) return;

  const inputFoto = document.getElementById("tdMsgFoto");
  inputFoto?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      _tdFotoMsgPending = await comprimirFoto(f, 1280, 0.78);
      _tdAtualizarPreviewFotoMsg();
    } catch (err) {
      console.error(err);
      alert("Não foi possível processar a imagem.");
    } finally {
      inputFoto.value = "";
    }
  });

  const ta = document.getElementById("tdMsgTexto");
  ta?.addEventListener("input", () => {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    tdEnviarMensagem();
  });
}

function _tdAtualizarPreviewFotoMsg() {
  const el = document.getElementById("tdMsgPreview");
  if (!el) return;
  if (!_tdFotoMsgPending) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <img src="${_tdFotoMsgPending}" alt="prévia">
    <button type="button" class="cli-msg-preview-x" id="tdMsgPreviewX" aria-label="Remover foto">×</button>`;
  document.getElementById("tdMsgPreviewX")?.addEventListener("click", () => {
    _tdFotoMsgPending = null;
    _tdAtualizarPreviewFotoMsg();
  });
}

async function tdEnviarMensagem() {
  if (_tdEnviandoMsg) return;
  const ta = document.getElementById("tdMsgTexto");
  const alertEl = document.getElementById("tdMsgAlert");
  const sendBtn = document.getElementById("tdMsgSend");
  const texto = (ta?.value || "").trim();

  hideAlert(alertEl);
  if (!texto && !_tdFotoMsgPending) {
    showAlert(alertEl, "Escreva algo ou anexe uma foto.", "error");
    return;
  }

  if (IS_DEMO) {
    TD.mensagens.push({
      id: Date.now(), texto: texto || null,
      foto_url: _tdFotoMsgPending || null,
      criado_em: new Date().toISOString(),
      autor_id: TC.user?.id, autor_nome: TC.user?.nome || "Você",
      autor_role: "tecnico",
    });
    ta.value = ""; ta.style.height = "auto";
    _tdFotoMsgPending = null; _tdAtualizarPreviewFotoMsg();
    _tdAtualizarMensagensList();
    return;
  }

  _tdEnviandoMsg = true;
  sendBtn.disabled = true;
  try {
    const novo = await api(`/chamados/meus/${TD.chamado.id}/mensagens`, {
      method: "POST",
      body: { texto: texto || null, foto_base64: _tdFotoMsgPending || null },
    });
    TD.mensagens.push(novo);
    ta.value = ""; ta.style.height = "auto";
    _tdFotoMsgPending = null; _tdAtualizarPreviewFotoMsg();
    _tdAtualizarMensagensList();
  } catch (err) {
    showAlert(alertEl, err.message, "error");
  } finally {
    _tdEnviandoMsg = false;
    sendBtn.disabled = false;
  }
}

function _tdAtualizarMensagensList() {
  const list = document.getElementById("tdMsgList");
  if (list) {
    list.innerHTML = tdRenderMensagensList();
    list.scrollTop = list.scrollHeight;
  }
  const count = document.getElementById("tdMsgCount");
  if (count) count.textContent =
    `${TD.mensagens.length} ${TD.mensagens.length === 1 ? "mensagem" : "mensagens"}`;
}

function configurarCTA(c) {
  const bar  = document.getElementById("tdCtaBar");
  const btn  = document.getElementById("tdCtaBtn");
  const lbl  = document.getElementById("tdCtaLabel");

  if (c.status === "fechado") {
    // O escritório pediu nova assinatura desta O.S. (088): é a única ação que
    // um chamado fechado ainda oferece. Ver `abrirRecolherAssinatura`.
    const osF = c.ordem_servico;
    // A O.S. devolvida para corrigir (115) vem antes da assinatura: as duas
    // podem estar pedidas ao mesmo tempo, e uma de cada vez cabe no botão.
    if (osF && osF.finalizada_em && osF.correcao_pedida_em) {
      bar.hidden = false;
      bar.style.display = "";
      document.getElementById("tdCtaBtnSec")?.remove();
      lbl.textContent = "Corrigir a O.S.";
      btn.className = "btn btnAccent btn-lg";
      btn.style = "";
      btn.disabled = false;
      btn.onclick = () => abrirCorrigirOS(c);
      return;
    }
    if (osF && osF.finalizada_em && osF.assinatura_refazer_em) {
      bar.hidden = false;
      bar.style.display = "";
      document.getElementById("tdCtaBtnSec")?.remove();
      lbl.textContent = "Recolher assinatura";
      btn.className = "btn btnAccent btn-lg";
      btn.style = "";
      btn.disabled = false;
      btn.onclick = () => abrirRecolherAssinatura(c);
      return;
    }
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  // A tela "O.S. finalizada!" esconde esta barra com `style.display = "none"`
  // inline e só restaura no clique de "Voltar pra minha lista". Saindo de lá por
  // qualquer outro caminho (gesto de voltar, bottom-nav), o inline sobrevive — e
  // como só existe UMA .td-cta-bar no index.html, reusada por todos os chamados,
  // o `hidden = false` acima não vence o display inline e NENHUM chamado voltava
  // a mostrar botão até reiniciar o app. Limpar aqui torna esta função a fonte
  // única da verdade, independente de como a tela anterior foi abandonada.
  bar.style.display = "";

  // Remove botão secundário anterior se existir
  const secExist = document.getElementById("tdCtaBtnSec");
  if (secExist) secExist.remove();

  // ⚠️ UM ATENDIMENTO POR VEZ (14/09/2026). O backend recusa com 409 desde esta
  // data; aqui o botão avisa ANTES do toque. Descobrir a regra por mensagem de
  // erro depois de tocar é pior de duas formas: parece falha do app, e quando o
  // sinal cai o toque nem chega a receber o 409 — o técnico ficaria olhando um
  // botão que não faz nada.
  //
  // A premissa: finalizar a O.S. pede assinatura de quem recebeu, colhida no
  // local. Enquanto ele está `em_atendimento`, ele está DENTRO do outro prédio.
  //
  // A lista dele já está em memória, então a checagem não custa requisição —
  // e no subsolo, sem sinal, é a única que existe.
  // ⚠️ O COMPROMISSO COMEÇA AO SAIR, NÃO AO CHEGAR (corrigido no mesmo 14/09).
  // A primeira versão olhava só `em_atendimento`, e "A caminho" não muda o
  // status do chamado — dava para sair para dois prédios ao mesmo tempo, que é
  // exatamente o que a regra existe para impedir.
  const ocupadoEm = (TC.chamados || []).find(
    (x) => x && x.id !== c.id &&
      (x.status === "em_atendimento" ||
       (x.status === "aberto" && x.tecnico_a_caminho_em))
  );

  if (c.status === "aberto" && ocupadoEm) {
    // ⚠️ O texto vai no `lbl`, NUNCA em `btn.textContent`: o label é um <span>
    // DENTRO do botão, e o botão é um só no index.html, reusado por todos os
    // chamados. Escrever no botão apagaria o span para sempre — o mesmo tipo de
    // estado residual que o `bar.style.display` acima existe para limpar.
    //
    // O nome do prédio, não o número do chamado: é assim que ele sabe onde está.
    const onde = ocupadoEm.condominio_nome || ocupadoEm.nome || "outro chamado";
    // O verbo segue o estado: "termine o atendimento" para quem já está dentro
    // do prédio, "você já está a caminho" para quem só saiu — mandar procurar
    // uma O.S. que ainda não existe confundiria mais do que travar.
    lbl.textContent = ocupadoEm.status === "em_atendimento"
      ? "Termine o atendimento em " + onde
      : "Você já está a caminho de " + onde;
    btn.className = "btn btn-lg";
    btn.style = "";
    btn.disabled = true;
    btn.onclick = null;
    return;
  }
  btn.disabled = false;

  if (c.status === "aberto") {
    if (!c.tecnico_a_caminho_em) {
      // Fase 1: ainda não saiu → "A caminho"
      //
      // ⚠️ Era estilo INLINE (azul a 20%, borda e cor), e inline vence
      // qualquer folha — o botão ficava fora do sistema visual e não havia
      // como tematizá-lo. Virou a classe `.btn-caminho` em 01/09/2026, com o
      // mesmo papel: esta fase pesa MENOS que a seguinte ("Iniciar
      // atendimento", que é a amarela). Duas fases, dois pesos — só que agora
      // o peso mora no CSS.
      lbl.textContent = "Estou a caminho";
      btn.className = "btn btn-lg btn-caminho";
      btn.style = "";
      btn.onclick = () => registrarACaminho(c.id);
    } else {
      // Fase 2: a caminho → iniciar atendimento (registra chegada automaticamente)
      lbl.textContent = "Cheguei, iniciar atendimento";
      btn.className = "btn btnAccent btn-lg";
      btn.style = "";
      btn.onclick = () => iniciarAtendimento(c.id);
    }
  } else if (c.status === "em_atendimento") {
    lbl.textContent = "Preencher a O.S.";
    btn.className = "btn btnAccent btn-lg";
    btn.style = "";
    btn.onclick = () => abrirFormularioOS(c.id, c.ordem_servico?.id);
  }

  // Devolver: só aparece depois que o técnico ACEITOU (saiu para o prédio ou já
  // está em atendimento). Antes disso não há o que devolver — o chamado ainda
  // está na fila. É botão secundário de propósito: é a saída, não o caminho.
  //
  // ⚠️ O `status` entra na conta, não só o carimbo. `cancelado` chega aqui com
  // a barra visível (só `fechado` sai no return lá em cima) e pode ter
  // `tecnico_a_caminho_em` de antes do cancelamento — o botão apareceria para
  // dar 409.
  const podeDevolver = (c.status === "aberto" && c.tecnico_a_caminho_em)
                    || c.status === "em_atendimento";
  if (podeDevolver) {
    const sec = document.createElement("button");
    sec.id = "tdCtaBtnSec";
    sec.className = "btn btn-devolver";
    sec.type = "button";
    sec.textContent = "Devolver para a fila";
    sec.onclick = () => abrirSheetDevolver(c);
    bar.appendChild(sec);
  }
}

// Devolver o chamado para a fila (11/09/2026).
//
// O motivo é obrigatório no backend (mínimo 5 caracteres) e vai para o
// histórico do chamado no painel do admin. Ele NÃO chega ao cliente — isto é
// rodízio interno de equipe, não o cancelamento (aquele conta o porquê ao
// cliente de propósito).
function abrirSheetDevolver(c) {
  const existing = document.getElementById("tdDevolverSheet");
  if (existing) { existing.remove(); return; }

  // Em atendimento significa que a O.S. rascunho já existe e vai ser apagada.
  // O técnico precisa saber disso ANTES de confirmar — foto tirada no subsolo
  // sem sinal nenhum é trabalho que não volta.
  const avisoOs = c.status === "em_atendimento"
    ? '<div class="td-dev-aviso">A Ordem de Serviço iniciada será descartada: fotos, peças e o que você já preencheu se perdem.</div>'
    : "";

  const sheet = document.createElement("div");
  sheet.id = "tdDevolverSheet";
  sheet.className = "os-foto-src-sheet";
  sheet.innerHTML = `
    <div class="os-foto-src-backdrop"></div>
    <div class="os-foto-src-body td-dev-body">
      <div class="td-dev-titulo">Devolver para a fila</div>
      <div class="td-dev-sub">O chamado volta para a fila e sai da sua lista. Quem vai atender depois é decisão do escritório.</div>
      ${avisoOs}
      <textarea class="input td-dev-motivo" id="tdDevMotivo" rows="3" maxlength="500"
        placeholder="Por que você não consegue concluir? (obrigatório)"></textarea>
      <div class="alert error" id="tdDevAlert" hidden></div>
      <button type="button" class="btn btn-lg btn-devolver-confirm" id="tdDevConfirm">Devolver chamado</button>
      <button type="button" class="btn btn-lg" id="tdDevCancel">Voltar</button>
    </div>`;
  document.body.appendChild(sheet);

  const fechar = () => sheet.remove();
  sheet.querySelector(".os-foto-src-backdrop").addEventListener("click", fechar);
  document.getElementById("tdDevCancel").addEventListener("click", fechar);
  document.getElementById("tdDevMotivo").focus();
  document.getElementById("tdDevConfirm").addEventListener("click", () => devolverChamado(c.id));
}

async function devolverChamado(id) {
  const btn = document.getElementById("tdDevConfirm");
  const alertEl = document.getElementById("tdDevAlert");
  const motivo = (document.getElementById("tdDevMotivo")?.value || "").trim();

  hideAlert(alertEl);
  if (motivo.length < 5) {
    showAlert(alertEl, "Escreva o motivo (pelo menos 5 caracteres).", "error");
    return;
  }

  setBtnLoading(btn, true);
  try {
    if (!IS_DEMO) await api(`/chamados/${id}/devolver`, { method: "POST", body: { motivo } });

    // O chamado deixou de ser dele: para o GPS daquele atendimento, fecha a
    // ficha e volta pra lista, que recarrega sem ele.
    gpsStop();
    pararTimerTec();
    document.getElementById("tdDevolverSheet")?.remove();
    TD.chamado = null;
    showScreen("tecnico-chamados");
    if (!IS_DEMO) {
      carregarMeusChamados(true);
    } else {
      TC.chamados = TC.chamados.filter((x) => x.id !== id);
      renderTecnicoChamados();
    }
  } catch (err) {
    showAlert(alertEl, err.message, "error");
    setBtnLoading(btn, false);
  }
}

async function registrarACaminho(id) {
  const btn = document.getElementById("tdCtaBtn");
  setBtnLoading(btn, true, "Avisando o escritório…");
  try {
    if (!IS_DEMO) await api(`/chamados/${id}/a-caminho`, { method: "POST" });
    TD.chamado.tecnico_a_caminho_em = new Date().toISOString();
    renderDetalhe();
  } catch (err) {
    showAlert(document.getElementById("tdAlert"), err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

async function registrarChegou(id) {
  const btn = document.getElementById("tdCtaBtn");
  setBtnLoading(btn, true);
  try {
    if (!IS_DEMO) await api(`/chamados/${id}/chegou`, { method: "POST" });
    TD.chamado.tecnico_chegou_em    = new Date().toISOString();
    TD.chamado.tecnico_a_caminho_em = TD.chamado.tecnico_a_caminho_em || new Date().toISOString();
    renderDetalhe();
  } catch (err) {
    showAlert(document.getElementById("tdAlert"), err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

async function iniciarAtendimento(id) {
  const btn = document.getElementById("tdCtaBtn");
  // Pode levar até 15 s esperando o GPS: o botão diz o que está acontecendo.
  setBtnLoading(btn, true, "Pegando a localização…");
  hideAlert(document.getElementById("tdAlert"));

  try {
    // ⚠️ SEM GPS O ATENDIMENTO COMEÇA ASSIM MESMO (11/09/2026).
    //
    // Até aqui, ficar sem coordenada era erro fatal: o `reject` abaixo subia
    // como alerta vermelho e o técnico não conseguia iniciar NADA. Isso
    // acontecia justamente no subsolo e na casa de máquinas — o lugar onde ele
    // trabalha. Todo o resto do app já trata falta de sinal como normal (a
    // fila offline, a O.S. que não pode evaporar, a chegada de SLA enviada com
    // `.catch`); só este ponto ainda tratava como impedimento.
    //
    // Agora `geo` pode ser `null`, e o backend grava `chegada_lat/lng` NULL.
    // A ausência aparece como "sem GPS" na ficha da O.S. do admin: vira
    // informação para quem precisa saber, em vez de porta trancada.
    //
    // A ordem de tentativa continua a mesma — posição fresca, leitura na hora,
    // cache velho — só o fim da fila mudou de `reject` para `null`.
    const geo = await (async () => {
      if (GPS.last && (Date.now() - GPS.last.ts) < 60000) {
        return { lat: GPS.last.lat, lng: GPS.last.lng, precisao_m: GPS.last.precisao_m };
      }
      if (!navigator.geolocation) return null;
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            precisao_m: pos.coords.accuracy,
          }),
          (err) => {
            // Timeout ou sinal fraco: aceita posição em cache se existir, mesmo
            // velha; sem nem isso, segue sem coordenada.
            if (GPS.last) {
              resolve({ lat: GPS.last.lat, lng: GPS.last.lng, precisao_m: GPS.last.precisao_m });
            } else {
              console.warn("[gps] iniciando atendimento sem coordenada:", err.message);
              resolve(null);
            }
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
        );
      });
    })();

    const lblIni = btn?.querySelector(".btn-label");
    if (lblIni) { lblIni.textContent = "Abrindo a O.S.…"; btn.dataset.carregando = lblIni.textContent; }

    // Registra chegada para SLA se ainda não foi registrada
    if (!TD.chamado.tecnico_chegou_em && !IS_DEMO) {
      await api(`/chamados/${id}/chegou`, { method: "POST" }).catch(() => {});
      TD.chamado.tecnico_chegou_em = new Date().toISOString();
    }

    if (IS_DEMO) {
      // Modo demo: simula a resposta do servidor
      TD.chamado.status = "em_atendimento";
      TD.chamado.tecnico_chegou_em = TD.chamado.tecnico_chegou_em || new Date().toISOString();
      TD.chamado.ordem_servico = {
        id: 999, numero: "OS-2026-DEMO",
        chegada_em: new Date().toISOString(),
        chegada_lat: geo?.lat ?? null, chegada_lng: geo?.lng ?? null,
      };
      const c = TC.chamados.find((x) => x.id === id);
      if (c) c.status = "em_atendimento";
    } else {
      // `{}` e não `geo` direto: sem coordenada o corpo vira objeto vazio, que
      // é o que o backend lê como "sem GPS". Mandar `null` faria o `api()`
      // pular o Content-Type e o Express entregar `req.body` indefinido — o
      // mesmo resultado por acidente, e não por contrato.
      const r = await api(`/chamados/${id}/iniciar-atendimento`, {
        method: "POST",
        body: geo || {},
      });
      TD.chamado.status = "em_atendimento";
      TD.chamado.ordem_servico = r.ordem_servico;

      // ⚠️ GUARDA A O.S. AGORA, NESTE INSTANTE. Ela ACABOU de nascer: a
      // pré-carga que roda ao carregar a lista é anterior a este POST e viu o
      // chamado sem O.S. nenhuma, então não guardou nada.
      //
      // É exatamente aqui que o técnico ainda tem sinal — ele está na portaria
      // e vai descer. Sem estas três linhas, tocar em "Preencher Ordem de
      // Serviço" no subsolo dá "Failed to fetch", que foi o que o Pedro viu em
      // 01/09/2026. Segurar o botão por mais um instante é barato perto disso.
      if (r.ordem_servico?.id) {
        await apiComCache(`/ordens-servico/${r.ordem_servico.id}`).catch(() => {});
        await apiComCache(`/chamados/meus/${id}`).catch(() => {});
        if (TD.chamado.condominio_id) {
          await apiComCache(
            `/equipamentos?condominio_id=${encodeURIComponent(TD.chamado.condominio_id)}`
          ).catch(() => {});
        }
      }
    }

    gpsStart(id);
    renderDetalhe();
  } catch (err) {
    showAlert(document.getElementById("tdAlert"), err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

function abrirMaps(c) {
  if (c.condominio_lat && c.condominio_lng) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${c.condominio_lat},${c.condominio_lng}`;
    window.open(url, "_blank");
  } else {
    const q = encodeURIComponent(enderecoLinhaCompleta(c));
    window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, "_blank");
  }
}

function ligarPara(c) {
  const tel = (c.condominio_telefone || c.cliente_telefone || "").replace(/\D+/g, "");
  if (!tel) return;
  window.location.href = `tel:${tel}`;
}

function enderecoLinhaCompleta(c) {
  const parts = [
    c.condominio_endereco,
    c.condominio_bairro,
    [c.condominio_cidade, c.condominio_uf].filter(Boolean).join("/"),
  ].map((s) => (s || "").trim()).filter(Boolean);
  if (parts.length === 0) return "Endereço não cadastrado";
  return parts.join(" — ");
}

function renderRes(r) {
  const nivelClass = r.offline ? "lv-unknown" : ({
    alto: "lv-alto", medio: "lv-medio", baixo: "lv-baixo", muito_baixo: "lv-muito-baixo"
  }[r.ultima_nivel] || "lv-medio");

  const pct = r.ultima_nivel_pct != null ? Number(r.ultima_nivel_pct) : 0;
  const pctTxt = r.offline ? "OFFLINE" :
    (r.ultima_nivel_pct != null ? `${pct}%` : "—");

  const bombaCls = r.ultima_bomba_ligada === true ? "td-res-bomba-on"
                 : r.ultima_bomba_ligada === false ? "td-res-bomba-off"
                 : "td-res-bomba-uk";
  const bombaTxt = r.ultima_bomba_ligada === true ? "BOMBA LIGADA"
                 : r.ultima_bomba_ligada === false ? "BOMBA DESLIGADA"
                 : "BOMBA —";

  return `
    <div class="td-res">
      <div class="td-res-head">
        <span>${escapeHtml(r.nome || `R-${r.id}`)}</span>
        <span class="td-res-tipo">${escapeHtml(r.tipo || "—")}</span>
      </div>
      <span class="td-res-bomba ${bombaCls}">${bombaTxt}</span>
      <div class="td-res-bar">
        <div class="td-res-bar-fill ${nivelClass}" style="width:${r.offline ? 0 : pct}%"></div>
      </div>
      <div class="td-res-foot">
        <span class="td-res-pct ${r.offline ? "is-offline" : ""}">${pctTxt}</span>
        <span>${r.ultima_criado_em ? `há ${tempoAbertoLabel(r.ultima_criado_em)}` : "sem leitura"}</span>
      </div>
    </div>`;
}

function renderMsg(m) {
  const cls = m.direcao === "entrada" ? "td-msg-in" : "td-msg-out";
  return `
    <div class="td-msg ${cls}">
      <span>${escapeHtml(m.conteudo || "")}</span>
      <span class="td-msg-time">${formatarHoraCurta(m.criado_em)}</span>
    </div>`;
}

function formatarHoraCurta(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function iniciarTimerTec(chegadaIso) {
  const chegadaMs = new Date(chegadaIso).getTime();
  const el = document.getElementById("tdTimer");
  if (!el) return;

  const tick = () => {
    const diff = Math.max(0, Date.now() - chegadaMs);
    const totalSec = Math.floor(diff / 1000);
    const hh = Math.floor(totalSec / 3600);
    const mm = Math.floor((totalSec % 3600) / 60);
    const ss = totalSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    el.textContent = hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
  };
  tick();
  TD.timer = setInterval(tick, 1000);
}

function pararTimerTec() {
  if (TD.timer) { clearInterval(TD.timer); TD.timer = null; }
}

// Botão voltar
document.getElementById("tdBack").addEventListener("click", () => {
  pararTimerTec();
  TD.chamado = null;
  showScreen("tecnico-chamados");
  // recarrega a lista (status pode ter mudado)
  if (!IS_DEMO) carregarMeusChamados(true);
  else renderTecnicoChamados();
});

// ============== GPS TRACKING (Fase 7F) ==============
// Liga `watchPosition` assim que o técnico faz login e mantém rodando
// até o logout — o admin precisa enxergar o técnico no mapa o tempo
// todo (não só durante atendimento) pra decidir designação por
// proximidade. `chamadoId` é opcional, só registrado pra contexto.
// No web, watchPosition pausa quando a tela apaga / app vai pra
// background — quando empacotar com Capacitor, troca pelo plugin
// `@capacitor-community/background-geolocation` mantendo essa API.
// Janela de operação: o GPS só envia pings entre 08:00 e 18:00 (horário
// local do dispositivo). Fora desse intervalo o watchPosition fica
// desligado (poupa bateria + privacidade do técnico). Um timer de 60s
// reavalia a janela e religa/desliga sem precisar de logout.
// Valores padrão; o boot sobrescreve com o que vier de GET /tecnicos/config
// (chaves gps.expediente_inicio / gps.expediente_fim). 0 e 24 desligam a
// janela — é como o ambiente de teste roda, pra não depender do relógio.
let GPS_HORA_INI = 8;
let GPS_HORA_FIM = 18;

const GPS = {
  watchId: null,
  bgWatcherId: null,      // ID do watcher do plugin background-geolocation (APK nativo)
  pingTimer: null,
  last: null,             // { lat, lng, precisao_m, ts }
  lastSentTs: 0,
  active: false,          // watchPosition realmente rodando
  scheduled: false,       // técnico está logado e quer rastreio (mas pode estar fora do horário)
  horarioTimer: null,     // setInterval que reavalia a janela 8h–18h
  chamadoId: null,
  lastError: null,        // code do PositionError ou "no_api" / "no_secure_context" / "sem_permissao_bg"
  battery: null,          // BatteryManager cacheado
  PING_MS: 60 * 1000,
};

function gpsAtivo() { return GPS.active; }

function gpsDentroDoHorario() {
  const h = new Date().getHours();
  return h >= GPS_HORA_INI && h < GPS_HORA_FIM;
}

function gpsStart(chamadoId = null) {
  if (IS_DEMO) return; // demo não rastreia

  GPS.scheduled = true;
  GPS.chamadoId = chamadoId;

  // Liga o timer que policia a janela 8h–18h (idempotente)
  if (!GPS.horarioTimer) {
    GPS.horarioTimer = setInterval(_gpsAplicarJanela, 60 * 1000);
  }
  _gpsAplicarJanela();
}

function gpsStop() {
  GPS.scheduled = false;
  GPS.chamadoId = null;
  if (GPS.horarioTimer) clearInterval(GPS.horarioTimer);
  GPS.horarioTimer = null;
  _gpsFecharWatch();
  GPS.lastError = null;
  gpsRenderChip();
  gpsRenderAviso();
  // Avisa o servidor para remover o marcador do mapa imediatamente.
  // Fire-and-forget: logout não deve esperar resposta de rede.
  api("/tecnicos/localizacao", { method: "DELETE" }).catch(() => {});
}

// Avalia a janela de operação e abre/fecha o watchPosition conforme.
// Idempotente — chamado tanto no gpsStart inicial quanto pelo horarioTimer.
function _gpsAplicarJanela() {
  if (!GPS.scheduled) return;
  const dentro = gpsDentroDoHorario();
  if (dentro && !GPS.active) {
    _gpsAbrirWatch();
  } else if (!dentro && GPS.active) {
    _gpsFecharWatch();
  }
  gpsRenderChip();
}

async function _gpsAbrirWatch() {
  // Geolocation só funciona em https/localhost. Em produção sem TLS o navegador
  // bloqueia silenciosamente — avisa o usuário.
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    GPS.lastError = "no_secure_context";
    gpsRenderAviso();
    return;
  }

  // No APK nativo usa NativeGpsTracker: ForegroundService Java que coleta GPS
  // E faz o HTTP POST diretamente, sem depender do WebView (que o Android
  // pausa com a tela apagada). O BgGeo abaixo é fallback se o plugin nativo
  // não estiver disponível (APK antigo). watchPosition é fallback final (browser).
  const NativeGps = window.Capacitor?.isNativePlatform?.() &&
    window.Capacitor?.Plugins?.NativeGpsTracker;
  if (NativeGps) {
    // Verifica permissão ANTES de chamar o plugin — no Android 14 chamar
    // NativeGps.start() sem permissão lança SecurityException na camada Java
    // e derruba o app (não é capturado pelo .catch() do JS).
    try {
      const perm = await navigator.permissions?.query({ name: "geolocation" });
      if (perm?.state === "denied") {
        GPS.active = false;
        GPS.lastError = 1; // PERMISSION_DENIED — gpsRenderAviso já trata com msg + botão
        gpsRenderAviso();
        return;
      }
    } catch (_) { /* navigator.permissions indisponível — tenta mesmo assim */ }

    GPS.active = true;
    GPS.lastError = null;
    gpsRenderChip();
    NativeGps.start({
      endpoint: API_BASE + "/tecnicos/localizacao",
      token: Storage.getToken(),
      intervalMs: GPS.PING_MS,
      // O serviço nativo precisa da janela pra se policiar sozinho: o timer
      // daqui só roda com a WebView acordada, e ela dorme com o app em
      // background (era assim que o GPS varava a noite).
      expedienteInicio: GPS_HORA_INI,
      expedienteFim: GPS_HORA_FIM,
      notificationTitle: "GPS ativo",
      notificationMessage: "General Bombas está monitorando sua localização.",
    }).catch((e) => {
      console.warn("[gps] NativeGpsTracker.start falhou:", e);
      GPS.active = false;
      gpsRenderChip();
    });
    // Escuta eventos de localização para manter a UI sincronizada quando
    // o app está em primeiro plano. O envio HTTP é feito pelo Java.
    NativeGps.addListener("locationUpdate", (loc) => {
      if (!loc) return;
      // Posição chegando prova que o serviço voltou a coletar — reabilita o
      // chip caso um gpsError anterior o tenha desligado (o técnico pode ter
      // corrigido a permissão com o app aberto).
      GPS.active = true;
      const acc = loc.accuracy;
      if (acc > 15000) { GPS.lastError = "low_accuracy"; gpsRenderAviso(); return; }
      GPS.lastError = null;
      const anterior = GPS.last;
      const maisRecente = !anterior || (Date.now() - anterior.ts) > 90000;
      const maisExata   = !anterior || acc < anterior.precisao_m;
      if (maisRecente || maisExata) {
        GPS.last = { lat: loc.lat, lng: loc.lng, precisao_m: acc, ts: Date.now() };
        TC.geo = { lat: loc.lat, lng: loc.lng, capturada_em: GPS.last.ts };
      } else if (GPS.last) {
        GPS.last = { ...GPS.last, ts: Date.now() };
        if (TC.geo) TC.geo = { ...TC.geo, capturada_em: GPS.last.ts };
      }
      GPS.lastSentTs = Date.now(); // evita que o pingTimer mande duplicata via JS
      gpsRenderAviso();
    });
    // Falha vinda do serviço Java. O pre-check de permissão acima consulta
    // `navigator.permissions`, que só enxerga a permissão de primeiro plano —
    // com "só ao usar o app" ele responde "granted" e deixa passar, mas o
    // serviço não consegue coletar quando o Android o recria em background.
    // Sem este listener a UI ficava dizendo "GPS ativo" com zero coleta.
    NativeGps.addListener("gpsError", (e) => {
      GPS.active = false;
      GPS.lastError = e?.code === "sem_permissao" ? "sem_permissao_bg" : (e?.code || 2);
      console.warn("[gps] serviço nativo reportou falha:", e?.code, e?.message);
      gpsRenderChip();
      gpsRenderAviso();
    });
    // pingTimer mantido para o foreground-resume handler (visibilitychange)
    // mas com guarda: só envia se o nativo não atualizou recentemente.
    GPS.pingTimer = setInterval(() => {
      if (gpsAtivo() && GPS.last && (Date.now() - GPS.lastSentTs) >= GPS.PING_MS) gpsEnviar();
    }, GPS.PING_MS);
    return;
  }

  const BgGeo = window.Capacitor?.isNativePlatform?.() &&
    window.Capacitor?.Plugins?.BackgroundGeolocation;
  if (BgGeo) {
    GPS.active = true;
    GPS.lastError = null;
    gpsRenderChip();
    BgGeo.addWatcher(
      {
        backgroundMessage: "General Bombas está monitorando sua localização.",
        backgroundTitle: "GPS ativo",
        requestPermissions: true,
        stale: false,
      },
      (location, error) => {
        if (error) {
          GPS.lastError = error.code || 2;
          gpsRenderAviso();
          return;
        }
        if (!location) return;
        const acc = location.accuracy;
        if (acc > 15000) {
          GPS.lastError = "low_accuracy";
          gpsRenderAviso();
          return;
        }
        GPS.lastError = null;
        const anterior = GPS.last;
        const maisRecente = !anterior || (Date.now() - anterior.ts) > 90000;
        const maisExata   = !anterior || acc < anterior.precisao_m;
        if (maisRecente || maisExata) {
          GPS.last = {
            lat: location.latitude,
            lng: location.longitude,
            precisao_m: acc,
            ts: location.time || Date.now(),
          };
          TC.geo = { lat: GPS.last.lat, lng: GPS.last.lng, capturada_em: GPS.last.ts };
        } else if (GPS.last) {
          GPS.last = { ...GPS.last, ts: Date.now() };
          if (TC.geo) TC.geo = { ...TC.geo, capturada_em: GPS.last.ts };
        }
        gpsRenderAviso();
        if (Date.now() - GPS.lastSentTs >= GPS.PING_MS) gpsEnviar();
      }
    ).then((id) => {
      GPS.bgWatcherId = id;
    }).catch((e) => {
      console.warn("[gps] plugin background indisponível, usando watchPosition:", e);
      GPS.active = false;
      GPS.bgWatcherId = null;
      if (GPS.pingTimer) { clearInterval(GPS.pingTimer); GPS.pingTimer = null; }
    });
    GPS.pingTimer = setInterval(() => {
      if (gpsAtivo() && GPS.last) gpsEnviar();
    }, GPS.PING_MS);
    return;
  }

  if (!navigator.geolocation) {
    GPS.lastError = "no_api";
    gpsRenderAviso();
    console.warn("[gps] geolocation indisponível");
    return;
  }

  GPS.active = true;
  GPS.lastError = null;
  gpsRenderChip();

  // Tenta abrir o BatteryManager (não suportado em iOS Safari — null-safe abaixo).
  if (!GPS.battery && navigator.getBattery) {
    navigator.getBattery().then((bm) => { GPS.battery = bm; }).catch(() => {});
  }

  GPS.watchId = navigator.geolocation.watchPosition(
    (pos) => {
      GPS.lastError = null;
      const acc = pos.coords.accuracy;
      // Descarta geolocalização por IP puro (>15 km) — imprecisa demais pro mapa.
      if (acc > 15000) {
        console.warn("[gps] descartado (IP-based):", Math.round(acc), "m");
        GPS.lastError = "low_accuracy";
        gpsRenderAviso();
        return;
      }
      GPS.lastError = null;
      // Só atualiza lat/lng se a nova posição for melhor OU a anterior tiver
      // mais de 90 s (evita sumir em área sem GPS).
      const anterior = GPS.last;
      const maisRecente = !anterior || (Date.now() - anterior.ts) > 90000;
      const maisExata   = !anterior || acc < anterior.precisao_m;
      if (maisRecente || maisExata) {
        GPS.last = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          precisao_m: acc,
          ts: Date.now(),
        };
        TC.geo = { lat: GPS.last.lat, lng: GPS.last.lng, capturada_em: GPS.last.ts };
      } else if (GPS.last) {
        // Posição não melhorou, mas GPS está vivo — atualiza ts para evitar pin cinza
        GPS.last = { ...GPS.last, ts: Date.now() };
        if (TC.geo) TC.geo = { ...TC.geo, capturada_em: GPS.last.ts };
      }
      gpsRenderAviso();
      const agora = Date.now();
      if (agora - GPS.lastSentTs >= GPS.PING_MS) gpsEnviar();
    },
    (err) => {
      // err.code: 1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT
      GPS.lastError = err.code;
      console.warn("[gps] watch error:", err.code, err.message);
      gpsRenderAviso();
    },
    { enableHighAccuracy: true, maximumAge: 30000, timeout: 30000 }
  );
  // Fallback: garante envio a cada PING_MS mesmo se watchPosition demorar
  GPS.pingTimer = setInterval(() => {
    if (gpsAtivo() && GPS.last) gpsEnviar();
  }, GPS.PING_MS);
}

function _gpsFecharWatch() {
  const NativeGps = window.Capacitor?.isNativePlatform?.() &&
    window.Capacitor?.Plugins?.NativeGpsTracker;
  if (NativeGps) {
    NativeGps.stop().catch(() => {});
    NativeGps.removeAllListeners().catch(() => {});
  }
  const BgGeo = window.Capacitor?.isNativePlatform?.() &&
    window.Capacitor?.Plugins?.BackgroundGeolocation;
  if (BgGeo && GPS.bgWatcherId != null) {
    BgGeo.removeWatcher({ id: GPS.bgWatcherId }).catch(() => {});
    GPS.bgWatcherId = null;
  } else if (!NativeGps && GPS.watchId != null && navigator.geolocation) {
    navigator.geolocation.clearWatch(GPS.watchId);
  }
  if (GPS.pingTimer) clearInterval(GPS.pingTimer);
  GPS.watchId = null;
  GPS.pingTimer = null;
  GPS.active = false;
  GPS.last = null;
  GPS.lastSentTs = 0;
}

async function gpsEnviar() {
  if (!gpsAtivo() || !GPS.last) return;
  GPS.lastSentTs = Date.now();
  const batPct = (GPS.battery && Number.isFinite(GPS.battery.level))
    ? Math.round(GPS.battery.level * 100)
    : null;
  try {
    await api("/tecnicos/localizacao", {
      method: "POST",
      body: {
        lat: GPS.last.lat,
        lng: GPS.last.lng,
        precisao_m: GPS.last.precisao_m,
        bateria_pct: batPct,
        capturada_em: new Date(GPS.last.ts).toISOString(),
      },
    });
  } catch (err) {
    // Silencioso — falha de ping não atrapalha o atendimento.
    console.warn("[gps] ping falhou:", err.message);
  }
}

// Quando o app volta ao primeiro plano (técnico pega o celular), força ping
// imediato para corrigir o pin cinza causado pela suspensão do JS em background.
(function _gpsSetupForegroundResume() {
  // Visibilidade do documento (funciona no WebView e no browser)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (!GPS.scheduled || !GPS.last) return;
    GPS.last = { ...GPS.last, ts: Date.now() };
    if (TC.geo) TC.geo = { ...TC.geo, capturada_em: GPS.last.ts };
    GPS.lastSentTs = 0; // força envio imediato
    gpsEnviar();
  });
  // Capacitor App plugin — mais confiável que visibilitychange no APK nativo
  const CapApp = window.Capacitor?.Plugins?.App;
  if (CapApp) {
    CapApp.addListener("appStateChange", (state) => {
      if (!state?.isActive) return;
      if (!GPS.scheduled || !GPS.last) return;
      GPS.last = { ...GPS.last, ts: Date.now() };
      if (TC.geo) TC.geo = { ...TC.geo, capturada_em: GPS.last.ts };
      GPS.lastSentTs = 0;
      gpsEnviar();
    });
  }
})();

// Estado do GPS na linha de status do cabeçalho. Era um chip flutuante
// (position:fixed) que pousava por cima dos KPIs e ainda repetia o que o
// rodapé do card já dizia — agora é um lugar só.
// ⚠️ UM ESTADO DE LOCALIZAÇÃO SÓ (26/11/2026). Com a permissão negada o app
// dizia quatro coisas ao mesmo tempo: a faixa "permissão negada", o cabeçalho
// "GPS ATIVO" (o `watch` abre mesmo sem permissão, então `GPS.active` era
// true), a lista "sem GPS" e a Conta "Ativo — enviando posição". O técnico não
// tinha em qual acreditar. Cabeçalho, Conta e faixa leem daqui.
//
// O ERRO VEM ANTES DO "ATIVO": `GPS.active` só diz que o rastreio foi pedido,
// não que alguma posição chegou.
function gpsEstado() {
  const hh = (h) => `${h}h`;
  if (IS_DEMO) return { texto: "Desligada no modo demo", cls: "is-off" };
  if (!GPS.scheduled) return { texto: "Localização…", cls: "is-off" };
  const e = GPS.lastError;
  if (e === 1 || e === "no_secure_context") {
    return { texto: "Localização desligada", cls: "is-bad" };
  }
  if (e === "sem_permissao_bg") {
    return { texto: "Localização só com o app aberto", cls: "is-warn" };
  }
  if (!gpsDentroDoHorario()) {
    return { texto: `Fora do expediente (${hh(GPS_HORA_INI)}–${hh(GPS_HORA_FIM)})`, cls: "is-off" };
  }
  if (e === 2 || e === 3) return { texto: "Sem sinal de GPS", cls: "is-warn" };
  if (e === "low_accuracy") return { texto: "Sinal de GPS fraco", cls: "is-warn" };
  if (GPS.active) {
    // A idade da posição é o que importa quando o rastreio trava sem erro.
    const idade = TC.geo ? Math.floor((Date.now() - TC.geo.capturada_em) / 60000) : null;
    return {
      texto: (idade && idade >= 1) ? `Localização ligada · há ${idade} min` : "Localização ligada",
      cls: (idade && idade >= 10) ? "is-warn" : "is-on",
    };
  }
  return { texto: "Procurando localização…", cls: "is-off" };
}

function gpsRenderChip() {
  const el = document.getElementById("tcHdrGps");
  if (!el) return;
  const st = gpsEstado();
  el.textContent = st.texto;
  el.className = `tec-hdr-gps ${st.cls}`;
  // A Conta mostra o mesmo, se estiver aberta.
  const conta = document.getElementById("tecContaGpsStatus");
  if (conta) conta.textContent = gpsEstadoCurto();
}

// Na Conta a linha já se chama "Localização": "Localização desligada" ali
// viraria "Localização: Localização desligada".
function gpsEstadoCurto() {
  return gpsEstado().texto.replace(/^Localizaçãos+/, "").replace(/^./, (c) => c.toUpperCase());
}

// ⚠️ A FAIXA ENTRA NO FLUXO, NÃO POR CIMA (26/11/2026). Ela é `fixed` no topo
// e cobria o cabeçalho de todas as telas: no detalhe do chamado sumiam o nome
// do prédio e a seta de voltar. Agora a altura dela vira `--gps-aviso-h`, que
// empurra a tela e o cabeçalho grudado para baixo (ver o `tecnico.css`).
function _gpsAjustarEspaco(aviso) {
  const h = aviso && !aviso.hidden ? aviso.offsetHeight : 0;
  document.documentElement.style.setProperty("--gps-aviso-h", `${h}px`);
}
window.addEventListener("resize", () => _gpsAjustarEspaco(document.getElementById("gpsAviso")));

// Banner persistente quando o GPS está indisponível ou negado. Some
// automaticamente quando o watch volta a receber posição.
function gpsRenderAviso() {
  let aviso = document.getElementById("gpsAviso");
  const err = GPS.lastError;

  // Só mostra o aviso pro técnico autenticado, não no login/demo/cliente
  const visivelSomenteNoTecnico =
    !!document.querySelector('[data-screen^="tecnico"][data-active]');

  if (!err || !visivelSomenteNoTecnico) {
    if (aviso) aviso.hidden = true;
    _gpsAjustarEspaco(aviso);
    gpsRenderChip();
    return;
  }

  let msg, cta;
  if (err === "low_accuracy") {
    msg = "GPS com precisão baixa demais. Ligue o GPS do celular e vá para um lugar aberto.";
    cta = "Tentar de novo";
  } else if (err === "sem_permissao_bg") {
    // Sem CTA de propósito: `getCurrentPosition` (o que o botão faz) pede
    // permissão de primeiro plano, que aqui já está concedida — ele voltaria
    // "sucesso" sem resolver nada. No Android 11+ o "o tempo todo" só existe
    // dentro das Configurações do sistema, então o caminho vai no texto.
    msg = "Localização permitida apenas “ao usar o app”. O rastreamento para quando " +
          "a tela apaga — mude para “Permitir o tempo todo” nas permissões do aplicativo.";
    cta = null;
  } else if (err === 1) { // PERMISSION_DENIED
    msg = "Localização desligada: o escritório não vê onde você está.";
    cta = "Ligar";
  } else if (err === 2) { // POSITION_UNAVAILABLE
    msg = "Sem sinal de GPS. Confira se o GPS do celular está ligado.";
    cta = "Tentar de novo";
  } else if (err === 3) { // TIMEOUT
    msg = "O GPS está demorando. Tente de novo num lugar aberto.";
    cta = "Tentar de novo";
  } else if (err === "no_secure_context") {
    msg = "Este endereço não está em HTTPS — o navegador bloqueia o GPS.";
    cta = null;
  } else {
    msg = "Localização indisponível neste dispositivo.";
    cta = null;
  }

  if (!aviso) {
    aviso = document.createElement("div");
    aviso.id = "gpsAviso";
    aviso.className = "gps-aviso";
    aviso.setAttribute("role", "alert");
    document.body.appendChild(aviso);
  }
  aviso.hidden = false;
  aviso.innerHTML = `
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
      <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
    <span class="gps-aviso-msg">${escapeHtml(msg)}</span>
    ${cta ? `<button class="gps-aviso-cta" id="gpsAvisoBtn">${escapeHtml(cta)}</button>` : ""}`;
  _gpsAjustarEspaco(aviso);
  gpsRenderChip();

  document.getElementById("gpsAvisoBtn")?.addEventListener("click", () => {
    // Re-tenta — chamada nova de getCurrentPosition vai disparar o prompt
    // se a permissão estiver em "prompt", ou falhar imediatamente se "denied"
    // (nesse caso o usuário precisa habilitar manualmente nas configs do navegador).
    navigator.geolocation?.getCurrentPosition(
      () => {
        // Sucesso: reinicia o watch
        gpsStop();
        gpsStart(GPS.chamadoId);
      },
      (err) => {
        GPS.lastError = err.code;
        gpsRenderAviso();
        if (err.code === 1) {
          // Já estava negado — abre uma dica sobre como reabrir no navegador
          alert("Permissão negada nas configurações do navegador.\n\n" +
            "Para reativar: toque no cadeado/ícone ao lado do endereço " +
            "→ Permissões → Localização → Permitir, e recarregue a página.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

// ============== TÉCNICO — FORMULÁRIO DE O.S. (Fase 7E) ==============
const OS = {
  data: null,      // O.S. completa (chamado_id, condominio_id, campos, fotos, peças...)
  equipamentos: [], // bombas etiquetadas do condomínio (ver _osCarregarEquipamentos)
  chamadoId: null, // pra voltar pra detalhe
  saveDebounce: null,
  pendingPatch: null, // campos alterados aguardando o debounce (ver salvarOSDebounced)
  envio: null,        // o PATCH em voo: { osId, patch, promessa } — um por vez (ver _osEnviarPatchPendente)
  fotosPendentes: [], // fotos na fila do IndexedDB, ainda não enviadas
  timer: null,
  sign: { ctx: null, canvas: null, drawing: false, lastX: 0, lastY: 0, hasInk: false },
};

const OS_TIPOS = [
  ["retirada_equipamento", "Retirada de equipamento"],
  ["vistoria_contrato",    "Vistoria de contrato"],
  ["visita_tecnica",       "Visita técnica"],
  ["devolucao",            "Devolução"],
  ["limpeza_piscina",      "Limpeza de piscina"],
  ["limpeza_caixas",       "Limpeza de caixas d'água"],
  ["chamado_emergencial",  "Chamado emergencial"],
  ["preventiva_mensal",    "Preventiva mensal"],
  ["instalacao_pecas",     "Instalação de peças"],
];

const OS_EQUIPAMENTOS = [
  ["comando_eletrico",       "Comando elétrico"],
  ["bombas_recalque",        "Bombas de recalque"],
  ["bombas_succao",          "Bombas de sucção"],
  ["bombas_piscina",         "Bombas de piscina"],
  ["bombas_pressurizacao",   "Bombas de pressurização"],
  ["bombas_cascata",         "Bombas de cascata"],
  ["bombas_espelho_dagua",   "Bombas de espelho d'água"],
  ["linha_automaticos",      "Linha dos automáticos"],
  ["paineis_solares",        "Painéis solares"],
  ["valvula_redutora",       "Válvula redutora de pressão"],
  ["valvula_retencao",       "Válvula de retenção"],
  ["estacao_tratamento",     "Estação de tratamento"],
  ["grupo_gerador",          "Grupo gerador"],
];

const OS_RECEBIDO_TIPOS = [
  ["gestor",   "Gestor"],
  ["sindico",  "Síndico"],
  ["portaria", "Portaria"],
];

const OS_RESOLUCAO = [
  ["resolvido", "Resolvido"],
  ["paliativo", "Paliativo"],
  ["agravado",  "Agravado"],
];
// O que cada resultado quer dizer (26/11/2026). Eram três palavras soltas, e
// "paliativo" e "agravado" não são o vocabulário de todo técnico.
const OS_RESOLUCAO_DICA = {
  resolvido: "O problema acabou.",
  paliativo: "Funciona por enquanto, precisa de outra visita.",
  agravado:  "Achamos um problema maior que o do chamado.",
};

const OS_FOTO_TIPOS = ["antes", "depois", "geral"];

// ---- Entrar/sair da tela ----
async function abrirFormularioOS(chamadoId, osId) {
  OS.chamadoId = chamadoId;
  // ⚠️ NADA DA O.S. ANTERIOR ATRAVESSA. Depois de uma finalização sem sinal o
  // pendente dela continuava aqui, e o primeiro campo mexido NESTA O.S. o
  // levava junto no PATCH — campos de um condomínio gravados no outro. O que
  // era dela está no disco e na fila de finalização, não precisa da memória.
  if (OS.saveDebounce) { clearTimeout(OS.saveDebounce); OS.saveDebounce = null; }
  OS.pendingPatch = null;
  showScreen("tecnico-os");

  // ⚠️ Devolve o que a tela de sucesso da O.S. ANTERIOR escondeu. As duas peças
  // moram no index.html e são reusadas por toda O.S., então `mostrarOSSucesso()`
  // as deixa com `display:none` inline — e é aqui, na entrada, que elas voltam.
  // Restaurar na saída não serve: o cabeçalho tem a seta `#osBack`, e quem
  // saísse por ela abria a O.S. seguinte sem timer e sem o botão de finalizar.
  // (O card do timer não era restaurado em lugar nenhum: ele sumia para todas as
  // O.S. seguintes até o app ser reaberto.)
  // (26/11/2026: o cartão do timer virou o relógio do cabeçalho, e a barra de
  // progresso virou a barra de etapas — são essas as peças que voltam agora.)
  ["osPassos", "osProblema", "osHdrRelogio"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "";
  });
  document.getElementById("osCtaBar").style.display = "";
  OS.etapa = null;
  OS.fotoTipo = null;

  // O prédio no título e o problema do chamado fixo no topo da O.S. — antes a
  // descrição do problema sumia assim que o formulário abria.
  const chOS = (TD.chamado && TD.chamado.id === chamadoId)
    ? TD.chamado
    : (TC.chamados || []).find((x) => x.id === chamadoId);
  document.getElementById("osTitulo").textContent = chOS?.condominio_nome || "Ordem de Serviço";
  const probEl = document.getElementById("osProblema");
  if (probEl) {
    const prob = chOS ? (chOS.titulo || chOS.descricao) : "";
    probEl.innerHTML = prob ? `<b>Problema:</b> ${escapeHtml(prob)}` : "";
    probEl.hidden = !prob;
  }

  // ⚠️ A FINALIZAÇÃO GUARDADA É CONSULTADA ANTES DO `GET`, e isso é o que faz a
  // tela funcionar SEM SINAL. Se a checagem viesse depois de carregar a O.S., o
  // técnico que tocasse no chamado no subsolo receberia "erro ao carregar" numa
  // O.S. que ele mesmo acabou de fechar — tudo que é preciso saber já está no
  // aparelho.
  if (!IS_DEMO && osId) {
    const jaFinalizada = await _osLerFinalizacao(Number(osId));
    if (jaFinalizada) {
      OS.data = { id: Number(osId), numero: jaFinalizada.numero || `OS-${osId}`, fotos: [], pecas: [] };
      document.getElementById("osNumero").textContent = OS.data.numero;
      hideAlert(document.getElementById("osAlert"));
      _osMostrarEstadoEnvio("ok");
      mostrarOSSucesso({ pendente: true });
      _osSincronizarTudoPendente().catch(() => {});
      return;
    }
  }

  document.getElementById("osSections").innerHTML = `
    <div class="tc-skel" style="height:80px"></div>
    <div class="tc-skel" style="height:80px"></div>
    <div class="tc-skel" style="height:80px"></div>`;
  hideAlert(document.getElementById("osAlert"));

  try {
    if (IS_DEMO) {
      OS.data = {
        id: osId || 999,
        numero: "OS-2026-DEMO",
        chamado_id: chamadoId,
        chegada_em: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
        tipos_servico: [],
        itens_verificados: {},
        correntes: null,
        observacoes: null,
        servico_realizado: null,
        necessario_retorno: false,
        retorno_sugerido_em: null,
        recebido_nome: null,
        recebido_tipo: null,
        assinatura_b64: null,
        fotos: [],
        pecas: [],
      };
    } else {
      const rOs = await apiComCache(`/ordens-servico/${osId}`);
      OS.data = rOs.dados;
      OS.doCache = rOs.doCache;
      OS.cacheEm = rOs.em;
      OS.data.fotos = OS.data.fotos || [];
      OS.data.pecas = OS.data.pecas || [];
    }

    // ⚠️ O RASCUNHO ENTRA POR CIMA DO QUE O SERVIDOR DEVOLVEU, e antes do
    // render. Ele é o que o técnico digitou e o servidor ainda não confirmou —
    // logo, é mais novo que o GET. Aplicar depois do render mostraria os
    // valores antigos por um instante; aplicar antes faz a tela abrir já com o
    // trabalho dele de volta.
    if (!IS_DEMO) {
      // Campos (localStorage) + assinatura (IndexedDB), reunidos.
      const patch = await _osLerRascunhoCompleto(OS.data.id);
      if (patch) {
        Object.assign(OS.data, patch);
        OS.pendingPatch = { ...patch };
      }
      // As fotos que não subiram voltam para a lista como pendentes, para o
      // técnico VER que elas existem — senão ele tira de novo achando que
      // perdeu, e a O.S. termina com a mesma foto duplicada.
      OS.fotosPendentes = await _osLerFotosPendentes(OS.data.id);
      for (const f of OS.fotosPendentes) {
        OS.data.fotos.push({ id: f.localId, url: f.dataUrl, tipo: f.tipo, pendente: true });
      }
      _osAtualizarEstadoEnvio();
    }

    document.getElementById("osNumero").textContent = OS.data.numero || `OS-${osId}`;
    iniciarTimerOS(OS.data.chegada_em);
    // Antes do render: é ele que decide se a seção "Bomba atendida" existe.
    // Custa um round-trip a mais na abertura, mas o esqueleto já está na tela.
    await _osCarregarEquipamentos();
    renderOSSections();
    osIrParaEtapa(_osEtapaInicial());

    // Chegou até aqui, então há rede: tenta subir o que estava guardado.
    if (OS.pendingPatch) _osEnviarPatchPendente().catch(() => {});
    else _osEnviarFotosPendentes().catch(() => {});
  } catch (err) {
    showAlert(document.getElementById("osAlert"), err.message, "error");
  }
}

// Bombas etiquetadas do condomínio desta O.S., pra seção "Bomba atendida".
//
// `GET /equipamentos` passa em `equipeInterna` — o guard que existe justamente
// porque o técnico NÃO passa em `adminOnly`. Não confundir com `GET
// /condominios`, esse sim fechado pro técnico.
//
// Falha de rede aqui não pode derrubar a abertura da O.S.: sem lista, a seção
// simplesmente não aparece e o resto do formulário funciona igual.
async function _osCarregarEquipamentos() {
  OS.equipamentos = [];
  if (IS_DEMO || !OS.data) return;

  try {
    if (OS.data.condominio_id) {
      const r = await apiComCache(
        `/equipamentos?condominio_id=${encodeURIComponent(OS.data.condominio_id)}`);
      if (Array.isArray(r.dados)) OS.equipamentos = r.dados;
    }

    // ⚠️ A bomba já vinculada precisa entrar na lista mesmo que não seja deste
    // condomínio (bomba que trocou de prédio) ou que esteja inativa — nos dois
    // casos ela não vem no GET acima. Sem isto o select não acha o valor, cai
    // em "Não vinculada", e o primeiro toque em qualquer outro campo salvaria
    // o apagamento do vínculo em silêncio.
    const vinculado = OS.data.equipamento_id;
    if (vinculado && !OS.equipamentos.some((eq) => String(eq.id) === String(vinculado))) {
      const ficha = await api(`/equipamentos/${vinculado}`);
      if (ficha?.equipamento) OS.equipamentos.push({ ...ficha.equipamento, fora_do_condominio: true });
    }
  } catch (err) {
    console.warn("[os] equipamentos:", err.message);
  }
}

function sairFormularioOS() {
  pararTimerOS();
  // Antes o timer era simplesmente cancelado: sair da tela em menos de 600ms
  // depois de mexer num campo descartava a edição em silêncio. Agora ela vai
  // embora em background (não trava a navegação).
  _osEnviarAoSair();
  OS.data = null;
  // Desde 26/11/2026 a O.S. também abre direto do destaque de Hoje, sem passar
  // pelo chamado — então a tela de detalhe por baixo pode ser de outro chamado
  // (ou de nenhum). Voltar recarrega o chamado DESTA O.S.; o cache garante
  // que isso funciona sem sinal.
  if (TD.chamado && TD.chamado.id === OS.chamadoId) showScreen("tecnico-detalhe");
  else if (OS.chamadoId) abrirDetalheChamado(OS.chamadoId);
  else showScreen("tecnico-chamados");
}

function iniciarTimerOS(chegadaIso) {
  pararTimerOS();
  if (!chegadaIso) return;
  const inicio = new Date(chegadaIso).getTime();
  const el = document.getElementById("osTimer");
  if (!el) return;
  const tick = () => {
    const diff = Math.max(0, Date.now() - inicio);
    const totalSec = Math.floor(diff / 1000);
    const hh = Math.floor(totalSec / 3600);
    const mm = Math.floor((totalSec % 3600) / 60);
    const ss = totalSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    el.textContent = hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
  };
  tick();
  OS.timer = setInterval(tick, 1000);
}

function pararTimerOS() {
  if (OS.timer) { clearInterval(OS.timer); OS.timer = null; }
}

// ---- Rascunho local da O.S. (01/09/2026) ----
//
// ⚠️ POR QUE ISTO EXISTE: a O.S. é preenchida em casa de máquinas e subsolo,
// onde o sinal cai. Antes disto, cada campo disparava um PATCH que falhava, o
// patch acumulado era DESCARTADO (o `OS.pendingPatch = null` rodava antes do
// `try`) e o que tinha sido digitado vivia só na memória — sair da tela ou o
// Android matar o app em segundo plano levava tudo junto. O técnico refazia a
// O.S. inteira.
//
// O rascunho é o que ainda NÃO foi confirmado pelo servidor, guardado por id
// de O.S. Ele é aplicado por cima do que o GET devolve ao reabrir, porque é
// mais novo, e some assim que o servidor confirma.
//
// ⚠️ ESCOPO: isto cobre os CAMPOS do formulário. Fotos e o envio da assinatura
// continuam exigindo rede no momento do toque — cabem numa fila com IndexedDB,
// que é outra etapa (`localStorage` não segura foto).
// ⚠️ DOIS ARMAZÉNS, DE PROPÓSITO — e o motivo não é organização, é durabilidade.
//
//   localStorage  → os CAMPOS. Escrita SÍNCRONA: quando `setItem` retorna, já
//                   está gravado. O Android mata o app em segundo plano sem
//                   avisar, e os campos mudam a cada tecla — aqui a gravação
//                   instantânea vale mais que o espaço.
//   IndexedDB     → ASSINATURA e FOTOS. Escrita assíncrona (uma transação
//                   interrompida é abortada), mas cabe muito mais que os ~5 MB
//                   do localStorage. São peças grandes e raras: uma assinatura
//                   por O.S., algumas fotos — a janela de risco é pequena e o
//                   espaço é o que importa.
//
// Foi essa separação que tirou a assinatura do sacrifício por cota que a etapa
// 1 precisava fazer.
const OS_RASCUNHO_PREFIX = "gb_os_rascunho_";
const _osChaveRascunho = (osId) => OS_RASCUNHO_PREFIX + osId;

const IDB_NOME = "gb_os";
// ⚠️ BUMPE ISTO AO ACRESCENTAR UM STORE. O `onupgradeneeded` só dispara quando a
// versão pedida é MAIOR que a gravada no aparelho. Sem o bump, quem já abriu o
// app com a versão anterior nunca ganha o store novo — e a falha é silenciosa:
// as escritas estouram numa transação para um store inexistente, o `.catch()`
// engole, e o técnico simplesmente não tem cache, sem nada na tela dizendo isso.
// v2 (01/09/2026): + store `cache` (etapa 4).
const IDB_VERSAO = 2;
let _idbPromise = null;

function _idb() {
  if (_idbPromise) return _idbPromise;
  _idbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("IndexedDB indisponível"));
    const req = indexedDB.open(IDB_NOME, IDB_VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("assinaturas")) db.createObjectStore("assinaturas", { keyPath: "osId" });
      if (!db.objectStoreNames.contains("fotos")) {
        const st = db.createObjectStore("fotos", { keyPath: "localId" });
        st.createIndex("porOs", "osId", { unique: false });
      }
      // Finalizações feitas sem sinal, esperando para subir (etapa 3).
      if (!db.objectStoreNames.contains("finalizacoes")) {
        db.createObjectStore("finalizacoes", { keyPath: "osId" });
      }
      // Respostas de leitura guardadas para funcionar sem sinal (etapa 4).
      if (!db.objectStoreNames.contains("cache")) {
        db.createObjectStore("cache", { keyPath: "chave" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Falha ao abrir o IndexedDB"));
  });
  return _idbPromise;
}

function _idbTx(store, modo, fn) {
  return _idb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(store, modo);
    const req = fn(tx.objectStore(store));
    tx.onerror = () => reject(tx.error);
    tx.oncomplete = () => resolve(req && req.result);
  }));
}
const _idbPut = (store, val) => _idbTx(store, "readwrite", (s) => s.put(val));
const _idbGet = (store, key) => _idbTx(store, "readonly", (s) => s.get(key));
const _idbDel = (store, key) => _idbTx(store, "readwrite", (s) => s.delete(key));
const _idbPorOs = (store, osId) =>
  _idbTx(store, "readonly", (s) => s.index("porOs").getAll(osId));
const _idbTodos = (store) => _idbTx(store, "readonly", (s) => s.getAll());

// ---- Cache de leitura (etapa 4) ----
//
// O app abre sem sinal (é APK empacotado, o HTML vem do bundle), mas TODA
// chamada de dado morria: a lista, o detalhe do chamado, a O.S. e os
// equipamentos. Na prática, quem descia para o subsolo sem ter as telas já
// abertas não conseguia trabalhar.
//
// ⚠️ SÓ GUARDA LEITURA. Escrita continua indo pelas filas das etapas 1 a 3 —
// misturar as duas coisas neste armazém faria uma resposta velha do servidor
// sobrescrever trabalho ainda não enviado.
// ⚠️ A CHAVE É O PRÓPRIO CAMINHO, e isso é de propósito. Chave inventada à parte
// abre espaço para o descasamento silencioso — a pré-carga gravando em
// `chamado_12` e a leitura procurando em `chamado_meus_12`, com o cache
// existindo e nunca sendo encontrado. Aconteceu comigo aqui: pré-carreguei
// `/chamados/:id` enquanto a tela lê `/chamados/meus/:id`.
async function apiComCache(path, chave = path) {
  try {
    const dados = await api(path);
    _idbPut("cache", { chave, dados, em: Date.now() }).catch(() => {});
    return { dados, doCache: false, em: Date.now() };
  } catch (err) {
    // ⚠️ Só falha de REDE cai para o cache. Um 403 ou 404 é resposta legítima do
    // servidor: servir dado velho ali esconderia, por exemplo, um chamado que
    // deixou de ser deste técnico.
    if (!ehFalhaDeRede(err)) throw err;
    const c = await _idbGet("cache", chave).catch(() => null);
    if (!c) throw err;
    return { dados: c.dados, doCache: true, em: c.em };
  }
}

// Guarda, enquanto HÁ sinal, o que o técnico vai precisar quando não houver.
//
// ⚠️ É AQUI QUE A ETAPA 4 ACONTECE DE VERDADE. Cachear só o que ele já abriu não
// resolveria nada: o problema é justamente abrir, no subsolo, a O.S. que ele
// ainda não tinha aberto.
//
// ⚠️ Roda em segundo plano e NUNCA derruba a lista — se uma pré-carga falhar,
// aquele chamado simplesmente não estará disponível offline, o que é o
// comportamento de hoje.
// ⚠️ COM FREIO, e o freio não é detalhe. A lista faz polling a cada 30s
// (`iniciarPollingTecnico`), e sem isto a pré-carga dispararia junto: até 12
// chamados × 3 requisições a cada meio minuto, ou seja, milhares por hora nos
// dados móveis e na bateria do técnico — e no servidor. Uma vez a cada 5
// minutos cobre o caso real (ele não recebe chamado novo a cada 30s) por uma
// fração do custo.
const PRE_CARGA_INTERVALO_MS = 5 * 60 * 1000;

async function _preCarregarParaOffline({ forcar = false } = {}) {
  if (IS_DEMO) return;
  const agora = Date.now();
  if (!forcar && TC.preCargaEm && (agora - TC.preCargaEm) < PRE_CARGA_INTERVALO_MS) return;
  TC.preCargaEm = agora;
  // Só os que ainda vão ser atendidos; histórico não precisa.
  const abertos = TC.chamados.filter((c) => chEmAberto(c.status)).slice(0, 12);
  for (const c of abertos) {
    try {
      const det = await apiComCache(`/chamados/meus/${c.id}`);
      const os = det.dados && det.dados.ordem_servico;
      // A O.S. só existe depois do "Iniciar atendimento"; quando existe, ela e
      // os equipamentos do prédio são o que a tela do subsolo precisa.
      if (os && os.id) {
        await apiComCache(`/ordens-servico/${os.id}`).catch(() => {});
        if (det.dados.condominio_id) {
          await apiComCache(
            `/equipamentos?condominio_id=${encodeURIComponent(det.dados.condominio_id)}`
          ).catch(() => {});
        }
      }
    } catch { /* um chamado que não pré-carregou não impede os outros */ }
  }
}

// "Dados de 14:32" — o técnico precisa saber que está vendo algo guardado, e de
// quando. Sem isso ele confia num chamado que pode ter sido reatribuído.
function _idadeCache(em) {
  if (!em) return "";
  const min = Math.floor((Date.now() - em) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  return new Date(em).toLocaleDateString("pt-BR");
}

// ---- Finalização feita sem sinal (etapa 3) ----
//
// ⚠️ O HORÁRIO É GRAVADO NA HORA EM QUE O TÉCNICO FECHOU, não na hora do envio.
// É esse valor que o backend usa para `finalizada_em` e para o
// `tempo_resolucao_seg` do chamado — o SLA. Sem ele, uma O.S. resolvida em 40
// minutos no subsolo apareceria como 3h40 só porque o sinal demorou a voltar.
// O servidor faz sanidade nesse horário e carimba `sincronizada_em` (migration
// 081) para dar como auditar.
const _osEnfileirarFinalizacao = (osId, chamadoId, geo, numero) =>
  _idbPut("finalizacoes", {
    osId, chamadoId,
    // Guardado junto para a tela de conclusão poder mostrar o número da O.S.
    // sem precisar de rede ao reabrir.
    numero: numero || null,
    finalizada_em: new Date().toISOString(),
    lat: geo?.lat ?? null, lng: geo?.lng ?? null,
    em: Date.now(),
  });
const _osLerFinalizacao = (osId) => _idbGet("finalizacoes", osId).catch(() => null);
const _osTodasFinalizacoes = () => _idbTodos("finalizacoes").then((r) => r || []).catch(() => []);
const _osLimparFinalizacao = (osId) => _idbDel("finalizacoes", osId).catch(() => {});

// Sobe uma finalização guardada. Ordem obrigatória: campos → fotos → finalizar.
// O backend recusa envio de foto em O.S. já finalizada, então inverter a ordem
// deixaria as fotos órfãs.
async function _osEnviarFinalizacaoPendente(osId) {
  const f = await _osLerFinalizacao(osId);
  if (!f || IS_DEMO) return false;

  // ⚠️ ORDEM OBRIGATÓRIA, e ela vale para O.S. QUE NEM ESTÃO ABERTAS NA TELA —
  // o técnico pode ter fechado três no subsolo. Por isso estas duas etapas
  // recebem o `osId` e não olham `OS.data`.
  //
  // 1) campos: o backend valida assinatura, resultado e tipo de serviço no
  //    finalizar. Se o rascunho não subir antes, ele recusa a finalização.
  const rascunho = await _osLerRascunhoCompleto(osId);
  if (rascunho) {
    try {
      await api(`/ordens-servico/${osId}`, { method: "PATCH", body: rascunho });
      _osLimparRascunho(osId);
    } catch (err) {
      if (ehFalhaDeRede(err)) return false;
      // Recusa do servidor: sem os campos não adianta finalizar.
      console.warn("[os] campos recusados na sincronização:", err.message);
      return false;
    }
  }
  // 2) fotos: o backend RECUSA envio de foto em O.S. já finalizada, então elas
  //    têm de subir antes — se ficarem para depois, ficam órfãs.
  const restantes = await _osSubirFotosDaFila(osId);
  if (restantes > 0) return false;

  try {
    await api(`/ordens-servico/${osId}/finalizar`, {
      method: "POST",
      body: {
        finalizada_em: f.finalizada_em,
        ...(f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : {}),
      },
    });
    await _osLimparFinalizacao(osId);
    return true;
  } catch (err) {
    if (ehFalhaDeRede(err)) return false; // fica para a próxima
    // ⚠️ O SERVIDOR RECUSOU. Insistir seria fila infinita. Tira da fila e conta
    // — em voz alta, porque o técnico acha que essa O.S. está fechada. É o caso
    // da "O.S. fechada do outro lado" (etapa 5): aqui ele pelo menos fica
    // sabendo, em vez de descobrir semanas depois.
    await _osLimparFinalizacao(osId);
    console.warn("[os] finalização recusada pelo servidor:", err.message);
    showAlert(document.getElementById("osAlert"),
      "A finalização desta O.S. não foi aceita: " + err.message, "error");
    return false;
  }
}

// Percorre TODAS as finalizações guardadas, não só a da tela aberta — o técnico
// pode ter fechado três O.S. no subsolo antes de o sinal voltar.
// ⚠️ TRAVA CONTRA REENTRADA. Quando algo sobe, esta função recarrega a lista —
// e a carga da lista, por sua vez, chama esta função. Sem a trava seria um
// laço. Com ela, a chamada de dentro devolve na hora e a de fora conclui.
let _sincronizandoPendencias = false;

async function _osSincronizarTudoPendente() {
  if (_sincronizandoPendencias) return 0;
  _sincronizandoPendencias = true;
  try {
    return await _osSincronizarTudoPendenteInterno();
  } finally {
    _sincronizandoPendencias = false;
  }
}

async function _osSincronizarTudoPendenteInterno() {
  const lista = await _osTodasFinalizacoes();
  let subiu = 0;
  for (const f of lista) {
    if (await _osEnviarFinalizacaoPendente(f.osId)) subiu++;
    else break; // sem rede: as demais esperam
  }
  if (subiu && typeof carregarMeusChamados === "function") carregarMeusChamados(true);
  return subiu;
}

// ---- Assinatura: só no IndexedDB ----
const _osSalvarAssinatura = (osId, dataUrl) =>
  _idbPut("assinaturas", { osId, dataUrl, em: Date.now() }).catch((e) =>
    console.warn("[os] assinatura não pôde ser guardada:", e.message));
const _osLerAssinatura = (osId) =>
  _idbGet("assinaturas", osId).then((r) => (r ? r.dataUrl : null)).catch(() => null);
const _osLimparAssinatura = (osId) => _idbDel("assinaturas", osId).catch(() => {});

// ---- Campos: localStorage, síncrono ----
//
// ⚠️ `assinatura_b64` é RETIRADO daqui e mandado para o IndexedDB. Ele é o único
// campo grande (~120 KB de PNG), e com ele fora a cota do localStorage deixa de
// ser um problema: o resto do formulário é texto.
function _osSalvarRascunho(osId, patch) {
  if (!osId || !patch || !Object.keys(patch).length) return;
  const { assinatura_b64, ...campos } = patch;

  if (assinatura_b64 !== undefined) {
    if (assinatura_b64) _osSalvarAssinatura(osId, assinatura_b64);
    else _osLimparAssinatura(osId); // apagada pelo técnico
  }

  try {
    localStorage.setItem(_osChaveRascunho(osId), JSON.stringify({
      osId,
      patch: campos,
      // Marca que existe assinatura pendente guardada à parte, para a
      // reabertura saber que precisa buscá-la no IndexedDB.
      temAssinatura: assinatura_b64 !== undefined,
      em: Date.now(),
    }));
  } catch (e) {
    console.warn("[os] não foi possível gravar o rascunho:", e.message);
  }
}

function _osLerRascunho(osId) {
  try {
    const s = localStorage.getItem(_osChaveRascunho(osId));
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

// Devolve o patch completo (campos + assinatura, se houver).
async function _osLerRascunhoCompleto(osId) {
  const r = _osLerRascunho(osId);
  const assinatura = await _osLerAssinatura(osId);
  if (!r && !assinatura) return null;
  const patch = { ...((r && r.patch) || {}) };
  if (assinatura != null) patch.assinatura_b64 = assinatura;
  return Object.keys(patch).length ? patch : null;
}

// Tira do rascunho só os campos que o servidor confirmou com o MESMO valor. O
// que mudou depois (ou nunca foi enviado) fica. Usado quando a O.S. já não está
// na tela e não há `OS.pendingPatch` dela para comparar.
function _osDescontarConfirmado(osId, enviado) {
  const r = _osLerRascunho(osId);
  if (r && r.patch) {
    const resto = {};
    for (const [k, v] of Object.entries(r.patch)) {
      if (!(k in enviado) || JSON.stringify(enviado[k]) !== JSON.stringify(v)) resto[k] = v;
    }
    if (Object.keys(resto).length) _osSalvarRascunho(osId, resto);
    else { try { localStorage.removeItem(_osChaveRascunho(osId)); } catch {} }
  }
  if (enviado.assinatura_b64 !== undefined) {
    _osLerAssinatura(osId).then((a) => {
      if (a === enviado.assinatura_b64) _osLimparAssinatura(osId);
    });
  }
}

function _osLimparRascunho(osId) {
  try { localStorage.removeItem(_osChaveRascunho(osId)); } catch {}
  _osLimparAssinatura(osId);
}

// ---- Fila de fotos (IndexedDB) ----
//
// A foto é comprimida para JPEG e enviada na hora. Sem sinal ela entra aqui e
// aparece na tela marcada como pendente, com um id LOCAL (string "loc_…", que
// nunca colide com o id inteiro do servidor).
//
// ⚠️ UMA POR VEZ no envio, nunca em lote: cada foto vai em base64 no corpo do
// POST, e o `express.json` corta em 8 MB (ver CLAUDE.md). Três fotos juntas
// estouram; uma a uma, não.
const _osNovoIdLocal = () => "loc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
const _ehFotoLocal = (id) => typeof id === "string" && id.startsWith("loc_");

const _osLerFotosPendentes = (osId) =>
  _idbPorOs("fotos", osId).then((r) => r || []).catch(() => []);

function _osEnfileirarFoto(osId, dataUrl, tipo) {
  const localId = _osNovoIdLocal();
  const reg = { localId, osId, dataUrl, tipo, em: Date.now() };
  return _idbPut("fotos", reg).then(() => reg);
}

// Sobe o que estiver na fila, uma por vez. Para no primeiro erro de rede — não
// adianta insistir nas seguintes, e assim a ordem em que foram tiradas é
// preservada.
// Sobe a fila de UMA O.S. pelo id, sem depender de ela estar aberta na tela.
// Devolve quantas continuam na fila.
async function _osSubirFotosDaFila(osId) {
  if (IS_DEMO) return 0;
  const fila = await _osLerFotosPendentes(osId);
  if (!fila.length) return 0;

  for (const f of fila) {
    try {
      const criada = await api(`/ordens-servico/${osId}/fotos/upload`, {
        method: "POST",
        body: { image_base64: f.dataUrl, tipo: f.tipo },
      });
      await _idbDel("fotos", f.localId);
      // Se esta O.S. é a que está aberta, troca o cartão pendente pelo que o
      // servidor devolveu, NO MESMO LUGAR da lista — o técnico vê a foto deixar
      // de ser pendente, não sumir e voltar.
      if (OS.data && OS.data.id === osId) {
        const i = OS.data.fotos.findIndex((x) => String(x.id) === f.localId);
        if (i >= 0) OS.data.fotos[i] = criada;
        else OS.data.fotos.push(criada);
      }
    } catch (err) {
      if (ehFalhaDeRede(err)) break; // sem sinal: fica para a próxima
      // O servidor recusou ESTA foto. Insistir seria fila infinita: tira da
      // fila e conta o que houve, com a foto ainda visível na tela.
      await _idbDel("fotos", f.localId);
      console.warn("[os] foto recusada pelo servidor:", err.message);
      showAlert(document.getElementById("osAlert"),
        "Uma foto não pôde ser enviada: " + err.message, "error");
    }
  }
  return (await _osLerFotosPendentes(osId)).length;
}

// A da tela aberta: sobe e atualiza a interface.
async function _osEnviarFotosPendentes() {
  if (IS_DEMO || !OS.data) return;
  const osId = OS.data.id;
  if (!(await _osLerFotosPendentes(osId)).length) return;
  await _osSubirFotosDaFila(osId);
  OS.fotosPendentes = await _osLerFotosPendentes(osId);
  _osRerenderFotos();
  _osAtualizarEstadoEnvio();
}

// ---- A linha de estado ----
//
// Ela soma as duas filas (campos e fotos), porque para o técnico é uma coisa
// só: "falta subir alguma coisa?". Nunca é vermelha quando é só falta de sinal
// — "sem rede" não é erro dele, e pintar de vermelho a cada campo digitado num
// subsolo treina ele a ignorar o aviso que importa.
function _osMostrarEstadoEnvio(estado, extra) {
  const el = document.getElementById("osSync");
  if (!el) return;
  if (estado === "ok") { el.hidden = true; el.textContent = ""; return; }
  el.textContent = estado === "enviando"
    ? "Enviando…"
    : "Salvo no aparelho · envia quando o sinal voltar" + (extra ? " · " + extra : "");
  el.className = "os-sync" + (estado === "enviando" ? " is-enviando" : "");
  el.hidden = false;
}

// Recalcula a linha a partir do que de fato está pendente.
// ⚠️ OS DOIS FATOS CABEM NA MESMA LINHA, e precisam caber. Ao abrir a O.S. sem
// sinal SEMPRE há algo pendente — o próprio render dispara um save (`correntes`)
// antes de o técnico digitar qualquer coisa. Se a pendência simplesmente
// vencesse, ele nunca leria que os dados são guardados; se o cache vencesse, não
// leria que há coisa por enviar. Um recado só, com as duas metades.
function _osAtualizarEstadoEnvio() {
  const el = document.getElementById("osSync");
  if (!el) return;
  const nFotos = (OS.fotosPendentes || []).length;
  const temPendencia = nFotos > 0 || !!(OS.pendingPatch && Object.keys(OS.pendingPatch).length);

  if (!temPendencia && !OS.doCache) { el.hidden = true; el.textContent = ""; return; }

  const partes = [];
  if (OS.doCache) partes.push(`Sem sinal · dados de ${_idadeCache(OS.cacheEm)}`);
  if (temPendencia) {
    partes.push(OS.doCache
      ? "salvo no aparelho, envia quando voltar"
      : "Salvo no aparelho · envia quando o sinal voltar");
  }
  if (nFotos) partes.push(`${nFotos} foto${nFotos > 1 ? "s" : ""} na fila`);

  el.textContent = partes.join(" · ");
  el.className = "os-sync";
  el.hidden = false;
}

// Redesenha a seção de fotos preservando se ela estava aberta.
function _osRerenderFotos() {
  const sec = document.querySelector('[data-section="fotos"]');
  if (!sec) return;
  const aberta = sec.classList.contains("is-open");
  sec.outerHTML = sectionFotos();
  const nova = document.querySelector('[data-section="fotos"]');
  // Nas etapas toda seção fica aberta (não há sanfona).
  if (aberta || nova.closest(".os-etapa")) nova.classList.add("is-open");
  nova.querySelector(".os-section-head").addEventListener("click", () =>
    nova.classList.toggle("is-open"));
  bindFotos();
  atualizarProgresso();
}

// ---- Auto-save debounced ----
//
// Os campos alterados vão se acumulando em OS.pendingPatch até o debounce
// vencer. Antes cada chamada substituía o timer E o corpo do PATCH, então
// mexer em dois campos dentro de 600ms fazia o primeiro nunca chegar ao
// servidor — ficava certo na tela e errado no banco.
function salvarOSDebounced(patch) {
  if (!OS.data) return;
  // aplica localmente primeiro pro feedback instantâneo
  Object.assign(OS.data, patch);
  OS.pendingPatch = { ...(OS.pendingPatch || {}), ...patch };
  // Grava ANTES de tentar a rede: é o disco que garante que nada se perde.
  // ⚠️ COM O QUE ESTÁ EM VOO POR BAIXO. O rascunho no disco é substituído
  // inteiro a cada gravação; se levasse só o `pendingPatch`, o campo que está
  // subindo agora sumiria do aparelho — e se esse envio falhar com o app morto
  // pelo Android, não haveria de onde reenviar. A assinatura do voo fica de
  // fora: ela já está no IndexedDB, e regravar 100 KB a cada tecla não serve.
  const voo = OS.envio && OS.envio.osId === OS.data.id ? OS.envio.patch : null;
  if (voo) {
    const { assinatura_b64, ...vooCampos } = voo;
    _osSalvarRascunho(OS.data.id, { ...vooCampos, ...OS.pendingPatch });
  } else {
    _osSalvarRascunho(OS.data.id, OS.pendingPatch);
  }
  if (OS.saveDebounce) clearTimeout(OS.saveDebounce);
  // ⚠️ COM `.catch()`. `_osEnviarPatchPendente` relança de propósito, para o
  // `finalizarOS` poder abortar antes de fechar a O.S. — mas aqui não há quem
  // pegue, e sem isto cada campo digitado sem sinal virava uma promessa
  // rejeitada sem tratamento. O estado já está na linha do `#osSync`; o erro
  // não precisa escapar de novo por aqui.
  OS.saveDebounce = setTimeout(() => { _osEnviarPatchPendente().catch(() => {}); }, 600);
  atualizarProgresso();
}

// Manda agora o que estiver pendente. Chamado pelo debounce e, de propósito,
// antes de finalizar: sem isso o PATCH atrasado caía numa O.S. já finalizada,
// o backend recusava ("não pode ser editada") e a última edição se perdia.
//
// ⚠️ UM PATCH POR VEZ (26/11/2026). Antes, o debounce disparava um envio novo
// mesmo com o anterior ainda no ar, e isso perdia dado de dois jeitos:
//   1. Dois PATCH em paralelo podem chegar ao servidor fora de ordem — e o
//      último a chegar vence, mesmo sendo o mais VELHO.
//   2. Se o envio velho falhasse por rede depois de o novo ter passado, o
//      `catch` devolvia o velho à fila, e ele subia depois, POR CIMA do novo.
// Os dois produzem exatamente o "preenchi tudo e gravou só uma parte": a
// observação cortada no meio, a assinatura com só a primeira letra (o quadro
// grava a cada traço, então o primeiro envio leva só o começo do nome). Agora
// quem chega com um envio no ar espera ele terminar e manda depois — a ordem
// de chegada é a ordem em que o técnico mexeu.
async function _osEnviarPatchPendente() {
  if (OS.saveDebounce) { clearTimeout(OS.saveDebounce); OS.saveDebounce = null; }
  // Espera o envio em voo (de qualquer O.S.) terminar. Laço, e não `if`: outro
  // que também esperava pode ter acordado antes e começado o envio seguinte.
  while (OS.envio) await OS.envio.promessa.catch(() => {});

  const patch = OS.pendingPatch;
  if (!patch || IS_DEMO || !OS.data) return;
  // Zera para que o que for digitado DURANTE o envio se acumule à parte.
  OS.pendingPatch = null;
  return _osDespachar(OS.data.id, patch);
}

// Sair da tela: o pendente sai da memória NA HORA, junto com o id dele, e sobe
// pela mesma fila. Se ficasse em `OS.pendingPatch` esperando a vez, a próxima
// O.S. aberta o herdaria — e o primeiro campo mexido nela levaria junto os
// campos desta. O disco já tem tudo (ver `salvarOSDebounced`).
function _osEnviarAoSair() {
  if (OS.saveDebounce) { clearTimeout(OS.saveDebounce); OS.saveDebounce = null; }
  const patch = OS.pendingPatch;
  const osId = OS.data && OS.data.id;
  OS.pendingPatch = null;
  if (!patch || !osId || IS_DEMO) return;
  (async () => {
    while (OS.envio) await OS.envio.promessa.catch(() => {});
    await _osDespachar(osId, patch);
  })().catch(() => {});
}

function _osDespachar(osId, patch) {
  const envio = { osId, patch };
  envio.promessa = _osPatchUmaVez(envio).finally(() => {
    if (OS.envio === envio) OS.envio = null;
  });
  OS.envio = envio;
  return envio.promessa;
}

async function _osPatchUmaVez({ osId, patch }) {
  // A tela pode ter mudado durante o voo (o técnico saiu, ou abriu outra O.S.).
  // Daí em diante `OS.pendingPatch` é de OUTRA O.S. e não pode ser misturado a
  // este — era assim que um campo da O.S. anterior ia parar na seguinte.
  const aindaNaTela = () => !!OS.data && OS.data.id === osId;
  if (aindaNaTela()) _osMostrarEstadoEnvio("enviando");

  try {
    // 30 s: a assinatura são ~100 KB, que no 3G fraco levam uns 20 s para subir.
    await api(`/ordens-servico/${osId}`, { method: "PATCH", body: patch, timeoutMs: 30000 });
    if (!aindaNaTela()) {
      // Fora da tela, apagar o rascunho inteiro seria arriscado: pode haver um
      // envio mais novo desta O.S. ainda na fila (o de `_osEnviarAoSair`), e o
      // disco é a única cópia dele até confirmar. Sai só o que foi confirmado.
      _osDescontarConfirmado(osId, patch);
      return;
    }
    // Confirmado. Se nada novo chegou durante o voo, o rascunho já não serve.
    if (OS.pendingPatch) {
      _osSalvarRascunho(osId, OS.pendingPatch);
      // A assinatura confirmada não precisa mais ficar no aparelho (a não ser
      // que uma nova tenha sido colhida durante o voo — aí ela está no patch).
      if (patch.assinatura_b64 !== undefined && OS.pendingPatch.assinatura_b64 === undefined) {
        _osLimparAssinatura(osId);
      }
    } else {
      _osLimparRascunho(osId);
    }
    _osAtualizarEstadoEnvio();
    // Se o campo passou, há rede: é a hora de tentar as fotos da fila também.
    _osEnviarFotosPendentes().catch(() => {});
  } catch (err) {
    if (!aindaNaTela()) {
      // Volta para o disco, por cima do que estiver lá (este envio é o mais
      // novo desta O.S.), e sobe quando ela for reaberta ou finalizada.
      const r = _osLerRascunho(osId);
      _osSalvarRascunho(osId, { ...((r && r.patch) || {}), ...patch });
      console.warn("[os] envio de O.S. fora da tela falhou; fica no aparelho:", err.message);
      throw err;
    }
    // ⚠️ DEVOLVE O PATCH EM VEZ DE DESCARTAR. O que chegou durante o voo entra
    // POR CIMA, porque é mais novo. Com um envio por vez isto é seguro: nada
    // mais novo deste patch pode ter sido confirmado enquanto ele voava.
    OS.pendingPatch = { ...patch, ...(OS.pendingPatch || {}) };
    _osSalvarRascunho(osId, OS.pendingPatch);

    if (ehFalhaDeRede(err)) {
      // Sem sinal: não é erro, é estado. Fica guardado e sai sozinho depois.
      console.warn("[os] sem rede; rascunho guardado:", err.message);
      _osAtualizarEstadoEnvio();
    } else {
      // O servidor recusou. Repetir vai recusar de novo — isto o técnico
      // precisa ver.
      console.warn("[os] auto-save recusado pelo servidor:", err.message);
      _osAtualizarEstadoEnvio();
      showAlert(document.getElementById("osAlert"),
        "Não foi possível salvar: " + err.message, "error");
    }
    throw err; // deixa quem chamou (finalizarOS) abortar antes de fechar a O.S.
  }
}

// Quando o sinal volta, o que estiver guardado sobe sozinho — sem o técnico
// precisar tocar em nada nem saber que existe uma fila.
window.addEventListener("online", () => {
  // ⚠️ AS FINALIZAÇÕES PRIMEIRO, e independentemente de ter O.S. aberta: elas
  // podem ser de O.S. que o técnico fechou horas atrás e já nem lembra. Cada
  // uma sobe os próprios campos e fotos antes de fechar (ver
  // `_osEnviarFinalizacaoPendente`).
  _osSincronizarTudoPendente().catch(() => {});

  if (!OS.data) return;
  // O patch primeiro: ele é pequeno e confirma rápido se a rede voltou mesmo.
  // As fotos saem em seguida — o próprio `_osEnviarPatchPendente` as dispara ao
  // ter sucesso, então aqui só cuidamos do caso "nada de campo pendente".
  if (OS.pendingPatch) _osEnviarPatchPendente().catch(() => {});
  else _osEnviarFotosPendentes().catch(() => {});
});

// ---- Render das seções ----
function renderOSSections() {
  const wrap = document.getElementById("osSections");
  const sections = [
    sectionTipos(),
    sectionBomba(), // "" quando o condomínio não tem bomba etiquetada
    sectionEquipamentos(),
    sectionCorrentes(),
    sectionFotos(),
    sectionPecas(),
    sectionObservacoes(),
    sectionOrcamento(),
    sectionResolucao(),
    sectionRecebidoAssinatura(),
  ];
  wrap.innerHTML = sections.join("");

  // Bind: clique no head abre/fecha
  wrap.querySelectorAll(".os-section-head").forEach((head) => {
    head.addEventListener("click", () => {
      const sec = head.parentElement;
      const wasOpen = sec.classList.contains("is-open");
      sec.classList.toggle("is-open");
      // Canvas da assinatura precisa de dimensões reais — só disponíveis quando a seção está visível
      if (!wasOpen && sec.dataset.section === "recebido") {
        requestAnimationFrame(() => iniciarCanvasAssinatura());
      }
    });
  });

  // Bind: handlers por seção
  bindTipos();
  bindBomba();
  bindEquipamentos();
  bindCorrentes();
  bindFotos();
  bindPecas();
  bindObservacoes();
  bindOrcamento();
  bindResolucao();
  bindRecebidoAssinatura();
  _osMontarEtapas();
  atualizarProgresso();
}

// ════════════════════════════════════════════════════════════════════════
// A O.S. EM QUATRO ETAPAS (26/11/2026, maquete aprovada pelo Pedro)
// ════════════════════════════════════════════════════════════════════════
//
// Eram nove sanfonas fechadas, opcional e obrigatório com o mesmo peso, e as
// fotos no meio. Em produção, 37 de 209 O.S. saíram sem nenhuma foto. Agora o
// formulário segue a ordem do trabalho no local.
//
// ⚠️ AS SEÇÕES SÃO AS MESMAS, COM OS MESMOS IDS E OS MESMOS BINDS. Tudo é
// montado por `renderOSSections` como sempre e só DEPOIS distribuído nas
// etapas (os nós são movidos, não recriados), então o auto-save, o rascunho, a
// fila de fotos e a assinatura não sabem que as etapas existem.
//
// ⚠️ A FOTO MORA EM DUAS ETAPAS (Chegada e Resultado), e é UMA seção só: o
// widget de foto usa ids fixos (`#osFotoTipo`, `#osFotos`…), então não dá para
// ter dois. O nó muda de etapa junto com o técnico, e o tipo da próxima foto
// segue a etapa — antes na Chegada, depois no Resultado.
//
// ⚠️ NADA TRAVA A NAVEGAÇÃO ENTRE ETAPAS. Quem confere o obrigatório é o
// "Conferir e finalizar", que leva até a etapa do que falta.
const OS_ETAPAS = [
  { id: "chegada",   rot: "Chegada",   tit: "Como você encontrou",
    sub: "Fotografe antes de mexer. É o que mostra ao cliente o antes e o depois.",
    secoes: ["fotos"], prox: "Próximo: o serviço" },
  { id: "servico",   rot: "Serviço",   tit: "O que você fez",
    secoes: ["tipos", "bomba", "equipamentos", "correntes", "pecas", "observacoes"], prox: "Próximo: o resultado" },
  { id: "resultado", rot: "Resultado", tit: "Como ficou",
    secoes: ["resolucao", "orcamento", "fotos"], prox: "Próximo: a entrega" },
  { id: "entrega",   rot: "Entrega",   tit: "Entregue ao cliente",
    sub: "Confira o resumo e passe o celular para quem recebeu assinar.",
    secoes: ["resumo", "recebido"] },
];
const OS_FOTO_TIPO_DA_ETAPA = { chegada: "antes", resultado: "depois" };

function _osMontarEtapas() {
  const wrap = document.getElementById("osSections");
  if (!wrap) return;
  const secoes = {};
  wrap.querySelectorAll(":scope > .os-section").forEach((s) => { secoes[s.dataset.section] = s; });

  // O resumo da entrega é uma peça desta tela, não um campo da O.S.
  const resumo = document.createElement("div");
  resumo.className = "os-section is-open os-resumo";
  resumo.dataset.section = "resumo";
  resumo.innerHTML = `<div class="os-section-body" id="osResumo"></div>`;
  secoes.resumo = resumo;

  const frag = document.createDocumentFragment();
  for (const et of OS_ETAPAS) {
    const box = document.createElement("div");
    box.className = "os-etapa";
    box.dataset.etapa = et.id;
    box.hidden = true;
    box.innerHTML = `
      <div class="os-etapa-tit">
        <h3>${escapeHtml(et.tit)}</h3>
        ${et.sub ? `<p>${escapeHtml(et.sub)}</p>` : ""}
      </div>`;
    for (const id of et.secoes) {
      // A foto entra só na Chegada; o `osIrParaEtapa` a leva ao Resultado.
      if (id === "fotos" && et.id !== "chegada") continue;
      const sec = secoes[id];
      if (!sec) continue; // "bomba" não existe em prédio sem bomba etiquetada
      sec.classList.add("is-open");
      box.appendChild(sec);
    }
    frag.appendChild(box);
  }
  wrap.innerHTML = "";
  wrap.appendChild(frag);
  wrap.classList.add("os-em-etapas");
}

// Onde a O.S. abre: na primeira etapa que ainda não tem o essencial. Quem
// volta para uma O.S. pela metade cai onde parou, não na Chegada de novo.
function _osEtapaInicial() {
  const d = OS.data || {};
  if (!(d.fotos || []).length) return "chegada";
  if (!(d.tipos_servico || []).length || !_osObsOk(d.observacoes)) return "servico";
  if (!d.servico_realizado) return "resultado";
  return "entrega";
}

function _osEtapaFeita(id) {
  const d = OS.data || {};
  if (id === "chegada")   return (d.fotos || []).some((f) => f.tipo === "antes") || (d.fotos || []).length > 0;
  if (id === "servico")   return (d.tipos_servico || []).length > 0 && _osObsOk(d.observacoes);
  if (id === "resultado") return !!d.servico_realizado;
  if (id === "entrega")   return !!(d.recebido_nome && (d.assinatura_b64 || d.tem_assinatura));
  return false;
}

function _osRenderPassos() {
  const el = document.getElementById("osPassos");
  if (!el) return;
  el.innerHTML = OS_ETAPAS.map((et) => {
    const cls = et.id === OS.etapa ? "is-agora" : _osEtapaFeita(et.id) ? "is-feito" : "";
    return `<button type="button" class="os-passo ${cls}" data-ir-etapa="${et.id}">${escapeHtml(et.rot)}</button>`;
  }).join("");
}

function osIrParaEtapa(id) {
  const et = OS_ETAPAS.find((e) => e.id === id) || OS_ETAPAS[0];
  OS.etapa = et.id;
  const wrap = document.getElementById("osSections");
  if (!wrap) return;
  // O aviso da etapa anterior ("Selecione pelo menos 1 tipo…") não vale mais
  // aqui. O finalizar que manda o técnico até a etapa escreve o aviso DEPOIS
  // desta chamada, então ele não é apagado.
  const alerta = document.getElementById("osAlert");
  if (alerta) hideAlert(alerta);

  wrap.querySelectorAll(".os-etapa").forEach((b) => { b.hidden = b.dataset.etapa !== et.id; });

  // A foto acompanha a etapa (ver o bloco acima de OS_ETAPAS).
  const tipoFoto = OS_FOTO_TIPO_DA_ETAPA[et.id];
  if (tipoFoto) {
    OS.fotoTipo = tipoFoto;
    const fotos = wrap.querySelector('[data-section="fotos"]');
    const box = wrap.querySelector(`.os-etapa[data-etapa="${et.id}"]`);
    if (fotos && box && fotos.parentElement !== box) box.appendChild(fotos);
    document.querySelectorAll("#osFotoTipo .os-foto-tipo-opt").forEach((b) =>
      b.classList.toggle("is-on", b.dataset.tipo === tipoFoto));
  }

  // O problema do chamado fica no topo, menos na entrega — lá quem olha a
  // tela é o cliente, e o que ele precisa ver é o resumo.
  const prob = document.getElementById("osProblema");
  if (prob) prob.classList.toggle("is-escondido", et.id === "entrega");

  if (et.id === "entrega") {
    _osRenderResumo();
    // O quadro da assinatura só mede certo quando está visível.
    requestAnimationFrame(() => iniciarCanvasAssinatura());
  }

  // Barra de baixo: Voltar · Próximo, e na entrega Voltar · Conferir e finalizar.
  const i = OS_ETAPAS.indexOf(et);
  const voltar = document.getElementById("osEtapaVoltar");
  const prox = document.getElementById("osEtapaProx");
  const fin = document.getElementById("osFinalizar");
  if (voltar) voltar.hidden = i === 0;
  if (prox) {
    prox.hidden = !et.prox;
    const lbl = prox.querySelector(".btn-label");
    if (lbl && et.prox) lbl.textContent = et.prox;
  }
  if (fin) fin.hidden = et.id !== "entrega";
  document.getElementById("osCtaBar")?.classList.toggle("is-primeira", i === 0);

  _osRenderPassos();
  window.scrollTo(0, 0);
}

// O resumo da entrega: o que vai no documento, e o que falta em vermelho.
// Tocar num item que falta leva até a etapa dele.
function _osRenderResumo() {
  const el = document.getElementById("osResumo");
  if (!el || !OS.data) return;
  const d = OS.data;
  const fotos = d.fotos || [];
  const antes = fotos.filter((f) => f.tipo === "antes").length;
  const depois = fotos.filter((f) => f.tipo === "depois").length;
  const outras = fotos.length - antes - depois;
  const tipos = d.tipos_servico || [];
  const itens = Object.values(d.itens_verificados || {}).filter(Boolean).length;
  const res = (OS_RESOLUCAO.find(([k]) => k === d.servico_realizado) || [])[1];
  const exigeFoto = tipos.includes("instalacao_pecas") || tipos.includes("chamado_emergencial");
  const fotoTxt = fotos.length
    ? [antes && `${antes} antes`, depois && `${depois} depois`, outras && `${outras} outra${outras > 1 ? "s" : ""}`].filter(Boolean).join(" · ")
    : "Nenhuma";

  const cel = (rot, val, falta, etapa) => `
    <button type="button" class="os-resumo-cel${falta ? " is-falta" : ""}" data-ir-etapa="${etapa}">
      <small>${rot}</small><b>${escapeHtml(val)}</b>
    </button>`;
  el.innerHTML = `
    <div class="os-resumo-grade">
      ${cel("Fotos", fotoTxt, exigeFoto && !fotos.length, "chegada")}
      ${cel("Serviço", tipos.length ? `${tipos.length} tipo${tipos.length > 1 ? "s" : ""}` : "Falta marcar", !tipos.length, "servico")}
      ${cel("Equipamentos", itens ? `${itens} verificado${itens > 1 ? "s" : ""}` : "Nenhum", false, "servico")}
      ${cel("Resultado", res || "Falta marcar", !res, "resultado")}
      ${cel("Peças", (d.pecas || []).length ? `${d.pecas.length}` : "Nenhuma", false, "servico")}
      ${cel("Orçamento", d.orcamento_necessario ? "Sim" : "Não", false, "resultado")}
    </div>`;
}

document.getElementById("osSections")?.addEventListener("click", (e) => {
  const ir = e.target.closest("[data-ir-etapa]");
  if (ir) osIrParaEtapa(ir.dataset.irEtapa);
});
document.getElementById("osPassos")?.addEventListener("click", (e) => {
  const ir = e.target.closest("[data-ir-etapa]");
  if (ir) osIrParaEtapa(ir.dataset.irEtapa);
});
document.getElementById("osEtapaProx")?.addEventListener("click", () => {
  const i = OS_ETAPAS.findIndex((et) => et.id === OS.etapa);
  if (i >= 0 && i < OS_ETAPAS.length - 1) osIrParaEtapa(OS_ETAPAS[i + 1].id);
});
document.getElementById("osEtapaVoltar")?.addEventListener("click", () => {
  const i = OS_ETAPAS.findIndex((et) => et.id === OS.etapa);
  if (i > 0) osIrParaEtapa(OS_ETAPAS[i - 1].id);
});

function sectionTemplate({ id, title, subtitle, required, complete, body, open }) {
  return `
    <div class="os-section${complete ? " is-complete" : ""}${open ? " is-open" : ""}" data-section="${id}">
      <button type="button" class="os-section-head">
        <div class="os-section-icon">
          ${complete
            ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
            : `<span style="font-size:11px;font-weight:800">${OS_SECTION_NUMBER[id] || "•"}</span>`}
        </div>
        <div class="os-section-title">
          ${title}
          ${subtitle ? `<small>${subtitle}</small>` : ""}
        </div>
        ${required && !complete ? `<span class="os-section-required">Obrig.</span>` : ""}
        <svg class="os-section-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>
      <div class="os-section-body">${body}</div>
    </div>`;
}

const OS_SECTION_NUMBER = {
  tipos: "1", equipamentos: "2", correntes: "3", fotos: "4",
  pecas: "5", observacoes: "6", resolucao: "7", recebido: "8",
};

// ---- Seção 1: Tipos de serviço ----
function sectionTipos() {
  const tipos = OS.data.tipos_servico || [];
  return sectionTemplate({
    id: "tipos",
    title: "Tipos de serviço",
    subtitle: tipos.length ? `${tipos.length} selecionado${tipos.length > 1 ? "s" : ""}` : "Toque pra selecionar",
    required: true,
    complete: tipos.length > 0,
    open: tipos.length === 0,
    body: `
      <div class="os-chips" id="osChips">
        ${OS_TIPOS.map(([k, lbl]) => `
          <button type="button" class="os-chip ${tipos.includes(k) ? "is-on" : ""}" data-tipo="${k}">${escapeHtml(lbl)}</button>
        `).join("")}
      </div>`,
  });
}
function bindTipos() {
  document.getElementById("osChips")?.addEventListener("click", (e) => {
    const chip = e.target.closest(".os-chip");
    if (!chip) return;
    const k = chip.dataset.tipo;
    const set = new Set(OS.data.tipos_servico || []);
    if (set.has(k)) set.delete(k); else set.add(k);
    chip.classList.toggle("is-on");
    salvarOSDebounced({ tipos_servico: [...set] });
    // atualiza badge "X selecionados" e estado complete
    const sub = chip.closest(".os-section").querySelector(".os-section-title small");
    if (sub) {
      const n = [...set].length;
      sub.textContent = n ? `${n} selecionado${n > 1 ? "s" : ""}` : "Toque pra selecionar";
    }
    chip.closest(".os-section").classList.toggle("is-complete", set.size > 0);
  });
}

// ---- Seção "Bomba atendida" (vínculo com a etiqueta) ----
//
// É o `equipamento_id` da O.S. (migration 072), e ele paga duas contas que só
// existem se o técnico apontar a bomba aqui:
//
//   1. o orçamento nascido desta O.S. chega na bancada já colado no
//      equipamento — `_garantirOrcamentoDaOs` (admin.routes.js) propaga o
//      vínculo e ADOTA um pedido que a bancada já tenha aberto pela etiqueta,
//      em vez de abrir um segundo pro mesmo serviço;
//   2. a O.S. entra no histórico da ficha (`GET /equipamentos/:id`), que é o
//      que sustenta o contador de idas à oficina — o número que justifica
//      trocar a bomba em vez de consertar de novo.
//
// ⚠️ NÃO confundir com "Equipamentos verificados", a seção logo abaixo: aquela
// é checklist genérico (comando elétrico, bombas de recalque...) e vive em
// `itens_verificados`. Esta aponta UMA bomba do cadastro, a da etiqueta.
//
// ⚠️ SÓ APARECE se o condomínio tiver bomba etiquetada (ou se a O.S. já tiver
// uma vinculada). Sem essa condição, todo prédio sem etiqueta ganharia uma
// seção vazia — e em 31/08/2026 isso é todo prédio: `equipamentos` ainda está
// zerada em produção. A seção nasce no dia em que as etiquetas subirem.
//
// Fica sem número (marcador "•") de propósito, como a de orçamento: as duas são
// opcionais, e `atualizarProgresso` conta 7 seções com lógica de completude —
// uma oitava marcando `complete` empurraria a barra além de 100%.
function _osTemSecaoBomba() {
  return OS.equipamentos.length > 0 || !!OS.data?.equipamento_id;
}

// Mesmo formato do painel (`_eqFormatarCodigo` no admin.js): 8 dígitos viram
// XXXX-XXXX, que é como o código está impresso na etiqueta.
function _osCodigoEquipamento(codigo) {
  const s = String(codigo || "");
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
}

function _osNomeEquipamento(eq) {
  return eq.apelido
    || [eq.marca, eq.modelo].filter(Boolean).join(" ")
    || (eq.tipo ? eq.tipo[0].toUpperCase() + eq.tipo.slice(1) : "Equipamento");
}

function _osRotuloEquipamento(eq) {
  const base = `${_osCodigoEquipamento(eq.codigo)} · ${_osNomeEquipamento(eq)}`;
  return eq.fora_do_condominio ? `${base} (outro condomínio)` : base;
}

function sectionBomba() {
  if (!_osTemSecaoBomba()) return "";

  const atual = OS.data.equipamento_id;
  const escolhida = OS.equipamentos.find((eq) => String(eq.id) === String(atual));

  return sectionTemplate({
    id: "bomba",
    title: "Bomba atendida",
    subtitle: escolhida ? _osRotuloEquipamento(escolhida) : "Opcional — liga a O.S. à etiqueta",
    required: false,
    complete: false,
    body: `
      <div class="os-corrente-label" style="text-align:left;margin-bottom:6px">
        Qual bomba etiquetada esta O.S. atendeu
      </div>
      <select class="input os-select" id="osBomba">
        <option value="">Não vinculada</option>
        ${OS.equipamentos.map((eq) => `
          <option value="${eq.id}" ${String(eq.id) === String(atual) ? "selected" : ""}>
            ${escapeHtml(_osRotuloEquipamento(eq))}
          </option>`).join("")}
      </select>`,
  });
}

function bindBomba() {
  const sel = document.getElementById("osBomba");
  if (!sel) return;
  sel.addEventListener("change", () => {
    // String vazia vira null, não 0: o PATCH trata `equipamento_id: null` como
    // "desvincular" e Number("") daria 0, que não é id de bomba nenhuma.
    const id = sel.value ? Number(sel.value) : null;
    salvarOSDebounced({ equipamento_id: id });

    const sec = sel.closest(".os-section");
    const sub = sec?.querySelector(".os-section-title small");
    if (sub) {
      const eq = OS.equipamentos.find((x) => String(x.id) === String(id));
      sub.textContent = eq ? _osRotuloEquipamento(eq) : "Opcional — liga a O.S. à etiqueta";
    }
  });
}

// ---- Seção 2: Equipamentos verificados ----
function sectionEquipamentos() {
  const it = OS.data.itens_verificados || {};
  const checked = OS_EQUIPAMENTOS.filter(([k]) => it[k]).length;
  return sectionTemplate({
    id: "equipamentos",
    title: "Equipamentos verificados",
    subtitle: checked ? `${checked} verificado${checked > 1 ? "s" : ""}` : "Marque o que foi verificado",
    required: false,
    complete: checked > 0,
    body: `
      <div id="osEquipamentos" style="padding-top:6px">
        ${OS_EQUIPAMENTOS.map(([k, lbl]) => `
          <label class="os-switch-row">
            <span class="os-switch-label">${escapeHtml(lbl)}</span>
            <span class="os-switch">
              <input type="checkbox" data-eq="${k}" ${it[k] ? "checked" : ""}>
              <span class="os-switch-slider"></span>
            </span>
          </label>
        `).join("")}
      </div>`,
  });
}
function bindEquipamentos() {
  document.getElementById("osEquipamentos")?.addEventListener("change", (e) => {
    const input = e.target.closest('input[type="checkbox"][data-eq]');
    if (!input) return;
    const it = { ...(OS.data.itens_verificados || {}) };
    if (input.checked) it[input.dataset.eq] = true;
    else delete it[input.dataset.eq];
    salvarOSDebounced({ itens_verificados: it });
    const n = Object.keys(it).filter((k) => it[k]).length;
    const sec = input.closest(".os-section");
    const sub = sec.querySelector(".os-section-title small");
    if (sub) sub.textContent = n ? `${n} verificado${n > 1 ? "s" : ""}` : "Marque o que foi verificado";
    sec.classList.toggle("is-complete", n > 0);
  });
}

// ---- Seção 3: Correntes elétricas ----
function sectionCorrentes() {
  const c = OS.data.correntes || {};
  const tipo = c.tipo || "";
  const v = c.valores || [];
  return sectionTemplate({
    id: "correntes",
    title: "Correntes elétricas",
    subtitle: tipo ? `${tipo.toUpperCase()} · ${v.filter(Boolean).join(" / ")} A` : "Mono / Bi / Tri",
    required: false,
    complete: tipo && v.some((x) => x != null && x !== ""),
    body: `
      <div class="os-radio-group" id="osCorTipo">
        ${["mono","bi","tri"].map((t) => `
          <label class="os-radio">
            <input type="radio" name="osCorTipo" value="${t}" ${tipo === t ? "checked" : ""}>
            <span class="os-radio-label">${t.toUpperCase()}</span>
          </label>`).join("")}
      </div>
      <div class="os-correntes-inputs" id="osCorVals">
        ${[0,1,2].map((i) => `
          <div>
            <input type="text" inputmode="decimal" autocomplete="off" class="input os-corrente-input"
                   data-idx="${i}" placeholder="0,0"
                   value="${v[i] != null ? String(v[i]).replace(".", ",") : ""}">
          </div>`).join("")}
      </div>`,
  });
}
function bindCorrentes() {
  const aplicar = () => {
    const tipo = document.querySelector('#osCorTipo input:checked')?.value || null;
    const inputs = document.querySelectorAll('#osCorVals input');
    const lim = tipo === "mono" ? 1 : tipo === "bi" ? 2 : 3;
    inputs.forEach((inp, i) => {
      inp.disabled = !tipo || i >= lim;
      // Sem tipo a seção inteira volta ao zero: limpar só os índices acima do
      // limite deixaria números visíveis (desabilitados) de um tipo que foi
      // desmarcado, dando a impressão de que a medição continua registrada.
      if (!tipo || i >= lim) inp.value = "";
    });
    // ⚠️ VÍRGULA (26/11/2026). Era `type="number"`, e no Android o "8,5" que o
    // técnico digita no teclado brasileiro APARECE no campo mas o `value` lido
    // é "" — a corrente ia para o banco como null. Em produção, 121 de 124 O.S.
    // com o tipo marcado (mono/tri) tinham TODOS os valores vazios; as 3 que
    // sobreviveram eram inteiros ou com ponto. Agora é texto, com teclado
    // numérico, e a vírgula vira ponto aqui. O que não for número fica marcado
    // em vermelho em vez de sumir calado.
    const valores = [...inputs].map((inp) => {
      const s = inp.value.trim().replace(",", ".");
      const n = s === "" ? null : Number(s);
      const invalido = n !== null && !Number.isFinite(n);
      inp.classList.toggle("is-invalido", invalido);
      return invalido ? null : n;
    });
    const correntes = tipo ? { tipo, valores: valores.slice(0, lim) } : null;
    salvarOSDebounced({ correntes });
    // atualiza subtitle + complete
    const sec = document.querySelector('[data-section="correntes"]');
    const sub = sec.querySelector(".os-section-title small");
    if (correntes && correntes.valores.some((x) => x != null)) {
      sub.textContent = `${tipo.toUpperCase()} · ${correntes.valores.filter((x) => x != null).join(" / ")} A`;
      sec.classList.add("is-complete");
    } else {
      sub.textContent = "Mono / Bi / Tri";
      sec.classList.remove("is-complete");
    }
  };
  // Radio não desmarca sozinho — uma vez tocado, o técnico ficava preso a um
  // tipo de corrente que talvez tenha sido clicado por engano (a seção é
  // opcional, então "nenhum" é um estado legítimo). Aqui o clique no item já
  // selecionado desmarca. `tipoAtual` guarda o estado ANTES do clique, porque
  // no momento em que o handler roda o navegador já marcou o radio.
  let tipoAtual = document.querySelector('#osCorTipo input:checked')?.value || null;
  document.querySelectorAll('#osCorTipo input').forEach((r) => {
    r.addEventListener("click", () => {
      if (r.value === tipoAtual) {
        r.checked = false;
        tipoAtual = null;
      } else {
        tipoAtual = r.value;
      }
      // Desmarcar via script não dispara "change", então chamamos direto.
      aplicar();
    });
  });
  document.querySelectorAll('#osCorVals input').forEach((i) => i.addEventListener("input", aplicar));
  // estado inicial: desabilita campos não usados
  aplicar();
}

// ---- Seção 4: Fotos ----
function sectionFotos() {
  const fotos = OS.data.fotos || [];
  return sectionTemplate({
    id: "fotos",
    title: "Fotos",
    subtitle: fotos.length ? `${fotos.length} foto${fotos.length > 1 ? "s" : ""}` : "Antes / Depois / Geral",
    required: false,
    complete: fotos.length > 0,
    body: `
      <div class="os-foto-tipo-picker" id="osFotoTipo">
        ${OS_FOTO_TIPOS.map((t) => `
          <button type="button" class="os-foto-tipo-opt ${t === (OS.fotoTipo || "geral") ? "is-on" : ""}" data-tipo="${t}">${t}</button>
        `).join("")}
      </div>
      <div class="os-foto-list" id="osFotos">
        ${fotos.map(renderFotoCard).join("")}
        <button type="button" class="os-foto-add" id="osFotoAddBtn">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
          Foto
        </button>
      </div>
      <input type="file" accept="image/*" capture="environment" id="osFotoInputCamera" hidden>
      <input type="file" accept="image/*" id="osFotoInputGaleria" hidden>`,
  });
}
function renderFotoCard(f) {
  // A foto pendente aparece igual às outras, com um selo dizendo que ainda não
  // subiu. Escondê-la faria o técnico tirar de novo achando que perdeu.
  return `
    <div class="os-foto${f.pendente ? " is-pendente" : ""}" data-foto-id="${escapeHtml(String(f.id))}">
      <img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.tipo || "")}">
      ${f.tipo ? `<span class="os-foto-tipo">${escapeHtml(f.tipo)}</span>` : ""}
      ${f.pendente ? `<span class="os-foto-pend">na fila</span>` : ""}
      <button type="button" class="os-foto-del" aria-label="Remover">×</button>
    </div>`;
}
function bindFotos() {
  // Picker de tipo (antes/depois/geral) — afeta as próximas fotos enviadas
  document.querySelectorAll("#osFotoTipo .os-foto-tipo-opt").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#osFotoTipo .os-foto-tipo-opt")
        .forEach((x) => x.classList.remove("is-on"));
      b.classList.add("is-on");
    });
  });

  // Botão principal → chooser câmera / galeria
  document.getElementById("osFotoAddBtn")?.addEventListener("click", _mostrarFotoChooser);
  // Input câmera (capture="environment") e galeria (sem capture) — separados para
  // garantir que o usuário sempre tenha as duas opções no Android WebView.
  document.getElementById("osFotoInputCamera")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (f) _uploadFotoFile(f);
  });
  document.getElementById("osFotoInputGaleria")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (f) _uploadFotoFile(f);
  });

  // Remover foto
  document.getElementById("osFotos")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".os-foto-del");
    if (!btn) return;
    const card = btn.closest(".os-foto");
    // ⚠️ NÃO converter para Number. A foto que ainda está na fila tem id LOCAL
    // ("loc_…"), e `Number("loc_…")` é NaN — o filtro abaixo não removeria
    // nada e o DELETE iria para `/fotos/NaN`. Comparação é por string.
    const id = card.dataset.fotoId;
    if (!confirm("Remover esta foto?")) return;
    try {
      if (_ehFotoLocal(id)) {
        // Nunca chegou ao servidor: sai só da fila.
        await _idbDel("fotos", id);
        OS.fotosPendentes = await _osLerFotosPendentes(OS.data.id);
      } else if (!IS_DEMO) {
        await api(`/ordens-servico/${OS.data.id}/fotos/${id}`, { method: "DELETE" });
      }
      OS.data.fotos = OS.data.fotos.filter((f) => String(f.id) !== id);
      card.remove();
      const sec = document.querySelector('[data-section="fotos"]');
      const n = OS.data.fotos.length;
      const sub = sec.querySelector(".os-section-title small");
      if (sub) sub.textContent = n ? `${n} foto${n > 1 ? "s" : ""}` : "Antes / Depois / Geral";
      sec.classList.toggle("is-complete", n > 0);
      atualizarProgresso();
    } catch (err) {
      showAlert(document.getElementById("osAlert"),
        "Falha ao remover: " + (err?.message || "erro desconhecido"), "error");
    }
  });
}

async function _uploadFotoFile(file) {
  const tipo = document.querySelector("#osFotoTipo .os-foto-tipo-opt.is-on")?.dataset.tipo || "geral";
  const btn = document.getElementById("osFotoAddBtn");
  const _SVG_CAMERA = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
  if (btn) { btn.disabled = true; btn.innerHTML = `${_SVG_CAMERA} Enviando…`; }

  try {
    const dataUrl = await comprimirFoto(file, 1200, 0.72);

    if (IS_DEMO) {
      OS.data.fotos.push({ id: Date.now(), url: dataUrl, tipo });
    } else {
      try {
        const created = await api(`/ordens-servico/${OS.data.id}/fotos/upload`, {
          method: "POST",
          body: { image_base64: dataUrl, tipo },
        });
        OS.data.fotos.push(created);
      } catch (err) {
        // ⚠️ SEM SINAL A FOTO NÃO SE PERDE: vai para a fila do IndexedDB e
        // aparece na tela marcada como pendente. Antes disto ela era descartada
        // com um alerta vermelho, e o técnico tinha de voltar ao local para
        // tirar de novo — quando dava.
        if (!ehFalhaDeRede(err)) throw err; // recusa do servidor: mostra o erro
        const reg = await _osEnfileirarFoto(OS.data.id, dataUrl, tipo);
        OS.data.fotos.push({ id: reg.localId, url: dataUrl, tipo, pendente: true });
        OS.fotosPendentes = await _osLerFotosPendentes(OS.data.id);
      }
    }

    _osRerenderFotos();
    _osAtualizarEstadoEnvio();
  } catch (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = `${_SVG_CAMERA} Foto`; }
    showAlert(document.getElementById("osAlert"),
      "Falha ao enviar foto: " + (err?.message || "erro desconhecido"), "error");
  }
}

function _mostrarFotoChooser() {
  const existing = document.getElementById("osFotoSrcSheet");
  if (existing) { existing.remove(); return; }
  const sheet = document.createElement("div");
  sheet.id = "osFotoSrcSheet";
  sheet.className = "os-foto-src-sheet";
  sheet.innerHTML = `
    <div class="os-foto-src-backdrop"></div>
    <div class="os-foto-src-body">
      <button type="button" class="os-foto-src-btn" data-src="camera">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        Câmera
      </button>
      <button type="button" class="os-foto-src-btn" data-src="galeria">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        Galeria
      </button>
    </div>`;
  document.body.appendChild(sheet);
  sheet.querySelector(".os-foto-src-backdrop").addEventListener("click", () => sheet.remove());
  sheet.querySelectorAll(".os-foto-src-btn").forEach((b) => {
    b.addEventListener("click", () => {
      sheet.remove();
      const id = b.dataset.src === "camera" ? "osFotoInputCamera" : "osFotoInputGaleria";
      document.getElementById(id)?.click();
    });
  });
}

// Compressão de imagem via canvas. Retorna data URL JPEG.
async function comprimirFoto(file, maxDim, quality) {
  const img = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Falha ao carregar a imagem"));
      i.src = r.result;
    };
    r.onerror = () => reject(new Error("Falha ao ler o arquivo"));
    r.readAsDataURL(file);
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = width / height;
    if (ratio >= 1) { width = maxDim; height = Math.round(maxDim / ratio); }
    else            { height = maxDim; width  = Math.round(maxDim * ratio); }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

// ---- Seção 5: Peças usadas ----
function sectionPecas() {
  const pecas = OS.data.pecas || [];
  return sectionTemplate({
    id: "pecas",
    title: "Peças usadas / substituídas",
    subtitle: pecas.length ? `${pecas.length} item${pecas.length > 1 ? "s" : ""}` : "Opcional",
    required: false,
    complete: false, // peça é opcional, não marca como completa
    body: `
      <div id="osPecas">
        ${pecas.map(renderPeca).join("")}
      </div>
      <button type="button" class="btn btn-sm os-peca-add" id="osPecaAdd">+ Adicionar peça</button>`,
  });
}
function renderPeca(p) {
  return `
    <div class="os-peca" data-peca-id="${p.id}">
      <input class="input" type="text" data-f="descricao" placeholder="Descrição" value="${escapeHtml(p.descricao || "")}">
      <input class="input" type="number" min="1" data-f="quantidade" placeholder="Qtd" value="${p.quantidade || 1}">
      <button type="button" class="os-peca-del" aria-label="Remover">×</button>
    </div>`;
}
function bindPecas() {
  document.getElementById("osPecaAdd")?.addEventListener("click", async () => {
    const desc = "Nova peça";
    let novaPeca;
    if (IS_DEMO) {
      novaPeca = { id: Date.now(), descricao: desc, quantidade: 1 };
    } else {
      novaPeca = await api(`/ordens-servico/${OS.data.id}/pecas`, {
        method: "POST",
        body: { descricao: desc, quantidade: 1 },
      });
    }
    OS.data.pecas.push(novaPeca);
    document.getElementById("osPecas").insertAdjacentHTML("beforeend", renderPeca(novaPeca));
    const sec = document.querySelector('[data-section="pecas"]');
    const sub = sec.querySelector(".os-section-title small");
    if (sub) sub.textContent = `${OS.data.pecas.length} item${OS.data.pecas.length > 1 ? "s" : ""}`;
  });

  const wrap = document.getElementById("osPecas");
  if (!wrap) return;

  // Excluir
  wrap.addEventListener("click", async (e) => {
    const del = e.target.closest(".os-peca-del");
    if (!del) return;
    const row = del.closest(".os-peca");
    const id = Number(row.dataset.pecaId);
    if (!confirm("Remover esta peça?")) return;
    if (!IS_DEMO) {
      try {
        await api(`/ordens-servico/${OS.data.id}/pecas/${id}`, { method: "DELETE" });
      } catch (err) {
        showAlert(document.getElementById("osAlert"), err.message, "error");
        return;
      }
    }
    OS.data.pecas = OS.data.pecas.filter((p) => p.id !== id);
    row.remove();
    const sec = document.querySelector('[data-section="pecas"]');
    const sub = sec.querySelector(".os-section-title small");
    if (sub) sub.textContent = OS.data.pecas.length
      ? `${OS.data.pecas.length} item${OS.data.pecas.length > 1 ? "s" : ""}` : "Opcional";
  });

  // Edição inline: PATCH /pecas/:id debounced (600ms, igual aos outros campos)
  wrap.addEventListener("input", (e) => {
    const input = e.target.closest(".os-peca [data-f]");
    if (!input) return;
    const row = input.closest(".os-peca");
    const pecaId = Number(row.dataset.pecaId);
    const field = input.dataset.f; // "descricao" | "quantidade"

    let valor = input.value;
    if (field === "quantidade") {
      const q = Number(valor);
      if (!Number.isInteger(q) || q <= 0) return; // ignora valor inválido até virar válido
      valor = q;
    } else if (field === "descricao") {
      // permite digitar livre; só não envia se ficar vazio (servidor rejeita)
      if (!String(valor).trim()) return;
    }

    // aplica localmente pro feedback instantâneo
    const p = OS.data.pecas.find((x) => x.id === pecaId);
    if (p) p[field] = valor;

    if (IS_DEMO) return;

    OS.pecaDebounce = OS.pecaDebounce || new Map();
    const key = `${pecaId}:${field}`;
    if (OS.pecaDebounce.has(key)) clearTimeout(OS.pecaDebounce.get(key));
    OS.pecaDebounce.set(
      key,
      setTimeout(async () => {
        try {
          await api(`/ordens-servico/${OS.data.id}/pecas/${pecaId}`, {
            method: "PATCH",
            body: { [field]: valor },
          });
        } catch (err) {
          console.warn("[os] auto-save peça falhou:", err.message);
          showAlert(document.getElementById("osAlert"),
            "Não foi possível salvar a peça: " + err.message, "error");
        }
      }, 600)
    );
  });
}

// ---- Seção 6: Observações ----
// ⚠️ OBRIGATÓRIA DESDE 30/11/2026 (pedido do Pedro): o que foi feito, com pelo
// menos OS_OBS_MIN caracteres. O servidor recusa a finalização sem isso
// (POST /ordens-servico/:id/finalizar) — este mínimo tem de bater com o dele.
const OS_OBS_MIN = 10;
const _osObsOk = (t) => String(t || "").trim().length >= OS_OBS_MIN;
const _osObsSub = (t) => {
  const n = String(t || "").trim().length;
  return !n ? `O que foi feito (mínimo ${OS_OBS_MIN} caracteres)` : n < OS_OBS_MIN ? `Faltam ${OS_OBS_MIN - n} caracteres` : `${n} caracteres`;
};
function sectionObservacoes() {
  const obs = OS.data.observacoes || "";
  return sectionTemplate({
    id: "observacoes",
    title: "Observações",
    subtitle: _osObsSub(obs),
    required: true,
    complete: _osObsOk(obs),
    body: `<textarea class="os-textarea" id="osObs" maxlength="2000" placeholder="O que foi feito no atendimento, peças encontradas, recomendações...">${escapeHtml(obs)}</textarea>`,
  });
}
function bindObservacoes() {
  const ta = document.getElementById("osObs");
  if (!ta) return;
  ta.addEventListener("input", () => {
    salvarOSDebounced({ observacoes: ta.value });
    const sec = document.querySelector('[data-section="observacoes"]');
    const sub = sec.querySelector(".os-section-title small");
    if (sub) sub.textContent = _osObsSub(ta.value);
    sec.classList.toggle("is-complete", _osObsOk(ta.value));
    const obrig = sec.querySelector(".os-section-required");
    if (obrig) obrig.hidden = _osObsOk(ta.value);
    _osRenderPassos();
  });
}

// ---- Seção 7: Orçamento (opcional) ----
function sectionOrcamento() {
  const need = !!OS.data.orcamento_necessario;
  const obs = OS.data.orcamento_observacoes || "";
  return sectionTemplate({
    id: "orcamento",
    title: "Orçamento",
    subtitle: need
      ? (obs ? `Sim — ${obs.length} caracteres` : "Sim — sem observações")
      : "Opcional",
    required: false,
    complete: false,
    body: `
      <label class="os-switch-row">
        <span class="os-switch-label">Necessário orçamento?</span>
        <span class="os-switch">
          <input type="checkbox" id="osOrcNeed" ${need ? "checked" : ""}>
          <span class="os-switch-slider"></span>
        </span>
      </label>
      <div id="osOrcBox" ${need ? "" : "hidden"} style="margin-top:10px">
        <div class="os-corrente-label" style="text-align:left;margin-bottom:6px">
          Explique o que encontrou e o que precisa de orçamento
        </div>
        <textarea class="os-textarea" id="osOrcObs" maxlength="4000"
          placeholder="Ex: bomba 1 com vedação danificada, precisa trocar pressostato e selo mecânico. Sugiro substituição completa. Tempo estimado 4h.">${escapeHtml(obs)}</textarea>
      </div>`,
  });
}
function bindOrcamento() {
  const toggle = document.getElementById("osOrcNeed");
  const box = document.getElementById("osOrcBox");
  const ta = document.getElementById("osOrcObs");
  if (!toggle) return;

  function atualizarSubtitle() {
    const sec = document.querySelector('[data-section="orcamento"]');
    const sub = sec.querySelector(".os-section-title small");
    if (!sub) return;
    if (!toggle.checked) sub.textContent = "Opcional";
    else if (ta && ta.value) sub.textContent = `Sim — ${ta.value.length} caracteres`;
    else sub.textContent = "Sim — sem observações";
  }

  toggle.addEventListener("change", () => {
    if (box) box.hidden = !toggle.checked;
    salvarOSDebounced({
      orcamento_necessario: toggle.checked,
      // limpa observações ao desmarcar
      ...(toggle.checked ? {} : { orcamento_observacoes: null }),
    });
    if (!toggle.checked && ta) ta.value = "";
    atualizarSubtitle();
  });

  ta?.addEventListener("input", () => {
    salvarOSDebounced({ orcamento_observacoes: ta.value });
    atualizarSubtitle();
  });
}

// ---- Seção 8: Resolução ----
function sectionResolucao() {
  const sr = OS.data.servico_realizado;
  const ret = OS.data.necessario_retorno;
  const dt = OS.data.retorno_sugerido_em || "";
  return sectionTemplate({
    id: "resolucao",
    title: "Resolução",
    subtitle: sr ? OS_RESOLUCAO.find(([k]) => k === sr)?.[1] : "Como ficou o serviço?",
    required: true,
    complete: !!sr,
    body: `
      <div class="os-radio-group os-radio-col" id="osResRadio">
        ${OS_RESOLUCAO.map(([k, lbl]) => `
          <label class="os-radio">
            <input type="radio" name="osRes" value="${k}" ${sr === k ? "checked" : ""}>
            <span class="os-radio-label">${escapeHtml(lbl)}<small>${escapeHtml(OS_RESOLUCAO_DICA[k] || "")}</small></span>
          </label>`).join("")}
      </div>
      <label class="os-switch-row" style="margin-top:12px">
        <span class="os-switch-label">Necessário retorno?</span>
        <span class="os-switch">
          <input type="checkbox" id="osRet" ${ret ? "checked" : ""}>
          <span class="os-switch-slider"></span>
        </span>
      </label>
      <div id="osRetDateBox" ${ret ? "" : "hidden"}>
        <div class="os-corrente-label" style="margin-top:8px;text-align:left">Data sugerida</div>
        <input type="date" class="input" id="osRetDate" value="${dt}">
      </div>`,
  });
}
function bindResolucao() {
  document.querySelectorAll('#osResRadio input').forEach((r) => {
    r.addEventListener("change", () => {
      const v = document.querySelector('#osResRadio input:checked')?.value || null;
      salvarOSDebounced({ servico_realizado: v });
      const sec = document.querySelector('[data-section="resolucao"]');
      const sub = sec.querySelector(".os-section-title small");
      if (sub) sub.textContent = OS_RESOLUCAO.find(([k]) => k === v)?.[1] || "Como ficou o serviço?";
      sec.classList.toggle("is-complete", !!v);
    });
  });
  document.getElementById("osRet")?.addEventListener("change", (e) => {
    document.getElementById("osRetDateBox").hidden = !e.target.checked;
    salvarOSDebounced({
      necessario_retorno: e.target.checked,
      retorno_sugerido_em: e.target.checked ? (document.getElementById("osRetDate")?.value || null) : null,
    });
  });
  document.getElementById("osRetDate")?.addEventListener("change", (e) => {
    salvarOSDebounced({ retorno_sugerido_em: e.target.value || null });
  });
}

// ---- Assinatura: o quadro tem TINTA de verdade? (05/10/2026) ----
//
// ⚠️ O DEFEITO QUE ISTO FECHA: a OS-2026-0139 foi finalizada com um PNG
// transparente no lugar da assinatura, e a 0069 com um ponto. O canvas reabria
// LIMPO (redimensionar apaga o desenho; a imagem salva vem depois, pela rede, e
// no subsolo às vezes não vem) mas `OS.sign.hasInk` já nascia `true` só porque
// o servidor dizia `tem_assinatura`. Daí um toque qualquer no quadro — rolando
// a tela, por exemplo — caía no `end()`, que fotografava o canvas vazio e
// gravava POR CIMA da assinatura verdadeira. A tela cheia tinha a mesma falha
// no "Confirmar".
//
// A regra agora: só grava quem TRAÇOU naquele gesto, e só se o quadro inteiro
// tiver tinta suficiente. Toque sem traço não grava nada.
//
// ⚠️ O CORTE É O MESMO DO BACKEND (src/services/assinatura-tinta.service.js),
// medido nas 110 O.S. de produção. Mudou lá, muda aqui.
const ASSIN_TINTA_MIN_PCT = 0.3;
const ASSIN_EXTENSAO_MIN  = 0.15;

function _assinaturaTemTinta(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return false;
  const w = canvas.width, h = canvas.height;
  let data;
  try {
    data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  } catch { return true; } // sem como medir: o backend confere
  let tinta = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        tinta++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const extensao = x1 < 0 ? 0 : Math.max((x1 - x0 + 1) / w, (y1 - y0 + 1) / h);
  return (tinta / (w * h)) * 100 >= ASSIN_TINTA_MIN_PCT && extensao >= ASSIN_EXTENSAO_MIN;
}

// A assinatura já salva desta O.S., da memória ou do servidor (o GET /:id só
// traz o booleano). Devolve null se não houver ou se não deu para baixar.
async function _osObterAssinatura() {
  if (OS.data.assinatura_b64) return OS.data.assinatura_b64;
  if (IS_DEMO || !OS.data.tem_assinatura) return null;
  const r = await api(`/ordens-servico/${OS.data.id}/assinatura`);
  if (!r?.assinatura_b64) return null;
  OS.data.assinatura_b64 = r.assinatura_b64; // cacheia pra não rebaixar
  return r.assinatura_b64;
}

// ---- Seção 8: Quem recebeu + Assinatura ----
function sectionRecebidoAssinatura() {
  const nome = OS.data.recebido_nome || "";
  const tipo = OS.data.recebido_tipo || "";
  const tem = !!(OS.data.assinatura_b64 || OS.data.tem_assinatura);
  return sectionTemplate({
    id: "recebido",
    title: "Quem recebeu + Assinatura",
    subtitle: tem && nome ? `${nome}` : "Toque pra assinar",
    required: true,
    complete: tem && nome && tipo,
    body: `
      <div class="os-recebido-grid">
        <input class="input" type="text" id="osRecNome" placeholder="Nome de quem recebeu" value="${escapeHtml(nome)}">
        <div class="os-radio-group" id="osRecTipo">
          ${OS_RECEBIDO_TIPOS.map(([k, lbl]) => `
            <label class="os-radio">
              <input type="radio" name="osRecTipo" value="${k}" ${tipo === k ? "checked" : ""}>
              <span class="os-radio-label">${escapeHtml(lbl)}</span>
            </label>`).join("")}
        </div>
      </div>

      <div class="os-corrente-label" style="text-align:left;margin-top:14px">Assinatura</div>
      <div class="os-sign-wrap ${tem ? "has-signature" : ""}" id="osSignWrap">
        <canvas class="os-sign-canvas" id="osSignCanvas"></canvas>
        <div class="os-sign-hint">Assine aqui com o dedo</div>
      </div>
      <div class="os-sign-actions">
        <button type="button" class="os-sign-expand" id="osSignExpand">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
          Tela cheia
        </button>
        <button type="button" class="os-sign-clear" id="osSignClear">Limpar</button>
      </div>`,
  });
}
function bindRecebidoAssinatura() {
  document.getElementById("osRecNome")?.addEventListener("input", (e) => {
    salvarOSDebounced({ recebido_nome: e.target.value });
    avaliarRecebidoComplete();
  });
  document.querySelectorAll('#osRecTipo input').forEach((r) => {
    r.addEventListener("change", () => {
      const v = document.querySelector('#osRecTipo input:checked')?.value || null;
      salvarOSDebounced({ recebido_tipo: v });
      avaliarRecebidoComplete();
    });
  });

  // Canvas: vincula eventos uma vez; dimensionamento ocorre ao abrir a seção
  bindCanvasAssinatura();
  document.getElementById("osSignClear")?.addEventListener("click", limparAssinatura);
  document.getElementById("osSignExpand")?.addEventListener("click", () => abrirAssinaturaFullscreen());
}

function avaliarRecebidoComplete() {
  const nome = document.getElementById("osRecNome")?.value || "";
  const tipo = document.querySelector('#osRecTipo input:checked')?.value || "";
  // Só o que foi GRAVADO conta. Traço no quadro que ainda não passou no corte
  // de tinta não é assinatura — e o finalizar também não o aceitaria.
  const tem = !!OS.data.assinatura_b64 || !!OS.data.tem_assinatura;
  const sec = document.querySelector('[data-section="recebido"]');
  if (sec) {
    sec.classList.toggle("is-complete", !!(nome && tipo && tem));
    const sub = sec.querySelector(".os-section-title small");
    if (sub) sub.textContent = tem && nome ? nome : "Toque pra assinar";
  }
  atualizarProgresso();
}

// Dimensiona o canvas e restaura assinatura salva. Seguro chamar várias vezes (sem listeners).
function iniciarCanvasAssinatura() {
  const canvas = document.getElementById("osSignCanvas");
  const wrap = document.getElementById("osSignWrap");
  if (!canvas) return;

  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0) return; // seção ainda fechada — será chamado novamente ao abrir

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#0a0a0a";

  OS.sign.canvas = canvas;
  OS.sign.ctx = ctx;
  // ⚠️ `hasInk` NÃO HERDA MAIS o `tem_assinatura`. Neste ponto o canvas acabou
  // de ser limpo (mudar `width` apaga tudo) e a imagem salva ainda vai chegar
  // — ou não, sem sinal. Era essa herança que fazia um toque no quadro vazio
  // gravar o vazio por cima da assinatura (OS-2026-0139). Ver o bloco acima de
  // `_assinaturaTemTinta`.
  OS.sign.hasInk = false;

  if (OS.data.assinatura_b64 || OS.data.tem_assinatura) {
    wrap?.classList.add("has-signature");
    _osDesenharAssinatura(ctx, rect);
  }
}

// Desenha a assinatura existente, baixando-a se ainda não estiver em memória.
async function _osDesenharAssinatura(ctx, rect) {
  try {
    const src = await _osObterAssinatura();
    if (!src) return;
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
    img.src = src;
  } catch (e) {
    console.warn("[os] assinatura não carregou:", e.message);
  }
}

// Vincula eventos de desenho ao canvas — chamado UMA vez em bindRecebidoAssinatura.
function bindCanvasAssinatura() {
  const canvas = document.getElementById("osSignCanvas");
  const wrap = document.getElementById("osSignWrap");
  if (!canvas) return;

  const ptFromEvent = (e) => {
    const r = canvas.getBoundingClientRect();
    const t = e.touches?.[0] || e.changedTouches?.[0] || e;
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };

  const start = (e) => {
    e.preventDefault();
    OS.sign.drawing = true;
    OS.sign.tracou = false; // vira true só se o dedo ANDAR neste gesto
    const { x, y } = ptFromEvent(e);
    OS.sign.lastX = x; OS.sign.lastY = y;
  };
  const move = (e) => {
    if (!OS.sign.drawing) return;
    e.preventDefault();
    const { x, y } = ptFromEvent(e);
    const ctx = OS.sign.ctx;
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(OS.sign.lastX, OS.sign.lastY);
    ctx.lineTo(x, y);
    ctx.stroke();
    OS.sign.lastX = x; OS.sign.lastY = y;
    OS.sign.hasInk = true;
    OS.sign.tracou = true;
    wrap?.classList.add("has-signature");
  };
  const end = () => {
    if (!OS.sign.drawing) return;
    OS.sign.drawing = false;
    // ⚠️ TOQUE SEM TRAÇO NÃO GRAVA. Era aqui que o quadro vazio virava
    // assinatura: o `hasInk` herdado bastava para fotografar o canvas.
    if (!OS.sign.tracou) return;
    OS.sign.tracou = false;
    // Primeiro traço curto (uma letra) ainda não é assinatura: espera os
    // próximos — o canvas acumula, e o `end` deles mede o quadro inteiro.
    if (!_assinaturaTemTinta(canvas)) return;
    const dataUrl = canvas.toDataURL("image/png");
    OS.data.tem_assinatura = true;
    salvarOSDebounced({ assinatura_b64: dataUrl });
    avaliarRecebidoComplete();
  };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  canvas.addEventListener("mouseup", end);
  canvas.addEventListener("mouseleave", end);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove",  move,  { passive: false });
  canvas.addEventListener("touchend",   end);
  // ⚠️ `touchcancel` TAMBÉM FECHA O TRAÇO. O Android cancela o toque quando o
  // sistema toma o gesto (palma encostando, gesto de borda, notificação). Sem
  // isto o traço ficava desenhado na tela e NÃO era gravado — se fosse o
  // último, a assinatura salva era a de antes dele.
  canvas.addEventListener("touchcancel", end);
}

// Grava o que está no quadro inline se ali há traço desta sessão que ainda não
// virou assinatura salva. Chamado antes de finalizar: é a rede de segurança
// para um último traço que, por qualquer motivo, não passou pelo `end()`.
// Usa as mesmas travas do `end()` — só quem traçou, e só com tinta suficiente
// — para não reabrir o defeito do quadro vazio gravado por cima (OS-2026-0139).
function _osGravarQuadroSePendente() {
  const { canvas, hasInk } = OS.sign;
  if (!canvas || !hasInk || !_assinaturaTemTinta(canvas)) return;
  const dataUrl = canvas.toDataURL("image/png");
  if (dataUrl === OS.data.assinatura_b64) return;
  OS.data.tem_assinatura = true;
  salvarOSDebounced({ assinatura_b64: dataUrl });
}

function limparAssinatura() {
  const { canvas, ctx } = OS.sign;
  if (!canvas || !ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  OS.sign.hasInk = false;
  document.getElementById("osSignWrap")?.classList.remove("has-signature");
  OS.data.tem_assinatura = false;
  salvarOSDebounced({ assinatura_b64: null });
  avaliarRecebidoComplete();
}

// ---- Quadro de assinatura em tela cheia (mecânica compartilhada) ----
//
// Monta paisagem + canvas + traço dentro de um overlay já no DOM. Usado pela
// tela cheia do formulário e pela nova assinatura de O.S. finalizada — uma
// mecânica só, para as duas não divergirem na primeira correção.
//
// `base`: função opcional que devolve (Promise) a imagem a desenhar por baixo.
// Devolve o controle: `tracou` (o dedo andou desde a abertura ou o último
// Limpar), `ctx` (null até o canvas ter tamanho), `limpar()` e `fechar()`.
async function _quadroAssinaturaTelaCheia(overlay, { base } = {}) {
  const _gpsEl = document.getElementById("tcFooterGps");
  if (_gpsEl) _gpsEl.style.display = "none";

  const canvas    = overlay.querySelector(".sign-fs-canvas");
  const wrap      = overlay.querySelector(".sign-fs-canvas-wrap");
  const rotateMsg = overlay.querySelector(".sign-fs-rotate-msg");

  // ⚠️ `tracou`, não "já tem assinatura". Antes isto nascia `true` quando a O.S.
  // já tinha assinatura — e se a imagem não estava na memória, a tela abria em
  // branco e o "Confirmar" sem desenhar nada gravava o branco por cima dela.
  const q = { canvas, ctx: null, tracou: false };
  let drawing = false, lastX = 0, lastY = 0;
  const cleanups = [];

  function iniciarCtx() {
    const dpr  = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width  = Math.floor(rect.width  * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineCap     = "round";
    ctx.lineJoin    = "round";
    ctx.lineWidth   = 2.5;
    ctx.strokeStyle = "#0a0a0a";
    q.ctx = ctx;
    if (!base) return;
    base().then((src) => {
      if (!src) return;
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = src;
    }).catch((e) => console.warn("[os] assinatura não carregou:", e.message));
  }

  // Tenta travar em landscape — aguarda a rotação completar antes de inicializar o canvas
  let travado = false;
  try {
    await screen.orientation.lock("landscape");
    travado = true;
  } catch (_) {}

  if (travado) {
    // Android/PWA: aguarda o layout estabilizar após a rotação
    await new Promise(r => requestAnimationFrame(r));
    rotateMsg.style.display = "none";
    iniciarCtx();
  } else {
    // iOS: não conseguiu travar — detecta orientação e espera o usuário girar
    const verificar = () => {
      const landscape = window.innerWidth > window.innerHeight;
      rotateMsg.style.display = landscape ? "none" : "flex";
      if (landscape && !q.ctx) requestAnimationFrame(() => requestAnimationFrame(iniciarCtx));
    };
    verificar();
    window.addEventListener("resize", verificar);
    cleanups.push(() => window.removeEventListener("resize", verificar));
  }

  const pt = (e) => {
    const r = canvas.getBoundingClientRect();
    const t = e.touches?.[0] || e.changedTouches?.[0] || e;
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };
  const start = (e) => {
    if (!q.ctx) return;
    e.preventDefault();
    drawing = true;
    const p = pt(e); lastX = p.x; lastY = p.y;
  };
  const move = (e) => {
    if (!drawing || !q.ctx) return;
    e.preventDefault();
    const p = pt(e);
    const ctx = q.ctx;
    ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(p.x, p.y); ctx.stroke();
    lastX = p.x; lastY = p.y;
    q.tracou = true;
    wrap.classList.add("has-ink");
  };
  const stop = () => { drawing = false; };

  canvas.addEventListener("mousedown",  start);
  canvas.addEventListener("mousemove",  move);
  canvas.addEventListener("mouseup",    stop);
  canvas.addEventListener("mouseleave", stop);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove",  move,  { passive: false });
  canvas.addEventListener("touchend",   stop);
  canvas.addEventListener("touchcancel", stop);

  q.limpar = () => {
    if (!q.ctx) return;
    q.ctx.clearRect(0, 0, canvas.width, canvas.height);
    q.tracou = false;
    wrap.classList.remove("has-ink");
  };
  q.fechar = () => {
    cleanups.forEach(fn => fn());
    try { screen.orientation?.unlock?.(); } catch (_) {}
    overlay.remove();
    if (_gpsEl) _gpsEl.style.display = "";
  };
  return q;
}

const _SIGN_FS_ROTATE_MSG = `
      <div class="sign-fs-rotate-msg">
        <svg class="sign-fs-rotate-icon" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="10" y="4" width="18" height="30" rx="3" stroke="currentColor" stroke-width="2.5"/>
          <circle cx="19" cy="30" r="1.5" fill="currentColor"/>
          <path d="M32 10 A13 13 0 0 1 32 36" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none"/>
          <polyline points="29,33 32,36 35,33" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Vire o celular para o lado</span>
      </div>`;

// `limpo`: abre o quadro vazio, sem desenhar a salva por baixo — é o "Assinar
// de novo" da confirmação de finalizar, quando a salva não serviu. Confirmar
// ali substitui a antiga; Cancelar a mantém.
async function abrirAssinaturaFullscreen({ limpo = false } = {}) {
  const overlay = document.createElement("div");
  overlay.className = "sign-fs-overlay";

  const jaTemAssinatura = !limpo && (!!OS.data.assinatura_b64 || !!OS.data.tem_assinatura);

  overlay.innerHTML = `
    <div class="sign-fs-bar">
      <span class="sign-fs-title">Assinatura</span>
      <div class="sign-fs-actions">
        <button class="btn btn-sm" id="signFsClear">Limpar</button>
        <button class="btn btn-sm" id="signFsCancel">Cancelar</button>
        <button class="btn btn-sm btnAccent" id="signFsConfirm"><svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Confirmar</button>
      </div>
    </div>
    <div class="sign-fs-canvas-wrap${jaTemAssinatura ? " has-ink" : ""}">
      <canvas class="sign-fs-canvas"></canvas>
      <div class="sign-fs-hint">Assine aqui com o dedo</div>
      ${_SIGN_FS_ROTATE_MSG}
    </div>`;

  document.body.appendChild(overlay);
  // Baixa a salva se só o booleano estiver em memória — senão o técnico
  // completaria uma assinatura que não está na tela e gravaria só o pedaço.
  const q = await _quadroAssinaturaTelaCheia(overlay, limpo ? {} : { base: _osObterAssinatura });

  overlay.querySelector("#signFsClear").addEventListener("click", q.limpar);
  overlay.querySelector("#signFsCancel").addEventListener("click", q.fechar);

  overlay.querySelector("#signFsConfirm").addEventListener("click", () => {
    // Confirmar sem traço novo = sair sem mexer no que está salvo.
    if (!q.tracou || !q.ctx) { q.fechar(); return; }
    if (!_assinaturaTemTinta(q.canvas)) {
      q.fechar();
      showAlert(document.getElementById("osAlert"),
        "A assinatura ficou pequena demais e não foi salva. Peça para assinar de novo, ocupando o quadro.", "error");
      return;
    }
    const dataUrl = q.canvas.toDataURL("image/png");
    OS.data.assinatura_b64 = dataUrl;
    OS.data.tem_assinatura = true;
    document.getElementById("osSignWrap")?.classList.add("has-signature");
    iniciarCanvasAssinatura();
    salvarOSDebounced({ assinatura_b64: dataUrl });
    avaliarRecebidoComplete();
    q.fechar();
  });
}

// ---- Nova assinatura de O.S. JÁ FINALIZADA (088, 05/10/2026) ----
//
// O escritório pede no admin ("Pedir nova assinatura") e o chamado fechado
// volta para a aba Hoje com o selo "Recolher assinatura". O técnico colhe com o
// cliente, ali, na tela cheia — nome e assinatura — e o PUT grava só isso. Nada
// mais da O.S. finalizada se mexe.
//
// ⚠️ PRECISA DE SINAL, de propósito. Não há fila offline aqui: é um caso raro,
// e uma assinatura de O.S. fechada esperando no aparelho sem ninguém saber é
// exatamente o tipo de pendência invisível que causou o problema original. Sem
// rede, a tela diz e o técnico tenta de novo na hora.
//
// O quadro abre VAZIO (não desenha a antiga): o pedido existe justamente porque
// a antiga não vale.
async function abrirRecolherAssinatura(c) {
  const os = c.ordem_servico;
  if (!os) return;

  const overlay = document.createElement("div");
  overlay.className = "sign-fs-overlay";
  overlay.innerHTML = `
    <div class="sign-fs-bar">
      <span class="sign-fs-title">Nova assinatura · ${escapeHtml(os.numero || "")}</span>
      <input class="input sign-fs-nome" id="signRcNome" type="text" autocomplete="off"
             placeholder="Nome de quem assina" value="${escapeHtml(os.recebido_nome || "")}">
      <div class="sign-fs-actions">
        <button class="btn btn-sm" id="signRcClear">Limpar</button>
        <button class="btn btn-sm" id="signRcCancel">Cancelar</button>
        <button class="btn btn-sm btnAccent" id="signRcSalvar"><svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Salvar</button>
      </div>
    </div>
    <div class="sign-fs-canvas-wrap">
      <canvas class="sign-fs-canvas"></canvas>
      <div class="sign-fs-hint">Assine aqui com o dedo</div>
      <div class="sign-rc-erro" id="signRcErro" hidden></div>
      ${_SIGN_FS_ROTATE_MSG}
    </div>`;

  document.body.appendChild(overlay);
  const q = await _quadroAssinaturaTelaCheia(overlay);

  const erroEl = overlay.querySelector("#signRcErro");
  const dizer = (msg) => { erroEl.textContent = msg; erroEl.hidden = !msg; };

  overlay.querySelector("#signRcClear").addEventListener("click", () => { q.limpar(); dizer(""); });
  overlay.querySelector("#signRcCancel").addEventListener("click", q.fechar);

  const btnSalvar = overlay.querySelector("#signRcSalvar");
  btnSalvar.addEventListener("click", async () => {
    const nome = overlay.querySelector("#signRcNome").value.trim();
    if (!nome) { dizer("Escreva o nome de quem está assinando."); return; }
    if (!q.tracou || !q.ctx || !_assinaturaTemTinta(q.canvas)) {
      dizer("A assinatura está em branco ou pequena demais. Peça para assinar ocupando o quadro.");
      return;
    }
    dizer("");
    btnSalvar.disabled = true;
    try {
      if (!IS_DEMO) {
        await api(`/ordens-servico/${os.id}/assinatura`, {
          method: "PUT",
          body: { assinatura_b64: q.canvas.toDataURL("image/png"), recebido_nome: nome },
        });
      }
      q.fechar();
      // Some da aba Hoje e o botão sai do detalhe: recarrega os dois.
      os.assinatura_refazer_em = null;
      os.recebido_nome = nome;
      const naLista = (TC.chamados || []).find((x) => x.id === c.id);
      if (naLista) naLista.os_assinatura_refazer_em = null;
      configurarCTA(c);
      showAlert(document.getElementById("tdAlert"),
        `Assinatura de ${nome} salva na ${os.numero || "O.S."}.`, "success");
      if (typeof carregarMeusChamados === "function") carregarMeusChamados(true);
    } catch (err) {
      btnSalvar.disabled = false;
      dizer(ehFalhaDeRede(err)
        ? "Sem sinal agora. A assinatura continua na tela — tente salvar de novo quando o sinal voltar."
        : "Não foi possível salvar: " + err.message);
    }
  });
}

// ---- Corrigir a O.S. devolvida pelo escritório (115, 30/11/2026) ----
// A O.S. já foi finalizada, e o escritório a devolveu com um motivo (o caso
// que criou isto: O.S. do dia inteiro sem a descrição do que foi feito). O
// técnico lê o motivo e reescreve SÓ as observações; o PUT grava só isso.
//
// ⚠️ PRECISA DE SINAL, pelo mesmo motivo da nova assinatura: correção de O.S.
// fechada esperando no aparelho sem ninguém saber é a pendência invisível que
// isto existe para acabar. Sem rede, o texto fica na tela e ele tenta de novo.
function abrirCorrigirOS(c) {
  const os = c.ordem_servico;
  if (!os) return;
  document.getElementById("osCorrigirSheet")?.remove();

  const sheet = document.createElement("div");
  sheet.id = "osCorrigirSheet";
  sheet.className = "os-foto-src-sheet";
  sheet.innerHTML = `
    <div class="os-foto-src-backdrop"></div>
    <div class="os-foto-src-body os-conf-body" role="dialog" aria-labelledby="osCorrTitulo">
      <div class="os-conf-titulo" id="osCorrTitulo">Corrigir a ${escapeHtml(os.numero || "O.S.")}</div>
      <div class="os-conf-sub">O escritório devolveu esta O.S.${os.correcao_motivo ? ": " + escapeHtml(os.correcao_motivo) : "."}</div>
      <label class="os-corr-rot" for="osCorrObs">O que foi feito no serviço</label>
      <textarea class="os-textarea" id="osCorrObs" rows="6" maxlength="5000"
        placeholder="Ex.: troquei a boia da caixa superior e testei o liga/desliga da bomba 1.">${escapeHtml(os.observacoes || "")}</textarea>
      <div class="os-corr-erro" id="osCorrErro" hidden></div>
      <button type="button" class="btn btnAccent btn-lg" id="osCorrSalvar">Enviar correção</button>
      <button type="button" class="btn btn-lg" id="osCorrCancelar">Cancelar</button>
    </div>`;
  document.body.appendChild(sheet);

  const fechar = () => sheet.remove();
  const erroEl = sheet.querySelector("#osCorrErro");
  const dizer = (msg) => { erroEl.textContent = msg; erroEl.hidden = !msg; };
  sheet.querySelector(".os-foto-src-backdrop").addEventListener("click", fechar);
  sheet.querySelector("#osCorrCancelar").addEventListener("click", fechar);

  const btnSalvar = sheet.querySelector("#osCorrSalvar");
  btnSalvar.addEventListener("click", async () => {
    const obs = sheet.querySelector("#osCorrObs").value.trim();
    if (obs.length < OS_OBS_MIN) {
      dizer(`Descreva o que foi feito (pelo menos ${OS_OBS_MIN} caracteres).`);
      return;
    }
    dizer("");
    btnSalvar.disabled = true;
    try {
      if (!IS_DEMO) {
        await api(`/ordens-servico/${os.id}/correcao`, { method: "PUT", body: { observacoes: obs } });
      }
      fechar();
      os.correcao_pedida_em = null;
      os.observacoes = obs;
      const naLista = (TC.chamados || []).find((x) => x.id === c.id);
      if (naLista) naLista.os_correcao_pedida_em = null;
      configurarCTA(c);
      showAlert(document.getElementById("tdAlert"),
        `Correção da ${os.numero || "O.S."} enviada ao escritório.`, "success");
      if (typeof carregarMeusChamados === "function") carregarMeusChamados(true);
    } catch (err) {
      btnSalvar.disabled = false;
      dizer(ehFalhaDeRede(err)
        ? "Sem sinal agora. O texto continua aqui — tente enviar de novo quando o sinal voltar."
        : "Não foi possível enviar: " + err.message);
    }
  });
}

// ---- Progresso geral ----
// O progresso agora é a barra de etapas (26/11/2026). A barra "0 de 7 seções"
// saiu: contava opcional junto com obrigatório e havia 9 seções, não 7.
//
// ⚠️ O "CONFERIR E FINALIZAR" NÃO FICA MAIS DESLIGADO. Desligado, ele não dizia
// o que faltava; ligado, o toque cai em _osPrimeiroPendente, que leva até a
// etapa do que falta e diz o quê.
function atualizarProgresso() {
  _osRenderPassos();
  const btn = document.getElementById("osFinalizar");
  if (btn && !btn.classList.contains("is-loading")) btn.disabled = false;
  if (OS.etapa === "entrega") _osRenderResumo();
}

// ---- Finalizar ----
// Espelha as validações de POST /ordens-servico/:id/finalizar, mas amarra cada
// uma à seção onde o campo mora. Antes o backend devolvia a mensagem certa
// ("Resultado do serviço é obrigatório") e o técnico ficava olhando pra ela sem
// saber qual sanfona abrir — as seções nascem fechadas. Retorna o primeiro
// pendente na ordem em que as seções aparecem na tela, pra levar sempre ao de
// cima. Se as regras do backend mudarem, este bloco precisa acompanhar.
function _osPrimeiroPendente() {
  const tipos = OS.data.tipos_servico || [];
  if (tipos.length === 0) {
    return { secao: "tipos", msg: "Selecione pelo menos 1 tipo de serviço." };
  }

  const exigeFoto = tipos.includes("instalacao_pecas") || tipos.includes("chamado_emergencial");
  const temFoto = Array.isArray(OS.data.fotos) && OS.data.fotos.length > 0;
  if (exigeFoto && !temFoto) {
    return {
      secao: "fotos",
      msg: "Anexe pelo menos 1 foto — os tipos selecionados (Instalação de peças / Chamado emergencial) exigem.",
    };
  }

  if (!_osObsOk(OS.data.observacoes)) {
    return { secao: "observacoes", msg: `Descreva o que foi feito no serviço (Observações, pelo menos ${OS_OBS_MIN} caracteres).` };
  }

  if (!OS.data.servico_realizado) {
    return { secao: "resolucao", msg: "Informe o resultado do serviço (resolvido / paliativo / agravado)." };
  }

  // Ao recarregar do servidor a assinatura volta como flag `tem_assinatura`,
  // não como base64 — checar só `assinatura_b64` acusaria falta indevida.
  const temAssinatura = !!(OS.data.assinatura_b64 || OS.data.tem_assinatura);
  if (!temAssinatura || !OS.data.recebido_nome) {
    return { secao: "recebido", msg: "Preencha o nome de quem recebeu e colha a assinatura." };
  }

  return null;
}

// Abre a seção, rola até ela e pisca a borda. Sem isso a mensagem de erro fica
// no rodapé e o campo que falta continua escondido dentro de uma sanfona.
function _osIrParaSecao(id) {
  // Primeiro a etapa onde a seção mora (a foto vai para a Chegada).
  const etapa = id === "fotos" ? "chegada"
    : (OS_ETAPAS.find((et) => et.secoes.includes(id)) || {}).id;
  if (etapa && etapa !== OS.etapa) osIrParaEtapa(etapa);
  const sec = document.querySelector(`[data-section="${id}"]`);
  if (!sec) return;
  sec.classList.add("is-open");
  // Mesmo cuidado do clique no cabeçalho: o canvas só mede certo quando visível.
  if (id === "recebido") requestAnimationFrame(() => iniciarCanvasAssinatura());
  sec.scrollIntoView({ behavior: "smooth", block: "center" });
  sec.classList.add("os-section-pendente");
  setTimeout(() => sec.classList.remove("os-section-pendente"), 2400);
}

async function finalizarOS() {
  const btn = document.getElementById("osFinalizar");
  setBtnLoading(btn, true);
  hideAlert(document.getElementById("osAlert"));
  try {
    // Traço no quadro que ainda não virou assinatura salva entra agora, antes
    // de descarregar a fila — senão a confirmação mostraria a versão anterior.
    _osGravarQuadroSePendente();
    // Descarrega o auto-save pendente ANTES de finalizar. Se o técnico clicou
    // menos de 600ms depois de mexer num campo, o PATCH atrasado chegaria com
    // a O.S. já fechada — erro na tela e edição perdida.
    // ⚠️ FALHA DE REDE AQUI NÃO ABORTA MAIS (etapa 3). Antes, o auto-save
    // estourando por falta de sinal derrubava a finalização inteira — que é
    // justamente o que o técnico do subsolo precisava fazer. Agora só a recusa
    // do SERVIDOR interrompe; sem rede, tudo fica guardado e sobe na ordem.
    try {
      await _osEnviarPatchPendente();
    } catch (err) {
      if (!ehFalhaDeRede(err)) throw err;
    }
    // As fotos tentam subir agora se houver rede. Se não houver, ficam na fila
    // e o `_osEnviarFinalizacaoPendente` as sobe ANTES da finalização.
    await _osEnviarFotosPendentes();

    // Pré-validação completa: o backend valida de novo, mas aqui conseguimos
    // levar o técnico até o campo que falta em vez de só mostrar o texto.
    // ⚠️ Ela é o que torna seguro finalizar sem rede: as regras aqui são as
    // mesmas do backend, então o que passa daqui o servidor aceita depois.
    const pendente = _osPrimeiroPendente();
    if (pendente) {
      _osIrParaSecao(pendente.secao);
      throw new Error(pendente.msg);
    }

    // Conferência da assinatura (26/11/2026): o técnico vê a imagem que VAI
    // para o documento — a salva, não o quadro — e decide. É o que pega o
    // risco, a inicial solta e qualquer assinatura que tenha gravado pela
    // metade, enquanto o cliente ainda está ali para assinar de novo.
    setBtnLoading(btn, false);
    const escolha = await _osConfirmarFinalizacao();
    if (escolha === "refazer") {
      _osIrParaSecao("recebido");
      abrirAssinaturaFullscreen({ limpo: true });
      return;
    }
    if (escolha !== "finalizar") return;
    setBtnLoading(btn, true);

    // GPS de saída: usa posição recente do watch se disponível (opcional — não bloqueia)
    const geo = (() => {
      if (GPS.last && (Date.now() - GPS.last.ts) < 120000) {
        return { lat: GPS.last.lat, lng: GPS.last.lng };
      }
      return null;
    })();

    if (IS_DEMO) {
      // Demo: simula sucesso, marca chamado como fechado na lista
      const ch = TC.chamados.find((c) => c.id === OS.chamadoId);
      if (ch) { ch.status = "fechado"; ch.fechado_em = new Date().toISOString(); }
      mostrarOSSucesso();
    } else {
      const agora = new Date().toISOString();
      try {
        await api(`/ordens-servico/${OS.data.id}/finalizar`, {
          method: "POST",
          // Manda o horário mesmo online: é inofensivo (bate com o do servidor)
          // e mantém um caminho só, em vez de dois comportamentos parecidos.
          body: { finalizada_em: agora, ...(geo || {}) },
        });
        // Finalizada e aceita: o rascunho cumpriu o papel e sai de cena.
        // Deixá-lo faria a próxima abertura desta O.S. tentar reenviar campos
        // numa O.S. fechada, que o backend recusa.
        _osLimparRascunho(OS.data.id);
        mostrarOSSucesso();
      } catch (err) {
        if (!ehFalhaDeRede(err)) throw err;
        // ⚠️ SEM SINAL: A O.S. FECHA ASSIM MESMO. O horário gravado é ESTE, o
        // do momento em que o técnico terminou — não o do envio. É ele que o
        // backend usa no `tempo_resolucao_seg`, ou seja, no SLA.
        await _osEnfileirarFinalizacao(OS.data.id, OS.chamadoId, geo, OS.data.numero);
        // O pendente desta O.S. está no disco e sobe pela fila de finalização,
        // na ordem certa (campos → fotos → finalizar). Se ficasse também na
        // memória, o evento "online" o mandaria por fora, depois da O.S. já
        // fechada — e o servidor recusaria com erro na tela.
        if (OS.saveDebounce) { clearTimeout(OS.saveDebounce); OS.saveDebounce = null; }
        OS.pendingPatch = null;
        mostrarOSSucesso({ pendente: true });
      }
    }
  } catch (err) {
    showAlert(document.getElementById("osAlert"), err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

// Conferência antes de finalizar (26/11/2026). Mostra a assinatura SALVA —
// a mesma imagem que vai para o PDF — com o nome de quem recebeu, e pergunta.
// Resolve com "finalizar", "refazer" ou null (fechou sem escolher).
//
// Sem sinal e sem a imagem na memória (a O.S. foi reaberta e o servidor só
// devolve o booleano), não há o que mostrar: a tela diz isso e deixa finalizar
// — travar aqui seria pior que a falta da conferência.
async function _osConfirmarFinalizacao() {
  document.getElementById("osConfFinalizar")?.remove();

  let img = null;
  try { img = await _osObterAssinatura(); } catch { img = null; }
  const nome = (OS.data.recebido_nome || "").trim();
  const tipoLbl = (OS_RECEBIDO_TIPOS.find(([k]) => k === OS.data.recebido_tipo) || [])[1] || "";

  const sheet = document.createElement("div");
  sheet.id = "osConfFinalizar";
  sheet.className = "os-foto-src-sheet";
  sheet.innerHTML = `
    <div class="os-foto-src-backdrop"></div>
    <div class="os-foto-src-body os-conf-body" role="dialog" aria-labelledby="osConfTitulo">
      <div class="os-conf-titulo" id="osConfTitulo">A assinatura está boa assim?</div>
      <div class="os-conf-sub">É esta imagem que vai no documento da O.S. Confira se está completa e legível antes de finalizar.</div>
      <div class="os-conf-assin${img ? "" : " is-vazia"}">
        ${img
          ? `<img src="${img}" alt="Assinatura de ${escapeHtml(nome)}">`
          : `<span>Sem sinal para mostrar a assinatura salva agora.</span>`}
      </div>
      <div class="os-conf-quem">
        <strong>${escapeHtml(nome) || "Sem nome"}</strong>${tipoLbl ? ` · ${escapeHtml(tipoLbl)}` : ""}
      </div>
      <button type="button" class="btn btnAccent btn-lg" id="osConfSim">Está boa, finalizar O.S.</button>
      <button type="button" class="btn btn-lg" id="osConfRefazer">Assinar de novo</button>
    </div>`;
  document.body.appendChild(sheet);

  return new Promise((resolve) => {
    const fechar = (escolha) => { sheet.remove(); resolve(escolha); };
    sheet.querySelector(".os-foto-src-backdrop").addEventListener("click", () => fechar(null));
    sheet.querySelector("#osConfSim").addEventListener("click", () => fechar("finalizar"));
    sheet.querySelector("#osConfRefazer").addEventListener("click", () => fechar("refazer"));
  });
}

// Tela de fim de atendimento. Uma saída só: voltar pra lista.
//
// ⚠️ ELA ESCONDE DUAS PEÇAS QUE SÃO DO index.html, NÃO DESTA TELA — o card do
// timer e a barra de CTA. Quem devolve as duas é `abrirFormularioOS()`, na
// ENTRADA da próxima O.S., e não um handler de saída daqui: existe uma segunda
// porta (a seta `#osBack` no cabeçalho), e restaurar só no "Voltar pra minha
// lista" deixava a tela seguinte quebrada para quem saísse pela outra.
function mostrarOSSucesso({ pendente = false } = {}) {
  pararTimerOS();
  // GPS continua ativo após o atendimento — só para no logout (o admin
  // precisa ver o técnico se deslocando entre chamados, não só durante).
  const numero = OS.data.numero || "";
  // ⚠️ A tela NÃO MENTE quando ficou pendente. Dizer "chamado fechado" com a
  // finalização ainda no aparelho faria o técnico jurar que enviou — e é ele
  // que responde quando o escritório não acha a O.S.
  const icone = pendente
    ? `<polyline points="12 6 12 12 16 14"/><circle cx="12" cy="12" r="10"/>`
    : `<polyline points="20 6 9 17 4 12"/>`;
  document.getElementById("osSections").innerHTML = `
    <div class="td-card">
      <div class="td-card-body os-success${pendente ? " is-pendente" : ""}">
        <div class="os-success-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            ${icone}
          </svg>
        </div>
        <div class="os-success-title">${pendente ? "O.S. concluída" : "O.S. finalizada!"}</div>
        <div class="os-success-sub">${pendente
          ? `Guardada no aparelho · ${numero}<br><strong>Envia sozinha quando o sinal voltar.</strong>`
          : `Chamado fechado · ${numero}`}</div>
        <button class="btn btnAccent btn-lg" id="osVoltarLista">Voltar pra minha lista</button>
      </div>
    </div>`;
  // Some o relógio, as etapas e o problema — a O.S. acabou.
  ["osPassos", "osProblema", "osHdrRelogio"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });
  // ⚠️ POR ID. Era `querySelector(".td-cta-bar")`, que pega a PRIMEIRA do
  // documento — a da tela de detalhe do chamado (`#tdCtaBar`), não esta. E como
  // aquela já é `[hidden]`, e `[hidden]` é `!important`, a linha não fazia nada:
  // "Confirmar e finalizar O.S." continuava na tela de uma O.S. já finalizada,
  // e tocar nele só produzia erro.
  document.getElementById("osCtaBar").style.display = "none";
  document.getElementById("osVoltarLista").addEventListener("click", () => {
    OS.data = null;
    showScreen("tecnico-chamados");
    if (!IS_DEMO) carregarMeusChamados(true);
    else renderTecnicoChamados();
  });
}

// Baixa o PDF da O.S. — fetch com Authorization, blob → trigger download.
// On-demand: o GET pode demorar uns segundos se o background ainda não gerou.
//
// ⚠️ SEM CHAMADOR DESDE 01/09/2026. O único botão que a usava ("📄 Baixar PDF",
// na tela de fim de atendimento) foi removido a pedido do Pedro. A função ficou
// de propósito: ela carrega a integração nativa de salvar/compartilhar
// (Filesystem + Share do Capacitor), que não é trivial de reescrever, e religar
// é uma linha. Se a decisão for definitiva, apagar daqui até o fim da função.
async function baixarPdfOS(osId, numero) {
  const token = Storage.getToken();
  const r = await fetch(`${API_BASE}/ordens-servico/${osId}/pdf`, {
    headers: token ? { "Authorization": `Bearer ${token}` } : {},
  });
  if (r.status === 401) {
    gpsStop();
    Storage.clear();
    showScreen("login");
    throw new Error("Sessão expirada. Faça login novamente.");
  }
  if (!r.ok) {
    let msg = `Erro HTTP ${r.status}`;
    try { const j = await r.json(); if (j?.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  const blob = await r.blob();
  const nome = `os-${numero || osId}.pdf`;

  // No APK o caminho do navegador não funciona: a WebView do Android ignora
  // `<a download>` com URL `blob:` — o clique não faz nada e não gera erro, que
  // era exatamente o sintoma ("o download não funciona no app"). Aqui gravamos
  // o arquivo no cache e entregamos ao sistema, que abre o visualizador de PDF
  // ou deixa salvar/compartilhar.
  if (window.Capacitor?.isNativePlatform?.()) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    // writeFile espera base64 puro; readAsDataURL devolve "data:...;base64,XXX".
    const base64 = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1]);
      fr.onerror = () => reject(new Error("Falha ao ler o PDF gerado."));
      fr.readAsDataURL(blob);
    });
    const escrito = await Filesystem.writeFile({
      path: nome,
      data: base64,
      directory: "CACHE",   // não pede permissão e o Android limpa sozinho
    });
    await Share.share({ title: nome, files: [escrito.uri] });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Eventos da tela de O.S.
document.getElementById("osBack").addEventListener("click", sairFormularioOS);
document.getElementById("osFinalizar").addEventListener("click", finalizarOS);

// ============== CLIENTE — App do síndico / morador (Fase 7H) ==============
const CLI = {
  user: null,
  condominio: null,
  reservatorios: [],
  alertas: [],
  chamados: [],
  polling: null,
  detalheId: null,
  detalhe: null,        // chamado aberto na tela de detalhe (com avaliação)
  detalheMsgs: [],      // thread de mensagens do detalhe
  statusCarregado: false, // vira true após primeira resposta de /cliente/status
};

const CLI_CATEGORIAS = [
  ["sem_agua",     "Falta de água"],
  ["vazamento",    "Vazamento"],
  ["nivel_baixo",  "Nível baixo do reservatório"],
  ["bomba_falha",  "Problema com bomba"],
  ["ruido",        "Ruído anormal"],
  ["manutencao",   "Manutenção / vistoria"],
  ["outro",        "Outro"],
];

const CLI_PRIO_LABEL = { p4: "P4 Agendado", p3: "P3 Controlado", p2: "P2 Alta", p1: "P1 Crítico" };
const CLI_STATUS_LABEL = { aberto: "Aberto", em_atendimento: "Em atendimento", fechado: "Fechado", cancelado: "Cancelado" };
const CLI_CAT_LABEL = Object.fromEntries(CLI_CATEGORIAS);

// Mapa categoria → prioridade automática. Mesma tabela do backend
// (src/routes/cliente.routes.js) — duplicada aqui só para o modo demo,
// onde não há servidor para classificar.
const CLI_CAT_TO_PRIO = {
  sem_agua:    "p1",
  vazamento:   "p2",
  bomba_falha: "p2",
  nivel_baixo: "p3",
  manutencao:  "p4",
  ruido:       "p3",
  outro:       "p3",
};

async function abrirTelaCliente(user) {
  CLI.user = user;
  // Mantém o splash (logo + spinner) visível enquanto buscamos status e
  // chamados em paralelo — assim a tela final aparece já preenchida, sem
  // flash de "Carregando…" depois.
  showScreen("splash");
  try {
    await Promise.all([
      carregarClienteStatus(false),
      carregarClienteChamados(false),
    ]);
  } catch (_) { /* erros individuais já são tratados dentro de cada fetch */ }
  showScreen("cliente-home");
  renderClienteHome({ loading: false });

  if (CLI.polling) clearInterval(CLI.polling);
  CLI.polling = setInterval(() => {
    carregarClienteStatus(false);
    carregarClienteChamados(false);
  }, 20000);
}

function pararPollingCliente() {
  if (CLI.polling) { clearInterval(CLI.polling); CLI.polling = null; }
}

async function carregarClienteStatus(showSkel) {
  if (showSkel) renderClienteHome({ loading: true });
  try {
    const d = await api("/cliente/status");
    CLI.condominio = d.condominio;
    CLI.reservatorios = d.reservatorios || [];
    CLI.alertas = d.alertas_abertos || [];
    CLI.statusCarregado = true;
    atualizarHeaderCondo();
    if (document.querySelector('[data-screen="cliente-home"][data-active]')) {
      renderClienteHome({ loading: false });
    }
    if (document.querySelector('[data-screen="cliente-telemetria"][data-active]')) {
      renderTelemetriaCliente();
    }
  } catch (err) {
    console.warn("[cli] status:", err.message);
  }
}

async function carregarClienteChamados(showSkel) {
  try {
    const list = await api("/cliente/chamados");
    CLI.chamados = Array.isArray(list) ? list : [];
    if (document.querySelector('[data-screen="cliente-home"][data-active]')) {
      renderClienteHome({ loading: false });
    }
    if (document.querySelector('[data-screen="cliente-chamados"][data-active]')) {
      renderClienteChamados();
    }
  } catch (err) {
    console.warn("[cli] chamados:", err.message);
  }
}

function atualizarHeaderCondo() {
  const nome = CLI.condominio?.nome || "—";
  const endLinha = [CLI.condominio?.endereco, CLI.condominio?.bairro, CLI.condominio?.cidade]
    .filter(Boolean).join(" · ") || "—";
  const elNome = document.getElementById("cliCondoNome");
  if (elNome) elNome.textContent = nome;
  const elEnd = document.getElementById("cliCondoEndereco");
  if (elEnd) elEnd.textContent = endLinha;
  const elChCondo = document.getElementById("cliChCondo");
  if (elChCondo) elChCondo.textContent = nome;
}

// ---- HOME do cliente — herda visual do admin: KPIs em .resumo-grid+.rc,
// seções como .card.tec-card+.cardHead+.head-icon, CTA com .btn.btnAccent.btn-lg.
function renderClienteHome({ loading }) {
  const main = document.getElementById("cliHomeMain");
  if (!main) return;
  // Skeleton enquanto o primeiro /cliente/status não voltou ainda — evita
  // flash da propaganda quando o fetch de /cliente/chamados resolve antes
  // de /cliente/status (race comum porque chamados é mais leve).
  if (loading || !CLI.statusCarregado) {
    main.innerHTML = `<section class="card tec-card"><div class="td-card-body"><div class="muted">Carregando…</div></div></section>`;
    return;
  }

  const totalReservatorios = CLI.reservatorios.length;
  const temTelemetria = totalReservatorios > 0;
  const offline = CLI.reservatorios.filter((r) => r.offline).length;
  const alertasAbertos = CLI.alertas.length;
  const chamadosAbertos = CLI.chamados.filter((c) => chEmAberto(c.status)).length;

  const kpi = (icon, val, lbl, kindCls, action) => `
    <button type="button" class="rc ${kindCls}" data-cli-kpi="${action}">
      <div class="rc-head">
        <div class="rc-icon">${icon}</div>
        <div class="rc-label">${lbl}</div>
      </div>
      <div class="rc-value">${val}</div>
    </button>`;

  const svgWifi   = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;
  const svgBell   = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
  const svgTicket = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;

  // Quando sem telemetria, o KPI "Offline" não faz sentido — escondemos
  const kpisHtml = `
    <div class="resumo-grid cli-kpi-grid">
      ${temTelemetria ? kpi(svgWifi, offline, "Offline", offline > 0 ? "rc-bad" : "rc-ok", "offline") : ""}
      ${kpi(svgBell,   alertasAbertos,  "Alertas",   alertasAbertos > 0  ? "rc-warn" : "rc-ok",   "alertas")}
      ${kpi(svgTicket, chamadosAbertos, "Em aberto", chamadosAbertos > 0 ? "rc-warn" : "rc-ok",   "abertos")}
    </div>`;

  const ctaHtml = `
    <button type="button" class="btn btnAccent btn-lg cli-cta-btn" id="cliBtnAbrirChamado">
      <span class="btn-label">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:8px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Abrir chamado
      </span>
    </button>`;

  const svgWater = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c4 5 7 8.5 7 12.5a7 7 0 1 1-14 0c0-4 3-7.5 7-12.5z"/></svg>`;
  const reservHtml = temTelemetria
    ? `<section class="card tec-card">
        <div class="cardHead">
          <h2>${svgWater}Reservatórios</h2>
          <span class="hint">${totalReservatorios} ${totalReservatorios === 1 ? "monitorado" : "monitorados"}</span>
        </div>
        <div class="cli-reserv-grid">${CLI.reservatorios.map(renderReservCard).join("")}</div>
      </section>`
    : "";

  const svgList = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`;
  const chamadosRecentes = CLI.chamados.slice(0, 3);
  const chamadosHtml = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgList}Últimos chamados</h2>
        ${CLI.chamados.length > 0
          ? `<button type="button" class="btn btn-sm" id="cliVerTodosChamados">Ver todos</button>`
          : `<span class="hint">nenhum ainda</span>`}
      </div>
      ${chamadosRecentes.length === 0
        ? `<div class="cli-empty-section">Você ainda não abriu nenhum chamado.</div>`
        : `<div class="ch-list-mob">${chamadosRecentes.map(renderChamadoCardCli).join("")}</div>`}
    </section>`;

  main.innerHTML = kpisHtml + ctaHtml + reservHtml + chamadosHtml;

  if (!temTelemetria) _bindClienteSemTelemetria();

  document.getElementById("cliBtnAbrirChamado")?.addEventListener("click", abrirNovoChamado);
  document.getElementById("cliVerTodosChamados")?.addEventListener("click", () => {
    showScreen("cliente-chamados");
    renderClienteChamados();
  });
  main.querySelectorAll("[data-chamado]").forEach((el) => {
    el.addEventListener("click", () => abrirDetalheChamadoCli(Number(el.dataset.chamado)));
  });
  // KPIs clicáveis: cada card leva pra tela relacionada
  main.querySelectorAll("[data-cli-kpi]").forEach((el) => {
    el.addEventListener("click", () => {
      const a = el.dataset.cliKpi;
      if (a === "offline" || a === "alertas") {
        abrirTelemetriaCliente();
      } else if (a === "abertos") {
        _cliChTab = "aberto";
        showScreen("cliente-chamados");
        renderClienteChamados();
      }
    });
  });
}

function renderReservCard(r) {
  const pct = r.ultima_leitura?.nivel_pct;
  const bombaOn = !!r.ultima_leitura?.bomba_ligada;
  const offline = r.offline;
  let cor = "ok";
  if (offline) cor = "off";
  else if (pct != null && pct < 20) cor = "bad";
  else if (pct != null && pct < 40) cor = "warn";
  const pctStr = pct != null ? `${pct}%` : "—";

  return `
    <div class="cli-reserv cli-reserv-${cor}">
      <div class="cli-reserv-head">
        <div class="cli-reserv-nome">${escapeHtml(r.nome || "Reservatório")}</div>
        ${r.tipo ? `<div class="cli-reserv-tipo">${escapeHtml(r.tipo)}</div>` : ""}
      </div>
      <div class="cli-reserv-pct">${pctStr}</div>
      <div class="cli-reserv-bar">
        <div class="cli-reserv-bar-fill" style="width:${offline ? 0 : Math.max(0, Math.min(100, pct || 0))}%"></div>
      </div>
      <div class="cli-reserv-meta">
        ${offline
          ? `<span class="cli-pill cli-pill-off">OFFLINE</span>`
          : `<span class="cli-pill ${bombaOn ? "cli-pill-on" : "cli-pill-neutral"}">Bomba ${bombaOn ? "ligada" : "desligada"}</span>`}
        ${r.alertas_abertos_count > 0 ? `<span class="cli-pill cli-pill-warn">${r.alertas_abertos_count} alerta${r.alertas_abertos_count > 1 ? "s" : ""}</span>` : ""}
      </div>
    </div>`;
}

// Card de chamado no padrão .ch-row-mob (mesmo do app do técnico).
// Cor lateral por prioridade; pills com categoria + status + meta.
function renderChamadoCardCli(ch) {
  const status   = ch.status || "aberto";
  const stLabel  = CLI_STATUS_LABEL[status] || status;
  const cat      = ch.categoria ? (CLI_CAT_LABEL[ch.categoria] || ch.categoria) : "";
  const titulo   = ch.titulo || (ch.categoria ? `Solicitação: ${ch.categoria.replace(/_/g, " ")}` : `Chamado #${ch.id}`);
  const descTxt  = ch.descricao ? (ch.descricao.length > 140 ? ch.descricao.slice(0, 140) + "…" : ch.descricao) : "";
  const tempo    = tempoAbertoLabel(ch.criado_em);
  const tecnico  = ch.tecnico_nome ? escapeHtml(ch.tecnico_nome) : "";

  const iconTicket = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>`;

  return `
    <button type="button" class="ch-row-mob" data-chamado="${ch.id}" data-pri="${escapeHtml(ch.prioridade || "p3")}">
      <div class="ch-row-mob-icon">${iconTicket}</div>
      <div class="ch-row-mob-head">
        <span class="ch-row-mob-title">${escapeHtml(titulo)}</span>
        <span class="ch-id-cell">CH-${String(ch.id).padStart(3,"0")}</span>
      </div>
      ${descTxt ? `<div class="ch-row-mob-desc"><span>${escapeHtml(descTxt)}</span></div>` : ""}
      <div class="ch-row-mob-pills">
        ${cat ? `<span class="ch-cat-badge">${escapeHtml(cat)}</span>` : ""}
        <span class="ch-st ch-st-${escapeHtml(status)}">${stLabel}</span>
        <span class="ch-row-mob-meta">
          <span>há ${tempo}</span>
          ${tecnico ? `<span class="ch-row-mob-meta-sep"></span><span>${tecnico}</span>` : ""}
        </span>
      </div>
    </button>`;
}

function fmtDataCli(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// ---- TELEMETRIA HISTÓRICA ----
const TELE = {
  deviceId: null,
  dias: 7,
  chart: null,
  loading: false,
};

async function ensureChartJs() {
  if (window.Chart) return;
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${API_BASE}/static/chart.umd.min.js`;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Não foi possível carregar Chart.js"));
    document.head.appendChild(s);
  });
}

async function abrirTelemetriaCliente() {
  showScreen("cliente-telemetria");
  const telCondoEl = document.getElementById("cliTeleCondo");
  if (telCondoEl) telCondoEl.textContent = CLI.condominio?.nome || "—";

  // Garante que temos reservatórios (vem de /cliente/status)
  if (CLI.reservatorios.length === 0) await carregarClienteStatus(false);

  // Default: primeiro reservatório
  if (!TELE.deviceId && CLI.reservatorios[0]) {
    TELE.deviceId = CLI.reservatorios[0].device_id;
  }

  renderTelemetriaCliente();
}

// Bloco "sem telemetria contratada" — usado tanto na tela cheia de Telemetria
// quanto como card compacto na Home. `contexto` controla o tamanho/texto.
function _renderClienteSemTelemetria({ contexto } = {}) {
  const isTela = contexto === "tela";
  const waLink = "https://wa.me/5511966536110?text=" + encodeURIComponent("Olá! Quero saber mais sobre a telemetria General Bombas");

  const checkSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const iconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-9 4 18 3-9h4"/></svg>`;

  const beneficios = [
    "Acompanhamento 24/7 do reservatório",
    "Alertas automáticos de nível baixo, vazamento e falha",
    "Histórico completo e relatórios em PDF",
    "Atendimento técnico mais rápido",
  ];

  return `
    <section class="card tec-card cli-promo${isTela ? " cli-promo-tela" : ""}">
      <div class="cli-promo-icon">${iconSvg}</div>
      <h2 class="cli-promo-title">${isTela ? "Você ainda não tem telemetria" : "Quer monitorar seu reservatório?"}</h2>
      <p class="cli-promo-text">
        ${isTela
          ? "Com a telemetria da General Bombas, você acompanha o <strong>nível dos reservatórios</strong> e o <strong>status das bombas</strong> em tempo real e recebe <strong>alertas automáticos</strong> antes do problema chegar ao morador."
          : "Veja em tempo real o nível do reservatório e receba alertas antes do problema chegar ao morador."}
      </p>
      <ul class="cli-promo-list">
        ${beneficios.map(b => `<li><span class="cli-promo-check">${checkSvg}</span>${b}</li>`).join("")}
      </ul>
      <a class="btn btnAccent btn-lg cli-promo-cta" href="${waLink}" target="_blank" rel="noopener">
        <span class="btn-label">Quero saber mais</span>
      </a>
      <span class="cli-promo-note">Resposta rápida pelo WhatsApp</span>
    </section>`;
}

function _bindClienteSemTelemetria() {
  // O CTA é um <a target="_blank">, não precisa de bind extra.
  // Função existe pra ponto de extensão (tracking, animação, etc.).
}

function renderTelemetriaCliente() {
  const main = document.getElementById("cliTeleMain");
  if (!main) return;

  // Espera o primeiro /cliente/status responder pra não dar flash de propaganda
  if (!CLI.statusCarregado) {
    main.innerHTML = `<section class="card tec-card"><div class="td-card-body"><div class="muted">Carregando…</div></div></section>`;
    return;
  }

  if (CLI.reservatorios.length === 0) {
    main.innerHTML = _renderClienteSemTelemetria({ contexto: "tela" });
    _bindClienteSemTelemetria();
    return;
  }

  const reservChips = CLI.reservatorios.map((r) => `
    <button type="button" class="btn btn-sm ${TELE.deviceId === r.device_id ? "btnAccent" : ""}"
            data-tele-dev="${escapeHtml(r.device_id)}">
      ${escapeHtml(r.nome || "Reservatório")}
    </button>`).join("");

  const periodChips = [
    { dias: 1,  label: "24h" },
    { dias: 7,  label: "7 dias" },
    { dias: 30, label: "30 dias" },
  ].map((p) => `
    <button type="button" class="btn btn-sm ${TELE.dias === p.dias ? "btnAccent" : ""}"
            data-tele-dias="${p.dias}">${p.label}</button>`).join("");

  const svgChart = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`;
  const svgWater = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c4 5 7 8.5 7 12.5a7 7 0 1 1-14 0c0-4 3-7.5 7-12.5z"/></svg>`;
  const svgPump  = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4"/></svg>`;

  // KPIs do topo (mesma régua do desktop)
  const offline   = CLI.reservatorios.filter((r) => r.offline).length;
  const online    = CLI.reservatorios.length - offline;
  const alertasN  = CLI.alertas.length;
  let ultimaIso = null;
  for (const r of CLI.reservatorios) {
    const c = r.ultima_leitura?.criado_em;
    if (!c) continue;
    if (!ultimaIso || new Date(c) > new Date(ultimaIso)) ultimaIso = c;
  }
  const kpiTele = (val, lbl, kindCls) => `
    <div class="rc ${kindCls}">
      <div class="rc-label">${lbl}</div>
      <div class="rc-value">${val}</div>
    </div>`;
  const kpisTeleHtml = `
    <div class="resumo-grid cli-kpi-grid cli-tele-kpis">
      ${kpiTele(CLI.reservatorios.length, "Reservatórios", "rc-neutral")}
      ${kpiTele(online, "Online", online === CLI.reservatorios.length ? "rc-ok" : "rc-warn")}
      ${kpiTele(alertasN, "Alertas", alertasN > 0 ? "rc-bad" : "rc-ok")}
      ${kpiTele(ultimaIso ? `há ${tempoAbertoLabel(ultimaIso)}` : "—", "Última leitura", "rc-neutral")}
    </div>`;

  // Status atual dos reservatórios (mesmos mini-cards da home)
  const reservAgoraHtml = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgWater}Status agora</h2>
        <span class="hint">Tempo real</span>
      </div>
      <div class="cli-reserv-grid">${CLI.reservatorios.map(renderReservCard).join("")}</div>
    </section>`;

  // Status das bombas (lista compacta)
  const bombasHtml = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgPump}Status das bombas</h2>
      </div>
      <ul class="cli-tele-bombas">
        ${CLI.reservatorios.map((r) => {
          const u = r.ultima_leitura;
          const onState = u?.bomba_ligada;
          const cls = onState === true ? "on" : onState === false ? "off" : "uk";
          const lbl = onState === true ? "Ligada" : onState === false ? "Desligada" : "—";
          return `<li>
            <span class="cli-tele-bomba-nome">${escapeHtml(r.nome || "Reservatório")}</span>
            <span class="cli-tele-bomba-pill ${cls}">${lbl}</span>
          </li>`;
        }).join("")}
      </ul>
    </section>`;

  main.innerHTML = `
    ${kpisTeleHtml}
    ${reservAgoraHtml}
    ${bombasHtml}
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgChart}Histórico de nível</h2>
      </div>
      <div class="cli-tele-body">
        <div class="cli-chip-group">
          <span class="rc-label">Reservatório</span>
          <div class="cli-chip-row">${reservChips}</div>
        </div>
        <div class="cli-chip-group">
          <span class="rc-label">Período</span>
          <div class="cli-chip-row">${periodChips}</div>
        </div>
        <div id="cliTeleStats" class="resumo-grid cli-tele-stats" hidden></div>
        <div class="cli-tele-canvas-wrap">
          <canvas id="cliTeleChart"></canvas>
          <div id="cliTeleLoading" class="cli-tele-loading" hidden>Carregando…</div>
        </div>
        <button type="button" class="btn btnAccent btn-lg" id="cliTelePdf">
          <span class="btn-label">📄 Baixar relatório (PDF)</span>
        </button>
      </div>
    </section>`;

  main.querySelectorAll("[data-tele-dev]").forEach((b) => {
    b.addEventListener("click", () => {
      TELE.deviceId = b.dataset.teleDev;
      renderTelemetriaCliente();
    });
  });
  main.querySelectorAll("[data-tele-dias]").forEach((b) => {
    b.addEventListener("click", () => {
      TELE.dias = Number(b.dataset.teleDias);
      renderTelemetriaCliente();
    });
  });
  document.getElementById("cliTelePdf")?.addEventListener("click", baixarRelatorioTelemetria);

  carregarGraficoTelemetria();
}

async function baixarRelatorioTelemetria() {
  if (!TELE.deviceId) return;
  if (IS_DEMO) {
    alert("Modo demo: PDF não disponível. Use a versão com login real.");
    return;
  }
  const btn = document.getElementById("cliTelePdf");
  setBtnLoading(btn, true);
  const token = Storage.getToken();
  try {
    const url = `${API_BASE}/relatorio/pdf?device_id=${encodeURIComponent(TELE.deviceId)}&dias=${TELE.dias}`;
    const r = await fetch(url, { headers: token ? { "Authorization": `Bearer ${token}` } : {} });
    if (!r.ok) {
      let msg = `Erro HTTP ${r.status}`;
      try { const j = await r.json(); if (j?.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const cd = r.headers.get("Content-Disposition") || "";
    const match = cd.match(/filename="?([^"]+)"?/);
    a.download = match ? match[1] : `relatorio-${TELE.deviceId}-${TELE.dias}d.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (err) {
    alert("Não foi possível baixar o relatório: " + err.message);
  } finally {
    setBtnLoading(btn, false);
  }
}

async function carregarGraficoTelemetria() {
  if (TELE.loading) return;
  if (!TELE.deviceId) return;
  TELE.loading = true;
  const loadingEl = document.getElementById("cliTeleLoading");
  if (loadingEl) loadingEl.hidden = false;

  try {
    await ensureChartJs();
    let data;
    if (IS_DEMO) {
      data = gerarHistoricoFakeDemo(TELE.deviceId, TELE.dias);
    } else {
      data = await api(`/cliente/historico?device_id=${encodeURIComponent(TELE.deviceId)}&dias=${TELE.dias}`);
    }
    desenharGraficoTelemetria(data);
  } catch (err) {
    const main = document.getElementById("cliTeleMain");
    if (main) {
      const wrap = main.querySelector(".cli-tele-canvas-wrap");
      if (wrap) wrap.innerHTML = `<div class="alert is-error">${escapeHtml(err.message)}</div>`;
    }
  } finally {
    TELE.loading = false;
    if (loadingEl) loadingEl.hidden = true;
  }
}

// Gera dados sintéticos pra preview no modo demo. Curva senoidal + ruído,
// com amplitude conforme o reservatório (cisterna oscila mais que a caixa).
function gerarHistoricoFakeDemo(deviceId, dias) {
  const now = Date.now();
  const bucketSec = dias <= 1 ? 300 : dias <= 7 ? 3600 : 14400;
  const buckets = Math.min(Math.floor((dias * 86400) / bucketSec), 200);
  const base = deviceId === "RES002" ? 45 : 75;
  const amp  = deviceId === "RES002" ? 25 : 12;
  const leituras = [];
  for (let i = buckets; i >= 0; i--) {
    const t = now - i * bucketSec * 1000;
    const fase = (i / buckets) * Math.PI * (dias <= 1 ? 4 : dias <= 7 ? 8 : 14);
    const ruido = (Math.random() - 0.5) * 6;
    const v = Math.round(Math.max(5, Math.min(95, base + Math.sin(fase) * amp + ruido)));
    leituras.push({
      bucket: new Date(t).toISOString(),
      nivel_pct_avg: v,
      nivel_pct_min: Math.max(0, v - 4),
      nivel_pct_max: Math.min(100, v + 4),
      bomba_ligada: v < 30,
      count: 1,
    });
  }
  const allAvg = leituras.map((l) => l.nivel_pct_avg);
  const stats = {
    min_pct: Math.min(...allAvg),
    max_pct: Math.max(...allAvg),
    avg_pct: Math.round(allAvg.reduce((s, v) => s + v, 0) / allAvg.length),
    total_leituras: leituras.length * 12,
  };
  return { device_id: deviceId, dias, bucket_sec: bucketSec, leituras, stats };
}

function desenharGraficoTelemetria(data) {
  const canvas = document.getElementById("cliTeleChart");
  if (!canvas) return;
  const leituras = Array.isArray(data.leituras) ? data.leituras : [];

  // Stats — usa o mesmo padrão .resumo-grid + .rc do admin
  const statsEl = document.getElementById("cliTeleStats");
  if (statsEl) {
    if (data.stats) {
      const stat = (val, lbl, kind) => `
        <div class="rc ${kind} rc-static">
          <div class="rc-head"><div class="rc-label">${lbl}</div></div>
          <div class="rc-value">${val}</div>
        </div>`;
      statsEl.hidden = false;
      statsEl.innerHTML =
        stat(`${data.stats.min_pct}%`,     "Mínimo",  "rc-bad") +
        stat(`${data.stats.avg_pct}%`,     "Médio",   "rc-neutral") +
        stat(`${data.stats.max_pct}%`,     "Máximo",  "rc-ok") +
        stat(`${data.stats.total_leituras}`, "Leituras", "rc-violet");
    } else {
      statsEl.hidden = false;
      statsEl.innerHTML = `<div class="muted" style="font-size:12px;grid-column:1/-1;text-align:center;padding:12px">Sem dados no período.</div>`;
    }
  }

  if (TELE.chart) { try { TELE.chart.destroy(); } catch {} TELE.chart = null; }
  if (leituras.length === 0) return;

  const labels = leituras.map((l) => {
    const d = new Date(l.bucket);
    return TELE.dias <= 1
      ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  });
  const valores = leituras.map((l) => l.nivel_pct_avg);

  TELE.chart = new Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Nível médio (%)",
        data: valores,
        borderColor: "#f0b014",
        backgroundColor: "rgba(240,176,20,.15)",
        borderWidth: 2,
        fill: true,
        tension: 0.3,
        pointRadius: TELE.dias <= 1 ? 3 : 2,
        pointBackgroundColor: "#f0b014",
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(15,23,42,.95)",
          borderColor: "rgba(240,176,20,.4)",
          borderWidth: 1,
          callbacks: { label: (ctx) => ` ${ctx.parsed.y}%` },
        },
      },
      scales: {
        x: {
          ticks: { color: "#94a3b8", maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
          grid: { color: "rgba(255,255,255,.05)" },
        },
        y: {
          min: 0, max: 100,
          ticks: { color: "#94a3b8", stepSize: 25, callback: (v) => v + "%" },
          grid: { color: "rgba(255,255,255,.05)" },
        },
      },
    },
  });
}

// ---- LISTA de chamados (tela cheia) ----
let _cliChTab = "todos";
function renderClienteChamados() {
  const main = document.getElementById("cliChMain");
  if (!main) return;
  const counts = {
    todos: CLI.chamados.length,
    aberto: CLI.chamados.filter((c) => c.status === "aberto").length,
    em_atendimento: CLI.chamados.filter((c) => c.status === "em_atendimento").length,
    fechado: CLI.chamados.filter((c) => c.status === "fechado").length,
  };
  const filtrados = _cliChTab === "todos" ? CLI.chamados : CLI.chamados.filter((c) => c.status === _cliChTab);

  const svgList   = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`;
  const svgTicket = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  const svgClock  = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
  const svgCheck  = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;

  const kpi = (icon, val, lbl, kindCls, tab) => `
    <button type="button" class="rc ${kindCls}" data-kpi-tab="${tab}">
      <div class="rc-head">
        <div class="rc-icon">${icon}</div>
        <div class="rc-label">${lbl}</div>
      </div>
      <div class="rc-value">${val}</div>
    </button>`;

  const kpisHtml = `
    <div class="resumo-grid cli-kpi-grid">
      ${kpi(svgTicket, counts.aberto,        "Abertos",      counts.aberto        > 0 ? "rc-warn"    : "rc-ok",      "aberto")}
      ${kpi(svgClock,  counts.em_atendimento, "Em atend.",    counts.em_atendimento > 0 ? "rc-warn"   : "rc-neutral", "em_atendimento")}
      ${kpi(svgCheck,  counts.fechado,        "Fechados",     counts.fechado       > 0 ? "rc-ok"      : "rc-neutral", "fechado")}
    </div>`;

  main.innerHTML = `
    ${kpisHtml}
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgList}Meus chamados</h2>
        <span class="hint">${counts.todos} ${counts.todos === 1 ? "chamado" : "chamados"}</span>
      </div>
      <div class="ch-toolbar tec-toolbar">
        <div class="tec-tabs" role="tablist">
          <button class="tec-tab ${_cliChTab === "todos"          ? "is-active" : ""}" data-tab="todos">Todos <span class="tec-tab-count">${counts.todos}</span></button>
          <button class="tec-tab ${_cliChTab === "aberto"         ? "is-active" : ""}" data-tab="aberto">Abertos <span class="tec-tab-count">${counts.aberto}</span></button>
          <button class="tec-tab ${_cliChTab === "em_atendimento" ? "is-active" : ""}" data-tab="em_atendimento">Em atend. <span class="tec-tab-count">${counts.em_atendimento}</span></button>
          <button class="tec-tab ${_cliChTab === "fechado"        ? "is-active" : ""}" data-tab="fechado">Fechados <span class="tec-tab-count">${counts.fechado}</span></button>
        </div>
      </div>
      ${filtrados.length === 0
        ? `<div class="tc-empty">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
               <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
             </svg>
             <p>Nenhum chamado nesta aba</p>
           </div>`
        : `<div class="ch-list-mob">${filtrados.map(renderChamadoCardCli).join("")}</div>`}
    </section>`;

  main.querySelectorAll("[data-kpi-tab]").forEach((b) => {
    b.addEventListener("click", () => { _cliChTab = b.dataset.kpiTab; renderClienteChamados(); });
  });
  main.querySelectorAll(".tec-tab").forEach((b) => {
    b.addEventListener("click", () => { _cliChTab = b.dataset.tab; renderClienteChamados(); });
  });
  main.querySelectorAll("[data-chamado]").forEach((el) => {
    el.addEventListener("click", () => abrirDetalheChamadoCli(Number(el.dataset.chamado)));
  });
}

// ---- NOVO CHAMADO ----
function abrirNovoChamado() {
  showScreen("cliente-novo-chamado");
  const main = document.getElementById("cliNovoMain");
  const svgEdit = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`;

  main.innerHTML = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgEdit}Conte o que aconteceu</h2>
        <span class="hint">resposta em até 24h</span>
      </div>
      <form id="cliNovoForm" class="cli-form" novalidate>
        <label class="cli-form-field">
          <span class="rc-label">Tipo de problema</span>
          <select class="input" id="cliNovoCat">
            ${CLI_CATEGORIAS.map(([k, lbl]) => `<option value="${k}">${escapeHtml(lbl)}</option>`).join("")}
          </select>
        </label>

        <label class="cli-form-field">
          <span class="rc-label">Descreva o que aconteceu</span>
          <textarea class="input cli-textarea" id="cliNovoDesc" maxlength="4000" rows="6"
            placeholder="Ex: faltou água nos últimos 2 dias, ouvi a bomba fazer barulho estranho ontem..."></textarea>
          <span class="hint">Mínimo 5 caracteres. A prioridade é definida automaticamente pelo tipo do problema.</span>
        </label>

        <div class="alert error" id="cliNovoAlert" hidden></div>

        <button type="submit" class="btn btnAccent btn-lg" id="cliNovoSubmit">
          <span class="btn-label">Abrir chamado</span>
        </button>
      </form>
    </section>`;

  document.getElementById("cliNovoForm").addEventListener("submit", (e) => {
    e.preventDefault();
    submeterNovoChamado();
  });
}

async function submeterNovoChamado() {
  const cat = document.getElementById("cliNovoCat").value;
  const desc = document.getElementById("cliNovoDesc").value.trim();
  const alertEl = document.getElementById("cliNovoAlert");
  const btn = document.getElementById("cliNovoSubmit");

  hideAlert(alertEl);
  if (desc.length < 5) {
    showAlert(alertEl, "Descreva o problema com pelo menos 5 caracteres.", "error");
    return;
  }

  setBtnLoading(btn, true);
  try {
    let novo;
    if (IS_DEMO) {
      novo = {
        id: Math.floor(Date.now() / 1000) % 10000,
        status: "aberto",
        prioridade: CLI_CAT_TO_PRIO[cat] || "p3",
        categoria: cat,
        titulo: `Solicitação: ${cat.replace(/_/g, " ")}`,
        descricao: desc,
        criado_em: new Date().toISOString(),
      };
    } else {
      // Prioridade não vai mais no body — o backend deriva da categoria.
      novo = await api("/cliente/chamados", {
        method: "POST",
        body: { categoria: cat, descricao: desc },
      });
    }
    CLI.chamados.unshift({
      ...novo,
      tecnico_nome: null,
      ordem_servico_id: null,
      os_finalizada_em: null,
    });
    _cliChTab = "aberto";
    showScreen("cliente-chamados");
    renderClienteChamados();
  } catch (err) {
    showAlert(alertEl, err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

// ---- DETALHE do chamado ----
async function abrirDetalheChamadoCli(id) {
  CLI.detalheId = id;
  CLI.detalhe = null;
  CLI.detalheMsgs = [];
  showScreen("cliente-chamado-detalhe");
  const main = document.getElementById("cliDetMain");
  const pill = document.getElementById("cliDetStatusPill");
  if (pill) pill.hidden = true;
  main.innerHTML = `
    <section class="td-card"><div class="td-card-body"><div class="muted">Carregando…</div></div></section>`;

  try {
    let ch;
    if (IS_DEMO) {
      ch = CLI.chamados.find((c) => c.id === id);
      if (!ch) throw new Error("Chamado não encontrado");
      // Em demo o detalhe usa o que já está na lista (mesma estrutura)
      ch = { ...ch, os_id: ch.ordem_servico_id, os_numero: ch.os_numero };
      CLI.detalheMsgs = []; // sem backend, thread começa vazia
    } else {
      ch = await api(`/cliente/chamados/${id}`);
      // Mensagens em paralelo, mas tolera falha (a tela ainda carrega).
      // Em chamados fechados a thread some pra dar lugar à avaliação,
      // então não vale a pena baixar.
      if (ch.status === "fechado") {
        CLI.detalheMsgs = [];
      } else {
        try {
          CLI.detalheMsgs = await api(`/cliente/chamados/${id}/mensagens`);
        } catch (e) {
          console.warn("[cli] mensagens:", e.message);
          CLI.detalheMsgs = [];
        }
      }
    }
    CLI.detalhe = ch;
    renderDetalheChamado(ch);
  } catch (err) {
    main.innerHTML = `
      <section class="card tec-card">
        <div class="td-card-body"><div class="alert error">${escapeHtml(err.message)}</div></div>
      </section>`;
  }
}

function renderDetalheChamado(ch) {
  const status = ch.status || "aberto";
  const titulo = ch.titulo || (ch.categoria ? CLI_CAT_LABEL[ch.categoria] || ch.categoria : `Chamado #${ch.id}`);

  document.getElementById("cliDetTitulo").textContent = titulo;
  document.getElementById("cliDetSub").textContent = `CH-${String(ch.id).padStart(3,"0")}`;
  const pill = document.getElementById("cliDetStatusPill");
  if (pill) {
    pill.hidden = false;
    pill.className = `td-status-pill td-status-${status}`;
    pill.textContent = CLI_STATUS_LABEL[status] || status;
  }

  const main = document.getElementById("cliDetMain");

  // ---- Card de resumo (pills + descrição) ----
  const catLabel  = ch.categoria  ? (CLI_CAT_LABEL[ch.categoria]   || ch.categoria)  : null;
  const resumoHtml = `
    <section class="td-card">
      <div class="td-card-body">
        <div class="cli-det-pills">
          ${catLabel  ? `<span class="ch-cat-badge">${escapeHtml(catLabel)}</span>` : ""}
        </div>
        <h2 class="cli-det-titulo">${escapeHtml(titulo)}</h2>
        ${ch.descricao ? `<div class="cli-det-desc">${escapeHtml(ch.descricao)}</div>` : ""}
      </div>
    </section>`;

  // ---- Timeline em .card + .cardHead (visual do admin) ----
  const steps = [
    { key: "criado",      label: "Chamado registrado", at: ch.criado_em, done: true },
    { key: "atendimento", label: ch.tecnico_nome ? `Em atendimento · ${ch.tecnico_nome}` : "Em atendimento",
      at: status !== "aberto" ? ch.atualizado_em : null,
      done: status === "em_atendimento" || status === "fechado",
      current: status === "em_atendimento" },
    status === "cancelado"
      ? { key: "cancelado", label: ch.cancelado_motivo
            ? `Chamado cancelado · ${ch.cancelado_motivo}`
            : "Chamado cancelado",
          at: ch.cancelado_em, done: true, current: false }
      : { key: "fechado",   label: "Atendimento concluído",
          at: ch.fechado_em, done: status === "fechado", current: false },
  ];

  const svgClock = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;

  const timelineHtml = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgClock}Linha do tempo</h2>
      </div>
      <div class="cli-timeline">
        ${steps.map((s, i) => `
          <div class="cli-tl-item ${s.done ? "is-done" : ""} ${s.current ? "is-current" : ""}">
            <div class="cli-tl-dot">${s.done ? "✓" : (i + 1)}</div>
            <div class="cli-tl-body">
              <div class="cli-tl-label">${escapeHtml(s.label)}</div>
              ${s.at ? `<div class="cli-tl-time">${fmtDataCli(s.at)}</div>` : ""}
            </div>
          </div>`).join("")}
      </div>
    </section>`;

  // ---- Avaliação: só o formulário, quando chamado fechado e ainda não
  // avaliado. Depois de enviar, o cliente vê uma confirmação rápida e o
  // card some — a nota/comentário ficam disponíveis apenas para o admin.
  const avaliacaoHtml = (status === "fechado" && !ch.ja_avaliado)
    ? renderAvaliacaoCardForm()
    : "";

  // ---- Mensagens: thread entre cliente e técnico — escondida quando o
  // chamado já está fechado (a avaliação assume esse canal).
  const mensagensHtml = chEmAberto(status) ? renderMensagensCard() : "";

  main.innerHTML = resumoHtml + timelineHtml + avaliacaoHtml + mensagensHtml;

  _bindAvaliacaoForm();
  if (chEmAberto(status)) _bindMensagensForm();
}

// =====================================================================
// MENSAGENS — thread cliente ↔ técnico (alerta_comentarios)
// =====================================================================

function renderMensagensCard() {
  const svgChat = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  return `
    <section class="card tec-card cli-msg-card">
      <div class="cardHead">
        <h2>${svgChat}Mensagens</h2>
        <span class="hint" id="cliMsgCount">${CLI.detalheMsgs.length} ${CLI.detalheMsgs.length === 1 ? "mensagem" : "mensagens"}</span>
      </div>
      <div class="cli-msg-list" id="cliMsgList">
        ${renderMensagensList()}
      </div>
      <form id="cliMsgForm" class="cli-msg-composer" novalidate>
        <div class="cli-msg-preview" id="cliMsgPreview" hidden></div>
        <div class="cli-msg-input-row">
          <label class="cli-msg-photo-btn" for="cliMsgFoto" aria-label="Anexar foto">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
            <input type="file" id="cliMsgFoto" accept="image/*" hidden>
          </label>
          <textarea class="input cli-msg-input" id="cliMsgTexto" rows="1" maxlength="2000"
            placeholder="Escreva uma mensagem…"></textarea>
          <button type="submit" class="cli-msg-send" id="cliMsgSend" aria-label="Enviar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>
        <div class="alert error" id="cliMsgAlert" hidden></div>
      </form>
    </section>`;
}

function renderMensagensList() {
  if (CLI.detalheMsgs.length === 0) {
    return `<div class="cli-empty-section" style="padding:18px 16px">
      Nenhuma mensagem ainda. Use o campo abaixo para mandar texto ou foto pro técnico.
    </div>`;
  }
  return CLI.detalheMsgs.map(renderMensagemItem).join("");
}

function renderMensagemItem(m) {
  const mine = m.autor_id && CLI.user?.id === m.autor_id;
  const role = m.autor_role || (mine ? "cliente" : "tecnico");
  const lado = mine ? "is-mine" : "is-other";
  const nome = m.autor_nome || (role === "tecnico" ? "Técnico" : role === "admin" ? "Atendimento" : "Você");
  const fotoHtml = m.foto_url
    ? `<a class="cli-msg-photo" href="${escapeHtml(_apiUrl(m.foto_url))}" target="_blank" rel="noopener">
         <img src="${escapeHtml(_apiUrl(m.foto_url))}" alt="foto" loading="lazy">
       </a>`
    : "";
  const textoHtml = m.texto ? `<div class="cli-msg-text">${escapeHtml(m.texto)}</div>` : "";
  return `
    <div class="cli-msg-item ${lado}" data-role="${escapeHtml(role)}">
      <div class="cli-msg-bubble">
        <div class="cli-msg-header">
          <span class="cli-msg-author">${escapeHtml(nome)}</span>
          <span class="cli-msg-time">${fmtDataCli(m.criado_em)}</span>
        </div>
        ${fotoHtml}
        ${textoHtml}
      </div>
    </div>`;
}

// foto_url vem como "/uploads/chamados/123/abc.jpg"; em capacitor ou se o
// app for servido de outro host, precisa prefixar com API_BASE.
function _apiUrl(p) {
  if (!p) return "";
  if (/^https?:|^data:|^blob:/i.test(p)) return p;
  return API_BASE + (p.startsWith("/") ? p : "/" + p);
}

let _enviandoMsg = false;
let _fotoMsgPending = null; // data URL aguardando envio

function _bindMensagensForm() {
  const form = document.getElementById("cliMsgForm");
  if (!form) return;

  const inputFoto = document.getElementById("cliMsgFoto");
  inputFoto?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      _fotoMsgPending = await comprimirFoto(f, 1280, 0.78);
      _atualizarPreviewFotoMsg();
    } catch (err) {
      console.error(err);
      alert("Não foi possível processar a imagem.");
    } finally {
      inputFoto.value = ""; // reseta pra permitir escolher a mesma de novo
    }
  });

  // Auto-resize do textarea (1 a 5 linhas)
  const ta = document.getElementById("cliMsgTexto");
  ta?.addEventListener("input", () => {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    enviarMensagemDetalhe();
  });
}

function _atualizarPreviewFotoMsg() {
  const el = document.getElementById("cliMsgPreview");
  if (!el) return;
  if (!_fotoMsgPending) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <img src="${_fotoMsgPending}" alt="prévia">
    <button type="button" class="cli-msg-preview-x" id="cliMsgPreviewX" aria-label="Remover foto">×</button>`;
  document.getElementById("cliMsgPreviewX")?.addEventListener("click", () => {
    _fotoMsgPending = null;
    _atualizarPreviewFotoMsg();
  });
}

async function enviarMensagemDetalhe() {
  if (_enviandoMsg) return;
  const ta = document.getElementById("cliMsgTexto");
  const alertEl = document.getElementById("cliMsgAlert");
  const sendBtn = document.getElementById("cliMsgSend");
  const texto = (ta?.value || "").trim();

  hideAlert(alertEl);
  if (!texto && !_fotoMsgPending) {
    showAlert(alertEl, "Escreva algo ou anexe uma foto.", "error");
    return;
  }

  if (IS_DEMO) {
    // Modo demo: insere a mensagem local sem chamar backend
    CLI.detalheMsgs.push({
      id: Date.now(), texto: texto || null,
      foto_url: _fotoMsgPending || null,
      criado_em: new Date().toISOString(),
      autor_id: CLI.user?.id, autor_nome: CLI.user?.nome || "Você",
      autor_role: "cliente",
    });
    ta.value = ""; ta.style.height = "auto";
    _fotoMsgPending = null; _atualizarPreviewFotoMsg();
    _atualizarMensagensList();
    return;
  }

  _enviandoMsg = true;
  sendBtn.disabled = true;
  try {
    const novo = await api(`/cliente/chamados/${CLI.detalheId}/mensagens`, {
      method: "POST",
      body: { texto: texto || null, foto_base64: _fotoMsgPending || null },
    });
    CLI.detalheMsgs.push(novo);
    ta.value = ""; ta.style.height = "auto";
    _fotoMsgPending = null; _atualizarPreviewFotoMsg();
    _atualizarMensagensList();
  } catch (err) {
    showAlert(alertEl, err.message, "error");
  } finally {
    _enviandoMsg = false;
    sendBtn.disabled = false;
  }
}

function _atualizarMensagensList() {
  const list = document.getElementById("cliMsgList");
  if (list) {
    list.innerHTML = renderMensagensList();
    // scroll pro fim
    list.scrollTop = list.scrollHeight;
  }
  const count = document.getElementById("cliMsgCount");
  if (count) count.textContent =
    `${CLI.detalheMsgs.length} ${CLI.detalheMsgs.length === 1 ? "mensagem" : "mensagens"}`;
}

// =====================================================================
// AVALIAÇÃO — só aparece depois que o chamado é fechado
// =====================================================================

let _avaliacaoNota = 0;

function renderAvaliacaoCardForm() {
  _avaliacaoNota = 0;
  const svgStar = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  return `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgStar}Como foi o atendimento?</h2>
        <span class="hint">Ajuda a equipe a melhorar</span>
      </div>
      <form id="cliAvaliacaoForm" class="cli-form" novalidate>
        <div class="cli-stars-row" id="cliStarsRow" role="radiogroup" aria-label="Nota">
          ${[1,2,3,4,5].map((n) => `
            <button type="button" class="cli-star" data-nota="${n}" role="radio" aria-checked="false" aria-label="${n} estrela${n>1?"s":""}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            </button>`).join("")}
        </div>
        <label class="cli-form-field">
          <span class="rc-label">Quer comentar algo? (opcional)</span>
          <textarea class="input cli-textarea" id="cliAvaliacaoComent" maxlength="1000" rows="3"
            placeholder="Ex: técnico atencioso, problema resolvido na primeira visita."></textarea>
        </label>
        <div class="alert error" id="cliAvaliacaoAlert" hidden></div>
        <button type="submit" class="btn btnAccent btn-lg" id="cliAvaliacaoSubmit">
          <span class="btn-label">Enviar avaliação</span>
        </button>
      </form>
    </section>`;
}

function _bindAvaliacaoForm() {
  const form = document.getElementById("cliAvaliacaoForm");
  if (!form) return;
  const starsRow = document.getElementById("cliStarsRow");
  starsRow.querySelectorAll(".cli-star").forEach((btn) => {
    btn.addEventListener("click", () => {
      _avaliacaoNota = Number(btn.dataset.nota);
      starsRow.querySelectorAll(".cli-star").forEach((s) => {
        const n = Number(s.dataset.nota);
        s.classList.toggle("is-filled", n <= _avaliacaoNota);
        s.setAttribute("aria-checked", n === _avaliacaoNota ? "true" : "false");
        s.querySelector("svg")?.setAttribute("fill", n <= _avaliacaoNota ? "currentColor" : "none");
      });
    });
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    enviarAvaliacao();
  });
}

async function enviarAvaliacao() {
  const alertEl = document.getElementById("cliAvaliacaoAlert");
  const btn = document.getElementById("cliAvaliacaoSubmit");
  const coment = document.getElementById("cliAvaliacaoComent").value.trim();

  hideAlert(alertEl);
  if (!_avaliacaoNota) {
    showAlert(alertEl, "Toque em uma das estrelas para dar a nota.", "error");
    return;
  }

  if (!IS_DEMO) {
    setBtnLoading(btn, true);
    try {
      await api(`/cliente/chamados/${CLI.detalheId}/avaliar`, {
        method: "POST",
        body: { nota: _avaliacaoNota, comentario: coment || null },
      });
    } catch (err) {
      showAlert(alertEl, err.message, "error");
      setBtnLoading(btn, false);
      return;
    }
    setBtnLoading(btn, false);
  }

  // Marca como avaliado pro caso de re-render no mesmo ciclo. A nota/comentário
  // não ficam no estado local — o cliente não vê isso de volta.
  if (CLI.detalhe) CLI.detalhe.ja_avaliado = true;

  // Substitui o card do formulário por uma confirmação inline e some depois.
  const formCard = document.getElementById("cliAvaliacaoForm")?.closest("section.card");
  if (formCard) {
    formCard.innerHTML = `
      <div class="cli-aval-thanks">
        <div class="cli-aval-thanks-icon">
          <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>
        <div class="cli-aval-thanks-title">Obrigado pela avaliação!</div>
        <div class="cli-aval-thanks-sub">Sua opinião ajuda a equipe a melhorar.</div>
      </div>`;
    setTimeout(() => { formCard.remove(); }, 4000);
  }
}

// ---- CONTA — perfil + trocar senha + sair ----
function abrirTelaConta() {
  showScreen("cliente-conta");
  const sub = document.getElementById("cliContaSub");
  if (sub) sub.textContent = CLI.condominio?.nome || CLI.user?.email || "—";
  renderClienteConta();
}

function _iniciaisNome(nome) {
  if (!nome) return "?";
  const partes = String(nome).trim().split(/\s+/);
  const a = partes[0]?.[0] || "";
  const b = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (a + b).toUpperCase() || "?";
}

function renderClienteConta() {
  const main = document.getElementById("cliContaMain");
  if (!main) return;

  const user = CLI.user || {};
  const condo = CLI.condominio || {};
  const endLinha = [condo.endereco, condo.bairro, condo.cidade].filter(Boolean).join(", ") || "—";

  const svgUser = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
  const svgLock = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;

  main.innerHTML = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgUser}Seus dados</h2>
      </div>
      <div class="cli-conta-hero">
        <div class="cli-conta-avatar">${escapeHtml(_iniciaisNome(user.nome))}</div>
        <div class="cli-conta-hero-text">
          <div class="cli-conta-nome">${escapeHtml(user.nome || "—")}</div>
          <div class="cli-conta-email">${escapeHtml(user.email || "—")}</div>
        </div>
      </div>
      <div class="cli-info-row">
        <span class="cli-info-row-label">Condomínio</span>
        <span class="cli-info-row-value">${escapeHtml(condo.nome || "—")}</span>
      </div>
      <div class="cli-info-row">
        <span class="cli-info-row-label">Endereço</span>
        <span class="cli-info-row-value">${escapeHtml(endLinha)}</span>
      </div>
    </section>

    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgLock}Alterar senha</h2>
      </div>
      <form id="cliSenhaForm" class="cli-form" novalidate autocomplete="off">
        <label class="cli-form-field">
          <span class="rc-label">Senha atual</span>
          <input class="input" type="password" id="cliSenhaAtual" autocomplete="current-password" required>
        </label>
        <label class="cli-form-field">
          <span class="rc-label">Nova senha</span>
          <input class="input" type="password" id="cliSenhaNova" autocomplete="new-password" minlength="6" required>
          <span class="hint">Mínimo 6 caracteres</span>
        </label>
        <label class="cli-form-field">
          <span class="rc-label">Confirmar nova senha</span>
          <input class="input" type="password" id="cliSenhaNova2" autocomplete="new-password" minlength="6" required>
        </label>

        <div class="alert" id="cliSenhaAlert" hidden></div>

        <button type="submit" class="btn btnAccent btn-lg" id="cliSenhaSubmit">
          <span class="btn-label">Salvar nova senha</span>
        </button>
      </form>
    </section>

    <button type="button" class="btn btn-lg cli-conta-logout" id="cliBtnSair">
      <span class="btn-label">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:8px">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
        </svg>
        Sair da conta
      </span>
    </button>`;

  document.getElementById("cliSenhaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    submitTrocarSenha();
  });
  document.getElementById("cliBtnSair").addEventListener("click", () => {
    pararPollingCliente();
    Storage.clear();
    showScreen("login");
  });
}

async function submitTrocarSenha() {
  const atual = document.getElementById("cliSenhaAtual").value;
  const nova  = document.getElementById("cliSenhaNova").value;
  const nova2 = document.getElementById("cliSenhaNova2").value;
  const alertEl = document.getElementById("cliSenhaAlert");
  const btn = document.getElementById("cliSenhaSubmit");

  hideAlert(alertEl);

  if (!atual || !nova || !nova2) {
    showAlert(alertEl, "Preencha todos os campos.", "error");
    return;
  }
  if (nova.length < 6) {
    showAlert(alertEl, "A nova senha deve ter pelo menos 6 caracteres.", "error");
    return;
  }
  if (nova !== nova2) {
    showAlert(alertEl, "As novas senhas não conferem.", "error");
    return;
  }
  if (nova === atual) {
    showAlert(alertEl, "A nova senha precisa ser diferente da atual.", "error");
    return;
  }

  if (IS_DEMO) {
    showAlert(alertEl, "Modo demo: alteração de senha não disponível.", "info");
    return;
  }

  setBtnLoading(btn, true);
  try {
    await api("/cliente/trocar-senha", {
      method: "POST",
      body: { senha_atual: atual, senha_nova: nova },
    });
    document.getElementById("cliSenhaForm").reset();
    showAlert(alertEl, "Senha atualizada com sucesso.", "success");
  } catch (err) {
    showAlert(alertEl, err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

// ─── Chat de Suporte Interno ─────────────────────────────────────────────────

const SUP = {
  convId:     null,
  ultimaMsg:  null,   // ISO da última mensagem para polling incremental
  pollTimer:  null,
  enviando:   false,
};

async function abrirSuporteCliente() {
  showScreen("cliente-suporte");
  _supLimpar();
  await _supCarregar();
  _supBindComposer();
  _supIniciarPoll();
}

function _supLimpar() {
  const msgs = document.getElementById("cliSuporteMsgs");
  if (msgs) msgs.innerHTML = "";
  _supSetTyping(false);
  _supSetBanner(false);
  clearInterval(SUP.pollTimer);
  SUP.pollTimer = null;
  SUP.ultimaMsg = null;
}

async function _supCarregar() {
  if (IS_DEMO) { _supRenderMensagens(_supDemoMsgs()); return; }
  try {
    const data = await api("/cliente/chat");
    SUP.convId = data.conversa_id;
    _supRenderMensagens(data.mensagens || []);
    _supSetBanner(data.aguardando_atendente);
    if (data.mensagens?.length) {
      SUP.ultimaMsg = data.mensagens[data.mensagens.length - 1].criado_em;
    }
  } catch (_) {}
}

function _supRenderMensagens(msgs) {
  const el = document.getElementById("cliSuporteMsgs");
  if (!el) return;
  el.innerHTML = msgs.map(_supMsgHtml).join("");
  el.scrollTop = el.scrollHeight;
}

function _supAppendMsg(msg) {
  const el = document.getElementById("cliSuporteMsgs");
  if (!el) return;
  el.insertAdjacentHTML("beforeend", _supMsgHtml(msg));
  el.scrollTop = el.scrollHeight;
  SUP.ultimaMsg = msg.criado_em;
}

function _supMsgHtml(msg) {
  const isMine = msg.direcao === "entrada";
  const texto  = escapeHtml(msg.conteudo || "");
  const hora   = msg.criado_em ? new Date(msg.criado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
  return `<div class="cli-msg-item ${isMine ? "is-mine" : "is-other"}">
    <div class="cli-msg-bubble">
      <div class="cli-msg-text">${texto}</div>
      <div class="cli-msg-time">${hora}</div>
    </div>
  </div>`;
}

function _supSetTyping(on) {
  const el = document.getElementById("cliSuporteTyping");
  if (el) el.textContent = on ? "Assistente está digitando…" : "";
}

function _supSetBanner(on) {
  const el = document.getElementById("cliSuporteBanner");
  if (el) el.style.display = on ? "block" : "none";
  const composer = document.getElementById("cliSuporteComposer");
  if (composer) composer.style.display = on ? "none" : "flex";
}

async function _supEnviar() {
  if (SUP.enviando) return;
  const input = document.getElementById("cliSuporteInput");
  const texto = input?.value?.trim();
  if (!texto) return;

  SUP.enviando = true;
  document.getElementById("cliSuporteSend")?.setAttribute("disabled", "");
  input.value = "";
  input.style.height = "";

  // Mostra a mensagem do cliente imediatamente e indicador de digitação
  _supAppendMsg({ direcao: "entrada", conteudo: texto, criado_em: new Date().toISOString() });
  _supSetTyping(true);

  try {
    const data = await api("/cliente/chat/mensagem", { method: "POST", body: { texto } });
    _supSetTyping(false);
    if (data.aguardando_atendente) _supSetBanner(true);
    // Recarrega do servidor para garantir timestamps corretos (evita loop no poll)
    await _supCarregar();
  } catch (e) {
    _supSetTyping(false);
    console.error("[suporte] erro ao enviar:", e.message);
  }

  SUP.enviando = false;
  document.getElementById("cliSuporteSend")?.removeAttribute("disabled");
}

function _supIniciarPoll() {
  clearInterval(SUP.pollTimer);
  SUP.pollTimer = setInterval(async () => {
    if (!SUP.convId || IS_DEMO) return;
    // Só pollar quando a tela estiver ativa
    if (!document.querySelector('[data-screen="cliente-suporte"][data-active]')) {
      clearInterval(SUP.pollTimer);
      return;
    }
    try {
      const desde = SUP.ultimaMsg || new Date(0).toISOString();
      const data = await api(`/cliente/chat/mensagens?desde=${encodeURIComponent(desde)}`);
      // Só adiciona mensagens de saída novas com timestamp maior que o atual
      (data.mensagens || [])
        .filter(m => m.direcao === "saida" && (!SUP.ultimaMsg || m.criado_em > SUP.ultimaMsg))
        .forEach(_supAppendMsg);
      if (data.aguardando_atendente) _supSetBanner(true);
    } catch (_) {}
  }, 5000);
}

function _supBindComposer() {
  const input  = document.getElementById("cliSuporteInput");
  const btn    = document.getElementById("cliSuporteSend");
  if (!input || !btn) return;
  if (input.dataset.supBound) return; // já foi vinculado — evita listeners duplicados
  input.dataset.supBound = "1";

  input.addEventListener("input", () => {
    input.style.height = "";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  });

  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); _supEnviar(); }
  });

  btn.addEventListener("click", _supEnviar);
}

function _supDemoMsgs() {
  return [
    { direcao: "saida",   conteudo: "Olá! Sou o assistente da General Bombas. Como posso ajudar?", criado_em: new Date(Date.now() - 60000).toISOString() },
    { direcao: "entrada", conteudo: "Preciso de informações sobre o contrato.", criado_em: new Date(Date.now() - 30000).toISOString() },
    { direcao: "saida",   conteudo: "Claro! Pode me dar mais detalhes sobre o que precisa saber?", criado_em: new Date().toISOString() },
  ];
}

// ---- Eventos do cliente ----
function _bindClienteUI() {
  document.querySelectorAll(
    '[data-screen="cliente-home"] [data-cli-tab], [data-screen="cliente-chamados"] [data-cli-tab], [data-screen="cliente-telemetria"] [data-cli-tab], [data-screen="cliente-conta"] [data-cli-tab], [data-screen="cliente-suporte"] [data-cli-tab]'
  ).forEach((b) => {
    b.addEventListener("click", () => {
      const tab = b.dataset.cliTab;
      if (tab === "home") {
        showScreen("cliente-home");
        renderClienteHome({ loading: false });
      } else if (tab === "chamados") {
        showScreen("cliente-chamados");
        renderClienteChamados();
      } else if (tab === "telemetria") {
        abrirTelemetriaCliente();
      } else if (tab === "suporte") {
        abrirSuporteCliente();
      } else if (tab === "conta") {
        abrirTelaConta();
      }
    });
  });

  document.getElementById("cliBtnNovoChamado")?.addEventListener("click", abrirNovoChamado);
  document.getElementById("cliNovoBack")?.addEventListener("click", () => {
    showScreen("cliente-chamados");
    renderClienteChamados();
  });
  document.getElementById("cliDetBack")?.addEventListener("click", () => {
    showScreen("cliente-chamados");
    renderClienteChamados();
  });
}
_bindClienteUI();

// =====================================================================
// TÉCNICO — Conta / Perfil (bottom nav 2 abas)
// =====================================================================

function abrirTelaContaTec() {
  showScreen("tecnico-conta");
  const sub = document.getElementById("tecContaSub");
  if (sub) sub.textContent = TC.user?.email || TC.user?.nome || "—";
  renderContaTec();
}

function renderContaTec() {
  const main = document.getElementById("tecContaMain");
  if (!main) return;

  const user = TC.user || {};
  const svgUser = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
  const svgGps  = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;
  const svgLock = `<svg class="head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;

  // Estado do GPS — o MESMO texto do cabeçalho e da faixa (ver gpsEstado).
  // Antes a Conta tinha a régua dela, e dizia "Ativo — enviando posição" com a
  // permissão negada.
  const gpsStatus = gpsEstadoCurto();

  main.innerHTML = `
    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgUser}Seus dados</h2>
      </div>
      <div class="cli-conta-hero">
        <div class="cli-conta-avatar" style="${user.foto_url ? "padding:0;overflow:hidden;" : ""}">
          ${user.foto_url
            ? `<img src="${user.foto_url}" alt="foto" style="width:100%;height:100%;object-fit:cover;">`
            : escapeHtml(_iniciaisNome(user.nome))}
        </div>
        <div class="cli-conta-hero-text">
          <div class="cli-conta-nome">${escapeHtml(user.nome || "—")}</div>
          <div class="cli-conta-email">${escapeHtml(user.email || "—")}</div>
        </div>
      </div>
      ${user.especialidade ? `
        <div class="cli-info-row">
          <span class="cli-info-row-label">Especialidade</span>
          <span class="cli-info-row-value">${escapeHtml(user.especialidade)}</span>
        </div>` : ""}
    </section>

    <section class="card tec-card">
      <div class="cardHead">
        <h2>${svgGps}Este aparelho</h2>
      </div>
      <div class="cli-info-row">
        <span class="cli-info-row-label">Localização</span>
        <span class="cli-info-row-value" id="tecContaGpsStatus">${escapeHtml(gpsStatus)}</span>
      </div>
      <div class="cli-info-row">
        <span class="cli-info-row-label">Expediente</span>
        <span class="cli-info-row-value">${GPS_HORA_INI}h às ${GPS_HORA_FIM}h</span>
      </div>
      <!-- A versão do app (26/11/2026): o APK é instalado à mão, celular por
           celular, e esta linha é como se confere quem já atualizou. -->
      <div class="cli-info-row">
        <span class="cli-info-row-label">Versão do app</span>
        <span class="cli-info-row-value">${escapeHtml(APP_VERSAO)}</span>
      </div>
    </section>

    <!-- Trocar senha entra RECOLHIDO (26/11/2026): é coisa rara, e aberto ele
         era a maior peça da tela, com o maior botão amarelo dela. -->
    <section class="card tec-card tec-senha" id="tecSenhaCard">
      <button type="button" class="tec-senha-abrir" id="tecSenhaAbrir" aria-expanded="false">
        <span>${svgLock}Trocar senha</span>
        <svg class="tec-senha-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
      </button>
      <form id="tecSenhaForm" class="cli-form" novalidate autocomplete="off" hidden>
        <label class="cli-form-field">
          <span class="rc-label">Senha atual</span>
          <input class="input" type="password" id="tecSenhaAtual" autocomplete="current-password" required>
        </label>
        <label class="cli-form-field">
          <span class="rc-label">Nova senha</span>
          <input class="input" type="password" id="tecSenhaNova" autocomplete="new-password" minlength="6" required>
          <span class="hint">Mínimo 6 caracteres</span>
        </label>
        <label class="cli-form-field">
          <span class="rc-label">Confirmar nova senha</span>
          <input class="input" type="password" id="tecSenhaNova2" autocomplete="new-password" minlength="6" required>
        </label>

        <div class="alert" id="tecSenhaAlert" hidden></div>

        <button type="submit" class="btn btnAccent btn-lg" id="tecSenhaSubmit">
          <span class="btn-label">Salvar nova senha</span>
        </button>
      </form>
    </section>

    <button type="button" class="btn btn-lg cli-conta-logout" id="tecBtnSair">
      <span class="btn-label">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:8px">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
        </svg>
        Sair da conta
      </span>
    </button>`;

  document.getElementById("tecSenhaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    submitTrocarSenhaTec();
  });
  document.getElementById("tecSenhaAbrir").addEventListener("click", (e) => {
    const form = document.getElementById("tecSenhaForm");
    const abrir = form.hidden;
    form.hidden = !abrir;
    e.currentTarget.setAttribute("aria-expanded", String(abrir));
    document.getElementById("tecSenhaCard").classList.toggle("is-aberto", abrir);
    if (abrir) document.getElementById("tecSenhaAtual")?.focus();
  });
  document.getElementById("tecBtnSair").addEventListener("click", () => {
    pararPollingTecnico();
    gpsStop();
    Storage.clear();
    document.getElementById("loginSenha").value = "";
    hideAlert(document.getElementById("loginAlert"));
    showScreen("login");
  });
}

async function submitTrocarSenhaTec() {
  const atual = document.getElementById("tecSenhaAtual").value;
  const nova  = document.getElementById("tecSenhaNova").value;
  const nova2 = document.getElementById("tecSenhaNova2").value;
  const alertEl = document.getElementById("tecSenhaAlert");
  const btn = document.getElementById("tecSenhaSubmit");

  hideAlert(alertEl);
  if (!atual || !nova || !nova2)  return showAlert(alertEl, "Preencha todos os campos.", "error");
  if (nova.length < 6)            return showAlert(alertEl, "A nova senha deve ter pelo menos 6 caracteres.", "error");
  if (nova !== nova2)             return showAlert(alertEl, "As novas senhas não conferem.", "error");
  if (nova === atual)             return showAlert(alertEl, "A nova senha precisa ser diferente da atual.", "error");

  if (IS_DEMO) {
    showAlert(alertEl, "Modo demo: alteração de senha não disponível.", "info");
    return;
  }

  setBtnLoading(btn, true);
  try {
    await api("/auth/trocar-senha", {
      method: "POST",
      body: { senha_atual: atual, senha_nova: nova },
    });
    document.getElementById("tecSenhaForm").reset();
    showAlert(alertEl, "Senha atualizada com sucesso.", "success");
  } catch (err) {
    showAlert(alertEl, err.message, "error");
  } finally {
    setBtnLoading(btn, false);
  }
}

// ============== TÉCNICO — ROTEIRO DE PREVENTIVAS ==============
//
// O roteiro lista PLANOS de manutenção, não chamados. O chamado P4 só nasce
// quando o técnico chega no prédio e toca "Iniciar" (POST /:id/executar-agora),
// o que evita chamado fantasma pro que não foi feito e faz `ultima_em` guardar
// a data real do serviço. Agrupa por condomínio porque um prédio costuma ter
// 2-3 planos (caixa, bomba, elétrica) resolvidos na mesma visita.
const RT = {
  planos: [],
  zonas: [],
  antecedencia: 7,
  sort: "proximidade",   // proximidade | atrasados
  syncedAt: null,
};

const RT_LIMITE_LONGE_KM = 1; // acima disso, "Iniciar" avisa (mas não bloqueia)

function rtDiasAte(iso) {
  if (!iso) return null;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(String(iso).slice(0, 10) + "T00:00:00");
  return Math.round((alvo - hoje) / 86400000);
}

// ⚠️ O MÊS É A UNIDADE DA PREVENTIVA, NÃO O DIA (04/09/2026). Regra do Pedro:
// as preventivas dos condomínios são feitas entre o dia 1 e o dia 10 de cada
// mês, e a `proxima_em` marca o MÊS da visita — não um prazo que estoura à
// meia-noite do dia seguinte. Medido em produção: 73 planos mensais, 71 com
// `proxima_em` no dia 4; o roteiro marcaria os 71 como "atrasado 1 dia" no dia
// 5, com a equipe dentro da janela normal.
//
// ⚠️ A REGRA É A DO `GET /operador/preventivas` (`proxima_em` < dia 1 da
// competência), que era a única tela da casa a acertar. O painel de planos do
// admin foi alinhado na mesma rodada.
//
// ⚠️ O DIA 10 NÃO APARECE EM LUGAR NENHUM: ele descreve a prática, não uma
// cláusula. Ver `memory-bank/decisions.md`.
//
// Fatia a string em vez de parsear: `proxima_em` é DATE sem fuso.
function rtMesesAte(iso) {
  if (!iso) return null;
  const p = String(iso).slice(0, 10).split("-");
  const a = Number(p[0]), m = Number(p[1]);
  if (!a || !m) return null;
  const hoje = new Date();
  return (a - hoje.getFullYear()) * 12 + (m - 1 - hoje.getMonth());
}

const RT_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
                  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function rtMesRot(iso) {
  const p = String(iso).slice(0, 10).split("-");
  return RT_MESES[Number(p[1]) - 1] || "—";
}

function rtPrazoLabel(iso) {
  const dm = rtMesesAte(iso);
  if (dm == null) return { txt: "sem data", cls: "" };
  // Atrasado é mês anterior, e só. Dentro do mês da data a preventiva é o
  // trabalho DESTE mês — não é dívida, mesmo passado o dia.
  if (dm < 0)   return { txt: `atrasado desde ${rtMesRot(iso)}`, cls: "is-atrasado" };
  if (dm === 0) return { txt: "este mês", cls: "is-hoje" };
  return { txt: `em ${rtMesRot(iso)}`, cls: "" };
}

function rtDistanciaKm(p) {
  if (!TC.geo || p.lat == null || p.lng == null) return null;
  return haversineKm(Number(TC.geo.lat), Number(TC.geo.lng), Number(p.lat), Number(p.lng));
}

function rtDistLabel(km) {
  if (km == null) return null;
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

// Agrupa os planos por condomínio — a unidade do roteiro é a visita, não o plano.
function rtAgrupar() {
  const mapa = new Map();
  for (const p of RT.planos) {
    if (!mapa.has(p.condominio_id)) {
      mapa.set(p.condominio_id, {
        condominio_id: p.condominio_id,
        nome: p.condominio_nome,
        endereco: p.endereco, bairro: p.bairro, cidade: p.cidade,
        zona: p.zona, lat: p.lat, lng: p.lng,
        planos: [],
      });
    }
    mapa.get(p.condominio_id).planos.push(p);
  }

  const grupos = [...mapa.values()].map((g) => {
    const dist = rtDistanciaKm(g);
    // O grupo herda o pior prazo entre seus planos (o mais atrasado manda).
    // ⚠️ AQUI O DIA CONTINUA VALENDO, e é de propósito: isto ORDENA a lista, não
    // rotula nada. Em meses, os 71 prédios do mesmo mês empatariam e a ordem
    // viraria a de chegada. Rótulo é mês (ver `rtPrazoLabel`); ordenação é dia.
    const piorDias = g.planos.reduce((min, p) => {
      const d = rtDiasAte(p.proxima_em);
      return d != null && (min == null || d < min) ? d : min;
    }, null);
    return { ...g, dist, piorDias };
  });

  grupos.sort((a, b) => {
    if (RT.sort === "atrasados") {
      const da = a.piorDias ?? 999;
      const db = b.piorDias ?? 999;
      if (da !== db) return da - db;
    }
    if (a.dist == null && b.dist == null) return (a.piorDias ?? 999) - (b.piorDias ?? 999);
    if (a.dist == null) return 1;
    if (b.dist == null) return -1;
    return a.dist - b.dist;
  });

  return grupos;
}

async function carregarRoteiro(silent = false) {
  if (IS_DEMO) return; // demo não tem backend — evita request que sempre falha
  const lista = document.getElementById("rtList");
  const empty = document.getElementById("rtEmpty");
  const alertEl = document.getElementById("rtAlert");
  const refresh = document.getElementById("rtRefresh");
  if (!lista) return;

  if (!silent) {
    lista.innerHTML = Array.from({ length: 3 }).map(() => `<div class="tc-skel"></div>`).join("");
    empty.hidden = true;
    hideAlert(alertEl);
  }
  refresh?.classList.add("is-refreshing");

  try {
    const data = await api("/planos-manutencao/meu-roteiro");
    RT.planos       = Array.isArray(data?.planos) ? data.planos : [];
    RT.zonas        = Array.isArray(data?.zonas) ? data.zonas : [];
    RT.antecedencia = Number(data?.antecedencia_dias) || 7;
    // Feitos do mês: backend de 26/11/2026 em diante. Servidor antigo não
    // manda o campo, e a barra simplesmente não conta feitos.
    RT.feitos       = Array.isArray(data?.feitos_mes) ? data.feitos_mes : [];
    RT.syncedAt     = new Date();
    renderRoteiro();
  } catch (err) {
    if (!silent) showAlert(alertEl, err.message, "error");
  } finally {
    refresh?.classList.remove("is-refreshing");
  }
}

function renderRoteiro() {
  const lista = document.getElementById("rtList");
  const empty = document.getElementById("rtEmpty");
  if (!lista) return;

  const grupos = rtAgrupar();

  // Cabeçalho: as zonas do técnico. A janela de dias saiu do texto: desde
  // 24/11 o roteiro é o mês atual, e é isso que o título já diz.
  const sub = document.getElementById("rtSub");
  if (sub) sub.textContent = RT.zonas.length ? RT.zonas.join(" · ") : "Sem zona atribuída";

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt("rtSync", RT.syncedAt ? syncLabel(RT.syncedAt) : "—");

  // ⚠️ O PLACAR DE QUATRO NÚMEROS VIROU UMA FRASE E UMA BARRA (26/11/2026).
  // "Prédios · Serviços · Atrasadas · Esperando" pedia que o técnico somasse
  // de cabeça para saber como estava o mês. A pergunta dele é uma só: quanto
  // falta. Feitos vêm do backend (`feitos_mes`); a fazer é o roteiro.
  //
  // ⚠️ ATRASADO É EM MESES, não em dias (ver rtPrazoLabel) — é o mesmo corte
  // que separa a seção "Atrasados" logo abaixo, senão a barra e a lista
  // contariam diferente.
  const atrasado = (g) => {
    const prox = g.planos.reduce((min, p) => (!min || p.proxima_em < min ? p.proxima_em : min), null);
    return rtMesesAte(prox) < 0;
  };
  const atrasados = grupos.filter(atrasado);
  const aFazer = grupos.filter((g) => !atrasado(g));
  const feitos = RT.feitos || [];
  const total = feitos.length + grupos.length;

  const mesEl = document.getElementById("rtMes");
  if (mesEl) {
    const mesNome = RT_MESES[new Date().getMonth()];
    const pct = (n) => (total ? (n / total) * 100 : 0).toFixed(1);
    mesEl.innerHTML = `
      <h3 class="rt-mes-nome">${mesNome.charAt(0).toUpperCase() + mesNome.slice(1)}</h3>
      <p class="rt-mes-frase">${total
        ? `${feitos.length} de ${total} prédio${total === 1 ? "" : "s"} feito${total === 1 ? "" : "s"}`
        : "Nenhuma preventiva para você este mês"}</p>
      ${total ? `
        <div class="rt-barra" role="img" aria-label="${feitos.length} feitos, ${atrasados.length} atrasados, ${aFazer.length} a fazer">
          <i class="f" style="width:${pct(feitos.length)}%"></i><i class="a" style="width:${pct(atrasados.length)}%"></i>
        </div>
        <div class="rt-legenda">
          <span class="f">${feitos.length} feito${feitos.length === 1 ? "" : "s"}</span>
          <span class="a">${atrasados.length} atrasado${atrasados.length === 1 ? "" : "s"}</span>
          <span class="r">${aFazer.length} a fazer</span>
        </div>` : ""}`;
  }

  rtRenderDesvio();
  rtAtualizarBadge();

  if (!grupos.length && !feitos.length) {
    lista.innerHTML = "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  // A lista na ordem do que pede decisão: atrasados, a fazer, feitos. Dentro
  // de cada seção continua valendo a ordenação escolhida (proximidade ou
  // atraso), e o número do cartão segue a ordem da tela.
  const tit = (txt, n) => `<div class="rt-sec-tit"><h4>${txt}</h4><span>${n}</span></div>`;
  let n = 0;
  let html = "";
  if (atrasados.length) html += tit("Atrasados", atrasados.length) + atrasados.map((g) => rtCardPredio(g, ++n)).join("");
  if (aFazer.length) html += tit("A fazer", aFazer.length) + aFazer.map((g) => rtCardPredio(g, ++n)).join("");
  if (feitos.length) {
    html += tit("Feitos", feitos.length) + `<div class="rt-feitos">${feitos.map((f) => `
      <button type="button" class="rt-feito" data-chamado="${f.chamado_id}">
        <span><strong>${escapeHtml(f.condominio_nome || "—")}</strong>
          <small>${escapeHtml([f.os_numero, f.fechado_em ? new Date(f.fechado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : null].filter(Boolean).join(" · "))}</small></span>
        <span class="rt-feito-selo">Feito</span>
      </button>`).join("")}</div>`;
  }
  lista.innerHTML = html;
}

// ⚠️ UMA DEFINIÇÃO SÓ, lida pelo card, pelos números do topo e pelo badge da
// aba (14/09/2026). Enquanto "tem chamado" era sinônimo de "em andamento", os
// três podiam contar do seu jeito sem ninguém notar; agora que a situação
// decide se há ação, três contagens diferentes seriam três respostas para
// "tenho trabalho aqui?" — o mesmo erro que o `estadoDa` do backend existe
// para não deixar acontecer entre a tela do operador e esta.
function rtSituacao(p) {
  if (!p.chamado_aberto_id) return "pendente";
  // ⚠️ SEM DONO NÃO É "DE OUTRO" (14/09/2026, no mesmo dia). A primeira versão
  // desta função classificava como `de_outro` tudo que não era dele — e o
  // chamado do mês NASCE ÓRFÃO: o job o cria de madrugada e só atribui quando a
  // zona tem um único responsável. O card dizia "com outro técnico" sobre um
  // chamado que não tem técnico nenhum.
  //
  // É o mesmo erro de 04/09 numa roupa nova: ler ausência de dono como se fosse
  // dono foi o que pôs 69 planos em "em campo" com ninguém em campo.
  //
  // O Pedro viu na tela: *"qual o motivo dos chamados que estão 'com outro
  // técnico' continuarem aparecendo lá?"* — e a resposta é que o plano é dele
  // pela ZONA (é isso que monta o roteiro), enquanto o chamado é de outro
  // vínculo. Os dois são separados de propósito.
  if (!p.chamado_aberto_tecnico_id) return "orfao";
  if (!p.chamado_meu) return "de_outro";
  return (p.estado === "a_caminho" || p.estado === "em_campo") ? "andando" : "meu_parado";
}

function rtCardPredio(g, ordem) {
  const distLabel = rtDistLabel(g.dist);
  const endereco = escapeHtml([g.endereco, g.bairro].filter(Boolean).join(", ") || "Endereço não cadastrado");
  const proxima = g.planos.reduce((min, p) => (!min || p.proxima_em < min ? p.proxima_em : min), null);
  // ⚠️ "EM DEZEMBRO" NUM SERVIÇO DE NOVEMBRO (26/11/2026). O job rola a
  // proxima_em para o ciclo seguinte no instante em que abre o chamado do mês,
  // então o prédio que entrou pela segunda porta do roteiro (chamado deste mês
  // ainda aberto) mostrava a data do PRÓXIMO ciclo. Com chamado aberto, o
  // trabalho é deste mês.
  const prazo = (rtMesesAte(proxima) > 0 && g.planos.some((p) => p.chamado_aberto_id))
    ? { txt: "este mês", cls: "is-hoje" }
    : rtPrazoLabel(proxima);

  // ⚠️ TER CHAMADO NÃO É ESTAR EM ANDAMENTO (14/09/2026). Esta função lia só
  // `!!p.chamado_aberto_id` e carimbava o card inteiro como "em andamento" —
  // inclusive quando o chamado era DELE e estava parado, esperando ele sair.
  //
  // Como o job abre o chamado de toda preventiva do mês, isso valia para
  // TODOS: medido no roteiro em 14/09, os três prédios estavam "em andamento"
  // e nenhum tinha botão. A tela de trabalho tinha virado tela de leitura.
  //
  // O caso que expôs foi o do Pedro: o técnico aceita a preventiva, devolve, o
  // operador reescala — e no app dele aquilo aparece como serviço que outra
  // pessoa está fazendo. Ele só chegava nela pela aba Chamados, por fora do
  // roteiro.
  //
  // Três leituras, e cada uma pede uma coisa diferente da tela:
  //
  //   meu e parado   → é trabalho dele, esperando: ABRE o chamado (é lá que
  //                    fica o "A caminho")
  //   meu e andando  → ele já saiu ou já está lá: informa, sem ação
  //   de outro       → aviso, e nada para tocar
  //
  // `chamado_meu` e `estado` vêm prontos do backend, do mesmo `estadoDa` que a
  // tela do operador usa — a régua de "de quem é" tem uma cópia só.
  const linhas = g.planos.map((p) => {
    const sit = rtSituacao(p);
    const tag = {
      pendente:   `<span class="rt-plano-tag">${escapeHtml(rtPrazoLabel(p.proxima_em).txt)}</span>`,
      // ⚠️ "VER", NUNCA "ABRIR" (14/09/2026). O primeiro rótulo aqui era
      // "abrir #N", e o Pedro leu na hora o que qualquer técnico leria: *"por
      // que tem 'abrir chamado' no app do técnico?"*. Em português, ABRIR
      // CHAMADO é criar um — e o técnico nem pode. O botão só leva à ficha do
      // chamado que já existe, que é onde mora o "A caminho".
      meu_parado: `<button type="button" class="rt-plano-tag is-acao" data-chamado="${p.chamado_aberto_id}">ver #${p.chamado_aberto_id}</button>`,
      andando:    `<button type="button" class="rt-plano-tag is-link" data-chamado="${p.chamado_aberto_id}">${p.estado === "em_campo" ? "em atendimento" : "a caminho"}</button>`,
      de_outro:   `<button type="button" class="rt-plano-tag is-link" data-chamado="${p.chamado_aberto_id}">com outro técnico</button>`,
      // ⚠️ SEM AÇÃO, E ISSO É UM BECO CONHECIDO — não um descuido. O chamado
      // órfão do mês não pode ser começado pelo app: `executarPlano` responde
      // `duplicado` sem atribuir ninguém (o "Iniciar" não adota), e
      // `iniciar-atendimento` recusa com 403 quem não é o dono. Quem destrava
      // hoje é o operador, escalando na tela de Preventivas.
      // Registrado em memory-bank/roadmap.md; a saída natural seria o "Iniciar"
      // adotar o chamado órfão de quem já tem direito ao plano.
      // ⚠️ SPAN, NÃO BOTÃO, e isso foi MEDIDO: `abrirDetalheChamado` busca
      // `GET /chamados/meus/:id`, e para chamado sem dono a rota responde 404
      // ("não atribuído a você"). Um botão aqui levaria a uma tela de erro.
      //
      // Quem tira o plano deste estado é o "Iniciar" do rodapé, que desde
      // 14/09 ADOTA o chamado órfão (ver `executarPlano`) — por isso a linha
      // informa, e a ação fica num lugar só.
      orfao:      `<span class="rt-plano-tag">sem técnico</span>`,
    }[sit];
    return `
      <!-- is-andamento apaga a linha, e isso vale para o que NÃO tem ação:
           serviço andando, ou chamado de outro técnico. O órfão fica de fora
           de propósito — ele é iniciável pelo rodapé (o Iniciar adota), e
           apagá-lo diria o contrário. -->
      <li class="rt-plano${sit === "andando" || sit === "de_outro" ? " is-andamento" : ""}">
        <span class="rt-plano-nome">${escapeHtml(p.titulo || "—")}${p.sistemas_rotulos && p.sistemas_rotulos.length ? `<small class="rt-plano-cobre">${escapeHtml(p.sistemas_rotulos.join(", "))}</small>` : ""}</span>
        ${tag}
      </li>`;
  }).join("");

  // ⚠️ "INICIÁVEL" É PENDENTE **OU** ÓRFÃO (14/09/2026). O pendente ainda não
  // tem chamado e o "Iniciar" cria; o órfão já tem um, sem dono, e o "Iniciar"
  // ADOTA (ver o ramo anti-duplicidade em `executarPlano`). Antes desse
  // conserto, o órfão não tinha caminho nenhum pelo app — era do técnico pela
  // zona e ele dependia do operador para começar.
  //
  // `meusParados` é a terceira porta: o chamado já é dele, então o rodapé leva
  // à ficha em vez de dizer que não há o que fazer.
  const pendentes = g.planos.filter((p) => rtSituacao(p) === "pendente");
  const orfaos = g.planos.filter((p) => rtSituacao(p) === "orfao");
  const iniciaveis = pendentes.length + orfaos.length;
  const meusParados = g.planos.filter((p) => rtSituacao(p) === "meu_parado");

  return `
    <article class="rt-card" data-rt-condo="${g.condominio_id}">
      <div class="rt-card-head">
        <span class="rt-ordem">${ordem}</span>
        <div class="rt-card-title">
          <span class="rt-nome">${escapeHtml(g.nome || "—")}</span>
          <span class="rt-end">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${endereco}
          </span>
        </div>
        ${distLabel ? `<span class="rt-dist">${distLabel}</span>` : ""}
      </div>

      <ul class="rt-planos">${linhas}</ul>

      <div class="rt-card-foot">
        <span class="rt-prazo ${prazo.cls}">${escapeHtml(prazo.txt)}</span>
        ${iniciaveis
          ? `<button type="button" class="btn btnAccent btn-sm rt-iniciar" data-rt-iniciar="${g.condominio_id}">Iniciar${iniciaveis > 1 ? ` (${iniciaveis})` : ""}</button>`
          : meusParados.length
            // ⚠️ O CARD SEM PENDENTE NÃO É UM CARD SEM TRABALHO. Antes, todo
            // prédio cujo chamado já existia terminava em "em andamento" —
            // inclusive o que estava parado esperando ele. Aqui o rodapé leva
            // ao chamado em vez de dar a notícia de que não há nada a fazer.
            ? `<button type="button" class="btn btnAccent btn-sm rt-iniciar" data-chamado="${meusParados[0].chamado_aberto_id}">Ver chamado</button>`
            : `<span class="rt-prazo">em andamento</span>`}
      </div>
    </article>`;
}

// Faixa de desvio: o técnico largou o roteiro pra atender urgência (P1/P2 em
// atendimento). Mostra o caminho de volta em vez de deixar ele se perder.
function rtRenderDesvio() {
  const el = document.getElementById("rtDesvio");
  if (!el) return;
  const urgente = (TC.chamados || []).find((c) =>
    c.status === "em_atendimento" && (c.prioridade === "p1" || c.prioridade === "p2")
  );
  if (!urgente) { el.hidden = true; return; }

  el.hidden = false;
  el.dataset.chamado = urgente.id;
  el.innerHTML = `
    <span class="rt-desvio-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3 L22 20 L2 20 Z"/><line x1="12" y1="9" x2="12" y2="14"/><line x1="12" y1="17" x2="12" y2="17.01"/></svg></span>
    <span class="rt-desvio-txt">
      <strong>Atendendo #${urgente.id} (${escapeHtml((urgente.prioridade || "").toUpperCase())})</strong>
      <span>${escapeHtml(urgente.condominio_nome || "")} — toque para abrir</span>
    </span>
    <span class="rt-desvio-seta">›</span>`;
}

function rtAtualizarBadge() {
  // ⚠️ O BADGE CONTAVA SÓ PLANO SEM CHAMADO (14/09/2026) — e sumia justamente
  // quando havia trabalho: o chamado do mês já existe, escalado no nome dele e
  // parado. Conta o que PEDE AÇÃO DELE, que é a mesma pergunta do número
  // "Esperando" no topo da tela.
  const pendentes = RT.planos.filter((p) => {
    const sit = rtSituacao(p);
    return sit === "pendente" || sit === "meu_parado" || sit === "orfao";
  }).length;
  document.querySelectorAll("[data-roteiro-badge]").forEach((b) => {
    b.textContent = pendentes;
    b.hidden = pendentes === 0;
  });
}

// "Iniciar": cria os chamados P4 dos planos pendentes daquele prédio e leva
// direto pro detalhe do primeiro — dali pra frente o fluxo é o de sempre.
async function rtIniciarPredio(condominioId) {
  const grupo = rtAgrupar().find((g) => g.condominio_id === condominioId);
  if (!grupo) return;

  // Mesma régua do card: o pendente ganha chamado novo, o órfão ganha dono.
  // Ver `rtSituacao` e o ramo anti-duplicidade de `executarPlano`.
  const pendentes = grupo.planos.filter((p) => {
    const sit = rtSituacao(p);
    return sit === "pendente" || sit === "orfao";
  });
  if (!pendentes.length) return;

  const longe = grupo.dist != null && grupo.dist > RT_LIMITE_LONGE_KM;
  const aviso = longe ? `\n\nVocê está a ${rtDistLabel(grupo.dist)} do prédio.` : "";
  const quais = pendentes.map((p) => `• ${p.titulo}`).join("\n");
  if (!confirm(`Iniciar ${pendentes.length} preventiva(s) em ${grupo.nome}?\n\n${quais}${aviso}`)) return;

  const btn = document.querySelector(`[data-rt-iniciar="${condominioId}"]`);
  if (btn) { btn.disabled = true; btn.textContent = "Abrindo…"; }

  const criados = [];
  const erros = [];
  for (const p of pendentes) {
    try {
      const r = await api(`/planos-manutencao/${p.id}/executar-agora`, { method: "POST" });
      if (r?.chamado_id) criados.push(r.chamado_id);
    } catch (e) {
      erros.push(`${p.titulo}: ${e.message}`);
    }
  }

  await carregarRoteiro(true);
  await carregarMeusChamados(true);

  if (erros.length) showAlert(document.getElementById("rtAlert"), erros.join(" · "), "error");
  if (criados.length) abrirDetalheChamado(criados[0]);
}

function abrirTelaRoteiro() {
  showScreen("tecnico-roteiro");
  carregarRoteiro();
  pedirGPSOportunista();
}

function _bindRoteiroUI() {
  document.getElementById("rtRefresh")?.addEventListener("click", () => carregarRoteiro());

  document.getElementById("rtSort")?.addEventListener("change", (e) => {
    RT.sort = e.target.value;
    renderRoteiro();
  });

  document.getElementById("rtDesvio")?.addEventListener("click", (e) => {
    const id = Number(e.currentTarget.dataset.chamado);
    if (id) abrirDetalheChamado(id);
  });

  document.getElementById("rtList")?.addEventListener("click", (e) => {
    const iniciar = e.target.closest("[data-rt-iniciar]");
    if (iniciar) { rtIniciarPredio(Number(iniciar.dataset.rtIniciar)); return; }

    const chamado = e.target.closest("[data-chamado]");
    if (chamado) abrirDetalheChamado(Number(chamado.dataset.chamado));
  });
}
_bindRoteiroUI();

// Wire das tabs do técnico (bottom nav). Igual padrão do cliente.
function _bindTecnicoUI() {
  document.querySelectorAll(
    '[data-screen="tecnico-chamados"] [data-tec-tab], [data-screen="tecnico-conta"] [data-tec-tab], [data-screen="tecnico-roteiro"] [data-tec-tab]'
  ).forEach((b) => {
    b.addEventListener("click", () => {
      const tab = b.dataset.tecTab;
      // Hoje e Histórico são a mesma tela com recortes diferentes da lista.
      if (tab === "chamados" || tab === "historico") {
        TC.tab = tab === "historico" ? "historico" : "hoje";
        showScreen("tecnico-chamados");
        renderTecnicoChamados();
        document.querySelector('[data-screen="tecnico-chamados"] .tec-content')?.scrollTo?.(0, 0);
        window.scrollTo(0, 0);
      } else if (tab === "roteiro") {
        abrirTelaRoteiro();
      } else if (tab === "conta") {
        abrirTelaContaTec();
      }
    });
  });
}
_bindTecnicoUI();

// ============== BOOTSTRAP ==============

// ============== MODO DEMO ==============
// /app/?demo=1 ou ?demo=tecnico → tela do técnico com dados fake
// /app/?demo=cliente             → tela do cliente/síndico com dados fake
// Útil pra preview de UI sem backend/banco. Não toca em endpoint real,
// não inicia polling. Pra sair do modo demo: /app/ (sem query).
const DEMO_PARAM = new URLSearchParams(window.location.search).get("demo");
const IS_DEMO = DEMO_PARAM != null;
const DEMO_ROLE = DEMO_PARAM === "cliente" ? "cliente" : "tecnico";

function entrarModoDemo() {
  const fakeUser = {
    id: 999,
    nome: "João Silva",
    email: "joao.tecnico@demo.com",
    role: "tecnico",
  };
  TC.user = fakeUser;
  TC.chamados = chamadosFakeDemo();
  TC.syncedAt = new Date();
  // GPS simulado: Praça da Sé, SP — pra ordenação por proximidade funcionar
  TC.geo = { lat: -23.5505, lng: -46.6333, capturada_em: Date.now() };
  document.getElementById("tcUserName").textContent = `${fakeUser.nome} (demo)`;
  showScreen("tecnico-chamados");
  renderTecnicoChamados();
}

function chamadosFakeDemo() {
  const now = Date.now();
  const min = 60 * 1000, hour = 60 * min, day = 24 * hour;
  return [
    {
      id: 142, status: "em_atendimento", prioridade: "p1", categoria: "vazamento",
      titulo: "Vazamento no subsolo, bomba 2 desligou sozinha",
      condominio_nome: "Edifício Solaris",
      condominio_endereco: "Av. das Nações, 1578",
      condominio_bairro: "Jardim Aurora", condominio_cidade: "São Paulo",
      condominio_lat: -23.5613, condominio_lng: -46.6562,
      criado_em: new Date(now - 35 * min).toISOString(),
    },
    {
      id: 138, status: "aberto", prioridade: "p2", categoria: "bomba_falha",
      titulo: "Bomba 1 não liga após queda de energia",
      condominio_nome: "Residencial Jardim das Flores",
      condominio_endereco: "Rua das Magnólias, 920",
      condominio_bairro: "Vila Nova", condominio_cidade: "São Paulo",
      condominio_lat: -23.5478, condominio_lng: -46.6502,
      criado_em: new Date(now - 2 * hour).toISOString(),
    },
    {
      id: 134, status: "aberto", prioridade: "p3", categoria: "nivel_baixo",
      titulo: "Reservatório principal baixou rápido durante a noite",
      condominio_nome: "Condomínio Vila Bella",
      condominio_endereco: "Rua das Orquídeas, 350",
      condominio_bairro: "Alto do Bosque", condominio_cidade: "São Paulo",
      condominio_lat: -23.5615, condominio_lng: -46.6716,
      criado_em: new Date(now - 5 * hour).toISOString(),
    },
    {
      id: 131, status: "aberto", prioridade: "p3", categoria: "ruido",
      titulo: "Bomba fazendo barulho estranho desde ontem",
      condominio_nome: "Edifício Atrium",
      condominio_endereco: "Av. dos Ipês, 2100",
      condominio_bairro: "Vila Real", condominio_cidade: "São Paulo",
      condominio_lat: -23.5760, condominio_lng: -46.6916,
      criado_em: new Date(now - 8 * hour).toISOString(),
    },
    {
      id: 127, status: "aberto", prioridade: "p4", categoria: "manutencao",
      titulo: "Preventiva mensal — março/26",
      condominio_nome: "Condomínio Aurora",
      condominio_endereco: "Rua das Acácias, 595",
      condominio_bairro: "Jardim Primavera", condominio_cidade: "São Paulo",
      condominio_lat: -23.5546, condominio_lng: -46.6620,
      criado_em: new Date(now - 1 * day).toISOString(),
    },
    {
      id: 122, status: "aberto", prioridade: "p4", categoria: "outro",
      titulo: "Cliente solicitou orçamento de bomba reserva",
      condominio_nome: "Edifício Maranta",
      condominio_endereco: "Rua dos Girassóis, 1000",
      condominio_bairro: "Parque das Flores", condominio_cidade: "São Paulo",
      condominio_lat: -23.5520, condominio_lng: -46.6530,
      criado_em: new Date(now - 36 * hour).toISOString(),
    },
    {
      id: 115, status: "fechado", prioridade: "p2", categoria: "bomba_falha",
      titulo: "Substituição de selo mecânico bomba 2",
      condominio_nome: "Residencial Pateo São Bento",
      condominio_endereco: "Rua das Palmeiras, 1620",
      condominio_bairro: "Vila Esperança", condominio_cidade: "São Paulo",
      condominio_lat: -23.5701, condominio_lng: -46.6651,
      criado_em: new Date(now - 3 * day).toISOString(),
      fechado_em: new Date(now - 2 * day).toISOString(),
    },
    {
      id: 110, status: "fechado", prioridade: "p1", categoria: "sem_agua",
      titulo: "Sem água nos andares superiores",
      condominio_nome: "Edifício Mirante",
      condominio_endereco: "Av. Central, 3970",
      condominio_bairro: "Bosque Verde", condominio_cidade: "São Paulo",
      condominio_lat: -23.5739, condominio_lng: -46.6912,
      criado_em: new Date(now - 7 * day).toISOString(),
      fechado_em: new Date(now - 7 * day + 4 * hour).toISOString(),
    },
  ];
}

// Demo: gera condomínio + reservatórios + alertas + chamados fake
function entrarModoDemoCliente() {
  const now = Date.now();
  const min = 60 * 1000, hour = 60 * min, day = 24 * hour;
  CLI.user = { id: 998, nome: "Síndico Demo", email: "sindico@demo.com", role: "cliente", condominio_id: 1 };
  CLI.condominio = {
    id: 1,
    nome: "Edifício Solaris",
    endereco: "Av. das Nações, 1578",
    bairro: "Jardim Aurora",
    cidade: "São Paulo",
    uf: "SP",
  };
  CLI.reservatorios = [
    { id: 1, nome: "Caixa superior", tipo: "superior", device_id: "RES001",
      ultima_leitura: { device_id: "RES001", nivel_pct: 72, bomba_ligada: false, criado_em: new Date(now - 2*min).toISOString() },
      offline: false, alertas_abertos_count: 0 },
    { id: 2, nome: "Cisterna", tipo: "inferior", device_id: "RES002",
      ultima_leitura: { device_id: "RES002", nivel_pct: 28, bomba_ligada: true, criado_em: new Date(now - 4*min).toISOString() },
      offline: false, alertas_abertos_count: 1 },
    { id: 3, nome: "Piscina", tipo: "piscina", device_id: "RES003",
      ultima_leitura: null, offline: true, alertas_abertos_count: 0 },
  ];
  CLI.alertas = [
    { id: 1, device_id: "RES002", tipo: "nivel_baixo", mensagem: "Cisterna abaixo de 30%", criado_em: new Date(now - 30*min).toISOString() },
  ];
  CLI.chamados = [
    {
      id: 201, status: "em_atendimento", prioridade: "p2", categoria: "vazamento",
      titulo: "Vazamento na sala de bombas", tecnico_nome: "Carlos Andrade",
      descricao: "Identificado vazamento na conexão da bomba 1. Necessário avaliação.",
      criado_em: new Date(now - 3*hour).toISOString(), atualizado_em: new Date(now - hour).toISOString(),
      ordem_servico_id: null, os_finalizada_em: null,
    },
    {
      id: 198, status: "fechado", prioridade: "p3", categoria: "manutencao",
      titulo: "Preventiva mensal", tecnico_nome: "Marcos Lima",
      descricao: "Manutenção preventiva das bombas, troca de óleo, checagem geral.",
      criado_em: new Date(now - 5*day).toISOString(), atualizado_em: new Date(now - 4*day).toISOString(),
      fechado_em: new Date(now - 4*day).toISOString(),
      ordem_servico_id: 42, os_finalizada_em: new Date(now - 4*day).toISOString(), os_numero: "OS-2026-0042",
    },
    {
      id: 195, status: "aberto", prioridade: "baixa", categoria: "ruido",
      titulo: "Ruído nas bombas à noite", tecnico_nome: null,
      descricao: "Moradores reclamando de ruído após 22h. Solicito vistoria.",
      criado_em: new Date(now - 8*hour).toISOString(),
      ordem_servico_id: null, os_finalizada_em: null,
    },
  ];
  atualizarHeaderCondo();
  showScreen("cliente-home");
  renderClienteHome({ loading: false });
}

// Se tem token, tenta validar e ir direto pra home
(async () => {
  if (IS_DEMO) {
    if (DEMO_ROLE === "cliente") entrarModoDemoCliente();
    else                          entrarModoDemo();
    return;
  }
  const token = Storage.getToken();
  if (!token) {
    showScreen("login");
    return;
  }
  // Tenta até 2 vezes com 2s de espera — cobre o caso do WebView volcar após
  // diálogo do sistema (bateria) com rede ainda estabilizando.
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const user = await api("/auth/me");
      Storage.setUser(user);
      mostrarPosLogin(user);
      return;
    } catch (e) {
      const sessaoExpirada = e.message === "Sessão expirada. Faça login novamente.";
      if (sessaoExpirada || tentativa === 1) {
        showScreen("login");
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
})();
