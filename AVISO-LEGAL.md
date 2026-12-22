# Aviso legal y de origen del código

**En una línea: este repositorio NO contiene código, archivos ni recursos de Notion.**
Todo el código está escrito desde cero para este proyecto.

---

## 1. Qué es este proyecto

Nook es un **clon funcional** de la aplicación Notion: un espacio de trabajo con
editor de bloques, bases de datos y páginas anidadas. Se llama «clon» porque
**reproduce funcionalidades y una estética parecida**, no porque reutilice material
ajeno.

La palabra «Notion» aparece en la documentación y en la interfaz únicamente para
**describir a qué app se parece** («workspace tipo Notion», «equivale a X de
Notion»). Se usa de forma descriptiva y comparativa.

## 2. Qué NO contiene

- **Ninguna línea de código de Notion**, ni del cliente web, ni del escritorio, ni de
  sus aplicaciones móviles. No se descompiló, desofuscó ni copió código suyo.
- **Ningún archivo de su build**: nada de sus *bundles* de JavaScript, sus hojas de
  estilo, sus mapas de origen ni sus archivos de configuración.
- **Ningún recurso gráfico suyo**: ni logotipos, ni iconos, ni ilustraciones, ni
  capturas de su interfaz, ni su tipografía. Los iconos son SVG dibujados a mano en
  `components/Icon.tsx`; las tipografías son las del sistema operativo.
- **Ningún SDK, API o clave de Notion**, ni llamadas a sus servidores. La app funciona
  completamente sin conexión y no se comunica con ningún servicio externo.
- **Ningún dato personal de terceros**: el workspace de ejemplo (`lib/seed.ts`) es
  inventado, con nombres y páginas ficticias.

## 3. Qué se estudió, y cómo

Para que la interfaz se pareciera, se **midió** la app pública desde el navegador
—igual que cualquiera puede hacer con las herramientas de desarrollo— y esas
mediciones están documentadas en [`ANALISIS.md`](./ANALISIS.md):

- colores, tamaños de letra, espaciados y radios de borde observados en las páginas
  públicas;
- capturas propias de **esta** aplicación, guardadas en `docs/capturas/`, no capturas
  de Notion.

De ahí salieron valores numéricos (por ejemplo, un gris `#37352f` o un interlineado
de 1,5) que se volvieron a escribir en las variables de `app/globals.css`. Un color o
una medida **no es código**: son datos observables. Ninguna hoja de estilo de Notion
se copió ni se incluyó en este repositorio.

## 4. Marcas

«Notion» y su logotipo son marcas registradas de **Notion Labs, Inc.** Este proyecto:

- **no está afiliado, patrocinado ni respaldado** por Notion Labs, Inc.;
- no usa su nombre como marca propia ni sugiere que lo sea;
- no incluye su logotipo ni su iconografía.

Si sos parte de Notion Labs y algo de este repositorio te parece incorrecto, abrí un
*issue* y se corrige.

## 5. Licencia y dependencias de terceros

El código de este repositorio se publica bajo **licencia MIT** (ver
[`LICENSE`](./LICENSE)).

Las dependencias de terceros conservan **sus** licencias y no se modificaron:

| Dependencia | Licencia | Para qué |
| --- | --- | --- |
| Next.js | MIT | framework de la app |
| React / React DOM | MIT | interfaz |
| Zustand | MIT | estado |
| Tailwind CSS + PostCSS + Autoprefixer | MIT | estilos |
| TypeScript | Apache-2.0 | tipado (sólo desarrollo) |
| Playwright | Apache-2.0 | verificación con navegador real (sólo desarrollo) |
| Electron + electron-builder | MIT | app de escritorio (carpeta `desktop/`) |

No hay fuentes, iconos ni librerías de interfaz de terceros: el editor, el motor de
fórmulas, el resaltado de código, el lector de PDF, el ZIP de Word, los mapas
mentales y la voz son código propio sobre API del navegador.

---

## English summary

This repository contains **no Notion code, assets, fonts or data**. Nook is an
independent reimplementation written from scratch: every component, the block
editor, the formula engine, the PDF reader and the Word/ZIP importers are original
code. The word "Notion" is used descriptively ("a Notion-like workspace") to explain
what the project imitates, and the UI was matched by **measuring** public values
(colors, spacings, type sizes) documented in `ANALISIS.md` — measurements are data,
not code, and no Notion stylesheet or bundle is included. "Notion" is a trademark of
Notion Labs, Inc.; this project is not affiliated with, sponsored or endorsed by
them. Code is MIT-licensed; third-party dependencies keep their own licenses.
