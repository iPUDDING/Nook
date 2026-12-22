"use client";

/**
 * Galería de plantillas (informe #51).
 *
 * Se abre desde «Plantillas» de la barra lateral, que antes llevaba a la paleta de
 * comandos y no hacía nada parecido a una plantilla. Aplicar una crea una página
 * nueva con bloques (y a veces una base con dos filas de ejemplo) y la abre.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { armarPlantilla, PLANTILLAS } from "@/lib/templates";
import { uid } from "@/lib/utils";
import type { Plantilla } from "@/lib/templates";

export default function Plantillas() {
  const setUI = useStore((s) => s.setUI);
  const createPage = useStore((s) => s.createPage);
  const selectPage = useStore((s) => s.selectPage);
  const [consulta, setConsulta] = useState("");

  const lista = useMemo(() => {
    const q = consulta.trim().toLowerCase();
    if (!q) return PLANTILLAS;
    return PLANTILLAS.filter((p) => `${p.nombre} ${p.descripcion}`.toLowerCase().includes(q));
  }, [consulta]);

  const aplicar = (plantilla: Plantilla) => {
    const armada = armarPlantilla(plantilla.id, uid);
    if (!armada) return;
    const id = createPage(null, {
      title: armada.title,
      icon: armada.icon,
      blocks: armada.blocks,
      ...(armada.database ? { database: armada.database } : {}),
    });
    selectPage(id);
    setUI({ plantillasOpen: false });
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/25" onClick={() => setUI({ plantillasOpen: false })} />
      <div
        data-plantillas
        role="dialog"
        aria-label="Plantillas"
        className="pop-in fixed left-1/2 top-1/2 z-[81] flex max-h-[86vh] w-[720px] max-w-[95vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line bg-surface shadow-menu"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name="template" size={15} className="text-fg-tenue" />
          <h2 className="text-[14px] font-medium text-fg">Plantillas</h2>
          <span data-plantillas-cuenta className="text-[12px] text-fg-tenue">
            {PLANTILLAS.length} para empezar sin la hoja en blanco
          </span>
          <button
            type="button"
            data-plantillas-cerrar
            aria-label="Cerrar"
            onClick={() => setUI({ plantillasOpen: false })}
            className="ml-auto flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
          >
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="flex items-center gap-2 border-b border-line px-4 py-2">
          <div className="relative flex-1">
            <Icon name="search" size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg-tenue" />
            <input
              data-plantillas-buscar
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder="Buscar una plantilla…"
              className="h-[26px] w-full rounded-[4px] border border-line bg-surface pl-7 pr-2 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {lista.length === 0 ? (
            <p data-plantillas-vacio className="py-12 text-center text-[13px] text-fg-tenue">
              Ninguna plantilla coincide.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {lista.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    data-plantilla={p.id}
                    onClick={() => aplicar(p)}
                    className="group flex h-full w-full flex-col items-start gap-1 rounded-[6px] border border-line px-3 py-2.5 text-left transition-colors hover:border-accent/50 hover:bg-surface-hover"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[16px] leading-none">{p.icono}</span>
                      <span className="text-[13.5px] font-medium text-fg">{p.nombre}</span>
                    </span>
                    <span className="text-[12px] leading-[1.45] text-fg-tenue">{p.descripcion}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-line px-4 py-1.5 text-[11px] text-fg-tenue">
          Las plantillas traen estructura y preguntas, no texto de relleno: lo que hay que borrar se ve como trabajo
          hecho.
        </footer>
      </div>
    </>
  );
}
