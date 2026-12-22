/**
 * Filtros de una base de datos: condiciones combinables con Y / O.
 *
 * Por qué un módulo aparte
 * ------------------------
 * El filtro original era **una sola condición**: «estado es X», elegida de la
 * lista de opciones de la propiedad que agrupa el board. Alcanza para un tablero
 * y no para nada más: no se puede pedir «lo mío que vence esta semana» ni «lo
 * urgente **o** lo que está bloqueado».
 *
 * Acá vive sólo la lógica: qué operadores tienen sentido en cada tipo de
 * propiedad y si una fila cumple una condición. El componente se encarga de la
 * interfaz y el almacén de guardar. Así se puede razonar (y probar) sin navegador.
 *
 * Reglas que se respetan
 * ----------------------
 *  - Un valor vacío **no** cumple «es X», pero sí «está vacío».
 *  - «es» compara sin distinguir mayúsculas en texto, y por id en opciones.
 *  - En multiselección «es X» significa «contiene la opción X».
 *  - Los números se comparan como números aunque la celda guarde texto.
 *  - Una condición con una propiedad que ya no existe **no** se aplica (no
 *    vacía la tabla por un dato viejo): simplemente se ignora.
 */

import { valorDe } from "./props";
import { inicioDe } from "./fechas";
import type { CellValue, DbRow, Property } from "./types";

export type OperadorFiltro =
  | "es"
  | "no_es"
  | "contiene"
  | "no_contiene"
  | "mayor"
  | "menor"
  | "vacio"
  | "no_vacio"
  | "marcado"
  | "no_marcado";

export type Combinador = "y" | "o";

export interface FiltroCond {
  propertyId: string;
  op: OperadorFiltro;
  /** id de opción, texto o número según el operador; ausente en vacío/marcado */
  valor?: string;
}

/** Texto corto de cada operador, para el menú. */
export const OP_TEXTO: Record<OperadorFiltro, string> = {
  es: "es",
  no_es: "no es",
  contiene: "contiene",
  no_contiene: "no contiene",
  mayor: "es mayor que",
  menor: "es menor que",
  vacio: "está vacío",
  no_vacio: "tiene algo",
  marcado: "está marcado",
  no_marcado: "no está marcado",
};

/** Operadores que se ofrecen según el tipo de propiedad. */
export function operadoresDe(tipo: Property["type"]): OperadorFiltro[] {
  switch (tipo) {
    case "select":
    case "status":
    case "multiselect":
    case "person":
      return ["es", "no_es", "vacio", "no_vacio"];
    /** un enlace, un email, un teléfono y un ID se buscan como texto */
    case "text":
    case "title":
    case "url":
    case "email":
    case "telefono":
    case "id":
      return ["contiene", "no_contiene", "es", "vacio", "no_vacio"];
    case "number":
    case "progreso":
      return ["es", "mayor", "menor", "vacio", "no_vacio"];
    case "date":
    case "creado":
    case "editado":
      return ["es", "mayor", "menor", "vacio", "no_vacio"];
    /** «creado por» y «editado por» (informe #28) se comparan como una persona */
    case "creado_por":
    case "editado_por":
      return ["es", "no_es", "vacio", "no_vacio"];
    /**
     * Una verificación guarda `personaId|fecha`: el motor sólo responde si la
     * fila está verificada o no (igual que una casilla). Comparar por persona
     * obligaría a que el filtro conociera la lista de miembros, que es otra cosa.
     */
    case "verificacion":
      return ["marcado", "no_marcado"];
    case "checkbox":
      return ["marcado", "no_marcado"];
    /**
     * Un adjunto no se compara por nombre desde el motor de filtros: la celda
     * guarda ids y el motor no tiene la lista de archivos (ni debería: filtrar no
     * puede depender de IndexedDB). Queda lo que sí se puede responder siempre:
     * si la fila tiene adjuntos o no.
     */
    case "archivos":
      return ["vacio", "no_vacio"];
    /**
     * Una dependencia guarda ids de filas y el motor de filtros no tiene la base
     * para traducirlos (igual que `archivos`, que guarda ids de archivos). Lo que
     * sí puede responder siempre: si la fila espera a alguien o no.
     */
    case "depende_de":
      return ["vacio", "no_vacio"];
    default:
      return ["es", "no_es", "vacio", "no_vacio"];
  }
}

/** Operadores que necesitan un valor (los demás se resuelven solos). */
export function necesitaValor(op: OperadorFiltro): boolean {
  return !["vacio", "no_vacio", "marcado", "no_marcado"].includes(op);
}

const texto = (v: CellValue): string => (v === null || v === undefined ? "" : String(v));

const vacia = (v: CellValue): boolean => v === null || v === undefined || v === "";

function comoNumero(v: CellValue): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** ¿esta fila cumple esta condición? */
export function cumpleCondicion(row: DbRow, prop: Property, cond: FiltroCond): boolean {
  // `valorDe` resuelve también los tipos derivados (creado / editado el), que no
  // tienen celda: sin esto, filtrar por «creado el» daría vacío siempre
  const valor = valorDe(row, prop);

  switch (cond.op) {
    case "vacio":
      return vacia(valor);
    case "no_vacio":
      return !vacia(valor);
    case "marcado":
      // sirve para la casilla (true) y para la verificación (texto con persona)
      return valor === true || (typeof valor === "string" && valor !== "");
    case "no_marcado":
      return !(valor === true || (typeof valor === "string" && valor !== ""));
    default:
      break;
  }

  // a partir de acá el operador necesita valor
  const buscado = cond.valor ?? "";

  if (prop.type === "multiselect") {
    const ids = texto(valor).split(",").map((x) => x.trim()).filter(Boolean);
    const esta = ids.includes(buscado);
    return cond.op === "no_es" ? !esta : esta;
  }

  if (prop.type === "select" || prop.type === "status") {
    const es = texto(valor) === buscado;
    return cond.op === "no_es" ? !es : es;
  }

  if (prop.type === "number" || prop.type === "progreso" || prop.type === "date" || prop.type === "creado" || prop.type === "editado") {
    const esNumero = prop.type === "number" || prop.type === "progreso";
    const n = esNumero ? comoNumero(valor) : null;
    const m = comoNumero(buscado);
    if (esNumero && n !== null && m !== null) {
      if (cond.op === "mayor") return n > m;
      if (cond.op === "menor") return n < m;
      return n === m;
    }
    /**
     * Fechas: se comparan como texto ISO, que ordena igual que el calendario.
     *
     * Una celda vacía **no** cumple «es mayor que» ni «es igual a»: sólo «no es»
     * (y los operadores de vacío, que se resuelven más arriba). Sin esto, filtrar
     * «progreso mayor que 50» dejaba pasar las filas sin progreso, que es lo
     * contrario de lo que se pide.
     */
    /**
     * Con rango (informe #60) se compara el **inicio**: un «3 al 7 de noviembre»
     * cuenta como 3 de noviembre para «antes del 5». Comparando la cadena entera,
     * `2026-11-03/2026-11-07` quedaría después de `2026-11-05` y el filtro diría
     * cualquier cosa.
     */
    const esFecha = prop.type === "date" || prop.type === "creado" || prop.type === "editado";
    const a = esFecha ? inicioDe(texto(valor)) : texto(valor);
    const b = esFecha ? inicioDe(buscado) || buscado : buscado;
    if (!a) return cond.op === "no_es";
    if (cond.op === "mayor") return a > b;
    if (cond.op === "menor") return a < b;
    return cond.op === "no_es" ? a !== b : a === b;
  }

  // texto / título / persona
  const a = texto(valor).toLowerCase();
  const b = buscado.toLowerCase();
  if (cond.op === "contiene") return !!b && a.includes(b);
  if (cond.op === "no_contiene") return !b || !a.includes(b);
  if (cond.op === "no_es") return a !== b;
  return a === b;
}

/**
 * Filtra las filas con todas las condiciones.
 *
 * `"y"` = tienen que cumplirse todas; `"o"` = alcanza con una. Sin condiciones
 * devuelve la lista tal cual (nunca una tabla vacía por un filtro inexistente).
 */
export function aplicarFiltros(
  rows: DbRow[],
  props: Property[],
  filtros: FiltroCond[],
  combinador: Combinador,
): DbRow[] {
  const utiles = filtros.filter((f) => props.some((p) => p.id === f.propertyId));
  if (!utiles.length) return rows;

  const propDe = (id: string) => props.find((p) => p.id === id)!;

  return rows.filter((row) => {
    const resultados = utiles.map((f) => cumpleCondicion(row, propDe(f.propertyId), f));
    return combinador === "o" ? resultados.some(Boolean) : resultados.every(Boolean);
  });
}

/** Texto legible de una condición, para mostrarla en el menú. */
export function textoCondicion(prop: Property, cond: FiltroCond): string {
  const base = `${prop.name} ${OP_TEXTO[cond.op] ?? cond.op}`;
  if (!necesitaValor(cond.op)) return base;
  if (prop.options?.length && cond.valor) {
    const opcion = prop.options.find((o) => o.id === cond.valor);
    return `${base} «${opcion?.name ?? cond.valor}»`;
  }
  return `${base} «${cond.valor ?? ""}»`;
}
