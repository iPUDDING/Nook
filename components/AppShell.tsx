"use client";

import { tomarCopia } from "@/lib/backups";
import { purgarBlobsHuerfanos } from "@/lib/files";
import { useEffect, useRef, useState } from "react";
import CommandPalette from "./CommandPalette";
import FronteraDeError, { GanchoDePruebaDeError } from "./FronteraDeError";
import Icon from "./Icon";
import HistoryModal from "./HistoryModal";
import MindMap from "./mindmap/MindMap";
import Outline from "./Outline";
import { AlcanceModal, AuditoriaModal, PasteMarkdownModal, ShareModal, ShortcutsModal, TrashModal } from "./Modals";
import PageView from "./PageView";
import Comentarios from "./Comentarios";
import MisTareas from "./MisTareas";
import GrafoGlobal from "./GrafoGlobal";
import Bandeja from "./Bandeja";
import Plantillas from "./Plantillas";
import FormulaEditor from "./FormulaEditor";
import { PomodoroLayer, PomodoroProvider, usePomodoro } from "./pomodoro/Pomodoro";
import SettingsModal from "./Settings";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { SpeechHighlighter, SpeechProvider } from "./tts/Speech";
import ReadingBar from "./tts/ReadingBar";
import { useReadAloud } from "./tts/useReadAloud";
import { Skeleton } from "./ui";
import { reintentarGuardado, useStore } from "@/lib/store";
import { liberarEspacio, suscribirGuardado, estadoGuardado } from "@/lib/saved";
import { cx, idDeEnlace, toggleFullscreen } from "@/lib/utils";

export default function AppShell() {
  return (
    // La frontera va por fuera de todo: si cualquier parte del workspace falla al
    // dibujarse, el usuario ve la pantalla de rescate (con el botón de respaldo)
    // en vez de una página en blanco. `GanchoDePruebaDeError` es lo que usa la
    // suite para provocar el fallo a pedido.
    <FronteraDeError>
      <GanchoDePruebaDeError />
      <SpeechProvider>
        <PomodoroProvider>
          <Workspace />
        </PomodoroProvider>
      </SpeechProvider>
    </FronteraDeError>
  );
}

function Workspace() {
  const comentariosOpen = useStore((s) => s.comentariosOpen);
  const misTareasOpen = useStore((s) => s.misTareasOpen);
  const grafoOpen = useStore((s) => s.grafoOpen);
  const bandejaOpen = useStore((s) => s.bandejaOpen);
  const plantillasOpen = useStore((s) => s.plantillasOpen);
  const formulaEdit = useStore((s) => s.formulaEdit);
  const theme = useStore((s) => s.theme);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const selectedId = useStore((s) => s.selectedId);
  const page = useStore((s) => s.pages[s.selectedId]);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const setTheme = useStore((s) => s.setTheme);
  const setUI = useStore((s) => s.setUI);
  const mindmapOpen = useStore((s) => s.mindmapOpen);
  const outlineOpen = useStore((s) => s.outlineOpen);

  const reading = useStore((s) => s.reading);
  const setReading = useStore((s) => s.setReading);
  const savePosition = useStore((s) => s.savePosition);

  const { speech, readPage } = useReadAloud();
  const pomodoro = usePomodoro();

  // Evita el mismatch de hidratación: el store persiste en localStorage y el
  // servidor no puede saber qué había guardado el navegador.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  /**
   * En pantallas angostas la barra lateral fija se come la página: con 390 px de
   * ancho el editor quedaba en 84 px. Se arranca con la barra cerrada (el botón
   * para abrirla sigue estando) en lugar de empujar el contenido a una columna
   * inservible.
   */
  useEffect(() => {
    if (window.innerWidth < 768 && useStore.getState().sidebarOpen) toggleSidebar();
  }, [toggleSidebar]);

  /**
   * Reloj de las automatizaciones de fecha (informe #19).
   *
   * «Cuando llega la fecha» no lo dispara el usuario: lo dispara el tiempo. Se
   * mira al abrir y después cada minuto; el almacén se encarga de no repetir la
   * misma fila el mismo día (`autoCorridas`), así que mirar de más no hace daño.
   */
  useEffect(() => {
    if (!mounted) return;
    const mirar = () => useStore.getState().correrAutosDeFecha();
    mirar();
    const t = window.setInterval(mirar, 60_000);
    return () => window.clearInterval(t);
  }, [mounted]);

  /* ------------------------------- tema / UI ------------------------------- */
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }, [theme]);

  /* --------------------------- posición de lectura ------------------------- */
  // Restaurar: sólo al cambiar de página, y después del primer pintado.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const saved = useStore.getState().reading;
    const y = saved.remember ? saved.positions[selectedId] ?? 0 : 0;
    el.scrollTop = y;
    setProgress(y > 0 ? Math.min(1, y / Math.max(1, el.scrollHeight - el.clientHeight)) : 0);
  }, [selectedId]);

  // Guardar: un solo listener con rAF, sin re-render por cada píxel.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const max = el.scrollHeight - el.clientHeight;
        setProgress(max > 8 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
        savePosition(selectedId, el.scrollTop);
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [selectedId, savePosition]);

  /* ----------------------------- enlace compartido ------------------------- */
  // `/?p=<id>` abre esa página: es el formato que copian los tres botones de
  // «Copiar enlace». El parámetro se limpia después para que recargar no vuelva
  // a saltar a la página del enlace mientras el usuario navega.
  useEffect(() => {
    const id = idDeEnlace();
    if (!id) return;
    useStore.getState().revelarPagina(id);
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      // un origen opaco (file://) no deja tocar el historial: no es grave
    }
  }, []);

  /* --------------------- limpieza de adjuntos huérfanos ------------------- */
  // Bytes en IndexedDB sin ficha en el workspace: invisibles, imposibles de
  // borrar desde la interfaz y ocupando cuota. Se barren una vez, con la app ya
  // pintada para no retrasar la primera pantalla.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const ids = useStore.getState().files.map((f) => f.id);
      void purgarBlobsHuerfanos(ids);
    }, 4000);
    return () => window.clearTimeout(id);
  }, []);

  /* ------------------------ copias automáticas ---------------------------- */
  // Una foto del workspace al arrancar y cada cinco minutos; `tomarCopia` no
  // guarda nada si el contenido no cambió, así que no llena el espacio de copias
  // repetidas. Es lo que en la app de referencia hay que hacer a mano con un ZIP.
  useEffect(() => {
    tomarCopia();
    const tic = window.setInterval(() => tomarCopia(), 5 * 60 * 1000);
    return () => window.clearInterval(tic);
  }, []);

  /* ---------------------------- atajos globales ---------------------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      // F11: pantalla completa (funciona en el navegador y en el .exe)
      if (e.key === "F11") {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setUI({ paletteOpen: true });
        return;
      }
      if (mod && e.key === "\\") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setTheme(useStore.getState().theme === "dark" ? "light" : "dark");
        return;
      }
      /**
       * Deshacer / rehacer (ola 47). Va **antes** de los demás atajos y no mira
       * `typing`: el caso normal es estar escribiendo. Se frena el deshacer nativo
       * del navegador porque el estado del documento vive en el store y un ⌘Z
       * del navegador tocaría el DOM sin avisarle: quedaba texto en pantalla que
       * el workspace no tenía.
       */
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().rehacer();
        else useStore.getState().deshacer();
        return;
      }
      // Ctrl+Y: el otro «rehacer» de Windows, para no pelear con la costumbre
      if (mod && !e.shiftKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        useStore.getState().rehacer();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        readPage();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setReading({ mode: !useStore.getState().reading.mode });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        setUI({ mindmapOpen: !useStore.getState().mindmapOpen });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setUI({ outlineOpen: !useStore.getState().outlineOpen });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        pomodoro.setPanelOpen(!pomodoro.panelOpen);
        return;
      }
      // Zoom del contenido: ⌘+ / ⌘- / ⌘0, como en un navegador
      if (mod && (e.key === "+" || e.key === "=" || e.key === "Add")) {
        e.preventDefault();
        const st = useStore.getState();
        st.setZoom(st.zoom + 10);
        return;
      }
      if (mod && (e.key === "-" || e.key === "Subtract")) {
        e.preventDefault();
        const st = useStore.getState();
        st.setZoom(st.zoom - 10);
        return;
      }
      if (mod && e.key === "0") {
        e.preventDefault();
        useStore.getState().setZoom(100);
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "b") {
        // el atajo que la app de referencia nunca agregó: bloquear / desbloquear
        e.preventDefault();
        const id = useStore.getState().selectedId;
        if (id) useStore.getState().toggleLock(id);
        return;
      }
      if (mod && e.shiftKey && (e.key === "." || e.key === ">")) {
        // «texto pequeño»: atajo de la app de referencia, por página
        e.preventDefault();
        const st = useStore.getState();
        const p = st.pages[st.selectedId];
        if (p) st.updatePage(p.id, { textoChico: !p.textoChico });
        return;
      }
      if (mod && e.key === ",") {
        e.preventDefault();
        setUI({ settingsOpen: true });
        return;
      }
      // Espacio: pausa/reanuda la voz sin robarle la tecla al editor ni a los
      // botones (un botón enfocado se activa con Espacio).
      if (
        e.key === " " &&
        !typing &&
        !mod &&
        target?.tagName !== "BUTTON" &&
        speech.status !== "idle"
      ) {
        e.preventDefault();
        speech.toggle();
        return;
      }
      if (!typing && e.key === "?") {
        e.preventDefault();
        setUI({ shortcutsOpen: true });
        return;
      }
      if (e.key === "Escape") {
        // Todo modal que se abre con una acción entra en esta lista: el que
        // faltaba (pegar Markdown) quedaba abierto tapando el editor.
        /**
         * Todo overlay que se abre con una acción entra en esta lista. Faltaban
         * cuatro —el índice, los comentarios, el editor de fórmulas y el registro
         * de auditoría— y con ellos abiertos Escape no hacía nada: la auditoría
         * final de la 0.65.0 lo encontró con un atajo y una tecla.
         *
         * Las pantallas que se navegan desde la barra (Mis tareas, Bandeja, Grafo,
         * Plantillas) **no** se cierran acá: no son overlays y en la app de
         * referencia Escape tampoco te saca de una pantalla.
         */
        setUI({
          paletteOpen: false,
          shareOpen: false,
          settingsOpen: false,
          shortcutsOpen: false,
          trashOpen: false,
          peekRowId: null,
          mindmapOpen: false,
          pasteOpen: false,
          historyOpen: false,
          alcanceOpen: false,
          auditoriaOpen: false,
          outlineOpen: false,
          comentariosOpen: false,
          formulaEdit: null,
          comentarioAncla: null,
        });
        // el panel de Pomodoro no vive en el store de la UI: se cierra por su
        // propio contexto, y sin esto era el único overlay que ignoraba Escape
        pomodoro.setPanelOpen(false);
        // en Electron Escape no sale de la pantalla completa por sí solo
        if (typeof document !== "undefined" && document.fullscreenElement) {
          void document.exitFullscreen();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTheme, toggleSidebar, setUI, readPage, setReading, speech, pomodoro]);

  // Historial de versiones: se carga una vez y luego se toma una foto de cada
  // página que cambia, con un respiro de 4 s para no crear una versión por tecla.
  useEffect(() => {
    useStore.getState().hydrateVersions();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const unsub = useStore.subscribe((state, prev) => {
      if (state.pages === prev.pages) return;
      for (const id of Object.keys(state.pages)) {
        const antes = prev.pages[id];
        const ahora = state.pages[id];
        if (!ahora || antes === ahora || antes?.updatedAt === ahora.updatedAt) continue;
        const pendiente = timers.get(id);
        if (pendiente) clearTimeout(pendiente);
        timers.set(
          id,
          setTimeout(() => {
            timers.delete(id);
            useStore.getState().captureVersion(id);
          }, 4000),
        );
      }
    });
    return () => {
      unsub();
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  if (!mounted) return <Skeleton />;

  const paper = reading.mode ? reading.paper : undefined;


  return (
    <div className="flex h-screen w-full overflow-hidden bg-surface">
      {/* ------------------------------- sidebar ------------------------------- */}
      <div
        className="shrink-0 overflow-hidden transition-[width] duration-200 ease-out"
        style={{ width: sidebarOpen ? 240 : 0 }}
      >
        <Sidebar />
      </div>

      {/* -------------------------------- main -------------------------------- */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        <TopBar />

        {/* progreso de lectura del documento */}
        {reading.showProgress && progress > 0.005 && (
          <div className="absolute left-0 right-0 top-[45px] z-20 h-[2px] bg-transparent" aria-hidden>
            <div
              className="h-full bg-accent/70 transition-[width] duration-150"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}

        <div
          id="page-scroll"
          ref={scrollRef}
          data-paper={paper}
          data-reading={reading.mode ? "true" : undefined}
          className={cx("flex-1 overflow-y-auto bg-surface text-fg", reading.mode && "paper-mode")}
          style={{ ["--reading-scale" as string]: String(reading.fontScale) }}
        >
          {page ? (
            <>
              <PageView key={page.id} page={page} />
              {/* el panel se monta fuera del documento para no alterar el scroll del editor */}
              {comentariosOpen && <Comentarios page={page} />}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-[14px] text-fg-tenue">
              No hay ninguna página seleccionada.
            </div>
          )}
          {misTareasOpen && <MisTareas />}
          {grafoOpen && <GrafoGlobal />}
          {bandejaOpen && <Bandeja />}
          {plantillasOpen && <Plantillas />}
          {formulaEdit && <FormulaEditor />}
        </div>
      </main>

      {/* ------------------------------- overlays ------------------------------ */}
      <AvisoGuardado />
      <SpeechHighlighter />
      <ReadingBar />
      <PomodoroLayer />
      <Outline open={outlineOpen} onClose={() => setUI({ outlineOpen: false })} page={page} />
      <MindMap open={mindmapOpen} onClose={() => setUI({ mindmapOpen: false })} page={page ?? PLACEHOLDER} />
      <CommandPalette />
      <ShareModal />
      <PasteMarkdownModal />
      <SettingsModal />
      <ShortcutsModal />
      <TrashModal />
      <AuditoriaModal />
      <AlcanceModal />
      <HistoryModal />
    </div>
  );
}

/**
 * Aviso de guardado fallido.
 *
 * Aparece sólo cuando `localStorage` rechazó una escritura (cuota llena, modo
 * privado con almacenamiento bloqueado) y hasta ahora no había **ninguna** señal
 * en la interfaz: se seguía escribiendo y al cerrar se perdía todo. Ahora dice
 * qué pasó, ofrece liberar espacio (copias automáticas e historial, nunca notas)
 * y reintentar lo que quedó en la cola.
 */
function AvisoGuardado() {
  const [estado, setEstado] = useState(estadoGuardado());
  useEffect(() => suscribirGuardado(() => setEstado(estadoGuardado())), []);
  const [liberado, setLiberado] = useState(false);

  if (!estado.fallido) return null;

  return (
    <div
      data-aviso-guardado
      role="alert"
      className="fixed bottom-5 left-1/2 z-[95] w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 rounded-[8px] border border-[#eb5757]/45 bg-surface-pop p-3 shadow-menu"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#eb5757]/15 text-[#eb5757]">
          <Icon name="alert" size={12} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-fg">No se pudo guardar en este dispositivo</p>
          <p className="mt-0.5 text-[12px] leading-snug text-fg-tenue">
            El almacenamiento del navegador está lleno. Lo último que escribiste sigue en cola: liberá
            espacio y volvé a intentar antes de cerrar la pestaña.
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              data-liberar-espacio
              onClick={() => {
                liberarEspacio();
                useStore.getState().clearVersions();
                setLiberado(true);
                reintentarGuardado();
              }}
              className="rounded-[5px] bg-accent px-2.5 py-1 text-[12.5px] font-medium text-white hover:opacity-90"
            >
              {liberado ? "Espacio liberado" : "Liberar espacio"}
            </button>
            <button
              type="button"
              data-reintentar-guardado
              onClick={() => reintentarGuardado()}
              className="rounded-[5px] border border-line px-2.5 py-1 text-[12.5px] text-fg/70 hover:bg-surface-hover"
            >
              Reintentar
            </button>
            <span className="ml-auto text-[11px] text-fg-tenue">
              {estado.intentos} {estado.intentos === 1 ? "intento" : "intentos"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Página vacía para que el mapa mental pueda montarse antes de tener datos. */
const PLACEHOLDER = {
  id: "placeholder",
  title: "",
  icon: null,
  cover: null,
  parentId: null,
  order: 0,
  space: "private" as const,
  blocks: [],
  database: null,
  favorite: false,
  trashed: false,
  createdAt: 0,
  updatedAt: 0,
};
