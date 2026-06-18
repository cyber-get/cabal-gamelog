/**
 * Fase 3 — Fundacao de dados do parser data-driven.
 * Cria dbo.wld_audit_event_field e carrega o schema de campos por TRC,
 * comecando pelo dominio UPGRADE (campos confirmados/validados em 2026-06-04).
 *
 * CONVENCAO CANONICA de `pos`:
 *   pos = indice 0-based no raw_payload  (= parts[pos+2] na linha GameLog completa,
 *   pois raw_payload = parts.slice(2)). Mesma convencao do payload-parser.ts (p[i]).
 *
 * Idempotente: recria as linhas dos TRC carregados (DELETE+INSERT por trc_code).
 * Uso: node scripts/load-event-fields.js [--apply]   (default dry-run)
 */
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

// --- definicao de campos (somente CONFIRMED nesta primeira carga) ---
const HEADER = [
  { pos: 0, name: 'user_num', type: 'int', conf: 'confirmed', desc: 'Numero da conta' },
  { pos: 1, name: 'character_idx', type: 'int', conf: 'confirmed', desc: 'Personagem' },
];
const TARGET_ITEM = [
  { pos: 2, name: 'target_item_kind_idx', type: 'int', conf: 'confirmed', desc: 'Tipo (kind) do item-alvo do upgrade' },
  { pos: 3, name: 'target_item_serial', type: 'int64', conf: 'confirmed', desc: 'Serial unico do item-alvo' },
  { pos: 32, name: 'target_item_option', type: 'int64', conf: 'confirmed', desc: 'Option/grau do item-alvo. Mudanca entre eventos = sucesso/downgrade (base do action_taken)' },
];
const CONSUME_ITEM = [
  { pos: 2, name: 'consumed_item_kind_idx', type: 'int', conf: 'confirmed', desc: 'Tipo (kind) do core/material consumido' },
  { pos: 3, name: 'consumed_item_serial', type: 'int64', conf: 'confirmed', desc: 'Serial do core/material consumido' },
];
const OPTION_RESULT = [
  { pos: 34, name: 'target_item_option_result', type: 'int64', conf: 'confirmed', desc: 'Option do item APOS o encantamento. Diferente de target_item_option = sucesso' },
];

const TARGET_CODES = [5141, 5143, 51158, 51159, 51160, 51177, 51237, 51238, 51239, 51144, 51148, 51206, 51207, 51208, 51228, 51229, 51230];
const CONSUME_CODES = [5142, 5144, 51145, 51179, 51214, 51215];
const WITH_RESULT = [5141, 5143];

// --- ITEM (validado contra dado real em 2026-06-04: loot/uso/venda) ---
const ITEM_CORE = [
  { pos: 2, name: 'item_kind_idx', type: 'int', conf: 'confirmed', desc: 'Tipo (kind) do item' },
  { pos: 3, name: 'item_serial', type: 'int64', conf: 'confirmed', desc: 'Serial unico do item' },
  { pos: 32, name: 'item_option', type: 'int64', conf: 'confirmed', desc: 'Option do item (atributos/grau)' },
];
const ITEM_CODES = [5101, 5102, 5103, 5108, 5128, 5149, 5163, 5164, 5189, 5191];
const ITEM_SPECIFIC = {
  5108: [{ pos: 34, name: 'sell_price_alz', type: 'int64', conf: 'confirmed', desc: 'Preco de venda em ALZ' }],
  5103: [{ pos: 36, name: 'stack_count', type: 'int', conf: 'confirmed', desc: 'Quantidade usada/consumida do stack' }],
};

// --- TRADE (validado contra dado real 2026-06-04; participantes no Bloco 2,
//     NAO em p[2-4] como o parser hardcoded assume) ---
const TRADE_FIELDS = {
  4097: [
    { pos: 1, name: 'character_idx_from', type: 'int', conf: 'confirmed', desc: 'Personagem que solicitou o trade' },
    { pos: 31, name: 'character_idx_to', type: 'int', conf: 'confirmed', desc: 'Personagem alvo do trade' },
  ],
  4109: [
    { pos: 1, name: 'character_idx_from', type: 'int', conf: 'confirmed', desc: 'Personagem que adicionou ALZ' },
    { pos: 31, name: 'character_idx_to', type: 'int', conf: 'confirmed', desc: 'Personagem alvo do trade' },
    { pos: 32, name: 'trade_alz_amount', type: 'int64', conf: 'confirmed', desc: 'Quantia de ALZ adicionada ao trade' },
  ],
};

// --- PVP / WARP / MAIL / SECURITY (validado 2026-06-04; confidence honesto) ---
const MISC_FIELDS = {
  1001: [ // SECURITY login (p25=ip cruzado com coluna ip_address)
    { pos: 1, name: 'character_idx', type: 'int', conf: 'confirmed', desc: 'Personagem que logou' },
    { pos: 25, name: 'ip_address', type: 'string', conf: 'confirmed', desc: 'IP de origem do login' },
  ],
  10014: [ // PVP kill (lado atacante, IWAR)
    { pos: 1, name: 'attacker_character_idx', type: 'int', conf: 'confirmed', desc: 'Personagem atacante' },
    { pos: 30, name: 'kill_count', type: 'int', conf: 'inferred', desc: 'Contador de kills do atacante (a confirmar)' },
    { pos: 32, name: 'war_score', type: 'int', conf: 'inferred', desc: 'Pontuacao de guerra do atacante (a confirmar)' },
  ],
  6131: [ // WARP comando
    { pos: 1, name: 'character_idx', type: 'int', conf: 'confirmed', desc: 'Personagem que usou warp' },
    { pos: 33, name: 'destination_map', type: 'int', conf: 'inferred', desc: 'Mapa de destino (a confirmar)' },
  ],
  51040: [ // SHOP compra em Agent Shop (request)
    { pos: 1, name: 'buyer_character_idx', type: 'int', conf: 'confirmed', desc: 'Comprador (personagem)' },
    { pos: 2, name: 'item_kind_idx', type: 'int', conf: 'confirmed', desc: 'Tipo do item comprado' },
    { pos: 33, name: 'price_alz', type: 'int64', conf: 'inferred', desc: 'Preco de compra em ALZ (a confirmar)' },
    { pos: 34, name: 'quantity', type: 'int', conf: 'inferred', desc: 'Quantidade comprada (a confirmar)' },
  ],
  5361: [ // MAIL envio de item
    { pos: 1, name: 'sender_character_idx', type: 'int', conf: 'confirmed', desc: 'Remetente do mail' },
    { pos: 29, name: 'mail_alz_amount', type: 'int64', conf: 'inferred', desc: 'ALZ anexado ao mail (a confirmar)' },
    { pos: 32, name: 'item_kind_idx', type: 'int', conf: 'inferred', desc: 'Tipo do item anexado (a confirmar)' },
  ],
};

function buildRows() {
  const rows = [];
  for (const c of TARGET_CODES) {
    const fields = [...HEADER, ...TARGET_ITEM, ...(WITH_RESULT.includes(c) ? OPTION_RESULT : [])];
    for (const f of fields) rows.push({ trc: c, ...f });
  }
  for (const c of CONSUME_CODES) {
    for (const f of [...HEADER, ...CONSUME_ITEM]) rows.push({ trc: c, ...f });
  }
  for (const c of ITEM_CODES) {
    for (const f of [...HEADER, ...ITEM_CORE, ...(ITEM_SPECIFIC[c] || [])]) rows.push({ trc: c, ...f });
  }
  const USER = { pos: 0, name: 'user_num', type: 'int', conf: 'confirmed', desc: 'Numero da conta' };
  for (const [c, fields] of Object.entries({ ...TRADE_FIELDS, ...MISC_FIELDS })) {
    for (const f of [USER, ...fields]) rows.push({ trc: Number(c), ...f });
  }
  return rows;
}

function loadEnv(p) {
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"#]*)"?/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
function dbConfig() {
  const u = (process.env.AUDIT_DATABASE_URL || process.env.DATABASE_URL)
    .match(/^sqlserver:\/\/([^:;]+):(\d+);database=([^;]+);user=([^;]+);password=([^;]+)/i);
  return { server: u[1], port: +u[2], database: u[3], user: u[4], password: u[5],
    options: { encrypt: true, trustServerCertificate: true } };
}

async function main() {
  loadEnv(path.resolve(__dirname, 'trc-import.env'));
  const apply = process.argv.includes('--apply');
  const rows = buildRows();
  const codes = [...new Set(rows.map((r) => r.trc))];
  console.log(`Campos a carregar: ${rows.length} (em ${codes.length} TRC codes UPGRADE)`);
  console.log('Convencao: pos = indice 0-based no raw_payload (= parts[pos+2]).');
  console.log('Exemplo 5141:', JSON.stringify(rows.filter((r) => r.trc === 5141).map((r) => `p[${r.pos}]=${r.name}`)));

  if (!apply) { console.log('\n[DRY-RUN] Nada gravado. Use --apply para gravar.'); return; }

  const pool = await new sql.ConnectionPool(dbConfig()).connect();
  try {
    await pool.request().query(`
      IF OBJECT_ID('dbo.wld_audit_event_field','U') IS NULL
      CREATE TABLE dbo.wld_audit_event_field (
        trc_code     INT          NOT NULL,
        pos          INT          NOT NULL,
        field_name   NVARCHAR(64) NOT NULL,
        field_type   NVARCHAR(16) NOT NULL,
        confidence   NVARCHAR(16) NOT NULL,
        description  NVARCHAR(200) NULL,
        CONSTRAINT PK_wld_audit_event_field PRIMARY KEY (trc_code, pos)
      );`);

    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      await new sql.Request(tx).query(`DELETE FROM dbo.wld_audit_event_field WHERE trc_code IN (${codes.join(',')});`);
      const CHUNK = 200;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const vals = rows.slice(i, i + CHUNK)
          .map((r) => `(${r.trc},${r.pos},N'${r.name}',N'${r.type}',N'${r.conf}',N'${r.desc.replace(/'/g, "''")}')`)
          .join(',');
        await new sql.Request(tx).query(`INSERT INTO dbo.wld_audit_event_field (trc_code,pos,field_name,field_type,confidence,description) VALUES ${vals};`);
      }
      await tx.commit();
    } catch (err) { await tx.rollback(); throw err; }

    const chk = await pool.request().query(`SELECT COUNT(*) AS n, COUNT(DISTINCT trc_code) AS codes FROM dbo.wld_audit_event_field;`);
    console.log(`\n[APPLY] Tabela wld_audit_event_field: ${chk.recordset[0].n} campos em ${chk.recordset[0].codes} TRC codes.`);
  } finally {
    await pool.close();
  }
}
main().catch((e) => { console.error('Falha:', e.message || e); process.exit(1); });
