---
description: "Generar un informe en docs/swf-estado.md con lo hecho y lo pendiente (épica e issues abiertos)"
argument-hint: "[#épica]"
---

# SWF:Documenta

When the user invokes `SWF:Documenta` or `/SWF-Documenta`, follow these instructions exactly.

Load `${SWF_ROOT}/skills/documenta/SKILL.md` and follow it completely.

- Epic override: $ARGUMENTS (empty = open epic with label `epica`).
- Read-only on GitHub. You may create `docs/` and append `.gitignore`; never commit the report file.
- Tell the user in one line where the file is and whether `git check-ignore` succeeded.
