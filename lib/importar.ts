/**
 * Importar documentos de Word (.docx) y HTML de Notion (informe #58).
 *
 * El informe pedía DOCX, PDF y las exportaciones de Evernote/Trello/Asana. Lo que
 * entra acá son los dos formatos que la gente tiene de verdad en el disco y que se
 * pueden leer **sin dependencias**:
 *
 *  - **.docx**: es un ZIP con XML adentro. Se descomprime con `DecompressionStream`,
 *    que ya viene en el navegador, y se leen los párrafos (`w:p`) y su texto
 *    (`w:t`), con su estilo de título y sus listas;
 *  - **.html** de Notion: se recorre el documento, se toman los títulos, párrafos,
 *    listas, citas y código, y se descartan los `<style>`/`<script>` del export.
 *
 * Desde la ola 45 entran además las tres exportaciones que la gente trae de otras
 * herramientas, todas en formatos que se leen sin dependencias:
 *
 *  - **.enex** (Evernote): XML con las notas adentro; el cuerpo es HTML, así que se
 *    reusa el camino del HTML de Notion. Los adjuntos se nombran, no se inventan;
 *  - **Trello** (`.json` del tablero): cada tarjeta es una fila y cada lista una
 *    opción de una propiedad de estado, con su vista de board ya agrupada;
 *  - **Asana** (`.json` de tareas): nombre, notas, vencimiento, completada y
 *    responsable, también como base.
 *
 * Lo que sigue **afuera**, y se dice en pantalla:
 *
 *  - `.doc` viejo: es un binario OLE de los 90, leerlo bien es un proyecto;
 *  - un **PDF**: es una página impresa, no un texto. Sin una librería de tipografías
 *    el texto sale desordenado; es preferible decirlo a entregar un churro.
 *
 * Nada de esto es adivinanza: lo que no se entiende vuelve como párrafos de texto
 * plano, que es lo peor que puede pasar (nunca se pierde el contenido).
 */
import type { Block, CellValue, Property } from "./types";

/** Error con un mensaje que se le puede mostrar a una persona. */
export class ErrorImportacion extends Error {}

/* -------------------------------------------------------------------------- */
/*  ZIP mínimo (lo justo para un .docx)                                       */
/* -------------------------------------------------------------------------- */

/**
 * Lee una entrada de un ZIP por su nombre.
 *
 * Un `.docx` es un ZIP con `word/document.xml` adentro. Se soporta lo que un Word
 * guarda: entradas sin comprimir (método 0) y con deflate (método 8), que es lo que
 * usa la enorme mayoría de los archivos.
 */
export async function leerDelZip(datos: ArrayBuffer, buscado: string): Promise<string | null> {
  const vista = new DataView(datos);
  const bytes = new Uint8Array(datos);
  // el directorio central está al final; se recorre desde el EOCD
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 66_000; i -= 1) {
    if (vista.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ErrorImportacion("El archivo no parece un .docx (no es un ZIP válido).");
  const total = vista.getUint16(eocd + 10, true);
  let p = vista.getUint32(eocd + 16, true);
  for (let n = 0; n < total; n += 1) {
    if (vista.getUint32(p, true) !== 0x02014b50) break;
    const metodo = vista.getUint16(p + 10, true);
    const comprimido = vista.getUint32(p + 20, true);
    const largoNombre = vista.getUint16(p + 28, true);
    const extra = vista.getUint16(p + 30, true);
    const comentario = vista.getUint16(p + 32, true);
    const local = vista.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + largoNombre));
    if (nombre === buscado) {
      const inicioDatos = local + 30 + vista.getUint16(local + 26, true) + vista.getUint16(local + 28, true);
      const crudo = bytes.subarray(inicioDatos, inicioDatos + comprimido);
      if (metodo === 0) return new TextDecoder().decode(crudo);
      if (metodo !== 8) throw new ErrorImportacion("El .docx usa una compresión que no se puede abrir.");
      if (typeof DecompressionStream === "undefined") {
        throw new ErrorImportacion("Este navegador no puede descomprimir .docx.");
      }
      const flujo = new Blob([crudo]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(flujo).text();
    }
    p += 46 + largoNombre + extra + comentario;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  DOCX                                                                      */
/* -------------------------------------------------------------------------- */

const limpiarXml = (s: string): string =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");

const escaparHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Convierte el XML del documento de Word en bloques.
 *
 * Se lee párrafo por párrafo (`w:p`): si su estilo es un título (`Heading1`…,
 * `Título1`…) se convierte en bloque de título; si el párrafo está en una lista
 * (`w:numPr`) se marca como viñeta; si es una cita (`Quote`) o código (`Code`), se
 * respeta. Lo demás es párrafo con el texto corrido, en negrita donde Word la tenía.
 */
export function docxABloques(xml: string, makeId: () => string): Block[] {
  const bloques: Block[] = [];
  const parrafos = xml.split(/<w:p[ >]/).slice(1);
  for (const crudo of parrafos) {
    const parrafo = crudo.split("</w:p>")[0] ?? "";
    // el texto, con sus tramos en negrita/cursiva
    let html = "";
    for (const tramo of parrafo.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? []) {
      const texto = limpiarXml(
        (tramo.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) ?? [])
          .map((t) => t.replace(/<[^>]+>/g, ""))
          .join(""),
      );
      if (!texto) continue;
      const negrita = /<w:b\/>|<w:b [^>]*\/>/.test(tramo);
      const cursiva = /<w:i\/>|<w:i [^>]*\/>/.test(tramo);
      const marcado = escaparHtml(texto);
      html += negrita
        ? `<strong>${marcado}</strong>`
        : cursiva
          ? `<em>${marcado}</em>`
          : marcado;
    }
    html = html.trim();
    const estilo = (parrafo.match(/<w:pStyle w:val="([^"]+)"/) ?? [])[1] ?? "";
    const esLista = /<w:numPr>/.test(parrafo);
    if (!html && !esLista) continue;

    const titulo = /^(?:heading|t[ií]tulo)\s*([1-3])$/i.exec(estilo.replace(/[-_ ]/g, ""));
    if (titulo) {
      const nivel = Math.min(3, Math.max(1, Number(titulo[1])));
      bloques.push({ id: makeId(), type: nivel === 1 ? "h1" : nivel === 2 ? "h2" : "h3", html });
      continue;
    }
    if (esLista) {
      bloques.push({ id: makeId(), type: "bulleted", html });
      continue;
    }
    if (/^(quote|cita|blockquote)$/i.test(estilo)) {
      bloques.push({ id: makeId(), type: "quote", html });
      continue;
    }
    if (/^(code|c[oó]digo)$/i.test(estilo)) {
      bloques.push({ id: makeId(), type: "code", html });
      continue;
    }
    bloques.push({ id: makeId(), type: "paragraph", html });
  }
  return bloques;
}

/** Importa un `.docx` completo: título del documento y sus bloques. */
export async function docxAPagina(
  datos: ArrayBuffer,
  makeId: () => string,
): Promise<{ title: string; blocks: Block[] }> {
  const xml = await leerDelZip(datos, "word/document.xml");
  if (!xml) throw new ErrorImportacion("El .docx no tiene el documento adentro (¿está dañado?).");
  const blocks = docxABloques(xml, makeId);
  if (!blocks.length) throw new ErrorImportacion("El .docx no tiene texto que importar.");
  return { title: inferirTitulo(blocks), blocks };
}

/* -------------------------------------------------------------------------- */
/*  HTML de Notion                                                            */
/* -------------------------------------------------------------------------- */

const TEXTO_POR_ETIQUETA: Record<string, Block["type"]> = {
  h1: "h1",
  h2: "h2",
  h3: "h3",
  p: "paragraph",
  blockquote: "quote",
  pre: "code",
  li: "bulleted",
};

/**
 * Convierte el HTML de un export de Notion en bloques.
 *
 * Se usa el navegador para parsear (no hace falta una librería) y se recorre el
 * documento: los `<article class="page">` de Notion son la página, los `<h1>` su
 * título, las listas sus ítems. Todo lo que no se reconoce se convierte en párrafo:
 * el objetivo es no perder texto, no quedar prolijo.
 */
export function htmlABloques(html: string, makeId: () => string): { title: string; blocks: Block[] } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style,script,noscript").forEach((n) => n.remove());
  const raiz = doc.body ?? doc.documentElement;
  const bloques: Block[] = [];
  let title = "";

  const caminar = (nodo: Element) => {
    for (const hijo of Array.from(nodo.children)) {
      const etiqueta = hijo.tagName.toLowerCase();
      if (etiqueta === "h1" && !title && !bloques.length) {
        title = (hijo.textContent ?? "").trim().slice(0, 200);
        continue;
      }
      const tipo = TEXTO_POR_ETIQUETA[etiqueta];
      if (tipo) {
        // una lista dentro de otra: sólo el texto del ítem, sin repetir los hijos
        const texto = tipo === "bulleted" ? textoDelItem(hijo) : htmlDe(hijo);
        if (texto.trim()) bloques.push({ id: makeId(), type: tipo, html: texto });
        if (etiqueta === "pre") continue;
        /**
         * Un ítem de lista puede tener una **sublista** adentro: su texto ya entró
         * sin la sublista, pero los ítems de la sublista son contenido y tienen que
         * entrar como viñetas propias (aplanadas: Nook no anida listas).
         */
        if (etiqueta === "li") {
          for (const sub of Array.from(hijo.children)) {
            if (/^(ul|ol)$/i.test(sub.tagName)) listaDe(sub, bloques, makeId);
          }
          continue;
        }
        continue;
      }
      if (etiqueta === "ul" || etiqueta === "ol") {
        listaDe(hijo, bloques, makeId);
        continue;
      }
      if (etiqueta === "table") {
        // una tabla de Notion entra como tabla de documento
        const filas = Array.from(hijo.querySelectorAll("tr")).map((tr) =>
          Array.from(tr.children).map((td) => htmlDe(td).trim()),
        );
        if (filas.length) {
          const [header, ...rows] = filas;
          bloques.push({
            id: makeId(),
            type: "table",
            html: "",
            table: { header, rows: rows.length ? rows : [header.map(() => "")] },
          });
        }
        continue;
      }
      caminar(hijo);
    }
  };

  caminar(raiz);
  if (!bloques.length) throw new ErrorImportacion("El HTML no tiene contenido que importar.");
  return { title: title || inferirTitulo(bloques), blocks: bloques };
}

/** Los ítems de una lista, con sus sublistas aplanadas detrás de cada ítem. */
function listaDe(lista: Element, bloques: Block[], makeId: () => string): void {
  for (const li of Array.from(lista.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const texto = textoDelItem(li);
    if (texto.trim()) bloques.push({ id: makeId(), type: "bulleted", html: texto });
    for (const sub of Array.from(li.children)) {
      if (/^(ul|ol)$/i.test(sub.tagName)) listaDe(sub, bloques, makeId);
    }
  }
}

/** HTML interno de un elemento, con los tramos en negrita/cursiva y los enlaces. */
function htmlDe(el: Element): string {
  const partes: string[] = [];
  for (const nodo of Array.from(el.childNodes)) {
    if (nodo.nodeType === 3) {
      partes.push(escaparHtml(nodo.textContent ?? ""));
      continue;
    }
    if (nodo.nodeType !== 1) continue;
    const e = nodo as Element;
    const etiqueta = e.tagName.toLowerCase();
    if (etiqueta === "br") {
      partes.push("<br>");
      continue;
    }
    const dentro = htmlDe(e);
    if (!dentro) continue;
    if (etiqueta === "strong" || etiqueta === "b") partes.push(`<strong>${dentro}</strong>`);
    else if (etiqueta === "em" || etiqueta === "i") partes.push(`<em>${dentro}</em>`);
    else if (etiqueta === "code") partes.push(`<code>${dentro}</code>`);
    else if (etiqueta === "a") {
      const href = e.getAttribute("href") ?? "";
      partes.push(/^https?:\/\//i.test(href) ? `<a href="${escaparHtml(href)}">${dentro}</a>` : dentro);
    } else partes.push(dentro);
  }
  return partes.join("");
}

/** Texto de un ítem de lista **sin** las sublistas que pueda tener adentro. */
function textoDelItem(li: Element): string {
  const copia = li.cloneNode(true) as Element;
  copia.querySelectorAll("ul,ol").forEach((n) => n.remove());
  return htmlDe(copia).trim();
}

/** Título de la página importada: el primer bloque de texto, cortado. */
function inferirTitulo(bloques: Block[]): string {
  const primero = bloques.find((b) => b.html.trim());
  const texto = (primero?.html ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return texto.slice(0, 80) || "Importado";
}

/** Extensión del archivo, en minúsculas y sin el punto. */
export const extensionDe = (nombre: string): string => {
  const m = /\.([a-z0-9]+)$/i.exec(nombre.trim());
  return m ? m[1].toLowerCase() : "";
};

/** Qué formatos entran, y por qué los otros no. */
export const FORMATOS_IMPORTABLES = [
  ".md",
  ".markdown",
  ".txt",
  ".csv",
  ".tsv",
  ".docx",
  ".html",
  ".htm",
  ".enex",
  ".json",
  /** desde la ola 50 un PDF entra **para leerlo** (visor adentro), no como texto */
  ".pdf",
];

export function motivoNoImportable(extension: string): string {
  if (extension === "doc") return "Los .doc viejos son binarios de Word: guardalos como .docx desde Word.";
  /**
   * Un PDF ya **no** se rechaza (ola 50): entra como documento para leer con el
   * visor del navegador. Lo que sigue afuera es su **texto**: convertirlo en
   * bloques pide descomprimir los flujos y mapear tipografías, y el resultado en
   * un PDF escaneado sería una sopa de letras. Se dice, en vez de entregarlo mal.
   */
  if (extension === "pdf") return "El texto de un PDF no se convierte en bloques: el documento entra para leerlo con el visor.";
  if (extension === "zip") return "Un .zip no es un documento: extraelo y traé los archivos de adentro (los .enex y .json entran desde la ola 45).";
  return "Ese formato no se puede leer todavía.";
}

/* ========================================================================== */
/*  Evernote (.enex) · Trello y Asana (.json)          — ola 45, informe #58  */
/* ========================================================================== */

/** Una página lista para crear: título, bloques y de dónde vino. */
export interface PaginaImportada {
  title: string;
  icon?: string;
  blocks: Block[];
}

/** Una base lista para crear: propiedades, filas y cómo mirarla. */
export interface BaseImportada {
  title: string;
  icon?: string;
  properties: Property[];
  rows: Record<string, CellValue>[];
  view: "table" | "board";
  groupBy: string;
  /** de dónde salió, para contarlo en el aviso */
  origen: string;
}

/**
 * Export de Evernote (`.enex`) → una página por nota.
 *
 * El `.enex` es XML con `<note>` adentro y el cuerpo en `<![CDATA[...]]>` como
 * **HTML de Evernote**, así que se reusa `htmlABloques`. Se leen el título, el
 * cuerpo, la fecha de creación (va al primer párrafo, porque una página no guarda
 * «creado el» y perderlo sería perder el dato) y las etiquetas.
 *
 * Los adjuntos (`<en-media>`) **no** se pueden recuperar: los bytes no están en el
 * `.enex`, están en la carpeta de recursos. Se deja dicho en el texto de la nota en
 * vez de mostrar un hueco que parece un error de la app.
 */
export function enexAPaginas(xml: string, makeId: () => string): PaginaImportada[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new ErrorImportacion("El .enex no es un XML válido (¿está cortado?).");
  }
  const salida: PaginaImportada[] = [];
  for (const nota of Array.from(doc.querySelectorAll("note"))) {
    const titulo = (nota.querySelector("title")?.textContent ?? "").trim();
    const cuerpo = nota.querySelector("content")?.textContent ?? "";
    const creada = (nota.querySelector("created")?.textContent ?? "").trim();
    const etiquetas = Array.from(nota.querySelectorAll("tag"))
      .map((t) => (t.textContent ?? "").trim())
      .filter(Boolean);
    const recursos = nota.querySelectorAll("resource").length;

    /**
     * El cuerpo viene envuelto en `<en-note>` y encabezado por el prólogo XML del
     * DTD de Evernote. `htmlABloques` camina etiquetas HTML conocidas, así que se
     * saca ese envoltorio antes: dejar `<en-note>` alrededor hacía que no
     * encontrara ni un párrafo y la nota entrara vacía (lo destapó la suite).
     */
    const limpio = cuerpo
      .replace(/<\?xml[^>]*\?>/gi, "")
      .replace(/<!DOCTYPE[^>]*>/gi, "")
      .replace(/<\/?en-note[^>]*>/gi, "")
      /**
       * Evernote usa `<div>` como párrafo. `htmlABloques` camina etiquetas de
       * documento (`p`, `h1`, `li`…) y saltea las que no conoce, así que un cuerpo
       * de puros `div` entraba sin una sola línea. Se traducen a `p`, que es lo
       * mismo con otro nombre.
       */
      .replace(/<div(\s[^>]*)?>/gi, "<p>")
      .replace(/<\/div>/gi, "</p>")
      .trim();
    const { blocks } = htmlABloques(`<article>${limpio}</article>`, makeId);
    const pie: string[] = [];
    if (creada) {
      // 20261105T093000Z → 5 nov 2026
      const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/.exec(creada);
      if (m) pie.push(`Creada el ${Number(m[3])}/${Number(m[2])}/${m[1]} a las ${m[4]}:${m[5]}`);
    }
    if (etiquetas.length) pie.push(`Etiquetas: ${etiquetas.join(", ")}`);
    if (recursos) pie.push(`${recursos} adjunto(s) de Evernote que no viajan en el .enex`);
    for (const linea of pie) {
      blocks.push({ id: makeId(), type: "paragraph", html: linea, indent: 0 });
    }

    if (!blocks.length && !titulo) continue;
    salida.push({ title: titulo || "Nota de Evernote", icon: "📒", blocks });
  }
  if (!salida.length) throw new ErrorImportacion("El .enex no tiene notas adentro.");
  return salida;
}

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Fecha de un JSON (`2026-11-05T12:00:00.000Z` o `2026-11-05`) → `YYYY-MM-DD`. */
function diaDeTexto(valor: unknown): string {
  const t = texto(valor);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

/**
 * Tablero de Trello (`.json`) → base con una fila por tarjeta.
 *
 * La forma es la que exporta Trello: `lists[]` con las columnas y `cards[]` con
 * `idList`, `name`, `desc`, `due`, `labels[]` y `closed`. Las listas se convierten
 * en **opciones de una propiedad de estado** (no en columnas de texto) para que el
 * board las agrupe solo. Las tarjetas archivadas no se importan: no estaban en el
 * tablero cuando se exportó.
 */
export function trelloABase(json: unknown, makeId: () => string): BaseImportada | null {
  if (!esObjeto(json)) return null;
  const listas = Array.isArray(json.lists) ? json.lists.filter(esObjeto) : [];
  const tarjetas = Array.isArray(json.cards) ? json.cards.filter(esObjeto) : [];
  if (!listas.length || !tarjetas.length) return null;

  const opciones = listas.map((l, i) => ({
    id: `lista_${i}`,
    name: texto(l.name) || `Lista ${i + 1}`,
    color: (["gray", "blue", "green", "yellow", "purple", "orange", "pink", "red"] as const)[i % 8],
  }));
  const idPorLista = new Map(listas.map((l, i) => [texto(l.id), opciones[i].id]));

  const etiquetas = new Set<string>();
  for (const c of tarjetas) {
    if (Array.isArray(c.labels)) for (const l of c.labels) if (esObjeto(l) && texto(l.name)) etiquetas.add(texto(l.name));
  }
  const opcionesEtiqueta = [...etiquetas].slice(0, 60).map((n, i) => ({
    id: `etiq_${i}`,
    name: n,
    color: (["blue", "green", "yellow", "orange", "purple", "pink", "red", "gray"] as const)[i % 8],
  }));
  const idPorEtiqueta = new Map(opcionesEtiqueta.map((o) => [o.name, o.id]));

  const properties: Property[] = [
    { id: "n", name: "Tarjeta", type: "title" },
    { id: "lista", name: "Lista", type: "status", options: opciones },
  ];
  if (opcionesEtiqueta.length) properties.push({ id: "etiquetas", name: "Etiquetas", type: "multiselect", options: opcionesEtiqueta });
  properties.push({ id: "vence", name: "Vence", type: "date" });
  properties.push({ id: "vencida", name: "Vencida", type: "checkbox" });
  properties.push({ id: "desc", name: "Descripción", type: "text" });

  const rows: Record<string, CellValue>[] = [];
  for (const c of tarjetas) {
    if (c.closed === true) continue;
    const celdas: Record<string, CellValue> = {};
    celdas.n = texto(c.name) || "Tarjeta sin nombre";
    const lista = idPorLista.get(texto(c.idList));
    if (lista) celdas.lista = lista;
    if (opcionesEtiqueta.length && Array.isArray(c.labels)) {
      const ids = c.labels
        .filter(esObjeto)
        .map((l) => idPorEtiqueta.get(texto(l.name)))
        .filter((x): x is string => !!x);
      if (ids.length) celdas.etiquetas = ids.join(",");
    }
    const vence = diaDeTexto(c.due);
    if (vence) {
      celdas.vence = vence;
      if (c.dueComplete === true) celdas.vencida = true;
    }
    const desc = texto(c.desc);
    if (desc) celdas.desc = desc.slice(0, 4000);
    rows.push(celdas);
  }
  if (!rows.length) throw new ErrorImportacion("El tablero de Trello no tiene tarjetas abiertas.");
  void makeId;
  return {
    title: texto(json.name) || "Tablero de Trello",
    icon: "🗂️",
    properties,
    rows,
    view: "board",
    groupBy: "lista",
    origen: "Trello",
  };
}

/**
 * Tareas de Asana (`.json`) → base.
 *
 * Asana exporta `{ data: [ { name, notes, due_on, completed, assignee } ] }` por la
 * API. El export de la interfaz es CSV y ya entra por «Importar CSV»; esto es para
 * el JSON, que es lo que se consigue cuando alguien lo baja por la API.
 */
export function asanaABase(json: unknown, makeId: () => string): BaseImportada | null {
  if (!esObjeto(json) || !Array.isArray(json.data)) return null;
  const tareas = json.data.filter(esObjeto);
  if (!tareas.length || !tareas.some((t) => texto(t.name))) return null;

  const personas = new Set<string>();
  for (const t of tareas) {
    if (esObjeto(t.assignee) && texto(t.assignee.name)) personas.add(texto(t.assignee.name));
  }
  const opciones = [...personas].map((n, i) => ({
    id: `resp_${i}`,
    name: n,
    color: (["blue", "green", "purple", "orange", "pink"] as const)[i % 5],
  }));
  const idPorNombre = new Map(opciones.map((o) => [o.name, o.id]));

  const properties: Property[] = [
    { id: "n", name: "Tarea", type: "title" },
    { id: "hecha", name: "Completada", type: "checkbox" },
    { id: "vence", name: "Vence", type: "date" },
  ];
  if (opciones.length) properties.push({ id: "resp", name: "Responsable", type: "person" });
  properties.push({ id: "notas", name: "Notas", type: "text" });

  const rows: Record<string, CellValue>[] = tareas.map((t) => {
    const celdas: Record<string, CellValue> = { n: texto(t.name) || "Tarea sin nombre" };
    if (t.completed === true) celdas.hecha = true;
    const vence = diaDeTexto(t.due_on) || diaDeTexto(t.due_at);
    if (vence) celdas.vence = vence;
    if (opciones.length && esObjeto(t.assignee)) {
      const id = idPorNombre.get(texto(t.assignee.name));
      if (id) celdas.resp = id;
    }
    const notas = texto(t.notes);
    if (notas) celdas.notas = notas.slice(0, 4000);
    return celdas;
  });

  void makeId;
  return {
    title: texto((esObjeto(json) && json.project) || "") || "Tareas de Asana",
    icon: "✅",
    properties,
    rows,
    view: "table",
    groupBy: "",
    origen: "Asana",
  };
}

/** Un `.json` cualquiera: se prueba Trello, después Asana, y si no, se explica. */
export function jsonABase(contenido: string, makeId: () => string): BaseImportada {
  let json: unknown;
  try {
    json = JSON.parse(contenido);
  } catch {
    throw new ErrorImportacion("El .json no se puede leer (¿está cortado o es otra cosa?).");
  }
  const trello = trelloABase(json, makeId);
  if (trello) return trello;
  const asana = asanaABase(json, makeId);
  if (asana) return asana;
  throw new ErrorImportacion(
    "Ese .json no parece un tablero de Trello ni una lista de tareas de Asana. Se esperan las claves «lists» y «cards» (Trello) o «data» con tareas (Asana).",
  );
}
