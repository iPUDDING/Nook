/**
 * Galería de plantillas (informe #51).
 *
 * Una plantilla es una página **ya armada**: bloques, y a veces una base con sus
 * propiedades y dos filas de ejemplo para que se vea cómo se usa. No es un archivo
 * que se importa: se arma en el momento con ids nuevos, así que aplicar la misma
 * plantilla dos veces da dos páginas independientes.
 *
 * Por qué esto y no «plantillas de workspace»
 * -------------------------------------------
 * Duplicar un workspace entero ya se resuelve con el respaldo JSON (exportar /
 * importar). Lo que faltaba era empezar una página sin la hoja en blanco: eso es
 * esta galería.
 *
 * Regla de contenido: las plantillas traen **estructura y preguntas**, no relleno.
 * Un texto de ejemplo que hay que borrar es peor que un encabezado vacío, porque
 * el vacío se ve como tarea y el relleno se ve como trabajo hecho.
 */

import type { Block, BlockType, Database, Property } from "./types";

export interface ResultadoPlantilla {
  title: string;
  icon: string;
  blocks: Block[];
  database?: Database;
}

export interface Plantilla {
  id: string;
  nombre: string;
  icono: string;
  /** una línea: para qué sirve */
  descripcion: string;
  /** cuántos bloques trae, para la tarjeta */
  armar: (nuevoId: (prefijo: string) => string) => ResultadoPlantilla;
}

/** Bloque suelto con su id nuevo. */
const b = (nuevoId: (p: string) => string, type: BlockType, html: string, extra: Partial<Block> = {}): Block => ({
  id: nuevoId("blk"),
  type,
  html,
  ...extra,
});

/** Base vacía con las propiedades dadas. */
function base(props: Property[], groupBy?: string): Database {
  return {
    properties: props,
    rows: [],
    view: "table",
    groupBy: groupBy ?? props[0]?.id ?? "",
    sorts: [],
    filter: null,
  };
}

export const PLANTILLAS: Plantilla[] = [
  {
    id: "acta",
    nombre: "Acta de reunión",
    icono: "🗣️",
    descripcion: "Temas, decisiones con responsable y acciones con fecha.",
    armar: (nuevoId) => ({
      title: "Acta de reunión",
      icon: "🗣️",
      blocks: [
        b(nuevoId, "paragraph", "<em>Fecha, quiénes y para qué se juntaron.</em>"),
        b(nuevoId, "h2", "Temas"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "h2", "Decisiones"),
        b(nuevoId, "paragraph", "Cada decisión con quién la tomó y por qué:"),
        b(nuevoId, "numbered", ""),
        b(nuevoId, "h2", "Acciones"),
        b(nuevoId, "todo", "Primera acción concreta", { checked: false }),
        b(nuevoId, "todo", "Segunda acción concreta", { checked: false }),
        b(nuevoId, "callout", "Lo que no se decidió también se anota: evita volver a discutirlo.", {
          color: "blue",
        }),
      ],
    }),
  },
  {
    id: "proyecto",
    nombre: "Proyecto",
    icono: "🚀",
    descripcion: "Objetivo, alcance, hitos con fecha y riesgos.",
    armar: (nuevoId) => ({
      title: "Proyecto",
      icon: "🚀",
      blocks: [
        b(nuevoId, "callout", "En una línea: qué cambia para el usuario cuando esto esté listo.", { color: "yellow" }),
        b(nuevoId, "h2", "Alcance"),
        b(nuevoId, "paragraph", "Entra:"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "paragraph", "No entra:"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "h2", "Hitos"),
        b(nuevoId, "table", "", {
          table: {
            header: ["Hito", "Fecha", "Estado"],
            rows: [
              ["", "", ""],
              ["", "", ""],
            ],
          },
        }),
        b(nuevoId, "h2", "Riesgos"),
        b(nuevoId, "paragraph", "Qué podría salir mal, y qué se hace esta semana por las dudas."),
      ],
    }),
  },
  {
    id: "semanal",
    nombre: "Revisión semanal",
    icono: "🗓️",
    descripcion: "Qué pasó, qué se traba y qué es lo importante de la semana que viene.",
    armar: (nuevoId) => ({
      title: "Revisión semanal",
      icon: "🗓️",
      blocks: [
        b(nuevoId, "h2", "Qué salió"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "h2", "Qué se trabó"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "h2", "Tres cosas de la semana que viene"),
        b(nuevoId, "numbered", ""),
        b(nuevoId, "numbered", ""),
        b(nuevoId, "numbered", ""),
        b(nuevoId, "callout", "Si aparecen más de tres prioridades, no hay prioridades.", { color: "red" }),
      ],
    }),
  },
  {
    id: "lectura",
    nombre: "Lista de lectura",
    icono: "📚",
    descripcion: "Base de libros o artículos con autor, estado y fecha de lectura.",
    armar: (nuevoId) => ({
      title: "Lista de lectura",
      icon: "📚",
      blocks: [b(nuevoId, "paragraph", "Lo que querés leer, en orden de ganas y no de culpa.")],
      database: {
        ...base([
          { id: "titulo", name: "Título", type: "title" },
          { id: "autor", name: "Autor", type: "text" },
          {
            id: "estado",
            name: "Estado",
            type: "status",
            options: [
              { id: "leyendo", name: "Leyendo", color: "blue" },
              { id: "pendiente", name: "Pendiente", color: "gray" },
              { id: "leido", name: "Leído", color: "green" },
            ],
          },
          { id: "cuando", name: "Terminado", type: "date" },
        ], "estado"),
        rows: [
          {
            id: nuevoId("row"),
            cells: { titulo: "Un libro que ya tengas a mano", autor: "", estado: "leyendo" },
            createdAt: Date.now(),
          },
        ],
      },
    }),
  },
  {
    id: "seguimiento",
    nombre: "Seguimiento",
    icono: "📊",
    descripcion: "Base con responsable, estado, fecha y progreso para lo que hay que vigilar.",
    armar: (nuevoId) => ({
      title: "Seguimiento",
      icon: "📊",
      blocks: [b(nuevoId, "paragraph", "Todo lo que hay que mirar seguido, en un solo tablero.")],
      database: {
        ...base([
          { id: "titulo", name: "Asunto", type: "title" },
          { id: "quien", name: "Responsable", type: "person" },
          {
            id: "estado",
            name: "Estado",
            type: "status",
            options: [
              { id: "abierto", name: "Abierto", color: "red" },
              { id: "curso", name: "En curso", color: "blue" },
              { id: "cerrado", name: "Cerrado", color: "green" },
            ],
          },
          { id: "vence", name: "Vence", type: "date" },
        ], "estado"),
        rows: [
          { id: nuevoId("row"), cells: { titulo: "Primer asunto", estado: "abierto" }, createdAt: Date.now() },
        ],
      },
    }),
  },
  {
    id: "wiki",
    nombre: "Página de wiki",
    icono: "🧠",
    descripcion: "Qué es, cómo se usa y qué decisiones están tomadas.",
    armar: (nuevoId) => ({
      title: "Página de wiki",
      icon: "🧠",
      blocks: [
        b(nuevoId, "paragraph", "En dos o tres líneas: qué es esto y para quién."),
        b(nuevoId, "h2", "Cómo se usa"),
        b(nuevoId, "numbered", ""),
        b(nuevoId, "h2", "Decisiones tomadas"),
        b(nuevoId, "paragraph", "Con fecha, para no volver a discutirlas:"),
        b(nuevoId, "bulleted", ""),
        b(nuevoId, "h2", "Preguntas abiertas"),
        b(nuevoId, "bulleted", ""),
      ],
    }),
  },
];

/** Plantilla por id, o `null` si el id no existe. */
export const plantillaPorId = (id: string): Plantilla | null => PLANTILLAS.find((p) => p.id === id) ?? null;

/**
 * Arma una plantilla con ids nuevos.
 *
 * Devuelve `null` si el id no existe, para que quien llame no tenga que comprobar
 * dos veces lo mismo.
 */
export function armarPlantilla(id: string, nuevoId: (prefijo: string) => string): ResultadoPlantilla | null {
  return plantillaPorId(id)?.armar(nuevoId) ?? null;
}
