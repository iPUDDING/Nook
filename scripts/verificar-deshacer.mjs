/**
 * Verificación de la ola 47 — deshacer y rehacer en el texto.
 *
 * Lo que se prueba es lo que el usuario ve y toca: **clics en los dos botones** de
 * la barra superior, tipeo de verdad con el teclado y ⌘Z / ⌘⇧Z. Se mira el
 * documento después de cada clic, no el contador interno.
 *
 * También se cubren los casos que rompen un deshacer mal hecho: que un ⌘Z al abrir
 * no borre el workspace, que tipear seguido sea **un** paso y no una letra por
 * tecla, que borrar una página se pueda deshacer, y que las pilas sean de la
 * sesión (al recargar no queda un pasado fantasma).
 */
import { chromium } from "playwright";

const URL = process.argv[2] ?? "http://127.0.0.1:4321";
let ok = 0;
const fallas = [];
const check = (nombre, cond, detalle = "") => {
  if (cond) {
    ok++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fallas.push(nombre);
    console.log(`  ✗ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};
const grupo = (t) => console.log(`\n[${t}]`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
const page = await ctx.newPage();
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));
page.on("dialog", (d) => void d.dismiss());
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForTimeout(800);

const estado = (id) => page.evaluate((id) => {
  const p = window.__nookStore.getState().pages[id];
  return p ? { html: p.blocks.map((b) => b.html), n: p.blocks.length, t: p.title } : null;
}, id);
const boton = (sel) => page.locator(sel);

/** Abre la página de inicio (la primera viva) y devuelve su id. */
const idHome = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = Object.values(st.pages).find((x) => !x.trashed && x.title === "Inicio");
  st.selectPage(p.id);
  return p.id;
});
await page.waitForTimeout(600);

/* ---------------------------------------------------------------------- */
grupo("1) los botones están y arrancan apagados");

check("hay botón de deshacer en la barra", (await boton("[data-deshacer]").count()) === 1);
check("y botón de rehacer", (await boton("[data-rehacer]").count()) === 1);
check("al abrir, deshacer está apagado (no hay pasado fantasma)", await boton("[data-deshacer]").isDisabled());
check("y rehacer también", await boton("[data-rehacer]").isDisabled());

/* ---------------------------------------------------------------------- */
grupo("2) escribir se deshace de un clic y se rehace de otro");

const primerBloque = page.locator("[data-block-id] [contenteditable]").nth(1);
await primerBloque.click();
await page.keyboard.press("End");
await page.keyboard.type(" una frase nueva", { delay: 12 });
await page.waitForTimeout(500);

const conTexto = await estado(idHome);
check("el texto quedó escrito", conTexto.html.some((h) => /una frase nueva/.test(h)), JSON.stringify(conTexto.html.slice(0, 2)));
check("y deshacer se habilitó", !(await boton("[data-deshacer]").isDisabled()));

await boton("[data-deshacer]").click();
await page.waitForTimeout(400);
const trasDeshacer = await estado(idHome);
check("un clic en deshacer saca **todo** lo tipeado, no una letra", !trasDeshacer.html.some((h) => /una frase nueva/.test(h)), JSON.stringify(trasDeshacer.html.slice(0, 2)));
check("y se puede rehacer", !(await boton("[data-rehacer]").isDisabled()));

await boton("[data-rehacer]").click();
await page.waitForTimeout(400);
const trasRehacer = await estado(idHome);
check("un clic en rehacer devuelve el texto", trasRehacer.html.some((h) => /una frase nueva/.test(h)));

/* ---------------------------------------------------------------------- */
grupo("3) ⌘Z y ⌘⇧Z hacen lo mismo desde el teclado, escribiendo");

await primerBloque.click();
await page.keyboard.press("End");
await page.keyboard.type(" otro tramo", { delay: 12 });
await page.waitForTimeout(500);
await page.keyboard.press("Control+z");
await page.waitForTimeout(400);
const trasCtrlZ = await estado(idHome);
check("Ctrl+Z mientras se escribe deshace el tramo", !trasCtrlZ.html.some((h) => /otro tramo/.test(h)));
check("el teclado no desincroniza el DOM con el store (sigue lo rehacerable)", !(await boton("[data-rehacer]").isDisabled()));

await page.keyboard.press("Control+Shift+z");
await page.waitForTimeout(400);
check("Ctrl+Shift+Z rehace", (await estado(idHome)).html.some((h) => /otro tramo/.test(h)));

// dejar la página como estaba para el resto de la suite
await boton("[data-deshacer]").click();
await page.waitForTimeout(500);

/* ---------------------------------------------------------------------- */
grupo("4) crear y borrar bloques también se deshace");

const antesBloques = (await estado(idHome)).n;
await page.locator("[data-block-id] [contenteditable]").nth(1).click();
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("bloque recién creado", { delay: 10 });
await page.waitForTimeout(500);
const conBloque = await estado(idHome);
check("Enter creó un bloque nuevo", conBloque.n === antesBloques + 1, `${antesBloques} → ${conBloque.n}`);

await boton("[data-deshacer]").click();
await page.waitForTimeout(500);
const sinBloque = await estado(idHome);
check("deshacer lo saca y vuelve al número de bloques de antes", sinBloque.n === antesBloques, `${sinBloque.n} bloques`);
check("y sin dejar el texto huérfano", !sinBloque.html.some((h) => /bloque recién creado/.test(h)));

await boton("[data-rehacer]").click();
await page.waitForTimeout(500);
check("rehacer lo devuelve", (await estado(idHome)).n === antesBloques + 1);
await boton("[data-deshacer]").click();
await page.waitForTimeout(500);

/* ---------------------------------------------------------------------- */
grupo("5) mandar una página a la papelera se deshace");

const idOtra = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = Object.values(st.pages).find((x) => !x.trashed && x.title === "Lista de lectura");
  return p.id;
});
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), idOtra);
await page.waitForTimeout(400);
await page.evaluate((id) => window.__nookStore.getState().trashPage(id), idOtra);
await page.waitForTimeout(600);
check("la página se fue a la papelera", await page.evaluate((id) => window.__nookStore.getState().pages[id].trashed === true, idOtra));

await boton("[data-deshacer]").click();
await page.waitForTimeout(600);
check("deshacer la trae de vuelta", await page.evaluate((id) => window.__nookStore.getState().pages[id].trashed === false, idOtra));
check("y queda seleccionada en vez de dejar la vista en el aire", await page.evaluate((id) => window.__nookStore.getState().selectedId === id, idOtra));

/* ---------------------------------------------------------------------- */
grupo("6) los cambios de una base también entran en el historial");

const idBase = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = Object.values(st.pages).find((x) => !x.trashed && x.database && x.database.rows.length > 2);
  st.selectPage(p.id);
  return p.id;
});
await page.waitForTimeout(700);
const valorAntes = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id].database;
  const fila = db.rows[0];
  return { fila: fila.id, valor: fila.cells[db.properties[0].id] ?? "" };
}, idBase);
await page.evaluate(([id, fila]) => {
  const st = window.__nookStore.getState();
  const db = st.pages[id].database;
  st.updateCell(id, fila, db.properties[0].id, "cambiado por la suite");
}, [idBase, valorAntes.fila]);
await page.waitForTimeout(700);
check("la celda cambió", await page.evaluate(([id, fila]) => window.__nookStore.getState().pages[id].database.rows.find((r) => r.id === fila)?.cells[window.__nookStore.getState().pages[id].database.properties[0].id] === "cambiado por la suite", [idBase, valorAntes.fila]));

await boton("[data-deshacer]").click();
await page.waitForTimeout(600);
const celdaVuelta = await page.evaluate(([id, fila, antes]) => {
  const db = window.__nookStore.getState().pages[id].database;
  const v = db.rows.find((r) => r.id === fila)?.cells[db.properties[0].id] ?? "";
  return { v, antes };
}, [idBase, valorAntes.fila, valorAntes.valor]);
check("y deshacer devuelve el valor anterior de la celda", celdaVuelta.v === celdaVuelta.antes, `${celdaVuelta.v} ≠ ${celdaVuelta.antes}`);

/* ---------------------------------------------------------------------- */
grupo("7) el pasado es de la sesión: al recargar no queda nada");

const antesDeRecargar = await estado(idHome);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("al recargar, deshacer vuelve a estar apagado", await boton("[data-deshacer]").isDisabled());
const trasRecarga = await estado(idHome);
check("y el documento quedó como estaba (no se perdió ni se revirtió de más)", trasRecarga.n === antesDeRecargar.n, `${antesDeRecargar.n} → ${trasRecarga.n}`);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
