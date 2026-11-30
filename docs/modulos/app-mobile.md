---
tags:
  - doc/modulos
  - fluxo
aliases:
  - App Mobile
  - Capacitor
  - GPS Background
---
# App Mobile (Capacitor)

App nativo Android gerado com Capacitor a partir do PWA em `app/public/`.
Código-fonte web compartilhado — o mesmo `app.js` / `app.css` roda tanto no
browser quanto empacotado no APK.

## Estrutura

| Caminho | Papel |
|---|---|
| `app/public/` | Código web (HTML/CSS/JS) servido dentro da WebView |
| `app/capacitor.config.json` | Configuração do Capacitor (appId, webDir, scheme) |
| `app/package.json` | Dependências nativas (`@capacitor/core`, `@capacitor/android`) |
| `app/android/` | Projeto Android Studio gerado pelo `cap sync` |
| `app/android/app/src/main/java/com/generalbombas/app/` | Código nativo **próprio** (`NativeGpsPlugin`, `NativeGpsService`) |

## Requisitos de build (Capacitor 8 — desde 2026-07-28)

| Item | Versão | Onde |
|---|---|---|
| Capacitor (core/android/cli) | 8.4.2 | `app/package.json` |
| `minSdk` | 24 | `app/android/variables.gradle` |
| `compileSdk` / `targetSdk` | 36 | `app/android/variables.gradle` |
| Android Gradle Plugin | 8.13.0 | `app/android/build.gradle` |
| Gradle wrapper | 8.14.3 | `app/android/gradle/wrapper/` |
| Java | 21 (JBR do Android Studio) | `app/android/app/capacitor.build.gradle` (gerado pelo `cap sync`) |

`targetSdk 36` não é preferência: é o piso da Play Store para apps novos e
atualizações a partir de **31/08/2026**. Ver
[`../../memory-bank/roadmap.md`](../../memory-bank/roadmap.md) (Fase 7J) para o
que ainda falta até publicar.

Dois arquivos **não versionados** precisam existir na máquina de quem compila:
`app/android/local.properties` (com `sdk.dir` apontando pro Android SDK) e a
configuração de JDK do Android Studio — se o Gradle JVM apontar para uma entrada
inexistente no `jdk.table.xml`, o Studio falha com *"Invalid Gradle JDK
configuration"* antes mesmo de sincronizar.

⚠️ **Clone novo não compila de primeira, e o erro não diz o que falta**
(01/09/2026). São dois passos, nesta ordem: `npm install` dentro de `app/` (o
`node_modules/` é ignorado) e criar o `local.properties`. Sem o segundo o Gradle
morre em `SDK location not found ... ANDROID_HOME`, e nesta máquina
`ANDROID_HOME` e `ANDROID_SDK_ROOT` estão **vazias** — o caminho só existe no
arquivo. Depois disso, `npm run build:apk` (que já faz o `cap sync android`).

⚠️ **No `local.properties`, use barra normal.** É formato `.properties` do
Java, onde a barra invertida é escape: `C:\Users\ZsusX` tem `\U` e `\A`, que não
são escapes válidos, e o Java engole as barras — o valor vira
`C:UsersZsusX...` e o Gradle reclama do SDK como se o arquivo não existisse.
`sdk.dir=C:/Users/<voce>/AppData/Local/Android/Sdk` funciona.

## As telas de entrada: splash, login e código (01/09/2026)

O app abre no mundo **"Chapa"** — o mesmo da landing, do `/login` e dos
painéis —, e só troca para o Mission Control âmbar depois que o técnico entra.
Antes de 01/09 as três telas eram um cartão escuro centrado com âmbar
`#f0b014`, filete HUD animado e anel de varredura no splash; o comentário no
`index.html` dizia "visual idêntico ao site" e estava desatualizado desde
**25/08**, quando o `/login` foi redesenhado.

| Peça | Onde |
|---|---|
| Estilo das três telas | `app/public/login.css` (**arquivo próprio**, carregado depois do `app.css`) |
| Markup | `app/public/index.html`, seções `data-screen="splash" / "login" / "otp"` |
| Lógica (inalterada) | `app/public/app.js` — `formLogin`, `formOtp`, `showAlert`, `setBtnLoading` |
| Assets embarcados | `app/public/fonts/` (Archivo × 2, Martian Mono) e `app/public/fotos/reservatorios.jpg` |

⚠️ **O MECANISMO NÃO É O DO PWA, e isso é decisão do Pedro (01/09).** O app
pede **e-mail e senha juntos** no `POST /auth/login`. O `/login` do navegador
pergunta só o e-mail e deixa o `/auth/metodo` decidir entre senha (equipe) e
código (síndico). **O app não chama `/auth/codigo` em lugar nenhum** — logo,
quem não tem senha não entra por ele. Hoje não atinge ninguém (produção não tem
usuário `cliente`), mas o `abrirTelaCliente()` já existe no app esperando gente
que não consegue chegar nele. Fechar isso é portar o fluxo, não o visual.

⚠️ **Tudo escopado em `.screen-auth`.** Os tokens do Chapa **não** entram no
`:root`: se entrarem, o marinho vaza para as telas do técnico logo depois do
login. O `@font-face` é global porque só define famílias — nada as usa fora
daqui.

⚠️ **Sem `color-mix()` e sem `clamp()` de fonte neste arquivo.** Ele roda no
WebView do aparelho, não num Chrome atual: `color-mix` só existe do Chrome 111
em diante, e num WebView velho a declaração **inteira** cai — o anel do botão
secundário sumiria sem nenhum outro sintoma. Os valores são literais e medidos.

⚠️ **Caminhos relativos, sempre.** No APK a origem é o esquema do Capacitor
(`https://localhost`), não o servidor. Um `/static/...` copiado do PWA daria
**404 mudo**: fonte que não troca e foto que não aparece, sem erro na tela. É a
mesma armadilha para qualquer asset novo que este CSS venha a puxar.

⚠️ **`showAlert()` faz `el.className = "alert " + tipo`** — ele apaga a lista
de classes. A caixa de erro precisa pegar por `.alert` sozinho; qualquer classe
extra permanente nela sumiria no primeiro erro exibido.

⚠️ **O varrimento do botão responde a `:active`, não só a `:hover`.** O amarelo
entrando pelo chanfro é o único momento de movimento da tela, e `:hover` não
existe em toque — sem o `:active` ele nunca dispararia justamente no aparelho
onde o app roda.

⚠️ **O layout é empilhado e não tem o grid de duas colunas do PWA.** A
superfície é sempre um celular; carregar o layout de 861px seria fidelidade ao
arquivo, não à tela. A faixa da marca cede altura primeiro em
`@media (max-height: 680px)` — aparelho curto ou teclado aberto.

⚠️ **A frase da faixa da marca não foi portada.** No PWA ela diz "O nível dos
**seus** reservatórios…", escrita para o síndico. Quem abre este app é o
técnico: os reservatórios não são dele. Escrever uma para ele é copy nova, que
é decisão do Pedro — até lá a faixa só identifica, que é o que o próprio
`public/login.css` diz que ela faz no celular.

⚠️ **O enquadramento da foto tem regra.** No alto de `reservatorios.jpg` está a
marca do fabricante do tanque, com **dois telefones legíveis**. Quem os elimina
é o corte vertical (`background-position: center, 28% 60%` sobre `112% auto`).
Ao mexer nesses números, conferir que os telefones continuam fora e que a
parede com o extintor não voltou pela direita.

**Contraste divergente do PWA, de propósito:** o placeholder do `/login` é
`color-mix(--tinta-2 62%, transparent)` sobre branco, que dá **3,11:1** e
reprova o piso de 4,5:1. Aqui ele é `#6b7693` (78%), **4,53:1**, ainda bem
distante do valor digitado (8,1:1). O PWA segue com o defeito.

**O que o APK custou:** 5,8 → **6,17 MB** — as duas fontes (174 KB) e a foto
(215 KB). O `login-logo.png` já estava lá. **Só chega no técnico com APK novo**;
o app não registra service worker, então não há `sw.js` nem `?v=N` a bumpar.


## GPS — rastreamento de localização

### Implementação atual

Usa `navigator.geolocation.watchPosition()` (API do browser), com:

- Envio a cada 60 s via `POST /tecnicos/localizacao` (configurável 30–300 s)
- Janela de operação 08:00–18:00 (preserva bateria e privacidade)
- Fallback `setInterval` para garantir o ping mesmo se o `watchPosition` atrasar
- Descarte de posições com precisão > 15 km (IP-based)

Código em `app/public/app.js` a partir do comentário `GPS TRACKING (Fase 7F)`,
funções principais: `gpsStart()`, `_gpsAbrirWatch()`, `_gpsFecharWatch()`,
`gpsEnviar()`.

### ⚠️ A janela de expediente vive em três camadas — e a que vale é o backend

Regra: `gps.expediente_inicio` / `gps.expediente_fim` (default 8–18, `0`–`24`
desliga), sempre avaliada em `America/Sao_Paulo`.

| Camada | Onde | Papel |
|---|---|---|
| **Backend** | `src/routes/tecnicos-localizacao.routes.js` (`janelaExpediente`, `dentroDoExpediente`) | **Fonte da verdade.** POST fora da janela não grava; GET devolve `[]` |
| **Serviço Java** | `NativeGpsService.dentroDoExpediente()` | Barra o POST na origem (economia de rede) |
| **JS do app** | `_gpsAplicarJanela()`, timer de 60 s | UX (chip "Fora do expediente") e desligar o serviço quando a WebView está viva |

**Por que não basta a camada JS** (bug de 31/07/2026): a janela nasceu no JS
quando era o próprio `watchPosition` que coletava e postava — uma camada só,
coerente. Quando a coleta migrou pro `NativeGpsService` (10/06/2026), a janela
ficou pra trás: o timer da WebView só manda um `stop()`, e o Android **congela
os timers da WebView com o app em background**. Resultado: o serviço postava a
noite inteira e o pin do técnico aparecia no mapa às 19h. Como o serviço é
`START_STICKY`, ele ainda se recria sozinho sem WebView nenhuma.

**Ao mexer na janela, mexa nas três** — e lembre que o Java só recebe valores
novos no `NativeGps.start()`: `aplicarConfigOperacional` reabre o watch quando a
config muda, senão o serviço segue com a janela antiga do `SharedPreferences`.

**Não recupera bateria:** fora da janela o GPS continua ligado, só não posta.
Desligar o hardware e religar às 08h exigiria `AlarmManager`
(`setExactAndAllowWhileIdle`) — `Handler.postDelayed` usa `uptimeMillis`, que
congela em deep sleep, e religar tarde custaria rastreamento em horário de
trabalho.

### GPS background — implementação atual

`_gpsAbrirWatch()` tenta três caminhos, nesta ordem:

1. **`NativeGpsTracker`** — plugin **próprio** (`NativeGpsPlugin.java` +
   `NativeGpsService.java`, registrado em `MainActivity`). É o caminho usado no
   APK. Um ForegroundService Java coleta a posição e faz o POST direto,
   independente da WebView; expõe `start`/`stop`/`updateToken`/
   `requestBatteryExemption` e emite os eventos `locationUpdate` e `gpsError`.
   - `gpsError` (`{ code, message }`) nasce do `SecurityException` de
     `requestLocationUpdates`. Antes ele morria num `Log.w` e o serviço seguia
     de pé com a notificação "GPS ativo" sem coletar nada. É emitido com
     `retainUntilConsumed`, porque o `start()` é assíncrono pela bridge e o erro
     pode acontecer antes de o JS registrar o listener.
   - ⚠️ **É um *started service*, nunca bound.** O plugin fala com ele por
     `startForegroundService()` + `Intent` com ação (`GPS_START` / `GPS_STOP` /
     `GPS_UPDATE_TOKEN`); `onBind` retorna `null` de propósito. Até jul/2026 o
     serviço era criado só com `bindService(BIND_AUTO_CREATE)` e o rastreamento
     morria com a tela apagada — ver a lição em
     [`../../memory-bank/decisions.md`](../../memory-bank/decisions.md).
   - `onStartCommand` devolve **`START_STICKY`**, e o sistema recria o serviço
     com **Intent nulo**. Por isso endpoint/token/intervalo ficam em
     `SharedPreferences` (`native_gps_prefs`) e são restaurados no restart —
     sem isso o serviço volta com a notificação na tela e sem enviar nada.
   - `startForeground` declara `FOREGROUND_SERVICE_TYPE_LOCATION` no Android
     10+ (obrigatório no 14+; falhar derruba o app).
   - Falha de POST é logada em `Log.w("NativeGps", ...)`. Diagnóstico no
     aparelho: `adb logcat -s NativeGps`.
2. **`@capacitor-community/background-geolocation@1.2.26`** — instalado e
   integrado como alternativa (`BackgroundGeolocation.addWatcher()`).
3. **`navigator.geolocation.watchPosition()`** — fallback no browser/PWA.

**Como funciona:**
- `window.Capacitor.isNativePlatform()` detecta o ambiente
- `window.Capacitor.Plugins.NativeGpsTracker` é a ponte para o serviço Java
- O Android exibe uma notificação persistente ("GPS ativo") obrigatória para
  serviços foreground de localização
- O usuário verá um segundo diálogo de permissão pedindo "permitir o tempo todo"
  (necessário para background real)

> ⚠️ **"Ao usar o app" não basta, e o pre-check do JS não detecta.** O
> `navigator.permissions.query({name:"geolocation"})` de `_gpsAbrirWatch()` só
> enxerga a permissão de **primeiro plano**: com "ao usar o app" ele responde
> `granted` e deixa o fluxo seguir. O serviço até coleta enquanto está vivo em
> foreground, mas quando o `START_STICKY` o recria **a partir do background** o
> Android nega a localização e o `requestLocationUpdates` lança
> `SecurityException`. Hoje isso vira o evento `gpsError` → chip
> **"Sem permissão"** + aviso com o caminho da correção. O app **não** leva o
> técnico até as Configurações: no Android 11+ o "o tempo todo" não pode ser
> pedido por diálogo, só escolhido manualmente lá.

**Permissões no manifest:**
- `ACCESS_BACKGROUND_LOCATION` — declarado em `AndroidManifest.xml`
- `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` —
  mergeados automaticamente pelo Gradle a partir do manifest do plugin

## A O.S. do app: a seção "Bomba atendida" (31/08/2026)

Grava o `ordens_servico.equipamento_id` (migration 072) — o vínculo entre a
O.S. e a bomba etiquetada. O modal do admin tinha esse seletor desde 18/08; o
app, não, e é **no app** que a O.S. de campo é escrita. Fluxo completo em
[`equipamentos.md`](equipamentos.md).

Sem o vínculo, duas coisas não acontecem: o orçamento nascido da O.S. não chega
na bancada colado na bomba (`_garantirOrcamentoDaOs`), e a O.S. não entra no
histórico da ficha do equipamento — o histórico que sustenta o contador de idas
à oficina.

| Peça | Onde |
|---|---|
| `sectionBomba()` / `bindBomba()` | `app/public/app.js` |
| `_osCarregarEquipamentos()` | idem — roda antes do `renderOSSections()` |
| `.os-select` | `app/public/app.css` (44px de alvo; o `.input` base tem 36px) |

⚠️ **Não confundir com "Equipamentos verificados"**, a seção logo abaixo dela.
Aquela é checklist genérico (comando elétrico, bombas de recalque…) e vive em
`itens_verificados`; esta aponta **uma** bomba do cadastro, a da etiqueta. Os
nomes são próximos de propósito — o campo novo se chama "Bomba atendida"
justamente para não haver dois "Equipamento" na mesma tela.

⚠️ **A seção só é renderizada se houver bomba etiquetada no condomínio** (ou se
a O.S. já tiver uma vinculada) — `sectionBomba()` devolve string vazia caso
contrário. Em 31/08/2026 isso significa que ela **não aparece para ninguém**:
`equipamentos` está zerada em produção. Ela nasce sozinha quando as etiquetas
subirem, sem APK novo. Quem for testar precisa de um condomínio com equipamento
cadastrado — no banco de teste, os condomínios 1 e 4 têm.

⚠️ **A seção é "•", não numerada.** `atualizarProgresso()` conta 7 seções com
lógica de completude, e a barra é calibrada nesse 7; uma oitava marcando
`complete` passaria de 100%. Numerar também quebraria a numeração das outras e
faria o mesmo passo ter número diferente em prédio com e sem etiqueta. É o
mesmo tratamento da seção de orçamento. **Ao acrescentar seção nova na O.S.,
decida antes entre "•" e número — e, se numerar, acerte `OS_SECTION_NUMBER` e o
`total` do `atualizarProgresso`.**

⚠️ **A bomba já vinculada é resgatada à parte.** Ela pode não vir no
`GET /equipamentos?condominio_id=` por ter trocado de prédio ou por estar
inativa (a listagem filtra `ativo = true`). Nos dois casos o `<select>` cairia
em "Não vinculada" e o primeiro toque em qualquer outro campo salvaria o
apagamento em silêncio — o mesmo defeito que apareceu no admin em 18/08.

⚠️ **Custa um round-trip a mais na abertura da O.S.**, porque a lista só pode
ser pedida depois de saber o `condominio_id`, que vem no `GET
/ordens-servico/:id`. É sequencial de propósito: é ela que decide se a seção
existe, e o esqueleto já está na tela. Falha de rede aqui não derruba a O.S. —
a seção simplesmente não aparece.

## O app no mundo "Chapa" — migração por etapas (01/09/2026)

O app era a **quarta identidade do produto** (Mission Control âmbar), e o
DESIGN.md registrava isso como dívida conhecida. Em 01/09 começou a migração
para o Chapa, a pedido do Pedro. **As telas de `cliente-*` ficaram fora do
escopo** — ele confirmou que não existem em uso.

As quatro etapas entraram em 01/09/2026. Estilo em `app/public/tecnico.css`,
carregado **depois** do `app.css` e do `login.css`.

| Etapa | O que | Status |
|---|---|---|
| 1 | Tokens do `:root` (move o app inteiro de paleta) + lista de chamados | ✅ |
| 2 | Detalhe do chamado | ✅ |
| 3 | Formulário da O.S. | ✅ |
| 4 | Conta e Roteiro | ✅ |

⚠️ **A PLACA É CLARA, e essa é a regra que eu errei primeiro.** O DESIGN.md diz
que *"o marinho é MATERIAL, não fundo: a tela é o campo, e as superfícies
claras são placas pousadas sobre ele para os trechos de leitura densa"*. A
primeira versão montou placa **escura** sobre campo escuro. O Pedro corrigiu
mandando a tela de orçamentos do cliente como referência ("campos brancos,
palavras em amarelo"), que é o `.orc-item` do `cliente.css`: `--chapa` de
fundo, anel `inset 1px --fio-esc`, chanfro de 14px, tinta `--tinta`, selo
amarelo preenchido com tinta marinho.

⚠️ **Como a placa clara funciona: ela redeclara os tokens de tinta
localmente.** As regras de dentro usam `var(--text)`, `var(--muted)` etc. e
viram tinta escura sozinhas — não se caça cor por cor. **A contrapartida é a
Regra do Preenchimento Cru:**

| Papel | Tokens | Flipam na placa clara? |
|---|---|---|
| **Fundo** de selo | `--amarelo` · `--vermelho` · `--verde` | **não** (sempre com tinta marinho por cima) |
| **Texto** e borda | `--risco` · `--ok` · `--warn` · `--accent` | **sim**, para a família `-t` |

Sem essa separação o selo P4 sai `#414f74` sobre `#414f74`.

⚠️ **O timer da O.S. não é placa clara.** Ele é **instrumento**, e instrumento
neste sistema é sempre marinho fundo — é o único bloco escuro da tela, e é isso
que faz o tempo saltar.

⚠️ **A palavra em amarelo: UMA por tela, e só sobre o campo marinho.** Sobre
placa clara o amarelo não é tinta (Regra do Amarelo Cego). Na lista ela vive no
estado vazio ("Você está **em dia**"), que é o único lugar onde uma frase é o
conteúdo. Quando ela existe, nada mais na tela recebe âmbar.

⚠️ **"Mais próximos" cai para PRIORIDADE quando não há GPS — e a tela diz.**
`ordenarChamados` tinha o ramo de proximidade condicionado a `TC.geo`; sem ele
caía no `else`, que é **ordenação por data**, com o controle ainda dizendo
"Mais próximos". Como o GPS só opera das 8h às 18h, **toda abertura fora do
expediente** caía nisso. Hoje `TC.sort` é o que foi **pedido** e `TC.ordemReal`
o que foi **aplicado**; quando divergem, o `#tcAvisoOrdem` aparece com a saída
("Tentar de novo" → `obterGPS({force:true})`). ⚠️ Ele é renderizado **depois**
de `ordenarChamados`, nunca antes — é ela que define `TC.ordemReal`.

⚠️ **`<option>` precisa de cor explícita, e `color-scheme` é por select.** O
menu nativo é pintado pelo sistema (claro por padrão) enquanto as opções
herdam a cor do `<select>` — com a cor quase-branca do app, era **branco sobre
branco**. Um `color-scheme: dark` global **não resolve**: os selects de
ordenação vivem sobre o marinho, mas o `.os-select` da O.S. vive **dentro da
placa clara**. Cada um declara o seu, e as `option` levam cor literal.

⚠️ **Ao sobrescrever um pseudo-elemento, o que você não redeclara continua
valendo.** A barra amarela da aba ativa já era centrada por
`transform: translateX(-50%)` no `app.css`; a regra nova acrescentou
`margin-left: -13px` sem zerar o transform, e a barra saiu **uma largura
inteira** à esquerda. Verificação que passou a existir: somar
`left + margin-left + transform` e comparar com o centro do ícone — conferir só
as propriedades que você escreveu não mede nada.

⚠️ **Nada de emoji fazendo papel de ícone.** Saíram 📍🔥🕒 dos rótulos de
ordenação, o ⚠ do desvio do Roteiro e o ✓ do confirmar assinatura. Um
`<option>` aceita só texto, então o ícone de ordenação vive **fora** do
`<select>`. E os SVGs herdados vinham com `stroke-linecap="round"` como
atributo — atributo de apresentação perde para CSS, então **uma regra**
(`[data-screen^="tecnico-"] svg`) endireitou a junta de todos de uma vez, sem
editar ícone por ícone.

⚠️ **O que mudou no item da lista não foi cor — foram três defeitos
estruturais:** saiu a barra colorida de 3px na lateral (o padrão "side-tab");
a **prioridade virou texto** (antes existia só como cor, e a regra do DESIGN.md
é que estado nunca aparece sem rótulo escrito); e **só a prioridade preenche**
(categoria é classificação e virou etiqueta gravada; status virou selo de fio).

⚠️ **O placar de 4 números saiu da lista, mas NÃO do Roteiro.** Na lista, dois
dos quatro repetiam os contadores das abas logo abaixo. No Roteiro os números
são outros (Prédios · Serviços · Atrasadas · Em curso) e não se repetem — não é
o mesmo defeito. A regra de esconder está escopada em `#tcKpiGrid`, **não** em
`.tec-kpi-strip`, que as duas telas compartilham. Ao mexer, não troque o
seletor por classe.

⚠️ **Três armadilhas de especificidade que custaram tempo aqui**, todas do
mesmo tipo — regra antiga do `app.css` vencendo a folha nova em silêncio:

| Regra velha | Especificidade | O que fazia |
|---|---|---|
| `.ch-row-mob[data-pri="p1"]::before` | 0,2,1 | pintava o **item inteiro** com a cor da prioridade |
| `#tcRefresh` | 1,0,0 | devolvia a caixa arredondada e um alvo de 30px |
| `--font-mono` → Martian Mono | — | transbordava o cabeçalho da O.S. em 22px |

A conclusão vale para as etapas 2 a 4: **ao recompor uma tela, remova os blocos
superados do `app.css` em vez de sobrescrever.** Brigar por especificidade
deixa a folha nova refém de seletor antigo que ninguém lembra que existe.

⚠️ **`--font-mono` não é o Martian Mono, de propósito.** Martian é bem mais
largo que o `ui-monospace` que aquele token carrega, e ele é usado por regras
de telas ainda não recompostas. Martian entra por `var(--mono)`, peça por peça,
onde a largura já foi medida na tela.

**Para ver sem login:** `?demo=tecnico`. ⚠️ O Chrome desta máquina **não
obedece resize de janela** — o celular se mede pondo o app num `<iframe>` de
390px, que responde às mesmas media queries. É a mesma nota que o
[`active-work.md`](../../memory-bank/active-work.md) registra para a prévia do
operador.

## O rascunho local da O.S. — trabalhar sem sinal (01/09/2026)

A O.S. é preenchida em casa de máquinas e subsolo, onde o sinal cai. Antes de
01/09 o app **perdia** o que tinha sido digitado: o patch acumulado era
descartado quando o envio falhava (`OS.pendingPatch = null` rodava antes do
`try`) e nada gravava rascunho no aparelho.

| Peça | Onde |
|---|---|
| `_osSalvarRascunho` · `_osLerRascunho` · `_osLimparRascunho` | `app/public/app.js` |
| Chave | `localStorage["gb_os_rascunho_<osId>"]` |
| Linha de estado | `#osSync` (`index.html`), estilo em `tecnico.css` |
| Marca de origem do erro | `err.httpStatus`, posto pelo `api()` |

**Como funciona:** o patch pendente é gravado no aparelho **antes** de tentar a
rede. Se o envio falha, o patch **volta** para `OS.pendingPatch` (com o que
chegou durante o voo por cima, que é mais novo). Ao reabrir a O.S. o rascunho é
aplicado **sobre** o que o `GET` devolveu — ele é mais novo — e sobe sozinho. É
apagado quando o servidor confirma e quando a O.S. é finalizada.

⚠️ **`ehFalhaDeRede(err)` é o que separa "guardar" de "mostrar".** O `api()`
estourava o mesmo `Error` para falha de rede e para recusa HTTP. Sem a
distinção, um `400` entraria numa fila e seria reenviado para sempre em
silêncio. Hoje o `api()` marca `err.httpStatus` nas respostas do servidor; o
`fetch` estoura `TypeError` quando não há rede e **nem chega nesse ponto** —
então a ausência de `httpStatus` é o sinal de falha de rede.

⚠️ **Falta de sinal NÃO é alerta vermelho.** É a linha âmbar do `#osSync`.
Quem trabalha em subsolo veria vermelho o dia inteiro, e isso ensina a ignorar
o aviso que importa. Vermelho fica reservado para recusa do servidor.

⚠️ **DOIS ARMAZÉNS, e o motivo é durabilidade, não organização** (etapa 2,
01/09):

| | O quê | Por quê |
|---|---|---|
| `localStorage` | os **campos** | escrita **síncrona** — quando `setItem` retorna, já gravou. O Android mata o app sem avisar e os campos mudam a cada tecla |
| **IndexedDB** (`gb_os`) | **assinatura** e **fotos** | escrita assíncrona, mas cabe muito mais que os ~5 MB. São peças grandes e raras |

Foi essa separação que **tirou a assinatura do sacrifício por cota** que a
etapa 1 precisava fazer: com a assinatura (~120 KB de PNG) fora do
`localStorage`, o que sobra lá é texto.

⚠️ **A foto tirada sem sinal entra na fila e APARECE na tela**, marcada como
"na fila", com um id **local** (`loc_…`, string). Esconder faria o técnico
tirar de novo achando que perdeu, e a O.S. terminaria com duplicata.
- **Nunca faça `Number(card.dataset.fotoId)`**: o id local vira `NaN`, o filtro
  não remove nada e o DELETE vai para `/fotos/NaN`. Comparação é por string,
  e `_ehFotoLocal(id)` decide entre tirar da fila e chamar o servidor.
- **Envio uma por vez, nunca em lote:** cada foto vai em base64 no corpo do
  POST e o `express.json` corta em 8 MB (ver CLAUDE.md). O laço **para no
  primeiro erro de rede** — assim a ordem em que foram tiradas é preservada.
- **Recusa do servidor tira a foto da fila** (e avisa), senão vira reenvio
  infinito.

⚠️ **`finalizarOS` descarrega a fila de fotos antes de fechar.** Finalizar exige
rede de qualquer forma; se ela está de pé, é a última chance de as fotos
subirem. Fechar com foto na fila a deixaria órfã — o backend recusa envio em
O.S. finalizada, e o técnico teria fotografado à toa. Se sobrar alguma, a
finalização é **barrada** com a contagem.

⚠️ **O auto-save no debounce precisa de `.catch()`.**
`_osEnviarPatchPendente` **relança de propósito**, porque o `finalizarOS` usa
isso para abortar antes de fechar a O.S. No caminho do debounce não há quem
pegue — sem o `.catch()` cada campo digitado sem sinal vira promessa rejeitada
sem tratamento.

**O QUE JÁ FUNCIONA SEM SINAL** (etapas 1, 2 e 3) e o que ainda não:

| | Sem sinal |
|---|---|
| Campos do formulário | ✅ |
| Fotos | ✅ ficam na fila e sobem depois |
| Assinatura | ✅ |
| **Finalizar a O.S.** | ✅ fecha no aparelho e sobe sozinha |
| **Abrir lista, chamado e O.S.** | ✅ do cache pré-carregado (etapa 4) |
| **Iniciar** um atendimento novo (criar a O.S.) | ❌ é um `POST`, não tem como |
| O.S. fechada do outro lado enquanto ele estava offline | ❌ sem caminho definido |

## Abrir sem sinal — o cache de leitura (etapa 4, 01/09/2026)

O app abria sem rede (é APK, o HTML vem do bundle), mas **toda chamada de dado
morria**: lista, detalhe, O.S. e equipamentos. Quem descia ao subsolo sem as
telas já abertas não trabalhava.

| Peça | Onde |
|---|---|
| `apiComCache(path)` | `app/public/app.js` — envolve as leituras |
| `_preCarregarParaOffline()` | idem — roda após a lista carregar COM rede |
| Store | IndexedDB `gb_os` → `cache`, keyPath `chave` |

⚠️ **A CHAVE É O PRÓPRIO CAMINHO.** Chave inventada à parte abre espaço para
descasamento silencioso — a pré-carga gravando em `chamado_12` e a leitura
procurando `chamado_meus_12`, com o cache existindo e nunca sendo achado.
Aconteceu ao escrever isto: pré-carreguei `/chamados/:id` e a tela lê
`/chamados/meus/:id`.

⚠️ **A PRÉ-CARGA É O QUE FAZ A ETAPA FUNCIONAR.** Cachear só o que ele já abriu
não resolveria nada — o problema é abrir, no subsolo, a O.S. que ele **ainda
não tinha aberto**. Após cada carga da lista **com rede**, o app busca em
segundo plano o detalhe de cada chamado aberto (até 12) e, quando a O.S. já
existe, ela e os equipamentos do prédio.

⚠️ **E A PRÉ-CARGA TEM FREIO — 5 minutos.** A lista faz **polling a cada 30s**
(`iniciarPollingTecnico`). Sem o freio, a pré-carga dispararia junto: até 12
chamados × 3 requisições a cada meio minuto, milhares por hora nos dados móveis
e na bateria do técnico. O refresh **manual** ignora o freio (`forcar: true`) —
quem toca em atualizar normalmente está prestes a sair, e ali garantir o cache
vale o tráfego.

⚠️ **A O.S. RECÉM-CRIADA É CACHEADA NA HORA, dentro do `iniciarAtendimento`.**
A pré-carga da lista é **anterior** ao `POST /iniciar-atendimento` e viu o
chamado **sem O.S. nenhuma** — não tinha o que guardar. Sem isso, o técnico que
inicia o atendimento na portaria e desce recebe **"Failed to fetch"** ao tocar
em "Preencher Ordem de Serviço". Foi o que aconteceu com o Pedro em 01/09/2026,
e é o momento exato em que ele ainda tem sinal.

⚠️ **Só falha de REDE cai para o cache.** Um 403 ou 404 é resposta legítima:
servir dado velho ali esconderia, por exemplo, um chamado que deixou de ser
deste técnico.

⚠️ **BUMPE `IDB_VERSAO` AO ACRESCENTAR UM STORE.** O `onupgradeneeded` só
dispara quando a versão pedida é maior que a gravada no aparelho. Sem o bump,
quem já abriu o app com a versão anterior **nunca ganha o store novo** — e a
falha é silenciosa: as escritas estouram numa transação para um store
inexistente, o `.catch()` engole, e o técnico simplesmente não tem cache. (v2 =
store `cache`.)

⚠️ **SEM GPS O ATENDIMENTO COMEÇA ASSIM MESMO (11/09/2026).** Em
`iniciarAtendimento`, a posição é buscada em três tentativas — `GPS.last` com
menos de 60s, `getCurrentPosition` na hora, `GPS.last` velho — e o fim da fila
**deixou de ser um `throw`**: agora resolve `null`, o corpo do POST vai `{}` e o
backend grava `chegada_lat/lng` NULL. Antes, ficar sem coordenada era alerta
vermelho e o técnico não iniciava **nada** — no subsolo, que é onde ele
trabalha. O que sinal ainda impede é o **POST em si** (o parágrafo abaixo), não
o GPS.

⚠️ **O QUE A ETAPA 4 NÃO RESOLVE: começar um atendimento novo.** A O.S. nasce de
`POST /chamados/:id/iniciar-atendimento`, que devolve o `ordem_servico`. Sem
rede não há como criar — e todo o resto (rascunho, fotos, finalização) depende
desse id. Fazer isso offline exigiria id local e uma camada de reconciliação.
**Na prática:** o técnico precisa tocar em "Iniciar atendimento" **enquanto
ainda tem sinal** (na rua, na portaria) — dali para baixo tudo funciona.

⚠️ **Uma linha de aviso só, e ela prioriza.** Sem sinal os dois avisos são
verdadeiros (lista do cache E GPS mudo). Duas barras âmbar empilhadas não são o
dobro do aviso, são metade da atenção — "você está sem sinal" explica o outro, e
o contrário não.

## A marca do cabeçalho é o wordmark (01/09/2026)

⚠️ **`logo-topo.png`, não `login-logo.png`.** O segundo é o lockup **com a
assinatura** embaixo (867×288, 3:1): a 26px de altura a assinatura sai com ~5px
e vira borrão. O wordmark é 826×180 (4,6:1) e lê. É a mesma escolha que o
`operador.html` já documentava — "a versão SEM a assinatura, que é a que aguenta
escala de barra". O lockup continua certo nas telas de **entrada**, onde aparece
grande.

## Finalizar sem sinal (etapa 3, 01/09/2026 — migration 081)

O técnico fecha a O.S. no subsolo; ela sobe sozinha depois. Exigiu backend.

⚠️ **O HORÁRIO GRAVADO É O DO SERVIÇO, não o do envio.** O app manda
`finalizada_em` no corpo do `POST /:id/finalizar`, e o backend usa esse instante
para a O.S. **e para o chamado** (`fechado_em`, `tempo_resolucao_seg`). Com
`NOW()`, as horas que o técnico passou sem sinal entrariam no **SLA** como tempo
de atendimento: 40 minutos de serviço viram 3h40.

⚠️ **`sincronizada_em` (migration 081) é o que torna isso auditável.** O horário
passa a vir do relógio do celular; a coluna guarda quando o servidor recebeu.
Sem ela não haveria rastro — `ordens_servico` não tem `atualizado_em`.

⚠️ **Horário inválido NÃO recusa o envio.** O backend faz sanidade (futuro além
de 5 min, mais de 7 dias, anterior à `chegada_em`) e cai para `NOW()` — recusar
deixaria o trabalho preso na fila do aparelho para sempre, que é o pior
desfecho. `sincronizada_em` fica marcada mesmo no descarte.

⚠️ **O GATILHO DA SINCRONIZAÇÃO É A LISTA, NÃO O EVENTO `online`.** Cada carga
bem-sucedida do `GET /chamados/meus` (polling de 30s) descarrega a fila — uma
chamada que deu certo é a prova de que há rede.

O evento `online` **não é confiável no aparelho**: no subsolo o rádio continua
conectado (`navigator.onLine` fica `true`) e só os dados é que não passam;
quando voltam **não há transição**, logo não há evento. Enquanto os únicos
gatilhos eram o `online` e reabrir a O.S., o técnico finalizava, voltava para a
lista, ligava a internet e ficava para sempre em "Aguardando envio" (relatado
pelo Pedro em 01/09/2026, na terceira instalação).

⚠️ **`_osSincronizarTudoPendente` tem trava de reentrada** — quando algo sobe
ela recarrega a lista, e a carga da lista a chama de volta.

⚠️ **TESTE DE SINCRONIZAÇÃO NÃO PODE INVOCAR O SINCRONIZADOR.** Os testes das
etapas 1 a 4 chamavam `_osSincronizarTudoPendente()` à mão: provavam que a
função sincroniza, e **nunca que alguém a chama**. Passaram verdes enquanto o
app falhava no bolso do técnico. Exercite só toque de botão e o que dispara
sozinho (o polling).

⚠️ **ORDEM OBRIGATÓRIA na sincronização: campos → fotos → finalizar.** O backend
recusa `PATCH` e envio de foto em O.S. já finalizada; inverter deixa as fotos
órfãs. `_osEnviarFinalizacaoPendente(osId)` faz as três, e **recebe o id** em vez
de olhar `OS.data` — o técnico pode ter fechado três O.S. antes de o sinal
voltar, e nenhuma delas está aberta na tela.

⚠️ **A tela de conclusão não mente.** Enquanto está na fila ela diz "Guardada no
aparelho · envia sozinha", **não** "chamado fechado". O técnico juraria que
enviou, e é ele que responde quando o escritório não acha a O.S.

⚠️ **A lista marca o chamado como "Aguardando envio", e isso roda MESMO com o
`GET` falhando.** O servidor ainda o considera aberto. Se a marcação dependesse
da lista carregar, ela só apareceria quando já não fosse necessária — porque é
justamente no subsolo que o `GET` falha, e é lá que ele refaria o serviço.

⚠️ **Reabrir uma O.S. já finalizada no aparelho mostra a conclusão, e a consulta
à fila vem ANTES do `GET`.** Depois do `GET` não funcionaria offline: o técnico
receberia "erro ao carregar" numa O.S. que ele mesmo acabou de fechar.

⚠️ **O caso sem caminho definido:** se a O.S. for finalizada ou fechada do outro
lado enquanto o técnico está offline, a fila dele chega e **não tem onde
pousar** — o backend recusa edição e envio de foto em O.S. finalizada. Hoje a
foto sairia da fila com um alerta. É a diferença entre "não perde" e "não perde
nunca". Ver o roadmap (etapa 5).

⚠️ **Limite que nenhuma etapa remove:** desinstalar o app ou limpar o
armazenamento leva o rascunho junto. É local, não é backup.

**Para testar:** o modo `?demo=tecnico` **não serve** — `IS_DEMO` sai antes do
PATCH e do rascunho, que é justamente o caminho a exercitar. O jeito é
interceptar o `fetch` na página e derrubar/levantar a rede.

## O roteiro voltou a ter ação (14/09/2026)

⚠️ **TER CHAMADO NÃO É ESTAR EM ANDAMENTO.** `rtCardPredio` decidia tudo por
`!!p.chamado_aberto_id`: carimbava a linha com `is-andamento`, trocava a ação
pelo link "chamado #N" e tirava o plano dos pendentes, apagando o botão
"Iniciar" do rodapé. Como o job abre o chamado de **toda** preventiva do mês,
isso valia para todos — medido no roteiro em 14/09: os três prédios "em
andamento", nenhum com botão. A tela de trabalho tinha virado tela de leitura.

O caso que expôs foi o do Pedro: o técnico aceita a preventiva, devolve, o
operador reescala — e no app aquilo aparece como serviço que outra pessoa está
fazendo. Ele só chegava nela pela aba Chamados, por fora do roteiro.

`GET /planos-manutencao/meu-roteiro` passou a devolver `chamado_meu` e `estado`
(⚠️ **decididos no backend**: `chamado_aberto_tecnico_id` é id de **técnico**, e
o app só conhece o usuário logado). Com eles, `rtSituacao` dá três leituras:

| Situação | O que a linha mostra |
|---|---|
| `pendente` (sem chamado) | o prazo — e entra no "Iniciar" do rodapé |
| `meu_parado` | **"ver #N"**, e o rodapé vira **"Ver chamado"** |
| `andando` | "a caminho" / "em atendimento", sem ação |
| `de_outro` | "com outro técnico", sem ação |

⚠️ **UMA DEFINIÇÃO SÓ.** `rtSituacao` mora fora do card porque os números do
topo e o badge da aba leem dela. Os dois estavam errados pelo mesmo motivo:
"Em curso" contava chamado existente (marcava o roteiro inteiro como em curso no
dia 1) e o badge contava só plano **sem** chamado — sumia justamente quando havia
trabalho, porque o chamado já existia no nome dele. Hoje o topo mostra
**"Esperando"** quando há o que fazer, e o badge conta a mesma coisa.

A régua de "de quem é" e "em que estágio" é a mesma do painel do operador —
`estadoDa` no `preventivas.service.js`. Ver
[`painel-operador.md`](painel-operador.md).

⚠️ **Exige APK novo.**

## O roteiro não mostra o mês que vem (24/11/2026)

A janela de antecedência do `GET /planos-manutencao/meu-roteiro`
(`planos.roteiro_antecedencia_dias`, 7) **para no fim do mês atual**. Antes,
do dia 24 em diante, entrava o ciclo seguinte inteiro: o job deixa
`proxima_em` no dia 1 do próximo mês, que não é prazo e sim o dia em que o
chamado desse ciclo é aberto. Em 24/11 o José Glebson tinha 22 prédios no app,
19 de dezembro — serviço que ainda nem existia, e que só aparecia "escalado
para você" porque a escala de novembro também casa com a competência de hoje.

No dia 1 o job abre o chamado e o prédio entra pela segunda porta (já rodou
neste mês e o chamado está aberto). O que sobrou de meses anteriores continua
entrando. Teste: `scripts/testes/roteiro-competencia.test.js`, caso 1b.

## Um atendimento por vez (14/09/2026)

`configurarCTA()` decidia o botão olhando só **aquele** chamado, e a lista não
sabia que já havia um em atendimento: dava para marcar "A caminho" de um segundo
prédio estando dentro do primeiro. Como finalizar a O.S. exige a assinatura de
quem recebeu, colhida no local, esse deslocamento nunca existiu de verdade — o
app estava gravando ficção.

Agora, com outro chamado dele **em deslocamento** na lista — `em_atendimento`,
ou `aberto` com `tecnico_a_caminho_em` —, o CTA de qualquer chamado `aberto`
vira **"Termine o atendimento em `<prédio>`"** ou **"Você já está a caminho de
`<prédio>`"**, desabilitado. O backend
recusa igual (409); o botão só evita que o técnico descubra a regra por mensagem
de erro — o que pareceria falha do app, e **sem sinal nem chegaria**, deixando
ele diante de um botão que não faz nada.

- A checagem lê `TC.chamados`, a lista já em memória: **nenhuma requisição**, e
  por isso funciona no subsolo.
- ⚠️ **O texto vai no `#tdCtaLabel`, nunca em `btn.textContent`.** O label é um
  `<span>` dentro do botão, e existe **um** botão no `index.html`, reusado por
  todos os chamados — escrever no botão apagaria o span para sempre. É o mesmo
  tipo de estado residual que o `bar.style.display = ""` da mesma função existe
  para limpar.
- A saída para uma emergência continua sendo **devolver** (abaixo), não aceitar
  dois.
- Regra, rotas e o 409 em
  [`chamados-sla.md`](chamados-sla.md).
- ⚠️ **Exige APK novo** — `configurarCTA` é empacotado no app.

## Devolver o chamado para a fila (11/09/2026)

Até aqui, `configurarCTA()` só sabia avançar: "A caminho" → "Iniciar
atendimento" → "Preencher Ordem de Serviço". **Não havia marcha à ré** — quem
aceitava e não conseguia concluir ficava com o chamado preso em
`em_atendimento` até voltar ao prédio.

`abrirSheetDevolver()` + `devolverChamado()` (`app/public/app.js`) chamam
[`POST /chamados/:id/devolver`](chamados-sla.md) com motivo obrigatório.

- **O botão é secundário, e aparece tarde.** `#tdCtaBtnSec` só é criado com
  `status = 'aberto'` **e** `tecnico_a_caminho_em`, ou com `em_atendimento` —
  antes disso não há o que devolver. ⚠️ **O `status` entra na conta, não só o
  carimbo:** `cancelado` chega em `configurarCTA()` com a barra visível (só
  `fechado` sai no `return` do topo) e pode carregar um `tecnico_a_caminho_em`
  de antes do cancelamento — o botão apareceria só para dar 409. É discreto de propósito: a barra tem **uma** ação
  principal, e devolver não é ela. ⚠️ `configurarCTA()` **remove o secundário
  no topo**, toda vez: a `.td-cta-bar` do `index.html` é uma só, reusada por
  todos os chamados, e um botão esquecido nela apareceria no chamado seguinte.
- **O sheet reusa `.os-foto-src-sheet`** (o chooser câmera/galeria) para não
  criar um segundo padrão de modal no app. Ele é anexado ao `document.body`, ou
  seja, **fora do `[data-screen^="tecnico-"]`** — herda o tema base do
  `app.css`, exatamente como o chooser de foto.
- ⚠️ **O aviso sobre a O.S. não é enfeite.** Em `em_atendimento` a O.S. rascunho
  já existe e **vai ser apagada** pelo backend. O técnico precisa ler isso antes
  de confirmar: foto tirada no subsolo, sem sinal, é trabalho que não volta.
- **Ao devolver:** `gpsStop()`, `pararTimerTec()`, volta à lista e recarrega. O
  chamado deixou de ser dele — continuar mandando GPS daquele atendimento seria
  rastrear o técnico por um serviço que ele não está mais fazendo.
- **O cliente não é avisado** — ver [chamados-sla.md](chamados-sla.md).

## O quadro da assinatura só grava traço de verdade (05/10/2026)

O canvas da seção "Quem recebeu + Assinatura" é **limpo toda vez que a seção
abre** (`iniciarCanvasAssinatura` muda `width`, o que apaga o desenho) e a
imagem salva chega depois, por `GET /ordens-servico/:id/assinatura`. Sem sinal,
ela não chega. Até 05/10, `OS.sign.hasInk` nascia `true` só pelo
`tem_assinatura`, e um toque no quadro vazio, rolando a tela por exemplo,
caía no `end()` e gravava o **vazio por cima da assinatura**. Foi assim que a
OS-2026-0139 virou documento com o quadro em branco.

Regras de hoje:

- **Só grava quem traçou naquele gesto** (`OS.sign.tracou`), e só se o quadro
  inteiro passar no `_assinaturaTemTinta` (mesmo corte do backend). Primeiro
  traço curto não grava; os seguintes acumulam no canvas e o `end` deles mede de
  novo.
- **Tela cheia**: "Confirmar" sem traço novo sai sem mexer no que está salvo.
  Antes de desenhar, ela baixa a assinatura salva quando só o booleano está em
  memória (`_osObterAssinatura`). Assinatura pequena demais não é salva e o
  aviso aparece no topo da O.S.
- A mecânica da tela cheia (paisagem, canvas, traço) virou
  `_quadroAssinaturaTelaCheia`, usada também pela tela de recolher abaixo.

### Recolher assinatura de O.S. finalizada

Quando o escritório pede nova assinatura (ver
[ordens-servico.md](ordens-servico.md)), o chamado **fechado** aparece na aba
**Hoje** com o selo "Recolher assinatura" (`os_assinatura_refazer_em` de
`GET /chamados/meus`), e o detalhe ganha o botão. `abrirRecolherAssinatura` abre a
tela cheia com o **nome na barra** e o quadro vazio, e salva com
`PUT /ordens-servico/:id/assinatura`. **Exige sinal**: sem rede, a assinatura
fica na tela e ele tenta de novo; não existe fila offline para isso.

⚠️ **O app é empacotado no APK** (`capacitor.config.json` sem `server.url`):
tudo isto só chega ao técnico com APK novo. Até lá, o backend segura o
estrago — o `PATCH` grava quadro vazio como NULL e o `/finalizar` recusa.

## "Preenchi certo e gravou só uma parte" (26/11/2026)

Queixa do Pedro: técnico preenche e a O.S. chega incompleta; assinatura vem
como um risco ou só a primeira letra. A auditoria em produção (277 O.S.
finalizadas) achou **três defeitos do app** e confirmou que parte é
comportamento (o mesmo cliente assina com um risco em O.S. diferentes).

**1. Corrente com vírgula sumia.** O campo era `type="number"`. No Android, o
"8,5" do teclado brasileiro aparece na tela, mas o `value` lido é `""` e a
corrente ia como `null`. Em produção, **121 de 124 O.S. com tipo marcado
(mono/tri) estavam com todos os valores vazios**; as 3 que sobraram eram
inteiros ou com ponto (`2.2`, `10`, `11`). Agora o campo é texto com
`inputmode="decimal"`, `bindCorrentes` troca vírgula por ponto, e valor que não
é número fica marcado em vermelho (`.is-invalido`) em vez de sumir calado.

**2. Envio antigo passava por cima do novo.** O auto-save mandava um PATCH a
cada pausa de 600 ms sem esperar o anterior terminar. Dois envios no ar podem
chegar ao servidor fora de ordem, e um envio velho que falhasse por rede
**depois** de o novo ter passado voltava para a fila e subia por cima dele.
Como o quadro grava a cada traço que passa na trava de tinta, o primeiro envio
costuma levar **só a primeira letra** (reproduzido no teste: o "M" sozinho já
foi gravado). Agora:

- **Um PATCH por vez** (`OS.envio` + laço de espera em `_osEnviarPatchPendente`).
  Quem chega com um envio no ar espera, e a ordem de chegada passa a ser a
  ordem em que o técnico mexeu.
- `api()` aceita `timeoutMs`; o PATCH da O.S. usa 30 s. Sem o corte, uma
  conexão pendurada no subsolo travaria a fila inteira.
- O rascunho em disco leva **o envio em voo por baixo do pendente**: antes ele
  era regravado só com o pendente, e o campo que estava subindo sumia do
  aparelho.
- **Nada de uma O.S. atravessa para outra.** Sair da tela tira o pendente da
  memória na hora (`_osEnviarAoSair`), e `abrirFormularioOS` zera
  `OS.pendingPatch`. Antes, depois de finalizar sem sinal, o pendente ficava na
  memória e ia no primeiro PATCH da O.S. seguinte. Envio que termina com a O.S.
  já fora da tela só desconta do disco o que foi confirmado
  (`_osDescontarConfirmado`).

**3. Toque cancelado não gravava o traço.** `touchcancel` (palma encostando,
gesto de borda) não fechava o traço: ele ficava desenhado na tela e fora da
assinatura salva. Agora fecha, e o `finalizarOS` ainda chama
`_osGravarQuadroSePendente` (mesmas travas do `end()`) antes de descarregar a
fila.

### Conferência da assinatura antes de finalizar

Depois da pré-validação, `_osConfirmarFinalizacao` abre um bottom sheet com a
**assinatura salva** (a mesma imagem que vai para o PDF, não o quadro), o nome
e o tipo de quem recebeu, e pergunta se está boa:

- **"Está boa, finalizar O.S."** segue o fluxo de sempre.
- **"Assinar de novo"** leva à seção e abre a tela cheia **vazia**
  (`abrirAssinaturaFullscreen({ limpo: true })`). Confirmar substitui a antiga;
  Cancelar a mantém.
- Tocar fora fecha sem finalizar.
- Sem sinal e sem a imagem na memória, o sheet avisa que não dá para mostrar e
  deixa finalizar mesmo assim.

Testado no banco de teste (OS-2026-0057): correntes 8,5 / 12,3 / 10
digitadas no campo → `[8.5, 12.3, 10]` no banco; com atraso de 1,5 s por PATCH,
nunca houve dois envios no ar; com o primeiro envio falhando por rede no meio
da digitação, a observação gravada foi a completa; e a conferência, o "Assinar
de novo" e a finalização funcionaram. ⚠️ **Exige APK novo**, e o que já foi
gravado errado não volta.

## A estrutura nova do app (26/11/2026)

Revisão de UX do app inteiro, pedida pelo Pedro "igual fizemos com o novo
painel": análise tela a tela, maquete (`public/_maquete-app.html`, em
`/dev/_maquete-app.html`) e aprovação antes do código. O visual (Chapa) não
mudou; mudou **onde cada coisa mora**. Versão do app: **1.1** (`APP_VERSAO` no
`app.js` + `versionName`/`versionCode` do `build.gradle`, sempre juntos).

### Os defeitos que vieram junto

- **A faixa de localização cobria o cabeçalho** de todas as telas (no detalhe
  sumiam o nome do prédio e a seta de voltar). Ela continua `fixed`, mas a
  altura dela vira `--gps-aviso-h` (`_gpsAjustarEspaco`), que desce a tela e o
  cabeçalho grudado.
- **Quatro mensagens diferentes sobre o GPS** (faixa "negada", cabeçalho "GPS
  ativo", lista "sem GPS", Conta "Ativo — enviando posição"). Agora há um
  `gpsEstado()` só, lido pelo cabeçalho, pela Conta e pelo aviso de ordenação
  (que some quando a faixa está na tela). O erro vem antes do "ativo":
  `GPS.active` só diz que o rastreio foi pedido.
- **Botão vazio enquanto carrega.** O spinner do `app.css` mora no `::after`, que
  o `tecnico.css` usa para o efeito de toque. `setBtnLoading(btn, true, texto)`
  agora troca o rótulo por um texto ("Pegando a localização…", "Abrindo a
  O.S.…"), e na volta só restaura se ninguém escreveu o rótulo da fase seguinte.

### Abas: Hoje · Mês · Histórico · Conta

- As abas de cima (Hoje · Próximos · Histórico) saíram. **"Próximos" repetia os
  abertos de Hoje** (estava marcado como provisório no código). Hoje e
  Histórico são a mesma tela (`tecnico-chamados`) com `TC.tab` diferente, e o
  menu de baixo marca a aba certa.
- **Hoje**: "Bom dia, Carlos" + data · localização. O chamado em atendimento (ou
  a caminho) vira o destaque amarelo (`chamadoEmCurso`/`renderTecnicoEmCurso`)
  e "Continuar a O.S." abre a O.S. direto. A fila mostra **o problema e o
  prazo** (`prazoDoChamado`: `criado_em + sla_ttr_min`) no lugar do endereço e
  do "há 121d".
- **Histórico**: por dia (Hoje, Ontem, data), com o número e o resultado da
  O.S., e busca por prédio/número. Sem ordenação por distância.
- **Mês** (era Roteiro): o placar de quatro números virou "14 de 22 prédios
  feitos" + barra, e a lista vem em **Atrasados · A fazer · Feitos**. Os cartões
  e as ações do roteiro (Iniciar, Ver chamado) são os mesmos. "Feitos" vem do
  `feitos_mes` do backend. Prédio com chamado do mês aberto mostra "este mês"
  (antes mostrava a data do ciclo seguinte, porque o job já rolou a
  `proxima_em`).
- **Conta**: localização, expediente ("8h às 18h") e **versão do app**; trocar
  senha entra recolhido.

### O chamado

Ordem nova: **o problema** (título, descrição, prioridade, prazo), **quem
procurar e onde** (`condominio_responsavel` + telefone formatado; endereço →
Maps), **o que já se sabe do prédio** (`ultima_visita` do backend e as bombas
etiquetadas de `/equipamentos`, carregadas depois da tela). O logo saiu do
cabeçalho, e o nome do prédio quebra em duas linhas em vez de cortar. Botões:
"Estou a caminho" → "Cheguei, iniciar atendimento" → "Preencher a O.S.";
"Devolver para a fila".

### A O.S. em quatro etapas

**Chegada** (fotos de antes) → **Serviço** (tipos, bomba, equipamentos,
correntes, peças, observação) → **Resultado** (resolução com a frase de cada
opção, orçamento, fotos de depois) → **Entrega** (resumo + quem recebeu +
assinatura). Barra de etapas no topo (toque leva à etapa), problema do chamado
fixo (menos na Entrega), cronômetro no canto do cabeçalho.

⚠️ **As seções são as mesmas, com os mesmos ids e binds.** `renderOSSections`
monta tudo como antes e `_osMontarEtapas` só move os nós para dentro das
etapas — auto-save, rascunho, fila de fotos e assinatura não mudaram.

⚠️ **A foto é uma seção só em duas etapas.** O widget usa ids fixos; o nó muda
de etapa com o técnico (`osIrParaEtapa`) e o tipo da próxima foto segue a
etapa (`OS.fotoTipo`: antes/depois). `_osRerenderFotos` respeita isso.

⚠️ **Nada trava a navegação.** "Conferir e finalizar" não fica mais desligado:
o toque cai no `_osPrimeiroPendente`, e `_osIrParaSecao` leva à etapa do que
falta. A O.S. reaberta começa na primeira etapa sem o essencial
(`_osEtapaInicial`).

**O que ficou de fora da maquete, de propósito:** a corrente medida dentro da
bomba marcada e a lista de equipamentos "deste prédio" na O.S. Os dois pedem
mudar o modelo de dado (`correntes` é um objeto só por O.S.; `itens_verificados`
são tipos genéricos, não as bombas etiquetadas). A seção de correntes e a lista
genérica continuam, agora dentro da etapa Serviço. O escritório ver a versão de
cada celular também ficou para depois (precisa gravar a versão no backend).

Testado no banco de teste: as quatro abas, o detalhe com contato e última
visita, a O.S. pelas quatro etapas até finalizar (OS-2026-0058), o "conferir"
com tipo faltando levando à etapa Serviço, e as três rotas por HTTP.
⚠️ **Exige APK novo.**

## "Corrigir a O.S." — a devolução do escritório (30/11/2026)

O escritório devolve uma O.S. finalizada com um motivo (migration 115). O
chamado fechado volta para a aba Hoje com o selo "Corrigir a O.S.", e o botão
do detalhe abre uma folha com o motivo e a descrição atual para reescrever
(`abrirCorrigirOS` em `app.js`). Mesmo desenho da nova assinatura: precisa de
sinal, e grava só as observações. ⚠️ **Exige APK novo**; até lá o técnico usa
o `/app/` pela web. Fluxo completo em
[ordens-servico.md](ordens-servico.md#devolver-ao-técnico-para-corrigir-migration-115).

## "Failed to fetch" na primeira vez e o login de 7 dias (30/11/2026)

Dois incômodos do técnico, consertados juntos:

- **Caía da conta toda semana.** O JWT do técnico passou a valer 365 dias, no
  servidor, sem APK novo. Ver
  [autenticacao.md](autenticacao.md#o-técnico-não-cai-da-conta-30112026).
- **"Failed to fetch" na primeira vez** que abria a aba Mês (e às vezes no
  login), e na segunda funcionava. O servidor e o proxy da Railway respondem
  certo, mesmo com a conexão parada (conferido de fora em 30/11). O padrão é o
  da WebView reaproveitando uma conexão que a rede móvel já derrubou em
  silêncio: a requisição nem sai do celular. Duas defesas:
  - **App (`api()` em `app/public/app.js`):** uma segunda tentativa, 400 ms
    depois, só para falha de rede (`TypeError`) e só em `GET` e no
    `POST /auth/login`. Gravação não repete: um POST que chegou e perdeu só a
    resposta não pode ir duas vezes. O `verify-otp` também fica de fora (o
    código já estaria queimado). O corte por `timeoutMs` (abort) não repete.
    **Só com APK novo** — entrou no **APK 1.3** (30/11/2026, versionCode 4).
  - **Servidor (`server.js`):** `keepAliveTimeout` 75 s e `headersTimeout`
    80 s. O padrão do Node (5 s) abre uma corrida com o proxy, cujo erro volta
    sem CORS e, no app, vira "Failed to fetch". Vale no deploy.

## A tela de fim de O.S. (01/09/2026)

`mostrarOSSucesso()` (`app/public/app.js`) troca o conteúdo de `#osSections`
pelo cartão "O.S. finalizada!" e **esconde duas peças que são do `index.html`,
não dela**: o card do timer/progresso (`.os-shell .td-card`) e a barra de CTA
(`#osCtaBar`). Sobra **uma saída só**: "Voltar pra minha lista".

⚠️ **Quem devolve as duas peças é `abrirFormularioOS()`, na ENTRADA da próxima
O.S. — nunca um handler de saída.** O cabeçalho da tela tem uma segunda porta,
a seta `#osBack`: restaurar só no clique de "Voltar pra minha lista" deixa a
O.S. seguinte sem timer e sem botão de finalizar para quem sair pela seta. Vale
para qualquer peça que esta tela venha a esconder.

⚠️ **Mire a barra de CTA pelo `id`, nunca por `.td-cta-bar`.** Existem **duas**
com essa classe no `index.html`, e a da tela de detalhe do chamado
(`#tdCtaBar`) vem **antes** no documento — um `querySelector(".td-cta-bar")`
pega a de lá. Foi esse o bug corrigido em 01/09: a linha escondia o elemento
errado e, como aquele já é `[hidden]` (que é `display: none !important` em
`app.css:96`), **não fazia nada**. O "Confirmar e finalizar O.S." ficava na
tela de uma O.S. já finalizada, e tocá-lo chamava `finalizarOS()` de novo —
o backend recusa uma O.S. fechada, então só produzia erro.

⚠️ **`baixarPdfOS()` existe e não tem chamador.** O botão "📄 Baixar PDF" saiu
da tela de sucesso em 01/09 a pedido do Pedro. A função ficou de propósito —
carrega a integração nativa de salvar/compartilhar (Filesystem + Share do
Capacitor) e religar é uma linha. Se a remoção for definitiva, apagar a função
inteira.

**Para exercitar sem rede:** `?demo=tecnico` na URL liga o `IS_DEMO` e
`abrirFormularioOS()` monta uma O.S. de mentira. É como este fluxo foi
conferido nos quatro passos, incluindo a saída pela seta.

## Notificações — estado atual: **não existem**

O app **não tem nenhum mecanismo de notificação** (nem push, nem local). A única
forma de o técnico saber de chamado novo é a tela de chamados atualizar sozinha:

```js
TC.polling = setInterval(() => carregarMeusChamados(true), 30000);  // app.js:329
```

Esse `setInterval` só roda **com a tela de chamados aberta**. Com o app em
segundo plano o Android congela os timers da WebView; com o app fechado não há
nada. Ou seja: **celular no bolso = chamado novo não chega.**

A notificação persistente "GPS ativo" descrita acima **não é** notificação de
chamado — é a exigência do Android para manter o ForegroundService de
localização, e aparece independente de haver chamado.

Push nativo é a **Fase 7G**, planejada com escopo fechado em
[`../../memory-bank/roadmap.md`](../../memory-bank/roadmap.md); o porquê da
escolha (FCM em vez de notificação local) está em
[`../../memory-bank/decisions.md`](../../memory-bank/decisions.md).

## Preventiva de plano só chega ao técnico se o condomínio tiver zona

Descoberto em teste (2026-07-28). O chamado gerado por plano de manutenção
(`executarPlano`) só nasce com `tecnico_id` preenchido quando **duas** condições
batem: o condomínio tem `zona` preenchida **e** essa zona tem **exatamente um**
responsável em `planos_zona_responsavel`. Com zero ou mais de um, o chamado
nasce sem dono — proposital, o sistema não escolhe entre dois técnicos.

Como `GET /chamados/meus` filtra por `ch.tecnico_id = <eu>`, chamado sem dono
**nunca aparece no app** — some silenciosamente até alguém distribuir pelo
painel. Consequência prática: **condomínio cadastrado sem `zona` = preventiva
que nunca chega sozinha no celular.**

Duas pegadinhas relacionadas:
- O responsável da zona é consultado **no instante da geração**. Definir o
  responsável depois **não retroage** no chamado já criado.
- Reexecutar o plano não corrige: o anti-duplicidade devolve o mesmo chamado
  enquanto ele não estiver `fechado`/`cancelado`. (⚠️ `cancelado` só passou a
  existir de verdade em 04/09/2026, migration 083 — esta linha descrevia um
  status que o banco recusava. Ver [chamados-sla.md](chamados-sla.md).)

> Ver também [`../../memory-bank/decisions.md`](../../memory-bank/decisions.md)
> para o raciocínio de usar Capacitor em vez de React Native.
