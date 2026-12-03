---
tags:
  - projeto
  - fluxo
aliases:
  - Meta Tech Provider
  - Aprovação WhatsApp
  - Privacidade e Exclusão
---
# Meta: preparação para Tech Provider

## Situação em 24/11/2026

- Portfólio empresarial General Bombas: `2878574109191669`.
- App General Bombas Telemetria: `1164344609652756`.
- Adesão: Tech Provider independente. A verificação empresarial foi enviada e o painel mostrou **Em análise**; isso não equivale à aprovação.
- Categoria gravada: **Negócio e Páginas**.
- Ícone: marca existente `public/logo-menu.png` (1024 × 1024), enviada pela interface da Meta.
- Páginas aprovadas pelo usuário, publicadas pelo commit `8f212a8` e URLs de privacidade/exclusão salvas na Meta em 24/11/2026. As três URLs (HTMLs e CSS) responderam HTTP 200 em produção.
- Nenhuma permissão avançada foi concedida nesta preparação; nenhum token foi gerado.

## Páginas públicas preparadas

| Arquivo | URL após publicação |
|---|---|
| `app/public/privacidade.html` | `https://telemetria.generalbombas.com/app/privacidade.html` |
| `app/public/exclusao-de-dados.html` | `https://telemetria.generalbombas.com/app/exclusao-de-dados.html` |
| `app/public/privacidade.css` | estilo comum |

Usam o caminho estático público `/app` já existente em `src/app.js`.
Não criar uma liberação geral de HTML por `/static`: esse bloqueio protege
as páginas de painel. As páginas legais não carregam JavaScript, não fazem
requisições ao banco, não registram service worker e não pedem autenticação.
Navegação HTML e o prefixo `/app` já seguem rede no SW existente.

O texto descreve o uso real da Meta e OpenAI no atendimento, os dados de
telemetria/manutenção, acesso da equipe humana, fornecedores e o canal para
direitos. A configuração **padrão** de retenção das conversas encerradas é
365 dias; isso foi conferido no código de `conversas-cleanup.job.js`, **não**
na configuração efetiva de produção. Não prometer que todo registro é
apagado em 365 dias nem que o mascaramento de exportações equivale a
anonimização irreversível.

### Revisão antes da publicação

- Confirmar que `comercial@generalbombas.com`, também usado na landing,
  recebe e encaminha pedidos de privacidade. Os contratos antigos trazem
  `.com.br`; não copiar esse sufixo sem conferir.
- Confirmar o prazo de retenção efetivo, rotina de backups e os responsáveis
  por atender solicitações. As páginas não criam uma rotina automática de
  exclusão ou um cargo de encarregado.
- Revisar as responsabilidades controlador/operador para a contratação com
  clientes e as condições aplicáveis aos fornecedores.
- Publicar só a alteração revisada; o checkout já continha várias mudanças
  de outros trabalhos. Não fazer push ou deploy desse conjunto por acidente.
- Conferir as duas URLs públicas por HTTPS, sem login, e só então cadastrá-las
  na Meta. **Não cadastrar uma URL futura ou uma página inacessível.**

## Dois vídeos reais para a análise

A Meta exige evidência separada para cada permissão. A documentação aceita o
painel **API Setup** para demonstrar envio de mensagem e o **WhatsApp Manager**
para demonstrar criação de modelo. Não é necessário inventar uma interface
que o sistema ainda não oferece.
Fonte: [Meta — WhatsApp app review](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review/).

### Antes de gravar

1. Usar um destinatário de teste próprio ou da equipe, autorizado e cadastrado
   na lista de teste da Meta. O usuário informou e confirmou um destinatário no chat; número validado por código no WhatsApp em 24/11/2026.
2. Preparar uma conta/número de teste do WhatsApp na Meta e abrir o WhatsApp
   do destinatário para mostrar a chegada. A criação do app não configurou
   automaticamente as variáveis `WHATSAPP_*` do Railway.
3. Confirmar acesso de admin/desenvolvedor à conta e ao app.
4. Usar dados fictícios, como **Condomínio Demonstração** e **Reservatório A**.
   Mostrar o nome do app, a ação, o resultado e o contexto na mesma gravação.
5. Ocultar tokens, chave secreta, códigos de login e conversas de clientes.
   Não fabricar mensagens, telas ou aprovações. Usar gravação de tela real,
   não uma apresentação ou sequência de screenshots.
6. Não mostrar nem alegar cadastro incorporado ou múltiplas contas de
   WhatsApp como funcionando: o gateway atual usa um número e token globais.
   A integração de clientes de outras empresas precisa ser implementada e
   validada antes de operar em escala como Tech Provider.

### Vídeo 1 — `whatsapp_business_messaging`

Sugestão: 45–90 segundos, suficiente para mostrar o fluxo completo.

1. Mostrar o app **General Bombas Telemetria** e a conta/número de teste.
2. Se a integração com a central já estiver funcionando, abrir uma conversa
   de teste na central e enviar uma resposta. Como alternativa aceita pela
   Meta, usar o envio demonstrativo do painel **API Setup**.
3. Mensagem de teste, quando for texto livre dentro da janela permitida:
   **Olá! Esta é uma demonstração do atendimento da General Bombas.
   Sua solicitação de manutenção foi recebida.**
   Fora da janela, usar um modelo permitido no ambiente de teste, como o
   `hello_world` disponível no painel, sem tentar forçar texto livre.
4. Mostrar a resposta de sucesso e, no WhatsApp do destinatário, a mensagem
   recebida. Deixar o texto legível por alguns segundos.
5. Se a central estiver ligada, mostrar também a resposta do destinatário
   chegando na central. Não alegar um recebimento que ainda não foi testado.

Narração sugerida:

> Este é o General Bombas Telemetria. Usamos o WhatsApp para atender solicitações
> de manutenção e comunicar ocorrências operacionais. Nesta conta de teste,
> vou enviar uma mensagem a um número autorizado. A mensagem foi aceita pela
> plataforma e apareceu no WhatsApp do destinatário.

Texto-base para o pedido da permissão — usar somente com a gravação real:

> General Bombas Telemetria provides WhatsApp customer support for building
> maintenance and water-system monitoring. We request whatsapp_business_messaging
> to receive customer requests and send service replies and operational
> notifications from an authorized WhatsApp business phone number. The recording
> shows a real message being sent and received by our authorized test recipient.
> We do not request access to unrelated business assets.

### Vídeo 2 — `whatsapp_business_management`

Sugestão: 60–120 segundos, em arquivo separado.

1. Mostrar o app/conta e abrir **WhatsApp Manager → Modelos de mensagem**.
2. Criar um modelo de **Utilidade**, idioma **Português (Brasil)**.
3. Nome: `alerta_sensor_sem_comunicacao`.
4. Corpo:

> Alerta automático — {{1}}: o sensor do {{2}} parou de enviar leituras.
> Um chamado foi aberto e nossa equipe já foi avisada.

5. Exemplos: `{{1}}` = **Condomínio Demonstração**;
   `{{2}}` = **Reservatório A**. Não usar dados reais de cliente.
6. Revisar e enviar o modelo; mostrar o registro na lista com seu status real.
   **Em análise** é diferente de **Aprovado**.
7. Não enviar a mesma criação repetidamente se o modelo já existir.
   Se já existir, demonstrar uma criação legítima de um modelo de teste com
   nome distinto e conteúdo de utilidade que corresponda ao uso pretendido.

Narração sugerida:

> Neste fluxo gerenciamos um modelo de aviso operacional. Seleciono Utilidade
> e Português do Brasil, preencho o texto e adiciono exemplos fictícios. Envio
> o modelo para análise e mostro o registro criado no WhatsApp Manager.

Texto-base para o pedido da permissão — usar somente com a gravação real:

> We request whatsapp_business_management to manage the WhatsApp business assets
> and message templates needed for our maintenance-support service. Templates
> are used for operational notifications, such as a monitoring sensor losing
> communication. The recording demonstrates creating a utility message template
> in WhatsApp Manager with fictional sample parameters and shows its resulting
> review status. Access is limited to assets explicitly authorized by the business.

### Ligar o aviso ao backend depois da aprovação do modelo

- `WHATSAPP_TEMPLATE_SENSOR=alerta_sensor_sem_comunicacao`
- `WHATSAPP_TEMPLATE_IDIOMA=pt_BR`
- Completar `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` e
  `WHATSAPP_VERIFY_TOKEN` pelo fluxo seguro de credenciais.
- Conferir o webhook de produção `/whatsapp/webhook` e a assinatura dos
  eventos antes de conectar tráfego real. O controller atual valida o desafio
  GET, mas o POST não valida a assinatura `X-Hub-Signature-256`.
- O gateway ainda fixa Graph API `v20.0`; conferir uma versão suportada na
  documentação atual antes da ligação em produção.
- Nenhuma dessas variáveis foi alterada nesta preparação.

## Coexistência — o número da equipe continua no celular

Decidido em 25/11/2026: o número principal da General Bombas (o que a equipe
já usa no **WhatsApp Business** do celular) entra por **coexistência**. A
equipe segue atendendo pelo app e a IA responde pela Cloud API, no mesmo
número. Base: o caminho já percorrido no projeto do pet shop (Petzu), onde a
coexistência funcionou de ponta a ponta em 25/10/2026.

**Por que isso exige Tech Provider:** a coexistência só entra pelo cadastro
incorporado, e a Meta só o libera para Solution Partner ou Tech Provider
("You must already be a Solution Partner or Tech Provider"). Não existe pelo
painel de desenvolvedor.

### Situação na Meta (conferida no painel em 25/11/2026)

- **A integração como Tech Provider independente já foi iniciada:** Casos de
  uso › Conectar no WhatsApp › Torne-se um Provedor de Tecnologia mostra
  "Fazer a integração como um Provedor de Tecnologia independente — 0 de 2
  etapas" (1. Verificação da empresa, 2. Análise do app). No Petzu, **foi este
  passo não iniciado que trancou o cadastro por três semanas**; aqui já está
  feito.
- A mesma página oferece **"Cadastro incorporado hospedado pela Meta — Gerar
  link"**: a Meta hospeda a janela e o cliente só abre o link. Pode dispensar
  a tela própria com o SDK do Facebook. **Não confirmado:** como o token e a
  WABA do cliente chegam ao servidor nesse modo (evento `account_update` /
  `PARTNER_ADDED`, troca de código ou acesso compartilhado ao usuário do
  sistema). Ler a doc da Meta antes de escolher.
- **Divergência a conferir:** essa página marca a Análise do app como "Em
  análise", mas Analisar › Análise do app › Envios mostra o rascunho **Não
  enviado** (as três permissões, uso permitido sem preencher). O que vale é a
  lista de envios.

### Situação na Meta (conferida no painel em 26/11/2026)

- **Conta de desenvolvedor destravada:** a tela "Confirmação de conta
  necessária" (atividade incomum) foi resolvida pelo usuário e o painel do app
  voltou a abrir.
- **Webhook do app (Whatsapp Business Account, v27.0):** assinados em 26/11
  **`history`**, **`smb_app_state_sync`** e **`smb_message_echoes`**, além dos
  que já estavam (`messages`, `account_alerts`, `account_review_update`,
  `account_update`). Conferido recarregando o painel. Regra 5 abaixo cumprida
  antes de conectar o número. `message_echoes` (sem `smb_`) **não** foi
  assinado: é outro campo, e o código trata o `smb_message_echoes`. Com o app
  não publicado só chegam webhooks de teste do painel.
- **Tech Provider:** continua 0 de 2 etapas (verificação da empresa em análise;
  análise do app com envio **Não enviado**).
- **Cadastro incorporado:** nenhuma configuração do Login do Facebook para
  Empresas criada (sem `config_id`). O configurador avisa que não dá para
  integrar clientes antes da verificação da empresa, nem em produção antes da
  análise do app; a integridade está liberada ("Sua empresa foi autorizada a
  continuar com a integração"). Lista de domínios do SDK do JavaScript ainda
  sem `telemetria.generalbombas.com` (só precisa se for a janela própria).
- **Business Suite:** WABA General Bombas em análise, número +55 11 92209-3834
  **Pendente**, **nenhuma forma de pagamento**, moeda e endereço vazios na
  conta de mensagens. A Meta separou "Conta do WhatsApp" (o número) de "Conta
  de mensagens" (modelos e pagamento). Usuário é o único administrador do
  portfólio.

### Situação na Meta (conferida no painel em 27/11/2026)

Conferida no navegador embutido do app (tem a sessão da Meta; o Chrome da
extensão está deslogado). **Única mudança:** o modelo
`alerta_sensor_sem_comunicacao` (Utilidade, Portuguese BR) está **Ativo**. O
resto segue como em 26/11:

- Número +55 11 92209-3834 **Pendente**; WABA General Bombas com status da
  conta "Análise em andamento".
- Verificação da empresa **Em análise** (Central de Segurança: "deverá levar
  aproximadamente 2 dias úteis").
- Análise do app **Não enviado** (as três permissões no rascunho). Não
  conferido se a chamada de teste do `whatsapp_business_management` já conta
  (estava 0 de 1).
- Ainda **nenhuma forma de pagamento**: com o modelo ativo, o aviso de sensor
  fora das 24 h depende de `WHATSAPP_TEMPLATE_SENSOR` e
  `WHATSAPP_TEMPLATE_IDIOMA=pt_BR` no Railway, do número registrado e do
  cartão.
- A Meta passou a mostrar um aviso de reserva de nome de usuário (BSUID).
  Fechado sem reservar.
- **Railway (27/11):** `WHATSAPP_TEMPLATE_SENSOR=alerta_sensor_sem_comunicacao`
  e `WHATSAPP_TEMPLATE_IDIOMA=pt_BR` colocadas pelo usuário no serviço web
  (valores conferidos no painel); redeploy Online, `/login` 200, GET do
  webhook com token errado 403. `WHATSAPP_PHONE_NUMBER_ID` segue **fora**, de
  propósito, até o número ser registrado: sem ele o gateway não se considera
  configurado e nenhum envio sai.
- **Bloco do `whatsapp_business_management` ✅ completo** (a chamada de teste
  passou a contar).
- **Bloco do `whatsapp_business_messaging`, textos colados e salvos (27/11),
  conferido recarregando:** chamada de teste ✅ e descrição de uso ✅; faltam o
  vídeo 1 e o aceite de conformidade. Ao clicar em "Começar" a Meta gera uma
  sugestão de IA (promete mídia e lembretes que o sistema não tem):
  **descartada**, como no management. Textos usados:
  - Descrição do negócio: *General Bombas is a Brazilian building-maintenance
    company that services and remotely monitors water pumps and reservoirs in
    residential condominiums.*
  - Descrição de uso: plataforma interna; número próprio verificado; (1) recebe
    mensagens de síndicos e moradores; (2) responde dentro da janela de 24 h
    pelo assistente automático (que abre chamado) ou por alguém da equipe na
    central; (3) modelos de Utilidade fora das 24 h só para alertas do próprio
    equipamento; sem marketing; o vídeo mostra o destinatário de teste
    escrevendo primeiro e a resposta dentro das 24 h; dados fictícios.
    ⚠️ **O vídeo 1 precisa bater com o item 2:** se a resposta gravada sair
    pelo painel da Meta e não pela central, ajustar o texto antes de enviar.

### Vídeo 2 gravado e Análise do app em rascunho (26/11/2026)

- **Modelo criado de verdade:** `alerta_sensor_sem_comunicacao`, Utilidade,
  **Portuguese (BR)**, corpo e exemplos fictícios do roteiro acima, na WABA
  General Bombas. Status **Em análise** → **Ativo** em 27/11. Atenção: o formulário abre em
  **English**; trocar o idioma antes de preencher (o backend manda `pt_BR`).
  Aprovado → `WHATSAPP_TEMPLATE_SENSOR` e `WHATSAPP_TEMPLATE_IDIOMA=pt_BR` no
  Railway. Regravar exige outro nome (não há dois modelos com o mesmo nome).
- **Vídeo 2 gravado pelo usuário** (não pelo agente: o controle do Chrome pela
  extensão aparece na tela e pode parecer automação montada). Original em
  `Vídeos\Gravações de Tela\Gravação de Tela 2026-11-26 112413.mp4`; editado
  em `Video 2 - whatsapp_business_management (editado).mp4` (1 min 40 s, mp4
  H.264, sem áudio). Edição: abertura de 4 s, legendas em inglês por etapa,
  etiqueta fixa com app e permissão, último quadro 5 s a mais e **notificação
  do Outlook borrada** (~42–49 s, mostrava o assunto de um orçamento com nome
  de condomínio cliente). Ferramenta: ffmpeg do pacote `imageio-ffmpeg`
  (`pip install --user`), filtros `drawtext` com `textfile=` e `expansion=none`.
- **Formulário da Análise do app (rascunho salvo, não enviado):**
  `public_profile` concluído; `whatsapp_business_management` com descrição do
  negócio, descrição de uso (escrita por nós, em inglês — a sugestão de IA da
  Meta foi descartada por prometer relatórios e QR codes que o app não tem),
  vídeo 2 e aceite de conformidade (marcados com autorização do usuário).
  Chamada de teste feita em 26/11 (`GET /2213340445927035/phone_numbers`
  pelo Explorador da Graph API, token do app com as duas permissões; a WABA
  General Bombas não responde a esse token, que só enxerga a conta de teste);
  o formulário pode levar 24 h para sair de 0 de 1. `whatsapp_business_messaging`
  em branco (espera o vídeo 1). O upload só aceita arquivo da pasta do
  projeto: copiar, subir e apagar a cópia.
- **Tratamento de dados (✅ 26/11):** operadores **OpenAI** e **Railway**
  (serviços de TI/nuvem, Estados Unidos — região do Railway não conferida);
  responsável GENERAL BOMBAS ENGENHARIA DA MANUTENCAO E SERVICOS LTDA, Brasil;
  pedidos de segurança nacional em 12 meses: **Não**; processos: análise de
  legitimidade, contestar pedidos ilegais e minimização (sem registro formal).
  Respostas sobre autoridades dadas pelo usuário.
- **Instruções para o analista (✅ 26/11):** exigiu plataforma no app —
  adicionada **Site** `https://telemetria.generalbombas.com/` em Configurações
  › Básico. Texto em inglês: painel interno com login próprio, sem Login do
  Facebook (respondido **Não**); os vídeos mostram cada permissão; dados de
  exemplo fictícios. O item 2 já descreve o vídeo 1 (cliente escreve, servidor
  responde na janela de 24 h) — conferir se bate com a gravação quando existir.
- **Visão geral do pedido em 26/11:** ✅ Configurações do app, Tratamento de
  dados e Instruções; ⏳ Verificação (empresa em análise) e Uso permitido
  (chamada de teste contando + bloco do messaging).

### Situação na Meta (conferida no painel em 03/12/2026)

- **Verificação da empresa: Verificada** (Central de Segurança, "Verificada
  originalmente em 02/12/2026"), depois de duas recusas pelo documento de
  identidade.
- **Número +55 11 92209-3834: Pendente** por falta de registro — a dica do
  status diz "Registre este número de telefone usando a API de registro". Não é
  o nome de exibição (Perfil sem análise). Como o número entrou pela Etapa 2
  (regra 1 abaixo), **não** vamos chamar `/register`: decidido refazer em
  coexistência — tirar da WABA e conectar pela janela do cadastro incorporado,
  só depois que a tela do admin estiver no ar.
- **Cadastro incorporado: configuração criada.** Login do Facebook para
  Empresas › Configurações › "Cadastro incorporado WhatsApp", variação
  **Cadastro incorporado do WhatsApp**, produto **WhatsApp Cloud API** (sem a
  API de Mensagens de Marketing, que a Meta marca junto), token **Nunca**
  expira, ativo Contas do WhatsApp, permissões `whatsapp_business_management` +
  `whatsapp_business_messaging`. **`config_id` = `1608098127750200`.**
- **Análise do app:** segue Não enviada (falta o vídeo 1, que depende do número).

### O cartão não é pré-requisito da aprovação (Petzu)

No Petzu a ordem foi: verificação da empresa → Tech Provider declarado e
verificação de acesso enviada (02/10) → vídeos e Análise do app enviados
(09/10) → Análise do app aprovada (23/10) → Tech Provider aprovado (26/10) →
**cartão só em 19/11**, para o número de avisos iniciar conversa. Ou seja:

- **Forma de pagamento não trava Tech Provider nem a Análise do app.** Ela só
  é exigida para a **empresa iniciar** conversa (modelo, aviso de sensor,
  `hello_world` pelo número real).
- **Vídeo 1 sem cartão:** o cliente manda a mensagem primeiro (lá, pelo
  WhatsApp Web pessoal) e o sistema responde dentro da janela de 24 h, pelo
  número **já registrado**. Aqui a trava do vídeo 1 é o número
  +55 11 92209-3834 seguir **Pendente** (Registrar desativado enquanto a WABA
  está em análise), não o cartão.
- **Análise do app aprovada não destravou o cadastro incorporado** no Petzu:
  a janela seguiu "não pode integrar clientes no momento" e "Criar
  configuração" só oferecia "Geral" até sair a verificação de acesso de Tech
  Provider, três dias depois.
- A verificação de acesso ficou "Em análise" por mais de três semanas; o
  chamado no Suporte Direto (Dev: Onboarding) só teve resposta de robô.

### Regras (aprendidas no Petzu)

1. **O número da coexistência NUNCA entra pela Etapa 2 ("Adicionar número").**
   Esse caminho tira o número do app do celular, que foi o que aconteceu com o
   +55 11 92209-3834. O número da equipe entra **só pela janela do cadastro
   incorporado**: o dono escolhe "Crie um novo número", digita o número que já
   está no app, a Meta reconhece o perfil do WhatsApp Business e mostra um QR
   code para ler no app (Menu › Conta › Plataforma). "Use a display name with a
   virtual number instead" **não** é coexistência.
2. O número precisa estar no **WhatsApp Business** (não no WhatsApp comum),
   versão 2.24.17 ou mais nova.
3. **Não chamar `/register`** para o número da coexistência (a doc da Meta manda
   pular).
4. `POST /{waba_id}/subscribed_apps` com o token do cliente.
5. Assinar no app, além de `messages`: **`smb_message_echoes`**, **`history`** e
   **`smb_app_state_sync`**.
6. **Em até 24 h** da conexão, pedir a sincronização de contatos e histórico
   (SMB App Data API, `sync_type` `smb_app_state_sync` e `history`). Sem isso a
   Meta desconecta. **Só dá para pedir uma vez** ("You can only perform this
   step once"): se os campos do item 5 não estiverem assinados antes, o
   histórico se perde e só volta desconectando e passando pela janela de novo.
7. **Eco = humano respondeu pelo celular → a IA pausa naquela conversa.** Sem
   isso as duas respondem. No Petzu a pausa dura 12 h, cada eco renova o prazo,
   e a resposta da IA que ficou pronta depois de um humano assumir vai para o
   lixo.
8. **Configuração do cadastro incorporado:** usar a variação **"Cadastro
   incorporado do WhatsApp"** com token de usuário do sistema que **nunca
   expira**. Se "Criar configuração" só oferecer "Geral", ou o modelo fixar
   token de **60 dias**, não seguir: no Petzu isso foi sintoma da integração de
   Tech Provider ainda não iniciada. O editor da configuração pede os produtos
   de novo (irreversível): não mexer numa configuração pronta.
9. Limites do app no modo coexistência: somem mensagem temporária,
   visualização única, localização ao vivo e listas de transmissão; 20
   mensagens/s no número.
### Situação na Meta (conferida no painel em 01/12/2026)

- **Verificação da empresa: rejeitada.** Central de Segurança: "Seu envio foi
  rejeitado… Não foi possível verificar" (GENERAL BOMBAS ENGENHARIA DA
  MANUTENCAO E SERVICOS LTDA); no app, Analisar › Verificação mostra **Não
  aprovado** com o botão Reenviar. O painel não mostra o motivo; vale procurar
  o e-mail/notificação da Meta antes de reenviar.
- **Análise do app:** continua **Não enviado** (as três permissões no rascunho).
- **WABA General Bombas:** número +55 11 92209-3834 ainda **Pendente**; aviso de
  nenhuma forma de pagamento válida continua.
- Sem a verificação, a Análise do app e o Tech Provider ficam parados.
- **Prováveis causas (Informações da empresa):** "Detalhes da empresa" em
  branco (razão social "Sem nome", sem endereço, sem telefone; só o site);
  nenhuma Página do Facebook ligada ("Página principal: nenhuma"); e-mail de
  contato do portfólio com **Confirmação pendente**, o que explica não chegar
  e-mail da Meta. O CNPJ é diferente do usado no Petzu.
- **Corrigido no mesmo dia (01/12):** e-mail de contato confirmado por código
  (o usuário digitou); Detalhes da empresa preenchidos como na Receita —
  GENERAL BOMBAS, ENGENHARIA DA MANUTENCAO E SERVICOS LTDA, Rua Bananal, 41,
  Maranhão, São Paulo/SP 03073-080, telefone `+551120388679` (a Meta recusa
  o número com espaços), site telemetria.generalbombas.com. Campo
  "Identificação fiscal (EIN)" deixado em branco. O rodapé do site passou a
  mostrar razão social, CNPJ e endereço (cfeb993).
- **Falta reenviar a verificação** (Central de Segurança › Iniciar
  verificação): 1. conferir os dados; 2. confirmar a conexão por código
  (e-mail, telefone ou domínio — quem recebe é o usuário); 3. carregar o
  cartão CNPJ. Status segue **Rejeitada** até o reenvio.
- **Conferido em 02/12/2026 (Chrome):** a Central de Segurança mostra a
  verificação "Iniciada em Dec 01, 2026" com **Envio pendente** e o botão
  Continuar — começada, **não enviada**. Número +55 11 92209-3834 segue
  **Pendente**; aviso de nenhuma forma de pagamento continua. Análise do app
  **Não enviado**, com as três permissões no rascunho. Nada andou do lado da
  Meta porque o reenvio não saiu.
- **Reenviada em 02/12/2026 → Em análise** (~2 dias úteis). Tipo Empresa
  privada; registro público escolhido: "GENERAL BOMBAS, ENGENHARIA DA
  MANUTENCAO E SERVICOS LTDA" (com vírgula, como no cartão CNPJ), **Rua
  Bananal 37**, Maranhão, 03073-080 — o usuário confirmou que o número certo
  é **37**, não 41; telefone +55 11 2038-8679; site
  telemetria.generalbombas.com. A confirmação por ligação para o 2038-8679 não
  passou (a opção de telefone sumiu depois do código); a conexão foi
  comprovada por **verificação de identidade** com o RG de uma sócia,
  carregado pelo usuário (JPG ampliado para o mínimo de 1500 × 1000 px da
  Meta — se recusar por legibilidade, fotografar o RG de novo). O cartão CNPJ
  disponível é de 05/2023 e ainda mostra R. Serra de Botucatu, 1268; se a
  Meta pedir documento da empresa, tirar um atualizado na Receita.
  O rodapé do site (`public/index.html`) dizia Bananal 41; corrigido para
  **37** no mesmo dia.
- **Rejeitada de novo (conferido depois, ainda em 02/12):** "Não foi possível
  verificar". O "Saiba mais" agora mostra o motivo: **problema com o documento
  de identidade enviado — tentar outro documento**. Era o RG escaneado em
  1237 × 483 e ampliado; o resto do envio (registro, endereço) não foi
  apontado. Próximo: foto nítida de outro documento (CNH ou RG fotografado
  de novo, frente e verso), mesma sócia; o botão Continuar do aviso reabre o
  envio. Número segue Pendente.
- **Reenviada de novo em 02/12 → Em análise.** Mesmos dados (opção 2,
  Bananal 37, telefone 2038-8679, site telemetria); confirmação por ligação
  para o 2038-8679; depois a Meta pediu o documento e o usuário carregou as
  fotos novas do RG (frente girada, verso recortado, 1600 × 1200 cada,
  no Dropbox `DOC (B) DIRETORIA`).

## Plano

As fases (base na Meta, o que dá para fazer agora, o que depende da Meta, o
código de vários clientes e a análise do app) estão no
[roadmap](../../memory-bank/roadmap.md).

## Critério de conclusão

A aprovação como Tech Provider depende de **verificação empresarial,
configurações públicas válidas, vídeos reais, análise das permissões e demais
verificações que a Meta apresentar**. Não marcar a etapa como aprovada apenas
porque o app foi criado ou porque um pedido está em análise.

## Fontes

- [Meta — Become a Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers/)
- [Meta — Basic Settings](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/basic-settings)
- [ANPD — Direitos dos titulares](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares)
- [LGPD — texto da lei](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

Relacionados: [WhatsApp e IA](whatsapp-ia.md), [API](../api.md),
[estado atual](../../memory-bank/current-state.md) e
[trabalho em andamento](../../memory-bank/active-work.md).

## Validação local desta entrega

As páginas de privacidade e exclusão, o CSS, a fonte e o logo responderam HTTP 200 em um servidor local restrito aos arquivos estáticos, sem carregar banco ou jobs do sistema. As duas páginas foram abertas no navegador, a navegação entre elas funcionou e a política foi inspecionada visualmente. Arquivos sem scripts ou campos provisórios; âncoras internas conferidas. O ícone persistiu na Meta após recarregar o painel, que passou a apontar somente a URL de privacidade como pendência básica. Publicação e cadastro do destinatário foram concluídos. Vídeos e envio real da mensagem continuam pendentes da autorização restrita à conta de teste.

## Publicação e teste — avanço confirmado em 24/11/2026

- Commit de produção `8f212a8`: somente três arquivos legais e os dois links no rodapé. Demais alterações locais de outros trabalhos não foram incluídas.
- URLs de privacidade e exclusão conferidas por HTTPS e cadastradas na Meta, com a confirmação As alterações foram salvas.
- Termos do WhatsApp Business e Cloud API aceitos com autorização do usuário; número de teste Meta +1 (555) 168-4010, Phone Number ID `1497516756776458`; Test Messaging Account `2213340445927035`.
- Destinatário próprio informado pelo usuário validado por código. O código não é armazenado na documentação.
- A geração do token está na tela final de consentimento. Selecionada apenas Test Messaging Account e somente contas atuais. Aguardando autorização específica para Salvar, conceder gerenciamento/conversas e aceitar os Termos de Tecnologia. Nenhum token foi gerado ainda e nenhuma mensagem de demonstração foi enviada.
- **Atualização (24/11, ~15h):** token gerado e `hello_world` enviado pelo API Setup a partir do número de teste. O painel mostrou "enviada", mas a mensagem **não chegou**: o retorno da Meta foi o erro **130497** (conta proibida de enviar mensagens para usuários daquele país). A documentação oficial liga o erro a uma restrição de envio por país. A verificação empresarial segue **Em análise**; a ligação entre as duas coisas **não foi confirmada**. Ainda não há mensagem recebida para o vídeo 1.
- **Precedente no projeto do pet shop (Petzu):** o mesmo 130497 apareceu lá e foi atribuído ao **número de teste +1 555**. O caminho seguido foi cadastrar um **número brasileiro próprio (+55)** na Cloud API: Etapa 2 > Adicionar novo número, verificação por SMS, **Registrar** (com PIN) e acesso do usuário do sistema à WABA. Em 19/11 esse número estava CONNECTED e com modelo de Utilidade aprovado. Ponto de atenção: lá o botão **Registrar** ficou cinza enquanto a WABA estava em análise. Um número usado na Cloud API sai do app comum do WhatsApp; por isso o número precisa ser um chip separado do destinatário de teste.
- **Número próprio adicionado (24/11, tarde):** com autorização do usuário, o +55 11 92209-3834 teve a conta do WhatsApp apagada no aparelho e foi adicionado pela Etapa 2 (verificação por SMS feita pelo usuário). A Meta criou a WABA **General Bombas** `3735152183305208` (categoria Serviços profissionais, site `https://telemetria.generalbombas.com/`, fuso America/Sao_Paulo), com o número `1447746398428187`. Estado: WABA **Pending review** e número **Não registrado**, com o botão **Registrar** desativado enquanto a análise não termina (mesmo comportamento visto no pet shop). Destinatário de teste combinado: o celular pessoal do usuário, +55 11 99270-0277. Falta: registrar com PIN, dar ao token acesso à WABA nova e enviar o `hello_world` para conferir se o 130497 some.
- **Revisão do que falta na Meta (24/11, fim da tarde):**
  - **Forma de pagamento: nenhuma.** O WhatsApp Manager avisa que, sem ela, só o cliente pode iniciar conversa. Bloqueia o envio de modelos, avisos e o `hello_world` pelo número real (criar modelo funciona). Precisa ser cadastrada pelo usuário em Configurações de pagamento. **Não** trava a aprovação de Tech Provider nem a Análise do app (ver "O cartão não é pré-requisito da aprovação", 26/11).
  - **WABA General Bombas:** Pending review; número +55 11 92209-3834 com status **Pendente** e Registrar desativado. O `hello_world` (Utilidade, en_US) já veio ativo na WABA nova.
  - **Verificação da empresa:** Em análise. Limite atual de 250 conversas iniciadas pela empresa e 2 números.
  - **Usuário do sistema:** nenhum no portfólio. Sem ele não há token permanente para o servidor; o token de hoje é do API Setup e só enxerga a Test Messaging Account.
  - **Webhook do app:** URL de callback e token de verificação em branco. Depende de `WHATSAPP_VERIFY_TOKEN` no Railway e do app publicado (sem publicação, só chegam webhooks de teste do painel).
  - **App:** Não publicado. Privacidade e exclusão de dados preenchidas; termos de serviço em branco (opcional). Permissões `whatsapp_business_messaging` (1 chamada) e `whatsapp_business_management` (0 chamadas) estão "Pronto para teste", sem pedido de análise; o teste do caso de uso está "em andamento".
- **Usuário do sistema criado (24/11, noite):** `telemetria-servidor` (ID `61596551895833`), função Employee, depois do aceite da política de não discriminação autorizado pelo usuário. Ativos: app General Bombas Telemetria (Desenvolver app) e WABA General Bombas (Números de telefone ver e gerenciar + Mensagens; sem acesso a pagamento). Token gerado **sem expiração**, com `whatsapp_business_management` e `whatsapp_business_messaging`. O valor não foi lido nem registrado aqui; o usuário copia direto para o Railway.
- **Variáveis do Railway, nesta ordem:** `WHATSAPP_ACCESS_TOKEN` e `WHATSAPP_VERIFY_TOKEN` agora. `WHATSAPP_PHONE_NUMBER_ID=1447746398428187` **só depois do registro do número**: o gateway só se considera configurado com as duas (`evolution.service.js`), e assim o envio continua desligado enquanto o número não envia. Webhook: callback `https://telemetria.generalbombas.com/whatsapp/webhook`, salvo na Meta só depois do deploy com o `WHATSAPP_VERIFY_TOKEN` (a Meta testa o GET na hora).
- **Railway (24/11, noite):** `WHATSAPP_ACCESS_TOKEN` e `WHATSAPP_VERIFY_TOKEN` colocados pelo usuário; deploy ativo com sucesso. Conferido de fora: `/login` 200 e o GET de verificação do webhook com o token certo devolve o `hub.challenge` (200). Os dois deploys que falharam antes (commits b11efb5 e a35ebbf, 15h28 e 15h39) pararam no Railway com `failed to download build driver` (railpack v0.43.1 baixado do GitHub, tempo esgotado em 60 s): falha de infraestrutura, não do código; a35ebbf subiu no deploy seguinte.
- **Webhook salvo na Meta (24/11, noite):** callback `https://telemetria.generalbombas.com/whatsapp/webhook`, verificado pela Meta (token colado pelo usuário). Campos assinados (v27.0): `messages`, além de `account_alerts`, `account_review_update` e `account_update`, que a Meta assinou sozinha. O botão **Assinar webhooks** da WABA General Bombas está **desativado enquanto ela estiver em Pending review**: ligar junto com o registro do número, senão as mensagens desse número não chegam ao callback. A validação de `X-Hub-Signature-256` foi feita no código no mesmo dia (`WHATSAPP_APP_SECRET`); ver [WhatsApp e IA](whatsapp-ia.md). No ar em cbb0b8b; `WHATSAPP_APP_SECRET` (Configurações do app → Básico → Chave secreta do app) colocada pelo usuário no serviço **web** do Railway. Conferido em 24/11 17h14: teste `account_update` enviado pelo painel da Meta → `POST /whatsapp/webhook` **200** nos logs HTTP; POST sem assinatura ou com assinatura falsa → **403**. (Para testar, usar `account_update`, não `messages`: o exemplo de `messages` traz uma mensagem falsa que iria para a IA e gravaria contato no banco de produção.)
- Próximos: concluir consentimento, enviar mensagem, conferir recebimento real, preparar criação de modelo e gravar os dois fluxos. Verificação empresarial e análise das permissões continuam separadas da confirmação do destinatário.
