/**
 * Enriquecimento de Upgrade — Fase 1: flow_type + correlation_id
 * Passo de pos-processamento sobre dbo.wld_audit_event (NAO no parser).
 * Idempotente: so processa linhas com correlation_id IS NULL.
 *
 * Uso:
 *   node scripts/enrich-upgrade.js            # DRY-RUN (default, nao grava)
 *   node scripts/enrich-upgrade.js --apply    # grava no banco
 *
 * Regra de agrupamento (correlation_id), por personagem, ordenado por
 * (source_file, source_offset):
 *   - ATTEMPT abre uma transacao (novo UUID).
 *   - CONSUME anexa a PROXIMA attempt (o core e consumido antes do resultado).
 *   - RESULT  anexa a attempt ANTERIOR (o resultado vem depois da tentativa).
 *   - Janela de 5s; sem attempt na direcao -> evento vira sua propria transacao.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sql = require('mssql');

const FLOW_TYPE = {
  5141: 'core_enchant', 5142: 'core_enchant', 51177: 'core_enchant',
  5143: 'slot_enchant', 5144: 'slot_enchant',
  51158: 'chaos_upgrade', 51159: 'chaos_upgrade', 51160: 'chaos_upgrade', 51214: 'chaos_upgrade',
  51237: 'divine_upgrade', 51238: 'divine_upgrade', 51239: 'divine_upgrade', 51215: 'divine_upgrade',
  51144: 'limitcore_enchant', 51145: 'limitcore_enchant', 51148: 'limitcore_enchant', 51179: 'limitcore_enchant',
  51228: 'chaos_seal', 51229: 'chaos_seal', 51230: 'chaos_seal',
  51206: 'divine_seal', 51207: 'divine_seal', 51208: 'divine_seal',
};
const ATTEMPT = new Set([5141, 5143, 51158, 51237, 51144, 51228, 51206]);
const CONSUME = new Set([5142, 5144, 51214, 51215, 51179, 51145]);
const RESULT = new Set([51159, 51160, 51238, 51239, 51148, 51177, 51207, 51208, 51229, 51230]);
const WINDOW_MS = 5000;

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

function assignCorrelation(events) {
  // events: ordenados por (source_file, source_offset) para 1 personagem.
  // Agrupamento ESCOPADO POR flow_type: consumo/resultado so anexa a uma
  // attempt do MESMO fluxo (um 5142 de core nao entra numa tentativa divine).
  const out = new Map(); // audit_event_id -> uuid
  const attemptsByFlow = {}; // flow -> [{i, t, id}]
  events.forEach((e, i) => {
    if (ATTEMPT.has(e.trc_code)) {
      const f = FLOW_TYPE[e.trc_code];
      (attemptsByFlow[f] = attemptsByFlow[f] || []).push({ i, t: e.t, id: crypto.randomUUID() });
    }
  });

  events.forEach((e, i) => {
    const atts = attemptsByFlow[FLOW_TYPE[e.trc_code]] || [];
    if (ATTEMPT.has(e.trc_code)) {
      out.set(e.audit_event_id, atts.find((x) => x.i === i).id);
    } else if (CONSUME.has(e.trc_code)) {
      // proxima attempt do mesmo fluxo (i' > i) dentro da janela
      const a = atts.find((x) => x.i > i && Math.abs(x.t - e.t) <= WINDOW_MS);
      out.set(e.audit_event_id, a ? a.id : crypto.randomUUID());
    } else if (RESULT.has(e.trc_code)) {
      // attempt anterior do mesmo fluxo (i' < i) mais proxima dentro da janela
      let prev = null;
      for (const x of atts) { if (x.i < i && Math.abs(x.t - e.t) <= WINDOW_MS) prev = x; else if (x.i >= i) break; }
      out.set(e.audit_event_id, prev ? prev.id : crypto.randomUUID());
    } else {
      out.set(e.audit_event_id, crypto.randomUUID());
    }
  });
  return out;
}

async function main() {
  loadEnv(path.resolve(__dirname, 'trc-import.env'));
  const apply = process.argv.includes('--apply');
  const pool = await new sql.ConnectionPool(dbConfig()).connect();
  try {
    const codes = Object.keys(FLOW_TYPE).join(',');
    const rs = await pool.request().query(`
      SELECT audit_event_id, trc_code, character_idx, source_file, source_offset,
             CAST(event_time_utc AS datetime2(3)) AS event_time_utc
      FROM dbo.wld_audit_event
      WHERE trc_code IN (${codes}) AND correlation_id IS NULL
    `);
    const rows = rs.recordset.map((r) => ({
      audit_event_id: r.audit_event_id, trc_code: r.trc_code, character_idx: r.character_idx,
      source_file: r.source_file, source_offset: Number(r.source_offset), t: new Date(r.event_time_utc).getTime(),
    }));
    if (rows.length === 0) { console.log('Nada a enriquecer (correlation_id ja preenchido).'); return; }

    // agrupar por personagem, ordenar por (file, offset)
    const byChar = new Map();
    for (const r of rows) {
      if (!byChar.has(r.character_idx)) byChar.set(r.character_idx, []);
      byChar.get(r.character_idx).push(r);
    }
    const corr = new Map();
    for (const evs of byChar.values()) {
      evs.sort((a, b) => a.source_file < b.source_file ? -1 : a.source_file > b.source_file ? 1 : a.source_offset - b.source_offset);
      for (const [id, uuid] of assignCorrelation(evs)) corr.set(id, uuid);
    }

    const uniqTx = new Set(corr.values());
    const flowDist = {};
    for (const r of rows) flowDist[FLOW_TYPE[r.trc_code]] = (flowDist[FLOW_TYPE[r.trc_code]] || 0) + 1;

    console.log(`Eventos a enriquecer: ${rows.length}`);
    console.log(`Transacoes (correlation_id) geradas: ${uniqTx.size}`);
    console.log('flow_type:', JSON.stringify(flowDist));

    // amostra: transacoes com >1 evento
    const txGroups = new Map();
    for (const r of rows) { const c = corr.get(r.audit_event_id); if (!txGroups.has(c)) txGroups.set(c, []); txGroups.get(c).push(r); }
    const allMulti = [...txGroups.entries()].filter(([, e]) => e.length > 1);
    console.log(`\nAmostra de transacoes multi-evento (${allMulti.length} no total), ate 2 por flow_type:`);
    const perFlow = {};
    for (const [cid, evs] of allMulti) {
      evs.sort((a, b) => a.source_offset - b.source_offset);
      const fl = FLOW_TYPE[evs[0].trc_code];
      perFlow[fl] = (perFlow[fl] || 0) + 1;
      if (perFlow[fl] <= 2) {
        console.log(`  tx ${cid.slice(0, 8)} char=${evs[0].character_idx} flow=${fl}: [${evs.map(e => e.trc_code).join(', ')}]`);
      }
    }
    // singletons por flow (transacoes de 1 evento) — quantas, por flow
    const singles = {};
    for (const evs of txGroups.values()) if (evs.length === 1) singles[FLOW_TYPE[evs[0].trc_code]] = (singles[FLOW_TYPE[evs[0].trc_code]] || 0) + 1;
    console.log('Transacoes MULTI-evento por flow:', JSON.stringify(perFlow));
    console.log('Transacoes de 1 evento (possiveis orfaos) por flow:', JSON.stringify(singles));
    const orphanTrc = {};
    for (const evs of txGroups.values()) if (evs.length === 1) orphanTrc[evs[0].trc_code] = (orphanTrc[evs[0].trc_code]||0)+1;
    console.log('Orfaos por TRC code:', JSON.stringify(orphanTrc));
    // distribuicao do tamanho das transacoes divine (validar pareamento 51237+51238)
    const divSizes = {};
    for (const evs of txGroups.values()) { if (FLOW_TYPE[evs[0].trc_code] === 'divine_upgrade') { const k = evs.map(e=>e.trc_code).sort().join('+'); divSizes[k] = (divSizes[k]||0)+1; } }
    console.log('Divine — composicao das transacoes:', JSON.stringify(divSizes));

    if (!apply) { console.log('\n[DRY-RUN] Nada gravado. Use --apply para gravar.'); return; }

    // APPLY: UPDATE em lotes via VALUES-join (sem temp table/bulk), idempotente, em transacao.
    // Valores sao seguros: id numerico, cid = UUID gerado, ft = enum fixo de FLOW_TYPE.
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      let updated = 0;
      const CHUNK = 500;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const values = rows.slice(i, i + CHUNK)
          .map((r) => `(${Number(r.audit_event_id)}, CAST('${corr.get(r.audit_event_id)}' AS uniqueidentifier), N'${FLOW_TYPE[r.trc_code]}')`)
          .join(',');
        const res = await new sql.Request(tx).query(`
          UPDATE e SET e.correlation_id = v.cid, e.flow_type = v.ft
          FROM dbo.wld_audit_event e
          JOIN (VALUES ${values}) AS v(aid, cid, ft) ON v.aid = e.audit_event_id
          WHERE e.correlation_id IS NULL;`);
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
