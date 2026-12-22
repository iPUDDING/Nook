/**
 * Datos de un gráfico de base (informe #22).
 *
 * Acá se decide **qué se resume**; el dibujado vive en `components/DbChart.tsx`.
 * La separación importa: el mismo resumen alimenta las cinco formas (barras,
 * línea, dona y número), y así no hay cinco caminos que puedan dar números
 * distintos para la misma tabla.
 *
 * Reglas
 * ------
 *  - Las filas se agrupan por la propiedad elegida; una celda vacía es su propio
 *    grupo («Sin valor»), no una fila descartada: esconder las filas sin estado
 *    haría que los totales no cerraran con la tabla.
 *  - `contar` cuenta filas; el resto resume números y descarta las celdas que no
 *    son numéricas (un texto en una columna de número no vale cero).
 *  - `promedio` divide por las celdas que **sí** tenían número; dividir por todas
 *    las filas inventaría ceros.
 */

import type { ChartCalculo, ChartConfig, CellValue, DbRow, Property } from "./types";
import { valorDe } from "./props";
import { PEOPLE } from "./seed";

export interface PuntoGrafico {
  /** rótulo visible de la categoría */
  etiqueta: string;
  /** clave estable (id de opción, id de persona, `sin-valor`…) */
  clave: string;
  valor: number;
  /** color de la paleta, cuando la categoría es una opción de selección */
  color?: string;
}

/** Color de reserva para las categorías que no traen uno (números, `sin valor`). */
const PALETA = ["#337EA9", "#448361", "#D9730D", "#9065B0", "#C14C8A", "#CB912F", "#D44C47", "#787774"];

const numeroDe = (v: CellValue): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    // «1.234» y «45 %» se leen como número; lo que no es número queda afuera
    const limpio = v.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
    if (!limpio) return null;
    const n = Number(limpio);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

/** Resumen de un conjunto de filas para una propiedad y un cálculo. */
function resumir(rows: DbRow[], prop: Property | null, calculo: ChartCalculo): number {
  if (calculo === "contar" || !prop) return rows.length;
  const valores = rows
    .map((r) => numeroDe(valorDe(r, prop)))
    .filter((n): n is number => n !== null);
  if (!valores.length) return 0;
  switch (calculo) {
    case "suma":
      return valores.reduce((a, b) => a + b, 0);
    case "promedio":
      return valores.reduce((a, b) => a + b, 0) / valores.length;
    case "max":
      return Math.max(...valores);
    case "min":
      return Math.min(...valores);
    default:
      return valores.reduce((a, b) => a + b, 0);
  }
}

/** Etiqueta y clave de una celda, según el tipo de la propiedad de grupo. */
function categoriaDe(prop: Property, valor: CellValue): { etiqueta: string; clave: string; color?: string } {
  if (valor === null || valor === undefined || valor === "") {
    return { etiqueta: "Sin valor", clave: "sin-valor" };
  }
  if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
    const ids = String(valor).split(",").filter(Boolean);
    const primera = prop.options?.find((o) => o.id === ids[0]);
    return primera
      ? { etiqueta: primera.name, clave: primera.id, color: primera.color }
      : { etiqueta: String(valor), clave: String(valor) };
  }
  if (prop.type === "person") {
    const persona = PEOPLE.find((p) => p.id === String(valor));
    return { etiqueta: persona?.name ?? String(valor), clave: String(valor) };
  }
  if (prop.type === "checkbox") {
    return String(valor) === "true" || valor === true
      ? { etiqueta: "Sí", clave: "si" }
      : { etiqueta: "No", clave: "no" };
  }
  return { etiqueta: String(valor), clave: String(valor) };
}

/**
 * Los puntos del gráfico.
 *
 * `filas` ya viene filtrada y ordenada por la base: el gráfico muestra lo mismo
 * que la tabla de al lado, no otro conjunto de datos.
 */
export function datosDeGrafico(
  filas: DbRow[],
  properties: Property[],
  config: ChartConfig,
): PuntoGrafico[] {
  const propValor = properties.find((p) => p.id === config.valor) ?? null;
  const propGrupo = properties.find((p) => p.id === config.grupo) ?? null;

  if (!propGrupo) {
    // sin grupo: un solo punto con el total
    const etiqueta = config.calculo === "contar" ? "Filas" : propValor?.name ?? "Total";
    return [{ etiqueta, clave: "total", valor: resumir(filas, propValor, config.calculo) }];
  }

  // se agrupa respetando el orden de aparición para que el gráfico sea estable
  const grupos = new Map<string, { etiqueta: string; color?: string; filas: DbRow[] }>();
  for (const fila of filas) {
    const cat = categoriaDe(propGrupo, valorDe(fila, propGrupo));
    const g = grupos.get(cat.clave);
    if (g) g.filas.push(fila);
    else grupos.set(cat.clave, { etiqueta: cat.etiqueta, color: cat.color, filas: [fila] });
  }

  // las opciones que no tienen filas no se dibujan (un cero hueco no dice nada),
  // salvo que no haya ninguna fila: ahí sí se ve el gráfico vacío
  return [...grupos.entries()].map(([clave, g], i) => ({
    etiqueta: g.etiqueta,
    clave,
    valor: resumir(g.filas, propValor, config.calculo),
    color: g.color ?? PALETA[i % PALETA.length],
  }));
}

/** Las propiedades que se pueden resumir en un gráfico. */
export const propsNumericas = (properties: Property[]): Property[] =>
  properties.filter((p) => p.type === "number" || p.type === "progreso");

/** Las que sirven para agrupar: categorías con pocas posibilidades. */
export const propsDeGrupo = (properties: Property[]): Property[] =>
  properties.filter((p) =>
    ["select", "status", "checkbox", "person", "multiselect"].includes(p.type),
  );

/** Formato corto de un número: 1,5 k, 2,3 M… (para los ejes y las etiquetas). */
export function numeroCorto(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")} k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1).replace(/\.0$/, "");
}

/** Rótulo de la forma del gráfico, para los botones. */
export const FORMAS: { id: ChartConfig["tipo"]; label: string }[] = [
  { id: "barra", label: "Barras" },
  { id: "barra-h", label: "Barras horizontales" },
  { id: "linea", label: "Línea" },
  { id: "dona", label: "Dona" },
  { id: "numero", label: "Número" },
];

export const CALCULOS_GRAFICO: { id: ChartCalculo; label: string }[] = [
  { id: "suma", label: "Suma" },
  { id: "promedio", label: "Promedio" },
  { id: "contar", label: "Conteo" },
  { id: "max", label: "Máximo" },
  { id: "min", label: "Mínimo" },
];
