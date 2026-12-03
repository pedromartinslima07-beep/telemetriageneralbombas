---
tags:
  - projeto
  - doc/arquitetura
aliases:
  - Arquitetura
  - Estrutura de Pastas
  - Integrações
---
# Arquitetura, Estrutura de Pastas, Dependências e Integrações

## Visão geral

Monólito Node.js/Express servindo API REST + frontend estático (HTML/CSS/JS
puro) + app mobile (Capacitor). Banco PostgreSQL. Deploy no Railway. Sem build
step, sem framework de frontend — **decisão deliberada** (ver
[`../memory-bank/decisions.md`](../memory-bank/decisions.md)).

```
ESP32 ──HTTPS POST /telemetria (X-Device-Key)──┐
Cliente WhatsApp ──Meta API──webhook───────────┤
Navegador (admin/cliente) ──JWT───────────────┤
App mobile (Capacitor) ──JWT──fetch───────────┤
                                               ▼
                    ┌──────── Express (src/app.js) ────────┐
                    │ helmet+CSP · compression · cors(env)  │
                    │ json(8mb) · cookieParser · static     │
                    │ rate limit · _htmlNoCache             │
                    │                                       │
                    │ 19 routers → services → pool pg       │
                    │ controllers (whatsapp) · 8 jobs       │
                    │ proxy de tiles · reset-cache do PWA   │
                    └───────────────┬───────────────────────┘
                                    ▼
                              PostgreSQL (Railway)
       integrações externas: OpenAI · Meta WhatsApp · Resend · Nominatim/CEP · Carto
```

- **Bootstrap:** `server.js` carrega `.env` (só fora de produção), sobe o
  `app`, registra graceful shutdown (SIGTERM/SIGINT → fecha pool).
- **Multi-tenancy** por `condominio_id`, isolado em middleware por role.
- **Jobs** em `setTimeout` recursivo (não `setInterval`), auto-iniciados pelo
  `app.js`, lendo config dinâmica a cada tick.

---

## Estrutura de pastas

```
.
├── server.js                 # bootstrap: .env + listen + shutdown
├── simulador.js              # simula um ESP32 enviando leituras
├── Procfile                  # comando de start no Railway
├── package.json
│
├── src/
│   ├── app.js                # Express: middleware, routers, jobs, proxy tiles, reset-cache
│   ├── config.js             # constantes de ambiente (OFFLINE_MINUTES)
│   ├── db.js                 # pool pg (DATABASE_URL ou PG*)
│   ├── routes/               # 20 routers (ver docs/api.md)
│   ├── controllers/          # whatsapp.controller.js (webhook → background → IA)
│   ├── middleware/           # authRequired, equipeInterna, adminOnly, gestaoOnly, masterAdminOnly, clienteOnly
│   ├── services/             # regras de negócio + integrações (ver abaixo)
│   └── jobs/                 # 8 jobs em background
│
├── public/                   # frontend web (servido em /static e nas rotas HTML)
│   ├── admin.html/.js/.css   # painel admin "Mission Control"
│   ├── cliente.html/.js      # painel do cliente
│   ├── cliente.css           # overrides do cliente (carrega após admin.css)
│   ├── operador.html/.js/.css # painel do operador (a fila do turno) — CSS próprio, não herda admin.css
│   ├── login.html/.js/.css   # login + OTP (aceita ?next= p/ a ficha do equipamento)
│   ├── equipamento.html/.js/.css  # ficha do equipamento (/e/:codigo) — herda admin.css
│   ├── sw.js, register-sw.js, manifest.json   # PWA
│   ├── leaflet.*, apexcharts.min.js, chart.umd.min.js, lucide.min.js  # libs locais
│   └── *.png                 # logos, ícones, mockups de referência (front-*.png)
│
├── app/                      # app mobile Capacitor
│   ├── capacitor.config.json
│   └── public/               # app.html/js/css (HTML/CSS/JS puro, herda admin.css)
│
├── firmware/
│   └── esp32_telemetria.ino  # firmware do dispositivo
│
├── database/
│   ├── schema.sql            # schema base (7 tabelas)
│   └── migrations/           # migrations datadas originais (histórico)
│
├── migrations/               # migrations ATIVAS numeradas 001..043 + scripts de limpeza
├── scripts/                  # migrate.js, regenerar-pdfs-os.js, check-tecnicos.js
│
├── docs/                     # esta documentação
├── memory-bank/              # brief, estado, decisões, roadmap (contexto p/ devs/IA)
├── CLAUDE.md                 # convenções e pegadinhas
├── README.md
└── INSTALACAO.md             # guia de instalação física (sonda + sensor)
```

### Services (`src/services/`)

| Arquivo | Responsabilidade |
|---|---|
| `alertas.service.js` | Geração/resolução de alertas de telemetria |
| `email.js` | Envio de email via **Resend** (OTP, alerta crítico) |
| `ia.service.js` | Orquestra **OpenAI** function calling, system prompt, contexto |
| `evolution.service.js` | Envia mensagens via **Meta WhatsApp Business API** (nome histórico) |
| `config.service.js` | Config dinâmica (whitelist `CHAVES`, cache 30s) |
| `chamado-historico.service.js` | Registra mudanças de chamado em `historico_chamados` |
| `chamado-mensagens.service.js` | Chat interno do chamado |
| `orcamento-pdf.service.js` | PDF de orçamento (Puppeteer) |
| `os-pdf.service.js` | PDF de Ordem de Serviço (Puppeteer) |

### Jobs (`src/jobs/`) — `setTimeout` recursivo

| Job | Função | Config dinâmica |
|---|---|---|
| `offline.job.js` | Alerta `dispositivo_offline` após N min sem leitura | `jobs.offline_intervalo_min` |
| `conversas-timeout.job.js` | Fecha conversa WhatsApp inativa + pede avaliação | `whatsapp.sessao_timeout_horas` |
| `planos-manutencao.job.js` | Gera chamado P4 quando plano vence | `planos.geracao_enabled` |
| `gps-cleanup.job.js` | Limpa histórico GPS antigo | `gps.retencao_horas` |
| `leituras-cleanup.job.js` | Retenção de leituras | `leituras.retencao_dias`, `_dry_run` |
| `alertas-cleanup.job.js` | Retenção de alertas resolvidos | `alertas.retencao_dias`, `_dry_run` |
| `conversas-cleanup.job.js` | Retenção de conversas fechadas | `conversas.retencao_dias`, `_dry_run` |
| `demo.job.js` | 1 leitura/min no condomínio de demonstração ([doc](modulos/condominio-demonstracao.md)) | `demo.condominio_id` (0 = desligado) |

> ⚠️ **O reagendamento também precisa de try/catch.** O `tick()` de cada job é
> protegido, mas ele chama `scheduleProximo()` de dentro do `finally` — já fora
> do try. Se esse `scheduleProximo` for `async` (só o `offline.job.js` é, por
> ler o intervalo na config), uma falha vira `unhandledRejection` e derruba o
> processo inteiro. Pior: sem chegar no `setTimeout`, o job **para de
> reagendar** silenciosamente. Regra: o `setTimeout` fica **fora** do `try`, e
> falha de config cai num intervalo padrão. Ver o caso de 30/07/2026 no
> [changelog](changelog.md).

---

## Configuração dinâmica (`config.service.js`)

Tabela `configuracoes` (key-value). Editável via `PATCH /admin/configuracoes`
(masterAdmin), com validação por whitelist `CHAVES` (tipo + min/max/enum) e
cache em memória de 30s. Chaves atuais:

`ia.enabled`, `ia.modelo` (gpt-4o-mini|gpt-4o), `ia.system_prompt`,
`alertas.email_destinatario`, `jobs.offline_intervalo_min`,
`gps.retencao_horas`, `gps.frequencia_segundos`, `leituras.retencao_dias`,
`leituras.cleanup_dry_run`, `alertas.retencao_dias`, `alertas.cleanup_dry_run`,
`conversas.retencao_dias`, `conversas.cleanup_dry_run`,
`planos.geracao_enabled`, `whatsapp.sessao_timeout_horas`, `demo.condominio_id`.

> Ao adicionar config dinâmica nova, registrar em `CHAVES` com tipo + limites.

---

## Dependências (`package.json`)

**Runtime:**

| Pacote | Uso |
|---|---|
| `express` ^4.19 | Servidor HTTP / roteamento |
| `pg` ^8.12 | Cliente PostgreSQL (pool) |
| `jsonwebtoken` ^9 | Emissão/verificação de JWT |
| `bcrypt` ^6 | Hash de senhas |
| `cookie-parser` ^1.4 | Cookies de trusted device |
| `cors` ^2.8 | CORS restrito por env |
| `helmet` ^8 | Headers de segurança + CSP |
| `compression` ^1.8 | Gzip das respostas |
| `express-rate-limit` ^8 | Rate limit (login, OTP, telemetria) |
| `dotenv` ^17 | Carrega `.env` em dev |
| `openai` ^6 | IA (function calling, gpt-4o-mini) |
| `resend` ^6 | Envio de email transacional |
| `puppeteer` ^24 | Geração de PDFs (browser singleton) |
| `qrcode` ^1 | QR das etiquetas de equipamento (SVG inline no HTML do PDF) |

**Scripts npm:** `start` (`node server.js`), `dev` (`--watch`),
`sim` (`simulador.js`), `migrate` (`scripts/migrate.js`).

**Frontend:** libs servidas localmente em `public/` (ApexCharts, Chart.js,
Leaflet, Lucide) — sem CDN, sem npm no frontend.

**Mobile:** Capacitor (ver `app/package.json`).

---

## Integrações externas

| Integração | Onde | Variáveis de ambiente | Notas |
|---|---|---|---|
| **OpenAI** | `ia.service.js`, `/alertas/analisar-ia` | `OPENAI_API_KEY` | gpt-4o-mini, function calling, `response_format: json_object` na análise |
| **Meta WhatsApp Business API** | `evolution.service.js`, `whatsapp.controller.js` | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` | `POST graph.facebook.com/v27.0/{phone_id}/messages` (versão em `WHATSAPP_GRAPH_VERSAO`); token **por número** em `whatsapp_contas` (migration 108, cifrado), o do Railway como reserva; webhook verificado por GET e assinado no POST |
| **Resend** | `email.js` | `RESEND_API_KEY`, `SMTP_FROM` | OTP de login + email de alerta crítico |
| **Nominatim (OSM)** | `/admin/geocode`, `/admin/reverse-geocode` | — | proxy server-side, fila 1 req/s (ToS) |
| **ViaCEP / BrasilAPI / AwesomeAPI** | frontend (CEP → endereço/coords) | — | liberados na CSP (`connect-src`) |
| **BrasilAPI / OpenCNPJ / CNPJ.ws** | `cnpj.service.js` → `GET /condominios/cnpj/:cnpj` | — | consulta de CNPJ **server-side**, em cascata (desde 01/10/2026; antes era do browser e falhava por anti-bot/rate limit) |
| **Carto (tiles dark)** | proxy `/tiles/:z/:x/:y.png` | — | cache em memória 4000 tiles/24h + dedupe inflight; resolve adblock/firewall |
| **ESP32 (entrada)** | `POST /telemetria` | `X-Device-Key` (por reservatório) | não é serviço externo, mas é a fonte primária de dados |

### Variáveis de ambiente (referência)

```
# Servidor
PORT, NODE_ENV
# Banco (uma das duas formas)
DATABASE_URL  |  PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE/PGSSL  + PG_POOL_MAX · PG_IDLE_MS (conexão ociosa, padrão 10 min)
# Auth
JWT_SECRET (obrigatório em prod) · OTP_DISABLED (dev) · CORS_ORIGINS (obrigatório em prod)
# Telemetria
OFFLINE_MINUTES · TELEMETRIA_PCT_THRESHOLD · TELEMETRIA_HEARTBEAT_MIN
# Integrações
OPENAI_API_KEY · RESEND_API_KEY · SMTP_FROM
WHATSAPP_ACCESS_TOKEN · WHATSAPP_PHONE_NUMBER_ID · WHATSAPP_VERIFY_TOKEN · WHATSAPP_APP_SECRET
WHATSAPP_APP_ID · WHATSAPP_TOKENS_CHAVE (32 bytes base64) · WHATSAPP_CADASTRO_CONFIG · WHATSAPP_GRAPH_VERSAO (padrão v27.0)
WHATSAPP_TEMPLATE_SENSOR · WHATSAPP_TEMPLATE_IDIOMA
```

`JWT_SECRET` e `CORS_ORIGINS` ausentes em produção → `process.exit(1)`.

---

## Entrega do HTML sem comentários (`src/html-limpo.js`)

Os `<!-- -->` deste projeto são documentação de primeira classe — é neles que
moram as armadilhas. Só que comentário em HTML **vai junto para o navegador**:
em 25/08/2026 o Pedro abriu o F12 e leu tudo, raciocínio interno de produto
incluído.

A limpeza é na **entrega**, nunca no arquivo. O fonte continua comentado para
quem trabalha nele; o navegador recebe só a marcação. Como o projeto não tem
build (escolha deliberada — ver [`../CLAUDE.md`](../CLAUDE.md)), isso acontece
em tempo de request, com cache em memória invalidado por `mtime` em dev.

As seis rotas de página usam `enviarHtml(res, caminho)` no lugar de
`res.sendFile`. Ganho de 9% a 62% no tamanho da página, conforme quanto
comentário ela tinha.

⚠️ **`/static` deixou de servir `.html`.** Sem isso a limpeza não valia nada:
`express.static` expõe `public/` inteiro, e `/static/cliente.html` entregava o
arquivo cru. Cada página tem rota própria e nada referenciava `.html` por
baixo de `/static`. De quebra, os estudos `public/_*.html` — telas antigas
servidas ao vivo — deixaram de ser alcançáveis.

⚠️ **O filtro embrulha o `express.static`**, não vem antes dele. Um middleware
separado teria de escolher entre `next()`, que cairia no static logo abaixo e
serviria o arquivo assim mesmo, e `next("router")`, que só existe dentro de um
Router e é ignorado no app.

⚠️ **O parser é uma varredura só, e quem vem primeiro no texto ganha.** A
primeira versão procurava os blocos `<script>`/`<style>` antes de olhar os
comentários e engoliu 136 KB do `admin.html`: a linha 15 tem um comentário que
**menciona** `<script>` ("bumpe o `?v=N` aqui E no `<script>` lá embaixo"), o
parser tomou aquilo por abertura de bloco e protegeu o documento até o próximo
`</script>`, 2.400 linhas adiante — 135 comentários saíram na entrega como se
nada fosse. Comentário e bloco se aninham nos dois sentidos, então a única
leitura correta é sequencial.

⚠️ **Comentário condicional de IE (`<!--[if`) sobrevive** — é marcação
disfarçada de comentário, e apagá-la mudaria o que a página faz.

⚠️ **Isto vale só para HTML.** `admin.js`, `cliente.js` e os `.css` continuam
sendo servidos com os comentários deles, e também são legíveis no F12. Tirar
exigiria minificação de verdade, que é build — decisão em aberto.

## Cache (3 camadas) — atenção

Bug mais comum do projeto. Resumo: (1) `?v=N` nos assets em `admin.html`;
(2) lista network-first + `CACHE_NAME` no `sw.js`; (3) `Cache-Control:no-cache`
nas HTMLs (`_htmlNoCache`). Detalhes em [`../CLAUDE.md`](../CLAUDE.md). Saída de
emergência: `GET /admin/reset-cache`.

## O manifest é um só, o `start_url` não (31/08/2026)

`GET /manifest.json` deixou de servir o arquivo e passou a **gerá-lo**, com o
`start_url`, o `name` e o `short_name` variando por `?app=`:

| Link no HTML | `start_url` | Onde |
|---|---|---|
| `/manifest.json?app=operador` | `/operador/painel` | `operador.html`, `operador-orcamentos.html` |
| `/manifest.json?app=admin` | `/admin/painel` | `admin.html` |
| `/manifest.json?app=cliente` | `/cliente/painel` | `cliente.html`, `cliente-orcamentos.html` |
| `/manifest.json` (base) | `/login` | `login.html`, `index.html` (landing) |

⚠️ **O problema só aparecia no Android.** O iOS ignora o `start_url` e abre a
PÁGINA que estava aberta na hora de "Adicionar à Tela de Início" — é por isso
que cada HTML carrega as metas `apple-mobile-web-app-*`. No Android o
`start_url` manda, e quem instalava do painel do operador ganhava um ícone que
abre no `/login`, toda vez.

⚠️ **É QUERY, NÃO CAMINHO** (`/manifest-operador.json`): o service worker trata
`/manifest.json` como network-first **por pathname**, e um caminho novo cairia
em cache-first — o manifest ficaria congelado na primeira versão que o
navegador buscasse, que é o bug que aquela regra existe para evitar.

⚠️ **Gerado, não cinco arquivos:** os ícones são oito entradas idênticas em
todos. Copiadas cinco vezes, trocar um ícone vira cinco edições — e a quinta é
a que alguém esquece. `app` desconhecido cai na base.

⚠️ **`Cache-Control: no-cache` na resposta.** O manifest é lido UMA vez, na
instalação, e o que ele disser fica valendo no ícone até alguém reinstalar. Um
manifest velho servido do cache é um atalho errado que ninguém diagnostica
depois.

📋 **Em aberto:** `STATIC_ASSETS` (o precache do SW) tem login e admin, não o
operador — a primeira abertura do app instalado precisa de rede para buscar
`operador.css`/`.js`. Acrescentá-los sem o `?v=N` seria pior: precachearia uma
URL que a página nunca pede.

## Área segura do iOS (`env(safe-area-inset-*)`)

⚠️ **A landing (`index.html`) também é instalável desde 26/08/2026**, mas com
`status-bar-style: **black**`, não `black-translucent` — ela não tem
`viewport-fit=cover` nem usa `env(safe-area-inset-*)`, e o translúcido jogaria o
conteúdo por baixo da barra de status. O manifest e o `apple-mobile-web-app-capable`
entraram lá porque **quem manda no modo app é a página aberta na hora de
"Adicionar à Tela de Início"**: sem eles, quem adicionava a partir do site
ganhava um ícone que abre uma aba comum do Safari. O `start_url` dela continua
`/login` — ver o bloco acima, que passou a variar o `start_url` por superfície
a partir de 31/08. O service worker segue fora da landing.

As cinco HTMLs instaláveis (`admin.html`, `cliente.html`, `login.html`,
`operador.html`, `app/public/index.html`) declaram `apple-mobile-web-app-status-bar-style:
black-translucent`. Isso faz o PWA instalado no iPhone estender a página **por
baixo da barra de status** — e qualquer barra `fixed`/`sticky` em `top: 0`
gruda no topo do viewport, deixando aquela faixa descoberta com o conteúdo
rolando visível atrás.

**A dependência que engana:** `env(safe-area-inset-*)` só devolve valor real se
o `<meta viewport>` tiver **`viewport-fit=cover`**. Sem isso o iOS devolve `0` e
todo o CSS de compensação vira inerte — sem erro, sem aviso.

Regra: **quem é fixo no topo cresce; quem depende dessa altura desconta.**

| Superfície | Quem cresce | Quem desconta |
|---|---|---|
| Painel do cliente | `.barra` | `html { scroll-padding-top }`, `.resposta { min-height }` |
| Login | o próprio `body` (não há barra fixa) | — |
| Admin (mobile) | `.mob-topbar`, `.drawer-head` | `.main`, `.layout-cli .main` |
| Painel do operador | `.barra` (60px → 54px no mobile) | `.aviso` (faixa de erro, `bottom`) |
| App do técnico | já tratado em `app/public/app.css` | — |

⚠️ `admin.css` e `login.css` estão no **precache** do `sw.js` (`STATIC_ASSETS`):
mexer neles exige bump do `CACHE_NAME`, senão o PWA instalado segue servindo a
folha antiga. Ver a seção de cache acima.

⚠️ **Nada disto foi verificado em iPhone** — não há aparelho iOS neste
ambiente. Em tela sem entalhe `env()` vale 0 e o resultado é idêntico ao de
antes, o que foi conferido no desktop.

Ver também: [`banco-de-dados.md`](banco-de-dados.md), [`api.md`](api.md),
[`modulos/`](modulos/README.md) (fluxos de negócio), [`changelog.md`](changelog.md).
