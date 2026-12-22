/**
 * Bandeja de entrada (informe #42).
 *
 * Lo que hay que mirar, junto y ordenado: comentarios sin resolver, tareas
 * atrasadas de las bases y páginas cuya verificación venció. No es una lista de
 * notificaciones del sistema —no hay servidor ni multiusuario— sino el estado del
 * workspace que hoy está repartido en tres lugares distintos.
 *
 * Reglas
 * ------
 *  - Un aviso no se «lee» ni se descarta: desaparece cuando se resuelve el hecho
 *    que lo generó (el hilo se resuelve, la tarea se hace, la página se
 *    reverifica). Una bandeja que se puede vaciar sin arreglar nada es un
 *    mentiroso más.
 *  - El orden es por urgencia real: lo atrasado primero, y dentro de cada grupo
 *    lo más viejo arriba, que es lo que lleva más tiempo esperando.
 *  - Los comentarios resueltos y las tareas hechas no aparecen.
 */

import { tareasDe, diasEntre, hoyISO } from "./misTareas";
import type { Page } from "./types";
import { tituloDeFila } from "./relaciones";

export type TipoAviso = "comentario" | "tarea" | "verificacion" | "aviso" | "recordatorio";

export interface Aviso {
  id: string;
  tipo: TipoAviso;
  pageId: string;
  pageTitle: string;
  /** qué pasó, en una línea */
  texto: string;
  /** cuándo se originó (ms) para ordenar dentro del grupo */
  cuando: number;
  /** días de atraso cuando aplica; 0 si no hay fecha */
  dias: number;
  /** id del aviso guardado, para poder descartarlo desde la bandeja */
  avisoId?: string;
}

export interface Bandeja {
  avisos: Aviso[];
  porTipo: Record<TipoAviso, number>;
  total: number;
}

/**
 * Junta los avisos del workspace.
 *
 * `personaId` sólo filtra las tareas: los comentarios y las verificaciones son de
 * la página, no de una persona, y en una app de un solo usuario esconderlos sería
 * esconder el trabajo.
 */
export function bandejaDe(pages: Record<string, Page>, personaId: string): Bandeja {
  const avisos: Aviso[] = [];
  const hoy = hoyISO();

  for (const page of Object.values(pages)) {
    if (page.trashed) continue;
    const titulo = page.title || "Sin título";

    // 1. comentarios sin resolver: el más viejo del hilo marca la antigüedad
    for (const c of page.comentarios ?? []) {
      if (c.resuelto) continue;
      const ancla = c.fragmento ? ` en «${c.fragmento}»` : "";
      avisos.push({
        id: `c:${page.id}:${c.id}`,
        tipo: "comentario",
        pageId: page.id,
        pageTitle: titulo,
        texto: `${c.respuestas.length > 0 ? `${c.respuestas.length} respuesta(s) · ` : ""}${c.texto.slice(0, 120)}${ancla}`,
        cuando: c.fecha,
        dias: 0,
      });
    }

    /**
     * 1 bis. Avisos guardados en la base (informes #18 y #46).
     *
     * No son «notificaciones»: los escribe un botón o un recordatorio y viven en el
     * documento hasta que alguien los mira. Los vistos dejan de aparecer.
     */
    for (const a of page.database?.avisos ?? []) {
      if (a.visto) continue;
      avisos.push({
        id: `a:${page.id}:${a.id}`,
        tipo: "aviso",
        pageId: page.id,
        pageTitle: titulo,
        texto: a.texto,
        cuando: a.cuando,
        dias: 0,
        avisoId: a.id,
      });
    }

    /**
     * 1 ter. Recordatorios de fecha (informe #46).
     *
     * Una columna de fecha con `recordatorio` avisa con esa antelación. Se calcula al
     * leer, como la fórmula y el rollup: guardar «faltan 5 días» deja de ser cierto
     * mañana. Deja de aparecer cuando la fecha ya pasó hace más de una semana —un
     * aviso de algo de hace dos meses ya no es un recordatorio, es ruido.
     */
    for (const prop of page.database?.properties ?? []) {
      if (prop.type !== "date" || prop.recordatorio === undefined) continue;
      for (const row of page.database?.rows ?? []) {
        const fecha = String(row.cells[prop.id] ?? "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) continue;
        const dias = diasEntre(hoy, fecha);
        if (dias === null) continue;
        if (dias > prop.recordatorio || dias < -7) continue;
        const tituloFila = tituloDeFila(page, row);
        avisos.push({
          id: `r:${page.id}:${prop.id}:${row.id}`,
          tipo: "recordatorio",
          pageId: page.id,
          pageTitle: titulo,
          texto:
            dias === 0
              ? `${prop.name}: «${tituloFila || "sin título"}» vence hoy`
              : `${prop.name}: «${tituloFila || "sin título"}» vence en ${dias} día${dias === 1 ? "" : "s"}`,
          cuando: new Date(`${fecha}T00:00:00`).getTime(),
          dias: Math.max(0, -dias),
        });
      }
    }

    // 2. verificación vencida
    const vence = page.verificado?.vence;
    if (vence && vence < hoy) {
      avisos.push({
        id: `v:${page.id}`,
        tipo: "verificacion",
        pageId: page.id,
        pageTitle: titulo,
        texto: `La verificación venció el ${vence}: hay que revisar la página`,
        cuando: new Date(`${vence}T00:00:00`).getTime(),
        dias: Math.abs(diasEntre(vence, hoy) ?? 0),
      });
    }
  }

  // 3. tareas atrasadas de las bases
  for (const t of tareasDe(pages, personaId)) {
    if (t.dias === null || t.dias >= 0) continue;
    avisos.push({
      id: `t:${t.pageId}:${t.rowId}`,
      tipo: "tarea",
      pageId: t.pageId,
      pageTitle: t.pageTitle,
      texto: t.titulo,
      cuando: new Date(`${t.fecha}T00:00:00`).getTime(),
      dias: -t.dias,
    });
  }

  // lo más atrasado primero; a igual atraso, lo más viejo
  avisos.sort((a, b) => b.dias - a.dias || a.cuando - b.cuando);

  const porTipo: Record<TipoAviso, number> = {
    comentario: 0,
    tarea: 0,
    verificacion: 0,
    aviso: 0,
    recordatorio: 0,
  };
  for (const a of avisos) porTipo[a.tipo]++;

  return { avisos, porTipo, total: avisos.length };
}

/** Etiqueta corta del tipo, para la lista. */
export const ETIQUETA_TIPO: Record<TipoAviso, string> = {
  aviso: "Aviso",
  comentario: "Comentario",
  tarea: "Tarea atrasada",
  verificacion: "Verificación vencida",
  recordatorio: "Recordatorio",
};
