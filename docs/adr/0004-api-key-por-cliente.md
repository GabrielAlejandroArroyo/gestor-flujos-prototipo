# 0004. Herramientas externas entran con una clave por cliente

- **Estado:** Aceptada
- **Fecha:** 2026-12-19
- **Issue:** #16

## Contexto
Otra herramienta debe consultar o iniciar un flujo sin usar la pantalla ni la cookie de sesión. El aislamiento sigue viviendo en la app (ADR 0002).

## Decisión
Cada cliente puede tener claves de API. La herramienta envía la clave en `Authorization: Bearer` o `X-Api-Key`. El servidor resuelve el `client_id` de la clave y filtra flujos e instancias igual que con la sesión. Las rutas de consulta e inicio aceptan sesión o clave; el resto sigue pidiendo sesión.

## Alternativas descartadas
- **Solo documentar curl con cookie de login:** no sirve para una herramienta de máquina.
- **Cerrar políticas RLS ahora:** la clave no es un usuario de Supabase; el filtro sigue en la app.

## Consecuencias
- Una clave de un cliente no ve datos de otro.
- Hace falta la migración `client_api_keys` cuando la base esté configurada.
- En el prototipo las claves se guardan en claro, como las contraseñas mock.
