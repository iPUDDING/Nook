"use client";

import { create } from "zustand";
import { persist, createJSONStorage, type StateStorage } from "zustand/middleware";
import {
  DEFAULT_PLAN,
  fileLimitMb,
  historyLimit,
  limiteEfectivo,
  isPlanTier,
  isValidLicenseKey,
  normalizeLicenseKey,
  seatLimit,
  storageLimitMb,
  type PlanState,
  type PlanTier,
} from "./plan";
import { fechaDeTexto, proximaDesdeHoy, repeticionValida, textoDeFecha } from "./repeat";
import { sanearPersistido } from "./schema";
import type { Combinador, FiltroCond } from "./filters";
import {
  claveDeFecha,
  dispara,
  fechaDeFila,
  valorDeAccion,
  type DisparadorTipo,
} from "./automatizaciones";
import { avisarGuardado } from "./saved";
import { MEMBER_ROLE_LABEL } from "./types";
import { motivoSinPermiso, puedeAdministrar } from "./permisos";
import { AUTOR_LOCAL, buildSeedPages, SEED_EXPANDED, SEED_MEMBERS, SEED_SELECTED, SEED_TEAMS } from "./seed";
import type { PronRule } from "./speech";
import {
  DEFAULT_BAR,
  DEFAULT_POMODORO,
  DEFAULT_READING,
  DEFAULT_TTS,
  type BarPos,
  type Block,
  type BotonAccion,
  type Aviso,
  type CalculoColumna,
  type FormatoNumero,
  type RollupConfig,
  type CellValue,
  type ChartConfig,
  type DbRow,
  type DbView,
  type Jerarquia,
  type Database,
  type ViewConfig,
  type Automatizacion,
  initialsOf,
  MEMBER_ROLES,
  type Member,
  type MemberRole,
  type Page,
  type PomodoroDay,
  type Property,
  type PropType,
  type PomodoroPrefs,
  type ReadingPrefs,
  type FileMeta,
  type TableData,
  type Theme,
  type TtsPrefs,
  type Repeticion,
  type Team,
  type EventoAuditoria,
  type AccesoPagina,
  type NivelAcceso,
} from "./types";
import { base64ToBlob, removeBlob, saveBlob } from "./files";
import { PROP_TYPES } from "./props";
import { urlDeEnlace } from "./enlaces";
import { sanitizePages } from "./sanitize";
import {
  addVersion,
  loadVersions,
  makeVersion,
  pruneByDays,
  saveVersions,
  sameContent,
  type VersionMap,
} from "./versions";
import { limpiarReferencias } from "./relaciones";
import { normalizeTable } from "./table";
import { dayKey, descendantsOf, uid } from "./utils";

/** Pedidos de foco entre componentes sin pasar por estado global persistido. */
let focusRequest: { blockId: string; at: "start" | "end" | number } | null = null;
export const requestBlockFocus = (blockId: string, at: "start" | "end" | number = "end") => {
  focusRequest = { blockId, at };
};
export const takeBlockFocus = () => {
  const req = focusRequest;
  focusRequest = null;
  return req;
};

export const emptyBlock = (): Block => ({ id: uid("blk"), type: "paragraph", html: "", indent: 0 });

interface State {
  pages: Record<string, Page>;
  selectedId: string;
  /**
   * Miembros del workspace. **Sin tope** con la suscripción activa (que es el
   * estado por defecto): la lista crece tanto como quieras.
   */
  members: Member[];
  /**
   * Quién está usando la app (informe #28): el «miembro activo» del que hablaba
   * el informe. Es local y se elige a mano —no hay servidor que lo sepa— y es lo
   * que firman las filas nuevas y las ediciones.
   */
  yoId?: string;
  /**
   * Equipos del workspace (informe #38). Cada uno es una sección de la barra
   * lateral con su propia gente y su nivel de acceso por defecto.
   */
  teams: Team[];
  /**
   * Registro de auditoría (informe #50): las acciones que importan, con quién y
   * cuándo. Se recorta a los últimos 400 eventos —el registro es para mirar, no
   * para archivar— y se persiste con el workspace.
   */
  auditoria: EventoAuditoria[];
  /**
   * Retención del historial de versiones, en días, elegida en Configuración
   * (informe #50). `null` = usar la del plan. Nunca puede superar la del plan: el
   * plan es el techo y la preferencia sólo puede pedir menos.
   */
  retencionDias?: number | null;

  /**
   * Suscripción. Arranca activa en el plan desbloqueado, con todos los límites
   * desactivados. Se persiste: si la activás con una licencia, queda guardada.
   */
  plan: PlanState;
  expanded: Record<string, boolean>;
  sidebarOpen: boolean;
  theme: Theme;
  fullWidth: boolean;
  /**
   * Zoom del contenido de la página, en porcentaje (50–200).
   *
   * Se aplica sólo al cuerpo de la página, no a la barra lateral ni a la barra
   * superior: agrandar la letra no tiene por qué agrandar los menús.
   */
  zoom: number;

  /* ---- lectura, voz y productividad (se persisten) ---- */
  tts: TtsPrefs;
  reading: ReadingPrefs;
  pomodoro: PomodoroPrefs;
  /** historial de versiones por página (se persiste aparte: ver `lib/versions.ts`) */
  versions: VersionMap;
  /** metadatos de archivos adjuntos; los bytes viven en IndexedDB (`lib/files.ts`) */
  files: FileMeta[];
  /** historial de sesiones, una entrada por día */
  pomHistory: PomodoroDay[];
  bar: BarPos;
  rules: PronRule[];

  // UI efímera (no se persiste)
  paletteOpen: boolean;
  shareOpen: boolean;
  shortcutsOpen: boolean;
  settingsOpen: boolean;
  trashOpen: boolean;
  peekRowId: string | null;
  /**
   * Bloque «copiado» como referencia para pegarlo sincronizado (informe #3).
   * Es efímero a propósito: es un portapapeles, no un dato del documento.
   */
  syncRef: { pageId: string; blockId: string } | null;
  /** panel de comentarios abierto (informe #44) */
  comentariosOpen: boolean;
  /** panel «Mi tareas» abierto (informe #40) */
  misTareasOpen: boolean;
  /** mapa de enlaces abierto (informe #41) */
  grafoOpen: boolean;
  /** bandeja de entrada abierta (informe #42) */
  bandejaOpen: boolean;
  /** galería de plantillas abierta (informe #51) */
  plantillasOpen: boolean;
  /** propiedad de fórmula que se está editando (informe #17); `null` = cerrado */
  formulaEdit: string | null;
  /** bloque y texto citado con los que se abre el panel; `null` = comentario de página */
  comentarioAncla: { blockId: string; fragmento?: string } | null;
  historyOpen: boolean;
  mindmapOpen: boolean;
  /** índice de secciones de la página abierto */
  outlineOpen: boolean;
  pasteOpen: boolean;
  /** pestaña con la que abre Configuración (efímero) */
  settingsTab: string | null;
  /** registro de auditoría abierto (informe #50) */
  auditoriaOpen: boolean;
  /** panel «qué no hay, y por qué» (ola 48) */
  alcanceOpen: boolean;

  // ---- navegación / UI
  selectPage: (id: string) => void;
  /** abre una página y despliega sus ancestros (enlaces compartidos) */
  revelarPagina: (id: string) => void;
  toggleExpanded: (id: string) => void;
  toggleSidebar: () => void;
  setTheme: (t: Theme) => void;
  toggleFullWidth: () => void;
  /** fija el zoom del contenido (se recorta a 50–200 %) */
  setZoom: (valor: number) => void;
  setUI: (
    patch: Partial<
      Pick<
        State,
        | "paletteOpen"
        | "shareOpen"
        | "shortcutsOpen"
        | "settingsOpen"
        | "trashOpen"
        | "peekRowId"
        | "syncRef"
        | "comentariosOpen"
        | "misTareasOpen"
        | "grafoOpen"
        | "bandejaOpen"
        | "plantillasOpen"
        | "formulaEdit"
        | "comentarioAncla"
        | "mindmapOpen"
        | "outlineOpen"
        | "pasteOpen"
        | "auditoriaOpen"
        | "alcanceOpen"
        | "historyOpen"
        | "settingsTab"
      >
    >,
  ) => void;

  // ---- páginas
  createPage: (parentId?: string | null, patch?: Partial<Page>) => string;
  updatePage: (id: string, patch: Partial<Page>) => void;
  /** bloquea o desbloquea una página (protege de ediciones por accidente) */
  toggleLock: (id: string) => void;
  trashPage: (id: string) => void;
  restorePage: (id: string) => void;
  deletePermanently: (id: string) => void;
  emptyTrash: () => void;
  /**
   * Deshacer / rehacer de los cambios de esta sesión (ola 47).
   *
   * Devuelven `false` cuando no hay nada que deshacer, para que la interfaz pueda
   * no hacer nada sin adivinar. Las pilas viven **en memoria** (no se persisten y
   * se pierden al recargar): el historial que sobrevive a un cierre es el de
   * versiones, que es otra cosa y se abre desde «Historial». Intentar guardar
   * cada tecla en disco costaría cuota y no es lo que nadie espera de un ⌘Z.
   */
  deshacer: () => boolean;
  rehacer: () => boolean;
  duplicatePage: (id: string) => string;
  toggleFavorite: (id: string) => void;
  /**
   * Verificación de la página (informe #39).
   *
   * `personaId` vacío la quita. `dias` es el vencimiento: `null` = no caduca.
   * La fecha de hoy se calcula acá (y no en la interfaz) para que una página
   * verificada desde dos lugares distintos quede con la misma marca.
   */
  verificarPagina: (id: string, personaId: string | null, dias?: number | null) => void;

  // ---- comentarios (informe #44)
  /** agrega un hilo; `ancla` es el bloque (y el texto citado) al que se refiere */
  addComentario: (pageId: string, texto: string, ancla?: { blockId?: string; fragmento?: string }) => string;
  responderComentario: (pageId: string, comentarioId: string, texto: string) => void;
  resolverComentario: (pageId: string, comentarioId: string) => void;
  borrarComentario: (pageId: string, comentarioId: string) => void;
  /** tipografía del documento: predeterminada, serif o mono */
  setPageFont: (id: string, font: "default" | "serif" | "mono") => void;
  movePage: (id: string, newParentId: string | null) => void;
  /**
   * Mueve una página a `parentId` y la deja en la posición `index` entre sus
   * hermanos, renumerando el orden de todos. Es lo que necesita el arrastre del
   * árbol: sin renumerar, dos páginas pueden quedar con el mismo `order` y el
   * orden visual se vuelve impredecible.
   */
  movePageTo: (id: string, parentId: string | null, index: number, space?: "private" | "team") => void;

  // ---- bloques
  setBlocks: (pageId: string, blocks: Block[]) => void;
  patchBlock: (pageId: string, blockId: string, patch: Partial<Block>) => void;
  insertBlock: (pageId: string, afterBlockId: string | null, block: Block) => void;
  /**
   * Inserta varios bloques de una vez (importar o pegar Markdown).
   * Si `replaceId` apunta a un bloque, ése se reemplaza en el lugar: es lo que
   * hace que pegar sobre un bloque vacío se sienta natural.
   */
  insertBlocks: (pageId: string, afterBlockId: string | null, blocks: Block[], replaceId?: string | null) => void;
  /** reemplaza los datos de una tabla */
  setBlockTable: (pageId: string, blockId: string, table: TableData) => void;
  removeBlock: (pageId: string, blockId: string) => void;
  moveBlock: (pageId: string, from: number, to: number) => void;
  indentBlock: (pageId: string, blockId: string, delta: number) => void;
  /**
   * Pone el bloque al costado del anterior (informe #2). El primero de la fila manda:
   * si ya estaba en una fila, se suma a esa.
   */
  ponerAlCostado: (pageId: string, blockId: string) => void;
  /** saca el bloque de su fila de columnas */
  sacarDelCostado: (pageId: string, blockId: string) => void;

  // ---- base de datos
  patchDatabase: (pageId: string, patch: Partial<Database>) => void;
  setView: (pageId: string, view: DbView) => void;
  // ---- automatizaciones (informe #19)
  /** crea una automatización vacía (disparador «se crea una fila», acción «crear fila») */
  addAuto: (pageId: string, nombre?: string) => string;
  patchAuto: (pageId: string, autoId: string, patch: Partial<Automatizacion>) => void;
  borrarAuto: (pageId: string, autoId: string) => void;
  /**
   * Corre las automatizaciones de una base para un evento.
   *
   * Se llama desde `addRow` y `updateCell`, y desde el reloj para las fechas. Una
   * automatización que escribe una celda **no** vuelve a disparar automatizaciones:
   * sin esa guarda, dos reglas que se pisan se llaman para siempre.
   */
  correrAutos: (pageId: string, evento: { tipo: DisparadorTipo; rowId: string; propId?: string; valor?: CellValue }) => void;
  /** mira las automatizaciones de fecha de todas las bases (una vez por día y fila) */
  correrAutosDeFecha: () => void;
  /**
   * Vistas con nombre (informe #32): cada una guarda su tipo y su configuración,
   * así la misma base se mira de dos maneras sin duplicar filas.
   */
  /** crea una vista con nombre; `duplicarDe` copia la configuración de otra */
  addVista: (pageId: string, name?: string, duplicarDe?: string) => string;
  renombrarVista: (pageId: string, vistaId: string, name: string) => void;
  /** borra una vista con nombre; nunca la última, y no toca las filas */
  borrarVista: (pageId: string, vistaId: string) => void;
  /** guarda la vista actual y abre otra (restaura tipo, filtro, orden, agrupación) */
  setVistaActiva: (pageId: string, vistaId: string) => void;
  /** agrega una fila; `parentId` la crea como sub-ítem de otra (informe #26) */
  addRow: (pageId: string, cells?: Record<string, CellValue>, parentId?: string | null) => string;
  /** quién está usando la app (informe #28) */
  setYo: (id: string) => void;
  /* ------------------------------ equipos (#38) ------------------------------ */
  addTeam: (nombre: string, miembros?: string[]) => string;
  renombrarTeam: (id: string, nombre: string) => void;
  borrarTeam: (id: string) => void;
  setAccesoTeam: (id: string, acceso: NivelAcceso) => void;
  alternarMiembroTeam: (teamId: string, memberId: string) => void;
  setPageTeam: (pageId: string, teamId: string | null) => void;
  /* --------------------------- acceso por página (#47) ---------------------- */
  setAccesoPagina: (pageId: string, acceso: AccesoPagina | null) => void;
  /* --------------------------- administración (#50) ------------------------- */
  /** deja constancia de una acción; lo llaman las propias acciones */
  registrar: (tipo: string, detalle: string, pageId?: string) => void;
  limpiarAuditoria: () => void;
  /** retención del historial en días; `null` = la del plan */
  setRetencion: (dias: number | null) => void;
  /** rango, hora y zona de una propiedad Fecha (informe #60) */
  setFechaOpciones: (
    pageId: string,
    propId: string,
    opciones: { rango?: boolean; hora?: boolean; zona?: string },
  ) => void;
  /** mueve la fila bajo un padre (o a primer nivel con `null`); ignora ciclos */
  setRowParent: (pageId: string, rowId: string, parentId: string | null) => void;
  /** muestra u oculta los sub-ítems de una fila en la tabla */
  toggleHijos: (pageId: string, rowId: string) => void;
  /** qué filas muestra la tabla: todas, sólo padres o sólo sub-ítems */
  setJerarquia: (pageId: string, jerarquia: Jerarquia) => void;
  /** configuración del gráfico de la base (informe #22) */
  setGrafico: (pageId: string, grafico: ChartConfig) => void;
  deleteRow: (pageId: string, rowId: string) => void;
  updateCell: (pageId: string, rowId: string, propId: string, value: CellValue) => void;
  /** guarda o quita la repetición de una fila */
  setRowRepeat: (pageId: string, rowId: string, rep: Repeticion | null) => void;
  /** muestra u oculta una propiedad en la vista actual */
  togglePropiedad: (pageId: string, propId: string) => void;
  /** guarda el ancho de una columna de la tabla en la vista actual */
  setAnchoColumna: (pageId: string, propId: string, ancho: number) => void;
  /** colapsa o expande una columna del board (se guarda con la vista) */
  toggleColumnaBoard: (pageId: string, optionId: string) => void;
  /** pone o quita el cálculo del pie de una columna de la tabla (`null` = sin cálculo) */
  setCalculoColumna: (pageId: string, propId: string, calculo: CalculoColumna | null) => void;
  /** agrega (o reemplaza, si es de la misma propiedad y operador) una condición */
  setFiltro: (pageId: string, cond: FiltroCond) => void;
  /** quita la condición en esa posición */
  quitarFiltro: (pageId: string, indice: number) => void;
  /** limpia todas las condiciones avanzadas */
  limpiarFiltros: (pageId: string) => void;
  /** cómo se combinan: todas (y) o cualquiera (o) */
  setCombinador: (pageId: string, combinador: Combinador) => void;
  /**
   * Crea una propiedad de **relación** hacia otra base (informe #15).
   *
   * Si `bilateral`, también crea la columna espejo en la base destino, con sus
   * dos datos apuntándose: borrar una de las dos deja a la otra funcionando en
   * una sola vía, que es un estado válido y no un fantasma.
   */
  addRelacion: (
    pageId: string,
    destinoId: string,
    opciones?: { name?: string; multiple?: boolean; bilateral?: boolean },
  ) => string;
  /** cambia a qué base apunta una relación existente (y su nombre) */
  setRelacion: (pageId: string, propId: string, config: { dbId?: string; multiple?: boolean }) => void;
  /** configura el rollup de una propiedad (qué relación agrega y con qué cálculo) */
  setRollup: (pageId: string, propId: string, config: RollupConfig | null) => void;
  /** mueve una opción de estado/selección a otra posición (informe #30) */
  moverOpcion: (pageId: string, propId: string, opcionId: string, hacia: number) => void;
  /** renombra una opción */
  renombrarOpcion: (pageId: string, propId: string, opcionId: string, nombre: string) => void;
  /** borra una opción y limpia las celdas que la usaban */
  borrarOpcion: (pageId: string, propId: string, opcionId: string) => void;
  /** crea una propiedad en la base; devuelve su id */
  addProperty: (pageId: string, name: string, type: PropType) => string;
  /** reparte los números de «ID único» que falten (idempotente) */
  repartirIds: (pageId: string) => void;
  /** renombra una propiedad (el título también) */
  renameProperty: (pageId: string, propId: string, name: string) => void;
  /** acción de un botón de la base (informe #18); `null` lo deja sin configurar */
  setAccionBoton: (pageId: string, propId: string, accion: BotonAccion | null) => void;
  /** deja un aviso en la base (botón «avisar» o recordatorio); devuelve su id */
  agregarAviso: (pageId: string, texto: string, rowId?: string, tipo?: Aviso["tipo"]) => string;
  /** marca un aviso como visto (deja de contar en la campana) */
  verAviso: (pageId: string, avisoId: string) => void;
  /** borra un aviso */
  borrarAviso: (pageId: string, avisoId: string) => void;
  /** formato de una columna de número (número, moneda, porcentaje, compacto) */
  setNumberFormat: (pageId: string, propId: string, formato: FormatoNumero) => void;
  /** días de antelación del recordatorio de una columna de fecha (`null` = sin recordatorio) */
  setRecordatorio: (pageId: string, propId: string, dias: number | null) => void;
  /**
   * Fórmula de una propiedad calculada (informe #17). Se guarda el **texto** de la
   * fórmula, no su resultado: el resultado se recalcula en cada lectura.
   */
  setFormula: (pageId: string, propId: string, formula: string) => void;
  /** borra una propiedad y las celdas que le corresponden en todas las filas */
  deleteProperty: (pageId: string, propId: string) => void;
  /** guarda una plantilla de fila a partir de una fila existente (o de celdas sueltas) */
  addTemplate: (pageId: string, name: string, cells: Record<string, CellValue>) => void;
  /** borra una plantilla de fila */
  deleteTemplate: (pageId: string, templateId: string) => void;
  /** devuelve los anchos de la vista actual a los de fábrica */
  resetAnchos: (pageId: string) => void;
  /** deja todas las columnas visibles del mismo ancho, en un saque */
  igualarAnchos: (pageId: string, ancho: number) => void;
  /** completa una fila que se repite: la mueve a su próxima fecha futura */
  avanzarRepeticion: (pageId: string, rowId: string) => void;
  addSelectOption: (pageId: string, propId: string, name: string) => string;
  moveRowToGroup: (pageId: string, rowId: string, groupBy: string, optionId: string) => void;

  // ---- suscripción
  /** activa la suscripción con una clave offline; devuelve el error si no sirve */
  activateLicense: (key: string) => { ok: boolean; error?: string };
  /** cancela la suscripción: baja todo a las capacidades del plan Gratis */
  deactivatePlan: () => void;
  /** cambia el plan mientras la suscripción está activa */
  setPlanTier: (tier: PlanTier) => void;

  // ---- miembros
  /** agrega un miembro; devuelve el error si el correo es inválido o repetido */
  inviteMember: (input: { email: string; name?: string; role?: MemberRole }) => { ok: boolean; error?: string };
  setMemberRole: (id: string, role: MemberRole) => void;
  removeMember: (id: string) => void;

  // ---- lectura / voz / productividad
  setTts: (patch: Partial<TtsPrefs>) => void;
  setReading: (patch: Partial<ReadingPrefs>) => void;
  savePosition: (pageId: string, y: number) => void;
  setPomodoro: (patch: Partial<PomodoroPrefs>) => void;

  /* ---------------------------- carpetas y archivos ---------------------- */
  /** crea una carpeta (página sin cuerpo) dentro de `parentId` */
  createFolder: (parentId?: string | null, title?: string) => string;
  /** guarda un archivo en IndexedDB y sus metadatos en el workspace */
  addFile: (file: File, folderId: string | null) => Promise<AddFileResult>;
  renameFile: (id: string, name: string) => void;
  /** el archivo cambió de bytes (recorte, rotación): actualiza el tamaño guardado */
  setFileSize: (id: string, size: number) => void;
  moveFile: (id: string, folderId: string | null) => void;
  deleteFile: (id: string) => Promise<void>;

  /* --------------------------- historial de versiones --------------------- */
  /** guarda una foto de la página si cambió desde la última; devuelve si guardó */
  captureVersion: (pageId: string) => boolean;
  /** vuelve a una versión anterior, dejando antes una copia del estado actual */
  restoreVersion: (pageId: string, versionId: string) => boolean;
  deleteVersion: (pageId: string, versionId: string) => void;
  clearVersions: (pageId?: string) => void;
  /** carga el historial guardado (se llama una vez, al montar la app) */
  hydrateVersions: () => void;
  logPomodoro: (kind: "work" | "rest", seconds: number) => void;
  resetPomodoroStats: () => void;
  setBar: (patch: Partial<BarPos>) => void;
  addRule: (from: string, to: string) => void;
  removeRule: (id: string) => void;

  /** reemplaza el workspace por un respaldo validado */
  restoreBackup: (data: BackupPayload) => boolean;
  resetWorkspace: () => void;
}

export interface AddFileResult {
  ok: boolean;
  error?: string;
  file?: FileMeta;
}

/** Forma del respaldo JSON que se exporta/importa desde Configuración. */
export interface BackupPayload {
  version: number;
  exportedAt: string;
  pages?: Record<string, Page>;
  /**
   * Miembros del workspace. Viajan en el respaldo para que restaurarlo no te
   * borre el equipo. La suscripción **no** viaja a propósito: la licencia es de
   * este equipo, no del archivo.
   */
  members?: Member[];
  selectedId?: string;
  expanded?: Record<string, boolean>;
  theme?: Theme;
  tts?: TtsPrefs;
  reading?: ReadingPrefs;
  pomodoro?: PomodoroPrefs;
  pomHistory?: PomodoroDay[];
  /** metadatos de archivos adjuntos */
  files?: FileMeta[];
  /**
   * Contenido de los adjuntos en base64, sólo para los que entran en el
   * presupuesto de exportación (`FILE_EMBED_BUDGET`). El resto viaja como
   * metadato y se avisa al usuario: un PDF de 300 MB no puede ir en un JSON.
   */
  fileBlobs?: { id: string; mime: string; data: string }[];
  bar?: BarPos;
  rules?: PronRule[];
}

const now = () => Date.now();

const withPage = (state: State, id: string, fn: (p: Page) => Page): Partial<State> => {
  const page = state.pages[id];
  if (!page) return {};
  return { pages: { ...state.pages, [id]: { ...fn(page), updatedAt: now() } } };
};

/**
 * Aplica la retención del plan **vigente** al historial en memoria.
 *
 * Sin esto, un cambio de plan se quedaba en el cartel: al bajar de Business (90
 * días) a Gratis (7) la ventana del historial seguía mostrando versiones de
 * hace tres meses, contradiciendo su propio encabezado, hasta que la siguiente
 * captura las podara de rebote.
 */
function retentionFor(versions: VersionMap, plan: PlanState, retencion?: number | null): VersionMap {
  const map = pruneByDays(versions, limiteEfectivo(plan, retencion));
  saveVersions(map);
  return map;
}

/**
 * Renumera el `order` de todos los hermanos de todos los padres.
 *
 * El `order` se usaba como «cuántos hermanos hay» al crear una página y como
 * «cuántos hay, incluida la papelera» al mover, así que dos páginas terminaban
 * con el mismo número. Con `order` repetido el árbol se dibuja en el orden en
 * que el objeto resultó armado: las páginas cambian de lugar solas entre
 * recargas y el arrastre deja de ser predecible. Un solo paso de renumeración
 * después de cualquier alta, baja o movimiento lo mantiene siempre 0..n-1.
 */
function normalizarOrden(pages: Record<string, Page>): Record<string, Page> {
  const porPadre = new Map<string, Page[]>();
  for (const page of Object.values(pages)) {
    const clave = page.parentId ?? "";
    const lista = porPadre.get(clave);
    if (lista) lista.push(page);
    else porPadre.set(clave, [page]);
  }
  for (const lista of porPadre.values()) {
    lista.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
    lista.forEach((page, i) => {
      if (page.order !== i) pages[page.id] = { ...pages[page.id], order: i };
    });
  }
  return pages;
}

/**
 * Almacenamiento con escritura diferida.
 *
 * `persist` escribe el workspace completo en `localStorage` en **cada** cambio de
 * estado, y `localStorage` es síncrono. Medido con un workspace de 279 KB:
 * teclear 20 letras producía 40 escrituras (11 MB serializados, 126 ms de hilo
 * principal bloqueado). Con un workspace realista el editor se siente pegajoso y
 * en el `.exe` es peor.
 *
 * Esto agrupa las escrituras en una sola cada `delay` ms. El riesgo de perder lo
 * último que se escribió se acota vaciando la cola al cerrar, recargar o pasar
 * la pestaña a segundo plano, que son los tres momentos en que el usuario puede
 * abandonar la app.
 */
function deferredStorage(delay = 250): StateStorage & { vaciar: () => boolean } {
  let pendiente: { key: string; value: string } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Escribe la cola. Devuelve `true` si quedó todo guardado.
   *
   * Si el navegador rechaza la escritura (cuota llena, almacenamiento bloqueado)
   * el valor **vuelve a la cola** en lugar de descartarse: alcanza con liberar
   * espacio y reintentar para recuperar lo último escrito, sin volver a
   * teclearlo. Y se avisa a la interfaz (`lib/saved.ts`), porque un guardado que
   * falla en silencio es la peor forma de perder un documento.
   */
  const vaciar = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!pendiente) return true;
    const enCola = pendiente;
    pendiente = null;
    try {
      localStorage.setItem(enCola.key, enCola.value);
      avisarGuardado(true);
      return true;
    } catch {
      if (!pendiente) pendiente = enCola;
      avisarGuardado(false);
      return false;
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", vaciar);
    window.addEventListener("beforeunload", vaciar);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") vaciar();
    });
  }

  return {
    vaciar,
    getItem: (key) => {
      // una lectura siempre ve lo último: si hay cola, primero se asienta
      vaciar();
      return localStorage.getItem(key);
    },
    setItem: (key, value) => {
      pendiente = { key, value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(vaciar, delay);
    },
    removeItem: (key) => {
      pendiente = null;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      localStorage.removeItem(key);
    },
  };
}

/** 50 % a 200 %, en pasos de 5: por debajo no se lee y por encima no entra nada */
export function clampZoom(valor: number): number {
  if (!Number.isFinite(valor)) return 100;
  return Math.min(200, Math.max(50, Math.round(valor / 5) * 5));
}

/**
 * Rol con el que se puede invitar o ascender a alguien.
 *
 * `owner` queda afuera a propósito: el propietario es el que creó el workspace,
 * `removeMember` no lo deja sacar y el workspace no puede quedar sin dueño ni con
 * varios. Antes, `inviteMember({ role: "owner" })` o `setMemberRole(id, "owner")`
 * creaban propietarios de más que después no se podían quitar; la UI nunca los
 * ofrecía, pero el almacén sí los aceptaba (y un respaldo ajeno también).
 */
function rolValido(role: unknown): MemberRole | null {
  return typeof role === "string" && role !== "owner" && (MEMBER_ROLES as string[]).includes(role)
    ? (role as MemberRole)
    : null;
}

/** Rol de una invitación: si no es asignable, entra como editor. */
const rolInvitado = (role: unknown): MemberRole => rolValido(role) ?? "editor";

/**
 * Una sola instancia del almacén diferido: la necesitan `persist` para escribir
 * y la interfaz para reintentar el guardado cuando el usuario libera espacio.
 */
export const almacenDiferido = deferredStorage();

/** Reintenta escribir lo que quedó pendiente. `true` si entró. */
export const reintentarGuardado = () => almacenDiferido.vaciar();

/**
 * Configuración de la vista que se está mirando, lista para guardarse en su
 * vista con nombre (informe #32).
 *
 * Los campos planos de `Database` son la vista activa; esto los empaqueta. No
 * hace falta que ninguna acción los sincronice en cada cambio: se guardan al
 * cambiar de vista, y lo que se persiste siempre es el estado plano.
 */
function configActual(db: NonNullable<Page["database"]>): ViewConfig {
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

/**
 * Guarda de recursión de las automatizaciones (#19).
 *
 * Vive fuera del estado a propósito: es un «estoy ejecutando», no un dato que se
 * guarde ni que se dibuje. Mientras está en `true`, `correrAutos` no hace nada, así
 * que una automatización que escribe una celda no dispara otra en cadena.
 */
let enAutomatizacion = false;

/** nombre por defecto de una vista, el mismo que usa el saneado */
const NOMBRE_DE_VISTA: Record<string, string> = {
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

/** las vistas de una base, con al menos una aunque el respaldo no traiga ninguna */
function vistasDe(db: NonNullable<Page["database"]>): { id: string; name: string }[] {
  return db.vistas?.length ? db.vistas : [{ id: "vista1", name: "Tabla" }];
}

/** id de la vista activa, tolerante a bases creadas por API sin `vistas` */
function vistaActivaDe(db: NonNullable<Page["database"]>): string {
  const vistas = vistasDe(db);
  return vistas.some((v) => v.id === db.vistaActiva) ? db.vistaActiva! : vistas[0].id;
}

/* -------------------------------------------------------------------------- */
/*  Deshacer / rehacer (ola 47)                                                */
/* -------------------------------------------------------------------------- */

/**
 * Las pilas, fuera del estado y **en memoria**.
 *
 * Guardan la **referencia** al mapa de páginas anterior a cada cambio, no una
 * copia: el store no muta en el lugar, arma mapas nuevos en cada edición, así que
 * apilar una referencia cuesta nada y no puede corromperse después. El tope de 80
 * pasos evita que una sesión de horas se coma la memoria.
 */
/**
 * Un paso del historial: el mapa de páginas **y** cuál estaba abierta.
 *
 * Llevar la selección no es un lujo: al deshacer el borrado de una página, volver
 * a la página en la que estabas te deja sin ver lo que recuperaste.
 */
interface Paso {
  paginas: Record<string, Page>;
  seleccion: string;
}
let pasado: Paso[] = [];
let futuro: Paso[] = [];
/** mientras se aplica un paso, la suscripción no tiene que anotar otro */
let aplicandoPaso = false;
const TOPE_PASOS = 80;
/** dos cambios del mismo bloque dentro de esta ventana son un solo paso */
const VENTANA_PASO = 700;
let ultimoTocado = "";
let ultimaMarca = 0;
/**
 * Hasta que el workspace guardado termina de entrar, no se anota nada.
 *
 * La hidratación de `persist` cambia `pages` como cualquier edición, y sin esta
 * guarda el primer ⌘Z después de abrir la app **volvía a la semilla**: borraba el
 * workspace entero de un teclazo. Se destapó armando la suite de la ola 47.
 */
let hidratado = false;

/**
 * Contador que miran los botones de la barra superior. Es un store aparte —y no
 * un campo de `State`— para que `setState` desde la suscripción no vuelva a
 * disparar la suscripción: sería una recursión en cada tecla.
 */
export const useHistorial = create<{ pasos: number; rehacer: number }>(() => ({ pasos: 0, rehacer: 0 }));

function refrescarHistorial() {
  useHistorial.setState({ pasos: pasado.length, rehacer: futuro.length });
}

/** Aplica un paso y deja la selección en una página que exista. */
function aplicarPaso(
  set: (fn: (s: State) => Partial<State>) => void,
  get: () => State,
  paso: Paso,
) {
  aplicandoPaso = true;
  try {
    const viva = Object.values(paso.paginas).find((p) => !p.trashed);
    const elegida = paso.paginas[paso.seleccion] ? paso.seleccion : viva?.id ?? get().selectedId;
    set(() => ({ pages: paso.paginas, selectedId: elegida }));
  } finally {
    aplicandoPaso = false;
  }
}

/**
 * Anota un paso cuando el mapa de páginas cambia.
 *
 * Los cambios del **mismo** bloque seguidos (tipear, arrastrar el mouse sobre
 * texto) se agrupan en un solo paso: sin eso, un ⌘Z borraría una letra. Un cambio
 * que toca varias páginas —borrar un árbol, restaurar un respaldo— siempre es un
 * paso propio, porque agruparlo con el anterior sería mentir sobre lo que hace el
 * botón.
 */
function anotarPaso(prev: State, despues: Record<string, Page>) {
  if (!hidratado) return;
  const antes = prev.pages;
  const tocados = Object.keys(despues).filter((id) => despues[id] !== antes[id]);
  const borrados = Object.keys(antes).filter((id) => !(id in despues));
  const clave = tocados.length === 1 && borrados.length === 0 ? tocados[0] : "·varias·";
  const ahora = Date.now();
  const agrupar = clave !== "·varias·" && clave === ultimoTocado && ahora - ultimaMarca < VENTANA_PASO;
  if (!agrupar) {
    pasado.push({ paginas: antes, seleccion: prev.selectedId });
    if (pasado.length > TOPE_PASOS) pasado.shift();
  }
  // cualquier cambio nuevo tira el futuro: rehacer dejó de tener sentido
  futuro = [];
  ultimoTocado = clave;
  ultimaMarca = ahora;
  refrescarHistorial();
}

/** Vacía las pilas: lo usan las pruebas y `resetWorkspace`. */
export function olvidarHistorial() {
  pasado = [];
  futuro = [];
  ultimoTocado = "";
  refrescarHistorial();
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      pages: buildSeedPages(),
      selectedId: SEED_SELECTED,
      members: SEED_MEMBERS,
      teams: SEED_TEAMS,
      auditoria: [],
      // quien escribe por defecto: la persona dueña del workspace (informe #28)
      yoId: SEED_MEMBERS[0]?.id,
      plan: DEFAULT_PLAN,
      expanded: { ...SEED_EXPANDED },
      sidebarOpen: true,
      theme: "light",
      fullWidth: false,
      zoom: 100,

      tts: { ...DEFAULT_TTS },
      reading: { ...DEFAULT_READING, positions: {} },
      pomodoro: { ...DEFAULT_POMODORO },
      versions: {},
      files: [],
      pomHistory: [],
      bar: { ...DEFAULT_BAR },
      rules: [],

      paletteOpen: false,
      shareOpen: false,
      shortcutsOpen: false,
      settingsOpen: false,
      trashOpen: false,
      peekRowId: null,
      syncRef: null,
      comentariosOpen: false,
      misTareasOpen: false,
      grafoOpen: false,
      bandejaOpen: false,
      plantillasOpen: false,
      formulaEdit: null,
      comentarioAncla: null,
      historyOpen: false,
      mindmapOpen: false,
      outlineOpen: false,
      pasteOpen: false,
      auditoriaOpen: false,
      alcanceOpen: false,
      settingsTab: null,

      /* ----------------------------- navegación ----------------------------- */
      selectPage: (id) => {
        // Un id que ya no existe (página borrada, `selectedId` de un respaldo
        // ajeno) dejaba `selectedId` apuntando al vacío: el área de la página en
        // blanco y cualquier render posterior leyendo propiedades de `undefined`.
        if (!get().pages[id]) return;
        set({ selectedId: id, peekRowId: null, comentariosOpen: false, comentarioAncla: null });
      },
      revelarPagina: (id) =>
        set((s) => {
          if (!s.pages[id]) return {};
          const expanded = { ...s.expanded };
          let actual = s.pages[id];
          let guardia = 0;
          // subir hasta la raíz desplegando: si no, la página se selecciona pero
          // el árbol no la muestra y parece que no se abrió nada
          while (actual?.parentId && guardia++ < 64) {
            expanded[actual.parentId] = true;
            actual = s.pages[actual.parentId];
          }
          return { expanded, selectedId: id, peekRowId: null };
        }),
      toggleExpanded: (id) =>
        set((s) => ({ expanded: { ...s.expanded, [id]: !s.expanded[id] } })),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setTheme: (theme) => set({ theme }),
      toggleFullWidth: () => set((s) => ({ fullWidth: !s.fullWidth })),
      setZoom: (valor) => set(() => ({ zoom: clampZoom(valor) })),
      setUI: (patch) => {
        /**
         * Un `null` colado dejaba el estado del store en `null` y con él caía
         * toda la app (error de React sin mensaje útil). Ningún overlay necesita
         * "cerrar todo" con null: se ignora cualquier cosa que no sea objeto.
         */
        if (!patch || typeof patch !== "object") return;
        set(patch as Partial<State>);
      },

      /* ------------------------------ páginas ------------------------------- */
      createPage: (parentId = null, patch = {}) => {
        const s = get();
        const siblings = Object.values(s.pages).filter((p) => p.parentId === parentId && !p.trashed);
        const id = uid("pg");
        const first = emptyBlock();
        const page: Page = {
          id,
          title: "",
          icon: null,
          cover: null,
          parentId,
          order: siblings.length,
          space: parentId ? s.pages[parentId]?.space ?? "private" : "private",
          blocks: [first],
          database: null,
          favorite: false,
          trashed: false,
          createdAt: now(),
          updatedAt: now(),
          ...patch,
        };
        // una base creada por API (pruebas, importaciones) puede venir sin
        // vistas con nombre: se le crea la suya para que la barra de vistas y
        // el guardado por vista tengan siempre a qué agarrarse
        if (page.database && !page.database.vistas?.length) {
          const idVista = uid("vista");
          page.database = {
            ...page.database,
            vistas: [{ id: idVista, name: NOMBRE_DE_VISTA[page.database.view] ?? "Tabla" }],
            vistaActiva: idVista,
          };
        }
        // el patch puede traer basura (respaldo ajeno, llamada equivocada)
        if (typeof page.title !== "string") page.title = "";
        if (typeof page.icon !== "string" && page.icon !== null) page.icon = null;
        if (page.isFolder !== undefined && typeof page.isFolder !== "boolean") delete page.isFolder;
        set({
          pages: normalizarOrden({ ...s.pages, [id]: page }),
          selectedId: id,
          expanded: parentId ? { ...s.expanded, [parentId]: true } : s.expanded,
        });
        get().registrar("pagina_creada", page.title ? `«${page.title}»` : "Página sin título", id);
        requestBlockFocus(first.id, "end");
        return id;
      },

      toggleLock: (id) =>
        set((s) => {
          const page = s.pages[id];
          if (!page) return {};
          return withPage(s, id, (p) => ({ ...p, locked: !p.locked }));
        }),

      updatePage: (id, patch) =>
        set((s) =>
          withPage(s, id, (p) => {
            const next = { ...p, ...patch } as Page;
            // un título que no sea texto (basura, respaldo ajeno) rompía la
            // lectura en voz alta y las exportaciones, que hacen `title.trim()`
            if (typeof next.title !== "string") next.title = p.title ?? "";
            if (typeof next.icon !== "string" && next.icon !== null) next.icon = p.icon ?? null;
            if (next.isFolder !== undefined && typeof next.isFolder !== "boolean") {
              next.isFolder = p.isFolder;
            }
            return next;
          }),
        ),

      trashPage: (id) => {
        const titulo = get().pages[id]?.title;
        set((s) => {
          const ids = [id, ...descendantsOf(s.pages, id)];
          const pages = { ...s.pages };
          for (const pid of ids) if (pages[pid]) pages[pid] = { ...pages[pid], trashed: true, updatedAt: now() };
          normalizarOrden(pages);
          // si la página seleccionada se fue a la papelera, navegamos al inicio
          const selectedId = ids.includes(s.selectedId)
            ? Object.values(pages).find((p) => !p.trashed && p.parentId === null)?.id ?? s.selectedId
            : s.selectedId;
          return { pages, selectedId };
        });
        if (titulo !== undefined) get().registrar("pagina_borrada", `«${titulo || "Sin título"}» a la papelera`, id);
      },

      restorePage: (id) =>
        set((s) => {
          const pages = { ...s.pages };
          const ids = new Set([id, ...descendantsOf(s.pages, id)]);

          /**
           * Subir por la cadena de padres.
           *
           * La papelera lista cada página por separado, así que se puede
           * restaurar una subpágina cuyo padre sigue eliminado: quedaría
           * restaurada pero invisible en la barra. Se reviven los ancestros y se
           * despliegan para que la página aparezca donde corresponde.
           */
          const expanded = { ...s.expanded };
          let parentId = pages[id]?.parentId ?? null;
          const visto = new Set<string>();
          while (parentId && pages[parentId] && !visto.has(parentId)) {
            visto.add(parentId);
            ids.add(parentId);
            expanded[parentId] = true;
            parentId = pages[parentId].parentId;
          }

          for (const pid of ids) if (pages[pid]) pages[pid] = { ...pages[pid], trashed: false, updatedAt: now() };
          return { pages: normalizarOrden(pages), expanded };
        }),

      deletePermanently: (id) =>
        set((s) => {
          const ids = [id, ...descendantsOf(s.pages, id)];
          const pages = { ...s.pages };
          for (const pid of ids) delete pages[pid];
          const selectedId = ids.includes(s.selectedId)
            ? Object.values(pages).find((p) => !p.trashed && p.parentId === null)?.id ??
              Object.values(pages).find((p) => !p.trashed)?.id ??
              Object.keys(pages)[0]
            : s.selectedId;
          /**
           * Lo mismo que hace `emptyTrash`, pero para una sola página.
           *
           * Borrar de a una desde la papelera dejaba atrás su historial (que
           * seguía ocupando presupuesto para siempre), sus posiciones de lectura
           * y de despliegue, y los adjuntos de una carpeta que ya no existe. Con
           * «Vaciar papelera» sí se limpiaba todo: dos caminos, dos
           * comportamientos.
           */
          const versions = { ...s.versions };
          let versionesCambiaron = false;
          for (const pid of ids) if (versions[pid]) { delete versions[pid]; versionesCambiaron = true; }
          if (versionesCambiaron) saveVersions(versions);

          const expanded = { ...s.expanded };
          for (const pid of ids) delete expanded[pid];

          const positions = { ...s.reading.positions };
          for (const pid of ids) delete positions[pid];

          const huerfanos = s.files.filter((f) => f.folderId && ids.includes(f.folderId));
          for (const f of huerfanos) void removeBlob(f.id);
          const files = huerfanos.length ? s.files.filter((f) => !ids.includes(f.folderId ?? "")) : s.files;

          return {
            pages: normalizarOrden(pages),
            selectedId,
            versions,
            expanded,
            reading: { ...s.reading, positions },
            files,
          };
        }),

      deshacer: () => {
        const antes = pasado.pop();
        if (!antes) {
          refrescarHistorial();
          return false;
        }
        const s = get();
        futuro.push({ paginas: s.pages, seleccion: s.selectedId });
        aplicarPaso(set, get, antes);
        refrescarHistorial();
        return true;
      },

      rehacer: () => {
        const despues = futuro.pop();
        if (!despues) {
          refrescarHistorial();
          return false;
        }
        const s = get();
        pasado.push({ paginas: s.pages, seleccion: s.selectedId });
        aplicarPaso(set, get, despues);
        refrescarHistorial();
        return true;
      },

      emptyTrash: () =>
        set((s) => {
          const pages = { ...s.pages };
          const borradas: string[] = [];
          for (const [pid, p] of Object.entries(pages)) {
            if (!p.trashed) continue;
            delete pages[pid];
            borradas.push(pid);
          }
          if (!borradas.length) return { pages };

          // el historial de una página que ya no existe no se puede alcanzar:
          // ocupaba presupuesto del historial sin que nadie pudiera verlo
          const versions = { ...s.versions };
          for (const pid of borradas) delete versions[pid];
          saveVersions(versions);

          // los punteros a páginas muertas también se van: sin esto quedaban
          // claves en `expanded` y en las posiciones de lectura que crecían con
          // cada página borrada y se guardaban para siempre
          const expanded = { ...s.expanded };
          for (const pid of borradas) delete expanded[pid];

          const positions = { ...s.reading.positions };
          for (const pid of borradas) delete positions[pid];

          // los archivos de una carpeta borrada no quedan colgando: se sueltan
          // sus metadatos y, detrás, sus bytes de IndexedDB
          const huerfanos = s.files.filter((f) => f.folderId && borradas.includes(f.folderId));
          for (const f of huerfanos) void removeBlob(f.id);
          const files = huerfanos.length
            ? s.files.filter((f) => !borradas.includes(f.folderId ?? ""))
            : s.files;

          return { pages, versions, expanded, files, reading: { ...s.reading, positions } };
        }),

      duplicatePage: (id) => {
        const s = get();
        const src = s.pages[id];
        if (!src) return id;
        const newId = uid("pg");
        const copy: Page = {
          ...structuredClone(src),
          id: newId,
          title: src.title ? `${src.title} (copia)` : "",
          order:
            Math.max(
              -1,
              ...Object.values(s.pages)
                .filter((p) => p.parentId === src.parentId)
                .map((p) => p.order),
            ) + 1,
          favorite: false,
          trashed: false,
          createdAt: now(),
          updatedAt: now(),
        };
        // re-identificamos bloques y filas para no compartir ids con el original
        copy.blocks = copy.blocks.map((blk) => ({ ...blk, id: uid("blk") }));
        if (copy.database) {
          copy.database.rows = copy.database.rows.map((r) => ({ ...r, id: uid("row") }));
        }
        set({ pages: { ...s.pages, [newId]: copy }, selectedId: newId });
        return newId;
      },

      toggleFavorite: (id) => set((s) => withPage(s, id, (p) => ({ ...p, favorite: !p.favorite }))),

      /**
       * Comentarios (informe #44).
       *
       * El autor es quien escribe: en una app local de un solo usuario, *Vos*
       * (`AUTOR_LOCAL`). No se elige en el formulario porque un comentario siempre
       * lo escribe alguien, y firmarlo con otro nombre sería mentir.
       */
      addComentario: (pageId, texto, ancla) => {
        // las acciones del store no lanzan nunca: la suite de seguridad les pasa
        // `null`, `0` y objetos para comprobar que la app sigue en pie
        const limpio = typeof texto === "string" ? texto.trim().slice(0, 2000) : "";
        if (!limpio) return "";
        const id = uid("cmt");
        set((s) =>
          withPage(s, pageId, (p) => ({
            ...p,
            updatedAt: now(),
            comentarios: [
              ...(p.comentarios ?? []),
              {
                id,
                texto: limpio,
                autorId: AUTOR_LOCAL,
                fecha: now(),
                respuestas: [],
                ...(ancla?.blockId ? { blockId: ancla.blockId } : {}),
                ...(ancla?.fragmento ? { fragmento: ancla.fragmento.slice(0, 200) } : {}),
              },
            ],
          })),
        );
        return id;
      },

      responderComentario: (pageId, comentarioId, texto) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const limpio = typeof texto === "string" ? texto.trim().slice(0, 2000) : "";
            if (!limpio || !p.comentarios) return p;
            return {
              ...p,
              updatedAt: now(),
              comentarios: p.comentarios.map((c) =>
                c.id !== comentarioId || c.respuestas.length >= 50
                  ? c
                  : {
                      ...c,
                      respuestas: [
                        ...c.respuestas,
                        { id: uid("rep"), autorId: AUTOR_LOCAL, texto: limpio, fecha: now() },
                      ],
                    },
              ),
            };
          }),
        ),

      resolverComentario: (pageId, comentarioId) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.comentarios
              ? {
                  ...p,
                  comentarios: p.comentarios.map((c) =>
                    c.id === comentarioId ? { ...c, resuelto: !c.resuelto } : c,
                  ),
                }
              : p,
          ),
        ),

      borrarComentario: (pageId, comentarioId) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.comentarios
              ? { ...p, updatedAt: now(), comentarios: p.comentarios.filter((c) => c.id !== comentarioId) }
              : p,
          ),
        ),

      verificarPagina: (id, personaId, dias = null) =>
        set((s) =>
          withPage(s, id, (p) => {
            if (!personaId) {
              const { verificado: _quitado, ...resto } = p;
              return resto as Page;
            }
            const hoy = new Date();
            const dos = (n: number) => String(n).padStart(2, "0");
            const iso = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
            const verificado: NonNullable<Page["verificado"]> = {
              personaId: personaId.slice(0, 60),
              fecha: iso(hoy),
            };
            if (typeof dias === "number" && dias > 0) {
              const vence = new Date(hoy);
              vence.setDate(vence.getDate() + Math.min(3650, Math.round(dias)));
              verificado.vence = iso(vence);
            }
            return { ...p, verificado };
          }),
        ),

      setPageFont: (id, font) =>
        set((s) =>
          withPage(s, id, (p) => {
            const limpio = font === "serif" || font === "mono" ? font : "default";
            // «default» no se guarda: la página queda como cualquier otra
            return { ...p, font: limpio === "default" ? undefined : limpio };
          }),
        ),

      movePage: (id, newParentId) =>
        set((s) => {
          if (id === newParentId) return {};
          // no podés mover una página dentro de su propio descendiente
          if (newParentId && descendantsOf(s.pages, id).includes(newParentId)) return {};
          const page = s.pages[id];
          if (!page) return {};

          /**
           * Se **renumera** el destino en vez de calcular el `order` como «cuántos
           * hermanos hay». Con el conteo, mover cuatro páginas al mismo lugar les
           * dejaba a todas el mismo `order` (medido: cuatro hermanos en la raíz
           * con `order: 7`): el orden visible pasaba a depender del orden interno
           * del objeto y las páginas «saltaban» solas entre recargas.
           */
          const hermanos = Object.values(s.pages)
            .filter((x) => x.parentId === newParentId && x.id !== id && !x.trashed)
            .sort((a, b) => a.order - b.order)
            .map((x) => x.id);
          const pages = { ...s.pages };
          [...hermanos, id].forEach((pid, i) => {
            const actual = pages[pid];
            if (!actual) return;
            pages[pid] = pid === id ? { ...actual, parentId: newParentId, order: i, updatedAt: now() } : { ...actual, order: i };
          });
          return { pages: normalizarOrden(pages) };
        }),

      movePageTo: (id, parentId, index, space) =>
        set((s) => {
          if (id === parentId) return {};
          const page = s.pages[id];
          if (!page) return {};
          // mover una página dentro de su propio subárbol la deja inalcanzable
          if (parentId && (parentId === id || descendantsOf(s.pages, id).includes(parentId))) return {};

          const hermanos = Object.values(s.pages)
            .filter((p) => p.parentId === parentId && p.id !== id && !p.trashed)
            .sort((a, b) => a.order - b.order)
            .map((p) => p.id);
          const corte = Math.max(0, Math.min(Number.isFinite(index) ? index : hermanos.length, hermanos.length));
          const orden = [...hermanos.slice(0, corte), id, ...hermanos.slice(corte)];

          const espacio = parentId ? s.pages[parentId]?.space ?? page.space : space ?? page.space;
          const pages = { ...s.pages };
          orden.forEach((pid, i) => {
            const actual = pages[pid];
            if (!actual) return;
            pages[pid] =
              pid === id
                ? { ...actual, parentId, order: i, space: espacio, updatedAt: Date.now() }
                : { ...actual, order: i };
          });
          /**
           * Y se renumera todo el árbol: acá sólo se renumeraban los hermanos
           * **vivos**, así que una página en la papelera conservaba su `order`
           * viejo y quedaba empatada con uno de los nuevos. Al arrastrar en la
           * barra el árbol se dibujaba distinto después de cada recarga.
           */
          // las páginas hijas acompañan a la que se mueve (su parentId no cambia)
          return { pages: normalizarOrden(pages) };
        }),

      /* ------------------------------ bloques ------------------------------- */
      setBlocks: (pageId, blocks) => set((s) => withPage(s, pageId, (p) => ({ ...p, blocks }))),

      patchBlock: (pageId, blockId, patch) =>
        set((s) =>
          withPage(s, pageId, (p) => ({
            ...p,
            blocks: p.blocks.map((blk) => (blk.id === blockId ? { ...blk, ...patch } : blk)),
          })),
        ),

      insertBlock: (pageId, afterBlockId, block) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const idx = afterBlockId ? p.blocks.findIndex((x) => x.id === afterBlockId) : p.blocks.length - 1;
            const at = idx < 0 ? p.blocks.length : idx + 1;
            const blocks = [...p.blocks];
            blocks.splice(at, 0, block);
            return { ...p, blocks };
          }),
        ),

      insertBlocks: (pageId, afterBlockId, incoming, replaceId = null) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            if (!incoming.length) return p;
            const blocks = [...p.blocks];

            // reemplazo en el lugar: pegar sobre un bloque vacío no deja un hueco
            if (replaceId) {
              const at = blocks.findIndex((x) => x.id === replaceId);
              if (at >= 0) {
                blocks.splice(at, 1, ...incoming);
                return { ...p, blocks };
              }
            }

            const idx = afterBlockId ? blocks.findIndex((x) => x.id === afterBlockId) : blocks.length - 1;
            const at = idx < 0 ? blocks.length : idx + 1;
            blocks.splice(at, 0, ...incoming);
            return { ...p, blocks };
          }),
        ),

      setBlockTable: (pageId, blockId, table) =>
        set((s) =>
          withPage(s, pageId, (p) => ({
            ...p,
            /**
             * Se guarda **normalizada**: una tabla con una fila de menos, con anchos
             * fuera de rango o con combinaciones que se pisan no puede quedar escrita
             * en el documento. Si se guarda cruda, el estado en memoria y el que se
             * lee al recargar no coinciden, y eso se paga con «andaba hasta que
             * recargué».
             */
            blocks: p.blocks.map((b) =>
              b.id === blockId ? { ...b, type: "table", table: normalizeTable(table) } : b,
            ),
          })),
        ),

      /* ---------------------------- suscripción ---------------------------- */
      activateLicense: (key) => {
        // un `null` llegaba hasta `normalizeLicenseKey` y reventaba con
        // "Cannot read properties of null (reading 'toUpperCase')"
        if (typeof key !== "string") {
          return { ok: false, error: "Pegá la clave de licencia completa." };
        }
        if (!isValidLicenseKey(key)) {
          return { ok: false, error: "La clave no es válida. Revisá que esté completa." };
        }
        const plan: PlanState = {
          tier: "business",
          active: true,
          since: new Date().toISOString(),
          license: normalizeLicenseKey(key),
        };
        set((s) => ({ plan, versions: retentionFor(s.versions, plan) }));
        return { ok: true };
      },

      deactivatePlan: () =>
        set((s) => {
          const plan: PlanState = { ...s.plan, active: false, license: null };
          return { plan, versions: retentionFor(s.versions, plan) };
        }),

      setPlanTier: (tier) =>
        set((s) => {
          if (!isPlanTier(tier)) return {};
          const plan: PlanState = { ...s.plan, tier };
          return { plan, versions: retentionFor(s.versions, plan) };
        }),

      /* ------------------------------ miembros ------------------------------ */
      inviteMember: (input) => {
        const { email, name, role = "editor" } = input ?? {};
        if (typeof email !== "string") {
          return { ok: false, error: "Escribí un correo para invitar." };
        }
        const clean = email.trim().toLowerCase();

        // Validación deliberadamente laxa: el workspace es local, no envía correos.
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
          return { ok: false, error: "Ese correo no parece válido." };
        }

        const current = get().members;
        /**
         * Administración local (informe #50): invitar es cosa de propietario o
         * administrador. El rol se resuelve contra el miembro activo, que es lo
         * único que hay sin servidor.
         */
        if (!puedeAdministrar(current, get().yoId)) {
          return { ok: false, error: motivoSinPermiso(current, get().yoId) };
        }
        if (current.some((m) => m.email.toLowerCase() === clean)) {
          return { ok: false, error: "Ese correo ya está en el workspace." };
        }

        // Con la suscripción activa `seatLimit` es null → no hay techo.
        const limit = seatLimit(get().plan);
        if (limit !== null && current.length >= limit) {
          return {
            ok: false,
            error: `El plan actual permite ${limit} miembros. Activá la suscripción para invitar sin límite.`,
          };
        }

        const display = (name ?? "").trim() || clean.split("@")[0].replace(/[._-]+/g, " ");
        const colors: Member["color"][] = ["blue", "green", "purple", "orange", "pink", "yellow", "red", "brown"];
        const member: Member = {
          id: uid("mem"),
          name: display.replace(/\b\w/g, (c) => c.toUpperCase()),
          email: clean,
          initials: initialsOf(display),
          color: colors[current.length % colors.length],
          role: rolInvitado(role),
          joinedAt: new Date().toISOString(),
          pending: true,
        };

        set({ members: [...current, member] });
        get().registrar("miembro_invitado", `${member.name} (${member.email}) · ${MEMBER_ROLE_LABEL[member.role]}`);
        return { ok: true };
      },

      setMemberRole: (id, role) => {
        // el propietario es uno solo y no se asigna desde acá: si no, se podían
        // crear varios y después ninguno se podía sacar. Un rol que no se puede
        // asignar se ignora —no se degrada a la persona a otra cosa—
        const siguiente = rolValido(role);
        if (!siguiente) return;
        if (!puedeAdministrar(get().members, get().yoId)) return;
        const target = get().members.find((m) => m.id === id);
        set((s) => ({
          members: s.members.map((m) => (m.id === id && m.role !== "owner" ? { ...m, role: siguiente } : m)),
        }));
        if (target) get().registrar("rol_cambiado", `${target.name} → ${MEMBER_ROLE_LABEL[siguiente]}`);
      },

      removeMember: (id) => {
        const antes = get().members;
        if (!puedeAdministrar(antes, get().yoId)) return;
        const target = antes.find((m) => m.id === id);
        // el propietario no se puede sacar: quedaría un workspace sin dueño
        if (!target || target.role === "owner") return;
        set((s) => ({ members: s.members.filter((m) => m.id !== id) }));
        get().registrar("miembro_quitado", `${target.name} (${target.email})`);
      },

      removeBlock: (pageId, blockId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const blocks = p.blocks.filter((x) => x.id !== blockId);
            return { ...p, blocks: blocks.length ? blocks : [emptyBlock()] };
          }),
        ),

      moveBlock: (pageId, from, to) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            if (from === to || from < 0 || to < 0 || from >= p.blocks.length) return p;
            const blocks = [...p.blocks];
            const [moved] = blocks.splice(from, 1);
            blocks.splice(to > from ? to - 1 : to, 0, moved);
            return { ...p, blocks };
          }),
        ),

      indentBlock: (pageId, blockId, delta) =>
        set((s) =>
          withPage(s, pageId, (p) => ({
            ...p,
            blocks: p.blocks.map((blk) =>
              blk.id === blockId
                ? { ...blk, indent: Math.max(0, Math.min(4, (blk.indent ?? 0) + delta)) }
                : blk,
            ),
          })),
        ),

      ponerAlCostado: (pageId, blockId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const i = p.blocks.findIndex((b) => b.id === blockId);
            if (i < 1) return p;
            const previo = p.blocks[i - 1];
            /**
             * Cuatro es el tope. Con más, cada columna queda de menos de un cuarto
             * de ancho y el texto se vuelve una tira vertical: ahí ya no es una
             * página con columnas, es una tabla mal hecha.
             */
            if (previo.grupo) {
              let desde = i - 1;
              while (desde > 0 && p.blocks[desde - 1].grupo === previo.grupo) desde -= 1;
              let hasta = i - 1;
              while (hasta + 1 < p.blocks.length && p.blocks[hasta + 1].grupo === previo.grupo) hasta += 1;
              if (hasta - desde + 1 >= 4) return p;
            }
            const grupo = previo.grupo ?? uid("col");
            const blocks = [...p.blocks];
            blocks[i - 1] = { ...previo, grupo, indent: 0 };
            blocks[i] = { ...blocks[i], grupo, indent: 0 };
            return { ...p, blocks, updatedAt: Date.now() };
          }),
        ),

      sacarDelCostado: (pageId, blockId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const i = p.blocks.findIndex((b) => b.id === blockId);
            if (i < 0 || !p.blocks[i].grupo) return p;
            const grupo = p.blocks[i].grupo;
            const sinGrupo = p.blocks.map((b) => (b.id === blockId ? { ...b, grupo: undefined } : b));
            /**
             * Si la fila queda con un solo bloque, ese bloque deja de ser fila: una
             * columna sola no es una columna, es un bloque con un ancho raro.
             */
            const quedan = sinGrupo.filter((b) => b.grupo === grupo).length;
            const blocks =
              quedan < 2 ? sinGrupo.map((b) => (b.grupo === grupo ? { ...b, grupo: undefined } : b)) : sinGrupo;
            return { ...p, blocks, updatedAt: Date.now() };
          }),
        ),

      /* --------------------------- base de datos ---------------------------- */
      patchDatabase: (pageId, patch) =>
        set((s) =>
          withPage(s, pageId, (p) => (p.database ? { ...p, database: { ...p.database, ...patch } } : p)),
        ),

      setView: (pageId, view) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db || db.view === view) return p;
            // cambiar de pestaña cambia **cómo** se mira la vista activa, no la
            // configuración: el filtro y el orden siguen siendo los de la vista
            const activa = vistaActivaDe(db);
            return {
              ...p,
              database: {
                ...db,
                view,
                vistas: vistasDe(db),
                vistaActiva: activa,
                viewConfig: {
                  ...(db.viewConfig ?? {}),
                  [activa]: { ...configActual({ ...db, view }), view },
                },
              },
            };
          }),
        ),

      addVista: (pageId, name, duplicarDe) => {
        const id = uid("vista");
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const vistas = vistasDe(db);
            if (vistas.length >= 40) return p;
            const activa = vistaActivaDe(db);
            const origen = duplicarDe && duplicarDe !== "nueva" ? duplicarDe : null;
            const config = origen
              ? (db.viewConfig ?? {})[origen] ?? configActual(db)
              : // una vista nueva arranca limpia: mismo tipo, sin filtro ni orden
                {
                  ...configActual(db),
                  filter: null,
                  sorts: [],
                  groupBy: db.groupBy,
                  colapsadas: [],
                };
            const nombre =
              (name ?? "").trim().slice(0, 60) ||
              (origen ? `Copia de ${vistas.find((v) => v.id === origen)?.name ?? "vista"}` : `Vista ${vistas.length + 1}`);
            const guardadas: NonNullable<Database["viewConfig"]> = {
              ...(db.viewConfig ?? {}),
              [activa]: configActual(db),
              [id]: { ...config, view: config.view ?? db.view },
            };
            // la vista nueva se abre ya
            const destino = guardadas[id]!;
            return {
              ...p,
              database: {
                ...db,
                vistas: [...vistas, { id, name: nombre }],
                vistaActiva: id,
                view: destino.view ?? db.view,
                filter: destino.filter ?? null,
                sorts: destino.sorts ?? [],
                groupBy: destino.groupBy || db.groupBy,
                ocultas: destino.ocultas ?? [],
                anchos: destino.anchos ?? {},
                colapsadas: destino.colapsadas ?? [],
                calculos: destino.calculos ?? {},
                viewConfig: guardadas,
              },
            };
          }),
        );
        return id;
      },

      renombrarVista: (pageId, vistaId, name) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const limpio = (name ?? "").trim().slice(0, 60);
            if (!limpio) return p;
            return {
              ...p,
              database: {
                ...db,
                vistas: vistasDe(db).map((v) => (v.id === vistaId ? { ...v, name: limpio } : v)),
              },
            };
          }),
        ),

      borrarVista: (pageId, vistaId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const vistas = vistasDe(db);
            // la última vista no se borra: una base sin vista no se puede mirar
            if (vistas.length <= 1) return p;
            const quedan = vistas.filter((v) => v.id !== vistaId);
            if (quedan.length === vistas.length) return p;
            const guardadas = { ...(db.viewConfig ?? {}) };
            delete guardadas[vistaId];
            const activa = vistaActivaDe(db);
            if (vistaId !== activa) {
              return { ...p, database: { ...db, vistas: quedan, viewConfig: guardadas } };
            }
            // se borró la que estaba abierta: se abre la primera que quede
            const destino = quedan[0];
            const config = guardadas[destino.id] ?? configActual(db);
            return {
              ...p,
              database: {
                ...db,
                vistas: quedan,
                vistaActiva: destino.id,
                viewConfig: guardadas,
                view: config.view ?? db.view,
                filter: config.filter ?? null,
                sorts: config.sorts ?? [],
                groupBy: config.groupBy || db.groupBy,
                ocultas: config.ocultas ?? [],
                anchos: config.anchos ?? {},
                colapsadas: config.colapsadas ?? [],
                calculos: config.calculos ?? {},
              },
            };
          }),
        ),

      setVistaActiva: (pageId, vistaId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const vistas = vistasDe(db);
            const destino = vistas.find((v) => v.id === vistaId);
            if (!destino) return p;
            const activa = vistaActivaDe(db);
            if (activa === vistaId) return p;
            const config = (db.viewConfig ?? {})[vistaId] ?? configActual(db);
            return {
              ...p,
              database: {
                ...db,
                vistas,
                vistaActiva: vistaId,
                viewConfig: { ...(db.viewConfig ?? {}), [activa]: configActual(db) },
                view: config.view ?? db.view,
                filter: config.filter ?? null,
                sorts: config.sorts ?? [],
                groupBy: config.groupBy || db.groupBy,
                ocultas: config.ocultas ?? [],
                anchos: config.anchos ?? {},
                colapsadas: config.colapsadas ?? [],
                calculos: config.calculos ?? {},
              },
            };
          }),
        ),

      addAuto: (pageId, nombre) => {
        const id = uid("auto");
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db || (db.auto?.length ?? 0) >= 20) return p;
            const props = db.properties;
            const paraEstado = props.find((x) => x.type === "status" || x.type === "select");
            const auto: Automatizacion = {
              id,
              nombre: (nombre ?? "").trim().slice(0, 60) || `Automatización ${(db.auto?.length ?? 0) + 1}`,
              activa: true,
              disparador: { tipo: "fila_creada" },
              accion: paraEstado
                ? { tipo: "poner_opcion", propId: paraEstado.id, valor: paraEstado.options?.[0]?.id ?? "" }
                : { tipo: "crear_fila" },
            };
            return { ...p, database: { ...db, auto: [...(db.auto ?? []), auto] } };
          }),
        );
        return id;
      },

      patchAuto: (pageId, autoId, patch) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db?.auto) return p;
            return {
              ...p,
              database: {
                ...db,
                auto: db.auto.map((a) => (a.id === autoId ? { ...a, ...patch, id: a.id } : a)),
              },
            };
          }),
        ),

      borrarAuto: (pageId, autoId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db?.auto) return p;
            return { ...p, database: { ...db, auto: db.auto.filter((a) => a.id !== autoId) } };
          }),
        ),

      correrAutos: (pageId, evento) => {
        // guarda contra recursión: lo que escribe una automatización no dispara otra
        if (enAutomatizacion) return;
        const st = get();
        const db = st.pages[pageId]?.database;
        if (!db?.auto?.length) return;
        const fila = db.rows.find((r) => r.id === evento.rowId);
        if (!fila) return;
        const listas = db.auto.filter((a) => dispara(a, evento));
        if (!listas.length) return;
        enAutomatizacion = true;
        try {
          const registros: { id: string; texto: string; hora: string }[] = [];
          for (const auto of listas) {
            if (auto.accion.tipo === "crear_fila") {
              const nuevo = get().addRow(pageId, {});
              registros.push({
                id: uid("log"),
                texto: `«${auto.nombre}» creó una fila en «${st.pages[pageId].title || "la base"}»`,
                hora: new Date().toISOString(),
              });
              void nuevo;
              continue;
            }
            const cambio = valorDeAccion(auto, fila, db);
            if (!cambio) continue;
            get().updateCell(pageId, evento.rowId, cambio.propId, cambio.valor);
            const prop = db.properties.find((x) => x.id === cambio.propId);
            const etiqueta =
              prop?.options?.find((o) => o.id === cambio.valor)?.name ?? String(cambio.valor ?? "");
            registros.push({
              id: uid("log"),
              texto: `«${auto.nombre}» puso «${etiqueta}» en «${prop?.name ?? "—"}»`,
              hora: new Date().toISOString(),
            });
          }
          if (!registros.length) return;
          set((s) =>
            withPage(s, pageId, (p) => {
              const d = p.database;
              if (!d) return p;
              return { ...p, database: { ...d, autoLog: [...registros, ...(d.autoLog ?? [])].slice(0, 30) } };
            }),
          );
        } finally {
          enAutomatizacion = false;
        }
      },

      correrAutosDeFecha: () => {
        if (enAutomatizacion) return;
        const st = get();
        const hoy = new Date().toISOString().slice(0, 10);
        for (const pagina of Object.values(st.pages)) {
          const db = pagina.database;
          if (!db?.auto?.length || pagina.trashed) continue;
          const deFecha = db.auto.filter((a) => a.activa && a.disparador.tipo === "fecha_llega");
          if (!deFecha.length) continue;
          const corridas = new Set(db.autoCorridas ?? []);
          for (const auto of deFecha) {
            const prop = db.properties.find((x) => x.id === auto.disparador.propId);
            if (!prop) continue;
            for (const fila of db.rows) {
              if (fechaDeFila(prop, fila) !== hoy) continue;
              const clave = claveDeFecha(auto, fila.id, hoy);
              if (corridas.has(clave)) continue;
              corridas.add(clave);
              set((s) =>
                withPage(s, pagina.id, (p) => {
                  const d = p.database;
                  if (!d) return p;
                  return { ...p, database: { ...d, autoCorridas: [...(d.autoCorridas ?? []), clave].slice(-300) } };
                }),
              );
              // la fecha ya se marcó como corrida: si la acción falla, no se repite
              get().correrAutos(pagina.id, { tipo: "fecha_llega", rowId: fila.id, propId: prop.id });
            }
          }
        }
      },

      togglePropiedad: (pageId, propId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const ocultas = db.ocultas ?? [];
            // el título no se puede ocultar: una tabla sin título no se entiende
            const prop = db.properties.find((x) => x.id === propId);
            if (!prop || prop.type === "title") return p;
            const siguiente = ocultas.includes(propId)
              ? ocultas.filter((id) => id !== propId)
              : [...ocultas, propId];
            return { ...p, database: { ...db, ocultas: siguiente } };
          }),
        ),

      toggleColumnaBoard: (pageId, optionId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db || typeof optionId !== "string" || !optionId) return p;
            const colapsadas = db.colapsadas ?? [];
            const siguiente = colapsadas.includes(optionId)
              ? colapsadas.filter((id) => id !== optionId)
              : [...colapsadas, optionId];
            return { ...p, database: { ...db, colapsadas: siguiente } };
          }),
        ),

      setCalculoColumna: (pageId, propId, calculo) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            // la propiedad tiene que existir: un id inventado no crea una columna
            if (!db.properties.some((x) => x.id === propId)) return p;
            const calculos = { ...(db.calculos ?? {}) };
            if (calculo) calculos[propId] = calculo;
            else delete calculos[propId];
            return { ...p, database: { ...db, calculos } };
          }),
        ),

      setFiltro: (pageId, cond) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            if (!db.properties.some((x) => x.id === cond.propertyId)) return p;
            const actuales = db.filtros ?? [];
            if (actuales.length >= 10) return p; // mismo tope que el saneamiento
            // si ya hay una condición igual, se reemplaza: cambiar el valor de un
            // filtro no debería dejar dos condiciones contradictorias
            const igual = actuales.findIndex(
              (f) => f.propertyId === cond.propertyId && f.op === cond.op,
            );
            const siguiente =
              igual >= 0
                ? actuales.map((f, i) => (i === igual ? cond : f))
                : [...actuales, cond];
            return { ...p, database: { ...db, filtros: siguiente } };
          }),
        ),

      quitarFiltro: (pageId, indice) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const actuales = db.filtros ?? [];
            if (indice < 0 || indice >= actuales.length) return p;
            return { ...p, database: { ...db, filtros: actuales.filter((_, i) => i !== indice) } };
          }),
        ),

      limpiarFiltros: (pageId) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.database ? { ...p, database: { ...p.database, filtros: [] } } : p,
          ),
        ),

      setCombinador: (pageId, combinador) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.database
              ? {
                  ...p,
                  database: { ...p.database, combinador: combinador === "o" ? "o" : "y" },
                }
              : p,
          ),
        ),

      addProperty: (pageId, name, type) => {
        const id = uid("prop");
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const tipo: PropType = (PROP_TYPES as string[]).includes(type) ? type : "text";
            // una base tiene un solo título: pedir otro se convierte en texto
            const yaTieneTitulo = db.properties.some((x) => x.type === "title");
            const final: PropType = tipo === "title" && yaTieneTitulo ? "text" : tipo;
            const nueva: Property = {
              id,
              name: (name || "").trim().slice(0, 80) || "Propiedad",
              type: final,
            };
            if (final === "select" || final === "status" || final === "multiselect") {
              nueva.options = [];
            }
            /**
             * «ID único» se reparte al crear la propiedad.
             *
             * Se hace acá y no al dibujar la celda porque un render no debe
             * cambiar datos (React puede renderizar dos veces y el contador
             * saltaría). Las filas nuevas lo reciben en `addRow`.
             */
            if (final === "id") {
              let seq = Math.max(0, Math.round(db.idSeq ?? 0));
              const rows = db.rows.map((r) => {
                const yaTiene = Number(r.cells[nueva.id]);
                if (Number.isFinite(yaTiene) && yaTiene > 0) {
                  seq = Math.max(seq, yaTiene);
                  return r;
                }
                seq += 1;
                return { ...r, cells: { ...r.cells, [nueva.id]: seq } };
              });
              return { ...p, database: { ...db, rows, properties: [...db.properties, nueva], idSeq: seq } };
            }
            return { ...p, database: { ...db, properties: [...db.properties, nueva] } };
          }),
        );
        return id;
      },

      agregarAviso: (pageId, texto, rowId, tipo = "boton") => {
        const id = uid("aviso");
        const limpio = String(texto ?? "").trim().slice(0, 300);
        if (!limpio) return "";
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            /**
             * Se guardan los últimos 50: una base con un botón que se aprieta todo
             * el día no puede llenar el almacenamiento con avisos de la semana
             * pasada.
             */
            const avisos = [
              { id, tipo, texto: limpio, cuando: Date.now(), rowId } as Aviso,
              ...(db.avisos ?? []),
            ].slice(0, 50);
            return { ...p, database: { ...db, avisos } };
          }),
        );
        return id;
      },

      verAviso: (pageId, avisoId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db?.avisos) return p;
            return {
              ...p,
              database: {
                ...db,
                avisos: db.avisos.map((a) => (a.id === avisoId ? { ...a, visto: true } : a)),
              },
            };
          }),
        ),

      borrarAviso: (pageId, avisoId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db?.avisos) return p;
            return { ...p, database: { ...db, avisos: db.avisos.filter((a) => a.id !== avisoId) } };
          }),
        ),

      setRecordatorio: (pageId, propId, dias) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => {
                  if (x.id !== propId || x.type !== "date") return x;
                  const { recordatorio: _viejo, ...resto } = x;
                  const n = dias === null ? null : Math.round(Math.min(30, Math.max(0, dias)));
                  return n === null ? resto : { ...resto, recordatorio: n };
                }),
              },
            };
          }),
        ),

      setNumberFormat: (pageId, propId, formato) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) =>
                  x.id === propId && x.type === "number" ? { ...x, numberFormat: formato } : x,
                ),
              },
            };
          }),
        ),

      setFormula: (pageId, propId, formula) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const fuente = typeof formula === "string" ? formula.trim().slice(0, 600) : "";
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => {
                  if (x.id !== propId || x.type !== "formula") return x;
                  // sin texto: se guarda vacío y la celda avisa que falta la fórmula
                  return fuente ? { ...x, formula: fuente } : { ...x, formula: "" };
                }),
              },
            };
          }),
        ),

      setAccionBoton: (pageId, propId, accion) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => {
                  if (x.id !== propId || x.type !== "boton") return x;
                  /**
                   * Un botón con una URL vacía no hace nada: se deja la propiedad
                   * con `accion` ausente y la celda ofrece configurarlo, que es más
                   * honesto que un botón que no responde.
                   */
                  // «crear una página en la raíz» es una acción legítima con
                  // destino vacío: el resto de los tipos sí necesita destino
                  const sinDestino = !accion || (!accion.valor.trim() && accion.tipo !== "crear_pagina");
                  if (!accion || sinDestino) {
                    const { accion: _quitada, ...resto } = x;
                    return resto;
                  }
                  /**
                   * Se normaliza acá y no en la pantalla: el mismo `urlDeEnlace`
                   * que usan las fichas de enlace completa `https://` y rechaza
                   * lo que no es un enlace, así el destino que se guarda ya es el
                   * que se va a abrir.
                   */
                  const valor = accion.tipo === "url" ? urlDeEnlace(accion.valor) : accion.valor.trim();
                  if (!valor && accion.tipo !== "crear_pagina") {
                    const { accion: _mala, ...resto } = x;
                    return resto;
                  }
                  return { ...x, accion: { ...accion, valor } };
                }),
              },
            };
          }),
        ),

      renameProperty: (pageId, propId, name) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const limpio = (name || "").trim().slice(0, 80);
            if (!limpio) return p; // un nombre vacío dejaría una columna sin rótulo
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => (x.id === propId ? { ...x, name: limpio } : x)),
              },
            };
          }),
        ),

      /**
       * Reparte los números de las propiedades «ID único» que falten.
       *
       * Es idempotente y sólo toca filas sin número: sirve para un workspace
       * restaurado a medias o para una base que llegó sin el contador. Se llama
       * desde la tabla al detectar el hueco, no en cada render.
       */
      repartirIds: (pageId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const propsId = db.properties.filter((x) => x.type === "id");
            if (!propsId.length) return p;
            let seq = Math.max(0, Math.round(db.idSeq ?? 0));
            for (const fila of db.rows) {
              for (const prop of propsId) {
                const n = Number(fila.cells[prop.id]);
                if (Number.isFinite(n) && n > 0) seq = Math.max(seq, n);
              }
            }
            let cambio = false;
            const rows = db.rows.map((fila) => {
              let cells = fila.cells;
              for (const prop of propsId) {
                const n = Number(cells[prop.id]);
                if (Number.isFinite(n) && n > 0) continue;
                seq += 1;
                cells = { ...cells, [prop.id]: seq };
                cambio = true;
              }
              return cells === fila.cells ? fila : { ...fila, cells };
            });
            if (!cambio) return p;
            return { ...p, database: { ...db, rows, idSeq: seq } };
          }),
        ),

      deleteProperty: (pageId, propId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const prop = db.properties.find((x) => x.id === propId);
            // el título no se borra: una tabla sin nombre de fila no se entiende
            if (!prop || prop.type === "title") return p;
            if (db.properties.length <= 2) return p; // quedaría sin columnas útiles

            const properties = db.properties.filter((x) => x.id !== propId);
            const rows = db.rows.map((r) => {
              if (!(propId in r.cells)) return r;
              const cells = { ...r.cells };
              delete cells[propId];
              return { ...r, cells };
            });
            // se limpia todo lo que apuntaba a esa propiedad
            const ocultas = (db.ocultas ?? []).filter((x) => x !== propId);
            const anchos = { ...(db.anchos ?? {}) };
            delete anchos[propId];
            const calculos = { ...(db.calculos ?? {}) };
            delete calculos[propId];
            const sorts = db.sorts.filter((x) => x.propertyId !== propId);
            const filter = db.filter?.propertyId === propId ? null : db.filter;
            const groupBy =
              db.groupBy === propId
                ? properties.find((x) => x.type === "select" || x.type === "status")?.id ??
                  properties[0].id
                : db.groupBy;
            const templates = (db.templates ?? []).map((t) => {
              if (!(propId in t.cells)) return t;
              const cells = { ...t.cells };
              delete cells[propId];
              return { ...t, cells };
            });

            const viewConfig = { ...(db.viewConfig ?? {}) };
            for (const [vista, cfg] of Object.entries(viewConfig)) {
              if (!cfg) continue;
              viewConfig[vista as DbView] = {
                ...cfg,
                ocultas: cfg.ocultas.filter((x) => x !== propId),
                sorts: cfg.sorts.filter((x) => x.propertyId !== propId),
                filter: cfg.filter?.propertyId === propId ? null : cfg.filter,
              };
            }

            return {
              ...p,
              database: {
                ...db,
                properties,
                rows,
                ocultas,
                anchos,
                calculos,
                sorts,
                filter,
                groupBy,
                templates,
                viewConfig,
              },
            };
          }),
        ),

      addTemplate: (pageId, name, cells) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const actuales = db.templates ?? [];
            if (actuales.length >= 20) return p; // mismo tope que el saneamiento
            // se copian sólo las celdas de propiedades que existen
            const limpio: Record<string, CellValue> = {};
            for (const [clave, valor] of Object.entries(cells)) {
              if (db.properties.some((x) => x.id === clave)) limpio[clave] = valor;
            }
            const titulo = (name || "").trim().slice(0, 80) || "Plantilla";
            return {
              ...p,
              database: {
                ...db,
                templates: [...actuales, { id: uid("tpl"), name: titulo, cells: limpio }],
              },
            };
          }),
        ),

      deleteTemplate: (pageId, templateId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const actuales = db.templates ?? [];
            if (!actuales.some((t) => t.id === templateId)) return p;
            return {
              ...p,
              database: { ...db, templates: actuales.filter((t) => t.id !== templateId) },
            };
          }),
        ),

      setAnchoColumna: (pageId, propId, ancho) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const limpio = Math.min(560, Math.max(80, Math.round(ancho)));
            return { ...p, database: { ...db, anchos: { ...(db.anchos ?? {}), [propId]: limpio } } };
          }),
        ),

      resetAnchos: (pageId) =>
        set((s) =>
          withPage(s, pageId, (p) => (p.database ? { ...p, database: { ...p.database, anchos: {} } } : p)),
        ),

      /**
       * Igualar anchos: las columnas visibles quedan todas del mismo tamaño.
       *
       * Se pide cuando la tabla quedó despareja después de arrastrar bordes. Usa
       * la misma clave `anchos` que el arrastre, así que se guarda con la vista y
       * «Restablecer anchos» la deshace igual que cualquier ajuste manual.
       */
      igualarAnchos: (pageId, ancho) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            if (!p.database) return p;
            const ocultas = new Set(p.database.ocultas ?? []);
            const anchos = { ...p.database.anchos };
            for (const prop of p.database.properties) {
              if (ocultas.has(prop.id)) continue;
              anchos[prop.id] = Math.min(560, Math.max(80, Math.round(ancho)));
            }
            return { ...p, database: { ...p.database, anchos } };
          }),
        ),

      setRowRepeat: (pageId, rowId, rep) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            if (!p.database) return p;
            return {
              ...p,
              database: {
                ...p.database,
                rows: p.database.rows.map((r) =>
                  r.id === rowId ? { ...r, repeat: rep ? repeticionValida(rep) ?? undefined : undefined } : r,
                ),
              },
            };
          }),
        ),

      avanzarRepeticion: (pageId, rowId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            const row = db?.rows.find((r) => r.id === rowId);
            if (!db || !row?.repeat) return p;
            const rep = repeticionValida(row.repeat);
            if (!rep) return p;
            // la fecha de la fila puede estar en cualquier propiedad de tipo fecha
            const prop = db.properties.find((x) => x.type === "date" && row.cells[x.id]);
            // la fecha se lee como calendario **local** (no `Date.parse`, que la
            // toma como UTC) y se vuelve a escribir en el mismo formato
            const actual = prop ? fechaDeTexto(row.cells[prop.id]) : null;
            if (!prop || actual === null) return p;
            const proxima = proximaDesdeHoy(actual, rep, Date.now());
            const clave = textoDeFecha(proxima);
            return {
              ...p,
              database: {
                ...db,
                rows: db.rows.map((r) =>
                  r.id === rowId ? { ...r, cells: { ...r.cells, [prop.id]: clave } } : r,
                ),
              },
            };
          }),
        ),

      addRow: (pageId, cells = {}, parentId = null) => {
        const s = get();
        const page = s.pages[pageId];
        if (!page?.database) return "";
        const db = page.database;
        const creada = now();
        /**
         * La fila nueva recibe su ID único en el acto (una propiedad «ID único»
         * que quedara vacía hasta que alguien la mirara no sirve para lo que
         * sirve un ID: citarlo en otro lado).
         */
        let seq = Math.max(0, Math.round(db.idSeq ?? 0));
        const conIds = { ...cells };
        for (const prop of db.properties) {
          if (prop.type !== "id") continue;
          if (Number(conIds[prop.id]) > 0) {
            seq = Math.max(seq, Number(conIds[prop.id]));
            continue;
          }
          seq += 1;
          conIds[prop.id] = seq;
        }
        const yo = s.yoId;
        const row: DbRow = {
          id: uid("row"),
          cells: conIds,
          createdAt: creada,
          updatedAt: creada,
          ...(yo ? { createdBy: yo, updatedBy: yo } : {}),
        };
        // un sub-ítem sólo puede colgar de una fila que exista de verdad
        if (parentId && db.rows.some((r) => r.id === parentId)) row.parentId = parentId;
        set(
          withPage(s, pageId, (p) => ({
            ...p,
            database: { ...p.database!, rows: [...p.database!.rows, row], idSeq: seq },
          })),
        );
        // automatizaciones (#19): «se crea una fila»
        get().correrAutos(pageId, { tipo: "fila_creada", rowId: row.id });
        return row.id;
      },

      /** elige quién está usando la app: lo que firman las filas y las ediciones */
      setYo: (id) =>
        set((s) => (s.members.some((m) => m.id === id) ? { yoId: id } : s)),

      /* ------------------------------- equipos ------------------------------- */

      addTeam: (nombre, miembros) => {
        const id = uid("team");
        /**
         * El nombre se sanea acá y no en la interfaz: la suite de seguridad llama
         * a las acciones con `null`, números y objetos, y una acción de la app no
         * puede tirar por un dato basura —la barra lateral se quedaría sin render—.
         */
        const nombreLimpio = typeof nombre === "string" ? nombre.trim().slice(0, 40) || "Equipo" : "Equipo";
        set((s) => ({
          teams: [
            ...s.teams,
            {
              id,
              name: nombreLimpio,
              emoji: "👥",
              /**
               * Un equipo sin dueño no se puede administrar, así que arranca con
               * quien lo crea; el resto se agrega desde la barra lateral.
               */
              members: miembros?.length ? miembros : [s.yoId ?? s.members[0]?.id].filter(Boolean),
              acceso: "total",
              createdAt: Date.now(),
            },
          ],
        }));
        get().registrar("equipo_creado", `«${nombreLimpio}»`);
        return id;
      },

      renombrarTeam: (id, nombre) =>
        set((s) => ({
          teams: s.teams.map((t) =>
            t.id === id ? { ...t, name: typeof nombre === "string" ? nombre.trim().slice(0, 40) || t.name : t.name } : t,
          ),
        })),

      borrarTeam: (id) =>
        set((s) => {
          /**
           * Borrar un equipo **no borra páginas**: quedan en «Equipo» sin equipo,
           * igual que cuando se borra una carpeta en la app de referencia. Perder
           * notas por borrar una etiqueta de sección sería imperdonable.
           */
          const pages = Object.fromEntries(
            Object.entries(s.pages).map(([pid, p]) => [pid, p.teamId === id ? { ...p, teamId: undefined } : p]),
          );
          return { teams: s.teams.filter((t) => t.id !== id), pages };
        }),

      setAccesoTeam: (id, acceso) =>
        set((s) => ({
          teams: s.teams.map((t) =>
            t.id === id && (acceso === "total" || acceso === "editar" || acceso === "comentar" || acceso === "ver")
              ? { ...t, acceso }
              : t,
          ),
        })),

      alternarMiembroTeam: (teamId, memberId) =>
        set((s) => {
          if (typeof memberId !== "string" || !s.members.some((m) => m.id === memberId)) return s;
          return {
          teams: s.teams.map((t) => {
            if (t.id !== teamId) return t;
            const dentro = t.members.includes(memberId);
            return { ...t, members: dentro ? t.members.filter((m) => m !== memberId) : [...t.members, memberId] };
          }),
          };
        }),

      setPageTeam: (pageId, teamId) =>
        set((s) => {
          const page = s.pages[pageId];
          if (!page) return s;
          if (teamId !== null && !s.teams.some((t) => t.id === teamId)) return s;
          /**
           * Mudar de equipo cambia también el espacio: una página con equipo es
           * «de equipo», y sin equipo vuelve a privada. Si no, la barra lateral
           * tendría una página de equipo en «Privado» y nadie la encontraría.
           */
          return {
            pages: {
              ...s.pages,
              [pageId]: { ...page, teamId: teamId ?? undefined, space: teamId ? "team" : page.space },
            },
          };
        }),

      /* ---------------------------- administración ---------------------------- */

      /**
       * Deja constancia de una acción (informe #50).
       *
       * Se llama desde las propias acciones y no desde la interfaz: si dependiera
       * de que cada botón se acuerde de registrar, el registro tendría huecos
       * justo donde más importa (una importación, un restablecimiento).
       */
      registrar: (tipo, detalle, pageId) =>
        set((s) => ({
          auditoria: [
            {
              id: uid("ev"),
              at: Date.now(),
              tipo,
              quien: s.yoId ?? s.members[0]?.id,
              detalle: String(detalle ?? "").slice(0, 300),
              ...(pageId ? { pageId } : {}),
            },
            ...s.auditoria,
          ].slice(0, 400),
        })),

      limpiarAuditoria: () =>
        set((s) => ({
          auditoria: [
            {
              id: uid("ev"),
              at: Date.now(),
              tipo: "auditoria_limpiada",
              quien: s.yoId ?? s.members[0]?.id,
              detalle: `Se borraron ${s.auditoria.length} eventos`,
            },
          ],
        })),

      setRetencion: (dias) =>
        set((s) => {
          const techo = historyLimit(s.plan);
          if (dias === null) return { retencionDias: null };
          if (typeof dias !== "number" || !Number.isFinite(dias) || dias <= 0) return s;
          const acotado = Math.round(dias);
          /**
           * El plan es el techo: si el plan guarda 30 días, pedir 90 no guarda 90.
           * Se recorta en silencio y la pantalla muestra el valor efectivo.
           */
          return { retencionDias: techo === null ? acotado : Math.min(acotado, techo) };
        }),

      setAccesoPagina: (pageId, acceso) =>
        set((s) => {
          const page = s.pages[pageId];
          if (!page) return s;
          if (!acceso) return { pages: { ...s.pages, [pageId]: { ...page, acceso: undefined } } };
          const nivel = acceso.nivel;
          if (nivel !== "total" && nivel !== "editar" && nivel !== "comentar" && nivel !== "ver") return s;
          const miembros = Array.isArray(acceso.miembros)
            ? [...new Set(acceso.miembros.filter((m): m is string => typeof m === "string" && !!m))]
            : [];
          return { pages: { ...s.pages, [pageId]: { ...page, acceso: { nivel, miembros } } } };
        }),

      /**
       * Opciones de una propiedad Fecha (informe #60): rango, hora y zona.
       *
       * Se guardan en la propiedad y no en la celda: son la forma de la columna, no
       * el dato de una fila. Cambiar de rango a fecha suelta **no borra** lo
       * guardado —el intervalo queda en el valor y se muestra su inicio—, así que
       * probar una opción y volver atrás no pierde nada.
       */
      setFechaOpciones: (pageId, propId, opciones) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.database
              ? {
                  ...p,
                  database: {
                    ...p.database,
                    properties: p.database.properties.map((pr) => {
                      if (pr.id !== propId) return pr;
                      const siguiente = { ...pr };
                      if ("rango" in opciones) {
                        if (opciones.rango) siguiente.rango = true;
                        else delete siguiente.rango;
                      }
                      if ("hora" in opciones) {
                        if (opciones.hora) siguiente.hora = true;
                        else delete siguiente.hora;
                      }
                      if ("zona" in opciones) {
                        if (opciones.zona) siguiente.zona = opciones.zona!;
                        else delete siguiente.zona;
                      }
                      return siguiente;
                    }),
                  },
                }
              : p,
          ),
        ),

      setRowParent: (pageId, rowId, parentId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            if (rowId === parentId) return p; // no puede ser hijo de sí misma
            /**
             * Antes de mover, se sube por la cadena del padre propuesto: si en algún
             * momento aparece la propia fila, el movimiento crearía un ciclo (A
             * hijo de B y B hijo de A) y la tabla no terminaría nunca de dibujar.
             */
            if (parentId) {
              let cursor: string | undefined = parentId;
              const vistos = new Set<string>([rowId]);
              while (cursor) {
                if (vistos.has(cursor)) return p;
                vistos.add(cursor);
                cursor = db.rows.find((r) => r.id === cursor)?.parentId;
              }
              if (!db.rows.some((r) => r.id === parentId)) return p;
            }
            return {
              ...p,
              database: {
                ...db,
                rows: db.rows.map((r) => {
                  if (r.id !== rowId) return r;
                  if (!parentId) {
                    const { parentId: _quitado, ...resto } = r;
                    return resto as DbRow;
                  }
                  return { ...r, parentId };
                }),
              },
            };
          }),
        ),

      toggleHijos: (pageId, rowId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const ocultos = new Set(db.hijosOcultos ?? []);
            if (ocultos.has(rowId)) ocultos.delete(rowId);
            else ocultos.add(rowId);
            return { ...p, database: { ...db, hijosOcultos: [...ocultos] } };
          }),
        ),

      setJerarquia: (pageId, jerarquia) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.database ? { ...p, database: { ...p.database, jerarquia } } : p,
          ),
        ),

      setGrafico: (pageId, grafico) =>
        set((s) =>
          withPage(s, pageId, (p) =>
            p.database ? { ...p, database: { ...p.database, grafico } } : p,
          ),
        ),

      deleteRow: (pageId, rowId) =>
        set((s) => {
          const siguiente = withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const padreDeBorrada = db.rows.find((r) => r.id === rowId)?.parentId;
            /**
             * Borrar un padre **no** borra sus sub-ítems: suben un nivel (o quedan
             * en el primero). Borrar en cascada sería destructivo sin aviso, y
             * dejarlos apuntando a una fila inexistente los haría desaparecer de
             * la tabla sin decirlo.
             */
            const rows = db.rows
              .filter((r) => r.id !== rowId)
              .map((r) => {
                if (r.parentId !== rowId) return r;
                if (!padreDeBorrada) {
                  const { parentId: _quitado, ...resto } = r;
                  return resto as DbRow;
                }
                return { ...r, parentId: padreDeBorrada };
              });
            /**
             * Una fila relacionada que se borra deja de existir para quien la
             * apuntaba: se limpian esas celdas acá, porque después ya no hay
             * nombre que mostrar y el rollup contaría un fantasma.
             */
            return { ...p, database: { ...db, rows } };
          });
          /**
           * Una fila relacionada que se borra deja de existir para quien la
           * apuntaba: se limpian esas celdas, en esta base y en las demás,
           * porque después no hay nombre que mostrar y el rollup contaría un
           * fantasma.
           */
          const pages = { ...(siguiente.pages ?? s.pages) };
          for (const otra of Object.values(pages)) {
            if (!otra.database) continue;
            if (!limpiarReferencias({ properties: otra.database.properties, rows: otra.database.rows }, rowId)) continue;
            pages[otra.id] = { ...otra, database: { ...otra.database } };
          }
          return { pages };
        }),

      updateCell: (pageId, rowId, propId, value) => {
        set((s) => {
          const antes = s.pages[pageId]?.database?.properties.find((x) => x.id === propId);
          const previo = s.pages[pageId]?.database?.rows.find((r) => r.id === rowId)?.cells[propId];
          const siguiente = withPage(s, pageId, (p) =>
            p.database
              ? {
                  ...p,
                  database: {
                    ...p.database,
                    rows: p.database.rows.map((r) =>
                      // la marca de edición es lo que muestra «Editado el»
                      r.id === rowId
                        ? {
                            ...r,
                            cells: { ...r.cells, [propId]: value },
                            updatedAt: now(),
                            ...(s.yoId ? { updatedBy: s.yoId } : {}),
                          }
                        : r,
                    ),
                  },
                }
              : p,
          );
          /**
           * Relación de dos vías: escribir de un lado escribe del otro.
           *
           * Sólo se tocan las filas destino que entran o salen (no todas), y la
           * celda espejo guarda el **id de esta fila**. Si el espejo ya no existe
           * (columna borrada) no pasa nada: la relación queda en una vía.
           */
          const espejo = antes?.type === "relacion" ? antes.relacion?.espejo : undefined;
          if (!espejo) return siguiente;
          const destinoId = espejo.pageId;
          if (!s.pages[destinoId]?.database) return siguiente;
          const aIds = (v: unknown) =>
            typeof v === "string" && v ? v.split(",").map((x) => x.trim()).filter(Boolean) : [];
          const previos = aIds(previo);
          const nuevos = aIds(value);
          const agregadas = nuevos.filter((id) => !previos.includes(id));
          const quitadas = previos.filter((id) => !nuevos.includes(id));
          if (!agregadas.length && !quitadas.length) return siguiente;
          const pages = siguiente.pages ?? s.pages;
          return withPage({ ...s, pages }, destinoId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                rows: db.rows.map((r) => {
                  if (agregadas.includes(r.id)) {
                    const ids = aIds(r.cells[espejo.propId]);
                    if (ids.includes(rowId)) return r;
                    return { ...r, cells: { ...r.cells, [espejo.propId]: [...ids, rowId].join(",") } };
                  }
                  if (quitadas.includes(r.id)) {
                    const ids = aIds(r.cells[espejo.propId]).filter((x) => x !== rowId);
                    return { ...r, cells: { ...r.cells, [espejo.propId]: ids.join(",") } };
                  }
                  return r;
                }),
              },
            };
          });
        });
        // automatizaciones (#19): «cambia una propiedad» (con la guarda de
        // recursión, así una acción no se dispara a sí misma)
        get().correrAutos(pageId, { tipo: "propiedad_cambiada", rowId, propId, valor: value });
      },

      addRelacion: (pageId, destinoId, opciones = {}) => {
        const id = uid("prop");
        const espejoId = uid("prop");
        set((s) => {
          const origen = s.pages[pageId];
          const destino = s.pages[destinoId];
          if (!origen?.database || !destino?.database) return {};
          const multiple = opciones.multiple !== false;
          const bilateral = !!opciones.bilateral;
          const nombreDestino = destino.title || "Base";
          const nombreOrigen = origen.title || "Base";
          const nueva: Property = {
            id,
            name: (opciones.name || "").trim().slice(0, 80) || nombreDestino,
            type: "relacion",
            relacion: {
              dbId: destinoId,
              multiple,
              bilateral,
              ...(bilateral ? { espejo: { pageId: destinoId, propId: espejoId } } : {}),
            },
          };
          // ojo: `withPage` devuelve el **parcial** `{ pages }`; quedarse con
          // `.pages` y devolver el mapa como si fuera estado no guarda nada
          const conOrigen = withPage(s, pageId, (p) => ({
            ...p,
            database: { ...p.database!, properties: [...p.database!.properties, nueva] },
          }));
          if (!bilateral) return conOrigen;
          const espejo: Property = {
            id: espejoId,
            name: nombreOrigen,
            type: "relacion",
            relacion: {
              dbId: pageId,
              multiple: true,
              bilateral: false,
              espejo: { pageId, propId: id },
            },
          };
          return withPage({ ...s, pages: conOrigen.pages! }, destinoId, (p) => ({
            ...p,
            database: { ...p.database!, properties: [...p.database!.properties, espejo] },
          }));
        });
        return id;
      },

      setRelacion: (pageId, propId, config) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) =>
                  x.id === propId && x.type === "relacion" && x.relacion
                    ? {
                        ...x,
                        relacion: {
                          ...x.relacion,
                          ...(config.dbId ? { dbId: config.dbId } : {}),
                          ...(config.multiple === undefined ? {} : { multiple: config.multiple }),
                        },
                      }
                    : x,
                ),
              },
            };
          }),
        ),

      setRollup: (pageId, propId, config) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => {
                  if (x.id !== propId || x.type !== "rollup") return x;
                  if (!config) {
                    const { rollup: _quitado, ...resto } = x;
                    return resto as Property;
                  }
                  return { ...x, rollup: config };
                }),
              },
            };
          }),
        ),

      moverOpcion: (pageId, propId, opcionId, hacia) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) => {
                  if (x.id !== propId) return x;
                  const opciones = [...(x.options ?? [])];
                  const desde = opciones.findIndex((o) => o.id === opcionId);
                  const hasta = Math.max(0, Math.min(opciones.length - 1, desde + hacia));
                  if (desde < 0 || desde === hasta) return x;
                  const [movida] = opciones.splice(desde, 1);
                  opciones.splice(hasta, 0, movida);
                  return { ...x, options: opciones };
                }),
              },
            };
          }),
        ),

      renombrarOpcion: (pageId, propId, opcionId, nombre) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            const limpio = nombre.trim().slice(0, 60);
            if (!limpio) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) =>
                  x.id === propId
                    ? {
                        ...x,
                        options: (x.options ?? []).map((o) => (o.id === opcionId ? { ...o, name: limpio } : o)),
                      }
                    : x,
                ),
              },
            };
          }),
        ),

      borrarOpcion: (pageId, propId, opcionId) =>
        set((s) =>
          withPage(s, pageId, (p) => {
            const db = p.database;
            if (!db) return p;
            return {
              ...p,
              database: {
                ...db,
                properties: db.properties.map((x) =>
                  x.id === propId ? { ...x, options: (x.options ?? []).filter((o) => o.id !== opcionId) } : x,
                ),
                rows: db.rows.map((r) => {
                  const valor = r.cells[propId];
                  if (valor === opcionId) return { ...r, cells: { ...r.cells, [propId]: null } };
                  if (typeof valor === "string" && valor.includes(opcionId)) {
                    const ids = valor.split(",").map((x) => x.trim()).filter((x) => x && x !== opcionId);
                    return { ...r, cells: { ...r.cells, [propId]: ids.join(",") } };
                  }
                  return r;
                }),
              },
            };
          }),
        ),

      addSelectOption: (pageId, propId, name) => {
        const s = get();
        const page = s.pages[pageId];
        const prop = page?.database?.properties.find((x) => x.id === propId);
        const palette = ["blue", "green", "orange", "purple", "pink", "yellow", "red", "brown", "gray"] as const;
        const id = uid("opt");
        const color = palette[(prop?.options?.length ?? 0) % palette.length];
        if (page?.database) {
          set(
            withPage(s, pageId, (p) => ({
              ...p,
              database: {
                ...p.database!,
                properties: p.database!.properties.map((pr) =>
                  pr.id === propId
                    ? { ...pr, options: [...(pr.options ?? []), { id, name, color }] }
                    : pr,
                ),
              },
            })),
          );
        }
        return id;
      },

      moveRowToGroup: (pageId, rowId, groupBy, optionId) =>
        set((s) => {
          const page = s.pages[pageId];
          if (!page?.database) return {};
          return withPage(s, pageId, (p) => ({
            ...p,
            database: {
              ...p.database!,
              rows: p.database!.rows.map((r) =>
                r.id === rowId ? { ...r, cells: { ...r.cells, [groupBy]: optionId } } : r,
              ),
            },
          }));
        }),

      setTts: (patch) => set((s) => ({ tts: { ...s.tts, ...patch } })),

      setReading: (patch) => set((s) => ({ reading: { ...s.reading, ...patch } })),

      savePosition: (pageId, y) =>
        set((s) => {
          if (!s.reading.remember) return {};
          const rounded = Math.max(0, Math.round(y));
          // evitar escrituras (y renders) cuando el scroll no cambió de verdad
          if (s.reading.positions[pageId] === rounded) return {};
          return { reading: { ...s.reading, positions: { ...s.reading.positions, [pageId]: rounded } } };
        }),

      setPomodoro: (patch) => set((s) => ({ pomodoro: { ...s.pomodoro, ...patch } })),

      /* ---------------------------- carpetas y archivos -------------------- */
      createFolder: (parentId = null, title = "Carpeta") => {
        const id = get().createPage(parentId, {
          // un `null` explícito no lo cubre el valor por defecto y dejaba una
          // carpeta sin título, que rompía la lectura en voz alta (title.trim())
          title: typeof title === "string" && title.trim() ? title : "Carpeta",
          icon: "📁",
          isFolder: true,
          // una carpeta no tiene cuerpo: sus hijos viven en el árbol
          blocks: [],
        });
        // la carpeta nueva y su padre quedan abiertos: si no, sus archivos
        // existen pero no se ven en el árbol hasta expandir a mano
        set((s) => ({
          expanded: {
            ...s.expanded,
            [id]: true,
            ...(parentId ? { [parentId]: true } : {}),
          },
        }));
        return id;
      },

      addFile: async (file, folderId) => {
        // la basura entra por acá desde un `<input type="file">` vacío, un
        // arrastre roto o el fuzz: sin esto, `file.size` tumbaba la app entera
        if (!file || typeof file.size !== "number") {
          return { ok: false, error: "No se recibió ningún archivo." };
        }
        const { plan, files } = get();

        // Topes por plan, los mismos ejes que Notion: 5 MB por archivo en Gratis,
        // 5 GB desde Pro. Se avisa antes de tocar IndexedDB.
        const porArchivo = fileLimitMb(plan);
        if (file.size > porArchivo * 1024 * 1024) {
          return {
            ok: false,
            error: `Ese archivo pasa el tope de ${porArchivo} MB por archivo de tu plan.`,
          };
        }
        const total = storageLimitMb(plan);
        const usado = files.reduce((n, f) => n + f.size, 0);
        if (total !== null && usado + file.size > total * 1024 * 1024) {
          return { ok: false, error: `Tu plan guarda hasta ${total} MB de archivos en total.` };
        }

        const meta: FileMeta = {
          id: uid("file"),
          name: (file.name || "archivo").slice(0, 200),
          mime: file.type || "",
          size: file.size,
          folderId,
          createdAt: now(),
        };

        const guardado = await saveBlob(meta.id, file);
        if (!guardado.ok) {
          // sin IndexedDB no hay adjuntos, pero el workspace sigue entero
          return { ok: false, error: guardado.error };
        }

        set((s) => ({ files: [...s.files, meta] }));
        return { ok: true, file: meta };
      },

      setFileSize: (id, size) =>
        set((s) => ({
          files: s.files.map((f) =>
            f.id === id ? { ...f, size: Number.isFinite(size) && size > 0 ? size : f.size } : f,
          ),
        })),

      renameFile: (id, name) =>
        set((s) => ({
          files: s.files.map((f) => {
            if (f.id !== id) return f;
            const limpio = typeof name === "string" ? name.trim().slice(0, 200) : "";
            return limpio ? { ...f, name: limpio } : f;
          }),
        })),

      moveFile: (id, folderId) =>
        set((s) => {
          // mover a una carpeta que no existe dejaría el archivo sin lugar donde
          // aparecer: se ignora ese destino
          if (folderId && !s.pages[folderId]) return {};
          return { files: s.files.map((f) => (f.id === id ? { ...f, folderId } : f)) };
        }),

      deleteFile: async (id) => {
        set((s) => ({ files: s.files.filter((f) => f.id !== id) }));
        // el blob se va detrás; si falla, el metadato ya no está y el archivo es
        // inalcanzable, así que no hay nada peor que dejar
        await removeBlob(id);
      },

      /* --------------------------- historial de versiones ------------------- */
      hydrateVersions: () => set((s) => ({ versions: retentionFor(loadVersions(), s.plan) })),

      captureVersion: (pageId) => {
        const { pages, versions } = get();
        const page = pages[pageId];
        if (!page || page.trashed) return false;

        // nada cambió desde la última foto: no se guardan duplicados
        const list = versions[pageId] ?? [];
        if (list.length && sameContent(list[0], page.title, page.blocks)) return false;

        const next = addVersion(
          versions,
          pageId,
          makeVersion(page.title, page.blocks),
          limiteEfectivo(get().plan, get().retencionDias),
        );
        set({ versions: next });
        saveVersions(next);
        return true;
      },

      restoreVersion: (pageId, versionId) => {
        const { pages, versions, plan } = get();
        const page = pages[pageId];
        const version = (versions[pageId] ?? []).find((v) => v.id === versionId);
        if (!page || !version) return false;
        // restaurar es escribir: una página bloqueada no se toca ni desde el historial
        if (page.locked) return false;

        // restaurar también es reversible: primero se guarda cómo estaba
        let next = versions;
        if (!(versions[pageId] ?? []).some((v) => sameContent(v, page.title, page.blocks))) {
          next = addVersion(
            versions,
            pageId,
            makeVersion(page.title, page.blocks),
            limiteEfectivo(plan, get().retencionDias),
          );
        }

        const restaurada = {
          ...page,
          title: version.title,
          blocks: structuredClone(version.blocks),
          updatedAt: now(),
        };
        const map = pruneByDays(next, limiteEfectivo(plan, get().retencionDias));
        set({ pages: { ...pages, [pageId]: restaurada }, versions: map });
        saveVersions(map);
        get().registrar(
          "version_restaurada",
          `«${restaurada.title || "Sin título"}» · ${new Date(version.at).toLocaleString("es-AR")}`,
          pageId,
        );
        return true;
      },

      deleteVersion: (pageId, versionId) => {
        const { versions } = get();
        const resto = (versions[pageId] ?? []).filter((v) => v.id !== versionId);
        const map = { ...versions };
        if (resto.length) map[pageId] = resto;
        else delete map[pageId];
        set({ versions: map });
        saveVersions(map);
      },

      clearVersions: (pageId) => {
        const { versions } = get();
        const map = pageId ? { ...versions } : {};
        if (pageId) delete map[pageId];
        set({ versions: map });
        saveVersions(map);
      },

      logPomodoro: (kind, seconds) =>
        set((s) => {
          const key = dayKey();
          const history = [...s.pomHistory];
          const idx = history.findIndex((d) => d.date === key);
          const day: PomodoroDay =
            idx >= 0
              ? {
                  ...history[idx],
                  sessions: history[idx].sessions + (kind === "work" ? 1 : 0),
                  focusSeconds: history[idx].focusSeconds + (kind === "work" ? seconds : 0),
                }
              : { date: key, sessions: kind === "work" ? 1 : 0, focusSeconds: kind === "work" ? seconds : 0 };
          if (idx >= 0) history[idx] = day;
          else history.push(day);
          // Con la suscripción activa el historial es ilimitado; sin ella se
          // conservan los últimos días del plan Gratis. (Antes eran 60 fijos.)
          const limit = limiteEfectivo(get().plan, get().retencionDias);
          return { pomHistory: limit === null ? history : history.slice(-limit) };
        }),

      resetPomodoroStats: () => set({ pomHistory: [] }),

      setBar: (patch) => set((s) => ({ bar: { ...s.bar, ...patch } })),

      addRule: (from, to) =>
        set((s) => {
          if (typeof from !== "string" || typeof to !== "string") return {};
          const clean = from.trim();
          if (!clean) return {};
          if (s.rules.some((r) => r.from.toLowerCase() === clean.toLowerCase())) return {};
          return { rules: [...s.rules, { id: uid("rule"), from: clean, to: to.trim() }] };
        }),

      removeRule: (id) => set((s) => ({ rules: s.rules.filter((r) => r.id !== id) })),

      restoreBackup: (data) => {
        /**
         * Un respaldo es un archivo que puede venir de cualquier lado, así que
         * pasa por **el mismo** saneador que el estado que se lee de
         * `localStorage` (`lib/schema.ts`): una sola definición de «workspace
         * válido» para los dos caminos, en vez de dos listas de comprobaciones
         * que se desincronizan. Ese saneador también sanea el HTML de todos los
         * bloques antes de guardarlos (`lib/sanitize.ts`).
         */
        const limpio = sanearPersistido(data, get());
        if (!limpio) return false;

        const vivas = new Set(Object.keys(limpio.pages));

        // adjuntos: los metadatos entran al instante; los bytes se escriben en
        // IndexedDB en segundo plano (es asíncrono y el respaldo no debe esperar)
        if (Array.isArray(data.fileBlobs)) {
          for (const trozo of data.fileBlobs) {
            if (!trozo || typeof trozo.data !== "string") continue;
            if (!limpio.files.some((f) => f.id === trozo.id)) continue;
            void saveBlob(trozo.id, base64ToBlob(trozo.data, trozo.mime ?? ""));
          }
        }

        /**
         * Los adjuntos del workspace anterior que no vienen en el respaldo dejan
         * de ser alcanzables: su ficha desaparece, así que sus bytes quedaban en
         * IndexedDB para siempre (invisibles y ocupando cuota). Se sueltan acá.
         */
        const entrantes = new Set(limpio.files.map((f) => f.id));
        for (const f of get().files) {
          if (!entrantes.has(f.id)) void removeBlob(f.id);
        }

        /**
         * El historial de las páginas que no vienen en el respaldo deja de ser
         * alcanzable. Se conserva el de las páginas que sí están (restaurar un
         * respaldo del mismo workspace no debe costarte las versiones) y se
         * suelta el resto.
         */
        const versions: VersionMap = {};
        for (const [pageId, lista] of Object.entries(get().versions)) {
          if (vivas.has(pageId)) versions[pageId] = lista;
        }
        saveVersions(versions);

        set({
          ...limpio,
          // el plan no viaja en el respaldo: quien restaura conserva el suyo
          plan: get().plan,
          versions,
        });
        return true;
      },

      resetWorkspace: () => {
        // un workspace nuevo no tiene pasado que deshacer
        olvidarHistorial();
        get().registrar("workspace_restablecido", "Vuelta a los datos de ejemplo");
        // el historial de las páginas que se van no debe sobrevivir al reinicio:
        // quedaría ocupando sitio sin forma de verlo ni borrarlo
        saveVersions({});
        // y los archivos adjuntos tampoco: sus metadatos se van y los bytes de
        // IndexedDB se borran en segundo plano (son potencialmente grandes)
        for (const f of get().files) void removeBlob(f.id);
        set({
          files: [],
          pages: buildSeedPages(),
          selectedId: SEED_SELECTED,
          members: SEED_MEMBERS,
          teams: SEED_TEAMS,
          auditoria: [],
          plan: DEFAULT_PLAN,
          expanded: { ...SEED_EXPANDED },
          peekRowId: null,
          reading: { ...DEFAULT_READING, positions: {} },
          versions: {},
        });
      },
    }),
    {
      name: "nook-workspace-v2",

      /**
       * Versión del formato persistido.
       *
       * 3 = HTML inline saneado. Antes de esto, un documento podía tener
       * `<img onerror>` guardado y ejecutarse en cada apertura: `migrate` limpia
       * todo el workspace una sola vez, al cargar.
       */
      version: 3,

      migrate: (persisted, version) => {
        const state = persisted as { pages?: Record<string, { blocks?: unknown[] }> } | undefined;
        if (!state?.pages || version >= 3) return persisted as never;
        return { ...state, pages: sanitizePages(state.pages) } as never;
      },

      storage: createJSONStorage(() => almacenDiferido),

      /**
       * Validación al rehidratar.
       *
       * `persist` no valida nada: hace `JSON.parse` y le cree al resultado
       * (comportamiento documentado del middleware). Con un `{"pages": null}`
       * guardado —cuota a medias, edición manual, una versión vieja— la app
       * arrancaba con `pages: null` y moría en el primer render, sin forma de
       * recuperarla desde la interfaz. `sanearPersistido` repara lo reparable y,
       * si el workspace no tiene forma de workspace, deja la semilla.
       */
      merge: (persistido, actual) => {
        const limpio = sanearPersistido(persistido, actual);
        return limpio ? { ...actual, ...limpio } : actual;
      },
      // Sólo persistimos datos: los flags de UI arrancan limpios en cada visita.
      partialize: (s) => ({
        pages: s.pages,
        selectedId: s.selectedId,
        members: s.members,
        teams: s.teams,
        auditoria: s.auditoria,
        retencionDias: s.retencionDias,
        yoId: s.yoId,
        plan: s.plan,
        expanded: s.expanded,
        theme: s.theme,
        sidebarOpen: s.sidebarOpen,
        fullWidth: s.fullWidth,
        zoom: s.zoom,
        tts: s.tts,
        reading: s.reading,
        pomodoro: s.pomodoro,
        pomHistory: s.pomHistory,
        bar: s.bar,
        rules: s.rules,
        files: s.files,
      }),
    },
  ),
);

/**
 * La suscripción que anota los pasos de deshacer.
 *
 * Se cuelga acá, después de crear el store, y no dentro de cada acción: hay más
 * de sesenta acciones que tocan `pages` y envolverlas una por una era garantizar
 * que la próxima que alguien escriba se olvide del historial. `zustand` avisa del
 * cambio con el estado anterior, que es exactamente lo que hace falta apilar.
 */
useStore.subscribe((s, prev) => {
  if (aplicandoPaso) return;
  if (s.pages === prev.pages) return;
  anotarPaso(prev, s.pages);
});

/**
 * Al terminar de hidratar se vacían las pilas: lo que entró del disco es el punto
 * de partida, no un paso para deshacer.
 */
useStore.persist?.onFinishHydration(() => {
  olvidarHistorial();
  hidratado = true;
});
if (useStore.persist?.hasHydrated()) {
  olvidarHistorial();
  hidratado = true;
}

/* ------------------------------- selectores -------------------------------- */

export const useSelectedPage = () =>
  useStore((s) => s.pages[s.selectedId] ?? Object.values(s.pages)[0]);

/**
 * Hook de depuración: `window.__nookStore` expone el store para las pruebas
 * automatizadas (`scripts/verificar-*.mjs`) y para inspeccionar el estado desde
 * la consola. La app es local y no guarda secretos, así que no hay riesgo.
 */
if (typeof window !== "undefined") {
  (window as unknown as { __nookStore?: typeof useStore }).__nookStore = useStore;
}
