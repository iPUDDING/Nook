/**
 * Menciones dentro del texto (informe #45).
 *
 * Dos clases de mención, las dos **inline** y las dos en el mismo párrafo:
 *
 *   - **persona** — `@Bruno Sosa` — `<span data-mencion="p2">`
 *   - **fecha**   — `@hoy`, `@mañana`, `@ayer` — `<span data-fecha="2026-11-26">`
 *
 * Por qué se guardan como atributos y no como texto
 * -------------------------------------------------
 * El texto visible de una fecha («26 nov 2026») se lee bien pero no dice nada
 * cuando pasan dos semanas; el atributo `data-fecha` guarda el día exacto. Con la
 * persona pasa lo mismo: el nombre cambia y el id no. El texto es para el lector,
 * el atributo es la verdad, y el saneador conserva los dos.
 *
 * Igual que los enlaces internos, **no hay índice de menciones**: se leen del
 * documento cuando hacen falta (`mencionesEn`). Un índice se desincroniza con la
 * primera edición.
 */

import { PEOPLE } from "./seed";

/** Sólo ids con forma de persona: nada de `data-mencion="javascript:…"`. */
const RE_ID_PERSONA = /^p\d{1,3}$/;

/** Fecha ISO de un día, sin hora ni zona. */
export function isoDe(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** Hoy, mañana y ayer: los tres atajos que se usan de verdad. */
export function fechasRapidas(hoy = new Date()): { id: string; etiqueta: string; iso: string }[] {
  const dia = (offset: number) => {
    const d = new Date(hoy);
    d.setDate(d.getDate() + offset);
    return isoDe(d);
  };
  return [
    { id: "hoy", etiqueta: "Hoy", iso: dia(0) },
    { id: "manana", etiqueta: "Mañana", iso: dia(1) },
    { id: "ayer", etiqueta: "Ayer", iso: dia(-1) },
  ];
}

/**
 * «26 nov 2026»: el texto que se ve en la mención de fecha.
 *
 * Se arma a mano y no con `toLocaleDateString` porque el resultado tiene que ser
 * el mismo en el navegador, en las pruebas y al abrir el archivo exportado.
 */
export function textoDeFecha(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const mes = meses[Number(m[2]) - 1] ?? "";
  return `${Number(m[3])} ${mes} ${m[1]}`;
}

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Estilo de la mención: color y fondo, que es lo único que el saneador conserva. */
export const ESTILO_MENCION = "color: #1f6feb; background-color: rgba(35, 131, 226, 0.12)";

/** HTML de una mención a una persona. `null` si el id no es de persona. */
export function htmlMencionPersona(id: string, nombre: string): string | null {
  if (!RE_ID_PERSONA.test(id)) return null;
  const persona = PEOPLE.find((p) => p.id === id);
  const texto = escapar(nombre || persona?.name || "Alguien");
  return `<span data-mencion="${id}" style="${ESTILO_MENCION}">@${texto}</span>`;
}

/** HTML de una mención a una fecha. `null` si la fecha no tiene forma ISO. */
export function htmlMencionFecha(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return `<span data-fecha="${iso}" style="${ESTILO_MENCION}">${escapar(textoDeFecha(iso))}</span>`;
}

export interface Menciones {
  personas: string[];
  fechas: string[];
}

/**
 * Menciones de un HTML.
 *
 * Devuelve ids de persona y fechas, sin repetir y en orden de aparición: es lo que
 * usa la vista de la página para decir «se menciona a Bruno» sin guardar nada.
 */
export function mencionesEn(html: string): Menciones {
  const personas: string[] = [];
  const fechas: string[] = [];
  const rePersona = /data-mencion\s*=\s*["']([^"']+)["']/gi;
  const reFecha = /data-fecha\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = rePersona.exec(html))) {
    const id = m[1].trim();
    if (RE_ID_PERSONA.test(id) && !personas.includes(id)) personas.push(id);
  }
  while ((m = reFecha.exec(html))) {
    const iso = m[1].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && !fechas.includes(iso)) fechas.push(iso);
  }
  return { personas, fechas };
}

/** `true` si el fragmento tiene al menos una mención. */
export const tieneMenciones = (html: string): boolean => {
  const { personas, fechas } = mencionesEn(html);
  return personas.length > 0 || fechas.length > 0;
};
