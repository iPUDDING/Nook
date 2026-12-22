/**
 * Verificación de la configuración por vista de la base de datos.
 *
 * **Contrato desde 0.42.0 (informe #32).** La configuración —filtro, orden,
 * agrupación, columnas ocultas, anchos— pertenece a la **vista con nombre**, no
 * al tipo de vista: una vista con nombre *es* un tipo con su configuración. Por
 * eso cambiar de pestaña (tabla ↔ board) ya **no** cambia el filtro: lo que
 * cambia es la forma de mirar la misma vista. Dos miradas distintas se tienen
 * creando dos vistas con nombre.
 *
 * Lo que puede fallar:
 *
 *  1. que el filtro puesto se aplique de verdad;
 *  2. que cambiar de tipo conserve el filtro y la agrupación de la vista;
 *  3. que una vista con nombre nueva arranque sin filtro y no toque a la otra;
 *  4. que al volver a la vista anterior esté todo como estaba (filtro y orden);
 *  5. que el buscador de la vista siga afectando a todas (es efímero, no config);
 *  6. que todo sobreviva a la recarga y la consola quede limpia.
 *
 * Uso: node scripts/verificar-vistas-config.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });

const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

const estado = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    const p = Object.values(st.pages).find((x) => x.database && !x.trashed);
    const db = p.database;
    return {
      id: p.id,
      view: db.view,
      filter: db.filter,
      sorts: db.sorts,
      groupBy: db.groupBy,
      guardadas: Object.keys(db.viewConfig ?? {}),
      filas: db.rows.length,
    };
  });

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

const inicial = await estado();
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(id, { filter: null, sorts: [] });
  st.setView(id, "table");
  st.selectPage(id);
}, inicial.id);
await page.waitForTimeout(600);

/** Opciones de estado del ejemplo, para filtrar de verdad. */
const opciones = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const db = st.pages[id].database;
  const prop = db.properties.find((p) => p.type === "status" || p.type === "select");
  return {
    prop: prop.id,
    opciones: prop.options.map((o) => ({
      id: o.id,
      usadas: db.rows.filter((r) => r.cells[prop.id] === o.id).length,
    })),
  };
}, inicial.id);
const conFilas = opciones.opciones.filter((o) => o.usadas > 0 && o.usadas < 8);

// ---------------------------------------------- 1. filtro sólo en la tabla
await page.evaluate(
  ({ id, prop, op }) => window.__nookStore.getState().patchDatabase(id, { filter: { propertyId: prop, optionId: op } }),
  { id: inicial.id, prop: opciones.prop, op: conFilas[0].id },
);
await page.waitForTimeout(500);
const enTabla = await page.evaluate(() => ({
  filas: document.querySelectorAll("[data-tabla-fila]").length,
  texto: (document.body.innerText.match(/(\d+) de (\d+) filas/) ?? []).slice(1).join("/"),
}));
enTabla.texto.startsWith(String(conFilas[0].usadas))
  ? ok("el filtro se aplica en la tabla", `${enTabla.texto}`)
  : mal("el filtro se aplica en la tabla", JSON.stringify(enTabla));

// -------------------------------- 2. cambiar de tipo conserva la configuración
await page.evaluate((id) => window.__nookStore.getState().setView(id, "board"), inicial.id);
await page.waitForTimeout(600);
const enBoard = await estado();
enBoard.filter?.optionId === conFilas[0].id
  ? ok("cambiar al board conserva el filtro de la vista", JSON.stringify(enBoard.filter))
  : mal("cambiar al board conserva el filtro de la vista", JSON.stringify(enBoard.filter));

// ------------------------- 3. una vista con nombre nueva arranca limpia
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(id, { groupBy: undefined });
  st.addVista(id, "Limpia");
}, inicial.id);
await page.waitForTimeout(600);
const enNueva = await estado();
enNueva.filter === null
  ? ok("una vista nueva arranca sin filtro")
  : mal("una vista nueva arranca sin filtro", JSON.stringify(enNueva.filter));
enNueva.sorts.length === 0
  ? ok("y sin orden")
  : mal("y sin orden", JSON.stringify(enNueva.sorts));

await page.evaluate(
  ({ id, prop, op }) => window.__nookStore.getState().patchDatabase(id, { filter: { propertyId: prop, optionId: op } }),
  { id: inicial.id, prop: opciones.prop, op: conFilas[conFilas.length - 1].id },
);
await page.waitForTimeout(500);
const filtroNueva = await estado();
filtroNueva.filter?.optionId === conFilas[conFilas.length - 1].id
  ? ok("y acepta su propio filtro")
  : mal("y acepta su propio filtro", JSON.stringify(filtroNueva.filter));

// ------------------- 4. al volver, la vista anterior está como la dejamos
const primera = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id].database;
  return db.vistas[0].id;
}, inicial.id);
await page.evaluate(({ id, vista }) => window.__nookStore.getState().setVistaActiva(id, vista), {
  id: inicial.id,
  vista: primera,
});
await page.waitForTimeout(600);
const volvio = await estado();
volvio.filter?.optionId === conFilas[0].id
  ? ok("volver a la primera vista recupera su filtro")
  : mal("volver a la primera vista recupera su filtro", JSON.stringify(volvio.filter));
volvio.view === "board"
  ? ok("y su tipo (board)")
  : mal("y su tipo (board)", volvio.view);

// --------------------------------------------------------- 4b. orden por vista
await page.evaluate(
  ({ id, prop }) =>
    window.__nookStore.getState().patchDatabase(id, { sorts: [{ propertyId: prop, dir: "desc" }] }),
  { id: inicial.id, prop: opciones.prop },
);
await page.waitForTimeout(500);
await page.evaluate(({ id, vista }) => window.__nookStore.getState().setVistaActiva(id, vista), {
  id: inicial.id,
  vista: (await page.evaluate((id) => window.__nookStore.getState().pages[id].database.vistas[1].id, inicial.id)),
});
await page.waitForTimeout(600);
const enOtra = await estado();
enOtra.sorts.filter((x) => x.dir === "desc").length === 0
  ? ok("el orden de una vista no se arrastra a la otra")
  : mal("el orden de una vista no se arrastra a la otra", JSON.stringify(enOtra.sorts));

await page.evaluate(({ id, vista }) => window.__nookStore.getState().setVistaActiva(id, vista), {
  id: inicial.id,
  vista: primera,
});
await page.waitForTimeout(600);
const ordenVuelto = await estado();
ordenVuelto.sorts.length === 1 && ordenVuelto.sorts[0].dir === "desc"
  ? ok("y la primera conserva su orden")
  : mal("y la primera conserva su orden", JSON.stringify(ordenVuelto.sorts));

// ------------------------------------- 5. el buscador no es configuración
const buscador = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setView(id, "table");
  return true;
}, inicial.id);
await page.waitForTimeout(500);
const caja = page.locator('input[placeholder*="Buscar"], input[aria-label*="Buscar"]').first();
if (buscador && (await caja.count()) > 0) {
  await caja.fill("zzzznoexiste2");
  await page.waitForTimeout(400);
  const vacio = await page.evaluate(() => (document.body.innerText.match(/(\d+) de (\d+) filas/) ?? []).slice(1).join("/"));
  await caja.fill("");
  await page.waitForTimeout(300);
  const limpio = await page.evaluate(() => (document.body.innerText.match(/(\d+) de (\d+) filas/) ?? []).slice(1).join("/"));
  vacio.startsWith("0") && !limpio.startsWith("0")
    ? ok("el buscador filtra sin tocar el filtro guardado", `${vacio} → ${limpio}`)
    : mal("el buscador filtra sin tocar el filtro guardado", `${vacio} → ${limpio}`);
} else {
  mal("el buscador filtra sin tocar el filtro guardado", "no se encontró el campo");
}

// ---------------------------------------------- 6. persistencia y consola
const antesRecarga = await estado();
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("[data-view-bar], [data-block-id]", { timeout: 20000 });
await page.waitForTimeout(600);
const trasRecarga = await estado();
trasRecarga.filter?.optionId === antesRecarga.filter?.optionId && trasRecarga.sorts.length === antesRecarga.sorts.length
  ? ok("cada vista conserva su configuración tras recargar", `vista ${trasRecarga.view}`)
  : mal("cada vista conserva su configuración tras recargar", JSON.stringify({ antesRecarga, trasRecarga }));

errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
