"use client";

/**
 * Panel «Mi tareas» (informe #40).
 *
 * La consulta vive en `lib/misTareas.ts`; acá sólo se agrupa y se dibuja. Lo que
 * hace útil al panel es el orden: primero lo atrasado, después hoy y mañana, y
 * cada fila lleva a su base — con el panel abierto no se trabaja, se navega.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { AUTOR_LOCAL, personById } from "@/lib/seed";
import { atrasadas, hoyISO, tareasDe, textoVencimiento } from "@/lib/misTareas";
import { PILL, cx } from "@/lib/utils";
import type { TareaMia } from "@/lib/misTareas";

export default function MisTareas() {
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const selectPage = useStore((s) => s.selectPage);
  const [verHechas, setVerHechas] = useState(false);
  const [filtro, setFiltro] = useState("");

  const tareas = useMemo(() => tareasDe(pages, AUTOR_LOCAL, verHechas), [pages, verHechas]);
  const visibles = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    if (!q) return tareas;
    return tareas.filter(
      (t) => t.titulo.toLowerCase().includes(q) || t.pageTitle.toLowerCase().includes(q),
    );
  }, [tareas, filtro]);

  const grupos: { titulo: string; clase: string; items: TareaMia[] }[] = [
    { titulo: "Atrasadas", clase: "text-[#eb5757]", items: visibles.filter((t) => t.dias !== null && t.dias < 0) },
    { titulo: "Hoy y mañana", clase: "text-fg", items: visibles.filter((t) => t.dias !== null && (t.dias === 0 || t.dias === 1)) },
    { titulo: "Más adelante", clase: "text-fg", items: visibles.filter((t) => t.dias !== null && t.dias > 1) },
    { titulo: "Sin fecha", clase: "text-fg-tenue", items: visibles.filter((t) => t.dias === null) },
  ].filter((g) => g.items.length > 0);

  const abrir = (t: TareaMia) => {
    selectPage(t.pageId);
    setUI({ misTareasOpen: false });
    // el panel se cierra al navegar: quedaría tapando la base que se acaba de abrir
    window.setTimeout(() => {
      document.querySelector(`[data-row-id="${t.rowId}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 280);
  };

  const vencidas = atrasadas(tareas).length;

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/20" onClick={() => setUI({ misTareasOpen: false })} />
      <div
        data-mis-tareas
        role="dialog"
        aria-label="Mis tareas"
        className="pop-in fixed left-1/2 top-[10vh] z-[81] flex max-h-[76vh] w-[620px] max-w-[94vw] -translate-x-1/2 flex-col overflow-hidden rounded-[8px] border border-line bg-surface shadow-menu"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name="target" size={15} className="text-fg-tenue" />
          <h2 className="text-[14px] font-medium text-fg">Mis tareas</h2>
          <span className="text-[12px] text-fg-tenue">
            {personById(AUTOR_LOCAL)?.name ?? "Vos"} · {hoyISO()}
          </span>
          <button
            type="button"
            data-mis-tareas-cerrar
            aria-label="Cerrar"
            onClick={() => setUI({ misTareasOpen: false })}
            className="ml-auto flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
          >
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="flex items-center gap-2 border-b border-line px-4 py-2">
          <div className="relative flex-1">
            <Icon name="search" size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg-tenue" />
            <input
              data-mis-tareas-buscar
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Filtrar tareas…"
              className="h-[26px] w-full rounded-[4px] border border-line bg-surface pl-7 pr-2 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
            />
          </div>
          <button
            type="button"
            data-mis-tareas-hechas
            aria-pressed={verHechas}
            onClick={() => setVerHechas((v) => !v)}
            className={cx(
              "h-[26px] rounded-[4px] border px-2 text-[12px]",
              verHechas ? "border-accent bg-accent/10 text-accent" : "border-line text-fg-tenue hover:bg-surface-hover",
            )}
          >
            Incluir hechas
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {grupos.length === 0 ? (
            <p data-mis-tareas-vacio className="py-10 text-center text-[13px] text-fg-tenue">
              {vencidas > 0 ? "No queda nada para hoy." : "No hay tareas asignadas a vos."}
            </p>
          ) : (
            grupos.map((g) => (
              <section key={g.titulo} data-mis-tareas-grupo={g.titulo} className="mb-4 last:mb-0">
                <h3 className={cx("mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide", g.clase === "text-fg" ? "text-fg-tenue" : g.clase)}>
                  {g.titulo} · {g.items.length}
                </h3>
                <ul className="space-y-1">
                  {g.items.map((t) => (
                    <li key={`${t.pageId}:${t.rowId}`}>
                      <button
                        type="button"
                        data-mis-tarea={t.rowId}
                        onClick={() => abrir(t)}
                        className="flex w-full items-center gap-2 rounded-[4px] border border-transparent px-2 py-1.5 text-left hover:border-line hover:bg-surface-hover"
                      >
                        <span
                          className={cx(
                            "h-[6px] w-[6px] shrink-0 rounded-full",
                            t.dias !== null && t.dias < 0 ? "bg-[#eb5757]" : t.hecho ? "bg-[#448361]" : "bg-fg/25",
                          )}
                        />
                        <span className={cx("min-w-0 flex-1 truncate text-[13px]", t.hecho && "text-fg-tenue line-through")}>
                          {t.titulo}
                        </span>
                        {t.estado && (
                          <span
                            className="shrink-0 rounded-[3px] px-1.5 py-[1px] text-[11px]"
                            style={{ background: PILL[t.estado.color as keyof typeof PILL]?.bg, color: PILL[t.estado.color as keyof typeof PILL]?.text }}
                          >
                            {t.estado.nombre}
                          </span>
                        )}
                        <span
                          data-mis-tarea-fecha={t.rowId}
                          className={cx(
                            "w-[104px] shrink-0 text-right text-[11.5px] tabular-nums",
                            t.dias !== null && t.dias < 0 ? "text-[#eb5757]" : "text-fg-tenue",
                          )}
                        >
                          {textoVencimiento(t.dias)}
                        </span>
                        <span className="w-[92px] shrink-0 truncate text-right text-[11.5px] text-fg-tenue">{t.pageTitle}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        <footer className="border-t border-line px-4 py-1.5 text-[11px] text-fg-tenue">
          Se leen las bases del workspace: una persona asignada en una propiedad Persona. «Hecha» = última
          opción del estado o casilla marcada.
        </footer>
      </div>
    </>
  );
}
