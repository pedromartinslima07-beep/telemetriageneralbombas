---
tags:
  - projeto
  - fluxo
aliases:
  - Chamados
  - SLA
  - P1-P4
---
# Fluxo: Chamados, Criticidade P1–P4 e SLA

## Abertura de chamado

Origens possíveis:
- **IA** (via WhatsApp, após confirmação ou direto se P1).
- **Cliente** (`POST /cliente/chamados`, app/painel).
- **Admin** (`POST /chamados`, adminOnly — admin, gerente e operador).
  Sem `prioridade` no corpo, quem decide é a categoria (ver abaixo); o modal
  do painel manda sempre a explícita.
- **Plano de manutenção** (job gera chamado P4 ao vencer).
- **Automático via `abrirChamadoAuto`** (`src/services/chamados.service.js`):
  dispositivo offline (`offline.job.js`, categoria `bomba_falha`, P2) e nível
  de reservatório baixo/muito baixo (`POST /telemetria`, categoria
  `nivel_baixo`, P3/P2). Faz dedup por `condominio_id + categoria` — se já
  existe chamado aberto na mesma dupla, reaproveita e só escalona a
  prioridade (nunca abre um 2º).

Ao abrir, anexa automaticamente a última leitura de telemetria do condomínio
(integração Fase 4). Campos-chave: `condominio_id`, `categoria`, `prioridade`,
`titulo`, `descricao`, `conversa_id`/`plano_manutencao_id` quando aplicável.

## Classificação de criticidade (P1–P4)

**Fórmula:** Risco Técnico + Impacto Operacional + Recorrência + Estratégia do
Cliente + Urgência Real. Triagem (pare no primeiro SIM):

⚠️ **A RÉGUA É A CLÁUSULA 7 DA MINUTA** ("DOS CHAMADOS E SLA P1-P4"), conferida
contra o contrato em 03/09/2026. Ela vive em `src/services/prioridade.service.js`
e chega à tela por `GET /chamados/prioridades`.

| Nível | SLA chegada | Enquadramento (texto da cláusula 7) |
|---|---|---|
| **P1 Crítico** | até 3h | risco imediato de desabastecimento relevante; poço ou área crítica com risco de inundação; falha crítica de sistema essencial |
| **P2 Alto** | até 48h | falha relevante, mas com condição provisória, redundância parcial ou sem risco imediato à segurança e ao abastecimento geral |
| **P3 Programável** | até 72h | anomalia sem risco imediato; equipamento reserva indisponível sem perda da função principal; ajuste ou corretiva não crítica |
| **P4 Baixa criticidade** | agendamento | melhorias, levantamentos, adequações, solicitações estéticas ou serviços que dependam de planejamento e orçamento |

⚠️ **O PRAZO VEM DE `sla_definicoes`, NUNCA DO HTML.** Os quatro botões do modal
de novo chamado traziam "≤ 3h", "24-48h" e "≤ 72h" escritos à mão — e o
"24-48h" prometia uma janela que a cláusula não dá (ela diz **até** 48 horas).
Pior: editar o SLA em Configurações não mudava o que a tela dizia. Os valores em
produção conferem com a minuta desde a migration 028; o que faltava era a tela
lê-los.

⚠️ **Os rótulos são os do contrato.** A tela dizia "Alta", "Controlado" e
"Agendado"; a minuta diz "Alto", "Programável" e "Baixa criticidade / melhoria".
Painel e contrato falando nomes diferentes da mesma coisa é como uma conversa
com o síndico vira discussão.

### A categoria sugere a prioridade (03/09/2026)

Pedido do Pedro: *"na abertura de chamados, em vez de ficar 100% pro usuário
escolher, ele ir trocando sozinho dependendo do serviço?"*.

⚠️ **SUGERE, NÃO TRAVA — e é a própria minuta que autoriza.** Cláusula 7.1.c:
*"A prioridade poderá ser reclassificada tecnicamente após a triagem ou chegada
ao local, com justificativa"*. No painel do admin a categoria move o seletor e
escreve por quê, com o texto da cláusula; **assim que a pessoa escolhe à mão, a
sugestão para de mexer** — quem atende o telefone sabe coisas que a categoria não
carrega (se há redundância, se o poço está alagando).

No painel do **cliente** ela decide sozinha, e isso é anterior a tudo isto:
cliente marca tudo como emergência, e isso inviabiliza a fila do técnico.

| Categoria | Prioridade | Por quê |
|---|---|---|
| `sem_agua` | P1 | "risco imediato de desabastecimento relevante" |
| `vazamento` | P2 | falha relevante com condição provisória; **sobe a P1 na triagem** em poço/área crítica com risco de inundação |
| `bomba_falha` | P2 | idem; P1 quando não houver redundância |
| `nivel_baixo` | P3 | ainda não é desabastecimento — é o aviso antes dele |
| `ruido` | P3 | "anomalia sem risco imediato" |
| `manutencao` | **P4** | decisão expressa do Pedro (03/09/2026) — ver [`../../memory-bank/decisions.md`](../../memory-bank/decisions.md) |
| `melhoria` | P4 | o texto do P4 na cláusula 7 (migration 081) |
| `outro` | P3 | sem informação para triar, o meio da tabela |

⚠️ **`melhoria` NASCEU PARA O P4 SER ALCANÇÁVEL.** Sem ela, "levantamento",
"adequação" e "melhoria estética" caíam em `outro` e viravam P3 — 72 horas de
comparecimento para um pedido que a minuta manda **agendar**.

⚠️ **Categoria desconhecida cai em P3, nunca em P1.** Errar para cima enche o
plantão de coisa que não é plantão, e a cláusula 8.1 reserva a cobertura 24
horas ao P1.

### A recorrência deixou de ser muda (03/09/2026)

Chamado da mesma categoria, no mesmo prédio, nos últimos 30 dias sobe um nível
(teto em P1; P4 no histórico não conta). A regra é antiga; o que mudou é que
**ela fazia isso calada**: o operador escolhia P2, o banco gravava P1, e quem
visse a fila depois concluía que alguém errou a classificação. Hoje a resposta
de `POST /chamados` traz `prioridade_ajustada` (`{de, para, motivo, texto}`) e o
modal segura aberto para contar antes de fechar.

Regras especiais:
- Dúvida entre dois níveis → prevalece o **maior**.
- Redundância só reduz criticidade se a contingência realmente funciona.
- SLA mede **chegada do técnico**, não resolução (cláusula 7.1.a: é prazo de
  mobilização e comparecimento, **não** garantia de solução no mesmo prazo).
- O prazo **suspende** por impedimento de acesso, portaria sem liberação, risco
  à segurança, terceiros, caso fortuito (cláusula 7.1.d) — hoje o sistema não
  modela essa suspensão; o relógio corre.

⚠️ **O `sla_definicoes` é GLOBAL, não por contrato.** Os prazos valem para os 86
prédios. Se as minutas antigas divergirem da nova, o sistema promete a régua do
Saint Antoine para todos. Pendência aberta.

`categoria`: vazamento, bomba_falha, nivel_baixo, sem_agua, ruido, manutencao,
melhoria, outro — **a lista tem uma cópia só**, em
`src/services/prioridade.service.js`. Ela vivia repetida em `chamados.routes.js`,
`cliente.routes.js`, `operador.routes.js` e no `enum` da função da IA: quatro
lugares para acrescentar uma categoria, e o quinto calado quando alguém
esquecesse — com a IA classificando com um valor que o `INSERT` recusa.

## Ciclo de vida

```
aberto → técnico atribuído → em_atendimento (GPS chegada)
       → O.S. digital preenchida → fechado

aberto | em_atendimento → cancelado          (com motivo, pela gestão)
aberto | em_atendimento → aberto sem técnico (devolução, pelo próprio técnico)
fechado | cancelado     → aberto             (reabertura)
```

### O cancelamento (04/09/2026, migration 083)

⚠️ **FECHAR AFIRMA QUE O SERVIÇO FOI FEITO.** Até esta data o chamado tinha
três status, e a única saída para o aberto por engano, duplicado ou desistido
pelo cliente era **fechar** — o que enfiava cada engano em `tempo_resolucao_seg`,
na taxa de resolução e no tempo médio do painel como atendimento cumprido.
`cancelado` tira o chamado da fila **sem escrever nenhuma das três**.

| | `fechado` | `cancelado` |
|---|---|---|
| significa | serviço prestado | serviço desistido |
| `fechado_em` | grava | **não** |
| `tempo_resolucao_seg` | grava | **não** |
| `primeira_resposta_em` (TTFR) | marca | **não** — cancelar não é responder |
| taxa "% resolvido" | entra | **fora do denominador** |
| quem pode | admin, gerente, **operador** | admin, gerente (`GESTAO_ROLES`) |
| exige motivo | não | **sim**, mín. 5 caracteres |

- **Onde se cancela:** só a ficha do chamado no [painel do
  admin](painel-admin.md), por modal — nunca um clique só, porque o backend
  recusa sem motivo e um atalho aqui só saberia mostrar erro.
- **Chamado fechado não se cancela** (409). Fechado tem O.S., talvez avaliação
  do cliente e tempo de resolução gravado; cancelar apagaria da métrica um
  atendimento que aconteceu. Se foi fechado por engano: reabrir, depois
  cancelar — duas decisões, duas linhas no `historico_chamados`.
- **Reabrir um cancelado** é `status: "aberto"` normal. `cancelado_em` e
  `cancelado_motivo` ficam como memória do último cancelamento, pela mesma
  regra do `fechado_em`.
- **O motivo vai para o cliente**, no painel e no app: quem abriu o pedido é
  quem mais precisa saber por que ele saiu da fila.
- ⚠️ **"Em aberto" passou a ser o contrário de DUAS coisas.** Todo
  `status != 'fechado'` do sistema contava o cancelado como fila viva — a fila
  do técnico, o dedup de `abrirChamadoAuto`, o contador por condomínio, o
  workload por técnico, o guard anti-duplicata da IA. Hoje o backend escreve
  `NOT IN ('fechado','cancelado')` e cada front tem **um** helper:
  `_chEmAberto` em `public/admin.js` e `chEmAberto` em `app/public/app.js`
  (um só para as duas telas do app, a do técnico e a do cliente).
- ⚠️ **O orçamento volta a pedir execução.** `execucao()` em
  `public/operador-orcamentos.js` lia qualquer chamado não-aberto como "feito":
  o orçamento sumia da fila do operador como executado **porque** o serviço
  deixou de ser feito. Cancelado devolve `livre`. Mesmo defeito e mesma correção
  no `_avExecBadge` do admin — as duas telas escolhem pelo mesmo critério.
- **Teste:** `scripts/testes/cancelar-chamado.test.js` (23 checagens, rota de
  verdade contra o banco de teste).

### Um atendimento por vez (14/09/2026)

⚠️ **`em_atendimento` SIGNIFICA QUE ELE ESTÁ NO PRÉDIO.** Pergunta do Pedro:
*"não tem como; para ele finalizar a O.S. e pegar a assinatura ele tem que estar
no cliente ainda, então não tem como ele estar a caminho de outro"*.
`POST /ordens-servico/:id/finalizar` recusa sem `assinatura_b64` e
`recebido_nome`, colhidos no local — o estado não é rótulo de intenção, é fato
físico. Mesmo assim o app deixava marcar "A caminho" de um segundo chamado:
gravava um deslocamento que não existia e punha dois prédios no workload de uma
pessoa só.

Hoje `POST /chamados/:id/a-caminho` e `POST /chamados/:id/iniciar-atendimento`
respondem **409** enquanto o técnico tiver outro chamado com **deslocamento em
aberto**: `em_atendimento`, ou ainda `aberto` mas com `tecnico_a_caminho_em`
preenchido. A resposta carrega
`chamado_em_atendimento: {id, condominio_nome, status}` — quem lê é o técnico no
celular, e ele precisa saber **onde** ficou o chamado preso.

⚠️ **O COMPROMISSO COMEÇA AO SAIR, NÃO AO CHEGAR** — corrigido no mesmo 14/09,
horas depois. A primeira versão do guard só olhava `em_atendimento`, e
`/a-caminho` **não muda o status** (grava só `tecnico_a_caminho_em`): a trava
fechava a segunda porta e deixava a primeira escancarada. O Pedro achou testando
à mão, marcando "A caminho" em dois chamados. A régua dizia uma coisa e o código
fazia outra.

⚠️ **NÃO HÁ EXCEÇÃO PARA O MESMO CONDOMÍNIO** — perguntado e respondido
(14/09): *"não é para aceitar os dois mesmo que seja no mesmo condomínio"*. O
caso que motivou a pergunta era um chamado **e a preventiva do mês do mesmo
prédio**, e para ele o caminho já existe desde 04/09 e é outro: marcar
`preventiva_mensal` nos `tipos_servico` da O.S. dá baixa no plano e fecha o
chamado da preventiva sozinho (`darBaixaPorOS`). **Um serviço, uma O.S., uma
assinatura** — aceitar os dois seria o mesmo trabalho contado duas vezes.

- ⚠️ **NÃO TRAVA A ATRIBUIÇÃO.** A gestão segue enfileirando quantos chamados
  quiser no técnico pelo `PATCH /chamados/:id` — despacho é planejamento. O que
  passa a ser um por vez é **aceitar**: sair para o prédio e chegar nele.
- ⚠️ **NÃO HÁ EXCEÇÃO PARA P1, e é de propósito** — a válvula de escape já
  existe: quem precisa largar o atendimento atual por uma emergência **devolve**
  (abaixo). Ele não precisa poder aceitar dois; precisa poder largar um — e
  largar deixa rastro no `historico_chamados`, enquanto acumular em silêncio não
  deixava nenhum.
- ⚠️ **A IDEMPOTÊNCIA DO `iniciar-atendimento` SOBREVIVE.** O guard ignora o
  próprio chamado (`id <> $2`): reenviar no que ele **já** está atendendo segue
  devolvendo a mesma O.S., e não 409. O app reenvia em reconexão — transformar
  isso em erro travaria o técnico que perdeu sinal no subsolo.
- ⚠️ **O `admin` não é travado** na rota `/a-caminho`. Ele também a alcança, para
  registro retroativo quando o técnico avisou por telefone; não é ele que está
  na rua.
- **No app, o botão avisa antes do toque** (`configurarCTA` em
  `app/public/app.js`): vira "Termine o atendimento em `<prédio>`" ou "Você já
  está a caminho de `<prédio>`", desabilitado — o verbo segue o estado, porque
  mandar procurar uma O.S. que ainda não existe confundiria mais do que travar.
  Descobrir a regra por 409 depois de tocar pareceria falha do app — e sem sinal
  o toque nem receberia o erro. A checagem usa a lista já em memória, então não
  custa requisição e funciona offline.
- **Teste:** `scripts/testes/um-atendimento-por-vez.test.js` (14 checagens, rota
  de verdade contra o banco de teste — incluindo o caso do mesmo condomínio).

### A devolução (11/09/2026)

⚠️ **ACEITAR ERA PORTA DE MÃO ÚNICA.** Pedido do Pedro: *"em alguns casos,
quando o técnico está no condomínio para fazer o serviço, ele não consegue
finalizar — mas hoje, depois que você aceita o chamado no app, não dá para
cancelar, então o chamado fica em atendimento até o técnico conseguir voltar no
condomínio"*. O único caminho para fora do `em_atendimento` era **finalizar a
O.S.**, ou seja, AFIRMAR que o serviço foi feito. Quem não podia afirmar isso
ficava preso: o chamado mentia "em atendimento" por dias, segurando o técnico no
workload do painel ao vivo e o prédio fora da fila de despacho.

`POST /chamados/:id/devolver` (`{motivo}`, mínimo 5 caracteres) devolve o
chamado à fila. Vale em **qualquer ponto** — a caminho ou já em atendimento.

| | o que acontece | por quê |
|---|---|---|
| `status` | volta a `aberto` | volta para a fila de despacho |
| `tecnico_id` | vira `NULL` | outro técnico pode pegar |
| `tecnico_a_caminho_em` | **limpo** | é o campo que decide o botão do app (`configurarCTA`); mantê-lo faria o próximo técnico já ver "Iniciar atendimento" sem ter saído de casa |
| `tecnico_chegou_em` | **fica** | se um técnico chegou de verdade no prazo da cláusula 7, o SLA de chegada foi cumprido — zerar seria reescrever a história a favor da empresa |
| `primeira_resposta_em` | **fica** | mesma régua do TTFR: alguém respondeu |
| O.S. rascunho | **apagada** | decisão do Pedro |
| `historico_chamados` | 3 linhas: `status`, `tecnico_id` e `devolvido` | ver abaixo |

- **Quem pode:** só o **técnico dono** do chamado (403 para qualquer outro, admin
  incluído — a gestão remaneja pelo `PATCH /chamados/:id`, que é outra conversa).
- **Chamado `fechado`/`cancelado` não se devolve** (409), nem chamado cuja O.S.
  já foi finalizada: a essa altura o serviço aconteceu.
- ⚠️ **A O.S. rascunho MORRE JUNTO** (decisão do Pedro, 11/09/2026). Ela tem
  `UNIQUE` em `chamado_id`: deixá-la colada travaria o `/iniciar-atendimento` do
  próximo técnico, e mantê-la faria ele herdar chegada e GPS de outra pessoa.
  Filhas (`os_fotos`, `os_pecas`) saem por CASCADE; quem só aponta
  (`orcamentos.os_id`, `equipamentos`, planos) vira `NULL`. **O app avisa antes
  de confirmar** quando o chamado está em atendimento — foto tirada no subsolo
  sem sinal é trabalho que não volta.
- ⚠️ **O CLIENTE NÃO É AVISADO** (decisão do Pedro, 11/09/2026). Sem
  notificação e sem motivo no painel dele — o **oposto do cancelamento**, onde o
  motivo vai para o cliente de propósito. Devolver é rodízio interno de equipe,
  não uma decisão sobre o pedido dele. O que ele vê, se estiver com a tela
  aberta, é o chamado voltar a "Aberto" sem técnico; isso o Pedro aceitou
  explicitamente ("não tem problema").
- **O motivo mora no histórico**, em `historico_chamados` com
  `campo_alterado = 'devolvido'`: `valor_novo` = o motivo em texto livre,
  `valor_anterior` = o número da O.S. descartada (ou `NULL`, se ele devolveu
  ainda a caminho). Sem essa linha, o histórico mostraria a devolução como uma
  desatribuição qualquer do painel. O admin renderiza como
  "Técnico devolveu o chamado para a fila" (`_chRenderHistEntry` em
  `public/admin.js`).
- **Onde se devolve:** botão secundário da barra de ação no [app do
  técnico](app-mobile.md), visível só depois que ele aceitou (saiu para o prédio
  ou já está em atendimento). É secundário de propósito: é a saída, não o
  caminho.
- **Teste:** `scripts/testes/devolver-chamado.test.js` (24 checagens, rota de
  verdade contra o banco de teste).

- **`em_atendimento` só é setado via app do técnico** em
  `POST /chamados/:id/iniciar-atendimento` (com GPS). `PATCH /chamados/:id`
  bloqueia esse status — garante presença física no campo. Os que ele aceita
  são `aberto`, `fechado` e `cancelado`.
- **Chamado com O.S. aberta não se fecha (04/12/2026).** `PATCH /chamados/:id
  { status: "fechado" }` responde **409** ("A O.S. OS-… ainda está aberta.
  Finalize a O.S. primeiro") quando há O.S. do chamado com `finalizada_em`
  nulo, para operador e gestão igual. A O.S. só aceita gravação com o chamado
  `em_atendimento` (`osDonoOuAdmin` em `src/routes/ordens-servico.routes.js`):
  fechar por cima dela deixava a O.S. "em andamento" para sempre e o técnico
  sem conseguir terminar — foi o caso da OS-2026-0337 (chamado 546, 01/12).
  Quem fecha o chamado é a finalização da O.S. **Para destravar uma O.S. já
  presa:** "Reabrir" o chamado no admin (vai para `aberto`) e o técnico toca
  "Iniciar atendimento" no app — `iniciar-atendimento` reaproveita a O.S.
  existente e devolve o chamado a `em_atendimento`. O admin não tem botão de
  finalizar O.S. Teste: `scripts/testes/fechar-chamado-os-aberta.test.js`
  (9 checagens, rota de verdade contra o banco de teste).
- `POST /chamados/:id/a-caminho` e `/chegou` registram
  `tecnico_a_caminho_em` / `tecnico_chegou_em` (SLA de chegada).
- Toda mudança é gravada em `historico_chamados` (auditoria, reaberturas).
- Técnico vê os seus em `GET /chamados/meus`; chat do chamado em
  `/chamados/meus/:id/mensagens`.

## SLA e métricas

- `sla_definicoes` por prioridade: `ttfr_min` (1ª resposta), `ttr_min`
  (resolução), `sla_chegada_min` (chegada). Editável em `/admin/sla`.
- `chamados.primeira_resposta_em`, `tempo_resolucao_seg` alimentam as métricas.
- **O que marca `primeira_resposta_em` (TTFR).** Todos os hooks gravam
  `COALESCE(primeira_resposta_em, NOW())` — a primeira escrita ganha e nada
  depois sobrescreve:
  - `PATCH /chamados/:id` — transição de status saindo de `aberto`,
    **atribuição de técnico** (`tecnico_id`) ou **de responsável**
    (`responsavel_id`). Desatribuir (mandar `null`) **não** conta.
  - Técnico manda mensagem no chat do chamado.
  - Admin comenta no chamado (`POST /alertas/chamado/:id/comentarios`).
  - `POST /chamados/:id/iniciar-atendimento` e `/chegou`.
  - Finalização da O.S. (backfill defensivo — a essa altura já deveria estar
    preenchido).

  Não contam: mensagem do cliente, resposta da IA no WhatsApp e apenas abrir/ler
  o chamado no painel.
- ⚠️ **O TTFR NÃO CORRE NA PREVENTIVA** (14/09/2026). Chamado com
  `plano_manutencao_id` preenchido nunca acende `sla_ttfr_estourado`. TTFR mede
  demanda reativa — alguém pede, o relógio começa; preventiva não tem pedido,
  tem calendário, e foi o próprio job que a abriu na data já combinada. Com
  `ttfr_min = 1440` no P4, 24h depois cada preventiva do mês acendia "⚠ SLA" na
  tela de Chamados, e um selo que acende sistematicamente deixa de ser selo. A
  cláusula 7 já dizia o mesmo do outro lado: o P4 tem `sla_chegada_min` **NULL**
  porque é "agendamento" — o TTFR era o único dos três relógios que ficou com
  número.
  - **O corte é pela ORIGEM, não pela prioridade**: preventiva é P4, mas
    `melhoria` e `manutencao` pedidas por gente também são, e essas merecem
    retorno. Mesma régua da fila do [painel do operador](painel-operador.md).
  - ~~`sla_ttr_risco` continua valendo para a preventiva~~ — **mudou em
    15/12/2026, ver abaixo.**
- ⚠️ **PREVENTIVA NÃO TEM SLA NENHUM** (15/12/2026). O TTR também corria para
  ela, contado da abertura: o job abre as preventivas do mês no dia 1º, o
  `ttr_min` do P4 é 19.400 min (13,5 dias), e em 14/12 as 59 preventivas de
  dezembro viraram "fora do prazo" ao mesmo tempo — 59 prédios vermelhos no
  mapa da Hoje, nenhum atrasado de verdade. A preventiva tem relógio próprio:
  o mês (`competencia`), o "atrasada" do plano (`_pmAtrasada`, amarelo no mapa)
  e a virada do mês.
  - **O corte é no JOIN**: `LEFT JOIN sla_definicoes sd ON sd.prioridade =
    ch.prioridade AND ch.plano_manutencao_id IS NULL`, em todas as consultas de
    prazo (`GET /chamados`, a fila do técnico, o chamado aberto, a fila do
    turno em `operador.routes.js`, o painel ao vivo e o relatório de chegada).
    Sem linha de SLA, nenhum relógio corre e `sla_*_min` vem nulo.
  - **Na tela o selo diz "Preventiva"**, não "P4" (`_chPrioTxt` no
    `public/admin.js`, `prioRotCh` no `public/operador.js`). O banco segue
    gravando P4 no chamado do plano — trocar o valor no banco mexeria na
    regra do CHECK, na IA, nos relatórios e no app (opção descartada).
  - `_chamadoSlaEstourado` também devolve falso para preventiva (resposta
    antiga no cache do navegador).
  - **Teste:** `scripts/testes/ttfr-preventiva.test.js` (10 checagens desde
    15/12, rota de verdade contra o banco de teste).
- **Painel ao vivo:** `GET /relatorios/painel-vivo` — chamados em risco
  (≥ 50% do TTR usado) + workload por técnico, estado atual sem filtro de
  período. Substituiu o antigo dashboard de gráficos por período — análise
  histórica de SLA (por técnico, prioridade, TTFR/TTR) agora é feita fora do
  app, a partir do CSV de `GET /relatorios/chamados` (que carrega
  `primeira_resposta_em` e `tempo_resolucao_seg` crus pra isso).
- **SLA estourado vira alerta:** um chamado que estoura o SLA (TTFR sem primeira
  resposta / TTR além do prazo — flags `sla_ttfr_estourado`/`sla_ttr_risco`) é
  elevado a **alerta crítico** na página de Alertas (agregação frontend),
  badge do menu e KPI do Dashboard. ⚠️ **Preventiva fica de fora** — o
  `_alContaComoAlerta` do `public/admin.js` já a cortava pela origem desde
  08/09, e desde 14/09 o backend também não acende o TTFR dela. As duas defesas
  ficam: a de lá vale para qualquer motivo de alerta, a de cá para qualquer
  tela. Não há e-mail automático de atraso (o antigo
  `chamados-atraso.job.js` foi removido); a coluna `alerta_atraso_enviado_em`
  permanece no schema mas não é mais usada.

## Avaliação

Cliente avalia o atendimento (`POST /cliente/chamados/:id/avaliar`, nota 1–5 +
comentário) → `avaliacao_nota/comentario/em`.

## Tabelas

`chamados`, `historico_chamados`, `sla_definicoes`, `tecnicos`,
`tecnico_localizacoes` (GPS p/ ETA), e o vínculo com `ordens_servico`.
