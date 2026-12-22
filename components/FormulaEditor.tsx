"use client";

/**
 * Editor de la fórmula de una columna calculada (informe #17).
 *
 * Se abre desde la celda (`=`) o desde la lista de propiedades. Mientras se
 * escribe se evalúa contra la **primera fila** de la base: no es una garantía de
 * que sirva para todas, pero atrapa el error de tipeo en el momento en que se
 * comete, que es cuando se entiende.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { EJEMPLOS_FORMULA, evaluarFormula } from "@/lib/formulas";
import { cx } from "@/lib/utils";

export default function FormulaEditor() {
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const selectedId = useStore((s) => s.selectedId);
  const setFormula = useStore((s) => s.setFormula);
  const propId = useStore((s) => s.formulaEdit);

  const page = pages[selectedId];
  const prop = page?.database?.properties.find((p) => p.id === propId) ?? null;
  const [texto, setTexto] = useState(prop?.formula ?? "");

  const fila = page?.database?.rows[0] ?? null;
  const prueba = useMemo(() => {
    if (!prop || !fila || !page?.database) return null;
    return evaluarFormula({ ...prop, formula: texto }, { row: fila, props: page.database.properties, pages });
  }, [prop, fila, texto, page?.database, pages]);

  if (!propId || !prop || !page?.database) return null;

  const cerrar = () => setUI({ formulaEdit: null });
  const guardar = () => {
    setFormula(page.id, prop.id, texto);
    setUI({ formulaEdit: null });
  };

  return (
    <>
      <div className="fixed inset-0 z-[86] bg-black/20" onClick={cerrar} />
      <div
        data-formula-editor
        role="dialog"
        aria-label={`Fórmula de ${prop.name}`}
        className="pop-in fixed left-1/2 top-[18vh] z-[87] w-[520px] max-w-[94vw] -translate-x-1/2 overflow-hidden rounded-[8px] border border-line bg-surface shadow-menu"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name="math" size={15} className="text-fg-tenue" />
          <h2 className="text-[14px] font-medium text-fg">Fórmula de «{prop.name}»</h2>
          <button
            type="button"
            data-formula-cerrar
            aria-label="Cerrar"
            onClick={cerrar}
            className="ml-auto flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
          >
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="px-4 py-3">
          <textarea
            data-formula-input
            autoFocus
            rows={3}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) guardar();
              if (e.key === "Escape") cerrar();
            }}
            spellCheck={false}
            placeholder={'prop("Precio") * prop("Cantidad")'}
            className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1.5 font-mono text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
          />

          {/* resultado de la prueba contra la primera fila */}
          <div className="mt-1.5 min-h-[18px] text-[12px]">
            {!fila ? (
              <span className="text-fg-tenue">La base todavía no tiene filas: no hay con qué probarla.</span>
            ) : prueba?.ok ? (
              <span data-formula-prueba className="text-[#448361]">
                En la primera fila da: <b className="font-medium">{String(prueba.valor ?? "—")}</b>
              </span>
            ) : (
              <span data-formula-error className="text-[#eb5757]">
                {prueba?.error ?? (texto.trim() ? "No se pudo evaluar" : "La fórmula está vacía")}
              </span>
            )}
          </div>

          <div className="mt-2">
            <p className="mb-1 text-[11.5px] font-medium uppercase tracking-wide text-fg-tenue">Ejemplos</p>
            <div className="flex flex-wrap gap-1">
              {EJEMPLOS_FORMULA.map((ej) => (
                <button
                  key={ej}
                  type="button"
                  data-formula-ejemplo={ej}
                  onClick={() => setTexto(ej)}
                  className={cx(
                    "max-w-full truncate rounded-[3px] border border-line px-1.5 py-[2px] font-mono text-[11px]",
                    "text-fg-tenue hover:border-accent/50 hover:text-fg",
                  )}
                >
                  {ej}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-3 text-[11.5px] leading-[1.5] text-fg-tenue">
            Se calcula al leer, con las propiedades de la misma fila: <code>prop("Nombre")</code>,{" "}
            <code>if(…)</code>, <code>concat(…)</code>, <code>round(…)</code>, <code>days(fecha, fecha)</code>,{" "}
            <code>today()</code>.
            <br />
            Una multiselección o una relación es una <strong>lista</strong>:{" "}
            <code>contar(lista("Etiquetas"))</code>, <code>unir(" / ", lista("Etiquetas"))</code>,{" "}
            <code>incluye(lista("Etiquetas"), "urgente")</code>, <code>suma(lista("Horas"))</code>,{" "}
            <code>promedio(lista("Horas"))</code>. También se lee un rollup con <code>prop(…)</code>.
          </p>
        </div>

        <footer className="flex items-center gap-2 border-t border-line px-4 py-2">
          <button
            type="button"
            data-formula-guardar
            onClick={guardar}
            className="h-[26px] rounded-[4px] bg-accent px-2.5 text-[12.5px] font-medium text-white"
          >
            Guardar
          </button>
          <button
            type="button"
            onClick={cerrar}
            className="h-[26px] rounded-[4px] px-2 text-[12.5px] text-fg-tenue hover:bg-surface-hover"
          >
            Cancelar
          </button>
          <span className="ml-auto text-[11px] text-fg-tenue">⌘↵ guarda</span>
        </footer>
      </div>
    </>
  );
}
