/**
 * Propiedades de base de datos: la lista cerrada de tipos y las reglas de los
 * que se agregaron después (informe #28).
 *
 * Por qué un módulo aparte
 * ------------------------
 * Los tipos nuevos no son «un input más»: cada uno tiene una forma de guardarse
 * en la celda, una forma de mostrarse y una de participar en filtros y orden. Si
 * esas tres cosas vivieran sueltas en `components/Database.tsx`, el mismo dato se
 * interpretaría distinto en la tabla, en el Feed y en el motor de filtros (ya pasó
 * con `archivos`, donde la celda guarda ids y no nombres). Acá está la única
 * definición; la interfaz sólo dibuja.
 *
 * Reglas que se respetan
 * ----------------------
 *  - `CellValue` sigue siendo texto, número, booleano o `null`: ningún tipo nuevo
 *    guarda arreglos ni objetos, así los respaldos viejos y la validación no
 *    cambian.
 *  - Un tipo **derivado** (`creado`, `editado`) no ocupa celda: su valor sale de
 *    la fila. Se resuelve con `valorDe`, que es lo que usan el render, el orden y
 *    los filtros; si no, «creado el» aparecería siempre vacío.
 *  - Un enlace se valida al **dibujar**, no al guardar: lo que hay en la celda es
 *    texto plano y nunca se convierte en HTML. Un `javascript:` es texto, no un
 *    enlace.
 *  - El ID único se asigna una vez y no se reutiliza (`Database.idSeq`), como el
 *    de la app de referencia: borrar la fila 7 no hace que la próxima sea 7.
 */

import { AUTOR_LOCAL } from "./seed";
import type { CellValue, DbRow, FormatoNumero, Property, PropType } from "./types";

/** Tipos de propiedad, con su rótulo y el icono que usa la interfaz. */
export const TIPOS_PROPIEDAD: { id: PropType; label: string; icono: string }[] = [
  /**
   * El título va primero y **tiene que estar**: esta lista es también la que
   * valida el saneador, y una versión anterior de este módulo lo dejó afuera —al
   * recargar, la columna de título se degradaba a texto y la base quedaba sin
   * título. La interfaz no ofrece un segundo título (el almacén lo convierte en
   * texto si ya hay uno).
   */
  { id: "title", label: "Título", icono: "type" },
  { id: "text", label: "Texto", icono: "type" },
  { id: "number", label: "Número", icono: "type" },
  { id: "select", label: "Selección", icono: "list" },
  { id: "multiselect", label: "Multiselección", icono: "list" },
  { id: "status", label: "Estado", icono: "list" },
  { id: "date", label: "Fecha", icono: "calendar" },
  { id: "person", label: "Persona", icono: "user" },
  { id: "checkbox", label: "Casilla", icono: "check" },
  { id: "archivos", label: "Archivos", icono: "paperclip" },
  { id: "url", label: "URL", icono: "link" },
  { id: "email", label: "Email", icono: "mail" },
  { id: "telefono", label: "Teléfono", icono: "phone" },
  { id: "progreso", label: "Barra de progreso", icono: "chart" },
  { id: "verificacion", label: "Verificación", icono: "check" },
  { id: "creado", label: "Creado el", icono: "calendar" },
  { id: "editado", label: "Editado el", icono: "calendar" },
  { id: "creado_por", label: "Creado por", icono: "user" },
  { id: "editado_por", label: "Editado por", icono: "user" },
  { id: "id", label: "ID único", icono: "hash" },
  { id: "boton", label: "Botón", icono: "play" },
  { id: "formula", label: "Fórmula", icono: "math" },
/** espera a otras filas de la misma base (informe #27) */
  { id: "depende_de", label: "Depende de", icono: "arrow-right" },
  { id: "relacion", label: "Relación", icono: "link2" },
  { id: "rollup", label: "Rollup", icono: "sum" },
];

/** Los ids, para validar lo que llega de un respaldo. */
export const PROP_TYPES: PropType[] = TIPOS_PROPIEDAD.map((t) => t.id);

export const esTipoPropiedad = (v: unknown): v is PropType =>
  typeof v === "string" && (PROP_TYPES as string[]).includes(v);

/** `true` si el tipo guarda su valor en `row.cells` (los derivados no). */
export const tipoDerivado = (tipo: PropType): boolean =>
  tipo === "creado" || tipo === "editado" || tipo === "creado_por" || tipo === "editado_por";

/** `true` si el tipo sólo se puede mostrar (lo calcula la app, no el usuario). */
export const tipoSoloLectura = (tipo: PropType): boolean =>
  tipoDerivado(tipo) || tipo === "id" || tipo === "boton" || tipo === "formula" || tipo === "rollup";

/* -------------------------------------------------------------------------- */
/*  Valores derivados                                                         */
/* -------------------------------------------------------------------------- */

/** `YYYY-MM-DD` en hora local: el mismo formato que guarda una propiedad Fecha. */
export function fechaCorta(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/**
 * Valor de una celda tal como lo ve el usuario.
 *
 * Para los tipos derivados se arma con la fila (creación / última edición); para
 * el resto es el valor guardado. Es el punto único que usan el render, el orden
 * de la tabla y el motor de filtros, así que «creado el» no puede quedar vacío en
 * un lado y lleno en otro.
 */
export function valorDe(row: DbRow, prop: Property): CellValue {
  if (prop.type === "creado") return fechaCorta(row.createdAt);
  if (prop.type === "editado") return fechaCorta(row.updatedAt ?? row.createdAt);
  /**
   * «Creado por» y «editado por» (informe #28): el id del miembro, que es lo que
   * guarda la fila. Sin dato —un respaldo viejo, una fila de ejemplo— se lee como
   * «Vos», que es quien escribe en una app de un solo usuario.
   */
  if (prop.type === "creado_por") return row.createdBy ?? AUTOR_LOCAL;
  if (prop.type === "editado_por") return row.updatedBy ?? row.createdBy ?? AUTOR_LOCAL;
  return row.cells[prop.id] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Enlaces                                                                   */
/* -------------------------------------------------------------------------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Un esquema de enlace aceptable. Nada de `javascript:`, `data:` ni `vbscript:`. */
const ESQUEMA_SEGURO = /^https?:\/\//i;

export interface Enlace {
  /** lo que se guarda y se muestra */
  texto: string;
  /** el `href` si es un enlace válido; `null` si no lo es (se dibuja como texto) */
  href: string | null;
}

/**
 * Texto de la celda → enlace utilizable.
 *
 * Se acepta lo que escribe la gente: `nook.app` se completa con `https://`, una
 * dirección de email se convierte en `mailto:` y un teléfono en `tel:`. Lo que no
 * es un enlace válido vuelve con `href: null` y la interfaz lo muestra como texto
 * —nunca como un enlace roto ni como una URL peligrosa.
 */
export function enlaceDe(tipo: PropType, valor: CellValue): Enlace {
  const texto = typeof valor === "string" ? valor.trim() : valor === null || valor === undefined ? "" : String(valor);
  if (!texto) return { texto: "", href: null };

  if (tipo === "email") {
    return { texto, href: EMAIL.test(texto) ? `mailto:${texto}` : null };
  }

  if (tipo === "telefono") {
    // se aceptan espacios, guiones y paréntesis; el `tel:` lleva sólo lo marcable
    const marcable = texto.replace(/[^\d+]/g, "");
    const valido = marcable.replace(/\D/g, "").length >= 6;
    return { texto, href: valido ? `tel:${marcable}` : null };
  }

  // url
  if (/^[a-z][a-z0-9+.-]*:/i.test(texto)) {
    // ya trae esquema: sólo http(s) es un enlace seguro
    return { texto, href: ESQUEMA_SEGURO.test(texto) ? texto : null };
  }
  // sin esquema: un dominio con punto es una URL; «notas sueltas» no
  const conPunto = /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(texto);
  return { texto, href: conPunto ? `https://${texto}` : null };
}

/* -------------------------------------------------------------------------- */
/*  Barra de progreso                                                         */
/* -------------------------------------------------------------------------- */

/** 0–100 entero, o `null` si la celda no tiene un número usable. */
export function progresoDe(valor: CellValue): number | null {
  const n =
    typeof valor === "number" ? valor : typeof valor === "string" && valor.trim() ? Number(valor.replace(",", ".")) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/* -------------------------------------------------------------------------- */
/*  Verificación con responsable                                              */
/* -------------------------------------------------------------------------- */

/**
 * Una verificación se guarda como un solo texto `personaId|YYYY-MM-DD`.
 *
 * Se elige texto y no un objeto por la misma razón que en `multiselect` y
 * `archivos`: `CellValue` no admite objetos y cambiarlo rompería la validación y
 * todos los respaldos existentes. Un `|` no aparece en un id (`person_…`), así
 * que el formato no es ambiguo.
 */
export interface Verificacion {
  personaId: string;
  fecha: string;
}

export function verificacionDe(valor: CellValue): Verificacion | null {
  if (typeof valor !== "string" || !valor.includes("|")) return null;
  const [personaId, fecha] = valor.split("|");
  if (!personaId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? "")) return null;
  return { personaId, fecha };
}

export const textoVerificacion = (v: Verificacion): string => `${v.personaId}|${v.fecha}`;

/** ID único como se muestra: `NOO-12`. El prefijo viene de la base. */
export function formatoId(prefijo: string, n: number): string {
  const limpio = (prefijo || "NOO").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "NOO";
  return `${limpio}-${n}`;
}

/* -------------------------------------------------------------------------- */
/*  Formato de número                                                         */
/* -------------------------------------------------------------------------- */

export const FORMATOS_NUMERO: { id: FormatoNumero; label: string; ejemplo: string }[] = [
  { id: "numero", label: "Número", ejemplo: "1.500,5" },
  { id: "moneda", label: "Moneda", ejemplo: "$ 1.500,50" },
  { id: "porcentaje", label: "Porcentaje", ejemplo: "45 %" },
  { id: "compacto", label: "Compacto", ejemplo: "1,5 mil" },
];

/**
 * Número → texto, según el formato de la propiedad.
 *
 * Locale fijo `es-AR` a propósito: la app se lee en español y el resultado no
 * tiene que cambiar según el navegador de cada uno (las capturas y las pruebas
 * dejarían de coincidir). Un valor que no es número se devuelve tal cual: una
 * celda con «pendiente» en una columna de números no se convierte en 0.
 */
export function formatearNumero(valor: CellValue, formato: FormatoNumero = "numero"): string {
  // una celda vacía no es un cero: `Number("")` da 0 y mostró «$ 0,00» en las
  // filas sin importe, que es una mentira con dos decimales
  if (valor === null || valor === undefined || valor === "") return "";
  const n = typeof valor === "number" ? valor : Number(String(valor ?? "").replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n)) return typeof valor === "string" ? valor : "";
  switch (formato) {
    case "moneda":
      return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 }).format(n);
    case "porcentaje":
      // el valor se guarda como número «de verdad»: 45 → 45 %, no 4500 %
      return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n)} %`;
    case "compacto":
      return new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
    default:
      return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
  }
}

/* -------------------------------------------------------------------------- */
/*  Qué se puede hacer con cada tipo                                          */
/* -------------------------------------------------------------------------- */

/**
 * Tipos que se pueden **agrupar** en el tablero: los que tienen opciones (estado,
 * selección, multiselección), la persona y la casilla.
 *
 * Ofrecer agrupar por un número o por una fórmula no es una función: es un botón
 * que deja todas las filas en «sin grupo» y no dice por qué.
 */
export const agrupable = (tipo: PropType): boolean =>
  tipo === "status" ||
  // «creado por» y «editado por» se agrupan como una persona (informe #28)
  tipo === "creado_por" ||
  tipo === "editado_por" ||
  tipo === "select" ||
  tipo === "multiselect" ||
  tipo === "person" ||
  tipo === "checkbox" ||
  // una fecha no tiene opciones: sus grupos son tramos (día/semana/mes/año)
  tipo === "date" ||
  // texto y número no tienen opciones: se agrupa por **valor** (informe #34),
  // una sección por valor distinto, como la app de referencia
  tipo === "text" ||
  tipo === "number" ||
  tipo === "url" ||
  tipo === "email";

/** Tipos que se pueden **ordenar**: los que tienen un orden que el usuario reconoce. */
export const ordenable = (tipo: PropType): boolean =>
  tipo !== "boton" && tipo !== "archivos" && tipo !== "verificacion" && tipo !== "formula";

/**
 * Tipos que se pueden **filtrar**. Una fórmula queda afuera hasta que el filtro
 * sepa evaluarla: hoy el filtro lee celdas guardadas, y la fórmula no guarda nada.
 */
export const filtrable = (tipo: PropType): boolean =>
  // un rollup tampoco se filtra: no hay celda guardada contra la que comparar
  tipo !== "boton" && tipo !== "formula" && tipo !== "rollup";
