/**
 * Dependencias entre filas y camino crítico (informe #27).
 *
 * Qué resuelve
 * ------------
 * Una cronología sin dependencias es una lista de fechas puestas una debajo de
 * otra: no dice qué se puede empezar y qué está esperando. La propiedad
 * `depende_de` guarda los ids de las filas que tienen que terminar antes, y con
 * eso se pueden hacer las dos cosas que hacen útil una cronología:
 *
 *  - **flechas** de una barra a la siguiente, marcando en rojo las que se pisan;
 *  - **camino crítico**: la cadena más larga de trabajo encadenado. Si algo se
 *    atrasa, lo que está en esa cadena atrasa el final del proyecto; el resto
 *    tiene holgura.
 *
 * Cómo se guarda
 * --------------
 * La celda es texto con ids separados por coma, igual que `relacion`,
 * `multiselect` y `archivos`: `CellValue` no admite arreglos y no se toca por una
 * función nueva.
 *
 * El cálculo es un CPM clásico (earliest/latest start) sobre días, no sobre horas:
 * la app agenda por días y una tarea de un día dura un día, no cero.
 */

import type { CellValue, DbRow, Property } from "./types";

/** Ids guardados en una celda de dependencias. */
export function idsDeDependencias(valor: CellValue): string[] {
  if (valor === null || valor === undefined || valor === true || valor === false) return [];
  return String(valor)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Valores de la propiedad `depende_de` de la base, si hay más de una gana la primera. */
export function propDependencias(props: Property[]): Property | undefined {
  return props.find((p) => p.type === "depende_de");
}

/** A quién espera una fila, según la base. */
export function dependenciasDe(row: DbRow, prop?: Property): string[] {
  if (!prop) return [];
  return idsDeDependencias(row.cells[prop.id]).filter((id) => id !== row.id);
}

/**
 * ¿Agregar `candidato` como dependencia de `filaId` cerraría un círculo?
 *
 * Se recorre hacia atrás desde el candidato buscando la fila: si aparece, el
 * candidato ya depende (directa o indirectamente) de ella. Se corta con un tope
 * de visitas por si un respaldo trae un círculo hecho a mano: la app nunca debe
 * colgarse por datos, sólo rechazar el alta.
 */
export function creariaCiclo(rows: DbRow[], prop: Property | undefined, filaId: string, candidato: string): boolean {
  if (!prop) return false;
  if (filaId === candidato) return true;
  const porId = new Map(rows.map((r) => [r.id, r]));
  const visto = new Set<string>();
  const pila = [candidato];
  let tope = rows.length * 4 + 16;
  while (pila.length && tope-- > 0) {
    const actual = pila.pop() as string;
    if (actual === filaId) return true;
    if (visto.has(actual)) continue;
    visto.add(actual);
    const fila = porId.get(actual);
    if (!fila) continue;
    for (const previa of dependenciasDe(fila, prop)) pila.push(previa);
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/*  Camino crítico                                                            */
/* -------------------------------------------------------------------------- */

export interface TareaCritica {
  id: string;
  /** primer día que puede empezar (día 0 = el inicio del proyecto) */
  inicioTemprano: number;
  finTemprano: number;
  /** último día en que puede empezar sin correr el final */
  inicioTardio: number;
  finTardio: number;
  /** días que puede atrasarse sin mover el final */
  holgura: number;
  duracion: number;
  critica: boolean;
}

export interface Criticidad {
  porFila: Map<string, TareaCritica>;
  /** días de trabajo de la cadena más larga */
  dias: number;
  /** días de calendario del proyecto, del primer inicio al último fin */
  span: number;
  /** ids del camino, en orden */
  camino: string[];
  /** true si hubo que cortar círculos o falta alguna fecha */
  incompleto: boolean;
}

/**
 * Días de una tarea: del inicio al final inclusive.
 *
 * Una barra de un solo día dura 1. Sin fecha de fin, dura 1: una tarea sin
 * duración declarada es «ese día», no «cero», porque si no el camino crítico
 * marcaría como instantáneo lo que sí ocupa la agenda.
 */
export function diasDeTarea(inicio: Date, fin: Date): number {
  const ms = fin.getTime() - inicio.getTime();
  if (!Number.isFinite(ms) || ms < 0) return 1;
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/**
 * Camino crítico de un conjunto de tareas con fechas.
 *
 * `tareas` ya viene con días (enteros, normalizados al lunes del proyecto por
 * quien llama). Las dependencias que apuntan a filas sin fecha se ignoran: no se
 * puede calcular una holgura contra algo que no está en el calendario, y avisar
 * de eso es más útil que inventarle una fecha.
 */
export function caminoCritico(
  tareas: { id: string; inicio: number; duracion: number }[],
  deps: Map<string, string[]>,
): Criticidad {
  const porId = new Map(tareas.map((t) => [t.id, t]));
  const porFila = new Map<string, TareaCritica>();
  let incompleto = false;

  // Orden topológico: una tarea entra cuando todas sus dependencias entraron.
  const orden: string[] = [];
  const estado = new Map<string, "nuevo" | "en curso" | "listo">();
  const visitar = (id: string, pila: Set<string>) => {
    if (estado.get(id) === "listo") return;
    if (pila.has(id)) {
      // círculo: se corta y se sigue, para no colgar la vista
      incompleto = true;
      return;
    }
    const t = porId.get(id);
    if (!t) return;
    pila.add(id);
    estado.set(id, "en curso");
    for (const dep of deps.get(id) ?? []) {
      if (!porId.has(dep)) {
        incompleto = true;
        continue;
      }
      visitar(dep, pila);
    }
    pila.delete(id);
    estado.set(id, "listo");
    orden.push(id);
  };
  for (const t of tareas) visitar(t.id, new Set());

  // Ida: el inicio más temprano es el fin más temprano de sus dependencias.
  for (const id of orden) {
    const t = porId.get(id) as { id: string; inicio: number; duracion: number };
    let es = t.inicio;
    for (const dep of deps.get(id) ?? []) {
      const antes = porFila.get(dep);
      if (antes) es = Math.max(es, antes.finTemprano);
    }
    porFila.set(id, {
      id,
      inicioTemprano: es,
      finTemprano: es + t.duracion,
      inicioTardio: 0,
      finTardio: 0,
      holgura: 0,
      duracion: t.duracion,
      critica: false,
    });
  }

  const fin = Math.max(0, ...[...porFila.values()].map((t) => t.finTemprano));

  // Vuelta: el fin más tardío es el inicio más tardío de sus sucesoras.
  const sucesoras = new Map<string, string[]>();
  for (const [id, lista] of deps) {
    for (const dep of lista) {
      if (!porId.has(dep)) continue;
      sucesoras.set(dep, [...(sucesoras.get(dep) ?? []), id]);
    }
  }
  for (const id of [...orden].reverse()) {
    const t = porFila.get(id);
    if (!t) continue;
    let lf = fin;
    for (const suc of sucesoras.get(id) ?? []) {
      const despues = porFila.get(suc);
      if (despues) lf = Math.min(lf, despues.inicioTardio);
    }
    t.finTardio = lf;
    t.inicioTardio = lf - t.duracion;
    t.holgura = t.inicioTardio - t.inicioTemprano;
    t.critica = t.holgura === 0;
  }

  /**
   * El camino es la **cadena más larga por trabajo encadenado**, no el conjunto de
   * filas sin holgura.
   *
   * Por qué no la holgura: las fechas las pone el usuario, así que una tarea suelta
   * que termina después que la cadena —una difusión que cae el viernes siguiente—
   * deja a la cadena entera con un día de holgura «contra el final del proyecto» y
   * el camino crítico quedaría reducido a esa tarea suelta. Eso es correcto como
   * CPM de libro y no es lo que alguien quiere ver: lo útil es **qué cadena de
   * trabajo manda**, y cuánto suma de trabajo real. La holgura sigue calculada por
   * fila (el globo de cada barra la muestra), pero el camino sale de la cadena.
   */
  const cadena = new Map<string, number>();
  for (const id of orden) {
    const t = porFila.get(id);
    if (!t) continue;
    let mejor = 0;
    for (const dep of deps.get(id) ?? []) mejor = Math.max(mejor, cadena.get(dep) ?? 0);
    cadena.set(id, mejor + t.duracion);
  }
  const camino: string[] = [];
  const punta = [...cadena.entries()].sort((a, b) => b[1] - a[1])[0];
  if (punta) {
    const visto = new Set<string>();
    let actual: string | undefined = punta[0];
    while (actual && !visto.has(actual)) {
      visto.add(actual);
      camino.unshift(actual);
      /**
       * Sólo se sigue a una predecesora con **menos** trabajo acumulado: si un
       * respaldo trae un círculo, la vuelta termina acá en vez de armar una
       * «cadena» que se muerde la cola.
       */
      const miCadena = cadena.get(actual) ?? 0;
      const previas: string[] = (deps.get(actual) ?? []).filter((p) => (cadena.get(p) ?? 0) < miCadena);
      actual = previas.sort((a, b) => (cadena.get(b) ?? 0) - (cadena.get(a) ?? 0))[0];
    }
  }
  const enCamino = new Set(camino);
  for (const t of porFila.values()) t.critica = enCamino.has(t.id);

  return {
    porFila,
    /** días de trabajo de la cadena (lo que dura el camino crítico) */
    dias: camino.reduce((n, id) => n + (porFila.get(id)?.duracion ?? 0), 0),
    /** días de calendario del proyecto, del primer inicio al último fin */
    span: fin,
    camino,
    incompleto,
  };
}
