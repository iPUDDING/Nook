/**
 * Armar un ZIP, sin librerías.
 *
 * El informe (#59) pide «un ZIP del workspace entero»: páginas, respaldo y
 * adjuntos en un solo archivo que se abra en cualquier lado. Escribir un ZIP es
 * menos de lo que parece —cabecera local, datos y directorio central— y así no
 * entra una dependencia nueva.
 *
 * Los datos van **guardados** (`método 0`), sin comprimir. El markdown de una nota
 * pesa poco y `CompressionStream("deflate-raw")` no está en todos los motores que
 * tiene que soportar la app; un ZIP guardado lo abre igual Windows, macOS, Linux y
 * `unzip`, que es de lo que se trata.
 *
 * La otra mitad —leer un ZIP— ya vive en `lib/importar.ts` con `DecompressionStream`.
 */

const firmaLocal = 0x04034b50;
const firmaCentral = 0x02014b50;
const firmaFin = 0x06054b50;

let tablaCrc: Uint32Array | null = null;

/** CRC-32 (polinomio 0xEDB88320), la tabla armada una sola vez. */
function crc32(datos: Uint8Array): number {
  if (!tablaCrc) {
    tablaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tablaCrc[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < datos.length; i++) crc = tablaCrc[(crc ^ datos[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Una entrada del ZIP: nombre con `/` como separador y el contenido en bytes. */
export interface EntradaZip {
  nombre: string;
  datos: Uint8Array;
}

export const textoABytes = (texto: string): Uint8Array => new TextEncoder().encode(texto);

/**
 * Base64 → bytes. `atob` no existe en todos los entornos de prueba, así que se
 * resuelve a mano cuando falta.
 */
export function base64ABytes(b64: string): Uint8Array {
  const limpio = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  if (typeof atob === "function") {
    const bin = atob(limpio);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const sinRelleno = limpio.replace(/=+$/, "");
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of sinRelleno) {
    const v = abc.indexOf(ch);
    if (v < 0) continue;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/**
 * Nombres que ningún sistema operativo rechaza: sin `: * ? " < > |`, sin barras
 * al principio y con un tope de largo. Dos páginas con el mismo título no se pisan
 * porque `unico()` agrega un número.
 */
export function nombreSeguro(nombre: string, reservados = new Set<string>()): string {
  // \u0000-\u001f son justamente los caracteres de control que Windows no acepta
  // en un nombre de archivo: la regex los busca a propósito.
  const base =
    nombre
      // eslint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
      .replace(/\s+/g, " ")
      .replace(/^[.\s]+|[.\s]+$/g, "")
      .slice(0, 80) || "sin-nombre";
  let final = base;
  let n = 2;
  while (reservados.has(final.toLowerCase())) final = `${base} ${n++}`;
  reservados.add(final.toLowerCase());
  return final;
}

interface Listo {
  nombre: Uint8Array;
  datos: Uint8Array;
  crc: number;
  offset: number;
}

/**
 * Arma el ZIP completo. Fechas: la de hoy —un ZIP con fecha cero se ve raro en el
 * explorador— en formato MS-DOS (hora local, precisión de dos segundos).
 */
export function crearZip(entradas: EntradaZip[], ahora = new Date()): Blob {
  const hora =
    ((ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1)) & 0xffff;
  const fecha =
    (((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate()) & 0xffff;

  const listos: Listo[] = [];
  let offset = 0;
  const partes: Uint8Array[] = [];

  for (const entrada of entradas) {
    const nombre = textoABytes(entrada.nombre);
    const datos = entrada.datos;
    const crc = crc32(datos);
    const cabecera = new Uint8Array(30 + nombre.length);
    const dv = new DataView(cabecera.buffer);
    dv.setUint32(0, firmaLocal, true);
    dv.setUint16(4, 20, true); // versión necesaria: 2.0
    dv.setUint16(6, 0x0800, true); // nombres en UTF-8
    dv.setUint16(8, 0, true); // método: guardado
    dv.setUint16(10, hora, true);
    dv.setUint16(12, fecha, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, datos.length, true);
    dv.setUint32(22, datos.length, true);
    dv.setUint16(26, nombre.length, true);
    dv.setUint16(28, 0, true);
    cabecera.set(nombre, 30);

    listos.push({ nombre, datos, crc, offset });
    partes.push(cabecera, datos);
    offset += cabecera.length + datos.length;
  }

  const centrales: Uint8Array[] = [];
  let largoCentral = 0;
  for (const l of listos) {
    const c = new Uint8Array(46 + l.nombre.length);
    const dv = new DataView(c.buffer);
    dv.setUint32(0, firmaCentral, true);
    dv.setUint16(4, 20, true); // versión que lo creó
    dv.setUint16(6, 20, true); // versión necesaria
    dv.setUint16(8, 0x0800, true);
    dv.setUint16(10, 0, true);
    dv.setUint16(12, hora, true);
    dv.setUint16(14, fecha, true);
    dv.setUint32(16, l.crc, true);
    dv.setUint32(20, l.datos.length, true);
    dv.setUint32(24, l.datos.length, true);
    dv.setUint16(28, l.nombre.length, true);
    dv.setUint16(30, 0, true);
    dv.setUint16(32, 0, true);
    dv.setUint16(34, 0, true);
    dv.setUint16(36, 0, true);
    dv.setUint32(38, 0, true);
    dv.setUint32(42, l.offset, true);
    c.set(l.nombre, 46);
    centrales.push(c);
    largoCentral += c.length;
  }

  const fin = new Uint8Array(22);
  const dv = new DataView(fin.buffer);
  dv.setUint32(0, firmaFin, true);
  dv.setUint16(4, 0, true);
  dv.setUint16(6, 0, true);
  dv.setUint16(8, listos.length, true);
  dv.setUint16(10, listos.length, true);
  dv.setUint32(12, largoCentral, true);
  dv.setUint32(16, offset, true);
  dv.setUint16(20, 0, true);

  /**
   * `Uint8Array` con el buffer genérico no entra en `BlobPart` con `lib.es2024`;
   * el contenido es el mismo, así que se pasa el buffer y su vista.
   */
  const trozos: BlobPart[] = [...partes, ...centrales, fin].map(
    (u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer,
  );
  return new Blob(trozos, { type: "application/zip" });
}

/** Cuántos bytes pesa el ZIP armado (para el aviso, sin volver a leer el blob). */
export const bytesDeEntradas = (entradas: EntradaZip[]): number =>
  entradas.reduce((n, e) => n + e.datos.length, 0);
