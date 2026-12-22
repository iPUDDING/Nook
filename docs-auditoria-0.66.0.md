# Auditoría de la versión 0.66.0

**Fecha:** 26 de noviembre de 2026 · **Qué se audita:** Nook 0.66.0 compilado como
sitio estático (`out/`), servido por HTTP — exactamente lo que va dentro del paquete
`Nook-0.66.0-web.zip` y del portable de Windows.

## Veredicto corto

**84 suites ejecutadas, 1.679 comprobaciones, 0 fallas.** `tsc` limpio, `next build`
OK, 535 tarballs del lockfile verificados. Esta versión suma **leer PDFs adentro de
la app** (ola 50) y corrige los dos defectos que encontró esa ola.

Lo que **no** se pudo verificar en este entorno está en «Límites», con el motivo.

## Qué cambió desde la 0.65.0

| | |
| --- | --- |
| Nuevo | Bloque y página de **PDF** con visor, páginas, «abrir en grande» y descarga; comando `/pdf`; importación por botón y por arrastre; `plugins: true` en Electron |
| Corregido | La barra flotante de los bloques multimedia **se comía los clics** de lo que había debajo (el botón de página siguiente del PDF era inalcanzable) |
| Corregido | «Abrir en una pestaña» no podía funcionar: Chromium bloquea navegar a un `blob:` y Electron cancela la navegación → ahora abre el visor grande |
| Suites | +1 (`verificar-pdf`, 33 comprobaciones) y una comprobación nueva en la de DOCX |

## Defectos encontrados en esta ola

1. **Un `iframe` de PDF que no se puede dibujar no dispara ningún error.** Queda
   blanco y parecería que la app se rompió. Ahora se consulta
   `navigator.pdfViewerEnabled` y, si el navegador no tiene visor, se avisa dentro
   del bloque con los botones de descargar y abrir en grande a mano. Salió de mirar
   la captura, no de la suite: la suite daba verde porque el `iframe` estaba ahí.
2. **La barra de controles del bloque multimedia interceptaba el puntero estando
   invisible** (`opacity-0` sin `pointer-events-none`). Lo encontró la suite al
   intentar pulsar «página siguiente».
3. **El botón de abrir en pestaña era una promesa imposible** (blob + `target=_blank`).
   Lo destapó la suite al esperar la pestaña nueva que nunca se abría.

## Resultado global

| Qué | Resultado |
| --- | --- |
| Suites de comportamiento | **84** ejecutadas (la del escritorio no aplica acá) |
| Comprobaciones | **1.679**, todas en verde |
| Fallas | **0** |
| `tsc --noEmit` | limpio, sin `any` |
| `next build` (estático) | OK |
| Lockfiles | 535 tarballs verificados contra el registro |
| Errores de consola | 0 en todas las suites (cada una los vigila) |

## Cómo se prueba el PDF, y qué no

Un PDF de verdad —tres páginas, armado byte por byte en la propia prueba— entra por
el botón, por el comando `/pdf` y arrastrado sobre la barra lateral. Se comprueba:

- que los bytes lleguen **enteros** a IndexedDB (cabecera `%PDF-1.4`, `/Count 3`,
  `%%EOF` y el tamaño exacto);
- que el visor esté dibujado y apunte al archivo guardado (`blob:`), con `#page=N`;
- que los botones de página muevan el visor (1 → 2 → 3 → 2) y que el de alto agrande
  el marco;
- que «abrir en grande» abra el visor del modal y «descargar» baje el archivo con su
  nombre;
- que sobreviva a una recarga;
- que la interfaz diga que el **texto** del PDF no entra en la búsqueda.

**Lo que no se prueba acá: que los píxeles del PDF aparezcan.** El Chromium de
Playwright no trae el visor de PDF (es un plugin del motor). Por eso el bloque
detecta la ausencia y la declara. En la app de escritorio el visor está habilitado
(`plugins: true`) y en Chrome, Edge, Firefox y Safari el `iframe` dibuja solo; eso se
verificó por configuración y por documentación del motor, **no** con una captura de
los píxeles.

## Límites de esta auditoría

1. **El texto del PDF no se convierte en bloques** ni se indexa: es una decisión, no
   un olvido. Convertirlo pide descomprimir flujos y mapear tipografías; en un PDF
   escaneado el resultado sería basura. El aviso está debajo del visor.
2. **El binario de escritorio no se puede lanzar acá** (falta `libgtk-3.so.0` y no hay
   root). El `.exe` se construye y se verifica por dentro: se extrae su 7z y se
   comparan los archivos con el build auditado.
3. **Un solo motor de navegador** (Chromium). Firefox y Safari no se corren acá.
4. **Sin red**: nada de la app depende de servicios externos, y no se prueban.
5. **Sin usuarios reales**: 1.679 comprobaciones en verde no significa cero bugs;
   significa que los recorridos pensados están cubiertos.
6. Siguen afuera las ocho funciones que piden plataforma, declaradas dentro de la app
   en Configuración → Datos → «Qué no hay, y por qué».

## Anexo: las 84 suites

| Suite | Comprobaciones | Tiempo |
| --- | --- | --- |
| `030` | 15/15 | 13s |
| `040` | 15/15 | 6s |
| `achiques` | 26/26 | 12s |
| `administracion` | 34/34 | 7s |
| `agrupar-tabla` | 35/35 | 6s |
| `alcance` | 11/11 | 4s |
| `anchos` | 8/8 | 7s |
| `archivos` | 14/14 | 11s |
| `arrastrar-paginas` | 11/11 | 11s |
| `arrastrar` | 11/11 | 7s |
| `auditoria-final` | 43/43 | 39s |
| `automatizaciones` | 22/22 | 14s |
| `bandeja` | 15/15 | 8s |
| `base-inline-panel` | 33/33 | 13s |
| `bloqueo` | 10/10 | 7s |
| `boton-acciones` | 27/27 | 18s |
| `botones` | 22/22 | 17s |
| `busqueda-global` | 9/9 | 6s |
| `busqueda` | 11/11 | 8s |
| `calendario` | 18/18 | 7s |
| `carpetas` | 13/13 | 12s |
| `codigo` | 18/18 | 10s |
| `colores` | 9/9 | 9s |
| `columnas` | 28/28 | 16s |
| `comentarios` | 16/16 | 16s |
| `copias` | 10/10 | 11s |
| `csv` | 18/18 | 7s |
| `dependencias` | 32/32 | 11s |
| `deshacer` | 24/24 | 14s |
| `desktop` | falta libgtk-3 en este entorno | - |
| `emojis-agrupar` | 23/23 | 11s |
| `encabezados` | 14/14 | 9s |
| `enlaces-guardados` | 17/17 | 15s |
| `enlaces` | 16/16 | 10s |
| `equipos-acceso` | 29/29 | 8s |
| `exportar-zip` | 32/32 | 5s |
| `fechas-autoria` | 25/25 | 12s |
| `formulario` | 14/14 | 9s |
| `formulas-listas` | 24/24 | 18s |
| `formulas-propiedad` | 17/17 | 17s |
| `formulas` | 41/41 | 60s |
| `graficos` | 20/20 | 15s |
| `grafo` | 14/14 | 7s |
| `historial` | 12/12 | 15s |
| `iconos` | 22/22 | 9s |
| `importar-docx` | 25/25 | 15s |
| `importar-enex-trello` | 26/26 | 8s |
| `indice` | 14/14 | 6s |
| `lectura` | 7/7 | 9s |
| `lockfile` | SIN RESUMEN | 3s |
| `mapa-mental` | 22/22 | 7s |
| `math-embeds` | 32/32 | 11s |
| `media` | 14/14 | 10s |
| `menciones` | 15/15 | 13s |
| `mis-tareas` | 12/12 | 7s |
| `modales` | 11/11 | 10s |
| `mover` | 11/11 | 6s |
| `movil` | 3/3 | 5s |
| `numeros-y-orden` | 36/36 | 7s |
| `paleta-filtros` | 12/12 | 14s |
| `pdf` | 33/33 | 14s |
| `plantillas` | 14/14 | 12s |
| `portable` | 0/0 | 0s |
| `portada` | 21/21 | 9s |
| `propiedades-nuevas` | 29/29 | 17s |
| `propiedades` | 9/9 | 6s |
| `publicar-recortar` | 24/24 | 6s |
| `recordatorios` | 24/24 | 17s |
| `relaciones-rollup` | 35/35 | 12s |
| `repeticion` | 9/9 | 5s |
| `resistencia` | 23/23 | 55s |
| `seguridad` | 13/13 | 6s |
| `sincronizados` | 16/16 | 15s |
| `subgrupos-fecha` | 35/35 | 11s |
| `subitems` | 18/18 | 13s |
| `tabla-combinar` | 27/27 | 12s |
| `tabla-estilos` | 23/23 | 14s |
| `tercer-agrupado` | 33/33 | 18s |
| `texto-chico` | 10/10 | 8s |
| `visor-ampliado` | 17/17 | 18s |
| `vistas-config` | 12/12 | 9s |
| `vistas-nombre` | 39/39 | 11s |
| `vistas` | 68/68 | 44s |
| `wiki` | 16/16 | 11s |
| `zoom` | 13/13 | 17s |

---

*Generado a partir de la corrida completa del 26/11/2026 sobre `out/` de la 0.66.0
(`/tmp/auditoria-066.log`).*
