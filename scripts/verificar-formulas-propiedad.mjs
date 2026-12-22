/**
 * Verificación de las fórmulas como propiedad (informe #17).
 *
 * Una columna calculada **no guarda nada**: se evalúa al leer con las otras
 * propiedades de la fila. Lo que puede romperse sin que se note en una captura:
 *
 *  1. que se pueda crear una propiedad «Fórmula» desde el menú;
 *  2. que `prop("Precio") * prop("Cantidad")` calcule por fila;
 *  3. que el valor **no** se guarde en la celda (si se guarda, miente);
 *  4. que al cambiar una celda de la que depende, el resultado cambie sin tocar nada;
 *  5. que `if(...)` y `concat(...)` funcionen con textos;
 *  6. que una selección se compare por el **nombre** de la opción, no por su id;
 *  7. que `days(today(), prop("Vence"))` devuelva un número de días;
 *  8. que una fórmula rota muestre `#` y el mensaje, sin romper la tabla;
 *  9. que `eval` no esté en juego: `alert(1)` no se ejecuta como código;
 * 10. que el editor avise del error mientras se escribe y guarde al corregir;
 * 11. que la columna calculada no se pida en el formulario de alta de fila;
 * 12. que todo sobreviva a la recarga;
 * 13. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-formulas-propiedad.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});
page.on("dialog", async (d) => {
  errores.push(`dialog: ${d.message()}`);
  await d.dismiss();
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

/* --- la base: precios, cantidades, estado y una fecha -------------------- */
const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Pedidos",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        { id: "pp", name: "Precio", type: "number" },
        { id: "pc", name: "Cantidad", type: "number" },
        {
          id: "pe",
          name: "Estado",
          type: "status",
          options: [
            { id: "e1", name: "Pendiente", color: "gray" },
            { id: "e2", name: "Terminado", color: "green" },
          ],
        },
        { id: "pv", name: "Vence", type: "date" },
      ],
      rows: [
        { id: "r1", cells: { title: "Uno", pp: 100, pc: 3, pe: "e2", pv: "2026-12-01" }, createdAt: Date.now() },
        { id: "r2", cells: { title: "Dos", pp: 50, pc: 2, pe: "e1" }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: "pe",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(900);

const props = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].database.properties, id);
const fila = (rid) =>
  page.evaluate(({ pid, rid }) => window.__nookStore.getState().pages[pid].database.rows.find((r) => r.id === rid), {
    pid: id,
    rid,
  });
/**
 * Valor visible de la columna calculada, **por fila**.
 *
 * Se lee junto al `data-row-id` del `<tr>` y no por posición: la tabla puede
 * estar agrupada (cabeceras `[data-grupo-tabla]`) y entonces las filas no vienen
 * en el orden del almacén. Leer por índice hacía que la prueba midiera la fila
 * equivocada y la fórmula «fallara» sin estar rota.
 */
const valores = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-row-id]")].map((tr) => ({
      row: tr.getAttribute("data-row-id"),
      texto: tr.querySelector("[data-formula-valor]")?.textContent?.trim() ?? "",
    })),
  );
/** el texto de una fila concreta dentro de una lista de `valores`/`columna` */
const valorEn = (lista, rid) => lista.find((x) => x.row === rid)?.texto ?? "";
/** valores de **una** columna calculada (por id), por fila */
const columna = (propId) =>
  page.evaluate(
    (id) =>
      [...document.querySelectorAll("[data-row-id]")].map((tr) => ({
        row: tr.getAttribute("data-row-id"),
        texto: tr.querySelector(`[data-formula-prop="${id}"]`)?.textContent?.trim() ?? "",
      })),
    propId,
  );

/* ====================================================================== */
/* 1. crear la propiedad desde el menú                                   */
/* ====================================================================== */
console.log("· crear");
await page.locator("[data-props-btn], [data-prop-menu]").first().click().catch(() => {});
await page.waitForTimeout(400);
const hayMenu = await page.evaluate(() => !!document.querySelector("[data-prop-nueva]"));
if (hayMenu) {
  await page.locator("[data-prop-nueva]").click();
  await page.waitForTimeout(300);
  await page.locator("[data-prop-nombre]").fill("Total");
  await page.locator("[data-prop-tipo]").selectOption("formula");
  await page.locator("[data-prop-crear]").click();
  await page.waitForTimeout(600);
}
let ps = await props();
const propFormula = ps.find((p) => p.name === "Total");
propFormula?.type === "formula"
  ? ok("se puede crear una propiedad «Fórmula» desde el menú", propFormula.id)
  : mal("se puede crear una propiedad «Fórmula» desde el menú", JSON.stringify(ps.map((p) => `${p.name}:${p.type}`)));

/* ====================================================================== */
/* 2-4. calcular, no guardar, recalcular                                */
/* ====================================================================== */
console.log("· calcular");
const fid = propFormula?.id ?? "propX";
await page.evaluate(
  ({ pid, fid }) => window.__nookStore.getState().setFormula(pid, fid, 'prop("Precio") * prop("Cantidad")'),
  { pid: id, fid },
);
await page.waitForTimeout(800);
let vs = await valores();
valorEn(vs, "r1") === "300" && valorEn(vs, "r2") === "100"
  ? ok("la fórmula calcula por fila", `r1 → 300 · r2 → 100`)
  : mal("la fórmula calcula por fila", JSON.stringify(vs));
const guardado = await fila("r1");
!("props" in guardado.cells) && !Object.values(guardado.cells).includes(300)
  ? ok("el resultado no se guarda en la celda")
  : mal("el resultado no se guarda en la celda", JSON.stringify(guardado.cells));

await page.evaluate(
  ({ pid, rid }) => window.__nookStore.getState().updateCell(pid, rid, "pc", 10),
  { pid: id, rid: "r2" },
);
await page.waitForTimeout(800);
vs = await valores();
valorEn(vs, "r2") === "500"
  ? ok("al cambiar una celda dependiente, el resultado se actualiza solo", `cantidad 10 → ${valorEn(vs, "r2")}`)
  : mal("al cambiar una celda dependiente, el resultado se actualiza solo", vs.join(" · "));
const sinCelda = (await fila("r2")).cells.props ?? null;
sinCelda === null ? ok("y sigue sin escribirse en la fila") : mal("y sigue sin escribirse en la fila", String(sinCelda));

/* ====================================================================== */
/* 5-6. textos y selección por nombre                                   */
/* ====================================================================== */
console.log("· textos");
await page.evaluate(({ pid, fid }) => {
  const st = window.__nookStore.getState();
  st.addProperty(pid, "Etiqueta", "formula");
  const nueva = window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === "Etiqueta");
  st.setFormula(pid, nueva.id, 'if(prop("Estado") = "Terminado", concat(prop("Pedido"), " listo"), "pendiente")');
}, { pid: id, fid });
await page.waitForTimeout(900);
vs = await page.evaluate(() =>
  [...document.querySelectorAll("[data-formula-valor]")].map((n) => n.textContent?.trim() ?? ""),
);
// las filas muestran [Total, Etiqueta] en orden de columnas
vs.includes("Uno listo") && vs.includes("pendiente")
  ? ok("`if` con `concat` funciona y compara la selección por nombre (no por id)", vs.join(" · "))
  : mal("`if` con `concat` funciona y compara la selección por nombre", vs.join(" · "));

/* ====================================================================== */
/* 7. fechas                                                            */
/* ====================================================================== */
await page.evaluate(({ pid }) => {
  const st = window.__nookStore.getState();
  st.addProperty(pid, "Días", "formula");
  const nueva = window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === "Días");
  st.setFormula(pid, nueva.id, 'days(today(), prop("Vence"))');
}, { pid: id });
await page.waitForTimeout(900);
const idDias = await page.evaluate(
  (pid) => window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === "Días")?.id ?? "",
  id,
);
const dias = await columna(idDias);
// la primera fila que tenga fecha: la tabla puede venir agrupada
// una fila puede no tener fecha (y entonces la fórmula avisa): se busca la que sí
const numeroDias = dias.find((d) => /^-?\d+$/.test(d.texto))?.texto ?? "";
/^-?\d+$/.test(numeroDias) && Math.abs(Number(numeroDias)) > 1
  ? ok("`days(today(), prop(\"Vence\"))` devuelve un número de días", `${numeroDias} días`)
  : mal("days() devuelve un número de días", JSON.stringify(dias));

/* ====================================================================== */
/* 8-9. errores y seguridad                                            */
/* ====================================================================== */
console.log("· errores");
await page.evaluate(({ pid }) => {
  const st = window.__nookStore.getState();
  st.addProperty(pid, "Rota", "formula");
  const nueva = window.__nookStore.getState().pages[pid].database.properties.find((p) => p.name === "Rota");
  st.setFormula(pid, nueva.id, 'prop("NoExiste") + 1');
}, { pid: id });
await page.waitForTimeout(900);
const rota = await page.evaluate(() =>
  [...document.querySelectorAll("[data-formula-valor]")].map((n) => ({ texto: n.textContent?.trim() ?? "", titulo: n.getAttribute("title") ?? "" })),
);
// la columna «Días» también puede tener su propio `#`, así que se busca el error
// concreto de esta fórmula rota y no «el primer error de la tabla»
const conError = rota.find((r) => /No hay ninguna propiedad/.test(r.texto + r.titulo));
conError && /No hay ninguna propiedad/.test(conError.texto + conError.titulo)
  ? ok("una fórmula rota muestra `#` y el motivo, sin romper la tabla", conError.texto.slice(0, 50))
  : mal("una fórmula rota muestra `#` y el motivo", JSON.stringify(rota.filter((r) => r.texto.startsWith("#"))));
const tablaViva = await page.evaluate(() => document.querySelectorAll("[data-row-id]").length);
tablaViva >= 2 ? ok("la tabla sigue en pie", `${tablaViva} filas`) : mal("la tabla sigue en pie", String(tablaViva));

// `alert(1)` no es una fórmula: tiene que fallar como error, no ejecutarse
await page.evaluate(({ pid, rid }) => {
  const st = window.__nookStore.getState();
  const rota = st.pages[pid].database.properties.find((p) => p.name === "Rota");
  st.setFormula(pid, rota.id, "alert(1)");
}, { pid: id });
await page.waitForTimeout(700);
const alerta = await page.evaluate(() =>
  [...document.querySelectorAll("[data-formula-valor]")].map((n) => n.textContent?.trim() ?? ""),
);
alerta.some((t) => /#No existe la función/.test(t)) && !errores.some((e) => e.startsWith("dialog"))
  ? ok("`alert(1)` no se ejecuta: se trata como función inexistente")
  : mal("`alert(1)` no se ejecuta", JSON.stringify({ alerta: alerta.slice(-2), errores }));

/* ====================================================================== */
/* 10. el editor                                                         */
/* ====================================================================== */
console.log("· editor");
await page.locator(`[data-prop-formula="${fid}"]`).first().click({ force: true });
await page.waitForTimeout(600);
const editorAbierto = await page.evaluate(() => !!document.querySelector("[data-formula-editor]"));
editorAbierto ? ok("el editor de fórmula se abre desde la propiedad") : mal("el editor de fórmula se abre desde la propiedad");
await page.locator("[data-formula-input]").fill('prop("Precio") +');
await page.waitForTimeout(600);
(await page.evaluate(() => !!document.querySelector("[data-formula-error]")))
  ? ok("el editor avisa del error mientras se escribe")
  : mal("el editor avisa del error mientras se escribe");
await page.locator("[data-formula-input]").fill('prop("Precio") * 2');
await page.waitForTimeout(500);
const prueba = await page.evaluate(() => document.querySelector("[data-formula-prueba]")?.textContent ?? "");
/200/.test(prueba) ? ok("con la fórmula corregida, la prueba muestra el resultado", prueba.trim()) : mal("la prueba muestra el resultado", prueba);
await page.locator("[data-formula-guardar]").click();
await page.waitForTimeout(800);
const totalCol = await columna(fid);
valorEn(totalCol, "r1") === "200" && valorEn(totalCol, "r2") === "100"
  ? ok("guardar aplica la fórmula nueva", `r1 → 200 · r2 → 100`)
  : mal("guardar aplica la fórmula nueva", JSON.stringify(totalCol));

/* ====================================================================== */
/* 11. no se pide en el formulario                                      */
/* ====================================================================== */
// el formulario es una **vista** de la base, no un diálogo: se cambia la vista
const enFormulario = await page.evaluate((pid) => {
  window.__nookStore.getState().setView(pid, "form");
  return true;
}, id);
await page.waitForTimeout(800);
const camposForm = await page.evaluate(() =>
  [...document.querySelectorAll("[data-form-campo]")].map((n) => n.getAttribute("data-form-campo")),
);
const idsFormula = await page.evaluate((pid) =>
  window.__nookStore
    .getState()
    .pages[pid].database.properties.filter((p) => p.type === "formula")
    .map((p) => p.id),
  id,
);
enFormulario && idsFormula.length > 0 && !idsFormula.some((f) => camposForm.includes(f))
  ? ok("la columna calculada no se pide en el formulario de alta de fila", `${camposForm.length} campos`)
  : mal("la columna calculada no se pide en el formulario", JSON.stringify({ camposForm, idsFormula }));
await page.evaluate((pid) => window.__nookStore.getState().setView(pid, "table"), id);
await page.waitForTimeout(300);

/* ====================================================================== */
/* 12. recarga                                                          */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1700);
const tras = await page.evaluate((pid) => {
  const db = window.__nookStore.getState().pages[pid].database;
  const total = db.properties.find((p) => p.name === "Total");
  return {
    formula: total?.formula ?? "",
    tipo: total?.type ?? "",
    guardado: JSON.stringify(db.rows[0].cells).includes("200"),
    enTabla: [...document.querySelectorAll(`[data-formula-prop="${total?.id}"]`)].map((n) => n.textContent?.trim() ?? ""),
  };
}, id);
tras.tipo === "formula" && tras.formula.includes("prop(\"Precio\")") && !tras.guardado && tras.enTabla.includes("200")
  ? ok("tras la recarga se conserva la fórmula y se recalcula", tras.formula)
  : mal("tras la recarga se conserva la fórmula y se recalcula", JSON.stringify(tras));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
