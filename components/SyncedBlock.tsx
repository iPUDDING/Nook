"use client";

/**
 * Bloque sincronizado (informe #3).
 *
 * No guarda contenido: guarda **dos ids** —página y bloque— y se dibuja leyendo
 * el original. Editar el original cambia todas las copias, que es justo lo que
 * se busca y también su trampa: la copia no se edita acá, así que el bloque no
 * tiene `contentEditable`, y las acciones de la copia llevan al original.
 *
 * Tres cosas que este componente resuelve y que un `include` ingenuo no:
 *  1. el original puede haberse borrado → aviso con salida, no un hueco;
 *  2. un bloque sincronizado **no se dibuja dentro de otro** (si no, A→B→A cuelga
 *     la pestaña): la copia de una copia se muestra como aviso;
 *  3. apuntar a sí mismo se rechaza igual que un ciclo.
 */

import CodeBlock from "./CodeBlock";
import MediaBlock from "./MediaBlock";
import BookmarkBlock from "./BookmarkBlock";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { cx } from "@/lib/utils";
import type { Block } from "@/lib/types";

export default function SyncedBlock({ block }: { block: Block }) {
  const pages = useStore((s) => s.pages);
  const patchBlock = useStore((s) => s.patchBlock);
  const selectPage = useStore((s) => s.selectPage);
  const parentPageId = useStore((s) => s.selectedId);

  const ref = block.synced;
  const origen = ref ? pages[ref.pageId] : undefined;
  const original = ref && origen ? origen.blocks.find((b) => b.id === ref.blockId) : undefined;

  /** Ir al original: abre su página y lo deja a la vista. */
  const irAlOriginal = () => {
    if (!ref) return;
    selectPage(ref.pageId);
    // la página se monta después del cambio de selección
    window.setTimeout(() => {
      document
        .querySelector(`[data-block-id="${ref.blockId}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 260);
  };

  /**
   * Quitar = volver a párrafo **y soltar la referencia**. Si quedara `synced` en
   * un bloque que ya no lo es, el documento guardaría una copia fantasma: el
   * saneador la descarta al cargar, pero mientras tanto la página está diciendo
   * dos cosas distintas de sí misma.
   */
  const quitar = () =>
    patchBlock(parentPageId ?? ref?.pageId ?? "", block.id, { type: "paragraph", html: "", synced: undefined });

  /* ----------------------------- avisos ---------------------------------- */
  const sinSalida = (texto: string) => (
    <div
      data-synced-roto
      className="my-1 flex items-center gap-2 rounded-[6px] border border-dashed border-line px-3 py-2 text-[12.5px] text-fg-tenue"
    >
      <Icon name="link" size={13} className="shrink-0 text-fg-tenue" />
      <span className="min-w-0 flex-1">{texto}</span>
      <button
        type="button"
        data-synced-quitar
        onClick={quitar}
        className="h-[22px] shrink-0 rounded-[3px] px-1.5 text-[12px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
      >
        Quitar
      </button>
    </div>
  );

  if (!ref) return sinSalida("Este bloque sincronizado no apunta a ningún bloque.");
  if (ref.pageId === parentPageId && ref.blockId === block.id) {
    return sinSalida("Un bloque sincronizado no puede apuntar a sí mismo.");
  }
  if (!origen || !original) {
    return sinSalida("El bloque original ya no existe. Podés quitar la copia o volver a crearla.");
  }
  if (original.type === "synced") {
    return sinSalida("Esta copia apunta a otro bloque sincronizado: abrí el original.");
  }

  const etiqueta = `${origen.title || "Sin título"}${original.html ? " · bloque" : ""}`;

  return (
    <div data-synced className="group/sync my-1 rounded-[6px] border border-line/70">
      {/* --------------- cabecera: de dónde viene esta copia ---------------- */}
      <div className="flex items-center gap-1.5 border-b border-line/60 px-2.5 py-1">
        <Icon name="link" size={11} className="shrink-0 text-accent/70" />
        <span className="text-[11px] font-medium uppercase tracking-wide text-fg-tenue">Sincronizado</span>
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-fg-tenue">{etiqueta}</span>
        <button
          type="button"
          data-synced-origen
          onClick={irAlOriginal}
          className="shrink-0 rounded-[3px] px-1.5 py-[1px] text-[11.5px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
        >
          Ir al original
        </button>
      </div>

      {/*
        La copia se dibuja con los componentes reales del bloque, pero sin
        puntero: lo que se edita es el original. Si se pudiera escribir acá, dos
        personas (o dos momentos) escribirían lo mismo en dos lugares distintos.
      */}
      <div data-synced-cuerpo className="pointer-events-none select-none px-2.5 py-1.5">
        <VistaBloque block={original} pageId={ref.pageId} />
      </div>
    </div>
  );
}

/** El contenido de un bloque, sólo para mirar. */
function VistaBloque({ block, pageId }: { block: Block; pageId: string }) {
  const page = useStore((s) => s.pages[pageId]);

  if (block.type === "divider") return <div className="my-1 h-px w-full bg-fg/[0.14]" />;
  /**
   * La tabla se dibuja acá y no con el editor de tablas de `Editor.tsx`: dentro de
   * una copia sería editable, y la regla del bloque sincronizado es que se edita
   * en el original. Se arma una tabla de lectura desde los mismos datos.
   */
  if (block.type === "table") {
    const t = block.table ?? { header: [], rows: [] };
    return (
      <table className="w-full border-collapse text-[13.5px]">
        <tbody>
          {[t.header, ...t.rows].map((fila, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {fila.map((celda, j) => (
                <td
                  key={j}
                  className={cx("border-r border-line px-2 py-1 last:border-0", i === 0 && "font-medium")}
                  style={{ textAlign: t.align?.[j] ?? "left" }}
                  dangerouslySetInnerHTML={{ __html: celda }}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (block.type === "media") return <MediaBlock page={page} block={block} />;
  if (block.type === "code") return <CodeBlock page={page} block={block} />;
  if (block.type === "bookmark") return <BookmarkBlock page={page} block={block} />;

  const clases = cx(
    "text-[15px] leading-[1.6]",
    block.type === "h1" && "pb-1 pt-3 text-[1.7em] font-semibold",
    block.type === "h2" && "pb-1 pt-2 text-[1.35em] font-semibold",
    block.type === "h3" && "pb-0.5 pt-1 text-[1.15em] font-semibold",
    block.type === "quote" && "border-l-[3px] border-fg/25 pl-3 text-fg/75",
    block.type === "callout" && "rounded-[4px] bg-accent/[0.07] px-2 py-1",
  );

  const marca =
    block.type === "bulleted" ? "•" : block.type === "todo" ? (block.checked ? "☑" : "☐") : null;

  return (
    <div className={cx("flex items-start gap-1.5", clases)}>
      {marca && <span className="shrink-0 text-fg-tenue">{marca}</span>}
      <div
        className={cx("min-w-0 flex-1", block.type === "todo" && block.checked && "text-fg-tenue line-through")}
        // el HTML ya viene saneado del documento original
        dangerouslySetInnerHTML={{ __html: block.html || "<span class='text-fg-tenue'>Bloque vacío</span>" }}
      />
    </div>
  );
}
