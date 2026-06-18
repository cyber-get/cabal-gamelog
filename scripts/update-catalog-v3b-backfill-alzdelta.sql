-- ============================================================
-- v3b — Backfill SEGURO: limpar alz_delta incorreto de 5141/5142
-- Gerado em 2026-06-04
--
-- Contexto: o TRC_FIELD_MAP do importador mapeava 5141/5142 como
-- alz_delta:36, gravando na verdade parts[36]=result_code (nao ALZ).
-- O importador ja foi corrigido. Este script zera os valores historicos.
--
-- SEGURANCA: faz BACKUP dos pares (audit_event_id, alz_delta) numa tabela
-- separada ANTES de zerar. Reversao trivial (ver bloco no rodape).
-- Idempotente: o backup so e criado se ainda nao existir.
-- ============================================================

BEGIN TRAN;

-- 1. Backup (so cria/preenche se a tabela ainda nao existe)
IF OBJECT_ID('dbo.bkp_alzdelta_5141_5142', 'U') IS NULL
BEGIN
  SELECT audit_event_id, event_time_utc, trc_code, alz_delta
  INTO dbo.bkp_alzdelta_5141_5142
  FROM dbo.wld_audit_event
  WHERE trc_code IN (5141, 5142) AND alz_delta IS NOT NULL;
END

-- 2. Zera a coluna derivada incorreta
UPDATE dbo.wld_audit_event
SET alz_delta = NULL
WHERE trc_code IN (5141, 5142) AND alz_delta IS NOT NULL;

-- 3. Verificacao
SELECT
  (SELECT COUNT(*) FROM dbo.bkp_alzdelta_5141_5142)                                   AS linhas_no_backup,
  (SELECT COUNT(alz_delta) FROM dbo.wld_audit_event WHERE trc_code IN (5141,5142))    AS alz_delta_restante;

COMMIT TRAN;

-- ============================================================
-- REVERSAO (rodar manualmente se precisar desfazer):
--   UPDATE e SET e.alz_delta = b.alz_delta
--   FROM dbo.wld_audit_event e
--   JOIN dbo.bkp_alzdelta_5141_5142 b
--     ON b.audit_event_id = e.audit_event_id AND b.event_time_utc = e.event_time_utc;
-- ============================================================
