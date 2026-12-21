---
tags:
  - projeto
  - fluxo
aliases:
  - Ordens de Serviço
  - Envio da O.S. por e-mail
  - O.S.
  - Orçamentos
  - GPS
---
# Fluxo: Ordens de Serviço, Orçamentos e GPS

## Ordem de Serviço (O.S.) digital

Documento de execução preenchido pelo técnico no campo, geralmente vinculado a
um chamado.

### Ciclo

1. **Criação** — `POST /ordens-servico` (adminOnly) vincula `chamado_id`,
   `condominio_id`, `tecnico_id`.
2. **Preenchimento** (técnico dono, guard `osDonoOuAdmin({forWrite:true})`):
   - `PATCH /ordens-servico/:id` — dados da execução.
   - **Fotos:** `POST /:id/fotos/upload` ou `/:id/fotos` (base64 comprimido
     client-side ~150-300KB; `express.json` aceita até 8mb). `os_fotos`.
   - **Peças:** `POST/PATCH/DELETE /:id/pecas[/:peca_id]`. `os_pecas`.
   - Sinaliza se há orçamento necessário (`orcamento_necessario`,
     `orcamento_observacoes`).
   - Aponta a **bomba atendida** (`equipamento_id`, migration 072) — pelo modal
     do admin ou, desde 31/08/2026, pela seção "Bomba atendida" do app do
     técnico. É o vínculo que faz o orçamento chegar na bancada colado no
     equipamento e a O.S. entrar no histórico da ficha; ver
     [`equipamentos.md`](equipamentos.md) e [`app-mobile.md`](app-mobile.md).
3. **Finalização** — `POST /:id/finalizar` (assinatura) marca `finalizada_em` e
   **gera o PDF** (`os-pdf.service.js`, Puppeteer).
4. **Acesso ao PDF** — `GET /:id/pdf` (dono ou admin);
   `GET /cliente/ordens-servico/:id/pdf` (cliente do condomínio).

### ⚠️ A O.S. pode nascer sem coordenada de chegada (11/09/2026)

`chegada_lat`/`chegada_lng` podem ser **NULL**, e isso não é dado faltando por
descuido: é o técnico que começou o atendimento **sem sinal de GPS**.

Até 11/09/2026 a coordenada era obrigatória no `POST
/chamados/:id/iniciar-atendimento` (400 sem ela) e o app nem chegava a bater na
rota. A razão era boa — `em_atendimento` afirma presença física, e é por isso
que o `PATCH /chamados/:id` recusa esse status até hoje. Mas a bomba mora em
casa de máquinas e subsolo, e a regra travava justamente quem estava no lugar
certo. ⚠️ **Como prova ela era fraca de qualquer jeito:** o app aceita posição
em cache de qualquer idade, a rota não impõe teto de precisão, e ninguém compara
a coordenada com o endereço do condomínio. Presença física de verdade se garante
comparando coordenada com endereço, não recusando o atendimento quando ela
falta.

- `chegada_em` **continua sempre gravada** — a hora é fato, o lugar não.
- A ficha da O.S. no admin escreve **"sem GPS"** (`_osFmtGeo` em
  `public/admin.js`), em vez de omitir a linha: omitir fazia "não tinha sinal" e
  "não olhei direito" terem a mesma aparência.
- ⚠️ `tecnico_localizacoes` **só é escrita quando há coordenada** — `lat`/`lng`
  são NOT NULL lá (016), e o erro derrubaria a transação inteira, desfazendo a
  O.S. recém-criada.

Prova: `scripts/testes/iniciar-atendimento-sem-gps.test.js` (19 checagens).

### ⚠️ A O.S. rascunho é descartável — a finalizada não (11/09/2026)

Uma O.S. nasce no `POST /chamados/:id/iniciar-atendimento`, antes de o técnico
escrever qualquer coisa. Quando ele **devolve o chamado para a fila** (ver
[chamados-sla.md](chamados-sla.md)), essa O.S. **é apagada** — fotos e peças
saem por CASCADE, e quem só aponta para ela (`orcamentos.os_id`,
`equipamentos.os_id`, `planos_manutencao.ultima_os_id*`) vira `NULL`.

O motivo é o `UNIQUE` em `ordens_servico.chamado_id`: mantê-la colada travaria
o `/iniciar-atendimento` do próximo técnico, e reaproveitá-la faria ele herdar
`chegada_em`, `chegada_lat` e `chegada_lng` de outra pessoa — dados de GPS
afirmando que ELE esteve lá naquela hora.

⚠️ **O.S. com `finalizada_em` não entra nessa conta:** devolver o chamado
devolve **409**. A essa altura o serviço foi prestado, com PDF, assinatura e
possivelmente e-mail já enviado ao cliente.

### ⚠️ A assinatura vem em duas chamadas

`assinatura_b64` (PNG base64, ~120KB) fica **fora** do `GET /:id` de
propósito: no 4G do técnico seria download puro a cada abertura da O.S. O
detalhe traz apenas `tem_assinatura` (booleano); a imagem sai por
`GET /:id/assinatura`, buscada quando a seção de assinatura vai renderizar.

Consequência para quem escreve front: **ler `os.assinatura_b64` do detalhe
sempre dá `undefined`**. O app (`_osDesenharAssinatura`) e o painel admin
(`_osCarregarAssinatura`) fazem a segunda chamada e cacheiam o resultado no
objeto da O.S. para o re-render não rebaixar de novo. O admin passou meses
sem essa chamada, mostrando "Não assinada." em O.S. assinada — e o PDF, que
lê a coluna direto do banco, escondia o defeito. Ver
[`../changelog.md`](../changelog.md).

### ⚠️ Preenchido não é assinado (05/10/2026)

Até 05/10/2026, "tem assinatura" era `assinatura_b64 IS NOT NULL` — e um PNG
transparente passa nessa conta. Três O.S. finalizadas tinham a assinatura
**gravada em branco** (OS-2026-0139 vazia, 0069 com um ponto, 0052 com um risco
solto), e o PDF saiu com o quadro vazio.

**A causa** estava no app: o canvas é limpo toda vez que a seção abre e a imagem
salva chega depois pela segunda chamada acima — ou não chega, sem sinal. Mas o
app considerava o quadro "com tinta" só pelo `tem_assinatura`, e um toque no
quadro vazio gravava o vazio **por cima da assinatura verdadeira**. Hoje o app
só grava quem traçou naquele gesto e só com tinta suficiente
(`_assinaturaTemTinta`); a tela cheia não grava sem traço.

**A segunda trava** é o servidor, que vale também para APK antigo:
`assinaturaTemTinta` (em `src/services/assinatura-tinta.service.js`) decodifica o
PNG e exige **0,3% dos pixels com tinta e 15% de extensão** — corte medido nas
110 O.S. de produção, com 2,6× de folga para baixo da menor assinatura real.

| Onde | O que faz com quadro sem tinta |
|---|---|
| `PATCH /:id` | grava **NULL** (recusar travaria o formulário: o app reenvia o patch recusado junto com todo campo digitado depois) |
| `POST /:id/finalizar` | **400** "A assinatura chegou em branco" |
| `GET /:id` (finalizada) | devolve `assinatura_em_branco: true` — o admin acusa na ficha |
| envio por e-mail (unitário e lote) | recusa: o defeito não vai para o cliente |

⚠️ **O corte mora em dois lugares** — o serviço e o `_assinaturaTemTinta` do
app. Mudou num, muda no outro.

### O que foi feito é obrigatório (30/11/2026)

Pedido do Pedro: a O.S. fechava só com o tipo marcado e "resolvido", sem uma
linha sobre o serviço. Agora o `/finalizar` recusa com **400 "Descreva o que
foi feito no serviço"** quando `observacoes` tem menos de **10 caracteres**
(`OBS_MIN` na rota; "ok" e "feito" não passam). O app (`OS_OBS_MIN` em
`app/public/app.js`, tem de bater com o da rota) marca a seção Observações
como obrigatória, conta os caracteres que faltam e leva até ela no "Conferir e
finalizar".

⚠️ **APK antigo.** O app vai empacotado no APK, então quem não atualizou não vê
o campo como obrigatório: só descobre ao finalizar, pela mensagem do servidor.
Basta preencher Observações e finalizar de novo — a assinatura já está salva na
O.S. Finalização feita **sem sinal** no APK antigo é recusada quando sobe; o app
avisa ("A finalização desta O.S. não foi aceita…") e a O.S. fica aberta, para
completar e finalizar.

Prova: `scripts/testes/finalizar-historico-falha.test.js` (sem descrição e com
"ok" → 400, O.S. aberta).

### ⚠️ O histórico do chamado não pode desfazer a finalização (18/11/2026)

O `/finalizar` fecha o chamado e grava o `historico_chamados` **dentro da
mesma transação**. O registro de histórico é "não bloqueante" (engole o
próprio erro), e isso só é seguro atrás de um **SAVEPOINT**: sem ele, o
comando que falha aborta a transação e o `COMMIT` vira `ROLLBACK` calado. A
rota respondia 200 sem ter finalizado, e o app tirava a O.S. da fila.

- O savepoint mora no serviço (`_gravarIsolado` em
  `chamado-historico.service.js`), então vale para toda rota que grava
  histórico em transação.
- O `/finalizar` confere o resultado do `COMMIT`: se voltar `ROLLBACK`,
  responde 500.
- Prova: `scripts/testes/finalizar-historico-falha.test.js` (histórico
  forçado a falhar com um usuário inexistente na FK `alterado_por`).

### Recolher a assinatura de O.S. já finalizada (migration 088)

O.S. finalizada continua só leitura para o técnico. Ao lado disso há uma porta
estreita, aberta pelo escritório:

1. Na ficha da O.S. (admin), **"Pedir nova assinatura"** —
   `POST /:id/pedir-assinatura` (gestão) grava `assinatura_refazer_em`. Com
   assinatura em branco o botão vem em destaque; com assinatura boa ele fica
   discreto (para o caso duvidoso). "Cancelar pedido" desfaz.
2. O chamado **fechado** volta para a aba **Hoje** do técnico com o selo
   **"Recolher assinatura"**, e o detalhe mostra o botão.
3. Ele colhe **nome + assinatura** em tela cheia, com o cliente. O quadro abre
   vazio de propósito: o pedido existe porque a antiga não vale. **Precisa de
   sinal** — não há fila offline aqui; uma assinatura de O.S. fechada esperando
   no aparelho sem ninguém saber é o tipo de pendência invisível que causou o
   problema.
4. `PUT /:id/assinatura` grava só `assinatura_b64`, `recebido_nome` e
   (opcional) `recebido_tipo`, consome o pedido, marca `assinatura_refeita_em`
   e chama `invalidarPdfOS`. O técnico **só passa com pedido aberto**; admin e
   gerente passam sempre; operador nunca.

O PDF imprime **"Assinatura colhida em dd/mm/aaaa, após o atendimento"** quando
há `assinatura_refeita_em`: o documento não finge que a assinatura foi dada na
hora do serviço. Enquanto o pedido está aberto, o e-mail ao cliente espera.

Prova: `scripts/testes/assinatura-em-branco.test.js` (39 checagens).

### Devolver ao técnico para corrigir (migration 115)

Nasceu em 30/11/2026: um técnico finalizou as O.S. do dia sem descrever o que
fez, e o pedido de nova assinatura era a única porta de volta para ele. A
devolução tem a mesma forma: a O.S. finalizada continua só leitura, e o
escritório abre uma porta estreita para uma O.S. específica.

1. Na ficha da O.S. (admin novo e legado), **"Devolver ao técnico para
   corrigir"** abre o campo do motivo, que já vem com "Escreva o que foi feito
   no serviço (observações)." selecionado. `POST /:id/devolver` (gestão) grava
   `correcao_pedida_em`, `correcao_motivo` e `correcao_pedida_por`. A ficha
   mostra a caixa "Devolvida ao técnico em …" com o motivo e "Cancelar
   devolução" (`DELETE /:id/devolver`), e o botão "Enviar ao cliente" some.
2. O chamado **fechado** volta para a aba **Hoje** do técnico com o selo
   **"Corrigir a O.S."**, e o detalhe mostra o botão. Se assinatura e correção
   estiverem pedidas ao mesmo tempo, a correção vem primeiro.
3. O técnico lê o motivo e reescreve **só a descrição do que foi feito**, que
   já vem preenchida com a atual. **Precisa de sinal**, pelo mesmo motivo da
   assinatura.
4. `PUT /:id/correcao` grava só `observacoes` (mínimo de 10 caracteres, a
   mesma regra do `/finalizar`), limpa `correcao_pedida_em`, marca
   `correcao_feita_em` e chama `invalidarPdfOS`. O técnico **só passa com
   devolução aberta**; admin e gerente passam sempre; operador nunca.

O que a porta **não** abre: peças, tipos de serviço, horários, fotos. Isso o
admin corrige pelo Editar da ficha, como antes. Enquanto a devolução está
aberta, `enviar-email` e o lote recusam a O.S. com o motivo (mesmo lugar da
trava da assinatura, `_assinaturaImpedeEnvio`).

⚠️ **O lado do técnico mora em `app/public/app.js`**: no APK só chega com APK
novo. Até lá, o técnico corrige pelo app na web (`/app/` do mesmo domínio,
entrando com o login dele) — a rota já está no ar com o backend.

Uploads servidos em `/uploads` (estático, cacheável). Regerar PDFs em lote:
`scripts/regenerar-pdfs-os.js`.

#### ⚠️ Editar a O.S. depois de finalizada apaga o PDF (18/09/2026)

`GET /:id/pdf` **só regenera quando o arquivo não existe** — é assim de
propósito, porque cada geração sobe um Puppeteer. Mas isso transformava toda
edição pós-finalização em mentira silenciosa: o admin corrigia o campo, a tela
mostrava o valor novo, e o PDF servido (e anexado ao e-mail) continuava sendo o
arquivo escrito na hora da finalização. Descoberto com uma O.S. em que o
técnico marcou **serviço paliativo** e, na mesma O.S., **retorno não
necessário** — o cliente recebeu o documento e reclamou; a correção no admin
não chegou ao PDF.

Por isso `invalidarPdfOS(id)` (em `src/routes/ordens-servico.routes.js`) apaga
os `.pdf` de `uploads/os/<id>/` e zera `ordens_servico.pdf_url`. Chamam ela
**todas** as rotas que mudam o que o documento imprime: `PATCH /:id`,
`POST /:id/fotos`, `POST /:id/fotos/upload`, `DELETE /:id/fotos/:foto_id`,
`POST /:id/pecas`, `PATCH /:id/pecas/:peca_id` e `DELETE /:id/pecas/:peca_id`.
A próxima abertura do PDF — e o próximo e-mail — regeneram do banco.

⚠️ **Rota nova que grava em O.S. finalizada precisa chamar `invalidarPdfOS`.**
Esquecer não quebra nada na hora: só volta o PDF velho, que é exatamente o bug
que ninguém vê até o cliente ver.

⚠️ **E-mail já enviado não se corrige sozinho.** O anexo saiu com o conteúdo
antigo; depois de editar, use o botão ✉️ **E-mail** de novo — aí o PDF é
regerado com o dado certo.

### Envio da O.S. por e-mail ao cliente (10/09/2026)

Botão **✉️ E-mail** no cabeçalho do modal da O.S., ao lado do PDF e sob a mesma
condição: **só O.S. finalizada**. `POST /ordens-servico/:id/enviar-email` manda
o documento ao cliente com o **PDF em anexo**, e grava `enviado_em` /
`enviado_para` (migration 086). O modal abre com os `condominios.email` do
prédio, vindos de `GET /ordens-servico/:id/destinatarios`, e a lista é
**editável**.

#### ⚠️ Aqui não existem dois modos, e no orçamento existem

A pergunta óbvia é por que o [envio de orçamento](orcamentos-envio.md) oferece
"pelo painel" e este não. Porque lá existe uma **tela** onde o cliente aprova ou
recusa, e o e-mail é o caminho até ela — o modo painel existe para não mandar
um link a quem não consegue entrar. **A O.S. não tem tela no painel do
cliente**: ela só é mencionada no histórico do chamado. Um e-mail de O.S. sem
anexo não entregaria documento nenhum, então o anexo é obrigatório no serviço
(`sendOrdemServicoCliente` recusa sem `pdfBuffer`) e a lista pode ser digitada
livremente — anexo qualquer endereço abre, com login ou sem.

Se um dia a O.S. ganhar tela no painel do cliente, é aqui que a escolha de dois
modos passa a fazer sentido — e não antes.

#### ⚠️ A moldura é compartilhada, não copiada

O pedido foi "o mesmo desenho do e-mail de orçamento". Desenho **copiado**
começa igual e diverge na primeira correção: o topo de um documento ganharia
contraste no logo e o do outro não. Por isso a faixa marinho, a caixa de
informações, o fecho e o rodapé saíram de dentro de `sendOrcamentoCliente` para
`_molduraEstruturada` em `src/services/email.js`, e os dois e-mails a chamam.
O que muda entre eles é a **sobrancelha** ("Orçamento comercial" ×
"Ordem de serviço") e o que a caixa diz — na O.S., número, cliente, atendimento
e técnico.

A extração foi conferida byte a byte: o HTML do orçamento nos três casos
(painel, carta, sem `modo`) saiu idêntico ao anterior, a menos de dois espaços
de indentação.

#### As duas etapas falham separado

Gerar o PDF (Puppeteer, que consome memória e falha de forma intermitente em
container apertado) e entregar ao provedor são problemas diferentes. Com os
dois no mesmo `catch`, o log diria só "erro ao enviar". A resposta leva
**`etapa`** (`pdf` | `envio`) e o `code` do Resend, e o modal escreve o motivo
no console além da tela — fechar o modal apaga a mensagem, e numa falha
intermitente essa é a única pista.

O PDF já gerado na finalização é reaproveitado; só regenera quando o arquivo
sumiu — porque o filesystem do Railway é efêmero, ou porque uma edição o
invalidou de propósito (ver "Editar a O.S. depois de finalizada apaga o PDF").

#### Em lote: várias O.S., cada uma para o seu prédio

`POST /ordens-servico/enviar-email-lote` recebe `{ ids, mensagem? }` e manda
**um e-mail por O.S.**, cada um para os endereços do cadastro do **seu próprio
condomínio**. É o fechamento de semana: o escritório marca as O.S. de vários
prédios e dispara.

⚠️ **Não é uma mensagem com tudo dentro.** Juntar O.S. de condomínios
diferentes num envio mandaria o documento de um cliente para a caixa de entrada
de outro. O teste guarda exatamente isso: dois prédios, dois e-mails, e cada
`to` com o endereço só do dono.

⚠️ **No lote não se digita endereço, e no envio individual sim.** Na ficha o
operador escolhe o destino porque está olhando uma O.S.; no lote são vários
prédios, e um campo de texto só poderia valer para todos — que é o erro que
este endpoint não pode permitir. Quem precisa de outro endereço usa o ✉️ da
linha e manda aquela sozinha.

⚠️ **Uma falha não derruba o lote.** Responde **200 com o relatório**
(`enviadas` e `falhas`), não erro: quando a nona de dez falha, as outras nove
foram de verdade, e um 500 faria a tela dizer que nada saiu. As falhas vêm
nomeadas — "18 de 20" sem dizer quais obriga a conferir 20 linhas à mão, e o
motivo costuma ser resolvível (prédio sem e-mail no cadastro).

⚠️ **Os envios são em série, não em `Promise.all`.** São dezenas de PDFs pelo
Puppeteer e dezenas de chamadas ao provedor; em paralelo isso derruba a memória
do container e esbarra no limite de taxa do Resend. Teto de 40 por chamada,
porque o request precisa terminar.

#### Na tela: o que já foi e o que falta

A pergunta "qual eu já mandei?" só se respondia abrindo uma O.S. por vez. Hoje:

- **Coluna E-mail** na tabela, com três estados. Enviada é fio verde com a data
  (fato consumado); **"Não enviada" é amarelo cheio**, porque é a única linha
  que pede ação de quem está olhando; "Sem e-mail" é fio neutro, porque também
  está pendente mas o que resolve é outra tela (Clientes).
- **Aba "A enviar"** e **KPI "A enviar ao cliente"** — finalizada, com e-mail no
  cadastro, e nunca enviada.
- **Seleção com caixa** na linha e no cabeçalho, barra de lote e um modal que
  **mostra para onde cada uma vai** antes do clique.

⚠️ **Só entra na seleção o que pode de fato ser enviado.** Marcar rascunho ou
prédio sem e-mail produziria um relatório cheio de erro previsível. Já enviada
**não** é impedimento: reenviar é caso real (o síndico apagou, o prédio trocou
de endereço), e o modal marca essas linhas como "reenvio".

⚠️ **A caixa de seleção não abre a ficha.** A linha inteira é clicável; sem um
retorno explícito no manipulador, marcar uma O.S. abriria o modal por cima da
seleção em curso.

⚠️ **A lista precisa devolver `enviado_em` e `condominios.email`.** O primeiro é
o selo; o segundo é o que decide se a O.S. pode ir em lote — e a tela diz isso
antes do clique, não depois.

#### ⚠️ A lista é paginada na tabela, não no conjunto (13/11/2026)

*"acredito q o sistema esta apagando as o.s"*. Não estava: a rota `GET
/ordens-servico` tinha um `LIMIT 200` fixo, e com 226 O.S. em produção as 26
mais antigas ficavam fora da tela. Cada O.S. nova empurrava mais uma antiga
para fora, e isso parecia exclusão.

- **A rota pagina** (`limit` até 500 e `offset`; o total vem em `X-Total-Count`).
- **O admin traz todas**, de 500 em 500 (`carregarOrdensServico`). KPIs,
  contadores das abas e busca continuam valendo para o conjunto inteiro.
- **Quem pagina é a tabela**: 25, 50 (padrão) ou 100 por página, com
  "Mostrando a–b de N". Busca, aba e tamanho de página voltam para a página 1.
- **"Marcar todas" vale para a página aberta**, não para as O.S. que a pessoa
  não está vendo. A seleção feita em outras páginas continua marcada, e a barra
  do lote mostra o total.

#### Preview sem enviar nada

`node scripts/preview-email-os.js` grava `public/_preview-email-os.html`, aberto
em `/dev/_preview-email-os.html` (rota que **só existe fora de produção**). O
SDK do Resend é substituído por um dublê: o que aparece na tela é o
`sendOrdemServicoCliente` de verdade, não uma cópia do template que
envelheceria sozinha.

## Orçamentos (sistema unificado)

> **Contexto histórico:** até a migration 030 coexistiam dois sistemas paralelos
> — colunas `orcamento_*` na O.S. + `orcamento_itens` (A) e as tabelas
> `orcamentos`/`orcamento_linhas` (B). A 030 unificou em B (com backfill em
> transação) e removeu A. A O.S. **mantém** só `orcamento_necessario` e
> `orcamento_observacoes` (input do técnico, semente do orçamento). As rotas
> ainda usam `:os_id` na URL, mas resolvem o `orcamento_id` via
> `_garantirOrcamentoDaOs` (cria com número `OR-XXXXXX` se não existir).

Hoje existe **um** sistema: tabela `orcamentos` + `orcamento_linhas`. A `origem`
distingue a procedência:

- **`os`** — orçamento derivado de uma O.S. (`os_id`).
- **`ia`** — solicitação criada pela IA via WhatsApp (entra como rascunho +
  email à equipe comercial).
- **`admin`** — orçamento avulso criado no painel.

### Endpoints (`/admin/orcamentos*`)

- Ligados a O.S.: `GET/PATCH /admin/orcamentos[/:os_id]`, itens em
  `/admin/orcamentos/:os_id/itens`, PDF em `/admin/orcamentos/:os_id/pdf`.
- **Avulsos:** `GET/POST/PATCH/DELETE /admin/orcamentos/avulsos[/:id]`, linhas
  em `/avulsos/:id/linhas`, PDF em `/avulsos/:id/pdf`.

Estados: rascunho → enviado/pendente → aprovado (`aprovado_em`/`aprovado_por`)
ou rejeitado (`motivo_rejeicao`). PDF via `orcamento-pdf.service.js`
(Puppeteer **singleton** — sem cold start no Railway).

### Tipo de orçamento (`tipo`, migration 060)

O modelo de peças (tabela de itens com qtd/valor unitário) não fazia sentido
pra orçamento de serviço — vira só texto descritivo genérico. A coluna `tipo`
(`pecas` default | `limpeza_reservatorio` | `dedetizacao` |
`limpeza_dedetizacao`) faz o PDF **ramificar pra um layout diferente**
conforme o tipo, mas ainda dentro do mesmo `orcamentos`/`orcamento_linhas`,
mesmo timbrado (`papel-timbrado.png`) e mesmo fluxo do admin (avulso).

- **`tipo = 'pecas'`** (padrão): comportamento original, sem mudanças —
  tabela de itens (`orcamento_linhas.ficha_tecnica`) com paginação two-pass
  medida via Puppeteer (`_gerarPdf`/`renderHTML`/`renderMeasureHTML`).
- **`tipo` de serviço** (`limpeza_reservatorio`/`dedetizacao`/
  `limpeza_dedetizacao`): PDF descritivo por **cláusulas** (`_gerarPdfServico`/
  `renderHTMLServico`), no mesmo estilo dos contratos — texto corrido flui
  naturalmente entre páginas via `headerTemplate`/`footerTemplate` do
  Puppeteer (timbrado fatiado em header/footer + camada fixa central), sem
  paginação manual. Cada serviço tem cláusulas fixas de **Objeto**, **Escopo
  dos Serviços** e **Normas/Garantia** (`clausulasLimpezaReservatorio()` /
  `clausulasDedetizacao()` em `orcamento-pdf.service.js`); no combo, os dois
  blocos aparecem em sequência ("Serviço 1 – ...", "Serviço 2 – ..."). No
  final, seção **"Valores dos Serviços"** lista cada `orcamento_linha`
  (descrição + valor) e soma o total — os valores continuam separados, não
  viram texto de cláusula.
  - **Método da limpeza** (migration 108, `orcamentos.metodo_reservatorio`,
    `manual` default | `robo`, 26/11/2026): nos tipos com reservatório, o
    select "Método da limpeza" abaixo do tipo troca as cláusulas do
    reservatório pelas do robô aspirador
    (`clausulasLimpezaReservatorioRobo()`; quem escolhe é
    `_clausulasReservatorio(os, itens)`). A especificação da linha entra igual
    nas duas versões. O front só manda o campo quando o registro trouxe a
    chave, para um select nascido em "Manual" não apagar um "Robô" gravado.
  - **Data do orçamento editável** (migration 061, `orcamentos.data_documento
    DATE`, nullable): a "Data" mostrada no PDF sempre veio de `criado_em`
    (timestamp automático, sem forma de ajustar). Agora tem um campo "Data do
    orçamento" no modal (ao lado de "Válido até"); se vazio, comportamento
    igual a sempre (usa `criado_em`). `criado_em` não é tocado — continua
    intacto pra auditoria de quando o registro foi criado de fato.
  - **Seção "Valores dos Serviços" nunca quebra entre páginas**
    (`.valores-sec { page-break-inside: avoid; }` envolvendo título + caixa de
    valores + total como um bloco só). Existiu uma versão sem esse `avoid`
    (pra evitar um vão em branco quando a seção não cabia no que sobrava da
    página) — mas com a margem do timbrado recalibrada (item abaixo) o vão
    que sobra ao empurrar a seção inteira pra página seguinte ficou pequeno,
    e nunca mais quebrar a tabela no meio passou a valer mais a pena.
  - **Margens do timbrado calibradas pela imagem real** (não copiadas do
    contrato sem checar): medindo os pixels de `public/papel-timbrado.png`
    (script pontual, não versionado), o logo termina a ~36mm do topo e o
    endereço do rodapé começa a ~22,5mm do fundo. Por isso o header/footer
    usa `38mm`/`25mm` (com pequena folga), bem mais justo que o `42mm`/`40mm`
    do contrato — evita desperdiçar ~15mm de conteúdo útil por página, que
    antes empurrava a seção de valores inteira pra página seguinte com um
    vão em branco visível.
- No admin (avulso), o seletor "Tipo de orçamento" fica no topo do modal. Ao
  trocar pra um tipo de serviço, a(s) linha(s) de valor correspondente(s) são
  adicionadas **automaticamente** (`_avPreencherPadrao(tipo)` em
  `public/admin.js`, chamada no `change` do `#avInputTipo` — sem botão
  manual). `_avItensPadrao` define só `descricao` + `valor_unitario = 0` — o
  texto técnico não vem mais do input do admin, é fixo no PDF. Deduplicação
  por descrição: alternar entre tipos não duplica linha já existente nem
  remove a de outro tipo (ex.: ir de combo pra "só reservatório" mantém a
  linha de dedetização, que o admin remove manualmente com "✕" se não quiser
  mais). Também roda ao abrir um orçamento de serviço já salvo sem nenhuma
  linha (dado legado). A seção "Itens" vira "Valores dos Serviços" quando
  `tipo !== 'pecas'`. Descrição/Ficha técnica e Valor são editáveis direto na
  tabela (`input` com `change` → `PATCH
  /admin/orcamentos/avulsos/linhas/:linha_id`, rota nova) — é assim que se
  ajusta o valor de R$ 0,00 que a linha padrão entra.
- **Sem Qtd/Valor Unit. pra serviço:** não faz sentido "quantidade × valor
  unitário" pra um serviço (é sempre o valor total daquele serviço) — a
  tabela em `_avRenderLinhas` (`public/admin.js`) esconde as colunas
  Qtd/Unit./Total e mostra só "Valor" quando `tipo !== 'pecas'` (lido do
  select `#avInputTipo` ao vivo, não do orçamento salvo — muda a tabela na
  hora, antes até de clicar Salvar). No banco a linha continua com
  `quantidade = 1` fixo (nunca exposto na UI pra serviço), então
  `valor_unitario` já é o total. Tipo `pecas` continua idêntico a sempre.
- **Sem "+ Adicionar item" livre pra serviço:** um item digitado à mão nesse
  formulário não gera cláusula nenhuma no PDF (só o texto fixo de
  `clausulasLimpezaReservatorio()`/`clausulasDedetizacao()` vira cláusula) —
  viraria um valor solto sem descrição técnica, então o formulário some
  quando `tipo !== 'pecas'`, sobrando só a linha adicionada automaticamente
  (ver acima) e o botão de remover linha existente. Tipo `pecas` mantém o
  formulário livre normalmente.
- **Corrida entre carregamento inicial e troca de tipo:** se o admin troca o
  tipo rapidíssimo depois de clicar "Novo" (antes do GET inicial de linhas
  terminar), duas rotinas podiam disparar `_avPreencherPadrao` quase ao mesmo
  tempo e duplicar a linha (cada uma via `_avLinhas` ainda vazio e inseria de
  novo). Corrigido com `_avLinhasPromise` (quem chama `_avPreencherPadrao`
  espera o fetch em andamento terminar antes de checar duplicidade) +
  `_avPreencherPadraoAtivo` (trava síncrona — sem `await` entre checar e
  marcar — garante que só uma chamada de fato insere).
- **Modal compactado:** com tipo/data/valores o modal cresceu e passou a
  precisar rolar em telas menores. Os 5 campos do topo (Tipo, Condomínio,
  O.S., Data do orçamento, Válido até) e os 4 de Condições Comerciais (Forma
  de Pagamento, Prazo, Garantia, Status) viraram uma linha só cada (eram 2),
  a Constatação encolheu, e o padding do modal (`#avModal`/`#avModal
  .av-modal-dialog` em `admin.css`, escopado só nesse modal — não afeta os
  outros que usam `.av-modal`) diminuiu (depois reajustado um pouco pra cima —
  ficou apertado demais na primeira versão). Cabe inteiro em 1366×768 sem
  rolar (~725px de altura de diálogo).
- **Desalinhamento entre `<select>` e `<input>` na mesma linha** (ex.: "Data
  do orçamento" ficava ~4px mais alto que "Tipo de orçamento"/"O.S.
  vinculada"): os 4 `<select>` do modal (`avInputTipo`, `avInputCondo`,
  `avInputOs`, `avInputStatus`) tinham um `style="margin-top:4px;"` inline
  redundante — sobra de antes do `.orc-form-label` ter `gap:5px` no flex
  column, que já cuida do espaçamento entre o texto do label e o campo
  sozinho. Removido; não tem nada a ver com quirk de renderização do
  navegador (isso foi hipótese errada, testada e descartada antes de achar o
  `margin-top` sobrando).
- **Especificação do reservatório (superior/inferior, quantidade etc.):** o
  campo "ficha técnica" da linha cuja descrição contenha "reservatório" é
  reaproveitado como texto livre pro admin descrever a composição (ex.: "2
  superiores e 1 inferior"). `acharEspecificacaoReservatorio(itens)` em
  `orcamento-pdf.service.js` acha essa linha por regex na descrição e passa
  o texto pra `clausulasLimpezaReservatorio(especificacao)`, que insere um
  parágrafo extra "Especificação: ..." logo após o objeto na Cláusula
  Primeira — **se vazio, a cláusula fica exatamente como o texto padrão**
  (nenhuma mudança). Funciona tanto no tipo `limpeza_reservatorio` sozinho
  quanto no combo (a linha de dedetização não bate no regex).
- Só existe no fluxo **avulso** (criado direto no admin) — orçamentos vindos
  de O.S./IA continuam com `tipo = 'pecas'`.

### Valor unitário opcional + total manual (migration 062, tipo `pecas`)

- **Item sem preço não vira "R$ 0,00" no PDF.** Antes, `valor_unitario` era
  `NOT NULL DEFAULT 0` em `orcamento_linhas` — deixar o campo "Unit." em
  branco no admin salvava `0`, indistinguível de um item realmente gratuito,
  e o PDF mostrava "R$ 0,00" nas colunas Valor Unit./Total. Migration 062
  tirou o `NOT NULL DEFAULT 0`; agora fica `NULL` de verdade, e
  `fmtMoeda(null)` (que já tratava `null` como "—") passa a valer pro caso
  real — a coluna de valor daquele item some, só sobra descrição/ficha
  técnica/qtd.
- **Total manual (override):** `orcamentos.valor` (coluna que já existia,
  herdada do fluxo antigo de aprovação por O.S., nunca usada pelo avulso até
  agora) é editado **no próprio total do trilho** do modal (2026-08-24): o
  link "definir manualmente", sob o número, troca o total por um campo no
  mesmo lugar, com a mesma fonte e corpo, e a linha de apoio passa a mostrar
  a soma dos itens que está sendo sobreposta. Não existe mais um segundo
  campo rotulado "Valor total (manual)" embaixo — eram dois totais na tela ao
  mesmo tempo. Preenchido, sobrepõe a soma de `orcamento_linhas` tanto no
  PDF (`totalGeral` em `renderHTML`/`renderHTMLServico`) quanto nas listagens
  (`valor_total` em `GET /admin/orcamentos/avulsos`, envio por e-mail,
  histórico do condomínio — todos viraram `COALESCE(o.valor, SUM(...), 0)`).
  Vazio, comportamento idêntico a sempre (soma os itens). Existe justamente
  pro caso de orçamento com item(ns) sem preço lançado, onde a soma
  automática não reflete o total real cobrado.
- ⚠️ **A lista precisa devolver `orcamentos.valor`, não só o total resolvido.**
  O modal decide se o modo manual está ligado por `o.valor != null`. Enquanto
  `GET /admin/orcamentos/avulsos` devolveu apenas `valor_total`
  (`COALESCE(valor, soma, 0)`), o campo abria vazio mesmo havendo valor no
  banco, o painel mostrava R$ 0,00 e o "Salvar" seguinte gravava `valor = NULL`
  — apagando o total. Corrigido em 24/08 nos dois lados: a coluna crua voltou
  ao SELECT e `_avAcao` só envia `valor` quando a chave existe no registro.
- Inputs de "Unit." no admin (`_avRenderLinhas`, tabela de itens do modal
  avulso, e `orcNewValor`/`avNewVal` nos formulários "+ Adicionar item")
  aceitam ficar em branco — antes só aceitavam número ≥ 0 e forçavam `0` via
  `Math.max(0, Number(v) || 0)`.
- **Total manual esconde as colunas de valor por item no PDF.** Preencher
  "Valor total (manual)" (`orcamentos.valor != null`) significa que o preço não
  vem da soma dos itens — então `renderHTML` omite as colunas **Valor Unit.** e
  **Total** da tabela (`#`, Descrição, Qtd apenas) e `renderHTMLServico` omite o
  `.valor-num` de cada linha; só o box **VALOR TOTAL** aparece. Antes as colunas
  vinham do mesmo jeito, cheias de "—" ou com valores parciais que não fechavam
  com o total. `renderMeasureHTML` espelha a mesma condição (thead e linhas de
  amostra) — se divergir, a medição de altura erra a paginação.
- **E também no painel do cliente** (21/12/2026). `GET /cliente/orcamentos/:id`
  devolve `total_fechado` e, com ele, as linhas com `valor_unitario: null` —
  tirado no servidor, não só na tela. No admin, ligar "só o total / definir à
  mão" já preenche o campo com a soma dos itens. Ver o
  [changelog](../changelog.md).

## Rastreamento GPS dos técnicos

- App do técnico envia posição periodicamente: `POST /tecnicos/localizacao`
  (frequência via `gps.frequencia_segundos`, default 60s).
- Posição atual em `tecnico_localizacoes` (1 linha por técnico); trilha em
  `tecnico_localizacoes_historico`.
- Admin: `GET /tecnicos/localizacao` (mapa de posições),
  `GET /tecnicos/:id/historico-gps`.
- Retenção do histórico via `gps-cleanup.job.js` (`gps.retencao_horas`).
- A IA usa o GPS para estimar ETA (`buscar_status_tecnico` → Haversine).

## Planos de manutenção e contratos

- **`planos_manutencao`** — preventiva recorrente por condomínio
  (`periodicidade_dias`); `planos-manutencao.job.js` gera chamado **P4** ao
  vencer (`planos.geracao_enabled`). `POST /planos-manutencao/:id/executar-agora`
  força a geração.
- **`contratos`** — `tipo` (mensal/anual/avulso), `valor_mensal`,
  `dia_vencimento`; métricas em `GET /contratos/metricas`. Índice único de
  contrato ativo por condomínio.
