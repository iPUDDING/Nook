"use client";

/**
 * Visor de un archivo adjunto.
 *
 * El contenido se lee de IndexedDB al abrir (no se guarda en el estado) y se
 * envuelve en un `blob:` URL que se **revoca al cerrar**: sin eso, abrir y cerrar
 * cincuenta imágenes deja cincuenta blobs retenidos en memoria y el `.exe`
 * empieza a engordar sin motivo visible.
 *
 * Los tipos que el navegador no sabe dibujar (un `.zip`, un `.dwg`) no se
 * muestran a medias: se ofrece descargarlos, que es lo honesto.
 */

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { Shell } from "./Modals";
import { useStore } from "@/lib/store";
import { fileKind, formatBytes, readBlob, saveBlob } from "@/lib/files";
import { markdownToBlocks, pageToHtml } from "@/lib/markdown";
import { uid } from "@/lib/utils";
import { cx, downloadFile } from "@/lib/utils";
import { safeFileName } from "@/lib/files";
import type { FileMeta } from "@/lib/types";

export default function FilePreview({
  fileId,
  onClose,
}: {
  fileId: string | null;
  onClose: () => void;
}) {
  const file = useStore((s) => (fileId ? s.files.find((f) => f.id === fileId) ?? null : null));
  const deleteFile = useStore((s) => s.deleteFile);
  // ojo: los hooks van antes del `return null` de abajo; llamarlos después
  // rompe el orden de hooks en cuanto el archivo se borra o cambia
  const setFileSize = useStore((s) => s.setFileSize);

  const [url, setUrl] = useState<string | null>(null);
  /** zoom del visor de imágenes, en porcentaje (imágenes nomás: el PDF trae el suyo) */
  const [zoom, setZoom] = useState(100);
  const [texto, setTexto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** sube cada vez que se reescribe el blob: obliga a releerlo del almacenamiento */
  const [recarga, setRecarga] = useState(0);
  /** recorte en curso, en fracciones 0–1 del tamaño dibujado */
  const [recorte, setRecorte] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [recortando, setRecortando] = useState(false);
  const lienzo = useRef<HTMLDivElement | null>(null);
  /** punto donde arrancó el arrastre del recorte (fracciones del dibujo) */
  const anclaRecorte = useRef<{ x: number; y: number } | null>(null);
  /** hay un arrastre en curso: el movimiento suelto del mouse no debe redibujar */
  const arrastrando = useRef(false);

  /**
   * Escape cierra el visor.
   *
   * Los overlays del store los cierra `AppShell`, pero este vive en estado local
   * de cada componente y se quedaba abierto tapando la carpeta: el mismo tipo de
   * bug que ya se había corregido en los modales.
   */
  useEffect(() => {
    if (!fileId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fileId, onClose]);

  const kind = file ? fileKind(file.mime, file.name) : "other";

  // cada archivo arranca al 100 %
  useEffect(() => {
    setZoom(100);
  }, [fileId]);

  /**
   * Ctrl/⌘ + rueda agranda la imagen. El listener es nativo y no pasivo para
   * poder frenar el zoom de la ventana; sin modificador, la rueda desplaza.
   */
  useEffect(() => {
    if (kind !== "image") return;
    let ultimo = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const destino = e.target as HTMLElement | null;
      // atributo propio del visor: con el `data-zoom-scope` de la página, el
      // Ctrl+rueda sobre una imagen agrandaba también la página de atrás
      if (!destino?.closest?.("[data-img-zoom-scope]")) return;
      e.preventDefault();
      const ahora = Date.now();
      if (ahora - ultimo < 90) return;
      ultimo = ahora;
      setZoom((z) => Math.min(400, Math.max(25, z + (e.deltaY < 0 ? 25 : -25))));
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [kind]);

  useEffect(() => {
    let revocar: string | null = null;
    let vivo = true;

    setUrl(null);
    setTexto(null);
    setError(null);
    if (!file) return;

    void (async () => {
      const leido = await readBlob(file.id);
      if (!vivo) return;
      if (!leido.ok || !leido.value) {
        setError("El contenido de este archivo no está disponible en este equipo.");
        return;
      }

      const blob = leido.value;
      const tipo = fileKind(file.mime, file.name);
      // Markdown, CSV, JSON y código se leen como texto y se dibujan distinto:
      // el corte de 1 MB evita colgar el visor con un log de 200 MB
      if (tipo === "text" || tipo === "markdown" || tipo === "table" || tipo === "json" || tipo === "code") {
        const recorte = blob.slice(0, 1024 * 1024);
        setTexto(await recorte.text());
        return;
      }
      if (tipo === "image" || tipo === "pdf" || tipo === "video" || tipo === "audio") {
        revocar = URL.createObjectURL(blob);
        setUrl(revocar);
      }
    })();

    return () => {
      vivo = false;
      if (revocar) URL.revokeObjectURL(revocar);
    };
  }, [file, recarga]);

  if (!fileId || !file) return null;

  /** Markdown → documento HTML autocontenido, dibujado en un iframe sin scripts. */
  const htmlMarkdown = (() => {
    if (kind !== "markdown" || texto === null) return null;
    const blocks = markdownToBlocks(texto, () => uid("md"));
    return pageToHtml(file.name.replace(/\.[^.]+$/, ""), blocks);
  })();

  /** CSV/TSV → matriz de celdas, respetando las comillas dobles del formato. */
  const filasTabla = (() => {
    if (kind !== "table" || texto === null) return null;
    const separador = /\.tsv$/i.test(file.name) ? "\t" : ",";
    const filas: string[][] = [];
    let campo = "";
    let fila: string[] = [];
    let entreComillas = false;
    const empujarCampo = () => {
      fila.push(campo);
      campo = "";
    };
    const empujarFila = () => {
      empujarCampo();
      // una fila vacía al final (salto de línea suelto) no es una fila
      if (fila.some((c) => c.trim() !== "")) filas.push(fila);
      fila = [];
    };
    for (let i = 0; i < texto.length; i += 1) {
      const c = texto[i];
      if (entreComillas) {
        if (c === '"' && texto[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else if (c === '"') {
          entreComillas = false;
        } else {
          campo += c;
        }
        continue;
      }
      if (c === '"') entreComillas = true;
      else if (c === separador) empujarCampo();
      else if (c === "\n") empujarFila();
      else if (c !== "\r") campo += c;
    }
    empujarFila();
    return filas.slice(0, 500);
  })();

  /** JSON → texto indentado; si no es JSON válido se muestra tal cual. */
  const jsonBonito = (() => {
    if (kind !== "json" || texto === null) return "";
    try {
      return JSON.stringify(JSON.parse(texto), null, 2);
    } catch {
      return texto;
    }
  })();


  const descargar = async () => {
    const leido = await readBlob(file.id);
    if (!leido.ok || !leido.value) {
      setError("No se pudo leer el archivo desde el almacenamiento.");
      return;
    }
    // el nombre viene del disco del usuario: un «a/b.txt» o un «CON.txt»
    // no se puede guardar en Windows
    downloadFile(safeFileName(file.name), leido.value);
  };

  /**
   * Reescribe la imagen: rota, espeja o recorta y guarda el resultado.
   *
   * Se hace con `<canvas>` (API del navegador, cero dependencias) y se vuelve a
   * guardar **el mismo id**, así que el archivo del workspace, el respaldo y los
   * enlaces que lo apuntan siguen valiendo. El tamaño en los metadatos se
   * actualiza porque si no el listado mostraría el peso viejo.
   */
  const editarImagen = async (
    modo: "izq" | "der" | "espejo" | "recorte",
    caja?: { x: number; y: number; w: number; h: number },
  ) => {
    if (!url || !file) return;
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      setError("No se pudo preparar la imagen para editarla.");
      return;
    }

    const anchoOriginal = img.naturalWidth;
    const altoOriginal = img.naturalHeight;
    // el recorte se guarda en fracciones: no depende del zoom ni del tamaño de ventana
    const sx = caja ? Math.round(caja.x * anchoOriginal) : 0;
    const sy = caja ? Math.round(caja.y * altoOriginal) : 0;
    const sw = caja ? Math.max(1, Math.round(caja.w * anchoOriginal)) : anchoOriginal;
    const sh = caja ? Math.max(1, Math.round(caja.h * altoOriginal)) : altoOriginal;

    const gira = modo === "izq" || modo === "der";
    const canvas = document.createElement("canvas");
    canvas.width = gira ? sh : sw;
    canvas.height = gira ? sw : sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Este navegador no permite editar imágenes.");
      return;
    }
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (modo === "izq") ctx.rotate(-Math.PI / 2);
    if (modo === "der") ctx.rotate(Math.PI / 2);
    if (modo === "espejo") ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

    const tipo = /^image\/(png|jpeg|webp)$/.test(file.mime) ? file.mime : "image/png";
    const nuevo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, tipo, 0.92));
    if (!nuevo) {
      setError("No se pudo generar la imagen editada.");
      return;
    }

    const guardado = await saveBlob(file.id, nuevo);
    if (!guardado.ok) {
      setError("No se pudo guardar la imagen editada.");
      return;
    }
    setFileSize(file.id, nuevo.size);
    setRecorte(null);
    setRecortando(false);
    setRecarga((n) => n + 1);
  };

  /**
   * Arrastre sobre la imagen para marcar el recorte, en fracciones del dibujo.
   *
   * El punto donde se apretó se guarda aparte (`anclaRecorte`) y **no se mueve**:
   * el rectángulo se calcula siempre contra él. Calculándolo contra el rectángulo
   * anterior, arrastrar hacia arriba o hacia la izquierda dejaba una franja
   * mínima en vez del área marcada, porque el ancla se corría con el puntero.
   *
   * `arrastrando` separa además el gesto del simple movimiento del mouse: sin
   * eso, al soltar el botón la caja seguía redibujándose cada vez que el cursor
   * pasaba por encima y el recorte elegido se perdía.
   */
  const empezarRecorte = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!recortando) return;
    const caja = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width));
    const y = Math.min(1, Math.max(0, (e.clientY - caja.top) / caja.height));
    anclaRecorte.current = { x, y };
    arrastrando.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setRecorte({ x, y, w: 0, h: 0 });
  };

  const moverRecorte = (e: React.PointerEvent<HTMLDivElement>) => {
    const ancla = anclaRecorte.current;
    if (!recortando || !arrastrando.current || !ancla) return;
    const caja = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width));
    const y = Math.min(1, Math.max(0, (e.clientY - caja.top) / caja.height));
    setRecorte({
      x: Math.min(ancla.x, x),
      y: Math.min(ancla.y, y),
      w: Math.abs(x - ancla.x),
      h: Math.abs(y - ancla.y),
    });
  };

  const soltarRecorte = () => {
    arrastrando.current = false;
    anclaRecorte.current = null;
  };

  return (
    <Shell
      title={file.name}
      subtitle={`${formatBytes(file.size)} · ${file.mime || "tipo desconocido"}`}
      onClose={onClose}
      width={kind === "image" || kind === "pdf" || kind === "markdown" || kind === "table" || kind === "code" ? 880 : 640}
    >
      <div className="flex flex-wrap items-center gap-2 pb-3">
        {kind === "image" && (
          <div
            data-img-zoom
            data-img-zoom-value={zoom}
            className="flex h-[30px] items-center rounded-[5px] border border-line text-[12.5px]"
          >
            <button
              type="button"
              data-img-zoom-out
              aria-label="Alejar la imagen"
              onClick={() => setZoom((z) => Math.max(25, z - 25))}
              className="flex h-full w-[26px] items-center justify-center text-fg-tenue hover:bg-surface-hover"
            >
              <Icon name="minus" size={13} />
            </button>
            <span className="w-[46px] text-center tabular-nums text-fg/70">{zoom}%</span>
            <button
              type="button"
              data-img-zoom-in
              aria-label="Acercar la imagen"
              onClick={() => setZoom((z) => Math.min(400, z + 25))}
              className="flex h-full w-[26px] items-center justify-center text-fg-tenue hover:bg-surface-hover"
            >
              <Icon name="plus" size={13} />
            </button>
          </div>
        )}
        {kind === "image" && (
          <div className="flex h-[30px] items-center overflow-hidden rounded-[5px] border border-line text-[12.5px]">
            <button
              type="button"
              data-img-rotate-left
              aria-label="Girar a la izquierda"
              onClick={() => void editarImagen("izq")}
              className="flex h-full w-[30px] items-center justify-center text-fg-tenue hover:bg-surface-hover"
              title="Girar a la izquierda"
            >
              <Icon name="rotate-left" size={14} />
            </button>
            <button
              type="button"
              data-img-rotate-right
              aria-label="Girar a la derecha"
              onClick={() => void editarImagen("der")}
              className="flex h-full w-[30px] items-center justify-center text-fg-tenue hover:bg-surface-hover"
              title="Girar a la derecha"
            >
              <Icon name="rotate-right" size={14} />
            </button>
            <button
              type="button"
              data-img-flip
              aria-label="Espejar"
              onClick={() => void editarImagen("espejo")}
              className="flex h-full w-[30px] items-center justify-center text-fg-tenue hover:bg-surface-hover"
              title="Espejar horizontalmente"
            >
              <Icon name="flip" size={14} />
            </button>
            <button
              type="button"
              data-img-crop
              aria-pressed={recortando}
              aria-label="Recortar"
              onClick={() => {
                setRecortando((v) => !v);
                setRecorte(null);
                soltarRecorte();
              }}
              className={cx(
                "flex h-full items-center gap-1 px-2 text-[12.5px]",
                recortando ? "bg-accent/12 text-accent" : "text-fg-tenue hover:bg-surface-hover",
              )}
              title="Recortar: arrastrá sobre la imagen"
            >
              <Icon name="crop" size={14} />
              Recortar
            </button>
            {recortando && recorte && recorte.w > 0.02 && recorte.h > 0.02 && (
              <button
                type="button"
                data-img-crop-apply
                onClick={() => void editarImagen("recorte", recorte)}
                className="flex h-full items-center bg-accent px-2 text-[12.5px] font-medium text-white"
              >
                Aplicar
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => void descargar()}
          className="flex h-[30px] items-center gap-1.5 rounded-[5px] border border-line px-2.5 text-[12.5px] text-fg/80 hover:bg-surface-hover"
        >
          <Icon name="download" size={14} />
          Descargar
        </button>
        <button
          type="button"
          onClick={() => {
            if (!window.confirm(`¿Eliminar «${file.name}»? No se puede deshacer.`)) return;
            void deleteFile(file.id);
            onClose();
          }}
          className="flex h-[30px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12.5px] text-fg-tenue hover:bg-surface-hover hover:text-[#eb5757]"
        >
          <Icon name="trash" size={14} />
          Eliminar
        </button>
      </div>

      {error ? (
        <p className="rounded-[6px] bg-[#eb5757]/10 px-3 py-4 text-[13px] text-[#eb5757]">{error}</p>
      ) : kind === "image" && url ? (
        <div
          data-img-zoom-scope
          data-zoom-propio
          className="max-h-[62vh] overflow-auto rounded-[6px] bg-surface-hover/40 p-1"
        >
          {/* la imagen crece por ancho: así el contenedor desplaza en las dos direcciones */}
          <div
            ref={lienzo}
            // el zoom se aplica al contenedor y la imagen lo llena: así la caja
            // que se mide para recortar es exactamente la imagen que se ve
            style={{ width: `${zoom}%` }}
            className={cx("relative block", recortando && "cursor-crosshair select-none")}
            onPointerDown={empezarRecorte}
            onPointerMove={moverRecorte}
            onPointerUp={soltarRecorte}
            onPointerCancel={soltarRecorte}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              data-vista-imagen
              src={url}
              alt={file.name}
              draggable={false}
              style={{ maxWidth: "none" }}
              className="block w-full rounded-[6px]"
            />
            {recortando && recorte && (
              <span
                data-img-crop-box
                className="pointer-events-none absolute border border-accent bg-accent/15"
                style={{
                  left: `${recorte.x * 100}%`,
                  top: `${recorte.y * 100}%`,
                  width: `${recorte.w * 100}%`,
                  height: `${recorte.h * 100}%`,
                }}
              />
            )}
          </div>
        </div>
      ) : kind === "pdf" && url ? (
        /**
         * El visor grande del PDF (ola 50). `data-vista-pdf` para poder probarlo y
         * para que el bloque del documento sepa que hay un visor más cómodo: en la
         * app de escritorio no se puede abrir una pestaña nueva con un `blob:`
         * (Electron bloquea esa navegación), así que «abrir en grande» es esto.
         */
        <iframe
          data-vista-pdf
          src={url}
          title={file.name}
          className="h-[70vh] w-full rounded-[6px] border border-line bg-white"
        />
      ) : kind === "video" && url ? (
        <video src={url} controls className="max-h-[62vh] w-full rounded-[6px]" />
      ) : kind === "audio" && url ? (
        <audio src={url} controls className="w-full" />
      ) : kind === "markdown" && htmlMarkdown ? (
        <iframe
          data-vista-markdown
          title={file.name}
          // sin scripts ni mismo origen: el Markdown de un archivo ajeno no puede
          // ejecutar nada dentro de la app
          sandbox=""
          srcDoc={htmlMarkdown}
          className="h-[62vh] w-full rounded-[6px] border border-line bg-white"
        />
      ) : kind === "table" && filasTabla ? (
        <div data-vista-tabla className="max-h-[62vh] overflow-auto rounded-[6px] border border-line">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-surface-hover">
              <tr>
                {(filasTabla[0] ?? []).map((celda, i) => (
                  <th
                    key={i}
                    className="border-b border-line px-2 py-1.5 text-left font-medium text-fg/75"
                  >
                    {celda}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filasTabla.slice(1).map((fila, f) => (
                <tr key={f} className="odd:bg-surface-hover/30">
                  {fila.map((celda, c) => (
                    <td key={c} className="border-b border-line/60 px-2 py-1 text-fg/80">
                      {celda}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : kind === "json" && texto !== null ? (
        <pre
          data-vista-json
          className="max-h-[58vh] overflow-auto rounded-[6px] bg-surface-hover p-3 text-[12.5px] leading-relaxed text-fg/80"
        >
          {jsonBonito}
        </pre>
      ) : kind === "code" && texto !== null ? (
        <div
          data-vista-codigo
          className="max-h-[58vh] overflow-auto rounded-[6px] bg-surface-hover p-3 font-mono text-[12.5px] leading-[1.55] text-fg/80"
        >
          {texto.replace(/\n$/, "").split("\n").slice(0, 3000).map((linea, i) => (
            <div key={i} className="flex">
              <span className="w-[42px] shrink-0 select-none pr-3 text-right text-fg/25">
                {i + 1}
              </span>
              <span className="whitespace-pre-wrap break-words">{linea || " "}</span>
            </div>
          ))}
        </div>
      ) : kind === "office" ? (
        <p className="rounded-[6px] bg-surface-hover px-3 py-6 text-center text-[13px] text-fg-tenue">
          Los documentos de oficina ({file.name.split(".").pop()?.toUpperCase()}) se abren con tu
          programa: descargalos con el botón de arriba. Nook no los convierte para no mostrarlos
          a medias.
        </p>
      ) : kind === "text" && texto !== null ? (
        <pre className="max-h-[58vh] overflow-auto whitespace-pre-wrap rounded-[6px] bg-surface-hover p-3 text-[12.5px] leading-relaxed text-fg/80">
          {texto}
        </pre>
      ) : (
        <p className={cx("rounded-[6px] bg-surface-hover px-3 py-6 text-center text-[13px] text-fg-tenue")}>
          Este tipo de archivo no se puede mostrar acá. Descargalo para abrirlo con tu programa.
        </p>
      )}
    </Shell>
  );
}

export type { FileMeta };
