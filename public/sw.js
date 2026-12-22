/*
 * Service worker de Nook: guarda el shell web y los recursos del mismo origen.
 * No intercepta ni almacena APIs ni datos del workspace; estos siguen en el
 * almacenamiento local que ya usa la app. Navegación: red primero, shell como
 * respaldo offline. Se arma desde registration.scope para admitir BASE_PATH.
 */
const VERSION = "nook-shell-v2";
const shellUrl = (archivo) => new URL(archivo, self.registration.scope).href;
const SHELL = ["./", "manifest.webmanifest", "icono.svg"].map(shellUrl);

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((clave) => clave.startsWith("nook-shell-") && clave !== VERSION).map((clave) => caches.delete(clave))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const solicitud = evento.request;
  const url = new URL(solicitud.url);
  if (solicitud.method !== "GET" || url.origin !== self.location.origin) return;

  if (solicitud.mode === "navigate") {
    evento.respondWith(
      caches.match(solicitud).then(async (guardado) => {
        if (guardado) return guardado;
        try {
          const respuesta = await fetch(solicitud);
          if (respuesta.ok) await (await caches.open(VERSION)).put(solicitud, respuesta.clone());
          return respuesta;
        } catch {
          return (await caches.match(shellUrl("./"))) || Response.error();
        }
      }),
    );
    return;
  }

  // Sólo cachea recursos estáticos; nunca intercepta /api ni datos del usuario.
  if (url.pathname.includes("/_next/static/") || /\.(?:css|js|svg|png|jpg|woff2?)$/i.test(url.pathname)) {
    evento.respondWith(
      caches.match(solicitud).then((guardado) => {
        const red = fetch(solicitud).then((respuesta) => {
          if (respuesta.ok) caches.open(VERSION).then((cache) => cache.put(solicitud, respuesta.clone()));
          return respuesta;
        });
        return guardado || red;
      }),
    );
  }
});
