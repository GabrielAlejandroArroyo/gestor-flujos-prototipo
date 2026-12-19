# 0003. El reporte filtra por cliente en auditoría e instancias

- **Estado:** Aceptada
- **Fecha:** 2026-12-19
- **Issue:** #14

## Contexto
El reporte debe mostrar instancias terminadas y cambios de maestros solo del cliente de la sesión. La auditoría no tenía `client_id`; el filtro por usuario o `ref_id` fallaba con tipos de flujo y filas huérfanas.

## Decisión
Las filas de `master_audit` guardan `client_id`. El listado de auditoría y de instancias filtra en la app (ADR 0002). La pantalla `/reporte` consume esas APIs ya acotadas.

## Alternativas descartadas
- **Seguir filtrando solo por `user_id` / `ref_id`:** no cubre tipos de flujo ni borrados.
- **Duplicar datos en un reporte materializado:** innecesario para el prototipo.

## Consecuencias
- Un cliente no ve instancias ni auditoría de otro.
- Hace falta la migración `20251219000200_master_audit_client_id.sql` en bases existentes.
