# Changelog

Todas las versiones notables del proyecto. Formato basado en
[Keep a Changelog](https://keepachangelog.com/es/1.1.0/) y
[versionado semántico](https://semver.org/lang/es/).

## [0.70.0] — 2026-11-26

Ola 54: **reparación del empaquetado y diagnóstico Pages**.

- electron-builder usa `--publish never` al generar binarios Windows y Linux:
  compilar no inicia una publicación implícita ni requiere `GH_TOKEN`.
- El export de Pages con `/Nook` prefija metadata e íconos; `manifest.webmanifest`
  ahora tiene `scope`, `start_url` e ícono bajo la ruta del proyecto. `BASE_PATH=.`
  se interpreta como raíz de dominio, no como `/.`.
- La suite de publicación protege esta decisión para que no se pierda en un cambio
  futuro.
- El 404 de `configure-pages` requiere habilitar Pages en Settings como admin; no
  se agregó una auto-habilitación con token de permisos elevados.
- Los errores Python/macOS/Linux/CSP que mencionó Copilot no existen en el árbol y
  workflows de este checkout; ver `docs/reparacion-github-actions-0.70.0.md`.

## [0.69.0] — 2026-11-26

Ola 53: service worker inicial y barrera explícita de axe en CI.

- `public/sw.js` + `components/RegistroServiceWorker.tsx`: registro del worker y caché del shell/recursos estáticos; no guarda datos del workspace ni intercepta APIs.
- `.github/workflows/ci.yml`: axe-core queda como paso explícito además del runner auto-descubierto.
- Límite declarado: el worker se instala y almacena el shell, pero la navegación sin red no pasó la prueba Playwright y **offline no se anuncia como terminado**. Ver `docs-auditoria-0.69.0.md`.

## [0.68.0] — 2026-11-26

Olas 51–52: calidad, accesibilidad, base de datos grande y metadatos honestos.

- Frontera de error con rescate/backup; ESLint real y paso en CI; nombres accesibles y contraste WCAG; suite axe; conteos de regresión automáticos.
- Ventana de filas en tabla/lista/feed. En 2.000 filas: 97.187 → 5.410 nodos, abrir 3,68 s → 428 ms y ordenar 615 → 103 ms.
- Metadatos locales y sin promesas de agentes/nube.
- Corrida base de esta versión: 87/87 suites, 1.744/1.744 comprobaciones; 2 suites omitidas. Ver `docs-auditoria-0.68.0.md`.

## [0.66.0] — 2026-11-26

Ola 50: **abrir y leer PDFs adentro de la app**. Hasta acá un `.pdf` se rechazaba con
un motivo; ahora entra, se guarda y se lee sin salir del workspace.

### Agregado

- **Bloque PDF con visor propio**: barra con el nombre y el peso del archivo, botones
  de **página anterior / siguiente**, control de alto, «abrir en grande» y
  «descargar». Lo dibuja el visor del navegador dentro del bloque —no hay librería
  de PDF en la app—, así que la búsqueda y el zoom son los del sistema, que ya
  funcionan mejor que cualquier cosa escrita acá.
- **Importar un `.pdf`** con «Importar archivos» o **arrastrándolo sobre la barra
  lateral**: se guarda en IndexedDB como cualquier adjunto y crea **su página**, con
  el nombre del archivo como título y el visor adentro.
- **Comando `/pdf`** en el editor: inserta el visor en la página donde estés, para
  tener el documento al lado de las notas.
- El bloque **no** entra en el tope de 8 MB de los documentos de texto: un PDF no se
  convierte, se guarda, así que lo limita el plan de almacenamiento.
- `plugins: true` en `desktop/main.cjs`: sin esa bandera Electron **no** dibuja PDFs
  adentro aunque Chrome sí (el visor es un plugin del motor, no parte del motor).

### Lo que sigue sin hacer, y se dice en el bloque

- **El texto del PDF no se convierte en bloques** ni entra en la búsqueda del
  workspace: eso pide descomprimir los flujos y mapear tipografías, y en un PDF
  escaneado el resultado sería una sopa de letras. El aviso está escrito debajo del
  visor, no en un archivo aparte.
- Un navegador **sin visor de PDF** deja el recuadro en blanco y no dispara ningún
  error: la app lo detecta (`navigator.pdfViewerEnabled`) y lo avisa, con los botones
  de descargar y abrir en grande a mano.

### Corregido

- **La barra flotante de los bloques multimedia se comía los clics** de lo que había
  debajo: estaba invisible (`opacity-0`) pero seguía recibiendo el puntero, así que
  con un PDF el botón de página siguiente era inalcanzable. Ahora es
  `pointer-events-none` hasta que el mouse entra, y en un PDF la barra se va abajo
  para no tapar la del visor. Lo destapó la suite de esta ola.
- El botón «abrir en una pestaña» **no podía funcionar**: Chromium bloquea la
  navegación de primer nivel a un `blob:` y Electron la cancela. Se reemplazó por
  «abrir en grande», que abre el visor del modal y sí funciona.

### Pruebas

- `scripts/verificar-pdf.mjs`: **33 comprobaciones** con un PDF real de tres páginas
  generado byte por byte en la prueba — importación por el botón, integridad del
  archivo en el almacenamiento (cabecera `%PDF`, `/Count 3`, `%%EOF`, tamaño exacto),
  los botones de página moviendo el visor, «abrir en grande» y «descargar», el
  comando `/pdf`, el arrastre sobre la barra lateral, y que todo siga ahí después de
  recargar.

### Publicación (no cambia la app)

- **Los workflows ahora disparan de verdad.** Estaban en `branches: [main]` y la
  rama se llamaba `master`: CI, Pages y el `.exe` no se ejecutaban nunca. Ahora
  aceptan `main` y `master`, y la rama del repo pasa a llamarse `main`.
- **CI corre las 85 suites**, no 15: `scripts/correr-suites.mjs` las descubre por
  nombre, así que una suite nueva entra sola. Antes, un verde de CI no probaba la
  app.
- **Acciones de GitHub al día**: checkout v7, setup-node v7, upload-artifact v7,
  download-artifact v8, configure-pages v6, deploy-pages v5,
  upload-pages-artifact v5, action-gh-release v3 (`verificar-publicacion.mjs`
  comprueba contra la API que la etiqueta exista y sea la mayor publicada).
- **Guía nueva `PUBLICAR.md`**: los cuatro disparadores (demo, `.exe`, CI,
  artefactos), el paso de Pages, el tag de versión, la descripción y los topics del
  repo, y qué quedó sin verificar. Reemplaza a `docs/GITHUB.md`, que tenía
  `OWNER/REPO` de marcador.
- **Dos suites que mentían por la fecha**: `verificar-bandeja` y
  `verificar-mis-tareas` exigían «3 avisos» y «1 atrasada» a mano. El seed del
  workspace trae una tarea con fecha fija («Búsqueda global (⌘K)», 2026-12-10): el
  26/11 no estaba vencida y las pruebas pasaban; pasado ese día, la app mostraba 4
  y 2 —**bien**— y las suites fallaban. Ahora miden contra lo que ya había (1 → 4 y
  1 → 2 en el barrido de hoy) y dejan de romperse con el correr de los meses.
- **`verificar-desktop` se saltea avisando** en el barrido: necesita la ruta de un
  binario. Antes el runner le pasaba una URL y fallaba por el entorno.
- **`verificar-publicacion.mjs` (56 comprobaciones)**: workflows enganchados a la
  rama correcta, acciones que existen, licencia MIT, aviso legal, que la versión
  diga lo mismo en los dos `package.json`, los dos lockfiles y el changelog, y que
  no haya binarios versionados.

## [0.65.0] — 2026-11-26

Ola 49: **auditoría completa de la versión**, sin funciones nuevas. Se corrieron las
84 suites contra el sitio compilado, se corrigieron los dos defectos que aparecieron
y se entrega el paquete web con el informe de auditoría.

### Agregado

- `scripts/verificar-auditoria-final.mjs`: **43 comprobaciones** pensadas para una
  entrega, no para una función — carga en frío sin datos, arranque con **cinco
  guardados corruptos** distintos (JSON truncado, `pages: null`, bloques basura,
  base sin propiedades, formato viejo) reparando y sin ejecutar HTML peligroso, el
  recorrido completo de una persona (crear, escribir, importar CSV, exportar
  Markdown, recargar), ventana de **teléfono de 390 px** sin desborde, una página de
  **200 bloques**, los siete atajos abriendo y cerrando, y deshacer funcionando
  después de recargar.
- `/home/user/auditoria-0.65.0.md`: el informe de la auditoría, con el resultado por
  suite, los defectos encontrados y **los límites de la propia auditoría**.
- `Nook-0.65.0-web.zip`: el paquete para usar (con `LEEME.txt` que explica cómo
  servirlo y dónde quedan los datos).

### Corregido

- **Escape no cerraba cuatro paneles** (índice, comentarios, editor de fórmulas y
  registro de auditoría): quedaban tapando el editor porque la lista de overlays del
  atajo se había quedado vieja. Lo encontró la suite nueva. Las pantallas de
  navegación (Mis tareas, Bandeja, Grafo, Plantillas) no se cierran con Escape a
  propósito, y ahora el código dice por qué.
- **Una limpieza de la 0.64.0 rompió tres suites**: al borrar los `_captura.mjs`
  viejos se fue un ayudante que `verificar-030`, `verificar-040` y
  `verificar-desktop` importaban, y las dos primeras «pasaban» en 0 segundos sin
  correr. El ayudante volvió como `scripts/captura.mjs`.

### Estado de la entrega

- **84 suites, 1.658 comprobaciones, 0 fallas**; `tsc` limpio, `next build` OK,
  535 tarballs del lockfile verificados.
- **`Nook-0.65.0-portable.exe`** (81,7 MB): el portable de Windows de esta versión,
  construido con `-c.win.signAndEditExecutable=false` (sin `wine`, que no está en
  este entorno). Se comprobó que **el `.exe` trae adentro el mismo `out/`** que
  pasó las 84 suites: los bytes de `index.html` y del manifiesto, comparados uno por
  uno contra el build auditado. Lo que **no** se pudo hacer acá es **ejecutarlo**
  (no hay Windows ni `wine`), y por la misma razón el `.exe` conserva el ícono y los
  metadatos de Electron y va **sin firma**: Windows va a mostrar el aviso de
  SmartScreen y hay que elegir «Más información → Ejecutar de todas formas».

## [0.64.0] — 2026-11-26

Olas 47 y 48: **deshacer y rehacer** en el texto —lo que faltaba para escribir
tranquilo— y el panel **«Qué no hay, y por qué»**, que pone dentro de la app las
ocho funciones de la app de referencia que piden plataforma.

### Agregado

- **Deshacer y rehacer** con dos botones en la barra superior (`⌘Z` / `⌘⇧Z`, y
  `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` en Windows): vuelven atrás texto, bloques
  creados o borrados, cambios de celdas de una base, mandar una página a la papelera
  y hasta la página que estaba abierta. Los botones se apagan cuando no hay nada que
  hacer y el título dice cuántos pasos hay.
- **Pasos agrupados**: tipear seguido es **un** paso, no una letra por tecla; sin
  eso un ⌘Z borraba un carácter y no servía de nada.
- **Panel «Qué no hay, y por qué»** en Configuración → Datos: las ocho funciones que
  no entran en una app local —mapas con direcciones, permisos por fila, incidentes,
  publicar en un dominio, formularios que reciben respuestas, revisión y aprobación,
  API pública y chat— cada una con **qué haría falta** y **qué hay en su lugar**.
  Sin «próximamente»: no hay fecha.

### Corregido

- **El primer ⌘Z al abrir la app borraba el workspace.** La hidratación del
  almacenamiento cambia `pages` como cualquier edición, así que el paso que se
  apilaba era la semilla. Ahora el historial arranca vacío **después** de hidratar.
  Lo destapó la suite de esta ola.
- **El deshacer nativo del navegador quedaba peleando con el store**: un ⌘Z sin
  interceptar cambiaba el DOM y dejaba texto que el documento no tenía. Se intercepta
  antes de cualquier otro atajo y funciona incluso mientras se escribe.

### Decisiones

- Las pilas viven **en memoria** y se pierden al recargar: lo que sobrevive a un
  cierre es el **historial de versiones**, que es otra cosa y está en su propio
  panel. Guardar cada tecla en disco costaría cuota y no es lo que se espera de un ⌘Z.
- Lo que se apila es la **referencia** al mapa de páginas anterior (el store no muta
  en el lugar), con un tope de 80 pasos: no hay copias profundas ni memoria que crece
  sin control.

### Pruebas

- `scripts/verificar-deshacer.mjs`: **24 comprobaciones** con clics y teclado de
  verdad — los dos botones arrancan apagados, tipear se deshace de un clic y se
  rehace de otro, `Ctrl+Z`/`Ctrl+Shift+Z` hacen lo mismo escribiendo, crear un bloque
  con `Enter` se deshace sin dejar texto huérfano, mandar una página a la papelera se
  deshace y vuelve seleccionada, una celda de base vuelve a su valor anterior, y al
  recargar no queda pasado fantasma.
- `scripts/verificar-alcance.mjs`: **11 comprobaciones** — el panel se abre desde
  Configuración → Datos con un clic, lista las ocho con su número de informe y su
  motivo, seis dicen qué hay en su lugar, nada promete fechas y ninguna pantalla de
  la app contradice la lista.

## [0.63.0] — 2026-11-26

Ola 46: **lo que cruza el borde de la app** — publicar, instalar y recortar de la
web (#47, #53 y #56). Los tres pedían plataforma; se entregó lo que se puede hacer
sin servidor ni tiendas, y se escribió en pantalla lo que queda afuera.

### Agregado

- **Publicar fuera de la app** (Compartir): descarga la página como **HTML
  autónomo** —imágenes embebidas, nada que pida a la red— que se abre en cualquier
  navegador y se puede subir al hosting de cada uno. Con el aviso de que el archivo
  no se actualiza solo.
- **Instalable desde el navegador** (#53): `manifest.webmanifest` + ícono SVG +
  `apple-mobile-web-app`, así la web se agrega a la pantalla de inicio y abre sin
  barra del navegador. No hay apps nativas y no se finge que las haya.
- **Recortar una página web** (#56): el panel de pegado ahora tiene dos pestañas,
  Markdown y **HTML de una web**; el HTML entra como bloques reales, el título sale
  del `<title>` o del primer `<h1>`/`<h2>` y la dirección de origen queda anotada al
  pie. La pantalla dice que **no** es la extensión del navegador: no hay botón en
  Chrome, es pegar el código fuente.

### Corregido

- El interruptor **«Publicar en la web»** del modal Compartir **no publicaba nada**:
  cambiaba de color y se olvidaba. Se reemplazó por el botón que sí produce un
  archivo. Un control que miente es peor que no tenerlo.
- El título de un recorte web quedaba con el `<h1>` crudo como nombre de página
  (y por lo tanto en la barra lateral): ahora se saca el texto.

### Lo que queda afuera, y por qué

- **Dominio propio, caducidad del enlace y búsqueda web** (#48): hace falta hosting,
  DNS y un servidor que sirva la página. Sin eso, «publicar» es un archivo.
- **Apps nativas de iOS y Android** (#53): piden Xcode/Android Studio y dos
  publicaciones en tienda. Lo instalable es la web.
- **Extensión de navegador** (#56): pide cuenta de desarrollador en cada tienda de
  extensiones y firma. El recorte por HTML cubre el caso sin instalar nada.

### Pruebas

- `scripts/verificar-publicar-recortar.mjs`: **24 comprobaciones** reales — el
  interruptor falso ya no está y el límite se lee en el modal, la descarga produce
  un `.html` que **se abre en otra pestaña desde `file://`** y muestra la página sin
  pedir nada a la red, el manifiesto se sirve con `display: standalone` e ícono, el
  recorte crea sus bloques con el título del `<h1>` y el origen al pie, y un HTML
  sin contenido avisa en vez de dejar una página vacía.

## [0.62.0] — 2026-11-26

Ola 45: **importar lo que trae la gente de otras herramientas** (#58): Evernote
(`.enex`), Trello y Asana (`.json`). Faltaban las tres del informe y las tres se
pueden leer sin una sola dependencia.

### Agregado

- **Evernote (`.enex`)**: cada `<note>` del archivo se convierte en **una página**
  con bloques reales (el cuerpo es HTML, mismo camino que el export de Notion), y
  la fecha de creación y las etiquetas se escriben al pie para no perderlas. Los
  adjuntos se **cuentan y se avisan**: los bytes no viajan en el `.enex`, así que
  inventarlos o dejar un hueco sería peor que decirlo.
- **Trello (`.json` del tablero)**: cada tarjeta abierta es una fila y cada lista
  una **opción de estado** —no una columna de texto—, con etiquetas como
  multiselección, vencimiento como fecha, «vencida» como casilla y la vista
  abierta en **board agrupado por lista**. Las tarjetas archivadas no entran.
- **Asana (`.json` de tareas)**: nombre, notas, vencimiento, completada y
  responsable, como base en tabla.
- Los tres entran por **«Importar archivos»**, el mismo botón de siempre; el
  `.json` se reconoce por sus claves (`lists`/`cards` o `data`).
- `FORMATOS_IMPORTABLES` y el `accept` del selector suman `.enex` y `.json`.

### Corregido

- Un `.enex` entraba **vacío**: el cuerpo viene envuelto en `<en-note>` y Evernote
  usa `<div>` como párrafo, así que el recorrido de HTML no encontraba una sola
  línea. Ahora se saca el envoltorio y los `div` se traducen a párrafos. Lo
  destapó la suite de esta ola, no un usuario.

### Lo que sigue afuera, y por qué

- **PDF**: es una página impresa, no un texto; sin una librería de tipografías sale
  desordenado. El aviso lo dice con esas palabras en vez de «no se pudo».
- **`.doc` viejo**: binario OLE de los 90, leerlo bien es un proyecto aparte.
- **`.zip`**: se extrae y entran los archivos de adentro.

### Pruebas

- `scripts/verificar-importar-enex-trello.mjs`: **26 comprobaciones** reales — las
  dos notas del `.enex` como dos páginas con sus ítems de lista, fecha y etiquetas
  al pie, el adjunto que se avisa, el tablero de Trello con sus tres listas como
  opciones, la archivada afuera, la fecha y la etiqueta en su tipo, el board
  dibujado con sus columnas y tarjetas, las tareas de Asana con responsable y
  casilla, un `.json` que no es de nadie (aviso y ninguna página creada) y un
  `.pdf` que explica por qué no entra.

## [0.61.0] — 2026-11-26

Ola 44: **administración** (#50). Los roles existían como etiqueta en la lista de
miembros y no frenaban nada: cualquiera podía invitar, cambiarse el rol o sacar a
otro. Y no había forma de saber quién había hecho qué.

### Agregado

- **Registro de auditoría**: cada acción que importa deja un evento con **quién,
  qué y cuándo** —páginas creadas y mandadas a la papelera, miembros invitados o
  quitados, roles cambiados, equipos creados o borrados, accesos, versiones
  restauradas, importaciones y restablecimientos—. Se abre desde Configuración →
  Datos, se filtra por tipo y se puede vaciar (que también queda registrado). Se
  guardan los últimos **400** eventos; las ediciones de texto **no** se registran:
  serían miles de renglones inútiles que engordan el respaldo.
- **Roles con dientes**: invitar, cambiar roles y sacar gente quedan para
  propietario y administrador. El botón de invitar se apaga y la frase dice por
  qué («tu rol es…»), en vez de fallar sin explicación.
- **Retención del historial elegible** (7 · 30 · 90 días · la del plan) en
  Configuración → Datos, aplicada a las versiones nuevas y a las que ya estaban.
  `limiteEfectivo(plan, preferencia)`: **el plan es el techo**, la preferencia sólo
  puede pedir menos; pedir 90 con un plan de 7 guarda 7.
- `lib/permisos.ts`: `rolDe`, `puedeAdministrar`, `puedeEditarWorkspace` y
  `motivoSinPermiso`, que es el texto que ve el usuario.

### Decisiones

- **Se resuelve contra el miembro activo y se dice.** Sin servidor no hay cuentas
  ni sesiones: la regla se aplica en el cliente y ordena la interfaz (no deja
  invitar desde un rol que no administra), pero **no custodia el archivo**. La
  pantalla de administración lo escribe con esas palabras.
- **El registro no se puede editar**, sólo mirar y vaciar; y vaciarlo deja un
  evento que dice que se vació. Un registro que se puede borrar sin rastro no
  sirve como registro.
- **Cambiar de plan poda el historial de verdad** (ya pasaba) y ahora también
  respeta la preferencia del workspace, sin contradecir su propio encabezado.

### Pruebas

- `scripts/verificar-administracion.mjs`: **34 comprobaciones** reales — invitar
  como dueño y como administradora, el rechazo con motivo desde comentarista y
  desde editor, el botón apagado en la interfaz y encendido al volver al dueño, los
  eventos de crear/borrar página con su título, el registro abierto con filtros y
  vaciado, la retención con techo de plan y un respaldo de 423 eventos que queda en
  400 al recargar.

## [0.60.0] — 2026-11-26

Ola 43: **equipos/secciones** (#38) y **permisos por página** (#47), en versión
local y con el límite escrito donde se usa. «Privado / Equipo» era un sí-no: no se
podía tener un equipo de ingeniería y otro de diseño, ni dejar una página en sólo
lectura para quien no la edita.

### Agregado

- **Equipos** (teamspaces): nombre, emoji, miembros y **nivel de acceso por
  defecto**. La barra lateral pasa a tener una sección por equipo (más «Privado» y
  un «Equipo» final para las páginas sin equipo, que son las que ya existían). El
  panel de cada sección —clic en el icono de persona del encabezado— permite
  renombrar, sumar o sacar miembros, cambiar el acceso y borrar el equipo.
- **Crear página dentro de una sección la asigna a ese equipo**, que es lo que le
  da su sección y su nivel heredado. («Nuevo equipo» al pie de la lista.)
- **Acceso por página**: `Acceso total` · `Puede editar` · `Puede comentar` ·
  `Puede ver`, con la lista de miembros que lo tienen. Se edita en **Compartir**
  («Acceso a esta página»), hereda del equipo y, si nadie lo toca, no guarda nada.
- `lib/acceso.ts`: nivel efectivo, miembros con acceso, `puedeVer`, `puedeEditar`,
  `soloLectura` (que junta bloqueo y permisos) y `visiblesPara`.
- **La franja de sólo lectura** de la página ahora distingue los dos motivos: la
  página **bloqueada** (se desbloquea) y el **acceso insuficiente** (se pide
  acceso). Antes las dos cosas eran «bloqueada».
- Al cambiar «Quién sos» en Configuración, la barra lateral y las páginas se
  re-evalúan: es la forma de mirar el workspace como lo ve otra persona.

### Decisiones

- **Se aplica contra el miembro activo, y se dice.** Sin servidor no hay cuentas
  ni sesiones: el permiso se resuelve en el cliente comparando `yoId` con el
  equipo y el acceso de la página. Eso sirve para lo que se usa en un equipo chico
  —dejar algo en sólo lectura, esconder lo de un equipo ajeno, revisar cómo se ve—
  y **no** protege el archivo: el respaldo JSON y el `localStorage` están en el
  equipo de cada uno. La nota del modal lo dice con esas palabras en vez de
  prometer una seguridad que no existe.
- **Una página privada la ve todo el workspace.** No se guarda autor de la página,
  así que inventar un dueño para las privadas sería mentir sobre el dato; queda
  declarado en la interfaz. Lo que sí se puede restringir es una página **de
  equipo**, y ahí el permiso es real dentro de la app.
- **Borrar un equipo no borra páginas**: quedan en «Equipo», sin equipo. Perder
  notas por borrar una etiqueta de sección sería imperdonable.

### Corregido

- La suite de seguridad llamó a las acciones nuevas con `null`, números y objetos
  y **`addTeam(null)` lanzaba** (`reading 'trim'`): una acción de la app no puede
  tirar por un dato basura. Ahora `addTeam`, `renombrarTeam`, `setAccesoTeam`,
  `setAccesoPagina`, `alternarMiembroTeam` y `setPageTeam` validan lo que reciben y
  no hacen nada raro si el dato es imposible (13/13 en `verificar-seguridad.mjs`).

### Pruebas

- `scripts/verificar-equipos-acceso.mjs`: **29 comprobaciones** reales — las
  secciones por equipo en la barra, crear/renombrar/borrar equipos, la página que
  **desaparece** al cambiar de miembro activo, la franja de sólo lectura con su
  nivel, el título que deja de aceptar escritura (y el intento forzado que no
  cambia nada), «puede editar» que vuelve a habilitar, la herencia del equipo, el
  bloque de acceso del modal y su nota de límite, y un respaldo imposible sembrado
  antes de arrancar que el saneador arregla (equipos repetidos, niveles
  desconocidos, `teamId` y miembros fantasma).

## [0.59.0] — 2026-11-26

Ola 42: **dependencias y camino crítico** (#27). La cronología era una lista de
fechas puestas una debajo de otra: no decía qué está esperando a qué, ni qué parte
del plan manda. Con la propiedad **«Depende de»** empiezan a verse las dos cosas.

### Agregado

- **Propiedad «Depende de»**: elige filas de la **misma base** (chips con su
  título, buscador y «Vaciar», como una relación). Se guarda como ids separados
  por coma —la celda sigue siendo texto— y **no se puede cerrar un círculo**: la
  opción que lo cerraría se muestra apagada, con el motivo escrito. Un respaldo
  escrito a mano que traiga un círculo no cuelga nada: el cálculo lo corta.
- **Cronología con barras**: desde la ola 41 una fecha puede ser un rango, así que
  la barra dibuja **de inicio a fin** en vez de un hito suelto (un rango de tres
  días se ve de tres días).
- **Flechas de dependencia** entre las barras, en una capa SVG sobre la columna de
  fechas: salen del final de una barra, bajan y entran por el inicio de la
  siguiente. Si la de abajo **empieza antes** de que la de arriba termine, la
  flecha va punteada en rojo y el pie lo dice con palabras.
- **Camino crítico**: el pie muestra cuántas tareas y cuántos **días de trabajo**
  suma la cadena más larga, el orden de esa cadena («Relevamiento → Diseño →
  Maquetado») y cuántos días ocupa el proyecto de calendario. Las barras de la
  cadena van en rojo; el globo de cada una dice su duración y su holgura.
- `lib/dependencias.ts`: leer y escribir dependencias, detectar círculos
  (`creariaCiclo`), contar días por tarea y calcular el CPM (ida y vuelta).

### Decisiones

- **El camino es la cadena más larga por trabajo, no «las filas sin holgura».**
  Las fechas las pone el usuario: una difusión suelta que cae el viernes siguiente
  deja a toda la cadena con un día de holgura contra el final y, con la definición
  de libro, el camino crítico quedaría reducido a esa tarea sola. La holgura se
  sigue calculando por fila (está en el globo de cada barra), pero el camino es la
  cadena que manda.
- **La fecha escrita es un piso, no una promesa.** Una dependencia empuja hacia
  adelante; si la fila arranca antes, la app **avisa** en rojo y no mueve nada por
  su cuenta. Corregir fechas a espaldas de quien las escribió es peor que mostrar
  el problema.
- Sin fecha no hay camino: las filas sin fecha quedan en la franja «Sin fecha» y
  no entran al cálculo (inventarles un día sería inventar el plan).

### Corregido

- Las **marcas de mes** de la cronología se dibujaban desde el borde de la tabla,
  ignorando la columna de títulos: quedaban corridas unos 160 px respecto de las
  barras. Ahora comparten el mismo cálculo que la línea de hoy.

### Pruebas

- `scripts/verificar-dependencias.mjs`: **32 comprobaciones** reales — la barra que
  ocupa el rango, el panel de la celda abierto con un clic, la dependencia guardada
  y dibujada como flecha, el camino crítico que da **9 días** para 3 + 2 + 4, la
  flecha roja de una dependencia pisada, la opción que cerraría un círculo
  deshabilitada (y el clic que no escribe nada), un círculo metido a la fuerza que
  no cuelga la vista, las otras cinco vistas, el CSV con **nombres** y no ids, y el
  tipo que sobrevive a una copia del JSON.
- Barrido de las suites tocadas y `tsc --noEmit` limpios.

## [0.58.0] — 2026-11-26

Ola 41: **fechas con rango, hora y zona** (#60) y **«creado por» / «editado por»**
(#28), los dos últimos puntos abiertos de propiedades. Una fecha era un día suelto
—una campaña que dura una semana se anotaba como dos columnas— y una base no sabía
quién había escrito cada fila.

### Agregado

- **Fecha con rango, hora y zona**, por propiedad: se activan en el panel de la
  celda y la propiedad los guarda (`rango`, `hora`, `zona`). La celda sigue siendo
  **una sola cadena**: `2026-11-03/2026-11-07` para un rango, `2026-11-05T14:30`
  con hora, y las dos cosas juntas si hacen falta.
- `lib/fechas.ts`: partir una fecha, validarla, leer **su inicio** (`inicioDe`) y
  escribirla en castellano. Mismo mes: «3 – 7 nov 2026». Cruzando mes:
  «20 nov 2026 – 2 dic». Con hora y zona: «5 nov 2026 · 14:30 (ART)».
- **«Creado por» y «Editado por»** como propiedades derivadas: `createdBy` y
  `updatedBy` se firman solos al crear y al editar una fila, y la propiedad los
  dibuja como chip con avatar y nombre. Son **sólo de lectura** —no hay celda que
  escribir—, y se pueden **filtrar y agrupar por persona**.
- **«Quién sos»** en Configuración: elige el miembro activo (`yoId`), que es quien
  firma. Viaja en el respaldo y se sanea al cargar: si el id no existe, cae en el
  dueño del workspace.
- `lib/miembros.ts`: nombre de un miembro buscando en `members`, después en las
  personas del seed; sin dato, «Vos».

### Decisiones

- **La zona horaria no convierte el dato.** No hay servidor que diga en qué zona se
  escribió algo; la zona elegida **sólo cambia el formato** de lo que se muestra
  («14:30 (ART)»). Inventar una conversión sería inventar información.
- **Un rango invertido se da vuelta al guardar** (hasta antes que desde), en vez de
  rechazarse: el que escribe «7 al 3» quiere decir lo mismo.
- Orden, filtros, calendario y recordatorios miran la **fecha de inicio** del rango:
  una campaña aparece el día que arranca, no el que termina.
- Desactivar `rango`, `hora` o `zona` **no borra** lo guardado: el dato queda y la
  celda lo muestra de nuevo si se vuelve a activar.

### Corregido

- **El título de una fila salía de `cells.title`**, con el id fijo. Las bases del
  seed usan ese id y por eso nadie lo notaba; toda base **creada a mano** —id
  `pr-name`, `titulo`, el que sea— mostraba «Sin título» en la tabla, el board, la
  galería, la lista, el peek, las plantillas de fila, los avisos de la bandeja y el
  «crear página desde fila» de un botón. Ahora se resuelve por la propiedad `title`
  (`tituloDeFila`), en los 20 lugares donde antes se leía el id a mano.

### Pruebas

- `scripts/verificar-fechas-autoria.mjs`: **25 comprobaciones** reales — el panel
  de la celda, el rango que se guarda y se lee en castellano (mismo mes y cruzando
  mes), la hora con su zona, el rango invertido que se da vuelta, el orden y el
  filtro por fecha de inicio, las dos firmas que quedan puestas al editar y al
  recargar, el chip con el nombre del miembro, agrupar por autor y el saneado de un
  respaldo con zona inexistente, rango escrito como texto y firma que no es un id.
- Barrido completo: **1435/1435 en 74 suites**.

## [0.57.0] — 2026-11-26

Ola 40: **ecuación como bloque** (#10) y **embeds de apps** (#9). Una fórmula
desplegada era un párrafo con `$$…$$` tipografiado al vuelo, y un enlace guardado
sólo sabía embeber video: Drive, Figma y los mapas quedaban afuera.

### Agregado

- **Bloque `math`**: guarda el LaTeX escrito, se edita en su caja con vista previa
  en vivo, se dibuja centrado con el motor de `lib/math.ts` y al exportar sale como
  `$$ … $$` (el formato que entiende cualquier visor de Markdown).
- **Embeds de apps** en un enlace guardado: Figma, Google Drive, Docs/Sheets/Slides,
  Mapas, Spotify, CodePen y Miro, además de YouTube y Vimeo que ya estaban. Cada uno
  con su marco oficial (`/preview`, `output=embed`, `live-embed`…) y `<iframe>` con
  `sandbox`.
- El botón de embed dice qué se va a ver («Ver Figma acá») y el embed **se pide**:
  el bloque guarda `embed: true` recién cuando se toca.

### Corregido

- El marco del video se dibujaba **sin `data-math`** y por eso `\frac{a+b}{2}` se
  veía «a+b2»: la hoja de estilos cuelga las fracciones apiladas y la raíz de ese
  atributo. Ahora la ecuación se ve como tiene que verse.
- El `no-referrer` que puse de entrada rompía YouTube (**Error 153**: el marco negro
  que parece un embed roto). Los reproductores reciben
  `strict-origin-when-cross-origin`; el resto sigue sin referrer.

### Pruebas

- `scripts/verificar-math-embeds.mjs`: **32 comprobaciones** — el comando de barra,
  escribir con vista previa, la fracción **apilada de verdad** (se comparan las
  coordenadas del numerador y el denominador), el LaTeX intacto después de recargar,
  la ecuación vacía que vuelve a párrafo, el `src` exacto de cada proveedor, el
  `sandbox` y el referrer de cada marco, que un enlace cualquiera no se embeba, y el
  `$$ … $$` en el Markdown exportado.
- Barrido completo: **1407/1407 en 74 suites**.

## [0.56.0] — 2026-11-26

Ola 39: **exportar** (#59), cerrado. Se podía sacar una página en Markdown, HTML o
PDF, y el workspace entero como un HTML largo y un JSON de respaldo. Faltaban las
dos cosas que hacen falta para irse sin perder nada: **un ZIP con todo** y **el CSV
de una base** —que además ya sabía entrar por «Importar CSV» y no sabía salir.

### Agregado

- **ZIP del workspace** (Configuración → Datos): cada nota en `paginas/NNN-título.md`,
  un `indice.md` con enlaces, el respaldo `nook-workspace.json` y los adjuntos como
  `adjuntos/<nombre>` con sus bytes. Se arma en el equipo, sin servidor.
- `lib/zip.ts`: escritor de ZIP sin dependencias —cabecera local, directorio
  central, CRC-32— con las entradas **guardadas** (método 0). Un ZIP sin comprimir
  lo abre cualquiera; `CompressionStream("deflate-raw")` no está en todos los
  motores que la app tiene que soportar.
- **Exportar a CSV** desde el menú de una vista: separador `;` (la coma es el
  decimal en castellano), comillas RFC 4180, valores como se ven —la opción por su
  nombre, no por su id— y sin columnas de botón, fórmula ni rollup, que sin su motor
  serían columnas vacías con nombre prometedor.

### Decisiones

- **Un archivo por nota**, no una página larga: el HTML de «Exportar todo» sirve
  para imprimir; el ZIP sirve para trabajar afuera y para volver.
- Los adjuntos que no entran en el presupuesto de 10 MB se **nombran en el aviso**;
  no desaparecen en silencio.
- Los nombres de archivo se sanean (`: * ? " < > |` fuera, tope de 80) y dos páginas
  con el mismo título quedan `Plan.md` y `Plan 2.md`.

### Entrega portable

- `desktop/release/Nook-0.56.0-portable.exe` (78 MB) y `Nook-0.56.0-web.zip` (1,6 MB
  comprimido). El `.exe` se armó desde Linux con
  `-c.win.signAndEditExecutable=false` porque no hay wine en el entorno: sale sin
  ícono en el archivo y sin firma, nada más.
- `scripts/verificar-portable.mjs`: **20 comprobaciones** del paquete — PE x64, el
  `main.cjs` y la versión adentro de `app.asar`, `resources/web` idéntico al export
  actual y las suites de la app corriendo contra la copia empaquetada.

### Pruebas

- `scripts/verificar-exportar-zip.mjs`: **32 comprobaciones** — el clic real, la
  descarga real, el archivo abierto con Node y validado por `unzip -t`, contenido de
  cada Markdown, el JSON, el índice, los adjuntos byte por byte, la papelera afuera
  y el CSV de una base (encabezado, separador, una línea por fila).
- Barrido completo: **1378/1378 en 73 suites**.

## [0.55.0] — 2026-11-26

Ola 38: **portada e icono** (#12), cerrado. La portada aceptaba una imagen propia o
una URL, pero una foto apaisada recortada a 180 px cortaba justo la cara y no había
forma de acomodarla. Y la galería eran doce degradados y nada más.

### Agregado

- **Encuadre vertical** de la portada (`Page.coverPos`, 0–100): el control aparece
  sólo con imagen y mueve el recorte; los degradados y patrones no se recortan.
- Seis **patrones** (puntitos, cuadrícula, diagonal, olas, cruces, rayas) como SVG
  adentro de la hoja, en data URL: cero pedidos de red y cero archivos.
- La galería va por secciones, **Degradados** y **Patrones**, con `data-cover-galeria`
  en cada opción.

### Corregido

- El panel de portada abría hacia la derecha desde un botón pegado al borde derecho
  de la hoja: se salía de la ventana y dejaba el encuadre, el campo de URL y «Quitar
  portada» fuera de alcance. Ahora abre hacia la izquierda y entra entero.
- El control de encuadre quedaba al final del panel, debajo del pliegue: pasa arriba.

### Pruebas

- `scripts/verificar-portada.mjs`: **21 comprobaciones** (galería cerrada y abierta,
  patrones dibujados de verdad, imagen propia, encuadre arriba/abajo, que el encuadre
  no aparezca con degradado, quitar la portada, tope de saneado y recarga).
- Barrido completo: **1346/1346 en 72 suites**.

### Lo que no entra, y por qué

- **Unsplash** y **GIF**: piden red. La app es local y abre sin internet; una búsqueda
  de fotos es una función de servidor. Se declara en el informe, no se simula.

## [0.54.0] — 2026-11-26

Ola 37: **columnas en la página** (#2). Un bloque sólo podía ir arriba o abajo de
otro; una propuesta con dos párrafos lado a lado, o una imagen al costado del texto,
no se podía escribir.

### Agregado

- Botón **«al costado»** en el margen del bloque: lo pone al lado del anterior y
  abre una fila si no había. El mismo botón lo saca.
- Hasta **cuatro columnas** por fila, en partes iguales. Un medio, una tabla o una
  base van al costado como cualquier bloque.
- La fila se guarda como un id compartido (`Block.grupo`) y no como «cuántas
  columnas»: la posición es lo que manda.

### Decisiones

- **Flex-wrap en el flujo de bloques**, no un envoltorio por fila. Los bloques
  sueltos ocupan el 100 % y los de una fila su fracción: menos estructura que
  mantener y el mismo resultado. (El primer intento con `inline-block` dejaba la
  segunda columna abajo: un bloque de verdad corta la línea.)
- El aire entre columnas va como **relleno a la derecha**, no como margen: con
  márgenes, la suma de anchos pasaba el 100 % y la última columna se caía.
- Una fila de **un solo** bloque se disuelve sola, y una de más de cuatro se corta
  en cuatro al cargar: una columna sola es un bloque con un ancho raro.
- Cuatro es el tope: con cinco, cada columna mide menos de un quinto y el texto se
  vuelve una tira vertical.

### Pruebas

- `scripts/verificar-columnas.mjs`: **28 comprobaciones** (el botón, dos y tres
  columnas a la misma altura y con anchos parecidos, edición dentro de cada columna,
  el tope de cuatro, sacar un bloque y disolver una fila de dos, el saneado al
  cargar, una tabla dentro de una columna y la recarga).
- Barrido completo: **1325/1325 en 71 suites**.

## [0.53.0] — 2026-11-26

Ola 36: **importar los documentos que la gente tiene** (#58). Entraban Markdown,
texto y CSV; lo que estaba en un Word o en un export de Notion había que copiarlo a
mano.

### Agregado

- **Importar `.docx`**: título del documento, títulos 1–3, párrafos con
  negrita/cursiva, listas y citas. El archivo es un ZIP con XML adentro: se
  descomprime con `DecompressionStream`, que ya trae el navegador, así que **no hay
  dependencias nuevas**.
- **Importar `.html` de Notion**: título, párrafos (con negrita, cursiva y enlaces),
  listas con sus sublistas aplanadas, tablas —como tabla de documento— y citas.
- El botón del menú pasa a llamarse **«Importar archivos»** y acepta también
  `.docx`, `.html` y `.htm`.
- Lo que no entra se dice con el motivo: `.doc` viejos (binarios de Word), PDF
  (una página impresa, no un texto) y exports `.zip`/`.enex` de Evernote.

### Decisiones

- **Sin librerías.** Un `.docx` es un ZIP; leer el ZIP y el XML son cien líneas.
  Sumar `docx` o `mammoth` sólo para esto habría costado más que escribirlo, y la
  app se sostiene en no depender de nada para leer sus propios documentos.
- **Un PDF no entra a propósito.** Sacar el texto de un PDF sin una librería de
  fuentes y de disposición devuelve las palabras en cualquier orden; es peor que
  decir que no.
- Todo lo que no se reconoce entra como **párrafo**: el objetivo es no perder texto,
  no quedar prolijo.

### Pruebas

- `scripts/verificar-importar-docx.mjs`: **24 comprobaciones** (un `.docx` real
  armado en la prueba, comprimido y sin comprimir, títulos, negrita, listas, citas,
  `.docx` roto rechazado, HTML de Notion con lista anidada, tabla y `<script>`
  descartado, `.doc` y PDF rechazados con motivo, Markdown y recarga).
- Barrido completo: **1297/1297 en 70 suites**.

## [0.52.0] — 2026-11-26

Ola 35: **recordatorios** (#46). Una fecha en una tabla no avisa nada: hay que
acordarse de ir a mirarla.

### Agregado

- Cada **columna de fecha** puede avisar con **0, 1, 3 o 7 días** de antelación.
  Se elige en el menú de la columna, con el relojito al lado del nombre.
- Los avisos salen en la **bandeja de entrada** con su propio tipo y filtro:
  «Vence: “Contrato” vence en 2 días».
- Cuenta también lo **vencido** hasta una semana, que es justo lo que uno quiere ver
  cuando algo se pasó.

### Decisiones

- El recordatorio se configura en la **columna**, no en la fila: «avisame una semana
  antes de todo lo que vence» es una decisión de la columna.
- Se **calcula al leer**. Guardar «faltan 5 días» es guardar una mentira con fecha
  de vencimiento: mañana ya no es cierto.
- Lo vencido hace más de una semana **deja de aparecer**. Un recordatorio de algo de
  hace dos meses no es un recordatorio, es ruido.
- La antelación se acota a **30 días** al cargar: 400 días antes no es un
  recordatorio, es un dato mal cargado.
- Sin notificación del sistema operativo: no hay servidor, y pedir permiso de
  escritorio para avisar de una tabla es un permiso de más.

### Pruebas

- `scripts/verificar-recordatorios.mjs`: **24 comprobaciones** (el menú y sus cinco
  opciones, el aviso de lo que vence pronto, lo que **no** aparece, «hoy», lo
  vencido, el corte de la semana, el cálculo al leer, el saneado de 30 días y la
  recarga).
- Barrido completo: **1273/1273 en 69 suites**.

## [0.51.0] — 2026-11-26

Ola 34: **el botón que escribe y avisa** (#18, cerrado). Un botón de tabla sabía
abrir y crear; lo que faltaba es lo que hace útil un botón en una tabla.

### Agregado

- **Escribir en la fila** (`editar_fila`): una asignación por línea,
  `Propiedad=valor`. «Aprobar» deja Estado = Listo y la fecha de hoy en un clic.
- **Variables** `{{Propiedad}}` en los valores y en el texto del aviso, resueltas
  con el **texto que se ve** (el nombre de la opción, no su id). También `hoy` y
  `mañana` como fecha.
- **Avisar** (`avisar`): deja un aviso en la bandeja de entrada, con la fecha y la
  fila que lo originó. Se puede descartar desde la bandeja; descartado deja de
  contar pero no se borra.
- La bandeja suma el tipo **Avisos**, con su filtro y su contador.

### Decisiones

- Lo **calculado no se escribe**: fórmula, rollup, «creado/actualizado», ID y el
  propio botón se rechazan con un mensaje. Son valores derivados: escribirlos es
  escribir una mentira que el próximo cálculo pisa.
- Una opción que no existe **no se inventa**: la asignación se descarta y el botón
  dice cuál falló. Crear opciones desde un botón convierte un clic en un cambio de
  esquema.
- Los avisos viven en la base y no en la sesión (máximo 50): un aviso que
  desaparece al recargar es un mensaje que nadie leyó.
- **Escape cierra el panel del botón.** Antes, quien estaba escribiendo en el campo
  quedaba encerrado hasta guardar: el fondo está detrás del panel.

### Pruebas

- `scripts/verificar-boton-acciones.mjs`: **27 comprobaciones** (las seis acciones
  en el panel, escribir varias propiedades, variables, número con coma decimal,
  casilla, opción inexistente que no escribe, propiedad calculada rechazada,
  variable mal escrita avisada en el panel, aviso en la bandeja, descarte, recarga
  y saneado de una acción con tipo inventado).
- Barrido completo: **1249/1249 en 68 suites**.

## [0.50.0] — 2026-11-26

Ola 33: **la tabla, terminada** (#13). Faltaban las dos cosas que se notan al
escribir una tabla corta: poder esconder el encabezado cuando los títulos sobran, y
que la columna del nombre no mida lo mismo que la de los números.

### Agregado

- **Encabezado opcional**: se oculta y se vuelve a mostrar con un botón. El texto de
  los títulos **no se borra**: dejar de dibujarlo no es perderlo.
- **Ancho por columna**: tres tamaños (angosta, normal, ancha) que se guardan como
  pesos de 1 a 6 y la grilla reparte en esa proporción. Cuatro columnas con el mismo
  peso no guardan nada.
- **Alineación por columna** desde la barra: se elige con un clic en cualquier celda
  de la columna y se aplica a toda la columna.

### Arreglado

- **`setBlockTable` guarda la tabla normalizada.** Antes el estado en memoria podía
  tener anchos fuera de rango o combinaciones que se pisaban y el documento se veía
  distinto después de recargar. Ahora lo que se guarda y lo que se lee son lo mismo.
- La barra de la tabla pasa a **varias líneas** cuando no entra: con los controles
  nuevos se salía del bloque y dejaba botones inalcanzables (y el ratón, al salir del
  bloque, escondía la barra).

### Decisiones

- Los estilos actúan sobre la columna de la celda marcada, no sobre un menú flotante
  en el encabezado: en una tabla de diez columnas el menú flotante tapa justo la
  tabla que se está mirando.
- El ancho es **relativo** (pesos), no píxeles: una tabla que se guarda a 320 px se
  rompe en la pantalla del que la abre.

### Pruebas

- `scripts/verificar-tabla-estilos.mjs`: **23 comprobaciones** (ocultar y mostrar el
  encabezado, el texto que sobrevive, alineación por columna, anchos aplicados en la
  grilla, columna nueva que hereda ancho, saneado de anchos fuera de rango e
  iguales, recarga).
- Barrido completo: **1222/1222 en 67 suites**.

## [0.49.0] — 2026-11-26

Ola 32: **tercer nivel de agrupado** (#34, lo que faltaba). Estado → equipo → mes
es como se mira un tablero de verdad, y la tabla se quedaba en dos.

### Agregado

- **Tercer nivel** en «Agrupar» (`subGroupBy2`), disponible sólo cuando hay un
  segundo: un tercero sin segundo no se puede leer. El tope es tres a propósito.
- Las cabeceras de cada nivel se distinguen en el DOM (`data-grupo-tabla`,
  `data-subgrupo-tabla`, `data-subgrupo2-tabla`) y en pantalla por sangría y fondo.

### Arreglado

- **El «+» de un subgrupo escribía la clave compuesta en la celda.** En un grupo de
  segundo nivel, agregar una fila guardaba `s2:prop:septiembre:facturado` como valor
  de la propiedad. Ahora cada cabecera lleva los valores heredados de sus padres y
  el «+» escribe **estado, equipo y mes** de verdad.

### Decisiones

- El plegado guarda el **camino completo** (`s3:prop:padre:hijo:nieto`): plegar el
  «diciembre» de un equipo no puede plegar el «diciembre» de otro.
- Un tercer nivel repetido, igual al segundo o inexistente no se dibuja y el saneado
  lo descarta al cargar, como el resto de la configuración de la base.

### Pruebas

- `scripts/verificar-tercer-agrupado.mjs`: **33 comprobaciones** (las tres cabeceras,
  contadores por nivel, filas dentro de su rama, plegado por camino, plegar el
  primero esconde los otros dos, «+» con los tres valores, quitar el tercero, saneado
  de repetidos e inexistentes, recarga y tablero).
- Barrido completo: **1199/1199 en 66 suites**.

## [0.48.0] — 2026-11-26

Ola 31: **fórmulas sobre listas** (#17, la parte que faltaba). Una multiselección y
una relación son listas, pero el lenguaje las aplanaba a `"a, b, c"`: no se podía
contar cuántos elementos había ni sumarlos.

### Agregado

- **`lista("Etiquetas")`** devuelve los elementos de una celda de varias opciones:
  los **nombres** de las opciones (nunca sus ids) o los **títulos** de las filas
  relacionadas.
- Funciones sobre listas: **`contar`**, **`length`** (cuenta elementos cuando recibe
  una lista), **`unir(sep, lista)`**, **`incluye(lista, valor)`** (sin distinguir
  mayúsculas), **`suma`**, **`promedio`** y **`primero`**.
- **`suma(1, 2, 3)`** también suma argumentos sueltos, y un texto con comas se lee
  como lista (es la forma de tener números en una celda de texto).
- Un **rollup** ahora se puede leer con `prop("Horas de tareas")` y operar con él
  (`prop("Horas de tareas") * 2`).
- El editor de fórmulas explica las listas con un ejemplo por función.

### Decisiones

- Las listas son **planas**: anidar listas no le sirve a nadie y complica el parser.
- La relación se resuelve a títulos **sólo si el contexto trae las páginas**; sin
  ellas quedan los ids. Una fórmula no inventa datos que no tiene.
- `prop()` sigue devolviendo el texto de siempre: lo ya escrito no se rompe.
- **Sin `map`/`filter` con funciones anónimas.** Eso ya es un lenguaje de
  programación, con su depuración y su forma de romperse; para lo que se hace en una
  tabla alcanza con las funciones de arriba.

### Pruebas

- `scripts/verificar-formulas-listas.mjs`: **24 comprobaciones** (contar, unir,
  primero, length, incluye con y sin mayúsculas, suma y promedio de listas y de
  textos con comas, relación por títulos, rollup leído y operado, lista vacía, suma
  de textos, el valor que no se persiste, error visible y recarga).
- Barrido completo: **1166/1166 en 65 suites**.

## [0.47.0] — 2026-11-26

Ola 30: **combinar celdas en la tabla** (#13). Era el hueco más visible: una tabla
con un encabezado de sección o una celda que ocupa dos columnas se dibujaba a mano
o no se dibujaba.

### Agregado

- **Combinar celdas** en la tabla de documento. Clic en una celda marca la esquina;
  **Mayús+clic** en otra cierra el rectángulo; **Combinar** lo une y **Separar** lo
  deshace. El botón de separar alcanza con un clic sobre una celda combinada.
- Una celda puede ocupar varias filas y varias columnas a la vez. El texto vive en
  la celda de origen y las celdas tapadas no se dibujan ni se pueden escribir.
- Contador **«N combinadas»** al lado de los botones, para saber que hay algo debajo
  sin ir celda por celda.

### Decisiones

- La tabla pasó de **flex a grilla CSS** (`grid-template-columns: repeat(n, minmax(0, 1fr))`):
  con flex no hay forma de que una celda ocupe dos columnas sin trucos de ancho. Las
  celdas se ubican con `grid-row`/`grid-column` y `span`.
- Las filas siguen **existiendo en el DOM** con `display: contents`, así no se pierde
  la semántica de tabla (encabezado y filas) que ya verificaban las suites.
- **Combinar dos veces la misma zona no acumula**: se compara por **valor** (fila,
  columna, ancho, alto) y no por identidad, porque el saneado reconstruye los
  rectángulos. Sin eso, «Separar» fallaba en silencio y la combinación quedaba.
- Combinar **un solo clic** no hace nada: hace falta un rectángulo de más de una celda.
  Combinar y separar están separados a propósito; un mismo botón que alterna según
  cuántas celdas tocaste es la clase de cosa que se aprieta sin querer.
- El **encabezado no se combina**: es una fila de títulos, no de contenido.

### Arreglado

- Las operaciones estructurales ahora **arrastran** las combinaciones: agregar fila o
  columna las corre hacia abajo o a la derecha; borrar fila o columna descarta las que
  la tocaban, en vez de dejar rectángulos colgando fuera de la tabla.

### Pruebas

- `scripts/verificar-tabla-combinar.mjs`: **27 comprobaciones** (combinar fila, columna
  y bloque, el botón que no hace nada con una celda, separar sin tocar la de al lado,
  borrar fila y columna con combinaciones, recarga y saneado de 1×1 y de solapados).
- Barrido completo: **1142/1142 en 64 suites**.
## [0.46.0] — 2026-11-26

Ola 29: **botones que hacen algo**. Bloque «botón» en cualquier página (#14) y las
acciones de **botón sobre datos** en las bases (#18).

### Agregado

- **Bloque botón** (`/botón`, `[data-boton-bloque]`): etiqueta editable y cuatro
  acciones — **abrir** una página del workspace o un enlace, **crear una página**
  (título y página madre opcionales), **agregar una fila** a una base e **insertar
  párrafos** debajo de sí mismo. Después de ejecutar, el botón dice lo que hizo.
- **Botón de columna**: dos acciones nuevas — crear una fila en otra base y crear
  una página con el título de la fila (en la raíz o dentro de otra página).

### Decisiones

- Los botones **no borran**. Un botón destructivo en un documento se aprieta sin
  querer y no hay deshacer fuera de la app. Se abre, se crea o se inserta; para
  borrar hay que ir a borrarlo.
- «Crear una página en la raíz» es una acción **con destino vacío** y es legítima:
  el saneado y el almacén la aceptan, mientras que un botón de enlace sin destino
  se sigue descartando.
- Un bloque botón **sin acción vuelve a párrafo** al cargar, como la tabla vacía y
  el enlace sin URL: un botón que no hace nada es un adorno que nadie puede
  arreglar.

### Pruebas

- `scripts/verificar-botones.mjs`: **22 comprobaciones** (las cuatro acciones del
  bloque, las dos acciones de columna con su aviso, un botón sin destino que abre
  su configuración, configuración desde la interfaz, recarga y saneado).
- Barrido completo: **1115/1115 en 63 suites**.

## [0.45.0] — 2026-11-26

Ola 28: los achiques que se notan al usarlos. **Más emojis con búsqueda de
verdad** y **agrupar por texto y por número** (#34).

### Agregado

- **Selector de icono**: pasó de **50 a 644 emojis** (`lib/emojis.ts`), agrupados
  en siete temas —trabajo, símbolos, gente, naturaleza, animales, comida, viajes,
  ocio— y cada uno con **palabras clave en castellano**.
- La búsqueda va por esas palabras y no por el carácter: antes era
  `e.includes(q)`, así que sólo encontraba si escribías el emoji. Ahora «plata»,
  «reunión», «música» (sin acento también) y «perro» encuentran lo que uno espera.
  La línea de abajo dice cuántos se están viendo.
- **Agrupar por texto y por número** (#34): una sección por valor distinto, en
  orden alfabético (con números adentro) o numérico según el tipo, y las filas sin
  valor al final en «sin valor». Funciona también como segundo nivel y en el
  tablero (una columna por valor).

### Cambiado

- El importe de un CSV ya no es la columna por defecto para agrupar: al importar
  se prefiere estado/selección, después fecha y recién ahí cualquier otra
  agrupable. Desde que un número se agrupa, agrupar un importe daba una columna
  por importe.
- `verificar-agrupar-tabla.mjs`, `verificar-iconos.mjs` y
  `verificar-numeros-y-orden.mjs` se ajustaron al contrato nuevo (un número **sí**
  es agrupable; el aviso de «sin coincidencias» ahora es una línea de cuenta).

### Pruebas

- `scripts/verificar-emojis-agrupar.mjs`: **23 comprobaciones** (cantidad,
  categorías, búsqueda por palabra y sin acento, sin resultados, elegir y guardar;
  agrupado por texto y por número, orden de cada uno, filas sin valor, tablero y
  recarga).
- Barrido completo: **1109/1109 en 62 suites**.

## [0.44.0] — 2026-11-26

Ola 27: **automatizaciones** (informe #19). El último «L» del núcleo.

### Agregado

- Panel **«Automatizar»** en la barra de la base (`[data-autos-btn]`): lista de
  reglas con **interruptor**, nombre editable, **disparador**, **acción**, resumen
  en criollo y **registro** de las últimas ejecuciones.
- Disparadores: **se crea una fila**, **cambia una propiedad** (con la opción que se
  elija) y **llega la fecha de una propiedad**.
- Acciones: **poner una opción**, **poner un valor** (texto, número, casilla) y
  **crear una fila**.
- `correrAutos` se llama desde `addRow` y `updateCell`; `correrAutosDeFecha` lo
  llama el reloj de la app (al abrir y cada minuto), y **no repite** la misma fila
  el mismo día (`autoCorridas`, tope de 300 claves).
- `lib/automatizaciones.ts`: qué dispara, qué valor escribe cada acción, qué texto
  mostrar y la clave de «ya corrió hoy».

### Decisiones

- **Guarda contra recursión**: una automatización que escribe una celda no dispara
  automatizaciones. Sin eso, dos reglas que se pisan —o una que se dispara a sí
  misma— dejan la app en un bucle infinito. La suite lo prueba con una regla que
  escribe la misma opción que la dispara.
- Las acciones **no inventan datos** fuera de la base: una app local sin servidor
  no manda correos ni webhooks. Avisos, correo y horarios quedan anotados.
- Una automatización que apunta a una propiedad que ya no existe **se descarta** al
  sanear: una regla que no puede correr es peor que ninguna, porque el usuario cree
  que algo va a pasar.

### Pruebas

- `scripts/verificar-automatizaciones.mjs`: **22 comprobaciones** (alta dispara,
  valor exacto, apagada no hace nada, sin bucle, fecha una vez por día, crear fila,
  panel con interruptor y borrado, recarga y saneado).
- Barrido completo: **1086/1086 en 61 suites**.

## [0.43.0] — 2026-11-26

Ola 26: las dos formas de **meter una base adentro de una página** — incrustada
(#33) y como grilla de widgets (#23). Las dos leen, no copian.

### Agregado

- **Bloque «base» (#33)** (`/base` o «Base de datos incrustada» en el menú «/»):
  muestra una **vista con nombre** de otra base dentro de cualquier página, con su
  filtro, su orden y sus columnas ocultas. Encabezado que abre la base, «+ Nueva
  fila» y aviso si la base ya no existe.
- **Bloque «panel» (#23)**: grilla de **cuatro por fila** con hasta **12 widgets**.
  Cada widget mira una base y una vista y muestra un **número** (cuenta de filas),
  una **tabla corta** o una **lista**; se configura desde su propio menú (base,
  vista, tipo) y se quita sin tocar los datos de la base.
- `lib/vistas.ts`: `configDeVista`, `filasDeVista`, `propsDeVista`, `nombreDeVista`,
  `textoDeCelda` y `cuentaDeVista`, para leer **otra** vista sin pasar por la
  pantalla de la base. La vista **activa** se lee de los campos planos (los que se
  están editando) y una vista cerrada, de su configuración guardada.

### Notas

- Las dos incrustaciones son de **sólo lectura más alta de fila**: editar celdas
  adentro de una página pediría duplicar el andamiaje de la base —selectores,
  chips, fórmulas— y dos lugares donde se edita lo mismo. Un clic en el
  encabezado abre la base para editar; queda anotado como pendiente si hace falta.
- Un bloque `base` sin página y un `panel` sin widgets se sanean a párrafo al
  cargar, igual que ya pasaba con la tabla vacía y el enlace sin URL.

### Pruebas

- `scripts/verificar-base-inline-panel.mjs`: **33 comprobaciones** (vista con
  filtro, orden y columnas ocultas en la incrustación, datos vivos, aviso de base
  inexistente, cuatro widgets por fila, los tres tipos, configurar y quitar,
  comandos «/», saneado y recarga).
- Barrido completo: **1064/1064 en 60 suites**.

## [0.42.0] — 2026-11-26

Ola 25: **vistas con nombre** (informe #32). La base separa sus **datos** de la
**forma de mirarlos**: la misma tabla se abre como «Pendientes», «Todo» o «Este
mes», cada una con su tipo, su filtro, su orden y su agrupación, sin duplicar una
sola fila.

### Agregado

- Barra de **vistas con nombre** encima de la de tipos (`[data-vistas]`,
  `[data-vista-tab]`, `[data-vista-nueva]`). La vista activa tiene menú
  (`[data-vista-menu]`) con renombrar (`[data-vista-nombre]`), duplicar y borrar.
- Cada vista guarda **tipo + filtro + orden + agrupación + subagrupación +
  columnas ocultas + anchos + colapsadas + cálculos**. Cambiar de vista restaura
  todo eso; cambiar de **tipo** (tabla ↔ board) ya no toca la configuración.
- `addVista`, `renombrarVista`, `borrarVista`, `setVistaActiva` en el store; la
  última vista no se puede borrar y borrar una vista **no** borra filas.
- Una base creada por API queda con su vista creada, así la barra y el guardado
  por vista tienen siempre a qué agarrarse.

### Cambiado

- **La configuración dejó de ser por tipo de vista y pasó a ser por vista con
  nombre** (`viewConfig` se indexa por id de vista y no por `DbView`). Antes,
  filtrar la tabla y pasar al board daba dos filtros distintos; ahora cada vista
  con nombre es un tipo con su configuración, que es como funciona la app de
  referencia. Un respaldo anterior abre con **una** vista que hereda el nombre y
  la configuración del tipo que tenía; las configuraciones guardadas de los otros
  tipos se descartan (eran de pestañas, no de vistas).
- `setView` ya no guarda/restaura por tipo: sólo cambia cómo se mira la vista
  activa. `verificar-vistas-config.mjs` se reescribió para el contrato nuevo.

### Pruebas

- `scripts/verificar-vistas-nombre.mjs`: **39 comprobaciones** (una vista por
  defecto, dos vistas con filtros distintos sobre las mismas filas, tipo y
  agrupación por vista, datos compartidos, renombrar, duplicar, borrar sin tocar
  filas, la última no se borra, recarga y saneado).
- Barrido completo: **1031/1031 en 59 suites**.

## [0.41.0] — 2026-11-26

Ola 24: **relación entre bases (#15)** y **rollup (#16)**, más tres achiques que
iban con ellos (#30, #36, #12). Es la ola que desbloquea media docena de ítems que
esperaban «relación».

### Agregado

- **Propiedad Relación (#15).** La celda guarda **ids de filas** de la otra base,
  no copias: si el título cambia allá, acá se ve el nuevo sin tocar nada. Se elige
  con un selector que busca entre las filas del destino (`[data-relacion-opcion]`)
  y se muestra como chips con el título; un clic lleva a la fila.
- **Relación de dos vías**: al crearla se puede pedir «mostrar la columna del otro
  lado», que crea la columna espejo y la mantiene sola — escribir de un lado
  escribe del otro, y borrar una de las dos columnas deja a la otra en una vía.
- Una o **varias** filas por celda (`multiple`), y limpieza de referencias cuando
  se borra una fila destino (si no, el rollup contaría fantasmas).
- **Propiedad Rollup (#16)**: agrega sobre las filas relacionadas — contar,
  mostrar, únicos, suma, media, mediana, mín, máx, rango y marcados — sobre
  cualquier campo de la base destino. Se configura en el menú de propiedades
  (`[data-prop-rollup]` → `[data-rollup-relacion|calculo|campo]`) y **no guarda
  nada**: se calcula al leer, como una fórmula.
- **Portada con imagen propia (#12)**: subir un archivo (se guarda dentro del
  workspace como data URL, con tope de 1,5 MB) o pegar una URL, además de los
  doce degradados.
- Panel de **opciones** de una selección/estado (`[data-prop-opciones]`):
  renombrar, crear, borrar y **reordenar arrastrando** (#30) o con los botones.

### Corregido

- **El buscador de la base no encontraba lo que se ve.** Sólo miraba la celda de
  cada propiedad: nada escrito en una columna calculada (fórmula o rollup) y nada
  del título de una fila relacionada (la celda guarda ids) aparecía. Ahora busca
  sobre el texto visible: celdas, nombres de opción, títulos relacionados y
  resultados calculados (#36).
- Una fila relacionada borrada dejaba ids colgando en las otras bases.
- `withPage` devuelve un **parcial**: usar `.pages` y devolver ese mapa como
  estado no guardaba nada (la relación de una vía no se creaba desde la API).

### Pruebas

- `scripts/verificar-relaciones-rollup.mjs`: **35 comprobaciones** (alta con
  destino y espejo, chips, relación que no copia datos, referencia rota señalada,
  dos vías de ida y vuelta, los diez cálculos, rollup que sigue al destino,
  saneado y recarga, formulario).
- `scripts/verificar-achiques.mjs`: **26 comprobaciones** (opciones con arrastre y
  su efecto en el tablero, buscador sobre opciones/relaciones/fórmulas, portada
  subida y por URL con su tope y su saneado).
- Barrido completo: **990/990 en 58 suites**.

## [0.40.0] — 2026-11-26

Ola 23: **subagrupar y agrupar por fecha** — lo que faltaba del ítem #34.

### Agregado

- **Agrupar por una propiedad de fecha.** Una fecha no tiene opciones: los
  grupos se calculan de los valores que hay, en tramos de **día, semana (de lunes
  a domingo), mes o año**, y se nombran («septiembre 2026», «semana del 23 nov»,
  «2026»). El tramo se elige en el mismo menú «Agrupar» (`[data-granularidad]`) y
  se guarda con la base (`granularidadFecha`).
- **Subagrupar**: un segundo nivel dentro de cada sección (`subGroupBy`), con su
  propia cabecera (`[data-subgrupo-tabla]`), contador y plegado. Las claves del
  segundo nivel llevan su propiedad y su grupo padre, así plegar «facturado» en
  septiembre no pliega el «facturado» de noviembre.
- `lib/grupos.ts`: `claveDeFecha`, `nombreDeFecha`, `gruposDe` y `claveDeValor`.
  Las claves de fecha van con prefijo `f:` (para no chocar con ids de opciones) y
  en formato ordenable, así ordenar las claves es ordenarlas en el tiempo.
- El **tablero también agrupa por fecha**: sus columnas salen de los mismos
  grupos, con «sin fecha» al final.
- El «+» de un grupo de fecha crea la fila con una fecha del tramo (el primer día),
  no con el tramo: `groupBy` guarda fechas, no etiquetas.

### Corregido

- Agrupar por una propiedad **sin opciones** (fecha, persona, casilla) dejaba una
  sola columna «Sin agrupar» y una tabla plana: el agrupado leía `prop.options`
  directamente. Ahora pasa por `gruposDe`, que resuelve las dos formas.
- Una fila sin valor en la propiedad de agrupación desaparecía del tablero en vez
  de caer en «sin estado»: ahora entra al último grupo, como en la tabla.

### Pruebas

- `scripts/verificar-subgrupos-fecha.mjs`: **35 comprobaciones** (los cuatro
  tramos, la semana que empieza el lunes, el orden cronológico, el subgrupo que se
  pliega sin arrastrar a su gemelo, el «+» con fecha, la recarga y el tablero).
- Barrido completo: **929/929 en 56 suites**.

## [0.39.0] — 2026-11-26

Ola 22: **el agrupado llega a la vista Tabla** (informe #34, que estaba en
«Parcial» justamente por esto).

### Agregado

- **Secciones de grupo en la tabla**, como en la app de referencia: cabecera con
  el nombre de la opción, cuántas filas tiene, plegar/desplegar y un «+» que crea
  una fila **ya dentro del grupo**. Atributos `[data-grupo-tabla]`,
  `[data-grupo-nombre]`, `[data-grupo-toggle]`, `[data-grupo-agregar]`.
- Control **«Agrupar»** en la barra de la base (`[data-menu-agrupar-btn]`): elige
  la propiedad y se puede quitar con «Sin agrupar». Sólo ofrece columnas
  agrupables (`estado`, `selección`, `multiselección`, `persona`, `casilla`):
  agrupar por un importe da una sección por fila, que no es agrupar.
- `agrupable()` en `lib/props.ts` (la tercera de las tres: `agrupable`,
  `ordenable`, `filtrable`).

### Corregido

- **El agrupado existía y no se veía.** `groupBy` se guardaba (lo escribe el
  importador de CSV y lo traen las bases de ejemplo) y sólo lo usaba el tablero:
  en la tabla la base se veía plana y no había forma de elegir el agrupado.
- **Una celda de número vacía mostraba `$ 0,00`.** `Number("")` es 0; una fila
  sin importe no tiene importe. `formatearNumero` devuelve vacío.
- **«Sin agrupar» no hacía nada**: el tablero cae al primer estado cuando
  `groupBy` está vacío y la tabla usaba ese respaldo. La tabla distingue ahora
  «agrupado por X» de «sin agrupar».

### Pruebas

- `scripts/verificar-agrupar-tabla.mjs`: **35 comprobaciones** (secciones, orden
  por opciones, contadores, plegado que sobrevive a la recarga, alta dentro del
  grupo, sub-ítems que no se separan de su padre, el tablero intacto y la celda
  vacía).
- Tres suites se volvieron **independientes del orden de filas** (leían celdas por
  índice y una tabla agrupada las reordena): `formulas-propiedad`, `vistas` y
  `numeros-y-orden`. Ese era un defecto de las pruebas, no de la app.
- Barrido completo: **894/894 en 55 suites**.

## [0.38.0] — 2026-11-26

Ola 21: **los defectos que la app ya tenía**, encontrados recorriéndola con una
auditoría propia (`scripts/auditar-superficies.mjs`: abre las 9 vistas, los
paneles, el mapa, la paleta, la configuración y el editor y mira la consola) y no
en la lista del informe. Cuatro arreglos, todos visibles para quien usa la app:

### Agregado

- **Formato de número en la propiedad Número**: `número`, `moneda`,
  `porcentaje` y `compacto`, con panel propio en el menú de propiedades
  (`[data-prop-formato]` → `[data-formato="moneda"]`). La celda **muestra** el
  valor formateado y **edita** el crudo: `48000` se ve `$ 48.000,00` y al entrar
  a escribir aparece `48000`, no una pelea con los puntos y el símbolo.
- `lib/props.ts` expone `formatearNumero(valor, formato)` y tres predicados que
  dicen qué se puede hacer con cada tipo: `agrupable`, `ordenable`, `filtrable`.
- `Shell` (el marco de la configuración y demás diálogos) acepta atributos
  `data-*` y publica `aria-label`: la pantalla de configuración ahora es
  localizable como `[data-settings]` con sus pestañas en `[data-ajustes-tab]`.
- Las columnas del tablero llevan `data-board-columna`/`data-board-grupo` y las
  tarjetas `data-board-card`.

### Corregido

- **`numberFormat` era un campo huérfano.** `lib/csv.ts` lo escribía al importar
  y ningún componente lo leía: un importe de 1.250.000 se veía «1250000» en la
  tabla, en el pie y en el texto exportado. Ahora se aplica en los tres, se
  guarda en la propiedad y el saneador lo conserva (un valor inventado vuelve a
  `numero`).
- **No se podía ordenar por estado.** El menú «Ordenar por» filtraba a
  texto/número/fecha/título, justo las columnas que uno *no* ordena en un
  tablero. Ahora usa `ordenable` y deja también estado, selección, persona y
  casilla.
- **El filtro ofrecía columnas sin valor.** Botones y fórmulas aparecían en
  «Añadir condición» aunque no tienen celda guardada; elegirlos daba un filtro
  que nunca coincide. Ahora usa `filtrable`.
- **El CSV dejaba el tablero en una sola columna «sin grupo».** El importador
  ponía `groupBy` en la **primera** columna (a menudo el título o un importe):
  el tablero se abría con todas las filas amontonadas. Ahora agrupa por la
  primera columna agrupable.

### Pruebas

- `scripts/verificar-numeros-y-orden.mjs`: **36 comprobaciones** sobre los tres
  defectos, incluida la recarga (el saneador conserva el formato) y el camino
  real del CSV (input de archivo → tarjetas repartidas 2 + 1).
- Barrido completo: **859/859 en 54 suites**.

## [0.37.0] — 2026-11-26

Ola 20: **fórmulas como propiedad** (informe #17).

### Agregado

- Nuevo tipo de propiedad **Fórmula**: la celda **no guarda nada**, se calcula al
  leer con las otras propiedades de la fila. Igual que los backlinks o las
  menciones: un valor guardado se desincroniza con la primera edición de la celda
  de la que depende, y entonces la columna miente tranquila.
- Lenguaje propio en `lib/formulas.ts` (parser de descenso recursivo, **sin
  `eval`**): `prop("…")`, `if(…)`, `concat(…)`, `length`, `upper`, `lower`,
  `round(x, n)`, `min`, `max`, `abs`, `today()`, `days(a, b)`, `year/month/day`, con
  `+ - * / %`, comparaciones, `&&`, `||`, `!` y paréntesis.
- `prop()` devuelve el **nombre** de la opción en una selección o estado, no su id:
  `if(prop("Estado") = "Terminado", …)` es lo que uno escribe.
- Editor de fórmula con **prueba en vivo contra la primera fila** y ejemplos a un
  clic; se abre desde la celda o desde la lista de propiedades.
- Una fórmula rota muestra `#` y el motivo en la celda, sin romper la tabla. Un
  error de fórmula no puede llevarse puesta la vista: el error es de la fórmula.
- El saneado degrada a texto una propiedad `formula` **sin** expresión (no hay nada
  que calcular) pero conserva la que no compila, que es la única forma de poder
  corregirla.
- Alcance deliberado: **no lee otras bases**. Una fórmula que depende de otra tabla
  necesita que esa tabla exista y esté cargada; eso es la *relación* (#15) y tiene
  su propia decisión de arquitectura.
- `verificar-formulas-propiedad.mjs` **17/17**.

## [0.36.0] — 2026-11-26

Ola 19: **filtros en ⌘K** por tipo, persona y fecha (informe #37).

### Agregado

- La paleta acota los resultados: **clase de página** (páginas, bases, carpetas),
  **persona** (la que aparece mencionada en el texto —menciones de 0.33.0— o
  asignada en una fila de una base) y **orden** (relevancia o última edición).
- Los filtros se aplican **después** de encontrar la coincidencia, no antes:
  filtrar antes cambiaría lo que significa «coincide» según el filtro y la lista
  dejaría de ser explicable.
- Los filtros **no sobreviven al cierre** de la paleta: al reabrir, la lista vuelve
  a la de siempre. Un filtro activo que quedó de la vez anterior esconde resultados
  sin decir por qué.
- `lib/search.ts` expone `claseDe`, `mencionaA` y `FiltroBusqueda`; la paleta sólo
  dibuja los controles.
- `verificar-paleta-filtros.mjs` **12/12**.

## [0.35.0] — 2026-11-26

Ola 18: **galería de plantillas** (informe #51).

### Agregado

- **Seis plantillas** para empezar sin la hoja en blanco: acta de reunión, proyecto,
  revisión semanal, lista de lectura (con base), seguimiento (con base) y página de
  wiki. Se abren desde «Plantillas» en la barra lateral, que antes llevaba a la
  paleta de comandos y no hacía nada parecido a una plantilla.
- Una plantilla es una página **armada en el momento** con ids nuevos: aplicarla dos
  veces da dos páginas independientes, no dos vistas del mismo contenido.
- Las que traen base la crean con propiedades de verdad (`title`, `text`, `status`
  con opciones y colores, `date`, `person`), agrupada por estado y con **una fila de
  ejemplo** para que se vea cómo se usa.
- Regla de contenido: estructura y preguntas, **no relleno**. Un texto de ejemplo
  que hay que borrar se ve como trabajo hecho; un encabezado vacío se ve como tarea.
- Buscador por nombre y descripción; la galería se cierra sin crear nada.
- `verificar-plantillas.mjs` **14/14**.

## [0.34.0] — 2026-11-26

Ola 17: **importar CSV como base de datos** (informe #58).

### Agregado

- «Importar CSV» en la barra lateral: el archivo entra como **base real**
  —propiedades, filas y tipos— y no como texto pegado, así que se puede filtrar,
  ordenar, agrupar y sumar con lo que ya existe.
- **Separador detectado**, no asumido: `,`, `;` y tabulación. En una planilla en
  español el separador suele ser `;` porque la coma es el decimal; asumir `,`
  rompía la mitad de los archivos.
- **Comillas RFC 4180**: comas y `;` dentro de comillas, saltos de línea dentro de
  una celda y `""` como comilla escapada. BOM de Excel descartado.
- **Tipos por columna mirando todas las filas**: número (con coma decimal), fecha,
  casilla (sí/no/x) y texto. `03/04/2026` se lee como **3 de abril**: adivinar el
  otro orden sería inventar datos.
- Una columna de texto con pocos valores distintos **y cortos** se ofrece como
  selección («Estado: pendiente/cerrado»); una de notas largas queda como texto.
  Ante la duda, texto: convertirlo después es un clic, recuperar lo perdido no.
- Celdas vacías no se guardan como `0` ni como cadena vacía; nombres de columna
  repetidos o vacíos se arreglan; las filas completamente vacías se descartan.
- `verificar-csv.mjs` **18/18**.

## [0.33.0] — 2026-11-26

Ola 16: **menciones en el texto** (informe #45).

### Agregado

- `@` abre el menú de menciones: las **personas** del workspace y tres **fechas
  rápidas** (`@hoy`, `@mañana`, `@ayer`). Se escribe para filtrar, `↵` inserta,
  `esc` cancela sin dejar restos.
- La mención guarda el **dato**, no el texto: `data-mencion="p2"` para la persona y
  `data-fecha="2026-12-05"` para la fecha. El texto visible («5 dic 2026») se lee
  bien hoy y no dice nada dentro de dos semanas; el atributo sí.
- `@` pegado a una palabra no abre nada: `usuario@dominio` sigue siendo un correo.
  Y el `@` no se escribe en el bloque, así que cancelar no deja una arroba suelta
  —ni, peor, dentro del `<span>` anterior, donde ningún regex la encuentra—.
- El saneador conserva `data-mencion` y `data-fecha` **validados** (id con forma de
  persona, fecha ISO) y descarta el resto dejando el texto: una mención a «alguien»
  inventado no es un vector.
- `lib/menciones.ts` expone `mencionesEn(html)` para leer las menciones del
  documento. Igual que con los enlaces y los backlinks, **no hay índice**: un
  índice de menciones se desincroniza con la primera edición.
- El redondeo del «pill» va por atributo en `globals.css` porque el saneador
  conserva atributos, no clases.
- Verificado: `verificar-menciones.mjs` **15/15**.

## [0.32.0] — 2026-11-26

Ola 15: **bandeja de entrada** real (informe #42).

### Agregado

- **Bandeja de entrada** con las tres cosas que estaban repartidas: comentarios sin
  resolver, tareas atrasadas de las bases y páginas cuya verificación venció.
  Filtros por tipo, contador real en la barra lateral y salto a la página.
- Un aviso **no se «marca como leído»**: desaparece cuando se resuelve el hecho que
  lo generó. Una bandeja que se puede vaciar sin arreglar nada es otro mentiroso.
- Antes la entrada «Bandeja de entrada» abría la paleta de comandos y mostraba un
  **«3» escrito a mano** que no medía nada. Ahora el número sale de los datos.

### Corregido

- **Auditoría del informe** `notion-vs-nook.md`: la columna de estado del cuadro
  detallado se había quedado atrás en once filas y decía «No» en cosas hechas
  desde 0.18.0–0.25.0 (multimedia, enlaces entre páginas, backlinks, color,
  tipografía, plantillas de fila, vista Feed, cálculos al pie, filtros AND/OR). Se
  auditó fila por fila contra este CHANGELOG y contra el código; los porcentajes
  ahora salen de ese recuento: **23 cerradas, 18 a medias, 20 sin empezar** de 61
  filas. El plan de olas también se corrigió: **#20 y #31 ya estaban hechos**.

### Verificación

- `verificar-bandeja.mjs` **15/15**. Barrido completo: **747 comprobaciones en 48
  suites**.

## [0.31.1] — 2026-11-26

### Corregido

- Las acciones de comentarios ya **no lanzan** con argumentos basura
  (`addComentario(null)`, `undefined`, `0`): la suite de seguridad les pasa
  valores imposibles a las 91 acciones del store y la app tiene que seguir en pie.
  Un texto que no es texto no es un comentario vacío: se descarta.
- `verificar-grafo` comprueba «más enlazada» contra el grado calculado desde el
  store en vez de esperar un título fijo: al agregar enlaces a los datos de
  ejemplo, la página más enlazada pasó a ser otra.

## [0.31.0] — 2026-11-26

Ola 14: **mapa de enlaces del workspace** (informe #41).

### Agregado

- **Mapa de enlaces** en el menú del espacio de trabajo: todas las páginas como
  nodos y los enlaces internos como flechas. Responde dos preguntas que la lista
  de páginas no contesta: qué está conectado con qué, y qué quedó suelto.
- El índice se **deriva** de los enlaces del documento en cada consulta, igual
  que los backlinks: un índice guardado se desincroniza con la primera edición.
  Cuenta los enlaces de los bloques (también los de un toggle cerrado) y los de
  las celdas de tabla.
- Un enlace repetido dibuja **una** flecha; un enlace a sí misma no dibuja bucle;
  una página en la papelera no aparece.
- Posiciones **deterministas** por anillos, sin simulación de fuerzas: el mapa se
  ve igual cada vez que se abre, así que dos capturas del mismo workspace son
  comparables. La página más enlazada va al centro.
- «Ocultar sueltas», buscador que atenúa el resto y clic en un nodo para abrir esa
  página.
- Los datos de ejemplo ahora traen **enlaces internos** (Wiki del equipo →
  Roadmap, Ingeniería, Diseño, Notas de reunión): sin ellos el mapa abría con
  todas las páginas sueltas y no mostraba para qué sirve.
- Verificado: `verificar-grafo.mjs` **14/14**.

## [0.30.0] — 2026-11-26

Ola 13: **«Mis tareas»**, el panel transversal (informe #40).

### Agregado

- La barra lateral tiene **Mis tareas**, con el número de atrasadas. Abre un panel
  con lo asignado a *Vos* en **todas** las bases del workspace, agrupado por
  vencimiento: atrasadas, hoy y mañana, más adelante, sin fecha.
- La consulta vive en `lib/misTareas.ts` y no en el componente: recorre las bases,
  se queda con las que tienen una propiedad **Persona**, y descarta lo terminado.
- **«Hecha»** se reconoce por dos vías: la última opción de la propiedad de estado
  (el orden que se ve en el tablero) o una propiedad `checkbox` marcada. No se
  adivina por el nombre del estado: «Hecho» en un tablero no siempre es el último
  de otro.
- Una fila **sin fecha** va a «Sin fecha», no a «Atrasadas»: sin fecha no hay
  atraso que reclamar.
- Cada fila lleva a su base y cierra el panel; el buscador del panel filtra por
  título de la fila y por nombre de la base.
- Verificado: `verificar-mis-tareas.mjs` **12/12**.

## [0.29.0] — 2026-11-26

Ola 12: **comentarios** en tres niveles (informe #44).

### Agregado

- **Hilos de comentarios** anclados a la página, a un bloque o a un **fragmento**
  seleccionado. El panel se abre desde la barra superior (con contador de hilos sin
  resolver) o desde el botón de comentario que aparece al pasar el mouse por un
  bloque.
- El fragmento se guarda como **texto citado**, no como posición en el HTML: una
  edición del bloque invalidaría cualquier desplazamiento y el comentario
  terminaría apuntando a otra frase.
- Un nivel de respuestas (como la app de referencia: más profundidad no se lee en
  una barra lateral), **resolver** (el hilo sigue guardado, en su pestaña) y borrar.
- El autor es *Vos* (`AUTOR_LOCAL`): la app es local y de un solo usuario, así que
  no hay miembro activo en el modelo y firmar con otro nombre sería mentir.
- Saneado: un comentario sin texto no se guarda; uno anclado a un bloque que ya no
  existe se conserva **como comentario de página** — perder la nota es peor que
  perder el ancla; topes de 200 hilos por página y 50 respuestas por hilo.
- Verificado: `verificar-comentarios.mjs` **16/16**.

## [0.28.0] — 2026-11-26

Ondécima ola del informe `notion-vs-nook.md`: la vista **Gráfico** y la propiedad
**Botón**.

### Agregado — vista Gráfico (informe #22)

- Novena vista de una base: **barras**, **barras horizontales**, **línea**, **dona**
  y **número**, todo en SVG escrito a mano (la app no tiene dependencias de
  dibujo, así que el gráfico pesa lo que pesa el documento y sale igual en
  pantalla, en el HTML exportado y en el PDF).
- Se eligen tres cosas: qué propiedad numérica se resume (`number`, `progreso`),
  por cuál se agrupa (`select`, `status`, `multiselect`, `person`, `checkbox`) y
  con qué cálculo (`suma`, `promedio`, `conteo`, `máximo`, `mínimo`). La
  configuración se guarda en la base (`Database.grafico`) y sobrevive a la recarga.
- `lib/chart.ts` decide **qué se resume** y el componente sólo dibuja: así las
  cinco formas no pueden dar números distintos para la misma tabla.
- Tres decisiones que se ven en los números: una celda que no es numérica no vale
  cero (se descarta del resumen), el promedio divide por las celdas que sí tenían
  número, y las filas sin categoría forman su propio grupo («Sin valor») en vez de
  desaparecer — si no, los totales no cerrarían con la tabla de al lado.
- El gráfico muestra lo mismo que la tabla: si la base tiene filtros, se aplican.
- Sin agrupar queda un solo punto con el total, y «sin número» permite contar
  filas sin necesitar una columna numérica.

### Agregado — propiedad Botón (informe #18, primera tajada)

- Tipo de propiedad `boton`: la celda no guarda nada, la **propiedad** lleva la
  acción (`accion`) y la fila sólo muestra el botón. Dos acciones: abrir un enlace
  (en otra pestaña, `noopener`) o abrir una página del workspace.
- Sin acción el botón dice **«Configurar»** y abre el formulario; no finge ser un
  botón que funciona. Configurar guarda con el mismo `urlDeEnlace` que las fichas
  de enlace (`https://` de más, `javascript:` de menos) y el panel se dibuja en
  coordenadas de la ventana para que el scroll horizontal de la tabla no lo corte.
- La acción de página guarda el **id**, no el título: renombrar la página no rompe
  el botón. El saneador conserva un botón sin configurar y degrada a texto uno con
  una acción que no se puede usar.
- El formulario de la base no pide rellenar botones (no hay nada que rellenar).

### Verificado

- `verificar-graficos.mjs` **20/20** y `verificar-botones.mjs` **16/16**. Barrido
  completo: **690 comprobaciones en 44 suites**, 0 fallas. Las suites de calendario
  y de vistas volvieron a ajustarse —ahora son nueve vistas—, otra vez al hecho
  nuevo y no al revés.

## [0.27.0] — 2026-11-26

Décima ola del informe `notion-vs-nook.md`: enlaces guardados y bloques
sincronizados, las dos cosas que hacían falta para que una página pueda citar algo
sin copiarlo.

### Agregado — enlaces guardados (informe #9)

- Tipo de bloque `bookmark`: una URL se guarda como **ficha** con título,
  descripción y dominio. El dominio se lee de la propia URL; los metadatos **no**
  se piden a la página, porque la app es local y fingir que los puede leer sería
  mentir sobre lo que hace.
- La URL se normaliza con el mismo `enlaceDe` de las celdas de tipo enlace: sin
  esquema se completa `https://` y un `javascript:` no es una ficha.
- Un enlace de YouTube (`watch?v=`, `youtu.be`, `/shorts/`) o de Vimeo ofrece
  **verlo embebido** en un reproductor `youtube-nocookie`; cualquier otro enlace es
  ficha y nada más, en vez de ofrecer un reproductor que no va a andar.
- Comando `/enlace guardado`. Editar la ficha relee lo guardado (el formulario
  nace con el bloque, así que sin eso «editar» mostraba lo viejo), y cancelar una
  ficha vacía la devuelve a párrafo: si no, quedaba un bloque que desaparecía al
  recargar.
- El buscador global encuentra las fichas por su título (el `html` está vacío a
  propósito) y el Markdown exportado las escribe como `[título](url)`.

### Agregado — bloques sincronizados (informe #3)

- Tipo de bloque `synced`: no guarda contenido, guarda **dos ids** (página y
  bloque) y se dibuja leyendo el original. Editar el original cambia todas las
  copias; las copias no se editan (`pointer-events: none`, sin `contentEditable`),
  que es lo que evita tener el mismo texto escrito en dos lugares distintos.
- Se copia con el menú contextual del bloque («Copiar como bloque sincronizado») y
  se pega con «Pegar bloque sincronizado aquí», o con el comando `/sincronizado`.
  La referencia copiada vive en la UI efímera: es un portapapeles, no un dato.
- Tres casos resueltos que un `include` ingenuo no resuelve: si el original se
  borra la copia **avisa** y se puede quitar («Quitar» la vuelve párrafo y suelta
  la referencia); una copia de una copia no se dibuja (si no, A→B→A cuelga la
  pestaña); y apuntar a sí mismo se rechaza igual que un ciclo.
- La cabecera de la copia dice de qué página viene y lleva al original.
- El `.md` y el HTML/PDF exportados llevan el **contenido** del original, no una
  referencia que afuera no significa nada: los exportadores reciben un
  `resolverSincronizados(pages)` en sus opciones.

### Cambiado

- `lib/enlaces.ts` nuevo: un solo lugar decide qué es una URL usable, cómo se lee
  el dominio y qué video se puede embeber. Lo usan el saneador, el bloque, el
  buscador y los exportadores.

### Verificado

- `verificar-enlaces-guardados.mjs` **17/17** y `verificar-sincronizados.mjs`
  **16/16**. Barrido completo: **654 comprobaciones en 42 suites**, 0 fallas.

## [0.26.0] — 2026-11-26

Novena ola del informe `notion-vs-nook.md`: sub-ítems en las bases y vista
Formulario.

### Agregado — sub-ítems (informe #26)

- Una fila puede **colgar de otra** (`DbRow.parentId`). La tabla la dibuja sangrada
  justo debajo de su padre, con un **chevron** en las filas que tienen hijos para
  plegarlas; el plegado se guarda (`Database.hijosOcultos`) y sobrevive a la
  recarga. El botón «+» de cada fila crea un sub-ítem suyo y lo abre para escribir.
- **Es jerarquía plana, no filas anidadas**: la fila sigue siendo una fila. El
  respaldo, los filtros, el orden y las demás vistas (board, galería, cronología,
  calendario, feed) la leen igual que antes, sin saber que tiene padre.
- Recorte opcional por **`jerarquia`**: todas, sólo padres, sólo sub-ítems. Se
  guarda con la base, no con la vista, porque describe los datos, no cómo mirarlos.
- Lo que un dato así puede romper, resuelto en el saneador y en el store: un
  `parentId` que apunta a una fila inexistente se descarta al cargar; `setRowParent`
  rechaza a la propia fila y cualquier movimiento que cierre un **ciclo** (sube por
  la cadena del padre propuesto y se detiene si se encuentra); y `deleteRow` **no
  borra en cascada**: los hijos suben al abuelo, o al primer nivel si el padre
  borrado era raíz. Borrar un padre por error no se lleva el trabajo de nadie.
- Verificado: `verificar-subitems.mjs` **18/18**.

### Agregado — vista Formulario (informe #21)

- Octava vista de una base: la misma tabla leída como formulario, con un campo por
  propiedad y un botón «Enviar» que **crea una fila** con esos valores. Lo cargado
  aparece en la tabla, el board y el calendario como cualquier otra fila; no hay una
  «tabla de respuestas» aparte.
- El formulario **no pide** las propiedades que calcula la app (creado el, editado
  el, ID único) ni las de adjuntos o verificación: un formulario no puede inventar
  una fecha de creación, y subir bytes necesita el bloque multimedia.
- Valida antes de crear la fila: el título es obligatorio y un email sin dominio o
  una URL imposible se marcan en el campo con el mismo criterio con el que la tabla
  arma el enlace (`enlaceDe`), así no entra basura que después haya que limpiar a
  mano.
- Mientras se ve el formulario se ocultan las acciones de la tabla (buscador,
  Propiedades, Plantillas, «Nueva»): al lado de «Enviar», «Nueva» crearía una fila
  vacía sin pasar por los campos.
- Un formulario **compartible** (que lo llene otra persona) necesita servidor; queda
  fuera del alcance local de la app y así se anotó en el informe.
- Verificado: `verificar-formulario.mjs` **14/14**.

### Cambiado

- Las suites de calendario y de vistas esperaban siete vistas en la barra; ahora son
  ocho. Ambas se ajustaron al hecho nuevo, no al revés.
- **Bug de la suite de sub-ítems**: en la primera corrida «fallaba» «sólo padres» y
  «una fila no puede ser su propio padre». El error estaba en el script, que
  colgaba `p3` de `p1` cuando necesitaba `p3` como raíz; la app estaba bien.

## [0.25.0] — 2026-11-26

Octava ola del informe `notion-vs-nook.md`: las propiedades que faltaban y la wiki
con verificación.

### Agregado — propiedades nuevas (informe #28, resto)

- **URL, Email y Teléfono**: la celda guarda **texto** y el `href` se arma al
  dibujar (`enlaceDe`, en `lib/props.ts`), así lo guardado nunca es HTML y un
  `javascript:` es texto, no un enlace. Sin esquema se completa con `https://`; un
  email pasa a `mailto:` y un teléfono a `tel:` con sólo lo marcable. Lo que no es
  un enlace válido se muestra en punteado, sin `href` (no se esconde).
- **Barra de progreso**: 0–100 en la celda, barra editable y acotada en el acto,
  cálculo al pie (promedio, máximo…) y filtro «es mayor que».
- **Verificación con responsable**: guarda `personaId|YYYY-MM-DD`; el tilde abre
  la lista de miembros, muestra quién y cuándo (fecha en la pista) y se quita
  eligiendo al mismo responsable. Filtro «está verificado».
- **Creado el / Editado el**: derivados de la fila (`createdAt` y un `updatedAt`
  nuevo que se mueve al editar), sin celda: se pueden ordenar y filtrar como
  cualquier fecha y no ensucian el documento.
- **ID único**: correlativo con prefijo de la base (`SDT-1`, `SDT-2`…), repartido
  al crear la propiedad y al agregar filas, con contador propio (`Database.idSeq`)
  que **no** reutiliza números al borrar. Si un respaldo llega sin contador, la
  tabla lo reparte sola (`repartirIds`).
- `lib/props.ts` concentra la lista cerrada de tipos, los valores derivados y las
  reglas de enlace/verificación: la tabla, el Feed, el orden y los filtros leen de
  ahí, así el mismo dato no se interpreta distinto en cada vista.

### Agregado — wiki con verificación (informe #39)

- Cada página se puede **verificar**: queda con responsable, fecha y, si se elige,
  vencimiento (30 días, 90, un año o ninguno). El chip bajo el título es azul con
  tilde; en el **árbol del sidebar** aparece el mismo tilde.
- Vencida, la página **no se desverifica sola**: el chip pasa a ámbar, dice
  «Verificación vencida el …» y avisa cuántos bloques hay para revisar. La marca
  es un hecho, no un permiso: sin servidor, borrarla sola obligaría a un proceso
  en segundo plano que esta app no tiene.
- Se guarda en la página (`Page.verificado`), viaja en el respaldo y su saneado
  exige persona y fecha real (`2026-13-45` se descarta).

### Corregido

- Filtrar por «es mayor que» o «es igual a» dejaba pasar las celdas **vacías** de
  una columna numérica o de fecha (filtrar «progreso mayor que 50» mostraba las
  filas sin progreso). Una celda vacía ahora sólo cumple «no es».

### Verificación

- Suites nuevas: `verificar-propiedades-nuevas.mjs` **29/29** y
  `verificar-wiki.mjs` **16/16**.
- Barrido completo: **589 comprobaciones en 38 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.24.0] — 2026-11-26

Séptima ola del informe `notion-vs-nook.md`: lo que faltaba para escribir y
entregar un documento largo.

### Agregado — exportar a PDF (informe #59)

- *Más → Exportar PDF* (y la paleta de comandos): arma el **mismo HTML autónomo**
  de «Exportar HTML» —imágenes embebidas como `data:` URI— y lo manda al diálogo
  de impresión del sistema desde un `iframe` oculto. Se elige «Guardar como PDF»
  y pagina el motor que ya está en la máquina (el de Chromium, también dentro del
  `.exe`): tipografía real, saltos de página resueltos, cero dependencias nuevas.
- El documento impreso lleva A4 (`@page`), `break-inside: avoid` en figuras,
  tablas, código y citas, y el título de la página en la pestaña.
- Respeta lo plegado: imprime `visibleBlocks`, igual que el editor y el índice.

### Agregado — encabezados plegables (informe #6)

- Un **H1/H2/H3** se pliega con el chevron que aparece al pasar por encima (y
  queda visible mientras está plegado). Esconde su **sección**: todo lo que sigue
  hasta el próximo encabezado del mismo nivel o menor, tenga la indentación que
  tenga.
- El estado se guarda en el bloque (`collapsed`, saneado: sólo `toggle` y
  encabezados) y viaja en el respaldo. El índice, la lectura en voz alta, el mapa
  mental y las cuatro exportaciones usan la **misma** regla (`bloquesOcultos` en
  `lib/utils.ts`), así que nada imprime lo que la pantalla esconde.
- Los desplegables de siempre siguen plegando por indentación; las dos reglas
  conviven sin cambiar el comportamiento de los documentos existentes.

### Agregado — bloques de código con lenguaje (informe #11)

- El bloque de código tiene **selector de lenguaje** (texto, JavaScript,
  TypeScript, JSON, Python, SQL, Bash, HTML, CSS) y resaltado propio: un `textarea`
  transparente sobre un `pre` coloreado, así el caret es el nativo, el pegado es
  texto y ningún `span` de color entra al documento.
- El contenido se guarda escapado en `block.html`, el mismo campo de siempre: los
  documentos viejos abren igual y el respaldo no cambia de forma.
- `Tab` sangra dos espacios, `Escape` suelta el foco, el scroll horizontal va
  sincronizado y el `select` aparece al pasar por el bloque.
- El Markdown exportado lleva el cercado con su etiqueta (```` ```py ````) y
  conserva la sangría; al **importar** un `.md`, la etiqueta del cercado fija el
  lenguaje (con alias: `js`, `py`, `sh`, `tsx`…). El HTML y el PDF salen con los
  tokens pintados.

### Verificación

- Suites nuevas: `verificar-codigo.mjs` **18/18**, `verificar-pdf.mjs` **13/13**,
  `verificar-encabezados.mjs` **14/14**.
- Barrido completo: **544 comprobaciones en 36 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.23.0] — 2026-11-26

Sexta ola del informe `notion-vs-nook.md`: las dos tandas que quedaban a medias.

### Agregado — propiedad de archivos (informe #28, resto)

- Tipo de propiedad **Archivos**: la celda acepta varios adjuntos y guarda **ids**
  (los bytes siguen en `IndexedDB` y su ficha en `files`), así que una fila con PDF
  pesados no engorda el workspace.
- El chip muestra el nombre, abre el visor con un clic y se quita con ✕ **sin**
  borrar el archivo de *Archivos*; si el id no tiene ficha (respaldo restaurado sin
  ese adjunto) el chip queda marcado como «falta» en vez de desaparecer callado.
- Filtro «está vacío / tiene algo» para el tipo nuevo (es lo único que el motor
  puede responder sin depender de IndexedDB), contador de adjuntos en la vista
  lista y «N archivo(s)» en el Feed.

### Agregado — texto pequeño por página (informe #8, resto)

- `⌘⇧.` o *Más → Texto pequeño*: reduce el cuerpo un 14 % y **también los títulos**
  (las tres escalas de encabezado pasaron de `rem` a `em` para heredar el tamaño
  del contenedor), sin tocar el zoom global ni la escala de lectura.
- Es una preferencia de la página: se guarda con ella, viaja en el respaldo y el
  resto del workspace no cambia. Aplica también en modo lectura.

### Corregido

- La barra de vistas de una base se cortaba en ventanas medianas: con siete
  vistas más Filtrar, Ordenar, Buscar, Propiedades y Plantillas no entraba en el
  ancho de la página y los últimos botones quedaban a medias. Ahora envuelve
  (`flex-wrap`), sin cambiar el orden ni el comportamiento.

### Verificación

- Suites nuevas: `verificar-archivos.mjs` **14/14**, `verificar-texto-chico.mjs`
  **10/10**.
- Barrido completo: **499 comprobaciones en 33 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.22.0] — 2026-11-26

Quinta ola del informe `notion-vs-nook.md`: el editor.

### Agregado — bloques multimedia en la página (informe #1)

- `/imagen`, `/video`, `/audio` y `/archivo` insertan el adjunto **dentro** del
  texto, con `caption` editable y control de ancho (25/50/75/100 %).
- El bloque guarda un `fileId` y no los bytes: una sola copia en `IndexedDB`, el
  archivo sigue apareciendo en *Archivos*, quitar el bloque no lo borra y
  duplicar la página no duplica bytes.
- Un `fileId` inválido vuelve a párrafo al cargar (no quedan recuadros rotos); un
  archivo que no está en el dispositivo se avisa en el bloque.
- Exportación: el Markdown lleva el pie y el nombre del archivo; el HTML embebe
  las imágenes como `data:` URI (con presupuesto, igual que el respaldo).
- Lectura en voz alta y contador de palabras incluyen el pie.

### Agregado — enlaces entre páginas y backlinks (informe #4 y #5)

- `/enlace` o `[[` abren un buscador de páginas con teclado (↑↓, ↵, Esc) y pegan
  un enlace interno `?p=<id>` —el mismo formato de «Copiar enlace»— así que
  funciona en otra pestaña y al copiarlo.
- El clic navega dentro de la app (sin recargar) y ⌘+clic lo abre aparte.
- Cada página muestra **«Vinculado desde»** con las que la enlazan; se calcula
  leyendo los bloques y las celdas de tabla, sin índice que mantener.
- El saneador acepta `?p=<id>` y sigue descartando `javascript:` y cualquier
  otro `?…`.

### Agregado — color de texto y resaltado (informe #7)

- Barra flotante al seleccionar: negrita, itálica, subrayado, tachado, 9 colores
  de texto, 9 de resaltado y «sin color».
- Se aplica **por fragmento**, se guarda en el HTML y sobrevive a la recarga.
- El saneador conserva `color` y `background-color` (validados) y descarta el
  resto del `style`; en SSR se filtra en vez de borrarse, para que el primer
  render no pierda el color.

### Corregido

- El pie de la tabla mostraba «Calcular» en todas las columnas a la vez: ahora
  aparece sólo al pasar por la celda (o con el menú abierto).

### Verificación

- Suites nuevas: `verificar-media.mjs` **14/14**, `verificar-enlaces.mjs`
  **16/16**, `verificar-colores.mjs` **9/9**.
- Barrido completo: **475 comprobaciones en 31 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.21.0] — 2026-11-26

Cuarta ola del informe `notion-vs-nook.md`: los filtros de base de datos.

### Agregado — filtros con Y / O (informe #29)

- Varias condiciones a la vez, combinadas con **«todas» (Y)** o **«alguna» (O)**.
- Operadores según el tipo de propiedad: *es*, *no es*, *contiene*, *no
  contiene*, *es mayor que*, *es menor que*, *está vacío*, *tiene algo*, *está
  marcado*, *no está marcado*.
- La condición se muestra escrita («Estado es «En curso»», «Tarea contiene
  «Editor»»), se quita una por una y hay un «Quitar todos los filtros».
- Los filtros **se guardan con la base** y se sanean al cargar: se descarta una
  condición con una propiedad que ya no existe o un operador desconocido, en vez
  de abrir la base vacía y que parezca que se perdieron las filas.
- El motor vive en **`lib/filters.ts`**, separado del componente: qué operadores
  tienen sentido por tipo y si una fila cumple una condición. El filtro simple
  anterior sigue funcionando (compatibilidad) y se aplica además del avanzado.

### Corregido

- El `MenuItem` compartido se comía los atributos `data-*`: un `[data-…]` puesto
  en un ítem de menú no existía en el DOM. Ahora los reenvía.

### Verificación

- `verificar-vistas.mjs` **68/68** (ocho comprobaciones nuevas: una condición
  `3 de 11`, «alguna» `3 filas`, «todas» `1 fila`, quitar una recalculando sin
  recargar, persistencia tras recargar, filtro de texto y limpiar todo).
- Barrido completo: **436 comprobaciones en 28 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.20.0] — 2026-11-26

Tercera ola del informe `notion-vs-nook.md`. Empieza por un hueco que apareció al
ir a implementar los tipos nuevos: **no había ninguna forma de crear una
propiedad desde la interfaz**.

### Agregado — alta, renombre y borrado de propiedades

- Menú **Propiedades** → **Nueva propiedad**: nombre + tipo (texto, número,
  selección, multiselección, estado, fecha, persona, casilla).
- **Renombrar** en línea (lápiz → campo → Enter; se guarda también al salir del
  campo, y un nombre vacío se ignora en vez de dejar una columna sin rótulo).
- **Borrar** una propiedad limpia todo lo que la usaba: la columna, las celdas de
  todas las filas, el ancho guardado, el cálculo del pie, el orden, el filtro, la
  agrupación del board, las plantillas y la configuración de cada vista. El
  título y las dos últimas columnas no se pueden borrar.

### Agregado — propiedad de multiselección (informe #28, primera)

- Una celda guarda **varias opciones a la vez**, con las mismas pastillas y
  colores que la selección simple, y se pueden crear opciones escribiendo.
- En la vista Lista muestra las dos primeras y un `+N`; en Feed, los nombres
  separados por coma.
- Los ids se guardan separados por coma dentro del texto de la celda: el almacén
  sólo admite texto, número, booleano o nulo, así que un arreglo habría roto la
  validación y los respaldos anteriores.

### Verificación

- `verificar-vistas.mjs` **60/60** (seis comprobaciones nuevas: alta de la
  propiedad desde la interfaz, dos opciones en una celda, renombre, persistencia
  tras recargar, borrado completo y tabla usable después).
- Barrido completo: **428 comprobaciones en 28 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.19.0] — 2026-11-26

Segunda ola del informe `notion-vs-nook.md`.

### Agregado — plantillas de fila (informe #20)

- En el panel de una fila, **«Guardar como plantilla»** guarda sus valores (todos
  menos el título, para que dos entradas no se llamen igual).
- El botón **Plantillas** de la barra de la base crea una fila con esos valores,
  dice cuántas plantillas hay y deja borrarlas. Sin plantillas, explica cómo
  crear la primera en vez de mostrar un menú vacío.
- Las plantillas viven en la base: **viajan en el respaldo** y se sanean al
  cargar (sólo celdas de propiedades que existen, tope de 20).

### Agregado — orden por varios criterios (informe #30)

- El menú *Ordenar* **acumula** criterios en vez de reemplazar: el primero manda y
  los siguientes desempatan. Cada uno muestra su posición y su sentido
  (`1 · A→Z`, `2 · Z→A`); un clic más lo invierte y otro lo quita.
- El orden se aplica del criterio menos importante al más importante, que es la
  forma correcta de encadenar comparaciones estables.

### Verificación

- `verificar-vistas.mjs` **54/54** (diez comprobaciones nuevas: plantillas de
  guardar / aplicar / persistir / borrar y orden múltiple real, comprobando que
  los números quedan ascendentes y que los títulos desempatan dentro de cada uno).
- Barrido completo: **422 comprobaciones en 28 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.18.0] — 2026-11-26

Primera ola de lo que falta según el informe `notion-vs-nook.md` (57 funciones
de Notion evaluadas contra el código de Nook).

### Agregado — vista Feed

- Séptima vista de base de datos: cada fila se lee de corrido, con el título
  grande y sus propiedades en texto, como una lista de notas. Un clic en el
  título abre el panel de fila para editar.

### Agregado — pie de cálculo en la tabla

- Cada columna de la tabla puede mostrar un cálculo al pie, elegido desde el
  propio pie: **contar todo, contar valores, contar vacíos, suma, media,
  mediana, mínimo, máximo, rango** y **marcados** (en las casillas).
- El cálculo **se guarda con la vista**: la suma de la tabla no aparece en el
  board, y vuelve al volver a la tabla.
- Si una columna no tiene números no inventa un cero: muestra «—».

### Agregado — tipografía por página

- Menú `⋯` → **Tipografía**: predeterminada, serif o mono. Se guarda con la
  página y el bloque de código conserva su monoespaciada.

### Corregido

- El botón de la barra superior con icono de comentario anunciaba
  `aria-label="Comentarios"` y abría **Compartir** (la misma acción que el botón
  de al lado, y una función que no existe). Ahora usa el icono de compartir y se
  llama por su nombre.

### Verificación

- `verificar-vistas.mjs` **44/44** (doce comprobaciones nuevas entre Feed, pie de
  cálculo y tipografía).
- Barrido completo: **412 comprobaciones en 28 suites, 0 fallas**.
- `tsc --noEmit` limpio y `build:static` OK.

## [0.17.0] — 2026-11-26

Versión de cierre de la ronda de auditoría. Incluye lo último que faltaba del
backlog y deja el proyecto entero verificado: **28 suites, 400 comprobaciones,
0 fallas**, tipos limpios, sitio estático compilado y escritorio empaquetado y
probado en Linux y Windows.

### Agregado — fechas que se escriben a mano

Pedido de usuarios: «editing dates feels terrible, I wish I could type the date
and have the cell auto-format it instead of clicking around» (r/Notion).

- La celda de fecha se abre como **campo de texto**: se escribe `18/11/2026`,
  `18-11-26`, `18.11.2026` o `2026-11-18` y se guarda normalizada como
  `2026-11-18`. `Enter` guarda, `Escape` descarta, vaciar borra la fecha.
- **No se guarda basura**: una fecha imposible (`31/02/2026`) se rechaza y el
  campo se marca en rojo; el valor anterior queda intacto. `new Date()` sola
  convertiría ese 31 de febrero en el 3 de marzo.
- El **selector nativo sigue disponible** con el botón del calendario
  (`showPicker()`), que es lo cómodo para elegir a ojo.

### Cambiado — limpieza

- Se borró el aviso «La página no tiene contenido para mapear» del mapa mental:
  era **código inalcanzable** (el árbol siempre tiene raíz), o sea una promesa
  que la interfaz nunca cumplía.

### Verificación de esta versión

- `verificar-vistas.mjs` **32/32** (nueve comprobaciones nuevas entre columnas
  plegadas y fechas tipeadas).
- Barrido completo: **400 comprobaciones en 28 suites, 0 fallas**.
- `tsc --noEmit` limpio, `build:static` OK, `verificar-lockfile` 535 tarballs.
- Escritorio: `electron-builder` (Windows portable + Linux dir) y
  `verificar-desktop.mjs` bajo Xvfb.

## [0.16.10] — 2026-11-26

### Agregado — colapsar columnas del board

Pedido de usuarios del rubro: «On Board view, the ability to collapse a column»
(r/Notion, 2026). Con seis estados el tablero no entra en pantalla, y mirar una
columna obliga a arrastrar la barra horizontal.

- Cada columna tiene su botón de plegado: queda una **franja de 46 px** con el
  nombre en vertical, el color del estado y el **contador de filas**.
- Se puede **soltar una tarjeta sobre la franja** para moverla a esa columna (la
  columna plegada no deja de aceptar drops).
- El plegado **se guarda con la vista** (como los anchos y las propiedades
  ocultas): cambiar a tabla y volver al board lo conserva, y el saneo de
  respaldos lo valida (ids de hasta 64 caracteres, sin repetidos, tope 40).

### Agregado — verificación

- Cuatro comprobaciones en `verificar-vistas.mjs`: la franja mide menos de 60 px,
  el contador de la columna plegada coincide con las filas reales, el plegado
  sobrevive al cambio de vista y expandir devuelve todas las tarjetas. Total:
  **395 comprobaciones en 28 suites**.

## [0.16.9] — 2026-11-26

### Agregado — índice de la página (`⌘⇧O`)

Sale de la ronda de investigación de usuarios. El pedido, textual, de r/Notion:
«I often find it difficult to navigate long pages. Would you consider adding a
section navigation feature (like a collapsible table of contents or jump links)?».
En el ecosistema, la extensión más popular (Notion Boost) existe en buena parte
por su *sticky page outline*, y el índice nativo tiene una queja concreta: **no
ve los encabezados que están dentro de toggles**. Notas de un usuario que lleva un
registro de sus roces con la app: «there is a single consolidation block in notion
(table of contents, which also doesn't work for headings inside toggles)».

Lo que se agregó, sin dependencias y sin tocar el modelo de datos:

- Panel flotante con **un ítem por encabezado** (`h1`/`h2`/`h3`), jerarquía por
  sangría, texto plano (sin el HTML del bloque) y contador.
- **Clic para saltar**: la sección queda arriba y el índice marca la sección
  activa mientras se desplaza la página.
- **No cuenta lo que no se ve**: los encabezados dentro de un toggle cerrado
  quedan afuera y entran solos al abrirlo (usa `visibleBlocks`, la misma regla
  que la lectura en voz alta).
- Aviso cuando la página no tiene encabezados, botón en la barra superior y atajo
  `⌘⇧O` (también en la ayuda de atajos).

### Agregado — verificación

- Suite nueva `scripts/verificar-indice.mjs`, **14 comprobaciones**: apertura
  desde la barra y por atajo, ítems y jerarquía, texto sin marcado, toggle cerrado
  y abierto, salto medido en píxeles, sección activa, página sin encabezados y
  cierre. Total del proyecto: **391 comprobaciones en 28 suites**.

## [0.16.8] — 2026-11-26

### Corregido — las celdas que apuntan a una opción inexistente

- **Una fila cuyo estado apuntaba a una opción que ya no existe se caía del
  tablero.** El arreglo anterior cubrió la celda vacía; faltaba el valor
  huérfano, que aparece al restaurar un respaldo hecho con otra lista de opciones
  o al importar datos. Medido: la fila con `opt_que_no_existe` no aparecía y el
  board mostraba 15 tarjetas de 16.
- Ahora una fila está «sin estado» cuando la celda está vacía **o** cuando su
  valor no corresponde a ninguna opción, y cae en la misma columna. De paso, el
  criterio quedó en una sola función (`claveDeGrupo`) en lugar de repetido en el
  filtro de columnas.

### Agregado — verificación

- Una comprobación más en `verificar-vistas.mjs` (celda con opción inexistente →
  «Sin estado»). Total: **377 comprobaciones en 27 suites**.

## [0.16.7] — 2026-11-26

### Corregido — las filas sin estado desaparecían del board

- **Una fila sin valor en la propiedad de agrupación no aparecía en el tablero.**
  Las columnas se armaban sólo con las opciones del estado y el filtro comparaba
  contra ellas, así que la fila existía en la tabla pero no en el board: se lee
  como si se hubiera borrado. Medido: 9 filas en la base, una sin estado, y la
  frase «Fila sin estado» no aparecía en pantalla.
- Ahora, cuando hay filas sin agrupar, el tablero agrega al final una columna
  **Sin estado**. Soltar una tarjeta ahí vacía la celda (no inventa la opción
  `"none"`) y crear desde esa columna tampoco escribe una opción falsa. El filtro
  de columna trata la celda vacía como «sin agrupar», que era justo lo que el
  código daba por hecho (`?? "none"`) y nunca se cumplía.

### Agregado — verificación

- Dos comprobaciones en `verificar-vistas.mjs`: la fila sin estado aparece en el
  board y crear desde esa columna deja la celda vacía. Total: **376
  comprobaciones en 27 suites**.

## [0.16.6] — 2026-11-26

### Corregido — el rol de propietario se podía repartir

- **Se podían crear varios propietarios y después ninguno se podía quitar.**
  `removeMember` protege al dueño a propósito («quedaría un workspace sin
  dueño»), pero nada impedía tener dos: `inviteMember({ role: "owner" })` y
  `setMemberRole(id, "owner")` los aceptaban, y un respaldo ajeno con dos
  propietarios también entraba (medido: 3 propietarios, y el segundo no se podía
  sacar). La UI nunca ofrecía el rol, pero el almacén sí lo aceptaba.
- Ahora `owner` no es asignable por invitación ni por cambio de rol (una
  petición así se ignora; no degrada a la persona a otro rol), y al rehidratar un
  respaldo el primer propietario se queda y los demás pasan a administrador.

### Agregado — verificación

- Tres comprobaciones en `verificar-040.mjs`: invitar pidiendo el rol de
  propietario, pedir el ascenso a propietario y rehidratar un respaldo con dos
  propietarios. Total: **374 comprobaciones en 27 suites**.

## [0.16.5] — 2026-11-26

### Corregido — los archivos exportados se llamaban con la fecha UTC

- **El respaldo y el HTML completo usaban la fecha del meridiano de Greenwich.**
  Con `new Date().toISOString().slice(0, 10)`, en Buenos Aires (UTC−3) cualquier
  exportación hecha después de las 21:00 se guardaba con la fecha del día
  siguiente: dos respaldos de la misma noche quedaban con fechas distintas y uno
  «del futuro». Medido con el reloj fijo en `2026-11-27T01:30Z` (22:30 del 26 en
  Argentina): el archivo salía `nook-respaldo-2026-11-27.json`. Ahora los dos
  nombres usan `dayKey()`, que arma la fecha en hora local.

### Agregado — verificación

- Dos comprobaciones en `verificar-copias.mjs`, con zona horaria y reloj fijos
  (contexto aparte con `timezoneId` de Argentina y `clock.setFixedTime`), sobre el
  nombre del respaldo y el del HTML completo. Total: **371 comprobaciones en 27
  suites**.

## [0.16.4] — 2026-11-26

### Corregido — dos zooms con el mismo gesto

- **Ctrl + rueda sobre la imagen de un adjunto agrandaba también la página de
  atrás.** El visor de archivos y la página compartían el alcance
  `data-zoom-scope`, y el visor se dibuja **dentro** de ese alcance, así que el
  `window` de la página recibía el gesto y hacía su propio zoom (medido: página
  100 % → 110 % mientras la imagen iba 100 % → 125 %). Ahora el visor declara
  `data-zoom-propio` y la página lo respeta; el gesto mueve sólo la imagen.
- El visor usa además un alcance propio (`data-img-zoom-scope`) para no
  depender del atributo de la página.

### Agregado — verificación

- Dos comprobaciones en `verificar-visor-ampliado.mjs`: el gesto sobre la imagen
  deja la página en su zoom y sí agranda la imagen. Total: **369 comprobaciones
  en 27 suites**.

## [0.16.3] — 2026-11-26

Auditoría del **visor de archivos** (`components/FilePreview.tsx`), que no tenía
comprobación del gesto de recorte.

### Corregido — recorte de imágenes

- **Recortar hacia arriba o hacia la izquierda dejaba una franja mínima.** El
  rectángulo se calculaba contra el rectángulo anterior en vez de contra el
  punto donde se apretó, así que el ancla se corría con el puntero: arrastrar
  desde la esquina inferior derecha hasta el 55 % del ancho marcaba **4,4 %** en
  lugar del área elegida. Ahora el ancla se guarda aparte y el rectángulo se
  mide siempre contra ella.
- **Al soltar, la caja seguía redibujándose con el mouse suelto.** El gesto no
  distinguía arrastre de simple movimiento: pasar el cursor por encima
  rehacía la selección y se perdía el recorte elegido. Ahora hay una bandera de
  arrastre que se apaga al soltar el botón (o al cancelar el gesto).

### Agregado — verificación

- Tres comprobaciones nuevas en `verificar-visor-ampliado.mjs`: el recorte en la
  dirección inversa toma el área marcada, la caja no se redibuja al mover el
  mouse suelto y el trozo guardado mide lo que se marcó. Total del proyecto:
  **367 comprobaciones en 27 suites**.

## [0.16.2] — 2026-11-26

Barrido sobre el **mapa mental**, el único módulo grande sin suite propia. Dos
fallos, los dos reproducidos en el navegador antes de tocar código.

### Corregido — mapa mental

- **La rueda y la pinza no frenaban el zoom del navegador.** React registra
  `wheel` como listener pasivo, así que el `preventDefault()` del `onWheel` se
  descartaba (consola: «Unable to preventDefault inside passive event listener
  invocation»). Con la pinza del trackpad —que llega como `wheel` con
  `ctrlKey`— se hacía zoom a toda la aplicación, no sólo al mapa. Ahora el
  lienzo escucha `wheel` con un listener nativo `passive: false`.
- **Los botones de zoom y el clic en los nodos no hacían nada.** El
  `onPointerDown` capturaba el puntero de entrada, y con la captura activa el
  navegador resuelve el `click` contra el ancestro común: se tragaba todos los
  clics de adentro del lienzo. La captura ahora se toma recién cuando el
  arrastre supera los 4 px, así el clic llega intacto y el paneo sigue igual.

### Agregado — verificación

- `scripts/verificar-mapa-mental.mjs`, **22 comprobaciones**: nodos del
  contorno, rueda con y sin tope, botones +/−, colapsar/expandir por botón y
  por clic, paneo por arrastre, búsqueda con salto entre coincidencias y
  resaltado, editor de contornos (que no toca la página), exportación a
  Markdown y cierre. Total del proyecto: **364 comprobaciones en 27 suites**.

## [0.16.1] — 2026-11-26

Segunda pasada sobre las fórmulas, a partir del reporte: «en el visor de `.md`
no reconoce por completo el código LaTeX». Se reprodujo en el navegador con un
archivo real y aparecieron **siete huecos**, todos con su comprobación.

### Corregido — visor de Markdown

- **`$$ … $$` en varias líneas no era una fórmula.** `markdownToBlocks` trabaja
  línea por línea, así que el bloque desplegado se partía en tres párrafos
  —`$$`, el LaTeX y `$$`— y el visor nunca lo reconocía. Ahora se abre en `$$`
  (o `\[`), se junta el cuerpo y se cierra en `$$` (o `\]`). También se aceptan
  `\( … \)` y `\[ … \]` de una línea, que son como exporta medio mundo el
  LaTeX a Markdown.
- **`$50\%$` no se dibujaba.** El filtro que distingue una fórmula de un precio
  no miraba los escapes sueltos: `\%`, `\&`, `\_`, `\$` ahora cuentan como
  señal de LaTeX.
- **`\begin{cases}` y `\begin{pmatrix}` se dibujaban como el texto «begin».**
  No había entornos. Ahora `cases`, `matrix`, `pmatrix`, `bmatrix`, `Bmatrix`,
  `vmatrix`, `Vmatrix`, `smallmatrix`, `array`, `aligned`, `align`, `gather` y
  `split` se arman con filas (`\\`) y columnas (`&`), siempre en el nivel de
  llaves de afuera, con la grilla alineada por columnas (layout de tabla, sin
  `<table>` dentro de un párrafo) y sus paréntesis, corchetes, barras o llave.
- **`\mathbb{R}` perdía el conjunto** y dejaba «mathbb» a la vista: ahora sale
  ℝ, ℕ, ℤ, ℚ, ℂ y el resto del alfabeto de doble trazo.

### Agregado

- **Más LaTeX reconocido**: `\mathbf` / `\boldsymbol` (negrita), `\binom{n}{k}`,
  `\underline`, `\overline`, `\sqrt[n]{x}`, `\vec` `\bar` `\hat` `\tilde`
  `\dot` `\ddot` `\overrightarrow` `\overleftarrow` (acentos combinantes),
  `\sin \cos \tan \log \ln \exp \lim \max \min \det \gcd` y compañía en
  redonda, `\not=` (≠), `\not\in` (∉), `\left.` / `\right.` (delimitador
  invisible), `\SI{9,8}{m/s^2}`, `3^\circ` (grado) y `\\` como salto de renglón.
- **Símbolos nuevos**: ⟺ ⟹ ⟸ ⟶ ⟵ ↪ ↑ ↓ ↗ ↘ ∧ ∨ ¬ ⊕ ⊗ ⊙ • △ □ ✓ ⋮ ⋱ † ‡ ∝ ≍ ∁ ℘
  § ¶ © £ € ∣ ❘ ⌊ ⌋ y las llaves y corchetes escapados.
- **Un comando desconocido ya no muestra su nombre**: si trae un grupo se muestra
  su contenido (es lo que la persona quiso escribir) y si no, su nombre. Los que
  sólo miden o etiquetan (`\hspace`, `\vspace`, `\phantom`, `\label`, `\tag`,
  `\textcolor`, `\rule`…) se descartan con su argumento: `\hspace{1cm}` ya no
  imprime «1cm».
- **La exportación devuelve `$$…$$`** para una fórmula desplegada (antes volvía
  como `$…$` y se perdía la diferencia), y el HTML exportado lleva los estilos de
  los entornos.

### Verificación

- `scripts/verificar-formulas.mjs` pasa de 28 a **41 comprobaciones en 16 grupos**:
  el visor de Markdown con un archivo real (desplegadas, entornos, `%`, ℝ,
  funciones, las cuatro formas de delimitar, cero LaTeX crudo), los entornos en
  el editor y su vuelta después de recargar, y una batería de comandos raros que
  no puede dejar nombres a la vista.
- **26 suites y 342 comprobaciones, todas en verde.** Además se arregló la
  comprobación de repeticiones, que fallaba sola en la última semana del mes
  porque suponía que «hoy + 7» caía en el mes que estaba a la vista.

## [0.16.0] — 2026-11-26

Fórmulas matemáticas de verdad: `$…$` en línea y `$$…$$` desplegada, con motor
propio (sin MathJax ni KaTeX, ni una sola dependencia nueva). Nace de un caso
concreto: escribir `**$< 0{,}15\text{ mA/cm}^2$**` dejaba el LaTeX **a la vista**
y parecía que la app no convertía nada. Había tres causas distintas.

### Agregado

- **Fórmulas en línea `$…$` y desplegadas `$$…$$`.** `lib/math.ts` interpreta
  exponentes (`^`, `^{…}`), subíndices (`_`), fracciones (`\frac{a}{b}`), raíces
  (`\sqrt{…}`), texto redondo dentro de la fórmula (`\text{ mA/cm }`), letras
  griegas, operadores (`\approx`, `\le`, `\ge`, `\times`, `\cdot`, `\pm`,
  flechas, `\infty`, `\sum`, `\int`…), acentos y `\left` / `\right`
  (ignorados: sólo agrupan). La fórmula desplegada se centra y va en su renglón.
- **Se dibuja mientras se escribe**, con el caret donde corresponde: la fórmula se
  convierte cuando el caret ya no la toca (un carácter después del `$` de cierre,
  o al salir del bloque), así lo que se sigue escribiendo no cae dentro del
  exponente. Primer intento —convertir en el mismo instante del `$` de
  cierre— metía el texto siguiente adentro del `<sup>`; se probaron tres
  variantes y todas fallaron, por eso el disparo es posterior.
- **Comando `/formula`**: inserta `$ $` con el caret adentro; se escribe el LaTeX
  y se cierra con **Esc**, con **Enter** o con un clic afuera. Mientras se
  escribe, la fórmula no se convierte a mitad de camino (un espacio de adentro no
  puede tomarse como «terminé»: `$a + b$` también lleva espacios).
- **Lo ya guardado se tipografía solo** al abrir: los bloques y las celdas de
  tabla con `$…$` literal se convierten en la migración de `lib/schema.ts`, sin
  tocar lo que ya estaba convertido (idempotente) ni lo que no es fórmula.
- **Exportación**: el Markdown devuelve `$…$` con el LaTeX original y el HTML
  exportado incluye el dibujo con sus estilos, así que la fórmula se ve igual
  fuera de la app.

### Corregido

- **Pegar una sola línea con formato en línea no hacía nada.** `looksLikeMarkdown`
  sólo miraba marcadores de bloque; `**$x^2$**` pegado quedaba con los asteriscos
  y los dólares a la vista. Ahora también reconoce `**`, `` ` ``, `~~`, `[…]()`
  y `$…$`.
- **Cualquier `/` abría el menú de comandos** y se comía lo que venía después:
  `mA/cm` y `/home/user` quedaban cortados en la barra. Ahora sólo abre en un
  bloque vacío.
- **Exportar a Markdown se comía media fórmula.** El paso que borra etiquetas
  (`/<[^>]+>/g`) veía el `<` de una desigualdad como si abriera una etiqueta:
  `$< 0{,}15\text{ mA/cm}^2$` salía como `$2`. Las fórmulas se apartan antes de
  ese paso (recorriendo el DOM, no con una expresión regular, porque una fórmula
  tiene `span`s anidados) y se devuelven al final.
- **Una fórmula abandonada quedaba literal.** Si se escribía `$E=mc^2$` y se hacía
  clic en otro bloque, el `onBlur` no convertía porque el caret seguía adentro.
  Ahora el cierre al salir del bloque ignora el caret a propósito.
- **Enter partía el bloque justo antes del `$` de cierre**, dejando una fórmula sin
  cerrar arriba y un `$` suelto abajo. Ahora la cierra primero.
- **Buscar y reemplazar entraba al dibujo de la fórmula**: reemplazar un número
  adentro cambiaba lo que se veía y dejaba el LaTeX guardado (`data-math`)
  diciendo otra cosa. La búsqueda y el reemplazo trabajan sobre el texto, no
  sobre la fórmula.
- **La comprobación de repetición mensual dependía del día de hoy.** Con fechas
  del pasado, en una zona horaria ya había pasado la medianoche y en otra no, así
  que fallaba alrededor de las 00:00 UTC sin que el código tuviera nada roto. Usa
  fechas futuras y recortes de fin de mes explícitos.
- **El menú `/` no tenía roles de accesibilidad**: ahora es `role="menu"` con
  `role="menuitem"` y nombre, así se navega y se prueba igual que cualquier otro
  menú.

### Verificación

- Suite nueva **`scripts/verificar-formulas.mjs`**: 28 comprobaciones en 13 grupos
  (escribir, el caso del reporte con recarga incluida, pegado de una línea y de un
  documento, precios y `\$`, piezas de LaTeX, exportación real de Markdown y HTML,
  la barra `/`, el comando `/formula` con Esc y Enter, `$$…$$` centrada, títulos,
  celdas de tabla, buscar y reemplazar).
- **26 suites y 329 comprobaciones, todas en verde**, más las de *lockfile* y del
  escritorio.

## [0.15.1] — 2026-11-26

Auditoría completa y profunda de la app: se recorrieron los veinticuatro mil
renglones de código (`lib/`, `components/`, `app/`, `scripts/`, `desktop/`) y se
reprodujo cada sospecha en un navegador antes de tocar nada. Dieciséis defectos
reales, todos con su comprobación automatizada en la suite nueva
`scripts/verificar-resistencia.mjs` (23 comprobaciones) o en las que ya existían.

### Corregido — pérdida de datos y arranque

- **Un estado persistido corrupto dejaba la app en «Application error».** Un
  `{"pages": null}` en `localStorage` (respaldo ajeno, escritura a medias, versión
  anterior) hacía estallar el render y no había forma de volver desde la interfaz.
  Ahora `lib/schema.ts` sanea lo que llega antes de que lo vea React: repara
  campos con el tipo equivocado, corta ciclos de padres, descarta HTML peligroso,
  rehace una base sin propiedades y cae a los datos de ejemplo sólo si no queda
  nada aprovechable. Ocho casos de rehidratación cubiertos.
- **Una tarea mensual se corría de día.** `sumarVeces` avanzaba con
  `new Date(año, mes, 1)` + `setDate`, y el 31 de enero se convertía en el 3 de
  marzo. Ahora suma por componentes de calendario recortando al último día del
  mes: `31 ene → 28 feb → 31 mar`, igual en las cuatro zonas horarias probadas.
- **Un guardado rechazado por el navegador se perdía en silencio** (cuota llena,
  almacenamiento bloqueado). Lo último escrito vuelve a la cola, aparece un aviso
  con *Liberar espacio* y *Reintentar*, y el texto se recupera sin volver a
  teclearlo.
- **Borrar una página desde la papelera no liberaba nada suyo**: ni el historial
  de versiones (seguía ocupando el presupuesto para siempre), ni la posición de
  lectura, ni los despliegues del árbol, ni los adjuntos de una carpeta borrada.
  «Vaciar papelera» sí lo hacía; ahora los dos caminos comparten comportamiento.
- **Miembros repetidos en un respaldo dejaban la lista duplicada** (React repetía
  `key` y ya no se podía volver a invitar ese correo). Se sanean por `id` y por
  correo.

### Corregido — árbol y orden

- **El `order` de los hermanos quedaba repetido** al crear, mover, arrastrar o
  restaurar páginas: dos páginas con el mismo número hacen que el árbol cambie de
  orden solo entre recargas. Se renumera después de cada alta, baja y movimiento.
- **`movePageTo` renumeraba sólo los hermanos vivos**: una página en la papelera
  conservaba su número viejo y quedaba empatada con uno de los nuevos. Lo encontró
  un banco de 600 operaciones al azar (que también se sumó a la suite).

### Corregido — bloqueo de página

- **Buscar y reemplazar escribía en páginas bloqueadas.** La barra de búsqueda se
  dibuja fuera de la zona `inert`, así que «Reemplazar» modificaba una página que
  el usuario había bloqueado a propósito. Ahora se puede buscar, pero no reemplazar.
- **Restaurar una versión del historial también escribía en una página
  bloqueada** (⌘K y el menú de la página siguen ofreciendo el historial). El store
  rechaza el cambio y el botón queda deshabilitado.

### Corregido — seguridad

- **Markdown importado o pegado podía crear un enlace ejecutable**: un
  `[texto](javascript:…)` de un archivo ajeno quedaba como `<a href="javascript:…">`.
  Ahora se conserva como texto; los enlaces `http`, `mailto` y ancla siguen andando.
- **⌘E interpretaba el HTML de lo seleccionado**: copiar `a < b & c > d` la
  convertía en etiquetas (y un `onerror` pegado se ejecutaba). El texto se escapa
  antes de insertarse.
- **El diálogo «Compartir» copiaba un enlace inventado**: `https://nook.local/?p=…`
  en vez del origen real (los otros dos «Copiar enlace» sí lo usaban). Ahora hay un
  único `enlaceDePagina()` y el enlace abre la app.
- **Las llamadas al portapapeles dejaban rechazos sin manejar** cuando no hay
  permiso o el contexto no es seguro; pasan por `copiarTexto()`, que los absorbe.

### Corregido — detalles

- **Las reglas de pronunciación interpretaban `$&` y `$1`** del texto de reemplazo
  como referencias al grupo: una palabra reemplazada por «$5» sonaba distinto de
  lo escrito.
- **`completeLicenseKey` podía generar una clave que su propio validador rechaza**
  cuando el cuerpo traía una `O` o un `0` (fuera del alfabeto de la app).
- **Adjuntos huérfanos**: al restaurar un respaldo quedaban en IndexedDB los bytes
  de archivos que ya no tenían ficha. Se barren al arrancar y al restaurar.

### Pruebas

- **Nueva suite `scripts/verificar-resistencia.mjs`** (23 comprobaciones): estado
  persistido corrupto en ocho variantes, disco lleno, fechas de repetición en
  cuatro zonas, enlace compartido, adjuntos huérfanos, orden de hermanos, ⌘E, 600
  operaciones al azar con verificación de invariantes **y comparación del estado
  tras recargar**, página bloqueada (buscar sí / reemplazar no / historial no),
  borrado individual en la papelera, Markdown con enlace peligroso, enlace de
  «Compartir» y respaldo con miembros repetidos.
- Una comprobación de `verificar-arrastrar-paginas.mjs` se ajustó: ya no exige que
  los números de los hermanos vivos sean `0..n-1` seguidos —la renumeración incluye
  las páginas en la papelera, que no se dibujan—, sino que no haya repetidos y que
  el orden sea estrictamente creciente.

## [0.15.0] — 2026-11-26

Las tres ideas que quedaban pendientes del tablero de usuarios, más un visor que
abre casi cualquier archivo en vez de mandarlo a descargar.

### Agregado

- **El visor abre muchas más familias de archivo.** Antes sólo mostraba imagen, PDF,
  texto, audio y video; todo lo demás caía en «descargalo». Ahora hay visor propio para:
  - **Markdown** (`.md`, `.markdown`): se renderiza con el mismo conversor que usa la app
    para pegar Markdown, dentro de un `iframe` con `sandbox=""` —sin scripts ni mismo
    origen— para que un archivo ajeno no pueda ejecutar nada;
  - **planillas** (`.csv`, `.tsv`): tabla real con encabezado fijo, parser de comillas
    (una coma dentro de `"San Luis, AR"` no parte la celda) y tope de 500 filas;
  - **JSON** (`.json`): indentado a 2 espacios si el archivo viene minificado;
  - **código** (`.ts`, `.js`, `.py`, `.go`, `.rs`, `.java`, `.sh`, `.sql`, `.css`, `.html`,
    `.yml` y una docena más): monoespaciado con número de línea, hasta 3000 líneas;
  - **documentos de oficina** (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.ods`, `.odp`, `.rtf`):
    se avisa que se abren con el programa del sistema y se ofrece la descarga, en lugar
    de mostrar bytes.
  - Se sumaron también las extensiones de audio y video que faltaban (`.m4v`, `.ogv`,
    `.opus`, `.aac`, `.ico`).
- **Igualar anchos de las columnas** de una base de datos, desde el menú de propiedades:
  todas las columnas visibles quedan del ancho de la primera (entre 80 y 560 px), y las
  ocultas no se tocan. Con siete propiedades y anchos distintos, la tabla era ilegible al
  desplazarla en horizontal.
- **La primera columna queda fija** al desplazar la tabla de lado: el título de la fila
  sigue a la vista. Se aplica al encabezado y a las celdas, y respeta el color de la fila
  bajo el cursor.
- **Contador de la selección**: al seleccionar texto dentro del contenido de una página
  aparece abajo a la derecha cuántas palabras y caracteres hay seleccionados. Sólo cuenta
  dentro del contenido: seleccionar la barra lateral no lo muestra.
- **Girar, espejar y recortar imágenes adjuntas** desde el propio visor. El archivo se
  reescribe en el mismo adjunto (mismo id, mismos enlaces), con `<canvas>` del navegador,
  y el peso del listado se actualiza solo. El recorte se marca arrastrando sobre la imagen.

### Verificación

Dos suites nuevas: `verificar-visor-ampliado` (12 comprobaciones: cada familia de archivo
en su visor, el `sandbox` del Markdown, las comillas del CSV, dimensiones reales de la
imagen girada y recortada leídas del blob, y el contador de selección) y `verificar-anchos`
(8 comprobaciones: igualar, topes, columnas ocultas, recarga y la primera columna fija
medida con `getBoundingClientRect` antes y después de desplazar). Suites **278/278**,
`tsc` limpio y build estático sin avisos.

## [0.14.5] — 2026-11-28

Un bug real de Windows en las descargas. Sin funciones nuevas.

### Corregido

- **Descargar un adjunto o exportar una página con nombre de dispositivo de Windows
  fallaba.** Un archivo subido como `CON.txt`, o una página titulada `CON` exportada a
  Markdown, producían nombres que Windows no deja guardar: `CON`, `PRN`, `AUX`, `NUL`,
  `COM1…9` y `LPT1…9` son dispositivos **aunque lleven extensión** («NUL.txt and
  NUL.tar.gz are both equivalent to NUL», [documentación de
  Microsoft](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file)).
  La descarga se lanzaba y el sistema la rechazaba, sin explicar nada.
  - Ahora esos nombres se descargan como `archivo-CON.txt` y `archivo-con.md`.
  - También se recortan los puntos y espacios finales, que Windows tampoco acepta, y los
    caracteres de control.
  - `components/FilePreview.tsx` usaba `file.name` en crudo; ahora pasa por el filtro.
  - La regla vive en **un solo lugar** (`lib/files.ts`) y la reusa `lib/utils.ts`, así que
    exportaciones de página, mapas mentales y adjuntos comparten el mismo criterio.

### Verificación

`verificar-carpetas` suma dos comprobaciones con **descarga real** de Playwright (no la
función aislada): `archivo-CON.txt` y `archivo-con.md`. Suite **13/13**, `tsc` limpio y
**267 verificaciones en 23 suites** en verde.

### Añadido

- **`.agent_backlog.md`**: registro de bugs, hallazgos con fuente y decisiones
  (Pendiente / Implementado / Descartado).

## [0.14.4] — 2026-11-27

`Deploy` en «skipped» era el comportamiento correcto, pero no se entendía. Ahora
se explica solo, con el enlace para arreglarlo.

### Cambiado

- El aviso del workflow **pages** incluye el enlace directo a
  `https://github.com/<owner>/<repo>/settings/pages`, en el `::warning` del log y
  como link clickeable en el resumen del run. Antes decía «Settings → Pages», que
  obliga a buscar el menú.
- El job `deploy` se llama **«Deploy (se saltea a propósito si Pages no está
  habilitado)»**: un «skipped» deja de parecer un error a medio resolver.

### Verificación

Probadas las dos ramas del paso de control: respuesta `401` → `activo=false`,
warning con enlace, resumen escrito y salida `0`; respuesta `200` simulada →
`activo=true` y sin resumen. `yaml.safe_load` limpio, `tsc`, build estático y las
**265 verificaciones de las veintidós suites**.

## [0.14.3] — 2026-11-27

El último rojo de Actions: **`pages` ya no falla por un ajuste que sólo puede
hacer una persona**. Sin funciones nuevas.

### Corregido

- **`enablement: true` en `configure-pages` era la solución equivocada.** Ese flag
  intenta crear el sitio de Pages con el `GITHUB_TOKEN`, y GitHub lo rechaza con
  `Resource not accessible by integration`: crear el sitio requiere permisos de
  administración que el token del workflow nunca tiene. El resultado era un job en
  rojo que en realidad compilaba bien, y un `deploy` en «skipped» que parecía un
  segundo problema.
- **Ahora el workflow pregunta antes de intentar.** Un primer paso consulta
  `GET /repos/{owner}/{repo}/pages`:
  - devuelve `200` → se publica como siempre;
  - devuelve otra cosa → `::warning` con la instrucción exacta, resumen en la
    página del run («Settings → Pages → Build and deployment → Source: GitHub
    Actions») y el resto de los pasos, incluido `deploy`, se saltean.
  El job termina **en verde**: la falta de un ajuste de configuración no es un
  error de compilación y no debe verse como uno.

### Verificación

Probado el paso con las dos ramas: token inválido (`401`) → `activo=false`,
resumen escrito y salida `0`; respuesta `200` simulada → `activo=true` y sin
resumen. `yaml.safe_load` limpio en los cuatro workflows, `tsc`, build estático y
las **265 verificaciones de las veintidós suites**.

## [0.14.2] — 2026-11-27

Los tres bloqueos que quedaban en GitHub Actions, arreglados donde estaban: dos
eran del código de build y uno de configuración del repo. Sin funciones nuevas.

### Corregido

- **Windows no podía arrancar el build** (`Error: spawnSync npx.cmd EINVAL`).
  `scripts/export-static.mjs` llamaba a `npx` con `shell: false`; en Windows `npx`
  es un archivo por lotes y `spawnSync` no puede ejecutarlo así. Ahora se llama al
  CLI de Next con `node` directamente (`node node_modules/next/dist/bin/next build`),
  que funciona igual en Windows, macOS, Linux y en Actions. Ese fallo tumbaba el
  workflow `desktop`, o sea el `.exe`.
- **Las capturas de las suites escribían en `/home/user/…`**. En el runner ese
  directorio no existe: Playwright lanzaba `ENOENT` y la excepción cortaba la
  suite **antes** del resumen, así que el job quedaba en rojo sin decir qué
  verificaciones habían pasado. Nuevo `scripts/_captura.mjs`: guarda en
  `test-results/` (relativo al repo, se crea si falta), avisa si no puede y la
  suite sigue. Una captura ya no puede decidir si una prueba pasa.
- **`pages` fallaba con `Get Pages site failed / Not Found`** cuando el sitio de
  Pages nunca se habilitó. `actions/configure-pages@v5` ahora corre con
  `enablement: true` y lo crea por API.

### Cambiado

- El job `e2e` del CI **ya no se detiene en la primera suite que falla**: las corre
  todas y al final informa «suites corridas / con problemas». Antes, con `set -e`,
  cada push descubría un problema nuevo en lugar de todos.
- `scripts/diagnostico.mjs` invoca `tsc` y `next` con `node` en vez de `npx`, por el
  mismo motivo que el punto anterior.

### Verificación

`tsc` limpio, build de producción, export estático, las **265 verificaciones de
las veintidós suites** corridas con el mismo bucle que usa el CI, y el `.exe`
recompilado. Todo en verde.

## [0.14.1] — 2026-11-27

Arreglo de compilación: **el zip no se podía instalar en una máquina limpia**.
Sin funciones nuevas.

### Corregido

- **`package-lock.json` apuntaba a `autoprefixer@10.9.0`, una versión que no
  existe en npm** (la última es la 10.7.0). En la máquina donde se generó el
  lockfile funcionaba porque el tarball estaba en caché; en GitHub Actions, que
  instala en frío, `npm ci` moría con `404 Not Found` y tumbaba los tres
  workflows (`build`, `desktop` y `pages`) antes de compilar nada.
- **`desktop/package-lock.json` tenía cuatro versiones fantasma `0.4.3`**
  (`asynckit`, `json-schema-traverse`, `pe-library`, `@malept/flatpak-bundler`).
  Se regeneró contra el registro real: 0.4.0, 0.4.1, 0.4.1 y 0.4.0.
- Los dos lockfiles se regeneraron desde cero con `npm install --package-lock-only`,
  así que fijan versiones que existen.

### Añadido

- **`scripts/verificar-lockfile.mjs`**: pide con `HEAD` las 535 URLs de tarball
  de los dos lockfiles y falla si alguna no devuelve 200. Enganchado como primer
  paso de `ci.yml` y de `desktop.yml`, antes de instalar: si vuelve a entrar una
  versión inexistente, el error dice qué paquete y qué versión, no «npm ci falló».
- **`scripts/diagnostico.mjs`**: junta sistema, versión de Node y npm, presencia de
  `node_modules` y el log de `tsc` y del build en `diagnostico.txt`, para poder
  reportar un fallo de compilación ajeno con datos en vez de con «no compila».

### Verificación

`npm ci` en frío (caché vacía) en la raíz y en `desktop/`, `tsc` limpio, build de
producción, export estático, las **265 verificaciones de las veintidós suites** y
el `.exe` compilado de nuevo. Todo en verde.

## [0.14.0] — 2026-11-27

Lo que los usuarios le piden a la app de referencia, cuarta tanda:
**recurrencia de verdad, búsqueda dentro del contenido y columnas por vista**.
**265 comprobaciones** en veintidós suites. La investigación de esta ronda está al
final de [`docs/INVESTIGACION-QUEJAS.md`](./docs/INVESTIGACION-QUEJAS.md).

### Añadido

- **Tareas que se repiten**: cualquier fila de una base puede repetirse cada día,
  cada semana, cada mes o cada año desde el panel de la fila.
  - El **calendario dibuja las apariciones futuras** antes de que lleguen, como
    chips punteados; al tocarlas se abre la misma fila.
  - *Completar y pasar a la próxima* mueve la fila a la fecha siguiente en vez de
    duplicarla: una tarea, un historial.
  - Las apariciones se calculan **desde la fecha original por índice**, así que
    una mensual del 31 cae el 28 de febrero y **vuelve al 31** en marzo.
  - Tope de 500 apariciones por fila y saneo de respaldos con datos raros: no hay
    forma de colgar la app con una repetición mal escrita.
- **Búsqueda global de contenido** (⌘K): además de los títulos, busca dentro de
  los bloques y de los valores de las bases.
  - Cada resultado trae un **extracto** con la coincidencia.
  - Conmutador de **alcance**: todo el workspace, o sólo la página abierta y sus
    hijas.
  - Al abrir un resultado **salta al bloque y lo marca**.
  - Ignora tildes y mayúsculas; no busca con menos de dos letras.
- **Propiedades y anchos por vista**: cada vista guarda qué propiedades se ven y
  cuánto mide cada columna.
  - Botón *Propiedades* en la barra de la base para ocultar y mostrar columnas;
    el título no se puede ocultar.
  - Columnas **redimensionables** arrastrando el borde del encabezado, con tope
    de 80 a 560 px.
  - *Restablecer anchos* devuelve la tabla a como venía.
  - Todo viaja con la vista: pasar a calendario y volver no pierde nada.

### Verificación

Suites nuevas: `verificar-repeticion` (9), `verificar-propiedades` (9) y
`verificar-busqueda-global` (9). Total: **265 verificaciones en veintidós
suites**, más la suite de escritorio.

## [0.13.0] — 2026-11-27

Zoom sobre el contenido. **229 comprobaciones** en diecinueve suites.

### Añadido

- **Zoom con la rueda del ratón**: Ctrl/⌘ + rueda sobre la página agranda o
  achica el contenido en pasos de 10 % entre **50 % y 200 %**. Sin el modificador
  la rueda sigue desplazando, como siempre.
  - El listener es nativo y **no pasivo**: con `onWheel` de React (pasivo) no se
    puede frenar el zoom propio del navegador, que agranda toda la interfaz
    incluidos los menús.
  - Un freno de 90 ms entre pasos evita que un trackpad, que manda decenas de
    eventos por gesto, salte de 50 a 200 % de un pellizco.
- **Atajos** ⌘+ / ⌘− / ⌘0 y entradas *Acercar / Alejar / Tamaño normal* en el
  menú ••• de la barra superior.
- **Indicador del porcentaje** en la barra superior (sólo cuando no es 100 %) y un
  aviso flotante que aparece al cambiarlo y se apaga solo.
- **El zoom se recuerda**: se guarda con el resto de las preferencias y sobrevive
  a la recarga. Se aplica **sólo al cuerpo de la página**: la barra lateral y la
  superior no se agrandan.
- **Zoom en el visor de imágenes** (25–400 %), con botones y Ctrl+rueda: el PDF y
  el vídeo ya traen su propio zoom en los controles del sistema.

### Verificación

Suite nueva: `verificar-zoom` (13 verificaciones). Total: **229 verificaciones en
diecinueve suites**.

## [0.12.0] — 2026-11-27

Lo que los usuarios le piden a la app de referencia, hecho. **216 comprobaciones**
en dieciocho suites. La investigación está en
[`docs/INVESTIGACION-QUEJAS.md`](./docs/INVESTIGACION-QUEJAS.md).

### Añadido

- **Buscar y reemplazar dentro de la página** (⌘F / Ctrl+F). La queja de fondo:
  en la app de referencia sólo existe el buscar del navegador, que no reemplaza
  nada, y hay que ir coincidencia por coincidencia a mano.
  - Busca sobre los **nodos de texto**, no sobre el HTML: encuentra `casa` dentro
    de `<strong>casa</strong>` y no confunde la `m` de `<em>`.
  - Recorre las coincidencias con Enter / Shift+Enter y las **selecciona en el
    documento**, además de pintarlas: todas en color de acento y la activa en
    amarillo, con la API de resaltados del navegador (no escribe `<mark>` en los
    bloques).
  - Reemplaza de a una o todas. El reemplazo se escribe como texto: pegar `<b>`
    no inyecta etiquetas.
- **Bloquear página** con **⌘⇧B**, desde el menú ••• de la fila o desde el aviso
  de la propia página. El contenido queda inerte (ni teclado, ni clic, ni foco),
  el título no acepta cambios y el árbol muestra un candado. Es una de las
  peticiones más viejas sin respuesta: la app de referencia nunca le puso atajo.
- **Copias de seguridad automáticas**: una foto del workspace al abrir la app y
  cada cinco minutos si hubo cambios, sin repetir copias idénticas. Se guardan
  las últimas cinco, se restauran o se borran desde *Configuración → Datos* y
  viven en su propia clave de almacenamiento: si el espacio se llena se pierden
  copias, nunca notas. No se llevan el contenido binario de los adjuntos.

### Verificación

Suites nuevas: `verificar-busqueda` (11), `verificar-bloqueo` (10) y
`verificar-copias` (8). Total: **216 verificaciones en dieciocho suites**.

## [0.11.0] — 2026-11-27

Organizar con el mouse y vistas con memoria propia. **187 comprobaciones** en
quince suites.

### Añadido

- **Arrastrar páginas en el árbol**, como la app de referencia:
  - soltar en el **centro** de otra fila anida la página dentro de ella;
  - soltar **arriba o abajo** la reordena entre hermanos, con una línea azul que
    marca dónde va a caer;
  - soltar sobre la **cabecera del workspace** la devuelve a la raíz;
  - soltar sobre el encabezado de una sección la pasa a **Privado** o **Equipo**.
  - `movePageTo(id, parentId, index, space)` mueve y **renumera** el orden de los
    hermanos: sin eso dos páginas podían quedar con el mismo `order` y el árbol
    se ordenaba de forma impredecible.
  - El indicador de destino se pinta con atributos y CSS, no con estado de React:
    durante un arrastre nativo el navegador no entrega los eventos al ritmo del
    render y el resaltado llegaba tarde o no llegaba.
  - Todo el arrastre interno pasa por **un único listener nativo** sobre la
    barra: con handlers por fila, los `dragover` de la fila destino no se
    despachaban y el indicador no aparecía nunca.
- **Configuración por vista**: cada una de las seis pestañas guarda su propio
  filtro, orden y agrupación. Filtrar la tabla ya no cambia el board; al volver
  a una vista se recupera lo que tenía. El buscador de la vista sigue siendo
  efímero y no toca esa configuración.

### Corregido

- `scripts/bump-version.mjs`: la versión se sube sólo en `package.json`,
  `desktop/package.json` y las entradas de la raíz de los lockfiles, y el script
  falla si alguna dependencia queda con la versión de la app.

### Verificación

Suites nuevas: `verificar-arrastrar-paginas` (11) y `verificar-vistas-config`
(10). Total: **187 verificaciones en quince suites**.

## [0.10.0] — 2026-11-27

Arrastrar archivos en el árbol lateral. **166 comprobaciones** en trece suites.

### Añadido

- **Arrastrar y soltar archivos en el árbol**: la fila de un archivo se puede
  agarrar con el mouse y soltar sobre cualquier página o carpeta, que la recibe
  y se despliega para mostrarla dentro. Mientras el archivo pasa por encima, la
  fila de destino se resalta.
  - Se usa un **tipo de arrastre propio** (`application/x-nook-file`, con
    `text/plain` de respaldo para Firefox) en lugar de arrastrar texto: así el
    gesto interno no se confunde con soltar archivos del sistema, que la barra
    lateral importa como páginas nuevas.
  - Soltar sobre la **cabecera del workspace** devuelve el archivo a la raíz.
- **Sección Archivos** al final del árbol, con los archivos que no están dentro
  de ninguna carpeta. Antes no se veían en ningún lado: sacar un archivo de su
  carpeta lo hacía desaparecer de la interfaz hasta el próximo respaldo.

### Corregido

- **Lockfiles**: los incrementos de versión anteriores reemplazaban el número de
  versión **en todo el archivo**, así que `desktop/package-lock.json` había
  quedado con `@malept/flatpak-bundler` declarado como `0.9.0` cuando su tarball
  es `0.4.3`. Se restauró el valor real y ahora sólo se tocan las dos entradas de
  la raíz.

### Verificación

Suite nueva `verificar-arrastrar` (11 verificaciones): arrastre declarado, realce
del destino, soltar en carpeta, soltar en página normal, soltar en la cabecera
para volver a la raíz, sección de archivos sueltos, que el arrastre interno no
importe páginas, persistencia tras recargar y consola limpia. Total:
**166 verificaciones en trece suites**.

## [0.9.0] — 2026-11-27

Cierre de la brecha con la app de referencia: selector de icono con pestañas,
**Mover a…** en el árbol y la sexta vista, **calendario**. **155 comprobaciones**
en doce suites.

### Añadido

- **Selector de icono con pestañas** (`components/IconPicker.tsx`,
  `components/PageIcon.tsx`), como el de Notion:
  - **Emojis**, con buscador y aviso cuando nada coincide.
  - **Iconos**: 34 iconos lineales × 10 colores; el color elegido queda dentro
    del valor guardado (`line:book:#337ea9`).
  - **Personalizado**: subir una imagen o pegar una URL. La imagen se recorta al
    centro y se reduce a **160×160** en el navegador antes de guardarse, porque
    el icono vive en `localStorage`; una foto de 3 MB dejaría el workspace sin
    espacio. Se rechazan los archivos que no son imagen y las URL inválidas.
  - **Aleatorio** y **Quitar** en el pie.
  - `Page.icon` sigue siendo un solo campo de texto, así que el respaldo, la
    búsqueda y el árbol funcionan sin migrar nada. El icono se dibuja igual en
    cabecera, árbol, carpetas, migas y papelera.
- **Mover a…** en el menú ••• de cada página del árbol, con buscador de destinos
  y sangría por nivel. Los destinos excluyen la propia página y todo su
  subárbol, porque mover una página dentro de su hijo la deja fuera de la raíz.
- **Vista calendario** (sexta vista): rejilla mensual de seis semanas con la
  semana empezando el lunes, hoy marcado en rojo, días de los meses vecinos
  atenuados, navegación ‹ Hoy › con mes y año, cada entrada en la celda de su
  fecha, el **+** de cada día creando la entrada con esa fecha ya puesta y una
  lista aparte para las entradas sin fecha. Si falta la propiedad de tipo fecha,
  la vista lo avisa en vez de quedar vacía.

### Verificación

Tres suites nuevas — `verificar-iconos` (22), `verificar-mover` (11) y
`verificar-calendario` (18) — sumadas al CI. Total: **155 verificaciones en doce
suites**, consola limpia y `.exe` verificado dentro de Electron.

## [0.8.0] — 2026-11-27

Vistas de base de datos al estilo Notion: **galería** y **cronología**.
**104 comprobaciones** en nueve suites.

### Añadido

- **Vista galería**: una tarjeta por fila, con portada degradada derivada del
  `id` (Nook todavía no tiene portada por fila), inicial como marca, pills de
  *select*/*status*, avatares de personas, fecha compacta y una tarjeta final
  punteada **Nueva entrada**. Al pulsar una tarjeta se abre el panel lateral de
  la fila, igual que en la tabla.
- **Vista cronología**: eje de meses (`nov 26`, `dic 26`…) con la **línea de
  hoy** marcada, un hito por fila sobre su fecha, sección **Sin fecha · N** para
  las entradas sin fecha y un aviso claro cuando la base no tiene ninguna
  propiedad de tipo fecha. El rango del eje se calcula solo entre la fecha más
  vieja, la más nueva y hoy.
  - Nook guarda **una fecha** por fila, no un rango: por eso se dibujan hitos y
    no barras de Gantt. Cuando la propiedad tenga rango, la vista pasa a barras
    sin tocar el resto.
- **Fechas legibles**: `18 nov 2026` en tarjetas e hitos, en lugar del ISO crudo.
- Suite `scripts/verificar-vistas.mjs` (**20 verificaciones**): barra de las cinco
  vistas y vista activa marcada, tarjeta por fila, peek desde la tarjeta y cierre
  con Escape, aviso de cronología sin fecha, hitos y cabecera de meses, línea de
  hoy, agrupación de las entradas sin fecha, formato legible, persistencia de la
  vista tras recargar, filtro y buscador recortando filas, consola limpia.

### Notas

- Se descartan por ahora **calendario** (necesita rango de fechas y una rejilla
  mensual completa) y **cronograma con dependencias** (necesita relaciones entre
  filas): sin esos datos serían maquetas que no funcionan, y el criterio del
  proyecto es no mostrar lo que no hace.

## [0.7.0] — 2026-11-27

Carpetas con páginas y archivos adjuntos. **84 comprobaciones** en ocho suites.

### Añadido

- **Carpetas** (`Page.isFolder`): una carpeta es una página sin cuerpo que
  agrupa páginas hijas y archivos. Se modela como página —y no como una entidad
  aparte— porque el árbol, el arrastre, la papelera, el historial y el respaldo
  ya funcionan con páginas; inventar un segundo tipo de nodo obligaba a
  duplicar todo eso.
  - Se crean desde la paleta (⌘K → *Nueva carpeta*), desde el botón junto a
    **PRIVADO** / **EQUIPO**, desde el menú de cualquier página (*Agregar
    subcarpeta*) y desde la propia carpeta (*Subcarpeta*).
  - Al crearlas —y al entrar en ellas— quedan desplegadas: sus archivos se ven
    en el árbol sin tener que abrir la carpeta dos veces.
- **Archivos adjuntos** (`lib/files.ts`): metadatos en el workspace, contenido
  binario en **IndexedDB**. Un PDF de 3 MB no entra en la cuota de
  `localStorage` y meterlo ahí dejaría al usuario sin poder guardar ni una nota.
  - Subida por botón o **arrastrando y soltando** archivos sobre la carpeta.
  - **Visor** para imágenes, PDF, audio, vídeo y texto (los tipos que el
    navegador no dibuja se ofrecen para descargar). Las miniaturas de imagen usan
    `blob:` URL **revocadas al desmontar**: sin eso, abrir y cerrar cincuenta
    fotos retenía cincuenta blobs en memoria.
  - Renombrar, mover a otra carpeta, descargar y eliminar; Escape cierra el visor.
  - Los archivos de una carpeta se listan también dentro del árbol lateral.
- **Topes por plan**, los mismos ejes que Notion: **5 MB por archivo** y 512 MB
  totales en Gratis; **5 GB por archivo** y sin tope total desde Pro. El mensaje
  dice qué tope se pasó, antes de tocar el disco.
- **Respaldo con adjuntos**: las fichas viajan siempre; el contenido entra en
  base64 hasta **10 MB** por respaldo (los más chicos primero) y los que quedan
  afuera se **nombran en el aviso**, para no dar por respaldado lo que no lo está.
- Configuración → Datos: cuántos adjuntos hay y cuánto ocupan, y dónde viven.

### Corregido en el camino

- **`addFile(null)`, `renameFile(id, null)` y `removeBlob(invalid)`** lanzaban y
  tumbaban la app entera (la batería de basura de `verificar-seguridad` los
  encontró). Ahora validan y devuelven mensaje.
- **Título no textual** en una página o carpeta rompía la lectura en voz alta y
  las exportaciones, que hacen `title.trim()`. `createPage`, `createFolder` y
  `updatePage` lo normalizan.
- **`moveFile` a una carpeta inexistente** dejaba el archivo sin lugar donde
  aparecer: se ignora el destino.
- **Escape no cerraba el visor** de archivos (estado local, fuera del alcance de
  `AppShell`): el mismo tipo de bug que ya se había corregido en los modales.
- Vaciar la papelera y reiniciar el workspace ahora **borran también los blobs**
  de los archivos que se van, no sólo sus fichas.

### Verificación

- Suite nueva `verificar-carpetas.mjs` (**11**): crear carpeta, subir (ficha +
  blob en IndexedDB), listado en el árbol, visor y Escape, renombrar, mover,
  tope de 5 MB sin suscripción, persistencia tras recarga, papelera con blobs,
  respaldo y restauración con contenido, consola limpia.
- `verificar-desktop.mjs` ahora sube un archivo dentro del `.exe` y comprueba que
  IndexedDB funciona con el protocolo propio: era el punto de riesgo real al
  empaquetar.

## [0.6.0] — 2026-11-27

Ronda de auditoría sobre 0.5.0: siete fallos corregidos, una mejora de
rendimiento medida y la exportación completa del workspace. **73 comprobaciones**
en siete suites.

### Corregido

- **Seguridad — historial de versiones sin sanear.** `nook-versions-v1` es otra
  clave de `localStorage`, editable a mano y viajable por chat igual que un
  respaldo. Restaurar una versión inyectaba su HTML tal cual en el documento
  (`<img onerror>` se ejecutaba). Ahora se sanea al cargar con `sanitizeBlocks`.
- **`setUI(null)` tumbaba la app.** El estado del store quedaba en `null` y React
  moría sin mensaje útil. Las acciones públicas ignoran lo que no sea objeto.
- **`selectPage` con un id inexistente** dejaba el área de la página en blanco y
  el siguiente render leía propiedades de `undefined`.
- **`PLANS[plan.tier]` sin red**: un tier desconocido (respaldo ajeno, versión
  futura) lanzaba al leer `.name` y se llevaba la interfaz. Nuevo `planInfo()`
  que cae en Gratis, y `setPlanTier` valida con `isPlanTier`.
- **`activateLicense`, `inviteMember` y `addRule` lanzaban** con `null` u objetos
  en lugar de texto.
- **Historial huérfano**: vaciar la papelera, reiniciar el workspace y restaurar
  un respaldo dejaban versiones de páginas inexistentes ocupando presupuesto.
- **Punteros muertos tras vaciar la papelera**: quedaban claves en `expanded` y
  en las posiciones de lectura apuntando a páginas borradas.
- **La retención no se aplicaba al cambiar de plan**: bajar de Business a Gratis
  seguía mostrando versiones de hace tres meses.

### Rendimiento

- **Escrituras agrupadas en `localStorage`.** `persist` reescribía el workspace
  completo en cada cambio de estado. Medido con 279 KB y 70 páginas: teclear 20
  letras producía **40 escrituras (11 MB serializados, 126 ms de hilo
  principal)**; ahora es **1 escritura y 4 ms**, con vaciado al cerrar, recargar
  o pasar la pestaña a segundo plano.

### Añadido

- **Exportación completa del workspace** (`workspaceToHtml`): un solo `.html`
  autocontenido con índice jerárquico, todas las páginas y el mismo render que la
  exportación individual; se imprime a PDF desde el navegador. Capacidad
  `exportAll` en la tabla de planes (Business) y botón en Configuración → Datos.
- Configuración → Plan muestra también la fila de **historial de versiones**.
- El botón "Guardar versión ahora" avisa si guardó o si ya había una igual.

### Verificación

- `verificar-030`: 15 (nuevas: escrituras agrupadas, punteros huérfanos).
- `verificar-040`: 12 (nueva: exportación completa con descarga real).
- `verificar-seguridad`: 13 (nuevas: historial manipulado, `setUI` con basura,
  página inexistente, plan desconocido, 52 acciones × 12 valores basura).
- `verificar-historial`: 12 (nuevas: retención al cambiar de plan, papelera,
  reinicio, respaldo, avisos del botón).

## [0.5.0] — 2026-11-26

Historial de versiones por página, con la retención de cada plan de Notion.
**60 comprobaciones** en siete suites.

### Añadido

- **Historial de versiones por página** (`lib/versions.ts`, `components/HistoryModal.tsx`).
  Se guarda una foto del documento 4 s después de cada cambio, sin duplicados:
  si el contenido no cambió desde la última versión, no se crea otra.
- **Retención por plan**, tal como la escala Notion: Gratis **7 días**, Pro
  **30**, Business **90**, Enterprise **sin límite**
  (`historyLimit()` en `lib/plan.ts`; antes Pro y Business eran ilimitados).
- **Restaurar es reversible**: antes de pisar el documento se guarda cómo
  estaba, así que un clic equivocado se deshace con otro clic.
- Ventana de historial (menú «⋯» y paleta ⌘K → *Ver historial de versiones*):
  hora relativa, vista previa del texto, cantidad de bloques, restaurar y
  borrar por versión.
- Configuración → Datos: cuántas versiones hay y cuánto ocupan, retención
  vigente y botón para borrar el historial.

### Decisiones de implementación

- El historial vive en **su propia clave** (`nook-versions-v1`), fuera del
  workspace. Perder el historial es molesto; perder la nota no: si el
  almacenamiento se llena, se descarta historial y la app sigue guardando.
- Presupuesto propio (~1,4 MB) y tope de **30 versiones por página**; la poda
  por antigüedad, cantidad y tamaño corre en cada captura.
- Toda escritura va en `try/catch`: con la cuota llena la app no se rompe ni
  pierde el documento (verificado en la suite).

### Alcance honesto frente a Notion

Nook es local, sin servidor ni cuentas. De la tabla de planes de Notion se
puede implementar de verdad: historial de versiones, invitados y sus topes,
espacios privados, gráficos, automatizaciones, analítica, auditoría y
exportación masiva. **No** se puede: SSO SAML, SCIM, DLP/SIEM ni la IA incluida
—requieren identidad y servidores externos—. No se simulan con maquetas; ver
`docs/SUSCRIPCION.md`.

### Verificación

Suite nueva `scripts/verificar-historial.mjs` (7 comprobaciones): editar crea
versión, sin cambios no duplica, restaurar reversible, retención 30/7/sin
límite, cuota llena sin romper, ventana del historial de punta a punta y
consola limpia. Las seis suites anteriores siguen en verde.

## [0.4.3] — 2026-11-26

Lectura en voz alta: seguimiento real del subrayado y arranque desde cualquier
párrafo. Más pantalla completa con F11. **53 comprobaciones** en seis suites.

### Corregido

- **El subrayado no seguía la lectura.** El CSS pintaba bien; el problema era
  que el avance dependía sólo de los eventos del motor de voz y muchas voces del
  sistema no emiten `onboundary` ni `onend` (las SAPI de Windows dentro de
  Electron). Ahora el progreso se estima con la velocidad de lectura calibrada y
  cada evento real, si llega, lo corrige.
- **Resaltado en dos capas**: la frase actual en tono suave y **lo ya
  pronunciado** más marcado, así se ve el avance palabra por palabra.

### Añadido

- **Clic derecho sobre un párrafo → “Empezar a leer desde aquí”**: la lectura
  arranca en la frase que está bajo el puntero. Incluye “Leer este bloque”.
- **`F11`**: pantalla completa (entra y sale). Funciona igual en el navegador y
  en el `.exe`, porque usa la Fullscreen API; `Esc` también sale. Documentado en
  la ayuda de atajos y en ⌘K.

### Verificación

- Nueva suite `verificar-lectura.mjs` (7 comprobaciones) con una voz simulada que
  **no** emite `boundary`: comprueba que el subrayado avanza (4 → 44
  caracteres), las dos capas, “leer desde aquí”, F11 y la limpieza al detener.

## [0.4.2] — 2026-11-26

Segunda ronda de auditoría (iteraciones 13–19). Siete correcciones más, con
**46 comprobaciones** automatizadas en cinco suites.

### Seguridad y robustez de datos

- **`parentId` cíclico**: un respaldo corrupto con dos páginas que se apuntan
  como padre entre sí desbordaba la pila en `descendantsOf` y colgaba la app al
  vaciar la papelera. Ahora la recorrida lleva registro de visitados.
- **HTML exportado**: los bloques de lista se emitían como `<li>` sueltos, sin
  `<ul>`/`<ol>` alrededor — HTML inválido, listas sin viñeta al abrir o imprimir
  el archivo. Se agrupan por tipo y se conserva la sangría.

### Corregido

- **Mapa mental plano**: el contorno ignoraba `block.indent`, así que la
  jerarquía sólo aparecía con encabezados. Ahora la sangría del bloque se refleja
  en el mapa (mismo tope de 4 niveles que el editor).
- **Escape no cerraba dos overlays**: *Pegar Markdown* y el panel de
  **Pomodoro**. Eran los únicos que ignoraban la tecla.

### Verificación

- Nueva suite `verificar-modales.mjs`: cada modal y el panel de Pomodoro se
  abren, se miden y se cierran (11 comprobaciones).
- Cobertura del **arrastre de bloques** (`ABC → CAB`) y del **mapa mental** con
  sangrías. Total: 46 comprobaciones, todas en CI.

## [0.4.1] — 2026-11-26

Ronda de auditoría sobre 0.4.0: seguridad del HTML, integridad de datos y
accesibilidad. Ocho correcciones, cada una con su verificación automatizada
(**31 comprobaciones** en total, ahora también en CI).

### Seguridad

- **XSS almacenado**: el editor guardaba el `innerHTML` del bloque tal cual. Un
  pegado con formato desde otra app o un respaldo `.json` de terceros podía
  dejar `<img onerror>` / `<script>` dentro de la nota, que se ejecutaba al
  reabrirla (en el `.exe` no hay CSP: permitía exfiltrar las notas).
  - `lib/sanitize.ts`: saneador por **lista blanca** (etiquetas, atributos,
    `href` sólo `http/https/mailto/#`, `style` reducido a `color`), con
    desenvuelto de lo desconocido e idempotente.
  - Se aplica al escribir, al pegar, en las celdas de tabla y al restaurar un
    respaldo.
- **Datos ya guardados**: `persist` sube a `version: 3` con `migrate`, que sanea
  el workspace existente una sola vez al cargar (un documento envenenado de una
  versión anterior dejaba de ejecutarse al abrirlo).

### Corregido

- **El respaldo no incluía los miembros**: exportar y restaurar borraba el
  equipo en silencio. Ahora viaja en el archivo (`version: 3`) y un respaldo
  viejo conserva los miembros actuales en vez de vaciarlos. La suscripción no
  viaja a propósito: la licencia es de este equipo.
- **Pegar Markdown en una celda de tabla** insertaba los bloques después de la
  tabla, lejos del caret. Ahora la celda recibe el pegado normal.
- **Tab atrapaba el foco**: el editor hacía `preventDefault()` incluso en el
  primer bloque, donde no hay nada que sangrar (WCAG 2.1.2). Ahora sangra sólo
  cuando corresponde y, si no, deja pasar el foco.
- **Restaurar una subpágina** cuyo padre seguía en la papelera la dejaba
  restaurada pero invisible; se reviven y despliegan los ancestros.
- **En pantallas angostas** la barra lateral fija dejaba el editor en 84 px (a
  390 px de viewport). Arranca cerrada por debajo de 768 px: 324 px de editor.
- **El motor de voz** no cancelaba su perro guardián al desmontarse: podía
  reanudar la lectura sin interfaz.
- **La búsqueda de la paleta** no ignoraba acentos: escribir `configuracion`
  devolvía cero resultados.

### Infraestructura

- Las suites de verificación (`030`, `040`, `seguridad`, `móvil`) corren en cada
  push en el job `e2e` de GitHub Actions.

## [0.4.0] — 2026-11-26

### Añadido

- **Suscripción activa de fábrica**: la app se entrega en el plan `Business` con
  todas las capacidades habilitadas y sin topes. Se ve y se administra en
  *Configuración → Plan*.
- `lib/plan.ts`: catálogo de planes (`free`, `pro`, `business`, `enterprise`),
  8 capacidades con su mínimo de plan, `hasFeature`, `seatLimit` e
  `historyLimit`.
- **Activación por licencia offline** (`NOOK-XXXX-XXXX-XXXX`, alfabeto sin
  `0/O/1/I` y checksum). `activateLicense`, `deactivatePlan` y `setPlanTier` en
  el store; la licencia queda persistida.
- Pestaña **Plan** en Configuración: plan actual, asientos, historial, lista de
  capacidades con su estado, activación y cancelación.
- Entradas en el menú del workspace (*Suscripción · Business*) y en ⌘K
  (*Plan y suscripción*).
- `docs/SUSCRIPCION.md`: qué es esta capa, qué no es, y el camino completo si
  algún día hay cobro real.
- `window.__nookStore`: hook de depuración que usan las pruebas automatizadas.
- `scripts/verificar-040.mjs`: 8 verificaciones de la suscripción.

### Cambiado

- El historial de Pomodoro deja de recortarse a 60 días fijos: ahora depende del
  plan (ilimitado con suscripción, 7 días sin ella).
- El gating de miembros y de historial vive en el store y consulta el plan, en
  lugar de estar repartido en la UI.

### Notas

- **No hay cobro**: sin backend no se puede procesar un pago. La validación es
  local y el binario es auditable (MIT). Ver `docs/SUSCRIPCION.md`.

## [0.3.0] — 2026-11-26

### Añadido

- **Miembros sin límite.** El workspace mantiene una lista abierta de miembros
  (persistida): invitar, cambiar de rol (`Propietario`, `Administrador`,
  `Puede editar`, `Puede comentar`, `Puede ver`) y quitar. Se fue el tope
  decorativo de "5 miembros" y el recorte a tres personas en el panel.
- **Bloque de tabla** (`/tabla`): celdas editables, `Enter` baja de celda, `Tab`
  navega, botones para agregar/quitar filas y columnas, alineación por columna.
- **Pegar Markdown dentro de la app**: ⌘V en el editor detecta Markdown (títulos,
  listas, citas, tablas, código) y lo convierte en bloques reales; además hay un
  panel *Pegar Markdown* para revisar el texto antes, insertarlo acá o crear una
  página nueva con él.
- **Resaltado de la lectura**: bloque activo con barra lateral pulsante, **frase
  exacta** resaltada (CSS Custom Highlight API, sin tocar el `contentEditable`),
  desplazamiento automático sólo cuando la frase sale de pantalla, y la frase
  actual a la vista en la barra flotante.

### Corregido

- **Tablas de Markdown importadas**: se leían como párrafos llenos de `|` y
  `---`. Ahora hay un parser GFM real (respeta `\|` escapado y no corta dentro
  de `code`), con alineaciones (`:--`, `:-:`, `--:`) y exportación de vuelta a
  Markdown y a HTML.
- El constructor del resaltado es el global `Highlight`, no `CSS.Highlight`.
- En lectura en voz alta, una tabla se lee "columna: valor" por fila en lugar de
  saltearse.

## [0.2.2] — 2026-11-26

### Añadido

- **App de escritorio real con Electron**: `.exe` portable de 78 MB que corre sin
  instalar, con Chromium embebido. Funciona sin conexión y guarda los datos en el
  perfil del usuario.
- Protocolo propio `nook://` para servir el export estático: las rutas absolutas
  de Next (`/_next/...`) rompen bajo `file://` y dejan la ventana en blanco.
- `desktop/`: proceso principal (ventana 1280×820, instancia única, enlaces
  externos al navegador, sandbox) y configuración de `electron-builder` con
  targets **portable** y **NSIS** (x64).
- Verificación automatizada del empaquetado: `scripts/verificar-desktop.mjs`
  arranca Xvfb, se conecta por CDP y comprueba título, bloques, `localStorage` y
  errores de consola sobre el binario ya empaquetado.
- Workflows: `ci.yml` (build web), `desktop.yml` (`.exe` en cada cambio),
  `pages.yml` (demo web) y `release.yml` (publica el `.exe` en Releases al taggear).
- Documentación para la comunidad: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, plantillas de issues y de pull request.

### Cambiado

- `next.config.ts`: soporte de `BASE_PATH` para servir la demo bajo un
  subdirectorio (`usuario.github.io/nook/`).

### Eliminado

- Andamiaje de Tauri v2 (`src-tauri/`): no era compilable ni verificable en el
  entorno de desarrollo. Un solo camino de escritorio, el que está probado.

## [0.2.0] — 2026-11-20

### Añadido

- Lectura en voz alta con resaltado por segmento, barra flotante acoplable y
  ajustes de voz (velocidad, tono, volumen).
- Modo lectura con cuatro papeles (`white`, `sepia`, `gray`, `black`).
- Mapas mentales con layout tidy generados desde los títulos de la página.
- Pomodoro compartido: temporizador global con historial.
- Importación de Markdown y exportación a Markdown/HTML.
- Atajos de teclado documentados y paleta de comandos ampliada.

## [0.1.0] — 2026-11-14

### Añadido

- Editor de bloques con 12 tipos, formato inline y arrastre para reordenar.
- Bases de datos con vistas tabla, board y lista; propiedades de estado,
  selección, persona y fecha.
- Páginas anidadas, favoritos, papelera con restauración, ⌘K.
- Tema claro/oscuro y sidebar colapsable.

[0.2.2]: https://github.com/OWNER/REPO/releases/tag/v0.2.2
