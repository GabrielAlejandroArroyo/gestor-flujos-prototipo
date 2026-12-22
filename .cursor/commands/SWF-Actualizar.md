---
description: "Traer la última versión del kit desde GitHub y actualizar lo que este proyecto ya tiene instalado"
---

# SWF:Actualizar

When the user invokes `SWF:Actualizar` or `/SWF-Actualizar`, follow these instructions exactly.

Update the SWF Asistente kit in the current project. Print **at most 5 lines**; never print raw
stderr, a stack trace or the list of copied files.

## Find the updater

In this order, use the first one that exists:

1. `<kit>/tools/update.ps1` (Windows) or `<kit>/tools/update.sh` (macOS/Linux), where `<kit>` is the
   parent folder of the path written in `.swf/root`.
2. The same file under `$HOME\.swf\kit` (`~/.swf/kit`).
3. Neither exists: clone the kit first, then use step 2:
   `git clone https://github.com/GabrielAlejandroArroyo/swf-asistente.git "$HOME\.swf\kit"`

## Run it

From the project root, in one call:

- Windows: one line, use the real path (backslashes OK):
  `pwsh -NoProfile -ExecutionPolicy Bypass -File "<updater>" -Destination "."`
  If `pwsh` is missing, use `powershell.exe` the same way. Prefer
  `$env:ProgramFiles\Git\cmd\git.exe` only inside `update.ps1` (the script resolves Git itself).
- macOS/Linux: `bash "<updater>" --dest .`

Do **not** chain `git pull` and `update.ps1` in the same shell command: run **only** the updater.

The updater compares the installed commit with `main` on GitHub and, only if there is a new one,
re-copies the kit for the agents this project already has. It never touches app code, `swf.json`,
`.env*` or the work in `.swf/`.

## If shell-guard blocks the command

When Cursor reports that `shell-guard` or `failClosed` blocked the shell:

1. Read `.swf/kit.json` and optionally run the updater with `-CheckOnly` / `--check-only` in an
   **external terminal** (outside the agent), or tell the user to double-click `SWF-Actualizar.cmd`.
2. If CheckOnly / stamp vs GitHub says **up to date** → tell the user: *"No hay nada que actualizar.
   El hook impidió correr el script acá, pero la versión ya coincide. Para el próximo cambio usá
   SWF-Actualizar.cmd o una terminal externa."*
3. If a newer commit exists → the user must run the updater outside the agent; after it finishes,
   reload the IDE.

## Tell the user

Repeat the updater's `SWF:` lines in plain words, then close with exactly one line:

- Updated → `Listo. Recargá la ventana del agente (o abrí una sesión nueva) para usar la versión nueva.`
- Already up to date → `No hay nada que actualizar.`
- No connection → `Probá de nuevo cuando tengas internet.`
- Kit not installed here → `Este proyecto no tiene el kit. Pedime que lo instale siguiendo INSTALL.md.`
- Git missing → `Escribí SWF:Preparar y después SWF:Actualizar.`
- Hook blocked but up to date → `No hay nada que actualizar; el hook bloqueó el script pero la versión ya coincide.`

Do not commit the updated kit files on your own. If the user wants them in the repo, that goes
through a branch and a PR like any other change.
