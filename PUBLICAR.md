# Publicar Nook

Esta guía es la que sigue el día que hay que dejar la versión nueva en manos de
cualquiera. Son cuatro piezas y cada una tiene su disparador:

| Pieza | Dónde vive | Qué la dispara |
| --- | --- | --- |
| Demo web (probarla en el navegador) | GitHub Pages → `https://ipudding.github.io/Nook/` | push a `main` (workflow `pages`) |
| `.exe` de Windows + zip web | GitHub Releases → `/releases/latest` | push de un tag `v*` (workflow `release`) |
| Prueba de que compila | pestaña Actions (workflow `build`) | push a `main` o pull request |
| Artefactos sueltos sin release | Actions → `desktop` / `build` → Artifacts | cambios en `desktop/**`, `app/**`, etc. |

Los tres workflows aceptan la rama **`main`** (y de yapa `master`, por si el clon
local quedó con el nombre viejo). El repo se llama `iPUDDING/Nook`.

---

## Antes de empezar: el repo tiene que ser público

GitHub Pages y las Releases públicas **no funcionan en repos privados** con una
cuenta gratuita. Si `https://github.com/iPUDDING/Nook` te da 404 desde una
ventana de incógnito, el repo está privado: nadie va a poder ver la demo ni
bajar el `.exe`.

Settings → General → abajo de todo, *Danger Zone* → **Change repository
visibility** → *Change to public*. No hay secretos en el repo (se revisó: no hay
tokens, ni `.env`, ni binarios compilados versionados), así que el cambio es
seguro.

---

## Paso 1 — Subir los commits

Ver [`SUBIR-A-GITHUB.md`](./SUBIR-A-GITHUB.md) para el circuito completo con
GitHub Desktop. En corto:

1. Abrí el repo en GitHub Desktop.
2. *Fetch origin*, y si hay cambios: **Pull**.
3. Descomprimí el `nook-0.66.0-github.zip` que te entregué **fuera** de OneDrive
   o Dropbox (ahí se corrompe el `.git`).
4. Copiá el contenido del zip sobre tu carpeta local.
5. En GitHub Desktop: *Summary* = lo que dice el zip, **Commit to main**, **Push**.

Si venías con la rama `master`, esta entrega la renombra a `main`, que es la que
esperan los workflows:

```bash
git branch -m master main     # renombrar la rama local
git push -u origin main       # subirla y dejarla como principal
```

Después, en GitHub → Settings → Branches, cambiá la rama por defecto a `main`
(si quedó en `master`) y borrá `master` cuando todo esté verde.

---

## Paso 2 — Encender Pages (una sola vez en la vida del repo)

Settings → **Pages** → *Build and deployment*:

- **Source:** `GitHub Actions` (no "Deploy from a branch").

Eso es todo. El workflow `pages` compila el export estático con
`BASE_PATH=/Nook` (sale de `vars.BASE_PATH`, o del nombre del repo si esa
variable no está definida) y lo publica.

Cuando termina, la demo queda en:

```
https://ipudding.github.io/Nook/
```

Si el sitio aparece **sin estilos** (texto pelado), es que se publicó en la raíz
en vez de en `/Nook/`: definí la variable de repositorio `BASE_PATH = /Nook`
(Settings → Secrets and variables → Actions → *Variables* → New variable) y
volvé a correr el workflow con *Run workflow*.

---

## Paso 3 — Mirar que los checks hayan pasado

Pestaña **Actions**. Tenés que ver:

- **build** → el job `web` (tipos, build de producción, zip del sitio) y el job
  `e2e`, que corre **84 de las 85 suites** de `scripts/verificar-*.mjs` contra el
  sitio estático (las otras dos no tienen sentido ahí: `verificar-lockfile` pide el
  registro de npm y `verificar-desktop` pide la ruta de un binario compilado). No es una lista escrita a mano: `scripts/correr-suites.mjs` descubre
  las suites por nombre, así que una suite nueva entra en CI sola. Si una falla,
  el job queda rojo y en el log dice cuál y con qué checks.
- **pages** → *Export estático* y *Deploy*. Si *Deploy* falla con
  «Get Pages site failed», falta el Paso 2.

El primer `e2e` tarda bastante (85 suites, de a uno): dale tiempo, tiene
90 minutos de margen. Que el job `web` esté verde **no** alcanza — es el `e2e` el
que prueba la app.

---

## Paso 4 — Publicar la versión (el `.exe`)

El workflow `release` no corre con el push normal: espera un **tag** `v*`. Ese
tag es el número de versión que va a mostrar la Release, así que tiene que
coincidir con el `package.json` (`0.66.0`).

Con GitHub Desktop, sin tocar la terminal:

1. Pestaña **History**.
2. Clic derecho sobre el último commit → **Create Tag…**
3. Nombre: `v0.66.0` → *Create Tag*.
4. **Push origin** (aparece un botón nuevo para subir el tag).

Con terminal:

```bash
git tag v0.66.0
git push origin v0.66.0
```

Eso compila en Windows real (runner `windows-latest`) el portable y el
instalador, más el zip de la web, y los adjunta a la Release `v0.66.0` con
notas generadas automáticamente. Tarda unos 10–15 minutos.

> El `.exe` sale **sin firmar**: Windows SmartScreen avisa la primera vez
> (*Más información → Ejecutar de todas formas*). Está aclarado en las notas que
> el workflow escribe solo.

---

## Paso 5 — Dejar el repo presentable

En la página principal del repo, botón ⚙️ al lado de *About*:

- **Description:**
  `Clon local de Notion, offline y propio: notas, bases de datos, calendario y PDFs en un solo lugar. No contiene código de Notion.`
- **Website:** `https://ipudding.github.io/Nook/`
- **Topics:** `notion-alternative`, `nextjs`, `electron`, `offline-first`,
  `local-first`, `indexeddb`, `notes-app`, `markdown`, `pwa`, `spanish`

El `README.md` ya trae los badges apuntando a `iPUDDING/Nook`, el recuadro de
«Sin código de Notion» y los enlaces a la demo y a las Releases.

---

## Checklist para decir «está publicado»

- [ ] El repo se ve desde una ventana de incógnito (es público).
- [ ] `main` está subida y es la rama por defecto.
- [ ] Actions → `build` en verde, incluido el job `e2e` con sus 84 suites.
- [ ] `https://ipudding.github.io/Nook/` carga la app **con estilos**.
- [ ] En la demo se puede crear una página, escribir y recargar sin perder nada.
- [ ] Release `v0.66.0` publicada con `Nook-0.66.0-portable.exe`,
      `Nook-0.66.0-setup.exe` y `nook-web.zip`.
- [ ] El `.exe` descargado abre en Windows (aviso de SmartScreen aceptado).
- [ ] *About* con descripción, website y topics.

---

## Qué no pude verificar yo

Transparencia, porque la entrega se audita:

- **No ejecuté los workflows en GitHub.** Desde este entorno no hay acceso al
  repo (no existe conector de GitHub y el repo es privado para visitantes
  anónimos). Lo que sí hice: validar que los cuatro YAML parsean, comprobar que
  cada `uses:` apunta a una versión que existe hoy (checkout v7, setup-node v7,
  upload-artifact v7, download-artifact v8, configure-pages v6, deploy-pages v5,
  upload-pages-artifact v5, action-gh-release v3) y que los inputs que usan
  existen en esas versiones.
- **El `.exe` lo compilé en Linux** con `electron-builder --win` y sin wine: el
  binario queda igual, pero no lo abrí en Windows. El `.exe` que publica
  `release` lo compila Windows de verdad.
- **Las 84 suites de navegador las corrí localmente** contra el export estático (`out/`) el
  2026-11-26; el resultado del barrido está en esta misma entrega. Puede haber
  diferencias con el runner de GitHub (otra versión de Chromium, otra memoria).
- **Pages con `BASE_PATH=/Nook`**: verifiqué que el build genera las rutas
  `/Nook/_next/...`; no vi el sitio servido desde `ipudding.github.io`.
