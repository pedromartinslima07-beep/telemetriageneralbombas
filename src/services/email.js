const { Resend } = require("resend");
const { getConfig } = require("./config.service");

let _resend = null;
function getResend() {
  if (_resend) return _resend;
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  }
  _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

// ⚠️ O SDK do Resend NÃO LANÇA em erro de API. `emails.send()` devolve
// `{ data, error }`: numa falha o `error` vem preenchido e a Promise resolve
// normalmente. Ou seja, `await resend.emails.send(...)` sem olhar o retorno
// passa por sucesso em TODOS estes casos — que são os do enum do próprio SDK:
//   invalid_from_address · validation_error · invalid_attachment ·
//   monthly_quota_exceeded · daily_quota_exceeded · rate_limit_exceeded ·
//   invalid_api_key · restricted_api_key · security_error · …
//
// Era exatamente esse o bug do envio de orçamento (relatado em 21/08/2026):
// o endpoint marcava `status = 'enviado'`, gravava `enviado_em` e respondia
// `ok: true`, e o e-mail não chegava. O front estava certo — ele checa
// `r.ok`; quem mentia era o backend.
//
// **Todo envio passa por aqui.** Nunca chamar `getResend().emails.send()`
// direto.
async function _enviar(payload, contexto) {
  const { data, error } = await getResend().emails.send(payload);
  if (error) {
    // `error.name` é o código do enum (ex.: "rate_limit_exceeded"); `message`
    // é o texto do provedor. Os dois entram na mensagem porque o código é o
    // que permite agir (cota, domínio não verificado, anexo grande demais).
    const err = new Error(
      `Resend recusou o envio (${contexto}): ${error.name || "erro"} — ${error.message || "sem detalhe"}`
    );
    err.resendCode = error.name;
    throw err;
  }
  // O id é o que permite rastrear a entrega no painel do Resend depois.
  console.log(`[email] enviado (${contexto}) id=${data?.id || "?"}`);
  return data;
}

function _emailFrom() {
  return process.env.SMTP_FROM || "comercial@generalbombas.com";
}

function _emailFromOTP() {
  return process.env.SMTP_FROM_OTP || _emailFrom();
}

async function sendOTP(toEmail, code) {
  await _enviar({
    from: `General Telemetria <${_emailFromOTP()}>`,
    to: toEmail,
    subject: "Seu código de acesso — General Telemetria",
    text: [
      `Seu código de verificação: ${code}`,
      "",
      "Ele expira em 10 minutos.",
      "Se você não tentou fazer login, ignore este email.",
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:420px;margin:auto;padding:24px">
        <h2 style="color:#1a1a2e;margin-bottom:4px">General Telemetria</h2>
        <p style="color:#555;margin-top:0">Verificação de acesso</p>
        <p>Use o código abaixo para concluir seu login:</p>
        <div style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#1a1a2e;
                    padding:18px;background:#f4f4f4;border-radius:8px;text-align:center">
          ${code}
        </div>
        <p style="color:#888;font-size:13px;margin-top:16px">
          Expira em <strong>10 minutos</strong>.<br>
          Se você não tentou fazer login, ignore este email.
        </p>
      </div>
    `,
  }, "OTP de login");
}

// Código de verificação exigido antes de assinar um contrato (mesmo princípio
// do 2FA de login) — confirma que quem está assinando tem acesso ao e-mail
// cadastrado do signatário, não só ao link.
async function sendAssinaturaCodigo(toEmail, nome, code) {
  await _enviar({
    from: `General Bombas <${_emailFromOTP()}>`,
    to: toEmail,
    subject: "Código para assinar seu contrato — General Bombas",
    text: [
      `Olá${nome ? ", " + nome : ""},`,
      "",
      `Seu código de verificação para assinar o contrato: ${code}`,
      "",
      "Ele expira em 10 minutos.",
      "Se você não solicitou esta assinatura, ignore este email.",
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:420px;margin:auto;padding:24px">
        <h2 style="color:#1a1a2e;margin-bottom:4px">General Bombas</h2>
        <p style="color:#555;margin-top:0">Verificação de assinatura de contrato</p>
        <p>Use o código abaixo para confirmar sua identidade e assinar o contrato:</p>
        <div style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#1a1a2e;
                    padding:18px;background:#f4f4f4;border-radius:8px;text-align:center">
          ${code}
        </div>
        <p style="color:#888;font-size:13px;margin-top:16px">
          Expira em <strong>10 minutos</strong>.<br>
          Se você não solicitou esta assinatura, ignore este email.
        </p>
      </div>
    `,
  }, "código de assinatura");
}

// Tradução dos tipos de alerta pra labels amigáveis no email
const _TIPO_LABEL = {
  dispositivo_offline: "Dispositivo OFFLINE",
  nivel_muito_baixo:   "Nível MUITO BAIXO",
  nivel_baixo:         "Nível baixo",
  extravasamento:      "Extravasamento",
};
const _TIPO_COR = {
  dispositivo_offline: "#ef4444",
  nivel_muito_baixo:   "#ef4444",
  nivel_baixo:         "#f0b014",
  extravasamento:      "#f0b014",
};

// Envia email de alerta crítico para os destinatários configurados em
// 'alertas.email_destinatario'. Silencioso se config vazia ou key ausente.
//
// dados: { tipo, mensagem, reservatorio_nome, condominio_nome, device_id, nivel_pct }
async function sendAlertaEmail(dados) {
  const destinatariosRaw = await getConfig("alertas.email_destinatario", "");
  if (!destinatariosRaw) return; // não configurado = não envia
  if (!process.env.RESEND_API_KEY) return; // sem provedor = não envia

  const to = String(destinatariosRaw)
    .split(",")
    .map(s => s.trim())
    .filter(s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  if (!to.length) return;

  const tipo  = dados.tipo || "alerta";
  const label = _TIPO_LABEL[tipo] || tipo.replaceAll("_", " ").toUpperCase();
  const cor   = _TIPO_COR[tipo] || "#f0b014";
  const condo = dados.condominio_nome || "—";
  const reserv= dados.reservatorio_nome || dados.device_id || "—";
  const dataFmt = new Date().toLocaleString("pt-BR");

  try {
    await _enviar({
      from: `General Telemetria <${_emailFrom()}>`,
      to,
      subject: `[Alerta] ${label} — ${condo}`,
      text: [
        `Alerta: ${label}`,
        `Condomínio: ${condo}`,
        `Reservatório: ${reserv}`,
        dados.nivel_pct != null ? `Nível: ${dados.nivel_pct}%` : null,
        `Detalhes: ${dados.mensagem || "-"}`,
        `Detectado em: ${dataFmt}`,
        "",
        "Acesse o painel para mais informações.",
      ].filter(Boolean).join("\n"),
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;background:#0b0f1f;color:#eef0fb;border-radius:12px;">
          <div style="display:flex;align-items:center;gap:10px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.08);">
            <div style="width:36px;height:36px;border-radius:8px;background:${cor};display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:18px;">!</div>
            <div>
              <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.6px;">Alerta automático</div>
              <div style="font-size:16px;font-weight:700;color:${cor};">${label}</div>
            </div>
          </div>
          <table style="width:100%;margin-top:16px;font-size:13.5px;line-height:1.6;border-collapse:collapse;">
            <tr><td style="color:#94a3b8;padding:6px 0;width:130px;">Condomínio</td><td style="font-weight:600;">${condo}</td></tr>
            <tr><td style="color:#94a3b8;padding:6px 0;">Reservatório</td><td style="font-weight:600;">${reserv}</td></tr>
            ${dados.nivel_pct != null ? `<tr><td style="color:#94a3b8;padding:6px 0;">Nível</td><td style="font-weight:600;">${dados.nivel_pct}%</td></tr>` : ""}
            <tr><td style="color:#94a3b8;padding:6px 0;">Detectado em</td><td style="font-weight:600;">${dataFmt}</td></tr>
          </table>
          <div style="margin-top:14px;padding:12px;background:rgba(255,255,255,.04);border-radius:8px;font-size:13px;color:#cbd5e1;">
            ${dados.mensagem || "Sem detalhes adicionais."}
          </div>
          <p style="margin-top:18px;font-size:12px;color:#6b7280;">
            Este alerta foi gerado automaticamente pelo sistema General Telemetria.
            Acesse o painel para visualizar histórico, abrir chamados e mais detalhes.
          </p>
        </div>
      `,
    }, "alerta crítico");
  } catch (err) {
    console.error("[email] erro ao enviar alerta:", err.message);
  }
}

// ── E-mail do orçamento ─────────────────────────────────────────────────────
// Logo embutido como data URI: URL externa é bloqueada por padrão no Outlook
// (e o cliente vê um quadrado vazio). O arquivo lido aqui é o REDUZIDO
// (`public/logo-email.png`, ~20 KB), gerado por `scripts/gerar-logo-email.js`
// — o `logo-topo.png` original tem 68 KB, que viram 91 KB em base64 e deixam
// o corpo a um palmo do corte de ~102 KB do Gmail. O anexo não conta nesse
// limite; o data URI conta.
// Lido uma vez e guardado: o arquivo não muda entre envios.
//
// ⚠️ A ALTURA VAI DECLARADA, E É CALCULADA DO PRÓPRIO ARQUIVO.
// O Outlook renderiza com o motor do Word, que ignora `height:auto`: com só a
// largura declarada, ele combina a largura forçada (190 px) com a altura
// NATIVA do arquivo (83 px) e entrega o logo esticado — foi o que aconteceu no
// primeiro envio real (25/08/2026). Declarar `height` no atributo E no estilo
// é o que fecha a proporção nos três (Gmail, Outlook, app do celular).
// A altura sai do IHDR do PNG (bytes 16..24, big-endian), não de um número
// fixo: assim trocar o logo por um de outra proporção não reabre o defeito.
const LOGO_EMAIL_LARGURA = 190; // px no corpo do e-mail

function _pngDimensoes(buf) {
  const ehPng = buf.length > 24 &&
    buf.readUInt32BE(0) === 0x89504e47 &&
    buf.toString("latin1", 12, 16) === "IHDR";
  if (!ehPng) return null;
  const largura = buf.readUInt32BE(16);
  const altura  = buf.readUInt32BE(20);
  return (largura > 0 && altura > 0) ? { largura, altura } : null;
}

let _logoEmailCache;
function _logoEmail() {
  if (_logoEmailCache !== undefined) return _logoEmailCache;
  try {
    const fs = require("fs");
    const path = require("path");
    const buf = fs.readFileSync(path.join(__dirname, "..", "..", "public", "logo-email.png"));
    const dim = _pngDimensoes(buf);
    _logoEmailCache = {
      src: "data:image/png;base64," + buf.toString("base64"),
      largura: LOGO_EMAIL_LARGURA,
      // Sem IHDR legível, volta ao height:auto de antes — pior no Outlook, mas
      // melhor que chutar uma altura errada.
      altura: dim ? Math.round(LOGO_EMAIL_LARGURA * dim.altura / dim.largura) : null,
    };
  } catch (err) {
    // Sem logo o e-mail sai igual, só com o nome escrito na faixa. Um envio de
    // orçamento não pode falhar por causa de arte.
    console.error("[email] logo-email.png não pôde ser lido:", err.message);
    _logoEmailCache = null;
  }
  return _logoEmailCache;
}

// ⚠️ DUAS DATAS, DOIS FORMATADORES — não é preciosismo.
// `valido_ate` e `data_documento` são colunas DATE: dia de calendário, sem
// fuso. Passá-las por toLocaleDateString com timeZone joga a data um dia pra
// trás (servidor em UTC, driver entrega meia-noite, conversão pra UTC-3 volta
// pro dia anterior). `criado_em` é timestamptz: aí converter está certo.
// Mesma regra e mesmo motivo de `fmtDateOnlyBR`/`fmtDateBR` em
// src/services/orcamento-pdf.service.js — se mudar lá, mude aqui.
function _fmtDataSemFuso(v) {
  if (!v) return null;
  if (v instanceof Date) {
    const d = String(v.getDate()).padStart(2, "0");
    const m = String(v.getMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${v.getFullYear()}`;
  }
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
}
function _fmtInstante(v) {
  if (!v) return null;
  return new Date(v).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

// ⚠️ A MOLDURA ESTRUTURADA É UMA SÓ, E É COMPARTILHADA (10/09/2026).
// Ela nasceu dentro de `sendOrcamentoCliente` e saiu daqui quando a O.S.
// passou a ser enviada por e-mail: o pedido foi "o mesmo desenho do orçamento",
// e desenho copiado começa igual e diverge na primeira correção — o topo de um
// documento ganharia contraste no logo e o do outro não. Quem quiser mudar a
// faixa, a caixa de informações ou o rodapé muda aqui, e os dois e-mails mudam
// juntos.
//
// ⚠️ LAYOUT EM <table>, DO LADO DE FORA PRA DENTRO, com estilo inline.
// Não é preferência: o Outlook renderiza com o motor do Word, que ignora
// flex/grid, `max-width` em div e folha de estilo em <style>. Tabela aninhada
// com width fixo é o único layout que chega igual no Gmail, no Outlook e no
// app do celular.
//
// opts: { sobrancelha, corpoHtml, tituloInfos, infos: [[rotulo, valor], ...],
//         assinaturaHtml }
function _molduraEstruturada({ sobrancelha, corpoHtml, tituloInfos, infos = [], assinaturaHtml = "" }) {
  const logo = _logoEmail();
  const E = _escaparHtml;

  // Linha da caixa de informações. Sem valor de propósito: o preço é assunto
  // do documento, e mandá-lo no corpo do e-mail o espalha por caixas de
  // entrada e encaminhamentos que ninguém controla.
  const linhas = infos
    .filter(([, valor]) => valor)
    .map(([rotulo, valor]) => `<tr>
         <td style="padding:5px 0;font-size:13px;color:#6b7280;width:110px;">${E(rotulo)}</td>
         <td style="padding:5px 0;font-size:13px;color:#111827;font-weight:bold;">${E(valor)}</td>
       </tr>`)
    .join("");

  // Caixa inteira some quando não há nada para dizer nela — moldura vazia lê
  // como defeito de renderização.
  const caixaInfos = linhas
    ? `
      <tr><td style="padding:6px 28px 4px;font-family:Helvetica,Arial,sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f7fb;border:1px solid #e4e8f1;">
          <tr><td style="padding:16px 18px;">
            <div style="font-size:11px;font-weight:bold;letter-spacing:1.1px;text-transform:uppercase;color:#6b7280;padding-bottom:8px;">
              ${E(tituloInfos || "Informações")}
            </div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              ${linhas}
            </table>
          </td></tr>
        </table>
      </td></tr>`
    : "";

  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f7;margin:0;padding:24px 12px;">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:560px;max-width:100%;background:#ffffff;border:1px solid #dfe4ee;">

      <tr><td style="background:#030a26;padding:22px 28px;">
        ${logo
          // ⚠️ O ESTILO DO <img> É O ESTILO DO ALT. Outlook bloqueia imagem por
          // padrão (foi o que aconteceu no e-mail que serviu de referência), e
          // aí o que aparece é o texto alternativo — que herda cor, fonte e
          // corpo daqui. Sem isto, o topo do e-mail ficava com "General
          // Bombas" em preto sobre a faixa marinho, ou seja, invisível.
          // O width/height duplicado (atributo + estilo) é o que segura a
          // proporção no Outlook — ver _logoEmail().
          ? `<img src="${logo.src}" width="${logo.largura}"${logo.altura ? ` height="${logo.altura}"` : ""} alt="General Bombas" style="display:block;border:0;outline:none;width:${logo.largura}px;height:${logo.altura ? logo.altura + "px" : "auto"};font-family:Helvetica,Arial,sans-serif;font-size:20px;font-weight:bold;color:#ffffff;" />`
          : `<div style="font-family:Helvetica,Arial,sans-serif;font-size:21px;font-weight:bold;color:#ffffff;letter-spacing:.5px;">GENERAL <span style="color:#f0b014;">BOMBAS</span></div>`}
        <div style="font-family:Helvetica,Arial,sans-serif;margin-top:12px;font-size:10.5px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:#f0b014;">
          ${E(sobrancelha)}
        </div>
      </td></tr>

      <tr><td style="padding:28px 28px 6px;font-family:Helvetica,Arial,sans-serif;">
        ${corpoHtml}
      </td></tr>
${caixaInfos}
      <tr><td style="padding:20px 28px 26px;font-family:Helvetica,Arial,sans-serif;">
        <p style="margin:0;font-size:14px;line-height:1.6;color:#111827;">Atenciosamente,</p>
        ${assinaturaHtml}
        <p style="margin:2px 0 0;font-size:14px;line-height:1.6;color:#111827;font-weight:bold;">General Bombas</p>
      </td></tr>

      <tr><td style="background:#f5f7fb;border-top:1px solid #e4e8f1;padding:16px 28px;font-family:Helvetica,Arial,sans-serif;font-size:11.5px;line-height:1.7;color:#6b7280;">
        <strong style="color:#4b5563;">General Engenharia da Manutenção</strong><br />
        (11) 2038-8679 · WhatsApp (11) 96653-6110 ·
        <a href="mailto:comercial@generalbombas.com" style="color:#6b7280;">comercial@generalbombas.com</a>
      </td></tr>

    </table>
  </td></tr>
</table>`;
}

// O fecho da versão em texto puro — mesmo conteúdo do rodapé da moldura, para
// quem bloqueia HTML. Vale para todo e-mail estruturado.
const _FECHO_TEXTO = [
  `Atenciosamente,`,
  `General Bombas`,
  `General Engenharia da Manutenção · (11) 2038-8679 · WhatsApp (11) 96653-6110 · comercial@generalbombas.com`,
];

// Envia o orçamento diretamente ao cliente — pelo painel (link) ou pelo PDF
// anexado, nunca pelos dois ao mesmo tempo (ver `temAnexo`).
//
// dados: { to (array de e-mails), numero, condominioNome, dataDocumento (DATE|null),
//          criadoEm (timestamptz|null), validoAte (DATE|null),
//          pdfBuffer (Buffer|null — null quando há linkPainel),
//          filename, linkPainel (string|null) }
//
// ⚠️ O TEXTO É FIXO (24/08/2026). Havia um campo "Mensagem" no modal de envio
// e uma assinatura em imagem por usuário; os dois saíram. O documento é o PDF
// anexo — o e-mail é só a carta de encaminhamento, e carta que muda a cada
// envio é carta que uma hora sai errada para cliente real. Quem precisar
// escrever algo específico responde o e-mail depois de enviado.
// As colunas `usuarios.email_mensagem` / `assinatura_blob` continuam no banco,
// paradas: a remoção foi da interface, não do dado.
async function sendOrcamentoCliente(dados) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  }
  const to = Array.isArray(dados.to) ? dados.to : [dados.to];
  if (!to.length) throw new Error("Nenhum destinatário informado");

  const numero   = dados.numero || "—";
  const condo    = dados.condominioNome || "—";
  const filename = dados.filename || `orcamento-${numero}.pdf`;
  const dataDoc  = _fmtDataSemFuso(dados.dataDocumento) || _fmtInstante(dados.criadoEm);
  const validade = _fmtDataSemFuso(dados.validoAte);
  const logo     = _logoEmail();

  // ⚠️ ANEXO E LINK NÃO CONVIVEM (25/08/2026).
  // Quando há painel, o documento mora lá — e é lá que o cliente aprova ou
  // recusa. Mandar o PDF junto dá a ele um caminho que termina sem resposta:
  // lê o anexo, fecha o e-mail, e a decisão nunca chega. Sem painel (avulso de
  // pessoa física, condomínio ainda sem login), o anexo é a única forma de o
  // documento chegar, e continua indo. Quem decide é a rota, que só gera o PDF
  // no segundo caso.
  const temAnexo = Boolean(dados.pdfBuffer);

  // ⚠️ SÃO DOIS E-MAILS, NÃO UM COM PEÇAS OPCIONAIS (27/08/2026).
  //
  // A rota separa `painel` de `carta` desde 25/08, mas só separava as
  // ENTRADAS — destinatário, texto, anexo, link. O HTML era um só, o
  // estruturado, e a carta saía com a faixa "Orçamento comercial", a caixa
  // "Informações do orçamento" e o "Atenciosamente / General Bombas" da casa
  // em volta do que o operador tinha escrito. O resultado era um e-mail
  // repetido: a carta dizia o número e o cliente, e a caixa logo abaixo dizia
  // de novo; e a assinatura pessoal do operador entrava ENSANDUICHADA no fecho
  // da empresa, sob um "General Bombas" em negrito que ele não escreveu.
  //
  // A carta é só a carta: o texto e a imagem da assinatura. Quem escolheu
  // escrever escolheu dizer as coisas do jeito dele, e o documento inteiro vai
  // anexo — moldura de sistema ali não acrescenta, atrapalha. O modo `painel`
  // continua estruturado, porque lá o corpo é fixo e a caixa de informações é
  // o que dá contexto antes do botão.
  //
  // Quem manda o modo é a rota. Sem ele (cliente antigo, com JS em cache), cai
  // no estruturado — que é o comportamento que esse cliente já tinha.
  const ehCarta = dados.modo === "carta";

  const E = _escaparHtml;

  // ⚠️ O CONVITE SÓ EXISTE QUANDO HÁ PARA ONDE MANDAR.
  // Só condomínio com login responde pelo painel; orçamento avulso de pessoa
  // física continua sendo só o PDF, porque não há conta para ele entrar. Quem
  // decide isso é a rota, que só passa `linkPainel` quando faz sentido —
  // mandar um botão "responder" para quem não consegue entrar seria pior que
  // não mandar nada.
  //
  // O botão é <table>, não <div> com flex: cliente de e-mail (Outlook à
  // frente) não renderiza layout moderno, e um botão quebrado no e-mail é um
  // orçamento que não volta.
  const convite = dados.linkPainel
    ? `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 6px;">
                <tr><td style="background:#f0b014;">
                  <a href="${dados.linkPainel}" style="color:#030a26;font-size:15px;font-weight:bold;text-decoration:none;display:inline-block;padding:14px 26px;">
                    Ver o orçamento e responder
                  </a>
                </td></tr>
              </table>
              <p style="margin:0 0 18px;font-size:12.5px;line-height:1.6;color:#6b7280;">
                Você entra com o mesmo login do painel do seu prédio. Na tela do
                orçamento dá para ler o documento inteiro, baixar o PDF e
                aprovar ou recusar — a gente recebe na hora.
              </p>`
    : "";

  // Onde o cliente encontra o documento — muda com o caminho que ele tem.
  // Se um dia sair um envio sem link e sem anexo, a frase some em vez de
  // mandá-lo procurar um PDF que não foi.
  const ondeEstaODocumento = dados.linkPainel
    ? "O documento completo está na sua área do cliente, no botão abaixo."
    : (temAnexo ? "O documento completo está no PDF em anexo." : "");

  // ⚠️ MENSAGEM E ASSINATURA SÓ EXISTEM NO MODO `carta` (25/08/2026).
  // Elas saíram em 24/08, quando o corpo virou fixo, e voltaram como metade
  // de uma escolha do operador — não como padrão. Quem manda pelo painel
  // continua com a carta de encaminhamento curta: lá o e-mail é o caminho até
  // a tela, e texto livre a cada envio é texto que uma hora sai errado para
  // cliente real.
  //
  // A mensagem SUBSTITUI o parágrafo padrão em vez de somar-se a ele: o
  // operador escreveu justamente porque tinha algo próprio a dizer, e as duas
  // versões juntas fariam o e-mail repetir a si mesmo antes da caixa de
  // informações, que já traz número, cliente e validade.
  const mensagem = dados.mensagem ? String(dados.mensagem).trim() : "";

  const mensagemHtml = mensagem
    ? mensagem
        .split(/\n{2,}/)
        .map(par => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">${E(par).replace(/\n/g, "<br />")}</p>`)
        .join("\n        ")
    : `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">Prezado(a),</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">
          Segue o orçamento <strong>${E(numero)}</strong>, referente a
          <strong>${E(condo)}</strong>. ${E(ondeEstaODocumento)}
        </p>`;

  // ⚠️ A assinatura é data URI, e o limite do CLAUDE.md vale aqui: imagem
  // embutida acima de ~100 KB faz o Gmail aparar a mensagem. Quem redimensiona
  // é o front, em `_avPrepararAssinatura`, antes de subir — as artes originais
  // da empresa têm 7-8 MB.
  const assinaturaHtml = dados.assinaturaDataUrl
    ? `<img src="${dados.assinaturaDataUrl}" alt="" style="display:block;margin:10px 0 0;max-width:260px;height:auto;border:0;" />`
    : "";

  // O que abre o e-mail nos dois formatos: o texto do operador quando existe,
  // o parágrafo padrão quando não.
  const textoAbertura = mensagem || [
    `Prezado(a),`,
    ``,
    `Segue o orçamento ${numero}, referente a ${condo}.${ondeEstaODocumento ? " " + ondeEstaODocumento : ""}`,
  ].join("\n");

  const textoPuro = ehCarta
    // ⚠️ NA CARTA, A VERSÃO EM TEXTO É SÓ A CARTA — e não tem assinatura.
    // Ela é imagem, e imagem não tem equivalente em texto puro. Quem bloqueia
    // HTML recebe exatamente o que o operador escreveu e conferiu, sem um
    // fecho que ele não digitou. Se ele quer assinar com o nome também, o
    // lugar é o texto.
    ? textoAbertura
    : [
        textoAbertura,
        ``,
        `Informações do orçamento`,
        `Número: ${numero}`,
        `Cliente: ${condo}`,
        dataDoc  ? `Data: ${dataDoc}` : null,
        validade ? `Válido até: ${validade}` : null,
        ``,
        // ⚠️ A versão em texto puro também leva o link. Ela não é decoração: é
        // o que alguns clientes de e-mail mostram, e é onde cai quem bloqueia
        // HTML.
        dados.linkPainel ? `Ver o orçamento e responder: ${dados.linkPainel}` : null,
        dados.linkPainel ? `` : null,
        ..._FECHO_TEXTO,
      ].filter(l => l !== null).join("\n");

  // ⚠️ A CARTA NÃO TEM MOLDURA: texto e assinatura, e o e-mail acaba aí.
  // Sem faixa, sem logo, sem caixa de informações, sem fecho da casa, sem
  // rodapé — o que chega é o que o operador escreveu, com a assinatura dele
  // embaixo. O documento vai anexo; quem quiser número, valor e validade abre
  // o PDF, que é onde essas coisas valem.
  //
  // A `div` com largura máxima é o único enfeite, e é layout, não conteúdo:
  // sem ela o Gmail no desktop estica a linha pela tela inteira e a carta fica
  // ilegível. `max-width` em div é ignorado pelo Outlook, que vai render em
  // toda a largura — aceitável aqui, porque não há nada para desalinhar.
  const cartaHtml = `
<div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px 24px;background:#ffffff;color:#111827;">
  ${mensagemHtml}
  ${assinaturaHtml}
</div>`;

  // A moldura é a mesma do e-mail de O.S. — ver `_molduraEstruturada`.
  const estruturadoHtml = _molduraEstruturada({
    sobrancelha: "Orçamento comercial",
    corpoHtml: `${mensagemHtml}
        ${convite}`,
    tituloInfos: "Informações do orçamento",
    infos: [
      ["Número", numero],
      ["Cliente", condo],
      ["Data", dataDoc],
      ["Válido até", validade],
    ],
    assinaturaHtml,
  });

  const html = ehCarta ? cartaHtml : estruturadoHtml;

  await _enviar({
    from: `General Bombas <${_emailFrom()}>`,
    to,
    subject: `Orçamento ${numero} — General Bombas`,
    text: textoPuro,
    html,
    // Sem `pdfBuffer` o e-mail sai sem anexo — ver `temAnexo` acima. A chave
    // `attachments` não pode ir com array vazio: alguns provedores tratam isso
    // como anexo inválido.
    ...(temAnexo ? { attachments: [{ filename, content: dados.pdfBuffer }] } : {}),
  }, "orçamento ao cliente");
}

// Envia a Ordem de Serviço finalizada ao cliente, com o PDF em anexo.
//
// dados: { to (array de e-mails), numero, condominioNome, tecnicoNome,
//          atendimentoEm (timestamptz|null), finalizadaEm (timestamptz|null),
//          pdfBuffer (Buffer), filename, mensagem (string|null) }
//
// ⚠️ AQUI O ANEXO É O ÚNICO CAMINHO, e por isso ele é obrigatório.
// O orçamento tem dois modos porque tem para onde mandar o cliente: a tela em
// que ele aprova ou recusa. A O.S. não tem — o painel do cliente não lista
// ordens de serviço, só as menciona no histórico do chamado. Um e-mail de O.S.
// sem PDF não entregaria documento nenhum, então a rota gera o PDF antes e
// falha separado se não conseguir.
//
// ⚠️ E É O MESMO DESENHO DO ORÇAMENTO, de propósito (10/09/2026): mesma faixa,
// mesma caixa de informações, mesmo fecho e mesmo rodapé, por
// `_molduraEstruturada`. O que muda é a sobrancelha e o que a caixa diz. Dois
// documentos da mesma casa chegando com molduras diferentes fazem o cliente
// duvidar de um dos dois.
async function sendOrdemServicoCliente(dados) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  }
  const to = Array.isArray(dados.to) ? dados.to : [dados.to];
  if (!to.length) throw new Error("Nenhum destinatário informado");
  if (!dados.pdfBuffer) throw new Error("O PDF da O.S. é obrigatório neste envio");

  const E = _escaparHtml;

  const numero    = dados.numero || "—";
  const condo     = dados.condominioNome || "—";
  const tecnico   = dados.tecnicoNome || null;
  const filename  = dados.filename || `os-${numero}.pdf`;
  const atendimento = _fmtInstante(dados.atendimentoEm) || _fmtInstante(dados.finalizadaEm);

  // ⚠️ A MENSAGEM SUBSTITUI O PARÁGRAFO PADRÃO, não se soma a ele — mesma
  // regra do orçamento. Quem escreveu tinha algo próprio a dizer, e as duas
  // versões juntas fariam o e-mail repetir o número e o cliente logo antes da
  // caixa que os repete de novo.
  const mensagem = dados.mensagem ? String(dados.mensagem).trim() : "";

  const corpoHtml = mensagem
    ? mensagem
        .split(/\n{2,}/)
        .map(par => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">${E(par).replace(/\n/g, "<br />")}</p>`)
        .join("\n        ")
    : `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">Prezado(a),</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">
          Segue a ordem de serviço <strong>${E(numero)}</strong>, referente ao
          atendimento realizado em <strong>${E(condo)}</strong>. O documento
          completo, com o serviço executado e as fotos, está no PDF em anexo.
        </p>`;

  const html = _molduraEstruturada({
    sobrancelha: "Ordem de serviço",
    corpoHtml,
    tituloInfos: "Informações da O.S.",
    infos: [
      ["Número", numero],
      ["Cliente", condo],
      ["Atendimento", atendimento],
      ["Técnico", tecnico],
    ],
  });

  const textoAbertura = mensagem || [
    `Prezado(a),`,
    ``,
    `Segue a ordem de serviço ${numero}, referente ao atendimento realizado em ${condo}. O documento completo está no PDF em anexo.`,
  ].join("\n");

  const textoPuro = [
    textoAbertura,
    ``,
    `Informações da O.S.`,
    `Número: ${numero}`,
    `Cliente: ${condo}`,
    atendimento ? `Atendimento: ${atendimento}` : null,
    tecnico     ? `Técnico: ${tecnico}` : null,
    ``,
    ..._FECHO_TEXTO,
  ].filter(l => l !== null).join("\n");

  await _enviar({
    from: `General Bombas <${_emailFrom()}>`,
    to,
    subject: `Ordem de serviço ${numero} — General Bombas`,
    text: textoPuro,
    html,
    attachments: [{ filename, content: dados.pdfBuffer }],
  }, "O.S. ao cliente");
}

// Aviso de cobrança (migration 102, docs/modulos/cobranca-avisos.md): o
// lembrete antes do vencimento, o "vence hoje" e a cobrança do atraso, com o
// boleto em PDF anexado. Mesma moldura da O.S. (pedido do Pedro, 23/11/2026).
//
// ⚠️ SEM VALOR NO CORPO, de propósito: é a regra da moldura (o valor é
// assunto do documento, e o corpo do e-mail se espalha por encaminhamentos).
// O valor está no boleto anexo.
//
// dados: { etapa: 'antes'|'dia'|'atraso1'|'atraso2', clienteNome, numeroNf,
//          parcela, vencimento (DATE|'AAAA-MM-DD'), diasAtraso, linkNota,
//          boletoPdf (Buffer|null), boletoNome }
// Devolve { subject, html, text, attachments } — a prévia da tela usa o mesmo.
function montarCobranca(dados) {
  const E = _escaparHtml;
  const venc = _fmtDataSemFuso(dados.vencimento) || "—";
  const cliente = dados.clienteNome || "—";
  const nf = dados.numeroNf ? `nota fiscal ${dados.numeroNf}` : "nota fiscal";
  const parcela = dados.parcela && dados.parcela !== "001/001" ? dados.parcela : null;
  const ref = `${nf}${parcela ? `, parcela ${parcela}` : ""}`;
  const temBoleto = !!dados.boletoPdf;
  const atraso = dados.etapa === "atraso1" || dados.etapa === "atraso2";
  const P = txt => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">${txt}</p>`;

  let sobrancelha, assunto, paragrafos, textos;
  if (dados.etapa === "antes") {
    sobrancelha = "Lembrete de vencimento";
    assunto = `Lembrete: boleto da ${ref} vence em ${venc} — General Bombas`;
    paragrafos = [
      `Lembramos que o boleto referente à <strong>${E(ref)}</strong>, de <strong>${E(cliente)}</strong>, vence em <strong>${E(venc)}</strong>.`,
      temBoleto ? "O boleto está em anexo." : "",
      "Se o pagamento já foi feito, por favor desconsidere esta mensagem.",
    ];
    textos = [`Lembramos que o boleto referente à ${ref}, de ${cliente}, vence em ${venc}.`, temBoleto ? "O boleto está em anexo." : "", "Se o pagamento já foi feito, por favor desconsidere esta mensagem."];
  } else if (dados.etapa === "dia") {
    sobrancelha = "Vence hoje";
    assunto = `O boleto da ${ref} vence hoje — General Bombas`;
    paragrafos = [
      `O boleto referente à <strong>${E(ref)}</strong>, de <strong>${E(cliente)}</strong>, vence <strong>hoje</strong>.`,
      temBoleto ? "O boleto está em anexo." : "",
      "Se o pagamento já foi feito, por favor desconsidere esta mensagem.",
    ];
    textos = [`O boleto referente à ${ref}, de ${cliente}, vence hoje.`, temBoleto ? "O boleto está em anexo." : "", "Se o pagamento já foi feito, por favor desconsidere esta mensagem."];
  } else {
    sobrancelha = "Boleto em aberto";
    assunto = `Boleto em aberto: ${ref}, vencido em ${venc} — General Bombas`;
    paragrafos = [
      `Até o momento não identificamos o pagamento do boleto referente à <strong>${E(ref)}</strong>, de <strong>${E(cliente)}</strong>, vencido em <strong>${E(venc)}</strong>.`,
      temBoleto ? "O boleto está em anexo para o pagamento." : "",
      "Se o pagamento já foi feito, pedimos que nos envie o comprovante respondendo este e-mail, para darmos a baixa.",
    ];
    textos = [`Até o momento não identificamos o pagamento do boleto referente à ${ref}, de ${cliente}, vencido em ${venc}.`, temBoleto ? "O boleto está em anexo para o pagamento." : "", "Se o pagamento já foi feito, pedimos que nos envie o comprovante respondendo este e-mail, para darmos a baixa."];
  }

  const linkNota = dados.linkNota && /^https?:\/\//i.test(dados.linkNota) ? dados.linkNota : null;
  const corpoHtml = [P("Prezado(a),"), ...paragrafos.filter(Boolean).map(P),
    linkNota ? P(`A nota fiscal pode ser consultada <a href="${E(linkNota)}" style="color:#1d4ed8;">neste link</a>.`) : ""].join("\n        ");

  const html = _molduraEstruturada({
    sobrancelha,
    corpoHtml,
    tituloInfos: "Informações do boleto",
    infos: [
      ["Cliente", cliente],
      ["Nota fiscal", dados.numeroNf || null],
      ["Parcela", parcela],
      ["Vencimento", venc],
      atraso && dados.diasAtraso ? ["Em aberto há", `${dados.diasAtraso} dia${dados.diasAtraso === 1 ? "" : "s"}`] : ["", null],
    ],
  });
  const text = ["Prezado(a),", "", ...textos.filter(Boolean), linkNota ? `Nota fiscal: ${linkNota}` : null, "",
    "Informações do boleto", `Cliente: ${cliente}`, dados.numeroNf ? `Nota fiscal: ${dados.numeroNf}` : null,
    parcela ? `Parcela: ${parcela}` : null, `Vencimento: ${venc}`, "", ..._FECHO_TEXTO].filter(l => l !== null).join("\n");
  return {
    subject: assunto, html, text,
    attachments: temBoleto ? [{ filename: dados.boletoNome || "boleto.pdf", content: dados.boletoPdf }] : [],
  };
}

// dados: os de montarCobranca + to (array). Devolve o id do Resend.
async function sendCobrancaCliente(dados) {
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  const to = Array.isArray(dados.to) ? dados.to : [dados.to];
  if (!to.length) throw new Error("Nenhum destinatário informado");
  const m = montarCobranca(dados);
  const r = await _enviar({
    from: `General Bombas <${_emailFrom()}>`,
    to,
    replyTo: _emailFrom(),
    subject: m.subject,
    text: m.text,
    html: m.html,
    ...(m.attachments.length ? { attachments: m.attachments } : {}),
  }, `cobrança ${dados.etapa}`);
  return r && r.id ? r.id : null;
}

// Lembrete de orçamento perto de vencer (migration 103,
// docs/modulos/orcamentos-vencimento.md). Vai para os MESMOS e-mails para os
// quais o orçamento foi enviado (`orcamentos.enviado_para`). Moldura
// estruturada, sem valor no corpo (regra da moldura). Leva o PDF do orçamento
// anexado (pedido do Pedro, 27/11/2026: quem recebe o lembrete muitas vezes
// não acha mais o primeiro e-mail). Anexo não conta no corte do Gmail; o que
// conta é imagem em data URI, e aqui não há nenhuma.
//
// dados: { numero, condominioNome, validoAte (DATE|'AAAA-MM-DD'), enviadoEm
//          (timestamptz), dias (até vencer), linkPainel (string|null),
//          pdfBuffer (Buffer|null — sem ele sai sem anexo), filename }
// Devolve { subject, html, text, attachments } — o teste e a prévia usam o mesmo.
function montarLembreteOrcamento(dados) {
  const E = _escaparHtml;
  const P = txt => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">${txt}</p>`;
  const numero = dados.numero || "—";
  const condo = dados.condominioNome || "—";
  const validade = _fmtDataSemFuso(dados.validoAte) || "—";
  const enviado = _fmtInstante(dados.enviadoEm);
  const link = dados.linkPainel && /^https?:\/\//i.test(dados.linkPainel) ? dados.linkPainel : null;
  const quando = dados.dias === 1 ? "amanhã" : `em ${validade}`;
  const temPdf = !!dados.pdfBuffer;
  const anexo = temPdf ? "O orçamento segue em anexo." : "";

  const abre = `${enviado ? `Em ${enviado} enviamos` : "Enviamos"} o orçamento <strong>${E(numero)}</strong>, de <strong>${E(condo)}</strong>, válido até <strong>${E(validade)}</strong>.`;
  const pergunta = `Como a validade termina ${E(quando)}, gostaríamos de saber se podemos seguir com o serviço.`;
  const comoResponder = link
    ? `Você pode aprovar ou recusar pelo painel, no botão abaixo, ou simplesmente responder este e-mail.`
    : temPdf
      ? `Basta responder este e-mail. Se precisar de algum ajuste, é só avisar.`
      : `Basta responder este e-mail. Se precisar do documento de novo, ou de algum ajuste, é só avisar.`;
  const botao = link
    // O mesmo botão do e-mail de envio (`convite` em sendOrcamentoCliente).
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px;"><tr><td style="background:#f0b014;">
         <a href="${E(link)}" style="color:#030a26;font-size:15px;font-weight:bold;text-decoration:none;display:inline-block;padding:14px 26px;">Ver o orçamento e responder</a>
       </td></tr></table>`
    : "";

  const html = _molduraEstruturada({
    sobrancelha: "Orçamento perto de vencer",
    corpoHtml: [P("Prezado(a),"), P(abre), anexo ? P(anexo) : "", P(pergunta), P(comoResponder), botao,
      P("Se já decidiu e nos avisou por outro canal, por favor desconsidere esta mensagem.")].filter(Boolean).join("\n        "),
    tituloInfos: "Informações do orçamento",
    infos: [["Número", numero], ["Cliente", condo], ["Enviado em", enviado], ["Válido até", validade]],
  });
  const desmarca = (s) => s.replace(/<[^>]+>/g, "");
  const text = ["Prezado(a),", "", desmarca(abre), anexo ? "" : null, anexo || null, "", desmarca(pergunta), "", comoResponder,
    link ? `Ver o orçamento e responder: ${link}` : null, "",
    "Se já decidiu e nos avisou por outro canal, por favor desconsidere esta mensagem.", "",
    ..._FECHO_TEXTO].filter(l => l !== null).join("\n");
  return {
    subject: `Orçamento ${numero} vence ${dados.dias === 1 ? "amanhã" : `em ${validade}`} — podemos seguir? — General Bombas`, html, text,
    // Mesmo nome de arquivo do envio (`orcamento-<numero>.pdf`), que o serviço já manda pronto.
    attachments: temPdf ? [{ filename: dados.filename || `orcamento-${String(numero).replace(/^#/, "")}.pdf`, content: dados.pdfBuffer }] : [],
  };
}

// dados: os de montarLembreteOrcamento + to (array). Devolve o id do Resend.
async function sendOrcamentoLembrete(dados) {
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  const to = Array.isArray(dados.to) ? dados.to : [dados.to];
  if (!to.length) throw new Error("Nenhum destinatário informado");
  const m = montarLembreteOrcamento(dados);
  const r = await _enviar({
    from: `General Bombas <${_emailFrom()}>`,
    to,
    replyTo: _emailFrom(),
    subject: m.subject,
    text: m.text,
    html: m.html,
    // `attachments` vazio não vai (mesma regra do envio do orçamento).
    ...(m.attachments.length ? { attachments: m.attachments } : {}),
  }, "lembrete de orçamento");
  return r && r.id ? r.id : null;
}

// Aviso do escritório ao síndico (redesenho, etapa 8 — 20/11/2026): o lote
// "Mandar aviso aos síndicos" da lista de Condomínios. Um e-mail por prédio,
// para o e-mail do cadastro (o mesmo destino da O.S.). Sem anexo.
// dados: { to, condominioNome, assunto, mensagem }
async function sendAvisoCondominio(dados) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY não configurada — envio de email indisponível");
  }
  const to = Array.isArray(dados.to) ? dados.to : [dados.to];
  if (!to.length) throw new Error("Nenhum destinatário informado");
  const assunto = String(dados.assunto || "").trim();
  const mensagem = String(dados.mensagem || "").trim();
  if (!assunto || !mensagem) throw new Error("Assunto e mensagem são obrigatórios");
  const E = _escaparHtml;
  const condo = dados.condominioNome || "—";

  const corpoHtml = mensagem
    .split(/\n{2,}/)
    .map(par => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#111827;">${E(par).replace(/\n/g, "<br />")}</p>`)
    .join("\n        ");

  const html = _molduraEstruturada({
    sobrancelha: "Aviso",
    corpoHtml,
    tituloInfos: "Para",
    infos: [["Condomínio", condo]],
  });

  const textoPuro = [mensagem, ``, `Condomínio: ${condo}`, ``, ..._FECHO_TEXTO].join("\n");

  await _enviar({
    from: `General Bombas <${_emailFrom()}>`,
    to,
    subject: `${assunto} — General Bombas`,
    text: textoPuro,
    html,
  }, "aviso ao síndico");
}

// Envia e-mail de solicitação de assinatura de contrato.
// dados: { to, nomeDestinatario, papel, contratoNumero, condominioNome, linkAssinatura }
async function sendContratoAssinatura(dados) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY não configurada — configure para enviar e-mails de assinatura");
  }
  const { to, nomeDestinatario, papel, contratoNumero, condominioNome, linkAssinatura } = dados;

  await _enviar({
    from:    `General Bombas <${_emailFrom()}>`,
    to,
    subject: `Contrato ${contratoNumero} — Pendente de assinatura`,
    text: [
      `Olá${nomeDestinatario ? ", " + nomeDestinatario : ""},`,
      "",
      `O contrato ${contratoNumero} de prestação de serviços para ${condominioNome} está pendente de sua assinatura.`,
      "",
      `Clique no link abaixo para visualizar o contrato e confirmar sua assinatura:`,
      linkAssinatura,
      "",
      `Se você não esperava este e-mail, por favor ignore ou entre em contato: comercial@generalbombas.com`,
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:0;background:#f5f5f5;">
        <div style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.06);">
          <div style="background:#f0b014;padding:24px 28px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="width:36px;height:36px;border-radius:8px;background:rgba(0,0,0,.15);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;color:#fff;">G</div>
              <div style="color:#fff;font-weight:700;font-size:16px;">General Bombas</div>
            </div>
          </div>
          <div style="padding:28px;">
            <h2 style="font-size:18px;font-weight:700;color:#111;margin:0 0 6px;">Contrato pendente de assinatura</h2>
            <p style="font-size:13px;color:#888;margin:0 0 20px;">Você está assinando como: <strong style="color:#111;">${papel}</strong></p>
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px;">
              <tr><td style="padding:7px 0;color:#888;width:120px;">Contrato</td><td style="font-weight:600;">${contratoNumero}</td></tr>
              <tr><td style="padding:7px 0;color:#888;">Condomínio</td><td style="font-weight:600;">${condominioNome}</td></tr>
            </table>
            <a href="${linkAssinatura}" style="display:block;background:#f0b014;color:#fff;text-align:center;padding:14px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;margin-bottom:20px;">
              Visualizar e assinar contrato
            </a>
            <p style="font-size:12px;color:#9ca3af;text-align:center;margin:0;">
              Ou copie o link: <span style="word-break:break-all;">${linkAssinatura}</span>
            </p>
          </div>
          <div style="padding:16px 28px;background:#f9fafb;border-top:1px solid #eee;font-size:11px;color:#9ca3af;text-align:center;">
            Este e-mail foi enviado automaticamente pelo sistema General Bombas. Dúvidas: comercial@generalbombas.com
          </div>
        </div>
      </div>
    `,
  }, "link de assinatura de contrato");
}

// Avisa o comercial que entrou um lead pela landing pública.
// dados: { nome, condominio, email, telefone, unidades, mensagem }
//
// Diferente dos outros envios daqui, este é interno (equipe → equipe), então o
// `reply_to` aponta pro lead: responder o e-mail já responde a pessoa certa.
async function sendLeadNovo(dados) {
  const destino = process.env.LEADS_EMAIL_DESTINO || _emailFrom();

  const linhas = [
    ["Nome",       dados.nome],
    ["Condomínio", dados.condominio],
    ["E-mail",     dados.email],
    ["Telefone",   dados.telefone],
    ["Unidades",   dados.unidades],
    ["Mensagem",   dados.mensagem],
  ].filter(([, v]) => v);

  await _enviar({
    from: `General Telemetria <${_emailFrom()}>`,
    to: destino,
    reply_to: dados.email,
    subject: `Novo lead: ${dados.condominio || dados.nome}`,
    text: linhas.map(([k, v]) => `${k}: ${v}`).join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto;padding:32px 28px;background:#ffffff;color:#111827;">
        <h2 style="margin:0 0 20px;font-size:18px;">Novo contato pela landing</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${linhas.map(([k, v]) => `
            <tr>
              <td style="padding:8px 12px 8px 0;color:#6b7280;vertical-align:top;white-space:nowrap;">${k}</td>
              <td style="padding:8px 0;color:#111827;">${_escaparHtml(v)}</td>
            </tr>`).join("")}
        </table>
        <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
          Responder este e-mail responde direto para o contato.
        </p>
      </div>
    `,
  }, "lead da landing");
}

/**
 * Avisa o escritório de que o cliente respondeu um orçamento no painel.
 *
 * ⚠️ EXISTE PORQUE A RESPOSTA FICOU MUDA (25/08/2026). Quando o orçamento
 * passou a ser respondido na tela do cliente, a decisão virou uma linha no
 * banco e mais nada — sem e-mail, sem alerta, sem contagem. E a tela do
 * cliente promete, depois que ele aprova: "Entramos em contato para agendar o
 * serviço". Uma promessa que dependia de alguém, por conta própria, reparar
 * que um status tinha mudado.
 *
 * No caminho antigo havia um acaso a favor: sem painel, o síndico respondia o
 * E-MAIL, e aquilo caía na caixa de alguém. Ao organizar a resposta, ela ficou
 * silenciosa junto.
 *
 * ⚠️ Vai para `ORCAMENTO_RESPOSTA_EMAIL` (padrão manutencao@generalbombas.com),
 * não para quem enviou o orçamento: quem enviou pode estar de férias, e o
 * caminho que sempre tem alguém do outro lado é a caixa da manutenção.
 */
async function sendOrcamentoRespondido(dados) {
  const destino = process.env.ORCAMENTO_RESPOSTA_EMAIL || "manutencao@generalbombas.com";
  const aprovou = dados.status === "aprovado";
  const verbo = aprovou ? "aprovou" : "recusou";
  const numero = dados.numero || `#${dados.id}`;
  const condo = dados.condominioNome || "—";

  // Quem assumiu a decisão vem PRIMEIRO: é a informação que não existia antes
  // e a razão de este e-mail ter sido pedido.
  const linhas = [
    ["Quem respondeu", [dados.nome, dados.cargo].filter(Boolean).join(" · ")],
    ["Orçamento",      numero],
    ["Cliente",        condo],
    ["Resposta",       aprovou ? "Aprovado" : "Recusado"],
    ["Quando",         _fmtInstante(dados.respondidoEm)],
    [aprovou ? "Comentário" : "Motivo", dados.comentario],
  ].filter(([, v]) => v);

  const E = _escaparHtml;
  const link = dados.linkAdmin;

  await _enviar({
    from: `General Telemetria <${_emailFrom()}>`,
    to: destino,
    subject: `${condo} ${verbo} o orçamento ${numero}`,
    text: [
      `${condo} ${verbo} o orçamento ${numero}.`,
      ``,
      ...linhas.map(([k, v]) => `${k}: ${v}`),
      ...(link ? [``, `Abrir no painel: ${link}`] : []),
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto;padding:32px 28px;background:#ffffff;color:#111827;">
        <h2 style="margin:0 0 6px;font-size:18px;">
          ${E(condo)} <strong>${E(verbo)}</strong> o orçamento ${E(numero)}
        </h2>
        <p style="margin:0 0 20px;font-size:13px;color:#6b7280;">
          Resposta registrada no painel do cliente.
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${linhas.map(([k, v]) => `
            <tr>
              <td style="padding:8px 12px 8px 0;color:#6b7280;vertical-align:top;white-space:nowrap;">${E(k)}</td>
              <td style="padding:8px 0;color:#111827;">${E(v)}</td>
            </tr>`).join("")}
        </table>
        ${link ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0;">
          <tr><td style="background:#f0b014;">
            <a href="${link}" style="color:#030a26;font-size:14px;font-weight:bold;text-decoration:none;display:inline-block;padding:12px 22px;">
              Abrir no painel
            </a>
          </td></tr>
        </table>` : ""}
      </div>
    `,
  }, "resposta do cliente ao orçamento");
}

// O conteúdo vem de formulário público — nunca interpolar cru no HTML.
/**
 * Avisa a equipe de que uma conversa do WhatsApp foi passada para um
 * atendente (a IA escalou, ou o anti-loop escalou).
 *
 * ⚠️ EXISTE PORQUE A ESCALAÇÃO ERA MUDA (03/12/2026). A conversa ficava na
 * fila da central esperando alguém abrir a tela por conta própria; o job de
 * inatividade a fechava depois de 8 h e mandava ao cliente "avalie o
 * atendimento". Vai para `WHATSAPP_ESCALACAO_EMAIL` (padrão
 * manutencao@generalbombas.com, a caixa que sempre tem alguém).
 *
 * dados: { conversaId, contato, telefone, condominio, ultimaMensagem, motivo }
 */
async function sendEscalacaoWhatsapp(dados) {
  const destino = process.env.WHATSAPP_ESCALACAO_EMAIL || "manutencao@generalbombas.com";
  const base = String(process.env.APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  const link = base ? `${base}/admin/painel` : null;
  const linhas = [
    ["Contato",       [dados.contato, dados.telefone].filter(Boolean).join(" · ")],
    ["Condomínio",    dados.condominio || "não confirmado"],
    ["Por quê",       dados.motivo],
    ["Última mensagem", dados.ultimaMensagem],
  ].filter(([, v]) => v);

  await _enviar({
    from: `General Telemetria <${_emailFrom()}>`,
    to: destino,
    subject: `WhatsApp: ${dados.contato || dados.telefone || "um contato"} está esperando um atendente`,
    text: linhas.map(([k, v]) => `${k}: ${v}`).join("\n") +
      `\n\nA IA parou de responder nesta conversa. Abra a central de atendimento e assuma${link ? `: ${link}` : "."}`,
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto;padding:32px 28px;background:#ffffff;color:#111827;">
        <h2 style="margin:0 0 8px;font-size:18px;">Conversa esperando um atendente</h2>
        <p style="margin:0 0 20px;font-size:14px;color:#374151;">A IA parou de responder. Até alguém assumir, o cliente fica sem resposta.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${linhas.map(([k, v]) => `
            <tr>
              <td style="padding:8px 12px 8px 0;color:#6b7280;vertical-align:top;white-space:nowrap;">${k}</td>
              <td style="padding:8px 0;color:#111827;">${_escaparHtml(v)}</td>
            </tr>`).join("")}
        </table>
        ${link ? `<p style="margin:24px 0 0;"><a href="${link}" style="color:#b45309;font-weight:600;">Abrir a central de atendimento</a></p>` : ""}
        <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">Conversa #${_escaparHtml(dados.conversaId)}</p>
      </div>
    `,
  }, "escalação do WhatsApp");
}

function _escaparHtml(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

module.exports = { sendOTP, sendAssinaturaCodigo, sendAlertaEmail, sendOrcamentoCliente, sendOrdemServicoCliente, sendOrcamentoRespondido, sendContratoAssinatura, sendLeadNovo, sendAvisoCondominio, montarCobranca, sendCobrancaCliente, montarLembreteOrcamento, sendOrcamentoLembrete, sendEscalacaoWhatsapp };
