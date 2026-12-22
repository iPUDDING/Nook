/**
 * Fórmulas en línea — `$…$` y `$$…$$`.
 *
 * Por qué existe
 * --------------
 * El editor guarda HTML y no sabe nada de LaTeX, así que escribir
 * `**$< 0{,}15\text{ mA/cm}^2$**` dejaba el LaTeX **a la vista** dentro del
 * documento: parecía que la app no lo convertía. En la app de referencia una
 * fórmula en línea se escribe igual —con dólares— y se ve tipografiada.
 *
 * Qué hace y qué no
 * -----------------
 * No es un motor de LaTeX: es un **tipógrafo de un subconjunto**, sin
 * dependencias (la regla del proyecto es cero librerías externas). Cubre lo que
 * aparece en apuntes de física, química y matemática de todos los días:
 * superíndices, subíndices, fracciones, raíces, `\text{}`, letras griegas,
 * operadores, acentos y los espaciados `\,` `\;` `\quad`.
 *
 * Lo que no reconoce **no se pierde**: se muestra como texto en redonda (sin la
 * barra invertida). Es preferible una fórmula a medio tipografiar que un error.
 *
 * El texto original se guarda en `data-math`, así que:
 *
 *  - exportar a Markdown devuelve `$…$` tal cual se escribió;
 *  - una fórmula se puede volver a editar (basta borrar el nodo);
 *  - el saneador puede conservarla sin perder información.
 */

/** Atributos que marcan una fórmula. El saneador los conserva (ver `sanitize.ts`). */
export const ATRIBUTOS_MATEMATICOS = [
  "data-math",
  "data-math-bloque",
  "data-math-frac",
  "data-math-num",
  "data-math-den",
  "data-math-sqrt",
  "data-math-texto",
  // entornos: matrices, `cases`, `aligned`
  "data-math-matriz",
  "data-math-filas",
  "data-math-fila",
  "data-math-celda",
  "data-math-delim",
  // tipografía
  "data-math-negrita",
  "data-math-subrayado",
];

const GRIEGAS: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ϵ",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "ϑ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  omicron: "ο",
  pi: "π",
  varpi: "ϖ",
  rho: "ρ",
  varrho: "ϱ",
  sigma: "σ",
  varsigma: "ς",
  tau: "τ",
  upsilon: "υ",
  phi: "ϕ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
};

const SIMBOLOS: Record<string, string> = {
  cdot: "·",
  cdots: "⋯",
  ldots: "…",
  dots: "…",
  times: "×",
  div: "÷",
  pm: "±",
  mp: "∓",
  ast: "∗",
  star: "⋆",
  circ: "∘",
  approx: "≈",
  sim: "∼",
  simeq: "≃",
  cong: "≅",
  equiv: "≡",
  neq: "≠",
  ne: "≠",
  leq: "≤",
  le: "≤",
  geq: "≥",
  ge: "≥",
  ll: "≪",
  gg: "≫",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  leftrightarrow: "↔",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  mapsto: "↦",
  infty: "∞",
  sum: "∑",
  prod: "∏",
  int: "∫",
  iint: "∬",
  oint: "∮",
  partial: "∂",
  nabla: "∇",
  forall: "∀",
  exists: "∃",
  nexists: "∄",
  emptyset: "∅",
  varnothing: "∅",
  in: "∈",
  notin: "∉",
  ni: "∋",
  subset: "⊂",
  supset: "⊃",
  subseteq: "⊆",
  supseteq: "⊇",
  cup: "∪",
  cap: "∩",
  setminus: "∖",
  angle: "∠",
  perp: "⊥",
  parallel: "∥",
  degree: "°",
  prime: "′",
  hbar: "ℏ",
  ell: "ℓ",
  Re: "ℜ",
  Im: "ℑ",
  aleph: "ℵ",
  langle: "⟨",
  rangle: "⟩",
  lVert: "‖",
  rVert: "‖",
  lfloor: "⌊",
  rfloor: "⌋",
  lceil: "⌈",
  rceil: "⌉",
  therefore: "∴",
  because: "∵",
  "%": "%",
  "&": "&",
  "#": "#",
  _: "_",
  $: "$",
  "{": "{",
  "}": "}",
  "|": "‖",
  mid: "∣",
  lvert: "❘",
  rvert: "❘",
  lbrace: "{",
  rbrace: "}",
  lbrack: "[",
  rbrack: "]",
  iff: "⟺",
  implies: "⟹",
  impliedby: "⟸",
  Longrightarrow: "⟹",
  Longleftarrow: "⟸",
  longrightarrow: "⟶",
  longleftarrow: "⟵",
  hookrightarrow: "↪",
  gets: "←",
  uparrow: "↑",
  downarrow: "↓",
  Uparrow: "⇑",
  Downarrow: "⇓",
  nearrow: "↗",
  searrow: "↘",
  wedge: "∧",
  land: "∧",
  vee: "∨",
  lor: "∨",
  neg: "¬",
  lnot: "¬",
  oplus: "⊕",
  otimes: "⊗",
  odot: "⊙",
  ominus: "⊖",
  bullet: "•",
  triangle: "△",
  square: "□",
  blacksquare: "■",
  checkmark: "✓",
  vdots: "⋮",
  ddots: "⋱",
  dagger: "†",
  ddagger: "‡",
  propto: "∝",
  asymp: "≍",
  complement: "∁",
  wp: "℘",
  S: "§",
  P: "¶",
  copyright: "©",
  pounds: "£",
  euro: "€",
};

/** Espaciados: `\,` fino, `\quad` ancho. */
const ESPACIOS: Record<string, string> = {
  ",": "\u2009",
  ":": "\u2005",
  ";": "\u2004",
  "!": "",
  " ": " ",
  quad: "\u2003",
  qquad: "\u2003\u2003",
  enspace: "\u2002",
};

/**
 * Comandos que se descartan **con su argumento**: miden, etiquetan o pintan, y
 * mostrar su contenido sería peor (`\hspace{1cm}` no es el texto «1cm»).
 */
const DESCARTAR = new Set([
  "hspace", "vspace", "hfill", "vfill", "phantom", "vphantom", "hphantom",
  "label", "tag", "color", "textcolor", "rule", "kern", "mkern", "mskip",
  "hskip", "raisebox", "setlength", "newcommand", "renewcommand", "def",
  "mathstrut", "strut", "nonumber", "notag", "displaylimits",
]);

/** Comandos que sólo son tipografía: se descartan y sigue el contenido. */
const IGNORADOS = new Set([
  "left",
  "right",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "bigl",
  "bigr",
  "Bigl",
  "Bigr",
  "displaystyle",
  "textstyle",
  "limits",
  "nolimits",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathtt",
  "text",
  "textrm",
  "textbf",
  "textit",
  "operatorname",
  "mbox",
  "hbox",
  "mathcal",
  "mathnormal",
  "mathfrak",
  "underbrace",
  "overbrace",
  "boxed",
  "cancel",
  "sout",
]);

/** Acentos: se resuelven con el carácter combinante de Unicode (no hace falta CSS). */
const ACENTOS: Record<string, string> = {
  hat: "\u0302",
  widehat: "\u0302",
  bar: "\u0304",
  vec: "\u20d7",
  dot: "\u0307",
  ddot: "\u0308",
  tilde: "\u0303",
  widetilde: "\u0303",
  acute: "\u0301",
  grave: "\u0300",
  overrightarrow: "\u20d7",
  overleftarrow: "\u20d6",
  check: "\u030c",
  breve: "\u0306",
};

/** Funciones: en LaTeX van en redonda (`\sin x`, `\log n`). */
const FUNCIONES = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc",
  "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "coth",
  "log", "ln", "lg", "exp", "lim", "limsup", "liminf", "sup", "inf",
  "max", "min", "det", "dim", "ker", "arg", "deg", "gcd", "hom", "mod", "bmod",
  "Pr", "sgn",
]);

/** `\mathbb{}`: doble trazo de los conjuntos que aparecen en los apuntes. */
const DOBLE_TRAZO: Record<string, string> = {
  A: "𝔸", B: "𝔹", C: "ℂ", D: "𝔻", E: "𝔼", F: "𝔽", G: "𝔾", H: "ℍ", I: "𝕀",
  J: "𝕁", K: "𝕂", L: "𝕃", M: "𝕄", N: "ℕ", O: "𝕆", P: "ℙ", Q: "ℚ", R: "ℝ",
  S: "𝕊", T: "𝕋", U: "𝕌", V: "𝕍", W: "𝕎", X: "𝕏", Y: "𝕐", Z: "ℤ",
  "1": "𝟙",
};

/** Entornos que se dibujan como una grilla de filas y columnas. */
const ENTORNOS: Record<string, { abre: string; cierra: string } | "cases" | "plano"> = {
  matrix: "plano",
  smallmatrix: "plano",
  array: "plano",
  aligned: "plano",
  align: "plano",
  gather: "plano",
  gathered: "plano",
  split: "plano",
  pmatrix: { abre: "(", cierra: ")" },
  bmatrix: { abre: "[", cierra: "]" },
  Bmatrix: { abre: "{", cierra: "}" },
  vmatrix: { abre: "|", cierra: "|" },
  Vmatrix: { abre: "‖", cierra: "‖" },
  cases: "cases",
};

/**
 * Corta `tex` por `separador` sólo en el nivel de llaves de afuera.
 *
 * Hace falta porque `\frac{a}{b} & x` no puede cortarse por el `&` de adentro de
 * una llave, y `\\` adentro de un grupo tampoco es fin de fila.
 */
function dividir(tex: string, separador: string): string[] {
  const salida: string[] = [];
  let nivel = 0;
  let desde = 0;
  for (let i = 0; i < tex.length; ) {
    const c = tex[i];
    if (nivel === 0 && separador && tex.startsWith(separador, i)) {
      salida.push(tex.slice(desde, i));
      i += separador.length;
      desde = i;
      continue;
    }
    if (c === "\\") {
      // un escape (`\&`, `\{`) no separa nada
      i += 2;
      continue;
    }
    if (c === "{") nivel += 1;
    else if (c === "}") nivel = Math.max(0, nivel - 1);
    i += 1;
  }
  salida.push(tex.slice(desde));
  return salida;
}

/** Devuelve el cuerpo de un entorno y dónde sigue, respetando anidamientos. */
function leerEntorno(tex: string, i: number, entorno: string): { contenido: string; siguiente: number } {
  let nivel = 0;
  let j = i;
  while (j < tex.length) {
    if (tex[j] === "\\") {
      const m = /^\\(begin|end)\{([^}]*)\}/.exec(tex.slice(j));
      if (m) {
        if (m[2].trim() === entorno) nivel += m[1] === "begin" ? 1 : -1;
        j += m[0].length;
        if (nivel < 0) return { contenido: tex.slice(i, j - m[0].length), siguiente: j };
        continue;
      }
    }
    j += 1;
  }
  return { contenido: tex.slice(i), siguiente: tex.length };
}

export const escaparHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const escaparAtributo = (s: string): string => escaparHtml(s).replace(/'/g, "&#39;");

/* ========================================================================== */
/*                          ¿Esto es una fórmula?                             */
/* ========================================================================== */

/**
 * ¿El contenido de `$…$` es matemática?
 *
 * Es deliberadamente conservador, porque los dólares también son dinero. Se pide
 * alguna señal de LaTeX o de notación matemática, y se descartan los casos que
 * son claramente un precio (`$5`, `$5,50`, `$ 5`). Si no hay señal, el texto se
 * queda como está: nadie quiere que «cuesta $5 y $10» se vuelva una fórmula.
 */
export function pareceFormula(fuente: string): boolean {
  const t = fuente.trim();
  if (!t || t.length > 600) return false;
  if (/[\n\r]/.test(fuente)) return false;
  if (fuente !== fuente.trimEnd()) return false; // `$precio ` no cierra bien
  // precios: sólo números, separadores y moneda
  if (/^[\d.,\s]+$/.test(t)) return false;
  if (/\\[a-zA-Z]+/.test(t)) return true;
  // un escape suelto también es señal: `$50\%$`, `$a\&b$`
  if (/\\[%$&#_{}]/.test(t)) return true;
  if (/[\^_{}]/.test(t)) return true;
  if (/[=<>±÷×·≤≥≈≠∑∫√∞]/.test(t)) return true;
  if (/^[a-zA-Z]?\s*[+\-*/]\s*\S/.test(t) && t.length > 2) return true;
  return false;
}

/* ========================================================================== */
/*                       LaTeX (subconjunto) → HTML                           */
/* ========================================================================== */

/**
 * Busca el grupo `{…}` que empieza en `i` y devuelve su contenido y dónde sigue.
 * Si no hay llave, el «grupo» es el siguiente carácter (`x^2`).
 */
function leerGrupo(tex: string, i: number): { contenido: string; siguiente: number } {
  if (tex[i] !== "{") {
    // un comando cuenta como átomo entero: `x^\circ`
    if (tex[i] === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
      if (m) return { contenido: m[0], siguiente: i + m[0].length };
    }
    return { contenido: tex[i] ?? "", siguiente: i + 1 };
  }
  let nivel = 0;
  for (let j = i; j < tex.length; j += 1) {
    const c = tex[j];
    if (c === "\\") {
      j += 1;
      continue;
    }
    if (c === "{") nivel += 1;
    else if (c === "}") {
      nivel -= 1;
      if (nivel === 0) return { contenido: tex.slice(i + 1, j), siguiente: j + 1 };
    }
  }
  return { contenido: tex.slice(i + 1), siguiente: tex.length };
}

/**
 * Un entorno (`pmatrix`, `cases`, `aligned`…) → HTML.
 *
 * Las filas se separan con `\\` y las columnas con `&`, siempre en el nivel de
 * llaves de afuera (ver `dividir`). Se dibuja como una grilla con `flex`, así no
 * hace falta `<table>` dentro de un párrafo.
 */
function entornoAMarkup(entorno: string, cuerpo: string): string {
  const forma = ENTORNOS[entorno];
  if (!forma || forma === "plano" || forma === "cases") {
    const filas = dividir(cuerpo, "\\\\")
      /**
       * El `&` del principio **no** se quita: en `aligned` marca la columna de
       * alineación (`a &= b` / `&= d`) y sin la celda vacía la segunda fila se
       * corría a la izquierda.
       */
      .map((fila) => fila.trim())
      .filter((fila) => fila.length > 0);
    const celdas = filas.map(
      (fila) =>
        `<span data-math-fila>${dividir(fila, "&")
          .map((celda) => `<span data-math-celda>${latexAHtml(celda.trim())}</span>`)
          .join("")}</span>`,
    );
    const interior = `<span data-math-filas>${celdas.join("")}</span>`;
    if (forma === "cases") return `<span data-math-matriz="cases">${interior}</span>`;
    return `<span data-math-matriz="plano">${interior}</span>`;
  }
  const filas = dividir(cuerpo, "\\\\")
    .map((fila) => fila.trim())
    .filter((fila) => fila.length > 0);
  const celdas = filas.map(
    (fila) =>
      `<span data-math-fila>${dividir(fila, "&")
        .map((celda) => `<span data-math-celda>${latexAHtml(celda.trim())}</span>`)
        .join("")}</span>`,
  );
  const abre = escaparHtml(forma.abre);
  const cierra = escaparHtml(forma.cierra);
  return (
    `<span data-math-matriz="${escaparAtributo(entorno)}">` +
    `<span data-math-delim>${abre}</span>` +
    `<span data-math-filas>${celdas.join("")}</span>` +
    `<span data-math-delim>${cierra}</span>` +
    `</span>`
  );
}

/** Convierte el subconjunto de LaTeX que se usa a mano a HTML seguro. */
export function latexAHtml(tex: string): string {
  let salida = "";
  let i = 0;

  while (i < tex.length) {
    const c = tex[i];

    /* ------------------------------- comando ------------------------------ */
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
      if (!m) {
        i += 1;
        continue;
      }
      const nombre = m[1];
      i += m[0].length;

      if (DESCARTAR.has(nombre)) {
        // se come el `[...]` opcional y el grupo que lo acompaña
        if (tex[i] === "[") {
          const fin = tex.indexOf("]", i);
          if (fin > 0) i = fin + 1;
        }
        if (tex[i] === "{") i = leerGrupo(tex, i).siguiente;
        continue;
      }

      if (nombre === "not") {
        /**
         * La negación se resuelve mirando el símbolo que sigue: `\not=` es ≠ y
         * `\not\in` es ∉. Sin esto quedaba el nombre «not» a la vista.
         */
        if (tex[i] === "=") {
          salida += "≠";
          i += 1;
          continue;
        }
        if (tex[i] === "\\") {
          const sig = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
          const negado: Record<string, string> = { in: "∉", subset: "⊄", exists: "∄", equiv: "≢", subseteq: "⊈" };
          const valor = sig ? negado[sig[1]] : undefined;
          if (sig && valor) {
            salida += escaparHtml(valor);
            i += sig[0].length;
          }
        }
        continue;
      }

      if (nombre === "SI" || nombre === "si" || nombre === "unit" || nombre === "qty") {
        // `\SI{9,8}{m/s^2}`: el número y la unidad, con un espacio en el medio
        const numero = leerGrupo(tex, i);
        const unidad = leerGrupo(tex, numero.siguiente);
        i = unidad.siguiente;
        const a = latexAHtml(numero.contenido);
        const b = latexAHtml(unidad.contenido);
        salida += nombre === "si" || nombre === "unit" ? b : `${a}${b ? "\u00a0" : ""}${b}`;
        continue;
      }

      // `\\` es un fin de fila / salto de línea dentro de una fórmula
      if (nombre === "\\") {
        salida += "<br>";
        continue;
      }

      if (nombre === "begin") {
        const grupo = leerGrupo(tex, i);
        i = grupo.siguiente;
        const entorno = grupo.contenido.trim();
        const cuerpo = leerEntorno(tex, i, entorno);
        i = cuerpo.siguiente;
        // `array` lleva la especificación de columnas (`{cc}`) antes del cuerpo
        let dentro = cuerpo.contenido;
        if (entorno === "array" && dentro.trimStart().startsWith("{")) {
          dentro = dentro.trimStart().slice(leerGrupo(dentro.trimStart(), 0).siguiente);
        }
        salida += entornoAMarkup(entorno, dentro);
        continue;
      }

      if (nombre === "binom") {
        const arriba = leerGrupo(tex, i);
        const abajo = leerGrupo(tex, arriba.siguiente);
        i = abajo.siguiente;
        salida +=
          `<span data-math-texto>(</span>` +
          `<span data-math-frac><span data-math-num>${latexAHtml(arriba.contenido)}</span>` +
          `<span data-math-den>${latexAHtml(abajo.contenido)}</span></span>` +
          `<span data-math-texto>)</span>`;
        continue;
      }

      if (nombre === "mathbb") {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        const letras = [...cuerpo.contenido.trim()]
          .map((c) => DOBLE_TRAZO[c] ?? c)
          .join("");
        salida += escaparHtml(letras);
        continue;
      }

      if (nombre === "mathbf" || nombre === "boldsymbol" || nombre === "bm" || nombre === "textbf") {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += `<span data-math-negrita>${latexAHtml(cuerpo.contenido)}</span>`;
        continue;
      }

      if (nombre === "underline") {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += `<span data-math-subrayado>${latexAHtml(cuerpo.contenido)}</span>`;
        continue;
      }

      if (FUNCIONES.has(nombre)) {
        // en redonda y con un pelo de aire si le sigue una letra (`\sin x`)
        const siguiente = tex[i] ?? "";
        salida += `<span data-math-texto>${escaparHtml(nombre)}</span>${/[a-zA-Z]/.test(siguiente) ? "\u2009" : ""}`;
        continue;
      }

      if (nombre === "frac" || nombre === "dfrac" || nombre === "tfrac") {
        const num = leerGrupo(tex, i);
        const den = leerGrupo(tex, num.siguiente);
        i = den.siguiente;
        salida += `<span data-math-frac><span data-math-num>${latexAHtml(num.contenido)}</span><span data-math-den>${latexAHtml(den.contenido)}</span></span>`;
        continue;
      }

      if (nombre === "sqrt") {
        // índice opcional: \sqrt[3]{x}
        let indice = "";
        if (tex[i] === "[") {
          const fin = tex.indexOf("]", i);
          if (fin > 0) {
            indice = tex.slice(i + 1, fin);
            i = fin + 1;
          }
        }
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        const marca = indice ? `<sup>${latexAHtml(indice)}</sup>` : "";
        salida += `<span data-math-sqrt>${marca}${latexAHtml(cuerpo.contenido)}</span>`;
        continue;
      }

      if (nombre === "overline") {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += `<span data-math-sqrt>${latexAHtml(cuerpo.contenido)}</span>`;
        continue;
      }

      if (ACENTOS[nombre]) {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        const texto = latexATexto(cuerpo.contenido);
        salida += texto ? escaparHtml(texto) + ACENTOS[nombre] : "";
        continue;
      }

      if (IGNORADOS.has(nombre)) {
        // `\left.` y `\right.` no dibujan nada: el punto es «delimitador invisible»
        if ((nombre === "left" || nombre === "right") && tex[i] === ".") {
          i += 1;
          continue;
        }
        // tipografía: el comando no se pinta, pero su grupo sí
        if (tex[i] === "{") {
          const grupo = leerGrupo(tex, i);
          i = grupo.siguiente;
          salida += `<span data-math-texto>${escaparHtml(latexATexto(grupo.contenido))}</span>`;
        }
        continue;
      }

      if (ESPACIOS[nombre] !== undefined) {
        salida += ESPACIOS[nombre];
        continue;
      }

      if (SIMBOLOS[nombre]) {
        salida += escaparHtml(SIMBOLOS[nombre]);
        continue;
      }

      if (GRIEGAS[nombre]) {
        salida += escaparHtml(GRIEGAS[nombre]);
        continue;
      }

      /**
       * Desconocido. Si trae un grupo se muestra **su contenido** (es lo que la
       * persona quiso escribir: un acento, una fuente rara); si no, el nombre en
       * redonda, que es preferible a perder lo escrito.
       */
      if (tex[i] === "{") {
        const grupo = leerGrupo(tex, i);
        i = grupo.siguiente;
        salida += `<span data-math-texto>${escaparHtml(latexATexto(grupo.contenido))}</span>`;
        continue;
      }
      salida += `<span data-math-texto>${escaparHtml(nombre)}</span>`;
      continue;
    }

    /* ---------------------- llaves: agrupan, no se ven -------------------- */
    if (c === "{") {
      const grupo = leerGrupo(tex, i);
      i = grupo.siguiente;
      // `{,}` es el truco de LaTeX para que la coma no añada espacio
      salida += grupo.contenido === "," ? "," : latexAHtml(grupo.contenido);
      continue;
    }

    if (c === "}") {
      i += 1;
      continue;
    }

    /* --------------------------- sub / superíndice ------------------------ */
    if (c === "^" || c === "_") {
      const grupo = leerGrupo(tex, i + 1);
      i = grupo.siguiente;
      // `^\circ` es el símbolo de grado (`3^\circ`), no un exponente
      if (c === "^" && grupo.contenido.trim() === "\\circ") {
        salida += SIMBOLOS.degree;
        continue;
      }
      const dentro = latexAHtml(grupo.contenido) || escaparHtml(latexATexto(grupo.contenido));
      salida += c === "^" ? `<sup>${dentro}</sup>` : `<sub>${dentro}</sub>`;
      continue;
    }

    /* ------------------------------- el resto ---------------------------- */
    if (c === "~") {
      salida += "&nbsp;";
      i += 1;
      continue;
    }
    salida += escaparHtml(c);
    i += 1;
  }

  return salida;
}

/** Versión en texto plano: para la lectura en voz alta y los títulos. */
export function latexATexto(tex: string): string {
  let salida = "";
  let i = 0;
  while (i < tex.length) {
    const c = tex[i];
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
      if (!m) {
        i += 1;
        continue;
      }
      i += m[0].length;
      const nombre = m[1];
      if (nombre === "\\") {
        salida += "; ";
        continue;
      }
      if (nombre === "begin") {
        const grupo = leerGrupo(tex, i);
        i = grupo.siguiente;
        const cuerpo = leerEntorno(tex, i, grupo.contenido.trim());
        i = cuerpo.siguiente;
        // para leer en voz alta: filas separadas por punto y coma, columnas por coma
        salida += dividir(cuerpo.contenido, "\\\\")
          .map((fila) => dividir(fila, "&").map((c) => latexATexto(c.trim())).filter(Boolean).join(", "))
          .filter(Boolean)
          .join("; ");
        continue;
      }
      if (nombre === "binom") {
        const arriba = leerGrupo(tex, i);
        const abajo = leerGrupo(tex, arriba.siguiente);
        i = abajo.siguiente;
        salida += `${latexATexto(arriba.contenido)} sobre ${latexATexto(abajo.contenido)}`;
        continue;
      }
      if (nombre === "mathbb") {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += [...cuerpo.contenido.trim()].map((c) => DOBLE_TRAZO[c] ?? c).join("");
        continue;
      }
      if (FUNCIONES.has(nombre)) {
        salida += `${nombre} `;
        continue;
      }
      if (nombre === "frac") {
        const num = leerGrupo(tex, i);
        const den = leerGrupo(tex, num.siguiente);
        i = den.siguiente;
        salida += `${latexATexto(num.contenido)}/${latexATexto(den.contenido)}`;
        continue;
      }
      if (nombre === "sqrt") {
        if (tex[i] === "[") {
          const fin = tex.indexOf("]", i);
          if (fin > 0) i = fin + 1;
        }
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += `√${latexATexto(cuerpo.contenido)}`;
        continue;
      }
      if (IGNORADOS.has(nombre)) {
        if (tex[i] === "{") {
          const grupo = leerGrupo(tex, i);
          i = grupo.siguiente;
          salida += latexATexto(grupo.contenido);
        }
        continue;
      }
      if (ESPACIOS[nombre] !== undefined) {
        salida += ESPACIOS[nombre];
        continue;
      }
      if (SIMBOLOS[nombre]) {
        salida += SIMBOLOS[nombre];
        continue;
      }
      if (GRIEGAS[nombre]) {
        salida += GRIEGAS[nombre];
        continue;
      }
      if (ACENTOS[nombre]) {
        const cuerpo = leerGrupo(tex, i);
        i = cuerpo.siguiente;
        salida += latexATexto(cuerpo.contenido);
        continue;
      }
      continue;
    }
    if (c === "{") {
      const grupo = leerGrupo(tex, i);
      i = grupo.siguiente;
      salida += latexATexto(grupo.contenido);
      continue;
    }
    if (c === "}" || c === "^" || c === "_") {
      i += 1;
      continue;
    }
    salida += c;
    i += 1;
  }
  return salida.replace(/\s+/g, " ").trim();
}

/**
 * El HTML de una fórmula.
 *
 * Sólo usa etiquetas y atributos que el saneador conserva (`sup`, `sub`, `span`
 * con `data-*`), así que una fórmula sobrevive a guardar, recargar y exportar.
 */
export function formulaMarkup(fuente: string, opciones: { bloque?: boolean } = {}): string {
  const src = fuente.trim();
  const bloque = opciones.bloque ? ` data-math-bloque="1"` : "";
  return `<span data-math="${escaparAtributo(src)}"${bloque}>${latexAHtml(src)}</span>`;
}

/* ========================================================================== */
/*                    $…$ dentro de HTML o de un nodo vivo                    */
/* ========================================================================== */

/** Un `$…$` completo dentro de un texto. No cruza nodos: `$a` + `b$` no es fórmula. */
const FORMULA = /\$\$([^$\n]{1,600})\$\$|\$([^$\n]{1,600})\$/g;

/**
 * Recorre los nodos de texto de `raiz` y convierte los `$…$` completos.
 *
 * Devuelve cuántos convirtió y la última fórmula insertada (para que el editor
 * pueda dejar el caret justo después cuando la fórmula se acaba de cerrar).
 * Se salta el interior de `code`: ahí los dólares son código.
 */
export function convertirFormulasEnRaiz(
  raiz: HTMLElement,
  opciones: {
    /**
     * Convierte aunque el caret esté adentro de la fórmula. Se usa al salir del
     * bloque: si la persona escribió `$E=mc^2$` y hace clic afuera, la fórmula
     * tiene que quedar dibujada igual.
     */
    ignorarCaret?: boolean;
  } = {},
): { veces: number; ultima: HTMLElement | null } {
  if (!raiz) return { veces: 0, ultima: null };
  const textos: Text[] = [];
  const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement?.closest("code, [data-math]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) textos.push(n as Text);

  const seleccion = typeof window !== "undefined" ? window.getSelection() : null;
  const nodoCaret = seleccion?.rangeCount ? seleccion.getRangeAt(0).startContainer : null;
  const offsetCaret = seleccion?.rangeCount ? seleccion.getRangeAt(0).startOffset : 0;

  let veces = 0;
  let ultima: HTMLElement | null = null;

  for (const nodo of textos) {
    const data = nodo.data;
    if (!data.includes("$")) continue;
    FORMULA.lastIndex = 0;
    const trozos: (string | HTMLElement)[] = [];
    let cursor = 0;
    let m: RegExpExecArray | null;
    let convirtio = false;

    while ((m = FORMULA.exec(data))) {
      const fuente = (m[1] ?? m[2] ?? "").trim();
      if (!pareceFormula(fuente)) continue;
      // un `\$` escapado quiere decir «dólar literal»
      if (m.index > 0 && data[m.index - 1] === "\\") continue;
      /**
       * No se convierte una fórmula que **toca el caret**.
       *
       * Si se convirtiera en el mismo instante en que se escribe el `$` de
       * cierre, el caret quedaría justo en el borde del `span` y el navegador lo
       * resolvía dentro del último `<sup>`: lo siguiente que se escribía
       * terminaba en el exponente. Al esperar a que haya un carácter más
       * (el espacio, casi siempre), el caret se ancla en el texto de después.
       */
      const fin = m.index + m[0].length;
      /**
       * Mientras el caret esté adentro se espera: la persona todavía escribe.
       * (Un espacio de adentro no sirve como señal de «terminé», porque
       * `$a + b$` también lleva espacios — se probó y convertía la fórmula a
       * mitad de camino.) Se cierra al salir del bloque, que es el `onBlur`, o
       * al escribir el carácter que sigue al `$` de cierre.
       */
      if (nodo === nodoCaret && !opciones.ignorarCaret && fin >= offsetCaret) continue;
      if (m.index > cursor) trozos.push(data.slice(cursor, m.index));
      const plantilla = document.createElement("template");
      plantilla.innerHTML = formulaMarkup(fuente, { bloque: !!m[1] });
      const nodoFormula = plantilla.content.firstElementChild as HTMLElement | null;
      if (!nodoFormula) continue;
      trozos.push(nodoFormula);
      cursor = fin;
      convirtio = true;
      veces += 1;
    }

    if (!convirtio) continue;
    if (cursor < data.length) trozos.push(data.slice(cursor));

    const padre = nodo.parentNode;
    if (!padre) continue;
    const despues: ChildNode[] = [];
    let anterior: ChildNode = nodo;
    for (const trozo of trozos) {
      const nuevo = typeof trozo === "string" ? document.createTextNode(trozo) : trozo;
      padre.insertBefore(nuevo, anterior.nextSibling);
      anterior = nuevo;
      despues.push(nuevo);
      if (typeof trozo !== "string") ultima = trozo;
    }
    padre.removeChild(nodo);

    // el caret estaba en este nodo: se deja después de la última fórmula
    if (nodoCaret === nodo && seleccion) {
      const rango = document.createRange();
      const cola = despues[despues.length - 1];
      if (cola && cola.nodeType === Node.TEXT_NODE && offsetCaret > data.lastIndexOf("$")) {
        rango.setStart(cola, Math.min((cola as Text).data.length, offsetCaret - (data.lastIndexOf("$") + 1)));
      } else if (ultima) {
        rango.setStartAfter(ultima);
      } else {
        rango.setStart(cola ?? raiz, 0);
      }
      rango.collapse(true);
      seleccion.removeAllRanges();
      seleccion.addRange(rango);
    }
  }

  return { veces, ultima };
}

/** Lo mismo pero sobre una cadena de HTML (para migrar lo que ya está guardado). */
export function htmlConFormulas(html: string): string {
  if (!html.includes("$") || typeof document === "undefined") return html;
  const plantilla = document.createElement("template");
  plantilla.innerHTML = html;
  const contenedor = document.createElement("div");
  contenedor.appendChild(plantilla.content);
  const { veces } = convertirFormulasEnRaiz(contenedor);
  return veces ? contenedor.innerHTML : html;
}
