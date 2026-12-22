# Reparación de GitHub Actions — 0.70.0

## Lo que muestra el log compartido

El job `pages / Export estático` compila durante 49 s y falla en
`actions/configure-pages@v6` con **Get Pages site failed / Not Found**. El job
`Deploy` aparece omitido porque depende del build fallido. Eso no es un error de
TypeScript ni del export estático: el repositorio no tiene el sitio Pages activado
(o su fuente no está configurada para GitHub Actions).

**Acción que requiere permisos del dueño/admin del repo:** en GitHub ir a
`Settings → Pages → Build and deployment → Source → GitHub Actions`. Además
corregí el tratamiento de `BASE_PATH` para que el export del repo `/Nook` prefije
los enlaces de metadata e íconos y el `scope`/`start_url` del manifiesto PWA; el
valor `.` ahora representa bien un sitio en la raíz de dominio. El workflow
ya tiene `pages: write` e `id-token: write`; `GITHUB_TOKEN` no puede crear/activar
por sí solo el sitio Pages. No agregué `enablement: true` sin un PAT/App token con
`administration:write` y `pages:write`, porque eso fallaría por permisos y no
solucionaría el origen. Luego de configurar Pages, re-ejecutar `pages`.

## Empaquetado Electron

Se reportó que electron-builder busca `GH_TOKEN` después de compilar en ciertos
jobs. En el checkout actual no existen jobs macOS ni Linux: `desktop.yml` sólo
compila Windows y `release.yml` compila Windows + web. La configuración sí puede
activar la detección de publicación implícita, por lo que el script Windows ahora
usa `electron-builder ... --publish never` tanto en `build:win` como en
`build:linux`. Esto separa **generar binarios** de **publicar un release**: no pide
GH_TOKEN; `release.yml` sube los artefactos con `softprops/action-gh-release` y su
`GITHUB_TOKEN` explícito por permisos.

## Diagnósticos Copilot que no corresponden a este árbol

Busqué los nombres `b40-pdfx.js`, `b39-pptx.js`, `b12-capture.js`,
`b12-fotos-app.js`, `c6-integracion.js`, así como dependencias o imports de
`pikepdf`, `python-pptx` / `pptx` y CSP propia. No existen en este checkout ni en
sus workflows. Tampoco hay jobs macOS/Linux en `.github/workflows/`. Por eso no
agregué paquetes Python ni una directiva `unsafe-eval`: no se puede validar que
sean parte de este commit y habilitar `unsafe-eval` sería una relajación de
seguridad injustificada. Para corregir esos errores hacen falta los logs/archivos
de ese workflow o confirmar que el branch destino es otro.

## Validación local

- `--publish never` es parte de `build:win` y `build:linux`, y queda cubierto por
  `scripts/verificar-publicacion.mjs`. Electron-builder confirma que `never` es
  una opción válida.
- `npx tsc --noEmit`: OK. `npm run lint`: 0 errores, 4 advertencias existentes.
  `npm run build:static`: OK tanto sin base path como con `BASE_PATH=/Nook`; el
  HTML enlaza `/Nook/manifest.webmanifest` y `/Nook/icono.svg`, y el manifiesto
  usa `/Nook/` en `scope`/`start_url`. La raíz para `BASE_PATH=.` también se
  corrigió.
- Regresión: **87/87 suites, 1.763/1.763 comprobaciones, 0 fallas**; salteadas
  `verificar-desktop.mjs` y `verificar-lockfile.mjs`. Ver `test-results/ultima-corrida.json`.
- `node scripts/verificar-publicacion.mjs`: 43/43 comprobaciones locales; la consulta
  de tags a GitHub se omitió por falta de red en esa ejecución. `git diff --check`: OK.
- El instalador Windows no se compiló en esta sesión; no se afirma un build de
  macOS/Linux, cuyos jobs/scripts no están en este checkout.
