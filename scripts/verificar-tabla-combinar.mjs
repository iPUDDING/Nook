/**
 * Suite de la ola 30 — **combinar celdas** de una tabla (informe #13).
 *
 * Una tabla de documento podía tener filas y columnas, pero no una celda que
 * ocupe dos. Lo que se verifica:
 *
 *  1. que combinar 2×2 deje tres celdas menos y guarde el rectángulo;
 *  2. que la celda combinada ocupe de verdad dos columnas y dos filas;
 *  3. que el texto siga en la celda de origen y las tapadas no se puedan editar;
 *  4. que separar devuelva la grilla completa;
 *  5. que se pueda combinar en una sola fila y en una sola columna;
 *  6. que borrar una columna o una fila deje las combinaciones coherentes;
 *  7. que sobreviva a la recarga y que el saneado recorte lo que se sale;
 *  8. que dos combinaciones que se pisan no rompan el dibujado.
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

const tabla = () =>
  page.evaluate(() => {
    const s = window.__nookStore.getState();
    const p = Object.values(s.pages).find((x) => x.title === "Con tabla");
    return p.blocks[0].table;
  });

const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, { title: "Con tabla" });
  const st = window.__nookStore.getState();
  const blk = st.pages[id].blocks[0];
  st.patchBlock(id, blk.id, {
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
  st.selectPage(id);
  return { id };
});
await page.waitForTimeout(700);

const celdas = () => page.locator("[data-tabla-celda]").count();

/* ====================================================================== */
console.log("\n[1] combinar cuatro celdas en una");
check("la tabla arranca con nueve celdas de cuerpo", (await celdas()) === 9, String(await celdas()));
await page.locator("[data-tabla-celda='0:0']").click();
await page.locator("[data-tabla-celda='1:1']").click({ modifiers: ["Shift"] });
await page.waitForTimeout(300);
await page.locator("[data-tabla-combinar]").click();
await page.waitForTimeout(500);
check("después de combinar quedan seis", (await celdas()) === 6, String(await celdas()));
const t1 = await tabla();
check("y el bloque guarda el rectángulo", JSON.stringify(t1.merges) === JSON.stringify([{ r: 0, c: 0, w: 2, h: 2 }]), JSON.stringify(t1.merges));
check("el texto de la celda que queda es el de la esquina", t1.rows[0][0] === "Alfa");
check("y dice cuántas hay combinadas", (await page.locator("[data-tabla-combinadas]").innerText()).includes("1 combinada"));

const estilo = await page.locator("[data-tabla-celda='0:0']").evaluate((el) => ({
  col: getComputedStyle(el).gridColumn,
  row: getComputedStyle(el).gridRow,
}));
check("la celda combinada ocupa dos columnas", /span 2/.test(estilo.col), JSON.stringify(estilo));
check("y dos filas", /span 2/.test(estilo.row), JSON.stringify(estilo));
check("las celdas tapadas no se dibujan", (await page.locator("[data-tabla-celda='0:1']").count()) === 0);

/* el texto escrito en la combinada se guarda en el origen */
await page.locator("[data-tabla-celda='0:0'] [data-cell]").click();
await page.keyboard.type(" Alfa SA");
await page.waitForTimeout(300);
const t2 = await tabla();
check("escribir en la combinada guarda en el origen", t2.rows[0][0].includes("Alfa SA"), t2.rows[0][0]);
check("y no toca las tapadas", t2.rows[0][1] === "10" && t2.rows[0][2] === "20", JSON.stringify(t2.rows[0]));

/* ====================================================================== */
console.log("\n[2] separar");
await page.locator("[data-tabla-celda='0:0']").click();
await page.waitForTimeout(250);
await page.locator("[data-tabla-separar]").click();
await page.waitForTimeout(500);
check("separar devuelve las nueve celdas", (await celdas()) === 9, String(await celdas()));
check("y el bloque queda sin combinaciones", !(await tabla()).merges, JSON.stringify((await tabla()).merges));

/* ====================================================================== */
console.log("\n[3] combinar en una fila y en una columna");
// dos combinaciones que no se tocan: una fila de dos celdas y una columna de tres
await page.locator("[data-tabla-celda='1:0']").click();
await page.locator("[data-tabla-celda='1:1']").click({ modifiers: ["Shift"] });
await page.waitForTimeout(250);
await page.locator("[data-tabla-combinar]").click();
await page.waitForTimeout(400);
let t3 = await tabla();
check("se puede combinar parte de una fila", JSON.stringify(t3.merges) === JSON.stringify([{ r: 1, c: 0, w: 2, h: 1 }]), JSON.stringify(t3.merges));
check("y se dibuja una celda menos", (await celdas()) === 8, String(await celdas()));

await page.locator("[data-tabla-celda='0:2']").click();
await page.locator("[data-tabla-celda='2:2']").click({ modifiers: ["Shift"] });
await page.waitForTimeout(250);
await page.locator("[data-tabla-combinar]").click();
await page.waitForTimeout(400);
t3 = await tabla();
check(
  "y toda una columna, sin tocar la combinación de al lado",
  t3.merges.length === 2 && t3.merges.some((m) => m.w === 1 && m.h === 3) && t3.merges.some((m) => m.w === 2 && m.h === 1),
  JSON.stringify(t3.merges),
);
check("con dos celdas menos dibujadas", (await celdas()) === 6, String(await celdas()));

/* separar una combinación no toca la otra */
await page.locator("[data-tabla-celda='1:0']").click();
await page.waitForTimeout(250);
await page.locator("[data-tabla-separar]").click();
await page.waitForTimeout(400);
const t3b = await tabla();
check(
  "separar una combinación deja la otra en pie",
  !(t3b.merges ?? []).some((m) => m.r === 1) && (t3b.merges ?? []).some((m) => m.w === 1 && m.h === 3),
  JSON.stringify(t3b.merges),
);

/* ====================================================================== */
console.log("\n[4] borrar filas y columnas deja todo coherente");
// la combinación de la columna 3 se apoya en la columna «Febrero»: al borrarla, se va
await page.locator("text=− Columna").click();
await page.waitForTimeout(500);
const t4 = await tabla();
check("borrar la columna se lleva su combinación", !(t4.merges ?? []).some((m) => m.c + m.w > 2), JSON.stringify(t4.merges));
check("y la tabla sigue dibujándose", (await celdas()) > 0);

await page.locator("text=− Fila").click();
await page.waitForTimeout(500);
const t5 = await tabla();
check("borrar una fila no deja combinaciones colgando", (t5.merges ?? []).every((m) => m.r + m.h <= t5.rows.length), JSON.stringify({ merges: t5.merges, filas: t5.rows.length }));

/* ====================================================================== */
console.log("\n[5] recarga y saneado");
// una combinación nueva, para comprobar que se guarda de verdad
await page.locator("[data-tabla-celda='0:0']").click();
await page.locator("[data-tabla-celda='0:1']").click({ modifiers: ["Shift"] });
await page.waitForTimeout(250);
await page.locator("[data-tabla-combinar]").click();
await page.waitForTimeout(400);
const antesDeRecargar = await tabla();
check("queda una combinación antes de recargar", (antesDeRecargar.merges ?? []).length >= 1, JSON.stringify(antesDeRecargar.merges));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const p = Object.values(s.pages).find((x) => x.title === "Con tabla");
  s.selectPage(p.id);
});
await page.waitForTimeout(700);
const t6 = await tabla();
check("las combinaciones sobreviven a la recarga", (t6.merges ?? []).length >= 1, JSON.stringify(t6.merges));

// una combinación que se sale de la tabla se recorta al sanear
await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const p = Object.values(s.pages).find((x) => x.title === "Con tabla");
  const blk = p.blocks[0];
  s.patchBlock(p.id, blk.id, {
    table: { ...blk.table, merges: [{ r: 0, c: 0, w: 99, h: 99 }, { r: 0, c: 1, w: 2, h: 1 }, { r: 0, c: 0, w: 1, h: 1 }] },
  });
});
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const t7 = await tabla();
const filas = t7.rows.length;
const cols = t7.header.length;
check(
  "ninguna combinación se sale de la tabla después de sanear",
  (t7.merges ?? []).every((m) => m.r + m.h <= filas && m.c + m.w <= cols),
  JSON.stringify({ merges: t7.merges, filas, cols }),
);
check("y una de 1×1 no se guarda como combinación", !(t7.merges ?? []).some((m) => m.w === 1 && m.h === 1));
check("ni se dibuja dos veces la misma celda", (await page.locator("[data-tabla-celda='0:0']").count()) === 1);
check("la tabla se sigue dibujando", (await celdas()) > 0);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
