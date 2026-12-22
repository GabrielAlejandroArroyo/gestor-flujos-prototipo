---
description: "Mostrar la versión del kit SWF instalado en este proyecto"
---

# SWF:Version

When the user invokes `SWF:Version` or `/SWF-Version`, follow these instructions exactly.

Show the installed SWF Asistente kit version. Print **at most 6 lines** in Spanish for the user.
No stack traces, no long paths unless the user asked.

## Read local version

In one read-only step, load:

1. `.swf/kit.json` when it exists: `version`, short `commit` (first 7 chars), `agents`, `updatedAt`.
2. If there is no stamp but `.swf/root` exists: read that file → `core/` of the kit → parent
   `package.json` `version` and optional `git -C <kit-parent> rev-parse --short HEAD` only if git is
   available without writing.
3. If neither exists: say the kit is not installed; close with install instructions from INSTALL.md.

## Optional remote check

When `git ls-remote` works (read-only), compare the stamp `commit` with
`refs/heads/main` on `https://github.com/GabrielAlejandroArroyo/swf-asistente.git` (or `repo` from the
stamp). One line only:

- Same → `✅ Kit al día (vX.Y.Z, abc1234)`
- Newer on main → `⚪ Hay versión nueva en GitHub → escribí SWF:Actualizar`

Skip this block when git is missing or offline.

## Output shape

Example when installed:

```
SWF Asistente v1.1.0 (abc1234)
Agentes: cursor, antigravity
Actualizado: 2026-11-26
✅ Kit al día
```

Close with exactly one line:

- Installed and up to date → `Para el detalle de la máquina escribí SWF:Chequeo.`
- New version available → `Para traerla: SWF:Actualizar (o SWF-Actualizar.cmd).`
- Not installed → `Instalá el kit (INSTALL.md) y después SWF:Preparar.`

Never run `update.ps1` in this command.
