# Nook — workspace tipo Notion

[![CI](https://github.com/iPUDDING/Nook/actions/workflows/ci.yml/badge.svg)](https://github.com/iPUDDING/Nook/actions/workflows/ci.yml)
[![Desktop](https://github.com/iPUDDING/Nook/actions/workflows/desktop.yml/badge.svg)](https://github.com/iPUDDING/Nook/actions/workflows/desktop.yml)
[![Release](https://img.shields.io/github/v/release/iPUDDING/Nook?label=release)](https://github.com/iPUDDING/Nook/releases/latest)
[![Demo](https://img.shields.io/badge/demo-probar%20en%20el%20navegador-2ea44f)](https://ipudding.github.io/Nook/)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](./LICENSE)

![Nook en modo claro](./docs/capturas/01-inicio-claro.png)

| Tablas y resaltado de lectura | Miembros sin límite |
|---|---|
| ![Tabla con la frase activa resaltada](./docs/capturas/18-tabla-y-lectura.png) | ![Panel de miembros sin límite](./docs/capturas/19-miembros-sin-limite.png) |

![Suscripción: plan activo con todas las capacidades habilitadas](./docs/capturas/21-plan-suscripcion.png)

Clon funcional de la app de Notion (no de su web): **editor de bloques, bases de
datos con tres vistas, páginas anidadas, favoritos, papelera, ⌘K y modo oscuro**
— y, desde la versión 0.2, una capa completa de **lectura y foco**:
lectura en voz alta con resaltado, barra flotante acoplable, modo lectura con
papel, mapas mentales, Pomodoro compartido e importación/exportación de archivos.

> ### Sin código de Notion
> Este repositorio **no contiene código, archivos ni recursos de Notion**. Todo está
> escrito desde cero: el editor de bloques, el motor de fórmulas, el lector de PDF, el
> importador de Word y los iconos (SVG dibujados a mano). «Notion» se nombra para
> describir a qué app se parece y nada más; no hay afiliación ni respaldo.
> El detalle —qué se midió, qué no se copió, marcas y licencias— está en
> [`AVISO-LEGAL.md`](./AVISO-LEGAL.md).

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind + Zustand.
**Cero dependencias de UI, cero assets externos, cero tipografías de terceros.**

### Probarlo

- **En el navegador, sin instalar nada:** <https://ipudding.github.io/Nook/>
- **Windows:** descargá el `.exe` desde [Releases](https://github.com/iPUDDING/Nook/releases/latest)
  (portable, no instala nada; Windows va a pedir «Más información → Ejecutar de todas
  formas» porque no está firmado).
- **Desde el código:** `npm install && npm run dev`.

Cómo se publica y qué revisar antes: [`PUBLICAR.md`](./PUBLICAR.md). Cómo se sube con
GitHub Desktop: [`SUBIR-A-GITHUB.md`](./SUBIR-A-GITHUB.md).

**Nuevo en 0.16.1:** el **visor de Markdown** ya reconoce el LaTeX completo:
`$$ … $$` en varias líneas, `\[ … \]`, `\( … \)`, `\begin{cases}`,
`\begin{pmatrix}` y el resto de los entornos, `\mathbb{R}` (ℝ), `$50\%$`,
`\mathbf`, `\binom`, `\sin`, `\not=`, `\SI{}{}` y los acentos. Un comando
desconocido ya no imprime su nombre: se muestra lo que escribiste.

**0.16.0:** **fórmulas matemáticas** con motor propio, sin MathJax ni
KaTeX ni ninguna dependencia nueva. `$< 0{,}15\text{ mA/cm}^2$` se dibuja en
línea (exponentes, subíndices, fracciones, raíces, griegas, `\text{}`) y
`$$…$$` queda como fórmula desplegada y centrada. Se dibuja mientras se escribe
sin que el caret se meta en el exponente, se cierra con **Esc**, **Enter** o un
clic afuera, hay comando **`/formula`**, lo ya guardado se tipografía solo al
abrir (bloques y celdas de tabla) y la exportación devuelve el `$…$` original.
De paso: pegar una sola línea con formato ya se reconoce como Markdown, un `/`
en medio de una frase ya no abre el menú (`mA/cm`, `/home/user`), exportar a
Markdown ya no se come lo que sigue a un `<` de desigualdad, y buscar o
reemplazar ya no desincroniza el LaTeX de lo que se ve.
en 26 suites de navegador, entre ellas `verificar-formulas.mjs` (41).

**0.15.1:** ronda de **auditoría completa** —dieciséis fallos reales
corregidos, todos reproducidos antes de arreglarlos—: un estado guardado a medias
ya no deja la app en «Application error», una tarea mensual no se corre de día,
un guardado rechazado por falta de espacio avisa y se recupera, el árbol no
repite números de orden, una página **bloqueada** ya no se puede reemplazar ni
restaurar por atrás, el Markdown importado no puede traer enlaces ejecutables y
«Compartir» copia el enlace de verdad.

**0.15.0:** el **visor abre casi cualquier archivo** —Markdown
renderizado en un `iframe` sin scripts, planillas CSV/TSV como tabla, JSON
indentado, código con número de línea y un aviso honesto para los documentos de
oficina— y las **imágenes adjuntas se pueden girar, espejar y recortar** desde el
propio visor. Además, las tablas de las bases de datos ganan **«igualar anchos»**
y **primera columna fija** al desplazar, y seleccionar texto muestra **cuántas
palabras y caracteres** llevás. **278 verificaciones** en 25 suites.

**0.10.0:** **carpetas** en el árbol —agrupan páginas y **archivos adjuntos**—
con subida por botón o arrastrando, visor, renombrar, mover y eliminar. Los
adjuntos guardan su contenido en IndexedDB, así que un PDF grande no te deja sin
espacio para las notas.

**0.6.0:** ronda de auditoría — escrituras agrupadas en disco
(el editor dejó de reescribir el workspace entero en cada tecla: 40 escrituras y
126 ms por 20 letras pasaron a **1** y 4 ms), **exportación completa** del
workspace en un HTML con índice, y siete fallos reales corregidos, entre ellos
uno de seguridad: el historial de versiones se sanea al cargar. **73
verificaciones** en siete suites.

**0.5.0:** **historial de versiones por página** con la retención de
cada plan de Notion — 7 días en Gratis, **30** en Pro, **90** en Business y sin
límite en Enterprise. Se guarda solo mientras escribís, restaurar es reversible
(antes de pisar el documento se guarda cómo estaba) y el historial vive en su
propia clave de almacenamiento, así que nunca puede dejarte sin espacio para
tus notas.

**0.4.3:** la lectura en voz alta **subraya por donde va** (también con
voces que no emiten eventos), se puede **empezar a leer desde cualquier párrafo**
con clic derecho, y **F11** pone la app en pantalla completa.

**0.4.2:** dos rondas de auditoría sobre 0.4.0 — el HTML del editor se
sanea por lista blanca (un pegado con formato o un respaldo ajeno ya no puede
inyectar código), el respaldo incluye los miembros, el mapa mental respeta la
sangría, las listas del HTML exportado son válidas y ningún overlay ignora
Escape. **46 verificaciones automatizadas** en cinco suites, todas en CI
([detalles](./CHANGELOG.md)).

**0.4.0:** la app se entrega con la **suscripción activa** — plan Business,
todas las capacidades habilitadas y **sin topes** — administrable en
*Configuración → Plan* y activable con una licencia offline
([detalles](./docs/SUSCRIPCION.md)).

**0.3.0:** tablas reales (también al importar o pegar Markdown), **pegado de
Markdown directo en el editor**, **miembros sin límite** y **resaltado frase por
frase** mientras se lee en voz alta.

> ### Descargar
>
> | | Dónde | Qué es |
> |---|---|---|
> | 🪟 **Windows** | [Releases → `Nook-*-portable.exe`](https://github.com/iPUDDING/Nook/releases/latest) | app de escritorio, 78 MB, no instala nada |
> | 🌐 **Cualquier sistema** | [Demo en GitHub Pages](https://ipudding.github.io/Nook/) | la misma app en el navegador, sin descargar |
> | 🧑‍💻 **Código** | `git clone` + `npm install` + `npm run dev` | ver [Arrancar](#arrancar) |
>
> Windows SmartScreen advierte la primera vez porque el `.exe` no está firmado con
> un certificado de código: *Más información → Ejecutar de todas formas*. Podés
> comprobarlo compilándolo vos mismo (`cd desktop && npm run build:win`).
>
> Análisis de la interfaz, evidencia y qué se replicó exactamente: **[ANALISIS.md](./ANALISIS.md)**
> Mapa de qué funciones de OpenHub se integraron y cuáles no: **[docs/OPENHUB.md](./docs/OPENHUB.md)**
> Cómo se empaqueta como app de escritorio (Electron): **[docs/EMPAQUETADO.md](./docs/EMPAQUETADO.md)**
> Subirlo a GitHub sin sorpresas: **[docs/GITHUB.md](./docs/GITHUB.md)**
> Capturas reales generadas con Chromium headless: **[docs/capturas](./docs/capturas)**

---

## Arrancar

```bash
npm install
npm run dev            # http://localhost:3000
npm run verificar      # antes de subir: tsc --noEmit + next build
npm run build:static   # genera out/ (sitio estático: base del .exe y del artifact)
```

Producción:

```bash
npm run build && npm start
```

Requisitos: Node 18.18+ (probado con Node 22). No necesita base de datos ni
variables de entorno: el estado se guarda en `localStorage`.

> ⚠️ No corras `npm run build` con `npm run dev` en marcha: los dos escriben en
> `.next/` y el dev server empieza a devolver 404 en los assets. Si pasa:
> `rm -rf .next && npm run dev`.

---

## Qué hace

### Editor de bloques
Texto · Título 1/2/3 · lista con viñetas · lista numerada · lista de tareas ·
desplegable (toggle) · cita · bloque destacado (callout) · divisor · código.

- **Menú `/`** en cualquier bloque vacío (sólo ahí: un `/` en medio de una
  frase escribe una barra), con búsqueda y navegación por teclado. Incluye
  **/formula**, **/tabla**, **/cita**, **/código** y el resto de los bloques.
- **Atajos markdown** al empezar la línea: `# `, `## `, `### `, `- `, `1. `,
  `[] `, `> `, ` ``` `, `---`.
- **Handle lateral** al pasar el mouse: `+` inserta un bloque, `⠿` arrastra para
  reordenar (con línea azul de inserción).
- **Enter** parte el bloque donde está el caret · **Backspace** al inicio une con
  el anterior · **Tab / Shift+Tab** indenta · **↑ ↓** navegan entre bloques.
- Inline: **⌘B** negrita, **⌘I** itálica, **⌘U** subrayado, **⌘E** código.
- Toggles que pliegan a sus hijos por indentación.

**Encabezados plegables**: un Título 1/2/3 muestra un chevron al pasar por encima
y pliega su **sección** —todo lo que sigue hasta el próximo encabezado del mismo
nivel o menor—, como en la app de referencia. El estado se guarda con el bloque y
lo respetan el índice, la lectura en voz alta, el mapa mental, el Markdown y el
PDF: el mismo cálculo (`bloquesOcultos`) decide qué se ve en los cinco lugares.

**Código con lenguaje**: el bloque tiene selector de lenguaje (texto, JavaScript,
TypeScript, JSON, Python, SQL, Bash, HTML, CSS) y resaltado propio, sin
dependencias. Un `textarea` transparente sobre un `pre` coloreado: el caret es el
nativo, el pegado es texto y ningún `span` de color entra al documento guardado.
`Tab` sangra, `Escape` suelta el foco, el `.md` exportado lleva ` ```py ` y al
importar un `.md` la etiqueta del cercado fija el lenguaje.

**Multimedia en el texto**: `/imagen`, `/video`, `/audio` y `/archivo` insertan el
adjunto **dentro** de la página, con pie editable y control de ancho (25/50/75/100 %).
El bloque guarda un `fileId`: los bytes siguen en `IndexedDB` (una sola copia,
también visible en *Archivos*), así que quitar el bloque no borra el archivo y
duplicar la página no duplica un solo byte. Si el archivo no está en este
dispositivo, el bloque lo dice en vez de romperse; si el `fileId` es inválido,
vuelve a párrafo al cargar. El Markdown exportado lleva el pie y el nombre del
archivo; el HTML se lleva las imágenes embebidas (`data:` URI) para que el
archivo guardado se vea solo.

**Enlaces entre páginas y backlinks**: `/enlace` —o escribir `[[`— abre un
buscador de páginas y pega un enlace interno (`?p=<id>`, el mismo formato de
«Copiar enlace»). El clic navega dentro de la app y ⌘+clic lo abre aparte. Cada
página lista **«Vinculado desde»** con las que la enlazan: se calcula leyendo el
documento, así que borrar el enlace borra el backlink.

**Color y resaltado por fragmento**: al seleccionar texto aparece una barra con
negrita, itálica, subrayado, tachado, los **9 colores** de texto y los **9 de
resaltado**. Se aplican al fragmento (no al bloque), se guardan en el HTML y
sobreviven a la recarga; «sin color» devuelve el texto al color del tema. El
saneador conserva `color` y `background-color` y descarta cualquier otro `style`
(`url()`, `expression`, `var()`).

### Fórmulas

`$…$` es matemática en línea y `$$…$$` una fórmula desplegada y centrada. El
motor es propio (`lib/math.ts`), sin MathJax ni KaTeX ni tipografías de terceros:
entiende `^` y `^{…}`, `_`, `\frac{a}{b}`, `\sqrt[n]{…}`, `\binom{n}{k}`,
`\text{…}` (texto redondo, para unidades), `\mathbb{R}`, `\mathbf`, letras
griegas, operadores (`\approx`, `\le`, `\times`, `\sum`, `\int`, `\iff`…),
funciones en redonda (`\sin`, `\log`, `\lim`), acentos (`\vec`, `\bar`,
`\hat`, `\overrightarrow`…), `\left` / `\right` y **entornos**:
`cases`, `matrix`, `pmatrix`, `bmatrix`, `vmatrix` y `aligned` con sus filas
(`\\`) y columnas (`&`).

```text
La densidad es $< 0{,}15\text{ mA/cm}^2$ de corriente
$\frac{a}{b} + \sqrt{2} + \alpha \approx 1$
$x \in \mathbb{R}$, $\sin x$, $\mathbf{F} = m\mathbf{a}$
$$E = mc^2$$

$$
f(x) = \begin{cases} x^2 & x > 0 \\ -x & x \le 0 \end{cases}
$$
```

- Se dibuja **mientras se escribe**, cuando el caret ya no toca la fórmula: lo que
  sigue no cae dentro del exponente.
- **`/formula`** inserta `$ $` con el caret adentro; se cierra con **Esc**, con
  **Enter** o con un clic afuera.
- Se dibuja al escribir, al pegar Markdown, al abrir un documento ya guardado, en
  el **visor de Markdown** (incluidos `$$ … $$` de varias líneas, `\[…\]` y
  `\(…\)`) y dentro de las celdas de tabla.
- Lo que no es fórmula queda intacto: precios (`$5`, `$9,50`) y `\$` escapado.
- Exportar a Markdown devuelve `$…$`; el HTML exportado lleva el dibujo y su
  estilo.
- Buscar y reemplazar trabaja sobre el texto: no toca el interior de una fórmula,
  así el LaTeX guardado y lo que se ve nunca se desincronizan.

### Wiki con verificación
Cada página se puede **verificar**: responsable, fecha y vencimiento opcional (30
días, 90, un año). El chip azul bajo el título y el **tilde del árbol** dicen quién
la dio por buena. Vencida, el chip pasa a ámbar con el aviso de revisión, pero la
página **no se desverifica sola**: la marca es un hecho, no un permiso. Se guarda
con la página y viaja en el respaldo.

### Páginas
Portada (galería de 12 gradientes), icono emoji, título autoexpandible,
breadcrumb navegable, favoritos, duplicar, papelera con restaurar, "ancho
completo", páginas dentro de páginas sin límite de profundidad.

**Tipografía por página** desde el menú `⋯`: predeterminada, **serif** o **mono**.
Se guarda con la página (una nota de lectura en serif, una ficha técnica en mono)
y no toca el resto del workspace; el bloque de código sigue en monoespaciada.

**Texto pequeño** (`⌘⇧.` o el mismo menú) reduce el cuerpo de la página un 14 %
—títulos incluidos, porque las tres escalas de encabezado se miden en `em`— sin
tocar el zoom global ni la escala de lectura: las tres cosas se multiplican. Es
una preferencia **de la página**, como la fuente.

### Equipos y permisos (local)
La barra lateral tiene una sección por **equipo**: nombre, emoji, miembros y un
nivel de acceso por defecto (*total*, *editar*, *comentar* o *ver*). Crear una
página dentro de una sección la asigna a ese equipo; el panel del encabezado
—icono de persona— suma o saca miembros, cambia el acceso y borra el equipo (sin
borrar sus páginas, que quedan en «Equipo»).

Cada página puede tener su propio **acceso** (*Compartir → Acceso a esta página*)
con la lista de quiénes lo tienen. La app lo aplica **contra el miembro activo**
(«Quién sos» en Configuración): quien no está en la lista no ve la página en la
barra, y *comentar* o *ver* la dejan abierta pero en **sólo lectura**.

> Sin servidor no hay cuentas ni sesiones: el permiso se resuelve en el cliente y
> **no protege el archivo** —el respaldo JSON y el `localStorage` están en cada
> equipo—. La interfaz lo dice tal cual en el modal, en vez de prometer seguridad.

**Administración** (Configuración → Datos): invitar, cambiar roles y sacar gente
queda para propietario y administrador; hay **registro de auditoría** con quién
hizo qué y cuándo (últimos 400 eventos, filtrable y vaciable) y **retención del
historial** elegible entre 7, 30, 90 días o la del plan —el plan es el techo—.

### Bases de datos
Propiedades tipadas: **título, texto, selección, estado, multiselección, persona,
fecha, número, checkbox**, **archivos**, **URL**, **email**, **teléfono**,
**barra de progreso**, **verificación con responsable**, **creado el**, **editado
el**, **creado por**, **editado por**, **depende de** y **ID único**. Se crean, renombran y borran
desde el menú *Propiedades* (borrar una limpia también sus celdas, filtros,
cálculos y orden).

**Enlaces** (URL, email, teléfono): la celda guarda **texto** y el `href` se arma
al dibujar, así lo guardado nunca es HTML y un `javascript:` es texto y no un
enlace. `nook.app` se completa con `https://`, un email va a `mailto:` y un
teléfono a `tel:`; lo que no es un enlace válido se ve punteado, sin `href`.

**Fechas con rango, hora y zona**: cada propiedad de fecha elige en el panel de la
celda si guarda **un rango** (*desde/hasta*), **una hora** o **una zona horaria**
(IANA). La celda sigue siendo un solo valor —`2026-11-03/2026-11-07`,
`2026-11-05T14:30`— y se muestra en castellano: «3 – 7 nov 2026», «20 nov 2026 –
2 dic», «5 nov 2026 · 14:30 (ART)». La zona **sólo cambia el formato**: no hay
servidor que diga en qué zona se escribió algo, así que no se convierte el dato.
Un rango al revés se da vuelta al guardar, y orden, filtros, calendario y
recordatorios miran siempre la **fecha de inicio**.

**Creado por / editado por**: propiedades **derivadas**. Cada fila se firma sola al
crearse y al editarse con el **miembro activo** —se elige en Configuración, «Quién
sos»— y la celda lo muestra como chip con avatar y nombre. No se escriben a mano,
pero se **filtran y agrupan por persona**, y viajan en el respaldo.

**Barra de progreso**: 0–100 editable, acotada en el acto, con promedio y máximo
en el pie. **Verificación**: guarda quién y cuándo (fecha en la pista), se quita
eligiendo al mismo responsable y se filtra con «está verificado». **Creado el** y
**editado el** salen de la fila, no de una celda. **ID único**: correlativo con
prefijo (`SDT-1`, `SDT-2`…), con contador propio que no repite números al borrar.

**Archivos**: la celda acepta uno o varios adjuntos; guarda **ids** y los bytes
siguen en `IndexedDB`, así que una fila con cinco PDF no engorda el workspace y el
chip muestra el nombre (clic para abrir el visor, ✕ para quitarlo de la fila — el
archivo sigue en *Archivos*). El filtro ofrece «está vacío / tiene algo», la vista
lista cuenta los adjuntos y el Feed dice «N archivo(s)».
Siete vistas en caliente:

- **Tabla** — edición inline, crear fila, borrar fila, ordenar columnas y **pie
  con cálculo por columna** (contar, contar valores o vacíos, suma, media,
  mediana, mínimo, máximo, rango y «marcados» en las casillas). El cálculo se
  guarda con la vista.
- **Orden por varios criterios** — el primero manda y los siguientes desempatan;
  el menú numera cada criterio y muestra su sentido.
- **Board** — agrupado por estado, arrastrar tarjetas entre columnas, columnas
  plegables.
- **Lista** — compacta, con pills de propiedades (la multiselección muestra las
  dos primeras y un `+N`).
- **Galería**, **Cronología** y **Calendario** — tarjetas con portada, barras en
  el tiempo y rejilla mensual con arrastre de fechas. La **cronología** dibuja el
  rango de cada fila y, si la base tiene la propiedad **«Depende de»**, las
  flechas de quién espera a quién y el **camino crítico** en rojo: cuántas tareas
  y cuántos días de trabajo manda la cadena más larga.
- **Feed** — cada fila como una entrada de lectura corrida, con el título grande
  y sus propiedades en texto; el título abre el panel de fila.

Filtro por estado, orden por cualquier propiedad (uno o varios criterios),
buscador, y creación de opciones nuevas de selección escribiendo en la celda.
Click en una fila abre el **panel de fila** (peek) con título y todas las
propiedades editables.

**Plantillas de fila**: desde el panel de una fila, «Guardar como plantilla» deja
sus valores listos para repetirlos; el botón *Plantillas* de la barra crea una
entrada nueva con esos valores (o vacía) y permite borrar la plantilla. Se guarda
con la base, así que también viaja en el respaldo.

**Filtros combinables**: varias condiciones con **Y / O** («todas» o «alguna»),
sobre cualquier propiedad y con el operador que corresponda a su tipo —*es*, *no
es*, *contiene*, *mayor que*, *menor que*, *está vacío*, *tiene algo*, *está
marcado*—. La condición se muestra escrita («Estado es «En curso»») y se puede
quitar una por una. El motor vive en `lib/filters.ts`, separado de la interfaz.

### Lectura en voz alta (Web Speech API)
Motor propio sobre `speechSynthesis`, con las voces **que ya tenga el sistema**
—no incluye ni descarga voces—.

- **Botón ▶ de la barra superior o `⌘⇧R`**: lee el título y todos los bloques
  visibles. Si hay texto seleccionado, lee **la selección**.
- **Clic derecho sobre cualquier párrafo → “Empezar a leer desde aquí”**: arranca
  en la frase que está justo debajo del puntero, no al principio de la página
  (la segunda opción, “Leer este bloque”, empieza en el bloque entero).
- **Resaltado sincronizado en dos capas**: la frase que suena se pinta suave y
  lo que la voz **ya pronunció** se marca más fuerte, de modo que se ve el avance
  palabra por palabra. El párrafo activo se marca aparte y la vista se desplaza
  sola si hace falta. También resalta el título.
- **Barra flotante de cristal esmerilado** con progreso, tiempo transcurrido y
  restante, palabras que faltan, fragmento actual, velocidad rápida y control de
  fragmento (anterior / repetir / siguiente / detener).
- **Tres posiciones**: flotante y arrastrable, o acoplada al lateral izquierdo o
  derecho en vertical. En vertical, anterior/siguiente/detener se quedan en una
  fila horizontal. La posición se guarda y también se mueve con las flechas
  cuando el asa tiene el foco.
- **`Espacio`** pausa o reanuda sin robarle la tecla al editor ni a los botones.
- Los bloques de código y los divisores no se leen, y lo que cuelga de un toggle
  cerrado tampoco.

Detalles de implementación que evitan los problemas clásicos de la API: la cola
se trocea **por frases de menos de 180 caracteres** (Chrome deja de emitir
`onend` en utterances largas), cada arranque invalida los callbacks viejos con un
token de generación, y hay un perro guardián que avanza si `onend` nunca llega.
La velocidad real (caracteres/segundo) se **calibra** con lo ya pronunciado, así
el tiempo restante no es una constante. El avance del subrayado **no depende de
`onboundary`**: muchas voces del sistema (las SAPI de Windows dentro de Electron,
por ejemplo) no emiten ese evento, así que un estimador alimentado por la
velocidad medida mueve el resaltado y los eventos reales, cuando llegan, lo
corrigen.

### Modo lectura
`⌘⇧E` o el icono de libro. Oculta el chrome de edición (botones de portada,
icono, handles) y aplica un **papel**: blanco, sepia, gris o negro. El tamaño del
texto es ajustable y hay una **barra fina de progreso** en el borde superior.

La **posición de lectura se guarda por página**: volvés a una nota de hace tres
días y retoma exactamente donde estabas. El pie de página muestra palabras y
minutos de lectura del documento.

### Índice de la página
`⌘⇧O` o el icono de lista en la barra superior. Es lo que más se pide en las
comunidades del rubro —navegar páginas largas— y lo que la app de referencia
resuelve a medias (su índice no ve los encabezados de adentro de un toggle
cerrado; la extensión más popular del ecosistema existe en buena parte por esto).

- Un ítem por encabezado (`H1`, `H2`, `H3`), con la **jerarquía por sangría** y
  el texto limpio, sin marcado.
- **Salto** con clic: la sección queda arriba y se marca la sección activa a
  medida que se desplaza la página.
- **No inventa secciones**: lo que está dentro de un toggle cerrado no aparece, y
  aparece en cuanto se abre.
- No toca el documento: es una vista, no un bloque guardado.

### Mapa mental
`⌘⇧M` convierte la página en un mapa interactivo, sin librerías (SVG propio).

- Jerarquía desde los encabezados y las listas de la página.
- **Zoom** con rueda o botones, **paneo** arrastrando, **colapsar ramas** con
  click en el nodo, **encuadrar** y **expandir/colapsar todo**.
- **Búsqueda** con contador de coincidencias y salto a la siguiente (`Enter`).
- **Editor de contornos** lateral (ocultable) para reordenar el mapa sin tocar la
  página, y **modo foco**.
- **Exportación**: Markdown, SVG, PNG 2× y copiar contorno.

### Pomodoro compartido
`⌘⇧P` o el icono de reloj. Vive por encima del árbol de componentes, así que
cerrar el panel no lo detiene.

- Duraciones configurables de enfoque, descanso y descanso largo, con ciclo de N
  sesiones.
- Anillo de progreso, pausar, reiniciar, saltar fase.
- **Alarmas sintetizadas con WebAudio**: tres notas ascendentes al terminar el
  enfoque, dos descendentes al terminar el descanso. Sin archivos de audio.
- Histograma de los últimos 7 días y contador de hoy, persistido.

### Archivos
- **Importar** `.md` / `.markdown` / `.txt` desde el botón del sidebar o
  arrastrándolos sobre la barra lateral: se convierten en **bloques reales**
  (títulos, listas, tareas, citas, código, divisores), no en un `<pre>`.
- **PDF**: se abre y se lee **adentro de la app** —visor con páginas, alto, «abrir en
  grande» y descarga—, importándolo con el botón, arrastrándolo sobre la barra o con
  el comando `/pdf`. Su **texto** no se convierte en bloques ni entra en la búsqueda:
  el aviso está debajo del visor.
- **También entran** `.docx` (ZIP + XML, sin dependencias), HTML de Notion,
  **`.enex` de Evernote** (una página por nota, con fecha y etiquetas al pie y los
  adjuntos avisados), **Trello** (`.json` del tablero → base en board agrupada por
  lista, con vencimiento y etiquetas en su tipo) y **Asana** (`.json` de tareas →
  base con responsable y casilla de completada). Un `.doc` viejo **no** entra y el
  aviso dice por qué; un `.pdf` sí, para leerlo.
- **Exportar** cualquier página a **Markdown**, a **HTML autónomo** o a **PDF**
  desde el menú `⋯`, y **respaldo JSON** completo desde Configuración.
- **PDF** sin dependencias: arma el mismo HTML (con las imágenes embebidas) y lo
  manda al diálogo de impresión del sistema desde un `iframe` oculto —«Guardar
  como PDF»—, con A4, `break-inside: avoid` en figuras/tablas/código y sin cortar
  las secciones plegadas.
- **Publicar** una página como archivo HTML autónomo desde Compartir (sirve para
  subirlo a cualquier hosting; no hay dominio propio ni enlace que caduque) y
  **recortar una página web** pegando su HTML, con el origen anotado al pie. La app
  es **instalable desde el navegador** (manifiesto web, abre sin barra); no hay apps
  nativas.

### Edición
- **Deshacer y rehacer** con dos botones en la barra superior y con `⌘Z` / `⌘⇧Z`
  (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`): texto, bloques, celdas de una base y hasta
  el borrado de una página. Los pasos se agrupan —tipear seguido es un solo
  ⌘Z— y las pilas son de la sesión: al recargar queda el **historial de versiones**.

### Configuración
`⌘,` — seis pestañas: **Apariencia** (tema, ancho, papel), **Voz** (voz del
sistema, velocidad, tono, volumen, seguir la lectura, probar), **Lectura**
(tamaño, progreso, recordar posición), **Pomodoro**, **Pronunciación** (reglas
que cambian sólo lo que se pronuncia, nunca el documento) y **Datos** (métricas,
exportar/importar respaldo, restablecer).

---

## Atajos

| Atajo | Acción |
|---|---|
| `⌘K` | Buscar páginas / ejecutar comandos |
| `⌘\` | Mostrar u ocultar la barra lateral |
| `⌘⇧L` | Modo oscuro / claro |
| `⌘⇧R` | Leer la página en voz alta |
| `Clic derecho` | Empezar a leer desde ese párrafo |
| `Espacio` | Pausar / reanudar la voz |
| `F11` | Pantalla completa |
| `⌘⇧E` | Modo lectura (papel) |
| `⌘⇧O` | Índice de la página |
| `⌘⇧M` | Mapa mental |
| `⌘⇧P` | Pomodoro |
| `⌘,` | Configuración |
| `?` | Ayuda de atajos |
| `/` | Menú de bloques (en un bloque vacío) |
| `Esc` | Cerrar la fórmula que se está escribiendo |
| `⌘B` `⌘I` `⌘U` `⌘E` | Negrita · itálica · subrayado · código |
| `⌘⇧7` `⌘⇧8` `⌘⇧9` | Lista numerada · viñetas · tareas |
| `Tab` / `⇧Tab` | Indentar / desindentar |
| `Esc` | Cerrar menú o diálogo |

En Windows/Linux usá `Ctrl` donde dice `⌘`.

---

## Estructura

```
mi-app/
├── app/
│   ├── layout.tsx            metadata, fuentes del sistema, <html>
│   ├── page.tsx              monta <AppShell/>
│   └── globals.css           tokens (light/dark), papeles de lectura, cristal
├── components/
│   ├── AppShell.tsx          layout, tema, atajos globales, posición de lectura
│   ├── Sidebar.tsx           árbol, utilidades, importar Markdown (picker + drop)
│   ├── TopBar.tsx            breadcrumb + lectura/mapa/pomodoro + menú ⋯
│   ├── PageView.tsx          portada, icono, título, editor o base de datos
│   ├── Editor.tsx            bloques, caret, menú "/", drag & drop, markdown
│   ├── Database.tsx          tabla, board, lista, celdas tipadas, panel de fila
│   ├── CommandPalette.tsx    ⌘K (páginas + comandos, incluidos los nuevos)
│   ├── Settings.tsx          configuración en 6 pestañas
│   ├── Modals.tsx            compartir, atajos, papelera (+ `Shell` exportado)
│   ├── Outline.tsx           índice de secciones: salto, sección activa
│   ├── mindmap/MindMap.tsx   mapa mental: SVG, zoom, búsqueda, exportar
│   ├── pomodoro/Pomodoro.tsx provider + capa flotante + alarmas WebAudio
│   ├── tts/Speech.tsx        motor de voz (cola, token, perro guardián, calibración)
│   ├── tts/ReadingBar.tsx    barra flotante / acoplada
│   ├── tts/useReadAloud.ts   "leer página" o "leer selección"
│   ├── Icon.tsx              60 iconos SVG inline
│   └── ui.tsx                Popover, MenuItem, Pill, Avatar, Skeleton
├── lib/
│   ├── types.ts              modelo de datos + preferencias (voz, lectura, pomodoro)
│   ├── store.ts              Zustand + persist + todas las acciones + respaldos
│   ├── seed.ts               workspace de ejemplo (8 páginas, 2 bases de datos)
│   ├── speech.ts             texto→voz, troceado, reglas, métricas (puro)
│   ├── markdown.ts           Markdown ⇄ bloques, contornos, exportar HTML/MD
│   ├── mindmap.ts            árbol + layout tidy (puro)
│   └── utils.ts              árbol de páginas, fechas, paleta, descargas
├── desktop/                  app de escritorio: main.cjs (Electron) + config de electron-builder
├── .github/workflows/        ci.yml (build web) · desktop.yml (.exe)
├── scripts/
│   ├── capturas.mjs          17 capturas + verificación de runtime
│   └── export-static.mjs     build:static con la variable de entorno
└── docs/
    ├── capturas/             PNGs generados por ese script
    ├── OPENHUB.md            qué se integró del spec y qué no, con motivos
    └── EMPAQUETADO.md        cómo se arma el .exe con Electron y qué está verificado
```

---

## Integración continua

Dos workflows, con propósitos distintos:

**`ci.yml`** — en cada push a `main` y en cada pull request: `npm ci` →
`tsc --noEmit` → **`npm run lint`** (ESLint) → `next build` → `npm run build:static`. Deja un artifact
**`nook-web`** con el sitio estático comprimido, listo para servir o desplegar en
cualquier hosting estático. Se sube un `.zip` de `out/` y no la carpeta `.next`
porque `upload-artifact` **ignora archivos ocultos desde la v4.4** y `.next`
empieza con punto: eso producía el warning `No files were found with the provided
path: .next`.

**`desktop.yml`** — se dispara solo al cambiar `desktop/**`, la UI o el build
estático (también manual: *Actions → desktop → Run workflow*). Corre en
`windows-latest`, ejecuta `electron-builder` y deja el **`.exe` portable y el
instalador** en el artifact `nook-windows`. Tarda ~6-8 min. Ver
[docs/EMPAQUETADO.md](./docs/EMPAQUETADO.md).

El paso de lint se agregó en la 0.67.0. Antes `npm run lint` era `next lint`, que
en Next 15.5 abre un **asistente interactivo**: en CI se hubiera quedado esperando
una respuesta en vez de revisar el código, y en la práctica no revisaba nada. Hoy
es ESLint con `eslint.config.mjs` (reglas de Next + hooks de React + TypeScript,
sin `any` ni `console.log` sueltos).

Ninguno necesita secretos ni variables de entorno.

---

## Empaquetado

```bash
cd desktop
npm install
npm run build:linux                      # carpeta ejecutable de Linux
npm run build:win                        # .exe portable (necesita wine en Linux)
# sin wine, el portable sale igual salteando el editor de recursos del .exe:
npx electron-builder --win portable zip --x64 -c.win.signAndEditExecutable=false
```

El portable queda en `desktop/release/Nook-<versión>-portable.exe` y adentro lleva
`resources/web`, que es el mismo `out/` que verifican las suites.

## Verificación automática

Hay **1763 comprobaciones en 87 suites** (ese número lo escribe el propio runner en
`test-results/ultima-corrida.json` al terminar: antes se copiaba a mano y quedaba
viejo), cada una contra el sitio estático ya
compilado (se sirve `out/` en el puerto 4321), más `verificar-portable.mjs`, que
prueba el paquete, y `verificar-publicacion.mjs`, que no abre navegador: revisa
los workflows, las versiones de las acciones de GitHub, la licencia y el aviso
legal.

Para correrlas todas de una, sin listarlas a mano (`--sin-lockfile` saltea la de
npm, que necesita el registro; `verificar-desktop` se saltea sola porque pide la
ruta de un binario, y avisa):

```bash
node scripts/correr-suites.mjs http://127.0.0.1:4321 --sin-lockfile
``` Salen con código 1 si algo falla, así que sirven tanto a mano
como en CI:

```bash
npm run build:static
python3 -m http.server 4321 --directory out &

node scripts/verificar-fechas-autoria.mjs         http://127.0.0.1:4321  #  25 — fechas con rango/hora/zona y «creado por / editado por»
node scripts/verificar-dependencias.mjs           http://127.0.0.1:4321  #  32 — cronología con dependencias, flechas y camino crítico
node scripts/verificar-equipos-acceso.mjs         http://127.0.0.1:4321  #  29 — equipos, secciones y acceso por página (con su límite)
node scripts/verificar-administracion.mjs         http://127.0.0.1:4321  #  34 — roles, registro de auditoría y retención del historial
node scripts/verificar-importar-enex-trello.mjs    http://127.0.0.1:4321  #  26 — Evernote (.enex), Trello y Asana (.json) como páginas y bases
node scripts/verificar-publicar-recortar.mjs       http://127.0.0.1:4321  #  24 — publicar como HTML, instalable y recorte de la web por HTML
node scripts/verificar-deshacer.mjs                http://127.0.0.1:4321  #  24 — deshacer y rehacer con sus botones y atajos
node scripts/verificar-alcance.mjs                 http://127.0.0.1:4321  #  11 — el panel «qué no hay, y por qué»
node scripts/verificar-auditoria-final.mjs         http://127.0.0.1:4321  #  43 — auditoría de entrega: arranque roto, recorrido completo, teléfono
node scripts/verificar-pdf.mjs                     http://127.0.0.1:4321  #  33 — abrir y leer PDFs con su visor, página a página
node scripts/verificar-accesibilidad.mjs           http://127.0.0.1:4321  #   5 — axe-core: claro, oscuro, base de datos, Configuración y móvil
node scripts/verificar-bd-grande.mjs               http://127.0.0.1:4321  #  10 — base de 2.000 filas: nodos, tiempos, aviso y datos intactos
node scripts/verificar-errores.mjs                 http://127.0.0.1:4321  #  10 — frontera de error y respaldo de rescate
node scripts/verificar-exportar-zip.mjs           http://127.0.0.1:4321  #  32 — ZIP del workspace (abierto con unzip) y CSV de una base
node scripts/verificar-math-embeds.mjs            http://127.0.0.1:4321  #  32 — ecuación como bloque y embeds de apps (Figma, Drive, mapas…)
node scripts/verificar-portable.mjs                                    #  20 — el paquete: PE x64, asar, web idéntica y suites contra el paquete
node scripts/verificar-portada.mjs                http://127.0.0.1:4321  #  21 — portada: patrones, imagen propia y encuadre
node scripts/verificar-columnas.mjs               http://127.0.0.1:4321  #  28 — bloques al costado: dos a cuatro columnas en la página
node scripts/verificar-importar-docx.mjs          http://127.0.0.1:4321  #  24 — importar .docx y HTML de Notion sin dependencias
node scripts/verificar-recordatorios.mjs          http://127.0.0.1:4321  #  24 — recordatorios por columna de fecha en la bandeja
node scripts/verificar-boton-acciones.mjs         http://127.0.0.1:4321  #  27 — botón que escribe en la fila, variables y avisos
node scripts/verificar-tabla-estilos.mjs          http://127.0.0.1:4321  #  23 — encabezado opcional, alineación y ancho por columna
node scripts/verificar-tercer-agrupado.mjs        http://127.0.0.1:4321  #  33 — tres niveles de agrupado, plegado por camino y «+» con valores
node scripts/verificar-formulas-listas.mjs        http://127.0.0.1:4321  #  24 — fórmulas sobre listas: contar, unir, suma, relación y rollup
node scripts/verificar-tabla-combinar.mjs         http://127.0.0.1:4321  #  27 — combinar celdas: fila, columna, bloque, separar y saneado
node scripts/verificar-botones.mjs               http://127.0.0.1:4321  #  22 — bloque botón y acciones de botón sobre datos
node scripts/verificar-emojis-agrupar.mjs         http://127.0.0.1:4321  #  23 — 600 emojis con búsqueda y agrupar por texto/número
node scripts/verificar-automatizaciones.mjs       http://127.0.0.1:4321  #  22 — automatizaciones: disparador, acción y guarda contra bucles
node scripts/verificar-base-inline-panel.mjs     http://127.0.0.1:4321  #  33 — base incrustada en una página y panel de widgets
node scripts/verificar-vistas-nombre.mjs         http://127.0.0.1:4321  #  39 — vistas con nombre: dos miradas de la misma base
node scripts/verificar-relaciones-rollup.mjs  http://127.0.0.1:4321  #  35 — relación entre bases (dos vías) y rollup con 10 cálculos
node scripts/verificar-achiques.mjs          http://127.0.0.1:4321  #  26 — opciones arrastrables, buscador de la base, portada con imagen
node scripts/verificar-subgrupos-fecha.mjs   http://127.0.0.1:4321  #  35 — agrupar por fecha (día/semana/mes/año) y subgrupos
node scripts/verificar-agrupar-tabla.mjs       http://127.0.0.1:4321  #  35 — agrupado en la tabla: secciones, plegado, alta por grupo
node scripts/verificar-numeros-y-orden.mjs  http://127.0.0.1:4321  #  36 — formato de número, ordenar por estado, filtros, CSV y ajustes
node scripts/verificar-030.mjs              http://127.0.0.1:4321  #  15 — editor, tablas, pegado, export, mapa, arrastre, teclado
node scripts/verificar-040.mjs              http://127.0.0.1:4321  #  15 — suscripción, licencias, topes, respaldo, export y roles
node scripts/verificar-seguridad.mjs        http://127.0.0.1:4321  #  13 — saneo de HTML, datos corruptos y entradas basura
node scripts/verificar-movil.mjs            http://127.0.0.1:4321  #   3 — ventanas angostas y scroll horizontal
node scripts/verificar-modales.mjs          http://127.0.0.1:4321  #  11 — cada modal y el Pomodoro abren y cierran
node scripts/verificar-lectura.mjs          http://127.0.0.1:4321  #   7 — subrayado, leer desde aquí, F11
node scripts/verificar-historial.mjs        http://127.0.0.1:4321  #  12 — versiones por página, retención, cuota llena, respaldo
node scripts/verificar-carpetas.mjs         http://127.0.0.1:4321  #  13 — carpetas, adjuntos, visor, topes, papelera, respaldo
node scripts/verificar-visor-ampliado.mjs   http://127.0.0.1:4321  #  17 — Markdown, CSV, JSON, código, imágenes, recorte, selección
node scripts/verificar-anchos.mjs           http://127.0.0.1:4321  #   8 — igualar anchos, topes, columna fija
node scripts/verificar-formulas.mjs         http://127.0.0.1:4321  #  41 — $…$, entornos, visor de Markdown, export, /formula, celdas
node scripts/verificar-busqueda.mjs         http://127.0.0.1:4321  #  11 — buscar y reemplazar en la página
node scripts/verificar-busqueda-global.mjs  http://127.0.0.1:4321  #   9 — buscador global y resultados
node scripts/verificar-calendario.mjs       http://127.0.0.1:4321  #  18 — vistas de calendario y repeticiones
node scripts/verificar-copias.mjs           http://127.0.0.1:4321  #  10 — copias, respaldos y fecha de los nombres
node scripts/verificar-iconos.mjs           http://127.0.0.1:4321  #  22 — emojis, iconos de página y selector
node scripts/verificar-mover.mjs            http://127.0.0.1:4321  #  11 — mover páginas y archivos
node scripts/verificar-arrastrar.mjs        http://127.0.0.1:4321  #  11 — arrastrar bloques
node scripts/verificar-arrastrar-paginas.mjs http://127.0.0.1:4321 #  11 — arrastrar páginas en el árbol
node scripts/verificar-propiedades.mjs      http://127.0.0.1:4321  #   9 — propiedades de una base
node scripts/verificar-repeticion.mjs       http://127.0.0.1:4321  #   9 — tareas que se repiten
node scripts/verificar-bloqueo.mjs          http://127.0.0.1:4321  #  10 — páginas bloqueadas
node scripts/verificar-vistas.mjs           http://127.0.0.1:4321  #  68 — tablas, fechas, feed, pie, plantillas, orden, propiedades, filtros
node scripts/verificar-vistas-config.mjs    http://127.0.0.1:4321  #  10 — configuración de vistas
node scripts/verificar-zoom.mjs             http://127.0.0.1:4321  #  13 — zoom y tamaños de texto
node scripts/verificar-mapa-mental.mjs      http://127.0.0.1:4321  #  22 — mapa mental: rueda, paneo, nodos, búsqueda, export
node scripts/verificar-indice.mjs           http://127.0.0.1:4321  #  14 — índice: secciones, salto, toggle cerrado, atajo
node scripts/verificar-resistencia.mjs      http://127.0.0.1:4321  #  23 — estado corrupto, disco lleno, 600 operaciones al azar
node scripts/verificar-media.mjs            http://127.0.0.1:4321  #  14 — imagen en la página, pie, alt, ancho, export, archivo roto
node scripts/verificar-enlaces.mjs          http://127.0.0.1:4321  #  16 — enlaces entre páginas, [[, backlinks, saneo del href
node scripts/verificar-colores.mjs          http://127.0.0.1:4321  #   9 — color de texto y resaltado por fragmento
node scripts/verificar-archivos.mjs         http://127.0.0.1:4321  #  14 — propiedad de archivos: alta, adjuntar, visor, filtro
node scripts/verificar-texto-chico.mjs      http://127.0.0.1:4321  #  10 — texto pequeño por página, atajo, recarga
node scripts/verificar-codigo.mjs           http://127.0.0.1:4321  #  18 — lenguaje, resaltado, Tab, export con cercado
node scripts/verificar-pdf.mjs             http://127.0.0.1:4321  #  13 — Exportar PDF: iframe, `nook:pdf`, imágenes, A4
node scripts/verificar-encabezados.mjs      http://127.0.0.1:4321  #  14 — plegar encabezados, índice, export, saneo
node scripts/verificar-propiedades-nuevas.mjs http://127.0.0.1:4321 #  29 — URL, email, teléfono, progreso, verificación, ID
node scripts/verificar-wiki.mjs             http://127.0.0.1:4321  #  16 — páginas verificadas, vencimiento, aviso, saneo
node scripts/verificar-subitems.mjs         http://127.0.0.1:4321  #  18 — sub-ítems: sangría, chevron, plegado, ciclos, borrado
node scripts/verificar-formulario.mjs       http://127.0.0.1:4321  #  14 — vista Formulario: campos, validación, alta, recarga
node scripts/verificar-enlaces-guardados.mjs http://127.0.0.1:4321 #  17 — fichas de enlace: saneo, edición, embed, búsqueda, export
node scripts/verificar-sincronizados.mjs    http://127.0.0.1:4321  #  16 — copiar/pegar referencia, sólo lectura, huérfanas, export
node scripts/verificar-graficos.mjs         http://127.0.0.1:4321  #  20 — vista Gráfico: formas, cálculos, grupos, filtros, recarga
node scripts/verificar-botones.mjs          http://127.0.0.1:4321  #  16 — propiedad Botón: acción, configuración, saneo, formulario
node scripts/verificar-comentarios.mjs      http://127.0.0.1:4321  #  16 — comentarios: página, bloque, fragmento, hilo, resolver, saneo
node scripts/verificar-mis-tareas.mjs       http://127.0.0.1:4321  #  12 — «Mis tareas»: transversal, orden, hechas, filtro, navegación
node scripts/verificar-grafo.mjs            http://127.0.0.1:4321  #  14 — mapa de enlaces: aristas, bucles, papelera, sueltas, navegación
node scripts/verificar-bandeja.mjs          http://127.0.0.1:4321  #  15 — bandeja: tres tipos, orden, filtros, se vacía sola, navegación
node scripts/verificar-menciones.mjs        http://127.0.0.1:4321  #  15 — menciones: @persona, @hoy, saneado, esc, dos seguidas
node scripts/verificar-csv.mjs              http://127.0.0.1:4321  #  18 — CSV: separador, comillas, tipos, celdas vacías, pie, recarga
node scripts/verificar-plantillas.mjs       http://127.0.0.1:4321  #  14 — plantillas: galería, aplicar, base, ids nuevos, recarga
node scripts/verificar-paleta-filtros.mjs   http://127.0.0.1:4321  #  12 — ⌘K: clase, persona mencionada/asignada, orden, reset
node scripts/verificar-formulas-propiedad.mjs http://127.0.0.1:4321 #  17 — fórmula como propiedad: prop(), if, days, sin eval, editor
```

Requiere `npx playwright install chromium`. El escritorio tiene su propia
comprobación, que arranca el binario empaquetado y lo mira por CDP:

```bash
cd desktop && npx electron-builder --linux dir && cd ..
xvfb-run -a node scripts/verificar-desktop.mjs desktop/release/linux-unpacked/nook-desktop
```

Todas corren en cada push (job `e2e` de `.github/workflows/ci.yml`).

### Capturas

```bash
npm run capturas
```

Recorre la app en Chromium headless, guarda **17 capturas** en `docs/capturas/` y
**sale con código 1 si hubo cualquier error de consola o de página**. Última
corrida: `✔ sin errores de consola ni de página`.

Como el contenedor de CI no tiene voces instaladas, el script inyecta un
`speechSynthesis` de prueba que emite `onstart`/`onboundary`/`onend` con
temporizadores. No reproduce audio: sirve para ejercitar la máquina de estados
del motor (cola, progreso, resaltado, avance entre fragmentos) y poder capturar
la barra. En una máquina con voces reales el motor usa las del sistema.

---

## Versión portable (sin instalar nada)

El escritorio es Electron envolviendo el mismo export estático. Tres pasos:

```bash
cd desktop
npm install
npm run web        # build:static → out/, la web que viaja adentro
npm run build:win  # portable + instalador en desktop/release/
```

`npm run build:win` deja dos cosas en `desktop/release/`:

| Archivo | Qué es |
| --- | --- |
| `Nook-<versión>-portable.exe` | **Un solo archivo**: se ejecuta y abre la app, sin instalar. Descomprime a una carpeta temporal y guarda tus datos en el perfil de usuario. |
| `Nook Setup <versión>.exe` | Instalador NSIS, para quien prefiere entrada en el menú de inicio. |

Detalles que conviene saber:

- **Sin firma de código.** Windows va a mostrar un aviso de SmartScreen la primera
  vez («Windows protegió tu PC»): *Más información → Ejecutar de todos modos*. Es lo
  que pasa con cualquier `.exe` que no pagó un certificado, no un problema del
  archivo.
- **Empaquetando desde Linux** hace falta wine para reescribir el ícono y la
  versión del `.exe`; sin wine, `electron-builder --win portable -c.win.signAndEditExecutable=false`
  igual produce el portable, con el ícono genérico de Electron en el archivo (la app
  adentro tiene el suyo). Desde Windows o macOS no hace falta el flag.
- **La verificación del paquete** es `node scripts/verificar-portable.mjs`: revisa
  que el `.exe` sea un PE x64, que `app.asar` lleve el `main.cjs` y la versión del
  repo, que `resources/web/` sea **byte por byte** el export recién hecho y que esa
  carpeta, servida tal cual, pase las suites de la app.

> Si buscás una versión que corra **sin Electron**, `npm run build:static` deja la
> app entera en `out/` (1,6 MB). No se abre con doble clic —Next exporta rutas
> absolutas `/_next/...` y bajo `file://` no resuelven—: se sirve con
> `python3 -m http.server` o el que tengas a mano.

---

## Publicarlo en GitHub y compartirlo

Guía completa y al día: **[PUBLICAR.md](./PUBLICAR.md)**. Para el circuito de
subida con GitHub Desktop (sin terminal): **[SUBIR-A-GITHUB.md](./SUBIR-A-GITHUB.md)**.

El resumen, porque son cuatro piezas:

1. **Repo público** en `github.com/iPUDDING/Nook` (Pages y las Releases no se
   publican en repos privados con cuenta gratuita).
2. **Push a `main`** → corre `build` (tipos + build + **las 87 suites** en CI).
3. **Settings → Pages → Source: `GitHub Actions`**, una sola vez. Si Actions dice
   `Get Pages site failed` (404), Pages todavía no está habilitado: `configure-pages`
   usa `GITHUB_TOKEN` y no puede crear el sitio por sí solo. Habilitalo como admin
   del repo; no hace falta guardar un `GH_TOKEN` para el deploy → la demo queda en
   <https://ipudding.github.io/Nook/>.
4. **Tag `v0.70.0`** (`git tag v0.70.0 && git push origin v0.70.0`) → el workflow
   `release` compila el `.exe` en Windows y lo adjunta a
   [Releases](https://github.com/iPUDDING/Nook/releases/latest). **Ese es el
   enlace que se comparte.**

> Si arrancás desde el `.zip` de la entrega: descomprimí **fuera** de OneDrive o
> Dropbox (ahí se corrompe el `.git`), abrí la carpeta en GitHub Desktop y seguí
> `SUBIR-A-GITHUB.md`. El zip no trae `node_modules`, `out/` ni
> `desktop/release/`: `npm ci` y `npm run build:static` los regeneran.

---

## Comunidad

- **Bugs y propuestas:** usá las plantillas de issues del repo.
- **Cómo contribuir:** [CONTRIBUTING.md](./CONTRIBUTING.md) (mapa del código,
  contrato del store, recetas y reglas del proyecto).
- **Convivencia:** [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
- **Seguridad:** [SECURITY.md](./SECURITY.md) — reportes privados, no en issues.
- **Historial de versiones:** [CHANGELOG.md](./CHANGELOG.md).
- **Modelo de suscripción y licencias:** [docs/SUSCRIPCION.md](./docs/SUSCRIPCION.md).
- **Publicar tu propio fork o release:** [docs/GITHUB.md](./docs/GITHUB.md).

Licencia [MIT](./LICENSE): podés usarlo, modificarlo y redistribuirlo citando el
copyright.

## Privacidad

Todo vive en el `localStorage` de tu navegador. **No es almacenamiento
cifrado**: quien tenga acceso al perfil del sistema puede inspeccionarlo. No hay
cuenta, backend, analítica ni envío de documentos a terceros.

---

## Pendientes (roadmap)

Ordenados por impacto, no por dificultad:

1. **Deshacer/rehacer global** (⌘Z) con historial de snapshots del store.
2. **Selección múltiple de bloques** (Shift+click / arrastre) y acciones en lote.
3. **Drag & drop de páginas** en el sidebar (mover ya funciona por código).
4. **Cuerpo de la fila**: que cada fila de la base de datos sea una página con
   bloques propios (hoy el peek muestra sólo propiedades).
5. **«Lugar»** con geocoding — único tipo de propiedad del informe #28 que queda
   afuera: pide red y la app no habla con la red. Los otros doce están hechos.
6. **Convertir Office en el visor** (`mammoth`/SheetJS): hoy se avisa y se ofrece
   la descarga; convertirlos a HTML pide dos dependencias más y se muestra a
   medias con frecuencia. El razonamiento largo quedó en
   [docs/OPENHUB.md](./docs/OPENHUB.md).
7. **Búsqueda con ranking** (hoy es `includes`) y resultados por contenido.
8. **Backend**: el camino corto es Supabase (Postgres + Realtime) reemplazando
   `lib/store.ts`; el modelo ya está serializado en JSON, así que migra sin
   fricción.

---

## Nota legal

Proyecto educativo de replicación de **patrones de interfaz**. No incluye
código, assets, logos, nombres de marca ni tipografías de Notion, ni código de
OpenHub, y no está afiliado a Notion Labs ni a SrMaxi. Todos los nombres de
producto del seed son ficticios. Si lo publicás, evitá presentarlo como el
producto original o usar su marca: eso sí trae problemas.
