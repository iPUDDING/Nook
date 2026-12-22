/**
 * Quién es quién en el workspace (informe #28).
 *
 * «Creado por» y «editado por» guardan el **id del miembro** y hay que resolverlo
 * a un nombre en la tabla, en el pie, al exportar y al buscar. La lista vive en el
 * store, así que se lee de ahí —con el store sólo como fuente, sin copiarla— para
 * que agregar o renombrar un miembro se vea al toque en todas las filas.
 */
import { useStore } from "./store";
import { PEOPLE, personById } from "./seed";
import type { Member, Person } from "./types";

/** El miembro con ese id, o `undefined`. También busca en las personas del seed. */
export function miembroPorId(id: string): Member | Person | undefined {
  if (!id) return undefined;
  return useStore.getState().members.find((m) => m.id === id) ?? personById(id) ?? PEOPLE.find((p) => p.id === id);
}

/** Nombre visible de quien hizo algo. Sin dato, «Vos»: es una app de un usuario. */
export function nombreDeMiembro(id: string, vacio = "Vos"): string {
  return miembroPorId(id)?.name ?? vacio;
}

/** Ids válidos de miembro: lo que un respaldo ajeno puede traer. */
export const esMiembro = (id: unknown): id is string =>
  typeof id === "string" && useStore.getState().members.some((m) => m.id === id);
