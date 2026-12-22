# Auditoría y hoja de ruta — Nook 0.66.0

**Qué se audita:** Nook 0.66.0 (`mi-app`, HEAD `ee72b49`, 58 commits), compilado como
sitio estático (`out/`) — exactamente lo que va en el `.exe`, el portable y la web.
**Contra qué se compara:** Notion (app de referencia) y seis alternativas del mercado.
**Quién mira:** producto, investigación UX y arquitectura, los tres con la misma regla:
lo que no se midió, se declara.

> Esta auditoría **no** repite la de `docs-auditoria-0.66.0.md`. Aquella preguntaba
> «¿funciona lo que dice que hace?» (84 suites, 1.679 comprobaciones, 0 fallas). Ésta
> pregunta «¿es un producto que alguien elegiría, y qué lo frena?». Por eso hay
> números nuevos: milisegundos, nodos en el DOM, contrastes, objetivos táctiles,
> peticiones de red.

---

## 1. Resumen ejecutivo

**Veredicto en una línea:** Nook ya es un **clon de escritorio sorprendentemente
completo** —más profundo en bases de datos y lectura que muchas alternativas
comerciales— y a la vez **no es todavía un producto completo**: le falta lo que en
Notion no es opcional (colaboración, móvil, escala de datos) y tiene tres deudas que
se miden en segundos y en píxeles, no en opiniones.

### Lo que está muy bien (verificado hoy)

| Hecho medido | Número |
| --- | --- |
| Peticiones a internet al cargar y escribir (con red disponible) | **0** |
| Superficie de la app: JS total / comprimido | 1,54 MB / **450 KB gzip** |
| Primer pintado en local | **52 ms** |
| Comprobaciones automáticas que corren hoy | **1.747 en 84 suites** |
| Ausencia de `any` / `@ts-ignore` en `components`, `lib`, `app` | **0** |
| Atributos `aria-*` ya puestos a mano | **225** |

Eso no lo tiene casi nadie en un proyecto de este tamaño hecho sin dependencias de UI.

### Lo que frena a Nook (medido, no intuido)

1. **La base de datos no escala.** Con 2.000 filas metidas en una vista: **97.187 nodos
   en el DOM**, **3,68 s** para abrir la página y **615 ms** para reordenar por una
   columna. No hay virtualización ni paginación (`components/Database.tsx`, 5.602
   líneas, renderiza `filas.map(...)` completo). Justo el terreno donde Notion recibe
   sus peores críticas: acá hay una oportunidad, pero hoy Nook pierde la carrera.
2. **Móvil no es usable de verdad.** 390 px: **207 de 209** objetivos táctiles miden
   menos de 44×44 px, la barra superior mete **14 botones** en una fila y las
   instrucciones dependen del *hover* («al pasar el mouse»). Solo 16 prefijos
   responsive en todo el código.
3. **Accesibilidad: 58 nodos con falla** (axe-core, escritorio): 37 `role="textbox"`
   del editor sin nombre accesible, 3 casillas de verificación sin nombre (**crítico**),
   16 textos con contraste insuficiente (ratio **1,95** y **2,19** en `⌘K` y en los
   títulos de sección), y la página no tiene `h1`.
4. **Persistencia con techo de 5 MB.** Todo el workspace vive en `localStorage`
   (`nook-workspace-v2`). Medido: guardar 2 MB cuesta 13 ms de hilo principal en cada
   escritura agrupada. Arriba de eso, el usuario depende del respaldo JSON.
5. **No hay red de seguridad de producto:** cero tests unitarios, cero ESLint
   (`npm run lint` hoy abre un asistente interactivo y no lintea nada), cero
   `error.tsx`/ErrorBoundary (un error de render = pantalla blanca) y cero service
   worker (el `manifest.webmanifest` promete una PWA que no se instala ni funciona
   offline en el navegador).

### Las tres apuestas (si tuviera que elegir tres)

1. **Escala de datos** (virtualizar + medir 10.000 filas y publicar el número).
2. **Móvil y offline reales** (PWA instalable con service worker, objetivos táctiles,
   y el argumento que Notion no puede hacer: *todo* disponible sin conexión).
3. **IA opcional con clave propia, apagada por defecto** — el 31% de las reseñas
   negativas de Notion en App Store mencionan IA no deseada; ahí hay un mensaje.

---

## 2. Diagnóstico técnico y de producto (Fase 1)

### 2.1 Qué es Nook hoy, en números

| | |
| --- | --- |
| Stack | Next.js 15.5.29 (App Router, export estático) · React 19.3.1 · TypeScript · Tailwind · Zustand |
| Dependencias de producción | **4** (`next`, `react`, `react-dom`, `zustand`) |
| Código | 90 archivos `.ts/.tsx` en `components`, `lib`, `app` · ~38.500 líneas + 93 scripts (~24.500 líneas) |
| Archivos más grandes | `Database.tsx` 5.602 · `store.ts` 3.469 · `schema.ts` 1.735 · `Editor.tsx` 2.272 · `Sidebar.tsx` 1.330 |
| Persistencia | `localStorage` (workspace en JSON) + `IndexedDB` (bytes de adjuntos) |
| Distribución | web estática · portable `.exe` · instalador NSIS · CI con 84 suites en Playwright |
| Usuarios posibles hoy | **uno** (no hay cuentas, ni servidor, ni sesión) |

Fortalezas estructurales que conviene no romper:

- **Determinismo total.** No hay red en el camino crítico: la app arranca, edita y
  guarda sin pedir un byte (verificado: 0 peticiones externas). Es la base de la
  promesa de privacidad y del `.exe` que funciona sin cuenta.
- **Motores propios y probados**: fórmulas (`lib/formulas.ts`), matemáticas
  (`lib/math.ts`, sin KaTeX), Markdown (`lib/markdown.ts`), resaltado
  (`lib/highlight.ts`), saneado (`lib/sanitize.ts`). Cero dependencias de terceros y
  suites dedicadas a cada uno.
- **Un store único y serializable** (`lib/store.ts`): el workspace entero es JSON, lo
  que hace que respaldo, importación y una futura migración a SQLite sean un problema
  de traducción, no de arqueología.
- **Escrituras agrupadas con reintento y aviso** (`deferredStorage`, `lib/store.ts:595`):
  si la cuota falla, el valor vuelve a la cola y la interfaz avisa. Se pensó el riesgo
  de pérdida de datos, cosa que casi nadie hace.

### 2.2 Debilidades, con la medición y el archivo

| # | Debilidad | Evidencia medida | Dónde |
| --- | --- | --- | --- |
| 1 | Sin virtualización ni paginación en bases | 2.000 filas → 97.187 nodos, 3,68 s de apertura, 615 ms por orden | `components/Database.tsx`, `lib/table.ts` |
| 2 | `localStorage` como almacén principal | 5 MB de techo por origen; 2 MB = 13 ms por escritura | `lib/store.ts:3370` |
| 3 | Sin service worker | PWA no instalable / sin offline en el navegador; `public/manifest.webmanifest` sin respaldo funcional | `public/`, `app/layout.tsx` |
| 4 | Móvil no adaptado | 207/209 objetivos < 44 px; 14 botones arriba; 16 prefijos responsive | `TopBar.tsx`, `AppShell.tsx`, `Sidebar.tsx` |
| 5 | Accesibilidad | 58 nodos con falla axe; contrastes 1,95 y 2,19; sin `h1` | `components/Editor.tsx`, `components/ui.tsx`, `tailwind.config.ts` |
| 6 | Sin linting | `npm run lint` → asistente interactivo de Next 15.5; no existe configuración ESLint | `package.json` |
| 7 | Sin tests unitarios | 0 archivos de `vitest`/`jest`; toda la confianza está en 84 suites E2E (17,5 min) | — |
| 8 | Sin frontera de error | no hay `app/error.tsx` ni `componentDidCatch` en ningún componente | `app/` |
| 9 | Permisos que no protegen | el propio README admite que el control de acceso es del cliente | `components/Settings.tsx`, `lib/store.ts` |
| 10 | Metadatos que prometen de más | `<title>`: «un cerebro compartido para tu equipo y tus agentes» (no hay equipo ni agentes) | `app/layout.tsx` |
| 11 | Capa de planes simulada | `PlanTier = free \| pro \| business \| enterprise` sin cobro: agrega ruido y promete algo que no existe | `lib/plan.ts` |
| 12 | Un archivo de 5.602 líneas | cualquier cambio en bases toca un módulo que ya no cabe en la cabeza | `components/Database.tsx` |

### 2.3 Estado de verificación *hoy* (y una fragilidad real)

Corrí las suites contra el build recién compilado:

```
83/84 suites en verde en 17.5 min  ·  1.747 comprobaciones
(2 salteadas: verificar-desktop.mjs, verificar-lockfile.mjs)
Falló: verificar-mis-tareas.mjs → «lo atrasado va primero»
```

**Causa, comprobada:** no es un bug de la app. El workspace de ejemplo trae una tarea
con vencimiento **10/12/2026**; el reloj de este entorno marca **22/12/2026**, así que
esa tarea aparece «Vencida hace 12 días» y se ordena antes que la que crea la suite. La
comprobación asume que la primera tarea de la lista es la suya.

**Lo que esto sí revela** (y va a la hoja de ruta):

- Las suites **dependen del reloj**: cuando el seed cumpla fechas, van a ponerse rojas
  solas. Se arregla congelando el reloj en Playwright (`page.clock`) o usando fechas
  relativas a hoy en `lib/seed.ts`.
- Los **conteos del README están corridos**: dice «1735 comprobaciones en 85 suites»;
  hoy hay 86 archivos, 84 se ejecutan y suman 1.747. Eso debería generarse solo desde
  la corrida, no escribirse a mano.

---

## 3. Mercado, competencia y lo que dice la gente (Fase 2)

### 3.1 Notion en 2026: qué cuesta y qué limita

| Plan | Precio (anual / mensual) | IA |
| --- | --- | --- |
| Free | 0 | solo prueba; además **1.000 bloques** si entra una segunda persona |
| Plus | 10 / 12 USD por miembro | solo prueba |
| Business | 20 / 24 USD por miembro | IA incluida con cupo: 1.500 créditos *Standard* + 500 *Select* por miembro al mes |
| Enterprise | a medida | IA con retención cero |

Los créditos extra cuestan **10 USD por 1.000** (mensual) o **13 USD por 1.000**
(anual), no se acumulan y sólo existen en Business/Enterprise
([breeze.pm](https://www.breeze.pm/articles/notion-ai-pricing),
[notis.ai](https://www.notis.ai/blog/notion-ai-pricing-2026-what-you-actually-pay-per-seat/),
[nuclino](https://www.nuclino.com/articles/notion-pricing-changes-2026)).
Un equipo de 5 en Business: **1.200 USD/año antes de que un agente haga nada**.

### 3.2 Los dolores, con la cita y la fuente

**a) Lentitud y bases grandes** — es el dolor número uno y es viejo:

> «Las páginas tardan 3-5 segundos en cargar… se vuelve más lento cuanto más datos
> agrego… en el iPad es casi inutilizable»
> — [r/Notion, ene 2026](https://www.reddit.com/r/Notion/comments/1qd4ooe/does_anyone_else_find_notion_painfully_slow_or_is/)

> «No puedo creer que mis bases hayan llegado al techo técnico de Notion… lo que antes
> era rápido y respondón ahora tarda +30 segundos en cargar TODO»
> — [r/Notion](https://www.reddit.com/r/Notion/comments/129ylet/ok_but_seriously_notion_is_incredibly_slow_for/)

El propio equipo de Notion lo admitió por escrito en 2021 («Lately, the #1 piece of
feedback we've heard from users has been unambiguous: Notion feels slow») y sigue
publicando mejoras de caché años después
([sumibako](https://sumibako.com/blog/why-is-notion-so-slow)). Los reseñadores
profesionales coinciden: *lag* con bases grandes y filtros lentos pasadas las ~10.000
filas ([G2/Capterra citados acá](https://aisummary.link/review/notion-ai-pricing-review-2026)).

**b) El offline es un parche, no un modo** — desde Notion 2.53 (ago 2025) se puede
marcar «Disponible sin conexión», pero: **sólo las primeras 50 filas** de la primera
vista de una base, cada subpágina se marca a mano, no funciona en el navegador, no
viaja entre dispositivos y no incluye embeds, formularios ni botones
([2sync](https://2sync.com/blog/how-to-use-notion-offline)).

> «Que no funcione con bases de más de 50 filas es un mata-ganas para mí»
> — [r/Notion](https://www.reddit.com/r/Notion/comments/1mo885b/notion_finally_has_real_offline_mode/)

> «No es confiable para nada. Tuve un viaje de 24 horas y no pude usar Notion, aunque
> había descargado las páginas que pensaba usar»
> — [r/Notion, abr 2026](https://www.reddit.com/r/Notion/comments/1sclamj/notion_has_offline_now_but_does_it_actually_work/)

**c) Móvil: la brecha que la tienda de apps muestra** — 4,62 en Google Play con
392.127 valoraciones y 4,6 en App Store con 435 mil, pero el análisis de reseñas
recientes es duro: en 249 reseñas negativas, **59** hablan de funciones rotas o
contenido perdido y **40** de lentitud o de funciones que faltan en Android
([review2idea](https://review2idea.com/en/case-studies/notion-app-review-analysis)).

> «La app de iPad es basura absoluta. Las bases tardan una eternidad en cargar. En el
> teléfono me refresca todo el tiempo y tengo que volver a bajar hasta donde estaba»
> — [r/Notion](https://www.reddit.com/r/Notion/comments/1oofqjp/is_notion_still_the_best_allinone_productivity/)

**d) La IA impuesta y la factura** — un análisis de ~24.500 reseñas de tiendas y ~68.000
posts de Reddit (mayo 2025 – octubre 2026) encontró que **el 31% de las reseñas de 1 y
2 estrellas de Notion en App Store mencionan la IA**, y en Google Play es la queja
principal; ~5% de los posts de r/Notion hablan de irse, y el destino más nombrado es
Obsidian (80 menciones) ([harbor.my](https://harbor.my/blog/notes-app-complaints/)).
En Trustpilot, Notion promedia **2,2 sobre 436 reseñas**, casi todo por renovaciones
anuales inesperadas y soporte lento
([aisummary](https://aisummary.link/review/notion-ai-pricing-review-2026)).

**e) Búsqueda, respaldo y salida** — dos pedidos que se repiten:

> «Lo que más me molesta es la búsqueda… por eso me pasé a Obsidian»
> — [r/Notion](https://www.reddit.com/r/Notion/comments/1oofqjp/is_notion_still_the_best_allinone_productivity/)

> «La API permite exportar pero no restaurar de verdad; con bases grandes ni eso»
> — [r/Notion](https://www.reddit.com/r/Notion/comments/1mx6rch/if_you_could_fix_just_one_pain_point_in_notion/)

### 3.3 Lo que la gente ama (y por eso se queda)

- La **flexibilidad del bloque**: cualquier cosa puede ser cualquier cosa.
- Las **bases de datos con varias vistas** sobre el mismo dato.
- El **⌘K** y la velocidad percibida cuando el workspace es chico.
- Todo-en-uno: notas + tareas + wiki + calendario en un lugar.
- En las alternativas: de Obsidian aman que los archivos **sean tuyos** (Markdown en
  disco); de Anytype, que sea **local-first y cifrado**; de AppFlowy, poder
  **autoalojarlo**.

### 3.4 Lo que piden y nadie resuelve bien (los huecos)

De los hilos de «¿qué le falta a Notion?»
([2024](https://www.reddit.com/r/Notion/comments/1fqznif/do_you_feel_like_notion_is_missing_features/),
[2025](https://www.reddit.com/r/Notion/comments/1mx6rch/if_you_could_fix_just_one_pain_point_in_notion/)):

| Pedido | Estado en el mercado |
| --- | --- |
| **Offline completo** (todo, no 50 filas) | Anytype y Obsidian sí; Notion no |
| **Permisos por vista / fila / columna** | nadie lo hace bien; Notion no |
| **Tareas recurrentes nativas** | Notion sólo con plantillas y fórmulas |
| **Exportar a PDF con la misma fidelidad que la pantalla** | mal en todos |
| **Búsqueda con ranking y por contenido** | Obsidian sí (local), Notion flojo |
| **Backup + restore real** | el hueco más grande: sólo exportan, casi nadie restaura |
| **IA que se pueda apagar / poner mi propia clave** | Notion no la apaga del todo |
| **Gantt con dependencias y camino crítico** | Notion lo tiene a medias |

### 3.5 Competencia (precios verificados contra la página de cada proveedor)

| App | Modelo | Precio 2026 | Offline / self-host | Dónde gana | Dónde pierde |
| --- | --- | --- | --- | --- | --- |
| **Notion** | nube | Plus 10, Business 20 (por miembro/mes anual) | offline parcial; no self-host | ecosistema, plantillas, equipo | lentitud, IA obligatoria, factura |
| **Obsidian** | archivos locales | gratis + Sync 4 USD | total: Markdown en disco | privacidad, velocidad, Bases (2025) | no es workspace de equipo; sin IA propia |
| **Anytype** | local-first cifrado | gratis 100 MB; Plus 4, Pro 8, Ultra 16 | total, E2E, red propia | offline real y privacidad | almacenamiento escaso, ecosistema joven |
| **AppFlowy** | open source (AGPL) | gratis 2 miembros; Pro 12-16 | **self-host y air-gapped** | control del dato, IA con modelos propios | menos pulido, bugs |
| **Capacities** | objetos tipados | gratis 5 GB; Pro 9,99 | local-first | pensamiento por objetos y backlinks | sin planes de equipo |
| **Logseq** | Markdown local | gratis | total | outliner diario | ritmo de desarrollo frenado |
| **Coda → Superhuman Docs** | doc-as-app | Pro 12, Business 33 (por *Doc Maker*) | nube | tablas más "base de datos" que Notion | cambio de marca y de rumbo |

Fuentes: [dupple](https://dupple.com/learn/notion-alternatives),
[smartworkflowlab](https://smartworkflowlab.com/blog/notion-alternatives/),
[greta.sh](https://www.greta.sh/blog/best-notion-alternatives),
[foundermodeon](https://foundermodeon.com/alternatives-to-notion/),
[merlin](https://www.merlin.computer/compare/notion-ai).

**Lectura para Nook:** el mercado se partió en dos. Nube con equipo (Notion, Coda) y
local-first con privacidad (Obsidian, Anytype, AppFlowy, Capacities). Nook nació del
lado correcto —local, sin cuenta, sin red— pero hoy se queda a mitad de camino porque
**no es tan bueno como los locales en movilidad** y **no tiene nada del equipo** que
ofrecen los de nube.

### 3.6 Tendencias 2026 que importan acá

1. **Local-first dejó de ser una religión y es arquitectura.** El stack que se está
   consolidando es SQLite compilado a WASM con OPFS en el cliente, y un motor de sync
   (PowerSync, ElectricSQL, Zero) contra Postgres
   ([Smashing Magazine, may 2026](https://www.smashingmagazine.com/2026/05/architecture-local-first-web-development/),
   [Verity](https://verity.salient.community/research/local-first-software-in-2026.html)).
   Para texto colaborativo, Yjs es el estándar de facto; Loro (Rust/WASM) aparece como
   alternativa más rápida
   ([ttlab](https://ttlab.hopto.org/blog/culture/2026-05-16-pwa-offline-first-sync-2026-workbox-replicache-rxdb-yjs-automerge-livestore-electric-zero-ground-deep-dive?lang=en)).
2. **«Fatiga de nube»**: la gente migra de nube a local, no al revés (Obsidian es el
   destino más nombrado en las salidas de Notion y de Evernote).
3. **IA opt-in o nada.** El rechazo a la IA forzada ya es un segmento con opinión
   (31% de las reseñas negativas), y las alternativas lo capitalizan ofreciendo
   modelos propios o air-gapped.
4. **El precio por asiento se está agotando**: los mismos proveedores empujan créditos
   y cupos porque el asiento ya no alcanza.

---

## 4. Matriz de paridad vs. Notion (Fase 3)

Porcentajes estimados a partir del inventario real de funciones (README §«Qué hace» y
el código), no de una lista de deseos. **Nook** = lo que hay hoy; **Notion** = el estado
2026.

| Área | Nook | Notion | Comentario |
| --- | --- | --- | --- |
| Editor de bloques y texto | **78%** | 100% | 13 tipos de bloque, formato inline, tablas, código, fórmulas, LaTeX, PDF, audio. Faltan columnas, bloques sincronizados y embeds. |
| Bases de datos | **75%** | 100% | 18 tipos de propiedad, 7 vistas, filtros Y/O, orden múltiple, agrupado, plantillas, fórmulas, rollups, «depende de» con camino crítico. Falta cuerpo de fila como página. |
| Organización y navegación | **80%** | 100% | Páginas anidadas, favoritos, papelera, ⌘K, grafo, índice. Búsqueda sin ranking (`includes`). |
| **Colaboración en tiempo real** | **5%** | 100% | Nada. Sin cuentas, sin servidor, sin cursores, sin comentarios compartidos. |
| **Permisos reales** | **10%** | 100% | Hay UI de equipos y accesos, pero se resuelve en el cliente y el propio README avisa que no protege el archivo. |
| **Offline** | **100%** | 40% | Nook: todo el workspace, siempre, por diseño (0 peticiones de red). Notion: sólo páginas marcadas y 50 filas. |
| **Móvil** | **30%** | 85% | Nook: responsive parcial, objetivos chicos, dependencias de hover, sin app. Notion: apps nativas con defectos. |
| Escala de datos | **35%** | 60% | 2.000 filas = 3,68 s y 97 mil nodos. Notion sufre a partir de 2-10 mil filas, pero aguanta más. |
| Búsqueda | **45%** | 80% | Nook: `includes` sobre títulos y bloques. Notion: flojo, pero con filtros e índices. |
| IA y agentes | **0%** | 100% | Decisión deliberada. Es un diferencial si se ofrece **opt-in**, no una carencia. |
| Integraciones / API | **5%** | 100% | Nook: importa/exporta (MD, HTML, CSV, DOCX, PDF). No hay API ni webhooks. |
| Publicar / compartir | **50%** | 90% | Nook publica HTML autónomo; Notion tiene web público, permisos y dominios. |
| Rendimiento de arranque | **90%** | 70% | 1,54 MB de JS, FCP 52 ms en local. Notion arrastra una app Electron pesada. |
| Accesibilidad | **55%** | 70% | 58 nodos con falla; 37 campos del editor sin nombre. |
| Privacidad | **95%** | 60% | Nook no habla con nadie. Notion: 30 días de retención en IA fuera de Enterprise. |
| Portabilidad / salida | **85%** | 65% | Respaldo JSON completo, importación validada, exportación a Markdown/HTML/CSV. |
| Archivos y PDF | **85%** | 75% | Visor de PDF adentro, adjuntos en IndexedDB. Notion: embeds justos y sin anotar. |

**Paridad funcional ponderada (peso por uso real): ~58%.**
**Paridad «producto completo para un equipo»: ~35%** — el faltante es colaboración,
móvil y escala, los tres por decisión arquitectónica, no por descuido.

### Brechas críticas (lo que sí o sí falta para competir)

1. **Multi-dispositivo**: hoy el workspace vive en un navegador de una máquina. Sin sync,
   el usuario que prueba Nook y después abre el teléfono, se va.
2. **Escala**: 2.000 filas ya duelen; Notion aguanta más. Es la queja #1 del mercado y
   Nook está peor parado en la comparación directa.
3. **Permisos que protejan** (o dejar de llamarlos permisos).
4. **Móvil**: no es una app; es una web de escritorio angosta.
5. **Búsqueda con ranking** y resultados por contenido.

### Oportunidades de diferenciación (donde Nook puede ganar en vez de copiar)

| Oportunidad | Por qué es una ventaja real | Cómo se demuestra |
| --- | --- | --- |
| **Offline completo, sin asteriscos** | Notion limita a 50 filas y excluye formularios, botones y embeds. Nook ya tiene todo adentro. | Suite que corta la red (`context.setOffline(true)`) y edita una base de 5.000 filas. |
| **Privacidad verificable** | 0 peticiones de red medibles con el panel de red; ningún competidor lo publica como garantía comprobable. | Suite que falla si aparece cualquier request externa. |
| **Rendimiento medido y publicado** | «10.000 filas, 60 fps de scroll» es un titular que Notion no puede dar hoy. | Benchmark reproducible en CI (`bench-bd.mjs`) con tabla de resultados en el README. |
| **IA opcional con tu clave, apagada por defecto** | El 31% de las reseñas negativas de Notion mencionan la IA; las alternativas locales la ofrecen sin imponerla. | Un interruptor en Configuración + proveedor configurable. Nada corre si está apagado. |
| **Salida sin lock-in** | Exportan a medias; restaurar es el hueco grande. Nook ya tiene respaldo JSON + importación validada. | «Restaurar respaldo» con suite que exporta, borra todo e importa. |

---

## 5. Hoja de ruta priorizada (Fase 4)

RICE con escala propia: **R** = usuarios afectados (1-10), **I** = impacto (0,25-3),
**C** = confianza (0,5-1), **E** = esfuerzo en semanas de una persona. Puntaje =
R × I × C / E.

### 5.1 Quick wins (≤ 1 semana cada uno, riesgo bajo, verificación clara)

| # | Acción | Por qué (evidencia) | Archivos | Verificación que la cierra | RICE |
| --- | --- | --- | --- | --- | --- |
| Q1 | **Virtualizar/paginar filas de la base** (ventana de ~100 + «cargar más» + scroll infinito) | 2.000 filas = 97.187 nodos, 3,68 s, 615 ms por orden | `components/Database.tsx`, `lib/table.ts` | Suite `verificar-bd-grande.mjs`: 5.000 filas, ≤ 800 nodos, apertura < 500 ms, orden < 100 ms | 9 × 3 × 0,9 / 2 = **12,2** |
| Q2 | **Nombre accesible en el editor y las casillas** | 37 `role="textbox"` + 3 `button-name` críticos | `components/Editor.tsx`, `components/ui.tsx` | axe-core con 0 violaciones `aria-input-field-name` y `button-name` en CI | 8 × 2 × 1 / 0,5 = **32** |
| Q3 | **Contraste**: subir `text-fg/35` y `/60` a ≥ 4,5:1 | 16 nodos con ratio 1,95 y 2,19 | `tailwind.config.ts`, `app/globals.css` | axe `color-contrast` = 0 en claro y oscuro | 8 × 1,5 × 1 / 0,5 = **24** |
| Q4 | **Service worker + versión de caché** | Manifest sin respaldo: la PWA no se instala ni funciona offline en la web | `public/sw.js` (nuevo), `app/layout.tsx` | Suite: `setOffline(true)` y la app sigue operable tras recargar | 9 × 3 × 0,8 / 1 = **21,6** |
| Q5 | **`error.tsx` + ErrorBoundary con «exportar respaldo»** | No hay frontera de error: un throw deja pantalla blanca y el dato a un clic de distancia | `app/error.tsx` (nuevo), `components/AppShell.tsx` | Suite que fuerza un error de render y comprueba el botón de respaldo | 6 × 2 × 1 / 0,5 = **24** |
| Q6 | **Barra superior móvil**: agrupar en «Más» y objetivos ≥ 44 px | 14 botones en 390 px; 207/209 objetivos chicos | `components/TopBar.tsx`, `components/AppShell.tsx` | Suite a 390×844: 0 objetivos < 44 px en la barra | 8 × 2 × 0,9 / 1 = **14,4** |
| Q7 | **ESLint plano + paso en CI** | `npm run lint` hoy no lintea nada | `eslint.config.mjs` (nuevo), `package.json`, `.github/workflows/ci.yml` | CI falla si hay errores; 0 errores hoy | 10 × 1 × 1 / 0,5 = **20** |
| Q8 | **Congelar el reloj en las suites** (`page.clock`) o fechas relativas en el seed | La suite roja de hoy es un artefacto de fecha; en diciembre se rompe sola | `scripts/verificar-mis-tareas.mjs`, `lib/seed.ts` | 84/84 en verde con cualquier reloj | 10 × 1,5 × 1 / 0,5 = **30** |
| Q9 | **Conteos del README generados por la corrida** | README dice 1735/85; hoy corre 1747/84 | `scripts/correr-suites.mjs`, `README.md` | El número se escribe solo al correr | 5 × 1 × 1 / 0,5 = **10** |
| Q10 | **Título y metadatos honestos** | «cerebro compartido para tu equipo y tus agentes» cuando no hay equipo ni agentes | `app/layout.tsx` | Revisión + suite de metadatos | 10 × 1 × 1 / 0,25 = **40** |

**Los tres primeros que yo haría, en este orden:** Q1 (es el foso donde se pierde la
comparación con Notion), Q8 + Q9 (para que el verde signifique algo) y Q2 + Q3 (barato y
visible).

### 5.2 Proyectos estratégicos (2-8 semanas)

| # | Proyecto | Por qué | Alcance técnico | Cómo se mide el éxito | RICE |
| --- | --- | --- | --- | --- | --- |
| E1 | **Persistencia escalable**: mover el workspace a **SQLite WASM + OPFS** (o IndexedDB indexado) con búsqueda FTS5 | Techo de 5 MB y búsqueda por `includes` | `lib/store.ts` (adaptador), migración del JSON actual, `lib/search.ts` | Workspace de 50 MB, búsqueda < 100 ms, migración sin pérdida con suite de ida y vuelta | 10 × 3 × 0,7 / 5 = **4,2** |
| E2 | **Sync local-first multi-dispositivo** (PowerSync/ElectricSQL o Supabase; Yjs para texto) | Sin sync no hay producto para una persona con dos aparatos | `lib/store.ts`, capa nueva de sync, migraciones, resolución de conflictos | Dos instancias convergen; suite de conflicto (edición simultánea de campos distintos) | 9 × 3 × 0,6 / 8 = **2,0** |
| E3 | **PWA móvil de verdad** (instalable, gestos, edición táctil, offline) antes de ir a Capacitor | El móvil es el 30% de paridad con Notion y hoy es el punto más flojo | `components/*` (media queries), `public/sw.js`, manifest actualizado | Suite a 390 px sin objetivos chicos y con edición de bloques por toque | 8 × 3 × 0,7 / 4 = **4,2** |
| E4 | **Publicar páginas** (link estático con permisos de lectura) | Crecimiento: cada página publicada es una puerta de entrada | `lib/exportar` + generador estático por página | Publicar, abrir en incógnito, y que el contenido coincida con la app | 6 × 2 × 0,8 / 3 = **3,2** |
| E5 | **IA opt-in con clave propia** (resumen, extracción, redacción sobre la página abierta) | Diferenciador contra la IA impuesta de Notion | Configuración + proveedor + límites de contexto | Apagada por defecto; con clave, una acción funciona y sin red avisa claro | 6 × 2 × 0,7 / 3 = **2,8** |
| E6 | **Benchmark público de rendimiento** | Convierte una ventaja real en un argumento de venta | `scripts/bench-bd.mjs`, tabla en README | 10.000 filas medidas y publicadas por release | 7 × 2 × 1 / 1 = **14** |

### 5.3 Pulido y mantenimiento (necesario para parecer profesional)

| # | Acción | Motivo |
| --- | --- | --- |
| M1 | **Tests unitarios de los motores** (`formulas`, `math`, `markdown`, `filters`, `table`) con vitest | Hoy toda la confianza son suites E2E de 17 min; un cambio en `lib/` sólo se detecta por comportamiento |
| M2 | **Partir `Database.tsx`** (5.602 líneas) en `Tabla`, `Board`, `Galeria`, `Cronologia`, `Calendario`, `Feed` | Cada cambio toca un archivo inmanejable; el riesgo crece con cada ola |
| M3 | **axe-core en CI** con umbral | Fija la accesibilidad como invariante, no como campaña |
| M4 | **`i18n`**: hoy todo está en castellano y `lang="es"` fijo | Abrir el producto fuera de Argentina es una decisión; si no se toma, dejarla escrita |
| M5 | **i18n de fechas y números**: revisar `Intl` en todas las vistas | Consistencia con la decisión anterior |
| M6 | **Decidir el destino de `lib/plan.ts`** (planes simulados) | Prometer planes que no se cobran es deuda de mensaje; o se declara «demo» o se borra |
| M7 | **Renombrar los «permisos»** a «vista filtrada por miembro» o similar | El README ya admite que no protege; el nombre debería acompañar |
| M8 | **Documentar el límite de 5 MB** en la interfaz (barra de uso del almacenamiento) | Evita el caso «dejó de guardar y no sabía por qué» |
| M9 | **Suite de red cero** (falla si hay cualquier request externa) | Convierte la promesa de privacidad en algo verificado |

### 5.4 Qué **no** haría (anti feature-creep)

- **IA generativa “porque sí”**, integrada en el camino crítico. Si va, opt-in y con
  clave del usuario.
- **Backend propio** antes de haber agotado local-first (SQLite + sync). Un backend
  propio es un equipo de guardia, no una función.
- **Apps nativas iOS/Android** antes de que la PWA sea buena. Capacitor es el paso 2,
  no el paso 1.
- **Mercado/plantillas/embeds**: cada integración externa rompe la promesa de cero red.
- **Cobrar planes** mientras no haya sync: el plan simulado (`lib/plan.ts`) hoy sólo
  agrega conceptos que el usuario no puede comprar.

---

## 6. Cómo se midió (para que se pueda repetir)

```bash
# 1. compilar y servir lo mismo que va al .exe
npm ci && npm run build:static
cd out && python3 -m http.server 4321

# 2. suites de comportamiento (hoy: 83/84 en 17,5 min)
node scripts/correr-suites.mjs http://127.0.0.1:4321 --sin-lockfile

# 3. métricas de carga, DOM y localStorage (Playwright)
#    escritorio 1440×900, móvil 390×844: FCP, nodos, transferencia, objetivos táctiles

# 4. base de datos grande: se infló «Roadmap de producto» a 2.000 filas en el
#    localStorage del perfil de prueba → 97.187 nodos · 3,68 s · orden 615 ms

# 5. accesibilidad con axe-core 4.x inyectado en la página (escritorio y móvil)

# 6. red: se escucharon TODAS las peticiones durante carga + escritura + ⌘K → 0 externas
```

Capturas de esta auditoría: `/home/user/auditoria-2026/` (`movil-inicio.png`,
`mis-tareas.png`, `db-2000.png`).

**Límites de esta auditoría:** todo se midió en Linux, con Chromium headless, contra el
build estático en localhost (sin latencia de red real ni GPU), sobre el workspace de
ejemplo y sobre datos inflados a mano. El `.exe` se probó aparte (instala, registra y
desinstala bajo wine; la ventana de Electron no se pudo verificar). No se probó en
Windows real ni en dispositivos móviles físicos. Los porcentajes de la matriz de paridad
son estimaciones razonadas, no mediciones.

---

## 7. Estado de implementación

Actualizado el mismo día: lo que ya entró, con su número medido.

| Ítem | Estado | Resultado |
| --- | --- | --- |
| Q1 virtualizar filas | ✅ 0.68.0 | 2.000 filas: 97.187 → **5.410** nodos, 3,68 s → **428 ms**, orden 615 → **103 ms** |
| Q2 nombres accesibles | ✅ 0.67.0 | 37 campos + casillas con nombre; axe en 0 |
| Q3 contraste | ✅ 0.67.0 | token `text-fg-tenue` 4,7:1; paleta y acento corregidos; axe 0 |
| Q5 frontera de error | ✅ 0.67.0 | pantalla de rescate con respaldo; 10 comprobaciones |
| Q7 ESLint + CI | ✅ 0.67.0 | 0 errores; 33 imports muertos y un `case` sin `break` corregidos |
| Q8 suites sin reloj | ✅ 0.67.0 | «Mis tareas» ya no depende del calendario |
| Q9 conteos automáticos | ✅ 0.67.0 | `test-results/ultima-corrida.json`; README: 1.763 / 87 |
| Q10 metadatos honestos | ✅ 0.68.0 | título/description ya dicen local y sin agentes; se actualizó el manifiesto, keywords y Open Graph |
| Q4 service worker | 🟡 0.69.0 | registro y shell cacheado; navegación offline no pasó Playwright, no se anuncia como lista |
| Q6 y E3 móvil | ⏳ | 178 de 212 controles a 390 px miden < 24×24 px |
| E1 SQLite + OPFS | ⏳ | hoy el techo sigue siendo 5 MB de `localStorage` |
| E2 sync multi-dispositivo | ⏳ | — |
| E4 publicar páginas | ⏳ | hoy hay HTML autónomo, no link vivo |
| E5 IA opt-in | ⏳ | — |
| E6 benchmark público | 🟡 | el benchmark corre en CI (`verificar-bd-grande.mjs`) pero todavía no hay tabla publicada de 10.000 filas |
| M1 tests unitarios de `lib/` | ⏳ | — |
| M2 partir `Database.tsx` | ⏳ | sigue en 5.600 líneas (ahora con la ventana adentro) |
| M3 axe-core en CI | ✅ 0.69.0 | paso explícito en `.github/workflows/ci.yml`, además del runner auto-descubierto |

## 7bis. Próximo paso

No toqué el código de la app: esta auditoría es sólo lectura más este documento.
¿Qué aprobamos para empezar, en una ola chica y verificable?

1. **Ola A — «que el verde signifique algo»**: Q7, Q8, Q9, Q5 (lint, reloj congelado,
   contadores automáticos, frontera de error).
2. **Ola B — «accesibilidad y contraste»**: Q2, Q3, Q10 (axe en CI como cierre).
3. **Ola C — «bases grandes»**: Q1 + E6 (virtualizar y publicar el benchmark de 10.000
   filas).
4. **Ola D — «móvil usable»**: Q6 + E3 (primera mitad de la PWA móvil).

Mi recomendación: **A y C**, en ese orden. A es barata y hace confiable todo lo que
venga después; C ataca el único terreno donde hoy perdemos contra Notion justo cuando
Notion está más débil.
