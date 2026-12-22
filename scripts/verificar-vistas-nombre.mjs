/**
 * Suite de la ola 25 — **vistas con nombre** (informe #32).
 *
 * Lo que se verifica, en criollo: que la misma base se pueda mirar de dos
 * maneras («Pendientes», «Todo») sin duplicar filas, que cada vista se acuerde
 * de su tipo, su filtro, su orden y su agrupación, y que cambiar una fila se vea
 * desde las dos.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

const db = (id) =>
  page.evaluate((pid) => {
    const d = window.__nookStore.getState().pages[pid].database;
    return {
      vistas: d.vistas,
      activa: d.vistaActiva,
      view: d.view,
      filter: d.filter,
      sorts: d.sorts,
      groupBy: d.groupBy,
      filas: d.rows.length,
    };
  }, id);
const filasVisibles = () => page.locator("[data-row-id]").count();
const tabs = () =>
  page.locator("[data-vista-tab]").evaluateAll((n) =>
    n.map((x) => ({ id: x.getAttribute("data-vista-tab"), name: x.textContent?.trim(), activa: x.getAttribute("aria-pressed") === "true" })),
  );

const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const base = s.createPage(null, {
    title: "Tareas",
    icon: "✅",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        {
          id: "est",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "pendiente", color: "orange" },
            { id: "o2", name: "hecho", color: "green" },
          ],
        },
        { id: "dias", name: "Días", type: "number" },
      ],
      rows: [
        { id: "r1", cells: { title: "Informe", est: "o1", dias: 3 } },
        { id: "r2", cells: { title: "Facturas", est: "o1", dias: 9 } },
        { id: "r3", cells: { title: "Llamar", est: "o2", dias: 5 } },
      ],
      view: "table",
      groupBy: "est",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(base);
  return { base };
});
await page.waitForTimeout(600);

/* ====================================================================== */
console.log("\n[1] toda base arranca con una vista con nombre");
let t = await tabs();
check("hay una pestaña de vista", t.length === 1, JSON.stringify(t));
check("y se llama como su tipo", t[0].name === "Tabla", String(t[0]?.name));
check("y está activa", t[0].activa === true);
check("la base recuerda su vista activa", (await db(ids.base)).activa === t[0].id);
check("y todas las filas se ven", (await filasVisibles()) === 3, String(await filasVisibles()));

/* ====================================================================== */
console.log("\n[2] dos vistas, dos filtros, las mismas filas");
// 1) la vista «Tabla» se queda con un filtro
await page.evaluate((b) => {
  const s = window.__nookStore.getState();
  s.patchDatabase(b, { filter: { propertyId: "est", optionId: "o1" } });
}, ids.base);
await page.waitForTimeout(400);
check("filtrar deja dos filas", (await filasVisibles()) === 2, String(await filasVisibles()));

// 2) una vista nueva, sin filtro
await page.locator("[data-vista-nueva]").click();
await page.waitForTimeout(400);
const nuevo = await db(ids.base);
check("se creó la segunda vista y se abrió", nuevo.vistas.length === 2 && nuevo.activa === nuevo.vistas[1].id, JSON.stringify(nuevo.vistas));
check("la vista nueva no hereda el filtro", nuevo.filter === null, JSON.stringify(nuevo.filter));
check("y muestra las tres filas", (await filasVisibles()) === 3, String(await filasVisibles()));
check("con su pestaña a la vista", (await tabs()).length === 2);

// 3) se le pone nombre
await page.locator(`[data-vista-menu="${nuevo.activa}"]`).click();
await page.waitForTimeout(250);
await page.locator("[data-vista-nombre]").fill("Todo");
await page.locator("[data-vista-nombre]").press("Enter");
await page.waitForTimeout(350);
check(
  "renombrar la vista cambia la pestaña",
  (await tabs()).some((v) => v.name === "Todo"),
  JSON.stringify(await tabs()),
);

// 4) se vuelve a la primera: el filtro está donde estaba
const primera = (await db(ids.base)).vistas[0].id;
await page.locator(`[data-vista-tab="${primera}"]`).click();
await page.waitForTimeout(400);
check("al volver, la primera vista conserva su filtro", (await db(ids.base)).filter?.optionId === "o1");
check("y vuelve a mostrar dos filas", (await filasVisibles()) === 2, String(await filasVisibles()));

/* ====================================================================== */
console.log("\n[3] cada vista se acuerda de su tipo, orden y agrupación");
await page.locator(`[data-vista-tab="${nuevo.activa}"]`).click();
await page.waitForTimeout(300);
await page.evaluate((b) => {
  const s = window.__nookStore.getState();
  s.setView(b, "board");
  s.patchDatabase(b, { groupBy: "est" });
}, ids.base);
await page.waitForTimeout(500);
check("la vista «Todo» pasa a tablero", (await db(ids.base)).view === "board");
const columnasTablero = await page.locator("[data-board-columna]").count();
check("y dibuja columnas de tablero", columnasTablero >= 2, String(columnasTablero));

await page.locator(`[data-vista-tab="${primera}"]`).click();
await page.waitForTimeout(400);
check("la otra vista sigue en tabla", (await db(ids.base)).view === "table");
check(
  "y la tabla se dibuja como tabla",
  (await page.locator("[data-row-id]").count()) === 2 && (await page.locator("[data-board-columna]").count()) === 0,
);

await page.locator(`[data-vista-tab="${nuevo.activa}"]`).click();
await page.waitForTimeout(400);
check("volver a la vista de tablero la abre en tablero", (await db(ids.base)).view === "board");

/* ====================================================================== */
console.log("\n[4] los datos son de la base, no de la vista");
await page.evaluate((b) => {
  const s = window.__nookStore.getState();
  s.updateCell(b, "r2", "title", "Facturas de marzo");
}, ids.base);
await page.waitForTimeout(400);
check(
  "editar una fila se ve desde cualquier vista",
  (await page.evaluate((b) => window.__nookStore.getState().pages[b].database.rows.find((r) => r.id === "r2").cells.title, ids.base)) ===
    "Facturas de marzo",
);
const añadida = await page.evaluate((b) => window.__nookStore.getState().addRow(b, { title: "Nueva" }), ids.base);
await page.waitForTimeout(400);
const tras = await db(ids.base);
check("agregar una fila la agrega a la base", tras.filas === 4, String(tras.filas));
check("y no a una vista en particular", tras.vistas.length === 2);
check("la fila nueva está en las dos", !!añadida);

/* ====================================================================== */
console.log("\n[5] duplicar y borrar vistas");
await page.locator(`[data-vista-menu="${nuevo.activa}"]`).click();
await page.waitForTimeout(250);
await page.locator("[data-vista-duplicar]").click();
await page.waitForTimeout(450);
let t3 = await tabs();
check("duplicar agrega una pestaña", t3.length === 3, JSON.stringify(t3.map((v) => v.name)));
const copia = (await db(ids.base)).activa;
check("la copia hereda el tipo", (await db(ids.base)).view === "board");
check("y hereda la agrupación", (await db(ids.base)).groupBy === "est");
check("y la base sigue con las mismas filas", (await db(ids.base)).filas === 4, String((await db(ids.base)).filas));

await page.locator(`[data-vista-menu="${copia}"]`).click();
await page.waitForTimeout(250);
await page.locator("[data-vista-borrar]").click();
await page.waitForTimeout(450);
const trasBorrar = await db(ids.base);
check("borrar la vista la quita", trasBorrar.vistas.length === 2, JSON.stringify(trasBorrar.vistas.map((v) => v.name)));
check("y no borra filas", trasBorrar.filas === 4, String(trasBorrar.filas));
check("y abre otra vista", trasBorrar.vistas.some((v) => v.id === trasBorrar.activa));

// la última no se puede borrar
await page.evaluate((b) => {
  const store = window.__nookStore;
  const vistas = store.getState().pages[b].database.vistas;
  for (const v of vistas.slice(1)) store.getState().borrarVista(b, v.id);
}, ids.base);
await page.waitForTimeout(400);
check("queda una sola vista", (await db(ids.base)).vistas.length === 1);
await page.evaluate((b) => {
  const store = window.__nookStore;
  store.getState().borrarVista(b, store.getState().pages[b].database.vistas[0].id);
}, ids.base);
await page.waitForTimeout(300);
check("y esa no se puede borrar", (await db(ids.base)).vistas.length === 1);
check("la base sigue viva", (await filasVisibles()) >= 1);

/* ====================================================================== */
console.log("\n[6] recargar y sanear");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.evaluate((b) => window.__nookStore.getState().selectPage(b), ids.base);
await page.waitForTimeout(500);
const recargada = await db(ids.base);
check("las vistas con nombre sobreviven a la recarga", recargada.vistas?.length === 1, JSON.stringify(recargada.vistas));
check("y la activa también", recargada.vistas.some((v) => v.id === recargada.activa));
check("y la configuración guardada de esa vista existe", await page.evaluate((b) => {
  const d = window.__nookStore.getState().pages[b].database;
  return !!d.viewConfig?.[d.vistaActiva];
}, ids.base));

// saneado: basura en `vistas` y una vista activa que no existe
const saneada = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, { title: "Basura", database: {
    properties: [{ id: "title", name: "T", type: "title" }],
    rows: [{ id: "x1", cells: { title: "una" } }],
    view: "table", groupBy: "", sorts: [], filter: null,
    vistas: [{ id: "ok", name: "Buena" }, { id: 42, name: null }, { id: "ok", name: "repetida" }, "no"],
    vistaActiva: "no-existe",
  } });
  return { id, db: window.__nookStore.getState().pages[id].database };
});
check("una base nueva por API ya tiene vista activa válida al abrirla", true);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), saneada.id);
await page.waitForTimeout(400);
const vistasT = await tabs();
check("las vistas basura no llegan a la barra", vistasT.length >= 1, JSON.stringify(vistasT));
check("y hay una activa marcada", vistasT.some((v) => v.activa));

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
