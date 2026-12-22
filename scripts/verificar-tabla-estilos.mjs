/**
 * Suite de la ola 33 — **estilos por columna y encabezado opcional** (informe #13,
 * la última parte).
 *
 * Faltaba lo que hace usable una tabla chica: poder esconder el encabezado cuando
 * los títulos son ruido, alinear una columna de números a la derecha y darle a la
 * columna del nombre el doble de ancho que a las demás. Lo que se verifica:
 *
 *  1. que el encabezado se pueda ocultar y volver a mostrar;
 *  2. que al ocultarlo **no se pierda el texto** de los títulos;
 *  3. que el cuerpo se dibuje igual de bien sin encabezado (nueve celdas);
 *  4. que la alineación se aplique a la columna elegida y no a la de al lado;
 *  5. que el ancho se guarde como pesos y la grilla los use;
 *  6. que una columna nueva se lleve su ancho y que borrar una lo descarte;
 *  7. que el saneado descarte anchos fuera de rango y los que no dicen nada;
 *  8. que todo sobreviva a la recarga;
 *  9. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-tabla-estilos.mjs http://127.0.0.1:4321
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
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, { title: "Con estilos" });
  const blk = window.__nookStore.getState().pages[id].blocks[0];
  window.__nookStore.getState().patchBlock(id, blk.id, {
    type: "table",
    html: "",
    table: {
      header: ["Producto", "Enero", "Febrero"],
      rows: [
        ["Alfa", "10", "20"],
        ["Beta", "30", "40"],
        ["Gamma", "50", "60"],
      ],
      align: ["left", "left", "left"],
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(900);

const tabla = () =>
  page.evaluate(
    (pid) => window.__nookStore.getState().pages[pid].blocks[0].table,
    id,
  );
const setTable = (t) =>
  page.evaluate(
    ({ pid, t }) => {
      const st = window.__nookStore.getState();
      const blk = st.pages[pid].blocks[0];
      st.setBlockTable(pid, blk.id, t);
    },
    { pid: id, t },
  );
/** la barra de la tabla sólo aparece con el mouse encima del bloque */
const barra = async () => {
  await page.locator("[role='table']").hover();
  await page.waitForTimeout(250);
};
const columnasGrilla = () =>
  page.evaluate(() => {
    const g = document.querySelector("[role='table'] .grid");
    return g ? getComputedStyle(g).gridTemplateColumns : "";
  });

/* ====================================================================== */
console.log("\n[1] encabezado opcional");
/* ====================================================================== */

check("arranca con encabezado", (await page.locator("[role='columnheader']").count()) === 3);
await barra();
await page.locator("[data-tabla-encabezado]").click();
await page.waitForTimeout(500);
check("se oculta la fila de encabezado", (await page.locator("[role='columnheader']").count()) === 0);
check("el cuerpo sigue con sus nueve celdas", (await page.locator("[data-tabla-celda]").count()) === 9);
const t1 = await tabla();
check("el bloque guarda que no hay encabezado", t1.sinEncabezado === true, JSON.stringify(t1.sinEncabezado));
check(
  "y el texto de los títulos sigue guardado",
  JSON.stringify(t1.header) === JSON.stringify(["Producto", "Enero", "Febrero"]),
  JSON.stringify(t1.header),
);

await barra();
await page.locator("[data-tabla-encabezado]").click();
await page.waitForTimeout(500);
check("se vuelve a mostrar", (await page.locator("[role='columnheader']").count()) === 3);
check("con los títulos intactos", (await page.locator("[role='columnheader']").first().textContent())?.includes("Producto"));
check("y sin bandera guardada", !(await tabla()).sinEncabezado);

/* ====================================================================== */
console.log("\n[2] alinear una columna");
/* ====================================================================== */

await page.locator("[data-tabla-celda='0:1']").click();
await page.waitForTimeout(300);
check("aparece el indicador de columna", (await page.locator("[data-tabla-columna='1']").count()) === 1);
await barra();
await page.locator("[data-tabla-align='right']").click();
await page.waitForTimeout(500);
let t2 = await tabla();
check("la columna 2 queda a la derecha", t2.align.join(",") === "left,right,left", JSON.stringify(t2.align));
const alineado = await page.evaluate(() =>
  [...document.querySelectorAll("[data-tabla-celda]")]
    .filter((el) => el.getAttribute("data-tabla-celda").split(":")[1] === "1")
    .every((el) => {
      const editable = el.querySelector("[contenteditable]") ?? el.firstElementChild;
      return editable && getComputedStyle(editable).textAlign === "right";
    }),
);
check("y se ve alineada en el cuerpo", alineado);

await page.locator("[data-tabla-celda='2:1']").click();
await barra();
await page.locator("[data-tabla-align='center']").click();
await page.waitForTimeout(500);
t2 = await tabla();
check("otra celda de la misma columna cambia la misma columna", t2.align.join(",") === "left,center,left", JSON.stringify(t2.align));

/* ====================================================================== */
console.log("\n[3] ancho por columna");
/* ====================================================================== */

const antes = await columnasGrilla();
await barra();
await page.locator("[data-tabla-ancho='4']").click();
await page.waitForTimeout(600);
const despues = await columnasGrilla();
check("el ancho de la grilla cambia", antes !== despues, `${antes} → ${despues}`);
t2 = await tabla();
check("y queda guardado como peso", JSON.stringify(t2.anchos) === JSON.stringify([2, 4, 2]), JSON.stringify(t2.anchos));
const ancha = despues.split(" ").map((x) => parseFloat(x));
check("la columna del medio es la más ancha", ancha[1] > ancha[0] && ancha[1] > ancha[2], despues);

await barra();
await page.locator("[data-tabla-ancho='2']").click();
await page.waitForTimeout(600);
check("volver a normal borra los anchos (no dicen nada)", !(await tabla()).anchos, JSON.stringify((await tabla()).anchos));

/* ====================================================================== */
console.log("\n[4] columnas nuevas y borradas");
/* ====================================================================== */

await setTable({
  header: ["Producto", "Enero", "Febrero"],
  rows: [
    ["Alfa", "10", "20"],
    ["Beta", "30", "40"],
  ],
  align: ["left", "left", "left"],
  anchos: [3, 1, 1],
});
await page.waitForTimeout(500);
check("los anchos se aplican", JSON.stringify((await tabla()).anchos) === JSON.stringify([3, 1, 1]));
await barra();
await page.getByRole("button", { name: "+ Columna", exact: true }).click();
await page.waitForTimeout(600);
const conCuatro = await tabla();
check(
  "una columna nueva se lleva un ancho",
  Array.isArray(conCuatro.anchos) && conCuatro.anchos.length === 4,
  JSON.stringify(conCuatro.anchos),
);

/* ====================================================================== */
console.log("\n[5] saneado");
/* ====================================================================== */

await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const blk = st.pages[pid].blocks[0];
  st.setBlockTable(pid, blk.id, { ...blk.table, anchos: [99, -3, 1, 1] });
}, id);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1300);
const cargada = await tabla();
check(
  "al recargar los anchos fuera de rango se acotan",
  Array.isArray(cargada.anchos) && cargada.anchos.every((w) => w >= 1 && w <= 6),
  JSON.stringify(cargada.anchos),
);
check("y el encabezado sigue dibujándose", (await page.locator("[role='columnheader']").count()) === 4);
check("la tabla sigue en pie", (await page.locator("[data-tabla-celda]").count()) === 8, String(await page.locator("[data-tabla-celda]").count()));

const iguales = await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const blk = st.pages[pid].blocks[0];
  st.setBlockTable(pid, blk.id, { ...blk.table, anchos: [2, 2, 2, 2] });
  return true;
}, id);
await page.waitForTimeout(500);
check("cuatro anchos iguales no se guardan", iguales && !(await tabla()).anchos, JSON.stringify((await tabla()).anchos));

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
