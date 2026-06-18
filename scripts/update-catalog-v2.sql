-- ============================================================
-- Catálogo TRC v2 — Mapeamento completo via IDA Script 5
-- 90+ TRC codes com nomes confirmados do código fonte
-- Gerado em 2026-03-06
-- ============================================================

-- 1. Desativar todos os códigos existentes
UPDATE dbo.wld_audit_event_catalog SET is_active = 0 WHERE is_active = 1;

-- 2. UPSERT de todos os códigos mapeados
;WITH src(trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description) AS (
  SELECT * FROM (VALUES

    -- ═══ TRADE (Proc/Trade.cpp) ═══
    ( 4097, N'TRADE_REQUEST',             N'TRADE',    3, 1, N'BOTH', 1, N'OnREQTradeRequst - Solicitação de trade'),
    ( 4098, N'TRADE_OPEN_1',              N'TRADE',    2, 1, N'BOTH', 1, N'OnCSCTradeOpnEvt - Trade aberto sub-evento 1'),
    ( 4099, N'TRADE_ACCEPTED',            N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeOpnEvt - Trade aceito'),
    ( 4100, N'TRADE_OPEN_3',              N'TRADE',    2, 1, N'BOTH', 1, N'OnCSCTradeOpnEvt - Trade aberto sub-evento 3'),
    ( 4101, N'TRADE_OPEN_4',              N'TRADE',    2, 1, N'BOTH', 1, N'OnCSCTradeOpnEvt - Trade aberto sub-evento 4'),
    ( 4102, N'TRADE_COMPLETED',           N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeClsEvt - Trade concluído'),
    ( 4103, N'TRADE_CONFIRM_OK',          N'TRADE',    2, 1, N'BOTH', 1, N'OnCSCTradeClsEvt - Trade confirmação OK'),
    ( 4104, N'TRADE_CANCELLED',           N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeClsEvt - Trade cancelado'),
    ( 4105, N'TRADE_REQLIST_1',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade request list sub 1'),
    ( 4106, N'TRADE_COMPLETED_2',         N'TRADE',    3, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade concluído 2'),
    ( 4107, N'TRADE_REQLIST_3',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade request list sub 3'),
    ( 4109, N'TRADE_ADD_ALZ',             N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeAddAlz - Inserir ALZ no trade'),
    ( 4116, N'TRADE_REMOVE_ITEM',         N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeRmvItm - Remover item do trade'),
    ( 4133, N'TRADE_REQLIST_4',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade request list sub 4'),
    ( 4134, N'TRADE_REQLIST_5',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade request list sub 5'),
    ( 5131, N'TRADE_SEND_ITEM',           N'TRADE',    3, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade envio de item'),
    ( 5132, N'TRADE_SEND_ITEM_2',         N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst - Trade envio de item sub 2'),
    ( 5203, N'TRADE_REQLIST_6',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst sub 6'),
    ( 5204, N'TRADE_REQLIST_7',           N'TRADE',    2, 1, N'BOTH', 1, N'OnREQTradeReqLst sub 7'),
    (51108, N'TRADE_ADD_ITEM',            N'TRADE',    3, 1, N'BOTH', 1, N'OnCSCTradeAddItm - Adicionar item ao trade'),

    -- ═══ ITEM LIFECYCLE ═══
    ( 5101, N'ITEM_DROP_GROUND',          N'ITEM',     3, 1, N'BOTH', 1, N'Item drop no chão'),
    ( 5102, N'ITEM_LOOT',                 N'ITEM',     3, 1, N'BOTH', 1, N'OnCSCItemLooting - Item pickup/loot'),
    ( 5103, N'ITEM_USE',                  N'ITEM',     2, 1, N'BOTH', 1, N'OnCSCItemUsing00 - Item usado/consumido'),
    ( 5108, N'ITEM_SELL_NPC',             N'ITEM',     3, 1, N'BOTH', 1, N'OnCSCItemSelling - Venda de item no NPC'),
    ( 5128, N'ITEM_RESTORE_SOLD',         N'ITEM',     2, 1, N'BOTH', 1, N'OnCSCRestoreSoldItem - Restaurar item vendido'),
    ( 5129, N'ITEM_DELETE_SOLD',          N'ITEM',     2, 1, N'BOTH', 1, N'OnCSCRequestSoldItemDelete'),
    ( 5149, N'ITEM_NPC_EVENT',            N'ITEM',     2, 1, N'BOTH', 1, N'EventNPCManager - NPC inventory event'),
    ( 5163, N'ITEM_DISINTEGRATE_RESULT',  N'ITEM',     2, 1, N'BOTH', 1, N'OnC2SItemDisintegrate - Resultado quebra'),
    ( 5164, N'ITEM_DISINTEGRATE',         N'ITEM',     3, 1, N'BOTH', 1, N'OnC2SItemDisintegrate - Quebra de item'),
    ( 5180, N'ITEM_DELETE',               N'ITEM',     3, 1, N'BOTH', 1, N'OnItemDelete - Deletar item'),
    ( 5189, N'ITEM_BOSS_DROP',            N'ITEM',     3, 1, N'BOTH', 1, N'Drop de boss/mob'),
    ( 5191, N'ITEM_MOB_DROP',             N'ITEM',     2, 1, N'BOTH', 1, N'Drop de mob variante'),
    ( 5192, N'ITEM_CASH_USE',             N'ITEM',     3, 1, N'BOTH', 1, N'OnCSCUseCashItem'),
    ( 5194, N'CASH_ITEM_OPERATION',       N'ITEM',     3, 1, N'BOTH', 1, N'Cash item period/subscription'),
    (10985, N'ITEM_LOOT_V2',              N'ITEM',     3, 1, N'BOTH', 1, N'OnCSCItemLootin2 - Loot variante 2'),
    (51058, N'ITEM_PARTY_QUEST_LOOT',     N'ITEM',     2, 1, N'BOTH', 1, N'OnCSCPartyQuestItemLooting'),
    (51137, N'ITEM_GROUP_SEPARATE',       N'ITEM',     2, 1, N'BOTH', 1, N'OnItemGroupSeparate'),
    (51138, N'ITEM_MERGE_ALL_1',          N'ITEM',     2, 1, N'BOTH', 1, N'OnItemMergeAll sub 1'),
    (51139, N'ITEM_MERGE_ALL_2',          N'ITEM',     2, 1, N'BOTH', 1, N'OnItemMergeAll sub 2'),
    (51140, N'ITEM_MERGE_ALL_3',          N'ITEM',     2, 1, N'BOTH', 1, N'OnItemMergeAll sub 3'),
    (51166, N'ITEM_GROUP_SEPARATE_2',     N'ITEM',     2, 1, N'BOTH', 1, N'OnItemGroupSeparate sub 2'),
    (51249, N'ITEM_COLLECTION_REGISTER',  N'ITEM',     2, 1, N'BOTH', 1, N'OnCSCItemCollectionItemRegister'),
    (51250, N'ITEM_COLLECTION_REWARD',    N'ITEM',     2, 1, N'BOTH', 1, N'Item Collection reward'),
    (51284, N'ITEM_MERGE',                N'ITEM',     2, 1, N'BOTH', 1, N'Item merge operation'),

    -- ═══ PVP / KILL ═══
    ( 6101, N'PVP_DEATH_BASE',            N'PVP',      3, 1, N'BOTH', 1, N'UserDeadByUser - Morte PvP base'),
    ( 6114, N'PVP_RESULT',                N'PVP',      3, 1, N'BOTH', 1, N'UserDeadByUser - Resultado PvP'),
    ( 6122, N'PVP_SUB_1',                 N'PVP',      2, 1, N'BOTH', 1, N'UserDeadByUser sub-evento'),
    ( 6125, N'PVP_SUB_2',                 N'PVP',      2, 1, N'BOTH', 1, N'UserDeadByUser sub-evento'),
    ( 6186, N'CHAR_DEAD_REVIVAL',         N'PVP',      3, 1, N'BOTH', 1, N'UserDeadOrRevival'),
    (10014, N'PVP_KILL_ATTACKER',         N'PVP',      3, 1, N'BOTH', 1, N'PvP kill - dados do atacante'),
    (10015, N'PVP_KILL_VICTIM',           N'PVP',      3, 1, N'BOTH', 1, N'PvP kill - dados da vítima'),

    -- ═══ DUNGEON ═══
    ( 6163, N'DUNGEON_END',               N'DUNGEON',  3, 1, N'BOTH', 1, N'OnCSCQDungeonEnd - Encerrar dungeon'),
    (10988, N'DUNGEON_PAUSE',             N'DUNGEON',  2, 1, N'BOTH', 1, N'OnCSCDungeonPause'),
    (10989, N'DUNGEON_CONTINUE',          N'DUNGEON',  2, 1, N'BOTH', 1, N'OnCSCDungeonRelease'),
    (12773, N'GUILD_DUNGEON_CREATE',      N'DUNGEON',  2, 1, N'BOTH', 1, N'OnIPCGuildDungeonCreate'),
    (12774, N'GUILD_DUNGEON_JOIN',        N'DUNGEON',  2, 1, N'BOTH', 1, N'OnIPCGuildDungeonRoomJoin'),
    (12775, N'GUILD_DUNGEON_JOIN_MEMBER', N'DUNGEON',  1, 1, N'BOTH', 1, N'OnIPCGuildDungeonRoomJoinMember'),
    (12776, N'GUILD_DUNGEON_LEAVE',       N'DUNGEON',  2, 1, N'BOTH', 1, N'OnIPCGuildDungeonRoomLeave'),
    (12777, N'GUILD_DUNGEON_LEAVE_MEMBER',N'DUNGEON',  1, 1, N'BOTH', 1, N'OnIPCGuildDungeonRoomLeaveMember'),
    (12779, N'GUILD_DUNGEON_START',       N'DUNGEON',  3, 1, N'BOTH', 1, N'OnIPCGuildDungeonStart'),
    (12885, N'CHALLENGE_DUNGEON_SEASON',  N'DUNGEON',  1, 1, N'BOTH', 1, N'OnIPCChallengeDungeonSeasonState'),

    -- ═══ WARP / TELEPORT ═══
    ( 6131, N'WARP_COMMAND',              N'WARP',     2, 1, N'BOTH', 1, N'OnCSCWarpCommand - Teleporte'),
    ( 6132, N'WARP_COMMAND_2',            N'WARP',     1, 1, N'BOTH', 1, N'OnCSCWarpCommand variante'),
    ( 6133, N'WARP_RESULT',               N'WARP',     1, 1, N'BOTH', 1, N'OnITCResultWarpPC'),

    -- ═══ MAIL ═══
    ( 2120, N'MAIL_RECEIVE_ALZ',          N'MAIL',     3, 1, N'BOTH', 1, N'OnITCMailReceiveAlz'),
    ( 5361, N'MAIL_SEND_ITEM',            N'MAIL',     3, 1, N'BOTH', 1, N'OnITCMailSend - Mail com item'),
    ( 5365, N'MAIL_SEND_SUB',             N'MAIL',     2, 1, N'BOTH', 1, N'OnITCMailSend sub'),
    (51019, N'MAIL_SEND_CONFIRM',         N'MAIL',     3, 1, N'BOTH', 1, N'OnITCMailSend confirmação'),
    (51020, N'MAIL_RECEIVE_ITEM',         N'MAIL',     3, 1, N'BOTH', 1, N'OnITCMailReceiveItem'),
    (51021, N'MAIL_RETURN',               N'MAIL',     2, 1, N'BOTH', 1, N'OnITCMailReturn - Mail devolvido'),

    -- ═══ PERSONAL SHOP / AGENT SHOP ═══
    ( 5115, N'PSHOP_BUY',                 N'SHOP',     3, 1, N'BOTH', 1, N'OnCSCPShopBuy - Compra personal shop'),
    ( 5116, N'PSHOP_BUY_2',               N'SHOP',     2, 1, N'BOTH', 1, N'OnCSCPShopBuy sub 2'),
    (10705, N'ASHOP_CANCEL_SELL',         N'SHOP',     2, 1, N'BOTH', 1, N'OnCSCAgentShopCancelSell'),
    (10715, N'ASHOP_CLOSE',               N'SHOP',     2, 1, N'BOTH', 1, N'OnCSCAgentShopClose'),
    (10721, N'ASHOP_RECEIVE_PROCEEDS',    N'SHOP',     3, 1, N'BOTH', 1, N'OnCSCAgentShopReceiveProceeds'),
    (51036, N'PSHOP_OPEN',                N'SHOP',     2, 1, N'BOTH', 1, N'OnCSCPShopOpen'),
    (51037, N'PSHOP_AUTO_REGIST',         N'SHOP',     2, 1, N'BOTH', 1, N'OnCSCPShopAutoRegist'),

    -- ═══ EQUIP / UPGRADE ═══
    ( 5141, N'EQUIP_CORE_UPGRADE_OK',     N'UPGRADE',  3, 1, N'BOTH', 1, N'OnCSCEquipUpgradeCoreEnchant sucesso'),
    ( 5142, N'EQUIP_CORE_UPGRADE_FAIL',   N'UPGRADE',  2, 1, N'BOTH', 1, N'OnCSCEquipUpgradeCoreEnchant falha'),
    ( 5143, N'EQUIP_ENCHANT_CORE_OK',     N'UPGRADE',  3, 1, N'BOTH', 1, N'OnCSCEquipEnchantCore sucesso'),
    ( 5144, N'EQUIP_ENCHANT_CORE_FAIL',   N'UPGRADE',  2, 1, N'BOTH', 1, N'OnCSCEquipEnchantCore falha'),

    -- ═══ SECURITY (IP present) ═══
    ( 1001, N'SESSION_LOGIN',             N'SECURITY', 3, 1, N'BOTH', 1, N'Login/session start (IP in field[27])'),
    ( 1002, N'SESSION_AUTH_EVENT',        N'SECURITY', 3, 1, N'BOTH', 1, N'Auth/login event (IP in field[27])'),
    ( 9105, N'CHARACTER_INIT',            N'SECURITY', 2, 1, N'BOTH', 1, N'OnITCResultInits - Character init'),

    -- ═══ SYSTEM / SESSION ═══
    (  501, N'SYSTEM_CONNECTION',          N'SYSTEM',   1, 1, N'BOTH', 1, N'Connection event'),
    (  502, N'SYSTEM_HANDSHAKE',           N'SYSTEM',   1, 1, N'BOTH', 1, N'Handshake/auth event'),
    ( 1008, N'SESSION_CHAR_SELECT',        N'SYSTEM',   2, 1, N'BOTH', 1, N'Character select'),
    ( 1011, N'SESSION_CHAR_CREATE',        N'SYSTEM',   2, 1, N'BOTH', 1, N'Character create event'),
    ( 1013, N'SESSION_CHAR_DELETE',        N'SYSTEM',   3, 1, N'BOTH', 1, N'Character delete event'),
    ( 1016, N'SESSION_WORLD_ENTER',        N'SYSTEM',   2, 1, N'BOTH', 1, N'World enter/channel change'),
    ( 4119, N'VERIFY_LINKS',              N'SYSTEM',   1, 1, N'BOTH', 1, N'OnCSCVerifyLinks'),
    ( 4120, N'SUB_PASSWORD_CHECK',        N'SYSTEM',   3, 1, N'BOTH', 1, N'Sub password verification'),
    ( 4140, N'SUB_PASSWORD_BADCOUNT',     N'SYSTEM',   4, 1, N'BOTH', 1, N'Sub password bad attempt count'),

    -- ═══ PLAYER (genéricos, table-driven) ═══
    ( 5001, N'PLAYER_EVENT_5001',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5005, N'PLAYER_EVENT_5005',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5009, N'PLAYER_EVENT_5009',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5010, N'PLAYER_EVENT_5010',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5013, N'PLAYER_EVENT_5013',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    ( 5016, N'PLAYER_ACTION',              N'PLAYER',   1, 1, N'BOTH', 1, N'Generic player action (108+ handlers)'),
    ( 5017, N'PLAYER_EVENT_5017',          N'PLAYER',   1, 1, N'BOTH', 1, N'Player event'),
    (10940, N'EMS_NPC_ACTION',             N'PLAYER',   2, 1, N'BOTH', 1, N'OnITCEMSNPCAction'),
    (12768, N'SERVICE_BOX_OPEN',           N'PLAYER',   2, 1, N'BOTH', 1, N'OnCSCServiceBoxGet'),
    (12799, N'ITEM_COLL_REG_SUB1',        N'PLAYER',   1, 1, N'BOTH', 1, N'Item collection sub-event 1'),
    (12800, N'ITEM_COLL_REG_SUB2',        N'PLAYER',   1, 1, N'BOTH', 1, N'Item collection sub-event 2')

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
SELECT domain, COUNT(*) AS active_codes
FROM dbo.wld_audit_event_catalog
WHERE is_active = 1
GROUP BY domain
ORDER BY domain;
