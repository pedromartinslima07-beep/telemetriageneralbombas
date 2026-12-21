---
tags:
  - projeto
  - contexto/estado
aliases:
  - Estado Atual
---
# Estado Atual — Arquitetura, Módulos e Funcionalidades Prontas

## Arquitetura atual

```
ESP32 (sonda 4-20mA + SCT-013)
   │  HTTPS POST /telemetria  (X-Device-Key)
   ▼
┌─────────────────────────── Express (src/app.js) ───────────────────────────┐
│  Middleware: helmet (CSP p/ Leaflet+CEP) · compression · cors(env) ·        │
│              express.json(8mb p/ fotos base64) · cookieParser ·             │
│              static /static, /app, /uploads · _htmlNoCache nas HTMLs        │
│                                                                              │
│  Routers (19): auth · telemetria · alertas · condominios · reservatorios ·  │
│   cliente · relatorio · relatorios · admin · leituras · status · jobs ·     │
│   whatsapp · chamados · tecnicos · tecnicos-localizacao · ordens-servico ·  │
│   planos-manutencao · contratos                                              │
│                                                                              │
│  Services: alertas · email · ia · evolution(Meta API) · config ·            │
│   chamado-historico · chamado-mensagens · orcamento-pdf · os-pdf            │
│                                                                              │
│  Controllers: whatsapp.controller (webhook → background → IA)               │
│                                                                              │
│  Jobs (setTimeout recursivo, lêem config dinâmica a cada tick):             │
│   offline · planos-manutencao · gps-cleanup · leituras-cleanup ·            │
│   alertas-cleanup · conversas-cleanup · conversas-timeout                    │
│                                                                              │
│  Extras embutidos no app.js: proxy de tiles /tiles/:z/:x/:y.png (cache em   │
│   memória + dedupe inflight) · página /admin/reset-cache (limpa PWA) ·      │
│   handlers finais de 404 e de erro respondendo JSON (413/400 do body-parser)│
└──────────────────────────────────┬───────────────────────────────────────┘
                                    ▼
                              PostgreSQL (multi-tenant por condominio_id)
```

- **Bootstrap:** `server.js` carrega `.env` (só em dev) e sobe `app`. Graceful
  shutdown em SIGTERM/SIGINT fecha o pool `pg`.
- **Multi-tenancy:** `condominios` → `reservatorios` → `leituras` → `alertas`;
  isolamento aplicado por middleware (`authRequired` + guards por role).
- **Pipeline de telemetria** (`POST /telemetria`): valida device → auth por
  `X-Device-Key` → query única com `LEFT JOIN LATERAL` → conversão ADC→% por
  calibração → decisão da bomba por `limiar_bomba` → **write threshold** (só
  grava se Δ% ≥ threshold ou passou heartbeat) → CTE única (insert leitura +
  update last_seen + auto-resolve offline) → geração/resolução de alertas →
  nível baixo/muito baixo **novo** também abre chamado automático via
  `abrirChamadoAuto` (categoria `nivel_baixo`, P3/P2, dedup por
  condomínio+categoria — ver [chamados-sla.md](../docs/modulos/chamados-sla.md)).
- **Alertas de nível são estado, não histórico:** rodam em toda request (mesmo
  nas que o threshold não gravou), o nível vigente sai dos **alertas abertos**
  do device — nunca da última leitura gravada — e sair de faixa exige histerese
  de 5 pontos (`TELEMETRIA_HISTERESE_PCT`). Na página de Alertas o alerta de
  telemetria e o chamado `[AUTO]` do mesmo evento aparecem **como um item só**.
  Ver [telemetria.md](../docs/modulos/telemetria.md).

## Módulos existentes (por router)

| Módulo | Responsabilidade |
|---|---|
| **auth** | Login identifier-first: e-mail → `/auth/metodo` diz o campo seguinte (senha da equipe ou código do cliente) → OTP → JWT + trusted device cookie |
| **telemetria** | Ingestão de leituras dos ESP32 |
| **condominios / reservatorios** | CRUD + calibração + limiar + lat/lng/CEP/CNPJ/nome_fantasia · consulta de CNPJ server-side com fallback (`GET /condominios/cnpj/:cnpj`: BrasilAPI → OpenCNPJ → CNPJ.ws) |
| **cliente** | Status e histórico do próprio condomínio |
| **alertas** | Página unificada telemetria+chamados, comentários, análise IA |
| **whatsapp** | Webhook Meta, conversas, central de atendimento, curadoria IA (contatos WhatsApp removidos da UI até módulo ser ativado) |
| **chamados** | Ciclo do chamado, P1–P4, SLA, recorrência, a-caminho/chegou |
| **tecnicos / tecnicos-localizacao** | Cadastro técnicos + GPS + ETA. A **janela de expediente** (`gps.expediente_*`, default 8–18, fuso `America/Sao_Paulo`) é aplicada **no backend**: fora dela o POST não grava e o GET devolve `[]`. App e serviço Java também a aplicam, mas só o backend é fonte da verdade — ver [app-mobile.md](../docs/modulos/app-mobile.md) |
| **ordens-servico** | O.S. digital (fotos, assinatura, orçamento) + PDF. Fotos persistidas em `os_fotos.dados_base64` (banco), servidas via `GET /ordens-servico/:osId/fotos/:fotoId/imagem` — não dependem mais de disco efêmero. ⚠️ **A assinatura vem em duas chamadas:** `GET /:id` traz só `tem_assinatura`; a imagem (~120KB) sai por `GET /:id/assinatura`. Ler `assinatura_b64` do detalhe dá `undefined` — foi o que fez o admin mostrar "Não assinada." em O.S. assinada até 02/09/2026. ⚠️ **Preenchido não é assinado** (05/10/2026): "tem assinatura" é ter **tinta** no PNG (`assinaturaTemTinta`, corte 0,3% / 15%) — o `/finalizar` e o envio por e-mail recusam quadro vazio, o `PATCH` o grava como NULL. O escritório pode **pedir nova assinatura** de O.S. finalizada (088) e o técnico a recolhe pelo app; o PDF imprime "colhida em …, após o atendimento" |
| **planos-manutencao** | Planos preventivos recorrentes |
| **contratos** | Contratos por condomínio. Assinatura eletrônica própria por link de e-mail (sem ZapSign/D4Sign — ver `decisions.md`): exige código de 6 dígitos antes de assinar (2FA equivalente ao login) e grava um protocolo (hash SHA-256 auditável) impresso no PDF junto com IP e data/hora |
| **orçamentos** | Sistema unificado (tabela `orcamentos` + `orcamento_linhas`); `tipo` (060) ramifica o PDF avulso entre tabela de peças (padrão) e layout descritivo por cláusulas para limpeza de reservatório/dedetização/combo, mesmo timbrado. Item sem `valor_unitario` some da coluna de valor no PDF em vez de virar "R$ 0,00"; `orcamentos.valor` serve de override manual do total (062) e, quando preenchido, **remove do PDF as colunas Valor Unit./Total por item** — só o box VALOR TOTAL aparece. Garantia vazia imprime o padrão de 12 meses; **sem garantia** é o texto literal `Sem garantia` gravado pela caixa do editor como marca — com ela a garantia some do PDF e do painel do cliente (05/10/2026) |
| **relatorio / relatorios** | PDF de telemetria (Puppeteer) pro cliente/app; painel ao vivo (chamados em risco + workload) e exportação CSV de chamados/alertas/telemetria pro admin |
| **equipamentos** | Identidade permanente de bomba/motor/painel + etiqueta QR (migration 070). Guard próprio `equipeInterna` (inclui **técnico**, que não passa em `adminOnly`). Ficha em `/e/:codigo`, folha A4 de etiquetas via Puppeteer + `qrcode`. Fluxo em [equipamentos.md](../docs/modulos/equipamentos.md) |
| **admin** | Usuários, status agregado, histórico, geocode, configurações |
| **status / leituras / jobs** | Endpoints auxiliares e disparo manual de jobs |
| **leads** | Contatos da landing pública. `POST /leads` é público (rate limit + honeypot `site` + truncagem); leitura e funil exigem `gestaoOnly`. Fluxo em [landing-publica.md](../docs/modulos/landing-publica.md) |

### 🟡 Vários números de WhatsApp e coexistência (25/11/2026, branch `feature/whatsapp-coexistencia`, NÃO no ar)

Migration 108 (`whatsapp_contas`, `conversas_whatsapp.phone_number_id` /
`ia_pausada_ate`, `mensagens_whatsapp.origem`) — aplicada em **teste** (25/11) e em
**produção** (26/11, antes do merge; o código no ar não lê as colunas novas).
Conversa amarrada ao número da empresa; token por número cifrado
(`WHATSAPP_TOKENS_CHAVE`); eco do celular cala a IA; conectar/desconectar em
`/whatsapp/contas` (admin master); ronda `whatsapp-sync.job.js`; Graph v27.0.
Tela "Números do WhatsApp" (Configurações › Integrações, só painel novo) feita
em 03/12/2026; `config_id` `1608098127750200`. `WHATSAPP_CADASTRO_CONFIG` no
Railway e domínio do SDK na Meta em 03/12; merge na main em 03/12. Falta a
conexão do número em coexistência. Ver
[WhatsApp e IA](../docs/modulos/whatsapp-ia.md#vários-números-e-coexistência-25112026).

### 🟡 Nota sem orçamento em uma página só (17/12/2026, sem migration, no ar em `b3297d5`)

A "Nova nota" mostra, antes de salvar, o serviço (código) da NFS-e no papel,
os cartões Impostos, Cobrança e Envio e o Espelho; nada grava até "Salvar
rascunho" ou "Emitir". Rotas novas `POST /admin/notas/nova/previa` e
`/nova/impostos` (não gravam). A nota salva ganhou o mesmo desenho (serviço no
papel). Testado pelas rotas (22/22) e na tela local (NFS-e salva com serviço,
ISS retido, 2 parcelas e e-mail; DANFE com peça do catálogo). Falta a primeira
nota real feita por ela. Ver
[Nota fiscal](../docs/modulos/nota-fiscal.md#uma-página-só-com-código-impostos-e-prévia-17122026).

### 🟡 NFS-e com o serviço certo: limpeza 7.10 (16/12/2026, sem migration, no ar em `e8ea406`)

A NFS-e saía sempre 14.01, até para lavagem de caixa d'água. Agora a página da
nota escolhe o serviço (conserto 14.01 · limpeza 7.10/071002 · dedetização
7.13/071301), com sugestão pelo orçamento, e marca ISS retido; o orçamento do
tipo limpeza/dedetização deixou de ser bloqueado. Testado pelas rotas (12/12) e
na tela local. Falta: conferir o código com o contador e acompanhar a primeira
nota 7.10 emitida. Ver
[Nota fiscal](../docs/modulos/nota-fiscal.md#o-serviço-da-nfs-e-conserto-limpeza-ou-dedetização-16122026).

### 🟡 Preventiva não é prioridade (15/12/2026, sem migration, local)

A preventiva perdeu o SLA do P4 (o TTR contado da abertura pintou 59 prédios de
vermelho em 14/12) e mostra o selo "Preventiva" no lugar de "P4". O banco segue
gravando P4; o corte é pela origem, no JOIN do `sla_definicoes`. Ver
[Chamados e SLA](../docs/modulos/chamados-sla.md#sla-e-métricas).

### 🟡 Avisos de cobrança: selo "pago", nota e boleto (15/12/2026, sem migration, local)

Aviso enviado cujo título foi quitado depois ganha o selo **pago** (antes
seguia "enviado"); o painel do aviso abre a nota (PDF), a NFS-e do contrato e o
boleto — depois de pago, o boleto sai pela parcela da nota (`nota_boletos`).
Testado na tela local com dado simulado: o banco de teste não tem aviso
enviado e pago. Ver [Avisos de cobrança](../docs/modulos/cobranca-avisos.md#a-fila-e-o-envio).

O link da nota no e-mail de cobrança também foi consertado: atalho do PDF do
Omie (24 h) gravado em nota anterior a 03/12 vira o portal na hora do envio;
sem portal, sai sem link.

### 🟡 Hoje com mapa, linha do dia e semana (10/12/2026, sem migration, no ar em `e119da2`)

A Hoje do admin virou três faixas: **O dia no mapa** (prédios da fila com o
pino Gota, visitas de hoje com o horário, técnicos pelo GPS; passar o mouse
num técnico desenha o caminho do dia) ao lado de **Precisa de você**;
**Equipe hoje** como linha do tempo por técnico, com a linha do agora; e
**Próximos dias**, a agenda de hoje a +6 dias. Arquivo novo
`public/admin-hoje.js`; `GET /agenda` passou a ser pedido para a semana. Ver
[`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md#hoje-com-mapa-linha-do-dia-e-semana-10122026).

### ⚠️ Chamado com O.S. aberta não se fecha (04/12/2026, sem migration)

`PATCH /chamados/:id` responde 409 ao fechar chamado com O.S. não finalizada —
fechar por cima travava a O.S. no app. O.S. já presa: Reabrir o chamado e o
técnico toca "Iniciar atendimento". Ver
[Chamados e SLA](../docs/modulos/chamados-sla.md#ciclo-de-vida).

### WhatsApp mais rápido e Conversas sem piscar (03/12/2026, sem migration)

Clique no menu responde na hora, "oi"/número em até 2 s, "digitando…" enquanto
a IA pensa; fila de Conversas a cada 5 s, abre em "Todas", Assumir sem
confirmação, conversa aberta não some da fila, recarga sem "Carregando…". Ver
[WhatsApp e IA](../docs/modulos/whatsapp-ia.md#respostas-mais-rápidas-e-painel-sem-piscar-03122026).

### Atendimento: fila de Conversas do WhatsApp visível de novo (03/12/2026, sem migration, só painel novo)

A troca "Chamados | Conversas" dependia do item `whatsapp` do menu antigo, que
é escondido de propósito; agora depende só do perfil (operador não vê). Ver
[Changelog](../docs/changelog.md).

### ⚠️ WhatsApp: dados do condomínio, envio conferido, fila e escalação (03/12/2026, migration 118 em produção, no ar)

A IA não entrega dado de prédio sem vínculo confirmado (vincular pela IA só
anota "disse ser do X"; a central confirma; o número que está na ficha do
condomínio já entra confirmado); toda saída grava se a Meta
aceitou, e o chat mostra enviada/entregue/lida/não enviada e "pelo celular";
mensagens seguidas recebem uma resposta; escalação manda e-mail e não é mais
fechada em 8 h. ✅ 118 em teste e em produção (03/12). Ver
[whatsapp-ia.md](../docs/modulos/whatsapp-ia.md#dados-do-condomínio-envio-conferido-fila-e-escalação-03122026-migration-118).

### ⚠️ Bot do WhatsApp: escalação, repetida e central (03/12/2026, sem migration, no ar em c05ebb1)

A despedida da escalação chega ao cliente; depois de escalar, a mensagem entra
na mesma conversa (não abre outra com a IA do zero); reenvio da Meta não
responde duas vezes; responder/devolver à IA limpam escalação e pausa;
resumir/sugerir leem as 40 últimas; exportação das conversas avaliadas volta a
responder. Teste `whatsapp-escalacao` 19/19. Ver
[whatsapp-ia.md](../docs/modulos/whatsapp-ia.md#escalação-mensagem-repetida-e-central-03122026).

### ⚠️ Menu fixo no cliente e no operador (01/12/2026, sem migration, só front)

A barra do topo deixou de mudar a cada clique: mesmos itens, mesma ordem e a
tela atual sublinhada (`aria-current`) no painel e nos orçamentos do cliente
(que ganharam nome e Sair) e nas quatro telas do operador (Turno · Aprovados ·
Preventivas · Agenda · Ajuda + "Novo chamado" fixo, que fora do Turno abre o
formulário via `?novo=1`). Celular do operador agora em duas linhas até 520px.
Ver [painel-cliente.md](../docs/modulos/painel-cliente.md#menu-fixo-a-mesma-barra-no-painel-e-nos-orçamentos-01122026)
e [painel-operador.md](../docs/modulos/painel-operador.md#menu-fixo-nas-quatro-telas-01122026).

### ⚠️ "Atualizar catálogo" na busca de peça (01/12/2026, sem migration)

A lista de sugestões do orçamento tem "Não achou? … Atualizar catálogo" no
fim (a cópia do Omie só se renova sozinha em 24 h) e passou a caber na janela.
Ver [pecas-no-orcamento.md](../docs/modulos/pecas-no-orcamento.md#peça-cadastrada-hoje-no-omie-atualizar-catálogo-na-busca-01122026).

### ⚠️ PDF da DANFE pedido no clique (03/12/2026, sem migration)

O `cPdf` do Omie vence em 24 h; os botões de PDF da nota passam por
`GET …/nota/link`, que pede um novo a cada clique, e `nota_url` da NF-e guarda
o portal. Ver [nota-fiscal.md](../docs/modulos/nota-fiscal.md#depois-do-faturamento).

### ⚠️ Hora da nota = hora do Omie (01/12/2026, sem migration)

`nota_emitida_em` passa a ser a emissão no Omie (NFS-e `dDtFat`/`cHrFat`,
DANFE `dEmi`/`hEmi`), não a hora do Atualizar; produção corrigida (a DANFE 808
mostrava 20 h de atraso). Ver
[nota-fiscal.md](../docs/modulos/nota-fiscal.md#depois-do-faturamento).

### ⚠️ Webhook do WhatsApp assinado (24/11/2026, no ar em cbb0b8b; `WHATSAPP_APP_SECRET` no serviço web — teste da Meta 200, POST sem/falsa assinatura 403)

`POST /whatsapp/webhook` só processa com `X-Hub-Signature-256` válida
(`WHATSAPP_APP_SECRET`); sem a variável, recusa tudo com 403. Na Meta: WABA
General Bombas e número +55 11 92209-3834 em análise, usuário do sistema
`telemetria-servidor` com token sem expiração, webhook salvo com `messages`
assinado. Ver [meta-tech-provider.md](../docs/modulos/meta-tech-provider.md).

### ⚠️ Extravasamento pelo nível (24/11/2026, migration 106, no ar)

Novo alerta `extravasamento`: nível no ladrão por 10 min, ou no ladrão com a
bomba ligada por 3 min. Abre chamado `[AUTO]` de `vazamento`. Só funciona no
reservatório com "Altura do ladrão" cadastrada (modal do admin novo). Ver
[telemetria.md](../docs/modulos/telemetria.md#extravasamento).

### ⚠️ Bot sem silêncio, aviso fora das 24h, telas antigas (24/11/2026, no ar)

IA com tempo-limite, teto de voltas e "pode repetir?" na falha; aviso de
sensor mudo fora das 24h por `WHATSAPP_TEMPLATE_SENSOR`; Início, Carteira e
ficha do condomínio pela `_situacaoAgua`. Ver
[whatsapp-ia.md](../docs/modulos/whatsapp-ia.md).

### ⚠️ Bot do WhatsApp: confirmação e contexto (24/11/2026, no ar)

"Sim" sozinho confirma, "não, pode deixar" recusa (`whatsapp-aceite.service.js`),
o contexto do condomínio chega à IA e o histórico são as 20 últimas mensagens.
Ver [whatsapp-ia.md](../docs/modulos/whatsapp-ia.md).

### ⚠️ Telemetria na tela: situação pelo alerta (24/11/2026, no ar)

Gráfico do Monitoramento voltou a desenhar (`series`); a situação no admin e
no cliente é o pior entre número e alerta aberto, e o extravasamento aparece.
Faixas em `LIMIARES_NIVEL` (`src/config.js`). Ver
[telemetria.md](../docs/modulos/telemetria.md#faixas-e-situação-na-tela-24112026).

### 🟢 Agenda: concluir, "só esta" e a agenda do turno (27/11/2026, migration 111)

No ar desde 27/11 (`a7e2fbe`); 111 ✅ em produção. Todo item da agenda tem círculo de feito (a O.S.
fechada no dia marca a visita sozinha); o que passou sem ser feito é atrasado
(reunião não); clicar abre um cartão; mexer em série pergunta "só esta / esta e
as próximas / todas" (exceções em `compromisso_ocorrencias`). O **operador**
tem a agenda em `/operador/painel/agenda`, só com visitas de chamado e
retornos de O.S. (a rota `/agenda` filtra). Ver
[agenda.md](../docs/modulos/agenda.md#concluir-e-mexer-numa-vez-só-27112026-migration-111).

### 🟡 Preventivas: mês futuro sem a devolução do mês corrente (30/11/2026)

Olhando dezembro, a preventiva devolvida em novembro aparecia como "Devolvida".
O chamado aberto e a devolução agora só entram quando o mês olhado é o corrente
ou um passado, na tela do operador e na lista do admin. Sem migration; falta
push. Ver
[painel-operador.md](../docs/modulos/painel-operador.md#a-devolução-no-selo-e-na-linha).

### 🟢 Orçamentos solicitados na tela do operador (30/11/2026, migration 116)

Aba **Solicitados** em `/operador/painel/orcamentos`: o operador pede orçamento
ao escritório (rascunho `origem = 'operador'`) e responde os pedidos de técnico
que o admin mandou para aprofundar (resposta à parte do texto do técnico). No
admin, "Mandar ao operador para aprofundar" no painel do pedido. Número na barra
do Turno. 116 ✅ teste e produção (30/11/2026). Desde 09/12/2026 o pedido do
operador ainda em rascunho aparece no admin como **Pedido do operador** (fora
de Rascunhos), com a visão **Via operador** na lista de Orçamentos. E o admin
pode **devolver** o pedido ao operador pedindo mais informação (migration 122,
09/12/2026; ✅ teste e produção, pelo console do Railway); e o operador pode
**acrescentar informação** ao pedido dele por conta própria enquanto é
rascunho, sem esperar a devolução (09/12/2026, sem migration). O pedido
original fica em `orcamentos.pedido_texto` (migration 123, 09/12/2026), que
ninguém edita, e aparece sempre na lateral da página do orçamento como o do
técnico — reescrever a constatação apagava o pedido. Ver
[painel-operador.md](../docs/modulos/painel-operador.md#solicitados-a-segunda-aba-de-orçamentos-30112026-migration-116).

### 🟡 App do técnico: sessão de 1 ano e repetição da 1ª falha de rede (30/11/2026)

Token de técnico vale 365 dias (servidor, já vale para o APK instalado); o
`authRequired` derruba técnico apagado em até 1 min. O "Failed to fetch" da
primeira requisição (aba Mês, login) ganhou uma segunda tentativa no `api()`
do app (só GET e login) — no **APK 1.3**, gerado 30/11, falta instalar — e `keepAliveTimeout` de 75 s no
`server.js`. Ver
[app-mobile.md](../docs/modulos/app-mobile.md#failed-to-fetch-na-primeira-vez-e-o-login-de-7-dias-30112026).

### 🟢 Devolver a O.S. ao técnico para corrigir (30/11/2026, migration 115)

Na ficha da O.S. finalizada, "Devolver ao técnico para corrigir" com motivo; o
chamado volta para Hoje no app com "Corrigir a O.S." e ele reescreve só as
observações. Envio ao cliente travado enquanto aberta. No ar 30/11; 115 ✅ em
produção; app só com APK novo (ou `/app/` na web). Ver
[ordens-servico.md](../docs/modulos/ordens-servico.md#devolver-ao-técnico-para-corrigir-migration-115).

### 🟢 O operador não fica no admin (30/11/2026)

Operador que abre `/admin/painel` (favorito antigo, ícone velho, link do e-mail
de orçamento) volta para o Turno, ou para Aprovados com `?orcamento=`. O desvio
está em `public/painel-escolha.js`. Ver
[painel-operador.md](../docs/modulos/painel-operador.md#o-operador-não-fica-no-admin-30112026).

### ⚠️ Agenda: editar e apagar pelo quadro (23/11/2026)

O menu do Quadro agora tem "Apagar"/"Apagar a série" para todo compromisso, e
o formulário de edição abre na hora (não espera a lista da equipe). Em
produção há o compromisso mensal "Emitir as cobranças das preventivas" no dia
1. Ver [agenda.md](../docs/modulos/agenda.md).

### ⚠️ O escritório e o turno conversam pelo chamado (20/11/2026, migration 098)

Duas marcas em `chamados`: "Pedido do escritório" (admin → turno, selo; não
reordena a fila) e "Precisa do escritório" (turno → Hoje do admin, até
"Pedido atendido"). O `GET /operador/fila` traz também `agenda_hoje`. Ver
[painel-operador.md](../docs/modulos/painel-operador.md#o-escritório-e-o-turno-20112026-migration-098).

### ⚠️ Dois painéis do admin no mesmo endereço (20/11/2026, branch sem deploy)

`/admin/painel` entrega o painel novo só aos e-mails da `PAINEL_NOVO`; os
outros recebem `public/legado/admin.html` (o admin da `main` em `288abad`).
Quem escolhe é o cookie assinado `gb_painel`, gravado pelo `GET /auth/painel`.
O lote do faturamento e a emissão de nota exigem login liberado
(`painelNovoOnly`). Conserto no painel antigo vai na cópia. Ver
[painel-novo.md](../docs/modulos/painel-novo.md).

### ⚠️ Ficha do condomínio e endereço por tela (18/11/2026, branch sem deploy)

**Lista de Condomínios** (mesma branch, 19/11/2026): frase no lugar dos
cartões, colunas Água, Chamados e Contrato, e a linha abre a ficha (o painel
ao lado ficou oculto; Inativar/Reativar foi para o cabeçalho da ficha).

**Páginas de documento** (mesma branch, 19/11/2026): O.S. (`#/os/<id>`),
orçamento (`#/orcamentos/<id>`), contrato (`#/contratos/<id>`) e chamado
(`#/chamados/<id>`) têm endereço, Voltar e linha do tempo. A lista de
Chamados continua com o painel ao lado; a página do chamado abre pelo "Abrir
página ↗" e por quem chega de fora da lista.

**Listas no molde da O.S.** (mesma branch): O.S. é página própria; Chamados
mantém o painel ao lado; **Orçamentos deixou de agrupar por prédio** e é uma
tabela da carteira nas duas abas; Contratos tem 5 colunas. O **orçamento é página própria** em
`#/orcamentos/<id>` (o `#avModal` é movido para a seção `orcamento-detalhe`),
com linha do tempo e Voltar. Preventivas, Equipamentos e Notas fiscais
seguiram o mesmo molde; na tela, "Planos" virou **"Manutenção preventiva"**
(o código continua `planos`). Os cartões de
números dessas telas viraram uma frase com atalho para a aba que pede ação.
Ver [`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md).

**Redesenho estrutural, etapa 1 (19/11/2026, mesma branch):** o menu lateral
é um elemento novo (`admin-nav.js`, 11 itens + menu do usuário, recolhe pelo
ícone do topo, gaveta no celular), a busca é o Ctrl+K (`admin-busca.js`) e o
Início virou **Hoje** (fila única do que pede ação, equipe do dia, o que
aconteceu nos últimos 7 dias). Desde 27/11 a fila tem uma linha por problema
(a água por prédio, com o chamado [AUTO] dentro), os grupos são Agora · Para
resolver · Parado há mais de 30 dias · Nos próximos dias, e a tela só é
redesenhada quando o conteúdo muda. O aside antigo continua escondido e é a fonte de perfil e badges.
**Limpeza (20/11):** os layouts antigos que as seis telas do molde guardavam
escondidos no HTML saíram (Condomínios, O.S., Orçamentos, Preventivas,
Equipamentos, Colaboradores), com as funções e o CSS que só serviam a eles; as
funções de desenho (`_osRenderTabela`, `_avRenderTudo`, `_pmRenderTudo`…)
são ganchos vazios que o molde embrulha. Só a nav antiga continua escondida.
**Omie, fase 1 (20/11):** a tela Contratos tem no topo os contratos do Omie
(`admin-omie-contratos.js`), ligados ao prédio pelo CNPJ do cliente (copiado
pelo job do faturamento, migration 096) ou à mão; aparecem também na lista de
Condomínios e na página do prédio. Plano das outras fases em
[`../docs/modulos/omie-integracao.md`](../docs/modulos/omie-integracao.md).
**Omie, fase 2 (20/11):** o painel do faturamento do mês é o lote
(`admin-faturamento-lote.js`): o sistema prepara, o Pedro confere e confirma,
e só então o Omie fatura (`FaturarContrato`); migration 097. **Primeiro lote
real em 02/12/2026:** 78 contratos, R$ 58.175,16, todos faturados; a nota volta
ao item pelo contrato e mês (a OS devolvida pelo `FaturarContrato` não é a da
nota — corrigido no mesmo dia). O número da nota também passou a ser
atualizado na cópia (vinha vazio da prefeitura e não mudava mais; 68 itens
presos em "aguardando a prefeitura").
**Aprovado "cobrado pelo Omie" (02/12, migration 117 em prod):** o aprovado
cobrado à mão no Omie sai da fila de sem nota ("Já cobrado" no Financeiro,
desfazer na ficha). Os 48 de antes de 24/11 marcados em lote. Ver
[nota-fiscal.md](../docs/modulos/nota-fiscal.md).
**Contrato ligado à preventiva (27/11, ✅ no ar):** cada contrato do Omie
sabe qual preventiva paga (automático pelo prédio ou escolha em Contratos,
migration 109). O lote avisa nota em dobro, contrato sem preventiva, prédio com
duas preventivas sem escolha e contrato sem prédio, sem tirar ninguém do lote;
lista as preventivas sem contrato e baixa a lista do mês em CSV (no lugar da
planilha "NF PREV"). A preventiva tem o que a visita cobre (12 sistemas,
migration 110), no admin, no operador e no roteiro do app. 109 e 110 em
produção. Ver [omie-integracao.md](../docs/modulos/omie-integracao.md).
**Omie, fase 3 — cobrança (23/11):** Financeiro → "Em atraso" (só o admin,
`admin-cobranca.js`): os títulos vencidos **das notas que o sistema emitiu**
(orçamento por OS/pedido, contrato pelo lote), copiados de hora em hora com a
sincronização do Omie, com telefone do cliente, boleto e "Marcar como pago"
só no sistema; o total entra no "Pede ação". Migration 099 (✅ produção,
23/11/2026).
**Guias de tributos (23/11):** Financeiro → "Guias" (só o admin, só o painel
novo, `admin-guias.js`): o PDF da guia que o contador publica no Onvio é lido
(`guia-leitura.service.js`: código de barras com DV, valor do código,
vencimento e tipo do texto), conferido e lançado no contas a pagar do Omie
com o PDF anexado (`guias.service.js`, travas contra conta em dobro,
`OMIE_EMISSAO=1`). Migration 100 (✅ produção, 23/11/2026). Ver
[`../docs/modulos/guias-tributos.md`](../docs/modulos/guias-tributos.md).
**Limpeza de reservatório com robô (26/11, no ar):** o orçamento de
limpeza de reservatório (sozinho ou com dedetização) ganhou "Método da
limpeza" — Manual ou Robô aspirador — e o PDF sai com as cláusulas de cada
um. Migration 108 (✅ produção, 26/11/2026).
**Guias para qualquer conta a pagar (24/11, commitado, sem push):** boleto de
fornecedor, água, luz e telefone entram na mesma tela. O destino no Omie sai de
quem cobra (`emissor_chave`: CNPJ do beneficiário, empresa Febraban ou
agência/conta do boleto). O fornecedor vem da cópia do Omie, a categoria é
sugerida pelo histórico dele, e "usar sempre" grava em `guias_emissores`.
Migration 107 (✅ teste e produção, 24/11/2026).
**Pagamento da guia (30/11):** a guia lançada ganha "Registrar pagamento"
(data, valor pago, conta): o sistema dá a baixa no Omie (`LancarPagamento`),
com a diferença como juros ou desconto, e "Desfazer" cancela a baixa. Já paga
no Omie, só marca. Filtro "Falta pagar". Migration 114. Ver
[o pagamento](../docs/modulos/guias-tributos.md#o-pagamento-30112026).
**E-mail da nota e avisos de cobrança (23/11):** a nota emitida pelo sistema
passa a levar o bloco de e-mail do Omie (os destinatários da nota mais recente
do cliente lá, conferidos no modal); Financeiro → "Avisos" monta a fila do
dia (antes, no dia, 1ª e 2ª cobrança) dos títulos do sistema e manda por
e-mail com o boleto, com aprovação até ligar o automático
(`cobranca-avisos.service.js`, `COBRANCA_EMAIL=1`). Migration 102 (✅
produção, 23/11/2026). Ver [`../docs/modulos/cobranca-avisos.md`](../docs/modulos/cobranca-avisos.md).

**Ficha técnica na NFS-e (24/11):** o item da NFS-e leva o nome da linha e a
ficha técnica, separados por `|` (a quebra de linha das O.S. feitas à mão).
No ar em 24/11; falta ver na primeira NFS-e real. Ver
[nota-fiscal.md](../docs/modulos/nota-fiscal.md).
**Orçamento que vence (23/11):** o enviado que vence sem resposta é arquivado
pelo job `orcamento-vencimento` (`orcamentos.arquivado_em`; o status continua
`enviado`), vai só para a visão "Arquivados" (no "Mais"; fora de "Todos" desde 09/12) e volta com validade nova; lembrete
"podemos seguir?" por e-mail `orcamento.lembrete_dias` (5) antes, para
`enviado_para` (`ORCAMENTO_LEMBRETE_EMAIL=1`), com o PDF do orçamento
anexado desde 27/11 (sem anexo se o PDF falhar; no ar em ae79d81); o arquivado é apagado depois de
`orcamento.apagar_dias` (90 dias; 0 = não apaga) com cópia na lixeira. Migration 103
(✅ produção, 23/11/2026; os 111 vencidos já arquivados). Ver [`../docs/modulos/orcamentos-vencimento.md`](../docs/modulos/orcamentos-vencimento.md).
**Etapa 2:** Monitoramento é uma tela só (`admin-monitoramento.js`):
Telemetria + Mapa + Alertas de telemetria; as telas antigas seguem alcançáveis
por link. **Desde 03/12/2026 em quadros por prédio** (cisterna → bomba → caixa
desenhadas, o prédio com problema aberto com o caso escrito, "Assumir" alerta
— migration 119). Ver [redesenho-admin.md](../docs/modulos/redesenho-admin.md#monitoramento-em-quadros-por-prédio-03122026).
**Etapa 3:** Atendimento é uma caixa de entrada (`admin-atendimento.js`): fila
de chamados e conversas, e o painel do chamado / chat do WhatsApp de sempre,
movidos para a tela nova. Desde 27/11 o chamado no palco tem desenho próprio
(`gbAtChDetalhe`, chamado por `renderChDetalhe` quando o bloco está no palco),
com as mesmas ações e ids; a fila ficou mais calma (chips no "Mais", só o P1
vermelho) e o histórico mostra nomes, não `#id`. A conversa do WhatsApp no
palco segue o mesmo desenho (`gbAtWaCabecalho`, `gbAtWaInfo`).
**Etapa 6 (20/11):** o molde de lista da maquete existe no código
(`admin-lista.js`, `GBLista.criar`) e a lista de **O.S.** já está nele
(`admin-os-lista.js`): chips, busca, Exportar, lote, ordem, paginação e a O.S.
no painel ao lado. **Etapa 7 (20/11):** **Orçamentos** é uma lista só
(`admin-orc-lista.js`), do pedido do técnico ao aprovado, e as rotas de
orçamento são paginadas (`X-Total-Count`).
**Peças no orçamento, fase A (20/11):** a linha de peça nasce ligada ao
produto do Omie ao ser digitada (`admin-orc-pecas.js`), com o preço da última
vez; a busca do catálogo entende bitola. Depende da 090/091 (nota fiscal).
**Fase B (20/11):** a peça da O.S. é "usada" ou "a orçar" (094); as duas vão
para o orçamento (bloco "Peças da O.S.", "Cobrar as peças usadas"), sem a
mesma peça entrar duas vezes, e os PDFs separam as duas. **Fase C, começo
(20/11):** o Hoje lista as O.S. com peça usada sem cobrança ("Cobrar").
**Etapa 8 (20/11):** **Condomínios** no molde de lista (com a coluna
Preventiva) e a **página do prédio em três colunas** no lugar das 10 abas
(cadastro/contrato/equipamentos · histórico com filtro · água/em aberto/acesso),
com a nota livre, o aviso aos síndicos em lote e a tira dos 12 meses da
preventiva (migration 095). **Etapa 9 (20/11):** **Preventivas** no molde
(o mês no cabeçalho, a zona como coluna, a tira dos 12 meses, a preventiva no
painel ao lado). **Etapa 10 (20/11):** **Equipamentos** no molde (a ficha do
QR lida no painel ao lado; o que se faz com a bomba segue na ficha).
**Etapa 11 (20/11):** **Colaboradores** no molde. **Etapa 12 (20/11):**
**Configurações** com o menu à esquerda. Todas as telas do redesenho estão no
código; falta Relatórios (dashboard, a definir) e o teste com o operador.
Ver [`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md).

**Padronização do voltar (26/11/2026):** chamado, O.S., orçamento, nota,
contrato e condomínio voltam pelo mesmo componente (`.pg-voltar`, primeira
linha da página, diz para onde leva: "← Hoje", "← Ed. Bosque Verde"). A
origem fica no `history.state` (`{ pgDe }`). As páginas de chamado e contrato
voltaram a ter caixa: o CSS delas tinha saído por engano na limpeza de 20/11.
Na mesma data: páginas de registro em duas larguras centradas (1180 e 1320),
número sem quebra nas listas, um amarelo só no chamado, "Cancelar" no lugar
do "Voltar" que cancelava (admin e operador) e a mesma caixa para página que
não abre (`_pgVazioHtml`).

**Orçamento e nota com estrutura nova (26/11/2026, maquete aprovada):** o
orçamento tem uma linha por item (abre ao clicar), Enter adiciona, cliente
numa linha no cabeçalho, a ação da vez no topo em vez do seletor de
situação, e **salva sozinho** (sem botão Salvar). A nota mostra a própria
nota na coluna principal, com o que falta marcado, e "Para emitir" no
trilho. Ver a seção "Orçamento e nota: a estrutura nova" em
[`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md).
**Hierarquia (27/11):** a página do orçamento ganhou três níveis de leitura
(cliente, itens e total na frente; histórico e linha do tempo recuados), e a
falta de e-mail para enviar sobe para baixo do total, em âmbar.
Ver a seção "O voltar das páginas de registro" em
[`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md).

O admin ganhou endereço por tela (`#/secao`, `#/condominios/ID/aba`) e uma
**ficha do condomínio** que junta chamados, O.S., orçamentos, notas, contrato,
planos, equipamentos e contatos do prédio, abrindo cada documento no modal que
já existia. Mora em `public/admin-condominio.js`, que roda depois do
`admin.js` e se redesenha por ganchos nas funções de lista dele. Na branch
`feature/admin-condominio`, ainda não em produção. Ver
[`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md).

Na mesma branch (fase 3): o menu virou **9 grupos** com subabas
(`public/admin-nav.js`), montados a partir da nav antiga, que fica escondida
e continua sendo a fonte de perfil, badge e item ativo. A tela de abertura
passou a ser o **Início** (`public/admin-carteira.js`), com o que pede ação
na carteira; há também uma lista geral de **notas fiscais** em Financeiro.
(A lista de notas é o `#nfRoot`, movido entre as seções Notas e Financeiro;
por isso os cliques dela são escutados no próprio `#nfRoot`, nunca na seção.)

Fase 4, na mesma branch: a **área de trabalho é clara** (`#f3f5f9`) com o
menu lateral marinho, e a forma deixou o chanfro do Chapa pela de sistema de
gestão (cartões com borda e canto arredondado, abas de filtro segmentadas,
selos em pílula, rótulos em texto normal). Tudo escopado no `.main`, modais e
gaveta, no fim de `public/admin.css`; o app mobile não muda.

Fase 5: a gaveta do condomínio e o modal antigo de KPIs saíram (a ficha e a
tela WhatsApp cobrem o que faziam), e a ficha esconde do operador as abas que
ele não lê.

### ⚠️ Nota fiscal pelo Omie — NFS-e e DANFE (17–18/11/2026)

O orçamento aprovado vira nota pela ficha, através da API do Omie (addon
contratado). Regra: **uma nota por orçamento**. Só serviço gera NFS-e; com
qualquer peça sai só DANFE, com o serviço embutido no preço das peças. Cada
linha precisa ser confirmada como serviço ou peça (`orcamento_linhas.natureza`,
090), e cada peça precisa do **produto do Omie** escolhido no modal (sugestão
pelo catálogo local + busca + "usado da última vez"; `omie_produto_codigo`,
091). OS e pedido seguem o **molde das notas feitas à mão**. **Emitir exige
`OMIE_EMISSAO=1`**, porque o Omie não tem ambiente de teste. Em dev fica
sempre desligado. ⏳ A 090 e a 091 ainda não estão em produção e nenhuma nota
real foi emitida. Ver
[`../docs/modulos/nota-fiscal.md`](../docs/modulos/nota-fiscal.md).

**Orçamento como documento, com desconto e fotos (23/11/2026, migration 105):**
enviado/aprovado/recusado abre como a folha que o cliente recebe; Editar
abre o formulário. Desconto em % ou R$ (total = soma − desconto, mantido no
banco por gatilho) e fotos (próprias ou da O.S.) no PDF e no painel do
cliente. ✅ 105 em produção e no ar (`8cf1165`, 24/11/2026). Ver
[`../docs/modulos/orcamento-documento.md`](../docs/modulos/orcamento-documento.md).

**A nota tem página própria (23/11/2026, migration 104):** `#/orcamentos/<id>/nota`,
no lugar do modal. Rascunho salvo sozinho (`orcamentos.nota_rascunho`),
impostos simulados no Omie antes de emitir (DANFE; a General é do Simples e
o Omie devolve tudo zerado), espelho da nota, e depois número, PDF, boletos e
histórico. Peça/Serviço e o produto do Omie continuam sendo do orçamento: a
página lista o que falta com atalhos. ✅ 104 em produção (23/11/2026). Ver a
seção "A página da nota" em [`../docs/modulos/nota-fiscal.md`](../docs/modulos/nota-fiscal.md).

**Desde 23/11/2026 (migration 101, em produção):** o modal escolhe o banco
(Bradesco ou Sicredi) e o vencimento também da parcela única, e o boleto de
cada parcela é pedido ao Omie (`GerarBoleto`) quando a nota fica emitida
(`orcamento_boletos`). A remessa do Bradesco **não** é gerada pelo sistema:
continua sendo tirada no Omie.

### ⚠️ Lista de O.S. paginada (13/11/2026)

`GET /ordens-servico` aceita `limit` (até 500) e `offset` e devolve o total em
`X-Total-Count`. O admin carrega todas e pagina só a tabela. Antes havia um
`LIMIT 200` fixo: com 226 O.S., as antigas sumiam da tela. Ver
[`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).

### ⚠️ Nada de atendimento some sem cópia — lixeira (11/11/2026)

Toda linha apagada de O.S., fotos, peças, chamados, histórico, orçamentos,
condomínios, reservatórios, contratos, planos e equipamentos vai para
`registros_apagados` (migration 089, trigger no banco). O hard delete do
condomínio **recusa prédio com O.S. finalizada**: esse prédio é inativado.
Origem: as O.S. 1–13 de produção sumiram por esse caminho, sem rastro. Detalhe
e consulta de recuperação em
[`../docs/banco-de-dados.md`](../docs/banco-de-dados.md), seção "Lixeira".

### ⚠️ Onde chega o "preciso de orçamento" do técnico (02/09/2026)

O app grava `orcamento_necessario` + `orcamento_observacoes` na O.S. Daí a
informação aparece **só no admin**, em quatro lugares: a aba "Solicitados
pelos técnicos" (o destino de verdade), o drawer do condomínio, o detalhe da
O.S. e a ficha do equipamento.

**Não dispara notificação nenhuma** — nem e-mail, nem WhatsApp, nem alerta —,
**não sai no PDF da O.S.**, não chega ao operador (a tela Aprovados só lista
`status = 'aprovado'`) e não chega ao cliente. Se ninguém abrir a aba, o pedido
fica parado sem sinal. O badge da barra lateral hoje conta **solicitado +
rascunho** e é carregado no boot; até 02/09 não contava o pedido novo e só
existia depois de alguém entrar na seção.

Detalhe em [painel-admin.md](../docs/modulos/painel-admin.md).

⚠️ **Existe UM modal de orçamento** (02/09/2026): o de `#avModal`, da aba
"Criar orçamento". A aba "Solicitados pelos técnicos" é lista; o clique abre
aquele modal — e o pedido ainda SOLICITADO ganha a linha em `orcamentos` na
abertura. O segundo modal, que refazia o mesmo documento com menos recursos
(sem envio por e-mail, sem tipo), foi removido: −525 linhas.

⚠️ **Quem tira o pedido da fila é a lixeira da linha** (03/09/2026), não o
"Excluir orçamento" do modal. A linha é a **O.S. com a flag ligada**; aquele
botão apaga o documento e a linha volta como SOLICITADO — e clicar nela de novo
cria outro rascunho. `DELETE /admin/orcamentos/:os_id` desliga a flag e apaga o
orçamento daquela O.S. numa statement só. **O avulso sem `os_id` não é tocado**:
orçamento que o cliente já recebeu não se apaga para limpar fila.

### ⚠️ O que liga um orçamento ao serviço que o executou (03/09/2026)

Duas pernas, e as duas precisam existir: `chamados.orcamento_id` (079) e
`ordens_servico.chamado_id`. **`orcamentos.os_id` NÃO é isso** — é a O.S. de
ORIGEM, aquela em que o técnico pediu o orçamento, e nada a preenche na
conclusão.

Até 03/09 só a rota do painel do operador escrevia a primeira perna, e o
chamado aberto pelo modal do admin — o caminho normal — nascia sem vínculo: o
serviço acontecia e o orçamento seguia em "Aprovados" dizendo "Pode executar".
Hoje `POST /chamados` aceita `orcamento_id`, e a tela de Aprovados percorre as
duas pernas até a O.S. (`exec_os_*`).

⚠️ **Sobra um buraco que nenhum código fecha:** serviço feito sem chamado
apontando o orçamento (esquecimento no modal, ou o técnico já estava no
prédio). Para esses continua valendo o "Já foi feito" manual — mas aí é
exceção, não a regra.

⚠️ **O operador LÊ O.S. desde 03/09/2026, e não escreve.** O RBAC de 27/08
deixava toda O.S. fora do alcance dele, e isso furou quando a placa passou a
nomear a O.S. que executou: ele via o número e tomava 403 ao abrir. A linha em
`osDonoOuAdmin` é o `forWrite` — editar é do técnico que esteve no prédio.

### ⚠️ A prioridade do chamado vem do contrato (03/09/2026)

A cláusula 7 da minuta define enquadramento e prazo de cada P1–P4. Os prazos em
`sla_definicoes` **já conferiam** desde a migration 028 (3h / 48h / 72h /
agendamento); o que não existia era o enquadramento — o texto que diz *quando*
aplicar cada uma — e a tela escrevia os prazos à mão, com um "24-48h" que o
contrato não dá.

Hoje a régua mora em `src/services/prioridade.service.js` (única cópia da lista
de categorias, antes repetida em quatro arquivos) e chega à tela por
`GET /chamados/prioridades`.

⚠️ **A categoria SUGERE e a pessoa decide** — cláusula 7.1.c autoriza a
reclassificação pela triagem. Mexeu na prioridade à mão, a categoria para de
mexer. No painel do cliente ela decide sozinha, o que é anterior.

⚠️ **`sla_definicoes` é GLOBAL.** Os prazos valem para os 86 prédios; se as
minutas antigas divergirem, o sistema promete a régua do Saint Antoine para
todos. Pendência aberta.

⚠️ **Quatro colunas órfãs em `chamados`**, nos DOIS bancos: `triagem_risco_imediato`,
`triagem_redundancia`, `prioridade_piso`, `prioridade_motivo`. Sem migration, sem
código, vazias. Os nomes são os critérios que a cláusula 7 usa para separar P1 de
P2 — parece uma versão disto começada antes e não terminada.

### ⚠️ O chamado tem QUATRO saídas, e duas delas não são a mesma (04/09/2026)

`chamados.status` = `aberto | em_atendimento | fechado | cancelado`
(migration 083). **`cancelado` nasceu porque `fechado` não é neutro:** fechar
grava `fechado_em` e `tempo_resolucao_seg`, marca `primeira_resposta_em` (TTFR)
e entra na taxa de resolução e na média de tempo. Até 04/09 essa era a única
saída do chamado aberto por engano ou duplicado, então cada engano entrava nas
métricas como atendimento cumprido.

- Cancelar exige **motivo** (mín. 5 caracteres, vai em `cancelado_motivo`) e é
  **`GESTAO_ROLES`** — o operador fecha, mas não cancela (403).
- Cancelar chamado **já fechado** é 409: o caminho é reabrir e então cancelar.
- **O cliente vê o motivo**, no painel e no app.

⚠️ **"Em aberto" é o contrário de DUAS coisas agora.** Backend usa
`NOT IN ('fechado','cancelado')`; os fronts têm um helper cada (`_chEmAberto`
no `admin.js`, `chEmAberto` no `app.js`). Escrever `!= 'fechado'` em código
novo é o defeito que a mudança inteira consertou — a fila do técnico, o dedup
de `abrirChamadoAuto` e o guard da IA dependem disso.

Detalhe em [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).

### ⚠️ O chamado de preventiva tem mês (02/10/2026)

`chamados.competencia` (migration 087) é o mês que o chamado paga, e o título o
repete ("Preventiva — outubro/26"). Despacho e "Já foi feita" só mexem no
chamado da competência deles. Na virada do mês, o chamado de mês encerrado que
ninguém começou é **cancelado** como "não realizada" — nunca o que está
`em_atendimento` ou "a caminho". Regra em
[`decisions.md`](decisions.md); mecânica em
[`painel-operador.md`](../docs/modulos/painel-operador.md).

### ⚠️ O técnico devolve o chamado para a fila (11/09/2026)

`POST /chamados/:id/devolver` (`{motivo}`, mín. 5 caracteres), **só o técnico
dono**, válido a caminho ou já em atendimento. Até aqui a única saída do
`em_atendimento` era **finalizar a O.S.** — afirmar que o serviço foi feito —,
então quem não conseguia concluir ficava com o chamado preso até voltar ao
prédio.

- Volta a `aberto`, zera `tecnico_id` e `tecnico_a_caminho_em`; **mantém
  `tecnico_chegou_em` e `primeira_resposta_em`** (o técnico chegou de verdade; o
  SLA de chegada é fato, não estado de tela).
- **Apaga a O.S. rascunho** — `UNIQUE (chamado_id)` travaria o próximo técnico,
  e herdá-la daria a ele a chegada e o GPS de outra pessoa. O.S. **finalizada**
  é 409.
- **O cliente NÃO é avisado** — o oposto do cancelamento, de propósito. O motivo
  fica em `historico_chamados` (`campo_alterado = 'devolvido'`).
- **Sem migration.** Teste: `scripts/testes/devolver-chamado.test.js` (24).

### ⚠️ O PDF da O.S. é cache em disco, e editar a O.S. o apaga (18/09/2026)

`GET /ordens-servico/:id/pdf` serve `uploads/os/<id>/os-<numero>.pdf` e **só
chama o Puppeteer se o arquivo não existir**. Até 18/09 isso significava que
**editar uma O.S. finalizada não mudava o documento**: banco e tela corrigidos,
PDF (e anexo de e-mail) antigos. Apareceu numa O.S. marcada como serviço
**paliativo** com **retorno não necessário** — o cliente recebeu e reclamou.

`invalidarPdfOS(id)` em `src/routes/ordens-servico.routes.js` apaga os `.pdf` da
pasta e zera `pdf_url`; chamam ela `PATCH /:id`, as três rotas de foto e as três
de peça. **Rota nova que grave em O.S. finalizada precisa chamá-la.** O e-mail
já enviado não se corrige: tem que reenviar. Fluxo em
[`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).

### Um atendimento por vez (14/09/2026)

`POST /chamados/:id/a-caminho` e `/iniciar-atendimento` respondem **409**
enquanto o técnico tiver outro chamado com deslocamento em aberto —
`em_atendimento`, **ou** `aberto` com `tecnico_a_caminho_em`. Não havia trava
nenhuma até aqui — dava para aceitar cinco ao mesmo tempo, cada um com sua O.S.
rascunho.

⚠️ **O COMPROMISSO COMEÇA AO SAIR, NÃO AO CHEGAR.** A primeira versão do guard,
no mesmo dia, só olhava `em_atendimento` — e `/a-caminho` não muda o status.
Achado em teste manual do Pedro, que marcou "A caminho" em dois chamados.

⚠️ **SEM EXCEÇÃO PARA O MESMO CONDOMÍNIO** (decisão do Pedro, 14/09). Chamado +
preventiva do mesmo prédio **não** são dois aceites: o técnico marca
`preventiva_mensal` na O.S. do chamado e o sistema credita o plano e fecha o
chamado da preventiva sozinho — caminho que existe desde 04/09
(`darBaixaPorOS`).

⚠️ **E O CHAMADO FECHA MESMO QUANDO NÃO HÁ O QUE CREDITAR** (21/09). Até aqui as
duas coisas andavam juntas, e a baixa tem uma guarda certa: só mexe nas datas
quando o plano **ainda deve o mês**. Como `executarPlano` já empurra
`ultima_em`/`proxima_em` ao **abrir** o chamado do mês, marcar a caixa num prédio
cujo chamado do mês estava aberto desde o dia 4 não fechava nada — e a tela do
operador cobra para sempre, porque `estadoDa` lê chamado aberto antes de
`feita_no_mes`. Quatro prédios em setembro; o que expôs foi a OS-2026-0069 no
CANADIAN VILLAGE. Agora o chamado fecha e as datas ficam quietas.

⚠️ **A régua é física, não administrativa:** finalizar a O.S. exige
`assinatura_b64` e `recebido_nome`, colhidos no local. Enquanto o chamado está
`em_atendimento`, o técnico **está dentro do prédio** — "a caminho de outro" era
um deslocamento que o app gravava e que nunca existiu.

- **Não trava a atribuição** (`PATCH /chamados/:id`): despacho é planejamento; o
  que é um por vez é **aceitar**.
- **Sem exceção para P1**, de propósito: quem precisa largar o atendimento atual
  **devolve** (11/09). Largar deixa rastro; acumular em silêncio não deixava.
- **A idempotência do `iniciar-atendimento` sobrevive** — o guard ignora o
  próprio chamado; o app reenvia em reconexão.
- **No app:** o CTA vira "Termine o atendimento em `<prédio>`", desabilitado,
  lendo a lista em memória (funciona sem sinal). ⚠️ **Exige APK novo.**
- **Sem migration.** Teste: `scripts/testes/um-atendimento-por-vez.test.js` (14).
  Detalhe em [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).

### Iniciar atendimento sem GPS (11/09/2026)

`POST /chamados/:id/iniciar-atendimento` **não exige mais a coordenada**. Ela
era 400 obrigatório desde o começo, para que `em_atendimento` afirmasse presença
física — mas a bomba mora em casa de máquinas e subsolo, e a regra travava
justamente quem estava no lugar certo sem sinal.

- Sem coordenada: `chegada_lat/lng` **NULL**, `chegada_em` gravada do mesmo
  jeito. A ficha da O.S. no admin mostra **"sem GPS"**.
- `lat` sem `lng` continua 400 — payload quebrado não é "sem GPS".
- ⚠️ `tecnico_localizacoes` só é escrita quando há coordenada (colunas NOT
  NULL); sem a guarda, o ROLLBACK desfazia a O.S. recém-criada.
- **Sem migration** (a coluna já era nulável). Teste:
  `scripts/testes/iniciar-atendimento-sem-gps.test.js` (19).
- ⚠️ **Exige APK novo** — o `throw` que travava o técnico é do lado do app, e
  `app.js` vai dentro do pacote (`webDir: "public"`, sem `server.url`).

Detalhe em [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md)
e [`../docs/modulos/app-mobile.md`](../docs/modulos/app-mobile.md); o porquê em
[`decisions.md`](decisions.md).

### ⚠️ Escolher prédio é campo de BUSCA, não `<select>` (02/09/2026)

`public/condo-picker.js` — arquivo **compartilhado** por `admin.html` e
`operador.html`, no molde do `inatividade.js`. Busca em fantasia, razão social,
bairro e cidade, sem acento e sem caixa. Hoje só no "Novo chamado" das duas
telas; os outros seis selects de condomínio do admin seguem nativos e podem
adotá-lo (o campo original vira hidden com o mesmo id — nada de gravação muda).

⚠️ **Tudo o que o componente guarda "no campo" mora no HIDDEN** (corrigido em
03/09/2026). Depois de `montar`, `getElementById(campoId)` devolve o hidden, e
não o elemento original — que perdeu o id. Guardar a marca de "já montado" no
original fazia o admin empilhar um picker por abertura do modal ("está
aparecendo 3 seletores"), porque lá o HTML do modal é fixo e `montar` roda de
novo sobre o mesmo elemento. Quem for adotar o componente nos outros seis
selects cai no mesmo caso.

⚠️ **No admin as regras da lista são `.cbx-lista .cbx-item .cbx-nome`/`.cbx-sub`
de propósito**: o campo mora num `<label class="f">`, e `.f span` é descendente
— ele pintava os dois de rótulo (caixa alta, 700, 11px), deixando nome de porta
e razão social idênticos. Terceira vez desse seletor.

Para olhar sem entrar no painel: **`/dev/_novo-chamado-preview.html`**, que
recorta o `#novoChamadoOverlay` do `/admin/painel` servido na hora, com o
`admin.css` real. ⚠️ O `<script>` de prévia tem de ser externo — helmet com
`script-src 'self'` não executa inline e não avisa.

Teste: `scripts/testes/condo-picker.test.js` (16 checagens). ⚠️ O
`getElementById` do DOM falso **procura pelo id de verdade** — o atalho que
devolvia o original sempre foi o que deixou esse bug passar. E ⚠️ **teste sem
navegador não vê aparência**: o atropelo do `.f span` passou inteiro por ele.

### ⚠️ Qual nome de condomínio cada tela mostra (02/09/2026)

`condominios` guarda **dois** nomes: `nome` é a **razão social** (obrigatória,
a do CNPJ) e `nome_fantasia` é o **nome de exibição** (opcional, migration
044). Em produção **71 dos 86** cadastros têm os dois diferentes.

A regra, valendo em orçamentos desde 02/09: **fantasia na tela e no topo do
PDF, razão social logo abaixo quando difere**, e a busca aceita os dois. A
expressão canônica é `COALESCE(NULLIF(c.nome_fantasia,''), c.nome)` — o
`NULLIF` porque fantasia salvo como string vazia apagaria o nome.

⚠️ **O resto do sistema ainda não segue.** Chamados, O.S., contratos,
relatórios, WhatsApp e alertas leem `c.nome` puro, então mostram a razão
social. Não é decisão, é a migration 044 aplicada pela metade — quem mexer
nessas rotas deveria alinhá-las. Já alinhados: orçamentos (as duas abas), PDF
de orçamento, e-mail de envio, painel do cliente, equipamentos, planos de
manutenção e o select de condomínios.

Detalhe em [painel-admin.md](../docs/modulos/painel-admin.md).

### ⚠️ A página de Alertas do admin só mostra o que é alerta (08/09/2026)

Pedido do Pedro: *"qualquer tipo de chamado está gerando alerta e não está
certo"*. **O defeito não era do backend** — nada no servidor cria linha de
`alertas` a partir de chamado (só `alertas.service.js`, da telemetria). Era a
tela.

⚠️ **A regra já existia e a tabela era o único lugar que não a aplicava.** O
badge do menu, o KPI do dashboard e `_chamadosAlertaAbertos()` filtravam havia
rodadas; `renderAlertas()` passava o `_alUnificar()` cru — que empurra TODO
chamado para dentro — e o `_alAplicarFiltros()` só filtra por aba, tipo, busca e
data. Um P4 agendado virava card de alerta.

⚠️ **O sintoma era composto:** a tela mostrava **mais itens do que o número que
a anunciava** — a mesma contradição "8 aqui e 7 em Alertas" que o `admin.js`
registra como resolvida, e que só tinha sido corrigida no KPI e no badge.

Hoje a pergunta "isto é um alerta?" tem **um dono só**, `_alContaComoAlerta`:
telemetria sempre; chamado se for **P1/P2**, se **estourou o prazo** (a
prioridade não importa aí), se **absorveu telemetria** ou se **nasceu dela**
(`[AUTO]` no título). Travado em
`scripts/testes/alertas-so-o-que-e-alerta.test.js` (17/17), que checa também o
contrato que o bug quebrava: **a lista desenhada e a contada são a mesma**.
⚠️ **`[AUTO]` salva o passado:** `telemetriaAbsorvida` se calcula sobre alertas
**abertos**, então sem ele o chamado que nasceu de telemetria sumiria da aba
"Resolvidos" ao normalizar o nível. O prefixo sobrevive ao fechamento.
⚠️ **Preventiva NUNCA é alerta, e o corte é pela ORIGEM** — mesma decisão de
04/09. São P4 e já cairiam pela prioridade, mas no fim do mês um lote inteiro
estoura prazo junto e voltaria como "crítico" em bloco (69 por mês em setembro).
Detalhe em [telemetria.md](../docs/modulos/telemetria.md).
⚠️ **E desde 14/09 o TTFR nem acende para ela** (`sla_ttfr_estourado` exige
`plano_manutencao_id IS NULL` em `GET /chamados`). O filtro de alertas cortava a
preventiva **depois** que a flag nascia verdadeira, então na tela de **Chamados**
o selo "⚠ SLA" continuava aceso em todo o lote do mês. TTFR mede demanda
reativa; preventiva não tem pedido, tem calendário. O `sla_ttr_risco` **fica**:
"ninguém respondeu" não existe ali, mas "ninguém foi" existe. Travado em
`scripts/testes/ttfr-preventiva.test.js` (8/8, rota de verdade). Detalhe em
[chamados-sla.md](../docs/modulos/chamados-sla.md).

### ⚠️ O painel do operador é a tela de PLANTÃO (02/09/2026)

Três regras que só valem lá, e as três vêm do mesmo fato: a tela fica **aberta**
o turno inteiro, com o mapa em tela cheia.

- **Não desconecta por inatividade** — `<body data-corte="nunca">`, lido pelo
  `inatividade.js`. O carimbo `tg_ultima_atividade` continua sendo gravado (é
  compartilhado com as outras telas); só o corte é dispensado. Vale para o
  `/operador/painel`, não para a tela de Aprovados.
- **Em tela cheia o ciclo de 30s não reescreve o `#tela`** — o nó do mapa mora
  dentro dele, e tirar do documento o elemento em tela cheia encerra a tela
  cheia. O `#tela` é reposto na saída.
- **O clique no pino segue o estado do chamado** — sem técnico abre o despacho,
  com técnico abre o balão. Antes abria o despacho sempre, e reatribuir era um
  clique sem aviso.
- **O operador fecha chamado pela ficha** (10/11/2026) — "Dar como resolvido",
  com confirmação, só para aberto/em atendimento. Reabrir e cancelar ficam no
  admin.

Detalhe e o porquê de cada uma em
[painel-operador.md](../docs/modulos/painel-operador.md).

## Funcionalidades prontas (✅)

**Relatórios — dashboard de gestão (20/11/2026, painel novo)**
- `GET /relatorios/dashboard?periodo=mes|ant|tri|ano` + `public/admin-relatorios.js`:
  seis números contra o período anterior (o período em curso compara com o
  mesmo pedaço do anterior), e os blocos atendimento e prazo, dinheiro (só
  admin), técnicos, prédios e equipamentos. Exportar saiu daqui e mora em cada
  lista; a tela antiga segue no painel de antes. Ver
  [relatorios-dashboard.md](../docs/modulos/relatorios-dashboard.md).

**Telemetria & alertas**
- Ingestão ESP32 com write-threshold e auto-resolve de offline.
- Job offline (alerta após N min sem leitura, idempotente).
- Seção **Telemetria avançada** (5 KPIs, bar chart de níveis, críticos, status
  das bombas, histórico 24h/3d/7d com export PDF).
- Página **/alertas unificada** (telemetria + chamados): KPIs clicáveis, tabela
  unificada, painel lateral com gauge/histórico, ações recomendadas hardcoded,
  **análise IA sob demanda**, comentários.

**Painel admin — sistema "Chapa", registro de operação** (migrado em 20–21/08/2026)
- As 15 telas usam o mesmo sistema visual da landing, do login e do painel do
  cliente: marinho como material, `#fbb329` institucional, chanfro de 45°,
  Archivo + Martian Mono. O "Mission Control" (âmbar `#f0b014`, aurora, vidro)
  **não existe mais** — regras e fronteiras em [`../DESIGN.md`](../DESIGN.md).
- **Placa clara é o que abre por cima** (modal, drawer); o que fica lado a lado
  com o conteúdo é superfície de trabalho e continua marinho.
- **Selo de estado:** preenchido pede ação, de fio em repouso — e só uma
  dimensão preenche por linha (prioridade x status, severidade x status).
- **Paleta de gráfico:** três slots em ordem fixa, com degrau próprio para
  campo escuro e claro. O teto de três é medido, não estilístico.
- ⚠️ O **app do técnico** (`app/public/app.css`) não migrou e mantém
  `--accent: #f0b014` — quarta identidade, dívida conhecida.
- Sidebar colapsável, topbar, mission control grid, feed em tempo real.
- **Ação que grava redesenha a lista, não só o modal** (09/10/2026): polling só
  existe para telemetria (7 s) e atendimento (20 s); nas outras telas, quem não
  redesenha tabela e KPIs depois do `r.ok` deixa a tela velha até um F5. Regra e
  os três casos corrigidos em [painel-admin.md](../docs/modulos/painel-admin.md).
- **A nav da sidebar cabe inteira na tela** (24/08/2026): as faixas de
  `@media (max-height)` foram recalculadas por medição (Puppeteer varrendo
  de 1 em 1px, confirmado no Chrome real). Com os 15 itens visíveis a nav
  não rola acima de 598px de viewport. São **oito degraus de densidade**, e
  a granularidade fina é o ponto: com faixas largas, quem estava em 889px
  levava o aperto calculado para 801px e sobravam ~139px de vão morto no pé
  da lista. Os rótulos de seção são texto (8.8px mono) em todas as faixas
  menos a mais apertada (614–700px, notebook com barra de tarefas), onde
  viram filete de 1px. Ver [decisions.md](decisions.md).
- **Mapa interativo Leaflet** (tiles Esri World Topo Map + filtro CSS que
  inverte para dark): pinos por status, painel lateral com tabs, KPIs, donuts,
  classificação por zona de SP (lê `condominios.zona`; a regra mora só em
  `src/services/zona.service.js`; desde 01/10/2026 a ordem é cidade → CEP
  02/03/04/08 → bairro → bairro de referência mais próximo). O basemap é claro; o escuro é feito em
  `.map-tiles-dark` — um basemap já escuro passando por ali volta a clarear.
  ⚠️ **Não voltar para `tile.openstreetmap.org`** — o OSM bloqueou o app em
  11/09/2026 (403 "App is not following the tile usage policy" em toda tile). O
  Carto, tentado no mesmo dia, carimba "API KEY REQUIRED" sem chave. Teto de
  zoom 19, e a CSP (`img-src`) tem de listar o provedor. Ver
  [../docs/modulos/mapa-geocoding.md](../docs/modulos/mapa-geocoding.md).
- Cadastro de coordenadas com **geocoding híbrido** (ViaCEP + AwesomeAPI +
  BrasilAPI + Nominatim) e reverse geocode ao arrastar o pino. A coordenada da
  BrasilAPI só vale quando o `service` da resposta não é `open-cep` — esse
  provider devolve o centroide do município e jogava todo pino no centro da
  cidade (25/08/2026). Ver
  [../docs/modulos/mapa-geocoding.md](../docs/modulos/mapa-geocoding.md).
- Polling independente por tipo (telemetria 7s / chamados+WhatsApp 20s), badges
  de notificação que somem ao entrar na seção.

**WhatsApp + IA (central de atendimento)**
- Webhook Meta (formato `entry[].changes[].value.messages[]`) + verificação GET.
- Processamento em background (responde 200 imediato), idempotência por
  message_id, segurança por verify token.
- **IA com function calling** (gpt-4o-mini): busca telemetria, abre chamados,
  vincula condomínio, busca status do técnico (ETA via GPS+Haversine).
- **Contexto operacional pré-injetado** (telemetria/alertas/chamados) antes de
  cada chamada à OpenAI.
- **State machine** (triagem → aguardando_confirmação → chamado_aberto /
  escalado / finalizado) + **anti-loop** (3 trocas sem avanço → escala humano).
- Central CRM 3 colunas: lista/chat/info, assumir conversa (IA cala), envio
  manual, IA assistiva (resumir / sugerir resposta), fechar/reabrir/apagar.
- **Timeout de sessão** (8h, configurável) → fecha + pede avaliação 1–4 no
  WhatsApp → alimenta curadoria.
- **Curadoria** (Migration 038): qualidade do atendimento + export NDJSON com
  PII scrubbing para futuro fine-tuning.

**Chamados, SLA e O.S.**
- Criticidade **P1–P4** com SLA de chegada do técnico, regra de recorrência
  (mesma falha no mês sobe 1 nível), endpoints `/a-caminho` e `/chegou`.
- **SLA configurável** + métricas TTFR/TTR (`primeira_resposta_em`,
  `tempo_resolucao_seg`) + **painel ao vivo** de chamados em risco/workload
  na aba Relatórios; análise histórica de SLA é feita via export CSV.
  O TTFR é marcado por qualquer primeiro toque da equipe — atribuir técnico ou
  responsável, mudar status, mensagem/comentário, iniciar atendimento ou chegar
  (lista completa em [chamados-sla.md](../docs/modulos/chamados-sla.md)).
- **Aviso de serviço já aprovado no novo chamado** (10/09/2026): escolhido o
  prédio, o diálogo do operador (e o modal do admin) lista os orçamentos
  aprovados que ainda esperam chamado, e **tocar em um faz o chamado nascer
  vinculado** (`chamados.orcamento_id`). Um endpoint só —
  `GET /admin/condominios/:id/orcamentos-pendentes` — para as duas telas.
- **O.S. digital** completa (fotos base64 comprimidas, assinatura, orçamento) +
  PDF via Puppeteer; página de O.S. no admin.
  **Envio da O.S. ao cliente por e-mail** desde 10/09/2026 (botão ✉️ no modal,
  só em O.S. finalizada; PDF sempre em anexo, lista editável a partir de
  `condominios.email`; grava `enviado_em`/`enviado_para`, migration 086). Não
  tem os dois modos do orçamento porque não há tela de O.S. no painel do
  cliente para onde mandar quem recebe. A moldura do e-mail é **a mesma** do
  orçamento, compartilhada em `_molduraEstruturada`
  ([ordens-servico.md](../docs/modulos/ordens-servico.md)).
  **Em lote desde 10/09** (`POST /ordens-servico/enviar-email-lote`): seleção
  com caixa na tabela e **um e-mail por O.S., cada um para o e-mail do seu
  próprio condomínio** — nunca uma mensagem com O.S. de prédios diferentes
  dentro. A coluna **E-mail** na tabela diz o que já foi (fio verde com data),
  o que falta (**amarelo cheio**) e o que não tem para onde ir (fio neutro),
  com aba e KPI "A enviar".
- Histórico de chamados, mensagens do chamado, avaliação.
- **Orçamentos unificados** (Migration 030) + encaminhamento via IA por email.
  **Envio do orçamento ao cliente por e-mail** (PDF anexo via Resend, botão no modal;
  destinatário de `condominios.email` — múltiplos por vírgula; marca `enviado` +
  `enviado_em/enviado_para`, migration 047). Remetente: `comercial@generalbombas.com`.
  **Dois formatos desde 27/08/2026**, escolhidos pelo `modo` no modal — e são
  dois templates de verdade em `sendOrcamentoCliente`, não um com peças
  opcionais (ver [../docs/modulos/orcamentos-envio.md](../docs/modulos/orcamentos-envio.md)):
  - **`painel`** → estruturado, com a identidade da casa: faixa marinho com o
    logo embutido, etiqueta "Orçamento comercial", caixa com Número/Cliente/
    Data/Válido até (sem o valor — ele fica no PDF), botão para o painel e
    rodapé de contato. Corpo fixo, vai só para quem tem login, sem anexo. ~31 KB.
  - **`carta`** → **o texto escrito pelo operador e a imagem da assinatura
    dele, e nada mais.** Sem faixa, sem caixa de informações, sem fecho da casa,
    sem rodapé. Vai para os endereços digitados, com o PDF anexo e sem link.
    621 bytes.

  Até 27/08 o HTML era **um só**, o estruturado, e a carta saía embrulhada nele
  — com a caixa repetindo o que a carta já dizia e a assinatura pessoal
  ensanduichada num "Atenciosamente / General Bombas" que o operador não
  escreveu. O modo separava as entradas; não separava a forma.

  As rotas `/admin/me/email-template` e `/admin/me/assinatura` e as colunas
  `usuarios.email_mensagem` / `assinatura_blob` alimentam o modo `carta` — elas
  ficaram sem chamador entre 24 e 25/08, mas nunca foram removidas.
  O logo vai como data URI reduzido (`public/logo-email.png`, 20 KB, gerado por
  `scripts/gerar-logo-email.js`): o original de 68 KB vira 91 KB em base64 e o
  Gmail apara a mensagem acima de ~102 KB de corpo — o anexo não conta nesse
  limite, o data URI conta.
- Planos de manutenção preventiva + contratos. Na aba Planos, seleção múltipla
  (checkbox por linha + "todos" no cabeçalho) com **edição em massa** de
  periodicidade / próxima execução / status via `PATCH /planos-manutencao/bulk`.

**Equipamentos e etiqueta QR (Fase 12A)** — `migrations/070`,
`src/routes/equipamentos.routes.js`, `src/services/etiquetas-pdf.service.js`,
`public/equipamento.{html,css,js}`
- Etiqueta **permanente do equipamento** (não da passagem pela oficina) e que
  **nasce em branco** — a bomba chega antes do cadastro existir, então o vínculo
  com o condomínio acontece no ato da retirada, com a bomba na mão.
- Código do QR é **aleatório** (base32 Crockford, 8 caracteres, sem I/L/O/U): a
  ficha revela endereço de cliente, e URL sequencial exporia o parque inteiro.
- **Sem plugin de scanner** — a câmera nativa do Android abre a URL. Mexer no
  build Android competiria com o prazo de 31/08 da Play Store.
- A ficha `/e/:codigo` está no **Chapa em registro de operação** desde
  08/09/2026 (antes seguia o cartão da tela de assinatura de contrato, que
  continua nele e é hoje a última superfície fora do sistema, junto do
  `app/public/app.css`). A tela abre como a etiqueta escaneada: faixa marinho
  com wordmark, código em mono e estado; corpo em superfície de trabalho
  marinho.
  ⚠️ **O corpo nasceu claro e foi corrigido no mesmo dia**: operador, cliente e
  landing são todos marinho, e a ficha clara era a única superfície fora do
  tom. Placa clara ali é só o formulário de vínculo e o diálogo de orçamento.
  ⚠️ O estado mora na FAIXA — como selo amarelo na placa ele disputava com a
  parada acesa do trilho e as duas regiões amarelas se anulavam.
- Folha A4 em três formatos: papel comum **quadrado, 65 × 65 mm, 12/folha, só
  faixa da marca (logo-topo.png, o da landing) + QR de 44 mm** (redesenhado em 08/09/2026 — era retangular
  95 × 52 com o código humano ao lado; quem recorta à tesoura quer o QR grande,
  e nesta folha o plano B do QR sujo é reimprimir, não digitar) ·
  grande 130 × 80 mm (3/folha, papel comum pra recortar e plastificar — QR de
  45 mm, entrou em 08/09/2026 no lugar do Pimaco 6180 / A4260, que a operação
  não usa) · Pimaco A4263 / Avery L7163 (14/folha, 99 × 38,1 mm — o papel
  adesivo que a operação tem em mãos, entrou em 08/09/2026).
  ⚠️ O gerador **recusa** QR com host local — etiqueta é física e permanente.
  Depende de `PUBLIC_BASE_URL` nas envs.
- ⚠️ **Formato novo não é a arte antiga reduzida**: cada entrada de `FORMATOS`
  pode declarar `medidas` (faixa, chanfro, logo, QR, corpos de letra) por cima de
  `MEDIDAS_PADRAO`. Sem isso o desenho estoura a etiqueta baixa e o pé sai fora
  do adesivo. Renderize e olhe antes de dar o formato por pronto.
- ⚠️ **Etiqueta cadastrada por engano tem volta** (10/09/2026):
  `POST /equipamentos/:id/desfazer-cadastro`, card "Reaproveitar etiqueta",
  **masterAdminOnly**. Devolve a etiqueta a `etiqueta_livre` mantendo código e
  lote. Só desfaz o vínculo inicial — com foto, chamado, orçamento, O.S. ou
  movimentação extra responde 409 dizendo o que impede, e aí o caminho é a baixa.
  Sem isso o código ficava queimado, porque o DELETE dá baixa e não libera.
  ⚠️ `forcar: true` passa por cima **só das movimentações** (o 409 avisa com
  `pode_forcar`); foto, chamado, orçamento e O.S. recusam mesmo forçando.
- ⚠️ **A cabeça impressa é barra CHEIA, sem chanfro, com o logo centrado**
  (10/09/2026). O corte de 45° é assinatura de marca **na tela**; no papel
  recortado à tesoura ele lê como defeito de impressão — duas geometrias foram
  tentadas e as duas pareceram faixa torta. Não recoloque o `clip-path` na
  `.cabeca` do gerador de etiquetas. Detalhe em
  [equipamentos.md](../docs/modulos/equipamentos.md).
- ⚠️ **A grade de folha adesiva sai da tabela do fabricante** (Pimaco publica em
  `editor.pimaco.com.br/documents/parametros/`), nunca de centralização — que
  coincide numa folha e erra na seguinte. A arte também **não encosta no corte**
  (`medidas.safe`), porque o registro de papel varia ~1 mm e com `gapY` zero
  isso morde a faixa marinho. `&dx=`/`&dy=` calibram o resto, que é da máquina. ⚠️ Desalinhamento que
  **acerta no meio da folha e erra nas duas pontas é escala**, não grade: o
  driver reduziu a página para caber na área imprimível. `&escala=` compensa
  quando não dá pra imprimir em 100%.
- **Descartar lote**: `DELETE /equipamentos/lote/:lote` + botão "Apagar lote"
  (08/09/2026). ⚠️ **`masterAdminOnly`** — é o único ponto do módulo acima de
  `gestaoOnly`, porque apagar em lote é irreversível. Só apaga etiqueta virgem;
  a que tem histórico volta em `preservados`, nunca é inativada em silêncio.
- ⚠️ **A foto usa rota autenticada** (`fetch` + object URL), diferente da
  equivalente em `os_fotos`, que é pública: aqui o id é sequencial e o conteúdo
  é o interior da casa de máquinas de um cliente.
- Migration 070 aplicada em **teste e produção** (2026-08-17).
- Diagnóstico, peças, orçamento e painel da bancada são Fase 12B.

**App mobile (Capacitor 8)** — `app/public/`
- **Capacitor 8.4.2** desde 2026-07-28 (`targetSdk 36`, `minSdk 24`, AGP 8.13.0,
  Gradle 8.14.3, Java 21) — piso exigido pela Play Store a partir de 31/08/2026.
  Requisitos de build em [app-mobile.md](../docs/modulos/app-mobile.md).
- Telas técnico: chamados, detalhe, O.S., conta; ciclo com GPS.
- **A O.S. do app aponta a bomba etiquetada** (31/08/2026): seção "Bomba
  atendida" grava `ordens_servico.equipamento_id`, o campo que o modal do admin
  já tinha desde 18/08 e que faltava justamente em quem escreve a O.S. no
  campo. Só é renderizada se o condomínio tiver equipamento cadastrado — com
  `equipamentos` zerada em produção, hoje ela não aparece para ninguém e nasce
  sozinha quando as etiquetas subirem. Pegadinhas em
  [app-mobile.md](../docs/modulos/app-mobile.md).
- **O app do técnico está migrando para o Chapa** (01/09/2026) — **as quatro etapas**. `app/public/tecnico.css` remapeia os tokens do `:root` (o app inteiro
  muda de paleta: marinho como material, amarelo institucional `#fbb329`, raio
  zero, sombra nenhuma) e recompõe a **lista de chamados**. Detalhe do chamado, O.S., Conta e Roteiro foram recompostos na mesma sessão. As telas `cliente-*` do app ficaram fora do escopo — o
  Pedro confirmou que não existem em uso.
  - Três defeitos estruturais corrigidos no item, nenhum de paleta: saiu a
    barra colorida de 3px ("side-tab"); a **prioridade virou texto** (existia
    só como cor); e **só a prioridade preenche** — categoria virou etiqueta
    gravada, status virou selo de fio.
    - ⚠️ **A placa é CLARA** — `--chapa` sobre o campo marinho, como o `.orc-item`
    do painel do cliente. A primeira versão montou placa escura sobre escuro; o
    Pedro corrigiu mandando a tela de orçamentos como referência ("campos
    brancos, palavras em amarelo"). A placa **redeclara os tokens de tinta**
    localmente; fundo de selo usa o token cru, texto usa o semântico.
  - **Uma palavra em amarelo por tela**, e só sobre marinho. Na lista ela vive
    no estado vazio ("Você está **em dia**").
  - **Emoji não faz papel de ícone**: saíram os das ordenações, do desvio do
    Roteiro e do confirmar assinatura.
  - O placar de 4 números saiu da lista (dois repetiam as abas). **Não saiu do
    Roteiro**, onde os números são outros e não se repetem.
  - ⚠️ Ao recompor as próximas telas, **remova os blocos superados do
    `app.css`** em vez de sobrescrever: três regras antigas venceram a folha
    nova em silêncio nesta sessão. Detalhe em
    [app-mobile.md](../docs/modulos/app-mobile.md).
- **A O.S. sobrevive à falta de sinal — campos, FOTOS e ASSINATURA**
  (01/09/2026, etapas 1 e 2). Dois armazéns por durabilidade: `localStorage`
  para os campos (escrita **síncrona** — o Android mata o app sem avisar) e
  **IndexedDB** (`gb_os`) para assinatura e fotos (cabe muito mais que os ~5 MB).
  A foto tirada sem sinal entra na fila e **aparece na tela marcada como "na
  fila"** — escondê-la faria o técnico fotografar de novo e duplicar. Sobem uma
  a uma quando a rede volta (o corpo do POST é base64 e o `express.json` corta
  em 8 MB). `finalizarOS` descarrega a fila antes de fechar e **barra** se
  sobrar foto. ✅ **FINALIZAR também funciona sem sinal** (etapa 3, migration 081): o app manda
  o horário em que o técnico terminou, e o backend usa esse instante na O.S. **e
  no chamado** — com `NOW()`, as horas sem sinal entrariam no `tempo_resolucao_seg`
  (o SLA) como tempo de atendimento. ✅ **Migration 081 aplicada em teste e em produção** (01/09), antes do deploy do
  código — a ordem que a Fase 7E ensinou.
  ⚠️ Falta de sinal é estado âmbar, não alerta vermelho; vermelho ficou para
  recusa do servidor (`err.httpStatus` separa os dois).
- (histórico) **A etapa 1 (01/09/2026):** O patch
  pendente é gravado em `localStorage` por id de O.S. antes de tentar a rede, e
  volta para a fila quando o envio falha (antes era descartado, e o que o
  técnico digitava vivia só em memória — sair da tela perdia tudo). Reabrir
  aplica o rascunho por cima do `GET` e reenvia sozinho. ⚠️ **Fotos, envio da
  assinatura e FINALIZAR continuam exigindo rede** — são as etapas 2 e 3.
  ⚠️ Falta de sinal virou estado âmbar, não alerta vermelho; vermelho ficou
  reservado para recusa do servidor (`err.httpStatus` no `api()` separa os
  dois). Detalhe em [app-mobile.md](../docs/modulos/app-mobile.md).
- **O app abre sem sinal** (01/09/2026, etapa 4). Lista, detalhe do chamado,
  O.S. e equipamentos saem do cache do IndexedDB, **pré-carregado** enquanto há
  rede — cachear só o que já foi aberto não resolveria o caso real, que é abrir
  no subsolo a O.S. ainda não aberta. Só falha de REDE cai para o cache (um 403
  é resposta legítima). ⚠️ **Não cobre iniciar um atendimento novo**: a O.S.
  nasce de um `POST`. ⚠️ Ao acrescentar store no IndexedDB, **bumpe
  `IDB_VERSAO`** — sem isso quem já abriu o app não ganha o store e a falha é
  silenciosa.
- **A marca do cabeçalho do app é o wordmark** (`logo-topo.png`), não o lockup
  com assinatura — a 26px a assinatura vira borrão. Mesma escolha do operador.
- **A tela de fim de O.S. só oferece "Voltar pra minha lista"** (01/09/2026).
  Saíram o botão "Baixar PDF" (pedido do Pedro) e a barra "Confirmar e
  finalizar O.S.", que continuava na tela de uma O.S. **já finalizada** e só
  produzia erro ao ser tocada — `mostrarOSSucesso()` escondia a `.td-cta-bar`
  errada (há duas no `index.html`, e a do detalhe do chamado vem antes). Junto,
  um defeito que ninguém tinha relatado: o card do timer/progresso era escondido
  e **nunca restaurado**, então sumia de toda O.S. seguinte até reabrir o app.
  O restauro passou para `abrirFormularioOS()` — na **entrada**, porque a seta
  `#osBack` é uma segunda porta de saída. Detalhe em
  [app-mobile.md](../docs/modulos/app-mobile.md).
- ⚠️ **Toda mudança no `app/public/` só chega ao técnico com APK novo**
  (`npm run build:apk` + reinstalar): o web é empacotado no bundle, não servido.
  Vale agrupar mudanças antes de gerar build.
- Telas cliente/síndico: home, telemetria, chamados (KPIs clicáveis), conta,
  suporte, novo chamado, detalhe.
- Auth + onboarding; rastreamento GPS; herda visual do admin.
- **As telas de entrada do app estão no mundo "Chapa"** (01/09/2026). Splash,
  login e código deixaram o cartão escuro âmbar e viraram o mesmo visual do
  `/login` do site: faixa da marca com a foto dos reservatórios, placa clara
  chanfrada, Archivo + Martian Mono, amarelo institucional `#fbb329`. Estilo em
  `app/public/login.css` (arquivo próprio, escopado em `.screen-auth`); os
  blocos de auth saíram do `app.css`. **O app agora abre no Chapa e troca para
  o Mission Control âmbar ao entrar** — a emenda é consequência aceita de
  portar só o login.
  - ⚠️ **O mecanismo NÃO foi portado, por decisão do Pedro:** continua e-mail +
    senha juntos no `POST /auth/login`, e não o passo a passo do PWA
    (`/auth/metodo` → senha ou `/auth/codigo`). **O app não chama
    `/auth/codigo`**, então quem não tem senha — o síndico — não entra por ele.
    Hoje não atinge ninguém (produção sem usuário `cliente`), mas abre no dia
    em que o primeiro for cadastrado.
  - ⚠️ Isto **substitui** a nota de jul/2026 que dizia "login e OTP são só logo
    + formulário, e as duas telas deixaram de ser espelhadas de propósito".
    Voltaram a ser espelhadas — no visual, não no fluxo.
  - Pegadinhas (sem `color-mix`, caminhos relativos, `:active` no varrimento) em
    [app-mobile.md](../docs/modulos/app-mobile.md).
- **Camada visual HUD "Painel de comando"** (jun/2026): grid técnico + scanline
  de fundo, dados em monospace, headers
  uppercase tracked, indicador de aba no bottom-nav. Bloco aditivo no fim de
  `app/public/app.css` + tokens `--hud-*`; só mobile, não afeta admin/site.
  - ⚠️ **Os dois itens de auth dessa camada saíram em 01/09/2026** (o filete de
    "fluxo de dados" no topo do cartão de login e o anel de varredura no
    splash), junto com o cartão que eles vestiam. O HUD segue inteiro nas telas
    do técnico — só não alcança mais splash, login e código.

- **Toolbars do admin quebram linha** (ago/2026): `.cardHead`, `.wa-tabs` e
  `.mp-tabs` têm `flex-wrap: wrap`. Antes só quebravam em `max-width: 768px` e,
  entre ~1280px e 1536px, o `overflow: hidden` do `.card` **recortava
  controles inteiros sem deixar scroll** — o "+ Novo" da telemetria era o caso
  visível. Ao acrescentar filtro/botão numa toolbar, confira em 1366px: é a
  largura de notebook onde a folga acaba primeiro. Medição em
  [changelog.md](../docs/changelog.md) (2026-08-05).

- **Duas cascas de modal, não uma** (ago/2026). Ao criar ou reformar um modal
  do admin, escolha antes de escrever markup:
  - **`.modalBox`** (padrão) — `.modalHead` / `.modalBody` que rola inteiro /
    `.modalFoot`. Serve pra tabela, detalhe e formulário curto.
  - **`.modalBox.is-split`** — janela de **altura fixa** com `.modal-split`
    (grid), `.modal-split-form` (rola) e `.modal-rail` (fixo, 360px). Para
    formulário longo que tem algo que não pode sair da vista: o total no
    orçamento, o mapa e o "Salvar" no Editar condomínio. Colapsa em coluna
    única abaixo de 1080px.
  - ⚠️ **Todo wrapper entre `.modalBody` e `.modal-split` precisa repassar o
    flex** (`flex: 1; min-height: 0; display: flex`), senão o formulário vaza
    pra fora da janela. Já mordeu duas vezes: `#avModalBody` no orçamento e
    `.edit-tab-pane` no Editar condomínio.
  - Rótulo de campo tem gramática própria: `.modal-sec-title` (seção),
    `.f span em` (dica dentro do rótulo), `.f span b` (asterisco de
    obrigatório), `.modalFoot-danger` (ação destrutiva sem cara de botão).

- **Nas telas master-detail (`.ch-layout`), quem rola é o `.content`, não a
  lista** (ago/2026). `.ch-list-col .tableWrap` tem `overflow-y: auto`, mas
  `.ch-list-col` é `align-self: stretch` numa linha de altura automática —
  nada limita a altura dele, então o `auto` nunca engata e a página inteira
  rola. Por isso o painel de detalhe é `position: sticky; top: 0` com teto de
  viewport: sem isso ele saía da tela junto com a rolagem da lista. Vale para
  Alertas, Clientes, Chamados, Orçamentos (2 modos) e Colaboradores.
  Se um dia a lista precisar rolar por dentro, é a altura da coluna esquerda
  que muda — e isso mexe nas 5 telas de uma vez.

- **Gráfico dentro de contêiner rolável precisa de `overflow-x: hidden`**
  (ago/2026). `overflow-y: auto` sozinho **também** torna o eixo X rolável — a
  regra do CSS diz que, quando um eixo não é `visible`, o outro computa de
  `visible` para `auto`. Os overlays do ApexCharts (`.apexcharts-xaxistooltip`
  em especial) são posicionados no cursor e vazam nas bordas: bastam 5px pra
  abrir uma barra de rolagem, que come altura, que redimensiona o gráfico
  (`height: "100%"`), que perde o hover — e o modal treme. Diagnóstico completo
  em [changelog.md](../docs/changelog.md) (2026-08-06).
  ⚠️ Não feche o eixo Y junto: o canvas do Apex é ~47px mais alto que o
  contêiner com `height: "100%"`, e é a rolagem vertical que mantém a linha de
  datas alcançável.

**Landing pública** — `public/index.html` + `landing.css` + `landing.js`
- Rota `/` é a página de apresentação para síndicos (não é mais redirect para
  `/login`). Formulário posta em `POST /leads`; o funil é lido no admin.
- Sistema visual **próprio**, chamado "Chapa" — derivado do chanfro do wordmark
  da General. **Não compartilha nada com `admin.css`** e não deve passar a
  compartilhar: o admin é ferramenta de operação, a landing é peça de venda.
- Fontes auto-hospedadas (Archivo variável + Martian Mono) em `public/fonts/`,
  porque a CSP `script-src 'self'` do helmet não permite CDN.
- ⚠️ **Não registra service worker**, de propósito. Mas o `?v=N` de
  `landing.css`/`landing.js` continua valendo.
- ⚠️ O painel do hero é **demonstração com dados simulados** e diz isso na
  própria placa. As faixas 45% / 20% são as mesmas do backend — se mudarem lá,
  mudam aqui. Detalhe e demais pegadinhas em
  [landing-publica.md](../docs/modulos/landing-publica.md).
- ⚠️ **Toda a copy é primeira pessoa do plural** ("Monitoramos", "a gente
  sabe"). Terceira pessoa ("A General monitora") faz a página soar como um
  terceiro apresentando a empresa — ver [decisions.md](decisions.md).
- ⚠️ A seção `#servico` (`.vigia`) é **uma placa dividida por cortes
  gravados**, não três cards. Substituiu a linha do tempo da madrugada em
  2026-08-13.

**Painel do operador** — `public/operador.html` + `operador.css` + `operador.js`

Implementado em 2026-08-27 a partir da comp
[`../docs/comps/painel-operador-v2.html`](../docs/comps/painel-operador-v2.html).
Fluxo e pegadinhas em
[painel-operador.md](../docs/modulos/painel-operador.md).

- **A tese é a fila do turno**, ordenada pelo **SLA que estoura primeiro** — não
  por data (a lista do admin) nem por prioridade. É a única diferença que
  justifica a tela existir.
- **A evidência mora dentro do item**: colunas d'água quando há telemetria, a
  fala de quem relatou quando não há. Prédio sem sensor não é item pobre — é
  item com outra prova. Foi o que derrubou a v1 ("parede de instrumentos"), que
  não tinha o que desenhar para metade da carteira.
- **Folha própria em "Chapa" de operação** (marinho, chanfro de 45°, mono só em
  medição, amarelo na única ação). **Não carrega `admin.css` nem importa nada de
  `admin.js`** — a lição do painel do cliente, que virou refém do admin até
  13/08.
- **Um endpoint** (`GET /operador/fila`) monta a tela inteira, com o SLA
  resolvido no **relógio do servidor**. Recarga a cada 30s por `setTimeout`
  recursivo, com pulso que fica vermelho após 3 ciclos sem sucesso.
- **O chamado pode nascer já despachado** (31/08): os dois diálogos de criação
  — o "Novo chamado" da fila e o "Abrir chamado" dos Aprovados — têm seletor de
  **técnico opcional**, com padrão "Despachar depois". Quem valida é o
  `chamado-atribuicao.service.js` (ativo + cargo técnico), atribuir marca o
  `primeira_resposta_em` e o status continua `aberto` — `em_atendimento` segue
  sendo só do app do técnico. ⚠️ A tela de Aprovados busca a equipe em
  **`GET /operador/tecnicos`**, e não em `GET /tecnicos`: aquele devolve CPF,
  RG e endereço porque serve o cadastro do admin.
- **A barra do turno segue a gramática das irmãs** (31/08 e 03/09): navegação é
  texto (**Aprovados · Ajuda**), a ação é âmbar (**+ Novo chamado**), e o canto
  direito é **o nome de quem está logado como botão**, que abre a gaveta de
  conta (trocar senha · sair). Em 03/09 isso revogou a regra "o nome é texto"
  herdada do painel do cliente — ela era contra alvo **morto**, e o nome agora
  leva a algum lugar. ⚠️ No painel do cliente a regra continua valendo; as duas
  barras divergem de propósito.
  - ⚠️ **A barra estava quebrada no celular, e ninguém tinha visto:** a 390px o
    logotipo pintava **83px por cima de "Aprovados"** em produção. A gaveta
    devolveu 50px e a marca cedeu altura (27px abaixo de 420, 22px abaixo de
    386): fecha de **360px para cima**. 320px segue fora, e é limite conhecido.
  - ⏳ A tela de **Aprovados** (`operador-orcamentos.html`) carrega a mesma
    folha e ficou com a barra antiga (nome em texto + Sair) — divergência
    registrada em [active-work.md](active-work.md).
  - ⚠️ **O estado sólido da barra mora no JS de cada tela, não na folha**
    (04/09): `.barra` nasce translúcida e só endurece com `is-rolada`, posta
    por um listener de `scroll` copiado tela a tela. Preventivas subiu sem ele
    e ficou translúcida para sempre. Detalhe em
    [painel-operador.md](../docs/modulos/painel-operador.md).
  - ⚠️ **Barra fixa sangra, conteúdo mora na coluna** (04/09): a barra de
    despacho de Preventivas era fixa de borda a borda COM o conteúdo dentro,
    423px à esquerda da lista. Agora `.pv-barra-in` centra em `--area-max`,
    como a barra do topo. Vale para toda barra fixa nova nesta folha.
  - ⚠️ **`.sr-only` passou a existir no `operador.css`** (04/09) — não existia,
    e o rótulo do select do técnico aparecia cru na tela em produção.
  - ⚠️ **Preventivas tem busca de prédio** (15/09): campo entre a manchete e a
    lista, filtrando o que já está na mão (nome fantasia, razão social, bairro,
    cidade, zona e título, sem acento e por palavra). **A manchete não é
    filtrada** — ela conta o mês, e recortá-la faria a tela dizer "1 a fazer"
    com 69 pendentes; quem fala do recorte é a contagem "3 de 69" ao lado do
    campo. Digitar redesenha só `#pvCorpo`, nunca `#tela` (o `<input>` em foco
    morreria junto), e "Escolher as N" passou a varrer só o que está visível.
    Detalhe em [painel-operador.md](../docs/modulos/painel-operador.md).
  - ⚠️ **A preventiva vence no MÊS, não no dia** (04/09): as visitas são feitas
    entre o dia 1 e o dia 10, então `proxima_em` marca o mês, não um prazo.
    Vencido = mês anterior. A tela do operador já era assim; o painel de planos
    e o app do técnico foram alinhados. O dia 10 não aparece em tela — é
    prática, não cláusula. Ver
    [decisions.md](decisions.md).
  - ⚠️ **"Feita" tem três origens, e a terceira é gente** (10/09): chamado
    fechado no mês, `ultima_em` dentro da competência, **ou a baixa marcada à
    mão** na tela (migration 085, `planos_baixas_manuais`). A marcação à mão vem
    primeiro no `estadoDa` — afirmação de gente ganha de dedução a partir de
    chamado —, **rola o ciclo do plano** (senão o job reabre o chamado do mês na
    madrugada seguinte) e cancela o P4 órfão. A baixa guarda as datas anteriores
    para o Desfazer devolver o plano exato. Não vale "em campo": chamado com
    técnico é serviço andando, e a rota recusa com 409. Ver
    [painel-operador.md](../docs/modulos/painel-operador.md).
  - ⚠️ **A marca voltou à barra no celular** (10/09), revogando a regra de 08/09
    que a escondia abaixo de 420px — *"preciso da logo"*. **Uma linha de 390 a
    420px** (marca 30px, gaps 8, recuos 10) e **duas linhas abaixo de 390**,
    onde não cabe: a 360 faltam 18px, a 320 faltam 47. O limiar é 390 e não 376
    (onde já caberia) porque a 376 a marca fica a 8px de "Aprovados", a mesma
    distância entre os rótulos — cabe, mas lê como fileira indiferenciada.
    A segunda linha só é barata porque aqui a barra é `position:relative` no
    celular e rola para fora. Feita com `display:contents` no `.barra-acoes`,
    sem tocar em HTML. A tela do técnico fica sempre em uma linha (não tem nav)
    e perdeu os três remendos que existiam só para sobreviver à regra antiga.
  - ⚠️ **"Ajuda" é SÍMBOLO no celular** (10/09), e é o que paga a marca em 36px
    em vez de 30 — com a palavra, o teto a 390 era 30. Não revoga a calibragem
    de 28/08: ela protege "Aprovados"/"Preventivas", que são **navegação**;
    Ajuda abre uma leitura. O `aria-label` fica no `<button>` (leitor de tela lê
    "Ajuda" nas duas larguras) e o alvo fecha 44px pelo `::before` de 12px de
    cada lado, porque o desenho tem 20 contra os 38 da palavra. A marca em 36 é
    a razão do desktop transposta (40/74 = 0,54; × 64 = 34,6), não gosto.
    ⚠️ **Mexeu na barra? `node scripts/medir-barra.js`** — afere as quatro
    telas em seis larguras, sem servidor nem login. Ver
    [painel-operador.md](../docs/modulos/painel-operador.md) e
    [decisions.md](decisions.md).
  - ⚠️ **O técnico tem painel no NAVEGADOR desde 10/09**, em `/tecnico/painel`
    (`public/tecnico.html` / `tecnico.js`, folha do operador, bloco `.eq-*`).
    Era um 404: o `PAINEL_POR_ROLE` apontava para lá e o Express não servia
    nada. É a lista de equipamentos, **feita para o celular**, e ela só
    **acha** — quem age é a ficha `/e/:codigo`. Ver
    [equipamentos.md](../docs/modulos/equipamentos.md).
  - ⚠️ **A O.S. de uma preventiva tem DUAS pernas** (10/09): a da execução
    (`chamados.plano_manutencao_id` → `ordens_servico.chamado_id`, o caminho
    normal) e a aproveitada (`planos_manutencao.ultima_os_id`, migration 084 —
    baixa de carona por outro chamado). A tela mostra **uma por placa**, e a da
    execução ganha; só na lista de feitas, porque numa preventiva aberta a
    `ultima_os_id` é a do mês passado.
  - ⚠️ **`tecnicos` é o quadro inteiro, não só quem vai a campo** (04/09): em
    produção, 6 `cargo='tecnico'`, 3 `gestor`, 2 `adm`. A escala da preventiva
    oferecia os 11 e aceitava qualquer um. Toda lista de despacho filtra por
    `COALESCE(cargo,'tecnico')='tecnico'`, e quem valida a gravação é o
    `chamado-atribuicao.service.js` — uma regra, um lugar.
  - ⚠️ **O diálogo de despacho passou pelo corte** (08/09) — era o item 4 da
    simplificação do operador, e o último. A coluna "Quem pode ir" virou **uma
    chapa dividida por corte gravado** (a construção que o trilho já tinha
    desde 31/08) com **as mesmas palavras do trilho**: eram as MESMAS PESSOAS
    descritas de dois jeitos na mesma tela. Saíram o selo de iniciais
    (`.tec-av` virou CSS morto), a placa mono "N / CHAMADOS" e o `opacity:.5` —
    que apagava justamente quem estava livre com um chamado aberto, isto é, os
    três **com posição no mapa**. Nome de técnico **quebra, não trunca** (4 de
    6 saíam cortados em produção). O mapa deixou de ser `326px` fixo e toma a
    altura do corpo: eram **197px de chapa vazia** embaixo da única peça que
    responde "quem pode ir". E cada linha ganhou o chip **"Despachar"**, sempre
    visível e de fio em repouso — antes o único elemento com cara de botão no
    diálogo era "Cancelar". Detalhe em
    [changelog.md](../docs/changelog.md) e
    [painel-operador.md](../docs/modulos/painel-operador.md).
  - ⚠️ **Duas armadilhas que este passe confirmou**, e as duas só apareceram na
    verificação: o **anel de foco `inset` é engolido** por qualquer peça que já
    tenha um `inset` próprio (aqui, a aresta de luz do corte gravado — mesma
    especificidade, e vem depois no arquivo), e **`el.focus()` por script não
    casa `:focus-visible`**, então a primeira medição passou limpa. No celular,
    o `min-height:0` da mesa faz o `clip-path` do grupo **apagar o fim da lista
    sem barra de rolagem e sem aviso** — precisa de `min-height:auto` no bloco
    de 760px.
  - ⏳ **A ficha do chamado é o que sobrou** da simplificação do operador — e é
    onde foi parar tudo que saiu do item da fila.
  - ⚠️ **Confirmação nas ações que não voltam** (08/09, 2ª rodada). Pedido do
    Pedro: *"está acontecendo mt do operador clicar em coisas sem querer"*. A
    regra que ficou: **confirma o que não volta; desfaz o que volta** — e ela
    saiu do backend, não do gosto. `PATCH /chamados/:id` grava
    `primeira_resposta_em = COALESCE(primeira_resposta_em, NOW())`: o carimbo
    **nunca é limpo**, então despachar não tem desfazer honesto. Ganharam
    confirmação o **despacho de técnico**, o **descarte do "Novo chamado"** com
    texto escrito e o **lote de Preventivas** (que diz quantas e para quem). O
    **"Já foi feito" de Aprovados NÃO ganhou**: é `POST`/`DELETE` numa coluna só
    e já tem Desfazer na faixa desde 31/08.
  - ⚠️ **É barra no pé, nunca um segundo `<dialog>`** — modal sobre modal
    empilha dois `showModal()` no top layer e rouba o mapa da vista. E a linha
    escolhida fica **marcada**: o erro que isto pega é ter clicado no vizinho.
    ⚠️ `.ficha-pe[hidden]{display:none}` é obrigatório — `display:flex` na
    classe ganha do `[hidden]` do navegador, e as duas barras apareciam juntas.
  - ✅ **A barra do operador cabe no celular** (08/09, 3ª rodada). Estava com o
    wordmark pintando 77px por cima de "Aprovados" a 390px (84 a 360, 101 a
    320) desde que o link "Preventivas" entrou na nav em 03/09. Das duas saídas
    que o `operador.css` nomeava, escolhida **"sai a marca, não as palavras"** —
    a calibragem de 28/08 existe para quem tem pouca familiaridade com
    computador, e trocar os rótulos por ícones mudos pagaria a conta com
    exatamente o que ela protege. O admin, aliás, nunca teve logo na topbar.
    ⚠️ **Foram DUAS etapas, e a primeira não bastou:** o `<picture>` troca o
    wordmark (138px) pelo `logo-marca.png` (53px) a 760px e ainda sobravam 36px
    a 360 — três links de texto, dois alvos de 44 e a marca não cabem em 360px.
    **Abaixo de 420 a marca sai inteira.** Zero sobreposição a 320/360/390/412/
    430/600, nas três telas.
  - ⚠️ **O pé do diálogo EMPILHA abaixo de 560px** (08/09, 4ª rodada). Os dois
    botões caíam em linhas diferentes a 390 e 430px, porque o `<p>` de mensagem
    (`#nvMsg`) reserva `min-width:180px` **mesmo vazio** e o `flex-wrap`
    separava o par. Em flexbox não há como manter dois irmãos na mesma linha
    sem invólucro, então vale a regra já registrada para o pé de Aprovados:
    abaixo de 560px o botão ocupa a linha. `p:empty{display:none}` junto.
    ⚠️ A barra de confirmação **não** empilha: duas palavras curtas cabem lado
    a lado, e par lado a lado lê como escolha binária.
  - ⚠️ **`public/logo-marca.png` é asset GERADO** (160×102, 11 KB) por
    `scripts/gerar-logo-marca.js`, a partir do `logo-menu.png`. Não usar o
    original direto: ele tem 1024×1024 e **1,15 MB**, e o alvo aqui é o celular.
    O script apara o halo medindo pixel a pixel (alfa ≥ .6) e dimensiona pela
    ALTURA — o desenho é 886×566, e um quadrado desperdiçaria a largura que se
    quer economizar. ⚠️ O Chrome empacotado do puppeteer **não sobe nesta
    máquina**; o script aceita `CHROME_PATH` apontando para o Chrome do sistema.
  - ⚠️ **A PRÉVIA ESCONDIA ISSO.** `_operador-preview.html` tinha dois itens de
    nav enquanto o `operador.html` já tinha três, então toda medição de barra
    feita ali testava o caso fácil. Sincronizado em 08/09 — **ao mexer na nav do
    `operador.html`, sincronize a prévia no mesmo commit.**
  - ⚠️ **Duas medições automáticas que NÃO servem nesta folha:** contraste lido
    subindo `backgroundColor` na árvore (a placa mora num `::before` com
    gradiente — deu 45 reprovações falsas) e tamanho de alvo descontando o
    `::before` embutido (o `.conta` apareceu 42×44 e sempre teve 44).
- **Acabamento em 27/08** (passe `polish` da skill): item de 318px → 258px,
  medida de linha em 68ch, ações em coluna própria, piso de contraste 5,2:1 e
  o pulso da barra com três estados. O brief da superfície fica em
  `.impeccable/surfaces/public-operador-html.md`.
- **Conformidade com as irmãs em 27/08, em dois passes.** O primeiro (lendo
  código) trouxe tokens, marca, foco, rolagem e diálogo. O segundo, com as três
  telas **abertas lado a lado no navegador**, achou o que a leitura não pega:
  a tela desmontava **entre 660 e ~1090px** (trilho rígido de 300px + item de
  largura fixa deixavam só o texto ceder — 10ch a 900px), a barra não tinha o
  `is-rolada` com `blur` das irmãs, três peças estavam de canto reto, os quinze
  ícones tinham ponta arredondada num sistema de traço esquadrado, e a
  engrenagem aparecia como dente solto nas frestas entre os cartões. Agora são
  **três faixas de layout** (>1080 · 1080–760 · <760), com os números da
  landing.
- **Passe de densidade em 27/08**, a pedido do Pedro (*"muito espaço livre com
  um monte de coisa escrito pequeninho"*). A **coluna d'água passou a deitar em
  toda largura** — em pé ela mandava na altura do item e deixava a régua de SLA
  87% vazia — e a **etiqueta mono virou um tamanho só (10,5px)**, no lugar dos
  cinco degraus abaixo de 11px que conviviam na tela. Item de **258 para 126px**;
  três na primeira tela em vez de dois.
- **Passe de composição em 28/08.** Os três passes de 27/08 verificaram cada
  peça contra si mesma e contra as irmãs; nenhum verificou a tela **como
  composição, na largura em que ela é usada**. Os dois defeitos que sobraram
  não estavam em peça nenhuma: (1) o trilho colava na borda da janela enquanto
  a fila centrava na coluna, e a 1920px sobravam **285px de campo morto entre
  as duas** — o par passou a centrar junto, e o fio do trilho subiu para
  `--fio` porque virou a junta; (2) a medida de linha era **não-monotônica** —
  33ch a 900px, **16ch a 1090px**, 50ch a partir de 1340 —, ou seja, alargar a
  janela piorava a leitura. A prova agora **deita entre 761 e 1339px**, e
  nenhuma largura de 430 a 1920 fica abaixo de 49ch. No mesmo passe: a leitura
  do placar centrou na célula (as três ficavam 50–65% vazias) e a ficha parou
  de imprimir a chave do banco no campo Categoria (`nivel_baixo` → "Nível
  baixo") — o `<select>` do mesmo arquivo já escrevia o rótulo humano.
- **Passe de acabamento em 28/08**, a pedido do Pedro (*"o cabeçalho está longe
  da qualidade da landing"*), **sem tirar uma palavra da tela**. A diferença
  medida era de gramática: a landing usa razão **3:1** entre etiqueta (10,24px)
  e leitura (24–31px), e aqui 80% dos 106 blocos de texto viviam entre 10,5 e
  12,5px, com o maior tipo da tela em 28px. O que passou a valer: **chapa de
  duas camadas com gradiente** (a construção do `.instr` da landing) na placa
  do turno, no trilho e no item; o trilho deixou de ser quatro cards e virou
  **uma chapa dividida por corte gravado**; a leitura do placar foi a 2,5rem e
  o relógio da barra a mono branco de 1,05rem; e a rampa do item abriu para
  16/13/12,5/10,5. ⚠️ Dois defeitos antigos apareceram no caminho: o item era
  a última peça com `border` + `clip-path` (fio recortado nos chanfros, proibido
  desde 27/08) e **o número da régua vazava 23px da coluna** — resolvido pelo
  eixo variável do Martian Mono, que as cinco folhas carregam e nenhuma usava.
  Altura dos itens inalterada.
- **O mapa é peça fixa da tela desde 28/08**, não só do diálogo de despacho:
  ocupa o topo do trilho (que foi de 300 para 400px) com os chamados coloridos
  pelo relógio e os técnicos com GPS, e abre em tela cheia como **modo da
  peça** (o padrão do admin), nunca como segunda tela. O motivo é ordem da
  pergunta: no diálogo o mapa abria *depois* da escolha do chamado, um por vez,
  enquanto a decisão geográfica é da fila inteira. Backend intocado — a rota
  já devolvia as coordenadas.
- **Os pinos têm duas escalas desde 31/08**, e quem escolhe é a largura do
  **mapa** (medida no Leaflet), não a da janela: até 800px valem os 22 · 28 ·
  26px desenhados para a coluna do trilho; acima disso — tela cheia, ou a faixa
  abaixo de 1180 onde o trilho vira faixa horizontal — vão para 30 · 40 · 36.
  ⚠️ Regra de janela seria errada aqui: `--trilho-w` é fixo em 400px, então num
  monitor grande a coluna não muda de tamanho e o pino maior só empilharia os 86
  prédios. Detalhes em
  [painel-operador.md](../docs/modulos/painel-operador.md).
- ⚠️ **Estado do dado em produção (medido em 28/08):** 86/86 condomínios com
  coordenada, mas `chamados` **vazia** e `tecnico_localizacoes` com **3 linhas
  no total** (última de 17/08, dos 3 técnicos de 9 que têm login). **É estágio,
  não defeito** — o produto ainda não está em uso, confirmado pelo Pedro. O
  mapa foi desenhado contra a prévia, que é o cenário "em uso".
- **A regra da moldura (28/08, corrigindo o mesmo dia):** *moldura marca o que
  é único; o que se repete é superfície.* A construção do `.instr` da landing
  (anel de 1,5px + gradiente) tinha sido aplicada em tudo, e a primeira dobra
  ficou com **nove peças com anel** — quando tudo é peça usinada, o anel vira
  textura. Hoje só a placa do turno e o mapa têm moldura; item e listas do
  trilho são cor chapada. E a **Regra do Selo passou a valer para o botão**:
  só o item cujo relógio pede alguém agora tem "Despachar" em campo cheio.
- **Corte de simplificação, a pedido do Pedro** (*a tela será usada por pessoas
  mais velhas, com pouca familiaridade com computador*). O primeiro passe
  respondeu com **escala** e ele devolveu *"não mudou praticamente nada"* —
  **aumentar não é simplificar**; a pergunta é *o que sai da tela*. Feito até
  agora: o **item da fila** (28/08) de 3 colunas para 2, de 2 botões iguais
  para 1 botão + 1 link, de 15 peças na face para 10; o **trilho** (31/08) de
  4 peças por linha para 2 (nome · estado), sem o selo de iniciais e sem a nota
  "no mapa"; e o **placar de três números** (31/08), que **saiu da tela** —
  dois dos três eram repetição literal dos cabeçalhos de seção 40px abaixo, e
  "fora do prazo", o único que não era, desceu para esses cabeçalhos, onde
  passou a contar por seção em vez de um total único. O primeiro item subiu de
  y=225 para y=120. **Falta a ficha, o diálogo de despacho e "Já tem
  técnico"** — a fila e as pendências de copy estão em
  [active-work.md](active-work.md).
- ⚠️ **A engrenagem de fundo mudou de casa** (31/08), por dependência do
  placar — e a lição é a que vale reter: *quando a peça de fundo perde o lugar,
  a pergunta não é se ela sai, é onde o campo aberto foi parar.* A máscara em
  px do `.eng` a continha numa faixa **horizontal** (barra + placar + cabeçalho
  da fila) que caiu de 157px para 49, com a barra opaca por cima. Mas o campo
  aberto não sumiu — mas a resposta também não era a margem da janela, que foi
  a segunda tentativa e só existia acima de 1800px. **Hoje ela abraça o mapa**,
  a pedido do Pedro: `.eng` virou o RECORTE (a coluna do trilho, com
  `overflow:hidden`) e `.eng-roda` a peça, centrada no mapa. O que os dois
  arranjos anteriores tinham em comum era ancorar a peça na **janela**;
  ancorada no **conteúdo**, ela não encosta na coluna da fila em largura
  nenhuma — o dente na fresta entre cartões deixou de ser possível **por
  construção, não por calibragem** — e quem a corta por dentro é o mapa, que é
  opaco. **Não há máscara em px em lugar nenhum.**
  ⚠️ **Pré-requisito: `.trilho` perdeu o `background`**, que era `--mar-900`,
  a mesma cor do `body` — pintava por cima da peça sem mudar um pixel. Quem
  devolver aquele fundo faz a engrenagem sumir sem nenhum outro sintoma.
  ⚠️ **Some abaixo de 1180**, a quebra exata em que o trilho vira faixa.
- **A superfície tem DUAS telas desde 31/08** — a fila do turno e **Aprovados**
  (`/operador/painel/orcamentos`), que carrega a **mesma folha**. Nela, clicar
  no orçamento abre o chamado que o executa, já vinculado por
  `chamados.orcamento_id` (migration 079), com título e descrição
  pré-preenchidos a partir do próprio orçamento. O prédio vem do orçamento e
  nunca do corpo da requisição, a prioridade padrão é **P4** (serviço aprovado
  é trabalho agendado) e não há bump de recorrência. **Nenhum valor entra
  nessa tela** — o endpoint não devolve dinheiro.
  ✅ **As migrations 079 e 080 estão em produção** (conferido em 15/09/2026).
  A tela tem **quatro estados** por orçamento (livre · chamado aberto · chamado
  fechado · marcado à mão), e o que é marcado como feito **sai da lista** — com
  duas voltas: a faixa com "Desfazer" na hora, e a linha "N já feitos ·
  mostrar" no fim, permanente.
  ⚠️ **Aprovados está em REGISTRO DE LEITURA desde 31/08** — placa clara por
  orçamento, manchete com a palavra "aprovados" em âmbar, selo e botão âmbar.
  É a única tela desta superfície fora do registro de operação, e a fronteira
  d'A Regra da Superfície foi reescrita em `DESIGN.md` para dizer o que ela
  sempre quis dizer: o proibido é placa clara **disputando a tela** com
  conteúdo marinho ao lado, não placa clara permanente. A fila do turno
  continua marinho porque é tabela.
- **A evidência do item parou de desenhar ausência (31/08).** Reservatório mudo
  não desenha tubo: todos os mudos cabem numa linha, com os nomes preservados.
  Item de 4 caixas sem sensor: **222 → 189px** (a evidência, de 82 para 49). A trilha virou
  `minmax(320px,1fr)` (tubo de 156 → ~250px; saíram ~490px de campo morto), e o
  número do chamado e "Ver detalhes" encostaram na borda direita — a largura do
  item virou estrutura em vez de sobra.
- ⚠️ **Nunca rodou sob a role real** — não existe usuário `operador` em produção.
  Para olhar a tela sem sessão existe **`/dev/_operador-preview.html`** (rota
  `/dev/:arquivo` em `src/app.js`, **não registrada em produção**), com fixture
  cobrindo os quatro estados de técnico. Ela repete o `?v=N` do `operador.html`
  — bumpou um, bumpe o outro.
- ⚠️ **Todo `--ch` local é morto, nas cinco folhas** (medido em 27/08): o
  `var()` de uma custom property resolve onde ela é declarada, então `--corte`
  pega o `--ch` do `:root` e os filhos herdam o polígono pronto. Cada tela tem
  **um** chanfro, e a rampa do `DESIGN.md` não existe em superfície nenhuma.
  Consertar é nas cinco de uma vez; aqui só se alinhou o global (8 → 10px).

**Painel do cliente** — `public/cliente.html` + `cliente.css` + `cliente.js`

É a **v3**, implementada em 2026-08-14 a partir da comp
[`../docs/comps/painel-cliente-v3.html`](../docs/comps/painel-cliente-v3.html).
A v1 (13/08) foi rejeitada por manter a casca do admin — ver
[decisions.md](decisions.md). Fluxo e pegadinhas em
[painel-cliente.md](../docs/modulos/painel-cliente.md).

- **Folha autônoma no sistema "Chapa"**: `cliente.html` **não carrega
  `admin.css`**, em volume mais baixo que a landing. Era o defeito central — o
  painel do síndico não era inspirado no admin, era o admin.
- **O cabeçalho é o mesmo da landing**, desde 14/08 literalmente: tokens com os
  mesmos nomes e valores (`--barra-h`, `--area-max`, `--gut`, `--saida`),
  mesma quebra de 760px, `sticky` também no celular. O nome do prédio **não
  fica na barra** — é o `.placa-topo`, cabeçalho do instrumento. Mudou a barra?
  Mude em `landing.css` e `login.css` também.
- **Não há seções nem navegação.** Sumiram sidebar, colapso, topbar, KPIs,
  abas, buscas e tabelas. A página é: **a resposta** (uma frase + os
  reservatórios como prova + uma ação) ocupando a primeira tela, **a história**
  agrupada por dia abaixo, e um rodapé. Todo o resto abre como **ficha**
  (placa clara sobre o marinho): pedir ajuda, chamado, todos os reservatórios,
  reservatório e sua conta. **Nenhuma funcionalidade saiu.**
- **O veredito tem cinco ramos** (semtel → crítico → mudo → baixo → normal), e
  o ramo normal foi partido em dois: com chamado aberto aparece a **linha de
  atendimento**, com ponto azul e o título do chamado.
- **A prova são no máximo três colunas**, tenha o prédio 3 ou 30 reservatórios.
  O resto vira frase com a faixa real, que abre a lista completa.
- **Cilindro no desktop, coluna no celular.** Sem limiar desenhado dentro do
  tanque — ele vive no gráfico da ficha do reservatório. As faixas de 45%/20%
  são as do backend: mudou lá, muda na landing e aqui.
- **Sem ApexCharts**: o gráfico da ficha é SVG no próprio `cliente.js`.
- ⚠️ A **ponte de tokens** do admin (`--muted`/`--text`/`--accent`) **não
  existe mais** — o JS foi reescrito e não usa token do admin.
- ⚠️ **Alerta resolvido não aparece na história** — `/cliente/status` só
  devolve os abertos. É buraco conhecido, não bug.
- ⚠️ **`ja_avaliado` só vem do detalhe do chamado**: o painel busca os 3
  fechados mais recentes uma vez e guarda. Uma linha no SELECT da lista
  elimina isso (roadmap).
- ⚠️ **Nada foi verificado contra o backend real**; a validação foi em harness
  estático, contact sheet de 8 estados × 2 tamanhos (1920px e 390px).

**Orçamentos do cliente** — `public/cliente-orcamentos.{html,js}`, rota de
página `/cliente/painel/orcamentos?orc=N` 🟡 **no ar, nunca visto logado**

Segunda página do painel do cliente (21/08/2026), onde o síndico aprova, recusa
ou comenta um orçamento — antes a resposta voltava por telefone/WhatsApp e quem
registrava era o escritório.

- **É PÁGINA, NÃO MODAL.** Lista e documento são dois estados da mesma página,
  trocados por `history.pushState`. A v1, em fichas abertas por um card do
  painel, foi recusada: orçamento é documento que a pessoa lê, pensa e mostra
  para outra antes de responder — pede URL própria, rolagem inteira e o voltar
  do celular. Ver [decisions.md](decisions.md).
- **Material: papel.** Chapas claras sobre o campo marinho, ao contrário do
  painel, que é instrumento. Barra e rodapé seguem marinho, senão a pessoa acha
  que saiu do sistema. Usa a mesma `cliente.css` — é o mesmo produto, não um
  lugar novo.
- ⚠️ **A página não pode morar em `/cliente/orcamentos`**: as rotas de página
  são registradas antes do `app.use("/cliente", ...)` e ela sombrearia o `GET`
  da API de mesmo nome. Página é nome de tela, API é nome de recurso.
- ✅ **O cliente entra SEM SENHA** desde 25/08/2026 — e-mail + código de 6
  dígitos (`POST /auth/codigo` → `POST /auth/verify-otp`). O escritório cria o
  usuário com o e-mail, e o e-mail vira a credencial. Equipe interna segue com
  senha. Ver [../docs/modulos/autenticacao.md](../docs/modulos/autenticacao.md).
- ✅ **O login da tela de orçamentos é um cartão na própria página** desde
  25/08/2026 — não redireciona mais para `/login`. A URL com `?orc=N` fica na
  barra e o 401 no meio do caminho reabre o cartão. `GET /cliente/orcamentos`
  aberta no navegador redireciona 302 para a página, para não devolver
  `{"error":"Token ausente"}` em JSON cru.
- ✅ **O corte por inatividade respeita o cartão** desde 28/08/2026, e o
  conserto de 26/08 (adiar um tique de timer) **nunca funcionou**: os `defer`
  executam em ordem, mas o navegador ainda baixa o próximo, e nessa espera o
  timer roda — ganhava em 100% das cargas medidas. Esperar o `DOMContentLoaded`
  consertava esta tela e quebrava o painel (o `cliente.js` tomava 401 antes e
  mandava para `/login?motivo=expirado`). Hoje o corte é **síncrono** e a página
  declara a intenção por atributo — `data-corte="cartao"` no `<body>` —, que
  está no DOM antes de qualquer `defer` e não esbarra na CSP (`script-src
  'self'` mata `<script>` inline **em silêncio**). Ver
  [../docs/modulos/autenticacao.md](../docs/modulos/autenticacao.md).
- ✅ **Sessão nova não morre com carimbo de sessão velha** desde 28/08/2026.
  `tg_ultima_atividade` só é apagado pelo próprio corte, e nenhum caminho de
  login carimba: quem saía num dia e entrava no outro tinha a sessão nova morta
  na primeira tela — no painel virava salto para `/login`, aqui virava o cartão
  pedindo o e-mail logo depois de entrar (foi o sintoma relatado). O `expirou()`
  ignora carimbo anterior ao `iat` do JWT. **O conserto fica no
  `inatividade.js`, não espalhado** pelos 13 pontos que gravam ou apagam sessão
  — o `_concluirEntrada`, escrito depois, já tinha esquecido de carimbar.
- ✅ **Quem já tem sessão não vê a tela de login** desde 01/09/2026. O sintoma
  relatado era "o PWA desloga quando fecho a página", e **não era isso**: o token
  seguia vivo no `localStorage`. O `start_url` do manifest é lido uma vez, na
  instalação, e valia `/login` para todo mundo até 31/08 — o ícone antigo abre
  ali, e o `login.js` só redirecionava **depois** de um POST. Agora ele confere
  token + `exp` + `role` no carregamento e salta com `location.replace`. **As
  guardas (`?motivo=` na URL e `exp` no futuro) existem contra loop**
  login↔painel, não por precaução. O carimbo de inatividade **não** é reconferido
  ali de propósito — seria uma segunda cópia dos 30 minutos. Ver
  [../docs/modulos/autenticacao.md](../docs/modulos/autenticacao.md).
- ✅ **A resposta do cliente é uma PENDÊNCIA COM BAIXA** desde 26/08/2026
  (migration 078). Abrir a ficha marca `resposta_vista_em` (quem abriu), mas
  quem apaga o aviso é a baixa explícita — `resposta_tratada_em`, botão na
  própria ficha, com "Reabrir". A pendência aparece em três lugares: faixa no
  topo, selo na linha do orçamento e ponto no card do condomínio. **Antes era
  só a faixa, e o primeiro clique a matava** — ver
  [decisions.md](decisions.md).
- ⚠️ **Nada aqui pode ser `<a href>` para rota autenticada.** O `authRequired`
  lê só o header `Bearer`; não há cookie de sessão. Foi assim que o botão do
  PDF nasceu quebrado (consertado em 24/08 — ver
  [../docs/changelog.md](../docs/changelog.md)).
- ✅ **O convite no e-mail está LIGADO** desde 25/08/2026 —
  `ORCAMENTO_LINK_PAINEL` virou kill-switch (`=0` desliga). Com link, o e-mail
  **não leva o PDF anexado**: o documento está aqui, e o anexo competindo com o
  botão fazia o síndico ler e nunca responder. Sem login no painel, o e-mail
  sai com o PDF como antes.
- ✅ **Migration 074 aplicada em produção** em 24/08/2026.
**Tela de login** — `public/login.html` + `login.css` + `login.js`
- Desde 2026-08-13 segue o sistema **"Chapa"** da landing (split screen,
  marinho + `#fbb329`, chanfro de 45°), **não** o âmbar do painel: `/login` é a
  costura entre o site e o painel e não pode parecer outra empresa.
- ⚠️ `login.css` **duplica** os tokens da landing de propósito (as páginas não
  compartilham CSS). Mudou a paleta? Mude nos dois.
- **Identifier-first desde 25/08/2026:** a tela pede o e-mail, pergunta ao
  `POST /auth/metodo` qual é o campo seguinte e mostra só ele — senha para a
  equipe interna, código para o cliente. Saiu o botão "Sou do condomínio —
  entrar sem senha": ele obrigava a pessoa a se classificar dentro da nossa
  modelagem de dados. E-mail confirmado vira etiqueta gravada (`.identidade`)
  com um "trocar" ao lado. **Separar os painéis em domínios diferentes foi
  avaliado e descartado** — ver [decisions.md](decisions.md).
- ⚠️ Os três passos (email/senha/OTP) alternam por atributo `hidden`, nunca por
  `style.display`, e `required` acompanha a visibilidade do campo. Detalhes em
  [autenticacao.md](../docs/modulos/autenticacao.md).
- ⚠️ A foto do painel (`public/fotos/reservatorios.jpg`) tem a marca do
  **fabricante do tanque com telefones legíveis** no canto superior esquerdo —
  o enquadramento corta esse canto de propósito.

**Segurança & operação**
- Envs obrigatórias em produção (JWT_SECRET, CORS_ORIGINS) com `process.exit(1)`.
- RBAC com **5 roles ativas**: **admin** (master — tudo), **gerente** (operação
  do negócio, sem as partes irreversíveis), **operador** (Monitor + Chamados +
  config "conta"), **tecnico**, **cliente**. `admin_viewer` continua no CHECK do
  banco mas está **morto** — sumiu de `src/`, quem tiver essa role toma 403 no
  painel inteiro.
- **Três níveis no painel** (jul/2026): `adminOnly` (admin+gerente+operador) ·
  `gestaoOnly` (admin+gerente) · `masterAdminOnly` (só admin). Divisão em
  [autenticacao.md](../docs/modulos/autenticacao.md).
- **A restrição do operador é real desde 27/08/2026** — 49 rotas trocaram
  `adminOnly` por `gestaoOnly` (orçamentos, O.S., relatórios, contratos,
  conversas do WhatsApp, `GET /admin/usuarios`, geocoders) e o `operador` saiu
  de `equipeInterna` (equipamentos). **Contratos e Dashboard saíram do menu dele
  junto** — o perfil ficou em quatro telas: Alertas · Chamados · Telemetria ·
  Mapa, mais a aba "Conta". Sobram 24 rotas, contra 118 bloqueadas. Detalhe em
  [autenticacao.md](../docs/modulos/autenticacao.md).
- **O operador tem painel próprio desde 27/08/2026** — `/operador/painel`, a
  *fila do turno*: um endpoint (`GET /operador/fila`) monta a tela inteira com
  o SLA já calculado no servidor, e a ordem é o prazo que estoura primeiro.
  Arquivos próprios (`public/operador.html/.js/.css`), sem importar `admin.js`.
  Com ele o perfil passa a alcançar **25 rotas**. Fluxo em
  [painel-operador.md](../docs/modulos/painel-operador.md).
- **O pino de técnico do mapa do operador é o do admin desde 01/09/2026** —
  gradiente, anel branco, glow e pulse do `.tec-pin`, mais o estado **"sem
  sinal"** (GPS parado há 10 min) que a tela não tinha. ⚠️ A paleta das duas
  telas **já era idêntica**: o que divergia era a presença do técnico, que
  usava `--fio-forte` e ficava menos visível que os 87 prédios de fundo.
  Detalhe em [painel-operador.md](../docs/modulos/painel-operador.md).
- **O mapa do operador reenquadra até o operador mexer (01/09/2026)** — era
  "uma vez por carregamento", e numa tela aberta o turno inteiro isso deixava a
  vista decidida pelo estado das 8h. ⚠️ Sintoma real: técnico entrou em campo
  às 12h53 a 7,84 km do centro da carteira, numa coluna que alcança ±7,01 km —
  o pino era desenhado a cada ciclo mas ficava 830 m fora da borda, e só F5 ou
  a tela cheia o traziam de volta. Agora trava no **gesto** (`_operadorMexeu`),
  não no primeiro ciclo.
- **Chamado novo foca o mapa e abre balão (01/09/2026)** — `flyTo` até o prédio
  mais um popup com prioridade, relógio, descrição e o botão de despacho. O
  gatilho é o `_novos` que já destacava o item na fila; é a **única** coisa que
  passa por cima do `_operadorMexeu`, interrompe uma vez e foca só no mais
  urgente quando entram vários. ⚠️ `L.popup` solto, nunca `bindPopup` — ele
  brigaria com o clique de despacho do pino.
- **Configurações dinâmicas** editáveis pelo admin (whitelist `CHAVES` em
  `config.service.js`) — intervalos de job, modelo IA, timeouts, sem deploy.
- Email de alerta crítico (Resend).
- Cache em 3 camadas documentado (ver [`../CLAUDE.md`](../CLAUDE.md)).
- **Área segura do iOS tratada nas cinco superfícies instaláveis** (18/08/2026; painel do operador em 27/08): admin, painel do cliente, login, painel do operador e app do técnico. A pegadinha
  é que `env(safe-area-inset-*)` só devolve valor com `viewport-fit=cover` no
  `<meta viewport>`. Mecanismo em [`../docs/arquitetura.md`](../docs/arquitetura.md). ⚠️ Não verificado em
  iPhone — não há aparelho iOS no ambiente.

## Banco de dados

- `database/schema.sql` tem o schema base (condominios, reservatorios, leituras,
  alertas, usuarios, login_codes, trusted_devices).
- **Toda a evolução está em `migrations/001..073`** (WhatsApp, mapa, chamados,
  técnicos, O.S., orçamentos, SLA P1-P4, planos, contratos, state machine, etc.).
- **FK de autoria → `usuarios` sempre com `ON DELETE` explícito** (073, 19/08/2026):
  sem cláusula o Postgres assume `NO ACTION` e a remoção do usuário quebra com
  `23503`. Regra e tabela de padrões em
  [`../docs/banco-de-dados.md`](../docs/banco-de-dados.md), seção "Remoção de usuário".
- **"Só o total" no orçamento** (21/12/2026): total manual esconde o preço por
  item no PDF **e** no painel do cliente (a rota manda `valor_unitario: null`).
  Ver [`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).
- **Desconto em cima do "só o total"** (21/12/2026, migration 124):
  `orcamentos.desconto_base` = valor digitado antes do desconto; o PDF e o
  painel mostram Subtotal / Desconto / Total sem preço por item. Ver
  [`../docs/modulos/orcamento-documento.md`](../docs/modulos/orcamento-documento.md).
- Aplicar com `node scripts/migrate.js NNN_nome.sql` (lê `DATABASE_URL`).
  `migrations/migrate.js` em `scripts/`.
- Scripts utilitários: `limpar-dados-teste.sql`, `restaurar-defaults.sql`.
- **Banco de teste:** `scripts/seed-teste.js` monta o mínimo (admin, técnicos,
  condomínios, planos) e `scripts/seed-cenario-telemetria.js` dá variedade à
  telemetria do condomínio DEMO — sem ele os 4 reservatórios ficam todos
  offline com o mesmo `last_seen`. Os dois recusam rodar em produção
  (`src/db-url.js`). Ver
  [`../docs/modulos/painel-cliente.md`](../docs/modulos/painel-cliente.md).

> ⚠️ Há **duas** pastas de migrations: `migrations/` (numeradas 001-044, atuais)
> e `database/migrations/` (datadas, do schema original de 2026-03/04). As ativas
> são as numeradas.

### 🟡 Agenda da empresa, fase A (18/11/2026)

Na mesma branch do redesenho. `#/agenda` junta compromissos lançados à mão
(com repetição), retornos de O.S., contratos terminando, preventivas do mês e o
faturamento dos contratos do Omie, que é só acompanhado (o Omie já emite as
notas). Migration 092 aplicada só em teste. Ver
[agenda.md](../docs/modulos/agenda.md).

## Meta Tech Provider — preparação em 24/11/2026

App `1164344609652756`, portfólio `2878574109191669`; adesão independente e empresa em análise. Páginas de privacidade/exclusão e roteiro de dois vídeos preparados localmente; publicação e gravações pendentes. Sem mudança de banco. [Fluxo e critérios](../docs/modulos/meta-tech-provider.md).

### Meta — páginas no ar em 24/11/2026

Commit `8f212a8` publicado, páginas de privacidade/exclusão HTTP 200 e links salvos na Meta. Destinatário de teste confirmado. Consentimento final restrito à Test Messaging Account aguarda autorização; sem token ou mensagem enviados até este registro. [Estado e próximos passos](../docs/modulos/meta-tech-provider.md).

### Roteiro do técnico só com o mês atual (24/11/2026)

`GET /planos-manutencao/meu-roteiro` não traz mais o ciclo do mês seguinte: a
janela de 7 dias para no fim do mês. Sem migration. Em produção, o roteiro do
José Glebson cai de 22 para 3 prédios (os de novembro com chamado aberto).
[Detalhe](../docs/modulos/app-mobile.md#o-roteiro-não-mostra-o-mês-que-vem-24112026).

### App: O.S. sem perda de campo e com conferência da assinatura (26/11/2026)

Corrente aceita vírgula (antes ia vazia); auto-save com um PATCH por vez e
sem vazar pendente entre O.S.; `touchcancel` fecha o traço; antes de finalizar
aparece a assinatura salva com "Está boa, finalizar" / "Assinar de novo". Só
no APK novo. [Detalhe](../docs/modulos/app-mobile.md#preenchi-certo-e-gravou-só-uma-parte-26112026).

### App do técnico com estrutura nova, versão 1.1 (26/11/2026)

Abas Hoje · Mês · Histórico · Conta; chamado pelo problema com contato e última
visita; O.S. em quatro etapas. Campos novos nas rotas do técnico, sem
migration. Só no APK 1.1. [Detalhe](../docs/modulos/app-mobile.md#a-estrutura-nova-do-app-26112026).

### Financeiro pelo caminho do dinheiro (30/11/2026)

Visão geral · Faturar · Notas · A receber · A pagar, com o mês. O lote dos
contratos virou página (Faturar), a lista de notas passou a ter as de
contrato, e o A receber junta atrasados, a vencer e avisos. Sem migration;
rota nova `GET /admin/financeiro/resumo`. No ar desde 30/11 (`f3aef97`).
[Detalhe](../docs/modulos/redesenho-admin.md#financeiro-pelo-caminho-do-dinheiro-30112026).

### Lote: ocultar e encerrar no Omie (30/11/2026)

"Ocultar" tira o contrato do lote só no sistema; "Encerrar no Omie" muda a
situação dele lá para 99. Aviso de nota em dobro chega desmarcado. Migration
112. [Detalhe](../docs/modulos/omie-integracao.md#2c-resolver-sem-abrir-o-omie-ocultar-e-encerrar--no-código-30112026-migration-112).

### Nota é nota: tabela própria (07/12/2026, migrations 120 e 121)

✅ **No ar em 09/12/2026** (`8108da6`; 120 e 121 em produção).

A nota fiscal deixou de morar em colunas de `orcamentos`: tabela `notas`
(`orcamento_id` opcional e único), `nota_linhas` (itens da nota sem
orçamento) e `nota_boletos`; títulos e avisos com `nota_id`. Não existe mais
orçamento falso `origem = 'nota'`: o técnico e o cliente nunca veem nota. A
página abre pela nota (`/admin/notas/:id`); o front lê as notas de `_nfData`.
[Detalhe](../docs/modulos/nota-fiscal.md#nota-é-nota-tabela-própria-07122026-migrations-120-e-121).

### Nota sem orçamento (30/11/2026)

(Onde mora: substituído pela tabela `notas`, acima.)
"Nova nota" no Financeiro: registro `orcamentos` com origem `nota` (NT-…), o
editor de itens e a página da nota de sempre, tudo no Financeiro. O cliente
não vê. Migration 113. [Detalhe](../docs/modulos/nota-fiscal.md#nota-sem-orçamento-30112026-migration-113).
**Desde 02/12/2026 em uma página:** "Nova nota" abre a nota em branco (prédio
e itens ali, nada gravado até salvar); o rascunho mora em Notas → Rascunhos e
não conta como aprovado sem nota. [Detalhe](../docs/modulos/nota-fiscal.md#em-uma-página-02122026).

### Itens editados só na nota (30/11/2026)

"Editar na nota" no papel da nota: descrição, serviços, quantidade e unitário
mudam na nota sem tocar o orçamento (`nota_rascunho.itens_editados`). O total
da nota vira a soma editada; se o orçamento mudar, a edição deixa de valer e a
página avisa. Sem migration. Nenhuma nota real emitida com edição ainda.

### E-mail do cliente novo do Omie (30/11/2026)

A página da nota procura o cliente no Omie pelo CNPJ quando o prédio ainda não
tem o código, grava o código e traz os e-mails (antes só na emissão, e a
primeira nota de cliente novo saía "sem e-mail"). Caso LK2.
[Detalhe](../docs/modulos/nota-fiscal.md#cliente-no-omie).
[Detalhe](../docs/modulos/nota-fiscal.md#itens-editados-só-na-nota-30112026).

### O.S.: o que foi feito é obrigatório (30/11/2026)

Finalizar exige Observações com pelo menos 10 caracteres (servidor e app). No
servidor vale para todos já; no app, a seção marcada como obrigatória só chega
com APK novo. [Detalhe](../docs/modulos/ordens-servico.md#o-que-foi-feito-é-obrigatório-30112026).

### Condomínio de demonstração (02/12/2026)

`scripts/demo-reuniao.js --prod` cria um prédio de mentira que o próprio
servidor alimenta (config `demo.condominio_id`), sem alerta, chamado nem
preventiva; `--apagar` remove. Desde a tarde de 02/12, o admin esvazia um
reservatório ao vivo (admin novo: Configurações → Operação → Demonstração), o
que abre alerta e chamado sem e-mail, e o prédio tem 3 orçamentos `DEMO-…`.
No fim do dia o fluxo foi revisto do clique ao painel da síndica: título
`[AUTO]` traduzido, "Abrimos um chamado e a equipe já foi avisada", a frase do
baixo sem "a bomba costuma repor sozinha" (recusada pelo Pedro), Cisterna em
64–76%. [Detalhe](../docs/modulos/condominio-demonstracao.md).

### Painel do cliente: instrumento grande (02/12/2026)

A prova virou **um** reservatório (o pior) grande, com número enorme, frase de
ritmo da última hora e, quando a conta é confiável, "dura cerca de X" ou
"cheia em cerca de X" (`src/services/ritmo.service.js`, campo `ritmo` em
`GET /cliente/status`). Os outros saem em texto numa faixa no pé da placa.
[Detalhe](../docs/modulos/painel-cliente.md#a-prova-é-um-reservatório-os-outros-são-texto-02122026).

### Lote: contrato suspenso depois de cobrar (03/12/2026)

"Preventivas sem contrato no Omie" não lista mais a preventiva cujo mês já foi
cobrado (lote ou tela do Omie) e diz o motivo de cada linha. O contrato que
cobrou e ficou suspenso/encerrado ganha o aviso `suspenso`. Sem migration.
[Detalhe](../docs/modulos/omie-integracao.md).

## Bot: proteções e Luna low — implementação local (03/12/2026)

O atendimento distingue dado indisponível de bomba desligada, preserva atualização das leituras e atende demandas curtas. Resumo, aceite e recibo são controlados pelo servidor; falhas não declaram execução. O roteiro padrão e as regras obrigatórias incorporam as lições de fontes, escopo e confirmação do Petzu, adaptadas à triagem predial. GPT-6 Luna low disponível no painel novo via Responses API, preservando a escolha atual. Sem migration, deploy ou mudança de produção nesta rodada. Testes simulados no arquivo `whatsapp-protecoes-luna.test.js`; validação real posterior registrada abaixo. Ver [detalhes](../docs/modulos/whatsapp-ia.md#proteções-do-atendimento-e-gpt-6-luna-low-03122026).

Validação: 187 verificações aprovadas — 32 locais (incluindo transporte simulado do SDK Responses) + 155 no banco de teste: confirmação 41/41, falhas 14/14, escalação 19/19, segurança/envio 35/35, coexistência 33/33 e ficha do condomínio 13/13. A primeira rodada de segurança revelou duas regressões; após corrigir avanço do cadastro e validação da busca vazia, a repetição passou. IA, Meta e e-mail foram simulados; não houve chamada ao modelo real. Sintaxe e diff conferidos.

Complemento após configurar OPENAI_API_KEY: chave validada com o GPT-6 Luna low real. Passaram o teste de duas chamadas com ferramenta fictícia e seis cenários usando o prompt atual (emergência P1, chamado com confirmação, orçamento, pedido de humano, tentativa de extração do prompt e telemetria sem leitura). Banco, registros e histórico foram simulados; nenhum WhatsApp foi enviado. É uma amostra de comportamento, não garantia contra todos os erros. Sem deploy ou alteração da seleção em produção.

## Menu inicial do WhatsApp — local (03/12/2026)

Lista opcional com quatro opções (suporte/chamados, orçamento, financeiro, telemetria), exibida na saudação inicial ou por pedido de menu. Texto livre e urgências seguem à IA; financeiro entra na fila humana existente. Cliques e números no contexto do menu são tratados pelo servidor. Sem opção de atendente na lista, conforme pedido do usuário. Sem migration, deploy ou envio real. Ver [implementação e validação](../docs/modulos/whatsapp-ia.md#menu-inicial-opcional-03122026).

Validação do menu: 219 verificações aprovadas — 26 casos do menu sem serviços externos, 32 regressões locais das proteções/Luna, 6 casos SQL/recibos do menu no banco de teste e 155 regressões anteriores do WhatsApp (41 confirmação, 14 falhas, 19 escalação, 35 segurança/envio, 33 coexistência, 13 ficha). Meta, IA e avisos foram simulados nesta rodada; os dados fictícios do banco foram removidos. A lista final tem quatro opções, sem atendente. Sintaxe e diff conferidos; sem deploy ou envio a contato real.

## Telemetria comercial: apresentação e pessoa real (03/12/2026)

No código local, conhecer/contratar telemetria envia o PDF oficial e transfere à fila humana, inclusive fora do menu. Não exige coleta comercial nem cria orçamento nesse fluxo. Upload autenticado, mídia isolada por número/credencial/hash, recibo e tratamento de falhas. Prompt padrão revisado; regras obrigatórias reforçam a política mesmo com personalização antiga. Sem migration ou alteração de produção nesta rodada. Ver [fluxo](../docs/modulos/whatsapp-ia.md#apresentação-de-telemetria-e-roteiro-revisado-03122026).

Validação final do fluxo e roteiro: 235 verificações aprovadas — 73 locais (8 de mídia, 31 de menu e 34 de proteções/Luna) e 162 no banco de TESTE (7 de menu/recibos, 41 de confirmação, 14 de falhas, 19 de escalação, 35 de segurança/envio, 33 de coexistência e 13 de ficha). Meta e avisos simulados; dados fictícios removidos. Também passaram 8/8 cenários com GPT-6 Luna low real, usando banco e documentos simulados. Sintaxe e diff conferidos. Nenhum PDF/WhatsApp foi enviado a contato real; sem deploy nesta sessão.

## Filtros das listas (07/12/2026) — no ar (8ade256)

Botão **Filtros** em todas as listas do molde e no Atendimento (chamados e
conversas), com etiquetas removíveis e "Limpar tudo"; até 4 chips à vista e o
resto no "Mais". As telas abrem **sempre em "Todos"**; visão, busca e filtros
valem durante a visita e o menu zera. Sem migration. Ver
[Redesenho do admin](../docs/modulos/redesenho-admin.md#filtros-das-listas-07122026).

## Mapa da carteira em Condomínios (10/12/2026) — no ar (2d040fe)

O mapa saiu do Monitoramento e virou o modo **Mapa** da tela Condomínios
("Lista | Mapa", `admin-condo-mapa.js`):

- **O pino conta a situação do cliente inteiro** (a fila da Hoje mais a
  preventiva atrasada), no formato "gota".
- **Lista e mapa andam juntos**, e a ficha resumida abre ao lado do mapa.
- **O fundo é vetorial**, MapLibre + OpenFreeMap (carregado só quando o mapa
  abre), com reserva automática no Esri/Leaflet.
- **O Monitoramento ficou só com a água**, com um botão "Ver no mapa".

Sem migration. Ver [Redesenho do admin](../docs/modulos/redesenho-admin.md#o-mapa-vira-a-visão-da-carteira-em-condomínios-10122026).

## Turno do operador com mapa vetorial e gota (10/12/2026) — local, sem commit

O mapa do Turno e o do despacho usam o fundo vetorial (`mapa-fundo-vetorial.js`,
uma camada por baixo do Leaflet, com o Esri de reserva). Os pinos viraram a
gota, nas cores do relógio e da banda. Ver
[painel-operador.md](../docs/modulos/painel-operador.md#mapa-vetorial-e-pino-gota-10122026).
