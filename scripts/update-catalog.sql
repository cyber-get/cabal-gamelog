-- ============================================================
-- Atualização do catálogo TRC baseado em análise IDA + logs reais
-- Gerado em 2026-03-06
-- ============================================================

-- 1. Desativar TODOS os códigos antigos (fake mapping da versão anterior)
UPDATE dbo.wld_audit_event_catalog
SET is_active = 0
WHERE is_active = 1;

-- 2. UPSERT dos 46 códigos reais mapeados via IDA reverse engineering
;WITH src(trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description) AS (
  SELECT * FROM (VALUES
    -- SYSTEM events
    (  501, N'SYSTEM_CONNECTION',          N'SYSTEM',   1, 1, N'BOTH', 1, N'Connection event (main dispatch handler)'),
    (  502, N'SYSTEM_HANDSHAKE',           N'SYSTEM',   1, 1, N'BOTH', 1, N'Handshake/auth event (main dispatch handler)'),
    ( 1008, N'SESSION_CHAR_SELECT',        N'SYSTEM',   2, 1, N'BOTH', 1, N'Character select/session event'),
    ( 1011, N'SESSION_CHAR_CREATE',        N'SYSTEM',   2, 1, N'BOTH', 1, N'Character create event'),
    ( 1013, N'SESSION_CHAR_DELETE',        N'SYSTEM',   3, 1, N'BOTH', 1, N'Character delete event'),
    ( 1016, N'SESSION_WORLD_ENTER',        N'SYSTEM',   2, 1, N'BOTH', 1, N'World enter/channel change'),
    ( 4119, N'VERIFY_LINKS',               N'SYSTEM',   1, 1, N'BOTH', 1, N'Verify links (OnCSCVerifyLinks)'),
    ( 4120, N'SUB_PASSWORD_CHECK',         N'SYSTEM',   3, 1, N'BOTH', 1, N'Sub password verification'),
    ( 4140, N'SUB_PASSWORD_BADCOUNT',      N'SYSTEM',   4, 1, N'BOTH', 1, N'Sub password bad attempt count'),

    -- SECURITY events (IP address present)
    ( 1001, N'SESSION_LOGIN',              N'SECURITY', 3, 1, N'BOTH', 1, N'Login/session start (IP in field[27])'),
    ( 1002, N'SESSION_AUTH_EVENT',         N'SECURITY', 3, 1, N'BOTH', 1, N'Auth/login event (IP in field[27])'),
    ( 9105, N'CHARACTER_INIT',             N'SECURITY', 2, 1, N'BOTH', 1, N'Character init/PvP entry (OnITCResultInits)'),

    -- ITEM events (item_idx + item_serial present)
    ( 5103, N'ITEM_CONSUME',               N'ITEM',     2, 1, N'BOTH', 1, N'Generic item consumption (multi-handler)'),
    ( 5149, N'ITEM_NPC_EVENT',             N'ITEM',     2, 1, N'BOTH', 1, N'NPC inventory event (EventNPCManager)'),
    ( 5194, N'CASH_ITEM_USE',              N'ITEM',     3, 1, N'BOTH', 1, N'Cash item operation (period/subscription)'),
    (51249, N'ITEM_COLLECTION_REGISTER',   N'ITEM',     2, 1, N'BOTH', 1, N'Register item to Item Collection'),
    (51250, N'ITEM_COLLECTION_REWARD',     N'ITEM',     2, 1, N'BOTH', 1, N'Receive Item Collection reward'),
    (51284, N'ITEM_MERGE',                 N'ITEM',     2, 1, N'BOTH', 1, N'Item merge operation'),

    -- PLAYER events (user_num + character_idx, various handlers)
    ( 5001, N'PLAYER_EVENT_5001',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event (table-driven TRC)'),
    ( 5005, N'PLAYER_EVENT_5005',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event (table-driven TRC)'),
    ( 5009, N'PLAYER_EVENT_5009',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5010, N'PLAYER_EVENT_5010',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5013, N'PLAYER_EVENT_5013',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5016, N'PLAYER_ACTION',              N'PLAYER',   1, 1, N'BOTH', 1, N'Generic player action (108+ handlers)'),
    ( 5017, N'PLAYER_EVENT_5017',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5018, N'PLAYER_EVENT_5018',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5022, N'PLAYER_EVENT_5022',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5031, N'PLAYER_EVENT_5031',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5032, N'PLAYER_EVENT_5032',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5033, N'PLAYER_EVENT_5033',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5034, N'PLAYER_EVENT_5034',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5035, N'PLAYER_EVENT_5035',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5036, N'PLAYER_EVENT_5036',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5041, N'PLAYER_EVENT_5041',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5042, N'PLAYER_EVENT_5042',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5054, N'PLAYER_EVENT_5054',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5055, N'PLAYER_EVENT_5055',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5068, N'PLAYER_EVENT_5068',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5089, N'PLAYER_EVENT_5089',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5090, N'PLAYER_EVENT_5090',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5098, N'PLAYER_EVENT_5098',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    (10940, N'EMS_NPC_ACTION',             N'PLAYER',   2, 1, N'BOTH', 1, N'EMS NPC action (OnITCEMSNPCAction)'),
    (12768, N'SERVICE_BOX_OPEN',           N'PLAYER',   2, 1, N'BOTH', 1, N'Service/loot box opening (OnCSCServiceBoxGet)'),
    (12799, N'ITEM_COLLECTION_REG_SUB1',   N'PLAYER',   1, 1, N'BOTH', 1, N'Item collection sub-event 1'),
    (12800, N'ITEM_COLLECTION_REG_SUB2',   N'PLAYER',   1, 1, N'BOTH', 1, N'Item collection sub-event 2'),
    (12885, N'CHALLENGE_DUNGEON_SEASON',   N'PLAYER',   1, 1, N'BOTH', 1, N'Challenge dungeon season state')
  ) AS v(trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description)
)
MERGE dbo.wld_audit_event_catalog AS target
USING src
ON target.trc_code = src.trc_code
WHEN MATCHED THEN
  UPDATE SET
    event_name = src.event_name,
    domain = src.domain,
    severity = src.severity,
    payload_contract_version = src.payload_contract_version,
    episode_scope = src.episode_scope,
    is_active = src.is_active,
    event_description = src.event_description
WHEN NOT MATCHED BY TARGET THEN
  INSERT (trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description)
  VALUES (src.trc_code, src.event_name, src.domain, src.severity, src.payload_contract_version, src.episode_scope, src.is_active, src.event_description);

-- 3. Verificação
SELECT
  domain,
  COUNT(*) AS total,
  SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
FROM dbo.wld_audit_event_catalog
GROUP BY domain
ORDER BY domain;

SELECT trc_code, event_name, domain, is_active
FROM dbo.wld_audit_event_catalog
WHERE is_active = 1
ORDER BY trc_code;
