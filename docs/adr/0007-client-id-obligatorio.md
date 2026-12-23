# 0007. Cada fila de negocio lleva client_id obligatorio

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Issue:** #48

## Contexto
El aislamiento entre clientes vive en la app (ADR 0002). Casi todas las tablas ya tenían `client_id`. Las instancias no. Los datos demo del segundo cliente apuntaban a filas del primero. Las políticas por tenant llegan en issues posteriores; necesitan una columna confiable.

## Decisión
Toda fila de negocio lleva `client_id` obligatorio. Una instancia usa el cliente de su flujo; la base lo garantiza con una clave foránea compuesta `(flow_id, client_id)`. Las referencias que cruzan clientes se reparan; no se completa un cliente faltante con el cliente por defecto.

## Alternativas descartadas
- **Sacar el cliente de la instancia del flujo en cada consulta:** un escritor descuidado deja filas sin dueño.
- **Trigger que rellena `client_id`:** esconde escritores rotos.
- **Políticas RLS sin columna en instancias:** no cumple la restricción «RLS por client_id».

## Consecuencias
- Las políticas por `client_id` (#49–#51) pueden leer la misma columna en todas las tablas de negocio.
- El código viejo no puede crear instancias hasta aplicar la migración; el código nuevo la necesita.
- Quedan costos aceptados: el backup por cliente puede cortar a 1000 instancias; algunas copias demo pueden apuntar a una generación anterior del mismo cliente; el script `import-mock-to-supabase.mjs` sigue sin enviar `client_id`.
