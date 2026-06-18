-- ============================================================
-- Catalogo TRC v4 — Normalizacao de descricoes (UPGRADE)
-- Gerado em 2026-06-04
--
-- Motivacao: 20 codes ativos do dominio UPGRADE tinham descricao NULL ou
-- tecnica (nome de handler / .cpp), inutil para auditor humano. Aqui cada um
-- recebe uma observacao clara de "o que e" o evento. Fonte: investigacao v4,
-- trc_reverse_map (binario) e analise de dados de 2026-06-04.
-- Idempotente (UPDATE direto por trc_code).
-- ============================================================

BEGIN TRAN;

UPDATE dbo.wld_audit_event_catalog SET event_description = N'Consumo de um Upgrade Core no aprimoramento de equipamento. 1 evento por core gasto - nao e falha.' WHERE trc_code = 5142;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Consumo de material/core no encantamento de slot. 1 evento por material gasto - nao e falha.' WHERE trc_code = 5144;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Tentativa de encantamento com Limit Core (jogador usa um Limit Core num equipamento).' WHERE trc_code = 51144;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Consumo do Limit Core/material usado na tentativa de Limit Core Enchant.' WHERE trc_code = 51145;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado (ramo especial) de um encantamento com Limit Core.' WHERE trc_code = 51148;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Inicio de um Chaos Upgrade: jogador iniciou o aprimoramento do caos num equipamento.' WHERE trc_code = 51158;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado de um Chaos Upgrade (desfechos normais - sucesso/falha sem destruicao).' WHERE trc_code = 51159;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado especial do Chaos Upgrade: ramo destrutivo onde o item pode ser perdido. Relevante para auditoria de perda de item.' WHERE trc_code = 51160;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado especial de um encantamento de core (desfecho raro/especial do fluxo).' WHERE trc_code = 51177;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Consumo de item auxiliar (helper) durante o aprimoramento de core.' WHERE trc_code = 51179;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Inicio do selamento de um Divine Upgrade (Divine Seal): jogador solicita proteger/selar o aprimoramento divino.' WHERE trc_code = 51206;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado do selamento de um Divine Upgrade (Divine Seal).' WHERE trc_code = 51207;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Confirmacao final do selamento de um Divine Upgrade (Divine Seal).' WHERE trc_code = 51208;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Consumo de um item de escape slot usado para proteger o equipamento no ramo especial do Chaos Upgrade.' WHERE trc_code = 51214;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Inicio do selamento de um Chaos Upgrade (Chaos Seal): jogador solicita proteger/selar.' WHERE trc_code = 51228;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado do selamento de um Chaos Upgrade (Chaos Seal).' WHERE trc_code = 51229;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Confirmacao final do selamento de um Chaos Upgrade (Chaos Seal).' WHERE trc_code = 51230;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Inicio de um Divine Upgrade: jogador iniciou o aprimoramento divino num equipamento.' WHERE trc_code = 51237;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado de um Divine Upgrade (desfechos normais - sucesso/falha sem destruicao).' WHERE trc_code = 51238;
UPDATE dbo.wld_audit_event_catalog SET event_description = N'Resultado especial do Divine Upgrade: ramo destrutivo onde o item pode ser perdido. Relevante para auditoria de perda de item.' WHERE trc_code = 51239;

-- Verificacao
SELECT trc_code, event_name, event_description
FROM dbo.wld_audit_event_catalog
WHERE trc_code IN (5142,5144,51144,51145,51148,51158,51159,51160,51177,51179,51206,51207,51208,51214,51228,51229,51230,51237,51238,51239);

COMMIT TRAN;
