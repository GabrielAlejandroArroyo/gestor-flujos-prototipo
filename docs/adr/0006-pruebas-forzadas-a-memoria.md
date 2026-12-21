# 0006. Pruebas automáticas forzadas a base en memoria

- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Issue:** #31

## Contexto
En Windows, pasar variables vacías (`NEXT_PUBLIC_SUPABASE_URL=""`) al proceso hijo de Playwright elimina la variable del entorno, haciendo que Next.js cargue `gestor-app/.env.local` y escriba datos de prueba en la base real de Supabase. Además, la carga abierta de datos de prueba (`useTestingBootstrap` y `useE2eTwoClientsFixture`) no debe poder ejecutarse contra una base real ni en producción.

## Decisión
Se introduce la variable explícita `GESTOR_FORCE_MEMORY_DB=1`, activada en `playwright.config.ts` tanto en el proceso de pruebas como en `webServer.env`. Cuando está activa, `isSupabaseConfigured()` devuelve `false` y `createSupabaseServerClient()` devuelve `null`, la preparación global de Playwright aborta si `/api/health` informa Supabase activo, y la carga de semillas de prueba solo se habilita fuera de producción cuando `GESTOR_FORCE_MEMORY_DB=1`.

## Alternativas descartadas
- **Vaciar `NEXT_PUBLIC_SUPABASE_URL` en `playwright.config.ts`:** falla en Windows porque el sistema operativo descarta variables con valor vacío y `@next/env` vuelve a leer `.env.local`.
- **Renombrar `.env.local` manualmente en cada corrida:** depende de recordar un paso manual y puede dejar a la desarrolladora sin su archivo si el proceso se interrumpe.

## Consecuencias
- Correr `npx playwright test` en cualquier computadora local nunca lee ni modifica la base real aunque exista `.env.local`.
- La carga sin sesión de datos de prueba queda apagada por construcción en desarrollo normal y en producción.
- `GESTOR_FORCE_MEMORY_DB` nunca debe configurarse en entornos productivos como Vercel.
