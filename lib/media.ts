/**
 * Bloques multimedia: reglas de validación y texto derivado.
 *
 * Por qué un módulo aparte
 * ------------------------
 * Un bloque `media` no guarda bytes: guarda un `fileId` que apunta a la ficha de
 * `files` (y ésa a IndexedDB). Eso quiere decir que el mismo dato pasa por tres
 * caminos distintos —el editor al insertar, el saneador al cargar un respaldo y
 * las exportaciones— y los tres tienen que decidir lo mismo: qué se considera un
 * bloque multimedia válido y qué texto representa al bloque cuando no se puede
 * dibujar. Con las reglas en un solo lugar, no hay dos definiciones que se
 * desincronicen (es el mismo motivo por el que `lib/filters.ts` está separado de
 * `Database.tsx`).
 */

import type { Block, FileMeta, MediaData } from "./types";
import {
  FILE_EMBED_BUDGET,
  blobToBase64,
  fileKind,
  formatBytes,
  readBlob,
  type FileKind,
} from "./files";

/** Los cuatro modos de dibujo que entiende `MediaBlock`. */
export const MEDIA_KINDS: MediaData["kind"][] = ["image", "video", "audio", "file", "pdf"];

/** Tipos de `FileKind` que se pueden dibujar como imagen/video/audio. */
export function kindDeArchivo(mime: string, name = ""): MediaData["kind"] {
  const kind: FileKind = fileKind(mime, name);
  if (kind === "image") return "image";
  if (kind === "video") return "video";
  if (kind === "audio") return "audio";
  // un PDF se lee adentro (visor), no se ofrece como descarga a secas (ola 50)
  if (kind === "pdf") return "pdf";
  return "file";
}

/** Ancho válido: 25..100 en pasos de 5; cualquier otra cosa vuelve al 100. */
export function anchoValido(raw: unknown): number | undefined {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return undefined;
  const redondeado = Math.round(n / 5) * 5;
  if (redondeado >= 100) return undefined; // 100 es el valor por omisión: no se guarda
  return redondeado < 25 ? 25 : redondeado;
}

/**
 * Ficha de un bloque multimedia, o `null` si no hay nada dibujable.
 *
 * La usan el saneador (respaldo y migración) y el editor. Sin `fileId` no hay
 * archivo detrás: el bloque se descarta en vez de dibujar un recuadro roto.
 */
export function sanitizeMedia(raw: unknown): MediaData | null {
  if (!raw || typeof raw !== "object") return null;
  const media = raw as Partial<MediaData>;

  const fileId = typeof media.fileId === "string" ? media.fileId : "";
  // mismo formato que `uid("file")`; un id inventado no puede apuntar a bytes reales
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(fileId)) return null;

  const kind = MEDIA_KINDS.includes(media.kind as MediaData["kind"])
    ? (media.kind as MediaData["kind"])
    : "file";

  const caption = typeof media.caption === "string" ? media.caption.slice(0, 500) : "";
  const alt = typeof media.alt === "string" ? media.alt.slice(0, 300) : "";

  return {
    fileId,
    kind,
    ...(caption ? { caption } : {}),
    ...(alt ? { alt } : {}),
    ...(anchoValido(media.width) !== undefined ? { width: anchoValido(media.width) } : {}),
  };
}

/** true si el bloque es multimedia y tiene archivo detrás. */
export const esMedia = (block: Block): boolean =>
  block.type === "media" && !!block.media && !!block.media.fileId;

/**
 * Texto que representa al bloque cuando no se puede dibujar: el pie, el texto
 * alternativo o —si no hay ninguno— una marca con el nombre del archivo.
 *
 * Se usa en la lectura en voz alta, en el Markdown exportado y en el HTML
 * impreso, donde los bytes de IndexedDB no viajan.
 */
export function textoDeMedia(media: MediaData | undefined, nombre = ""): string {
  if (!media) return nombre;
  const pie = (media.caption ?? "").trim() || (media.alt ?? "").trim();
  if (pie) return pie;
  if (nombre) {
    const etiqueta =
      media.kind === "image"
        ? "Imagen"
        : media.kind === "video"
          ? "Video"
          : media.kind === "audio"
            ? "Audio"
            : media.kind === "pdf"
              ? "Documento PDF"
              : "Archivo";
    return `${etiqueta}: ${nombre}`;
  }
  return "";
}

/** Descripción corta para el menú de comandos y las pruebas. */
export const NOMBRE_KIND: Record<MediaData["kind"], string> = {
  image: "Imagen",
  video: "Video",
  audio: "Audio",
  file: "Archivo",
  pdf: "PDF",
};

/** «2,4 MB» — atajo para no repetir el formateo en cada componente. */
export const pesoLegible = (bytes: number): string => formatBytes(bytes);

/* ========================================================================== */
/*                        Lo que necesitan las exportaciones                 */
/* ========================================================================== */

/** Ids de archivo usados por los bloques multimedia de una página. */
export function archivosDe(blocks: Block[]): string[] {
  const ids = new Set<string>();
  for (const b of blocks) if (esMedia(b) && b.media) ids.add(b.media.fileId);
  return [...ids];
}

/** `fileId` → nombre, para que el export diga «informe.pdf» y no «file_ab12». */
export function nombresDe(blocks: Block[], files: FileMeta[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of archivosDe(blocks)) {
    const ficha = files.find((f) => f.id === id);
    if (ficha) out[id] = ficha.name;
  }
  return out;
}

/**
 * Prepara los datos de una exportación **autónoma** (HTML para imprimir o
 * guardar): mete las imágenes como `data:` URI para que el archivo se vea solo,
 * sin la app al lado.
 *
 * Por qué sólo imágenes: un video o un audio de 40 MB dentro de un `data:` URI
 * multiplica por 1,33 el peso del HTML y congela la pestaña al abrirlo. Con las
 * imágenes el presupuesto es el mismo que ya usa el respaldo (`FILE_EMBED_BUDGET`);
 * cuando no entra, se exporta la ficha con el nombre, que es honesto.
 */
export async function opcionesExport(
  blocks: Block[],
  files: FileMeta[],
): Promise<{ nombres: Record<string, string>; datos: Record<string, string> }> {
  const nombres = nombresDe(blocks, files);
  const datos: Record<string, string> = {};
  let presupuesto = FILE_EMBED_BUDGET;

  for (const block of blocks) {
    if (!esMedia(block) || !block.media || block.media.kind !== "image") continue;
    const media = block.media;
    const ficha = files.find((f) => f.id === media.fileId);
    if (!ficha || ficha.size > presupuesto) continue;

    const leido = await readBlob(media.fileId);
    if (!leido.ok || !leido.value) continue;

    const base64 = await blobToBase64(leido.value);
    datos[media.fileId] = `data:${ficha.mime || "image/png"};base64,${base64}`;
    presupuesto -= ficha.size;
  }

  return { nombres, datos };
}
