"use client";

/**
 * Bloque de código con lenguaje y resaltado de sintaxis.
 *
 * Cómo se resuelve el ida y vuelta entre «se ve resaltado» y «se puede editar»
 * --------------------------------------------------------------------------
 * Un `contentEditable` con `span`s de color es un campo minado: el navegador
 * inserta saltos con `<div>`, el saneador tiene que permitir cada etiqueta que
 * genere el resaltado y el caret se cuela dentro de los `span`. Acá se usa la
 * técnica clásica y predecible: **un `textarea` transparente encima de un `pre`**
 * con el HTML resaltado. El usuario escribe texto plano; el `pre` de abajo
 * muestra lo mismo con color. El caret es el nativo, el pegado es texto puro (no
 * entra HTML de afuera) y el saneador no tiene que aprender nada nuevo.
 *
 * El contenido se guarda en `block.html` **escapado** (`escaparHtml`), así que
 * sigue siendo el mismo campo que usaban los bloques de código de siempre: los
 * documentos viejos se abren igual y el respaldo no cambia de forma.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { LENGUAJES, NOMBRE_LENGUAJE, escaparHtml, lenguajeDe, resaltarCodigo, textoDeCodigo } from "@/lib/highlight";
import type { Block, Page } from "@/lib/types";

export default function CodeBlock({ page, block }: { page: Page; block: Block }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const lenguaje = lenguajeDe(block.lenguaje);

  const original = textoDeCodigo(block.html);
  const [valor, setValor] = useState(original);
  const area = useRef<HTMLTextAreaElement>(null);
  const capa = useRef<HTMLPreElement>(null);

  /**
   * Store → textarea.
   *
   * Sólo se reescribe cuando el valor guardado **no** es el que ya se está
   * mostrando: si se copiara en cada render, cada tecla movería el caret al
   * final (el mismo motivo por el que `Editable` compara antes de tocar el DOM).
   */
  useEffect(() => {
    setValor((actual) => (actual === original ? actual : original));
  }, [original]);

  const guardar = (texto: string) => {
    setValor(texto);
    patchBlock(page.id, block.id, { html: escaparHtml(texto) });
  };

  const resaltado = useMemo(() => resaltarCodigo(valor, lenguaje), [valor, lenguaje]);

  return (
    <div
      data-code-block
      data-lenguaje={lenguaje}
      className="group/code relative my-1.5 rounded-[4px] border border-line bg-surface-hover/50"
    >
      <div className="relative">
        {/*
          La capa de abajo define el tamaño del bloque (crece con el código) y
          pinta los colores. `aria-hidden` porque es una copia decorativa de lo
          que ya está en el `textarea`.
        */}
        <pre
          ref={capa}
          aria-hidden
          data-code-resaltado
          className="pointer-events-none m-0 overflow-hidden whitespace-pre px-3 py-2 font-mono text-[13.5px] leading-[1.55]"
        >
          {valor ? (
            <span dangerouslySetInnerHTML={{ __html: `${resaltado}\n` }} />
          ) : (
            <span className="text-fg/25">Escribí el código</span>
          )}
        </pre>

        <textarea
          ref={area}
          data-code-input
          value={valor}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label="Código"
          onChange={(e) => guardar(e.target.value)}
          onScroll={(e) => {
            // el `pre` no scrollea solo: se le copia el desplazamiento horizontal
            if (capa.current) capa.current.scrollLeft = e.currentTarget.scrollLeft;
          }}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              // Tab dentro del código sangra; fuera de él, mueve el foco
              e.preventDefault();
              const el = e.currentTarget;
              const { selectionStart: ini, selectionEnd: fin } = el;
              const texto = `${el.value.slice(0, ini)}  ${el.value.slice(fin)}`;
              guardar(texto);
              requestAnimationFrame(() => el.setSelectionRange(ini + 2, ini + 2));
              return;
            }
            if (e.key === "Escape") e.currentTarget.blur();
          }}
          className="absolute inset-0 h-full w-full resize-none overflow-x-auto whitespace-pre bg-transparent px-3 py-2 font-mono text-[13.5px] leading-[1.55] text-transparent caret-fg outline-none"
        />
      </div>

      {/* selector de lenguaje: aparece al pasar por el bloque */}
      <select
        data-code-lenguaje
        aria-label="Lenguaje del bloque de código"
        title="Lenguaje"
        value={lenguaje}
        onChange={(e) => patchBlock(page.id, block.id, { lenguaje: e.target.value as Block["lenguaje"] })}
        className="absolute right-1 top-1 z-10 h-[20px] rounded-[3px] border border-line bg-surface-pop px-1 text-[11px] text-fg-tenue opacity-0 outline-none transition-opacity hover:text-fg focus:opacity-100 group-hover/code:opacity-100"
      >
        {LENGUAJES.map((id) => (
          <option key={id} value={id}>
            {NOMBRE_LENGUAJE[id]}
          </option>
        ))}
      </select>
    </div>
  );
}
