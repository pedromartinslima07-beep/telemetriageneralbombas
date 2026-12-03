-- Migration 119 — Alerta de telemetria: quem assumiu
--
-- Monitoramento em quadros (03/12/2026). Nos sistemas de supervisão,
-- "reconhecer" o alarme é um passo separado de "encerrar": serve para que duas
-- pessoas não investiguem a mesma coisa. Aqui vira "Assumir": grava quem está
-- cuidando, e o quadro do prédio para de piscar e mostra o nome.
--
-- Não muda o ciclo do alerta: continua 'aberto' até ser resolvido (à mão ou
-- pela histerese). Resolver não apaga quem assumiu; fica no histórico.

ALTER TABLE alertas
  ADD COLUMN IF NOT EXISTS assumido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assumido_em  TIMESTAMPTZ;
