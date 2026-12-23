# 0010. Aislamiento por sesión en la app (gate E2E)

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Issue:** #51

## Contexto

Los issues #48–#50 cubren columna `client_id`, persistencia en base y RLS en Postgres. Falta un gate explícito de que **usar la app con login** sigue mostrando y exportando solo el tenant de la sesión.

## Decisión

Suite `e2e/app-tenant-session.spec.ts` (fixture dos clientes): login A → datos de A; logout → login B → datos de B; `GET /api/data/export` como A no incluye flujos ni `clientId` de B; catálogo en UI repite el mismo criterio.

## Alternativas descartadas

- **Solo reutilizar `client-isolation.spec.ts` sin issue dedicado:** no deja un artefacto trazable al “listo cuando” del #51 ni prueba export por API.

## Consecuencias

- Regresiones de filtro en servidor o export se detectan en CI.
- No reemplaza RLS ni el filtro con `service_role`; es la capa que ve el usuario en pantalla.
- Milestone M1 queda cerrado en app + atajo DB cuando #49–#51 están integrados.