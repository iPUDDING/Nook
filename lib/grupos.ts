/**
 * Grupos de una propiedad: las opciones de un estado o de una selección, y los
 * tramos de una fecha (informe #34, «agrupar por cualquier propiedad»).
 *
 * Vive acá y no en `Database.tsx` por la misma razón que los filtros y las
 * fórmulas: lo que decide en qué grupo cae una fila es lógica, no dibujo, y hay
 * que poder probarla sin montar la interfaz.
 *
 * Una fecha **no tiene opciones**: los grupos se calculan a partir de los valores
 * que hay (día, semana —de lunes a domingo—, mes o año) y se ordenan
 * cronológicamente. Las claves llevan un prefijo `f:` para no chocar con los ids
 * de las opciones: un estado llamado «2026-11» no puede confundirse con un mes.
 */
import type { CellValue, ColorKey, Granularidad, Property } from "./types";

export const GRANULARIDADES: { id: Granularidad; label: string; ejemplo: string }[] = [
  { id: "dia", label: "Día", ejemplo: "26 nov 2026" },
  { id: "semana", label: "Semana", ejemplo: "semana del 24 nov" },
  { id: "mes", label: "Mes", ejemplo: "noviembre 2026" },
  { id: "anio", label: "Año", ejemplo: "2026" },
];

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** `2026-11-26` → partes, sin pasar por `Date` (que arrastra la zona horaria) */
function partesFecha(valor: CellValue): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor ?? "").slice(0, 10));
  if (!m) return null;
  const y = Number(m[1]);
  const mes = Number(m[2]);
  const d = Number(m[3]);
  if (mes < 1 || mes > 12 || d < 1 || d > 31) return null;
  return { y, m: mes, d };
}

/** el lunes de la semana de una fecha, en UTC (para no depender de la zona) */
function lunesDe(y: number, m: number, d: number): { y: number; m: number; d: number } {
  const fecha = new Date(Date.UTC(y, m - 1, d));
  // getUTCDay: 0 = domingo; el lunes es el día 1
  const corrimiento = (fecha.getUTCDay() + 6) % 7;
  fecha.setUTCDate(fecha.getUTCDate() - corrimiento);
  return { y: fecha.getUTCFullYear(), m: fecha.getUTCMonth() + 1, d: fecha.getUTCDate() };
}

const dos = (n: number) => String(n).padStart(2, "0");

/**
 * Clave de grupo de una fecha, o `null` si la celda está vacía o no es una fecha.
 * El prefijo `f:` y el formato ordenable hacen que ordenar las claves sea
 * ordenarlas en el tiempo.
 */
export function claveDeFecha(valor: CellValue, granularidad: Granularidad = "mes"): string | null {
  const p = partesFecha(valor);
  if (!p) return null;
  switch (granularidad) {
    case "dia":
      return `f:${p.y}-${dos(p.m)}-${dos(p.d)}`;
    case "semana": {
      const l = lunesDe(p.y, p.m, p.d);
      return `f:${l.y}-${dos(l.m)}-${dos(l.d)}`;
    }
    case "anio":
      return `f:${p.y}`;
    default:
      return `f:${p.y}-${dos(p.m)}`;
  }
}

/**
 * Nombre legible de una clave de fecha. La granularidad se puede deducir del
 * largo de la clave, pero se pasa igual: el nombre y la clave tienen que salir
 * del mismo lado.
 */
export function nombreDeFecha(clave: string, granularidad: Granularidad = "mes"): string {
  const cuerpo = clave.replace(/^f:/, "");
  const [y, m, d] = cuerpo.split("-");
  switch (granularidad) {
    case "dia": {
      const mes = MESES[Number(m) - 1] ?? "";
      return `${Number(d)} ${mes.slice(0, 3)} ${y}`;
    }
    case "semana": {
      const mes = MESES[Number(m) - 1] ?? "";
      return `semana del ${Number(d)} ${mes.slice(0, 3)}`;
    }
    case "anio":
      return cuerpo;
    default:
      return `${MESES[Number(m) - 1] ?? ""} ${y}`;
  }
}

/**
 * Tipos que se agrupan por **valor** y no por opciones (informe #34): un texto o
 * un número no tienen lista de opciones, y sus grupos son los valores distintos
 * que hay en las filas — una sección por valor, como la app de referencia.
 */
const AGRUPABLES_POR_VALOR = new Set(["text", "number", "url", "email"]);

/**
 * Clave de grupo de un valor suelto.
 *
 * Lleva el prefijo `v:` para que un texto que diga literalmente «none» no se
 * confunda con el grupo de las filas sin valor, y para que la clave no pueda
 * chocar nunca con el id de una opción.
 */
function claveDeTexto(valor: CellValue): string {
  const t = String(valor ?? "").trim();
  return t ? `v:${t}` : "none";
}

/** Un grupo ya resuelto: lo que necesita la interfaz para dibujar la cabecera. */
export interface Grupo {
  clave: string;
  nombre: string;
  color: ColorKey;
}

/**
 * Grupos posibles de una propiedad, en su orden natural.
 *
 *  - estado / selección / multiselección / persona / casilla: sus opciones (con
 *    «sin estado» al final si alguna fila quedó sin grupo);
 *  - fecha: los tramos que **existen** entre los valores, del más viejo al más
 *    nuevo, y «sin fecha» al final.
 *
 * Los grupos sin filas no se inventan: una cabecera con un `0` al lado ocupa
 * lugar y no dice nada.
 */
export function gruposDe(
  prop: Property,
  valores: CellValue[],
  opciones: { granularidad?: Granularidad; sinGrupo?: string; nombres?: Record<string, string> } = {},
): Grupo[] {
  const sinGrupo = opciones.sinGrupo ?? "Sin estado";
  if (prop.type === "date") {
    const granularidad = opciones.granularidad ?? "mes";
    const claves = new Set<string>();
    let vacias = false;
    for (const v of valores) {
      const clave = claveDeFecha(v, granularidad);
      if (clave) claves.add(clave);
      else vacias = true;
    }
    const out: Grupo[] = [...claves]
      .sort()
      .map((clave) => ({ clave, nombre: nombreDeFecha(clave, granularidad), color: "gray" as ColorKey }));
    if (vacias) out.push({ clave: "none", nombre: "Sin fecha", color: "gray" });
    return out;
  }
  /**
   * «Creado por» y «editado por» (informe #28): los grupos son las personas que
   * aparecen, con su nombre. El mapa de nombres lo pasa la pantalla —el motor de
   * grupos no conoce la lista de miembros del workspace— y sin mapa cae al id, que
   * al menos dice algo.
   */
  if (prop.type === "creado_por" || prop.type === "editado_por") {
    const nombres = opciones.nombres ?? {};
    const ids = new Set<string>();
    let vacias = false;
    for (const v of valores) {
      const id = String(v ?? "").trim();
      if (!id) vacias = true;
      else ids.add(id);
    }
    const out: Grupo[] = [...ids]
      .sort((a, b) => (nombres[a] ?? a).localeCompare(nombres[b] ?? b, "es"))
      .map((id) => ({ clave: `m:${id}`, nombre: nombres[id] ?? id, color: "gray" as ColorKey }));
    if (vacias) out.push({ clave: "none", nombre: sinGrupo, color: "gray" });
    return out;
  }
  if (AGRUPABLES_POR_VALOR.has(prop.type)) {
    /**
     * Un grupo por valor distinto. El orden es el natural del tipo: numérico para
     * los números y alfabético (con números adentro) para el texto. El grupo de
     * las filas sin valor va al final, y una fila por grupo: no se inventan
     * cabeceras vacías.
     */
    const numeros = prop.type === "number";
    const vistos = new Map<string, string>();
    let vacias = false;
    for (const v of valores) {
      const texto = String(v ?? "").trim();
      if (!texto) {
        vacias = true;
        continue;
      }
      const clave = claveDeTexto(v);
      if (!vistos.has(clave)) vistos.set(clave, texto);
    }
    const claves = [...vistos.keys()].sort((a, b) => {
      if (numeros) return (Number(a.slice(2)) || 0) - (Number(b.slice(2)) || 0);
      return a.slice(2).localeCompare(b.slice(2), "es", { numeric: true });
    });
    const out: Grupo[] = claves.map((clave) => ({
      clave,
      nombre: vistos.get(clave) ?? clave.slice(2),
      color: "gray" as ColorKey,
    }));
    if (vacias) out.push({ clave: "none", nombre: sinGrupo, color: "gray" });
    return out;
  }
  const opcionesProp = prop.options ?? [];
  const ids = new Set(opcionesProp.map((o) => o.id));
  const out: Grupo[] = opcionesProp.map((o) => ({ clave: o.id, nombre: o.name, color: o.color }));
  if (valores.some((v) => !v || !ids.has(String(v)))) out.push({ clave: "none", nombre: sinGrupo, color: "gray" });
  return out;
}

/** En qué grupo cae un valor, con la misma regla que `gruposDe`. */
export function claveDeValor(
  prop: Property,
  valor: CellValue,
  opciones: { granularidad?: Granularidad } = {},
): string {
  if (prop.type === "date") return claveDeFecha(valor, opciones.granularidad ?? "mes") ?? "none";
  // texto y número: la clave es el valor (informe #34)
  if (AGRUPABLES_POR_VALOR.has(prop.type)) return claveDeTexto(valor);
  if (prop.type === "creado_por" || prop.type === "editado_por") {
    const id = String(valor ?? "").trim();
    return id ? `m:${id}` : "none";
  }
  const ids = new Set((prop.options ?? []).map((o) => o.id));
  return valor && ids.has(String(valor)) ? String(valor) : "none";
}
