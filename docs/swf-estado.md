# Estado SWF — gestor-flujos-prototipo

> Generado: 2026-12-22 · Épica [#34](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/issues/34)

## Resumen

**Milestone M1 · Dejar la app segura y con respaldos reales:** completado (5/5 issues cerrados, integrados en `main`).

| Issue | Título | PR |
|-------|--------|-----|
| #29 | Actualizar base web segura | [#35](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/35) |
| #30 | Sesión + claves demo apagadas | [#36](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/36) |
| #31 | Seed de prueba + import seguro | [#37](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/37) |
| #32 | Cerrar anon en PostgREST | [#38](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/38) |
| #39 | Hotfix grants `service_role` | [#40](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/40) |
| #33 | Respaldos reales por cliente | [#41](https://github.com/GabrielAlejandroArroyo/gestor-flujos-prototipo/pull/41) |

**Rama principal:** `main` @ `4e19d0c` (export Supabase).

## Listo cuando (épica) — cumplido

1. La API usa solo `SUPABASE_SERVICE_ROLE_KEY` en servidor; la publishable no lee tablas (401).
2. Login con cookie firmada (`SESSION_SECRET`); claves demo y seed de prueba bloqueados fuera de tests.
3. E2E en memoria (`GESTOR_FORCE_MEMORY_DB`); import rechaza datos de otro cliente.
4. **Datos:** export lee Supabase tras reinicio; import persiste por tenant (validado en gate «Esto anda»).

## Publicación

| Destino | Estado |
|---------|--------|
| **Mock HTML** | GitHub Pages — workflow `Deploy GitHub Pages` |
| **Gestor App (Next.js)** | Vercel — workflow `deploy-vercel.yml` (tras secrets en GitHub) |

### Vercel — primera vez (humano)

1. Token en `gestor-app/.env.local`: `VERCEL_TOKEN=…` (no commitear).
2. Proyecto Vercel con **Root Directory** `gestor-app`.
3. Variables en Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET` (≥32 chars). Sin `GESTOR_FORCE_MEMORY_DB` ni `GESTOR_ALLOW_DEMO_KEYS`.
4. GitHub secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (desde `.vercel/project.json` tras `vercel link`).
5. Migraciones Supabase aplicadas (`grant_service_role`, `revoke_anon`, etc.).

Comandos locales: `.\scripts\gestor.ps1 vercel` (preview) o `-Production`.

## Próximo paso sugerido

- Hallazgos **no críticos** de la auditoría (fuera de alcance M1).
- RLS / revocar rol `authenticated` si algún día se habilita Supabase Auth signup.
- Nueva épica si se pide producto en Pages + datos compartidos mock vs app.

## Repo y método

- Tipo: `una-persona` (`swf.json`).
- Kit SWF: `.cursor/` (skills/comandos en repo tras actualizar `.gitignore`).
- `AGENTS.md` + `opencode.jsonc` en raíz para agentes.