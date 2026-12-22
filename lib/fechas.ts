/**
 * Fechas con rango, hora y zona (informe #60).
 *
 * Cómo se guarda
 * --------------
 * La celda de una propiedad Fecha siempre fue **una cadena**. Para no romper eso
 * —ni los respaldos viejos, ni el motor de filtros, ni las vistas— el rango usa la
 * forma de un intervalo ISO 8601:
 *
 * ```
 * 2026-11-03                 un día
 * 2026-11-03/2026-11-07      un rango
 * 2026-11-03T14:30           con hora
 * 2026-11-03T09:00/2026-11-03T11:00
 * ```
 *
 * Todo lo que ordena, filtra o agrupa mira el **inicio** (`inicioDe`): así una
 * fila que dura una semana cae en el día en que empieza, que es lo que espera
 * cualquiera que mire un calendario.
 *
 * La zona horaria **no convierte**: se muestra con la zona que eligió la
 * propiedad. Convertir la hora de una agenda ya escrita porque alguien viajó es
 * cambiarle el dato al usuario.
 */

export interface PartesFecha {
  /** `YYYY-MM-DD` (o `""` si no hay) */
  desde: string;
  /** `YYYY-MM-DD` del final, o `""` si no es un rango */
  hasta: string;
  /** `HH:mm` del inicio, si la propiedad lleva hora */
  hora: string;
  /** `HH:mm` del final, si el rango lleva hora */
  horaFin: string;
  /** `true` si el valor guardado es un intervalo */
  esRango: boolean;
}

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const FECHA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** ¿Es una fecha (u hora) que la app entiende? Se usa para sanear y para guardar. */
export function fechaValida(valor: unknown): string {
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (!texto) return "";
  for (const parte of texto.split("/")) {
    if (!FECHA.test(parte) && !FECHA_HORA.test(parte)) return "";
  }
  return texto;
}

/** Un valor guardado → sus partes. Nunca lanza: lo que no entiende, lo deja vacío. */
export function partesDeFecha(valor: unknown): PartesFecha {
  const texto = typeof valor === "string" ? valor.trim() : "";
  const [a, b] = texto.split("/");
  const leer = (parte: string | undefined) => {
    if (!parte) return { dia: "", hora: "" };
    const conHora = FECHA_HORA.exec(parte);
    if (conHora) return { dia: `${conHora[1]}-${conHora[2]}-${conHora[3]}`, hora: `${conHora[4]}:${conHora[5]}` };
    return FECHA.test(parte) ? { dia: parte, hora: "" } : { dia: "", hora: "" };
  };
  const inicio = leer(a);
  const fin = leer(b);
  return {
    desde: inicio.dia,
    hasta: fin.dia,
    hora: inicio.hora,
    horaFin: fin.hora,
    esRango: !!b && !!fin.dia,
  };
}

/** El día en que **empieza**: lo que usan el orden, los filtros y el calendario. */
export const inicioDe = (valor: unknown): string => partesDeFecha(valor).desde;

/**
 * El último día de un valor de fecha: el final del rango, o el día mismo cuando
 * no hay rango. Es lo que dibuja el ancho de una barra en la cronología.
 */
export function finDe(valor: unknown): string {
  const p = partesDeFecha(valor);
  return p.hasta || p.desde;
}

/** Arma el valor guardado a partir de las partes (descarta lo que no corresponde). */
export function valorDeFecha(p: { desde: string; hasta?: string; hora?: string; horaFin?: string }, rango: boolean, conHora: boolean): string {
  const conTiempo = (dia: string, hora?: string) => (conHora && hora ? `${dia}T${hora}` : dia);
  if (!p.desde) return "";
  const inicio = conTiempo(p.desde, p.hora);
  if (!rango || !p.hasta) return inicio;
  return `${inicio}/${conTiempo(p.hasta, p.horaFin || p.hora)}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** `2026-11-03` → `3 nov 2026`. Sin `Date`, para no bailar con la zona del sistema. */
function diaLegible(iso: string): string {
  const m = FECHA.exec(iso);
  if (!m) return iso;
  const [, anio, mes, dia] = m;
  return `${Number(dia)} ${MESES[Number(mes) - 1] ?? mes} ${anio}`;
}

/**
 * Zona horaria pedida, o `undefined` si el motor no la conoce.
 *
 * Un nombre IANA inventado en un respaldo ajeno no puede romper el dibujo de la
 * tabla: `Intl` tiraría en cada fecha. Se comprueba una vez.
 */
function zonaValida(zona?: string): string | undefined {
  if (!zona) return undefined;
  try {
    new Intl.DateTimeFormat("es-AR", { timeZone: zona });
    return zona;
  } catch {
    return undefined;
  }
}

/**
 * Cómo se muestra la fecha.
 *
 * Con rango: «3 – 7 nov 2026». Con hora: «3 nov 2026 · 14:30». Con zona, se agrega
 * el nombre corto («14:30 (ART)») — sólo si hay hora: repetir la zona en una fecha
 * sin hora no dice nada.
 */
export function textoFecha(
  valor: unknown,
  opciones: { rango?: boolean; hora?: boolean; zona?: string } = {},
): string {
  const p = partesDeFecha(valor);
  if (!p.desde) return "";
  const inicio = diaLegible(p.desde);

  if (p.esRango && p.hasta) {
    const mismoMes = p.desde.slice(0, 7) === p.hasta.slice(0, 7);
    /**
     * Un rango dentro del mismo mes se lee «3 – 7 nov 2026»: repetir el mes dos
     * veces ocupa media celda sin agregar nada. Si cruza el mes, cada punta lleva
     * el suyo («20 nov 2026 – 2 dic»).
     */
    const dias =
      p.desde === p.hasta
        ? inicio
        : mismoMes
          ? `${Number(p.desde.slice(8))} – ${Number(p.hasta.slice(8))} ${MESES[Number(p.desde.slice(5, 7)) - 1]} ${p.desde.slice(0, 4)}`
          : `${inicio} – ${diaLegible(p.hasta).replace(/\s\d{4}$/, (m) => (p.hasta.slice(0, 4) === p.desde.slice(0, 4) ? "" : m))}`;
    const horas =
      opciones.hora && p.hora
        ? ` · ${p.hora}${p.horaFin ? `–${p.horaFin}` : ""}${etiquetaZona(opciones.zona)}`
        : "";
    return `${dias}${horas}`;
  }

  const horas = opciones.hora && p.hora ? ` · ${p.hora}${etiquetaZona(opciones.zona)}` : "";
  return `${inicio}${horas}`;
}

/** «(ART)» o «(Europe/Madrid)»: la abreviatura si el motor la sabe. */
export function etiquetaZona(zona?: string): string {
  const z = zonaValida(zona);
  if (!z) return "";
  try {
    const partes = new Intl.DateTimeFormat("es-AR", { timeZone: z, timeZoneName: "short" }).formatToParts(
      new Date("2026-01-15T12:00:00Z"),
    );
    const nombre = partes.find((p) => p.type === "timeZoneName")?.value ?? z;
    return ` (${nombre})`;
  } catch {
    return ` (${z})`;
  }
}

/** Zonas sugeridas en el selector: las de acá y las que aparecen en un equipo. */
export const ZONAS: { id: string; label: string }[] = [
  { id: "", label: "Sin zona" },
  { id: "America/Argentina/Buenos_Aires", label: "Buenos Aires" },
  { id: "America/Montevideo", label: "Montevideo" },
  { id: "America/Santiago", label: "Santiago" },
  { id: "America/Sao_Paulo", label: "San Pablo" },
  { id: "America/Bogota", label: "Bogotá" },
  { id: "America/Mexico_City", label: "Ciudad de México" },
  { id: "America/New_York", label: "Nueva York" },
  { id: "Europe/Madrid", label: "Madrid" },
  { id: "UTC", label: "UTC" },
];
