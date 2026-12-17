---
tags:
  - projeto
  - fluxo
aliases:
  - Nota fiscal
  - NFS-e
  - DANFE
  - Emissão de nota pelo Omie
---
# Fluxo: nota fiscal do orçamento, pelo Omie

O orçamento aprovado vira nota com um clique na ficha. A nota **sai do Omie**,
o ERP onde a General já emitia à mão. O sistema não fala com prefeitura nem
SEFAZ.

## A regra: uma nota por orçamento (17/11/2026)

| O orçamento tem… | Sai | No Omie | Estado |
|---|---|---|---|
| só serviço | **NFS-e** | OS → `FaturarOS` | ✅ implementado |
| qualquer peça | **só DANFE** (NF-e), com o serviço **embutido no preço das peças** (rateio proporcional, prévia antes) | Pedido de venda → `FaturarPedidoVenda` | ✅ implementado (18/11/2026) |

Mesmo com serviço junto, orçamento com peça **não** gera NFS-e. Foi decisão do
Pedro, não limitação técnica.

## Nota é nota: tabela própria (07/12/2026, migrations 120 e 121)

> ⚠️ **Muda o que as duas seções seguintes contam sobre ONDE a nota mora.**
> Até 07/12 a nota não era uma coisa: era um punhado de colunas `nota_*` em
> `orcamentos`, e a nota sem orçamento nascia como um **orçamento falso**
> (`origem = 'nota'`, NT-…, já aprovado). Cada tela que lista orçamento tinha
> de lembrar de excluí-lo, e duas não lembraram: a de **Aprovados do técnico**
> mostrou NT-000354/355/356 como "Peças e serviços · PODE EXECUTAR"
> (`operador.routes.js`, `WHERE o.status = 'aprovado'`), e a de peças
> pendentes do prédio também. O Pedro: *"nota é nota orçamento é orçamento,
> n tem pq os dois estar se confundindo"* e *"n quero gambiarra"*. O porquê
> está em [decisions.md](../../memory-bank/decisions.md).

**O modelo:**

| Tabela | O que é |
|---|---|
| `notas` | A nota. `orcamento_id` **opcional e único** (uma nota por orçamento). Sem orçamento: `numero` NT-…, `condominio_id` próprio. `status`, `tipo`, `numero_nf`, `url`, `valor`, `rascunho`, boleto e códigos do Omie: os antigos `nota_*` sem o prefixo. |
| `nota_linhas` | Os itens da nota **sem** orçamento. A de orçamento usa as linhas dele. |
| `nota_boletos` | As parcelas/boletos (era `orcamento_boletos`). |
| `nota_id` em `cobranca_avisos`, `omie_receber_atrasados`, `omie_receber_avencer` | O título e o aviso apontam para a nota; `origem = 'nota'` quando ela não tem orçamento. |

- **Código de integração no Omie** (`notas.omie_integracao`): nota de
  orçamento `ORC-<id do orçamento>` (o de sempre, retomável); nota sem
  orçamento nova, o NT-…; as que vieram dos orçamentos falsos guardam o
  `ORC-<id antigo>` com que já foram ao Omie.
- **A página abre pela nota** (`/admin/notas/:id/...`). O orçamento é só um
  jeito de chegar: `POST /admin/orcamentos/avulsos/:id/nota` **acha ou cria**
  a nota dele (vazia = rascunho) e devolve o id; `_nfAbrirPagina(orcId)`
  usa isso e `_nfAbrirNota(notaId)` abre. Endereços: `#/orcamentos/<id>/nota`
  (de orçamento) e `#/financeiro/notas/<id da nota>` (sem orçamento).
- **O front lê a nota de `_nfData`** (`GET /admin/notas`, carregado junto
  com os orçamentos em `carregarAvulsos`): Financeiro → Notas e Rascunhos,
  ficha do prédio, Hoje (nota com erro), carteira e busca. A lista de
  orçamentos continua trazendo os `nota_*` do orçamento (LEFT JOIN em
  `notas`) e o `nota_id`, para o trilho e o "aprovado sem nota".
- **O editor de orçamento não tem mais modo nota.** Os ramos `origem = 'nota'`
  saíram de `admin.js`, `admin-orc-lista.js`, `admin-orc-doc.js`,
  `cliente.routes.js` e dos serviços: não há mais o que excluir.
- **Itens da nota sem orçamento:** `POST /admin/notas/:id/linhas`,
  `PATCH|DELETE /admin/notas/linhas/:id`. Recusam (409) nota de orçamento e
  nota emitida ou processando.
- **Ordem em produção:** 120 (cria e copia; idempotente, não apaga coluna) →
  push (deploy) → 121 (confere que tudo foi copiado, senão para com erro; só
  então tira as colunas `nota_*`/`boleto_*`/`omie_*_codigo` de
  `orcamentos`, a tabela `orcamento_boletos` e o valor `'nota'` do CHECK de
  `origem`). **Não emitir nota entre a 120 e o deploy**: o código velho
  gravaria nas colunas antigas.
- **No ar em 09/12/2026** (`8108da6`): 120 e 121 aplicadas em produção nessa
  ordem; 8 notas (3 sem orçamento) e 7 boletos copiados.
- Testes: `nota-sem-orcamento.test.js` (reescrito, 31/31), e os de DANFE,
  itens editados, cliente no Omie, cobrado fora, linha/produto, avisos e
  cobrança ajustados para semear a nota em `notas`.

## Nota sem orçamento (30/11/2026, migration 113)

> Histórico: o "onde mora" desta seção e da seguinte foi substituído pela
> tabela `notas` (seção acima). O que vale ainda é o desenho da tela.

Pedido do Pedro: *"sinto falta de conseguir fazer uma nota que não tem
orçamento"*, de serviço ou de peça, ligada só ao condomínio.

- **Financeiro → "Nova nota"** (no topo de Notas e de Faturar → Orçamentos
  aprovados) cria um registro `orcamentos` com **`origem = 'nota'`**:
  numerado **NT-…** (a mesma sequência do OR-, nunca repete), já
  **aprovado**, Peças/Serviço, sem condições comerciais.
- Abre o **editor de itens** de sempre (peça ou serviço, a busca do Omie, o
  total), sem o que é do cliente: envio, PDF, documento, condições, validade,
  fotos, linha do tempo, tipo de documento e O.S. vinculada. A ação da vez é
  **Preparar a nota**, que leva à página da nota de sempre (NFS-e ou DANFE
  pela regra de cima, impostos, parcelas, boleto, e-mail do Omie).
- **Mora no Financeiro:** endereço `#/financeiro/notas/<id>` (o editor) e
  `#/financeiro/notas/<id>/nota` (a nota); o menu acende Financeiro e a barra
  diz "Nota sem orçamento" / "Nota fiscal" (`_gbNotaAberta` em `admin.js`,
  `_navGrupoDe` em `admin-nav.js`, `_rotaLer` em `admin-condominio.js`).
  Pedido do Pedro ao ver a primeira versão: o editor estava bom, mas abria
  "na tela de Orçamentos" (menu aceso em Orçamentos).
- **Não aparece** na lista de Orçamentos (`admin-orc-lista.js`) nem para o
  **cliente**: `cliente.routes.js` exclui `origem = 'nota'` da lista, do
  detalhe, do PDF e da resposta.
- Informação adicional padrão **vazia** (não há orçamento para citar).
- Nas Notas do Financeiro, a origem aparece como "Sem orçamento".
- Teste: `scripts/testes/nota-sem-orcamento.test.js` 11/11.

### Em uma página (02/12/2026)

Pergunta do Pedro: *"esse jeito de emitir nota sem orçamento é o melhor? pq n
parece"*. O "Nova nota" criava o NT-… **vazio no clique** e abria o editor de
orçamento; quem desistia deixava um "aprovado sem nota" para trás (NT-000354 e
NT-000355, 01/12). Maquete aprovada: `/dev/_nota-avulsa-preview.html`.

- **"Nova nota" abre a página da nota em branco** (`#/financeiro/notas/nova`,
  `public/admin-nota-nova.js`): o prédio é escolhido ali ("Para quem", busca
  por nome, endereço ou CNPJ) e os itens são lançados ali, cada um com
  **Serviço | Peça**; a peça busca o produto no catálogo do Omie enquanto se
  digita (a mesma rota e o mesmo desenho do orçamento). O tipo segue a regra
  de sempre e aparece na hora: só serviço → NFS-e; alguma peça → DANFE, com o
  serviço rateado nas peças.
- **Nada é gravado até salvar.** "Salvar rascunho" voltava para Notas →
  Rascunhos e "Continuar para emitir" abria a página da nota salva (cobrança,
  e-mails, impostos, Emitir) — até 17/12/2026; hoje os dois abrem a nota salva
  e cobrança, e-mails e impostos já estão na página em branco (seção
  seguinte). Sair sem salvar não deixa nada. O POST só
  aceita prédio + itens, numa transação ([api.md](../api.md)).
- **Na nota salva, os itens se editam no próprio papel** (a mesma tabela,
  `GBNotaItens`): cada mudança grava na linha pelas rotas de linha de sempre
  e a nota recarrega; o item novo entra sozinho quando tem descrição,
  quantidade e valor; "escolher no catálogo" do Para emitir abre a busca na
  linha, sem sair da página. O link "editar os itens" (o editor de orçamento)
  saiu da nota sem orçamento.
- **Rascunho não é pendência.** Nota sem orçamento salva e não emitida mora em
  Financeiro → Notas → **Rascunhos** (com Continuar e Descartar), fora de
  "aprovados sem nota", do Hoje e do contador do Relatórios (`_orcFaltaNota`
  e `relatorios.routes.js` excluem `origem = 'nota'`). "Descartar" apaga o
  registro (DELETE recusa nota emitida ou processando).
- Os NT-000354/355 de produção viram rascunhos e saem da fila sozinhos; dá
  para descartá-los em Rascunhos.
- Teste: o mesmo arquivo, agora 26/26 (o "nasce só inteira" e o descartar).

### Uma página só, com código, impostos e prévia (17/12/2026)

Pedido do Pedro ao ver a página em branco: *"tem coisas q estou sentindo falta
como codigo, imposto, previa da nota"*, e em seguida *"precisa de 2 telas?"*.
Tudo isso existia, mas só **depois** de salvar ("Cobrança, e-mails e impostos:
na próxima etapa"). Maquete aprovada: `/dev/_nota-unica-preview.html`.

- **A página em branco mostra, antes de salvar, o que a nota salva mostra**:
  o **serviço (código) da NFS-e no papel**, logo abaixo do emitente (seletor
  14.01 / 7.10 / 7.13 com o selo "sugerido", código municipal e NBS ao lado;
  na DANFE, a natureza da operação), e no trilho os cartões **Impostos**
  (Simples Nacional, ISS retido; na DANFE a simulação do Omie), **Cobrança** e
  **Envio**, e o botão **Espelho** no cabeçalho.
- **Prévia da nota não salva**: com o prédio e um item completo, a página pede
  `POST /admin/notas/nova/previa` (prédio + itens + o que já foi decidido),
  que roda o mesmo `_conferir` da nota gravada sobre um registro montado em
  memória (`_carregarNova` em `nota-fiscal.service.js`). Não grava nada. A
  cada mudança que muda a nota (item, serviço, ISS, cobrança) a prévia é
  refeita; e-mails e informações adicionais ficam só na tela.
- **Impostos da DANFE antes de salvar**: `POST /admin/notas/nova/impostos`
  (o `SimularImpostos` de sempre, só leitura). A simulação fica guardada no
  processo pela assinatura dos itens (2 h): a mesma consulta não vai duas
  vezes ao Omie, e o **Salvar** leva para o rascunho a que bater com a nota
  gravada (`herdarImpostosDaNova`).
- **Salvar rascunho** grava prédio, itens **e** o rascunho (serviço, ISS
  retido, cobrança, e-mails, informações) numa transação e abre a nota salva,
  que é a mesma página com endereço próprio. **Emitir** (no lugar do antigo
  "Continuar para emitir") grava, pede a emissão e abre a nota salva com o
  resultado; se o Omie recusar, a nota já existe e mostra o erro e o "Tentar
  de novo".
- **A nota salva ganhou o mesmo desenho**: serviço no papel (saiu do cartão
  Impostos), Espelho no cabeçalho, ISS "Simples · retido/não retido" nos
  totais. Os cartões e o espelho de `admin-nota.js` recebem a prévia por
  parâmetro e servem às duas.
- **Espelho**: passou a mostrar o código municipal e o ISS retido de verdade
  (até 17/12 dizia sempre "NÃO"); com ISS retido, o valor líquido diz "menos
  o ISS retido (na emissão)", porque a alíquota só vem do Omie.
- Teste: `node scripts/testes/nota-pagina-unica.test.js` (rotas de verdade,
  banco de TESTE, Omie dublê, 22/22).

## A página da nota (23/11/2026, migration 104)

A nota é um **documento com endereço próprio**: `#/orcamentos/<id>/nota`
(`public/admin-nota.js`, estilos `.nfp-*` em `public/admin.css`). Foi a
opção B da maquete `/dev/_nota-preview.html`, escolhida pelo Pedro depois da
pesquisa de como os ERPs fazem (o porquê em
[decisions.md](../../memory-bank/decisions.md)). Até 23/11/2026 era um modal
por cima do orçamento.

Entra-se por: **Preparar a nota** / **Abrir a nota** no trilho do orçamento,
**Emitir nota** na lista de orçamentos e na carteira (Hoje), e a linha da
lista de **Notas fiscais** no Financeiro. `_avAbrirNota` virou só o
redirecionamento.

**Cabeçalho:** caminho (Orçamentos › OR-… › Nota fiscal), tipo (DANFE ou
NFS-e), selo de situação (Rascunho · Processando · Autorizada · Falhou ·
Cancelada no Omie), quem e quando, e as ações: antes de emitir
**Descartar rascunho**, **Espelho da nota** e **Emitir DANFE/NFS-e**
(confirmação com valor e cliente); depois, **DANFE (PDF)** / **Ver a NFS-e**,
**Espelho** e **Atualizar**. Embaixo, os passos: Rascunho → Impostos
conferidos → Autorizada → Boletos gerados.

**No meio (o documento):**
1. **Não dá para emitir** — o bloqueio que o orçamento não resolve (status,
   CNPJ — com link para o cadastro —, UF fora de SP, tentativa anterior…).
   Se a última tentativa falhou, o erro do Omie aparece aqui.
2. **Antes de emitir** — o que falta **no orçamento**, com o atalho:
   - linha sem Peça/Serviço → a sugestão pelo texto; **Confirmar as
     sugestões** grava todas, ou **corrigir** leva à linha;
   - peça sem produto do Omie (DANFE) → **Usar este** (o "da última vez") ou
     **Escolher no orçamento**, que abre o orçamento, destaca a linha e já abre
     a busca do Omie dela;
   - produto inativo → **Trocar no orçamento**; **Atualizar catálogo** para a
     peça recém-cadastrada no Omie.
   Os atalhos gravam pela rota do editor (`PATCH /admin/orcamentos/avulsos/linhas/:id`).
   A prévia manda `bloqueio_pendencia: true` quando o bloqueio é um desses.
3. **Destinatário** — razão social, CPF/CNPJ, endereço, se já está no Omie.
4. **Itens** — código, descrição, NCM, CFOP, quantidade, unitário, total e o
   CSOSN/CST de cada item (quando simulado). Só leitura: "Editar no orçamento".
5. **Informações adicionais** — editável; vai em `cDadosAdicNF` (O.S.) ou
   `dados_adicionais_nf` (pedido). Padrão: "Orçamento OR-…".
6. **Histórico** — rascunho salvo, impostos simulados, nota pedida,
   autorizada (com os e-mails), boletos.

**No trilho:** Resumo (total), **Impostos**, **Cobrança** (antes: condição,
banco, boleto, vencimentos; depois: os boletos com Abrir/Gerar), **Envio**
(os e-mails) e, emitida, "Corrigir ou cancelar" (no Omie).

### O rascunho

`orcamentos.nota_rascunho` (jsonb, migration 104) guarda cobrança, e-mails,
informações adicionais e a última simulação de impostos. Salva **sozinho**
(`PUT …/nota/rascunho`), 0,7 s depois da última digitação; mudar a cobrança
salva e recalcula as parcelas. A prévia (`GET …/nota`) usa a cobrança do
rascunho. **Descartar** (`DELETE …/nota/rascunho`) volta tudo ao padrão do
orçamento. Só existe antes de pedir a nota ao Omie (ou depois de uma
tentativa que falhou); depois de emitida fica guardado para a página
mostrar. A emissão grava no rascunho o que foi emitido.

### Os impostos antes de emitir

- **DANFE:** `SimularImpostos` do Omie (`produtos/pedido/`, **só leitura**,
  não cria nada lá), com o cliente do Omie (ou, sem ele, São Paulo pelo código
  IBGE 3550308) e o **mesmo cenário fiscal** do pedido. Roda **sozinha** ao
  abrir a página quando toda peça tem produto. O resultado fica em
  `nota_rascunho.impostos` com uma **assinatura** (cliente, tipo, itens,
  quantidades, valores): a mesma nota não consulta o Omie de novo, e itens
  mudados pedem nova simulação. Duas consultas em menos de 65 s são
  recusadas (429), porque o Omie bloqueia consulta repetida.
  ⚠️ **Testado em 23/11/2026: a General é do Simples Nacional.** O Omie
  devolve CSOSN 102 e PIS/COFINS CST 08, tudo zerado — a DANFE não destaca
  imposto. A página mostra exatamente isso ("Simples Nacional · CSOSN 102",
  "Destacado na nota R$ 0,00"), e não um valor inventado.
- **NFS-e:** o Omie **não simula a O.S.** (os valores de ISS só aparecem no
  `ConsultarOS` depois de incluída). A página mostra o que o molde define
  (serviço 14.01 · 140101, ISS não retido) e avisa que o valor sai com a nota.
  Criar a O.S. no Omie sem faturar, só para ler o ISS, deixaria um rascunho de
  verdade lá a cada desistência — ficou de fora.

### O espelho

"Espelho da nota" desenha, no navegador, uma folha no desenho de um DANFE (ou
de uma NFS-e) com o que está na tela: emitente, destinatário, fatura,
cálculo do imposto, itens e informações adicionais. Diz **"sem valor
fiscal"**: o documento oficial é o PDF do Omie, que só existe depois de
emitida (a API não dá prévia do DANFE).

### O que a página ainda não faz

XML, reenviar e-mail e carta de correção: a integração não chama esses
métodos do Omie; ficam no Omie ("Corrigir ou cancelar").


## Peça ou serviço: quem decide é quem emite

A linha do orçamento é texto livre ("Bomba Thebe 2cv", "MÃO DE OBRA
ESPECIALIZADA", "CONSERTO Mod: ..."), e até a migration 090 nada dizia o que
ela era. Hoje existe `orcamento_linhas.natureza` (`servico`|`peca`|NULL).

- Quem marca é o **editor do orçamento** (Peça | Serviço em cada linha, ver
  [pecas-no-orcamento.md](pecas-no-orcamento.md)). Linha sem marcação chega
  à página da nota como pendência, com a **sugestão** pelo texto
  (`sugerirNatureza`) e o botão "Confirmar as sugestões", que grava na linha
  do orçamento. Ver "A página da nota" acima. Quem decide a sugestão é o
  **começo da linha**: "Conserto
  de…", "Mão de obra…", "Limpeza e regulagem…", "Emissão de ART…" é serviço;
  o resto, peça. Prefixo como "Opção 01:" ou "01" é pulado, e o serviço
  também vale depois de um travessão ("Pressostato — reparo"). "Fornecimento
  de…" é peça (é o material).
- **Sugestão não emite.** O backend recusa (422) se alguma linha cobrável
  chegar sem natureza confirmada. Desde 23/11/2026 o Emitir **não manda**
  classificação nem produto: a emissão lê o que está gravado no orçamento.
  (A rota ainda aceita `naturezas`/`produtos` no corpo, gravados antes de
  qualquer chamada ao Omie, para quem chama direto.)
- Linha sem preço (`valor_unitario` NULL, migration 062) não entra na nota.

⚠️ **Até 18/11/2026 bastava a palavra aparecer em qualquer lugar.** "Zeolita
Areia Limpeza E Filtragem De Piscina - Pct 25kg" (OR-000201), um saco de
areia, saía como serviço por causa de "limpeza"; "Fita teste para medir cloro",
por causa de "teste". A regra do começo da linha foi conferida nas **507
linhas de orçamento de produção**: 500 iguais à regra antiga, e as 7 que
mudaram passaram a peça ("Fornecimento de tubos…", "Material hidráulico…",
a zeolita, a fita).
"USINAGEM DO EIXO" fica **peça** de propósito: no Omie ela é produto
(PRD00449) e sai em DANFE junto com rolamento e selo.

## DANFE: qual produto do Omie é cada peça

A NF-e exige que **cada item seja um produto cadastrado no Omie** (NCM,
unidade, tributação). O Omie não aceita "Luva de união 60mm" digitado: aceita
o produto PRD00268. A linha do orçamento é texto livre, então alguém tem que
dizer "esta linha é aquele produto". Isso é feito **no editor do orçamento**,
na busca de produto de cada linha (desde 23/11/2026 a nota não tem
mais seletor: lista a peça sem produto como pendência e leva de volta à
linha, com a busca já aberta). As regras da sugestão:

- **Até 3 sugestões**, pela descrição da linha. A pontuação é a fração das
  palavras da linha que aparecem no produto, com peso maior para palavra
  rara (IDF: "seletora" vale mais que "bomba"). Desempata pelo que a General
  **já faturou**: entre três "adaptador com rosca", o que ela vende sobe.
- **A primeira palavra é o que a peça é, e pesa o triplo.** "Cola para tubo
  pvc" sugeria três tubos, porque "tubo" + "pvc" somavam mais que "cola".
  Palavras de embalagem antes dela são puladas ("Kit terminais…" → terminais).
- **Produto que é peça DE outra coisa perde 40%.** "ROTOR BOMBA 3CV",
  "BRACKET DA BOMBA RECALQUE" e "TAMPA REGISTRO GLOBO" contêm a palavra
  pedida, mas são rotor, bracket e tampa. A marca no começo do nome do
  produto ("AMANCO LUVA…", "Deca Torneira…") é pulada para achar o que ele é.
- **Plural e abreviação não atrapalham**: "JUNTAS" casa com "junta",
  "TERMINAIS" com "terminal", "VAL SELETORA" com "válvula seletora".
- **Medida diferente derruba.** "Cotovelo 60mm" casava 100% com "COTOVELO CB
  75MM", porque "cotovelo" é raro e pesa mais que "60mm". Produto com medida
  da mesma unidade (mm, cv, pol) e nenhuma igual à pedida perde metade da
  pontuação.
- **Busca** por nome ou código, no catálogo local.
- **Bitola (20/11/2026):** fração vira decimal (`1.1/2"`, `1 1/2`, `11/2` → 1.5), número sozinho até 12 é bitola, e mm ↔ polegada pela tabela de PVC (60 mm = 2"). Ver [pecas-no-orcamento.md](pecas-no-orcamento.md).
- **A linha pode chegar já ligada** ao produto, escolhido ao montar o orçamento (peças no orçamento, fase A). A página da nota só confere.
- **Lembrado da última vez**: quando o Omie aceita o pedido, a escolha fica
  em `omie_produto_vinculos` pela descrição normalizada. Na busca do editor
  ele vem em cima, marcado "usado da última vez"; na página da nota, a peça
  sem produto mostra "Da última vez foi PRD…" com o botão **Usar este**, que
  grava na linha. (Até 23/11/2026 o modal da nota o escolhia sozinho, sem clique.)
- A sugestão comum **não** é escolhida sozinha. No levantamento de 18/11/2026,
  "Adaptador com rosca" bateu 100% com três adaptadores de NCM diferente, e o
  NCM vai para a nota.
- Peça que não existe no Omie se cadastra **lá**, à mão (o NCM é com o
  contador), e depois **Atualizar catálogo**. O sistema não cria produto.

A escolha fica em `orcamento_linhas.omie_produto_codigo` (migration 091),
gravada junto com a natureza, antes de qualquer chamada ao Omie.

### O catálogo é uma cópia local

`omie_produtos` (migration 091), para a busca não fazer 14 chamadas à API a
cada tecla. Vem de `ListarProdutos` (o Omie corta em 100 por página) e de
`ListarPedidos` dos **faturados** (`etapa: "60"`, 50 por página), que dão
`vezes_faturado` e `ultimo_cfop` de cada produto.

- Atualiza **sozinho em segundo plano** quando a página da nota abre ou quando alguém
  busca peça no orçamento, se a cópia está vazia ou passou de 24 h, e pelo
  botão **Atualizar catálogo** na página da nota. Depois de uma falha, a busca espera
  10 min para tentar de novo (o Omie bloqueia consulta repetida).
  ⚠️ Até 23/11/2026 só o modal da nota disparava, e produção ficou com o catálogo
  vazio: a busca de peça do orçamento mostrava "ainda não foi copiado".
- Leva **cerca de 1 minuto e 10 s** (14 + 16 páginas, em série).
- Produto que sumiu do Omie fica `inativo`, não é apagado. Escolher um
  produto inativo bloqueia.

⚠️ **O Omie aceita uma requisição por método de cada vez.** Paralelizar as
páginas devolve "Já existe uma requisição desse método sendo executada". A
mesma chamada repetida em menos de 60 s devolve "Consumo redundante detectado".
Por isso a paginação é em série e só roda uma sincronização por processo.

### Levantamento de 18/11/2026: as peças existem no Omie?

Cruzando os 97 itens dos 47 orçamentos aprovados em produção com os 1.318
produtos do Omie:

- **A maioria existe**, e muitas com o nome exato que o orçamento usa:
  "LUVA DE UNIÃO 60MM" (PRD00268, faturado 37×), "TERMINAIS PARA PONTA DE
  CABO", "FITA ISOLANTE ALTA FUSÃO", "CONTATORA COM BLOCO DE CONTATO". Os
  PRD00xxx são os cadastros que a própria General criou.
- **O nome genérico é o problema**: "Veda rosca", "Adaptador", "Válvula de
  retenção", "Fita isolante" casam com 3 ou mais produtos. Daí o seletor.
- **Bate com o faturado à mão**: o OR-000306 (2 boias + 2 adaptadores + luva)
  saiu como pedido 879 com PRD00528, 01580 e PRD00268, e o OR-000270 (timer +
  terminais + cabo) como PRD00239, PRD00199 e 1111.
- Há NCM estranho no cadastro (ex.: "ADAPTADOR COM ROSCA AMANCO 60MM" com
  NCM 8536.69.90, que é de tomada elétrica). Isso é assunto do contador, e o
  sugestão do catálogo mostra o NCM justamente para aparecer.

## DANFE: o pedido de venda no molde

Copiado dos **77 pedidos faturados à mão** lidos em 18/11/2026. Constantes em
`MOLDE_NFE`:

- `codigo_cenario_impostos 5961933817`: o mesmo cenário fiscal em **todos**.
  O Omie calcula o imposto a partir dele (Simples, CSOSN 102), e aqui não se
  calcula nada.
- Categoria `1.01.02`, conta corrente `6109178168`, vendedor
  `6103322480` (os dos pedidos recentes), `consumidor_final S`, frete
  modalidade `9` (sem frete), `nao_movimentar_estoque S` por item.
- Parcelas: ver "Parcelas" abaixo (vale para os dois tipos).
- Etapa `50` ("Faturar") e depois `FaturarPedidoVenda`.
- **CFOP**: o cadastro do produto no Omie tem `cfop` **vazio nos 1.318**.
  Quem decide hoje é quem fatura: 5.102 quase sempre, 5.405 nos itens com ST
  (os PPR da Amanco). O sistema usa o `ultimo_cfop` com que o produto saiu e,
  sem histórico, 5.102. A prévia mostra o CFOP de cada item.
- **Fora de SP bloqueia.** 5.xxx é venda dentro do estado; fora seria 6.xxx,
  que não está no molde. Para condomínio a UF vem do cadastro; para avulso, do
  cadastro dele no Omie.

⚠️ **`FaturarPedidoVenda` mora em `/produtos/pedidovendafat/`**, com os
nomes de campo curtos (`nCodPed`), não em `/produtos/pedido/`. Responde 200
com `cCodStatus`, e diferente de `"0"` é recusa. A mesma armadilha do
`FaturarOS`.

## O molde da OS é cópia das notas feitas à mão

Levantado pela API em 17/11/2026, nas OS que a General faturou. **Não foi
inventado.**

- Linha de serviço **sem** apontar para o cadastro de serviços
  (`nCodServico: 0`, como em 7 de 10 OS recentes), com os códigos direto:
  `cCodServMun 140101`, `cCodServLC116 14.01`, `cTribServ 01`,
  `cNbs 120029000`, `cRetemISS N`. A descrição vai em maiúsculas.
- **Texto do item = nome da linha + ficha técnica** (24/11/2026, pedido do
  Pedro): `cDescServ` leva a descrição e, embaixo, cada linha da
  `ficha_tecnica` do orçamento (`descServNfse`). A página da nota mostra a
  ficha sob o item. ⚠️ **A quebra de linha é `|`, não `\n`**: é o que as O.S.
  feitas à mão usam (ex.: 3209, "CONSERTO ...:|BOMBA 01 ...|BOMBA 2 ...";
  nenhuma das 41 linhas recentes tinha `\n`). A DANFE não muda: lá o item é
  o produto do cadastro.
- Cabeçalho: `cCodParc 000`, 1 parcela, categoria `1.01.02`, conta corrente
  `6109178168`, etapa `50`. (Desde 23/11/2026 a parcela vai com `999` e a
  data, e a conta é a do banco escolhido. Ver "Banco e boleto".)
- Constantes em `MOLDE_NFSE` (`src/services/nota-fiscal.service.js`).

⚠️ **No cadastro do Omie há três serviços com 140101** (cód. 3, 5 e 11).
Escolher um deles mudaria o que sai na nota em relação ao que sai hoje. Por
isso se segue o molde, não o cadastro.

### O serviço da NFS-e: conserto, limpeza ou dedetização (16/12/2026)

Até 16/12/2026 **toda** NFS-e saía 14.01 (conserto de máquinas), inclusive a
lavagem de caixa d'água, e o orçamento do tipo limpeza/dedetização era
bloqueado ("emita no Omie"). Agora o código vem de `SERVICOS_NFSE`
(`src/services/nota-fiscal.service.js`):

| Serviço | LC 116 | Municipal | NBS |
|---|---|---|---|
| Conserto de bomba e equipamento | 14.01 | 140101 | 120029000 |
| Limpeza de caixa d'água / reservatório | 7.10 | 071002 | 118031000 |
| Dedetização e desinfecção | 7.13 | 071301 | 118032100 |

- O municipal segue o formato da NFS-e nacional (item, subitem, desdobro). O
  7.10 tem dois desdobros: **071001** é vias e logradouros públicos, **071002**
  é imóveis e piscinas — caixa d'água é do imóvel. As O.S. de piscina
  3290/3291 (03/12/2026) já tinham saído à mão com 071002. O NBS é o da
  família de limpeza (1.1803) que o cadastro do Omie usa nos serviços 2 e 1.
- **Sugestão**, quando ninguém escolheu: pelo tipo do orçamento
  (`limpeza_reservatorio`/`limpeza_dedetizacao` → 7.10, `dedetizacao` → 7.13);
  num orçamento de peças, 7.10 só se **toda** linha cobrável for limpeza de
  caixa/reservatório/cisterna (uma linha de conserto no meio = 14.01).
- **A página escolhe**: "Serviço da nota" no papel (até 17/12/2026 ficava no
  cartão Impostos) e "ISS retido pelo tomador" no cartão Impostos. Ficam no rascunho (`servico`, `iss_retido`); `servico: null`
  volta à sugestão. O papel, o espelho e a nota de rodapé mostram o escolhido.
- **Linha com `tipo_servico`** (o preset de limpeza ou dedetização) sai com o
  código dela, seja qual for o da nota — o orçamento combinado sai com um item
  7.10 e outro 7.13 na mesma OS.
- **ISS retido** marcado vai `cRetemISS: "S"` em todos os itens. No 7.10 e no
  7.13 o ISS é do município do prédio (LC 116, art. 3º), que já vai em
  `cCidPrestServ`; se o tomador retém depende do município e do contador.
- Teste: `node scripts/testes/nota-servico-nfse.test.js` (rotas de verdade,
  banco de TESTE, 12/12).

O **Omie calcula CBS/IBS** sozinho (0,9% e 0,1% na fase de teste de 2026).
Aqui não se calcula imposto nenhum. A empresa é Simples Nacional.

## Parcelas (NFS-e e DANFE)

Metade das OS e dos pedidos recentes feitos à mão é parcelada em 2 ou 3
boletos. A página da nota mostra **Cobrança** no trilho:

- A **quantidade** vem do texto livre do orçamento (`forma_pagamento`):
  "parcelado em 2x", "em 02 vezes", "em duas vezes", "até 03 vezes" (os que
  existem em produção). Sem número no texto, à vista. Pode ser mudada no
  página (1 a 12), e ela diz "alterado aqui".
- O **calendário padrão** é o das notas feitas à mão (OS 3198–3207, pedidos
  854–864): **1ª parcela 5 dias depois** da emissão, as seguintes **uma por
  mês no dia da emissão** (dia que não existe no mês cai no último). Cada
  vencimento é editável.
- **Valores iguais**, com o centavo que sobra na última. Percentual com 4
  casas, o da última fecha 100.
- **À vista** continua `000` sem lista, como antes. **2 ou mais** vão com
  `999`, o único código que o Omie aceita com a lista de vencimentos:
  `Parcelas[]` na OS (`nParcela`, `dDtVenc`, `nValor`, `nPercentual`) e
  `lista_parcelas.parcela[]` no pedido (`numero_parcela`, `data_vencimento`,
  `valor`, `percentual`). Boleto: `tipo_documento BOL`, `meio_pagamento 15`.
- **Bloqueia**: vencimento antes de hoje, ou fora de ordem.
- O parcelamento **não é gravado** no orçamento: vai na emissão. A retomada
  acha a OS ou o pedido já criado, com as parcelas que foram.

- **Desde 23/11/2026 a parcela única também tem vencimento** (padrão: 5
  dias) e vai com `999` e uma parcela só. Antes ia `000` e o Omie escolhia a
  data. Ver "Banco e boleto" abaixo.

⚠️ **As notas feitas à mão usam `002`/`003` com as datas editadas na
tela.** Pela API, a documentação diz que só o `999` aceita lista; com os
outros códigos o Omie calcula as datas sozinho. Por isso o `999`. A
primeira nota parcelada em produção é a que confirma: conferir no Omie se
as datas e os valores saíram como na prévia.

## Banco e boleto (23/11/2026, migration 101)

Pedido do Pedro: o boleto sai junto com a nota, com o banco, as parcelas e os
vencimentos escolhidos na página da nota, como no Omie.

- **Banco** na página da nota: Bradesco (padrão, a conta das notas avulsas feitas à
  mão, `6109178168`) ou Sicredi (`5960922842`, a dos contratos). A conta vai
  na OS (`InformacoesAdicionais.nCodCC`) ou no pedido
  (`informacoes_adicionais.codigo_conta_corrente`) e fica em
  `orcamentos.nota_conta_corrente`. Constantes em `BANCOS`
  (`src/services/nota-fiscal.service.js`).
- **"Gerar o boleto junto"** (ligado por padrão) marca
  `orcamentos.boleto_status = 'pendente'` na emissão. Quando o Atualizar vê a
  nota **emitida**, o sistema acha os títulos que o faturamento criou
  (`ListarContasReceber` pela data de emissão, casados pelo `nCodOS` /
  `nCodPedido`, o mesmo casamento da cobrança) e chama `GerarBoleto` em cada
  um que ainda não tem boleto. Cada parcela vira uma linha em
  `orcamento_boletos` com o nosso número.
- **Nunca pede duas vezes**: título que o Omie mostra com boleto
  (`boleto.cGerado S`) ou que o sistema já gerou só é guardado. Recusa do
  Omie fica na parcela (`boleto_status = 'erro'`), e **Gerar boletos** no
  trilho tenta só as que faltaram. Trava de 70 s entre tentativas, por
  causa do "Consumo redundante" do Omie e do clique duplo.
- **Título ainda não apareceu**: fica `pendente` com o aviso, e o próximo
  Atualizar ou Gerar boletos tenta de novo.
- **Falha no boleto não derruba a nota.** A nota fica emitida, e o problema
  aparece só no bloco do boleto.
- O trilho mostra cada parcela, com **Abrir** (o PDF por `ObterBoleto`; o
  link vale 24 h e não é guardado).
- Exige `OMIE_EMISSAO=1`, como a nota.

⚠️ **Sicredi registra sozinho; Bradesco precisa da remessa, e a remessa
continua no Omie.** A API do Omie não gera arquivo de remessa
(`contareceberboleto` só tem `GerarBoleto`, `ObterBoleto`,
`ProrrogarBoleto` e `CancelarBoleto`). O sistema poderia montar o CNAB 400,
mas o Omie também gera remessa, e o número sequencial vindo de dois lugares
se atropelaria no banco. Decisão do Pedro (23/11/2026): o sistema gera o
boleto e ele tira a remessa no Omie e sobe no Net Empresa. O trilho avisa
"Falta a remessa" nas notas do Bradesco.

Levantamento de 23/11/2026 (só leitura): no Bradesco, o Omie devolve o nosso
número como `09/00000000866-7` (carteira 09), com multa de 4% e juros de 1%,
e o retorno `CB191100.RET` traz esse mesmo número. Das 10 parcelas Bradesco
de 17 a 19/11, 3 estavam sem boleto (`cGerado N`), o que acontece quando
ninguém gera.

## O e-mail da nota (23/11/2026, migration 102)

⚠️ **Até aqui a nota emitida pelo sistema saía sem e-mail.** As O.S. feitas na
tela do Omie levam o bloco `Email` (link da NFS-e, boleto e `cEnviarPara`), e
o molde não levava. Agora a O.S. leva `Email { cEnvLink: "S", cEnvBoleto:
"S" ("N" sem boleto), cEnvRecibo: "N", cEnviarPara }` e o pedido leva
`enviar_email: "S"` + `utilizar_emails`. **Quem manda continua sendo o
Omie**, como nas notas feitas lá.

Os destinatários **não são o e-mail do cadastro do cliente**: são os da nota
mais recente dele no Omie (não cancelada), mostrados na página da nota ("Envio"; antes "E-mail da
nota") para conferir, e gravados em `orcamentos.nota_emails` — os mesmos
que os avisos de cobrança usam. Ver [cobranca-avisos.md](cobranca-avisos.md).

## Rateio: valor manual e serviço embutido

Se o orçamento tem total manual (`orcamentos.valor`, que sobrepõe a soma no
PDF), a nota precisa fechar nele. A distribuição é a mesma nos dois tipos: o
total é repartido na proporção do valor de cada linha, e o centavo que sobra
vai para a última.

- **NFS-e** (`ratear`): entre todas as linhas.
- **DANFE** (`ratearNfe`): **só entre as peças**. As linhas de serviço
  somem como item, e o valor delas entra no preço das peças. A prévia diz
  quanto foi embutido.

⚠️ **Quantidade maior que 1 que não divide em centavos.**
- Na NFS-e a linha vai com quantidade 1 e o texto "N un. — descrição".
- Na DANFE isso **não serve**: o item é o produto do cadastro, com a
  descrição dele, e 26 válvulas precisam sair como 26. A linha vira **dois
  itens do mesmo produto**: (q−1) a u e 1 a u + o resto. Ex.: 26 válvulas
  por R$ 6.690,00 → 25 × 257,30 + 1 × 257,50. Unitário com centavo fracionado
  dependeria da configuração de casas decimais do Omie, que não dá para
  conferir sem emitir.

## Itens editados só na nota (30/11/2026)

Pedido do Pedro: editar a nota sem mexer no orçamento que o cliente aprovou.
No papel da nota, **"editar na nota"** troca as células por campos:
descrição e lista de serviços (NFS-e), quantidade e unitário. O total de cada
linha e o da nota acompanham a digitação; **Salvar na nota** grava.

- **Onde mora:** `nota_rascunho.itens_editados = { base, lista }`, pelo
  `PUT /nota/rascunho { itens }`. O orçamento e as linhas dele não mudam.
- **O que muda:** `_conferir` aplica a lista por cima dos itens calculados
  (já rateados), e o **total da nota passa a ser a soma editada** — a
  cobrança (parcelas, boleto), a assinatura dos impostos e a OS/pedido da
  emissão saem disso. Com edição, a frase do rateio some e entra "Itens
  editados só na nota. O OR-… continua como foi aprovado (R$ …)".
- **DANFE:** a descrição é a do produto no Omie; edita só quantidade e
  unitário.
- **Quando deixa de valer:** `base` é o hash dos itens que o orçamento
  produz (linha, descrição, serviços, produto, quantidade, unitário já
  rateado, tipo). Mudou um deles, a prévia devolve `itens_editados: "velho"`,
  a nota volta a seguir o orçamento e a página avisa. Mudança no orçamento
  que não muda a nota (ex.: o unitário de uma linha só, com total manual)
  mantém a edição.
- **Voltar:** "Voltar a seguir o orçamento" (`itens: null`). "Descartar
  rascunho" também desfaz.
- Nota sem orçamento (113) não tem o botão: os itens dela já são da nota.

Teste: `scripts/testes/nota-itens-editados.test.js` (14/14).

## Cliente no Omie

1. `condominios.omie_cliente_codigo` (cache da 090), se já houver.
2. Senão, `ListarClientes` filtrando pelo CNPJ. O filtro aceita o documento
   com ou sem máscara.
3. Senão, `UpsertCliente` com `codigo_cliente_integracao = COND-<id>` e o
   endereço do cadastro (rua e número separados por regex).

Em 17/11/2026, 97 dos 118 condomínios já existiam no Omie pelo CNPJ.

⚠️ **Cliente avulso (pessoa física) não é criado automaticamente.** O
endereço dele é texto livre, e inventar bairro e CEP seria pôr dado errado em
documento fiscal. Se não existir no Omie, a emissão para com a instrução de
cadastrar lá.

**Antes da primeira nota (30/11/2026).** Até aqui o código do Omie só ia para
o prédio na emissão, e os e-mails da nota só eram lidos com o código: cliente
novo, cadastrado no Omie à mão (LK2), aparecia "Nenhum e-mail achado no Omie"
justo na primeira nota. Agora a página da nota (`destinatarios` →
`_codigoOmiePeloDocumento`) faz o passo 2 já ao abrir: `ListarClientes` pelo
CPF/CNPJ, só leitura. Achado num prédio, o código fica gravado nele (o mesmo
vínculo que a emissão faria) e a página traz os e-mails e diz "já
cadastrado". Avulso: só os e-mails, nada gravado. Não achado, a resposta fica
guardada por 10 min; Omie fora do ar não impede a página de abrir. Teste:
`scripts/testes/nota-cliente-omie.test.js` (7/7).

## Retomável e sem duplicar

- `cCodIntOS` / `codigo_pedido_integracao` `= ORC-<id>`, determinístico.
  Antes de criar, `ConsultarOS` / `ConsultarPedido` por ele: uma OS ou pedido
  criado numa tentativa que caiu é **achado**, não duplicado. Dois documentos
  seriam duas notas.
- **Trava** no `UPDATE ... WHERE nota_status IS NULL OR 'erro'` contra clique
  duplo e duas abas. Um `processando` sem OS nem pedido e parado há mais de 5
  minutos é emissão que morreu no meio (deploy, queda) e pode ser retomado.
- `FaturarOS` só roda se `StatusOS.cFaturada` não for `S`;
  `FaturarPedidoVenda`, se o pedido não estiver na etapa `60`.
- **Trocar de tipo depois de uma falha é bloqueado.** Se a tentativa anterior
  deixou uma OS no Omie e agora a classificação pede DANFE (ou o contrário),
  seguir criaria o segundo documento para o mesmo orçamento. A prévia manda
  conferir no Omie.

## Depois do faturamento

A prefeitura (NFS-e) e a SEFAZ (DANFE) processam por conta própria, e o
número da nota pode não existir no instante em que a rota responde. Daí
`nota_status`:

| status | quando |
|---|---|
| `processando` | faturou e o número ainda não voltou. O botão **Atualizar** relê |
| `emitida` | `StatusOS` com `cFaturada S` e `ListaRpsNfse[0].nNfse`. Grava número e `cUrlNfse` (consulta pública nfse.gov.br) |
| `erro` | exceção na emissão, ou mensagens da prefeitura sem número. Texto em `nota_erro`; o trilho mostra **Tentar de novo** |
| `cancelada` | `cCancelada S` (cancelada no Omie). Reemitir pelo sistema é bloqueado: o `ORC-<id>` já pertence à OS cancelada |

**`nota_emitida_em` é a hora da emissão no Omie** (01/12/2026): NFS-e
`dDtFat`/`cHrFat` do `StatusOS`, DANFE `ide.dEmi`/`hEmi`, no horário de
Brasília. Antes era a hora do primeiro Atualizar que via a nota, e a DANFE
808, autorizada em 30/11 às 16h25, apareceu "autorizada em 01/12, 12:46". É
por essa hora que se conta o prazo de **24 h para cancelar** a NF-e na SEFAZ-SP.

**DANFE:** `ConsultarNF` com `nIdPedido` (o único método que filtra por
pedido; o `ListarNF` não filtra). Antes da nota existir ele responde
Client-107 "NF não cadastrada para o pedido", que é **processando**, não erro.
Com a nota: número em `ide.nNF`, `ide.dCan` preenchido = cancelada,
`ide.cDeneg S` = denegada (erro). O PDF vem de `ObterNfe`
(`/produtos/dfedocs/`, campo `cPdf`), e `cCodStatus "0"` ("Documentos
gerados com sucesso") é o que marca **emitida**.

⚠️ **O `cPdf` vence em 24 h.** É um atalho `click.omie.com` que redireciona
para o `cdn.omie.com.br` com assinatura da AWS (`Expires` = agora + 86400,
medido em 03/12/2026). Até 03/12 o sistema gravava esse atalho e o botão
**DANFE (PDF)** caía, no dia seguinte, na tela "Você não tem permissão para
acessar essa URL". Agora `nota_url` guarda o `cLinkPortal` (página pública,
sem prazo na URL — é o que vai no e-mail de cobrança) e o PDF é pedido de novo
a cada clique por `GET …/nota/link` (`linkPdf` em
`src/services/nota-fiscal.service.js`). **Não servir `cPdf` gravado.** O código da NF fica em
`orcamentos.omie_nf_codigo`. Lido em 18/11/2026 contra o pedido 879 → NF 794.

⚠️ **`FaturarOS` mora em `/servicos/osp/`, não em `/servicos/os/`.** Quem
procura só na página da OS conclui que o método não existe. Foi o que
aconteceu aqui, e por algumas horas o roadmap dizia "faturar = etapa 50".

## ⚠️ Não existe ambiente de teste: kill-switch `OMIE_EMISSAO`

O Omie não tem sandbox de nota. Com as chaves no `.env`, um servidor local
apontando para o banco de **teste** emitiria nota **real** para um orçamento
de mentira. Por isso **emitir exige `OMIE_EMISSAO=1`**. Sem a variável, a
prévia e o Atualizar funcionam e o Emitir responde 503 "Emissão de nota
desligada neste ambiente". A página mostra o motivo.

- **Local:** nunca ligar.
- **Produção:** ligar no Railway quando for emitir a primeira nota
  acompanhada.

Testes de rota: `ratear`, bloqueios, trava, retomada e kill-switch foram
exercitados contra o banco de teste com o `omie.service` trocado por dublês.
Nenhuma chamada de escrita foi ao Omie.

A DANFE tem teste versionado: `node scripts/testes/nota-fiscal-danfe.test.js`
(banco de teste, Omie dublê, recusa rodar em outro banco). Cobre o rateio com
quantidade, os bloqueios, o caminho inteiro pelas rotas (prévia → emitir →
atualizar), o molde do pedido, a memória da escolha, a retomada sem
duplicar, a NFS-e pelo caminho de sempre e o kill-switch. **Não prova que o
Omie aceita o payload**: isso só a primeira DANFE real, acompanhada.
Desde 23/11/2026 (98/98) cobre também o banco (a conta na OS e no pedido), a
parcela única com data, o boleto automático depois da nota (só as parcelas
sem boleto, só os títulos desta nota), a recusa numa parcela, a trava de 1
minuto, o tentar de novo só no que faltou e o kill-switch do boleto.
**`GerarBoleto` nunca foi chamado de verdade pela nota**: a primeira nota com
boleto em produção é acompanhada no Omie.

## Pré-requisitos (fora do código)

- **Addon "APIs Omie"** na Omie Store: R$ 49,90/mês por aplicativo,
  contratado em 17/11/2026. Sem ele **toda** chamada falha, inclusive leitura,
  com "necessário ativar um addon na Omie Store". Atraso de pagamento pausa o
  serviço.
- `OMIE_APP_KEY` / `OMIE_APP_SECRET`: ficam em developer.omie.com.br →
  Aplicativos, não nas Configurações do ERP. **Nunca clicar em "Gerar nova
  chave"**: isso derruba quem já usa as atuais.
- Certificado A1 já está no Omie (exigido pela DANFE).

## Fora do escopo por enquanto

- Orçamento de **limpeza de reservatório e dedetização** (`tipo` ≠ `pecas`)
  usa outro código de serviço (dedetização é 07.13). Bloqueado com mensagem;
  continua sendo emitido no Omie.
- DANFE para **fora de SP**: bloqueada, emitida no Omie.
- Cadastrar produto novo no Omie pelo sistema (o NCM é com o contador).
- Enviar a nota por e-mail junto com o orçamento.

---

Relacionados: [orcamentos-envio.md](orcamentos-envio.md) ·
[ordens-servico.md](ordens-servico.md) · [../banco-de-dados.md](../banco-de-dados.md) ·
[../api.md](../api.md)

## A página nova (26/11/2026)

A estrutura da página do nota mudou (maquete aprovada pelo Pedro):
ver [redesenho-admin.md](redesenho-admin.md#orçamento-e-nota-a-estrutura-nova-26112026).

## Cobrado pelo Omie, fora do sistema (02/12/2026, migration 117)

**O problema.** A fila "Orçamentos aprovados sem nota" (Financeiro, Hoje,
ficha do prédio) pegava todo aprovado sem `nota_status`. Os aprovados de antes
da emissão pelo sistema (julho a outubro, 48 orçamentos, ~R$ 93 mil) já tinham
sido cobrados à mão pelo Omie e apareciam como pendência.

**A marca.** `orcamentos.cobrado_fora_em` (+ `_por`, `_obs`). Não é nota: as
colunas `nota_*` ficam vazias, a aba Notas não mostra e a cobrança não
reconhece título por ela. Casar cada orçamento com a nota do Omie por cliente e
valor foi descartado: o valor da nota nem sempre bate, e ligação errada é pior
que marca explícita.

**Na tela.**
- Financeiro → Faturar → Orçamentos aprovados sem nota: **"Já cobrado"** na
  linha (com confirmação), ao lado de "Emitir nota".
- Ficha do orçamento aprovado sem nota: bloco "Já cobrou este orçamento direto
  pelo Omie?" → **"Já cobrado pelo Omie"**; marcado, mostra quem e quando e o
  **Desfazer**. "Preparar a nota" continua lá, sem destaque.
- Lista de orçamentos: a etapa "Nota fiscal" diz "cobrado pelo Omie".

**A regra única** é `_orcFaltaNota(o)` em `public/admin.js` (aprovado, sem
`nota_status`, sem `cobrado_fora_em`, e desde 02/12/2026 não `origem = 'nota'`:
a nota sem orçamento não emitida é rascunho, não pendência). Tela nova que conte "aprovado sem nota"
usa ela; no servidor, o contador do Relatórios repete a condição.

**Lote de 02/12/2026.** Os aprovados antes de 24/11/2026 (primeira nota pelo
sistema) foram marcados em produção com `cobrado_fora_por` NULO e o porquê em
`cobrado_fora_obs`. Ficaram na fila os de depois: OR-000347 (26/11) e as notas
sem orçamento NT-000354 e NT-000355 (01/12).
