"use client";

import { useEffect } from "react";

/** Registra el worker sólo en producción y deriva el scope del manifiesto. */
export default function RegistroServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    // El manifiesto ya recibe el prefijo de basePath en GitHub Pages; usarlo
    // evita registrar el worker en la raíz equivocada del dominio.
    const manifiesto = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const rutaManifiesto = manifiesto ? new URL(manifiesto.href).pathname : "/manifest.webmanifest";
    const prefijo = rutaManifiesto.replace(/\/manifest\.webmanifest$/, "");
    const rutaWorker = prefijo ? `${prefijo}/sw.js` : "/sw.js";
    const scope = prefijo ? `${prefijo}/` : "/";

    navigator.serviceWorker.register(rutaWorker, { scope }).catch((error: unknown) => {
      // El uso principal sigue funcionando en línea si el navegador no permite
      // instalar el worker; no se oculta el problema en la consola.
      console.warn("Nook: no se pudo activar el modo offline.", error);
    });
  }, []);

  return null;
}
