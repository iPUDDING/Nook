/**
 * Validación y saneamiento del estado **persistido**.
 *
 * Por qué existe
 * --------------
 * `zustand/persist` no valida nada al rehidratar: hace `JSON.parse` y le cree al
 * resultado. Su propia documentación lo dice —«does not perform any runtime
 * validation … corrupt, stale, or tampered data will not be caught at runtime»—
 * y el modo de falla acá es el peor posible: con `{"pages": null}` guardado en
 * `localStorage` la app arrancaba con `pages: null` y moría en el primer render
 * («Cannot read properties of null (reading 'pg_home')»), dejando una pantalla
 * de «Application error» y **ninguna forma de recuperar el workspace** desde la
 * interfaz.
 *
 * Cómo
 * ----
 * Se valida campo por campo, se descarta lo que no tiene forma de página y se
 * **repara** lo que se puede reparar en vez de tirar todo: un `title` numérico
 * pasa a texto, un bloque sin `id` desaparece, un `parentId` que apunta a una
 * página que ya no existe se sube a la raíz, un ciclo de padres se corta. La
 * regla es la misma que en el resto de la app: nunca se pierde una nota por un
 * dato raro, y nunca se renderiza algo que no tenga la forma esperada.
 *
 * El HTML de los bloques pasa además por `sanitizeBlocks` (lista blanca): un
 * `localStorage` editado a mano no puede inyectar `<img onerror>` en cada
 * apertura.
 */

import { sanitizeInlineHtml } from "./sanitize";
import { escaparHtml, htmlConFormulas } from "./math";
import { repeticionValida } from "./repeat";
import { sanitizeMedia } from "./media";
import { esLenguaje } from "./highlight";
import { embedDe, urlDeEnlace } from "./enlaces";
import { PROP_TYPES } from "./props";
import type { FiltroCond, OperadorFiltro } from "./filters";
import { isPlanTier } from "./plan";
import {
  DEFAULT_BAR,
  DEFAULT_POMODORO,
  DEFAULT_READING,
  DEFAULT_TTS,
  MEMBER_ROLES,
  type Aviso,
  type BarPos,
  type Block,
  type BookmarkData,
  type BotonAccion,
  type BlockType,
  type CalculoColumna,
  type CellValue,
  type Comentario,
  type ChartCalculo,
  type ChartConfig,
  type ChartKind,
  type DbTemplate,
  type ColorKey,
  type Database,
  type DbRow,
  type DbView,
  type FileMeta,
  type Member,
  type MemberRole,
  type Page,
  type PomodoroDay,
  type PomodoroPrefs,
  type Property,
  type ReadingPrefs,
  type SelectOption,
  type SyncedData,
  type Automatizacion,
  type BaseIncrustada,
  type BotonBloque,
  type PanelDatos,
  type Widget,
  type TableData,
  type Theme,
  type Team,
  type EventoAuditoria,
  type TtsPrefs,
} from "./types";
import type { PlanState } from "./plan";
import type { PronRule } from "./speech";

/* ========================================================================== */
/*                            Catálogos cerrados                              */
/* ========================================================================== */

const BLOCK_TYPES: BlockType[] = [
  "paragraph",
  "h1",
  "h2",
  "h3",
  "bulleted",
  "numbered",
  "todo",
  "toggle",
  "quote",
  "callout",
  "divider",
  "code",
  "table",
  "media",
  "math",
  "bookmark",
  "synced",
  "base",
  "panel",
  "boton",
];

const VIEWS: DbView[] = [
  "table",
  "board",
  "list",
  "gallery",
  "timeline",
  "calendar",
  "feed",
  "form",
  "chart",
];

/** Formas y cálculos admitidos en un gráfico: listas cerradas, como el resto. */
const CHART_KINDS: ChartKind[] = ["barra", "barra-h", "linea", "dona", "numero"];
const CHART_CALCULOS: ChartCalculo[] = ["suma", "promedio", "contar", "max", "min"];

/**
 * Cálculos admitidos en el pie de la tabla. Es una lista cerrada a propósito: lo
 * que llega de un respaldo ajeno no puede inventar operaciones.
 */
const CALCULOS: CalculoColumna[] = [
  "contar",
  "llenos",
  "vacios",
  "suma",
  "media",
  "mediana",
  "min",
  "max",
  "rango",
  "marcados",
];

/** Igual que `colapsadasValidas`, pero para el pie de la tabla. */
function calculosValidos(raw: unknown, props: Set<string>): Record<string, CalculoColumna> {
  if (!esObjeto(raw)) return {};
  const out: Record<string, CalculoColumna> = {};
  let n = 0;
  for (const [clave, valor] of Object.entries(raw)) {
    if (n >= 40) break;
    if (!props.has(clave)) continue;
    if (typeof valor !== "string" || !(CALCULOS as string[]).includes(valor)) continue;
    out[clave] = valor as CalculoColumna;
    n++;
  }
  return out;
}

const COLORES: ColorKey[] = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "red",
];

const PAPERS = ["white", "sepia", "gray", "black"] as const;
const DOCKS = ["float", "left", "right"] as const;

/* ========================================================================== */
/*                          Ayudas de validación                              */
/* ========================================================================== */

const texto = (v: unknown, porDefecto = ""): string => (typeof v === "string" ? v : porDefecto);

const textoONulo = (v: unknown): string | null => (typeof v === "string" ? v : null);

const numero = (v: unknown, porDefecto: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : porDefecto;

const booleano = (v: unknown, porDefecto = false): boolean => (typeof v === "boolean" ? v : porDefecto);

const enLista = <T extends string>(v: unknown, lista: readonly T[], porDefecto: T): T =>
  typeof v === "string" && (lista as readonly string[]).includes(v) ? (v as T) : porDefecto;

/** número dentro de un rango; cualquier otra cosa vuelve al valor de fábrica */
const acotado = (v: unknown, min: number, max: number, porDefecto: number): number => {
  const n = numero(v, porDefecto);
  return Math.min(max, Math.max(min, n));
};

/** id corto y único para reemplazar los que vienen vacíos o repetidos */
let contador = 0;
const idNuevo = (prefijo: string) => {
  contador += 1;
  return `${prefijo}_fix${Date.now().toString(36)}${contador}`;
};

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/* ========================================================================== */
/*                                 Bloques                                    */
/* ========================================================================== */

/** Anchos 1..6 por columna, o `undefined` si son todos iguales o no hay. */
function anchor(raw: unknown[], columnas: number): number[] | undefined {
  if (!raw.length) return undefined;
  const out = Array.from({ length: columnas }, (_, i) => Math.round(acotado(raw[i], 1, 6, 1)));
  return out.every((n) => n === out[0]) ? undefined : out;
}

function tablaValida(raw: unknown): TableData | undefined {
  if (!esObjeto(raw)) return undefined;
  const header = Array.isArray(raw.header)
    ? raw.header.map((c) => htmlConFormulas(sanitizeInlineHtml(texto(c))))
    : [];
  const rows = Array.isArray(raw.rows)
    ? raw.rows
        .filter((f): f is unknown[] => Array.isArray(f))
        .map((f) => f.map((c) => htmlConFormulas(sanitizeInlineHtml(texto(c)))))
    : [];
  // una tabla sin encabezado ni filas no es una tabla: se deja que el bloque
  // caiga a párrafo en vez de dibujar una grilla de 0 × 0
  if (!header.length && !rows.length) return undefined;
  const columnas = Math.max(header.length, ...rows.map((f) => f.length), 1);
  const alignRaw: unknown[] = Array.isArray(raw.align) ? raw.align : [];
  const align = alignRaw.length
    ? Array.from({ length: columnas }, (_, i) => enLista(alignRaw[i], ["left", "center", "right"] as const, "left"))
    : undefined;
  /**
   * Celdas combinadas (informe #13): se validan forma y bordes. Una combinación
   * que se sale de la tabla o que no ocupa más de una celda se descarta; el
   * solapamiento lo resuelve `normalizeTable` al dibujar.
   */
  const mergesRaw = Array.isArray(raw.merges) ? raw.merges : [];
  const merges: { r: number; c: number; w: number; h: number }[] = [];
  for (const m of mergesRaw) {
    if (!esObjeto(m)) continue;
    const r = Math.round(acotado(m.r, 0, Math.max(0, rows.length - 1), 0));
    const c = Math.round(acotado(m.c, 0, Math.max(0, columnas - 1), 0));
    const w = Math.round(acotado(m.w, 1, columnas - c, 1));
    const h = Math.round(acotado(m.h, 1, rows.length - r, 1));
    if (w < 2 && h < 2) continue;
    merges.push({ r, c, w, h });
    if (merges.length >= 200) break;
  }
  /**
   * Estilos por columna (informe #13, 0.50.0): encabezado oculto y anchos. Se
   * validan contra la cantidad de columnas y se descartan si no dicen nada.
   */
  const anchosRaw: unknown[] = Array.isArray(raw.anchos) ? raw.anchos : [];
  const anchos = anchor(anchosRaw, columnas);
  return {
    header: Array.from({ length: columnas }, (_, i) => header[i] ?? ""),
    rows: rows.map((f) => Array.from({ length: columnas }, (_, i) => f[i] ?? "")),
    ...(align ? { align } : {}),
    ...(merges.length ? { merges } : {}),
    ...(raw.sinEncabezado === true ? { sinEncabezado: true } : {}),
    ...(anchos ? { anchos } : {}),
  };
}

/**
 * Ficha de un enlace (informe #9): URL usable o nada.
 *
 * El texto que escribe la persona se recorta a un tamaño razonable —una ficha no
 * es un documento— y `embed` sólo se conserva si hay un video que se pueda ver.
 */
function enlaceValido(raw: unknown): BookmarkData | null {
  if (!esObjeto(raw)) return null;
  const url = urlDeEnlace(raw.url);
  if (!url) return null;
  const dato: BookmarkData = { url };
  const titulo = texto(raw.titulo).slice(0, 200);
  const descripcion = texto(raw.descripcion).slice(0, 500);
  if (titulo) dato.titulo = titulo;
  if (descripcion) dato.descripcion = descripcion;
  // cualquier proveedor reconocido se puede ver adentro (informe #9), no sólo video
  if (booleano(raw.embed) && embedDe(url)) dato.embed = true;
  return dato;
}

/** Los dos ids de un bloque sincronizado, o `null` si falta alguno. */
function sincronizadoValido(raw: unknown): SyncedData | null {
  if (!esObjeto(raw)) return null;
  const pageId = texto(raw.pageId).slice(0, 80);
  const blockId = texto(raw.blockId).slice(0, 80);
  if (!pageId || !blockId) return null;
  return { pageId, blockId };
}

/**
 * Un bloque válido, o `null` si no hay forma de salvarlo.
 *
 * `vistos` evita dos bloques con el mismo id en la misma página: React se queja
 * con `key` repetidas y el foco, el arrastre y el historial apuntan al equivocado.
 */
function bloqueValido(raw: unknown, vistos: Set<string>): Block | null {
  if (!esObjeto(raw)) return null;
  const type = enLista(raw.type, BLOCK_TYPES, "paragraph");
  let id = texto(raw.id);
  if (!id || vistos.has(id)) id = idNuevo("blk");
  vistos.add(id);

  const table = type === "table" ? tablaValida(raw.table) : undefined;
  /**
   * Un bloque multimedia se valida por su ficha (`sanitizeMedia`): sin `fileId`
   * no hay nada que dibujar. Al cargar, un `media` sin archivo vuelve a párrafo
   * igual que una tabla sin filas — si no, quedaría un recuadro vacío que sólo
   * se puede sacar con el mouse.
   */
  const media = type === "media" ? sanitizeMedia(raw.media) : null;
  /** Un enlace guardado sin URL usable no es una ficha: abajo vuelve a párrafo. */
  const bookmark = type === "bookmark" ? enlaceValido(raw.bookmark) : null;
  /**
   * Un bloque sincronizado guarda **dos ids** y nada más. Acá no se comprueba que
   * el original exista —el saneador recibe una página, no el workspace—: eso lo
   * resuelve la pantalla, que si no lo encuentra deja el aviso en vez de un hueco.
   */
  const synced = type === "synced" ? sincronizadoValido(raw.synced) : null;
  /**
   * Base incrustada y panel (informes #33 y #23). Igual que el bloque
   * sincronizado, no se comprueba acá que la página exista —el saneador ve una
   * página, no el workspace—: la pantalla deja el aviso si ya no está. Lo que sí
   * se exige es un id de página: un bloque sin destino vuelve a párrafo.
   */
  const base = type === "base" ? baseIncrustadaValida(raw.base) : null;
  const panel = type === "panel" ? panelValido(raw.panel) : null;
  /** botón de página (informe #14): necesita una etiqueta y una acción usable */
  const boton = type === "boton" ? botonBloqueValido(raw.boton) : null;
  // un bloque «tabla» sin datos se convierte en párrafo: si no, se dibuja vacío
  // y no hay cómo sacarlo con el teclado
  const tipoFinal: BlockType =
    (type === "math" && !texto(raw.html).trim()) ||
    (type === "table" && !table) ||
    (type === "media" && !media) ||
    (type === "bookmark" && !bookmark) ||
    (type === "synced" && !synced) ||
    (type === "base" && !base) ||
    (type === "panel" && !panel) ||
    (type === "boton" && !boton)
      ? "paragraph"
      : type;

  const indent = Math.round(acotado(raw.indent, 0, 4, 0));
  const bloque: Block = {
    id,
    type: tipoFinal,
    // `$…$` de lo ya guardado se tipografía al cargar: si no, la fórmula recién
    // aparece cuando alguien vuelve a escribir en ese bloque
    /**
     * Una ecuación guarda **LaTeX escapado**, no HTML: `\frac{a}{b}` no se
     * tipografía al cargar sino al dibujar, así el original sobrevive intacto y se
     * puede volver a editar (informe #10). Con el saneador de HTML se perdían las
     * barras invertidas y el bloque quedaba en ruido.
     */
    html:
      type === "math"
        ? escaparHtml(texto(raw.html).slice(0, 2000))
        : htmlConFormulas(sanitizeInlineHtml(texto(raw.html))),
    indent,
  };
  /**
   * Fila de columnas (informe #2): un id corto y nada más. Qué bloques quedan en la
   * misma fila lo decide la **posición** (consecutivos), no el id: así una fila rota
   * no deja bloques «colgados» de un grupo que ya no existe.
   */
  if (typeof raw.grupo === "string" && /^col[\w-]{1,24}$/.test(raw.grupo) && indent === 0) {
    bloque.grupo = raw.grupo;
  }
  if (tipoFinal === "todo") bloque.checked = booleano(raw.checked);
  /**
   * Plegado: el desplegable y los **encabezados** (H1/H2/H3) guardan si ocultan a
   * sus hijos. Se sanea para los cuatro tipos; en cualquier otro el campo se
   * descarta, que es lo que evita que un bloque suelto se dibuje «cerrado» sin
   * control para abrirlo.
   */
  if (["toggle", "h1", "h2", "h3"].includes(tipoFinal)) {
    bloque.collapsed = booleano(raw.collapsed, false);
  }
  if (tipoFinal === "callout") bloque.color = enLista(raw.color, COLORES, "blue");
  if (table) bloque.table = table;
  if (media) bloque.media = media;
  if (bookmark) bloque.bookmark = bookmark;
  if (synced) bloque.synced = synced;
  if (base) bloque.base = base;
  if (panel) bloque.panel = panel;
  if (boton) bloque.boton = boton;
  // el lenguaje del bloque de código: sólo los de la lista cerrada
  if (tipoFinal === "code" && esLenguaje(raw.lenguaje)) bloque.lenguaje = raw.lenguaje;
  return bloque;
}

/**
 * Botón de página (informe #14).
 *
 * Se exige lo mínimo para que el botón haga algo: etiqueta, tipo conocido y
 * destino. Un botón sin destino es un botón que no hace nada, así que vuelve a
 * párrafo al cargar en vez de quedar como adorno que nadie puede arreglar.
 */
function botonBloqueValido(raw: unknown): BotonBloque | null {
  if (!esObjeto(raw)) return null;
  const label = texto(raw.label).trim().slice(0, 60) || "Botón";
  const tipo = enLista(raw.tipo, ["abrir", "crear_pagina", "crear_fila", "insertar"] as const, "abrir");
  const valor = texto(raw.valor).trim().slice(0, 400);
  const textoPlano = texto(raw.texto).slice(0, 4000);
  if (tipo === "insertar") return textoPlano.trim() ? { label, tipo, texto: textoPlano } : null;
  if (tipo === "crear_pagina") return { label, tipo, valor: valor || undefined, texto: textoPlano || undefined };
  return valor ? { label, tipo, valor } : null;
}

/** base incrustada: página y, si viene, vista con nombre y tope de filas */
function baseIncrustadaValida(raw: unknown): BaseIncrustada | null {
  if (!esObjeto(raw)) return null;
  const pageId = texto(raw.pageId);
  if (!pageId) return null;
  const out: BaseIncrustada = { pageId };
  const vistaId = texto(raw.vistaId);
  if (vistaId) out.vistaId = vistaId;
  const limite = Math.round(acotado(raw.limite, 1, 20, 5));
  out.limite = limite;
  return out;
}

/**
 * Panel de widgets: como máximo 12 (tres filas de cuatro) y cada uno con una
 * página y un tipo válido. Un widget sin base no se puede dibujar, así que se
 * descarta en vez de dejar una tarjeta vacía.
 */
function panelValido(raw: unknown): PanelDatos | null {
  if (!esObjeto(raw)) return null;
  const widgets: Widget[] = [];
  const vistos = new Set<string>();
  const lista = Array.isArray(raw.widgets) ? raw.widgets : [];
  for (const item of lista) {
    if (widgets.length >= 12) break;
    if (!esObjeto(item)) continue;
    const pageId = texto(item.pageId);
    if (!pageId) continue;
    let id = texto(item.id) || idNuevo("wid");
    if (vistos.has(id)) id = idNuevo("wid");
    vistos.add(id);
    const widget: Widget = { id, pageId, tipo: enLista(item.tipo, ["cuenta", "tabla", "lista"] as const, "cuenta") };
    const vistaId = texto(item.vistaId);
    if (vistaId) widget.vistaId = vistaId;
    widgets.push(widget);
  }
  if (!widgets.length) return null;
  return { widgets };
}

function bloquesValidos(raw: unknown): Block[] {
  const lista = Array.isArray(raw) ? raw : [];
  const vistos = new Set<string>();
  const out: Block[] = [];
  for (const item of lista) {
    const b = bloqueValido(item, vistos);
    if (b) out.push(b);
  }
  return filasValidas(out);
}

/**
 * Deja las filas de columnas (informe #2) en un estado que se pueda dibujar:
 *
 *  - una fila de **un solo** bloque no es una fila: se le quita el grupo;
 *  - una fila de más de **cuatro** bloques deja los cuatro primeros;
 *  - sólo cuentan los bloques **consecutivos**: si entre dos bloques del mismo grupo
 *    hay uno sin grupo, el grupo se corta ahí.
 */
function filasValidas(blocks: Block[]): Block[] {
  const MAX = 4;
  let i = 0;
  while (i < blocks.length) {
    const grupo = blocks[i].grupo;
    if (!grupo) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < blocks.length && blocks[j].grupo === grupo) j += 1;
    const cuantos = j - i;
    if (cuantos < 2) {
      delete blocks[i].grupo;
    } else if (cuantos > MAX) {
      for (let k = i + MAX; k < j; k += 1) delete blocks[k].grupo;
    }
    i = j;
  }
  return blocks;
}

/* ========================================================================== */
/*                              Base de datos                                 */
/* ========================================================================== */

/** `YYYY-MM-DD` real (no un 2026-13-45): la clave del vencimiento de la wiki. */
function fechaISO(raw: unknown): string {
  const t = texto(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return "";
  const d = new Date(`${t}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  // `new Date` normaliza 2026-02-31 a marzo: se compara de vuelta contra el texto
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}` === t ? t : "";
}

function opcionValida(raw: unknown, vistos: Set<string>): SelectOption | null {
  if (!esObjeto(raw)) return null;
  let id = texto(raw.id);
  if (!id || vistos.has(id)) id = idNuevo("opt");
  vistos.add(id);
  return { id, name: texto(raw.name, "Sin nombre").slice(0, 80), color: enLista(raw.color, COLORES, "gray") };
}

function propiedadValida(raw: unknown, vistos: Set<string>): Property | null {
  if (!esObjeto(raw)) return null;
  let id = texto(raw.id);
  if (!id || vistos.has(id)) id = idNuevo("prop");
  vistos.add(id);
  const prop: Property = {
    id,
    name: texto(raw.name, "Sin nombre").slice(0, 80) || "Sin nombre",
    type: enLista(raw.type, PROP_TYPES, "text"),
  };
  /**
   * Botón (informe #18): sin acción no hay botón, así que la propiedad se degrada
   * a texto. La URL se normaliza con el mismo criterio que un enlace guardado, y
   * una página se guarda por id (renombrarla no rompe el botón).
   */
  if (prop.type === "boton") {
    /**
     * Sin `accion` la propiedad sigue siendo un botón: la celda ofrece
     * configurarlo, que es un estado legítimo (recién creada). Con una acción que
     * no se puede usar —un respaldo ajeno, una URL rota— sí se degrada a texto:
     * un botón que no lleva a ningún lado es peor que una columna vacía.
     */
    if (raw.accion === undefined || raw.accion === null) {
      // sin acción: queda como botón sin configurar
    } else {
      const accion = accionValida(raw.accion);
      if (accion) prop.accion = accion;
      else prop.type = "text";
    }
  }
  /**
   * Fórmula (informe #17): sin expresión no sirve, así que se degrada a texto —
   * igual que un botón sin acción usable. Una fórmula que no compila sí se
   * conserva: se escribe de a poco y la celda muestra el error, que es la única
   * forma de poder corregirla.
   */
  if (prop.type === "formula") {
    const fuente = texto(raw.formula).trim().slice(0, 600);
    if (fuente) prop.formula = fuente;
    else prop.type = "text";
  }
  /**
   * Relación (informe #15): sin base destino no hay relación, así que se degrada
   * a texto. El destino **no** se valida aquí (el saneador de una base no ve las
   * demás páginas): si la base ya no está, la columna sigue existiendo y la celda
   * lo dice; degradarla silenciosamente borraría la configuración para siempre.
   */
  if (prop.type === "relacion") {
    const r = esObjeto(raw.relacion) ? raw.relacion : null;
    const dbId = r ? texto(r.dbId).slice(0, 80) : "";
    if (!dbId) {
      prop.type = "text";
    } else {
      const espejo = r && esObjeto(r.espejo) ? r.espejo : null;
      prop.relacion = {
        dbId,
        multiple: r?.multiple !== false,
        bilateral: r?.bilateral === true,
        ...(espejo && texto(espejo.pageId) && texto(espejo.propId)
          ? { espejo: { pageId: texto(espejo.pageId), propId: texto(espejo.propId) } }
          : {}),
      };
    }
  }
  /**
   * Rollup (informe #16): necesita una columna de relación de la que tirar. Si no
   * la tiene —o el cálculo no es uno de los conocidos— se degrada a texto en vez
   * de quedar como una columna vacía que nunca va a mostrar nada.
   */
  if (prop.type === "rollup") {
    const r = esObjeto(raw.rollup) ? raw.rollup : null;
    const propId = r ? texto(r.propId).slice(0, 80) : "";
    if (!propId) {
      prop.type = "text";
    } else {
      prop.rollup = {
        propId,
        calculo: enLista(
          r?.calculo,
          ["contar", "mostrar", "unicos", "suma", "media", "mediana", "min", "max", "rango", "marcados"] as const,
          "contar",
        ),
        ...(r && texto(r.campo) ? { campo: texto(r.campo).slice(0, 80) } : {}),
      };
    }
  }
  // formato de número: sólo en las columnas de número, y sólo uno de los conocidos
  if (prop.type === "number") {
    prop.numberFormat = enLista(raw.numberFormat, ["numero", "moneda", "porcentaje", "compacto"] as const, "numero");
  }
  /**
   * Recordatorio (informe #46): sólo en columnas de fecha, y entre el mismo día y
   * un mes antes. Un recordatorio de 400 días antes no es un recordatorio, es un
   * dato mal cargado.
   */
  /**
   * Rango, hora y zona (informe #60): sólo en columnas de fecha. La zona se valida
   * con `Intl` —un nombre inventado no puede tirar el dibujo de la tabla— y un
   * rango sin hora no arrastra la hora del respaldo anterior.
   */
  if (prop.type === "date") {
    if (booleano(raw.rango)) prop.rango = true;
    if (booleano(raw.hora)) prop.hora = true;
    const zona = texto(raw.zona).slice(0, 60);
    if (zona) {
      try {
        new Intl.DateTimeFormat("es-AR", { timeZone: zona });
        prop.zona = zona;
      } catch {
        delete prop.zona;
      }
    }
  }
  if (prop.type === "date" && raw.recordatorio !== undefined && raw.recordatorio !== null) {
    const dias = Math.round(acotado(raw.recordatorio, 0, 30, -1));
    if (dias >= 0) prop.recordatorio = dias;
  }
  if (prop.type === "select" || prop.type === "status" || prop.type === "multiselect") {
    const opcionesVistas = new Set<string>();
    prop.options = (Array.isArray(raw.options) ? raw.options : [])
      .map((o) => opcionValida(o, opcionesVistas))
      .filter((o): o is SelectOption => !!o);
  }
  return prop;
}

/** La acción de un botón de la base, o `null` si no se puede usar. */
function accionValida(raw: unknown): BotonAccion | null {
  if (!esObjeto(raw)) return null;
  const tipo = enLista(
    raw.tipo,
    ["url", "pagina", "crear_fila", "crear_pagina", "editar_fila", "avisar"] as const,
    "url",
  );
  const valor = texto(raw.valor).slice(0, 400).trim();
  // «crear una página en la raíz» es legítimo: no lleva destino
  if (tipo === "crear_pagina") return { tipo, valor };
  /**
   * `editar_fila` guarda las asignaciones (`Propiedad=valor` por línea) y `avisar`
   * el texto del aviso: los dos llevan texto libre en `valor`, no un id ni una URL.
   */
  if (tipo === "editar_fila" || tipo === "avisar") return valor ? { tipo, valor } : null;
  if (!valor) return null;
  if (tipo === "url") {
    const url = urlDeEnlace(valor);
    return url ? { tipo: "url", valor: url } : null;
  }
  return { tipo, valor };
}

function celdaValida(v: unknown): CellValue | undefined {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  return undefined;
}

function filaValida(raw: unknown, props: Set<string>, vistos: Set<string>): DbRow | null {
  if (!esObjeto(raw)) return null;
  let id = texto(raw.id);
  if (!id || vistos.has(id)) id = idNuevo("row");
  vistos.add(id);

  const cells: Record<string, CellValue> = {};
  if (esObjeto(raw.cells)) {
    for (const [clave, valor] of Object.entries(raw.cells)) {
      // una celda de una propiedad que ya no existe no la dibuja nadie y sí
      // ocupa espacio: se descarta
      if (!props.has(clave)) continue;
      const limpio = celdaValida(valor);
      if (limpio !== undefined) cells[clave] = limpio;
    }
  }

  const rep = repeticionValida(raw.repeat);
  const createdAt = numero(raw.createdAt, Date.now());
  const fila: DbRow = { id, cells, createdAt };
  /**
   * El padre se anota tal cual y se valida **después**, cuando ya existen todas
   * las filas de la base: acá todavía no se sabe si el id apunta a algo real.
   */
  if (typeof raw.parentId === "string" && raw.parentId && raw.parentId !== id) {
    fila.parentId = raw.parentId;
  }
  // la última edición nunca es anterior a la creación: un respaldo raro no puede
  // hacer que «editado el» quede antes que «creado el»
  const updatedAt = numero(raw.updatedAt, createdAt);
  if (updatedAt > createdAt) fila.updatedAt = updatedAt;
  /**
   * Quién creó y quién editó (informe #28). Se guarda el id tal cual: comprobar
   * que el miembro exista es trabajo del estado completo, que ya valida `members`
   * y `yoId` (acá no se conocen).
   */
  const createdBy = texto(raw.createdBy).slice(0, 60);
  const updatedBy = texto(raw.updatedBy).slice(0, 60);
  if (createdBy) fila.createdBy = createdBy;
  if (updatedBy) fila.updatedBy = updatedBy;
  if (rep) fila.repeat = rep;
  return fila;
}

/** Tipos que se pueden agrupar (los mismos que `agrupable` en `lib/props.ts`). */
const AGRUPABLES = new Set([
  "status",
  "select",
  "multiselect",
  "person",
  "checkbox",
  "date",
  // derivados de quién hizo qué (informe #28)
  "creado_por",
  "editado_por",
  // agrupables por valor (informe #34)
  "text",
  "number",
  "url",
  "email",
]);

/** Tramos válidos de una fecha agrupada. */
const GRANULARIDADES_ID = ["dia", "semana", "mes", "anio"] as const;

/**
 * Columnas colapsadas del board.
 *
 * Son ids de opciones de la propiedad de agrupación (más el comodín "none" de la
 * columna «Sin estado»), no de propiedades: por eso no se validan contra `props`.
 * Se acotan en cantidad y se deduplican para que un respaldo raro no infle el
 * estado con miles de entradas.
 */
function colapsadasValidas(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const vistas = new Set<string>();
  for (const item of raw) {
    if (typeof item === "string" && item && item.length <= 64) vistas.add(item);
    if (vistas.size >= 40) break;
  }
  return [...vistas];
}

/**
 * Automatizaciones (informe #19).
 *
 * Se descarta una automatización que apunte a una propiedad que ya no existe o a
 * una acción que no sabe hacer: una automatización rota es peor que ninguna,
 * porque el usuario cree que algo va a pasar y no pasa. Tope de 20 por base.
 */
/**
 * Avisos guardados (informes #18 y #46): texto corto, tipo conocido y fecha. Un
 * aviso sin texto no dice nada y se descarta; se conservan los últimos 50, igual
 * que al escribirlos.
 */
function avisosValidos(raw: unknown): Aviso[] {
  if (!Array.isArray(raw)) return [];
  const out: Aviso[] = [];
  for (const x of raw) {
    if (!esObjeto(x)) continue;
    const textoLimpio = texto(x.texto).trim().slice(0, 300);
    if (!textoLimpio) continue;
    out.push({
      id: texto(x.id) || idNuevo("aviso"),
      tipo: enLista(x.tipo, ["boton", "recordatorio"] as const, "boton"),
      texto: textoLimpio,
      cuando: typeof x.cuando === "number" && Number.isFinite(x.cuando) ? x.cuando : Date.now(),
      ...(texto(x.rowId) ? { rowId: texto(x.rowId) } : {}),
      ...(x.visto === true ? { visto: true } : {}),
    });
    if (out.length >= 50) break;
  }
  return out;
}

function automatizacionesValidas(raw: unknown, props: Set<string>): Automatizacion[] {
  if (!Array.isArray(raw)) return [];
  const out: Automatizacion[] = [];
  const vistos = new Set<string>();
  for (const item of raw) {
    if (out.length >= 20) break;
    if (!esObjeto(item)) continue;
    let id = texto(item.id) || idNuevo("auto");
    if (vistos.has(id)) id = idNuevo("auto");
    vistos.add(id);
    const d = esObjeto(item.disparador) ? item.disparador : null;
    const a = esObjeto(item.accion) ? item.accion : null;
    if (!d || !a) continue;
    const tipoD = enLista(d.tipo, ["fila_creada", "propiedad_cambiada", "fecha_llega"] as const, "fila_creada");
    const propD = texto(d.propId);
    // los disparadores que miran una propiedad no sirven sin ella
    if (tipoD !== "fila_creada" && !props.has(propD)) continue;
    const tipoA = enLista(a.tipo, ["poner_opcion", "poner_valor", "crear_fila"] as const, "crear_fila");
    const propA = texto(a.propId);
    if (tipoA !== "crear_fila" && !props.has(propA)) continue;
    const disparador: Automatizacion["disparador"] = { tipo: tipoD };
    if (tipoD !== "fila_creada") disparador.propId = propD;
    const valorD = texto(d.valor);
    if (tipoD === "propiedad_cambiada" && valorD) disparador.valor = valorD;
    const accion: Automatizacion["accion"] = { tipo: tipoA };
    if (tipoA !== "crear_fila") {
      accion.propId = propA;
      accion.valor = texto(a.valor);
    }
    out.push({
      id,
      nombre: texto(item.nombre).trim().slice(0, 60) || "Automatización",
      activa: item.activa === undefined ? true : booleano(item.activa, true),
      disparador,
      accion,
    });
  }
  return out;
}

function vistaConfigValida(raw: unknown, props: Set<string>): Record<string, unknown> | null {
  if (!esObjeto(raw)) return null;
  const ocultas = Array.isArray(raw.ocultas)
    ? raw.ocultas.filter((x): x is string => typeof x === "string" && props.has(x))
    : [];
  const anchos: Record<string, number> = {};
  if (esObjeto(raw.anchos)) {
    for (const [clave, valor] of Object.entries(raw.anchos)) {
      if (props.has(clave)) anchos[clave] = Math.round(acotado(valor, 80, 560, 150));
    }
  }
  const filtro = esObjeto(raw.filter) && typeof raw.filter.propertyId === "string" && props.has(raw.filter.propertyId)
    ? { propertyId: raw.filter.propertyId, optionId: texto(raw.filter.optionId) }
    : null;
  const sorts = Array.isArray(raw.sorts)
    ? raw.sorts
        .filter(
          (s): s is { propertyId: string; dir: string } =>
            esObjeto(s) && typeof s.propertyId === "string" && props.has(s.propertyId),
        )
        .map((s) => ({ propertyId: s.propertyId, dir: enLista(s.dir, ["asc", "desc"] as const, "asc") }))
    : [];
  return {
    ...(raw.view !== undefined ? { view: enLista(raw.view, VIEWS, "table") } : {}),
    filter: filtro,
    sorts,
    groupBy: typeof raw.groupBy === "string" && props.has(raw.groupBy) ? raw.groupBy : "",
    ocultas,
    anchos,
    colapsadas: colapsadasValidas(raw.colapsadas),
    calculos: calculosValidos(raw.calculos, props),
  };
}

/** nombre de la vista por defecto: el de su tipo, como la app de referencia */
const NOMBRE_VISTA: Record<string, string> = {
  table: "Tabla",
  board: "Board",
  list: "Lista",
  gallery: "Galería",
  timeline: "Cronología",
  calendar: "Calendario",
  feed: "Feed",
  form: "Formulario",
  chart: "Gráfico",
};

/**
 * Vistas con nombre (informe #32).
 *
 * Siempre sale al menos una: un respaldo viejo, sin `vistas`, se abre con una
 * sola vista que lleva el nombre y la configuración del tipo que tenía. La
 * primera vista se queda además con la configuración plana de la base, para que
 * abrir un respaldo de antes de 0.42.0 no pierda el filtro que estaba puesto.
 */
function vistasValidas(
  raw: unknown,
  vista: string,
  plana: Record<string, unknown>,
): { vistas: { id: string; name: string }[]; viewConfig: Record<string, Record<string, unknown>> } {
  const vistas: { id: string; name: string }[] = [];
  const vistos = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (vistas.length >= 40) break;
      if (!esObjeto(item)) continue;
      const id = texto(item.id) || idNuevo("vista");
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      const name = texto(item.name).trim().slice(0, 60) || NOMBRE_VISTA[vista] || "Vista";
      vistas.push({ id, name });
    }
  }
  if (!vistas.length) {
    const id = idNuevo("vista");
    vistas.push({ id, name: NOMBRE_VISTA[vista] ?? "Vista" });
  }
  return { vistas, viewConfig: { [vistas[0].id]: plana } };
}

/**
 * Plantillas de fila.
 *
 * Los valores se filtran contra las propiedades que existen: una plantilla de un
 * respaldo viejo no puede meter celdas de columnas que ya no están. El tope de 20
 * es el mismo criterio que el resto del saneamiento (nada de listas sin fin).
 */
function plantillasValidas(raw: unknown, props: Set<string>): DbTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: DbTemplate[] = [];
  const vistos = new Set<string>();
  for (const item of raw) {
    if (out.length >= 20) break;
    if (!esObjeto(item)) continue;
    const id = texto(item.id) || idNuevo("tpl");
    if (!id || vistos.has(id)) continue;
    const cells: Record<string, CellValue> = {};
    if (esObjeto(item.cells)) {
      for (const [clave, valor] of Object.entries(item.cells)) {
        if (!props.has(clave)) continue;
        if (typeof valor === "string") cells[clave] = valor.slice(0, 2000);
        else if (typeof valor === "number" && Number.isFinite(valor)) cells[clave] = valor;
        else if (typeof valor === "boolean") cells[clave] = valor;
      }
    }
    const name = texto(item.name).slice(0, 80) || "Plantilla";
    const icon = texto(item.icon).slice(0, 8) || undefined;
    const tpl: DbTemplate = { id, name, cells };
    if (icon) tpl.icon = icon;
    out.push(tpl);
    vistos.add(id);
  }
  return out;
}

/**
 * Filtros avanzados del respaldo.
 *
 * Se descarta cualquier condición con una propiedad que no existe o un operador
 * desconocido: es preferible perder un filtro a abrir la base vacía y que parezca
 * que se perdieron las filas.
 */
const OPERADORES: OperadorFiltro[] = [
  "es",
  "no_es",
  "contiene",
  "no_contiene",
  "mayor",
  "menor",
  "vacio",
  "no_vacio",
  "marcado",
  "no_marcado",
];

function filtrosValidos(raw: unknown, props: Set<string>): FiltroCond[] {
  if (!Array.isArray(raw)) return [];
  const out: FiltroCond[] = [];
  for (const item of raw) {
    if (out.length >= 10) break;
    if (!esObjeto(item)) continue;
    const propertyId = texto(item.propertyId);
    if (!props.has(propertyId)) continue;
    if (typeof item.op !== "string" || !OPERADORES.includes(item.op as OperadorFiltro)) continue;
    const cond: FiltroCond = { propertyId, op: item.op as OperadorFiltro };
    if (typeof item.valor === "string") cond.valor = item.valor.slice(0, 200);
    if (typeof item.valor === "number" && Number.isFinite(item.valor)) cond.valor = String(item.valor);
    out.push(cond);
  }
  return out;
}

function databaseValida(raw: unknown): Database | null {
  if (!esObjeto(raw)) return null;

  const propsVistas = new Set<string>();
  const properties = (Array.isArray(raw.properties) ? raw.properties : [])
    .map((p) => propiedadValida(p, propsVistas))
    .filter((p): p is Property => !!p);
  // sin propiedades no hay tabla que mostrar y las vistas leen `properties[0]`
  if (!properties.length) return null;
  const ids = new Set(properties.map((p) => p.id));

  const filasVistas = new Set<string>();
  const rows = (Array.isArray(raw.rows) ? raw.rows : [])
    .map((r) => filaValida(r, ids, filasVistas))
    .filter((r): r is DbRow => !!r);

  const view = enLista(raw.view, VIEWS, "table");
  const ocultas = Array.isArray(raw.ocultas)
    ? raw.ocultas.filter((x): x is string => typeof x === "string" && ids.has(x))
    : [];
  const anchos: Record<string, number> = {};
  if (esObjeto(raw.anchos)) {
    for (const [clave, valor] of Object.entries(raw.anchos)) {
      if (ids.has(clave)) anchos[clave] = Math.round(acotado(valor, 80, 560, 150));
    }
  }
  const groupBy = typeof raw.groupBy === "string" && ids.has(raw.groupBy) ? raw.groupBy : properties.find((p) => p.type === "select" || p.type === "status")?.id ?? properties[0].id;
  const sorts = Array.isArray(raw.sorts)
    ? raw.sorts
        .filter(
          (s): s is { propertyId: string; dir: string } =>
            esObjeto(s) && typeof s.propertyId === "string" && ids.has(s.propertyId),
        )
        .map((s) => ({ propertyId: s.propertyId, dir: enLista(s.dir, ["asc", "desc"] as const, "asc") }))
    : [];
  const filter =
    esObjeto(raw.filter) && typeof raw.filter.propertyId === "string" && ids.has(raw.filter.propertyId)
      ? { propertyId: raw.filter.propertyId, optionId: texto(raw.filter.optionId) }
      : null;

  /**
   * Vista activa: los campos planos de la base son los de la vista que se está
   * mirando, así que su configuración guardada arranca con ellos.
   */
  const configPlana: Record<string, unknown> = {
    view,
    filter,
    sorts,
    groupBy,
    ocultas,
    anchos,
    colapsadas: colapsadasValidas(raw.colapsadas),
    calculos: calculosValidos(raw.calculos, ids),
  };
  const vistasGuardadas = vistasValidas(raw.vistas, view, configPlana);
  const vistas = vistasGuardadas.vistas;
  const viewConfig: Database["viewConfig"] = {};
  if (esObjeto(raw.viewConfig)) {
    // sólo las claves que son vistas de verdad: las de antes de 0.42.0 estaban
    // indexadas por tipo de vista y ya no significan nada
    for (const v of vistas) {
      const config = vistaConfigValida(raw.viewConfig[v.id], ids);
      if (config) viewConfig[v.id] = config as never;
    }
  }
  if (!viewConfig[vistas[0].id]) {
    const base = vistaConfigValida(configPlana, ids);
    if (base) viewConfig[vistas[0].id] = base as never;
  }
  const vistaActiva =
    typeof raw.vistaActiva === "string" && vistas.some((v) => v.id === raw.vistaActiva)
      ? raw.vistaActiva
      : vistas[0].id;

  /**
   * Sub-ítems: se descarta un padre que no existe (fila borrada, respaldo de otra
   * base) y se cortan los ciclos.
   *
   * Un ciclo —A es hijo de B y B de A— dejaría la tabla dibujando el mismo grupo
   * para siempre al expandir, así que se sube por la cadena de padres y, si se
   * vuelve al punto de partida, la fila queda en el primer nivel.
   */
  const idsFilas = new Set(rows.map((r) => r.id));
  for (const fila of rows) {
    if (!fila.parentId) continue;
    if (!idsFilas.has(fila.parentId)) {
      delete fila.parentId;
      continue;
    }
    const vistos = new Set<string>([fila.id]);
    let cursor: string | undefined = fila.parentId;
    while (cursor) {
      if (vistos.has(cursor)) {
        delete fila.parentId;
        break;
      }
      vistos.add(cursor);
      cursor = rows.find((r) => r.id === cursor)?.parentId;
    }
  }

  /**
   * ID único: el contador se guarda y se repara contra lo que ya está repartido.
   *
   * Si el respaldo dice `idSeq: 3` pero hay una fila con 9, el contador sube a 10:
   * el próximo número no puede repetir uno existente. Y a las filas que no tengan
   * número (propiedad agregada por una versión anterior, o respaldo incompleto) se
   * les da uno al cargar, en el orden de la tabla: así «ID único» nunca muestra un
   * hueco.
   */
  let idSeq = Math.max(0, Math.round(numero(raw.idSeq, 0)));
  for (const fila of rows) {
    for (const prop of properties) {
      if (prop.type !== "id") continue;
      const guardado = Number(fila.cells[prop.id]);
      if (Number.isFinite(guardado) && guardado > 0) idSeq = Math.max(idSeq, guardado);
    }
  }
  for (const fila of rows) {
    for (const prop of properties) {
      if (prop.type !== "id") continue;
      const guardado = Number(fila.cells[prop.id]);
      if (Number.isFinite(guardado) && guardado > 0) continue;
      idSeq += 1;
      fila.cells[prop.id] = idSeq;
    }
  }

  /**
   * Subagrupar: una segunda propiedad, distinta de la primera y que exista.
   * Se guarda aunque la vista actual sea el tablero —cambiar de pestaña no debe
   * tirar la configuración—, pero sólo la tabla la dibuja.
   */
  const subGroupBy =
    typeof raw.subGroupBy === "string" && ids.has(raw.subGroupBy) && raw.subGroupBy !== groupBy
      ? raw.subGroupBy
      : undefined;
  /**
   * Tercer nivel (#34): tiene que existir, ser agrupable y no repetir a los otros
   * dos. Un tercer nivel igual al segundo no agrega nada y confunde el plegado.
   */
  const subGroupBy2 =
    typeof raw.subGroupBy2 === "string" &&
    ids.has(raw.subGroupBy2) &&
    raw.subGroupBy2 !== groupBy &&
    raw.subGroupBy2 !== subGroupBy
      ? raw.subGroupBy2
      : undefined;

  return {
    properties,
    rows,
    view,
    groupBy,
    subGroupBy: subGroupBy && properties.find((p) => p.id === subGroupBy && AGRUPABLES.has(p.type)) ? subGroupBy : undefined,
    subGroupBy2:
      subGroupBy2 && properties.find((p) => p.id === subGroupBy2 && AGRUPABLES.has(p.type)) ? subGroupBy2 : undefined,
    granularidadFecha: enLista(raw.granularidadFecha, GRANULARIDADES_ID, "mes"),
    sorts,
    filter,
    ocultas,
    anchos,
    colapsadas: colapsadasValidas(raw.colapsadas),
    calculos: calculosValidos(raw.calculos, ids),
    templates: plantillasValidas(raw.templates, ids),
    auto: automatizacionesValidas(raw.auto, ids),
    avisos: avisosValidos(raw.avisos),
    autoLog: Array.isArray(raw.autoLog)
      ? raw.autoLog
          .filter((x): x is Record<string, unknown> => esObjeto(x))
          .slice(0, 30)
          .map((x) => ({ id: texto(x.id) || idNuevo("log"), texto: texto(x.texto).slice(0, 200), hora: texto(x.hora) }))
      : [],
    autoCorridas: Array.isArray(raw.autoCorridas)
      ? raw.autoCorridas.filter((x): x is string => typeof x === "string").slice(-300)
      : [],
    filtros: filtrosValidos(raw.filtros, ids),
    combinador: raw.combinador === "o" ? "o" : "y",
    viewConfig,
    vistas,
    vistaActiva,
    idSeq,
    hijosOcultos: Array.isArray(raw.hijosOcultos)
      ? raw.hijosOcultos.filter((x): x is string => typeof x === "string" && idsFilas.has(x)).slice(0, 500)
      : [],
    jerarquia: enLista(raw.jerarquia, ["todos", "padres", "subitems"] as const, "todos"),
    grafico: graficoValido(raw.grafico, ids),
  };
}

/**
 * Configuración del gráfico (informe #22).
 *
 * `valor` y `grupo` se validan contra las propiedades que existen: un gráfico que
 * apunta a una propiedad borrada dibujaría una serie vacía sin decir por qué. Si
 * no queda ninguna referencia usable se descarta la configuración y la vista
 * vuelve a elegir sola.
 */
function graficoValido(raw: unknown, props: Set<string>): ChartConfig | undefined {
  if (!esObjeto(raw)) return undefined;
  const valor = texto(raw.valor);
  const grupo = texto(raw.grupo);
  const config: ChartConfig = {
    tipo: enLista(raw.tipo, CHART_KINDS, "barra"),
    calculo: enLista(raw.calculo, CHART_CALCULOS, "suma"),
  };
  // «sin número» y «sin agrupar» se guardan como cadena vacía a propósito
  if (valor === "" || props.has(valor)) config.valor = valor;
  if (grupo === "" || props.has(grupo)) config.grupo = grupo;
  return config;
}

/* ========================================================================== */
/*                                  Páginas                                   */
/* ========================================================================== */

/**
 * Hilos de comentarios de una página.
 *
 * `vivos` son los ids de bloque que existen: un comentario anclado a un bloque
 * borrado pasa a ser comentario de página en vez de desaparecer (la nota sigue
 * siendo cierta; lo que se perdió es el ancla).
 */
function comentariosValidos(raw: unknown, vivos: Set<string>): Comentario[] {
  const lista = Array.isArray(raw) ? raw : [];
  const ids = new Set<string>();
  const out: Comentario[] = [];
  for (const item of lista) {
    if (!esObjeto(item) || out.length >= 200) continue;
    const texto_ = texto(item.texto).slice(0, 2000);
    if (!texto_) continue;
    let id = texto(item.id);
    if (!id || ids.has(id)) id = idNuevo("cmt");
    ids.add(id);

    const autorId = texto(item.autorId).slice(0, 40);
    const comentario: Comentario = {
      id,
      texto: texto_,
      autorId: autorId || "p1", // sin autor no hay comentario atribuible
      fecha: numero(item.fecha, Date.now()),
      respuestas: [],
    };
    const blockId = texto(item.blockId);
    if (blockId && vivos.has(blockId)) comentario.blockId = blockId;
    const fragmento = texto(item.fragmento).slice(0, 200);
    if (fragmento) comentario.fragmento = fragmento;
    if (booleano(item.resuelto)) comentario.resuelto = true;

    const respuestas = Array.isArray(item.respuestas) ? item.respuestas : [];
    for (const r of respuestas) {
      if (!esObjeto(r) || comentario.respuestas.length >= 50) continue;
      const t = texto(r.texto).slice(0, 2000);
      if (!t) continue;
      comentario.respuestas.push({
        id: texto(r.id) || idNuevo("rep"),
        autorId: texto(r.autorId).slice(0, 40) || comentario.autorId,
        texto: t,
        fecha: numero(r.fecha, comentario.fecha),
      });
    }
    out.push(comentario);
  }
  return out;
}

/**
 * Sanea el mapa de páginas y devuelve `null` si no queda ninguna utilizable
 * (señal de que el estado persistido no sirve y hay que volver a la semilla).
 */
export function sanearPages(raw: unknown): Record<string, Page> | null {
  if (!esObjeto(raw)) return null;

  const out: Record<string, Page> = {};
  const ordenLlegada = Object.keys(raw);

  for (const clave of ordenLlegada) {
    const valor = raw[clave];
    if (!esObjeto(valor)) continue;
    const id = texto(valor.id) || clave;
    if (!id || out[id]) continue;

    const isFolder = valor.isFolder === true;
    const blocks = bloquesValidos(valor.blocks);
    const database = databaseValida(valor.database);

    const page: Page = {
      id,
      title: texto(valor.title).slice(0, 300),
      icon: textoONulo(valor.icon),
      cover: textoONulo(valor.cover),
      ...(typeof valor.coverPos === "number" && Number.isFinite(valor.coverPos)
        ? { coverPos: Math.round(acotado(valor.coverPos, 0, 100, 50)) }
        : {}),
      parentId: typeof valor.parentId === "string" && valor.parentId ? valor.parentId : null,
      order: Math.round(numero(valor.order, ordenLlegada.indexOf(clave))),
      space: enLista(valor.space, ["private", "team"] as const, "private"),
      blocks,
      database,
      favorite: booleano(valor.favorite),
      trashed: booleano(valor.trashed),
      createdAt: numero(valor.createdAt, Date.now()),
      updatedAt: numero(valor.updatedAt, numero(valor.createdAt, Date.now())),
    };
    if (isFolder) page.isFolder = true;
    if (booleano(valor.locked)) page.locked = true;
    /**
     * Equipo y acceso de la página (informes #38 y #47). El `teamId` se valida
     * después, cuando ya se sabe qué equipos existen; acá sólo se exige que sea
     * texto, y el `acceso` que traiga un nivel conocido y una lista de miembros.
     */
    if (typeof valor.teamId === "string" && valor.teamId) page.teamId = valor.teamId;
    if (esObjeto(valor.acceso)) {
      const nivel = enLista(valor.acceso.nivel, ["total", "editar", "comentar", "ver"] as const, "total");
      const miembros = Array.isArray(valor.acceso.miembros)
        ? [...new Set(valor.acceso.miembros.filter((x): x is string => typeof x === "string" && !!x))].slice(0, 200)
        : [];
      page.acceso = { nivel, miembros };
    }
    // tipografía: sólo las tres que existen; cualquier otra cosa cae en default
    const font = enLista(valor.font, ["default", "serif", "mono"] as const, "default");
    if (font !== "default") page.font = font;
    // «texto pequeño» es un sí/no: si no está, la página usa el tamaño normal
    if (booleano(valor.textoChico)) page.textoChico = true;
    /**
     * Verificación de la página (wiki). Se exige una persona y una fecha válidas:
     * un tilde azul sin responsable no dice nada, y una fecha inventada haría que
     * el aviso de vencimiento apareciera (o desapareciera) por un dato roto.
     */
    if (esObjeto(valor.verificado)) {
      const personaId = texto(valor.verificado.personaId).slice(0, 60);
      const fecha = fechaISO(valor.verificado.fecha);
      if (personaId && fecha) {
        page.verificado = { personaId, fecha };
        const vence = fechaISO(valor.verificado.vence);
        if (vence) page.verificado.vence = vence;
      }
    }

    /**
     * Comentarios (informe #44): se validan autor, texto y fechas. Un comentario
     * sin texto no dice nada y uno con un `blockId` de un bloque que ya no existe
     * se conserva como comentario de página: perder la nota sería peor que perder
     * el ancla.
     */
    const comentarios = comentariosValidos(valor.comentarios, new Set(page.blocks.map((b) => b.id)));
    if (comentarios.length) page.comentarios = comentarios;

    // una página que no es carpeta y se quedó sin bloques válidos se abre igual:
    // con un párrafo vacío, como una página nueva
    if (!page.isFolder && !page.blocks.length && !page.database) {
      page.blocks = [{ id: idNuevo("blk"), type: "paragraph", html: "" }];
    }
    out[id] = page;
  }

  if (!Object.keys(out).length) return null;

  /* ---- padres que no existen y ciclos ---------------------------------- */
  for (const page of Object.values(out)) {
    if (page.parentId && (!out[page.parentId] || out[page.parentId].trashed !== page.trashed)) {
      // el padre no está, o está en la papelera y la hija no (o al revés): la
      // hija se sube a la raíz para no quedar inalcanzable en el árbol
      if (!page.parentId) continue;
      if (!out[page.parentId]) page.parentId = null;
    }
  }
  for (const page of Object.values(out)) {
    const vistos = new Set<string>([page.id]);
    let actual: Page | undefined = page;
    while (actual?.parentId) {
      const padre: Page | undefined = out[actual.parentId];
      if (!padre) {
        actual.parentId = null;
        break;
      }
      if (vistos.has(padre.id)) {
        // ciclo: se corta acá y la página queda en la raíz
        actual.parentId = null;
        break;
      }
      vistos.add(padre.id);
      actual = padre;
    }
  }

  return out;
}

/* ========================================================================== */
/*                        Resto del estado persistido                         */
/* ========================================================================== */

const esCorreo = (v: unknown): v is string => typeof v === "string" && /.+@.+\..+/.test(v);

function miembroValido(raw: unknown): Member | null {
  if (!esObjeto(raw)) return null;
  const id = texto(raw.id);
  const name = texto(raw.name).trim();
  if (!id || !name) return null;
  const member: Member = {
    id,
    name: name.slice(0, 120),
    email: esCorreo(raw.email) ? raw.email : "",
    initials: texto(raw.initials).slice(0, 3) || name.slice(0, 2).toUpperCase(),
    color: enLista(raw.color, COLORES, "blue"),
    role: enLista<MemberRole>(raw.role, MEMBER_ROLES, "editor"),
    joinedAt: texto(raw.joinedAt, new Date().toISOString()),
  };
  if (raw.pending === true) member.pending = true;
  return member;
}

function planValido(raw: unknown, porDefecto: PlanState): PlanState {
  if (!esObjeto(raw)) return porDefecto;
  return {
    tier: isPlanTier(raw.tier) ? raw.tier : porDefecto.tier,
    active: booleano(raw.active),
    since: texto(raw.since, porDefecto.since),
    license: textoONulo(raw.license),
  };
}

function archivosValidos(raw: unknown, paginas: Record<string, Page>): FileMeta[] {
  if (!Array.isArray(raw)) return [];
  const carpetas = new Set(Object.values(paginas).map((p) => p.id));
  const vistos = new Set<string>();
  const out: FileMeta[] = [];
  for (const item of raw) {
    if (!esObjeto(item)) continue;
    const id = texto(item.id);
    const name = texto(item.name).trim();
    if (!id || !name || vistos.has(id)) continue;
    vistos.add(id);
    const folderId = typeof item.folderId === "string" && carpetas.has(item.folderId) ? item.folderId : null;
    out.push({
      id,
      name: name.slice(0, 200),
      mime: texto(item.mime).slice(0, 120),
      size: Math.max(0, Math.round(numero(item.size, 0))),
      folderId,
      createdAt: numero(item.createdAt, Date.now()),
    });
  }
  return out;
}

function ttsValido(raw: unknown): TtsPrefs {
  if (!esObjeto(raw)) return { ...DEFAULT_TTS };
  return {
    voiceURI: textoONulo(raw.voiceURI),
    rate: acotado(raw.rate, 0.5, 2, DEFAULT_TTS.rate),
    pitch: acotado(raw.pitch, 0, 2, DEFAULT_TTS.pitch),
    volume: acotado(raw.volume, 0, 1, DEFAULT_TTS.volume),
    autoScroll: booleano(raw.autoScroll, DEFAULT_TTS.autoScroll),
  };
}

function readingValido(raw: unknown, paginas: Record<string, Page>): ReadingPrefs {
  if (!esObjeto(raw)) return { ...DEFAULT_READING, positions: {} };
  const positions: Record<string, number> = {};
  if (esObjeto(raw.positions)) {
    for (const [clave, valor] of Object.entries(raw.positions)) {
      // una posición de una página que ya no existe crece para siempre
      if (!paginas[clave]) continue;
      if (typeof valor === "number" && Number.isFinite(valor) && valor >= 0) {
        positions[clave] = Math.round(valor);
      }
    }
  }
  return {
    mode: booleano(raw.mode, DEFAULT_READING.mode),
    paper: enLista(raw.paper, PAPERS, DEFAULT_READING.paper),
    fontScale: acotado(raw.fontScale, 0.9, 1.4, DEFAULT_READING.fontScale),
    showProgress: booleano(raw.showProgress, DEFAULT_READING.showProgress),
    remember: booleano(raw.remember, DEFAULT_READING.remember),
    positions,
  };
}

function pomodoroValido(raw: unknown): PomodoroPrefs {
  if (!esObjeto(raw)) return { ...DEFAULT_POMODORO };
  return {
    work: Math.round(acotado(raw.work, 1, 180, DEFAULT_POMODORO.work)),
    rest: Math.round(acotado(raw.rest, 1, 60, DEFAULT_POMODORO.rest)),
    longRest: Math.round(acotado(raw.longRest, 1, 120, DEFAULT_POMODORO.longRest)),
    sessionsBeforeLong: Math.round(acotado(raw.sessionsBeforeLong, 1, 12, DEFAULT_POMODORO.sessionsBeforeLong)),
    autoStart: booleano(raw.autoStart, DEFAULT_POMODORO.autoStart),
    sound: booleano(raw.sound, DEFAULT_POMODORO.sound),
  };
}

function barValida(raw: unknown): BarPos {
  if (!esObjeto(raw)) return { ...DEFAULT_BAR };
  return {
    dock: enLista(raw.dock, DOCKS, DEFAULT_BAR.dock),
    x: Math.round(numero(raw.x, DEFAULT_BAR.x)),
    y: Math.round(numero(raw.y, DEFAULT_BAR.y)),
  };
}

function pomHistoryValido(raw: unknown): PomodoroDay[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d): d is Record<string, unknown> => esObjeto(d) && typeof d.date === "string")
    .map((d) => ({
      date: texto(d.date),
      sessions: Math.max(0, Math.round(numero(d.sessions, 0))),
      focusSeconds: Math.max(0, Math.round(numero(d.focusSeconds, 0))),
    }))
    .slice(-400);
}

function reglasValidas(raw: unknown): PronRule[] {
  if (!Array.isArray(raw)) return [];
  const vistos = new Set<string>();
  const out: PronRule[] = [];
  for (const item of raw) {
    if (!esObjeto(item)) continue;
    const from = texto(item.from).trim();
    const to = texto(item.to).trim();
    if (!from) continue;
    let id = texto(item.id);
    if (!id || vistos.has(id)) id = idNuevo("rule");
    vistos.add(id);
    out.push({ id, from, to });
  }
  return out;
}

function expandidoValido(raw: unknown, paginas: Record<string, Page>): Record<string, boolean> {
  if (!esObjeto(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [clave, valor] of Object.entries(raw)) {
    if (paginas[clave] && valor === true) out[clave] = true;
  }
  return out;
}

/* ========================================================================== */
/*                            Estado rehidratado                              */
/* ========================================================================== */

/** Todo lo que viaja en `localStorage` (lo mismo que `partialize` recorta). */
export interface EstadoPersistido {
  pages: Record<string, Page>;
  selectedId: string;
  members: Member[];
  /** equipos del workspace (informe #38) */
  teams: Team[];
  /** registro de auditoría (informe #50) */
  auditoria: EventoAuditoria[];
  /** retención elegida del historial, en días; `null` = la del plan */
  retencionDias?: number | null;
  /** quién está usando la app (informe #28) */
  yoId?: string;
  plan: PlanState;
  expanded: Record<string, boolean>;
  theme: Theme;
  sidebarOpen: boolean;
  fullWidth: boolean;
  zoom: number;
  tts: TtsPrefs;
  reading: ReadingPrefs;
  pomodoro: PomodoroPrefs;
  pomHistory: PomodoroDay[];
  bar: BarPos;
  rules: PronRule[];
  files: FileMeta[];
}

export interface BaseSaneo {
  pages: Record<string, Page>;
  selectedId: string;
  members: Member[];
  teams: Team[];
  yoId?: string;
  plan: PlanState;
  expanded: Record<string, boolean>;
  theme: Theme;
  sidebarOpen: boolean;
  fullWidth: boolean;
  zoom: number;
  tts: TtsPrefs;
  reading: ReadingPrefs;
  pomodoro: PomodoroPrefs;
  pomHistory: PomodoroDay[];
  bar: BarPos;
  rules: PronRule[];
  files: FileMeta[];
}

/**
 * Convierte lo que había en `localStorage` en un estado con forma válida.
 *
 * Nunca lanza y nunca devuelve algo parcialmente armado: si el workspace
 * persistido no sirve, devuelve `null` y el llamador sigue con la semilla.
 */
export function sanearPersistido(raw: unknown, base: BaseSaneo): EstadoPersistido | null {
  if (!esObjeto(raw)) return null;

  const pages = sanearPages(raw.pages);
  if (!pages) return null;

  const vivas = Object.values(pages).filter((p) => !p.trashed);
  const selectedId =
    typeof raw.selectedId === "string" && pages[raw.selectedId] && !pages[raw.selectedId].trashed
      ? raw.selectedId
      : vivas.find((p) => p.parentId === null)?.id ?? vivas[0]?.id ?? base.selectedId;

  /**
   * Miembros sin repetidos.
   *
   * `miembroValido` valida uno por uno, pero dos entradas del respaldo podían
   * traer el mismo `id` o el mismo correo: la lista quedaba con dos filas
   * idénticas y React se quejaba de `key` repetida (y desde ahí ya no se podía
   * volver a invitar a ese correo). Se queda la primera aparición de cada uno.
   */
  const members = Array.isArray(raw.members)
    ? (() => {
        const ids = new Set<string>();
        const correos = new Set<string>();
        const out: Member[] = [];
        let hayDuenio = false;
        for (const item of raw.members) {
          const m = miembroValido(item);
          if (!m || ids.has(m.id)) continue;
          const correo = m.email.trim().toLowerCase();
          if (correo && correos.has(correo)) continue;
          ids.add(m.id);
          if (correo) correos.add(correo);
          // el workspace tiene un solo propietario: un respaldo ajeno (o editado
          // a mano) no puede traer dos, porque después ninguno se puede quitar
          if (m.role === "owner") {
            if (hayDuenio) m.role = "admin";
            else hayDuenio = true;
          }
          out.push(m);
        }
        return out;
      })()
    : base.members;

  /**
   * Equipos (informe #38). Se validan contra la lista de miembros ya saneada: un
   * equipo con el id de alguien que no existe mostraría un avatar fantasma y, peor,
   * un permiso que no se le puede dar a nadie. Los equipos repetidos se descartan
   * y sin nombre no hay equipo.
   */
  const listaMiembros = members.length ? members : base.members;
  const equipos = Array.isArray(raw.teams)
    ? (() => {
        const ids = new Set<string>();
        const out: Team[] = [];
        for (const item of raw.teams.slice(0, 60)) {
          if (!esObjeto(item)) continue;
          const id = texto(item.id);
          const nombre = texto(item.name).trim().slice(0, 40);
          if (!id || !nombre || ids.has(id)) continue;
          ids.add(id);
          out.push({
            id,
            name: nombre,
            ...(texto(item.emoji) ? { emoji: texto(item.emoji).slice(0, 8) } : {}),
            members: Array.isArray(item.members)
              ? [...new Set(item.members.filter((x): x is string => typeof x === "string" && listaMiembros.some((m) => m.id === x)))]
              : [],
            acceso: enLista(item.acceso, ["total", "editar", "comentar", "ver"] as const, "total"),
            createdAt: numero(item.createdAt, Date.now()),
          });
        }
        return out;
      })()
    : base.teams;

  /**
   * Un `teamId` que apunta a un equipo borrado dejaría la página fuera de toda
   * sección: se limpia y la página vuelve a «Equipo». Igual con los miembros del
   * acceso propio, que se filtran contra la lista real.
   */
  const idsEquipo = new Set(equipos.map((t) => t.id));
  for (const page of Object.values(pages)) {
    if (page.teamId && !idsEquipo.has(page.teamId)) delete page.teamId;
    if (page.acceso) {
      page.acceso.miembros = page.acceso.miembros.filter((m) => listaMiembros.some((x) => x.id === m));
    }
  }

  /**
   * Registro de auditoría y retención (informe #50). Se recortan a 400 eventos y
   * a campos de texto: un respaldo ajeno no puede inflar el workspace con un
   * registro enorme ni romper la lista con tipos que no existen.
   */
  const auditoria: EventoAuditoria[] = Array.isArray(raw.auditoria)
    ? raw.auditoria
        .slice(0, 400)
        .map((item) => {
          if (!esObjeto(item)) return null;
          const tipo = texto(item.tipo).slice(0, 40);
          if (!tipo) return null;
          return {
            id: texto(item.id).slice(0, 40) || `ev-${Math.random().toString(36).slice(2, 9)}`,
            at: numero(item.at, Date.now()),
            tipo,
            quien: texto(item.quien) || undefined,
            detalle: texto(item.detalle).slice(0, 300),
            pageId: texto(item.pageId) || undefined,
          } as EventoAuditoria;
        })
        .filter((e): e is EventoAuditoria => !!e)
    : [];

  return {
    pages,
    selectedId,
    // un workspace sin miembros (respaldo viejo o dato roto) conserva los que
    // había: la lista de personas no es imprescindible para abrir una nota
    members: members.length ? members : base.members,
    teams: equipos,
    auditoria,
    retencionDias:
      typeof raw.retencionDias === "number" && Number.isFinite(raw.retencionDias) && raw.retencionDias > 0
        ? Math.min(Math.round(raw.retencionDias), 3650)
        : null,
    /**
     * Quién escribe (informe #28): si el id guardado ya no es de nadie —un
     * miembro borrado— se vuelve al dueño. Un «creado por» fantasma sería una
     * columna que miente.
     */
    yoId: (() => {
      const lista = members.length ? members : base.members;
      const guardado = texto(raw.yoId);
      if (lista.some((m) => m.id === guardado)) return guardado;
      return lista.find((m) => m.role === "owner")?.id ?? lista[0]?.id ?? base.yoId;
    })(),
    plan: planValido(raw.plan, base.plan),
    expanded: expandidoValido(raw.expanded, pages),
    theme: raw.theme === "dark" ? "dark" : "light",
    sidebarOpen: booleano(raw.sidebarOpen, base.sidebarOpen),
    fullWidth: booleano(raw.fullWidth, base.fullWidth),
    zoom: Math.round(acotado(raw.zoom, 50, 200, base.zoom) / 5) * 5,
    tts: ttsValido(raw.tts),
    reading: readingValido(raw.reading, pages),
    pomodoro: pomodoroValido(raw.pomodoro),
    pomHistory: pomHistoryValido(raw.pomHistory),
    bar: barValida(raw.bar),
    rules: reglasValidas(raw.rules),
    files: archivosValidos(raw.files, pages),
  };
}
