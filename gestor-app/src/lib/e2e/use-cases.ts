/**
 * Catálogo de casos de uso E2E.
 * Fuente única: Playwright (título UC-*) y la página /e2e.
 */

export type UserPersona =
  | "visitante"
  | "analista"
  | "operador"
  | "administrador"
  | "integrador";

export interface UseCaseDefinition {
  id: string;
  title: string;
  persona: UserPersona;
  personaLabel: string;
  route: string;
  perspective: string;
  steps: string[];
  expected: string;
  spec: string;
}

export const PERSONA_LABELS: Record<UserPersona, string> = {
  visitante: "Visitante",
  analista: "Analista de procesos",
  operador: "Operador de actividades",
  administrador: "Administrador de datos",
  integrador: "Integrador / DevOps",
};

export const USE_CASES: UseCaseDefinition[] = [
  {
    id: "UC-NAV-MENU",
    title: "Recorrer el menú de trabajo",
    persona: "visitante",
    personaLabel: PERSONA_LABELS.visitante,
    route: "/",
    perspective:
      "Entré a la app y quiero entender qué módulos hay. Recorro el menú lateral como lo haría el primer día.",
    steps: [
      "Abrir el catálogo de flujos",
      "Ir a Catálogo de actividades",
      "Ir a Gestión, Maestros, Reporte, Datos, Integración y Login",
    ],
    expected: "Cada pantalla muestra su título y el menú queda activo en la ruta.",
    spec: "e2e/nav.spec.ts",
  },
  {
    id: "UC-NAV-THEME",
    title: "Alternar tema claro y oscuro",
    persona: "visitante",
    personaLabel: PERSONA_LABELS.visitante,
    route: "/",
    perspective:
      "La pantalla me cansa de noche. Cambio el tema y espero que la app recuerde mi preferencia.",
    steps: ["Pulsar el botón de tema en el header", "Verificar data-theme en el documento"],
    expected: "El tema cambia entre dark y light.",
    spec: "e2e/nav.spec.ts",
  },
  {
    id: "UC-NAV-ACTIVIDADES",
    title: "Abrir el catálogo de actividades",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/catalogo/actividades",
    perspective:
      "Busco actividades reutilizables para armar un flujo. Quiero ver el catálogo del cliente.",
    steps: ["Entrar a Catálogo de actividades desde el diseñador"],
    expected: "Se ve el título «Catálogo de actividades» y el texto de reutilizar.",
    spec: "e2e/nav.spec.ts",
  },
  {
    id: "UC-ACTIVIDADES-LISTA",
    title: "Ver actividades del cliente en el catálogo",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/catalogo/actividades",
    perspective:
      "Entro al catálogo de actividades y quiero ver las del cliente, no un aviso de que falta portarlas.",
    steps: ["Iniciar sesión", "Ir a Catálogo de actividades", "Leer la tabla"],
    expected: "Hay filas de actividades del cliente (p. ej. User Task) sin placeholder de portar.",
    spec: "e2e/actividades.spec.ts",
  },
  {
    id: "UC-ACTIVIDADES-BUSCAR",
    title: "Buscar actividades por texto",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/catalogo/actividades",
    perspective: "Tengo muchas actividades. Filtro por nombre para encontrar la que necesito.",
    steps: ["Abrir el catálogo", "Escribir en Buscar"],
    expected: "La tabla muestra la actividad que coincide con el texto.",
    spec: "e2e/actividades.spec.ts",
  },
  {
    id: "UC-ACTIVIDADES-REUSE",
    title: "Usar una actividad en un flujo borrador",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/catalogo/actividades",
    perspective:
      "Elijo una actividad ya definida y la pongo en un borrador. Al abrir el diseñador tiene que estar.",
    steps: [
      "Crear un borrador",
      "Ir al catálogo de actividades",
      "Elegir el borrador destino",
      "Pulsar Usar en borrador",
      "Abrir el borrador",
    ],
    expected: "El borrador persiste con la actividad agregada.",
    spec: "e2e/actividades.spec.ts",
  },
  {
    id: "UC-ISO-ACTIVIDADES",
    title: "Otro cliente no ve mis actividades",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/api/activities",
    perspective:
      "Las actividades de mi cliente son mías. Otro cliente no debe listarlas ni reutilizarlas.",
    steps: [
      "Como tenant A: listar actividades de Flujo exclusivo A",
      "Como tenant B: listar actividades",
    ],
    expected: "Tenant B no ve nodos ni nombres del flujo exclusivo de A.",
    spec: "e2e/client-isolation.spec.ts",
  },
  {
    id: "UC-LOGIN-OK",
    title: "Iniciar sesión con usuario mock",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/login",
    perspective:
      "Soy Luna. Pongo usuario y clave como en el prototipo y quiero entrar a gestionar actividades.",
    steps: ["Ir a Login", "Completar luna / 1234", "Pulsar Entrar"],
    expected: "Redirige a Gestión de actividades.",
    spec: "e2e/login.spec.ts",
  },
  {
    id: "UC-LOGIN-FAIL",
    title: "Rechazar credenciales inválidas",
    persona: "visitante",
    personaLabel: PERSONA_LABELS.visitante,
    route: "/login",
    perspective:
      "Me equivoco de clave. El sistema no me deja entrar y me lo dice en español.",
    steps: ["Ir a Login", "Completar usuario inexistente", "Pulsar Entrar"],
    expected: "Mensaje de usuario o contraseña incorrectos; no sale de /login.",
    spec: "e2e/login.spec.ts",
  },
  {
    id: "UC-DATOS-IMPORT",
    title: "Importar dataset de testing",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/datos",
    perspective:
      "Levanto un entorno limpio y cargo el bootstrap de testing para trabajar con flujos, maestros y usuarios reales.",
    steps: ["Ir a Datos", "Pulsar Importar testing-bootstrap", "Esperar confirmación"],
    expected: "Mensaje Import OK con conteos de flujos, instancias y maestros.",
    spec: "e2e/datos.spec.ts",
  },
  {
    id: "UC-DATOS-EXPORT",
    title: "Exportar estado en formato mock",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/datos",
    perspective:
      "Quiero llevarme una copia del estado para no perder datos locales o para pasársela a otro entorno.",
    steps: ["Ir a Datos", "Pulsar Exportar JSON"],
    expected: "Se descarga un JSON y aparece confirmación de export.",
    spec: "e2e/datos.spec.ts",
  },
  {
    id: "UC-CATALOGO-LISTA",
    title: "Ver el catálogo de flujos",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/",
    perspective:
      "Abro el diseñador para ver qué flujos hay, en qué estado están y su versión.",
    steps: ["Abrir el inicio", "Esperar la tabla del catálogo"],
    expected: "Tabla con columnas Nombre, Tipo, Estado, Versión y Acciones.",
    spec: "e2e/catalogo.spec.ts",
  },
  {
    id: "UC-CATALOGO-FILTROS",
    title: "Filtrar flujos por texto, estado y tipo",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/",
    perspective:
      "Hay muchos flujos. Filtro por nombre y por estado Listo para encontrar el que quiero versionar.",
    steps: ["Escribir en Buscar", "Elegir estado Listo", "Elegir un tipo si hay opciones"],
    expected: "La tabla se actualiza; los resultados respetan el filtro.",
    spec: "e2e/catalogo.spec.ts",
  },
  {
    id: "UC-CATALOGO-NUEVO",
    title: "Crear un borrador nuevo",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/",
    perspective:
      "Empiezo un flujo desde cero. Elijo el tipo, creo un borrador y caigo en el canvas para dibujarlo.",
    steps: ["Elegir tipo al crear", "Pulsar Nuevo borrador", "Esperar la ruta /diseno/{id}"],
    expected: "Diseñador con el flujo en estado Borrador.",
    spec: "e2e/catalogo.spec.ts",
  },
  {
    id: "UC-DISENO-CANVAS",
    title: "Abrir el canvas React Flow",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/diseno/[flowId]",
    perspective:
      "Abro un flujo existente para ver el diagrama. Si está listo, solo lo consulto.",
    steps: ["Desde el catálogo, Abrir un flujo", "Esperar el canvas"],
    expected: "Se ve el canvas y el nombre del flujo.",
    spec: "e2e/diseno.spec.ts",
  },
  {
    id: "UC-DISENO-VERSIONAR",
    title: "Versionar un flujo listo",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/",
    perspective:
      "El flujo está en producción (Listo). Quiero cambiarlo: versiono y obtengo un borrador editable.",
    steps: ["En un flujo Listo, pulsar Versionar", "Aterrizar en el diseñador del borrador"],
    expected: "Nuevo flujo en Borrador, o mensaje si ya hay borrador en el linaje.",
    spec: "e2e/diseno.spec.ts",
  },
  {
    id: "UC-DISENO-CONFIRMAR",
    title: "Validar al confirmar un borrador incompleto",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/diseno/[flowId]",
    perspective:
      "Intenté publicar un borrador vacío. El sistema me frena con la validación BPMN.",
    steps: ["Abrir un borrador sin nodos en el diseñador", "Pulsar Confirmar"],
    expected: "Error de validación (falta Start Event) y el flujo sigue en borrador.",
    spec: "e2e/diseno.spec.ts",
  },
  {
    id: "UC-GESTION-INICIAR",
    title: "Instanciar un flujo listo",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/gestion",
    perspective:
      "Llega un gasto para aprobar. Elijo el flujo, cargo título y monto, e inicio la instancia.",
    steps: [
      "Iniciar sesión",
      "Ir a Gestión",
      "Elegir Aprobación de gasto",
      "Completar parámetros",
      "Pulsar Iniciar instancia",
    ],
    expected: "Aparece la primera actividad (Revisión del supervisor) en En curso.",
    spec: "e2e/gestion.spec.ts",
  },
  {
    id: "UC-GESTION-ACEPTAR",
    title: "Resolver una user task aceptando",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/gestion",
    perspective:
      "Soy el supervisor. Abro la instancia pendiente y acepto la actividad para que el flujo siga.",
    steps: ["Seleccionar instancia en curso", "Pulsar Aceptar"],
    expected: "La instancia queda Completada y se ve la traza con la decisión.",
    spec: "e2e/gestion.spec.ts",
  },
  {
    id: "UC-GESTION-RECHAZAR",
    title: "Avanzar según decisión de rechazo",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/gestion",
    perspective:
      "El gasto no corresponde. Rechazo la actividad y el flujo toma el camino de rechazo.",
    steps: ["Iniciar instancia", "Pulsar Rechazar"],
    expected: "La instancia queda en Cerradas por rechazo con traza de la decisión.",
    spec: "e2e/gestion.spec.ts",
  },
  {
    id: "UC-GESTION-TRAZA",
    title: "Ver la traza al terminar la instancia",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/gestion",
    perspective:
      "Terminé el circuito y quiero revisar qué pasó: inicio, decisión, automáticas y fin.",
    steps: ["Completar el flujo aceptando", "Abrir la traza", "Reabrir desde Completadas"],
    expected: "La traza muestra inicio, user task, gateway, service task y end event.",
    spec: "e2e/gestion.spec.ts",
  },
  {
    id: "UC-GESTION-TABS",
    title: "Filtrar instancias por estado",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/gestion",
    perspective:
      "Quiero ver lo cerrado, no solo lo pendiente. Paso por Completadas y Cerradas por rechazo.",
    steps: ["Abrir pestaña Completadas", "Abrir Cerradas por rechazo", "Volver a En curso"],
    expected: "Cada pestaña muestra su lista o el vacío correspondiente.",
    spec: "e2e/gestion.spec.ts",
  },
  {
    id: "UC-ISO-INSTANCES",
    title: "Otro cliente no ve ni resuelve mi instancia",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/api/instances",
    perspective:
      "Ejecuté un flujo de mi cliente. Otro cliente no debe listarla ni poder resolverla.",
    steps: [
      "Crear y publicar un flujo en tenant A",
      "Iniciar instancia",
      "Entrar como tenant B",
      "Listar instancias y intentar resolver",
    ],
    expected: "Tenant B no ve la instancia y recibe 404 al resolver.",
    spec: "e2e/client-isolation.spec.ts",
  },
  {
    id: "UC-MAESTROS-LISTA",
    title: "Consultar tipos, entidades y maestros",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/maestros",
    perspective:
      "Reviso el diccionario del negocio: tipos de flujo, entidades y definiciones ABM.",
    steps: ["Ir a Maestros", "Ver las cuatro secciones"],
    expected: "Paneles de tipos, entidades, definiciones y registros visibles.",
    spec: "e2e/maestros.spec.ts",
  },
  {
    id: "UC-MAESTROS-TIPO",
    title: "Agregar un tipo de flujo",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/maestros",
    perspective:
      "Necesito un tipo nuevo para clasificar circuitos. Lo cargo y aparece en la lista.",
    steps: ["Escribir el nombre", "Pulsar Agregar"],
    expected: "El tipo queda listado en Tipos de flujo.",
    spec: "e2e/maestros.spec.ts",
  },
  {
    id: "UC-MAESTROS-ELEGIR-TIPO",
    title: "Elegir un tipo al crear un flujo",
    persona: "analista",
    personaLabel: PERSONA_LABELS.analista,
    route: "/",
    perspective:
      "Creé un tipo en Maestros. Al armar un borrador nuevo quiero elegir ese tipo y verlo en el catálogo.",
    steps: [
      "Crear un tipo de flujo en Maestros",
      "Ir al catálogo",
      "Elegir el tipo en Tipo al crear",
      "Pulsar Nuevo borrador",
      "Volver al catálogo",
    ],
    expected: "El borrador aparece con el tipo elegido.",
    spec: "e2e/maestros.spec.ts",
  },
  {
    id: "UC-MAESTROS-PERSIST",
    title: "Entidad y registro siguen al volver",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/maestros",
    perspective:
      "Cargo una entidad y un registro. Cierro la pantalla, vuelvo a entrar y tienen que seguir ahí.",
    steps: [
      "Crear entidad",
      "Crear definición ligada a la entidad",
      "Crear registro",
      "Recargar Maestros",
    ],
    expected: "Entidad, definición y registro siguen listados.",
    spec: "e2e/maestros.spec.ts",
  },
  {
    id: "UC-ISO-MAESTROS-CRUD",
    title: "Otro cliente no ve mis maestros cargados",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/api/flow-types",
    perspective:
      "Cargué tipos, entidades y registros de mi cliente. Otro cliente no debe verlos al listar.",
    steps: [
      "Crear tipo, entidad, definición y registro como tenant A",
      "Entrar como tenant B",
      "Listar flow-types, entities, definitions y records",
    ],
    expected: "Tenant B no ve ninguno de esos maestros.",
    spec: "e2e/client-isolation.spec.ts",
  },
  {
    id: "UC-REPORTE-AUDIT",
    title: "Leer la auditoría de maestros",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/reporte",
    perspective:
      "Alguien tocó un maestro. Voy al reporte para ver quién, cuándo y qué cambió.",
    steps: ["Entrar", "Ir a Reporte", "Leer la tabla de cambios en maestros"],
    expected: "Tabla con Fecha, Usuario, Área, Acción y Detalle.",
    spec: "e2e/reporte.spec.ts",
  },
  {
    id: "UC-REPORTE-INSTANCIA",
    title: "Ver una instancia terminada en el reporte",
    persona: "operador",
    personaLabel: PERSONA_LABELS.operador,
    route: "/reporte",
    perspective:
      "Terminé una instancia en Gestión. Quiero confirmar que el reporte la lista.",
    steps: [
      "Iniciar y completar un flujo en Gestión",
      "Ir a Reporte",
      "Buscar la instancia terminada",
    ],
    expected: "La instancia aparece en «Instancias terminadas» con estado Completada.",
    spec: "e2e/reporte.spec.ts",
  },
  {
    id: "UC-REPORTE-MAESTRO",
    title: "Ver un cambio de maestro en el reporte",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/reporte",
    perspective:
      "Creé un tipo de flujo. Quiero ver ese alta reflejada en el reporte de cambios.",
    steps: ["Crear un tipo en Maestros", "Ir a Reporte", "Leer la fila de auditoría"],
    expected: "El cambio aparece con área Tipo de flujo y acción Alta.",
    spec: "e2e/reporte.spec.ts",
  },
  {
    id: "UC-REPORTE-ISO",
    title: "El reporte de otro cliente no mezcla mis datos",
    persona: "administrador",
    personaLabel: PERSONA_LABELS.administrador,
    route: "/api/master-audit",
    perspective:
      "Operé instancias y maestros en mi cliente. Otro cliente no debe verlos en su reporte.",
    steps: [
      "Como tenant A: crear tipo, completar instancia",
      "Como tenant B: listar auditoría e instancias",
    ],
    expected: "Tenant B no ve el tipo ni la instancia de A.",
    spec: "e2e/reporte.spec.ts",
  },
  {
    id: "UC-EXT-QUERY",
    title: "Consultar un flujo con clave de API",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/api/flows/flow_exclusive_a",
    perspective:
      "Mi herramienta tiene permiso del cliente. Consulto el flujo y recibo el estado sin abrir la pantalla.",
    steps: [
      "Enviar GET /api/flows/{id} con Authorization Bearer de la clave del cliente",
      "Leer id, nombre y status en la respuesta",
    ],
    expected: "200 con el flujo del cliente y su estado.",
    spec: "e2e/api-externa.spec.ts",
  },
  {
    id: "UC-EXT-START",
    title: "Iniciar una instancia desde afuera",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/api/engine/start",
    perspective:
      "Disparo el flujo con la clave. El operador del cliente debe ver la instancia en su gestión.",
    steps: [
      "POST /api/engine/start con la clave del cliente",
      "Entrar como usuario del mismo cliente",
      "Listar /api/instances",
    ],
    expected: "La instancia creada aparece en la gestión del cliente.",
    spec: "e2e/api-externa.spec.ts",
  },
  {
    id: "UC-EXT-DENY",
    title: "Rechazar herramienta sin permiso",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/api/flows/flow_exclusive_a",
    perspective:
      "Si no tengo clave, o tengo la de otro cliente, no debo ver datos de ese cliente.",
    steps: [
      "GET sin clave → 401",
      "GET con clave de otro cliente → 404 o listado sin ese flujo",
    ],
    expected: "Sin permiso no hay datos del cliente ajeno.",
    spec: "e2e/api-externa.spec.ts",
  },
  {
    id: "UC-INTEGRA-HEALTH",
    title: "Ver el estado del servicio",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/integracion",
    perspective:
      "Antes de enganchar otro sistema, abro Integración y confirmo que el health responde.",
    steps: ["Ir a Integración", "Leer el panel de estado"],
    expected: "Health ok y flag de Supabase configurado o memoria volátil.",
    spec: "e2e/integracion.spec.ts",
  },
  {
    id: "UC-INTEGRA-API",
    title: "Consultar el contrato REST",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/integracion",
    perspective:
      "Necesito las rutas para el motor, flujos, clave de API y login. Las copio de la tabla y del ejemplo curl.",
    steps: [
      "Bajar hasta API REST",
      "Ver grupos Motor, Flujos, Maestros y Sesión",
      "Ver panel de clave de API",
    ],
    expected: "Tablas de endpoints, panel de API key y bloque curl visibles.",
    spec: "e2e/integracion.spec.ts",
  },
  {
    id: "UC-API-HEALTH",
    title: "Probe HTTP de health",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/api/health",
    perspective:
      "El balanceador o Docker me pega a /api/health. Tiene que devolver 200 y status ok.",
    steps: ["GET /api/health"],
    expected: "JSON status=ok, service=gestor-app.",
    spec: "e2e/api.spec.ts",
  },
  {
    id: "UC-API-FLOWS",
    title: "Listar flujos por API",
    persona: "integrador",
    personaLabel: PERSONA_LABELS.integrador,
    route: "/api/flows",
    perspective:
      "Otro sistema pide el catálogo. Llamo GET /api/flows y recibo el array.",
    steps: ["GET /api/flows"],
    expected: "200 con { flows: [...] }.",
    spec: "e2e/api.spec.ts",
  },
  {
    id: "UC-E2E-GALERIA",
    title: "Abrir la galería de casos de uso",
    persona: "visitante",
    personaLabel: PERSONA_LABELS.visitante,
    route: "/e2e",
    perspective:
      "Quiero ver todos los casos de uso y, si ya corrieron los tests, los videos de cada recorrido.",
    steps: ["Ir a Casos de uso", "Ver las tarjetas por persona"],
    expected: "Listado de todos los UC con perspectiva de usuario.",
    spec: "e2e/galeria.spec.ts",
  },
];

export function getUseCase(id: string): UseCaseDefinition | undefined {
  return USE_CASES.find((uc) => uc.id === id);
}

export function groupUseCasesByPersona(): Array<{
  persona: UserPersona;
  label: string;
  items: UseCaseDefinition[];
}> {
  const order: UserPersona[] = [
    "visitante",
    "analista",
    "operador",
    "administrador",
    "integrador",
  ];
  return order.map((persona) => ({
    persona,
    label: PERSONA_LABELS[persona],
    items: USE_CASES.filter((uc) => uc.persona === persona),
  }));
}
