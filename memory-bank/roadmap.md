---
tags:
  - projeto
  - contexto/roadmap
aliases:
  - Roadmap
---
# Roadmap

> Status: ✅ concluído · 🟡 em andamento · 📋 planejado · ⏸️ adiado · ❌ descartado.
> O "porquê" de cada decisão está em [`decisions.md`](decisions.md); o histórico
> técnico por migration está em [`../docs/changelog.md`](../docs/changelog.md).

## Linha do tempo das fases (já entregue)

| Fase | Tema | Status |
|---|---|---|
| 1 | Fundação WhatsApp (webhook, tabelas, sem IA) | ✅ |
| 2 | IA com function calling (gpt-4o-mini) | ✅ |
| 3A | Redesign dashboard (cards por condomínio) | ✅ |
| 3A.1 | Redesign visual "Mission Control" | ✅ |
| 3A.2 | Seção Telemetria avançada | ✅ |
| 3B | Mapa interativo Leaflet + geocoding híbrido + proxy de tiles | ✅ |
| 3C | Página /alertas unificada (telemetria + chamados) | ✅ |
| 3D | Ações recomendadas + análise IA + comentários | ✅ |
| 3E | Polimento da animação da sidebar | ✅ |
| 3F | WhatsApp como central de atendimento (Fases A-D) | ✅ |
| 4 | Integração telemetria automática (chamado anexa leitura) | ✅ |
| 5 | Polimento e gestão de conversas | ✅ |
| 6 | Hardening de segurança + configurações dinâmicas | ✅ |
| 7A-7F, 7H, 7I-A, 7K | App mobile Capacitor (técnico + cliente) + O.S. + GPS | ✅ |
| 7F-bg | GPS background no APK (`@capacitor-community/background-geolocation`) | ✅ |
| 7 (UI) | App mobile: camada visual HUD "Painel de comando" | ✅ |
| 7 (UI-2) | App mobile: telas de entrada (splash/login/código) portadas para o Chapa — **só o visual**, ver ressalva abaixo | ✅ |
| 7 (UI-3) | App mobile: migração do técnico para o Chapa (4 etapas: tokens, lista, detalhe, O.S., Roteiro/Conta) | ✅ |
| 8 | Analytics e SLA (métricas, SLA configurável, dashboard) | ✅ |
| 9C, 9E | Política de retenção + limpeza retroativa | ✅ |
| 10A | Curadoria de conversas resolvidas | ✅ |
| 11 | Política de criticidade P1–P4 e SLA de chegada | ✅ |
| 12A | Equipamentos: identidade + etiqueta QR + histórico | ✅ |

## Em andamento / pendente

- 🟡 **Preventiva não é prioridade** (15/12/2026, sem migration): sem SLA do
  P4, selo "Preventiva". Falta subir e ver o mapa da Hoje sem os 59 vermelhos.
- 🟡 **Avisos de cobrança: selo "pago", abrir nota e boleto** (15/12/2026,
  sem migration). Falta subir e conferir com um aviso enviado e pago em produção.
- 🟡 **Hoje com mapa, linha do dia e semana** (10/12/2026, no ar em `e119da2`).
  Maquete `/dev/_hoje-preview.html` aprovada com "Semana". Mapa do dia (pino
  Gota, camadas, rota do técnico), Equipe hoje como linha do tempo por técnico
  e "Próximos dias" (agenda de hoje a +6). Sem migration nem endpoint novo.
  Ver [`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md#hoje-com-mapa-linha-do-dia-e-semana-10122026).

- ✅ **Hoje revisado** (27/11/2026, no ar em `e146220`). Uma linha por problema
  (água por prédio com o chamado [AUTO] dentro), grupos pelo tempo de verdade
  (Parado há mais de 30 dias), Equipe hoje no lugar de Em campo + Agenda, sem
  redesenho a cada 7 s, barra de baixo do celular com Monitoramento e
  Atendimento. Ver
  [`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md#a-tela-hoje).

- ✅ **O escritório e o painel do turno** (20/11/2026, código). Hoje na
  agenda no trilho do turno, "Pedido do escritório" (selo) e "Precisa do
  escritório" (volta ao Hoje do admin). Migration 098: ✅ produção (20/11/2026). Ver
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).

- ✅ **Painel novo só para alguns logins** (20/11/2026, código). O redesenho e
  a emissão pelo Omie sobem valendo só para os e-mails da `PAINEL_NOVO`; os
  outros logins veem a cópia congelada do admin de antes. ✅ Na main e
  090–097 em produção (20/11/2026). ⏳ Falta pôr a variável no Railway. Ver
  [`../docs/modulos/painel-novo.md`](../docs/modulos/painel-novo.md).

- ✅ **Lista de O.S. paginada** (13/11/2026). O `LIMIT 200` fixo escondia as
  O.S. mais antigas (havia 226), e parecia que elas tinham sido apagadas. Agora
  a rota pagina e a tabela mostra 25/50/100 por página. Ver
  [`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).

- ✅ **Lixeira: O.S. e chamados param de sumir sem cópia** (11/11/2026,
  migration 089, **aplicada em produção**). As O.S. 1–13 tinham sumido pelo
  "Excluir permanentemente" do condomínio. Agora toda linha apagada de
  atendimento fica em `registros_apagados`, e o hard delete recusa prédio com
  O.S. finalizada. Pendente: deploy do código da rota e recuperar as antigas por
  backup do Railway, se houver. Ver
  [`../docs/banco-de-dados.md`](../docs/banco-de-dados.md), seção "Lixeira".

- ✅ **O operador dá o chamado como resolvido** (10/11/2026). Botão "Dar como
  resolvido" na ficha do painel do operador, com confirmação. O backend já
  permitia; só front. Reabrir e cancelar seguem no admin. Ver
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).

- ✅ **O que a ação muda, a lista mostra sem F5** (09/10/2026). Enviar uma O.S.
  por e-mail, mexer na assinatura/exclusão de contrato e montar itens de
  orçamento avulso redesenhavam só o modal; a lista ficava velha até um F5.
  Front apenas. Ver [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).

- ✅ **Orçamento sem garantia** (05/10/2026). Caixa "Sem garantia" nas
  condições comerciais do editor; grava o texto literal como marca (campo vazio
  sempre imprimiu 12 meses) e o PDF tira a garantia do documento. Sem migration. Ver
  [`../docs/changelog.md`](../docs/changelog.md).

- ✅ **Assinatura em branco não vira documento, e se recolhe de novo**
  (05/10/2026, migration 088). *"procure possíveis erros das assinaturas das
  O.S., tem algumas que está vindo sem assinatura"*. Nenhuma estava nula: três
  estavam **gravadas em branco** (0139, 0069, 0052) — o app gravava o quadro
  vazio por cima da assinatura verdadeira. App só grava traço com tinta;
  backend mede a tinta no PATCH, no `/finalizar` e no envio por e-mail; o
  escritório pede nova assinatura e o técnico recolhe pelo app. Detalhe em
  [`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).
  - ✅ 088 aplicada no teste e em **produção** (05/10); `assinatura-em-branco.test.js` 39/39; deploy feito.
  - ⏳ **Falta: APK novo** e pedir a nova assinatura das três O.S. Ver
    [`active-work.md`](active-work.md).

- ✅ **O chamado de preventiva tem mês** (02/10/2026, migration 087).
  `chamados.competencia` + o mês no título; despacho e "Já foi feita" só mexem
  no chamado do mês deles; a virada cancela o mês encerrado que ninguém
  começou. Decisão em [`decisions.md`](decisions.md); detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ✅ 087 aplicada no teste e em produção (02/10); testes de rota passando.
  - ⏳ **Falta o deploy — antes de 04/10**, quando 64 planos vencem. Ver
    [`active-work.md`](active-work.md).

- ✅ **Procurar prédio na tela de Preventivas** (15/09/2026). *"precisa
  implementar uma pesquisa de cliente na tela de preventiva do operador"*. A
  tela ordena por dívida — certo para "por onde começo", inútil para "e o
  Torres do Parque, saiu?". Campo entre a manchete e a lista, filtrando o que
  já está na mão em seis campos (nome fantasia, razão social, bairro, cidade,
  zona, título), sem acento e por palavra, como o `condo-picker.js` das outras
  telas. A manchete segue contando o MÊS; quem fala do recorte é a contagem ao
  lado do campo. Sem backend novo, sem migration. Detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - 📋 **Falta conferir em largura de celular.** A verificação saiu em mesa,
    no Chrome com dados do banco de teste (11 planos).

- ✅ **A preventiva devolvida aparece, e "em campo" volta a significar campo**
  (14/09/2026). *"não fica claro que o técnico devolveu; e se o operador mesmo
  assim escalar ele de novo, a forma que aparece no app não está boa"*.
  `estadoDa` ganhou três estágios (escalada · a caminho · em campo), a tela do
  operador ganhou selo e motivo da devolução, e o roteiro do app voltou a ter
  ação. De quebra, o **chamado órfão** deixou de ser beco: o "Iniciar" adota, e
  o `/a-caminho` passou a conferir dono. Sem migration; 11 checagens novas em
  `scripts/testes/preventiva-orfa.test.js`. Detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ⚠️ **Exige APK novo.**
  - 📋 **Falta conferir em tela de mesa.** A verificação visual saiu em largura
    de celular — o painel lateral do Chrome deixava a viewport em 396px, e o
    brief dessa tela diz que desktop é a cena principal.

- ✅ **Um atendimento por vez** (14/09/2026). *"temos hoje alguma trava para
  impedir o técnico de aceitar um chamado antes dele fechar outro?"* — não
  tinha. E a régua veio do próprio Pedro: finalizar a O.S. exige a assinatura de
  quem recebeu, colhida no local, então `em_atendimento` significa que ele está
  **dentro** do prédio e "a caminho de outro" é impossível. `a-caminho` e
  `iniciar-atendimento` respondem 409 com outro chamado em atendimento; o app
  desabilita o botão antes do toque. **Não trava a atribuição** (despacho é
  planejamento) e **não tem exceção para P1** — quem precisa largar, devolve.
  ⚠️ **Sem exceção para o mesmo condomínio** — chamado + preventiva do mesmo
  prédio se resolvem marcando `preventiva_mensal` na O.S. (caminho de 04/09), não
  aceitando dois. Sem migration; 14 checagens em
  `scripts/testes/um-atendimento-por-vez.test.js`, incluindo o furo do "A
  caminho" duplo achado em teste manual no mesmo dia.
  Detalhe em [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).
  - ⚠️ **Exige APK novo** — `configurarCTA` vai empacotado.
  - 📋 **A lista não sinaliza, só a ficha.** Quem abre a lista de chamados vê
    todos com aparência normal e só descobre a trava ao entrar. Se incomodar, o
    lugar é o card em `renderTecnicoChamados`.

- ✅ **O TTFR para de correr na preventiva** (14/09/2026). *"qual o sentido de
  ter isso na preventiva, levando em consideração que não tem o que responder,
  já que é um serviço que já está agendado mensalmente"*. Preventiva vencida
  vira chamado P4 aberto pelo job, e com `ttfr_min = 1440` o selo "⚠ SLA"
  acendia 24h depois — o sistema cobrando resposta a um pedido que ninguém fez.
  TTFR mede demanda reativa; preventiva tem calendário, não pedido (a cláusula 7
  já dizia o mesmo pelo `sla_chegada_min` NULL do P4). Uma condição no `CASE` de
  `GET /chamados`; **corte pela origem, não pela prioridade**, e o
  `sla_ttr_risco` fica de pé. Sem migration; 8 checagens em
  `scripts/testes/ttfr-preventiva.test.js`. Detalhe em
  [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).
  - 📋 **O relógio certo da preventiva ainda não existe.** Hoje o TTR dela conta
    de `criado_em` do chamado; o que mede atraso de verdade é a distância até o
    `proxima_em` do plano, e o que vale como cumprimento é a **janela do mês**,
    não um prazo em minutos (ver "a preventiva vence no MÊS, não no dia",
    04/09). Enquanto isso, o TTR de 10 dias do P4 é a aproximação em uso.

- ✅ **Iniciar atendimento sem GPS** (11/09/2026). *"hj só é possível iniciar
  atendimento se tiver a localização?"* Era: 400 no backend e um `throw` no app
  antes mesmo da requisição. A coordenada existia como prova de presença física,
  mas a bomba mora em casa de máquinas e subsolo — a regra travava quem estava
  no lugar certo sem sinal, e como prova era fraca (aceita cache de qualquer
  idade, sem teto de precisão, sem comparar com o endereço do condomínio).
  Agora `chegada_lat/lng` podem ser NULL e a ficha da O.S. diz **"sem GPS"**.
  Sem migration; 19 checagens em
  `scripts/testes/iniciar-atendimento-sem-gps.test.js`. O porquê em
  [`decisions.md`](decisions.md).
  - ⚠️ **Exige APK novo** — o `throw` é do lado do app, empacotado no pacote.
  - 🔴 **Pendente: o `gpsStop()` da devolução mata o rastreamento inteiro.**
    Achado no diagnóstico da mesma sessão e não corrigido. Detalhe e conserto
    (uma linha) em [`active-work.md`](active-work.md).
  - 📋 **Se presença física precisar de garantia de verdade**, o desenho é
    comparar a coordenada com o endereço do condomínio (a distância já é
    calculada por Haversine em outros pontos) e marcar a O.S. quando destoar —
    não voltar a recusar o atendimento sem sinal.

- ✅ **O técnico devolve o chamado para a fila** (11/09/2026). *"depois que você
  aceita o chamado no app não dá para cancelar, então o chamado fica em
  atendimento até o técnico conseguir voltar no condomínio"*. A única saída do
  `em_atendimento` era finalizar a O.S. — afirmar que o serviço foi feito.
  `POST /chamados/:id/devolver` com motivo obrigatório, válido a caminho ou em
  atendimento, apagando a O.S. rascunho e **sem avisar o cliente**. Detalhe em
  [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md); o porquê
  em [`decisions.md`](decisions.md).
  - 📋 **A "pausa com retorno" ficou de fora, de propósito.** O caso "não
    termino hoje, mas volto amanhã" hoje é devolver e outro técnico pegar. Se o
    uso mostrar que a maioria das devoluções é isso, o desenho a ser feito é um
    estado `aguardando_retorno` que **mantém** o vínculo com o técnico e a O.S.
    rascunho — e aí o painel do cliente pode dizer o motivo real em vez de "em
    atendimento" há três dias.

- ✅ **O técnico tem painel no site** (10/09/2026). *"o login do técnico só
  entra no app, no site não vai"* — e não era o login: `/tecnico/painel` nunca
  foi servido pelo Express, então a senha certa dava 404. A tela nova é a
  **lista de equipamentos**, feita para o celular (*"o foco desse login é 100%
  mobile"*), agrupada pelos estados da oficina e com busca. Ela **acha**; quem
  **age** continua sendo a ficha da etiqueta. Detalhe em
  [`../docs/modulos/equipamentos.md`](../docs/modulos/equipamentos.md).
  - 📋 **Só leitura, por decisão desta rodada.** Se o técnico precisar
    registrar movimentação sem escanear, o caminho é abrir a ficha pelo item —
    não duplicar as ações na lista.
  - ✅ **Escanear a etiqueta pela câmera** (mesmo dia): botão na tela, leitura
    pelo `BarcodeDetector` do navegador, sem biblioteca (a CSP proíbe CDN) e
    sem plugin (não há build). A leitura abre a ficha — que numa etiqueta em
    branco é o cadastro.
    - ✅ **Funciona em qualquer navegador** (3ª rodada do dia, por relato de
      uso: *"apareceu 'este navegador não lê QR'"*). O `BarcodeDetector` nativo
      cobre Chrome do Android; onde ele falta entra o `public/jsqr.min.js`
      (jsQR 1.4.0), carregado **sob demanda** — quem tem o nativo não paga os
      130 KB.
    - 📋 **Sem digitar código no diálogo** (decisão do Pedro, mesmo dia): o
      diálogo é de uma coisa só. Achar peça sem escanear é a busca da tela.
    - ⚠️ **Câmera exige HTTPS.** Testar pelo IP da rede local não pede câmera.
  - 📋 **O parque inteiro é visível a qualquer técnico.** É o que o
    `GET /equipamentos` já fazia (guard `equipeInterna`); se um dia precisar
    ser "só o que é meu", a regra é de negócio e muda no endpoint.

- ✅ **"Já foi feita" na tela de Preventivas** (10/09/2026). Pedido do Pedro:
  *"quero implementar na tela de preventiva do operador para ele marcar q a
  preventiva já foi feita, igual tem em orçamentos aprovados"*. O mesmo caso que
  a migration 080 resolveu em Aprovados — a visita aconteceu e não passou pelo
  sistema —, agora com a migration 085 (`planos_baixas_manuais`). Marcar **rola
  o ciclo do plano** e cancela o chamado P4 órfão do mês; a baixa guarda as
  datas anteriores, e é isso que faz o **Desfazer** devolver o plano ao estado
  exato. Não vale "em campo": ali quem fecha é a O.S. do técnico (409). Detalhe
  em [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ✅ **Migrations 085 e 082 aplicadas em produção** — conferido em 15/09/2026
    lendo o `information_schema` do banco de prod. As duas constavam aqui como
    pendentes desde 03/09: era a **doc** que estava atrasada, não a migration.
    `planos_baixas_manuais` existe e está zerada — ninguém deu baixa à mão
    ainda, mas a tela não estoura.
  - 📋 **Sem confirmação, com Desfazer** — a mesma troca de Aprovados. A
    confirmação do despacho em lote continua de pé: lá o risco é o tamanho.
  - ✅ **E o "Ver O.S." das feitas**, no mesmo dia: *"quero tb o link da os das
    preventivas já feitas assim como é em orçamento"*. A placa nomeava um
    documento que não abria, e no caminho normal (O.S. finalizada fecha o
    chamado do plano) a tela nem sabia que a O.S. existia. **Uma O.S. por
    placa**: a que executou ganha da aproveitada.

- ✅ **O diálogo de despacho do operador passa pelo corte** (08/09/2026). Era o
  **item 4** da simplificação da tela do operador — e o último com peça inteira.
  A coluna "Quem pode ir" virou **uma chapa dividida por corte gravado** com as
  mesmas palavras do trilho: as duas listas mostram **as mesmas pessoas** e
  estavam desenhadas de dois jeitos. Medido em produção com 6 técnicos: 197px de
  chapa vazia sob o mapa → **0** (o mapa era `326px` fixo), 4 de 6 nomes
  truncados → **0**, 3 de 6 linhas apagadas com `opacity:.5` → **0**, 39 blocos
  de texto → 28. Cada linha ganhou o chip **"Despachar"**, sempre visível e de
  fio em repouso — antes o único elemento com cara de botão era "Cancelar".
  Detalhe em [`../docs/changelog.md`](../docs/changelog.md) e
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - 📋 **A ficha do chamado é o que sobra** desta direção, e é onde foi parar
    tudo que saiu do item da fila — então ficou mais densa. Ver
    [`active-work.md`](active-work.md).
  - 📋 **Copy pendente, decisão do Pedro:** o chip diz **"Despachando…"**
    enquanto o `PATCH` corre. É a única palavra nova do passe.

- ✅ **Confirmação no que não volta** (08/09/2026, 2ª rodada). *"está acontecendo
  mt do operador clicar em coisas sem querer"*. Regra: **confirma o que não
  volta; desfaz o que volta** — tirada do backend (`primeira_resposta_em` usa
  `COALESCE(..., NOW())` e nunca é limpo, então despachar não tem desfazer
  honesto). Ganharam confirmação o despacho de técnico, o descarte do "Novo
  chamado" com texto escrito e o lote de Preventivas; "Já foi feito" de
  Aprovados **não**, porque já tem Desfazer na faixa. Barra no pé, nunca um
  segundo diálogo. Verificado com espião no `fetch`: 0 requisições no clique da
  linha, 1 depois do "Despachar". Detalhe em
  [`../docs/changelog.md`](../docs/changelog.md).
  - ✅ **A barra do turno cabe no celular** (08/09, 3ª rodada) — era 77px de
    wordmark por cima de "Aprovados" a 390px. Das duas saídas que o
    `operador.css` nomeava, escolhida **"sai a marca, não as palavras"**: os
    rótulos são a navegação de quem tem pouca familiaridade com computador. Em
    duas etapas — `<picture>` troca o wordmark pelo `logo-marca.png` (asset novo,
    11 KB, gerado por `scripts/gerar-logo-marca.js`) e, abaixo de 420px, a marca
    sai inteira. **Zero sobreposição a 320/360/390/412/430/600** nas três telas.
    - ⚠️ **A 2ª etapa foi REVOGADA em 10/09** — *"preciso da logo"*. E a conta
      desta rodada não batia: a 390 não havia sobreposição nenhuma, sobravam
      12px. Medido, a barra cabe em **uma linha de 390 a 420px** (é o que a
      folha faz agora) e em duas abaixo disso, onde de fato não cabe.
      Ver [`decisions.md`](decisions.md) e
      [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ✅ **"Ajuda" saiu de 38 para 46px de alvo** nas três telas, sem custar um
    pixel de layout (`::before` absoluto). Zero alvo abaixo de 44px agora.

- ✅ **Cancelar um chamado** (04/09/2026). Pergunta do Pedro: *"tem como
  cancelar um chamado hj?"*. Não tinha — a única saída do chamado aberto por
  engano, duplicado ou desistido pelo cliente era **fechar**, e fechar afirma
  que o serviço foi prestado (grava `tempo_resolucao_seg`, marca TTFR, entra na
  taxa de resolução e no tempo médio). Migration 083 dá o status `cancelado` +
  `cancelado_em`/`cancelado_motivo`; a rota exige motivo e restringe à gestão;
  o painel do admin ganha botão, modal e aba própria. Régua completa em
  [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md), tela em
  [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).
  - ✅ **Migration 083 aplicada nos DOIS bancos** (teste e produção, 04/09/2026).
    CHECK conferido em prod via `pg_constraint`: aceita os quatro valores.
  - 📋 **O operador não cancela** (403, `GESTAO_ROLES`) e o botão fica escondido
    pra ele. Se na prática quem atende o telefone precisar disso, é trocar
    `GESTAO_ROLES` por `ADMIN_ROLES` em um `if` — mas é decisão de negócio,
    não de código.
  - 📋 **O cliente não cancela o próprio chamado.** Ele vê o motivo quando a
    equipe cancela, mas quem desiste ainda precisa avisar por WhatsApp ou pelo
    chat do chamado. Se virar pedido, o caminho é `POST
    /cliente/chamados/:id/cancelar` com o mesmo motivo obrigatório.

- ✅ **As preventivas do mês ganham tela no operador** (03/09/2026). Terceira
  tela (`/operador/painel/preventivas`): o mês inteiro por zona, separado entre
  o que falta e o que já saiu, com despacho **por região ou prédio a prédio**
  (migration 082, `planos_atribuicoes`). A escala **ganha da zona e desvia** —
  prédio escalado para um técnico sai do roteiro dos outros. Passou por um passe
  Impeccable depois que o Pedro duvidou do nível: a placa lia plana (16,3/700
  contra 21,6/800 da irmã) e a tela tinha âmbar em uma peça só. Detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ✅ **Migration 082 aplicada em produção** — conferido em 15/09/2026.
    `planos_atribuicoes` já tem **4 linhas** lá: não é só "a migration rodou",
    é escala de preventiva feita por esta tela em produção.
  - ⚠️ **Os 72 planos de produção estão INATIVOS**, todos mensais: a tela nasce
    vazia lá até alguém reativá-los em Planos, no admin.
  - 📋 **Só 1 zona tem responsável** para 11 técnicos ativos. Enquanto isso, o
    despacho depende da escala manual desta tela — que é o que ela resolve.
  - ✅ **Zonas erradas por bairro de nome repetido, corrigidas em produção**
    (01/10/2026): Atua Parque Ecológico 1 (Norte → Leste) e Praça das Águas
    (Sul → Leste). O CEP agora desempata no cadastro. Ver
    [changelog](../docs/changelog.md).
  - 📋 **Dois prédios com o pino no centro geográfico de SP** (Saint Antoine e
    Virgilio, os dois em `-23.5475, -46.63611`): o geocoding não achou o
    endereço. A zona deles está certa (decidida pelo bairro), mas no mapa os
    pinos estão na Sé. Basta arrastar o pino no cadastro.

- ✅ **A prioridade do chamado vem do contrato** (03/09/2026). Pedido do Pedro,
  a partir da minuta do Saint Antoine: *"com o que tem nela dá para setar um
  padrão para o sistema? e na abertura de chamados, em vez de ficar 100% pro
  usuário escolher, ele ir trocando sozinho dependendo do serviço?"*. Os prazos
  já conferiam; a tela é que os escrevia à mão (com um "24-48h" que a cláusula
  não dá) e não trazia o enquadramento. Hoje a régua é
  `src/services/prioridade.service.js`, a categoria **sugere** (cláusula 7.1.c
  autoriza a reclassificação) e a recorrência deixou de subir a prioridade em
  silêncio. Migration 081 (`melhoria`) aplicada em teste e em **produção**.
  Detalhe em [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).
  - 📋 **SLA por contrato**: `sla_definicoes` é global. Se as minutas antigas
    divergirem da nova, o sistema promete a régua do Saint Antoine para os 86.
  - 📋 **A suspensão do prazo** (cláusula 7.1.d — acesso negado, portaria sem
    liberação, terceiros, força maior) não é modelada: o relógio corre.
  - ❓ **Quatro colunas órfãs em `chamados`** nos dois bancos —
    `triagem_risco_imediato`, `triagem_redundancia`, `prioridade_piso`,
    `prioridade_motivo`. Vazias, sem migration e sem código.

- 🟡 **Orçamento que vence: arquivado, lembrete e apagar depois** (23/11/2026,
  no código, ✅ migration 103 em produção e 111 vencidos arquivados em 23/11). Pedido do Pedro com 126 "pede ação"
  na tela, 111 deles vencidos sem resposta. Job `orcamento-vencimento` arquiva
  o vencido, manda o lembrete 5 dias antes para `enviado_para` e apaga o
  arquivado depois de `orcamento.apagar_dias` (lixeira). Prazo para apagar:
  90 dias depois de arquivar. Falta: `ORCAMENTO_LEMBRETE_EMAIL=1` no Railway.
  Ver [orcamentos-vencimento.md](../docs/modulos/orcamentos-vencimento.md).

- ✅ **O orçamento aprovado sabe que o serviço foi feito** (03/09/2026).
  Relato do Pedro: *"um técnico foi ao condomínio fez o serviço, tínhamos a
  O.S. no sistema porém estava lá em aprovados como se o serviço ainda
  estivesse em aberto"*. Dois defeitos: o chamado aberto pelo modal do admin
  nascia sem `orcamento_id` (só a rota do operador preenchia a coluna, que
  existe desde a 079), e a lista de Aprovados só considerava "feito" a
  marcação à mão — com o chamado fechado, a placa dizia "fechado" e continuava
  na fila. Hoje o modal tem o bloco "Serviço já autorizado", e a tela mostra a
  O.S. que executou. Sem migration. Detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ✅ **O "Ver O.S." na placa, e o RBAC que ele pediu** (03/09). O operador
    passou a **ler** O.S. — a linha em `osDonoOuAdmin` é o `forWrite`, e
    editar continua sendo do técnico que esteve no prédio. Provado nos dois
    sentidos em `scripts/testes/operador-le-os.test.js`.
  - ✅ **Prévia da tela: `/dev/_aprovados-preview.html`**, com os cinco
    estados da placa. A tela só se olhava com sessão, e o login é handoff.
  - 📋 **Serviço feito sem chamado apontando o orçamento** continua exigindo o
    "Já foi feito" manual. O que fecharia: o app do técnico perguntar, ao
    finalizar a O.S. num prédio com orçamento aprovado pendente, se aquele
    serviço é esse.

- ✅ **O pedido de orçamento do técnico pode ser apagado** (03/09/2026). Relato
  do Pedro: um pedido repetido, de orçamento já enviado, que *"não sai nem a
  pau"*. A linha da aba é a **O.S. com `orcamento_necessario`**, não o
  documento: o "Excluir orçamento" do modal apagava o papel e a linha voltava
  como SOLICITADO — e clicar nela criava outro rascunho. Nova rota
  `DELETE /admin/orcamentos/:os_id` (desliga a flag + apaga o orçamento
  vinculado, numa statement) e uma lixeira em cada linha. O avulso sem `os_id`
  não é tocado. De quebra, o "Excluir orçamento" do modal deixou de "apagar" na
  tela quando o servidor recusava. Sem migration. Detalhe em
  [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).

- ✅ **A barra do painel do operador voltou a caber no celular** (03/09/2026).
  Achado ao mover "Minha senha": a 390px (iPhone 12–15) o wordmark pintava
  **83px por cima de "Aprovados"** em produção, e ninguém tinha visto — a barra
  do operador só se olha com sessão, e quase sempre na mesa. Resolvido pela
  **gaveta de conta** (o nome virou botão que abre trocar senha e sair, −50px)
  mais a marca cedendo altura. Fecha de **360px para cima**; 320px é limite
  conhecido. Detalhe em
  [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
  - ⏳ **A tela de Aprovados ficou com a barra antiga** — carrega o mesmo
    `operador.css` e ainda monta "nome (texto) + Sair". Nada quebrado, mas as
    duas barras do operador divergem. Ver [`active-work.md`](active-work.md).

- ✅ **Orçamentos passam a mostrar o nome fantasia do condomínio** (02/09/2026).
  As duas rotas da seção liam `c.nome` (razão social) enquanto o PDF e o e-mail
  já usavam `nome_fantasia`: o painel dizia "ELVIRA FERRAZ EMPREENDIMENTOS
  IMOBILIARIOS LTDA" e o cliente recebia "AURI FARIA LIMA". A razão social
  passou a viajar junto (`condominio_razao_social`), alimentando a busca e o
  cabeçalho do painel. Sem migration. Detalhe em
  [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).
  - 📋 **Alinhar o resto do sistema à migration 044** — chamados, O.S.,
    contratos, relatórios, WhatsApp e alertas ainda leem `c.nome` puro e
    mostram a razão social. Enquanto isso durar, o mesmo condomínio se chama
    de dois jeitos conforme a tela. É troca mecânica (`COALESCE(NULLIF(
    c.nome_fantasia,''), c.nome)`), mas cada rota com `GROUP BY` precisa da
    coluna nova no `GROUP BY`, sob pena de `42803` no parse.

- ✅ **RBAC: o operador virou restrição de verdade** (27/08/2026). 49 rotas
  saíram de `adminOnly` para `gestaoOnly` e o perfil saiu de `equipeInterna`;
  Contratos **e Dashboard** saíram do menu dele — o perfil ficou em quatro
  telas. Fecha a pendência aberta em 29/07/2026. Sobram 24 rotas, contra 118
  bloqueadas. Detalhe em
  [`../docs/modulos/autenticacao.md`](../docs/modulos/autenticacao.md).
  - 📋 **Confirmar em produção com um login `operador` real** — é backend, só
    vale após deploy, e nenhum teste automatizado cobre RBAC hoje.
  - ✅ **Superfície própria pro operador** (27/08/2026). A pergunta ("outra
    tese ou o admin podado?") foi respondida por **outra tese**: `/operador/painel`
    é a *fila do turno*, ordenada pelo SLA que estoura primeiro, com a evidência
    dentro do item. Arquivos próprios (`public/operador.*`), zero import de
    `admin.js`, e **um** endpoint novo (`GET /operador/fila`). Fluxo em
    [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).
    - ✅ **Aprovados vira porta de execução** (31/08/2026, migration 079).
      `/operador/painel/orcamentos` deixou de ser só leitura: clicar no
      orçamento abre o chamado que o executa, vinculado por
      `chamados.orcamento_id`. Fecha o buraco de "esse orçamento chegou a ser
      executado?", que antes não tinha onde ser respondido.
      - ✅ **Migration 079 aplicada em produção** — conferido em 15/09/2026
        (`chamados.orcamento_id` existe). Ficou marcada como pendente aqui
        por duas semanas depois de já ter subido.
    - ✅ **Identidade alinhada com a landing e o painel do cliente**
      (27/08/2026, terceiro passe — o primeiro feito com as três telas abertas
      lado a lado). Fechou a faixa de 660–1090px, que não existia e onde a tela
      desmontava; a barra ganhou o `is-rolada` com `blur` das irmãs; sumiram as
      três peças de canto reto e os quinze ícones de ponta arredondada; a
      engrenagem ganhou máscara para parar de aparecer como dente solto entre
      os cartões.
    - 📋 **Chanfro: `--ch` local é morto nas CINCO folhas** (medido em 27/08).
      A rampa que o `DESIGN.md` descreve não renderiza em superfície nenhuma —
      cada tela tem um chanfro só. Conserto é nas cinco de uma vez, senão a
      folha consertada vira a fora do padrão. Mesmo raciocínio da rampa de tipo.
    - 📋 **Nunca rodou sob a role real** — exercitada com JWT assinado à mão
      contra o banco de teste; o visual não foi visto logado.
    - 📋 Coluna `origem` em `chamados`: hoje a procedência do chamado é
      deduzida por efeito colateral (`conversa_id`, `plano_manutencao_id`,
      categoria automática), e um `nivel_baixo` aberto à mão aparece como
      "telemetria".
    - ✅ **Abrir chamado já atribuindo o técnico** (31/08/2026, pedido do
      Pedro). Seletor opcional nos dois diálogos de criação — o "Novo chamado"
      da fila e o "Abrir chamado" dos Aprovados —, com `tecnico_id` aceito por
      `POST /chamados` e `POST /operador/orcamentos/:id/chamado`, validação em
      `chamado-atribuicao.service.js` e endpoint novo `GET /operador/tecnicos`.
      Sem migration. Fecha o "abri o chamado e agora tenho de achá-lo na fila
      para despachar".
    - 📋 ETA no despacho — o cartão do candidato mostra "no mapa"/"—", não
      distância nem tempo. ⚠️ No **trilho** essa nota já saiu (31/08); aqui ela
      continua porque o diálogo de despacho ainda não passou pelo corte, e é
      justamente onde a distância teria valor.
    - 🟡 **Simplificar a tela para quem vai usar** — pedido do Pedro: pessoas
      mais velhas, com pouca familiaridade com computador. A régua é *o que sai
      da tela*, não *quanto cresce* (o passe de escala foi devolvido com "não
      mudou praticamente nada"). ✅ o **item da fila** (28/08), o **trilho**
      (31/08, 4 peças por linha → 2) e o **placar de 3 números** (31/08, saiu
      da tela; a engrenagem de fundo mudou de casa junto — da faixa horizontal
      do topo para dentro do trilho, abraçando o mapa) e os **pinos do mapa**
      (31/08, duas escalas: no mapa largo — tela cheia ou abaixo de 1180 — eles
      crescem, porque 22px desenhados para a coluna de 400 somem numa janela de
      1900). 📋 falta a **ficha**, o **diálogo de despacho** e **"Já tem
      técnico"**. A fila detalhada e as pendências de copy que são decisão do
      Pedro estão em [`active-work.md`](active-work.md).

- ✅ **Migrations 077 e 078 aplicadas em produção** (26/08/2026). A 078
  (`resposta_tratada_em`/`resposta_tratada_por`) era pré-requisito do painel
  novo de orçamentos: sem ela, o `SELECT` da lista derruba a aba inteira.
  Rodaram **antes** do deploy do código, que é a lição da Fase 7E no
  [`../CLAUDE.md`](../CLAUDE.md).

- **Fase 12 — Equipamentos e bancada da oficina** 🟡 — 12A entregue em
  2026-08-17 na branch `feature/equipamentos-qr`. Fluxo e pegadinhas em
  [`../docs/modulos/equipamentos.md`](../docs/modulos/equipamentos.md).
  - ✅ **12A (identidade)**: migration 070, router `/equipamentos`, folha A4 de
    etiquetas QR, ficha `/e/:codigo` e seção Equipamentos no admin. Responde
    "de quem é essa bomba e o que ela tem", que era a dor original.
  - ✅ **Migration 070 aplicada em teste e em produção** (2026-08-17,
    `--prod`). Lembrete: em dev o `migrate.js` vai pro banco de teste por
    padrão — produção exige a flag `--prod` (ver `src/db-url.js`).
  - 📋 **`PUBLIC_BASE_URL` nas envs do Railway** — sem ela o gerador de
    etiquetas recusa imprimir (deriva a URL do request e barra host local).
    É pré-requisito pra primeira folha real sair da impressora.
  - ✅ **Formato Pimaco A4263 / Avery L7163** (99 × 38,1 mm, 14 por folha) —
    2026-09-08. É o papel que a operação comprou; a folha baixa exigiu medidas
    próprias por formato (a arte da A4260 não cabe em 38,1 mm de altura). Grade
    conferida contra a tabela oficial da Pimaco, arte recuada do corte e
    calibração `&dx=`/`&dy=` para o registro da impressora.
  - ✅ **Desfazer cadastro da etiqueta** — 2026-09-10. Cadastro feito na
    etiqueta errada (acontece: o vínculo é no corredor, com a bomba na mão)
    queimava o código para sempre, porque o DELETE dá baixa em vez de liberar.
    Rota `POST /equipamentos/:id/desfazer-cadastro` (**masterAdminOnly**) e card
    "Reaproveitar etiqueta" no admin. Só desfaz o vínculo inicial; com histórico
    de verdade recusa e diz o que impede.
  - ✅ **Ficha `/e/:codigo` migrada para o Chapa** — 2026-09-08. Era a última
    tela interna fora do sistema (seguia o cartão da tela de assinatura de
    contrato). A tela abre como a etiqueta escaneada; o DESIGN.md passou a
    contar sete superfícies e oito folhas de tokens. 📋 O cartão da **tela de
    assinatura** continua fora — dívida conhecida, não desenho.
  - ✅ **Formato `grande` (130 × 80 mm, 3 por folha)** — 2026-09-08. Papel
    comum pra recortar e plastificar, com QR de 45 mm, para quando o código
    precisa ser lido de longe ou não há folha adesiva à mão. Ocupou o lugar do
    `pimaco6180` no seletor (a A4260 não é papel que a operação use).
  - ✅ **Papel comum virou quadrado (65 × 65 mm, 12 por folha)** — 2026-09-08.
    Só faixa da marca e QR de 44 mm; saiu o código humano escrito ao lado, que
    comia metade da largura. É a folha que se recorta à tesoura, e ali o plano
    B do QR sujo é reimprimir, não digitar. `grande` e `pimacoA4263` seguem
    com o código.
  - 📋 **Confirmar o alinhamento numa folha adesiva real** — a grade está
    conforme o fabricante, mas o desvio residual é da impressora e só aparece
    imprimindo. Falta a passada do Pedro com a folha na mão.
  - ✅ **12B (orçamento da bancada)** — 2026-08-18, migration 071. Botão
    "Solicitar orçamento" na ficha cria `orcamentos` com `origem = 'bancada'` e
    as peças como linhas; aprovar ou recusar no painel move a bomba de volta
    (`em_conserto` / `oficina`). Verificado ponta a ponta no banco de teste.
    Migration 071 aplicada em teste e **produção** (18/08).
  - 📋 **12B-2 (painel da bancada)**: a lista por estado com **dias parados** —
    a tela que responde "o que está parado na oficina e por quê" sem escanear
    bomba por bomba. Hoje isso só se vê uma bomba de cada vez, pela ficha.
  - ✅ **12C (O.S. no circuito)** — 2026-08-18, migration 072.
    `ordens_servico.equipamento_id`, seletor no modal de O.S., propagação do
    vínculo para o orçamento e reflexo da aprovação na bancada.
    Migration 072 aplicada em teste e **produção** (18/08) — inclui o `UPDATE`
    que acertou `orcamentos.origem = 'os'` nos orçamentos nascidos de O.S.
    - ✅ **A outra metade, 31/08:** o seletor entrou também no **app do
      técnico** (seção "Bomba atendida"). Até então o campo existia só para
      quem não estava na casa de máquinas — a O.S. de campo nascia sempre sem
      vínculo. Sem backend novo. **Só chega ao técnico com APK novo.**

  - 📋 **12D (opcional, depois de 31/08)**: scanner dentro do app
    (`@capacitor-mlkit/barcode-scanning`) — o gesto natural na bancada, hoje
    substituído pelo seletor; inventário do parque instalado; alerta de
    garantia.

- **Envio da O.S. por e-mail ao cliente** ✅ — 2026-09-10, migration 086.
  O orçamento chegava ao cliente por e-mail desde agosto; a O.S. finalizada não
  tinha caminho nenhum. Botão ✉️ no modal da O.S. (só em O.S. finalizada), PDF
  sempre em anexo, lista de destinatários editável a partir de
  `condominios.email`. **Um modo só**, ao contrário do orçamento: não há tela
  de O.S. no painel do cliente para onde mandar quem recebe. A moldura do
  e-mail passou a ser compartilhada (`_molduraEstruturada`), então mexer na
  faixa ou no rodapé mexe nos dois e-mails de uma vez. Fluxo em
  [`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).
  - ✅ **Migration 086 aplicada em produção** — 2026-09-10, `--prod`, mas
    **depois do deploy do código, e isso derrubou o app do técnico**. O commit
    incluiu `enviado_em`/`enviado_para` no `SELECT` de `GET /ordens-servico/:id`
    — a rota que o app usa para abrir a O.S. — e sem as colunas o Postgres
    recusa a query inteira: o técnico em campo tomou "Erro ao buscar O.S." na
    hora de preencher. É a lição da Fase 7E no [`../CLAUDE.md`](../CLAUDE.md)
    acontecendo de novo, agora com a agravante de que o SELECT quebrado não era
    da funcionalidade nova, e sim de uma tela que já funcionava.
  - ✅ **Envio em lote + estado do envio na tela** — 2026-09-10, sem migration.
    Seleção com caixa na tabela e **um e-mail por O.S., cada um para o e-mail
    do seu próprio condomínio**; coluna E-mail com três estados, aba e KPI
    "A enviar". Foi o que o Pedro pediu depois de usar a primeira versão: a
    tela não dizia o que já tinha saído, e mandar era um clique por vez.
  - ✅ **O chamado avulso que já tinha orçamento** — 2026-09-10, sem migration.
    O diálogo de novo chamado do operador avisa quando o prédio tem serviço
    aprovado esperando, e deixa vincular ali mesmo. De quebra corrigiu o aviso
    do admin, que perdia o orçamento cujo chamado tinha sido **cancelado**.

- **Fase 13 — Ativos Técnicos (VRP, piscina e além)** 📋 — plano recebido de
  fora em 2026-09-01: o chefe do Pedro mandou o `Prompt_Mestre` (28 seções, em
  `.txt` e `.docx` — mesmo conteúdo), o resumo com mapa visual e, horas depois,
  o **`orientacao_inventario_tags_qrcode_general_v3`**, que respondeu duas
  perguntas, encolheu uma fase e **contradiz o primeiro no padrão de TAG**.
  Análise completa, censo de produção e o **placar das 11 perguntas** estão em
  [`active-work.md`](active-work.md). ⚠️ Os três originais vivem em
  `Downloads/` e **não estão versionados**.
  - 🔑 **A Fase 12 tem zero linhas em produção** (censo de 01/09): nenhuma
    etiqueta impressa, nenhum equipamento cadastrado, nenhuma movimentação.
    **Não existe retrofit** — o cadastro pode ser remodelado com liberdade, e
    é o que torna esta fase barata agora e cara depois.
  - 🔑 **O inventário nasce no comercial** (v3 §2): o levantamento do lead já
    dá condomínio, sistemas e quantidade aproximada — o bastante para criar o
    **pré-inventário**, gerar TAGs e preparar QRs. O técnico escaneia em campo
    e completa. O piloto deixa de ser "65 cadastros manuais" e vira "65
    esqueletos preenchidos estação por estação".
  - 📋 **A (fundação, `migration 081`)**: `tag`, `sistema`, `agrupador_id`,
    **`ativo_pai_id`**, `funcao`, `condicao`, **`no_escopo`**,
    `especificacoes JSONB` e `substituiu_id`/`substituido_por_id` em
    `equipamentos`; tabela `ativo_agrupadores` (estação · conjunto · casa de
    bombas · shaft); `condominios.codigo_curto` para compor a TAG. Tipos novos:
    `vrp`, `alv`, `vcb`, `filtro`, `vaso_expansao`.
    ⚠️ `condicao` é coluna **nova**, não substitui `status` — são eixos
    diferentes (papel do equipamento × onde ele está), e misturar quebra a
    bancada.
    ⚠️ **`ativo_pai_id` não é opcional** (mudança do v3): o **conjunto
    motobomba** — bomba + motor + retenção + válvula de pé + registros — é como
    o inventário de bomba nasce, não um refinamento futuro. Era a §19
    ("preparar a arquitetura, não obrigar o uso") no primeiro documento.
  - 📋 **B (medições e pré-inventário, `migration 082`)**: `ativo_medicoes` com
    `momento` (antes/depois) e **`fonte`** (levantamento × encontrado em campo
    × placa × projeto). É o que falta para VRP existir de verdade — hoje
    pressão vira texto em observações. ⚠️ **O valor do levantamento não é
    sobrescrito pelo de campo**: os dois coexistem e a divergência é o dado
    (v3 §2).
  - 📋 **C (tipos e checklist por definição)**: `OS_TIPOS`/`OS_EQUIPAMENTOS`
    saem das listas fixas de `app/public/app.js` e viram definição por tipo no
    backend. ⚠️ **Janela curta**: só 1 O.S. finalizada existe; depois é
    retrabalho em documento assinado.
  - 📋 **D (contrato ↔ sistema, `migration 083`)** — **encolheu com o v3**: a
    cobertura é **por sistema**, não equipamento a equipamento (§1), então
    `contrato_sistemas` + `no_escopo` no ativo, em vez da `contrato_ativos`
    datada. **Ainda depende da pergunta 3**: se a cobertura muda no meio da
    vigência, as datas voltam.
  - 📋 **E (planos por tipo de ativo)**: `planos_manutencao` ganha `tipo_ativo`
    e `ativo_id`. Os 72 planos existentes estão **todos desligados** desde
    04/08, então não há nada rodando para quebrar. Inclui o **filtro de
    piscina**, cuja troca de meio filtrante tem periodicidade própria.
  - 📋 **F (dashboard + relatório mensal)** e **G (triagem de reclamação de
    pressão)** — depois do campo.
  - ❌ **QR sequencial (`/ativos/{id}`) não entra**: a ficha revela endereço de
    cliente e URL adivinhável expõe o parque inteiro. TAG legível e `codigo`
    aleatório **convivem** — um é para ler, o outro para escanear.
    ⚠️ **O v3 pede dois níveis de acesso pelo mesmo QR** (consulta sem login ×
    colaborador autenticado). Dá para fazer, mas exige decidir o que o nível
    aberto mostra: com nome e endereço do condomínio, o código aleatório deixa
    de proteger o parque.
  - ⚠️ **Contradição de TAG entre os documentos:** o doc 1 pede
    `VNT-BMB-001` (cliente + tipo), o v3 desenha `REC-01` / `PIS-FIL-01`
    (função, sem cliente) — e sem o cliente a TAG repete nos 87 prédios, contra
    a regra de unicidade do próprio doc 1. **Sugestão na mesa: `VNT-REC-01`.**
  - ❌ **Renomear a tabela para `ativos`** — zero linhas no banco, mas caro no
    código. "Ativos Técnicos" é o nome na tela; no banco segue `equipamentos`.
  - ⚠️ **Pré-requisito herdado da 12A**: `PUBLIC_BASE_URL` nas envs do Railway.
    Sem ela nenhuma etiqueta sai da impressora, e é o que trava o piloto.

- **Landing pública** 🟡 — redesenhada em 2026-08-11 na branch
  `feature/landing-publica` (direção "Chapa"; a primeira versão, em formato de
  demonstrativo de despesas, foi rejeitada). Em 2026-08-13 a linha do tempo da
  madrugada foi trocada por uma chamada única de 24 h e toda a copy passou para
  primeira pessoa do plural. Fluxo e pegadinhas em
  [`../docs/modulos/landing-publica.md`](../docs/modulos/landing-publica.md).
  Pendente antes do merge:
  - **Preço / termos da assinatura** — Pedro definiu "assinatura mensal, sem
    vagas limitadas", mas o **valor não existe**. A página fala em proposta caso
    a caso e **não cita número nenhum**. Não inventar.
  - **Texto de LGPD** sob o botão de envio — escrito para descrever só o que
    `leads.routes.js` faz; falta o Pedro validar.
  - **"400+ avaliações cinco estrelas no Google"** continua não verificada e por
    isso está fora da página (ver `PRODUCT.md`).
  - `POST /leads` **não foi exercitado contra o backend real** nesta sessão —
    só a validação de campo vazio no front.
- **Painel do cliente** 🟡 — **v3 implementada em 14/08**, a partir da comp
  [`../docs/comps/painel-cliente-v3.html`](../docs/comps/painel-cliente-v3.html).
  A v1 (13/08) foi rejeitada por manter a casca do admin; a v3 removeu
  navegação, KPIs, abas, buscas e tabelas, e tudo que sobrou virou ficha.
  Fluxo e pegadinhas em
  [`../docs/modulos/painel-cliente.md`](../docs/modulos/painel-cliente.md);
  estratégia em `.impeccable/surfaces/public-cliente-html.md`.
  Pendente antes do merge:
  - **Abrir com backend real** (servidor de teste + conta de cliente demo). Até
    aqui só houve harness estático — 8 estados × 2 tamanhos, `fetch` dublado.
  - **Ver o cliente sem telemetria contratada com um cliente real** (sem
    reservatórios no banco). No harness o caminho renderiza.
  - **Decidir o âmbar no estado "atenção"**: ali a palavra que nomeia o
    problema, o número, o anel do tanque **e** o botão são todos âmbar — quatro
    regiões, contra a regra de "uma vez por tela". Veio assim da comp aprovada;
    não mexi sozinho.
  - 📋 **`ja_avaliado` no `SELECT` de `GET /cliente/chamados`** — uma linha
    (`(ch.avaliacao_nota IS NOT NULL) AS ja_avaliado`) elimina as requisições
    de detalhe que hoje existem só para saber se o convite a avaliar aparece na
    história. Aditivo, sem rota nova, sem tocar no `sw.js`.
  - 📋 **`alertas_recentes` em `/cliente/status`** — alertas resolvidos dos
    últimos 30 dias, para a história parar de mostrar alerta que abre e nunca
    fecha. Aditivo: sem rota nova, sem tocar no `sw.js`. Aguarda o Pedro
    liberar mexer no backend.
  - 📋 **O prédio em corte** ([`../docs/comps/predio-em-corte.html`](../docs/comps/predio-em-corte.html))
    continua como exploração, não como decisão: exige campo novo de posição do
    reservatório no banco.
- **Gateway Meta WhatsApp** — código pronto, pendente configuração externa
  (ver [`active-work.md`](active-work.md)).
- **Bot do WhatsApp — revisão de 03/12/2026** 🟡 — 1ª rodada no ar
  (`c05ebb1`: escalação, repetida, central, export); 2ª rodada no ar, migration
  118 (vínculo confirmado pela equipe, envio conferido + status da Meta, fila e
  mensagens juntas, aviso de escalação, áudio/foto). 📋 Próximo: responder por
  modelo quando a janela de 24h fechou (precisa de modelo genérico aprovado);
  transcrever áudio.
- **Fase 10 (treinar IA)** 🟡 — 10A feito; 10B-E aguardam ~500+ conversas
  curadas.
- **7G — Push notifications nativas** 📋 — **destravada**: não depende da 7J
  (ver seção própria abaixo). Pedido do usuário em 2026-07-28.
- **7J — Publicação Play Store** 🟡 — **prazo firme: 31/08/2026** (target API 36
  obrigatório para apps novos e atualizações; extensão possível até 01/11/2026).
  - ✅ Upgrade Capacitor 6 → 8 feito em 2026-07-28 (`targetSdk 36`, AGP 8.13.0,
    Gradle 8.14.3) — ver [`../docs/changelog.md`](../docs/changelog.md).
  - 📋 Pendente: teste do GPS background em aparelho real; keystore de release +
    `signingConfig`; `versionCode`/`versionName` reais (hoje `1` / `"1.0"`);
    build `bundleRelease` (.aab); política de privacidade; e o **formulário de
    declaração de permissão de localização em background da Play Store**, que
    exige vídeo demonstrativo e passa por revisão manual.

- ✅ **App do técnico no Chapa** — as quatro etapas entraram em 01/09/2026
  (`app/public/tecnico.css`). ⚠️ A lição que custou uma refação: **a placa é
  CLARA** (`--chapa` sobre o campo marinho, como o `.orc-item` do painel do
  cliente), não escura sobre escura. E ao recompor tela, **remova os blocos
  superados do `app.css`** em vez de sobrescrever. Ver
  [`../docs/modulos/app-mobile.md`](../docs/modulos/app-mobile.md).
  - 📋 **Nunca foi visto logado** — tudo conferido em `?demo=tecnico` e no
    banco de teste; o app com dado real de produção não foi aberto.
  - 📋 **Emojis restantes** no `home` (placeholder de admin/cliente) e nas telas
    `cliente-*`: saem junto com a remoção delas.

- **O.S. offline — etapas 3 a 5** 🟡 — ✅ **etapa 1** (01/09): os campos do
  formulário sobrevivem à falta de sinal. ✅ **etapa 2** (01/09): fotos e
  assinatura vão para o **IndexedDB**, e a foto tirada sem sinal aparece na tela
  marcada como "na fila" e sobe sozinha quando a rede volta. 📋 Faltam:
  - ✅ **3 — finalizar offline** (01/09, **migration 081**). O app manda
    `finalizada_em`; o backend usa esse instante na O.S. **e no chamado**
    (`fechado_em`, `tempo_resolucao_seg`), com sanidade que cai para `NOW()` sem
    recusar o envio. `sincronizada_em` guarda quando chegou.
    - ✅ **Migration 081 aplicada em teste e em PRODUÇÃO** (01/09/2026, rodada
      pelo Pedro **antes** do deploy do código — a ordem que a Fase 7E ensinou:
      o código escreve em `sincronizada_em`, e o backend subindo antes da coluna
      quebraria toda finalização, não só as offline).
  - ✅ **4 — abrir sem sinal** (01/09). Lista, detalhe, O.S. e equipamentos saem
    do cache do IndexedDB, pré-carregado enquanto há rede. ⚠️ **NÃO cobre
    começar um atendimento novo**: a O.S. nasce de um `POST`, e todo o resto
    depende do id que ele devolve. O técnico precisa tocar em "Iniciar
    atendimento" ainda com sinal; dali para baixo tudo funciona.
  - **5 — a O.S. fechada do outro lado enquanto o técnico estava offline.**
    ⚠️ **Este é o buraco que as outras etapas NÃO cobrem**, levantado pelo Pedro
    em 01/09 ("vamos continuar perdendo assinatura e foto?"). Se um admin
    finalizar ou fechar a O.S. enquanto o técnico está sem sinal, a fila dele
    chega e **não tem onde pousar**: o backend recusa edição e envio de foto em
    O.S. finalizada. Hoje isso viraria uma foto descartada com um alerta. Precisa
    de caminho definido — ou o backend aceita sincronização atrasada, ou o app
    mostra "isto não conseguiu subir" com o conteúdo à mão. É a diferença entre
    "não perde" e "não perde nunca".
  - ⚠️ **Limite que nenhuma etapa remove:** se o app for desinstalado ou o
    armazenamento limpo, o rascunho vai junto. É local, não é backup.

- **Apagar as telas de cliente do app** 📋 — o Pedro confirmou em 01/09/2026 que
  `cliente-*` não existe em uso e autorizou remover ("se quiser ignorar ou
  apagar fique à vontade"). São ~7 telas de markup + CSS + JS
  (`cliente-home`, `cliente-telemetria`, `cliente-chamados`,
  `cliente-chamado-detalhe`, `cliente-novo-chamado`, `cliente-suporte`,
  `cliente-conta`). **Deliberadamente não misturado com o redesenho**: diff
  grande de exclusão junto de recomposição vira commit impossível de revisar.

- **O login do app não tem o caminho do síndico** 📋 — em 01/09/2026 as telas de
  entrada do app foram portadas para o Chapa, mas **só o visual**: o app segue
  pedindo e-mail + senha juntos no `POST /auth/login` e **não chama
  `/auth/codigo` em lugar nenhum**. Quem não tem senha — o síndico, cujo método
  o `/auth/metodo` responde como `codigo` — **não entra pelo app**, apesar de o
  `abrirTelaCliente()` já existir lá dentro. Hoje isso não atinge ninguém
  (produção não tem usuário `cliente`: 1 admin, 2 gerentes, 1 operador, 4
  técnicos, todos com senha), e o Pedro escolheu o visual com essa informação
  na mesa. **Abre no dia em que o primeiro síndico for cadastrado.** Fechar =
  portar o fluxo identifier-first (`/auth/metodo` + `/auth/codigo`), sem
  backend novo — a tela de OTP do app já funciona. Ver
  [`../docs/modulos/app-mobile.md`](../docs/modulos/app-mobile.md).

- **Dois assets do app com caminho absoluto** 📋 — `/app/manifest.json` e
  `/static/favicon.png?v=3` no `<head>` do `app/public/index.html` dão **404 no
  APK empacotado** (a origem lá é `https://localhost`, não o Express). Anterior
  a 01/09; `href` relativo resolveria nos dois casos, porque de `/app/index.html`
  o relativo cai no mesmo lugar.

- **Onboarding de permissão de localização em background** 📋 — em 2026-08-04 o
  app passou a **avisar** quando a permissão é só "ao usar o app" (chip "Sem
  permissão" + texto com o caminho). Falta a outra metade: detectar na abertura
  e oferecer um atalho para as Configurações do sistema
  (`ACTION_APPLICATION_DETAILS_SETTINGS`, como já é feito em
  `requestBatteryExemption`). Sem isso cada técnico precisa ser instruído na
  mão — hoje só o técnico de teste (id 9) tem a permissão correta. Encosta no
  formulário de declaração da Play Store da 7J.

- **Varredura de responsividade do admin em telas pequenas** 🟡 — em 2026-08-05
  foi corrigido o **recorte de controles** em toolbars (`.cardHead`,
  `.wa-tabs`, `.mp-tabs`), que escondia botões e filtros entre ~1280px e
  1536px em 6 abas. A varredura automatizada (harness estático + Puppeteer,
  ver [`../docs/changelog.md`](../docs/changelog.md)) cobriu **overflow
  horizontal**; ficou de fora o que ela não mede:
  - **Altura** — tabelas e modais longos em 768px de viewport.
  - **Painel do cliente** (`public/cliente.css`) — a varredura só rodou no
    admin, e o redesenho do painel do cliente mira justamente o navegador.
  - Faixa estreita entre ~1100px e ~1223px, onde a toolbar de telemetria
    ainda usa 3 linhas (nada some, só fica mais alta).

- **Orçamento respondido pelo cliente** 🟢 — a tela está em produção
  (`/cliente/painel/orcamentos`) e virou o caminho padrão:
  1. ✅ **migration 074 aplicada em produção** em 24/08/2026;
  2. ✅ **convite religado** em 25/08/2026 — agora é padrão, e
     `ORCAMENTO_LINK_PAINEL=0` é que desliga;
  3. ✅ **e-mail com link não leva mais o PDF anexado** (25/08/2026).
  4. ✅ **os dois modos de envio ganharam templates separados** (27/08/2026)
     — `carta` saía embrulhada na moldura do estruturado; agora é só o
     texto do operador e a assinatura dele.

  Falta percorrer a tela logado com calma — aprovar, recusar (exige comentário)
  e o retorno do `next=` do login — e ver o primeiro envio real chegar.

  Fica de fora por escopo: **pessoa física não responde por aqui** — quem não
  tem condomínio não tem login. Ainda sem aviso ao escritório quando a resposta
  entra (hoje só aparece no admin quem for olhar).
- **Padronização visual dos modais do admin** 🟡 — o modal de orçamento é a
  referência e o padrão está se espalhando um modal por vez.
  - ✅ 2026-08-05: camada compartilhada (`.modalBox` com fio no topo,
    `.is-perigo`, `.modal-sec-title`, `.modalFoot-danger`, `.modal-2col`,
    `.is-sobreposto`) + 8 cascas inline convertidas. Restam 0 cascas inline.
  - ✅ 2026-08-06: **Editar condomínio** reestruturado; nasceu daí a casca
    `.modalBox.is-split` / `.modal-split` / `.modal-rail` — janela de altura
    fixa com trilho, generalizada a partir do `#avModal`.
  - 📋 **Próximos candidatos ao trilho** (muito campo + algo que precisa ficar
    à vista): **Contrato** (`#ctrOverlay`, 1000px, o painel de assinatura rola
    junto), **O.S.** (`#osModalOverlay`) e **Editar reservatório**
    (`#editResOverlay`, onde a device key e o "Nova chave" competem com 7
    campos de calibração).
  - 📋 Falta rodar os modais reestruturados **contra o backend real** — tudo
    até aqui foi verificado em harness estático (markup real + CSS real, sem
    Leaflet e sem dados do banco).

- **SLA de chegada nunca saiu do papel** 📋 — a Migration 028 criou
  `sla_definicoes.sla_chegada_min` (P1=180min, P2/P3=1440/4320, P4=NULL) e as
  colunas `tecnico_a_caminho_em`/`tecnico_chegou_em`, mas nada consome: a tela
  Configurações › SLA só edita TTFR/TTR (o PATCH manda só os dois) e nenhuma
  query calcula estouro de chegada. Enquanto isso
  [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md) afirma
  que "SLA mede chegada do técnico, não resolução" — hoje o código mede o
  contrário. Achado em 2026-08-06, ao corrigir o TTFR de atribuição.

- **Recalibrar o reservatório de teste (`Res_Gen_Sup`)** 📋 — a escala satura:
  `adc_zero=603` + `adc_por_metro=462` × `altura_total_m=0.50` faz **ADC 834 já
  ser 100%**, e 25 de 76 amostras cruas do Serial Monitor passam disso (máx.
  850 ≈ 107%), achatadas pelo `Math.min` de `calcularNivelPct`. Em 48h foram 75
  leituras acima do topo, até 35 counts (~7,6 cm de coluna d'água). O método de
  calibração usado está correto (sonda fora d'água para o zero,
  `(cheio − vazio) / 0,50` para a inclinação) — o ponto "cheio" é que foi
  capturado com a caixa abaixo do máximo de operação. Efeito: escala ~13%
  comprimida, o sistema alerta aos ~17% reais em vez de 20% (conservador, não
  perigoso). Correção: refazer o ponto "cheio" com a caixa no máximo e tirar
  cada ponto como **média de ~10 leituras** (uma leitura isolada carrega ±3,9
  counts de ruído = ±1,7% de nível). Achado em 2026-08-06.
  - ❌ **Não é** ruído de amostragem do firmware: a série crua dá autocorrelação
    -0,127 (ruído branco) e tem amostras consecutivas idênticas — não há
    aliasing, o `delay(20)` do `lerSonda()` está adequado.
  - ⚠️ **Armadilha:** não medir ruído pela tabela `leituras`. O write-threshold
    só grava o que saltou ≥5%, o que inflou a estimativa de ±1,7% para ±6,9% e
    fabricou uma falsa "alternância sistemática" (autocorrelação -0,434).

- ✅ **O PWA parou de mostrar a tela de login para quem já entrou**
  (01/09/2026). O `login.js` confere sessão (token + `exp` + `role`) no
  carregamento e salta para o painel; as guardas `?motivo=` e `exp` existem
  contra loop login↔painel. Ver
  [`../docs/modulos/autenticacao.md`](../docs/modulos/autenticacao.md).
  - 📋 **Reinstalar o PWA nos aparelhos que já têm o ícone** — o `start_url` é
    lido uma vez, na instalação, e o ícone criado antes de 31/08/2026 aponta
    para `/login`. Com o conserto ele só atravessa a tela; reinstalar economiza
    o salto. No iOS o `start_url` é sempre ignorado, então lá o redirect é a
    única solução.
  - 📋 **Ninguém encerra sessão de verdade** — apagar o token no navegador não
    invalida o JWT do outro lado (7 dias, sem revogação). Vale desde sempre, não
    é regressão desta mudança, mas continua sendo o buraco real de segurança de
    sessão.

## Descartado (decisões conscientes)

- **9A — Tabela agregada horária** ❌ — write-threshold já reduz volume o
  suficiente; agregação on-the-fly por bucket atende.
- **9B — Tabela agregada diária** ❌ — mesmo motivo.
- **9D — Adaptar queries para tabelas agregadas** ❌ — sem as tabelas, sem
  necessidade.
- **WebSocket no WhatsApp** ⏸️/❌ — polling de 5s suficiente para o volume atual.
- **leaflet.markercluster** — adiado até o nº de condomínios justificar.

## Backlog de schema (já resolvido)

- Sistema de orçamentos **unificado** (Migration 030 — eliminou os dois sistemas
  paralelos A e B).
- FK bidirecional `chamados ↔ ordens_servico` redundante removida (Migration 034).
- `mensagens_whatsapp.ia_urgencia` migrado para p1-p4 (Migration 031).
- Tabelas `planos_manutencao` (032), `historico_chamados` (033), `contratos`
  (035) criadas.
- Encaminhamento de orçamento via IA (036), contexto cliente B2B vs PF (037),
  pré-cadastro de contatos WhatsApp (037).
- State machine de conversa (042), anti-loop (041), canal (043).
- Orçamento avulso de serviço — limpeza de reservatório de água potável,
  dedetização, ou combo dos dois (Migration 060, `orcamentos.tipo`),
  mesma tabela/timbrado do orçamento de peças mas PDF descritivo por
  cláusulas (Objeto/Escopo/Garantia) com valores separados no final.
- Valor unitário opcional em item de orçamento de peças + total manual
  (Migration 062, `orcamento_linhas.valor_unitario` nullable) — item sem
  preço lançado some da coluna de valor no PDF em vez de "R$ 0,00";
  `orcamentos.valor` vira override manual do total quando a soma automática
  não reflete o total real.

- FKs de autoria → `usuarios` sem `ON DELETE` (023, 026, 030, 032, 035)
  convertidas para `ON DELETE SET NULL` (Migration 073) — eram o que impedia
  remover qualquer usuário que já tivesse criado ou aprovado algo.

## Push notifications no app (Fase 7G) — planejado 📋

**Contexto:** pedido do usuário em 2026-07-28 — o técnico não fica sabendo de
chamado novo. Hoje o app **não tem notificação nenhuma**: o único mecanismo é o
polling de 30s em `app/public/app.js` (`TC.polling`), que só roda **enquanto a
tela de chamados está aberta**. Celular no bolso = técnico não sabe de nada.

**Correção de premissa:** esta fase estava marcada como "⏸️ depende da 7J
(publicação nas lojas)". **Não depende** — FCM funciona em APK instalado na mão,
sem loja. A dependência era falsa e travava a fase à toa.

**Decisão de abordagem:** push real via **FCM**, não notificação local disparada
pelo polling. O porquê está em [`decisions.md`](decisions.md#app-mobile).

**Escopo no código:**
- Plugin `@capacitor/push-notifications`; registro do token do aparelho no login
  e limpeza no logout.
- Migration nova: tabela de tokens por técnico (um técnico pode ter mais de um
  aparelho; token do FCM rotaciona, então precisa de upsert + expurgo dos
  inválidos devolvidos pelo envio).
- Serviço de envio no backend, disparado quando um chamado **ganha
  `tecnico_id`**. São **três** caminhos, todos precisam do gatilho:
  1. atribuição manual (`PATCH /chamados/:id`);
  2. chamado automático de telemetria (`abrirChamadoAuto` em
     `src/services/chamados.service.js`);
  3. preventiva de plano (`executarPlano` em `src/jobs/planos-manutencao.job.js`,
     quando a zona resolve um responsável).
- Permissão `POST_NOTIFICATIONS` em runtime — obrigatória desde o Android 13 e
  inescapável agora que o app targeta API 36.

**Pré-requisitos externos (fora do código):**
1. Projeto no Firebase + `google-services.json` em `app/android/app/`.
2. Credencial de servidor do FCM nas envs do Railway.

Facilitador já pronto: `app/android/app/build.gradle` aplica o plugin
`com.google.gms.google-services` **se** o `google-services.json` existir — o
bloco está lá desde o início, nunca foi usado.

**Ordem sugerida:** fechar a 7J primeiro (o app precisa estar publicável e com o
GPS validado); push é feature nova e não deve competir com o prazo de 31/08.

## Nota fiscal pelo Omie — NFS-e ✅ (código) · DANFE ✅ (código)

O "como" está em [nota-fiscal.md](../docs/modulos/nota-fiscal.md); aqui fica a
direção.

**Decidido em 17/11/2026: emitir pelo Omie, não por gateway.** A General já
emitia NFS-e e DANFE à mão no Omie, com prefeitura, certificado A1 e cadastros
configurados lá. A integração automatiza isso sem custo por nota, a nota cai
no financeiro que o contador já olha, e CBS/IBS ficam por conta do Omie.
Gateways (Focus NFe, eNotas, NFe.io) foram descartados por isso. A calculadora
aberta da Receita (11/2026) também é dispensável: o Omie já calcula na OS.
Addon "APIs Omie" contratado no mesmo dia (R$ 49,90/mês).

**Regra (Pedro, 17/11/2026): uma nota por orçamento.** Só serviço gera NFS-e.
Qualquer peça gera **só DANFE**, com o valor do serviço **embutido nas peças**
por rateio proporcional, com prévia antes.

| Etapa | O quê | Estado |
|---|---|---|
| 1 | `omie.service.js` + migration 090 (natureza da linha, colunas `nota_*`, cache do cliente) | ✅ código · ✅ 090 em prod (20/11/2026) |
| 2 | NFS-e do orçamento só de serviço: modal com confirmação peça/serviço, prévia, OS no molde, `FaturarOS`, Atualizar | ✅ código · ⏳ primeira nota real |
| 3 | DANFE: seletor de produto do Omie por peça (catálogo local de 1.318, sugestão + busca + memória), rateio do serviço nas peças, pedido no molde, `IncluirPedido` + `FaturarPedidoVenda`, leitura da NF-e. Migration 091 | ✅ código (18/11/2026) · ✅ 091 em prod (20/11/2026) · ⏳ primeira DANFE real |
| 3b | Modal de emissão vira conferência + faturamento: peça/serviço e produto saem do modal (são do editor do orçamento), "Antes de emitir" com atalhos | ✅ no ar (23/11/2026, `270de06`) |
| 3c | A nota vira página própria (`#/orcamentos/<id>/nota`): rascunho salvo (migration 104), impostos pelo `SimularImpostos`, espelho, histórico, boletos | ✅ no ar (23/11/2026) · ✅ 104 em prod · ⏳ primeira nota real |
| 3d | Serviço da NFS-e escolhido na nota: conserto 14.01, limpeza de caixa d'água 7.10 (071002), dedetização 7.13 (071301), ISS retido; limpeza/dedetização deixam de ser bloqueadas | ✅ código (16/12/2026, sem migration) · ⏳ contador confirmar o código · ⏳ primeira nota 7.10 |

**Para a etapa 2 ir ao ar, nesta ordem:**
1. Rodar a 090 em produção **antes** do push, porque a lista de orçamentos
   lê as colunas `nota_*`.
2. Push, que já é o deploy.
3. `OMIE_EMISSAO=1` no Railway e emitir a **primeira nota acompanhada**, num
   orçamento só de serviço que já seria faturado. Conferir no Omie se a OS
   saiu igual às feitas à mão e se o `FaturarOS` transmitiu a NFS-e. Se algo
   sair errado, cancelar no Omie, como já se faz hoje.

**Para a etapa 3 ir ao ar:** a 091 roda em produção **junto com a 090, antes
do push** (a nota lê `omie_produto_codigo`). Depois do deploy, abrir o modal
uma vez para o catálogo carregar (~1 min, em segundo plano). A primeira DANFE
também é acompanhada: um orçamento com peça que já seria faturado, conferindo
no Omie se o pedido saiu igual aos feitos à mão (cenário, CFOP, conta) e se a
NF-e foi autorizada.

**Parcelas** (18/11/2026): NFS-e e DANFE saem parceladas pelo texto do
orçamento, com o calendário das notas feitas à mão e vencimentos editáveis.
A primeira nota parcelada em produção confirma o código `999`.

**Banco e boleto** (23/11/2026, migration 101): ✅ no código. O modal escolhe
o banco (Bradesco ou Sicredi) e o vencimento também da parcela única, e o
sistema pede o boleto de cada parcela ao Omie quando a nota sai. A remessa do
Bradesco continua no Omie. ✅ 101 em produção (23/11/2026). ⏳ Falta: a
primeira nota com boleto acompanhada (conferir no Omie a conta, a data da
parcela única e o boleto de cada parcela).

**Depois, se pedirem:** venda para fora de SP (CFOP 6.xxx) e orçamentos de
limpeza/dedetização. Peça nova continua sendo cadastrada no Omie à mão (NCM é
com o contador).

**Fora, por ora:** orçamentos de limpeza de reservatório e dedetização usam
outro código de serviço (dedetização é 07.13) e estão bloqueados com
mensagem. Também fica para depois mandar a nota por e-mail junto com o
orçamento.

⚠️ **Lição do dia:** `FaturarOS` existe, mas mora em `/servicos/osp/`. Lendo
só a página `/servicos/os/`, o roadmap chegou a afirmar "não existe
`FaturarOS`, faturar = etapa 50". Antes de declarar que um método não existe
na API do Omie, procurar no endpoint irmão (`os` → `osp`,
`pedido` → `pedidovendafat`).

---

## Redesenho do admin — o condomínio como eixo e fundo claro ✅ (falta subir)

Aprovado pelo Pedro em 18/11/2026. Plano completo em
[`../docs/modulos/redesenho-admin.md`](../docs/modulos/redesenho-admin.md);
o "porquê" em [`decisions.md`](decisions.md).

| # | Fase | Status |
|---|---|---|
| 0 | Fechar `feature/nota-fiscal-omie` (ou partir da `main`) | ⏳ |
| 1 | Endereço por tela (hash), sem mudança visual | ✅ 18/11 (branch `feature/admin-condominio`, sem deploy) |
| 2 | Ficha do condomínio (abas: Resumo, Telemetria, Chamados, O.S., Orçamentos, Notas, Contrato e plano, Equipamentos, Contatos) | ✅ 18/11 (mesma branch) |
| 3 | Menu de 15 para 9 itens + tela Início (fila do que pede ação) + lista de notas | ✅ 18/11 (mesma branch) |
| 4 | Tema claro no painel (app mobile fica como está) + forma de sistema de gestão (sem chanfro, cartões, abas segmentadas) | ✅ 18/11 (mesma branch) |
| 5 | Retirar telas antigas (autorizado em 18/11): gaveta e modal antigo de KPIs; ficha com recorte do operador | ✅ 18/11 (mesma branch) |
| 6 | Molde da O.S. nas listas: O.S. (página própria), Chamados (painel ao lado), Orçamentos (uma tabela da carteira, sem agrupar por prédio) e Contratos | ✅ 18/11 (mesma branch), incluindo o orçamento como página própria (`#/orcamentos/<id>`) com linha do tempo; depois Preventivas ("Planos" saiu da tela), Equipamentos e Notas fiscais |
| 7 | Contrato e chamado como páginas próprias (`#/contratos/<id>`, `#/chamados/<id>`); a lista de Chamados mantém o painel | ✅ 19/11 (mesma branch) |
| 8 | Ronda de UX (19/11): cartões cortados em Painel/Telemetria/Mapa, Condomínios e Relatórios fora do molde, selos em caixa alta, faixa na borda, botão duplicado em Orçamentos, data da Preventivas, botão repetido em Equipamentos, espera da Agenda | ✅ 19/11 — itens 1, 2 e 4 a 9 feitos; o 3 (Relatórios) adiado: vai virar um dashboard, a planejar. Ver a seção "Ronda de UX" em [`redesenho-admin.md`](../docs/modulos/redesenho-admin.md) |
| 9 | Redesenho estrutural (19/11): maquete de todas as telas aprovada; **etapa 1 no código: casca nova + Hoje + Ctrl+K** | 🟡 etapa 1 (casca + Hoje) ✅ etapa 2 (Monitoramento) ✅ — refeita em quadros por prédio 03/12 (migration 119 em teste e produção), etapa 3 (Atendimento) ✅ e etapa 4 (Agenda, quadro de despacho com arrastar e soltar) ✅ e etapa 5 (Financeiro) ✅ 19/11 — migration 093 no teste, falta em produção; etapa 6 (molde de lista + O.S.) ✅ 20/11; etapa 7 (Orçamentos numa lista só, rotas paginadas) ✅ 20/11; etapa 8 (Condomínios no molde + página do prédio em 3 colunas, com nota livre, aviso aos síndicos e tira dos 12 meses — migration 095) ✅ 20/11; etapa 9 (Preventivas no molde) ✅ 20/11; etapa 10 (Equipamentos no molde) ✅ 20/11; etapa 11 (Colaboradores no molde) ✅ 20/11; etapa 12 (Configurações com o menu à esquerda) ✅ 20/11 — todas as telas no código; limpeza dos blocos antigos escondidos das seis telas do molde ✅ 20/11; Relatórios virou dashboard ✅ 20/11 (mês contra o anterior, quatro áreas, sem exportar: [relatorios-dashboard.md](../docs/modulos/relatorios-dashboard.md)); falta o teste com o operador. Ver [`redesenho-admin.md`](../docs/modulos/redesenho-admin.md) |
| 10 | Padronização (26/11): um voltar só nas seis páginas de registro (`.pg-voltar`, diz para onde leva, origem no `history.state`); CSS das páginas de chamado e contrato e da lista de Notas, apagado por engano em 20/11, de volta | ✅ 26/11 (main, sem push). Ver a seção "O voltar das páginas de registro" em [`redesenho-admin.md`](../docs/modulos/redesenho-admin.md#o-voltar-das-páginas-de-registro-26112026) |
| 11 | Orçamento e nota com estrutura nova (26/11): item numa linha, salvar sozinho, ação da vez no topo; a nota no meio com "Para emitir" | ✅ 26/11 (main, sem push), maquete `/dev/_documentos-preview.html` aprovada. Ver [`redesenho-admin.md`](../docs/modulos/redesenho-admin.md#orçamento-e-nota-a-estrutura-nova-26112026) |
| 12 | Orçamento: hierarquia (27/11) — três níveis de leitura, aviso de envio sem e-mail abaixo do total | ✅ 27/11 (no ar). Ver a seção "Orçamento: hierarquia" em [`redesenho-admin.md`](../docs/modulos/redesenho-admin.md#orçamento-hierarquia-27112026) |

---

## Orçamento no padrão dos sistemas profissionais (23/11/2026)

Comparação com Omie, Bling, Conta Azul, Jobber, ServiceTitan e Housecall Pro.
Fluxo em [orcamento-documento.md](../docs/modulos/orcamento-documento.md).

| # | Item | Estado |
|---|---|---|
| 6 | Fotos no orçamento (PDF e painel do cliente) | ✅ no ar 24/11 (105 em prod) |
| 7 | Desconto em % ou R$ visível ao cliente | ✅ no ar 24/11 (105 em prod) |
| 8 | Orçamento enviado como documento; Editar abre o formulário | ✅ no ar 24/11 |
| 1 | Editar o aprovado exige nova aprovação do cliente | 📋 |
| 2 | Situação por ação (registrar aprovação por telefone) em vez de seletor | 📋 |
| 3 | Link de aprovação sem login (administradora, zelador) | 📋 |
| 4 | Saber quando o cliente abriu o orçamento | 📋 |
| 5 | Opções conserto × troca (bom / melhor / ótimo) | 📋 |

## Extravasamento (24/11/2026)

Fluxo em [telemetria.md](../docs/modulos/telemetria.md#extravasamento).

| Etapa | O quê | Estado |
|---|---|---|
| 1 | Ladrão por reservatório + regra de tempo + bomba ligada no ladrão + alerta e chamado | ✅ no ar (106 em prod) · ⏳ cadastrar o ladrão nos reservatórios |
| 2 | Sensor no cano do ladrão (entrada nova no ESP32), para cisterna sem bomba | 📋 |

## Roteiro do técnico só com o mês atual (24/11/2026)

- [x] A antecedência do `/meu-roteiro` não passa do mês atual ✅ (código e teste)
- [ ] Escala de dezembro: o José Glebson não responde por nenhuma zona; sem
  escala, o roteiro dele fica vazio em 01/12

## O.S. do app sem perda de dado (26/11/2026)

- [x] Corrente aceita vírgula ✅ (código e teste)
- [x] Auto-save com um PATCH por vez, sem vazar entre O.S. ✅ (código e teste)
- [x] Conferência da assinatura salva antes de finalizar ✅ (código e teste)
- [x] APK com essas correções gerado (26/11) — substituído pelo 1.1 abaixo
- [ ] Depois de umas semanas com o APK novo, refazer a auditoria (correntes
  com valor, assinaturas fracas). Ver
  [app-mobile.md](../docs/modulos/app-mobile.md#preenchi-certo-e-gravou-só-uma-parte-26112026)

## App do técnico com estrutura nova — versão 1.1 (26/11/2026)

- [x] Maquete aprovada (`/dev/_maquete-app.html`) ✅
- [x] Abas Hoje · Mês · Histórico · Conta; chamado pelo problema; O.S. em
  quatro etapas ✅ (código e teste no banco de teste)
- [ ] Push (o backend novo vai junto; APK antigo ignora os campos novos)
- [ ] Gerar o APK 1.1 e instalar nos celulares
- [ ] Corrente por bomba e equipamentos do prédio dentro da O.S. — pede
  mudança no modelo de dado (`correntes`, `itens_verificados`)
- [ ] Escritório ver a versão do app de cada técnico (gravar no backend)
- Ver [app-mobile.md](../docs/modulos/app-mobile.md#a-estrutura-nova-do-app-26112026)

## Orçamentos solicitados na tela do operador (30/11/2026)

- [x] Aba Solicitados (Pedir orçamento + Para aprofundar) e o número na barra do Turno ✅
- [x] Admin: "Mandar ao operador para aprofundar" no pedido do técnico; resposta no painel e no trilho ✅
- [x] Migration 116 em teste ✅ · teste de rotas 21/21 ✅ · telas conferidas no navegador ✅
- [x] Migration 116 em produção (30/11/2026, antes do push; colunas e CHECK conferidos) ✅
- [x] No admin, "Pedido do operador" fora de Rascunhos + visão "Via operador" (09/12/2026, só front) ✅
- [x] Devolver ao operador o pedido dele pedindo mais informação (122) · teste 36/36 · telas conferidas ✅
- [x] Migration 122 em produção (09/12/2026, console SQL do Railway; colunas e índice conferidos) ✅
- [x] Push (30/11/2026, acbd3c0) ✅
- [ ] Depois de usar: o pedido do operador avisar o admin (hoje só aparece na lista como rascunho "via operador")
- Ver [painel-operador.md](../docs/modulos/painel-operador.md#solicitados-a-segunda-aba-de-orçamentos-30112026-migration-116)

## Devolver a O.S. ao técnico para corrigir (30/11/2026)

- [x] Devolver com motivo na ficha (admin novo e legado), "Corrigir a O.S." no
  app, envio travado enquanto aberta ✅ (teste no banco de teste)
- [x] Migration 115 em teste ✅
- [x] Migration 115 em produção (30/11/2026, antes do push) ✅
- [x] Push (30/11/2026) ✅
- [x] APK 1.2 com o "Corrigir a O.S." gerado (30/11/2026, versionCode 3) ✅
- [x] APK 1.3 gerado (30/11/2026, versionCode 4): leva também a 2ª tentativa do "Failed to fetch" ✅
- [ ] Instalar o APK 1.3 nos celulares (substitui o 1.2; até lá, `/app/` pela web)
- [ ] Depois de usar: decidir se a porta abre também fotos e resultado
- Ver [ordens-servico.md](../docs/modulos/ordens-servico.md#devolver-ao-técnico-para-corrigir-migration-115)

## Orçamento de limpeza com robô aspirador (26/11/2026)

- [x] Método da limpeza (Manual | Robô aspirador) no orçamento de limpeza e
  no combo com dedetização; cláusulas próprias no PDF ✅ (teste)
- [x] Migration 108 em produção (26/11/2026) e push ✅
- [ ] Conferir o texto das cláusulas com quem faz o serviço (robô limpa
  paredes? laudo leva fotos/vídeo?)
- Ver [ordens-servico.md](../docs/modulos/ordens-servico.md)

## Contrato do Omie ligado à preventiva (27/11/2026)

- [x] Qual preventiva cada contrato paga (automático pelo prédio, escolha à
  mão, "não é de preventiva") ✅ (teste)
- [x] Avisos no lote: nota em dobro, sem preventiva, escolher, sem prédio; e
  "Preventivas sem contrato no Omie" ✅ (teste)
- [x] "Baixar a lista do mês" no lote, no lugar da planilha "NF PREV" ✅ (teste)
- [x] O que a visita cobre (12 sistemas) no admin, no operador e no app ✅
  (teste; o app só com APK novo)
- [x] Migrations 109 e 110 em produção (27/11/2026) e push ✅
- [x] Escopo gravado em produção pelo script (27/11/2026): 72 preventivas;
  falta só a do Habitat Bradesco (contrato novo, sem nota ainda) ✅
- [x] Limpeza de 27/11/2026 em produção, com o Pedro: desativadas as
  preventivas 27 (Ilha Maui), 77 (Bradesco Alphabuilding, chamado #432
  cancelado) e 82 (Terra Nostra IV), cujos contratos acabaram; setores
  comercial e studios do Bem Moema ligados ao cadastro #7 (o #149 ficou sem
  uso); preventiva nº 91 criada para a Maison Residencial (#125). Lote de
  dezembro: nenhuma preventiva sem contrato, só o aviso JF × RPS ✅
- [x] Preventiva cobrada no mês e contrato suspenso depois (AMARAL FURLAN,
  2026/00005, 03/12/2026): sai da lista "sem contrato", vira aviso `suspenso`
  no contrato; a lista diz o motivo de cada linha ✅ (teste; sem commit)
- [ ] Ver no Omie por que o 2026/00005 está suspenso: reativar, ou desativar
  a preventiva nº 57 antes do lote de janeiro
- [x] ~~Segunda preventiva do Air Club e do Atua~~ — descartado pelo Pedro
  (27/11/2026): um prédio, uma visita, uma preventiva com o escopo de todos os
  contratos. Os dois já estão assim
- [x] For You Moema, Nex One Vila Nova e Edge com uma preventiva cada
  (27/11/2026, produção): ficaram a nº 3, a nº 9 e a nº 79; os contratos do
  outro setor foram ligados ao prédio delas; desativadas a nº 2, a nº 8 e a
  nº 80. 71 preventivas ativas
- [x] Chamado #429 (Edge The Choice, novembro, aberto e sem técnico) da
  preventiva nº 80, desativada: o Pedro decidiu deixar aberto (27/11/2026)
- [ ] No Omie (Pedro): encerrar o 2024/00099 (Bradesco JF), Iconyc ×2 e Praça
  144 ×2; conferir a NF 4425 de outubro
- [ ] Depois: checklist da O.S. do app por sistema
- Ver [omie-integracao.md](../docs/modulos/omie-integracao.md)

## Atendimento: o chamado na língua da fila (27/11/2026)

- [x] Maquete aprovada pelo Pedro (`/dev/_atendimento-preview.html`) ✅
- [x] Detalhe do chamado próprio do palco (`gbAtChDetalhe`), com as mesmas
  ações e ids de antes ✅ (teste)
- [x] Fila: sem a frase repetida, visões de consulta no "Mais", ícone de canal
  só quando informa, só o P1 preenchido ✅ (teste)
- [x] Histórico do chamado com nome no lugar de `#id` ✅ (teste)
- [ ] Commit e push (o Pedro decide); sem migration
- [x] Gravando no banco de teste: resolver, reabrir, cancelar, trocar técnico,
  marcar e retirar do turno ✅; aba do WhatsApp com conversa simulada ✅
- [x] Histórico que só atualizava no F5 e "Resolvido" em chamado reaberto,
  achados nesse teste, corrigidos ✅
- [ ] Perfil operador; conversa real do WhatsApp
- [x] O chat do WhatsApp no mesmo desenho (27/11/2026) ✅ (teste, conversa
  simulada); corrigida a caixa de escrever em conversa encerrada
- [ ] Coluna de informações da conversa abaixo de 1180 px (hoje some: vincular
  e IA só no computador)
- Ver [redesenho-admin.md](../docs/modulos/redesenho-admin.md)

## Orçamento: visibilidade (27/11/2026)

- [x] Validade vencida avisa, envio leva ao campo do e-mail, Peça | Serviço na
  linha, ficha técnica inteira, menos fios ✅ (teste)
- [ ] Commit e push (o Pedro decide); sem migration
- Ver [redesenho-admin.md](../docs/modulos/redesenho-admin.md)

## Financeiro pelo caminho do dinheiro (30/11/2026)

- [x] Crítica da tela e maquete aprovada (`/dev/_financeiro-preview.html`) ✅
- [x] Cinco abas (Visão geral · Faturar · Notas · A receber · A pagar) e o mês ✅ (teste)
- [x] Lote dos contratos como página, com rodapé grudado ✅ (teste; tirar e devolver gravando)
- [x] Notas de contrato na lista de notas; títulos a vencer no A receber ✅ (teste)
- [x] Commit e push na main (`f3aef97`, 30/11/2026); sem migration
- [ ] Ver com títulos reais em produção e a primeira leva faturada pelo sistema
  (`OMIE_EMISSAO=1`): a confirmação "Sim, faturar" no rodapé não foi vista
- [x] Ocultar do lote e Encerrar no Omie; dobro chega desmarcado ✅ (teste, Omie simulado; migration 112)
- [x] 112 em produção (30/11/2026, antes do push) ✅
- [x] Primeiro "Encerrar no Omie" de verdade ✅ 02/12/2026 (foi o RPS 2026/00020, conferido no Omie)
- [x] Nova nota sem orçamento (migration 113) ✅ (teste 11/11 e tela; nenhuma nota real emitida por ela ainda)
- [x] Nota sem orçamento em uma página: prédio e itens na própria nota, nada gravado até salvar, rascunho em Notas → Rascunhos ✅ 02/12/2026 (teste 26/26 e tela; sem migration)
- [x] Nota sem orçamento em uma página **só**: código do serviço, impostos, cobrança, envio e espelho antes de salvar; "Emitir" no lugar de "Continuar para emitir" ✅ 17/12/2026 no ar (`b3297d5`; teste 22/22 e tela; sem migration)
- [ ] Primeira nota real emitida pela página nova; decidir os NT-000354/355 (hoje em Rascunhos)
- [x] Editar os itens só na nota (descrição, serviços, qtd, unitário) ✅ (teste 14/14 e tela; sem migration)
- [ ] Primeira nota real emitida com itens editados, conferindo a OS no Omie
- [x] Encerrar o RPS 2026/00020 (o Joaquim Floriano volta a ser cobrado direto pelo 2024/00099) ✅ 02/12/2026, pelo "Encerrar no Omie" (primeira chamada real, conferida)
- [x] Primeiro lote real ✅ 02/12/2026 (78 contratos, R$ 58.175,16); a nota volta pelo contrato e mês, não pela OS (corrigido no dia)
- [x] Aprovado "cobrado pelo Omie" sai da fila de sem nota (migration 117, prod 02/12) + 48 antigos marcados em lote ✅
- [ ] Vencimento das notas do lote configurável (hoje vem da regra de cada contrato no Omie; dá para alterar pelo AlterarContrato)
- Ver [redesenho-admin.md](../docs/modulos/redesenho-admin.md#financeiro-pelo-caminho-do-dinheiro-30112026)

## Painel do cliente: instrumento grande (02/12/2026)

- [x] Estudo visual em [prova-reservatorios.html](../docs/comps/prova-reservatorios.html); escolhida a direção 3 ✅
- [x] O pior reservatório grande + número enorme + ritmo ("dura cerca de", "cheia em"); outros em texto no pé ✅ (teste 16/16 e tela no demo, 1440 e 375)
- [x] Commit e push (`7ea0595`, 02/12/2026); sem migration
- [ ] Ver a autonomia aparecer num prédio real (as regras são conservadoras: na dúvida cala)
- [x] Demonstração: esvaziar reservatório pelo admin (chamado ao vivo, sem e-mail) + 3 orçamentos DEMO- ✅ 02/12/2026
- Ver [painel-cliente.md](../docs/modulos/painel-cliente.md#a-prova-é-um-reservatório-os-outros-são-texto-02122026)

## Backlog futuro (ideias não-MVP já mapeadas)

Itens levantados durante o desenvolvimento, conscientemente deixados para
depois. Nenhum é bloqueante.

- **Peças no orçamento ligadas ao catálogo do Omie** (20/11/2026; sobe
  depois da nota fiscal, que traz a 090/091): ✅ **fase A** no código (sugestão
  ao digitar a linha, preço da última vez, bitola na busca); ✅ **fase B** (peças
  da O.S., usadas e a orçar, migration **094**; falta o app do técnico marcar);
  🟡 C (contar peça: ✅ a fila "peças usadas sem cobrança" no Hoje; vendidas e
  consumo esperam o dashboard de Relatórios) e 📋 D (técnico escolhe no app). Ver
  [pecas-no-orcamento.md](../docs/modulos/pecas-no-orcamento.md).
- **Marca d'água / carimbo de "documento revisado" no PDF da O.S.** — hoje a
  edição pós-finalização regenera o PDF silenciosamente (18/09/2026), e quem
  recebeu a primeira versão não tem como saber que houve uma segunda.
- **Job de email de renovação de contrato** (60/30/15 dias antes de `fim_em`) —
  Resend já integrado, é trivial adicionar.
- **Notificação à equipe comercial** quando entra orçamento `origem='ia'
  status='rascunho'` (hoje só aparece na aba; falta email/push ativo).
- **Histórico de contratos** do mesmo condomínio (listar inativos) — basta o
  filtro `?ativo=false&condominio_id=X` no endpoint atual.
- **Carimbo do tempo de terceiro independente pra assinatura de contratos** —
  hoje a evidência (protocolo/IP/hora) usa só o relógio do próprio servidor.
  Toda autoridade certificadora acreditada ICP-Brasil (RFC 3161) é paga; se
  quiser reforçar sem custo, dá pra avaliar algo como OpenTimestamps (âncora
  em blockchain, gratuito, mas com confirmação não-instantânea). Ver
  [`decisions.md`](decisions.md#segurança-e-rbac).

## Visão de produto de longo prazo

- IA especializada no domínio via few-shot → fine-tuning (Fase 10).
- App nas lojas com push nativo.
- Possível: multi-empresa white-label, health do device (qualidade de sinal),
  múltiplas sondas por reservatório (itens do roadmap original do README).

## Integração com o Omie 📋

Pedido do Pedro em 20/11/2026 (a partir de janeiro ele cuida do escritório
sozinho). Estoque fora. Ver [omie-integracao.md](../docs/modulos/omie-integracao.md).

| Fase | O quê | Status |
|---|---|---|
| 1 | Contratos do Omie ligados ao prédio pelo CNPJ, fila dos sem prédio, aviso de vigência vencida | ✅ 20/11 no código (migration 096: rodar em produção antes do push) |
| 2 | Faturamento do dia 1: o lote do mês, conferido e confirmado pelo Pedro (nunca sozinho), dia configurável, travas contra nota em dobro | ✅ 20/11 no código (migration 097; `OMIE_EMISSAO=1` no Railway; primeira emissão real com um contrato só) |
| 3 | Contas a receber: atrasados no Hoje e no prédio, marcar pago à mão, conferir pelo arquivo do banco, segunda via | 🟡 **Cobrança no Financeiro ✅ 23/11 no código** (aba "Em atraso": só os títulos das notas do sistema, contato, boleto, marcar pago só no sistema; ✅ migration 099 em produção 23/11). Falta: atrasados no Hoje e na página do prédio, segunda via por e-mail. Conferência pelo arquivo do banco deixada de lado: o Bradesco tem o retorno importado no Omie (23/11) · 🟡 **Avisos de cobrança por e-mail ✅ 23/11 no código** (antes, no dia, 1ª e 2ª cobrança, com aprovação; ✅ migration 102 em produção 23/11; `COBRANCA_EMAIL=1`; ver [cobranca-avisos.md](../docs/modulos/cobranca-avisos.md)) |
| 4 | Contas a pagar na Agenda | 🟡 **Guias de tributos → contas a pagar ✅ 23/11 no código** (Financeiro → "Guias": o PDF do Onvio é lido, conferido e lançado no Omie com o PDF anexado; ✅ migration 100 em produção 23/11; `OMIE_EMISSAO=1`; ver [guias-tributos.md](../docs/modulos/guias-tributos.md)). 🟡 24/11: a mesma tela para **qualquer conta com código de barras** (boleto, água, luz, telefone), com regra pelo emissor (✅ 107 em produção). ✅ 30/11: primeiras guias reais lançadas (o anexo precisou do MD5 do base64) e **"Registrar pagamento"** dá a baixa no Omie (migration 114). Falta: a primeira guia real acompanhada, os vencimentos a pagar na Agenda, a API do Onvio (download das guias e solicitações de RH: acesso pedido por e-mail, não confirmado) |
| 5 | Cadastro conferido com o Omie | 📋 |
| 6 | Caixa e extrato (para o dashboard de Relatórios) | 📋 |

## Agenda da empresa 🟡

Pedido do Pedro em 18/11/2026. Ver [agenda.md](../docs/modulos/agenda.md).

| Fase | O quê | Status |
|---|---|---|
| A | Agenda no painel: compromissos à mão com repetição, retornos de O.S., contratos, preventivas, faturamento dos contratos do Omie (só leitura, só admin) | ✅ 18/11 (✅ 092 em produção e na main, 20/11/2026) |
| A2 | Concluir (círculo de feito, a O.S. marca a visita sozinha, atrasados), cartão do item, "só esta / esta e as próximas / todas", criar rápido, Semana/Mês/Lista no molde do Quadro; **agenda do turno** para o operador (só visitas e chamados) | 🟡 27/11 no código, testado no banco de teste (49/49 e na tela). ✅ 111 em produção e no ar 27/11 (`a7e2fbe`). Falta: olhar com agenda real |
| B | Dia e técnico marcados na preventiva e no chamado; técnico vê a semana no app | 📋 falta decidir se o técnico vê |
| C | Contas a pagar e a receber do Omie | 📋 |
| D | Emitir as notas das preventivas | ❌ descartada: o Omie já fatura os contratos (seria nota em dobro) |

## Meta Tech Provider 🟡 — o foco (plano de 24/11/2026)

**Objetivo:** virar Tech Provider da Meta — outras empresas (condomínios,
administradoras) conectam o WhatsApp delas ao sistema pelo cadastro
incorporado, e o atendimento/avisos saem pelo número de cada uma. Hoje o
sistema fala com **um** número e **um** token fixos do Railway; o maior
trabalho é no código, não na Meta. Detalhes e IDs em
[Meta Tech Provider](../docs/modulos/meta-tech-provider.md).

**Coexistência (decidido em 25/11/2026):** o número principal da General
Bombas, o da equipe no WhatsApp Business do celular, também entra pelo
cadastro incorporado, **em coexistência**: a equipe segue no app e a IA
responde pela API no mesmo número. Ele é o **primeiro cliente** do cadastro
incorporado. Regras (nunca pela Etapa 2, sincronização em 24 h, pausa da IA
pelo eco) na seção "Coexistência" da
[doc](../docs/modulos/meta-tech-provider.md).

### Fase 0 — Base na Meta ✅ (24/11/2026)

- [x] App General Bombas Telemetria, ícone, categoria, termos do WhatsApp aceitos.
- [x] Páginas de privacidade e exclusão no ar (8f212a8) e cadastradas na Meta.
- [x] Destinatário de teste validado por código.
- [x] Número próprio +55 11 92209-3834 adicionado; WABA General Bombas criada.
- [x] Usuário do sistema `telemetria-servidor` com token sem expiração (Railway).
- [x] Webhook salvo e verificado, `messages` assinado; assinatura `X-Hub-Signature-256` validada no código (cbb0b8b) com `WHATSAPP_APP_SECRET`.
- [ ] Revisar contato de privacidade, retenção efetiva e textos preparados.
- [x] Integração como **Tech Provider independente** iniciada (Torne-se um Provedor de Tecnologia, "0 de 2 etapas"; conferido em 25/11/2026). Foi o passo que trancou o Petzu.

### Fase 1 — Dá para fazer agora 📋

- [x] **Login do Facebook para Empresas:** criar a configuração do cadastro incorporado (WhatsApp, permissões `whatsapp_business_management` + `whatsapp_business_messaging`) e anotar o `config_id`. Usar a variação **"Cadastro incorporado do WhatsApp"** com token que **nunca expira**; se só aparecer "Geral" ou token de 60 dias, parar e conferir. ✅ **Criada em 03/12/2026: `config_id` `1608098127750200`** (só WhatsApp Cloud API, token Nunca expira).
- [ ] Decidir entre a janela própria (SDK + `config_id`) e o **"Cadastro incorporado hospedado pela Meta — Gerar link"**, depois de ler como o token/WABA do cliente chegam no modo hospedado.
- [x] Conferir a divergência da Análise do app: reconferida em 26/11/2026, a lista de envios segue **Não enviado** (é o que vale); a página de Tech Provider continua dizendo "Em análise".
- [x] Assinar no webhook do app `smb_message_echoes`, `history` e `smb_app_state_sync` (além de `messages`) **antes** de conectar o número da coexistência: a sincronização só pode ser pedida uma vez. ✅ **Assinados em 26/11/2026** (v27.0), conferido recarregando o painel.
- [x] **Vídeo 2 — `whatsapp_business_management`:** criação do modelo `alerta_sensor_sem_comunicacao` (Utilidade, pt_BR) gravada em 26/11/2026, editada com legendas e anexada ao rascunho da Análise do app. Modelo **Ativo** (conferido em 27/11/2026).
- [x] **Chamada de teste da API do `whatsapp_business_management`:** `GET /2213340445927035/phone_numbers` feita em 26/11/2026 pelo Explorador da Graph API (formulário pode levar 24 h para contar).

### Fase 2 — Depende da Meta / do usuário ⏳

- [ ] **Cartão** no WhatsApp Manager (usuário) — sem ele só o cliente inicia conversa. **Não** é pré-requisito da aprovação (no Petzu entrou um mês depois); serve para o aviso de sensor e modelos.
- [x] **Verificação da empresa** — rejeitada em 01/12 e 02/12 (portfólio sem dados; depois o documento de identidade), ✅ **Verificada em 02/12/2026** (conferido em 03/12). Número da WABA segue Pendente: falta registro, e vai ser refeito em coexistência (sem `/register`).
- [ ] Registrar o número com PIN, ligar "Assinar webhooks" da WABA, pôr `WHATSAPP_PHONE_NUMBER_ID=1447746398428187` no Railway, `hello_world` para o destinatário de teste — e conferir se o 130497 some.

### Fase 3 — Código: vários clientes (enquanto a Meta analisa) 📋

Reaproveitar o desenho do projeto do pet shop (cofre cifrado `src/cofre.js`,
"coexistência parte B" com cadastro incorporado pronto).

Feito em 25/11/2026 na branch `feature/whatsapp-coexistencia` (migration 108,
só em teste; teste `whatsapp-coexistencia.test.js` 33/33). Detalhes em
[WhatsApp e IA](../docs/modulos/whatsapp-ia.md#vários-números-e-coexistência-25112026).

- [x] Tela no admin que abre o cadastro incorporado (SDK do Facebook + `config_id`) e manda o código para `POST /whatsapp/contas/conectar`. ✅ **03/12/2026**: Configurações › Integrações › Números do WhatsApp, só no painel novo (`public/admin-whatsapp-contas.js`). `WHATSAPP_CADASTRO_CONFIG=1608098127750200` no Railway (usuário, 03/12) e domínio do SDK liberado na Meta (03/12).
- [x] Trocar o código pelo token do cliente; guardar **cifrado no banco** (`whatsapp_contas`, AES-256-GCM, `WHATSAPP_TOKENS_CHAVE`), com WABA e `phone_number_id`; inscrever o app na WABA.
- [x] Webhook separa por `phone_number_id`: a conversa é do número e a resposta sai por ele. ⏳ Ligar o número ao **condomínio/cliente dono** (hoje a conversa sabe o número, não de quem ele é) — só quando houver cliente de fora.
- [x] Envio (`evolution.service.js`) com o número e o token certos; conta `padrao` para o aviso de sensor; o número do Railway vira reserva.
- [x] Graph API em v27.0 (`WHATSAPP_GRAPH_VERSAO`).
- [x] Testes de rota (Express + JWT) para os caminhos que gravam.
- [x] **Coexistência:** sem `/register`; sincronização pedida na conexão e refeita pela ronda `whatsapp-sync.job.js` (5 tentativas em 24 h); vencido, `ultimo_erro` pede reconexão. ⏳ Virar aviso na tela/e-mail.
- [x] **Eco pausa a IA:** `origem = 'celular'`, `ia_pausada_ate` (12 h, `whatsapp.coexistencia_pausa_horas`), conferida antes e depois da IA. ⏳ A central mostrar a mensagem como "pelo celular".
- [x] `account_update` com `PARTNER_REMOVED` desconecta e apaga o token.
- [x] **Antes do deploy:** migration 108 em produção ✅ 26/11/2026 (conferida no `information_schema`); `WHATSAPP_APP_ID` e `WHATSAPP_TOKENS_CHAVE` no serviço web ✅ 26/11/2026 (colocadas pelo usuário; valor não lido aqui; `/login` 200 depois do redeploy). Cópia da chave fora do Railway: responsabilidade do usuário.

### Fase 4 — Análise do app 📋

- [ ] **Vídeo 1 — `whatsapp_business_messaging`:** mensagem real enviada e recebida. Depende do número registrado (Fase 2), **não** do cartão: o cliente escreve primeiro e o sistema responde na janela de 24 h, como no Petzu.
- [ ] Enviar a Análise do app com os dois vídeos (depende da verificação da empresa). Rascunho de 26/11: `public_profile`, `whatsapp_business_management`, Tratamento de dados e Instruções ✅ (plataforma Site adicionada); falta o `whatsapp_business_messaging` (vídeo 1) e a verificação da empresa.
- [ ] Publicar o app ("Verifique se todos os requisitos…" no painel).
- [ ] **Número da General Bombas conectado em coexistência** pela janela do cadastro incorporado (nunca pela Etapa 2), no WhatsApp Business 2.24.17+, com sincronização confirmada nas 24 h.
- [ ] Primeiro cliente de fora conectado pelo cadastro incorporado.

## Bot: proteções e Luna low (03/12/2026)

- [x] Implementação local de demandas curtas, dados com atualização, confirmação e recibo pelo servidor, regras obrigatórias e suporte ao `gpt-6-luna` low. Ver [fluxo](../docs/modulos/whatsapp-ia.md#proteções-do-atendimento-e-gpt-6-luna-low-03122026).
- [x] Conferir as regressões: 32/32 locais + 155/155 no banco de teste (IA, Meta e e-mail simulados).
- [ ] Publicar a alteração.
- [x] Validar chave e GPT-6 Luna low real: ciclo de ferramenta e seis cenários fictícios com o prompt atual, sem WhatsApp nem banco reais.
- [ ] Usuário selecionar GPT-6 Luna no painel após publicar e conferir a chave no serviço. Sem troca automática de modelo nesta sessão.

## Menu do WhatsApp (03/12/2026)

- [x] Implementar lista clicável opcional com quatro opções, texto livre, prioridade da urgência, encaminhamento financeiro e leitura dos cliques.
- [x] Preservar confirmações, pausas, histórico e recibos. Sem opção “falar com atendente”, por decisão do usuário.
- [x] Validar menu e regressões: 219 verificações aprovadas, incluindo 6 testes SQL/recibos do menu no banco de teste.
- [ ] Publicar e conferir lista no WhatsApp real. Nenhum envio a contato real foi feito nesta rodada. Ver [fluxo](../docs/modulos/whatsapp-ia.md#menu-inicial-opcional-03122026).

## Telemetria: apresentação e encaminhamento (03/12/2026)

- [x] Envio do PDF oficial pelo número da conversa, com recibo e encaminhamento humano; opção 4 e ferramenta para pedidos escritos.
- [x] Preservar suporte de telemetria já instalada, urgência e pausas por atendimento humano.
- [x] Revisar o roteiro: incidente antes de preço, identificação, dados ausentes, categoria melhoria e confirmações. Exportar texto atualizado.
- [ ] Publicar, restaurar o prompt padrão se houver cópia personalizada antiga e conferir o PDF no WhatsApp real. Ver [fluxo](../docs/modulos/whatsapp-ia.md#apresentação-de-telemetria-e-roteiro-revisado-03122026).

- [x] Validar fluxo e roteiro: 235 verificações aprovadas e 8/8 cenários com a IA real; sem envio a contato real.

## Nota é nota: tabela própria (07/12/2026)

- [x] Migrations 120 (`notas`, `nota_linhas`, `nota_boletos`, `nota_id`; copia) e 121 (tira as colunas de `orcamentos`), aplicadas no teste.
- [x] Backend pela nota (`/admin/notas/...`), sem nenhum `origem = 'nota'`; front lendo `_nfData`.
- [x] Testes ajustados; bateria inteira com a 121 no teste; painel local conferido.
- [x] Produção (09/12/2026): 120 pelo console do Railway → deploy `8108da6` → 121.
- [ ] Conferir em produção: Aprovados do técnico sem NT-…, Notas → Rascunhos com os NT-000354/355, cobrança dos títulos de nota sem orçamento.
- Ver [nota-fiscal.md](../docs/modulos/nota-fiscal.md#nota-é-nota-tabela-própria-07122026-migrations-120-e-121).

## Filtros das listas (07/12/2026)

- [x] Maquete aprovada (`/dev/_filtros-preview.html`): Filtros + etiquetas + "Mais"; abrir sempre em "Todos".
- [x] Peça `admin-filtros.js` no molde de lista e no Atendimento (chamados e conversas).
- [x] Testado no painel local (banco de teste), desktop e 375 px.
- [x] Commit e push (8ade256, 07/12; sem migration, o push é o deploy).
- [ ] Levar o mesmo padrão para Monitoramento e Agenda, que filtram do jeito deles.
- Ver [Redesenho do admin](../docs/modulos/redesenho-admin.md#filtros-das-listas-07122026).

## Mapa da carteira em Condomínios (10/12/2026)

- [x] Maquete `/dev/_carteira-mapa-preview.html`. Decidido pelo Pedro: visão da carteira, pino Gota, mapa em Condomínios, fundo vetorial.
- [x] `admin-condo-mapa.js` com "Lista | Mapa", ficha resumida e camada de técnicos; Monitoramento sem modo Mapa.
- [x] MapLibre 5.24.1 em `public/` (carregado sob demanda) e `tiles.openfreemap.org` no CSP.
- [x] Testado no painel local (banco de teste).
- [x] Conferidos a queda para o Esri, o celular e o operador (este não abre o admin: vai para o Turno).
- [x] Commit e push (2d040fe, 10/12; sem migration, o push é o deploy).
- [x] Turno do operador: fundo vetorial (camada sob o Leaflet) + pino gota, maquete aprovada (10/12). Falta commit/push.
- [ ] Depois, se o Pedro quiser: o mini-mapa do cadastro no vetorial.
- Ver [Redesenho do admin](../docs/modulos/redesenho-admin.md#o-mapa-vira-a-visão-da-carteira-em-condomínios-10122026).

## Orçamento: "só o total" com desconto (21/12/2026)

- [x] Painel do cliente sem preço por item quando o total é fechado (`d572cf0`, no ar).
- [x] Migration 124 (`desconto_base`) e desconto em cima do valor digitado: PDF, documento, painel do cliente e editor.
- [x] Testado no banco de teste: rota de salvar em todos os modos, gatilho, PDF, painel do cliente e editor na tela.
- [x] 124 em produção (21/12, antes do deploy) e push na main.
- Ver [Orçamento como documento](../docs/modulos/orcamento-documento.md).
