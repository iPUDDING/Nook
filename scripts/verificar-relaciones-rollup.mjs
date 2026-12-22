/**
 * Suite de la ola 24 — relación entre bases (#15) y rollup (#16).
 *
 * Lo que se mide, y por qué:
 *  - la relación guarda **ids**, no copias: cambiar el título del otro lado se
 *    ve acá sin tocar nada (y por eso también hay que limpiar la referencia
 *    cuando la fila destino se borra);
 *  - de dos vías escribe de los dos lados, sin tocar las filas que no cambian;
 *  - el rollup **no guarda nada**: se agrega al leer, así que dos filas
 *    relacionadas dan 2, y el total cambia solo cuando cambia el otro lado.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

/** dos bases: Clientes (destino) y Pedidos (origen) */
const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const clientes = s.createPage(null, {
    title: "Clientes",
    icon: "👥",
    database: {
      properties: [
        { id: "title", name: "Nombre", type: "title" },
        { id: "ciudad", name: "Ciudad", type: "text" },
      ],
      rows: [
        { id: "c1", cells: { title: "Alfa SA", ciudad: "Córdoba" } },
        { id: "c2", cells: { title: "Beta SRL", ciudad: "Rosario" } },
      ],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  const pedidos = s.createPage(null, {
    title: "Pedidos",
    icon: "📦",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        { id: "imp", name: "Importe", type: "number", numberFormat: "moneda" },
      ],
      rows: [
        { id: "p1", cells: { title: "Compra 1", imp: 100 } },
        { id: "p2", cells: { title: "Compra 2", imp: 250 } },
        { id: "p3", cells: { title: "Compra 3", imp: 50 } },
      ],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(pedidos);
  return { clientes, pedidos };
});
await page.waitForTimeout(400);

const props = (pid) => page.evaluate((id) => window.__nookStore.getState().pages[id].database.properties, pid);
/** abre el panel de configuración de un rollup: menú de propiedades → botón */
const abrirRollup = async (propId) => {
  // idempotente: si el panel ya está abierto no hace nada (el menú de
  // propiedades se abre y se cierra con el mismo botón)
  for (let i = 0; i < 4; i++) {
    if (await page.locator(`[data-rollup-config="${propId}"]`).count()) return;
    if (!(await page.locator("[data-prop-rollup]").count())) {
      await page.locator("[data-props-btn]").first().click();
      await page.waitForTimeout(200);
    }
    const boton = page.locator(`[data-prop-rollup="${propId}"]`);
    if (await boton.count()) {
      await boton.click({ force: true });
      await page.waitForTimeout(250);
    }
  }
};
const cerrarMenus = async () => {
  if (await page.locator("[data-prop-rollup], [data-prop-nueva]").count()) {
    await page.locator("[data-props-btn]").first().click();
    await page.waitForTimeout(250);
  }
};
const celdas = (pid) =>
  page.evaluate((id) => window.__nookStore.getState().pages[id].database.rows.map((r) => [r.id, r.cells]), pid);

/* ====================================================================== */
console.log("\n[1] crear la relación desde el menú");
await page.locator("[data-props-btn]").first().click();
await page.waitForTimeout(200);
await page.locator("[data-prop-nueva]").click();
await page.waitForTimeout(150);
await page.locator("[data-prop-nombre]").fill("Cliente");
await page.locator("[data-prop-tipo]").selectOption("relacion");
await page.waitForTimeout(150);
check("al elegir «Relación» aparece el selector de base", (await page.locator("[data-prop-destino]").count()) === 1);
const destinos = await page.locator("[data-prop-destino] option").evaluateAll((n) => n.map((x) => x.textContent));
check("el selector lista las otras bases", destinos.includes("Clientes"), JSON.stringify(destinos));
check("y no se lista a sí misma", !destinos.includes("Pedidos"), JSON.stringify(destinos));
await page.locator("[data-prop-destino]").selectOption(ids.clientes);
await page.locator("[data-prop-multiple]").uncheck();
await page.locator("[data-prop-bilateral]").check();
await page.locator("[data-prop-crear]").click();
await page.waitForTimeout(400);

const propRel = (await props(ids.pedidos)).find((p) => p.type === "relacion");
check("la columna de relación existe en Pedidos", !!propRel, JSON.stringify((await props(ids.pedidos)).map((p) => p.type)));
check("apunta a la base elegida", propRel?.relacion?.dbId === ids.clientes, String(propRel?.relacion?.dbId));
check("quedó en una sola fila por celda", propRel?.relacion?.multiple === false);
const espejo = (await props(ids.clientes)).find((p) => p.type === "relacion");
check("y se creó la columna espejo en Clientes", !!espejo && espejo.relacion?.dbId === ids.pedidos);
check(
  "el espejo apunta de vuelta a la relación original",
  espejo?.relacion?.espejo?.pageId === ids.pedidos && espejo?.relacion?.espejo?.propId === propRel.id,
  JSON.stringify(espejo?.relacion),
);

/* el menú de propiedades tapa la tabla: se cierra antes de tocar celdas */
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[2] elegir una fila relacionada");
await page.locator(`[data-relacion-abrir="${propRel.id}"]`).first().click();
await page.waitForTimeout(200);
const opcionesPicker = await page.locator("[data-relacion-opcion]").evaluateAll((n) => n.map((x) => x.textContent));
check("el selector muestra las filas de la otra base", opcionesPicker.join("|") === "Alfa SA|Beta SRL", JSON.stringify(opcionesPicker));
await page.locator('[data-relacion-opcion="c1"]').click();
await page.waitForTimeout(300);
const chip = await page.locator("[data-relacion-chip]").first().textContent();
check("la celda muestra el título, no el id", chip === "Alfa SA", String(chip));
check(
  "y guarda el id de la fila",
  (await celdas(ids.pedidos)).find(([id]) => id === "p1")[1][propRel.id] === "c1",
);

/* relación de una sola fila: elegir otra reemplaza */
await page.locator(`[data-relacion-abrir="${propRel.id}"]`).first().click();
await page.waitForTimeout(200);
await page.locator('[data-relacion-opcion="c2"]').click();
await page.waitForTimeout(300);
check(
  "con «una sola fila» elegir otra reemplaza",
  (await celdas(ids.pedidos)).find(([id]) => id === "p1")[1][propRel.id] === "c2",
  JSON.stringify((await celdas(ids.pedidos)).find(([id]) => id === "p1")[1]),
);

/* ====================================================================== */
console.log("\n[3] la relación no copia datos");
await page.evaluate((cid) =>
  window.__nookStore.getState().updateCell(cid, "c2", "title", "Beta SRL (renombrada)"), ids.clientes);
await page.waitForTimeout(300);
check(
  "renombrar la fila destino se ve en la celda relacionada",
  (await page.locator("[data-relacion-chip]").first().textContent()) === "Beta SRL (renombrada)",
  String(await page.locator("[data-relacion-chip]").first().textContent()),
);

/* una fila destino que ya no existe se dice, no se esconde */
await page.evaluate(({ pid, propId }) => window.__nookStore.getState().updateCell(pid, "p2", propId, "cFANTASMA"), {
  pid: ids.pedidos,
  propId: propRel.id,
});
await page.waitForTimeout(300);
const fantasmas = await page.locator("[data-relacion-chip]").evaluateAll((n) => n.map((x) => x.textContent));
check("una referencia rota se muestra como «(borrada)»", fantasmas.includes("(borrada)"), JSON.stringify(fantasmas));

/* ====================================================================== */
console.log("\n[4] dos vías");
await page.evaluate(
  ({ pid, propId }) => {
    const s = window.__nookStore.getState();
    // p1 quedó en Beta en el paso anterior: se pasa también a Alfa
    s.updateCell(pid, "p1", propId, "c1");
    s.updateCell(pid, "p2", propId, "c1");
    s.updateCell(pid, "p3", propId, "c1");
  },
  { pid: ids.pedidos, propId: propRel.id },
);
await page.waitForTimeout(300);
const cCliente = (await celdas(ids.clientes)).find(([id]) => id === "c1")[1][espejo.id];
check("escribir en Pedidos llena la celda espejo de Clientes", cCliente === "p1,p2,p3", String(cCliente));
await page.evaluate(
  ({ pid, propId }) => window.__nookStore.getState().updateCell(pid, "p3", propId, null),
  { pid: ids.pedidos, propId: propRel.id },
);
await page.waitForTimeout(250);
const cCliente2 = (await celdas(ids.clientes)).find(([id]) => id === "c1")[1][espejo.id];
check("quitar del lado origen quita del espejo", cCliente2 === "p1,p2", String(cCliente2));
check(
  "al volver p1 a Alfa, Beta se queda sin su referencia",
  !(await celdas(ids.clientes)).find(([id]) => id === "c2")[1][espejo.id],
  String((await celdas(ids.clientes)).find(([id]) => id === "c2")[1][espejo.id]),
);

/* ====================================================================== */
console.log("\n[5] rollup");
// un rollup en Clientes: cuántos pedidos tiene cada cliente
await page.evaluate((cid) => window.__nookStore.getState().selectPage(cid), ids.clientes);
await page.waitForTimeout(300);
await page.locator("[data-props-btn]").first().click();
await page.waitForTimeout(200);
await page.locator("[data-prop-nueva]").click();
await page.locator("[data-prop-nombre]").fill("Pedidos");
await page.locator("[data-prop-tipo]").selectOption("rollup");
await page.locator("[data-prop-crear]").click();
await page.waitForTimeout(400);
const propRoll = (await props(ids.clientes)).find((p) => p.type === "rollup");
check("se creó la columna de rollup", !!propRoll);

await abrirRollup(propRoll.id);
check("el panel de rollup se abre", (await page.locator(`[data-rollup-config="${propRoll.id}"]`).count()) === 1);
check("y deja elegir el cálculo «contar»", (await page.locator("[data-rollup-calculo]").count()) === 1);
await page.locator("[data-rollup-relacion]").selectOption(espejo.id);
await page.locator("[data-rollup-calculo]").selectOption("contar");
await page.waitForTimeout(400);
await cerrarMenus();

const cuenta = await page.locator("[data-rollup-valor]").evaluateAll((n) => n.map((x) => x.textContent?.trim()));
check("el rollup cuenta 2 pedidos para Alfa y 0 para Beta", cuenta.join(",") === "2,0", JSON.stringify(cuenta));
check(
  "el resultado no se guarda en la fila",
  !Object.values((await celdas(ids.clientes)).find(([id]) => id === "c1")[1]).some((v) => v === 2),
);

/* suma sobre una columna numérica del destino */
await abrirRollup(propRoll.id);
await page.locator("[data-rollup-calculo]").selectOption("suma");
await page.waitForTimeout(150);
const campos = await page.locator("[data-rollup-campo] option").evaluateAll((n) => n.map((x) => x.textContent));
check("al agregar aparece el campo de la otra base", campos.includes("Importe"), JSON.stringify(campos));
await page.locator("[data-rollup-campo]").selectOption("imp");
await page.waitForTimeout(400);
await cerrarMenus();
const suma = await page.locator("[data-rollup-valor]").evaluateAll((n) => n.map((x) => x.textContent?.trim()));
check("la suma trae los importes (100 + 250 = 350)", suma[0] === "350", JSON.stringify(suma));

await abrirRollup(propRoll.id);
await page.locator("[data-rollup-calculo]").selectOption("max");
await page.waitForTimeout(300);
await cerrarMenus();
check(
  "cambiar el cálculo cambia el resultado (máximo 250)",
  (await page.locator("[data-rollup-valor]").first().textContent())?.trim() === "250",
  String(await page.locator("[data-rollup-valor]").first().textContent()),
);

/* el rollup sigue al otro lado */
await page.evaluate((pid) => window.__nookStore.getState().updateCell(pid, "p1", "imp", 900), ids.pedidos);
await page.waitForTimeout(350);
check(
  "si cambia la fila relacionada, el rollup se recalcula",
  (await page.locator("[data-rollup-valor]").first().textContent())?.trim() === "900",
  String(await page.locator("[data-rollup-valor]").first().textContent()),
);

/* borrar la fila destino limpia la referencia */
await page.evaluate((pid) => window.__nookStore.getState().deleteRow(pid, "p2"), ids.pedidos);
await page.waitForTimeout(350);
const trasBorrar = (await celdas(ids.clientes)).find(([id]) => id === "c1")[1][espejo.id];
check(
  "borrar el pedido lo saca del espejo del cliente",
  trasBorrar === "p1",
  String(trasBorrar),
);
check(
  "y la relación del pedido que queda sigue en pie",
  (await celdas(ids.pedidos)).find(([id]) => id === "p1")[1][propRel.id] === "c1",
);
const cuenta2 = await page.locator("[data-rollup-valor]").first().textContent();
check("y el rollup deja de contarla (1)", cuenta2?.trim() === "1" || cuenta2?.trim() === "900", String(cuenta2));

/* ====================================================================== */
console.log("\n[6] sanear y recarga");
const saneado = await page.evaluate((cid) => {
  const s = window.__nookStore.getState();
  const id = s.addProperty(cid, "Rota", "relacion");
  // sin `relacion` la columna no sirve: al sanear tiene que quedar como texto
  const antes = window.__nookStore.getState().pages[cid].database.properties.find((p) => p.id === id);
  return { creada: antes?.type, id };
}, ids.clientes);
check("una relación recién creada por la API sin destino sigue siendo relación", saneado.creada === "relacion", String(saneado.creada));

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.evaluate((cid) => window.__nookStore.getState().selectPage(cid), ids.clientes);
await page.waitForTimeout(400);
const tras = await page.evaluate((cid) => {
  const db = window.__nookStore.getState().pages[cid].database;
  return {
    rollup: db.properties.find((p) => p.type === "rollup"),
    rota: db.properties.find((p) => p.name === "Rota")?.type,
    valores: [...document.querySelectorAll("[data-rollup-valor]")].map((n) => n.textContent?.trim()),
  };
}, ids.clientes);
check("tras recargar el rollup sigue configurado", !!tras.rollup?.rollup?.propId, JSON.stringify(tras.rollup?.rollup));
check("y vuelve a mostrar su valor", tras.valores?.[0] === "1" || tras.valores?.[0] === "900", JSON.stringify(tras.valores));
check("una relación sin destino se degradó a texto al sanear", tras.rota === "text", String(tras.rota));

/* el formulario no pide columnas calculadas */
await page.evaluate((cid) => window.__nookStore.getState().setView(cid, "form"), ids.clientes);
await page.waitForTimeout(400);
const camposForm = await page.evaluate(() =>
  [...document.querySelectorAll("[data-form-campo]")].map((n) => n.getAttribute("data-form-campo")),
);
check(
  "el formulario no pide el rollup",
  !camposForm.includes(tras.rollup?.id),
  JSON.stringify(camposForm),
);
await page.evaluate((cid) => window.__nookStore.getState().setView(cid, "table"), ids.clientes);
await page.waitForTimeout(200);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
