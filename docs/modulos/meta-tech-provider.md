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
  - **Forma de pagamento: nenhuma.** O WhatsApp Manager avisa que, sem ela, só o cliente pode iniciar conversa. Bloqueia modelos, avisos e o `hello_world` pelo número real. Precisa ser cadastrada pelo usuário em Configurações de pagamento.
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
