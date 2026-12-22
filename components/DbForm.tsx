"use client";

/**
 * Vista Formulario (informe #21).
 *
 * Qué es
 * ------
 * La misma base, leída como un formulario: una entrada por propiedad y un botón
 * para enviar. Enviar **crea una fila** con esos valores, así que lo cargado por
 * el formulario aparece en la tabla, en el board y en el calendario como cualquier
 * otra fila: no hay una «tabla de respuestas» aparte.
 *
 * Decisiones
 * ----------
 *  - Sin backend: el formulario es una vista más, no una página pública. Compartir
 *    un formulario para que lo llene otra persona necesita servidor y eso queda
 *    fuera del alcance local de la app (está anotado en el informe).
 *  - Los tipos que **calcula la app** (creado el, editado el, ID único) y los que
 *    dependen de archivos o de la verificación no se piden: un formulario no puede
 *    inventar una fecha de creación ni subir bytes sin un selector de archivos que
 *    después descuadraría el bloque multimedia.
 *  - La validación es la misma que la de la tabla (`enlaceDe`): un email sin arroba
 *    o una URL imposible se marcan **antes** de crear la fila, para no dejar basura
 *    que después hay que limpiar a mano.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { PEOPLE } from "@/lib/seed";
import { enlaceDe, progresoDe } from "@/lib/props";
import { cx } from "@/lib/utils";
import type { CellValue, DbRow, Page, Property } from "@/lib/types";

/** Tipos que el formulario no pide: los calcula la app o necesitan adjuntos. */
/**
 * Tipos que no se piden en el formulario: los que calcula la app (creado,
 * editado, id, verificación, botón) y la fórmula, que tampoco se escribe en la
 * fila — se calcula (informe #17).
 */
const NO_SE_PIDEN: Property["type"][] = [
  "creado",
  "editado",
  "id",
  "archivos",
  "verificacion",
  "boton",
  // una columna calculada y un rollup no se piden: no hay celda que guardar
  "formula",
  "rollup",
  // la relación se elige desde la tabla; en el formulario sería un selector de
  // otra base que nadie pidió configurar acá
  "relacion",
  "formula",
];

export default function DbForm({ page, properties, titleProp }: { page: Page; properties: Property[]; titleProp: Property }) {
  const addRow = useStore((s) => s.addRow);
  const [valores, setValores] = useState<Record<string, CellValue>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviada, setEnviada] = useState<{ id: string; titulo: string } | null>(null);

  const campos = useMemo(
    () => properties.filter((p) => p.type === "title" || !NO_SE_PIDEN.includes(p.type)),
    [properties],
  );

  const set = (id: string, valor: CellValue) => {
    setValores((v) => ({ ...v, [id]: valor }));
    setErrores((e) => {
      if (!e[id]) return e;
      const { [id]: _limpio, ...resto } = e;
      return resto;
    });
  };

  /** Valida lo que puede estar mal y devuelve los errores por propiedad. */
  const validar = (): Record<string, string> => {
    const out: Record<string, string> = {};
    const titulo = String(valores[titleProp.id] ?? "").trim();
    if (!titulo) out[titleProp.id] = "Ponele un título";
    for (const prop of campos) {
      const valor = valores[prop.id];
      if (valor === null || valor === undefined || valor === "") continue;
      if (prop.type === "url" || prop.type === "email" || prop.type === "telefono") {
        if (!enlaceDe(prop.type, valor).href) {
          out[prop.id] =
            prop.type === "email"
              ? "No parece un email (falta el @ o el dominio)"
              : prop.type === "telefono"
                ? "El teléfono necesita al menos 6 números"
                : "No parece una dirección web";
        }
      }
    }
    return out;
  };

  const enviar = () => {
    const fallos = validar();
    setErrores(fallos);
    if (Object.keys(fallos).length) return;

    const cells: Record<string, CellValue> = {};
    for (const prop of campos) {
      const valor = valores[prop.id];
      if (valor === undefined) continue;
      cells[prop.id] = typeof valor === "string" ? valor.trim() : valor;
    }
    const id = addRow(page.id, cells);
    if (!id) return;
    setEnviada({ id, titulo: String(cells[titleProp.id] ?? "") || "Sin título" });
    setValores({});
    setErrores({});
  };

  if (enviada) {
    return (
      <div data-form-ok className="rounded-[6px] border border-line bg-surface-hover/40 px-4 py-5">
        <div className="flex items-center gap-2 text-[15px] font-medium text-fg">
          <Icon name="check" size={16} className="text-[#448361]" strokeWidth={2.5} />
          Respuesta guardada
        </div>
        <p className="mt-1 text-[13.5px] text-fg-tenue">
          «{enviada.titulo}» se agregó a la base como una fila más.
        </p>
        <button
          type="button"
          data-form-otra
          onClick={() => setEnviada(null)}
          className="mt-3 h-[28px] rounded-[4px] bg-accent px-2.5 text-[13px] font-medium text-white hover:opacity-90"
        >
          Enviar otra respuesta
        </button>
      </div>
    );
  }

  return (
    <div data-form className="max-w-[560px] rounded-[6px] border border-line px-4 pb-4 pt-3">
      <div className="mb-3 flex items-center gap-2 border-b border-line pb-2 text-[13px] text-fg-tenue">
        <Icon name="form" size={14} />
        <span>
          Este formulario agrega una fila a <strong className="font-medium text-fg/75">{page.title || "la base"}</strong>.
        </span>
      </div>

      <div className="space-y-3">
        {campos.map((prop) => (
          <Campo
            key={prop.id}
            prop={prop}
            valor={valores[prop.id] ?? null}
            error={errores[prop.id] ?? null}
            onChange={(v) => set(prop.id, v)}
          />
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          data-form-enviar
          onClick={enviar}
          className="h-[30px] rounded-[4px] bg-accent px-3 text-[13px] font-medium text-white hover:opacity-90"
        >
          Enviar
        </button>
        <span className="text-[12px] text-fg-tenue">Los campos vacíos no se guardan.</span>
      </div>
    </div>
  );
}

/** Un campo del formulario, con el control que corresponde a su tipo. */
function Campo({
  prop,
  valor,
  error,
  onChange,
}: {
  prop: Property;
  valor: CellValue;
  error: string | null;
  onChange: (v: CellValue) => void;
}) {
  const inputClass = cx(
    "w-full rounded-[4px] border bg-surface px-2 py-1.5 text-[13.5px] text-fg outline-none placeholder:text-fg-tenue",
    error ? "border-[#eb5757]" : "border-line focus:border-accent/60",
  );

  const control = () => {
    switch (prop.type) {
      case "text":
        return (
          <textarea
            rows={3}
            value={String(valor ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={prop.name}
            className={cx(inputClass, "resize-y")}
          />
        );
      case "number":
      case "progreso":
        return (
          <input
            type="number"
            min={prop.type === "progreso" ? 0 : undefined}
            max={prop.type === "progreso" ? 100 : undefined}
            value={valor === null ? "" : String(valor)}
            onChange={(e) => onChange(e.target.value === "" ? null : prop.type === "progreso" ? progresoDe(e.target.value) : Number(e.target.value))}
            placeholder={prop.name}
            className={inputClass}
          />
        );
      case "date":
        return (
          <input
            type="date"
            value={String(valor ?? "")}
            onChange={(e) => onChange(e.target.value || null)}
            className={inputClass}
          />
        );
      case "select":
      case "status":
      case "person":
        return (
          <select
            value={String(valor ?? "")}
            onChange={(e) => onChange(e.target.value || null)}
            className={inputClass}
          >
            <option value="">—</option>
            {(prop.type === "person"
              ? PEOPLE.map((p) => ({ id: p.id, name: p.name }))
              : (prop.options ?? []).map((o) => ({ id: o.id, name: o.name }))
            ).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        );
      case "multiselect": {
        const elegidas = String(valor ?? "").split(",").filter(Boolean);
        return (
          <div className="flex flex-wrap gap-1.5">
            {(prop.options ?? []).map((o) => {
              const activa = elegidas.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  data-form-opcion={o.id}
                  aria-pressed={activa}
                  onClick={() =>
                    onChange(
                      (activa ? elegidas.filter((x) => x !== o.id) : [...elegidas, o.id]).join(",") || null,
                    )
                  }
                  className={cx(
                    "rounded-[4px] border px-2 py-[3px] text-[12.5px]",
                    activa ? "border-accent bg-accent/10 text-accent" : "border-line text-fg/70 hover:bg-surface-hover",
                  )}
                >
                  {o.name}
                </button>
              );
            })}
          </div>
        );
      }
      case "checkbox":
        return (
          <label className="flex items-center gap-2 text-[13.5px] text-fg/75">
            <input
              type="checkbox"
              checked={valor === true}
              onChange={(e) => onChange(e.target.checked || null)}
              className="h-[15px] w-[15px] accent-[rgb(var(--accent))]"
            />
            {prop.name}
          </label>
        );
      default:
        return (
          <input
            type={prop.type === "email" ? "email" : prop.type === "telefono" ? "tel" : "text"}
            value={String(valor ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              prop.type === "url" ? "https://…" : prop.type === "email" ? "nombre@dominio.com" : prop.name
            }
            className={inputClass}
          />
        );
    }
  };

  return (
    <div data-form-campo={prop.id}>
      {prop.type !== "checkbox" && (
        <label className="mb-1 block text-[12.5px] font-medium text-fg-tenue">
          {prop.name}
          {prop.type === "title" && <span className="ml-0.5 text-[#eb5757]">*</span>}
        </label>
      )}
      {control()}
      {error && (
        <p data-form-error={prop.id} className="mt-1 text-[12px] text-[#eb5757]">
          {error}
        </p>
      )}
    </div>
  );
}

/** Filas que este formulario produjo: lo usa la suite para verificar el alta. */
export type { DbRow };
