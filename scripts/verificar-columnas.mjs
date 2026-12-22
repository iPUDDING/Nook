/**
 * Suite de la ola 37 — **columnas en la página** (informe #2).
 *
 * Un bloque sólo podía estar arriba o abajo de otro; al costado, no. Lo que se
 * verifica:
 *
 *  1. que el botón «al costado» exista a partir del segundo bloque;
 *  2. que dos bloques queden **en la misma altura** y uno al lado del otro;
 *  3. que el ancho se reparta (dos columnas ≈ mitad cada una);
 *  4. que el texto de cada columna siga siendo editable;
 *  5. que se pueda sumar un tercer bloque a la misma fila;
 *  6. que un bloque de otra fila no se mezcle;
 *  7. que sacar un bloque de la fila lo devuelva al ancho completo;
 *  8. que sacarlo cuando quedan dos **disuelva** la fila (nadie queda con ancho raro);
 *  9. que el saneado corte una fila de un solo bloque y una de más de cuatro;
 * 10. que la fila sobreviva a la recarga;
 * 11. que una tabla dentro de una columna se dibuje;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-columnas.mjs http://127.0.0.1:4321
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
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, { title: "Con columnas" });
  const st2 = window.__nookStore.getState();
  const primero = st2.pages[id].blocks[0];
  st2.patchBlock(id, primero.id, { type: "paragraph", html: "Columna izquierda" });
  st2.insertBlock(id, primero.id, { id: "blk-b", type: "paragraph", html: "Columna derecha", indent: 0 });
  window.__nookStore.getState().insertBlock(id, "blk-b", {
    id: "blk-c",
    type: "paragraph",
    html: "Tercer bloque abajo",
    indent: 0,
  });
  window.__nookStore.getState().selectPage(id);
  return { id, primero: primero.id, segundo: "blk-b", tercero: "blk-c" };
});
await page.waitForTimeout(1000);

const bloques = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].blocks, id.id);
const caja = async (blockId) =>
  page.evaluate((bid) => {
    const el = document.querySelector(`[data-block-id='${bid}']`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  }, blockId);
const hover = async (blockId) => {
  await page.locator(`[data-block-id='${blockId}']`).hover();
  await page.waitForTimeout(250);
};

/* ====================================================================== */
console.log("\n[1] el botón y el primer par de columnas");
/* ====================================================================== */

check("el primer bloque no ofrece el botón (no hay anterior)", (await page.locator(`[data-bloque-costado='${id.primero}']`).count()) === 0);
check("el segundo sí", (await page.locator(`[data-bloque-costado='${id.segundo}']`).count()) === 1);

const antesIzq = await caja(id.primero);
const antesDer = await caja(id.segundo);
check("antes están uno arriba del otro", antesDer.y > antesIzq.y, `${antesIzq.y} / ${antesDer.y}`);

await hover(id.segundo);
await page.locator(`[data-bloque-costado='${id.segundo}']`).click({ force: true });
await page.waitForTimeout(700);

const izq = await caja(id.primero);
const der = await caja(id.segundo);
check("quedan a la misma altura", Math.abs(izq.y - der.y) <= 2, `${izq.y} / ${der.y}`);
check("uno a la izquierda del otro", der.x > izq.x, `${izq.x} / ${der.x}`);
check("cada uno ocupa cerca de la mitad", Math.abs(izq.w - der.w) <= 4 && izq.w < antesIzq.w * 0.75, `${izq.w} vs ${der.w} (antes ${antesIzq.w})`);
check("el bloque de abajo sigue abajo", (await caja(id.tercero)).y > izq.y);

const grupos = (await bloques()).map((b) => b.grupo ?? null);
check("los dos comparten grupo en el documento", !!grupos[0] && grupos[0] === grupos[1], JSON.stringify(grupos));
check("y el tercero no", grupos[2] === null, JSON.stringify(grupos));

/* ====================================================================== */
console.log("\n[2] cada columna se sigue editando");
/* ====================================================================== */

await page.locator(`[data-block-id='${id.segundo}'] [contenteditable]`).click();
await page.keyboard.press("End");
await page.keyboard.type(" y algo más");
await page.waitForTimeout(600);
const texto = await page.evaluate(
  (pid) => window.__nookStore.getState().pages[pid].blocks.find((b) => b.id === "blk-b")?.html ?? "",
  id.id,
);
check("escribir en la columna derecha guarda en su bloque", texto.includes("algo más"), texto);
check("y la izquierda no cambió", (await bloques())[0].html.includes("Columna izquierda"));

/* ====================================================================== */
console.log("\n[3] tres columnas");
/* ====================================================================== */

await hover(id.tercero);
await page.locator(`[data-bloque-costado='${id.tercero}']`).click({ force: true });
await page.waitForTimeout(700);
const tres = [await caja(id.primero), await caja(id.segundo), await caja(id.tercero)];
check("las tres quedan a la misma altura", tres.every((c) => Math.abs(c.y - tres[0].y) <= 2), JSON.stringify(tres.map((c) => c.y)));
check("con anchos parecidos", Math.max(...tres.map((c) => c.w)) - Math.min(...tres.map((c) => c.w)) <= 4, JSON.stringify(tres.map((c) => c.w)));
check("y más angostas que con dos", tres[0].w < izq.w, `${tres[0].w} < ${izq.w}`);

/* ====================================================================== */
console.log("\n[4] cuarta columna y límite");
/* ====================================================================== */

await page.evaluate(({ pid }) => {
  const st = window.__nookStore.getState();
  st.insertBlock(pid, "blk-c", { id: "blk-d", type: "paragraph", html: "Cuarta", indent: 0 });
  st.insertBlock(pid, "blk-d", { id: "blk-e", type: "paragraph", html: "Quinta", indent: 0 });
}, { pid: id.id });
await page.waitForTimeout(700);
for (const bid of ["blk-d", "blk-e"]) {
  await hover(bid);
  await page.locator(`[data-bloque-costado='${bid}']`).click({ force: true });
  await page.waitForTimeout(500);
}
const cuatro = (await bloques()).filter((b) => b.grupo);
check("la fila se corta en cuatro bloques", cuatro.length === 4, `${cuatro.length} con grupo`);
const quinta = (await bloques()).find((b) => b.id === "blk-e");
check("el quinto queda fuera de la fila", !quinta.grupo, JSON.stringify(quinta.grupo));

/* ====================================================================== */
console.log("\n[5] sacar un bloque de la fila");
/* ====================================================================== */

await hover("blk-d");
await page.locator(`[data-bloque-costado='blk-d']`).click({ force: true });
await page.waitForTimeout(700);
const sinD = (await bloques()).find((b) => b.id === "blk-d");
check("el bloque sale de la fila", !sinD.grupo);
check("y vuelve al ancho completo", (await caja("blk-d")).w > 300, String((await caja("blk-d")).w));
check("los otros tres siguen en fila", (await bloques()).filter((b) => b.grupo).length === 3);

/* ====================================================================== */
console.log("\n[6] disolver una fila de dos");
/* ====================================================================== */

await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const bloques = st.pages[pid].blocks;
  st.patchBlock(pid, bloques[0].id, { grupo: "colx" });
  st.patchBlock(pid, bloques[1].id, { grupo: "colx" });
}, id.id);
await page.waitForTimeout(600);
await hover(id.segundo);
await page.locator(`[data-bloque-costado='${id.segundo}']`).click();
await page.waitForTimeout(700);
const disuelta = (await bloques()).filter((b) => b.grupo === "colx");
check("al sacar uno de dos, la fila se disuelve", disuelta.length === 0, JSON.stringify(disuelta.map((b) => b.id)));
check("y el otro vuelve al ancho completo", (await caja(id.primero)).w > 300, String((await caja(id.primero)).w));

/* ======================================================================== */
console.log("\n[7] saneado al cargar");
/* ======================================================================== */

await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const b = st.pages[pid].blocks;
  // una fila de uno solo y una de cinco, a mano
  st.patchBlock(pid, b[0].id, { grupo: "col1" });
  for (let i = 1; i <= 5; i += 1) {
    if (b[i]) st.patchBlock(pid, b[i].id, { grupo: "col2" });
  }
}, id.id);
await page.waitForTimeout(500);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const tras = await bloques();
check("una fila de un solo bloque se descarta al cargar", !tras[0].grupo, JSON.stringify(tras[0].grupo));
check("una fila de cinco deja cuatro", tras.filter((b) => b.grupo === "col2").length === 4, String(tras.filter((b) => b.grupo === "col2").length));
check("los bloques siguen todos", tras.length === 5, String(tras.length));

/* ====================================================================== */
console.log("\n[8] una tabla dentro de una columna");
/* ====================================================================== */

await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const b = st.pages[pid].blocks;
  st.patchBlock(pid, b[0].id, { grupo: "colz" });
  st.patchBlock(pid, b[1].id, {
    type: "table",
    grupo: "colz",
    html: "",
    table: { header: ["a", "b"], rows: [["1", "2"]] },
  });
}, id.id);
await page.waitForTimeout(900);
check("la tabla se dibuja en su columna", (await page.locator(`[data-block-id='${tras[1].id}'] [role='table']`).count()) === 1);
const dosColumnas = await page.evaluate(
  ({ a, b }) => {
    const ca = document.querySelector(`[data-block-id='${a}']`).getBoundingClientRect();
    const cb = document.querySelector(`[data-block-id='${b}']`).getBoundingClientRect();
    return { mismaAltura: Math.abs(ca.y - cb.y) <= 2, w: Math.round(ca.width) };
  },
  { a: tras[0].id, b: tras[1].id },
);
check("y las dos columnas se mantienen alineadas", dosColumnas.mismaAltura, JSON.stringify(dosColumnas));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1300);
const colz = (await bloques()).filter((b) => b.grupo === "colz");
check("las columnas sobreviven a la recarga", colz.length === 2, JSON.stringify(colz.map((b) => b.id)));

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
