/**
 * Suite de la ola 22 — el agrupado de la vista Tabla.
 *
 * El tablero agrupaba desde la primera versión; la tabla no. Con `groupBy`
 * puesto —lo que deja el importador de CSV y lo que traen las bases de ejemplo—
 * la tabla se veía plana: el agrupado existía y no se dibujaba en ningún lado.
 * Esta suite mide que ahora se dibuje, y que se pueda elegir y plegar.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

/** cinco pedidos, tres estados, uno sin estado, un sub-ítem y un grupo vacío */
const base = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, {
    title: "Pedidos del mes",
    icon: "📦",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        { id: "imp", name: "Importe", type: "number", numberFormat: "moneda" },
        {
          id: "est",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "facturado", color: "green" },
            { id: "o2", name: "a facturar", color: "orange" },
            { id: "o3", name: "enviado", color: "blue" },
            // una opción sin filas: no debe dibujar una cabecera vacía
            { id: "o4", name: "cancelado", color: "red" },
          ],
        },
      ],
      rows: [
        // el orden de las filas es a propósito el inverso al de las opciones
        { id: "r4", cells: { title: "Delta", est: null } },
        { id: "r3", cells: { title: "Gamma", est: "o1", imp: 54000 } },
        { id: "r5", cells: { title: "Épsilon", est: "o3" } },
        { id: "r1", cells: { title: "Alfa", est: "o1", imp: 288000 } },
        { id: "r2", cells: { title: "Beta", est: "o2", imp: 640000 } },
      ],
      view: "table",
      // sin agrupar al principio: primero se comprueba la tabla plana
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(id);
  return id;
});
await page.waitForTimeout(400);

/* ------------------------------------------------ 1. tabla sin agrupar */
console.log("\n[1] sin agrupar la tabla es plana");
check("las cinco filas están", (await page.locator("[data-row-id]").count()) === 5);
check("no hay cabeceras de grupo", (await page.locator("[data-grupo-tabla]").count()) === 0);
check(
  "el orden es el guardado (Delta primero)",
  (await page.locator("[data-row-id]").first().getAttribute("data-row-id")) === "r4",
);
check("el botón Agrupar está y no muestra propiedad activa", (await page.locator("[data-menu-agrupar-btn]").count()) === 1);
check("sin propiedad activa no hay etiqueta al lado", (await page.locator("[data-agrupar-activo]").count()) === 0);

/* ------------------------------------------------ 2. elegir el agrupado */
console.log("\n[2] elegir por qué agrupar");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
const opciones = await page
  .locator("[data-agrupar-prop]")
  .evaluateAll((n) => n.map((x) => x.getAttribute("data-agrupar-prop")));
check("el menú ofrece la columna de estado", opciones.includes("est"), JSON.stringify(opciones));
// desde 0.45.0 un número **sí** se agrupa (una sección por valor, informe #34);
// el título sigue sin ser agrupable
check("y NO ofrece el título (no se agrupa por título)", !opciones.includes("title"), JSON.stringify(opciones));
check("ofrece las dos columnas agrupables (estado y número)", opciones.length === 2, JSON.stringify(opciones));
await page.locator('[data-agrupar-prop="est"]').click();
await page.waitForTimeout(300);

/* ------------------------------------------------ 3. cabeceras */
console.log("\n[3] las secciones aparecen");
const cabeceras = await page
  .locator("[data-grupo-tabla]")
  .evaluateAll((n) => n.map((x) => x.getAttribute("data-grupo-tabla")));
check(
  "hay cuatro secciones: tres estados con filas y «sin estado»",
  cabeceras.length === 4,
  JSON.stringify(cabeceras),
);
check(
  "en el orden de las opciones, con «sin estado» al final",
  cabeceras.join(",") === "o1,o2,o3,none",
  JSON.stringify(cabeceras),
);
check(
  "la opción sin filas no dibuja cabecera",
  !cabeceras.includes("o4"),
  JSON.stringify(cabeceras),
);
const nombres = await page
  .locator("[data-grupo-nombre]")
  .evaluateAll((n) => n.map((x) => x.textContent));
check(
  "las cabeceras llevan el nombre de la opción",
  nombres.join("|") === "facturado|a facturar|enviado|Sin estado",
  JSON.stringify(nombres),
);
check("el botón muestra por qué agrupa", (await page.locator("[data-agrupar-activo]").innerText()) === "Estado");

/* ------------------------------------------------ 4. filas dentro de su grupo */
console.log("\n[4] las filas caen dentro de su sección");
const orden = await page.locator("[data-row-id]").evaluateAll((n) => n.map((x) => x.getAttribute("data-row-id")));
check(
  "las filas se reordenan por grupo (Gamma y Alfa juntas, sin estado al final)",
  orden.join(",") === "r3,r1,r2,r5,r4",
  JSON.stringify(orden),
);
const cuenta = await page.evaluate(() =>
  [...document.querySelectorAll("[data-grupo-tabla]")].map((c) => {
    let filas = 0;
    for (let n = c.nextElementSibling; n && !n.hasAttribute("data-grupo-tabla"); n = n.nextElementSibling) {
      if (n.hasAttribute("data-row-id")) filas++;
    }
    return [c.getAttribute("data-grupo-tabla"), c.textContent.match(/\d+/)?.[0], filas];
  }),
);
check(
  "el contador de cada cabecera coincide con sus filas (2, 1, 1, 1)",
  JSON.stringify(cuenta) === JSON.stringify([["o1", "2", 2], ["o2", "1", 1], ["o3", "1", 1], ["none", "1", 1]]),
  JSON.stringify(cuenta),
);

/* ------------------------------------------------ 5. plegar */
console.log("\n[5] plegar una sección");
const antes = await page.locator("[data-row-id]").count();
await page.locator('[data-grupo-toggle="o1"]').click();
await page.waitForTimeout(250);
const trasPlegar = await page.locator("[data-row-id]").count();
check("plegar esconde las filas de la sección", trasPlegar === antes - 2, `${antes} → ${trasPlegar}`);
check("la cabecera sigue a la vista", (await page.locator('[data-grupo-tabla="o1"]').count()) === 1);
check(
  "y avisa de que está plegada",
  (await page.locator('[data-grupo-toggle="o1"]').getAttribute("aria-expanded")) === "false",
);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), base);
await page.waitForTimeout(300);
check("tras recargar sigue plegada", (await page.locator('[data-row-id="r1"]').count()) === 0);
check("y la tabla sigue agrupada", (await page.locator("[data-grupo-tabla]").count()) === 4);
await page.locator('[data-grupo-toggle="o1"]').click();
await page.waitForTimeout(250);
check("desplegar la devuelve", (await page.locator("[data-row-id]").count()) === antes);

/* ------------------------------------------------ 6. alta dentro del grupo */
console.log("\n[6] «+» de la cabecera agrega en ese grupo");
await page.locator('[data-grupo-agregar="o2"]').click();
await page.waitForTimeout(300);
const nueva = await page.evaluate(() => {
  const p = Object.values(window.__nookStore.getState().pages).find((x) => x.title === "Pedidos del mes");
  const filas = p.database.rows;
  return { total: filas.length, estados: filas.filter((r) => r.cells.est === "o2").length };
});
check("la fila nueva existe", nueva.total === 6, JSON.stringify(nueva));
check("y ya viene con el estado del grupo (2 en «a facturar»)", nueva.estados === 2, JSON.stringify(nueva));
check(
  "la cabecera actualiza su contador",
  (await page.locator('[data-grupo-nombre="o2"]').evaluate((n) => n.parentElement.textContent)).includes("2"),
);

/* ------------------------------------------------ 7. sub-ítems con su padre */
console.log("\n[7] un sub-ítem no se separa de su padre");
const conHijo = await page.evaluate((id) => {
  const s = window.__nookStore.getState();
  // un sub-ítem de «Alfa», en el mismo grupo
  s.addRow(id, { title: "Alfa (detalle)", est: "o1" }, "r1");
  return true;
}, base);
check("se pudo crear el sub-ítem", conHijo);
await page.waitForTimeout(300);
const conSub = await page.locator("[data-row-id]").evaluateAll((n) =>
  n.map((x) => [x.getAttribute("data-row-id"), x.getAttribute("data-nivel")]),
);
const iPadre = conSub.findIndex((x) => x[0] === "r1");
const iHijo = conSub.findIndex((x) => x[1] === "1");
check(
  "el sub-ítem aparece justo después de su padre y dentro del grupo",
  iHijo === iPadre + 1,
  `padre ${iPadre} · hijo ${iHijo} · ${JSON.stringify(conSub)}`,
);
check(
  "y con nivel 1 (sigue sangrado)",
  conSub.some(([id, nivel]) => nivel === "1" && id !== "r1"),
  JSON.stringify(conSub),
);

/* ------------------------------------------------ 8. quitar el agrupado */
console.log("\n[8] volver a la tabla plana");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator("[data-agrupar-quitar]").click();
await page.waitForTimeout(300);
check("sin agrupar no quedan cabeceras", (await page.locator("[data-grupo-tabla]").count()) === 0);
check("y las filas vuelven a estar todas", (await page.locator("[data-row-id]").count()) === 7);
const gb = await page.evaluate(
  (id) => window.__nookStore.getState().pages[id].database.groupBy,
  base,
);
check("el guardado queda vacío (no se borra la clave)", gb === "", JSON.stringify(gb));

/* ------------------------------------------------ 9. el tablero no se rompe */
console.log("\n[9] el tablero sigue funcionando");
await page.evaluate((id) => {
  const s = window.__nookStore.getState();
  s.patchDatabase(id, { groupBy: "est" });
  s.setView(id, "board");
}, base);
await page.waitForTimeout(400);
check("el tablero dibuja sus columnas", (await page.locator("[data-board-columna]").count()) >= 3);
check("y sus tarjetas", (await page.locator("[data-board-card]").count()) === 7);
await page.evaluate((id) => window.__nookStore.getState().setView(id, "table"), base);
await page.waitForTimeout(300);

/* ------------------------------------------------ 10. celda vacía */
console.log("\n[10] una celda de número vacía no es un cero");
const vacia = await page.evaluate(() => {
  const celdas = [...document.querySelectorAll('[data-col="imp"]')];
  return celdas.map((c) => c.textContent?.trim() ?? "");
});
check(
  "ninguna celda muestra «$ 0,00»",
  !vacia.some((t) => t.includes("$ 0,00")),
  JSON.stringify(vacia.filter((t) => t.includes("0,00"))),
);
check(
  "las que tienen importe sí se formatean",
  vacia.some((t) => t.includes("288.000")),
  JSON.stringify(vacia.slice(0, 4)),
);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
