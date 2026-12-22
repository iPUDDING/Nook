"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import PageIcon from "./PageIcon";
import { usePomodoro } from "./pomodoro/Pomodoro";
import { useReadAloud } from "./tts/useReadAloud";
import { pageToHtml, pageToMarkdown, resolverSincronizados } from "@/lib/markdown";
import { nombresDe, opcionesExport } from "@/lib/media";
import { imprimirDocumento } from "@/lib/print";
import { useStore } from "@/lib/store";
import { buscarGlobal } from "@/lib/search";
import { PEOPLE } from "@/lib/seed";
import { ancestorsOf, cx, downloadFile, safeFileName, toggleFullscreen, visibleBlocks } from "@/lib/utils";

type Item = {
  id: string;
  label: string;
  sub?: string;
  icon?: IconName;
  emoji?: string;
  run: () => void;
};

export default function CommandPalette() {
  const open = useStore((s) => s.paletteOpen);
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const files = useStore((s) => s.files);
  const selectPage = useStore((s) => s.selectPage);
  const createPage = useStore((s) => s.createPage);
  const createFolder = useStore((s) => s.createFolder);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const toggleFullWidth = useStore((s) => s.toggleFullWidth);
  const duplicatePage = useStore((s) => s.duplicatePage);
  const selectedId = useStore((s) => s.selectedId);
  const reading = useStore((s) => s.reading);
  const setReading = useStore((s) => s.setReading);
  const { readPage } = useReadAloud();
  const pomodoro = usePomodoro();

  const [q, setQ] = useState("");
  /** dónde busca: todo el workspace o la rama de la página abierta */
  const [alcance, setAlcance] = useState<"todo" | "rama">("todo");
  /** filtros del informe #37: clase de página, persona y orden */
  const [clase, setClase] = useState<"todo" | "base" | "texto" | "carpeta">("todo");
  const [persona, setPersona] = useState<string | null>(null);
  const [orden, setOrden] = useState<"relevancia" | "editado">("relevancia");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      // los filtros no sobreviven al cierre: al reabrir, la lista vuelve a ser la
      // de siempre y nadie se pregunta por qué falta algo
      setClase("todo");
      setPersona(null);
      setOrden("relevancia");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  /**
   * Coincidencias en el contenido: bloques y celdas de la base.
   *
   * Van como ítems más de la paleta para no duplicar el teclado, el resaltado y
   * el «↵ abrir». Se calculan aparte porque dependen de lo que se escribe, y el
   * resto de los ítems (comandos y páginas) no.
   */
  const hitItems = useMemo<Item[]>(() => {
    if (q.trim().length < 2) return [];
    const hits = buscarGlobal({
      pages,
      consulta: q,
      alcance,
      raizId: selectedId,
      limite: 8,
      filtro: { clase, persona, orden },
    });
    const icono = { bloque: "search", fila: "database", titulo: "file" } as const;
    return hits.map((h, i) => ({
      id: `hit-${h.pageId}-${h.blockId ?? h.rowId ?? "t"}-${i}`,
      label: h.titulo,
      sub: `${h.camino ? `${h.camino} · ` : ""}${h.extracto}`,
      icon: icono[h.tipo],
      run: () => {
        selectPage(h.pageId);
        setUI({ paletteOpen: false });
        // se salta al bloque y se lo marca un momento, como el resaltado del
        // resultado: sin eso, en una página larga quedás buscando a ojo
        if (h.blockId) {
          window.setTimeout(() => {
            const el = document.querySelector(`[data-block-id="${h.blockId}"]`);
            if (!el) return;
            el.scrollIntoView({ block: "center", behavior: "smooth" });
            el.setAttribute("data-hit", "");
            window.setTimeout(() => el.removeAttribute("data-hit"), 1800);
          }, 160);
        }
      },
    }));
  }, [q, pages, alcance, clase, persona, orden, selectedId, selectPage, setUI]);

  const items = useMemo<Item[]>(() => {
    const close = () => setUI({ paletteOpen: false });

    const pageItems: Item[] = Object.values(pages)
      .filter((p) => !p.trashed)
      .map((p) => ({
        id: `page-${p.id}`,
        label: p.title || "Sin título",
        sub: ancestorsOf(pages, p.id).map((a) => a.title).join(" / ") || "Raíz",
        emoji: p.icon ?? "📄",
        run: () => {
          selectPage(p.id);
          close();
        },
      }));

    const actions: Item[] = [
      {
        id: "new-page",
        label: "Nueva página",
        sub: "Crear una página en la raíz",
        icon: "plus",
        run: () => {
          createPage(null);
          close();
        },
      },
      {
        id: "theme",
        label: theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro",
        sub: "Apariencia",
        icon: theme === "dark" ? "sun" : "moon",
        run: () => {
          setTheme(theme === "dark" ? "light" : "dark");
          close();
        },
      },
      {
        id: "fullscreen",
        label: "Pantalla completa",
        sub: "F11",
        icon: "panel",
        run: () => {
          void toggleFullscreen();
          close();
        },
      },
      {
        id: "fullwidth",
        label: "Alternar ancho completo",
        sub: "Vista de la página",
        icon: "panel",
        run: () => {
          toggleFullWidth();
          close();
        },
      },
      {
        id: "duplicate",
        label: "Duplicar página actual",
        icon: "copy",
        run: () => {
          duplicatePage(selectedId);
          close();
        },
      },
      {
        id: "trash",
        label: "Abrir papelera",
        icon: "trash",
        run: () => {
          setUI({ trashOpen: true });
          close();
        },
      },
      {
        id: "share",
        label: "Compartir página",
        icon: "share",
        run: () => {
          setUI({ shareOpen: true });
          close();
        },
      },
      {
        id: "shortcuts",
        label: "Ver atajos de teclado",
        icon: "template",
        run: () => {
          setUI({ shortcutsOpen: true });
          close();
        },
      },
      {
        id: "settings",
        label: "Configuración",
        icon: "settings",
        run: () => {
          setUI({ settingsOpen: true });
          close();
        },
      },
      {
        id: "read-page",
        label: "Leer la página en voz alta",
        sub: "Lectura · ⌘⇧R",
        icon: "volume",
        run: () => {
          readPage(selectedId);
          close();
        },
      },
      {
        id: "read-mode",
        label: reading.mode ? "Salir del modo lectura" : "Modo lectura",
        sub: `Papel ${reading.paper} · ⌘⇧E`,
        icon: "book",
        run: () => {
          setReading({ mode: !reading.mode });
          close();
        },
      },
      {
        id: "mindmap",
        label: "Abrir mapa mental",
        sub: "Convertir la página en mapa · ⌘⇧M",
        icon: "mindmap",
        run: () => {
          setUI({ mindmapOpen: true });
          close();
        },
      },
      {
        id: "new-folder",
        label: "Nueva carpeta",
        sub: "Agrupa páginas y archivos",
        icon: "folder",
        run: () => {
          const id = createFolder(null);
          selectPage(id);
          close();
        },
      },
      {
        id: "history",
        label: "Ver historial de versiones",
        sub: "Volver a una versión anterior de la página",
        icon: "clock",
        run: () => {
          setUI({ historyOpen: true });
          close();
        },
      },
      {
        id: "pomodoro",
        label: pomodoro.running ? "Pausar Pomodoro" : "Abrir Pomodoro",
        sub: `${pomodoro.running ? "En marcha" : "Enfocado"} · ⌘⇧P`,
        icon: "timer",
        run: () => {
          pomodoro.setPanelOpen(true);
          if (pomodoro.running) pomodoro.pause();
          else pomodoro.start();
          close();
        },
      },
      {
        id: "paste-md",
        label: "Pegar Markdown…",
        icon: "copy",
        run: () => {
          setUI({ pasteOpen: true });
          close();
        },
      },
      {
        id: "plan",
        label: "Plan y suscripción",
        icon: "star",
        run: () => {
          setUI({ settingsOpen: true, settingsTab: "Plan" });
          close();
        },
      },
      {
        id: "members",
        label: "Miembros del workspace",
        icon: "user",
        run: () => {
          setUI({ shareOpen: true });
          close();
        },
      },
      {
        id: "export-md",
        label: "Exportar la página a Markdown",
        icon: "download",
        run: () => {
          const page = pages[selectedId];
          if (page) {
            const bloques = visibleBlocks(page.blocks);
            downloadFile(
              safeFileName(page.title || "pagina", "md"),
              new Blob([pageToMarkdown(page.title, bloques, {
                  nombres: nombresDe(bloques, files),
                  sincronizado: resolverSincronizados(useStore.getState().pages),
                })], {
                type: "text/markdown;charset=utf-8",
              }),
            );
          }
          close();
        },
      },
      {
        id: "export-pdf",
        label: "Exportar la página a PDF",
        icon: "download",
        run: () => {
          const page = pages[selectedId];
          if (page) {
            const bloques = visibleBlocks(page.blocks);
            void opcionesExport(bloques, files)
              .catch(() => ({ nombres: nombresDe(bloques, files), datos: {} }))
              .then((opts) => {
                imprimirDocumento(pageToHtml(page.title, bloques, {
                    ...opts,
                    sincronizado: resolverSincronizados(useStore.getState().pages),
                  }), page.title || "página");
              });
          }
          close();
        },
      },
    ];

    return [...pageItems, ...actions];
  }, [
    pages, files, theme, selectedId, selectPage, createPage, setTheme, toggleFullWidth, duplicatePage,
    setUI, reading.mode, reading.paper, setReading, readPage, pomodoro,
  ]);

  /**
   * Normaliza para buscar: minúsculas y sin acentos. En español se escribe
   * rápido y sin tildes ("configuracion"), y antes eso devolvía cero resultados.
   */
  const flat = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const results = useMemo(() => {
    const term = flat(q).trim();
    if (!term) {
      // sin búsqueda: acciones primero, después páginas recientes
      return [...items.filter((i) => !i.id.startsWith("page-"))].slice(0, 6).concat(
        items.filter((i) => i.id.startsWith("page-")).slice(0, 8),
      );
    }
    return [...items, ...hitItems].filter(
      (i) =>
        i.id.startsWith("hit-") ||
        flat(i.label).includes(term) ||
        flat(i.sub ?? "").includes(term) ||
        (i.emoji ?? "").includes(term),
    );
  }, [items, hitItems, q]);

  if (!open) return null;

  return (
    <div
      data-palette
      className="fixed inset-0 z-[60] flex items-start justify-center"
      role="dialog"
      aria-modal
      aria-label="Buscar"
    >
      <div className="absolute inset-0 bg-black/25 fade-in" onClick={() => setUI({ paletteOpen: false })} />
      <div className="pop-in relative mt-[12vh] w-[min(640px,92vw)] overflow-hidden rounded-[10px] border border-line bg-surface-pop shadow-menu">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Icon name="search" size={17} className="text-fg-tenue" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setUI({ paletteOpen: false });
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => (i + 1) % Math.max(results.length, 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => (i - 1 + results.length) % Math.max(results.length, 1));
              }
              if (e.key === "Enter") {
                e.preventDefault();
                results[index]?.run();
              }
            }}
            placeholder="Buscar páginas o escribir un comando…"
            className="h-[46px] flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-tenue"
          />
          <kbd className="rounded-[3px] border border-line px-1.5 py-0.5 text-[11px] text-fg-tenue">esc</kbd>
        </div>

        <div className="flex items-center gap-1 border-b border-line px-3 py-1.5 text-[11.5px]">
          <span className="mr-1 text-fg-tenue">Buscar en</span>
          {([
            { id: "todo" as const, texto: "Todo el workspace" },
            { id: "rama" as const, texto: "Esta página y sus hijas" },
          ]).map((op) => (
            <button
              key={op.id}
              type="button"
              data-alcance={op.id}
              onClick={() => setAlcance(op.id)}
              className={cx(
                "rounded-[4px] px-1.5 py-[2px] transition-colors",
                alcance === op.id
                  ? "bg-accent/12 font-medium text-accent"
                  : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
              )}
            >
              {op.texto}
            </button>
          ))}
          {q.trim().length >= 2 && (
            <span data-hit-count className="ml-auto tabular-nums text-fg-tenue">
              {hitItems.length} en contenido
            </span>
          )}
        </div>

        {/* filtros (informe #37): clase de página, persona mencionada y orden */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-1.5 text-[11.5px]">
          <span className="mr-1 text-fg-tenue">Sólo</span>
          {([
            { id: "todo" as const, texto: "Todo" },
            { id: "texto" as const, texto: "Páginas" },
            { id: "base" as const, texto: "Bases" },
            { id: "carpeta" as const, texto: "Carpetas" },
          ]).map((op) => (
            <button
              key={op.id}
              type="button"
              data-paleta-clase={op.id}
              aria-pressed={clase === op.id}
              onClick={() => setClase(op.id)}
              className={cx(
                "rounded-[4px] px-1.5 py-[2px] transition-colors",
                clase === op.id ? "bg-accent/12 font-medium text-accent" : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
              )}
            >
              {op.texto}
            </button>
          ))}
          <span className="mx-1 text-fg/20">|</span>
          <button
            type="button"
            data-paleta-orden={orden}
            onClick={() => setOrden(orden === "relevancia" ? "editado" : "relevancia")}
            className={cx(
              "rounded-[4px] px-1.5 py-[2px] transition-colors",
              orden === "editado" ? "bg-accent/12 font-medium text-accent" : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
            )}
            title="Alternar entre relevancia y última edición"
          >
            {orden === "editado" ? "Última edición" : "Relevancia"}
          </button>
          <select
            data-paleta-persona
            value={persona ?? ""}
            onChange={(e) => setPersona(e.target.value || null)}
            className="ml-auto h-[22px] rounded-[4px] border border-line bg-surface px-1 text-[11.5px] text-fg/70 outline-none focus:border-accent/60"
            aria-label="Filtrar por persona mencionada"
          >
            <option value="">Cualquier persona</option>
            {PEOPLE.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {results.length === 0 && (
            <div className="px-3 py-6 text-center text-[13px] text-fg-tenue">Sin resultados para “{q}”</div>
          )}
          {results.map((item, i) => (
            <button
              key={item.id}
              type="button"
              data-item-id={item.id}
              onMouseEnter={() => setIndex(i)}
              onClick={item.run}
              className={cx(
                "flex w-full items-center gap-2.5 rounded-[5px] px-2 py-[7px] text-left",
                i === index ? "bg-surface-hover" : "hover:bg-surface-hover/60",
              )}
            >
              <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[4px] border border-line text-[13px]">
                {item.emoji ? (
                  <PageIcon icon={item.emoji} size={14} />
                ) : (
                  <Icon name={item.icon ?? "search"} size={14} className="text-fg-tenue" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] text-fg">{item.label}</span>
                {item.sub && <span className="block truncate text-[12px] text-fg-tenue">{item.sub}</span>}
              </span>
              {i === index && <kbd className="shrink-0 text-[11px] text-fg-tenue">↵</kbd>}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t border-line bg-surface-side px-3 py-1.5 text-[11px] text-fg-tenue">
          <span>↑↓ navegar</span>
          <span>↵ abrir</span>
          <span className="ml-auto">⌘K para cerrar</span>
        </div>
      </div>
    </div>
  );
}
