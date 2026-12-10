---
tags:
  - projeto
  - fluxo
aliases:
  - Redesenho do admin
  - Ficha do condomínio
  - Admin por condomínio
  - Admin claro
---
# Redesenho do painel admin — o condomínio como eixo (✅ fases 1 a 5 prontas, 18/11/2026)

> **Sobe só para alguns logins (20/11/2026).** Em produção o painel novo vale
> só para os e-mails da `PAINEL_NOVO`; os outros veem a cópia congelada do
> admin de antes. Ver [painel-novo.md](painel-novo.md).

Plano aprovado pelo Pedro em 18/11/2026. **As cinco fases estão implementadas
na branch `feature/admin-condominio`** (sem merge, sem deploy) — ver as seções
"O que foi implementado" no fim. O
estado atual do painel está em [painel-admin.md](painel-admin.md); o "porquê"
das escolhas, em [decisions.md](../../memory-bank/decisions.md) (seção
"Painel admin — o condomínio como eixo e fundo claro").

Pedido de origem, nas palavras dele: *"o sistema está completamente bagunçado e
pouco profissional, além de estar pesado visualmente"* e *"diversas telas para
coisas que são parecidas — podia ter uma tela de condomínios, selecionando um
condomínio você teria acesso a todos os orçamentos, contrato, O.S., NF etc."*

---

## Diagnóstico (medido em 18/11/2026, banco de teste, 1440×900)

1. **O condomínio existe em três pedaços, e nenhum é inteiro.**
   - Gaveta do Dashboard (`drawer-panel`): Telemetria · Chamados · WhatsApp ·
     O.S. · Orçamentos.
   - Coluna de ficha em Clientes: cadastro, chamados, contrato, responsáveis.
   - Orçamentos: a tabela já virou lista de **prédios**, por conta própria.

   Contrato, plano, nota fiscal e equipamentos não aparecem em nenhuma delas.
   Ver a vida de um prédio exige 6–7 telas e escolher o prédio de novo em cada
   uma.
2. **15 itens no menu, 9 deles no mesmo molde** (faixa → abas → tabela →
   ficha, ver "Os três moldes" em [painel-admin.md](painel-admin.md)). Muda só
   o documento. A sidebar precisou de 8 degraus de `@media (max-height)` só
   para caber.
3. **O peso visual vem de repetição:**
   - faixa de números que repete as abas logo abaixo (O.S.: "Total 2 ·
     Finalizadas 1 · Em rascunho 1 · A enviar 1" na faixa **e** nas abas);
   - mono em caixa alta em quase todo rótulo;
   - card dentro de card, cada número com o ícone em caixinha própria;
   - âmbar em tudo (aba ativa, botão, prédio selecionado, contador, menu), e
     por isso ele deixa de dizer "olhe aqui".

## O que o mercado faz (pesquisa de 18/11/2026)

Referências: Jobber e ServiceTitan (gestão de serviço de campo, EUA), Auvo e
Field Control (Brasil). O padrão é o mesmo nos quatro:

- **O cliente é o registro central.** No Jobber, pedidos, orçamentos, serviços e
  faturas ligam ao cliente, e a página do imóvel tem abas com o trabalho em
  andamento, os pedidos, os orçamentos e os serviços daquele local.
- **O menu mantém uma lista por tipo de documento** (Clientes, Pedidos,
  Orçamentos, Serviços, Faturas). Cada uma é uma lista simples da carteira
  inteira.
- **A tela inicial mostra o que pede ação**, não um painel de números.

Daí a regra deste plano: **a ficha do prédio e a lista da carteira são o mesmo
componente**, um com filtro de condomínio, o outro sem.

Fontes: [Jobber — Client basics](https://help.getjobber.com/en/articles/client-basics/) ·
[Jobber — Navigating Jobber](https://help.getjobber.com/en/articles/navigating-jobber/) ·
[ServiceTitan — Customer portal](https://help.servicetitan.com/docs/the-new-customer-portal-end-user-experience) ·
[Omie — equipes externas integradas ao ERP](https://www.omie.com.br/blog/como-integrar-uma-gestao-de-equipes-externas-ao-erp-omie/)

---

## O menu (de 15 itens para 9)

| Menu | O que reúne | Sai de |
|---|---|---|
| **Início** | Fila do que pede ação: alerta, chamado fora do prazo, orçamento aprovado sem nota, O.S. a enviar, contrato vencendo. Visão geral da telemetria. | `dashboard`, `alertas`, `telemetria` (visão geral) |
| **Agenda** | Técnicos, preventivas do mês, mapa. | `mapa`, `planos` (acompanhamento do mês) |
| **Condomínios** | Lista + **ficha do condomínio**. | `cadastros`, gaveta do Dashboard |
| **Chamados** | Lista da carteira. | `chamados` (+ `whatsapp` quando ligado) |
| **O.S.** | Lista da carteira. | `ordens-servico` |
| **Orçamentos** | Lista da carteira (avulsos + solicitados pelos técnicos). | `orcamentos` |
| **Financeiro** | Notas fiscais, contratos, planos (cadastro). | `contratos`, `planos`, notas |
| **Relatórios** | Como está. | `relatorios` |
| **Configurações** | Inclui Colaboradores. | `config`, `tecnicos` |

`equipamentos` passa a morar dentro da ficha (aba própria) e continua tendo a
lista da carteira acessível a partir dela. ⚠️ **Nada é retirado do menu sem
autorização explícita** (regra do [CLAUDE.md](../../CLAUDE.md)): durante a
transição as telas antigas continuam alcançáveis.

⚠️ **Perfil `operador`** vê hoje `alertas`, `chamados`, `telemetria`, `mapa` e
`config` (Conta), com 403 no servidor nas outras. O menu novo tem de produzir o
mesmo recorte: Início, Chamados, Agenda e Configurações. Ver
[autenticacao.md](autenticacao.md).

## A ficha do condomínio

**Cabeçalho fixo:** nome fantasia (razão social só quando difere — mesma regra
do `condo-picker.js`), nível agora, estado da bomba, chamados abertos, contrato
vigente.

**Abas:** Resumo · Telemetria · Chamados · O.S. · Orçamentos · Notas fiscais ·
Contrato e plano · Equipamentos · Contatos.

**Resumo = linha do tempo do atendimento:** chamado → O.S. → orçamento →
aprovado → nota, na ordem em que aconteceu. É a história que hoje está
espalhada por cinco telas.

**Reaproveitado sem mexer:** o modal de orçamento em tela cheia, o modal de
O.S., o modal da nota pelo Omie ([nota-fiscal.md](nota-fiscal.md)), o de
contrato.

**Endereço próprio:** `#/condominios/123/orcamentos`. Hoje nenhuma tela tem
endereço (`showSection` alterna `.section` no mesmo documento), então voltar,
recarregar e mandar link não funcionam.

## Visual: fundo claro

| Camada | Cor |
|---|---|
| Área de trabalho | Branco levemente acinzentado, não branco puro |
| Menu lateral | Marinho (é onde a marca fica) |
| Gavetas, fichas, modais | Azul-acinzentado um degrau **mais escuro** que o fundo, para não virar "branco chapado" e mostrar que está por cima |
| Âmbar | Só ação e atenção |
| Verde / laranja / vermelho | Só estado (ok, alerta, crítico) |

Além da cor:

- **faixa de números** sai como padrão; fica um número só quando pede ação
  ("3 O.S. a enviar →");
- **mono em caixa alta** só em etiqueta pequena; título e nome de prédio voltam
  a ser texto com hierarquia de tamanho e peso;
- **bordas**: uma camada só, o fundo separa as áreas;
- **tabelas**: mais respiro, menos selos por linha.

⚠️ **O app mobile herda os tokens de `public/admin.css`.** Trocar os valores
globais deixa o app claro também. Plano: o tema claro entra como **remapeamento
de tokens no contêiner do painel** (a mesma técnica que viabilizou o Chapa em
agosto, ver [decisions.md](../../memory-bank/decisions.md)), e o app fica como
está até haver decisão própria. Não é paleta paralela: são os mesmos tokens com
outros valores numa subárvore.

---

## Fases

| # | Fase | Muda o visual? | Status |
|---|---|---|---|
| 1 | Endereço por tela (hash) | Não | ✅ 18/11 (branch) |
| 2 | Ficha do condomínio. Gaveta do Dashboard e ficha de Clientes passam a abrir a ficha | Sim, só a ficha | ✅ 18/11 (branch) |
| 3 | Menu novo + Início | Sim | ✅ 18/11 (branch) |
| 4 | Tema claro (tokens no contêiner do painel) + forma de sistema de gestão | Sim, tudo | ✅ 18/11 (branch) |
| 5 | Retirar as telas que sobrarem | Só com autorização (dada em 18/11) | ✅ 18/11 (branch) |

**Antes de começar:** fechar a branch `feature/nota-fiscal-omie` (090 e 091 em
produção, merge, push — ver [active-work.md](../../memory-bank/active-work.md)),
ou partir da `main`.

## Riscos já conhecidos

- `admin.js` tem ~17.900 linhas num arquivo só. A fase 1 é o que separa as
  listas em funções que recebem filtro; sem ela a ficha duplicaria código.
- Toda ação que grava precisa redesenhar a lista **e** agora também a aba da
  ficha (ver "Ação que grava redesenha a LISTA" em
  [painel-admin.md](painel-admin.md)).
- Cache em 3 camadas a cada mudança de `admin.js`/`admin.css`
  ([CLAUDE.md](../../CLAUDE.md)).
- Os degraus de `max-height` da sidebar ficam obsoletos com 9 itens. Remedir
  antes de apagar.

---

## O que foi implementado (fases 1 e 2, 18/11/2026)

Branch `feature/admin-condominio`, criada a partir de `feature/nota-fiscal-omie`
(a ficha precisa do modal de nota). **Sem merge e sem deploy:** depende da
branch da nota subir primeiro.

### Arquivos

| Arquivo | O quê |
|---|---|
| `public/admin-condominio.js` (novo) | Roteador por hash + a ficha inteira. Roda **depois** do `admin.js` e usa os globais dele. Mesmo molde do `condo-picker.js`: arquivo à parte |
| `public/admin.js` | `showSection` chama `_rotaAoMostrar` no fim; `ver-condo`, `ver-condo-modal`, o `ver-condo` do WhatsApp e o pin do mapa do Dashboard abrem a ficha; o botão da coluna de Clientes virou "Abrir ficha do condomínio" |
| `public/admin.html` | Seção `data-section="condominio"` (só o contêiner `cfRoot`) + o script do arquivo novo |
| `public/admin.css` | Bloco `.cf-*` no fim, **só com tokens** (a fase 4 remapeia) |

Versões: `admin.js?v=371`, `admin.css?v=277`, `admin-condominio.js?v=3`.
Nenhum endpoint novo, então o `sw.js` não mudou.

### Endereço por tela

`#/<data-section>` para as 15 seções e `#/condominios/<id>[/<aba>]` para a
ficha. Voltar e avançar do navegador, F5 e link colado funcionam. O endereço
obedece a nav: seção escondida para o perfil (operador) é ignorada.

### A ficha

- **Cabeçalho:** nome fantasia, razão social quando difere, bairro e cidade, e
  três **fatos em frase** (Água, Chamados, Contrato) clicáveis para a aba.
  Não é faixa de KPI.
- **Abas:** Resumo · Telemetria · Chamados · WhatsApp (só com a integração
  ligada) · O.S. · Orçamentos · Notas fiscais · Contrato e plano ·
  Equipamentos · Contatos.
- **Resumo:** "Pede atenção" (reservatório sem sinal ou baixo, chamado em
  aberto, resposta do cliente sem baixa, aprovado sem nota, O.S. a enviar,
  contrato vencendo em 30 dias) e o **histórico** com chamados, O.S.,
  orçamentos, notas e contratos na ordem em que aconteceram (25 mais recentes).
- **Cada linha abre o modal que já existe:** O.S. → `abrirOSDetalhe`,
  orçamento e nota → `_orcAbrirDaBancada`, contrato → `_ctrAbrirModal`,
  chamado → seção Chamados com ele selecionado, equipamento → `/e/<código>` em
  outra aba. "Abrir chamado" e "Novo orçamento" já vêm com o prédio escolhido.

### ⚠️ Desvio do plano: a ficha tem tabela própria

A fase 1 previa que as listas das telas existentes passassem a aceitar um
filtro de prédio. **Não foi feito assim.** As tabelas de O.S., Orçamentos e
Contratos são acopladas aos seus KPIs, abas, busca e seleção em lote; dar a
elas um filtro mexeria nas ~80 ações que gravam. A ficha lê **as mesmas
coleções** (`_osData`, `_avData`, `_chamadosData`, `_statusData`) e abre **os
mesmos modais**, mas desenha linhas próprias, mais simples. O que se repete é
só o HTML da linha, não regra de negócio.

### ⚠️ Armadilhas

- **A ficha se redesenha pelos ganchos, não por polling.** O fim do
  `admin-condominio.js` embrulha `_osRenderTabela`, `_avRenderTudo`,
  `renderChamados`, `renderClientes` e `_ctrRefrescarListas` (este também
  busca de novo os contratos). Função declarada no topo de script clássico é
  propriedade de `window`, e as chamadas internas do `admin.js` passam por
  ali. **Ação nova que grava precisa chamar um desses no sucesso**, senão a
  ficha fica velha (a mesma regra de 09/10 em
  [painel-admin.md](painel-admin.md)).
- **Trocar de aba não busca nada.** Contratos, planos e equipamentos são
  buscados ao abrir o prédio, ou com dado de mais de 1 min. Na primeira versão
  cada clique de aba refazia as três buscas.
- **O modal de plano mora DENTRO da seção Planos** (`pmModal`), então não
  abre por cima da ficha. A linha do plano leva à tela Planos.
- **O modal de novo chamado mora numa closure** (`_ncAbrir` não é global). A
  ficha clica no botão `btnNovoChamado` e escolhe o prédio por
  `CondoPicker.montar(...).definir(id)`, que dispara o `change` que carrega
  os orçamentos aprovados do prédio.
- **A gaveta (`drawer-panel`) não foi apagada.** Ela continua aberta por
  "ver conversa" no WhatsApp, que mostra o chat dentro dela e a ficha não tem.

### Testado (banco de teste, 18/11/2026)

Desktop 1440×900 e celular 375×812, sem rolagem horizontal. Conferido: o
endereço muda em cada seção e aba; F5 em `#/condominios/13/contatos` volta na
mesma aba; o voltar do navegador anda entre as abas; os modais de orçamento e
de O.S. abrem pela ficha; "Abrir chamado" já vem com o prédio; o pin do mapa e
o botão da coluna de Clientes abrem a ficha. **Não testado:** o perfil
operador (a regra só lê a nav) e salvar um documento pela ficha para ver o
gancho redesenhar.

---

## O que foi implementado (fase 3, 18/11/2026)

Mesma branch. Menu de 15 itens para **9 grupos**, tela **Início** e lista
geral de **Notas fiscais**.

### Arquivos

| Arquivo | O quê |
|---|---|
| `public/admin-nav.js` (novo) | Monta o menu de 9 grupos e as subabas; embrulha o `showSection` |
| `public/admin-carteira.js` (novo) | Telas Início e Notas fiscais (a carteira inteira) |
| `public/admin.html` | Seções `inicio` (agora a de abertura, `is-active` no HTML) e `notas`; dois itens novos na nav antiga; menu mobile: Dashboard → Início, Cadastros → Condomínios |
| `public/admin.js` | Só `_sectionTitles`: `inicio`, `notas`, e o Dashboard passa a se chamar "Painel" |
| `public/admin.css` | `.nav-sub`, `.ic-*`, `.nf-*` no fim, só tokens |

Versões: `admin.js?v=372`, `admin.css?v=281`, `admin-nav.js?v=3`,
`admin-carteira.js?v=2`.

### Os grupos

| Grupo | Subabas |
|---|---|
| Início | Pede ação (nova) · Painel (o antigo Dashboard) · Alertas · Telemetria |
| Agenda | Mapa · Preventivas |
| Condomínios | Condomínios · Equipamentos (a ficha também acende o grupo) |
| Chamados | Chamados · WhatsApp (quando ligado) |
| O.S. | — |
| Orçamentos | — |
| Financeiro | Notas fiscais (nova) · Contratos |
| Relatórios | — |
| Configurações | Configurações · Colaboradores |

**Nenhuma tela saiu.** Grupo com uma tela só não mostra subaba. Clicar no
grupo volta à última subaba usada nele. O badge do grupo é a soma dos badges
das subabas.

### ⚠️ A nav antiga continua lá, escondida, e manda

O `<nav class="nav">` original recebe `nav-antiga` + `hidden`, e o menu novo
é montado **a partir dele**. O `admin.js` continua escrevendo nos itens
antigos: o perfil operador esconde por `style.display`, os badges moram
neles, o `showSection` marca `.active` neles. Um `MutationObserver` na nav
antiga ressincroniza o menu novo (é como o WhatsApp aparece depois do boot).
**Para esconder uma tela de um perfil, continue escondendo o item antigo**; o
grupo some sozinho quando fica sem subaba visível.

⚠️ Os itens novos têm `data-grupo`, **nunca** `data-section`: todo
`.nav-item[data-section="x"]` do `admin.js` precisa continuar achando o item
antigo.

### ⚠️ O `showSection` agora tem dois embrulhos

`admin-nav.js` e depois `admin-carteira.js` trocam `window.showSection`. O
primeiro troca uma tela que o perfil não vê pela primeira visível do grupo (o
menu mobile manda `inicio` para o operador, que cai em Alertas); o segundo
carrega Início e Notas quando elas abrem. Chamada interna do `admin.js` passa
pelos dois, porque o nome é resolvido no `window`.

### Início

"N coisas pedem ação na carteira", e um bloco por tipo, o mais antigo
esperando primeiro, até 8 por bloco (o resto vai para a tela do tipo):

| Bloco | Regra (a mesma do resto do admin) |
|---|---|
| Urgente | reservatório sem sinal ou abaixo de 20% + `_chamadosAlertaAbertos()` (P1/P2 ou fora do prazo) |
| Cliente respondeu, falta dar baixa | `_avPendente` |
| Aprovado, sem nota fiscal | `status = aprovado` e sem `nota_status` |
| Nota com erro | `nota_status = erro` (só aparece quando tem) |
| O.S. finalizada, não enviada | `_osFaltaEnviar` |
| Contrato vencendo em 30 dias | `GET /contratos?vencendo_em_dias=30` |

O nome do prédio leva à ficha (no caso do reservatório, à aba Telemetria); o
resto abre o documento. Redesenha no polling (`carregarTelemetria`,
`carregarAtendimento`) e depois de gravar (mesmos ganchos da ficha).

### Notas fiscais

A nota mora no orçamento (uma por orçamento), então a lista é `_avData`
filtrado: abas Emitidas e em andamento · Emitidas · Processando · Com erro ·
Aprovados sem nota, mais busca por número da nota, do orçamento ou nome do
prédio. A linha abre a ficha do orçamento, onde a nota é emitida.

### Perfil operador

Vê 4 grupos: Início (só Alertas e Telemetria), Agenda (só Mapa), Chamados
(sem WhatsApp) e Configurações (só Conta). As duas telas novas ficam
escondidas para ele, porque leem rotas `gestaoOnly`. Endereço de tela que ele
não vê (`#/orcamentos`) é ignorado.

### Testado (banco de teste, 18/11/2026)

Admin no desktop 1440×900 e no celular 375×812 (sem rolagem horizontal);
operador no desktop. Conferido: Início abre como tela inicial e o endereço é
substituído, não empilhado; subabas trocam de tela e lembram a última; a ficha
acende "Condomínios"; voltar do navegador entre ficha e lista; o menu mobile
acende um item só. **Corrigido no teste:** a subaba nascia com 0 de altura
(coluna flex, ver o comentário no CSS) e herdava a borda de botão do
navegador; "Aprovado sem nota" mostrava "· —" em orçamento sem valor.
**Não testado:** a tela Início com o WhatsApp ligado, e o operador no celular.

---

## O que foi implementado (fase 4, 18/11/2026)

Mesma branch. Tudo em `public/admin.css`, em dois blocos no fim do arquivo
("FASE 4 DO REDESENHO" e "A FORMA DOS SISTEMAS DE GESTÃO"), mais os rótulos
das faixas de número no `admin.js`. Versões: `admin.js?v=373`,
`admin.css?v=288`.

### A cor

| Camada | Valor |
|---|---|
| Campo (`.main`) | `#f3f5f9` |
| Cartão, topo, tabela | branco, borda `rgba(6,16,51,.12)` |
| Modal e gaveta | `--chapa` (`#e8ebf2`), um degrau mais escuro que o campo |
| Menu lateral | marinho, como antes |
| Linha selecionada | `#e3eaf7` (azul-acinzentado), não marinho nem âmbar |

O `.main` redeclara os mesmos tokens que o `.modalBox` já redeclarava. Os
modais moram fora do `.main` no HTML (só o `#cfgModalOverlay` mora dentro, e o
`.modalBox` ganha dele), então eles não mudaram de cor.

⚠️ **Preenchimento amarelo agora é `var(--amarelo)`, não `var(--accent)`.**
Dentro do `.main` o `--accent` vira tinta âmbar escura (`--atencao-t`), para o
amarelo continuar legível como texto. Regra nova que pinta FUNDO amarelo usa
`--amarelo`; texto e borda usam `--accent`. Era a regra do preenchimento cru,
que a fase aplicou às 13 regras que a descumpriam.

### A forma

Pedido do Pedro no meio da fase: *"fica a vontade para fazer mudanças
significativas, me incomoda como está hoje, deixa como é nos sistemas
profissionais"*.

- `--corte` e `--corte-p` valem `none` no `:root`: o chanfro some do admin
  inteiro, inclusive do menu e dos modais.
- Cartão (`.card`, `.rc`, colunas de Chamados): uma peça com borda de 1px e
  canto de 10px. A construção de duas camadas (anel no fundo, placa no
  `::before`) ficou desligada por `display: none` no `::before`.
- Botão: fundo branco, borda fina, canto de 6px; o primário é amarelo sólido.
- Abas de filtro dentro da tela (`.wa-tabs` fora da `.nav-sub`): controle
  segmentado (trilho cinza, aba aberta em branco). As subabas do topo, que são
  navegação, continuam texto sublinhado, agora em marinho.
- Selos de estado em pílula, sem caixa alta.
- Cabeçalho de tabela, `.lbl` e rótulos de faixa em Archivo, sem caixa alta. O
  Martian Mono ficou para número e código.
- Menu: o item aberto é um degrau de claro com o ícone em âmbar, em vez da
  placa amarela.

⚠️ O raio passa por cima do `body *:not(...) { border-radius: 0 }` do começo
do arquivo porque toda regra nova tem dois seletores de classe. Regra nova com
um seletor só sai quadrada.

### Testado (banco de teste, 18/11/2026)

Desktop 1440×900 nas 17 telas e celular 375×812 (Telemetria, Chamados, ficha
do condomínio), sem rolagem horizontal. Varredura de contraste por script em
todas as telas: **nenhum texto abaixo de 3,2:1** sobre o fundo real (a
primeira passada achou 9, todos cor escrita à mão para o marinho). Modal de
O.S. aberto pela lista. **Não testado:** o perfil operador e o WhatsApp
ligado.

O [DESIGN.md](../../DESIGN.md) ganhou a seção "O registro de gestão (painel
admin)" com os valores acima, e as passagens que davam o admin como marinho
com chanfro foram marcadas como anteriores a 18/11.

### Handlers inline que a CSP bloqueava (achado na fase 4)

O console mostrava um erro de CSP (`script-src-attr 'none'`) a cada
carregamento. O diff confirmou que a fase 4 não os criou: eram seis handlers
inline de março a setembro, todos bloqueados pelo helmet desde que existem.
Três eram defeito de verdade:

| Onde | O que fazia | Efeito do bloqueio |
|---|---|---|
| `oninput` da busca do `#modalOverlay` | filtrar a lista | a busca nunca filtrou (modal sem uso desde 31/07) |
| `onclick` do "Refazer" da IA no WhatsApp | apagar o cache antes de pedir de novo | "Refazer" devolvia a mesma resposta |
| `onsubmit="return false"` em 3 formulários de envio de e-mail (O.S., lote de O.S., orçamento) | impedir o envio | Enter num campo enviava o formulário e recarregava o painel |
| `onmouseover`/`onmouseout` no seletor de cliente do contrato | hover | o hover nunca acendeu |

Agora: listener de `input` no `admin.js`, `data-refazer` tratado no delegado
`data-wa-action`, `data-sem-envio` com um `submit` delegado no `document`, e a
classe `.ctrs-pick-item` com `:hover` no CSS. Depois disso o console carrega
sem nenhum erro de CSP. `admin.js?v=374`, `admin.css?v=289`.

---

## O que foi implementado (fase 5, 18/11/2026)

Autorizada pelo Pedro: *"faz a 5 e os testes em aberto"*. A regra usada para
decidir o que sai: **só sai o que já existe em outro lugar**. Nenhuma
informação ficou sem tela.

### O que saiu

| Peça | Onde ela continua | Linhas |
|---|---|---|
| **Gaveta do condomínio** (`#drawerPanel`, `abrirDrawer` e as 5 abas) | a ficha do condomínio (fase 2) e a tela WhatsApp | ~430 de JS, 30 de HTML |
| **Modal antigo de KPIs** (`#modalOverlay`, `abrirModal`, `renderModalLista`) | os números do Painel já levam à tela filtrada desde 31/07 (`_DASH_DRILL`) | ~90 de JS, 30 de HTML |

O último caminho que ainda abria a gaveta era o card **"Conversas recentes"**
do Painel, que a usava só para mostrar o chat. Agora ele abre a tela WhatsApp
com a conversa selecionada, onde também dá para responder, assumir e pedir à
IA. `getListaPorKey` **ficou**: a prévia do hover dos números (`showTip`)
ainda a usa.

⚠️ **Uma função da gaveta era chamada de fora dela.** O
`renderTelemetriaVisuais` chamava `atualizarGaugesDrawerSeAberto`, e sem ela a
telemetria parava de atualizar ("Erro ao atualizar telemetria" no topo). Foi
pego no teste e tirado. A conferência que pegou é a que vale repetir em toda
retirada: listar as funções que sumiram e procurar cada nome no que sobrou.

**O que ficou de propósito:**
- O CSS da gaveta (`.drawer-*`) continua no `admin.css`. Ele é inofensivo e
  aparece em seletores agrupados com o `.modalBox`; tirar é limpeza à parte.
- A **nav antiga escondida** continua mandando no menu novo (ver fase 3). Ela
  não é tela, é a fonte de perfil, badge e item ativo; trocá-la é reescrita,
  não retirada.
- A **faixa de números** no topo das telas continua: cada número é um atalho
  para a lista filtrada, ou seja, função, não enfeite. Fica para decisão
  própria.

### O perfil operador e a ficha

⚠️ **Achado no teste, e era defeito da fase 2.** O operador não tem a tela
Condomínios, mas chega na ficha pelos botões "ver condomínio". A ficha fazia 5
pedidos que o servidor recusa (403) e mostrava abas que ele não lê (O.S.,
Orçamentos, Notas, Contrato, Equipamentos), "Sem contrato" sobre um dado que
ele não pode ver e "Editar cadastro". Quem escondia isso antes era a gaveta.
Agora as abas têm `soGestao` em `admin-condominio.js`: para o operador elas
somem, a busca não sai, e o cabeçalho fica com Água e Chamados. "Abrir
chamado" continua.

Junto, dois defeitos antigos do operador: o boot pedia `/admin/orcamentos`
(403 desde 02/09, por causa do badge) e o menu do celular mostrava
"Condomínios", que para ele não leva a lugar nenhum. Os dois saíram.

### Os testes que estavam em aberto

| Teste | Como | Resultado |
|---|---|---|
| Perfil operador, desktop e celular | JWT da usuária 17 do seed | 4 grupos no menu, abre em Alertas, ficha com 4 abas, **nenhum 403 e nenhum erro** depois da correção |
| Início com o WhatsApp ligado | item revelado + `fetch` dublado com uma conversa | Início abre normal; o card do Painel leva à conversa na tela WhatsApp |
| "Refazer" da IA | o mesmo dublê, contando as chamadas | "Resumir" de novo usa o cache (1 chamada); "Refazer" pede de novo (2 chamadas, texto novo) |
| Gravar pela ficha | "Abrir chamado" na ficha, no banco de teste | a ficha passou de "4 em aberto" para "5" sozinha, com a linha nova; cancelado, voltou a 4 |

⚠️ **O WhatsApp não foi testado de verdade**: o banco de teste não tem
conversa e o item do menu nasce escondido no HTML (a integração está pendente
de configuração). O que foi provado é a tela e as ações com dado dublado.

O chamado **#950** ("[TESTE fase 5] gancho da ficha") ficou **cancelado** no
banco de teste.

⚠️ **A tela WhatsApp estava fora da varredura visual da fase 4** (escondida) e
saiu com painéis cinza: preto translúcido escrito à mão que escurecia o
marinho. Corrigido no fim do `admin.css`. O cabeçalho do chat continua
apertado (nome quebrando ao lado dos botões); é o layout de antes.

Versões: `admin.js?v=376`, `admin.css?v=290`, `admin-condominio.js?v=4`.

---

## Piloto de tela: Ordens de Serviço (✅ 18/11/2026)

Pedido do Pedro depois da fase 5: *"por mais que você tenha feito um trabalho
visual, as telas continuam iguais, com as informações, funcionalidades e
botões do mesmo jeito"*. As fases 1 a 5 mudaram navegação e pele; o piloto
muda a **estrutura** de uma tela, para virar o molde de Chamados, Orçamentos e
Contratos. Nenhuma informação saiu da tela.

### Lista

| Antes | Agora |
|---|---|
| Faixa de 5 números em cima | Uma frase: total, quantas abertas no mês, quantas em andamento; e "N finalizadas esperando envio ao cliente →", que leva à aba |
| 10 colunas | 6: seleção, O.S. (data embaixo), condomínio (técnico embaixo), serviço, situação, ação |
| Resultado, Status e E-mail em 3 colunas | Uma coluna **Situação**: "Em andamento / técnico chegou 14/09" ou "Finalizada 27/07 · Paliativo / Falta enviar ao cliente" |
| Três ícones por linha (olho, documento, envelope) | Uma ação com nome quando há o que fazer: "Enviar" (falta enviar) ou "PDF"; a linha abre a ficha |
| Nome do prédio em texto | Link para a ficha do condomínio |
| Abas "Em rascunho" e "A enviar" | "Em andamento" e "A enviar ao cliente" |
| Subtítulo "Documentos finalizados pelos técnicos" sobre uma lista com rascunho | "O técnico preenche no app; o escritório confere e envia ao cliente" |
| No celular, a tabela rolava de lado e escondia a situação | A linha vira cartão |

### Ficha (modal)

- O **estado** fica ao lado do número, em selo; antes era o fim do subtítulo.
- O.S. em andamento abre com um aviso: "O técnico ainda não finalizou esta
  O.S.", com a hora de chegada e por que ela ainda não pode ser enviada.
- **Só aparece a seção que tem conteúdo.** O que falta vira uma linha:
  "Ainda sem registro de tipo de serviço, verificações, peças, fotos e
  assinatura." Antes eram seis seções, cinco dizendo "nada".
- A coordenada crua vira "ver no mapa" (link); "sem GPS" continua dito.
- Prédio e chamado são links (ficha do condomínio, chamado selecionado).
- Botões com nome e na ordem da tarefa: "Enviar ao cliente" (primário),
  "Baixar PDF", "Editar". Antes "Editar" era o amarelo.

### Testado (banco de teste, 18/11/2026)

Desktop e celular 375px: lista, ficha em andamento e finalizada, links do
prédio e do chamado, atalho da frase para a aba, Editar → Cancelar, e o modal
de envio abrindo (fechado sem enviar). Sem erro de JS. `admin.js?v=378`,
`admin.css?v=294`.

### Segunda rodada: a O.S. vira página (18/11/2026)

Os três pontos que faltavam para o padrão dos sistemas de referência:

1. **Página própria em `#/os/<id>`**, não modal. Voltar e avançar do
   navegador, F5 e link colado funcionam. "Voltar" devolve a pessoa de onde
   ela veio (lista, ficha do condomínio, Início); quem chegou por link cai na
   lista. O grupo "O.S." do menu acende.
2. **Linha do tempo no topo**: Aberta → Técnico chegou → Finalizada → Enviada
   ao cliente, com a data de cada etapa; a próxima aparece como "a seguir" (ou
   "prédio sem e-mail").
3. **Cabeçalho com as ações gruda no topo** ao rolar (no desktop), e o
   conteúdo vai em duas colunas: o trabalho à esquerda, o atendimento (quando,
   onde, quem recebeu, chamado) à direita. Abaixo de 900px vira uma coluna.

⚠️ **Como foi feito sem reescrever a edição.** A caixa do antigo modal
(`#osFicha`) é **movida** para a seção `os-detalhe` na primeira abertura
(`_osMontarPagina`). Edição, envio por e-mail, PDF e pedido de assinatura
acham seus elementos pelo id, então continuaram funcionando. O
`#osModalOverlay` fica no HTML, vazio.

⚠️ **O GET `/ordens-servico/:id` não traz o e-mail do prédio**, e a primeira
versão da linha do tempo dizia "prédio sem e-mail" numa O.S. que a lista
marcava "Falta enviar". A página empresta o campo da lista; aberta direto pelo
link (lista ainda não carregada), ela só diz "a seguir".

Também corrigido de passagem: a ficha da O.S. aberta pela ficha do condomínio
ou pelo Início, sem a lista ter sido aberta antes, ficava com os botões do
cabeçalho sem ação (`_osBindEventos` só rodava ao entrar na lista).

Testado: lista → página → Voltar; avançar/voltar do navegador; F5 em
`#/os/1`; link do prédio e volta; abrir pela ficha do condomínio e voltar para
ela; Editar → Cancelar na página; cabeçalho grudando ao rolar; celular 375px
sem rolagem lateral. Sem erro de JS. Versões: `admin.js?v=380`,
`admin.css?v=297`, `admin-condominio.js?v=5`, `admin-nav.js?v=4`.

**Próximo:** levar o molde para Chamados, Orçamentos e Contratos. (✅ Feito
em 18/11/2026, nas seções abaixo.)

---

## O molde da O.S. em Chamados (18/11/2026)

Lista **com o painel ao lado** (não virou página como a O.S.): escolher e agir
rápido é o trabalho desta tela, e o operador vive nela. O resto do molde entrou:

| Antes | Agora |
|---|---|
| Faixa com Críticos, % resolvido e Tempo médio | Frase: em aberto · sem técnico · fora do prazo · % resolvidos e tempo médio, com "N críticos (P1) →" que leva à aba |
| Colunas ID, Chamado, Prioridade, Status, Aberto em | Nº (data embaixo), Chamado (prédio como link · categoria), **Situação** (prioridade, estado e prazo; embaixo, quem está com ele e há quanto tempo) |
| "⚠ SLA", "⏱ TTR" | "Fora do prazo", "Prazo de solução estourado" |
| Painel: título, descrição, "Informações" com 12 linhas, ações no fim | Topo com número, estado, prioridade, título, prédio (link) e as ações; **linha do tempo** (aberto → a caminho → chegou → resolvido/cancelado); "Quem está com ele" (técnico, condomínio, responsável, cliente, prazo) |
| "✓ Fechar", "✕ Cancelar", "↺ Reabrir" | "Marcar como resolvido" (primário), "Cancelar chamado", "Reabrir" |
| No celular, tabela rolando de lado | Cartões |

**Defeitos achados e corrigidos de passagem:**
- Chamado **cancelado** mostrava "Prazo: aguardando resposta" (a regra só
  olhava `fechado_em`).
- O boot do **operador** mandava sempre para Alertas, por cima do endereço: o
  F5 em `#/chamados` perdia a tela (código de antes da fase 1). Agora o
  endereço que ele vê ganha; o resto cai em Alertas.

⚠️ **Um script de edição cortou 1.559 linhas do `admin.js`** nesta rodada (o
marcador de início aparecia em três painéis "ch-detail" e o corte pegou o
primeiro). `node --check` passou, porque o que sobrou era JS válido. Pego pelo
`git diff --stat`, restaurado do commit e reaplicado com o início procurado
DENTRO da função e uma trava de tamanho. **Ao editar por script, conferir o
saldo de linhas antes de gravar.**

Testado: admin e operador (desktop), celular 375px, sem erro de JS e sem
requisição falhando. `admin.js?v=384`, `admin.css?v=303`.

---

## Orçamentos e Contratos no padrão dos sistemas de gestão (18/11/2026)

Pedido do Pedro nesta rodada: *"deixar o visual e as funcionalidades o mais
próximo possível dos sistemas profissionais"*. Em Jobber, ServiceTitan e
Field Control o orçamento é **uma lista da carteira**, com o cliente numa
coluna; a visão por cliente fica na página dele. Foi o que mudou aqui.

### Orçamentos (as duas abas)

| Antes | Agora |
|---|---|
| Lista de prédios à esquerda, orçamentos do prédio num painel à direita | Uma tabela de todos os orçamentos; o prédio é coluna e link para a ficha (aba Orçamentos) |
| 4 cartões (Total, Rascunho, Enviado, Total aprovado) | Frase: total · enviados esperando o cliente · R$ aprovados, e "N rascunhos por enviar →" |
| Linha de apoio só com data ou quem respondeu | Situação com o que vem a seguir: "falta enviar ao cliente", "esperando o cliente · válido até dd/mm", "validade venceu em dd/mm" (destacado), "Aprovado por Fulano · há N dias", "registrado pelo escritório" |
| Abas "Rascunho", "Enviado", "Aprovado" | "Rascunhos", "Enviados", "Aprovados" |
| Solicitados: observação do técnico como 3ª linha de um item no painel | Coluna "Pedido do técnico" (duas linhas), e a ação **"Fazer orçamento"** no pedido que ninguém começou |
| Selo OFICINA ao lado do número | "· oficina" na linha da data |

Continua tudo: o aviso das respostas sem baixa (e o "Ver"), o selo "Resposta
nova"/"Sem baixa", o "Feito"/"Chamado #N", "via IA"/"via OS", o tipo do
documento, a lixeira do pedido, a ordem de fila (pendência primeiro na aba
Respondidos; pedido sem orçamento primeiro em Solicitados), o filtro de
condomínio, busca, linhas focáveis com Enter. O modal de tela cheia é o mesmo.

**Por que o agrupamento saiu:** para achar um orçamento era preciso saber o
prédio antes, e a carteira nunca era vista de uma vez. A pergunta que o
agrupamento respondia ("o que este prédio espera?") tem agora dois lugares:
a ficha do condomínio, aba Orçamentos, e o filtro de condomínio de
Solicitados. `_avCondoSel` e `_orcCondoSel` saíram com ele (inclusive a
atribuição em `admin-condominio.js`).

### Contratos

| Antes | Agora |
|---|---|
| 4 cartões (Ativos, Vencendo em 30d, Vencidos, MRR) | Frase: "N contratos ativos, R$ X por mês · N vencendo em 30 dias", com "N vencidos →" (ou "N vencem nos próximos 30 dias →") |
| 8 colunas: Cliente, Serviço, Periodicidade, Valor/mês, Início, Vencimento, Status, ícone | 5: Cliente (link para a ficha, aba Contrato; serviço · periodicidade embaixo), Valor por mês, Vigência ("dd/mm a dd/mm" ou "desde dd/mm · sem data de fim"), Situação (selo + assinatura embaixo), ação |
| Olho ou lápis, sem nome | "Ver" (assinado) ou "Editar" |
| Busca caía embaixo do filtro | Na mesma linha das abas |

⚠️ **A frase conta "ativo" pelo cadastro (`ct.ativo`)**, o mesmo filtro da
soma mensal. A primeira versão dizia "3 em vigor" ao lado de uma soma que
incluía o vencido (ele continua ativo até alguém encerrar), e a conta não
fechava.

### Testado (banco de teste, 18/11/2026)

Desktop 1440 e celular 375 sem rolagem lateral, sem erro no console. Em
Orçamentos: atalho da frase para a aba, linha abre o modal, Esc fecha, link
do prédio abre `#/condominios/13/orcamentos`, "Ver" do aviso abre o
OR-000058; em Solicitados, abrir um pedido com orçamento existente. **Não
clicado:** "Fazer orçamento" (cria o orçamento no banco; é o mesmo caminho
`_orcMaterializarEAbrir` de antes). Contratos: o banco de teste não tem
nenhum, então a tela foi conferida com 4 contratos **montados só na tela**
(ativo, vencendo, vencido, sem fim): frase, atalho para Vencidos, link do
cliente para `#/condominios/13/contrato`, cartões no celular.

### O orçamento como página própria (18/11/2026)

Era o modal de tela cheia; agora é a página `#/orcamentos/<id>`, no mesmo
mecanismo da O.S.: o `#avModal` inteiro (mesmos ids) é **movido** para a
seção `orcamento-detalhe` na primeira abertura (`_avMontarPagina`) e ganha a
classe `is-pagina`, que tira o fundo escurecido e a altura fixa. Edição,
itens, e-mail, PDF, nota fiscal e baixa da resposta não foram reescritos.
Todo caminho de abrir passa por `_avRenderPainel` → `_avIrParaPagina`.

- **Endereço:** voltar/avançar, F5 e link colado (`_avAbrirPelaRota`, lida
  pelo roteador em `admin-condominio.js`). Orçamento novo mora em
  `#/orcamentos/novo` e troca para o id no primeiro POST
  (`_avGarantirRegistro`); F5 no "novo" cai na lista. O grupo Orçamentos do
  menu acende.
- **"← Voltar"** no lugar do ×: devolve de onde veio (lista, Solicitados,
  ficha do condomínio); quem chegou pelo link cai na lista. Esc deixa de
  fechar (numa página, Esc não é voltar).
- **Linha do tempo** no topo: Criado (data · quem) → Enviado ao cliente
  ("sem envio por e-mail" quando foi decidido sem envio) → Aprovado/Recusado
  (data e hora · quem, ou "registrado pelo escritório") → Serviço feito
  (marcado à mão ou pelo chamado) → Nota fiscal (nº, processando, erro).
  Recusado para na resposta. "Validade venceu" aparece na etapa da resposta.
- **Cabeçalho e trilho grudam** ao rolar no desktop; abaixo de 1080px o
  trilho desce para baixo do formulário, abaixo de 640px nada gruda.

⚠️ **Sair da página sem passar pelo Voltar** (menu, voltar do navegador) é
possível numa página e não era num modal. `_avPodeSair`, chamada pelo
embrulho do `showSection` em `admin-nav.js`, limpa o estado e, se houver
alteração não salva, pergunta; cancelar devolve o endereço do orçamento.

⚠️ **Sticky com `top: -22px`**, não 0: ele mede a partir da borda interna do
`.content`, que tem 22px de respiro; com 0 o conteúdo rolado aparecia por cima
do cabeçalho. A página da O.S. já tinha a mesma correção.

**Testado (banco de teste):** lista → página → Voltar; avançar e voltar do
navegador; F5 em `#/orcamentos/57`; Voltar depois do F5 (cai na lista);
ficha do condomínio → orçamento → Voltar (volta à ficha); Solicitados →
OR-000031 → Voltar; "Novo orçamento" → `#/orcamentos/novo` → Voltar sem
criar nada; alteração não salva + menu e + voltar do navegador (cancelar
fica, aceitar sai; nada foi gravado); cabeçalho e trilho grudando em
1366×680; celular 375px sem rolagem lateral. Sem erro de JS.

### Ordenar pela coluna (18/11/2026)

Um ordenador só (`_ordenar`, `_ordemTh`, `_ordemMarcar` em `admin.js`), ligado
em cinco tabelas:

| Lista | Colunas que ordenam |
|---|---|
| O.S. | O.S. (data), Condomínio e técnico, Situação (em andamento → falta enviar → enviada) |
| Chamados | Nº (data), Chamado (prédio e título), Situação (prioridade, P1 primeiro) |
| Orçamentos | Nº (data), Condomínio, Situação (resposta sem baixa primeiro), Valor |
| Solicitados | O.S. (data), Condomínio, Situação (sem orçamento primeiro) |
| Contratos | Cliente, Valor por mês, Vigência (vence antes primeiro; sem fim no fim), Situação (vencido primeiro) |

- **Ciclo de três cliques:** direção natural da coluna (data e valor: maior
  primeiro; texto: A→Z), invertida, e **desligada**, que devolve a ordem de
  trabalho que a tela monta (pendência primeiro, pedido sem orçamento
  primeiro). Sem o terceiro, quem ordenasse uma vez perderia a fila.
- Vazio vai para o fim nas duas direções; empate mantém a ordem anterior.
- A escolha fica no `localStorage` (`ordem:<lista>`) de cada navegador; sem
  ele, a tela abre na ordem de trabalho.
- Na O.S. a ordem vale **antes** da paginação e volta à página 1.
- **No celular** as linhas são cartões e o cabeçalho some, então não há como
  ordenar ali; a ordem escolhida no computador continua valendo.

Testado nas cinco (Contratos com dados montados só na tela), sem erro de JS.

---

## Preventivas, Equipamentos e Notas fiscais no molde (18/11/2026)

Com estas três, todas as listas do admin falam a mesma língua: frase com o
que pede ação, situação numa coluna com a linha de apoio embaixo, o prédio
como link para a ficha, ordem pela coluna, cartões no celular.

### "Planos" sai da tela

Pedido do Pedro: *"não gosto desse nome planos… deixa algo mais claro tipo
manutenção preventiva"*. Nos sistemas de referência o serviço recorrente tem o
nome do serviço, não da estrutura ("Recurring services"). Aqui: a tela é
**Manutenção preventiva**, o item é **a preventiva do prédio**, e a contagem é
por cliente ("13 prédios com preventiva"). Só o que se lê mudou; seção,
rotas, tabela e ids continuam `planos`.

### Preventivas

Continua cadastro **e** acompanhamento do mês (decisão do Pedro em
04/09/2026: "o que eu quero fazer nessa tela é tudo que for possível"). Entrou: a frase, o prédio como link (aba Contrato e
preventiva), a ordem por Prédio, Este mês e Próxima **dentro de cada zona**
(a zona é o roteiro do técnico e continua agrupando), a linha que abre a
preventiva e o celular (abas numa linha, cartão por preventiva).

⚠️ **A linha abre só onde o botão Editar está à vista** (`offsetParent` do
botão), em vez de uma regra de perfil nova: operador e visualizador não veem
o Editar, então a linha não abre para eles.

### Equipamentos

| Antes | Agora |
|---|---|
| Seletor de 5 estados, filtrando no servidor | Abas: Todos, No condomínio, Na oficina, Prontos para devolver, Etiquetas em branco, Baixados (na tela; a busca segue no servidor) |
| "Na oficina" = só o estado `oficina` | Na oficina = oficina, aguardando orçamento, aguardando peça, em conserto |
| Nada em cima da tabela | Frase: N equipamentos · no condomínio · na oficina · etiquetas em branco, e "N prontos para devolver →" |
| Código, Equipamento, Condomínio, Estado, Lote | Equipamento (código · tipo · série · lote embaixo), Condomínio (link, "desde"), Situação (defeito relatado na bancada), "Abrir ficha ↗" |
| Etiquetas em branco misturadas | No fim da lista (estoque, não equipamento) |

⚠️ `document.querySelector('[data-section="equipamentos"]')` acha o **botão do
menu** antes da seção (os dois têm o atributo); as abas não respondiam. Use
`.section[data-section=…]`.

### Notas fiscais

Era a única lista sem cartão nem resumo, desenhada com a tabela da ficha.
Agora: cartão com título, frase (emitidas e valor, processando; atalho para
"com erro" ou "aprovados sem nota"), 4 colunas (Nota, Prédio e orçamento,
Situação com o erro do Omie, Valor), ordem pela coluna, e a linha abre a
**página** do orçamento (Voltar devolve para Notas).

### Testado (banco de teste, 18/11/2026)

Desktop 1440 e celular 375 sem rolagem lateral nas três, sem erro de JS.
Preventivas: frase, ordem dentro da zona e volta, linha abrindo "Editar
preventiva" (fechado com Cancelar, nada salvo). Equipamentos: cada aba, ordem
por condomínio, link para `#/condominios/1/equipamentos`. Notas: atalho da
frase, ordem por valor, linha → `#/orcamentos/58` → Voltar → `#/notas`,
prédio → `#/condominios/13/notas`. O banco de teste não tem nota emitida nem
com erro, então essas linhas não foram vistas com dado real.

---

## Contrato e chamado como páginas próprias (19/11/2026)

Pedido do Pedro: *"resolve isso: página própria para o chamado e o contrato"*.
Com isso, os quatro documentos (O.S., orçamento, contrato e chamado) têm
endereço, Voltar e linha do tempo.

### Contrato: `#/contratos/<id>`

Era um de dois modais: o de editar (`#ctrOverlay`) e o só leitura do contrato
assinado (`#ctrViewerOverlay`). Agora é uma página com o mesmo mecanismo do
orçamento. As duas caixas (`#ctrBox`, `#ctrViewerBox`) são **movidas** para a
seção `contrato-detalhe` na primeira abertura (`_ctrMontarPagina`), com os
mesmos ids, e aparece uma por vez. Salvar, assinatura, PDF, inativar e
excluir não foram reescritos.

- **Cabeçalho:** "← Voltar" (era o "Fechar" do canto), título "Contrato
  CT-…", o prédio como link para a ficha (aba Contrato) e o selo da
  assinatura. Cabeçalho e rodapé de ações grudam ao rolar no desktop.
- **Linha do tempo:** Criado → Enviado para assinatura → Assinado (ou
  Recusado; com uma só assinatura, diz quem falta) → Em vigor ("até dd/mm",
  "desde dd/mm · sem data de fim", "vence em N dias" e "venceu em dd/mm" em
  vermelho, "inativado").
- **Endereço:** F5 e link colado (`_ctrAbrirPelaRota` busca o contrato para
  saber o prédio e se já foi assinado: assinado abre só leitura, como na
  lista). Contrato novo mora em `#/contratos/novo` e troca para o id no
  primeiro salvar; F5 no "novo" cai na lista.
- `_ctrPodeSair` limpa o estado ao sair por menu ou voltar do navegador.
  O contrato não tinha aviso de alteração não salva no modal, e continua sem.

⚠️ **O botão "Copiar" do link de assinatura escutava o clique no overlay.**
A caixa saiu do overlay, então o clique deixaria de chegar. Agora escuta na
própria caixa (`#ctrBox`).

⚠️ **Data pura em `_ctrFmtData`.** A API manda as colunas DATE como
`2026-12-10T03:00:00.000Z` (meia-noite de Brasília), que já saía certo. A
linha do tempo corta para `2026-12-10`, que o `Date` lê como meia-noite UTC,
e aí saía "09/12". O formatador agora monta `dd/mm/aaaa` direto quando
recebe data pura.

### Chamado: `#/chamados/<id>`

**A lista de Chamados continua com o painel ao lado**: escolher e agir rápido
é o trabalho daquela tela (decisão de 18/11/2026). A página é o mesmo
chamado inteiro, com endereço e o que está ligado a ele.

- **Um desenho, dois lugares.** `renderChDetalhe` decide o destino: na
  página, o mesmo conteúdo sai em duas colunas (descrição, avaliação,
  **"Ligado a este chamado"** e histórico à esquerda; quem está com ele e
  telemetria à direita). Toda ação que grava redesenha por `carregarTudo →
  renderChamados → renderChDetalhe` e cai na página sozinha. Os botões
  (resolver, cancelar, reabrir, trocar técnico/prédio) são os mesmos, pela
  delegação no `body`.
- **"Ligado a este chamado":** a O.S. que ele gerou (número, finalizada em
  dd/mm, enviada ou não ao cliente) e os orçamentos com `chamado_id` dele
  (número, situação, valor). Clicar abre a página do documento, e o Voltar
  de lá volta ao chamado. Some para o operador: O.S. e orçamento são rotas
  `gestaoOnly`.
- **Quem abre a página:** o "Abrir página ↗" no topo do painel, e todo
  caminho que chega **de fora da lista**: ficha do condomínio
  (`_cfAbrirChamado`), Início, link do chamado na O.S., chamado da
  preventiva e busca global. Antes esses caíam na lista com o chamado
  selecionado. Clicar numa linha da lista continua abrindo o painel.
- **Endereço:** F5 e link colado (`_chAbrirPagina(id, { daRota: true })`;
  se a lista ainda não carregou, busca e espera). Chamado inexistente mostra
  "não encontrado" com o Voltar.

⚠️ **O painel da lista é esvaziado enquanto a página está aberta.** Os dois
teriam os mesmos ids (`chTecnicoRow-N`, `chHistSec-N`), e o
`getElementById` das ações acharia o do painel escondido. Ao voltar para a
lista, `_chPodeSair` redesenha o painel com o chamado selecionado.

⚠️ **A O.S. ligada é buscada dentro do desenho (`_chRenderLigados`), não ao
abrir a página.** A primeira versão buscava em `_chAbrirPagina`, e entrando
pelo endereço o redesenho seguinte saía sem número nem situação. Todo
redesenho passa pelo desenho; o `Set` `_chOsBuscando` evita buscar duas vezes.

### Também

- As subabas do grupo (ex.: "Notas fiscais · Contratos") não aparecem mais
  por cima das páginas de documento (`*-detalhe`). Na página do contrato elas
  apareciam ao lado do Voltar e confundiam.

### Testado (banco de teste, 19/11/2026)

Desktop 1440 e celular 375 sem rolagem lateral, sem erro de JS.
**Chamado:** linha → painel → "Abrir página" → `#/chamados/950` → Voltar
(lista com o painel de volta); F5 em `#/chamados/3`; O.S. ligada → `#/os/1`
→ Voltar (volta ao chamado). **Contrato:** novo pela ficha →
`#/contratos/novo` → salvar → `#/contratos/2` (linha do tempo com "vence em
21 dias" em vermelho); F5; Voltar depois do F5 (lista); linha → página →
Voltar; link do prédio → `#/condominios/5/contrato` → voltar do navegador;
só leitura (assinado); menu para fora; Excluir pela página (volta à lista).
Os dois contratos de teste (`[TESTE 19/11]`) foram excluídos. **Não
testado:** perfil operador nas páginas novas, e o contrato assinado de
verdade (o banco de teste não tem nenhum; a versão só leitura foi aberta
direto). Versões: `admin.js?v=394`, `admin.css?v=315`,
`admin-condominio.js?v=9`, `admin-nav.js?v=8`.

⚠️ **O `npm run dev` é `node --watch`**: editar arquivo reinicia o servidor.
O primeiro "Salvar" do contrato caiu no meio de um reinício, e a tela disse
"Erro de rede" com o contrato **gravado** (o banco ficou com dois). Num
teste que grava, espere o servidor voltar antes de clicar.

---

## Ronda de UX: o que ainda não parece sistema de gestão (19/11/2026)

Pedido do Pedro: *"conferir o que ainda não está com visual de sistema
profissional para a gente melhorar"*. Todas as telas em 1440×900, banco de
teste. Em ordem do que mais pesa:

1. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Painel, Telemetria e Mapa ainda têm a faixa antiga de cartões de
   número, e os rótulos saem cortados.** Medido no Mapa: "Offline" vira
   "Off…" (31px para 35px de texto), e a unidade "condomínios" vira
   "cond…"; na Telemetria, "4 res…", "B… sem dados de bomba". Cada cartão
   tem ícone em caixinha, número mono grande e rótulo espremido: é o
   "card dentro de card" que o diagnóstico de 18/11 apontou e que as listas
   já trocaram por uma frase. É o defeito mais visível do admin hoje.
2. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Condomínios (lista) ficou de fora do molde.** Cinco cartões (Clientes
   ativos, MRR, Vencendo em 30d, Contratos vencidos, Chamados abertos) em
   cima de uma tabela de duas colunas (Cliente, Contrato), com muito branco.
   Faltam as colunas que dizem como o prédio está (água/sinal, chamados em
   aberto, próxima preventiva). E o título da tela diz **"Clientes"**,
   enquanto o menu diz "Condomínios".
3. ⏸️ **Adiado pelo Pedro em 19/11/2026:** ele não quer mais o modelo de
   exportar relatórios; quer um **dashboard** no lugar, para fazer depois.
   Não vale polir a tela atual. **Relatórios ficou de fora do molde.** Títulos mono em caixa alta ("PAINEL
   AO VIVO", "CHAMADOS EM RISCO (PASSOU DA METADE DO PRAZO)", "EXPORTAR
   RELATÓRIOS"), ícone em caixinha, pílulas âmbar de período.
4. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Selos com duas caras.** O.S., Chamados e Contratos usam selo em frase
   ("Finalizada 27/07", "Resolvido"); Orçamentos e Preventivas ainda usam
   caixa alta mono ("RASCUNHO", "APROVADO", "SEM BAIXA", "SEMESTRAL",
   "LIMPEZA DE CAIXA D'ÁGUA", "ATRASADA").
5. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Faixa de cor na borda esquerda**, o padrão que o DESIGN.md proíbe:
   compromissos da Agenda, a linha "atrasada" de Preventivas e (visto em
   19/11, depois da ronda) a linha de Orçamentos com resposta sem baixa. Na Agenda, a
   lista também ocupa só uns 60% da largura.
6. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Orçamentos com dois botões primários iguais:** "+ Criar orçamento" no
   topo e "+ Novo orçamento" dentro do cartão. "Solicitados pelos técnicos"
   aparece como botão ao lado do primeiro, quando é uma aba.
7. ✅ **(Feito em 19/11/2026: `.pm-prox-data` na fonte do texto, 13px/500,
   algarismos tabulares; a linha de baixo trocou `#f87171`/`#fbbf24`, tintas
   do tema escuro, por `--risco-t`/`--atencao-t`. `admin.css?v=324`.)**
   **Datas da Preventivas em mono negrito grande** ("23/01/2027") pesam mais
   que o nome do prédio.
8. ✅ **(Feito em 19/11/2026: o botão saiu; a linha inteira já abria a ficha
   do equipamento em outra aba (clique e Enter). Fica uma seta "↗" discreta,
   que acende no hover/foco da linha, como link de verdade (botão do meio e
   copiar endereço funcionam), com `tabindex -1` porque o foco de teclado é
   a linha. No celular a seta some: o cartão inteiro abre. Testado: clique,
   Enter, link do prédio → `#/condominios/2/equipamentos`, 375px sem rolagem
   lateral. `admin.js?v=400`, `admin.css?v=325`.)**
   **Equipamentos:** "Abrir ficha ↗" em todas as linhas. Nas outras listas a
   linha inteira abre, e o botão só aparece quando há uma ação.
9. ✅ **(Feito em 19/11/2026, ver abaixo.)** **Agenda abre em "Carregando…" por 2–3 s** sem esqueleto (a rota responde
   200; é só a espera).

O que **está** no padrão: Início, as listas de O.S., Chamados, Contratos,
Notas, Equipamentos (fora o item 8), a ficha do condomínio, as quatro páginas
de documento e Configurações/Colaboradores.

### Item 1 feito: a faixa de números sem corte (19/11/2026)

Só CSS, no fim do `admin.css` (bloco "FAIXA DE NÚMEROS SEM CORTE"), escopado a
`.main :is(.resumo-grid, .mp-kpis)`. Pega Painel, Telemetria, Mapa e a faixa
da lista de Condomínios, que usam o mesmo `.rc`. Ids, `kpiCard` e
`renderTelKpis` não mudaram; Configurações (curva de qualidade) fica de fora,
porque não está dentro de uma dessas faixas.

| Antes | Agora |
|---|---|
| Célula de uma linha, 60px: ícone, rótulo, dica e número disputando a largura | Célula empilhada: rótulo inteiro → número com unidade → dica (quebra linha se precisar) |
| Rótulo com reticências ("Off…", "4 res…", "B… sem dados de bomba") | Nenhum texto cortado, medido nas quatro telas em 1440 e 375 |
| Cartões soltos, cada um com ícone em caixinha colorida | Uma peça só, com fio entre as células, sem ícone |
| Estado na cor da caixinha do ícone | Estado na cor do número (vermelho, âmbar), só quando pede atenção |
| Número em mono 19px | Número na fonte do texto, 22px (19px no celular) |

Celular: duas colunas nas quatro faixas, sem rolagem lateral. Os cartões
clicáveis do Painel continuam levando à tela deles (testado: "Offline" →
Telemetria). `admin.css?v=316`.

**Os três restos, resolvidos na mesma tarde (pedido do Pedro):**

- **Unidades por extenso, no plural certo.** `_unidExtenso(abrev, valor)`
  (perto de `kpiCard`, em `admin.js`) troca "disp.", "res.", "cond." e
  "abertos" por "dispositivo/dispositivos", "reservatório/reservatórios",
  "condomínio/condomínios", "aberto/abertos" pelo número. Vale nas três
  fontes: `kpiCard` (Painel), `renderTelKpis` (Telemetria) e o preenchimento
  do Mapa, que agora escreve também o `.rc-unid` do HTML. Valor que não é
  número ("—", "62%") fica sem unidade.
- **Linha de Contratos do Painel** (`.mc-fin-row`): a mesma peça da faixa de
  números (rótulo em cima, número embaixo na fonte do texto, fio entre as
  células). A receita saiu do âmbar: âmbar é "olhe aqui", e receita não pede
  ação; cor só em "vencem em 30 dias" e "vencidos" quando passam de zero.
  Rótulos: "MRR mensal" → "Receita mensal dos contratos", "Vencendo em 30d"
  → "Vencem em 30 dias". **"Gerenciar →" levava para a lista de
  Condomínios**; agora é "Ver contratos →" e leva para Contratos.
- **"Alertas Críticos" do Painel:** a caixinha de ícone (30px) e o tempo à
  direita comiam a coluna. Agora: ponto de cor, título em até duas linhas,
  prédio · prioridade · "fora do prazo" embaixo, e o tempo por último; fio
  entre os itens. O subtítulo deixou de ser o tipo cru ("dispositivo
  offline • …", "SLA estourado • Chamado P1") e a mensagem de log do
  servidor ("está OFFLINE há 135751 minutos"): sai "Cisterna (caixa) ·
  dispositivo sem sinal" (`_mcAlertaSub`). O título agora é escapado
  (`_waEscaparHtml`); antes ia cru para o HTML. **O chamado da lista abre a
  página dele** (`#/chamados/<id>`); telemetria continua indo para Alertas.
- **"Atividade em Tempo Real"**, a coluna ao lado, tinha o mesmo corte de
  título; ganhou a mesma solução (duas linhas, fio entre os itens, ponto
  redondo).

Medido depois: nenhum título cortado nas duas colunas. `admin.js?v=397`,
`admin.css?v=320`.

### Item 2 feito: a lista de Condomínios no molde (19/11/2026)

| Antes | Agora |
|---|---|
| Faixa de 5 cartões (Clientes ativos, MRR, Vencendo em 30d, Contratos vencidos, Chamados abertos) | Frase: "12 condomínios ativos (N inativos) · 8 chamados em aberto · R$ X por mês em contratos", com "N contratos vencidos →" (ou "N contratos vencem em 30 dias →") que abre Contratos na aba certa |
| 2 colunas: Cliente, Contrato | 4, todas ordenáveis (`_ordenar`, lista `condominios`): **Condomínio** (cidade · síndico · CNPJ embaixo), **Água**, **Chamados**, **Contrato** |
| Contrato: selo ou "—" | Selo e "R$ X por mês" embaixo, ou "sem contrato" |
| Linha abre um painel ao lado | **Linha abre a ficha** (`abrirFichaCondominio`), também com Enter |
| Título da tela "Clientes", botão "+ Novo cliente" | "Condomínios", "+ Novo condomínio" |
| No celular, tabela | Cartões |

- **Água** (`_cliAgua`, do mesmo `_statusData` do Mapa): "sem sinal" (todos
  os reservatórios mudos), "N de M sem sinal", "nível muito baixo", "nível
  baixo", "normal" ou "sem telemetria"; embaixo, "N reservatórios · menor
  nível X%". Ordenar por Água põe primeiro o que pede atenção.
- **Chamados** (`_cliChamados`): "N em aberto" e, embaixo, "N urgentes"
  (P1/P2 ou fora do prazo, a mesma regra de `_chamadosAlertaAbertos`).
- **Contrato** ordena vencido primeiro, depois quem vence antes, sem fim
  depois, sem contrato no fim.

⚠️ **O painel ao lado saiu de cena, mas nada do que ele fazia se perdeu.**
Tudo que ele mostrava a ficha mostra inteiro. A única ação que só ele tinha,
**Inativar/Reativar o condomínio**, foi para o cabeçalho da ficha (só
gestão), ao lado de "Editar cadastro". A coluna `#cliDetailCol` fica no HTML,
oculta por CSS, e `renderCliDetalhe` continua no código, porque
`_ctrRefrescarListas` e o boot ainda o chamam.

Testado (banco de teste, 1440 e 375, sem erro de JS): frase, as três
ordenações e o terceiro clique voltando à ordem por nome, linha →
`#/condominios/5` com "Inativar" no cabeçalho, celular sem rolagem lateral.
⚠️ No celular o "+ Novo condomínio" saía cortado na borda; corrigido.
**Não clicado:** Inativar (mudaria o banco de teste; é o mesmo
`data-action` que o painel usava). `admin.js?v=397`, `admin.css?v=320`,
`admin-condominio.js?v=10`.

### Item 4 feito: selos em frase em Orçamentos e Preventivas (19/11/2026)

- **Os rótulos vinham em maiúsculas do próprio JS**, não só do CSS:
  `_avStatusLabel` e `_orcStatusLabel` agora devolvem "Rascunho", "Enviado",
  "Aprovado", "Recusado" (era "REJEITADO"; "Recusado" é a palavra da linha do
  tempo do orçamento), "Expirado", "Solicitado", "Em orçamento". No `confirm`
  de excluir pedido, o rótulo entra minúsculo no meio da frase.
- **CSS** (bloco "SELOS EM FRASE" no fim do `admin.css`): `.orc-status-pill`,
  `.av-selo-pend` ("Sem baixa"), `.av-selo-exec`, `.orc-origem-pill` ("via
  OS", "via IA"), `.pm-pill-perio` ("Semestral", "Limpeza de caixa
  d'água"), `.pm-pill-atraso` ("atrasada") e `.pm-pill-off` usam a mesma
  pílula: fonte do texto, 11,5px, sem caixa alta nem espaçamento. As cores de
  estado não mudaram (cheio = pede alguém; de fio = não pede).
- A origem "via IA/via OS" tinha as tintas do tema escuro (`#c4b5fd`,
  `#7dd3fc`), que mal se liam no fundo claro; ganhou tintas para o claro.
- O cabeçalho de grupo da Preventivas ("ZONA OESTE") virou texto normal.

Conferido por varredura nas duas telas (nenhum texto em caixa alta sobrando,
incluindo a aba Solicitados) e no print. `admin.js?v=398`, `admin.css?v=321`.

### Item 5 feito: sem faixa de cor na borda (19/11/2026)

Só CSS (bloco "SEM FAIXA DE COR NA BORDA" no fim do `admin.css`). Achado por
varredura em 11 telas (borda esquerda ≥ 2px ou `box-shadow inset` lateral),
três lugares:

| Onde | Era | Agora |
|---|---|---|
| Orçamentos e Solicitados, linha que espera alguém (`.pro-row.is-pendente`) | 3px âmbar na 1ª célula (no celular, na linha) | Fundo âmbar levíssimo na linha; o selo "Sem baixa"/"Solicitado" continua dizendo o porquê |
| Preventiva atrasada (`.pm-row.is-atrasada`) | 2px vermelho (3px no celular) | Fundo vermelho levíssimo; o selo "atrasada" continua |
| Linha "sem preventiva" (`.pm-row.is-sem-plano`) | 2px âmbar | Nada: o selo "Sem preventiva" e o botão "Criar preventiva" já dizem |
| Compromisso da Agenda (`.ag-item`, as 3 vistas) | 3px na cor do tipo | Quadradinho da cor do tipo, o mesmo da legenda |

Também na Agenda: a vista **Lista** tinha `max-width: 760px` (ocupava ~60%
da tela) e cada compromisso em três linhas; agora usa a largura, uma linha
por compromisso (hora · título · onde · quem). No celular o título desce
para a linha de baixo.

**Deixado de propósito:** o `.cbx-item.is-marcado` do seletor de condomínio
(`condo-picker`): é o marcador de teclado de uma lista suspensa, não estado
de registro, e o comentário dele explica por quê.

Varredura de novo depois: nenhuma faixa em Agenda (semana, mês, lista),
Orçamentos e Preventivas; celular 375 sem rolagem lateral. `admin.css?v=322`.

### Item 6 feito: um botão de criar em Orçamentos (19/11/2026)

O "+ Criar orçamento" do topo **não era botão**: era a aba do modo avulso,
com rótulo de ação, ícone de mais e fundo âmbar quando ativa. Ao lado do
"+ Novo orçamento" (o único que cria), lia como um segundo botão igual, e
"Solicitados pelos técnicos" parecia botão também.

- A aba passou a se chamar **"Orçamentos"**, sem o ícone. Os `data-orc-modo`
  e o handler não mudaram.
- As duas abas (`.orc-main-tab`) ganharam a cara da subaba do admin
  (`.nav-sub`): texto, fio embaixo, ativa com o traço escuro, sem âmbar. São
  navegação (trocam a lista), e as de dentro da lista continuam filtro, na
  placa cinza.
- O `alert` de `_orcAbrirDaBancada` que mandava "abrir pela aba Criar
  orçamento" agora diz "aba Orçamentos".

Testado: troca entre as duas abas e volta; só um botão de criar visível
("+ Novo orçamento"). `admin.js?v=399`, `admin.css?v=323`.

⚠️ [painel-admin.md](painel-admin.md) ainda cita a aba pelo nome antigo
("Criar orçamento") nas notas de 02/09; é registro histórico, não foi
reescrito.

### Item 9 feito: a Agenda abre em 0,4 s (19/11/2026)

**Medido antes de mexer** (script só de leitura no banco de teste):

| | Tempo |
|---|---|
| `GET /agenda`, como estava | 2,7 s (e 0,7 s quando repetido logo em seguida) |
| Abrir uma conexão nova com o banco | **~2,4 s** |
| Uma consulta numa conexão aberta | ~0,34 s |
| 6 consultas em paralelo, abrindo conexões / já abertas | 2,4 s / 0,34 s |

A rota já fazia as consultas em paralelo. **A espera era abrir conexão:** o
pool fechava conexão parada há 30 s, e a Agenda pede 5–6 de uma vez (mais
que as outras telas), então quase toda abertura pagava conexões novas.

- **`src/db.js`:** conexão ociosa fica aberta **10 min** (`PG_IDLE_MS`), com
  `keepAlive`. O teto continua 20; conexão derrubada pelo servidor sai
  sozinha (`pool.on("error")`). Vale para o sistema inteiro, não só a Agenda.
- **`retratoDoMes`** (`omie-faturamento.service.js`): as duas consultas
  (contratos do mês e última sincronização) saem juntas; eram em sequência.
- **Front (`admin-agenda.js`):** o período já visto fica guardado
  (`_agCache`) e reaparece na hora, com "Atualizando…" no canto enquanto
  busca de novo; toda gravação (salvar, apagar, atualizar faturamento) limpa
  o guardado, porque a repetição de um compromisso mexe em outros períodos.
  Na primeira carga de um período a grade da vista aparece já, com brilho
  lento (lista: três blocos), em vez do parágrafo "Carregando…"; o "—" de
  dia vazio fica oculto até os dados chegarem.

**Depois:** primeira abertura 0,38 s, com a grade na tela antes dos dados;
voltar à Agenda ou a uma semana já vista mostra os compromissos na hora;
**depois de 40 s parado, 0,36 s** (antes, ~2,5 s). `agenda.test.js` 21/21.
`admin-agenda.js?v=5`, `admin.css?v=326`.

⚠️ **Em produção a espera deve ser menor**, se o app e o banco estiverem na
mesma rede do Railway; não foi medido lá. O ganho do idle maior vale do
mesmo jeito, só que em escala menor.

---

## Redesenho estrutural: maquete aprovando a arquitetura (19/11/2026)

Pedido do Pedro, recusando o que foi entregue nas fases 1 a 5: *"queria um
redesenho mais bruto [...] entender o que pode ficar em uma tela só e o que de
fato precisa de uma tela individual"*, e *"a tela de início por exemplo vc
criou algumas abas e jogou nelas as mesmas telas que já tinha do mesmo exato
jeito"*. Ele tem razão: as fases 1 a 5 **reagruparam o menu** (15 itens em 9
grupos com subabas) e clarearam o visual, mas cada tela manteve o esqueleto
antigo (faixa de números → abas com contador → tabela → ficha).

### O que estava repetido (inventário de 19/11)

1. **Estado da água em 5 lugares:** Painel (alertas críticos, leituras),
   Alertas, Telemetria, Mapa (abas Reservatórios/Bombas/Alertas) e o bloco
   Urgente do Início — os mesmos `_statusData` e alertas.
2. **O que chega do cliente em 3:** Chamados, WhatsApp, Urgente do Início.
3. **Nota fiscal não é entidade:** mora no orçamento; a tela Notas é
   `_avData` filtrado. Financeiro espalhado em 4 (Painel, Contratos, Notas,
   faturamento Omie na Agenda).
4. **"Quem está onde":** posição do técnico no Mapa, carga em Relatórios,
   compromissos na Agenda.

### A arquitetura aprovada (as 4 perguntas, "sim" em 19/11/2026)

| Tela | Reúne | Forma |
|---|---|---|
| **Hoje** | Pede ação + o que sobra do Painel | Uma página, sem subaba: frase da carteira, **fila única** com a ação na linha, "em campo hoje" (quadro do dia por técnico), atividade recente |
| **Monitoramento** | Telemetria + Mapa + Alertas + parte viva do Painel | Lista ou mapa (mesmos dados), chips de filtro, reservatório escolhido no painel ao lado (gráfico 24 h com as faixas 45/20, alertas abertos, histórico). **Alertas deixa de ser tela** |
| **Atendimento** | Chamados + WhatsApp | Caixa de entrada em 3 colunas (lista · conversa · dados). A conversa do WhatsApp é o canal do chamado; nota interna no mesmo fio |
| **Agenda** | Agenda + técnicos no mapa + carga por técnico | Quadro de despacho |
| **Ordens de serviço** | — | Fica |
| **Orçamentos** | Avulsos + solicitados | Lista única; "solicitado" vira estado. **Termina no aprovado** |
| **Financeiro** | Contratos + Notas + receita + faturamento Omie | Faturamento começa no aprovado |
| **Condomínios**, **Preventivas**, **Equipamentos** | — | Ficam (Preventivas: decisão de 04/09, cadastro e acompanhamento juntos) |
| **Relatórios** | — | Fica até virar o dashboard |
| Configurações, Colaboradores | — | **Saem do menu lateral** e vão para o menu do usuário |

A casca muda junto: **busca global (Ctrl+K)** em condomínios, chamados,
reservatórios, documentos e ações; abas com contador viram **chips de filtro**;
**lista e detalhe na mesma tela**; o **mesmo cabeçalho** (título · filtros ·
uma ação primária) em toda tela.

### A maquete

`public/_redesenho-preview.html` (+ `.css` e `.js`), aberta em
`/dev/_redesenho-preview.html` (só fora de produção). Estática, dados de
exemplo, nada grava. Tem a casca nova, **Hoje**, **Monitoramento** e
**Atendimento** funcionando (filtros, seleção, ações da fila com desfazer,
Ctrl+K); as outras telas mostram o que vão reunir. Folha própria, **sem herdar
o `admin.css`**: os mesmos tokens do registro de gestão, sem os remendos.

Conferida em 1440×900 e 375×812, sem erro no console e sem rolagem lateral.

**Veredito (19/11/2026):** aprovada. Em seguida o Pedro pediu **a maquete de
todas as telas antes de codar** (*"então faz a maquete de tudo"*) e reforçou
*"não esquece de deixar igual sistemas profissionais"*.

### Segunda parte da maquete: as outras telas (19/11/2026)

`public/_redesenho-preview-2.js` (usa a ponte `window.MAQ` da primeira parte).
Toda lista segue **um molde só** (`lista()`): cabeçalho com uma ação primária,
visões em chip, busca, **Exportar** (sai de Relatórios e vai para cada lista,
com o filtro da tela), **seleção em lote** com barra de ações, **ordem pela
coluna** (três cliques), **paginação** ("1–8 de 8") e o item escolhido no
**painel ao lado** (linha do tempo + ações + o que está ligado).

| Tela | Como ficou | Referência |
|---|---|---|
| **Agenda** | Quadro de despacho: técnicos nas linhas, dias nas colunas, linha "Empresa" (reunião, pagamento, faturamento Omie, contrato terminando). Coluna **"A agendar"** com chamados sem técnico, preventivas sem responsável e retornos de O.S.; "Agendar" escolhe o técnico e põe na grade. Barra de carga da semana por técnico. Modo **Mapa** com a posição dos técnicos e as visitas do dia | ServiceTitan Dispatch Board |
| **Preventivas** | Barra do mês (feitas · em campo · a fazer · atrasadas), lista por prédio com o mês e a próxima, **tira dos últimos 12 meses** em cada linha, lote "trocar responsável" / "gerar chamados agora". Cadastro e acompanhamento juntos (decisão de 04/09) | Jobber Recurring jobs |
| **O.S.** | Visões Pede ação · Em andamento · Falta enviar; "Enviar" e "PDF" na linha; painel com Aberta → Técnico chegou → Finalizada → Enviada e o que o técnico registrou | Jobber Jobs |
| **Orçamentos** | Lista única: pedido do técnico é um estado ("Fazer orçamento" na linha), a origem vai embaixo do número. Termina no aprovado ("Emitir nota no Financeiro") | Jobber Quotes |
| **Financeiro** | Faixa de quatro números (contratos por mês, faturamento Omie 77 de 81, avulsos do mês, pede ação) + a lista alterna **Notas avulsas / Contratos**. Na linha do contrato, a **nota do mês vinda do Omie** (antes só na Agenda), e o porquê de estar sem nota | QuickBooks / Omie |
| **Condomínios** | Lista com Água, Chamados, Contrato e Preventiva; a linha abre a página | HubSpot Companies |
| **Página do condomínio** | **No lugar das 10 abas, três colunas:** dados (cadastro, contrato e preventiva com a tira de 12 meses, equipamentos) · **histórico do prédio** com filtro por tipo e nota livre · água ao vivo, o que está em aberto e o acesso do síndico. Migalha "Condomínios › prédio", botão "Novo ▾" já com o prédio | HubSpot / ServiceTitan customer record |
| **Equipamentos** | Visões Em uso · Na oficina · Prontos para devolver · Etiquetas em branco · Baixados; painel com o histórico do equipamento (instalado → oficina → orçamento → devolvido) | — |
| **Colaboradores** | Lista com função, onde o técnico está agora e chamados abertos; "Convidar" | Linear Members |
| **Configurações** | Menu à esquerda com 8 seções (Conta, Usuários e acesso, Notificações, Prazos, Operação, IA, Integrações, Limpeza de dados), grupos em cartão, Salvar/Descartar | Stripe / Linear Settings |
| **Relatórios** | Placa explicando que espera a definição do dashboard | — |

A busca global passou a achar também O.S., orçamentos, contratos,
equipamentos e pessoas.

Conferida em 1440×900 (todas) e 375×812 (as 14 rotas sem rolagem lateral).
**No celular a Agenda ainda é a grade rolando de lado** dentro da área; o
certo ali é a vista de um dia em lista, a fazer no código.

**Próximo:** veredito do Pedro nesta segunda parte → reescrever o admin, tela
por tela, começando pela casca + Hoje.

---

## Etapa 1 no código: casca nova e a tela Hoje (19/11/2026)

Maquete aprovada pelo Pedro, com três pedidos para o código: **arrastar e
soltar na Agenda** (entra quando a Agenda virar quadro de despacho), **telas
de carregando, vazio e erro**, e o **menu lateral com as logos de hoje,
abrindo e fechando, "bem bonitão"**. Depois, em cima do resultado: o botão de
abrir/fechar **no topo, só o ícone**, a **logo centralizada**, e **uma busca
só** (a do menu saiu, fica a do topo).

### Arquivos

| Arquivo | O quê |
|---|---|
| `public/admin-nav.js` | Reescrito. Menu de 11 itens em três blocos (sem rótulo · Documentos · Carteira), menu do usuário (Configurações, Colaboradores, Sair), recolher/abrir, gaveta no celular |
| `public/admin-busca.js` (novo) | Busca global Ctrl+K: condomínios, reservatórios, chamados, O.S., orçamentos, pessoas, telas e ações |
| `public/admin-carteira.js` | `renderInicio` virou a tela **Hoje**; `_icGarantirDados` busca também a agenda do dia e guarda erro por fonte |
| `public/admin.css` | Bloco "CASCA NOVA" no fim; as peças novas entraram na lista de exceção do `body *:not(...) { border-radius: 0 }` |
| `public/admin.html` | `lucide.min.js` e `admin-busca.js`; título "Hoje" |
| `public/admin.js` | Só `_sectionTitles.inicio` = "Hoje" |

Versões: `admin.css?v=331`, `admin.js?v=401`, `admin-nav.js?v=11`,
`admin-busca.js?v=1`, `admin-carteira.js?v=6`. Nenhum endpoint novo (o Hoje lê
`GET /agenda`, que já existia), então o `sw.js` não mudou.

### O menu

> **Atualizado em 20/11/2026 (pedido do Pedro):** o botão de recolher **saiu
> de dentro do menu** e mora na **faixa de cima**, à esquerda do título
> (`#btnSidebarToggleIn`, ícone de painel que diz "Recolher menu" / "Abrir
> menu"); a logo do menu aberto é a da **faixa de cima da landing**
> (`logo-topo.png`, o lockup branco e amarelo); e a **faixa de cima é azul**,
> no mesmo `--mar-800` do menu, com título, busca e botões em tons claros —
> menu e faixa formam uma moldura só. O que está escrito abaixo sobre o
> botão "no canto do topo" do menu vale para antes dessa data.

- É um `<aside class="gb-sb">` **novo**. O `<aside class="sidebar">` antigo
  fica no HTML, escondido, e **continua mandando**: o admin.js esconde item
  dele para o operador, escreve os badges e o nome do usuário nele. Um
  `MutationObserver` ressincroniza o novo. Para esconder uma tela de um
  perfil, continue escondendo o item antigo.
- **Aberto:** logo inteira (`login-logo.png`) centralizada, botão de recolher
  (só o ícone) no canto do topo. **Recolhido:** o ícone pequeno
  (`logo-menu.png`), o botão logo abaixo, só ícones na lista, dica com o nome
  ao passar o mouse, e o contador vira um ponto. A escolha fica em
  `localStorage.sidebarCollapsed` (a mesma chave de antes).
- Contador vermelho só em Monitoramento e Atendimento (é alarme); nos outros,
  neutro.
- **Celular (≤768px):** o menu vira gaveta, aberta pelo ☰ que entra no começo
  da barra de cima; fecha no X, tocando fora, com Esc ou ao escolher tela. A
  barra de baixo continua. A logo da barra de cima saiu (está na gaveta).
- **Nenhum item do menu tem mais subabas:** Monitoramento (etapa 2),
  Atendimento (etapa 3) e Financeiro (etapa 5) viraram telas únicas.
  É transição: cada um vira uma tela só nas próximas etapas.

### A busca (Ctrl+K)

O campo do topo virou um botão que abre a paleta (e é a única busca: a do
menu saiu a pedido do Pedro). Procura **no que o painel já carregou**, sem
rota nova; o que o perfil não carrega não aparece. Sem texto, mostra as ações
(novo chamado, orçamento, condomínio), os chamados em aberto mais recentes e
as telas. ⚠️ O Ctrl+K antigo do admin.js continua registrado no `document`; o
novo escuta na captura da `window` e para a propagação.

⚠️ **As coleções do admin.js são `let` no topo**: existem no escopo global mas
**não** como `window._osData`. Leia pelo nome, protegido por `typeof`.

### A tela Hoje

- Saudação e data; botão **Novo ▾** (chamado, orçamento, condomínio).
- **Frase da carteira** com barra de proporção (normais · baixo · abaixo de
  20% · sem sinal) e "Ver monitoramento".
- **"Precisa de você": uma fila só**, em Agora / Hoje / Nos próximos dias,
  com filtro em chip por tipo e **a ação com nome na linha**. As regras são as
  de sempre (`_chamadosAlertaAbertos`, `_avPendente`, `_osFaltaEnviar`,
  aprovado sem nota, nota com erro, contrato vencendo em 30 dias; e, desde
  20/11, O.S. com peça usada sem cobrança, ver
  [pecas-no-orcamento.md](pecas-no-orcamento.md)). ⚠️ **A ação
  leva ao lugar onde a coisa é feita, não grava daqui**: "Emitir nota" e "Dar
  baixa" abrem o orçamento, "Enviar ao cliente" abre a O.S., "Atribuir
  técnico" abre o chamado.
- **Em campo agora** (técnicos: em atendimento, a caminho, com N chamados ou
  livre; quando foi visto pelo GPS), **Agenda de hoje** e **Aconteceu há
  pouco** (chamado aberto/resolvido, cliente respondeu, O.S. finalizada,
  alerta).
- **Carregando:** esqueleto com brilho lento na fila, na frase e na agenda.
  **Vazio:** "Nada esperando por você", com o que faz aparecer algo.
  **Erro:** faixa vermelha dizendo o que não carregou (contratos, agenda,
  O.S., orçamentos) e "Tentar de novo"; o resto da fila continua.
- Tempo curto com plural certo (`_icRel`: "1 dia", não "1 dias"; passou de 30
  dias, a data).

> **Revisão de 27/11/2026** (análise da tela + "resolve tudo" do Pedro). O que
> está acima sobre os grupos, "Em campo agora", "Agenda de hoje" e o formato da
> idade vale para antes desta data.

> **Revisão de 10/12/2026:** mapa, linha do dia e semana. Ver
> [Hoje com mapa, linha do dia e semana](#hoje-com-mapa-linha-do-dia-e-semana-10122026).

- **Uma linha por problema.** A água entra **por prédio** (`_icAguaDoPredio`):
  4 caixas sem sinal são um gateway caído, não 4 problemas. O título resume
  ("4 reservatórios sem sinal", "Cisterna em 12% · 2 reservatórios sem
  sinal"), o detalhe lista os nomes e diz desde quando calou. O chamado
  `[AUTO]` que a telemetria abriu para aquele prédio **entra na mesma linha**
  ("chamado #18 aberto · sem técnico") e sai da lista de chamados; sem técnico
  nele, a ação vira "Atribuir técnico". Em "Aconteceu há pouco", alertas do
  mesmo prédio e do mesmo tipo viram uma linha ("em 4 reservatórios").
- **Grupos pelo tempo de verdade:** **Agora** (água, chamado urgente, o turno
  pediu, nota com erro) · **Para resolver** (dar baixa, emitir nota, peças sem
  cobrança, O.S. a enviar, contrato vencido) · **Parado há mais de 30 dias**
  (qualquer um desses com mais de 30 dias, rótulo em âmbar) · **Nos próximos
  dias** (contrato a vencer). A água nunca é "parada": é estado de agora. A
  idade tem um formato só: "3 dias", "4 meses", "1 ano".
- **Equipe hoje** (`_icEquipeHtml`) substitui "Em campo agora" + "Agenda de
  hoje", o "quadro do dia por técnico" da arquitetura de 19/11. Cada técnico
  tem o estado de agora e, embaixo, as visitas do dia: o compromisso é dele
  pelo técnico do chamado (`chamado_tecnico_id`) ou por ele ser o responsável
  (`responsavel_id` = `tecnicos.usuario_id`). O resto da agenda (faturamento,
  resumo das preventivas, compromisso sem técnico) fica em "Sem técnico na
  agenda". "sem GPS" não aparece mais; só "visto há…" quando há posição.
- **"Aconteceu há pouco"** mostra só os últimos 7 dias.
- ⚠️ **Redesenho só quando muda.** `renderInicio` compara o HTML com o do
  último desenho (`_icUltimoHtml`) e não troca nada se for igual; com o menu
  Novo aberto, espera ele fechar (`_icRedesenhoPendente`) e devolve o foco ao
  elemento que o tinha. Antes o polling (7 s) fechava o menu e jogava o foco
  do teclado para o começo da página. O menu fecha no **clique** fora (não no
  mousedown: o redesenho pendente trocaria o botão antes do clique chegar) e
  com Esc.
- **Preventiva não entra na fila**, e já não entrava: `_chamadosAlertaAbertos`
  corta pelo `plano_manutencao_id` (`_alContaComoAlerta`, admin.js). Chamado
  "Preventiva mensal" que aparece na fila é chamado **sem preventiva ligada**
  (no banco de teste são três, sem prédio, sobra de teste).
- **Celular:** ícone de 28 px, título em até 2 linhas, detalhe numa linha só,
  botão e idade na mesma linha, 8 itens antes do "Mostrar mais". A barra de
  baixo troca **Alertas** e **Chamados** por **Monitoramento** e
  **Atendimento** (`admin.html`); o badge do Monitoramento continua sendo o
  `navBadgeAlertas`.

**Testado (banco de teste, 27/11/2026):** 1440×900 e 375×812, sem erro novo no
console. Fila 22 → 18 linhas (o Aurora de 5 para 1). Menu Novo continua aberto
depois de 9 s, fecha com Esc; o foco num chip sobrevive a um ciclo do polling;
filtro O.S. → 3 linhas. Equipe hoje com agenda **simulada** (o teste não tem
compromisso hoje): as duas visitas do Carlos embaixo dele, uma pelo chamado e
outra pelo responsável, e o faturamento em "Sem técnico na agenda". Celular:
página de 3.419 para 2.277 px, sem rolagem lateral, os cinco rótulos da barra
cabem, Monitoramento e Atendimento navegam e acendem. **Não testado:** a
agenda de um dia real com compromissos, e contrato a vencer (o teste não tem).

### Testado (banco de teste, 19/11/2026)

Admin em 1440×900 e 375×812, sem erro no console: menu aberto e recolhido,
botão no topo, dica no recolhido, menu do usuário → Colaboradores (o rodapé
acende), Monitoramento com as subabas, Ctrl+K "aurora" → Enter → ficha do
condomínio, gaveta no celular sem rolagem lateral, filtros da fila.
**Não testado:** o perfil operador (o Pedro mandou deixar para depois) e o
estado de erro com falha de verdade (só lido no código).

### Próximo

~~Monitoramento como tela única~~ (✅ etapa 2) → ~~Atendimento (Chamados + WhatsApp)~~ (✅ etapa 3) → Agenda
como quadro de despacho **com arrastar e soltar** (✅ etapa 4; 093 já no banco de teste,
falta em produção) → ~~Financeiro~~ (✅ etapa 5) → as listas restantes no molde
da maquete (O.S., Orçamentos, Condomínios com a página em 3 colunas,
Preventivas, Equipamentos, Colaboradores, Configurações).

---

## Etapa 2 no código: Monitoramento numa tela só (19/11/2026)

Telemetria, Mapa, Alertas (os de telemetria) e o lado ao vivo do Painel viram
**uma tela**, `#/monitoramento`, em `public/admin-monitoramento.js` (novo). O
item do menu deixou de ter subabas.

### Como é

- **Cabeçalho:** "Ao vivo" com a hora da última atualização, a frase da
  carteira (N de M normais · baixo · sem sinal), **Lista | Mapa** e
  "+ Reservatório" (o mesmo botão escondido da Telemetria, quando o perfil o
  vê).
- **Barra:** chips Pede atenção · Sem sinal · Nível baixo ou crítico · Todos,
  filtro de condomínio e busca (prédio, reservatório, código do aparelho).
- **Lista:** reservatório (prédio em negrito, nome · bairro embaixo), nível
  com barra na cor da faixa, bomba, último sinal, situação e nº de alertas.
  Ordem: o que pede atenção primeiro, depois o nível mais baixo. Setas ↑↓ e
  Enter andam pela lista.
- **Mapa:** um pino por prédio na cor do pior reservatório dele, técnicos com
  as iniciais, legenda, e aviso de quantos prédios estão sem localização
  cadastrada. Clicar no pino escolhe o reservatório.
- **Painel do reservatório (ao lado):** prédio (abre a ficha na aba
  Telemetria), nível grande, situação, **Abrir chamado** (já com o prédio) e
  **Histórico e PDF** (abre o modal da Telemetria, que é quem gera o PDF);
  gráfico de 24 h, 7 ou 30 dias com as faixas de 45 % e 20 %, mínimo e
  máximo; **alertas abertos** com **Resolver** (mesma rota `PATCH
  /alertas/:id/fechar`, com confirmação) e o botão de comentários, que abre o
  alerta na tela Alertas (comentários e análise por IA moram lá); dados do
  aparelho; histórico de alertas resolvidos com quanto tempo levou.
- **Endereço:** `#/monitoramento/<id do reservatório>`; F5 volta no mesmo.
- **Estados:** esqueleto enquanto o status não chega; "Nada pedindo atenção
  agora" quando o filtro esvazia por estar tudo bem; "Nenhum reservatório com
  esse filtro" + Limpar filtros; "Nenhum reservatório monitorado ainda"; erro
  e "Tentar de novo" no gráfico; "Sem leituras no período".
- **Celular:** a coluna de bomba e último sinal sai, os chips rolam de lado, o
  painel abre por cima da lista com "← Lista".

### Fontes (nenhum endpoint novo)

`_statusData` (`GET /admin/status`), `_alertasAbertos` (`GET
/alertas-abertos`), `GET /admin/historico?device_ids=&horas=` para o gráfico
(guardado 1 min), `GET /alertas/:device_id` para o histórico de alertas,
`_tecLocs` para os técnicos no mapa. O polling da telemetria (7 s) e o
`carregarTudo` redesenham a lista e a cabeça do painel **sem refazer o
gráfico nem o mapa** (ganchos no fim do arquivo).

### O que continua nas telas antigas (de propósito)

As seções `telemetria`, `mapa`, `alertas` e `dashboard` seguem no HTML e
abrem por link e por endereço, acendendo o item Monitoramento:
- **Histórico e PDF** → modal da Telemetria (`_telSelecionarNoHistorico`);
- **Comentários e análise por IA** do alerta → tela Alertas;
- **Chamado que vira alerta** (P1/P2, fora do prazo) é do Atendimento.
O badge do item Monitoramento é o mesmo de Alertas (`badgeDe`).

### Testado (banco de teste, 19/11/2026)

1440×900 e 375×812, sem erro no console: lista, chips, escolher reservatório
(endereço muda), F5 em `#/monitoramento/7`, mapa (16 tiles, aviso de prédio
sem localização), painel com gráfico vazio ("Sem leituras"), alertas abertos e
histórico, celular com o painel por cima e sem rolagem lateral.
**Limite do banco de teste:** os 4 reservatórios estão sem sinal e sem
leitura, e o prédio não tem lat/lng — o gráfico com dados, as cores de nível
e os pinos no mapa só foram vistos no código. **Não clicado:** Resolver (muda
o banco) e "+ Reservatório".

---

## Etapa 3 no código: Atendimento, uma caixa de entrada (19/11/2026)

Chamados e WhatsApp viram **uma tela**, `#/atendimento`, em
`public/admin-atendimento.js` (novo), no molde de Zendesk/Freshdesk: a fila
à esquerda, o item escolhido à direita. O item do menu deixou de ter subabas.

### Como é

- **Cabeçalho:** frase "N chamados em aberto · N sem técnico · N fora do
  prazo · N conversas sem resposta" e **+ Novo chamado** (o mesmo formulário de
  sempre, `btnNovoChamado`).
- **Fila:** busca (prédio, assunto, nº, telefone, técnico) e **visões em
  chip**: Em aberto · Sem técnico · Fora do prazo · Críticos (P1) ·
  Preventivas · Resolvidos · Cancelados · Todos. Visão de alarme vazia some.
- **Troca "Chamados | Conversas" no topo** (só com o WhatsApp ligado). Ver
  "Chamados e conversas não se misturam", abaixo.
- **Item da fila:** canal (WhatsApp, preventiva, alerta da telemetria,
  escritório), prédio, quando abriu, título, prioridade, estado (fora do
  prazo, técnico a caminho/no local, aberto há X, resolvido) e o técnico
  (iniciais) ou "sem técnico". Ordem: fora do prazo primeiro, depois a
  prioridade, depois **quem espera há mais tempo**; nas visões de fechados, o
  mais recente primeiro. ↑↓ e Enter andam pela fila.
- A **conversa de um chamado** (mesmo telefone do `cliente_telefone`) vira a
  aba **"Conversa no WhatsApp"** dentro do chamado.
- **Endereço:** `#/atendimento/<id do chamado>` ou `#/atendimento/c<id da
  conversa>`; F5 volta no mesmo.
- **Estados:** esqueleto na fila até os chamados chegarem; "Fila limpa" nas
  visões de alarme vazias; "Nada encontrado" na busca; o palco vazio explica o
  que aparece quando se escolhe.
- **Celular:** o item abre por cima da fila com "← Fila"; os chips rolam de
  lado.

### Chamados e conversas não se misturam (decisão do Pedro, 19/11/2026)

A primeira versão punha as conversas do WhatsApp na mesma fila dos chamados.
O Pedro achou que *"tanta informação junto das conversas ainda pode ficar
confuso"*, e o motivo é do sistema: a IA atende a maior parte das conversas
sozinha e abre o chamado quando é problema de verdade, então misturadas elas
enchiam a fila e escondiam o P1. É o modelo do Intercom e do Blip (conversa e
ticket em caixas separadas e ligadas), não o do Zendesk (onde toda mensagem
vira ticket).

- **Troca "Chamados | Conversas"** no topo da tela, cada uma com a sua fila e
  as suas visões. A de Chamados nunca mostra conversa.
- **Conversas:** Sem resposta · Com a IA (aberta, ninguém assumiu, a última
  palavra foi da IA) · Assumidas por alguém · Encerradas · Todas. Frase
  "N conversas abertas · N sem resposta · N com a IA".
- O contador da troca **conta só as conversas sem resposta** (o que espera
  uma pessoa), em vermelho; o de Chamados, os em aberto.
- A ligação entre os dois fica **dentro do chamado** (aba "Conversa no
  WhatsApp"), não na fila.
- Trocar de fila com um item aberto da outra limpa o palco.
- `#/atendimento/c<id>` abre direto na fila de conversas.
- Sem a integração ligada a troca não aparece e a tela é só de chamados.

Testado com três conversas **simuladas só na memória da página** (o banco de
teste não tem nenhuma): contagens, visões, frase, a fila de chamados sem
nenhuma conversa, e a troca limpando o palco.

### ⚠️ O painel do chamado e o chat do WhatsApp foram MOVIDOS, não reescritos

`#chDetailCol` (desenhado por `renderChDetalhe`) e `.wa-chat-col` +
`#waInfoCol` (desenhados por `_waSelecionar`) são **hospedados** no palco da
tela nova. As ações do chamado são delegadas no `body` e as do WhatsApp
escutam nos próprios elementos, então tudo continua funcionando: resolver,
cancelar, reabrir, trocar técnico e prédio, histórico, avaliação, "Abrir
página", assumir/devolver/fechar conversa, responder.

- Ao abrir as telas antigas (`#/chamados`, `#/whatsapp`, que seguem
  alcançáveis por endereço e acendem o item Atendimento), os blocos **voltam**
  para o lugar de origem (`devolver`).
- ⚠️ **Antes de qualquer `innerHTML` na raiz da tela, devolva os blocos.**
  A primeira versão redesenhava a tela com o painel dentro e o apagava do
  documento (achado no teste: `#chDetailCol` sumia depois de ir a
  `#/chamados` e voltar).
- ⚠️ Aberta pelo endereço antes de os chamados chegarem, a tela marcava o item
  e deixava o palco vazio. Os ganchos (`renderChamados`, `carregarAtendimento`,
  `carregarTudo`) redesenham o palco quando ele está vazio e há escolha.
- Abrir a tela marca os chamados como vistos (`_chamadosIdsAck`), como a tela
  Chamados fazia. O badge do item é a soma de Chamados e WhatsApp.
- Hoje e a busca Ctrl+K passam a abrir o chamado aqui (`gbAtEscolher`), não
  na página `#/chamados/<id>`; a página continua pelo "Abrir página ↗".

### Testado (banco de teste, 19/11/2026)

1440×900 e 375×812, sem erro no console: fila e chips, escolher chamado
(endereço muda), trocar de chamado, `#/chamados` e volta (painel devolvido e
hospedado de novo), F5 em `#/atendimento/10`, celular com "← Fila" e sem
rolagem lateral. **Não testado:** o WhatsApp (a integração está desligada no
banco de teste, sem conversas), as ações que gravam (resolver, cancelar,
trocar técnico), e o perfil operador.

---

## Etapa 4 no código: a Agenda vira quadro de despacho, com arrastar e soltar (19/11/2026)

Pedido do Pedro ao aprovar a maquete: *"arrastar e soltar na Agenda. Nos
quadros de despacho de verdade você arrasta o chamado para o técnico"*. Vista
nova **Quadro** (a de abertura no computador) em `public/admin-despacho.js`
(novo), no molde do Dispatch Board do ServiceTitan. As vistas Semana, Mês e
Lista do `admin-agenda.js` continuam, na mesma troca de vistas.

### Como é

- **Grade:** técnicos ativos nas linhas (com "N visitas na semana"), dias da
  semana nas colunas (seg a sáb; domingo só aparece quando tem algo), e a
  linha **Empresa** com o que não é de técnico: reunião, pagamento,
  faturamento do Omie, contrato terminando, retorno de O.S., compromisso sem
  técnico. Hoje marcado.
- **"A agendar" (à esquerda):** chamados em aberto **sem visita marcada em
  nenhuma semana**, separados em Chamados e Preventivas, na ordem fora do
  prazo → prioridade → mais antigo. Cada um tem **Agendar** (formulário curto:
  técnico, dia, hora), que é o caminho sem mouse e no celular.
- **Arrastar e soltar:**
  - chamado → célula de técnico: cria uma **visita ligada ao chamado** (hora:
    a primeira cheia livre do técnico no dia, das 8h às 17h) e **atribui o
    técnico ao chamado** (`PATCH /chamados/:id`, a rota de sempre, para ele
    ver no app);
  - visita → outra célula: muda dia e técnico, mantém a hora (e troca o
    técnico do chamado, se a visita tiver um);
  - visita → coluna "A agendar": **desmarca** (o chamado volta para a fila).
  - Chamado não cai na linha Empresa; visita de chamado também não.
  - Toda ação mostra um aviso com **Desfazer** (8 s).
- **Clique numa visita:** menu com Abrir o chamado · Remarcar · Editar ·
  Desmarcar. Compromisso que **se repete não arrasta** (mudaria a série
  inteira): o menu oferece "Editar a série", o formulário de sempre.
- **Estados:** grade com brilho lento na primeira carga; "Nada a agendar"
  quando a fila esvazia; aviso quando não há técnico ativo cadastrado.

### O que mudou no servidor (⚠️ migration 093)

- `migrations/093_compromisso_chamado.sql`: `compromissos.chamado_id`
  (nullable, `ON DELETE SET NULL`) e índice. Aditiva e idempotente.
- `src/routes/agenda.routes.js`: aceita `chamado_id` no POST/PATCH, devolve
  em cada visita o `chamado_id`, o status, o técnico e a prioridade do
  chamado (LEFT JOIN), e um mapa `visitas_chamados` com a próxima visita de
  cada chamado (para a coluna "A agendar" não depender da semana na tela).
- ⚠️ **A rota lê a coluna nova: sem a 093 o `GET /agenda` dá erro.** Rodar
  no banco de teste antes de testar e **em produção ANTES do push**, junto com
  090, 091 e 092.

### Testado (banco de teste, 19/11/2026)

093 aplicada no **banco de teste** em 19/11 (a pedido do Pedro); servidor
reiniciado com a rota nova (`GET /agenda` → 200 com `visitas_chamados`).
Arrastar testado com os eventos de arrastar e soltar do navegador, conferindo
o banco pela API depois de cada passo:

| Passo | Resultado |
|---|---|
| #10 (sem técnico) → Carlos, quinta 19 | Visita às 08:00 (11:00 UTC) ligada ao #10; o #10 ganhou o Carlos; saiu de "A agendar"; aviso "#10 com Carlos, hoje às 08:00 · técnico atribuído · Desfazer" |
| Visita → Marina, sábado 21 | Dia e técnica trocados, hora mantida; o #10 passou para a Marina |
| Desfazer da remarcação | Voltou para quinta com o Carlos, nos dois lados |
| Visita → coluna "A agendar" | Desmarcada; o #10 voltou para a fila |
| Desfazer do desmarcar | Visita recriada no mesmo horário |

Celular 375×812: abre na Lista; o Quadro mostra "A agendar" em cima e a grade
rolando de lado dentro da caixa, sem rolagem lateral na página.
1440×900: grade cabendo, formulário "Agendar" e menu da visita.
**Limpeza:** a visita de teste foi desmarcada e o #10 voltou sem técnico,
como estava. Ficaram no banco de teste os compromissos marcados como apagados
(a agenda é registro) e o histórico de troca de técnico do #10.

⚠️ **Desmarcar a visita não tira o técnico do chamado** (de propósito: o
chamado continua com quem foi escolhido, só sem data). O Desfazer de
"agendar" desfaz as duas coisas.

**Não testado:** arrastar com o mouse de verdade (os eventos foram
disparados por script, o mesmo caminho do navegador) e o perfil operador (a
Agenda é só da gestão).
---

## Financeiro pelo caminho do dinheiro (30/11/2026)

> Substitui a tela da etapa 5 abaixo. Pedido do Pedro, depois de não achar
> como emitir as notas dos contratos (a entrada era o número "77 de 83 · ver"
> da faixa, e o lote abria numa janela): *"analisa essa tela de financeiro e
> pense em melhorias, deixa como os sistemas profissionais"*. Crítica
> (impeccable, 24/40) e **maquete aprovada** em `/dev/_financeiro-preview.html`
> (`public/_financeiro-preview.*`).

**O que estava errado:** a tela crescia uma aba por módulo construído (Notas ·
Em atraso · Avisos · Guias), não pelo caminho do dinheiro; a emissão mais
importante do mês estava escondida num número; a lista "Notas fiscais" só
conhecia notas de orçamento e dizia "Nenhuma nota emitida" num mês com 77 de
contrato; Em atraso e Avisos eram o mesmo título; a faixa misturava R$ e
contagem; não havia como ver outro mês.

### Como ficou

`#/financeiro/<aba>[/<sub>]`, em `public/admin-financeiro.js` (reescrito):

| Aba | O que tem | De onde vem |
|---|---|---|
| **Visão geral** | Faturado no mês (com a barra do previsto), A receber em 30 dias, Vencido, A pagar no mês — todos em R$, cada um leva à aba certa. A fila **Para fazer** (o antigo "Pede ação"): faturar os contratos do mês (tag "HOJE"/"desde o dia N"), aprovados sem nota, nota com erro, títulos em atraso, avisos na fila, guias a lançar, contratos assinados vencidos/vencendo — um botão por linha. Ao lado: **Entra nos próximos dias** e **Contratos por mês** | `GET /admin/financeiro/resumo` + `GET /agenda/faturamento` + `_avData` + `GBGuias`/`GBCobranca`/`GBAvisos` |
| **Faturar** | **Contratos do mês**: o lote, agora página (`admin-faturamento-lote.js`, `#flRoot`), com "Pedem conferência" em cima, "Prontos", tirados, fora do lote, faturados e o rodapé grudado com total, bancos e "Faturar N" (a confirmação aparece no próprio rodapé). **Orçamentos aprovados sem nota**: lista com "Emitir nota" (abre a página da nota) | lote: `GET /agenda/faturamento/lote`; orçamentos: `_avData` |
| **Notas** | **Todas** as notas do mês: de contrato (cópia do Omie, "pela tela do Omie" ou "pelo sistema") e de orçamento; visões Todas · De contrato · De orçamento · Processando · Com erro · Canceladas; exportar | `notas_contrato` do resumo + `_avData` |
| **A receber** | **Títulos** (vencidos e, novo, **a vencer**; `admin-cobranca.js`) e **Avisos de cobrança** (`admin-cobranca-avisos.js`). No título com aviso na fila, "Ver e enviar o aviso" | `GET /admin/cobranca?avencer=1`, `GET /admin/cobranca/avisos` |
| **A pagar** | As guias (`admin-guias.js`), igual a antes | `GET /admin/guias` |

- **O mês** (‹ Novembro de 2026 ›) vale para Visão geral, Faturar e Notas; não
  passa do mês corrente. A receber e A pagar mostram o que está em aberto hoje
  ("Em aberto hoje" no lugar do seletor).
- **Endereços antigos** continuam: `#/financeiro/notas` → Notas,
  `atraso` → A receber/títulos, `avisos` → A receber/avisos, `guias` → A
  pagar, `contratos` → tela Contratos.
- **A Agenda** ("Conferir e faturar os contratos") chama `GBLote.abrir`, que
  agora leva a `#/financeiro/faturar/contratos` (`GBFinanceiro.ir`).
- **Gerente** vê Visão geral (só o faturado de orçamentos), Faturar (só
  orçamentos) e Notas (só as de orçamento: o resumo é só do admin).
- A tela antiga `#/notas` (`renderNotas`) segue por endereço; o Financeiro não
  hospeda mais o `#nfRoot`.
- **Nada mudou no que grava:** as travas do lote, a confirmação, tirar,
  devolver, liberar, gerar boleto, mudar o dia e a lista do mês são as mesmas.
- CSS: bloco `fi-*` e `.fl-pag` no `admin.css` (o `fn-*` da etapa 5 saiu; o
  `.fn` ficou como raiz e entrou na exceção do raio zero).

### Os três mais graves da segunda revisão (30/11/2026)

Revisão pedida pelo Pedro depois de usar a tela; ele mandou resolver os três
mais graves:

1. **"Vencido R$ 0,00" enganava.** O A receber só conta títulos de nota que o
   sistema emitiu (decisão de 20/11) e, em novembro, as 77 notas de contrato
   saíram pela tela do Omie. Os dois números dizem agora "só notas emitidas
   pelo sistema", com a explicação inteira ao passar o mouse.
2. **"Faturar os contratos" empurrava quem não devia ir.** A linha contava os
   "sem nota" e chamava para faturar o Joaquim Floriano (nota em dobro com o
   RPS) e o Habitat (começou em 09/11, primeira cobrança em dezembro). A Visão
   geral passa a ler o lote do mês corrente: "Faturar" conta só os **prontos**
   (sem aviso); os com aviso viram a linha "N contratos pedem conferência",
   com os nomes. O lote ganhou o aviso **primeira cobrança** (contrato que
   começou depois do dia de faturamento do mês), que também chega
   desmarcado, como o de dobro.
3. **A nota de contrato não abria.** Notas ganhou o **painel ao lado**: nota
   de contrato com "Abrir a NFS-e" (link do Omie pela OS da nota, rota nova),
   "Abrir o contrato" e o **recebimento** (vencimento, situação, nosso número
   quando saiu pelo lote; quando saiu pela tela do Omie, o aviso de que o
   título fica no Omie). Nota de orçamento com "Abrir a página da nota" e
   "Abrir o PDF".

Testes: `financeiro.test.js` 10/10 (novo), `omie-lote` 62/62,
`lote-avisos-preventiva` 28/28. Na tela (banco de teste): a Visão geral com
"2 contratos de novembro pedem conferência" no lugar do "Faturar"; o painel
da nota; o link real de uma NFS-e de novembro (StatusOS, só leitura).

### Os itens 4 a 9 da mesma revisão (30/11/2026)

4. **"Tirar" virou "Não faturar este mês"**; o bloco virou "Não vão este mês"
   (com a explicação de que voltam no mês seguinte) e "Devolver" virou
   "Faturar este mês". Ocultar e Encerrar no Omie explicam o que fazem ao
   passar o mouse.
5. **"Aprovado" vazio:** orçamento aprovado aqui dentro não tem data de
   resposta; a coluna mostra a data de criação com "criado em", e a fila diz
   "o mais antigo é de dd/mm".
6. **Abas no celular:** quebram em duas linhas (A receber e A pagar ficavam
   escondidas à direita).
7. **Coluna Recebimento** nas Notas: "vencido há N dias", "a vencer em
   dd/mm", "pago (marcado aqui)", "sem título em aberto" (nota do sistema sem
   título na cópia: baixada no Omie ou sem título) ou "no Omie" (nota feita
   pela tela do Omie). Vem da lista da cobrança (`GBCobranca.titulosDe`).
8. **Nome em CAIXA ALTA** vindo do Omie ("AMARAL FURLAN") aparece como
   "Amaral Furlan" nas Notas e no lote (`nomeBonito`, só quando o nome inteiro
   está em maiúsculas).
9. **A seta do próximo mês** desligada explica por quê ao passar o mouse.

### Nova nota, sem orçamento (30/11/2026, migration 113)

Botão **"Nova nota"** em Notas e em Faturar → Orçamentos aprovados. Abre o
editor de itens dentro do Financeiro (`#/financeiro/notas/<id>`, menu aceso em
Financeiro) e de lá a página da nota. Ver
[nota-fiscal.md](nota-fiscal.md#nota-sem-orçamento-30112026-migration-113).

### Testado (banco de teste, 30/11/2026)

1440×900 e 375×812, painel novo. Visão geral com a cópia real de novembro
(R$ 56.885,16 de R$ 73.869,66, 77 de 83 contratos, 2 a faturar, 7 aprovados
sem nota). Faturar: marcar/desmarcar e total no rodapé, mudar o dia, **tirar e
devolver** (gravou no banco de teste e voltou), botão desligado sem
`OMIE_EMISSAO`. Notas: as 77 de contrato do mês. A receber com dois títulos
de mentira (um vencido, um a vencer, apagados depois): os quatro números, o
atalho "A receber em 30 dias" abrindo em "A vencer", o detalhe "vence em 4
dias". Endereços antigos e a entrada pela Agenda. `omie-lote` 48/48,
`omie-cobranca` 27/27, `cobranca-avisos` 40/40. **Não visto:** a confirmação
"Sim, faturar" (o botão fica desligado sem `OMIE_EMISSAO`) e títulos reais.

---

## Etapa 5 no código: Financeiro numa tela só (19/11/2026)

> ⚠️ **Substituída em 30/11/2026** pela seção acima (Financeiro pelo caminho do dinheiro).

Notas fiscais, Contratos e o faturamento dos contratos no Omie (que só a
Agenda mostrava) viram **uma tela**, `#/financeiro`, em
`public/admin-financeiro.js` (novo). Era o último item do menu com subabas.

> ⚠️ **Contratos saiu do Financeiro (20/11/2026).** A troca "Notas fiscais |
> Contratos" trazia só o cartão dos contratos assinados: o bloco "Contratos no
> Omie" ficava para trás, e as linhas do cartão não abriam nada (os cliques do
> `_ctrsBindEventos` são escutados na seção Contratos, e o cartão hospedado
> já não estava nela). Relato do Pedro: "não acontecia nada quando clicava
> naqueles condomínios". Agora **Contratos é item próprio da Carteira**, logo
> abaixo de Condomínios (`#/contratos`, com os contratos do Omie em cima e os
> assinados no sistema embaixo). O Financeiro fica com as notas: o número
> "Contratos por mês" (agora o total dos ativos **no Omie**, quando a cópia
> carregou), o botão "Contratos" do cabeçalho e os avisos de vencido levam a
> `#/contratos`; o endereço antigo `#/financeiro/contratos` também. O texto
> abaixo descreve a etapa 5 como foi feita.
>
> **Duas abas em Contratos (20/11/2026, pedido do Pedro):** **No Omie** (a
> cobrança, com "Sem prédio") e **Assinados no sistema**, uma de cada vez, com
> a contagem dos ativos em cada. A escolha fica no navegador; o "Contratos por
> mês" do Financeiro abre na do Omie, os avisos de vencido na dos assinados. Os
> assinados ganharam a aba **"Fora do Omie"**: contrato ativo aqui cujo prédio
> não tem contrato ativo no Omie (em produção, 11, todos com o do Omie
> encerrado ou suspenso), com o que o Omie tem na linha
> (`_ctrsForaDoOmie`).

### Como é

- **Cabeçalho:** o mês ("Novembro de 2026") e a troca **Notas fiscais |
  Contratos**. Endereço `#/financeiro/notas` ou `#/financeiro/contratos`.
- **Faixa do mês, quatro números:** contratos por mês (soma dos ativos) ·
  **faturamento do mês no Omie** ("77 de 81", "4 contratos sem nota · ver",
  abre o painel do faturamento que era da Agenda; só o admin vê, como a rota)
  · avulsos aprovados no mês · **Pede ação** (notas com erro, aprovados sem
  nota, contratos vencidos e vencendo), em que cada parte é um atalho para a
  lista já filtrada.
- **As listas são as de sempre, MOVIDAS para cá** (a técnica do
  Atendimento): o conteúdo da tela Notas (`#nfRoot`, `renderNotas`) e o
  cartão da tela Contratos (`_ctrsRender` e companhia). Filtros, busca, ordem
  pela coluna, "+ Novo contrato" e as páginas do orçamento e do contrato não
  mudaram. `#/notas` e `#/contratos` seguem abrindo e pegam o conteúdo de
  volta; o item Financeiro acende nelas.
- A faixa se redesenha quando um orçamento, uma nota ou um contrato é gravado
  (ganchos em `_avRenderTudo`, `_ctrRefrescarListas`, `_ctrsRender`).
- Perfil operador não vê a tela (lê orçamentos e contratos, que dão 403).

### Testado (banco de teste, 19/11/2026)

1440×900 e 375×812, sem erro no console: faixa (Omie 77 de 81, 7 aprovados
sem nota), troca para Contratos e volta, atalho "aprovados sem nota" caindo
na lista filtrada, painel do Omie, `#/contratos` e volta (o cartão vai e
volta), celular sem rolagem lateral. O banco de teste não tem contrato nem
nota emitida: essas linhas só foram vistas no código.

---

## Etapa 6 no código: o molde de lista, começando pela O.S. (20/11/2026)

A `lista()` da maquete (`_redesenho-preview-2.js`) virou peça de verdade:
**`public/admin-lista.js`** (`GBLista.criar(cfg)`), o molde que as listas
restantes (Orçamentos, Preventivas, Equipamentos, Colaboradores) vão usar.
A primeira tela nele é **Ordens de serviço** (`public/admin-os-lista.js`).
Pedido do Pedro nesta rodada: *"seguir a maquete e fazer o mais bonito e
profissional possível"*.

### O molde

- **Cabeçalho:** a frase da tela e **uma ação primária**. O título já está
  na barra de cima; o `h1` fica só para leitor de tela (repetido, parecia
  amador).
- **Barra:** visões em **chip com contador** (sobre o conjunto inteiro, sem a
  busca), busca sem acento e sem caixa, **Exportar** em CSV (`;` e BOM, abre
  no Excel em português) só do que está filtrado.
- **Tabela:** seleção em lote com barra azul e ações; **ordem pela coluna** no
  ciclo de três cliques (natural → invertida → desligada, que volta à ordem de
  trabalho), gravada em `localStorage` `ordem:<lista>` (o mesmo formato do
  `_ordenar` do admin.js); **paginação** com 25/50/100 por página. O tamanho da
  página fica em `lista:<lista>` (a visão também ficava, até 07/12/2026: ver
  [Filtros das listas](#filtros-das-listas-07122026)). Setas ↑/↓ andam pelas linhas.
- **Painel ao lado** (420 px; 360 abaixo de 1280): sem nada escolhido, o
  computador abre o primeiro da visão. Duplo clique abre a página inteira.
- **Estados:** esqueleto ao carregar, vazio por visão com atalho para
  "Todas", vazio de busca com "Limpar busca", erro com "Tentar de novo".
- **Celular (≤768):** linhas viram cartões (número e prédio à esquerda,
  situação à direita), chips rolam de lado, o painel cobre a tela com "Lista".
- CSS em bloco próprio no fim do `admin.css`, com os **tokens declarados no
  `.ls`** (os nomes da maquete não existem no admin.css).

### Ordens de serviço

| Antes | Agora |
|---|---|
| Abas Todas · Finalizadas · Em andamento · A enviar | Chips **Pede ação** (padrão) · Em andamento · Falta enviar · **Sem e-mail** (só aparece se houver) · Todas |
| Frase com "N finalizadas esperando envio →" | Frase (total · abertas no mês · em andamento) e o botão primário **"Enviar as N pendentes"**, que abre o modal de lote de sempre |
| A linha abre a página da O.S. | A linha abre o **painel ao lado**; "Abrir página" ou duplo clique vão para `#/os/<id>` |
| Lote só "Enviar por e-mail" | Lote "Enviar ao cliente" (só as que têm e-mail) e "Baixar PDFs" |
| — | Exportar CSV da visão |
| "técnico ainda não chegou" em O.S. esquecida | "aberta há N dias, técnico não chegou" (7 dias ou mais), em âmbar |

O painel tem a linha do tempo (Aberta → Técnico chegou → Finalizada →
Enviada, com o e-mail de destino ou "o prédio não tem e-mail no cadastro"),
**o que o técnico registrou** (resultado, quem recebeu, peças, fotos, retorno,
orçamento pedido, observações e o aviso de **assinatura em branco**), lido do
`GET /ordens-servico/:id` na primeira vez que a O.S. é escolhida, e o que está
ligado (chamado de origem, ficha do prédio).

⚠️ **Nenhuma regra nova, nenhuma rota nova.** Dados e ações são os do admin.js:
`_osData`/`carregarOrdensServico`, `baixarOSPdf`, `_osEnviarUmaPelaLista`,
`_osAbrirEnvioLote` (que lê `_osSelecionadas`; o molde preenche antes de
chamar), `abrirOSDetalhe`. O cartão antigo ficou no HTML, escondido,
até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026). Quem grava chama `_osRenderTabela`, e o embrulho no
fim do `admin-os-lista.js` redesenha a tela nova junto.

### ⚠️ Armadilhas achadas

- `.main input[type="search"]` desenha borda e fundo em todo campo de busca:
  a do molde saía com uma caixa dentro da outra.
- No celular, `table { min-width: 520px }` e o padding global de `td`
  esticavam o cartão para fora da tela.
- A entrada da seção (`sectionIn`, com `fill-mode: both`) deixa um
  `transform` na `.section`, e **`position: fixed` dentro dela passa a se
  posicionar pela seção, não pela tela**: o painel do celular não cobria a
  largura toda. A seção com `.ls` entra só com opacidade (`lsSecIn`).

### Testado (banco de teste, 20/11/2026)

1900×1000 e 390×844, sem erro de JS: visões, ordem nas três posições,
paginação e troca para 25, busca sem resultado, seleção da página inteira e
barra de lote, painel com O.S. finalizada (registro lido do servidor) e em
andamento, "Abrir página" → Voltar (volta à lista com a mesma O.S.
escolhida), cartões e painel no celular sem rolagem lateral. O banco de teste
tem **uma** O.S.; o volume (137 linhas) foi montado **só na tela**, sem
gravar. **Não testado:** enviar de verdade (o modal abre, não foi enviado),
"Baixar PDFs" com várias, e o perfil operador.

Versões: `admin.css?v=340`, `admin-lista.js?v=1`, `admin-os-lista.js?v=2`.
Nenhum endpoint novo (o `sw.js` não muda).

---

## Etapa 7 no código: Orçamentos numa lista só (20/11/2026)

Segunda tela no molde de lista (`public/admin-orc-lista.js`). Como a
maquete pediu (Jobber Quotes): **uma lista do pedido do técnico até o
aprovado**. As duas abas ("Orçamentos" e "Solicitados pelos técnicos")
viraram uma; o pedido que ninguém começou é um **estado** da lista.

### De onde vem cada linha

- **Documento:** `_avData` (`GET /admin/orcamentos/avulsos`, que lista
  todos os orçamentos, de qualquer origem).
- **Pedido sem documento:** `_orcData` (`GET /admin/orcamentos`) com
  `orcamento_id` nulo. O pedido que já virou documento **não aparece duas
  vezes**: entra como documento, e o que o técnico escreveu vai para o painel
  ("O que o técnico pediu").

### Como é

| Antes | Agora |
|---|---|
| Duas abas, cada uma com suas abas de status | Chips **Pede ação** (pedido parado, rascunho, resposta sem baixa, validade vencida, nota com erro) · Pedidos dos técnicos · Rascunhos · Esperando o cliente · Respondidos · Aprovados · Recusados (só se houver) · Todos |
| Faixa "N respostas de clientes sem baixa" com "Ver" | A frase diz "N respostas sem baixa" e leva à visão Respondidos; a linha fica âmbar e tem "Dar baixa" |
| Selos Rascunho/Enviado/Aprovado + selo "Resposta nova/Sem baixa" + "Feito/Chamado #N" | Um selo (Pedido do técnico · Rascunho · Esperando o cliente · Cliente respondeu · Aprovado · Recusado) e embaixo o que vem a seguir: "falta enviar", "válido até", "validade venceu" (em vermelho, linha rosada), "Regina aprovou · há 4 h · falta dar baixa", "chamado #228 · nota NFS-e 1.284", "sem nota · segue para o Financeiro" |
| A linha abria a página | A linha abre o painel; "Abrir página" ou duplo clique vão para `#/orcamentos/<id>` |
| Filtro de condomínio em Solicitados | A busca acha prédio (fantasia e razão social), número, técnico, O.S. e o texto do pedido |
| — | Exportar CSV, lote "Baixar PDFs" e "Dar baixa nas respostas" (com confirmação) |

> **09/12/2026:** o pedido do operador (`origem = 'operador'`) ainda em
> rascunho virou a situação **Pedido do operador**, fora de Rascunhos, e há a
> visão **Via operador**. Ver
> [painel-operador.md](painel-operador.md#o-pedido-do-operador-no-admin-pedido-do-operador-não-rascunho-09122026).

Ações na linha: **Fazer orçamento** (pedido), **Enviar** (rascunho),
**Dar baixa** (resposta). No painel, além delas: Reenviar (enviado), Emitir
nota / Ver a nota com erro (aprovado), PDF, Abrir página, Ver a O.S. e
**Excluir pedido** (o `_orcExcluirPedido` de sempre, com o mesmo confirm).

O painel: o que o técnico pediu (citação + técnico · O.S. · chamado), a
resposta do cliente (quem, quando, comentário ou motivo, e a baixa com
"Reabrir"), a linha do tempo (Criado → Enviado → Aprovado/Recusado → Serviço
feito → Nota fiscal; no pedido, Técnico pediu → Orçamento criado → …), os
**itens com o total** (lidos de `/admin/orcamentos/avulsos/:id/linhas` ao
escolher; total digitado aparece como tal, com a soma dos itens embaixo) e o
que está ligado (O.S., chamado, prédio). Escolher um orçamento respondido no
painel **marca a resposta como vista** (é ver); a baixa continua à parte.

⚠️ **As duas telas antigas ficaram no HTML, escondidas** (`.orc-antigo`), até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026):
`_avBindEventos` e `_orcBindEventos` ligam nos ids delas. Quem grava chama
`_avRenderTudo`/`_orcRenderTudo`, e os embrulhos redesenham a lista nova.
Os carregadores (`carregarAvulsos`, `carregarOrcamentos`) engolem a falha
calados; o embrulho deles é o que deixa a tela dizer "não consegui carregar".

✅ **Rotas paginadas (20/11/2026).** Elas cortavam em **300** documentos e
**200** pedidos (`LIMIT` fixo), o mesmo defeito que a O.S. tinha até
13/11/2026 (as mais antigas somem como se apagadas). Agora aceitam
`limit`/`offset` e dizem o total no header; `carregarAvulsos` e
`carregarOrcamentos` trazem tudo de 500 em 500 (`_orcTodasPaginas` no
admin.js) e, se uma página falha, não trocam o que já estava na tela. Sem
parâmetro as rotas respondem como antes. A de pedidos são duas consultas
(O.S. e bancada), cada uma paginada com o mesmo `limit`/`offset`, com os
totais em `X-Total-Count-OS` e `X-Total-Count-Bancada`. Testado batendo nas
rotas (páginas de 2 e 3 somam a lista inteira, sem repetir; página além do
fim vem vazia com o total; filtro de status com página) e nos testes
`excluir-pedido-orcamento`, `orcamento-vincula-os` e `orc-aprovados-feitos`
(todos passando). O banco de teste tem 10 orçamentos: o laço de 500 em 500 do
navegador só foi visto com **uma** página.

### Testado (banco de teste, 20/11/2026)

1900×1000 e 390×844, sem erro de JS e **sem nenhuma escrita** no banco
durante o teste: visões, painel de rascunho com pedido do técnico e de
aprovado com resposta e baixa dada, "Abrir página" → voltar do navegador
(volta à lista com o mesmo item e a mesma visão), "Novo orçamento" →
`#/orcamentos/novo` → voltar sem criar nada, F5 com a visão lembrada,
cartões e painel no celular (o valor aparece no cartão). O banco de teste
não tem pedido parado, enviado, resposta sem baixa, recusado nem nota: esses
estados foram montados **só na tela**. **Não clicado:** "Fazer orçamento",
"Enviar", "Dar baixa", "Excluir pedido" e o lote (todos gravam); são as
funções de sempre do admin.js.

Versões: `admin.css?v=342`, `admin-orc-lista.js?v=2`. Nenhum endpoint
novo.

---

## Etapa 8 no código: Condomínios no molde e a página do prédio em três colunas (20/11/2026)

Pedido do Pedro: *"pode seguir pela ordem natural"*, e a próxima da lista
era **Condomínios** (lista + página do prédio em 3 colunas no lugar das 10
abas). A referência é a maquete (`_redesenho-preview-2.js`, "CONDOMÍNIOS" e
"PÁGINA DO CONDOMÍNIO").

### A lista (`public/admin-condo-lista.js`, novo)

Terceira tela no molde (`GBLista.criar`), **sem painel ao lado**: a linha
abre a página do prédio.

| Antes (19/11) | Agora |
|---|---|
| Abas Todos · Ativos · Inativos | Chips **Ativos** (padrão) · **Água pede atenção** · **Com chamado aberto** · **Sem contrato** · Inativos (só se houver) · Todos |
| Água, Chamados, Contrato | As três de antes e **Preventiva** (a do mês, na régua da tela Preventivas: atrasada, a fazer, em campo, feita, ou o mês da próxima) |
| Ordem por coluna (`_ordenar`) | A do molde (as mesmas chaves, ciclo de três cliques), mais paginação |
| — | Busca sem acento (nome, bairro, cidade, síndico, CNPJ) e **Exportar** CSV da visão |

A frase e o "N contratos vencidos →" são os de antes. **Nenhuma regra
nova:** `_cliAgua`, `_cliChamados`, `_contratosByCondoId`/`_ctrStatusVisual`,
`_cliContratoPeso` e `_pmData`/`_pmBaldeDoMes`/`_pmAtrasada`. O `_pmData` só
era buscado pela tela Preventivas: a lista pede `carregarPlanos()` uma vez ao
entrar. A ordem de trabalho é por nome (como a antiga). O layout antigo ficou
no HTML **escondido** (`.cli-antigo[hidden]`): o boot e o
`_carregarContratosMetricas` ainda desenham nele, e o embrulho de
`renderCliTabela` redesenha a tela nova junto. (Até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026).)

**Lote "Mandar aviso aos síndicos"** (só a gestão): marca os prédios →
modal que **mostra para onde vai cada e-mail** (o e-mail do cadastro, o mesmo
destino da O.S.; prédio sem e-mail aparece "não recebe" e não trava o lote) →
assunto e mensagem → `POST /admin/condominios/aviso`. Um e-mail por prédio,
um de cada vez; o resultado **nomeia o que falhou** e por quê. Nada saiu → o
botão vira "Tentar de novo"; saiu parte → o botão para (reenviar duplicaria).
Cada envio vira um registro **"Aviso ao síndico"** no histórico do prédio
(migration 095), que não se apaga. O molde ganhou `selecionados` (o rótulo da
barra de lote: "3 selecionados", não "selecionadas").

### A página do prédio (`public/admin-condominio.js`)

As 10 abas viraram **três colunas** (HubSpot / ServiceTitan):

- **Esquerda:** **Cadastro** (razão, fantasia, CNPJ, síndico, telefone,
  e-mail — avisa "sem e-mail" porque O.S. e orçamento não saem —, endereço,
  cliente desde; Editar), **Contrato e preventiva** (todos os contratos, o
  vigente primeiro; os planos com a situação e a **tira dos 12 meses**;
  "Novo contrato" e "Abrir em Preventivas") e **Equipamentos** (abrem a ficha
  em outra aba).
- **Meio:** **Histórico do prédio**, em ordem de data, com chips **Tudo ·
  Chamados · O.S. · Orçamentos · Anotações e avisos · Notas fiscais ·
  Contratos · WhatsApp · Água** (chip sem item não aparece). Em cima, a
  **nota livre** ("Escrever uma nota sobre o prédio…", Ctrl+Enter salva; o
  rascunho sobrevive ao redesenho do polling). A nota aparece inteira, com
  autor e data; a lixeira só para o autor ou a gestão. **Sem corte:** 30 por vez e "Mostrar mais". "Água"
  é o que está fora do normal agora (o admin só guarda alertas abertos) e
  fica no topo.
- **Direita:** **Água agora** (nível em barra, bomba, leitura; "Histórico de
  nível"), **Em aberto** (água, chamados, resposta sem baixa, orçamento em
  rascunho ou com o cliente, aprovado sem nota, O.S. em andamento ou sem
  envio, contrato vencendo) e **Quem acessa o painel** (Adicionar).
- **Cabeçalho:** migalha "Condomínios › prédio", sigla, nome, razão · local ·
  CNPJ, **Editar cadastro**, **Inativar/Reativar**, **Novo ▾** (Chamado,
  Orçamento, Contrato, já com o prédio). Os fatos (Água, Chamados, Contrato)
  filtram o histórico; Preventiva é só leitura.
- **Larguras:** três colunas acima de 1280 px; duas até 900 (a direita sobe
  para cima da esquerda); uma no celular, na ordem *em aberto → histórico →
  cadastro*.

⚠️ **Nada das abas sumiu.** Cada lista de aba é um filtro do histórico, e
o endereço antigo continua valendo: `#/condominios/12/orcamentos` abre com o
filtro Orçamentos (o `_cfAba` guarda o filtro com os ids das abas);
`/equipamentos` e `/contatos` rolam até o bloco. Trocar o filtro troca o
endereço sem entrada nova no "voltar". O Hoje ("Ver água") cai no filtro
Água. O operador continua sem os blocos e filtros de gestão.

### Nota livre, aviso e a tira dos 12 meses (20/11/2026, migration 095)

Os três itens da maquete que tinham ficado de fora entraram no mesmo dia, a
pedido do Pedro (*"resolve isso"*):

- **Nota livre e aviso:** tabela nova `condominio_notas` (tipo `nota` |
  `aviso`). Rotas `GET/POST /admin/condominios/:id/notas` (o escritório
  inteiro, operador inclusive), `DELETE /admin/condominios/notas/:id` (só
  nota; autor ou gestão; aviso → 409) e `POST /admin/condominios/aviso`
  (gestão). E-mail novo `sendAvisoCondominio` (moldura de sempre, sem anexo).
- **Tira dos 12 meses:** `GET /planos-manutencao/meses?condominio_id=N`
  (gestão), **sem tabela nova**: lê os chamados da preventiva pela
  `competencia` (087), as baixas à mão (085) e o `ultima_em`. Um quadradinho
  por mês, o corrente por último e contornado: verde **feita**, azul **em
  andamento**, vermelho **não realizada** (chamado cancelado na virada do
  mês), cinza **sem visita registrada**, vazado **antes do plano**, e "N/12".
  ⚠️ **Cinza não é falta:** plano não mensal não tem visita todo mês; só o
  cancelamento afirma que faltou.

⚠️ **A 095 vai a produção antes do push**, junto com 090 a 094.

### Testado (banco de teste, 20/11/2026)

1900×1000 e 390×844, sem erro no console: lista com as visões, ordem por
nome, linha → página; página do DEMO Residencial Aurora (água sem sinal,
chamados, orçamentos) e do Ed. Aurora (O.S., orçamento, três planos,
equipamento); `#/condominios/13/orcamentos` com F5 abrindo no filtro;
filtros trocando o endereço; menu Novo (abre, Esc fecha); celular sem
rolagem lateral.

Na segunda rodada (nota, aviso, tira), com **dois contratos de teste**
criados no Ed. Aurora e apagados no fim: a coluna Contrato ("R$ 1.450,00 por
mês · Vence em 20d"), o "1 contrato vence em 30 dias →" levando a Contratos
na aba Vencendo, o bloco com o vigente e o encerrado, o fato do cabeçalho, o
filtro Contratos e o "Contrato vence em 20 dias" em Em aberto. **Clicados de
verdade:** Inativar e Reativar (num prédio de teste sem reservatório),
Editar cadastro e Adicionar (abrem com o prédio; fechados sem gravar), e os
três itens do Novo (chamado com o prédio no campo, orçamento novo com o
prédio, contrato novo com o prédio). Nota escrita com Ctrl+Enter e apagada
pela lixeira; aviso pelo lote com três prédios (um sem e-mail) — o servidor
local não tem chave do Resend, então o caminho de **falha** foi o visto (os
dois nomeados com o motivo); o envio de verdade está no teste, com o
provedor dublê. Tira conferida contra o histórico (setembro cancelado =
vermelho). Celular sem rolagem lateral.

Teste novo `condominio-notas-aviso.test.js` (**33/33**). Passaram também
pecas-sem-cobranca 13/13, pecas-da-os 26/26, os-envio-email 38/38,
orcamento-linha-produto 21/21, orc-aprovados-feitos 23/23,
orcamento-vincula-os 22/22, planos-fluxo 32/32, planos-tela 24/24,
preventivas-mes 66/66, preventiva-competencia 20/20, nome-fantasia 7/7.

**Achado de passagem (antigo, de `69f1ff9`):** todo "Novo orçamento" pedia
`/admin/orcamentos/avulsos/null/linhas` e levava 400 no console (sem efeito
na tela: o "novo" já zera as linhas). `_avCarregarLinhas` não busca mais sem id.

Versões: `admin.css?v=350`, `admin.js?v=410`, `admin-condominio.js?v=13`,
`admin-lista.js?v=2`, `admin-condo-lista.js?v=4`. Rotas novas sob `/admin` e
`/planos-manutencao`, os dois já network first no `sw.js`.

---

## Etapa 9 no código: Preventivas no molde (20/11/2026)

Pedido do Pedro: *"pode seguir"* (a próxima da ordem). Quarta tela no molde
(`public/admin-prev-lista.js`, novo), com o painel ao lado.

| Antes | Agora |
|---|---|
| Seletor de mês na barra | O mês no **cabeçalho** (‹ novembro de 2026 › e "Hoje" quando fora do mês corrente), ao lado de **Nova preventiva** |
| Abas Todos · Sem responsável · Com responsável · Em campo · Feitas · Sem preventiva · Inativos | Chips **Este mês** (padrão: o trabalho da competência) · Sem responsável · Com responsável · Em campo · Feitas · **Atrasadas** (só se houver) · Prédios sem preventiva · Inativas · Todas |
| Tabela agrupada por zona, responsável editável no cabeçalho do grupo | Coluna **Zona** (com os responsáveis); a lista já vem na ordem zona → prédio; os responsáveis se editam no **painel**, em "Definir responsáveis" |
| Prédio · Este mês · Próxima · menu ⋯ | Prédio · Zona · Este mês · Próxima · **Últimos 12 meses** (a tira da página do prédio) |
| Menu ⋯ da linha (Gerar chamado, Escalar, Desativar) | No painel: **Editar**, **Escalar/Trocar técnico**, **Gerar chamado agora** (só sem chamado aberto), **Desativar** — ou **Reativar** na pausada |
| Barra de lote própria | A do molde: Escalar técnico, Gerar chamados, Editar, Ativar, Desativar |
| — | Busca sem acento, Exportar CSV (com "feitas nos últimos 12 meses"), paginação |

O painel mostra o mês (situação, técnico e de onde ele veio — escalado ou
pela zona —, o chamado aberto ou o fechado, a baixa à mão), o cadastro
(próxima com a frase de sempre, última, periodicidade, o que fazer), a zona
com os responsáveis e a **tira grande** com os meses embaixo e a legenda.
O prédio sem preventiva é uma linha da lista (só na visão dele), com
**Criar preventiva** (o modal já com o prédio).

⚠️ **Nenhuma regra nova, nenhuma rota nova** (só a `GET
/planos-manutencao/meses` aceita vir **sem** `condominio_id`, e aí devolve
todos os planos). Leituras e ações são as do admin.js: `_pmData`,
`carregarPlanos` (o estado do mês vem do servidor), `_pmBaldeDoMes`,
`_pmAtrasada`, `_pmStatus`, `_pmAbrirModal`, `_pmAcao`, `_pmSalvarZona` e o
lote (`_pmBulkEscalar`, `_pmBulkChamado`, `_pmAbrirModalBulk`, `_pmAcaoBulk`,
que leem `_pmSelecionados`: o molde preenche antes e limpa quando o admin.js
limpa — cancelar o prompt deixa marcado). O cartão antigo ficou escondido
(`.pm-antigo[hidden]`); o embrulho de `_pmRenderTudo` redesenha a tela nova, e
o de `carregarPlanos` rebusca a tira. (Até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026).) ⚠️ Trocar o mês limpa a seleção (a
mesma regra de antes: escala é por competência).

**Reativar** usa o `PATCH /planos-manutencao/bulk` com um id: o menu antigo
chamava `DELETE` (que desativa) também para "Reativar preventiva".

**Achado de passagem:** a lista de Condomínios mostrava "—" em vez de "sem
preventiva" quando se chegava a ela vindo de Preventivas (desenhava antes de
saber que os planos já estavam carregados). Corrigido.

### Testado (banco de teste, 20/11/2026)

1900×1000 e 390×844, sem erro no console: o mês para trás e "Hoje" de volta
(a frase muda para outubro), as visões (Prédios sem preventiva com "Criar
preventiva"; Inativas com "Reativar"), seleção de duas e a barra de lote,
**Escalar** até o prompt ("Escalar 2 preventivas de novembro de 2026", e
cancelar mantém as duas marcadas), "Definir responsáveis" abrindo com o
técnico da zona marcado, **salvar a zona de verdade** (200, mesmo técnico),
Editar abrindo o modal de sempre, rede toda 200. **Não feito de verdade:**
escalar (moveria o chamado aberto do teste para outro técnico, e desfazer
não o devolve), gerar chamado e desativar — são as funções de sempre.
Passaram planos-tela 24/24, planos-fluxo 32/32, planos-lote 10/10,
preventivas-mes 66/66, preventiva-competencia 20/20, preventiva-feita-a-mao
33/33, preventiva-orfa 11/11 e condominio-notas-aviso 34/34 (com o caso
"sem condominio_id").

Versões: `admin.css?v=352`, `admin-prev-lista.js?v=2`,
`admin-condo-lista.js?v=5`.

---

## Etapa 10 no código: Equipamentos no molde (20/11/2026)

Pedido do Pedro: *"pode fazer"*. Quinta tela no molde
(`public/admin-eq-lista.js`, novo), com o painel ao lado.

| Antes | Agora |
|---|---|
| Abas Todos · No condomínio · Na oficina · Prontos para devolver · Etiquetas em branco · Baixados | Chips **Em uso** (padrão: tudo menos etiqueta em branco e baixado) · No condomínio · Na oficina · Prontos para devolver (só se houver) · Etiquetas em branco · Baixados (só se houver) · Todos |
| Frase com "N prontos para devolver →" | A mesma frase, com atalho também para "N na oficina →" |
| A linha abria a ficha do QR em outra aba | A linha abre o **painel ao lado**; "Abrir a ficha" (ou duplo clique) abre a ficha do QR em outra aba, como antes |
| Busca no servidor (`?q=`) | Busca na lista carregada (as 500 de sempre), sem acento, também por lote e prédio |
| "+ Gerar etiquetas" no cartão | **Gerar etiquetas** e **Imprimir etiquetas** no cabeçalho (o segundo rola até o cartão de impressão e põe o foco no lote) |
| — | Exportar CSV, paginação, ordem pela coluna (Equipamento, Condomínio, Situação) |

O painel lê a ficha (`GET /equipamentos/codigo/:codigo`, a mesma que o QR
abre) na primeira vez que o equipamento é escolhido: **Dados** (código,
tipo, marca e modelo, série, potência, onde está — "Oficina da General" na
bancada —, desde quando no prédio, **idas à oficina** — 3 ou mais em âmbar,
"vale pensar em trocar" —, fotos, defeito relatado), a **linha do tempo**
(as 12 últimas movimentações, com autor, observação e o chamado, a O.S. ou o
orçamento ligado, que abrem a página deles) e **Orçamentos e O.S. desta
peça**. Etiqueta em branco tem "Como usar" no lugar.

⚠️ **O que se faz com a bomba continua na ficha do QR** (`/e/<código>`):
retirar, devolver, dar baixa, anotar, foto. É a tela da bancada e do
técnico; uma versão "de escritório" que diverge dela é o que o projeto evita
desde o começo. O painel leva para lá.

⚠️ **Nenhuma regra nova, nenhuma rota nova.** `_eqDados`/`_eqCarregar`,
`_EQ_STATUS_LABEL`/`_EQ_ABAS`/`_EQ_RANK` (estados, agrupamento e a ordem de
trabalho: pronto, bancada, instalado, devolvido, etiqueta, baixado),
`_eqNovoLote`. O cartão antigo da lista ficou escondido (`.eq-antigo[hidden]`):
`_eqCarregar` e `_eqRender` ainda desenham nele e o "Gerar etiquetas" usa o
botão dele; o embrulho de `_eqRender` redesenha a tela nova e esquece as
fichas lidas (podem ter mudado); isso valeu até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026). Os cartões **Imprimir folha de etiquetas** e
**Reaproveitar etiqueta** (admin master) continuam como eram, abaixo da
lista.

### Testado (banco de teste, 20/11/2026)

1900×1000 e 390×844, sem erro: as visões, etiqueta em branco no painel,
a bomba na bancada com dados, idas à oficina, linha do tempo e os dois
orçamentos e a O.S. dela; o orçamento do painel abrindo
`#/orcamentos/30` e o voltar devolvendo à lista; "Gerar etiquetas" até a
pergunta (cancelada); "Imprimir etiquetas" rolando ao cartão com o foco no
lote; rede toda 200. No celular o cartão saía com o selo numa linha e o nome
na outra (a lista não tem coluna de seleção): corrigido, e "Lista" volta do
painel. Passaram apagar-lote-etiquetas 12/12 e desfazer-cadastro-etiqueta
29/29. **Não feito:** gerar lote e imprimir de verdade (as funções de
sempre).

Versões: `admin.css?v=354`, `admin-eq-lista.js?v=1`. Nenhum endpoint novo.

---

## Etapa 11 no código: Colaboradores no molde (20/11/2026)

Pedido do Pedro: *"segue"*. Sexta tela no molde
(`public/admin-colab-lista.js`, novo), com o painel ao lado.

| Antes | Agora |
|---|---|
| Abas Todos · Técnico · Adm · Gestor · TI | Chips **Ativos** (padrão) · **Técnicos** · **Escritório** (adm, gestor, TI) · Inativos (só se houver) · Todos |
| Colunas Nome · Cargo · Especialidade · Status (disponível/ocupado) | **Nome** (foto ou sigla, telefone) · **Função** (com a especialidade) · **Agora** (técnico: online, sem sinal ou offline pelo GPS do mapa, e disponível/ocupado) · **Chamados abertos** |
| Painel antigo com selos de estilo próprio | Painel do molde: o agora, os **chamados abertos com ele** (link para a página de cada um) e os resolvidos, contato (com "login do app: não tem — crie em Editar"), documentos e observações |
| — | Frase: pessoas, técnicos (quantos online e disponíveis) e chamados abertos com eles; busca sem acento; Exportar; ordem pela coluna |

Ações no painel: **Editar**, **Marcar ocupado/disponível**, **Ver na
agenda** e **Excluir**, mais **Novo colaborador** no cabeçalho — os mesmos
`data-action` de sempre (`novo-tecnico`, `editar-tecnico`, `toggle-tec-disp`,
`excluir-tecnico`), tratados pela delegação do body no admin.js. Duplo
clique abre o Editar. O **Ctrl+K** ("Pessoas") agora abre a tela com a pessoa
já no painel (`window.GBColab.abrir`); antes só abria a tela.

⚠️ **Nenhuma regra nova, nenhuma rota nova.** `_tecnicosData`,
`_tecLocs`/`_tecStale`, `_tecCargoLabel`, `_tecIniciais`. O layout antigo
ficou escondido (`.tec-antigo[hidden]`); o embrulho de `renderTecnicos`
redesenha a tela nova. (Até a [limpeza de 20/11/2026](#limpeza-dos-blocos-antigos-escondidos-20112026).)

### Testado (banco de teste, 20/11/2026)

Na tela aberta, sem erro e rede toda 200: as visões (Escritório só com o
gestor), Editar abrindo o modal de sempre, o chamado do painel abrindo
`#/chamados/1181` e o voltar devolvendo à lista, o Ctrl+K abrindo a Marina no
painel, e **Marcar ocupado e de volta disponível de verdade** (a linha e o
botão mudam juntos; o banco ficou como estava). Celular sem rolagem lateral.
**Não feito:** criar e excluir (as funções de sempre).

Versões: `admin.css?v=355`, `admin-colab-lista.js?v=1`, `admin-busca.js?v=4`.

---

## Etapa 12 no código: Configurações com o menu à esquerda (20/11/2026)

Pedido do Pedro: *"sim"* (a última tela da ordem). Configurações não é
lista: é uma tela de ajustes, e a maquete pedia **o menu à esquerda** no
lugar das abas.

| Antes | Agora |
|---|---|
| Faixa de abas: Conta · Usuários · IA · Notificações · Operacional · SLA · Manutenção · Integrações | **Menu à esquerda**, com ícone, na ordem da maquete: Conta · **Usuários e acesso** · Notificações · **Prazos (SLA)** · **Operação** · **Atendimento com IA** · Integrações · **Limpeza de dados** |
| Sem título de seção | O **título e a frase** da seção em cima do conteúdo ("Limpeza de dados — Quanto tempo o banco guarda leituras, alertas resolvidos e conversas fechadas.") |
| Cartões no estilo antigo | Os mesmos cartões na placa do molde (fundo branco, fio, canto de 12 px) |
| Mensagem "salvo" em verde claro e "erro" em vermelho claro, quase invisíveis no fundo branco | Verde e vermelho escuros do molde (`--ls-ok-t`, `--ls-ri-t`) |
| — | No celular o menu vira uma faixa que rola de lado |

⚠️ **SÓ A CASCA MUDOU.** Os itens do menu são **os mesmos botões** das
abas de antes (o mesmo `#cfgTabs`, a classe `wa-tab`, o mesmo
`data-cfg-tab`), então `_cfgMostrarTab`, `_CFG_TABS`, a delegação do clique
e a regra de quem vê o quê (`renderConfiguracoes` esconde as seções de
gestão para quem não é admin master) não mudaram. O miolo de cada seção
(`.cfg-body`) está **intacto**: ids, `data-cfg-action`, carregamentos e
salvamentos são os de sempre. O `public/admin-config.js` (novo) só desenha o
ícone de cada item e escreve o título e a frase da seção, embrulhando o
`_cfgMostrarTab`.

### Testado (banco de teste, 20/11/2026)

Na tela aberta, sem erro: as **oito seções**, uma a uma (o conteúdo certo
aparece, o título muda, os dados carregam, rede toda 200); **Salvar de
verdade** em Notificações e em Operação com os mesmos valores (200, e a
mensagem em verde escuro); celular sem rolagem lateral. **Não feito:**
trocar senha, criar usuário, rodar limpeza agora, salvar a IA e testar
integrações — gravam ou disparam coisa real, e são as funções de sempre.

Versões: `admin.css?v=357`, `admin-config.js?v=1`. Nenhum endpoint novo.

---

## Limpeza dos blocos antigos escondidos (20/11/2026)

Pedido do Pedro. Cada tela que entrou no molde (etapas 6 a 11) deixou o
layout antigo **no HTML, com `hidden`**, porque o `admin.js` ainda desenhava
nele. Saíram os seis, uma tela por vez, sempre na mesma ordem: (1) passar para
a tela nova o que ainda dependia do bloco; (2) apagar o bloco, as funções que
só desenhavam nele e o CSS que ficou sem dono; (3) conferir na tela.

| Tela | Bloco que saiu | O que precisou mudar antes |
|---|---|---|
| Colaboradores | `.tec-antigo` (abas, busca, tabela, painel) | `renderTecTabela`, `renderTecDetalhe`, `_tecFiltros`, `_tecSelecionadoId` saíram; a busca antiga (`_gsNavegar`) passou a usar `GBColab.abrir` |
| Equipamentos | `.eq-antigo` (frase, abas, busca, tabela) | `_eqCarregar` não depende mais do `#eqTableBody` (antes voltava sem buscar nada se ele faltasse) e diz a falha em `_eqErroCarga`, que a tela nova lê; "Gerar etiquetas" desabilita o botão do molde (`[data-eq-gerar]`) |
| Preventivas | `.pm-antigo` (mês, abas, busca, barra de lote, tabela por zona, menu "⋯") | `_pmTabAtiva`, `_pmMenuAberto`, `_pmZonaEditando`, `_pmFiltrados`, `_pmAtualizarBulkBar` saíram; o lote, o modal e a zona são os de sempre, chamados pelo molde |
| Condomínios | `.cli-antigo` (frase, abas, tabela, painel lateral) **e** o formulário oculto de cadastro de reservatório | `renderCliKpis`, `renderCliDetalhe` (o painel estava desligado desde 19/11) e o cache de contrato dele saíram; a busca antiga abre a página do prédio. O formulário oculto (`criarReservatorio`) não tinha como ser clicado: o cadastro é o modal `abrirModalNovoReservatorio` |
| O.S. | `.os-cartao-antigo` (frase, abas, busca, barra de lote, tabela, paginação) | Nada: o aviso "não pode sair" estava errado. `_osBindEventos` liga a página da O.S. pelos ids do `#osFicha` e do modal, que ficaram; a parte da lista saiu |
| Orçamentos | `.orc-antigo` (as duas abas antigas, o aviso de respostas, as duas tabelas) | O **Ctrl+K "Novo orçamento"** e o **"Novo" do Hoje** clicavam o `#avBtnNovo` escondido: agora chamam `_avAcao("novo")` direto. O badge `#navBadgeOrcamentosOS` (da aba antiga) saiu do `_orcAtualizarBadge`; o do menu continua |

⚠️ **As funções de desenho viraram ganchos vazios, não sumiram.**
`renderTecnicos`, `_eqRender`, `_pmRenderTudo`, `renderCliTabela` /
`renderClientes`, `_osRenderTabela`, `_avRenderTudo` e `_orcRenderTudo` são
hoje `function x() {}`: quem grava continua chamando por elas, e os módulos do
molde (e a página do prédio) as **embrulham** para redesenhar. Apagar uma delas
desliga o redesenho depois de gravar, em silêncio.

**O CSS sem dono saiu por varredura**, não a olho: cada classe dos prefixos
`tec-`, `eq-`, `pm-`, `cli-`, `os-`, `av-`, `orc-` e `pro-` do `admin.css` foi
procurada em todo `.js`/`.html` de `public/`, `app/public/` e `src/`; só a
regra cujos seletores **todos** ficaram sem uso saiu (seletor agrupado perde só
a parte morta). O arquivo caiu de 540 KB para 508 KB. ⚠️ No caminho apareceu
uma regra **quebrada desde antes** (o seletor de checkbox `.pm-table … :checked,`
sem `{`), que engolia a regra seguinte; saiu junto.

**Continua de propósito:** a **nav antiga** escondida (`nav-antiga`), que é a
fonte de perfil, badges e item ativo do menu novo (ver fase 3), e os cartões
de imprimir e desfazer etiquetas, que são visíveis.

### Testado (banco de teste, 20/11/2026)

Na tela aberta, sem erro de JS e rede toda 200: Colaboradores (painel, Marcar
ocupado e de volta disponível de verdade), Equipamentos (painel, lotes no
seletor de impressão, Gerar etiquetas até a pergunta, cancelada),
Preventivas (troca de mês para frente e Hoje, painel, editar responsáveis da
zona e cancelar, modal Editar abrindo e fechando, lote Escalar até a pergunta,
cancelada), Condomínios (frase, colunas, a linha abrindo `#/condominios/5`),
O.S. (painel, Abrir página, Editar e Cancelar, o modal de envio abrindo, sem
enviar), Orçamentos (chips, painel, Abrir página `#/orcamentos/214` e voltar,
Novo orçamento pela lista e pelo Hoje, sem criar); as seis a 375px sem rolagem
lateral; Início, Atendimento, Monitoramento, Contratos, Notas, Agenda,
Relatórios, Alertas, Mapa e a página do prédio abrindo sem erro.

Versões: `admin.js?v=416`, `admin.css?v=365`, `admin-colab-lista.js?v=2`,
`admin-eq-lista.js?v=2`, `admin-prev-lista.js?v=3`, `admin-condo-lista.js?v=6`,
`admin-os-lista.js?v=3`, `admin-orc-lista.js?v=3`, `admin-busca.js?v=5`,
`admin-carteira.js?v=10`. Nenhum endpoint novo, nenhuma migration.

---

## Relatórios vira dashboard: maquete (20/11/2026)

O Pedro respondeu, antes do desenho, o que o dashboard tem de responder:

| Pergunta | Resposta |
|---|---|
| O que ele responde | As quatro áreas: **atendimento e prazo**, **dinheiro**, **técnicos** e **prédios e equipamentos** |
| Quem olha | **O Pedro, toda semana ou mês**: uma visão de gestão, não o painel do dia (esse é o Hoje) |
| Período ao abrir | **Mês corrente contra o anterior**, com troca para mês passado, trimestre e 12 meses |
| Exportar | **Sai de Relatórios.** Cada lista tem o seu "Exportar", com o filtro da tela |

Maquete em `/dev/_redesenho-preview.html#/relatorios` (`public/_redesenho-preview-2.js`,
bloco RELATÓRIOS, e `_redesenho-preview.css`, bloco do dashboard). Dados de exemplo.

**Como é:**

- **Faixa de seis números** numa placa só, sem ícone e sem um cartão para cada
  número, que é o defeito apontado em 18/11: chamados abertos, tempo até atender
  (mediana), dentro do prazo, faturado, orçamentos aprovados e preventivas
  feitas. Cada um mostra a variação contra o mês anterior, em verde ou vermelho
  conforme seja bom ou ruim (em chamados e tempo, cair é bom), e o valor do mês
  anterior. Todo número abre a lista correspondente.
- **Atendimento e prazo:** chamados por mês nos 12 meses (só o mês atual em
  cor cheia e com rótulo), a fileira dos últimos 6 meses de "dentro do prazo" e
  os prédios com chamado fora do prazo no mês, com o pior caso.
- **Dinheiro:** faturado por mês, empilhando contratos e O.S. (duas cores com
  legenda), e embaixo contratos, O.S., orçamentos enviados contra aprovados e a
  receber, com o atrasado em vermelho levando ao Financeiro.
- **Técnicos:** O.S., horas em campo, retrabalho (chamado que volta no mesmo
  equipamento em até 30 dias, com selo a partir de 3) e preventivas feitas
  contra previstas.
- **Prédios e equipamentos:** os prédios com mais chamados (barra horizontal,
  com quantos fora do prazo), os equipamentos que mais quebram e os
  reservatórios com mais alertas.

✅ **Aprovada e implementada no mesmo dia:** ver
[relatorios-dashboard.md](relatorios-dashboard.md). As três decisões abertas
abaixo foram tomadas assim: horas em campo = chegada até o fim da O.S.;
retrabalho = mesmo equipamento (sem equipamento, mesmo prédio e categoria);
e "a receber" virou **"falta faturar"** (aprovados sem nota), porque contas a
receber ainda não existe.

**Para virar tela de verdade (era):** cada bloco precisa de rota (hoje só existem
`/relatorios/chamados`, `/alertas`, `/telemetria` e `/painel-vivo`). Três
números ainda não têm fonte certa e precisam ser decididos antes:
**horas em campo** (check-in e check-out da O.S.?), **retrabalho** (mesmo
equipamento ou mesmo prédio?) e **a receber/atrasado** (só os títulos que o
sistema emitir, como foi decidido para contas a receber).

## Onde paramos (19/11/2026, fim do dia) — retomar daqui

**Branch:** `feature/admin-condominio` (sai da `feature/nota-fiscal-omie`),
commitada e com push **na branch**, sem merge e sem deploy. A maquete de
todas as telas está no repositório: `public/_redesenho-preview*.{html,css,js}`,
aberta em `/dev/_redesenho-preview.html` com `npm run dev` (fora de produção).

### Pronto no código

| Etapa | Tela | Arquivo |
|---|---|---|
| 1 | Casca (menu com logos, recolher no topo, menu do usuário), busca Ctrl+K, **Hoje** | `admin-nav.js`, `admin-busca.js`, `admin-carteira.js` |
| 2 | **Monitoramento** (Telemetria + Mapa + Alertas + Painel) | `admin-monitoramento.js` |
| 3 | **Atendimento** (filas Chamados \| Conversas separadas) | `admin-atendimento.js` |
| 4 | **Agenda** como quadro de despacho, com arrastar e soltar | `admin-despacho.js` + migration **093** |
| 5 | **Financeiro** (Notas + Contratos + Omie) | `admin-financeiro.js` |
| 6 | **Molde de lista** e **Ordens de serviço** nele (20/11) | `admin-lista.js`, `admin-os-lista.js` |
| 7 | **Orçamentos** numa lista só, do pedido ao aprovado (20/11) | `admin-orc-lista.js` |
| 8 | **Condomínios** no molde e a **página do prédio em 3 colunas** (20/11) | `admin-condo-lista.js`, `admin-condominio.js` |
| 9 | **Preventivas** no molde, com o mês no cabeçalho e a tira dos 12 meses (20/11) | `admin-prev-lista.js` |
| 10 | **Equipamentos** no molde, com a ficha no painel ao lado (20/11) | `admin-eq-lista.js` |
| 11 | **Colaboradores** no molde (20/11) | `admin-colab-lista.js` |
| 12 | **Configurações** com o menu à esquerda (20/11) | `admin-config.js` |

Nenhum item do menu tem mais subabas. As telas antigas seguem no HTML,
abrindo por endereço, e os blocos movidos voltam para elas.

### Falta (na ordem que eu seguiria)

1. **As listas restantes no molde da maquete** (`_redesenho-preview-2.js` é a
   referência de cada uma), agora com `GBLista.criar` (ver etapa 6):
   ~~O.S.~~ (✅ 20/11) · ~~Orçamentos~~ (✅ 20/11, rotas paginadas) (lista única, "solicitado" vira
   estado, termina no aprovado) · ~~Condomínios~~ (✅ 20/11, lista + página do prédio
   em 3 colunas no lugar das 10 abas) · ~~Preventivas~~ (✅ 20/11, com a tira dos 12 meses) ·
   ~~Equipamentos~~ (✅ 20/11) · ~~Colaboradores~~ (✅ 20/11) · ~~Configurações~~ (✅ 20/11, menu à esquerda). **As telas do redesenho estão todas no código.** Molde:
   chips, busca, Exportar, seleção em lote, ordem pela coluna, paginação,
   painel ao lado.
2. ~~**Relatórios**~~ ✅ 20/11: maquete aprovada e dashboard no código
   (`GET /relatorios/dashboard` + `admin-relatorios.js`). Ver
   [relatorios-dashboard.md](relatorios-dashboard.md).
3. **Perfil operador:** o Pedro mandou deixar para depois; testar as cinco
   telas novas com ele antes de subir.
4. **Ordenar no celular** (seletor "Ordenar por" acima das listas).

### Para subir para produção (o Pedro decide quando)

1. Rodar em produção, **antes** do push, as migrations **090, 091, 092,
   093, 094, 095, 096 e 097** (094 = peças da O.S., fase B; 095 = notas e avisos do
   prédio; conferir antes no `information_schema` o que já está lá; eu sou
   bloqueado de rodar com `--prod`, quem roda é ele).
2. Merge da `feature/nota-fiscal-omie` na main → merge desta → push (= deploy).
3. Passo a passo do Omie depois do deploy: [nota-fiscal.md](nota-fiscal.md).

### Pendências antigas que continuam valendo

- A ronda de UX de 19/11 foi toda feita, menos Relatórios (vai virar dashboard).
- Testar as páginas de documento com o perfil operador (chamado sem "Ligado a
  este chamado"; `#/contratos/…` ignorado).

## O voltar das páginas de registro (26/11/2026)

Pedido do Pedro: *"varra as telas procurando melhorias visuais e de ux,
padronize as coisas, por exemplo o botão de voltar muda muito de uma tela
para outra"*.

### Antes

| Página | Voltar |
|---|---|
| Chamado | "← Voltar", botão com borda, à esquerda **dentro** do cabeçalho |
| Orçamento | "← Voltar", botão com borda, à **direita** do cabeçalho |
| Contrato | o "Fechar" do modal reescrito como "← Voltar" no cabeçalho |
| O.S. | "Voltar", último da fila de ações, à direita |
| Condomínio | trilha "Condomínios › nome", sempre para a lista |
| Nota fiscal | trilha "Orçamentos › OR-… › Nota fiscal" em links |

### Agora

Um componente, `.pg-voltar`, gerado por `_pgVoltarHtml(qual, padrão)` em
`public/admin.js` (bloco "O VOLTAR DAS PÁGINAS DE REGISTRO", logo antes do
`showSection`):

- **Onde:** primeira linha da página, acima da caixa, com a seta alinhada à
  borda esquerda dela. Rola com a página (não gruda; o que gruda é o
  cabeçalho da caixa, como antes).
- **O que diz:** para onde leva. Aberta de uma tela, diz o título dela
  ("← Hoje", "← Atendimento", "← Ed. Bosque Verde"); aberta de outra página
  de registro, o número dela ("← CH-1317", "← OS-2026-0001"). Sem origem
  (link colado, primeira tela da aba), o nome da lista ("← Chamados",
  "← Ordens de serviço"); na nota, o número do orçamento.
- **O que faz:** o mesmo de antes nas quatro páginas que já voltavam "para
  onde a pessoa estava" (`_chFecharPagina`, `fecharOSModal`,
  `_avTentarFechar`, `_ctrFecharModal`). Condomínio e nota passaram a fazer
  o mesmo (antes iam sempre para a lista / para o orçamento).

**A origem mora no `history.state`** (`{ pgDe: "<título>" }`), gravado por
quem abre a página com `pushState` (`_pgOrigemAtual()` lido **antes** do
`showSection`, que troca o título do topo). Por isso sobrevive a F5 e ao
voltar/avançar do navegador, o que as flags `_xEmpurrouHistorico` não
faziam: os fechamentos agora voltam no histórico com a flag **ou** com
`_pgVeioDeDentro()`.

⚠️ `replaceState` dentro da mesma página (abas do condomínio, orçamento novo
que ganha número, contrato) passa `history.state` adiante. Com `null` o
voltar esquece a origem e cai na lista.

Nas três caixas que eram modal (O.S., orçamento, contrato) o botão é criado
uma vez no contêiner da página (`_pgVoltarFixo`) e só o rótulo muda; os
"Fechar"/"Voltar" antigos continuam no HTML (os ids têm ouvintes) e saem
pelo CSS na página. O `admin-orc-doc.js` punha "Editar / Ver documento"
antes do `.av-voltar`; agora acrescenta no fim do cabeçalho, que é o mesmo
lugar.

Os voltares das telas divididas no celular (`.ls-voltar`, `.mn-voltar`,
`.at-voltar`: "← Lista", "← Fila") ficaram como estão: fecham um painel, não
saem da página, e já eram iguais entre si.

### O CSS que tinha sumido

A "Limpeza dos blocos antigos escondidos" de 20/11 (`6d35b75`) apagou, como
se fosse morto, o estilo das páginas de **chamado** e **contrato** (caixa,
cabeçalho grudado, linha do tempo, "Ligado a este chamado") e da lista de
**Notas fiscais** do Financeiro (`.nf-card`). As classes nascem em template
literal nos `admin*.js`. Desde então as duas páginas estavam no ar sem
moldura. Os blocos voltaram no fim do `admin.css`, adaptados.
⚠️ Antes de apagar CSS "morto", procurar a classe também nos `admin*.js`.

### Também

Títulos "Ordem de Serviço"/"Ordens de Serviço" no topo passam para a caixa
de frase das outras telas ("Ordem de serviço").

### Testado (banco de teste, 26/11/2026)

1440×900 e 375px. As seis páginas abertas do Hoje, da lista e de outra
página: rótulo certo, uma seta só, alinhada à caixa, clique voltando ao
lugar de onde veio; pelo link colado, rótulo e destino da lista. Chamado e
contrato com caixa de novo. `node --check` nos quatro arquivos.
`admin.css?v=391`, `admin.js?v=432`, `admin-condominio.js?v=17`,
`admin-nota.js?v=4`, `admin-orc-doc.js?v=3`.

### Segunda rodada da padronização (26/11/2026)

Pedido do Pedro, depois de ver a lista de achados: *"pode fazer todos,
inclusive o 4"*.

| # | O que era | O que ficou |
|---|---|---|
| 1 | "OS-2026-0001" e "OR-000059" quebravam em três linhas com o painel lateral aberto | `.ls-tab .ls-mono { white-space: nowrap }` |
| 2 | Página do chamado com dois amarelos ("Marcar como resolvido" e "Vincular condomínio") | Um primário por tela: "Vincular condomínio" é botão comum |
| 3 | Cabeçalho do orçamento abria com um cifrão em caixinha | Saiu; abre no número e no selo, como chamado, O.S. e contrato |
| 4 | Cinco larguras de página (1100/1180/1280/1320/1640), nota e condomínio à esquerda | Duas, centradas: `--pg-documento` 1180 (chamado, O.S., contrato) e `--pg-larga` 1320 (orçamento, nota, condomínio) |
| 5 | Topo "Contratos" × título "Contratos no Omie" | **Sem mudança:** o h1 da lista é só para leitor de tela; quem vê lê "Contratos" no topo e "No Omie" na aba |
| 6 | Financeiro com a troca de listas à direita, Contratos à esquerda (o mesmo `.fn-seg`) | À esquerda nas duas; o mês do Financeiro vai para a direita |
| 7 | Botão de comentários do Monitoramento só com ícone | `aria-label` (o `title` já existia) |
| 8 | "Voltar" usado como cancelar | "Cancelar" (marcar para o turno; barras de confirmação do operador e das Preventivas dele); no diálogo "Cancelar chamado", "Manter chamado", para não ficar "Cancelar × Cancelar chamado" |
| 9 | Página que não abre: frase cinza solta (condomínio), "não encontrado" dentro da caixa (chamado), texto vermelho (nota), "Erro:" centralizado (O.S.) | Uma caixa só, `_pgVazioHtml(título, texto, erro)`, abaixo do `.pg-voltar` |

Conferido no banco de teste em 1440×900 e 1920×1080 (onde as larguras
aparecem: a seta do voltar cai na borda da caixa em todas). A diferença de
5 px entre condomínio e orçamento a 1920 é a barra de rolagem da página
mais alta, não o layout. O painel do operador não foi aberto no navegador:
lá a mudança é só o texto do botão (`node --check` limpo).

## Orçamento e nota: a estrutura nova (26/11/2026)

Pedido do Pedro: *"foca tanto na tela de fazer orçamento tanto na de fazer nf
e melhora o visual"*. A primeira rodada foi só acabamento (página branca,
selo em frase, títulos de seção em frase, números à direita, um amarelo só,
a linha do tempo da nota igual à das outras páginas). À pergunta *"esse é o
melhor jeito q da para fazer?"* a resposta foi não: o que pesava era a
estrutura. Maquete estática em `/dev/_documentos-preview.html`
(`public/_documentos-preview.*`), aprovada com um ajuste: **o total do
orçamento fica no topo do trilho, como antes** (a maquete o fechava embaixo
da tabela; ele preferiu o de hoje).

### Orçamento (`public/admin.js`, `_avRenderPainel` e vizinhos)

| Antes | Agora |
|---|---|
| Cada item em três linhas (descrição; Peça/Serviço e produto do Omie; ficha técnica) | **Uma linha por item** (`tr.av-it`): nº, descrição com o produto do Omie ou o que falta embaixo, tipo, qtd, unitário, total. Clicar (ou Enter) **abre** o item com os campos de sempre (`data-av-linha-field`); Esc ou "fechar o item" fecha. `_avItemAberto` guarda qual |
| "+ Adicionar" amarelo, linha à parte | A linha vazia no pé da tabela: **Enter adiciona** e o cursor volta para ela (keydown em `_avBindEventos`). O botão "Adicionar" continua, comum |
| Bloco Cliente (Cadastrado/Avulso, condomínio, O.S.) no topo do formulário; Tipo no trilho | **O cliente numa linha** no cabeçalho ("Residencial Ipê · da OS-… · Peças / Serviço · trocar"). "trocar" abre `#avClientePainel`, com o mesmo bloco e o **Tipo** junto. Sem cliente, nasce aberto |
| Seletor de Situação no trilho | **A ação da vez no cabeçalho**: rascunho → Enviar ao cliente; enviado → Reenviar + Registrar resposta (Aprovado / Recusado); aprovado → Preparar a nota (ou Abrir a nota). O seletor virou **"Corrigir situação à mão"**, no pé do trilho |
| Botão "Salvar orçamento" e aviso de alteração não salva | **Salva sozinho** 1,2 s depois da última alteração ("Salvo às 13:42" no cabeçalho). Sair da página, abrir a nota, gerar PDF ou enviar gravam o que falta antes |
| Condições comerciais fechadas no pé do formulário | No trilho, em **"Para o cliente"** (validade, pagamento, prazo, garantia lidos; "Editar condições" abre os mesmos campos) |
| Trilho: total, situação, envio, nota misturados | Seções: total (com itens e desconto em linhas de conta), o que o técnico pediu, Para o cliente, Envio, resposta/baixa, nota (só quando já existe), Histórico, e no pé "Corrigir situação à mão" e "Excluir" |

**Salvar sozinho, como funciona.** `_avAgendarSalvar` (ligado uma vez em
`_avBindEventos`, para qualquer input/select/textarea do formulário menos os
que gravam sozinhos: itens, item novo, fotos e a situação à mão) marca
`_avSujo`, conta `_avEdicaoSeq` e agenda `_avSalvarJa`. O salvamento é o
`_avAcao("salvar", { silencioso: true })`: grava, não redesenha a página
(tiraria o foco), e `_avAtualizarResumos` refaz só a frase do cliente e o
"Para o cliente".

⚠️ **O corpo do PATCH é lido antes de qualquer `await`** (`_avCorpoSalvar`,
separado do `_avAcao`). `_avPodeSair` limpa `_avSelecionado` na hora em que a
pessoa sai; se o corpo fosse lido depois do `await _avGarantirRegistro()`,
ele já não existiria. E o `_avSujo` só é limpo se `_avEdicaoSeq` não mudou
durante o pedido: o que foi digitado no meio não se perde.

**No modo documento** (enviado ou aprovado, `admin-orc-doc.js`), o
`#avModalBody` ganha `.is-doc-modo` e somem o "trocar", o "Editar condições"
e a situação à mão. "Ver documento" grava o que falta e redesenha (antes
perguntava se descartava).

O `admin-orc-pecas.js` não foi reescrito: ele decora as linhas que têm o
campo da descrição, e agora só a linha aberta tem. O "escolher" de uma linha
fechada abre o item e dispara o "trocar" dele.

### Nota (`public/admin-nota.js`)

| Antes | Agora |
|---|---|
| Emitir apagado sem dizer por quê | **"Faltam N coisas"** ao lado dele, leva à lista do trilho |
| Cartões Destinatário, Itens, Informações adicionais e Resumo; o espelho atrás de um botão | **A nota é a coluna principal** (`_nfpPapelHtml`): o conteúdo do espelho no visual do painel, com o CNPJ vazio e a peça sem produto **marcados onde faltam**. O espelho fiel continua em "Ver no formato da DANFE" |
| "Não dá para emitir", "Antes de emitir" e "Impostos: ainda não conferidos" soltos | **"Para emitir"** no topo do trilho (`_nfpParaEmitirHtml`): lista que fica verde item a item (destinatário, peça ou serviço, produto do Omie, impostos), com os botões de resolver de sempre embaixo |
| Trilho fixo mais alto que a tela (o Envio nunca aparecia) | Trilho rola com a página |

Some o "Resumo" (os totais estão no papel). O cartão Impostos fica só depois
da simulação (com PIS, COFINS e o destacado); antes disso o "Para emitir"
diz em que pé está.

### Testado (banco de teste, 26/11/2026)

1440×900 e 375 px. Orçamento: item abre e fecha (clique, Enter, Esc), Enter
no item novo adiciona e devolve o cursor (item de teste removido depois),
salvar sozinho grava no servidor (conferido pela rota da lista) e grava ao
sair da página antes do tempo, enviado → "Registrar resposta → Aprovado"
volta a aprovado com "Preparar a nota" no topo, modo documento sem os
controles de edição. Nota: "Faltam 3 coisas", CNPJ e peça marcados no papel,
"Ver no formato da DANFE" abre o espelho, sem rolagem lateral no celular.
Testes `trilho-os-vinculada` 13/13, `orcamento-vincula-os` 22/22,
`painel-novo` 35/35. **Não exercitado:** a emissão de verdade (Omie sem
sandbox) e o envio por e-mail.
`admin.css?v=397`, `admin.js?v=436`, `admin-nota.js?v=7`,
`admin-orc-doc.js?v=5`, `admin-orc-pecas.js?v=7`.

### Envio só quando tem o que dizer (26/11/2026)

Pergunta do Pedro sobre o bloco Envio do trilho (*"pra q serve esse bloco"*):
no rascunho com e-mail ele só dizia "Pelo botão Enviar ao cliente, no topo".
Agora o bloco (`#avEnvioSec`) some nesse caso e aparece quando tem o que
dizer: depois de enviado (data e "Visível no painel do cliente") e quando
falta o e-mail, explicando o botão apagado. Quem decide é o
`_avAtualizarDestinatario`, que já é chamado ao trocar o prédio ou o e-mail do
avulso. Conferido nos três casos no banco de teste. `admin.js?v=437`.

## O carregamento das páginas de registro (26/11/2026)

Pedido do Pedro: *"a forma q algumas paginas abre qnd n tem coisa carregadas
ainda me incomodam"*. Medido com as respostas atrasadas 2,5 s no navegador:
as listas, o Hoje, a Agenda e o Monitoramento já tinham esboço; as páginas
de registro não.

| Página | Antes | Agora |
|---|---|---|
| Chamado | página em branco, "Carregando…" no meio, sem voltar | voltar, a caixa com o número (CH-…), linha do tempo e as duas colunas em esboço |
| Nota | página em branco, "Carregando a nota…" no canto | voltar, topo com título e linha do tempo, o papel e o trilho em esboço |
| O.S. | "Carregando…" no meio da caixa, "Editar" clicável | número da lista no título, linha do tempo e colunas em esboço, botões do cabeçalho desligados (`#osFicha.is-carregando`) |
| Orçamento | "Carregando…" nos itens e **total em R$ 0,00** até as linhas chegarem | itens em esboço; o total e a linha de baixo em esboço até as linhas chegarem (`_avAtualizarTotalRail`) |
| Condomínio | "Carregando condomínio…" na primeira abertura; "Contrato: carregando…" | voltar, cabeçalho e as três colunas em esboço; o contrato em esboço |

**Uma peça só:** `_esq(largura, altura)`, `_esqTempo(n)` e `_esqBloco(linhas)`
no `admin.js` (bloco "O ESBOÇO DE CARREGAMENTO"), com a barra `.esq` no
`admin.css` (o mesmo brilho `hjBrilho` do Hoje). O contêiner `.esq-cx` só
aparece depois de **150 ms**: carregamento rápido vai direto ao conteúdo, sem
piscar o esboço. Sem animação com `prefers-reduced-motion`.

No banco de teste (remoto) a O.S. leva ~1,5 s e a nota ~2,1 s para
responder: é justamente o intervalo que o esboço cobre. Conferido com e sem o
atraso artificial; o conteúdo substitui o esboço sem pular de lugar.
`admin.css?v=400`, `admin.js?v=439`, `admin-nota.js?v=8`,
`admin-condominio.js?v=19`.

---

## Atendimento: o chamado na língua da fila (27/11/2026)

O Pedro achava que a tela incomodava. O diagnóstico: **eram duas telas
costuradas**. A fila vinha do redesenho de 19/11, e o palco mostrava o painel
da tela Chamados transplantado, com outra língua visual (selos chapados, botão
em toda linha, seções em caixa alta, uma linha do tempo de meia tela). Na
fila, o vermelho estava em todo lugar e não marcava mais nada, e a mesma
contagem aparecia três vezes: frase do topo, chips e linhas. Maquete aprovada
em `/dev/_atendimento-preview.html` (`public/_atendimento-preview.{html,js}`).

### O chamado (`gbAtChDetalhe`, em `public/admin-atendimento.js`)

- `renderChDetalhe` (admin.js) continua desenhando o `#chDetailCol`. **Quando
  o bloco está no palco do Atendimento**, chama `window.gbAtChDetalhe(ch)` no
  lugar do desenho antigo. A tela Chamados e a página `#/chamados/<id>` seguem
  com o de sempre.
- ⚠️ **A lógica é a mesma, só o desenho muda.** O detalhe novo usa os mesmos
  `data-action` (fechar, reabrir, cancelar, vincular técnico/condomínio,
  ver-condo, `data-ch-abrir-pagina`), os mesmos ids de linha que o "Trocar"
  substitui por um seletor (`chTecnicoRow-N`, `chCondoRow-N`), o histórico
  que se redesenha sozinho (`chHistSec-N`, `_chRenderHistoricoCard`), a
  avaliação (`_chRenderAvaliacaoCard`) e as marcas do turno (`data-ch-esc`,
  `_chRenderEscritorio`). Quem mexer em um desses no admin.js mexe nos dois
  desenhos.
- **Cabeçalho:** CH-0000 · canal · aberto há X, e o menu **⋯** (abrir em página
  própria, marcar para o turno, cancelar por último e separado por um fio).
  Título de 22 px; embaixo, prioridade, prédio (abre a ficha) e categoria.
  Só depois a ação principal: Marcar como resolvido, ou Reabrir.
- **Faixa do prazo**, uma só e só quando há o que dizer: sem primeira
  resposta, fora do prazo de solução (com o limite), ninguém com ele,
  resolvido em, cancelado em + motivo. Antes eram dois selos dentro de "Quem
  está com ele".
- **Linha do tempo numa linha** (Aberto · A caminho · Chegou · Resolvido).
- **Marcar para o turno** abre pelo ⋯ um campo no corpo (`.atc-turno-form`). Se
  já existe marca, aparece o bloco de sempre, com "Pedido atendido" ou
  "Retirar".
- **Como chegou:** o chamado com conversa no WhatsApp mostra "Pelo WhatsApp,
  com fulano" e um atalho para a aba da conversa.
- **Coluna lateral** (280 px; abaixo de 1240 px desce para baixo do corpo):
  técnico, condomínio, responsável, quem pediu, primeira resposta e "O prédio
  agora" (reservatórios com barra e bomba). "Trocar" virou link. Chamado
  resolvido sem técnico mostra "— Registrar", não "Atribuir técnico".
- "Mudar a prioridade" estava na maquete e **não entrou**: não existe ação
  para isso hoje.

### A fila

- **A frase de contagem do topo saiu** (repetia os chips).
- **Chips à vista:** Em aberto · Sem técnico · Fora do prazo · P1 (os de alarme
  somem quando vazios). Preventivas, Resolvidos, Cancelados e Todos (e, nas
  conversas, Encerradas e Todas) foram para **Mais ▾** (`NO_MAIS`). Na largura
  da fila são duas linhas, não três.
- **Sem a bolinha de canal em toda linha.** O ícone só aparece, pequeno e ao
  lado do prédio, para WhatsApp, sensor e preventiva. Nas conversas saiu a
  etiqueta "WhatsApp", que era a mesma em todas.
- **Só o P1 é preenchido;** P2 a P4 são contorno. "Fora do prazo" é texto,
  sem negrito. O técnico aparece pelo nome curto ("Carlos T."), não pelas
  iniciais. O tempo tem um formato só ("5 h", "3 d", "120 d").
- O item escolhido ganha um fio à esquerda.

### Histórico com nome (vale para todas as telas)

`_chFmtValor` (admin.js) trocava técnico, condomínio e responsável por `#id`
("Técnico: #1 → #2"). Agora busca o nome em `_tecnicosData`, `_condominios` e
`_usuariosData`; o `#N` fica só para quem não está mais nessas listas.

### Testado (banco de teste, 27/11/2026)

1440×900 e 375×812, sem erro novo no console: chamado aberto fora do prazo,
resolvido, resolvido sem data de fechamento; menu ⋯; campo do turno abrir e
cancelar; "Trocar" técnico abre o seletor e o ✕ volta; Mais → Resolvidos;
`#/chamados` continua com o painel antigo e a volta ao Atendimento hospeda o
bloco de novo; celular com "← Fila" e sem rolagem lateral.

**Segunda rodada, gravando de verdade (chamado 13 do banco de teste,
27/11/2026):** resolver e reabrir; atribuir técnico, trocar e voltar a "sem
técnico"; marcar para o turno pelo ⋯ e retirar; cancelar pelo ⋯ (modal com
motivo) e reabrir. Todas gravaram (conferido no `GET /chamados/13` e no
`/historico`) e a tela redesenhou sozinha. O chamado voltou ao estado de antes
(aberto, sem técnico, sem marca); só `fechado_em` e `cancelado_em` ficaram
preenchidos, porque o servidor não os apaga ao reabrir.

**WhatsApp com conversa simulada só na memória da página** (o banco de teste
não tem conversa nem a integração ligada; `fetch` interceptado, nada foi ao
banco): chamado com telefone ganha as abas, canal "WhatsApp", "Como chegou" e
"Quem pediu"; "Ver a conversa →" abre o chat hospedado com as mensagens; a
volta para a aba Chamado redesenha o detalhe; a fila de Conversas mostra
"Sem resposta · Com a IA · Mais" e abre em `#/atendimento/c<id>`. O chat em si
continua com o desenho antigo (não fazia parte deste redesenho).

Dois defeitos antigos achados nesse teste e corrigidos (valem para o painel
antigo também):
- **Histórico parado até o F5.** O `_chHistCache` só era apagado pelas marcas
  do turno; resolver, reabrir, cancelar e trocar técnico/prédio gravavam no
  `historico_chamados` e a tela seguia mostrando a cópia velha. Agora todas
  apagam a entrada do chamado antes do `carregarTudo`.
- **"Resolvido" feito em chamado reaberto.** Reabrir não apaga o `fechado_em`;
  a linha do tempo lia só a data. A etapa final agora só conta com o status
  fechado/cancelado.

**Não testado:** o perfil operador; uma conversa real do WhatsApp.
`admin.css?v=404`, `admin.js?v=444`, `admin-atendimento.js?v=11`.

## Atendimento: a conversa do WhatsApp no mesmo desenho (27/11/2026)

Continuação do redesenho do chamado: com ele novo ao lado, o chat ainda
era o da tela WhatsApp (botões com emoji, cartões escuros, mensagens
pequenas). Pedido do Pedro: *"faz o chat do whats agr"*.

- **Mesma técnica do chamado.** `_waRenderChat` e `_waRenderInfo` (admin.js)
  continuam desenhando; quando o bloco está no palco, chamam
  `gbAtWaCabecalho(conv)` e `gbAtWaInfo(conv, condo, historico)`
  (admin-atendimento.js). ⚠️ Os listeners moram nos próprios elementos
  (`_waAcaoHandler` em `waChatHead` e `waInfoCol`), então os
  `data-wa-action`/`data-conv-id`/`data-condo-id` são os mesmos, e os ids que o
  admin.js procura também: `waIaSection`, `waIaResult` e o `.wa-info-acoes` em
  volta do "Vincular", que o `_waAbrirSelecaoCondominio` troca pelo seletor.
- **Cabeçalho:** iniciais (sem parênteses e afins), nome, telefone ·
  condomínio, e o estado em palavras: "A IA está atendendo", "Assumida por
  fulano", "Encerrada em…". Uma ação principal (Assumir conversa, Devolver à
  IA ou Reabrir), Encerrar, e apagar num botão só de ícone, em vermelho. As
  ações descem de linha quando o chat está estreito.
- **Mensagens e caixa de escrever:** o markup é o do admin.js; só o CSS muda
  dentro de `.at-wa` (fundo claro, balões brancos e verdes, texto 14 px, hora
  legível, "Enviar" amarelo).
- **Coluna de informações (280 px):** Contato, Condomínio (com endereço), "O
  que fazer" (abrir chamado, telemetria do prédio, ou vincular/abrir sem
  condomínio), "Pedir à IA" (resumir, sugerir resposta) e "Chamados deste
  prédio". Sem emoji; ícones Lucide.
- **Troca de tela com a mesma conversa** (Atendimento ↔ `#/whatsapp`): o chat
  só se redesenhava ao mudar de conversa, então ficaria no desenho da outra
  tela. `redesenharConversa()` redesenha onde ele está, guardando o resultado
  da IA. As classes `atw-*` também têm estilo fora do palco.

Defeitos antigos achados no teste e corrigidos:
- **Caixa de escrever aparecendo em conversa encerrada.** O `_waRenderChat`
  escondia e o `_waSelecionar` mostrava de novo logo depois, com um `flex`
  fixo. Agora respeita o status (vale para a tela WhatsApp também).
- **"Histórico de chamados" de conversa sem condomínio** listava os chamados
  sem prédio de qualquer cliente (`condominio_id === null`). No palco fica
  vazio. (A tela WhatsApp antiga continua com o filtro de antes.)

### Testado (banco de teste, 27/11/2026)

Com uma conversa **simulada só na memória da página** (`fetch` interceptado
e com estado; o banco de teste não tem conversa nem a integração ligada) e o
`confirm` da página respondendo "sim" (assumir, devolver e encerrar pedem
confirmação do navegador, e o navegador automatizado responde "não"):
assumir, devolver à IA, encerrar (cabeçalho, aviso no fim e caixa escondida),
reabrir, sugerir resposta → "Usar essa resposta" → Enviar (mensagem nova no
fim), resumir, abrir e cancelar o seletor de condomínio, Atendimento →
`#/whatsapp` → Atendimento (cada tela no seu desenho), 1440×900 e 375×812 sem
rolagem lateral. **Não testado:** conversa real, vincular de verdade, abrir
chamado a partir da conversa, apagar. ⚠️ Abaixo de 1180 px a coluna de
informações continua escondida (já era assim): vincular e IA só no
computador. `admin.css?v=406`, `admin.js?v=446`, `admin-atendimento.js?v=13`.

## Orçamento: o que estava passando despercebido (27/11/2026)

Pergunta do Pedro com um print do formulário: *"precisa dá uma melhorada no
visual do orçamento, n sei se está com a melhor visibilidade possível"*. A
estrutura de 26/11 ficou; o que mudou é o que a tela não deixava ver. Sem
maquete, a pedido dele ("pode ir direto").

- **A validade avisa** (`_avValidadeKv`, admin.js). Rascunho e enviado
  vencidos mostram a data em vermelho e uma faixa "venceu ontem / venceu há N
  dias"; até 5 dias antes (o prazo do lembrete do job de vencimento), em
  âmbar, "vence em N dias". "renovar" abre as condições já no campo da data
  (`data-av-renovar`). A conta é pela data em texto (`YYYY-MM-DD`), sem
  `new Date()` na validade, que é DATE. Desde 04/12/2026 o salvar sozinho
  redesenha a validade e a linha do tempo (`_avAtualizarResumos`): antes só a
  data trocava, e o "venceu" ficava na tela depois de renovar.
- **O envio leva ao campo.** "Preencha o e-mail do cliente" não dizia onde.
  Avulso: "preencher o e-mail" abre o bloco do cliente no campo
  (`data-av-preencher-email`). Condomínio sem e-mail: "cadastrar o e-mail"
  abre a ficha de cadastro (`data-action="editar-condominio"`). Sem cliente:
  "Escolha o cliente para poder enviar."
- **Peça | Serviço na linha.** O "marcar" amarelo parecia link e obrigava a
  abrir o item. Agora a linha sem marca mostra os dois botões (âmbar de
  pendência), com o mesmo `data-pc-nat` do admin-orc-pecas.js; botão dentro da
  linha fechada não abre o item. A caixa "Marque Peça ou Serviço…" embaixo da
  tabela some quando nada está marcado (os botões já dizem), e com marcação
  parcial vira "Falta marcar N linhas…".
- **A ficha técnica inteira** (`_avItemSubHtml`): linha própria, até 3 linhas,
  sem itálico. Antes, cortada em 70 caracteres no fim da linha do Omie.
- **Menos fios:** os títulos de seção sem sublinhado (fica só o fio entre as
  seções), linhas da tabela mais claras, e o traço solto embaixo de "Editar
  condições" saiu.
- **"Adicionar" com cara de botão** (sem amarelo, que é da ação do topo) e o
  campo de descrição do item novo sem tracejado.
- **Constatação** em 14 px (estava fixada em 12 px no HTML).

### Testado (banco de teste, 27/11/2026)

OR-000056 em 1440×900, 1100×800 e 375×812, sem rolagem lateral. Validade de
ontem, cliente avulso sem e-mail e ficha técnica longa **simulados na memória
da página** (recarregado em seguida; conferido que nada foi gravado): faixa
"venceu ontem", "renovar" abre as condições no campo da data, "preencher o
e-mail" abre o bloco do cliente no campo. "Peça" na linha **gravou de
verdade** (natureza = peça, a linha não abriu, o rodapé passou a DANFE) e foi
desfeito pela mesma rota. **Não testado:** "cadastrar o e-mail" de condomínio
sem e-mail (o do teste tem), o aviso "vence em N dias", o perfil operador.
`admin.css?v=408`, `admin.js?v=447`, `admin-orc-pecas.js?v=9`.

## Orçamento: hierarquia (27/11/2026)

Pedido do Pedro: *"falta hierarquia, ta tudo mt chapado"*. O diagnóstico:
título de seção, rótulo, valor, linha do tempo e histórico tinham o mesmo
corpo (~13px) e o mesmo peso (600–700), e as seções eram separadas pelo mesmo
intervalo que separava título e conteúdo. Nada liderava.

Três níveis, só com corpo, peso, cor e espaço (sem caixa nova, sem cor nova):

1. **Quem e o quê** — número do orçamento em Martian Mono 20px (é código);
   nome do cliente 15px; descrição e total de cada item 14px, com
   quantidade e unitário recuados em `--tinta-2`; total do trilho 34px.
2. **O que acompanha** — títulos de seção 15px; constatação 14,5px;
   "O que o técnico pediu" passou a usar o mesmo título de seção do trilho
   (`.av-rail-h`) em vez do rótulo cinza do total.
3. **O que se consulta** — linha do tempo em 12,5px (só a etapa da vez em
   tinta cheia); Fotos um degrau abaixo dos Itens; Histórico
   (`.av-rail-meta`) com título e valores em cinza.

Ritmo: 28px entre as seções da coluna, 10px do título ao conteúdo; o
cabeçalho da tabela perdeu a faixa cinza.

**O que trava o envio sobe.** Sem e-mail, o "Enviar ao cliente" fica apagado
e o motivo morava cinza no meio do trilho. Agora `_avAtualizarDestinatario`
marca `#avEnvioSec.is-falta`, e o CSS (`order: 1` no trilho) o põe logo abaixo
do total, em âmbar. Com e-mail nada muda.

CSS no bloco "PÁGINA DO ORÇAMENTO: HIERARQUIA" no fim de `admin.css`, tudo
escopado em `#avModal.is-pagina`. `admin.css?v=410`, `admin.js?v=448`.

**O total cabe sempre numa linha.** Em 34px a Martian Mono ocupa ~0,68em por
caractere: "R$ 1.000,00" media 254px num trilho de 255px e quebrava no
espaço. `_avAtualizarTotalRail` grava o número de caracteres em
`--av-total-n`, o trilho é container (`container-type: inline-size`) e a
fonte é `min(34px, 100cqi / (n × 0,7))`, com `nowrap`. Medido: R$ 0,00 em
34px, R$ 12.345,67 em 30px, R$ 1.234.567,89 em 24px, todos sem estourar.
⚠️ Ao medir isso por script, espere um quadro entre trocar o texto e ler o
`getComputedStyle`: lido no mesmo tique, o Chrome devolve o tamanho antigo.
`admin.css?v=411`, `admin.js?v=449`.

## Monitoramento em quadros por prédio (03/12/2026)

O Pedro achou a tela da etapa 2 fraca ("precisa melhorar essa tela"), recusou
a primeira maquete (tabela refinada) e aprovou a segunda: **um quadro de
comando por prédio**. Maquete em `public/_monitoramento-preview.html` (só em
`/dev/`), com três cenários de exemplo.

**O desenho.** Cada quadro desenha os reservatórios como colunas d'água, na
ordem cisterna → outros (poço, reserva) → caixas, e a bomba entre eles, num
cano que sai de baixo e sobe até o topo da caixa (o recalque). Cada aparelho
mede a bomba que enche o próprio reservatório, então a bomba é desenhada antes
de cada caixa. Bomba ligada: a água corre no cano e o ícone gira. Combinação
que não bate (nível baixo com bomba desligada, ou ligada sem o nível subir):
bomba em amarelo, com o texto "e não liga" / "e não enche". As faixas do
backend (45 % e 20 %) ficam desenhadas dentro de cada reservatório.

⚠️ **Cadastro antigo usa `tipo = 'caixa'` até para a cisterna.** O desenho
desempata pelo nome (`/cisterna|inferior/i`). Sem isso a cisterna do DEMO
Aurora aparecia depois das caixas.

⚠️ **Duas ou mais caixas superiores (torres) = ramais, não corrente.** A
primeira versão punha uma bomba antes de cada caixa, enfileiradas, e o
desenho dizia que a Torre A enchia a Torre B (o Pedro pegou no Jardim
Botânico). Desde 03/12 (`sinoticoRamal`): um cano só sai de baixo, as bombas
ficam lado a lado (a da caixa mais longe à esquerda), cada uma sobe para uma
altura própria e o ramal passa **por cima** das caixas mais perto até descer
na sua. A caixa mais perto continua entrando pelo lado, como no prédio de uma
caixa só (que não mudou). O desenho não liga caixa a caixa nem diz de qual
reservatório de baixo sai a água: o sistema não guarda essa ligação. A água
corre só no ramal da bomba ligada (e no tronco, se alguma estiver).

⚠️ **`tipo = 'outro'` (poço, reserva) fica fora da linha potável.** Até 04/12
o "outro" era desenhado entre a cisterna e as caixas, e o tronco saía colado
nele: no Jardim Botânico parecia que o Reservatório do Poço enchia as torres
(o Pedro pegou). O poço ali é de água de chuva/reúso, sem relação com a água
potável. Agora a ordem é inferiores → bombas → superiores, e os "outros" vêm
no fim, depois de um divisor tracejado (`.mn-sep`), sem cano ligando à linha.
Vale para o prédio de uma caixa e para o de torres (`aParte`).

**O prédio que pede atenção** vem primeiro e aberto na largura toda:
- cabeçalho com o selo (que **pisca até alguém cuidar**: alerta assumido ou
  chamado aberto), Abrir chamado / Ver CH-NNNN, Assumir, Histórico e PDF;
- "O que está acontecendo": desde quando (o `criado_em` do alerta), a
  tendência das últimas 6 h e se a bomba ligou desde o alerta (os dois tirados
  da série do gráfico, que agora traz `bomba_ligada`), e uma dica por regra;
- os alertas abertos com Resolver e comentários, e os já resolvidos;
- o gráfico (24 h / 7 dias / 30 dias, 7 dias por padrão) com "baixo" e
  "crítico" escritos, desenhado na largura real da coluna.

Prédio com 3 ou mais reservatórios: o desenho ganha a linha inteira e o caso
e o gráfico vão para baixo. Os normais ficam em quadros compactos, que abrem
no clique.

**Assumir** (`PATCH /alertas/:id/assumir`, migration 119) é o "reconhecer" dos
sistemas de supervisão: grava quem está cuidando para duas pessoas não
investigarem a mesma coisa. Não fecha o alerta.

⚠️ **O polling (7 s) repinta por quadro, comparando o HTML com o da última
pintura.** E o gráfico anda de minuto em minuto: com `Date.now()` cru a janela
mudava a cada 7 s e todo quadro aberto era repintado sem dado novo (medido com
MutationObserver: de 44 mutações em 16 s para uma por minuto).

O que continuou: `gbMonEscolher(id)` (Ctrl+K e Hoje), o endereço
`#/monitoramento/<id>` (abre o quadro com aquele reservatório no gráfico), o
mapa com os técnicos (clicar no pino abre o quadro), o filtro por condomínio, a
busca e o botão de novo reservatório. Saiu o chip "Nível baixo ou crítico"
(coberto por "Pedem atenção").

⚠️ **O mapa mostra a carteira inteira, não só quem tem sensor.** Até 03/12 o
modo Mapa desenhava só os prédios com telemetria, e em produção isso é **um**
prédio (o Jardim Botânico de demonstração) entre 124 condomínios, todos com
`lat`/`lng`: o Pedro abriu o mapa e "não aparece nenhum condomínio". Agora o
condomínio sem reservatório ativo entra como pino branco pequeno (sem cor de
estado, porque não há nível para julgar; borda amarela se tem chamado aberto),
atrás dos pinos de telemetria; o clique abre a ficha do prédio. Some nos
filtros "Pedem atenção" e "Sem sinal" (que são de telemetria) e respeita a
busca e o filtro de condomínio. Com mais de 3 pinos o enquadramento é zoom 11
no centro mediano (`_mcCentroMediano`, o mesmo do mapa antigo), para um
condomínio isolado não afastar o mapa.

**Testado (banco de teste, 03/12/2026):** `PATCH /alertas/:id/assumir` → 200
com `assumido_por_nome`, id inexistente → 404, `/alertas-abertos` com os campos
novos, `/admin/historico` com `bomba_ligada`; tela no painel novo (porta 3012,
`PAINEL_NOVO`) com o DEMO Aurora (4 reservatórios sem sinal, chamado aberto) e
o Jardim Botânico (bomba ligada), abrir/recolher quadro, desktop e 375 px sem
estouro horizontal, **Assumir pela tela** (os 3 alertas restantes do DEMO
assumidos, o botão some e o nome aparece) e o **modo Mapa**. **Não testado:**
Resolver pela tela (a rota é a mesma de antes, sem mudança).

## Filtros das listas (07/12/2026)

Pedido do Pedro: *"a gente precisa melhorar os filtros das telas"*, em todas.
O molde só tinha **um chip ligado por vez + busca de texto**: não dava para
combinar (aprovados do prédio X neste mês), não havia período em lugar
nenhum, condomínio e técnico só entravam digitando, Orçamentos e Preventivas
tinham 9 chips quebrando linha. Maquete aprovada em
`/dev/_filtros-preview.html` (`public/_filtros-preview.*`).

### A peça nova: `public/admin-filtros.js` (`GBFiltros`)

- **Botão Filtros** ao lado da busca, com o número de filtros ligados. Abre um
  painel (no `body`, posicionado embaixo do botão; no celular, folha que sobe
  de baixo) com os campos da tela:
  - `lista`: caixinhas com contador; acima de 8 opções (ou `busca: true`),
    campo para procurar; até 6 viram pílulas. Os marcados vêm primeiro.
  - `periodo`: este mês, mês passado, 30 dias, 90 dias ou datas escolhidas.
  - `faixa`: de/até (valor em R$).
- **Aplica na hora** em que marca; o **"Ver N"** do rodapé só fecha o painel.
  O painel é atualizado no lugar (não perde foco nem rolagem).
- **Etiquetas** embaixo da barra, **uma por valor** (dois condomínios = duas
  etiquetas, tira um de cada vez), com **"Limpar tudo"**.
- Tudo combina: chip + filtros + busca. **Os contadores dos chips contam o que
  os filtros e a busca deixam** (antes: o conjunto inteiro, sem a busca).

### Abre sempre em "Todos", e o menu zera

⚠️ Decisão do Pedro, 07/12: *"me incomoda já abrir com um filtro
selecionado, tipo já abrir em pede ação e não em todos"*.

- Em toda lista o **"Todos" é o primeiro chip** e a visão de abertura.
- A visão **não é mais guardada** em `localStorage` (`lista:<id>` agora só
  guarda o tamanho da página; a ordem pela coluna continua em `ordem:<id>`).
- Visão, busca e filtros valem **durante a visita**: abrir um item e voltar
  mantém. **Clicar no menu** (lateral, subabas, barra do celular) zera todas
  as telas, na fase de captura do clique, antes da troca
  (`GBFiltros.aoEntrarPeloMenu`). Atalho que leva a uma visão (card do Hoje,
  "Ver o erro" do Financeiro) não é menu e continua funcionando. F5 também
  abre limpo.
- **Até 4 chips à vista**; o resto mora no **"Mais ▾"** (escolhido um de lá,
  o "Mais" mostra o nome dele). O menu do "Mais" fica no DOM, escondido, para
  o `aplicarVisaoPendente` do Financeiro achar o chip.

### Campos por tela

| Tela | Filtros |
|---|---|
| Ordens de serviço | Condomínio · Técnico · Aberta em |
| Orçamentos | Condomínio · Técnico · Criado em · Valor |
| Manutenção preventiva | Condomínio · Responsável · Zona · Bairro |
| Condomínios | Bairro · Cidade |
| Equipamentos | Condomínio · Lote |
| Colaboradores | Função |
| Financeiro › Notas | Prédio · Origem · Emitida em · Valor |
| Financeiro › Faturar (aprovados) | Prédio · Aprovado em · Valor |
| Financeiro › A receber | Cliente · Origem · Banco · Vencimento · Valor |
| Financeiro › Avisos de cobrança | Cliente · Aviso · Valor |
| Financeiro › Guias | Tipo · Fornecedor · Vencimento · Valor |
| Contratos no Omie | Prédio · Valor por mês |
| Atendimento › Chamados | Condomínio · Técnico · Prioridade · Origem · Aberto em |
| Atendimento › Conversas | Condomínio · Assumida por · Última mensagem |

No **Atendimento**, chamados também abrem em "Todos" (saiu do "Mais"). Para o
resolvido de meses atrás não subir como "o que espera há mais tempo", o
"Todos" põe os em aberto primeiro (regra da fila) e os fechados embaixo, do
mais recente.

**Testado (banco de teste, 07/12/2026, porta 3012 com `PAINEL_NOVO`):**
Orçamentos com condomínio + período (etiquetas, "Ver 3", chips recontando),
"Mais" → Rascunhos, sair pela Agenda e voltar pelo menu (abre em "Todos 13"
sem etiqueta), abrir um orçamento e voltar pelo botão "Orçamentos" (filtro
mantido); O.S., Preventivas, Condomínios, Equipamentos, Colaboradores,
Financeiro (Notas, A receber, Guias), Contratos e Atendimento (chamados com
P1, conversas) abrindo em "Todos" com os campos certos; celular 375 px
(painel como folha, "Mais" acima da barra de baixo). Console sem erro.
**Não testado:** Avisos de cobrança e Faturar › aprovados com dados (sem
registro no banco de teste).

## O mapa vira a visão da carteira, em Condomínios (10/12/2026)

O Pedro não gostava de nada do mapa do Monitoramento (UX, visual, velocidade).
A pergunta que ele quer que o mapa responda é **"como está a minha carteira"**,
não "para onde mando o técnico". Isso muda a arquitetura de 19/11, em que o
mapa morava dentro do Monitoramento:

- **Condomínios** ganhou **"Lista | Mapa"** no cabeçalho (`admin-condo-mapa.js`).
  O modo fica guardado no navegador (`gb_cli_modo`).
- **Monitoramento** ficou só com os quadros de água. No lugar de
  "Quadros | Mapa", tem um botão **Ver no mapa** que leva para Condomínios.
- `showSection("mapa")` (o link "Mapa" da Hoje e a antiga tela Mapa) abre
  Condomínios no modo Mapa. No menu, "mapa" acende Condomínios.

**O que o pino conta.** É o cliente inteiro, sem regra nova: a fila da Hoje
(`_icFila`) agrupada por condomínio, mais a preventiva atrasada na régua da
lista (`GBCondo.prev`). Vermelho é urgente, amarelo é atenção, marinho é em
dia e branco é sem contrato. O número no canto diz quantas pendências o prédio
tem. O pino é a "gota" com o prédio dentro, escolhida pelo Pedro entre três
opções da maquete (`/dev/_carteira-mapa-preview.html`).

**A tela.** A lista fica à esquerda (pedem ação, em dia, sem endereço) e o mapa
à direita. Lista e mapa andam juntos: o hover acende o mesmo prédio nos dois.
O clique abre uma ficha resumida ao lado do mapa, que não é modal. Nela vêm as
pendências, com os mesmos botões de ação da Hoje (`data-ic-*`), mais contrato,
preventiva, chamados abertos e água; a página do prédio fica a um clique. Os
técnicos (GPS) são uma camada ligada por padrão. Um prédio que pede ação e não
tem endereço continua no grupo "Pedem ação", com a marca "sem endereço".

**O fundo do mapa é vetorial** (MapLibre + OpenFreeMap). O detalhe e a
reserva no Esri estão em [Mapa, geocoding e tiles](mapa-geocoding.md#mapa-da-carteira-vetorial-10122026).

**Testado (banco de teste, 10/12/2026, porta 3001 com `PAINEL_NOVO`):**
- Abrir em modo Mapa: 7 pinos, 14 prédios na lista, 6 pedem ação.
- Clique na lista: o mapa voa até o prédio e a ficha abre ao lado.
- Na ficha, "Enviar ao cliente" abre a O.S. (`#/os/402`).
- Lista ↔ Mapa, com o seletor nos dois modos.
- Monitoramento sem o modo Mapa; "Ver no mapa" e o link "Mapa" da Hoje caem
  em Condomínios → Mapa.
- Console sem erro.

**Testado depois (10/12/2026):**
- **Queda para o Esri:** com os pedidos ao OpenFreeMap bloqueados no
  navegador, o Leaflet/Esri monta sozinho, com os mesmos 7 pinos e a ficha.
  O console registra um aviso "[mapa] fundo vetorial falhou". O controle de
  zoom do Leaflet era escuro (estilo global) e ficou claro só dentro de
  `.cm-mapa`.
- **Operador:** não se aplica. Quem tem o papel `operador` é mandado para
  `/operador/painel` (o Turno, com o mapa próprio, intocado) e nunca abre
  esta tela. Mesmo assim, o código esconde "Novo condomínio" e não busca os
  planos para esse perfil.
- **Celular (375 px):** o mapa fica em cima, a lista embaixo e a ficha por
  cima do mapa, sem rolagem lateral. Tocar num prédio da lista **sobe a tela
  até o mapa**, onde a ficha abre; antes, ela abria fora da vista.

**Não testado:** o tempo-limite de 12 s (rede presa sem erro), que usa o
mesmo caminho da queda.

## Hoje com mapa, linha do dia e semana (10/12/2026)

Pedido do Pedro: "melhorar a tela Hoje, mostrando calendário, mapa e outras
informações importantes". Maquete `/dev/_hoje-preview.html` (opções Semana e
Mês; ele escolheu **Semana**).

**O dia em três faixas** (renderInicio em `admin-carteira.js`):

| Faixa | O que tem | De onde vem |
|---|---|---|
| 1 | **O dia no mapa** ao lado de **Precisa de você** (a fila tem a altura do mapa e rola por dentro) | Mapa: `admin-hoje.js`; fila: `_icFila`, como antes |
| 2 | **Equipe hoje** como linha do tempo, um trilho por técnico das 7h às 19h (cresce se houver visita fora), com a linha do agora e, embaixo, "Sem hora ou sem técnico" | `_hjDiaHtml` |
| 3 | **Próximos dias**: sete colunas, de hoje a +6, com a agenda de cada dia | `_hjSemanaHtml` |
| — | **Aconteceu há pouco**, na largura toda | `_icAtividadeHtml`, como antes |

A água da carteira foi para o cabeçalho, compacta (frase + barra).

**O mapa.** Mesmo fundo (MapLibre + OpenFreeMap) e mesmo pino Gota de
Condomínios, exportados por `admin-condo-mapa.js` em `window.GBMapaBase`
(`carregarMapLibre`, `estiloNosso`, `gota`). A gota ganhou a cor `cz` (cinza)
para o que é "para resolver". Camadas, lembradas em `localStorage`
(`gb_hj_camadas`): **Pede ação** (prédio da fila, cor da linha mais grave e o
número de pendências), **Visitas de hoje** (o horário da próxima visita
embaixo do pino), **Técnicos** (`_tecLocs`, com o anel na cor do estado) e
**Carteira toda** (o resto, em ponto pequeno). Clicar no pino abre um balão
com as linhas da fila daquele prédio (com o mesmo botão de ação) e as visitas
de hoje.

**O mapa da Hoje é o mapa de Condomínios (10/12/2026, depois do deploy).**
A primeira versão tinha regra própria (gota grande para "pede ação", gota
pequena para visita, ponto para o resto, camadas "Pede ação", "Visitas de
hoje", "Para resolver" e "Carteira toda"). Na carteira real ficou confuso, e
o Pedro pediu o mapa "exatamente igual" ao de Condomínios. Agora a Hoje
desenha com as peças que `admin-condo-mapa.js` expõe em `GBMapaBase`
(`dados`, `pinoHtml`, `tecHtml`, `legendaHtml`, `rotulos`, `miolo`): todo
condomínio ativo com endereço aparece, com o mesmo estado (urgente, atenção,
em dia, sem contrato), o mesmo pino, a mesma legenda e o mesmo enquadramento.
Ficam só os botões **Técnicos** e **Carteira toda**, como lá. O balão do
prédio e a rota do técnico continuam sendo da Hoje.

**Tudo anda junto.** Item com prédio (linha da fila, bloco do trilho, item da
semana) leva `data-hj-c`: passar o mouse acende o pino. Passar o mouse num
técnico desenha o caminho do dia dele: o que já fez em tracejado claro até
onde ele está, o que falta em tracejado escuro, e o resto do mapa apaga.

**O trilho.** A visita é do técnico pelo mesmo critério da antiga Equipe hoje
(técnico do chamado ou responsável = `tecnicos.usuario_id`). O bloco mostra
hora, prédio e título; feita (tracejada, com o certo), agora (azul), urgente
(P1, vermelho). Clique abre o chamado, ou a agenda se não houver chamado.
Refino do mesmo dia, pedido do Pedro: o trilho vai das **8h às 18h** (cresce
só se houver visita fora), para cada hora ter mais largura; a **linha do
agora passa por trás dos blocos** (fina, com um ponto no topo) e o que já
passou do dia fica levemente apagado; bloco estreito mostra só hora e prédio
(o título fica na dica, por container query); quem tem visita vem primeiro e
quem está livre e sem nada fica embaixo, num trilho mais baixo; "o dia todo"
virou uma etiqueta em vez da palavra "dia" em fonte de número.

**A semana.** `_icGarantirDados` pede `GET /agenda?de=hoje&ate=hoje+6` (antes
era só hoje) e guarda em `_icAgendaSemana`; `_icAgendaHoje` é o recorte do dia.
Contrato que termina e P1 aparecem em âmbar; o que está feito aparece riscado.
Mais de seis itens no dia viram "e mais N".

⚠️ **O mapa não é refeito a cada desenho.** O polling (7 s) troca o innerHTML
da tela quando o dado muda; o mapa mora num elemento próprio
(`_hjMapaCx`) que `_hjMapaDepois` recoloca no `.hj-mapa-slot`, e os pinos só
são refeitos quando a assinatura do que mostram mudou.

⚠️ **O `maplibre-gl.css` põe `position: relative` no contêiner do mapa.** Sem
`.hj-mapa.maplibregl-map { position: absolute }` o mapa fica com altura 0
dentro da caixa absoluta e aparece em branco, sem erro nenhum.

**Se o mapa não carregar** (12 s), o quadro diz isso com "Tentar de novo" e o
resto da tela continua; ao contrário de Condomínios, a Hoje **não** cai no
Esri.

**Testado** no banco de teste (3012, `PAINEL_NOVO=*`) a 1600×1000 e 375×812,
sem erro no console. Agenda do dia e GPS estavam vazios no teste: o trilho,
a rota e a semana foram conferidos com itens injetados só no navegador.
