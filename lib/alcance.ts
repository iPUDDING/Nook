/**
 * Lo que esta app **no** hace, con el motivo.
 *
 * El informe comparativo contra la app de referencia cierra con ocho funciones que
 * no se pueden entregar en una app local sin servidor ni tiendas. La decisión de
 * la ola 48 es que eso no viva sólo en un `.md` al lado del código: se declara
 * **dentro** del producto, en un panel, para que quien lo abra sepa qué está
 * comprando (y qué no) sin leer un informe.
 *
 * Cada entrada dice tres cosas: qué es, qué haría falta para tenerlo y qué hay en
 * su lugar —si hay algo—. Nada de «próximamente»: si no está, no está.
 */
export interface LimiteDelAlcance {
  /** número del informe comparativo, para poder ir y venir */
  informe: string;
  icono: string;
  titulo: string;
  /** qué se llevaría tener esto de verdad */
  falta: string;
  /** lo que sí hay, si hay algo */
  enSuLugar?: string;
}

export const LIMITES_DEL_ALCANCE: LimiteDelAlcance[] = [
  {
    informe: "#24",
    icono: "🗺️",
    titulo: "Mapas con direcciones",
    falta:
      "Geocodificar direcciones y dibujar calles pide un servicio externo (Google Maps, Mapbox) con clave y cuota: la app no puede resolverlo sin red ni sin cuenta.",
    enSuLugar: "Se pueden pegar coordenadas o un enlace y abrirlo fuera; lo que no hay es el mapa adentro.",
  },
  {
    informe: "#35",
    icono: "🔐",
    titulo: "Permisos por fila y por columna",
    falta:
      "Los permisos de esta app son por página y por equipo, y se aplican en el navegador. Bajar el permiso a una fila o a una columna necesita un servidor que filtre antes de mandar los datos: acá los datos ya están en tu equipo.",
  },
  {
    informe: "#43",
    icono: "🚨",
    titulo: "Incidentes y estado de servicio",
    falta:
      "Un panel de incidentes con severidades, post-mortems y notificaciones pide un servicio que reciba los avisos y avise a otros.",
    enSuLugar: "Las bases de datos, plantillas y automatizaciones alcanzan para llevar el registro a mano.",
  },
  {
    informe: "#48",
    icono: "🌐",
    titulo: "Publicar como sitio en un dominio",
    falta:
      "Dominio propio, búsqueda, métricas de visitas y enlaces que caducan piden hosting, DNS y un servidor sirviendo la página.",
    enSuLugar:
      "«Compartir → Descargar» produce un HTML autónomo que se abre en cualquier navegador y se sube a donde quieras.",
  },
  {
    informe: "#49",
    icono: "📝",
    titulo: "Formularios y encuestas que reciben respuestas",
    falta:
      "Recibir respuestas de otras personas pide un endpoint público que escriba en la base; sin servidor no hay a quién mandarle el formulario.",
    enSuLugar: "La vista «Formulario» de una base se usa en pantalla y se completa a mano.",
  },
  {
    informe: "#52",
    icono: "👀",
    titulo: "Revisión y aprobación de documentos",
    falta:
      "Un flujo de revisión con aprobadores, bloqueos y firmas necesita identidad verificada del lado del servidor: acá el «miembro activo» se elige a mano y no se puede custodiar.",
    enSuLugar: "Los comentarios con hilo, las menciones y el historial de versiones cubren el ida y vuelta.",
  },
  {
    informe: "#55",
    icono: "🔌",
    titulo: "API pública e integraciones",
    falta:
      "Una API para que otros programas lean y escriban el workspace pide autenticación, límites de uso y un proceso que corra siempre.",
    enSuLugar: "El respaldo JSON completo y los formatos abiertos de exportación e importación permiten mover todo.",
  },
  {
    informe: "#57",
    icono: "💬",
    titulo: "Mensajería y chat del equipo",
    falta:
      "Un chat en tiempo real pide servidor, presencia y notificaciones: es otra aplicación, no una pantalla más.",
    enSuLugar: "Los comentarios y las menciones sobre cada bloque.",
  },
];

/** Cuántas son, para los textos que presumen de transparencia. */
export const LIMITES_TOTAL = LIMITES_DEL_ALCANCE.length;
