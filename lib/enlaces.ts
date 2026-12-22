/**
 * Enlaces guardados como bloque (informe #9).
 *
 * Sin servidor no hay forma de pedirle los metadatos a una página: lo que se
 * muestra es lo que la persona escribió, más el dominio —que sí se puede leer de
 * la propia URL—. Este módulo es el único lugar donde se decide qué es una URL
 * usable y cuándo un video se puede ver embebido, para que el saneador y la
 * pantalla no opinen distinto.
 */

import { enlaceDe } from "./props";

/** Proveedores de video que se pueden ver dentro de la página. */
export type ProveedorVideo = "youtube" | "vimeo";

export interface VideoEmbebible {
  proveedor: ProveedorVideo;
  id: string;
  /** URL del reproductor, o `null` para los enlaces que no se pueden embeber */
  src: string;
}

/**
 * La URL de un enlace guardado, normalizada (`https://` cuando falta el
 * esquema), o `""` si no es un enlace usable.
 *
 * Se apoya en `enlaceDe` —el mismo que usan las celdas de tipo URL— para que
 * agregar `https://` y rechazar `javascript:` se decida en un solo lugar.
 */
export function urlDeEnlace(raw: unknown): string {
  const texto = typeof raw === "string" ? raw.trim() : "";
  if (!texto) return "";
  const { href } = enlaceDe("url", texto);
  if (!href || !/^https?:\/\//i.test(href)) return "";
  try {
    const u = new URL(href);
    // sin punto no es un dominio real («notas», «localhost»): no hay ficha que mostrar
    if (!u.hostname.includes(".")) return "";
    return u.href;
  } catch {
    return "";
  }
}

/** «es.wikipedia.org» — lo que se muestra como origen. Sin `www.`. */
export function dominioDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

/**
 * Un video que se puede ver dentro de la página.
 *
 * Se reconocen **YouTube** (`youtube.com/watch?v=`, `youtu.be/`, `/shorts/`) y
 * **Vimeo** (`vimeo.com/123`). Cualquier otro enlace es una ficha y nada más:
 * prometer un reproductor que no existe sería peor que no ofrecerlo.
 */
export function videoEmbebible(url: string): VideoEmbebible | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();

  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return /^[\w-]{6,20}$/.test(id)
      ? { proveedor: "youtube", id, src: `https://www.youtube-nocookie.com/embed/${id}` }
      : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const porQuery = u.searchParams.get("v") ?? "";
    const porRuta = /^\/(?:shorts|embed|live)\/([\w-]{6,20})/.exec(u.pathname)?.[1] ?? "";
    const id = porQuery || porRuta;
    return /^[\w-]{6,20}$/.test(id)
      ? { proveedor: "youtube", id, src: `https://www.youtube-nocookie.com/embed/${id}` }
      : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = /(\d{6,12})/.exec(u.pathname)?.[1] ?? "";
    return id ? { proveedor: "vimeo", id, src: `https://player.vimeo.com/video/${id}` } : null;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Embeds de apps (informe #9)                                               */
/* -------------------------------------------------------------------------- */

/**
 * Servicios que se pueden ver **dentro** de la página.
 *
 * La lista es cerrada y cada uno tiene su propia regla: no hay forma genérica de
 * embeber una URL cualquiera, y prometerlo sería mentir. El embed **no** se carga
 * solo: hay que pedirlo una vez por bloque (`bookmark.embed`), porque cada iframe
 * es un pedido a un servidor de afuera y esta app no hace pedidos sin permiso.
 */
export type ProveedorEmbed =
  | ProveedorVideo
  | "figma"
  | "drive"
  | "docs"
  | "maps"
  | "spotify"
  | "codepen"
  | "miro";

export interface Embed {
  proveedor: ProveedorEmbed;
  /** URL del marco embebido */
  src: string;
  /** alto sugerido del marco, en píxeles */
  alto: number;
  /** qué se está viendo, para el `title` del iframe */
  etiqueta: string;
}

const idDesde = (re: RegExp, texto: string) => re.exec(texto)?.[1] ?? "";

/**
 * Qué se puede ver embebido para una URL, o `null`.
 *
 * Se mira el **host**, no la cadena: `https://evil.example/?u=figma.com` no es un
 * archivo de Figma. Los ids se validan con `[\w-]` para que no se pueda inyectar
 * una ruta (`../`) ni cerrar el `src`.
 */
export function embedDe(url: string): Embed | null {
  const video = videoEmbebible(url);
  if (video) {
    return { proveedor: video.proveedor, src: video.src, alto: 0, etiqueta: "Video" };
  }

  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();
  const ruta = u.pathname;

  /** Figma: el embed oficial toma la URL original como parámetro. */
  if (host === "figma.com") {
    const id = idDesde(/^\/(?:file|design|board|proto|slides)\/([\w-]{6,40})/, ruta);
    if (!id) return null;
    return {
      proveedor: "figma",
      src: `https://www.figma.com/embed?embed_host=nook&url=${encodeURIComponent(u.href)}`,
      alto: 450,
      etiqueta: "Archivo de Figma",
    };
  }

  /** Google Drive: un archivo suelto entra por `/preview`. */
  if (host === "drive.google.com") {
    const id = idDesde(/^\/file\/d\/([\w-]{10,80})/, ruta) || idDesde(/[?&]id=([\w-]{10,80})/, u.search);
    if (!id) return null;
    return { proveedor: "drive", src: `https://drive.google.com/file/d/${id}/preview`, alto: 420, etiqueta: "Archivo de Drive" };
  }

  /** Documentos, planillas y presentaciones de Google. */
  if (host === "docs.google.com") {
    const tipo = idDesde(/^\/(document|spreadsheets|presentation)\/d\/([\w-]{10,80})/, ruta);
    const m = /^\/(document|spreadsheets|presentation)\/d\/([\w-]{10,80})/.exec(ruta);
    if (!m && !tipo) return null;
    const clase = m?.[1] ?? "document";
    const id = m?.[2] ?? "";
    return {
      proveedor: "docs",
      src: `https://docs.google.com/${clase}/d/${id}/preview`,
      alto: 420,
      etiqueta: "Documento de Google",
    };
  }

  /** Mapas: una búsqueda o una coordenada, sin clave de API. */
  if (host === "google.com" || host === "maps.google.com" || host === "goo.gl") {
    const q = u.searchParams.get("q") ?? u.searchParams.get("query") ?? "";
    const enRuta = /\/maps\/(?:place|search)\/([^/]+)/.exec(ruta)?.[1] ?? "";
    const consulta = (q || decodeURIComponent(enRuta)).replace(/[<>"']/g, "").slice(0, 160);
    if (!consulta) return null;
    return {
      proveedor: "maps",
      src: `https://maps.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`,
      alto: 380,
      etiqueta: "Mapa",
    };
  }

  if (host === "open.spotify.com") {
    const m = /^\/(track|album|playlist|episode|show)\/([\w]{10,40})/.exec(ruta);
    if (!m) return null;
    return { proveedor: "spotify", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, alto: 152, etiqueta: "Spotify" };
  }

  if (host === "codepen.io") {
    const m = /^\/([\w-]{1,40})\/pen\/([\w-]{4,40})/.exec(ruta);
    if (!m) return null;
    return { proveedor: "codepen", src: `https://codepen.io/${m[1]}/embed/${m[2]}`, alto: 380, etiqueta: "CodePen" };
  }

  if (host === "miro.com") {
    const id = idDesde(/^\/app\/board\/([\w-]{6,60})/, ruta);
    if (!id) return null;
    return { proveedor: "miro", src: `https://miro.com/app/live-embed/${id}/`, alto: 420, etiqueta: "Tablero de Miro" };
  }

  return null;
}

/** Nombre legible del proveedor, para el botón y el aviso. */
export const proveedorVisible = (p: ProveedorEmbed): string =>
  ({
    youtube: "YouTube",
    vimeo: "Vimeo",
    figma: "Figma",
    drive: "Drive",
    docs: "Google Docs",
    maps: "Mapas",
    spotify: "Spotify",
    codepen: "CodePen",
    miro: "Miro",
  })[p];

/**
 * Palabras de la ficha que valen para buscar.
 *
 * El buscador global lee el `html` de los bloques, y un enlace guardado tiene el
 * `html` vacío a propósito (no se escribe nada dentro): sin esto, buscar por el
 * título de un enlace no lo encontraría.
 */
export function textoDeEnlace(url: string, titulo?: string, descripcion?: string): string {
  return [titulo ?? "", descripcion ?? "", dominioDe(url), url].filter(Boolean).join(" ");
}
