/**
 * Enlaces internos y backlinks.
 *
 * Modelo
 * ------
 * Un enlace a otra página se guarda como cualquier enlace, pero con el formato
 * de enlace compartible que la app ya usaba para «Copiar enlace»:
 *
 *     <a href="?p=pg_home">Inicio</a>
 *
 * Eso tiene tres ventajas: el saneador ya sabe decidir si es seguro (ver
 * `SAFE_URL` en `lib/sanitize.ts`), el enlace funciona aunque se abra en otra
 * pestaña o se copie a la barra de direcciones, y **no hace falta guardar una
 * segunda fuente de verdad** (un índice de menciones que se pueda desincronizar
 * con el documento). Los backlinks se calculan leyendo la página, igual que
 * Notion: si borrás el enlace, el backlink desaparece solo.
 *
 * El costo es que el título del enlace queda escrito en el HTML: si después
 * renombrás la página destino, el texto del enlace no cambia. Es lo mismo que
 * pasa en la app de referencia con una mención pegada como texto, y es
 * preferible a guardar ids donde el usuario lee títulos.
 */

import type { Page } from "./types";

/** `?p=<id>` — el mismo formato que produce `enlaceDePagina` (`lib/utils.ts`). */
const RE_ENLACE = /href\s*=\s*["']\?p=([A-Za-z0-9_-]{1,64})["']/gi;

/** Ids de página enlazados dentro de un HTML (sin repetir). */
export function idsEnlazados(html: string): string[] {
  if (!html || !html.includes("?p=")) return [];
  const ids = new Set<string>();
  // el regex es global: hay que reiniciar `lastIndex` en cada llamada
  RE_ENLACE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_ENLACE.exec(html))) ids.add(m[1]);
  return [...ids];
}

/** true si el html tiene al menos un enlace interno. */
export const tieneEnlaces = (html: string): boolean => idsEnlazados(html).length > 0;

/**
 * Páginas que enlazan a `pageId`.
 *
 * Se miran los **bloques** de cada página (incluidos los que cuelgan de un
 * toggle cerrado: un enlace oculto sigue siendo un enlace) y también el pie de
 * las tablas, porque una celda puede contener una mención. Las páginas en la
 * papelera no cuentan: un backlink desde algo borrado no es información útil.
 */
export function backlinksDe(pages: Record<string, Page>, pageId: string): Page[] {
  const out: Page[] = [];
  if (!pageId) return out;

  for (const page of Object.values(pages)) {
    if (!page || page.trashed || page.id === pageId) continue;

    const enlaza = (page.blocks ?? []).some((block) => {
      if (idsEnlazados(block.html).includes(pageId)) return true;
      const celdas = [...(block.table?.header ?? []), ...(block.table?.rows ?? []).flat()];
      return celdas.some((celda) => idsEnlazados(String(celda ?? "")).includes(pageId));
    });

    if (enlaza) out.push(page);
  }

  return out.sort((a, b) => (a.title || "Sin título").localeCompare(b.title || "Sin título", "es"));
}

/**
 * Páginas ofrecidas por el buscador de enlaces, en orden de utilidad: primero
 * las que no son carpetas ni bases (el caso común es enlazar una nota), después
 * el resto, y siempre alfabético dentro de cada grupo.
 */
export function paginasEnlazables(pages: Record<string, Page>, actualId: string): Page[] {
  const peso = (p: Page) => (p.isFolder ? 2 : p.database ? 1 : 0);
  return Object.values(pages)
    .filter((p) => p && !p.trashed && p.id !== actualId)
    .sort((a, b) => peso(a) - peso(b) || (a.title || "Sin título").localeCompare(b.title || "Sin título", "es"));
}
