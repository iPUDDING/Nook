"use client";

/**
 * Bandeja de entrada (informe #42).
 *
 * Tres cosas que hoy viven en tres lugares: comentarios sin resolver, tareas
 * atrasadas y páginas con la verificación vencida. Cada aviso lleva a la página;
 * ninguno se puede «marcar como leído», porque no se leen: se arreglan.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { AUTOR_LOCAL } from "@/lib/seed";
import { bandejaDe, ETIQUETA_TIPO } from "@/lib/bandeja";
import { cx } from "@/lib/utils";
import type { TipoAviso } from "@/lib/bandeja";

const ICONO: Record<TipoAviso, "comment" | "target" | "check" | "inbox" | "clock"> = {
  comentario: "comment",
  tarea: "target",
  verificacion: "check",
  aviso: "inbox",
  recordatorio: "clock",
};

export default function Bandeja() {
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const selectPage = useStore((s) => s.selectPage);
  const [filtro, setFiltro] = useState<TipoAviso | "todo">("todo");

  const bandeja = useMemo(() => bandejaDe(pages, AUTOR_LOCAL), [pages]);
  const visibles = filtro === "todo" ? bandeja.avisos : bandeja.avisos.filter((a) => a.tipo === filtro);

  const verAviso = useStore((s) => s.verAviso);

  const abrir = (pageId: string) => {
    selectPage(pageId);
    setUI({ bandejaOpen: false });
  };

  const filtros: { id: TipoAviso | "todo"; texto: string; n: number }[] = [
    { id: "todo", texto: "Todo", n: bandeja.total },
    { id: "comentario", texto: "Comentarios", n: bandeja.porTipo.comentario },
    { id: "tarea", texto: "Tareas", n: bandeja.porTipo.tarea },
    { id: "verificacion", texto: "Verificaciones", n: bandeja.porTipo.verificacion },
    { id: "aviso", texto: "Avisos", n: bandeja.porTipo.aviso },
    { id: "recordatorio", texto: "Recordatorios", n: bandeja.porTipo.recordatorio },
  ];

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/20" onClick={() => setUI({ bandejaOpen: false })} />
      <div
        data-bandeja
        role="dialog"
        aria-label="Bandeja de entrada"
        className="pop-in fixed left-1/2 top-[10vh] z-[81] flex max-h-[74vh] w-[560px] max-w-[94vw] -translate-x-1/2 flex-col overflow-hidden rounded-[8px] border border-line bg-surface shadow-menu"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name="inbox" size={15} className="text-fg-tenue" />
          <h2 className="text-[14px] font-medium text-fg">Bandeja de entrada</h2>
          <span data-bandeja-total className="text-[12px] text-fg-tenue">
            {bandeja.total === 0 ? "nada pendiente" : `${bandeja.total} aviso${bandeja.total === 1 ? "" : "s"}`}
          </span>
          <button
            type="button"
            data-bandeja-cerrar
            aria-label="Cerrar"
            onClick={() => setUI({ bandejaOpen: false })}
            className="ml-auto flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
          >
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="flex items-center gap-1 border-b border-line px-3 py-2">
          {filtros.map((f) => (
            <button
              key={f.id}
              type="button"
              data-bandeja-filtro={f.id}
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={cx(
                "h-[24px] rounded-[4px] px-2 text-[12px]",
                filtro === f.id ? "bg-accent/10 text-accent" : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
              )}
            >
              {f.texto} <span className="tabular-nums text-fg-tenue">{f.n}</span>
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {visibles.length === 0 ? (
            <p data-bandeja-vacio className="py-12 text-center text-[13px] text-fg-tenue">
              No hay nada en la bandeja. Los avisos aparecen solos: se van cuando se resuelve lo que los generó.
            </p>
          ) : (
            <ul>
              {visibles.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    data-aviso={a.id}
                    data-aviso-tipo={a.tipo}
                    onClick={() => abrir(a.pageId)}
                    className="flex w-full items-start gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-surface-hover"
                  >
                    <span
                      className={cx(
                        "mt-[1px] flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px]",
                        a.tipo === "tarea"
                          ? "bg-[#eb5757]/10 text-[#eb5757]"
                          : a.tipo === "recordatorio"
                            ? "bg-accent/10 text-accent"
                            : "bg-fg/[0.06] text-fg-tenue",
                      )}
                    >
                      <Icon name={ICONO[a.tipo]} size={12} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className="truncate text-[13px] text-fg/85">{a.texto}</span>
                      </span>
                      <span className="mt-[1px] flex items-center gap-1.5 text-[11.5px] text-fg-tenue">
                        <span>{ETIQUETA_TIPO[a.tipo]}</span>
                        {a.avisoId && (
                          <span
                            role="button"
                            tabIndex={0}
                            data-aviso-visto={a.avisoId}
                            onClick={(e) => {
                              e.stopPropagation();
                              verAviso(a.pageId, a.avisoId!);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.stopPropagation();
                                verAviso(a.pageId, a.avisoId!);
                              }
                            }}
                            className="rounded-[3px] px-1 text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
                          >
                            descartar
                          </span>
                        )}
                        <span>·</span>
                        <span className="truncate">{a.pageTitle}</span>
                        {a.dias > 0 && (
                          <>
                            <span>·</span>
                            <span data-aviso-dias={a.id} className="text-[#eb5757]">
                              {a.dias === 1 ? "1 día de atraso" : `${a.dias} días de atraso`}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-line px-4 py-1.5 text-[11px] text-fg-tenue">
          Un aviso no se «marca como leído»: desaparece cuando se resuelve el comentario, se hace la tarea o se
          reverifica la página.
        </footer>
      </div>
    </>
  );
}
