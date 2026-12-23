# Despliegue — Gestor App (producción)

Aplicación **Next.js 16** con API REST y persistencia en **Supabase** (proyecto propio). No usar AccuOne ni remotes de la org ([`../PLATINO.md`](../PLATINO.md)).

| Entorno | URL típica |
|---------|------------|
| Local (Node) | http://localhost:3000 |
| Local (Docker) | http://localhost:3000 (puerto `HOST_PORT` en `.env`) |
| Integración / health | http://localhost:3000/integracion · http://localhost:3000/api/health |
| Vercel | https://gestor-flujos-prototipo.vercel.app |

---

## 1. Requisitos

- Node.js 20+ (22 recomendado) **o** Docker 24+
- Proyecto Supabase con migraciones aplicadas desde `gestor-app/supabase/migrations/`

### Base de datos

```powershell
cd gestor-app
npx supabase link --project-ref <TU_REF_DESA>
npx supabase db push
```

Regenerar tipos si cambiás el esquema:

```powershell
npx supabase gen types typescript --linked > src/lib/supabase/types.ts
```

---

## 2. Variables de entorno

Copiá la plantilla y completá credenciales:

```powershell
cd gestor-app
copy .env.example .env
```

| Variable | Obligatoria en prod | Descripción |
|----------|-------------------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí (con Supabase) | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí (con Supabase) | Publishable key (no da acceso directo a tablas tras migración #32) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Sí** (con Supabase) | Obligatoria para que la API lea/escriba en Postgres; sin ella la app no usa Supabase |
| `SESSION_SECRET` | Sí | Firma la cookie de sesión. Mínimo 32 caracteres (`openssl rand -hex 32`). Sin ella, en producción el login responde 503 y toda sesión se rechaza. `env-init` la genera sola en `.env` |
| (login) | — | Tras desplegar hashes de contraseña (#46), cada usuario existente se rehashea en el primer login exitoso. El login limita intentos fallidos por IP+usuario (429). |
| `APP_PUBLIC_URL` | Recomendada | URL pública (Docker / Vercel) |
| `HOST_PORT` | Solo Docker | Puerto en el host (default `3000`) |

Sin `NEXT_PUBLIC_SUPABASE_URL` **o** sin `SUPABASE_SERVICE_ROLE_KEY`, la app **no persiste datos**: las rutas que leen o escriben en la base fallan con un error claro (no hay fallback a memoria en uso real). La base en memoria solo aplica con `GESTOR_FORCE_MEMORY_DB=1` (suite E2E). Aplicá las migraciones (`db push`) antes del deploy; la migración `revoke_anon_data_api` cierra el acceso directo con la publishable key.

Verificación opcional tras `db push` (requiere URL + publishable key en el entorno):

```powershell
node scripts/verify-anon-postgrest-denied.mjs --load-env
node scripts/check-supabase-server.mjs --load-env
```

`check-supabase-server` debe devolver `queryOk: true`. `verify-anon-postgrest-denied` debe seguir rechazando la publishable key (401).

---

## 3. Scripts (desde la raíz del repo)

Recomendado — incluye guardia platino (no AccuOne/Accusys):

```powershell
.\scripts\gestor.ps1 help
.\scripts\gestor.ps1 env-init
.\scripts\gestor.ps1 docker-up
.\scripts\gestor.ps1 docker-seed    # opcional, con Supabase en .env
.\scripts\gestor.ps1 vercel         # preview en cuenta personal
```

## 4. Docker (manual)

Desde `gestor-app/`:

```powershell
copy .env.example .env
# Editar .env con Supabase

docker compose up -d --build
```

Comandos útiles:

```powershell
docker compose ps
docker compose logs -f app
docker compose down
```

**Carga inicial de datos** (opcional, con Supabase en `.env`):

```powershell
docker compose --profile seed run --rm seed
```

Imagen local: `gestor-flujos-app:latest`.

Build manual:

```powershell
docker build -t gestor-flujos-app:latest .
docker run --rm -p 3000:3000 --env-file .env gestor-flujos-app:latest
```

Health check del contenedor: `GET /api/health`.

---

## 5. Node.js (sin Docker)

```powershell
cd gestor-app
npm ci
npm run build
npm run start
```

Desarrollo:

```powershell
npm run dev
```

**Persistencia local (no volátil):** Next.js lee `.env.local` en dev. Copiá `.env.example` a `.env.local`,
completá `NEXT_PUBLIC_SUPABASE_URL` y las keys de Supabase, aplicá `npx supabase db push` una vez, y
reiniciá el servidor después de guardar un flujo para comprobar que el catálogo lo sigue listando.
Sin ese archivo (URL + service role) la app no puede leer ni guardar en Postgres. Comando de recordatorio para verify:
`.\scripts\verify-flow-persistence-gate.ps1`.

Scripts npm:

| Script | Acción |
|--------|--------|
| `npm run docker:up` | `docker compose up -d --build` |
| `npm run docker:down` | `docker compose down` |
| `npm run import:testing` | Import CLI → Supabase (requiere env) |

---

## 6. Vercel

Producción la publica **GitHub Actions** ([`deploy-vercel.yml`](../.github/workflows/deploy-vercel.yml)) con secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`. La integración Git de Vercel está deshabilitada en [`vercel.json`](./vercel.json).

**Root Directory** del proyecto en Vercel: `gestor-app` (si importás desde la web).

### Checklist (primera vez, PowerShell)

1. **Cuenta:** [vercel.com](https://vercel.com) con GitHub, plan Hobby.
2. **Token:** [vercel.com/account/tokens](https://vercel.com/account/tokens) → crear `github-actions-gestor-app` → pegar en `gestor-app/.env.local` como `VERCEL_TOKEN=` (no commitear, no pegar en chat).
3. **Enlazar proyecto** (desde `gestor-app/`):

```powershell
cd gestor-app
$env:VERCEL_TOKEN = (Get-Content .env.local | Where-Object { $_ -match '^VERCEL_TOKEN=' }) -replace '^VERCEL_TOKEN=',''
npx vercel@latest project add gestor-flujos-prototipo --token $env:VERCEL_TOKEN
npx vercel@latest link --yes --project gestor-flujos-prototipo --token $env:VERCEL_TOKEN
npx vercel@latest git disconnect --yes --token $env:VERCEL_TOKEN
```

4. **Variables en Vercel** (Settings → Environment Variables → **Production**):

| Variable | Notas |
|----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Igual que local |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable / anon (nombre exacto del código) |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret de Supabase; obligatoria para API |
| `SESSION_SECRET` | ≥32 caracteres; sin ella login 503 en prod |
| `APP_PUBLIC_URL` | Tras el 1.er deploy: `https://….vercel.app` |

**No** definas en Vercel: `GESTOR_FORCE_MEMORY_DB`, `GESTOR_ALLOW_DEMO_KEYS`.

Alternativa CLI: `printf` o pipe a `npx vercel env add <NAME> production --token $env:VERCEL_TOKEN`.

5. **Atajo (pasos 3–5):** desde la raíz del repo, con `VERCEL_TOKEN` y Supabase en `.env.local`:

```powershell
.\scripts\vercel-publish-setup.ps1
```

6. **Secrets en GitHub** (manual, si no usás el script):

```powershell
cd ..
$token = (Get-Content gestor-app\.env.local | Where-Object { $_ -match '^VERCEL_TOKEN=' }) -replace '^VERCEL_TOKEN=',''
$proj = Get-Content gestor-app\.vercel\project.json | ConvertFrom-Json
$token | gh secret set VERCEL_TOKEN
gh secret set VERCEL_ORG_ID --body $proj.orgId
gh secret set VERCEL_PROJECT_ID --body $proj.projectId
```

7. **Deploy:** GitHub → Actions → **Deploy Vercel (gestor-app)** → Run workflow. O local: `..\scripts\gestor.ps1 vercel -Production -Force`.

8. **Verificar:** `GET https://<dominio>/api/health` → `supabaseConfigured: true`; login con usuario de `app_users` en Supabase.

### Plantilla `.env.local` (copiar a mano)

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SESSION_SECRET=
VERCEL_TOKEN=
```

`vercel.json` define `installCommand` y `buildCommand`.

---

## 7. Datos iniciales

Tras el primer deploy:

- **UI:** http://localhost:3000/datos → «Importar testing-bootstrap»
- **API:** `POST /api/data/import` con `{ "useTestingBootstrap": true }`
- **CLI:** `npm run import:testing`

Usuario de prueba (tras import): `luna` / `1234`.

---

## 8. Integración con otros sistemas

- Documentación viva en la app: **`/integracion`**
- Contrato: REST JSON bajo `/api/*`
- Autenticación actual: cookie de sesión tras `POST /api/auth/login` (usuarios en tabla `app_users`)

---

## 9. CI

Workflow [`.github/workflows/build-gestor-app.yml`](../.github/workflows/build-gestor-app.yml): compila en cada push que toque `gestor-app/`.

---

## E2E y galería de casos de uso

```powershell
.\scripts\gestor.ps1 e2e
```

O en `gestor-app/`: `npm run test:e2e`. Videos en `public/e2e-replays/`. Galería: **http://localhost:3000/e2e**. Detalle: [`e2e/README.md`](e2e/README.md).

---

## Relación con el prototipo HTML

El mock en GitHub Pages (`prototipo/`) es referencia visual; **esta app** es el producto desplegable. No comparten `localStorage` con Pages; usá import/export o Supabase.
