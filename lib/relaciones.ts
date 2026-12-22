/**
 * Relaciones entre bases (#15) y rollups (#16).
 *
 * Una relación no guarda un objeto: guarda **ids de filas** de la base destino,
 * igual que una multiselección guarda ids de opciones. De ahí salen las tres
 * reglas que sostienen todo lo demás:
 *
 *  1. la relación no duplica datos: si el título cambia en la base destino, la
 *     celda de acá muestra el título nuevo sin que nadie la toque;
 *  2. si la fila destino se borra, la celda queda apuntando a un id que no
 *     existe: se muestra «(borrada)» en vez de desaparecer en silencio, que es
 *     mentir sobre lo que había;
 *  3. un rollup agrega **al leer**, como una fórmula: guardar el total de hoy lo
 *     deja mintiendo mañana.
 */
import type { CalculoRollup, CellValue, DbRow, Page, Property } from "./types";

/** Ids de una celda de relación (separados por coma). */
export function idsRelacion(valor: CellValue): string[] {
  if (typeof valor === "string" && valor) return valor.split(",").map((x) => x.trim()).filter(Boolean);
  if (typeof valor === "number") return [String(valor)];
  return [];
}

/** La base a la que apunta una propiedad de relación, si sigue existiendo. */
export function baseDestino(prop: Property, pages: Record<string, Page>): Page | null {
  const id = prop.relacion?.dbId;
  const page = id ? pages[id] : null;
  return page?.database ? page : null;
}

export interface FilaRelacionada {
  page: Page;
  row: DbRow;
  titulo: string;
  /** la fila destino ya no existe (respaldo viejo, fila borrada) */
  falta: boolean;
}

/** Título de una fila destino: la propiedad título de su base, o «Sin título». */
export function tituloDeFila(page: Page, row: DbRow): string {
  const propTitulo = page.database?.properties.find((p) => p.type === "title");
  const texto = propTitulo ? row.cells[propTitulo.id] : null;
  return String(texto ?? "").trim() || "Sin título";
}

/** Filas de la base destino a las que apunta una celda, en orden. */
export function filasRelacionadas(
  prop: Property,
  valor: CellValue,
  pages: Record<string, Page>,
): FilaRelacionada[] {
  const destino = baseDestino(prop, pages);
  if (!destino) return [];
  const porId = new Map((destino.database?.rows ?? []).map((r) => [r.id, r]));
  return idsRelacion(valor).map((id) => {
    const row = porId.get(id);
    return row
      ? { page: destino, row, titulo: tituloDeFila(destino, row), falta: false }
      : { page: destino, row: { id, cells: {} } as DbRow, titulo: "(borrada)", falta: true };
  });
}

/** Texto de una celda de relación: los títulos, separados por coma. */
export function textoRelacion(prop: Property, valor: CellValue, pages: Record<string, Page>): string {
  return filasRelacionadas(prop, valor, pages)
    .map((f) => f.titulo)
    .join(", ");
}

/* -------------------------------------------------------------------------- */
/*  Rollup                                                                    */
/* -------------------------------------------------------------------------- */

export const CALCULOS_ROLLUP: { id: CalculoRollup; label: string; pideCampo: boolean; numerico: boolean }[] = [
  { id: "contar", label: "Contar filas", pideCampo: false, numerico: false },
  { id: "mostrar", label: "Mostrar valores", pideCampo: true, numerico: false },
  { id: "unicos", label: "Valores únicos", pideCampo: true, numerico: false },
  { id: "suma", label: "Suma", pideCampo: true, numerico: true },
  { id: "media", label: "Media", pideCampo: true, numerico: true },
  { id: "mediana", label: "Mediana", pideCampo: true, numerico: true },
  { id: "min", label: "Mínimo", pideCampo: true, numerico: true },
  { id: "max", label: "Máximo", pideCampo: true, numerico: true },
  { id: "rango", label: "Rango", pideCampo: true, numerico: true },
  { id: "marcados", label: "Marcados", pideCampo: true, numerico: true },
];

/** Valor de una celda destino como número (o `null` si no lo es). */
function numeroDe(valor: CellValue): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "boolean") return valor ? 1 : 0;
  if (typeof valor !== "string" || !valor.trim()) return null;
  const n = Number(valor.replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Resultado de un rollup. Devuelve `null` cuando no hay nada que mostrar (sin
 * relación, o sin campo configurado): la celda vacía, no un `0` que parezca un
 * dato.
 */
export function evaluarRollup(
  prop: Property,
  args: { row: DbRow; props: Property[]; pages: Record<string, Page> },
): CellValue {
  const cfg = prop.rollup;
  if (!cfg) return null;
  const propRelacion = args.props.find((p) => p.id === cfg.propId);
  if (!propRelacion || propRelacion.type !== "relacion") return null;
  const relacionadas = filasRelacionadas(propRelacion, args.row.cells[propRelacion.id], args.pages).filter(
    (f) => !f.falta,
  );

  if (cfg.calculo === "contar") return relacionadas.length;

  const campo = cfg.campo ? relacionadas[0]?.page.database?.properties.find((p) => p.id === cfg.campo) : null;
  const valores = campo
    ? relacionadas.map((f) => f.row.cells[campo.id] ?? null).filter((v) => v !== null && v !== "")
    : [];
  if (!campo) return null;

  if (cfg.calculo === "mostrar") {
    if (!valores.length) return null;
    // el nombre de la opción, no su id: un rollup se lee
    if (campo.type === "select" || campo.type === "status") {
      return valores
        .map((v) => campo.options?.find((o) => o.id === v)?.name ?? String(v))
        .join(", ");
    }
    return valores.map((v) => String(v)).join(", ");
  }

  if (cfg.calculo === "unicos") {
    const unicos = new Set(
      valores.map((v) =>
        campo.type === "select" || campo.type === "status"
          ? (campo.options?.find((o) => o.id === v)?.name ?? String(v))
          : String(v),
      ),
    );
    return unicos.size;
  }

  const numeros = valores.map(numeroDe).filter((n): n is number => n !== null);
  if (!numeros.length) return cfg.calculo === "marcados" ? 0 : null;
  switch (cfg.calculo) {
    case "suma":
      return redondear(numeros.reduce((a, b) => a + b, 0));
    case "media":
      return redondear(numeros.reduce((a, b) => a + b, 0) / numeros.length);
    case "mediana": {
      const orden = [...numeros].sort((a, b) => a - b);
      const medio = Math.floor(orden.length / 2);
      return redondear(orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2);
    }
    case "min":
      return Math.min(...numeros);
    case "max":
      return Math.max(...numeros);
    case "rango":
      return redondear(Math.max(...numeros) - Math.min(...numeros));
    case "marcados":
      return numeros.filter((n) => n > 0).length;
    default:
      return null;
  }
}

/** El rollup como texto, para la tabla y el feed. */
export function textoRollup(
  prop: Property,
  args: { row: DbRow; props: Property[]; pages: Record<string, Page> },
): string {
  const valor = evaluarRollup(prop, args);
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number") {
    // los conteos van enteros; los importes, con separador de miles
    return Number.isInteger(valor)
      ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(valor)
      : new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(valor);
  }
  return String(valor);
}

/* -------------------------------------------------------------------------- */
/*  Altas y bajas                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Qué pasa con las celdas cuando se borra una fila destino.
 *
 * Se limpian las referencias: una relación a una fila que ya no está no se puede
 * arreglar sola, y dejarla hace que el rollup cuente fantasmas. Devuelve `true`
 * si cambió algo, para no escribir estado de más.
 */
export function limpiarReferencias(db: { properties: Property[]; rows: DbRow[] }, rowId: string): boolean {
  const relaciones = db.properties.filter((p) => p.type === "relacion");
  if (!relaciones.length) return false;
  let cambio = false;
  for (const r of db.rows) {
    for (const p of relaciones) {
      const ids = idsRelacion(r.cells[p.id]);
      if (!ids.includes(rowId)) continue;
      r.cells[p.id] = ids.filter((x) => x !== rowId).join(",");
      cambio = true;
    }
  }
  return cambio;
}

/** Rollups cuya columna de relación apunta a una propiedad concreta. */
export function rollupsDe(db: { properties: Property[] }, propId: string): Property[] {
  return db.properties.filter((p) => p.type === "rollup" && p.rollup?.propId === propId);
}
