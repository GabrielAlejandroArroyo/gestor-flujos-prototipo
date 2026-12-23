# 0008. RLS de lectura por `client_id` en el JWT

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Issue:** #49

## Contexto

Las políticas abiertas de desarrollo permitían leer cualquier fila si alguien recuperaba acceso directo a PostgREST con un rol sujeto a RLS. La app sigue filtrando con `service_role` (ADR 0002); ese rol en Supabase **no** está sujeto a RLS.

## Decisión

Migración `rls_tenant_read`: políticas `FOR SELECT` exigen `client_id` (o `clients.id`) igual al claim `client_id` del JWT (`gestor_jwt_client_id()`). Las operaciones de escritura siguen con políticas permisivas hasta el issue #50.

`anon` y `authenticated` siguen sin grants sobre tablas (#32, #46).

## Alternativas descartadas

- **Depender solo de RLS con `service_role`:** ese rol bypassa políticas; no reemplaza el filtro en la app.
- **Cerrar escritura en el mismo paso:** el épica separa leer (#49) y cambiar (#50).

## Consecuencias

- Un atajo de lectura con JWT acotado a un tenant no devuelve filas de otro.
- La app Next.js no cambia hasta que use un JWT con `client_id` para consultas directas a la API de datos; el aislamiento visible en pantalla sigue en el servidor de la app.
- Issue #50 sustituirá políticas de escritura abiertas.