# Design — Enriquecimento de Upgrade (correlation_id + flow_type + desfecho)

Data: 2026-06-04
Status: DESENHO (não implementado). Base: investigação A+B+desfecho de 2026-06-04.

## Decisão de arquitetura

O enriquecimento roda como **passo separado de pós-processamento** sobre
`dbo.wld_audit_event` — NÃO dentro do parser de linha do importador.

Motivo: o importador é incremental (checkpoint por offset, lote a lote). Calcular
"delta de option vs evento anterior do mesmo item" e agrupar transações exige olhar
histórico que cruza lotes/arquivos. Embutir isso no parser quebraria a simplicidade e
a idempotência. Um passo de enriquecimento separado é:
- idempotente e re-executável,
- testável isolado,
- não trava a ingestão.

Implementação sugerida: um job (`enrich-upgrade.js`) ou procedure SQL que processa
eventos com `correlation_id IS NULL` em janelas, e popula as colunas já existentes:
`correlation_id`, `flow_type`, `action_taken`, `reason_code`.

## 1. flow_type (trivial, dados maduros)

Mapa TRC -> flow_type:

| flow_type            | TRC codes |
|----------------------|-----------|
| core_enchant         | 5141, 5142, 51177 |
| slot_enchant         | 5143, 5144 |
| chaos_upgrade        | 51158, 51159, 51160, 51214 |
| divine_upgrade       | 51237, 51238, 51239, 51215 |
| limitcore_enchant    | 51144, 51145, 51148, 51179 |
| chaos_seal           | 51228, 51229, 51230 |
| divine_seal          | 51206, 51207, 51208 |

## 2. correlation_id (dados maduros)

Uma "transação de upgrade" = 1 evento primário (tentativa/resultado no item-alvo)
+ os marcadores de consumo de material que o cercam, para o MESMO personagem,
contíguos em `(source_file, source_offset)`.

Eventos primários (âncora): 5141, 5143, 51158/51159/51160, 51237/51238/51239,
51144/51148, seals.
Eventos satélite (consumo): 5142, 5144, 51214, 51215, 51179, 51145.

Regra de agrupamento:
1. Particionar por `character_idx`, ordenar por `(source_file, source_offset)`.
2. Varrer em ordem; cada evento primário abre uma nova transação (novo UUID).
3. Eventos satélite herdam o `correlation_id` da transação primária aberta mais
   recente DESDE QUE dentro de uma janela curta (ex: mesmo `event_time_utc` +/- 2s
   e sem outro primário no meio). Satélite órfão (sem primário recente) = transação
   própria marcada `flow_type` pelo seu code.

NOTA: o satélite 5142 carrega `item_serial` do CORE consumido, não do item-alvo —
por isso a correlação é por proximidade char+offset, não por serial.

## 3. Desfecho: action_taken + reason_code (via delta de option)

NÃO existe flag de sucesso confiável no payload (provado: ~5 sucessos em toda a base,
campos candidatos sao contadores de taxa/bônus). O desfecho é derivado por
**diferença de estado** do `item_option` do item-alvo:

Para cada evento primário com `item_serial = S`, comparar `item_option` com o do
evento primário anterior do mesmo `S` (ordem cronológica):

| Condição                                   | action_taken         | reason_code |
|--------------------------------------------|----------------------|-------------|
| option aumentou                            | `upgrade_success`    | delta (novo - antigo) |
| option igual                               | `upgrade_no_change`  | 0 |
| option diminuiu                            | `upgrade_downgrade`  | delta (negativo) |
| serial some dos logs apos ramo destrutivo  | `item_destroyed`     | NULL |
|   (51160 chaos / 51239 divine presente)    |                      |     |

### Casos de borda a tratar
- **Fronteira de arquivo**: o "evento anterior do mesmo item" pode estar em outro
  GameLog diário. Ordenar por `(event_time_utc, source_file, source_offset)` resolve
  na maioria; itens que entram/saem de log entre arquivos precisam de janela maior.
- **Primeiro evento do item**: sem anterior -> `action_taken=NULL` (indeterminado).
- **option como bitfield**: confirmar que "aumentou" = grau subiu (validado nos 5
  itens que mudaram: ex 536871057 -> 536871068). Em grau alto, falha pode reduzir
  option (downgrade) — por isso o caso `upgrade_downgrade` existe.

## Ordem de implementação recomendada
1. flow_type (baixo risco, 100% maduro).
2. correlation_id (maduro; validar a janela de proximidade num lote real).
3. action_taken/reason_code por delta (maduro p/ success/no_change; destroyed/downgrade
   precisa de mais amostras — ver scripts/analyze-upgrade-outcome.js e o tracking de
   coleta).

## Pendência de dados (fase 2 paralela)
Para obter um flag de desfecho DIRETO no payload (sem depender de comparar com o
evento anterior), faltam amostras de sucesso. Coleta e automatica (importador rodando).
Reanalisar periodicamente com analyze-upgrade-outcome.js ate ter sucessos suficientes
(meta: >= 50) para isolar o campo com confianca estatistica.
