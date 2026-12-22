/**
 * Resaltado de sintaxis del bloque de código.
 *
 * Por qué a mano
 * --------------
 * El informe pide «código con lenguaje y resaltado». Un resaltador de verdad
 * (Prism, highlight.js, Shiki) pesa entre 30 kB y 1 MB y trae su propio modelo de
 * tokenizado — y este proyecto tiene una regla: cero dependencias nuevas. Lo que
 * hace falta acá es mucho menos: colorear **palabras clave, cadenas, números y
 * comentarios** de los lenguajes que alguien escribe en una nota. Eso son unas
 * cien líneas de escáner y ningún árbol de sintaxis.
 *
 * Lo que **no** hace, dicho sin vueltas: no valida el código, no entiende
 * lenguajes que no estén en la lista y no colorea identificadores ni tipos. Un
 * token mal clasificado sigue siendo texto legible (el resaltado nunca cambia el
 * contenido), así que equivocarse acá no puede perder nada.
 */

import { decodeEntities } from "./speech";

/** Los lenguajes ofrecidos en el selector. Lista cerrada: se sanea así. */
export const LENGUAJES = [
  "texto",
  "javascript",
  "typescript",
  "json",
  "python",
  "sql",
  "bash",
  "html",
  "css",
] as const;

export type Lenguaje = (typeof LENGUAJES)[number];

/** Etiqueta corta para el `<select>` del bloque. */
export const NOMBRE_LENGUAJE: Record<Lenguaje, string> = {
  texto: "Texto",
  javascript: "JavaScript",
  typescript: "TypeScript",
  json: "JSON",
  python: "Python",
  sql: "SQL",
  bash: "Shell",
  html: "HTML",
  css: "CSS",
};

/** Nombre que se usa en el cercado de Markdown (```js). */
export const CERCO_MARKDOWN: Record<Lenguaje, string> = {
  texto: "",
  javascript: "js",
  typescript: "ts",
  json: "json",
  python: "py",
  sql: "sql",
  bash: "sh",
  html: "html",
  css: "css",
};

/** `true` si el valor guardado es un lenguaje conocido. */
export const esLenguaje = (v: unknown): v is Lenguaje =>
  typeof v === "string" && (LENGUAJES as readonly string[]).includes(v);

/** Lenguaje normalizado (lo que no se reconoce cae a texto plano). */
export const lenguajeDe = (v: unknown): Lenguaje => (esLenguaje(v) ? v : "texto");

/* ========================================================================== */
/*                            Texto plano del bloque                          */
/* ========================================================================== */

export const escaparHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * HTML del bloque → texto del código, **sin colapsar espacios**.
 *
 * `htmlToText` (de `speech.ts`) sirve para leer prosa, pero colapsa espacios y
 * recorta: en un bloque de código eso borra la indentación de Python. Acá sólo
 * se quitan las etiquetas y se decodifican las entidades.
 */
export function textoDeCodigo(html: string): string {
  if (!html) return "";
  const sinEtiquetas = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(sinEtiquetas).replace(/\u00a0/g, " ");
}

/* ========================================================================== */
/*                              Reglas por lenguaje                           */
/* ========================================================================== */

interface Reglas {
  /** palabras que se pintan como palabra clave */
  claves: string[];
  /** literales (true/false/null…) con otro color */
  literales: string[];
  /** prefijos de comentario de una línea */
  comentarioLinea: string[];
  /** par de apertura/cierre de comentario en bloque */
  comentarioBloque?: [string, string];
  /** comillas que abren una cadena */
  comillas: string[];
  /** `true` si `#` abre comentario sólo al principio de palabra (`#id` en CSS no lo es) */
  numeralEsComentario?: boolean;
}

const JS = [
  "async", "await", "break", "case", "catch", "class", "const", "continue", "debugger",
  "default", "delete", "do", "else", "export", "extends", "finally", "for", "from",
  "function", "get", "if", "import", "in", "instanceof", "let", "new", "of", "return",
  "set", "static", "super", "switch", "this", "throw", "try", "typeof", "var", "void",
  "while", "with", "yield",
];

const TS_EXTRA = [
  "abstract", "any", "as", "boolean", "declare", "enum", "implements", "interface",
  "keyof", "namespace", "never", "number", "private", "protected", "public", "readonly",
  "satisfies", "string", "type", "unknown",
];

const PY = [
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
  "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while",
  "with", "yield",
];

const SQL = [
  "add", "all", "alter", "and", "as", "asc", "between", "by", "case", "create", "delete",
  "desc", "distinct", "drop", "else", "end", "exists", "from", "group", "having", "in",
  "index", "inner", "insert", "into", "is", "join", "left", "like", "limit", "not",
  "null", "offset", "on", "or", "order", "outer", "primary", "references", "right",
  "select", "set", "table", "then", "union", "unique", "update", "values", "when",
  "where", "with",
];

const BASH = [
  "case", "cd", "do", "done", "echo", "elif", "else", "esac", "eval", "exec", "exit",
  "export", "fi", "for", "function", "if", "in", "local", "read", "return", "set",
  "shift", "source", "then", "trap", "until", "while",
];

const REGLAS: Record<Exclude<Lenguaje, "texto" | "html" | "css">, Reglas> = {
  javascript: {
    claves: JS,
    literales: ["true", "false", "null", "undefined", "NaN", "Infinity"],
    comentarioLinea: ["//"],
    comentarioBloque: ["/*", "*/"],
    comillas: ['"', "'", "`"],
  },
  typescript: {
    claves: [...JS, ...TS_EXTRA],
    literales: ["true", "false", "null", "undefined"],
    comentarioLinea: ["//"],
    comentarioBloque: ["/*", "*/"],
    comillas: ['"', "'", "`"],
  },
  json: {
    claves: [],
    literales: ["true", "false", "null"],
    comentarioLinea: [],
    comillas: ['"'],
  },
  python: {
    claves: PY,
    literales: ["True", "False", "None", "self"],
    comentarioLinea: ["#"],
    comillas: ['"', "'"],
  },
  sql: {
    claves: SQL,
    literales: ["true", "false", "null"],
    comentarioLinea: ["--"],
    comentarioBloque: ["/*", "*/"],
    comillas: ["'", '"'],
  },
  bash: {
    claves: BASH,
    literales: ["true", "false"],
    comentarioLinea: ["#"],
    comillas: ['"', "'"],
  },
};

/* ========================================================================== */
/*                                 Escáner                                    */
/* ========================================================================== */

const esLetra = (c: string) => /[A-Za-z_$@]/.test(c) || c.charCodeAt(0) > 127;
const esDigito = (c: string) => c >= "0" && c <= "9";

const envolver = (clase: string, texto: string) =>
  `<span class="tok-${clase}">${escaparHtml(texto)}</span>`;

/** Escáner genérico: comentarios, cadenas, números, palabras clave y literales. */
function escanear(codigo: string, reglas: Reglas): string {
  const claves = new Set(reglas.claves.map((k) => k.toLowerCase()));
  const literales = new Set(reglas.literales);
  const partes: string[] = [];
  let i = 0;

  /** el comentario de línea sólo abre al principio de línea o tras un espacio */
  const abreComentario = (pos: number): string | null => {
    for (const prefijo of reglas.comentarioLinea) {
      if (!codigo.startsWith(prefijo, pos)) continue;
      // `#id` en CSS y `a # b` en un texto no son comentarios: hace falta que
      // antes haya espacio, salto de línea o nada
      const anterior = pos === 0 ? "" : codigo[pos - 1];
      if (reglas.numeralEsComentario && anterior && !/\s/.test(anterior)) continue;
      return prefijo;
    }
    return null;
  };

  while (i < codigo.length) {
    const c = codigo[i];

    const comentario = abreComentario(i);
    if (comentario) {
      let fin = codigo.indexOf("\n", i);
      if (fin < 0) fin = codigo.length;
      partes.push(envolver("com", codigo.slice(i, fin)));
      i = fin;
      continue;
    }

    if (reglas.comentarioBloque && codigo.startsWith(reglas.comentarioBloque[0], i)) {
      const cierre = codigo.indexOf(reglas.comentarioBloque[1], i + reglas.comentarioBloque[0].length);
      const fin = cierre < 0 ? codigo.length : cierre + reglas.comentarioBloque[1].length;
      partes.push(envolver("com", codigo.slice(i, fin)));
      i = fin;
      continue;
    }

    if (reglas.comillas.includes(c)) {
      let j = i + 1;
      while (j < codigo.length) {
        if (codigo[j] === "\\") {
          j += 2;
          continue;
        }
        if (codigo[j] === c) {
          j += 1;
          break;
        }
        // una cadena sin cerrar no se come el resto del bloque
        if (codigo[j] === "\n" && c !== "`") break;
        j += 1;
      }
      partes.push(envolver("str", codigo.slice(i, j)));
      i = j;
      continue;
    }

    if (esDigito(c) || (c === "." && esDigito(codigo[i + 1] ?? ""))) {
      let j = i;
      while (j < codigo.length && /[0-9a-fA-FxX._eE+-]/.test(codigo[j])) {
        // el `+`/`-` sólo sigue a un exponente: `1e+5` sigue, `1+2` no
        if ((codigo[j] === "+" || codigo[j] === "-") && !/[eE]/.test(codigo[j - 1] ?? "")) break;
        j += 1;
      }
      partes.push(envolver("num", codigo.slice(i, j)));
      i = j;
      continue;
    }

    if (esLetra(c)) {
      let j = i;
      while (j < codigo.length && (esLetra(codigo[j]) || esDigito(codigo[j]) || codigo[j] === "-")) j += 1;
      const palabra = codigo.slice(i, j);
      if (claves.has(palabra.toLowerCase())) partes.push(envolver("key", palabra));
      else if (literales.has(palabra)) partes.push(envolver("lit", palabra));
      else partes.push(escaparHtml(palabra));
      i = j;
      continue;
    }

    // todo lo demás (espacios, operadores, llaves) va tal cual, escapado
    partes.push(escaparHtml(c));
    i += 1;
  }

  return partes.join("");
}

/** HTML: etiquetas, atributos, valores y comentarios `<!-- -->`. */
function escanearHtml(codigo: string): string {
  const partes: string[] = [];
  let i = 0;
  while (i < codigo.length) {
    if (codigo.startsWith("<!--", i)) {
      const cierre = codigo.indexOf("-->", i + 4);
      const fin = cierre < 0 ? codigo.length : cierre + 3;
      partes.push(envolver("com", codigo.slice(i, fin)));
      i = fin;
      continue;
    }
    if (codigo[i] === "<") {
      const cierre = codigo.indexOf(">", i);
      const fin = cierre < 0 ? codigo.length : cierre + 1;
      const trozo = codigo.slice(i, fin);
      // dentro de la etiqueta: nombre en `tag`, atributos en `attr`, valores en `str`
      const marcado = escaparHtml(trozo)
        .replace(/^(&lt;\/?)([\w:-]+)/, (_m, abre: string, nombre: string) => `${abre}<span class="tok-tag">${nombre}</span>`)
        .replace(/([\w:-]+)=/g, '<span class="tok-attr">$1</span>=')
        .replace(/(&quot;[^&]*?&quot;|'[^']*?')/g, '<span class="tok-str">$1</span>');
      partes.push(marcado);
      i = fin;
      continue;
    }
    // texto suelto hasta el próximo `<`
    const siguiente = codigo.indexOf("<", i);
    const fin = siguiente < 0 ? codigo.length : siguiente;
    partes.push(escaparHtml(codigo.slice(i, fin)));
    i = fin;
  }
  return partes.join("");
}

/** CSS: comentarios, cadenas, `propiedad:` y valores numéricos/colores. */
function escanearCss(codigo: string): string {
  return escanear(codigo, {
    claves: [],
    literales: [],
    comentarioLinea: [],
    comentarioBloque: ["/*", "*/"],
    comillas: ['"', "'"],
    numeralEsComentario: true,
  })
    .replace(/(^|[{;\s])([-\w]+)(\s*:)/g, '$1<span class="tok-prop">$2</span>$3')
    .replace(/(#[0-9a-fA-F]{3,8})\b/g, '<span class="tok-num">$1</span>');
}

/* ========================================================================== */
/*                                API pública                                 */
/* ========================================================================== */

/**
 * Texto del bloque → HTML resaltado (seguro: todo el texto se escapa).
 *
 * Es idempotente respecto del contenido: si se le pasa el resultado a
 * `textoDeCodigo`, vuelve el código original.
 */
export function resaltarCodigo(codigo: string, lenguaje: Lenguaje): string {
  if (!codigo) return "";
  if (lenguaje === "texto") return escaparHtml(codigo);
  if (lenguaje === "html") return escanearHtml(codigo);
  if (lenguaje === "css") return escanearCss(codigo);
  return escanear(codigo, REGLAS[lenguaje]);
}
