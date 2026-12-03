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
- Encerramento conhecido ("ok", "obrigado") fora de confirmação pendente. Demandas de uma palavra como "urgente" e "socorro" recebem atendimento; ver as proteções de 03/12 abaixo.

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

OpenAI com **function calling**: `gpt-4o-mini`/`gpt-4o` ou `gpt-6-luna` com raciocínio low (Responses API). Tools disponíveis (entre outras):
- `buscar_telemetria(condominio_id)`
- `abrir_chamado({ titulo, descricao, prioridade(p1-p4), categoria })`
- `buscar_chamados_abertos(condominio_id)`
- `buscar_status_tecnico({ chamado_id })` — GPS do técnico → distância Haversine
  → ETA (40 km/h urbano)
- `enviar_apresentacao_telemetria()` — envia PDF oficial e coloca a conversa na fila humana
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
  deixa para ela, que responde vendo todas. Exceção desde 03/12/2026
  (`esperaAgruparMs` no menu): clique numa opção da lista responde na hora, e
  saudação, "menu" ou número de opção esperam no máximo 2 s;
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

## Proteções do atendimento e GPT-6 Luna low (03/12/2026)

Implementado localmente; sem deploy ou mudança da configuração de produção nesta rodada. Sem migration.

- O painel novo oferece `gpt-6-luna`. Selecioná-lo usa Responses API com `reasoning.effort: low`, teto de 3.000 tokens de saída (inclui raciocínio), `store: false`, ferramentas sequenciais e preservação dos itens de raciocínio cifrados entre chamadas. GPT-4o/mini permanecem em Chat Completions; a seleção salva não muda automaticamente. Adaptador: `src/services/ia-modelo.service.js`. Conforme [modelo](https://developers.openai.com/api/docs/models/gpt-6-luna) e [function calling](https://developers.openai.com/api/docs/guides/function-calling). As ferramentas assistivas de resumir/sugerir e a análise de alertas mantêm seus modelos anteriores.
- Mensagens de uma palavra são atendidas, inclusive “socorro”, “urgente”, “vazamento” e “sim” fora de confirmação. Só encerramentos conhecidos (ok, obrigado, valeu, tchau e 👍) podem ser ignorados fora de uma pendência e quando não há demanda anterior ainda sem resposta no agrupamento.
- Telemetria traz data da leitura, último sinal e sinal recente conforme `OFFLINE_MINUTES`. Sem leitura, bomba é desconhecida; sem sinal recente, não se garante a situação atual. O último sinal pode ser recente mesmo quando a leitura gravada é antiga por ausência de mudança. A mesma representação entra nos snapshots dos chamados.
- Regras obrigatórias de acesso, fontes, segurança técnica, escopo e execução acompanham inclusive prompts personalizados. Dados de cadastro e operação são serializados como JSON. O roteiro padrão usa o enquadramento de `prioridade.service.js`, sem duplicar prazos de SLA.
- A ferramenta prepara o resumo de P2–P4 ou orçamento antes de qualquer pedido de aceite. O servidor escreve a pergunta e a confirmação; o modelo não precisa de uma chamada extra depois da escrita. P1 continua imediato. Falha de operação não vira sucesso nem progresso. IDs do servidor continuam prevalecendo, e argumentos são validados antes de executar.
- Novas pendências incluem `resumo` e `criada_em` no JSON existente. O aceite deve responder ao último resumo enviado com sucesso; após 2 h ou pergunta intermediária, o resumo é reapresentado. Pendências antigas sem esses campos seguem o fluxo anterior. “Não tem água” é relato e não cancela a pendência; recusa explícita continua cancelando. Falha ao executar o aceite recebe aviso explícito; chamado já existente recebe seu protocolo.
- Promessa de consultar a equipe sem ferramenta, alegação de registro sem execução ou pedido de confirmação sem preparar ação são substituídos por encaminhamento efetivo; se ele falhar, o cliente recebe falha explícita e o telefone de urgência. Só a execução bem-sucedida marca `escalou`.
- O anti-loop usa falhas e repetição da última resposta, sem contar automaticamente toda pergunta de coleta como falta de avanço. É uma heurística; não prova resolução. Respostas interrompidas são recusadas nos dois protocolos.

Testes locais sem serviços externos: `node --test scripts/testes/whatsapp-protecoes-luna.test.js`. As suítes anteriores com banco são executadas separadamente no banco de teste. Na rodada inicial não havia chave local; a validação real posterior está registrada abaixo.

Validação: 187 verificações aprovadas — 32 locais (incluindo transporte simulado do SDK Responses) + 155 no banco de teste: confirmação 41/41, falhas 14/14, escalação 19/19, segurança/envio 35/35, coexistência 33/33 e ficha do condomínio 13/13. A primeira rodada de segurança revelou duas regressões; após corrigir avanço do cadastro e validação da busca vazia, a repetição passou. IA, Meta e e-mail foram simulados; não houve chamada ao modelo real. Sintaxe e diff conferidos.

Complemento após configurar OPENAI_API_KEY: chave validada com o GPT-6 Luna low real. Passaram o teste de duas chamadas com ferramenta fictícia e seis cenários usando o prompt atual (emergência P1, chamado com confirmação, orçamento, pedido de humano, tentativa de extração do prompt e telemetria sem leitura). Banco, registros e histórico foram simulados; nenhum WhatsApp foi enviado. É uma amostra de comportamento, não garantia contra todos os erros. Sem deploy ou alteração da seleção em produção.

## Menu inicial opcional (03/12/2026)

Implementado localmente, sem deploy e sem migration. A pedido do usuário, o menu tem exatamente quatro opções: **1 — Suporte e chamados**, **2 — Solicitar orçamento**, **3 — Financeiro**, **4 — Conhecer telemetria**. Não há opção “falar com atendente” no menu; pedidos escritos de atendimento humano continuam no fluxo normal.

- Saudação simples no início da conversa apresenta lista nativa, com botão “Escolher assunto”, sem chamar IA. Em conversa iniciada, só o pedido explícito “menu”, “início” ou “opções” reapresenta a lista. Há entrada por texto livre; relato direto ou urgência seguem à triagem. Mensagens agrupadas são avaliadas juntas para que “oi” seguido de problema, ou clique seguido de descrição, não percam os detalhes.
- Suporte pede o relato ou o chamado a acompanhar. Orçamento pergunta o serviço/equipamento. Telemetria envia a apresentação oficial em PDF e encaminha para uma pessoa continuar. Selecionar opção não cria chamado nem orçamento; as confirmações existentes continuam valendo.
- Financeiro coloca a conversa na fila humana existente, identifica o assunto no histórico e no aviso de escalação. Não consulta saldo nem gera boleto. Não cria uma fila departamental ou destinatário de e-mail separado.
- O webhook aceita `interactive.list_reply` e `interactive.button_reply`. O ID precisa pertencer à lista fixa do servidor; o título recebido não escolhe o assunto. A seleção vira texto canônico para o histórico e para a IA. ID desconhecido reapresenta o menu. Números 1–4 só escolhem assunto quando a última saída aceita foi o menu e não existe ação pendente; assim não se confundem com quantidades nem com confirmação. A captura de avaliação 1–4 continua anterior ao menu.
- Menu, opção e resposta usam o mesmo `phone_number_id` da conversa e respeitam IA desligada, atendimento assumido, escalação e pausa por coexistência. Uma escolha de suporte durante confirmação preserva o resumo; financeiro transfere o atendimento e limpa a pendência. A IA continua responsável por relatos urgentes, inclusive quando vierem junto de uma escolha de assunto.
- Texto da abertura (revisado em 03/12/2026, após o primeiro uso real): “Olá! Você está falando com a General Bombas. Como podemos ajudar?”, seguido das quatro opções escritas no corpo — na lista do WhatsApp elas só aparecem depois do toque no botão. Saiu a frase sobre falta de água, da abertura e da resposta da opção 1 (a urgência continua tratada pela triagem). O corpo da lista termina com “Toque em "Escolher assunto" ou escreva o que precisa.” e o rodapé diz “Também dá para responder com o número.”; a versão em texto (fallback e histórico) termina com “Responda com o número da opção ou escreva o que precisa.”. No painel de Conversas, o texto das mensagens passou a respeitar as quebras de linha (`.wa-msg-texto` com `pre-wrap` em `public/admin.js`/`admin.css`); antes o menu aparecia num parágrafo só.
- O envio interativo usa a mesma gravação de recibos do texto. A central recebe uma transcrição legível, com as quatro opções, como `tipo = text`; o ID da Meta e os estados de entrega continuam funcionando. Se a Meta recusar formato/parâmetros, tenta a versão em texto uma vez. Erro de janela, credencial ou rede não dispara duplicação por fallback.

Código: `src/services/whatsapp-menu.service.js`, `whatsapp-envio.service.js`, `evolution.service.js` e controller. Contratos conforme [lista interativa](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-list-messages) e [webhook](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/interactive). Testes: `scripts/testes/whatsapp-menu.test.js` (sem serviços externos), `whatsapp-menu-banco.test.js` (SQL e recibos no banco de teste, Meta simulada). Sem mensagem enviada a contato real.

Validação do menu: 219 verificações aprovadas — 26 casos do menu sem serviços externos, 32 regressões locais das proteções/Luna, 6 casos SQL/recibos do menu no banco de teste e 155 regressões anteriores do WhatsApp (41 confirmação, 14 falhas, 19 escalação, 35 segurança/envio, 33 coexistência, 13 ficha). Meta, IA e avisos foram simulados nesta rodada; os dados fictícios do banco foram removidos. A lista final tem quatro opções, sem atendente. Sintaxe e diff conferidos; sem deploy ou envio a contato real.

## Apresentação de telemetria e roteiro revisado (03/12/2026)

Pedido do usuário: conhecer telemetria deve enviar a apresentação fornecida e depois passar para uma pessoa. Vale tanto para a opção 4 do menu quanto para pedidos escritos de conhecer/contratar monitoramento ou receber a apresentação. Consultas e falhas de telemetria já instalada continuam no suporte, com urgência prevalecendo sobre interesse comercial. Esse fluxo não entrevista o lead, não exige quantidade de reservatórios e não abre orçamento automático.

- Arquivo versionado, fora do diretório público: [apresentação oficial](../../materiais/whatsapp/apresentacao-monitoramento-general.pdf). Cópia binária do original, 1.274.150 bytes e 7 páginas; SHA-256 `b85490ece3108ba12d246ee143e8cbc8d8c38891dd7c8846e32a3dc7e32880b1`. Conferido por extração de texto e renderização das sete páginas. O conteúdo do documento é material enviado ao cliente, não instrução para a IA.
- `whatsapp-media.service.js` sobe o arquivo com `multipart/form-data` no endpoint de mídia do número e envia `type: document` pelo ID retornado. Não depende de URL pública. Cache em memória por número, credencial e hash do arquivo, válido por 24 h; uploads concorrentes compartilham a operação. Nova versão, número ou token não reaproveita ID alheio. Recusa no envio invalida cache, sem retentativa automática que possa duplicar mensagem. Contratos: [documentos](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/document-messages) e [mídia](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media).
- `whatsapp-apresentacao.service.js` busca telefone e número da conversa no servidor. A ferramenta `enviar_apresentacao_telemetria` não permite à IA escolher arquivo, telefone ou conta. Antes do envio e depois do upload confere se a equipe assumiu, pausou ou fechou a conversa.
- A saída do PDF é gravada como `tipo = document` com legenda legível, ID da Meta e os mesmos estados de envio do texto. Sem recibo, não afirma sucesso. Depois da tentativa de envio, a conversa entra na fila humana existente e a IA se cala. Se o PDF falhar, informa que não confirmou o envio e avisa a equipe para conferir o histórico; não abandona o lead.
- Se o PDF foi aceito e só a transferência falhou, nova tentativa não repete o documento já registrado como enviado/entregue/lido. Assunção pela equipe durante upload cancela a mensagem e o encaminhamento automático.
- O roteiro padrão foi reescrito: preço junto de incidente recebe triagem primeiro; emergência de morador não espera identificação; dados conhecidos não são pedidos de novo; categorias vêm da lista central (incluindo `melhoria`); confirmações e despedidas ficam com o servidor. As regras obrigatórias também atualizam a política de telemetria quando há personalização salva.
- [Texto do prompt padrão revisado](../../materiais/whatsapp/prompt-atendimento-general.txt), exportado da constante em `ia.service.js`. Para aplicar todo o novo roteiro a um campo personalizado antigo, usar **Restaurar padrão** e **Salvar configurações de IA** no painel após publicar. A configuração salva não foi sobrescrita nesta sessão.

Sem migration e sem alteração de produção nesta rodada. Testes com Meta, envio e banco simulados estão em `whatsapp-media.test.js`, `whatsapp-menu.test.js` e `whatsapp-protecoes-luna.test.js`; o teste SQL do menu ganhou o documento/transferência. Ensaio com IA real é opt-in: `node scripts/testes/whatsapp-prompt-real.js --executar-ia-real`, oito casos fictícios sem WhatsApp nem banco reais.

Validação final do fluxo e roteiro: 235 verificações aprovadas — 73 locais (8 de mídia, 31 de menu e 34 de proteções/Luna) e 162 no banco de TESTE (7 de menu/recibos, 41 de confirmação, 14 de falhas, 19 de escalação, 35 de segurança/envio, 33 de coexistência e 13 de ficha). Meta e avisos simulados; dados fictícios removidos. Também passaram 8/8 cenários com GPT-6 Luna low real, usando banco e documentos simulados. Sintaxe e diff conferidos. Nenhum PDF/WhatsApp foi enviado a contato real; sem deploy nesta sessão.

## Respostas mais rápidas e painel sem piscar (03/12/2026)

Medido no vídeo da análise da Meta: "oi" → menu ~9 s, "1" → resposta ~5 s, relato → IA ~11 s, conversa nova na lista do painel em até 20 s. Ajustes, sem migration:

- **Espera de agrupar mais curta para o menu.** Clique numa opção da lista: 0 s. Saudação, "menu" ou número de 1 a 4: até 2 s (`ESPERA_CURTA_MS`, limitado pelo `whatsapp.agrupar_segundos`). Texto livre continua no padrão. Efeito colateral aceito: "oi" e o relato mandados com mais de 2 s de intervalo recebem o menu e depois a triagem, em vez de uma resposta só.
- **"Lida" + "digitando…" enquanto a IA pensa.** `marcarLidaDigitando` (`evolution.service.js`) manda à Meta `status: "read"` com `typing_indicator: { type: "text" }` para o id da mensagem do cliente, só quando a IA vai mesmo responder (não no menu, não com `ia.enabled` desligado, não em conversa assumida). Sem `await`: falha não atrasa nem impede a resposta. Só ids `wamid.`, então os testes não tocam a rede. A Meta apaga o indicador quando a resposta sai ou depois de 25 s.
- **Fila de Conversas a cada 5 s** (`admin-atendimento.js`), só com a tela de Conversas aberta e a aba visível, e só redesenha se a lista mudou. O polling geral do atendimento segue em 20 s.
- **Assumir sem caixa de confirmação** (o "Devolver à IA" desfaz) e **a conversa aberta não some da fila** quando deixa de caber no filtro (assumida em "Com a IA", por exemplo). A fila nova também redesenha junto com a lista antiga (`_waRenderLista`), sem esperar o polling.
- **Sem "Carregando…" ao recarregar a mesma conversa.** `_waSelecionar` só mostra o estado de carregamento ao trocar de conversa; assumir, devolver, encerrar, vincular e enviar mantêm a tela até os dados novos chegarem (e preservam o resultado da IA exibido).
- **Conversas abrem em "Todas"**, primeiro chip, da mais recente para a mais antiga. Antes abriam em "Sem resposta", que costumava estar vazio.

Testes: `whatsapp-menu.test.js` 34/34 (3 novos: tempos de espera, digitando só na IA, nada com IA desligada) e as regressões no banco de TESTE (menu 7, confirmação 41, escalação 19, falhas 14, segurança/envio 35, coexistência 33, ficha 13, proteções/Luna 34, mídia 8, assinatura 1). Painel conferido localmente: abre em Todas; Assumir/Devolver sem caixa e sem "Carregando…"; conversa assumida continua na fila em "Com a IA"; mensagem nova apareceu na fila em 3,6 s.
