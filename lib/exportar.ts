/**
 * El ZIP del workspace (informe #59).
 *
 * Un archivo con todo: las páginas en Markdown —que es lo que se lee en cualquier
 * lado y lo que se versiona sin dramas—, el respaldo JSON para volver a importar
 * tal cual, un índice y los adjuntos como archivos de verdad.
 *
 * Se arma en el navegador con `lib/zip.ts`: nada sale del equipo. Es la diferencia
 * con «Exportar todo (HTML)», que da **una** página larga: acá cada nota es un
 * archivo y el workspace entero se abre como carpeta.
 */
import { pageToMarkdown, resolverSincronizados } from "./markdown";
import { visibleBlocks } from "./utils";
import { nombresDe } from "./media";
import { base64ABytes, crearZip, nombreSeguro, textoABytes, type EntradaZip } from "./zip";
import { blobToBase64, pickEmbeddable, readBlob } from "./files";
import type { FileMeta, Page } from "./types";

export interface OpcionesZip {
  /** todas las páginas, incluidas las de la papelera: se filtran acá */
  pages: Record<string, Page>;
  files: FileMeta[];
  /** respaldo tal como viaja en un JSON (`payloadActual()` en `lib/backups.ts`) */
  respaldo: unknown;
  /** fecha para el ZIP; se inyecta para poder probarlo */
  ahora?: Date;
}

/** Lo que se sabe de un ZIP armado, para poder avisarlo en pantalla. */
export interface ResultadoZip {
  blob: Blob;
  nombre: string;
  paginas: number;
  adjuntos: number;
  /** adjuntos que quedaron afuera por tamaño: se nombran, no se esconden */
  fuera: string[];
}

/** Ruta de una página dentro del ZIP, con número para conservar el orden. */
const rutaPagina = (n: number, titulo: string, reservados: Set<string>) =>
  `paginas/${String(n).padStart(3, "0")}-${nombreSeguro(titulo || "sin titulo", reservados)}.md`;

/**
 * Arma todas las entradas del ZIP y lo devuelve listo para descargar.
 *
 * Los adjuntos se leen del almacén de blobs (IndexedDB) con el mismo presupuesto
 * que el respaldo: los que no entran se listan en `fuera` en vez de desaparecer en
 * silencio.
 */
export async function zipDelWorkspace({ pages, files, respaldo, ahora }: OpcionesZip): Promise<ResultadoZip> {
  const lista = Object.values(pages)
    .filter((p) => !p.trashed)
    .sort((a, b) => a.createdAt - b.createdAt);

  const entradas: EntradaZip[] = [];
  const reservados = new Set<string>();
  const sincronizado = resolverSincronizados(pages);

  const indice: string[] = ["# Nook — índice del workspace", ""];
  indice.push(`${lista.length} página(s). Cada nota está en \`paginas/\`, en Markdown.`, "");

  lista.forEach((page, i) => {
    const bloques = visibleBlocks(page.blocks);
    const md = pageToMarkdown(page.title, bloques, { nombres: nombresDe(bloques, files), sincronizado });
    const ruta = rutaPagina(i + 1, page.title, reservados);
    entradas.push({ nombre: ruta, datos: textoABytes(md) });
    indice.push(`${i + 1}. [${page.title || "Sin título"}](${ruta})`);
  });

  indice.push("", "El respaldo completo —lo que se vuelve a importar con «Importar respaldo»— está en `nook-workspace.json`.", "");
  entradas.push({ nombre: "indice.md", datos: textoABytes(indice.join("\n")) });

  const json = JSON.stringify(respaldo, null, 2);
  entradas.push({ nombre: "nook-workspace.json", datos: textoABytes(json) });

  /* ------------------------------- adjuntos ------------------------------- */
  const { dentro, fuera } = pickEmbeddable(files);
  const nombresUsados = new Set<string>();
  let adjuntos = 0;
  for (const file of dentro) {
    const leido = await readBlob(file.id);
    if (!leido.ok || !leido.value) {
      fuera.push(file);
      continue;
    }
    try {
      const b64 = await blobToBase64(leido.value);
      entradas.push({
        nombre: `adjuntos/${nombreSeguro(file.name, nombresUsados)}`,
        datos: base64ABytes(b64),
      });
      adjuntos += 1;
    } catch {
      fuera.push(file);
    }
  }

  const hoy = ahora ?? new Date();
  const blob = crearZip(entradas, hoy);
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return {
    blob,
    nombre: `nook-workspace-${fecha}.zip`,
    paginas: lista.length,
    adjuntos,
    fuera: fuera.map((f) => f.name),
  };
}
