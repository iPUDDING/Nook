/**
 * Quién puede administrar el workspace (informe #50).
 *
 * En Notion esto lo decide el servidor: hay cuentas, sesiones y un registro de
 * quién entró. Acá no hay nada de eso, así que la regla se resuelve en el cliente
 * contra el **miembro activo** (`yoId`, «Quién sos») y su **rol**, que ya existía:
 * `owner` · `admin` · `editor` · `commenter` · `viewer`.
 *
 * Qué se gana con eso, aunque sea local: que la app no deje hacer algo que en un
 * equipo no corresponde —invitar, cambiar roles, sacar gente, restablecer el
 * workspace— desde una cuenta que no administra. Y que, cambiando «Quién sos», se
 * pueda comprobar cómo se ve la app desde cada rol.
 *
 * Qué **no** se gana: protección real. El `localStorage` y el respaldo están en el
 * equipo; esto ordena la interfaz, no custodia el archivo. La pantalla lo dice.
 */

import type { Member } from "./types";

/** Roles con permiso de administración. */
export const ROLES_ADMIN = ["owner", "admin"] as const;

export function rolDe(members: Member[], yoId?: string): Member["role"] | null {
  if (!yoId) return null;
  return members.find((m) => m.id === yoId)?.role ?? null;
}

/** `true` si el miembro activo puede invitar, cambiar roles o sacar gente. */
export function puedeAdministrar(members: Member[], yoId?: string): boolean {
  const rol = rolDe(members, yoId);
  if (!rol) return false;
  return (ROLES_ADMIN as readonly string[]).includes(rol);
}

/**
 * `true` si puede tocar el contenido y los datos del workspace (importar,
 * restablecer, borrar páginas). Comentarista y lector no pueden.
 */
export function puedeEditarWorkspace(members: Member[], yoId?: string): boolean {
  const rol = rolDe(members, yoId);
  if (!rol) return false;
  return rol !== "commenter" && rol !== "viewer";
}

/** Texto corto para explicar por qué algo está deshabilitado. */
export function motivoSinPermiso(members: Member[], yoId?: string): string {
  const rol = rolDe(members, yoId);
  if (!rol) return "No hay un miembro activo: elegí «Quién sos» en Configuración.";
  return `Tu rol es «${rol === "owner" ? "Propietario" : rol === "admin" ? "Administrador" : rol === "editor" ? "Puede editar" : rol === "commenter" ? "Puede comentar" : "Puede ver"}»: esto lo hace un propietario o un administrador.`;
}
