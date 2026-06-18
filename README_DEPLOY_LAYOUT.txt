Linux simulation layout for deployment:
/home/cabal_gamelog/
  package.json
  /scripts
    import-trc-to-audit-db.js
    trc-import-linux.sh
    trc-import.env.example
    trc-import.env.linux
    trc-import.service
    trc-import.timer
  /config
    trc-import.config.json

Suggested Linux steps:
1) cp scripts/trc-import.env.linux scripts/trc-import.env
2) chmod +x scripts/trc-import-linux.sh scripts/import-trc-to-audit-db.js
3) npm install mssql
4) ./scripts/trc-import-linux.sh
