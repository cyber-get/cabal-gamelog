# Projeto Linux Sim (TRC Import)

## Para que este projeto serve

Este template simula um ambiente Linux para executar a importacao de logs `.trc` e `.GameLog` do Cabal para um banco SQL Server de auditoria.

Objetivo principal:
- ler logs de jogo;
- validar/parsear eventos TRC;
- evitar duplicacoes (idempotencia);
- salvar no banco de auditoria;
- permitir execucao manual e agendada (systemd timer).

## Rotacao/limpeza de .GameLog

O importador usa checkpoint por offset e nao limpa o arquivo por padrao.
Para arquivar/deletar arquivos totalmente processados (somente em `apply`), use:
- `archive_dir` / `--archive-dir` para mover para uma pasta de arquivo
- `delete_after_process` / `--delete-processed` para apagar (com cuidado)
- `min_age_minutes` / `--min-age-minutes` para evitar mexer em arquivo muito novo

Recomendacao: usar logrotate no servidor para evitar crescimento infinito.

## Log do ultimo insert

O importador pode gravar um log simples com o ultimo insert efetuado:
- `status_log_path` / `--status-log` / `STATUS_LOG`
- Default: `/home/cabal_gamelog/trc-import.last.log`
- Escreve apenas em modo `apply`

## Estrutura de pastas e arquivos

### `home/`
- Pasta raiz simulando o deploy no Linux.

### `home/cabal_gamelog/`
- Diretorio principal da aplicacao no servidor Linux (`/home/cabal_gamelog`).

#### `home/cabal_gamelog/package.json`
- Metadados e scripts npm do backend.
- Inclui o script `trc:import` para executar o importador TRC.

#### `home/cabal_gamelog/README_DEPLOY_LAYOUT.txt`
- Documento curto com layout esperado no Linux e passos basicos de setup/deploy.

### `home/cabal_gamelog/config/`
- Pasta de configuracoes do importador.

#### `home/cabal_gamelog/config/trc-import.config.json`
- Configuracao padrao do importador (diretorio de logs, server_name, episode_tag, modo dry-run/apply, etc.).

### `home/cabal_gamelog/scripts/`
- Scripts de execucao, ambiente e agendamento da importacao.

#### `home/cabal_gamelog/scripts/import-trc-to-audit-db.js`
- Script Node.js principal da importacao.
- Le arquivos `.trc`/`.GameLog`, parseia eventos, controla checkpoint por offset e grava no banco com idempotencia.

#### `home/cabal_gamelog/scripts/trc-import-linux.sh`
- Runner Linux em bash.
- Carrega `.env`, monta os parametros e executa o importador com `flock` para evitar execucao concorrente.

#### `home/cabal_gamelog/scripts/trc-import.env.example`
- Modelo de variaveis de ambiente para configurar conexao e opcoes de execucao.

#### `home/cabal_gamelog/scripts/trc-import.env.linux`
- Exemplo pronto para Linux com valores preenchidos.
- Usado como base para gerar `trc-import.env`.

#### `home/cabal_gamelog/scripts/trc-import.service`
- Unidade `systemd` (oneshot) para rodar o importador como servico.

#### `home/cabal_gamelog/scripts/trc-import.timer`
- Timer `systemd` para disparar o `trc-import.service` periodicamente (a cada 1 minuto).

---

## Status de cobertura TRC por dominio (atualizado em 2026-04-14)

O catalogo tem 106 TRC codes ativos em 10 dominios. Abaixo o status de cada dominio
com base nos dados reais coletados entre 2026-02-21 e 2026-04-14.

### Dominios com dados coletados

| Dominio   | TRCs catalogados | TRCs vistos | Eventos | Status |
|-----------|-----------------|-------------|---------|--------|
| SYSTEM    | 11              | 11          | 63k+    | OK - todos os TRCs emitidos |
| ITEM      | 24              | 14          | 9k+     | OK - os 10 restantes dependem de acoes especificas (cash, disintegrate, delete) |
| PLAYER    | 11              | 11          | 3.6k+   | OK - todos os TRCs emitidos |
| SECURITY  | 3               | 3           | 322     | OK - login, auth, char init |
| WARP      | 3               | 3           | 312     | OK - teleporte funcionando |
| DUNGEON   | 10              | 2           | 548     | PARCIAL - guild dungeon nao ocorreu |
| PVP       | 9               | 3           | 179     | PARCIAL - kills PvP reais (10014/10015) nao ocorreram |
| SHOP      | 7               | 1           | 3       | BAIXO - poucos jogadores usando loja pessoal |
| MAIL      | 6               | 1           | 4       | BAIXO - poucos jogadores enviando correio |
| UPGRADE   | 4               | 0           | 0       | SEM DADOS - nenhum upgrade de core registrado |
| **TRADE** | **20**          | **0**       | **0**   | **SEM DADOS** - ver nota abaixo |

### Nota sobre TRADE

Investigacao realizada em 2026-04-14 concluiu que:

1. Os 20 TRC codes de trade (4097-4109, 4133-4134, 5131-5132, 5203-5204, 51108)
   estao **catalogados e ativos** no banco.
2. O parser **sabe processar** esses TRC codes quando aparecerem nos GameLogs.
3. Nenhum evento de trade foi encontrado nos GameLogs do WorldSvr, DBAgent,
   CashDBAgent ou qualquer outro servico no periodo fev-abr 2026.
4. Grep confirmou que referencias a "4097" nos arquivos eram valores de payload
   (preco, coordenada), nao TRC codes no campo correto (parts[1]).

**Conclusao**: o sistema esta pronto para capturar trades. A ausencia de dados
indica que nenhum trade entre jogadores ocorreu no periodo, ou que o servidor
Cabal EP35 precisa de configuracao adicional para emitir TRC de trade no GameLog.

**Acao para sprint futura**: executar um trade de teste entre dois personagens
no jogo e verificar se o TRC 4097 (TRADE_REQUEST) aparece no GameLog do WorldSvr.
Se nao aparecer, investigar a configuracao do servidor Cabal.

### Nota sobre campos do parser (correcoes aplicadas em 2026-04-14)

| Campo        | Antes                | Depois                        | Status |
|--------------|----------------------|-------------------------------|--------|
| item_option  | parts[6] (sempre vazio) | parts[34] (Bloco 2)        | CORRIGIDO - 8.613 registros atualizados |
| ip_address   | parts[27] ou parts[82]  | Mesmo (correto)             | OK |
| alz_delta    | nao extraido            | parts[36] para TRC 5108     | NOVO - 1.910 vendas com preco |
| stack_count  | nao extraido            | parts[38] para TRC 5103     | NOVO - 1.910 usos com quantidade |
| character_idx| parts[3] (vazio p/ session) | fallback parts[33] para TRC 1008/1011/1013/1016 | CORRIGIDO - 409 registros |
| TRC 3 e 8    | active=false            | active=true                 | CORRIGIDO - mais IPs capturados |
| TRC 6187     | active=false            | active=true                 | CORRIGIDO - 79 eventos PvP com dados ricos |

### Painel de Auditoria (audit-panel)

Projeto: `/home/audit-panel` (Next.js 16 na porta 8005)
Dominio: `audit.cabalwilds.com` (DNS pendente)
Nginx: `/etc/nginx/sites-available/audit.cabalwilds.com.conf`
Systemd: `audit-panel.service`
Bancos: `wilds_audit_server01` (127.0.0.1) + `wilds_platform_db` (172.16.3.1)

Paginas: Dashboard, Pesquisa por Jogador, Rastrear Item, Eventos (browse com filtros)
Filtros: dominio, evento (TRC code), user_num, data de/ate
Detalhes expandidos: campos parseados por TRC (PvP mostra nivel/ALZ/mapa, Item mostra option/preco/slot)
