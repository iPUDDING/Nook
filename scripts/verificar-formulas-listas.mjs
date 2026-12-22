/**
 * Suite de la ola 31 — **fórmulas sobre listas** (informe #17, la parte que
 * faltaba).
 *
 * Hasta acá una multiselección o una relación entraban en la fórmula como un texto
 * `"a, b, c"`: no había forma de contar los elementos, ni de unir con otro
 * separador, ni de preguntar si uno está. Lo que se verifica:
 *
 *  1. `lista("Etiquetas")` devuelve los **nombres** de las opciones, no sus ids;
 *  2. `contar`, `length`, `primero` y `unir` trabajan sobre esa lista;
 *  3. `incluye` compara sin importar mayúsculas y devuelve sí/no;
 *  4. `suma` y `promedio` suman los números de una lista (y `suma(1,2,3)` también);
 *  5. un texto con comas se lee como lista —la forma de tener números en una celda
 *     de varias opciones cuando la propiedad es de texto—;
 *  6. `prop()` sigue devolviendo el texto de siempre, para no romper lo ya escrito;
 *  7. una **relación** se resuelve a los títulos de las filas destino;
 *  8. un **rollup** se puede leer con `prop()` y operar con él;
 *  9. el valor no se guarda en la celda: se calcula al leer;
 * 10. `lista("No existe")` da error visible y la tabla sigue en pie;
 * 11. todo sobrevive a la recarga y el saneado no toca estas fórmulas;
 * 12. la consola queda limpia.
 *
 * Uso: node scripts/verificar-formulas-listas.mjs http://127.0.0.1:4321
 */
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
let ok = 0;
let fail = 0;
const check = (nombre, cond, extra = "") => {
  if (cond) {
    ok++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fail++;
    console.log(`  ✗ ${nombre}${extra ? ` — ${extra}` : ""}`);
  }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1420, height: 950 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

/* ====================================================================== */
console.log("\n[1] la base: etiquetas, horas y notas");
/* ====================================================================== */

const base = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const tareas = st.createPage(null, {
    title: "Tareas",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        {
          id: "et",
          name: "Etiquetas",
          type: "multiselect",
          options: [
            { id: "g1", name: "urgente", color: "red" },
            { id: "g2", name: "backend", color: "blue" },
            { id: "g3", name: "diseño", color: "purple" },
          ],
        },
        { id: "hn", name: "Horas", type: "number" },
        { id: "nt", name: "Notas", type: "text" },
      ],
      rows: [
        { id: "t1", cells: { title: "Tarea uno", et: "g1,g2", hn: 5, nt: "1, 2, 3" }, createdAt: Date.now() },
        { id: "t2", cells: { title: "Tarea dos", et: "g3", hn: 2, nt: "4, 6" }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: null,
      sorts: [],
      filter: null,
    },
  });
  const st2 = window.__nookStore.getState();
  const proyectos = st2.createPage(null, {
    title: "Proyectos",
    database: {
      properties: [{ id: "title", name: "Proyecto", type: "title" }],
      rows: [{ id: "p1", cells: { title: "Proyecto alfa" }, createdAt: Date.now() }],
      view: "table",
      groupBy: null,
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(tareas);
  return { tareas, proyectos };
});
await page.waitForTimeout(900);

const prop = (pid, nombre) =>
  page.evaluate(
    ({ pid, nombre }) =>
      window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === nombre)?.id ?? "",
    { pid, nombre },
  );

/** crea una propiedad fórmula y le pone la expresión, en dos pasos de store */
const formula = async (pid, nombre, expr) => {
  await page.evaluate(
    ({ pid, nombre, expr }) => {
      const st = window.__nookStore.getState();
      st.addProperty(pid, nombre, "formula");
      const nueva = window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === nombre);
      window.__nookStore.getState().setFormula(pid, nueva.id, expr);
    },
    { pid, nombre, expr },
  );
  await page.waitForTimeout(450);
  return prop(pid, nombre);
};

/** valores de una columna calculada, en orden de filas */
const columna = (propId) =>
  page.evaluate(
    (propId) =>
      [...document.querySelectorAll(`[data-formula-prop='${propId}']`)].map((n) => n.textContent?.trim() ?? ""),
    propId,
  );

const fila = (pid, rid) =>
  page.evaluate(
    ({ pid, rid }) => window.__nookStore.getState().pages[pid].database.rows.find((r) => r.id === rid),
    { pid, rid },
  );

check("la base arranca con dos filas", (await page.evaluate(() => window.__nookStore.getState().pages[Object.keys(window.__nookStore.getState().pages).find((k) => window.__nookStore.getState().pages[k].title === "Tareas")].database.rows.length)) === 2);

/* ====================================================================== */
console.log("\n[2] contar, unir y primero sobre una multiselección");
/* ====================================================================== */

const pContar = await formula(base.tareas, "Cuenta", 'contar(lista("Etiquetas"))');
let v = await columna(pContar);
check("contar cuenta los elementos de la fila", v.join("|") === "2|1", v.join("|"));

const pUnir = await formula(base.tareas, "Juntas", 'unir(" + ", lista("Etiquetas"))');
v = await columna(pUnir);
check("unir respeta el separador pedido", v.join("|") === "urgente + backend|diseño", v.join("|"));

const pPrimero = await formula(base.tareas, "Primera", 'primero(lista("Etiquetas"))');
v = await columna(pPrimero);
check("primero devuelve el primer elemento, no el id", v.join("|") === "urgente|diseño", v.join("|"));

const pLargo = await formula(base.tareas, "Largo", 'length(lista("Etiquetas"))');
v = await columna(pLargo);
check("length cuenta elementos cuando recibe una lista", v.join("|") === "2|1", v.join("|"));

const pTexto = await formula(base.tareas, "Como texto", 'prop("Etiquetas")');
v = await columna(pTexto);
check("prop() sigue devolviendo el texto de siempre", v.join("|") === "urgente, backend|diseño", v.join("|"));

/* ====================================================================== */
console.log("\n[3] incluye");
/* ====================================================================== */

const pIncluye = await formula(base.tareas, "¿Backend?", 'incluye(lista("Etiquetas"), "backend")');
v = await columna(pIncluye);
check("incluye encuentra el elemento", v.join("|") === "sí|no", v.join("|"));

const pMayus = await formula(base.tareas, "¿Urgente?", 'incluye(lista("Etiquetas"), "URGENTE")');
v = await columna(pMayus);
check("incluye no distingue mayúsculas", v.join("|") === "sí|no", v.join("|"));

/* ====================================================================== */
console.log("\n[4] suma y promedio, de una lista y de números sueltos");
/* ====================================================================== */

const pSuma = await formula(base.tareas, "Total notas", 'suma(lista("Notas"))');
v = await columna(pSuma);
check("un texto con comas se suma como lista", v.join("|") === "6|10", v.join("|"));

const pProm = await formula(base.tareas, "Promedio notas", 'promedio(lista("Notas"))');
v = await columna(pProm);
check("promedio divide por la cantidad", v.join("|") === "2|5", v.join("|"));

const pSuelto = await formula(base.tareas, "Suma suelta", "suma(1, 2, 3)");
v = await columna(pSuelto);
check("suma() con argumentos sueltos también suma", v.join("|") === "6|6", v.join("|"));

const pHoras = await formula(base.tareas, "Horas x2", 'suma(lista("Horas")) * 2');
v = await columna(pHoras);
check("una propiedad numérica entra como lista de un elemento", v.join("|") === "10|4", v.join("|"));

const pVacio = await formula(base.tareas, "Cuenta vacío", 'contar("")');
v = await columna(pVacio);
check("una lista vacía cuenta cero, no da error", v.join("|") === "0|0", v.join("|"));

const pNoNum = await formula(base.tareas, "Suma etiquetas", 'suma(lista("Etiquetas"))');
v = await columna(pNoNum);
check("sumar una lista de textos da 0 y no rompe la tabla", v.join("|") === "0|0", v.join("|"));

/* ====================================================================== */
console.log("\n[5] el valor no se guarda");
/* ====================================================================== */

const guardada = await fila(base.tareas, "t1");
check(
  "la celda sigue vacía: la columna se calcula al leer",
  !Object.values(guardada.cells).some((x) => x === 2 || x === "urgente + backend"),
  JSON.stringify(guardada.cells),
);

/* ====================================================================== */
console.log("\n[6] relación y rollup");
/* ====================================================================== */

const relId = await page.evaluate(
  ({ proyectos, tareas }) => window.__nookStore.getState().addRelacion(proyectos, tareas, { name: "Tareas" }),
  { proyectos: base.proyectos, tareas: base.tareas },
);
await page.waitForTimeout(700);
await page.evaluate(
  ({ proyectos, relId }) => window.__nookStore.getState().updateCell(proyectos, "p1", relId, "t1,t2"),
  { proyectos: base.proyectos, relId },
);
await page.waitForTimeout(700);
await page.evaluate(({ proyectos }) => window.__nookStore.getState().selectPage(proyectos), { proyectos: base.proyectos });
await page.waitForTimeout(700);

const pRel = await formula(base.proyectos, "Cuenta tareas", 'contar(lista("Tareas"))');
v = await columna(pRel);
check("una relación se cuenta como lista", v.join("|") === "2", v.join("|"));

const pRelUnir = await formula(base.proyectos, "Tareas juntas", 'unir(" y ", lista("Tareas"))');
v = await columna(pRelUnir);
check("y se une por los títulos de las filas destino", v.join("|") === "Tarea uno y Tarea dos", v.join("|"));

const pRelIncluye = await formula(base.proyectos, "¿Está dos?", 'incluye(lista("Tareas"), "Tarea dos")');
v = await columna(pRelIncluye);
check("incluye funciona sobre los títulos", v.join("|") === "sí", v.join("|"));

const rollupId = await page.evaluate(
  ({ proyectos, relId, tareas }) => {
    const st = window.__nookStore.getState();
    const campos = st.pages[tareas].database.properties.find((p) => p.name === "Horas").id;
    const id = st.addProperty(proyectos, "Horas de tareas", "rollup");
    window.__nookStore.getState().setRollup(proyectos, id, { propId: relId, calculo: "suma", campo: campos });
    return id;
  },
  { proyectos: base.proyectos, relId, tareas: base.tareas },
);
await page.waitForTimeout(800);
const pRoll = await formula(base.proyectos, "Doble de horas", 'prop("Horas de tareas") * 2');
v = await columna(pRoll);
check("un rollup se lee con prop() y se opera", v.join("|") === "14", `${v.join("|")} (rollup ${rollupId ? "ok" : "?"})`);

/* ====================================================================== */
console.log("\n[7] errores visibles");
/* ====================================================================== */

const pError = await formula(base.tareas, "Rota", 'contar(lista("No existe"))');
await page.evaluate(({ tareas }) => window.__nookStore.getState().selectPage(tareas), { tareas: base.tareas });
await page.waitForTimeout(800);
v = await columna(pError);
check(
  "una propiedad inexistente da error en la celda",
  v.length === 2 && v.every((x) => x.startsWith("#No hay ninguna propiedad")),
  v.join("|"),
);
check("y la tabla sigue dibujándose", (await page.locator("[data-formula-valor]").count()) > 0);

/* ====================================================================== */
console.log("\n[8] recarga y saneado");
/* ====================================================================== */

await page.waitForTimeout(600);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const pContar2 = await prop(base.tareas, "Cuenta");
v = await columna(pContar2);
check("los cálculos sobre listas sobreviven a la recarga", v.join("|") === "2|1", v.join("|"));

const saneado = await page.evaluate(
  ({ tareas }) => {
    const db = window.__nookStore.getState().pages[tareas].database;
    return db.properties.filter((p) => p.type === "formula").map((p) => p.formula);
  },
  { tareas: base.tareas },
);
check(
  "el saneado conserva las fórmulas escritas",
  saneado.includes('contar(lista("Etiquetas"))') && saneado.includes('unir(" + ", lista("Etiquetas"))'),
  JSON.stringify(saneado),
);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
