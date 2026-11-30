---
target: tela Financeiro do admin
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
timestamp: 2026-11-30T14-33-06Z
slug: public-admin-financeiro-js
---
# Critique — Financeiro (admin) — 30/11/2026

DEGRADED: single-context. Total 24/40 (Aceitável). P0: 0, P1: 3.

1. [P1] Emitir as notas dos contratos (~R$ 60 mil/mês) mora num modal aberto por um número da faixa ("77 de 83 · ver").
2. [P1] A lista "Notas fiscais" só mostra notas de orçamento: diz "Nenhuma nota emitida" num mês com 77 notas de contrato.
3. [P1] Abas organizadas pelo módulo que foi construído (Notas | Em atraso | Avisos | Guias), não pelo ciclo do dinheiro (faturar → receber → pagar). Em atraso e Avisos são o mesmo dado (títulos a receber).
4. [P2] Faixa mistura unidades (R$, contagem, R$, "Pede ação 7") e não tem seletor de mês (comp() fixo no mês corrente).
5. [P2] Dois padrões de lista: cartão+tabela (Notas) e lista+detalhe com pílulas (Atraso/Avisos/Guias).

Proposta: Visão geral (KPIs em R$ + fila "Para fazer") · Faturar (contratos do mês + aprovados, página e não modal) · Notas (todas) · A receber (atraso + avisos) · A pagar (guias).
