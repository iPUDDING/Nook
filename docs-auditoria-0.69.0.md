# Ola 53 — instalación web y revisión de preparación

## Implementado

- `public/sw.js`: service worker de mismo origen, con actualización versionada,
  caché del shell, navegación cache-first y fallback offline. Sólo guarda shell y
  recursos estáticos; **no intercepta `/api` ni guarda contenido del workspace**.
- `components/RegistroServiceWorker.tsx`: registro en producción y scope derivado
  del manifiesto para soportar `BASE_PATH`.
- `.github/workflows/ci.yml`: axe-core queda como paso explícito después del runner;
  además de que `verificar-accesibilidad.mjs` ya es parte de las suites.

## Qué pasó al verificar

- `npx tsc --noEmit`: ✅.
- `npm run lint`: ✅ 0 errores, 4 warnings previos de dependencias de hooks.
- `node --check public/sw.js`: ✅ sintaxis.
- `npm run build:static`: ✅; worker exportado en `out/sw.js`.
- En Chromium, el worker se registra, queda activo y almacena el shell de inicio
  (9.219 bytes), manifiesto e ícono. Sin embargo, la prueba de navegación con
  `context.setOffline(true)` devuelve documento vacío aunque la página aparece
  controlada. **No doy el modo offline como verificado**: falta reproducir en un
  navegador real / ajustar el harness de Playwright antes de anunciarlo como listo.

## Límites / calidad de entrega

- Esta ola no arregla los controles táctiles menores a 24 px.
- No se hizo push ni publicación. No se generó instalador.
- No afirmar “sin bugs”: ninguna batería finita demuestra ausencia total de bugs.
  La primera regresión 0.69.0 dio 86/87 por una espera `networkidle` que dejó de
  ser válida con la actividad de fondo del worker. Cambié esa comprobación a
  `domcontentloaded` y la verifiqué aislada: 26/26. La regresión final cerró **87/87 suites y 1.760/1.760 comprobaciones, 0 fallas**
  (2 suites omitidas: `verificar-desktop.mjs`, `verificar-lockfile.mjs`).
- Versión de trabajo: 0.69.0, alineada en ambos paquetes y lockfiles.
