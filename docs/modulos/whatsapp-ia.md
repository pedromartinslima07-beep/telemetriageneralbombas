---
tags:
  - projeto
  - fluxo
aliases:
  - WhatsApp
  - IA
  - Atendimento
---
# Fluxo: Atendimento WhatsApp + IA

Assistente de atendimento que conversa em linguagem natural, consulta dados
reais e **sugere ações que o backend executa**. A IA nunca executa diretamente.

## Entrada

```
Cliente WhatsApp → Meta WhatsApp Business API → POST /whatsapp/webhook
```

- **Verificação** (`GET /whatsapp/webhook`): responde o `hub.challenge` da Meta
  conferindo `WHATSAPP_VERIFY_TOKEN`.
- **Recebimento** (`POST /whatsapp/webhook`, `whatsapp.controller.js`):
  1. **Confere a assinatura `X-Hub-Signature-256`**: HMAC-SHA256 do corpo
     **cru** com `WHATSAPP_APP_SECRET` (a Chave secreta do app na Meta). O
     corpo cru é guardado pelo `verify` do `express.json` em `src/app.js`, só
     nessa rota. Sem a variável, sem assinatura ou com assinatura errada →
     **403** e nada é processado (o motivo vai para o log como
     `[whatsapp] webhook recusado: …`). Desde 24/11/2026; teste em
     `scripts/testes/whatsapp-assinatura.test.js`.
  2. **Responde 200 imediatamente** e processa em background (`setImmediate`) —
     a Meta reenvia se demorar.
  3. Salva a mensagem em `mensagens_whatsapp` com `ON CONFLICT DO NOTHING` por
     `evolution_message_id` (**idempotência**). Tipos não-texto (imagem/áudio/
     doc/localização) são salvos sem quebrar; só texto é processado pela IA.

## Pré-validações (antes da IA)

A IA **não responde** se:
- Conversa **assumida por humano** (`assumida_por_id` setado).
- `aguardando_atendente = true` (escalonada). A mensagem do cliente **entra na
  conversa escalada** — até 03/12/2026 ela abria uma conversa nova e a IA
  recomeçava do zero (ver [Escalação, mensagem repetida e central](#escalação-mensagem-repetida-e-central-03122026)).
- Mensagem **repetida pela Meta** (mesmo `evolution_message_id`): para no
  INSERT, não chama a IA de novo (03/12/2026).
- `aguardando_avaliacao = true` → captura a nota 1–4 e encerra.
- Sessão expirada (> `whatsapp.sessao_timeout_horas`, default 8h) → abre nova
  conversa, IA recomeça do zero.
- Mensagem de **uma palavra só** ("ok", "obrigado") — exceto saudação ("oi",
  "olá") — **e** fora de uma confirmação pendente. ⚠️ Esse filtro roda DEPOIS
  da confirmação: até 24/11/2026 rodava antes, e "Sim" sozinho, a resposta mais
  comum a "Posso abrir o chamado?", era descartado sem resposta.

A IA recebe as **20 últimas** mensagens da conversa, em ordem. Até 24/11/2026
eram as 20 primeiras (`ORDER BY ASC LIMIT 20`): da 21ª em diante ela respondia
sem ver o que o cliente acabara de escrever.

## Contexto pré-injetado

Antes de cada chamada à OpenAI, `_buscarContextoOperacional` injeta no prompt:
telemetria atual (nível/bomba), alertas abertos e chamados em andamento do
condomínio. A IA já entra sabendo o estado real, economizando function calls.

⚠️ **`alertas` não tem `condominio_id`** — é chaveada por `device_id`, e o
condomínio vem pelo `JOIN reservatorios`. Até 24/11/2026 a consulta filtrava
pelo campo inexistente, dava erro, o `catch` engolia e **o contexto nunca
chegava ao prompt**. O erro agora vai para o log (`[ia] contexto operacional
falhou`).

## Função da IA (`ia.service.js`)

OpenAI `gpt-4o-mini` com **function calling**. Tools disponíveis (entre outras):
- `buscar_telemetria(condominio_id)`
- `abrir_chamado({ titulo, descricao, prioridade(p1-p4), categoria })`
- `buscar_chamados_abertos(condominio_id)`
- `buscar_status_tecnico({ chamado_id })` — GPS do técnico → distância Haversine
  → ETA (40 km/h urbano)
- `escalar_para_atendente` — IA para de responder, conversa vai p/ humano
- `criar_solicitacao_orcamento` — registra pedido + email comercial

Modelo e `system_prompt` editáveis via config dinâmica (`ia.modelo`,
`ia.system_prompt`, `ia.enabled`).

## Quando a IA falha (24/11/2026)

- **Tempo-limite**: o cliente da OpenAI tem `timeout: 25000` e uma nova
  tentativa (`maxRetries: 1`). O padrão do SDK esperava até 10 minutos.
- **Teto no laço de ferramentas**: `MAX_VOLTAS_FERRAMENTA` (5). Na última volta
  `tool_choice: "none"` obriga o modelo a responder em texto. Era `while (true)`.
  Argumento de ferramenta que não é JSON volta como erro para o modelo, em vez
  de derrubar a conversa.
- **Falha não vira silêncio**: erro, tempo esgotado ou resposta vazia mandam ao
  cliente "Desculpe, tive um problema para responder agora. Pode repetir…?"
  (`MSG_FALHA_IA` no controller). A falha conta no mesmo `ia_sem_avanco` do
  anti-loop: na 3ª seguida a conversa vai para um atendente. Ideia do bot do
  Petzu.

## Escalação, mensagem repetida e central (03/12/2026)

No ar em 03/12/2026 (`c05ebb1`). Teste em
`scripts/testes/whatsapp-escalacao.test.js` (19/19; o código antigo falhava em 14).

- **A despedida da escalação chega.** `processarComIA` devolve `escalou` quando
  a própria IA chamou `escalar_para_atendente`. O controller relê o estado
  depois da IA para descartar a resposta se alguém assumiu enquanto ela
  pensava — e lia o `aguardando_atendente` que a IA acabara de marcar como
  "alguém assumiu": a despedida ia para o lixo. Agora passa; sem texto, vai
  `MSG_ESCALACAO` (a mesma do anti-loop), não "pode repetir?".
- **Depois de escalar, a conversa é a mesma.** `_conversaAberta` deixou de
  pular a conversa escalada e não assumida. A mensagem do cliente entra nela e
  a IA fica quieta (`_iaCalada`). A regra antiga vinha da arquitetura de maio,
  sem motivo registrado.
- **Reenvio da Meta não responde duas vezes.** O INSERT da mensagem de entrada
  usa `RETURNING id`; sem linha, ela já estava gravada e o processamento para.
- **Responder pela central** (auto-assume) limpa `aguardando_atendente`, como
  o `/assumir`. **Devolver à IA** solta tudo que cala a IA:
  `aguardando_atendente`, `ia_pausada_ate` (eco do celular), `ia_sem_avanco`, e
  `estado_conversa` `escalado` → `triagem`. Antes só soltava o
  `assumida_por_id`, e a conversa "devolvida" seguia muda.
- **Resumir / sugerir resposta** leem as **40 últimas** mensagens (eram as 40
  primeiras) e não devolvem mais `err.message` cru para a tela.
- **Exportação** (`GET /conversas/export`) e `GET /conversas/curadoria/stats`
  ficam **acima** de `GET /conversas/:id` no router. Abaixo dela, "export"
  casava com `:id` e a rota respondia 400 — o botão de exportar do admin nunca
  funcionou.

O que ficou de fora desta rodada foi resolvido na seguinte, abaixo.

## Dados do condomínio, envio conferido, fila e escalação (03/12/2026, migration 118)

Teste em `scripts/testes/whatsapp-seguranca-envio.test.js` (35/35).

### O contato não vê dados de um prédio sem a equipe confirmar

Até aqui, escrever "sou do condomínio X" bastava: a IA chamava
`vincular_cliente_condominio`, gravava `clientes_whatsapp.condominio_id`, e o
contato passava a receber telemetria, chamados abertos e o técnico a caminho
de X. E o valor que a IA mandava nos argumentos ganhava do servidor
(`args.x ?? nosso`). Agora (`ia.service.js`, `processarComIA`):

- **Conversa e contato** são sempre os da conversa; a IA não escolhe.
- **Leitura** (`buscar_telemetria`, `buscar_chamados_abertos`,
  `buscar_status_tecnico`): só o condomínio **confirmado**
  (`clientes_whatsapp.condominio_id`). Sem ele, a ferramenta devolve erro.
  `buscar_status_tecnico` só aceita chamado desse condomínio ou aberto nesta
  conversa.
- **`vincular_cliente_condominio`** não vincula mais: grava
  `condominio_informado_id` ("disse ser do…"), e a IA é avisada de que não tem
  os dados até a confirmação. O contexto do prompt diz "ainda não confirmado".
- **Escrita** (`abrir_chamado`, `criar_solicitacao_orcamento`): o confirmado;
  sem ele, o que a IA achou (ou o informado). Assim o chamado chega com o
  prédio, sem devolver dado do prédio a ninguém.
- **`buscar_condominio`** exige 3 letras e escapa `%`/`_` (termo vazio listava
  a carteira).
- **A equipe confirma na central**: no painel novo, a coluna de informações
  mostra "Disse ser do X" e o botão **Confirmar X**, que chama
  `PATCH /conversas/:id/vincular-condominio` (o mesmo de Vincular). Vincular
  limpa o informado e marca o contato como gestão de condomínio.

⚠️ Contatos que a IA já tinha vinculado antes de 03/12 continuam vinculados (não
dá para distinguir dos vinculados pela equipe).

**O telefone da ficha do condomínio também confirma.** Quem escreve de um
número que a equipe pôs no campo `telefone` do cadastro do condomínio entra
vinculado na hora (`_reconhecerPelaFicha` no controller, a cada mensagem de
contato ainda sem condomínio): a IA já o trata como gestão do prédio.

- Compara DDD + 8 últimos dígitos: casa com máscara, com ou sem 55, com ou sem
  o nono dígito.
- Ficha com mais de um número (`/`, `,`, `;`, "e", "ou") vale para cada um.
- Número que bate com **mais de um** condomínio (administradora, zelador de
  dois prédios) **não vincula**: fica para a equipe. Condomínio inativo não conta.
- Contato já vinculado não muda.
- Os telefones do Omie não entram (não foram cadastrados pela equipe aqui).

Teste em `scripts/testes/whatsapp-ficha-condominio.test.js` (13/13).

### Envio conferido e status da Meta

Toda saída de texto do bot, da central e do job de avaliação passa por
`whatsapp-envio.service.js` (`enviarEGravar`): envia, e grava com
`status_envio` `enviada` (e o id da Meta em `evolution_message_id`) ou
`falhou` (com o motivo em `erro_envio`; 131047 vira "Fora da janela de 24
horas…"). O webhook lê `value.statuses[]` e avança enviada → entregue → lida
(nunca volta; `falhou` vale sempre). A central:

- `POST /conversas/:id/responder` responde **502** com o motivo quando a Meta
  recusa; a mensagem fica na conversa marcada "Não enviada";
- o chat mostra ✓ (enviada), ✓✓ (entregue), ✓✓ azul (lida), "Não enviada. motivo"
  em vermelho, e **"Pelo celular"** nas mensagens do eco da coexistência.

⏳ Responder **por modelo** quando a janela de 24h fechou continua fora: exige
um modelo genérico aprovado na Meta para a WABA.

### Fila por conversa e mensagens seguidas

O webhook dispara cada mensagem em paralelo. Agora:

- achar/criar a conversa e gravar a mensagem é **uma de cada vez por
  telefone** (três mensagens de quem não tinha conversa abriam três);
- a resposta roda numa **fila por conversa**, e antes de chamar a IA espera
  `whatsapp.agrupar_segundos` (padrão 4): se chegou outra mensagem do cliente,
  deixa para ela, que responde vendo todas;
- a confirmação ("sim") vale na hora, antes da espera; dois "sim" seguidos
  abrem um chamado só.

⚠️ A fila é do processo: vale com **uma instância** do serviço.

### Escalação: aviso e fila

- Toda escalação (pela IA ou pelo anti-loop) manda e-mail para
  `WHATSAPP_ESCALACAO_EMAIL` (padrão `manutencao@generalbombas.com`) com o
  contato, o condomínio, o porquê e a última mensagem
  (`email.js`, `sendEscalacaoWhatsapp`). Falha de e-mail não derruba a conversa.
- A conversa escalada e não assumida **não expira com a sessão**: as mensagens
  do cliente continuam entrando nela, e o job de inatividade só a solta depois
  de `whatsapp.escalacao_max_horas` (padrão 48), **sem** pedir avaliação.

### Miúdos

- Áudio, foto ou documento sem texto, com a IA atendendo: "por aqui ainda só
  consigo ler texto". Foto com legenda: a legenda vai para a IA.
- Avaliação: a nota e o agradecimento ficam gravados na conversa avaliada; o
  pedido de avaliação também (e só conta como enviado o que a Meta aceitou).
- `GET /whatsapp/webhook` recusa se `WHATSAPP_VERIFY_TOKEN` não estiver
  configurada (antes, sem token dos dois lados, aprovava).
- `/reabrir` tira o `finalizado` e a espera de avaliação.
- A lista de conversas ordena pela **última mensagem** (era pela criação) e
  traz `aguardando_atendente`.

## Backend é o juiz final (state machine)

```
TRIAGEM → AGUARDANDO_CONFIRMAÇÃO → CHAMADO_ABERTO → FINALIZADO
                                 → TRIAGEM (cliente nega)
TRIAGEM → ESCALADO → FINALIZADO
```

- Ações **não-P1** (`abrir_chamado`, `criar_solicitacao_orcamento`) ficam em
  `pendente_acao (JSONB)` e só executam **após confirmação explícita** do
  cliente (`_executarAcaoPendente`).
- **A resposta do cliente** é lida por `classificarResposta`
  (`src/services/whatsapp-aceite.service.js`): **recusa primeiro** (qualquer
  negação na frase) e **aceite só inequívoco** (a frase inteira é um aceite:
  "sim", "pode abrir", "ok, por favor"). O resto vai para a IA com a ação ainda
  pendente. Até 24/11/2026 eram duas regex de palavra solta com o sim conferido
  antes do não, e "não, pode deixar" ou "não quero" abriam o chamado. Ideia do
  `aceiteInequivoco` do bot do Petzu.
- **Emergência P1** executa direto (sem confirmação).
- **Anti-loop:** `ia_sem_avanco` conta trocas sem progresso; em 3, escala
  automaticamente para humano.
- Guard anti-duplicata: se já há chamado aberto para a `conversa_id`, retorna o
  existente em vez de criar novo.

## Mensagem fora da janela de 24 horas

A Meta só aceita **texto livre** para quem mandou mensagem ao número nas
últimas 24h; para os outros, só **modelo aprovado** (erro 131047). O aviso de
sensor sem comunicação (`offline.job.js` → `_notificarClienteWhatsApp`) olha a
última mensagem **de entrada** do contato:

- dentro das 24h → texto livre, como antes;
- fora → o modelo de **`WHATSAPP_TEMPLATE_SENSOR`** (idioma em
  `WHATSAPP_TEMPLATE_IDIOMA`, padrão `pt_BR`), com `{{1}}` = condomínio e
  `{{2}}` = reservatório. Exemplo de corpo para cadastrar na Meta (categoria
  Utilidade): *"Alerta automático — {{1}}: o sensor do {{2}} parou de enviar
  leituras. Um chamado foi aberto e nossa equipe já foi avisada."*;
- fora e sem modelo configurado → **não manda** e avisa no log. O chamado
  automático e o e-mail de alerta saem do mesmo jeito.

A mensagem só é gravada na conversa **depois** que a Meta aceitou (antes era
gravada antes de enviar, e a central mostrava como enviada a que a Meta
recusou). Por modelo, entra com `tipo = 'template'`. A **conversa nova**
(quando o contato não tem uma aberta) também só é criada depois do envio
aceito: criada antes, cada aviso recusado deixava uma conversa vazia na central
(27/11/2026, quando o modelo entrou no Railway com o número ainda sem
registro). Modelo em produção: `alerta_sensor_sem_comunicacao`, Ativo na Meta
desde 27/11; o envio só liga com `WHATSAPP_PHONE_NUMBER_ID`, que espera o
registro do número. `evolution.service.js`
ganhou `enviarTemplate` e tempo-limite de 15 s em toda requisição; as duas
funções devolvem `{ ok, http }`.

## Saída e central de atendimento (admin)

- IA responde via **Meta API** (`evolution.service.js` →
  `graph.facebook.com/.../{phone_id}/messages`).
- Central CRM (`/whatsapp`, 3 colunas): lista / chat / info.
  - **Assumir** (`PATCH /conversas/:id/assumir`) → IA cala; **devolver-ia** volta
    (e solta escalação e pausa do celular, desde 03/12/2026).
  - **Responder** manual (`POST /conversas/:id/responder`) — auto-assume e
    limpa a escalação.
  - **IA assistiva:** `POST /conversas/:id/resumir` e `/sugerir-resposta`.
  - **Vincular condomínio**, **fechar/reabrir**, **apagar** (CASCADE em
    mensagens, SET NULL em chamados).

## Ciclo de sessão e curadoria

- IA resolve → cliente some → após o timeout, `conversas-timeout.job.js` fecha a
  conversa e pede avaliação pelo próprio WhatsApp (1-Ótimo … 4-Ruim).
- Admin pode classificar `qualidade_atendimento` (excelente/boa/aceitavel/ruim).
- `GET /whatsapp/conversas/export` (masterAdmin) gera **NDJSON** com **PII
  scrubbing** (CPF, CNPJ, telefone, email, CEP, RG → tokens) — dataset pronto
  para fine-tuning futuro (Fase 10).

## Vários números e coexistência (25/11/2026)

Migration 108. Base do Tech Provider: cada empresa conecta o próprio número
pelo cadastro incorporado e ganha um token próprio, guardado cifrado em
`whatsapp_contas` (`src/services/whatsapp-cofre.service.js`). Plano e regras
da Meta em [Meta Tech Provider](meta-tech-provider.md).

- **A conversa é do número.** O webhook lê `metadata.phone_number_id` e a
  conversa aberta é procurada por cliente **e** número; a resposta (IA,
  central, avaliação, ação confirmada) sai pelo mesmo número. O mesmo cliente
  em dois números são duas conversas.
- **Credenciais** (`_credenciais` em `evolution.service.js`): número
  conectado → o token dele; número do Railway → o do Railway; sem número → a
  conta `padrao`, senão o Railway. Número desconhecido **não** cai no token de
  ninguém: a mensagem não sai e o log diz.
- **Aviso de sensor** sai pelo número padrão (`numeroPadrao()`), e a janela de
  24 h é contada nesse número. Modelo é da WABA: o `WHATSAPP_TEMPLATE_SENSOR`
  precisa existir na WABA do número padrão.
- **Coexistência — eco cala a IA.** `smb_message_echoes` é a equipe
  respondendo pelo WhatsApp Business do celular: a mensagem entra na conversa
  como saída com `origem = 'celular'`, a ação pendente cai, e a IA fica quieta
  por `whatsapp.coexistencia_pausa_horas` (padrão 12 h), renovadas a cada eco.
  A pausa é conferida antes da IA **e de novo depois**: resposta pronta de uma
  conversa que alguém assumiu nesse meio tempo vai para o lixo.
- **Conectar** (`POST /whatsapp/contas/conectar`,
  `whatsapp-cadastro.service.js`): troca o `code` pelo token, acha o número na
  WABA, `subscribed_apps`, e então `register` com PIN nosso (número novo) **ou**
  — em coexistência — **nada de register** e o pedido de sincronização
  (`smb_app_state_sync` e `history`).
- **Ronda** (`jobs/whatsapp-sync.job.js`, a cada `whatsapp.sync_intervalo_min`,
  padrão 15): refaz a sincronização que falhou, até 5 tentativas em 24 h.
  Passou disso, `ultimo_erro` diz para reconectar pela janela da Meta.
- **`PARTNER_REMOVED`** (a empresa tirou o app pelo celular): os números da
  WABA viram `desconectada` e o token é apagado.
- `history` e `smb_app_state_sync` são só contados no log, como no Petzu.
- **Graph em v27.0** (`WHATSAPP_GRAPH_VERSAO`); era v20.0 fixo.

Teste: `scripts/testes/whatsapp-coexistencia.test.js` (33 casos: cofre,
separação do webhook, eco, dois números, credenciais, PARTNER_REMOVED, ronda,
rotas). ⏳ **Falta:** a central mostrar o eco como "pelo celular".

### Tela "Números do WhatsApp" (03/12/2026)

Configurações › Integrações do **painel novo** (`public/admin.html`; o painel
antigo em `public/legado/` não ganha a tela), só admin master. Código em
`public/admin-whatsapp-contas.js`.

- Lista `whatsapp_contas`: número, nome, Conectado/Desconectado,
  Coexistência/Só API, Padrão, situação da sincronização com o celular
  (tentativas de 5, prazo de 24 h), `ultimo_erro`. Ações: Tornar padrão e
  Desconectar (com confirmação).
- **Conectar WhatsApp Business (coexistência)** abre a janela da Meta pelo SDK
  do Facebook (`FB.login` com o `config_id` de `GET /whatsapp/contas/config`,
  `response_type: code`, `featureType: whatsapp_business_app_onboarding`). O
  `code` vem no callback; `waba_id`/`phone_number_id` vêm pelo `postMessage`
  `WA_EMBEDDED_SIGNUP` (evento `FINISH*`; `CANCEL` diz a etapa, `ERROR` a
  mensagem). Com os dois, `POST /whatsapp/contas/conectar` com
  `coexistencia: true`.
- **Conectar número novo (só API)** é o mesmo caminho sem o `featureType`, e
  pede confirmação: tira o número do celular.
- Faltando variável no servidor (`configuracaoPublica().faltando`), os botões
  ficam desligados e o cartão diz qual falta.
- ⚠️ **Cabeçalhos** (`src/app.js`): CSP libera `connect.facebook.net`
  (script e connect) e `*.facebook.com` (frame e connect), e
  `Cross-Origin-Opener-Policy: same-origin-allow-popups`. Com o padrão do
  helmet (`same-origin`) o popup da Meta perde o vínculo com a página e o
  `FB.login` nunca volta, sem erro nenhum.
- **Na Meta:** o domínio do painel precisa estar em Login do Facebook para
  Empresas › Configurações › "Domínios permitidos para o SDK do JavaScript",
  com "Login com o SDK do JavaScript" ligado. ✅ Feito em 03/12/2026:
  "Entrar com o SDK do JavaScript" **Sim** e `https://telemetria.generalbombas.com/`
  na lista (estavam desligado e vazia).


## Tabelas envolvidas

`clientes_whatsapp` (telefone→condomínio/usuário, tipo B2B/PF),
`conversas_whatsapp` (estado, assumida, aguardando, qualidade, canal),
`mensagens_whatsapp` (direção, ia_categoria, ia_urgencia p1-p4, lida_em, origem),
`whatsapp_contas` (números conectados, migration 108), `chamados`.

## Status atual

Código migrado de Evolution API para **Meta Business API** — pronto, **pendente
configuração** das credenciais Meta. Ver [`../../memory-bank/active-work.md`](../../memory-bank/active-work.md).
