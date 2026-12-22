/**
 * Operaciones puras sobre bloques de tabla.
 *
 * Separadas del componente por la misma razón que `speech.ts` y `mindmap.ts`:
 * acá no hay React ni DOM, sólo datos → se pueden probar y reutilizar (importar,
 * exportar, dictar la tabla en voz alta, editar una celda).
 *
 * Convención: la **fila -1 es el encabezado**. Así una sola función de edición
 * sirve para encabezado y cuerpo.
 */

import { htmlToText } from "./speech";
import type { TableData } from "./types";

const sameLength = (row: string[], cols: number): string[] => {
  const out = row.slice(0, cols);
  while (out.length < cols) out.push("");
  return out;
};

/** Cantidad de columnas reales (máximo entre encabezado y filas). */
export const tableColumns = (table: TableData): number =>
  Math.max(1, table.header.length, ...table.rows.map((r) => r.length));

/**
 * Celdas combinadas: lo que se puede dibujar.
 *
 * Un rectángulo de 1×1 no es una combinación y se descarta; dos rectángulos que se
 * pisan rompen el dibujado (una celda tapada dos veces), así que el segundo se
 * ignora. Los que se salen de la tabla se recortan: después de borrar una columna
 * una combinación puede quedar colgando.
 */
export type Merge = { r: number; c: number; w: number; h: number };

export function mergesValidos(table: TableData): Merge[] {
  const cols = tableColumns(table);
  const filas = table.rows.length;
  const out: Merge[] = [];
  const ocupadas = new Set<string>();
  for (const m of table.merges ?? []) {
    const r = Math.max(0, Math.round(m.r));
    const c = Math.max(0, Math.round(m.c));
    const w = Math.max(1, Math.round(m.w));
    const h = Math.max(1, Math.round(m.h));
    // recorte contra los bordes
    const wReal = Math.min(w, cols - c);
    const hReal = Math.min(h, filas - r);
    if (r >= filas || c >= cols || wReal < 2 && hReal < 2) continue;
    if (wReal < 1 || hReal < 1) continue;
    let pisa = false;
    for (let rr = r; rr < r + hReal && !pisa; rr += 1) {
      for (let cc = c; cc < c + wReal; cc += 1) {
        if (ocupadas.has(`${rr}:${cc}`)) {
          pisa = true;
          break;
        }
      }
    }
    if (pisa) continue;
    for (let rr = r; rr < r + hReal; rr += 1) {
      for (let cc = c; cc < c + wReal; cc += 1) ocupadas.add(`${rr}:${cc}`);
    }
    out.push({ r, c, w: wReal, h: hReal });
  }
  return out;
}

/** la combinación que cubre una celda, si hay alguna */
export const mergeEn = (table: TableData, row: number, col: number): Merge | null =>
  mergesValidos(table).find((m) => row >= m.r && row < m.r + m.h && col >= m.c && col < m.c + m.w) ?? null;

/** ¿esta celda la tapa una combinación de otra celda? (tonces no se dibuja) */
export const celdaTapada = (table: TableData, row: number, col: number): boolean => {
  const m = mergeEn(table, row, col);
  return !!m && !(m.r === row && m.c === col);
};

/**
 * Combina el rectángulo entre dos esquinas, o lo separa si ya estaba combinado.
 *
 * Devuelve una tabla nueva. El texto de las celdas que se tapan se **pierde** (se
 * queda el de la esquina superior izquierda), así que la interfaz pide confirmación
 * cuando hay contenido: preferible a inventar cómo concatenar HTML.
 */
export function alternarCombinacion(table: TableData, a: { r: number; c: number }, b: { r: number; c: number }): TableData {
  const next = normalizeTable(table);
  const r1 = Math.min(a.r, b.r);
  const r2 = Math.max(a.r, b.r);
  const c1 = Math.min(a.c, b.c);
  const c2 = Math.max(a.c, b.c);
  /**
   * Se compara por **valor** y no por identidad: `normalizeTable` vuelve a crear
   * los rectángulos, así que el objeto que devuelve `mergesValidos` no es el mismo
   * que está guardado en la tabla.
   */
  const igual = (m: Merge, x: Merge) => m.r === x.r && m.c === x.c && m.w === x.w && m.h === x.h;
  const previas = mergesValidos(next);
  const existente = previas.find((m) => m.r === r1 && m.c === c1 && m.w === c2 - c1 + 1 && m.h === r2 - r1 + 1);
  if (existente) {
    next.merges = previas.filter((m) => !igual(m, existente));
    return normalizeTable(next);
  }
  // cualquier combinación que toque el rectángulo se rehace: si no, se pisarían
  const fuera = previas.filter(
    (m) => m.r + m.h - 1 < r1 || m.r > r2 || m.c + m.w - 1 < c1 || m.c > c2,
  );
  const resto = { ...next, merges: fuera };
  resto.merges = [...fuera, { r: r1, c: c1, w: c2 - c1 + 1, h: r2 - r1 + 1 }];
  return normalizeTable(resto);
}

/** separa la combinación que cubre una celda (si hay) */
export function separarCombinacion(table: TableData, row: number, col: number): TableData {
  const next = normalizeTable(table);
  const m = mergeEn(next, row, col);
  if (!m) return next;
  next.merges = mergesValidos(next).filter(
    (x) => !(x.r === m.r && x.c === m.c && x.w === m.w && x.h === m.h),
  );
  return normalizeTable(next);
}

/** Cuadra una tabla irregular (filas con menos celdas que el encabezado). */
export function normalizeTable(table: TableData): TableData {
  const cols = tableColumns(table);
  const out: TableData = {
    header: sameLength(table.header, cols),
    rows: table.rows.map((row) => sameLength(row, cols)),
    align: table.align ? (sameLength(table.align, cols) as TableData["align"]) : undefined,
  };
  const merges = mergesValidos({ ...out, merges: table.merges });
  if (merges.length) out.merges = merges;
  if (table.sinEncabezado) out.sinEncabezado = true;
  const anchos = anchosValidos(table, cols);
  if (anchos) out.anchos = anchos;
  return out;
}

/** Peso de ancho permitido por columna. Más de 6 y la columna se come la tabla. */
export const ANCHO_MIN = 1;
export const ANCHO_MAX = 6;

/**
 * Anchos normalizados, o `undefined` si todas las columnas pesan lo mismo (que es
 * lo mismo que no tener anchos: así no se guarda configuración que no dice nada).
 */
export function anchosValidos(table: TableData, cols = tableColumns(table)): number[] | undefined {
  if (!Array.isArray(table.anchos) || !table.anchos.length) return undefined;
  const out = Array.from({ length: cols }, (_, i) => {
    const n = Number(table.anchos?.[i]);
    if (!Number.isFinite(n)) return ANCHO_MIN;
    return Math.min(ANCHO_MAX, Math.max(ANCHO_MIN, Math.round(n)));
  });
  return out.every((n) => n === out[0]) ? undefined : out;
}

/** Fija el ancho de una columna (1 a 6). */
export function setAncho(table: TableData, col: number, ancho: number): TableData {
  const next = normalizeTable(table);
  const cols = tableColumns(next);
  if (col < 0 || col >= cols) return next;
  const actuales = next.anchos ?? Array.from({ length: cols }, () => 2);
  const n = Math.min(ANCHO_MAX, Math.max(ANCHO_MIN, Math.round(ancho)));
  actuales[col] = n;
  next.anchos = actuales;
  return normalizeTable(next);
}

/** Alineación de una columna. */
export function setAlineacion(table: TableData, col: number, align: "left" | "center" | "right"): TableData {
  const next = normalizeTable(table);
  const cols = tableColumns(next);
  if (col < 0 || col >= cols) return next;
  const actuales = next.align ? [...next.align] : Array.from({ length: cols }, () => "left" as const);
  actuales[col] = align;
  next.align = actuales as TableData["align"];
  return next;
}

/** Muestra u oculta la fila de encabezado (el contenido no se toca). */
export function alternarEncabezado(table: TableData): TableData {
  const next = normalizeTable(table);
  if (next.sinEncabezado) delete next.sinEncabezado;
  else next.sinEncabezado = true;
  return next;
}

export function newTable(rows = 2, cols = 2): TableData {
  return {
    header: Array.from({ length: cols }, () => ""),
    rows: Array.from({ length: rows }, () => Array.from({ length: cols }, () => "")),
    align: Array.from({ length: cols }, () => "left" as const),
  };
}

/** Lee una celda. `row = -1` es el encabezado. */
export const getCell = (table: TableData, row: number, col: number): string =>
  (row < 0 ? table.header[col] : table.rows[row]?.[col]) ?? "";

/** Escribe una celda y devuelve una tabla nueva (inmutable). */
export function setCell(table: TableData, row: number, col: number, html: string): TableData {
  const next = normalizeTable(table);
  if (row < 0) {
    next.header[col] = html;
    return next;
  }
  while (next.rows.length <= row) next.rows.push(Array.from({ length: tableColumns(next) }, () => ""));
  next.rows[row][col] = html;
  return next;
}

export function addRow(table: TableData, at?: number): TableData {
  const next = normalizeTable(table);
  const cols = tableColumns(next);
  const row = Array.from({ length: cols }, () => "");
  const pos = at === undefined || at >= next.rows.length ? next.rows.length : Math.max(0, at);
  if (pos === next.rows.length) next.rows.push(row);
  else {
    next.rows.splice(pos, 0, row);
    // las combinaciones de abajo se corren una fila
    if (next.merges) next.merges = next.merges.map((m) => (m.r >= pos ? { ...m, r: m.r + 1 } : m));
  }
  return normalizeTable(next);
}

export function removeRow(table: TableData, at: number): TableData {
  const next = normalizeTable(table);
  if (next.rows.length <= 1) return next; // una tabla sin cuerpo no es tabla
  const pos = Math.max(0, Math.min(at, next.rows.length - 1));
  next.rows.splice(pos, 1);
  /**
   * Una combinación que incluía la fila borrada ya no existe; las de más abajo se
   * corren. Se descarta en vez de achicarla porque achicarla dejaría una celda que
   * ocupa «dos filas» de las cuales una ya no está.
   */
  if (next.merges) {
    next.merges = next.merges
      .filter((m) => !(pos >= m.r && pos < m.r + m.h))
      .map((m) => (m.r > pos ? { ...m, r: m.r - 1 } : m));
  }
  return normalizeTable(next);
}

export function addColumn(table: TableData, at?: number): TableData {
  const next = normalizeTable(table);
  const pos = at === undefined ? tableColumns(next) : Math.max(0, Math.min(at, tableColumns(next)));
  next.header.splice(pos, 0, "");
  for (const row of next.rows) row.splice(pos, 0, "");
  if (next.align) next.align.splice(pos, 0, "left");
  if (next.anchos) next.anchos.splice(pos, 0, next.anchos[0] ?? 2);
  if (next.merges) next.merges = next.merges.map((m) => (m.c >= pos ? { ...m, c: m.c + 1 } : m));
  return next;
}

export function removeColumn(table: TableData, at: number): TableData {
  const next = normalizeTable(table);
  const cols = tableColumns(next);
  if (cols <= 1) return next;
  const pos = Math.max(0, Math.min(at, cols - 1));
  next.header.splice(pos, 1);
  for (const row of next.rows) row.splice(pos, 1);
  if (next.align) next.align.splice(pos, 1);
  if (next.anchos) next.anchos.splice(pos, 1);
  if (next.merges) {
    next.merges = next.merges
      .filter((m) => !(pos >= m.c && pos < m.c + m.w))
      .map((m) => (m.c > pos ? { ...m, c: m.c - 1 } : m));
  }
  return next;
}

/**
 * Texto pronunciable / buscable de una tabla.
 *
 * Para la lectura en voz alta una tabla leída "como tabla" es ruido; se lee
 * `encabezado: valor` por fila, que es como lo diría una persona.
 */
export function tableToText(table: TableData, options: { headers?: boolean } = {}): string {
  const { headers = true } = options;
  const cols = tableColumns(table);
  const head = table.header.map((c) => htmlToText(c).trim());

  const lines: string[] = [];
  for (const row of table.rows) {
    const parts: string[] = [];
    for (let c = 0; c < cols; c += 1) {
      const value = htmlToText(row[c] ?? "").trim();
      if (!value) continue;
      const label = head[c];
      parts.push(headers && label ? `${label}: ${value}` : value);
    }
    if (parts.length) lines.push(parts.join(". "));
  }

  return lines.join(". ");
}

/** Primera fila con contenido, útil para títulos y búsquedas. */
export const tableFirstText = (table: TableData): string => {
  const fromHeader = table.header.map((c) => htmlToText(c).trim()).find(Boolean);
  if (fromHeader) return fromHeader;
  for (const row of table.rows) {
    const value = row.map((c) => htmlToText(c).trim()).find(Boolean);
    if (value) return value;
  }
  return "";
};
