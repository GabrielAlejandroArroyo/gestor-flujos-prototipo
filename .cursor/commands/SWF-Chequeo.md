---
description: "Revisar que todo esté funcionando y decirte exactamente qué hacer si algo falta"
---

# SWF:Chequeo

When the user invokes `SWF:Chequeo` or `/SWF-Chequeo`, follow these instructions exactly.

Health check. Print **at most 10 lines**. Every failure names an **action**, never a diagnosis.

Never print raw stderr, a stack trace, or a file path the user did not ask for.
Never use the words "PATH", "binary", "MCP", "hook", or "cuarentena" in your output.

## How to gather

On Windows, run every check below in **one** PowerShell tool call. Call tools by absolute path
when the bare name is not found (`$env:ProgramFiles\Git\cmd\git.exe`,
`$env:ProgramFiles\GitHub CLI\gh.exe`, `$env:ProgramFiles\nodejs\node.exe`). On macOS or Linux,
use the Bash equivalents. All checks are read-only.

## Checks, in this order

| Check | How | ✅ | ❌ or ⚪ says |
|---|---|---|---|
| Git | git present | `✅ Git` | `❌ Falta Git → escribí SWF:Preparar` |
| Firma | `git config --global user.email` not empty | `✅ Tus cambios van firmados` | `❌ Falta tu firma → escribí SWF:Preparar` |
| GitHub | gh present and `gh auth status` succeeds | `✅ GitHub conectado` | `❌ GitHub sin conectar → escribí SWF:Preparar` |
| Node | node present | `✅ Node` | `⚪ Falta Node — hace falta para crear apps → escribí SWF:Preparar` |
| Carpeta | can create a file here: write and delete `.chequeo.tmp` with `[IO.File]::WriteAllText` and `[IO.File]::Delete` (not `Remove-Item`: the agent's safety check can block the whole call) | `✅ Puedo guardar en esta carpeta` | `❌ No puedo escribir acá → abrí el agente en una carpeta tuya, por ejemplo %USERPROFILE%\apps` |
| OneDrive | current folder is under OneDrive | — (no line when not under OneDrive) | `⚪ Esta carpeta está en OneDrive — para apps nuevas usá %USERPROFILE%\apps` |
| Nombres largos | `git config --global core.longpaths` is `true` | `✅ Nombres largos` | `⚪ Puede fallar con nombres de archivo largos → escribí SWF:Preparar` |
| Lectura del kit | `agent read-outside-workdir blocks (if any)` in `$HOME\.swf\agent-settings.json` is not `true` | — (no line when fine) | `❌ Bloqueaste la lectura del kit → escribí SWF:Preparar` |
| Nivel | `$HOME\.swf\nivel` contains `aprendiz` or `dev` | `✅ Modo aprendiz` / `✅ Modo directo` | `⚪ Sin nivel elegido → escribí SWF:Preparar nivel` |
| Versión | run the kit updater with `-CheckOnly` (`--check-only` on macOS/Linux), found as described in `SWF:Actualizar`: exit 0 up to date, 2 newer commit on `main`, 3 offline, 1 no kit here | `✅ Kit al día (vX.Y.Z)` | `⚪ Hay una versión nueva del kit → escribí SWF:Actualizar` |

Skip the Versión line silently when git is missing, the updater is not found, or it exits 1 or 3.

## Closing line — always exactly one

- All ✅ → `Todo listo. Contame qué querés construir y arrancamos.`
- Only ⚪ lines → `Podés trabajar igual. Lo de arriba lo arreglamos cuando quieras.`
- Any ❌ → `Arreglá lo de arriba y volvé a escribir SWF:Chequeo.`
