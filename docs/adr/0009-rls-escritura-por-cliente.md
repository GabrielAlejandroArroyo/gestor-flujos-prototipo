# 0009. RLS de escritura por `client_id` en el JWT

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Issue:** #50

## Contexto

Las políticas de lectura (#49) dejaron INSERT/UPDATE/DELETE permisivos (`with check (true)`). Un acceso directo a PostgREST con JWT de un tenant podía modificar filas de otro si se reabrieran grants.

## Decisión

Migración `rls_tenant_write`: reemplazar políticas de escritura abiertas por `INSERT`/`UPDATE`/`DELETE` acotados al mismo `gestor_jwt_client_id()` que la lectura. `UPDATE` exige coincidencia en `USING` y `WITH CHECK` para impedir mover filas a otro cliente.

## Alternativas descartadas

- **Un solo migration con lectura y escritura:** el épica separó #49 y #50 para revisar y desplegar por partes.

## Consecuencias

- RLS bloquea DML cruzado para roles sujetos a políticas con JWT acotado.
- `service_role` de la app sigue bypassando RLS; el servidor Next.js mantiene el filtro obligatorio (ADR 0002).
- Issue #51 cubre regresión de la app en pantalla, no solo atajo a Postgres.