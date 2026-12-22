/**
 * Lectura de una base **por vista con nombre** (informes #32 y #33).
 *
 * La pantalla de la base usa los campos planos de `Database` porque muestra la
 * vista activa. Una base incrustada o un widget de panel miran **otra** vista de
 * otra base, así que necesitan lo mismo pero en función: `filasDeVista`,
 * `propsDeVista` y `configDeVista` resuelven la configuración guardada de esa
 * vista (o la plana, si nunca se guardó) sin tocar el estado.
 */
import { aplicarFiltros } from "./filters";
import { textoFormula } from "./formulas";
import { formatearNumero } from "./props";
import { idsRelacion, textoRelacion, textoRollup } from "./relaciones";
import type { CellValue, Database, DbRow, Page, Property, ViewConfig } from "./types";

/**
 * Configuración de una vista con nombre.
 *
 * La vista **activa** se lee de los campos planos de `Database`: son los que la
 * pantalla de la base edita en vivo y los que se guardan al cambiar de vista. Los
 * guardados de una vista que no está abierta son su foto. Sin esta distinción una
 * incrustación de la vista activa mostraría la configuración de cuando se creó.
 */
export function configDeVista(db: Database, vistaId?: string): ViewConfig {
  const id = vistaId || db.vistaActiva || db.vistas?.[0]?.id;
  const esActiva = !vistaId || vistaId === db.vistaActiva;
  const guardada = !esActiva && id ? db.viewConfig?.[id] : undefined;
  if (guardada) return guardada;
  return {
    view: db.view,
    filter: db.filter ?? null,
    sorts: db.sorts ?? [],
    groupBy: db.groupBy ?? "",
    ocultas: db.ocultas ?? [],
    anchos: db.anchos ?? {},
    colapsadas: db.colapsadas ?? [],
    calculos: db.calculos ?? {},
  };
}

/** nombre legible de una vista, para los encabezados de la incrustación */
export function nombreDeVista(db: Database, vistaId?: string): string {
  const id = vistaId || db.vistaActiva;
  return db.vistas?.find((v) => v.id === id)?.name ?? "Vista";
}

/** propiedades visibles de una vista, en el orden de la base */
export function propsDeVista(db: Database, vistaId?: string): Property[] {
  const ocultas = new Set(configDeVista(db, vistaId).ocultas ?? []);
  return db.properties.filter((p) => !ocultas.has(p.id));
}

/**
 * Value ordenable de una celda: los ids de opción y de relación se ordenan por su
 * **nombre**, no por su id (si no, el orden cambia cada vez que se regenera un id).
 */
function valorOrdenable(prop: Property, row: DbRow, pages: Record<string, Page>): string | number | null {
  const v = row.cells[prop.id];
  if (v === null || v === undefined || v === "") return null;
  if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
    const ids = String(v).split(",").filter(Boolean);
    const nombres = ids.map((id) => prop.options?.find((o) => o.id === id)?.name ?? "");
    return nombres.filter(Boolean).join(", ");
  }
  if (prop.type === "relacion") {
    const page = pages[prop.relacion?.dbId ?? ""];
    const rows = page?.database?.rows ?? [];
    return idsRelacion(v)
      .map((id) => rows.find((r) => r.id === id)?.cells.title ?? "")
      .join(", ");
  }
  if (prop.type === "checkbox") return v === true ? 1 : 0;
  if (prop.type === "number") return Number(v) || 0;
  return String(v);
}

/** filas de una vista: filtro simple, filtros avanzados y orden, igual que la base */
export function filasDeVista(db: Database, vistaId: string | undefined, pages: Record<string, Page>): DbRow[] {
  const config = configDeVista(db, vistaId);
  let out = [...db.rows];
  const filtro = config.filter;
  if (filtro) out = out.filter((r) => r.cells[filtro.propertyId] === filtro.optionId);
  out = aplicarFiltros(out, db.properties, db.filtros ?? [], db.combinador ?? "y");
  for (const s of [...(config.sorts ?? [])].reverse()) {
    const prop = db.properties.find((p) => p.id === s.propertyId);
    if (!prop) continue;
    out.sort((a, b) => {
      const av = valorOrdenable(prop, a, pages);
      const bv = valorOrdenable(prop, b, pages);
      if (av === bv) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      const cmp = String(av).localeCompare(String(bv), "es", { numeric: true });
      return s.dir === "asc" ? cmp : -cmp;
    });
  }
  return out;
}

/**
 * Texto de una celda para las tablas incrustadas y los widgets (sólo lectura).
 *
 * Es el mismo criterio que la vista Feed: lo que el usuario ve. Las columnas
 * calculadas se evalúan —fórmula y rollup— porque no tienen celda guardada, y las
 * relaciones se resuelven al título de la fila destino.
 */
export function textoDeCelda(
  prop: Property,
  row: DbRow,
  props: Property[],
  pages: Record<string, Page>,
): string {
  const v: CellValue = row.cells[prop.id];
  if (prop.type === "formula") return textoFormula(prop, { row, props, pages });
  if (prop.type === "rollup") return textoRollup(prop, { row, props, pages });
  if (prop.type === "relacion") return textoRelacion(prop, v, pages);
  if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
    const ids = String(v ?? "").split(",").filter(Boolean);
    return ids
      .map((id) => prop.options?.find((o) => o.id === id)?.name ?? "")
      .filter(Boolean)
      .join(", ");
  }
  if (prop.type === "checkbox") return v === true ? "Sí" : "";
  if (prop.type === "number") {
    return v === "" || v === null || v === undefined ? "" : formatearNumero(v, prop.numberFormat ?? "numero");
  }
  if (prop.type === "creado" || prop.type === "editado") {
    const fecha = prop.type === "creado" ? row.createdAt : row.updatedAt;
    return fecha ? String(fecha).slice(0, 10) : "";
  }
  return typeof v === "string" ? v : v === null || v === undefined ? "" : String(v);
}

/** cuántas filas tiene una vista (para el widget de número grande) */
export function cuentaDeVista(db: Database, vistaId: string | undefined, pages: Record<string, Page>): number {
  return filasDeVista(db, vistaId, pages).length;
}
