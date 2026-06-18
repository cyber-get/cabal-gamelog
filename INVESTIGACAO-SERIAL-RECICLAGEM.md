# Investigacao: Reciclagem de Item Serial no Cabal EP35

**Data da investigacao**: 2026-04-14
**Servidor**: WILDS2 / Server01
**Base de dados**: wilds_audit_server01 (77k+ eventos, fev-abr 2026)
**Responsavel**: Equipe de auditoria via TRC Importer

---

## Resumo executivo

O servidor Cabal EP35 **recicla item_serial** — quando um item e destruido, o mesmo
serial pode ser atribuido a um item completamente diferente no futuro. Isso causa
**falsos positivos** na deteccao de multi-dono: o sistema identifica 3 donos para
um serial, mas na verdade sao 3 itens distintos (item_idx diferente) que receberam
o mesmo serial em momentos diferentes.

**Impacto**: sem considerar a reciclagem, a deteccao de trades/dupes/exploits
gera resultados incorretos. A equipe de backend precisa mapear com exatidao quais
TRC codes causam a liberacao do serial para que o sistema de auditoria possa
distinguir reciclagem legitima de transferencia real de item.

---

## Dados coletados

### Escala do problema

- **414 serials reciclados** detectados na base de 77k eventos
- Serials reciclados representam itens que apareceram com **2 ou mais item_idx diferentes**
- O serial `0` (nulo/default) e o mais reciclado: 31 item_idx distintos
- Serials reais com ate **8 item_idx diferentes** (ex: serial 1103806595084)

### TRC codes observados ANTES da reciclagem

Analise empirica: para cada serial reciclado, identificamos o **ultimo TRC code**
registrado antes do serial aparecer com um item_idx diferente.

| TRC | Nome | Descricao | Vezes observado | % do total |
|-----|------|-----------|-----------------|------------|
| **5103** | ITEM_USE | Jogador usou/consumiu um item | 376 | **67.6%** |
| **5189** | ITEM_BOSS_DROP | Item dropado por boss/mob | 49 | 8.8% |
| **51249** | ITEM_COLLECTION_ADD | Item registrado na colecao | 33 | 5.9% |
| **5149** | ITEM_NPC_TRADE | Compra/venda de item em NPC | 30 | 5.4% |
| **5108** | ITEM_SELL_NPC | Jogador vendeu item para NPC | 27 | 4.9% |
| **5102** | ITEM_LOOT | Jogador coletou item do chao | 21 | 3.8% |
| **5194** | CASH_ITEM_USE | Item Cash usado | 15 | 2.7% |
| **51020** | MAIL_RECEIVE_ITEM | Jogador retirou item do correio | 2 | 0.4% |
| **51284** | ITEM_MERGE | Jogador combinou itens | 1 | 0.2% |
| **5101** | ITEM_DROP_GROUND | Item dropado no chao | 1 | 0.2% |

**Total de transicoes analisadas**: 556

### Interpretacao dos resultados

#### CONFIRMADOS como destruicao de item (serial liberado):
- **5103 (ITEM_USE)** — 67.6% dos casos. Consumivel usado (pocao, scroll). Quando stack=0, item destruido.
- **5108 (ITEM_SELL_NPC)** — 4.9%. Item vendido para NPC, removido do inventario.
- **51249 (ITEM_COLLECTION_ADD)** — 5.9%. Item consumido ao registrar na colecao.
- **5194 (CASH_ITEM_USE)** — 2.7%. Item premium consumido.
- **51284 (ITEM_MERGE)** — 0.2%. Itens fonte consumidos no merge.

#### AMBIGUOS (pode ou nao destruir o item):
- **5189 (ITEM_BOSS_DROP)** — 8.8%. Drop de boss aparece antes de reciclagem, mas drop **cria** item, nao destroi. Possivel que o serial seja atribuido no momento do drop e reutilizado rapidamente se o item nao for lootado (despawn).
- **5149 (ITEM_NPC_TRADE)** — 5.4%. Interacao com NPC (compra/venda). Pode ser compra (cria item) ou venda (destroi item). O TRC nao diferencia.
- **5102 (ITEM_LOOT)** — 3.8%. Loot do chao. Loot **cria** no inventario, nao destroi. Pode indicar que o serial e atribuido no momento do loot e o item anterior com mesmo serial ja havia sido destruido em evento nao logado.

#### INESPERADOS:
- **51020 (MAIL_RECEIVE_ITEM)** — 0.4%. Receber item do correio deveria criar, nao destruir. Pode indicar que o item original (no correio) e destruido e um novo e criado no inventario com mesmo/novo serial.
- **5101 (ITEM_DROP_GROUND)** — 0.2%. Dropar no chao nao destroi imediatamente, mas se ninguem lootar, o item faz despawn e o serial e liberado.

---

## Exemplos concretos

### Exemplo 1: Serial 1103806595148 (3 item_idx)

```
21/02/2026 23:00 | TRC 51249 | item_idx=1216 | user=1047 | Registrou na colecao
                 → item_idx 1216 CONSUMIDO, serial liberado
22/03/2026 15:56 | TRC 5189  | item_idx=100  | user=1050 | Drop de boss (NOVO item)
                 → novo item com item_idx=100 recebeu o mesmo serial
30/03/2026 22:21 | TRC 5108  | item_idx=33554571 | user=32 | Vendeu para NPC
                 → item_idx 33554571 (outro item, mesmo serial reciclado)
```

**Conclusao**: 3 itens fisicamente diferentes. Nao houve transferencia de propriedade.

### Exemplo 2: Serial 0 (31 item_idx)

O serial `0` e especial — parece ser o valor default/nulo que o servidor atribui
a itens temporarios ou consumiveis. 31 item_idx diferentes com serial=0, todos
do mesmo usuario (1050), todos via TRC 5103 (uso de consumivel) em sequencia rapida.

**Conclusao**: serial `0` deve ser ignorado na analise de multi-dono.

### Exemplo 3: Serial 1103806595084 (8 item_idx)

```
22/03 18:35 | TRC 5189 | item_idx=33554810 | user=1050 | Boss drop
22/03 18:36 | TRC 5189 | item_idx=33555780 | user=1050 | Boss drop
22/03 18:45 | TRC 5189 | item_idx=189     | user=1050 | Boss drop
22/03 19:11 | TRC 5189 | item_idx=33555775 | user=1050 | Boss drop
11/04 01:21 | TRC 5189 | item_idx=1642    | user=1050 | Boss drop
11/04 01:21 | TRC 5102 | item_idx=1642    | user=1050 | Loot
11/04 01:34 | TRC 5189 | item_idx=1648    | user=1050 | Boss drop
11/04 01:34 | TRC 5102 | item_idx=1648    | user=1050 | Loot
```

**Observacao**: 4 drops em sequencia rapida (18:35-19:11) com item_idx diferentes
mas mesmo serial. O serial parece ser reutilizado instantaneamente quando o drop
anterior faz despawn (nao foi lootado).

---

## Questoes para a equipe de backend

### Prioridade ALTA
1. **Quais funcoes do servidor Cabal liberam o serial de um item?**
   Precisamos confirmar se a reciclagem acontece em:
   - `OnCSCItemUsing00` (TRC 5103) quando stack chega a 0
   - `OnCSCItemSelling` (TRC 5108) ao vender para NPC
   - `OnItemDelete` (TRC 5180) ao deletar item
   - `OnCSCItemCollectionItemRegister` (TRC 51249) ao registrar na colecao
   - Despawn de item no chao (sem TRC? ou gera TRC 5180?)
   - Upgrade/enchant que falha e destroi o item (TRC 5142/5144)

2. **O serial `0` tem significado especial?**
   Nos dados, serial=0 aparece em 31 item_idx diferentes. E um valor default para
   itens temporarios/consumiveis que nao precisam de tracking?

3. **O drop de boss (TRC 5189) gera serial antes do loot?**
   Nos dados, vemos TRC 5189 seguido de TRC 5102 (loot) com mesmo serial/item_idx.
   Mas tambem vemos TRC 5189 SEM loot subsequente — o serial e atribuido no drop
   e liberado no despawn?

4. **Existe algum evento de destruicao que NAO gera TRC?**
   Ex: despawn de item no chao, expiracao de item temporario, crash do servidor.

### Prioridade MEDIA
5. **O TRC 5149 (NPC trade) diferencia compra vs venda?**
   Nos dados, 5149 aparece tanto criando item (compra) quanto antes de reciclagem
   (possivelmente venda). O payload tem algum campo que indica a direcao?

6. **A reciclagem de serial e sequencial ou aleatoria?**
   O servidor reutiliza o proximo serial disponivel (FIFO) ou e aleatorio?

7. **Em trades entre jogadores (TRC 4097-4109), o serial muda?**
   Quando um item e trocado entre dois jogadores, o serial permanece o mesmo ou
   um novo serial e atribuido?

---

## Impacto no sistema de auditoria

### Hoje (sem correcao):
- A pagina "Donos de Item" mostra falsos positivos onde serial reciclado e
  confundido com transferencia de propriedade
- A deteccao de dupes pode gerar alarmes falsos

### Com correcao (acao futura):
1. Agrupar eventos por `item_serial + item_idx` ao inves de so `item_serial`
   **(JA IMPLEMENTADO no painel)**
2. Ignorar serial=0 na analise de multi-dono
3. Quando a equipe de backend confirmar os TRC de destruicao, podemos marcar
   automaticamente o momento da reciclagem na timeline
4. Distinguir visualmente no painel: "item transferido" vs "serial reciclado"

---

## Arquivos relevantes

- Parser: `/home/cabal_gamelog/scripts/import-trc-to-audit-db.js`
- Banco: `wilds_audit_server01` em `127.0.0.1:1433`
- Tabela principal: `dbo.wld_audit_event`
- Catalogo TRC: `dbo.wld_audit_event_catalog`
- Painel web: `/home/audit-panel` (porta 8005)
- Pagina de donos: `http://172.16.3.1:8005/security/item-owners`

---

## Query para reproduzir a analise

```sql
-- Serials reciclados (item_idx diferente para mesmo serial)
SELECT item_serial, COUNT(DISTINCT item_idx) as itens_diferentes
FROM dbo.wld_audit_event
WHERE item_serial IS NOT NULL AND item_idx IS NOT NULL AND item_serial > 0
GROUP BY item_serial
HAVING COUNT(DISTINCT item_idx) > 1
ORDER BY itens_diferentes DESC;

-- Ultimo TRC antes da reciclagem
WITH SerialUsage AS (
  SELECT item_serial, item_idx, user_num, trc_code, event_time_utc,
    LAG(item_idx) OVER (PARTITION BY item_serial ORDER BY event_time_utc) as prev_item_idx,
    LAG(trc_code) OVER (PARTITION BY item_serial ORDER BY event_time_utc) as prev_trc
  FROM dbo.wld_audit_event
  WHERE item_serial IS NOT NULL AND item_idx IS NOT NULL
)
SELECT prev_trc, c.event_name, COUNT(*) as vezes
FROM SerialUsage s
LEFT JOIN dbo.wld_audit_event_catalog c ON s.prev_trc = c.trc_code
WHERE s.prev_item_idx IS NOT NULL AND s.item_idx != s.prev_item_idx
GROUP BY prev_trc, c.event_name
ORDER BY vezes DESC;
```
