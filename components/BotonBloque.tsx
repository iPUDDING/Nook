"use client";

/**
 * Botón de página (informe #14).
 *
 * Un botón que **hace algo** en vez de sólo abrir: abre una página o un enlace,
 * crea una página (con sus párrafos, si se los escribe), agrega una fila a una
 * base o inserta texto después de sí mismo.
 *
 * Lo que no hace, a propósito: ejecutar código, llamar a una API o borrar nada.
 * Un botón destructivo en un documento se aprieta sin querer y no tiene deshacer
 * fuera de la app; si hace falta borrar, se borra a mano.
 */
import { useState } from "react";

import Icon from "./Icon";
import { Popover } from "./ui";
import { useStore } from "@/lib/store";
import type { Block, BotonBloque, Page } from "@/lib/types";

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");

const TIPOS: { id: BotonBloque["tipo"]; label: string; pide: "pagina" | "base" | "texto" | "destino" }[] = [
  { id: "abrir", label: "Abrir una página o enlace", pide: "destino" },
  { id: "crear_pagina", label: "Crear una página", pide: "texto" },
  { id: "crear_fila", label: "Agregar fila a una base", pide: "base" },
  { id: "insertar", label: "Insertar texto acá abajo", pide: "texto" },
];

/** una URL se distingue de un id de página por el esquema */
const esUrl = (v: string) => /^[a-z]+:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(v);

export default function BotonBloqueView({ page, block }: { page: Page; block: Block }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const pages = useStore((s) => s.pages);
  const selectPage = useStore((s) => s.selectPage);
  const createPage = useStore((s) => s.createPage);
  const addRow = useStore((s) => s.addRow);
  const insertBlock = useStore((s) => s.insertBlock);
  const [config, setConfig] = useState(false);
  /** lo que pasó la última vez: sin esto, apretar el botón no dice nada */
  const [hecho, setHecho] = useState<string | null>(null);

  const boton: BotonBloque = block.boton ?? { label: "Botón", tipo: "abrir" };
  const guardar = (patch: Partial<BotonBloque>) =>
    patchBlock(page.id, block.id, { type: "boton", boton: { ...boton, ...patch } });

  const bases = Object.values(pages)
    .filter((p) => p.database && !p.trashed)
    .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"));
  const destinos = Object.values(pages)
    .filter((p) => !p.trashed)
    .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"));

  const ejecutar = () => {
    if (boton.tipo === "abrir") {
      const v = boton.valor ?? "";
      if (!v) return setConfig(true);
      if (pages[v]) return selectPage(v);
      if (esUrl(v)) {
        window.open(/^[a-z]+:\/\//i.test(v) ? v : `https://${v}`, "_blank", "noopener,noreferrer");
        return setHecho("Abierto en otra pestaña");
      }
      return setHecho("Ese destino ya no existe");
    }
    if (boton.tipo === "crear_pagina") {
      const nueva = createPage(boton.valor || null, { title: boton.texto || boton.label });
      selectPage(nueva);
      return setHecho("Página creada");
    }
    if (boton.tipo === "crear_fila") {
      if (!boton.valor || !pages[boton.valor]?.database) return setHecho("Elegí una base en el botón");
      addRow(boton.valor);
      return setHecho("Fila agregada");
    }
    // insertar: un bloque de párrafo por línea
    const lineas = (boton.texto ?? "").split("\n").filter((l) => l.trim());
    if (!lineas.length) return setConfig(true);
    let anterior = block.id;
    for (const linea of lineas) {
      const id = `blk_${Math.random().toString(36).slice(2, 10)}`;
      insertBlock(page.id, anterior, { id, type: "paragraph", html: linea.trim() });
      anterior = id;
    }
    setHecho(`Insertados ${lineas.length} párrafos`);
  };

  const pide = TIPOS.find((t) => t.id === boton.tipo)?.pide;

  return (
    <div data-boton-bloque={block.id} className="relative my-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-boton-ejecutar
        onClick={ejecutar}
        className="flex h-[30px] items-center gap-1.5 rounded-[5px] bg-accent px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
      >
        <Icon name={boton.tipo === "abrir" ? "link" : boton.tipo === "crear_fila" ? "plus" : "bolt"} size={13} />
        {boton.label}
      </button>
      <button
        type="button"
        data-boton-config
        aria-label="Configurar el botón"
        onClick={() => setConfig((v) => !v)}
        className="flex h-[26px] w-[24px] items-center justify-center rounded-[4px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
      >
        <Icon name="dots" size={13} />
      </button>
      {hecho && (
        <span data-boton-hecho className="text-[12px] text-fg-tenue">
          {hecho}
        </span>
      )}

      {config && (
        <Popover open onClose={() => setConfig(false)} width={290} className="left-0 top-[calc(100%+4px)] p-2">
          <div className="pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Etiqueta</div>
          <input
            data-boton-etiqueta
            value={boton.label}
            onChange={(e) => guardar({ label: e.target.value })}
            className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none focus:border-accent/60"
          />
          <div className="pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Qué hace</div>
          <div className="pb-1">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-boton-accion={t.id}
                onClick={() => guardar({ tipo: t.id, valor: undefined, texto: undefined })}
                className={cx(
                  "flex w-full items-center gap-1.5 rounded-[3px] px-1.5 py-[4px] text-left text-[12.5px] hover:bg-surface-hover",
                  boton.tipo === t.id ? "text-fg" : "text-fg-tenue",
                )}
              >
                {boton.tipo === t.id ? <Icon name="check" size={11} /> : <span className="w-[11px]" />}
                {t.label}
              </button>
            ))}
          </div>

          {pide === "destino" && (
            <>
              <div className="pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Destino</div>
              <input
                data-boton-url
                value={boton.valor ?? ""}
                placeholder="elegí una página o escribí un enlace"
                onChange={(e) => guardar({ valor: e.target.value })}
                className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none focus:border-accent/60"
              />
              <select
                data-boton-destino
                value={pages[boton.valor ?? ""] ? boton.valor : ""}
                onChange={(e) => guardar({ valor: e.target.value })}
                className="mt-1 w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] outline-none"
              >
                <option value="">— ninguna —</option>
                {destinos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || "Sin título"}
                  </option>
                ))}
              </select>
            </>
          )}

          {pide === "base" && (
            <>
              <div className="pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Base</div>
              <select
                data-boton-base
                value={boton.valor ?? ""}
                onChange={(e) => guardar({ valor: e.target.value })}
                className="w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] outline-none"
              >
                <option value="">Elegí una base…</option>
                {bases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || "Sin título"}
                  </option>
                ))}
              </select>
            </>
          )}

          {pide === "texto" && (
            <>
              <div className="pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                {boton.tipo === "crear_pagina" ? "Título de la página nueva" : "Texto a insertar (una línea por párrafo)"}
              </div>
              <textarea
                data-boton-texto
                value={boton.texto ?? ""}
                rows={3}
                onChange={(e) => guardar({ texto: e.target.value })}
                className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none focus:border-accent/60"
              />
              {boton.tipo === "crear_pagina" && (
                <select
                  data-boton-madre
                  value={boton.valor ?? ""}
                  onChange={(e) => guardar({ valor: e.target.value })}
                  className="mt-1 w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] outline-none"
                >
                  <option value="">dentro de ninguna (raíz)</option>
                  {destinos
                    .filter((p) => !p.database)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        dentro de «{p.title || "Sin título"}»
                      </option>
                    ))}
                </select>
              )}
            </>
          )}

          <p className="pt-2 text-[11px] leading-snug text-fg-tenue">
            Un botón abre, crea o inserta. Nunca borra: eso se hace a mano.
          </p>
        </Popover>
      )}
    </div>
  );
}
