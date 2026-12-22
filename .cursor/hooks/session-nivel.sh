#!/usr/bin/env bash
set -u
SCRIPT=".cursor/swf-scripts/nivel.sh"
[ -f "$SCRIPT" ] || SCRIPT="${SWF_ROOT}/scripts/nivel.sh"
[ -f "$SCRIPT" ] || exit 0
bash "$SCRIPT" || true
# Cursor sessionStart: print additional context as JSON if needed; stdout text is fine as soft context.
exit 0
