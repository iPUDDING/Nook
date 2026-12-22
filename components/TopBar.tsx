"use client";

import { useState } from "react";
import Icon from "./Icon";
import PageIcon from "./PageIcon";
import { usePomodoro } from "./pomodoro/Pomodoro";
import { useReadAloud } from "./tts/useReadAloud";
import { MenuItem, MenuSeparator, Popover } from "./ui";
import { pageToHtml, pageToMarkdown, resolverSincronizados } from "@/lib/markdown";
import { nombresDe, opcionesExport } from "@/lib/media";
import { imprimirDocumento } from "@/lib/print";
import { useHistorial, useStore } from "@/lib/store";
import {
  ancestorsOf,
  copiarTexto,
  cx,
  downloadFile,
  enlaceDePagina,
  relativeTime,
  safeFileName,
  visibleBlocks,
} from "@/lib/utils";

export default function TopBar() {
  const pages = useStore((s) => s.pages);
  const page = useStore((s) => s.pages[s.selectedId]);
  const comentariosOpen = useStore((s) => s.comentariosOpen);
  /** hilos sin resolver de la página abierta: es lo que muestra el contador */
  const abiertos = (page?.comentarios ?? []).filter((c) => !c.resuelto).length;
  const files = useStore((s) => s.files);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const setUI = useStore((s) => s.setUI);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const fullWidth = useStore((s) => s.fullWidth);
  const setPageFont = useStore((s) => s.setPageFont);
  const updatePage = useStore((s) => s.updatePage);
  const zoom = useStore((s) => s.zoom);
  /**
   * Los dos contadores del historial viven en un store chico aparte (`useHistorial`):
   * así un cambio de contador no vuelve a pasar por la suscripción que anota los
   * pasos, que sería una recursión en cada tecla.
   */
  const pasos = useHistorial((s) => s.pasos);
  const rehacer = useHistorial((s) => s.rehacer);
  const outlineOpen = useStore((s) => s.outlineOpen);
  const setZoom = useStore((s) => s.setZoom);
  const toggleFullWidth = useStore((s) => s.toggleFullWidth);
  const selectPage = useStore((s) => s.selectPage);
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const trashPage = useStore((s) => s.trashPage);
  const duplicatePage = useStore((s) => s.duplicatePage);
  const reading = useStore((s) => s.reading);
  const setReading = useStore((s) => s.setReading);

  const { speech, readPage, readSelection, toggleRead } = useReadAloud();
  const pomodoro = usePomodoro();

  const [moreOpen, setMoreOpen] = useState(false);

  if (!page) return null;
  const trail = ancestorsOf(pages, page.id);

  return (
    <header
      className={cx(
        "sticky top-0 z-30 flex h-[45px] shrink-0 items-center gap-1 bg-surface/85 px-3 backdrop-blur-md",
        "supports-[backdrop-filter]:bg-surface/70",
      )}
    >
      {/* toggle de sidebar cuando está colapsada */}
      {!sidebarOpen && (
        <button type="button" aria-label="Abrir barra lateral" onClick={toggleSidebar} className="icon-btn">
          <Icon name="panel" size={17} />
        </button>
      )}

      {/* breadcrumbs */}
      <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden text-[14px]">
        {trail.map((a) => (
          <span key={a.id} className="flex min-w-0 items-center">
            <button
              type="button"
              onClick={() => selectPage(a.id)}
              className="max-w-[160px] truncate rounded-[3px] px-1.5 py-1 text-fg-tenue transition-colors hover:bg-surface-hover hover:text-fg"
            >
              {a.icon ? <PageIcon icon={a.icon} size={13} className="mr-1" /> : null}
              {a.title || "Sin título"}
            </button>
            <span className="px-0.5 text-fg/25">/</span>
          </span>
        ))}
        <button
          type="button"
          className="max-w-[220px] truncate rounded-[3px] px-1.5 py-1 text-fg/90 transition-colors hover:bg-surface-hover"
        >
          {page.icon ? <PageIcon icon={page.icon} size={13} className="mr-1" /> : null}
          {page.title || "Sin título"}
        </button>
      </nav>

      {/* acciones */}
      <div className="flex shrink-0 items-center gap-0.5">
        <span className="mr-1 hidden text-[13px] text-fg-tenue sm:inline">{relativeTime(page.updatedAt)}</span>

        {/* lectura, foco y productividad */}
        <div className="mr-1 flex items-center gap-0.5 rounded-[6px] bg-fg/[0.035] p-0.5">
          <button
            type="button"
            onClick={toggleRead}
            title={speech.status === "idle" ? "Leer la página en voz alta (⌘⇧R)" : "Pausar o reanudar (Espacio)"}
            aria-label={speech.status === "idle" ? "Leer la página en voz alta" : "Pausar o reanudar la lectura"}
            className={cx(
              "icon-btn",
              speech.status !== "idle" && "bg-accent/12 text-accent hover:text-accent",
            )}
          >
            <Icon name={speech.status === "playing" ? "pause" : "play"} size={15} strokeWidth={0} />
          </button>
          <button
            type="button"
            onClick={() => setReading({ mode: !reading.mode })}
            title="Modo lectura (⌘⇧E)"
            aria-label="Alternar modo lectura"
            className={cx("icon-btn", reading.mode && "bg-accent/12 text-accent hover:text-accent")}
          >
            <Icon name="book" size={16} />
          </button>
          <button
            type="button"
            data-outline-toggle
            onClick={() => setUI({ outlineOpen: !useStore.getState().outlineOpen })}
            title="Índice de la página (⌘⇧O)"
            aria-label="Índice de la página"
            className={cx("icon-btn", outlineOpen && "bg-accent/12 text-accent hover:text-accent")}
          >
            <Icon name="list" size={16} />
          </button>
          <button
            type="button"
            onClick={() => setUI({ mindmapOpen: true })}
            title="Mapa mental de la página (⌘⇧M)"
            aria-label="Abrir mapa mental"
            className="icon-btn"
          >
            <Icon name="mindmap" size={16} />
          </button>
          <button
            type="button"
            onClick={() => pomodoro.setPanelOpen(!pomodoro.panelOpen)}
            title="Pomodoro (⌘⇧P)"
            aria-label="Abrir Pomodoro"
            className={cx(
              "icon-btn tabular-nums",
              pomodoro.running && "bg-[#eb5757]/12 text-[#eb5757] hover:text-[#eb5757]",
            )}
          >
            <Icon name="timer" size={16} />
          </button>
        </div>

        {/* ------------------- deshacer / rehacer (ola 47) ------------------- */}
        <div className="mr-1 flex items-center gap-0.5" data-historial-botones>
          <button
            type="button"
            data-deshacer
            aria-label="Deshacer"
            title={pasos > 0 ? `Deshacer (⌘Z) · ${pasos} paso${pasos === 1 ? "" : "s"}` : "Nada para deshacer todavía"}
            disabled={pasos === 0}
            onClick={() => useStore.getState().deshacer()}
            className={cx(
              "icon-btn",
              pasos === 0 && "cursor-default opacity-30 hover:bg-transparent",
            )}
          >
            <Icon name="deshacer" size={16} />
          </button>
          <button
            type="button"
            data-rehacer
            aria-label="Rehacer"
            title={rehacer > 0 ? "Rehacer (⌘⇧Z)" : "Nada para rehacer"}
            disabled={rehacer === 0}
            onClick={() => useStore.getState().rehacer()}
            className={cx(
              "icon-btn",
              rehacer === 0 && "cursor-default opacity-30 hover:bg-transparent",
            )}
          >
            <Icon name="rehacer" size={16} />
          </button>
        </div>

        {zoom !== 100 && (
          <button
            type="button"
            data-zoom-badge
            onClick={() => setZoom(100)}
            title="Volver al tamaño normal (⌘0)"
            className="mr-1 flex h-[26px] items-center gap-1 rounded-[4px] border border-line px-1.5 text-[12px] tabular-nums text-fg-tenue hover:bg-surface-hover hover:text-fg"
          >
            <Icon name="zoom" size={12} />
            {zoom}%
          </button>
        )}

        {/* comentarios (informe #44): el contador cuenta los hilos sin resolver */}
        <button
          type="button"
          data-comentarios-btn
          aria-label="Comentarios"
          title="Comentarios"
          onClick={() => setUI({ comentariosOpen: !comentariosOpen, comentarioAncla: null })}
          className="icon-btn relative"
        >
          <Icon name="comment" size={15} className={comentariosOpen ? "text-accent" : undefined} />
          {abiertos > 0 && (
            <span
              data-comentarios-badge
              className="absolute -right-[2px] -top-[1px] flex h-[13px] min-w-[13px] items-center justify-center rounded-full bg-accent px-[3px] text-[9px] font-semibold leading-none text-white"
            >
              {abiertos}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setUI({ shareOpen: true })}
          className="mr-1 hidden h-[28px] items-center rounded-[4px] px-2 text-[14px] font-medium text-fg/75 transition-colors hover:bg-surface-hover hover:text-fg sm:inline-flex"
        >
          Compartir
        </button>

        {/*
          Este botón es el acceso a «Compartir» en pantallas angostas (el botón de
          texto de al lado se oculta con `sm:inline-flex`). Antes tenía el icono de
          comentario y `aria-label="Comentarios"`, así que anunciaba una función
          que no existe; ahora dice lo que hace.
        */}
        <button type="button" aria-label="Compartir" onClick={() => setUI({ shareOpen: true })} className="icon-btn">
          <Icon name="share" size={17} />
        </button>

        <button
          type="button"
          aria-label={page.favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
          onClick={() => toggleFavorite(page.id)}
          className={cx("icon-btn", page.favorite && "text-[#f5b400] hover:text-[#f5b400]")}
        >
          <Icon name={page.favorite ? "star-filled" : "star"} size={17} />
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label="Más"
            onClick={() => setMoreOpen((v) => !v)}
            className="icon-btn"
          >
            <Icon name="dots" size={18} />
          </button>
          <Popover open={moreOpen} onClose={() => setMoreOpen(false)} align="end" width={252}>
            <MenuItem icon={<Icon name={page.favorite ? "star-filled" : "star"} size={15} />} onClick={() => { toggleFavorite(page.id); setMoreOpen(false); }}>
              {page.favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
            </MenuItem>
            <MenuItem icon={<Icon name="link" size={15} />} onClick={() => { void copiarTexto(enlaceDePagina(page.id)); setMoreOpen(false); }}>
              Copiar enlace
            </MenuItem>
            <MenuItem icon={<Icon name="copy" size={15} />} onClick={() => { duplicatePage(page.id); setMoreOpen(false); }}>
              Duplicar
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Icon name="play" size={15} />} onClick={() => { readPage(page.id); setMoreOpen(false); }}>
              Leer en voz alta
            </MenuItem>
            <MenuItem
              icon={<Icon name="volume" size={15} />}
              disabled={!(typeof window !== "undefined" && window.getSelection()?.toString().trim())}
              onClick={() => {
                if (!readSelection()) readPage(page.id);
                setMoreOpen(false);
              }}
            >
              Leer la selección
            </MenuItem>
            <MenuItem icon={<Icon name="mindmap" size={15} />} onClick={() => { setUI({ mindmapOpen: true }); setMoreOpen(false); }}>
              Mapa mental
            </MenuItem>
            <MenuItem
              icon={<Icon name="clock" size={15} />}
              onClick={() => { setUI({ historyOpen: true }); setMoreOpen(false); }}
            >
              Historial de versiones
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              icon={<Icon name="download" size={15} />}
              onClick={() => {
                const bloques = visibleBlocks(page.blocks);
                downloadFile(
                  safeFileName(page.title || "pagina", "md"),
                  new Blob([pageToMarkdown(page.title, bloques, {
                  nombres: nombresDe(bloques, files),
                  sincronizado: resolverSincronizados(pages),
                })], {
                    type: "text/markdown;charset=utf-8",
                  }),
                );
                setMoreOpen(false);
              }}
            >
              Exportar Markdown
            </MenuItem>
            <MenuItem
              icon={<Icon name="download" size={15} />}
              onClick={() => {
                /**
                 * El HTML se lleva las imágenes embebidas (`data:` URI): es el
                 * formato para guardar o imprimir, y un archivo con huecos no
                 * sirve para eso. La lectura de los bytes es asíncrona, así que
                 * el archivo se arma en una promesa; si algo falla, se exporta
                 * igual con la ficha del adjunto.
                 */
                const bloques = visibleBlocks(page.blocks);
                const nombre = safeFileName(page.title || "pagina", "html");
                setMoreOpen(false);
                void opcionesExport(bloques, files)
                  .catch(() => ({ nombres: nombresDe(bloques, files), datos: {} }))
                  .then((opts) => {
                    downloadFile(
                      nombre,
                      new Blob([pageToHtml(page.title, bloques, { ...opts, sincronizado: resolverSincronizados(pages) })], { type: "text/html;charset=utf-8" }),
                    );
                  });
              }}
            >
              Exportar HTML
            </MenuItem>
            <MenuItem
              icon={<Icon name="download" size={15} />}
              hint="imprimir → guardar como PDF"
              onClick={() => {
                /**
                 * Se reusa el HTML autónomo (el mismo de «Exportar HTML», con las
                 * imágenes embebidas) y se manda al diálogo de impresión del
                 * sistema, que es el que sabe paginar. Ver `lib/print.ts`.
                 */
                const bloques = visibleBlocks(page.blocks);
                setMoreOpen(false);
                void opcionesExport(bloques, files)
                  .catch(() => ({ nombres: nombresDe(bloques, files), datos: {} }))
                  .then((opts) => {
                    imprimirDocumento(pageToHtml(page.title, bloques, { ...opts, sincronizado: resolverSincronizados(pages) }), page.title || "página");
                  });
              }}
            >
              Exportar PDF
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Icon name="type" size={15} />} onClick={() => { toggleFullWidth(); setMoreOpen(false); }}>
              {fullWidth ? "Ancho normal" : "Ancho completo"}
            </MenuItem>
            <MenuSeparator />
            <div className="menu-label">Tipografía</div>
            {(
              [
                { id: "default", label: "Predeterminada" },
                { id: "serif", label: "Serif" },
                { id: "mono", label: "Mono" },
              ] as const
            ).map((f) => (
              <MenuItem
                key={f.id}
                active={(page.font ?? "default") === f.id}
                icon={(page.font ?? "default") === f.id ? <Icon name="check" size={14} /> : undefined}
                onClick={() => { setPageFont(page.id, f.id); setMoreOpen(false); }}
              >
                {f.label}
              </MenuItem>
            ))}
            {/*
              «Texto pequeño» es una preferencia **de la página** (como la fuente),
              no del workspace: en la app de referencia se elige por página y se
              guarda con ella. Se aplica con una variable CSS para no tocar el zoom
              global ni la escala de lectura.
            */}
            <MenuItem
              data-texto-chico-toggle
              active={!!page.textoChico}
              icon={<Icon name={page.textoChico ? "check" : "type"} size={14} />}
              hint="⌘⇧."
              onClick={() => {
                updatePage(page.id, { textoChico: !page.textoChico });
                setMoreOpen(false);
              }}
            >
              Texto pequeño
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Icon name="zoom" size={15} />} onClick={() => { setZoom(zoom + 10); setMoreOpen(false); }}>
              Acercar <kbd className="ml-auto text-[11px] text-fg-tenue">⌘+</kbd>
            </MenuItem>
            <MenuItem icon={<Icon name="minus" size={15} />} onClick={() => { setZoom(zoom - 10); setMoreOpen(false); }}>
              Alejar <kbd className="ml-auto text-[11px] text-fg-tenue">⌘−</kbd>
            </MenuItem>
            <MenuItem icon={<Icon name="type" size={15} />} onClick={() => { setZoom(100); setMoreOpen(false); }}>
              Tamaño normal <span className="ml-auto text-[11px] text-fg-tenue">{zoom}%</span>
            </MenuItem>
            <MenuItem
              icon={<Icon name={theme === "dark" ? "sun" : "moon"} size={15} />}
              onClick={() => { setTheme(theme === "dark" ? "light" : "dark"); setMoreOpen(false); }}
            >
              {theme === "dark" ? "Modo claro" : "Modo oscuro"}
            </MenuItem>
            <MenuItem icon={<Icon name="template" size={15} />} onClick={() => { setUI({ shortcutsOpen: true }); setMoreOpen(false); }}>
              Atajos de teclado
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Icon name="trash" size={15} />} danger onClick={() => { trashPage(page.id); setMoreOpen(false); }}>
              Mover a la papelera
            </MenuItem>
          </Popover>
        </div>
      </div>
    </header>
  );
}
