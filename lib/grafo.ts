/**
 * Grafo del workspace (informe #41).
 *
 * Nodos = páginas; aristas = enlaces internos de una página a otra. El índice se
 * **deriva** de los enlaces del HTML en cada consulta (`idsEnlazados`), igual que
 * los backlinks: un índice persistido se desincroniza con la primera edición y
 * termina mostrando un mapa que no es el documento.
 *
 * Decisiones
 * ----------
 *  - Un enlace repetido cuenta una vez: al mapa le importa *que* están
 *    conectadas, no cuántas veces.
 *  - Un enlace a sí misma no es arista; sí cuenta como enlace saliente (la página
 *    se referencia) pero no dibuja un bucle.
 *  - Los enlaces a páginas en la papelera o inexistentes se descartan: el grafo
 *    muestra el workspace vivo.
 *  - Las páginas aisladas se pueden ocultar; por defecto se muestran, porque un
 *    mapa que esconde lo desconectado esconde justamente lo que hay que conectar.
 */

import { idsEnlazados } from "./backlinks";
import type { Page } from "./types";

export interface NodoGrafo {
  id: string;
  titulo: string;
  /** enlaces que salen de la página */
  salida: number;
  /** enlaces que llegan desde otras páginas */
  entrada: number;
  /** sin enlaces de ningún lado */
  aislado: boolean;
}

export interface AristaGrafo {
  desde: string;
  hacia: string;
}

export interface Grafo {
  nodos: NodoGrafo[];
  aristas: AristaGrafo[];
  /** la más enlazada: sirve para arrancar el mapa desde algún lado */
  masEnlazada: NodoGrafo | null;
  aisladas: NodoGrafo[];
}

/**
 * A qué páginas enlaza `page`.
 *
 * Se miran los bloques —incluidos los de un toggle cerrado— y las celdas de las
 * tablas, igual que los backlinks: si un enlace cuenta como «me enlazan», tiene
 * que contar como arista. Una regla distinta en cada lado da un mapa mentiroso.
 */
function destinosDe(page: Page): string[] {
  const ids: string[] = [];
  for (const block of page.blocks ?? []) {
    ids.push(...idsEnlazados(block.html));
    const celdas = [...(block.table?.header ?? []), ...(block.table?.rows ?? []).flat()];
    for (const celda of celdas) ids.push(...idsEnlazados(String(celda ?? "")));
  }
  return ids;
}

/**
 * Construye el grafo de las páginas vivas.
 *
 * `incluirAisladas` sólo afecta al listado de nodos, no a las aristas: una página
 * oculta como nodo no puede aparecer como extremo de una flecha.
 */
export function grafoDe(pages: Record<string, Page>, incluirAisladas = true): Grafo {
  const vivas = Object.values(pages).filter((p) => !p.trashed);
  const porId = new Map(vivas.map((p) => [p.id, p]));

  const salida = new Map<string, Set<string>>(vivas.map((p) => [p.id, new Set<string>()]));
  const entrada = new Map<string, Set<string>>(vivas.map((p) => [p.id, new Set<string>()]));

  for (const page of vivas) {
    for (const destino of destinosDe(page)) {
      if (!porId.has(destino)) continue; // página borrada o id inventado
      if (destino !== page.id) {
        salida.get(page.id)!.add(destino);
        entrada.get(destino)!.add(page.id);
      }
    }
  }

  const todos: NodoGrafo[] = vivas.map((p) => ({
    id: p.id,
    titulo: p.title || "Sin título",
    salida: salida.get(p.id)!.size,
    entrada: entrada.get(p.id)!.size,
    aislado: salida.get(p.id)!.size === 0 && entrada.get(p.id)!.size === 0,
  }));

  // los enlaces se recogen de `entrada` porque ya están deduplicados y sin bucles
  const aristas: AristaGrafo[] = [];
  for (const [hacia, desde] of entrada) {
    for (const d of desde) aristas.push({ desde: d, hacia });
  }

  const aisladas = todos.filter((n) => n.aislado);
  const nodos = todos
    .filter((n) => incluirAisladas || !n.aislado)
    // más conectadas primero: el orden también es el del dibujo
    .sort((a, b) => b.entrada + b.salida - (a.entrada + a.salida) || a.titulo.localeCompare(b.titulo, "es"));

  const masEnlazada =
    [...todos].sort((a, b) => b.entrada + b.salida - (a.entrada + a.salida))[0] ?? null;

  return {
    nodos,
    aristas: aristas.filter((a) => nodos.some((n) => n.id === a.desde) && nodos.some((n) => n.id === a.hacia)),
    masEnlazada: masEnlazada && masEnlazada.entrada + masEnlazada.salida > 0 ? masEnlazada : null,
    aisladas,
  };
}

export interface Posicion {
  x: number;
  y: number;
  r: number;
}

/**
 * Posiciones deterministas, por anillos.
 *
 * Sin simulación de fuerzas: el mapa tiene que verse **igual** cada vez que se
 * abre, si no, comparar dos capturas del mismo workspace no dice nada. La más
 * enlazada va al centro y el resto se reparte en anillos de 6, 12, 18…
 */
export function posiciones(nodos: NodoGrafo[], ancho = 720, alto = 520): Record<string, Posicion> {
  const out: Record<string, Posicion> = {};
  if (nodos.length === 0) return out;
  const cx = ancho / 2;
  const cy = alto / 2;
  const radioMax = Math.min(ancho, alto) / 2 - 46;

  const [centro, ...resto] = nodos;
  out[centro.id] = { x: cx, y: cy, r: nodoRadio(centro) };

  let i = 0;
  let anillo = 1;
  let porAnillo = 6;
  while (i < resto.length) {
    // anillos 1, 2, 3… a 1/2, 2/3, 3/4 del radio: se separan lo suficiente para
    // que las etiquetas no se pisen y no queda medio mapa vacío
    const r = radioMax * (anillo / (anillo + 1));
    for (let k = 0; k < porAnillo && i < resto.length; k++, i++) {
      // -π/2 para que el primer anillo arranque arriba
      const ang = (2 * Math.PI * k) / porAnillo - Math.PI / 2 + (anillo % 2 ? 0 : Math.PI / porAnillo);
      const n = resto[i];
      out[n.id] = { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang), r: nodoRadio(n) };
    }
    anillo++;
    porAnillo = 6 * anillo;
  }
  return out;
}

/** El nodo crece con sus enlaces, pero acotado: un nodo gigante tapa al resto. */
export const nodoRadio = (n: NodoGrafo): number =>
  n.entrada + n.salida === 0 ? 7 : Math.min(19, 8 + Math.sqrt(n.entrada + n.salida) * 3);
