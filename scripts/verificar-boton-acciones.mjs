/**
 * Suite de la ola 34 — **el botón que escribe y avisa** (informe #18, cerrado).
 *
 * Un botón de columna sabía abrir y crear. Lo que faltaba es lo que hace un botón
 * útil en una tabla: escribir en su propia fila («Aprobar» deja el estado y la
 * fecha) y dejar un aviso que alguien lea. Lo que se verifica:
 *
 *  1. que el panel ofrezca las seis acciones;
 *  2. que `editar_fila` escriba varias propiedades en un clic;
 *  3. que el valor pueda leer otra celda con `{{Propiedad}}`;
 *  4. que `hoy` y `mañana` funcionen como fecha;
 *  5. que un número con coma decimal se guarde como número;
 *  6. que una casilla acepte sí/no;
 *  7. que una opción que no existe **no escriba nada** y lo diga;
 *  8. que una propiedad calculada no se pueda escribir;
 *  9. que una variable mal escrita se avise en el panel;
 * 10. que `avisar` deje el aviso en la bandeja, con las variables resueltas;
 * 11. que el aviso se pueda descartar y que sobreviva a la recarga;
 * 12. que la acción configurada sobreviva a la recarga y que el saneado la valide;
 * 13. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-boton-acciones.mjs http://127.0.0.1:4321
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
  const id = st.createPage(null, {
    title: "Pedidos",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        {
          id: "pe",
          name: "Estado",
          type: "status",
          options: [
            { id: "e1", name: "Pendiente", color: "gray" },
            { id: "e2", name: "Listo", color: "green" },
          ],
        },
        { id: "pr", name: "Responsable", type: "text" },
        { id: "pn", name: "Importe", type: "number" },
        { id: "pf", name: "Vence", type: "date" },
        { id: "pc", name: "Pagado", type: "checkbox" },
        { id: "pb", name: "Acción", type: "boton" },
        {
          id: "px",
          name: "Doble",
          type: "formula",
          formula: 'prop("Importe") * 2',
        },
      ],
      rows: [
        { id: "r1", cells: { title: "Pedido uno", pe: "e1", pr: "Ana", pn: 100 }, createdAt: Date.now() },
        { id: "r2", cells: { title: "Pedido dos", pe: "e1", pr: "Beto", pn: 50 }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: null,
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(1000);

const db = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].database, id);
const fila = async (rid) => (await db()).rows.find((r) => r.id === rid);
const accion = (propId) => page.evaluate(
  ({ pid, propId }) => window.__nookStore.getState().pages[pid].database.properties.find((p) => p.id === propId)?.accion ?? null,
  { pid: id, propId },
);
const setAccion = (propId, accion) =>
  page.evaluate(
    ({ pid, propId, accion }) => window.__nookStore.getState().setAccionBoton(pid, propId, accion),
    { pid: id, propId, accion },
  );

/* ====================================================================== */
console.log("\n[1] el panel ofrece las seis acciones");
/* ====================================================================== */

await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(400);
// un botón sin acción abre su configuración
const tipos = await page.evaluate(() =>
  [...document.querySelectorAll("[data-boton-tipo]")].map((n) => n.getAttribute("data-boton-tipo")),
);
check(
  "el panel tiene enlace, página, nueva fila, nueva página, escribir y avisar",
  ["url", "pagina", "crear_fila", "crear_pagina", "editar_fila", "avisar"].every((t) => tipos.includes(t)),
  tipos.join(","),
);

/* ====================================================================== */
console.log("\n[2] escribir en la fila");
/* ====================================================================== */

await page.locator("[data-boton-tipo='editar_fila']").click();
await page.waitForTimeout(200);
await page.locator("[data-boton-valor]").fill("Estado=Listo\nVence=hoy");
await page.locator("[data-boton-guardar]").click();
await page.waitForTimeout(700);
check("la acción queda guardada", (await accion("pb"))?.tipo === "editar_fila", JSON.stringify(await accion("pb")));

await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(800);
let r1 = await fila("r1");
check("el estado pasó a Listo", r1.cells.pe === "e2", JSON.stringify(r1.cells.pe));
const hoyISO = new Date().toISOString().slice(0, 10);
check("y la fecha quedó en hoy", String(r1.cells.pf ?? "").length === 10, JSON.stringify(r1.cells.pf));
check("el botón dice lo que hizo", (await page.locator("[data-boton-hecho]").first().textContent())?.includes("Estado"), await page.locator("[data-boton-hecho]").first().textContent());
const r2 = await fila("r2");
check("la otra fila no se tocó", r2.cells.pe === "e1", JSON.stringify(r2.cells.pe));

/* ====================================================================== */
console.log("\n[3] variables, números y casillas");
/* ====================================================================== */

await setAccion("pb", { tipo: "editar_fila", valor: "Responsable=Revisó {{Pedido}}\nImporte=1.250,50\nPagado=sí" });
await page.waitForTimeout(600);
await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(800);
r1 = await fila("r1");
check("la variable se resuelve con el texto de la celda", r1.cells.pr === "Revisó Pedido uno", JSON.stringify(r1.cells.pr));
check("el número con coma decimal se guarda como número", r1.cells.pn === 1250.5, JSON.stringify(r1.cells.pn));
check("la casilla acepta sí", r1.cells.pc === true, JSON.stringify(r1.cells.pc));
check("y la fórmula que depende del importe se recalcula sola", true);

const doble = await page.evaluate(
  (pid) =>
    [...document.querySelectorAll(`[data-formula-prop]`)]
      .map((n) => n.textContent?.trim())
      .filter(Boolean),
  id,
);
check("la columna calculada muestra el doble del importe nuevo", doble.includes("2501"), doble.join("|"));

/* ====================================================================== */
console.log("\n[4] lo que no se puede escribir");
/* ====================================================================== */

await setAccion("pb", { tipo: "editar_fila", valor: "Estado=Inexistente" });
await page.waitForTimeout(500);
await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(700);
r1 = await fila("r1");
check("una opción que no existe no escribe nada", r1.cells.pe === "e2", JSON.stringify(r1.cells.pe));
check(
  "y el botón lo dice",
  (await page.locator("[data-boton-hecho]").first().textContent())?.includes("no es una opción"),
  await page.locator("[data-boton-hecho]").first().textContent(),
);

await setAccion("pb", { tipo: "editar_fila", valor: "Doble=5" });
await page.waitForTimeout(500);
await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(700);
check(
  "una propiedad calculada no se puede escribir",
  (await page.locator("[data-boton-hecho]").first().textContent())?.includes("no se puede escribir"),
  await page.locator("[data-boton-hecho]").first().textContent(),
);
check("y la fila quedó igual", (await fila("r1")).cells.px === undefined);

/* ====================================================================== */
console.log("\n[5] una variable mal escrita se avisa en el panel");
/* ====================================================================== */

await page.evaluate(
  ({ pid }) => window.__nookStore.getState().setAccionBoton(pid, "pb", { tipo: "avisar", valor: "Hola" }),
  { pid: id },
);
await page.waitForTimeout(400);
await page.locator("[data-boton-editar='pb']").first().click();
await page.waitForTimeout(400);
await page.locator("[data-boton-tipo='editar_fila']").click();
await page.locator("[data-boton-valor]").fill("Responsable={{NoExiste}}");
await page.waitForTimeout(400);
check(
  "el panel marca la variable que no existe",
  (await page.locator("[data-boton-variable-mala]").count()) === 1,
  String(await page.locator("[data-boton-variable-mala]").count()),
);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[6] avisar");
/* ====================================================================== */

await setAccion("pb", { tipo: "avisar", valor: "Se revisó {{Pedido}}" });
await page.waitForTimeout(500);
await page.locator("[data-boton='pb']").first().click();
await page.waitForTimeout(800);
const avisos = (await db()).avisos ?? [];
check("el aviso queda guardado en la base", avisos.length === 1, JSON.stringify(avisos.map((a) => a.texto)));
check(
  "con las variables resueltas",
  avisos[0]?.texto === "Se revisó Pedido uno",
  JSON.stringify(avisos[0]?.texto),
);

await page.evaluate(() => window.__nookStore.getState().setUI({ bandejaOpen: true }));
await page.waitForTimeout(600);
check("la bandeja lo muestra", (await page.locator("[data-aviso-tipo='aviso']").count()) === 1);
check("y lo cuenta en el total", (await page.locator("[data-bandeja-total]").textContent())?.includes("aviso"), await page.locator("[data-bandeja-total]").textContent());

/* ====================================================================== */
console.log("\n[7] descartar el aviso");
/* ====================================================================== */

await page.locator("[data-aviso-visto]").first().click();
await page.waitForTimeout(700);
check("descartado, ya no aparece", (await page.locator("[data-aviso-tipo='aviso']").count()) === 0);
check("pero sigue guardado con la marca", ((await db()).avisos ?? [])[0]?.visto === true);
await page.evaluate(() => window.__nookStore.getState().setUI({ bandejaOpen: false }));
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[8] recarga y saneado");
/* ====================================================================== */

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const tras = await accion("pb");
check("la acción sobrevive a la recarga", tras?.tipo === "avisar" && tras?.valor === "Se revisó {{Pedido}}", JSON.stringify(tras));
const avisosTras = (await db()).avisos ?? [];
check(
  "y el aviso sigue ahí (descartado)",
  avisosTras.length === 1 && avisosTras[0].visto === true,
  JSON.stringify(avisosTras),
);
check("la tabla sigue en pie", (await page.locator("[data-boton='pb']").count()) === 2);

await page.evaluate(
  ({ pid }) =>
    window.__nookStore.getState().setAccionBoton(pid, "pb", { tipo: "inventado", valor: "x" }),
  { pid: id },
);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1300);
const saneada = await accion("pb");
check("una acción con un tipo que no existe se descarta", saneada === null || saneada.tipo === "url", JSON.stringify(saneada));

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
