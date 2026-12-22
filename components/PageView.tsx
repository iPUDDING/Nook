"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DatabaseView from "./Database";
import FolderView from "./FolderView";
import Editor from "./Editor";
import FindBar from "./FindBar";
import Icon from "./Icon";
import IconPicker from "./IconPicker";
import PageIcon from "./PageIcon";
import VerificacionPagina from "./VerificacionPagina";
import { MenuItem, MenuSeparator, Popover } from "./ui";
import { clampZoom, requestBlockFocus, useStore } from "@/lib/store";
import { NIVEL_ACCESO_LABEL, nivelDe, soloLecturaPorAcceso } from "@/lib/acceso";
import { countChars, countWords, estimateMinutes, htmlToText } from "@/lib/speech";
import type { Page } from "@/lib/types";
import { COVERS, MAX_PORTADA, cubiertaCss, cx, relativeTime, visibleBlocks, POS_PORTADA } from "@/lib/utils";
import { backlinksDe } from "@/lib/backlinks";

function CoverPicker({
  open,
  onClose,
  onPick,
  onRemove,
  cover,
  pos,
  onPos,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
  onRemove: () => void;
  cover: string | null;
  pos: number;
  onPos: (n: number) => void;
}) {
  const esImagen = !!cover && (cover.startsWith("img:") || cover.startsWith("url:"));
  /**
   * El botón que abre este panel vive pegado al borde derecho de la portada, así
   * que el panel abre hacia la izquierda: con `left-0` se salía de la ventana y
   * dejaba el encuadre y el campo de URL fuera de alcance.
   */
  return (
    <Popover open={open} onClose={onClose} width={288} align="end" className="max-h-[min(80vh,560px)] p-2">
      {/*
        Encuadre de la foto (informe #12): una imagen apaisada recortada a 180 px
        suele cortar la cara. El control aparece sólo con imagen: un degradado no se
        recorta.
      */}
      {esImagen && (
        <>
          <div className="px-1 pb-2">
            <div className="mb-1 flex items-center justify-between text-[12px] text-fg-tenue">
              <span>Encuadre</span>
              <span data-cover-pos-valor className="tabular-nums text-fg-tenue">
                {pos}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pos}
              data-cover-pos
              onChange={(e) => onPos(Number(e.target.value))}
              className="w-full accent-accent"
            />
            <p className="mt-1 text-[11px] leading-[1.35] text-fg-tenue">
              Arriba muestra el cielo; abajo, el piso.
            </p>
          </div>
        </>
      )}
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Degradados</div>
      <div className="grid max-h-[136px] grid-cols-3 gap-1.5 overflow-y-auto">
        {COVERS.filter((c) => c.grupo !== "patron").map((c) => (
          <button
            key={c.id}
            type="button"
            data-cover-galeria={c.id}
            onClick={() => {
              onPick(c.id);
              onClose();
            }}
            className="h-[44px] rounded-[4px] ring-1 ring-inset ring-black/5 transition-transform hover:scale-[1.03]"
            style={{ background: c.css }}
            title={c.name}
          />
        ))}
      </div>
      {/* patrones: SVG adentro de la hoja, sin un solo pedido de red */}
      <div className="mb-1.5 mt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Patrones</div>
      <div className="grid grid-cols-3 gap-1.5">
        {COVERS.filter((c) => c.grupo === "patron").map((c) => (
          <button
            key={c.id}
            type="button"
            data-cover-galeria={c.id}
            onClick={() => {
              onPick(c.id);
              onClose();
            }}
            className="h-[44px] rounded-[4px] ring-1 ring-inset ring-black/5 transition-transform hover:scale-[1.03]"
            style={{ background: c.css }}
            title={c.name}
          />
        ))}
      </div>
      <MenuSeparator />
      {/**
       * Imagen propia (informe #12): se guarda **dentro** del workspace como data
       * URL —la app no tiene servidor al que subirla— y por eso hay tope de
       * tamaño: una foto de 8 MB en `localStorage` rompe el workspace entero.
       */}
      <div className="px-1 pb-1">
        <label className="block cursor-pointer rounded-[3px] px-1 py-1 text-[12.5px] text-fg/70 hover:bg-surface-hover">
          Subir una imagen…
          <input
            type="file"
            accept="image/*"
            data-cover-archivo
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > MAX_PORTADA) {
                alert(`"${file.name}" pasa de 1,5 MB. Una portada más chica entra sin llenar el workspace.`);
                return;
              }
              const lector = new FileReader();
              lector.onload = () => {
                const src = String(lector.result ?? "");
                if (!src.startsWith("data:image/")) return;
                onPick(`img:${src}`);
                onClose();
              };
              lector.readAsDataURL(file);
            }}
          />
        </label>
        <input
          data-cover-url
          placeholder="…o pegá una URL de imagen"
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            const valor = (e.target as HTMLInputElement).value.trim();
            if (!/^https?:\/\//i.test(valor)) return;
            onPick(`url:${valor}`);
            onClose();
          }}
          className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
      </div>
      <MenuSeparator />
      <MenuItem icon={<Icon name="x" size={14} />} onClick={() => { onRemove(); onClose(); }}>
        Quitar portada
      </MenuItem>
    </Popover>
  );
}

export default function PageView({ page }: { page: Page }) {
  const updatePage = useStore((s) => s.updatePage);
  const pages = useStore((s) => s.pages);
  const selectPage = useStore((s) => s.selectPage);
  const zoom = useStore((s) => s.zoom);
  const setZoom = useStore((s) => s.setZoom);
  const toggleLock = useStore((s) => s.toggleLock);
  const teams = useStore((s) => s.teams);
  const yoId = useStore((s) => s.yoId);
  const fullWidth = useStore((s) => s.fullWidth);

  /** estadísticas del documento: lo que el visor original muestra en el índice */
  const stats = useMemo(() => {
    const text = visibleBlocks(page.blocks)
      // el pie de una imagen es texto de la página: cuenta como palabra
      .map((b) => (b.type === "media" ? (b.media?.caption ?? "") : htmlToText(b.html)))
      .join(" ");
    const words = countWords(text);
    return { words, chars: countChars(text), minutes: estimateMinutes(words) };
  }, [page.blocks]);
  const [iconOpen, setIconOpen] = useState(false);
  /** el aviso con el porcentaje aparece al cambiar el zoom y se va solo */
  const [avisoZoom, setAvisoZoom] = useState(false);
  /** buscar y reemplazar dentro de la página corta largo y no depende del navegador */
  const [findOpen, setFindOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);

  /**
   * Contador de la selección.
   *
   * Pedido recurrente en las apps del rubro: «¿cuántas palabras acabo de
   * seleccionar?». Se escucha `selectionchange` —cubre mouse, teclado y las
   * selecciones que hace el navegador al buscar— y sólo se muestra si la
   * selección vive dentro del contenido de la página: en la barra lateral no
   * aparece.
   */
  const [seleccion, setSeleccion] = useState<{ palabras: number; caracteres: number } | null>(null);

  useEffect(() => {
    const actualizar = () => {
      const sel = window.getSelection();
      const texto = sel?.toString() ?? "";
      if (!sel || sel.rangeCount === 0 || !texto.trim()) {
        setSeleccion(null);
        return;
      }
      const nodo = sel.getRangeAt(0).commonAncestorContainer;
      const el = nodo.nodeType === Node.ELEMENT_NODE ? (nodo as Element) : nodo.parentElement;
      if (!el?.closest?.("[data-zoom-scope]")) {
        setSeleccion(null);
        return;
      }
      setSeleccion({ palabras: countWords(texto), caracteres: countChars(texto) });
    };
    document.addEventListener("selectionchange", actualizar);
    return () => document.removeEventListener("selectionchange", actualizar);
  }, []);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  // textarea que crece con el contenido, como el título del original
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [page.title, page.id, fullWidth]);

  /**
   * Backlinks: quién enlaza a esta página.
   *
   * Se calculan leyendo las demás (ver `lib/backlinks.ts`): no hay índice que
   * mantener, así que borrar el enlace en el documento borra el backlink. El
   * barrido se corta enseguida en las páginas sin enlaces (`includes("?p=")`),
   * así que el costo es despreciable incluso mientras se escribe.
   */
  const backlinks = useMemo(() => backlinksDe(pages, page.id), [pages, page.id]);

  const cover = cubiertaCss(page.cover, page.coverPos ?? POS_PORTADA);
  /**
   * Sólo lectura por **dos** motivos distintos (informes #28 y #47): el bloqueo de
   * la página y el nivel de acceso del miembro activo. Los dos impiden escribir;
   * la franja explica cuál es, porque el arreglo es distinto —desbloquear o pedir
   * acceso—.
   */
  const bloqueada = !!page.locked;
  const porAcceso = soloLecturaPorAcceso(page, teams, yoId);
  const locked = bloqueada || porAcceso;

  /**
   * Zoom con la rueda: Ctrl/⌘ + rueda sobre el contenido, como en cualquier
   * navegador. Sin el modificador la rueda sigue desplazando, que es lo que hace
   * el 99 % de las veces.
   *
   * El listener es nativo y no pasivo porque hay que frenar el zoom propio del
   * navegador (`preventDefault`) — con `onWheel` de React, que es pasivo, el
   * navegador agranda toda la interfaz y no se puede evitar.
   */
  useEffect(() => {
    let ultimo = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const destino = e.target as HTMLElement | null;
      if (!destino?.closest?.("[data-zoom-scope]")) return;
      // un visor con zoom propio (la imagen de un adjunto) vive dentro de este
      // alcance: si no se descarta, el mismo Ctrl+rueda agranda las dos cosas
      if (destino.closest?.("[data-zoom-propio]")) return;
      e.preventDefault();
      const ahora = Date.now();
      // un trackpad manda decenas de eventos por gesto: sin freno, un pellizco
      // salta del 50 al 200 %
      if (ahora - ultimo < 90) return;
      ultimo = ahora;
      const actual = useStore.getState().zoom;
      setZoom(clampZoom(actual + (e.deltaY < 0 ? 10 : -10)));
      setAvisoZoom(true);
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [setZoom]);

  // el aviso se apaga solo
  useEffect(() => {
    if (!avisoZoom) return;
    const t = window.setTimeout(() => setAvisoZoom(false), 1200);
    return () => window.clearTimeout(t);
  }, [avisoZoom, zoom]);

  // ⌘F / Ctrl+F abre la búsqueda de la página en lugar del buscar del navegador
  const puedeBuscar = !page.database && !page.isFolder;
  useEffect(() => {
    if (!puedeBuscar) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [puedeBuscar]);

  // cambiar de página cierra la barra: buscaría en la anterior
  useEffect(() => {
    setFindOpen(false);
  }, [page.id]);

  return (
    <>
      {findOpen && puedeBuscar && <FindBar page={page} onClose={() => setFindOpen(false)} />}
      {(avisoZoom || zoom !== 100) && (
        <div
          data-zoom-chip
          data-zoom-value={zoom}
          className={cx(
            "fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full border border-line px-2.5 py-1 text-[12px] tabular-nums shadow-sm transition-opacity",
            avisoZoom ? "opacity-100" : "opacity-0",
            "bg-surface text-fg/70",
          )}
        >
          <span className="font-medium">{zoom}%</span>
          <button
            type="button"
            data-zoom-reset
            onClick={() => setZoom(100)}
            className="ml-2 text-fg-tenue hover:text-fg/80"
          >
            restablecer
          </button>
        </div>
      )}
      <div
        className="relative min-h-full"
        data-zoom-scope
        data-page-zoom={zoom}
        style={{ zoom: zoom / 100 }}
      >
      {/* ------------------------------- portada ------------------------------ */}
      {cover ? (
        <div
          className="group/cover relative h-[180px] w-full"
          style={{ background: cover }}
          data-portada
        >
          <div className="reading-hide absolute bottom-2 right-3 flex gap-1 opacity-0 transition-opacity group-hover/cover:opacity-100">
            <div className="relative">
              <button
                type="button"
                onClick={() => setCoverOpen(true)}
                className="rounded-[4px] bg-black/35 px-2 py-1 text-[12px] font-medium text-white backdrop-blur hover:bg-black/50"
              >
                Cambiar portada
              </button>
              <CoverPicker
                open={coverOpen}
                onClose={() => setCoverOpen(false)}
                onPick={(id) => updatePage(page.id, { cover: id })}
                onRemove={() => updatePage(page.id, { cover: null, coverPos: undefined })}
                cover={page.cover}
                pos={page.coverPos ?? POS_PORTADA}
                onPos={(n) => updatePage(page.id, { coverPos: n })}
              />
            </div>
            <button
              type="button"
              onClick={() => updatePage(page.id, { cover: null })}
              className="rounded-[4px] bg-black/35 px-2 py-1 text-[12px] font-medium text-white backdrop-blur hover:bg-black/50"
            >
              Quitar
            </button>
          </div>
        </div>
      ) : null}

      <div
        /*
          La tipografía se aplica acá y no en cada bloque: los bloques no fijan
          familia tipográfica (sólo el de código, que debe quedar mono), así que
          basta con cambiar la del contenedor.
        */
        data-tipografia={page.font ?? "default"}
        data-texto-chico={page.textoChico ? "true" : undefined}
        /*
          «Texto pequeño» baja el cuerpo un 14 % sin tocar el zoom ni la escala de
          lectura: las tres cosas se multiplican en el `font-size` del editor.
        */
        style={page.textoChico ? ({ "--texto-escala": "0.86" } as React.CSSProperties) : undefined}
        className={cx(
          "mx-auto w-full px-6 sm:px-12",
          page.font === "serif" && "font-serif",
          page.font === "mono" && "font-mono",
          // Las páginas con base de datos necesitan más ancho: la tabla tiene 8
          // columnas y el board muestra 4 columnas fijas de 248px.
          fullWidth || page.database ? "max-w-full" : "max-w-[820px]",
          page.database && !fullWidth ? "lg:max-w-[1180px]" : "",
          cover ? "pt-0" : "pt-10",
        )}
      >
        {/* -------------------------------- icono ------------------------------- */}
        <div className={cx("relative", cover ? "-mt-[34px]" : "")}>
          {page.icon ? (
            <div className="group/icon relative inline-block">
              <button
                type="button"
                onClick={() => setIconOpen((v) => !v)}
                className="rounded-[6px] px-1 transition-colors hover:bg-surface-hover"
                aria-label="Cambiar icono"
              >
                <PageIcon icon={page.icon} size={62} />
              </button>
              <IconPicker
                open={iconOpen}
                onClose={() => setIconOpen(false)}
                onPick={(e) => updatePage(page.id, { icon: e })}
                onRemove={() => updatePage(page.id, { icon: null })}
              />
            </div>
          ) : (
            <div className="reading-hide mb-1 flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/page:opacity-100 [div:hover>&]:opacity-100">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIconOpen((v) => !v)}
                  className="toolbar-btn text-[13px] text-fg-tenue"
                >
                  😀 Agregar icono
                </button>
                <IconPicker
                  open={iconOpen}
                  onClose={() => setIconOpen(false)}
                  onPick={(e) => updatePage(page.id, { icon: e })}
                  onRemove={() => updatePage(page.id, { icon: null })}
                />
              </div>
              {!page.cover && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setCoverOpen((v) => !v)}
                    className="toolbar-btn text-[13px] text-fg-tenue"
                  >
                    🖼️ Agregar portada
                  </button>
                  <CoverPicker
                    open={coverOpen}
                    onClose={() => setCoverOpen(false)}
                    onPick={(id) => updatePage(page.id, { cover: id })}
                    onRemove={() => updatePage(page.id, { cover: null, coverPos: undefined })}
                    cover={page.cover}
                    pos={page.coverPos ?? POS_PORTADA}
                    onPos={(n) => updatePage(page.id, { coverPos: n })}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* -------------------------------- título ------------------------------ */}
        {/*
          El título se edita con un <textarea>, así que la página no tenía ningún
          <h1> y un lector de pantalla no podía saltar al encabezado. Este h1 es
          sólo para lectores: repite el título y no ocupa lugar en pantalla.
        */}
        <h1 className="sr-only">{page.title || "Página sin título"}</h1>
        <textarea
          ref={titleRef}
          key={page.id}
          data-tts-title
          rows={1}
          readOnly={locked}
          defaultValue={page.title}
          placeholder="Sin título"
          spellCheck={false}
          onChange={(e) => updatePage(page.id, { title: e.target.value.replace(/\n/g, "") })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const first = page.blocks[0];
              if (first) requestBlockFocus(first.id, "end");
            }
          }}
          className="mt-1 w-full resize-none overflow-hidden bg-transparent text-[40px] font-bold leading-[1.15] tracking-[-0.02em] text-fg outline-none placeholder:text-fg/20"
        />

        {/* el tilde azul de la wiki: quién verificó esta página y hasta cuándo */}
        {!page.isFolder && !page.database && <VerificacionPagina page={page} />}

        {porAcceso && (
          <div
            data-acceso-badge
            data-acceso-nivel={nivelDe(page, teams)}
            className="mb-1 mt-1 flex items-center gap-2 rounded-[5px] border border-line bg-surface-hover/60 px-2.5 py-1.5 text-[12.5px] text-fg-tenue"
          >
            <Icon name="lock" size={13} className="shrink-0 text-fg-tenue" />
            <span>
              Sólo lectura: tu acceso a esta página es «{NIVEL_ACCESO_LABEL[nivelDe(page, teams)]}».
            </span>
          </div>
        )}

        {bloqueada && (
          <div
            data-lock-badge
            className="mb-1 mt-1 flex items-center gap-2 rounded-[5px] border border-line bg-surface-hover/60 px-2.5 py-1.5 text-[12.5px] text-fg-tenue"
          >
            <Icon name="lock" size={13} className="shrink-0 text-fg-tenue" />
            <span>
              Página bloqueada. No se puede editar hasta desbloquearla.
            </span>
            <button
              type="button"
              data-lock-toggle
              onClick={() => toggleLock(page.id)}
              className="ml-auto shrink-0 rounded-[4px] px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-surface-hover"
            >
              Desbloquear <kbd className="ml-1 text-fg-tenue">⌘⇧B</kbd>
            </button>
          </div>
        )}

        {/* ------------------------------- contenido ---------------------------- */}
        {/* `inert` corta teclado, clic y foco de todo el contenido de una vez */}
        <div className="mt-1" inert={locked}>
          {page.isFolder ? (
            <FolderView key={page.id} page={page} />
          ) : page.database ? (
            <DatabaseView page={page} />
          ) : (
            <Editor key={page.id} page={page} />
          )}
        </div>

        {/* ------------------------------ backlinks ----------------------------- */}
        {backlinks.length > 0 && (
          <section data-backlinks className="mb-2 mt-8 border-t border-line pt-3">
            <h2 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-fg-tenue">
              <Icon name="link" size={12} />
              Vinculado desde
              <span data-backlinks-cuenta className="tabular-nums text-fg-tenue">
                {backlinks.length}
              </span>
            </h2>
            <ul className="flex flex-col">
              {backlinks.map((origen) => (
                <li key={origen.id}>
                  <button
                    type="button"
                    data-backlink={origen.id}
                    onClick={() => selectPage(origen.id)}
                    className="flex w-full items-center gap-2 rounded-[4px] px-1.5 py-1 text-left text-[13.5px] text-fg/80 hover:bg-surface-hover"
                  >
                    <PageIcon icon={origen.icon} size={15} />
                    <span className="min-w-0 flex-1 truncate">{origen.title || "Sin título"}</span>
                    {origen.database && <span className="shrink-0 text-[11px] text-fg-tenue">base</span>}
                    {origen.isFolder && <span className="shrink-0 text-[11px] text-fg-tenue">carpeta</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ------------------------------- footer ------------------------------- */}
        <div className="mb-24 mt-10 flex items-center gap-2 border-t border-line pt-3 text-[12px] text-fg-tenue">
          <Icon name="clock" size={13} />
          <span>Editado {relativeTime(page.updatedAt)}</span>
          <span>·</span>
          <span>{page.blocks.length} bloques</span>
          <span>·</span>
          <span>{page.database ? `${page.database.rows.length} filas` : `${stats.words} palabras`}</span>
          {!page.database && (
            <>
              <span>·</span>
              <span>{stats.minutes} min de lectura</span>
            </>
          )}
        </div>
      </div>
      </div>

      {seleccion && (
        <div
          data-seleccion
          data-seleccion-palabras={seleccion.palabras}
          className="pointer-events-none fixed bottom-6 right-6 z-40 flex items-center gap-1.5 rounded-[6px] border border-line bg-surface px-2.5 py-1.5 text-[12px] text-fg/70 shadow-lg"
        >
          <Icon name="type" size={12} className="text-fg-tenue" />
          <span className="tabular-nums">
            {seleccion.palabras} {seleccion.palabras === 1 ? "palabra" : "palabras"}
          </span>
          <span className="text-fg/25">·</span>
          <span className="tabular-nums text-fg-tenue">{seleccion.caracteres} caracteres</span>
        </div>
      )}
    </>
  );
}
