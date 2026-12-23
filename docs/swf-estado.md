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
| **Gestor App (Next.js)** | https://gestor-flujos-prototipo.vercel.app — workflow `deploy-vercel.yml` |

### Vercel — primera vez (humano)

Checklist numerado en **[gestor-app/DEPLOY.md §6 Vercel](../gestor-app/DEPLOY.md#6-vercel)** (token → link → env en Vercel → secrets GitHub → Actions).

Plantilla `.env.local`: ver bloque al final de **DEPLOY.md §6**. Migraciones Supabase aplicadas antes del deploy.

## Próximo paso sugerido

- Hallazgos **no críticos** de la auditoría (fuera de alcance M1).
- RLS / revocar rol `authenticated` si algún día se habilita Supabase Auth signup.
- Nueva épica si se pide producto en Pages + datos compartidos mock vs app.

## Repo y método

- Tipo: `una-persona` (`swf.json`).
- Kit SWF: `.cursor/` (skills/comandos en repo tras actualizar `.gitignore`).
- `AGENTS.md` + `opencode.jsonc` en raíz para agentes.