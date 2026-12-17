---
tags:
  - projeto
  - contexto/em-andamento
aliases:
  - Trabalho em Andamento
---
# Trabalho em Andamento

> Branch atual: **`main`**, limpa. `feature/admin-chapa` (11 commits) e a tela
> de orçamento do cliente já foram mergeadas — a produção
> (`telemetria.generalbombas.com`) está servindo as duas.
> Última sessão registrada: **2026-09-11**.
> Roadmap completo em [`roadmap.md`](roadmap.md); decisões em [`decisions.md`](decisions.md).

> ✅ **Monitoramento em quadros por prédio (03/12/2026) — no ar.**
> Migration **119** ✅ teste, ✅ **produção (03/12/2026, pelo console do Railway)**.
> `admin-monitoramento.js` (reescrito), `admin.css` (bloco `.mn-*`), `admin.html`,
> `alertas.routes.js` (assumir), `admin.routes.js` (`bomba_ligada` no histórico).
> Testado no painel local (rotas, Assumir pela tela, Mapa, 375 px). Commit e push
> em 03/12/2026. ⚠️ O `DATABASE_URL` de prod do `.env` local recusa a senha
> (`password authentication failed`) — atualizar a partir das Variables do
> serviço Postgres no Railway antes do próximo `migrate.js --prod`. Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md#monitoramento-em-quadros-por-prédio-03122026).

> ✅ **Nota é nota: a nota fiscal em tabela própria — no ar em 09/12/2026 (`8108da6`).**
> Migrations **120** e **121** ✅ teste e ✅ produção (09/12, pelo console SQL do
> serviço Postgres no Railway: 120 → deploy → 121). Falta conferir na tela:
> Aprovados do técnico sem NT-…, Rascunhos com NT-000354/355. Backend (`nota-fiscal.service/routes`, `admin`,
> `cliente`, `relatorios`, `financeiro`, `omie-receber`, `cobranca-avisos`,
> `orcamento-vencimento`, `linha-produto.service.js` novo) e os fronts de nota,
> Financeiro, ficha, carteira, busca e cobrança. Testes de nota/cobrança
> ajustados; painel local conferido. Ver
> [nota-fiscal.md](../docs/modulos/nota-fiscal.md#nota-é-nota-tabela-própria-07122026-migrations-120-e-121).
> (A "nota sem orçamento em uma página" de 02/12 já está no ar: 6e78609.)

> 🟡 **Nota sem orçamento em uma página só (17/12/2026) — local, sem commit.**
> Sem migration. `nota-fiscal.service/routes.js`, `admin-nota.js?v=17`,
> `admin-nota-nova.js?v=5`, `admin.css?v=469`. Teste
> `scripts/testes/nota-pagina-unica.test.js` 22/22. Maquete
> `public/_nota-unica-preview.*`. Ver
> [nota-fiscal.md](../docs/modulos/nota-fiscal.md#uma-página-só-com-código-impostos-e-prévia-17122026).

> 🟢 **Orçamentos solicitados na tela do operador (30/11/2026) — no ar (acbd3c0).**
> Migration **116** ✅ teste e ✅ produção (30/11, antes do push; colunas conferidas). `operador.routes.js`, `admin.routes.js`,
> `operador-orcamentos.js/.html`, `operador.js/.css`, `admin-orc-lista.js`, `admin.js/.css`.
> Teste `scripts/testes/orcamentos-solicitados.test.js` 21/21. Ver
> [painel-operador.md](../docs/modulos/painel-operador.md#solicitados-a-segunda-aba-de-orçamentos-30112026-migration-116).

> 🟢 **Devolver a O.S. ao técnico para corrigir (30/11/2026) — na main e no ar.**
> Migration **115** ✅ teste e produção (30/11, antes do push). `ordens-servico.routes.js`,
> `chamados.routes.js`, `admin.js`, `legado/admin.js`, `legado/admin.css`, `app.js`, `app.css`.
> Testado no banco de teste. Falta: APK novo (até lá, `/app/` na web). Ver
> [ordens-servico.md](../docs/modulos/ordens-servico.md#devolver-ao-técnico-para-corrigir-migration-115).

> 🟢 **Lote: ocultar e encerrar no Omie (30/11/2026) — na main e no ar.**
> Migration **112** ✅ em teste e produção (30/11, antes do push). "Ocultar" (só no
> sistema), "Encerrar no Omie" (`AlterarContrato`, `cCodSit 99`; nunca chamado
> de verdade até 02/12) e o aviso de nota em dobro desmarcado. Joaquim Floriano volta a
> ser cobrado direto pelo 2024/00099: RPS 2026/00020 encerrado em 02/12 pelo
> botão (1ª chamada real, Omie conferido). Ver
> [omie-integracao.md](../docs/modulos/omie-integracao.md#2c-resolver-sem-abrir-o-omie-ocultar-e-encerrar--no-código-30112026-migration-112).

> 🟢 **Financeiro pelo caminho do dinheiro (30/11/2026) — na main e no ar**
> (`f3aef97`). Cinco abas (Visão geral · Faturar · Notas · A receber · A pagar) e
> o mês; o lote dos contratos virou página; notas de contrato na lista; a
> vencer no A receber. Sem migration. `admin-financeiro.js`,
> `admin-faturamento-lote.js`, `admin-cobranca.js`, `admin-guias.js`,
> `admin.css`, `admin.html`, `financeiro.service.js`, `omie-receber.service.js`,
> `cobranca.routes.js`. Testado no banco de teste. Falta: ver com títulos reais. Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md#financeiro-pelo-caminho-do-dinheiro-30112026).

> 🟢 **Agenda: concluir, "só esta" e a agenda do turno (27/11/2026) — na
> main e no ar** (`a7e2fbe`). Migration **111 ✅ em produção** (27/11, conferida). `agenda.routes.js`, `operador.routes.js`, `app.js`,
> `admin-agenda.js`, `admin-despacho.js`, `admin.css`, `operador-agenda.*`,
> `operador.css`, `operador.js` e as páginas do operador. Teste 49/49 e tela
> (admin e operador, computador e celular) no banco de teste. Falta: olhar com
> agenda real depois do deploy. Maquete em `/dev/_agenda-preview.html`. Ver
> [agenda.md](../docs/modulos/agenda.md#concluir-e-mexer-numa-vez-só-27112026-migration-111).

> 🟢 **Hoje do admin revisado (27/11/2026) — na main e no ar** (`e146220`).
> `admin-carteira.js`, `admin.css`, `admin.html` (barra de baixo do celular).
> Sem migration. Só vale para os logins da `PAINEL_NOVO`. Não testado com
> agenda real nem contrato a vencer (o banco de teste não tem). Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md#a-tela-hoje).

> 🟢 **Chat do WhatsApp no Atendimento (27/11/2026) — no ar** (`0e92b15`).
> Cabeçalho e informações no desenho do chamado; mensagens restilizadas.
> Testado com conversa simulada. Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md).

> 🟢 **Atendimento redesenhado (27/11/2026) — no ar** (`80eb5cb`).
> O chamado no palco ganhou desenho próprio, na língua da fila; fila mais
> calma; histórico com nomes. `admin-atendimento.js`, `admin.js`, `admin.css`,
> `admin.html`. Sem migration. Testado no banco de teste, gravando (resolver,
> reabrir, cancelar, trocar técnico, turno) e com WhatsApp simulado; falta o
> perfil operador. Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md).

> 🎯 **Foco: Meta Tech Provider (desde 24/11/2026).** Base na Meta pronta
> (número +55 na WABA General Bombas, usuário do sistema, webhook assinado).
> Próximo: configuração do Login do Facebook para Empresas e vídeo 2; em
> paralelo, o código de vários clientes (cadastro incorporado, token cifrado
> por cliente, webhook por `phone_number_id`). ⏳ Meta analisando WABA e
> empresa; falta cartão. **25/11: o número da equipe entra em coexistência**
> (continua no WhatsApp Business do celular, IA pela API) — nunca pela
> Etapa 2; integração de Tech Provider independente já iniciada. **Código
> da Fase 3 feito em 25/11** na branch `feature/whatsapp-coexistencia`
> (migration 108 em teste e **em produção desde 26/11**, 33/33; `WHATSAPP_APP_ID` e `WHATSAPP_TOKENS_CHAVE` no Railway desde 26/11); falta a tela do cadastro e o deploy. **O merge já não derruba o webhook.**
> **26/11:** conta de desenvolvedor destravada; `history`,
> `smb_app_state_sync` e `smb_message_echoes` assinados no webhook do app.
> Falta a configuração do cadastro incorporado (`config_id`), que espera a
> verificação da empresa. **Vídeo 2 gravado e no rascunho da Análise do app**
> (modelo `alerta_sensor_sem_comunicacao` **Ativo desde 27/11**); chamada de
> teste do `whatsapp_business_management` feita em 26/11; falta o vídeo 1, que
> espera o número sair de Pendente — **não** o cartão (no Petzu a aprovação
> saiu sem ele). **27/11:** número, WABA e verificação da empresa seguem em
> análise; Análise do app segue Não enviada. No formulário só falta o vídeo 1
> e o aceite do `whatsapp_business_messaging` (textos colados em 27/11).
> Plano em fases no
> [roadmap](roadmap.md);
> detalhes em [meta-tech-provider.md](../docs/modulos/meta-tech-provider.md).

> 🟢 **Contrato do Omie ligado à preventiva — no ar (27/11/2026).**
> Avisos no lote (nota em dobro, sem preventiva), lista do mês em CSV e o que
> a visita cobre. Testes 28/28 e 15/15. 109 e 110 em produção; escopo gravado
> em 72 preventivas; 3 preventivas de contrato encerrado desativadas; Bem
> Moema e Maison acertados. Regra: um prédio, uma preventiva (Air Club e Atua
> ficam com uma só; For You, Nex One Vila Nova e Edge juntados). ⏳ **Falta:**
> no Omie, encerrar o 2024/00099 (Bradesco JF) antes do lote de
> dezembro (é o único aviso do lote hoje). Ver
> [omie-integracao.md](../docs/modulos/omie-integracao.md).

> 🟠 **Bot sem silêncio + aviso fora das 24h + telas antigas — no ar em
> 24/11/2026.** Testes: falhas 12/12, confirmação 41/41, alertas
> 17/17 (consertado), extravasamento 28/28. ⏳ **Falta:** cadastrar
> o modelo do aviso de sensor na Meta e pôr `WHATSAPP_TEMPLATE_SENSOR` no
> Railway (sem ele o aviso fora das 24h não sai). Ver
> [whatsapp-ia.md](../docs/modulos/whatsapp-ia.md).

> 🟠 **Bot do WhatsApp: 3 defeitos — no ar em 24/11/2026.**
> "Sim" sozinho era descartado, "não, pode deixar" abria o chamado, o contexto
> do condomínio nunca chegava à IA (e o histórico eram as 20 primeiras
> mensagens). Teste 41/41. ⏳ Próximos, trazidos do
> Petzu: juntar mensagens seguidas, tempo-limite + modelo de reserva, template
> fora das 24h no aviso de sensor mudo; depois segunda tentativa, áudio,
> aviso ao responsável na escalação e rastro. Ver
> [whatsapp-ia.md](../docs/modulos/whatsapp-ia.md).
> **03/12/2026:** mais 6 defeitos corrigidos (despedida da escalação
> descartada, conversa nova depois de escalar, reenvio da Meta respondido em
> dobro, devolver à IA que não devolvia, resumir com as 40 primeiras, export
> com 400). Teste 19/19, **no ar em 03/12** (`c05ebb1`).
> **03/12/2026, 2ª rodada (migration 118 em produção, no ar):** dado de prédio só com
> vínculo confirmado pela equipe (IA anota "disse ser do X", central confirma;
> número da ficha do condomínio entra confirmado sozinho);
> envio conferido com status da Meta no chat; fila por conversa e mensagens
> seguidas juntas; escalação avisa por e-mail e não fecha em 8 h; áudio/foto
> respondidos. Testes 35/35 + os anteriores. ✅ 118 em produção (03/12);
> `WHATSAPP_ESCALACAO_EMAIL` opcional (padrão manutencao@). Fica de
> fora: responder por modelo fora das 24h (precisa de modelo aprovado).

> 🟠 **Telemetria na tela — no ar em 24/11/2026.** Gráfico
> do Monitoramento (lia `j[device]` em vez de `j.series[device]`), situação
> pelo alerta aberto no admin e no cliente, extravasamento visível, faixas em
> `src/config.js`. Conferido no banco de teste. Parte 2 (24/11, mesmo dia):
> "último sinal" pelo `last_seen`, período máximo do cliente = retenção (60
> dias), eixo de tempo no gráfico do cliente, tipo com nome. ⏳ O nível
> mostrado ainda pode estar até 4 pontos atrás (custo do write-threshold). Ver
> [telemetria.md](../docs/modulos/telemetria.md#faixas-e-situação-na-tela-24112026).

> 🟠 **Extravasamento pelo nível (etapa 1) — no ar em 24/11/2026.** Alerta `extravasamento` + chamado `[AUTO]` de `vazamento`, regra em
> `extravasor.service.js`. ✅ Migration **106** em teste e em produção (antes do push); teste
> `extravasamento.test.js` 28/28; campo conferido no modal do admin novo.
> ⏳ **Falta:** o técnico
> medir e cadastrar a altura do ladrão em cada reservatório (sem ela a
> detecção fica desligada). Etapa 2 (sensor no ladrão) no roadmap. Ver
> [telemetria.md](../docs/modulos/telemetria.md#extravasamento).

> 🟢 **Orçamento: documento, desconto e fotos — no ar em 24/11/2026
> (`8cf1165`).** Itens 6, 7 e 8 da comparação com os sistemas profissionais.
> Migration **105** aplicada em teste. Conferido no banco de teste (rota do
> desconto, gatilho, foto, PDF, painel do cliente, celular); testes existentes
> passam. ✅ 105 em produção (conferida no `information_schema` em 24/11/2026, antes do push). Ficaram
> de fora os itens 1 a 5 (nova aprovação ao editar o aprovado, situação por
> ação, link sem login, "cliente visualizou", opções conserto × troca). Ver
> [orcamento-documento.md](../docs/modulos/orcamento-documento.md).

> 🟠 **A nota virou página própria — no ar em 23/11/2026.**
> `#/orcamentos/<id>/nota` (opção B da maquete `/dev/_nota-preview.html`),
> no lugar do modal (que tinha ido ao ar em `270de06` como conferência):
> rascunho salvo sozinho, impostos pelo `SimularImpostos` do Omie (DANFE),
> espelho da nota, histórico, boletos. Migration **104** em teste e em produção.
> Conferido no banco de teste (porta 3001, `PAINEL_NOVO`), desktop e celular;
> a rota de emitir não foi exercitada (Omie sem sandbox). ⏳ **Falta:** ver na
> primeira nota real. Ver a
> seção "A página da nota" em [nota-fiscal.md](../docs/modulos/nota-fiscal.md).

> 🟠 **Orçamento que vence — no ar em 23/11/2026.** O
> enviado vencido sem resposta é arquivado pelo job `orcamento-vencimento`
> (sai da fila, visão "Arquivados"; validade nova desarquiva), lembrete por
> e-mail 5 dias antes para `enviado_para`, e apagar depois de
> `orcamento.apagar_dias` com cópia na lixeira. Teste 44/44; tela conferida no
> banco de teste. Apagar: 90 dias depois de arquivar (decisão do Pedro). ✅ Migration
> 103 em produção e os 111 vencidos arquivados em 23/11; commit e push na
> main em 23/11. ⏳ **Falta:** `ORCAMENTO_LEMBRETE_EMAIL=1` no Railway (sem ela
> o lembrete não sai). Ver
> [orcamentos-vencimento.md](../docs/modulos/orcamentos-vencimento.md).

> 🟠 **E-mail da nota pelo Omie + avisos de cobrança — no código em 23/11/2026,
> commitado.** A nota do sistema passa a mandar o bloco de e-mail ao Omie (os
> destinatários da última nota do cliente lá, conferidos no modal) e o
> Financeiro ganhou "Avisos" (lembrete, vence hoje, 1ª e 2ª cobrança por
> e-mail, com o boleto). Teste 40/40. ✅ Migration 102 em produção (23/11).
> Commit `f5ba9b4`, sem push. ⏳ **Falta:** `COBRANCA_EMAIL=1` no Railway; a primeira nota real
> conferindo que o e-mail do Omie chegou; os primeiros avisos aprovados à mão;
> o campo do modal da nota não foi visto na tela. Ver
> [cobranca-avisos.md](../docs/modulos/cobranca-avisos.md).

> 🟡 **Pagamento da guia — 30/11/2026.** "Registrar pagamento" dá a baixa
> no Omie (`LancarPagamento`), "Desfazer" cancela. Teste 79/79, tela vista no
> banco de teste com o Omie simulado. Migration 114 ✅ em produção
> (30/11, antes do push). ⏳ **Conferir no Omie a primeira baixa com juros** (vai valor do
> documento + juros; a doc não deixa 100% claro). Ver
> [o pagamento](../docs/modulos/guias-tributos.md#o-pagamento-30112026).
>
> 🟠 **Guias de tributos → contas a pagar do Omie — no código em 23/11/2026,
> commitado.** Financeiro → "Guias": o PDF do Onvio é lido, conferido e
> lançado no Omie. Teste 46/46 e tela conferida no banco de teste. Commit
> `46043d6`; ✅ migration 100 em produção (23/11). ⏳ **Falta:**
> `OMIE_EMISSAO=1` no Railway; a
> primeira guia real com o Omie aberto ao lado (`IncluirContaPagar` e
> `IncluirAnexo` nunca foram chamados de verdade); o Pedro decidir o
> fornecedor do DAS/FGTS (o Omie tem Receita e Prefeitura misturados).
> Ver [guias-tributos.md](../docs/modulos/guias-tributos.md).
>
> 🟡 **Regra pelo emissor (qualquer conta a pagar) — commitada em 24/11/2026,
> sem push.** Teste 64/64, os 5 PDFs reais conferidos, tela vista no banco de
> teste. ✅ Migration 107 em produção (24/11). ⏳ **Falta:** o push. A
> Enel não acha o fornecedor sozinha (o CNPJ mascarado bate com 2 cadastros):
> na primeira conta, escolher e marcar "usar sempre".

> 🟢 **Cobrança dos atrasados (Omie, fase 3) — na main e em produção em
> 23/11/2026.** Aba "Em atraso" no Financeiro, só com os títulos das notas
> emitidas pelo sistema. ✅ Migration 099 em produção antes do push. Falta:
> conferir a primeira cópia real (a sincronização roda 3 min depois do boot),
> atrasados no Hoje e na página do prédio, segunda via por e-mail. Ver
> [omie-integracao.md](../docs/modulos/omie-integracao.md#3-contas-a-receber-quem-pagou-quem-atrasou).

> 🟠 **Redesenho ESTRUTURAL do admin — onde paramos (19/11/2026).** Branch
> `feature/admin-condominio`, commitada e com push na branch (sem merge, sem
> deploy). **Prontas no código:** casca + Ctrl+K + Hoje, Monitoramento,
> Atendimento (filas Chamados | Conversas), Agenda como quadro de despacho
> com arrastar e soltar, Financeiro, e (20/11) o **molde de lista**
> (`admin-lista.js`) com as listas de **O.S.**, **Orçamentos** e
> **Condomínios** nele, e a página do prédio em 3 colunas, e
> **Preventivas** (etapa 9), **Equipamentos** (etapa 10) e
> **Colaboradores** (etapa 11), e Configurações com o menu à esquerda
> (etapa 12): **todas as telas no código**, e os layouts antigos que
> elas guardavam escondidos no HTML já saíram (limpeza de 20/11). ✅ **Relatórios virou dashboard em 20/11** (maquete aprovada, rota
> `GET /relatorios/dashboard`, ver [relatorios-dashboard.md](../docs/modulos/relatorios-dashboard.md)).
> **Falta:** o teste com o perfil operador. ✅ **090, 091, 092,
> 093, 094, 095, 096 e 097 aplicadas em produção em 20/11/2026** (conferidas
> no `information_schema` antes e depois), e a branch foi para a main no mesmo
> dia. ✅ **098 (o escritório e o turno) em produção em 20/11/2026**, antes do
> push. ⏳ Falta **`PAINEL_NOVO` no Railway com o e-mail do login que vai usar o painel
> novo** (sem ela ninguém vê o novo: todos ficam no de antes, ver
> [painel-novo.md](../docs/modulos/painel-novo.md)). (097 = lote do
> faturamento, fase 2: além dela, `OMIE_EMISSAO=1` no Railway e ninguém mais
> fatura contrato pela tela do Omie. 096 = clientes
> do Omie, fase 1 da integração: ver [omie-integracao.md](../docs/modulos/omie-integracao.md).) Maquete no repo:
> `/dev/_redesenho-preview.html`. Ver
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md#onde-paramos-19112026-fim-do-dia--retomar-daqui).

> 🟡 **Redesenho do admin: fases 1 a 5 prontas na branch
> `feature/admin-condominio` (18/11/2026).** Endereço por tela, a ficha do
> condomínio, o menu em 9 grupos, a tela Início (o que pede ação) e a lista de
> notas fiscais, e (fase 4) o fundo claro com forma de sistema de gestão. A
> branch saiu da `feature/nota-fiscal-omie`, então **sobe depois dela**.
> Fase 5 também feita (gaveta e modal antigo retirados, ficha com recorte do
> operador), o piloto da O.S. (página própria), o mesmo molde em Chamados,
> Orçamentos (tabela da carteira, e o orçamento como página própria),
> Contratos, Preventivas (na tela, "Manutenção preventiva"), Equipamentos e
> Notas fiscais, a ordem pela coluna, **contrato e chamado como páginas
> próprias (19/11)**, e a **agenda, fase A**
> ([agenda.md](../docs/modulos/agenda.md)). ⚠️ A agenda traz a **migration 092**:
> rodar em produção ANTES do push, junto com 090 e 091. Falta subir, depois da
> nota fiscal (adiado pelo Pedro em 18/11/2026). O próximo passo está em
> [redesenho-admin.md](../docs/modulos/redesenho-admin.md#próximo-passo-19112026),
> que também traz a **ronda de UX de 19/11**, toda feita no mesmo dia (menos
> Relatórios, adiado: vai virar um dashboard). ⚠️ Ela mexeu também no pool do
> banco (`src/db.js`, idle 10 min), que sobe junto com a branch. Ver também
> [roadmap.md](roadmap.md).

> ⏳ **Nota fiscal pelo Omie: NFS-e e DANFE prontas no código, falta subir
> (17–18/11/2026).** Em ordem: (1) ✅ 090 e 091 em produção (20/11/2026);
> (2) ✅ na main (20/11/2026, junto com a `feature/admin-condominio`); antes era: merge da branch
> `feature/nota-fiscal-omie` na main e push; (3) abrir o modal uma vez para o
> catálogo do Omie carregar (~1 min); (4) `OMIE_EMISSAO=1` no Railway e a
> primeira nota de **cada tipo acompanhada**, em orçamentos que já seriam
> faturados, conferindo no Omie que a OS e o pedido saíram iguais aos feitos à
> mão. Ver [roadmap.md](roadmap.md) e
> [nota-fiscal.md](../docs/modulos/nota-fiscal.md).

> ⏳ **Assinatura em branco — falta subir (05/10/2026).** Código e testes
> prontos (ver [roadmap.md](roadmap.md) e
> [ordens-servico.md](../docs/modulos/ordens-servico.md)). Em ordem:
> 1. ✅ **088 aplicada em produção em 05/10/2026.** ⚠️ Foi aplicada **depois**
>    do deploy, e entre os dois nenhuma O.S. abria: o código novo lê as colunas
>    da 088 no `GET /ordens-servico/:id` e no `/chamados/meus`, e sem elas as
>    duas rotas dão 500. O push na main dispara o deploy no Railway, então
>    **migration que o código lê roda ANTES do push**, não antes do "deploy".
> 2. ✅ Deploy do backend/admin (`admin.js?v=360`, `admin.css?v=270`) — subiu
>    com o push do `3b30b84`.
> 3. **APK novo** — o conserto do canvas mora no `app/public/`, que vai
>    empacotado. Até lá o backend segura: quadro vazio vira NULL no PATCH e o
>    `/finalizar` recusa. 🟡 **Gerado em 07/10/2026** (`npm run build:apk`,
>    debug, a partir do `bbee1e5`) — **falta instalar nos aparelhos** dos
>    técnicos. Só depois disso o passo 4.
> 4. Na ficha de cada uma, **"Pedir nova assinatura"**: **OS-2026-0139**
>    (Smart Home Cambuci — ainda não enviada ao cliente), **OS-2026-0069** e
>    **OS-2026-0052**. A **0138** (um "V") passa no corte; vale olhar a imagem.
>    ⚠️ Pedir só depois do APK novo: o botão "Recolher assinatura" não existe
>    no app antigo.
>
> ✅ **Corrigido em 18/11/2026 (branch `feature/admin-condominio`, sem
> deploy):** o `/finalizar` respondia **200 sem finalizar** quando o
> `registrarMudancas` falhava dentro da transação (erro engolido → transação
> abortada → `COMMIT` vira `ROLLBACK` calado). Agora o histórico grava atrás de
> um SAVEPOINT (vale para as 20 chamadas, em 8 arquivos) e a rota recusa com
> 500 se o `COMMIT` voltar como `ROLLBACK`. Teste:
> `scripts/testes/finalizar-historico-falha.test.js` (reproduziu antes, 12/12
> depois). Ver [ordens-servico.md](../docs/modulos/ordens-servico.md).

> ✅ **Schema de produção em dia até a 086** — conferido em **15/09/2026**
> lendo o `information_schema` do banco de prod: 075, 079, 080, 081 (as duas),
> 082, 083, 084, 085 e 086 existem todas lá. A 074 foi aplicada em 24/08 e a
> 073 já estava.
>
> ⚠️ **A doc deu quatro delas como pendentes por até duas semanas depois de já
> terem subido** (079, 080, 082, 085). É a lição da Fase 7E virada do avesso, e
> custa do mesmo jeito: **doc gritando bloqueador falso esconde o bloqueador de
> verdade** — a sessão de 15/09 começou listando "rodar migration em produção"
> como a prioridade da vez, e não havia nenhuma para rodar. Ao aplicar uma
> migration, marque no mesmo minuto; ao ler "⏳ falta produção" com mais de uma
> semana, **confira antes de acreditar** — é uma consulta de leitura ao
> `information_schema` (colunas) ou a `information_schema.tables` (tabelas),
> com o `DATABASE_URL` de prod.
>
> ⚠️ O proxy público do Railway dá `ETIMEDOUT` esporádico: em 24/08 o
> `migrate.js` falhou assim e minutos depois o mesmo host aplicou sem
> reclamar. **`ETIMEDOUT` não diz nada sobre a migration** — é a conexão nem
> chegando; tentar de novo resolve.
>
> ⚠️ **Não diagnosticar isso com `Test-NetConnection`.** Nesta máquina ele
> devolve `TcpTestSucceeded=False` para proxy que está no ar — errou o
> `hayabusa` duas vezes e o `interchange` uma, e me fez concluir que o banco de
> teste tinha caído. Um `TcpClient.ConnectAsync` conecta nos dois em ~190ms.
> Os dois bancos estão de pé.

> ✅ **`scripts/fechar-preventivas-orfas.js` RODADO EM PRODUÇÃO em 21/09/2026**,
> no mesmo dia do conserto. Os 4 chamados de preventiva que ficaram abertos
> depois de a visita ter acontecido por outro chamado estão fechados: **#102**
> CANADIAN VILLAGE (OS-2026-0069), **#106** CENTURY PLAZA (OS-2026-0056),
> **#145** ALTOS DA FORMOSA (OS-2026-0064) e **#158** VIDERE PERDIZES
> (OS-2026-0020). Nada a fazer aqui.
>
> ✅ **E a segunda passada (backfill da trilha) também rodou**, em 21/09/2026.
> As 4 placas tinham ficado dizendo "Feita" **sem O.S. e sem técnico**, porque
> fechar o chamado não gravava `ultima_os_id`. Conferido em produção depois de
> rodar: das **6 preventivas feitas em setembro, ZERO ficaram sem trilha** —
> todas com O.S. e com quem fez (VIDERE foi o Alex Araujo; as outras cinco, o
> José Glebson).
>
> ⚠️ **O nome do técnico na tela depende do deploy**, não do backfill:
> `feita_por_nome` é campo novo da rota. A O.S. aparece sem deploy (a coluna
> `baixa_os_numero` existe desde 04/09); o nome só depois que o `a53eda3`
> subir.
>
> O estado anterior das 4 linhas está em `uploads/preventivas-orfas-2026-09-*.json`
> — é por onde se desfaz, se algum dia precisar. O script é idempotente:
> rodar de novo não acha nada.
>
> ⚠️ **O SLA de P4 de setembro piorou de propósito.** Fechar carimba
> `tempo_resolucao_seg` com o tempo real que o chamado ficou de pé — 17 dias no
> #102, mais no #158. Não é defeito do relatório: os chamados ficaram abertos
> mesmo. Decisão tomada com o Pedro na hora, por consistência com o que a rota
> corrigida passa a fazer sozinha (a alternativa era **cancelar**, que é o que a
> baixa à mão do operador faz e some do SLA).

## ✅ O chamado de preventiva com mês — subiu (conferido em 18/11/2026)

> ✅ **Resolvido.** O commit da 087 (`df2c8b5`, 02/10/2026) está na
> `origin/main`, com commits posteriores em cima dele, e push na main é deploy
> (ver [CLAUDE.md](../CLAUDE.md)). O passo 3 abaixo aconteceu junto. Fica o
> registro do que era.

Código pronto em 02/10/2026 (migration 087, `executarPlano`, virada do mês,
despacho e "Já foi feita" por competência — ver
[`decisions.md`](decisions.md)). **Nada aplicado ainda:**

1. ✅ 087 no **teste** (02/10) e testes rodados: `preventiva-competencia`
   20/20, `preventivas-mes` 66/66, `preventiva-feita-a-mao` 33/33,
   `roteiro-competencia` 6/6, `planos-lote` 10/10. `preventiva-orfa` 10/11 — a
   falha é do banco de teste, não da mudança: o técnico do fixture tem o #623
   `em_atendimento` desde 14/09 e o "um atendimento por vez" responde 409 no
   "A caminho". (✅ O #623 foi devolvido em 18/11/2026; `preventiva-orfa`
   passa 11/11.)
2. ✅ 087 em **produção** em 02/10/2026, conferida em seguida: nenhum
   chamado de preventiva sem competência; só o #257 (AGUIA DE HAIA) foi para
   outubro e ganhou "— outubro/26". Setembro ficou com 41 abertos e 1 em
   atendimento — este a virada poupa.
3. ✅ Deploy (com o push do `df2c8b5` na main). Na primeira passada do job (30 min após o boot) a virada cancela
   os ~42 chamados de setembro parados — 5 deles com técnico e sem
   deslocamento (#103, #118, #141, #166, #167) entram na regra.
4. ✅ **O portal do cliente não mostra preventiva cancelada** (decisão do
   Pedro, 02/10): `visivelAoCliente` em `cliente.routes.js`. Coberto pelo bloco
   6 do `preventiva-competencia`.

⚠️ Se o deploy passar de 04/10 sem a 087, o job antigo herda setembro como
outubro em 64 planos — o defeito inteiro, em escala.

## ⏸️ RETOMAR AQUI — a simplificação do operador está pela metade

> Retomada em 31/08/2026: **o item 1 (o trilho) está feito e verificado** — ver
> abaixo. Restam os itens 2 a 5. **O código no ar funciona e foi verificado**
> (render nas duas larguras, console limpo, `node --check`, detector sem achado
> novo); o que falta é continuar o mesmo corte nas outras peças da tela.

> 🔎 **Para olhar a tela sem sessão: `/dev/_operador-preview.html`.** A rota
> `/dev/:arquivo` (`src/app.js`) serve os `public/_*.html` **só fora de
> produção**, e a prévia troca o `fetch` por uma fixture com os quatro estados
> de técnico. É por onde este corte foi conferido — o `/operador/painel` de
> verdade cai no `/login`, e o login é handoff pro Pedro.
> ⚠️ A prévia repete o `?v=N` do `operador.html`: ao bumpar um, bumpe o outro.
> ⚠️ A janela do Chrome aqui **não obedece resize** — o celular se mede
> colocando a própria prévia num `<iframe>` de 390px, que responde às mesmas
> media queries.

⚠️ **O contexto que não pode se perder:** o Pedro disse que a tela será usada
por **pessoas mais velhas, com pouca familiaridade com computador**, e pediu
para simplificar. Eu respondi com **escala** (corpo 15px, alvos 44px) e ele
apontou: *"não mudou praticamente nada"*. **Aumentar não é simplificar.** A
pergunta certa é *o que sai da tela*, não *quanto cresce*.

**Feito (o item da fila):** 3 colunas → 2; 2 botões iguais → 1 botão + 1 link
("Ver detalhes"); 15 peças na face → 10. A prioridade desceu para a régua
(junto do relógio, que responde à mesma pergunta), o título passou a abrir o
item, e status/origem/bairro saíram da face — **todos continuam na ficha**.

**✅ Item 1 — o trilho (feito em 31/08).** Quatro peças por linha viraram
duas: nome + estado. Saiu o selo de iniciais (não identifica ninguém que o
operador já não reconheça pelo nome) e saiu o "no mapa", que se repetia logo
abaixo do mapa que já mostra o pino — restou só a exceção "· sem posição". O
anel verde saiu junto com o selo, então a disponibilidade passou a ter **um**
lugar (a tinta do estado) em vez de dois. "Despachados hoje" perdeu o ícone de
rota repetido. Detalhe completo no
[`changelog`](../docs/changelog.md) (31/08).

⚠️ **A pegadinha que este item deixou como lição:** o separador "·" estava em
`content` de `::before` e sumia do `innerText` — a linha era lida e copiada
como *"Ocupadosem posição"*. **Screenshot nenhum pega isso.** Ao cortar peça de
UI, ler o `innerText` do que sobrou, não só olhar.

**A fazer, na mesma direção:**

1. ~~O trilho.~~ ✅ feito, ver acima.
2. ~~O placar de 3 números.~~ ✅ **feito em 31/08 — ele SUMIU.** O Pedro
   delegou a escolha ("pode escolher o que for melhor"). Dois dos três números
   eram repetição literal dos cabeçalhos de seção 40px abaixo; o terceiro,
   "fora do prazo", desceu para esses cabeçalhos, onde ficou **mais preciso**
   (cada seção conta os seus, em vez de um total único). No dia calmo a frase
   passou a aparecer uma vez só. O primeiro item subiu de y=225 para y=120.
   ⚠️ **A engrenagem de fundo mudou de casa e hoje ABRAÇA O MAPA** (pedido do
   Pedro). Foram três arranjos no mesmo dia; os dois primeiros — faixa
   horizontal no topo, e margem direita da janela — caíram pelo mesmo motivo:
   **ancoravam a peça na janela**. Hoje são dois elementos: `.eng` é o
   RECORTE (a coluna do trilho, `overflow:hidden`) e `.eng-roda` é a peça,
   centrada no mapa. Assim ela não encosta na fila em largura nenhuma, sem
   máscara em px, e quem a corta por dentro é o mapa opaco.
   ⚠️ **Pré-requisito:** `.trilho` perdeu o `background`, que era a mesma cor
   do `body`. Devolver aquele fundo faz a peça sumir sem outro sintoma.
   ⚠️ **Some abaixo de 1180**, a quebra em que o trilho vira faixa. Eu tinha
   escrito 1080 e a 1150 ela aparecia por cima dos itens — **screenshot não
   pega isso**; só apareceu comparando os retângulos de `.eng` e `.trilho`.
3. ~~A evidência do item.~~ ✅ **feito em 31/08 (2ª rodada do dia).** O Pedro
   mandou o recorte do chamado #9 da produção — **quatro caixas d'água sem
   sensor vivo e quatro barras hachuradas idênticas** dizendo "—". Item de
   222px com a trilha de tanques 100% vazia. Reservatório mudo **deixou de
   desenhar tubo**: todos os mudos do item cabem numa linha, com os nomes
   preservados (a mesma frase do painel do cliente, "Sem leitura de X e Y").
   Item de 4 mudos: **222 → 189px**; a região da evidência, de 82 para 49.
   ⚠️ **Desenho de ausência ocupava o tamanho do instrumento e não era
   instrumento.** É a mesma lição de "simplificar ≠ aumentar", virada do
   avesso: o placeholder não era grande demais por descuido de escala — ele
   não devia existir naquele tamanho.
   Junto: a trilha virou `minmax(320px,1fr)` (o tubo foi de 156 para ~250px e
   saíram **~490px de campo morto** à direita da prova), o número do chamado e
   "Ver detalhes" encostaram na borda direita (a largura virou estrutura, em
   vez de tudo empacotado no terço esquerdo), e o cabeçalho de seção subiu de
   12 para 15px — ele saía **menor que a própria legenda**.
4. **O diálogo de despacho** ✅ **feito em 08/09** — ver a seção da sessão lá
   embaixo. **A ficha do chamado continua pendente**, e ela é justamente onde
   foi parar tudo que saiu do item, então ficou mais densa.
5. **A seção "Já tem técnico"** ficou com o layout antigo de ações; conferir se
   o `.emrota` continua fazendo sentido na linha nova.
6. **Remedir as faixas** (o item trocou de grid: `118px minmax(0,1fr)`) e
   revisar o celular. ⚠️ Medido a 430 e 1090 em 31/08 **com `<iframe>`**, que é
   o único jeito nesta máquina; ver a nota da prévia lá em cima.

⚠️ Pendências de **copy**, que são decisão do Pedro e não minhas: ~~a
duplicação do dia calmo~~ (resolvida no item 2, sem escrever palavra nova — o
placar saiu e a frase que sobrou já estava lá), a legenda de cor dos pinos do
mapa, e o rótulo "TURNO" ao lado da marca.

---

## Sessão 2026-09-11 (2ª rodada) — Iniciar atendimento sem GPS

Começou como diagnóstico: *"alguma mudança ou no app ou no backend fez a
localização do técnico parar"*. Virou pergunta: *"hj só é possível iniciar
atendimento se tiver a localização?"* — e depois *"me explica a lógica"*.

**O que foi feito:** a coordenada virou opcional no
`POST /chamados/:id/iniciar-atendimento` (backend + app + ficha do admin), com
19 checagens em `scripts/testes/iniciar-atendimento-sem-gps.test.js`. O porquê
está em [decisions.md](decisions.md); o que mudou, em
[changelog](../docs/changelog.md).

### 🔴 ABERTO — o `gpsStop()` da devolução mata o rastreamento inteiro

Achado durante o diagnóstico, **não corrigido** (fora do escopo autorizado):
`devolverChamado` em `app/public/app.js` chama `gpsStop()` com o comentário "para
o GPS daquele atendimento". **`gpsStop()` não é isso** — é a função de fim de
sessão (todos os outros call-sites são logout ou 401). Ela zera
`GPS.scheduled`, mata o `horarioTimer` que policia a janela 8h–18h, para o
ForegroundService Java e dispara `DELETE /tecnicos/localizacao`, que apaga o pin
do mapa.

O GPS do técnico é **global enquanto logado** (o admin precisa vê-lo fora de
atendimento também). Nada religa: `gpsStart()` só roda no boot pós-login e ao
abrir chamado já `em_atendimento`. **Resultado: quem devolve um chamado some do
mapa até relogar.** O conserto é trocar a linha por `GPS.chamadoId = null;`.

⚠️ **Só atinge quem tem o APK com a devolução** (subiu em 11/09). Se a
localização parou para quem nunca devolveu nada, a causa é outra — as suspeitas
seguintes eram o JWT congelado no `NativeGps.start()` e a janela de expediente
vinda de `gps.expediente_inicio/fim`.

## Sessão 2026-09-11 — O técnico devolve o chamado que não conseguiu fazer

*"em alguns casos, quando o técnico está no condomínio para fazer o serviço, ele
não consegue finalizar, mas hoje, depois que você aceita o chamado no app, não dá
para cancelar — então o chamado fica em atendimento até o técnico conseguir
voltar no condomínio, e acho que isso não está certo"*.

**A saída que faltava não era um status, era uma porta.** A única maneira de
tirar um chamado do `em_atendimento` era **finalizar a O.S.** — que afirma que o
serviço foi feito. Quem não podia afirmar isso não saía: o chamado mentia "em
atendimento" por dias, o técnico ficava carregado no workload do painel ao vivo
e o prédio, fora da fila de despacho.

**Entregue:** `POST /chamados/:id/devolver` (motivo obrigatório, só o técnico
dono, vale a caminho ou em atendimento) + botão secundário na barra de ação do
app + linha própria no histórico do admin.

As duas perguntas que mudaram o desenho, e as respostas do Pedro:

| Pergunta | Resposta |
|---|---|
| Devolver a qualquer momento, ou só antes de iniciar? | **"a qualquer momento"** |
| A O.S. rascunho já preenchida: apagar ou guardar? | **"pode apagar"** |
| O cliente fica sabendo? | **"não quero que a informação vá para o cliente"** |
| Ele vai ver o chamado voltar a "Aberto" sem técnico — esconder isso também? | **"não tem problema"** |

⚠️ **O que quase passou batido: `tecnico_a_caminho_em` e `tecnico_chegou_em`
parecem o mesmo carimbo e não são.** O primeiro é estado de UI — é ele que faz
o app decidir entre "A caminho" e "Iniciar atendimento", e mantê-lo entregaria
ao próximo técnico um botão de chegada sem ele ter saído de casa. O segundo é
fato de contrato: aquele técnico chegou naquela hora, e a cláusula 7 mede
chegada. **Antes de zerar um timestamp, pergunte se ele é estado ou fato.**

⚠️ **A cicatriz desta sessão foi do teste, não do código.** A primeira versão de
`devolver-chamado.test.js` pulava o `POST /chegou` (que é quem grava
`tecnico_chegou_em`) e "provava" que o campo sobrevivia à devolução — provando a
preservação de algo que nunca havia sido gravado. Ela falhou e mostrou o buraco.
**Teste que não reproduz a sequência real do app prova a asserção, não o
comportamento.** Corrigido: 24/24.

**Não implementado de propósito:** a "pausa com retorno" (o técnico continua
dono, o chamado vira "aguardando retorno"). Foi oferecida junto com a devolução;
o Pedro escolheu a devolução. Se a prática mostrar que a maioria dos casos é "vou
voltar amanhã", ela volta à mesa — ver [`decisions.md`](decisions.md).

**Sem migration.** `?v=N`: `admin.js` 352, `admin.css` 262.

## Sessão 2026-09-08 — Os alertas do admin

*"agr na tela de admin, precisa arrumar os alertas, hj qlqr tipo de chamado está
gerando alerta e não está certo"*.

**Ele estava certo, e a causa não era onde parecia.** Nada no backend cria linha
de `alertas` a partir de chamado — só `alertas.service.js`, da telemetria. O
defeito era do front.

⚠️ **A regra já existia, escrita e nomeada, e a tabela era o único lugar que não
a aplicava.** Badge do menu, KPI do dashboard e `_chamadosAlertaAbertos()`
filtravam; `renderAlertas()` passava o `_alUnificar()` cru — que empurra TODO
chamado para dentro — e o `_alAplicarFiltros()` só filtra por aba, tipo, busca e
data. Um P4 agendado virava card de alerta, e os contadores das abas o contavam.

⚠️ **E isso reabria uma contradição que o próprio arquivo dá por fechada.** O
comentário do KPI no `admin.js` cita o "8 aqui e 7 em Alertas" como bug
conhecido: aquela rodada corrigiu o KPI e o badge e **não voltou na tabela**.
Resultado — a tela mostrava mais itens do que o número que a anunciava.

> **Duas medidas para a mesma pergunta é o defeito. A cura é a pergunta ter um
> dono.** `_alContaComoAlerta(it)` é a única definição; `renderAlertas()` e
> `_alertasAtivosUnificados()` saem dela.

| | Conta como alerta? |
|---|---|
| Telemetria | **sempre** |
| Chamado P1 / P2 | sim |
| Qualquer prioridade com **prazo estourado** | sim — P4 atrasado é alerta |
| Chamado que **absorveu** telemetria | sim, senão o evento sumiria ao agrupar |
| Chamado que **nasceu** da telemetria (`[AUTO]`) | sim, mesmo fechado |
| **Preventiva** (`plano_manutencao_id`) | **não**, nem com prazo estourado |
| **P3 / P4 comum** | **não** ← era o que poluía |

⚠️ **`[AUTO]` SALVA O PASSADO.** `telemetriaAbsorvida` se calcula sobre os
alertas **abertos**: assim que o nível normaliza, o chamado P3 que só era alerta
por causa dele sumiria da aba "Resolvidos" — a tela perderia o histórico do
evento que a fez existir. O prefixo é gravado por `abrirChamadoAuto` e
sobrevive ao fechamento, então é ele quem responde "nasceu de telemetria?"
quando o alerta já não está lá.

⚠️ **PREVENTIVA NUNCA É ALERTA, E O CORTE É PELA ORIGEM** — a mesma decisão de
04/09 que a tirou da lista de chamados do admin. Elas são P4 e já cairiam pela
prioridade, mas o job gera **uma por prédio por mês** (69 em setembro) e no fim
do mês um lote inteiro estoura prazo junto: voltariam como "crítico" em bloco,
pela porta do SLA. **É provável que fossem a maior parte do que ele estava
vendo** — `_chamadosData` carrega tudo do `GET /chamados`, preventiva inclusive
(o `_chEhPreventiva` só separa na TELA de chamados, não na carga).

**Teste:** `scripts/testes/alertas-so-o-que-e-alerta.test.js`, sem banco e sem
navegador (extrai as funções puras do `admin.js` e roda contra fixtures).
**17/17**, e conferido que cai ao devolver o cru para o render.

⚠️ **Pegadinha da fixture, vale para toda esta família de teste:**
`_alCondoIdDoDevice` lê `g.condominio?.id`, **não** `g.condominio_id`. Com a
chave errada ele devolve `null`, o agrupamento não acontece, e o teste "passa"
medindo outra coisa. Perdi uma rodada nisso.

⏳ **Não conferido contra a produção:** a sessão do admin tinha expirado e o
login é handoff pro Pedro. A prova é o teste e a leitura do código.

---

## Sessão 2026-09-08 (3ª rodada) — A barra cabe no celular

*"consegue arrumar isso?"* — a sobreposição achada na rodada anterior.

**Escolhida a saída que o `operador.css` já nomeava desde 03/09:** *"a conta só
fecha se ALGUMA COISA SAIR da barra no celular (a marca, ou os dois links de
texto virando ícone)"*. **Sai a marca, não as palavras** — a calibragem de 28/08
existe para quem tem pouca familiaridade com computador, e ícone mudo no lugar
de "Aprovados"/"Preventivas" pagaria a conta com exatamente o que ela protege.
O admin, aliás, nunca teve logo na topbar.

| largura | antes | só com a marca curta | + marca fora abaixo de 420 |
|---|---|---|---|
| 320px | 101 | 53 | **0** |
| 360px | 84 | 36 | **0** |
| 390px | 77 | 6 | **0** |
| 430px | 64 | **0** | 0 |

⚠️ **A PRIMEIRA ETAPA NÃO BASTOU, e isso é a lição.** Trocar o wordmark (138px)
pela marca (53px) devolveu 85px e parecia resolvido — a 430 e 412 zerou. Mas a
360 ainda sobravam **36px**. Três links de texto (71+76+38), dois alvos de 44 e
a marca não cabem em 360px, ponto. **Parar de medir na primeira melhora teria
deixado o defeito de pé nos aparelhos mais comuns.** Abaixo de 420 a marca sai
inteira.

⚠️ **Nem `overflow:hidden` nem `opacity`** para tirar a marca: cortada ao meio
lê como defeito de carregamento (a nota de 03/09 já avisava) e apagada por
opacidade continua ocupando a largura, que é o problema inteiro.

### `public/logo-marca.png` — asset novo, e por que ele existe

Gerado por `scripts/gerar-logo-marca.js`: **160×102, 11 KB**, a partir do
`logo-menu.png` (o desenho que a sidebar recolhida do admin usa).

⚠️ **O `logo-menu.png` tem 1024×1024 e 1,15 MB.** O admin o serve assim, mas
ali é desktop; aqui o alvo é o celular, que é o caso de banda ruim. Mesma lição
do `gerar-logo-email.js` e do `_avPrepararAssinatura`.
⚠️ **O script apara o halo medindo pixel a pixel** (alfa ≥ .6), não por número
escrito à mão — numa barra de 60px o halo do original vira mancha clara sobre o
marinho, e este sistema não tem sombra projetada em lugar nenhum.
⚠️ **Dimensiona pela ALTURA, não num quadrado:** o desenho é 886×566 (razão
1,57), e o quadrado desperdiçaria justamente a largura que se quer economizar.
⚠️ **O Chrome empacotado do puppeteer NÃO SOBE nesta máquina** — "Timed out
after 30000 ms while waiting for the WS endpoint URL". O do sistema sobe na
hora. O script aceita `CHROME_PATH`; sem a variável mantém o padrão, que é o
que funciona no servidor. Vale para qualquer script novo com puppeteer aqui.

### Verificação

Sobreposição real entre **todos os pares** de peças da barra (não só marca ×
ações), a 320 / 360 / 390 / 412 / 430 / 600, nas três telas: **zero em todas**.
Zero alvo abaixo de 44px, zero transbordo horizontal. As confirmações da rodada
anterior seguem passando no celular (0 `PATCH` no clique, 1 depois do
"Despachar", console limpo).

⚠️ **Falso positivo do detector, registrado:** ele acusou `broken-image` no
`operador.html` porque casou o literal `<img>` escrito **dentro de um comentário
HTML**. Reescrito para não deixar ruído permanente.

---

## Sessão 2026-09-08 (2ª rodada) — Confirmação, e a barra que está quebrada no celular

*"queria implementar algumas confirmações... está acontecendo mt do operador
clicar em coisas sem querer"* + *"usa o impeccable para verificar como está o
visual no mobile"*.

### A regra saiu do backend, não do gosto

> **Confirma o que não volta; desfaz o que volta.**

⚠️ `PATCH /chamados/:id` grava `primeira_resposta_em = COALESCE(primeira_resposta_em, NOW())`.
O carimbo **nunca é limpo** — tirar o técnico depois devolve o chamado à fila,
mas o relógio do TTFR fica parado para sempre e o histórico guarda as duas
entradas. **Não existe desfazer honesto para despacho.**
⚠️ E é o mesmo motivo pelo qual o **"Já foi feito" de Aprovados NÃO ganhou
confirmação**: aquilo é `POST`/`DELETE` numa coluna só e já tem Desfazer na
faixa desde 31/08. Confirmação sobre ação com desfazer que funciona é atrito
sem segurança.

| Ganhou | Não ganhou |
|---|---|
| Despachar técnico (turno) | "Já foi feito" (Aprovados) — tem Desfazer |
| Descartar "Novo chamado" com texto | "Abrir chamado" — já é diálogo com formulário |
| Lote de Preventivas ("N para quem") | Marcar/desmarcar prédio — só muda seleção local |

⚠️ **Barra no pé, nunca um segundo `<dialog>`**: modal sobre modal empilha dois
`showModal()` no top layer e rouba o mapa da vista — e o mapa é o que diz se a
pessoa certa está perto.
⚠️ **A linha escolhida fica marcada.** É metade do valor: o erro que isto pega é
ter acertado o VIZINHO, então a pergunta no pé e a linha lá em cima têm de se
apontar. Marca por material + chip preenchido, nunca `opacity`.
⚠️ **O foco vai para "Voltar".** Enter armado no botão que grava devolveria o
problema pelo teclado.
⚠️ **`display:flex` GANHA DO `[hidden]`** — o rodapé e a barra apareciam os dois,
com o rodapé ainda oferecendo "Cancelar". Precisou de `.ficha-pe[hidden]{display:none}`.

**Provado com espião no `fetch`:** clicar na linha → **0** requisições; o `PATCH`
sai só depois do "Despachar". Idem no lote. Oito fluxos conferidos (Voltar, Esc,
clique no fundo, vazio × com texto, preservação do que foi escrito e do técnico
escolhido).

### 🔴 O passe de celular achou a barra do TURNO quebrada em produção

| largura | antes de 03/09 | depois (2 links) | **hoje (3 links)** |
|---|---|---|---|
| 320px | 128 | 107 | **101** |
| 360px | 113 | 67 | **84** |
| 390px | 83 | 37 | **77** |
| 430px | 65 | 21 | **64** |

O wordmark pinta por cima de "Aprovados". **Preventivas e Aprovados estão em
zero** — as duas receberam o rótulo curto em 03/09 ("A fila do turno" →
"Turno"); a tela do turno não tem rótulo para encurtar, e foi ela que recebeu o
terceiro link sem a conta ser refeita.

⚠️ **É decisão de direção, e o `operador.css` já dizia isso:** *"a conta só fecha
se ALGUMA COISA SAIR da barra no celular (a marca, ou os dois links de texto
virando ícone)"*. **Aberto para o Pedro** — os números novos foram gravados no
comentário do CSS.

⚠️ **E o defeito sobreviveu porque a PRÉVIA NÃO TINHA O LINK.** O
`_operador-preview.html` ficou com dois itens de nav enquanto o `operador.html`
já tinha três — toda medição de barra feita ali testava o caso fácil e passava
verde. **Ao mexer na nav do `operador.html`, sincronize a prévia no mesmo
commit.**

### O resto do celular está bom

Medido a 320 / 360 / 390 / 430 nas três telas: zero transbordo horizontal, zero
alvo abaixo de 44px, zero texto do diálogo abaixo de 12px, e as duas barras de
confirmação empilham certo.

✅ **"Ajuda" saiu de 38 para 46px** de alvo. `padding-inline` seria a saída
errada — empurraria a nav mais 24px numa barra que já sobrepõe. Um `::before`
absoluto alarga a área de clique 4px de cada lado **sem ocupar um pixel de
layout**.

### ⚠️ Duas medições minhas que estavam erradas

- **Contraste não se mede subindo `backgroundColor` na árvore nesta folha.** Deu
  **45 reprovações falsas** — a placa mora num `::before` com gradiente, então o
  medidor comparava texto branco contra o fundo de trás. Contraste aqui se
  confere na superfície de cor sólida (o diálogo claro: 7,5:1) ou no olho.
- **Alvo com `::before` embutido mede menor do que é.** O `.conta` apareceu como
  42×44 porque eu descontava o `inset:1px` da chapa de duas camadas. Sempre teve 44.

---

## Sessão 2026-09-08 — O diálogo de despacho passa pelo corte

*"precisa melhorar esse modal"* — print da tela de despacho aberta em produção.
É o **item 4** do corte do operador, o único da lista que ainda estava inteiro.

**O que a medição achou, em produção, a 987×765 e com 6 técnicos:**

| | Antes | Agora |
|---|---|---|
| Chapa vazia sob o mapa | **197px** (38% do corpo) | **0** |
| Nomes truncados | **4 de 6** | 0 |
| Linhas apagadas com `opacity:.5` | **3 de 6** | 0 |
| Blocos de texto na peça | 39 | **28** |
| Texto do diálogo abaixo de 12px | 4 | **0** |
| Peças por linha de técnico | 4 | **3** |

⚠️ **A lista do diálogo e a lista do trilho são as MESMAS PESSOAS**, e estavam
desenhadas de dois jeitos: o trilho recebeu o corte em 31/08 (uma chapa dividida
por corte gravado, "1 chamado" escrito na linha) e o diálogo ficou com seis
cartõezinhos brancos, cada um com selo de iniciais e uma placa mono de
"1 / CHAMADOS" ao lado da frase "Livre agora · no mapa". Duas renderizações do
mesmo fato sobre a mesma pessoa, na mesma tela. Agora o diálogo usa as palavras
e a construção do trilho — **nada saiu**, a contagem que morava na placa mono
está na frase.

⚠️ **`opacity:.5` recuava justamente quem o mapa podia responder.** `data-liv`
era `disponivel && !abertos`, então quem estava livre carregando um chamado saía
a 50% — e os três apagados eram os três **com posição no mapa**. Além de
contradizer a própria frase da linha ("Livre agora"), é a regra já registrada
duas vezes (31/08 em Aprovados, 03/09 em Preventivas): *recuo por material ou
tinta, nunca por `opacity`*.

⚠️ **O mapa era `height:326px` fixo ao lado de uma coluna que crescia com a
equipe** — a peça que responde "quem pode ir" espremida por uma constante,
com 197px de chapa vazia embaixo dela. Hoje ele estica e quem limita a altura é
a coluna, que rola por dentro (`.escolha` / `.cand-grupo`) — a mesma regra que o
`.trilho` já seguia: **rolar a equipe não pode levar o mapa para fora da tela**.

⚠️ **O `.cand` era a última peça da folha com `border` + `clip-path`**, proibido
desde 27/08 (o fio some nos dois cantos cortados). Saiu junto com a caixa.

⚠️ **`.tec-av` virou CSS morto e foi embora.** O selo de iniciais tinha deixado
o trilho em 31/08 e sobrevivia só aqui, com a nota "ainda não passou pelo corte".
Passou.

**O que ENTROU:** o chip "Despachar" em cada linha, sempre visível e **de fio em
repouso** (as duas metades da regra de Aprovados). Antes o único elemento com
cara de botão no diálogo era **"Cancelar"** — numa tela calibrada para pouca
familiaridade com computador, a ação primária era uma área que só reagia ao
hover. O chip enche de âmbar no hover e no foco.

⚠️ **A armadilha que eu mesmo criei, e que a folha já tinha registrado:** o anel
de foco `inset` é engolido por qualquer peça que já tenha um `inset` próprio — e
a aresta de luz do corte gravado (`box-shadow:inset 0 1px 0 #fff`) tem a mesma
especificidade do `.ficha :focus-visible` e vem depois. **A linha ficou sem foco
visível de teclado**, e só apareceu tabulando de verdade: `el.focus()` por script
não casa `:focus-visible`, então a primeira medição passou limpa. Corrigido com
`.ficha .cand:focus-visible`.

⚠️ **E o `min-height:0` da mesa precisa ser DESFEITO no celular.** Empilhada, a
`.ficha` é coluna flex de altura 100%; com `min-height:0` o corpo encolhia abaixo
do conteúdo, a lista transbordava e o `clip-path` do grupo **apagava o resto sem
barra de rolagem e sem aviso**. Medido a 390px: o grupo pedia 424px e recebia 354.

**Verificado** na prévia com fixture ampliada (6 técnicos, nomes de produção),
medido a **390 / 430 / 900 / 1440 / 1920**: vão zero, nenhum nome truncado,
nenhum alvo abaixo de 44px, nenhum transbordo horizontal, contraste mínimo
**7,5:1**, foco de teclado visível, e nada clipado no celular. Detector: só as
advertências de `font-size` já conhecidas das cinco folhas.

⚠️ **Copy nova, e é a única — decisão do Pedro se fica:** o chip vira
**"Despachando…"** enquanto o PATCH corre. Antes a listra âmbar de "indo" ficava
ao lado de um rótulo no imperativo, pedindo o que já estava fazendo.

---

## Sessão 2026-09-04 (2ª rodada) — Cancelar chamado

*"tem como cancelar um chamado hj?"* — não tinha. A resposta virou implementação
no mesmo turno, a pedido dele ("implementa no painel de admin").

**O que estava errado não era faltar botão, era o significado do `fechado`:** ele
grava `tempo_resolucao_seg`, marca TTFR e entra na taxa de resolução e na média
de tempo. Sendo a única saída da fila, todo chamado aberto por engano entrava
nas quatro contas como atendimento cumprido.

⚠️ **A pista estava no repositório há semanas.** `planos-manutencao.routes.js`,
o job das preventivas e o `app-mobile.md` já filtravam/descreviam
`NOT IN ('fechado','cancelado')` — três lugares falando de um status que o CHECK
recusava. `NOT IN` com valor impossível funciona igual, então ninguém viu.

⚠️ **O grosso do trabalho não foi a migration, foi a varredura.** Oito
`status != 'fechado'` no backend e doze no `admin.js` passariam a contar
cancelado como fila viva — incluindo o dedup de `abrirChamadoAuto` (que
deixaria de reabrir o chamado automático de nível baixo) e o `execucao()` do
operador, que faria o orçamento sumir de Aprovados como executado **porque** o
serviço deixou de ser feito.

⚠️ **Numeração de migration:** nasceu 082 e foi renumerada para 083 — já existia
`082_planos_atribuicoes.sql`, e o repo tem um par duplicado em 081. **Conferir
`ls migrations/`, não o changelog.**

### ⏳ O que falta

- ~~Migration 083 em produção~~ — aplicada em 04/09, nos dois bancos. CHECK
  conferido em prod (`pg_constraint`), e os 13 chamados de lá seguem 4 abertos
  / 9 fechados, nenhum cancelado ainda.
- **Ninguém viu a tela renderizada.** O modal segue o esqueleto exato do
  `#hardDeleteOverlay` e os ids batem, mas não houve login no painel — a
  conferência visual é handoff pro Pedro.
- **Nada foi commitado desta rodada.**
- 📋 Duas portas ficaram de fora de propósito, à espera de decisão: o
  **operador** não cancela (403) e o **cliente** não cancela o próprio chamado.
  Ver [`roadmap.md`](roadmap.md).

---

## Sessão 2026-09-03 (8ª rodada) — A régua de prioridade faltava no operador

O Pedro testando: *"estou mudando a categoria no novo chamado em operador e a
prioridade não está mudando junto"*. Eu tinha implementado a régua no modal do
**admin** e não no diálogo do **operador** — que é o caminho mais usado.

Junto vieram dois defeitos que ninguém tinha visto: **"Melhoria" não existia**
na lista do operador (escrita à mão no HTML), então o serviço que a minuta manda
agendar só podia ser aberto como "Outro" e virava P3; e as sete categorias fixas
envelheciam a cada mudança do backend.

⚠️ **A lição da rodada:** régua nova precisa ser levada a TODAS as portas do
mesmo ato. São quatro — admin, operador, painel do cliente e IA — e eu tinha
coberto duas.

## Sessão 2026-09-03 (7ª rodada) — Preventivas do mês, e o passe que a nivelou

Tela nova em Operador. O que ela resolve não era de tela: **não havia como dizer
quem faz cada preventiva neste mês** — só a zona, que é permanente. Em produção,
11 técnicos e uma zona com responsável.

**A régua que sustenta tudo:** escalar é DESVIAR, não acrescentar. Prédio
escalado para outro técnico **sai** do roteiro de quem responde pela zona, senão
os dois vão e um perde a manhã.

**E o Pedro duvidou do nível da tela, com razão.** Medido contra Aprovados:
manchete 40 contra 51,2px, placa 16,3/700 contra 21,6/800, âmbar em uma peça
contra três. Era o mesmo diagnóstico de 31/08, repetido. O passe está na brief
da superfície.

### ⏳ O que falta

- **Migration 082 em produção.** Aplicada só em teste.
- **Os 72 planos estão inativos em produção** — a tela nasce vazia lá.
- **A extensão do Chrome não conecta** nesta máquina, mesmo instalada e logada
  na conta certa (o Pedro mandou print). Quatro tentativas, incluindo depois de
  `/login` e de reiniciar o Chrome. O trabalho visual saiu pelo **puppeteer do
  próprio projeto** — e foi a medição, não o olho, que pegou o `opacity:.86` e
  o 16,3px/700.
- **Nada foi commitado desta rodada.**

## Sessão 2026-09-03 (4ª rodada) — O orçamento não sabia que o serviço tinha sido feito

*"hoje acho que está tudo mundo largado, por exemplo um técnico foi ao
condomínio fez o serviço tínhamos a o.s no sistema porém estava lá em aprovados
como se o serviço ainda estivesse em aberto"*.

**O primeiro diagnóstico estava errado e ele me parou a tempo** — pediu para
entender antes de eu mexer. Eu ia consertar a leitura do desfecho; a pergunta
certa era *por qual caminho o chamado foi aberto*. Resposta dele: **pelo painel
do admin**. E é aí que estava: `POST /chamados` não aceitava `orcamento_id`, só
a rota do operador escrevia na coluna. **Não era desfecho perdido, era vínculo
que nunca existiu.**

Feito: o bloco "Serviço já autorizado" no modal de novo chamado
(`GET /admin/condominios/:id/orcamentos-pendentes` + `orcamento_id` no `POST
/chamados`, com 409 para não-aprovado e para prédio diferente); `estaFeito()`
passando a contar as três formas de estar feito; e a tela de Aprovados
percorrendo a segunda perna do vínculo até a O.S. (`exec_os_*`), com o selo
"Executado · O.S. XXX · DD/MM".

**O link entrou, com o RBAC que ele pedia** (o Pedro autorizou: *"coloca o
link"*). O operador passou a **ler** O.S. — `osDonoOuAdmin` o deixa entrar
quando não é escrita. Editar continua sendo do técnico que esteve no prédio, e
`operador-le-os.test.js` prova os dois sentidos.

### ⏳ O que falta

**A tela de Aprovados FOI OLHADA, e pagou por si** — três defeitos, dois deles
do produto (rótulos de tipo inventados no modal do admin, selo de 379px, e o
"Ver O.S." encostando na borda no celular). Todos corrigidos; o detalhe está no
[`changelog.md`](../docs/changelog.md).

### ⚠️ Como olhar tela sem a extensão do Chrome

A extensão não estava conectada nesta máquina. O que funcionou: **o puppeteer
que o projeto já tem** (para o PDF da O.S.), com as mesmas flags do
`os-pdf.service.js` — `headless: true` mais `--no-sandbox`,
`--disable-setuid-sandbox`, `--disable-dev-shm-usage`, `--disable-gpu`,
`--no-zygote`. Sem elas o launch estoura em "Timed out waiting for the WS
endpoint". Screenshot em `fullPage` mais um `page.evaluate` medindo largura,
cor e folga — que é o que o olho não dá e o que pegou dois dos três defeitos.

⚠️ **Clique por `evaluate(el => el.click())`, não `page.click(sel)`.** O
segundo mira coordenada e bate em qualquer coisa fixa por cima — foi assim que
a barra da prévia comeu o clique e me fez achar que a lista tinha quebrado.

### ⏳ O que falta

- **O bloco "Serviço já autorizado" do modal do admin não foi olhado.** A
  prévia `/dev/_novo-chamado-preview.html` **não mostra** o bloco: ela não
  carrega o `admin.js`, e é ele quem preenche `#ncOrcLista`. Para ver, é o
  painel de verdade — ou estender aquela prévia no molde do
  `_orcamentos-preview.html`, que carrega o `admin.js` e dubla o `fetch`.
- **Serviço feito sem chamado apontando o orçamento** continua fora do
  alcance: nenhuma coluna liga aquela O.S. àquele orçamento. O que fecharia é o
  app do técnico perguntar na hora de finalizar. Enquanto isso, "Já foi feito".

## Sessão 2026-09-03 (4ª rodada) — Vínculo não é pedido do técnico

Relato do Pedro: depois de vincular a O.S. à mão, o trilho dizia *"O que o
técnico pediu / Marcou que precisa de orçamento... Vale ligar para José
Glebson"* — e aquela O.S. **não** estava na aba "Solicitados pelos técnicos".

✅ **Corrigido.** A aba lista `orcamento_necessario = TRUE` (o pedido); o trilho
olhava `os_id` (o vínculo) e afirmava o pedido. Agora depende da flag: com
pedido, o texto de antes; sem pedido, "O.S. vinculada" sem alegar nada. O bloco
não some — número, técnico e chamado seguem visíveis.

⚠️ **A lição da rodada: um conserto tornou visível um bug latente.** A premissa
"tem `os_id` ⇒ o técnico pediu" era verdadeira enquanto o vínculo só nascia de
um pedido. Consertar o `<select>` (3ª rodada) quebrou a premissa no mesmo dia.
**Ao destravar um caminho que não funcionava, procure quem assumia que ele não
existia.**

⚠️ **Errei a crase dentro do template literal** no comentário SQL — a armadilha
do CLAUDE.md, avisada duas linhas acima no próprio arquivo. `node --check`
pegou na hora.

Detalhe em [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).
Testes: `trilho-os-vinculada.test.js` (13) e `orcamento-vincula-os.test.js`
(15 → 22). Prévia ganhou o orçamento 605 neste estado.

### ⏳ ABERTO — falta olhar a prévia

A extensão do Chrome caiu na troca de conta e não voltou; o render foi
verificado por Node (os quatro estados do bloco), **não com os olhos**. Abrir
`/dev/_orcamentos-preview.html` e clicar no **OR-000605** fecha isso.

---

## Sessão 2026-09-03 (3ª rodada) — O pedido de orçamento que não saía nem a pau

Relato do Pedro: *"um tecnico fez a solicitacao de um orcamento via os, mas
esse orcamento ja avia sido enviado, e eu n consigo apagar ele nem a pau"*.

**Ele estava apagando pelo único botão que existia, e era o botão da coisa
errada.** A linha da aba é a **O.S. com `orcamento_necessario = TRUE`**; o
"Excluir orçamento" do modal apaga o **documento**. Com a flag ligada a linha
volta no F5 como SOLICITADO — e clicar nela chama `_orcMaterializarEAbrir`, que
**cria** um rascunho. A tela onde ele tentava limpar a fila era a que a
realimentava.

Feito: `DELETE /admin/orcamentos/:os_id` (flag + orçamento vinculado, numa CTE),
lixeira em cada linha de pedido, e o `r.ok` que faltava no "Excluir orçamento"
do modal — que "apagava" na tela mesmo quando o servidor recusava.

A escolha que ele fez, quando perguntei: **apagar só o que nasceu na tela de
solicitação**. O avulso enviado por fora não tem `os_id` e fica intacto —
*"acho q nem conseguiria apagar o orçamento ja enviado, pois n esta linkado"*.

### ⏳ O que falta

- **Não foi olhado no navegador.** A prévia `/dev/_orcamentos-preview.html`
  ganhou o dublê do DELETE e os `?v=N` novos, mas ver a lixeira em tela pede
  subir o servidor — e servidor em background é coisa que o Pedro prefere
  evitar. O que está provado sem navegador: a rota contra o banco de teste
  (`scripts/testes/excluir-pedido-orcamento.test.js`, 12 asserções) e o HTML da
  linha em `vm` (`scripts/testes/orc-linha-excluir.test.js`, 7). Falta só o CSS
  do botão.
- **O caso concreto do relato está em produção**, e este `.env` só tem
  `DATABASE_URL_TESTE`. Some com um clique na lixeira depois do deploy.

## Sessão 2026-09-03 (3ª rodada) — O orçamento não vinculava à O.S.

Relato do Pedro: *"fiz um orçamento e estou tentando vincular ele a uma os e
nao estou conseguindo, qnd eu salvo o orçamento volta para 'nenhuma'"*.

✅ **Corrigido, e o diagnóstico é o que interessa: o banco estava certo o tempo
todo.** O `UPDATE` sempre gravou `os_id`; faltava `os_id` no `RETURNING`, e o
`_avSalvar()` redesenha o modal a partir de `Object.assign(_avData[idx], j)` —
que **não toca em chave ausente**. O front ficava com o valor de antes e o
`<select>` voltava para "Nenhuma". F5 mostrava o vínculo.

⚠️ **A lição, para toda rota `PATCH` deste painel:** quando o front reconstrói
a tela com o que a rota devolve, o `RETURNING` é **contrato de interface**.
Campo que o formulário edita e não volta na resposta vira "não salvou".

Detalhe em [`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md).
Teste novo: `scripts/testes/orcamento-vincula-os.test.js` (15 checagens; 6/15
contra o código anterior). Sem migration, sem mudança de front.

⚠️ **Sujeira que eu deixei no banco de TESTE:** um script meu de diagnóstico
morreu entre o `UPDATE` e o restore, e o orçamento **#54** (`OR-000056`) teve o
`condominio_id` trocado para **3** (Residencial Ipê). O valor original se
perdeu — não há histórico dessa coluna e o `seed-teste.js` não cria orçamentos.
Só afeta o banco de teste; se o #54 aparecer no condomínio errado, é isto.

---

## Sessão 2026-09-03 (2ª rodada) — O nome vira a gaveta de conta, e a barra do celular fecha

Duas perguntas do Pedro, na ordem: *"em vez de 'minha senha' no painel de
operador não seria melhor usar um ícone apenas ou algo assim, dá uma olhada no
padrão do painel de cliente"* e, vendo o resultado, *"penso se n seria melhor q
o nome da pessoa fosse um botao, e por la ela conseguisse sair e trocar a
senha"*. A segunda é a que fechou a conta.

**O painel do cliente não tinha troca de senha para copiar** (morreu em 25/08
junto com a senha do cliente). O que serviu foi a gramática `.conta`.

**O passo intermediário caiu na medição, e é a lição da rodada:** "Minha senha"
virou uma segunda chapa `.conta` ao lado do "Sair". Consertava um defeito real
de acessibilidade — o botão morava dentro de `<nav aria-label="Telas do
operador">`, e trocar senha não é uma tela —, mas **três chapas não cabem na
barra do celular**.

### ✅ O que ficou

O nome é o botão; senha e sair são as linhas da gaveta (`.eu` · `.conta-eu` ·
`.eu-gaveta` · `.eu-item`). Gaveta ancorada, **não `<dialog>`**: modal para
escolher entre dois itens interrompe o turno. Detalhe e as armadilhas em
[`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).

**Conferido no navegador, na prévia, com clique real e teclado:** abre no
clique, seta gira, ↓/↑ percorrem, Esc fecha e devolve o foco ao botão, clique
fora fecha, escolher "Trocar senha" fecha a gaveta e abre o diálogo, e fechar o
diálogo devolve o foco ao **botão** — não a uma linha escondida. Contraste
sobre a placa: rótulo 8,06:1, ícone 5,47:1, nome no botão 7,77:1.

### ✅ A barra do celular estava quebrada em produção, e agora fecha

Sobreposição do wordmark sobre a borda das ações, medida no navegador:

| largura | antes (em produção) | 2 chapas | gaveta (final) |
|---|---|---|---|
| 320px | 128 | 107 | 39 |
| 360px | 113 | 67 | **0** |
| 375px (SE) | 98 | 52 | **0** |
| 390px (iPhone 12–15) | **83** | 37 | **0** |
| 412px (Pixel) | 61 | 15 | **0** |
| 430px | 65 | 21 | **0** |
| 480px+ | 15 | 0 | **0** |

A coluna "antes" era o estado no ar: o logotipo pintava **83px por cima de
"Aprovados"** em todo iPhone recente, e ninguém tinha visto — a barra do
operador só se olha com sessão, e quase sempre na mesa.

A gaveta devolveu 50px; o resto veio da marca cedendo altura (**27px abaixo de
420, 22px abaixo de 386**). ⚠️ **320px segue fora e é limite conhecido** (ali a
marca pediria 14px de altura). ⚠️ E os dois números **saíram da tela**: a
aritmética dava 28 e 24, e medido sobrava 1px a 386px e 8,7px a 360px.

### ⏳ ABERTO — a tela de Aprovados ficou com a barra antiga

`operador-orcamentos.html` carrega **o mesmo `operador.css`** e ainda monta
"nome (texto) + Sair". Isso quase virou defeito silencioso: apagar `.barra-eu`
do CSS deixaria o nome de lá sem tamanho, sem cor e sem ellipsis, e nada no
painel do turno acusaria. A regra foi **restaurada** e o hover/foco
generalizado para `.conta`, então nada está quebrado — mas **as duas barras do
operador divergem**.

Levar a gaveta para lá exige o `dlgSenha` no `operador-orcamentos.js`, que não
o tem (são dois arquivos de JS distintos, por decisão registrada). É trabalho
pequeno e não foi feito porque o Pedro pediu "só no operador" e esta é a outra
tela dele — **vale confirmar se ele quer as duas iguais.**

Sem migration. `?v=N`: `operador.css` 79 → 85 e `operador.js` 75 → 76, nos três
HTMLs que consomem a folha (o `operador-orcamentos.html` estava parado no 75).

---

## Sessão 2026-09-03 — Três seletores de condomínio no modal de abrir chamado

Relato do Pedro: *"o seletor de condomínio na abertura de chamado no painel de
admin não está funcionando"* e, logo depois, *"inclusive está aparecendo 3
seletores"*. A segunda frase é o diagnóstico: eram três **aberturas do modal**.

`condo-picker.js` gravava a marca `dataset.pickerPronto` e o `_picker` **no
elemento original** — que sai da montagem sem `id`, porque quem herda o
`ncCondo` é o `<input type="hidden">`. Da segunda chamada em diante o guard de
"já montado" lia o hidden, sem marca nenhuma, e montava outro picker aninhado.
Só o último campo empilhado ficava ligado ao valor que o `salvar` lê: digitar
no de cima — o primeiro que a vista encontra — abria chamado sem prédio.

O operador escapou por acidente (redesenha o modal inteiro a cada abertura). O
admin tem o modal fixo no HTML, que é o caso dos **outros seis selects** que
ainda vão adotar o componente.

⚠️ **O teste existia e não pegou, porque o DOM falso mentia.** O
`getElementById` do harness devolvia o `<select>` original para toda chamada —
um DOM em que o id nunca troca de dono, exatamente a condição de que o bug
dependia. Corrigido para procurar pelo id de verdade; duas checagens novas (16
no total). Rodado contra o código anterior, imprime `FAIL … 3 caixa(s)`.

⚠️ **Uma hipótese minha caiu na medição.** O `<select>` do admin mora dentro de
um `<label class="f">`, e clicar dentro de um label reenvia o clique ao controle
rotulado — eu esperava a lista reabrindo sozinha depois de escolher. Com clique
sintético isso acontece; com clique real do mouse, **não**: o `preventDefault`
que o componente já dá no `mousedown` impede o reenvio. O código extra que eu
tinha escrito para isso saiu antes do commit. Sobrou só o reapontamento do
`<label for="…">` do operador, que era defeito de verdade (o `for` rotulava um
hidden, e "Prédio" não acendia mais o campo).

⚠️ **E ABRIR O PAINEL DE VERDADE MOSTROU UM SEGUNDO DEFEITO** — pergunta do
Pedro: *"vc testou abrindo o painel no chrome?"*. Não tinha; tinha testado uma
réplica em HTML, que não carregava o `admin.css`. Na tela real, nome do prédio
e razão social saíam **idênticos**, os dois em caixa alta e peso 700: `.f span`
é seletor descendente e alcança os `<span>` da lista, ganhando de `.cbx-nome`
até no `font-size`. Terceira vez que esse seletor cobra o mesmo pedágio.
Corrigido com `.cbx-lista .cbx-item .cbx-nome`/`.cbx-sub`, espelhado nas duas
folhas.

**A lição vale mais que o bug:** teste sem navegador não vê aparência, e
réplica de tela não vê o CSS de verdade. Por isso entrou
`/dev/_novo-chamado-preview.html`, que recorta o `#novoChamadoOverlay` do
`/admin/painel` servido na hora, com o `admin.css` real — o modal passa a ter
como ser olhado sem sessão. ⚠️ O `<script>` dela é externo: o helmet usa
`script-src 'self'` e script embutido não executa **nem avisa** (a prévia ficou
presa em "Carregando…" na primeira tentativa, sem erro na tela).

**Conferido no navegador:** quatro aberturas → um campo; "elvira" acha *Auri
Faria Lima*; "aurora" traz os dois Aurora separados pelo bairro; clicar grava o
id no hidden e fecha a lista.

Sem migration. `?v=N`: `condo-picker.js` 1 → 2 nos três HTMLs; `admin.css`
247 → 248; `operador.css` 79 → 80.

---

## Sessão 2026-09-02 — Orçamentos chamavam o condomínio pela razão social

Pergunta do Pedro: *"por que o condomínio que tem o nome fantasia AURI FARIA
LIMA está aparecendo na lista como ELVIRA FERRAZ EMPREENDIMENTOS IMOBILIARIOS
LTDA?"*

Regressão da migration 044 aplicada pela metade: PDF, e-mail e painel do
cliente usavam `nome_fantasia`; `GET /admin/orcamentos` e
`GET /admin/orcamentos/avulsos` liam `c.nome`. Mesmo orçamento, dois nomes —
**44 das 61 linhas** da lista mudavam de nome entre a tela e o documento
(**71 dos 86** condomínios têm os dois campos diferentes).

As duas rotas passaram a `COALESCE(NULLIF(c.nome_fantasia,''), c.nome, …)` e
mandam `c.nome AS condominio_razao_social` junto, que alimenta a busca (quem
procura por "Elvira" precisa achar) e a linha `.av-orc-pane-razao` do
cabeçalho do painel — só quando difere. Os `COALESCE` sem `NULLIF` do PDF, do
e-mail e do painel do cliente foram normalizados de passagem.

⚠️ **A perna com `GROUP BY` precisou de `c.nome_fantasia` no `GROUP BY`** —
sem isso a query cai com `42803` no parse, e `node --check` passa limpo. Por
isso a verificação foi feita **exercitando as rotas**: Express com o
`adminRouter`, JWT assinado com o `JWT_SECRET`, `GET` nas duas contra o banco
de produção. 200 nas duas, com o par certo na resposta.

⚠️ **`.env` aponta para o banco de TESTE por padrão**, não para produção como
o CLAUDE.md diz: `src/db-url.js` só escolhe `DATABASE_URL` com
`NODE_ENV=production` ou sem `DATABASE_URL_TESTE`. A primeira rodada do teste
voltou com condomínios de demonstração ("Ed. Aurora") e quase passou por
"nenhuma linha desse condomínio".

⚠️ **A linha nova nasceu com `opacity: .8` e reprovou contraste (3,26:1).** O
painel é `rgba(255,255,255,.14)` sobre `--chapa` — fundo efetivo rgb(40,49,84)
—, e opacidade compõe contra ele, comendo o token. `--text-dim` sem opacidade:
**6,22:1**. Lição curta: **para apagar texto, trocar de token, nunca baixar a
opacidade.**

Verificado em tela na prévia `/dev/_orcamentos-preview.html` a 1920px, nas duas
abas, com a fixture ganhando `condominio_razao_social` — Aurora Paulista com os
dois campos **iguais** de propósito, para cobrir o condomínio sem fantasia (a
linha não aparece nele). Console limpo.

📋 **Fica pendente:** chamados, O.S., contratos, relatórios, WhatsApp e
alertas ainda leem `c.nome` puro. Ver [roadmap.md](roadmap.md).

📋 **Achado não corrigido:** `.av-orc-pane-sub` mede **4,22:1** (`--muted`),
sob o piso de 4,5. Anterior a esta sessão, nas duas abas.

Detalhe em [painel-admin.md](../docs/modulos/painel-admin.md).

---

## Sessão 2026-09-01 (parte 2) — Ativos Técnicos: o plano que veio de fora

> ⚠️ **Nada foi implementado.** Esta seção é análise + plano, e o plano ainda
> depende de respostas que só o autor dos documentos pode dar (placar no fim).
> Registrado agora porque o censo do banco que o sustenta custou a fazer e não
> pode se perder.

**De onde veio:** o chefe do Pedro conversou com o Claude e mandou uma pasta
com o que ele chamou de três arquivos. São **dois documentos**: o
`Prompt_Mestre_Inventario_Ativos_General` em `.txt` e `.docx` é o **mesmo
conteúdo** (28 seções, só muda a formatação), e o
`Orientacao_..._com_Mapa_Visual.docx` é o resumo executivo dos mesmos pontos
mais um diagrama. **Horas depois chegou um terceiro, de verdade:**
`orientacao_inventario_tags_qrcode_general_v3.docx`, que respondeu duas das
perguntas em aberto, mexeu em duas e **contradiz o primeiro no padrão de TAG**
(ver abaixo). Os originais vivem em `Downloads/plano/` e em `Downloads/` —
**não estão versionados**.

**O pedido, em uma frase:** um módulo "ATIVOS TÉCNICOS" genérico onde bomba e
VRP são tipos do mesmo cadastro, com TAG + QR, hierarquia
`Cliente → Contrato → Sistema → Local → Ativo`, histórico imutável, medições,
checklist dinâmico por tipo, vínculo datado com contrato, SLA por contrato e
dois pilotos (bombas e 65 válvulas: 40 VRP + 20 alívio + 5 controladoras).

⚠️ **Quem escreveu nunca abriu o sistema.** Isso aparece o tempo todo: metade
do documento pede coisa que já existe, e o alerta central dele — *"não criem um
módulo de bombas e outro de VRP"* — avisa contra um erro que o sistema já não
comete (`equipamentos.tipo` é um campo, não uma tabela).

### O censo que mudou o plano (produção, 01/09/2026)

Leitura direta no banco de produção, só `count(*)`:

| | |
|---|---|
| Condomínios ativos | **87** |
| Contratos ativos | **83** |
| Orçamentos | **59** ← o que está de fato em uso |
| Ordens de serviço | **2** (1 finalizada — a primeira do técnico) |
| Chamados | 2 |
| **Equipamentos cadastrados** | **0** |
| Movimentações de equipamento | **0** |
| Planos de manutenção | 72 cadastrados, **0 ativos** |
| Reservatórios ativos | **0** |
| Usuários | 8 (4 técnico, 2 gerente, 1 admin, 1 operador) |

🔑 **O achado que destrava tudo: a Fase 12 inteira tem zero linhas.** Migrations
070/071/072, etiqueta QR, ficha `/e/:codigo` e bancada foram construídas e
**nunca usadas** — nenhuma etiqueta impressa (a `PUBLIC_BASE_URL` do roadmap
segue pendente), nenhuma bomba cadastrada. **Não existe retrofit.** Três "não
dá" viraram "dá": TAG legível, estados do ativo e checklist por tipo.

⚠️ O Pedro confirmou na conversa: *"estar em produção hoje não é problema"* — só
orçamentos estão em uso real, e um técnico acabou de fazer a primeira O.S.

### O que o documento pede e já existe

`equipamentos` (§5) · ficha por QR em `/e/:codigo` (§7) ·
`equipamento_movimentacoes` com snapshot do autor (§14) · `equipamento_fotos`
(§16) · orçamento com origem/resposta/execução (§17) ·
`ordens_servico.equipamento_id` (§21) · RBAC por papel (§25) · cadastro
genérico por tipo (§28). Detalhe em
[`../docs/modulos/equipamentos.md`](../docs/modulos/equipamentos.md).

### O que é novo e vale

**Local/Estação** (§4 — hoje `local_instalacao` é texto solto, e
*"Estação Redutora 04, shaft do 12º, atende do 12º ao 9º"* não tem onde morar),
**medições** (§15 — a O.S. tem um único `correntes JSONB`), **fonte do dado**
(§9), **contrato↔ativo** (§10), **dashboard** (§22), **relatório mensal**
(§24) e **triagem de reclamação de pressão** (§20).

### O que o v3 trouxe (e que reescreveu partes do plano)

- 🔑 **O inventário nasce no comercial, não no campo.** Quando entra um lead,
  a visita de levantamento (ou o próprio cliente) já dá condomínio, sistemas e
  **quantidade aproximada de conjuntos** — o bastante para criar o
  **pré-inventário**, gerar TAGs e preparar QRs. O técnico escaneia em campo,
  confirma e completa a ficha. Isso **encerra a pergunta 1** (ver placar) e
  muda o tamanho do piloto: não são 65 cadastros manuais, são 65 esqueletos
  criados de uma vez e preenchidos estação por estação.
- 🔑 **Divergência entre o informado e o encontrado é registrada, sem apagar o
  levantamento original.** É mais forte que o `fonte` da fase B: o valor do
  levantamento **continua existindo ao lado** do valor de campo. Entra como
  **par de campos**, não campo único.
- 🔑 **Apareceu um nível na hierarquia: o CONJUNTO.** `Sistema → Conjunto
  Motobomba → Componentes`, onde REC-01 agrupa bomba + motor + válvula de
  retenção + válvula de pé + registros + tubulação. Regra dele: *"nem todo
  componente precisa de TAG própria — componentes simples ficam vinculados ao
  conjunto; equipamentos relevantes podem virar ativos próprios sem perder a
  associação"*. No primeiro documento isso era a §19 ("preparar a arquitetura,
  não obrigar o uso"); no v3 é **requisito de primeira hora**. `ativo_pai_id`
  sai do "depois" e entra na fase A.
- **Piscina inteira é nova** — não estava em lugar nenhum do primeiro
  documento. Estação de tratamento com motobombas de **funções diferentes**
  (PIS-FIL filtragem, PIS-CIR circulação, PIS-AQU aquecimento) e **filtros com
  histórico próprio**: troca de areia/meio filtrante, data e próxima
  manutenção. Filtro vira tipo de ativo com plano próprio. Entram também vaso
  de expansão/hidropneumático (pressurização), trocador de calor e aquecedor.
- **Equipamento fora do escopo, registrado de propósito** (§1) — para explicar
  a instalação e **delimitar responsabilidade**. Vira `no_escopo BOOLEAN` +
  observação, e é a mesma preocupação da §8D do primeiro documento (a
  controladora de bomba não arrasta bomba, motor, quadro e automação).
  Barato e valioso.
- ⚠️ **Dois níveis de acesso pelo mesmo QR (§7) — conflita com a segurança de
  hoje.** Ele quer *consulta/inspeção visual* (identificação, status, última e
  próxima manutenção, sem editar) e *colaborador autenticado* (ficha completa,
  medições, fotos, peças, O.S., oficina). Hoje `/e/:codigo` exige login, e o
  nível de consulta implica alguém **sem login** escaneando — o zelador da §25.
  Dá para fazer, mas exige decidir **exatamente o que o nível aberto mostra**:
  se ele trouxer nome e endereço do condomínio, o código aleatório deixa de
  proteger o parque; se trouxer só TAG, tipo, status e datas de manutenção, é
  inócuo e resolve o caso. **Pergunta nova 2.**
- **Quadro/aviso técnico físico na estação de VRP** — placa com TAG, dados
  essenciais, última e próxima manutenção. Variante do PDF de etiquetas; ele
  mesmo classifica como etapa posterior.
- **"Futuramente telemetria"** aparece na abertura do v3 — o inventário
  puxando `reservatorios` para dentro. Nada decidido; anotado.

### ⚠️ A contradição de TAG entre os documentos

| | Documento 1 (§6) | Documento v3 |
|---|---|---|
| Formato | `VNT-BMB-001` | `REC-01`, `PIS-FIL-01`, `VRP-01` |
| O prefixo diz | **o que o objeto é** (BMB = bomba) | **a função no processo** (REC = recalque) |
| Código do cliente | sim | **não aparece** |

Não são a mesma regra. E o documento 1 exige TAG única e nunca reutilizada —
que `REC-01` não consegue ser, porque repetiria nos 87 prédios.

**Recomendação: juntar os dois** — `VNT-REC-01`, `VNT-PIS-FIL-01`. Única
globalmente (como o doc 1 exige) e nomeando a função (como o v3 quer, e é o
mais útil para o técnico). **Pergunta nova 1.**

### Decisões tomadas na análise

- **Estender `equipamentos`, não recomeçar.** O ciclo de oficina
  (retirada → bancada → orçamento → conserto → devolução) é conhecimento de
  negócio que os documentos **não mencionam uma vez sequer** — eles só enxergam
  o ativo instalado. Jogar fora para ganhar o nome "ativos" perderia isso.
  Na tela chamamos de **Ativos Técnicos**; no banco continua `equipamentos`.
- **`condicao` é coluna nova, separada de `status`.** São dois eixos: `status`
  = onde a bomba está (instalado/oficina/pronto); `condicao` = qual o papel
  dela (operacional/reserva/indisponível). Misturar quebra a bancada.
- **"Sistema Técnico" vira campo, não tabela.** Com 87 clientes, uma tabela
  intermediária só para guardar a palavra "recalque" adiciona join em toda
  consulta sem responder nada que a coluna não responda. Se um dia precisar de
  vigência ou responsável próprio, vira tabela — a coluna não impede.
- **Um agrupador só para estação e conjunto.** O v3 usa "estação" como
  agrupador de VRP e "conjunto" como agrupador de motobomba, e no §5 diz que
  *"a estação pode funcionar como agrupador técnico"* — é o mesmo papel com
  dois nomes de campo. Uma tabela com `tipo` (estação · conjunto · casa de
  bombas · shaft) evita duas tabelas gêmeas.
- ❌ **O QR sequencial do doc 1 (`/ativos/{id}`) não entra.** A ficha revela
  endereço e histórico de cliente; URL adivinhável expõe o parque inteiro a
  quem tem um navegador. É a razão de o `codigo` ser base32 aleatório de 8
  caracteres, e ela não mudou. **TAG e código convivem**: TAG é o que se lê,
  código é o que se escaneia. ⚠️ O nível aberto do v3 mexe nisso — ver acima.
- ❌ **Renomear a tabela para `ativos`** — barato no banco (zero linhas), caro
  no código (routes, services, admin, app, ficha, PDF de etiqueta). Só o nome
  na tela muda.

### As fases

- **A — Fundação** (`migration 081`): em `equipamentos`, `tag VARCHAR(30)
  UNIQUE`, `sistema`, `agrupador_id`, **`ativo_pai_id`** (o componente pendurado
  no conjunto), `funcao` (principal/reserva/jockey/auxiliar/filtragem/
  circulação/aquecimento), `condicao`, **`no_escopo BOOLEAN`** +
  `escopo_observacao`, `especificacoes JSONB` (os campos que mudam por tipo,
  §8A–8D do doc 1 e §3–§5 do v3) e
  `substituiu_id`/`substituido_por_id`. Nova tabela **`ativo_agrupadores`**
  (estação · conjunto · casa de bombas · shaft). Em `condominios`,
  **`codigo_curto VARCHAR(5) UNIQUE`** (VNT, STA) — insumo da TAG, e são 87
  prédios para apelidar. Tipos novos: `vrp`, `alv`, `vcb`, `filtro`,
  `vaso_expansao`.
  ⚠️ **`ativo_pai_id` não é opcional nesta fase** (mudança trazida pelo v3): o
  conjunto motobomba é como o inventário de bomba nasce, não um refinamento
  futuro.
- **B — Medições e pré-inventário** (`migration 082`): **`ativo_medicoes`** —
  `ativo_id`, `os_id`, `parametro`, `valor`, `unidade`, `momento`
  (antes/depois/inspeção), **`fonte`** (levantamento / encontrado em campo /
  placa / projeto / fabricante), `instrumento`, `tecnico_id`, `foto_id`.
  O `fonte` é o campo mais barato e mais valioso dos documentos: impede que
  *"6,1 bar medido numa terça"* vire *"pressão de projeto"* seis meses depois.
  ⚠️ **O valor do levantamento não é sobrescrito pelo de campo** — os dois
  coexistem, e a divergência é o dado (regra do v3 §2).
- **C — Tipos e checklist por definição:** `OS_TIPOS` e `OS_EQUIPAMENTOS` são
  duas listas fixas dentro de `app/public/app.js`; viram **definição por tipo
  de ativo no backend** (campos + checklist + medições esperadas), servida por
  endpoint e consumida pelo app e pelo admin.
  ⚠️ **Com 1 O.S. finalizada no sistema inteiro, esta é a janela.** Daqui a
  seis meses é retrabalho em documento assinado pelo cliente.
  ⚠️ **Regra §8D, específica e importante:** válvula controladora de bomba no
  contrato **não** arrasta bomba, motor, quadro, inversor e automação para o
  escopo. O checklist dela é hidráulico — o sistema não pode pedir teste
  elétrico de equipamento que não é nosso. Vira regra no código, não no
  treinamento da equipe. É a mesma ideia do `no_escopo` da fase A.
- **D — Contrato ↔ sistema** (`migration 083`): **encolheu por causa do v3.**
  O §1 é explícito: *"o contrato define os sistemas e serviços cobertos; o
  inventário descreve tecnicamente o que existe"* — a cobertura é **por
  sistema**, não equipamento a equipamento. Então `contrato_sistemas` +
  `no_escopo` no ativo, em vez da `contrato_ativos` datada que eu tinha
  planejado. **Ainda depende da pergunta 3** (a cobertura muda no meio da
  vigência?): se mudar, as datas voltam.
- **E — Planos por tipo de ativo:** `planos_manutencao` ganha `tipo_ativo` e
  `ativo_id`. Os 72 planos existentes são por condomínio e estão **todos
  desligados** desde 04/08 — não há nada rodando para quebrar. É o que permite
  a §12: bomba mensal; VRP com monitoramento mensal + rodízio semestral +
  preventiva anual + revisão ampliada em ~36 meses; **e o filtro de piscina,
  cuja troca de meio filtrante tem periodicidade própria** (pergunta nova 3).
- **F — Dashboard (§22) e relatório mensal (§24):** o dashboard é consulta
  sobre o que A–E criaram (barato depois, impossível antes). O **relatório
  mensal é módulo inteiro**, não subproduto — depende da pergunta 7.
- **G — Triagem de reclamação de pressão (§20):** só depois de haver VRP
  cadastrada e histórico de medição. A regra dele é boa: *uma reclamação
  isolada não condena a válvula*.

**Começar por A + B + C** — é o menor conjunto que já vale sozinho: o comercial
cria o pré-inventário, a etiqueta sai com a TAG certa, o técnico escaneia na
estação, preenche o checklist do tipo e lança montante/jusante/setpoint antes e
depois.

### ⏳ Placar das perguntas ao autor

**Respondidas pelo v3:**

1. ✅ **A etiqueta nasce com nome ou em branco?** — **os dois.** TAG preparada
   no pré-inventário é o padrão; etiquetas genéricas de contingência vão na van
   para o ativo inesperado (v3 §6). O sistema já sabe imprimir a segunda; falta
   a primeira.
5. ✅ **Quem cadastra as 65 válvulas e com que dado?** — o comercial cria o
   esqueleto no levantamento; o técnico completa em campo pelo QR (v3 §2).

**Respondidas pela metade:**

3. 🟡 **O contrato cobre o prédio inteiro ou equipamento por equipamento?** —
   o v3 diz que a cobertura é **por sistema** e que equipamento fora do escopo
   é registrado com essa marca. Falta saber **se muda no meio da vigência** —
   é o que decide se `contrato_sistemas` precisa de `inicio_em`/`fim_em`.
6. 🟡 **Um exemplo real de um prédio inteiro.** O v3 dá a estrutura
   (REC-01/02, PRE-01/02, PIS-FIL-01, VRP-01 a 04), não um prédio com nome.
   Continua valendo: é com um caso real que se confere se a estrutura aguenta.

**Sem resposta:**

2. ⏳ **Quem define as siglas dos 87 condomínios** — sugestão automática com
   revisão, ou lista à mão? ⚠️ Fica em suspenso até a pergunta nova 1: se a TAG
   não levar o código do cliente, a sigla pode nem ser necessária.
4. ⏳ **P1–P4 de bomba e P1/Programável de VRP são prazos diferentes ou a mesma
   urgência com outro nome?** Define se `sla_definicoes` precisa deixar de ser
   global. ⚠️ Lembrar que o **SLA de chegada nunca saiu do papel** (028) — há
   política sem uso antes de criar política nova.
7. ⏳ **O relatório mensal já existe em algum formato?** Se existe, pedir **um
   preenchido de verdade** — gerar aquilo, não uma versão nova que ninguém
   pediu.
8. ⏳ **As preventivas novas substituem os 72 planos antigos ou convivem?**

**Novas, nascidas do v3:**

9. ⏳ **A TAG leva a sigla do condomínio?** O doc 1 diz que sim
   (`VNT-BMB-001`), o v3 desenha sem (`REC-01`) — e sem ela a TAG repete nos 87
   prédios, contra a regra de unicidade do próprio doc 1. Sugestão na mesa:
   `VNT-REC-01`.
10. ⏳ **O QR aberto (sem login) mostra o quê, exatamente?** Com nome e endereço
    do condomínio, quem fotografar uma etiqueta vê dados do cliente. Só com
    TAG, equipamento, status e datas de manutenção, resolve o zelador sem
    expor nada.
11. ⏳ **Filtro de piscina tem plano de manutenção próprio** (troca de areia com
    data e próxima), ou entra junto com a preventiva da estação?

---

## Sessão 2026-09-01 — A tela de login do app trocou o âmbar pelo Chapa

**Pedido do Pedro:** "podemos colocar a tela de login do app igual à tela de
login dos PWA hoje?" — e, depois de eu apresentar as duas opções, **"só o
visual mesmo"**.

**O que existia:** o app abria num cartão escuro centrado, âmbar `#f0b014`,
com filete HUD animado no topo e anel de varredura no splash. O comentário no
`index.html` dizia *"visual idêntico ao site"* e estava **desatualizado desde
25/08**, quando o `/login` foi redesenhado.

**O que foi feito:** `app/public/login.css` (novo, ~19 KB) porta o mundo Chapa
para splash, login e código; os blocos de auth saíram do `app.css` (281 linhas
removidas, faixas conferidas linha a linha antes do corte). Assets embarcados:
Archivo × 2, Martian Mono e `reservatorios.jpg`. APK 5,8 → **6,17 MB**.

⚠️ **O QUE NÃO FOI FEITO, E É A PARTE QUE IMPORTA GUARDAR.** O mecanismo
continua **e-mail + senha juntos** no `POST /auth/login`. O PWA hoje pergunta
só o e-mail e deixa o `/auth/metodo` escolher entre senha (equipe) e
`/auth/codigo` (síndico). **O app não chama `/auth/codigo` em lugar nenhum** —
então quem não tem senha não entra por ele, e o `abrirTelaCliente()` que já
existe no app espera por gente que não consegue chegar nele.

Isso foi levantado ANTES de escolher, com a evidência medida em produção: **não
há nenhum usuário `cliente`** (1 admin, 2 gerentes, 1 operador, 4 técnicos,
todos com senha). Ou seja, é buraco sem vítima **hoje**; ele abre no dia em que
o primeiro síndico for cadastrado. O Pedro escolheu o visual com isso na mesa.
**Fechar é portar o fluxo (opção B), não repintar de novo.**

⚠️ **Quatro adaptações que o porte exigiu** — nenhuma é gosto, todas têm causa:

1. **Sem `color-mix()`** — roda no WebView do aparelho; num Chrome anterior ao
   111 a declaração cai **inteira** e o anel do botão secundário some sem
   nenhum outro sintoma.
2. **Caminhos relativos** — no APK a origem é `https://localhost` (esquema do
   Capacitor). Um `/static/...` copiado do PWA dá **404 mudo**.
3. **`:active` junto de `:hover`** no varrimento do botão — `:hover` não existe
   em toque; sem isso o único momento de movimento da tela nunca dispararia no
   aparelho onde ela roda.
4. **Layout empilhado, sem o grid de 2 colunas** — a superfície é sempre um
   celular.

⚠️ **A frase da faixa da marca não foi portada, de propósito.** No PWA ela diz
"O nível dos **seus** reservatórios…", escrita para o **síndico**. Quem abre
este app é o **técnico**: os reservatórios não são dele. Escrever uma para ele
é **copy nova = decisão do Pedro**, e está em aberto.

⚠️ **Uma linha de copy foi escrita por mim e precisa de veredito:** o subtítulo
`"Use seu e-mail e senha da General."`, que substitui o "Digite seu e-mail para
continuar." do PWA (que descreve o fluxo que o app não tem). Se não servir, é
troca de uma linha.

**Contraste:** o placeholder do PWA dá **3,11:1** e reprova o piso de 4,5:1.
No app virou `#6b7693`, **4,53:1**. **O PWA segue com o defeito** — é tarefa
própria, não foi tocado.

**Verificado renderizando** a 390×844 e 360×640 com valores computados e
`innerText` (não screenshot): sem rolagem horizontal, foto e fontes em 200,
h1 15,6:1 · subtítulo 6,8:1 · campo 18,6:1 · placeholder 4,53:1, todo alvo de
toque ≥ 44px. O link do WhatsApp media **39px** e cresceu por padding com
margem negativa — desenho igual, área maior.

⚠️ **Dois 404 ANTERIORES a este trabalho, e não corrigidos:**
`/app/manifest.json` e `/static/favicon.png?v=3`, no `<head>` do
`app/public/index.html`. São caminhos absolutos que só resolvem quando o
Express serve o app em `/app`; **no APK empacotado eles falham sempre**. Um
`href` relativo funcionaria nos dois casos. Não mexi porque está fora do
pedido — decisão do Pedro.

**Detector da skill:** dois achados, os dois falso positivo. A faixa listrada
de 6px é a assinatura de limite do Chapa (a mesma da base do hero da landing),
não "borda de destaque em card"; e os 23 travessões estão em **comentários** de
HTML — a copy visível não tem nenhum.

**Nada de backend, nada de migration, nada no `sw.js`** (o app não registra
service worker). **Só chega no técnico com APK novo** — o de hoje já está
gerado e verificado por dentro.

---

### 2ª rodada — a tela de fim de O.S.

**Relato do Pedro:** depois de finalizar a O.S. sobra o "Baixar PDF", que ele
quer fora, e *"lá embaixo confirmar e finalizar O.S., que é um botão que não
faz sentido já que já foi finalizado, inclusive acho que nem funciona"*.

**O palpite dele estava certo, e a causa é boba:** havia **duas**
`.td-cta-bar` no `index.html`, e `mostrarOSSucesso()` fazia
`querySelector(".td-cta-bar")` — que pega a **primeira do documento**, a da
tela de detalhe do chamado. Como aquela já é `[hidden]`, e `[hidden]` é
`!important` (`app.css:96`), a linha **não fazia nada**. E o botão realmente não
funcionava: chamava `finalizarOS()` numa O.S. já fechada, que o backend recusa.

⚠️ **Um terceiro defeito da mesma família, não relatado:** o card do
timer/progresso também era escondido e **nunca restaurado** — sumia de **toda
O.S. seguinte** até o app ser reaberto.

⚠️ **A lição que vale além deste caso:** a correção não foi trocar o seletor.
Foi mudar **onde** o restauro acontece. As peças escondidas moram no
`index.html` e são reusadas por toda O.S.; restaurar no handler do "Voltar pra
minha lista" não bastava porque o cabeçalho tem uma **segunda porta** (a seta
`#osBack`). O restauro foi para a **entrada** (`abrirFormularioOS`), onde
nenhuma rota de saída o contorna. **Tela que esconde peça compartilhada
restaura na entrada, não na saída.**

A barra ganhou `id="osCtaBar"` — mira por id mata a ambiguidade de vez.

**`baixarPdfOS()` ficou sem chamador, de propósito e marcada como tal.** Ela
carrega a integração nativa de salvar/compartilhar (Filesystem + Share do
Capacitor); religar é uma linha. **Apagar de vez é decisão do Pedro** — está
em aberto.

**Verificado em `?demo=tecnico`** (sem rede), 390×844, quatro passos: O.S.
aberta → finalizada → **saída pela seta, não pelo botão** → O.S. seguinte com
barra e timer de volta. Zero erro de JS. APK novo gerado e conferido por
dentro (6,17 MB).

---

### 3ª rodada — o app do técnico entra no Chapa (etapa 1 de 4)

**Pedido do Pedro:** abrir o app no navegador e, com a maturidade de front dos
painéis do cliente e do operador, "trazer o front do app próximo a eles".
Depois, no meio da conversa: **"cliente no app não existe, se quiser ignorar ou
apagar fique à vontade"** e **"pode cortar"** (o placar de 4 números).

⚠️ **PARE AQUI — FALTAM AS ETAPAS 2, 3 E 4.**

| Etapa | O que | Status |
|---|---|---|
| 1 | Tokens do `:root` + **lista de chamados** | ✅ |
| 2 | **Detalhe do chamado** | 📋 |
| 3 | **Formulário da O.S.** | 📋 |
| 4 | **Conta e Roteiro** | 📋 |

As telas 2 a 4 **já mudaram de paleta** (herdam o `:root` novo) mas mantêm a
composição Mission Control. Elas não estão quebradas — foram medidas —, só não
foram recompostas. O detalhe ainda tem a barra colorida de 3px nos cabeçalhos
de seção e pills arredondados; é o mesmo trabalho já feito no item da lista.

⚠️ **A LIÇÃO QUE VALE PARA AS PRÓXIMAS TRÊS:** ao recompor uma tela, **remova
os blocos superados do `app.css`** em vez de sobrescrever. Três vezes numa
sessão uma regra velha venceu a folha nova em silêncio:

1. `.ch-row-mob[data-pri="p1"]::before` (0,2,1) contra a chapa de duas camadas
   (0,1,1) — a cor da prioridade pintou o **item inteiro**. Eu tinha reusado o
   pseudo-elemento que antes era o filete de 3px.
2. `#tcRefresh` — o único seletor por **ID** da tela (1,0,0), devolvendo a caixa
   arredondada e um alvo de 30px numa tela toda em 44.
3. Remapear `--font-mono` para Martian Mono transbordou o cabeçalho da O.S. em
   22px e cortou o selo. **Martian é bem mais largo** que o `ui-monospace` que o
   token carregava, e ele é usado por telas ainda não recompostas. Diagnosticado
   **desligando a folha nova no navegador e remedindo**: com ela +22, sem ela
   −19. Fica a técnica: `styleSheets[...].disabled = true` responde "isso é meu
   ou já era assim?" em segundos.

⚠️ **O placar saiu da LISTA, não do ROTEIRO.** As duas telas usam a mesma
`.tec-kpi-strip` de propósito ("pra lerem como irmãs"). Na lista dois dos quatro
números repetiam os contadores das abas logo abaixo; no Roteiro são Prédios ·
Serviços · Atrasadas · Em curso, que não se repetem — **não é o mesmo defeito**.
A regra de esconder está em `#tcKpiGrid`. Decidir o Roteiro é a etapa 4.

**Três defeitos estruturais do item, nenhum de paleta:** saiu o "side-tab" de
3px; a **prioridade virou texto** (existia só como cor, contra a regra do
DESIGN.md de que estado nunca aparece sem rótulo escrito); e **só a prioridade
preenche** — categoria virou etiqueta gravada, status virou selo de fio.

**Em aberto, decisão do Pedro:** apagar as ~7 telas de `cliente-*` do app
(markup + CSS + JS). Ele autorizou ("fique à vontade"), mas eu não misturei
com o redesenho — diff grande de exclusão junto de recomposição vira commit
impossível de revisar. Fica como passo próprio.

**Como ver:** `?demo=tecnico` num `<iframe>` de 390px. O Chrome desta máquina
não obedece resize — mesma nota da prévia do operador, lá em cima.

---

### 4ª rodada — o app fecha no Chapa, e a placa é clara

Entraram as etapas 2, 3 e 4 (detalhe, O.S., Conta/Roteiro) mais um passe de
polimento. **No meio, o Pedro corrigiu a direção** mandando a tela de
orçamentos do cliente: *"leve em consideração esse tipo de tela, com palavras
em amarelo, e campos brancos"*.

⚠️ **A LIÇÃO QUE MAIS IMPORTA DESTA SESSÃO — A PLACA É CLARA.** Eu tinha
montado placa **escura sobre campo escuro** nas quatro etapas. O DESIGN.md já
dizia o contrário, e eu li errado: o marinho é **MATERIAL**, e a leitura densa
vai em **placa clara pousada** sobre ele. O `.orc-item` do `cliente.css` é o
molde: `--chapa`, anel `inset 1px --fio-esc`, chanfro 14px, tinta `--tinta`,
selo amarelo preenchido com tinta marinho. **Se for recompor mais alguma tela
deste sistema, comece por aí.**

⚠️ **O mecanismo:** a placa **redeclara os tokens de tinta localmente**, então
as regras de dentro (`var(--text)`, `var(--muted)`…) viram tinta escura
sozinhas. A contrapartida é a Regra do Preenchimento Cru: **fundo de selo usa
o token CRU** (`--amarelo`/`--vermelho`/`--verde`, que não flipam), **texto e
borda usam o semântico** (que flipa para a família `-t`). Sem isso o selo P4
sai `#414f74` sobre `#414f74`.

⚠️ **Uma palavra em amarelo por tela, e só sobre marinho.** Sobre placa clara
o amarelo não é tinta. Na lista ela vive no estado vazio ("Você está **em
dia**") — e a linha de apoio **deixou de ser âmbar** por causa disso.

⚠️ **Emoji não faz papel de ícone** (pedido do Pedro, e a skill proíbe). Duas
pegadinhas: um `<option>` aceita **só texto**, então o ícone de ordenação teve
de sair de dentro do `<select>`; e os SVGs herdados traziam
`stroke-linecap="round"` como **atributo** — atributo de apresentação perde
para CSS, então **uma regra** endireitou a junta de todos de uma vez.

**Outros achados:** o botão "A caminho" era **estilo inline** no `app.js`
(inline vence qualquer folha) e virou classe; `opacity:.5` no desabilitado
deixava o CTA ilegível e virou anel apagado + interior marinho (9,6:1);
`.tc-empty-sub` tinha `!important` no `app.css` para vencer `.tc-empty p`, que
é problema de seletor e não de prioridade.

**Verificado:** 4 telas × 2 larguras, valores computados — sem rolagem
horizontal, sem cabeçalho transbordando, nenhum alvo < 44px, zero erro de JS,
nada abaixo de 4,5:1. Detector: **zero achados**. APK 6,19 MB.

📋 **Continua em aberto:** apagar as telas `cliente-*` (o Pedro autorizou; não
misturei com o redesenho), os emojis que sobraram nelas e no `home`, e **ver o
app logado com dado real** — tudo foi conferido em `?demo=tecnico`.

---

### 5ª rodada — o "Mais próximos" mentia

Pedido do Pedro: *"veja a funcionalidade e a visibilidade do 'mais
próximos'"*. Ele achou mais dois defeitos na sequência, olhando a tela.

⚠️ **O CONTROLE MENTIA, E ERA O CASO COMUM.** `ordenarChamados` condicionava o
ramo de proximidade a `TC.geo`; sem GPS caía no `else`, que é **ordenação por
data** — com o controle ainda escrito "Mais próximos" e nada avisando. O GPS
**só opera das 8h às 18h**, então **toda abertura fora do expediente** caía
nisso, além de todo aparelho sem a permissão (que é quase todos). A queda agora
é para **prioridade** (data é ordem arbitrária para quem está na rua) e
`#tcAvisoOrdem` aparece dizendo o que houve, com o conserto num toque.

⚠️ **`<option>` era branco sobre branco** — o app nunca estilizou `option` nem
declarou `color-scheme`. **Defeito antigo, não do redesenho.** E não dá para
resolver com `color-scheme: dark` na raiz: os selects de ordenação vivem sobre
marinho, o `.os-select` vive dentro da placa clara. Um global acertaria um e
quebraria o outro.

⚠️ **A LIÇÃO DA RODADA — sobrescrita de pseudo-elemento herda o que você não
redeclara.** A barra amarela da aba ativa já era centrada por
`transform: translateX(-50%)` no `app.css`. Minha regra sobrescreveu `left`,
`width` e cor e pôs `margin-left: -13px` **sem zerar o transform**: a barra
levou os dois deslocamentos e saiu uma largura inteira à esquerda.

⚠️ **E a minha medição não pegou.** Eu conferi `left` e `margin-left`, somei,
deu centrado, e dei por bom — sem olhar o `transform` herdado. Quem viu foi o
Pedro. **Medir só as propriedades que você escreveu não mede nada.** A
verificação agora soma `left + margin-left + transform` e compara com o centro
do ícone.

**Verificado:** 4 telas × 2 larguras, tudo verde, detector zerado.

---

### 6ª rodada — a O.S. do subsolo para de evaporar (etapa 1 de 4)

Pergunta do Pedro: dá pra terminar a O.S. sem internet e o app enviar depois?
"muitas vezes a O.S. é feita em subsolo". A resposta era **não, e pior: o app
perdia o que já tinha sido digitado**.

⚠️ **O DEFEITO:** `OS.pendingPatch = null` rodava **antes** do `try` em
`_osEnviarPatchPendente`. Falhou o PATCH, o acumulado era **descartado**. E nada
gravava rascunho — o digitado vivia só em memória, e `sairFormularioOS` zera
`OS.data`. Sair da tela ou o Android matar o app levava a O.S. inteira.

**Etapa 1 (feita):** rascunho em `localStorage` por id de O.S., gravado ANTES de
tentar a rede; o patch volta pra fila quando falha; reabrir aplica por cima do
`GET` e reenvia sozinho; some quando o servidor confirma.

⚠️ **A distinção que não existia: rede vs servidor.** O `api()` estourava o
mesmo `Error` nos dois casos. Guardar um 400 numa fila seria reenvio infinito em
silêncio. Agora `err.httpStatus` marca o que veio do servidor — o `fetch`
estoura `TypeError` sem rede e nem chega lá, então **ausência de `httpStatus` =
falha de rede**. Use `ehFalhaDeRede(err)`.

⚠️ **Falta de sinal deixou de ser vermelho.** Virou linha âmbar. Quem trabalha
em subsolo veria vermelho o dia inteiro e aprenderia a ignorar o aviso.

⚠️ **A assinatura é o único campo grande** e é a primeira a sair se a cota do
`localStorage` (~5 MB) estourar — o rascunho é regravado sem ela e a reabertura
manda refazer. Perder a assinatura é melhor que perder o formulário.

⚠️ **O `.catch()` no debounce.** `_osEnviarPatchPendente` relança de propósito
(o `finalizarOS` aborta com isso), mas o debounce não pegava: cada campo
digitado offline virava promessa rejeitada. **Só apareceu no teste**, não na
leitura do código.

📋 **FALTA — e o técnico precisa saber disso:** fotos, envio da assinatura e
**finalizar** continuam exigindo rede. Fotos exigem IndexedDB (base64 não cabe
em localStorage). Finalizar offline exige **backend**: `finalizada_em = NOW()`
registraria a hora da sincronização, não a do serviço — e isso é o SLA.

**Testado com a rede caindo e voltando de verdade** (o modo demo NÃO serve:
`IS_DEMO` curto-circuita justamente esse caminho): app fechado e reaberto, três
campos voltam, um PATCH leva os três, rascunho apagado. E o 400 do servidor
aparece em vermelho sem virar fila.

---

### 7ª rodada — fotos e assinatura no IndexedDB (etapa 2), e o buraco da etapa 5

A pergunta do Pedro — *"no final de todas as etapas meu pedido vai ser
realizado, ou vamos continuar perdendo assinatura e foto?"* — corrigiu duas
coisas que eu tinha dito errado:

⚠️ **1. Eu exagerei o risco da assinatura.** ~120 KB contra ~5 MB de cota =
**3%**. Ela sobrevivia à etapa 1 normalmente; o descarte era rede de segurança,
não caminho comum. **Não inflar risco** — ele decide com base no que eu digo.

⚠️ **2. A etapa 2 tinha de ser maior do que eu descrevi.** Eu disse "fila de
fotos"; o certo era mover **tudo que é grande** para o IndexedDB (fotos E
assinatura), que é o que faz o problema de cota sumir em vez de ficar
administrado.

**DOIS ARMAZÉNS, e a razão é durabilidade:** `localStorage` para os campos
(escrita **síncrona** — o Android mata o app sem avisar, e campos mudam a cada
tecla), IndexedDB para assinatura e fotos (assíncrono, mas cabe muito mais).

⚠️ **A foto pendente APARECE na tela.** Escondida, o técnico tira de novo
achando que perdeu e a O.S. sai com duplicata.

⚠️ **`Number(card.dataset.fotoId)` teria quebrado tudo** — id local é string,
`Number("loc_…")` é `NaN`, o filtro não remove e o DELETE vai para `/fotos/NaN`.

⚠️ **Uma foto por vez, e o laço PARA no primeiro erro de rede.** Base64 no corpo
+ limite de 8 MB do `express.json`. Parar também preserva a ordem.

⚠️ **`finalizarOS` descarrega a fila antes de fechar e BARRA se sobrar foto.**
O backend recusa envio em O.S. finalizada — fechar antes deixaria a foto órfã.

📋 **A ETAPA 5, que o Pedro levantou e eu não tinha nomeado:** se a O.S. for
finalizada/fechada do outro lado enquanto ele está offline, a fila chega e **não
tem onde pousar**. Precisa de caminho definido. **É a diferença entre "não
perde" e "não perde nunca".** Registrada no roadmap.

⚠️ **Limite que nenhuma etapa remove:** desinstalar o app ou limpar o
armazenamento leva o rascunho. É local, **não é backup** — não prometer isso.

**Verificado com 20 checagens**, rede caindo e voltando, app morto e reaberto.
Faltam a etapa 3 (finalizar offline — **exige backend**) e a 4 (abrir offline).

---

### 8ª rodada — a O.S. fecha no subsolo (etapa 3, migration 081)

✅ **Migration 081 aplicada em teste e em PRODUÇÃO** (01/09/2026), rodada pelo
Pedro **antes** do deploy do código. Essa ordem não é zelo: o código desta
rodada **escreve** em `ordens_servico.sincronizada_em`, e o backend subindo antes
da coluna existir quebraria **toda** finalização de O.S., não só as offline.
⚠️ A tentativa automática foi barrada pelo classificador de permissão — mudança
de schema em produção passa pelo Pedro, e está certo assim.

**O que entrou:** o técnico finaliza a O.S. sem sinal e ela sobe sozinha.

⚠️ **O RISCO REAL NÃO ERA FECHAR OFFLINE, ERA O SLA.** O `finalizar` gravava
`finalizada_em = NOW()`, e o mesmo `NOW()` fechava o chamado e calculava o
`tempo_resolucao_seg`. Uma O.S. resolvida em 40 min no subsolo e sincronizada 3h
depois entraria no SLA **como 3h40**. Agora o app manda o horário e o backend usa
esse instante nos dois lugares.

⚠️ **`sincronizada_em` existe porque o horário passa a vir do relógio do
celular.** `ordens_servico` **não tem `atualizado_em`** — sem a coluna não haveria
rastro nenhum de que aquele valor não veio do servidor.

⚠️ **Horário inválido NÃO recusa o envio** (cai para `NOW()`). Recusar prenderia
o trabalho do técnico na fila do aparelho para sempre.

⚠️ **`$n` repetido com cast em TODOS os usos** — valor de coluna E dentro de um
`EXTRACT`. É o 42P08 do CLAUDE.md, recusado no PARSE. **A rota foi exercitada de
verdade** (Express + JWT + fixtures no banco de teste), porque `node --check` não
pega isso.

⚠️ **ORDEM OBRIGATÓRIA: campos → fotos → finalizar**, e as funções **recebem o
`osId`** em vez de olhar `OS.data` — o técnico pode ter fechado três O.S. antes
de o sinal voltar, e nenhuma está aberta na tela.

⚠️ **A marcação "Aguardando envio" na lista estava dentro do `try` do
carregamento** — e é justamente no subsolo que o `GET` falha, então ela só
apareceria quando já não fosse necessária. O técnico veria o chamado que acabou
de fechar como "Em atendimento" e refaria o serviço. Passou para o `finally`.
**Achado no teste, não na leitura.**

⚠️ **A tela de conclusão não diz "chamado fechado" enquanto está na fila.** Ele
juraria que enviou.

**Verificado:** 15 checagens na rota (incluindo `tempo_resolucao_seg` = 3601s,
contando até o serviço) + 17 no app (ordem observada: patch → foto → finalizar).

Faltam a **etapa 4** (abrir a O.S. offline) e a **5** (O.S. fechada do outro lado
enquanto o técnico estava sem sinal).

---

### 9ª rodada — o app abre no subsolo (etapa 4) e a marca do cabeçalho lê

**Etapa 4 de 5.** As leituras passam por `apiComCache(path)`; a resposta vai
para o IndexedDB e, **só em falha de rede**, é servida de volta.

⚠️ **A PRÉ-CARGA É O QUE FAZ FUNCIONAR.** Cachear só o que ele já abriu não
resolveria nada — o problema é abrir, no subsolo, a O.S. que ele **ainda não
tinha aberto**. Depois de cada carga da lista com rede, o app busca em segundo
plano o detalhe de cada chamado aberto e, quando a O.S. existe, ela e os
equipamentos.

⚠️ **A CHAVE DO CACHE É O PRÓPRIO CAMINHO.** Chave inventada à parte abre espaço
para descasamento silencioso — **e eu caí nele**: pré-carreguei `/chamados/:id`
enquanto a tela lê `/chamados/meus/:id`. O cache existiria e nunca seria achado.

⚠️ **`IDB_VERSAO` PRECISA SUBIR AO ACRESCENTAR STORE.** O `onupgradeneeded` só
dispara com versão maior que a gravada no aparelho. Sem o bump, quem já abriu o
app não ganha o store — e a falha é **silenciosa**: a transação estoura, o
`.catch()` engole, e o técnico fica sem cache sem nada na tela.

⚠️ **Só falha de rede cai para o cache.** 403/404 é resposta legítima — servir
dado velho esconderia, por exemplo, um chamado reatribuído.

⚠️ **Um aviso só na tela, priorizado.** Sem sinal os dois são verdadeiros (cache
E GPS mudo); duas barras âmbar empilhadas são metade da atenção, não o dobro.

📋 **O QUE A ETAPA 4 NÃO RESOLVE — e é a pergunta que vai voltar:** **começar um
atendimento novo**. A O.S. nasce de `POST /chamados/:id/iniciar-atendimento`, e
todo o resto depende do id que ele devolve. Offline exigiria id local +
reconciliação. **Na prática: tocar em "Iniciar atendimento" ainda com sinal**
(na rua, na portaria); dali para baixo tudo funciona.

**A marca do cabeçalho estava errada** (apontado pelo Pedro): era o
`login-logo.png`, o lockup COM assinatura (3:1) — a 26px a assinatura sai com
~5px e vira borrão. Virou `logo-topo.png`, o wordmark (4,6:1), nos 12
cabeçalhos. O `operador.html` já documentava a regra. Lockup continua nas telas
de entrada, onde aparece grande.

**Verificado:** 20 checagens do fluxo offline + 12 de regressão das etapas 1 a 3
(a ordem segue campos → fotos → finalizar) + marca conferida no render.

📋 Falta a **etapa 5**: O.S. fechada do outro lado enquanto ele estava offline.

---

### 10ª rodada — "Failed to fetch" no subsolo (bug de campo do Pedro)

Relato: *"cliquei para preencher ordem de serviço sem internet e deu failed to
fetch"*. **Reproduzido antes de mexer**, e a reprodução achou um segundo
defeito, este meu.

⚠️ **A O.S. NASCE DEPOIS DA PRÉ-CARGA.** A lista carrega com sinal e a pré-carga
guarda o chamado — que naquele instante está `aberto`, **sem O.S. nenhuma**. Só
então o técnico toca "Iniciar atendimento", que **cria** a O.S. via POST. Ele
desce, toca "Preencher O.S.", e o `GET` não acha nada no cache.

Conserto: `iniciarAtendimento` cacheia a O.S. nova + o detalhe + os equipamentos
**no instante em que ela nasce** — que é exatamente quando ele ainda tem sinal
(está na portaria).

⚠️ **O SEGUNDO DEFEITO ERA MEU E NÃO APARECERIA EM TELA NENHUMA.** A lista faz
**polling a cada 30s**, e eu disparava a pré-carga em toda carga bem-sucedida:
até 12 chamados × 3 requisições a cada meio minuto — milhares por hora nos dados
móveis e na bateria do técnico. **Isso aparece na conta dele no fim do mês, não
num teste de tela.** Freio de 5 min; refresh manual ignora (quem atualiza está
prestes a sair). Medido: 4 polls = 4 requisições, não 4 × 20.

⚠️ **A LIÇÃO GERAL:** ao pendurar trabalho num caminho que já existe, olhe **com
que frequência esse caminho roda**. `carregarMeusChamados` parecia "a carga da
lista"; é também um timer de 30 segundos.

---

### 11ª rodada — a fila só subia se o navegador avisasse (e ele não avisa)

Relato do Pedro **na terceira instalação**: finalizou a O.S. offline, voltou
para a lista, ligou a internet, e continuou "Aguardando envio".

⚠️ **OS ÚNICOS GATILHOS ERAM O EVENTO `online` E REABRIR A O.S.** — e o `online`
**não é confiável no aparelho**: no subsolo o rádio continua conectado
(`navigator.onLine` fica `true`) e só os dados não passam; quando voltam **não
há transição**, logo não há evento.

**Conserto:** cada carga bem-sucedida da lista (polling de 30s) descarrega a
fila. Uma chamada que deu certo é prova de rede melhor que qualquer flag. Mais
uma trava de reentrada (sincronizar recarrega a lista, que chama sincronizar).

⚠️⚠️ **A LIÇÃO É MINHA E É SOBRE MÉTODO DE TESTE.** Os testes das etapas 1 a 4
chamavam `_osSincronizarTudoPendente()` **à mão**. Eles provavam que a função
sincroniza — e **nunca que alguém a chama**. Ficaram verdes enquanto o app
falhava no bolso do técnico, três instalações seguidas. O Pedro pagou o preço
disso em deslocamento e paciência.

**REGRA DAQUI PARA FRENTE: teste de sincronização não pode invocar o
sincronizador.** Só toque de botão e o que dispara sozinho. Com essa regra, o
bug apareceu no primeiro segundo do teste novo.

📋 **Vale reler os outros testes deste caderno com essa lente** — em qualquer
lugar onde eu tenha chamado a função em vez de provocar o gatilho, o teste está
medindo a coisa errada.

---

## ✅ Aprovados: clicar no orçamento abre o chamado (31/08)

Pedido do Pedro na mesma mensagem do recorte do item. A tela dizia o que foi
autorizado e parava aí; agora **a linha inteira é um `<button>`** que abre um
chamado já vinculado ao orçamento (`chamados.orcamento_id`, migration 079),
com título e descrição pré-preenchidos a partir do próprio orçamento.

✅ **A migration 079 ESTÁ em produção** — conferido em 15/09/2026 lendo o
`information_schema` do banco de prod. Este bloco a deu como "só no banco de
teste" desde 31/08, e a doc é que ficou para trás.

### 5ª rodada: "Já foi feito", e o que é feito sai da lista (migration 080)

Duas mensagens do Pedro na mesma rodada: dar um jeito de marcar como executado,
e depois *"o que for marcado como feito precisa sair dessa tela, se não vai
ficar pra sempre e vai ficar tudo poluído"*. Os dois certos.

⚠️ **A parte que eu não podia cortar junto:** a marcação é de um clique e sem
confirmação, então o que sai PRECISA ter volta. Duas: a faixa com "Desfazer"
na hora (10s) e a linha "N já feitos · mostrar" no fim da lista, permanente.
Sem elas, um clique errado só se conserta no banco.

⚠️ **A faixa de aviso ganhou segunda voz.** Era vermelha sempre. Confirmar em
vermelho ensina o operador a não olhar para o vermelho — `--risco` é estado
crítico e não aparece por outro motivo.

✅ **Migration 080 em produção**, junto com a 079 — conferido em 15/09/2026.

### 4ª rodada: o "RECEBENDO · hh:mm" saiu da barra

O Pedro perguntou o que era. **A pergunta foi o achado.** A palavra
"RECEBENDO" era fixa (não mudava com o ponto vermelho), o texto de falha só
existia no `title` — hover, invisível no celular — e o relógio era a hora do
computador, não a da última atualização.

Ele: *"cara sinceramente eu tiraria"*. Saiu, e no lugar entrou uma faixa
vermelha que **só existe quando a tela parou de atualizar**, com a hora da
última carga de verdade.

⚠️ **A lição:** o indicador foi escrito com a regra certa ("silêncio e falha
não podem se parecer") e falhava nela. O sinal estava na COR de 7px e no
`title`; a palavra, que é o que se lê, estava presa no estado de sucesso. Ao
desenhar estado, a pergunta é *o que a peça DIZ quando dá errado*, não se ela
tem um estado de erro no código.

### 3ª rodada: a ajuda, e os prazos que já estavam errados

O Pedro pediu um botão de ajuda explicando P1–P4 e os prazos, e perguntou se
dava para ser dinâmico. Dava, e **era obrigatório**: ao buscar os números, os
que já estavam na tela não batiam com o banco — a dica dizia "P2 24–48h" e "P4
conforme agenda", e `sla_definicoes` tem 1440 (24h) e 14400 (10 dias).

`GET /operador/prazos` (novo) devolve os prazos + as faixas de nível, buscado
só quando o diálogo abre. Os números saíram das duas dicas, que apontam para a
tabela.

⚠️ **A lição:** eu ia escrever a ajuda copiando o texto que já estava na tela.
Se tivesse feito isso, teria transformado um erro discreto num erro
**autoritativo** — a tela que a pessoa abre justamente para tirar a dúvida.
Antes de documentar um número na interface, conferir a fonte dele.

⚠️ **Rota nova precisa de fixture em `_operador-preview.js`.** Sem ela a
chamada cai no `fetch` nativo com o token falso, toma 401 e o interceptador de
sessão derruba a prévia para o `/login`. Abrir a ajuda derrubava a tela.

⚠️ **E a prévia estava deslogando do sistema** — ver o changelog de 31/08. Ela
escrevia `token = "preview"` e ia embora; como é o mesmo origin do painel,
qualquer request real depois disso tomava 401. Eu culpei o `inatividade.js`
três vezes antes de o Pedro apontar o sintoma certo ("sempre que eu clico em
Aprovados a tela cai"). Agora ela empresta o storage e devolve no `pagehide`.

### 2ª rodada do dia: Aprovados foi para o registro de LEITURA

O Pedro pôs lado a lado o print da lista de orçamentos do painel do cliente e
esta tela e perguntou se estavam no mesmo nível. Não estavam. E ele nomeou o
que faltava melhor do que eu: *"existem palavras em amarelo, campos totalmente
em branco, coisas que quebram esse negócio monocromático"*.

**Placa clara por orçamento, manchete com a palavra "aprovados" em âmbar, selo
âmbar "PODE EXECUTAR", botão âmbar "Abrir chamado".** A pilha de metadados da
direita virou uma frase de rodapé, e a placa perdeu a segunda coluna.

⚠️ **A LIÇÃO, e é sobre mim:** eu tinha respondido a ele que a tela não podia
ir para o claro por causa d'A Regra da Superfície. Estava lendo a regra pela
letra ("placa clara é o que abre por cima") em vez de pelo motivo — que é
**não deixar placa clara disputando a tela com conteúdo marinho ao lado**.
Aqui não há nada ao lado: a placa É o conteúdo, que é o arranjo da landing e do
painel do cliente. A regra ganhou a fronteira escrita em `DESIGN.md`.

⚠️ **A régua do item também estava errada e ele viu antes de mim:** *"qual o
sentido de estar pintado de vermelho só até a metade?"*. A decisão (o campo
cheio não estica com o item) continua certa; a FORMA é que lia como pintura
que acabou a tinta. Recuada e chanfrada, a mesma área vira etiqueta.

⚠️ **Dois defeitos que só apareceram exercitando o fluxo:** `fechar()` antes de
`await carregar()` engolia o erro (o `#cmMsg` já não existe), e `flex-basis`
muda de eixo com `flex-direction` — os 260px da frase viraram ALTURA no
celular, e a placa abria com 260px de vazio dentro.

⚠️ **Copy que é decisão do Pedro, não minha:** a lede ("Do mais recente para o
mais antigo. O chamado que executa o serviço abre por aqui."), o rótulo do selo
("Pode executar") e o texto pré-preenchido do
chamado ("Serviço aprovado no orçamento OR-000058, por Pedro." + constatação +
itens) e o padrão de prioridade **P4**. Escolhi P4 porque serviço aprovado é
trabalho agendado e P2 passaria na frente de bomba parada numa fila ordenada
pelo prazo — mas é chute informado, não regra dada.

As regras que não dá para inferir lendo o arquivo estão em
[`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md)
("A segunda tela").

---

## Sessão 2026-08-28 — O painel do operador, sete passes

Dia inteiro na mesma tela, a pedido do Pedro. A ordem importa porque cada
passe revelou o próximo.

### 1. Composição — "a tela era duas telas"

`.comB` era `1fr var(--trilho-w)`: a fila centrava dentro da primeira coluna e
o trilho colava na borda da janela. A 1920px sobravam **285px de campo morto
entre as duas** — as metades liam como duas páginas. O **par** passou a centrar
junto, e a fila não se move um pixel com isso (`W/2 − 650` nos dois arranjos).
⚠️ Só funciona porque o fundo do trilho é o mesmo `--mar-900` do campo.

Junto: a medida de linha era **não-monotônica** — 33ch a 900px, **16ch a
1090px**, 50ch a partir de 1340. Alargar a janela piorava a leitura. A prova
passou a deitar na faixa do meio.

### 2. Acabamento — a gramática da landing

O passe 1 foi correto e **quase invisível**; o Pedro disse na cara: *"eu quero
melhorias reais e visíveis"*. Na segunda tentativa comecei a **acrescentar** um
medidor de SLA e ele cortou de novo: *"não quero que add coisas... quero
refino, e melhoria na beleza do front"*. Desfiz o medidor (inclusive o
`total_min` que já tinha posto no backend).

⚠️ **A lição, e é sobre mim:** "pouca hierarquia" não é pedido de peça nova nem
de tirar conteúdo — é pedido de **escala e acabamento**. Duas vezes li um
pedido de refino como licença para mexer na estrutura.

O que destravou foi abrir a landing ao lado e medir as duas: 80% dos 118 blocos
de texto entre 10,5 e 12,5px, contra a **razão 3:1** que a landing usa entre
etiqueta e leitura. E a placa do turno era um retângulo chapado onde o `.instr`
da landing é chapa de duas camadas com gradiente. Mesma cor, sem a peça.

### 3. O mapa vira protagonista

O Pedro pôs duas saídas na mesa: tela própria (como o admin) ou protagonismo
aqui. Escolhida a segunda, **com a tela cheia como modo da peça**. O argumento
não foi tamanho, foi **ordem da pergunta**: no diálogo o mapa abria *depois* da
escolha do chamado, um por vez, mas a decisão geográfica é da fila inteira.

⚠️ **Levantamento em produção que quase mudou a conversa:** 86/86 condomínios
com coordenada, `chamados` **vazia**, `tecnico_localizacoes` com **3 linhas no
total** — última de 17/08, dos mesmos 3 técnicos (de 9) que têm login. Cheguei
a recomendar investigar o GPS; o Pedro esclareceu que **é estágio, não
defeito** — o produto ainda não está em uso. Lição: banco vazio pré-lançamento
não é bug. A pergunta certa era "já está em uso?", e eu presumi que sim.

### 4. "Ficou bagunçado", e estava mesmo

⚠️ **Erro meu, de dosagem.** Apliquei a construção do `.instr` (anel + gradiente)
em placa, trilho, item e mapa — a primeira dobra ficou com **nove peças com
anel**, e quando tudo é peça usinada o anel vira textura. Regra que faltava:
**moldura marca o que é único; o que se repete é superfície.** De nove para
duas. O amarelo dos quatro "Despachar" também parou de apontar — passou a valer
a Regra do Selo que o `DESIGN.md` já tinha.

### 5. A barra, e a comparação errada

O Pedro perguntou se o cabeçalho não era bem menor que o das outras. Era: 60px
contra 74. ⚠️ **A topbar do admin tem 60px porque carrega SÓ CONTROLES** — a
marca dele mora na sidebar. Copiar o número era copiar a medida sem o conteúdo.
Barra 60→68, logo 30→36 (razão 0,50→0,53, a das irmãs).

### 6. Escrita para quem vai usar

*"Essa tela vai ser usada por pessoas que não têm tanta familiaridade com
tecnologia e computador."* Medido: **64% do texto abaixo de 12px**, 39 blocos
em mono CAIXA ALTA, **nenhum dos 11 botões** chegava a 44px. Depois: **10%**,
21 blocos, **zero** botão abaixo do piso. Corpo 13→15px, custando ≈3→≈2 itens
na primeira tela — decisão dele.

O pedido cresceu no meio: *"na verdade eu queria fazer isso para o sistema
inteiro, até eu me perco nas siglas muitas vezes"*. Virou o
[`../docs/vocabulario.md`](../docs/vocabulario.md), ligado à Home.
⚠️ Regra que a varredura revelou: **nem toda sigla é igual.** Sigla do ramo
(O.S., P1) a equipe fala e fica — confirmado pelo Pedro. Sigla de software
(TTFR, TTR, KPI) sai; prova de que sai é o admin já ter precisado de legenda
embaixo da tabela para explicá-las.

⚠️ **Uma troca minha foi recusada na revisão:** propus `EM ATENDIMENTO →
"Técnico a caminho"` sem conferir o dado. `em_atendimento` é status do CHAMADO;
se o técnico já chegou, o rótulo mente. **Texto mais claro que diz coisa errada
é pior que sigla.**

### 7. O que a escala quebrou

Verificação depois de subir a rampa ~15%. **Nenhum dos três defeitos dá erro,
aparece no console ou reprova no detector** — todos passariam.

- **A quebra do trilho estava 100px baixa demais.** A 1090px o item ia a
  **640×332** contra **1000×198** em 1080: alargar a janela piorava. A causa
  era conhecida e eu não liguei os pontos — o trilho foi de 300 para 400px
  quando o mapa entrou, e o `1080` (número da landing) ficou parado. Conta
  nova: `740 + 400 + 40 = 1180`. Depois: 43–68ch de 430 a 1920, monotônico.
- **As leituras em `rem` ficaram para trás.** Escalei os `px` (13→15) e não os
  `rem`: a régua do relógio — a tese da tela — caiu de **1,42× para 1,26×** o
  título. Ela não encolheu; o resto cresceu e a alcançou. Dez leituras
  reescaladas, razão de volta a 1,47. **O que se preserva numa troca de escala
  é a RAZÃO**, e misturar `px` com `rem` é como isso passa despercebido.
- **O formulário de "Novo chamado" não recebeu o passe:** 7 de 11 controles
  abaixo de 44px, e é onde o operador **digita**. Agora zero.

### Estado e pendências

- Detector **47 → 35** advertências de `font-size`: consolidar a rampa eliminou
  doze degraus. Aumentar o tipo não custou entropia, reduziu.
- `?v=7` → `?v=17` (CSS e JS).
- 🐛 Crase dentro de template literal, **inclusive em comentário HTML**, vira
  tagged template: `X is not a function` em runtime, `node --check` limpo, tela
  parada em "Carregando…". Virou regra no [`../CLAUDE.md`](../CLAUDE.md).
- 📋 **Vocabulário do admin ficou para depois**, a pedido do Pedro. O glossário
  já tem a tabela pronta; falta o admin (maior volume) e revisar o app do
  técnico.
- 📋 Copy, decisão do Pedro: no dia calmo a tela diz a mesma coisa duas vezes —
  a placa escreve "0 chamados abertos" e o título abaixo, "Nenhum chamado
  aberto." em 40px.
- 📋 O mapa não tem legenda de cor dos pinos (seria copy nova).
- 📋 **Continua sem ter rodado sob a role real** — não existe usuário `operador`
  em produção.

## Sessão 2026-08-27 — A carta de orçamento volta a ser carta

*"com carta e anexo só quero o texto, e a imagem da assinatura, nada mais"* —
o Pedro pediu para conferir os dois formatos de e-mail e a mistura apareceu.

Desde 25/08 a rota `POST /admin/orcamentos/avulsos/:id/enviar-email` separava
`painel` de `carta`, mas separava só as **entradas**. `sendOrcamentoCliente`
tinha um HTML só — o estruturado — e a carta do operador saía dentro da
moldura do painel: faixa "Orçamento comercial", caixa "Informações do
orçamento" repetindo o que a carta já dizia, "Atenciosamente / General Bombas"
fixo com a assinatura pessoal ensanduichada no meio, e rodapé institucional.
Regressão de `e891f35`; `80cd1f5` trouxe os modos de volta sem dividir o
template junto.

- `src/services/email.js` — `cartaHtml` e `estruturadoHtml`, escolhidos por
  `dados.modo`. A carta é `div` + texto + imagem da assinatura: **621 bytes**
  contra ~31 KB. O `textoPuro` segue a mesma divisão e, na carta, não leva
  nada além do que foi digitado.
- `src/routes/admin.routes.js` — passa `modo` para o serviço. Sem modo
  (JS em cache) cai no estruturado, como antes.

Sem migration, sem mudança de front — **não precisa de cache-bust**.

⚠️ **Falta ver um envio real chegando na caixa**, nos dois modos — é handoff
para o Pedro. Verifiquei exercitando o serviço com o SDK do Resend trocado no
cache do `require` (carta, painel e legado sem modo, HTML e texto puro), o que
prova o template montado, não a entrega.

## Sessão 2026-08-27 — Densidade do item da fila

*"muito espaço livre com um monte de coisa escrito pequeninho"*, sobre um
recorte do item. Medido antes de mexer: régua de SLA **71–87% vazia**, coluna de
ações 55–73%, e a pilha do tanque mandando na altura (100px por item).

- 🔴 **A coluna d'água deita em toda largura** — decisão do Pedro no meio do
  passe, depois de eu tentar preservar a peça vertical encolhendo-a. Ele estava
  certo: em pé ela nunca ia parar de mandar na altura. Item de **258 → 161/126/119px**.
  Ganho colateral: uma renderização do tanque, não duas.
- **A etiqueta mono virou um tamanho só (10,5px)** nas quatorze ocorrências.
  Eram cinco degraus abaixo de 11px. O passe de 21/08 tinha corrigido o
  contraste dessas etiquetas e **não o tamanho** — a lição é essa: piso de
  contraste passando não quer dizer que dá para ler.
- Régua alinhada ao topo; origem subiu para o fim da linha do prédio
  (`.item-pe` virou CSS morto e saiu); trilha dos tanques com largura fixa.
- ⚠️ Regressão pega no mesmo passe: a 10,5px o `ellipsis` cortava
  `"DISPONÍVEL · NO MAPA"` em `"DISPONÍVEL · N…"` no diálogo de despacho.
- ⚠️ O detector foi de 36 para 44 advertências de `font-size` — efeito de
  trocar `rem` por `px`, não regressão.

## Sessão 2026-08-27 — O operador visto ao lado das irmãs, no navegador

Terceiro passe na mesma tela. A diferença de método é o assunto: os dois
anteriores foram feitos **lendo código**, este com o painel do operador, o
painel do cliente e a landing **montados no navegador ao mesmo tempo** e
medidos em 1544 / 900 / 620 / 430px. Como `/operador/painel` e `/cliente/painel`
exigem login real, montei as duas no `localhost:3001` trocando o `fetch` por
dados de teste antes do `document.write` — dá para repetir sem depender de
sessão.

**A camada de tokens já estava conforme** (o passe anterior fechou), e o
detector confirmou: 36 achados, todos `font-size`, a advertência conhecida das
cinco folhas. Contraste: nada abaixo de AA na tela inteira. O que sobrou era
comportamento e forma — e nada disso aparece lendo arquivo:

- 🔴 **A tela desmontava entre 660 e ~1090px.** Uma quebra só (celular) num
  arranjo de duas colunas com trilho **rígido** de 300px: entre ele e o item de
  largura fixa (92 de régua + 172 de ações), só o texto podia ceder. A 900px a
  descrição virava **10ch** (contra os 68 do passe anterior) e o item ia de 258
  para 330+. Entrou a quebra de **1080px** (o número da landing), onde o trilho
  desce e vira faixa. Medido depois: item 258px, texto 57ch. A quebra de celular
  foi de 660 para **760**, que é a das irmãs.
- **A barra não tinha o `is-rolada`** — chegava opaca com o fio já desenhado.
  Landing e cliente chegam translúcidas com `blur(14px)` e endurecem a 12px de
  rolagem; é a única desfocagem do sistema.
- **Três peças de canto reto** (`.conta`, `.tec-av`, `.ficha-x`). A mesma
  varredura no painel do cliente acha **zero**. A `.ficha-x` virou ícone solto
  de 44px (a construção do `.fechar` de lá), o que resolve forma e alvo de toque
  juntos — era 34.
- **Quinze ícones com ponta arredondada** num sistema cuja regra é traço
  esquadrado. O `cliente.html` já vinha `square`.
- **A engrenagem lia como artefato**: atrás de uma pilha de cartões separados, o
  que se via era um dente por fresta. Ganhou máscara que a prende à faixa de
  campo aberto, e a opacidade caiu de .34/.26 para .26/.20 — estava **acima** do
  painel do cliente.
- Miudezas: `--barra-h` de volta ao token (o `calc(54px + …)` fazia o trilho
  colar 6px fora de lugar), `env(…, 0px)` com fallback, `100dvh`/`100svh`,
  `scroll-padding-top`, `animation-iteration-count: 1` no reduced-motion, ficha
  em tela cheia no celular, botão do celular a 44px.

- ⚠️ **Achado que NÃO foi consertado, e o motivo importa: todo `--ch` local é
  morto, nas cinco folhas.** O `var()` de uma custom property é substituído no
  elemento onde ela é declarada — `--corte` resolve `--ch` no `:root` e os
  filhos herdam o polígono pronto. `.item` pede 16, `.ficha` pede 22, as duas
  saem com o número do `:root`. **A rampa de chanfro do `DESIGN.md` não existe
  em superfície nenhuma.** Consertar é nas cinco de uma vez; fazer só no
  operador tornaria ESTA a folha fora do padrão — a mesma razão já registrada
  para a rampa de tipo. Entrou só o alinhamento do global: 8 → 10px.
- ⚠️ **Um achado meu que estava errado:** o `theme-color` `#030a26` não é
  divergência. As irmãs usam `#050f38` porque é o marinho **delas**; aqui a
  barra é `--mar-900`, e uniformizar criaria costura no app instalado.
- 📋 **Continua sem ter rodado sob a role real** — não existe usuário `operador`
  em produção, então o visual nunca foi visto logado.

## Sessão 2026-08-27 — O acabamento do painel do operador (Impeccable)

Passe de `polish` sobre a tela da sessão abaixo, com o piso das outras
superfícies como alvo. **Copy intacta, funcionalidade intacta.**

O achado que organiza o resto: **o comp aprovado já carregava os defeitos**, e a
implementação era fiel a ele. Item de 318px (dois por tela), linha de 110–140
caracteres, etiqueta mono a 3,05:1 de contraste. Hoje: **258px**, 68ch, piso de
5,2:1.

- Três defeitos que não aparecem lendo o CSS: `h3` sem `margin:0` dentro de
  flex (**29px de ar por item** — a margem do navegador não colapsa ali); o
  **pulso nascia vermelho** e todo boot abria com "verifique a conexão" aceso;
  e **`+ Novo chamado` era `display:none` no celular**, que é a porta de
  entrada do chamado por telefone.
- `.fala` existia no CSS e nunca era renderizada — voltou, só para origem de
  gente (`manual`/`whatsapp`), sem inventar autor que a API não devolve.
- Diálogos com foco que entra e **volta para o botão de origem**; mapa com
  fallback, retry de tile e o crédito do OSM de volta.
- Registrado onde manda: `DESIGN.md` (cinco superfícies, a regra do `--muted2`,
  a do `margin:0`), `.impeccable/surfaces/public-operador-html.md` (brief novo)
  e [`../docs/modulos/painel-operador.md`](../docs/modulos/painel-operador.md).

- ✅ **Verificado em harness a 1528px e 500px** (CSS e JS reais, rede de
  mentira), nos três estados e nos dois diálogos, com o round-trip de teclado
  conferido.
  ⚠️ O harness é `.tmpbuild/harness/` — temporário, não versionado. Ele é
  **derivado do `operador.html`** para não poder divergir.
- 📋 **Duas coisas ficaram de fora, de propósito:** a rampa de tipo em tokens
  (seria a única folha das cinco a ter; registrado no `DESIGN.md`) e a frase de
  explicação do item que o comp mostrava ("Aberto às 05h48 e nenhum técnico
  atribuído…") — **é copy nova, e copy é decisão do Pedro**.
- ⚠️ **O Pedro pegou o que o passe deixou passar:** a barra compunha a palavra
  "General" em Archivo em vez de usar o PNG da marca, como fazem as outras
  quatro superfícies. Corrigido (`logo-topo.png`, 30px numa barra de 60 — a
  proporção do painel do cliente). A lição está em
  [`decisions.md`](decisions.md): acabamento se confere **lado a lado com as
  telas irmãs**, não contra a própria tela.
- ✅ **A comparação que faltava foi feita** (a tela contra `cliente.html`/`.css`
  e a landing, elemento por elemento): **13 divergências**, o logo era a
  primeira. Entraram os tokens que a folha não usava (`--fonte`/`--mono`,
  `--corte`/`--corte-p` no lugar de oito `polygon()` crus, `--saida`,
  `--barra-h`/`--area-max`/`--trilho-w`/`--gut`), as partes que o navegador
  desenha (foco, seleção, rolagem — inclusive `scrollbar-width`, que faltava e
  deixava o Firefox com a barra padrão), o diálogo (fundo sem blur, entrada
  `sobe`, trava de rolagem) e o `prefers-reduced-motion` global.
  A barra passou a dividir a tela como o corpo divide acima de 1340px.
- ⚠️ **Dois furos do sistema apareceram no caminho, e valem para o
  `cliente.css`:** anel de foco `inset` é engolido por peça que já tem `inset`
  próprio (o botão de fio ficava **sem foco visível**), e anel amarelo sobre
  botão amarelo é invisível. Corrigido aqui; **latente lá**.
- 📋 Só ficou em aberto o rótulo "TURNO" ao lado da marca — nenhuma outra
  superfície escreve o nome da tela ao lado do logo. É copy.
- 📋 Continua sem rodar logado e sob a role real.

## Sessão 2026-08-27 — O operador ganhou painel próprio (a fila do turno)

Sequência direta da sessão abaixo: fechada a restrição, sobrou a pergunta
*"outra tese ou o admin podado?"*. Resposta: **outra tese**. `/operador/painel`
é a fila do turno, ordenada pelo **SLA que estoura primeiro** — a lista do admin
ordena por data, e é essa a única diferença que justifica a tela existir.

- **Um endpoint** (`GET /operador/fila`) monta a tela inteira, com o SLA
  resolvido no **relógio do servidor** — a ordenação *é* o `resta_min`, e o
  relógio do navegador do operador reordenaria o turno sem ninguém ver.
- **Folha própria** (`public/operador.html/.js/.css`), sem `admin.css` e sem
  importar nada de `admin.js`. A evidência mora **dentro do item**: coluna
  d'água com telemetria, a fala de quem relatou sem ela — foi o que derrubou a
  v1 do comp, que não tinha o que desenhar para prédio sem sensor.
- Despacho grava `PATCH /chamados/:id { tecnico_id }` (marca `primeira_resposta_em`,
  para o TTFR). **"Em atendimento" continua só pelo app do técnico, com GPS.**
- `sw.js`: `/operador` na lista network-first, `CACHE_NAME` v61,
  `register-sw.js?v=51` — **as outras quatro HTMLs estavam em `v=50` com o SW já
  bumpado** e foram corrigidas junto.
- `scripts/auditar-rbac.js` ganhou o router novo no `MOUNTS`: 24 → **25 rotas**
  alcançáveis pelo operador.

- ✅ **A rota foi exercitada** (Express só com o router + JWT de `operador`,
  banco de TESTE): HTTP 200, 6 chamados, ordem por SLA conferida, telemetria
  agregada. Script em `.tmpbuild/testar-fila-inproc.js` — temporário, não
  versionado.
- 📋 **A tela não foi vista logada** (o login é handoff) e **nunca rodou sob a
  role real**: não existe usuário `operador` em produção. O primeiro cadastrado
  é quem estreia as duas coisas — a restrição e o painel.
- 📋 **Não deployado.**
- 📋 Em aberto: coluna `origem` em `chamados` (hoje a procedência é deduzida) e
  ETA no cartão do candidato a despacho (mostra "no mapa"/"—", não distância).

## Sessão 2026-08-27 — O operador virou restrição de verdade

Fechou a pendência que estava aberta desde 29/07/2026 ("restringir quebraria
quem usa hoje"). **49 rotas** trocaram `adminOnly` por `gestaoOnly`, `/jobs/
verificar-offline` foi pro master e o `operador` saiu de `EQUIPE_ROLES`
(equipamentos). O perfil ficou em quatro telas — **Alertas · Chamados ·
Telemetria · Mapa** — mais Configurações → "Conta": **Contratos e Dashboard
saíram a pedido do Pedro**, e os dois geocoders foram atrás (servem só ao
mini-mapa do cadastro de condomínio).

**Medido, não estimado:** 24 rotas alcançáveis contra 118 bloqueadas, via o
novo `scripts/auditar-rbac.js <role>`. Ele percorre o `stack` real dos routers
e roda cada guard com um `req` de mentira, sem tocar no banco — foi o que
revelou que `osDonoOuAdmin` e `GET /relatorio/pdf` **já barravam o operador**
dentro do handler, metade do trabalho pronta e invisível ao `grep adminOnly`.

O acabamento no front foi metade do serviço: a **gaveta do dashboard** (que
também abre do mapa e da ficha do chamado) tinha três abas apontando pra rota
recém-fechada; a faixa `.mc-fin` expunha o **MRR da empresa**; e o boot pedia
`/whatsapp/conversas` + `/admin/usuarios` a cada carga. `getMyRole()` subiu da
linha 6.659 pro topo do `admin.js` porque o boot precisa decidir por ela.
`admin.css?v=238`, `admin.js?v=324`.

- 📋 **Não deployado.** É quase tudo backend — só vale após deploy, e nenhum
  teste automatizado cobre RBAC.
- ✅ **Risco de deploy: zero.** Pedro confirmou em 27/08 que **não existe
  nenhum usuário `operador` em produção**. O perfil está no código desde
  06/2026 e nunca foi atribuído a ninguém — não há a quem tirar acesso.
  ⚠️ Isso também quer dizer que **a restrição só será exercitada de verdade
  quando o primeiro operador for cadastrado**: as quatro telas dele nunca
  rodaram sob a role real.
- 📋 **Superfície própria pro operador** — avaliada, não decidida. Ver
  [`roadmap.md`](roadmap.md) e [`decisions.md`](decisions.md).

## Sessão 2026-08-26 — PWA: o atalho do iPhone abria aba do Safari

A landing não tinha manifest nem `apple-mobile-web-app-capable`, e é a página
aberta na hora do "Adicionar à Tela de Início" que decide o modo app. Entraram
os dois (com `status-bar-style: black`, porque a landing não tem
`viewport-fit=cover`). Cores do manifest saíram da paleta antiga (#F5A623 /
#0A1628) para `#050f38`. E o `/manifest.json` entrou na lista network-first do
`sw.js` — estava em cache first, então mudança nele nunca chegava a quem já
tinha instalado. `CACHE_NAME` v59 → v60, `register-sw.js?v=50`.
⚠️ **Não testado em iPhone** — é handoff.

## Sessão 2026-08-26 — A ficha do orçamento diz quem o montou

`orcamentos.criado_por` já era gravado em toda criação; faltava a tela mostrar.
A lista do admin traz `criado_por_nome` e a ficha ganhou "Criado por" no trilho,
acima de "Aprovado por". Traço quando não há nome (4 de 56 em produção, e o que
a IA cria). Conferido pela rota real; a tela não foi vista logada — a sessão
caiu no meio. Cache-bust: `admin.js?v=322`.

## Sessão 2026-08-26 — O estado vazio dos orçamentos (Impeccable)

A caixa de contorno virou a peça do sistema (chapa de duas camadas + corte
gravado entre cabeçalho e corpo), com o **texto original preservado**.
⚠️ Na primeira tentativa eu reescrevi a copy inteira num pedido que era só de
visual — o Pedro cortou e está revertido. Refinamento preserva copy; trocar
texto pede pedido próprio. Verificado em harness a 1544px e 412px.
Cache-bust: `cliente.css?v=48`, `cliente-orcamentos.js?v=14`.

## Sessão 2026-08-26 — Selo de orçamentos nascia vazio no painel do cliente

`.conta-selo` tem `display: inline-flex`, que vence o atributo `hidden` — o
selo âmbar ficava aceso e vazio ao lado de "Orçamentos". O `pintarSeloOrc`
estava certo o tempo todo. Uma linha de CSS (`.conta-selo[hidden]`), a mesma
armadilha já documentada no `.campo` do mesmo arquivo. Cache-bust:
`cliente.css?v=47` nas duas páginas. ⚠️ Não visto logado — o painel do cliente
é handoff.

## Sessão 2026-08-26 — Mapa abre no mesmo enquadramento do dashboard

A tela de Mapa ainda usava `fitBounds` com teto de zoom 13 — a regra que o
dashboard abandonou porque um condomínio isolado (Bragança) estica o retângulo
e joga o mapa para o zoom 9. Agora as duas usam `_mcCentroMediano` +
`MC_ZOOM_INICIAL` (11), via `_mpEnquadrar`. Verificado no painel local logado.
Cache-bust: `admin.js?v=321`.

## Sessão 2026-08-26 — A lista diz quem aprovou (aba Respondidos)

Veio de um teste do Pedro — achar, só pelo painel, um orçamento que ele tinha
acabado de aprovar no painel do cliente. Deu para achar, mas abrindo ficha por
ficha: na lista, aprovado-pelo-síndico e aprovado-no-escritório eram iguais.

- Linha do orçamento mostra "Aprovado por Pedro · 26/08" quando a resposta veio
  do cliente (relativo enquanto é pendência, data depois da baixa).
- Aba **Respondidos** — a única que não filtra `status`, e sim `respondido_em`
  (pega aprovado e recusado). Dentro dela, pendências sobem.
- Faixa: uma pendência → "Ver" abre a ficha; várias → abre a aba Respondidos.
- Nota "Visível no painel do cliente" embaixo do seletor de Situação. O
  incômodo do Pedro com "marcar como enviado também envia" fica **em aberto**:
  o caminho padrão é o botão de e-mail, que já resolve; só o efeito colateral
  mudo do seletor foi corrigido.
- ⚠️ Verificado no painel local logado (ele fez o login), com a baixa do
  OR-000058 reaberta para o teste — **está reaberta**, é só dar baixa de novo.
- Cache-bust: `admin.js?v=320`, `admin.css?v=237`.

## Sessão 2026-08-26 — Três acertos na ficha do orçamento

Print do Pedro: o "Vai para fulano@…" do trilho (removido — quem escolhe
destinatário é o modal de envio, e no modo "painel" nem é aquele endereço), o
total manual que mostrava `1234.5` no lugar de `1.234,50` (virou `type="text"`
com máscara pt-BR e `_avParseMoeda` em toda leitura) e o ícone de calendário
invisível nas Condições comerciais (`color-scheme: dark` do `:root` pintando o
indicador claro em campo branco — corrigido com `color-scheme: light` nos
`date` de modal claro).

Cache-bust: `admin.js?v=319`, `admin.css?v=236`.

## Sessão 2026-08-26 — A resposta do cliente vira pendência com baixa

*"O alerta de orçamento aprovado está fraco... alguém clica lá para ver uma vez
e fecha, ou a tela recarrega antes da pessoa ver qual o orçamento é, a
informação se perde."*

- **078** — `resposta_tratada_em` + `resposta_tratada_por` (FK `ON DELETE SET
  NULL`), backfill do que já estava visto, índice parcial.
  ✅ **Aplicada em TESTE e em PRODUÇÃO** (26/08, Pedro rodou com `--prod`) —
  conferido no banco: colunas, índice e backfill de pé.
- `POST /admin/orcamentos/avulsos/:id/resposta-baixa` (idempotente,
  `{ desfazer: true }` reabre). O `resposta-vista` continua, mas deixou de
  apagar o aviso — virou "quem abriu e quando".
- A pendência ganhou três superfícies: faixa (nomeia o documento quando é uma
  só), selo na linha do orçamento e ponto no card do condomínio.
- Testado exercitando as rotas contra o banco de teste, incluindo o
  `responder` do cliente (a query do 42P08) e a reabertura da pendência quando
  o cliente responde de novo. ⚠️ **A parte visual não foi vista logada** — o
  login do painel é handoff.
- Cache-bust: `admin.js?v=318`, `admin.css?v=235`.

## Sessão 2026-08-26 — O link do orçamento voltava a cair em /login

*"Cliquei no link de orçamento pelo e-mail e caí na tela de login com a mensagem
de desconexão por tempo de inatividade."* A tela de orçamentos já declarava, em
`window.aoExpirarInatividade`, que o corte abre o cartão de entrada por cima da
própria página — mas o `inatividade.js` roda **antes** do
`cliente-orcamentos.js` (os dois `defer`), e no corte de carregamento o hook
ainda não existia. Sobrava o `location.href` para `/login?motivo=inatividade`.

- Corte sem hook declarado passa a ser adiado um tique de timer — a fila de
  timers só roda depois de **todo** script `defer`. Independe da ordem das tags.
- A sessão é apagada antes do adiamento: a página boota sem token, abre o cartão
  e não dispara fetch nenhum.
- Testado com a ordem real dos `defer` reproduzida em `vm` (cartão abre e URL
  `?orc=42` fica; página sem hook segue para `/login`; sessão viva não é tocada).
- Cache-bust: `inatividade.js?v=3` em `admin.html`, `cliente.html` e
  `cliente-orcamentos.html`.

⚠️ **Falta ver em produção com o link real do e-mail** — é handoff para o Pedro.

## Sessão 2026-08-25 — A resposta do cliente ganha dono, e-mail e aviso

Pergunta do Pedro: *"um orçamento aprovado no painel, ou um comentário, vai
para onde?"* Ia para o banco e para o log, e para mais ninguém — enquanto a
tela do cliente promete "entramos em contato para agendar o serviço".

- **076** — `respondido_nome`/`respondido_cargo` (quem decidiu, não qual conta)
  + `resposta_vista_em` (nulo = ninguém abriu) + índice parcial.
  ✅ **Aplicada em TESTE e em PRODUÇÃO** (Pedro rodou com `--prod`).
- **077** — marca respostas antigas como vistas, para o aviso não nascer
  gritando sobre trabalho já feito. ✅ **TESTE e PRODUÇÃO** (a produção saiu em
  26/08, junto com a 078).
- E-mail para `manutencao@generalbombas.com` (`ORCAMENTO_RESPOSTA_EMAIL`
  sobrescreve), em `try/catch` próprio — o aviso não pode derrubar a resposta.
- Faixa âmbar no topo de Orçamentos + `POST .../resposta-vista` (idempotente).
- Cargo em lista fechada com "Outro"; ordem por frequência.

Testado contra o banco de teste (grava, vira aviso, marcação idempotente,
revertido) e no Chrome. ⚠️ **Falta o envio real do e-mail**, que é handoff.

## Sessão 2026-08-25 — O envio do orçamento vira duas opções

Pergunta do Pedro — *"a função enviar por e-mail enviará ainda para todos
e-mails cadastrados ou só para quem tem usuário?"* — que expôs um furo aberto
no dia anterior: o e-mail ia para todos os endereços de `condominios.email` e
o formato era decidido por "existe **algum** usuário no condomínio?". Quem não
tinha login recebia link sem anexo e ficava sem o documento.

- `GET /admin/orcamentos/avulsos/:id/destinatarios` — as duas listas.
- `POST .../enviar-email` aceita `modo: painel|carta`. Sem `modo`, comportamento
  antigo (cliente com JS em cache não pode receber erro).
- **Mensagem e assinatura voltaram**, só no modo carta. A infra nunca tinha
  sido removida — só a interface.
- `scripts/preview-modal-envio.js` + rota `/dev/_arquivo.html` (**só fora de
  produção**), que também devolve o acesso aos estudos `public/_*.html`.

**Sem migration.** Testado: as duas listas contra o banco de teste (divergem
nos três orçamentos mais recentes), e os dois modos no Chrome pelo preview.

⚠️ **Falta o envio real**, que é handoff pro Pedro — eu não logo no admin e o
endpoint dispara e-mail de verdade. Conferir nos dois modos: que o painel só
alcança os usuários, e que a carta chega com mensagem, assinatura e PDF.

⚠️ **Em aberto, do fim da sessão:** o rótulo "Meu prédio" no cabeçalho de
orçamentos (nunca escolhido); os comentários de `.js`/`.css`, que continuam
legíveis no F12 e exigiriam build; e o prazo dos aparelhos confiáveis, que hoje
não expiram nunca.

## Sessão 2026-08-25 — A tela de login para de perguntar quem você é

Pedro trouxe o incômodo de os dois públicos entrarem pela mesma
`telemetria.generalbombas` e o login ter um botão perguntando se a pessoa é de
condomínio ou não: *"pense nos cenários, se existe a chance de fazer um jeito
onde você coloca o e-mail primeiro"*. Existe, e virou o caminho —
**identifier-first**. Separar os painéis em domínios diferentes foi avaliado e
descartado (motivo em [`decisions.md`](decisions.md)).

**Entregue:**
- `POST /auth/metodo` (`metodoLimiter`, 40/15 min) — só o e-mail, responde
  `{ metodo: "senha" | "codigo" }`. Não autentica nada. E-mail desconhecido cai
  em `codigo`, para a tela não virar verificador de quem tem conta.
- `login.html` / `login.js` em três passos (`email` → `senha` ou `otp`); saiu o
  `#modoToggle` e todo o par `_modoCodigo`/`_aplicarModo`, que viraram `_irPara`.
- `.identidade` no `login.css`: o e-mail confirmado como etiqueta gravada, com
  "trocar". Mais o estado travado do `.btn` ("Verificando…").
- `/login?email=…` pré-preenche o campo (foco no botão — avançar sozinho faria
  um GET disparar e-mail de código).
- Cache-bust: `login.css?v=6`, `login.js?v=6`, `telemetria-v50`,
  `register-sw.js?v=40` nos três HTMLs.

**Sem migration** — nada de schema mudou. `node --check` passou nos dois
arquivos e o detector da skill `impeccable` não achou nada nas linhas novas.

**Depois, o Pedro perguntou se aquilo tinha aberto falha** — e olhando o fluxo
inteiro apareceu uma **anterior à mudança de hoje e mais séria**: o código de 6
dígitos não tinha teto próprio, só o `otpLimiter` por IP. Quem tem muitos IPs
comprava chutes à vontade dentro dos 10 min de validade, sobre 1.000.000 de
combinações.

- **Migration 075** — `login_codes.tentativas`. Ao 5º erro o código é queimado.
  ✅ **Aplicada nos dois bancos** — `login_codes.tentativas` conferida em
  produção em 15/09/2026.
- **Teto por e-mail** em `/auth/login` (10/15 min) e `/auth/codigo` (5/15 min),
  chave normalizada com `trim` + minúsculas.
- `_codigoConfere` em tempo constante. ⚠️ `code` é `CHAR(6)` e volta com
  padding — sem `trim` todo código legítimo falharia.

Verificado contra o banco de teste (servidor efêmero, sem login): 5 erros
queimam o código; errar 2 e acertar entra; o teto por e-mail bloqueia o 6º
pedido e junta as variações de grafia na mesma cota.

⚠️ **Continua exposto de propósito:** `/auth/metodo` revela se um e-mail é de
colaborador interno. Não fecha sem desfazer o identifier-first; a existência da
conta segue protegida.

⚠️ **Falta o teste com o servidor de pé** (`npm run dev`, porta 3001), que é
handoff pro Pedro: entrar com `admin@teste.local` (deve pedir senha) e com
`demo-cliente@teste.local` (deve ir direto ao código), e conferir o "Voltar" do
passo do código nos dois caminhos.

## Sessão 2026-08-24 — O e-mail do orçamento virou documento da casa

Pedro trouxe como referência o e-mail de NF-e que a empresa recebe da Omie
(print em `Pictures/Screenshots/Captura de tela 2026-08-24 205359.png`):
saudação curta, um parágrafo dizendo o que é o documento, botão, caixa com os
dados da nota e assinatura da empresa. *"Algo parecido com isso, mas com nossa
identidade — e aí poderia remover a parte da mensagem e assinatura que tem hoje
no sistema."*

**Decisões dele nesta sessão** (perguntadas antes de construir):

- **Logo em imagem**, embutido, e não o nome em tipografia.
- **Sem o valor total** na caixa de informações — só Número, Cliente, Data e
  Válido até. O preço fica no PDF.
- **Remoção só da interface**: os campos saem do modal, mas as rotas
  (`/admin/me/email-template`, `/admin/me/assinatura`) e as colunas
  (`usuarios.email_mensagem`, `assinatura_blob`) ficam de pé. Sem migration,
  sem perder as assinaturas já cadastradas.

O detalhe que quase passou: o logo embutido é o **reduzido**
(`public/logo-email.png`, gerado por `scripts/gerar-logo-email.js`). O
`logo-topo.png` original vira 91 KB em base64 e o Gmail apara o corpo acima de
~102 KB — o anexo não conta, o data URI conta. Corpo final medido: 31 KB.

Verificado no Chrome com `scripts/preview-email-orcamento.js`, que dubla o SDK
do Resend e mostra o payload real: as duas variantes (com e sem o botão do
painel), o texto puro, as datas sem pular um dia, e o caso da **imagem
bloqueada** — que é o normal no Outlook — em que o `alt` estilizado mostra
"General Bombas" em branco sobre a faixa marinho.

## Sessão 2026-08-24 — O total manual estava sendo apagado no banco

Ainda no mesmo modal, Pedro: *"outra coisa q acontece é qnd defini manualmente
muitas vezes salva no pdf o valor, mas no sistema continua 00,00."*

Não era exibição: `GET /admin/orcamentos/avulsos` devolvia só o `valor_total`
já resolvido e **não** a coluna `orcamentos.valor`. O modal usa `o.valor` pra
saber se o modo manual está ligado — sem a chave, ele abria com o campo vazio,
o trilho caía pra soma dos itens (R$ 0,00, porque o total manual é usado
justamente quando item não tem preço) e o "Salvar" seguinte mandava
`valor: null`, apagando o total no banco. O PDF lê o banco, então continuava
certo até alguém salvar — foi isso que fez o defeito parecer cosmético.

**Estrago em produção, sem recuperação automática:** `OR-000170` (Condomínio
Collori), `OR-000169` e `OR-000105` (Vivaz Penha) estão aprovados com total
R$ 0,00. Não há auditoria com o valor antigo — os PDFs já enviados são a única
cópia. **Pendência para o Pedro: redigitar os três.**

Consertado nos dois lados: a lista traz `o.valor` (com comentário de contrato
na query) e o `_avAcao` só manda `valor` quando a chave existe no registro,
pra que a próxima quebra de payload vire "não atualizou" em vez de perda
silenciosa.

**Lição registrada em [`decisions.md`](decisions.md):** quando a tela EDITA um
campo, o payload precisa da coluna crua, não só do agregado já resolvido.

## Sessão 2026-08-24 — O valor manual passou a ser editado no lugar do total

Pedro, olhando o modal de orçamento: *"n acho q faça sentido abrir um campo
qnd clica para colocar o valor manualmente, devia da pra mudar no lugar q ja
fica o valor normalmente."*

Estava certo, e o defeito era mais feio que o incômodo: com o campo extra
aberto, o trilho mostrava **dois totais ao mesmo tempo** — o somado, grande,
em cima; o digitado, pequeno, embaixo — e só a nota "Sobrepõe a soma dos itens
no PDF" dizia qual dos dois valia.

Agora o campo ocupa o lugar do número (mesma fonte, mesmo corpo, mesmo `y`), a
régua âmbar é o único sinal de que ali virou campo, e a linha de apoio troca
`4 itens · definir manualmente` por `soma dos itens: R$ 6.460,00 · voltar a
somar` — a soma continua à vista porque é o número que está sendo sobreposto.

O salvamento não mudou: `_avAcao` lê `avInputValorManual` como sempre, e
desmarcar limpa o campo → `valor: null`.

**Como foi verificado, sem banco e sem login:**
`node scripts/preview-total-orcamento.js` (novo, no padrão do
`scripts/preview-orcamentos.js`) serve `public/` e monta só o trilho, mas
**extrai do `admin.js` real** as funções `_orcFmtValor` e
`_avAtualizarTotalRail` — fatia por contagem de chaves e avalia soltas, em vez
de copiar. O CSS e a lógica olhados são os de produção. Foi ele que mostrou os
6px de pulo do trilho a cada clique (`.av-total` ganhou régua transparente do
mesmo tamanho) e os 2px extras do `align-items: baseline` no "R$" — nenhum dos
dois aparece em captura, só medindo `getBoundingClientRect` nos dois estados.

Cache-bust: `admin.css` v228→v229, `admin.js` v310→v311.

## Sessão 2026-08-24 — O link do orçamento estava indo para cliente real

Pedro retomou a tela de orçamento do cliente (commit `3129292`, de 21/08) com
um aviso: **o e-mail já estava saindo com o link para cliente real** e a tela
nunca tinha sido validada com ninguém logado.

Verificado antes de mexer: a página **está no ar** — `GET
/cliente/painel/orcamentos?orc=1` responde 200 e o JS é servido. Ou seja, o
link não caía em 404; o risco era a tela quebrar depois do login.

### O que estava quebrado de fato

O botão "Abrir o PDF" era `<a href>` para `GET /cliente/orcamentos/:id/pdf`,
que é `authRequired`. O `authRequired` (`src/middleware/authRequired.js`) lê
**só** o header `Authorization: Bearer` — não há cookie de sessão neste
sistema — e navegação por link não manda header nenhum. Resultado garantido,
para todo cliente: aba nova com `{"error":"Token ausente"}`.

Consertado com o padrão que o próprio `public/cliente.js` já usa (`baixarPDF`):
`<button data-pdf>` → `baixarPdf()`, com `fetch` + `authHeaders()`, blob e
âncora com `download`. **Download em vez de aba nova** porque `window.open`
depois de um `await` cai no bloqueador de pop-up do celular — que é justamente
onde o link do e-mail é aberto.

Cache-bust: `cliente.css` v31→v32 nos dois HTMLs, `cliente-orcamentos.js`
v1→v2. `CACHE_NAME` do SW **não** subiu: não entrou endpoint novo e `/cliente`
já estava na lista network-first.

### O convite no e-mail foi desligado (24/08) e religado (25/08)

`linkPainel` em `POST /admin/orcamentos/avulsos/:id/enviar-email` depende de
`_linkPainelLigado()`, que lê `ORCAMENTO_LINK_PAINEL`. Nasceu **desligado por
padrão**, enquanto a tela do cliente não tinha sido vista com ninguém logado.

**Em 25/08/2026 o padrão inverteu:** o convite sai ligado e a variável virou
kill-switch — `ORCAMENTO_LINK_PAINEL=0` volta ao formato antigo, sem deploy.
Duas correções vieram junto, do primeiro envio real (OR-000175):

- **O link não dependia mais de `APP_URL`.** Sem a variável, o e-mail saía sem
  link nenhum e em silêncio. Agora `_baseUrlPublica(req)` tenta `APP_URL`,
  depois `PUBLIC_BASE_URL`, e por fim deriva do próprio request (o app roda com
  `trust proxy`). E o link só é montado quando o condomínio tem usuário
  `cliente` — botão que leva a um login onde ninguém entra é pior que botão
  nenhum.
- **Com link, o e-mail não leva o PDF anexado.** O documento mora no painel,
  que tem o botão "Baixar o PDF"; anexo e link competindo davam ao síndico um
  caminho que termina sem resposta. De quebra, o envio comum deixou de depender
  do Puppeteer — o PDF passou a ser gerado sob demanda.

### O redesenho do documento (segunda parte da sessão)

Pedro viu a tela e apontou duas coisas: o acesso estava **enterrado dentro de
"Sua conta"**, e o documento era **esparso demais**. Referência que ele
mandou: a página pública de NF-e do Omie.

⚠️ **A instrução foi explícita: "não quero que copie a página, é só para você
entender o conceito."** O que veio de lá é a disciplina de informação —
nenhum dado sem rótulo, tudo em blocos nomeados, ações agrupadas num painel.
A pele continua Chapa. Nada de canto arredondado, verde-menta ou coluna
lateral.

Feito: ícone de orçamentos no cabeçalho do painel com selo de pendência ·
número vira título · faixa de metadados rotulados · condições em células ·
tabela com total por linha e soma · ficha técnica sob a descrição · painel
"Documentos" · seções com título e linha de apoio · tabela vira lista
rotulada abaixo de 760px.

⚠️ **LIÇÃO DA SESSÃO — verificar em tela não basta; tem que ser a tela
certa.** A primeira rodada foi "verificada" e mesmo assim o Pedro abriu e
achou três defeitos em dois minutos. As três falhas do método:

1. **Só o documento, nunca a lista.** Todos os cenários entravam direto em
   `?orc=N`. A pergunta "e se tiver mais de um orçamento?" não tinha
   resposta porque nunca renderizei dois.
2. **Só a 1440px.** A tela do Pedro tem ~1900 de largura útil. Uma coluna de
   780px que parece razoável a 1440 vira uma tira com 800px de vazio ao lado.
3. **Nunca uma página curta.** O rodapé flutuando no meio só aparece quando o
   conteúdo é menor que a viewport — o caso mais comum desta tela.

E uma quarta, de execução: **fechei a aba do Chrome no fim.** Se tivesse
deixado aberta, ele teria visto na hora em vez de descobrir depois.

⚠️ **Medir no DOM, não confiar na captura.** O `display: flex` que pus no
`<body>` para colar o rodapé encolheu o `.folha` de 1240px para 740px (a
`margin: 0 auto` do filho desliga o stretch num contêiner flex). A olho a
página parecia certa; só `getBoundingClientRect` mostrou. Mesma lição já
registrada na reconstrução do painel do cliente.

Detalhe do antes/depois em [`../docs/changelog.md`](../docs/changelog.md).

### Pendências desta frente

- [x] ~~Rodar a migration 074~~ — **aplicada em produção em 24/08.** As três
      colunas (`cliente_comentario`, `respondido_em`, `respondido_por`)
      apareceram na listagem que o `migrate.js` imprime ao fim.
- [x] ~~Rodar a 073~~ — **já estava aplicada.** Rodada em 24/08 sem emitir
      nenhum NOTICE, ou seja, não achou FK em NO ACTION para converter.
- [ ] **Ver a tela logado.** Segue sem validação: lista, documento, aprovar,
      recusar (que exige comentário), o PDF consertado e o retorno do `next=`
      do login.
- [ ] **Religar o link** só depois dos dois itens acima.

## Sessão 2026-08-24 (parte 2) — O menu lateral do admin não cabia na tela

Pedro: *"o menu do painel que fica à esquerda precisa scrollar para ver tudo e
acho que isso não faz sentido em um menu"*. Está certo, e era pior do que
parecia.

**Medido antes de mexer** (Puppeteer sobre a `public/admin.html` real,
viewport de 1040 a 620px, com e sem o item Atendimento): **22 dos 28 cenários
rolavam**. Em 936px — janela maximizada num monitor 1080p, o caso do Pedro —
a nav pedia 814px e tinha 727px. E havia um buraco entre as duas faixas de
`@media (max-height)`: entre 780 e 860px a lista rolava mesmo em tela grande,
porque a faixa de 900px já não cabia ali e a próxima só começava em 760px.

**O que mudou** (só `public/admin.css` + o `?v=N` no `admin.html`):

- `.nav-section-label` virou filete de 1px. O texto **fica no HTML** — o
  `admin.js` varre esses elementos para esconder grupo órfão no perfil
  operador (conferido: em operador o grupo "Em curso" some inteiro e o filete
  vai junto, sem aresta dupla).
- Três faixas de altura em vez de duas, sobrepostas de propósito.
- Na barra recolhida o filete passou a **aparecer** — antes o rótulo só
  desbotava e deixava vão morto entre os ícones.

**Resultado, depois de duas rodadas de correção:** varrendo de 1 em 1px de 980
a 590px, há **uma única transição** — abaixo de 614px a nav rola, acima não.
Conferido também no Chrome real do Pedro (1920×945): antes 814px de conteúdo
para 738 disponíveis (rolava); depois 678 para 738, com 60px de folga.

### As duas rodadas que a pergunta do Pedro provocou

Ele perguntou: *"vc abriu no chrome para ter certeza?"*. Não tinha — só
Puppeteer. Abrir no Chrome dele achou **dois erros meus de medição**:

1. **Faltou esperar a fonte.** Sem `await document.fonts.ready` o rodapé mede
   102px em vez de 119px (o `.sidebar-user` encolhe com a fonte de fallback).
   Os pisos de faixa que escrevi no comentário do CSS saíram ~16px otimistas —
   "cabe até ~815px" quando o real era 886.
2. **Amostra esparsa não prova ausência de buraco.** A primeira varredura usou
   alturas fixas (936, 900, 860…), deu 28 de 28 verdes, e mesmo assim havia
   uma janela de 5px — **882 a 886** — em que a faixa base valia e os 678px
   não cabiam. O breakpoint foi de 880 para **900** por causa disso.

**A lição** (registrada em [decisions.md](decisions.md)): minha primeira
estimativa, feita a mão, dizia que a nav "cabia por 6px" em 1080p. A medição
disse que faltavam 87px. **Layout de tela cheia se mede, não se estima.** Foi
a medição também que pegou os dois buracos entre faixas que a primeira versão
da correção ainda deixava (em 760px e em 660px).

**Nada de backend, nada de schema.** Sem endpoint novo, então o
`CACHE_NAME` do `sw.js` não subiu — só `admin.css?v=223` e
`admin.js?v=308`.

## Sessão 2026-08-24 (parte 3) — O filete voltou a ser texto no mesmo dia

Pedro, olhando o resultado ao vivo da parte 2: *"eu só acho q esta feio, os
icones mt espaçados, sem titulos separando"*. O julgamento de custo (136px
por texto que ninguém clica) estava certo; o de resultado, não — sem
legenda, a folga que o `margin-top: auto` distribuía entre os quatro grupos
lia como acidente, não como respiro.

**Verificado ao vivo antes de mexer**, não só por leitura de CSS: logado no
admin de teste (`admin@teste.local`/`teste123`, banco TESTE do Railway,
`node server.js` local) via extensão do Chrome conectada, com a janela real
do navegador (~1920×889 — cai na faixa `max-height:900px`, a mais comum no
dia a dia). Print do menu aberto e recolhido antes de qualquer edição.

**O que mudou** (só `public/admin.css` + `?v=N` no `admin.html`):

- `.nav-section-label` volta a ser texto (mono, 8,8px — o piso do DESIGN.md
  pra etiqueta gravada, `.55rem`). `margin-top: auto` saiu; a folga sobrando
  agora fica só no fim da lista, não repartida entre os grupos.
- Recalibrado com o mesmo método da parte 2 (Puppeteer, pior caso de 15
  itens, varredura de 1 em 1px): texto cabe nas três faixas de cima (base,
  `max-height:900px`, `max-height:800px` — essa última cobrindo o notebook
  comum). Só `max-height:700px` (614–700px, notebook com barra de tarefas)
  ficou com o filete: 0,8px de folga no pior pixel, sem espaço pra letra.
- Na barra recolhida o rótulo **continua filete** — 38px de trilho não
  escreve "CADASTRO" sem cortar, e cortado é pior que sem texto nenhum.

**Resultado:** nova varredura completa (980→590px) confirmou overflow só na
mesma faixa de sempre (abaixo de 614px, por design). Conferido também ao
vivo no Chrome conectado, na janela real (889px) que motivou a reclamação —
"EM CURSO", "CADASTRO", "ANÁLISE", "SISTEMA" voltaram a aparecer.

### Parte 4 — "está mt compactado", e aí apareceu a causa real

Pedro mandou o print do menu. A lista estava mesmo espremida, mas o rótulo
não era o culpado: **a faixa de `@media` era larga demais**. A faixa de
801–900px tinha de caber em 801px, então quem estava em 889px levava um
aperto que não precisava — medido no painel dele, 563px de lista dentro de
702px disponíveis, ou seja **139px de vão morto** entre "Configurações" e o
rodapé, com tudo comprimido no topo.

**Três degraus viraram oito** (base, 1000, 940, 890, 850, 800, 750, 700),
cada um conferido no piso da própria faixa com o pior caso de 15 itens.
Item vai de 40px a 27px em passos pequenos; margem do rótulo, de 16px a
filete. Também troquei o padding simétrico do rótulo por `margin-top` — ele
pertence ao grupo que abre, então a folga tem de ficar acima dele, não em
volta.

**Resultado medido:** varredura de 1100→590px de 1 em 1px, overflow só
abaixo de **598px** (era 613px — a escada fina é mais eficiente, não só mais
confortável). No painel real em 889px: vão morto de 139px → **93px**, item
34px → 35px, separação de grupo 3px → 12px.

Detalhe das duas tabelas de faixas em
[`../docs/changelog.md`](../docs/changelog.md); o porquê, a lição do piso de
8,8px e a regra "faixa larga é aperto disfarçado" em
[`decisions.md`](decisions.md). Cache-bust: `admin.css?v=228`.

## Sessão 2026-08-19 — Remover usuário dava erro 500

Pedro relatou "erro ao remover o usuário" na tela de Configurações > Usuários.
Não era bug de UI: `DELETE FROM usuarios` batia em FK `NO ACTION` e o `catch`
genérico devolvia 500.

Feito: **migration 073** (converte toda FK → `usuarios` em NO ACTION/RESTRICT
para `ON DELETE SET NULL`, varrendo `pg_constraint` em vez de listar nomes
fixos) + tratamento de `23503` no endpoint (409 nomeando a tabela). Front não
mudou — `_cfgRemoverUsuario` já exibia `data.error`, então **não houve bump de
`?v=N`**.

- ⚠️ **A migration ainda não rodou** — a consulta ao banco de produção foi
  bloqueada pelo classificador de permissões nesta sessão. Rodar:
  `node scripts/migrate.js 073_fk_usuarios_on_delete_set_null.sql --prod`
  (sem `--prod` vai no banco de teste). Enquanto não rodar, o sintoma continua
  — só que agora com mensagem legível em vez de 500.

## Sessão 2026-08-18 — Área segura do iOS + estudo do painel admin

Duas frentes, nenhuma delas fecha nesta sessão.

### 1. Área segura do iOS no admin (código, pronto para commit)

Continuação do conserto que o commit `f469204` fez no painel do cliente e no
login no mesmo dia. O `admin.html` ficou de fora: declarava `black-translucent`
sem `viewport-fit=cover`, e o `admin.css` não tinha **nenhum**
`safe-area-inset-top` — só os três `inset-bottom` da bottom nav.

Feito: `viewport-fit=cover` no `admin.html`; `.mob-topbar` cresce com
`env(safe-area-inset-top)`; `.main` e `.layout-cli .main` descontam a altura
nova; `.drawer-head` idem (no celular o drawer é tela cheia). Cache-bust:
`admin.css` v191, `register-sw.js` v37 nas três HTMLs, `CACHE_NAME` →
**telemetria-v46** (`admin.css` está no precache). Mecanismo documentado em
[`../docs/arquitetura.md`](../docs/arquitetura.md), seção "Área segura do iOS".

- ⚠️ **Não commitado ainda.**
- ⚠️ **Não verificado em iPhone** — não há aparelho iOS neste ambiente. Em tela
  sem entalhe `env()` vale 0 e o resultado é idêntico ao anterior, o que é
  garantido por construção (`calc(56px + 0px)`).

### 2. Estudo do painel admin (nada tocado no código)

Pedido do Pedro: aproximar o visual do admin do Chapa da landing/painel do
cliente, podendo reorganizar tudo, mas sem virar exercício teórico — tem de
continuar funcionando como a ferramenta que é.

As 15 telas foram percorridas no painel em execução contra o banco de teste. O
levantamento e os defeitos medidos estão em
[`../docs/modulos/painel-admin.md`](../docs/modulos/painel-admin.md); o "porquê"
e as duas direções descartadas, em [`decisions.md`](decisions.md).

**Pendências:**
- Nada foi alterado em `public/admin.css` nem em `public/admin.html` por conta
  do redesenho — só as mudanças de área segura acima.
- `DESIGN.md` **não** foi reescrito, de propósito: ele descreve o que foi
  construído, e no repo ainda não foi.
- Falta decidir a paleta categórica dos gráficos ApexCharts (hoje ~20 hex do
  Tailwind inline no `admin.js`) e se o app do técnico migra junto.
- O reagrupamento da nav (Agora / Em curso / Cadastro / Análise) foi proposto
  mas **não** entrou no mock — depende do uso diário, que é chamada do Pedro.
- Mocks publicados como artifact (fora do repo): comparativo de camadas e as
  quatro telas em Chapa (Chamados, Alertas, Dashboard, Configurações).

⚠️ Achado colateral: o `.env` tem **`DATABASE_URL` duplicado** (as duas em
produção, a segunda vence), e a senha de `DATABASE_URL_TESTE` foi exposta num
transcript em 18/08 — convém rotacionar no Railway.

---

## Sessão 2026-08-17 — Equipamentos com etiqueta QR (Fase 12A)

Pedido do Pedro: a oficina acumula bombas retiradas de condomínios e ninguém
sabe de onde vieram nem qual era o problema. Solução desenhada: QR impresso e
colado na bomba, que abre a ficha com todo o histórico.

**Feito:** ver [changelog](../docs/changelog.md) e
[equipamentos.md](../docs/modulos/equipamentos.md). O que não é óbvio pelo diff:

- O `roadmap.md` já previa a tabela `equipamentos` no backlog futuro, com a
  justificativa exata do pedido — o módulo saiu de lá, não do zero.
- A O.S. **já tinha** os tipos `retirada_equipamento` e `devolucao`
  (`src/routes/ordens-servico.routes.js`), sem nada do outro lado. Ligar os
  dois é a Fase 12C.
- O escopo foi cortado deliberadamente na identidade (12A). Bancada com
  estados, dias parados, peças e orçamento é 12B — a Fase A por si já mata a
  dor descrita ("de quem é e o que tem").

**Verificado contra o backend real** (banco de **teste**, servidor local e
navegador): geração de lote, PDF das duas folhas, vínculo da etiqueta em
branco, ciclo `retirada → pronto → devolucao`, upload de foto com compressão
client-side (2400px → 1280px) e os guards (401 sem token, 403 para `cliente`,
404 para código inexistente). `node --check` em todos os arquivos tocados.

**Pendências desta sessão:**
- ✅ Migration 070 aplicada em **teste e produção** (17/08). Em dev o
  `migrate.js` vai para o banco de teste por padrão; produção exige `--prod`.
- ⚠️ **`PUBLIC_BASE_URL` precisa entrar nas envs do Railway** antes da primeira
  folha real: sem ela o gerador recusa imprimir (barra host local de propósito).
- A ficha nunca foi aberta em **aparelho real** escaneando uma etiqueta
  **impressa** — o QR foi validado na tela, não no papel amassado da bancada.
- O `?v=N` de `equipamento.css`/`equipamento.js` está em `1`; ao mexer neles,
  bumpar como se faz com o admin.


## Sessão 2026-08-14 — O cabeçalho do painel vira o da landing

Pedido do Pedro: *"deixar o cabeçalho igual o da landing page, mesmo tamanho,
tamanho de logo etc"*. O "o quê" está no [changelog](../docs/changelog.md), o
fluxo em [painel-cliente.md](../docs/modulos/painel-cliente.md). O que não é
óbvio pelo diff:

- **"Igual" era falso no desktop também.** As duas barras batiam em 74px, mas
  a do painel chegava lá por `padding 17 + logo 40 + 17` — número derivado, não
  declarado. Bastava um elemento crescer dentro dela para a altura sair do
  documentado, e foi assim que ela virou 85px numa sessão anterior. Agora é
  `height: var(--barra-h)`, com os mesmos nomes de token do `landing.css`.
- **O bloqueio real estava no celular, e era o nome do prédio.** Ele obrigava a
  barra a duas linhas (~107px) e, por isso, a não grudar. As duas saídas
  possíveis conflitavam com decisões registradas: truncar tinha sido recusado
  em 14/08, e manter as duas linhas mantinha a divergência. Perguntei em vez de
  escolher; o Pedro tirou o nome da barra.
- **Ele não perdeu o papel de título da tela, mudou de lugar:** virou
  `.placa-topo`, o cabeçalho do instrumento, separado do corpo pelo sulco
  gravado. Isso é o que impede a peça de virar **etiqueta acima de manchete**,
  que é forma proibida. Se um dia encolher para mono em caixa alta, virou
  eyebrow e é para tirar.
- **A coluna inteira foi alinhada junto** (escolha dele): `.folha`, barra e
  rodapé agora usam `var(--gut)`, o recuo da `.area` da landing. A largura útil
  do painel caiu de 1160 para 1128px.
- ⚠️ **Primeira vez que o painel rodou contra o backend real.** Servidor local
  na 3001, banco de TESTE, `demo-cliente@teste.local` (estado "sem sinal").
  Todas as medições anteriores eram harness estático com `fetch` dublado.

**Aberto:**
- ⚠️ **A ação a 320px.** "Preciso de ajuda" fecha em **586,1px** no estado sem
  sinal, contra os 569 documentados — ~17px pior, porque o cabeçalho da placa
  custou ~50px e a barra só devolveu 43. A 390px folga (568,9px). Num viewport
  de 568px o botão fica parcialmente abaixo da dobra. **Não ajustei**: o
  aparelho é praticamente extinto e micro-tunar padding contra ele custa mais
  do que vale. Decisão a confirmar com o Pedro.
- **A barra de rolagem da landing não é a do painel.** O painel estiliza
  (`::-webkit-scrollbar`, 10px); a landing fica com a nativa (15,3px medidos).
  Descoberto ao comparar as duas barras; fora do escopo do pedido.
- Os quatro itens de 14/08 que continuam em aberto (âmbar quádruplo no estado
  "atenção", crista amarela, prédio em corte) seguem sem veredito.

## Sessão 2026-08-13 (parte 2) — Painel do cliente reconstruído

Pedido do Pedro logo depois da landing e do login: *"hoje acredito que está
muito ruim, e o principal problema foi tentar copiar o painel de admin"*. O
"o quê" está no [changelog](../docs/changelog.md), o fluxo em
[painel-cliente.md](../docs/modulos/painel-cliente.md) e o "porquê" em
[`decisions.md`](decisions.md). O que não é óbvio pelo diff:

- **O diagnóstico dele estava certo e era mais fundo que aparência.** O painel
  **não era inspirado** no admin — ele carregava `admin.css` inteiro (265 KB) e
  tinha 385 linhas de override por cima. Junto com a paleta vinha a
  **arquitetura de informação**: *Dashboard* e *Telemetria* existem no admin
  porque ele olha N condomínios; no cliente eram duas telas mostrando os mesmos
  3–5 reservatórios, com componentes diferentes para o mesmo dado.
- **A correção foi desacoplar, não repintar.** `cliente.css` virou folha
  autônoma mantendo os ~225 nomes de classe que o `cliente.js` emite — trocou
  o mundo sem tocar no contrato de markup. Isso é o que tornou o redesenho
  viável numa sessão.
- **A estrutura veio de sorteio, não do meu gosto.** Sete estruturas derivadas
  do que o síndico faz; o seed do Impeccable (`06d85de2`) apontou a nº 6, a
  linha do tempo. Ela venceu por razão de produto: o síndico precisa **prestar
  contas**, e o painel antigo descartava toda a temporalidade menos um gráfico.
- ⚠️ **Tirei o tanque cilíndrico em SVG** que o Pedro aprovou em julho, e pus a
  coluna d'água da landing no lugar. O motivo é o mesmo do redesenho (o
  cilindro é o componente do admin, portado), mas **é uma reversão de escolha
  dele** — está avisado e pode voltar atrás.
- ⚠️ **Quase perdi o `cliente.js`.** Um script meu de remoção de funções órfãs
  varreu até o fim do arquivo e truncou 1.879 linhas para 41. Restaurado do git
  e reaplicado. A lição virou cicatriz em [`decisions.md`](decisions.md):
  remoção em lote por script se faz com parser ou não se faz.
- **Bugs reais achados no caminho** (todos corrigidos): `wa.me` com número
  inventado; `.mob-topbar` com `sticky` estando no fim do `<body>`, logo nunca
  grudava; "Em atendimento" pintado de vermelho; tabelas sem tratamento mobile;
  sidebar recolhida sem rótulo nenhum.
- **Backend intocado.** Nenhuma rota, campo ou migration; e como não houve
  endpoint novo, o `sw.js` não foi tocado.

## Sessão 2026-08-14 — Painel do cliente: a v3 virou código

A comp v3 (`docs/comps/painel-cliente-v3.html`), refinada ao longo de 14/08,
foi **implementada** em `public/cliente.html` + `cliente.css` + `cliente.js`.
Os três arquivos foram reescritos; o backend não foi tocado. Detalhe técnico em
[`../docs/modulos/painel-cliente.md`](../docs/modulos/painel-cliente.md) e no
[`../docs/changelog.md`](../docs/changelog.md).

**O que mudou de verdade:** a navegação inteira saiu (sidebar, colapso, topbar,
KPIs, abas, buscas, tabelas, as três seções). A página virou **resposta +
história + rodapé**, e tudo que sobrou virou **ficha**: pedir ajuda, chamado
(passos + conversa + avaliação no pé), todos os reservatórios, reservatório
(gráfico + PDF) e sua conta (senha + sair). Nenhuma funcionalidade saiu.

**Três bugs reais achados na verificação, e os três só apareceram medindo:**

1. `overflow-x: clip` só no `body` **não segura** — a 390px a página rolava
   66px para o lado por causa da engrenagem que sangra. Precisa estar em `html`
   **e** `body`.
2. A prova era reconstruída a cada tick de 10s e a **lâmina d'água voltava a
   zero e subia de novo**. Num painel de nível de água, tanque esvaziando
   sozinho a cada dez segundos é a leitura errada. Agora só redesenha quando a
   assinatura da leitura muda.
3. `desdeQuando` arredondava: 40 segundos viravam "há 1 min". Virou piso.

⚠️ **Duas vezes a captura de tela mentiu** (barra "fora de posição", rodapé com
sobra) e as duas vezes o `getBoundingClientRect` mostrou que estava certo. A
regra do brief vale: medir, não olhar JPEG reduzido.

**Passada de celular, no mesmo dia (o Pedro cobrou).** Ele arrastou a página
para o lado no celular e mandou a captura. Era **a comp**, não o código: eu
tinha corrigido o `overflow-x` em `public/cliente.css` e deixado
`docs/comps/painel-cliente-v3.html` com o defeito. Corrigida — a comp é o
artefato que ele abre para revisar.

Mas a varredura em **oito larguras** (320→768), em vez de só 390, achou o
defeito que importava: ⚠️ **"Preciso de ajuda" caía abaixo da dobra nos estados
de alarme** (787px no sem sinal, 729px no de atenção, 700px no crítico, a
390px). A tese do painel — "a primeira tela é a resposta, com UMA ação" —
quebrava no aparelho prioritário, e eu não tinha visto porque só olhei o estado
calmo com atenção. Corrigido com `order` na quebra de 820px (a ação sobe, a
linha de atendimento desce para logo acima da prova), apoio mais curto e a
linha de atendimento em duas linhas. Base do botão agora: 434–564px em todos os
estados, a 390 e a 320.

⚠️ **Regra que fica: uma largura só não é verificação de celular.** Medir a
altura até a ação em todos os estados, em pelo menos 320 e 390.

**Pendências desta sessão:**

- ⚠️ **Nada rodou contra o backend real.** Harness estático com `fetch`
  dublado, contact sheet de 8 estados × 2 tamanhos (1920px e 390px).
- ❓ **O âmbar no estado "atenção"**: palavra + número + anel do tanque +
  botão, quatro regiões âmbar contra a regra de "uma vez por tela". Veio assim
  da comp aprovada — não mexi sozinho, precisa do teu veredito.
- ❓ **O gráfico da ficha perdeu o tooltip** ao sair do ApexCharts (a comp não
  previa tooltip; quem dá o valor de agora é a linha de estado no topo).
- 📋 `ja_avaliado` no SELECT da lista de chamados — uma linha que elimina as
  requisições de detalhe que hoje existem só para o convite a avaliar.
- 📋 `alertas_recentes` em `/cliente/status` (alerta que abre e nunca fecha).
- A branch `feature/landing-publica` acumula landing + login + painel v3 e
  **ainda não foi mergeada**.

---

### ⚠️ Histórico: a v1 foi rejeitada; a v2 virou a v3

> Esta seção é **registro do caminho**, não instrução. O código em
> `public/cliente.*` é a **v3**, descrita na sessão de 14/08 acima. O que
> continua valendo aqui é o diagnóstico da rejeição — por que reimaginação
> parcial é repintura.

**A v1 não era o alvo.** O Pedro a recusou no fim
da sessão: *"ficou parecido com o painel admin só que pior"*, *"o menu
colapsável não funciona tão bem quanto no admin"*, *"o que parece que mudou de
fato é o visual, e achei muito poluído"*. Ele tem razão, e o diagnóstico é
simples: **reimaginei uns 30% e repintei o resto** — a estrutura escolhida pela
skill governou uma seção, e a casca do admin (sidebar com colapso, topbar,
KPIs, abas, busca, tabelas) ficou inteira.

**A v2 está aprovada como direção** ("não está perfeito, mas dá pra ser um
norte"), e existe como comp:
[`../docs/comps/painel-cliente-v2.html`](../docs/comps/painel-cliente-v2.html).
A primeira tela inteira é uma frase ("Tem água.") com os reservatórios como
prova e uma ação; abaixo, a história do prédio; sem seções, sem navegação —
alerta e chamado abrem como ficha. Racional em [`decisions.md`](decisions.md),
estratégia durável em `.impeccable/surfaces/public-cliente-html.md`.

**O que a v2 abriu e a v3 fechou em 14/08:** a água ficou **sempre azul** (muda
o número e a palavra, não a substância); a frase do dia normal virou **"Seu
prédio está abastecido."**; o **cilindro voltou** (reproporcionado, sem limiar
dentro do tanque); e os órfãos ganharam lugar — troca de senha e "sair" na
ficha *Sua conta*, avaliação no **pé da ficha do chamado**, cliente sem
telemetria como **a mesma tela com outra resposta**, e o histórico com períodos
dentro da ficha do reservatório, que é onde o `device_id` do PDF tem de onde
sair.

⚠️ **A dúvida do merge deixou de existir**: a branch não carrega mais a v1
rejeitada, e sim a v3. Os bugs que a v1 tinha corrigido (WhatsApp com número
inventado, `.mob-topbar` que nunca grudava, "Em atendimento" em vermelho,
tabelas sem mobile) continuam corrigidos — a maioria porque as peças que os
hospedavam deixaram de existir.

## Sessão 2026-08-13 — Landing: madrugada fora, voz em primeira pessoa

Dois ajustes pedidos pelo Pedro sobre a página já redesenhada. O "o quê" está
no [changelog](../docs/changelog.md); o "porquê" em
[`decisions.md`](decisions.md). O que não é óbvio pelo diff:

- **A seção nova levou três tentativas.** (1) Três cards iguais lado a lado —
  o contêiner preguiçoso, vício da versão rejeitada em agosto; virou **uma
  placa só** dividida por cortes gravados (`--rasgo` + `--luz`), com a
  anatomia do instrumento do hero. (2) O conteúdo era "três falhas que a boia
  não reporta", que o Pedro identificou como **a seção 'Três peças no prédio'
  repetida com outro nome** — sonda / sensor de corrente / central. (3) Ficou
  o **ciclo do serviço**: medimos → avisamos → atendemos, + o painel.
  ⚠️ Duas coisas para não desfazer: não transformar a placa em cards, e não
  voltar a descrever sensores em `#servico`.
- ⚠️ **A landing tem dois leitores.** Muito texto estava escrito só para quem
  já é cliente da manutenção ("a mesma equipe que já troca a sua bomba"). O
  Pedro pegou isso. Vínculo existente agora entra sempre como condicional.
- **A tela de login entrou no escopo.** O Pedro apontou o degrau: sair da
  landing e cair num login âmbar do Mission Control parecia outra empresa.
  Refeita em split screen no mundo "Chapa". ⚠️ Como `landing.css` só é servido
  em `/`, o `login.css` **duplica** os tokens — mudança de paleta agora é em
  dois arquivos.
- ⚠️ **A `DESIGN.md` tinha uma descrição errada que me fez escrever bug.** Ela
  dizia que o anel de foco amarelo "fica por fora, a 3px", mas o `landing.css`
  sempre usou `inset` — porque `clip-path` recorta qualquer coisa pintada fora
  da caixa. Segui a doc no login e o indicador de teclado não aparecia.
  Corrigida. Se achar outra descrição da `DESIGN.md` que não bate com o CSS,
  **o CSS é a verdade**.
- ⚠️ **O contrato de posicionamento agora existe e está no `PRODUCT.md`.** Foi
  o Pedro que parou o trabalho para fechá-lo, depois de quatro rodadas de
  remendo. **Produto é protagonista** (os 20 anos são garantia, não abertura)
  e **não nos posicionamos contra ninguém**. Isso inverteu um princípio que
  estava no `PRODUCT.md` e que eu tinha derivado sozinho. Antes de escrever
  qualquer copy nova, ler o contrato — não improvisar posicionamento.
- **A pendência da revisão de 11/08 está resolvida.** O revisor pediu um olhar
  ao vivo no instrumento mobile porque coluna e número pareciam discordar;
  medido com o movimento rodando, eles **concordam** (`nível 47` /
  `--n: 46.84%`). Era artefato de captura pausada, como ele suspeitava.
- ⚠️ **`DESIGN.md` citava a madrugada em 9 pontos** (paleta, tipografia,
  layout, sombras, formas, motion). Todos corrigidos — mas se aparecer alguma
  referência a "trilho" ou "evento da madrugada" em doc que eu não peguei,
  está morta.
- **Não verificado nesta sessão:** o `POST /leads` continua exercitado só
  contra um stub local, nunca contra o backend real.

**Pendências desta sessão:**

- Confirmar com o Pedro o texto de LGPD (agora "Seus dados vão só para a nossa
  equipe comercial, para responder este contato").
- Merge para `main` ainda não feito.
- `public/alertas-front.png` e `tecnicos-front.png` estão deletados no working
  tree sem commit; o `PRODUCT.md` ainda os cita como "não usar".

## Sessão 2026-08-11 — Landing pública, segunda direção ("Chapa")

A primeira versão da landing (commit `446d1c7`) foi **rejeitada**. O que não é
óbvio pelo diff:

- **O motivo da rejeição não foi acabamento, foi conceito.** A página tinha
  sido construída como um demonstrativo de despesas de condomínio: folha de
  papel, tabela de conta com a linha do caminhão-pipa grifada a marca-texto,
  carimbo "documento ilustrativo". A ideia se sustentava no papel e não
  sobreviveu à tela — virou papelada, não peça de venda. Pedro pediu "mais
  bonito, com animações mais bonitas".
- **A direção nova saiu do próprio logo, não de referência externa.** As letras
  de GENERAL são chanfradas a 45°, com contraforma quadrada e uma lasca amarela
  dentro do G — é chapa cortada. A versão anterior tratava isso como selo de
  26px no canto e construía papel em volta. Agora o chanfro é a gramática de
  placa, botão, foto e campo.
- **"O logo aparece 3× e as 3 minúsculas"** virou: 2 aparições em escala
  confiante (40px no topo, 72px no rodapé) + 1 presença gráfica (a engrenagem
  gigante girando atrás do hero, em SVG próprio). Marca presente sem repetir
  logotipo.
- ⚠️ **Não existe vetor da marca.** Confirmado com o Pedro. Por isso as
  engrenagens foram redesenhadas em SVG e `public/logo-topo.png` foi **gerado**
  a partir de `login-logo.png` apagando a assinatura por cor. Se um SVG
  aparecer, substitui os dois.
- ⚠️ **Termos do piloto:** Pedro definiu que é **assinatura mensal, sem número
  limitado de vagas**. Preço ainda **não definido** — a página fala em proposta
  montada caso a caso e não cita valor. Não inventar.
- **Fotos liberadas:** as 5 fotos reais da equipe podem ser usadas grandes, com
  rostos. Autorização confirmada pelo Pedro.
- **Verificado em navegador real** (servidor estático só de `public/`, para não
  conectar no Postgres de produção nem acordar os jobs), em 1440×960 e
  500×749. Formulário testado só na validação de campo vazio — **o `POST
  /leads` não foi exercitado contra o backend real nesta sessão**.

**Pendências desta sessão:**

- Confirmar com o Pedro o texto de LGPD sob o botão ("Seus dados vão só para a
  equipe comercial da General, para responder este contato"). Foi escrito para
  descrever apenas o que `leads.routes.js` de fato faz, sem prometer
  não-compartilhamento.
- A claim "400+ avaliações cinco estrelas no Google" continua **não
  verificada** e por isso **não** está na página (ver `PRODUCT.md`).
- Merge para `main` ainda não feito.

## Sessão 2026-08-06 — Modal "Editar condomínio" (continuação da padronização)

Pedido do Pedro: seguir a linha de 05/08, atacando o modal de **editar
cliente/condomínio** com o de **orçamento** como referência.

**Feito:** ver [changelog](../docs/changelog.md) para o detalhe. O que não é
óbvio pelo diff:

- O padrão que importava do orçamento não era paleta nem raio de borda (já
  eram os mesmos) — era a **janela de altura fixa com trilho**. Virou casca
  compartilhada (`.modalBox.is-split` / `.modal-split` / `.modal-rail`), não
  CSS exclusivo deste modal; os próximos candidatos estão no
  [`roadmap.md`](roadmap.md).
- O trilho do orçamento guarda o **total**; aqui guarda o **mapa**. Mesmo
  papel: é o que decide o registro e o que não pode sair da vista enquanto se
  edita o endereço logo ao lado.
- `.loc-block` / `.loc-head` / `.loc-coords` foram removidos do `admin.css`.
  Grep no repo inteiro (`public/`, `app/public/`, serviços de PDF) antes de
  remover — lembrando do episódio `.tel-bombas-*`, que parecia morto e era
  usado pelo painel do cliente.
- ⚠️ **`public/cliente.html` carregava `admin.css?v=159`** enquanto o admin
  estava em 189 — **resolvido no fim da sessão**, alinhado em 189. Detalhe do
  raciocínio na terceira parte, abaixo.

**Verificado:** harness estático (Puppeteer + markup real recortado do
`admin.html` + `admin.css` real) em 1440×900, 1366×768, 1440×720 e 1024×900,
com medição de rolagem por coluna. `node --check` no `admin.js`.
**Nada rodou com backend real** — o mapa é um stand-in no harness, o Leaflet
não carregou e nenhum condomínio veio do banco.

**Segunda parte — modal do histórico tremia na ponta direita do gráfico.**
Reportado pelo Pedro na mesma sessão. Detalhe no
[changelog](../docs/changelog.md); o que vale guardar:

- **A regra de CSS que ninguém lembra:** `overflow-y: auto` sozinho **também
  torna o eixo X rolável** — quando um eixo não é `visible`, o outro computa de
  `visible` para `auto`. Foi isso que deixou um overlay vazando 5px virar um
  laço de rolagem ⇄ resize ⇄ redraw. Vale para qualquer contêiner de rolagem
  que hospede gráfico, mapa ou tooltip posicionado por JS.
- **Overlay do ApexCharts não respeita a caixa do gráfico.** O
  `.apexcharts-xaxistooltip` é centrado no cursor e vaza nas bordas. Ao pôr um
  gráfico dentro de contêiner rolável, bloqueie o eixo que não deve rolar.
- **O canvas do Apex é ~47px mais alto que o contêiner** com `height: "100%"`
  (constante; `parentHeightOffset` não muda). Quem "segura" esses 47px hoje é
  a rolagem vertical do `.modalBody` — por isso a tentativa de fechar os dois
  eixos com `overflow: hidden` **cortou a linha de datas** e foi descartada.
  Se um dia esse modal virar altura fixa, esses 47px precisam de plano.

**Terceira parte — painel de detalhe grudado, e o alinhamento do cliente.**

O `sticky` no `.ch-detail-col` (commit `cc52af8`) já valeu para as **5 telas do
admin** que usam `.ch-layout`, porque a correção foi na classe compartilhada.
O que faltava era o **painel do cliente**, que usa as MESMAS classes
(`.ch-layout` / `.ch-list-col` / `.ch-detail-col`) em Alertas e Chamados e
carrega o mesmo `admin.css`.

- **Não era uma correção de CSS, era de cache-bust.** O servidor sempre entrega
  o `admin.css` atual, o `?v=` é só chave de cache — então quem chegava com
  cache frio no painel do cliente **já estava** recebendo o arquivo novo. O
  `v=159` só prendia quem tinha cópia velha. Alinhado em `v=189`.
- ⚠️ **Efeito colateral esperado:** ao alinhar, quem estava preso no `v=159`
  pula 30 versões de `admin.css` de uma vez. As mudanças compartilhadas desde
  então que o painel do cliente consome: `.modalBox` (fio âmbar no topo),
  `.modalBody` / `.modalTools` / `.modal-sec-title`, `.f span`, `.input`,
  `.tel-select` / `.tel-historico-ctrls` / `.tel-filtros`. Nada disso foi
  conferido **no painel do cliente** — vale uma passada visual nele.
- **Medido no harness** (markup real do `cliente.html`, `admin.css` +
  `cliente.css` na ordem real, 80 alertas): sem o fix o painel ia para
  `top: -2717px`, **0 de 381px visíveis**; com o fix fica em `top: 110`, **381
  de 381 visíveis**. Igual em Alertas e Chamados, a 1440×900 e 1366×768.

**Pendente:**
- ⚠️ **Abrir o modal no painel de verdade** e conferir o mini-mapa: o container
  passou de altura fixa (280px) para `flex: 1`, e o `_miniMapaInvalidar("edit")`
  de 80ms é quem resolve o tamanho. É o único ponto do redesenho que o harness
  não consegue provar.
- Conferir o fluxo de erro do `_editMsg` com o backend (409 de CNPJ duplicado,
  por exemplo) — as cores novas só foram vistas em estático.
- ⚠️ **Passada visual no painel do cliente** depois do salto de `v=159` → 189
  (lista de classes afetadas acima).
- 📋 **Painel do cliente tem o mesmo `xaxis.tooltip` duplicado**
  (`telCliHistChart` em `public/cliente.js`). Não treme — o gráfico está num
  `.card` com `overflow: hidden`, não num contêiner rolável — mas o rótulo é
  cortado na borda. Continua fora: é mudança de JS do cliente, não de CSS.
- 📋 **Central de Atendimento (WhatsApp) tem o mesmo defeito e ficou de fora.**
  Ela usa `.wa-grid` (grid de 3 colunas), não `.ch-layout`, então não herdou
  nada. Medido com 60 conversas: a página rola 3087px, a coluna da lista **não
  rola por dentro** (3838px de altura) e a coluna de info estica junto — depois
  de rolar até o fim ela fica em `top: -2975px`. Não corrigido porque (a) a
  seção está **escondida do menu** desde `c825f66` (`style="display:none"` no
  `nav-item`), logo é UI morta hoje, e (b) o conserto ali não é "gruda o aside":
  as 3 colunas esticam juntas, então é preciso **limitar a altura do
  `.wa-grid`** para cada coluna rolar por dentro — mudança maior, que pede o
  módulo rodando com conversas reais para validar. Quando o Atendimento voltar
  ao menu, é o primeiro item a resolver.

## Sessão 2026-07-31 — GPS rastreava fora do expediente (pin às 19h)

**Sintoma (relatado pelo Pedro, 19:32):** pin de técnico no mapa fora das
08h–18h, que estava especificado desde 22/05.

**Causa:** regressão de 10/06 (`975a30a`) — a janela ficou só no JS da WebView
quando a coleta migrou pro `NativeGpsService` (Java). Detalhe completo no
[changelog](../docs/changelog.md) e a lição em [`decisions.md`](decisions.md).

**Feito:** janela virou regra do **backend** (fonte única), com o serviço Java
barrando o POST na origem e o JS mantendo só a UX. Fuso fixo
`America/Sao_Paulo`. `restaurar-defaults.sql` ganhou as duas chaves que faltavam.

**Verificado:** 22 asserções sobre a lógica de janela (conversão UTC→SP, bordas
07:59/08:00/17:59/18:00, meia-noite, 0–24, configs inválidas) + `node --check`
nos dois JS. **Não rodei contra banco nem aparelho** — esta máquina não tem
`node_modules` nem `.env`, e o Java não foi compilado.

**Pendente:**
- ⚠️ **Conferir `gps.expediente_*` no banco de produção.** Descartado como causa
  principal (o guard de prod do `seed-teste.js` entrou no mesmo commit que o
  write de 0/24, então o seed nunca rodou desprotegido), mas as chaves são
  editáveis pelo admin e valem uma olhada:
  `SELECT chave, valor FROM configuracoes WHERE chave LIKE 'gps.expediente%';`
- ⚠️ **Build do APK + teste em aparelho** — as mudanças em `NativeGpsService`,
  `NativeGpsPlugin` e `app.js` não foram compiladas nem rodadas.
- O backend sozinho já tira o pin do mapa **sem** APK novo (o `GET` filtra e o
  `POST` não grava); o APK novo é o que evita o tráfego inútil.
- Bateria **não** foi recuperada: fora da janela o GPS segue ligado, só não
  posta. Religar por `AlarmManager` ficou de fora — justificativa no changelog.

## Sessão 2026-07-30 (parte 2) — Redesenho do painel do cliente

**Direção definida pelo Pedro:** foco no **navegador**, não no app Capacitor
(sem previsão de chegar aos clientes). Mobile é prioridade; desktop precisa
parar de parecer largado. Identidade visual colada no admin.

**Ambiente de trabalho:** servidor local (`node server.js`, porta **3001**)
contra o banco de **TESTE**, com dois clientes demo semeados —
`demo-cliente@teste.local` (4 reservatórios, alertas, chamados) e
`demo-semtel@teste.local` (sem telemetria). Senha `demo1234`. Script em
scratchpad, prefixo `DEMO`/`demo-`, com `--limpar`. `OTP_DISABLED=true` em dev
faz o login pular o código.

**Feito:** ver [changelog](../docs/changelog.md) para o detalhe. Resumo do que
não é óbvio pelo diff:

- `public/cliente.css` novo — overrides do cliente, para não editar o
  `admin.css` compartilhado.
- O painel do cliente estava **defasado**, não mal desenhado: CSS preso em
  `?v=107` (admin em 149), tanque em divs enquanto o admin já tinha o SVG,
  placeholder "Meu Condomínio" fixo no HTML.
- Dois remendos antigos do `admin.css` (seletor de ID + `!important`) foram
  neutralizados por override, não removidos.

**Lição da sessão:** corrigi o mobile e quebrei o desktop — a regra do KPI
órfão ficou fora do media query e virou um card de 1606px. Desde então, medir
**os dois tamanhos** antes de dar por pronto.

**Aberto:**
- Extrair o SVG do tanque para `public/tanque.js` (hoje duplicado em
  `admin.js` e `cliente.js`). Combinado: **depois** do redesenho, em commit
  isolado, porque encosta no `admin.js`.
- Seções **Alertas** e **Chamados** do cliente: só levaram ajuste de KPI.
- Remover os dados demo do banco de teste quando não forem mais necessários.

## Sessão 2026-07-30 — Painel do cliente voltava sozinho pro login

**Sintoma:** login + OTP passavam, o painel do cliente abria e em seguida
voltava pra tela de login, sem mensagem nenhuma.

**Causa:** `public/cliente.js` tratava 401 e 403 igual (`location.href =
"/login"`) nos dois consumos de API. Como `/cliente/status` é a primeira
chamada da página, um 403 derrubava tudo antes de renderizar; o `redirectByRole`
devolvia pro painel no login seguinte, fechando o loop.

**Feito:** só 401 desloga (limpa `token`, vai pra `/login?motivo=expirado`);
403 mostra o `error` do backend via `setStatusMsg`. Helper `_erroDaResposta(r)`.
`cliente.js?v=22`. Detalhes no [changelog](../docs/changelog.md) e a regra
401≠403 documentada em [`autenticacao.md`](../docs/modulos/autenticacao.md).

**Feito (2ª parte) — avisar no login, não no painel:** `redirectByRole`
(`login.js`) tinha um `else` que mandava qualquer role não mapeada pro painel do
cliente — era a origem do loop. Virou o mapa explícito `PAINEL_POR_ROLE`, sem
destino padrão: role desconhecida e `cliente` sem `condominio_id` abortam o
login (`_abortarLogin`) com mensagem na tela. `login.js?v=2` (não tinha `?v=`
nenhum e está no precache do `sw.js`), `CACHE_NAME` → `telemetria-v40`,
`register-sw.js?v=31` nos três HTMLs.

**Em aberto:** falta confirmar *qual* dos dois casos é o do usuário real —
role diferente de `cliente` ou `condominio_id` nulo. As correções tornam o
motivo visível, mas nenhuma delas **cria** o vínculo faltante. Lembrar que o
`condominio_id` vai dentro do JWT: preencher no banco exige **novo login** pra
surtir efeito.

**Feito (3ª parte) — hard delete apaga os logins de cliente junto:** era a
causa provável do caso real. `usuarios_condominio_id_fkey` é `ON DELETE SET
NULL`, então excluir o condomínio deixava a credencial viva e sem vínculo.
`DELETE /condominios/:id/hard` agora apaga `role = 'cliente'` do condomínio
**antes** do `DELETE FROM condominios` (a ordem é obrigatória — depois o SET
NULL já apagou o vínculo). Escopo protege não-clientes e o próprio executor;
409 no lugar de 500 em `23503`; o modal de confirmação lista nome + e-mail dos
logins que serão apagados (`admin.js?v=244`).

**Verificado:** transação com `ROLLBACK` contra o banco de TESTE, 9 asserções
(escopo, CASCADE de `trusted_devices`/`login_codes`, não-clientes preservados).
Banco conferido depois — sem sobras. O resto (`login.js`, `cliente.js`) só
levou `node --check`: não dá pra rodar o app aqui, o `.env` local não tem
`DATABASE_URL` e o banco de teste não tem usuário `cliente`.

**Feito (4ª parte) — soft delete revoga acesso (opção C):** `DELETE
/condominios/:id` marcava `ativo = false` e o cliente continuava logando.
`clienteOnly` virou **async** e valida `condominios.ativo` a cada request; o
`/auth/login` barra antes de emitir sessão **e antes do atalho de dispositivo
confiável** (senão trusted device fura a revogação); `verify-otp` recheca.
`condominio_id` nulo continua indo pro handler, que dá a mensagem certa.
Aviso no `confirm()` de Inativar. `admin.js?v=245`.

**Verificado:** middleware real (módulo importado, não cópia) contra o banco de
TESTE, 7 asserções — inclusive "mesmo JWT perde acesso após soft delete e
recupera após reativar". Módulos carregam sem import circular. Sem sobras.

**Ponto em aberto (menor):** reativar o condomínio **não reativa os
reservatórios** — o soft delete desativa os dois, o `PATCH {ativo:true}` só
mexe no condomínio. O cliente volta a entrar e vê painel vazio. Já era assim
antes; a mudança só deixou mais visível.

## Sessão 2026-07-28 — App mobile: Capacitor 6 → 8 (prep Play Store)

Começou como um erro do Android Studio (*"Invalid Gradle JDK configuration ...
jbr-21"*) e virou o upgrade da Fase 7J ao descobrir que `targetSdk 34` bloqueia
a publicação a partir de 31/08/2026.

**Correções de ambiente (locais, não versionadas):**
- `app/android/.idea/gradle.xml` apontava `gradleJvm` para `jbr-21`, ausente do
  `jdk.table.xml` do Studio; `.idea/misc.xml` apontava o Project JDK para
  `jbr-17`, que também não existia. Ambos → `jbr-21` (JBR 21.0.10 embutido).
- `app/android/local.properties` não existia (o Gradle não achava o SDK). Criado
  com `sdk.dir`. É gitignored — cada máquina precisa do seu.

**Upgrade (detalhes completos no [changelog](../docs/changelog.md)):**
Capacitor 8.4.2, `minSdk 24`, `compileSdk`/`targetSdk 36`, AGP 8.13.0,
Gradle 8.14.3, Java 21 no módulo `app`. Valores tirados de
`node_modules/@capacitor/android/capacitor/build.gradle` (fonte da própria lib),
não do meu chute.

**Por que não trocamos o plugin de GPS:** avaliado
`@transistorsoft/capacitor-background-geolocation` (pago, US$ 399+, padrão de
mercado pra rastreamento em campo). Decisão do usuário: **não mexer nos dois ao
mesmo tempo** — subir a versão primeiro, testar, e só considerar a troca se o
rastreamento falhar no teste real. O plugin oficial `@capacitor/geolocation` foi
descartado: não faz background.

**Pendente desta sessão (bloqueia o merge):**
- ⚠️ **Teste em aparelho real do GPS em background** — o build passar não prova
  nada aqui. Testar com tela apagada, celular no bolso, deslocamento real, e
  conferir se os pontos chegam em `POST /tecnicos/localizacao`.
- ⚠️ `minSdk 22 → 24` derruba Android 5.0/5.1 — confirmar que nenhum técnico usa.
- Nada foi commitado; a branch tem também WIP não relacionado (`admin.js`,
  `admin.html`, `src/app.js`) herdado de `feature/app-mobile`.

**Achados do teste em produção (mesma sessão):**
- **Barra de ações do chamado sumia pra sempre depois de finalizar uma O.S.**
  Corrigido — detalhes no [changelog](../docs/changelog.md). Lição de
  diagnóstico: eu chutei duas causas erradas (fluxo de 2 estágios, chamado
  fechado) antes de simplesmente **procurar todas as referências ao elemento**
  (`grep tdCtaBar`), que revelou os dois mecanismos concorrentes de esconder
  (`hidden` vs `style.display`) em 1 minuto. Num SPA com DOM reaproveitado,
  buscar o elemento vem antes de deduzir pelo fluxo.
- **Preventiva de plano não apareceu no app.** Não era regressão do Capacitor 8:
  o chamado do plano nasce sem `tecnico_id` quando o condomínio não tem `zona`
  (ou a zona não tem exatamente 1 responsável), e `/chamados/meus` filtra por
  dono. Definir o responsável **depois** não retroage. Documentado em
  [`../docs/modulos/app-mobile.md`](../docs/modulos/app-mobile.md).
  📋 **A verificar em produção:** quantos condomínios reais estão sem `zona`
  preenchida — cada um é uma preventiva que nunca chega sozinha no celular.
- **Pedido do usuário: notificação de chamado novo.** Virou escopo fechado da
  Fase 7G no [`roadmap.md`](roadmap.md) (push via FCM). Descoberto no caminho
  que a 7G estava marcada como dependente da 7J sem motivo real — destravada.

**`app/public/config.js` apontava pro emulador.** Estava em
`http://10.0.2.2:3001` — endereço que **só existe dentro do emulador** do
Android Studio; em aparelho físico o app não alcançaria API nenhuma. Trocado
para `https://telemetria.generalbombas.com` (produção), porque o teste de GPS em
background exige o celular fora do Wi-Fi e nenhum servidor local sobrevive a
isso. **Efeito colateral:** o APK de teste grava no banco de produção — logar com
conta de técnico de teste. Pra voltar ao fluxo de dev diário, reverter essa linha
(os valores de dev estão comentados no próprio arquivo).

## Sessão 2026-07-27 — Planos: edição em massa

Pedido do usuário: na aba Planos, poder selecionar vários (ou todos) e editar
periodicidade, próxima execução e se o plano está ativo.

A seleção múltipla já existia desde 2026-07-22, mas só servia pra
ativar/desativar — o que faltava era o **edit**.

- **`PATCH /planos-manutencao/bulk`** virou edição genérica:
  `{ ids, ativo?, periodicidade_dias?, proxima_em? }`, pelo menos 1 campo.
  Reusa `_validarPayload(..., { exigirObrigatorios: false })` do PATCH
  individual e monta o `SET` dinamicamente (continua 1 query só).
  O body é **filtrado** pros 3 campos antes de validar — `condominio_id` e
  `titulo` não entram em massa de propósito (são individuais por natureza).
- **Modal em massa** (`_pmAbrirModalBulk` / `_pmSalvarBulk`, `admin.js`) reusa
  o `#pmModal` do criar/editar: todo campo com "— manter atual —" e só o que
  muda vai no PATCH. Cabeçalho do modal resume a seleção (nº de planos,
  condomínios, periodicidade atual ou "N periodicidades diferentes").
- `_pmBulkPatch(campos)` centralizou o fetch; "Ativar/Desativar selecionados"
  agora chamam esse helper (atalho mantido, não foi removido).
- `admin.css?v=142`, `admin.js?v=236`. Sem endpoint GET novo → `sw.js` intocado.

## Sessão 2026-07-23 — Telemetria: redesign da aba (só frontend)

Pedido do usuário: trocar o bar chart genérico do card "Níveis dos
Reservatórios" por uma visualização de **caixas d'água cilíndricas em SVG**,
mais melhorias secundárias na página. Aprovado remover o bar chart de vez e
usar container query pro modo compacto.

Descoberta: reservatórios **não têm limiar de nível configurável** no banco
(só `limiar_bomba`, corrente da bomba). As faixas de alerta são fixas no
backend (`nivelFromPct`: crítico `<20`, baixo `<45`). Aliei as cores da água a
esses valores e passei como parâmetro (`TEL_LIMIARES`) pro componente já ficar
pronto se um dia existir limiar por reservatório — sem inventar config no
backend agora.

- **`_telTanqueSVG(pct, offline, thresholds)`** (`admin.js`): SVG cilíndrico
  reutilizável — clipPath do corpo, água (rect + elipse de superfície), `%`
  em mono, ticks 25/50/75/100. `_telBandaAgua` decide a cor. `renderTelTanques`
  substituiu `renderTelBarChart` (removida, junto da var `_telBarChart`).
  Grid `minmax(160px,1fr)`; compacto via `@container (max-width:176px)` no tile
  (`.tel-tank { container-type: inline-size }`) — some elipse/rótulos.
- **Clique no tanque → Histórico** (`_telSelecionarNoHistorico`): seta os dois
  selects, popula reservatórios, chama `carregarHistoricoTelemetria`, marca
  `.is-selected` e rola até o card. Handler `tel-tanque` no delegation do body.
- **KPIs padronizados** via `.tel-kpi-grid .rc` (fundo/borda neutros, `::before`
  glow off, valor em mono) — sem tocar os `.rc` do Mapa/Dashboard. Ícone segue
  semântico. "Bombas ativas" agora mostra `bombasAtivas` (0, nunca traço) +
  hint "de N monitoradas".
- **Críticos vazio:** `.tel-criticos-empty` (ícone check + texto), classe
  `is-empty` no card reduz `min-height` no layout empilhado.
- **`.tel-select`** ganhou chevron SVG custom (`appearance:none`), igual à aba
  Relatórios.
- `admin.css?v=134`, `admin.js?v=224`. Sem `sw.js` (nenhum endpoint novo).

**Fusão dos cards + "Ver todos" (mesma sessão, depois do 1º corte):**
- Tabela "Reservatórios" removida (redundante com os tanques). Ações de admin
  viraram ícones por tanque (`.tel-tank-actions`, master); "+ Novo" foi pro
  header dos tanques; `renderTelBombas` deletada (+ helpers órfãos `_telCorPct`
  / `_telLvClassDeNivel`). Clique isolado em `.tel-tank-hit`.
- "Ver todos": overlay fullscreen (`_telAbrirVerTodos`/`_telFecharVerTodos`),
  fecha no X/backdrop/Esc/seleção. Tiles do overlay sem ações (`comAcoes=false`)
  pra evitar z-index com modais.
- **Pegadinha:** `.tel-bombas-*`/`.tel-bomba-*` NÃO são código morto — o painel
  do cliente (`cliente.html`/`cliente.js`) carrega `admin.css` e usa. Removi por
  engano e restaurei; deixei comentário no CSS avisando. `cliente.js` tem o
  próprio `_telCliCorPct`, então independe do admin.

**KPIs unificados (mesma sessão):** os `.rc` de todas as abas ganharam estilo
único — card neutro, número em mono, cor semântica só no ícone. Feito no CSS
base (`.rc-value` + variantes `.rc-*` reduzidas a só `.rc-X .rc-icon`), sem
editar as ~9 funções de render (todas já emitiam `.rc-head/.rc-icon/.rc-value`).
`renderTelKpis` passou a usar `rc-static`. As ~8 cópias do helper `kpi()`
continuam duplicadas no JS (dedup fica pra depois; o alinhamento visual já veio
todo do CSS).

**Dashboard + Telemetria — ajustes de layout (mesma sessão):**
- Dashboard: card "IA Insights" removido (HTML + `renderMcIaInsights` + CSS
  `.mc-ia*`/`.mc-brain*`); `.mc-bottom` de 3 → 2 colunas. Estava ligado, mas o
  conteúdo era filler derivado — o usuário pediu pra tirar.
- Telemetria: Histórico ↔ Críticos trocados de lugar. Histórico agora em
  `tel-row-main` (ao lado dos tanques — clique no tanque atualiza ali); Críticos
  em `tel-row-bottom` largura total, com `.tel-criticos-list` virando grade
  `auto-fill minmax(300px,1fr)`.
- Histórico melhorado: `annotations.yaxis` com os limiares (`TEL_LIMIARES`),
  chips `.tel-hist-stats` (atual/mín/méd/máx, só com 1 reservatório),
  empty state com ícone (`_telHistMostrarVazio`/`_telHistEsconderVazio`).
- Distribuição do container do histórico: PDF subiu pro `cardHead` (topo-dir);
  botões de período viraram segmented full-width com `flex:1` (linha própria);
  os 2 selects dividem o espaço igual (`flex:1`); chips de stats centralizados
  (`justify-content:center`). Só HTML/CSS, sem tocar JS.
- **Altura reduzida** (histórico + tanques estavam altos): como os dois estão
  na mesma `tel-row` (grid stretch), o mais alto puxava o outro. Ajustes:
  `.tel-tanques-grid` max-height 420→340, `.tel-row > .card` min-height
  360→300, paddings dos controles apertados. "Ver todos" cobre muitos tanques.
- **Espaço vazio embaixo dos tanques (screenshot 12:44):** causa real = o
  ApexCharts do histórico estava com `height:"100%"`, que não resolve dentro do
  flex e caía num padrão ~400px → card do histórico ~600px, e o card dos tanques
  (grid stretch) esticava junto.

**Reestruturação final (decisão do usuário):** o Histórico virou **modal** em
vez de card fixo na página — resolve o problema de altura de vez.
- Layout: `tel-row-main` agora = Tanques + **Reservatórios Críticos** lado a
  lado (voltou pro layout tipo original); `tel-row-bottom` removida.
- Histórico: `<div class="tel-hist-modal" id="telHistModal">` com o card dentro
  (range + selects + stats + legenda + gráfico + PDF + botão X). Abre ao clicar
  num tanque (`_telAbrirHistorico`/`_telFecharHistorico`; fecha no X/backdrop/
  Esc). Título do modal mostra o nome do reservatório clicado.
  `chart.height` fixo em **300px**. Não carrega no load da seção (só ao abrir).
- Mantidos os selects e toda a lógica de `popularFiltrosHistorico` (agora dentro
  do modal); `align-items:start` revertido (histórico saiu da linha).

**Redesign do layout (mockup 13:18):**
- Distribuição nova: linha principal = card "Reservatórios monitorados" (esq,
  1.7fr) + coluna direita (1fr) com **Reservatórios Críticos** (cima) +
  **Últimos Eventos** (baixo). KPIs intocados (só distribuição, como pedido).
- Reservatório virou **card horizontal detalhado** (`.tel-resv-card`): tanque +
  ações à esquerda; nome/condomínio/badge Online/`%` grande/barra/label de nível
  no meio; metadados (última leitura/bomba/device com ícones) à direita.
  `_telTanqueTile` reescrito; a grade virou pilha vertical (`.tel-tanques-grid`
  flex column). Overlay "Ver todos" ajustado pra colunas de 440px.
- **Tanque SVG melhorado** (`_telTanqueSVG`): gradiente de volume no corpo,
  água com gradiente + brilho na superfície, sombra no chão, realce vertical,
  escala 0–100. Não é foto 3D (precisaria de PNG) mas bem mais volumétrico.
- **Últimos Eventos** (`renderTelUltimosEventos`): feed derivado (leituras +
  alertas + offline), horário curto + ícone; "Ver todos os eventos" → alertas.
  Não é log granular de eventos (não há endpoint) — deriva do estado atual.
- Imagem do tanque: **abandonada** a pedido do usuário (o acabamento de render
  3D com água azul volumétrica não dá pra reproduzir por código com nível
  dinâmico). Removidos `_telTanqueImg`, CSS `.tel-tankimg*` e o PNG.
- **Tanque:** o usuário propôs um SVG (água por `scaleY`), integramos, mas ele
  **não gostou** → revertido pro **cilindro volumétrico** (`_telTanqueSVG` com
  `.tank-*`, água por rect+clip, gradiente de corpo/água, escala 0–100).
  Removidos `_TEL_AGUA_CORES` e o CSS `.tel-tanque*`.
- **Fix do "100" cortado:** o rótulo da escala 100 vazava na borda esquerda.
  viewBox agora `-8 0 108 126` (folga à esquerda) com ticks/labels em x=10-15/7.5.
- **Tamanho dos containers:** `.tel-row-main` com `align-items: start` (card de
  níveis na altura de conteúdo, não estica pra igualar a coluna direita).
  Ajuste fino pendente de feedback visual do usuário.

**Ajustes pós-feedback "tela vazia":**
- Ações do tanque agora: Editar / **Ver histórico** / Excluir. O "Nova chave"
  saiu do tanque e virou botão no rodapé do modal de editar reservatório
  (`btnRegenKeyRes` → `regenerarDeviceKeyReservatorio(editResId)`). O ícone do
  meio (`TEL_ACT_ICONS.historico`) dispara `tel-tanque` (abre o modal).
- Tela menos vazia: grade de tanques `auto-fit minmax(170,210)` +
  `justify-content:center` (centraliza quando há poucos), max-height 340→380.
- Modal do histórico melhorado: mais largo (780→900px), gráfico 300→340px,
  título com nome do reservatório · condomínio.
- Handler de delegação `regen-res-key` (10189) ficou órfão mas inofensivo —
  agora a chave é regerada pelo botão do modal (chamada direta).

**Dedup dos helpers de KPI (feito):** criado `kpiCard(icon, value, label,
kindCls, attrs, button)` — fonte única do markup. As ~8 cópias locais de
`kpi()` (Dashboard/Alertas/Clientes/Chamados/Contratos/OS/Avulsos/Orçamentos/
Planos) viraram aliases finos que delegam pra ele; `resumoCard` também delega
(button clicável). `renderTelKpis` mantém template próprio (tem linha de hint).
Zero mudança visual — só remove a duplicação de markup.

**Pendentes desta linha de trabalho:**
- **Validação visual:** `node -c` OK e revisão lógica, mas sem screenshot
  (usuário não quer servidor em background).
  Preview estático atualizado em scratchpad pra ele abrir. Falta conferir a
  geometria do SVG e o overlay renderizados.

## Sessão 2026-07-23 — Relatórios: redesign da aba (só frontend)

Pedido do usuário: a aba Relatórios tinha 3 cards de exportação idênticos
(Chamados/Alertas/Telemetria) ocupando muito espaço, controles nativos que
quebravam o tema escuro, 3 botões amarelos sem hierarquia e um Painel ao Vivo
enorme só pra mostrar 2 empty states. (Redesign começado com o modelo Fable,
que ficou sem tokens no meio; terminado aqui.)

Decisão de estética: manter HTML/CSS/JS vanilla + **fontes do sistema**
(Segoe UI / Cascadia) em vez de baixar Inter/IBM Plex — o pedido citava essas
fontes, mas o sistema inteiro já usa o stack nativo e o resultado visual é
equivalente sem download. Ver [`decisions.md`](decisions.md) se virar recorrente.

- **Card único "Exportar relatórios"**: segmented control (`.rel-seg`) troca
  só os filtros específicos; De/Até/Condomínio comuns e fixos (ids únicos
  `relExpIni`/`relExpFim`/`relExpCondo`). Um botão CSV primário. `_REL_EXPORT`
  agora separa `_REL_IDS_COMUNS` dos ids por tab; `_relExportarCsv()` usa a
  tab ativa (`_relTabAtiva`). **Endpoints e colunas intocados.**
- **Chips de preset** de período (`_relAplicarPreset`); editar data desmarca.
- **Controles custom** (`.rel-sel` chevron SVG, `.rel-date` calendário SVG +
  mono) escopados sob `.filter-bar` pra vencer a especificidade de
  `.filter-bar .input` (que zerava o background-image via shorthand).
- **Painel ao vivo colapsável** (`.is-collapsed` + linha `.rel-vivo-status`
  com dot verde/vermelho); auto-colapsa quando tudo operacional, respeitando
  expansão manual. Empty states via `_relEmptyCell` (ícone + texto).
- Validado visualmente com preview estático + screenshot (selects, chips,
  datas, colapso e empty state renderizando certo no tema dark).
- `admin.css?v=133`, `admin.js?v=223`. Sem `sw.js` (nenhum endpoint novo).

## Sessão 2026-07-23 — Chamado automático no alerta de nível baixo

Pedido do usuário (retomado após queda de conexão na sessão anterior):
`POST /telemetria` abrir chamado automaticamente junto do alerta de
reservatório com nível baixo/muito baixo, sem duplicar. A extração de
`_abrirChamadoAuto` (antes local em `offline.job.js`) para o módulo genérico
`src/services/chamados.service.js` — com dedup por `condominio_id +
categoria` e escalonamento de prioridade — já tinha sido feita antes da
queda; faltava só ligar isso na rota de telemetria.

- `src/routes/telemetria.routes.js`: `_notificarSeNovo` (chamada só quando o
  alerta é novo — `action === 'inserted'`, evita spam a cada leitura) agora
  também chama `abrirChamadoAuto` além do e-mail. Categoria `nivel_baixo`
  (único valor do enum pra nível, não existe `nivel_muito_baixo` separado);
  prioridade `p3` pra "baixo" e `p2` pra "muito_baixo" — se o chamado de P3
  ainda estiver aberto quando o nível cai pra muito_baixo, é escalonado pra
  P2 em vez de abrir um segundo chamado (mecanismo já existente em
  `abrirChamadoAuto`).
- Nenhuma migration nova — categoria `nivel_baixo` já existia no CHECK
  constraint desde a migration 002.

Ver [`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).

## Sessão 2026-07-22 — Planos de manutenção: seleção em massa

Pedido do usuário: reativar planos inativos só dava pra fazer um por um
(modal de edição individual). Adicionado checkbox por linha + "selecionar
todos" + barra de ações em massa (Ativar/Desativar selecionados) na tabela
de Planos. Backend ganhou `PATCH /planos-manutencao/bulk` (`{ ids, ativo }`,
uma única query `UPDATE ... WHERE id = ANY($1)`). Seleção limpa ao trocar de
aba. `admin.css?v=131`, `admin.js?v=221`, `register-sw.js?v=29`,
`CACHE_NAME` → `telemetria-v38`.

## Sessão 2026-07-22 — Relatórios: painel ao vivo + exportação CSV

Redesenho pedido pelo usuário: achava a aba Relatórios (3 abas, KPI cards,
~10 gráficos ApexCharts) confusa e queria só exportar CSV pra analisar no
Excel, mantendo um painel ao vivo enxuto pro que é estado operacional "agora"
(não faz sentido virar CSV histórico).

- **Painel ao vivo:** chamados em risco de estourar SLA (≥50% do TTR usado) +
  workload por técnico, sem filtro de período — nova rota `GET
  /relatorios/painel-vivo` (extraída do antigo `/sla-dashboard`).
- **Exportar CSV:** 3 cards (Chamados / Alertas / Telemetria), cada um só com
  filtros + botão, sem gráfico/preview na tela. `GET /relatorios/chamados`
  ganhou `primeira_resposta_em`/`tempo_resolucao_seg` crus pra permitir
  montar métricas de SLA (TTFR/TTR) via tabela dinâmica no Excel — decisão
  de não duplicar essa agregação no backend.
- **Removido:** rota + botão "Exportar PDF" de chamados (`/pdf-chamados`,
  `src/services/relatorio-pdf.service.js` — apagado, único consumidor);
  rotas órfãs `/insights` e `/sla-metricas` (já sem HTML conectado antes
  desta sessão) e `/sla-dashboard`. Link "Ver análise completa" do card IA
  Insights do Mission Control (`data-rel-tab-go="insights"`) corrigido —
  apontava pra uma aba que não existia mais.
- Cache bump: `admin.css?v=130`, `admin.js?v=220`, `register-sw.js?v=28`,
  `sw.js` `CACHE_NAME` → `telemetria-v37`.

Ver [`../docs/changelog.md`](../docs/changelog.md),
[`../docs/api.md`](../docs/api.md) e
[`../docs/modulos/chamados-sla.md`](../docs/modulos/chamados-sla.md).

## Sessão 2026-07-03 — Remove nome fixo do representante General Bombas

Migration 064: `contratos.signatario_geral_nome` tinha `DEFAULT 'Ana Paula
Martins Lima'` (054) — todo contrato novo já nascia com esse nome de pessoa
pré-preenchido no modal, sem ninguém ter escolhido isso. Removido o default
e limpos os valores existentes que ainda carregavam o default sem confirmação
de assinatura (nenhum contrato tinha sido assinado sob esse nome ainda,
conferido antes de rodar). Campo `signatario_geral_email` mantém o default
(`comercial@generalbombas.com`) — é e-mail real da empresa, não nome de
pessoa.

## Sessão 2026-07-03 — Assinatura de contratos: código de verificação + protocolo

Reforça o fluxo próprio de assinatura por e-mail (migration 056) depois de
mapear 3 pontos fracos: (1) só o link bastava pra assinar, sem 2FA; (2) o PDF
final não trazia nenhuma evidência (IP/hora/hash), só o banco tinha; (3) sem
carimbo do tempo de terceiro. Migration 063 aplicada em produção. Decisão de
não usar ZapSign/D4Sign (pagos) nem a API de assinatura do gov.br (hoje só
pra órgão público) documentada em [`decisions.md`](decisions.md#segurança-e-rbac).

- `src/routes/assinatura.routes.js`: `GET /assinar/:token` agora sempre exige
  código de 6 dígitos (enviado ao e-mail cadastrado, não a quem tiver o link)
  antes de mostrar o formulário. Novo `POST /:token/verificar-codigo` (máx. 5
  tentativas) emite um `verify_token` (JWT 15 min) exigido pelo `POST /:token`
  final; `POST /:token/reenviar-codigo` com cooldown de 60s. Rate limit por
  IP nas duas rotas novas.
- `src/services/email.js`: `sendAssinaturaCodigo`.
- `src/services/contrato-pdf.service.js`: bloco de assinatura passa a
  imprimir data/hora completa + IP + protocolo (hash SHA-256) de cada parte,
  com nota da base legal (MP 2.200-2/2001 art. 10 §2º).
- Item pendente (avaliado, não implementado): carimbo do tempo de terceiro
  independente do servidor. Toda autoridade certificadora acreditada
  ICP-Brasil é paga; alternativa gratuita seria algo como OpenTimestamps
  (âncora em blockchain) — não implementado por enquanto, considerado
  desproporcional pro caso de uso atual.

Ver [`../docs/changelog.md`](../docs/changelog.md), [`../docs/api.md`](../docs/api.md)
e [`../docs/banco-de-dados.md`](../docs/banco-de-dados.md).

## Sessão 2026-07-02 — Orçamento de peças: valor unitário opcional + total manual

Migration 062 aplicada em produção: `orcamento_linhas.valor_unitario` deixou
de ser `NOT NULL DEFAULT 0` (item sem preço lançado vira `NULL` de verdade,
não `0`). PDF de peças (e de serviço) omite a coluna de valor pra item sem
preço em vez de mostrar "R$ 0,00". `orcamentos.valor` (coluna que já
existia) virou também o campo **"Valor total (manual)"** no modal de
orçamento avulso — sobrepõe a soma dos itens no PDF e nas listagens quando
preenchido; vazio, mantém a soma automática de sempre. Ver
[`../docs/changelog.md`](../docs/changelog.md) e
[`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).

## Sessão 2026-07-01 — Orçamento avulso: tipo de serviço

Migration 060 (`orcamentos.tipo`) concluída e aplicada em produção. Orçamento
avulso agora suporta peças/serviço (padrão), limpeza de reservatório de água
potável, dedetização, ou os dois combinados — mesma tabela e timbrado do
orçamento de peças, mas o PDF ramifica pra um layout descritivo por cláusulas
(Objeto/Escopo/Garantia, fixas por tipo) com valores separados por serviço no
final, em vez da tabela de itens. Ver [`../docs/changelog.md`](../docs/changelog.md) e
[`../docs/modulos/ordens-servico.md`](../docs/modulos/ordens-servico.md).

## Foco atual — Pendentes pós-sessão 2026-06-15 (ZapSign + deploy)

---

## Foco anterior — Contratos ZapSign + preparação para deploy

O grosso das funcionalidades está concluído. Novo módulo de assinatura digital
de contratos via ZapSign foi implementado nesta sessão — falta rodar a migration
e configurar o token no Railway.

### Pendente pós-sessão 2026-06-15
- Rodar `node scripts/migrate.js 054_contratos_zapsign.sql` em produção.
- Criar conta ZapSign e adicionar `ZAPSIGN_API_TOKEN` no Railway.
- Configurar webhook ZapSign: `POST /contratos/webhook/zapsign` (sem auth).
- Reverter `OTP_DISABLED` para produção (ver `memory/project_otp_disabled.md`).

- **Banco de produção (Railway) limpo** de dados de teste — sobrevivem apenas
  logins e configurações. Scripts: `migrations/limpar-dados-teste.sql` (DELETE
  explícito, sem TRUNCATE CASCADE) + `migrations/restaurar-defaults.sql`.
- Branch `feature/app-mobile` precisa ser **mergeada/deployada na main** para o
  Railway.

## Funcionalidades em desenvolvimento / pendentes

### Gateway WhatsApp — Meta Business API · CÓDIGO PRONTO, PENDENTE CONFIGURAÇÃO
Código migrado de Evolution API → **Meta WhatsApp Business API** (número
verificado, zero risco de ban). Falta só a configuração externa:
1. Criar app no developers.facebook.com (tipo Business) + produto WhatsApp.
2. Cadastrar número e obter `WHATSAPP_PHONE_NUMBER_ID`.
3. Gerar token permanente `WHATSAPP_ACCESS_TOKEN` (Usuário do Sistema).
4. Configurar webhook na Meta: `https://SEU_DOMINIO/whatsapp/webhook`,
   verify token `general-bombas-verify-2026`.
5. Testar fluxo completo com número real.

Envs necessárias: `OPENAI_API_KEY`, `WHATSAPP_VERIFY_TOKEN`,
`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

### Fase 10 — Treinar IA com histórico · 🟡 EM ANDAMENTO
- **10A — Curadoria** ✅ concluída (Migration 038): qualidade do atendimento +
  export NDJSON com PII scrubbing.
- **Bloqueio de volume:** few-shot/fine-tuning só fazem sentido com ~500+
  conversas curadas. Hoje há ~1 conversa (WhatsApp real ainda não conectado).
  A infra está pronta; o dataset cresce com o uso.
- **10B (few-shot por categoria)**, 10C (A/B), 10D (fine-tuning), 10E
  (guardrails) — aguardando massa crítica de conversas.

### Itens adiados conscientemente
- **GPS background no APK** ✅ `@capacitor-community/background-geolocation@1.2.26` instalado; `_gpsAbrirWatch()` usa o plugin nativo no APK e `watchPosition` como fallback web. Detalhes em [docs/modulos/app-mobile.md](../docs/modulos/app-mobile.md).
- **7G — Push notifications nativas** ⏸️ depende da 7J (publicação nas lojas).
- **7J — Publicação Play Store** — pendente.
- **WebSocket no WhatsApp** — adiado; polling de 5s suficiente para o volume.

## Próximos passos (da última sessão, 2026-05-28)

1. Cadastrar demais usuários (técnicos, admin_viewer) via Configurações →
   Usuários.
2. Cadastrar condomínios e reservatórios reais.
3. Configurar Meta for Developers (credenciais WhatsApp).
4. Subir branch `feature/app-mobile` para Railway.
5. Testar fluxo completo com número WhatsApp real.
6. 10B — few-shot por categoria (aguardar volume de conversas curadas).
7. 7J — publicação Play Store.

## Melhorias recentes (sessão 2026-06-17 — Seção Contratos no admin)

- **Nova seção "Contratos"** na sidebar (entre Orçamentos e Planos): tabela com filtros (status + tipo + busca), 4 KPIs (Ativos / Vencendo / Vencidos / MRR), badge de alertas na nav. `admin.js?v=183`.
- **"+ Novo contrato"** via mini-modal picker de cliente (av-modal). Clique na linha abre modal de edição existente.
- Seção recarrega automaticamente ao salvar/encerrar contrato.

## Melhorias recentes (sessão 2026-06-17 — PDF orçamento: paginação por medição real)

- **Puppeteer two-pass em `orcamento-pdf.service.js`:** passagem 1 mede 5 valores reais via DOM (altura do cabeçalho, overhead seção itens pág 1 e pág 2+, altura de linha com/sem ficha); passagem 2 usa esses valores em `renderHTML(dados, areaP1, medidas)` — zero constantes chutadas.
- **Correção raiz do espaço branco:** `padding-bottom` estava em 49mm/45mm mas o endereço do timbrado fica a ~22mm do fundo. Reduzido para 25mm → `pagina-body` 244mm (pág 1) e 224mm (pág 2+). `AREA_P2 = 224mm`.

## Melhorias recentes (sessão 2026-06-15 — contratos ZapSign + sidebar)

- **Módulo de contratos + assinatura digital (ZapSign):** migration 054, `contrato-pdf.service.js` (PDF com papel timbrado, 11 cláusulas), `zapsign.service.js` (API), 4 novos endpoints em `contratos.routes.js`, modal admin expandido com signatários/descrição/painel de assinatura. `admin.js?v=179`.
- **Sidebar animation:** choreografia redesenhada; `is-animating` desabilita backdrop-filter no CSS durante a transição. `admin.css?v=117`.
- **Texto "30 dias" trusted devices corrigido** em `login.html` e `admin.html`.
- **Email OTP separado:** `SMTP_FROM_OTP` env var para remetente do OTP.

## Melhorias recentes (sessão 2026-06-15 — correções de crash APK)

- **Crash no primeiro login corrigido:** `NativeGpsService.configure()` chamava `startForeground()` na binder thread sem try-catch. Exceções Java escapavam para o processo e matavam o app silenciosamente. Envolvido em try-catch.
- **Permissões Android faltando adicionadas:** `FOREGROUND_SERVICE` e `FOREGROUND_SERVICE_LOCATION` ausentes do `AndroidManifest.xml` causavam `SecurityException` no `startForeground()`. Ambas adicionadas.
- **`NativeGpsPlugin.start()` protegido:** try-catch para converter exceções em `call.reject()` em vez de crash.
- **`requestBatteryExemption` com try-catch:** previne crash em ROMs sem suporte a `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
- **Chip GPS "Fora do expediente" durante inicialização corrigido:** `gpsRenderChip()` agora distingue "fora do horário" de "dentro do horário aguardando GPS".
- **Chip GPS demora atualizar corrigido:** `gpsRenderChip()` adicionado após `GPS.active = true` nos três caminhos de `_gpsAbrirWatch()`.
- **Auto-login com retry:** tenta `/auth/me` até 2 vezes com 2s de espera entre tentativas.

## Melhorias recentes (sessão 2026-06-10 — UX admin e app mobile)

- **Modal de O.S. (admin) redesenhado:** layout flat com `os-vsec-title` (border-bottom, uppercase) em vez de cards com borda. 2 colunas para Identificação+Check-in e Itens+Correntes. `admin.css?v=113`, `admin.js?v=174`.
- **Novo chamado — seletor P1-P4:** wizard Q1-Q3 removido; 4 cards diretos com cor e prazo. `admin.js?v=173`.
- **Atribuir técnico no mapa:** filtrado por `cargo=tecnico`; feedback visual; estado "Técnico: Nome [Alterar]". `admin.js?v=176`.
- **Hard delete de condomínio corrigido:** bug na coluna `alerta_comentarios.chamado_id` (não existe; correto é `alerta_origem + alerta_id`).
- **App mobile — 4 melhorias:** card de mensagens oculto quando vazio; botão "Chegou ao local" removido (iniciar atendimento registra chegada); GPS oculto na tela de assinatura fullscreen.
- **App mobile — crash GPS Android 14 corrigido:** `_gpsAbrirWatch()` verifica permissão via `navigator.permissions.query` antes de chamar `NativeGps.start()` — evita `SecurityException` nativa que derrubava o app.
- **App mobile — foto na O.S. (chooser + loading + erro):** bottom sheet com opções Câmera/Galeria; estado "Enviando…" durante upload; compressão 1200px/72%; erros agora exibem mensagem legível.

## Melhorias recentes (sessão 2026-06-08 — GPS staleness + ajustes admin)

- **Pin de técnico "stale":** `_tecStale()` retorna `true` quando `capturada_em` tem mais de 3 min. Pin cinza/opaco + sem pulse. Tooltip/popup indicam quando foi o último sinal. Aplicado tanto no MC map quanto na seção Mapa.
- **"Top 5 condomínios" removido** (redundante com "Condomínios mais problemáticos").
- **Hard delete de condomínio:** cascata completa — chamados, OS, orçamentos, leituras, alertas, WhatsApp. Usuários recebem `SET NULL` (não deletados).
- `admin.js?v=147`, `admin.css?v=103`.

## Melhorias recentes (sessão 2026-06-08 — APK de teste)

- **Projeto Android gerado** (`app/android/`) — `@capacitor/android@6.1.0`, permissões GPS no manifesto, ícone via `@capacitor/assets` (favicon.png).
- **`API_BASE` corrigido:** `androidScheme: "https"` fazia o protocolo ser `"https:"` em vez de `"capacitor:"`, desviando todas as chamadas para `https://localhost`. Fix: `|| origin === "https://localhost"` no detector em `app/public/app.js`.
- **Chip GPS reposicionado:** `top: 10px` sobrepunha o header do técnico → `top: calc(env(safe-area-inset-top, 0px) + 72px)`.
- **Footer "GPS aguardando..." corrigido:** `watchPosition` não atualizava `TC.geo`; agora sincroniza a cada fix válido.
- **`OTP_DISABLED` sem guarda de prod** — temporário para testes, reverter após.
- **Railway** configurado para branch `feature/app-mobile`; `CORS_ORIGINS` inclui `https://localhost`.

## Melhorias recentes (sessão 2026-06-05 — tarde)

- **GPS técnicos — correções e UX de sinal fraco.**
  - Conflito de rotas corrigido: `tecnicosLocalizacaoRouter` antes de `tecnicosRouter` em `app.js`.
  - `GPS.lastError = "low_accuracy"` quando `acc > 15 km`; chip "Sinal fraco" + banner orientando o técnico.
  - `maximumAge` revertido para 30 000 ms.
  - Ícone de pin de técnico unificado entre MC map e mapa normal (`_tecPinIcon()`).
  - Botões de ações em Configurações → Usuários viram ícones 28×28 px.
  - `<meta name="mobile-web-app-capable">` adicionado ao app mobile.
  - `admin.js?v=144`, `admin.css?v=102`.

## Melhorias recentes (sessão 2026-06-05)

- **Ajustes de layout — ch-layout (Alertas, Chamados, Clientes, Colaboradores).**
  - `.content` virou flex container; `.section.is-active` ganhou `flex: 1`.
  - Lista da esquerda (`.ch-list-col`) vai até o fundo da página via `align-self: stretch`.
  - Painel de detalhes (`.ch-detail-col`) tem altura do conteúdo — pequeno quando vazio.
  - `admin.css?v=101`.

- **Seção "Técnicos" virou "Colaboradores".** Migration 048 adicionou `cargo` (tecnico | adm | gestor | ti) à tabela `tecnicos`. Tabs de filtro por cargo, modal com select de cargo, detalhe e KPIs adaptados. Chamados/disponibilidade só aparecem para cargo=tecnico.

- **RBAC: 3 tipos de login no painel admin.**
  - Novos roles: `gerente` (acesso total + config restrita a "conta") e `operador` (só Monitor + Chamados + config "conta").
  - `admin_viewer` removido do fluxo de cadastro; roles TEXT livres na tabela `usuarios`.
  - Card de criação de acesso atualizado para selecionar o role.

## Melhorias recentes (sessão 2026-06-03 — tarde)

- **Migrations 045 e 046 aplicadas.**
  - 045: `condominios.email VARCHAR(255)` — campo de e-mail para envio de orçamentos.
  - 046: remove `idx_contratos_ativo_uniq` — agora um condomínio pode ter múltiplos
    contratos ativos simultaneamente.
- **admin.css:** estilos para lista de contratos (`.ctr-list`, `.ctr-row`, etc.),
  spinner de loading do mapa (`.mp-map-loading`), ajuste de cor do `thead` e
  proporção da coluna `.cc-info` na lista de clientes.

- **Remoção da aba "Contatos" do modal de cliente.**
  - Aba era exclusiva para pré-cadastro de contatos WhatsApp; sem WhatsApp ativo
    só gerava confusão. Removidos: tab/pane no HTML, modal wcOverlay, ~150 linhas
    de JS e 4 rotas backend. Tabela `clientes_whatsapp` preservada no banco.

## Melhorias recentes (sessão 2026-06-03)

- **PDF de orçamento: dois bugs corrigidos.**
  - `buscarDadosAvulso` usava só `c.nome`; agora usa `COALESCE(nome_fantasia, nome)` —
    regressão pós-migration 044 que fazia o PDF mostrar a razão social como nome principal.
  - Puppeteer v22+ (novo headless) precisa de `--disable-gpu` + `--no-zygote` em
    containers sem GPU; sem elas o Chrome crashava no Railway. Corrigido em
    `orcamento-pdf.service.js` e `os-pdf.service.js`.

- **Mapa: troca de tiles CartoDB → OpenStreetMap.**
  - CartoDB causava mapa em branco no F5 (rate-limit silencioso em prod → browser
    cacheava respostas de erro) e tiles faltando em blocos no Ctrl+Shift+R.
  - `_criarTileLayer` agora usa `tile.openstreetmap.org`; tema dark preservado
    por `className: "map-tiles-dark"` + CSS `filter: invert/hue-rotate` só no
    pane de tiles. Marcadores não são afetados.
  - `admin.css?v=81`, `admin.js?v=97`.

## Melhorias recentes (sessão 2026-06-02)

- **Cadastro de clientes — Nome Fantasia + CNPJ persistido.**
  - Migration 044: `condominios.nome_fantasia TEXT` (nome principal de exibição).
  - `nome` passa a ser tratado como razão social (obrigatório); `nome_fantasia`
    é opcional e tem prioridade na UI (tabela, detalhe lateral, modal).
  - CNPJ agora é **gravado no banco** (antes era só lookup): incluído nos
    endpoints POST/GET/PATCH e no payload dos dois modais (novo e editar).
  - Modal "Novo cliente" redesenhado em **dois painéis horizontais** (campos
    em grid 2 col + mini-mapa ao lado); largura 1 100 px.
  - Painel lateral: CNPJ formatado, razão social como subtítulo quando há
    nome fantasia; busca por texto inclui `nome_fantasia`.

## Melhorias recentes (sessão 2026-06-01)

- **App mobile — camada visual HUD "Painel de comando"** (`app/public/app.css`,
  só mobile, não toca admin/site). Bloco aditivo no fim do CSS + tokens
  `--hud-*` no `:root`: grid técnico + scanline de fundo (estáticos), números/IDs
  em monospace, headers uppercase tracked com tique âmbar + glow no head-icon,
  hairline âmbar nos headers, indicador de aba ativa no bottom-nav, linha de
  dados animada no login e anel de varredura no splash. Reversível.
- **Corner-brackets âmbar descartados** após review visual (poluíam — pareciam
  "cantos de quadradinho amarelo" repetidos em todo card). Ver
  [`decisions.md`](decisions.md).
- **Pegadinha corrigida:** redefinir `position: relative` em `.cli-nav` /
  `.app-header*` quebra o `position: sticky` original (mesma especificidade,
  regra do HUD vinha depois) → menu/header "desciam" com o scroll. Pseudos de
  HUD funcionam direto sobre o `sticky`, sem precisar de `relative`.
- **Legibilidade dos KPIs:** labels dos `.rc` ficam na fonte normal; só os
  valores numéricos em monospace.

## Melhorias recentes (sessão 2026-05-28)

- Role `master_admin` **removido** (nunca foi atribuído; hierarquia real é
  admin / admin_viewer / tecnico / cliente).
- App cliente: botão Suporte no nav da Conta + KPIs clicáveis de chamados.
- Chamados: "Em atendimento" só via app do técnico com GPS (`/iniciar-atendimento`);
  `PATCH /chamados/:id` bloqueado para esse status.
- IA: function `buscar_status_tecnico` (ETA via GPS+Haversine), escalada por
  frustração/compromisso comercial, anti-duplicata de chamado.
- Admin: lógica de badges de notificação corrigida.
- PDF de orçamento: **Puppeteer singleton** (sem cold start de 10-20s no Railway)
  + `waitUntil: domcontentloaded`.
- Auth: `OTP_DISABLED` lido com `.trim()`; `redirectByRole` inclui
  `tecnico → /tecnico/painel`.

## Pendências conhecidas (2026-07-29)

- **Bug de fuso em colunas `DATE`: os três PDFs foram corrigidos** (orçamento,
  contrato e O.S. — ver [changelog](../docs/changelog.md)). Guardar o **padrão
  do defeito**, que tende a reaparecer: passar coluna `DATE` por
  `toLocaleDateString(..., { timeZone })` com o servidor em UTC devolve **um dia
  a menos**. `DATE` é dia de calendário e não deve sofrer conversão de fuso;
  `timestamptz` deve.
  - Regra prática ao escrever qualquer formatação nova: confira o tipo da coluna
    antes de escolher o formatador, e nunca coalesça `DATE` com `timestamptz`
    num `||` cru — cada um precisa do seu.
  - Colunas `DATE` que **ainda não** passam por PDF e valem auditoria se forem
    exibidas: `data_nascimento` (perfil do técnico), `proxima_em` e `ultima_em`
    (planos de manutenção).
- **`DELETE /tecnicos/:id` é hard delete sem rede de proteção.** Agora está
  liberado ao gerente (decisão de 29/07), e o endpoint faz
  `DELETE FROM tecnicos` direto — sem soft-delete, sem checar vínculos, sem
  confirmação no backend. As FKs salvam o histórico de negócio
  (chamados/O.S./zonas são `ON DELETE SET NULL`), mas `tecnico_localizacoes` e o
  histórico de GPS são `ON DELETE CASCADE` e **somem junto**. Se um dia precisar
  de auditoria de rastro, virar soft-delete (`ativo = false`) é o caminho.
- ~~**Restrição do operador é só de UI**~~ — resolvido em 27/08/2026: o corte
  passou a ser no guard (49 rotas para `gestaoOnly` + saída de `equipeInterna`),
  e Contratos saiu do menu do perfil.

## Meta Tech Provider — retomar em 24/11/2026

Portfólio e app criados na interface da Meta; adesão independente; empresa **Em análise**. Categoria gravada e logo existente carregado. Preparadas minutas de privacidade e exclusão e roteiro com duas demonstrações reais. Ainda não publicado, sem vídeos gravados, sem credenciais alteradas. Não enviar o checkout inteiro para produção: havia mudanças prévias de outros trabalhos. [Páginas, roteiros e pendências](../docs/modulos/meta-tech-provider.md).

### Meta — páginas no ar em 24/11/2026

Commit `8f212a8` publicado, páginas de privacidade/exclusão HTTP 200 e links salvos na Meta. Destinatário de teste confirmado. Consentimento final restrito à Test Messaging Account aguarda autorização; sem token ou mensagem enviados até este registro. [Estado e próximos passos](../docs/modulos/meta-tech-provider.md).

## 03/12/2026 — Proteções do atendimento e GPT-6 Luna low

Implementação local a pedido do usuário após comparar o prompt da General com o Petzu. O usuário fará a seleção do modelo. Sem deploy e sem acesso/mudança de produção. Sem migration. Código e regressões em [WhatsApp e IA](../docs/modulos/whatsapp-ia.md#proteções-do-atendimento-e-gpt-6-luna-low-03122026). Falta publicação; chave e ensaios reais validados no complemento abaixo. Manter o fluxo comercial distinto da emergência P1; não importar os marcadores textuais do Petzu para o function calling da General.

Validação: 187 verificações aprovadas — 32 locais (incluindo transporte simulado do SDK Responses) + 155 no banco de teste: confirmação 41/41, falhas 14/14, escalação 19/19, segurança/envio 35/35, coexistência 33/33 e ficha do condomínio 13/13. A primeira rodada de segurança revelou duas regressões; após corrigir avanço do cadastro e validação da busca vazia, a repetição passou. IA, Meta e e-mail foram simulados; não houve chamada ao modelo real. Sintaxe e diff conferidos.

Complemento após configurar OPENAI_API_KEY: chave validada com o GPT-6 Luna low real. Passaram o teste de duas chamadas com ferramenta fictícia e seis cenários usando o prompt atual (emergência P1, chamado com confirmação, orçamento, pedido de humano, tentativa de extração do prompt e telemetria sem leitura). Banco, registros e histórico foram simulados; nenhum WhatsApp foi enviado. É uma amostra de comportamento, não garantia contra todos os erros. Sem deploy ou alteração da seleção em produção.

## 03/12/2026 — Menu inicial com quatro opções

Implementação local a pedido do usuário: suporte/chamados, orçamento, financeiro e conhecer telemetria. O usuário retirou expressamente a opção de “falar com atendente” do menu. Texto livre permanece; menu não bloqueia urgência nem cria chamado ao clicar. Financeiro encaminha à fila humana existente. Sem migration, deploy ou envio a contato real. Testes e detalhes em [WhatsApp e IA](../docs/modulos/whatsapp-ia.md#menu-inicial-opcional-03122026).

Validação do menu: 219 verificações aprovadas — 26 casos do menu sem serviços externos, 32 regressões locais das proteções/Luna, 6 casos SQL/recibos do menu no banco de teste e 155 regressões anteriores do WhatsApp (41 confirmação, 14 falhas, 19 escalação, 35 segurança/envio, 33 coexistência, 13 ficha). Meta, IA e avisos foram simulados nesta rodada; os dados fictícios do banco foram removidos. A lista final tem quatro opções, sem atendente. Sintaxe e diff conferidos; sem deploy ou envio a contato real.

## 03/12/2026 — Apresentação de telemetria e revisão final do roteiro

A pedido do usuário, a opção 4/pedido escrito de conhecer telemetria envia o PDF fornecido e passa para uma pessoa. Arquivo copiado sem alteração para `materiais/whatsapp`; documento real não foi enviado a contatos nesta sessão. Roteiro revisado e exportado em TXT. Configuração personalizada do painel não foi sobrescrita: após publicar, restaurar o padrão para usar todo o texto novo. Sem migration. Detalhes em [WhatsApp e IA](../docs/modulos/whatsapp-ia.md#apresentação-de-telemetria-e-roteiro-revisado-03122026).

Validação final do fluxo e roteiro: 235 verificações aprovadas — 73 locais (8 de mídia, 31 de menu e 34 de proteções/Luna) e 162 no banco de TESTE (7 de menu/recibos, 41 de confirmação, 14 de falhas, 19 de escalação, 35 de segurança/envio, 33 de coexistência e 13 de ficha). Meta e avisos simulados; dados fictícios removidos. Também passaram 8/8 cenários com GPT-6 Luna low real, usando banco e documentos simulados. Sintaxe e diff conferidos. Nenhum PDF/WhatsApp foi enviado a contato real; sem deploy nesta sessão.
