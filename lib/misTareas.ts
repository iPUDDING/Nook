/**
 * «Mi tareas» (informe #40).
 *
 * Una consulta transversal: recorre **todas** las bases del workspace y devuelve
 * las filas que tienen a la persona en una propiedad de tipo persona. Es lo que
 * en la app de referencia es el inicio: no hace falta abrir cinco bases para
 * saber qué queda pendiente.
 *
 * Reglas
 * ------
 *  - Una fila puede aparecer en varias bases conceptualmente, pero acá se cuenta
 *    una vez por base donde figure asignada (es una fila real en cada una).
 *  - «Hecha» se reconoce por la propiedad de estado elegida: la fila se considera
 *    cerrada si su opción es la última del estado (el orden es el que se ve en el
 *    board) o si la casilla de una propiedad `checkbox` está marcada. No se
 *    adivina por el nombre del estado: «Hecho» en un tablero en español no es
 *    necesariamente el último de otro.
 *  - Todo lo que no tiene fecha va al final, no a «vencidas»: sin fecha no hay
 *    atraso que reclamar.
 */

import type { CellValue, Database, DbRow, Page } from "./types";
import { valorDe } from "./props";

export interface TareaMia {
  pageId: string;
  pageTitle: string;
  rowId: string;
  titulo: string;
  /** `YYYY-MM-DD` o `""` si la base no tiene fecha o la fila está sin fecha */
  fecha: string;
  /** días de atraso (positivo) o de adelanto (negativo); `null` sin fecha */
  dias: number | null;
  estado?: { nombre: string; color: string };
  progreso?: number;
  hecho: boolean;
}

/** `YYYY-MM-DD` de hoy, en hora local. */
export function hoyISO(): string {
  const d = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Diferencia en días entre dos fechas `YYYY-MM-DD` (b − a). */
export function diasEntre(a: string, b: string): number | null {
  const fa = new Date(`${a}T00:00:00`);
  const fb = new Date(`${b}T00:00:00`);
  if (Number.isNaN(fa.getTime()) || Number.isNaN(fb.getTime())) return null;
  return Math.round((fb.getTime() - fa.getTime()) / 86_400_000);
}

/** ¿La fila está terminada, según el estado o una casilla de la propia base? */
function estaHecha(db: Database, row: DbRow): boolean {
  for (const prop of db.properties) {
    const valor = valorDe(row, prop);
    if (prop.type === "checkbox" && valor === true) return true;
    if (prop.type === "status" || prop.type === "select") {
      const opciones = prop.options ?? [];
      const ids = String(valor ?? "").split(",").filter(Boolean);
      // la última opción del estado es «terminado»: es el orden que se ve en el board
      if (ids.length && opciones.length > 1 && ids[0] === opciones[opciones.length - 1].id) return true;
    }
  }
  return false;
}

/**
 * Las tareas de una persona en todo el workspace.
 *
 * `incluirHechas` es explícito: el panel muestra pendientes por defecto, pero
 * poder ver lo terminado es lo que hace que el panel sirva de repaso.
 */
export function tareasDe(pages: Record<string, Page>, personaId: string, incluirHechas = false): TareaMia[] {
  const out: TareaMia[] = [];
  const hoy = hoyISO();

  for (const page of Object.values(pages)) {
    const db = page.database;
    if (!db || page.trashed) continue;

    const propPersona = db.properties.find((p) => p.type === "person");
    if (!propPersona) continue;
    const propTitulo = db.properties.find((p) => p.type === "title");
    const propFecha = db.properties.find((p) => p.type === "date");
    const propEstado = db.properties.find((p) => p.type === "status" || p.type === "select");
    const propProgreso = db.properties.find((p) => p.type === "progreso");

    for (const row of db.rows) {
      const asignada = String(valorDe(row, propPersona) ?? "");
      // la celda de persona guarda un id; se acepta también lista separada por comas
      if (!asignada.split(",").includes(personaId)) continue;

      const hecho = estaHecha(db, row);
      if (hecho && !incluirHechas) continue;

      const fechaCruda = String(propFecha ? valorDe(row, propFecha) ?? "" : "");
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaCruda) ? fechaCruda : "";
      const estadoId = String(propEstado ? valorDe(row, propEstado) : "") || "";
      const opcion = propEstado?.options?.find((o) => o.id === estadoId.split(",")[0]);
      const progreso = propProgreso ? Number(valorDe(row, propProgreso)) : NaN;

      out.push({
        pageId: page.id,
        pageTitle: page.title,
        rowId: row.id,
        titulo: String(propTitulo ? valorDe(row, propTitulo) ?? "" : "") || "Sin título",
        fecha,
        dias: fecha ? diasEntre(hoy, fecha) : null,
        ...(opcion ? { estado: { nombre: opcion.name, color: opcion.color } } : {}),
        ...(Number.isFinite(progreso) ? { progreso } : {}),
        hecho,
      });
    }
  }

  // primero lo atrasado, después lo de hoy, después por fecha; sin fecha al final
  const peso = (t: TareaMia) => (t.dias === null ? Number.MAX_SAFE_INTEGER : t.dias);
  return out.sort((a, b) => peso(a) - peso(b) || a.titulo.localeCompare(b.titulo, "es"));
}

/** Cuántas están atrasadas: lo que se muestra como aviso en la barra lateral. */
export const atrasadas = (tareas: TareaMia[]): TareaMia[] =>
  tareas.filter((t) => t.dias !== null && t.dias < 0);

/** Texto corto del vencimiento: «Vencida hace 3 días», «Hoy», «En 2 días». */
export function textoVencimiento(dias: number | null): string {
  if (dias === null) return "Sin fecha";
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Mañana";
  if (dias === -1) return "Ayer";
  if (dias < 0) return `Vencida hace ${-dias} días`;
  return `En ${dias} días`;
}

/** Valor de una celda de persona, por si hace falta normalizarlo en otro lado. */
export const esPersona = (v: CellValue): boolean => typeof v === "string" && /^p\d+$/.test(v);
