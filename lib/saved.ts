/**
 * Estado del guardado en disco.
 *
 * Por qué existe
 * --------------
 * `localStorage` tiene una cuota chica (5 MB por origen, compartida con las
 * copias y el historial). Cuando se llena, `setItem` lanza y el guardado
 * diferido se lo tragaba en silencio: el usuario seguía escribiendo con la
 * certeza de que estaba guardando, cerraba la pestaña y perdía el trabajo. Es la
 * única forma de perder datos que quedaba en la app, y era invisible.
 *
 * El guardado no se puede resolver dentro de un componente —vive en el
 * middleware de `persist`—, así que este módulo es el canal entre los dos: el
 * almacén avisa acá y la interfaz se suscribe con `useSyncExternalStore`.
 *
 * Lo importante del comportamiento: cuando falla, el valor pendiente **no se
 * descarta**. Se queda en la cola y se reintenta en la próxima escritura o
 * cuando el usuario toca «Reintentar», así que liberar espacio alcanza para
 * recuperar lo último que se escribió sin volver a teclearlo.
 */

import { limpiarCopias } from "./backups";
import { saveVersions } from "./versions";

export interface EstadoGuardado {
  /** true = la última escritura fue rechazada (cuota llena, modo privado) */
  fallido: boolean;
  /** intentos seguidos que fallaron */
  intentos: number;
}

let actual: EstadoGuardado = { fallido: false, intentos: 0 };
const oyentes = new Set<() => void>();

export const estadoGuardado = (): EstadoGuardado => actual;

export function suscribirGuardado(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function publicar(nuevo: EstadoGuardado) {
  if (nuevo.fallido === actual.fallido && nuevo.intentos === actual.intentos) return;
  actual = nuevo;
  for (const oyente of oyentes) oyente();
}

/** lo llama el almacén diferido: cada escritura dice si entró o no */
export function avisarGuardado(ok: boolean) {
  publicar(ok ? { fallido: false, intentos: 0 } : { fallido: true, intentos: actual.intentos + 1 });
}

/**
 * Libera espacio de lo prescindible: copias automáticas e historial de versiones.
 *
 * Las notas viven en otra clave: si hay que elegir, se pierde el historial, no el
 * documento. El que llama debe reintentar el guardado después (ver `AppShell`).
 */
export function liberarEspacio(): { copias: boolean } {
  limpiarCopias();
  saveVersions({});
  return { copias: true };
}
