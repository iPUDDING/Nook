"use client";

/**
 * Frontera de error de la ruta (App Router).
 *
 * Existe además de `components/FronteraDeError.tsx` por una razón concreta: esa
 * frontera envuelve el árbol de la app, pero **no** cubre un fallo ocurrido en el
 * propio `AppShell` ni durante la hidratación de la página. Next atrapa esos casos
 * acá. Las dos pantallas son la misma (`PantallaDeRescate`) para que el usuario no
 * vea dos diseños distintos según dónde se rompió.
 */
import { useEffect } from "react";
import { PantallaDeRescate } from "@/components/FronteraDeError";

export default function ErrorDeRuta({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Nook: error de ruta", error);
  }, [error]);

  return <PantallaDeRescate error={error} info={error.digest ?? null} onReintentar={reset} />;
}
