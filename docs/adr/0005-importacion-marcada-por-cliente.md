# 0005. Importación de respaldo marcada por cliente y rechazo ante dueño ajeno

- **Estado:** Aceptada
- **Fecha:** 2026-12-21
- **Issue:** #31

## Contexto
Al importar un respaldo desde `POST /api/data/import`, el archivo JSON puede omitir `client_id` (como hace la exportación actual) o traer identificadores, usuarios o tokens que ya pertenecen a otro cliente o a registros sin dueño. Además, mezclar la importación con la copia en memoria de todos los clientes podía sobrescribir filas ajenas en Supabase.

## Decisión
Toda importación de un usuario autenticado ignora cualquier `client_id` del archivo, marca cada fila entrante con el `client_id` de la sesión (`stampClient`) y comprueba antes de escribir si algún identificador, referencia padre o clave única pertenece a otro dueño (`findForeignOwnership`). Si hay conflicto, rechaza el pedido entero con `409` sin escribir nada; si pasa, persiste únicamente la porción de ese cliente sin tocar la tabla `clients` (`importClientAppState`).

## Alternativas descartadas
- **Confiar en el `client_id` del archivo y filtrar:** rompe la reimportación de respaldos propios que no incluyen `client_id` y no frena colisiones por `id` o claves únicas.
- **Descartar en silencio las filas ajenas:** oculta respaldos manipulados o corruptos y deja importaciones incompletas sin aviso claro.

## Consecuencias
- Ningún cliente puede pisar ni apropiarse de registros de otro cliente mediante una importación.
- El próximo paso de respaldos reales por cliente (#33) reutiliza esta misma validación y persistencia por cliente.
- Las escrituras en Supabase siguen haciéndose tabla por tabla sin una única transacción SQL.
