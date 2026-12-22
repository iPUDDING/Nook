"use client";

/**
 * Índice de la página.
 *
 * Lo que piden los usuarios de las apps del rubro, textual: «I often find it
 * difficult to navigate long pages. Would you consider adding a section
 * navigation feature (like a collapsible table of contents or jump links)?»
 * (r/Notion). El índice nativo de la app de referencia además **no ve los
 * encabezados que están dentro de toggles**, y la extensión más popular del
 * ecosistema (Notion Boost) existe en buena parte por su «sticky page outline».
 *
 * Acá sale gratis: los encabezados ya son bloques (`h1`/`h2`/`h3`) con id, y
 * `visibleBlocks` ya sabe qué está a la vista (los hijos de un toggle cerrado no
 * cuentan como sección, igual que en el índice nativo, pero sí cuando se abre).
 * No toca el modelo de datos: es una vista del documento.
 */

import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import type { Page } from "@/lib/types";
import { htmlToText } from "@/lib/speech";
import { visibleBlocks } from "@/lib/utils";

interface Seccion {
  id: string;
  nivel: 1 | 2 | 3;
  texto: string;
}

const NIVELES: Record<string, 1 | 2 | 3> = { h1: 1, h2: 2, h3: 3 };

export default function Outline({
  open,
  onClose,
  page,
}: {
  open: boolean;
  onClose: () => void;
  page: Page | null;
}) {
  const [activa, setActiva] = useState<string | null>(null);

  const secciones = useMemo<Seccion[]>(() => {
    if (!page) return [];
    return visibleBlocks(page.blocks)
      .map((b) => {
        const nivel = NIVELES[b.type];
        if (!nivel) return null;
        const texto = htmlToText(b.html).trim();
        return texto ? { id: b.id, nivel, texto } : null;
      })
      .filter((s): s is Seccion => s !== null);
  }, [page]);

  /** la sección donde está parado el lector: el último encabezado que pasó el borde */
  useEffect(() => {
    if (!open) return;
    const contenedor = document.getElementById("page-scroll");
    if (!contenedor) return;

    const calcular = () => {
      const borde = contenedor.getBoundingClientRect().top + 90;
      let actual: string | null = secciones[0]?.id ?? null;
      for (const s of secciones) {
        const el = contenedor.querySelector(`[data-block-id="${s.id}"]`);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= borde) actual = s.id;
        else break;
      }
      setActiva(actual);
    };

    calcular();
    contenedor.addEventListener("scroll", calcular, { passive: true });
    return () => contenedor.removeEventListener("scroll", calcular);
  }, [open, secciones]);

  if (!open) return null;

  const irA = (id: string) => {
    const contenedor = document.getElementById("page-scroll");
    const el = contenedor?.querySelector(`[data-block-id="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
    setActiva(id);
  };

  return (
    <aside
      data-indice
      aria-label="Índice de la página"
      className="fixed right-4 top-[58px] z-40 flex max-h-[70vh] w-[248px] flex-col overflow-hidden rounded-[8px] border border-line bg-surface-pop shadow-menu"
    >
      <div className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5">
        <Icon name="list" size={13} className="text-fg-tenue" />
        <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Índice</span>
        <span data-indice-cuenta className="ml-auto text-[11px] tabular-nums text-fg-tenue">
          {secciones.length}
        </span>
        <button type="button" aria-label="Cerrar índice" onClick={onClose} className="icon-btn h-[22px] w-[22px]">
          <Icon name="x" size={13} />
        </button>
      </div>

      {secciones.length === 0 ? (
        <p data-indice-vacio className="px-3 py-4 text-[12px] leading-snug text-fg-tenue">
          Esta página no tiene encabezados. Los títulos (H1, H2 y H3) arman el índice solos.
        </p>
      ) : (
        <nav className="flex min-h-0 flex-col overflow-y-auto p-1">
          {secciones.map((s) => {
            const esActiva = s.id === activa;
            return (
              <button
                key={s.id}
                type="button"
                data-indice-item={s.id}
                data-indice-nivel={s.nivel}
                data-indice-activo={esActiva ? "" : undefined}
                onClick={() => irA(s.id)}
                title={s.texto}
                className={
                  "truncate rounded-[4px] py-[5px] pr-1.5 text-left text-[12.5px] transition-colors " +
                  (esActiva ? "bg-accent/10 font-medium text-accent " : "text-fg-tenue hover:bg-surface-hover hover:text-fg ") +
                  (s.nivel === 1 ? "pl-2" : s.nivel === 2 ? "pl-5" : "pl-8")
                }
              >
                {s.texto}
              </button>
            );
          })}
        </nav>
      )}
    </aside>
  );
}
