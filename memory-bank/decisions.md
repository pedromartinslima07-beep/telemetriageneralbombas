---
tags:
  - projeto
  - contexto/decisoes
aliases:
  - Decisões Arquiteturais
---
# Decisões Arquiteturais

Decisões deliberadas tomadas ao longo do projeto. Cada uma custou tempo ou foi
tomada conscientemente — não reverter sem motivo. Este arquivo é a fonte
canônica do "porquê"; o "o quê" está em `../docs/` e em [`current-state.md`](current-state.md).

## Stack e frontend

- **HTML/CSS/JS puro, sem framework/build.** Backend Express serve o frontend
  como estático. Decisão explícita: **não migrar para Next/React/Vite**, nem em
  redesigns. ApexCharts/Chart.js/Leaflet/Lucide vêm como arquivos locais em
  `public/static/`.
- **App mobile = Capacitor sobre HTML/CSS/JS puro** (`app/public/`). Em dev o
  Express serve `/app/*`; em prod o Capacitor empacota e faz fetch direto ao
  backend (capacitor://). Reusa tokens e componentes de `public/admin.css`.
- **Visual "Mission Control" único.** Brand amber (`--accent: #f0b014`). Toda
  tela herda a paleta dark do admin — **nunca criar paleta paralela**. Redesigns
  adaptam a referência visual ao Mission Control já implementado (preservar
  cores, performance de animação, logos, padrões de polling).
- **A fronteira não é "público × painel"; é "cliente × operação"
  (revisado em 2026-08-13).** `public/landing.css` nunca herdou nada de
  `admin.css`, e o motivo original continua de pé: o `#f0b014` do admin é a
  **interpretação interna** da marca, e em material voltado ao cliente vale o
  `#fbb329` institucional (ver `PRODUCT.md`).

  O que estava **errado** era onde a linha passava. Ela dizia "landing de um
  lado, todo painel do outro" — e com isso o **painel do cliente** ficava do
  lado do admin. Resultado: o síndico saía de uma landing marinho, passava por
  um login marinho e caía num painel preto e âmbar, que parecia outra empresa.
  O Pedro pegou esse degrau duas vezes: primeiro no login (11/08) e depois no
  painel (13/08).

  A linha agora separa **quem é o leitor**:
  - **Sistema "Chapa"** — landing (`/`), login (`/login`) e **painel do
    cliente** (`/cliente/painel`). Marinho + `#fbb329` + chanfro de 45°.
  - **Sistema "Mission Control"** — painel admin e app mobile do técnico.
    Âmbar `#f0b014`, dark, densidade de operação. Segue **separado, por
    decisão** — não é dívida a ser paga unificando.

  ⚠️ A regra "nunca criar paleta paralela" continua valendo **dentro de cada
  sistema**. E as três superfícies Chapa **duplicam os tokens de propósito**
  (`landing.css`, `login.css`, `cliente.css`): são páginas servidas
  separadamente, que não compartilham CSS. Mudou a paleta? Mude nos três.

- **O painel do cliente carregava o `admin.css` — e esse era o defeito
  (2026-08-13).** O Pedro pediu o redesenho dizendo *"o principal problema foi
  tentar copiar o painel de admin"*. O diagnóstico dele estava certo, e o
  problema era mais fundo que aparência: o painel **não era inspirado** no
  admin, ele **era** o admin — 265 KB de `admin.css` mais 385 linhas de
  override. Três consequências que valem como lição geral:
  1. **Acoplamento invisível.** Toda evolução do admin caía no painel do
     síndico sem ninguém pedir nem revisar. O salto de `?v=159` para `?v=189`
     entregou 30 versões de mudanças de uma vez, e ficou meses como pendência
     de "passada visual" que nunca aconteceu.
  2. **A arquitetura de informação veio junto com o CSS.** O admin tem
     *Dashboard* **e** *Telemetria* porque olha N condomínios. O cliente tem
     um — e as duas seções mostravam os mesmos 3–5 reservatórios duas vezes,
     com componentes diferentes para o mesmo dado. Copiar a folha de estilo
     trouxe a estrutura de navegação de brinde.
  3. **O tom veio junto também.** "LIVE", "Severidade", "Aberto há", rótulo de
     KPI a 9px no celular. Densidade de quem olha carteira, para quem quer
     saber se pode dormir.

  A correção não foi repintar: foi **desacoplar**. `cliente.css` virou folha
  autônoma, mantendo os ~225 nomes de classe que o `cliente.js` emite — trocou
  o mundo sem tocar no contrato de markup. Detalhe em
  [`../docs/modulos/painel-cliente.md`](../docs/modulos/painel-cliente.md).

- **Trocar o mundo visual não é reimaginar — a v1 do painel do cliente foi
  rejeitada por isso (2026-08-13).** Na mesma sessão em que o painel saiu do
  `admin.css`, entreguei uma v1 que trocou a paleta, fundiu duas seções e pôs
  uma linha do tempo numa delas — **mantendo a casca inteira do admin**:
  sidebar com colapso, topbar com avatar e botão de atualizar, fileira de
  cards de KPI, lista+detalhe com abas, busca e tabelas. O Pedro recusou:
  *"ficou parecido com o painel admin só que pior"*, *"o menu colapsável não
  funciona tão bem quanto no admin"*, *"o que parece que mudou de fato é o
  visual, e achei muito poluído"*.

  Três lições, e as três são gerais:
  1. **Reimaginação parcial é repintura.** A skill escolheu a estrutura de uma
     seção; eu não questionei se o painel devia ter navegação, KPIs, abas ou
     tabelas. Governou uns 30% da superfície e o resto ficou sendo o admin.
  2. **Herdar a casca herda a acusação.** Enquanto sidebar, topbar e KPIs
     estiverem lá, é irrelevante que a paleta tenha mudado — o usuário lê
     "mesmo painel, outra cor".
  3. **Volume é parte da linguagem.** Importei o mundo "Chapa" da landing com o
     volume dela: anel âmbar, marcas tracejadas, etiqueta mono em tudo. A
     landing é peça de venda e pode ser alta; o painel é onde o síndico vem se
     acalmar. Mesma língua, volume errado — e isso lê como "poluído".

- **A direção aprovada do painel do cliente: "a resposta, não o painel"
  (2026-08-13).** A primeira tela inteira é **uma frase** que qualquer pessoa
  entende sem legenda ("Tem água."), com os reservatórios ao lado como prova e
  **uma** ação. Abaixo, a história do prédio contada como um humano contaria,
  onde cada linha abre a ficha do chamado, e o PDF no fim.

  **Alertas e chamados deixam de ser lugares.** Não há navegação: o que
  acontece agora está na frase, o que já aconteceu está na história, o detalhe
  abre por cima. Isso remove sidebar, colapso, topbar, KPIs, tabelas, abas e
  buscas de uma vez — e é essa remoção, não a paleta, que separa este painel do
  admin.

  Comp aprovada como norte em
  [`../docs/comps/painel-cliente-v2.html`](../docs/comps/painel-cliente-v2.html),
  refinada até a
  [`v3`](../docs/comps/painel-cliente-v3.html) e **implementada em 14/08**;
  estratégia durável em `.impeccable/surfaces/public-cliente-html.md`.

- **Onde moram os órfãos: tudo que sobrou virou ficha (2026-08-14).** Tirar as
  seções deixou sem casa a troca de senha, a avaliação do atendimento, o
  cliente sem telemetria e o histórico com períodos. A resposta **não foi criar
  seção nenhuma**: o "Sair" solto no topo virou o **nome do síndico**, que abre
  a ficha *Sua conta*; a avaliação foi para o **pé da ficha do chamado** (nada
  de modal sobre modal, que era o vício do admin); o cliente sem telemetria
  virou **a mesma tela com outra resposta**, não tela de exceção; e o histórico
  com períodos vive na ficha do reservatório — que é, não por acaso, o único
  lugar de onde o `device_id` exigido por `/relatorio/pdf` tem como sair.

- **A prova são três colunas, no máximo (2026-08-14).** O Pedro recusou a faixa
  de onze tubos: *"não gosto muito como é mostrado muitos reservatórios"*. O
  diagnóstico é o mesmo da v1 — onze colunas iguais lado a lado **voltam a ser
  um gráfico de barras**, e o síndico não audita onze números: ele quer saber
  se algum é problema. Aparecem os que estão fora do normal ou, se está tudo
  normal, os três mais baixos; o resto vira uma frase com a faixa real. Ganho
  colateral: **o layout deixou de ter uma variante** — sumiram o modo "muitos",
  a grade de auto-fit e as regras móveis dela.

- **O contraste mora no CLIQUE, não no scroll (2026-08-14).** Eu levei a
  história para placa clara e o Pedro recusou: uma seção clara no meio da
  rolagem parte a página em dois sites. Mas o diagnóstico dele era outro —
  *"a tela toda ser azul, sem contraste"* — e o lugar certo eram **as fichas**.
  Regra que ficou: o painel em repouso é marinho do topo ao rodapé, e **toda
  ficha é placa clara**. O contraste acontece no momento em que ele age; a tela
  de descanso continua descansando. É também o destino dos tokens
  `--atencao-t`/`--risco-t`/`--normal-t`, que existiam sem uso desde a v1.

- **O cilindro voltou, mas reproporcionado (2026-08-14).** Ele tinha saído na
  v1 por ser componente do admin. Num estudo lado a lado
  ([`../docs/comps/reservatorio-estudo.html`](../docs/comps/reservatorio-estudo.html))
  com as mesmas três leituras em três candidatos, o Pedro escolheu o cilindro:
  a elipse da superfície dá ao nível uma linha grossa e inclinada, e o anel
  âmbar ou vermelho é muito mais visível que o fio de 2px da coluna chata. O
  desenho não serve para cravar valor — o número faz isso — serve para dizer
  *muito / pouco / crítico*.
  ⚠️ **Nenhum limiar é desenhado dentro do tanque.** Faixa preenchida dá uma
  borda reta atravessando um corpo curvo (num cilindro, plano horizontal é
  elipse); e mesmo a elipse tracejada, que consertava a geometria, saiu porque
  o limiar já está dito **três vezes** na mesma tela. Régua que ninguém mede é
  ruído, e ruído na primeira tela derrubou a v1.

- **O que não se afirma vale mais que o que se afirma (2026-08-14).** Duas
  frases da comp foram amaciadas na implementação, pela regra de que nenhuma
  frase pode afirmar mais do que o dado sustenta: *"Nossa equipe já foi
  avisada"* virou *"é avisada automaticamente quando um sensor para de
  responder"* (o alerta existe; o chamado nem sempre), e a linha de atendimento
  passou a **citar o título do chamado** — sem isso, num prédio com sensor mudo
  e um chamado aberto sobre outra coisa, "Marcos está atendendo" seria lido
  como "alguém já está cuidando do sensor". Não está.

- **O trecho aproveitável da v1: a linha do tempo.** A ideia de que o painel é
  cronológico sobreviveu à rejeição e virou a metade de baixo da v2. O motivo
  de produto continua valendo: o síndico não tem só o problema de *"está tudo
  bem agora"*, ele tem o de **prestar contas na assembleia**, e o painel antigo
  jogava fora toda a temporalidade menos um gráfico.
  ⚠️ **Alerta resolvido não entra na linha**, porque `/cliente/status` só
  devolve os abertos. Ficou o buraco honesto em vez do evento fabricado; a
  saída (campo `alertas_recentes`) está no roadmap.
- **Direção visual da landing: "Chapa" (2026-08-11).** A primeira versão foi
  construída como um **demonstrativo de despesas de condomínio** (folha de
  papel, tabela de conta com a linha do caminhão-pipa grifada, carimbo
  "documento ilustrativo") e foi **rejeitada pelo Pedro**. A lição não é sobre
  acabamento: o conceito se sustentava descrito em texto e não sobrevivia como
  imagem — virava papelada, não peça de venda. A direção que ficou saiu do
  **próprio wordmark**, que já é chapa de aço cortada (chanfro a 45°,
  contraforma quadrada, a lasca amarela dentro do G); o chanfro virou a
  gramática de placa, botão, foto e campo. **Descartadas** no caminho: hero
  escuro de SaaS de IoT com dashboard flutuando (o padrão da categoria) e
  tubos nixie / têxtil op-art (bonitos, mas o primeiro briga com marinho+amarelo
  e o segundo é hostil para o leitor mais velho que o produto atende).
- **A landing fala em primeira pessoa do plural (2026-08-13).** O Pedro leu a
  página pronta e apontou que "muitas vezes parece um terceiro apresentando a
  empresa, e não a própria empresa se apresentando". Estava certo, e o texto
  era **inconsistente**: abria em terceira pessoa ("A General monitora…", "a
  equipe da General instala") e no meio virava primeira ("a gente sabe",
  "Atendemos", "Fale com a gente"). O problema não é estilo — contradiz o
  posicionamento: o argumento de venda é que quem fala **já é** o fornecedor
  de confiança do prédio, e a terceira pessoa põe um narrador no meio. Regra
  registrada em `PRODUCT.md` (Brand Commitments): "General" só onde a marca
  precisa ser identificada, nunca como sujeito da frase.
- **A linha do tempo da madrugada saiu (2026-08-13).** A seção `#noite` (cinco
  eventos com trilho preso ao scroll) era a mais alta da página e gastava tudo
  isso numa noite dramatizada; o Pedro pediu que o 24 h virasse **uma chamada
  só**. Entrou `.vigia`: **uma placa** dividida por cortes gravados com três
  falhas que a boia não reporta + a faixa de 24 h embaixo. ⚠️ **Não virou três
  cards** de propósito — três caixas iguais de título + parágrafo é o
  contêiner preguiçoso e era justamente o vício da primeira versão rejeitada;
  a anatomia é a do instrumento do hero (cabeçalho / corpo / estado separados
  por sulco), para ler como peça usinada única. O relógio do instrumento
  continua marcando madrugada porque é quando a falha passa despercebida — mas
  o roteiro não narra mais a noite.
- **A segunda seção explica o serviço, não a falha (2026-08-13).** Primeira
  tentativa depois de tirar a madrugada: h2 "A boia liga a bomba. / Ela não
  conta o que deu errado." e três falhas. O Pedro recusou por dois motivos, os
  dois corretos. (1) **Escrita indireta** — a construção monta um enigma antes
  de dizer qualquer coisa, e quem entra pela primeira vez precisa entender o
  serviço de cara, senão não chega ao fim da página. (2) **Redundância**: as
  três falhas (boia travada / bomba parada / consumo) eram sonda / sensor de
  corrente / central com outro nome, ou seja, a seção "Três peças no prédio"
  repetida. Ficou "A gente mede, avisa e atende." — o **ciclo do serviço**,
  com o painel do condomínio no fecho (era a única parte do serviço que só
  aparecia lá embaixo, nas dúvidas).
- **A landing tem dois leitores, e nenhuma frase pode servir só a um
  (2026-08-13).** "Não somos o aplicativo de uma empresa que você nunca viu"
  foi recusada pelo Pedro: *"pode ser alguém que acabou de conhecer a empresa
  sim, e tem que servir pra ela também"*. Todo o texto que pressupunha vínculo
  existente ("a mesma equipe que já troca a sua bomba", "o mesmo telefone que
  o seu prédio já usa", "somado à manutenção que já fazemos") virou
  **condicional**. O diferencial que funciona para os dois é o **tipo de
  empresa**: manutenção predial desde 2005, não software. Regra em
  `PRODUCT.md`.
- **Contrato de posicionamento da landing (2026-08-13).** Depois de quatro
  rodadas em que cada correção de frase expunha uma decisão de posicionamento
  nunca tomada, o Pedro parou o trabalho: *"acha melhor a gente conversar
  sobre qual visão vamos seguir em vez de ficar mudando toda hora?"* — estava
  certo, e a causa era eu chutar uma resposta nova a cada rodada em vez de
  fechar a pergunta. Decidido por ele, e **não deve ser reaberto frase a
  frase**:
  1. **O produto é o protagonista.** O que se vende é o monitoramento. Os 20
     anos de casa de máquinas são a **garantia** de que quem instala e atende
     sabe o que faz — respondem "quem cuida disso?", nunca abrem a página.
     ⚠️ Isto **inverte** o que o `PRODUCT.md` dizia ("a credibilidade vem da
     empresa, não do produto"): aquilo eu tinha derivado do fato de não haver
     cliente de telemetria, e não era a visão do Pedro. A ausência de prova
     continua restrição dura, mas limita o que se pode **afirmar** — não
     define quem é o protagonista.
  2. **Não nos posicionamos contra ninguém.** Nada de "não somos uma empresa
     de software" (recusada explicitamente), "não é um aplicativo que manda
     notificação e some", "não é um fornecedor novo pedindo confiança". O
     síndico provavelmente nem sabe que existe categoria concorrente.
     ⚠️ **Correção do Pedro, ainda em 13/08:** eu tinha aberto uma exceção
     para a boia ("explicar por que ela não basta é permitido") e ela estava
     errada. **O sistema não serve para substituir boia**, e a própria General
     instala e mantém boia — pôr a boia como vilã é falar mal do próprio
     serviço. O argumento certo não é deficiência dela, é ausência de quem
     olhe: a boia **age**, o monitoramento **mostra**. "Meu prédio já tem
     boia" continua sendo dúvida real e merece resposta, só não nesses termos.
     Lição: exceção que eu invento a um contrato do usuário é inferência
     minha, e precisa ser marcada como tal até ele confirmar.
  **Lição de processo:** quando uma recusa de copy se repete em lugares
  diferentes, o problema não é a frase — é que o contrato de posicionamento
  não existe. Fechar o contrato primeiro sai mais barato que remendar.
- **Animações compositor-friendly.** Transições da sidebar usam `will-change` +
  `contain: layout paint`, opacity/max-width em vez de display none/block, tudo
  unificado em 280ms `cubic-bezier(.4,0,.2,1)` (material standard easing) para
  evitar reflow cascateado e "estalos".
- **Camada HUD "Painel de comando" (só app mobile).** Para deixar o app "mais
  tecnológico" sem fugir do Mission Control, o `app/public/app.css` ganhou um
  bloco **aditivo** no fim (+ tokens `--hud-*` no `:root`): grid técnico +
  scanline de fundo (estáticos, custo de pintura ~zero), números/IDs em
  monospace, headers uppercase tracked, hairline âmbar e indicador de aba no
  bottom-nav. Mantido isolado e reversível de propósito (remover o bloco
  desfaz tudo). **Corner-brackets âmbar nos cards foram descartados** após review
  visual — poluíam (pareciam "cantos de quadradinho amarelo" repetidos em cada
  card, inclusive os menores/injetados). **Lição:** efeitos aplicados por classe
  compartilhada (`.card`, `.tec-card`) propagam pra muito mais lugar do que se
  imagina — preferir acento pontual a decorar todo container.
- **Não redefinir `position` em elementos `sticky` ao adicionar pseudos de HUD.**
  `.cli-nav`, `.app-header*` já são `position: sticky`; sobrescrever para
  `relative` (mesma especificidade, regra nova vinha depois) quebra o sticky e o
  menu/header "descem" com o scroll. Pseudo-elementos absolutos já se ancoram no
  `sticky` — não precisam de `relative`.

## Cache (a pegadinha nº 1 do projeto)

- **3 camadas de cache** que precisam ser sincronizadas ao mexer no admin:
  (1) browser HTTP cache via `?v=N` nos assets; (2) **Service Worker**
  network-first list + `CACHE_NAME`; (3) HTML cache via `Cache-Control:
  no-cache` (middleware `_htmlNoCache`). Detalhes operacionais em `../CLAUDE.md`.
- **JS/CSS servidos com `no-cache`** (revalida via ETag, 304 quando não mudou) —
  elimina a classe inteira de bug de asset stale.
- **`/admin/reset-cache`** propositalmente dentro de `/admin/*` (que o SW antigo
  trata como network-first) para nunca ser servido do cache quebrado.

## Telemetria e dados

- **Write threshold no pipeline de ingestão:** só grava leitura se Δnível ≥
  `TELEMETRIA_PCT_THRESHOLD` ou passou `TELEMETRIA_HEARTBEAT_MIN`. ESP32 envia a
  cada 10s, banco grava só o que importa.
- **Calibração e limiar da bomba ficam no banco, não no firmware.** Firmware só
  envia `adc_raw` + `bomba_rms`; conversão e decisão acontecem no backend
  (ajustável pelo painel sem regravar o ESP32).
- **CTE única** combina insert da leitura + update de last_seen + auto-resolve de
  alerta offline em um round-trip.
- **Sem tabelas agregadas** (Fases 9A/9B/9D descartadas). Agregação por bucket
  é feita on-the-fly nas queries de histórico; o write-threshold já controla
  volume. Retenção por job de limpeza (Fase 9C).
- **`timestamptz` em tudo** (timezone-aware).

## Jobs em background

- **`setTimeout` recursivo, não `setInterval`.** Cada job lê config dinâmica via
  `config.service.js` a cada tick — permite ajustar intervalo no admin sem
  deploy. Auto-iniciados pelo `app.js`, sem processo separado.
- Toda config dinâmica precisa estar na whitelist `CHAVES` de
  `config.service.js` (com tipo + min/max) para ser editável via
  `PATCH /admin/configuracoes`.

## WhatsApp + IA

- **Gateway: Meta WhatsApp Business API** — escolhido após abandonar Evolution
  API (complexa de hospedar no Railway) e Z-API (risco de ban). Número
  verificado, zero risco de ban, custo por conversa.
- **Webhook nunca bloqueia:** responde 200 imediato, processa em background
  (`setImmediate`). A Meta reenvia se demorar.
- **Idempotência por `message_id`** (constraint UNIQUE + `ON CONFLICT DO NOTHING`).
- **A IA interpreta/consulta/sugere; o backend executa.** Ações não-P1
  (`abrir_chamado`, `criar_solicitacao_orcamento`) ficam em `pendente_acao` e
  só executam após confirmação explícita do cliente. P1 (emergência) executa
  direto.
- **Contexto operacional pré-injetado** (telemetria/alertas/chamados) antes de
  cada chamada à OpenAI — a IA entra sabendo o estado real, gastando menos
  function calls.
- **State machine formal** (triagem → aguardando_confirmação → chamado_aberto /
  escalado / finalizado) + **anti-loop** (3 trocas sem avanço escala para
  humano).
- **Assumir conversa cala a IA:** com `assumida_por_id` setado, a IA não
  responde (mas as mensagens continuam sendo salvas).
- **gpt-4o-mini** por custo (~20x menor que GPT-4o), suficiente para
  classificação/atendimento. Mensagens triviais filtradas antes da API.
- **System prompt editável** via Configurações → IA (config dinâmica) — base
  para a estratégia de especialização (Fase 10).
- **Sessão WhatsApp com timeout** (8h configurável): job fecha conversa inativa
  e pede avaliação 1–4 pelo próprio WhatsApp, alimentando a curadoria.

## Mapas

- **Leaflet local** (sem CDN externo, ~150kb) + **tiles dark Carto**
  (`dark_all`). O proxy próprio `/tiles/:z/:x/:y.png` ainda existe em
  `src/app.js` (cache de 4000 tiles, 24h TTL, dedupe de inflight, rotação de
  subdomínios) e resolvia bloqueio por adblock/firewall corporativo, mas **não é
  mais o caminho do mapa**: concentrar as tiles de todos os clientes num IP só
  da Railway dava rate-limit. Hoje cada browser baixa do CDN do Carto.
- **Tile do OSM está fora, e é definitivo** (11/09/2026). Passou-se um período
  usando `tile.openstreetmap.org` no browser — até o OSM bloquear o app: **403
  em toda tile**, cada uma virando um cartaz *"App is not following the tile
  usage policy of OpenStreetMap's volunteer-run servers"*. Aqueles servidores
  são de voluntários e a política não cobre app em produção; o bloqueio é por
  aplicação, então a URL segue respondendo 200 em `curl` de fora e o problema
  parece ser de quem está olhando a tela. **Não há request a ajustar.**
- **Provedor é o Esri World Topo Map** (11/09/2026), escolhido com os candidatos
  lado a lado, num comparador montado no browser. O que pesou:
  - **Carto ❌** — resolveu o 403, mas hoje exige chave, e sem chave não recusa:
    carimba "API KEY REQUIRED" por cima do mapa. Volta a ser opção no dia em que
    houver conta (e aí a chave vai no proxy `/tiles`, não no front, que é
    público).
  - **Esri Canvas cinza ❌** — o mais bonito dos candidatos no painel, e o de
    melhor contraste com os pinos. Descartado por **parar no zoom 16**: o
    mini-mapa do cadastro precisa da porta do prédio, e acima do teto a Esri
    devolve 200 com a placa "Map data not yet available", que nada no código
    detecta.
  - **Esri Street Map ❌** — vai até 19, mas é bege e laranja. Num painel onde a
    cor do pino é o alarme, o vermelho das rodovias briga com o P1.
  - **Esri Topo ✅** — zoom 19, detalhe bom, e **invertido no CSS** para dark
    (`.map-tiles-dark`). O basemap claro sem inversão chegou a ser commitado e
    durou o tempo de o Pedro olhar: *"to achando esse mapa mt claro"* — um
    retângulo branco no meio de um painel escuro. Comparado em tela contra o
    Esri Dark Gray nativo, o Topo invertido é mais bonito, mais detalhado e
    chega a um zoom mais fundo.
  - Ressalva registrada: o Esri **também** não pede chave, que é o mesmo arranjo
    que nos derrubou com o OSM. Os termos deles pedem conta ArcGIS para uso em
    aplicação. Se repetir, o caminho já está mapeado — conta + chave no proxy.
- **Geocoding híbrido:** ViaCEP (texto) + BrasilAPI + AwesomeAPI (coords) +
  Nominatim (fallback, fila de 1 req/s respeitando ToS). Reverse geocode ao
  arrastar o pino sobrescreve os campos.
- **Mapa da carteira é vetorial: MapLibre + OpenFreeMap** (10/12/2026). O
  Pedro achava o mapa lento ("demora para atualizar") e feio. A lentidão era
  do formato: imagem pronta, nível a nível. O feio era o filtro cinza sobre um
  basemap que não controlamos. Os dois juntos, lado a lado na maquete: *"ficou
  melhor"*.
  - **Ressalva:** o OpenFreeMap não tem chave nem contrato (doação), então a
    tela **cai sozinha no Esri** se ele falhar.
  - **Descartado:** Mapbox, MapTiler e Stadia, que pedem conta e chave. No
    admin, também foi descartado manter o Leaflet com o vetorial por baixo
    (duas bibliotecas para o mesmo trabalho).
  - **No Turno do operador, o contrário** (10/12/2026). O Leaflet ficou, e o
    vetorial entra como uma camada por baixo dele (`mapa-fundo-vetorial.js`).
    O mapa do Turno tem meses de comportamento afinado em cima do Leaflet:
    o balão que sobrevive ao ciclo de 30 s, o gesto que congela o
    enquadramento, a tela cheia e o voo até o chamado novo. Reescrever tudo
    isso arriscaria a tela de despacho por um ganho que é só do fundo. A
    camada é nossa, umas 60 linhas, no molde do plugin oficial
    maplibre-gl-leaflet.
  - **O pino é a gota nos dois mapas** (10/12/2026, "Gota também"). No Turno
    as cores continuam as de lá: o chamado pela cor do relógio e a carteira
    pela banda. O técnico continua redondo, porque é ele que anda.
- **O mapa responde "como está a carteira", e por isso mora em Condomínios**
  (10/12/2026). A tela de 19/11 (Monitoramento = Telemetria + Mapa + Alertas)
  punha no mapa só a água. O Pedro escolheu a carteira em vez do despacho, e o
  pino passou a contar o cliente inteiro (fila da Hoje + preventiva atrasada).
  Num mapa de água, contrato e orçamento seriam estranhos; numa tela de
  carteira, a água é uma pendência entre outras.
- **Sem markercluster por enquanto** — adicionar quando o nº de condomínios
  justificar.
- **Classificação por zona de SP** usa mapa de ~80 bairros conhecidos (a divisão
  oficial não é simétrica; quadrante lat/lng puro falhava — ex: Capão Redondo).
- **O CEP decide antes do bairro, mas só nos prefixos 02/03/04/08**
  (01/10/2026). SP tem bairros com o mesmo nome em zonas diferentes (Jardim
  São Francisco, Chácara Santo Antônio). A tabela pôs o Atua Parque Ecológico 1
  na Zona Norte e o Praça das Águas na Zona Sul, e os dois são Zona Leste.
  **Lição:** a anotação "(ZONA LESTE)" que o cadastro trazia e que a
  normalização descarta estava certa, e o teste que a chamava de errada
  estava errado. Antes de chamar o dado do usuário de erro, confira o CEP.
  Os prefixos 01 e 05 ficam de fora porque contrariam a convenção da casa
  (Jardins = Oeste; Morumbi/Vila Suzana = Sul; Pirituba 05xxx = Norte).
- **Sem bairro conhecido, vale o ponto de referência mais próximo, não o
  quadrante** (01/10/2026). O quadrante testava norte/sul antes de leste/oeste
  e punha todo o nordeste na Zona Norte. Inverter a ordem só trocaria o erro de
  lado (a Vila Maria, a leste da Sé, é Zona Norte).
  Vizinho mais próximo sobre centros de bairro reais acompanha a fronteira
  verdadeira. **Descartado:** polígonos oficiais das subprefeituras, porque
  seria um GeoJSON grande para resolver o que uma lista de pontos já resolve.
  A correção em massa preserva as zonas que parecem digitadas, porque o
  cadastro diz que quem digitou vence.

## App mobile

- **Assinatura: "tem" é ter tinta, e O.S. finalizada só reabre para a
  assinatura, a pedido** (05/10/2026). O caso foram três O.S. com a assinatura
  gravada em branco por cima da verdadeira — ver
  [ordens-servico.md](../docs/modulos/ordens-servico.md). As escolhas:
  - **Medir pixel, não tamanho do arquivo.** O tamanho do PNG varia com o
    tamanho do canvas (592×360 vazio dá 7,6 mil caracteres de base64; uma
    assinatura real pequena dá 23 mil), e qualquer limite em bytes erraria numa tela de outra densidade. A
    proporção de tinta não depende da densidade. O corte (0,3% / 15%) saiu das
    110 O.S. de produção, não de chute.
  - **No `PATCH`, quadro vazio vira NULL em vez de 400.** O app devolve à fila
    o patch recusado e o reenvia junto com todo campo digitado depois. Um 400
    travaria o formulário inteiro do APK antigo. Com NULL, quem explica é o
    `/finalizar`, e a O.S. reaberta pede a assinatura.
  - **Recolher exige pedido do escritório.** Abrir a O.S. finalizada para o
    técnico regravar a assinatura quando quisesse desfaria o `forWrite`. O
    pedido é por O.S., é consumido no uso e fica registrado
    (`assinatura_refeita_em`, que o PDF imprime).
  - **Recolher exige sinal; sem fila offline.** É caso raro, e uma assinatura de
    O.S. fechada esperando no aparelho sem ninguém saber é a mesma pendência
    invisível que causou o problema.
  - **Descartado: recolher por link enviado ao cliente** (como a assinatura de
    contrato). Assinar no próprio celular do síndico resolveria sem visita, mas
    pede token público, código por e-mail e tela nova, para três O.S. Se o caso
    voltar com frequência, é por aí.

- **Push via FCM, não notificação local** (Fase 7G, decidido em 2026-07-28).
  A alternativa barata seria `@capacitor/local-notifications` disparado pelo
  polling de 30s que já existe. Descartada: o Android congela os timers de
  JavaScript da WebView quando o app vai pro segundo plano, então ela funciona
  com o app aberto ou recém-minimizado e **falha exatamente no caso que motivou
  o pedido** — celular no bolso, tela apagada. Entregar "às vezes notifica" é
  pior que não notificar, porque o técnico passa a confiar e perde chamado.
- **7G não depende da 7J.** O roadmap marcava push como bloqueado pela
  publicação nas lojas; é falso — FCM funciona em APK instalado na mão. A
  dependência errada manteve a fase parada sem motivo.
- **Terceira via considerada e descartada:** fazer o `NativeGpsService` (o
  ForegroundService próprio, que já fica vivo das 8h às 18h) pesquisar chamados
  e postar notificação nativa, dispensando o Firebase. Descartada por só
  funcionar dentro da janela de expediente e com GPS ligado, custar bateria e
  significar mais código nativo próprio pra manter — enquanto o FCM é
  infraestrutura pronta e gratuita nesse volume.
- **`targetSdk` não é preferência, é prazo** — ver
  [`roadmap.md`](roadmap.md) (7J). A Play Store sobe o piso todo ano; ficar pra
  trás não degrada nada no app instalado, mas impede publicar atualização.
- **Lição (jul/2026): `startForeground()` não salva um bound service.** O
  `NativeGpsService` nasceu criado só por `bindService(BIND_AUTO_CREATE)`, e por
  isso morria com a tela apagada por mais correto que estivesse o resto
  (manifest com `foregroundServiceType`, todas as permissões, plugin registrado).
  Serviço que precisa sobreviver à Activity **tem que ser *started***
  (`startForegroundService()` + `onStartCommand` + `START_STICKY`); binding é só
  um canal de conversa, não um ciclo de vida. Corolário: com `START_STICKY` o
  sistema recria o serviço com **Intent nulo** — toda config precisa estar
  persistida, senão ele volta vivo e inútil.
- **Sintoma diagnóstico que economiza horas:** se a notificação persistente do
  ForegroundService **some** da barra, o problema é ciclo de vida do serviço, não
  GPS/permissão/rede. Se ela **fica** e o dado não chega, aí sim é rede ou POST.
- **Lição (31/07/2026): quando a coleta muda de camada, a regra tem que ir
  junto.** A janela de expediente do GPS (8h–18h) nasceu correta em 22/05: o
  `watchPosition` da WebView coletava, postava **e** era desligado pelo timer da
  própria WebView — uma camada só. Em 10/06 a coleta migrou pro
  `NativeGpsService` (Java) pra sobreviver à tela apagada, e **a janela ficou pra
  trás no JS**. O timer continuou existindo e continuou *parecendo* funcionar,
  mas agora só mandava um `stop()` pra um serviço que o Android mantém vivo
  enquanto congela a WebView. Resultado descoberto 7 semanas depois: pin de
  técnico no mapa às 19h.
  - **O que torna esse erro caro:** o commit que quebrou entregava exatamente o
    que prometia, e o teste natural ("o GPS continua funcionando com a tela
    apagada?") passa. O sintoma só aparece à noite, quando ninguém olha o mapa.
  - **Regra prática:** ao mover coleta/envio de camada, listar as regras que
    dependiam da camada antiga e mover cada uma explicitamente. Se a regra é de
    negócio (horário, limite, permissão), o destino certo é o **backend** — a
    única camada que o Android não congela, não mata e não recria sem contexto.
  - **Invariante espalhada em N camadas é dívida.** A janela do GPS mora hoje em
    três (backend, Java, JS) por necessidade; por isso o backend é declarado
    fonte da verdade e o mapa das três está em
    [`../docs/modulos/app-mobile.md`](../docs/modulos/app-mobile.md), num lugar
    só.
- **Config inválida cai no default, nunca em "sem restrição".** `inicio >= fim`
  na janela do GPS resolve pra 8–18, não pra "rastreia sempre": um valor errado
  no banco não pode desligar uma proteção em silêncio. Desligar continua
  possível, mas só pela forma explícita e documentada (`0`–`24`).
- **Fuso da operação é fixo (`America/Sao_Paulo`), não o do servidor nem o do
  aparelho.** O Railway roda em UTC — às 19h de SP um `getHours()` cru dá 22, e
  a janela inteira desliza 3 horas. No aparelho, relógio fora de hora deslocaria
  a janela por técnico.

## Segurança e RBAC

- **Envs obrigatórias em produção** com `process.exit(1)` se ausentes
  (`JWT_SECRET`, `CORS_ORIGINS`).
- **2FA por email obrigatório** no login (desabilitável em dev via `OTP_DISABLED`,
  lido com `.trim()` para tolerar comentário inline no .env).
- **device_key por reservatório** (não há chave global de devices).
- **Hierarquia de roles real:** admin / admin_viewer / tecnico / cliente. O
  `master_admin` foi removido (existia no código mas nunca foi atribuído).
- **Perfil escondido não é perfil restrito** (27/08/2026). O `operador` nasceu
  em 06/2026 como uma lista de `display:none` no `admin.js` e ficou quase três
  meses assim, com a nota *"é só de UI"* repetida em três documentos como se
  documentar a brecha a fechasse. Fechou de verdade quando 49 rotas trocaram
  `adminOnly` por `gestaoOnly` e o `operador` saiu de `equipeInterna`.

  Três coisas que a execução ensinou, e que valem para o próximo perfil:

  1. **Auditar por `grep adminOnly` mente.** `osDonoOuAdmin` e
     `GET /relatorio/pdf` checam a role *dentro do handler* e já barravam o
     operador — metade do trabalho estava pronta e invisível. O que enxerga é
     percorrer o `stack` dos routers e rodar cada guard com a role de mentira;
     é barato, não toca no banco, e devolve a lista verdadeira.
  2. **O corte de backend e a poda de UI são o mesmo commit.** Separados, um
     produz buraco e o outro produz tela que só sabe dar 403. A pegadinha não
     está no menu: está na **gaveta do dashboard**, que abre de uma seção que o
     perfil continua vendo e carrega três abas de rota fechada.
  3. **A restrição revela informação que ninguém tinha decidido mostrar.** A
     faixa financeira do dashboard (MRR da empresa) vinha de `/contratos` e
     estava à vista do operador desde sempre — apareceu como efeito colateral
     de fechar a rota, não como item da lista.
  4. **O risco que segurou a decisão nunca foi medido.** A pendência ficou
     aberta três meses com a justificativa *"restringir quebraria quem usa
     hoje"* — e **não havia nenhum `operador` em produção**, confirmado em
     27/08/2026. Uma consulta de dez segundos teria mostrado que o custo era
     zero. Antes de adiar por risco a usuário, conte os usuários.
- **O painel do operador é outra tese, não o admin podado** (27/08/2026). A
  pergunta que estava em aberto no roadmap — *"outra tese (como o do cliente) ou
  o admin podado?"* — foi decidida pelo que a tela precisa **ordenar**: quem
  está de turno trabalha pelo prazo que estoura primeiro, e a lista do admin
  ordena por data. Uma tela podada continuaria ordenando errado, que é o defeito
  que importa; o risco citado na hora (duplicar telemetria e mapa) não se
  concretizou porque **nenhum dos dois virou tela** — a coluna d'água é
  evidência dentro do item e o mapa só abre na decisão de despacho.

  1. **Dois arranjos recusados.** A *lista com abas e busca* (o painel com menos
     itens) e a *parede de instrumentos*: esta segunda morreu quando ficou claro
     que não havia o que desenhar para prédio sem sensor — e prédio sem sensor é
     metade da carteira. A saída foi dar a cada item a **prova que ele tem**:
     coluna d'água com telemetria, a fala de quem relatou sem ela.
  2. **O SLA é calculado no servidor.** A ordenação *é* o `resta_min`; se o
     relógio do navegador do operador estiver minutos fora, a fila inteira
     reordena e ninguém percebe. Por isso `GET /operador/fila` devolve o número
     pronto e o front só decide como escrevê-lo.
  3. **Folha própria, sem importar nada do admin.** As duas telas mostram os
     mesmos chamados e a tentação de compartilhar helper é real — foi assim que
     o painel do cliente virou refém do admin até 13/08/2026. `lerJson` e
     `escapar` estão duplicados de propósito.
  4. **O comp aprovado não é piso de qualidade** (27/08/2026, no passe de
     acabamento). Item de 318px, linha de 140 caracteres e etiqueta a 3,05:1
     estavam **no comp** — a implementação foi fiel, e por isso herdou tudo.
     Comp aprovado responde *"é esta a tese?"*; não responde *"está bem
     feito?"*. As duas perguntas precisam ser feitas em momentos diferentes, e
     a segunda quer número medido na tela, não olhada.
  5. **Acabamento se verifica contra as superfícies irmãs, não contra a
     própria tela** (27/08/2026, correção do Pedro). O passe conferiu
     composição, contraste, estados e teclado — e deixou passar que a barra
     **digitava "General" em Archivo** em vez de usar o PNG da marca, que é o
     que a landing, o login, o painel do cliente e o admin fazem. Nenhuma
     medição pega isso: é identidade, e identidade só aparece lado a lado. Um
     comp pode compor o nome em tipo; uma superfície do produto, não.
  6. **Classificação de registro não é licença para ignorar a referência**
     (27/08/2026, terceira correção do Pedro na mesma tela). O DESIGN.md diz
     que o registro de operação não tem gestos retóricos; usei isso para não
     trazer engrenagem, campo claro, fita e movimento de botão — que era
     exatamente o que o pedido mandava trazer. **O documento descreve o que
     existe; ele não decide contra uma instrução direta.** Quando os dois
     divergem, quem manda é quem pediu, e a divergência vira pergunta, não
     omissão silenciosa.
  7. **O estado de carga não pode parecer calmaria.** "Nenhum chamado aberto"
     antes da resposta chegar é afirmar calma que ninguém verificou; a tela diz
     *"Carregando a fila do turno…"*. Pela mesma razão o pulso da barra vira
     vermelho após 3 ciclos sem carga: falha e silêncio não podem se parecer.
- **`em_atendimento` só via app do técnico** (`/iniciar-atendimento`);
  `PATCH /chamados/:id` bloqueia esse status — garante que o status reflita
  presença física no campo.
  ⚠️ **A COORDENADA DEIXOU DE SER OBRIGATÓRIA EM 11/09/2026** (pergunta do
  Pedro: *"hj só é possível iniciar atendimento se tiver a localização?"*). A
  porta única continua sendo o app; o que caiu foi o 400 quando o GPS não
  responde. Dois motivos, e o segundo é o que decide:
  1. **A bomba mora onde o sinal não chega.** Casa de máquinas e subsolo são o
     local de trabalho, não a exceção. A regra travava o técnico honesto sem
     sinal. Todo o resto do app já trata falta de sinal como normal (fila
     offline, O.S. que não evapora, `/chegou` com `.catch`); só este ponto
     tratava como impedimento.
  2. **Ela nunca foi a prova que aparentava ser.** O app aceita posição em cache
     de qualquer idade, a rota não impõe teto de precisão (posição por IP de
     10 km passa) e **ninguém compara a coordenada com o endereço do
     condomínio**. Bloqueava quem estava no lugar certo sem sinal e não segurava
     quem quisesse mentir com o app aberto na calçada. **Presença física se
     garante comparando coordenada com endereço** — recusar o atendimento
     quando ela falta nunca foi essa garantia, só parecia ser.
  A ausência virou **informação**: `chegada_lat/lng` NULL e a ficha da O.S. no
  admin dizendo **"sem GPS"** (omitir fazia "não tinha sinal" e "não olhei
  direito" terem a mesma aparência). Se um dia a garantia de presença for
  mesmo necessária, o lugar de escrevê-la é a comparação com o endereço, não o
  retorno do `getCurrentPosition`.
- **Assinatura de contrato não usa ZapSign nem D4Sign** (nem vai usar —
  decisão explícita do dono do projeto: são pagos). O fluxo é próprio
  (migration 056 + reforço em 063): link por e-mail com token único +
  **código de 6 dígitos obrigatório antes de assinar** (2FA equivalente ao do
  login, fecha a brecha de "quem tem o link assina") + **protocolo** (hash
  SHA-256 de contrato+papel+nome+doc+ip+timestamp) impresso no PDF junto com
  IP e data/hora completa — evidência que sobrevive mesmo se o banco for
  alterado depois. Validade jurídica vem da MP 2.200-2/2001 art. 10 §2º
  (assinatura eletrônica simples, não ICP-Brasil). Avaliamos a API de
  assinatura do gov.br como alternativa gratuita: **hoje é só pra órgão
  público** (exige domínio `gov.br`/`jus.br`/etc. e aval de Gestor Público),
  não dá pra empresa privada integrar — só o site `assinador.iti.gov.br`
  aceita qualquer pessoa, mas é manual (sem API), não automatiza no fluxo.
  Um carimbo do tempo de autoridade certificadora (RFC 3161 acreditada
  ICP-Brasil) também é sempre pago — não existe opção gratuita pra isso.

## Operação / banco

- **DELETE explícito em scripts de limpeza, nunca `TRUNCATE ... CASCADE`** — no
  Postgres o CASCADE propaga para TODAS as tabelas com FK ignorando
  `ON DELETE SET NULL`, arrastando logins junto.
- **Migrations idempotentes** (`IF NOT EXISTS` / `IF EXISTS`), aplicadas com
  `node scripts/migrate.js NNN_nome.sql`. Rodar **imediatamente** ao mexer no
  schema, mesmo em dev (lição da Fase 7E: marcar fase como concluída antes de
  rodar a migration causou bug silencioso de tabela inexistente).
- **Puppeteer singleton** para PDFs — browser reutilizado entre requisições
  elimina o cold start de 10-20s no Railway; `waitUntil: domcontentloaded`
  (HTML gerado localmente, sem requests externos).
- **Upload de fotos de O.S. em base64** com `express.json({ limit: "8mb" })`;
  comprimidas client-side (~150-300KB, base64 infla ~33%).

## Decisões de schema (modelagem)

- **Sistema de orçamentos unificado (migration 030).** Coexistiam dois modelos
  paralelos: colunas `orcamento_*` em `ordens_servico` + `orcamento_itens`
  (sistema A) e as tabelas `orcamentos`/`orcamento_linhas` (sistema B). A 030
  unificou tudo em `orcamentos`/`orcamento_linhas` (em transação, com backfill),
  dropou as 12 colunas formais da O.S. e a tabela `orcamento_itens`.
  - **Mantidos na O.S.:** `orcamento_necessario` e `orcamento_observacoes` — são
    input do técnico no campo (a "semente" do orçamento formal).
  - As rotas `/admin/orcamentos/:os_id/*` mantêm `:os_id` na URL por compat com
    o frontend, mas resolvem `orcamento_id` via helper `_garantirOrcamentoDaOs`
    (cria o registro com número sequencial `OR-XXXXXX` se ainda não existir).
- **FK chamados↔O.S. é unidirecional (migration 034).** Existiam duas FKs
  (`chamados.ordem_servico_id` E `ordens_servico.chamado_id`) — toda escrita
  precisava sincronizar as duas pontas (risco de inconsistência). Ficou só
  `ordens_servico.chamado_id` com `UNIQUE` (preserva o 1:1). A idempotência do
  `iniciar-atendimento` passou a vir do `UNIQUE` do banco.
- **`responsavel_id` ≠ `tecnico_id` em `chamados`** (semântica distinta,
  intencional): `responsavel_id`→`usuarios` é o admin que acompanha;
  `tecnico_id`→`tecnicos` é quem executa em campo. Não unificar.
- **`origem` em `orcamentos` (migration 036):** `admin | ia | os`. A IA distingue
  **problema operacional** (vira chamado) de **solicitação comercial** (vira
  orçamento rascunho `origem='ia'`). A IA nunca cota preço — só encaminha.
- **Contrato ativo único:** índice parcial `UNIQUE (condominio_id) WHERE
  ativo=TRUE` em `contratos` — renovação cria um novo e marca o antigo
  `ativo=false`. Habilita cálculo de MRR.
- **`alerta_comentarios` sem FK** para o alerta: a coluna `alerta_id` cobre duas
  origens (`telemetria` | `chamado`), então o vínculo é lógico, não FK. Por isso
  o cleanup de alertas precisa apagar os comentários de telemetria junto (CTE).
- **`equipamentos.condominio_id` é nullable (migration 070).** A etiqueta nasce
  em branco e é colada na bomba **antes** de existir cadastro — a bomba chega na
  oficina primeiro. Exigir dono no INSERT obrigaria a cadastrar antes de
  etiquetar, que é justamente o passo que ninguém faria na prática.
- **`equipamento_movimentacoes.usuario_nome` é snapshot redundante.** Todas as
  FKs da tabela são `ON DELETE SET NULL`; histórico que perde o autor quando o
  usuário é apagado deixa de ser histórico. O nome é gravado junto no INSERT.
- **`equipamentos.status` denormalizado** a partir da última movimentação (mesma
  escolha de `reservatorios.last_seen`): a listagem da bancada é a tela mais
  consultada do módulo e não deveria precisar de `LATERAL` por linha. Em troca,
  status só muda por movimentação — nunca há mudança de estado sem rastro.

## Equipamentos e etiqueta QR (Fase 12A)

- **A etiqueta é do equipamento, não da ocorrência.** A mesma bomba volta várias
  vezes à oficina, e é o histórico das vezes anteriores que se perde hoje —
  etiqueta por passagem jogaria fora exatamente o ativo do módulo. Custo: exige
  o fluxo de etiqueta em branco (acima), porque a identidade precisa existir
  antes do cadastro.
- **Sem plugin de scanner no app.** A câmera nativa do Android já lê QR e abre a
  URL; um plugin (`@capacitor-mlkit/barcode-scanning`) mexeria no build Android,
  que está sob o prazo de 31/08 da Play Store (7J). Também faz a ficha funcionar
  para quem não tem o app instalado — pessoal da oficina, por exemplo. Scanner
  in-app fica como 12D, depois da publicação.
- **Código do QR aleatório, não sequencial.** A ficha revela endereço, contato e
  histórico do condomínio; `/e/1`, `/e/2` exporia o parque inteiro a quem tem um
  navegador. Base32 Crockford (sem I, L, O e U, que se confundem na digitação),
  8 caracteres ≈ 1,1 trilhão de combinações. A ficha exige login por cima disso.
- **Guard novo `equipeInterna` em vez de afrouxar `adminOnly`.** Quem escaneia na
  bancada é o técnico, que não passa em `adminOnly` — mas `cliente` não pode
  entrar de jeito nenhum. Allowlist explícita de 4 roles, não "authRequired sem
  guard". Pelo mesmo motivo nasceu `GET /equipamentos/condominios`: o técnico
  precisa apontar o prédio, mas `GET /condominios` (adminOnly) devolve endereço,
  contato e CNPJ — a rota nova devolve só id e nome.
- **A foto do equipamento fica atrás de autenticação.** A rota equivalente de
  `os_fotos` é pública, com um comentário assumindo a escolha ("compatibilidade
  com `<img src>`, que não manda header"). Aqui o id da foto é sequencial e o
  conteúdo é o interior da casa de máquinas de um cliente, então o front busca
  com `fetch` + object URL. O custo é um punhado de linhas em `equipamento.js`.
- **O gerador de etiquetas recusa host local.** Etiqueta é física e permanente:
  um QR apontando para `localhost` vira lixo colado numa bomba que ninguém vai
  reetiquetar. Falhar antes de o papel sair da impressora é barato; depois, não.
  `PUBLIC_BASE_URL` é a env que resolve; `&forcar=1` só para teste.
- **A ficha herda `admin.css`, não o sistema "Chapa".** É ferramenta de operação
  interna, como o app do técnico — a mesma razão pela qual a landing e o painel
  do cliente **não** herdam do admin. O critério é quem usa e para quê, não a
  plataforma.

## Painel admin — aproximar do Chapa (18/08/2026)

**O pedido do Pedro:** o sistema tem duas identidades visuais de propósito — a
da landing/painel do cliente ("Chapa") e a do admin ("Mission Control", âmbar
`#f0b014`). Isso foi decisão, não acaso. Mas o choque na transição
`/login` → `/admin/painel` ficou grande demais, e ele pediu para aproximar.

**O que a fronteira do [`DESIGN.md`](../DESIGN.md) diz hoje:** *"Nenhum token do
admin entra aqui, e nenhum daqui entra lá."* Se a direção abaixo for
implementada, essa frase muda: passam a ser **três registros do mesmo sistema**
— venda (landing), leitura (painel do cliente) e operação (admin). O painel do
cliente já provou que a troca de registro funciona sem trocar de identidade
quando saiu do `admin.css` em 13/08.

⚠️ **`DESIGN.md` não foi reescrito.** Pela disciplina da skill impeccable, ele é
escrito a partir do que foi construído, não das intenções — e no repo nada foi
construído ainda. Reescrever antes seria defender um documento contra a
realidade.

**O achado que orienta tudo:** o problema não é a cor, é o **nome**. `admin.css`
tem 22 prefixos de classe próprios, mas o vocabulário compartilhado já existe
batizado com o nome da tela que nasceu primeiro — `.wa-*` (WhatsApp) roda em 10
das 15 telas e `.ch-*` (Chamados) em 6. Consolidar é renomear o que já é comum,
não inventar componente novo. Evidências medidas em
[`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).

**Regra de superfície, tirada da tela de login que já está em produção:**
marinho é moldura; placa clara é onde se lê e se edita (ficha, modal,
formulário). Isso corrige uma proposta anterior minha de deixar a superfície de
trabalho inteira clara — o Chapa já tem resposta pronta para região densa, e ela
está no ar desde o redesenho do login.

**As cinco decisões** (detalhe e ordem de execução no doc do módulo): faixa de
KPI em uma linha · ficha que só existe quando há ficha · um selo de estado ·
rótulo que declara a unidade · `planos` como molde da tabela.

**O que NÃO se aproxima, e por quê:** corpo de 17px e medida de linha em `ch`
(densidade é a função do admin, não descuido); rampa fluida em `clamp`, que é de
peça de venda; e os gestos retóricos da landing — revelação por corte,
engrenagens girando, inversão de campo amarelo.

**Ponto em aberto:** os gráficos ApexCharts separam séries com violeta, ciano e
rosa (~20 hex do Tailwind espalhados inline no `admin.js`). O Chapa tem três
cores de estado e nenhuma paleta categórica — isso precisa ser desenhado, não
removido. E o app do técnico (`app/public/app.css`) tem cópia própria dos
tokens com `--accent: #f0b014`: se o admin migrar e ele não, vira a quarta
identidade.

### Direções descartadas para o admin

Duas foram exploradas com a skill impeccable antes de chegar na atual. Ficam
registradas para não voltarem.

- **"O livro de ocorrências" ❌ (18/08).** O admin como impresso pautado —
  papel de livro-caixa, pauta vermelho-tijolo, abas de índice, carimbo no lugar
  de pill, linha em branco para leitura ausente. Chegou a ser construída e
  publicada. **Recusada pelo Pedro:** metafórica demais para uma ferramenta.
  A lição vale além dela: numa superfície de operação, a metáfora só se paga se
  cada peça dela fizer trabalho — e mesmo assim ela compete com o
  reconhecimento de quem usa o painel todo dia.
- **"O quadro de comando" ❌ (18/08).** Trilho DIN, etiqueta de baquelite,
  lâmpada-piloto, diagrama unifilar como herói do dashboard. Descartada antes
  de virar código: era o candidato nº 1 do meu próprio ranking, e a rolagem da
  skill (que existe justamente para recusar o ranking do modelo) apontou para
  outro. Mesmo problema de fundo da anterior.

O caminho que sobrou não é um mundo novo: é o **Chapa que já existe**, em
registro de operação. Mock de quatro telas construído em 18/08 sobre o dado
real do banco de teste, sem tocar em `public/admin.css`.

### Implementado em 20–21/08/2026 — o que a execução ensinou

As 15 telas migraram na branch `feature/admin-chapa`. O plano sobreviveu quase
inteiro; o que segue é o que **só apareceu ao construir**, e que vale mais que
a confirmação do que já estava previsto.

- **"Placa clara é onde se lê e se edita" era ambíguo demais para executar.**
  Formulário é quase tudo: aplicada ao pé da letra, a regra levaria o painel
  inteiro para o claro. A fronteira que funcionou é **"placa clara é o que ABRE
  POR CIMA"** — modal, drawer, lightbox. O que fica lado a lado com o conteúdo
  (coluna de ficha, card, tabela) é superfície de trabalho e continua marinho.
  Motivo de leitura: coluna clara permanente ao lado de tabela marinho parte a
  tela em dois campos que competem.

- **Converter superfície é remapeamento de TOKEN, não reescrita de regra.**
  Redeclarar `--text`, `--muted`, `--border` e a família de estado no contêiner
  vira a subárvore inteira. Foi o que permitiu converter 11 modais + drawer com
  um bloco de tokens cada, em vez de caçar centenas de seletores em 22
  prefixos. **É a técnica que tornou a migração viável no prazo.**

- **O remapeamento obrigou a inventar a distinção preenchimento × tinta.** Se
  `--risco` vira tinta escura na placa clara, todo selo PREENCHIDO com ele fica
  escuro sobre escuro. Daí os tokens crus (`--amarelo`, `--vermelho`,
  `--verde`), que não flipam em superfície nenhuma. Regra curta: **fundo de
  selo usa o cru; texto e borda usam o semântico.**

- **A paleta categórica de gráfico tem teto de TRÊS, e é medido.** Com
  vermelho, âmbar e verde reservados para estado, o lado quente do círculo está
  fora — e só no lado frio duas matizes quaisquer colapsam sob deuteranopia. A
  separação teve de vir da luminosidade. Uma quarta matiz dá ΔE 1,9 sob
  protanopia. Série nº 4 vira "Outros", facetas ou outro gráfico, **nunca uma
  cor nova**. E o slot 3 muda de MATIZ entre campo escuro e claro, não só de
  degrau: em h 350 sobre claro ele encostava no `--risco-t`.

- **Metade do trabalho não era pele.** Rótulo que mentia na Telemetria
  ("ALERTAS CRÍTICOS" contava todos os alertas ativos), `12750%` no uso do TTR,
  três KPIs de Chamados e a faixa inteira de Alertas repetindo as abas logo
  abaixo, colunas inteiras em "—" em Clientes. **Redesenho de painel de
  operação é auditoria de conteúdo com CSS junto** — quem orçar só o CSS
  orça metade.

- **Três armadilhas técnicas que custaram tempo** (detalhe em
  [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md)):
  `clip-path` faz do elemento bloco de contenção para `position: fixed`;
  `:has()` ignora `display: none` e casa com placeholder escondido; crase
  dentro de template literal fecha o template.

**Resolvido em 21/08:** a colisão das cores de estado sobre placa clara. Os
valores antigos tinham "atenção" e "crítico" com luminosidade praticamente
idêntica (L .494 e .499) e ambas as matizes quentes — sob deuteranopia a matiz
colapsa e não sobrava nada (ΔE 1,2). A separação passou a vir da luminosidade
(L .34 · .42 · .52) e o par que muda decisão foi de **1,2 para 15,4**.

A lição que fica é sobre o método, não sobre os valores: **um par de cores de
estado pode parecer obviamente distinto e ser idêntico para parte dos leitores
— e a conta que revela isso é a luminosidade, não a matiz.** Vermelho e âmbar
"são cores diferentes" para quem enxerga as duas; sob daltonismo vermelho-verde
a única coisa que sobra é o quão escuro cada um é, e ali os dois eram iguais.

⚠️ Continua em aberto, e agora é decisão consciente: os pares
crítico↔em-ordem (5,9) e atenção↔em-ordem (6,9) seguem na faixa de piso. A
banda utilizável é estreita — os três precisam de ≥ 4,5:1 como texto sobre a
placa clara, o que trava L em ~.52 — e não cabe separar bem os três pares. A
prioridade foi explícita: confundir "crítico" com "atenção" muda uma decisão;
confundir qualquer um dos dois com "em ordem" não. **Isso só é aceitável
porque estado neste sistema nunca aparece sem rótulo escrito.** Se um dia um
estado for exibido só por cor, a conta precisa ser refeita antes.

**Fica em aberto:** o app do técnico (`app/public/app.css`) não migrou e é a
quarta identidade do produto.

### Rótulo de seção da nav virou filete (24/08/2026)

Os cinco rótulos em caixa alta da sidebar (`AGORA`, `EM CURSO`, …) saíram e
o `.nav-section-label` virou uma aresta de 1px. **O texto continua no
markup** — some da tela, não da árvore de acessibilidade nem do DOM, porque
`admin.js` depende dele para esconder grupo órfão no perfil operador.

O porquê tem duas partes, e a segunda é a lição:

- **O custo era desproporcional.** 136px de altura — três itens e meio de menu
  — para nomear grupos de 2 a 5 itens que o ícone e a proximidade já
  agrupavam. Com 15 itens na nav, era o que faltava para o menu caber.
- **Menu que rola é sintoma de IA, não de CSS.** A resposta anterior tinha sido
  apertar: duas faixas de `@media (max-height)` levaram o item de 38px a
  30px. Aperto adiado paga juros — os degraus foram calculados quando a nav
  tinha menos itens e ficaram silenciosamente errados quando Orçamentos e
  Atendimento entraram, abrindo um buraco em 780–860px onde a lista rolava
  **mesmo em tela grande**. Cortar o que não é clicável rende mais que
  encolher o que é.

**E o método mudou:** os degraus novos não são estimativa. Saem de medição em
Puppeteer da própria `public/admin.html`, varrendo 1040→620px de viewport
nos dois cenários de visibilidade. A estimativa que eu tinha feito à mão dizia
que a nav "cabia por 6px" em 1080p; a medição mostrou que faltavam **87px**.
Layout de tela cheia se mede, não se estima — o navegador tem detalhes
(`line-height` herdado, borda de container, padding do `.layout`) que não
sobrevivem a soma de cabeça.

**E medir tem duas armadilhas próprias**, as duas pegas só depois que o Pedro
perguntou se eu tinha aberto no Chrome de verdade:

- **Esperar a fonte.** Sem `await document.fonts.ready` o rodapé da sidebar
  mede 102px em vez de 119px — o bloco do usuário encolhe com a fonte de
  fallback. Piso de faixa calculado assim sai ~16px otimista, e foi o que me
  fez escrever "cabe até ~815px" quando o real era 886.
- **Varrer contínuo, não amostrar.** A primeira medição usou alturas fixas
  (936, 900, 860, 800…), deu **28 de 28 cenários verdes** e ainda assim havia
  uma janela de 5px — 882 a 886 — em que a lista rolava. Amostra esparsa não
  prova ausência de buraco entre `@media`; só a varredura de 1 em 1px. É por
  isso que o breakpoint ficou em 900 e não em 880.

### Filete revertido: rótulo de seção volta a ser texto (24/08/2026)

Mesmo dia da decisão acima, revertida depois que o Pedro viu o resultado ao
vivo: sem legenda, a folga que sobrava entre grupos (então distribuída por
`margin-top: auto` nas quatro arestas) não lia como respiro — lia como
"ícones espalhados sem por quê". O julgamento de design ("três itens e meio
de altura por texto que ninguém clica") estava certo sobre o custo, mas
errado sobre o que o rótulo comprava: não é decoração, é a moldura que faz
um vão parecer intencional.

`margin-top: auto` saiu junto — é o mecanismo que fazia a folga se esticar
igualmente nas quatro separações. Sem ele, a sobra (quando existe) fica onde
o flexbox já bota por padrão: um vão só, no fim da lista, antes do rodapé.

**A régua de medição do primeiro item continua valendo, só que reaplicada:**
recalibrado com o mesmo método (Puppeteer, pior caso de 15 itens, varredura
de 1 em 1px) para achar onde o texto CABE, não só onde o filete cabia. Coube
nas três faixas de cima — 901px…∞, 801–900 e 701–800, essa última cobrindo a
faixa mais comum de janela de navegador não maximizada. Só a faixa de
614–700px (notebook com barra de tarefas) manteve o filete: a medição achou
0,8px de folga no pior pixel, sem espaço para letra nenhuma. Ver
[`../docs/changelog.md`](../docs/changelog.md) pela tabela completa.

**Lição:** o piso de legibilidade documentado no DESIGN.md (`.55rem`/8,8px
para etiqueta gravada) não é sugestão — a primeira tentativa de rótulo
compacto usou 8px e ficou abaixo dele; o texto só voltou a caber depois de
subir para 8,8px e cortar padding/margin no lugar certo, não a fonte.

### Faixa de `@media` larga é aperto disfarçado (24/08/2026)

Terceira rodada do mesmo menu, e a que achou a causa real. Pedro mandou o
print: *"está mt compactado"*. A lista realmente parecia espremida — mas o
rótulo não era o culpado.

**Faixa larga cobra o preço do pior caso de todo mundo dentro dela.** A
faixa `max-height: 900px` cobria 801–900px, então seus valores tinham de
caber em 801px. Quem estivesse em 889px levava o mesmo aperto sem precisar:
medido no painel real, a lista ocupava 563px dentro de 702px — **139px de
vão morto** no pé, com tudo comprimido no topo. O sintoma ("compactado") e
a causa (granularidade da escada) ficam em lugares diferentes, e é por isso
que as duas primeiras rodadas mexeram no rótulo sem resolver.

**Três degraus viraram oito**, cada um conferido no piso da própria faixa.
O item agora varia de 40px (tela cheia) a 27px (notebook apertado) em passos
pequenos, em vez de três saltos grandes. Efeito colateral bom: a nav passou
a caber até 598px de viewport, contra 613px antes — escada fina não é só
mais confortável, é mais eficiente.

**E a regra de espaçamento que saiu daqui:** o respiro do rótulo é
`margin-top`, nunca padding simétrico. Ele pertence ao grupo que abre, então
a folga separa do grupo **anterior**; centrado no vão, ele não agrupa nada.
E o `gap` entre itens do mesmo grupo tem de ser sempre bem menor que essa
margem — duas distâncias parecidas competem e a lista volta a ler como um
bloco único, que é exatamente a queixa original.

### Aviso que morre no primeiro clique não é aviso (26/08/2026)

Relato do Pedro: *"o alerta de orçamento aprovado está fraco, digamos que
alguém clica lá para ver uma vez e fecha, ou a tela recarrega antes da pessoa
ver qual o orçamento é, a informação se perde"*.

**A v1 (25/08) usou "abriu a ficha" como prova de "resolveu".** O raciocínio
era defensável e está registrado no código: *"um aviso que exige duas ações
para sumir vira aviso que ninguém tira"*. O que ele não pesou é que as duas
ações não custam a mesma coisa — **tirar o aviso sem querer é irreversível, e
deixá-lo aceso a mais custa um segundo olhar.** Errar para o lado do aviso que
insiste é barato; errar para o lado do aviso que some é perder a informação.

**Ver e resolver viraram dois estados** (migration 078): `resposta_vista_em`
continua automático e passou a ser *informação* — é o que deixa a tela dizer
"aberto há 2h e ninguém deu baixa" —, e `resposta_tratada_em` é a baixa
explícita, a única coisa que apaga a pendência.

**E o antídoto para o risco original não foi voltar ao clique automático: foi
a pendência deixar de morar num lugar só.** Faixa no topo (o chamado), selo na
linha do orçamento (o endereço) e ponto no card do condomínio (o caminho). O
aviso da v1 era frágil não por exigir uma ação, mas por ser **o único lugar
onde a informação existia**: fechou, recarregou, acabou. Com três superfícies,
a faixa pode até ser ignorada — a pendência continua visível onde a pessoa
trabalha. Quando há uma só, a faixa agora **nomeia o documento**, que é o que
faltava para o "recarregou antes de ver qual era".

Tem "Reabrir" ao lado da baixa dada: baixa por engano é outra forma de perder
a informação, e a simetria custa uma linha.

## Prioridade dos chamados vem do contrato (03/09/2026)

- **A régua é a cláusula 7 da minuta**, não o gosto de quem abre o chamado. Ela
  define o enquadramento de cada prioridade e o prazo de comparecimento; os
  prazos já estavam certos em `sla_definicoes` desde a migration 028, mas o
  enquadramento — o texto que diz *quando* aplicar cada uma — não existia em
  lugar nenhum do sistema. Agora vive em `src/services/prioridade.service.js` e
  chega à tela por `GET /chamados/prioridades`.

- **A categoria SUGERE, não trava.** É a cláusula 7.1.c que autoriza: *"A
  prioridade poderá ser reclassificada tecnicamente após a triagem ou chegada ao
  local, com justificativa"*. No painel do admin a categoria move o seletor e
  escreve por quê; assim que a pessoa escolhe à mão, a sugestão para de mexer —
  quem atende o telefone sabe coisas que a categoria não carrega (se há
  redundância, se o poço está alagando). No painel do **cliente** ela decide
  sozinha, e isso é anterior: cliente marca tudo como emergência.

- **`manutencao` fica em P4** — decisão expressa do Pedro em 03/09/2026, quando
  perguntado. A cláusula 7 daria margem para P3 ("ajuste ou corretiva não
  crítica"), e a régua nasceu em P4 por herança do mapa do painel do cliente.
  **Subir encurtaria de "agendamento" para 72 horas de comparecimento em todo
  chamado de manutenção** — é obrigação contratual, não preferência de tela, e
  por isso não se muda de lado.

- **O prazo NUNCA se escreve na tela.** Os botões P1–P4 traziam "≤ 3h",
  "24-48h" e "≤ 72h" no HTML: além de o "24-48h" prometer uma janela que o
  contrato não dá (ele diz "até 48 horas"), editar o SLA em Configurações não
  mudava o que a tela dizia. Uma fonte só, `sla_definicoes`.

- ⏳ **O SLA é GLOBAL, não por contrato.** Os prazos valem para os 86 prédios.
  Se as minutas antigas divergirem da nova, o sistema promete a régua do Saint
  Antoine para todo mundo. Pendente de decisão — ver
  [`active-work.md`](active-work.md).

## Cancelar um chamado não é fechar (04/09/2026)

- **O problema não era falta de botão, era a métrica.** `fechado` grava
  `fechado_em` e `tempo_resolucao_seg`, marca `primeira_resposta_em` (TTFR) e
  entra na taxa de resolução e no tempo médio do painel — ele **afirma que o
  serviço foi prestado**. Como era a única saída da fila, todo chamado aberto
  por engano, duplicado ou desistido pelo cliente virava atendimento cumprido
  nas quatro contas. Um status novo é o único conserto: filtrar "engano" depois
  do fato é impossível, o dado não existe.

- **`cancelado_em` é coluna própria, não reuso de `fechado_em`.** Foi
  considerado economizar a coluna e distinguir pelo `status`. Recusado:
  `fechado_em` sai cru no CSV de `GET /relatorios/chamados` e é lido pelos KPIs
  como "quando o serviço terminou". Escrever cancelamento nele faria a métrica
  mentir exatamente onde a mudança existe para parar de mentir.

- **Cancelar NÃO marca TTFR**, mesmo saindo de `aberto`. A regra geral do
  `PATCH` é "qualquer transição saindo de `aberto` conta como primeira
  resposta" — cancelar é a exceção, porque cancelar não é responder. Marcar
  aqui faria o chamado que ninguém atendeu sair do relatório como atendido
  dentro do prazo.

- **Cancelar é `GESTAO_ROLES`; fechar continua `adminOnly`.** O `adminOnly`
  também deixa o **operador** passar. Fechar chamado é o dia dele; apagar da
  métrica um chamado que existiu é decisão de negócio. O botão fica escondido
  no painel para o operador — botão que só sabe dar 403 é pior que botão
  nenhum. Se na prática quem atende o telefone precisar cancelar, é trocar um
  `if` — mas a troca é decisão do Pedro, não do código.

- **O motivo é obrigatório na rota, não no banco.** Chamado que some sem o
  porquê recria a ambiguidade que o `fechado` tinha — "por que este chamado
  sumiu?" é a pergunta que chega três semanas depois. `NOT NULL` ficou de fora
  só porque a coluna nasce vazia nas linhas existentes. É por causa do motivo
  que cancelar tem **modal** e não é um clique como fechar.

- **Chamado fechado não se cancela (409).** Fechado tem O.S., possivelmente
  assinatura e avaliação do cliente penduradas; cancelar apagaria da métrica um
  atendimento que aconteceu de verdade. Quem fechou por engano reabre e então
  cancela — duas decisões, duas linhas no `historico_chamados`.

- **Reabrir não limpa `cancelado_em`/`cancelado_motivo`**, pela mesma regra já
  valendo para o `fechado_em`: ficam como memória do último cancelamento.

- ⚠️ **A lição que sobrou: "em aberto" é o contrário de DUAS coisas.** O código
  tinha oito `status != 'fechado'` no backend e doze `!== "fechado"` no
  `admin.js`. Cada um deles passaria a contar chamado cancelado como fila viva
  — inclusive o dedup de `abrirChamadoAuto`, que deixaria de reabrir o chamado
  automático de nível baixo depois que alguém cancelasse o anterior. **Um
  status novo num sistema com predicados espalhados custa mais na varredura do
  que na migration.** Hoje o backend escreve `NOT IN ('fechado','cancelado')` e
  cada front tem um helper único.

- ⚠️ **E o efeito colateral que quase passou:** `execucao()` no
  `operador-orcamentos.js` lia qualquer chamado não-aberto como "feito" — o
  orçamento sumia da fila de Aprovados **porque** o serviço deixou de ser feito.
  O comentário do próprio arquivo, escrito em 03/09, dizia "não existe
  'cancelado'" e virou o mapa do conserto.

## Devolver não é cancelar (11/09/2026)

Relato do Pedro: *"em alguns casos, quando o técnico está no condomínio para
fazer o serviço, ele não consegue finalizar, mas hoje, depois que você aceita o
chamado no app, não dá para cancelar"*.

- **O buraco não era o status, era a afirmação.** A única saída do
  `em_atendimento` era **finalizar a O.S.** — que AFIRMA que o serviço foi
  feito. Mesma família do problema que criou o [`cancelado`
  em 04/09](#cancelar-um-chamado-não-é-fechar-04092026): quando a única porta de
  saída é a que declara sucesso, quem não teve sucesso não sai. A diferença é
  que ali o preso era a métrica; aqui era o técnico, com um chamado grudado nele
  até conseguir voltar ao prédio.

- **Foram consideradas DUAS saídas, e o Pedro escolheu uma.** "Pausar com
  retorno" (o vínculo continua, o chamado vira "aguardando retorno") e
  "devolver para a fila" (o vínculo se desfaz). Perguntado se devolver valia em
  qualquer momento ou só antes de iniciar, ele respondeu **"a qualquer
  momento"**. A pausa **não foi implementada** — se a prática mostrar que a
  maioria dos casos é "vou voltar amanhã", ela volta à mesa; hoje esse caso é
  devolver e outro técnico pegar.

- **O cliente não é avisado** (*"não quero que a informação vá para o
  cliente"*). É o **oposto deliberado do cancelamento**, onde o motivo vai para
  o cliente de propósito: cancelar é uma decisão sobre o pedido DELE; devolver é
  rodízio interno de equipe. Foi perguntado se valia esconder também a
  regressão visível no painel do cliente ("Em atendimento — João" virando
  "Aberto" sem técnico): **"não tem problema"**. Ou seja — o que não vai é
  notificação e motivo, não o estado.

- **`tecnico_a_caminho_em` é limpo; `tecnico_chegou_em` não.** Os dois são
  carimbos do mesmo deslocamento, e mesmo assim tratá-los igual estaria errado
  nos dois sentidos. O primeiro é **estado de UI** — é o que faz o app decidir
  entre "A caminho" e "Iniciar atendimento", e mantê-lo daria ao próximo técnico
  um botão de chegada sem ele ter saído de casa. O segundo é **fato de
  contrato**: aquele técnico chegou àquele prédio naquela hora, e o SLA da
  cláusula 7 mede chegada. Apagar seria reescrever a história a favor da
  empresa — o mesmo princípio que fez `cancelado` não marcar TTFR, só na direção
  contrária. A regra que fica: **antes de zerar um timestamp, pergunte se ele é
  estado ou fato.**

- **A O.S. rascunho é apagada** (*"pode apagar"*). Alternativa considerada:
  soltá-la do chamado (`chamado_id = NULL`) para não perder o que já foi
  preenchido. Recusado — sobrariam O.S. órfãs em listagens que ninguém sabe ler,
  e reaproveitá-la seria pior ainda: o próximo técnico herdaria `chegada_em` e
  o GPS de outra pessoa, com o documento afirmando que ELE esteve lá. O app
  avisa antes de confirmar. **O.S. finalizada é 409** — aí o serviço aconteceu.

- **Só o técnico dono devolve; o admin leva 403.** A gestão já remaneja pelo
  `PATCH /chamados/:id`, com outras regras e outro registro. Duas portas para o
  mesmo efeito é como uma passa a divergir da outra no primeiro ajuste.

- **O motivo vira dado, não desabafo.** Ele é obrigatório (mín. 5 caracteres) e
  entra em `historico_chamados` com `campo_alterado = 'devolvido'`. Sem ele, o
  botão vira fuga silenciosa e perde-se a informação mais valiosa do fluxo: *por
  que* os serviços não fecham na primeira visita.

- ⚠️ **Cicatriz do próprio teste:** a primeira versão de
  `devolver-chamado.test.js` pulava o `POST /chegou` e afirmava que
  `tecnico_chegou_em` sobrevivia à devolução — provando a preservação de um
  campo que nunca tinha sido gravado. **Teste que não reproduz a sequência real
  do app prova a asserção, não o comportamento.**

## A preventiva vence no MÊS, não no dia (04/09/2026)

**Regra de negócio dita pelo Pedro**, e ela não estava em lugar nenhum do
sistema:

> As preventivas dos condomínios são feitas **entre o dia 1 e o dia 10** de cada
> mês. Não é proibido fazer depois — é o que acontece normalmente.

⚠️ **A janela NÃO é um prazo contratual.** O Pedro foi explícito: *"não é como
se a gente ficasse proibido de fazer após isso, estou só explicando o que
acontece"*. Ou seja, o dia 10 descreve a prática; ele **não** autoriza o sistema
a tratar o dia 11 como violação, nem a escrever "prazo até dia 10" como se
fosse cláusula. Quem quiser transformar isso em regra dura precisa perguntar
antes.

**O que isso torna errado.** O `_pmStatus` do `admin.js` mede a distância até
`proxima_em` em DIAS: no dia da data diz "vence hoje", e no dia seguinte
"vencido há N dias" em vermelho, contando o plano na aba **Vencidos**, no KPI e
no badge da nav. O mesmo em `rtPrazoLabel` (`app/public/app.js`), que diz
"atrasado".

Levantado em produção em 04/09: **73 planos, todos de 30 dias, e 71 deles com
`proxima_em` no dia 4**. Ou seja — no dia 5 o painel marcaria **71 planos como
vencidos, em vermelho, de uma vez**, com a equipe ainda dentro da janela normal
e seis dias de folga. O Pedro: *"dia 4 ter no sistema que venceu hoje passa a
impressão errada"*.

**A regra certa já existe na casa, e numa tela só.** O `GET
/operador/preventivas` calcula `atrasada` como `proxima_em < (dia 1 da
competência)` — isto é, **o mês é a unidade**, e só preventiva de mês anterior é
dívida. A tela de Preventivas do operador está certa; o painel de planos e o app
do técnico é que medem por dia. Duas telas sobre o mesmo fato discordando.

⚠️ **Todo plano de produção hoje é mensal (30 dias), mas o schema tem 90/180/365
dias.** "O mês é a unidade" precisa continuar valendo para eles — para um
semestral que vence em setembro, a competência ainda é setembro.

✅ **Implementado em 04/09/2026**, com o "pode alinhar com o que o operador faz,
que é o certo" do Pedro. `_pmStatus` (`public/admin.js`) e `rtPrazoLabel`
(`app/public/app.js`) passaram a medir em MESES. Não foi troca de rótulo: o
`kind` alimenta abas, KPIs e badge, então o balde "vencendo" deixou de ser
"próximos 7 dias" e virou "este mês" — a aba e o KPI foram renomeados junto.

⚠️ **Mês que vem é "em dia", não mais aviso âmbar.** A régua antiga acendia 7
dias antes da data; com o mês como unidade isso ficaria absurdo, porque o job
rola a `proxima_em` para o ciclo seguinte no instante em que abre o chamado — o
plano recém-executado nasceria em âmbar.

⚠️ **A ORDENAÇÃO do roteiro do técnico continua por DIA** (`piorDias`, em
`app/public/app.js`), e é de propósito: em meses, os 69 prédios do mesmo mês
empatariam e a ordem viraria a de chegada. Rótulo é mês; ordenação é dia.

Medido na produção antes de subir, com a régua antiga contra a nova:

| | hoje (dia 4) | amanhã (dia 5) |
|---|---|---|
| antiga | 69 "vence hoje" | **69 vencidos, em vermelho** |
| nova | 69 "vence este mês" | 69 "vence este mês" |

⚠️ **A lição:** regra de negócio dita em conversa e não escrita **desaparece**.
Esta custou um dia e uma repetição. Ao ouvir "normalmente a gente faz assim",
escreva aqui na hora, mesmo sem implementar nada.

## Preventiva de mês encerrado e não feita é CANCELADA na virada (02/10/2026)

**O caso:** o Alex recebeu como outubro um chamado do AGUIA DE HAIA criado em
28/09. O chamado não tinha mês; o despacho adotava "o aberto do plano". Em
produção havia **42 chamados de setembro abertos**, e o job de 04/10 os teria
herdado como outubro sem criar nenhum.

**Três opções postas ao Pedro**, e ele escolheu a 1:

1. ✅ **Cancelar** com motivo "não realizada em setembro/26"; o mês novo nasce
   limpo. O contrato é uma visita por mês — ninguém vai duas vezes ao prédio em
   outubro para pagar setembro — e o histórico guarda que setembro não houve.
2. ❌ Manter aberto como atrasado, ao lado do de outubro: dois chamados do
   mesmo prédio no app do técnico.
3. ❌ Transferir para outubro: era o que já acontecia sem aviso, só que
   rotulado; apaga o registro de que setembro não aconteceu.

⚠️ **O que está andando não é cancelado** (`em_atendimento` ou "a caminho"):
quem encerra é a O.S. Chamado com técnico mas parado entra na regra — ter dono
não é ter ido (mesma régua do `estadoDa` desde 14/09).

⚠️ **O corte é o mês de HOJE, não a competência do plano.** O roteiro enxerga 7
dias à frente; em 28/10 o chamado de outubro parado é o que o técnico está indo
fazer. Mês que não acabou não está perdido.

⚠️ **E o cliente não vê preventiva cancelada** — decisão do Pedro no mesmo dia
("esconde do cliente"). O `cancelado_motivo` vai para o portal de propósito
desde a 083, e ~42 síndicos leriam "Preventiva de setembro/26 não realizada".
Vale também para a baixa à mão, que cancela chamado de preventiva de uma
visita que ACONTECEU. `visivelAoCliente` em `src/routes/cliente.routes.js`
corta a preventiva cancelada da lista, do detalhe e das mensagens; chamado
comum cancelado segue aparecendo, com o motivo. Para a equipe nada some.

## Painel admin — o condomínio como eixo e fundo claro (18/11/2026)

📋 Planejado, não implementado. O "o quê" está em
[redesenho-admin.md](../docs/modulos/redesenho-admin.md).

- **O sujeito do painel é o condomínio, não o tipo de documento.** Pedido do
  Pedro: *"selecionando um condomínio você teria acesso a todos os orçamentos,
  contrato, O.S., NF"*. A medição confirmou que o prédio já existia em três
  fichas parciais (gaveta do Dashboard, coluna de Clientes, lista de
  Orçamentos), e nenhuma era inteira.
- **A lista da carteira fica, ao lado da ficha.** Ele pediu para imitar os
  sistemas profissionais, e os quatro olhados (Jobber, ServiceTitan, Auvo,
  Field Control) mantêm os dois: o cliente como registro central **e** uma lista
  por tipo de documento no menu. A pergunta que só a lista responde é "quais
  orçamentos foram aprovados esta semana e ainda não têm nota", sem abrir prédio
  por prédio. **As duas são o mesmo componente**, uma com filtro de prédio. Não
  duplicar lógica é o que faz a ficha caber num `admin.js` de 17.900 linhas.
- **⚠️ Revisão da regra de superfície de agosto.** A regra do Chapa no admin
  era "marinho é moldura; placa clara é o que ABRE POR CIMA" (seção "Painel
  admin — aproximar do Chapa", acima). O Pedro inverteu em 18/11: **área de
  trabalho clara**, e o que abre por cima (gaveta, ficha, modal) **um degrau
  mais escuro**, *"pra não ficar tudo em um branco chapado"*. Motivo dele: o
  painel escuro lê como pesado e pouco profissional para quem passa o dia nele.
  O menu lateral continua marinho, e a técnica continua a mesma: remapear
  tokens no contêiner, não reescrever regras.
- **O app mobile fica de fora do tema claro, por enquanto.** Ele herda os tokens
  de `public/admin.css`; trocar o valor global levaria o app junto sem decisão
  sobre ele. Os tokens claros entram escopados no contêiner do painel. Não é
  paleta paralela: mesmos nomes, outros valores, numa subárvore.
- **Nada sai do menu sem autorização.** A fase de retirar telas antigas é a
  última, e separada.
- **A ficha desenha linhas próprias em vez de reusar as tabelas das telas
  (18/11, na implementação).** O plano dizia "o mesmo componente com filtro".
  As tabelas de O.S., Orçamentos e Contratos são presas aos KPIs, abas, busca
  e lote da própria tela, e parametrizá-las mexeria nas ~80 ações que gravam.
  O que importa não duplicar é **dado e regra**: a ficha lê as mesmas coleções
  (`_osData`, `_avData`, `_chamadosData`) e abre os mesmos modais. O HTML da
  linha, mais simples, é o único repetido.
- **A ficha vive em arquivo próprio** (`public/admin-condominio.js`), no molde
  do `condo-picker.js`: o `admin.js` já tem ~17.900 linhas, e um arquivo
  separado deixa a fase 3 mexer na nav sem passar pelo meio dele.
- **O menu de 9 grupos é desenhado POR CIMA da nav antiga, que continua
  mandando (fase 3).** Reescrever a nav exigiria achar todo ponto do `admin.js`
  que lê ou escreve nela: o recorte do operador (`style.display`), os 7
  badges, o `.active` do `showSection`, a varredura de rótulo órfão. Manter a
  nav antiga escondida como fonte da verdade e só LER dela deixou essas regras
  intocadas, e por isso o operador saiu certo no primeiro teste.
- **Tela que divide grupo vira subaba, e nenhuma sai.** "Nunca remova
  funcionalidade sem autorização" vale para as telas que o Início absorve
  (Dashboard, Alertas, Telemetria): elas continuam a um clique, como subabas.
  Decidir se alguma sai é a fase 5.
- **O admin deixa o chanfro e a etiqueta mono (fase 4, 18/11).** Pedido do
  Pedro: *"deixa como é nos sistemas profissionais"*. O Chapa nasceu como
  linguagem de peça de venda (landing, login, painel do cliente); no admin, que
  é ferramenta de oito horas por dia, o chanfro em cada botão e selo e o mono
  em caixa alta em todo rótulo eram justamente o "pesado visualmente" do
  pedido de origem. Ficam a marca (marinho no menu, amarelo na ação) e os
  tokens; saem o corte e a etiqueta gravada. **Só no admin:** landing, login e
  painel do cliente continuam Chapa.
- **"Onde você está" deixa de ser amarelo.** Menu e aba aberta usavam a placa
  amarela, a mesma do botão primário. Com o amarelo em tudo ele parou de dizer
  "olhe aqui" (diagnóstico do plano). Agora é um degrau de claro no menu e
  branco no controle segmentado; o amarelo é só ação e atenção.
- **A tela de abertura passa a ser o Início, não o Dashboard.** O plano
  aprovado diz que o Início é "a fila do que pede ação", e é o que o mercado
  faz (ver redesenho-admin.md). O operador continua abrindo em Alertas.

## Admin: reestruturar telas, não reagrupar menu (19/11/2026)

**Decisão do Pedro:** o redesenho de 18/11 foi recusado como "abas com as
mesmas telas dentro". A régua passa a ser: **dado repetido em várias telas
vira uma tela só**; o que tem ciclo de vida próprio fica. Daí: Alertas some
dentro do Monitoramento (com Telemetria e Mapa), WhatsApp entra no Atendimento
como canal do chamado, Notas vão para o Financeiro (Orçamentos para no
aprovado), Configurações e Colaboradores vão para o menu do usuário.

**Por quê:** reagrupar menu sem mudar a tela não muda o trabalho de ninguém.
**Lição:** antes de desenhar, perguntar "esta tela precisa existir?" para
cada tela, com o inventário do que ela mostra, e mostrar maquete antes de
mexer no `admin.js`. Ver
[redesenho-admin.md](../docs/modulos/redesenho-admin.md).

## Atendimento: conversa e chamado em filas separadas (19/11/2026)

**Decisão do Pedro:** as conversas do WhatsApp não entram na fila dos
chamados; uma troca "Chamados | Conversas" separa as duas filas na mesma tela.
**Por quê:** a IA resolve a maior parte das conversas sozinha; misturadas,
elas enchiam a fila e escondiam o chamado urgente. **Descartado:** fila única
no molde do Zendesk (lá toda mensagem vira ticket, aqui não) e o WhatsApp como
item próprio no menu (o menu volta a crescer e a conversa fica longe do
chamado que ela gerou). Ver
[redesenho-admin.md](../docs/modulos/redesenho-admin.md).

## Peças da O.S.: usadas e a orçar na mesma lista (20/11/2026)

Pergunta feita ao desenhar as peças no orçamento ([pecas-no-orcamento.md](../docs/modulos/pecas-no-orcamento.md)):
`os_pecas` é o que o técnico usou ou o que falta? Resposta do Pedro: **as duas
coisas** — a mesma lista do app guarda peça usada na visita e peça a orçar.

- **Por isso a peça ganha uma marca (`usada` | `a_orcar`) antes de qualquer
  "trazer para o orçamento".** As duas são cobradas, mas o síndico aprova
  coisas diferentes, e o PDF precisa dizer qual é qual.
- **As antigas ficam sem marca (NULL), não adivinhadas pelo texto.** Quem
  marca é uma pessoa, na hora de orçar.
- **Peça usada também é cobrada por orçamento** (Pedro, 20/11/2026), depois
  da visita. As duas vão para o orçamento; o que muda é o bloco no PDF
  ("utilizadas na visita" × "a instalar"), porque o síndico aprova coisas
  diferentes: uma cobrança do que já foi feito e um serviço a fazer.
- **O risco que sobra é cobrar a mesma peça duas vezes**, e a trava é a
  origem na linha (`os_peca_id`): peça já em orçamento não recusado não
  entra de novo.

## Decisões descartadas (e por quê)

Registradas para não serem "redescobertas" e refeitas. Se o escopo mudar, o
desenho em camadas original continua válido.

- **Tabelas agregadas de leituras — `leituras_agregadas_hora`/`_dia` (Fases 9A,
  9B) ❌.** O produto **não precisa** de histórico > 60 dias (confirmado com o
  usuário). Com a política de retenção (9C) a tabela `leituras` estabiliza em
  ~600 MB; gráficos > 7 dias são servidos com buckets diários
  (`DATE_TRUNC('day', ...)`) direto da raw. Sem tabelas agregadas, sem
  roteamento de query por granularidade (**9D** também descartada).
- **WebSocket no WhatsApp ❌/⏸️.** Polling de 5s na conversa selecionada atende
  o volume atual. Reavaliar só se o volume crescer muito.
- **`leaflet.markercluster` ⏸️.** Adiado até o nº de condomínios justificar
  clusterização dos pinos.
- **Evolution API / Z-API ❌ → Meta Business API.** Evolution era complexa de
  hospedar no Railway; Z-API tinha risco de ban. A Meta (número oficial
  verificado) elimina o risco de ban ao custo de tarifa por conversa.
- **Fallback OSM no proxy de tiles ❌.** Carto é estável e o OSM oficialmente
  proíbe proxy em apps — manter só o Carto.
- **Tabelas `*_arquivados` para histórico ❌.** Cleanup só deleta; quem precisa
  de histórico longo usa Relatórios. O WhatsApp do cliente mantém o histórico
  dele independentemente — nosso DELETE só apaga a cópia local.

## Lições aprendidas (cicatrizes)

- **Exclusão em cascata que o aviso não nomeia é exclusão às cegas
  (2026-11-11).** O "Excluir permanentemente" do condomínio pedia senha e
  falava em *"reservatórios, leituras e alertas"*. Por baixo, levava O.S.
  finalizadas, fotos, peças, chamados e orçamentos. As primeiras O.S. de
  produção sumiram assim, e o dono do sistema tinha certeza de que ninguém
  tinha apagado nada, porque ninguém apagou O.S.: foi apagado um condomínio.
  Pedir senha protege contra quem não devia apertar o botão, não contra quem
  não sabe o que o botão leva. Duas regras ficaram. Primeira: histórico de
  atendimento não se apaga por cascata, e o prédio com O.S. finalizada é
  inativado. Segunda: a lixeira mora no **banco** (trigger), não na rota,
  porque a próxima cascata pode vir de um caminho que ainda não existe.
  Descartado: trigger que **bloqueia** o DELETE de O.S. finalizada. Ele
  quebraria a limpeza dos testes de rota, que apagam O.S. finalizada que eles
  mesmos criaram, e a lixeira já torna qualquer perda recuperável.

- **Migration marcada como pendente depois de já ter subido custa igual à de
  baixo (2026-09-15).** A doc dava 079, 080, 082 e 085 como "aplicadas só em
  TESTE" — três lugares diferentes, o mais antigo desde 31/08. Todas estavam em
  produção, e `planos_atribuicoes` já tinha **4 linhas** lá: não era só a
  migration ter rodado, era gente usando a tela. A sessão começou listando
  "rodar migration em produção" como o bloqueador nº 1 do projeto, e não havia
  nenhuma para rodar.
  **A Fase 7E ensinou a não marcar como concluído antes de aplicar; esta é a
  mesma dívida virada do avesso — aplicar e não marcar.** O prejuízo não é
  simétrico só no papel: bloqueador falso na doc afunda o bloqueador
  verdadeiro, e ninguém confere o que a doc já afirma. A regra que fica: quem
  roda a migration atualiza a linha no mesmo minuto, e quem **lê** um
  "⏳ falta produção" com mais de uma semana confere antes de acreditar — é uma
  consulta de leitura ao `information_schema` contra o `DATABASE_URL` de prod,
  custa segundos. Ver o cabeçalho de [`active-work.md`](active-work.md).

- **`novalidate` transfere a validação inteira para o JS, e `if (!campo)` não é
  validar (2026-08-25).** O Pedro leu na tela de orçamentos *"Enviamos um
  código de 6 dígitos para comer"* e perguntou o que era aquilo. A palavra veio
  de quem digitou; o defeito era nosso. O `<form>` tinha `novalidate` — que
  desliga a checagem do navegador e faz do `type="email"` só o teclado do
  celular — e do lado do JS a única guarda era "está vazio?". Como o
  `/auth/codigo` responde neutro de propósito (dizer "não existe" viraria um
  verificador de quem é cliente), nada mais barrava, e a tela anunciava a
  palavra com confiança. **A frase absurda era o sintoma; o defeito era a
  entrada não validada, e ele existia desde que o cartão nasceu.** Ao escrever
  `novalidate`, escrever a validação junto, no mesmo commit. E a mensagem de
  erro fala do que a PESSOA escreveu, nunca da conta dela — senão o conserto
  desfaz a neutralidade.

- **Nunca varrer um arquivo até "a próxima linha que é só `}`" para apagar uma
  função (2026-08-13).** Escrevi um script de limpeza de órfãos no `cliente.js`
  que procurava o fechamento de cada função assim; ele não encontrou o
  terminador que esperava, varreu até o fim do arquivo e **truncou 1.879 linhas
  para 41**. Salvou o dia o arquivo estar versionado e as edições estarem todas
  registradas na conversa — deu para restaurar do git e reaplicar a sequência.
  A regra que fica: **remoção em lote por script se faz com um parser ou não se
  faz.** Para apagar um punhado de funções, `Edit` com o texto exato de cada
  uma é mais lento e não tem esse modo de falha. E antes de qualquer script que
  reescreva um arquivo grande, commitar ou copiar.
- **CSS compartilhado carrega arquitetura junto, não só aparência.** O painel do
  cliente herdou do `admin.css` a paleta, mas também a navegação (duas seções
  para o mesmo dado), a densidade e o vocabulário. Quando duas telas atendem
  públicos diferentes, compartilhar a folha de estilo é uma decisão de produto
  disfarçada de decisão técnica.
- **Marcar fase como "concluída" antes de rodar a migration em produção** gera
  bug silencioso (código referencia tabela que não existe). Rodar
  `scripts/migrate.js` **imediatamente** ao mexer no schema, mesmo em dev.
- **`TRUNCATE ... CASCADE`** propaga ignorando `ON DELETE SET NULL` e arrasta
  logins — usar DELETE explícito (ver `limpar-dados-teste.sql`).
- **Cleanups em lote** com hard floor + `dry_run` + cap de lotes: um erro de
  digitação na retenção poderia apagar tudo; o piso protege.
- **Payload que devolve só o valor RESOLVIDO apaga o valor CRU (2026-08-24).**
  A lista `GET /admin/orcamentos/avulsos` devolvia `valor_total`
  (`COALESCE(o.valor, soma dos itens, 0)`) e **não** a coluna `orcamentos.valor`.
  Como o modal do admin decide "modo manual ligado" por `o.valor != null`, todo
  orçamento aberto a partir da lista nascia com o campo do total manual vazio —
  e o "Salvar" seguinte mandava `valor: null`, **apagando** o total manual no
  banco. O PDF continuava certo até alguém salvar, o que fez o defeito parecer
  de exibição ("no PDF vai o valor, no sistema fica R$ 0,00") por meses. Três
  orçamentos aprovados foram a zero assim (OR-000170, OR-000169, OR-000105) e
  os valores não são recuperáveis — não há tabela de auditoria com o antigo.
  A regra que fica: **quando a tela EDITA um campo, o payload tem de trazer a
  coluna crua, não só o número já resolvido.** O agregado serve para exibir; o
  cru é o que volta no `PATCH`. E, no front, campo que não foi lido do servidor
  não deve ser enviado de volta — `_avAcao` só manda `valor` quando a chave
  existe no registro, para que a próxima quebra de payload vire "não atualizou"
  em vez de perda silenciosa.
- **SDK que devolve erro em vez de lançar transforma `await` em mentira
  (2026-08-21).** O `resend` retorna `{ data, error }`: numa falha de API a
  Promise **resolve**. Seis chamadas em `email.js` faziam `await send({...})`
  sem olhar o retorno, e o sistema marcava orçamento como "enviado" sem ter
  enviado — por meses, e sem deixar rastro em log. A regra que fica: **ao usar
  SDK novo, conferir se o erro vem por exceção ou por valor de retorno antes
  de escrever o primeiro `await`.** `await` só é garantia de conclusão, nunca
  de sucesso. E todo envio externo passa por um helper único, que é onde essa
  checagem mora.
- **`OTP_DISABLED` precisa de `.trim()`** — comentário inline no `.env`
  (`OTP_DISABLED=true   # ...`) quebrava a flag.
- **`Unexpected token '<', "<!DOCTYPE "` no front = o Express respondeu HTML.**
  Erros que não chegam às rotas (413/400 do body-parser, 404, 502 do proxy)
  caíam no handler padrão do Express, que responde uma página HTML — o
  `.json()` do front estourava e escondia o erro real. Custou tempo no envio de
  orçamento por e-mail: a assinatura de 7,6 MB virava POST de 10,1 MB e batia
  no limite de 8 mb do `express.json`. Hoje `src/app.js` tem handlers finais de
  404/erro em JSON. **Ao debugar "não é JSON válido", olhe o status HTTP e o
  `content-type` antes de suspeitar do front.**
- **Imagem grande: reduzir no cliente > aumentar o limite do servidor.**
  Subir o limite do `express.json` resolveria só o upload — o e-mail embute a
  assinatura como data URI e o Gmail apara mensagens acima de ~100 KB. Por
  isso `_avPrepararAssinatura` (canvas, 600 px, PNG com fallback JPEG)
  redimensiona antes de enviar: 7,6 MB → 89 KB, e o blob no banco também
  fica pequeno.
- **API de terceiro pode trocar de provider por baixo e continuar
  respondendo 200 (2026-08-25).** O `/api/cep/v2` da BrasilAPI passou a ser
  atendido pelo `open-cep`, que devolve o **centroide do município** no campo
  `location.coordinates`. Resposta válida, schema idêntico, número plausível —
  e todo condomínio de São Paulo caindo na Sé. A regra que fica: **coordenada
  vinda de fora precisa de um sinal de granularidade antes de virar pino.**
  Aqui o sinal é o campo `service` da própria resposta, checado em
  `_coordsDeCep`; a fonte preferida virou a AwesomeAPI, que geocodifica em
  nível de rua. Também vale o oposto do instinto: quando algo "que funcionava
  perfeitamente" quebra sem deploy, o suspeito é o serviço externo, não o
  código — dá para confirmar em um `curl` comparando dois CEPs de bairros
  distantes e vendo se a coordenada repete.
- **Anexo e link no mesmo e-mail são dois caminhos, e o cliente escolhe o que
  não responde (2026-08-25).** O e-mail de orçamento saía com o PDF anexado e
  com o botão do painel. O anexo abre em um clique; o botão pede login. O
  síndico lê o PDF, fecha o e-mail, e a resposta — que é o ponto do painel —
  nunca chega. Passou a ser um OU outro: com painel, só o link; sem painel
  (pessoa física, condomínio sem usuário), só o anexo. A regra que fica:
  **quando uma tela existe para receber uma ação, o e-mail não deve oferecer um
  atalho que a contorna.**
- **`height:auto` não existe no Outlook (2026-08-25).** O motor do Word combina
  a largura declarada com a altura **nativa** do arquivo e entrega a imagem
  esticada — foi assim que o logo do e-mail chegou achatado no primeiro envio
  real. Imagem em e-mail leva `width` e `height` explícitos, no atributo e no
  estilo. E a altura é **calculada do arquivo** (IHDR do PNG), não digitada:
  número fixo no código volta a mentir na primeira troca de logo.
- **Link de e-mail não deve trocar de página para pedir login (2026-08-25).**
  A tela de orçamentos mandava quem chegasse sem sessão para `/login?next=…`.
  O `next` funcionava, mas o custo estava antes dele: a pessoa clicou num link
  sobre **um documento** e a primeira coisa que viu foi um formulário em outro
  lugar — e qualquer falha no meio (allowlist, `next` perdido, senha errada)
  a deixava no painel sem o orçamento. O login virou cartão sobre a própria
  página, com a URL intacta. A regra que fica: **quando o destino é um
  documento específico, a autenticação entra por cima dele, nunca no lugar
  dele.** Vale para 401 no meio do caminho também — reabrir o cartão preserva
  o que a pessoa estava fazendo; redirecionar joga fora.
- **A senha do síndico não protegia nada, e custava caro (2026-08-25).** Em
  produção o OTP por e-mail já era exigido em **todo** login — o atalho
  `OTP_DISABLED` só vale fora de produção. Ou seja, quem controla o e-mail do
  síndico sempre entrou, com ou sem senha; ela só somava um segredo para o
  escritório criar, mandar por e-mail e o cliente esquecer, num sistema que
  **não tem recuperação de senha**. O cliente passou a entrar só com e-mail +
  código. A regra que fica: **antes de melhorar como um segredo é distribuído,
  conferir se ele ainda está protegendo alguma coisa** — aqui a resposta era
  não, e a melhoria virou remoção. Usuário interno manteve senha porque entra
  todo dia e ali o código a cada login seria pedágio, não proteção.
- **A tela de login não deve perguntar quem você é (2026-08-25).** O incômodo
  veio do Pedro: os dois públicos entram pela mesma `telemetria.generalbombas`,
  e por isso o login tinha um botão perguntando se a pessoa era de condomínio
  ou não. O que aquele botão pedia era que ela se classificasse **dentro da
  nossa modelagem de dados** antes de digitar qualquer coisa — e quem chega ali
  pelo link do orçamento sabe o próprio e-mail, não sabe se é "condomínio" ou
  "equipe". O `role` já decidia o caminho no servidor. Virou identifier-first:
  `POST /auth/metodo` recebe o e-mail e responde qual campo mostrar. A regra
  que fica: **quando a tela faz uma pergunta que o servidor consegue responder
  sozinho, ela está pedindo que o usuário adivinhe a implementação.**
- **Descartado: separar os painéis em domínios diferentes (2026-08-25).** Era a
  outra saída para o mesmo incômodo. Custa DNS, certificado, sessão que não
  atravessa domínio, service worker duplicado e o dobro do `?v=N` — e não
  resolve o problema: quem salvou o link errado, ou clicou num e-mail antigo,
  continua caindo no lugar errado, agora sem nem um botão para corrigir.
  Separar **move** a escolha para a URL em vez de eliminá-la. Volta a fazer
  sentido só se o painel do cliente virar produto com marca própria, ou por
  exigência de isolamento — nenhum dos dois é o caso.

- **A carta é só a carta (2026-08-27).** Os dois modos de envio do orçamento
  nasceram em 25/08, mas por dois dias o `modo` escolheu só as **entradas** —
  destinatário, texto, anexo, link — e o HTML continuou sendo **um**, o
  estruturado. A carta escrita pelo operador saía com a faixa "Orçamento
  comercial", a caixa "Informações do orçamento" e o "Atenciosamente / General
  Bombas" da casa em volta dela.
  Isso não era só feio: a caixa repetia número, cliente e validade que a carta
  já tinha dito e que o PDF anexo traz inteiros, e a assinatura pessoal do
  operador entrava **ensanduichada** no fecho da empresa — como se ele
  assinasse embaixo de um nome que não é o dele.
  A escolha: **quem manda carta escolheu falar com a própria voz**, e o
  documento inteiro vai anexo. Moldura de sistema ali não acrescenta contexto,
  disputa com o texto. O modo `painel` continua estruturado, porque lá o corpo
  é fixo e a caixa é justamente o que dá contexto antes do botão.
  A regra que fica: **separar o conteúdo sem separar a forma não separa nada.**
  Quando dois caminhos existem porque servem a públicos diferentes, o template
  faz parte do caminho — e um comentário afirmando a divisão não a implementa.
  Havia três comentários no código dizendo "isto só existe no modo carta"
  enquanto o HTML tratava todo mundo igual.

- **Revogado: "sai a marca, não as palavras" (2026-09-10).** De 08 a 10/09 a
  barra do operador escondia a `.barra-in` inteira abaixo de 420px. A lógica
  era defensável — a marca era a única peça da barra que não respondia por
  nada, e "Aprovados"/"Preventivas" são a navegação calibrada em 28/08 para
  quem tem pouca familiaridade com computador. O Pedro viu no PWA instalado e
  revogou: *"preciso da logo"*.
  O que a revogação ensinou não foi sobre a marca, foi sobre a **conta**. O
  comentário do `operador.css` afirmava "6px de sobreposição a 390, 36 a 360 e
  53 a 320" e mandava, na linha seguinte, "MEÇA, não deduza". A 390 não havia
  sobreposição nenhuma: **sobravam 12px**. A marca tinha sido escondida de uma
  largura em que ela cabia.
  ⚠️ **E eu errei a segunda conta também**, na primeira tentativa de corrigir a
  primeira: escrevi "a barra pede 417,1px" somando os recuos laterais duas
  vezes, e concluí que uma linha era impossível em qualquer telefone. Era
  possível — cabe de 376px para cima. Duas contas de cabeça seguidas, as duas
  erradas, cada uma levando a um desenho diferente.
  A regra que fica: **um comentário que manda medir e traz um número à mão é um
  número à mão** — e a moral não é que gente erra conta, é que **medir precisa
  ser mais barato do que estimar**, senão ninguém mede. Virou
  `scripts/medir-barra.js`, que lê o header real das telas e afere sozinho.
  A segunda regra: **verificar não é reconferir a própria conta, é medir o
  resultado.** As três rodadas anteriores e as minhas duas todas "conferiam"
  aritmética; nenhuma tinha aberto a barra num telefone e perguntado ao layout.

- **Nota fiscal pelo Omie, não por gateway (2026-11-17).** O plano antigo era
  um gateway (Focus NFe, eNotas, NFe.io) cobrando por nota. Descartado porque
  a General **já emitia tudo à mão no Omie**: prefeitura, certificado A1 e
  cadastros já estavam lá, e o financeiro e o contador trabalham ali. Um
  gateway tiraria a nota desse lugar. O addon de API (R$ 49,90/mês fixo) custa
  menos que a emissão manual. A calculadora aberta da Receita (CBS/IBS) ficou
  dispensável pelo mesmo motivo: o Omie já calcula na OS.
  **Uma nota por orçamento** foi decisão do Pedro: com qualquer peça sai só
  DANFE, com o serviço embutido nas peças. Isso evita duas notas para um
  documento que o síndico aprovou como um só.
  **Copiar o molde, não o cadastro.** O cadastro de serviços do Omie tem três
  itens com 140101, mas 7 de 10 OS reais não usam nenhum deles e põem os
  códigos direto na linha. A integração reproduz o que já sai hoje. Um molde
  "mais correto" mudaria a nota do cliente sem ninguém ter pedido.
  **Classificar peça × serviço é trabalho de gente.** A linha do orçamento é
  texto livre ("Bomba Thebe 2cv" e "CONSERTO Mod: Bomba Thebe" diferem por uma
  palavra). A heurística sugere e a pessoa confirma; sem confirmação, não
  emite. Errar aqui é emitir o documento fiscal errado.
  **Kill-switch `OMIE_EMISSAO`:** o Omie não tem sandbox. Com as chaves no
  `.env`, o dev local emitiria nota real para orçamento de teste. Preparar e
  conferir funcionam sem a variável; emitir não.
  A regra que fica: **antes de dizer que um método não existe numa API,
  procurar no endpoint irmão.** `FaturarOS` está em `/servicos/osp/`. Lendo só
  `/servicos/os/`, o roadmap passou horas afirmando que faturar era "levar a
  OS à etapa 50".

- **DANFE: o sistema sugere o produto, quem emite escolhe (2026-11-18).** A
  NF-e só aceita produto cadastrado no Omie, e a linha do orçamento é texto
  livre. Antes de construir, cruzamos os 97 itens dos orçamentos aprovados com
  os 1.318 produtos: a maioria existe, mas "Adaptador com rosca" bateu 100% com
  três produtos de NCM diferente, e "Cotovelo 60mm" com um cotovelo de 75 mm.
  Casar sozinho poria NCM errado em documento fiscal. Ficou: sugestão
  ordenada pelo que a General **já fatura**, busca, e a escolha lembrada pela
  descrição para a próxima vez.
  **Descartado:** cadastrar produto novo no Omie pelo sistema (o NCM é com o
  contador); casar automaticamente acima de um limiar de semelhança (o
  exemplo do adaptador tinha 100%).
  **Quantidade não vira 1 na DANFE.** Na NFS-e, a linha cujo total rateado não
  divide pela quantidade vai como 1 unidade com o texto "N un.". Na NF-e o
  item é o produto do cadastro e 26 válvulas são 26: a linha vira dois itens
  do mesmo produto, (q−1) a u e 1 a u + o resto. Unitário de 3+ casas
  dependeria de uma configuração do Omie que não dá para testar sem emitir.
  **CFOP pelo histórico, não pelo cadastro:** o campo `cfop` do produto está
  vazio nos 1.318, e quem fatura escolhe (5.405 nos itens com ST). O sistema
  repete o último CFOP com que o produto saiu.
  **Parcelas pelo código 999, não 002/003 (18/11/2026).** À mão a General usa
  002/003 e edita as datas na tela. Pela API, a documentação diz que só o 999
  aceita lista de vencimentos; com os outros o Omie calcula as datas sozinho,
  e a 1ª parcela em 5 dias (o costume da casa) se perderia. A quantidade vem
  do texto livre do orçamento só como ponto de partida — o texto não é
  contrato ("até 03 vezes").
  **Sugestão pelo começo da linha (18/11/2026).** Tanto em peça × serviço
  quanto em qual produto: o português do orçamento põe primeiro o que a
  coisa é ("Cola para tubo pvc", "Zeolita… Limpeza…"). Palavra solta no meio
  enganava as duas sugestões. Conferido nas 507 linhas de produção antes de
  trocar.

## Agenda da empresa (18/11/2026)

- **A agenda acompanha o faturamento do Omie; não emite.** Conferido pela API:
  as notas das preventivas saem do faturamento de contratos do próprio Omie
  (151 contratos lá, 71 notas no mesmo dia em 03/11). A fase "emitir em lote"
  que eu tinha proposto foi descartada: daria nota em dobro.
- **A cópia do Omie vive no banco, atualizada por job.** O Omie recusa a mesma
  consulta repetida em menos de ~1 min ("Consumo redundante"); ler a API a cada
  clique na agenda quebraria na segunda pessoa que abrisse a tela.
- **Pagamento de funcionário é compromisso repetido, não dado do Omie.** O Pedro
  confirmou que ele não está lançado como conta a pagar.
- **O financeiro é só do admin** (pagamento, financeiro e o faturamento do
  Omie). Decisão do Pedro. Quem filtra é a rota, não a tela.
- **Compromissos ficam numa tabela; o resto é lido de onde já mora.** Retorno
  de O.S., contrato e preventiva não são copiados para `compromissos`: copiar
  criaria duas verdades para manter em dia.

### Concluir, "só esta" e a agenda do turno (27/11/2026, migration 111)

- **Copiar das agendas profissionais, não inventar.** O Pedro pediu "veja como
  agendas profissionais fazem pra gente copiar": o alcance da mudança numa
  série é o do Google Agenda ("só esta / esta e as próximas / todas"), o
  círculo de feito é o da visita do Jobber. Maquete aprovada antes do código.
- **A série continua uma linha; a vez mudada é exceção pelo início original**
  (o `RECURRENCE-ID` do iCalendar). Alternativa descartada: expandir a série em
  linhas (uma por vez) — quebraria a repetição sem fim e o "todas".
  "Esta e as próximas" corta a série e cria outra, como o Google faz.
- **Marcar a visita feita não fecha o chamado.** O chamado fecha pela O.S.; a
  visita é só o compromisso de ir. Ao contrário: a O.S. finalizada no dia
  marca a visita sozinha, para o técnico não precisar de outro clique.
- **Reunião não fica atrasada.** Reunião que passou aconteceu (evento, não
  tarefa). Visto na tela de teste: a reunião semanal enchia a aba Atrasados.
- **Agenda-se onde se despacha.** A primeira versão da agenda do turno tinha a
  fila "A agendar" como caminho: o operador abria o chamado no Turno e ia à
  Agenda marcar o dia. O Pedro apontou a redundância; "Quando: Agora / Outro
  dia" no Despachar e no Novo chamado resolve no mesmo gesto (como Jobber e
  Housecall: agenda-se no trabalho, o calendário é para ver).
- **O operador tem a agenda, só com visitas e chamados** (decisão do Pedro em
  27/11). A rota filtra; a tela do operador é própria, no painel do turno, e
  não importa nada do admin (regra das telas do operador).

## Cobrança dos atrasados (23/11/2026)

- **Só os títulos das notas que o sistema emitiu, de novo.** Eu tinha proposto
  listar todos os vencidos do Omie (Sicredi e Bradesco juntos); o levantamento
  mostrou 190 "atrasados" (R$ 268,7 mil), 67 com mais de um ano — a herança sem
  baixa. Perguntado entre "antigos separados por data de corte" e "só do
  sistema", o Pedro manteve a decisão de 20/11: só do sistema. Hoje a lista
  nasce quase vazia, e é o esperado.
- **A baixa vem do Omie; a conferência pelo arquivo do banco ficou de lado.**
  O Sicredi baixa sozinho pela API, e o Pedro confirmou que o retorno do
  Bradesco é importado no Omie. Ler o `.RET` no sistema faria a mesma baixa
  por dois caminhos. "Marcar como pago" existe para o que o banco não vê
  (PIX direto, acerto) e só vale no sistema.
- **Integração do Bradesco por API: deixada para depois.** Existe pelo Net
  Empresa (Serviços Operacionais → API → Integração com parceiros →
  Contratação, parceiro OMIE), mas pede um "documento de apoio ao negócio"
  que ninguém soube dizer qual é. O Pedro preferiu seguir sem ela.

## Boleto junto com a nota (23/11/2026)

- **O banco é escolhido nota a nota.** Sicredi ou Bradesco no modal, padrão
  Bradesco (a conta das avulsas feitas à mão). Pedido do Pedro: "escolher
  parcelamento e vencimento assim como é no Omie".
- **O sistema gera o boleto, não a remessa.** A API do Omie não entrega
  remessa. Cheguei a levantar o CNAB 400 do Bradesco (carteira 09, nosso
  número e multa/juros vêm do Omie), mas o Omie também gera remessa e o
  número sequencial de duas fontes se atropelaria no banco. O Pedro decidiu:
  ele continua tirando a remessa no Omie.
- **A parcela única ganhou data e vai com `999`.** Com boleto, deixar o Omie
  decidir o vencimento da nota à vista não servia. A primeira nota à vista em
  produção confirma que o Omie aceita `999` com uma parcela.
- **Falha no boleto não derruba a nota.** São duas coisas no Omie: a nota já
  emitida fica, e o boleto tem estado e "tentar de novo" próprios.

## Orçamento vencido: arquivar é estado da lista, não do documento (23/11/2026)

- **Coluna `arquivado_em`, não um status novo.** Um status `arquivado` ou
  `expirado` tiraria o orçamento da tela do cliente e travaria a resposta pelo
  painel (que só aceita `enviado`), e mexeria em relatórios que contam status.
  O pedido era limpar a fila do escritório; o síndico que resolve aprovar um
  vencido continua podendo.
- **Volta com validade nova, não com botão "desarquivar".** Desarquivar sem
  mudar a validade seria desfeito pelo job na volta seguinte. O reenvio só
  desarquiva com a validade em dia pelo mesmo motivo.
- **Apagar segue a lixeira (089), não uma tabela de arquivados.** O DELETE
  deixa a cópia com o motivo em `contexto`; recuperar é o mesmo
  `jsonb_populate_record` de sempre. Fica de fora o que tem chamado,
  movimentação de equipamento, nota ou resposta: aí o orçamento é histórico de
  atendimento. Prazo: 90 dias depois de arquivar, escolhido pelo Pedro em 23/11/2026 (com
  validade típica de 30 dias, uns 4 meses desde o envio).
- **Lembrete sem anexo e com trava de ambiente.** O documento já foi no
  primeiro e-mail; gerar PDF (Puppeteer) num job em segundo plano é risco sem
  ganho. A trava `ORCAMENTO_LEMBRETE_EMAIL=1` é a mesma lição do
  `COBRANCA_EMAIL`: o banco de teste tem e-mail de cliente de verdade.

## A nota fiscal é uma página, não um modal (23/11/2026)

Pedro perguntou se o modal da nota ("o mesmo do orçamento") era a melhor forma
e pediu para ver como os sistemas profissionais fazem. A primeira resposta
(o modal virou conferência + faturamento) não era o que ele esperava. Com a
pesquisa (ajuda do Omie, Bling, Conta Azul, Tiny; API do Omie) e a maquete de
duas opções (`/dev/_nota-preview.html`), ele escolheu a **B**: a nota como
documento com endereço, rascunho, impostos antes de emitir, espelho e, depois,
número, situação, PDF, boletos e histórico na mesma página.

- **Por quê:** é o modelo dos ERPs que ele usa e conhece (o Omie tem
  "Conferir" com prévia antes de "Faturar Agora"; o Bling salva a nota antes
  de emitir). O modal escondia a nota depois de emitida no trilho do orçamento.
- **Uma coluna jsonb, não uma tabela de notas:** a regra continua "uma nota
  por orçamento" e o estado já mora em `orcamentos.nota_*`. Tabela própria só
  faz sentido no dia em que houver nota avulsa ou mais de uma por orçamento.
- **Impostos que não existem não aparecem.** A General é do Simples: o Omie
  simula tudo zerado (CSOSN 102). A página mostra isso em vez de copiar a
  maquete, que tinha PIS/COFINS de exemplo.
- **Descartado:** criar a O.S. no Omie sem faturar só para ler o ISS da NFS-e
  antes de emitir. Cada desistência deixaria um rascunho de verdade no Omie.
- **Descartado:** prévia oficial do DANFE. A API do Omie não dá; o "espelho" é
  desenhado aqui e diz "sem valor fiscal".
- **Lição:** a pergunta "veja como os sistemas profissionais fazem" pede
  pesquisa de verdade e maquete antes do código. Responder de memória e já
  implementar custou uma volta.

## Orçamento: desconto mora no `valor`, e o documento não é outra tela (23/11/2026)

- **O desconto materializa o total em `orcamentos.valor`**, com gatilho em
  `orcamento_linhas`. A alternativa era ensinar o desconto a oito leitores de
  `COALESCE(o.valor, soma)` (lista, PDF, cliente, e-mail, nota, relatórios…):
  esquecer um mostraria ao síndico um total diferente do PDF. O gatilho cobre
  também as rotas que criam linha sem passar pelo editor (peças da O.S.,
  padrão de limpeza, bancada).
- **Desconto e total manual são exclusivos.** Os dois juntos deixariam
  ambíguo qual número vale.
  - ↩️ **Revisto em 21/12/2026 (migration 124).** Caso real: o cliente pediu
    "só o total" num orçamento com 3% de desconto (OR-000353). Os itens foram
    zerados e o desconto virou 3% de zero. A ambiguidade se resolve com uma
    coluna própria para a base: `desconto_base` é o valor digitado antes do
    desconto, e `valor` continua sendo sempre o total final. Por isso não foi
    preciso mexer em lista, e-mail, relatórios nem nota fiscal.
- **O documento é a mesma página**, com uma classe trocando o formulário pela
  folha; o trilho (envio, nota, resposta) não foi duplicado. Reescrever o
  formulário era risco alto num código cheio de cicatrizes.
- **Aprovado editável com confirmação, sem nova aprovação** — o item 1 da
  comparação (exigir nova aprovação) ficou para depois.
- **Foto da O.S. por referência**, não cópia: a foto continua uma só.

## Extravasamento: o ladrão de cada reservatório, não uma porcentagem (24/11/2026)

- **A altura do ladrão é cadastrada por reservatório.** Quando extravasa, o
  nível para no ladrão; com a boia fechada, para poucos centímetros abaixo. O
  ruído da sonda é do tamanho dessa folga, então "acima de 95%" daria alerta à
  toa ou nenhum alerta.
- **Tempo + histerese, e o relógio no banco.** Os 10 min seguidos (3 com a
  bomba ligada) seguram o ruído; a histerese impede que uma amostra para baixo
  zere o relógio no meio de um extravasamento real. O relógio fica em colunas
  porque o deploy reinicia o processo e o write-threshold descarta leituras.
- **Bomba ligada no ladrão é a regra forte**, e tem prazo menor: não depende
  da precisão da sonda, só de a boia elétrica não ter desligado o recalque.
- **Categoria do chamado = `vazamento`.** Criar `extravasamento` mexeria na
  régua contratual de prioridade (`prioridade.service.js`), que é compromisso
  de SLA, não preferência de tela.
- **Só no painel novo.** O legado é cópia congelada; trabalho novo não entra
  lá.
- **Descartado (por ora):** sensor no ladrão. Dá certeza, mas é hardware,
  firmware e instalação: é a etapa 2, opcional para cisterna sem bomba.

## A situação na tela é o pior entre o número e o alerta (24/11/2026)

- **O alerta manda na situação, o número só pode piorá-la.** O alerta tem
  histerese e o extravasamento só existe como alerta; a tela que olhava só o
  número desmentia o próprio alerta ao lado. A alternativa (tirar a histerese)
  voltaria a abrir dezenas de alertas com o nível parado na fronteira.
- **Faixas numa cópia no servidor**, entregue ao cliente pela API. O admin
  ficou com as duas constantes no topo do Monitoramento porque mudar o formato
  do `/admin/status` (uma lista) quebraria o legado.

## Guias: conta comum pelo emissor, tributo pelo tipo (24/11/2026)

- **A regra da conta comum é de quem cobra, não do tipo.** Com uma regra só
  para "outro", a Vivo e a Sabesp dividiam fornecedor, e o "usar sempre" de uma
  estragava a outra.
- **Tributo continua pelo tipo.** A Receita emite DAS, DARF e parcelamento, que
  vão para categorias diferentes: uma regra por emissor juntaria os três.
- **Sem certeza, não adivinha.** CNPJ mascarado e nome do beneficiário só
  preenchem o fornecedor se baterem com **um** cadastro. A Enel bate com dois
  (Enel e SPAL terminam em …93) e fica para escolher uma vez. Lançar no
  fornecedor errado custa mais que escolher.
- **A chave vem do código de barras quando dá** (empresa Febraban da
  concessionária, agência/conta do Bradesco/Itaú): o texto do PDF muda de
  layout, o código não.
- **A categoria é sugestão, não regra:** a mais usada no histórico do
  fornecedor no Omie, só leitura, e a pessoa confirma. Só vira regra no "usar
  sempre".

## Roteiro do técnico: a antecedência não atravessa o mês (24/11/2026)

- **Preventiva de dezembro só aparece em dezembro.** Pedido do Pedro ao ver o
  roteiro do José Glebson com 19 prédios de dezembro em 24/11. `proxima_em`
  marca quando o job abre o próximo ciclo (dia 1), não um vencimento; mostrar
  isso com 7 dias de antecedência punha no app serviço que ainda não existe.
- ❌ Baixar `planos.roteiro_antecedencia_dias` para 0: resolve a virada do mês
  mas tira a antecedência de preventiva que vence mais para o fim do mesmo mês.
- A antecedência continua valendo **dentro** do mês.

## WhatsApp da equipe em coexistência (25/11/2026)

- **O número da equipe não sai do celular.** Decisão do Pedro: a equipe segue
  atendendo pelo WhatsApp Business e a IA responde pela Cloud API, no mesmo
  número. Isso amarra o número da General Bombas ao caminho de Tech Provider,
  porque a Meta só libera coexistência pelo cadastro incorporado, e o
  cadastro incorporado só para Tech Provider/Solution Partner.
- ❌ **Adicionar o número pela Etapa 2 do painel:** é o caminho de número
  novo, e tira o número do app do celular (foi o que aconteceu com o
  +55 11 92209-3834, que fica como número só de API).
- ❌ **Conectar pelo app do Petzu, que já é Tech Provider:** sairia mais
  rápido, mas o telemetria ficaria dependendo do app de outro produto, e o
  atendimento da General Bombas passaria por uma integração com nome de pet
  shop.
- **Lição herdada do Petzu:** a sincronização de histórico/contatos só pode
  ser pedida uma vez e em 24 h. Os campos de webhook vão assinados **antes**
  da primeira conexão, não depois.

## Vídeos da Análise do app: quem grava e o que trava (26/11/2026)

- **O usuário grava e clica; o agente só orienta e edita.** Com o Chrome
  controlado pela extensão, a aba mostra o grupo do agente e o cursor/os
  campos se mexem sozinhos — o analista da Meta pode ler como automação
  montada. Vídeo real, mas operado por pessoa.
- **Legenda em inglês, áudio fora.** A análise é lida em inglês; a gravação
  saiu muda. A edição também é a hora de **borrar o que vazou** (notificação
  do Outlook com nome de cliente, no vídeo 2).
- ❌ **Usar o texto de uso sugerido pela IA da Meta:** genérico e promete o
  que o app não faz (relatórios ao cliente, QR codes). Resposta vaga ou
  inexata pode custar o acesso à plataforma.
- **O cartão não é a trava.** No Petzu a aprovação de Tech Provider saiu um
  mês antes do cartão, e o vídeo 1 foi gravado com o cliente escrevendo
  primeiro. Aqui a trava do vídeo 1 é o número seguir Pendente.
## Contrato do Omie ligado à preventiva: aviso, não trava (27/11/2026)

- **O aviso de nota em dobro não tira o contrato do lote.** O sistema nunca
  decide quem é faturado (decisão de 20/11). O caso que motivou (Bradesco JF ×
  RPS, as duas notas de outubro) se resolve encerrando o contrato antigo no
  Omie, e o aviso diz isso.
- **"Dobro" = mesma preventiva e MESMO VALOR.** Mais de um contrato no mesmo
  prédio quase sempre é setor (Bem Moema ×3, Maison, Edge), com valores
  diferentes; o substituto costuma repetir o valor do antigo. Prédio com dois
  serviços de verdade (Air Club, Atua) sai do aviso quando cada contrato ganha
  a sua preventiva.
- **O padrão é automático pelo prédio, sem linha no banco.** Escolher à mão
  os ~75 prédios de uma preventiva só seria trabalho sem informação nova; a
  tabela guarda só a exceção.
- **Escopo em lista fixa, não em texto livre.** O texto da nota do Omie é
  digitado à mão (asterisco, traço, "FOTOVOTAICO"), e o checklist por sistema
  na O.S. do app precisa de chave estável. O texto do Omie serve só para o
  primeiro preenchimento, que não sobrescreve o que já foi conferido.
- ❌ Ler o escopo do Omie todo mês: o cadastro da preventiva passaria a
  depender de texto digitado em outro sistema.

## Um prédio, uma preventiva — mesmo com dois contratos (27/11/2026)

- Regra do Pedro: *"o técnico vai uma vez e faz tudo"*. A preventiva segue a
  **visita**, não o contrato. Prédio com dois serviços (Air Club: bombas +
  reservatórios; Atua: bombas + caixa coletora) tem **uma** preventiva com o
  escopo somado, e os dois contratos apontam para ela.
- ❌ Uma preventiva por contrato de serviço (proposta de 27/11): dois cards do
  mesmo prédio no roteiro do técnico, para uma visita só.
- O aviso de nota em dobro continua certo nesse desenho: os dois contratos do
  mesmo prédio têm valores diferentes.
- Condomínios diferentes (endereço e CNPJ próprios, como Maison Studio e Maison
  Residencial) continuam com uma preventiva cada.

## Menu fixo: a tela atual é marcada, não removida (01/12/2026)

- Relato do Pedro: *"qnd clica mts vezes o menu muda e so fica coisas
  especificas, acho q n é assim q sites profissionais fazem"*. Cada tela tirava
  o próprio link do menu e os outros andavam uma casa; no orçamento do cliente
  sumiam até o nome e o Sair.
- Regra: **um menu por perfil, idêntico em todas as telas dele**; a tela atual
  fica marcada (`aria-current`, sublinhado âmbar). A pessoa aprende o menu uma
  vez e clica sem reler.
- ❌ Esconder o link da tela atual "porque não serve para nada ali": é o que
  fazia o menu pular.
- "Novo chamado" também é fixo. Fora do Turno ele é link para o Turno com
  `?novo=1`, porque o diálogo depende da fila carregada lá.
  ❌ Duplicar o diálogo nas outras telas: um formulário de chamado em dois
  lugares, com a lista de prédios vindo de fontes diferentes.
- Custo aceito: o celular do operador passou a usar duas linhas até 520px (antes
  uma linha de 390 a 420, pedido de 10/09). Cinco itens + botão + conta não
  cabem em 390 sem trocar palavra por ícone, que a calibragem de 28/08 proíbe.
  Aprovado pelo Pedro no mesmo dia, vendo a tela: "Está bom assim".

## Proteções do bot e Luna low (03/12/2026)

- A seleção de modelo continua sendo do usuário pelo painel. Luna usa Responses porque function calling em low exige esse protocolo; GPT-4o/mini continuam compatíveis. Não alterar automaticamente o modelo salvo nem o prompt personalizado.
- Regras obrigatórias são acrescentadas pelo servidor, inclusive com prompt personalizado, para não depender de restaurar o roteiro no painel. Recibos e resumos são do servidor; nenhuma nova chamada ao modelo pode apagar ou inventar uma ação já tentada.
- O aceite tem referência ao resumo, com validade no JSON existente, sem migration. Compatibilidade preservada para pendências antigas.
- O Petzu inspira fontes, escopo e execução verificável; suas regras de reservas, preços e marcadores textuais não são transferidas para triagem predial.
- Trabalho nesta sessão é local; produção não foi consultada nem alterada. Ver [fluxo](../docs/modulos/whatsapp-ia.md#proteções-do-atendimento-e-gpt-6-luna-low-03122026).

## Menu do WhatsApp (03/12/2026)

- O menu é opcional e serve para identificar o assunto. Surge na saudação inicial ou por pedido expresso; uma demanda já descrita segue ao atendimento sem pedir que escolha opção.
- Exatamente quatro opções. O usuário pediu explicitamente retirar “falar com atendente” da lista. Isso não revoga atendimento humano pedido por texto nem encaminhamentos necessários.
- Financeiro usa a fila humana existente, com assunto no histórico e no aviso, sem inventar integração de boleto ou saldo.
- Usar lista nativa e reconhecer IDs do servidor; transcrição em texto permite compatibilidade com a central atual, sem schema novo. Números são opções somente no contexto do menu; confirmar e avaliar mantêm seus fluxos próprios. Ver [menu inicial](../docs/modulos/whatsapp-ia.md#menu-inicial-opcional-03122026).

## Apresentação comercial da telemetria (03/12/2026)

- O usuário definiu: enviar a apresentação e depois passar para uma pessoa. Substitui a entrevista/abertura automática de pedido de orçamento no fluxo de conhecer/contratar telemetria. Telemetria já instalada permanece suporte.
- PDF versionado fora da pasta pública, copiado integralmente do arquivo fornecido. Upload autenticado à Meta evita depender de URL pública ou de caminho local do usuário no servidor. Arquivo e destinatário não são escolhidos pela IA.
- Mídia isolada por número, credencial e conteúdo; cache menor que a validade da Meta e sem reenvio automático em falha. Transferência é tentada após o documento; falha no anexo não deixa o lead sem equipe.
- O roteiro padrão é revisado no código, com exportação TXT para aplicação explícita no painel. Não sobrescrever personalização salva em produção. Regras obrigatórias reforçam a política nova durante a transição. Ver [fluxo](../docs/modulos/whatsapp-ia.md#apresentação-de-telemetria-e-roteiro-revisado-03122026).

## Nota é nota: a nota fiscal em tabela própria (07/12/2026)

- **Sintoma:** o técnico viu NT-000354/355/356 em **Aprovados** como "Peças e serviços · PODE EXECUTAR". A nota sem orçamento (113) era um `orcamentos` falso, já aprovado, e a consulta do operador (`status = 'aprovado'`) não sabia excluí-lo; a de peças pendentes do prédio também não.
- **Descartado: mais um filtro `origem <> 'nota'`.** Já havia seis espalhados (cliente, lista, documento, Hoje, Relatórios, editor) e cada tela nova teria de lembrar. Foram exatamente as duas que esqueceram que vazaram. O Pedro: *"nota é nota orçamento é orçamento, n tem pq os dois estar se confundindo"* e *"n quero gambiarra quero q arrume para ficar certo agora"*.
- **Decidido:** tabela `notas` com `orcamento_id` **opcional e único**. A nota de orçamento continua uma por orçamento (a regra de 17/11); a sem orçamento tem NT-…, prédio e itens (`nota_linhas`) próprios. Boletos, títulos e avisos apontam para a nota (`nota_id`). Nenhuma tela de orçamento precisa saber que nota existe sem orçamento.
- **O código de integração no Omie fica estável:** a nota de orçamento segue `ORC-<id>`; as notas que vieram dos orçamentos falsos guardam o `ORC-<id antigo>` com que já foram ao Omie (senão o "acha antes de criar" e a cobrança perderiam a OS/pedido). Só a nota sem orçamento nova usa o NT.
- **A página da nota abre pelo id da nota.** O orçamento é um jeito de chegar: o servidor acha ou cria a nota dele. Os nomes `nota_*` das respostas ficaram os de antes, para o front mudar o mínimo.
- **Duas migrations, não uma:** a 120 cria e copia sem apagar nada (o código velho continua de pé até o deploy); a 121 confere a cópia e só então derruba as colunas. Uma só obrigaria o deploy e a migration a acontecerem no mesmo instante.
- Ver [nota-fiscal.md](../docs/modulos/nota-fiscal.md#nota-é-nota-tabela-própria-07122026-migrations-120-e-121).

## Filtros das listas: abrir em "Todos" (07/12/2026)

- **A tela abre sempre em "Todos", sem filtro.** Pedido do Pedro: abrir já em "Pede ação" (ou "Em aberto") o incomodava, porque escondia coisa sem ele perceber. Vale para as listas do molde e para o Atendimento.
- **Nada de lembrar filtro de um dia para o outro.** A visão saiu do `localStorage`; filtro e busca valem durante a visita (abrir um item e voltar) e o clique no menu zera. Descartado: guardar o último chip (era o comportamento antigo, e é justamente o que abria a tela num recorte).
- **Aplica na hora e uma etiqueta por valor.** Os dois pontos ficaram em aberto na maquete e seguiram o padrão proposto, sem objeção: aplicar só no "Ver N" esconde o efeito, e uma etiqueta juntando condomínios não deixa tirar um de cada vez.
- **Até 4 chips à vista, o resto no "Mais".** Orçamentos e Preventivas tinham 9 chips em duas linhas brigando com a busca.
- Ver [Redesenho do admin](../docs/modulos/redesenho-admin.md#filtros-das-listas-07122026).

## Preventiva não é prioridade (15/12/2026)

- **A preventiva sai da régua de SLA do P4.** Em 14/12 as 59 preventivas de dezembro, abertas pelo job no dia 1º, passaram dos 13,5 dias do TTR do P4 e pintaram 59 prédios de vermelho no mapa da Hoje. Nenhuma estava atrasada: a preventiva é agendada ao longo do mês. Pedido do Pedro: "ela usar as regras do P4 é o que está atrapalhando". O atraso dela é o do plano (amarelo), e a virada do mês cancela a não feita.
- **Opção A, escolhida:** o banco segue gravando P4; o sistema reconhece a preventiva pela origem (`plano_manutencao_id`) — sem SLA (corte no JOIN do `sla_definicoes`) e com o selo "Preventiva" na tela. Sem migration nem APK novo.
- **Descartado: prioridade nova no banco** ("preventiva" ao lado de P1–P4). Mais limpo no dado, mas mexe no CHECK, na IA do WhatsApp, nos relatórios por prioridade, na fila do operador, na regra de recorrência e no app do técnico — muito risco pelo mesmo resultado na tela.
- **Revoga** a decisão de 14/09 de manter o TTR na preventiva ("ninguém foi é alerta"): contado da abertura, ele dispara todo mês no dia 14, não quando ninguém foi.
- Ver [Chamados e SLA](../docs/modulos/chamados-sla.md#sla-e-métricas).

## O serviço da NFS-e não é sempre 14.01 (16/12/2026)

- **O molde copiado servia ao conserto, não a tudo.** A regra de 17/11 ("copiar o molde, não o cadastro") reproduziu as O.S. de conserto de bomba, que são a maioria. A lavagem de caixa d'água do Pedro em 16/12 saiu da página com 14.01, e ele estranhou. Limpeza de reservatório é LC 116 7.10 (limpeza de imóveis); dedetização, 7.13.
- **071002, não 071001.** O cadastro do Omie tem 071001 ("limpeza de piscina logradouros públicos"), mas esse desdobro é de vias públicas; caixa d'água é do imóvel. As O.S. de piscina feitas à mão em 03/12 já usavam 071002.
- **Escolha na nota, com sugestão conservadora.** O orçamento de peças só sugere 7.10 se toda linha for limpeza de caixa/reservatório: errar para 14.01 é o que já acontecia, errar para 7.10 numa nota de conserto seria novidade.
- **ISS retido virou opção da página**, padrão "não": no 7.10 o ISS é do município do prédio e a retenção depende dele. Fica a conferir com o contador, assim como a retenção de INSS do Anexo IV.
- Ver [Nota fiscal](../docs/modulos/nota-fiscal.md#o-serviço-da-nfs-e-conserto-limpeza-ou-dedetização-16122026).

## Nota sem orçamento: uma página, não duas (17/12/2026)

- **Pedido do Pedro:** na "Nova nota" faltavam *"codigo, imposto, previa da nota"*; tudo existia, mas só na segunda tela (a nota salva). Pergunta dele: *"precisa de 2 telas?"* — não precisa. Maquete `/dev/_nota-unica-preview.html` aprovada ("Aprovo").
- **Nada grava antes de salvar, como em 02/12.** A prévia, os impostos e o espelho da nota não salva vêm de rotas que não gravam (`/notas/nova/previa`, `/nova/impostos`), sobre um registro montado em memória que passa pelo mesmo `_conferir` da nota gravada — uma regra só para as duas.
- **O serviço (código) mora no papel, abaixo do emitente**, nas duas páginas: é dado da nota, não do imposto. Saiu do cartão Impostos.
- **A simulação da DANFE não se repete ao salvar:** guardada pela assinatura dos itens (2 h, no processo) e herdada pelo rascunho se bater. O Omie recusa a mesma chamada em menos de 60 s.
- **Descartado:** gravar um rascunho automático ao abrir a página (voltaria o "rascunho fantasma" que a página de 02/12 tirou).
