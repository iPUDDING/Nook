/**
 * Importar CSV como base de datos (informe #58).
 *
 * Un CSV es la forma más común en que los datos llegan a mano: una exportación de
 * la planilla, del banco, de otra herramienta. Pegarlo como texto sería tirar la
 * estructura; acá se convierte en una base real —propiedades, filas y tipos— que
 * después se puede filtrar, ordenar y resumir con todo lo que ya existe.
 *
 * Decisiones
 * ----------
 *  - **Separador detectado**, no asumido: `,`, `;` y tabulación. En una planilla en
 *    español el separador suele ser `;` (porque la coma es el decimal), así que
 *    asumir `,` rompería la mitad de los archivos.
 *  - **Comillas RFC 4180**: comas y saltos de línea dentro de comillas, y `""` como
 *    comilla escapada. Es lo que exporta cualquier planilla decente.
 *  - **Tipos por columna**, mirando *todas* las filas y no la primera: una columna
 *    es numérica si todos los valores no vacíos son números. Con la primera fila
 *    alcanzaría para equivocarse en la primera celda vacía.
 *  - **Sin adivinar fechas ambiguas**: sólo `YYYY-MM-DD` y `DD/MM/YYYY` (formato de
 *    acá). `03/04/2026` es el 3 de abril y no el 4 de marzo; adivinar el otro orden
 *    sería inventar datos.
 *  - Nombres de columna repetidos o vacíos se arreglan (`Columna`, `Columna 2`):
 *    una base con dos propiedades con el mismo nombre no se puede editar.
 */

import { textoFecha } from "./fechas";
import { valorDe } from "./props";
import type { CellValue, DbRow, PropType, Property } from "./types";

/** Lo que se puede importar a una base: los tipos que un CSV puede expresar. */
export type TipoImportado = "title" | "text" | "number" | "date" | "checkbox" | "select";

export interface ColumnaCsv {
  nombre: string;
  tipo: TipoImportado;
  /** valores distintos, en orden de aparición: para las columnas de selección */
  opciones: string[];
}

export interface CsvImportado {
  columnas: ColumnaCsv[];
  filas: string[][];
  separador: string;
  /** filas descartadas por estar completamente vacías */
  vacias: number;
}

/**
 * Corta el texto en filas y celdas respetando comillas.
 *
 * Se escribe a mano porque hace falta control total del caso raro (comilla dentro
 * de comilla, salto de línea dentro de una celda) y porque una dependencia más
 * para cuarenta líneas de código no se paga.
 */
export function parsearCsv(texto: string, separador?: string): { filas: string[][]; separador: string } {
  // BOM de Excel: si queda, la primera columna se llama «\uFEFFNombre» y nadie entiende por qué
  const limpio = texto.replace(/^\uFEFF/, "");
  const sep = separador ?? detectarSeparador(limpio);
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;

  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];

    if (entreComillas) {
      if (c === '"') {
        if (limpio[i + 1] === '"') {
          celda += '"';
          i++;
        } else {
          entreComillas = false;
        }
      } else {
        celda += c;
      }
      continue;
    }

    if (c === '"') {
      entreComillas = true;
      continue;
    }
    if (c === sep) {
      fila.push(celda);
      celda = "";
      continue;
    }
    if (c === "\r") continue; // CRLF: el \n siguiente cierra la fila
    if (c === "\n") {
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
      continue;
    }
    celda += c;
  }

  // la última celda y fila quedan abiertas si el archivo no termina en salto
  if (celda !== "" || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }

  return { filas, separador: sep };
}

/**
 * Separador más probable, contando fuera de comillas.
 *
 * Se cuentan los tres candidatos en la primera línea con contenido y gana el que
 * más aparece; el tabulado primero porque un TSV siempre es tabulado.
 */
export function detectarSeparador(texto: string): string {
  const primera = texto.split("\n").find((l) => l.trim() !== "") ?? "";
  const contar = (sep: string) => {
    let n = 0;
    let comillas = false;
    for (const c of primera) {
      if (c === '"') comillas = !comillas;
      else if (!comillas && c === sep) n++;
    }
    return n;
  };
  const candidatos: [string, number][] = [
    ["\t", contar("\t")],
    [";", contar(";")],
    [",", contar(",")],
  ];
  candidatos.sort((a, b) => b[1] - a[1]);
  // sin ningún separador el archivo es una sola columna: da igual cuál se devuelva
  return candidatos[0][1] > 0 ? candidatos[0][0] : ",";
}

const ES_NUMERO = /^-?\d+(?:[.,]\d+)?$/;
const ES_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const ES_FECHA_DMA = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ES_BOOL = /^(sí|si|no|true|false|x|✓|verdadero|falso)$/i;

/** Número de una celda: se acepta coma decimal (planillas en español). */
function aNumero(valor: string): number | null {
  const limpio = valor.trim().replace(/\s/g, "");
  if (!ES_NUMERO.test(limpio)) return null;
  const n = Number(limpio.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Fecha en ISO a partir de `YYYY-MM-DD` o `DD/MM/YYYY`. */
export function aFecha(valor: string): string | null {
  const v = valor.trim();
  if (ES_FECHA_ISO.test(v)) return v;
  const m = ES_FECHA_DMA.exec(v);
  if (!m) return null;
  const [, dia, mes, anio] = m;
  const d = Number(dia);
  const ms = Number(mes);
  if (d < 1 || d > 31 || ms < 1 || ms > 12) return null;
  return `${anio}-${String(ms).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Tipo de una columna mirando todos sus valores no vacíos. */
function tipoDeColumna(valores: string[]): TipoImportado {
  const noVacios = valores.map((v) => v.trim()).filter((v) => v !== "");
  if (noVacios.length === 0) return "text";
  if (noVacios.every((v) => ES_BOOL.test(v))) return "checkbox";
  if (noVacios.every((v) => aNumero(v) !== null)) return "number";
  if (noVacios.every((v) => aFecha(v) !== null)) return "date";
  return "text";
}

/**
 * Convierte el texto de un CSV en base de datos.
 *
 * La **primera fila es el encabezado**. Si el archivo no tiene encabezado no se
 * puede adivinar: se asume que sí, y una columna llamada como el primer dato es un
 * problema visible y arreglable, a diferencia de perder la primera fila en
 * silencio.
 */
export function csvABase(texto: string, nuevoId: () => string): CsvImportado & { propiedades: Property[]; filasListas: DbRow[] } {
  const { filas, separador } = parsearCsv(texto);
  const encabezado = (filas[0] ?? []).map((c) => c.trim());
  const cuerpo = filas.slice(1);

  // nombres únicos y no vacíos
  const usados = new Map<string, number>();
  const nombres = (encabezado.length > 0 ? encabezado : ["Columna"]).map((crudo, i) => {
    const base = crudo || `Columna ${i + 1}`;
    const n = (usados.get(base) ?? 0) + 1;
    usados.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  });

  const anchos = nombres.length;
  let vacias = 0;
  const filasLimpias = cuerpo
    .map((f) => {
      const celdas = [...f];
      // filas cortas se rellenan, filas largas se descartan en el exceso
      while (celdas.length < anchos) celdas.push("");
      return celdas.slice(0, anchos);
    })
    .filter((f) => {
      const vacia = f.every((c) => c.trim() === "");
      if (vacia) vacias++;
      return !vacia;
    });

  const columnas: ColumnaCsv[] = nombres.map((nombre, i) => {
    const valores = filasLimpias.map((f) => f[i] ?? "");
    const tipo: TipoImportado = i === 0 ? "title" : tipoDeColumna(valores);
    const opciones =
      tipo === "text"
        ? [...new Set(valores.map((v) => v.trim()).filter(Boolean))]
        : [];
    /**
     * Texto con pocos valores distintos **y cortos** se ofrece como selección: es
     * el caso «Estado: pendiente / cerrado». La condición de longitud no es
     * capricho: una columna de notas también repite tres valores en un archivo
     * chico, y convertirla en una lista cerrada obligaría a inventar opciones para
     * cualquier nota nueva. Ante la duda, texto: convertirlo después es un clic,
     * recuperar lo que se perdió no.
     */
    const esLista =
      tipo === "text" &&
      opciones.length > 0 &&
      opciones.length <= 6 &&
      opciones.every((o) => o.length <= 20);
    return { nombre, tipo: esLista ? "select" : tipo, opciones };
  });

  const propiedades: Property[] = columnas.map((c, i) => {
    const base: Property = { id: `csv${i + 1}`, name: c.nombre, type: c.tipo as PropType };
    if (c.tipo === "select") {
      return {
        ...base,
        options: c.opciones.map((nombre, k) => ({
          id: `op${i + 1}_${k + 1}`,
          name: nombre,
          color: "gray",
        })),
      };
    }
    if (c.tipo === "number") return { ...base, numberFormat: "numero" };
    return base;
  });

  const filasListas: DbRow[] = filasLimpias.map((f) => {
    const cells: Record<string, CellValue> = {};
    columnas.forEach((c, i) => {
      const valor = (f[i] ?? "").trim();
      if (valor === "") return; // celda vacía: no se guarda, la base no miente con 0
      const propId = `csv${i + 1}`;
      if (c.tipo === "number") cells[propId] = aNumero(valor) ?? valor;
      else if (c.tipo === "date") cells[propId] = aFecha(valor) ?? valor;
      else if (c.tipo === "checkbox") cells[propId] = /^(sí|si|true|x|✓|verdadero)$/i.test(valor);
      else if (c.tipo === "select") {
        const op = propiedades[i].options?.find((o) => o.name.toLowerCase() === valor.toLowerCase());
        cells[propId] = op?.id ?? valor;
      } else cells[propId] = valor;
    });
    return { id: nuevoId(), cells, createdAt: Date.now() };
  });

  return { columnas, filas: filasLimpias, separador, vacias, propiedades, filasListas };
}

/* -------------------------------------------------------------------------- */
/*  Exportar                                                                  */
/* -------------------------------------------------------------------------- */

/** Comillas RFC 4180 sólo cuando hacen falta. */
const celda = (valor: string): string =>
  /[",;\n\r]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;

/**
 * Un valor de celda como texto plano, para exportar.
 *
 * Se exporta **lo que se ve**, no el id guardado: en un CSV, `opt_3x9` no le sirve
 * a nadie. Los tipos que no tienen valor propio —botón, fórmula, rollup— no se
 * exportan como columna: una fórmula sin su motor de evaluación al lado sería una
 * columna vacía con un nombre prometedor.
 */
function valorExportable(valor: CellValue, prop: Property): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (prop.type === "checkbox") return valor === true ? "sí" : "";
  if (prop.type === "select" || prop.type === "status") {
    return prop.options?.find((o) => o.id === valor)?.name ?? "";
  }
  if (prop.type === "multiselect") {
    const ids = Array.isArray(valor) ? valor : [valor];
    return ids
      .map((id) => prop.options?.find((o) => o.id === id)?.name ?? "")
      .filter(Boolean)
      .join(", ");
  }
  if (prop.type === "person") {
    return PERSONAS.find((p) => p.id === valor)?.name ?? "";
  }
  if (typeof valor === "number") return String(valor);
  if (typeof valor === "boolean") return valor ? "sí" : "";
  if (Array.isArray(valor)) return valor.join(", ");
  return String(valor);
}

/** Nombres de las personas, inyectados desde el seed (sin acoplar el módulo). */
let PERSONAS: { id: string; name: string }[] = [];
export function personasParaExportar(lista: { id: string; name: string }[]) {
  PERSONAS = lista;
}

/**
 * Una base → CSV (informe #59).
 *
 * Va con `;` como separador por la misma razón que el importador detecta el punto
 * y coma: en una planilla en español la coma es el decimal, y un CSV con `1,5` y
 * comas de campo es ilegible. Se puede abrir con Excel, Calc y Numbers sin tocar
 * ninguna opción, y volver a importarlo acá devuelve la misma base.
 */
export function baseACSV(
  properties: Property[],
  rows: DbRow[],
  orden?: (r: DbRow[]) => DbRow[],
  miembros?: { id: string; name: string }[],
): string {
  const props = properties.filter((p) => p.type !== "boton" && p.type !== "formula" && p.type !== "rollup");
  const filas = orden ? orden(rows) : rows;
  const lineas = [props.map((p) => celda(p.name)).join(";")];
  for (const row of filas) {
    lineas.push(
      props
        .map((p) => {
          /**
           * `valorDe` y no la celda cruda: «creado el», «creado por» y «editado
           * por» no guardan celda y saldrían vacíos (informes #28 y #59).
           */
          const valor = valorDe(row, p);
          if (p.type === "creado_por" || p.type === "editado_por") {
            const id = typeof valor === "string" ? valor : "";
            return celda(miembros?.find((m) => m.id === id)?.name ?? "");
          }
          if (p.type === "date") {
            return celda(textoFecha(valor, { rango: p.rango, hora: p.hora, zona: p.zona }));
          }
          /**
           * Dependencias (informe #27): la celda guarda ids de filas de la misma
           * base. Exportar ids no le sirve a nadie, así que sale el título de cada
           * fila esperada, igual que «creado por» sale con el nombre y no con el id.
           */
          if (p.type === "depende_de") {
            const tituloId = properties.find((x) => x.type === "title")?.id ?? "title";
            const nombres = String(valor ?? "")
              .split(",")
              .map((id) => id.trim())
              .filter(Boolean)
              .map((id) => rows.find((r) => r.id === id))
              .filter((r): r is DbRow => !!r)
              .map((r) => String(r.cells[tituloId] ?? "").trim())
              .filter(Boolean);
            return celda(nombres.join(", "));
          }
          return celda(valorExportable(valor, p));
        })
        .join(";"),
    );
  }
  return lineas.join("\r\n") + "\r\n";
}
