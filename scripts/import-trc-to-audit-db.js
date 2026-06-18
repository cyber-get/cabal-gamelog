/**
 * Importa arquivos .trc/.GameLog para dbo.wld_audit_event com:
 * - checkpoint por arquivo (file_id + offset)
 * - idempotencia por source_file+source_offset e event_fingerprint
 *
 * Uso:
 *   node scripts/import-trc-to-audit-db.js --file "C:\\logs\\WorldSvr.GameLog" --server-name "Server01" --dry-run
 *   node scripts/import-trc-to-audit-db.js --dir "/var/log/cabal" --server-name "Server01" --apply --allow-unknown
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sql = require('mssql');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function usageAndExit(msg) {
  if (msg) console.error(`\nErro: ${msg}\n`);
  console.log(`
Uso:
  node scripts/import-trc-to-audit-db.js --file "<arquivo.trc/.GameLog>" --server-name "Server01" [--dry-run|--apply]
  node scripts/import-trc-to-audit-db.js --dir "<pasta>" --server-name "Server01" [--dry-run|--apply]

Opcoes:
  --config             Caminho do arquivo JSON de configuracao
  --profile            Nome do perfil de config na tabela wld_audit_importer_config (default)
  --file               Arquivo unico (.trc/.GameLog)
  --dir                Pasta com arquivos .trc/.GameLog
  --server-name        Nome logico do servidor (default: Server01)
  --episode-tag        EP8 | EP35 | BOTH (default: BOTH)
  --contract-version   Versao do contrato (default: 1)
  --dry-run            Nao grava no banco (default)
  --apply              Grava no banco
  --limit              Limite maximo de linhas processadas
  --allow-unknown      Permite ingestao de TRC fora do catalogo e auto-registro no catalogo (somente em apply)
  --archive-dir        Move arquivos totalmente processados para este diretorio (somente em apply)
  --delete-processed   Deleta arquivos totalmente processados (somente em apply, cuidado)
  --min-age-minutes    Idade minima do arquivo para arquivar/deletar (default: 10)
  --status-log         Caminho do arquivo .log para registrar o ultimo insert (somente em apply)
`);
  process.exit(msg ? 1 : 0);
}

function parseSqlServerUrl(url) {
  const m = String(url).match(
    /^sqlserver:\/\/([^:;]+):(\d+);database=([^;]+);user=([^;]+);password=([^;]+)(;.*)?$/i
  );
  if (!m) return null;
  const [, server, port, database, user, password] = m;
  return {
    server,
    port: Number.parseInt(port, 10),
    database,
    user,
    password,
    options: {
      encrypt: true,
      trustServerCertificate: true,
      enableArithAbort: true,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
  };
}

function firstDefined(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

function parseBool(value) {
  if (value === true) return true;
  if (value === false) return false;
  if (value === undefined || value === null) return undefined;
  const s = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(s)) return false;
  return undefined;
}

function loadJsonConfig(configPath, isExplicit) {
  if (!fs.existsSync(configPath)) {
    if (isExplicit) usageAndExit(`Arquivo de config nao encontrado: ${configPath}`);
    return {};
  }

  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const cfg = JSON.parse(raw);
    if (!cfg || typeof cfg !== 'object') return {};
    return cfg;
  } catch (err) {
    usageAndExit(`Falha ao ler config JSON (${configPath}): ${err.message}`);
  }
}

function getInputFiles(fileArg, dirArg) {
  if (!fileArg && !dirArg) usageAndExit('Informe --file ou --dir (ou configure trc_dir no JSON)');
  if (fileArg && dirArg) usageAndExit('Use apenas uma opcao de entrada: file ou dir');

  if (fileArg) {
    const p = path.resolve(fileArg);
    if (!fs.existsSync(p)) usageAndExit(`Arquivo nao encontrado: ${p}`);
    return [p];
  }

  const dir = path.resolve(dirArg);
  if (!fs.existsSync(dir)) usageAndExit(`Diretorio nao encontrado: ${dir}`);
  const files = fs
    .readdirSync(dir)
    .filter((f) => {
      const n = f.toLowerCase();
      return n.endsWith('.trc') || n.endsWith('.gamelog');
    })
    .map((f) => path.join(dir, f))
    .sort();

  if (files.length === 0) usageAndExit(`Nenhum .trc/.GameLog encontrado em: ${dir}`);
  return files;
}

/**
 * Extrai server_id e channel_id do nome do arquivo.
 * Padrões:
 *   WorldSvr_01_03_260221.GameLog  → server_id=1, channel_id=3
 *   AgentShop_01_260221.GameLog    → server_id=1, channel_id=null
 *   LoginSvr_01_260221.GameLog     → server_id=1, channel_id=null
 */
function parseFileMeta(filePath) {
  const basename = path.basename(filePath);
  // WorldSvr_XX_YY_date.GameLog (2 numeric segments before date)
  const m2 = basename.match(/^[A-Za-z]+_(\d+)_(\d+)_\d{6}\./);
  if (m2) {
    return {
      server_id: Number.parseInt(m2[1], 10),
      channel_id: Number.parseInt(m2[2], 10),
    };
  }
  // Service_XX_date.GameLog (1 numeric segment before date)
  const m1 = basename.match(/^[A-Za-z]+_(\d+)_\d{6}\./);
  if (m1) {
    return {
      server_id: Number.parseInt(m1[1], 10),
      channel_id: null,
    };
  }
  return { server_id: null, channel_id: null };
}

function parseEpochToDate(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000);
}

/**
 * Mapeamento por TRC code dos campos no Bloco 2 (parts[32]+).
 * Layout genérico do Bloco 2 para eventos de item:
 *   [32]=char_idx  [33]=item_idx  [34]=item_option  [35]=item_serial
 *   [36..40] variam por TRC code
 *
 * Campos extras mapeados:
 *   alz_delta    - variação de ALZ (preço de venda, custo, etc)
 *   stack_count  - quantidade do item no stack
 *   opcode_main  - opcode principal do protocolo (Block1 [8])
 *   opcode_sub   - sub-opcode do protocolo (Block1 [9])
 */
// TRC codes onde o character_idx está no Bloco 2 ([33]) ao invés do Block1 ([3])
const TRC_CHAR_IDX_BLOCK2 = new Set([1008, 1011, 1013, 1016]);

const TRC_FIELD_MAP = {
  // ITEM_SELL_NPC: [36]=alz_delta (preço de venda)
  5108: { alz_delta: 36 },
  // ITEM_USE: [36]=item_code_ref, [38]=stack_count
  5103: { stack_count: 38 },
  // ITEM_LOOT: opcode em [8]/[9]
  5102: { opcode_main: 8, opcode_sub: 9 },
  // ITEM_BOSS_DROP: opcode em [8]/[9]
  5189: { opcode_main: 8, opcode_sub: 9 },
  // ITEM_MOB_DROP: opcode em [8]/[9]
  5191: { opcode_main: 8, opcode_sub: 9 },
  // ITEM_DROP_GROUND
  5101: {},
  // ITEM_SELL restore: [36]=alz refund
  5128: { alz_delta: 36 },
  // EQUIP_CORE_UPGRADE_OK: NAO ha campo ALZ. parts[36] (=p[34] no painel) e result_code,
  // nao preco. O resultado/detalhe e parseado do raw_payload (payload-parser.ts case 5141).
  5141: {},
  // EQUIP_CORE_CONSUMED (ex-"FAIL"): marcador de consumo de core, payload minimo, sem ALZ.
  // Mapeava alz_delta:36 incorretamente (gravava result_code). Removido.
  5142: {},
  // ITEM_MERGE: [36]=stack_count result
  51284: { stack_count: 36 },
  // PSHOP_BUY: [36]=alz_delta (preço player shop)
  5115: { alz_delta: 36 },
  // TRADE_ADD_ALZ: [36]=alz amount
  4109: { alz_delta: 36 },
  // CASH_ITEM_OPERATION
  5194: {},
  // ITEM_COLLECTION_REGISTER
  51249: {},
  // ITEM_NPC_EVENT
  5149: {},
  // ITEM_DISINTEGRATE
  5163: {},
  5164: {},
};

function parseLine(line) {
  if (!line || !line.trim()) return null;
  const parts = line.split('|');
  if (parts.length < 2) return null;

  const eventTime = parseEpochToDate(parts[0].trim()) || new Date();
  const trcCode = Number.parseInt(parts[1].trim(), 10);
  if (!Number.isFinite(trcCode)) return null;

  const rawPayload = parts.slice(2).map((p) => p.trim()).join('|');

  const f = (idx) => {
    const v = parts[idx]?.trim();
    return (v && v !== '\\N') ? v : null;
  };
  const fInt = (idx) => {
    const v = f(idx);
    if (v === null) return null;
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) ? n : null;
  };
  const fBigInt = (idx) => {
    const v = f(idx);
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? v : null;
  };

  // Block1 [2]-[5]: user_num, character_idx, item_idx, item_serial
  // Block2 [32]-[40]: char_idx, item_idx, item_option, item_serial, + extras por TRC
  // item_option: [6] is always \N in EP35; real value at [34] for item events
  // ip_address: [27] for auth/connection events, [82] as secondary
  const hasItemData = f(4) !== null;
  const map = TRC_FIELD_MAP[trcCode] || {};

  return {
    eventTime,
    trcCode,
    rawPayload,
    user_num: fInt(2) ?? (TRC_CHAR_IDX_BLOCK2.has(trcCode) ? fInt(32) : null),
    character_idx: fInt(3) ?? (TRC_CHAR_IDX_BLOCK2.has(trcCode) ? fInt(33) : null),
    item_idx: f(4),
    item_serial: f(5),
    item_option: hasItemData ? f(34) : f(6),
    ip_address: f(27) || f(82),
    opcode_main: fInt(map.opcode_main) ?? null,
    opcode_sub: fInt(map.opcode_sub) ?? null,
    stack_count: fInt(map.stack_count) ?? null,
    alz_delta: fBigInt(map.alz_delta) ?? null,
  };
}

function hashFingerprint(serverName, trcCode, eventTime, line) {
  return crypto
    .createHash('sha256')
    .update(`${serverName}|${trcCode}|${eventTime.getTime()}|${line}`)
    .digest('hex');
}

function fileIdentity(file, st) {
  const dev = st.dev ?? 0;
  const ino = st.ino ?? 0;
  return `${dev}:${ino}:${path.basename(file).toLowerCase()}`;
}

async function loadKnownTrcCodes(pool) {
  const rs = await pool
    .request()
    .query('SELECT trc_code FROM dbo.wld_audit_event_catalog WHERE is_active = 1');
  return new Set(rs.recordset.map((r) => r.trc_code));
}

async function registerUnknownCodes(pool, codes) {
  if (!codes || codes.length === 0) return;
  const values = codes
    .map((c) => `(${Number(c)}, N'TRC_${Number(c)}', N'SYSTEM', 1, 1, N'BOTH', 1, N'Auto-registered by importer')`)
    .join(',');

  const q = `
    ;WITH src(trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description) AS (
      SELECT * FROM (VALUES ${values}) AS v(trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description)
    )
    MERGE dbo.wld_audit_event_catalog AS target
    USING src
    ON target.trc_code = src.trc_code
    WHEN NOT MATCHED BY TARGET THEN
      INSERT (trc_code, event_name, domain, severity, payload_contract_version, episode_scope, is_active, event_description)
      VALUES (src.trc_code, src.event_name, src.domain, src.severity, src.payload_contract_version, src.episode_scope, src.is_active, src.event_description);
  `;
  await pool.request().query(q);
}

async function loadDbRuntimeConfig(pool, profileName) {
  const existsRs = await pool
    .request()
    .query(`SELECT OBJECT_ID('dbo.wld_audit_importer_config', 'U') AS obj_id;`);
  const objId = existsRs.recordset[0]?.obj_id;
  if (!objId) return {};

  const rs = await pool
    .request()
    .input('profile_name', sql.NVarChar(64), profileName)
    .query(`
      SELECT TOP 1
        profile_name,
        is_enabled,
        trc_dir,
        server_name,
        episode_tag,
        contract_version,
        mode,
        allow_unknown,
        limit_rows,
        parser_name,
        parser_version
      FROM dbo.wld_audit_importer_config
      WHERE profile_name = @profile_name
    `);

  if (rs.recordset.length === 0) return {};
  const row = rs.recordset[0];
  return {
    profile_name: row.profile_name,
    is_enabled: Boolean(row.is_enabled),
    trc_dir: row.trc_dir,
    server_name: row.server_name,
    episode_tag: row.episode_tag,
    contract_version: row.contract_version,
    mode: row.mode,
    allow_unknown: Boolean(row.allow_unknown),
    limit: row.limit_rows,
    parser_name: row.parser_name,
    parser_version: row.parser_version,
  };
}

async function getCheckpoint(pool, serverName, fileId) {
  const rs = await pool
    .request()
    .input('server_name', sql.NVarChar(64), serverName)
    .input('file_id', sql.NVarChar(128), fileId)
    .query(`
      SELECT TOP 1 offset_bytes
      FROM dbo.wld_audit_ingestion_checkpoint
      WHERE server_name = @server_name
        AND file_id = @file_id
    `);
  if (rs.recordset.length === 0) return 0;
  return Number(rs.recordset[0].offset_bytes) || 0;
}

async function upsertCheckpoint(pool, info) {
  await pool
    .request()
    .input('server_name', sql.NVarChar(64), info.serverName)
    .input('file_id', sql.NVarChar(128), info.fileId)
    .input('file_path', sql.NVarChar(260), info.filePath)
    .input('offset_bytes', sql.BigInt, info.offsetBytes)
    .input('file_size_bytes', sql.BigInt, info.fileSizeBytes)
    .input('last_event_time_utc', sql.DateTime2(3), info.lastEventTimeUtc || null)
    .query(`
      MERGE dbo.wld_audit_ingestion_checkpoint AS target
      USING (SELECT @server_name AS server_name, @file_id AS file_id) AS src
      ON target.server_name = src.server_name
     AND target.file_id = src.file_id
      WHEN MATCHED THEN
        UPDATE SET
          file_path = @file_path,
          offset_bytes = @offset_bytes,
          file_size_bytes = @file_size_bytes,
          last_event_time_utc = @last_event_time_utc,
          updated_at_utc = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (server_name, file_id, file_path, offset_bytes, file_size_bytes, last_event_time_utc)
        VALUES (@server_name, @file_id, @file_path, @offset_bytes, @file_size_bytes, @last_event_time_utc);
    `);
}

async function insertIdempotentBatch(pool, rows) {
  if (rows.length === 0) return { inserted: 0, lastInserted: null };
  let inserted = 0;
  let lastInserted = null;

  for (const r of rows) {
    // eslint-disable-next-line no-await-in-loop
    const rs = await pool
      .request()
      .input('event_time_utc', sql.DateTime2(3), r.event_time_utc)
      .input('trc_code', sql.Int, r.trc_code)
      .input('server_name', sql.NVarChar(64), r.server_name)
      .input('episode_tag', sql.NVarChar(16), r.episode_tag)
      .input('payload_contract_version', sql.Int, r.payload_contract_version)
      .input('parser_name', sql.NVarChar(64), r.parser_name)
      .input('parser_version', sql.NVarChar(32), r.parser_version)
      .input('raw_payload', sql.NVarChar(sql.MAX), r.raw_payload)
      .input('source_file', sql.NVarChar(260), r.source_file)
      .input('source_offset', sql.BigInt, r.source_offset)
      .input('event_fingerprint', sql.Char(64), r.event_fingerprint)
      .input('user_num', sql.Int, r.user_num ?? null)
      .input('character_idx', sql.Int, r.character_idx ?? null)
      .input('item_idx', sql.BigInt, r.item_idx ?? null)
      .input('item_serial', sql.BigInt, r.item_serial ?? null)
      .input('item_option', sql.BigInt, r.item_option ?? null)
      .input('ip_address', sql.VarChar(45), r.ip_address ?? null)
      .input('server_id', sql.Int, r.server_id ?? null)
      .input('channel_id', sql.Int, r.channel_id ?? null)
      .input('world_id', sql.Int, r.world_id ?? null)
      .input('opcode_main', sql.Int, r.opcode_main ?? null)
      .input('opcode_sub', sql.Int, r.opcode_sub ?? null)
      .input('stack_count', sql.Int, r.stack_count ?? null)
      .input('alz_delta', sql.BigInt, r.alz_delta ?? null)
      .query(`
        INSERT INTO dbo.wld_audit_event (
          event_time_utc,
          trc_code,
          server_name,
          episode_tag,
          payload_contract_version,
          parser_name,
          parser_version,
          raw_payload,
          source_file,
          source_offset,
          event_fingerprint,
          user_num,
          character_idx,
          item_idx,
          item_serial,
          item_option,
          ip_address,
          server_id,
          channel_id,
          world_id,
          opcode_main,
          opcode_sub,
          stack_count,
          alz_delta
        )
        SELECT
          @event_time_utc,
          @trc_code,
          @server_name,
          @episode_tag,
          @payload_contract_version,
          @parser_name,
          @parser_version,
          @raw_payload,
          @source_file,
          @source_offset,
          @event_fingerprint,
          @user_num,
          @character_idx,
          @item_idx,
          @item_serial,
          @item_option,
          @ip_address,
          @server_id,
          @channel_id,
          @world_id,
          @opcode_main,
          @opcode_sub,
          @stack_count,
          @alz_delta
        WHERE NOT EXISTS (
          SELECT 1
          FROM dbo.wld_audit_event e
          WHERE e.server_name = @server_name
            AND e.source_file = @source_file
            AND e.source_offset = @source_offset
        );
      `);

    const wasInserted = Number(rs.rowsAffected?.[0] || 0) > 0;
    if (wasInserted) {
      inserted += 1;
      lastInserted = r;
    }
  }

  return { inserted, lastInserted };
}

function readNewLinesWithOffsets(filePath, startOffset) {
  const st = fs.statSync(filePath);
  const data = fs.readFileSync(filePath);
  const fileSize = data.length;
  const begin = startOffset > fileSize ? 0 : startOffset;
  let cursor = begin;
  const lines = [];

  while (cursor < fileSize) {
    const nl = data.indexOf(0x0a, cursor);
    if (nl === -1) break; // partial line at EOF
    let end = nl;
    if (end > cursor && data[end - 1] === 0x0d) end -= 1;
    const line = data.slice(cursor, end).toString('utf8');
    const nextCursor = nl + 1;
    lines.push({ line, offset: cursor, nextOffset: nextCursor });
    cursor = nextCursor;
  }

  return {
    stat: st,
    fileSize,
    processedUntilOffset: cursor,
    lines,
  };
}

function ensureDir(dir) {
  if (!dir) return;
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function isOldEnough(stat, minAgeMinutes) {
  if (!Number.isFinite(minAgeMinutes)) return false;
  const ageMs = Date.now() - stat.mtimeMs;
  return ageMs >= minAgeMinutes * 60 * 1000;
}

function moveToArchive(filePath, archiveDir) {
  ensureDir(archiveDir);
  const base = path.basename(filePath);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(archiveDir, `${base}.${stamp}.processed`);
  fs.renameSync(filePath, dest);
  return dest;
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) usageAndExit();

  const defaultConfigPath = path.resolve(__dirname, '..', 'config', 'trc-import.config.json');
  const configPath = args.config ? path.resolve(args.config) : defaultConfigPath;
  const cfg = loadJsonConfig(configPath, Boolean(args.config));

  const connectionString =
    process.env.AUDIT_DATABASE_URL ||
    process.env.DATABASE_URL ||
    cfg.audit_database_url ||
    cfg.database_url;
  if (!connectionString) usageAndExit('AUDIT_DATABASE_URL ou DATABASE_URL nao definido');
  const sqlConfig = parseSqlServerUrl(connectionString);
  if (!sqlConfig) usageAndExit('Formato de DATABASE_URL invalido para sqlserver://...');

  const pool = new sql.ConnectionPool(sqlConfig);
  await pool.connect();

  try {
    const profileName = firstDefined(args.profile, cfg.profile, process.env.TRC_IMPORT_PROFILE, 'default');
    const dbCfg = await loadDbRuntimeConfig(pool, profileName);
    if (dbCfg.is_enabled === false) {
      console.log(`Perfil '${profileName}' desabilitado em dbo.wld_audit_importer_config. Encerrando.`);
      return;
    }

    const fileArg = firstDefined(args.file, cfg.file, dbCfg.file);
    const dirArg = args.file ? null : firstDefined(args.dir, dbCfg.trc_dir, cfg.trc_dir, cfg.dir);
    const files = getInputFiles(fileArg, dirArg);

    const mode = args.apply
      ? 'apply'
      : args['dry-run']
        ? 'dry-run'
        : firstDefined(dbCfg.mode, cfg.mode, 'dry-run');
    const dryRun = mode !== 'apply';
    const allowUnknown = args['allow-unknown']
      ? true
      : Boolean(firstDefined(dbCfg.allow_unknown, cfg.allow_unknown, false));
    const serverName = firstDefined(args['server-name'], dbCfg.server_name, cfg.server_name, 'Server01');
    const episodeTag = firstDefined(args['episode-tag'], dbCfg.episode_tag, cfg.episode_tag, 'BOTH');
    const contractVersion = Number.parseInt(
      firstDefined(args['contract-version'], dbCfg.contract_version, cfg.contract_version, 1),
      10
    );
    const parserName = String(firstDefined(dbCfg.parser_name, cfg.parser_name, 'trc_importer'));
    const parserVersion = String(firstDefined(dbCfg.parser_version, cfg.parser_version, '3.0.0'));
    const hardLimit = args.limit
      ? Number.parseInt(args.limit, 10)
      : (dbCfg.limit ? Number.parseInt(String(dbCfg.limit), 10) : (cfg.limit ? Number.parseInt(String(cfg.limit), 10) : null));
    const archiveDir = firstDefined(args['archive-dir'], cfg.archive_dir, process.env.TRC_ARCHIVE_DIR);
    const deleteProcessed = parseBool(
      firstDefined(args['delete-processed'], cfg.delete_after_process, process.env.TRC_DELETE_PROCESSED)
    ) === true;
    const minAgeMinutes = Number.parseInt(
      String(firstDefined(args['min-age-minutes'], cfg.min_age_minutes, process.env.TRC_MIN_AGE_MINUTES, 10)),
      10
    );
    const statusLogPath = firstDefined(
      args['status-log'],
      cfg.status_log_path,
      process.env.TRC_STATUS_LOG,
      '/home/cabal_gamelog/trc-import.last.log'
    );

    console.log('='.repeat(70));
    console.log('TRC Importer - Audit DB');
    console.log('='.repeat(70));
    console.log(`Modo: ${dryRun ? 'DRY-RUN' : 'APPLY'}`);
    console.log(`Arquivos: ${files.length}`);
    console.log(`server_name: ${serverName}`);
    console.log(`episode_tag: ${episodeTag}`);
    console.log(`payload_contract_version: ${contractVersion}`);
    console.log(`allow_unknown: ${allowUnknown ? 'yes' : 'no'}`);
    console.log(`config: ${configPath}`);
    console.log(`profile: ${profileName}`);
    console.log(`archive_dir: ${archiveDir || '<none>'}`);
    console.log(`delete_processed: ${deleteProcessed ? 'yes' : 'no'}`);
    console.log(`min_age_minutes: ${minAgeMinutes}`);
    console.log(`status_log: ${statusLogPath || '<none>'}`);
    console.log('');

    const knownTrcCodes = await loadKnownTrcCodes(pool);
    if (knownTrcCodes.size === 0) throw new Error('Catalogo de eventos vazio');

    let parsed = 0;
    let invalid = 0;
    let unknownCode = 0;
    let accepted = 0;
    let inserted = 0;
    let lastInserted = null;

    const unknownCodesSet = new Set();
    const rowsToInsert = [];
    const checkpointsToWrite = [];
    const cleanupQueue = [];
    let maxEventTime = null;

    for (const file of files) {
      if (hardLimit && parsed >= hardLimit) break;
      const st = fs.statSync(file);
      const fileId = fileIdentity(file, st);
      const fileMeta = parseFileMeta(file);
      const checkpointOffset = !dryRun ? await getCheckpoint(pool, serverName, fileId) : 0;
      const scan = readNewLinesWithOffsets(file, checkpointOffset);

      let lastProcessedOffset = checkpointOffset;
      let hitLimit = false;

      for (const entry of scan.lines) {
        if (hardLimit && parsed >= hardLimit) { hitLimit = true; break; }
        const parsedLine = parseLine(entry.line);
        if (!parsedLine) {
          invalid += 1;
          lastProcessedOffset = entry.nextOffset;
          continue;
        }

        parsed += 1;
        if (!maxEventTime || parsedLine.eventTime > maxEventTime) maxEventTime = parsedLine.eventTime;

        const isKnown = knownTrcCodes.has(parsedLine.trcCode);
        if (!isKnown) {
          unknownCode += 1;
          unknownCodesSet.add(parsedLine.trcCode);
          if (!allowUnknown) {
            lastProcessedOffset = entry.nextOffset;
            continue;
          }
        }

        accepted += 1;
        lastProcessedOffset = entry.nextOffset;

        rowsToInsert.push({
          event_time_utc: parsedLine.eventTime,
          trc_code: parsedLine.trcCode,
          server_name: serverName,
          episode_tag: episodeTag,
          payload_contract_version: contractVersion,
          parser_name: parserName,
          parser_version: parserVersion,
          raw_payload: parsedLine.rawPayload,
          source_file: file,
          source_offset: entry.offset,
          event_fingerprint: hashFingerprint(serverName, parsedLine.trcCode, parsedLine.eventTime, entry.line),
          user_num: parsedLine.user_num,
          character_idx: parsedLine.character_idx,
          item_idx: parsedLine.item_idx,
          item_serial: parsedLine.item_serial,
          item_option: parsedLine.item_option,
          ip_address: parsedLine.ip_address,
          opcode_main: parsedLine.opcode_main,
          opcode_sub: parsedLine.opcode_sub,
          stack_count: parsedLine.stack_count,
          alz_delta: parsedLine.alz_delta,
          server_id: fileMeta.server_id,
          channel_id: fileMeta.channel_id,
          world_id: fileMeta.channel_id != null ? 9 + fileMeta.channel_id : null,
        });
      }

      // Usa o offset real processado (não o scan completo) para não pular linhas
      const effectiveOffset = hitLimit ? lastProcessedOffset : scan.processedUntilOffset;

      checkpointsToWrite.push({
        serverName,
        fileId,
        filePath: file,
        offsetBytes: effectiveOffset,
        fileSizeBytes: scan.fileSize,
      });

      // Cleanup somente se leu tudo até o EOF sem interrupção por hardLimit
      const fullyProcessed = !hitLimit && scan.processedUntilOffset >= scan.fileSize;
      if (!dryRun && fullyProcessed) {
        cleanupQueue.push({ file, stat: scan.stat });
      }
    }

    if (!dryRun) {
      if (allowUnknown && unknownCodesSet.size > 0) {
        await registerUnknownCodes(pool, Array.from(unknownCodesSet));
      }

      const insertResult = await insertIdempotentBatch(pool, rowsToInsert);
      inserted = insertResult.inserted;
      lastInserted = insertResult.lastInserted;

      for (const cp of checkpointsToWrite) {
        // only advance checkpoint after successful insert stage
        // eslint-disable-next-line no-await-in-loop
        await upsertCheckpoint(pool, {
          ...cp,
          lastEventTimeUtc: maxEventTime,
        });
      }

      if (statusLogPath) {
        const now = new Date().toISOString();
        const line = lastInserted
          ? [
              now,
              'LAST_INSERT',
              `server=${lastInserted.server_name}`,
              `trc=${lastInserted.trc_code}`,
              `event_time=${new Date(lastInserted.event_time_utc).toISOString()}`,
              `source_file=${lastInserted.source_file}`,
              `offset=${lastInserted.source_offset}`,
            ].join(' | ')
          : `${now} | NO_INSERTS`;
        fs.writeFileSync(statusLogPath, `${line}\n`);
      }

      // Cleanup only after DB insert + checkpoint succeed
      for (const c of cleanupQueue) {
        if (!isOldEnough(c.stat, minAgeMinutes)) {
          console.log(`- Skip cleanup (file too new): ${c.file}`);
          continue;
        }
        if (archiveDir) {
          const dest = moveToArchive(c.file, archiveDir);
          console.log(`- Archived: ${c.file} -> ${dest}`);
          continue;
        }
        if (deleteProcessed) {
          fs.unlinkSync(c.file);
          console.log(`- Deleted: ${c.file}`);
        }
      }
    }

    console.log('Resumo:');
    console.log(`- Linhas parseadas: ${parsed}`);
    console.log(`- Linhas invalidas: ${invalid}`);
    console.log(`- TRC sem catalogo: ${unknownCode}`);
    console.log(`- Elegiveis para ingestao: ${accepted}`);
    if (allowUnknown) console.log(`- TRC unicos fora do catalogo: ${unknownCodesSet.size}`);
    if (!dryRun) console.log(`- Inseridas em dbo.wld_audit_event: ${inserted}`);
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error('\nFalha na importacao de TRC:');
  console.error(err.message || err);
  process.exit(1);
});
