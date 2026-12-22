"use client";

/**
 * Base incrustada (#33) y panel de widgets (#23).
 *
 * Los dos miran **otra** base leyendo, no copiando: la incrustación apunta a
 * `{pageId, vistaId}` y el panel a una lista de esas referencias. Editar la base
 * cambia todas las incrustaciones y todos los paneles, porque no hay datos
 * duplicados en ningún lado.
 *
 * Por qué son de sólo lectura (con alta de fila): editar celdas adentro de una
 * página pediría el mismo andamiaje de la base —selector, chips, fórmulas,
 * arrastre— y dos lugares donde se edita lo mismo. Acá se mira y se agrega; para
 * editar se abre la base con un clic.
 */
import { useMemo } from "react";

import Icon from "./Icon";
import { Popover } from "./ui";
import { useStore } from "@/lib/store";
import type { Block, Page, Widget, WidgetTipo } from "@/lib/types";
import { cuentaDeVista, filasDeVista, nombreDeVista, propsDeVista, textoDeCelda } from "@/lib/vistas";
import { useState } from "react";

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");

const TIPOS_WIDGET: { id: WidgetTipo; label: string }[] = [
  { id: "cuenta", label: "Número (cuenta de filas)" },
  { id: "tabla", label: "Tabla corta" },
  { id: "lista", label: "Lista" },
];

/** las bases del workspace que se pueden incrustar (no las de la papelera) */
function basesDe(pages: Record<string, Page>) {
  return Object.values(pages)
    .filter((p) => p.database && !p.trashed)
    .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"));
}

function Aviso({ children }: { children: string }) {
  return (
    <div
      data-base-falta
      className="my-1 rounded-[6px] border border-line bg-surface-hover/40 px-3 py-2 text-[13px] text-fg-tenue"
    >
      {children}
    </div>
  );
}

/** encabezado común: icono, nombre de la base, nombre de la vista y «abrir» */
function Encabezado({ base, vistaId }: { base: Page; vistaId?: string }) {
  const selectPage = useStore((s) => s.selectPage);
  return (
    <div className="flex items-center gap-1.5 px-0.5 pb-1">
      <span className="text-[14px] leading-none">{base.icon || "🗂️"}</span>
      <button
        type="button"
        data-base-abrir={base.id}
        onClick={() => selectPage(base.id)}
        className="truncate text-[12.5px] font-medium text-fg/80 hover:underline"
      >
        {base.title || "Sin título"}
      </button>
      <span className="text-[11.5px] text-fg-tenue">· {nombreDeVista(base.database!, vistaId)}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Base incrustada (#33)                                                     */
/* -------------------------------------------------------------------------- */
export function BaseInline({ block }: { block: Block }) {
  const pages = useStore((s) => s.pages);
  const addRow = useStore((s) => s.addRow);
  const pageId = block.base?.pageId ?? "";
  const vistaId = block.base?.vistaId;
  const limite = block.base?.limite ?? 5;
  const base = pages[pageId];

  const datos = useMemo(() => {
    if (!base?.database) return null;
    const props = propsDeVista(base.database, vistaId).slice(0, 6);
    const filas = filasDeVista(base.database, vistaId, pages).slice(0, limite);
    const total = filasDeVista(base.database, vistaId, pages).length;
    return { props, filas, total };
  }, [base, vistaId, limite, pages]);

  if (!base?.database) return <Aviso>La base de esta incrustación ya no existe.</Aviso>;
  if (!datos) return null;
  const { props, filas, total } = datos;

  return (
    <div data-base-inline={pageId} className="my-2 rounded-[6px] border border-line p-2">
      <Encabezado base={base} vistaId={vistaId} />
      {filas.length === 0 ? (
        <div className="px-1 py-2 text-[12.5px] text-fg-tenue">Esta vista no tiene filas.</div>
      ) : (
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[11.5px] text-fg-tenue">
              {props.map((p) => (
                <th key={p.id} className="px-1.5 py-1 font-normal">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((row) => (
              <tr key={row.id} data-base-fila={row.id} className="border-b border-line/60 last:border-0">
                {props.map((p) => (
                  <td key={p.id} className="max-w-[220px] truncate px-1.5 py-[5px] text-fg/75">
                    {textoDeCelda(p, row, base.database!.properties, pages) || (
                      <span className="text-fg/25">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex items-center gap-2 px-1 pt-1.5 text-[11.5px] text-fg-tenue">
        <span data-base-total>
          {filas.length} de {total}
        </span>
        <button
          type="button"
          data-base-nueva-fila
          onClick={() => addRow(pageId)}
          className="rounded-[3px] px-1 text-fg-tenue hover:bg-surface-hover hover:text-fg"
        >
          + Nueva fila
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Panel de widgets (#23)                                                    */
/* -------------------------------------------------------------------------- */
export function Panel({ page, block }: { page: Page; block: Block }) {
  const pages = useStore((s) => s.pages);
  const patchBlock = useStore((s) => s.patchBlock);
  const widgets = block.panel?.widgets ?? [];
  /** widget cuyo menú de configuración está abierto */
  const [config, setConfig] = useState<string | null>(null);
  const bases = useMemo(() => basesDe(pages), [pages]);

  const guardar = (lista: Widget[]) => patchBlock(page.id, block.id, { type: "panel", panel: { widgets: lista } });

  const agregar = () => {
    const primera = bases[0];
    if (!primera) return;
    const nuevo: Widget = {
      id: `wid_${Math.random().toString(36).slice(2, 10)}`,
      pageId: primera.id,
      tipo: "cuenta",
    };
    guardar([...widgets, nuevo]);
    setConfig(nuevo.id);
  };

  return (
    <div data-panel className="my-2">
      <div className="grid grid-cols-4 gap-2">
        {widgets.map((w) => (
          <WidgetCard
            key={w.id}
            widget={w}
            abierto={config === w.id}
            onAbrir={() => setConfig(config === w.id ? null : w.id)}
            onCambiar={(patch) => guardar(widgets.map((x) => (x.id === w.id ? { ...x, ...patch } : x)))}
            onBorrar={() => {
              guardar(widgets.filter((x) => x.id !== w.id));
              setConfig(null);
            }}
            bases={bases}
          />
        ))}
        {widgets.length < 12 && (
          <button
            type="button"
            data-widget-agregar
            onClick={agregar}
            disabled={!bases.length}
            className="flex min-h-[86px] flex-col items-center justify-center gap-1 rounded-[6px] border border-dashed border-line text-[12px] text-fg-tenue hover:border-fg/25 hover:text-fg/70 disabled:opacity-40"
          >
            <Icon name="plus" size={14} />
            Agregar widget
          </button>
        )}
      </div>
      {!bases.length && (
        <div className="pt-1 text-[11.5px] text-fg-tenue">Todavía no hay ninguna base para mostrar.</div>
      )}
    </div>
  );
}

function WidgetCard({
  widget,
  abierto,
  onAbrir,
  onCambiar,
  onBorrar,
  bases,
}: {
  widget: Widget;
  abierto: boolean;
  onAbrir: () => void;
  onCambiar: (patch: Partial<Widget>) => void;
  onBorrar: () => void;
  bases: Page[];
}) {
  const pages = useStore((s) => s.pages);
  const base = pages[widget.pageId];
  const datos = useMemo(() => {
    if (!base?.database) return null;
    const filas = filasDeVista(base.database, widget.vistaId, pages);
    const props = propsDeVista(base.database, widget.vistaId).slice(0, 3);
    return { filas, props, cuenta: cuentaDeVista(base.database, widget.vistaId, pages) };
  }, [base, widget.vistaId, pages]);

  return (
    <div
      data-widget={widget.id}
      data-widget-tipo={widget.tipo}
      className="relative rounded-[6px] border border-line bg-surface/60 p-2"
    >
      <div className="flex items-center gap-1">
        <span className="text-[12px] leading-none">{base?.icon || "🗂️"}</span>
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-fg-tenue">
          {base?.title || "Base borrada"}
          {base?.database ? ` · ${nombreDeVista(base.database, widget.vistaId)}` : ""}
        </span>
        <button
          type="button"
          data-widget-menu
          aria-label="Configurar widget"
          onClick={onAbrir}
          className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
        >
          <Icon name="dots" size={12} />
        </button>
        {abierto && (
          <Popover open align="end" width={230} onClose={onAbrir}>
            <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Base</div>
            <select
              data-widget-base
              value={widget.pageId}
              onChange={(e) => onCambiar({ pageId: e.target.value, vistaId: undefined })}
              className="mx-2 mb-1 w-[calc(100%-16px)] rounded-[4px] border border-line bg-transparent px-1 py-1 text-[12.5px]"
            >
              {bases.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title || "Sin título"}
                </option>
              ))}
            </select>
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Vista</div>
            <select
              data-widget-vista
              value={widget.vistaId ?? ""}
              onChange={(e) => onCambiar({ vistaId: e.target.value || undefined })}
              className="mx-2 mb-1 w-[calc(100%-16px)] rounded-[4px] border border-line bg-transparent px-1 py-1 text-[12.5px]"
            >
              <option value="">La que está abierta</option>
              {(base?.database?.vistas ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Qué muestra</div>
            <div className="pb-1">
              {TIPOS_WIDGET.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-widget-opcion={t.id}
                  onClick={() => onCambiar({ tipo: t.id })}
                  className={cx(
                    "flex w-full items-center gap-1.5 px-2 py-[5px] text-left text-[12.5px] hover:bg-surface-hover",
                    widget.tipo === t.id ? "text-fg" : "text-fg-tenue",
                  )}
                >
                  {widget.tipo === t.id ? <Icon name="check" size={11} /> : <span className="w-[11px]" />}
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-widget-borrar
              onClick={onBorrar}
              className="mt-1 flex w-full items-center gap-2 border-t border-line px-2 py-[6px] text-left text-[12.5px] text-fg/70 hover:bg-surface-hover"
            >
              <Icon name="trash" size={12} /> Quitar widget
            </button>
          </Popover>
        )}
      </div>

      {!base?.database ? (
        <div className="pt-2 text-[12px] text-fg-tenue">La base de este widget ya no existe.</div>
      ) : widget.tipo === "cuenta" ? (
        <div className="flex items-end gap-1 pt-1">
          <span data-widget-valor className="text-[30px] font-semibold leading-none tracking-tight">
            {datos?.cuenta ?? 0}
          </span>
          <span className="pb-1 text-[11.5px] text-fg-tenue">filas</span>
        </div>
      ) : widget.tipo === "lista" ? (
        <ul className="pt-1">
          {(datos?.filas ?? []).slice(0, 4).map((r) => (
            <li key={r.id} data-widget-fila={r.id} className="truncate text-[12px] text-fg/70">
              • {textoDeCelda(base.database!.properties[0], r, base.database!.properties, pages) || "—"}
            </li>
          ))}
          {(datos?.filas.length ?? 0) === 0 && <li className="text-[12px] text-fg-tenue">Sin filas</li>}
        </ul>
      ) : (
        <table className="w-full border-collapse pt-1 text-[11.5px]">
          <tbody>
            {(datos?.filas ?? []).slice(0, 3).map((r) => (
              <tr key={r.id} data-widget-fila={r.id} className="border-b border-line/60 last:border-0">
                {(datos?.props ?? []).map((p) => (
                  <td key={p.id} className="max-w-[110px] truncate py-[2px] pr-1 text-fg/70">
                    {textoDeCelda(p, r, base.database!.properties, pages) || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
