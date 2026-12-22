import { safeFileName as nombreSeguro } from "./files";
import type { Block, ColorKey, Page } from "./types";

/** id corto, sin dependencias externas (nanoid sería un dep más) */
export function uid(prefix = ""): string {
  const s = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return prefix ? `${prefix}_${s}` : s;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* -------------------------------------------------------------------------- */
/*  Colores de la paleta (misma familia que la app original)                   */
/* -------------------------------------------------------------------------- */

/**
 * Colores de etiqueta.
 *
 * Los `text` de la 0.66.0 eran los de la familia de la app original y **no
 * llegaban a 4,5:1** sobre su propio fondo: naranja 2,81, amarillo 2,48, rojo
 * 3,71… (medido con axe). Estas versiones conservan el tono pero oscurecen lo
 * justo para pasar WCAG AA; el número al lado es el contraste real.
 */
export const PILL: Record<ColorKey, { bg: string; text: string; name: string }> = {
  gray: { bg: "#F1F1EF", text: "#6C6B68", name: "Gris" }, // 4,71:1
  brown: { bg: "#F4EEEE", text: "#8E5F4A", name: "Marrón" }, // 4,71:1
  orange: { bg: "#FAEBDD", text: "#A1550A", name: "Naranja" }, // 4,72:1
  yellow: { bg: "#FBF3DB", text: "#8E6621", name: "Amarillo" }, // 4,67:1
  green: { bg: "#EDF3EC", text: "#3E7758", name: "Verde" }, // 4,66:1
  blue: { bg: "#E7F3F8", text: "#2E7198", name: "Azul" }, // 4,71:1
  purple: { bg: "#F6F3F9", text: "#845DA2", name: "Violeta" }, // 4,69:1
  pink: { bg: "#FAF1F5", text: "#B2467F", name: "Rosa" }, // 4,67:1
  red: { bg: "#FDEBEC", text: "#B8423E", name: "Rojo" }, // 4,68:1
};

/** Lo mismo en oscuro: se aclara el texto hasta 4,5:1 sobre el fondo compuesto. */
export const DARK_PILL: Record<ColorKey, { bg: string; text: string }> = {
  gray: { bg: "rgba(255,255,255,0.06)", text: "#9B9A97" }, // 4,89:1
  brown: { bg: "rgba(147,114,92,0.2)", text: "#C08E73" }, // 4,72:1
  orange: { bg: "rgba(217,115,13,0.2)", text: "#CF8F62" }, // 4,71:1
  yellow: { bg: "rgba(203,145,47,0.2)", text: "#CE983B" }, // 4,69:1
  green: { bg: "rgba(68,131,97,0.2)", text: "#62A77F" }, // 4,71:1
  blue: { bg: "rgba(51,126,169,0.2)", text: "#709DC0" }, // 4,67:1
  purple: { bg: "rgba(144,101,176,0.2)", text: "#AE8ACE" }, // 4,72:1
  pink: { bg: "rgba(193,76,138,0.2)", text: "#D975B1" }, // 4,67:1
  red: { bg: "rgba(212,76,71,0.2)", text: "#E57675" }, // 4,72:1
};

export const COLOR_KEYS: ColorKey[] = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "red",
];

/**
 * Un patrón de portada, como SVG chiquito en data URL.
 *
 * Se arma acá y no se sube una imagen por patrón: seis archivos de 200 bytes no
 * valen un pedido de red ni un byte en el respaldo.
 */
export const PATRON = (tipo: "dots" | "grid" | "diagonal" | "waves" | "cross" | "stripes"): string => {
  const trazo = "%23ffffff";
  const fondo = "%23eef1f6";
  const figuras: Record<string, string> = {
    dots: `<circle cx='6' cy='6' r='1.6' fill='${trazo}'/>`,
    grid: `<path d='M0 12h24M12 0v24' stroke='${trazo}' stroke-width='1'/>`,
    diagonal: `<path d='M-6 6L6 -6M0 12L12 0M6 18L18 6' stroke='${trazo}' stroke-width='1.4'/>`,
    waves: `<path d='M0 8c4 -6 8 6 12 0s8 -6 12 0' fill='none' stroke='${trazo}' stroke-width='1.4'/>`,
    cross: `<path d='M8 5v6M5 8h6' stroke='${trazo}' stroke-width='1.3'/>`,
    stripes: `<path d='M0 0h4v12H0z' fill='${trazo}' opacity='0.5'/>`,
  };
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24'><rect width='24' height='24' fill='${fondo}'/>${figuras[tipo]}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, "%23").replace(/"/g, "%22").replace(/</g, "%3C").replace(/>/g, "%3E")}") repeat, linear-gradient(120deg,#e9eef7,#f7f9fc)`;
};

/** Las portadas son gradientes y patrones CSS: cero imágenes externas, cero licencias. */
export const COVERS: { id: string; css: string; name: string; grupo?: "patron" }[] = [
  { id: "sunset", css: "linear-gradient(120deg,#ff9a9e 0%,#fad0c4 50%,#fbc2eb 100%)", name: "Atardecer" },
  { id: "ocean", css: "linear-gradient(120deg,#a1c4fd 0%,#c2e9fb 100%)", name: "Océano" },
  { id: "mint", css: "linear-gradient(120deg,#d4fc79 0%,#96e6a1 100%)", name: "Menta" },
  { id: "grape", css: "linear-gradient(120deg,#a18cd1 0%,#fbc2eb 100%)", name: "Uva" },
  { id: "ember", css: "linear-gradient(120deg,#f6d365 0%,#fda085 100%)", name: "Brasa" },
  { id: "steel", css: "linear-gradient(120deg,#cfd9df 0%,#e2ebf0 100%)", name: "Acero" },
  { id: "forest", css: "linear-gradient(120deg,#0f2027 0%,#203a43 50%,#2c5364 100%)", name: "Bosque" },
  { id: "rose", css: "linear-gradient(120deg,#fbc2eb 0%,#a6c1ee 100%)", name: "Rosa" },
  { id: "sand", css: "linear-gradient(120deg,#e6dada 0%,#274046 100%)", name: "Arena" },
  { id: "candy", css: "linear-gradient(120deg,#fddb92 0%,#d1fdff 100%)", name: "Caramelo" },
  { id: "ink", css: "linear-gradient(120deg,#232526 0%,#414345 100%)", name: "Tinta" },
  { id: "peach", css: "linear-gradient(120deg,#ffecd2 0%,#fcb69f 100%)", name: "Durazno" },
  /**
   * Patrones (informe #12, ola 38). Son **SVG adentro de la hoja**, sin un solo
   * pedido de red: la app tiene que abrir igual en un avión y en un sótano.
   */
  { id: "puntitos", css: PATRON("dots"), name: "Puntitos", grupo: "patron" },
  { id: "cuadricula", css: PATRON("grid"), name: "Cuadrícula", grupo: "patron" },
  { id: "diagonal", css: PATRON("diagonal"), name: "Diagonal", grupo: "patron" },
  { id: "olas", css: PATRON("waves"), name: "Olas", grupo: "patron" },
  { id: "cruces", css: PATRON("cross"), name: "Cruces", grupo: "patron" },
  { id: "rayas", css: PATRON("stripes"), name: "Rayas", grupo: "patron" },
];

export const COVER_BY_ID = (id: string | null) => COVERS.find((c) => c.id === id)?.css ?? null;

/**
 * Fondo de portada (informe #12).
 *
 * Además de los doce degradados, una portada puede ser una **imagen subida**
 * (`img:<dataURL>`, guardada dentro del workspace, sin red) o una **URL**
 * (`url:<https://…>`). Se guarda una cadena y no un objeto para que los respaldos
 * viejos —que tienen un id de la galería— sigan leyéndose sin migración.
 */
export const cubiertaCss = (cover: string | null, pos = 50): string | null => {
  if (!cover) return null;
  if (cover.startsWith("img:") || cover.startsWith("url:")) {
    const src = cover.slice(4);
    if (!src) return null;
    /**
     * Posición vertical de la portada (informe #12): una foto apaisada recortada a
     * 180 px suele cortar justo la cara. `pos` mueve el encuadre.
     */
    const p = Math.min(100, Math.max(0, Math.round(pos)));
    // comillas simples: una URL con paréntesis o comillas rompería el `url(...)`
    return `url('${src.replace(/'/g, "%27")}') center ${p}%/cover no-repeat`;
  }
  return COVER_BY_ID(cover);
};

/** Posición de la portada por defecto (centrada). */
export const POS_PORTADA = 50;

/** Tope de una imagen de portada: entra en el workspace sin llenar el almacenamiento. */
export const MAX_PORTADA = 1.5 * 1024 * 1024;

/* Emojis para el selector de icono: viven en `lib/emojis.ts` con sus palabras clave */
export { EMOJIS } from "./emojis";

/* -------------------------------------------------------------------------- */
/*  Fechas                                                                     */
/* -------------------------------------------------------------------------- */

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "hace unos segundos";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "ayer";
  if (d < 7) return `hace ${d} días`;
  return new Date(ts).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Fecha escrita a mano → `YYYY-MM-DD`.
 *
 * Lo que piden los usuarios de la app de referencia: «editing dates feels
 * terrible, I wish I could type the date and have the cell auto-format it instead
 * of clicking around» (r/Notion). Acepta las formas en que se escribe una fecha en
 * español —`18/11/2026`, `18-11-26`, `18.11.2026`— y también la ISO
 * (`2026-11-18`, que es lo que devuelve el selector nativo).
 *
 * Devuelve `null` si no es una fecha real: `31/02/2026` no existe y se rechaza en
 * vez de guardarse como el 3 de marzo, que es lo que hace `new Date()` sola.
 */
export function parseFechaEscrita(texto: string): string | null {
  const limpio = texto.trim();
  const partes = limpio.match(/^(\d{1,4})[/\-.]{1}(\d{1,2})[/\-.]{1}(\d{1,4})$/);
  if (!partes) return null;

  const [, uno, dos, tres] = partes;
  let anio: number;
  let mes: number;
  let dia: number;
  if (uno.length === 4) {
    anio = Number(uno);
    mes = Number(dos);
    dia = Number(tres);
  } else {
    dia = Number(uno);
    mes = Number(dos);
    anio = Number(tres);
  }
  if (anio < 100) anio += 2000;
  if (anio < 1900 || anio > 2999 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;

  const fecha = new Date(anio, mes - 1, dia);
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;

  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/* -------------------------------------------------------------------------- */
/*  Árbol de páginas                                                           */
/* -------------------------------------------------------------------------- */

export function childrenOf(pages: Record<string, Page>, parentId: string | null): Page[] {
  return Object.values(pages)
    .filter((p) => p.parentId === parentId && !p.trashed)
    .sort((a, b) => a.order - b.order);
}

export function ancestorsOf(pages: Record<string, Page>, id: string): Page[] {
  const out: Page[] = [];
  let cur = pages[id];
  let guard = 0;
  while (cur?.parentId && guard++ < 32) {
    const parent = pages[cur.parentId];
    if (!parent) break;
    out.unshift(parent);
    cur = parent;
  }
  return out;
}

/**
 * Todas las páginas descendientes (para borrar/mover en bloque).
 *
 * `seen` no es decorativo: un respaldo corrupto puede traer dos páginas que se
 * apuntan como padre entre sí (`a.parentId = b`, `b.parentId = a`). Sin el
 * registro, esta recursión no termina y la app se cuelga al vaciar la papelera.
 */
export function descendantsOf(pages: Record<string, Page>, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>([id]);
  const walk = (pid: string) => {
    for (const p of Object.values(pages)) {
      if (p.parentId === pid && !seen.has(p.id)) {
        seen.add(p.id);
        out.push(p.id);
        walk(p.id);
      }
    }
  };
  walk(id);
  return out;
}

export function plainText(html: string): string {
  if (typeof document === "undefined") return html.replace(/<[^>]+>/g, "");
  const el = document.createElement("div");
  el.innerHTML = html;
  return el.textContent ?? "";
}

export const EMPTY_BLOCK_HTML = "";

/* -------------------------------------------------------------------------- */
/*  Lectura                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Bloques realmente visibles: los que cuelgan de un toggle cerrado no se
 * muestran en el editor y tampoco deben leerse en voz alta. Replica la misma
 * regla que usa `Editor` para ocultarlos.
 */
/**
 * Tipos que pliegan a sus hijos. Un desplegable y, desde 0.24.0, también los
 * encabezados: en la app de referencia un H1/H2/H3 se convierte en «toggle
 * heading» y conserva su nivel en el índice.
 */
export const PLIEGA_HIJOS: Block["type"][] = ["toggle", "h1", "h2", "h3"];

/** true si el bloque puede plegar lo que tiene debajo por indentación. */
export const pliega = (block: Block): boolean =>
  PLIEGA_HIJOS.includes(block.type) && !!block.collapsed;

/** Nivel de un encabezado; `undefined` para cualquier otro bloque. */
const NIVEL: Partial<Record<Block["type"], number>> = { h1: 1, h2: 2, h3: 3 };

/**
 * true si el bloque tiene algo que plegar.
 *
 * Hay dos maneras distintas de plegar y conviene no mezclarlas:
 *  - un **encabezado** pliega su sección: todo lo que sigue hasta el próximo
 *    encabezado del mismo nivel o menor, tenga la indentación que tenga. Es la
 *    regla de la app de referencia, y es la que hace útil plegar un documento
 *    escrito con párrafos planos;
 *  - un **desplegable** pliega lo que está más indentado que él, igual que
 *    siempre (así se comportaba desde la primera versión y así lo usan los
 *    documentos existentes).
 */
export function tieneHijos(blocks: Block[], index: number): boolean {
  const bloque = blocks[index];
  if (!bloque) return false;
  const nivel = NIVEL[bloque.type];

  if (nivel === undefined) {
    const indent = bloque.indent ?? 0;
    return (blocks[index + 1]?.indent ?? 0) > indent;
  }

  for (let i = index + 1; i < blocks.length; i += 1) {
    const otro = NIVEL[blocks[i].type];
    // el próximo encabezado del mismo nivel o más arriba cierra la sección
    if (otro !== undefined && otro <= nivel) return false;
    return true;
  }
  return false;
}

/**
 * Ids de los bloques que no se ven porque algo de arriba está plegado.
 *
 * Es **la** regla: el editor, el índice, la lectura en voz alta y todas las
 * exportaciones (Markdown, HTML, PDF, mapa mental) la usan a través de
 * `visibleBlocks` o de acá. Si hubiera dos implementaciones, el PDF imprimiría
 * lo que la pantalla esconde.
 */
export function bloquesOcultos(blocks: Block[]): Set<string> {
  const ocultos = new Set<string>();
  /** niveles de encabezados plegados cuyos hijos siguen aplicando */
  const secciones: number[] = [];
  /** indentaciones de desplegables plegados cuyos hijos siguen aplicando */
  const sangrías: number[] = [];

  for (const bloque of blocks) {
    const nivel = NIVEL[bloque.type];
    const indent = bloque.indent ?? 0;

    // un encabezado cierra las secciones abiertas de su nivel o más profundo
    if (nivel !== undefined) {
      for (let i = secciones.length - 1; i >= 0; i -= 1) {
        if (secciones[i] >= nivel) secciones.splice(i, 1);
      }
    }
    // un bloque que vuelve al nivel del desplegable cierra ese desplegable
    for (let i = sangrías.length - 1; i >= 0; i -= 1) {
      if (indent <= sangrías[i]) sangrías.splice(i, 1);
    }

    if (secciones.length > 0 || sangrías.length > 0) ocultos.add(bloque.id);

    if (pliega(bloque)) {
      if (nivel !== undefined) secciones.push(nivel);
      else sangrías.push(indent);
    }
  }
  return ocultos;
}

/** Los bloques que se ven, en orden: lo que exportan y leen las otras vistas. */
export function visibleBlocks(blocks: Block[]): Block[] {
  const ocultos = bloquesOcultos(blocks);
  return blocks.filter((b) => !ocultos.has(b.id));
}

/** true si el bloque está oculto porque un encabezado o un desplegable se plegó. */
export function bloqueOculto(blocks: Block[], index: number): boolean {
  const bloque = blocks[index];
  return bloque ? bloquesOcultos(blocks).has(bloque.id) : false;
}

/** `YYYY-MM-DD` en hora local — clave de los histogramas de productividad. */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Id de página del enlace compartido (`/?p=pg_home`).
 *
 * «Copiar enlace» (menú de la página, barra superior y diálogo de compartir)
 * generaba ese formato desde siempre, pero nadie lo leía: el enlace abría la app
 * en la última página visitada, así que compartir una página concreta no
 * funcionaba. Devuelve `null` si no hay parámetro o no tiene forma de id.
 */
export function idDeEnlace(search = typeof location === "undefined" ? "" : location.search): string | null {
  if (!search) return null;
  const id = new URLSearchParams(search).get("p");
  return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}

/**
 * Enlace compartible de una página: `<origen>/?p=<id>`.
 *
 * Se arma con el origen real porque la app se abre desde `localhost`, desde un
 * puerto de prueba o desde un despliegue cualquiera. Había tres copias de esta
 * idea y una (el diálogo «Compartir») escribía un `https://nook.local` fijo: el
 * enlace que se copiaba desde ahí no abría nada en ningún lado.
 */
export function enlaceDePagina(id: string, origen?: string): string {
  const base = origen ?? (typeof window === "undefined" ? "" : window.location.origin);
  // dentro del `.exe` el origen es `file://` (o la cadena "null"): ahí no hay
  // enlace que compartir, así que se devuelve la ruta relativa
  const util = base && base !== "null" && !base.startsWith("file:");
  return `${util ? base : ""}/?p=${id}`;
}

/**
 * Copia texto al portapapeles sin dejar promesas sueltas.
 *
 * `navigator.clipboard` no existe fuera de un contexto seguro y la escritura se
 * puede rechazar si el usuario no dio permiso. La llamada directa dejaba un
 * rechazo sin manejar por cada clic (en la consola y en los reportes de error).
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard?.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Descarga un Blob sin pasar por el servidor. */
export function downloadFile(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // damos un tick para que el navegador arranque la descarga antes de revocar
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nombre de archivo seguro a partir de un título. */
export function safeFileName(title: string, extension: string): string {
  const base =
    title
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "sin-titulo";
  // pasa por el mismo filtro que las descargas de adjuntos: «con.md» es el
  // dispositivo CON para Windows, aunque lleve extensión
  return nombreSeguro(`${base}.${extension}`);
}

/**
 * Pantalla completa del documento (F11).
 *
 * Se usa la Fullscreen API y no una ventana de Electron a propósito: así el
 * mismo atajo funciona en el navegador y dentro del `.exe`.
 */
export async function toggleFullscreen(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    await document.documentElement.requestFullscreen();
    return true;
  } catch {
    // el navegador puede rechazarlo si no hay gesto de usuario
    return false;
  }
}
