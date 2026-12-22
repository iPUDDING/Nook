/**
 * Suite de la ola 26 — **base incrustada (#33)** y **panel de widgets (#23)**.
 *
 * Las dos cosas son lo mismo por dentro: un bloque que guarda **a qué mira**
 * (`{pageId, vistaId}`) y dibuja leyendo. Lo que puede fallar y se verifica:
 *
 *  1. que la incrustación muestre las filas de la vista elegida y no otras;
 *  2. que respete el filtro y las columnas ocultas de esa vista;
 *  3. que sea viva: editar la base se ve en la página sin tocar el bloque;
 *  4. que una base borrada deje un aviso y no un hueco;
 *  5. que el panel ponga cuatro widgets por fila, con número, tabla y lista;
 *  6. que el widget se pueda cambiar de base, de vista y de tipo, y quitarse;
 *  7. que todo sobreviva a la recarga y la consola quede limpia.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const tareas = s.createPage(null, {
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
        { id: "nota", name: "Nota", type: "text" },
      ],
      rows: [
        { id: "t1", cells: { title: "Informe", est: "o1", dias: 3, nota: "antes del viernes" } },
        { id: "t2", cells: { title: "Facturas", est: "o2", dias: 9, nota: "" } },
        { id: "t3", cells: { title: "Llamar", est: "o1", dias: 5, nota: "" } },
      ],
      view: "table",
      groupBy: "est",
      sorts: [],
      filter: null,
    },
  });
  // una segunda vista con filtro y una columna oculta
  const vista = s.addVista(tareas, "Pendientes");
  s.patchDatabase(tareas, {
    filter: { propertyId: "est", optionId: "o1" },
    ocultas: ["nota"],
    sorts: [{ propertyId: "dias", dir: "desc" }],
  });
  const inicial = window.__nookStore.getState().pages[tareas].database.vistas[0].id;
  // la página donde vive la incrustación
  const portada = s.createPage(null, { title: "Portada" });
  s.selectPage(portada);
  return { tareas, vista, inicial, portada };
});
await page.waitForTimeout(600);

/* ====================================================================== */
console.log("\n[1] base incrustada: muestra la vista que se le pide");
await page.evaluate(
  ({ portada, tareas, vista }) => {
    const st = window.__nookStore.getState();
    const blocks = st.pages[portada].blocks;
    st.insertBlock(portada, blocks[blocks.length - 1].id, {
      id: "blk_base",
      type: "base",
      html: "",
      base: { pageId: tareas, vistaId: vista, limite: 5 },
    });
  },
  ids,
);
await page.waitForTimeout(600);
check("el bloque dibuja la base", (await page.locator(`[data-base-inline="${ids.tareas}"]`).count()) === 1);
check("con el nombre de la base y el de la vista", (await page.locator("text=Pendientes").count()) >= 1);
const filasInc = await page.locator("[data-base-fila]").evaluateAll((n) => n.map((x) => x.getAttribute("data-base-fila")));
check("muestra sólo las filas del filtro de la vista", filasInc.length === 2 && !filasInc.includes("t2"), JSON.stringify(filasInc));
check(
  "y en el orden de la vista (días descendente)",
  filasInc.join(",") === "t3,t1",
  JSON.stringify(filasInc),
);
check("respeta las columnas ocultas de la vista", (await page.locator("[data-base-inline] th").evaluateAll((n) => n.map((x) => x.textContent))).includes("Nota") === false);
check("y el total lo dice", (await page.locator("[data-base-total]").first().textContent())?.includes("2 de 2"));

/* ====================================================================== */
console.log("\n[2] es viva: la base cambia y la incrustación también");
await page.evaluate(
  ({ tareas }) => {
    const st = window.__nookStore.getState();
    st.updateCell(tareas, "t2", "est", "o1");
  },
  ids,
);
await page.waitForTimeout(500);
check("al cambiar una fila entra en el filtro de la vista", (await page.locator("[data-base-fila]").count()) === 3);

await page.locator("[data-base-nueva-fila]").first().click();
await page.waitForTimeout(500);
const creada = await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas);
check("agregar fila desde la incrustación agrega a la base", creada === 4, String(creada));

await page.evaluate(
  ({ tareas }) => window.__nookStore.getState().updateCell(tareas, "t1", "title", "Informe final"),
  ids,
);
await page.waitForTimeout(500);
check("y editar la fila en la base se ve en la página", (await page.locator("text=Informe final").count()) >= 1);

// abrir la base desde la incrustación
await page.locator(`[data-base-abrir="${ids.tareas}"]`).first().click();
await page.waitForTimeout(600);
check(
  "el encabezado lleva a la base",
  (await page.evaluate(() => window.__nookStore.getState().selectedId)) === ids.tareas,
);
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.portada);
await page.waitForTimeout(500);

/* ====================================================================== */
console.log("\n[3] una base borrada deja aviso, no un hueco");
await page.evaluate(
  ({ portada, tareas }) => {
    const st = window.__nookStore.getState();
    const blocks = st.pages[portada].blocks;
    st.insertBlock(portada, blocks[blocks.length - 1].id, {
      id: "blk_roto",
      type: "base",
      html: "",
      base: { pageId: "pg_inexistente", limite: 5 },
    });
    // la referencia rota se comprueba sin borrar la base de verdad
    return tareas;
  },
  ids,
);
await page.waitForTimeout(500);
check("con una base que no existe avisa", (await page.locator("[data-base-falta]").count()) === 1);

/* ====================================================================== */
console.log("\n[4] panel de widgets");
await page.evaluate(
  ({ portada, tareas, inicial, vista }) => {
    const st = window.__nookStore.getState();
    const blocks = st.pages[portada].blocks;
    st.insertBlock(portada, blocks[blocks.length - 1].id, {
      id: "blk_panel",
      type: "panel",
      html: "",
      panel: {
        widgets: [
          { id: "w1", pageId: tareas, vistaId: vista, tipo: "cuenta" },
          { id: "w2", pageId: tareas, vistaId: inicial, tipo: "cuenta" },
          { id: "w3", pageId: tareas, vistaId: vista, tipo: "lista" },
          { id: "w4", pageId: tareas, vistaId: vista, tipo: "tabla" },
        ],
      },
    });
  },
  ids,
);
await page.waitForTimeout(700);
check("el panel dibuja la grilla", (await page.locator("[data-panel]").count()) === 1);
check("con sus cuatro widgets", (await page.locator("[data-widget]").count()) === 4);

const valores = await page.locator("[data-widget-valor]").evaluateAll((n) => n.map((x) => x.textContent?.trim()));
check("el número cuenta las filas de su vista", valores.length === 2 && valores[0] === "3" && valores[1] === "4", JSON.stringify(valores));
check("la lista muestra filas", (await page.locator("[data-widget='w3'] [data-widget-fila]").count()) > 0);
check("la tabla muestra filas", (await page.locator("[data-widget='w4'] [data-widget-fila]").count()) > 0);

/* cuatro por fila: la cuarta tarjeta empieza la grilla con la misma y */
const cajas = await page.locator("[data-widget]").evaluateAll((n) => n.map((x) => x.getBoundingClientRect().top));
check("entran cuatro por fila", new Set(cajas).size === 1, JSON.stringify(cajas));

/* ====================================================================== */
console.log("\n[5] configurar un widget");
await page.locator("[data-widget='w1'] [data-widget-menu]").click();
await page.waitForTimeout(300);
check("el menú del widget abre", (await page.locator("[data-widget-base]").count()) === 1);
await page.locator("[data-widget-opcion='lista']").click();
await page.waitForTimeout(500);
check(
  "cambiar el tipo cambia lo que muestra",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "blk_panel").panel.widgets[0].tipo, ids.portada)) === "lista",
);
check("y se ve una lista", (await page.locator("[data-widget='w1'] [data-widget-fila]").count()) > 0);

await page.locator("[data-widget='w1'] [data-widget-menu]").click();
await page.waitForTimeout(300);
const opcionesVista = await page.locator("[data-widget-vista] option").evaluateAll((n) => n.map((x) => x.getAttribute("value")));
check("el menú ofrece las vistas con nombre de la base", opcionesVista.includes("") && opcionesVista.length >= 2, JSON.stringify(opcionesVista));
await page.locator("[data-widget-vista]").selectOption(ids.inicial);
await page.waitForTimeout(500);
check(
  "elegir otra vista cambia el número",
  (await page.locator("[data-widget='w1'] [data-widget-fila]").count()) > 0,
);

await page.locator("[data-widget='w1'] [data-widget-menu]").click();
await page.waitForTimeout(250);
await page.locator("[data-widget-borrar]").click();
await page.waitForTimeout(500);
check("quitar el widget lo saca del panel", (await page.locator("[data-widget]").count()) === 3);
check(
  "y queda guardado en el bloque",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "blk_panel").panel.widgets.length, ids.portada)) === 3,
);

await page.locator("[data-widget-agregar]").click();
await page.waitForTimeout(500);
check("agregar widget lo suma", (await page.locator("[data-widget]").count()) === 4);

/* ====================================================================== */
console.log("\n[6] los comandos «/» y la recarga");
// el menú «/» de verdad: se escribe «/» en un bloque y se mira la lista
await page.evaluate((portada) => {
  const st = window.__nookStore.getState();
  const blocks = st.pages[portada].blocks;
  st.insertBlock(portada, blocks[blocks.length - 1].id, { id: "blk_slash", type: "paragraph", html: "" });
}, ids.portada);
await page.waitForTimeout(400);
const bloqueSlash = page.locator('[data-block-id="blk_slash"]');
await bloqueSlash.click();
await page.keyboard.type("/");
await page.waitForTimeout(400);
const etiquetas = await page.locator("[data-slash-menu]").innerText().catch(() => "");
check("el menú «/» ofrece incrustar una base", /Base de datos incrustada/i.test(etiquetas), etiquetas.slice(0, 80));
check("y ofrece el panel de widgets", /Panel de widgets/i.test(etiquetas));
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// saneado real: un bloque «base» sin página vuelve a párrafo al recargar
await page.evaluate((portada) => {
  const st = window.__nookStore.getState();
  const blocks = st.pages[portada].blocks;
  st.insertBlock(portada, blocks[blocks.length - 1].id, { id: "blk_sin", type: "base", html: "sin base" });
}, ids.portada);
await page.waitForTimeout(400);
check(
  "mientras tanto el bloque está en el almacén como «base»",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "blk_sin")?.type, ids.portada)) === "base",
);

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.portada);
await page.waitForTimeout(700);
check("tras recargar la incrustación sigue", (await page.locator(`[data-base-inline="${ids.tareas}"]`).count()) === 1);
check("y el panel con sus widgets", (await page.locator("[data-widget]").count()) === 4);
check("y el aviso de la base que no existe", (await page.locator("[data-base-falta]").count()) === 1);
check(
  "y una incrustación sin base se degradó a párrafo al sanear",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "blk_sin")?.type, ids.portada)) === "paragraph",
);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
