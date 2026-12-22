---
description: "Incorporar un repo existente al método SWF: análisis, validación guiada, documentación SDD completa y onboarding para seguir con épica/issues/PRs"
argument-hint: "[ruta|url|rapido]"
---

# SWF:Incorpora

When the user invokes `SWF:Incorpora` or `/SWF-Incorpora`, follow these instructions exactly.

Load `${SWF_ROOT}/skills/incorpora/SKILL.md` and follow it completely.

- Target from the user: $ARGUMENTS (local path, git URL, `rapido`/`--rapido`, or empty = current project).
- After deep read-only analysis and **before** closing the pack: run the guided interactive validation (brief findings + short question rounds), unless the fast path applies (`rapido` or the user says "avanzá con los supuestos").
- Write the SDD pack under `.swf/incorpora/`; never commit those files. Mark **Confirmado** vs **Supuesto**.
- Do not run install without asking. Do not create GitHub issues/epics. Do not write on the default branch.
- Tell the user in a few lines where the pack is and the recommended next `SWF:*` command.
