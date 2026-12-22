"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import PageIcon from "./PageIcon";
import { emptyBlock, requestBlockFocus, takeBlockFocus, useStore } from "@/lib/store";
import { sanitizeInlineHtml } from "@/lib/sanitize";
import { useReadAloud } from "@/components/tts/useReadAloud";
import { htmlToText } from "@/lib/speech";
import { looksLikeMarkdown, markdownToBlocks } from "@/lib/markdown";
import { convertirFormulasEnRaiz } from "@/lib/math";
import {
  addColumn,
  addRow,
  newTable,
  getCell,
  normalizeTable,
  removeColumn,
  removeRow,
  setCell,
  tableColumns,
  alternarCombinacion,
  celdaTapada,
  mergeEn,
  mergesValidos,
  separarCombinacion,
  alternarEncabezado,
  setAlineacion,
  setAncho,
} from "@/lib/table";
import type { Block, BlockType, MediaData, Page, TableData } from "@/lib/types";
import { COLOR_KEYS, PILL, bloquesOcultos, cx, tieneHijos, uid } from "@/lib/utils";
import MediaBlock from "./MediaBlock";
import BookmarkBlock from "./BookmarkBlock";
import MathBlock from "./MathBlock";
import SyncedBlock from "./SyncedBlock";
import CodeBlock from "./CodeBlock";
import { paginasEnlazables } from "@/lib/backlinks";
import { fechasRapidas, htmlMencionFecha, htmlMencionPersona, textoDeFecha } from "@/lib/menciones";
import { PEOPLE } from "@/lib/seed";
import { BaseInline, Panel } from "./BaseInline";
import BotonBloqueView from "./BotonBloque";

/** Una fila del menú de menciones: persona o fecha, ya con su HTML armado. */
interface OpcionMencion {
  clave: string;
  tipo: "persona" | "fecha";
  etiqueta: string;
  detalle: string;
  html: string;
}

/* -------------------------------------------------------------------------- */
/*  Utilidades de selección / caret                                            */
/* -------------------------------------------------------------------------- */
/**
 * Deja el caret al principio, al final o en un desplazamiento de texto.
 *
 * El desplazamiento hace falta para los comandos que insertan una plantilla
 * (`/formula` deja `$ $` con el caret en el medio): sin él el usuario tendría
 * que mover el cursor a mano antes de escribir la fórmula.
 */
function placeCaret(el: HTMLElement, at: "start" | "end" | number) {
  const range = document.createRange();
  const sel = window.getSelection();
  if (typeof at === "number") {
    const nodos: Text[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodos.push(n as Text);
    let cursor = 0;
    let puesto = false;
    for (const nodo of nodos) {
      const fin = cursor + nodo.data.length;
      if (at <= fin) {
        range.setStart(nodo, Math.max(0, Math.min(at - cursor, nodo.data.length)));
        puesto = true;
        break;
      }
      cursor = fin;
    }
    if (!puesto) {
      range.selectNodeContents(el);
      range.collapse(false);
    } else {
      range.collapse(true);
    }
  } else if (at === "start") {
    range.setStart(el, 0);
    range.collapse(true);
  } else {
    range.selectNodeContents(el);
    range.collapse(false);
  }
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** Texto que hay antes del caret (para detectar disparadores como `[[`). */
function textoAntesDelCaret(el: HTMLElement): string {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return "";
  const live = sel.getRangeAt(0);
  const probe = document.createRange();
  probe.selectNodeContents(el);
  try {
    probe.setEnd(live.startContainer, live.startOffset);
  } catch {
    return "";
  }
  return probe.toString();
}

function caretAtStart(el: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const live = sel.getRangeAt(0);
  const probe = document.createRange();
  probe.selectNodeContents(el);
  probe.setEnd(live.startContainer, live.startOffset);
  return probe.toString().length === 0;
}

function caretAtEnd(el: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const live = sel.getRangeAt(0);
  const probe = document.createRange();
  probe.selectNodeContents(el);
  probe.setStart(live.endContainer, live.endOffset);
  return probe.toString().length === 0;
}

/** Parte el contenido del bloque en el caret. Devuelve [izquierda, derecha]. */
function splitAtCaret(el: HTMLElement): [string, string] {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return [el.innerHTML, ""];
  const live = sel.getRangeAt(0);
  const after = live.cloneRange();
  after.selectNodeContents(el);
  try {
    after.setStart(live.endContainer, live.endOffset);
  } catch {
    return [el.innerHTML, ""];
  }
  const frag = after.extractContents();
  const holder = document.createElement("div");
  holder.appendChild(frag);
  return [el.innerHTML, holder.innerHTML];
}

/* -------------------------------------------------------------------------- */
/*  Bloque de tabla                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Celda editable.
 *
 * Repite el patrón de `Editable`: escribimos `innerHTML` sólo cuando difiere de
 * lo que hay en el DOM. Sin eso, cada tecla re-renderiza y el caret salta.
 */
function Cell({
  html,
  row,
  col,
  header,
  align,
  onCommit,
  onKey,
}: {
  html: string;
  row: number;
  col: number;
  header: boolean;
  align: "left" | "center" | "right";
  onCommit: (value: string) => void;
  onKey: (e: React.KeyboardEvent<HTMLDivElement>, row: number, col: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }, [html]);

  return (
    <div
      ref={ref}
      data-cell={`${row}:${col}`}
      role="textbox"
      aria-label={`Celda de la fila ${row + 1}, columna ${col + 1}`}
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onInput={(e) => {
        // igual que en un bloque: la fórmula se dibuja cuando el caret ya no la toca
        convertirFormulasEnRaiz(e.currentTarget);
        onCommit(e.currentTarget.innerHTML);
      }}
      onBlur={(e) => {
        if (convertirFormulasEnRaiz(e.currentTarget, { ignorarCaret: true }).veces) onCommit(e.currentTarget.innerHTML);
      }}
      onKeyDown={(e) => onKey(e, row, col)}
      className={cx(
        "min-h-[30px] w-full whitespace-pre-wrap px-2 py-[5px] text-[13.5px] leading-[1.5] outline-none",
        "focus:bg-accent/[0.06]",
        header && "font-medium text-fg",
        align === "center" && "text-center",
        align === "right" && "text-right",
      )}
    />
  );
}

/**
 * Tabla con celdas editables.
 *
 * `Enter` baja a la celda de abajo (y crea la fila si hace falta); `Tab` y
 * `Shift+Tab` navegan de forma nativa porque cada celda es un elemento
 * enfocable. La barra de acciones aparece al pasar el mouse.
 */
function TableBlock({ page, block }: { page: Page; block: Block }) {
  const setBlockTable = useStore((s) => s.setBlockTable);
  const [hover, setHover] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const table: TableData = normalizeTable(
    block.table ?? { header: ["Columna 1", "Columna 2"], rows: [["", ""]] },
  );
  const cols = tableColumns(table);

  const commit = (row: number, col: number, value: string) =>
    setBlockTable(page.id, block.id, setCell(table, row, col, sanitizeInlineHtml(value)));

  const focusCell = (row: number, col: number) => {
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`);
    if (el) {
      el.focus();
      placeCaret(el, "end");
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>, row: number, col: number) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (row + 1 < table.rows.length) {
        focusCell(row + 1, col);
      } else {
        setBlockTable(page.id, block.id, addRow(table));
        // la fila nueva se monta en el próximo frame
        requestAnimationFrame(() => focusCell(table.rows.length, col));
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      (e.currentTarget as HTMLElement).blur();
    }
  };

  /**
   * Selección de celdas para combinar (informe #13).
   *
   * Un clic marca la esquina; con Mayús se marca la otra y queda un rectángulo.
   * Se guarda en el componente y no en el bloque: es una selección de pantalla,
   * no un dato del documento.
   */
  const [desde, setDesde] = useState<{ r: number; c: number } | null>(null);
  const [hasta, setHasta] = useState<{ r: number; c: number } | null>(null);
  const merges = mergesValidos(table);
  const r1 = desde && hasta ? Math.min(desde.r, hasta.r) : null;
  const r2 = desde && hasta ? Math.max(desde.r, hasta.r) : null;
  const c1 = desde && hasta ? Math.min(desde.c, hasta.c) : null;
  const c2 = desde && hasta ? Math.max(desde.c, hasta.c) : null;
  const seleccion = desde && hasta && r1 !== null;
  const varias = seleccion && (r2! > r1! || c2! > c1!);
  // «Separar» se ofrece con un solo clic sobre una celda combinada: no hace falta
  // marcar un rectángulo para deshacerlo
  const hayMerge = !!desde && !varias && !!mergeEn(table, desde.r, desde.c);
  const enSeleccion = (r: number, c: number) =>
    !!seleccion && r >= r1! && r <= r2! && c >= c1! && c <= c2!;

  /** fila de la grilla donde arranca el cuerpo (1 si el encabezado está oculto) */
  const fila0 = table.sinEncabezado ? 1 : 2;
  /** columna sobre la que actúan los botones de estilo: la de la celda elegida */
  const colSel = desde?.c ?? null;

  const marcar = (e: React.MouseEvent, r: number, c: number) => {
    if (e.shiftKey && desde) setHasta({ r, c });
    else {
      setDesde({ r, c });
      setHasta(null);
    }
  };

  return (
    <div
      className="my-2 w-full"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        ref={gridRef}
        className="w-full overflow-x-auto rounded-[4px] border border-line"
        role="table"
      >
        {/*
          Una grilla de CSS y no filas flex: una celda combinada tiene que ocupar
          dos o tres columnas **y** dos filas, y con flex eso se logra a fuerza de
          anchos fijos. Cada celda se ubica en su coordenada explícita, así lo
          combinado y lo suelto comparten la misma grilla.
        */}
        <div
          className="grid min-w-full"
          style={{
            gridTemplateColumns: table.anchos
              ? table.anchos.map((w) => `minmax(0, ${w}fr)`).join(" ")
              : `repeat(${cols}, minmax(0, 1fr))`,
          }}
        >
          {/*
            `display: contents` deja que las celdas sigan siendo hijas de la grilla
            pero mantiene una fila real en el DOM: sin eso, las suites y los
            lectores de pantalla se quedan sin «filas».
          */}
          {!table.sinEncabezado && (
          <div role="row" style={{ display: "contents" }}>
          {Array.from({ length: cols }, (_, c) => (
            <div
              key={`h${c}`}
              role="columnheader"
              style={{ gridRow: 1, gridColumn: c + 1 }}
              className={cx("min-w-0 border-b border-line bg-surface-hover/70", c > 0 && "border-l")}
            >
              <Cell
                html={getCell(table, -1, c)}
                row={-1}
                col={c}
                header
                align={table.align?.[c] ?? "left"}
                onCommit={(value) => commit(-1, c, value)}
                onKey={onKey}
              />
            </div>
          ))}
          </div>
          )}

          {table.rows.map((_row, r) => (
            <div key={`r${r}`} role="row" style={{ display: "contents" }}>
            {Array.from({ length: cols }, (_, c) => {
              // una celda tapada por una combinación no se dibuja: la dibuja la de origen
              if (celdaTapada(table, r, c)) return null;
              const m = merges.find((x) => x.r === r && x.c === c);
              return (
                <div
                  key={`c${r}:${c}`}
                  role="cell"
                  data-tabla-celda={`${r}:${c}`}
                  aria-selected={enSeleccion(r, c) || undefined}
                  onMouseDown={(e) => marcar(e, r, c)}
                  style={{
                    // la fila 1 de la grilla es el encabezado; si está oculto, el cuerpo sube
                    gridRow: m ? `${r + fila0} / span ${m.h}` : r + fila0,
                    gridColumn: m ? `${c + 1} / span ${m.w}` : c + 1,
                  }}
                  className={cx(
                    "min-w-0",
                    r > 0 && "border-t border-line",
                    c > 0 && "border-l border-line",
                    m && "bg-surface-hover/30",
                    enSeleccion(r, c) && "bg-accent/10",
                  )}
                >
                  <Cell
                    html={getCell(table, r, c)}
                    row={r}
                    col={c}
                    header={false}
                    align={table.align?.[c] ?? "left"}
                    onCommit={(value) => commit(r, c, value)}
                    onKey={onKey}
                  />
                </div>
              );
            })}
            </div>
          ))}
        </div>
      </div>

      {/* acciones */}
      <div
        className={cx(
          // `flex-wrap`: con los controles de columna la barra ya no entra en una
          // línea en una columna angosta, y una barra que se sale del bloque deja
          // botones inalcanzables (y el ratón sale del bloque, que la esconde)
          "mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-fg-tenue transition-opacity",
          hover ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <button
          type="button"
          onClick={() => setBlockTable(page.id, block.id, addRow(table))}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80"
        >
          + Fila
        </button>
        <button
          type="button"
          onClick={() => setBlockTable(page.id, block.id, addColumn(table))}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80"
        >
          + Columna
        </button>
        <span className="text-fg/20">·</span>
        <button
          type="button"
          onClick={() => setBlockTable(page.id, block.id, removeRow(table, table.rows.length - 1))}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80"
        >
          − Fila
        </button>
        <button
          type="button"
          onClick={() => setBlockTable(page.id, block.id, removeColumn(table, cols - 1))}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80"
        >
          − Columna
        </button>
        <span className="text-fg/20">·</span>
        <button
          type="button"
          data-tabla-combinar
          disabled={!varias}
          title="Combinar las celdas elegidas (clic y Mayús+clic)"
          onClick={() => {
            if (!desde || !hasta) return;
            setBlockTable(page.id, block.id, alternarCombinacion(table, desde, hasta));
            setDesde(null);
            setHasta(null);
          }}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80 disabled:opacity-35"
        >
          Combinar
        </button>
        <button
          type="button"
          data-tabla-separar
          disabled={!hayMerge}
          onClick={() => {
            if (!desde) return;
            setBlockTable(page.id, block.id, separarCombinacion(table, desde.r, desde.c));
            setDesde(null);
            setHasta(null);
          }}
          className="rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80 disabled:opacity-35"
        >
          Separar
        </button>
        <span className="text-fg/20">·</span>
        <button
          type="button"
          data-tabla-encabezado
          aria-pressed={!table.sinEncabezado}
          title={
            table.sinEncabezado
              ? "Mostrar la fila de encabezado (el texto sigue guardado)"
              : "Ocultar la fila de encabezado"
          }
          onClick={() => setBlockTable(page.id, block.id, alternarEncabezado(table))}
          className={cx(
            "rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80",
            table.sinEncabezado && "text-fg-tenue line-through",
          )}
        >
          Encabezado
        </button>
        {/*
          Estilos de la columna elegida. Se actúa sobre la columna de la celda que
          está marcada (un clic en cualquier celda de la columna) y no sobre un menú
          flotante en el encabezado: con una tabla de diez columnas, el menú flotante
          termina tapando justo la tabla que se está mirando.
        */}
        {colSel !== null && (
          <>
            <span className="text-fg/20">·</span>
            <span data-tabla-columna={colSel} className="text-fg-tenue">
              Col {colSel + 1}
            </span>
            {(["left", "center", "right"] as const).map((a) => (
              <button
                key={a}
                type="button"
                data-tabla-align={a}
                aria-pressed={(table.align?.[colSel] ?? "left") === a}
                title={a === "left" ? "Alinear a la izquierda" : a === "center" ? "Centrar" : "Alinear a la derecha"}
                onClick={() => setBlockTable(page.id, block.id, setAlineacion(table, colSel, a))}
                className={cx(
                  "rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80",
                  (table.align?.[colSel] ?? "left") === a && "bg-accent/15 text-accent",
                )}
              >
                {a === "left" ? "izq" : a === "center" ? "centro" : "der"}
              </button>
            ))}
            {([1, 2, 4] as const).map((w) => (
              <button
                key={w}
                type="button"
                data-tabla-ancho={w}
                aria-pressed={(table.anchos?.[colSel] ?? 2) === w}
                title={w === 1 ? "Columna estrecha" : w === 2 ? "Columna normal" : "Columna ancha"}
                onClick={() => setBlockTable(page.id, block.id, setAncho(table, colSel, w))}
                className={cx(
                  "rounded-[3px] px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg/80",
                  (table.anchos?.[colSel] ?? 2) === w && "bg-accent/15 text-accent",
                )}
              >
                {w === 1 ? "angosta" : w === 2 ? "normal" : "ancha"}
              </button>
            ))}
          </>
        )}
        <span data-tabla-combinadas={merges.length} className="tabular-nums text-fg-tenue">
          {merges.length > 0 ? `${merges.length} combinada${merges.length === 1 ? "" : "s"}` : ""}
        </span>
        <span className="ml-auto tabular-nums text-fg-tenue">
          {table.rows.length} × {cols}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Un bloque editable                                                         */
/* -------------------------------------------------------------------------- */
function Editable({
  block,
  placeholder,
  className,
  style,
  registerRef,
  onInput,
  onKeyDown,
  onBlur,
}: {
  block: Block;
  placeholder: string;
  className?: string;
  style?: React.CSSProperties;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onInput: (e: React.FormEvent<HTMLDivElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLDivElement>) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  /**
   * Sincronización DOM ← store.
   * Sólo escribimos innerHTML cuando difiere: si lo hiciéramos en cada render,
   * el caret saltaría al inicio en cada tecla.
   */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== block.html) el.innerHTML = block.html;
  }, [block.html, block.id]);

  useEffect(() => {
    registerRef(block.id, ref.current);
    return () => registerRef(block.id, null);
  }, [block.id, registerRef]);

  return (
    <div
      ref={ref}
      role="textbox"
      // El campo ya tenía `role="textbox"`, pero sin nombre: un lector de pantalla
      // anunciaba «cuadro de texto» y nada más (37 nodos así en la auditoría). El
      // placeholder del bloque («Escribí algo», «Título 2», «Cita»…) es el nombre
      // natural, y cae a «Bloque de texto» cuando no hay ninguno.
      aria-label={placeholder || "Bloque de texto"}
      aria-multiline="true"
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={placeholder}
      onInput={onInput}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      className={cx("min-w-0 flex-1 caret-accent outline-none", className)}
      style={style}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Editor                                                                     */
/* -------------------------------------------------------------------------- */
export default function Editor({ page }: { page: Page }) {
  const patchBlock = useStore((s) => s.patchBlock);
  const insertBlock = useStore((s) => s.insertBlock);
  const setUI = useStore((s) => s.setUI);
  const syncRef = useStore((s) => s.syncRef);
  const insertBlocks = useStore((s) => s.insertBlocks);
  const removeBlock = useStore((s) => s.removeBlock);
  const moveBlock = useStore((s) => s.moveBlock);
  const indentBlock = useStore((s) => s.indentBlock);
  const ponerAlCostado = useStore((s) => s.ponerAlCostado);
  const sacarDelCostado = useStore((s) => s.sacarDelCostado);
  const theme = useStore((s) => s.theme);
  const addFile = useStore((s) => s.addFile);
  const selectPage = useStore((s) => s.selectPage);
  const pages = useStore((s) => s.pages);

  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const blocks = page.blocks;

  const registerRef = (id: string, el: HTMLDivElement | null) => {
    refs.current[id] = el;
  };

  const [slash, setSlash] = useState<{ blockId: string; query: string; index: number } | null>(null);
  const [dragArmed, setDragArmed] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  /* ------------------- multimedia: archivo elegido por el usuario ---------- */
  /**
   * Un bloque multimedia se crea en **dos pasos**: el comando `/imagen` marca el
   * bloque como «esperando archivo» y abre el selector del sistema; cuando el
   * archivo entra (y `addFile` lo acepta dentro del plan), el bloque se convierte
   * en `media` con su `fileId`. Si el usuario cancela, el bloque sigue siendo un
   * párrafo vacío: no queda basura a medio crear ni un recuadro roto.
   */
  const [mediaPendiente, setMediaPendiente] = useState<{ blockId: string; kind: MediaData["kind"] } | null>(
    null,
  );
  const mediaInput = useRef<HTMLInputElement>(null);

  const pedirArchivo = (blockId: string, kind: MediaData["kind"]) => {
    setMediaPendiente({ blockId, kind });
    // el `accept` cambia con el comando elegido; abrir el selector en el mismo
    // tick hacía que Chromium usara el `accept` del render anterior
    requestAnimationFrame(() => mediaInput.current?.click());
  };

  const archivoElegido = async (file: File | null) => {
    const pend = mediaPendiente;
    setMediaPendiente(null);
    if (mediaInput.current) mediaInput.current.value = ""; // permite volver a elegir el mismo archivo
    if (!file || !pend) return;

    const subido = await addFile(file, null);
    if (!subido.ok || !subido.file) {
      window.alert(subido.error ?? "No se pudo agregar el archivo.");
      return;
    }

    patchBlock(page.id, pend.blockId, {
      type: "media",
      html: "",
      media: { fileId: subido.file.id, kind: pend.kind },
    });
    // un párrafo debajo para seguir escribiendo: sin esto el caret se queda sin dónde ir
    const nb = emptyBlock();
    insertBlock(page.id, pend.blockId, nb);
    requestBlockFocus(nb.id, "start");
  };

  /* --------------------------- enlaces internos --------------------------- */
  /**
   * El buscador de páginas de `[[` y del comando `/enlace`.
   *
   * La consulta **no** se escribe en el bloque (se captura en el `keydown` y se
   * muestra en el propio buscador): así el texto del documento no se ensucia con
   * letras de búsqueda y cancelar no deja restos.
   */
  const [enlace, setEnlace] = useState<{ blockId: string; query: string; index: number } | null>(null);

  const enlazables = useMemo(() => {
    const q = (enlace?.query ?? "").toLowerCase().trim();
    const todas = paginasEnlazables(pages, page.id);
    const filtradas = q
      ? todas.filter((p) => (p.title || "sin título").toLowerCase().includes(q))
      : todas;
    return filtradas.slice(0, 40);
  }, [pages, page.id, enlace?.query]);

  const insertarEnlace = (blockId: string, destinoId: string, titulo: string) => {
    const actual = blocks.find((b) => b.id === blockId);
    // lo escrito antes del `[[` se conserva; el disparador se recorta
    const previo = (actual?.html ?? "").replace(/\[\[[^\]]*$/, "");
    const texto = (titulo || "Sin título")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    /**
     * El enlace guarda la forma `?p=<id>` (ver `lib/backlinks.ts`): la misma que
     * produce «Copiar enlace», así que también abre la página en otra pestaña, y
     * el backlink se calcula leyendo el HTML — sin índice que se desincronice.
     */
    patchBlock(page.id, blockId, { html: `${previo}<a href="?p=${destinoId}">${texto}</a>&nbsp;` });
    setEnlace(null);
    requestBlockFocus(blockId, "end");
  };

  /* ------------------------------ menciones ------------------------------- */
  /**
   * `@` abre las menciones (informe #45): personas del workspace y tres fechas
   * rápidas. Igual que `[[`, la consulta no se escribe en el bloque: se captura en
   * el `keydown` y el `@` se recorta al insertar o al cancelar.
   */
  const [mencion, setMencion] = useState<{ blockId: string; query: string; index: number } | null>(null);

  const opcionesMencion = useMemo<OpcionMencion[]>(() => {
    const q = (mencion?.query ?? "").toLowerCase().trim();
    const fechas = fechasRapidas().map((f) => ({
      clave: `f:${f.id}`,
      tipo: "fecha" as const,
      etiqueta: f.etiqueta,
      detalle: textoDeFecha(f.iso),
      html: htmlMencionFecha(f.iso) ?? "",
    }));
    const personas = PEOPLE.map((p) => ({
      clave: `p:${p.id}`,
      tipo: "persona" as const,
      etiqueta: p.name,
      detalle: "persona",
      html: htmlMencionPersona(p.id, p.name) ?? "",
    }));
    const todas = [...fechas, ...personas];
    return q ? todas.filter((o) => o.etiqueta.toLowerCase().includes(q)) : todas;
  }, [mencion?.query]);

  const insertarMencion = (blockId: string, opcion: OpcionMencion) => {
    const actual = blocks.find((b) => b.id === blockId);
    // se recorta el `@` y lo escrito de la búsqueda; el resto del texto queda
    const previo = (actual?.html ?? "").replace(/@[^@\s<]*$/, "");
    patchBlock(page.id, blockId, { html: `${previo}${opcion.html}&nbsp;` });
    setMencion(null);
    requestBlockFocus(blockId, "end");
  };

  /** Cancelar sólo cierra el menú: el `@` nunca se escribió en el bloque. */
  const cancelarMencion = () => setMencion(null);

  const cancelarEnlace = (blockId: string) => {
    const actual = blocks.find((b) => b.id === blockId);
    if (actual?.html.includes("[[")) {
      patchBlock(page.id, blockId, { html: actual.html.replace(/\[\[[^\]]*$/, "") });
    }
    setEnlace(null);
  };

  /* --------------------- barra de color y resaltado ----------------------- */
  /**
   * Barra flotante al seleccionar texto.
   *
   * Se ancla a la selección (no al bloque) porque el formato es por fragmento.
   * Los botones usan `onMouseDown` con `preventDefault`: si el botón tomara el
   * foco, el navegador colapsaría la selección y el formato se aplicaría a nada.
   */
  const [barra, setBarra] = useState<{ x: number; y: number; abajo: boolean } | null>(null);
  const [paleta, setPaleta] = useState<"texto" | "fondo" | null>(null);

  useEffect(() => {
    const revisar = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !sel.toString().trim()) {
        setBarra(null);
        setPaleta(null);
        return;
      }
      const rango = sel.getRangeAt(0);
      const nodo = rango.commonAncestorContainer;
      const el = nodo.nodeType === Node.ELEMENT_NODE ? (nodo as Element) : nodo.parentElement;
      // sólo dentro del contenido de una página: en la barra lateral no aparece
      if (!el?.closest?.(".editor-body") || !el.closest?.("[data-block-id]")) {
        setBarra(null);
        return;
      }
      const caja = rango.getBoundingClientRect();
      if (!caja.width && !caja.height) {
        setBarra(null);
        return;
      }
      const abajo = caja.top < 64;
      setBarra({
        x: Math.min(Math.max(caja.left + caja.width / 2, 170), window.innerWidth - 170),
        y: abajo ? caja.bottom + 10 : caja.top - 10,
        abajo,
      });
    };
    document.addEventListener("selectionchange", revisar);
    window.addEventListener("scroll", revisar, true);
    return () => {
      document.removeEventListener("selectionchange", revisar);
      window.removeEventListener("scroll", revisar, true);
    };
  }, []);

  /** Id del bloque donde vive la selección (o `null`). */
  const bloqueDeSeleccion = (): string | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const nodo = sel.getRangeAt(0).commonAncestorContainer;
    const el = nodo.nodeType === Node.ELEMENT_NODE ? (nodo as Element) : nodo.parentElement;
    return el?.closest("[data-block-id]")?.getAttribute("data-block-id") ?? null;
  };

  /**
   * Aplica un comando del navegador y persiste el HTML saneado del bloque.
   *
   * `conEstilo` enciende `styleWithCSS`, y eso **sólo** se hace para los colores:
   * con la opción prendida, «negrita» produce `<span style="font-weight:bold">`,
   * un atributo que el saneador no conserva (no es un color) y que se perdería al
   * recargar. Apagada, el navegador usa `<b>`/`<i>`/`<u>`/`<strike>`, que sí
   * están en la lista blanca.
   */
  const aplicarFormato = (comando: string, valor?: string, conEstilo = false) => {
    const blockId = bloqueDeSeleccion();
    if (!blockId) return;
    document.execCommand("styleWithCSS", false, conEstilo ? "true" : "false");
    document.execCommand(comando, false, valor);
    const host = document.querySelector(`[data-block-id="${CSS.escape(blockId)}"]`);
    const editable = host?.querySelector<HTMLElement>("[contenteditable]");
    if (editable) patchBlock(page.id, blockId, { html: sanitizeInlineHtml(editable.innerHTML) });
  };

  const aplicarColor = (modo: "texto" | "fondo", clave: string | null) => {
    if (modo === "texto") {
      // «sin color» se escribe como `inherit` en vez de borrar el span: así el
      // fragmento vuelve a heredar del tema y sobrevive al saneador
      aplicarFormato("foreColor", clave ? PILL[clave as keyof typeof PILL].text : "inherit", true);
    } else {
      aplicarFormato("hiliteColor", clave ? PILL[clave as keyof typeof PILL].bg : "transparent", true);
    }
    setPaleta(null);
  };

  /* --------------------------- foco pedido afuera -------------------------- */
  useEffect(() => {
    const req = takeBlockFocus();
    if (!req) return;
    const el = refs.current[req.blockId];
    if (!el) return;
    el.focus();
    placeCaret(el, req.at);
  }, [blocks]);

  /* ------------------------------ comandos "/" ----------------------------- */
  const commands = useMemo(() => {
    const setType = (blockId: string, type: BlockType) => {
      patchBlock(page.id, blockId, { type, html: "", collapsed: false });
      requestBlockFocus(blockId, "end");
    };
    return [
      { id: "text", label: "Texto", hint: "Empezá a escribir", icon: "type" as IconName, keywords: "texto parrafo p", apply: (id: string) => setType(id, "paragraph") },
      { id: "h1", label: "Título 1", hint: "Encabezado grande", icon: "heading1" as IconName, keywords: "h1 titulo heading", apply: (id: string) => setType(id, "h1") },
      { id: "h2", label: "Título 2", hint: "Encabezado medio", icon: "heading2" as IconName, keywords: "h2 titulo heading", apply: (id: string) => setType(id, "h2") },
      { id: "h3", label: "Título 3", hint: "Encabezado chico", icon: "heading3" as IconName, keywords: "h3 titulo heading", apply: (id: string) => setType(id, "h3") },
      { id: "bulleted", label: "Lista con viñetas", hint: "Lista simple", icon: "list-bulleted" as IconName, keywords: "lista vineta bullet ul", apply: (id: string) => setType(id, "bulleted") },
      { id: "numbered", label: "Lista numerada", hint: "Lista ordenada", icon: "list-numbered" as IconName, keywords: "lista numerada orden ol", apply: (id: string) => setType(id, "numbered") },
      { id: "todo", label: "Lista de tareas", hint: "Seguimiento de pendientes", icon: "todo" as IconName, keywords: "tarea todo check", apply: (id: string) => setType(id, "todo") },
      { id: "toggle", label: "Desplegable", hint: "Contenido plegable", icon: "toggle" as IconName, keywords: "toggle desplegable acordeon", apply: (id: string) => setType(id, "toggle") },
      { id: "quote", label: "Cita", hint: "Capturá una frase", icon: "quote" as IconName, keywords: "cita quote blockquote", apply: (id: string) => setType(id, "quote") },
      { id: "callout", label: "Bloque destacado", hint: "Hacé que resalte", icon: "callout" as IconName, keywords: "callout destacado nota aviso", apply: (id: string) => setType(id, "callout") },
      { id: "code", label: "Código", hint: "Bloque monoespaciado", icon: "code" as IconName, keywords: "codigo code snippet", apply: (id: string) => setType(id, "code") },
      {
        id: "table",
        label: "Tabla",
        hint: "Filas y columnas editables",
        icon: "table" as IconName,
        keywords: "tabla table grilla filas columnas",
        apply: (id: string) => {
          patchBlock(page.id, id, { type: "table", html: "", table: newTable(2, 2) });
          const nb = emptyBlock();
          insertBlock(page.id, id, nb);
          requestBlockFocus(nb.id, "start");
        },
      },
      {
        id: "formula",
        label: "Fórmula",
        hint: "Matemática en línea · Esc la cierra",
        icon: "type" as IconName,
        keywords: "formula ecuacion equation latex matematica mat formula",
        apply: (id: string) => {
          /**
           * Se deja `$ $` con el caret **entre los dos dólares**. Ahí adentro se
           * escribe el LaTeX sin que se convierta a mitad de camino (un espacio
           * de adentro no puede tomarse como «terminé», `$a + b$` también los
           * lleva); la fórmula se cierra con Esc, con Enter o saliendo del
           * bloque.
           */
          patchBlock(page.id, id, { type: "paragraph", html: "$ $" });
          requestBlockFocus(id, 1);
        },
      },
      {
        id: "divider",
        label: "Divisor",
        hint: "Separá secciones",
        icon: "divider" as IconName,
        keywords: "divisor linea separador hr",
        apply: (id: string) => {
          patchBlock(page.id, id, { type: "divider", html: "" });
          const nb = emptyBlock();
          insertBlock(page.id, id, nb);
          requestBlockFocus(nb.id, "start");
        },
      },
      /* ------------------------------ multimedia ----------------------------- */
      {
        id: "imagen",
        label: "Imagen",
        hint: "Insertá una foto del disco",
        icon: "image" as IconName,
        keywords: "imagen foto image img png jpg dibujo",
        apply: (id: string) => pedirArchivo(id, "image"),
      },
      {
        id: "video",
        label: "Video",
        hint: "Insertá un video del disco",
        icon: "play" as IconName,
        keywords: "video pelicula mp4 mov clip",
        apply: (id: string) => pedirArchivo(id, "video"),
      },
      {
        id: "audio",
        label: "Audio",
        hint: "Insertá un audio del disco",
        icon: "volume" as IconName,
        keywords: "audio sonido mp3 wav voz nota de voz",
        apply: (id: string) => pedirArchivo(id, "audio"),
      },
      {
        /**
         * `/pdf` (ola 50): un PDF se inserta para **leerlo**, con su visor y sus
         * botones de página, no como una tarjeta de descarga. El comando de
         * «Archivo» sigue existiendo para cualquier otro adjunto.
         */
        id: "pdf",
        label: "PDF",
        hint: "Insertá un PDF para leerlo acá adentro",
        icon: "file" as IconName,
        keywords: "pdf documento libro paper leer visor",
        apply: (id: string) => pedirArchivo(id, "pdf"),
      },
      {
        id: "archivo",
        label: "Archivo",
        hint: "Insertá cualquier otro adjunto",
        icon: "paperclip" as IconName,
        keywords: "archivo file adjunto pdf zip documento",
        apply: (id: string) => pedirArchivo(id, "file"),
      },
      {
        id: "math",
        label: "Ecuación",
        hint: "Una fórmula en LaTeX, como bloque propio",
        icon: "hash" as IconName,
        keywords: "ecuacion formula math latex katex matematica algebra integral",
        apply: (id: string) => {
          patchBlock(page.id, id, { type: "math", html: "" });
        },
      },
      {
        id: "bookmark",
        label: "Enlace guardado",
        hint: "Guardá una URL como ficha · video embebido si es YouTube",
        icon: "book" as IconName,
        keywords: "enlace guardado bookmark link url ficha web video youtube vimeo embed",
        apply: (id: string) => {
          patchBlock(page.id, id, { type: "bookmark", html: "", bookmark: { url: "" } });
        },
      },
      {
        id: "sincronizado",
        label: "Bloque sincronizado",
        hint: syncRef ? "Pega acá el bloque que copiaste" : "Clic derecho en un bloque → «Copiar como sincronizado»",
        icon: "link" as IconName,
        keywords: "sincronizado synced copia referencia espejo block sync",
        apply: (id: string) => {
          if (!syncRef) {
            patchBlock(page.id, id, {
              type: "paragraph",
              html: "Para sincronizar, primero copiá un bloque: clic derecho sobre él → «Copiar como bloque sincronizado».",
            });
            return;
          }
          patchBlock(page.id, id, {
            type: "synced",
            html: "",
            synced: { pageId: syncRef.pageId, blockId: syncRef.blockId },
          });
        },
      },
      {
        id: "base",
        label: "Base de datos incrustada",
        hint: "Mostrá una vista de otra base acá adentro · se edita en la base",
        icon: "table" as IconName,
        keywords: "base datos database inline incrustada tabla vinculada relacion vista",
        apply: (id: string) => {
          // la primera base del workspace que no sea esta página
          const primera = Object.values(useStore.getState().pages)
            .filter((p) => p.database && !p.trashed && p.id !== page.id)
            .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"))[0];
          if (!primera) {
            patchBlock(page.id, id, {
              type: "paragraph",
              html: "Para incrustar una base, primero creá una (o abrí una que ya exista) y volvé a intentar.",
            });
            return;
          }
          patchBlock(page.id, id, { type: "base", html: "", base: { pageId: primera.id, limite: 5 } });
        },
      },
      {
        id: "panel",
        label: "Panel de widgets",
        hint: "Cuatro por fila · cada widget mira una vista de una base",
        icon: "chart" as IconName,
        keywords: "panel dashboard widgets tablero resumen grafico cuenta",
        apply: (id: string) => {
          const primera = Object.values(useStore.getState().pages)
            .filter((p) => p.database && !p.trashed)
            .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"))[0];
          if (!primera) {
            patchBlock(page.id, id, {
              type: "paragraph",
              html: "Un panel necesita al menos una base para mostrar.",
            });
            return;
          }
          patchBlock(page.id, id, {
            type: "panel",
            html: "",
            panel: { widgets: [{ id: `wid_${Math.random().toString(36).slice(2, 10)}`, pageId: primera.id, tipo: "cuenta" }] },
          });
        },
      },
      {
        id: "boton",
        label: "Botón",
        hint: "Un botón que abre, crea una página, agrega una fila o inserta texto",
        icon: "bolt" as IconName,
        keywords: "boton button accion crear pagina fila insertar plantilla",
        apply: (id: string) => {
          patchBlock(page.id, id, {
            type: "boton",
            html: "",
            boton: { label: "Botón", tipo: "abrir" },
          });
        },
      },
      {
        id: "enlace",
        label: "Enlace a página",
        hint: "Mencioná otra página · también con “[[”",
        icon: "link" as IconName,
        keywords: "enlace link pagina mencion referencia wikilink",
        apply: (id: string) => {
          patchBlock(page.id, id, { html: "" });
          setEnlace({ blockId: id, query: "", index: 0 });
          requestBlockFocus(id, "end");
        },
      },
    ];
  }, [page.id, patchBlock, insertBlock, syncRef]);

  const filtered = useMemo(() => {
    const q = (slash?.query ?? "").toLowerCase().trim();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.keywords.includes(q) || c.id.includes(q),
    );
  }, [commands, slash?.query]);

  /* -------------------------------- handlers ------------------------------- */
  const focusBlock = (id: string, at: "start" | "end") => {
    const el = refs.current[id];
    if (!el) return;
    el.focus();
    placeCaret(el, at);
  };

  /**
   * Dibuja las fórmulas `$…$` que se estén escribiendo en `el` (aunque el caret
   * esté adentro) y deja el caret afuera.
   *
   * Lo usan Esc y Enter: el comando `/formula` deja el caret entre los dos
   * dólares, y sin esto una fórmula abandonada quedaba como LaTeX a la vista y
   * Enter partía el bloque justo antes del `$` de cierre.
   */
  const cerrarFormula = (el: HTMLElement, blockId: string): boolean => {
    if (!el.innerHTML.includes("$")) return false;
    if (!convertirFormulasEnRaiz(el, { ignorarCaret: true }).veces) return false;
    // un espacio después para que lo que se escriba a continuación no quede pegado
    const ultimo = el.lastElementChild;
    if (ultimo?.hasAttribute?.("data-math") && !ultimo.nextSibling) {
      el.appendChild(document.createTextNode("\u00a0"));
    }
    patchBlock(page.id, blockId, { html: sanitizeInlineHtml(el.innerHTML) });
    placeCaret(el, "end");
    return true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, block: Block, index: number) => {
    const el = e.currentTarget;
    const mod = e.metaKey || e.ctrlKey;

    /**
     * Esc cierra la fórmula que se está escribiendo: se dibuja y el caret queda
     * afuera, listo para seguir con el texto. Es la salida del comando
     * `/formula`, que deja el caret adentro de `$ $`.
     */
    if (e.key === "Escape" && !slash && cerrarFormula(el, block.id)) {
      e.preventDefault();
      return;
    }

    /* ---------------- menú "/" abierto: capturamos el input ---------------- */
    if (slash && slash.blockId === block.id) {
      if (e.key === "Escape") {
        e.preventDefault();
        setSlash(null);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const cmd = filtered[slash.index] ?? filtered[0];
        if (cmd) {
          cmd.apply(block.id);
          setSlash(null);
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setSlash((s) =>
          s
            ? {
                ...s,
                index:
                  e.key === "ArrowDown"
                    ? (s.index + 1) % Math.max(filtered.length, 1)
                    : (s.index - 1 + filtered.length) % Math.max(filtered.length, 1),
              }
            : s,
        );
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        setSlash((s) => (s && s.query.length > 0 ? { ...s, query: s.query.slice(0, -1), index: 0 } : null));
        return;
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        e.preventDefault();
        setSlash((s) => (s ? { ...s, query: s.query + e.key, index: 0 } : s));
        return;
      }
    }

    /* ------------------- buscador de enlaces abierto ----------------------- */
    if (enlace && enlace.blockId === block.id) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelarEnlace(block.id);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const destino = enlazables[enlace.index] ?? enlazables[0];
        if (destino) insertarEnlace(block.id, destino.id, destino.title);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setEnlace((s) =>
          s
            ? {
                ...s,
                index:
                  e.key === "ArrowDown"
                    ? (s.index + 1) % Math.max(enlazables.length, 1)
                    : (s.index - 1 + enlazables.length) % Math.max(enlazables.length, 1),
              }
            : s,
        );
        return;
      }
      if (e.key === "Backspace" && !mod) {
        e.preventDefault();
        setEnlace((s) => (s && s.query.length > 0 ? { ...s, query: s.query.slice(0, -1), index: 0 } : s));
        return;
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        e.preventDefault();
        setEnlace((s) => (s ? { ...s, query: s.query + e.key, index: 0 } : s));
        return;
      }
    }

    /**
     * Con el menú de menciones abierto, el teclado es del menú (`@` se captura y
     * no se escribe en el bloque: la consulta vive en el estado del menú).
     */
    if (mencion) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelarMencion();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const opcion = opcionesMencion[mencion.index] ?? opcionesMencion[0];
        if (opcion) insertarMencion(block.id, opcion);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setMencion((s) =>
          s
            ? {
                ...s,
                index:
                  e.key === "ArrowDown"
                    ? (s.index + 1) % Math.max(opcionesMencion.length, 1)
                    : (s.index - 1 + opcionesMencion.length) % Math.max(opcionesMencion.length, 1),
              }
            : s,
        );
        return;
      }
      if (e.key === "Backspace" && !mod) {
        e.preventDefault();
        setMencion((s) => (s && s.query.length > 0 ? { ...s, query: s.query.slice(0, -1), index: 0 } : s));
        return;
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        e.preventDefault();
        setMencion((s) => (s ? { ...s, query: s.query + e.key, index: 0 } : s));
        return;
      }
    }

    /**
     * `@` abre las menciones, si no viene pegada a una palabra: `usuario@dominio`
     * no es una mención y no tiene que abrir nada.
     */
    if (e.key === "@" && !mod && !e.altKey && /(^|[\s(>])$/.test(textoAntesDelCaret(el))) {
      // el `@` no entra al bloque: si entrara, cancelar dejaría un arroba suelto
      // (o, peor, dentro del `<span>` anterior, donde ningún regex lo encuentra)
      e.preventDefault();
      setMencion({ blockId: block.id, query: "", index: 0 });
      setEnlace(null);
    }

    /**
     * `[[` abre el buscador de páginas.
     *
     * Se deja entrar el corchete (el `html` del bloque queda con `[[`) y se
     * recorta al insertar o al cancelar; así el disparador se siente como parte
     * del texto si el usuario decide no enlazar nada.
     */
    if (e.key === "[" && !mod && !e.altKey && /\[$/.test(textoAntesDelCaret(el))) {
      setEnlace({ blockId: block.id, query: "", index: 0 });
    }

    /* ---------------------------- formato inline --------------------------- */
    if (mod && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === "b" || k === "i" || k === "u") {
        e.preventDefault();
        document.execCommand(k === "b" ? "bold" : k === "i" ? "italic" : "underline");
        patchBlock(page.id, block.id, { html: el.innerHTML });
        return;
      }
      if (k === "e") {
        e.preventDefault();
        const text = window.getSelection()?.toString() ?? "";
        /**
         * La selección se escapa antes de meterla en `insertHTML`: el texto de un
         * bloque puede contener `<` y `>` (se escriben como texto, sin problema),
         * y sin escapar el navegador los interpretaba como etiquetas. Seleccionar
         * «a<b» y pulsar ⌘E borraba la mitad del texto; peor, un `<img onerror>`
         * escrito como texto se convertía en una imagen real con su `onerror`
         * ejecutándose antes de que el saneador lo viera.
         */
        const escapado = text
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        document.execCommand("insertHTML", false, `<code>${escapado}</code>&nbsp;`);
        patchBlock(page.id, block.id, { html: el.innerHTML });
        return;
      }
    }

    /* --------------------------- atajos de bloque -------------------------- */
    if (mod && e.shiftKey) {
      const map: Record<string, BlockType> = { "7": "numbered", "8": "bulleted", "9": "todo" };
      if (map[e.key]) {
        e.preventDefault();
        patchBlock(page.id, block.id, { type: map[e.key] });
        return;
      }
    }

    /* --------------------------- divisor (no editable) --------------------- */
    if (block.type === "divider") return;

    /* ------------------------------ abre el menú --------------------------- */
    /**
     * Sólo en un bloque **vacío**.
     *
     * Antes cualquier `/` abría el menú de comandos: escribir `mA/cm` o una ruta
     * (`/home/user`) cortaba el texto en la primera barra y el resto terminaba
     * como búsqueda del menú —se perdía lo escrito—. Un `/` en medio de una
     * frase es una barra, no un comando.
     */
    if (e.key === "/" && !mod) {
      if ((el.textContent ?? "").length > 0) return;
      e.preventDefault();
      setSlash({ blockId: block.id, query: "", index: 0 });
      return;
    }

    /* --------------------------- atajos markdown --------------------------- */
    if (e.key === " ") {
      const text = el.textContent ?? "";
      const t = text.trim();
      const md: Record<string, BlockType | "divider"> = {
        "#": "h1",
        "##": "h2",
        "###": "h3",
        "-": "bulleted",
        "*": "bulleted",
        "1.": "numbered",
        "[]": "todo",
        "[ ]": "todo",
        ">": "quote",
        "```": "code",
        "---": "divider",
      };
      if (md[t]) {
        e.preventDefault();
        if (md[t] === "divider") {
          patchBlock(page.id, block.id, { type: "divider", html: "" });
          const nb = emptyBlock();
          insertBlock(page.id, block.id, nb);
          requestBlockFocus(nb.id, "start");
        } else {
          patchBlock(page.id, block.id, { type: md[t] as BlockType, html: "" });
        }
        return;
      }
    }

    /* --------------------------------- Enter ------------------------------- */
    if (e.key === "Enter" && !e.shiftKey && block.type !== "code") {
      e.preventDefault();
      const isEmpty = (el.textContent ?? "").length === 0;
      if (isEmpty && block.type !== "paragraph") {
        patchBlock(page.id, block.id, { type: "paragraph", checked: undefined });
        return;
      }
      // una fórmula a medio cerrar se termina antes de partir el bloque
      cerrarFormula(el, block.id);
      const [left, right] = splitAtCaret(el);
      patchBlock(page.id, block.id, { html: left });
      const keepType: BlockType = ["bulleted", "numbered", "todo", "toggle"].includes(block.type)
        ? block.type
        : "paragraph";
      const nb: Block = {
        id: uid("blk"),
        type: keepType,
        html: right,
        indent: block.indent ?? 0,
        checked: false,
        collapsed: false,
      };
      insertBlock(page.id, block.id, nb);
      requestBlockFocus(nb.id, "start");
      return;
    }

    /* -------------------------------- Backspace ---------------------------- */
    if (e.key === "Backspace" && !mod) {
      const empty = (el.textContent ?? "").length === 0;
      if (empty) {
        e.preventDefault();
        if (block.type !== "paragraph") {
          patchBlock(page.id, block.id, { type: "paragraph", checked: undefined });
          return;
        }
        if (blocks.length === 1) {
          patchBlock(page.id, block.id, { html: "" });
          return;
        }
        const prev = blocks[index - 1];
        removeBlock(page.id, block.id);
        if (prev) requestBlockFocus(prev.id, "end");
        return;
      }
      if (caretAtStart(el)) {
        const prev = blocks[index - 1];
        if (!prev || prev.type === "divider") return;
        e.preventDefault();
        patchBlock(page.id, prev.id, { html: prev.html + el.innerHTML });
        const target = prev.id;
        removeBlock(page.id, block.id);
        setTimeout(() => focusBlock(target, "end"), 0);
      }
      return;
    }

    /* -------------------------------- Tab ---------------------------------- */
    // Tab sangra sólo cuando hay algo que sangrar; si no, se deja pasar para
    // que el foco pueda salir del editor con el teclado (antes quedaba atrapado
    // en el primer bloque, que ya está al ras).
    if (e.key === "Tab") {
      const puedeSangrar = !e.shiftKey && index > 0;
      const puedeAlisar = e.shiftKey && (block.indent ?? 0) > 0;
      if (puedeSangrar || puedeAlisar) {
        e.preventDefault();
        indentBlock(page.id, block.id, e.shiftKey ? -1 : 1);
      }
      return;
    }

    /* ------------------------------ navegación ----------------------------- */
    if (e.key === "ArrowUp" && caretAtStart(el) && index > 0) {
      e.preventDefault();
      focusBlock(blocks[index - 1].id, "end");
      return;
    }
    if (e.key === "ArrowDown" && caretAtEnd(el) && index < blocks.length - 1) {
      e.preventDefault();
      focusBlock(blocks[index + 1].id, "start");
    }
  };

  /* -------------------------------- derivados ------------------------------ */
  const isDark = theme === "dark";

  /**
   * Cuántos bloques tiene cada fila de columnas (informe #2).
   *
   * El ancho de una columna depende de cuántas hay en **su** fila, y eso se cuenta
   * sobre los bloques consecutivos: un bloque con el mismo `grupo` pero separado por
   * otros bloques no cuenta (el saneado lo corta al cargar y acá se dibuja igual).
   */
  const filasCol = useMemo(() => {
    const out: Record<string, number> = {};
    let i = 0;
    while (i < blocks.length) {
      const grupo = blocks[i].grupo;
      if (!grupo) {
        i += 1;
        continue;
      }
      let j = i;
      while (j < blocks.length && blocks[j].grupo === grupo) j += 1;
      out[grupo] = j - i;
      i = j;
    }
    return out;
  }, [blocks]);

  const numbering = useMemo(() => {
    const out: Record<string, number> = {};
    let counters: number[] = [];
    for (const blk of blocks) {
      const ind = blk.indent ?? 0;
      if (blk.type !== "numbered") {
        if (ind === 0) counters = [];
        continue;
      }
      counters = counters.slice(0, ind + 1);
      counters[ind] = (counters[ind] ?? 0) + 1;
      out[blk.id] = counters[ind];
    }
    return out;
  }, [blocks]);

  /**
   * Bloques ocultos por un desplegable cerrado **o por un encabezado plegado**.
   *
   * El estado de plegado es un dato del documento, así que el editor, el índice,
   * la lectura en voz alta y las exportaciones tienen que coincidir. La regla
   * vive en `bloquesOcultos` (`lib/utils.ts`) y acá sólo se usa: así el PDF no
   * puede imprimir lo que la pantalla esconde.
   */
  const hidden = useMemo(() => bloquesOcultos(blocks), [blocks]);

  const placeholderFor = (type: BlockType) =>
    ({
      paragraph: "Escribí “/” para ver los comandos",
      h1: "Título 1",
      h2: "Título 2",
      h3: "Título 3",
      bulleted: "Elemento de lista",
      numbered: "Elemento numerado",
      todo: "Tarea pendiente",
      toggle: "Desplegable",
      quote: "Cita",
      callout: "Escribí algo que valga la pena destacar",
      code: "Código",
      table: "",
      divider: "",
      media: "",
      math: "Escribí la ecuación en LaTeX: \\frac{a}{b}",
      bookmark: "",
      synced: "",
      base: "",
      panel: "",
      boton: "",
    })[type];

  /**
   * Pegar Markdown dentro de la app.
   *
   * Si el portapapeles parece Markdown (ver `looksLikeMarkdown`), se convierte
   * en bloques reales —tablas incluidas— en vez de dejar un párrafo con
   * símbolos. Si no, se deja el pegado normal del navegador.
   */
  /**
   * Menú contextual propio.
   *
   * El navegador no sabe qué bloque hay debajo del puntero; nosotros sí. Al
   * hacer clic derecho sobre un bloque se ofrece **empezar a leer desde ahí**,
   * con la frase calculada a partir de la posición exacta del cursor.
   */
  const [readMenu, setReadMenu] = useState<{ x: number; y: number; blockId: string; offset: number } | null>(
    null,
  );
  const { readFrom } = useReadAloud();

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const host = (e.target as HTMLElement).closest?.("[data-block-id]") as HTMLElement | null;
    if (!host) return;
    const blockId = host.getAttribute("data-block-id");
    if (!blockId) return;

    e.preventDefault();

    // caracteres del bloque que quedan antes del puntero
    let offset = 0;
    const caret =
      typeof document.caretRangeFromPoint === "function"
        ? document.caretRangeFromPoint(e.clientX, e.clientY)
        : null;
    if (caret && host.contains(caret.startContainer)) {
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      let acc = 0;
      let node = walker.nextNode();
      while (node) {
        if (node === caret.startContainer) {
          acc += caret.startOffset;
          break;
        }
        acc += (node as Text).data?.length ?? 0;
        node = walker.nextNode();
      }
      offset = acc;
    }

    setReadMenu({ x: e.clientX, y: e.clientY, blockId, offset });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;

    /**
     * Dentro de una celda de tabla el pegado es de **texto**, no de documento:
     * convertir el Markdown metería los bloques después de la tabla, lejos de
     * donde está el caret. La celda se queda con el pegado normal (y su
     * contenido se sanea al guardarse).
     */
    if ((e.target as HTMLElement).closest?.("[data-cell]")) return;

    if (!looksLikeMarkdown(text)) return;

    e.preventDefault();

    const host = (e.target as HTMLElement).closest?.("[data-block-id]") as HTMLElement | null;
    const blockId = host?.getAttribute("data-block-id") ?? null;
    const current = blockId ? blocks.find((b) => b.id === blockId) ?? null : null;

    // si el bloque donde se pegó está vacío, lo ocupa el primer bloque pegado
    const isEmpty = !!current && current.type !== "table" && !htmlToText(current.html);
    const incoming = markdownToBlocks(text, () => uid("blk"));

    insertBlocks(page.id, blockId, incoming, isEmpty ? blockId : null);
    requestBlockFocus(incoming[0].id, "end");
  };

  return (
    <div
      className="editor-body relative pb-[28vh]"
      onPaste={handlePaste}
      onContextMenu={handleContextMenu}
      onClick={(e) => {
        /**
         * Los enlaces internos (`?p=<id>`) navegan **dentro** de la app.
         *
         * Sin esto el clic recargaba el documento entero —en el `.exe` eso
         * reinicia la ventana— y la página destino tardaba lo que tarda el
         * arranque. El `href` se conserva igual, así que abrir en otra pestaña
         * (⌘+clic) sigue funcionando y el enlace es copiable.
         */
        const a = (e.target as HTMLElement).closest?.("a") as HTMLAnchorElement | null;
        if (!a) return;
        const interno = /^\?p=([A-Za-z0-9_-]+)$/.exec(a.getAttribute("href") ?? "");
        if (!interno) return;
        e.preventDefault();
        selectPage(interno[1]);
      }}
    >
      {readMenu ? (
        <>
          {/* capa para cerrar con un clic en cualquier lado */}
          <div
            className="fixed inset-0 z-[70]"
            onClick={() => setReadMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setReadMenu(null);
            }}
          />
          <div
            role="menu"
            aria-label="Leer desde aquí"
            className="pop-in fixed z-[71] w-[236px] overflow-hidden rounded-[8px] border border-line bg-surface-pop py-1 shadow-menu"
            style={{
              left: Math.min(readMenu.x, window.innerWidth - 248),
              top: Math.min(readMenu.y, window.innerHeight - 108),
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                readFrom(readMenu.blockId, readMenu.offset);
                setReadMenu(null);
              }}
              className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] text-fg hover:bg-surface-hover"
            >
              <Icon name="play" size={14} className="text-fg-tenue" />
              Empezar a leer desde aquí
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                readFrom(readMenu.blockId, 0);
                setReadMenu(null);
              }}
              className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] text-fg hover:bg-surface-hover"
            >
              <Icon name="volume" size={14} className="text-fg-tenue" />
              Leer este bloque
            </button>

            {/*
              Bloques sincronizados (informe #3): se copia la **referencia**, no el
              contenido. El pegado crea una copia viva que se dibuja leyendo el
              original, así que dos páginas pueden mostrar el mismo texto sin que
              haya dos textos.
            */}
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              role="menuitem"
              data-sync-copiar
              onClick={() => {
                setUI({ syncRef: { pageId: page.id, blockId: readMenu.blockId } });
                setReadMenu(null);
              }}
              className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] text-fg hover:bg-surface-hover"
            >
              <Icon name="link" size={14} className="text-fg-tenue" />
              Copiar como bloque sincronizado
            </button>
            {syncRef && (
              <button
                type="button"
                role="menuitem"
                data-sync-pegar
                onClick={() => {
                  const nb = emptyBlock();
                  nb.type = "synced";
                  nb.html = "";
                  nb.synced = { pageId: syncRef.pageId, blockId: syncRef.blockId };
                  insertBlock(page.id, readMenu.blockId, nb);
                  setReadMenu(null);
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] text-fg hover:bg-surface-hover"
              >
                <Icon name="copy" size={14} className="text-fg-tenue" />
                Pegar bloque sincronizado aquí
              </button>
            )}
          </div>
        </>
      ) : null}
      {/**
        * Las filas de columnas (informe #2) se arman con **flex-wrap**: cada bloque
        * ocupa el 100 % del ancho y los que comparten fila ocupan una fracción. Así
        * la fila entera se reparte en una sola línea, sin envoltorios por fila y sin
        * que un bloque de más se caiga abajo.
        */}
      <div className="flex flex-wrap items-start">
      {blocks.map((block, index) => {
        if (hidden.has(block.id)) return null;
        const indent = block.indent ?? 0;

        return (
          <div
            key={block.id}
            data-block-id={block.id}
            data-columna={block.grupo && indent === 0 ? block.grupo : undefined}
            className="group relative"
            style={
              block.grupo && indent === 0 && (filasCol[block.grupo] ?? 0) > 1
                ? /**
                   * Columnas: el bloque ocupa su fracción del ancho y una fila entera
                   * es 100 %. El aire entre columnas va como relleno a la derecha —y
                   * no como margen— para que la suma no pase el 100 %.
                   */
                  {
                    width: `${100 / (filasCol[block.grupo] ?? 1)}%`,
                    paddingRight: blocks[index + 1]?.grupo === block.grupo ? 14 : 0,
                  }
                : { width: "100%", marginLeft: indent * 24 }
            }
            draggable={dragArmed === index}
            onDragStart={(e) => {
              setDragIndex(index);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(index));
            }}
            onDragOver={(e) => {
              if (dragIndex === null) return;
              e.preventDefault();
              setOverIndex(index);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && overIndex !== null) moveBlock(page.id, dragIndex, overIndex);
              setDragIndex(null);
              setOverIndex(null);
              setDragArmed(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
              setDragArmed(null);
            }}
          >
            {overIndex === index && dragIndex !== null && (
              <div className="pointer-events-none absolute -top-px left-0 right-0 h-[2px] rounded-full bg-accent" />
            )}

            {/* gutter: + y handle de arrastre */}
            <div className="reading-hide absolute -left-[54px] top-[1px] flex items-center opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                aria-label="Insertar bloque debajo"
                onClick={() => {
                  const nb = emptyBlock();
                  insertBlock(page.id, block.id, nb);
                  requestBlockFocus(nb.id, "start");
                }}
                className="flex h-[22px] w-[22px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
              >
                <Icon name="plus" size={15} />
              </button>
              {/*
                Comentar el bloque (informe #44). Si hay texto seleccionado dentro
                del bloque, se cita como fragmento: el comentario queda anclado a la
                frase y no sólo al bloque.
              */}
              <button
                type="button"
                data-comentar-bloque={block.id}
                aria-label="Comentar este bloque"
                title="Comentar este bloque"
                onClick={(e) => {
                  const host = e.currentTarget.closest("[data-block-id]");
                  const sel = window.getSelection();
                  let fragmento: string | undefined;
                  if (sel && sel.toString().trim() && host?.contains(sel.anchorNode)) {
                    fragmento = sel.toString().trim().slice(0, 200);
                  }
                  setUI({ comentariosOpen: true, comentarioAncla: { blockId: block.id, fragmento } });
                }}
                className="flex h-[22px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
              >
                <Icon name="comment" size={12} />
              </button>
              {index > 0 && (
                <button
                  type="button"
                  data-bloque-costado={block.id}
                  aria-label={block.grupo ? "Sacar de la fila" : "Poner al costado del anterior"}
                  title={block.grupo ? "Sacar de la fila" : "Poner al costado del anterior"}
                  onClick={() =>
                    block.grupo ? sacarDelCostado(page.id, block.id) : ponerAlCostado(page.id, block.id)
                  }
                  className={cx(
                    "flex h-[22px] w-[18px] items-center justify-center rounded-[3px] hover:bg-surface-hover hover:text-fg/70",
                    block.grupo ? "text-accent" : "text-fg-tenue",
                  )}
                >
                  <Icon name="panel" size={12} />
                </button>
              )}
              <button
                type="button"
                aria-label="Arrastrar bloque"
                onMouseDown={() => setDragArmed(index)}
                onMouseUp={() => dragIndex === null && setDragArmed(null)}
                className="drag-arm flex h-[22px] w-[18px] cursor-grab items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70 active:cursor-grabbing"
              >
                <Icon name="grip" size={14} />
              </button>
            </div>

            {/* -------------------------------- bloque ------------------------------- */}
            {block.type === "divider" ? (
              <div className="py-2">
                <div className="h-px w-full bg-fg/[0.14]" />
              </div>
            ) : block.type === "table" ? (
              <TableBlock page={page} block={block} />
            ) : block.type === "media" ? (
              <MediaBlock page={page} block={block} />
            ) : block.type === "math" ? (
              <MathBlock page={page} block={block} />
            ) : block.type === "bookmark" ? (
              <BookmarkBlock page={page} block={block} />
            ) : block.type === "synced" ? (
              <SyncedBlock block={block} />
            ) : block.type === "base" ? (
              <BaseInline block={block} />
            ) : block.type === "panel" ? (
              <Panel page={page} block={block} />
            ) : block.type === "boton" ? (
              <BotonBloqueView page={page} block={block} />
            ) : block.type === "code" ? (
              <CodeBlock page={page} block={block} />
            ) : (
              <div
                className={cx(
                  "flex items-start gap-1.5",
                  block.type === "paragraph" && "py-[3px]",
                  block.type === "h1" && "pb-1 pt-6",
                  block.type === "h2" && "pb-1 pt-4",
                  block.type === "h3" && "pb-1 pt-3",
                  ["bulleted", "numbered", "todo", "toggle"].includes(block.type) && "py-[2px]",
                  block.type === "quote" && "my-1",
                  block.type === "callout" && "my-1",
                )}
              >
                {block.type === "bulleted" && (
                  <span className="mt-[9px] flex h-[6px] w-[18px] shrink-0 items-center justify-center">
                    <span className="h-[5px] w-[5px] rounded-full bg-current" />
                  </span>
                )}
                {block.type === "numbered" && (
                  <span className="mt-[3px] w-[18px] shrink-0 text-right text-[15px] tabular-nums text-fg/80">
                    {numbering[block.id] ?? 1}.
                  </span>
                )}
                {block.type === "todo" && (
                  <button
                    type="button"
                    role="checkbox"
                    // Sin nombre, axe lo marca como error «crítico»: la casilla es
                    // un botón vacío para un lector de pantalla.
                    aria-label={block.checked ? "Marcar como pendiente" : "Marcar como hecho"}
                    aria-checked={!!block.checked}
                    onClick={() => patchBlock(page.id, block.id, { checked: !block.checked })}
                    className={cx(
                      "mt-[4px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-[3px] border transition-colors",
                      block.checked
                        ? "border-accent bg-accent text-white"
                        : "border-fg/35 hover:bg-fg/[0.05]",
                    )}
                  >
                    {block.checked && <Icon name="check" size={11} strokeWidth={2.5} />}
                  </button>
                )}
                {block.type === "toggle" && (
                  <button
                    type="button"
                    aria-label={block.collapsed ? "Desplegar" : "Plegar"}
                    onClick={() => patchBlock(page.id, block.id, { collapsed: !block.collapsed })}
                    className="mt-[1px] flex h-[22px] w-[18px] shrink-0 items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover"
                  >
                    <Icon
                      name="chevron-right"
                      size={13}
                      className={cx("transition-transform duration-150", !block.collapsed && "rotate-90")}
                    />
                  </button>
                )}
                {/**
                 * Encabezado plegable: el chevron aparece sólo si el encabezado
                 * **tiene hijos** (bloques siguientes con más indentación) y queda
                 * visible cuando está plegado, para que se pueda volver a abrir.
                 */}
                {["h1", "h2", "h3"].includes(block.type) && tieneHijos(blocks, index) && (
                  <button
                    type="button"
                    data-heading-toggle={block.id}
                    aria-expanded={!block.collapsed}
                    aria-label={block.collapsed ? "Desplegar sección" : "Plegar sección"}
                    onClick={() => patchBlock(page.id, block.id, { collapsed: !block.collapsed })}
                    className={cx(
                      "reading-hide absolute -left-[22px] flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
                      block.type === "h1" ? "top-[30px]" : block.type === "h2" ? "top-[22px]" : "top-[18px]",
                      block.collapsed ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <Icon
                      name="chevron-right"
                      size={12}
                      className={cx("transition-transform duration-150", !block.collapsed && "rotate-90")}
                    />
                  </button>
                )}
                {block.type === "quote" && (
                  <span className="mt-1 h-[calc(100%-8px)] w-[3px] shrink-0 rounded-full bg-current" />
                )}
                {block.type === "callout" && <span className="mt-[1px] shrink-0 text-[16px] leading-[1.4]">💡</span>}

                <Editable
                  block={block}
                  placeholder={placeholderFor(block.type)}
                  registerRef={registerRef}
                  onInput={(e) => {
                    /**
                     * `$…$` se tipografía apenas se cierra.
                     *
                     * Se convierte **después** de que el navegador insertó el
                     * carácter (y no en el `keydown`): así el texto que sigue a la
                     * fórmula —un espacio, casi siempre— existe como nodo y el
                     * caret tiene dónde anclarse afuera del `<span>`. Con el
                     * caret justo en el borde, el navegador lo resolvía dentro del
                     * último `<sup>` y lo escrito terminaba en el exponente.
                     */
                    convertirFormulasEnRaiz(e.currentTarget);
                    patchBlock(page.id, block.id, {
                      // el HTML pegado con formato no es confiable: se sanea antes de persistir
                      html: sanitizeInlineHtml(e.currentTarget.innerHTML),
                    });
                  }}
                  onBlur={(e) => {
                    // una fórmula escrita y abandonada (clic afuera) se tipografía igual
                    if (convertirFormulasEnRaiz(e.currentTarget, { ignorarCaret: true }).veces) {
                      patchBlock(page.id, block.id, {
                        html: sanitizeInlineHtml(e.currentTarget.innerHTML),
                      });
                    }
                  }}
                  onKeyDown={(e) => handleKeyDown(e, block, index)}
                  className={cx(
                    block.type === "h1" && "block-h1",
                    block.type === "h2" && "block-h2",
                    block.type === "h3" && "block-h3",
                    block.type === "quote" && "italic text-fg/90",
                    block.type === "todo" && block.checked && "text-fg-tenue line-through",
                    block.type === "callout" && "rounded-[4px] px-2.5 py-2",
                  )}
                  style={
                    block.type === "callout"
                      ? {
                          background: isDark
                            ? `${PILL[block.color ?? "blue"].text}26`
                            : PILL[block.color ?? "blue"].bg,
                        }
                      : undefined
                  }
                />
              </div>
            )}

            {/* ---------------------------- menciones -------------------------------- */}
            {mencion?.blockId === block.id && (
              <div
                data-mencion-menu
                role="menu"
                aria-label="Mencionar a alguien o una fecha"
                className="menu pop-in absolute left-0 top-[calc(100%+4px)] z-40 w-[300px] p-1"
                onMouseDown={(e) => e.preventDefault()}
              >
                <div className="flex items-center gap-1.5 px-2 pb-1.5 pt-1">
                  <Icon name="user" size={13} className="shrink-0 text-fg-tenue" />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-fg-tenue">
                    {mencion.query ? `Mencionar “${mencion.query}”` : "Mencionar a alguien o una fecha"}
                  </span>
                  <kbd className="shrink-0 text-[10.5px] text-fg-tenue">esc</kbd>
                </div>
                <div className="max-h-[240px] overflow-y-auto">
                  {opcionesMencion.length === 0 && (
                    <div className="px-2 py-3 text-[13px] text-fg-tenue">Nadie coincide.</div>
                  )}
                  {opcionesMencion.map((o, i) => (
                    <button
                      key={o.clave}
                      type="button"
                      role="menuitem"
                      data-mencion-opcion={o.clave}
                      data-active={i === mencion.index || undefined}
                      onMouseEnter={() => setMencion((s) => (s ? { ...s, index: i } : s))}
                      onClick={() => insertarMencion(block.id, o)}
                      className="menu-item gap-2"
                    >
                      <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-fg-tenue">
                        <Icon name={o.tipo === "fecha" ? "calendar" : "user"} size={13} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] text-fg">
                        {o.tipo === "persona" ? `@${o.etiqueta}` : o.etiqueta}
                      </span>
                      <span className="shrink-0 text-[11px] text-fg-tenue">{o.detalle}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* -------------------------- buscar página ----------------------------- */}
            {enlace?.blockId === block.id && (
              <div
                data-enlace-menu
                role="menu"
                aria-label="Enlazar una página"
                className="menu pop-in absolute left-0 top-[calc(100%+4px)] z-40 w-[330px] p-1"
                onMouseDown={(e) => e.preventDefault()}
              >
                <div className="flex items-center gap-1.5 px-2 pb-1.5 pt-1">
                  <Icon name="link" size={13} className="shrink-0 text-fg-tenue" />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-fg-tenue">
                    {enlace.query ? `Buscar “${enlace.query}”` : "Enlazar una página"}
                  </span>
                  <kbd className="shrink-0 text-[10.5px] text-fg-tenue">esc</kbd>
                </div>
                <div className="max-h-[264px] overflow-y-auto">
                  {enlazables.length === 0 && (
                    <div className="px-2 py-3 text-[13px] text-fg-tenue">Ninguna página coincide.</div>
                  )}
                  {enlazables.map((destino, i) => (
                    <button
                      key={destino.id}
                      type="button"
                      role="menuitem"
                      data-enlace-pagina={destino.id}
                      data-active={i === enlace.index || undefined}
                      onMouseEnter={() => setEnlace((s) => (s ? { ...s, index: i } : s))}
                      onClick={() => insertarEnlace(block.id, destino.id, destino.title)}
                      className="menu-item gap-2"
                    >
                      <PageIcon icon={destino.icon} size={16} />
                      <span className="min-w-0 flex-1 truncate text-[13.5px] text-fg">
                        {destino.title || "Sin título"}
                      </span>
                      {destino.isFolder && <span className="shrink-0 text-[11px] text-fg-tenue">carpeta</span>}
                      {destino.database && <span className="shrink-0 text-[11px] text-fg-tenue">base</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ------------------------------- menú "/" ------------------------------ */}
            {slash?.blockId === block.id && (
              <div
                data-slash-menu
                role="menu"
                aria-label="Insertar bloque"
                className="menu pop-in absolute left-0 top-[calc(100%+4px)] z-40 w-[330px] p-1"
                onMouseDown={(e) => e.preventDefault()}
              >
                <div className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                  Bloques básicos
                </div>
                <div className="max-h-[290px] overflow-y-auto">
                  {filtered.length === 0 && (
                    <div className="px-2 py-3 text-[13px] text-fg-tenue">
                      Sin resultados para “{slash.query}”
                    </div>
                  )}
                  {filtered.map((cmd, i) => (
                    <button
                      key={cmd.id}
                      type="button"
                      role="menuitem"
                      data-cmd={cmd.id}
                      data-active={i === slash.index || undefined}
                      onMouseEnter={() => setSlash((s) => (s ? { ...s, index: i } : s))}
                      onClick={() => {
                        cmd.apply(block.id);
                        setSlash(null);
                      }}
                      className="menu-item gap-2.5"
                    >
                      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[4px] border border-line bg-surface text-fg/70">
                        <Icon name={cmd.icon} size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] text-fg">{cmd.label}</span>
                        <span className="block truncate text-[12px] text-fg-tenue">{cmd.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
      </div>

      {/* click al final del documento = bloque nuevo */}
      <div
        className="h-8 cursor-text"
        aria-hidden
        onClick={() => {
          const nb = emptyBlock();
          insertBlock(page.id, blocks[blocks.length - 1]?.id ?? null, nb);
          requestBlockFocus(nb.id, "start");
        }}
      />

      {/* --------------------- selector de archivo (multimedia) ----------------- */}
      <input
        ref={mediaInput}
        data-media-input
        type="file"
        tabIndex={-1}
        aria-hidden
        accept={
          mediaPendiente?.kind === "image"
            ? "image/*"
            : mediaPendiente?.kind === "video"
              ? "video/*"
              : mediaPendiente?.kind === "audio"
                ? "audio/*"
                : mediaPendiente?.kind === "pdf"
                  ? "application/pdf,.pdf"
                  : undefined
        }
        onChange={(e) => void archivoElegido(e.target.files?.[0] ?? null)}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />

      {/* --------------------- barra de formato al seleccionar ------------------ */}
      {barra && (
        <div
          data-barra-formato
          role="toolbar"
          aria-label="Formato del texto"
          style={{ left: barra.x, top: barra.y }}
          className="menu pop-in reading-hide fixed z-[80] flex -translate-x-1/2 flex-col gap-1 p-1"
        >
          <div className="flex items-center gap-0.5">
            {(
              [
                { cmd: "bold", label: "Negrita", texto: "B", clase: "font-bold" },
                { cmd: "italic", label: "Itálica", texto: "I", clase: "italic" },
                { cmd: "underline", label: "Subrayado", texto: "U", clase: "underline" },
                { cmd: "strikeThrough", label: "Tachado", texto: "S", clase: "line-through" },
              ] as const
            ).map((b) => (
              <button
                key={b.cmd}
                type="button"
                data-formato={b.cmd}
                title={b.label}
                aria-label={b.label}
                onMouseDown={(e) => {
                  e.preventDefault();
                  aplicarFormato(b.cmd);
                }}
                className={cx(
                  "flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-[13.5px] text-fg/75 hover:bg-surface-hover hover:text-fg",
                  b.clase,
                )}
              >
                {b.texto}
              </button>
            ))}
            <span className="mx-0.5 h-[16px] w-px bg-line" />
            <button
              type="button"
              data-paleta-texto
              title="Color del texto"
              aria-label="Color del texto"
              onMouseDown={(e) => {
                e.preventDefault();
                setPaleta((p) => (p === "texto" ? null : "texto"));
              }}
              className={cx(
                "flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-[13px] text-fg/75 hover:bg-surface-hover",
                paleta === "texto" && "bg-surface-hover",
              )}
            >
              <span className="flex flex-col items-center leading-none">
                A<span className="mt-[1px] h-[3px] w-[13px] rounded-full bg-current" />
              </span>
            </button>
            <button
              type="button"
              data-paleta-fondo
              title="Color de resaltado"
              aria-label="Color de resaltado"
              onMouseDown={(e) => {
                e.preventDefault();
                setPaleta((p) => (p === "fondo" ? null : "fondo"));
              }}
              className={cx(
                "flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg/75 hover:bg-surface-hover",
                paleta === "fondo" && "bg-surface-hover",
              )}
            >
              <span className="rounded-[2px] bg-yellow-200 px-[3px] text-[12px] leading-[15px] text-neutral-900">
                A
              </span>
            </button>
          </div>

          {paleta && (
            <div data-paleta className="flex items-center gap-1 px-0.5 pb-0.5">
              {COLOR_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  data-paleta-color={k}
                  title={PILL[k].name}
                  aria-label={`${paleta === "texto" ? "Color" : "Resaltado"} ${PILL[k].name}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    aplicarColor(paleta, k);
                  }}
                  style={{ background: paleta === "texto" ? PILL[k].text : PILL[k].bg }}
                  className="h-[15px] w-[15px] rounded-[3px] ring-1 ring-inset ring-black/10 hover:scale-110"
                />
              ))}
              <button
                type="button"
                data-paleta-quitar
                title="Sin color"
                aria-label="Sin color"
                onMouseDown={(e) => {
                  e.preventDefault();
                  aplicarColor(paleta, null);
                }}
                className="ml-0.5 flex h-[15px] w-[15px] items-center justify-center rounded-[3px] border border-line text-fg-tenue hover:text-fg"
              >
                <Icon name="x" size={10} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
