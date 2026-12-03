---
tags:
  - projeto
  - fluxo
aliases:
  - Condomínio de demonstração
  - Demo para síndico
---
# Condomínio de demonstração

Um prédio "de mentira" no banco de verdade, para mostrar o painel do cliente
numa reunião com síndico pelo celular, sem notebook e sem nada rodando na
máquina do Pedro. Criado em 02/12/2026.

## Como usar

```
node scripts/demo-reuniao.js --email <e-mail> --prod   # cria/recria em produção
node scripts/demo-reuniao.js --reservatorios --prod    # só refaz reservatórios e histórico, sem mexer na senha
node scripts/demo-reuniao.js --orcamentos --prod       # só (re)cria os 3 orçamentos, sem mexer na senha
node scripts/demo-reuniao.js --apagar --prod           # remove tudo depois da reunião
```

Sem `--prod` vai para o banco de **teste**. O e-mail é o login do cliente. Em
produção o login pede código por e-mail, então tem que ser uma caixa que o
Pedro lê. A senha sai impressa no fim (gerada a cada execução).

O script cria o **Residencial Jardim Botânico** com quatro reservatórios, 7
dias de histórico e 3 orçamentos, e grava `demo.condominio_id` na tabela
`configuracoes`.

| Reservatório | Comportamento |
|---|---|
| Caixa Superior Torre A | cheia, bomba enche a cada 4h |
| Caixa Superior Torre B | bomba liga a cada ~90 min (aparece ligando durante a reunião) |
| Cisterna | estável, 64–76% (bomba de recalque, não enche sozinha) |
| Reservatório do Poço | a bomba do poço enche a cada 2h (62→88%); ladrão a 1,90 m (95%) — o caso do extravasamento |

## Esvaziar um reservatório ao vivo (02/12/2026)

No admin novo, **menu do usuário → Configurações → Operação → Demonstração**
(o cartão só aparece com `demo.condominio_id` ligado, e o painel legado não o
tem). Cada reservatório tem **Normal · Baixo · Sem água**, e o botão vale na
hora, sem Salvar. Embaixo do nome, uma linha diz o que está acontecendo e o
que vem a seguir ("Descendo — o chamado abre abaixo de 45%", "Alerta aberto —
a síndica já vê", "Enchendo de volta — o alerta fecha sozinho", "No ladrão com
a bomba ligada — o alerta abre em ~N min"), e o rodapé do cartão diz o número
e a prioridade do chamado aberto.

- **Baixo** (alvo 30%) e **Sem água** (alvo 3%): a água desce 7 pontos por
  leitura, com leitura a cada **10 s** enquanto anda (de 80% a 45% em ~50 s,
  a 3% em ~2 min). Ao cruzar 45% abre o alerta `nivel_baixo` e o chamado
  `[AUTO]` (P3); ao cruzar 20% vira `nivel_muito_baixo` e o chamado sobe para
  P2 — os mesmos textos e prioridades de `POST /telemetria`, **sem o e-mail**
  para a equipe. A síndica vê o tubo descer e o chamado aparecer no painel.
- **Normal**: enche 10 pontos por leitura com a bomba ligada até reencontrar a
  curva (de 3% a 50% em ~50 s). Aos 25% o `nivel_muito_baixo` desce para
  `nivel_baixo` (a mesma histerese da rota real — sem isso o painel falava em
  "abaixo de 20%" com a caixa em 30%), e o alerta resolve com ≥ 50% ou de
  volta na curva. O **chamado fica
  aberto**, como na vida real: feche pela tela de chamados — dá para mostrar
  a equipe atendendo.

**Poço → Extravasando** (só ele tem essa opção, e não tem Baixo/Sem água): a
boia "trava", a bomba do poço fica ligada e a água sobe 10 pontos por leitura
até o ladrão (95%), onde para. O job passa a leitura pela **mesma regra da
telemetria** (`avaliarExtravasor`, configs `telemetria.extravasor_*`): no
ladrão com a bomba ligada por **1 min** (relógio de reunião; a telemetria real usa 3) abre o alerta `extravasamento` e o
chamado `[AUTO]` de **vazamento P2**. Do clique ao chamado, ~1,5 min. O painel
da síndica mostra "no nível do ladrão — pode estar extravasando". De volta ao
Normal a água desce e o alerta resolve.

⚠️ Fora do "Normal" o job avalia alerta de nível; **no Normal, não** (só
resolve). Até 02/12 a Cisterna vivia entre 31% e 39% e abriria um chamado
sozinha no minuto do deploy; hoje fica em 64–76%, mas a regra continua — é ela
que garante que nenhum chamado nasce sem alguém ter clicado.

**O que a síndica vê** (detalhe em [painel-cliente.md](painel-cliente.md)):
o título `[AUTO]` do chamado chega traduzido ("Nível baixo — Caixa Superior
Torre A", "Pode estar extravasando — Reservatório do Poço"), com a linha
"Abrimos um chamado e a equipe já foi avisada"; quando um técnico assume,
"Fulano está atendendo". Quando o chamado escala de P3 para P2, o título
acompanha ("Nível muito baixo — …").

Guardado na config `demo.cenario` (JSON `{device_id: "baixo"|"vazio"|"extravasando"}`), lida
e escrita por `GET /admin/demo` e `POST /admin/demo/cenario`.

## Os 3 orçamentos

Número `DEMO-…` (fora da sequência `OR-` de verdade):

| | Tipo | Situação |
|---|---|---|
| DEMO-0001 | limpeza dos 4 reservatórios, R$ 2.600 | aguardando resposta |
| DEMO-0002 | boia + contator da Torre B, R$ 633,90 | aguardando resposta |
| DEMO-0003 | relé do quadro da bomba, R$ 660,50 | aprovado, executado, marcado "cobrado pelo Omie" |

O aprovado nasce com `cobrado_fora_em` para **não cair na fila de faturar**.
⚠️ Se a síndica aprovar um ao vivo, a equipe recebe o e-mail de resposta e ele
aparece como "aprovado sem nota" até o `--apagar`.

## Peças

- `src/services/demo.service.js` — as curvas, que dependem do relógio:
  histórico e leituras ao vivo emendam sem degrau.
- `src/jobs/demo.job.js` — com `demo.condominio_id` > 0, grava 1 leitura/min
  (a cada 20 s enquanto a água anda) em cada reservatório do condomínio,
  **direto em `leituras`**, sem passar por `POST /telemetria` (que manda
  e-mail). Fora do Normal abre alerta e chamado ele mesmo.
- `src/jobs/offline.job.js` — pula o condomínio de `demo.condominio_id`. Se o
  job de demo parar, não sai chamado [AUTO] nem WhatsApp de um prédio que não
  existe.

## O que fica de fora de propósito

- **Alerta no modo Normal**: só nasce quando o admin escolhe Baixo ou Sem
  água. A cisterna baixa já aparece em destaque no painel sem precisar dele.
- **Manutenção preventiva**: vira O.S., agenda e faturamento no Omie.

## Cuidados

- **"Preciso de ajuda" abre chamado de verdade.** O `--apagar` remove os
  chamados desse condomínio.
- O condomínio, os chamados e os orçamentos aparecem nas listas do admin
  enquanto existirem. Apagar depois da reunião.
- O `--apagar` remove orçamentos (as linhas vão em cascata) e chamados. O.S.
  criada para ele trava o `--apagar` (FK sem cascade): ele faz rollback e
  avisa, sem apagar nada pela metade.
- Testes: `node scripts/testes/demo-cenario.test.js` e
  `node scripts/testes/demo-poco.test.js` (~4 min), no banco de teste.

Ver [telemetria.md](telemetria.md) e [painel-cliente.md](painel-cliente.md).
