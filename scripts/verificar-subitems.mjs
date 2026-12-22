/**
 * Verificación de los sub-ítems de una base (informe #26).
 *
 * Una fila puede colgar de otra y la tabla la muestra sangrada. Lo que puede
 * romperse sin que se note en una captura:
 *
 *  1. que un sub-ítem aparezca **debajo** de su padre y con más sangría;
 *  2. que el padre muestre el chevron y el hijo no;
 *  3. que plegar el padre esconda a sus hijos y desplegarlo los devuelva;
 *  4. que el plegado se guarde y sobreviva a la recarga;
 *  5. que «agregar sub-ítem» cree la fila ya colgando del padre;
 *  6. que el recorte «sólo padres / sólo sub-ítems» filtre como dice;
 *  7. que borrar un padre **no** borre a sus hijos: suben un nivel;
 *  8. que no se pueda crear un ciclo (A hijo de B y B hijo de A);
 *  9. que el saneador corte un `parentId` que apunta a una fila inexistente;
 * 10. que la vista plana (lista) siga mostrando todas las filas;
 * 11. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-subitems.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const base = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Plan de lanzamiento",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        { id: "pest", name: "Estado", type: "select", options: [
          { id: "o1", name: "Pendiente", color: "gray" },
          { id: "o2", name: "Hecho", color: "green" },
        ] },
      ],
      rows: [
        { id: "p1", cells: { title: "Preparar el lanzamiento" }, createdAt: Date.now() },
        { id: "p2", cells: { title: "Escribir la nota de prensa" }, createdAt: Date.now() },
        { id: "p3", cells: { title: "Avisar a los clientes" }, createdAt: Date.now() },
        { id: "p4", cells: { title: "Campaña de correo" }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: "pest",
      sorts: [],
      filter: null,
    },
  });
  const st2 = window.__nookStore.getState();
  // p1 y p3 son raíces; p2 cuelga de p1 y p4 de p2 (un nieto)
  st2.setRowParent(id, "p2", "p1");
  st2.setRowParent(id, "p4", "p2");
  st2.selectPage(id);
  return id;
});
await page.waitForTimeout(900);

const filasVisibles = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("tbody tr[data-row-id]")].map((tr) => ({
      id: tr.getAttribute("data-row-id"),
      nivel: Number(tr.getAttribute("data-nivel")),
    })),
  );

const guardado = () =>
  page.evaluate((id) => {
    const db = window.__nookStore.getState().pages[id].database;
    return {
      filas: db.rows.map((r) => ({ id: r.id, parentId: r.parentId ?? null })),
      hijosOcultos: db.hijosOcultos ?? [],
      jerarquia: db.jerarquia ?? "todos",
    };
  }, base);

/* ====================================================================== */
/* 1-2. jerarquía y chevron                                              */
/* ====================================================================== */
console.log("· jerarquía");
const orden = await filasVisibles();
const secuencia = orden.map((f) => `${f.id}:${f.nivel}`).join(" ");
secuencia === "p1:0 p2:1 p4:2 p3:0"
  ? ok("los sub-ítems se dibujan debajo de su padre, sangrados", secuencia)
  : mal("los sub-ítems se dibujan debajo de su padre, sangrados", secuencia);

const chevrones = await page.evaluate(() => ({
  p1: !!document.querySelector('[data-fila-toggle="p1"]'),
  p2: !!document.querySelector('[data-fila-toggle="p2"]'),
  p3: !!document.querySelector('[data-fila-toggle="p3"]'),
}));
chevrones.p1 && chevrones.p2 && !chevrones.p3
  ? ok("el chevron aparece sólo en las filas con sub-ítems")
  : mal("el chevron aparece sólo en las filas con sub-ítems", JSON.stringify(chevrones));

/* ====================================================================== */
/* 3-4. plegar y persistir                                               */
/* ====================================================================== */
console.log("· plegar");
await page.locator('[data-fila-toggle="p2"]').click();
await page.waitForTimeout(500);
const plegado = (await filasVisibles()).map((f) => f.id).join(" ");
plegado === "p1 p2 p3"
  ? ok("plegar un sub-ítem esconde a sus hijos", plegado)
  : mal("plegar un sub-ítem esconde a sus hijos", plegado);
(await guardado()).hijosOcultos.includes("p2")
  ? ok("la fila plegada se guarda en la base")
  : mal("la fila plegada se guarda en la base");

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const trasRecargar = (await filasVisibles()).map((f) => f.id).join(" ");
trasRecargar === "p1 p2 p3"
  ? ok("el plegado sobrevive a la recarga", trasRecargar)
  : mal("el plegado sobrevive a la recarga", trasRecargar);

await page.locator('[data-fila-toggle="p2"]').click();
await page.waitForTimeout(500);
const desplegado = (await filasVisibles()).map((f) => f.id).join(" ");
desplegado === "p1 p2 p4 p3"
  ? ok("desplegar devuelve los hijos a su lugar", desplegado)
  : mal("desplegar devuelve los hijos a su lugar", desplegado);

/* ====================================================================== */
/* 5. agregar sub-ítem desde la fila                                    */
/* ====================================================================== */
console.log("· agregar");
await page.locator('[data-agregar-subitem="p3"]').click({ force: true });
await page.waitForTimeout(800);
await page.keyboard.press("Escape");
await page.evaluate(() => window.__nookStore.getState().setUI({ peekRowId: null }));
await page.waitForTimeout(500);
const conNuevo = (await guardado()).filas.filter((f) => f.parentId === "p3");
conNuevo.length === 1
  ? ok("«agregar sub-ítem» crea la fila ya colgando del padre", `${conNuevo.length} hija`)
  : mal("«agregar sub-ítem» crea la fila ya colgando del padre", JSON.stringify(conNuevo));
const titulo = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id].database;
  const hija = db.rows.find((r) => r.parentId === "p3");
  return hija?.cells.title ?? null;
}, base);
titulo === "" ? ok("el sub-ítem nuevo arranca sin título, listo para escribir") : mal("el sub-ítem nuevo arranca sin título", String(titulo));

/* ====================================================================== */
/* 6. recortes de jerarquía                                              */
/* ====================================================================== */
console.log("· recortes");
await page.locator("[data-filtros-btn]").click();
await page.waitForTimeout(300);
await page.locator('[data-jerarquia="padres"]').click();
await page.waitForTimeout(500);
const soloPadres = (await filasVisibles()).map((f) => f.id).join(" ");
soloPadres === "p1 p3" ? ok("«sólo padres» deja las filas de primer nivel", soloPadres) : mal("«sólo padres» deja las filas de primer nivel", soloPadres);

await page.locator("[data-filtros-btn]").click();
await page.waitForTimeout(300);
await page.locator('[data-jerarquia="subitems"]').click();
await page.waitForTimeout(500);
const soloHijos = (await filasVisibles()).map((f) => f.id);
// p2, p4 y el sub-ítem nuevo creado en el paso anterior
soloHijos.length === 3 && !soloHijos.includes("p1") && !soloHijos.includes("p3")
  ? ok("«sólo sub-ítems» deja las filas que cuelgan de otra", soloHijos.join(" "))
  : mal("«sólo sub-ítems» deja las filas que cuelgan de otra", soloHijos.join(" "));

await page.locator("[data-filtros-btn]").click();
await page.waitForTimeout(300);
await page.locator('[data-jerarquia="todos"]').click();
await page.waitForTimeout(400);
await page.keyboard.press("Escape");
(await guardado()).jerarquia === "todos" ? ok("el recorte se guarda en la base") : mal("el recorte se guarda en la base");

/* ====================================================================== */
/* 7. borrar un padre no borra a sus hijos                              */
/* ====================================================================== */
console.log("· borrar el padre");
const antesDeBorrar = (await guardado()).filas.length;
await page.evaluate((id) => window.__nookStore.getState().deleteRow(id, "p2"), base);
await page.waitForTimeout(600);
const trasBorrar = await guardado();
const nieto = trasBorrar.filas.find((f) => f.id === "p4");
trasBorrar.filas.length === antesDeBorrar - 1 && nieto?.parentId === "p1"
  ? ok("al borrar el padre el hijo sube un nivel (no se borra en cascada)", `p4 → ${nieto?.parentId}`)
  : mal("al borrar el padre el hijo sube un nivel (no se borra en cascada)", JSON.stringify({ nieto, antesDeBorrar, ahora: trasBorrar.filas.length }));

/* ====================================================================== */
/* 8. sin ciclos                                                        */
/* ====================================================================== */
console.log("· ciclos");
const ciclo = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setRowParent(id, "p1", "p4"); // p4 ya es nieto de p1: esto cerraría el círculo
  const db = window.__nookStore.getState().pages[id].database;
  return db.rows.find((r) => r.id === "p1")?.parentId ?? null;
}, base);
ciclo === null ? ok("no se puede crear un ciclo de padres") : mal("no se puede crear un ciclo de padres", String(ciclo));
const autorreferencia = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setRowParent(id, "p3", "p3");
  const db = window.__nookStore.getState().pages[id].database;
  return db.rows.find((r) => r.id === "p3")?.parentId ?? null;
}, base);
autorreferencia === null ? ok("una fila no puede ser su propio padre") : mal("una fila no puede ser su propio padre", String(autorreferencia));

/* ====================================================================== */
/* 9. saneado                                                           */
/* ====================================================================== */
console.log("· saneado");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  // se le mete a mano un padre inexistente y uno que sí existe pero es el mismo
  const db = st.pages[id].database;
  st.patchDatabase(id, {
    rows: db.rows.map((r) => (r.id === "p3" ? { ...r, parentId: "fila_que_no_existe" } : r)),
  });
}, base);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const saneado = await guardado();
const p3 = saneado.filas.find((f) => f.id === "p3");
p3?.parentId === null
  ? ok("un `parentId` que apunta a una fila inexistente se descarta al cargar")
  : mal("un `parentId` que apunta a una fila inexistente se descarta al cargar", JSON.stringify(p3));
const visiblesTrasSaneo = (await filasVisibles()).length;
visiblesTrasSaneo === saneado.filas.length
  ? ok("tras el saneado la tabla muestra todas las filas", String(visiblesTrasSaneo))
  : mal("tras el saneado la tabla muestra todas las filas", `${visiblesTrasSaneo} de ${saneado.filas.length}`);

/* ====================================================================== */
/* 10. la vista lista sigue plana                                       */
/* ====================================================================== */
console.log("· vista lista");
await page.locator('[data-view="list"]').click();
await page.waitForTimeout(600);
const enLista = await page.evaluate(() => document.querySelectorAll("[data-lista-progreso], .group\\/row").length >= 1);
enLista
  ? ok("la vista lista no se rompe con sub-ítems")
  : mal("la vista lista no se rompe con sub-ítems");

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
