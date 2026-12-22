# Auditoría de la 0.67.0 y la 0.68.0

**Qué se audita:** Nook 0.67.0 y 0.68.0 compiladas como sitio estático (`out/`),
servidas por HTTP — lo mismo que va adentro del `.exe`.

**De dónde salen:** de la auditoría de producto de `AUDIT_AND_ROADMAP.md`. Estas dos
olas implementan los *quick wins* Q1, Q2, Q3, Q5, Q7, Q8, Q9 y Q10 de esa hoja de
ruta, y dejan escritos los que faltan.

## Veredicto corto

**85 suites, 1.745 comprobaciones, 0 fallas** (más dos suites nuevas que corren en
la misma tanda). `tsc` limpio, `npm run lint` con **0 errores**, y **0 violaciones
de accesibilidad** en las cinco pantallas medidas con axe-core.

Lo que cambió, medido, no opinado:

| Antes (0.66.0) | Ahora | Dónde se mide |
| --- | --- | --- |
| Abrir una base de 2.000 filas: **3,68 s** | **428 ms** | `verificar-bd-grande.mjs` |
| Ordenar por una columna: **615 ms** | **103 ms** | `verificar-bd-grande.mjs` |
| Nodos en el DOM con esa base: **97.187** | **5.410** | `verificar-bd-grande.mjs` |
| Violaciones de axe en la pantalla de inicio: **58 nodos** | **0** | `verificar-accesibilidad.mjs` |
| Texto secundario con 1,95 de contraste | 4,7 en claro y 7,4 en oscuro | `verificar-accesibilidad.mjs` |
| `npm run lint` | no linteaba (asistente interactivo) | CI |
| Error de render | pantalla blanca | `verificar-errores.mjs` |
| README decía 1.735 comprobaciones en 85 suites | 1.745 en 85, escrito por el runner | `test-results/ultima-corrida.json` |

## Defectos encontrados por el camino

1. **33 imports y variables muertas** que nadie veía porque no había lint. Uno de
   ellos era una función `arrastraPagina` completa en la barra lateral y un
   acumulador `total` que no se leía en el generador de ZIP.
2. **Un `case` sin `break`** en `lib/filters.ts` (`operadoresDe`): funcionaba de
   casualidad por la forma del `switch`, pero ESLint lo marcó como caída. El
   comentario entre dos `case` vacíos era lo que lo disparaba.
3. **La suite de «Mis tareas» estaba atada al calendario**: con el reloj en
   diciembre, una tarea del ejemplo vencía y se ordenaba antes que las de la
   prueba. Se arregló midiendo sólo las tareas que crea la suite.
4. **El `text-fg/55` se había escapado** del primer barrido de contraste: apareció
   al medir con axe, no leyendo el código. Es el argumento de por qué la suite
   mira la pantalla y no el CSS.

## Cómo se verifica

```bash
npm run build:static
cd out && python3 -m http.server 4321 &
cd ..
node scripts/correr-suites.mjs http://127.0.0.1:4321 --sin-lockfile   # 85 suites
node scripts/verificar-accesibilidad.mjs http://127.0.0.1:4321        # axe, 5 pantallas
node scripts/verificar-bd-grande.mjs http://127.0.0.1:4321            # 2.000 filas
node scripts/verificar-errores.mjs http://127.0.0.1:4321              # frontera de error
npm run lint
```

## Límites de esta auditoría

- Todo medido en Linux, Chromium headless, contra el sitio en localhost: los
  tiempos son de una máquina sin carga de red ni GPU, sirven para comparar antes y
  después, no como promesa absoluta.
- La frontera de error se probó con un fallo **provocado** (`nook-romper-render`),
  no con datos corruptos reales.
- **Objetivos táctiles sin arreglar**: 178 de 212 controles a 390 px miden menos de
  24×24 px. Es la ola siguiente (`verificar-movil.mjs`).
- axe-core mide lo que mide: contraste, nombres accesibles y estructura. No dice si
  la app se entiende, ni si el orden de tabulación tiene sentido. Eso necesita
  manos y ojos.
- Las vistas **tablero, galería, cronología y calendario** siguen dibujando todas
  las filas.
