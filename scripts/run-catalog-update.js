/**
 * Runner pontual: aplica um arquivo .sql no banco de auditoria usando a
 * mesma connection string do importador (AUDIT_DATABASE_URL).
 * Uso: node scripts/run-catalog-update.js scripts/update-catalog-v3-upgrade-fix.sql
 */
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"#]*)"?/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

function parseSqlServerUrl(url) {
  const m = String(url).match(
    /^sqlserver:\/\/([^:;]+):(\d+);database=([^;]+);user=([^;]+);password=([^;]+)(;.*)?$/i
  );
  if (!m) return null;
  const [, server, port, database, user, password] = m;
  return {
    server, port: Number.parseInt(port, 10), database, user, password,
    options: { encrypt: true, trustServerCertificate: true, enableArithAbort: true },
  };
}

async function main() {
  loadEnv(path.resolve(__dirname, 'trc-import.env'));
  const sqlFile = process.argv[2];
  if (!sqlFile) { console.error('Informe o arquivo .sql'); process.exit(1); }
  const connStr = process.env.AUDIT_DATABASE_URL || process.env.DATABASE_URL;
  const cfg = parseSqlServerUrl(connStr);
  if (!cfg) { console.error('Connection string inválida'); process.exit(1); }

  const batch = fs.readFileSync(path.resolve(sqlFile), 'utf8');
  const pool = await new sql.ConnectionPool(cfg).connect();
  try {
    const result = await pool.request().query(batch);
    const sets = result.recordsets || [];
    const verify = sets[sets.length - 1] || [];
    console.log(`Linhas afetadas: ${JSON.stringify(result.rowsAffected)}`);
    console.log('Verificação pós-update:');
    console.table(verify);
  } finally {
    await pool.close();
  }
}
main().catch((e) => { console.error('Falha:', e.message || e); process.exit(1); });
