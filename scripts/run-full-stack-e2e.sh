#!/usr/bin/env bash
set -euo pipefail

required=(WEB_IMAGE CLIENT_IMAGE PARSER_IMAGE CLIENT_ENV_FILE PARSER_ENV_FILE FULL_STACK_BASE_URL FULL_STACK_OWNER_EMAIL FULL_STACK_OWNER_PASSWORD FULL_STACK_CREATOR_PROFILE_URL)
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    echo "Missing required environment variable: ${name}" >&2
    exit 2
  fi
done

node scripts/validate-full-stack-env.mjs "${CLIENT_ENV_FILE}" "${PARSER_ENV_FILE}" "${FULL_STACK_BASE_URL}"

FULL_STACK_STORAGE_STATE="$(mktemp "${TMPDIR:-/tmp}/smip-full-stack-owner.XXXXXX")"
rm -f -- "$FULL_STACK_STORAGE_STATE"
export FULL_STACK_STORAGE_STATE

if docker compose version >/dev/null 2>&1; then
  compose=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  compose=(docker-compose)
else
  echo 'Docker Compose is required' >&2
  exit 2
fi

cleanup() {
  rm -f -- "$FULL_STACK_STORAGE_STATE"
  if [[ "${FULL_STACK_KEEP_RUNNING:-0}" != '1' ]]; then
    "${compose[@]}" -f docker-compose.full-stack.yml down --volumes --remove-orphans
  fi
}
trap cleanup EXIT

"${compose[@]}" -f docker-compose.full-stack.yml up -d --pull always

deadline=$((SECONDS + ${FULL_STACK_STARTUP_TIMEOUT_SECONDS:-180}))
until curl --fail --silent --show-error "${FULL_STACK_BASE_URL}" >/dev/null; do
  if (( SECONDS >= deadline )); then
    echo 'Timed out waiting for the web stack' >&2
    "${compose[@]}" -f docker-compose.full-stack.yml ps >&2
    exit 1
  fi
  sleep 2
done

until curl --fail --silent --show-error "${FULL_STACK_BASE_URL%/}/api-v2/health/ready" >/dev/null; do
  if (( SECONDS >= deadline )); then
    echo 'Timed out waiting for client dependencies through the web proxy' >&2
    "${compose[@]}" -f docker-compose.full-stack.yml ps >&2
    exit 1
  fi
  sleep 2
done

export FULL_STACK_ENABLED=1
npm run test:e2e:full-stack
