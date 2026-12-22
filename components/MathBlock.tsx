"use client";

/**
 * Ecuación como bloque (informe #10).
 *
 * Antes una fórmula desplegada era un párrafo que contenía `$$…$$` tipografiado
 * al vuelo: se veía bien, pero el bloque no **era** una ecuación — al seleccionar
 * el párrafo se seleccionaba la fórmula entera como texto y editarla era pelear
 * con el `contenteditable`.
 *
 * Acá el `html` del bloque guarda el **LaTeX escrito** (escapado, como todo el
 * resto del documento) y el dibujo se hace al mostrar. Se puede volver a editar
 * siempre: lo que se ve y lo que hay guardado son la misma cosa.
 */

import { useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { latexAHtml } from "@/lib/math";
import type { Block, Page } from "@/lib/types";

/** El `html` del bloque guarda LaTeX escapado; acá vuelve a ser LaTeX. */
export const desescapar = (html: string): string =>
  html
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

export default function MathBlock({ page, block }: { page: Page; block: Block }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const fuente = desescapar(block.html);
  const [editando, setEditando] = useState(!fuente);
  const [texto, setTexto] = useState(fuente);

  const guardar = () => {
    const limpio = texto.replace(/\s+$/g, "").slice(0, 2000);
    if (!limpio.trim()) {
      // una ecuación vacía no es una ecuación: vuelve a párrafo, no deja un hueco
      patchBlock(page.id, block.id, { type: "paragraph", html: "" });
      return;
    }
    patchBlock(page.id, block.id, {
      html: limpio
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
      type: "math",
    });
    setEditando(false);
  };

  if (editando) {
    const vista = latexAHtml(texto.trim());
    return (
      <div data-math-editor className="my-1 rounded-[6px] border border-line bg-surface px-3 py-2.5">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-fg-tenue">
          <Icon name="hash" size={13} />
          Ecuación (LaTeX)
        </div>
        <textarea
          data-math-fuente
          autoFocus
          rows={2}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) guardar();
            if (e.key === "Escape") {
              if (fuente) setEditando(false);
              else patchBlock(page.id, block.id, { type: "paragraph", html: "" });
            }
          }}
          placeholder="\frac{a}{b} = c"
          spellCheck={false}
          className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1.5 font-mono text-[13px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <div className="mt-2 rounded-[4px] bg-surface-hover/40 px-3 py-2 text-center">
          {vista ? (
            <span
              data-math-vista
              data-math
              className="inline-block text-[15px] text-fg"
              dangerouslySetInnerHTML={{ __html: vista }}
            />
          ) : (
            <span className="text-[12.5px] text-fg-tenue">La vista previa aparece acá</span>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            data-math-guardar
            onClick={guardar}
            className="h-[26px] rounded-[4px] bg-accent px-2.5 text-[12.5px] font-medium text-white hover:opacity-90"
          >
            Guardar
          </button>
          <button
            type="button"
            data-math-cancelar
            onClick={() => {
              if (fuente) setEditando(false);
              else patchBlock(page.id, block.id, { type: "paragraph", html: "" });
            }}
            className="h-[26px] rounded-[4px] px-2 text-[12.5px] text-fg-tenue hover:bg-surface-hover"
          >
            Cancelar
          </button>
          <span className="ml-auto text-[11px] text-fg-tenue">⌘+Enter guarda</span>
        </div>
      </div>
    );
  }

  const dibujo = latexAHtml(fuente);
  return (
    <div data-math-caja className="group/math relative my-1 rounded-[4px] px-2 py-1.5 hover:bg-surface-hover/30">
      {dibujo ? (
        /**
         * `data-math` y `data-math-bloque` no son decorativos: la hoja de estilos
         * cuelga de ahí las fracciones apiladas, la raíz con su techo y el centrado
         * de una fórmula desplegada. Sin el atributo, `\frac` se dibuja como
         * «a+b2» —que es exactamente lo que se vio la primera vez—.
         */
        <div className="overflow-x-auto text-center text-[15px] text-fg">
          <span data-math data-math-bloque dangerouslySetInnerHTML={{ __html: dibujo }} />
        </div>
      ) : (
        <pre className="overflow-x-auto text-center font-mono text-[13px] text-fg/70">{fuente}</pre>
      )}
      <button
        type="button"
        data-math-editar
        aria-label="Editar la ecuación"
        title="Editar la ecuación"
        onClick={() => {
          setTexto(fuente);
          setEditando(true);
        }}
        className="reading-hide absolute -top-2 right-1 flex h-[20px] items-center gap-1 rounded-[3px] border border-line bg-surface px-1.5 text-[11px] text-fg-tenue opacity-0 transition-opacity hover:text-fg/80 group-hover/math:opacity-100"
      >
        <Icon name="dots" size={11} />
        LaTeX
      </button>
    </div>
  );
}
