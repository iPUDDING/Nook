"use client";

/**
 * Bloque de enlace guardado (informe #9).
 *
 * Una URL escrita a mano se ve como ficha: título, descripción y dominio. Como
 * la app es local, **no se piden metadatos a la página** —lo que se ve es lo que
 * se escribió—; el dominio sí se lee de la propia URL.
 *
 * El bloque guarda una URL, nunca HTML, así que un `javascript:` es texto y no
 * un enlace. Si el enlace es de YouTube o Vimeo se puede ver embebido; el resto
 * se abre en otra pestaña.
 */

import { useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { dominioDe, embedDe, proveedorVisible, urlDeEnlace } from "@/lib/enlaces";
import { cx } from "@/lib/utils";
import type { Block, Page } from "@/lib/types";

export default function BookmarkBlock({ page, block }: { page: Page; block: Block }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const [editando, setEditando] = useState(!block.bookmark?.url);
  const [url, setUrl] = useState(block.bookmark?.url ?? "");
  const [titulo, setTitulo] = useState(block.bookmark?.titulo ?? "");
  const [descripcion, setDescripcion] = useState(block.bookmark?.descripcion ?? "");
  const [aviso, setAviso] = useState("");

  const dato = block.bookmark;
  /** qué se puede ver adentro de la página (video, Figma, Drive, mapas…) */
  const embed = dato ? embedDe(dato.url) : null;

  const guardar = () => {
    const limpia = urlDeEnlace(url);
    if (!limpia) {
      setAviso("Pegá un enlace que empiece con el dominio (ejemplo.com/nota)");
      return;
    }
    patchBlock(page.id, block.id, {
      bookmark: {
        url: limpia,
        ...(titulo.trim() ? { titulo: titulo.trim() } : {}),
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
        ...(dato?.embed && embedDe(limpia) ? { embed: true } : {}),
      },
      html: "",
    });
    setAviso("");
    setEditando(false);
  };

  /**
   * Abrir el formulario **releyendo la ficha guardada**.
   *
   * Los campos viven en `useState` y el bloque se creó vacío, así que sin esto
   * «editar» mostraba lo que se había escrito la primera vez y no lo que quedó
   * guardado (y guardar sin tocar nada podía revertir una edición posterior).
   */
  const abrirEditor = () => {
    setUrl(dato?.url ?? "");
    setTitulo(dato?.titulo ?? "");
    setDescripcion(dato?.descripcion ?? "");
    setAviso("");
    setEditando(true);
  };

  /** Cancelar en una ficha vacía devuelve el bloque a párrafo: no deja un hueco. */
  const cancelar = () => {
    if (dato?.url) {
      setEditando(false);
      setAviso("");
      setUrl(dato.url);
      setTitulo(dato.titulo ?? "");
      setDescripcion(dato.descripcion ?? "");
      return;
    }
    // se suelta también el dato: un párrafo con `bookmark` sería una ficha fantasma
    patchBlock(page.id, block.id, { type: "paragraph", html: "", bookmark: undefined });
  };

  /* ------------------------------ formulario ------------------------------ */
  if (editando) {
    return (
      <div data-bookmark-editor className="my-1 rounded-[6px] border border-line bg-surface px-3 py-2.5">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-fg-tenue">
          <Icon name="book" size={13} />
          Enlace guardado
        </div>
        <input
          data-bookmark-url
          autoFocus
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setAviso("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") guardar();
            if (e.key === "Escape") cancelar();
          }}
          placeholder="ejemplo.com/nota"
          className="w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <input
          data-bookmark-titulo
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") guardar();
            if (e.key === "Escape") cancelar();
          }}
          placeholder="Título (opcional)"
          className="mt-1.5 w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <input
          data-bookmark-descripcion
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") guardar();
            if (e.key === "Escape") cancelar();
          }}
          placeholder="Descripción (opcional)"
          className="mt-1.5 w-full rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        {aviso && (
          <p data-bookmark-aviso className="mt-1.5 text-[12px] text-[#eb5757]">
            {aviso}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            data-bookmark-guardar
            onClick={guardar}
            className="h-[26px] rounded-[4px] bg-accent px-2.5 text-[12.5px] font-medium text-white hover:opacity-90"
          >
            Guardar
          </button>
          <button
            type="button"
            data-bookmark-cancelar
            onClick={cancelar}
            className="h-[26px] rounded-[4px] px-2 text-[12.5px] text-fg-tenue hover:bg-surface-hover"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  if (!dato?.url) return null;

  const origen = dominioDe(dato.url);
  const proveedor = embed?.proveedor ?? "";
  const embebido = dato.embed && embed;

  return (
    <div data-bookmark className="group/bm my-1">
      {embebido && embed ? (
        <div className="overflow-hidden rounded-t-[6px] border border-b-0 border-line bg-black/5">
          {embed.alto ? (
            <iframe
              data-bookmark-embed={embed.proveedor}
              src={embed.src}
              title={dato.titulo || embed.etiqueta}
              loading="lazy"
              /**
               * `sandbox` sin `allow-top-navigation`: el marco puede correr scripts
               * —Figma, CodePen y Spotify los necesitan— pero no puede navegar la
               * app ni abrirse a pantalla completa por su cuenta. `no-referrer`
               * evita contarle a terceros desde qué workspace se abrió.
               */
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
              /**
               * Los reproductores **necesitan** saber de dónde vienen: YouTube
               * responde «Error 153» si no hay referrer (el marco queda en negro y
               * parece que el embed está roto). Al resto se le sigue mandando
               * `no-referrer`, que es lo que no queremos contarle a un tercero.
               */
              referrerPolicy={proveedor !== "youtube" && proveedor !== "vimeo" ? "no-referrer" : "strict-origin-when-cross-origin"}
              allow="clipboard-write; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              style={{ height: `${embed.alto}px` }}
              className="w-full border-0"
            />
          ) : (
            <div className="relative w-full" style={{ aspectRatio: "16 / 9" }}>
              <iframe
                data-bookmark-embed={embed.proveedor}
                src={embed.src}
                title={dato.titulo || embed.etiqueta}
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          )}
        </div>
      ) : null}

      <div
        className={cx(
          "flex items-stretch gap-3 border border-line bg-surface px-3 py-2.5 hover:bg-surface-hover/40",
          embebido ? "rounded-b-[6px]" : "rounded-[6px]",
        )}
      >
        {/* la «miniatura» es el dominio: sin red no hay favicon que traer */}
        <div className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-[4px] border border-line bg-surface-hover/60 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
          {origen.split(".")[0]?.slice(0, 4) ?? "www"}
        </div>
        <div className="min-w-0 flex-1">
          <a
            data-bookmark-enlace
            href={dato.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate text-[14px] font-medium text-fg hover:underline"
          >
            {dato.titulo || origen}
          </a>
          {dato.descripcion && (
            <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-[1.45] text-fg-tenue">{dato.descripcion}</p>
          )}
          <p className="mt-1 truncate text-[12px] text-fg-tenue">{origen}</p>
        </div>

        {/* acciones: editar la ficha y, si hay video, verlo acá o en otra pestaña */}
        <div className="flex shrink-0 items-start gap-0.5 opacity-0 transition-opacity group-hover/bm:opacity-100 focus-within:opacity-100">
          {embed && (
            <button
              type="button"
              data-bookmark-embed-toggle
              aria-pressed={!!dato.embed}
              aria-label={dato.embed ? "Ver sólo la ficha" : `Ver ${proveedorVisible(embed.proveedor)} acá`}
              title={dato.embed ? "Ver sólo la ficha" : `Ver ${proveedorVisible(embed.proveedor)} acá`}
              onClick={() =>
                patchBlock(page.id, block.id, {
                  bookmark: { ...dato, embed: dato.embed ? false : true },
                })
              }
              className="flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/75"
            >
              <Icon name={dato.embed ? "book" : "play"} size={13} />
            </button>
          )}
          <button
            type="button"
            data-bookmark-editar
            aria-label="Editar la ficha"
            title="Editar la ficha"
            onClick={abrirEditor}
            className="flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/75"
          >
            <Icon name="dots" size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
