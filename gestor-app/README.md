# Gestor de Flujos — App

Plataforma Next.js para diseño BPMN, ejecución de instancias, maestros y auditoría, con backend Supabase.

## Inicio rápido

Desde la **raíz del repo** (recomendado):

```powershell
.\scripts\gestor.ps1 env-init
.\scripts\gestor.ps1 dev -Install
```

O manualmente en `gestor-app/`:

```powershell
copy .env.example .env
npm ci
npm run dev
```

Abrir http://localhost:3000 · Integración: http://localhost:3000/integracion

## Docker

```powershell
..\scripts\gestor.ps1 env-init   # o copiar .env.example a .env y definir SESSION_SECRET (>= 32 caracteres)
docker compose up -d --build
```

Detalle completo: **[DEPLOY.md](./DEPLOY.md)**

## Variables

| Variable | Para qué | Dónde se consigue |
|----------|----------|-------------------|
| `SESSION_SECRET` | Firma privada de la cookie de sesión (obligatoria en producción, mínimo 32 caracteres) | Generada por `.\scripts\gestor.ps1 env-init` o cadena aleatoria propia |
| `NEXT_PUBLIC_SUPABASE_URL` | Dirección del proyecto Supabase (**obligatoria** en local y producción) | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave publicable (legacy; no usa el servidor para leer/escribir datos) | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta del servidor (**obligatoria** junto con la URL; nunca al navegador ni a Git). Sin ambas, la API falla al acceder a datos (no hay modo memoria silencioso). | Supabase → Project Settings → Secret keys |
| `APP_PUBLIC_URL` | URL pública opcional de la app | Vacía en local o URL HTTPS en Vercel |
| `GESTOR_ALLOW_DEMO_KEYS` | Habilita claves API fijas de muestra solo en pruebas automatizadas (`1` en Playwright; no activar en producción) | Solo suite E2E (`playwright.config.ts`) |
| `GESTOR_FORCE_MEMORY_DB` | Con `1`, ignora Supabase y usa la base en memoria; también habilita la carga de datos de prueba (nunca en producción). Las pruebas automáticas lo activan para no escribir en la base real. **No configurarla en Vercel.** | Solo suite E2E (`playwright.config.ts`) |

## Estructura

| Ruta | Descripción |
|------|-------------|
| `/` | Catálogo de flujos (con Supabase vacío no se inserta ningún flujo de ejemplo; usá **Nuevo** o importá datos) |
| `/diseno/[flowId]` | Canvas React Flow |
| `/gestion` | Instancias y resolución de tareas |
| `/maestros` | Tipos, entidades, maestros |
| `/reporte` | Auditoría |
| `/datos` | Import / export |
| `/integracion` | Health, API y ejemplos curl |

## Stack

- Next.js 16 · React 19 · TypeScript
- Supabase (Postgres + RLS dev)
- `@xyflow/react` (diagrama)

## Publicar

**Deploy:** vercel (root del proyecto en Vercel: `gestor-app`).

**App publicada:** https://gestor-flujos-prototipo.vercel.app

- Cada integración a `main` dispara [`.github/workflows/deploy-vercel.yml`](../.github/workflows/deploy-vercel.yml) si están los secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- Manual: `..\scripts\gestor.ps1 vercel -Production` (cuenta personal).

Estado del método SWF: [`../docs/swf-estado.md`](../docs/swf-estado.md).

## Licencia / despliegue

Repo personal; ver [`../DESPLIEGUE.md`](../DESPLIEGUE.md) y [`../PLATINO.md`](../PLATINO.md).
