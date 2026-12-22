---
name: desplegar
description: "Validar en Docker local, aplicar Supabase remoto y publicar en Vercel en ese orden. Trigger: desplegá, desplegar, SWF:Desplegar, /SWF-Desplegar, docker supabase vercel."
license: MIT
metadata:
  author: swf
  version: "1.1"
---

# Desplegar — Docker, then Supabase, then Vercel

Guided deploy pipeline for apps that use the SWF stack (typically Next.js + Supabase + Vercel):

1. **Local Docker** — build/run and verify the app in a container.
2. **Supabase** — apply pending schema to the remote project and live-check.
3. **Vercel** — deploy (preview or production).

Speak Spanish with voseo. Never print secrets. Never commit `.env.local`.

This command **orchestrates** existing skills; it does not replace `SWF:Publicar` for trunk-based
production after the first setup. When production is already wired with GitHub Actions, prefer
`SWF:Publicar` for status and merges to `main`.

Load when relevant:

- `${SWF_ROOT}/skills/stack-swf/references/supabase.md` (migrations, live check)
- `${SWF_ROOT}/skills/deploy-vercel-supabase/SKILL.md` (first-time Vercel + Actions, secrets)
- Orchestrator **Publish** rules: production from the **default branch** only; no deploy with
  uncommitted work.

Arguments: optional `preview` or `production` (default `production` when absent).

## 0. Context and preflight

Run `${SWF_ROOT}/scripts/contexto.sh`.

If `cambios_sin_commitear` > 0 or the current branch is not the default branch and the user asked
for `production`, say it in one line and offer:

- finish/commit the issue first, or
- run again with argument `preview` for a Vercel preview only (Supabase step still applies to the
  linked remote project).

If `github` is `sin conectar` and production setup needs `gh secret set`, one line → `SWF:Preparar`.

If the app has no Supabase signals (`@supabase/*` in `package.json` or a `supabase/` folder), skip
step 4 and say so; continue to Vercel when it is a static/front-only app.

If `deploy` in context is not `vercel` and the user did not insist in chat, say production is
configured for another target and stop, or offer Vercel only after they confirm.

## 1. Docker — detect, install, then continue

Explain once in one line: desplegar va **Docker local → Supabase → Vercel**.

Probe silently (PowerShell on Windows; Bash on macOS/Linux):

```powershell
docker version 2>$null
docker info 2>$null
```

Treat **Docker OK** only when `docker info` succeeds (daemon reachable).

### 1a. Docker not running or missing

When `docker info` fails:

1. If the `docker` command is **missing**, or the user says they do not have Docker, ask **one**
   permission (Windows):

   > Para probar en local necesitamos **Docker Desktop** y no lo detecto. ¿Lo **instalo** con winget
   > y **seguimos con el despliegue** después? Windows te va a pedir permiso de administrador.
   > Cuando termine, hay que **abrir Docker Desktop** y esperar a que diga que está listo. ¿Dale?

   On **macOS/Linux**, say install Docker Desktop or Docker Engine from the vendor site (no winget);
   wait for *listo* and re-run `docker info`.

   With **sí** on Windows, install (timeout 600000; judge by `docker` existing after reboot path,
   not only winget exit code):

   ```powershell
   & "$env:LOCALAPPDATA\Microsoft\WindowsApps\winget.exe" install --id Docker.DockerDesktop -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
   ```

   Then say:

   > Abrí **Docker Desktop** desde el menú Inicio, esperá a que esté listo, **reiniciá la ventana
   > del agente** si te lo pide el instalador, y escribí **seguir despliegue** o `SWF:Desplegar` de nuevo.

   If they already said they want install **and** deploy in one go, you may **continue in the same
   session** only after `docker info` succeeds; poll every 15s up to 5 minutes, then stop with the
   message above if the daemon never comes up.

2. If `docker` **exists** but the daemon is down, ask once:

   > Docker está instalado pero **no está levantado**. ¿Abrimos **Docker Desktop** y seguimos cuando
   > esté listo?

   With **sí**, try starting Docker Desktop on Windows:

   ```powershell
   Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
   ```

   Poll `docker info` every 15s up to 5 minutes. If it passes, say *"Docker listo, sigo con la prueba
   local"* and continue to section 2 **without** asking them to run the command again.

3. If the user answers **no** to install/start, stop with one line: without Docker local no avanzamos;
   cuando esté listo, `SWF:Desplegar` otra vez.

### 1b. Docker OK — confirm

When `docker info` already succeeded at the start, ask once:

> ¿Seguimos con la prueba en Docker y después Supabase y Vercel?

- **No** → stop.
- **Sí** → section 2.

## 2. Docker — run and evaluate locally

Pick the first path that exists (repo root):

| Priority | Path | Action |
|---|---|---|
| 1 | `docker-compose.yml` or `compose.yml` | `docker compose up --build -d` (or `docker-compose` if legacy) |
| 2 | `Dockerfile` | `docker build -t swf-local-eval .` then `docker run --rm -p 3000:3000 swf-local-eval` (adjust port from README or `package.json`) |
| 3 | Fallback (Node app) | `docker run --rm -v "${PWD}:/app" -w /app -p 3000:3000 node:22-bookworm-slim bash -lc "npm ci && npm run build && npm run start"` — only when `package.json` has `build` and `start`/`dev` |

If none applies, say what is missing (Dockerfile or compose) and offer to add a minimal compose as a
normal **issue**, not in this command.

When a server listens on a port, verify with executed evidence:

- `curl` or `Invoke-WebRequest` to `http://127.0.0.1:<port>` (expect 200 or a redirect the app uses).

Run tests in Docker when cheap: if compose defines a `test` service or `package.json` has
`comando_test` from context, run that inside the container or the same `docker run` pattern.

**Gate — Docker:** ask once:

> ¿Lo que viste en Docker cumple con lo que querés publicar (pantallas clave, sin errores graves)?

- **No** → stop; suggest fixes or `SWF:Construir`.
- **Sí** → continue. Tear down optional: `docker compose down` if you started compose (do not leave
  orphans unless the user wants the container running).

## 3. Supabase — remote database

Only when the project uses Supabase.

1. Confirm `.env.local` is gitignored (`git check-ignore -q .env.local`).
2. Ensure `NEXT_PUBLIC_SUPABASE_URL` and publishable key exist in `.env.local` (guide per
   `supabase.md` if missing — stop until the user has them).
3. **Pending migrations:** list `supabase/migrations/*.sql`. For each file not yet applied on
   remote, follow **Applying it** in `supabase.md` (clipboard + SQL editor), then poll the **live
   check** until it passes or the user reports an error.
4. If there are no migration files but schema drift is suspected, say run `SWF:Auditar` or paste SQL
   manually — do not invent schema here.

**Gate — Supabase:** one line with live-check result (HTTP code, table used). If it failed, stop
before Vercel.

Remind for auth apps: **Site URL** in Supabase must match the Vercel domain after step 4 (note for
the end).

## 4. Vercel — deploy

Read `VERCEL_TOKEN` from `.env.local` without printing (same pattern as `deploy-vercel-supabase`).

### Preview (`preview` argument or user chose preview after branch warning)

```bash
npx --yes vercel@latest deploy --token "$VERCEL_TOKEN"
```

Capture the preview URL from output. Say it in one line. No merge to `main` required.

### Production (default)

If `.github/workflows/deploy.yml` (or `deploy.yaml`) exists and `gh` works:

- Confirm HEAD of the default branch matches what was tested when the user was on `main` with a clean
  tree; if yes: `gh workflow run deploy.yml` (or push already happened) and `gh run watch` on the
  latest run.
- If workflow or secrets are missing, follow **First time** in `deploy-vercel-supabase` on a branch
  `ci/deploy-vercel` (user must integrate via PR — do not commit to default branch yourself).

If there is no workflow yet but `VERCEL_TOKEN` exists, you may run:

```bash
npx --yes vercel@latest deploy --prod --token "$VERCEL_TOKEN"
```

only when the user explicitly confirms deploying production from the **current** commit and
understands it bypasses the usual Actions trunk flow; note it in one line as a risk.

When deploy succeeds, `curl` the production or preview URL (200 expected). Tell the user to open it
on the phone once.

## 5. Close in chat

Short summary in Spanish:

1. Docker — qué se ejecutó y el gate.
2. Supabase — migraciones aplicadas o ninguna pendiente.
3. Vercel — URL final.
4. If production: remind Supabase **Site URL** if there is sign-in.
5. Next time: *"Con Actions armado, integrar a `main` publica solo; para estado usá `SWF:Publicar`."*

Do not run `SWF:Preparar` unless something failed in preflight.