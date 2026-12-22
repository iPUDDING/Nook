"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import PageIcon from "./PageIcon";
import { MenuItem, MenuSeparator, Popover } from "./ui";
import { inferTitle, markdownToBlocks } from "@/lib/markdown";
import { puedeVer } from "@/lib/acceso";
import FilePreview from "./FilePreview";
import { planInfo, planLabel } from "@/lib/plan";
import { formatBytes } from "@/lib/files";
import { useStore } from "@/lib/store";
import { AUTOR_LOCAL } from "@/lib/seed";
import { atrasadas, tareasDe } from "@/lib/misTareas";
import { bandejaDe } from "@/lib/bandeja";
import {
  docxAPagina,
  enexAPaginas,
  ErrorImportacion,
  extensionDe,
  htmlABloques,
  jsonABase,
  motivoNoImportable,
} from "@/lib/importar";
import { agrupable } from "@/lib/props";
import { csvABase } from "@/lib/csv";
import { NIVELES_ACCESO, NIVEL_ACCESO_LABEL, type Page } from "@/lib/types";
import { childrenOf, copiarTexto, cx, enlaceDePagina, uid } from "@/lib/utils";
import { fechaCorta } from "@/lib/props";

/**
 * Tipo propio para arrastrar un archivo del árbol.
 * Se usa un MIME propio y no `text/plain` para no confundir el arrastre interno
 * con soltar archivos del sistema (que la barra lateral importa como páginas).
 */
const MIME_ARCHIVO = "application/x-nook-file";
/** tipo propio para arrastrar una página dentro del árbol */
const MIME_PAGINA = "application/x-nook-page";

/**
 * Página que se está arrastrando ahora mismo.
 * Durante `dragover` el navegador no deja leer `dataTransfer.getData`, así que el
 * id se guarda acá en el `dragstart` y se limpia en `dragend`.
 */
let paginaArrastrada: string | null = null;

/**
 * Fila que está mostrando el indicador de destino.
 * Chromium manda `dragleave` con coordenadas 0 en mitad de un arrastre nativo, y
 * mirar sólo `relatedTarget` dejaba el indicador apagándose en cada frame. Con
 * un único dueño del resaltado, pasar a otra fila apaga la anterior sin
 * depender de esos eventos.
 */
let zonaVisible: HTMLElement | null = null;

/** pinta el indicador de destino sin pasar por el estado de React */
function pintarZona(el: HTMLElement, z: Exclude<Zona, null> | "archivo") {
  if (zonaVisible && zonaVisible !== el) limpiarZona();
  zonaVisible = el;
  if (z === "archivo") {
    el.dataset.dropFile = "1";
    delete el.dataset.dropZone;
  } else {
    el.dataset.dropZone = z;
    delete el.dataset.dropFile;
  }
}

function limpiarZona() {
  if (zonaVisible) {
    delete zonaVisible.dataset.dropZone;
    delete zonaVisible.dataset.dropFile;
  }
  zonaVisible = null;
}

/** el indicador de la zona está puesto en esta fila */

/** dónde caería la página soltada según la altura del puntero sobre la fila */
type Zona = "antes" | "dentro" | "despues" | null;

function zonaEnPunto(fila: HTMLElement, clientY: number): Exclude<Zona, null> {
  const r = fila.getBoundingClientRect();
  const y = (clientY - r.top) / Math.max(1, r.height);
  if (y < 0.28) return "antes";
  if (y > 0.72) return "despues";
  return "dentro";
}

/**
 * Ids de la página y de todo lo que cuelga de ella.
 * Sirve para que "Mover a…" no ofrezca el propio subárbol como destino: mover
 * una página dentro de su hijo la dejaría huérfana en el árbol, fuera de la raíz.
 */
function subarbol(pages: Record<string, Page>, id: string): Set<string> {
  const out = new Set<string>([id]);
  const cola = [id];
  let guardia = 0;
  while (cola.length && guardia < 5000) {
    const actual = cola.shift()!;
    for (const p of Object.values(pages)) {
      if (p.parentId === actual && !out.has(p.id)) {
        out.add(p.id);
        cola.push(p.id);
      }
    }
    guardia += 1;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Un nodo del árbol (recursivo)                                              */
/* -------------------------------------------------------------------------- */
function PageNode({
  page,
  depth,
  renamingId,
  setRenamingId,
  onPreviewFile,
}: {
  page: Page;
  depth: number;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  onPreviewFile: (id: string) => void;
}) {
  const pages = useStore((s) => s.pages);
  const selectedId = useStore((s) => s.selectedId);
  const expanded = useStore((s) => s.expanded);
  const selectPage = useStore((s) => s.selectPage);
  const toggleExpanded = useStore((s) => s.toggleExpanded);
  const createPage = useStore((s) => s.createPage);
  const updatePage = useStore((s) => s.updatePage);
  const duplicatePage = useStore((s) => s.duplicatePage);
  const trashPage = useStore((s) => s.trashPage);
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const toggleLock = useStore((s) => s.toggleLock);
  const createFolder = useStore((s) => s.createFolder);
  const movePage = useStore((s) => s.movePage);
  const files = useStore((s) => s.files);


  const [menuOpen, setMenuOpen] = useState(false);
  /** panel de "Mover a…" dentro del mismo menú, como el submenú del original */
  const [moverOpen, setMoverOpen] = useState(false);
  const [moverQ, setMoverQ] = useState("");
  const kids = useMemo(() => childrenOf(pages, page.id), [pages, page.id]);
  const propios = useMemo(
    () => files.filter((f) => f.folderId === page.id).sort((a, b) => a.name.localeCompare(b.name)),
    [files, page.id],
  );
  /** destinos posibles: toda página fuera del propio subárbol, con su nivel */
  const destinos = useMemo(() => {
    if (!menuOpen || !moverOpen) return [];
    const excluir = subarbol(pages, page.id);
    const q = moverQ.trim().toLowerCase();
    return Object.values(pages)
      .filter((p) => !p.trashed && !excluir.has(p.id))
      .map((p) => {
        let nivel = 0;
        let actual = p;
        while (actual.parentId && pages[actual.parentId] && nivel < 20) {
          actual = pages[actual.parentId];
          nivel += 1;
        }
        return { page: p, nivel };
      })
      .filter((d) => !q || d.page.title.toLowerCase().includes(q))
      .sort((a, b) => a.page.title.localeCompare(b.page.title, "es"));
  }, [menuOpen, moverOpen, pages, page.id, moverQ]);

  const isOpen = expanded[page.id] ?? false;
  const active = selectedId === page.id;
  const hasKids = kids.length > 0;

  return (
    <div>
      <div
        data-page-row={page.id}
        draggable
        onDragStart={(e) => {
          // arrastrar desde un control (favoritos, menú) no debe mover la página
          if ((e.target as HTMLElement).closest("button,input")) {
            e.preventDefault();
            return;
          }
          paginaArrastrada = page.id;
          e.dataTransfer.setData(MIME_PAGINA, page.id);
          e.dataTransfer.setData("text/plain", page.title || "Sin título");
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          paginaArrastrada = null;
          limpiarZona();
        }}
        className={cx(
          "group relative flex h-[27px] items-center rounded-[4px] pr-1 transition-colors",
          active ? "bg-surface-active" : "hover:bg-surface-hover",
        )}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        {/* chevron de expansión */}
        <button
          type="button"
          aria-label={isOpen ? "Contraer" : "Expandir"}
          onClick={(e) => {
            e.stopPropagation();
            toggleExpanded(page.id);
          }}
          className={cx(
            "mr-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] text-fg-tenue transition-opacity hover:bg-fg/[0.06] hover:text-fg/70",
            hasKids ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
        >
          <Icon name="chevron-right" size={12} className={cx("transition-transform", isOpen && "rotate-90")} />
        </button>

        <button
          type="button"
          onClick={() => {
            selectPage(page.id);
            // en una carpeta, entrar es también desplegarla: como en un
            // explorador, no tiene sentido tener que abrirla dos veces
            if (page.isFolder && !isOpen) toggleExpanded(page.id);
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-[13px] leading-none">
            {page.icon ? (
              <PageIcon icon={page.icon} size={14} />
            ) : page.isFolder ? (
              <Icon name="folder" size={14} className="text-fg-tenue" />
            ) : (
              <span className="text-fg-tenue">·</span>
            )}
          </span>
          {renamingId === page.id ? (
            <input
              autoFocus
              defaultValue={page.title}
              onClick={(e) => e.stopPropagation()}
              onBlur={(e) => {
                updatePage(page.id, { title: e.target.value.trim() });
                setRenamingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setRenamingId(null);
              }}
              className="min-w-0 flex-1 rounded-[3px] bg-transparent text-[14px] text-fg outline-none ring-1 ring-accent/60"
            />
          ) : (
            <>
              <span className={cx("truncate text-[14px]", active ? "font-medium text-fg" : "text-fg/80")}>
                {page.title || "Sin título"}
              </span>
              {page.locked && (
                <span data-page-locked className="ml-1 flex shrink-0 items-center text-fg-tenue">
                  <Icon name="lock" size={11} />
                </span>
              )}
              {/* tilde azul de la wiki: la página está verificada (o vencida) */}
              {page.verificado && (
                <span
                  data-page-verificada={page.id}
                  data-vencida={page.verificado.vence && page.verificado.vence < fechaCorta(Date.now()) ? "" : undefined}
                  title={
                    page.verificado.vence
                      ? `Verificada hasta el ${page.verificado.vence}`
                      : `Verificada el ${page.verificado.fecha}`
                  }
                  className={
                    page.verificado.vence && page.verificado.vence < fechaCorta(Date.now())
                      ? "ml-1 flex shrink-0 items-center text-[#c08a2a]"
                      : "ml-1 flex shrink-0 items-center text-[#2383e2]"
                  }
                >
                  <Icon name="check" size={11} strokeWidth={2.5} />
                </span>
              )}
            </>
          )}
        </button>

        {/* acciones al hover */}
        <div className="ml-1 flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            aria-label="Agregar subpágina"
            onClick={(e) => {
              e.stopPropagation();
              createPage(page.id);
              if (!isOpen) toggleExpanded(page.id);
            }}
            className="flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.08] hover:text-fg/80"
          >
            <Icon name="plus" size={14} />
          </button>
          <div className="relative">
            <button
              type="button"
              aria-label="Más opciones"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
                setMoverOpen(false);
                setMoverQ("");
              }}
              className="flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.08] hover:text-fg/80"
            >
              <Icon name="dots" size={14} />
            </button>
            <Popover
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              align="start"
              width={228}
              className="left-0"
            >
              {moverOpen ? (
                <div data-move-panel className="p-1">
                  <button
                    type="button"
                    onClick={() => setMoverOpen(false)}
                    className="mb-1 flex items-center gap-1 rounded-[3px] px-1 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue hover:bg-surface-hover"
                  >
                    <Icon name="chevron-left" size={12} /> Mover a…
                  </button>
                  <input
                    autoFocus
                    value={moverQ}
                    onChange={(e) => setMoverQ(e.target.value)}
                    placeholder="Buscar destino…"
                    data-move-search
                    className="mb-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none placeholder:text-fg-tenue focus:border-accent/50"
                  />
                  <div className="max-h-[220px] overflow-y-auto">
                    <button
                      type="button"
                      data-move-target="raiz"
                      onClick={() => {
                        movePage(page.id, null);
                        setMenuOpen(false);
                        setMoverOpen(false);
                      }}
                      className="flex w-full items-center gap-1.5 rounded-[3px] px-1.5 py-[5px] text-left text-[13px] text-fg/75 hover:bg-surface-hover"
                    >
                      <Icon name="home" size={13} className="shrink-0 text-fg-tenue" /> Sin página (raíz)
                    </button>
                    {destinos.map((d) => (
                      <button
                        key={d.page.id}
                        type="button"
                        data-move-target={d.page.id}
                        onClick={() => {
                          movePage(page.id, d.page.id);
                          setMenuOpen(false);
                          setMoverOpen(false);
                        }}
                        className="flex w-full items-center gap-1.5 rounded-[3px] py-[5px] pr-1.5 text-left text-[13px] text-fg/75 hover:bg-surface-hover"
                        style={{ paddingLeft: 6 + d.nivel * 12 }}
                      >
                        {d.page.icon ? (
                          <PageIcon icon={d.page.icon} size={13} />
                        ) : (
                          <Icon name={d.page.isFolder ? "folder" : "file"} size={13} className="shrink-0 text-fg-tenue" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{d.page.title || "Sin título"}</span>
                      </button>
                    ))}
                    {destinos.length === 0 && (
                      <p className="px-1.5 py-2 text-[12px] text-fg-tenue">Ningún destino coincide.</p>
                    )}
                  </div>
                </div>
              ) : null}
              {moverOpen ? null : (
                <>
              <MenuItem icon={<Icon name="trash" size={15} />} danger onClick={() => { trashPage(page.id); setMenuOpen(false); }}>
                Mover a la papelera
              </MenuItem>
              <MenuItem
                icon={<Icon name="lock" size={15} />}
                onClick={() => { toggleLock(page.id); setMenuOpen(false); }}
              >
                {page.locked ? "Desbloquear página" : "Bloquear página"}
              </MenuItem>
              <MenuItem icon={<Icon name="copy" size={15} />} onClick={() => { duplicatePage(page.id); setMenuOpen(false); }}>
                Duplicar
              </MenuItem>
              <MenuItem icon={<Icon name="type" size={15} />} onClick={() => { setRenamingId(page.id); setMenuOpen(false); }}>
                Renombrar
              </MenuItem>
              <MenuItem
                icon={<Icon name={page.favorite ? "star-filled" : "star"} size={15} />}
                onClick={() => { toggleFavorite(page.id); setMenuOpen(false); }}
              >
                {page.favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Icon name="link" size={15} />} onClick={() => { void copiarTexto(enlaceDePagina(page.id)); setMenuOpen(false); }}>
                Copiar enlace
              </MenuItem>
              <MenuItem icon={<Icon name="plus" size={15} />} onClick={() => { createPage(page.id); setMenuOpen(false); }}>
                Agregar subpágina
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Icon name="dock" size={15} />} onClick={() => setMoverOpen(true)}>
                Mover a…
              </MenuItem>
              <MenuItem
                icon={<Icon name="folder" size={15} />}
                onClick={() => {
                  const id = createFolder(page.id);
                  if (!isOpen) toggleExpanded(page.id);
                  selectPage(id);
                  setMenuOpen(false);
                }}
              >
                Agregar subcarpeta
              </MenuItem>
                </>
              )}
            </Popover>
          </div>
        </div>
      </div>

      {hasKids && isOpen ? (
        <div>
          {kids.map((k) => (
            <PageNode
              key={k.id}
              page={k}
              depth={depth + 1}
              renamingId={renamingId}
              setRenamingId={setRenamingId}
              onPreviewFile={onPreviewFile}
            />
          ))}
        </div>
      ) : null}

      {/* archivos de la carpeta, listados dentro del árbol para no tener que
          entrar a la carpeta a buscarlos */}
      {isOpen && propios.length > 0 ? (
        <div>
          {propios.map((file) => (
            <button
              key={file.id}
              type="button"
              data-file-row={file.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(MIME_ARCHIVO, file.id);
                // text/plain hace que el arrastre funcione también en Firefox
                e.dataTransfer.setData("text/plain", file.name);
                e.dataTransfer.effectAllowed = "move";
              }}
              onClick={() => onPreviewFile(file.id)}
              title={`${file.name} · ${formatBytes(file.size)} — arrastralo a otra carpeta para moverlo`}
              className="flex h-[25px] w-full items-center gap-1.5 rounded-[4px] pr-1 text-[13px] text-fg/70 transition-colors hover:bg-surface-hover active:cursor-grabbing"
              style={{ paddingLeft: 6 + (depth + 1) * 14 + 20 }}
            >
              <Icon name="file" size={13} className="shrink-0 text-fg-tenue" />
              <span className="min-w-0 flex-1 truncate text-left">{file.name}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Fila de utilidad (Search / Home / Inbox / Settings)                        */
/* -------------------------------------------------------------------------- */
function UtilRow({
  icon,
  label,
  onClick,
  right,
  active,
  marca,
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  right?: React.ReactNode;
  active?: boolean;
  /** marca para las suites: no cambia nada en pantalla */
  marca?: string;
}) {
  return (
    <button
      type="button"
      data-util={marca}
      onClick={onClick}
      className={cx(
        "flex h-[27px] w-full items-center gap-2 rounded-[4px] px-[6px] text-left text-[14px] transition-colors",
        active ? "bg-surface-active text-fg" : "text-fg/80 hover:bg-surface-hover",
      )}
    >
      <span className="flex h-[18px] w-[18px] items-center justify-center text-fg-tenue">
        <Icon name={icon} size={16} />
      </span>
      <span className="flex-1 truncate">{label}</span>
      {right}
    </button>
  );
}

export default function Sidebar() {
  const pages = useStore((s) => s.pages);
  const selectedId = useStore((s) => s.selectedId);
  const expanded = useStore((s) => s.expanded);
  const selectPage = useStore((s) => s.selectPage);
  const createPage = useStore((s) => s.createPage);
  /** un PDF se guarda como adjunto antes de crear su página (ola 50) */
  const addFile = useStore((s) => s.addFile);
  const toggleSidebar = useStore((s) => s.toggleSidebar);
  const setUI = useStore((s) => s.setUI);
  const members = useStore((s) => s.members);
  const teams = useStore((s) => s.teams);
  const yoId = useStore((s) => s.yoId);
  const addTeam = useStore((s) => s.addTeam);
  const renombrarTeam = useStore((s) => s.renombrarTeam);
  const borrarTeam = useStore((s) => s.borrarTeam);
  const setAccesoTeam = useStore((s) => s.setAccesoTeam);
  const alternarMiembroTeam = useStore((s) => s.alternarMiembroTeam);
  const setPageTeam = useStore((s) => s.setPageTeam);
  const plan = useStore((s) => s.plan);
  const resetWorkspace = useStore((s) => s.resetWorkspace);
  /**
   * Atrasadas de todo el workspace, para el aviso de la barra lateral. Se calcula
   * con los datos ya cargados (no hay consulta aparte) y cuenta sólo lo pendiente.
   */
  const atrasadasCount = atrasadas(tareasDe(pages, AUTOR_LOCAL)).length;
  /**
   * Avisos de la bandeja. El «3» que había acá era un número escrito a mano: la
   * entrada abría la paleta de comandos y el contador no medía nada.
   */
  const avisosCount = bandejaDe(pages, AUTOR_LOCAL).total;

  const [wsOpen, setWsOpen] = useState(false);
  const csvRef = useRef<HTMLInputElement>(null);
  const planName = planInfo(plan.tier).name;
  const createFolder = useStore((s) => s.createFolder);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  /** archivo abierto en el visor (se abre desde el árbol o desde una carpeta) */
  const [previewFile, setPreviewFile] = useState<string | null>(null);
  const [collapsedTeams, setCollapsedTeams] = useState<Record<string, boolean>>({});
  /** qué panel de equipo está abierto (miembros y acceso), por id de sección */
  const [equipoAbierto, setEquipoAbierto] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);


  const files = useStore((s) => s.files);
  const fileRef = useRef<HTMLInputElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  /**
   * Arrastre interno del árbol, manejado con **listeners nativos**.
   *
   * Con los handlers de React en cada fila, los `dragover` que llegaban a la
   * fila destino no se despachaban (sólo los de la fila de origen), así que el
   * indicador de destino nunca aparecía. Un único listener sobre la barra,
   * buscando la fila bajo el puntero, evita el problema y deja el código en un
   * solo lugar: qué fila, qué zona y qué hacer al soltar.
   */
  useEffect(() => {
    const barra = asideRef.current;
    if (!barra) return;

    const filaDe = (t: EventTarget | null) =>
      ((t as HTMLElement | null)?.closest?.("[data-page-row]") as HTMLElement | null) ?? null;
    const seccionDe = (t: EventTarget | null) =>
      ((t as HTMLElement | null)?.closest?.("[data-section-drop]") as HTMLElement | null) ?? null;
    const raizDe = (t: EventTarget | null) =>
      ((t as HTMLElement | null)?.closest?.("[data-root-drop]") as HTMLElement | null) ?? null;

    const alArrastrar = (e: DragEvent) => {
      const dt = e.dataTransfer;
      if (!dt) return;
      const tipos = Array.from(dt.types);
      const esArchivo = tipos.includes(MIME_ARCHIVO);
      const esPagina = tipos.includes(MIME_PAGINA);
      if (!esArchivo && !esPagina) return; // los archivos del sistema van por React
      e.preventDefault();
      dt.dropEffect = "move";

      const fila = filaDe(e.target);
      if (fila) {
        if (esArchivo) return pintarZona(fila, "archivo");
        if (paginaArrastrada === fila.dataset.pageRow) return limpiarZona();
        return pintarZona(fila, zonaEnPunto(fila, e.clientY));
      }
      const marco = seccionDe(e.target) ?? raizDe(e.target);
      if (marco) return pintarZona(marco, "dentro");
      limpiarZona();
    };

    const alSalir = (e: DragEvent) => {
      // los eventos de arrastre nativo llegan con 0,0: no dicen nada
      if (e.clientX === 0 && e.clientY === 0) return;
      const r = barra.getBoundingClientRect();
      const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!dentro) limpiarZona();
    };

    const alSoltar = (e: DragEvent) => {
      const dt = e.dataTransfer;
      if (!dt) return;
      const tipos = Array.from(dt.types);
      const esArchivo = tipos.includes(MIME_ARCHIVO);
      const esPagina = tipos.includes(MIME_PAGINA);
      if (!esArchivo && !esPagina) return; // soltar archivos del sistema: lo hace React
      e.preventDefault();
      e.stopPropagation();
      limpiarZona();

      const st = useStore.getState();
      const fila = filaDe(e.target);

      if (fila) {
        const destino = fila.dataset.pageRow ?? "";
        if (esArchivo) {
          const fileId = dt.getData(MIME_ARCHIVO);
          if (!fileId) return;
          st.moveFile(fileId, destino);
          if (!st.expanded[destino]) st.toggleExpanded(destino);
          return;
        }
        const pageId = dt.getData(MIME_PAGINA) || paginaArrastrada;
        paginaArrastrada = null;
        if (!pageId || pageId === destino) return;
        const zona = zonaEnPunto(fila, e.clientY);
        if (zona === "dentro") {
          st.movePageTo(pageId, destino, 0);
          if (!st.expanded[destino]) st.toggleExpanded(destino);
          return;
        }
        // antes / después: se inserta entre los hermanos de la fila destino
        const padreId = st.pages[destino]?.parentId ?? null;
        const hermanos = Object.values(st.pages)
          .filter((p) => p.parentId === padreId && !p.trashed)
          .sort((a, b) => a.order - b.order);
        const indice = hermanos.findIndex((p) => p.id === destino);
        st.movePageTo(pageId, padreId, zona === "antes" ? Math.max(0, indice) : indice + 1);
        return;
      }

      if (esArchivo) {
        const fileId = dt.getData(MIME_ARCHIVO);
        if (fileId) st.moveFile(fileId, null);
        return;
      }
      const pageId = dt.getData(MIME_PAGINA) || paginaArrastrada;
      paginaArrastrada = null;
      if (!pageId) return;
      const espacio = seccionDe(e.target)?.dataset.sectionDrop as "private" | "team" | undefined;
      st.movePageTo(pageId, null, Number.MAX_SAFE_INTEGER, espacio);
    };

    const alTerminar = () => {
      paginaArrastrada = null;
      limpiarZona();
    };

    barra.addEventListener("dragover", alArrastrar);
    barra.addEventListener("dragleave", alSalir);
    // en captura: resuelve el soltado interno antes de que React lo vea
    barra.addEventListener("drop", alSoltar, true);
    document.addEventListener("dragend", alTerminar);
    return () => {
      barra.removeEventListener("dragover", alArrastrar);
      barra.removeEventListener("dragleave", alSalir);
      barra.removeEventListener("drop", alSoltar, true);
      document.removeEventListener("dragend", alTerminar);
    };
  }, []);

  /** importa .md / .txt como página nueva con bloques reales */
  /**
   * Importar archivos (informe #58).
   *
   * Markdown y texto van por el camino de siempre; desde 0.53.0 también entran
   * **.docx** (ZIP + XML, sin dependencias) y **.html** de Notion. Lo que no se
   * puede leer se dice con el motivo, en vez de un «no se pudo» que no ayuda.
   */
  const importFiles = async (files: FileList | File[]) => {
    const MAX = 8 * 1024 * 1024; // más que esto no es un documento de notas
    let count = 0;
    for (const file of Array.from(files)) {
      const ext = extensionDe(file.name);
      /**
       * El tope de 8 MB es para **texto** que se convierte en bloques: un `.docx`
       * de 30 MB son 400 páginas de prosa y no tiene sentido meterlo de una vez.
       * Un PDF no se convierte, se guarda tal cual, así que lo que lo limita es el
       * plan de almacenamiento (el mismo tope que cualquier adjunto) y no este.
       */
      if (ext !== "pdf" && file.size > MAX) {
        alert(`"${file.name}" supera los 8 MB.`);
        continue;
      }
      try {
        if (ext === "docx") {
          const { title, blocks } = await docxAPagina(await file.arrayBuffer(), () => uid("blk"));
          createPage(null, { title, icon: "📄", blocks });
          count += 1;
          continue;
        }
        if (ext === "html" || ext === "htm") {
          const { title, blocks } = htmlABloques(await file.text(), () => uid("blk"));
          createPage(null, { title, icon: "📄", blocks });
          count += 1;
          continue;
        }
        /**
         * Evernote (informe #58, ola 45): un `.enex` es XML con **varias notas**
         * adentro, así que se crea una página por nota. El cuerpo es HTML, el
         * mismo camino que el export de Notion.
         */
        if (ext === "enex") {
          const notas = enexAPaginas(await file.text(), () => uid("blk"));
          for (const nota of notas) createPage(null, { title: nota.title, icon: nota.icon ?? "📄", blocks: nota.blocks });
          count += notas.length;
          continue;
        }
        /**
         * Trello y Asana (informe #58, ola 45): el `.json` de un tablero o de una
         * lista de tareas entra como **base de datos** —propiedades, filas y vista
         * de board ya agrupada—, no como texto pegado.
         */
        if (ext === "json") {
          const base = jsonABase(await file.text(), () => uid("row"));
          const id = createPage(null, {
            title: base.title,
            icon: base.icon ?? "🗂️",
            database: {
              properties: base.properties,
              rows: base.rows.map((cells) => ({ id: uid("row"), cells, createdAt: Date.now() })),
              view: base.view,
              groupBy: base.groupBy,
              sorts: [],
              filter: null,
            },
          });
          selectPage(id);
          count += 1;
          setUI({ paletteOpen: false });
          console.warn(`Importado desde ${base.origen}: ${base.rows.length} filas.`);
          continue;
        }
        /**
         * PDF (ola 50): entra **para leerlo**, no para convertirlo en texto.
         *
         * Se guarda el archivo tal cual en IndexedDB (como cualquier adjunto) y se
         * crea una página con un bloque PDF que lo dibuja adentro. Extraer el texto
         * pide una librería de tipografías y descomprimir los flujos: eso queda
         * afuera y la interfaz lo dice, en vez de prometer una búsqueda que no hay.
         */
        if (ext === "pdf") {
          const subido = await addFile(file, null);
          if (!subido.ok || !subido.file) {
            alert(`"${file.name}": ${subido.error ?? "no se pudo guardar el archivo."}`);
            continue;
          }
          const bloqueId = uid("blk");
          const id = createPage(null, {
            title: file.name.replace(/\.pdf$/i, "") || "Documento PDF",
            icon: "📕",
            blocks: [
              {
                id: bloqueId,
                type: "media",
                html: "",
                indent: 0,
                media: { fileId: subido.file.id, kind: "pdf" },
              },
            ],
          });
          selectPage(id);
          setUI({ paletteOpen: false });
          count += 1;
          continue;
        }
        if (ext === "doc" || ext === "zip") {
          alert(`"${file.name}": ${motivoNoImportable(ext)}`);
          continue;
        }
        const text = await file.text();
        const blocks = markdownToBlocks(text, () => uid("blk"));
        const title = inferTitle(blocks, file.name.replace(/\.[^.]+$/, ""));
        createPage(null, { title, icon: "📄", blocks });
        count += 1;
      } catch (e) {
        alert(
          `No se pudo importar "${file.name}". ${e instanceof ErrorImportacion ? e.message : ""}`.trim(),
        );
      }
    }
    if (count > 1) setUI({ paletteOpen: false });
  };

  /**
   * Importar CSV (informe #58): el archivo se convierte en una **base de datos**
   * —propiedades, filas y tipos—, no en texto pegado. Así lo importado se puede
   * filtrar, ordenar, agrupar y resumir con lo que ya existe.
   */
  const importarCsv = async (file: File) => {
    const MAX = 8 * 1024 * 1024;
    if (file.size > MAX) {
      alert(`"${file.name}" supera los 8 MB.`);
      return;
    }
    try {
      const texto = await file.text();
      const { propiedades, filasListas, columnas, vacias } = csvABase(texto, () => uid("row"));
      if (columnas.length === 0 || filasListas.length === 0) {
        alert(`"${file.name}" no tiene filas para importar.`);
        return;
      }
      const titulo = file.name.replace(/\.[^.]+$/, "") || "Importado";
      const id = createPage(null, {
        title: titulo,
        icon: "🗂️",
        database: {
          properties: propiedades,
          rows: filasListas,
          view: "table",
          /**
           * El tablero agrupa por la columna más útil para dividir, no por la
           * primera a secas: antes un CSV cuyo primer campo era el título dejaba
           * el tablero con todas las filas en «sin grupo» y sin decir por qué.
           *
           * El orden de preferencia es estado/selección → fecha → cualquier otra
           * agrupable. Desde 0.45.0 un número y un texto también se agrupan
           * (informe #34), y agrupar un importe de un CSV da una columna por
           * importe: mejor el estado si lo hay.
           */
          groupBy:
            (propiedades.find((pr) => pr.type === "status" || pr.type === "select") ??
              propiedades.find((pr) => pr.type === "date") ??
              propiedades.find((pr) => agrupable(pr.type)))?.id ?? "",
          sorts: [],
          filter: null,
        },
      });
      // una base con más columnas que las que entran en pantalla se abre igual: el
      // usuario ve el encabezado y decide qué ocultar
      selectPage(id);
      if (vacias > 0) {
        console.warn(`Importadas ${filasListas.length} filas de ${file.name}; ${vacias} vacías descartadas.`);
      }
    } catch {
      alert(`No se pudo importar "${file.name}".`);
    }
  };

  const favorites = Object.values(pages).filter((p) => p.favorite && !p.trashed);
  /** archivos que no están dentro de ninguna carpeta: antes no se veían en
   *  ningún lado, así que sacarlos de una carpeta los hacía desaparecer */
  const sueltos = files.filter((f) => f.folderId === null).sort((a, b) => a.name.localeCompare(b.name));
  const trashedCount = Object.values(pages).filter((p) => p.trashed).length;
  /**
   * Secciones de la barra lateral (informe #38): «Privado», un bloque por equipo y
   * un «Equipo» final para lo que no tiene equipo asignado (páginas de antes de
   * esta versión). Se filtran las que el miembro activo **no puede ver**, que es lo
   * que hace que un permiso sirva de algo en un dispositivo compartido.
   */
  const raices = childrenOf(pages, null).filter((p) => !p.trashed && puedeVer(p, teams, yoId));
  const secciones: { key: string; label: string; emoji?: string; teamId: string | null; items: Page[] }[] = [
    { key: "private", label: "Privado", teamId: null, items: raices.filter((p) => p.space === "private") },
    ...teams.map((t) => ({
      key: t.id,
      label: t.name,
      emoji: t.emoji,
      teamId: t.id,
      items: raices.filter((p) => p.teamId === t.id),
    })),
    {
      key: "team",
      label: "Equipo",
      teamId: null,
      items: raices.filter((p) => p.space === "team" && (!p.teamId || !teams.some((t) => t.id === p.teamId))),
    },
  ];

  return (
    <aside
      ref={asideRef}
      className={cx(
        "flex h-full w-[240px] shrink-0 flex-col border-r border-line bg-surface-side text-fg/80 select-none",
        dropActive && "ring-2 ring-inset ring-accent/50",
      )}
      aria-label="Barra lateral"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files?.length) return;
        e.preventDefault();
        setDropActive(false);
        void importFiles(e.dataTransfer.files);
      }}
    >
      {/* ---------------------------- workspace ---------------------------- */}
      <div className="relative px-2 pt-2">
        <button
          type="button"
          data-root-drop
          onClick={() => setWsOpen((v) => !v)}
          title="Arrastrá un archivo acá para sacarlo de su carpeta"
          className="flex h-[40px] w-full items-center gap-2 rounded-[4px] px-2 transition-colors hover:bg-surface-hover"
        >
          <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px] bg-[#37352f] text-[11px] font-bold text-white">
            N
          </span>
          <span className="min-w-0 flex-1 truncate text-left text-[14px] font-medium text-fg">Acme Inc</span>
          <Icon name="chevron-down" size={13} className="shrink-0 text-fg-tenue" />
        </button>

        <Popover open={wsOpen} onClose={() => setWsOpen(false)} width={260} className="-left-1">
          <div className="flex items-center gap-2 px-2 py-2">
            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-[5px] bg-[#37352f] text-[12px] font-bold text-white">
              N
            </span>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-medium text-fg">Acme Inc</div>
              <div className="text-[12px] text-fg-tenue">
                {planLabel(plan)} · {members.length} {members.length === 1 ? "miembro" : "miembros"}
              </div>
            </div>
          </div>
          <MenuSeparator />
          <MenuItem
            icon={<Icon name="user" size={15} />}
            onClick={() => {
              setUI({ shareOpen: true });
              setWsOpen(false);
            }}
          >
            Invitar a miembros
          </MenuItem>
          <MenuItem
            icon={<Icon name="star" size={15} />}
            onClick={() => {
              setUI({ settingsOpen: true, settingsTab: "Plan" });
              setWsOpen(false);
            }}
          >
            Suscripción · {planName}
          </MenuItem>
          <MenuItem icon={<Icon name="settings" size={15} />} onClick={() => { setUI({ settingsOpen: true }); setWsOpen(false); }}>
            Configuración
          </MenuItem>
          <MenuItem
            icon={<Icon name="template" size={15} />}
            onClick={() => {
              setUI({ plantillasOpen: true });
              setWsOpen(false);
            }}
          >
            Plantillas
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={<Icon name="graph" size={15} />}
            data-menu="mapa"
            onClick={() => {
              setUI({ grafoOpen: true });
              setWsOpen(false);
            }}
          >
            Mapa de enlaces
          </MenuItem>
          <MenuItem
            icon={<Icon name="arrow-down" size={15} />}
            onClick={() => {
              if (confirm("¿Restablecer el workspace a los datos de ejemplo? Se pierden tus cambios.")) resetWorkspace();
              setWsOpen(false);
            }}
          >
            Restablecer datos de ejemplo
          </MenuItem>
        </Popover>
      </div>

      <FilePreview fileId={previewFile} onClose={() => setPreviewFile(null)} />

      {/* ---------------------------- utilidades ---------------------------- */}
      <div className="mt-1 space-y-px px-2">
        <UtilRow icon="search" label="Buscar" onClick={() => setUI({ paletteOpen: true })} right={<span className="text-[12px] text-fg-tenue">⌘K</span>} />
        <UtilRow icon="home" label="Inicio" onClick={() => {
          const home = Object.values(pages).find((p) => !p.trashed && p.parentId === null && p.favorite) ?? childrenOf(pages, null)[0];
          if (home) selectPage(home.id);
        }} />
        <UtilRow
          icon="target"
          label="Mis tareas"
          marca="mis-tareas"
          onClick={() => setUI({ misTareasOpen: true })}
          right={
            atrasadasCount > 0 ? (
              <span className="flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#eb5757] px-1 text-[10px] font-semibold text-white">
                {atrasadasCount}
              </span>
            ) : undefined
          }
        />
        <UtilRow
          icon="inbox"
          label="Bandeja de entrada"
          marca="bandeja"
          onClick={() => setUI({ bandejaOpen: true })}
          right={
            avisosCount > 0 ? (
              <span className="flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#eb5757] px-1 text-[10px] font-semibold text-white">
                {avisosCount}
              </span>
            ) : undefined
          }
        />
        <UtilRow icon="settings" label="Configuración" onClick={() => setUI({ settingsOpen: true })} />
      </div>

      <div className="mx-2 my-2 h-px bg-line" />

      {/* ------------------------------ scroll ------------------------------ */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {/* Favoritos */}
        {favorites.length > 0 && (
          <section className="mb-3">
            <div className="flex h-[24px] items-center justify-between px-[6px] text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
              Favoritos
            </div>
            {favorites.map((p) => (
              <div
                key={p.id}
                className={cx(
                  "group flex h-[27px] items-center gap-1.5 rounded-[4px] px-[6px] text-[14px] transition-colors",
                  selectedId === p.id ? "bg-surface-active text-fg" : "hover:bg-surface-hover",
                )}
              >
                <span className="flex h-[18px] w-[18px] items-center justify-center text-[13px]">
                  {p.icon ? <PageIcon icon={p.icon} size={14} /> : "📄"}
                </span>
                <button type="button" onClick={() => selectPage(p.id)} className="min-w-0 flex-1 truncate text-left">
                  {p.title || "Sin título"}
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Secciones: privado, un bloque por equipo y el «Equipo» genérico (#38) */}
        {secciones.map((sec) => {
          const collapsed = collapsedTeams[sec.key];
          const equipo = sec.teamId ? teams.find((t) => t.id === sec.teamId) : undefined;
          const detalleAbierto = equipoAbierto === sec.key;
          return (
            <section key={sec.key} data-section-drop={sec.key} data-seccion-equipo={sec.teamId ?? undefined} className="mb-2">
              <div className="group flex h-[24px] items-center justify-between px-[2px]">
                <button
                  type="button"
                  onClick={() => setCollapsedTeams((c) => ({ ...c, [sec.key]: !c[sec.key] }))}
                  className="flex min-w-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue hover:text-fg-tenue"
                >
                  <Icon name="chevron-right" size={11} className={cx("transition-transform", !collapsed && "rotate-90")} />
                  {sec.emoji && <span className="text-[11px] normal-case">{sec.emoji}</span>}
                  <span className="truncate">{sec.label}</span>
                </button>
                <span className="flex items-center opacity-0 transition-opacity group-hover:opacity-100">
                  {equipo && (
                    <>
                      <button
                        type="button"
                        data-equipo-opciones={equipo.id}
                        aria-label={`Opciones del equipo ${equipo.name}`}
                        title="Miembros y acceso del equipo"
                        onClick={() => setEquipoAbierto(detalleAbierto ? null : sec.key)}
                        className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.08] hover:text-fg/70"
                      >
                        <Icon name="user" size={13} />
                      </button>
                      <Popover open={detalleAbierto} onClose={() => setEquipoAbierto(null)} align="start" width={250}>
                        <div className="px-1 pb-1">
                          <input
                            aria-label="Nombre del equipo"
                            data-equipo-nombre={equipo.id}
                            defaultValue={equipo.name}
                            onBlur={(e) => renombrarTeam(equipo.id, e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                            className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none focus:border-accent/60"
                          />
                        </div>
                        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                          Acceso del equipo
                        </div>
                        {NIVELES_ACCESO.map((nivel) => (
                          <MenuItem
                            key={nivel}
                            data-equipo-acceso={nivel}
                            active={equipo.acceso === nivel}
                            icon={equipo.acceso === nivel ? <Icon name="check" size={12} /> : <span className="w-3" />}
                            onClick={() => setAccesoTeam(equipo.id, nivel)}
                          >
                            {NIVEL_ACCESO_LABEL[nivel]}
                          </MenuItem>
                        ))}
                        <MenuSeparator />
                        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                          Miembros
                        </div>
                        <div className="max-h-[180px] overflow-y-auto">
                          {members.map((m) => (
                            <MenuItem
                              key={m.id}
                              data-equipo-miembro={m.id}
                              data-dentro={equipo.members.includes(m.id) ? "1" : "0"}
                              active={equipo.members.includes(m.id)}
                              icon={
                                equipo.members.includes(m.id) ? <Icon name="check" size={12} /> : <span className="w-3" />
                              }
                              onClick={() => alternarMiembroTeam(equipo.id, m.id)}
                            >
                              {m.name}
                            </MenuItem>
                          ))}
                        </div>
                        <MenuSeparator />
                        <MenuItem
                          data-equipo-borrar={equipo.id}
                          danger
                          icon={<Icon name="trash" size={13} />}
                          onClick={() => {
                            borrarTeam(equipo.id);
                            setEquipoAbierto(null);
                          }}
                        >
                          Borrar equipo
                        </MenuItem>
                        <div className="px-2 py-1 text-[11px] leading-snug text-fg-tenue">
                          Borrar el equipo no borra sus páginas: quedan en «Equipo».
                        </div>
                      </Popover>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={`Nueva carpeta en ${sec.label}`}
                    title="Nueva carpeta"
                    onClick={() => {
                      const id = createFolder(null);
                      selectPage(id);
                    }}
                    className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.08] hover:text-fg/70"
                  >
                    <Icon name="folder" size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Nueva página en ${sec.label}`}
                    onClick={() => {
                      /**
                       * Una página nueva en la sección de un equipo **pertenece** a
                       * ese equipo: se crea y se le asigna el `teamId`, que es lo que
                       * la hace aparecer acá y heredar el acceso del equipo.
                       */
                      const id = createPage(null, { space: sec.teamId ? "team" : sec.key === "team" ? "team" : "private" });
                      if (sec.teamId) setPageTeam(id, sec.teamId);
                      selectPage(id);
                    }}
                    className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.08] hover:text-fg/70"
                  >
                    <Icon name="plus" size={13} />
                  </button>
                </span>
              </div>

              {!collapsed &&
                sec.items.map((p) => (
                  <PageNode
                    key={p.id}
                    page={p}
                    depth={0}
                    renamingId={renamingId}
                    setRenamingId={setRenamingId}
                    onPreviewFile={setPreviewFile}
                  />
                ))}
              {!collapsed && sec.items.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const id = createPage(null, { space: sec.teamId ? "team" : sec.key === "team" ? "team" : "private" });
                    if (sec.teamId) setPageTeam(id, sec.teamId);
                    selectPage(id);
                  }}
                  className="flex h-[27px] w-full items-center gap-1.5 rounded-[4px] px-[6px] text-[13px] text-fg-tenue hover:bg-surface-hover"
                >
                  <Icon name="plus" size={13} /> Nueva página
                </button>
              )}
            </section>
          );
        })}

        {/* alta de equipos: la sección nueva aparece al instante */}
        <button
          type="button"
          data-equipo-nuevo
          onClick={() => {
            const id = addTeam("Equipo nuevo");
            setEquipoAbierto(id);
          }}
          className="mb-2 flex h-[26px] w-full items-center gap-1.5 rounded-[4px] px-[6px] text-[12.5px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
        >
          <Icon name="plus" size={12} /> Nuevo equipo
        </button>

        {/* Archivos sin carpeta: destino de "arrastrar a la cabecera" */}
        {sueltos.length > 0 && (
          <section className="mb-2">
            <div className="flex h-[24px] items-center px-[6px] text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
              Archivos · {sueltos.length}
            </div>
            {sueltos.map((file) => (
              <button
                key={file.id}
                type="button"
                data-file-row={file.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(MIME_ARCHIVO, file.id);
                  e.dataTransfer.setData("text/plain", file.name);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onClick={() => setPreviewFile(file.id)}
                title={`${file.name} · ${formatBytes(file.size)} — arrastralo a una carpeta para moverlo`}
                className="flex h-[26px] w-full items-center gap-1.5 rounded-[4px] px-[6px] text-[13px] text-fg/70 transition-colors hover:bg-surface-hover active:cursor-grabbing"
              >
                <Icon name="file" size={13} className="shrink-0 text-fg-tenue" />
                <span className="min-w-0 flex-1 truncate text-left">{file.name}</span>
              </button>
            ))}
          </section>
        )}
      </div>

      {/* ------------------------------ footer ------------------------------ */}
      <div className="space-y-px border-t border-line px-2 py-2">
        <UtilRow icon="plus" label="Nueva página" onClick={() => createPage(null)} />
        <UtilRow icon="template" label="Plantillas" marca="plantillas" onClick={() => setUI({ plantillasOpen: true })} />
        <UtilRow
          icon="upload"
          label="Importar archivos"
          marca="importar-archivos"
          onClick={() => fileRef.current?.click()}
        />
        <UtilRow icon="copy" label="Pegar Markdown" onClick={() => setUI({ pasteOpen: true })} />
        <UtilRow icon="table" label="Importar CSV" marca="importar-csv" onClick={() => csvRef.current?.click()} />
        <input
          ref={csvRef}
          data-importar-csv
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importarCsv(file);
            e.target.value = "";
          }}
        />
        <input
          ref={fileRef}
          data-importar-archivos
          type="file"
          accept=".md,.markdown,.txt,.docx,.html,.htm,.enex,.json,.pdf,text/markdown,text/plain,text/html,application/json,application/xml,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void importFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <UtilRow
          icon="trash"
          label="Papelera"
          onClick={() => setUI({ trashOpen: true })}
          right={trashedCount > 0 ? <span className="text-[12px] text-fg-tenue">{trashedCount}</span> : undefined}
        />
        <button
          type="button"
          onClick={toggleSidebar}
          className="flex h-[27px] w-full items-center gap-2 rounded-[4px] px-[6px] text-left text-[14px] text-fg-tenue transition-colors hover:bg-surface-hover"
        >
          <span className="flex h-[18px] w-[18px] items-center justify-center">
            <Icon name="panel" size={16} />
          </span>
          <span className="flex-1">Contraer barra</span>
          <span className="text-[12px] text-fg-tenue">⌘\</span>
        </button>
      </div>

      {/* mantiene el árbol expandido al cambiar de página */}
      <span className="hidden">{Object.keys(expanded).length}</span>
    </aside>
  );
}
