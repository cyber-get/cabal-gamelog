/**
 * Analise pontual (read-only): decodificar o campo de desfecho do TRC 5141.
 * Hipotese: item_option aumenta = sucesso. Queremos achar qual campo do
 * payload (p[34..40]) prediz isso.
 */
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

function loadEnv(p) {
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"#]*)"?/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
loadEnv(path.resolve(__dirname, 'trc-import.env'));
const u = process.env.AUDIT_DATABASE_URL.match(/^sqlserver:\/\/([^:;]+):(\d+);database=([^;]+);user=([^;]+);password=([^;]+)/i);
const cfg = { server: u[1], port: +u[2], database: u[3], user: u[4], password: u[5], options: { encrypt: true, trustServerCertificate: true } };

(async () => {
  const pool = await new sql.ConnectionPool(cfg).connect();
  const rs = await pool.request().query(`
    SELECT character_idx, item_serial, source_file, source_offset, item_option, raw_payload
    FROM dbo.wld_audit_event
    WHERE trc_code = 5141
  `);
  await pool.close();

  // group by (char, serial), order by (file, offset)
  const groups = new Map();
  for (const r of rs.recordset) {
    const k = `${r.character_idx}|${r.item_serial}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }

  // Para cada evento, derivar campos p[34..40] e marcar sucesso = option subiu vs anterior do mesmo item
  const stats = {}; // chave: `${pIndex}=${value}` -> {succ, fail}
  const fieldsToTest = [34, 35, 36, 37, 39, 40, 41];
  let succN = 0, failN = 0;
  const sample = [];

  for (const [k, evs] of groups) {
    evs.sort((a, b) => a.source_file < b.source_file ? -1 : a.source_file > b.source_file ? 1 :
      Number(a.source_offset) - Number(b.source_offset));
    let prevOpt = null;
    for (const e of evs) {
      const p = String(e.raw_payload).split('|');
      const opt = Number(e.item_option);
      const success = prevOpt !== null && opt > prevOpt ? 1 : (prevOpt !== null ? 0 : null);
      if (success !== null) {
        if (success) succN++; else failN++;
        for (const idx of fieldsToTest) {
          const v = (p[idx] === undefined || p[idx] === '\\N') ? 'NULL' : p[idx];
          const key = `p[${idx}]=${v}`;
          stats[key] = stats[key] || { succ: 0, fail: 0 };
          if (success) stats[key].succ++; else stats[key].fail++;
        }
        if (sample.length < 12) sample.push({ success, p35: p[35], p36: p[36], p38: p[38], p39: p[39], opt });
      }
      prevOpt = opt;
    }
  }

  // tracking de maturidade: registra a evolucao da contagem de sucessos
  const trackLine = `${new Date().toISOString()} | sucesso=${succN} | falha=${failN} | total_5141=${rs.recordset.length} | meta_flag_direto=50`;
  fs.appendFileSync(path.resolve(__dirname, '..', 'logs', 'upgrade-outcome-tracking.log'), trackLine + '\n');

  console.log(`Transicoes analisadas: sucesso=${succN} falha=${failN}`);
  console.log(`[tracking] ${trackLine}`);

  // Flag de alerta: criado quando ha amostras suficientes; auto-removido se cair abaixo.
  const flagPath = path.resolve(__dirname, '..', 'SUCESSOS-SUFICIENTES.flag');
  if (succN >= 50) {
    fs.writeFileSync(flagPath,
      `Atingida a meta de sucessos para isolar o flag de desfecho direto no payload.\n` +
      `sucesso=${succN} (meta=50) em ${new Date().toISOString()}\n` +
      `Proximo passo: reanalisar os campos do payload (scripts/analyze-upgrade-outcome.js)\n` +
      `para isolar o campo de sucesso/falha com confianca estatistica.\n`);
    console.log(`>> META ATINGIDA: ${succN}/50 sucessos. Flag criado em ${flagPath}\n`);
  } else {
    if (fs.existsSync(flagPath)) fs.unlinkSync(flagPath);
    console.log(`>> Amostras insuficientes (${succN}/50) para flag direto. Seguir coletando.\n`);
  }
  console.log('Amostra (success | p35 | p36 | p38 | p39 | option):');
  for (const s of sample) console.log(`  ${s.success} | ${s.p35} | ${s.p36} | ${s.p38} | ${s.p39} | ${s.opt}`);

  // mostrar campos cujo valor separa bem sucesso de falha
  console.log('\nValores de campo mais discriminantes (succ vs fail):');
  const rows = Object.entries(stats)
    .filter(([, v]) => v.succ + v.fail >= 5)
    .map(([k, v]) => ({ k, succ: v.succ, fail: v.fail, total: v.succ + v.fail, purity: Math.max(v.succ, v.fail) / (v.succ + v.fail) }))
    .sort((a, b) => b.purity - a.purity || b.total - a.total)
    .slice(0, 20);
  for (const r of rows) console.log(`  ${r.k.padEnd(14)} succ=${String(r.succ).padStart(4)} fail=${String(r.fail).padStart(4)} pureza=${(r.purity * 100).toFixed(0)}%`);
})().catch(e => { console.error('Falha:', e.message || e); process.exit(1); });
