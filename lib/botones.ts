/**
 * Botones que hacen algo con **los datos de la fila** (informe #18).
 *
 * Un botón de columna ya sabía abrir un enlace o una página, crear una fila en otra
 * base y crear una página con el título de su fila. Lo que faltaba es lo que hace
 * un botón útil en una tabla: **escribir en la propia fila** («aprobar» pone
 * Estado = Listo y deja la fecha) y **avisar**.
 *
 * Variables
 * ---------
 * Un texto de botón puede leer celdas de su fila:
 *
 *     Se aprobó {{Tarea}} para {{Responsable}}
 *     Propiedad=valor por línea:
 *        Estado=Listo
 *        Responsable=Ana
 *        Vence=2026-12-01
 *
 * La variable se resuelve con el **texto que ve el usuario**: el nombre de la
 * opción, no su id. Un aviso que dice «aprobado g2» no se lee.
 *
 * Límites a propósito
 * -------------------
 *  - no hay expresiones ni condicionales: una variable es un nombre de propiedad;
 *  - `editar_fila` no puede escribir en una propiedad calculada (fórmula, rollup,
 *    creado/editado, id, botón): esa celda no existe como dato;
 *  - nada borra celdas: una asignación escribe, no vacía. Para vaciar está la celda.
 */
import { valorDe } from "./props";
import type { CellValue, DbRow, Property } from "./types";

/** Una asignación ya resuelta: qué propiedad y con qué valor. */
export interface Asignacion {
  propId: string;
  valor: CellValue;
}

/** Propiedades en las que un botón no puede escribir. */
const SIN_ESCRITURA = new Set(["formula", "rollup", "creado", "editado", "id", "boton"]);

export const esEscribible = (prop: Property): boolean => !SIN_ESCRITURA.has(prop.type);

/** Texto visible de una celda (nombre de la opción, no su id). */
export function textoDeCelda(prop: Property, row: DbRow): string {
  const v = valorDe(row, prop);
  if (v === null || v === undefined) return "";
  if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
    return String(v)
      .split(",")
      .filter(Boolean)
      .map((id) => prop.options?.find((o) => o.id === id)?.name ?? id)
      .join(", ");
  }
  if (prop.type === "checkbox") return v === true ? "sí" : "no";
  return String(v);
}

/**
 * Reemplaza `{{Propiedad}}` por el valor de esa propiedad en la fila.
 *
 * Una variable que no corresponde a ninguna propiedad se deja **tal cual**: dejarla
 * vacía esconde el error y el texto sale silenciosamente incompleto.
 */
export function aplicarVariables(texto: string, props: Property[], row: DbRow): string {
  return String(texto ?? "").replace(/\{\{([^{}]{1,80})\}\}/g, (todo, nombre: string) => {
    const buscado = nombre.trim().toLowerCase();
    const prop = props.find((p) => p.name.trim().toLowerCase() === buscado);
    if (!prop) return todo;
    return textoDeCelda(prop, row);
  });
}

/** Lista de variables usadas en un texto, para poder avisar de las que no existen. */
export function variablesDe(texto: string, props: Property[]): { nombre: string; existe: boolean }[] {
  const out: { nombre: string; existe: boolean }[] = [];
  for (const m of String(texto ?? "").matchAll(/\{\{([^{}]{1,80})\}\}/g)) {
    const nombre = m[1].trim();
    const existe = props.some((p) => p.name.trim().toLowerCase() === nombre.toLowerCase());
    if (!out.some((v) => v.nombre.toLowerCase() === nombre.toLowerCase())) out.push({ nombre, existe });
  }
  return out;
}

/**
 * Convierte el texto de una asignación en el valor que se guarda.
 *
 * - estado/selección: el **nombre** de la opción (sin distinguir mayúsculas); si no
 *   existe la opción, no se inventa una: la asignación se descarta;
 * - multiselección: nombres separados por coma, también por nombre;
 * - casilla: sí/no, true/false, 1/0;
 * - número: se aceptan coma decimal y puntos de miles, que es como se escribe acá;
 * - fecha: `YYYY-MM-DD`, o `hoy` / `mañana`.
 */
export function valorAsignado(
  prop: Property,
  crudo: string,
  ahora = Date.now(),
): { ok: true; valor: CellValue } | { ok: false; error: string } {
  const texto = crudo.trim();
  if (!prop || !esEscribible(prop)) return { ok: false, error: "esa propiedad no se puede escribir" };
  if (prop.type === "select" || prop.type === "status") {
    const op = (prop.options ?? []).find((o) => o.name.trim().toLowerCase() === texto.toLowerCase());
    if (!op) return { ok: false, error: `«${texto}» no es una opción de ${prop.name}` };
    return { ok: true, valor: op.id };
  }
  if (prop.type === "multiselect") {
    const ids: string[] = [];
    for (const parte of texto.split(",").map((x) => x.trim()).filter(Boolean)) {
      const op = (prop.options ?? []).find((o) => o.name.trim().toLowerCase() === parte.toLowerCase());
      if (!op) return { ok: false, error: `«${parte}» no es una opción de ${prop.name}` };
      ids.push(op.id);
    }
    return { ok: true, valor: ids.join(",") };
  }
  if (prop.type === "checkbox") {
    const bajo = texto.toLowerCase();
    if (["sí", "si", "true", "verdadero", "1", "x"].includes(bajo)) return { ok: true, valor: true };
    if (["no", "false", "falso", "0", ""].includes(bajo)) return { ok: true, valor: false };
    return { ok: false, error: `«${texto}» no es sí o no` };
  }
  if (prop.type === "number") {
    const limpio = texto.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
    const n = Number(limpio);
    if (!Number.isFinite(n) || limpio === "") return { ok: false, error: `«${texto}» no es un número` };
    return { ok: true, valor: n };
  }
  if (prop.type === "date") {
    const bajo = texto.toLowerCase();
    if (bajo === "hoy") return { ok: true, valor: fechaCorta(ahora) };
    if (bajo === "mañana" || bajo === "manana") return { ok: true, valor: fechaCorta(ahora + 86_400_000) };
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return { ok: true, valor: texto };
    return { ok: false, error: `«${texto}» no es una fecha (usá 2026-12-01, hoy o mañana)` };
  }
  return { ok: true, valor: texto };
}

function fechaCorta(ms: number): string {
  const d = new Date(ms);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/**
 * Lee el texto de una acción `editar_fila`: una asignación por línea, `Propiedad=valor`.
 * Las líneas vacías y las que no tienen `=` se ignoran; los errores se devuelven
 * para poder mostrarlos en vez de fallar en silencio.
 */
export function leerAsignaciones(
  texto: string,
  props: Property[],
  row: DbRow,
  ahora = Date.now(),
): { asignaciones: Asignacion[]; errores: string[] } {
  const asignaciones: Asignacion[] = [];
  const errores: string[] = [];
  for (const linea of String(texto ?? "").split("\n")) {
    const limpia = linea.trim();
    if (!limpia) continue;
    const i = limpia.indexOf("=");
    if (i <= 0) {
      errores.push(`«${limpia}» no tiene la forma Propiedad=valor`);
      continue;
    }
    const nombre = limpia.slice(0, i).trim();
    const crudo = aplicarVariables(limpia.slice(i + 1).trim(), props, row);
    const prop = props.find((p) => p.name.trim().toLowerCase() === nombre.toLowerCase());
    if (!prop) {
      errores.push(`No hay ninguna propiedad «${nombre}»`);
      continue;
    }
    const valor = valorAsignado(prop, crudo, ahora);
    if (!valor.ok) {
      errores.push(`${prop.name}: ${valor.error}`);
      continue;
    }
    asignaciones.push({ propId: prop.id, valor: valor.valor });
  }
  return { asignaciones, errores };
}

/** Describe lo que hizo un botón: «Estado → Listo, Vence → 2026-12-01». */
export function describirAsignaciones(
  asignaciones: Asignacion[],
  props: Property[],
): string {
  return asignaciones
    .map(({ propId, valor }) => {
      const prop = props.find((p) => p.id === propId);
      if (!prop) return "";
      const texto =
        (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") &&
        typeof valor === "string"
          ? valor
              .split(",")
              .filter(Boolean)
              .map((id) => prop.options?.find((o) => o.id === id)?.name ?? id)
              .join(", ")
          : valor === true
            ? "sí"
            : valor === false
              ? "no"
              : String(valor ?? "");
      return `${prop.name} → ${texto || "(vacío)"}`;
    })
    .filter(Boolean)
    .join(", ");
}
