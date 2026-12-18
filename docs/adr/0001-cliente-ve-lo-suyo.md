# 0001. Cada cliente tiene sus propios datos

- **Estado:** Aceptada
- **Fecha:** 2026-12-18
- **Issue:** #9

## Contexto
La app Next mostraba los mismos flujos y maestros a cualquier usuario. La épica pide que cada cliente vea solo lo suyo.

## Decisión
Hay una tabla de clientes. Usuarios, flujos y maestros guardan a qué cliente pertenecen. Al entrar, la app solo lee y escribe lo de ese cliente.

## Alternativas descartadas
- **Filtrar solo los flujos:** el pedido también cubre los maestros.
- **Dejar el filtro solo en la pantalla:** las rutas de datos seguirían devolviendo todo.

## Consecuencias
- Un usuario de un cliente no ve los flujos ni los maestros de otro.
- Hace falta una migración cuando la base de Supabase esté configurada.
