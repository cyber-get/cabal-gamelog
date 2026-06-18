/**
 * Enriquecimento de Upgrade — Fase 2: action_taken + reason_code (desfecho por delta).
 * Passo de pos-processamento idempotente (WHERE action_taken IS NULL).
 *
 * Regra:
 *  - Eventos que carregam o item-alvo (ATTEMPT/RESULT): comparam item_option com o
 *    evento-alvo ANTERIOR do mesmo item_serial (ordem cronologica file+offset).
 *      option subiu  -> 'upgrade_success'    reason_code = delta (>0)
 *      option igual  -> 'upgrade_no_change'  reason_code = 0
 *      option caiu   -> 'upgrade_downgrade'  reason_code = delta (<0)
 *      sem anterior  -> 'first_attempt'      reason_code = NULL
 *  - Eventos de consumo (CONSUME): 'material_consumed', reason_code = NULL.
 *
 * Uso: node scripts/enrich-upgrade-outcome.js [--apply]
 */
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const TARGET = new Set([5141, 5143, 51158, 51237, 51144, 51228, 51206,           // attempts
  51159, 51160, 51238, 51239, 51148, 51177, 51207, 51208, 51229, 51230]);       // results
const CONSUME = new Set([5142, 5144, 51214, 51215, 51179, 51145]);
const ALL = [...TARGET, ...CONSUME];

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
  const pool = await new sql.ConnectionPool(dbConfig()).connect();
  try {
    const rs = await pool.request().query(`
      SELECT audit_event_id, trc_code, item_serial, item_option, source_file, source_offset,
             CAST(event_time_utc AS datetime2(3)) AS event_time_utc
      FROM dbo.wld_audit_event
      WHERE trc_code IN (${ALL.join(',')}) AND action_taken IS NULL
    `);
    if (rs.recordset.length === 0) { console.log('Nada a processar (action_taken ja preenchido).'); return; }

    const out = new Map(); // audit_event_id -> {action, reason}
    // CONSUME: deterministico
    const targets = [];
    for (const r of rs.recordset) {
      if (CONSUME.has(r.trc_code)) out.set(r.audit_event_id, { action: 'material_consumed', reason: null });
      else targets.push(r);
    }
    // TARGET: por item_serial, ordenar cronologicamente, comparar option
    const byserial = new Map();
    for (const r of targets) {
      const k = String(r.item_serial);
      if (!byserial.has(k)) byserial.set(k, []);
      byserial.get(k).push(r);
    }
    for (const evs of byserial.values()) {
      evs.sort((a, b) => {
        const ta = new Date(a.event_time_utc).getTime(), tb = new Date(b.event_time_utc).getTime();
        if (ta !== tb) return ta - tb;
        if (a.source_file !== b.source_file) return a.source_file < b.source_file ? -1 : 1;
        return Number(a.source_offset) - Number(b.source_offset);
      });
      let prev = null;
      for (const e of evs) {
        const opt = e.item_option === null ? null : Number(e.item_option);
        if (prev === null || opt === null) {
          out.set(e.audit_event_id, { action: 'first_attempt', reason: null });
        } else {
          const d = opt - prev;
          const action = d > 0 ? 'upgrade_success' : d < 0 ? 'upgrade_downgrade' : 'upgrade_no_change';
          out.set(e.audit_event_id, { action, reason: d });
        }
        if (opt !== null) prev = opt;
      }
    }

    // distribuicao
    const dist = {};
    for (const v of out.values()) dist[v.action] = (dist[v.action] || 0) + 1;
    console.log(`Eventos a processar: ${rs.recordset.length}`);
    console.log('action_taken:', JSON.stringify(dist, null, 0));

    if (!apply) { console.log('\n[DRY-RUN] Nada gravado. Use --apply para gravar.'); return; }

    const rows = [...out.entries()];
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      let updated = 0;
      const CHUNK = 500;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const values = rows.slice(i, i + CHUNK)
          .map(([id, v]) => `(${Number(id)}, N'${v.action}', ${v.reason === null ? 'NULL' : Number(v.reason)})`)
          .join(',');
        const res = await new sql.Request(tx).query(`
          UPDATE e SET e.action_taken = v.act, e.reason_code = v.rc
          FROM dbo.wld_audit_event e
          JOIN (VALUES ${values}) AS v(aid, act, rc) ON v.aid = e.audit_event_id
          WHERE e.action_taken IS NULL;`);
        updated += res.rowsAffected[0] || 0;
      }
      await tx.commit();
      console.log(`\n[APPLY] Linhas atualizadas: ${updated}`);
    } catch (err) { await tx.rollback(); throw err; }
  } finally {
    await pool.close();
  }
}
main().catch((e) => { console.error('Falha:', e.message || e); process.exit(1); });
