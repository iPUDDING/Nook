/**
 * Equipos y permisos de una página (informes #38 y #47).
 *
 * Qué se puede y qué no, sin servidor
 * -----------------------------------
 * Nook es local y sin cuentas: no hay a quién pedirle permiso ni dónde guardar
 * «quién entró». Lo que sí se puede —y es lo que hace este módulo— es que **el
 * modelo** diga quién tiene acceso a una página y con qué nivel, y que la app lo
 * aplique **contra el miembro activo** (`yoId`, el «Quién sos» de Configuración).
 *
 * Eso permite lo que en un equipo chico se usa de verdad: mirar el workspace como
 * lo vería otra persona, dejar una página en sólo lectura, o esconder lo privado
 * de un equipo del que no se forma parte. Lo que **no** hace —y se dice en la
 * interfaz, no se disimula— es proteger nada de alguien que tenga el archivo: el
 * respaldo JSON y el `localStorage` están en su equipo.
 *
 * Jerarquía de los niveles
 * ------------------------
 * `total` > `editar` > `comentar` > `ver`. La página hereda el nivel del equipo
 * (o `total` si es privada) y sólo guarda uno propio cuando alguien lo cambia.
 */

import { NIVEL_ACCESO_LABEL, type NivelAcceso, type Page, type Team } from "./types";

export { NIVEL_ACCESO_LABEL };

const RANGO: Record<NivelAcceso, number> = { ver: 1, comentar: 2, editar: 3, total: 4 };

/** `true` si `a` da al menos lo mismo que `b`. */
export const alcanza = (a: NivelAcceso, b: NivelAcceso): boolean => RANGO[a] >= RANGO[b];

/** El equipo de la página, si tiene uno y sigue existiendo. */
export function equipoDe(page: Page, teams: Team[]): Team | undefined {
  if (!page.teamId) return undefined;
  return teams.find((t) => t.id === page.teamId);
}

/**
 * Miembros con acceso a la página.
 *
 * - Si la página fija `acceso.miembros`, son esos (y nadie más).
 * - Si no, los del equipo. Una página privada es de quien la creó… que en este
 *   modelo es «nadie en particular»: no se guarda autor, así que una privada la ve
 *   todo el workspace. Se declara en la interfaz en vez de fingir lo contrario.
 */
export function miembrosConAcceso(page: Page, teams: Team[]): string[] | null {
  if (page.acceso?.miembros?.length) return page.acceso.miembros;
  const equipo = equipoDe(page, teams);
  if (equipo) return equipo.members;
  return null; // null = todo el workspace
}

/** Nivel efectivo: el de la página si lo fijó, si no el del equipo, si no total. */
export function nivelDe(page: Page, teams: Team[]): NivelAcceso {
  if (page.acceso) return page.acceso.nivel;
  const equipo = equipoDe(page, teams);
  return equipo?.acceso ?? "total";
}

/** ¿Este miembro puede ver la página? */
export function puedeVer(page: Page, teams: Team[], yoId?: string): boolean {
  if (page.space === "private") return true;
  const miembros = miembrosConAcceso(page, teams);
  if (!miembros) return true;
  if (!yoId) return true;
  return miembros.includes(yoId);
}

/**
 * ¿Puede editarla? Mirar no es editar: `comentar` y `ver` dejan la página abierta
 * pero en sólo lectura, igual que en la app de referencia.
 */
export function puedeEditar(page: Page, teams: Team[], yoId?: string): boolean {
  if (!puedeVer(page, teams, yoId)) return false;
  return alcanza(nivelDe(page, teams), "editar");
}

/**
 * `true` si la página se abre pero no se puede escribir.
 *
 * Junta las dos razones que ya existían por separado: el **bloqueo** de la página
 * (informe #28 de bloqueo) y el **nivel de acceso**. La interfaz muestra una
 * franja distinta según cuál sea, porque el arreglo es distinto: desbloquear o
 * pedir acceso.
 */
export function soloLectura(page: Page, teams: Team[], yoId?: string): boolean {
  return !!page.locked || !puedeEditar(page, teams, yoId);
}

/** `true` si la página está abierta sólo por permisos, no por bloqueo. */
export function soloLecturaPorAcceso(page: Page, teams: Team[], yoId?: string): boolean {
  return !page.locked && !puedeEditar(page, teams, yoId);
}

/** Las páginas que este miembro puede ver, en el orden en que estaban. */
export function visiblesPara(pages: Record<string, Page>, teams: Team[], yoId?: string): Page[] {
  return Object.values(pages).filter((p) => puedeVer(p, teams, yoId));
}
