#!/usr/bin/env bash
# Cursor beforeShellExecution → guard.sh for git commit/push only.
set +e
set -u

cursor_allow() { printf '%s\n' '{"permission":"allow"}'; exit 0; }
cursor_deny() { printf '{"permission":"deny","user_message":"%s"}\n' "$1"; exit 0; }

kit_maintenance_allowed() {
  local c="${1:-}"
  [ -z "$c" ] && return 0
  case "$c" in
    *update.ps1*|*install.ps1*|*swf-windows.ps1*|*sync-adapters.mjs*|*SWF-Instalar.cmd*|*SWF-Actualizar.cmd*|*update.sh*|*install.sh*)
      return 0
      ;;
  esac
  printf '%s' "$c" | grep -Eiq 'github\.com[/:].*swf-asistente.*(ls-remote|fetch|pull|clone)|git.*ls-remote.*swf-asistente' && return 0
  printf '%s' "$c" | grep -Eiq '\.swf[\\/]kit' && printf '%s' "$c" | grep -Eiq 'git[[:space:]]' && return 0
  return 1
}

input="$(cat)"
cmd="$(printf '%s' "$input" | sed -n 's/.*"command"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)"
cwd="$(printf '%s' "$input" | sed -n 's/.*"cwd"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)"
[ -z "$cwd" ] && cwd="$(pwd)"

kit_maintenance_allowed "$cmd" && cursor_allow

GUARD=".cursor/swf-scripts/guard.sh"
if [ ! -f "$GUARD" ] && [ -n "${SWF_ROOT:-}" ] && [ -f "${SWF_ROOT}/scripts/guard.sh" ]; then
  GUARD="${SWF_ROOT}/scripts/guard.sh"
elif [ ! -f "$GUARD" ] && [ -f ".swf/root" ]; then
  kit_core="$(tr -d '\r\n' < .swf/root)"
  [ -f "${kit_core}/scripts/guard.sh" ] && GUARD="${kit_core}/scripts/guard.sh"
fi
[ -f "$GUARD" ] || cursor_allow

[ -z "$cmd" ] && cursor_allow
printf '%s' "$cmd" | grep -Eq 'git([[:space:]]|.*[[:space:]])(commit|push)' || cursor_allow

SWF_TMP="${TMPDIR:-${TEMP:-${TMP:-/tmp}}}"
payload="$(printf '{"cwd":"%s","tool_input":{"command":"%s"}}' "$cwd" "$cmd")"
if printf '%s' "$payload" | bash "$GUARD" >"${SWF_TMP}/swf-guard-out" 2>"${SWF_TMP}/swf-guard-err"; then
  cursor_allow
fi
msg="$(tr -d '\r' <"${SWF_TMP}/swf-guard-err" 2>/dev/null | head -c 500 | sed 's/"/\\"/g')"
[ -n "$msg" ] || msg="Bloqueado por el guard del kit (commit/push)."
cursor_deny "$msg"