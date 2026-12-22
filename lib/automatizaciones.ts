/**
 * Automatizaciones (informe #19).
 *
 * Una automatización es **disparador → acción**, sobre una base:
 *
 *  - disparador `fila_creada`: se ejecuta al agregar una fila;
 *  - disparador `propiedad_cambiada`: al escribir en una propiedad (con una opción
 *    concreta, si se pide);
 *  - disparador `fecha_llega`: cuando la fecha de una propiedad es hoy (lo mira el
 *    reloj de la app, una vez por día y por fila).
 *
 * Las acciones son deliberadamente pocas y **no inventan datos**: poner una opción,
 * poner un valor o crear una fila. Todo lo demás (avisos, correo, webhooks) no
 * tiene sentido en una app local sin servidor.
 *
 * Lo que este módulo **no** hace: ejecutar. Sólo decide *si* un evento dispara una
 * automatización y describe qué haría. El almacén es el que escribe, y con una
 * guarda contra recursión: una automatización que cambia una celda no puede
 * disparar otra automatización en cadena sin fin.
 */
import type { Automatizacion, CellValue, Database, DbRow, PropType, Property } from "./types";

export type DisparadorTipo = "fila_creada" | "propiedad_cambiada" | "fecha_llega";
export type AccionTipo = "poner_opcion" | "poner_valor" | "crear_fila";

export const DISPARADORES: { id: DisparadorTipo; label: string; pidePropiedad: boolean }[] = [
  { id: "fila_creada", label: "Se crea una fila", pidePropiedad: false },
  { id: "propiedad_cambiada", label: "Cambia una propiedad", pidePropiedad: true },
  { id: "fecha_llega", label: "Llega la fecha de una propiedad", pidePropiedad: true },
];

export const ACCIONES: { id: AccionTipo; label: string; pidePropiedad: boolean; pideValor: boolean }[] = [
  { id: "poner_opcion", label: "Poner una opción", pidePropiedad: true, pideValor: true },
  { id: "poner_valor", label: "Poner un valor", pidePropiedad: true, pideValor: true },
  { id: "crear_fila", label: "Crear una fila", pidePropiedad: false, pideValor: false },
];

/** propiedades que sirven para cada disparador */
export function propsDeDisparador(tipo: DisparadorTipo, props: Property[]): Property[] {
  if (tipo === "fecha_llega") return props.filter((p) => p.type === "date" || p.type === "creado" || p.type === "editado");
  if (tipo === "propiedad_cambiada") return props.filter((p) => p.type !== "title" || true);
  return [];
}

/** propiedades que puede escribir una acción (las calculadas no se escriben) */
export function propsDeAccion(props: Property[]): Property[] {
  return props.filter((p) => p.type !== "formula" && p.type !== "rollup" && p.type !== "creado" && p.type !== "editado" && p.type !== "id");
}

/** tipos de celda que acepta cada acción */
export function tipoDeValor(prop: Property | undefined): PropType | null {
  return prop?.type ?? null;
}

/** ¿este evento dispara esta automatización? */
export function dispara(
  auto: Automatizacion,
  evento: { tipo: DisparadorTipo; propId?: string; valor?: CellValue },
): boolean {
  if (!auto.activa) return false;
  const d = auto.disparador;
  if (d.tipo !== evento.tipo) return false;
  if (d.tipo === "propiedad_cambiada") {
    if (d.propId !== evento.propId) return false;
    // si la automatización pide una opción concreta, el valor nuevo tiene que ser ese
    if (d.valor) return String(evento.valor ?? "") === d.valor;
  }
  if (d.tipo === "fecha_llega") return d.propId === evento.propId;
  return true;
}

/** valor que escribe una acción sobre la fila que disparó */
export function valorDeAccion(auto: Automatizacion, row: DbRow, db: Database): { propId: string; valor: CellValue } | null {
  const a = auto.accion;
  if (a.tipo !== "poner_opcion" && a.tipo !== "poner_valor") return null;
  if (!a.propId) return null;
  const prop = db.properties.find((p) => p.id === a.propId);
  if (!prop) return null;
  if (a.tipo === "poner_valor") {
    if (prop.type === "checkbox") return { propId: prop.id, valor: a.valor === "true" || a.valor === "1" };
    if (prop.type === "number") return { propId: prop.id, valor: a.valor === "" ? null : Number(a.valor) };
    return { propId: prop.id, valor: a.valor ?? "" };
  }
  // poner_opcion: tiene que ser una opción que exista
  const opcion = prop.options?.find((o) => o.id === a.valor);
  if (!opcion) return null;
  if (prop.type === "multiselect") {
    const previos = String(row.cells[prop.id] ?? "")
      .split(",")
      .filter(Boolean);
    if (previos.includes(opcion.id)) return null;
    return { propId: prop.id, valor: [...previos, opcion.id].join(",") };
  }
  if (row.cells[prop.id] === opcion.id) return null;
  return { propId: prop.id, valor: opcion.id };
}

/** la fecha de la fila para el disparador `fecha_llega`, en `YYYY-MM-DD` */
export function fechaDeFila(prop: Property, row: DbRow): string {
  if (prop.type === "creado") return String(row.createdAt ?? "").slice(0, 10);
  if (prop.type === "editado") return String(row.updatedAt ?? "").slice(0, 10);
  return String(row.cells[prop.id] ?? "").slice(0, 10);
}

/** texto corto de una automatización, para la lista del panel */
export function describir(auto: Automatizacion, db: Database): { disparador: string; accion: string } {
  const nombre = (id?: string) => db.properties.find((p) => p.id === id)?.name ?? "—";
  const d = auto.disparador;
  const disparador =
    d.tipo === "fila_creada"
      ? "cuando se crea una fila"
      : d.tipo === "fecha_llega"
        ? `cuando llega la fecha de «${nombre(d.propId)}»`
        : d.valor
          ? `cuando «${nombre(d.propId)}» pasa a «${
              db.properties.find((p) => p.id === d.propId)?.options?.find((o) => o.id === d.valor)?.name ?? "—"
            }»`
          : `cuando cambia «${nombre(d.propId)}»`;
  const a = auto.accion;
  const accion =
    a.tipo === "crear_fila"
      ? "crear una fila"
      : a.tipo === "poner_opcion"
        ? `poner «${db.properties.find((p) => p.id === a.propId)?.options?.find((o) => o.id === a.valor)?.name ?? "—"}» en «${nombre(a.propId)}»`
        : `poner «${a.valor ?? ""}» en «${nombre(a.propId)}»`;
  return { disparador, accion };
}

/** clave de «ya se corrió» para el disparador de fecha: una por fila y por día */
export function claveDeFecha(auto: Automatizacion, rowId: string, hoy: string): string {
  return `${auto.id}:${rowId}:${hoy}`;
}
