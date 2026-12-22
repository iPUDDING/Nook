"use client";

/**
 * Vista Gráfico de una base (informe #22).
 *
 * Cinco formas sobre el mismo resumen (`lib/chart.ts`): barras, barras
 * horizontales, línea, dona y número. Todo es SVG escrito a mano —la app no tiene
 * dependencias de dibujo— así que el gráfico pesa lo que pesa el documento y sale
 * igual en pantalla, en el HTML exportado y en el PDF.
 *
 * Qué NO hace: no inventa ejes temporales. La línea se dibuja sobre las categorías
 * en su orden, porque agrupar por fecha es otra función (y con datos reales, otra
 * decisión sobre qué hacer con los huecos).
 */

import Icon from "./Icon";
import { useStore } from "@/lib/store";
import {
  CALCULOS_GRAFICO,
  FORMAS,
  datosDeGrafico,
  numeroCorto,
  propsDeGrupo,
  propsNumericas,
} from "@/lib/chart";
import { PILL, cx } from "@/lib/utils";
import type { ChartConfig, DbRow, Page, Property } from "@/lib/types";

const ALTO = 260;
const MARGEN = { arriba: 16, abajo: 34, izq: 44, der: 8 };

export default function DbChart({ page, properties, filas }: { page: Page; properties: Property[]; filas: DbRow[] }) {
  const setGrafico = useStore((s) => s.setGrafico);
  const db = page.database!;

  const numericas = propsNumericas(properties);
  const grupos = propsDeGrupo(properties);

  /**
   * Configuración efectiva: lo guardado, completado con lo primero que sirva.
   * No se persiste el relleno —así una base que nunca abrió el gráfico sigue sin
   * `grafico` guardado y no se queda con una elección que nadie hizo.
   */
  const config: ChartConfig = {
    tipo: db.grafico?.tipo ?? "barra",
    calculo: db.grafico?.calculo ?? (numericas.length ? "suma" : "contar"),
    /**
     * La cadena vacía es una elección explícita («sin número», «sin agrupar») y
     * no un valor que falte: `undefined` significa «todavía no eligió nada» y
     * ahí sí se completa con la primera propiedad que sirva.
     */
    valor: db.grafico?.valor === undefined ? numericas[0]?.id : db.grafico.valor,
    grupo: db.grafico?.grupo === undefined ? grupos[0]?.id : db.grafico.grupo,
  };

  const puntos = datosDeGrafico(filas, properties, config);
  const total = puntos.reduce((a, p) => a + p.valor, 0);
  const maximo = Math.max(1, ...puntos.map((p) => p.valor));

  const cambiar = (patch: Partial<ChartConfig>) => setGrafico(page.id, { ...config, ...patch });

  /* ------------------------------- controles ------------------------------- */
  const control = (
    <div className="mb-3 flex flex-wrap items-center gap-1.5" data-grafico-controles>
      <div className="flex items-center rounded-[4px] border border-line p-[1px]">
        {FORMAS.map((f) => (
          <button
            key={f.id}
            type="button"
            data-chart-tipo={f.id}
            aria-pressed={config.tipo === f.id}
            title={f.label}
            onClick={() => cambiar({ tipo: f.id })}
            className={cx(
              "flex h-[24px] items-center gap-1 rounded-[3px] px-2 text-[12.5px]",
              config.tipo === f.id ? "bg-accent text-white" : "text-fg-tenue hover:bg-surface-hover",
            )}
          >
            <Icon name="chart" size={12} />
            {f.label.split(" ")[0]}
          </button>
        ))}
      </div>

      <select
        data-chart-valor
        value={config.valor ?? ""}
        onChange={(e) => cambiar({ valor: e.target.value })}
        className="h-[26px] rounded-[4px] border border-line bg-surface px-1.5 text-[12.5px] text-fg/75 outline-none"
      >
        <option value="">Sin número</option>
        {numericas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      <select
        data-chart-grupo
        value={config.grupo ?? ""}
        onChange={(e) => cambiar({ grupo: e.target.value })}
        className="h-[26px] rounded-[4px] border border-line bg-surface px-1.5 text-[12.5px] text-fg/75 outline-none"
      >
        <option value="">Sin agrupar</option>
        {grupos.map((p) => (
          <option key={p.id} value={p.id}>
            Por {p.name}
          </option>
        ))}
      </select>

      <select
        data-chart-calculo
        value={config.calculo}
        onChange={(e) => cambiar({ calculo: e.target.value as ChartConfig["calculo"] })}
        className="h-[26px] rounded-[4px] border border-line bg-surface px-1.5 text-[12.5px] text-fg/75 outline-none"
      >
        {CALCULOS_GRAFICO.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
    </div>
  );

  if (!filas.length) {
    return (
      <div>
        {control}
        <p data-grafico-vacio className="py-10 text-center text-[13px] text-fg-tenue">
          No hay filas que coincidan con la vista.
        </p>
      </div>
    );
  }

  return (
    <div data-grafico data-chart-tipo-activo={config.tipo}>
      {control}
      <div className="rounded-[6px] border border-line px-3 py-3">
        {config.tipo === "numero" ? (
          <Numero valor={total} etiqueta={etiquetaTotal(config, properties)} />
        ) : config.tipo === "dona" ? (
          <Dona puntos={puntos} total={total} />
        ) : config.tipo === "linea" ? (
          <Linea puntos={puntos} maximo={maximo} />
        ) : (
          <Barras puntos={puntos} maximo={maximo} horizontal={config.tipo === "barra-h"} />
        )}
      </div>
      <p className="mt-2 text-[12px] text-fg-tenue">
        {filas.length} {filas.length === 1 ? "fila" : "filas"} ·{" "}
        {CALCULOS_GRAFICO.find((c) => c.id === config.calculo)?.label.toLowerCase()} de{" "}
        {config.calculo === "contar"
          ? "filas"
          : properties.find((p) => p.id === config.valor)?.name ?? "—"}
        {config.grupo ? ` · agrupado por ${properties.find((p) => p.id === config.grupo)?.name}` : ""}
      </p>
    </div>
  );
}

const etiquetaTotal = (config: ChartConfig, properties: Property[]) =>
  config.calculo === "contar" ? "Filas" : properties.find((p) => p.id === config.valor)?.name ?? "Total";

const colorDe = (p: { color?: string }, i: number) =>
  p.color ? PILL[p.color as keyof typeof PILL]?.text ?? "#337EA9" : ["#337EA9", "#448361", "#D9730D", "#9065B0", "#C14C8A"][i % 5];

/* -------------------------------------------------------------------------- */
/*  Barras                                                                     */
/* -------------------------------------------------------------------------- */

function Barras({
  puntos,
  maximo,
  horizontal,
}: {
  puntos: { etiqueta: string; valor: number; color?: string }[];
  maximo: number;
  horizontal: boolean;
}) {
  if (horizontal) {
    return (
      <div data-chart-barras="h" className="space-y-2">
        {puntos.map((p, i) => (
          <div key={p.etiqueta} className="flex items-center gap-2">
            <span className="w-[104px] shrink-0 truncate text-right text-[12.5px] text-fg-tenue">{p.etiqueta}</span>
            <div className="h-[16px] flex-1 overflow-hidden rounded-[3px] bg-fg/[0.05]">
              <div
                className="h-full rounded-[3px] transition-[width] duration-200"
                style={{ width: `${Math.max(1.5, (p.valor / maximo) * 100)}%`, background: colorDe(p, i) }}
              />
            </div>
            <span className="w-[52px] shrink-0 text-right text-[12.5px] tabular-nums text-fg/70">
              {numeroCorto(p.valor)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  const ancho = 640;
  const anchoUtil = ancho - MARGEN.izq - MARGEN.der;
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const paso = anchoUtil / Math.max(1, puntos.length);
  const anchoBarra = Math.min(64, paso * 0.6);

  return (
    <svg data-chart-barras="v" viewBox={`0 0 ${ancho} ${ALTO}`} className="h-[260px] w-full" role="img">
      {/* tres líneas de referencia: sin números, el gráfico no se puede leer */}
      {[0, 0.5, 1].map((f) => {
        const y = MARGEN.arriba + altoUtil * (1 - f);
        return (
          <g key={f}>
            <line x1={MARGEN.izq} x2={ancho - MARGEN.der} y1={y} y2={y} stroke="currentColor" className="text-fg/10" />
            <text x={MARGEN.izq - 6} y={y + 3.5} textAnchor="end" className="fill-current text-[10px] text-fg-tenue">
              {numeroCorto(maximo * f)}
            </text>
          </g>
        );
      })}
      {puntos.map((p, i) => {
        const alto = Math.max(1, (p.valor / maximo) * altoUtil);
        const x = MARGEN.izq + paso * i + (paso - anchoBarra) / 2;
        return (
          <g key={p.etiqueta} data-chart-punto={p.etiqueta}>
            <rect
              x={x}
              y={MARGEN.arriba + altoUtil - alto}
              width={anchoBarra}
              height={alto}
              rx={3}
              fill={colorDe(p, i)}
            />
            <text
              x={x + anchoBarra / 2}
              y={MARGEN.arriba + altoUtil - alto - 5}
              textAnchor="middle"
              className="fill-current text-[10.5px] tabular-nums text-fg-tenue"
            >
              {numeroCorto(p.valor)}
            </text>
            <text
              x={x + anchoBarra / 2}
              y={ALTO - MARGEN.abajo + 14}
              textAnchor="middle"
              className="fill-current text-[10.5px] text-fg-tenue"
            >
              {p.etiqueta.length > 12 ? `${p.etiqueta.slice(0, 11)}…` : p.etiqueta}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Línea                                                                      */
/* -------------------------------------------------------------------------- */

function Linea({
  puntos,
  maximo,
}: {
  puntos: { etiqueta: string; valor: number; color?: string }[];
  maximo: number;
}) {
  const ancho = 640;
  const anchoUtil = ancho - MARGEN.izq - MARGEN.der;
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const paso = puntos.length > 1 ? anchoUtil / (puntos.length - 1) : 0;
  const coords = puntos.map((p, i) => ({
    x: MARGEN.izq + (puntos.length > 1 ? paso * i : anchoUtil / 2),
    y: MARGEN.arriba + altoUtil - (p.valor / maximo) * altoUtil,
    p,
  }));

  return (
    <svg data-chart-linea viewBox={`0 0 ${ancho} ${ALTO}`} className="h-[260px] w-full" role="img">
      {[0, 0.5, 1].map((f) => {
        const y = MARGEN.arriba + altoUtil * (1 - f);
        return (
          <g key={f}>
            <line x1={MARGEN.izq} x2={ancho - MARGEN.der} y1={y} y2={y} stroke="currentColor" className="text-fg/10" />
            <text x={MARGEN.izq - 6} y={y + 3.5} textAnchor="end" className="fill-current text-[10px] text-fg-tenue">
              {numeroCorto(maximo * f)}
            </text>
          </g>
        );
      })}
      <polyline
        points={coords.map((c) => `${c.x},${c.y}`).join(" ")}
        fill="none"
        stroke="#337EA9"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {coords.map((c, i) => (
        <g key={c.p.etiqueta} data-chart-punto={c.p.etiqueta}>
          <circle cx={c.x} cy={c.y} r={3.5} fill="#337EA9" />
          <text x={c.x} y={ALTO - MARGEN.abajo + 14} textAnchor="middle" className="fill-current text-[10.5px] text-fg-tenue">
            {c.p.etiqueta.length > 10 ? `${c.p.etiqueta.slice(0, 9)}…` : c.p.etiqueta}
          </text>
          {puntos.length <= 12 && (
            <text x={c.x} y={c.y - 8} textAnchor="middle" className="fill-current text-[10px] tabular-nums text-fg-tenue">
              {numeroCorto(c.p.valor)}
            </text>
          )}
          {i === -1 && null}
        </g>
      ))}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Dona                                                                       */
/* -------------------------------------------------------------------------- */

function Dona({ puntos, total }: { puntos: { etiqueta: string; valor: number; color?: string }[]; total: number }) {
  const R = 82;
  const r = 52;
  const cx = 100;
  const cy = 100;
  let acumulado = 0;

  /** Un sector de dona: arco de radio R y su vuelta por el radio interno. */
  const sector = (desde: number, hasta: number) => {
    const punto = (ang: number, radio: number) => {
      const a = (ang - 90) * (Math.PI / 180);
      return [cx + radio * Math.cos(a), cy + radio * Math.sin(a)];
    };
    const grande = hasta - desde > 180 ? 1 : 0;
    const [x1, y1] = punto(desde, R);
    const [x2, y2] = punto(hasta, R);
    const [x3, y3] = punto(hasta, r);
    const [x4, y4] = punto(desde, r);
    return `M ${x1} ${y1} A ${R} ${R} 0 ${grande} 1 ${x2} ${y2} L ${x3} ${y3} A ${r} ${r} 0 ${grande} 0 ${x4} ${y4} Z`;
  };

  return (
    <div data-chart-dona className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 200 200" className="h-[200px] w-[200px] shrink-0" role="img">
        {total <= 0 ? (
          <circle cx={cx} cy={cy} r={(R + r) / 2} fill="none" stroke="currentColor" strokeWidth={R - r} className="text-fg/10" />
        ) : (
          puntos.map((p, i) => {
            const porcion = (p.valor / total) * 360;
            const desde = acumulado;
            acumulado += porcion;
            // un único sector que da la vuelta entera no se puede dibujar con un arco
            if (porcion >= 359.99) {
              return (
                <circle
                  key={p.etiqueta}
                  cx={cx}
                  cy={cy}
                  r={(R + r) / 2}
                  fill="none"
                  stroke={colorDe(p, i)}
                  strokeWidth={R - r}
                />
              );
            }
            return porcion <= 0 ? null : (
              <path key={p.etiqueta} d={sector(desde, desde + porcion)} fill={colorDe(p, i)} />
            );
          })
        )}
        <text x={cx} y={cy - 2} textAnchor="middle" className="fill-current text-[20px] font-semibold text-fg">
          {numeroCorto(total)}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" className="fill-current text-[10.5px] text-fg-tenue">
          total
        </text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1">
        {puntos.map((p, i) => (
          <li key={p.etiqueta} className="flex items-center gap-2 text-[12.5px]">
            <span className="h-[9px] w-[9px] shrink-0 rounded-[2px]" style={{ background: colorDe(p, i) }} />
            <span className="min-w-0 flex-1 truncate text-fg/70">{p.etiqueta}</span>
            <span className="shrink-0 tabular-nums text-fg-tenue">
              {numeroCorto(p.valor)}
              {total > 0 ? ` · ${Math.round((p.valor / total) * 100)}%` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Número                                                                     */
/* -------------------------------------------------------------------------- */

function Numero({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <div data-chart-numero className="py-6 text-center">
      <div className="text-[44px] font-semibold leading-none tabular-nums text-fg">{numeroCorto(valor)}</div>
      <div className="mt-2 text-[12.5px] text-fg-tenue">{etiqueta}</div>
    </div>
  );
}
