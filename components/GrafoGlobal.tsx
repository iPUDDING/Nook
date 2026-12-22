"use client";

/**
 * Mapa de enlaces del workspace (informe #41).
 *
 * No es una vista de una base: es el mapa de **todo** el espacio, con las páginas
 * como nodos y los enlaces internos como flechas. Sirve para dos preguntas que en
 * la lista de páginas no se contestan: qué está conectado con qué, y qué quedó
 * suelto.
 *
 * El dibujo es determinista (anillos, sin simulación de fuerzas) para que dos
 * capturas del mismo workspace sean comparables.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { grafoDe, posiciones } from "@/lib/grafo";
import { cx } from "@/lib/utils";
import type { NodoGrafo } from "@/lib/grafo";

const ANCHO = 720;
const ALTO = 500;

export default function GrafoGlobal() {
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const selectPage = useStore((s) => s.selectPage);

  const [verAisladas, setVerAisladas] = useState(true);
  const [consulta, setConsulta] = useState("");
  const [encima, setEncima] = useState<string | null>(null);

  const grafo = useMemo(() => grafoDe(pages, verAisladas), [pages, verAisladas]);
  const pos = useMemo(() => posiciones(grafo.nodos, ANCHO, ALTO), [grafo.nodos]);

  const q = consulta.trim().toLowerCase();
  const coincide = (n: NodoGrafo) => !q || n.titulo.toLowerCase().includes(q);

  /** vecinos del nodo que está bajo el mouse, para atenuar el resto */
  const vecinos = useMemo(() => {
    if (!encima) return null;
    const set = new Set<string>([encima]);
    for (const a of grafo.aristas) {
      if (a.desde === encima) set.add(a.hacia);
      if (a.hacia === encima) set.add(a.desde);
    }
    return set;
  }, [encima, grafo.aristas]);

  const abrir = (id: string) => {
    selectPage(id);
    setUI({ grafoOpen: false });
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/25" onClick={() => setUI({ grafoOpen: false })} />
      <div
        data-grafo
        role="dialog"
        aria-label="Mapa de enlaces"
        className="pop-in fixed left-1/2 top-1/2 z-[81] flex max-h-[92vh] w-[860px] max-w-[95vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line bg-surface shadow-menu"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name="graph" size={15} className="text-fg-tenue" />
          <h2 className="text-[14px] font-medium text-fg">Mapa de enlaces</h2>
          <span data-grafo-resumen className="text-[12px] text-fg-tenue">
            {grafo.nodos.length} páginas · {grafo.aristas.length} enlaces
            {grafo.aisladas.length > 0 && ` · ${grafo.aisladas.length} sueltas`}
          </span>
          <button
            type="button"
            data-grafo-cerrar
            aria-label="Cerrar"
            onClick={() => setUI({ grafoOpen: false })}
            className="ml-auto flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
          >
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="flex items-center gap-2 border-b border-line px-4 py-2">
          <div className="relative w-[220px]">
            <Icon name="search" size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg-tenue" />
            <input
              data-grafo-buscar
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder="Resaltar una página…"
              className="h-[26px] w-full rounded-[4px] border border-line bg-surface pl-7 pr-2 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
            />
          </div>
          <button
            type="button"
            data-grafo-aisladas
            aria-pressed={verAisladas}
            onClick={() => setVerAisladas((v) => !v)}
            className={cx(
              "h-[26px] rounded-[4px] border px-2 text-[12px]",
              verAisladas ? "border-line text-fg-tenue hover:bg-surface-hover" : "border-accent bg-accent/10 text-accent",
            )}
          >
            {verAisladas ? "Ocultar sueltas" : "Mostrar sueltas"}
          </button>
          {grafo.masEnlazada && (
            <span data-grafo-mas-enlazada className="ml-auto text-[11.5px] text-fg-tenue">
              Más enlazada: <b className="font-medium text-fg/70">{grafo.masEnlazada.titulo}</b>
            </span>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-2">
          {grafo.nodos.length === 0 ? (
            <p data-grafo-vacio className="py-16 text-center text-[13px] text-fg-tenue">
              No hay páginas enlazadas: escribí <code className="rounded bg-fg/[0.06] px-1">[[</code> en una página
              para crear un enlace.
            </p>
          ) : (
            <svg data-grafo-svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="h-auto w-full" role="img" aria-label="Mapa de enlaces entre páginas">
              <defs>
                <marker id="punta-grafo" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" fill="currentColor" opacity="0.45" />
                </marker>
              </defs>

              {grafo.aristas.map((a) => {
                const p1 = pos[a.desde];
                const p2 = pos[a.hacia];
                if (!p1 || !p2) return null;
                const activa = !vecinos || (vecinos.has(a.desde) && vecinos.has(a.hacia));
                // se recorta el extremo para que la flecha no entre en el círculo
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const largo = Math.hypot(dx, dy) || 1;
                const x2 = p2.x - (dx / largo) * (p2.r + 4);
                const y2 = p2.y - (dy / largo) * (p2.r + 4);
                return (
                  <line
                    key={`${a.desde}>${a.hacia}`}
                    data-grafo-arista={`${a.desde}>${a.hacia}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={x2}
                    y2={y2}
                    stroke="currentColor"
                    strokeWidth={activa && vecinos ? 1.5 : 1}
                    opacity={activa ? 0.4 : 0.08}
                    markerEnd="url(#punta-grafo)"
                    className="text-fg"
                  />
                );
              })}

              {grafo.nodos.map((n) => {
                const p = pos[n.id];
                if (!p) return null;
                const resalta = coincide(n) && !!q;
                const atenuado = (vecinos && !vecinos.has(n.id)) || (q && !coincide(n));
                return (
                  <g
                    key={n.id}
                    data-grafo-nodo={n.id}
                    data-grafo-grado={n.entrada + n.salida}
                    onClick={() => abrir(n.id)}
                    onMouseEnter={() => setEncima(n.id)}
                    onMouseLeave={() => setEncima(null)}
                    className="cursor-pointer"
                    opacity={atenuado ? 0.25 : 1}
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={p.r}
                      fill={resalta ? "var(--accent, #2383e2)" : n.aislado ? "transparent" : "currentColor"}
                      stroke={n.aislado ? "currentColor" : resalta ? "var(--accent, #2383e2)" : "none"}
                      strokeWidth={1.4}
                      strokeDasharray={n.aislado ? "3 2" : undefined}
                      className={cx("text-fg", resalta && "text-accent")}
                    />
                    {/* todo nodo lleva etiqueta: un punto sin nombre no dice nada; el
                        halo claro la mantiene legible aunque pase una flecha por atrás */}
                    <text
                      x={p.x}
                      y={p.y + p.r + 11}
                      textAnchor="middle"
                      className="pointer-events-none fill-current text-fg-tenue"
                      style={{ fontSize: 10.5, paintOrder: "stroke", stroke: "var(--surface, #fff)", strokeWidth: 3 }}
                    >
                      {n.titulo.length > 22 ? `${n.titulo.slice(0, 21)}…` : n.titulo}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        <footer className="border-t border-line px-4 py-1.5 text-[11px] text-fg-tenue">
          Los enlaces salen de <code className="rounded bg-fg/[0.06] px-1">[[</code> — y de las celdas de tabla. Los
          círculos punteados no están enlazados con nada.
        </footer>
      </div>
    </>
  );
}
