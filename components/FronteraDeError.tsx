"use client";

/**
 * Frontera de error: lo último que se interpone entre un fallo de render y una
 * pantalla blanca.
 *
 * Por qué existe: hasta la 0.67.0, un error de render (un dato raro en el
 * workspace, un `undefined` que se cuela, un componente que asume una propiedad
 * que ya no está) desmontaba el árbol completo y dejaba al usuario frente a una
 * página en blanco, sin mensaje y **sin forma de sacar su trabajo de ahí**. El
 * workspace sigue estando en `localStorage`, pero si la app no dibuja nada, el
 * usuario no tiene cómo exportarlo.
 *
 * Qué hace, en este orden:
 *  1. muestra qué pasó (mensaje y, si se puede, el componente);
 *  2. ofrece **descargar el respaldo** sin depender de que la app funcione;
 *  3. ofrece reintentar sin recargar (por si fue un dato pasajero);
 *  4. deja el detalle para copiar y pegar en un reporte.
 *
 * No manda nada a ningún lado: esto es una app sin red y la consola es el único
 * registro (igual que el resto de los errores).
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import { payloadActual } from "@/lib/backups";
import { copiarTexto, dayKey, downloadFile } from "@/lib/utils";

type Props = { children: ReactNode };
type Estado = { error: Error | null; info: string | null };

/** clave de `localStorage` que usa la suite de verificación para forzar un fallo */
export const CLAVE_ROMPER = "nook-romper-render";

export default class FronteraDeError extends Component<Props, Estado> {
  state: Estado = { error: null, info: null };

  static getDerivedStateFromError(error: Error): Partial<Estado> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Sin telemetría: la consola es el único registro, y sólo si alguien la abre.
    console.error("Nook: error de render", error, info.componentStack);
    this.setState({ info: info.componentStack ?? null });
  }

  private reintentar = () => this.setState({ error: null, info: null });

  render() {
    if (this.state.error) {
      return (
        <PantallaDeRescate
          error={this.state.error}
          info={this.state.info}
          onReintentar={this.reintentar}
        />
      );
    }
    return this.props.children;
  }
}

/**
 * Gancho de prueba: si `localStorage["nook-romper-render"] === "1"`, este
 * componente revienta al dibujarse. Es la única forma honesta de comprobar que
 * la frontera de error hace lo que dice sin esperar a que aparezca un bug real.
 * Nunca se activa solo: alguien tiene que escribir esa clave a mano o desde una
 * suite (mismo espíritu que `window.__nookStore`).
 */
export function GanchoDePruebaDeError() {
  if (typeof window !== "undefined" && window.localStorage.getItem(CLAVE_ROMPER) === "1") {
    throw new Error("Fallo de prueba pedido por la suite de verificación");
  }
  return null;
}

/** La pantalla que se ve cuando algo se rompió. La usan la frontera y `app/error.tsx`. */
export function PantallaDeRescate({
  error,
  info,
  onReintentar,
}: {
  error: Error;
  info?: string | null;
  onReintentar: () => void;
}) {
  const descargar = () => {
    try {
      const cuerpo = { ...payloadActual(), rescatadoTrasError: true };
      downloadFile(
        `nook-respaldo-error-${dayKey()}.json`,
        new Blob([JSON.stringify(cuerpo, null, 2)], { type: "application/json;charset=utf-8" }),
      );
    } catch (e) {
      // Si ni el respaldo se puede armar, el error tiene que verse: es el único
      // dato que le queda al usuario para pedir ayuda.
      console.error("Nook: no se pudo armar el respaldo de rescate", e);
      alert("No se pudo armar el respaldo. Copiá el detalle del error antes de recargar.");
    }
  };

  const detalle = [error?.message ?? String(error), info ?? ""].filter(Boolean).join("\n\n");

  return (
    <main
      role="alert"
      data-pantalla-rescate
      className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col justify-center gap-4 px-6 py-10 text-fg"
    >
      <h1 className="text-[22px] font-semibold">Algo se rompió al dibujar la página</h1>
      <p className="text-[13px] leading-relaxed text-fg/70">
        Tu trabajo <strong>sigue guardado</strong>: el workspace vive en este navegador. Antes de
        recargar, bajá una copia por si el problema se repite al volver a abrir.
      </p>

      <div className="rounded-[6px] border border-line bg-fg/[0.03] p-3">
        <p className="text-[12px] font-medium text-fg/80">Detalle</p>
        <pre
          data-detalle-error
          className="mt-1 max-h-[160px] overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-fg-tenue"
        >
          {detalle || "Sin mensaje"}
        </pre>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-rescate-respaldo
          onClick={descargar}
          className="rounded-[4px] bg-fg px-3 py-2 text-[13px] font-medium text-bg hover:opacity-90"
        >
          Descargar mi respaldo
        </button>
        <button
          type="button"
          data-rescate-reintentar
          onClick={onReintentar}
          className="rounded-[4px] border border-line px-3 py-2 text-[13px] hover:bg-fg/[0.05]"
        >
          Reintentar
        </button>
        <button
          type="button"
          data-rescate-copiar
          onClick={() => void copiarTexto(detalle)}
          className="rounded-[4px] border border-line px-3 py-2 text-[13px] hover:bg-fg/[0.05]"
        >
          Copiar el detalle
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-[4px] border border-line px-3 py-2 text-[13px] hover:bg-fg/[0.05]"
        >
          Recargar la app
        </button>
      </div>

      <p className="text-[12px] leading-relaxed text-fg-tenue">
        El respaldo baja el texto y las propiedades de tus páginas. Los adjuntos (imágenes y PDFs)
        viven aparte en el almacenamiento del navegador y no se incluyen acá.
      </p>
    </main>
  );
}
