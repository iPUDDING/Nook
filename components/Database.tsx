"use client";

import { textoFormula } from "@/lib/formulas";
import { aplicarVariables, describirAsignaciones, leerAsignaciones, variablesDe } from "@/lib/botones";
import { useEffect, useMemo, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import { Avatar, MenuItem, MenuSeparator, Pill, Popover } from "./ui";
import FilePreview from "./FilePreview";
import { useStore } from "@/lib/store";
import type {
  BotonAccion,
  CalculoColumna,
  CellValue,
  ColorKey,
  DbRow,
  Page,
  Property,
  PropType,
  SelectOption,
} from "@/lib/types";
import { REPETICIONES, ocurrencias, repeticionValida, textoRepeticion } from "@/lib/repeat";
import { COLOR_KEYS, DARK_PILL, PILL, cx, downloadFile, formatDate, parseFechaEscrita, safeFileName } from "@/lib/utils";
import DbForm from "./DbForm";
import DbChart from "./DbChart";
import { PEOPLE, personById } from "@/lib/seed";
import { ZONAS, finDe, inicioDe, partesDeFecha, textoFecha, valorDeFecha } from "@/lib/fechas";
import { nombreDeMiembro } from "@/lib/miembros";
import { baseACSV, personasParaExportar } from "@/lib/csv";
import {
  enlaceDe,
  fechaCorta,
  formatoId,
  progresoDe,
  textoVerificacion,
  TIPOS_PROPIEDAD,
  FORMATOS_NUMERO,
  agrupable,
  formatearNumero,
  filtrable,
  ordenable,
  valorDe,
  verificacionDe,
} from "@/lib/props";
import { GRANULARIDADES, claveDeValor, gruposDe, type Grupo } from "@/lib/grupos";
import {
  CALCULOS_ROLLUP,
  baseDestino,
  filasRelacionadas,
  textoRelacion,
  textoRollup,
  tituloDeFila,
} from "@/lib/relaciones";
import { ACCIONES, DISPARADORES, describir, propsDeAccion } from "@/lib/automatizaciones";
import { caminoCritico, creariaCiclo, dependenciasDe, diasDeTarea, idsDeDependencias } from "@/lib/dependencias";
import {
  aplicarFiltros,
  necesitaValor,
  operadoresDe,
  OP_TEXTO,
  textoCondicion,
  type OperadorFiltro,
} from "@/lib/filters";

const DARK = false;

/** Icono por tipo de propiedad (se usa en cabecera de tabla y en el peek) */
function propIcon(type: Property["type"]): IconName {
  switch (type) {
    case "select":
    case "status":
    case "multiselect":
      return "list";
    case "person":
    case "creado_por":
    case "editado_por":
      return "user";
    case "date":
      return "calendar";
    case "checkbox":
      return "check";
    case "number":
      return "type";
    case "archivos":
      return "paperclip";
    case "url":
      return "link";
    case "email":
      return "mail";
    case "telefono":
      return "phone";
    case "progreso":
      return "chart";
    case "creado":
    case "editado":
      return "calendar";
    case "id":
      return "hash";
    case "verificacion":
      return "check";
    default:
      return "type";
  }
}

/* -------------------------------------------------------------------------- */
/*  Multiselección                                                            */
/* -------------------------------------------------------------------------- */
function MultiSelectCell({
  page,
  prop,
  row,
  open,
  setOpen,
}: {
  page: Page;
  prop: Property;
  row: DbRow;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const updateCell = useStore((s) => s.updateCell);
  const addSelectOption = useStore((s) => s.addSelectOption);
  const theme = useStore((s) => s.theme);
  const [query, setQuery] = useState("");
  const value = row.cells[prop.id] ?? null;
  const elegidas = opcionesMulti(prop, value);
  const ids = new Set(idsMulti(value));

  const guardar = (siguientes: string[]) =>
    updateCell(page.id, row.id, prop.id, siguientes.length ? siguientes.join(",") : null);

  const alternar = (id: string) => {
    const lista = [...ids];
    guardar(ids.has(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  };

  const crear = () => {
    const name = query.trim();
    if (!name) return;
    const id = addSelectOption(page.id, prop.id, name);
    guardar([...ids, id]);
    setQuery("");
  };

  const opciones = (prop.options ?? []).filter((o) =>
    o.name.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="relative">
      <button
        type="button"
        data-multi-celda={`${row.id}:${prop.id}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="flex min-h-[26px] w-full flex-wrap items-center gap-1 rounded-[3px] px-1 py-[2px] text-left hover:bg-fg/[0.04]"
      >
        {elegidas.length ? (
          elegidas.map((o) => (
            <Pill key={o.id} color={o.color} dark={theme === "dark"}>
              {o.name}
            </Pill>
          ))
        ) : (
          <span className="text-fg/25">—</span>
        )}
      </button>

      <Popover open={open} onClose={() => setOpen(false)} width={230} className="left-0 top-[calc(100%+2px)]">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") crear();
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Buscar o crear…"
          className="mb-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <div className="max-h-[220px] overflow-y-auto">
          {query.trim() && !opciones.some((o) => o.name.toLowerCase() === query.trim().toLowerCase()) && (
            <MenuItem onClick={crear}>Crear «{query.trim()}»</MenuItem>
          )}
          {opciones.map((o) => (
            <button
              key={o.id}
              type="button"
              data-multi-opcion={o.id}
              onClick={() => alternar(o.id)}
              className="menu-item"
            >
              <Pill color={o.color} dark={theme === "dark"}>
                {o.name}
              </Pill>
              {ids.has(o.id) && <Icon name="check" size={13} className="ml-auto text-fg-tenue" />}
            </button>
          ))}
          {elegidas.length > 0 && (
            <>
              <MenuSeparator />
              <MenuItem
                icon={<Icon name="x" size={14} />}
                onClick={() => {
                  guardar([]);
                  setOpen(false);
                }}
              >
                Vaciar
              </MenuItem>
            </>
          )}
          {!opciones.length && !query.trim() && (
            <p className="px-2 py-1 text-[12px] text-fg-tenue">Escribí para crear la primera opción.</p>
          )}
        </div>
      </Popover>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Cálculos del pie de la tabla                                              */
/* -------------------------------------------------------------------------- */

/** Etiquetas cortas para el menú del pie. */
const CALCULO_LABEL: Record<CalculoColumna, string> = {
  contar: "Contar todo",
  llenos: "Contar valores",
  vacios: "Contar vacíos",
  suma: "Suma",
  media: "Media",
  mediana: "Mediana",
  min: "Mínimo",
  max: "Máximo",
  rango: "Rango",
  marcados: "Marcados",
};

/** Qué cálculos tienen sentido en cada tipo de propiedad. */
function calculosPara(tipo: Property["type"]): CalculoColumna[] {
  // la barra de progreso guarda 0–100: se puede promediar y sacar el máximo
  if (tipo === "number" || tipo === "progreso") {
    return ["suma", "media", "mediana", "min", "max", "rango", "contar", "llenos", "vacios"];
  }
  // «marcados» sirve para la casilla y para la verificación (verificado / no)
  if (tipo === "checkbox" || tipo === "verificacion") return ["marcados", "contar", "llenos", "vacios"];
  return ["contar", "llenos", "vacios"];
}

/** Números de una columna, ignorando vacíos y lo que no sea número. */
function numerosDe(prop: Property, rows: DbRow[]): number[] {
  const out: number[] = [];
  for (const row of rows) {
    const v = valorDe(row, prop);
    if (v === null || v === undefined || v === "") continue;
    const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

const fmtNum = (n: number) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);

/**
 * Texto del pie para una columna.
 *
 * Devuelve `null` cuando no hay nada que decir (por ejemplo «suma» en una columna
 * sin números): así el pie no muestra un cero engañoso.
 */
function textoCalculo(calculo: CalculoColumna, prop: Property, rows: DbRow[]): string | null {
  const total = rows.length;
  const llenos = rows.filter((r) => {
    const v = valorDe(r, prop);
    return v !== null && v !== undefined && v !== "" && v !== false;
  }).length;

  switch (calculo) {
    case "contar":
      return `${fmtNum(total)} ${total === 1 ? "fila" : "filas"}`;
    case "llenos":
      return `${fmtNum(llenos)} ${llenos === 1 ? "valor" : "valores"}`;
    case "vacios":
      return `${fmtNum(total - llenos)} ${total - llenos === 1 ? "vacío" : "vacíos"}`;
    case "marcados": {
      // casilla marcada **o** verificación con persona: las dos cuentan acá
      const marcados = rows.filter((r) => {
        const v = r.cells[prop.id];
        return v === true || (typeof v === "string" && v !== "");
      }).length;
      return `${fmtNum(marcados)} de ${fmtNum(total)}`;
    }
    default: {
      const nums = numerosDe(prop, rows);
      if (!nums.length) return null;
      const suma = nums.reduce((a, b) => a + b, 0);
      const orden = [...nums].sort((a, b) => a - b);
      const medio = Math.floor(orden.length / 2);
      switch (calculo) {
        case "suma":
          return fmtNum(suma);
        case "media":
          return fmtNum(suma / nums.length);
        case "mediana":
          return fmtNum(
            orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2,
          );
        case "min":
          return fmtNum(orden[0]);
        case "max":
          return fmtNum(orden[orden.length - 1]);
        case "rango":
          return fmtNum(orden[orden.length - 1] - orden[0]);
        default:
          return null;
      }
    }
  }
}

/**
 * Valor de una propiedad como texto plano, para la vista Feed (sólo lectura).
 *
 * Las fórmulas se evalúan si se pasan las propiedades de la base; sin ellas se
 * muestra la expresión, que es lo único honesto que se puede decir sin contexto.
 */
function valorTexto(
  prop: Property,
  row: DbRow,
  props?: Property[],
  pages?: Record<string, Page>,
  /** filas de la base, para traducir los ids de una dependencia (informe #27) */
  filas?: DbRow[],
): string | null {
  if (prop.type === "formula") {
    if (!props) return prop.formula ? `= ${prop.formula}` : null;
    return textoFormula(prop, { row, props, pages }) || null;
  }
  if (prop.type === "rollup") {
    if (!props || !pages) return null;
    return textoRollup(prop, { row, props, pages }) || null;
  }
  if (prop.type === "relacion") {
    if (!pages) return null;
    return textoRelacion(prop, row.cells[prop.id], pages) || null;
  }
  /**
   * Dependencias (informe #27): la celda guarda ids de filas de **esta** base, así
   * que el texto se arma con las filas que ya están a mano. Sin base (un contexto
   * que sólo pasa propiedades, como el aviso de un botón) se muestra vacío antes
   * que un id crudo.
   */
  if (prop.type === "depende_de") {
    if (!filas) return null;
    const nombres = idsDeDependencias(row.cells[prop.id])
      .map((id) => filas.find((r) => r.id === id))
      .filter((r): r is DbRow => !!r)
      .map((r) => String(r.cells[props?.find((x) => x.type === "title")?.id ?? "title"] ?? "").trim())
      .filter(Boolean);
    return nombres.length ? nombres.join(", ") : null;
  }
  // los tipos derivados (creado / editado) no tienen celda: el valor sale de la fila
  const v = valorDe(row, prop);
  if (v === null || v === undefined || v === "" || v === false) return null;
  switch (prop.type) {
    case "checkbox":
      return v === true ? "Sí" : null;
    case "date":
      // con rango, con hora y con zona: el texto que el usuario ve (informe #60)
      return textoFecha(String(v), { rango: prop.rango, hora: prop.hora, zona: prop.zona }) || formatDate(String(v));
    case "creado_por":
    case "editado_por":
      return nombreDeMiembro(String(v));
    case "number":
      return formatearNumero(v, prop.numberFormat ?? "numero");
    case "person":
      return personById(String(v))?.name ?? null;
    case "select":
    case "status":
      return prop.options?.find((o) => o.id === v)?.name ?? null;
    case "multiselect": {
      const nombres = opcionesMulti(prop, v).map((o) => o.name);
      return nombres.length ? nombres.join(", ") : null;
    }
    /**
     * En la vista Feed (y en cualquier lugar sin acceso al almacén) un adjunto se
     * cuenta: los nombres viven en `files`, no en la celda, y traerlos acá
     * obligaría a que este formateador dependiera del store.
     */
    case "archivos": {
      const cuantos = idsMulti(v).length;
      return cuantos ? `${cuantos} ${cuantos === 1 ? "archivo" : "archivos"}` : null;
    }
    case "progreso": {
      const n = progresoDe(v);
      return n === null ? null : `${n} %`;
    }

    case "verificacion": {
      const ver = verificacionDe(v);
      if (!ver) return null;
      return `${personById(ver.personaId)?.name ?? "Alguien"}, ${formatDate(ver.fecha)}`;
    }
    default:
      // `url`, `email`, `telefono`, `id` y los derivados se muestran tal cual
      return String(v);
  }
}

/* -------------------------------------------------------------------------- */
/*  Celda genérica                                                             */
/* -------------------------------------------------------------------------- */
function optionOf(prop: Property, value: CellValue) {
  return prop.options?.find((o) => o.id === value) ?? null;
}

/** Ids elegidos en una celda de multiselección (se guardan separados por coma). */
function idsMulti(value: CellValue): string[] {
  if (typeof value !== "string" || !value) return [];
  return value.split(",").map((x) => x.trim()).filter(Boolean);
}

/** Opciones elegidas, en el orden en que están definidas en la propiedad. */
function opcionesMulti(prop: Property, value: CellValue): SelectOption[] {
  const ids = new Set(idsMulti(value));
  return (prop.options ?? []).filter((o) => ids.has(o.id));
}

/**
 * Celda de adjuntos.
 *
 * La celda guarda **ids** (separados por coma, como la multiselección): los bytes
 * están en IndexedDB y su ficha en `files`. Consecuencias que conviene tener
 * presentes:
 *  - subir el mismo archivo a dos filas no lo duplica, pero sí crea dos fichas
 *    distintas (cada carga es un archivo nuevo, como en cualquier gestor);
 *  - borrar un chip no borra el archivo de *Archivos*: la fila deja de
 *    referenciarlo y el adjunto sigue disponible;
 *  - si el id no tiene ficha (respaldo restaurado sin ese adjunto), el chip queda
 *    marcado como «falta» en vez de desaparecer en silencio.
 */
function ArchivosCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const addFile = useStore((s) => s.addFile);
  const files = useStore((s) => s.files);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [visor, setVisor] = useState<string | null>(null);

  const ids = idsMulti(row.cells[prop.id]);
  const guardar = (siguientes: string[]) =>
    updateCell(page.id, row.id, prop.id, siguientes.length ? siguientes.join(",") : null);

  const elegir = async (lista: FileList | null) => {
    const elegidos = [...(lista ?? [])];
    if (input.current) input.current.value = ""; // permite volver a elegir el mismo archivo
    if (!elegidos.length) return;
    setError(null);
    const nuevos: string[] = [];
    for (const archivo of elegidos) {
      const subido = await addFile(archivo, null);
      if (subido.ok && subido.file) nuevos.push(subido.file.id);
      else setError(subido.error ?? "No se pudo agregar el archivo.");
    }
    if (nuevos.length) guardar([...ids, ...nuevos]);
  };

  return (
    <div data-archivos-celda={`${row.id}:${prop.id}`} className="flex flex-wrap items-center gap-1">
      {ids.map((id) => {
        const ficha = files.find((f) => f.id === id);
        return (
          <span
            key={id}
            data-archivo-chip={id}
            className={cx(
              "flex max-w-[168px] items-center gap-1 rounded-[3px] border px-1 py-[1px] text-[12px]",
              ficha ? "border-line bg-surface-hover/60 text-fg/75" : "border-red-300/60 text-red-500",
            )}
          >
            <button
              type="button"
              title={ficha ? `${ficha.name} · abrir` : "El archivo no está en este dispositivo"}
              onClick={(e) => {
                e.stopPropagation();
                if (ficha) setVisor(id);
              }}
              className="flex min-w-0 items-center gap-1 hover:underline"
            >
              <Icon name="paperclip" size={11} className="shrink-0 opacity-60" />
              <span className="truncate">{ficha?.name ?? "falta"}</span>
            </button>
            <button
              type="button"
              data-archivo-quitar={id}
              aria-label={`Quitar ${ficha?.name ?? "archivo"}`}
              title="Quitar de la fila (no borra el archivo)"
              onClick={(e) => {
                e.stopPropagation();
                guardar(ids.filter((x) => x !== id));
              }}
              className="shrink-0 rounded-[2px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg"
            >
              <Icon name="x" size={10} />
            </button>
          </span>
        );
      })}

      <button
        type="button"
        data-archivo-add
        onClick={(e) => {
          e.stopPropagation();
          input.current?.click();
        }}
        title="Adjuntar archivos"
        className="flex h-[22px] items-center gap-1 rounded-[3px] px-1 text-[12px] text-fg-tenue hover:bg-fg/[0.05] hover:text-fg/70"
      >
        <Icon name="plus" size={11} />
        {ids.length === 0 && <span>Adjuntar</span>}
      </button>

      {error && (
        <span data-archivo-error className="text-[11px] text-red-500">
          {error}
        </span>
      )}

      <input
        ref={input}
        data-archivo-input
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void elegir(e.target.files)}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />

      {visor && <FilePreview fileId={visor} onClose={() => setVisor(null)} />}
    </div>
  );
}

function SelectCell({
  page,
  prop,
  row,
  open,
  setOpen,
}: {
  page: Page;
  prop: Property;
  row: DbRow;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const updateCell = useStore((s) => s.updateCell);
  const addSelectOption = useStore((s) => s.addSelectOption);
  const [query, setQuery] = useState("");
  const value = row.cells[prop.id] ?? null;
  const current = optionOf(prop, value);
  const theme = useStore((s) => s.theme);

  const create = () => {
    const name = query.trim();
    if (!name) return;
    const id = addSelectOption(page.id, prop.id, name);
    updateCell(page.id, row.id, prop.id, id);
    setQuery("");
    setOpen(false);
  };

  const options = (prop.options ?? []).filter((o) => o.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="flex h-[26px] w-full items-center rounded-[3px] px-1 text-left hover:bg-fg/[0.04]"
      >
        {current ? (
          <Pill color={current.color} dark={theme === "dark"}>
            {current.name}
          </Pill>
        ) : (
          <span className="text-fg/25">—</span>
        )}
      </button>

      <Popover open={open} onClose={() => setOpen(false)} width={230} className="left-0 top-[calc(100%+2px)]">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") create();
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={prop.type === "status" ? "Cambiar estado…" : "Buscar o crear…"}
          className="mb-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <div className="max-h-[220px] overflow-y-auto">
          {query.trim() && !options.some((o) => o.name.toLowerCase() === query.trim().toLowerCase()) && (
            <MenuItem onClick={create}>Crear «{query.trim()}»</MenuItem>
          )}
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                updateCell(page.id, row.id, prop.id, value === o.id ? null : o.id);
                setOpen(false);
              }}
              className="menu-item"
            >
              <Pill color={o.color} dark={theme === "dark"}>
                {o.name}
              </Pill>
              {value === o.id && <Icon name="check" size={13} className="ml-auto text-fg-tenue" />}
            </button>
          ))}
          {value !== null && (
            <>
              <MenuSeparator />
              <MenuItem
                icon={<Icon name="x" size={14} />}
                onClick={() => {
                  updateCell(page.id, row.id, prop.id, null);
                  setOpen(false);
                }}
              >
                Vaciar
              </MenuItem>
            </>
          )}
        </div>
      </Popover>
    </div>
  );
}

/**
 * Celda de fecha.
 *
 * Antes era un `<input type="date">` invisible encima del texto: bonito, pero
 * obligaba a pasar por el selector del sistema. Lo que se pide afuera es poder
 * **tipear la fecha** y que la celda la entienda («editing dates feels terrible,
 * I wish I could type the date and have the cell auto-format it», r/Notion).
 *
 * Ahora la celda se abre como campo de texto: se escribe `18/11/2026`, `18-11-26`
 * o `2026-11-18` y se guarda normalizada. El botón del calendario sigue abriendo
 * el selector nativo (`showPicker`), que es lo cómodo para elegir a ojo.
 */
function DateCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const theme = useStore((s) => s.theme);
  const valor = (row.cells[prop.id] as string) ?? "";
  const partes = partesDeFecha(valor);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [borradorFin, setBorradorFin] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const nativo = useRef<HTMLInputElement | null>(null);
  const interpretada = borrador.trim() ? parseFechaEscrita(borrador) : null;
  const interpretadaFin = borradorFin.trim() ? parseFechaEscrita(borradorFin) : null;
  const invalida = editando && borrador.trim() !== "" && interpretada === null;
  const invalidaFin = editando && prop.rango && borradorFin.trim() !== "" && interpretadaFin === null;

  const cerrar = () => {
    setEditando(false);
    setBorrador("");
    setBorradorFin("");
  };

  /**
   * Guardar (informe #60).
   *
   * El valor se rearma con `valorDeFecha`: un rango guarda `desde/hasta` y una
   * propiedad con hora guarda `…THH:mm`. Si el rango viene al revés —fin antes que
   * inicio— se dan vuelta en vez de guardar un intervalo imposible.
   */
  const guardar = () => {
    const desde = borrador.trim() ? parseFechaEscrita(borrador) : null;
    if (borrador.trim() && !desde) return; // se queda abierto y marcado
    if (prop.rango && borradorFin.trim() && !interpretadaFin) return;
    if (!desde) {
      updateCell(page.id, row.id, prop.id, null);
      cerrar();
      return;
    }
    const finEscrito = interpretadaFin ?? "";
    // un rango al revés se da vuelta: «del 29 al 21» es «del 21 al 29»
    const hasta = finEscrito && desde && finEscrito < desde ? desde : finEscrito;
    const desdeFinal = finEscrito && desde && finEscrito < desde ? finEscrito : desde;
    updateCell(
      page.id,
      row.id,
      prop.id,
      valorDeFecha({ desde: desdeFinal, hasta, hora: horaInicio, horaFin }, !!prop.rango, !!prop.hora),
    );
    cerrar();
  };

  const abrirSelector = () => {
    const input = nativo.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      // sin gesto de usuario o navegador sin `showPicker`: el input nativo sigue
      // ahí y sigue funcionando al tocarlo, no se pierde la función
      input.focus();
    }
  };

  const texto = textoFecha(valor, { rango: prop.rango, hora: prop.hora, zona: prop.zona });

  return (
    <div
      data-fecha-celda={`${row.id}:${prop.id}`}
      className="relative flex h-[26px] items-center gap-1 rounded-[3px] px-1 hover:bg-fg/[0.04]"
    >
      {editando ? (
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <input
            data-fecha-input
            data-fecha-invalida={invalida ? "" : undefined}
            autoFocus
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
            onBlur={() => {
              // con rango, el foco pasa al segundo campo: no se cierra en el salto
              if (!prop.rango) guardar();
            }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                guardar();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                cerrar();
              }
            }}
            placeholder={prop.rango ? "desde 18/11/2026" : "18/11/2026"}
            aria-label={`${prop.name} de ${tituloDeFila(page, row)}`}
            className={cx(
              "w-full min-w-0 rounded-[3px] border bg-transparent px-1 text-[13px] outline-none",
              invalida ? "border-[#eb5757] text-[#eb5757]" : "border-accent/50 text-fg",
            )}
          />
          {prop.rango && (
            <input
              data-fecha-hasta
              data-fecha-invalida={invalidaFin ? "" : undefined}
              value={borradorFin}
              onChange={(e) => setBorradorFin(e.target.value)}
              onBlur={guardar}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  guardar();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  cerrar();
                }
              }}
              placeholder="hasta"
              aria-label={`${prop.name} (hasta) de ${tituloDeFila(page, row)}`}
              className={cx(
                "w-full min-w-0 rounded-[3px] border bg-transparent px-1 text-[13px] outline-none",
                invalidaFin ? "border-[#eb5757] text-[#eb5757]" : "border-accent/50 text-fg",
              )}
            />
          )}
          {prop.hora && (
            <>
              <input
                data-fecha-hora
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                onBlur={guardar}
                onClick={(e) => e.stopPropagation()}
                className="w-[62px] shrink-0 rounded-[3px] border border-accent/50 bg-transparent px-0.5 text-[12px] text-fg outline-none"
              />
              {prop.rango && (
                <input
                  data-fecha-hora-fin
                  type="time"
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  onBlur={guardar}
                  onClick={(e) => e.stopPropagation()}
                  className="w-[62px] shrink-0 rounded-[3px] border border-accent/50 bg-transparent px-0.5 text-[12px] text-fg outline-none"
                />
              )}
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          data-fecha-abrir
          onClick={(e) => {
            e.stopPropagation();
            setBorrador(partes.desde);
            setBorradorFin(partes.hasta);
            setHoraInicio(partes.hora);
            setHoraFin(partes.horaFin);
            setEditando(true);
          }}
          className="flex min-w-0 flex-1 items-center gap-1 text-left"
          title={
            prop.rango
              ? "Escribí el rango (18/11/2026 - 22/11/2026) o usá el calendario"
              : "Escribí la fecha (18/11/2026) o usá el calendario"
          }
        >
          <span className={cx("truncate text-[13px]", valor ? "text-fg/80" : "text-fg/25")}>
            {valor ? texto || formatDate(valor) : "—"}
          </span>
        </button>
      )}
      <button
        type="button"
        data-fecha-picker
        onClick={(e) => {
          e.stopPropagation();
          abrirSelector();
        }}
        aria-label={`Elegir ${prop.name} en el calendario`}
        className="shrink-0 text-fg-tenue hover:text-fg/70"
      >
        <Icon name="calendar" size={12} />
      </button>
      <input
        ref={nativo}
        type="date"
        value={partes.desde}
        tabIndex={-1}
        onChange={(e) => {
          const elegida = e.target.value || null;
          if (!elegida) {
            updateCell(page.id, row.id, prop.id, null);
            return;
          }
          const hasta = prop.rango ? partes.hasta : "";
          updateCell(
            page.id,
            row.id,
            prop.id,
            valorDeFecha({ desde: elegida, hasta, hora: partes.hora, horaFin: partes.horaFin }, !!prop.rango, !!prop.hora),
          );
        }}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        style={{ colorScheme: theme === "dark" ? "dark" : "light" }}
        aria-hidden
      />
    </div>
  );
}

/**
 * «Creado por» y «editado por» (informe #28): un chip de persona **de sólo
 * lectura**. El dato lo escriben las acciones de la fila, no se elige con el mouse;
 * si se pudiera editar, dejaría de decir quién la creó.
 */
function MiembroCell({ prop, row }: { prop: Property; row: DbRow }) {
  const members = useStore((s) => s.members);
  const id = String(valorDe(row, prop) ?? "");
  const miembro = members.find((m) => m.id === id) ?? personById(id);
  const nombre = miembro?.name ?? "—";
  return (
    <div
      data-miembro-celda={`${row.id}:${prop.id}`}
      className="flex h-[26px] w-full items-center gap-1.5 rounded-[3px] px-1"
      title={nombre}
    >
      <Avatar person={miembro} size={18} />
      <span className="truncate text-[13px] text-fg/80">{nombre}</span>
    </div>
  );
}

function PersonCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const [open, setOpen] = useState(false);
  const value = row.cells[prop.id] as string | null;
  const person = value ? personById(value) : undefined;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="flex h-[26px] w-full items-center gap-1.5 rounded-[3px] px-1 text-left hover:bg-fg/[0.04]"
      >
        <Avatar person={person} size={18} />
        {person ? <span className="truncate text-[13px] text-fg/80">{person.name}</span> : <span className="text-fg/25">—</span>}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width={220}>
        {PEOPLE.map((p) => (
          <MenuItem
            key={p.id}
            icon={<Avatar person={p} size={18} />}
            onClick={() => {
              updateCell(page.id, row.id, prop.id, value === p.id ? null : p.id);
              setOpen(false);
            }}
          >
            {p.name}
            {value === p.id && <Icon name="check" size={13} className="ml-auto text-fg-tenue" />}
          </MenuItem>
        ))}
      </Popover>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Enlaces: URL, email y teléfono                                            */
/* -------------------------------------------------------------------------- */

/**
 * Celda de enlace.
 *
 * Se guarda **texto** y el `href` se arma al dibujar (`enlaceDe`): así lo que hay
 * en el documento es texto plano y un `javascript:` es texto, no un enlace. Si lo
 * escrito no es un enlace válido se muestra subrayado con puntos y sin `href`, en
 * vez de esconderlo (escribir mal una URL no puede parecer «celda vacía»).
 */
function LinkCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const valor = row.cells[prop.id];
  const enlace = enlaceDe(prop.type, valor);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");

  const abrir = () => {
    setBorrador(enlace.texto);
    setEditando(true);
  };

  const guardar = () => {
    const texto = borrador.trim().slice(0, 500);
    updateCell(page.id, row.id, prop.id, texto || null);
    setEditando(false);
  };

  if (editando) {
    return (
      <input
        data-enlace-input
        autoFocus
        value={borrador}
        onChange={(e) => setBorrador(e.target.value)}
        onBlur={guardar}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            guardar();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setEditando(false);
          }
        }}
        placeholder={prop.type === "email" ? "nombre@dominio.com" : prop.type === "telefono" ? "+54 11 5555-5555" : "https://…"}
        aria-label={`${prop.name} de ${tituloDeFila(page, row)}`}
        className="h-[26px] w-full rounded-[3px] border border-accent/50 bg-transparent px-1 text-[13px] text-fg outline-none"
      />
    );
  }

  return (
    <div
      data-enlace-celda={`${row.id}:${prop.id}`}
      data-enlace-valido={enlace.href ? "" : undefined}
      className="group/enlace flex h-[26px] items-center gap-1 rounded-[3px] px-1 hover:bg-fg/[0.04]"
    >
      {enlace.href ? (
        <a
          data-enlace
          href={enlace.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="min-w-0 flex-1 truncate text-[13px] text-accent underline decoration-accent/40 underline-offset-2"
          title={enlace.texto}
        >
          {enlace.texto}
        </a>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            abrir();
          }}
          className="min-w-0 flex-1 truncate text-left text-[13px] text-fg/70 underline decoration-fg/25 decoration-dotted underline-offset-2"
          title={enlace.texto ? "No parece un enlace válido" : "Vacío"}
        >
          {enlace.texto || "—"}
        </button>
      )}
      <button
        type="button"
        data-enlace-editar
        onClick={(e) => {
          e.stopPropagation();
          abrir();
        }}
        aria-label={`Editar ${prop.name}`}
        className="shrink-0 text-fg/0 transition-colors group-hover/enlace:text-fg-tenue hover:!text-fg/80"
      >
        <Icon name="type" size={12} />
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Barra de progreso                                                         */
/* -------------------------------------------------------------------------- */

function ProgresoCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const n = progresoDe(row.cells[prop.id]);

  return (
    <div
      data-progreso-celda={`${row.id}:${prop.id}`}
      data-valor={n === null ? "" : String(n)}
      className="flex h-[26px] items-center gap-1.5 px-1"
    >
      <div className="h-[6px] min-w-0 flex-1 overflow-hidden rounded-full bg-fg/10" aria-hidden>
        <div
          data-progreso-barra
          className="h-full rounded-full bg-accent transition-[width] duration-150"
          style={{ width: `${n ?? 0}%` }}
        />
      </div>
      <input
        data-progreso-input
        type="number"
        min={0}
        max={100}
        value={n === null ? "" : n}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const crudo = e.target.value;
          // se acota en el acto: una barra no puede pasar de 100 ni ir a negativo
          updateCell(page.id, row.id, prop.id, crudo === "" ? null : progresoDe(crudo));
        }}
        aria-label={`${prop.name} de ${tituloDeFila(page, row)}`}
        className="h-[22px] w-[42px] shrink-0 rounded-[3px] bg-transparent px-0.5 text-right text-[12px] tabular-nums text-fg/70 outline-none hover:bg-fg/[0.04] focus:bg-fg/[0.04]"
      />
      <span className="shrink-0 text-[11.5px] text-fg-tenue">%</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Verificación con responsable                                              */
/* -------------------------------------------------------------------------- */

/**
 * Verificación: quién la dio por buena y cuándo.
 
 * La celda guarda `personaId|fecha` (ver `lib/props.ts`). El botón del tilde abre
 * la lista de miembros; elegir uno verifica a su nombre con la fecha de hoy y
 * elegir el mismo de nuevo quita la verificación.
 */
/**
 * Celda de la propiedad Botón (informe #18, primera tajada).
 *
 * La celda no guarda nada: la acción vive en la propiedad. Abrir un enlace o una
 * página desde la fila, sin automatizaciones ni variables —eso es el resto del
 * ítem #18 y necesita un motor de acciones que hoy no existe.
 *
 * Sin acción configurada el botón **no finge**: dice «Configurar» y abre el
 * formulario, porque un botón que no hace nada es peor que uno que no está.
 */
/**
 * Celda de una columna calculada (informe #17).
 *
 * Se muestra en gris cuando el resultado es un error (`#…`): el error está en la
 * fórmula, no en la fila, y tiene que verse sin abrir nada. Al pasar el mouse se
 * lee el mensaje completo, y el botón de la derecha abre el editor de la fórmula
 * —también desde acá, porque el problema se descubre mirando la tabla—.
 */
function FormulaCell({
  prop,
  row,
  props,
  pages,
}: {
  prop: Property;
  row: DbRow;
  props: Property[];
  pages?: Record<string, Page>;
}) {
  const setUI = useStore((s) => s.setUI);
  const texto = textoFormula(prop, { row, props, pages });
  const esError = texto.startsWith("#");
  return (
    <span className="flex w-full items-center gap-1">
      <span
        data-formula-valor
        data-formula-prop={prop.id}
        title={esError ? texto.slice(1) : prop.formula ?? ""}
        className={cx(
          "min-w-0 flex-1 truncate text-[13.5px] tabular-nums",
          esError ? "text-[#eb5757]" : "text-fg/85",
        )}
      >
        {texto || "—"}
      </span>
      <button
        type="button"
        data-formula-editar={prop.id}
        aria-label={`Editar la fórmula de ${prop.name}`}
        title={prop.formula ? `= ${prop.formula}` : "Sin fórmula"}
        onClick={(e) => {
          e.stopPropagation();
          setUI({ formulaEdit: prop.id });
        }}
        className="flex h-[18px] w-[16px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/row:opacity-100"
      >
        <Icon name="math" size={11} />
      </button>
    </span>
  );
}

function BotonCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const setAccionBoton = useStore((s) => s.setAccionBoton);
  const addRow = useStore((s) => s.addRow);
  const createPage = useStore((s) => s.createPage);
  const selectPage = useStore((s) => s.selectPage);
  const pages = useStore((s) => s.pages);
  const updateCell = useStore((s) => s.updateCell);
  const agregarAviso = useStore((s) => s.agregarAviso);
  const props = page.database?.properties ?? [];
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<BotonAccion["tipo"]>(prop.accion?.tipo ?? "url");
  const [valor, setValor] = useState(prop.accion?.valor ?? "");
  /**
   * El panel se posiciona **fijo** en coordenadas de la ventana.
   *
   * Dentro de la celda quedaría recortado por el contenedor con scroll horizontal
   * de la tabla (a la derecha o abajo se veía cortado, y con la fila cerca del
   * borde no se podía ni tocar el campo).
   */
  const [aviso, setAviso] = useState("");
  const [pos, setPos] = useState({ left: 0, top: 0 });

  /**
   * Guardar la acción. Una URL que no se puede abrir **no se guarda**: dejar un
   * botón con un destino inválido es peor que no tenerlo, porque parece que
   * funciona hasta que alguien lo aprieta.
   */
  const guardarAccion = () => {
    if (tipo === "url" && !enlaceDe("url", valor).href) {
      setAviso("Ese texto no es un enlace: escribí un dominio, por ejemplo ejemplo.com/informe.");
      return;
    }
    if (!valor.trim() && tipo !== "crear_pagina") {
      setAviso(tipo === "crear_fila" ? "Elegí la base." : "Elegí una página.");
      return;
    }
    setAccionBoton(page.id, prop.id, { tipo, valor });
    setAviso("");
    setAbierto(false);
  };
  const abrirPanel = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos({
      left: Math.min(r.left, window.innerWidth - 250),
      top: Math.min(r.bottom + 4, window.innerHeight - 190),
    });
    setAbierto(true);
  };

  const accion = prop.accion;
  const destino = accion?.tipo === "pagina" ? pages[accion.valor] : undefined;
  const href = accion?.tipo === "url" ? enlaceDe("url", accion.valor).href : null;
  const [hecho, setHecho] = useState<string | null>(null);

  /**
   * Lo que hace el botón de la fila (informe #18).
   *
   * Además de abrir, puede **crear**: una fila en otra base o una página hija con
   * el título de esta fila. Las dos cosas son aditivas —nada se borra ni se pisa—
   * y quedan a la vista con un aviso corto al lado del botón.
   */
  const disparar = (e: React.MouseEvent<HTMLElement>) => {
    if (!accion) {
      abrirPanel(e);
      return;
    }
    if (accion.tipo === "pagina") return selectPage(accion.valor);
    if (accion.tipo === "url") {
      if (href) window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (accion.tipo === "crear_fila") {
      if (!pages[accion.valor]?.database) return setHecho("La base ya no existe");
      addRow(accion.valor);
      return setHecho("Fila agregada");
    }
    /**
     * Escritura en la propia fila (informe #18): `Propiedad=valor` por línea, con
     * `{{Otra propiedad}}` adentro del valor. Es lo que hace útil un botón en una
     * tabla — «Aprobar» deja el estado y la fecha— sin abrir un lenguaje de reglas,
     * que ya son las automatizaciones (#19).
     */
    if (accion.tipo === "editar_fila") {
      const { asignaciones, errores } = leerAsignaciones(accion.valor, props, row);
      for (const a of asignaciones) updateCell(page.id, row.id, a.propId, a.valor);
      if (errores.length) return setHecho(errores[0]);
      if (!asignaciones.length) return setHecho("El botón no tiene nada que escribir");
      return setHecho(describirAsignaciones(asignaciones, props));
    }
    if (accion.tipo === "avisar") {
      const texto = aplicarVariables(accion.valor, props, row).trim();
      if (!texto) return setHecho("El aviso está vacío");
      agregarAviso(page.id, texto, row.id);
      return setHecho("Aviso dejado");
    }
    // crear_pagina: con el título de la fila, dentro de `valor` (vacío = raíz)
    const titulo = tituloDeFila(page, row);
    const id = createPage(accion.valor || null, { title: titulo });
    selectPage(id);
    setHecho("Página creada");
  };

  const etiqueta =
    accion?.tipo === "pagina"
      ? destino?.title ?? "Página borrada"
      : accion?.tipo === "crear_fila"
        ? prop.name
        : accion?.tipo === "editar_fila" || accion?.tipo === "avisar"
          ? prop.name
          : accion?.tipo === "crear_pagina"
          ? prop.name
          : accion
            ? prop.name
            : "Configurar";

  return (
    <div className="relative">
      <button
        type="button"
        data-boton={prop.id}
        data-boton-configurado={accion ? "" : undefined}
        onClick={disparar}
        title={accion ? (accion.tipo === "url" ? accion.valor : `Abrir «${destino?.title ?? "—"}»`) : "Elegir qué hace este botón"}
        className={cx(
          "flex h-[26px] max-w-full items-center gap-1.5 rounded-[4px] border px-2 text-[12.5px]",
          accion
            ? "border-line bg-surface text-fg/75 hover:bg-surface-hover hover:text-fg"
            : "border-dashed border-line/80 text-fg-tenue hover:text-fg-tenue",
        )}
      >
        <Icon name={accion?.tipo === "pagina" ? "file" : "link"} size={12} className="shrink-0 opacity-70" />
        <span className="truncate">{etiqueta}</span>
      </button>
      {hecho && (
        <span data-boton-hecho className="ml-1 text-[11.5px] text-fg-tenue">
          {hecho}
        </span>
      )}
      {accion && (
        <button
          type="button"
          data-boton-editar={prop.id}
          aria-label="Configurar el botón"
          onClick={(e) => {
            if (abierto) {
              setAbierto(false);
              return;
            }
            setTipo(accion.tipo);
            setValor(accion.valor);
            abrirPanel(e);
          }}
          className="absolute -right-[18px] top-1/2 flex h-[18px] w-[18px] -translate-y-1/2 items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-fg/70"
        >
          <Icon name="dots" size={12} />
        </button>
      )}

      {abierto && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAbierto(false)} />
          <div
            data-boton-panel
            /**
             * Escape cierra el panel. Sin esto, el único modo de salir era acertarle
             * al fondo, y el fondo está **detrás** del panel: quien escribía en el
             * campo se quedaba encerrado hasta guardar.
             */
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setAbierto(false);
              }
            }}
            style={{ left: pos.left, top: pos.top }}
            className="pop-in fixed z-50 w-[236px] rounded-[6px] border border-line bg-surface-pop p-2 shadow-menu"
          >
            <div className="mb-1.5 flex flex-wrap items-center gap-[1px] rounded-[4px] border border-line p-[1px]">
              {(["url", "pagina", "crear_fila", "crear_pagina", "editar_fila", "avisar"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  data-boton-tipo={t}
                  aria-pressed={tipo === t}
                  onClick={() => {
                    setTipo(t);
                    setAviso("");
                  }}
                  className={cx(
                    "flex-1 rounded-[3px] py-[3px] text-[12px]",
                    tipo === t ? "bg-accent text-white" : "text-fg-tenue hover:bg-surface-hover",
                  )}
                >
                  {t === "url"
                    ? "Enlace"
                    : t === "pagina"
                      ? "Página"
                      : t === "crear_fila"
                        ? "Nueva fila"
                        : t === "crear_pagina"
                          ? "Nueva página"
                          : t === "editar_fila"
                            ? "Escribir"
                            : "Avisar"}
                </button>
              ))}
            </div>
            {tipo === "editar_fila" ? (
              <>
                <textarea
                  data-boton-valor
                  autoFocus
                  value={valor}
                  onChange={(e) => {
                    setValor(e.target.value);
                    setAviso("");
                  }}
                  rows={3}
                  placeholder={"Estado=Listo\nVence=hoy\nResponsable={{Responsable}}"}
                  className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1 font-mono text-[11.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
                />
                <p className="mt-1 text-[11px] leading-[1.35] text-fg-tenue">
                  Una por línea: <code>Propiedad=valor</code>. Se puede usar{" "}
                  <code>{"{{Otra propiedad}}"}</code>, <code>hoy</code> y <code>mañana</code>.
                </p>
                {variablesDe(valor, props)
                  .filter((v) => !v.existe)
                  .map((v) => (
                    <p key={v.nombre} data-boton-variable-mala className="text-[11px] text-[#eb5757]">
                      No hay ninguna propiedad «{v.nombre}»
                    </p>
                  ))}
              </>
            ) : tipo === "avisar" ? (
              <>
                <textarea
                  data-boton-valor
                  autoFocus
                  value={valor}
                  onChange={(e) => {
                    setValor(e.target.value);
                    setAviso("");
                  }}
                  rows={2}
                  placeholder={"Se aprobó {{Tarea}}"}
                  className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
                />
                <p className="mt-1 text-[11px] leading-[1.35] text-fg-tenue">
                  El aviso queda en la bandeja de entrada, con la fecha. Se puede usar{" "}
                  <code>{"{{Propiedad}}"}</code>.
                </p>
              </>
            ) : tipo === "url" ? (
              <input
                data-boton-valor
                autoFocus
                value={valor}
                onChange={(e) => {
                  setValor(e.target.value);
                  setAviso("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") guardarAccion();
                  if (e.key === "Escape") setAbierto(false);
                }}
                placeholder="ejemplo.com/informe"
                className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
              />
            ) : tipo === "crear_fila" ? (
              <select
                data-boton-base
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-fg outline-none"
              >
                <option value="">Elegí la base…</option>
                {Object.values(pages)
                  .filter((p) => p.database && !p.trashed)
                  .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title || "Sin título"}
                    </option>
                  ))}
              </select>
            ) : tipo === "crear_pagina" ? (
              <select
                data-boton-pagina
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-fg outline-none"
              >
                <option value="">En la raíz (con el título de la fila)</option>
                {Object.values(pages)
                  .filter((p) => !p.trashed && !p.database)
                  .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es"))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      dentro de «{p.title || "Sin título"}»
                    </option>
                  ))}
              </select>
            ) : (
              <select
                data-boton-pagina
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-fg outline-none"
              >
                <option value="">Elegí una página…</option>
                {Object.values(pages)
                  .filter((p) => !p.trashed && !p.database)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title || "Sin título"}
                    </option>
                  ))}
              </select>
            )}
            {aviso && (
              <p data-boton-aviso className="mt-1.5 text-[11.5px] leading-[1.4] text-[#eb5757]">
                {aviso}
              </p>
            )}
            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                type="button"
                data-boton-guardar
                disabled={!valor.trim()}
                onClick={guardarAccion}
                className="h-[24px] rounded-[4px] bg-accent px-2 text-[12px] font-medium text-white disabled:opacity-40"
              >
                Guardar
              </button>
              {accion && (
                <button
                  type="button"
                  data-boton-quitar
                  onClick={() => {
                    setAccionBoton(page.id, prop.id, null);
                    setAbierto(false);
                    setValor("");
                  }}
                  className="h-[24px] rounded-[4px] px-1.5 text-[12px] text-fg-tenue hover:bg-surface-hover hover:text-[#eb5757]"
                >
                  Quitar acción
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function VerificacionCell({ page, prop, row }: { page: Page; prop: Property; row: DbRow }) {
  const updateCell = useStore((s) => s.updateCell);
  const [open, setOpen] = useState(false);
  const ver = verificacionDe(row.cells[prop.id]);
  const persona = ver ? personById(ver.personaId) : undefined;

  return (
    <div className="relative">
      <button
        type="button"
        data-verificacion-celda={`${row.id}:${prop.id}`}
        data-verificado={ver ? "" : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        title={ver ? `Verificado por ${persona?.name ?? ver.personaId} el ${formatDate(ver.fecha)}` : "Verificar"}
        className="flex h-[26px] w-full items-center gap-1.5 rounded-[3px] px-1 text-left hover:bg-fg/[0.04]"
      >
        {ver ? (
          <>
            <Icon name="check" size={12} className="shrink-0 text-[#448361]" strokeWidth={2.5} />
            {/*
              Sólo el nombre: con la fecha al lado, en una columna de 150 px el
              nombre quedaba en «A…». La fecha sigue en el tooltip y en la vista
              Feed, que es donde se lee de corrido.
            */}
            <span className="truncate text-[12.5px] text-fg/80">{persona?.name ?? "Alguien"}</span>
          </>
        ) : (
          <span className="text-[13px] text-fg/25">Sin verificar</span>
        )}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width={230}>
        {PEOPLE.map((p) => (
          <MenuItem
            key={p.id}
            icon={<Avatar person={p} size={18} />}
            onClick={() => {
              const suya = ver?.personaId === p.id;
              updateCell(
                page.id,
                row.id,
                prop.id,
                suya ? null : textoVerificacion({ personaId: p.id, fecha: fechaCorta(Date.now()) }),
              );
              setOpen(false);
            }}
          >
            {p.name}
            {ver?.personaId === p.id && <Icon name="check" size={13} className="ml-auto text-fg-tenue" />}
          </MenuItem>
        ))}
      </Popover>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Valores de la app: creado / editado el, ID único                          */
/* -------------------------------------------------------------------------- */

/** Celda de sólo lectura: lo que muestra lo calcula la app, no el usuario. */
function ValorCell({ prop, row, prefijo }: { prop: Property; row: DbRow; prefijo: string }) {
  if (prop.type === "id") {
    const n = Number(row.cells[prop.id]);
    const texto = Number.isFinite(n) && n > 0 ? formatoId(prefijo, n) : "—";
    return (
      <div
        data-id-celda={`${row.id}:${prop.id}`}
        data-id-numero={Number.isFinite(n) && n > 0 ? String(n) : ""}
        className="flex h-[26px] items-center px-1 text-[12.5px] tabular-nums text-fg-tenue"
      >
        {texto}
      </div>
    );
  }
  const valor = valorDe(row, prop);
  return (
    <div
      data-valor-celda={`${row.id}:${prop.id}`}
      className="flex h-[26px] items-center px-1 text-[12.5px] text-fg-tenue"
      title={valor ? String(valor) : ""}
    >
      {valor ? formatDate(String(valor)) : "—"}
    </div>
  );
}

/** Prefijo del ID único: las iniciales del título de la base («Guía de despliegue» → GD). */
function prefijoDe(titulo: string): string {
  const iniciales = titulo
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "")
    .join("");
  return iniciales.slice(0, 3) || "NOO";
}

function TextCell({
  page,
  prop,
  row,
  numeric,
  mostrar,
}: {
  page: Page;
  prop: Property;
  row: DbRow;
  numeric?: boolean;
  /**
   * Texto ya formateado para **ver** (p. ej. «$ 1.500,50»). El `input` sigue
   * conteniendo el valor crudo, editable; el formateado va encima en un span que
   * desaparece al enfocar. Se hace así y no cambiando el `value` del input
   * porque `defaultValue` sólo se lee al montar: si el valor cambia por fuera, un
   * input controlado sin `onChange` se quedaría congelado.
   */
  mostrar?: string;
}) {
  const updateCell = useStore((s) => s.updateCell);
  const initial = row.cells[prop.id];
  return (
    <span className="group relative flex items-center">
      {mostrar !== undefined && (
        <span
          data-numero-formateado={prop.id}
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0 flex items-center px-1 text-[13px] text-fg/80 group-focus-within:opacity-0",
            numeric && "justify-end tabular-nums",
          )}
        >
          {mostrar}
        </span>
      )}
      <input
      data-celda-cruda={numeric ? prop.id : undefined}
      // Los campos de una celda no tenían etiqueta: un lector de pantalla leía
      // «cuadro de edición, 5» sin decir de qué columna ni de qué fila.
      aria-label={`${prop.name}, ${tituloDeFila(page, row) || "fila sin título"}`}
      defaultValue={initial === null || initial === undefined ? "" : String(initial)}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => updateCell(page.id, row.id, prop.id, e.target.value || null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      // un «0» de ayuda en la celda vacía se lee como un cero de verdad
      placeholder={numeric ? "" : "Vacío"}
      className={cx(
        "peer h-[26px] w-full rounded-[3px] bg-transparent px-1 text-[13px] outline-none placeholder:text-fg/20 hover:bg-fg/[0.04] focus:bg-fg/[0.04]",
        // si encima hay un valor formateado, el input se calla hasta que se enfoca
        mostrar !== undefined && "text-transparent group-focus-within:text-fg/80",
        numeric && "text-right tabular-nums",
      )}
      />
    </span>
  );
}


/* -------------------------------------------------------------------------- */
/*  Relación y rollup (informes #15 y #16)                                    */
/* -------------------------------------------------------------------------- */

/**
 * Celda de relación.
 *
 * Muestra los títulos de las filas relacionadas —no sus ids— y un selector para
 * cambiarlas. Si la base destino ya no existe, lo dice en la celda: una columna
 * en blanco haría pensar que la relación se perdió cuando en realidad se perdió
 * el destino.
 */
function RelacionCell({
  page,
  prop,
  row,
  pages,
  open,
  setOpen,
}: {
  page: Page;
  prop: Property;
  row: DbRow;
  pages: Record<string, Page>;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const updateCell = useStore((s) => s.updateCell);
  const selectPage = useStore((s) => s.selectPage);
  const setUI = useStore((s) => s.setUI);
  const [busca, setBusca] = useState("");
  const destino = baseDestino(prop, pages);
  const elegidas = filasRelacionadas(prop, row.cells[prop.id], pages);
  const ids = new Set(elegidas.filter((f) => !f.falta).map((f) => f.row.id));
  const multiple = prop.relacion?.multiple !== false;

  if (!destino) {
    return (
      <span data-relacion-sin-base={prop.id} className="px-1 text-[12.5px] text-fg-tenue" title="La base relacionada ya no existe">
        base borrada
      </span>
    );
  }

  const opciones = (destino.database?.rows ?? [])
    .filter((r) => !r.parentId || true)
    .map((r) => ({ id: r.id, titulo: tituloDeFila(destino, r) }))
    .filter((o) => !busca.trim() || o.titulo.toLowerCase().includes(busca.trim().toLowerCase()))
    .slice(0, 40);

  const alternar = (id: string) => {
    const siguiente = ids.has(id) ? [...ids].filter((x) => x !== id) : multiple ? [...ids, id] : [id];
    updateCell(page.id, row.id, prop.id, siguiente.join(","));
    if (!multiple) setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        data-relacion-abrir={prop.id}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="flex min-h-[26px] w-full flex-wrap items-center gap-1 rounded-[3px] px-1 py-[2px] text-left hover:bg-fg/[0.04]"
      >
        {elegidas.length === 0 && <span className="text-[12.5px] text-fg/25">Vacío</span>}
        {elegidas.map((f) => (
          <span
            key={f.row.id}
            data-relacion-chip={f.row.id}
            title={f.falta ? "La fila relacionada ya no existe" : `Ir a ${f.titulo}`}
            onClick={(e) => {
              if (f.falta) return;
              e.stopPropagation();
              selectPage(destino.id);
              setUI({ peekRowId: f.row.id });
            }}
            className={cx(
              "max-w-[160px] truncate rounded-[3px] border px-1 text-[12px]",
              f.falta ? "border-dashed border-fg/20 text-fg-tenue" : "border-line bg-surface-hover/60 text-fg/75",
            )}
          >
            {f.titulo}
          </span>
        ))}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width={240}>
        <div className="px-1 pb-1">
          <input
            autoFocus
            data-relacion-buscar
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder={`Buscar en ${destino.title || "la base"}…`}
            className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
          />
        </div>
        <div className="max-h-[220px] overflow-y-auto">
          {opciones.length === 0 && <p className="px-2 py-1 text-[12px] text-fg-tenue">No hay filas que coincidan.</p>}
          {opciones.map((o) => (
            <MenuItem
              key={o.id}
              data-relacion-opcion={o.id}
              active={ids.has(o.id)}
              icon={ids.has(o.id) ? <Icon name="check" size={12} /> : <span className="w-3" />}
              onClick={() => alternar(o.id)}
            >
              {o.titulo}
            </MenuItem>
          ))}
        </div>
        {elegidas.length > 0 && (
          <>
            <MenuSeparator />
            <MenuItem data-relacion-vaciar icon={<Icon name="x" size={13} />} onClick={() => updateCell(page.id, row.id, prop.id, null)}>
              Vaciar
            </MenuItem>
          </>
        )}
      </Popover>
    </div>
  );
}

/**
 * Celda de dependencias (informe #27): a qué filas de la misma base espera esta.
 *
 * Es un `relacion` con dos límites: sólo filas de la base propia y **sin
 * círculos** —si agregar una dependencia dejara la cadena del proyecto dándole
 * vueltas a sí misma, el camino crítico no existiría y la cronología mentiría—.
 * Las opciones que cerrarían un círculo no se esconden: se muestran apagadas y
 * con el motivo, que es más entendible que una lista que cambia sola.
 */
function DependeCell({
  page,
  prop,
  row,
  open,
  setOpen,
}: {
  page: Page;
  prop: Property;
  row: DbRow;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const updateCell = useStore((s) => s.updateCell);
  const setUI = useStore((s) => s.setUI);
  const [busca, setBusca] = useState("");
  const filas = page.database?.rows ?? [];
  const ids = idsDeDependencias(row.cells[prop.id]).filter((id) => id !== row.id);
  const titulo = (id: string) => {
    const f = filas.find((r) => r.id === id);
    return f ? tituloDeFila(page, f) : "fila borrada";
  };

  const alternar = (id: string) => {
    const siguiente = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    updateCell(page.id, row.id, prop.id, siguiente.join(",") || null);
  };

  const opciones = filas
    .filter((r) => r.id !== row.id)
    .map((r) => ({ id: r.id, titulo: tituloDeFila(page, r) }))
    .filter((o) => !busca.trim() || o.titulo.toLowerCase().includes(busca.trim().toLowerCase()))
    .slice(0, 40);

  return (
    <div className="relative">
      <button
        type="button"
        data-depende-abrir={prop.id}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="flex min-h-[26px] w-full flex-wrap items-center gap-1 rounded-[3px] px-1 py-[2px] text-left hover:bg-fg/[0.04]"
      >
        {ids.length === 0 && <span className="text-[12.5px] text-fg/25">Vacío</span>}
        {ids.map((id) => (
          <span
            key={id}
            data-depende-chip={id}
            title={`Ir a ${titulo(id)}`}
            onClick={(e) => {
              e.stopPropagation();
              setUI({ peekRowId: id });
            }}
            className="max-w-[160px] truncate rounded-[3px] border border-line bg-surface-hover/60 px-1 text-[12px] text-fg/75"
          >
            {titulo(id)}
          </span>
        ))}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width={250}>
        <div className="px-1 pb-1">
          <input
            autoFocus
            data-depende-buscar
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar una fila…"
            className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
          />
        </div>
        <div className="max-h-[220px] overflow-y-auto">
          {opciones.length === 0 && <p className="px-2 py-1 text-[12px] text-fg-tenue">No hay filas que coincidan.</p>}
          {opciones.map((o) => {
            const ya = ids.includes(o.id);
            const ciclo = !ya && creariaCiclo(filas, prop, row.id, o.id);
            return (
              <MenuItem
                key={o.id}
                data-depende-opcion={o.id}
                data-depende-ciclo={ciclo ? "1" : undefined}
                disabled={ciclo}
                active={ya}
                icon={ya ? <Icon name="check" size={12} /> : <span className="w-3" />}
                onClick={() => alternar(o.id)}
              >
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">{o.titulo}</span>
                  {ciclo && <span className="shrink-0 text-[11px] text-fg-tenue">· cerraría un círculo</span>}
                </span>
              </MenuItem>
            );
          })}
        </div>
        {ids.length > 0 && (
          <>
            <MenuSeparator />
            <MenuItem data-depende-vaciar icon={<Icon name="x" size={13} />} onClick={() => updateCell(page.id, row.id, prop.id, null)}>
              Vaciar
            </MenuItem>
          </>
        )}
      </Popover>
    </div>
  );
}

/**
 * Celda de rollup: sólo lectura, como la fórmula. Cuando no hay nada que agregar
 * queda vacía —no en `0`— porque un cero es un dato y esto es ausencia de dato.
 */
function RollupCell({
  prop,
  row,
  props,
  pages,
}: {
  prop: Property;
  row: DbRow;
  props: Property[];
  pages: Record<string, Page>;
}) {
  const texto = textoRollup(prop, { row, props, pages });
  const calculo = CALCULOS_ROLLUP.find((c) => c.id === prop.rollup?.calculo)?.label ?? "Rollup";
  return (
    <span
      data-rollup-valor={prop.id}
      title={`${calculo}${prop.rollup?.campo ? ` · ${props.find((p) => p.id === prop.rollup!.propId)?.name ?? ""}` : ""}`}
      className="block truncate px-1 text-[13px] tabular-nums text-fg/80"
    >
      {texto || <span className="text-fg/25">—</span>}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Agrupado                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Marca los grupos que están plegados. Se resuelve acá y no en el dibujo para
 * que la tabla y el tablero lean el mismo `colapsadas` sin duplicar la regla.
 */
function integrarGrupos(grupos: Grupo[], colapsadas: string[]): Grupo[] {
  return grupos.map((g) => ({ ...g, colapsada: colapsadas.includes(g.clave) }));
}

/** Un bloque de la tabla agrupada: una cabecera de grupo o una fila. */
type ItemTabla =
  | {
      tipo: "grupo";
      nivel: 1 | 2 | 3;
      clave: string;
      nombre: string;
      color: ColorKey;
      cuenta: number;
      colapsada: boolean;
      propId: string;
      /**
       * Lo que hay que escribirle a una fila nueva para que caiga en este grupo
       * **y** en sus padres. Antes el «+» de un subgrupo escribía la clave
       * compuesta («s2:prop:septiembre:facturado») dentro de la celda: un valor
       * que no es de nadie.
       */
      valor: Record<string, CellValue>;
    }
  | { tipo: "fila"; row: DbRow; nivel: number; hijos: number };

/**
 * Valor de celda que hay que escribir para que una fila nueva caiga en un grupo.
 *
 * En un grupo de estado es el id de la opción; en uno de fecha (clave `f:2026-11`)
 * es una fecha del tramo —el primer día—, porque `groupBy` no guarda tramos.
 * «Sin estado» y «Sin fecha» dejan la celda vacía a propósito.
 */
function valorDeGrupo(propId: string, clave: string): Record<string, CellValue> {
  if (clave === "none") return { [propId]: null };
  if (clave.startsWith("f:")) return { [propId]: clave.slice(2).padEnd(10, "-01").slice(0, 10) };
  return { [propId]: clave };
}

/* -------------------------------------------------------------------------- */
/*  Fila / tarjeta                                                             */
/* -------------------------------------------------------------------------- */


/**
 * Tono estable a partir del id de la fila.
 *
 * La galería necesita una "portada" cuando la fila no tiene imagen propia. Un
 * color derivado del id da variedad sin azar: la misma tarjeta se ve igual en
 * cada visita y en cada equipo.
 */
function hashHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

/** Fecha ISO (`YYYY-MM-DD`) → marca de tiempo local, sin sorpresas de zona. */
function parseDay(value: unknown): number | null {
  if (typeof value !== "string" || !value) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d).getTime();
}

/**
 * Fecha compacta para tarjetas e hitos: `18 nov 2026`.
 * `toLocaleDateString("es-AR")` mete un "de" a cada lado y no entra en una
 * columna de 74 px, así que el formato se arma a mano.
 */
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function diaCorto(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Marca de tiempo local → `YYYY-MM-DD`, la clave de cada celda del calendario. */
function dayKeyDe(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Ticks de mes entre dos fechas, para la cabecera de la línea de tiempo. */
function monthTicks(desde: number, hasta: number): { at: number; label: string }[] {
  const out: { at: number; label: string }[] = [];
  const cursor = new Date(desde);
  cursor.setDate(1);
  const fin = new Date(hasta);
  let guardia = 0;
  while (cursor <= fin && guardia < 60) {
    out.push({
      at: cursor.getTime(),
      label: cursor.toLocaleDateString("es-AR", { month: "short", year: "2-digit" }),
    });
    cursor.setMonth(cursor.getMonth() + 1);
    guardia += 1;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Vista principal                                                            */
/* -------------------------------------------------------------------------- */
/**
 * Filas que se dibujan de entrada y cuántas se suman al pedir «mostrar más».
 * El número no es mágico: 100 filas es lo que entra en pantalla con margen y
 * deja la tabla por debajo de los ~5.000 nodos, que es donde el navegador sigue
 * respondiendo igual de rápido.
 */
const LIMITE_FILAS = 100;
const TROZO_FILAS = 200;

export default function DatabaseView({ page }: { page: Page }) {
  const db = page.database!;
  const theme = useStore((s) => s.theme);
  const setView = useStore((s) => s.setView);
  const addRow = useStore((s) => s.addRow);
  const toggleHijos = useStore((s) => s.toggleHijos);
  const setJerarquia = useStore((s) => s.setJerarquia);
  const deleteRow = useStore((s) => s.deleteRow);
  const updateCell = useStore((s) => s.updateCell);
  const patchDatabase = useStore((s) => s.patchDatabase);
  const setUI = useStore((s) => s.setUI);
  const peekRowId = useStore((s) => s.peekRowId);
  const moveRowToGroup = useStore((s) => s.moveRowToGroup);
  const toggleColumnaBoard = useStore((s) => s.toggleColumnaBoard);
  const setRowRepeat = useStore((s) => s.setRowRepeat);
  const togglePropiedad = useStore((s) => s.togglePropiedad);
  const setAnchoColumna = useStore((s) => s.setAnchoColumna);
  const setCalculoColumna = useStore((s) => s.setCalculoColumna);
  const addTemplate = useStore((s) => s.addTemplate);
  const addProperty = useStore((s) => s.addProperty);
  const renameProperty = useStore((s) => s.renameProperty);
  const deleteProperty = useStore((s) => s.deleteProperty);
  const setFiltro = useStore((s) => s.setFiltro);
  const quitarFiltro = useStore((s) => s.quitarFiltro);
  const limpiarFiltros = useStore((s) => s.limpiarFiltros);
  const setCombinador = useStore((s) => s.setCombinador);
  const deleteTemplate = useStore((s) => s.deleteTemplate);
  const resetAnchos = useStore((s) => s.resetAnchos);
  const igualarAnchos = useStore((s) => s.igualarAnchos);
  const avanzarRepeticion = useStore((s) => s.avanzarRepeticion);
  const addAuto = useStore((s) => s.addAuto);
  const patchAuto = useStore((s) => s.patchAuto);
  const borrarAuto = useStore((s) => s.borrarAuto);
  const addVista = useStore((s) => s.addVista);
  const renombrarVista = useStore((s) => s.renombrarVista);
  const borrarVista = useStore((s) => s.borrarVista);
  const setVistaActiva = useStore((s) => s.setVistaActiva);

  /** vistas con nombre de la base (informe #32): siempre hay al menos una */
  const vistas = db.vistas?.length ? db.vistas : [{ id: "vista1", name: "Tabla" }];
  const vistaActiva = vistas.some((v) => v.id === db.vistaActiva) ? db.vistaActiva! : vistas[0].id;
  /** vista con nombre cuyo menú está abierto, y el borrador de su nombre */
  const [menuVista, setMenuVista] = useState<string | null>(null);
  const [nombreVista, setNombreVista] = useState("");
  /**
   * Cuántas filas se dibujan de una vez.
   *
   * Una base de 2.000 filas metía las 2.000 en el DOM: 97.187 nodos, 3,7 s para
   * abrir la página y 615 ms para cambiar el orden (medido en la auditoría de la
   * 0.66.0). Con esta ventana se dibujan 100 y el resto entra de a 200 cuando el
   * usuario pide más, así que el costo de abrir deja de depender de cuántas filas
   * tenga la base. Los cálculos del pie y los contadores de grupo siguen mirando
   * **todas** las filas: lo que se recorta es el dibujo, no los datos.
   */
  const [limiteFilas, setLimiteFilas] = useState(LIMITE_FILAS);
  useEffect(() => {
    // al cambiar de página, de vista, de filtro, de orden o de agrupado, la lista
    // es otra: se vuelve al principio en vez de arrastrar un «mostrar más» viejo
    setLimiteFilas(LIMITE_FILAS);
  }, [page.id, db.view, vistaActiva, db.filter, db.sorts, db.groupBy, db.subGroupBy, db.subGroupBy2]);

  const [openCell, setOpenCell] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  /** todas las páginas: las necesitan las relaciones y los rollups */
  const pages = useStore((s) => s.pages);
  const [propsOpen, setPropsOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  /** menú «Agrupar»: qué propiedad divide la tabla en secciones */
  const [agruparOpen, setAgruparOpen] = useState(false);
  const [dragRow, setDragRow] = useState<string | null>(null);
  /** columna del pie cuyo menú de cálculos está abierto */
  const [calculoAbierto, setCalculoAbierto] = useState<string | null>(null);
  const [plantillasOpen, setPlantillasOpen] = useState(false);
  /** panel de automatizaciones (informe #19) */
  const [autosOpen, setAutosOpen] = useState(false);
  /** asistente de «añadir condición»: propiedad → operador → valor */
  const [condNueva, setCondNueva] = useState<{
    propId?: string;
    op?: OperadorFiltro;
    valor: string;
  }>({ valor: "" });
  /** propiedad que se está renombrando en el menú de propiedades */
  const [renombrando, setRenombrando] = useState<{ id: string; valor: string } | null>(null);
  /** formulario de alta de propiedad */
  /** columna de número cuyo menú de formato está abierto */
  const [menuFormato, setMenuFormato] = useState<string | null>(null);
  /** menú de recordatorio de una columna de fecha (informe #46) */
  const [menuRecordatorio, setMenuRecordatorio] = useState<string | null>(null);
  /** forma de la columna de fecha (informe #60) */
  const [menuFecha, setMenuFecha] = useState<string | null>(null);
  /** panel de opciones de una propiedad de selección/estado (informe #30) */
  const [menuOpciones, setMenuOpciones] = useState<string | null>(null);
  /** panel de configuración de un rollup (informe #16) */
  const [menuRollup, setMenuRollup] = useState<string | null>(null);
  /** opción que se está arrastrando en el panel de opciones */
  const [opcionArrastrada, setOpcionArrastrada] = useState<string | null>(null);
  const [nuevaProp, setNuevaProp] = useState<{
    abierta: boolean;
    nombre: string;
    tipo: PropType;
    /** sólo para «relación»: a qué base apunta y si muestra la columna del otro lado */
    destino?: string;
    bilateral?: boolean;
    multiple?: boolean;
  }>({
    abierta: false,
    nombre: "",
    tipo: "text",
  });
  /** confirmación breve al guardar una plantilla desde el panel de fila */
  const [plantillaGuardada, setPlantillaGuardada] = useState(false);
  const [query, setQuery] = useState("");
  /** primer día del mes que muestra la vista calendario */
  const [mes, setMes] = useState(() => {
    const h = new Date();
    return new Date(h.getFullYear(), h.getMonth(), 1).getTime();
  });

  const titleProp = db.properties.find((p) => p.type === "title") ?? db.properties[0];

  /**
   * Propiedades visibles de la vista y ancho de cada columna.
   *
   * La app de referencia guarda la visibilidad de propiedades por vista y deja
   * redimensionar las columnas; el ancho, en cambio, no se puede volver al de
   * fábrica nunca más. Acá ambas cosas se guardan **con la vista** y hay un
   * «restablecer» explícito.
   */
  const ocultas = db.ocultas ?? [];
  const visibles = db.properties.filter((p) => p.type === "title" || !ocultas.includes(p.id));
  const anchoDe = (prop: Property) =>
    db.anchos?.[prop.id] ?? (prop.type === "title" ? 320 : 150);

  /** arrastre del borde de la columna: guarda el ancho al soltar */
  const redimensionar = (prop: Property, e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const inicioX = e.clientX;
    const inicioAncho = anchoDe(prop);
    const mover = (ev: PointerEvent) =>
      setAnchoColumna(page.id, prop.id, inicioAncho + (ev.clientX - inicioX));
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };
  const setNumberFormat = useStore((s) => s.setNumberFormat);
  const setRecordatorio = useStore((s) => s.setRecordatorio);
  const setFechaOpciones = useStore((s) => s.setFechaOpciones);
  const membersLista = useStore((s) => s.members);
  const addRelacion = useStore((s) => s.addRelacion);
  const setRollup = useStore((s) => s.setRollup);
  const moverOpcion = useStore((s) => s.moverOpcion);
  const renombrarOpcion = useStore((s) => s.renombrarOpcion);
  const borrarOpcion = useStore((s) => s.borrarOpcion);
  const addSelectOption = useStore((s) => s.addSelectOption);
  const groupProp = db.properties.find((p) => p.id === db.groupBy) ?? db.properties.find((p) => p.type === "status");

  /**
   * Todo lo que se ve de una fila, en minúsculas: celdas (con el nombre de la
   * opción en vez de su id), fórmulas, rollups y títulos de filas relacionadas.
   */
  const textoBucable = (row: DbRow) =>
    db.properties
      .map((p) => {
        if (p.type === "formula") return textoFormula(p, { row, props: db.properties, pages }) ?? "";
        if (p.type === "rollup") return textoRollup(p, { row, props: db.properties, pages }) ?? "";
        if (p.type === "relacion") return textoRelacion(p, row.cells[p.id], pages);
        /** dependencias: se busca por el título de la fila, no por su id */
        if (p.type === "depende_de") return valorTexto(p, row, db.properties, pages, db.rows) ?? "";
        if (p.type === "select" || p.type === "status") {
          const o = (p.options ?? []).find((x) => x.id === row.cells[p.id]);
          return o?.name ?? "";
        }
        if (p.type === "multiselect") return opcionesMulti(p, row.cells[p.id]).map((o) => o.name).join(" ");
        return String(valorDe(row, p) ?? "");
      })
      .join(" ")
      .toLowerCase();

  /* ------------------------------ filas derivadas ------------------------- */
  const rows = useMemo(() => {
    let out = [...db.rows];
    if (db.filter) {
      out = out.filter((r) => r.cells[db.filter!.propertyId] === db.filter!.optionId);
    }
    // filtros avanzados (Y / O): se aplican además del filtro simple heredado
    out = aplicarFiltros(out, db.properties, db.filtros ?? [], db.combinador ?? "y");
    if (query.trim()) {
      const q = query.toLowerCase();
      /**
       * Buscar dentro de la base (informe #36).
       *
       * Antes sólo miraba la **celda** de cada propiedad, así que no encontraba
       * nada escrito en una columna calculada (fórmula o rollup, que no guardan
       * celda) ni el nombre de la fila relacionada (la celda guarda ids). Ahora
       * se busca sobre el texto que el usuario **ve**: nombres de opción, títulos
       * de las filas relacionadas y resultados de fórmula/rollup.
       */
      out = out.filter((r) => textoBucable(r).includes(q));
    }
    // el primer criterio de la lista es el principal: se aplica al final
    for (const s of [...db.sorts].reverse()) {
      const propOrden = db.properties.find((p) => p.id === s.propertyId);
      if (!propOrden) continue;
      out.sort((a, b) => {
        // `valorDe` también resuelve los derivados, así se puede ordenar por «creado el»
        const crudoA = valorDe(a, propOrden);
        const crudoB = valorDe(b, propOrden);
        /**
         * Con rango (informe #60) se ordena por el **inicio**: si no,
         * `2026-11-03/2026-11-07` se compara como texto contra `2026-11-05` y gana
         * el que tenga la cadena más larga.
         */
        const av = propOrden.type === "date" && typeof crudoA === "string" ? inicioDe(crudoA) : crudoA;
        const bv = propOrden.type === "date" && typeof crudoB === "string" ? inicioDe(crudoB) : crudoB;
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        const cmp = String(av).localeCompare(String(bv), "es", { numeric: true });
        return s.dir === "asc" ? cmp : -cmp;
      });
    }
    return out;
  }, [db.rows, db.filter, db.sorts, query, db.filtros, db.combinador, db.properties]);

  /**
   * ID único: si alguna fila quedó sin número (base restaurada sin el contador,
   * fila importada), se reparte al abrir. Va en un efecto y no en el render
   * porque escribe en el almacén; y sólo se dispara cuando hay un hueco de verdad.
   */
  const repartirIds = useStore((s) => s.repartirIds);
  const faltanIds = useMemo(
    () =>
      db.properties.some(
        (p) => p.type === "id" && db.rows.some((r) => !(Number(r.cells[p.id]) > 0)),
      ),
    [db.properties, db.rows],
  );
  useEffect(() => {
    if (faltanIds) repartirIds(page.id);
  }, [faltanIds, page.id, repartirIds]);

  /* --------------------------- sub-ítems (informe #26) -------------------- */
  const jerarquia = db.jerarquia ?? "todos";
  /**
   * Filas de la tabla con su profundidad.
   *
   * Los sub-ítems no son un modelo aparte: una fila con `parentId` cuelga de otra
   * y la tabla la dibuja sangrada debajo. `hijosOcultos` guarda las filas
   * plegadas (se escribe desde el chevron) y `jerarquia` decide si se ven todas,
   * sólo los padres o sólo los sub-ítems.
   *
   * Se arma acá y no en cada vista porque el resto (board, galería, calendario)
   * sigue leyendo la lista plana: un sub-ítem es una fila más en esas vistas.
   */
  const filasTabla = useMemo(() => {
    const porId = new Map(rows.map((r) => [r.id, r]));
    const hijos = new Map<string, DbRow[]>();
    for (const r of rows) {
      const padre = r.parentId && porId.has(r.parentId) ? r.parentId : null;
      if (!padre) continue;
      const lista = hijos.get(padre) ?? [];
      lista.push(r);
      hijos.set(padre, lista);
    }
    const esRaiz = (r: DbRow) => !r.parentId || !porId.has(r.parentId);

    if (jerarquia === "padres") return rows.filter(esRaiz).map((row) => ({ row, nivel: 0, hijos: (hijos.get(row.id) ?? []).length }));
    if (jerarquia === "subitems")
      return rows
        .filter((r) => !esRaiz(r))
        .map((row) => ({ row, nivel: 1, hijos: 0 }));

    const ocultos = new Set(db.hijosOcultos ?? []);
    const out: { row: DbRow; nivel: number; hijos: number }[] = [];
    const vistos = new Set<string>();
    const visitar = (row: DbRow, nivel: number) => {
      // un ciclo (respaldo raro) no puede colgar el dibujado
      if (vistos.has(row.id)) return;
      vistos.add(row.id);
      const susHijos = hijos.get(row.id) ?? [];
      out.push({ row, nivel, hijos: susHijos.length });
      if (ocultos.has(row.id)) return;
      for (const h of susHijos) visitar(h, nivel + 1);
    };
    for (const r of rows.filter(esRaiz)) visitar(r, 0);
    return out;
  }, [rows, jerarquia, db.hijosOcultos]);

  const peekRow = db.rows.find((r) => r.id === peekRowId) ?? null;


  /**
   * Bases a las que se puede relacionar esta: todas las páginas con base, menos
   * ella misma. Se ordenan por título para que la lista sea navegable.
   */
  const basesPosibles = useMemo(
    () =>
      Object.values(pages)
        .filter((p) => p.database && p.id !== page.id && !p.trashed)
        .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es")),
    [pages, page.id],
  );

  /** alta de propiedad: la relación tiene su propio camino (crea el espejo) */
  const crearPropiedad = () => {
    const nombre = nuevaProp.nombre.trim();
    if (!nombre) return null;
    if (nuevaProp.tipo === "relacion") {
      if (!nuevaProp.destino) return null;
      return addRelacion(page.id, nuevaProp.destino, {
        name: nombre,
        multiple: nuevaProp.multiple !== false,
        bilateral: !!nuevaProp.bilateral,
      });
    }
    return addProperty(page.id, nombre, nuevaProp.tipo);
  };

  /* ------------------------------- celda --------------------------------- */
  const renderCell = (prop: Property, row: DbRow) => {
    const key = `${row.id}:${prop.id}`;
    switch (prop.type) {
      case "title":
        return (
          <button
            type="button"
            onClick={() => setUI({ peekRowId: row.id })}
            className="flex h-[26px] w-full items-center gap-1.5 rounded-[3px] px-1 text-left hover:bg-fg/[0.04]"
          >
            <span className="text-[13px]">📄</span>
            <span className="truncate text-[13.5px] text-fg">
              {String(row.cells[prop.id] ?? "").trim() || "Sin título"}
            </span>
            {row.repeat && (
              <span
                data-row-repeat={row.id}
                title={textoRepeticion(repeticionValida(row.repeat))}
                className="ml-auto flex shrink-0 items-center gap-[2px] rounded-[3px] bg-accent/10 px-1 text-[10.5px] text-accent"
              >
                <Icon name="repeat" size={10} />
                {row.repeat.cada > 1 ? row.repeat.cada : ""}
              </span>
            )}
          </button>
        );
      case "select":
      case "status":
        return (
          <SelectCell
            page={page}
            prop={prop}
            row={row}
            open={openCell === key}
            setOpen={(v) => setOpenCell(v ? key : null)}
          />
        );
      case "multiselect":
        return (
          <MultiSelectCell
            page={page}
            prop={prop}
            row={row}
            open={openCell === key}
            setOpen={(v) => setOpenCell(v ? key : null)}
          />
        );
      case "archivos":
        return <ArchivosCell page={page} prop={prop} row={row} />;
      case "person":
        return <PersonCell page={page} prop={prop} row={row} />;
      case "date":
        return <DateCell page={page} prop={prop} row={row} />;
      case "url":
      case "email":
      case "telefono":
        return <LinkCell page={page} prop={prop} row={row} />;
      case "progreso":
        return <ProgresoCell page={page} prop={prop} row={row} />;
      case "verificacion":
        return <VerificacionCell page={page} prop={prop} row={row} />;
      case "creado_por":
      case "editado_por":
        return <MiembroCell prop={prop} row={row} />;
      case "creado":
      case "editado":
      case "id":
        return <ValorCell prop={prop} row={row} prefijo={prefijoDe(page.title)} />;
      case "boton":
        return <BotonCell page={page} prop={prop} row={row} />;
      case "formula":
        /**
         * Columna calculada (informe #17): no se edita, se muestra. El valor se
         * evalúa acá con las propiedades de la base y la fila; no se guarda.
         */
        return <FormulaCell prop={prop} row={row} props={db.properties} pages={pages} />;
      case "depende_de":
        return (
          <DependeCell page={page} prop={prop} row={row} open={openCell === key} setOpen={(v) => setOpenCell(v ? key : null)} />
        );
      case "relacion":
        return (
          <RelacionCell
            page={page}
            prop={prop}
            row={row}
            pages={pages}
            open={openCell === key}
            setOpen={(v) => setOpenCell(v ? key : null)}
          />
        );
      case "rollup":
        /**
         * Rollup (informe #16): se agrega al leer, como una fórmula. Necesita ver
         * las otras bases, así que recibe `pages`.
         */
        return <RollupCell prop={prop} row={row} props={db.properties} pages={pages} />;
      case "checkbox":
        return (
          <button
            type="button"
            role="checkbox"
            aria-label={prop.name || "Casilla de la fila"}
            aria-checked={!!row.cells[prop.id]}
            onClick={(e) => {
              e.stopPropagation();
              updateCell(page.id, row.id, prop.id, !row.cells[prop.id]);
            }}
            className={cx(
              "mt-[4px] flex h-[15px] w-[15px] items-center justify-center rounded-[3px] border transition-colors",
              row.cells[prop.id] ? "border-accent bg-accent text-white" : "border-fg/30 hover:bg-fg/[0.06]",
            )}
          >
            {!!row.cells[prop.id] && <Icon name="check" size={11} strokeWidth={2.5} />}
          </button>
        );
      case "number":
        /**
         * Un número con formato (moneda, porcentaje, compacto) se **muestra**
         * formateado pero se **edita** crudo: si el campo de edición mostrara
         * «$ 1.500,50», escribir encima sería una pelea. La celda muestra el
         * formato; al entrar en edición aparece el número pelado.
         */
        return (
          <TextCell
            page={page}
            prop={prop}
            row={row}
            numeric
            mostrar={
              prop.numberFormat && prop.numberFormat !== "numero"
                ? formatearNumero(row.cells[prop.id] ?? null, prop.numberFormat) || undefined
                : undefined
            }
          />
        );
      default:
        return <TextCell page={page} prop={prop} row={row} />;
    }
  };

  /**
   * La propiedad del agrupado **fijada** en la base, sin el respaldo del tablero
   * (que cae al primer estado cuando `groupBy` está vacío). La tabla necesita
   * distinguir «agrupado por estado» de «sin agrupar»: con el respaldo, quitar
   * el agrupado no hacía nada.
   */
  const groupPropFijado = db.properties.find((p) => p.id === db.groupBy) ?? null;
  const granularidad = db.granularidadFecha ?? "mes";
  /**
   * Los grupos de una propiedad, calculados.
   *
   * Antes se usaban las opciones tal cual, lo que dejaba fuera dos casos: una
   * **fecha** (no tiene opciones: sus grupos son tramos) y las filas sin valor.
   * `gruposDe` resuelve los dos y devuelve el nombre ya listo para mostrar.
   */
  const gruposDeProp = (prop: Property, filas: DbRow[]) =>
    integrarGrupos(
      gruposDe(
        prop,
        filas.map((r) => valorDe(r, prop)),
        {
          granularidad,
          sinGrupo: prop.type === "date" ? "Sin fecha" : "Sin estado",
          // los ids de miembro se muestran con nombre (informe #28)
          nombres: Object.fromEntries(membersLista.map((m) => [m.id, m.name])),
        },
      ),
      db.colapsadas ?? [],
    );
  /** a qué grupo va una fila, con la misma regla que `gruposDeProp` */
  const claveDeGrupo = (row: DbRow, prop: Property | null = groupProp ?? null) =>
    prop ? claveDeValor(prop, valorDe(row, prop), { granularidad }) : "none";

  /* ---------------------------- columnas del board ------------------------ */
  /**
   * Columnas del board: tantas como grupos tenga la propiedad, con las filas sin
   * valor al final. Si la propiedad no es agrupable, una sola columna.
   */
  const columns: SelectOption[] =
    groupProp && agrupable(groupProp.type)
      ? (gruposDeProp(groupProp, rows).map((g) => ({
          id: g.clave,
          name: g.nombre,
          color: g.color,
        })) as SelectOption[])
      : [{ id: "none", name: "Sin agrupar", color: "gray" as ColorKey }];

  /**
   * Agrupado de la vista Tabla, con hasta **tres niveles** (informe #34).
   *
   * El tablero agrupaba desde siempre, la tabla no: con `groupBy` puesto —lo que
   * pasa al importar un CSV o en las bases de ejemplo— la tabla se veía plana y
   * el agrupado no aparecía en ningún lado. Aquí se arman las secciones:
   *
   *  - se respeta la jerarquía: un padre arrastra sus sub-ítems a su grupo, así
   *    que se agrupan **subárboles**, no filas sueltas;
   *  - las filas se reordenan por el orden de los grupos (opciones, o fechas de
   *    la más vieja a la más nueva), si no un grupo se parte en tres secciones;
   *  - `subGroupBy` y `subGroupBy2` agregan segundo y tercer nivel; las claves de
   *    los niveles hondos llevan el camino completo para no chocar al plegar;
   *  - se reusa `colapsadas`, el mismo estado que pliegan las columnas del
   *    tablero: plegar un grupo es plegarlo se mire como se mire;
   *  - sólo se dibujan grupos con filas: una cabecera «vacía» con un `0` al
   *    lado no dice nada y come una fila de alto.
   *
   * El tope es tres a propósito. Cuatro cabeceras anidadas ya no son una tabla
   * agrupada: son un informe, y para eso está el gráfico o la exportación.
   */
  const gruposTabla = useMemo(() => {
    if (db.view !== "table" || !groupPropFijado || !agrupable(groupPropFijado.type)) return null;
    /** las propiedades que agrupan, en orden, sin repetir ni aceptar las no agrupables */
    const niveles: Property[] = [];
    for (const id of [groupPropFijado.id, db.subGroupBy, db.subGroupBy2]) {
      if (!id || niveles.some((p) => p.id === id)) continue;
      const p = db.properties.find((x) => x.id === id);
      if (p && agrupable(p.type)) niveles.push(p);
    }
    if (!niveles.length) return null;

    type Arbol = { row: DbRow; nivel: number; hijos: number }[];
    // subárboles: cada fila de nivel 0 con sus hijos detrás
    const arboles: Arbol[] = [];
    for (const f of filasTabla) {
      if (f.nivel === 0 || arboles.length === 0) arboles.push([f]);
      else arboles[arboles.length - 1].push(f);
    }
    /** las filas de una lista de subárboles (para calcular sus grupos) */
    const aFilas = (ts: Arbol[]) => ts.flat().map((f) => f.row);

    const items: ItemTabla[] = [];
    /** parte una lista de subárboles por el grupo de su fila raíz, en orden */
    const particionar = (ts: Arbol[], prop: Property) => {
      const porClave = new Map<string, Arbol[]>();
      for (const t of ts) {
        const clave = claveDeGrupo(t[0].row, prop);
        const lista = porClave.get(clave) ?? [];
        lista.push(t);
        porClave.set(clave, lista);
      }
      const orden = gruposDeProp(prop, aFilas(ts)).map((g) => g.clave);
      return [...porClave.entries()].sort(
        (a, b) => (orden.indexOf(a[0]) + 1 || 99) - (orden.indexOf(b[0]) + 1 || 99),
      );
    };

    /** arma un nivel y baja al siguiente con las filas de cada grupo */
    const armar = (
      ts: Arbol[],
      idx: number,
      camino: string[],
      heredado: Record<string, CellValue>,
    ) => {
      const prop = niveles[idx];
      const grupos = gruposDeProp(prop, aFilas(ts));
      for (const [clave, ts2] of particionar(ts, prop)) {
        const g = grupos.find((x) => x.clave === clave);
        const nivel = (idx + 1) as 1 | 2 | 3;
        const claves = [...camino, clave];
        /**
         * La clave que se pliega lleva **su** propiedad y **todo el camino**:
         * plegar «facturado» en septiembre no puede plegar el «facturado» de
         * noviembre, ni el de otra rama del segundo nivel.
         */
        const clavePlena = nivel === 1 ? clave : `s${nivel}:${prop.id}:${claves.join(":")}`;
        const colapsada = (db.colapsadas ?? []).includes(clavePlena);
        const valor = { ...heredado, ...valorDeGrupo(prop.id, clave) };
        items.push({
          tipo: "grupo",
          nivel,
          clave: clavePlena,
          nombre: g?.nombre ?? clave,
          color: g?.color ?? "gray",
          cuenta: ts2.length,
          colapsada,
          propId: prop.id,
          valor,
        });
        if (colapsada) continue;
        if (idx + 1 < niveles.length) armar(ts2, idx + 1, claves, valor);
        else for (const t of ts2) for (const f of t) items.push({ tipo: "fila", ...f });
      }
    };

    armar(arboles, 0, [], {});
    return items;
  }, [
    db.view,
    db.colapsadas,
    db.subGroupBy,
    db.subGroupBy2,
    db.granularidadFecha,
    filasTabla,
    groupPropFijado,
    db.properties,
  ]);

  /**
   * Lo que dibuja el `<tbody>`: los bloques (cabeceras y filas) si la tabla
   * agrupa, o las filas tal cual si no.
   */
  const bloquesTabla: ItemTabla[] = useMemo(
    () =>
      gruposTabla ??
      filasTabla.map((f) => ({ tipo: "fila" as const, ...f })),
    [gruposTabla, filasTabla],
  );
  /** cuántas filas se ven (el pie y el «no hay filas» cuentan filas, no bloques) */
  const filasVisibles = bloquesTabla.filter((b) => b.tipo === "fila").length;

  /**
   * Lo que realmente se dibuja: los primeros `limiteFilas` bloques. Las cabeceras
   * de grupo cuentan como bloque, así que con grupos el corte cae donde cae y por
   * eso el aviso dice cuántas filas quedan afuera, no cuántos bloques.
   */
  const bloquesDibujados = useMemo(
    () => (bloquesTabla.length > limiteFilas ? bloquesTabla.slice(0, limiteFilas) : bloquesTabla),
    [bloquesTabla, limiteFilas],
  );
  /** las filas que dibujan las vistas simples (lista y feed), recortadas igual */
  const filasDibujadas = useMemo(
    () => (rows.length > limiteFilas ? rows.slice(0, limiteFilas) : rows),
    [rows, limiteFilas],
  );

  const filasAfuera = useMemo(() => {
    if (bloquesDibujados === bloquesTabla) return 0;
    return filasVisibles - bloquesDibujados.filter((b) => b.tipo === "fila").length;
  }, [bloquesDibujados, bloquesTabla, filasVisibles]);

    /**
   * Pie de «mostrar más» de las vistas simples (lista y feed). Va como bloque
   * normal debajo de la última fila: la tabla tiene el suyo dentro del `tbody`
   * porque ahí el recorte es por bloque, no por fila.
   */
  const pieDeRecorte = (mostradas: number) =>
    rows.length > mostradas ? (
      <div data-mas-filas className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-2">
        <button
          type="button"
          data-mas-filas-boton
          onClick={() => setLimiteFilas((n) => n + TROZO_FILAS)}
          className="rounded-[4px] border border-line px-2 py-1 text-[12.5px] text-fg hover:bg-surface-hover"
        >
          Mostrar {Math.min(TROZO_FILAS, rows.length - mostradas)} filas más
        </button>
        <span data-mas-filas-texto className="text-[12px] text-fg-tenue">
          {mostradas} de {rows.length} filas
        </span>
      </div>
    ) : null;

/* -------------------------------- render -------------------------------- */
  return (
    <div className="mt-1">
      {/*
        Vistas con nombre (informe #32). Van **encima** de la barra de tipos
        porque una vista con nombre *contiene* un tipo: «Pendientes» puede ser
        una tabla y «Este mes», un board, sobre las mismas filas.
      */}
      <div data-vistas className="mb-1 flex flex-wrap items-center gap-1">
        {vistas.map((v) => {
          const activa = v.id === vistaActiva;
          return (
            <div key={v.id} className="relative flex items-center">
              <button
                type="button"
                data-vista-tab={v.id}
                aria-pressed={activa}
                onClick={() => setVistaActiva(page.id, v.id)}
                className={cx(
                  "flex h-[26px] items-center gap-1 rounded-[4px] px-2 text-[12.5px] transition-colors",
                  activa
                    ? "bg-surface-hover font-medium text-fg"
                    : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
                )}
              >
                {v.name}
              </button>
              {activa && (
                <button
                  type="button"
                  data-vista-menu={v.id}
                  aria-label={`Opciones de la vista ${v.name}`}
                  onClick={() => {
                    setMenuVista(menuVista === v.id ? null : v.id);
                    setNombreVista(v.name);
                  }}
                  className="flex h-[24px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/70"
                >
                  <Icon name="chevron-down" size={12} />
                </button>
              )}
              {menuVista === v.id && (
                <Popover
                  open
                  align="start"
                  width={230}
                  onClose={() => {
                    setMenuVista(null);
                    setNombreVista("");
                  }}
                >
                  <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                    Nombre de la vista
                  </div>
                  <div className="px-2 pb-1">
                    <input
                      data-vista-nombre
                      value={nombreVista}
                      autoFocus
                      onChange={(e) => setNombreVista(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          renombrarVista(page.id, v.id, nombreVista);
                          setMenuVista(null);
                        }
                        if (e.key === "Escape") setMenuVista(null);
                      }}
                      onBlur={() => renombrarVista(page.id, v.id, nombreVista)}
                      className="w-full rounded-[4px] border border-line bg-transparent px-1.5 py-1 text-[12.5px] outline-none focus:border-accent"
                    />
                  </div>
                  <button
                    type="button"
                    data-vista-duplicar
                    onClick={() => {
                      addVista(page.id, `${v.name} (copia)`, v.id);
                      setMenuVista(null);
                    }}
                    className="flex w-full items-center gap-2 px-2 py-[5px] text-left text-[12.5px] text-fg/75 hover:bg-surface-hover"
                  >
                    <Icon name="copy" size={13} /> Duplicar
                  </button>
                  <button
                    type="button"
                    data-base-csv
                    onClick={() => {
                      /**
                       * Exportar la base a CSV (informe #59): vuelve a entrar por
                       * «Importar CSV», así que la ida y la vuelta dan la misma
                       * base. Se exporta la vista activa en su orden actual.
                       */
                      personasParaExportar(PEOPLE);
                      const texto = baseACSV(db.properties, rows, undefined, membersLista);
                      downloadFile(
                        safeFileName(page.title || "base", "csv"),
                        new Blob([texto], { type: "text/csv;charset=utf-8" }),
                      );
                      setMenuVista(null);
                    }}
                    className="flex w-full items-center gap-2 px-2 py-[5px] text-left text-[12.5px] text-fg/75 hover:bg-surface-hover"
                  >
                    <Icon name="download" size={13} /> Exportar a CSV
                  </button>
                  <button
                    type="button"
                    data-vista-borrar
                    disabled={vistas.length <= 1}
                    onClick={() => {
                      borrarVista(page.id, v.id);
                      setMenuVista(null);
                    }}
                    className="flex w-full items-center gap-2 px-2 py-[5px] text-left text-[12.5px] text-fg/75 hover:bg-surface-hover disabled:opacity-40"
                  >
                    <Icon name="trash" size={13} /> Borrar vista
                  </button>
                  <div className="px-2 py-1 text-[11px] leading-snug text-fg-tenue">
                    Borrar la vista no borra filas.
                  </div>
                </Popover>
              )}
            </div>
          );
        })}
        <button
          type="button"
          data-vista-nueva
          title="Nueva vista"
          onClick={() => addVista(page.id)}
          className="flex h-[26px] w-[24px] items-center justify-center rounded-[4px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
        >
          <Icon name="plus" size={13} />
        </button>
      </div>

      {/* barra de vistas */}
      {/*
        `flex-wrap`: con siete vistas más Filtrar, Ordenar, Buscar, Propiedades y
        Plantillas, la barra no entra en el ancho de una página de base
        (~1180 px) y los últimos botones quedaban cortados — visibles en la
        captura de la columna de archivos, donde «Plantillas» aparecía a medias.
        Envolver no cambia el orden ni el comportamiento: sólo asegura que todo
        sea alcanzable en ventanas medianas.
      */}
      <div data-view-bar className="mb-2 flex flex-wrap items-center gap-1 border-b border-line pb-1">
        {(
          [
            { id: "table", label: "Tabla", icon: "table" },
            { id: "board", label: "Board", icon: "board" },
            { id: "list", label: "Lista", icon: "list" },
            { id: "gallery", label: "Galería", icon: "image" },
            { id: "timeline", label: "Cronología", icon: "timeline" },
            { id: "calendar", label: "Calendario", icon: "calendar" },
            { id: "feed", label: "Feed", icon: "book" },
            { id: "form", label: "Formulario", icon: "form" },
            { id: "chart", label: "Gráfico", icon: "chart" },
          ] as const
        ).map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(page.id, v.id)}
            aria-pressed={db.view === v.id}
            data-view={v.id}
            className={cx(
              "flex h-[28px] items-center gap-1.5 rounded-[4px] px-2 text-[13px] transition-colors",
              db.view === v.id
                ? "bg-surface-hover font-medium text-fg"
                : "text-fg-tenue hover:bg-surface-hover hover:text-fg/80",
            )}
          >
            <Icon name={v.icon} size={14} />
            {v.label}
          </button>
        ))}

        <div className="mx-1 h-4 w-px bg-line" />

        {/* filtros: condiciones combinables con Y / O */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className="toolbar-btn text-[13px]"
            data-filtros-btn
          >
            <Icon name="filter" size={13} />
            Filtrar
            {(db.filtros?.length ?? 0) > 0 && (
              <span data-filtros-cuenta className="ml-1 rounded-[3px] bg-accent/12 px-1 text-[11px] text-accent">
                {db.filtros!.length}
              </span>
            )}
            {db.filter && !(db.filtros?.length ?? 0) ? (
              <span className="ml-1 h-1.5 w-1.5 rounded-full bg-accent" />
            ) : null}
          </button>
          <Popover
            open={filterOpen}
            onClose={() => {
              setFilterOpen(false);
              setCondNueva({ valor: "" });
            }}
            width={286}
          >
            {/* condiciones vigentes */}
            {(db.filtros ?? []).length > 0 && (
              <>
                <div className="flex items-center gap-1 px-2 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                    Se cumplen
                  </span>
                  <div className="ml-auto flex items-center rounded-[4px] border border-line p-[1px]">
                    {(["y", "o"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        data-combinador={c}
                        aria-pressed={(db.combinador ?? "y") === c}
                        onClick={() => setCombinador(page.id, c)}
                        className={cx(
                          "rounded-[3px] px-1.5 py-[1px] text-[11.5px]",
                          (db.combinador ?? "y") === c
                            ? "bg-accent text-white"
                            : "text-fg-tenue hover:bg-surface-hover",
                        )}
                      >
                        {c === "y" ? "todas" : "alguna"}
                      </button>
                    ))}
                  </div>
                </div>
                <div data-filtros-lista>
                  {(db.filtros ?? []).map((cond, i) => {
                    const prop = db.properties.find((x) => x.id === cond.propertyId);
                    if (!prop) return null;
                    return (
                      <div key={`${cond.propertyId}:${cond.op}:${i}`} className="group/f flex items-center">
                        <span className="min-w-0 flex-1 truncate px-2 py-[3px] text-[12.5px] text-fg/75">
                          {textoCondicion(prop, cond)}
                        </span>
                        <button
                          type="button"
                          data-filtro-borrar={i}
                          aria-label="Quitar condición"
                          onClick={() => quitarFiltro(page.id, i)}
                          className="mr-1 flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-[#eb5757]"
                        >
                          <Icon name="x" size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <MenuSeparator />
              </>
            )}

            {/*
              Sub-ítems: qué filas muestra la tabla. Vive en el menú de filtros
              porque es eso —un recorte de lo que se ve—, y se guarda con la base.
            */}
            <MenuSeparator />
            <div className="menu-label">Sub-ítems</div>
            {(
              [
                ["todos", "Padres e hijos"],
                ["padres", "Sólo padres"],
                ["subitems", "Sólo sub-ítems"],
              ] as const
            ).map(([valor, label]) => (
              <MenuItem
                key={valor}
                data-jerarquia={valor}
                onClick={() => setJerarquia(page.id, valor)}
                icon={jerarquia === valor ? <Icon name="check" size={12} /> : <span className="w-3" />}
              >
                {label}
              </MenuItem>
            ))}
            <MenuSeparator />

            {/* asistente: propiedad → operador → valor */}
            {!condNueva.propId && (
              <>
                <div className="menu-label">Añadir condición</div>
                <div className="max-h-[220px] overflow-y-auto">
                  {/* los botones y las fórmulas no se filtran: no tienen valor guardado */}
                  {db.properties.filter((p) => filtrable(p.type)).map((p) => (
                    <MenuItem
                      key={p.id}
                      data-filtro-prop={p.id}
                      icon={<Icon name={propIcon(p.type)} size={12} />}
                      onClick={() => setCondNueva({ propId: p.id, valor: "" })}
                    >
                      {p.name}
                    </MenuItem>
                  ))}
                </div>
              </>
            )}

            {condNueva.propId && !condNueva.op && (
              <>
                <div className="menu-label">
                  {db.properties.find((p) => p.id === condNueva.propId)?.name ?? ""}
                </div>
                {operadoresDe(
                  db.properties.find((p) => p.id === condNueva.propId)?.type ?? "text",
                ).map((op) => (
                  <MenuItem
                    key={op}
                    data-filtro-op={op}
                    onClick={() => {
                      if (!necesitaValor(op)) {
                        setFiltro(page.id, { propertyId: condNueva.propId!, op });
                        setCondNueva({ valor: "" });
                      } else {
                        setCondNueva((v) => ({ ...v, op, valor: "" }));
                      }
                    }}
                  >
                    {OP_TEXTO[op]}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <MenuItem onClick={() => setCondNueva({ valor: "" })}>Volver</MenuItem>
              </>
            )}

            {condNueva.propId && condNueva.op && (
              <>
                <div className="menu-label">
                  {db.properties.find((p) => p.id === condNueva.propId)?.name} ·{" "}
                  {OP_TEXTO[condNueva.op]}
                </div>
                {(() => {
                  const prop = db.properties.find((p) => p.id === condNueva.propId);
                  const opciones =
                    prop?.type === "select" || prop?.type === "status" || prop?.type === "multiselect"
                      ? prop.options ?? []
                      : null;
                  if (opciones) {
                    return (
                      <div className="max-h-[220px] overflow-y-auto">
                        {opciones.length === 0 && (
                          <p className="px-2 py-1 text-[12px] text-fg-tenue">
                            Esta propiedad todavía no tiene opciones.
                          </p>
                        )}
                        {opciones.map((o) => (
                          <MenuItem
                            key={o.id}
                            data-filtro-valor={o.id}
                            icon={
                              <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{ background: PILL[o.color].text }}
                              />
                            }
                            onClick={() => {
                              setFiltro(page.id, {
                                propertyId: condNueva.propId!,
                                op: condNueva.op!,
                                valor: o.id,
                              });
                              setCondNueva({ valor: "" });
                            }}
                          >
                            {o.name}
                          </MenuItem>
                        ))}
                      </div>
                    );
                  }
                  return (
                    <div className="px-1 pb-1">
                      <input
                        autoFocus
                        data-filtro-texto
                        value={condNueva.valor}
                        onChange={(e) => setCondNueva((v) => ({ ...v, valor: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && condNueva.valor.trim()) {
                            setFiltro(page.id, {
                              propertyId: condNueva.propId!,
                              op: condNueva.op!,
                              valor: condNueva.valor.trim(),
                            });
                            setCondNueva({ valor: "" });
                          }
                          if (e.key === "Escape") setCondNueva({ valor: "" });
                        }}
                        placeholder={prop?.type === "number" ? "Número" : "Texto a buscar"}
                        className="mb-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
                      />
                      <button
                        type="button"
                        data-filtro-aplicar
                        disabled={!condNueva.valor.trim()}
                        onClick={() => {
                          setFiltro(page.id, {
                            propertyId: condNueva.propId!,
                            op: condNueva.op!,
                            valor: condNueva.valor.trim(),
                          });
                          setCondNueva({ valor: "" });
                        }}
                        className="h-[24px] rounded-[4px] bg-accent px-2 text-[12.5px] font-medium text-white disabled:opacity-40"
                      >
                        Aplicar
                      </button>
                    </div>
                  );
                })()}
                <MenuSeparator />
                <MenuItem onClick={() => setCondNueva((v) => ({ ...v, op: undefined, valor: "" }))}>
                  Volver
                </MenuItem>
              </>
            )}

            {(db.filtros?.length ?? 0) > 0 && (
              <MenuItem
                icon={<Icon name="x" size={14} />}
                onClick={() => {
                  limpiarFiltros(page.id);
                  setCondNueva({ valor: "" });
                }}
              >
                Quitar todos los filtros
              </MenuItem>
            )}
          </Popover>
        </div>

        {/* orden */}
        <div className="relative">
          <button
            type="button"
            data-menu-orden
            aria-label="Ordenar"
            onClick={() => setSortOpen((v) => !v)}
            className="toolbar-btn text-[13px]"
          >
            <Icon name="sort" size={13} />
            Ordenar
            {db.sorts.length > 0 ? <span className="ml-1 h-1.5 w-1.5 rounded-full bg-accent" /> : null}
          </button>
          <Popover open={sortOpen} onClose={() => setSortOpen(false)} width={244}>
            <div className="menu-label">Ordenar por</div>
            {db.properties
              // antes sólo texto/número/fecha/título: no se podía ordenar por estado,
              // que es justo lo que uno quiere ordenar en un tablero
              .filter((p) => ordenable(p.type))
              .map((p) => {
                const current = db.sorts.find((s) => s.propertyId === p.id);
                return (
                  <MenuItem
                    key={p.id}
                    data-ordenar-prop={p.id}
                    active={!!current}
                    hint={
                      current
                        ? `${db.sorts.indexOf(current) + 1} · ${current.dir === "asc" ? "A→Z" : "Z→A"}`
                        : undefined
                    }
                    onClick={() => {
                      /*
                        Orden por varias propiedades: el primero de la lista es el
                        criterio principal. Se acumula al hacer clic (como en la app
                        de referencia) en vez de reemplazar, que era lo que impedía
                        ordenar, por ejemplo, por estado y después por fecha.
                      */
                      const next = current
                        ? current.dir === "asc"
                          ? db.sorts.map((x) =>
                              x.propertyId === p.id ? { propertyId: p.id, dir: "desc" as const } : x,
                            )
                          : db.sorts.filter((x) => x.propertyId !== p.id)
                        : [...db.sorts, { propertyId: p.id, dir: "asc" as const }];
                      patchDatabase(page.id, { sorts: next });
                    }}
                  >
                    {p.name}
                  </MenuItem>
                );
              })}
            <MenuSeparator />
            <MenuItem icon={<Icon name="x" size={14} />} onClick={() => { patchDatabase(page.id, { sorts: [] }); setSortOpen(false); }}>
              Quitar orden
            </MenuItem>
          </Popover>
        </div>

        {/* agrupar: qué propiedad parte la tabla y el tablero en secciones */}
        <div className="relative">
          <button
            type="button"
            data-menu-agrupar-btn
            onClick={() => setAgruparOpen((v) => !v)}
            className="toolbar-btn text-[13px]"
            title={groupPropFijado ? `Agrupado por ${groupPropFijado.name}` : "Sin agrupar"}
          >
            <Icon name="indent" size={13} />
            Agrupar
            {groupPropFijado && agrupable(groupPropFijado.type) ? (
              <span data-agrupar-activo className="ml-1 max-w-[90px] truncate text-[12px] text-fg-tenue">
                {groupPropFijado.name}
              </span>
            ) : null}
          </button>
          <Popover open={agruparOpen} onClose={() => setAgruparOpen(false)} width={252}>
            <div className="menu-label">Agrupar por</div>
            {db.properties
              // sólo las columnas agrupables: agrupar por un importe deja una
              // sección por fila, que no es agrupar
              .filter((p) => agrupable(p.type))
              .map((p) => (
                <MenuItem
                  key={p.id}
                  data-agrupar-prop={p.id}
                  active={groupPropFijado?.id === p.id}
                  icon={<Icon name={propIcon(p.type)} size={12} />}
                  onClick={() => {
                    patchDatabase(page.id, { groupBy: p.id, colapsadas: [] });
                    setAgruparOpen(false);
                  }}
                >
                  {p.name}
                </MenuItem>
              ))}
            <MenuItem
              data-agrupar-quitar
              icon={<Icon name="x" size={13} />}
              onClick={() => {
                // se vacía en vez de borrar la clave: el tablero sigue usando
                // `groupBy`, y una base vieja sin la clave no debe romperlo
                patchDatabase(page.id, { groupBy: "", subGroupBy: undefined, colapsadas: [] });
                setAgruparOpen(false);
              }}
            >
              Sin agrupar
            </MenuItem>

            {/**
             * Tramo de la fecha.
             *
             * Una fecha no tiene opciones: el mismo conjunto de filas se puede
             * leer por día, por semana, por mes o por año, y cuál sirve depende
             * de si son notas diarias o un plan anual. Se elige acá, al lado de
             * la propiedad que se agrupa, y no en configuración: es parte del
             * agrupado, no del workspace.
             */}
            {groupPropFijado?.type === "date" && (
              <>
                <MenuSeparator />
                <div className="menu-label">Tramo de la fecha</div>
                <div className="flex flex-wrap gap-1 px-1 pb-1">
                  {GRANULARIDADES.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-granularidad={g.id}
                      title={g.ejemplo}
                      aria-pressed={granularidad === g.id}
                      onClick={() => patchDatabase(page.id, { granularidadFecha: g.id, colapsadas: [] })}
                      className={cx(
                        "rounded-[4px] px-1.5 py-[2px] text-[12px]",
                        granularidad === g.id
                          ? "bg-accent/15 font-medium text-accent"
                          : "text-fg-tenue hover:bg-surface-hover",
                      )}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/**
             * Segundo nivel: sólo tiene sentido si ya hay uno, y sólo la tabla lo
             * dibuja (un tablero con dos ejes deja de ser un tablero).
             */}
            {groupPropFijado && agrupable(groupPropFijado.type) && (
              <>
                <MenuSeparator />
                <div className="menu-label">Subagrupar por</div>
                {db.properties
                  .filter((p) => agrupable(p.type) && p.id !== groupPropFijado.id)
                  .map((p) => (
                    <MenuItem
                      key={p.id}
                      data-subagrupar-prop={p.id}
                      active={db.subGroupBy === p.id}
                      icon={<Icon name={propIcon(p.type)} size={12} />}
                      onClick={() => {
                        patchDatabase(page.id, { subGroupBy: p.id, colapsadas: [] });
                        setAgruparOpen(false);
                      }}
                    >
                      {p.name}
                    </MenuItem>
                  ))}
                {db.subGroupBy ? (
                  <MenuItem
                    data-subagrupar-quitar
                    icon={<Icon name="x" size={13} />}
                    onClick={() => {
                      patchDatabase(page.id, { subGroupBy: undefined, subGroupBy2: undefined, colapsadas: [] });
                      setAgruparOpen(false);
                    }}
                  >
                    Sin subagrupar
                  </MenuItem>
                ) : null}
              </>
            )}

            {/**
             * Tercer nivel (#34): sólo existe si hay segundo —un tercero sin
             * segundo no se puede leer— y ofrece las propiedades que no estén ya
             * agrupando. Es el tope: no hay cuarto.
             */}
            {groupPropFijado && db.subGroupBy && (
              <>
                <MenuSeparator />
                <div className="menu-label">Tercer nivel</div>
                {db.properties
                  .filter(
                    (p) =>
                      agrupable(p.type) && p.id !== groupPropFijado.id && p.id !== db.subGroupBy,
                  )
                  .map((p) => (
                    <MenuItem
                      key={p.id}
                      data-subagrupar2-prop={p.id}
                      active={db.subGroupBy2 === p.id}
                      icon={<Icon name={propIcon(p.type)} size={12} />}
                      onClick={() => {
                        patchDatabase(page.id, { subGroupBy2: p.id, colapsadas: [] });
                        setAgruparOpen(false);
                      }}
                    >
                      {p.name}
                    </MenuItem>
                  ))}
                {db.subGroupBy2 ? (
                  <MenuItem
                    data-subagrupar2-quitar
                    icon={<Icon name="x" size={13} />}
                    onClick={() => {
                      patchDatabase(page.id, { subGroupBy2: undefined, colapsadas: [] });
                      setAgruparOpen(false);
                    }}
                  >
                    Sin tercer nivel
                  </MenuItem>
                ) : null}
              </>
            )}
          </Popover>
        </div>

        {/*
          En la vista Formulario no se dibujan buscador, Propiedades, Plantillas ni
          «Nueva»: el formulario **es** la interacción, y un botón «Nueva» al lado
          de «Enviar» crearía una fila vacía sin pasar por los campos.
        */}
        <div className={cx("ml-auto flex items-center gap-1", db.view === "form" && "hidden")}>
          <div className="relative">
            <Icon name="search" size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-fg-tenue" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar…"
              className="h-[28px] w-[140px] rounded-[4px] border border-transparent bg-surface-hover/60 pl-7 pr-2 text-[13px] outline-none placeholder:text-fg-tenue focus:border-accent/50"
            />
          </div>
          <div className="relative">
            <button
              type="button"
              data-props-btn
              onClick={() => setPropsOpen((v) => !v)}
              className={cx(
                "flex h-[28px] items-center gap-1 rounded-[4px] px-2 text-[13px] transition-colors hover:bg-surface-hover",
                ocultas.length ? "text-fg/80" : "text-fg-tenue",
              )}
              title="Propiedades visibles en esta vista"
            >
              <Icon name="sliders" size={14} />
              Propiedades
              {ocultas.length > 0 && (
                <span className="rounded-[3px] bg-accent/12 px-1 text-[11px] text-accent">
                  {visibles.length}/{db.properties.length}
                </span>
              )}
            </button>
            <Popover
              open={propsOpen}
              onClose={() => setPropsOpen(false)}
              width={248}
              className="right-0 top-[calc(100%+4px)] p-1"
            >
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                Columnas de esta vista
              </div>
              <div data-props-list className="max-h-[280px] overflow-y-auto">
                {db.properties.map((pr) => {
                  const esTitulo = pr.type === "title";
                  const visible = esTitulo || !ocultas.includes(pr.id);
                  const editando = renombrando?.id === pr.id;
                  return (
                    <div key={pr.id} className="group/prop flex items-center gap-0.5">
                      <button
                        type="button"
                        data-prop-toggle={pr.id}
                        disabled={esTitulo}
                        onClick={() => togglePropiedad(page.id, pr.id)}
                        className={cx(
                          "flex min-w-0 flex-1 items-center gap-2 rounded-[4px] px-2 py-[5px] text-left text-[13px]",
                          esTitulo ? "cursor-default text-fg-tenue" : "text-fg/80 hover:bg-surface-hover",
                        )}
                        title={esTitulo ? "El título siempre se ve" : visible ? "Ocultar" : "Mostrar"}
                      >
                        <Icon
                          name={visible ? "check" : "x"}
                          size={13}
                          className={visible ? "text-accent" : "text-fg/25"}
                        />
                        <Icon name={propIcon(pr.type)} size={12} className="text-fg-tenue" />
                        {editando ? (
                          <input
                            autoFocus
                            data-prop-nombre-edicion={pr.id}
                            value={renombrando.valor}
                            onChange={(e) => setRenombrando({ id: pr.id, valor: e.target.value })}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                renameProperty(page.id, pr.id, renombrando.valor);
                                setRenombrando(null);
                              }
                              if (e.key === "Escape") setRenombrando(null);
                            }}
                            onBlur={() => {
                              renameProperty(page.id, pr.id, renombrando.valor);
                              setRenombrando(null);
                            }}
                            className="min-w-0 flex-1 rounded-[3px] border border-accent/50 bg-surface px-1 text-[13px] outline-none"
                          />
                        ) : (
                          <span className="truncate">{pr.name}</span>
                        )}
                      </button>
                      {!editando && (
                        <button
                          type="button"
                          data-prop-renombrar={pr.id}
                          aria-label={`Renombrar ${pr.name}`}
                          onClick={() => setRenombrando({ id: pr.id, valor: pr.name })}
                          className="flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100"
                        >
                          <Icon name="type" size={11} />
                        </button>
                      )}
                      {pr.type === "number" && (
                        <button
                          type="button"
                          data-prop-formato={pr.id}
                          aria-label={`Formato de ${pr.name}`}
                          title={`Formato: ${FORMATOS_NUMERO.find((f) => f.id === (pr.numberFormat ?? "numero"))?.label}`}
                          onClick={() => setMenuFormato(menuFormato === pr.id ? null : pr.id)}
                          className={cx(
                            "flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100",
                            (pr.numberFormat ?? "numero") !== "numero" && "text-accent opacity-100",
                          )}
                        >
                          <Icon name={pr.numberFormat === "moneda" ? "coin" : pr.numberFormat === "compacto" ? "chart" : "hash"} size={11} />
                        </button>
                      )}
                      {pr.type === "date" && (
                        <button
                          type="button"
                          data-prop-fecha={pr.id}
                          aria-label={`Forma de la fecha ${pr.name}`}
                          title={
                            [
                              pr.rango ? "con rango" : "",
                              pr.hora ? "con hora" : "",
                              pr.zona ? pr.zona : "",
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Fecha: forma y zona"
                          }
                          onClick={() => {
                            setMenuFecha(menuFecha === pr.id ? null : pr.id);
                            setMenuRecordatorio(null);
                            setMenuFormato(null);
                          }}
                          className={cx(
                            "flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100",
                            (pr.rango || pr.hora || pr.zona) && "text-accent opacity-100",
                          )}
                        >
                          <Icon name="calendar" size={11} />
                        </button>
                      )}
                      {pr.type === "date" && (
                        <button
                          type="button"
                          data-prop-recordatorio={pr.id}
                          aria-label={`Recordatorio de ${pr.name}`}
                          title={
                            pr.recordatorio === undefined
                              ? "Sin recordatorio"
                              : pr.recordatorio === 0
                                ? "Avisar el mismo día"
                                : `Avisar ${pr.recordatorio} día(s) antes`
                          }
                          onClick={() => {
                            setMenuRecordatorio(menuRecordatorio === pr.id ? null : pr.id);
                            setMenuFormato(null);
                            setMenuOpciones(null);
                            setMenuRollup(null);
                          }}
                          className={cx(
                            "flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100",
                            pr.recordatorio !== undefined && "text-accent opacity-100",
                          )}
                        >
                          <Icon name="clock" size={11} />
                        </button>
                      )}
                      {(pr.type === "select" || pr.type === "status" || pr.type === "multiselect") && (
                        <button
                          type="button"
                          data-prop-opciones={pr.id}
                          aria-label={`Opciones de ${pr.name}`}
                          title="Editar las opciones"
                          onClick={() => {
                            setMenuOpciones(menuOpciones === pr.id ? null : pr.id);
                            setMenuRollup(null);
                            setMenuFormato(null);
                          }}
                          className="flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100"
                        >
                          <Icon name="list" size={11} />
                        </button>
                      )}
                      {pr.type === "rollup" && (
                        <button
                          type="button"
                          data-prop-rollup={pr.id}
                          aria-label={`Configurar el rollup ${pr.name}`}
                          title={pr.rollup ? `${pr.rollup.calculo}` : "Sin configurar"}
                          onClick={() => {
                            setMenuRollup(menuRollup === pr.id ? null : pr.id);
                            setMenuOpciones(null);
                            setMenuFormato(null);
                          }}
                          className="flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100"
                        >
                          <Icon name="sum" size={11} />
                        </button>
                      )}
                      {pr.type === "formula" && (
                        <button
                          type="button"
                          data-prop-formula={pr.id}
                          aria-label={`Editar la fórmula de ${pr.name}`}
                          title={pr.formula ? `= ${pr.formula}` : "Sin fórmula"}
                          onClick={() => setUI({ formulaEdit: pr.id })}
                          className="flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/prop:opacity-100"
                        >
                          <Icon name="math" size={11} />
                        </button>
                      )}
                      {!esTitulo && db.properties.length > 2 && (
                        <button
                          type="button"
                          data-prop-borrar={pr.id}
                          aria-label={`Borrar la propiedad ${pr.name}`}
                          onClick={() => deleteProperty(page.id, pr.id)}
                          className="mr-1 flex h-[22px] w-[20px] shrink-0 items-center justify-center rounded-[3px] text-fg/20 opacity-0 hover:bg-fg/[0.06] hover:text-[#eb5757] group-hover/prop:opacity-100"
                        >
                          <Icon name="trash" size={11} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* opciones de una selección/estado: renombrar, borrar y arrastrar (informe #30) */}
              {menuOpciones &&
                (() => {
                  const prop = db.properties.find((p) => p.id === menuOpciones);
                  if (!prop) return null;
                  const opciones = prop.options ?? [];
                  return (
                    <div data-opciones={prop.id} className="mx-1 mb-1 rounded-[4px] border border-fg/10 p-1">
                      <div className="menu-label px-1">Opciones de {prop.name}</div>
                      {opciones.length === 0 && (
                        <p className="px-1 pb-1 text-[12px] text-fg-tenue">Todavía no hay opciones.</p>
                      )}
                      {opciones.map((o, i) => (
                        <div
                          key={o.id}
                          data-opcion={o.id}
                          draggable
                          onDragStart={() => setOpcionArrastrada(o.id)}
                          onDragEnd={() => setOpcionArrastrada(null)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (!opcionArrastrada || opcionArrastrada === o.id) return;
                            const desde = opciones.findIndex((x) => x.id === opcionArrastrada);
                            // el índice de destino es el de esta fila: mover hacia
                            // arriba o hacia abajo según de dónde venga
                            moverOpcion(page.id, prop.id, opcionArrastrada, i - desde);
                            setOpcionArrastrada(null);
                          }}
                          className={cx(
                            "flex items-center gap-1 rounded-[3px] px-1 py-[3px]",
                            opcionArrastrada === o.id ? "opacity-40" : "hover:bg-surface-hover",
                          )}
                        >
                          <span
                            data-opcion-arrastre={o.id}
                            title="Arrastrar para reordenar"
                            className="cursor-grab text-fg/25"
                          >
                            <Icon name="grip" size={11} />
                          </span>
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: PILL[o.color].text }} />
                          <input
                            data-opcion-nombre={o.id}
                            defaultValue={o.name}
                            onBlur={(e) => {
                              if (e.target.value.trim() && e.target.value !== o.name)
                                renombrarOpcion(page.id, prop.id, o.id, e.target.value);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                            }}
                            className="min-w-0 flex-1 rounded-[3px] bg-transparent px-1 text-[12px] text-fg/80 outline-none focus:bg-surface"
                          />
                          <button
                            type="button"
                            data-opcion-subir={o.id}
                            aria-label={`Subir ${o.name}`}
                            disabled={i === 0}
                            onClick={() => moverOpcion(page.id, prop.id, o.id, -1)}
                            className="flex h-[18px] w-[16px] items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-fg/70 disabled:opacity-30"
                          >
                            <Icon name="chevron-right" size={10} className="-rotate-90" />
                          </button>
                          <button
                            type="button"
                            data-opcion-bajar={o.id}
                            aria-label={`Bajar ${o.name}`}
                            disabled={i === opciones.length - 1}
                            onClick={() => moverOpcion(page.id, prop.id, o.id, 1)}
                            className="flex h-[18px] w-[16px] items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-fg/70 disabled:opacity-30"
                          >
                            <Icon name="chevron-right" size={10} className="rotate-90" />
                          </button>
                          <button
                            type="button"
                            data-opcion-borrar={o.id}
                            aria-label={`Borrar la opción ${o.name}`}
                            onClick={() => borrarOpcion(page.id, prop.id, o.id)}
                            className="flex h-[18px] w-[16px] items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-[#eb5757]"
                          >
                            <Icon name="trash" size={10} />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        data-opcion-nueva
                        onClick={() => {
                          const id = addSelectOption(page.id, prop.id, `Opción ${opciones.length + 1}`);
                          if (id) setMenuOpciones(prop.id);
                        }}
                        className="mt-1 flex w-full items-center gap-1 rounded-[3px] px-1 py-[3px] text-[12px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
                      >
                        <Icon name="plus" size={11} /> Nueva opción
                      </button>
                    </div>
                  );
                })()}

              {/* configuración del rollup: qué relación agrega y con qué cálculo */}
              {menuRollup &&
                (() => {
                  const prop = db.properties.find((p) => p.id === menuRollup);
                  if (!prop || prop.type !== "rollup") return null;
                  const relaciones = db.properties.filter((p) => p.type === "relacion");
                  const cfg = prop.rollup;
                  const rel = relaciones.find((p) => p.id === cfg?.propId) ?? null;
                  const destino = rel ? baseDestino(rel, pages) : null;
                  const campos = destino?.database?.properties ?? [];
                  return (
                    <div data-rollup-config={prop.id} className="mx-1 mb-1 space-y-1 rounded-[4px] border border-fg/10 p-1">
                      <div className="menu-label px-1">Rollup</div>
                      {relaciones.length === 0 && (
                        <p className="px-1 text-[12px] text-fg-tenue">
                          Primero hace falta una columna de relación.
                        </p>
                      )}
                      <select
                        data-rollup-relacion
                        value={cfg?.propId ?? ""}
                        onChange={(e) => setRollup(page.id, prop.id, { propId: e.target.value, calculo: cfg?.calculo ?? "contar" })}
                        className="w-full rounded-[3px] border border-line bg-surface px-1 py-1 text-[12px] outline-none"
                      >
                        <option value="">Relación…</option>
                        {relaciones.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      <select
                        data-rollup-calculo
                        value={cfg?.calculo ?? "contar"}
                        onChange={(e) =>
                          setRollup(page.id, prop.id, {
                            propId: cfg?.propId ?? relaciones[0]?.id ?? "",
                            calculo: e.target.value as never,
                            campo: cfg?.campo,
                          })
                        }
                        className="w-full rounded-[3px] border border-line bg-surface px-1 py-1 text-[12px] outline-none"
                      >
                        {CALCULOS_ROLLUP.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      {CALCULOS_ROLLUP.find((c) => c.id === (cfg?.calculo ?? "contar"))?.pideCampo && (
                        <select
                          data-rollup-campo
                          value={cfg?.campo ?? ""}
                          onChange={(e) =>
                            setRollup(page.id, prop.id, {
                              propId: cfg?.propId ?? relaciones[0]?.id ?? "",
                              calculo: cfg?.calculo ?? "contar",
                              campo: e.target.value,
                            })
                          }
                          className="w-full rounded-[3px] border border-line bg-surface px-1 py-1 text-[12px] outline-none"
                        >
                          <option value="">Campo a agregar…</option>
                          {campos
                            .filter((c) => c.type !== "title")
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  );
                })()}

              {/* formatos de la columna de número */}
              {menuFormato && db.properties.some((p) => p.id === menuFormato && p.type === "number") && (
                <div data-formatos={menuFormato} className="mx-1 mb-1 rounded-[4px] border border-fg/10 p-1">
                  <div className="menu-label px-1">Formato del número</div>
                  {FORMATOS_NUMERO.map((f) => {
                    const activo = (db.properties.find((p) => p.id === menuFormato)?.numberFormat ?? "numero") === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        data-formato={f.id}
                        onClick={() => {
                          setNumberFormat(page.id, menuFormato, f.id);
                          setMenuFormato(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[3px] px-1 py-[3px] text-left text-[12px] text-fg/75 hover:bg-surface-hover"
                      >
                        <Icon name={activo ? "check" : "x"} size={11} className={activo ? "text-accent" : "text-transparent"} />
                        <span className="flex-1">{f.label}</span>
                        <span className="tabular-nums text-fg-tenue">{f.ejemplo}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/*
                Forma de una columna de fecha (informe #60): rango, hora y zona.
                Se decide por columna porque es cómo se lee esa fecha en la base
                —una campaña dura días; una reunión tiene hora—, no fila por fila.
              */}
              {menuFecha &&
                (() => {
                  const prop = db.properties.find((p) => p.id === menuFecha);
                  if (!prop || prop.type !== "date") return null;
                  return (
                    <div data-fecha-panel={prop.id} className="mx-1 mb-1 rounded-[4px] border border-fg/10 p-1">
                      <div className="menu-label px-1">Fecha «{prop.name}»</div>
                      {(
                        [
                          ["rango", "Con rango (desde – hasta)", prop.rango],
                          ["hora", "Con hora", prop.hora],
                        ] as const
                      ).map(([clave, label, activo]) => (
                        <button
                          key={clave}
                          type="button"
                          data-fecha-opcion={clave}
                          aria-pressed={!!activo}
                          onClick={() =>
                            setFechaOpciones(page.id, prop.id, { [clave]: !activo })
                          }
                          className="flex w-full items-center gap-2 rounded-[3px] px-1 py-[3px] text-left text-[12px] text-fg/75 hover:bg-surface-hover"
                        >
                          <Icon
                            name={activo ? "check" : "x"}
                            size={11}
                            className={activo ? "text-accent" : "text-transparent"}
                          />
                          <span className="flex-1">{label}</span>
                        </button>
                      ))}
                      <div className="menu-label px-1 pt-1">Zona</div>
                      <div className="max-h-[132px] overflow-y-auto">
                        {ZONAS.map((z) => {
                          const activo = (prop.zona ?? "") === z.id;
                          return (
                            <button
                              key={z.id || "sin-zona"}
                              type="button"
                              data-fecha-zona={z.id || "ninguna"}
                              aria-pressed={activo}
                              onClick={() => setFechaOpciones(page.id, prop.id, { zona: z.id })}
                              className="flex w-full items-center gap-2 rounded-[3px] px-1 py-[3px] text-left text-[12px] text-fg/75 hover:bg-surface-hover"
                            >
                              <Icon
                                name={activo ? "check" : "x"}
                                size={11}
                                className={activo ? "text-accent" : "text-transparent"}
                              />
                              <span className="flex-1">{z.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="px-1 pt-1 text-[11px] leading-[1.35] text-fg-tenue">
                        La zona sólo cambia cómo se muestra la hora: lo anotado no se mueve.
                      </p>
                    </div>
                  );
                })()}

              {/*
                Recordatorio de una columna de fecha (informe #46). Se elige la
                antelación en la **columna** y no fila por fila: «avisame una semana
                antes de todo lo que vence» es una decisión de la columna.
              */}
              {menuRecordatorio &&
                (() => {
                  const prop = db.properties.find((p) => p.id === menuRecordatorio);
                  if (!prop || prop.type !== "date") return null;
                  const opciones: { dias: number | null; label: string }[] = [
                    { dias: null, label: "Sin recordatorio" },
                    { dias: 0, label: "El mismo día" },
                    { dias: 1, label: "1 día antes" },
                    { dias: 3, label: "3 días antes" },
                    { dias: 7, label: "1 semana antes" },
                  ];
                  return (
                    <div
                      data-recordatorio-panel={prop.id}
                      className="mx-1 mb-1 rounded-[4px] border border-fg/10 p-1"
                    >
                      <div className="menu-label px-1">Recordar «{prop.name}»</div>
                      {opciones.map((o) => {
                        const activo = (prop.recordatorio ?? null) === o.dias;
                        return (
                          <button
                            key={String(o.dias)}
                            type="button"
                            data-recordatorio={o.dias === null ? "ninguno" : String(o.dias)}
                            aria-pressed={activo}
                            onClick={() => {
                              setRecordatorio(page.id, prop.id, o.dias);
                              setMenuRecordatorio(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-[3px] px-1 py-[3px] text-left text-[12px] text-fg/75 hover:bg-surface-hover"
                          >
                            <Icon
                              name={activo ? "check" : "x"}
                              size={11}
                              className={activo ? "text-accent" : "text-transparent"}
                            />
                            <span className="flex-1">{o.label}</span>
                          </button>
                        );
                      })}
                      <p className="px-1 pt-1 text-[11px] leading-[1.35] text-fg-tenue">
                        Los avisos aparecen en la bandeja de entrada.
                      </p>
                    </div>
                  );
                })()}

              {/* alta de propiedad */}
              <MenuSeparator />
              {!nuevaProp.abierta ? (
                <MenuItem
                  icon={<Icon name="plus" size={14} />}
                  onClick={() => setNuevaProp({ abierta: true, nombre: "", tipo: "text" })}
                >
                  <span data-prop-nueva>Nueva propiedad</span>
                </MenuItem>
              ) : (
                <div data-prop-form className="px-1 pb-1">
                  <input
                    autoFocus
                    data-prop-nombre
                    value={nuevaProp.nombre}
                    onChange={(e) => setNuevaProp((v) => ({ ...v, nombre: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && nuevaProp.nombre.trim()) {
                        crearPropiedad();
                        setNuevaProp({ abierta: false, nombre: "", tipo: "text" });
                      }
                      if (e.key === "Escape") setNuevaProp({ abierta: false, nombre: "", tipo: "text" });
                    }}
                    placeholder="Nombre de la propiedad"
                    className="mb-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
                  />
                  <select
                    data-prop-tipo
                    value={nuevaProp.tipo}
                    onChange={(e) => setNuevaProp((v) => ({ ...v, tipo: e.target.value as PropType }))}
                    className="mb-1 w-full rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-fg outline-none"
                  >
                    {TIPOS_PROPIEDAD
                      // una base tiene un solo título: no se ofrece un segundo
                      .filter((t) => t.id !== "title" || !db.properties.some((p) => p.type === "title"))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </select>
                  {/**
                   * Una relación necesita decir **a qué base** apunta: es su única
                   * decisión irreversible, y elegirla después de crearla obligaría a
                   * una columna vacía en el medio.
                   */}
                  {nuevaProp.tipo === "relacion" && (
                    <div className="mb-1 space-y-1 rounded-[4px] border border-fg/10 p-1">
                      <select
                        data-prop-destino
                        value={nuevaProp.destino ?? ""}
                        onChange={(e) => setNuevaProp((v) => ({ ...v, destino: e.target.value }))}
                        className="w-full rounded-[3px] border border-line bg-surface px-1 py-1 text-[12px] text-fg outline-none"
                      >
                        <option value="">Elegir base…</option>
                        {basesPosibles.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title || "Sin título"}
                          </option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1 text-[12px] text-fg-tenue">
                        <input
                          type="checkbox"
                          data-prop-multiple
                          checked={nuevaProp.multiple !== false}
                          onChange={(e) => setNuevaProp((v) => ({ ...v, multiple: e.target.checked }))}
                        />
                        Varias filas
                      </label>
                      <label className="flex items-center gap-1 text-[12px] text-fg-tenue">
                        <input
                          type="checkbox"
                          data-prop-bilateral
                          checked={!!nuevaProp.bilateral}
                          onChange={(e) => setNuevaProp((v) => ({ ...v, bilateral: e.target.checked }))}
                        />
                        Mostrar la columna del otro lado
                      </label>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-prop-crear
                      disabled={!nuevaProp.nombre.trim()}
                      onClick={() => {
                        crearPropiedad();
                        setNuevaProp({ abierta: false, nombre: "", tipo: "text" });
                      }}
                      className="h-[24px] rounded-[4px] bg-accent px-2 text-[12.5px] font-medium text-white disabled:opacity-40"
                    >
                      Crear
                    </button>
                    <button
                      type="button"
                      onClick={() => setNuevaProp({ abierta: false, nombre: "", tipo: "text" })}
                      className="h-[24px] rounded-[4px] px-2 text-[12.5px] text-fg-tenue hover:bg-surface-hover"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
              <MenuSeparator />
              <MenuItem
                icon={<Icon name="sliders" size={14} />}
                onClick={() => {
                  // mismo ancho para todas: el de la primera columna visible, con
                  // un mínimo que deje leer el título; se aplica a la vista actual
                  igualarAnchos(page.id, visibles[0] ? anchoDe(visibles[0]) : 180);
                  setPropsOpen(false);
                }}
              >
                Igualar anchos
              </MenuItem>
              <MenuItem icon={<Icon name="type" size={14} />} onClick={() => { resetAnchos(page.id); setPropsOpen(false); }}>
                Restablecer anchos
              </MenuItem>
            </Popover>
          </div>

          <div className="relative">
            <button
              type="button"
              data-plantillas-btn
              onClick={() => setPlantillasOpen((v) => !v)}
              className="flex h-[28px] items-center gap-1 rounded-[4px] px-2 text-[13px] text-fg-tenue transition-colors hover:bg-surface-hover hover:text-fg/85"
              title="Plantillas de fila"
            >
              <Icon name="template" size={14} />
              Plantillas
              {(db.templates?.length ?? 0) > 0 && (
                <span data-plantillas-cuenta className="rounded-[3px] bg-accent/12 px-1 text-[11px] text-accent">
                  {db.templates!.length}
                </span>
              )}
            </button>
            <Popover
              open={plantillasOpen}
              onClose={() => setPlantillasOpen(false)}
              width={252}
              className="right-0 top-[calc(100%+4px)] p-1"
            >
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                Crear una fila con
              </div>
              {(db.templates ?? []).length === 0 && (
                <p className="px-2 pb-1.5 pt-1 text-[12px] leading-relaxed text-fg-tenue">
                  Todavía no hay plantillas. Abrí una fila y usá «Guardar como
                  plantilla» para repetirla con un clic.
                </p>
              )}
              {(db.templates ?? []).map((tpl) => (
                <div key={tpl.id} className="group/tpl flex items-center">
                  <button
                    type="button"
                    data-plantilla={tpl.id}
                    onClick={() => {
                      const id = addRow(page.id, { ...tpl.cells });
                      setPlantillasOpen(false);
                      if (id) setUI({ peekRowId: id });
                    }}
                    className="menu-item min-w-0 flex-1"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center opacity-70">
                      <Icon name="template" size={13} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{tpl.name}</span>
                  </button>
                  <button
                    type="button"
                    data-plantilla-borrar={tpl.id}
                    aria-label={`Eliminar plantilla ${tpl.name}`}
                    onClick={() => deleteTemplate(page.id, tpl.id)}
                    className="mr-1 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[3px] text-fg/25 hover:bg-fg/[0.06] hover:text-[#eb5757]"
                  >
                    <Icon name="trash" size={12} />
                  </button>
                </div>
              ))}
              <MenuSeparator />
              <MenuItem
                icon={<Icon name="plus" size={14} />}
                onClick={() => {
                  const id = addRow(page.id, { [titleProp.id]: "" });
                  setPlantillasOpen(false);
                  if (id) setUI({ peekRowId: id });
                }}
              >
                Fila vacía
              </MenuItem>
            </Popover>
          <div className="relative">
            <button
              type="button"
              data-autos-btn
              onClick={() => setAutosOpen((v) => !v)}
              className="flex h-[28px] items-center gap-1 rounded-[4px] px-2 text-[13px] text-fg-tenue transition-colors hover:bg-surface-hover hover:text-fg/85"
              title="Automatizaciones"
            >
              <Icon name="bolt" size={14} />
              Automatizar
              {(db.auto ?? []).filter((a) => a.activa).length > 0 && (
                <span data-autos-cuenta className="rounded-[3px] bg-accent/12 px-1 text-[11px] text-accent">
                  {(db.auto ?? []).filter((a) => a.activa).length}
                </span>
              )}
            </button>
            <Popover open={autosOpen} onClose={() => setAutosOpen(false)} width={330} className="right-0 top-[calc(100%+4px)] p-1">
              <div className="flex items-center px-2 py-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                  Cuando pasa algo
                </span>
                <button
                  type="button"
                  data-auto-nueva
                  onClick={() => addAuto(page.id)}
                  className="ml-auto flex items-center gap-1 rounded-[3px] px-1 text-[12px] text-accent hover:bg-surface-hover"
                >
                  <Icon name="plus" size={12} /> Nueva
                </button>
              </div>
              {(db.auto ?? []).length === 0 && (
                <p className="px-2 pb-2 text-[12px] leading-relaxed text-fg-tenue">
                  Todavía no hay automatizaciones. Una automatización hace algo
                  sola cuando se crea una fila, cuando cambia una propiedad o
                  cuando llega una fecha.
                </p>
              )}
              {(db.auto ?? []).map((auto) => {
                const d = describir(auto, db);
                const propsD = DISPARADORES.find((x) => x.id === auto.disparador.tipo)?.pidePropiedad
                  ? db.properties
                  : [];
                const accionInfo = ACCIONES.find((x) => x.id === auto.accion.tipo);
                const propAccion = db.properties.find((p) => p.id === auto.accion.propId);
                return (
                  <div key={auto.id} data-auto={auto.id} className="mb-1 rounded-[5px] border border-line/70 px-2 py-1.5">
                    <div className="flex items-center gap-1">
                      <input
                        data-auto-nombre
                        value={auto.nombre}
                        onChange={(e) => patchAuto(page.id, auto.id, { nombre: e.target.value })}
                        className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium outline-none"
                      />
                      <button
                        type="button"
                        data-auto-activa
                        aria-pressed={auto.activa}
                        title={auto.activa ? "Encendida" : "Apagada"}
                        onClick={() => patchAuto(page.id, auto.id, { activa: !auto.activa })}
                        className={cx(
                          "h-[16px] w-[28px] shrink-0 rounded-full transition-colors",
                          auto.activa ? "bg-accent" : "bg-fg/20",
                        )}
                      >
                        <span
                          className={cx(
                            "block h-[12px] w-[12px] rounded-full bg-white transition-transform",
                            auto.activa ? "translate-x-[14px]" : "translate-x-[2px]",
                          )}
                        />
                      </button>
                      <button
                        type="button"
                        data-auto-borrar
                        aria-label="Borrar automatización"
                        onClick={() => borrarAuto(page.id, auto.id)}
                        className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-[#eb5757]"
                      >
                        <Icon name="trash" size={12} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 pt-1">
                      <select
                        data-auto-disparador
                        value={auto.disparador.tipo}
                        onChange={(e) =>
                          patchAuto(page.id, auto.id, {
                            disparador: { tipo: e.target.value as never, propId: undefined, valor: undefined },
                          })
                        }
                        className="min-w-0 flex-1 rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                      >
                        {DISPARADORES.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                      {propsD.length > 0 && (
                        <select
                          data-auto-prop-disparador
                          value={auto.disparador.propId ?? ""}
                          onChange={(e) =>
                            patchAuto(page.id, auto.id, {
                              disparador: { ...auto.disparador, propId: e.target.value, valor: undefined },
                            })
                          }
                          className="min-w-0 flex-1 rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                        >
                          <option value="">elegí una propiedad</option>
                          {propsD.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {auto.disparador.tipo === "propiedad_cambiada" && auto.disparador.propId && (
                      <select
                        data-auto-valor-disparador
                        value={auto.disparador.valor ?? ""}
                        onChange={(e) =>
                          patchAuto(page.id, auto.id, {
                            disparador: { ...auto.disparador, valor: e.target.value || undefined },
                          })
                        }
                        className="mt-1 w-full rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                      >
                        <option value="">cualquier valor</option>
                        {(db.properties.find((p) => p.id === auto.disparador.propId)?.options ?? []).map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center gap-1 pt-1">
                      <select
                        data-auto-accion
                        value={auto.accion.tipo}
                        onChange={(e) =>
                          patchAuto(page.id, auto.id, {
                            accion: { tipo: e.target.value as never, propId: undefined, valor: "" },
                          })
                        }
                        className="min-w-0 flex-1 rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                      >
                        {ACCIONES.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                      {accionInfo?.pidePropiedad && (
                        <select
                          data-auto-prop-accion
                          value={auto.accion.propId ?? ""}
                          onChange={(e) =>
                            patchAuto(page.id, auto.id, {
                              accion: { ...auto.accion, propId: e.target.value, valor: "" },
                            })
                          }
                          className="min-w-0 flex-1 rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                        >
                          <option value="">elegí una propiedad</option>
                          {propsDeAccion(db.properties).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {accionInfo?.pideValor && auto.accion.propId && (
                      <>
                        {propAccion && (propAccion.options?.length ?? 0) > 0 ? (
                          <select
                            data-auto-valor-accion
                            value={auto.accion.valor ?? ""}
                            onChange={(e) =>
                              patchAuto(page.id, auto.id, { accion: { ...auto.accion, valor: e.target.value } })
                            }
                            className="mt-1 w-full rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                          >
                            <option value="">elegí un valor</option>
                            {(propAccion.options ?? []).map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            data-auto-valor-accion
                            value={auto.accion.valor ?? ""}
                            placeholder="valor"
                            onChange={(e) =>
                              patchAuto(page.id, auto.id, { accion: { ...auto.accion, valor: e.target.value } })
                            }
                            className="mt-1 w-full rounded-[3px] border border-line bg-transparent px-1 py-[2px] text-[12px]"
                          />
                        )}
                      </>
                    )}
                    <div data-auto-resumen className="pt-1 text-[11px] leading-snug text-fg-tenue">
                      {d.disparador} → {d.accion}
                    </div>
                  </div>
                );
              })}
              {(db.autoLog ?? []).length > 0 && (
                <div data-auto-log className="mt-1 border-t border-line pt-1">
                  <div className="px-2 py-[2px] text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                    Últimas veces
                  </div>
                  {(db.autoLog ?? []).slice(0, 5).map((e) => (
                    <div key={e.id} data-auto-evento className="px-2 py-[2px] text-[11.5px] text-fg-tenue">
                      {e.texto}
                    </div>
                  ))}
                </div>
              )}
            </Popover>
          </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const id = addRow(page.id, { [titleProp.id]: "" });
              if (id) setUI({ peekRowId: id });
            }}
            className="flex h-[28px] items-center gap-1 rounded-[4px] bg-accent px-2.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <Icon name="plus" size={14} />
            Nueva
          </button>
        </div>
      </div>

      {/* ------------------------------ GRÁFICO -------------------------------- */}
      {db.view === "chart" && <DbChart page={page} properties={visibles} filas={rows} />}

      {/* ----------------------------- FORMULARIO ----------------------------- */}
      {db.view === "form" && (
        <DbForm page={page} properties={visibles} titleProp={titleProp} />
      )}

      {/* ------------------------------- TABLA -------------------------------- */}
      {db.view === "table" && (
        <div className="overflow-x-auto rounded-[4px] border border-line">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-surface-hover/40">
                {visibles.map((p) => (
                  <th
                    key={p.id}
                    data-col={p.id}
                    // la primera columna queda fija: al desplazar de costado no se
                    // pierde de vista qué fila es cuál
                    className={cx(
                      "relative h-[32px] px-2 text-[12px] font-medium text-fg-tenue",
                      p.id === visibles[0]?.id && "sticky left-0 z-20 bg-surface",
                    )}
                    style={{ width: anchoDe(p), minWidth: anchoDe(p) }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Icon name={p.type === "title" ? "type" : propIcon(p.type)} size={12} className="text-fg-tenue" />
                      <span className="truncate">{p.name}</span>
                    </span>
                    <span
                      data-col-resize={p.id}
                      role="separator"
                      aria-label={`Ancho de ${p.name}`}
                      onPointerDown={(e) => redimensionar(p, e)}
                      className="absolute -right-[3px] top-0 z-10 h-full w-[7px] cursor-col-resize hover:bg-accent/25"
                    />
                  </th>
                ))}
                {/* Encabezado de la columna de acciones: sin texto, axe lo marca
                    como encabezado vacío. El texto va oculto a la vista. */}
                <th className="w-[36px]">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bloquesDibujados.map((bloque) => {
                if (bloque.tipo === "grupo") {
                  const cabecera = bloque;
                  return (
                  /**
                   * Cabecera de grupo: nombre, cuántas filas tiene, plegar y «+»
                   * para agregar una fila ya dentro del grupo. El segundo nivel se
                   * ve un escalón más adentro y con otro atributo, para que la
                   * prueba (y quien lea el HTML) distinga uno de otro.
                   */
                  <tr
                    key={`${cabecera.nivel}:${cabecera.clave}`}
                    {...(cabecera.nivel === 1
                      ? { "data-grupo-tabla": cabecera.clave }
                      : cabecera.nivel === 2
                        ? { "data-subgrupo-tabla": cabecera.clave }
                        : { "data-subgrupo2-tabla": cabecera.clave })}
                    data-nivel-grupo={cabecera.nivel}
                    className={cx(
                      "border-b border-line",
                      cabecera.nivel === 1
                        ? "bg-surface-hover/30"
                        : cabecera.nivel === 2
                          ? "bg-surface-hover/15"
                          : "bg-surface-hover/[0.07]",
                    )}
                  >
                    <td colSpan={visibles.length + 1} className="px-1.5 py-1">
                      {/* el segundo nivel va un escalón adentro: si no, dos
                          cabeceras seguidas parecen del mismo nivel */}
                      <div
                        className="flex items-center gap-1.5"
                        style={cabecera.nivel > 1 ? { paddingLeft: 18 * (cabecera.nivel - 1) } : undefined}
                      >
                        <button
                          type="button"
                          data-grupo-toggle={cabecera.clave}
                          aria-expanded={!cabecera.colapsada}
                          aria-label={`${cabecera.colapsada ? "Expandir" : "Plegar"} el grupo ${cabecera.nombre}`}
                          onClick={() => toggleColumnaBoard(page.id, cabecera.clave)}
                          className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                        >
                          <Icon
                            name="chevron-right"
                            size={11}
                            className={cx(
                              "transition-transform duration-150",
                              !cabecera.colapsada && "rotate-90",
                            )}
                          />
                        </button>
                        <span
                          data-grupo-nombre={cabecera.clave}
                          className="rounded-[3px] px-1.5 py-[1px] text-[12px] font-medium"
                          style={{
                            background: (theme === "dark" ? DARK_PILL : PILL)[cabecera.color].bg,
                            color: (theme === "dark" ? DARK_PILL : PILL)[cabecera.color].text,
                          }}
                        >
                          {cabecera.nombre}
                        </span>
                        <span className="text-[12px] tabular-nums text-fg-tenue">{cabecera.cuenta}</span>
                        <button
                          type="button"
                          data-grupo-agregar={cabecera.clave}
                          aria-label={`Nueva fila en ${cabecera.nombre}`}
                          title={`Nueva fila en ${cabecera.nombre}`}
                          onClick={() =>
                            addRow(page.id, {
                              [titleProp.id]: "",
                              ...cabecera.valor,
                            })
                          }
                          className="ml-1 flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                        >
                          <Icon name="plus" size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                }
                const { row, nivel, hijos: cuantosHijos } = bloque;
                return (
                <tr
                  key={row.id}
                  data-row-id={row.id}
                  data-nivel={nivel}
                  data-con-hijos={cuantosHijos > 0 ? "" : undefined}
                  className="group/row border-b border-line last:border-0 hover:bg-surface-hover/40"
                >
                  {visibles.map((p) => (
                    <td
                      key={p.id}
                      data-col={p.id}
                      className={cx(
                        "px-1.5 py-[3px] align-middle",
                        p.id === visibles[0]?.id && "sticky left-0 z-10 bg-surface group-hover/row:bg-surface-hover",
                      )}
                      style={{ width: anchoDe(p), minWidth: anchoDe(p) }}
                    >
                      {p.type === "title" ? (
                        /**
                         * Celda del título: sangría por nivel, chevron para plegar
                         * los sub-ítems y «+» para agregar uno debajo de esta fila.
                         */
                        <div className="flex items-center gap-0.5" style={{ paddingLeft: nivel * 16 }}>
                          {cuantosHijos > 0 ? (
                            <button
                              type="button"
                              data-fila-toggle={row.id}
                              aria-expanded={(db.hijosOcultos ?? []).includes(row.id) ? "false" : "true"}
                              aria-label={cuantosHijos === 1 ? "Su sub-ítem" : "Sus sub-ítems"}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleHijos(page.id, row.id);
                              }}
                              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                            >
                              <Icon
                                name="chevron-right"
                                size={11}
                                className={cx(
                                  "transition-transform duration-150",
                                  !(db.hijosOcultos ?? []).includes(row.id) && "rotate-90",
                                )}
                              />
                            </button>
                          ) : (
                            <span className="w-[18px] shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">{renderCell(p, row)}</div>
                          <button
                            type="button"
                            data-agregar-subitem={row.id}
                            aria-label="Agregar sub-ítem"
                            title="Agregar sub-ítem"
                            onClick={(e) => {
                              e.stopPropagation();
                              const id = addRow(page.id, { [titleProp.id]: "" }, row.id);
                              if (id) setUI({ peekRowId: id });
                            }}
                            className="flex h-[20px] w-[18px] shrink-0 items-center justify-center rounded-[3px] text-fg/25 opacity-0 hover:bg-fg/[0.06] hover:text-fg/70 group-hover/row:opacity-100"
                          >
                            <Icon name="indent" size={12} />
                          </button>
                        </div>
                      ) : (
                        renderCell(p, row)
                      )}
                    </td>
                  ))}
                  <td className="px-1">
                    <button
                      type="button"
                      aria-label="Eliminar fila"
                      onClick={() => deleteRow(page.id, row.id)}
                      className="flex h-[24px] w-[24px] items-center justify-center rounded-[3px] text-fg-tenue opacity-0 hover:bg-fg/[0.06] hover:text-[#eb5757] group-hover/row:opacity-100"
                    >
                      <Icon name="trash" size={13} />
                    </button>
                  </td>
                </tr>
                );
              })}

              {/*
                Aviso de recorte. Es un `tr` más de la tabla (no un pie flotante)
                para que quede donde está la última fila dibujada y no tape nada.
                El texto dice cuántas filas faltan y cuántas hay en total: sin eso
                el usuario no sabe si la base tiene 100 filas o 5.000.
              */}
              {filasAfuera > 0 && (
                <tr data-mas-filas>
                  <td colSpan={visibles.length + 1} className="border-t border-line px-2 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-mas-filas-boton
                        onClick={() => setLimiteFilas((n) => n + TROZO_FILAS)}
                        className="rounded-[4px] border border-line px-2 py-1 text-[12.5px] text-fg hover:bg-surface-hover"
                      >
                        Mostrar {Math.min(TROZO_FILAS, filasAfuera)} filas más
                      </button>
                      <span data-mas-filas-texto className="text-[12px] text-fg-tenue">
                        {bloquesDibujados.filter((b) => b.tipo === "fila").length} de {filasVisibles} filas · faltan {filasAfuera}
                      </span>
                      {limiteFilas > LIMITE_FILAS && (
                        <button
                          type="button"
                          onClick={() => setLimiteFilas(LIMITE_FILAS)}
                          className="rounded-[4px] border border-line px-2 py-1 text-[12.5px] text-fg-tenue hover:bg-surface-hover"
                        >
                          Ver sólo las primeras
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}

              {filasVisibles === 0 && (
                <tr>
                  <td colSpan={visibles.length + 1} className="px-3 py-6 text-center text-[13px] text-fg-tenue">
                    No hay filas que coincidan.
                  </td>
                </tr>
              )}

              {/* pie: cálculo por columna, como en la app de referencia */}
              <tr data-pie-tabla>
                {visibles.map((p) => {
                  const calculo = db.calculos?.[p.id] ?? null;
                  const texto = calculo ? textoCalculo(calculo, p, rows) : null;
                  return (
                    <td
                      key={p.id}
                      data-col={p.id}
                      className={cx(
                        "group/pie h-[30px] border-t border-line px-1.5 align-middle",
                        p.id === visibles[0]?.id && "sticky left-0 z-10 bg-surface",
                      )}
                      style={{ width: anchoDe(p), minWidth: anchoDe(p) }}
                    >
                      <div className="relative">
                        <button
                          type="button"
                          data-pie-calculo={p.id}
                          aria-label={`Cálculo de ${p.name}`}
                          onClick={() => setCalculoAbierto((v) => (v === p.id ? null : p.id))}
                          className={cx(
                            "flex h-[22px] w-full items-center rounded-[3px] px-1 text-left text-[12px] hover:bg-surface-hover",
                            calculo ? "text-fg-tenue" : "text-fg/20",
                          )}
                        >
                          <span
                            className={cx(
                              "truncate",
                              /**
                               * «Calcular» aparece sólo al pasar por la celda: repetido
                               * en las nueve columnas, el pie parecía una fila de
                               * botones y tapaba lo que importa (los totales).
                               */
                              !calculo && calculoAbierto !== p.id &&
                                "opacity-0 transition-opacity focus-visible:opacity-100 group-hover/pie:opacity-100",
                            )}
                          >
                            {texto ?? (calculo ? "—" : "Calcular")}
                          </span>
                        </button>
                        <Popover
                          open={calculoAbierto === p.id}
                          onClose={() => setCalculoAbierto(null)}
                          width={208}
                        >
                          <div className="menu-label">Calcular</div>
                          {calculosPara(p.type).map((c) => (
                            <MenuItem
                              key={c}
                              onClick={() => {
                                setCalculoColumna(page.id, p.id, c);
                                setCalculoAbierto(null);
                              }}
                              icon={calculo === c ? <Icon name="check" size={12} /> : undefined}
                            >
                              {CALCULO_LABEL[c]}
                            </MenuItem>
                          ))}
                          {calculo ? (
                            <>
                              <MenuSeparator />
                              <MenuItem
                                onClick={() => {
                                  setCalculoColumna(page.id, p.id, null);
                                  setCalculoAbierto(null);
                                }}
                              >
                                Quitar cálculo
                              </MenuItem>
                            </>
                          ) : null}
                        </Popover>
                      </div>
                    </td>
                  );
                })}
                <td className="border-t border-line" />
              </tr>

              <tr>
                <td colSpan={db.properties.length + 1}>
                  <button
                    type="button"
                    onClick={() => addRow(page.id, { [titleProp.id]: "" })}
                    className="flex h-[32px] w-full items-center gap-1.5 px-2 text-[13px] text-fg-tenue hover:bg-surface-hover/40 hover:text-fg/70"
                  >
                    <Icon name="plus" size={14} />
                    Nueva fila
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* -------------------------------- BOARD ------------------------------- */}
      {db.view === "board" && groupProp && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((opt) => {
            // la celda vacía y la opción inexistente caen las dos en «sin estado»
            const colRows = rows.filter((r) => claveDeGrupo(r) === opt.id);
            const colored = theme === "dark" ? DARK_PILL[opt.color] : PILL[opt.color];
            const colapsada = (db.colapsadas ?? []).includes(opt.id);
            const soltarAqui = (e: React.DragEvent) => {
              e.preventDefault();
              // la columna «sin estado» no es una opción: vacía la celda
              if (dragRow) moveRowToGroup(page.id, dragRow, groupProp.id, opt.id === "none" ? "" : opt.id);
              setDragRow(null);
            };

            /**
             * Columna colapsada.
             *
             * Con seis estados el tablero no entra en pantalla ni con la barra
             * lateral cerrada; plegar las columnas que no se están mirando deja
             * el resto a la vista. Se guarda con la vista, como los anchos.
             */
            if (colapsada) {
              return (
                <div
                  key={opt.id}
                  data-board-colapsada={opt.id}
                  data-board-columna={opt.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={soltarAqui}
                  className="flex w-[46px] shrink-0 flex-col items-center gap-1.5 rounded-[6px] bg-surface-hover/50 p-1.5"
                >
                  <button
                    type="button"
                    data-board-colapsar={opt.id}
                    aria-expanded={false}
                    aria-label={`Expandir la columna ${opt.name}`}
                    onClick={() => toggleColumnaBoard(page.id, opt.id)}
                    className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                  >
                    <Icon name="chevron-right" size={12} />
                  </button>
                  <span className="text-[11px] tabular-nums text-fg-tenue">{colRows.length}</span>
                  <span
                    className="rounded-[3px] px-1 py-1.5 text-[12px] font-medium"
                    style={{ background: colored.bg, color: colored.text, writingMode: "vertical-rl" }}
                  >
                    {opt.name}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={opt.id}
                data-board-columna={opt.id}
                data-board-grupo={opt.name}
                onDragOver={(e) => e.preventDefault()}
                onDrop={soltarAqui}
                className="flex w-[248px] shrink-0 flex-col rounded-[6px] bg-surface-hover/50 p-2"
              >
                <div className="mb-2 flex items-center gap-1.5 px-1">
                  <span
                    className="rounded-[3px] px-1.5 py-[1px] text-[12px] font-medium"
                    style={{ background: colored.bg, color: colored.text }}
                  >
                    {opt.name}
                  </span>
                  <span className="text-[12px] text-fg-tenue">{colRows.length}</span>
                  <button
                    type="button"
                    data-board-colapsar={opt.id}
                    aria-expanded
                    aria-label={`Colapsar la columna ${opt.name}`}
                    onClick={() => toggleColumnaBoard(page.id, opt.id)}
                    className="ml-auto flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                  >
                    <Icon name="chevron-left" size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label="Nueva fila en esta columna"
                    onClick={() => addRow(page.id, { [titleProp.id]: "", [groupProp.id]: opt.id === "none" ? null : opt.id })}
                    className="flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-fg/[0.06] hover:text-fg/70"
                  >
                    <Icon name="plus" size={13} />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {colRows.map((row) => (
                    <div
                      key={row.id}
                      data-board-card={row.id}
                      draggable
                      onDragStart={() => setDragRow(row.id)}
                      onDragEnd={() => setDragRow(null)}
                      onClick={() => setUI({ peekRowId: row.id })}
                      className={cx(
                        "cursor-pointer rounded-[4px] border border-line bg-surface p-2 shadow-[0_1px_2px_rgba(15,15,15,0.04)] transition-shadow hover:shadow-[0_1px_4px_rgba(15,15,15,0.12)]",
                        dragRow === row.id && "opacity-40",
                      )}
                    >
                      <div className="mb-1.5 flex items-start gap-1.5">
                        <span className="mt-[1px] text-[12px]">📄</span>
                        <span className="min-w-0 flex-1 text-[13.5px] leading-snug text-fg">{tituloDeFila(page, row)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {db.properties
                          .filter((p) => ["select", "status", "person", "date"].includes(p.type) && p.id !== groupProp.id)
                          .map((p) => {
                            if (p.type === "person") {
                              const person = personById(String(row.cells[p.id] ?? ""));
                              return person ? <Avatar key={p.id} person={person} size={16} /> : null;
                            }
                            if (p.type === "date") {
                              const d = row.cells[p.id] as string | null;
                              return d ? (
                                <span key={p.id} className="text-[11.5px] text-fg-tenue">
                                  {formatDate(d)}
                                </span>
                              ) : null;
                            }
                            const o = p.options?.find((x) => x.id === row.cells[p.id]);
                            return o ? (
                              <Pill key={p.id} color={o.color} dark={theme === "dark"}>
                                {o.name}
                              </Pill>
                            ) : null;
                          })}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => addRow(page.id, { [titleProp.id]: "", [groupProp.id]: opt.id === "none" ? null : opt.id })}
                    className="flex h-[28px] w-full items-center gap-1 rounded-[4px] px-1.5 text-[12.5px] text-fg-tenue hover:bg-fg/[0.05] hover:text-fg/70"
                  >
                    <Icon name="plus" size={13} />
                    Nueva
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* -------------------------------- LISTA ------------------------------- */}
      {db.view === "list" && (
        <div className="flex flex-col">
          {filasDibujadas.map((row) => (
            <div
              key={row.id}
              className="group/row flex items-center gap-2 border-b border-line px-2 py-[6px] last:border-0 hover:bg-surface-hover/40"
            >
              <button
                type="button"
                onClick={() => setUI({ peekRowId: row.id })}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                <span className="text-[13px]">📄</span>
                <span className="truncate text-[14px] text-fg">{tituloDeFila(page, row)}</span>
              </button>
              <div className="flex shrink-0 items-center gap-1.5">
                {db.properties
                  .filter((p) =>
                    ["select", "status", "multiselect", "person", "date", "checkbox", "archivos"].includes(p.type),
                  )
                  .map((p) => {
                    if (p.type === "person") {
                      const person = personById(String(row.cells[p.id] ?? ""));
                      return person ? <Avatar key={p.id} person={person} size={18} /> : null;
                    }
                    if (p.type === "date") {
                      const d = row.cells[p.id] as string | null;
                      return d ? (
                        <span key={p.id} className="text-[12px] text-fg-tenue">
                          {formatDate(d)}
                        </span>
                      ) : null;
                    }
                    if (p.type === "checkbox") {
                      return row.cells[p.id] ? <Icon key={p.id} name="check" size={13} className="text-[#448361]" /> : null;
                    }
                    if (p.type === "progreso") {
                      const n = progresoDe(row.cells[p.id]);
                      return n === null ? null : (
                        <span
                          key={p.id}
                          data-lista-progreso
                          className="flex items-center gap-1 text-[12px] text-fg-tenue"
                        >
                          <span className="h-[4px] w-[26px] overflow-hidden rounded-full bg-fg/10" aria-hidden>
                            <span className="block h-full rounded-full bg-accent" style={{ width: `${n}%` }} />
                          </span>
                          {n}%
                        </span>
                      );
                    }
                    if (p.type === "verificacion") {
                      return verificacionDe(row.cells[p.id]) ? (
                        <Icon key={p.id} name="check" size={13} className="text-[#448361]" />
                      ) : null;
                    }
                    if (p.type === "archivos") {
                      const cuantos = idsMulti(row.cells[p.id]).length;
                      return cuantos ? (
                        <span key={p.id} className="flex items-center gap-0.5 text-[12px] text-fg-tenue">
                          <Icon name="paperclip" size={12} />
                          {cuantos}
                        </span>
                      ) : null;
                    }
                    if (p.type === "multiselect") {
                      const varias = opcionesMulti(p, row.cells[p.id]);
                      if (!varias.length) return null;
                      return (
                        <span key={p.id} className="flex items-center gap-1">
                          {varias.slice(0, 2).map((o) => (
                            <Pill key={o.id} color={o.color} dark={theme === "dark"}>
                              {o.name}
                            </Pill>
                          ))}
                          {varias.length > 2 && (
                            <span className="text-[11.5px] text-fg-tenue">+{varias.length - 2}</span>
                          )}
                        </span>
                      );
                    }
                    const o = p.options?.find((x) => x.id === row.cells[p.id]);
                    return o ? (
                      <Pill key={o.id} color={o.color} dark={theme === "dark"}>
                        {o.name}
                      </Pill>
                    ) : null;
                  })}
                <button
                  type="button"
                  aria-label="Eliminar"
                  onClick={() => deleteRow(page.id, row.id)}
                  className="flex h-[22px] w-[22px] items-center justify-center rounded-[3px] text-fg/25 opacity-0 hover:bg-fg/[0.06] hover:text-[#eb5757] group-hover/row:opacity-100"
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => addRow(page.id, { [titleProp.id]: "" })}
            className="mt-1 flex h-[30px] items-center gap-1.5 rounded-[4px] px-2 text-[13px] text-fg-tenue hover:bg-surface-hover/40 hover:text-fg/70"
          >
            <Icon name="plus" size={14} /> Nueva entrada
          </button>
          {pieDeRecorte(filasDibujadas.length)}
        </div>
      )}

      {/* --------------------------------- FEED -------------------------------- */}
      {/*
        Lectura continua: cada fila como una entrada con su título grande y sus
        propiedades en texto, sin tabla ni columnas. Sirve para releer una lista
        de notas o de tareas de corrido (lo que en la app de referencia es la
        vista Feed). Es de sólo lectura; un clic en el título abre el panel de
        fila para editar.
      */}
      {db.view === "feed" && (
        <div data-feed className="flex flex-col">
          {filasDibujadas.map((row) => (
            <article
              key={row.id}
              data-feed-card={row.id}
              className="border-b border-line py-4 last:border-0"
            >
              <button
                type="button"
                onClick={() => setUI({ peekRowId: row.id })}
                className="group/fed block w-full text-left"
              >
                <h3 className="text-[19px] font-semibold leading-snug text-fg group-hover/fed:underline">
                  {tituloDeFila(page, row) || "Sin título"}
                </h3>
              </button>
              <div className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {visibles
                  .filter((p) => p.type !== "title")
                  .map((p) => {
                    const valor = valorTexto(p, row, db.properties, pages, db.rows);
                    if (!valor) return null;
                    return (
                      <div key={p.id} data-feed-prop={p.id} className="flex items-baseline gap-2 text-[13px]">
                        <span className="w-[104px] shrink-0 truncate text-fg-tenue">{p.name}</span>
                        <span className="min-w-0 truncate text-fg/85">{valor}</span>
                      </div>
                    );
                  })}
              </div>
            </article>
          ))}

          {rows.length === 0 && (
            <div className="py-8 text-center text-[13px] text-fg-tenue">No hay filas que coincidan.</div>
          )}

          {pieDeRecorte(filasDibujadas.length)}

          <button
            type="button"
            onClick={() => addRow(page.id, { [titleProp.id]: "" })}
            className="mt-1 flex h-[30px] items-center gap-1.5 rounded-[4px] px-2 text-[13px] text-fg-tenue hover:bg-surface-hover/40 hover:text-fg/70"
          >
            <Icon name="plus" size={14} /> Nueva entrada
          </button>
        </div>
      )}

      {/* ------------------------------- CALENDARIO ---------------------------- */}
      {db.view === "calendar" &&
        (() => {
          const fechaProp = db.properties.find((p) => p.type === "date");
          if (!fechaProp) {
            return (
              <p className="rounded-[6px] bg-surface-hover px-3 py-6 text-center text-[13px] text-fg-tenue">
                El calendario necesita una propiedad de tipo fecha. Agregala desde{" "}
                <span className="font-medium">Propiedades</span>.
              </p>
            );
          }

          const primero = new Date(mes);
          const anio = primero.getFullYear();
          const mesIdx = primero.getMonth();
          const hoy = new Date();
          const hoyClave = dayKeyDe(hoy.getTime());

          // la semana arranca el lunes; 42 celdas cubren cualquier mes
          const desfase = (primero.getDay() + 6) % 7;
          const celdas: { clave: string; dia: number; delMes: boolean }[] = [];
          for (let i = 0; i < 42; i += 1) {
            const d = new Date(anio, mesIdx, i - desfase + 1);
            celdas.push({
              clave: dayKeyDe(d.getTime()),
              dia: d.getDate(),
              delMes: d.getMonth() === mesIdx,
            });
          }

          /**
           * Qué se dibuja cada día.
           *
           * Una fila que se repite aparece también en sus próximas apariciones
           * (en gris y con borde punteado): es justo lo que las plantillas de la
           * app de referencia no muestran hasta que llega el día, y de lo que
           * todos se quejan al planificar la semana.
           */
          const desdeGrid = parseDay(celdas[0]?.clave) ?? Date.now();
          const hastaGrid = parseDay(celdas[celdas.length - 1]?.clave) ?? Date.now();
          const porDia = new Map<string, { row: DbRow; fantasma: boolean }[]>();
          for (const row of rows) {
            const dia = parseDay(row.cells[fechaProp.id]);
            if (dia === null) continue;
            const rep = repeticionValida(row.repeat);
            const fechas = rep ? ocurrencias(dia, rep, desdeGrid, hastaGrid + 86_399_999) : [dia];
            for (const ts of fechas) {
              const clave = dayKeyDe(ts);
              porDia.set(clave, [...(porDia.get(clave) ?? []), { row, fantasma: ts !== dia }]);
            }
          }
          const sinFecha = rows.filter((row) => parseDay(row.cells[fechaProp.id]) === null);
          const moverMes = (delta: number) => setMes(new Date(anio, mesIdx + delta, 1).getTime());
          // "noviembre de 2026" → "Noviembre de 2026": la clase `capitalize` de
          // Tailwind pone mayúscula en cada palabra y deja "Noviembre De 2026".
          const crudo = primero.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
          const nombreMes = crudo.charAt(0).toUpperCase() + crudo.slice(1);

          return (
            <div className="rounded-[8px] border border-line">
              <div className="flex items-center gap-2 border-b border-line px-2 py-1.5">
                <button type="button" data-cal-prev aria-label="Mes anterior" onClick={() => moverMes(-1)} className="icon-btn">
                  <Icon name="chevron-left" size={14} />
                </button>
                <button
                  type="button"
                  data-cal-today
                  onClick={() => {
                    const h = new Date();
                    setMes(new Date(h.getFullYear(), h.getMonth(), 1).getTime());
                  }}
                  className="rounded-[4px] border border-line px-2 py-[3px] text-[12px] text-fg/70 hover:bg-surface-hover"
                >
                  Hoy
                </button>
                <button type="button" data-cal-next aria-label="Mes siguiente" onClick={() => moverMes(1)} className="icon-btn">
                  <Icon name="chevron-right" size={14} />
                </button>
                <span data-cal-label className="ml-1 text-[13px] font-medium text-fg">
                  {nombreMes}
                </span>
                <span className="ml-auto text-[11.5px] text-fg-tenue">{rows.length - sinFecha.length} con fecha</span>
              </div>

              <div className="grid grid-cols-7 border-b border-line bg-surface-hover/40">
                {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => (
                  <div key={d} className="px-1.5 py-1 text-[11px] font-medium text-fg-tenue">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {celdas.map((c) => {
                  const delDia = porDia.get(c.clave) ?? [];
                  const esHoy = c.clave === hoyClave;
                  return (
                    <div
                      key={c.clave}
                      data-cal-day={c.clave}
                      data-today={esHoy ? "" : undefined}
                      className={cx(
                        "group/day relative min-h-[74px] border-b border-r border-line p-1 last:border-r-0",
                        c.delMes ? "bg-surface" : "bg-surface-hover/20",
                      )}
                    >
                      <div className="mb-0.5 flex items-center gap-1">
                        <span
                          className={cx(
                            "flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-[3px] text-[11px]",
                            esHoy ? "bg-[#eb5757] font-semibold text-white" : c.delMes ? "text-fg-tenue" : "text-fg/25",
                          )}
                        >
                          {c.dia}
                        </span>
                        <button
                          type="button"
                          data-add-day={c.clave}
                          aria-label={`Agregar entrada el ${c.clave}`}
                          onClick={() => addRow(page.id, { [titleProp.id]: "", [fechaProp.id]: c.clave })}
                          className="ml-auto flex h-[15px] w-[15px] items-center justify-center rounded-[3px] text-fg-tenue opacity-0 transition-opacity hover:bg-fg/[0.08] hover:text-fg/70 group-hover/day:opacity-100"
                        >
                          <Icon name="plus" size={11} />
                        </button>
                      </div>
                      <div className="flex flex-col gap-[2px]">
                        {delDia.map(({ row, fantasma }) => (
                          <button
                            key={`${row.id}-${fantasma ? "rep" : "dia"}`}
                            type="button"
                            data-cal-chip={fantasma ? undefined : row.id}
                            data-cal-repeat={fantasma ? row.id : undefined}
                            title={fantasma ? `${tituloDeFila(page, row)} · se repite` : tituloDeFila(page, row)}
                            onClick={() => setUI({ peekRowId: row.id })}
                            className={cx(
                              "w-full truncate rounded-[3px] px-1 py-[1px] text-left text-[11.5px]",
                              fantasma
                                ? "border border-dashed border-accent/40 text-fg-tenue hover:bg-accent/10"
                                : "bg-accent/[0.12] text-fg/80 hover:bg-accent/20",
                            )}
                          >
                            {fantasma ? "↻ " : ""}
                            {tituloDeFila(page, row) || "Sin título"}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {sinFecha.length > 0 && (
                <div className="border-t border-line px-2 py-2">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                    Sin fecha · {sinFecha.length}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {sinFecha.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setUI({ peekRowId: row.id })}
                        className="rounded-[3px] border border-line px-1.5 py-[1px] text-[11.5px] text-fg-tenue hover:bg-surface-hover"
                      >
                        {tituloDeFila(page, row)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* -------------------------------- GALERÍA ------------------------------ */}
      {db.view === "gallery" && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((row) => {
            const hue = hashHue(row.id);
            const fecha = db.properties.find((p) => p.type === "date");
            const dia = fecha ? parseDay(row.cells[fecha.id]) : null;
            const etiquetas = db.properties.filter((p) => ["select", "status"].includes(p.type));
            return (
              <div
                key={row.id}
                data-gallery-card={row.id}
                className="group/card overflow-hidden rounded-[8px] border border-line bg-surface transition-shadow hover:shadow-[0_2px_12px_rgba(15,15,15,0.09)]"
              >
                <button
                  type="button"
                  onClick={() => setUI({ peekRowId: row.id })}
                  aria-label={`Abrir ${tituloDeFila(page, row)}`}
                  className="flex h-[86px] w-full items-center justify-center"
                  style={{
                    background: `linear-gradient(135deg, hsl(${hue} 68% 93%), hsl(${(hue + 46) % 360} 62% 85%))`,
                  }}
                >
                  <span
                    className="text-[24px] font-semibold"
                    style={{ color: `hsl(${hue} 42% 40%)` }}
                  >
                    {tituloDeFila(page, row).trim().charAt(0).toUpperCase() || "·"}
                  </span>
                </button>
                <div className="min-w-0 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => setUI({ peekRowId: row.id })}
                    className="block w-full truncate text-left text-[13px] font-medium text-fg hover:underline"
                  >
                    {tituloDeFila(page, row)}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {etiquetas.map((p) => {
                      const o = p.options?.find((x) => x.id === row.cells[p.id]);
                      return o ? (
                        <Pill key={p.id} color={o.color} dark={theme === "dark"}>
                          {o.name}
                        </Pill>
                      ) : null;
                    })}
                    {db.properties
                      .filter((p) => p.type === "person")
                      .map((p) => {
                        const person = personById(String(row.cells[p.id] ?? ""));
                        return person ? <Avatar key={p.id} person={person} size={16} /> : null;
                      })}
                  </div>
                  {dia !== null ? (
                    <p className="mt-1 text-[11.5px] text-fg-tenue">{diaCorto(dia)}</p>
                  ) : null}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            data-gallery-new
            onClick={() => addRow(page.id, { [titleProp.id]: "" })}
            className="flex h-full min-h-[150px] flex-col items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-line text-[12.5px] text-fg-tenue transition-colors hover:bg-surface-hover hover:text-fg/70"
          >
            <Icon name="plus" size={16} />
            Nueva entrada
          </button>
        </div>
      )}

      {/* ------------------------------ CRONOLOGÍA ----------------------------- */}
      {db.view === "timeline" &&
        (() => {
          const fechaProp = db.properties.find((p) => p.type === "date");
          if (!fechaProp) {
            return (
              <p className="rounded-[6px] bg-surface-hover px-3 py-6 text-center text-[13px] text-fg-tenue">
                La cronología necesita una propiedad de tipo fecha. Agregala desde{" "}
                <span className="font-medium">Propiedades</span>.
              </p>
            );
          }

          /**
           * Cronología con dependencias (informe #27).
           *
           * Desde la ola 41 una fecha puede ser un rango, así que la barra dibuja
           * **de inicio a fin** en vez de un hito suelto. Con la propiedad
           * «Depende de» se agregan dos cosas que una lista de fechas no dice:
           * las flechas de quién espera a quién y el **camino crítico**, la cadena
           * más larga de trabajo encadenado —si algo de ahí se atrasa, se atrasa
           * el final—.
           *
           * La fecha que puso el usuario es el **piso**: una dependencia sólo puede
           * empujar una tarea hacia adelante, nunca adelantarla. Cuando la fila
           * arranca antes de que termine la anterior, la flecha va en rojo y la
           * fila lleva el aviso: es información, no un error que se corrija solo.
           */
          const conFecha = rows
            .map((row) => ({
              row,
              inicio: parseDay(inicioDe(row.cells[fechaProp.id])),
              fin: parseDay(finDe(row.cells[fechaProp.id])),
            }))
            .filter((x): x is { row: DbRow; inicio: number; fin: number } => x.inicio !== null && x.fin !== null)
            .sort((a, b) => a.inicio - b.inicio);
          const sinFecha = rows.filter((row) => parseDay(inicioDe(row.cells[fechaProp.id])) === null);

          const hoy = new Date();
          hoy.setHours(0, 0, 0, 0);
          const marcas = [...conFecha.map((x) => x.inicio), ...conFecha.map((x) => x.fin), hoy.getTime()];
          const desde = new Date(Math.min(...marcas));
          const hasta = new Date(Math.max(...marcas));
          desde.setDate(1);
          hasta.setMonth(hasta.getMonth() + 1, 0);
          const inicioEje = desde.getTime();
          const span = Math.max(1, hasta.getTime() - inicioEje);
          const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - inicioEje) / span) * 100));

          const depProp = db.properties.find((p) => p.type === "depende_de");
          const deps = new Map<string, string[]>();
          for (const { row } of conFecha) deps.set(row.id, dependenciasDe(row, depProp));

          /** Día del proyecto, en enteros: el CPM trabaja en días, no en horas. */
          const dia0 = Math.min(...conFecha.map((x) => x.inicio));
          const criticidad = caminoCritico(
            conFecha.map((x) => ({
              id: x.row.id,
              inicio: Math.round((x.inicio - dia0) / 86_400_000),
              duracion: diasDeTarea(new Date(x.inicio), new Date(x.fin)),
            })),
            deps,
          );

          /** La fecha de cada barra, en el orden en que se dibujan. */
          const yDeFila = new Map(conFecha.map((x, i) => [x.row.id, i * 100 + 50]));
          const aristas: { de: string; a: string; rota: boolean }[] = [];
          for (const { row, inicio } of conFecha) {
            for (const dep of deps.get(row.id) ?? []) {
              const previa = conFecha.find((x) => x.row.id === dep);
              if (!previa) continue;
              aristas.push({ de: dep, a: row.id, rota: inicio < previa.fin });
            }
          }
          const criticas = new Set(criticidad.camino);
          const cuantas = criticidad.camino.length;

          const ALTO = 32; // alto fijo de cada fila: la capa de flechas lo necesita

          return (
            <div className="rounded-[8px] border border-line">
              <div className="relative h-[26px] border-b border-line bg-surface-hover/40">
                {monthTicks(inicioEje, hasta.getTime()).map((tick) => (
                  <span
                    key={tick.at}
                    data-timeline-tick={tick.label}
                    className="absolute top-1.5 whitespace-nowrap pl-1 text-[11px] text-fg-tenue"
                    style={{ left: `calc(164px + (100% - 246px) * ${(pct(tick.at) / 100).toFixed(4)})` }}
                  >
                    {tick.label}
                  </span>
                ))}
              </div>

              <ul className="relative">
                {/* línea de hoy: la referencia que uno busca primero */}
                <div
                  data-timeline-today
                  className="pointer-events-none absolute top-0 h-full w-px bg-accent/40"
                  style={{ left: `calc(164px + (100% - 246px) * ${(pct(hoy.getTime()) / 100).toFixed(4)})` }}
                  aria-hidden
                />

                {/* flechas de dependencia: una sola capa SVG sobre la columna de barras */}
                {aristas.length > 0 && (
                  <svg
                    data-timeline-flechas={aristas.length}
                    className="pointer-events-none absolute top-0"
                    style={{ left: 164, width: "calc(100% - 246px)", height: conFecha.length * ALTO }}
                    viewBox={`0 0 100 ${conFecha.length * 100}`}
                    preserveAspectRatio="none"
                    aria-hidden
                  >
                    {aristas.map((a) => {
                      const y1 = yDeFila.get(a.de) ?? 0;
                      const y2 = yDeFila.get(a.a) ?? 0;
                      const previa = conFecha.find((x) => x.row.id === a.de);
                      const esta = conFecha.find((x) => x.row.id === a.a);
                      if (!previa || !esta) return null;
                      const x1 = pct(previa.fin);
                      const x2 = pct(esta.inicio);
                      /**
                       * Codo: sale del final de la barra, baja hasta la fila de la
                       * siguiente y entra por su inicio. Si la segunda empieza a la
                       * izquierda, el codo se abre 2 % para no quedar encima de la
                       * primera barra.
                       */
                      const medio = x2 > x1 ? x1 + Math.min(1.5, (x2 - x1) / 2) : x1 + 2;
                      return (
                        <path
                          key={`${a.de}-${a.a}`}
                          data-timeline-flecha={`${a.de}>${a.a}`}
                          data-flecha-rota={a.rota ? "1" : undefined}
                          d={`M ${x1} ${y1} L ${medio} ${y1} L ${medio} ${y2} L ${x2} ${y2}`}
                          fill="none"
                          stroke={a.rota ? "#eb5757" : "rgba(35,131,226,0.55)"}
                          strokeWidth={1.5}
                          strokeDasharray={a.rota ? "3 2.5" : undefined}
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })}
                  </svg>
                )}

                {conFecha.map(({ row, inicio, fin }, i) => {
                  const t = criticidad.porFila.get(row.id);
                  const esCritica = criticas.has(row.id);
                  const ancho = Math.max(0.6, pct(fin) - pct(inicio));
                  return (
                    <li
                      key={row.id}
                      data-timeline-row={row.id}
                      style={{ height: ALTO }}
                      className={cx(
                        "flex items-center gap-2 border-b border-line last:border-0 hover:bg-surface-hover/30",
                        i % 2 === 1 && "bg-surface-hover/20",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setUI({ peekRowId: row.id })}
                        title={tituloDeFila(page, row)}
                        className="w-[156px] shrink-0 truncate pl-2 text-left text-[12.5px] text-fg/85 hover:underline"
                      >
                        {tituloDeFila(page, row)}
                      </button>
                      <div className="relative h-[20px] flex-1">
                        <span
                          data-timeline-bar={row.id}
                          data-critica={esCritica ? "1" : undefined}
                          data-holgura={t ? String(t.holgura) : undefined}
                          className={cx(
                            "absolute top-[3px] h-[14px] min-w-[8px] rounded-[3px]",
                            esCritica ? "bg-[#eb5757]" : "bg-accent/85",
                          )}
                          style={{ left: `${pct(inicio)}%`, width: `${ancho}%` }}
                          title={`${diaCorto(inicio)}${fin !== inicio ? ` → ${diaCorto(fin)}` : ""}${
                            t ? ` · ${t.duracion} d · holgura ${t.holgura} d` : ""
                          }`}
                        />
                      </div>
                      <span className="w-[74px] shrink-0 pr-2 text-right text-[11.5px] tabular-nums text-fg-tenue">
                        {diaCorto(inicio)}
                      </span>
                    </li>
                  );
                })}
                {conFecha.length === 0 && (
                  <li className="px-3 py-6 text-center text-[13px] text-fg-tenue">
                    Ningúna entrada tiene fecha todavía.
                  </li>
                )}
              </ul>

              {/* el resumen del camino crítico: sin esto las barras rojas no se explican */}
              {conFecha.length > 0 && depProp && (
                <div
                  data-camino-critico={criticidad.dias}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-2 py-1.5 text-[11.5px] text-fg-tenue"
                >
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-[8px] w-[8px] rounded-[2px] bg-[#eb5757]" />
                    Camino crítico: <span className="font-medium text-fg/70">{cuantas}</span>{" "}
                    {cuantas === 1 ? "tarea" : "tareas"} ·{" "}
                    <span className="font-medium text-fg/70">{criticidad.dias}</span> días de trabajo
                    <span className="text-fg-tenue"> · el proyecto ocupa {criticidad.span}</span>
                  </span>
                  {criticidad.camino.length > 0 && (
                    <span className="truncate">
                      {criticidad.camino
                        .map((id) => {
                          const f = conFecha.find((x) => x.row.id === id);
                          return f ? tituloDeFila(page, f.row) : "";
                        })
                        .join(" → ")}
                    </span>
                  )}
                  {aristas.some((a) => a.rota) && (
                    <span data-camino-roto className="text-[#eb5757]">
                      Hay {aristas.filter((a) => a.rota).length} dependencia(s) que empiezan antes de que termine la anterior
                    </span>
                  )}
                </div>
              )}

              {sinFecha.length > 0 && (
                <div className="border-t border-line px-2 py-2">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                    Sin fecha · {sinFecha.length}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {sinFecha.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setUI({ peekRowId: row.id })}
                        className="rounded-[4px] bg-surface-hover px-2 py-[3px] text-[12px] text-fg/70 hover:text-fg"
                      >
                        {tituloDeFila(page, row)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* -------------------------------- PEEK -------------------------------- */}
      {peekRow && (
        <div data-row-peek className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal>
          <div className="absolute inset-0 bg-black/20 fade-in" onClick={() => setUI({ peekRowId: null })} />
          <aside className="relative flex h-full w-full max-w-[560px] flex-col overflow-y-auto border-l border-line bg-surface shadow-2xl fade-in">
            <div className="flex items-center gap-1 px-3 py-2">
              <span className="text-[13px] text-fg-tenue">Fila</span>
              <div className="ml-auto flex items-center">
                <button
                  type="button"
                  data-guardar-plantilla
                  aria-label="Guardar como plantilla"
                  title={
                    plantillaGuardada
                      ? "Plantilla guardada"
                      : "Guardar esta fila como plantilla"
                  }
                  onClick={() => {
                    /*
                      Se guardan todas las celdas menos el título: dos entradas
                      hechas con la misma plantilla no deberían llamarse igual.
                    */
                    const celdas: Record<string, CellValue> = {};
                    for (const [clave, valor] of Object.entries(peekRow.cells)) {
                      if (clave !== titleProp.id) celdas[clave] = valor;
                    }
                    addTemplate(page.id, tituloDeFila(page, peekRow) || "Plantilla", celdas);
                    setPlantillaGuardada(true);
                    window.setTimeout(() => setPlantillaGuardada(false), 1600);
                  }}
                  className={cx("icon-btn", plantillaGuardada && "text-[#448361]")}
                >
                  <Icon name={plantillaGuardada ? "check" : "template"} size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteRow(page.id, peekRow.id);
                    setUI({ peekRowId: null });
                  }}
                  className="icon-btn hover:text-[#eb5757]"
                  aria-label="Eliminar fila"
                >
                  <Icon name="trash" size={16} />
                </button>
                <button type="button" onClick={() => setUI({ peekRowId: null })} className="icon-btn" aria-label="Cerrar">
                  <Icon name="x" size={16} />
                </button>
              </div>
            </div>

            <div className="px-8 pb-10">
              <input
                key={peekRow.id}
                defaultValue={tituloDeFila(page, peekRow)}
                onBlur={(e) => updateCell(page.id, peekRow.id, titleProp.id, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="w-full bg-transparent text-[28px] font-bold leading-tight tracking-tight text-fg outline-none placeholder:text-fg/25"
                placeholder="Sin título"
              />

              <div className="mt-4 space-y-1">
                {db.properties
                  .filter((p) => p.type !== "title")
                  .map((p) => (
                    <div key={p.id} className="flex items-center gap-2">
                      <span className="flex w-[130px] shrink-0 items-center gap-1.5 text-[13px] text-fg-tenue">
                        <Icon name={propIcon(p.type)} size={12} className="opacity-50" />
                        {p.name}
                      </span>
                      <div className="min-w-0 flex-1">{renderCell(p, peekRow)}</div>
                    </div>
                  ))}
              </div>

              {/* ---------------------------- repetición --------------------------- */}
              <div data-repeat-panel className="mt-5 rounded-[6px] border border-line px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Icon name="repeat" size={14} className="shrink-0 text-fg-tenue" />
                  <span className="text-[13px] text-fg-tenue">Repetir</span>
                  <select
                    data-repeat-select
                    value={
                      REPETICIONES.find(
                        (r) =>
                          r.cada === peekRow.repeat?.cada && r.unidad === peekRow.repeat?.unidad,
                      )?.id ?? "no"
                    }
                    onChange={(e) => {
                      const elegida = REPETICIONES.find((r) => r.id === e.target.value);
                      setRowRepeat(
                        page.id,
                        peekRow.id,
                        elegida ? { cada: elegida.cada, unidad: elegida.unidad } : null,
                      );
                    }}
                    className="ml-auto rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-fg outline-none"
                  >
                    <option value="no">No se repite</option>
                    {REPETICIONES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.texto}
                      </option>
                    ))}
                  </select>
                </div>

                {peekRow.repeat && (
                  <div className="mt-2 flex items-center gap-2 border-t border-line pt-2">
                    <span data-repeat-estado className="text-[12px] text-fg-tenue">
                      {textoRepeticion(repeticionValida(peekRow.repeat))} · aparece en el
                      calendario por adelantado
                    </span>
                    <button
                      type="button"
                      data-repeat-avanzar
                      onClick={() => avanzarRepeticion(page.id, peekRow.id)}
                      className="ml-auto shrink-0 rounded-[4px] bg-accent px-2 py-1 text-[12px] font-medium text-white hover:opacity-90"
                    >
                      Completar y pasar a la próxima
                    </button>
                  </div>
                )}

                {!peekRow.repeat && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg-tenue">
                    Sin repetición, la fila es un evento único. Con repetición, el calendario
                    muestra sus próximas apariciones sin duplicar la fila.
                  </p>
                )}
              </div>

              <div className="mt-6 rounded-[4px] border border-dashed border-line px-3 py-4 text-[13px] text-fg-tenue">
                El cuerpo de la fila (bloques de contenido) queda como próximo paso — ver README.
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* contador de resultados */}
      <div className="mt-2 flex items-center gap-2 text-[12px] text-fg-tenue">
        <span>
          {rows.length} de {db.rows.length} filas
        </span>
        {db.filter && (
          <button
            type="button"
            onClick={() => patchDatabase(page.id, { filter: null })}
            className="rounded-[3px] bg-surface-hover px-1.5 py-[1px] hover:text-fg/70"
          >
            quitar filtro ✕
          </button>
        )}
        <span className="hidden">{COLOR_KEYS.length + (DARK ? 1 : 0)}</span>
      </div>
    </div>
  );
}
