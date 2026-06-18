# Checklist de Validacao do Sistema de Audit Logs

Servidor: **Server01** | Episodio: **EP35** | Banco: `wilds_audit_server01`
Parser: `trc_importer v3.1.0` | Catalogo: **104 TRC codes** | Cron: **5 min**

---

## 1. Infraestrutura

- [ ] **Cron rodando** — Verificar se o cron esta ativo:
  ```bash
  crontab -l
  ```
  Esperado: `*/5 * * * * /home/cabal_gamelog/scripts/trc-import-linux.sh ...`

- [ ] **Log do cron sem erros** — Verificar ultimas execucoes:
  ```bash
  tail -50 /home/cabal_gamelog/logs/trc-import-cron.log
  ```
  Esperado: "TRC import finished successfully" a cada 5 min

- [ ] **Banco acessivel** — Confirmar conexao:
  ```bash
  source scripts/trc-import.env
  node -e "const sql=require('mssql'); new sql.ConnectionPool({server:'127.0.0.1',port:1433,database:'wilds_audit_server01',user:'sa',password:'sVj9FGCe6sD2cZrFV2P',options:{encrypt:true,trustServerCertificate:true}}).connect().then(()=>console.log('OK')).catch(e=>console.error(e))"
  ```

- [ ] **Catalogo ativo** — Confirmar 104 TRC codes:
  ```sql
  SELECT COUNT(*) FROM dbo.wld_audit_event_catalog WHERE is_active = 1;
  -- Esperado: 104
  ```

---

## 2. Geracao de eventos no jogo

Para cada acao abaixo, execute no jogo e depois confirme no banco.
Use um personagem de teste. Anote o `user_num` e `character_idx` do personagem.

### Descobrir seu user_num / character_idx

Faca login no jogo e aguarde 5 min (proximo ciclo do cron), depois:
```sql
SELECT TOP 5 user_num, character_idx, ip_address, event_time_utc, trc_code
FROM dbo.wld_audit_event
WHERE trc_code IN (1001, 1002, 9105)
ORDER BY event_time_utc DESC;
```
Anote: `user_num = ______` | `character_idx = ______`

---

### 2.1 SESSION / LOGIN

- [ ] **Login** — Conecte ao jogo com o personagem de teste
  ```sql
  SELECT event_time_utc, trc_code, user_num, character_idx, ip_address, server_id, channel_id
  FROM dbo.wld_audit_event
  WHERE trc_code IN (1001, 1002) AND user_num = @seu_user_num
  ORDER BY event_time_utc DESC;
  ```
  Esperado: IP do jogador preenchido, server_id e channel_id corretos

- [ ] **Selecao de personagem** — Troque de personagem na tela de selecao
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 1008 AND user_num = @seu_user_num
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Entrada no mundo** — Entre no jogo com o personagem
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 1016 AND user_num = @seu_user_num
  ORDER BY event_time_utc DESC;
  ```

### 2.2 ITEM

- [ ] **Usar item** — Use uma pocao ou consumivel
  ```sql
  SELECT event_time_utc, trc_code, item_idx, item_serial, item_option, raw_payload
  FROM dbo.wld_audit_event
  WHERE trc_code = 5103 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```
  Esperado: item_idx e item_serial preenchidos

- [ ] **Equipar item** — Equipe uma arma ou armadura
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5103, 5149) AND character_idx = @seu_char_idx
    AND event_time_utc > DATEADD(MINUTE, -10, GETUTCDATE())
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Comprar de NPC** — Compre um item de um NPC
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 5149 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Vender para NPC** — Venda um item para um NPC
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 5108 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Drop de mob** — Mate um mob e veja se o drop aparece
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5101, 5189, 5191) AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Loot do chao** — Pegue um item do chao
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 5102 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Destruir item** — Quebre um item (disintegrate)
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5163, 5164) AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Deletar item** — Jogue um item fora (delete)
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 5180 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

### 2.3 TRADE (requer 2 jogadores)

- [ ] **Abrir trade** — Inicie um trade com outro jogador
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (4097, 4098, 4099, 4100, 4101)
    AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Adicionar item ao trade** — Coloque um item na janela de trade
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 51108 AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Adicionar ALZ ao trade** — Coloque dinheiro no trade
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 4109 AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Confirmar trade** — Complete o trade
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (4102, 4103, 4104)
    AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Cancelar trade** — Cancele um trade em andamento
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 4104 AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```

### 2.4 PVP (requer 2 jogadores em area PvP)

- [ ] **Matar outro jogador** — Mate o jogador de teste em area PvP
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (6101, 6114, 10014, 10015)
    AND user_num IN (@user1, @user2)
  ORDER BY event_time_utc DESC;
  ```
  Esperado: 10014 = atacante, 10015 = vitima

### 2.5 MAIL

- [ ] **Enviar mail com item** — Envie um item por correio para outro personagem
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5361, 51019) AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Receber item do mail** — Retire o item recebido
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 51020 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Enviar/receber ALZ no mail**
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 2120 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

### 2.6 SHOP (Personal Shop / Agent Shop)

- [ ] **Abrir personal shop** — Monte uma loja pessoal
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code = 51036 AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

- [ ] **Comprar de personal shop** — Compre de outro jogador
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5115, 5116) AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

### 2.7 DUNGEON

- [ ] **Completar dungeon** — Finalize uma dungeon instanciada
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (6163, 10988, 10989, 12773, 12779)
    AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

### 2.8 UPGRADE / CRAFT

- [ ] **Encantar item** — Use um core em uma arma/armadura
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (5141, 5142, 5143, 5144)
    AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

### 2.9 WARP

- [ ] **Teleportar** — Use warp ou portal
  ```sql
  SELECT * FROM dbo.wld_audit_event
  WHERE trc_code IN (6131, 6132, 6133)
    AND character_idx = @seu_char_idx
  ORDER BY event_time_utc DESC;
  ```

---

## 3. Validacao de campos estruturados

Apos gerar eventos, verificar que os campos estao preenchidos corretamente:

- [ ] **user_num nao e NULL** para eventos de gameplay
  ```sql
  SELECT trc_code, COUNT(*) as total,
    SUM(CASE WHEN user_num IS NULL THEN 1 ELSE 0 END) as null_user
  FROM dbo.wld_audit_event
  WHERE trc_code NOT IN (501, 502)
  GROUP BY trc_code
  ORDER BY null_user DESC;
  ```

- [ ] **item_idx preenchido** para eventos de ITEM
  ```sql
  SELECT trc_code, COUNT(*) as total,
    SUM(CASE WHEN item_idx IS NULL THEN 1 ELSE 0 END) as null_item
  FROM dbo.wld_audit_event
  WHERE trc_code IN (5101, 5102, 5103, 5108, 5149, 5163, 5164, 5180, 51249, 51284)
  GROUP BY trc_code;
  ```

- [ ] **server_id e channel_id preenchidos** para WorldSvr
  ```sql
  SELECT server_id, channel_id, world_id, COUNT(*) as cnt
  FROM dbo.wld_audit_event
  GROUP BY server_id, channel_id, world_id
  ORDER BY server_id, channel_id;
  ```

- [ ] **ip_address preenchido** para eventos de login
  ```sql
  SELECT trc_code, ip_address, COUNT(*) as cnt
  FROM dbo.wld_audit_event
  WHERE trc_code IN (1001, 1002, 9105)
  GROUP BY trc_code, ip_address;
  ```

---

## 4. Idempotencia e checkpoint

- [ ] **Re-executar import nao duplica** — Rode o import manualmente:
  ```bash
  source scripts/trc-import.env
  export AUDIT_DATABASE_URL
  node scripts/import-trc-to-audit-db.js --dir /tmp/cabal_reimport --server-name Server01 --apply --config config/trc-import.config.json
  ```
  Esperado: `Inseridas: 0` (tudo ja foi importado via checkpoint)

- [ ] **Checkpoint salvo** — Confirmar checkpoints:
  ```sql
  SELECT server_name, file_id, file_path, offset_bytes, file_size_bytes
  FROM dbo.wld_audit_ingestion_checkpoint
  ORDER BY file_path;
  ```

---

## 5. Consultas uteis para o dia-a-dia

### Ultimos eventos de um jogador
```sql
SELECT e.event_time_utc, c.event_name, c.domain, e.item_idx, e.item_serial, e.item_option, e.raw_payload
FROM dbo.wld_audit_event e
JOIN dbo.wld_audit_event_catalog c ON e.trc_code = c.trc_code
WHERE e.user_num = @user_num
ORDER BY e.event_time_utc DESC;
```

### Rastrear um item por serial
```sql
SELECT e.event_time_utc, c.event_name, c.domain, e.user_num, e.character_idx, e.item_option, e.alz_delta, e.raw_payload
FROM dbo.wld_audit_event e
JOIN dbo.wld_audit_event_catalog c ON e.trc_code = c.trc_code
WHERE e.item_serial = @item_serial
ORDER BY e.event_time_utc;
```

### Historico de trades entre dois jogadores
```sql
SELECT e.event_time_utc, c.event_name, e.user_num, e.item_idx, e.item_serial, e.item_option, e.raw_payload
FROM dbo.wld_audit_event e
JOIN dbo.wld_audit_event_catalog c ON e.trc_code = c.trc_code
WHERE c.domain = 'TRADE' AND e.user_num IN (@user1, @user2)
ORDER BY e.event_time_utc;
```

### Logins de um IP especifico
```sql
SELECT e.event_time_utc, e.user_num, e.character_idx, e.ip_address
FROM dbo.wld_audit_event e
WHERE e.ip_address = @ip AND e.trc_code IN (1001, 1002)
ORDER BY e.event_time_utc DESC;
```

### Todas as contas que usaram um mesmo IP (detectar multi-account)
```sql
SELECT e.ip_address, e.user_num, COUNT(*) as logins,
  MIN(e.event_time_utc) as primeiro_login, MAX(e.event_time_utc) as ultimo_login
FROM dbo.wld_audit_event e
WHERE e.ip_address = @ip AND e.trc_code IN (1001, 1002)
GROUP BY e.ip_address, e.user_num
ORDER BY logins DESC;
```

### Volume de eventos por hora (monitoramento)
```sql
SELECT
  CAST(event_time_utc AS DATE) AS dia,
  DATEPART(HOUR, event_time_utc) AS hora,
  COUNT(*) AS eventos
FROM dbo.wld_audit_event
GROUP BY CAST(event_time_utc AS DATE), DATEPART(HOUR, event_time_utc)
ORDER BY dia DESC, hora DESC;
```

---

## 6. Consultas com ALZ e Stack (campos extraidos do Bloco 2)

### Quanto ALZ um jogador ganhou vendendo itens para NPC
```sql
SELECT e.character_idx, COUNT(*) as vendas, SUM(e.alz_delta) as alz_total_vendas
FROM dbo.wld_audit_event e
WHERE e.trc_code = 5108 AND e.alz_delta IS NOT NULL
  AND e.user_num = @user_num
GROUP BY e.character_idx;
```

### Ranking de jogadores que mais venderam para NPC (por ALZ)
```sql
SELECT TOP 20 e.user_num, e.character_idx,
  COUNT(*) as total_vendas, SUM(e.alz_delta) as alz_total
FROM dbo.wld_audit_event e
WHERE e.trc_code = 5108 AND e.alz_delta IS NOT NULL
GROUP BY e.user_num, e.character_idx
ORDER BY alz_total DESC;
```

### Itens mais consumidos (por stack_count)
```sql
SELECT e.item_idx, COUNT(*) as vezes_usado, SUM(e.stack_count) as total_consumido
FROM dbo.wld_audit_event e
WHERE e.trc_code = 5103 AND e.stack_count IS NOT NULL
GROUP BY e.item_idx
ORDER BY total_consumido DESC;
```

### Consumo de itens de um jogador (pocoes, consumiveis)
```sql
SELECT e.event_time_utc, e.item_idx, e.item_serial, e.item_option, e.stack_count
FROM dbo.wld_audit_event e
WHERE e.trc_code = 5103 AND e.character_idx = @char_idx
ORDER BY e.event_time_utc DESC;
```

### Vendas suspeitas (alto volume de ALZ em pouco tempo)
```sql
SELECT e.user_num, e.character_idx,
  CAST(e.event_time_utc AS DATE) as dia,
  COUNT(*) as vendas, SUM(e.alz_delta) as alz_total
FROM dbo.wld_audit_event e
WHERE e.trc_code = 5108 AND e.alz_delta > 0
GROUP BY e.user_num, e.character_idx, CAST(e.event_time_utc AS DATE)
HAVING SUM(e.alz_delta) > 10000000
ORDER BY alz_total DESC;
```

### Ciclo de vida completo de um item (do drop ate o destino final)
```sql
SELECT e.event_time_utc, c.event_name, c.domain,
  e.user_num, e.character_idx, e.item_option,
  e.alz_delta, e.stack_count, e.ip_address
FROM dbo.wld_audit_event e
JOIN dbo.wld_audit_event_catalog c ON e.trc_code = c.trc_code
WHERE e.item_serial = @item_serial
ORDER BY e.event_time_utc;
-- Mostra: drop -> loot -> uso/venda/trade/mail/delete
```

---

## 7. Consultas de seguranca e investigacao

### Detectar jogadores que logam de muitos IPs diferentes (compartilhamento de conta)
```sql
SELECT e.user_num, COUNT(DISTINCT e.ip_address) as ips_distintos,
  STRING_AGG(DISTINCT e.ip_address, ', ') as ips
FROM dbo.wld_audit_event e
WHERE e.trc_code IN (1001, 1002) AND e.ip_address IS NOT NULL
GROUP BY e.user_num
HAVING COUNT(DISTINCT e.ip_address) > 3
ORDER BY ips_distintos DESC;
```

### Detectar IPs que acessam muitas contas (bot farm / multi-account)
```sql
SELECT e.ip_address, COUNT(DISTINCT e.user_num) as contas_distintas,
  STRING_AGG(CAST(e.user_num AS VARCHAR), ', ') as users
FROM dbo.wld_audit_event e
WHERE e.trc_code IN (1001, 1002) AND e.ip_address IS NOT NULL
GROUP BY e.ip_address
HAVING COUNT(DISTINCT e.user_num) > 2
ORDER BY contas_distintas DESC;
```

### Atividade de um jogador por hora (detectar bot / automacao)
```sql
SELECT CAST(e.event_time_utc AS DATE) as dia,
  DATEPART(HOUR, e.event_time_utc) as hora,
  COUNT(*) as acoes
FROM dbo.wld_audit_event e
WHERE e.user_num = @user_num
GROUP BY CAST(e.event_time_utc AS DATE), DATEPART(HOUR, e.event_time_utc)
ORDER BY dia, hora;
-- Bot: atividade constante 24h. Humano: picos e pausas.
```

### Itens raros que mudaram de dono (rastrear dupes/exploits)
```sql
SELECT e.item_serial, e.item_idx, e.item_option,
  COUNT(DISTINCT e.user_num) as donos_distintos,
  STRING_AGG(DISTINCT CAST(e.user_num AS VARCHAR), ' -> ') as cadeia_donos
FROM dbo.wld_audit_event e
WHERE e.trc_code IN (5102, 5103, 5108, 5131, 51020, 5115)
  AND e.item_serial IS NOT NULL
GROUP BY e.item_serial, e.item_idx, e.item_option
HAVING COUNT(DISTINCT e.user_num) > 1
ORDER BY donos_distintos DESC;
```

### Resumo diario por dominio (dashboard)
```sql
SELECT CAST(e.event_time_utc AS DATE) as dia, c.domain,
  COUNT(*) as eventos, COUNT(DISTINCT e.user_num) as jogadores_unicos
FROM dbo.wld_audit_event e
JOIN dbo.wld_audit_event_catalog c ON e.trc_code = c.trc_code
GROUP BY CAST(e.event_time_utc AS DATE), c.domain
ORDER BY dia DESC, eventos DESC;
```

---

## Referencia rapida de timestamps

| Campo | Significado | Uso |
|-------|-------------|-----|
| `event_time_utc` | Hora em que o evento aconteceu no jogo (do GameLog) | **Usar para pesquisas e investigacoes** |
| `ingested_at_utc` | Hora em que o registro foi gravado no banco (auto) | Debug do importer, SLA de ingestao |

O cron roda a cada **5 minutos**, entao o atraso maximo entre evento e ingestao e de ~5 min.

---

## Legenda de status

| Resultado | Significado |
|-----------|-------------|
| Evento apareceu no banco | TRC code funciona, campo parseado OK |
| Evento NAO apareceu | TRC code pode nao ser emitido nesta versao do servidor, ou a acao nao gerou log |
| Campo NULL inesperado | Parser precisa de ajuste para este TRC code |
| Evento duplicado | Falha no mecanismo de idempotencia |
