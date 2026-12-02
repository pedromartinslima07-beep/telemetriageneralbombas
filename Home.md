---
tags:
  - projeto
  - moc
aliases:
  - Home
  - Mapa de Conteúdo
  - Índice
---
# 🧠 Home — Telemetria General Bombas

Ponto de entrada do "segundo cérebro" deste projeto. Plataforma de telemetria
IoT + gestão de manutenção predial (reservatórios/bombas, WhatsApp+IA, chamados,
O.S., app mobile). Visão completa em [`README.md`](README.md).

> Convenção de navegação: links em markdown (`[texto](arquivo.md)`) — funcionam
> no GitHub **e** alimentam o grafo/backlinks do Obsidian. Tags em
> `frontmatter` permitem filtrar por `#projeto`, `#fluxo`, `#doc/*`, `#contexto/*`.

---

## 🧭 Contexto e direção (`memory-bank/`)

Por que o projeto existe, onde está e para onde vai.

- [`projectbrief.md`](memory-bank/projectbrief.md) — objetivo, stack, princípios `#contexto/visao`
- [`current-state.md`](memory-bank/current-state.md) — arquitetura, módulos, o que está pronto `#contexto/estado`
- [`active-work.md`](memory-bank/active-work.md) — foco atual e pendências `#contexto/em-andamento`
- [`roadmap.md`](memory-bank/roadmap.md) — fases, descartados, backlog futuro `#contexto/roadmap`
- [`decisions.md`](memory-bank/decisions.md) — **o "porquê"**: decisões, descartados, lições `#contexto/decisoes`

## 📚 Documentação técnica (`docs/`)

O "o quê" e o "como".

- [`arquitetura.md`](docs/arquitetura.md) — estrutura de pastas, dependências, integrações `#doc/arquitetura`
- [`banco-de-dados.md`](docs/banco-de-dados.md) — tabelas, relações, migrations `#doc/banco`
- [`api.md`](docs/api.md) — endpoints REST por módulo e role `#doc/api`
- [`changelog.md`](docs/changelog.md) — histórico por migration e fase `#doc/changelog`
- [`vocabulario.md`](docs/vocabulario.md) — como o sistema fala: quais siglas ficam, quais saem, e por quê `#doc/vocabulario`

## 🔄 Fluxos de negócio (`docs/modulos/`)

Como cada coisa funciona ponta a ponta. Índice em [`modulos/README.md`](docs/modulos/README.md).

- [`autenticacao.md`](docs/modulos/autenticacao.md) — login + OTP + trusted device `#fluxo`
- [`telemetria.md`](docs/modulos/telemetria.md) — ESP32 → leitura → alerta → retenção `#fluxo`
- [`whatsapp-ia.md`](docs/modulos/whatsapp-ia.md) — atendimento, state machine, curadoria `#fluxo`
- [`chamados-sla.md`](docs/modulos/chamados-sla.md) — criticidade P1–P4 e SLA `#fluxo`
- [`ordens-servico.md`](docs/modulos/ordens-servico.md) — O.S., orçamentos, GPS `#fluxo`
- [`equipamentos.md`](docs/modulos/equipamentos.md) — identidade da bomba, etiqueta QR, oficina, e o painel do técnico no navegador `#fluxo`
- [`mapa-geocoding.md`](docs/modulos/mapa-geocoding.md) — geocoding híbrido + proxy de tiles `#fluxo`
- [`app-mobile.md`](docs/modulos/app-mobile.md) — Capacitor, GPS background (limitação + solução pendente) `#fluxo`
- [`landing-publica.md`](docs/modulos/landing-publica.md) — página `/`, captação de lead, sistema visual "Chapa" `#fluxo`
- [`painel-cliente.md`](docs/modulos/painel-cliente.md) — painel do síndico: "a resposta, não o painel", sem seções, tudo abre como ficha `#fluxo`
- [`orcamentos-envio.md`](docs/modulos/orcamentos-envio.md) — as duas opções de envio do orçamento e por que as listas de destinatários são diferentes `#fluxo`
- [`nota-fiscal.md`](docs/modulos/nota-fiscal.md) — nota do orçamento aprovado pelo Omie: uma nota por orçamento, molde copiado das notas feitas à mão, kill-switch `OMIE_EMISSAO` `#fluxo`
- [`orcamento-documento.md`](docs/modulos/orcamento-documento.md) — orçamento enviado abre como documento (Editar abre o formulário), desconto em % ou R$ visível ao cliente, fotos no PDF e no painel (migration 105) `#fluxo`
- [`pecas-no-orcamento.md`](docs/modulos/pecas-no-orcamento.md) — a linha de peça do orçamento nasce ligada ao produto do Omie: ✅ fase A (sugestão ao digitar, preço da última vez, bitola na busca) e B (peças da O.S. usadas e a orçar, migration 094); 🟡 C (fila do Hoje feita; contagem espera Relatórios) `#fluxo`
- [`painel-admin.md`](docs/modulos/painel-admin.md) — painel de operação: as 15 telas, os 3 moldes, os defeitos medidos e a direção proposta `#fluxo`
- [`redesenho-admin.md`](docs/modulos/redesenho-admin.md) — 📋 plano aprovado: o condomínio como eixo do admin, menu de 15 para 9, fundo claro `#fluxo`
- [`agenda.md`](docs/modulos/agenda.md) — agenda da empresa: compromissos, retornos, contratos, preventivas e o faturamento dos contratos do Omie (só leitura) `#fluxo`
- [`omie-integracao.md`](docs/modulos/omie-integracao.md) — plano do que trazer do Omie: contratos ligados ao prédio, faturamento do dia 1, contas a receber (marcar à mão e conferir pelo arquivo do banco), a pagar, cadastro e caixa `#fluxo`
- [`guias-tributos.md`](docs/modulos/guias-tributos.md) — o PDF da guia (DAS, DARF, FGTS…) que o contador publica no Onvio vira conta a pagar no Omie: leitura do código de barras, conferência, travas contra lançamento em dobro `#fluxo`
- [`cobranca-avisos.md`](docs/modulos/cobranca-avisos.md) — a nota sai do Omie para os mesmos e-mails de sempre (bloco Email da O.S.) e os avisos de cobrança por e-mail (antes, no dia, 1ª e 2ª cobrança), com aprovação `#fluxo`
- [`orcamentos-vencimento.md`](docs/modulos/orcamentos-vencimento.md) — o orçamento enviado que vence sem resposta é arquivado sozinho, lembrete ao cliente 5 dias antes, e apagado (com cópia na lixeira) depois do prazo `#fluxo`
- [`relatorios-dashboard.md`](docs/modulos/relatorios-dashboard.md) — o dashboard de Relatórios: o período contra o anterior, as réguas de cada número `#fluxo`
- [`painel-novo.md`](docs/modulos/painel-novo.md) — o painel novo e a emissão pelo Omie só para os e-mails da `PAINEL_NOVO`; os outros logins veem a cópia congelada do admin de antes `#fluxo`
- [`painel-operador.md`](docs/modulos/painel-operador.md) — painel do turno: a fila ordenada pelo SLA que estoura primeiro, com a evidência dentro do item `#fluxo`

## 🎤 Apresentações (`docs/apresentacoes/`)

- [`painel-sindica`](docs/apresentacoes/painel-sindica/README.md) — 7 slides comerciais sobre o painel do cliente, com telas reais do banco de teste `#doc/apresentacao`

## ⚙️ Convenções

- [`CLAUDE.md`](CLAUDE.md) — fluxo de trabalho, cache em 3 camadas, pegadinhas
- [`INSTALACAO.md`](INSTALACAO.md) — instalação física (sonda + sensor)
- [`PRODUCT.md`](PRODUCT.md) — verdade de produto: público, posicionamento, provas reais e o que **não** pode ser inventado
- [`DESIGN.md`](DESIGN.md) — sistema visual "Chapa": landing pública, login e painel do cliente

---

## Como usar como segundo cérebro

- **Grafo** (Ctrl/Cmd+G): esta nota é o hub; os clusters acima viram ramos.
- **Backlinks** (painel lateral): cada nota mostra quem a referencia.
- **Busca por tag**: `#fluxo` lista os 6 fluxos; `#doc/banco` vai direto ao schema;
  `#contexto/decisoes` ao "porquê".
- **Quick switcher** (Ctrl/Cmd+O): aceita os `aliases` (ex.: "Schema", "SLA",
  "Endpoints", "O.S.").
- Ao criar nota nova, ligue-a a partir daqui (ou de uma nota relacionada) para
  ela não ficar órfã no grafo.

- [Meta Tech Provider](docs/modulos/meta-tech-provider.md) — preparação do app, páginas de privacidade/exclusão e roteiro dos vídeos.
