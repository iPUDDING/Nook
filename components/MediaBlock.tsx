"use client";

/**
 * Bloque multimedia dentro del texto: imagen, video, audio o archivo.
 *
 * Cómo consigue los bytes
 * ----------------------
 * El bloque guarda un `fileId`; los bytes viven en IndexedDB (`lib/files.ts`).
 * Al montar se lee el blob y se envuelve en un `blob:` URL que se **revoca al
 * desmontar o al cambiar de archivo** — sin eso, subir y borrar veinte fotos
 * deja veinte blobs retenidos y el `.exe` engorda sin motivo visible (el mismo
 * cuidado que ya tiene `FilePreview`).
 *
 * Si la ficha existe pero los bytes no (un respaldo restaurado sin el adjunto),
 * el bloque no se rompe: se dibuja una tarjeta que lo dice. Y si la ficha
 * tampoco está, el bloque se puede quitar desde acá mismo.
 */

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import FilePreview from "./FilePreview";
import { useStore } from "@/lib/store";
import { readBlob } from "@/lib/files";
import { NOMBRE_KIND, textoDeMedia } from "@/lib/media";
import type { Block, Page } from "@/lib/types";
import { cx } from "@/lib/utils";
import { pesoLegible } from "@/lib/media";

/** Anchos que ofrece el control de tamaño, en % del ancho de la columna. */
const ANCHOS = [25, 50, 75, 100];

export default function MediaBlock({ page, block }: { page: Page; block: Block }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const removeBlock = useStore((s) => s.removeBlock);
  const file = useStore((s) => s.files.find((f) => f.id === block.media?.fileId) ?? null);

  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [visor, setVisor] = useState(false);
  /** editor de texto alternativo, plegado dentro de los controles del bloque */
  const [altAbierto, setAltAbierto] = useState(false);
  /**
   * Visor de PDF (ola 50): página actual y alto del marco.
   *
   * El dibujo lo hace el visor **del navegador** dentro del `iframe` —no hay
   * librería de PDF en la app, y meter una de 300 KB para esto no se justifica—.
   * Lo que se controla desde acá es a qué página saltar (el `#page=N` del URL) y
   * cuánto ocupa el marco; el zoom y el buscador son los del visor del sistema,
   * que ya están y funcionan mejor que cualquier cosa que escribamos.
   */
  const [paginaPdf, setPaginaPdf] = useState(1);
  const [altoPdf, setAltoPdf] = useState(560);
  const [pdfSinVisor, setPdfSinVisor] = useState(false);
  /**
   * ¿Este navegador sabe dibujar PDFs adentro? `navigator.pdfViewerEnabled` lo dice
   * (Chrome, Edge, Firefox y Safari lo exponen) y es la única forma honesta de
   * saberlo: el `iframe` de un PDF que no se puede dibujar **no dispara `onError`**,
   * queda blanco y parecería que la app se rompió. Si no hay visor, se dice.
   */
  const [visorDelSistema, setVisorDelSistema] = useState(true);
  const captionRef = useRef<HTMLDivElement>(null);

  const media = block.media;
  const fileId = media?.fileId ?? "";

  useEffect(() => {
    setUrl(null);
    setError(false);
    setPaginaPdf(1);
    setPdfSinVisor(false);
    setVisorDelSistema(
      typeof navigator === "undefined" || (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false,
    );
    if (!fileId) return;

    let vivo = true;
    let revocar: string | null = null;

    void readBlob(fileId).then((leido) => {
      if (!vivo) return;
      if (!leido.ok || !leido.value) {
        setError(true);
        return;
      }
      revocar = URL.createObjectURL(leido.value);
      setUrl(revocar);
    });

    return () => {
      vivo = false;
      if (revocar) URL.revokeObjectURL(revocar);
    };
  }, [fileId]);

  // el subtítulo se escribe como en cualquier bloque: el DOM manda hasta el blur
  useEffect(() => {
    const el = captionRef.current;
    if (el && el.textContent !== (media?.caption ?? "")) el.textContent = media?.caption ?? "";
  }, [media?.caption, block.id]);

  const guardarCaption = () => {
    if (!media) return;
    const texto = (captionRef.current?.textContent ?? "").trim().slice(0, 500);
    if (texto === (media.caption ?? "")) return;
    patchBlock(page.id, block.id, { media: { ...media, ...(texto ? { caption: texto } : { caption: undefined }) } });
  };

  const ancho = media?.width ?? 100;
  const siguienteAncho = ANCHOS[(ANCHOS.indexOf(ancho) + 1) % ANCHOS.length] ?? 100;

  if (!media) {
    return (
      <div data-media-roto className="my-2 rounded-[6px] border border-dashed border-line px-3 py-2 text-[13px] text-fg-tenue">
        Este bloque quedó sin archivo.{" "}
        <button
          type="button"
          onClick={() => removeBlock(page.id, block.id)}
          className="text-accent hover:underline"
        >
          Quitarlo
        </button>
      </div>
    );
  }

  const pie = (media.caption ?? "").trim();
  const alt = (media.alt ?? "").trim() || pie || file?.name || NOMBRE_KIND[media.kind];

  return (
    <div
      data-media-bloque
      data-media-kind={media.kind}
      data-media-file={media.fileId}
      data-media-ancho-actual={ancho}
      className="group/media relative my-2 max-w-full rounded-[6px]"
      style={{ width: `${ancho}%` }}
    >
      {/* ------------------------------- controles ------------------------------ */}
      {/*
        `pointer-events-none` mientras está oculta: la barra flota sobre la esquina
        del bloque y, aunque no se ve, **se comía los clics** de lo que hubiera
        debajo —con un PDF, el botón de página siguiente quedaba inalcanzable—. Lo
        destapó la suite de la ola 50 al intentar pasar de página con un clic.
      */}
      <div
        className={cx(
          "pointer-events-none absolute right-1 z-10 flex items-center gap-0.5 rounded-[5px] border border-line bg-surface-pop px-1 py-0.5 opacity-0 shadow-sm transition-opacity",
          "group-hover/media:pointer-events-auto group-hover/media:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100",
          // en un PDF la barra de arriba tiene sus propios botones: estos se van abajo
          media.kind === "pdf" ? "-bottom-2" : "-top-2",
        )}
      >
        <button
          type="button"
          data-media-ancho
          onClick={() =>
            patchBlock(page.id, block.id, {
              media: { ...media, ...(siguienteAncho === 100 ? { width: undefined } : { width: siguienteAncho }) },
            })
          }
          className="rounded-[3px] px-1.5 py-0.5 text-[11.5px] tabular-nums text-fg-tenue hover:bg-surface-hover hover:text-fg"
          title={`Ancho ${ancho}% — pasar a ${siguienteAncho}%`}
        >
          {ancho}%
        </button>
        <button
          type="button"
          data-media-alt-btn
          onClick={() => setAltAbierto((v) => !v)}
          className={cx(
            "rounded-[3px] px-1.5 py-0.5 text-[11.5px] font-medium text-fg-tenue hover:bg-surface-hover hover:text-fg",
            altAbierto && "bg-surface-hover text-fg",
          )}
          title="Texto alternativo (lo que se lee si la imagen no carga)"
        >
          ALT
        </button>
        <button
          type="button"
          data-media-abrir
          onClick={() => setVisor(true)}
          className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
          title="Abrir en el visor"
        >
          <Icon name="download" size={13} />
        </button>
        <button
          type="button"
          data-media-quitar
          onClick={() => removeBlock(page.id, block.id)}
          className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-red-500"
          title="Quitar el bloque (el archivo queda en Archivos)"
        >
          <Icon name="trash" size={13} />
        </button>
      </div>

      {altAbierto && (
        <div className="mb-1 flex items-center gap-1.5 rounded-[5px] border border-line bg-surface-pop px-2 py-1">
          <label className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue" htmlFor={`alt-${block.id}`}>
            Alt
          </label>
          <input
            id={`alt-${block.id}`}
            data-media-alt
            defaultValue={media.alt ?? ""}
            maxLength={300}
            placeholder="Describí la imagen para quien no la ve"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const texto = e.currentTarget.value.trim().slice(0, 300);
              if (texto !== (media.alt ?? "")) {
                patchBlock(page.id, block.id, { media: { ...media, ...(texto ? { alt: texto } : { alt: undefined }) } });
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg/80 outline-none placeholder:text-fg/25"
          />
        </div>
      )}

      {/* -------------------------------- dibujo ------------------------------- */}
      {media.kind === "image" && (
        <figure className="m-0">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- la imagen es un blob local, no una ruta optimizable
            <img
              data-media-img
              src={url}
              alt={alt}
              draggable={false}
              onClick={() => setVisor(true)}
              className="w-full cursor-zoom-in rounded-[4px] border border-line object-contain"
            />
          ) : (
            <div
              className={cx(
                "flex h-[120px] items-center justify-center rounded-[4px] border border-line bg-surface-hover/50 text-[12.5px]",
                error ? "text-red-500" : "text-fg-tenue",
              )}
            >
              {error ? "El archivo no está disponible en este dispositivo." : "Cargando imagen…"}
            </div>
          )}
        </figure>
      )}

      {media.kind === "video" && (
        <div className="overflow-hidden rounded-[4px] border border-line bg-black/90">
          {url ? (
            <video data-media-video src={url} controls preload="metadata" className="w-full" />
          ) : (
            <div className="flex h-[120px] items-center justify-center text-[12.5px] text-white/50">
              {error ? "El video no está disponible en este dispositivo." : "Cargando video…"}
            </div>
          )}
        </div>
      )}

      {media.kind === "audio" && (
        <div className="flex items-center gap-2 rounded-[5px] border border-line bg-surface-hover/40 px-2.5 py-2">
          <Icon name="volume" size={15} className="shrink-0 text-fg-tenue" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-fg/80">{file?.name ?? alt}</span>
          {url ? (
            <audio data-media-audio src={url} controls preload="metadata" className="h-8 max-w-[240px]" />
          ) : (
            <span className="text-[12px] text-fg-tenue">{error ? "No disponible" : "Cargando…"}</span>
          )}
        </div>
      )}

      {media.kind === "pdf" && (
        <div data-pdf-bloque className="overflow-hidden rounded-[5px] border border-line bg-surface">
          {/* ------------------------------ barra ------------------------------ */}
          <div className="flex items-center gap-1 border-b border-line bg-surface-hover/40 px-2 py-1">
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] bg-[#eb5757]/12 text-[9px] font-bold text-[#eb5757]">
              PDF
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-fg/75">
              {file?.name ?? alt ?? "Documento"}
              {file ? <span className="text-fg-tenue"> · {pesoLegible(file.size)}</span> : null}
            </span>
            <button
              type="button"
              data-pdf-anterior
              aria-label="Página anterior"
              disabled={paginaPdf <= 1}
              onClick={() => setPaginaPdf((n) => Math.max(1, n - 1))}
              className={cx("rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg", paginaPdf <= 1 && "opacity-30")}
            >
              <Icon name="chevron-left" size={14} />
            </button>
            <span data-pdf-pagina className="min-w-[42px] text-center text-[12px] tabular-nums text-fg-tenue">
              {paginaPdf}
            </span>
            <button
              type="button"
              data-pdf-siguiente
              aria-label="Página siguiente"
              onClick={() => setPaginaPdf((n) => n + 1)}
              className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
            >
              <Icon name="chevron-right" size={14} />
            </button>
            <span className="mx-1 h-[14px] w-px bg-line" />
            <button
              type="button"
              data-pdf-alto
              aria-label="Cambiar el alto del visor"
              title="Alto del visor"
              onClick={() => setAltoPdf((h) => (h >= 900 ? 400 : h + 200))}
              className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
            >
              <Icon name="panel" size={14} />
            </button>
            {url && (
              /**
               * «Abrir en grande» abre el visor del modal, no una pestaña nueva.
               * Un `target="_blank"` con un `blob:` lo bloquea Chromium (y Electron
               * directamente cancela la navegación), así que prometer una pestaña
               * habría sido un botón que no hace nada: lo comprobó la suite.
               */
              <button
                type="button"
                data-pdf-abrir
                onClick={() => setVisor(true)}
                title="Abrir el PDF en grande"
                aria-label="Abrir el PDF en grande"
                className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
              >
                <Icon name="zoom" size={14} />
              </button>
            )}
            {url && (
              <a
                data-pdf-descargar
                href={url}
                download={file?.name ?? "documento.pdf"}
                title="Descargar el PDF"
                className="rounded-[3px] p-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
              >
                <Icon name="download" size={14} />
              </a>
            )}
          </div>

          {/* ------------------------------ dibujo ----------------------------- */}
          {url ? (
            <>
              <iframe
                data-pdf-visor
                title={file?.name ?? "Documento PDF"}
                src={`${url}#page=${paginaPdf}&view=FitH`}
                style={{ height: altoPdf }}
                onError={() => setPdfSinVisor(true)}
                className="w-full border-0 bg-white"
              />
              {(!visorDelSistema || pdfSinVisor) && (
                <div data-pdf-sin-visor className="border-t border-line bg-[#fef7e6] px-2 py-1.5 text-[12px] text-[#8a6d1f]">
                  Este navegador no tiene visor de PDF: el recuadro va a quedar en blanco. El archivo está
                  entero —usá el botón de la lupa («abrir en grande») o el de descarga, acá arriba a la
                  derecha—. En la app de escritorio y en Chrome, Edge, Firefox y Safari se dibuja solo.
                </div>
              )}
            </>
          ) : (
            <div className={cx("flex h-[120px] items-center justify-center text-[12.5px]", error ? "text-red-500" : "text-fg-tenue")}>
              {error ? "El PDF no está disponible en este dispositivo." : "Abriendo el PDF…"}
            </div>
          )}
          <div className="border-t border-line bg-surface-hover/30 px-2 py-1 text-[11.5px] text-fg-tenue">
            Lo dibuja el visor del navegador: buscá y hacé zoom desde ahí. La app no lee el texto del
            PDF, así que no entra en la búsqueda del workspace.
          </div>
        </div>
      )}

      {media.kind === "file" && (
        <button
          type="button"
          data-media-archivo
          onClick={() => setVisor(true)}
          className="flex w-full items-center gap-2.5 rounded-[5px] border border-line bg-surface-hover/40 px-2.5 py-2 text-left hover:bg-surface-hover"
        >
          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[4px] border border-line bg-surface text-fg-tenue">
            <Icon name="file" size={15} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] text-fg/85">{file?.name ?? alt}</span>
            <span className="block text-[11.5px] text-fg-tenue">
              {file ? pesoLegible(file.size) : "Archivo no disponible"}
            </span>
          </span>
          <Icon name="download" size={14} className="shrink-0 text-fg-tenue" />
        </button>
      )}

      {/* -------------------------------- subtítulo ----------------------------- */}
      <div
        ref={captionRef}
        data-media-caption
        role="textbox"
        aria-label="Subtítulo del archivo"
        tabIndex={0}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-placeholder="Escribí un subtítulo"
        onBlur={guardarCaption}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.currentTarget as HTMLDivElement).blur();
          }
          if (e.key === "Escape") {
            const el = e.currentTarget as HTMLDivElement;
            el.textContent = media.caption ?? "";
            el.blur();
          }
        }}
        onPaste={(e) => {
          // el pie es texto, no marcado: pegar HTML acá dejaría estilos sueltos
          e.preventDefault();
          const texto = e.clipboardData.getData("text/plain").replace(/\s+/g, " ").slice(0, 500);
          document.execCommand("insertText", false, texto);
        }}
        className={cx(
          "media-caption mt-1 min-w-0 rounded-[3px] text-[12.5px] leading-[1.5] text-fg-tenue outline-none",
          "empty:before:content-[attr(data-placeholder)] empty:before:text-fg/25",
          "focus:bg-surface-hover/60 focus:text-fg/80",
        )}
      />

      {visor && <FilePreview fileId={media.fileId} onClose={() => setVisor(false)} />}
    </div>
  );
}

/** Texto que representa al bloque en exportaciones y lectura en voz alta. */
export const textoPlanoMedia = (block: Block, nombre: string) => textoDeMedia(block.media, nombre);
