# 0002. El aislamiento vive en la app, no en las políticas de la base

- **Estado:** Aceptada
- **Fecha:** 2026-12-18
- **Issue:** #9

## Contexto
La sesión es una cookie de la app. La base, cuando está configurada, sigue con políticas abiertas de desarrollo. El cliente de Supabase usa una clave de servicio.

## Decisión
Quien entra solo ve lo de su cliente porque el acceso a datos filtra en el servidor de la app. Las políticas de la base no cambian en este paso.

## Alternativas descartadas
- **Cerrar las políticas ahora:** la sesión no es un usuario de Supabase, así que la base no sabe qué cliente está mirando.

## Consecuencias
- El filtro acompaña la cookie actual.
- Antes de publicar con una base real hay que cerrar esas políticas en un paso aparte.
- **Actualización (#32):** el acceso directo a la Data API con rol `anon` está revocado (migración `revoke_anon_data_api`); el aislamiento por tenant sigue en la app con `service_role`; las políticas RLS abiertas no son alcanzables por `anon`.
