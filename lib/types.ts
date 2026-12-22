/**
 * Modelo de datos del workspace.
 *
 * Del análisis (ver ANALISIS.md) salen tres decisiones estructurales que imitan
 * el modelo real de la app:
 *
 *  1. El documento NO es un árbol de HTML: es una **lista plana de bloques**
 *     con un nivel de indentación. Eso es lo que permite reordenar con drag &
 *     drop, aplicar transformaciones por bloque y hacer el "handle" lateral.
 *  2. Una página puede tener cuerpo de bloques **o** ser una base de datos.
 *  3. Toda frase con formato inline se guarda como HTML parcial dentro del
 *     bloque (bold/italic/underline/strike/code/links), no como texto plano.
 */

export type ColorKey =
  | "gray"
  | "brown"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink"
  | "red";

export type BlockType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "bulleted"
  | "numbered"
  | "todo"
  | "toggle"
  | "quote"
  | "callout"
  | "divider"
  | "code"
  | "table"
  /**
   * Bloque multimedia: imagen, video, audio o archivo intercalado en el texto.
   *
   * Es **un** tipo y no cuatro porque el modelo de datos no cambia entre ellos:
   * los bytes viven en IndexedDB (`lib/files.ts`), la ficha en `files` y el
   * bloque sólo guarda el id. `media.kind` decide cómo se dibuja.
   */
  | "media"
  /**
   * Ecuación como bloque (informe #10): el `html` guarda el **LaTeX escrito**, no
   * el dibujo. Se renderiza con `lib/math.ts` —el mismo motor que las fórmulas
   * dentro de un párrafo— y así el original sobrevive a guardar, recargar y
   * exportar: lo que se ve siempre se puede volver a editar.
   */
  | "math"
  /**
   * Enlace guardado como ficha: título, descripción y dominio visibles, y el
   * `href` armado al dibujar. Un video de YouTube o Vimeo se puede ver embebido
   * (`embed`), pero el bloque **nunca** guarda HTML: guarda una URL.
   */
  | "bookmark"
  /**
   * Copia viva de otro bloque: no tiene contenido propio, apunta a
   * `synced.pageId`/`synced.blockId` y se dibuja leyendo el original. Editar el
   * original cambia todas las copias; las copias no se editan.
   */
  | "synced"
  /**
   * Base incrustada dentro de una página (informe #33): no copia filas, apunta a
   * `base.pageId` y a una **vista con nombre** de esa base (`base.vistaId`, que
   * puede ser la activa). Se dibuja leyendo, así que editar la base cambia todas
   * las incrustaciones.
   */
  | "base"
  /**
   * Panel de widgets (informe #23): una grilla de a cuatro por fila donde cada
   * widget mira una vista de una base. No guarda datos: guarda a qué mira.
   */
  | "panel"
  /**
   * Botón de página (informe #14): un botón grande en el documento que **hace
   * algo** al apretarlo — abrir una página o un enlace, crear una página, agregar
   * una fila a una base o insertar texto.
   */
  | "boton";

/**
 * Datos de un bloque `table`.
 *
 * Las celdas guardan **HTML inline** (lo mismo que el resto de los bloques), así
 * una tabla importada de Markdown conserva negritas, código y enlaces.
 * `align` refleja la fila de alineación de GFM (`:---`, `:---:`, `---:`).
 */
/**
 * Datos de un bloque `media`.
 *
 * `fileId` apunta a la ficha de `files` (y ésa a los bytes en IndexedDB): el
 * bloque **no** guarda el archivo, así que borrar el bloque no borra el
 * adjunto —sigue estando en *Archivos*— y dos bloques pueden mostrar el mismo
 * archivo sin duplicar un solo byte.
 */
export interface MediaData {
  fileId: string;
  /**
   * `pdf` es el quinto modo (ola 50): un PDF no se dibuja como una imagen ni se
   * ofrece como descarga a secas —el usuario pidió **leerlo en la app**—, así que
   * tiene su propio visor dentro del bloque. Los bytes siguen viviendo en
   * IndexedDB como los demás adjuntos; lo que cambia es cómo se muestra.
   */
  kind: "image" | "video" | "audio" | "file" | "pdf";
  /** pie visible debajo del bloque (admite texto, no marcado) */
  caption?: string;
  /** texto alternativo: lo que se lee cuando la imagen no carga */
  alt?: string;
  /** ancho en % del contenedor, 25..100; ausente = 100 */
  width?: number;
}

/**
 * Datos de un bloque `bookmark` (informe #9).
 *
 * La URL se guarda como texto y se valida al cargar y al dibujar: lo que llega
 * de un respaldo ajeno puede traer `javascript:` y eso no es un enlace.
 * `titulo`/`descripcion` los escribe la persona — sin servidor no hay forma de
 * pedirle los metadatos a la página, y fingir que se pueden leer sería mentir
 * sobre lo que hace la app.
 */
export interface BookmarkData {
  url: string;
  titulo?: string;
  descripcion?: string;
  /** `true` para ver el video embebido (sólo si el proveedor es reconocible) */
  embed?: boolean;
}

/** Datos de un bloque `synced`: a qué bloque de qué página apunta. */
export interface SyncedData {
  pageId: string;
  blockId: string;
}

export interface TableData {
  header: string[];
  rows: string[][];
  align?: ("left" | "center" | "right")[];
  /**
   * Celdas combinadas (informe #13).
   *
   * `r` es la fila del **cuerpo** (0 = primera fila de datos, el encabezado no se
   * combina), `c` la columna, `w` y `h` cuántas columnas y filas ocupa. El texto
   * vive en la celda de origen; las que cubre no se dibujan ni se escriben.
   *
   * Se guarda la lista de rectángulos y no un `colspan` por celda porque un
   * rectángulo es lo que el usuario eligió, y así el saneado puede descartar uno
   * que se salga de la tabla después de borrar una columna.
   */
  merges?: { r: number; c: number; w: number; h: number }[];
  /**
   * Encabezado opcional (informe #13).
   *
   * El encabezado **no se borra** al ocultarlo: sigue guardado, se deja de dibujar.
   * Una tabla de dos columnas con títulos inventados por la app no sirve, pero
   * borrar los títulos para siempre sí es una pérdida.
   */
  sinEncabezado?: boolean;
  /**
   * Ancho relativo de cada columna (1 a 6). Sin `anchos`, todas pesan lo mismo;
   * con ellos, la grilla reparte el ancho en esa proporción.
   */
  anchos?: number[];
}

export interface Block {
  id: string;
  type: BlockType;
  /** HTML inline del bloque ("" = vacío → se muestra el placeholder) */
  html: string;
  /** sólo para type === "todo" */
  checked?: boolean;
  /**
   * Fila de columnas (informe #2). Bloques **consecutivos** con el mismo `grupo` se
   * dibujan uno al lado del otro, en partes iguales. Sin `grupo`, el bloque ocupa
   * todo el ancho.
   *
   * Es un id de fila y no «cuántas columnas»: si cada bloque guardara el total, dos
   * bloques podrían creer que la fila tiene anchos distintos.
   */
  grupo?: string;
  /** sólo para type === "toggle": si está cerrado, se ocultan los hijos */
  collapsed?: boolean;
  /** 0..3 — un bloque con indent mayor que un toggle es su hijo */
  indent?: number;
  /** color de fondo, usado por callout */
  color?: ColorKey;
  /** sólo para type === "table" */
  table?: TableData;
  /** sólo para type === "media" */
  media?: MediaData;
  /** sólo para type === "bookmark" */
  bookmark?: BookmarkData;
  /** sólo para type === "synced" */
  synced?: SyncedData;
  /**
   * Sólo para type === "code": lenguaje del resaltado. Lista cerrada en
   * `lib/highlight.ts`; lo que no esté ahí se muestra como texto plano.
   */
  lenguaje?: string;
  /** sólo para type === "base" (informe #33) */
  base?: BaseIncrustada;
  /** sólo para type === "panel" (informe #23) */
  panel?: PanelDatos;
  /** sólo para type === "boton" (informe #14) */
  boton?: BotonBloque;
}

/**
 * Automatización de una base (informe #19): disparador → acción.
 *
 * `disparador.valor` es opcional y sólo tiene sentido con `propiedad_cambiada`:
 * limita la automatización a cuando la propiedad pasa a esa opción.
 */
export interface DisparadorAuto {
  tipo: import("./automatizaciones").DisparadorTipo;
  propId?: string;
  valor?: string;
}

export interface AccionAuto {
  tipo: import("./automatizaciones").AccionTipo;
  propId?: string;
  valor?: string;
}

export interface Automatizacion {
  id: string;
  nombre: string;
  activa: boolean;
  disparador: DisparadorAuto;
  accion: AccionAuto;
}

/** una línea del registro de automatizaciones que se muestra en el panel */
export interface AutoEvento {
  id: string;
  texto: string;
  hora: string;
}

/**
 * Acción de un botón de página (informe #14).
 *
 * `valor` es el destino: id de página, id de base o URL según el tipo. `texto` es
 * lo que se escribe: el título de la página que se crea o los párrafos que se
 * insertan.
 */
export interface BotonBloque {
  label: string;
  tipo: "abrir" | "crear_pagina" | "crear_fila" | "insertar";
  valor?: string;
  texto?: string;
}

/** base incrustada en una página: a qué base mira y con qué vista */
export interface BaseIncrustada {
  pageId: string;
  /** id de una vista con nombre de esa base; vacío = la vista activa */
  vistaId?: string;
  /** cuántas filas se muestran (por defecto 5) */
  limite?: number;
}

/** tipo de widget del panel: un número grande, una tabla corta o una lista */
export type WidgetTipo = "cuenta" | "tabla" | "lista";

export interface Widget {
  id: string;
  pageId: string;
  vistaId?: string;
  tipo: WidgetTipo;
}

export interface PanelDatos {
  widgets: Widget[];
}

export type PropType =
  | "title"
  | "text"
  | "select"
  | "status"
  | "date"
  | "checkbox"
  | "person"
  | "number"
  /**
   * Varias opciones a la vez. La celda guarda los ids de las opciones separados
   * por coma (el almacén de celdas sólo admite texto, número, booleano o nulo, y
   * un arreglo rompería la validación y los respaldos viejos).
   */
  | "multiselect"
  /**
   * Adjuntos en la fila. La celda guarda los ids de los archivos separados por
   * coma, por el mismo motivo que `multiselect`: los bytes están en IndexedDB
   * (`files`) y la celda sólo lleva ids — una fila con cinco PDF no engorda el
   * workspace, y el mismo archivo puede estar en dos filas sin duplicarse.
   */
  | "archivos"
  /**
   * Enlace, email y teléfono: la celda guarda **texto** y el `href` se arma al
   * dibujar (`enlaceDe`). Así lo guardado nunca es HTML y un `javascript:` es
   * texto, no un enlace.
   */
  | "url"
  | "email"
  | "telefono"
  /** 0–100 en la celda, dibujado como barra. */
  | "progreso"
  /** `personaId|YYYY-MM-DD` (ver `lib/props.ts`): quién verificó y cuándo. */
  | "verificacion"
  /** derivados de la fila, sin celda: fecha de creación y de última edición */
  | "creado"
  | "editado"
  /**
   * Y quién las hizo (informe #28): el miembro que creó la fila y el que la tocó
   * por última vez. Se derivan de `DbRow.createdBy` / `updatedBy`, que se escriben
   * solos con cada alta y cada edición.
   */
  | "creado_por"
  | "editado_por"
  /**
   * Dependencias dentro de la misma base (informe #27): la celda guarda los ids
   * de las filas que tienen que terminar antes, separados por coma. Se usa en la
   * cronología para dibujar las flechas y calcular el camino crítico
   * (`lib/dependencias.ts`); nunca se permite un círculo.
   */
  | "depende_de"
  /** número correlativo único de la fila, con prefijo de la base (NOO-12) */
  | "id"
  /**
   * Botón (informe #18, primera tajada): la celda no guarda nada, la propiedad
   * lleva la acción (`accion`). Abrir un enlace o una página desde la fila, sin
   * automatizaciones ni variables.
   */
  | "boton"
  /**
   * Valor calculado (informe #17): la celda **no guarda nada**, se evalúa al leer
   * con las otras propiedades de la fila (`lib/formulas.ts`). Guardar el resultado
   * lo desincronizaría con la primera edición de la celda de la que depende.
   */
  | "formula"
  /**
   * Relación con otra base (informe #15): la celda guarda los **ids de filas** de
   * la base destino, separados por coma (mismo criterio que multiselección y
   * archivos: la celda sólo admite texto, número, booleano o nulo).
   */
  | "relacion"
  /**
   * Rollup (informe #16): agregación sobre las filas relacionadas. Como la
   * fórmula, **no guarda nada**: se calcula al leer, porque el valor depende de
   * filas que pueden cambiar sin tocar esta.
   */
  | "rollup";

export interface SelectOption {
  id: string;
  name: string;
  color: ColorKey;
}

/**
 * Qué hace un botón de la base (informe #18).
 *
 * Además de abrir un enlace o una página, un botón puede **hacer algo**: crear
 * una fila en otra base (`crear_fila`, con el id de esa base en `valor`) o crear
 * una página hija con el título de la fila (`crear_pagina`, con el id de la página
 * madre en `valor`, vacío = raíz).
 */
export interface BotonAccion {
  tipo: "url" | "pagina" | "crear_fila" | "crear_pagina" | "editar_fila" | "avisar";
  /**
   * URL para `url`; id de página para `pagina`. Se guarda el id y no el título
   * para que renombrar la página no rompa el botón.
   */
  valor: string;
}

/**
 * Aviso escrito por un botón (informe #18) o por un recordatorio (informe #46).
 *
 * Vive en la base y no en la sesión: un aviso que desaparece al recargar es un
 * mensaje que nadie leyó. Se descarta a mano o cuando vence.
 */
export interface Aviso {
  id: string;
  tipo: "boton" | "recordatorio";
  texto: string;
  /** ms; cuándo se generó */
  cuando: number;
  /** id de la fila que lo disparó, si hay */
  rowId?: string;
  /** ya visto: deja de contar en la campana pero no se borra */
  visto?: boolean;
}

export interface Property {
  id: string;
  name: string;
  type: PropType;
  options?: SelectOption[];
  /** sólo para type === "boton": la acción que dispara */
  accion?: BotonAccion;
  /** sólo para type === "formula": la expresión que se evalúa en cada fila */
  formula?: string;
  /** sólo para type === "relacion": a qué base apunta y cómo se comporta */
  relacion?: RelacionConfig;
  /** sólo para type === "rollup": qué relación agrega y con qué cálculo */
  rollup?: RollupConfig;
  /**
   * Sólo para type === "number": cómo se muestra el número.
   *
   * Existía como campo suelto en el importador de CSV y **nadie lo leía**: un
   * importe de 48000 se veía «48000». Ahora es parte del contrato y lo usa la
   * celda, el pie y el texto plano.
   */
  numberFormat?: FormatoNumero;
  /**
   * Fecha **con rango** (informe #60): la celda guarda `desde/hasta` en ISO. Un
   * rango se guarda como una sola cadena y no como dos celdas porque una fila con
   * dos fechas sueltas no se puede ordenar, filtrar ni dibujar en el calendario.
   */
  rango?: boolean;
  /** fecha **con hora** (informe #60): la celda guarda `YYYY-MM-DDTHH:mm` */
  hora?: boolean;
  /**
   * Zona horaria con la que se muestra (informe #60), nombre IANA. Lo guardado es
   * la hora escrita —no se convierte—: cambiar de zona no mueve la agenda de
   * alguien que ya la había anotado.
   */
  zona?: string;
  /**
   * Días de antelación con los que avisar (informe #46). Sólo para propiedades de
   * fecha. `0` es «el mismo día»; `undefined`, sin recordatorio.
   *
   * Se guarda en la propiedad y no en la fila: «avisame una semana antes de todo lo
   * que vence» es una decisión de la columna, no de cada fila.
   */
  recordatorio?: number;
}

/** Formatos de la propiedad Número. Deliberadamente pocos y sin decimales raros. */
export type FormatoNumero = "numero" | "moneda" | "porcentaje" | "compacto";

/** Tamaño del tramo con el que una fecha se agrupa (informe #34). */
export type Granularidad = "dia" | "semana" | "mes" | "anio";

/**
 * Configuración de una relación (informe #15).
 *
 * `dbId` es el id de la **página** que contiene la base destino: en Nook una base
 * vive dentro de una página, así que la página es la identidad estable.
 *
 * `espejo` es lo que convierte la relación en de dos vías: apunta a la propiedad
 * que la representa del otro lado. Se guarda en la propiedad espejo (no en las
 * dos) para que borrar una de las dos columnas no deje a la otra apuntando a un
 * fantasma sin que nadie lo note: la que sobrevive se queda sin espejo y sigue
 * funcionando en una sola vía.
 */
export interface RelacionConfig {
  dbId: string;
  /** varias filas por celda (por defecto sí) */
  multiple?: boolean;
  /** mostrar (y mantener) la columna del otro lado */
  bilateral?: boolean;
  /** en la propiedad espejo: dónde está la relación original */
  espejo?: { pageId: string; propId: string };
}

/** Cálculos de un rollup: los del pie de la tabla, más contar y mostrar. */
export type CalculoRollup = CalculoColumna | "contar" | "mostrar" | "unicos";

/**
 * Configuración de un rollup (informe #16).
 *
 * `propId` es la columna de **relación** de esta misma base: el rollup no sabe ir
 * a buscar relaciones por su cuenta, agrega las de una columna concreta.
 * `campo` es la propiedad de la base destino que se agrega (no hace falta para
 * «contar»).
 */
export interface RollupConfig {
  propId: string;
  calculo: CalculoRollup;
  campo?: string;
}


export type CellValue = string | number | boolean | null;

/** Cada cuánto vuelve una fila que se repite. */
export interface Repeticion {
  cada: number;
  unidad: "dia" | "semana" | "mes" | "anio";
}

export interface DbRow {
  id: string;
  cells: Record<string, CellValue>;
  createdAt: number;
  /**
   * Última vez que se tocó la fila (celda o título). Lo usa la propiedad
   * «Editado el»; si falta (respaldo viejo) se lee como la fecha de creación.
   */
  updatedAt?: number;
  /** id del miembro que creó la fila (informe #28). Sin dato = «Vos». */
  createdBy?: string;
  /** id del miembro que la editó por última vez (informe #28) */
  updatedBy?: string;
  /**
   * Fila padre, para los sub-ítems (informe #26).
   *
   * Se guarda por id y no anidando las filas: así una fila sigue siendo una fila
   * (con sus celdas y su lugar en el orden) y el respaldo, los filtros y las
   * vistas planas —board, galería, calendario— siguen funcionando igual. Un
   * `parentId` que apunte a una fila borrada o a sí misma se descarta al cargar.
   */
  parentId?: string;
  /**
   * Repetición de la fila. La fila **es** la tarea: no se duplica en plantillas
   * como en la app de referencia, se mueve a la próxima fecha al completarla, y
   * el calendario dibuja sus próximas apariciones por adelantado.
   */
  repeat?: Repeticion;
}

/**
 * Vistas de una base de datos. Las de Notion que tienen sentido local:
 * tabla, board, lista, **galería** y **línea de tiempo**.
 * (Cronograma con dependencias y gráficos quedan fuera: exigen modelo de rangos
 * y un motor de cálculo que no aporta a una app de notas.)
 */
export type DbView =
  | "table"
  | "board"
  | "list"
  | "gallery"
  | "timeline"
  | "calendar"
  | "feed"
  | "form"
  /** gráfico de la base (informe #22) */
  | "chart";

/** Formas que puede tomar un gráfico de la base (informe #22). */
export type ChartKind = "barra" | "barra-h" | "linea" | "dona" | "numero";

/** Cómo se resume una columna para dibujar el gráfico. */
export type ChartCalculo = "suma" | "promedio" | "contar" | "max" | "min";

/**
 * Configuración del gráfico de una base.
 *
 * Se guarda en la **base** y no en la vista, igual que `jerarquia`: describe los
 * datos que se quieren mirar. `valor` es la propiedad numérica que se resume y
 * `grupo` la que reparte las filas en categorías; sin `grupo`, el gráfico tiene
 * una sola barra (el total), que es una respuesta útil y no un error.
 */
export interface ChartConfig {
  tipo: ChartKind;
  valor?: string;
  grupo?: string;
  calculo: ChartCalculo;
}

/**
 * Qué filas muestra la tabla según su jerarquía (sub-ítems, informe #26).
 *
 *  - `todos`: padres e hijos, con los hijos colgando de su padre;
 *  - `padres`: sólo las filas de primer nivel (el «resumen» de un proyecto);
 *  - `subitems`: sólo las que tienen padre (el «detalle»).
 */
export type Jerarquia = "todos" | "padres" | "subitems";

/**
 * Cálculo que se muestra al pie de una columna de la tabla.
 *
 * La app de referencia deja elegir uno por columna y lo guarda con la vista; acá
 * se hace lo mismo, con los cálculos que tienen sentido sobre los tipos que Nook
 * ya soporta (números y checkbox). `null` = sin cálculo, la columna no muestra pie.
 */
export type CalculoColumna =
  | "contar"
  | "llenos"
  | "vacios"
  | "suma"
  | "media"
  | "mediana"
  | "min"
  | "max"
  | "rango"
  | "marcados";

/** Filtro, orden y agrupación de una vista concreta. */
export interface ViewConfig {
  /** tipo de vista que usa esta vista con nombre (0.42.0) */
  view?: DbView;
  groupBy: string;
  sorts: { propertyId: string; dir: "asc" | "desc" }[];
  filter: { propertyId: string; optionId: string } | null;
  /** propiedades ocultas en esta vista */
  ocultas: string[];
  /** ancho de cada columna de la tabla, por id de propiedad */
  anchos: Record<string, number>;
  /** columnas del board que el usuario dejó colapsadas (por id de opción) */
  colapsadas: string[];
  /** cálculo del pie de cada columna de la tabla, por id de propiedad */
  calculos: Record<string, CalculoColumna>;
}

/**
 * Plantilla de fila: valores preestablecidos para crear una entrada nueva.
 *
 * En la app de referencia es una mini-página; acá, como una fila de Nook sólo
 * tiene celdas, la plantilla es exactamente eso: un juego de valores con nombre.
 * Se guarda con la base (y por lo tanto en el respaldo) y no ocupa una fila.
 */
export interface DbTemplate {
  id: string;
  name: string;
  icon?: string;
  cells: Record<string, CellValue>;
}

export interface Database {
  properties: Property[];
  rows: DbRow[];
  view: DbView;
  /** id de la propiedad por la que agrupa la vista board */
  groupBy: string;
  sorts: { propertyId: string; dir: "asc" | "desc" }[];
  filter: { propertyId: string; optionId: string } | null;
  /**
   * Configuración guardada de cada **vista con nombre** (informe #32).
   *
   * La clave es el id de la vista (`vistas`), no el tipo. Cada vista con nombre
   * guarda su tipo (`view`) y su propia configuración: filtro, orden, agrupación,
   * columnas ocultas, anchos, colapsadas y cálculos. Así la misma base se puede
   * mirar de dos maneras —«pendientes», «facturado»— sin duplicar los datos.
   *
   * Los campos planos de `Database` (`filter`, `sorts`, `groupBy`, `view`…) son
   * la vista **activa**: se guardan en su vista al cambiarla y se restauran de
   * ella. Es el mismo truco que ya usaba el cambio de pestaña, ahora con nombre.
   */
  viewConfig?: Partial<Record<string, ViewConfig>>;
  /**
   * Vistas con nombre de la base, en orden. Siempre hay al menos una.
   *
   * Los datos (propiedades y filas) son de la base; lo que cambia entre vistas
   * es cómo se miran. Borrar una vista no borra filas.
   */
  vistas?: { id: string; name: string }[];
  /** id de la vista con nombre que se está mirando */
  vistaActiva?: string;
  /** propiedades ocultas en la vista actual (se guarda por vista) */
  ocultas?: string[];
  /** ancho de las columnas de la tabla en la vista actual (se guarda por vista) */
  anchos?: Record<string, number>;
  /**
   * Segunda propiedad de agrupación (subgrupos, informe #34).
   *
   * Sólo la tabla los dibuja: el tablero parte en columnas y una matriz de dos
   * ejes deja de ser un tablero. Si coincide con `groupBy`, o no existe, se
   * ignora al agrupar.
   */
  subGroupBy?: string;
  /**
   * Tercer nivel de agrupado (#34). Tres columnas es donde se vuelve difícil de
   * leer, así que el tope es tres y no «los que quieras»: más que eso ya no es una
   * tabla agrupada, es un informe.
   */
  subGroupBy2?: string;
  /** tramo con el que se agrupa una propiedad de fecha; por defecto, el mes */
  granularidadFecha?: Granularidad;
  /** columnas colapsadas del board (se guarda por vista) */
  colapsadas?: string[];
  /** cálculo del pie de la tabla en la vista actual (se guarda por vista) */
  calculos?: Record<string, CalculoColumna>;
  /**
   * Filtros avanzados: varias condiciones combinables con Y / O.
   * Conviven con el `filter` simple (que sigue existiendo por compatibilidad):
   * si hay filtros avanzados, se aplican además de aquél.
   */
  filtros?: import("./filters").FiltroCond[];
  /** cómo se combinan los filtros avanzados */
  combinador?: import("./filters").Combinador;
  /** automatizaciones de esta base (informe #19) */
  auto?: Automatizacion[];
  /** las últimas ejecuciones, para que se vea que pasó algo */
  autoLog?: AutoEvento[];
  /** claves `auto:fila:día` del disparador de fecha, para no repetirlo */
  autoCorridas?: string[];
  /** avisos generados por botones y recordatorios (informes #18 y #46) */
  avisos?: Aviso[];
  /** plantillas de fila de esta base de datos */
  templates?: DbTemplate[];
  /**
   * Último número repartido por la propiedad «ID único».
   *
   * Es un contador de la base y no de la fila a propósito: borrar NOO-7 no hace
   * que la próxima fila sea NOO-7 otra vez (dos documentos distintos con el mismo
   * identificador es exactamente lo que un ID viene a evitar).
   */
  idSeq?: number;
  /**
   * Filas con los sub-ítems ocultos. Se guarda con la base (no con una vista) para
   * que la tabla abra como la dejaste, igual que las columnas del board.
   */
  hijosOcultos?: string[];
  /** qué filas muestra la tabla: todas, sólo padres o sólo sub-ítems */
  jerarquia?: Jerarquia;
  /** cómo se dibuja el gráfico de la base (informe #22) */
  grafico?: ChartConfig;
}

/** Una respuesta dentro de un hilo de comentarios. */
export interface ComentarioRespuesta {
  id: string;
  autorId: string;
  texto: string;
  /** milisegundos: la hora del comentario, no un día suelto */
  fecha: number;
}

/**
 * Comentario (informe #44), en sus tres niveles.
 *
 *  - en la **página**: `blockId` ausente;
 *  - en un **bloque**: `blockId` con el bloque al que se ancla;
 *  - sobre un **fragmento**: además `fragmento`, el texto citado — que se guarda
 *    como texto y no como posición en el HTML, porque una edición del bloque
 *    invalidaría cualquier desplazamiento y el comentario apuntaría al azar.
 *
 * Es un hilo de un nivel de respuestas, como en la app de referencia: más
 * profundidad no se puede leer en una barra lateral.
 */
export interface Comentario {
  id: string;
  blockId?: string;
  fragmento?: string;
  texto: string;
  autorId: string;
  fecha: number;
  /** resuelto = sigue guardado pero no cuenta ni molesta */
  resuelto?: boolean;
  respuestas: ComentarioRespuesta[];
}

export interface Page {
  id: string;
  title: string;
  icon: string | null;
  /**
   * Una carpeta es una página sin cuerpo: agrupa páginas hijas y archivos.
   *
   * Se modela como una página y no como una entidad aparte porque el árbol, el
   * arrastre, la papelera, el historial y el respaldo ya funcionan con páginas:
   * inventar un segundo tipo de nodo obligaba a duplicar todo eso. Lo único que
   * cambia es qué se dibuja a la derecha del título.
   */
  isFolder?: boolean;
  /**
   * Verificación de la página (wiki con verificación, informe #39).
   *
   * `personaId` es quién la dio por buena, `fecha` el día en que lo hizo y
   * `vence` el día a partir del cual conviene revisarla (opcional: una página de
   * referencia permanente no caduca). Las fechas son `YYYY-MM-DD`, el mismo
   * formato que usa una propiedad Fecha, así se comparan como texto.
   */
  verificado?: { personaId: string; fecha: string; vence?: string };
  /** hilos de comentarios de la página (informe #44) */
  comentarios?: Comentario[];
  /**
   * Tipografía del documento. Se guarda por página, como en la app de
   * referencia: una nota de lectura puede ir en serif y una ficha técnica en
   * mono sin cambiar el resto del workspace.
   */
  font?: "default" | "serif" | "mono";
  /**
   * «Texto pequeño»: reduce el cuerpo de la página sin tocar el zoom global ni
   * la tipografía. Es una preferencia **de la página** (como la fuente), no del
   * workspace: en Notion se elige por página y así se guarda acá.
   */
  textoChico?: boolean;
  /**
   * Página bloqueada: se ve igual pero no se puede editar hasta desbloquearla.
   *
   * Es la protección contra el «toqué algo sin querer» que en la app de
   * referencia no tiene atajo de teclado (una queja de años): acá se activa y se
   * saca con ⌘⇧B.
   */
  locked?: boolean;
  cover: string | null;
  /**
   * Encuadre vertical de la portada, 0–100 (informe #12). Sólo tiene sentido con
   * una imagen: los degradados y patrones no se recortan.
   */
  coverPos?: number;
  parentId: string | null;
  order: number;
  space: "private" | "team";
  /** equipo al que pertenece la página (informe #38); sin él, «Equipo» genérico */
  teamId?: string;
  /** acceso propio de la página (informe #47); sin él, hereda el del equipo */
  acceso?: AccesoPagina;
  blocks: Block[];
  database: Database | null;
  favorite: boolean;
  trashed: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * Metadatos de un archivo adjunto.
 *
 * Los metadatos viajan en el workspace (y en el respaldo JSON, que es texto); el
 * contenido binario vive en **IndexedDB**, porque un PDF de 3 MB no entra en la
 * cuota de `localStorage` y meterlo ahí dejaría al usuario sin poder guardar ni
 * una nota.
 */
export interface FileMeta {
  id: string;
  /** nombre original, con extensión */
  name: string;
  /** tipo MIME tal como lo reporta el sistema ("" si no lo sabe) */
  mime: string;
  /** tamaño en bytes */
  size: number;
  /** carpeta que lo contiene; `null` = suelto en la raíz */
  folderId: string | null;
  createdAt: number;
}

export interface Person {
  id: string;
  name: string;
  initials: string;
  color: ColorKey;
}

export type Theme = "light" | "dark";

/* ========================================================================== */
/*                     Preferencias de lectura, voz y Pomodoro                */
/* ========================================================================== */

/** Papel de lectura: los cuatro que ofrece el visor original. */
export type PaperKey = "white" | "sepia" | "gray" | "black";

export interface TtsPrefs {
  /** `voiceURI` de la voz elegida (null = la mejor automática) */
  voiceURI: string | null;
  rate: number; // 0.5 – 2
  pitch: number; // 0 – 2
  volume: number; // 0 – 1
  /** sigue la lectura con scroll automático */
  autoScroll: boolean;
}

export interface ReadingPrefs {
  /** modo lectura: oculta el chrome de edición */
  mode: boolean;
  paper: PaperKey;
  /** 0.9 – 1.4 */
  fontScale: number;
  /** barra fina de progreso arriba del documento */
  showProgress: boolean;
  /** recordar la posición de scroll por página */
  remember: boolean;
  /** pageId → scrollTop en px */
  positions: Record<string, number>;
}

export interface PomodoroPrefs {
  /** minutos */
  work: number;
  rest: number;
  longRest: number;
  /** cada cuántas sesiones toca descanso largo */
  sessionsBeforeLong: number;
  autoStart: boolean;
  sound: boolean;
}

/** Un día de historial del Pomodoro. */
export interface PomodoroDay {
  /** YYYY-MM-DD */
  date: string;
  sessions: number;
  focusSeconds: number;
}

/** Posición y acople de la barra flotante de lectura. */
export type DockSide = "float" | "left" | "right";

export interface BarPos {
  dock: DockSide;
  /** coordenadas en px dentro del viewport (sólo si dock === "float") */
  x: number;
  y: number;
}

export const DEFAULT_TTS: TtsPrefs = {
  voiceURI: null,
  rate: 1,
  pitch: 1,
  volume: 1,
  autoScroll: true,
};

export const DEFAULT_READING: ReadingPrefs = {
  mode: false,
  paper: "white",
  fontScale: 1,
  showProgress: true,
  remember: true,
  positions: {},
};

export const DEFAULT_POMODORO: PomodoroPrefs = {
  work: 25,
  rest: 5,
  longRest: 15,
  sessionsBeforeLong: 4,
  autoStart: false,
  sound: true,
};

export const DEFAULT_BAR: BarPos = { dock: "float", x: -1, y: -1 };

/* ========================================================================== */
/*                          Miembros del workspace                            */
/* ========================================================================== */

/**
 * Roles de un miembro. El workspace **no tiene límite de miembros**: la lista
 * crece sin tope y vive en el estado persistido.
 */
export type MemberRole = "owner" | "admin" | "editor" | "commenter" | "viewer";

export const MEMBER_ROLES: MemberRole[] = ["owner", "admin", "editor", "commenter", "viewer"];

export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  owner: "Propietario",
  admin: "Administrador",
  editor: "Puede editar",
  commenter: "Puede comentar",
  viewer: "Puede ver",
};

/**
 * Equipo (teamspace) del workspace (informe #38).
 *
 * Un equipo es un **conjunto de miembros y una sección de la barra lateral**: las
 * páginas que le pertenecen viven ahí y no en «Privado». En Notion, además, el
 * equipo trae permisos propios; acá el permiso del equipo fija el nivel por
 * defecto de sus páginas (`acceso` de la página lo puede ajustar).
 *
 * Sin servidor no hay cuentas de verdad: el equipo y sus miembros se aplican
 * **contra el miembro activo** («Quién sos» en Configuración), que es lo que
 * permite probar los permisos en un solo dispositivo.
 */
export interface Team {
  id: string;
  name: string;
  /** emoji de la sección; sin él, un cuadrado genérico */
  emoji?: string;
  /** ids de `members` */
  members: string[];
  /** nivel por defecto de las páginas del equipo */
  acceso: NivelAcceso;
  createdAt: number;
}

/** Niveles de acceso de una página, igual que la app de referencia. */
export type NivelAcceso = "total" | "editar" | "comentar" | "ver";

export const NIVELES_ACCESO: NivelAcceso[] = ["total", "editar", "comentar", "ver"];

export const NIVEL_ACCESO_LABEL: Record<NivelAcceso, string> = {
  total: "Acceso total",
  editar: "Puede editar",
  comentar: "Puede comentar",
  ver: "Puede ver",
};

/**
 * Acceso propio de una página (informe #47).
 *
 * Hereda el del equipo (o «total» si es privada) salvo que se toque: entonces
 * guarda su nivel y, opcionalmente, **a quiénes** se aplica. Vacío = los miembros
 * del equipo.
 */
export interface AccesoPagina {
  nivel: NivelAcceso;
  /** ids de miembros con acceso puntual; vacío = todo el equipo */
  miembros: string[];
}

/**
 * Evento del registro de auditoría (informe #50).
 *
 * Guarda **quién hizo qué y cuándo** sobre las acciones que importan: crear y
 * borrar páginas, invitar o sacar gente, cambiar roles, tocar equipos o accesos,
 * restaurar una versión, importar o restablecer el workspace. Las ediciones de
 * texto no se registran: serían miles de renglones que no ayudan a nadie y
 * engordarían el respaldo. El tope lo aplica el almacén (`lib/store.ts`).
 */
export interface EventoAuditoria {
  id: string;
  /** ms epoch */
  at: number;
  /** código estable del tipo de evento (`pagina_creada`, `rol_cambiado`…) */
  tipo: string;
  /** id del miembro que lo hizo; sin dato, el dueño del workspace */
  quien?: string;
  /** texto legible: qué se hizo, con nombres y títulos */
  detalle: string;
  /** página afectada, si el evento es de una página */
  pageId?: string;
}

/** Rótulo de cada tipo de evento, para la lista y los filtros. */
export const AUDITORIA_LABEL: Record<string, string> = {
  pagina_creada: "Página creada",
  pagina_borrada: "Página a la papelera",
  pagina_restaurada: "Página restaurada",
  version_restaurada: "Versión restaurada",
  miembro_invitado: "Miembro invitado",
  miembro_quitado: "Miembro quitado",
  rol_cambiado: "Rol cambiado",
  equipo_creado: "Equipo creado",
  equipo_borrado: "Equipo borrado",
  equipo_editado: "Equipo editado",
  acceso_cambiado: "Acceso cambiado",
  importado: "Importado",
  workspace_restablecido: "Workspace restablecido",
  auditoria_limpiada: "Registro limpiado",
};

export interface Member {
  id: string;
  name: string;
  email: string;
  /** iniciales para el avatar (máx. 2 letras) */
  initials: string;
  color: ColorKey;
  role: MemberRole;
  /** ISO date de alta */
  joinedAt: string;
  /** invitación enviada, todavía no aceptó */
  pending?: boolean;
}

/** Iniciales a partir de un nombre o de un correo. */
export function initialsOf(name: string): string {
  const clean = name.trim();
  if (!clean) return "?";
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}
