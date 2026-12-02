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
node scripts/demo-reuniao.js --apagar --prod           # remove tudo depois da reunião
```

Sem `--prod` vai para o banco de **teste**. O e-mail é o login do cliente. Em
produção o login pede código por e-mail, então tem que ser uma caixa que o
Pedro lê. A senha sai impressa no fim (gerada a cada execução).

O script cria o **Residencial Jardim Botânico** com quatro reservatórios e 7
dias de histórico, e grava `demo.condominio_id` na tabela `configuracoes`.

| Reservatório | Comportamento |
|---|---|
| Caixa Superior Torre A | cheia, bomba enche a cada 4h |
| Caixa Superior Torre B | bomba liga a cada ~90 min (aparece ligando durante a reunião) |
| Cisterna | faixa baixa, 31–39% — é a que o painel destaca |
| Reserva de Incêndio | parada em 96% |

## Peças

- `src/services/demo.service.js` — as curvas, que dependem do relógio:
  histórico e leituras ao vivo emendam sem degrau.
- `src/jobs/demo.job.js` — com `demo.condominio_id` > 0, grava 1 leitura/min
  em cada reservatório do condomínio, **direto em `leituras`**, sem passar por
  `POST /telemetria`. A rota de verdade manda e-mail de alerta e abre chamado.
- `src/jobs/offline.job.js` — pula o condomínio de `demo.condominio_id`. Se o
  job de demo parar, não sai chamado [AUTO] nem WhatsApp de um prédio que não
  existe.

## O que fica de fora de propósito

- **Alerta**: apareceria na fila da equipe. A cisterna baixa já aparece em
  destaque no painel do cliente sem precisar dele.
- **Manutenção preventiva**: vira O.S., agenda e faturamento no Omie.

## Cuidados

- **"Preciso de ajuda" abre chamado de verdade.** O `--apagar` remove os
  chamados desse condomínio.
- O condomínio aparece nas listas do admin enquanto existir. Apagar depois da
  reunião.
- Orçamento ou O.S. criados para ele travam o `--apagar` (FK sem cascade). Ele
  faz rollback e avisa, sem apagar nada pela metade.

Ver [telemetria.md](telemetria.md) e [painel-cliente.md](painel-cliente.md).
