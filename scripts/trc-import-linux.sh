#!/usr/bin/env bash
set -euo pipefail

# TRC import runner for Linux
# - Reads centralized config JSON (trc-import.config.json)
# - Runs Node importer using --config
# - Uses flock to avoid concurrent execution

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ENV_FILE:-${SCRIPT_DIR}/trc-import.env}"
LOCK_FILE="${LOCK_FILE:-/tmp/trc-import.lock}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "ERROR: env file not found: ${ENV_FILE}"
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "${ENV_FILE}"
set +a

: "${TRC_IMPORT_CONFIG:=}"
: "${TRC_IMPORT_PROFILE:=default}"
: "${TRC_DIR_FALLBACK:=/var/log/cabal}"  # used when DB profile has no trc_dir
: "${MODE_OVERRIDE:=}"           # optional: dry-run | apply
: "${LIMIT_OVERRIDE:=}"          # optional
: "${ALLOW_UNKNOWN_OVERRIDE:=}"  # optional: 0|1
: "${ARCHIVE_DIR:=}"             # optional: archive processed files
: "${DELETE_PROCESSED:=}"        # optional: 0|1 (use with care)
: "${MIN_AGE_MINUTES:=}"         # optional
: "${STATUS_LOG:=}"              # optional
: "${NODE_BIN:=node}"

if ! command -v flock >/dev/null 2>&1; then
  echo "ERROR: flock not found. Install util-linux package."
  exit 1
fi

CMD=(
  "${NODE_BIN}" "${PROJECT_ROOT}/scripts/import-trc-to-audit-db.js"
  --profile "${TRC_IMPORT_PROFILE}"
  --dir "${TRC_DIR_FALLBACK}"
)

if [[ -n "${TRC_IMPORT_CONFIG}" ]]; then
  if [[ -f "${TRC_IMPORT_CONFIG}" ]]; then
    CMD+=( --config "${TRC_IMPORT_CONFIG}" )
  else
    echo "WARN: TRC_IMPORT_CONFIG informado mas arquivo nao encontrado: ${TRC_IMPORT_CONFIG}"
    echo "WARN: seguindo sem JSON local (usando DB profile + fallback dir)."
  fi
fi

if [[ -n "${MODE_OVERRIDE}" ]]; then
  if [[ "${MODE_OVERRIDE}" == "apply" ]]; then
    CMD+=( --apply )
  elif [[ "${MODE_OVERRIDE}" == "dry-run" ]]; then
    CMD+=( --dry-run )
  else
    echo "ERROR: MODE_OVERRIDE must be dry-run or apply. Current: ${MODE_OVERRIDE}"
    exit 1
  fi
fi

if [[ -n "${LIMIT_OVERRIDE}" ]]; then
  CMD+=( --limit "${LIMIT_OVERRIDE}" )
fi

if [[ "${ALLOW_UNKNOWN_OVERRIDE}" == "1" ]]; then
  CMD+=( --allow-unknown )
fi

if [[ -n "${ARCHIVE_DIR}" ]]; then
  CMD+=( --archive-dir "${ARCHIVE_DIR}" )
fi

if [[ -n "${DELETE_PROCESSED}" ]]; then
  CMD+=( --delete-processed "${DELETE_PROCESSED}" )
fi

if [[ -n "${MIN_AGE_MINUTES}" ]]; then
  CMD+=( --min-age-minutes "${MIN_AGE_MINUTES}" )
fi

if [[ -n "${STATUS_LOG}" ]]; then
  CMD+=( --status-log "${STATUS_LOG}" )
fi

echo "Starting TRC import"
echo "Project: ${PROJECT_ROOT}"
echo "Config: ${TRC_IMPORT_CONFIG:-<none>}"
echo "Profile: ${TRC_IMPORT_PROFILE}"
echo "TRC dir fallback: ${TRC_DIR_FALLBACK}"
echo "Mode override: ${MODE_OVERRIDE:-<none>}"
echo "Limit override: ${LIMIT_OVERRIDE:-<none>}"
echo "Allow unknown override: ${ALLOW_UNKNOWN_OVERRIDE:-<none>}"

flock -n "${LOCK_FILE}" "${CMD[@]}"

echo "TRC import finished successfully"
