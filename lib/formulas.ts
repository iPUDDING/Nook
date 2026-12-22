/**
 * Fórmulas como propiedad (informe #17).
 *
 * Una propiedad de tipo `formula` no guarda nada en la fila: su valor se **calcula
 * al leer** a partir de las demás propiedades. Igual que los backlinks y las
 * menciones, se deriva del documento en vez de guardarse: un valor guardado se
 * desincroniza apenas alguien edita la celda de la que depende, y entonces la
 * columna miente con toda tranquilidad.
 *
 * El lenguaje
 * -----------
 * Es una expresión por celda, con lo que hace falta para trabajar de verdad y no
 * un lenguaje de programación:
 *
 *     prop("Precio") * prop("Cantidad")
 *     if(prop("Estado") = "Terminado", "sí", "no")
 *     concat(prop("Nombre"), " — ", prop("Área"))
 *     round(prop("Total") / 3, 2)
 *     days(today(), prop("Vence"))
 *     if(empty(prop("Responsable")), "sin dueño", prop("Responsable"))
 *
 * Números, textos entre comillas, `+ - * / %`, comparaciones (`=`, `!=`, `<`, `>`,
 * `<=`, `>=`), `&&`, `||`, `!`, paréntesis, y las funciones de abajo.
 *
 * Listas (#17)
 * -------------
 * Una celda de varias opciones (multiselección, relación) no es un texto: es una
 * lista. Hasta la ola 31 el lenguaje la aplanaba a `"a, b, c"` y no había forma de
 * contar cuántos eran ni de sumar lo que hay adentro. Ahora `lista("…")` devuelve
 * los elementos y las funciones de abajo trabajan sobre ellos:
 *
 *     contar(lista("Etiquetas"))
 *     unir(" / ", lista("Etiquetas"))
 *     incluye(lista("Etiquetas"), "urgente")
 *     suma(lista("Horas"))
 *
 * La relación se resuelve a los **títulos** de las filas destino cuando el contexto
 * trae `pages` (lo normal dentro de la app); si no, quedan los ids, que es lo único
 * que la celda guarda.
 */

import { evaluarRollup, filasRelacionadas, idsRelacion, textoRelacion } from "./relaciones";
import type { CellValue, DbRow, Page, Property } from "./types";

export interface ContextoFormula {
  /** la fila sobre la que se calcula */
  row: DbRow;
  /** propiedades de la base, para resolver `prop("Nombre")` */
  props: Property[];
  /** hoy, en ms: se pasa desde afuera para que el resultado sea reproducible */
  ahora?: number;
  /**
   * Todas las páginas del espacio de trabajo. Hace falta para dos cosas que no se
   * pueden inventar desde la fila: resolver una **relación** a los títulos de las
   * filas destino y leer un **rollup**. Sin `pages`, `prop()` devuelve los ids y un
   * rollup devuelve `null` — la fórmula no miente, simplemente no tiene con qué.
   */
  pages?: Record<string, Page>;
}

export type ResultadoFormula =
  | { ok: true; valor: number | string | boolean | null | (number | string | boolean | null)[] }
  | { ok: false; error: string };

/* -------------------------------------------------------------------------- */
/*  Tokenizador                                                               */
/* -------------------------------------------------------------------------- */

type Token =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "op"; v: string }
  | { t: "id"; v: string }
  | { t: "fin" };

const OPERADORES = ["<=", ">=", "!=", "==", "=", "<", ">", "+", "-", "*", "/", "%", "(", ")", ",", "!", "&", "|"];

function tokenizar(fuente: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < fuente.length) {
    const c = fuente[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    // número (con signo negativo como operador aparte, no acá)
    if (/\d/.test(c) || (c === "." && /\d/.test(fuente[i + 1] ?? ""))) {
      let j = i;
      while (j < fuente.length && /[\d.]/.test(fuente[j])) j++;
      tokens.push({ t: "num", v: Number(fuente.slice(i, j)) });
      i = j;
      continue;
    }
    // texto entre comillas dobles o simples; `\"` escapa la comilla
    if (c === '"' || c === "'") {
      const comilla = c;
      let j = i + 1;
      let texto = "";
      while (j < fuente.length && fuente[j] !== comilla) {
        if (fuente[j] === "\\" && j + 1 < fuente.length) {
          texto += fuente[j + 1];
          j += 2;
          continue;
        }
        texto += fuente[j];
        j++;
      }
      if (j >= fuente.length) throw new Error("Falta cerrar las comillas");
      tokens.push({ t: "str", v: texto });
      i = j + 1;
      continue;
    }
    // identificador: función o palabra clave
    if (/[A-Za-z_áéíóúñÁÉÍÓÚÑ]/.test(c)) {
      let j = i;
      while (j < fuente.length && /[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ.]/.test(fuente[j])) j++;
      tokens.push({ t: "id", v: fuente.slice(i, j) });
      i = j;
      continue;
    }
    const op = OPERADORES.find((o) => fuente.startsWith(o, i));
    if (!op) throw new Error(`No entiendo “${c}”`);
    tokens.push({ t: "op", v: op });
    i += op.length;
  }
  tokens.push({ t: "fin" });
  return tokens;
}

/* -------------------------------------------------------------------------- */
/*  Valores                                                                   */
/* -------------------------------------------------------------------------- */

type Escalar = number | string | boolean | null;
/** Las listas son planas: anidar listas no le sirve a nadie y complica todo. */
type Valor = Escalar | Escalar[];

const esLista = (v: Valor): v is Escalar[] => Array.isArray(v);

/** Una lista es su texto: `unir` es el caso explícito, esto es el implícito. */
const aTexto = (v: Valor): string => {
  if (esLista(v)) return v.map(aTexto).filter((x) => x !== "").join(", ");
  if (v === null) return "";
  return typeof v === "boolean" ? (v ? "sí" : "no") : String(v);
};

/** A número, tolerando textos numéricos («1.500,50» incluido: es cómo se escribe acá). */
function aNumero(v: Valor): number {
  // una lista no es un número: `suma(lista(...))` es la forma de pedir el total
  if (esLista(v)) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v === null) return 0;
  const limpio = v.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(limpio);
  return Number.isFinite(n) ? n : 0;
}

const verdadero = (v: Valor): boolean => {
  if (esLista(v)) return v.length > 0;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v.trim() !== "" && v.trim().toLowerCase() !== "no";
  return false;
};

/* -------------------------------------------------------------------------- */
/*  Evaluador                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Parser de descenso recursivo con precedencia:
 * `|| < && < comparación < suma < producto < unario < primario`.
 *
 * Se escribe a mano y no con `eval`/`Function`: el texto de una fórmula lo escribe
 * el usuario y termina ejecutándose en el navegador. `eval` sobre ese texto es
 * ejecución de código arbitrario disfrazada de calculadora.
 */
class Evaluador {
  private tokens: Token[];
  private i = 0;
  private ctx: ContextoFormula;

  constructor(fuente: string, ctx: ContextoFormula) {
    this.tokens = tokenizar(fuente);
    this.ctx = ctx;
  }

  private ver() {
    return this.tokens[this.i];
  }

  private comer(): Token {
    return this.tokens[this.i++];
  }

  private esOp(v: string): boolean {
    const t = this.ver();
    return t.t === "op" && t.v === v;
  }

  /** expresión completa; falla si sobra algo (una fórmula con basura al final es un error, no un valor) */
  public completa(): Valor {
    const v = this.o();
    if (this.ver().t !== "fin") throw new Error("Sobra texto al final de la fórmula");
    return v;
  }

  private o(): Valor {
    let v = this.y();
    while (this.esOp("|")) {
      this.comer();
      if (this.esOp("|")) this.comer();
      const d = this.y();
      v = verdadero(v) || verdadero(d);
    }
    return v;
  }

  private y(): Valor {
    let v = this.comparacion();
    while (this.esOp("&")) {
      this.comer();
      if (this.esOp("&")) this.comer();
      const d = this.comparacion();
      v = verdadero(v) && verdadero(d);
    }
    return v;
  }

  private comparacion(): Valor {
    let v = this.suma();
    for (;;) {
      const t = this.ver();
      if (t.t !== "op" || !["=", "==", "!=", "<", ">", "<=", ">="].includes(t.v)) return v;
      this.comer();
      const d = this.suma();
      switch (t.v) {
        case "=":
        case "==":
          // comparación laxa a propósito: `prop("N") = 3` funciona con la celda «3»
          v = typeof v === "string" || typeof d === "string" ? aTexto(v) === aTexto(d) : aNumero(v) === aNumero(d);
          break;
        case "!=":
          v = typeof v === "string" || typeof d === "string" ? aTexto(v) !== aTexto(d) : aNumero(v) !== aNumero(d);
          break;
        case "<":
          v = aNumero(v) < aNumero(d);
          break;
        case ">":
          v = aNumero(v) > aNumero(d);
          break;
        case "<=":
          v = aNumero(v) <= aNumero(d);
          break;
        case ">=":
          v = aNumero(v) >= aNumero(d);
          break;
      }
    }
  }

  private suma(): Valor {
    let v = this.producto();
    for (;;) {
      if (this.esOp("+")) {
        this.comer();
        const d = this.producto();
        // `+` concatena si alguno es texto: es lo que espera quien escribe una fórmula
        v = typeof v === "string" || typeof d === "string" ? aTexto(v) + aTexto(d) : aNumero(v) + aNumero(d);
        continue;
      }
      if (this.esOp("-")) {
        this.comer();
        v = aNumero(v) - aNumero(this.producto());
        continue;
      }
      return v;
    }
  }

  private producto(): Valor {
    let v = this.unario();
    for (;;) {
      if (this.esOp("*")) {
        this.comer();
        v = aNumero(v) * aNumero(this.unario());
        continue;
      }
      if (this.esOp("/")) {
        this.comer();
        const d = aNumero(this.unario());
        if (d === 0) throw new Error("División por cero");
        v = aNumero(v) / d;
        continue;
      }
      if (this.esOp("%")) {
        this.comer();
        const d = aNumero(this.unario());
        if (d === 0) throw new Error("División por cero");
        v = aNumero(v) % d;
        continue;
      }
      return v;
    }
  }

  private unario(): Valor {
    if (this.esOp("-")) {
      this.comer();
      return -aNumero(this.unario());
    }
    if (this.esOp("!")) {
      this.comer();
      return !verdadero(this.unario());
    }
    return this.primario();
  }

  private primario(): Valor {
    const t = this.comer();
    if (t.t === "num") return t.v;
    if (t.t === "str") return t.v;
    if (t.t === "op" && t.v === "(") {
      const v = this.o();
      if (!this.esOp(")")) throw new Error("Falta un paréntesis");
      this.comer();
      return v;
    }
    if (t.t === "id") {
      const nombre = t.v;
      // constante `true`/`false`
      const bajo = nombre.toLowerCase();
      if (bajo === "true" || bajo === "verdadero") return true;
      if (bajo === "false" || bajo === "falso") return false;
      if (!this.esOp("(")) throw new Error(`“${nombre}” no es un valor: ¿faltan los paréntesis?`);
      this.comer();
      const args: Valor[] = [];
      if (!this.esOp(")")) {
        for (;;) {
          args.push(this.o());
          if (this.esOp(",")) {
            this.comer();
            continue;
          }
          break;
        }
      }
      if (!this.esOp(")")) throw new Error(`Falta cerrar “${nombre}(”`);
      this.comer();
      return this.funcion(nombre, args);
    }
    throw new Error("La fórmula está incompleta");
  }

  /** Propiedad por nombre, con el error que el usuario puede entender. */
  private propiedad(nombreArg: Valor): Property {
    const buscado = aTexto(nombreArg).trim().toLowerCase();
    const prop = this.ctx.props.find((p) => p.name.trim().toLowerCase() === buscado);
    if (!prop) throw new Error(`No hay ninguna propiedad “${aTexto(nombreArg)}”`);
    return prop;
  }

  /** Valor de una propiedad como escalar (una lista queda como texto). */
  private valorDeProp(prop: Property): Valor {
    // un rollup se calcula acá mismo: no tiene celda guardada
    if (prop.type === "rollup") {
      if (!this.ctx.pages) return null;
      return evaluarRollup(prop, { row: this.ctx.row, props: this.ctx.props, pages: this.ctx.pages }) as Valor;
    }
    if (prop.type === "relacion") {
      const celda = valorCrudo(this.ctx.row, prop);
      if (this.ctx.pages) return textoRelacion(prop, celda, this.ctx.pages);
      return idsRelacion(celda).join(", ") || null;
    }
    const celda = valorCrudo(this.ctx.row, prop);
    // una selección/estado se compara por el **nombre** de la opción, no por su id
    if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
      return this.nombresDeOpciones(prop, celda).join(", ");
    }
    return celda as Valor;
  }

  /** Valor de una propiedad como lista de elementos. */
  private listaDeProp(prop: Property): Valor[] {
    if (prop.type === "rollup") {
      const v = this.valorDeProp(prop);
      return v === null ? [] : [v];
    }
    if (prop.type === "relacion") {
      const celda = valorCrudo(this.ctx.row, prop);
      if (!this.ctx.pages) return idsRelacion(celda);
      return filasRelacionadas(prop, celda, this.ctx.pages).map((f) => f.titulo);
    }
    const celda = valorCrudo(this.ctx.row, prop);
    if (prop.type === "multiselect" || prop.type === "select" || prop.type === "status") {
      return this.nombresDeOpciones(prop, celda);
    }
    if (prop.type === "checkbox") return celda === true ? [true] : [];
    // un texto con comas es una lista escrita a mano; sin comas, es un elemento
    if (prop.type === "text" && typeof celda === "string") {
      return celda
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    }
    return celda === null || celda === "" ? [] : [celda as Valor];
  }

  private nombresDeOpciones(prop: Property, celda: CellValue): string[] {
    if (typeof celda !== "string" || !celda) return [];
    return celda
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((id) => prop.options?.find((o) => o.id === id)?.name ?? id);
  }

  /** Cualquier valor como lista: un texto se parte por comas, como en `lista()`. */
  private aLista(v: Valor): Valor[] {
    if (esLista(v)) return v;
    if (v === null) return [];
    if (typeof v === "string") {
      const partes = v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      return partes.length > 1 ? partes : v === "" ? [] : [v];
    }
    return [v];
  }

  private funcion(nombre: string, args: Valor[]): Valor {
    const n = nombre.toLowerCase();
    const arg = (i: number): Valor => args[i] ?? null;
    const num = (i: number) => aNumero(arg(i));

    switch (n) {
      case "prop": {
        const prop = this.propiedad(arg(0));
        if (prop.type === "formula") throw new Error("Una fórmula no puede leer otra fórmula");
        return this.valorDeProp(prop);
      }
      case "lista": {
        const prop = this.propiedad(arg(0));
        if (prop.type === "formula") throw new Error("Una fórmula no puede leer otra fórmula");
        return this.listaDeProp(prop) as Escalar[];
      }
      case "contar": {
        const l = this.aLista(arg(0));
        return l.length;
      }
      case "suma": {
        // suma() sin lista suma los argumentos: `suma(1, 2, 3)`
        const l = args.length > 1 ? args : this.aLista(arg(0));
        return l.reduce<number>((a, v) => a + aNumero(v), 0);
      }
      case "promedio": {
        const l = args.length > 1 ? args : this.aLista(arg(0));
        const nums = l.map(aNumero);
        if (!nums.length) throw new Error("promedio necesita al menos un número");
        return nums.reduce((a, b) => a + b, 0) / nums.length;
      }
      case "unir": {
        const sep = aTexto(arg(0));
        const l = this.aLista(arg(1));
        return l.map(aTexto).filter((x) => x !== "").join(sep);
      }
      case "incluye": {
        const l = this.aLista(arg(0));
        const buscado = aTexto(arg(1)).trim().toLowerCase();
        return l.some((v) => aTexto(v).trim().toLowerCase() === buscado);
      }
      case "primero": {
        const l = this.aLista(arg(0));
        return l.length ? l[0] : null;
      }
      case "if":
        if (args.length < 2) throw new Error("if necesita al menos dos argumentos");
        return verdadero(arg(0)) ? arg(1) : arg(2);
      case "empty":
        return arg(0) === null || aTexto(arg(0)).trim() === "";
      case "concat": {
        // concat() aplana lo que le den: una lista entra como su texto
        return args.map((a) => aTexto(a)).join("");
      }
      case "length": {
        const v = arg(0);
        return esLista(v) ? v.length : aTexto(v).length;
      }
      case "upper":
        return aTexto(arg(0)).toUpperCase();
      case "lower":
        return aTexto(arg(0)).toLowerCase();
      case "round": {
        const dec = args.length > 1 ? Math.max(0, Math.min(8, num(1))) : 0;
        const factor = 10 ** dec;
        return Math.round(aNumero(arg(0)) * factor) / factor;
      }
      case "min":
        return Math.min(...args.map((_, i) => num(i)));
      case "max":
        return Math.max(...args.map((_, i) => num(i)));
      case "abs":
        return Math.abs(num(0));
      case "today": {
        const d = new Date(this.ctx.ahora ?? Date.now());
        const dos = (x: number) => String(x).padStart(2, "0");
        return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
      }
      case "days": {
        // days(a, b): días de a hasta b; negativo si b es anterior
        const a = fechaMs(aTexto(arg(0)));
        const b = fechaMs(aTexto(arg(1)));
        if (a === null || b === null) throw new Error("days necesita dos fechas");
        return Math.round((b - a) / 86_400_000);
      }
      case "year":
      case "month":
      case "day": {
        const ms = fechaMs(aTexto(arg(0)));
        if (ms === null) throw new Error(`${n} necesita una fecha`);
        const d = new Date(ms);
        return n === "year" ? d.getFullYear() : n === "month" ? d.getMonth() + 1 : d.getDate();
      }
      default:
        throw new Error(`No existe la función “${nombre}”`);
    }
  }
}

/** Valor crudo de una celda, sin derivados (las fórmulas leen celdas, no otras fórmulas). */
function valorCrudo(row: DbRow, prop: Property): CellValue {
  if (prop.type === "checkbox") return row.cells[prop.id] === true;
  return row.cells[prop.id] ?? null;
}

/** `YYYY-MM-DD` → ms a medianoche local. */
function fechaMs(texto: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isFinite(t) ? t : null;
}

/* -------------------------------------------------------------------------- */
/*  API                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Evalúa la fórmula de una propiedad sobre una fila.
 *
 * Nunca lanza: un error de fórmula se devuelve como `{ ok: false }` y la celda lo
 * muestra. Una columna calculada que rompe la tabla entera por un nombre mal
 * escrito es peor que la columna mostrando el error.
 */
export function evaluarFormula(prop: Property, ctx: ContextoFormula): ResultadoFormula {
  const fuente = (prop.formula ?? "").trim();
  if (!fuente) return { ok: false, error: "La fórmula está vacía" };
  try {
    const valor = new Evaluador(fuente, ctx).completa();
    return { ok: true, valor: valor === undefined ? null : valor };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error en la fórmula" };
  }
}

/** Texto de la celda calculada, o el error con `#`. */
export function textoFormula(prop: Property, ctx: ContextoFormula): string {
  const r = evaluarFormula(prop, ctx);
  if (!r.ok) return `#${r.error}`;
  if (r.valor === null) return "";
  if (typeof r.valor === "boolean") return r.valor ? "sí" : "no";
  if (typeof r.valor === "number") {
    // sin decimales de más: 3 y no 3.0000000000000004
    return Number.isInteger(r.valor) ? String(r.valor) : String(Math.round(r.valor * 1e6) / 1e6);
  }
  // una lista se lee como su texto: `unir()` existe cuando importa el separador
  return aTexto(r.valor);
}

/** `true` si la fórmula se puede evaluar sin error (para avisar mientras se escribe). */
export const formulaValida = (prop: Property, ctx: ContextoFormula): boolean => evaluarFormula(prop, ctx).ok;

/** Fórmulas de arranque, para el menú de la propiedad. */
export const EJEMPLOS_FORMULA = [
  'prop("Precio") * prop("Cantidad")',
  'if(prop("Estado") = "Terminado", "listo", "pendiente")',
  'concat(prop("Nombre"), " — ", prop("Área"))',
  "days(today(), prop(\"Vence\"))",
  'unir(" / ", lista("Etiquetas"))',
  'contar(lista("Etiquetas"))',
];
