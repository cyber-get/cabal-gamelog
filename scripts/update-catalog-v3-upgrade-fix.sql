-- ============================================================
-- Catálogo TRC v3 — Correção do domínio UPGRADE
-- Gerado em 2026-06-04
--
-- Motivação (investigação A+B de 2026-06-04):
--   1. 5142/5144 estavam nomeados como "_FAIL", mas os dados (item_idx
--      = id fixo do core, option=0, serials sequenciais) e o parser do
--      painel (payload-parser.ts: enchant_core_used / slot_enchant_consume)
--      provam que são MARCADORES DE CONSUMO DE CORE, não falha.
--      O resultado real (sucesso/falha) vive no campo p[34]/parts[36]
--      (result_code) dos eventos ricos 5141/5143/51158...
--   2. 51158/51159/51214 são emitidos por Proc/ChaosUpgrade.cpp
--      (OnCSCChaosUpgrade) mas estavam is_active=0 com nome auto
--      'TRC_xxxxx' — o filtro do importador (WHERE is_active=1) os
--      descartava. O parser do painel já os trata corretamente.
--
-- IMPORTANTE: este script é versionado de propósito. NÃO usar
-- allow_unknown como atalho (re-registra como SYSTEM/TRC_xxxxx).
-- ============================================================

BEGIN TRAN;

-- 1. Renomear marcadores de consumo (parar de chamar de FAIL)
UPDATE dbo.wld_audit_event_catalog
SET event_name = N'EQUIP_CORE_CONSUMED',
    domain = N'UPGRADE',
    severity = 1,
    is_active = 1,
    event_description = N'OnCSCEquipUpgradeCoreEnchant - consumo de upgrade core (1 evento por core; NAO e falha)'
WHERE trc_code = 5142;

UPDATE dbo.wld_audit_event_catalog
SET event_name = N'EQUIP_ENCHANT_MATERIAL_CONSUMED',
    domain = N'UPGRADE',
    severity = 1,
    is_active = 1,
    event_description = N'OnCSCEquipEnchantCore - consumo de material/core do slot enchant (1 evento por core; NAO e falha)'
WHERE trc_code = 5144;

-- 2. Reativar e classificar o fluxo Chaos (request/result/escape-consume)
UPDATE dbo.wld_audit_event_catalog
SET event_name = N'EP35_CHAOS_UPGRADE_REQUEST',
    domain = N'UPGRADE',
    severity = 2,
    episode_scope = N'BOTH',
    is_active = 1,
    event_description = N'OnCSCChaosUpgrade - tentativa de chaos upgrade (Proc/ChaosUpgrade.cpp)'
WHERE trc_code = 51158;

UPDATE dbo.wld_audit_event_catalog
SET event_name = N'EP35_CHAOS_UPGRADE_RESULT',
    domain = N'UPGRADE',
    severity = 2,
    episode_scope = N'BOTH',
    is_active = 1,
    event_description = N'OnCSCChaosUpgrade - resultado principal do chaos upgrade (ramos normais)'
WHERE trc_code = 51159;

UPDATE dbo.wld_audit_event_catalog
SET event_name = N'EP35_CHAOS_UPGRADE_ESCAPE_CONSUMED',
    domain = N'UPGRADE',
    severity = 1,
    episode_scope = N'BOTH',
    is_active = 1,
    event_description = N'OnCSCChaosUpgrade - consumo de escape slot no ramo especial 51160 (payload minimo)'
WHERE trc_code = 51214;

-- 3. Verificação
SELECT trc_code, event_name, domain, severity, is_active, event_description
FROM dbo.wld_audit_event_catalog
WHERE trc_code IN (5142, 5144, 51158, 51159, 51214)
ORDER BY trc_code;

COMMIT TRAN;
