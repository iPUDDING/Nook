/**
 * Suite de la ola 27 — **automatizaciones** (informe #19).
 *
 * Disparador → acción, dentro de una base. Lo que puede fallar y se verifica:
 *
 *  1. que «se crea una fila» dispare al agregar (por la API y por la interfaz);
 *  2. que «cambia una propiedad» dispare con el valor pedido y no con otro;
 *  3. que una automatización apagada no haga nada;
 *  4. que una acción que escribe una celda **no** se dispare a sí misma (sin la
 *     guarda, dos reglas que se pisan se llaman para siempre);
 *  5. que «llega la fecha» corra una vez por día y fila, y no dos;
 *  6. que crear una fila desde una automatización no la deje en bucle;
 *  7. que el registro se vea en el panel y que todo sobreviva a la recarga;
 *  8. que una automatización que apunta a una propiedad borrada se descarte.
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

const hoy = new Date().toISOString().slice(0, 10);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

const filas = (id) =>
  page.evaluate((pid) => {
    const db = window.__nookStore.getState().pages[pid].database;
    return db.rows.map((r) => ({ id: r.id, ...r.cells }));
  }, id);

const ids = await page.evaluate((hoy) => {
  const s = window.__nookStore.getState();
  const base = s.createPage(null, {
    title: "Pedidos",
    icon: "📦",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        {
          id: "est",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "nuevo", color: "blue" },
            { id: "o2", name: "pagado", color: "green" },
            { id: "o3", name: "enviado", color: "orange" },
          ],
        },
        { id: "aviso", name: "Aviso", type: "text" },
        { id: "cuando", name: "Cuándo", type: "date" },
      ],
      rows: [
        { id: "r1", cells: { title: "Compra 1", est: "o1", cuando: hoy } },
        { id: "r2", cells: { title: "Compra 2", est: "o2", cuando: "2020-01-01" } },
      ],
      view: "table",
      groupBy: "est",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(base);
  return { base };
}, hoy);
await page.waitForTimeout(600);

/* ====================================================================== */
console.log("\n[1] «se crea una fila» → poner una opción");
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.addAuto(b, "Alta = nuevo");
  st.patchAuto(b, id, {
    disparador: { tipo: "fila_creada" },
    accion: { tipo: "poner_opcion", propId: "est", valor: "o1" },
  });
}, ids.base);
await page.waitForTimeout(400);

const nueva = await page.evaluate((b) => window.__nookStore.getState().addRow(b, { title: "Compra 3" }), ids.base);
await page.waitForTimeout(500);
let lista = await filas(ids.base);
check("la fila nueva entra con la opción puesta", lista.find((r) => r.id === nueva)?.est === "o1", JSON.stringify(lista.find((r) => r.id === nueva)));
check("y no toca las demás filas", lista.find((r) => r.id === "r2")?.est === "o2");

/* ====================================================================== */
console.log("\n[2] «cambia una propiedad» con el valor pedido");
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.addAuto(b, "Pagado avisa");
  st.patchAuto(b, id, {
    disparador: { tipo: "propiedad_cambiada", propId: "est", valor: "o2" },
    accion: { tipo: "poner_valor", propId: "aviso", valor: "listo para enviar" },
  });
}, ids.base);
await page.waitForTimeout(400);

await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r1", "est", "o3"), ids.base);
await page.waitForTimeout(400);
lista = await filas(ids.base);
check("un valor que no es el pedido no dispara", !lista.find((r) => r.id === "r1")?.aviso);

await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r1", "est", "o2"), ids.base);
await page.waitForTimeout(500);
lista = await filas(ids.base);
check(
  "el valor pedido sí dispara",
  lista.find((r) => r.id === "r1")?.aviso === "listo para enviar",
  JSON.stringify(lista.find((r) => r.id === "r1")),
);

/* ====================================================================== */
console.log("\n[3] apagada no hace nada y no se dispara a sí misma");
const autoAviso = await page.evaluate((b) => {
  const db = window.__nookStore.getState().pages[b].database;
  return db.auto.find((a) => a.nombre === "Pagado avisa").id;
}, ids.base);
await page.evaluate(({ b, id }) => window.__nookStore.getState().patchAuto(b, id, { activa: false }), {
  b: ids.base,
  id: autoAviso,
});
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r2", "est", "o1"), ids.base);
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r2", "est", "o2"), ids.base);
await page.waitForTimeout(500);
lista = await filas(ids.base);
check("apagada, el cambio no escribe nada", !lista.find((r) => r.id === "r2")?.aviso);

// una automatización que pone la opción que la dispara: sin guarda sería infinita
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.addAuto(b, "Ping pong");
  st.patchAuto(b, id, {
    disparador: { tipo: "propiedad_cambiada", propId: "est" },
    accion: { tipo: "poner_opcion", propId: "est", valor: "o1" },
  });
}, ids.base);
await page.waitForTimeout(300);
const antesDePing = Date.now();
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r1", "est", "o3"), ids.base);
await page.waitForTimeout(600);
const tardo = Date.now() - antesDePing;
lista = await filas(ids.base);
check("una regla que se dispara a sí misma no cuelga la app", tardo < 5000, `${tardo} ms`);
check("y aplica su acción una vez", lista.find((r) => r.id === "r1")?.est === "o1", String(lista.find((r) => r.id === "r1")?.est));

// limpieza: se borra la del ping pong
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.pages[b].database.auto.find((a) => a.nombre === "Ping pong").id;
  st.borrarAuto(b, id);
}, ids.base);
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[4] «llega la fecha» corre una vez por día y fila");
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.addAuto(b, "Vence hoy");
  st.patchAuto(b, id, {
    disparador: { tipo: "fecha_llega", propId: "cuando" },
    accion: { tipo: "poner_valor", propId: "aviso", valor: "vence hoy" },
  });
}, ids.base);
await page.waitForTimeout(300);
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r1", "aviso", ""), ids.base);
await page.evaluate(() => window.__nookStore.getState().correrAutosDeFecha());
await page.waitForTimeout(600);
lista = await filas(ids.base);
check("la fila con fecha de hoy recibe la acción", lista.find((r) => r.id === "r1")?.aviso === "vence hoy", JSON.stringify(lista.find((r) => r.id === "r1")));
check("la fila con fecha vieja no", !lista.find((r) => r.id === "r2")?.aviso);

const corridas = await page.evaluate((b) => window.__nookStore.getState().pages[b].database.autoCorridas ?? [], ids.base);
check("queda marcada como corrida", corridas.length >= 1, JSON.stringify(corridas));

// se borra el valor a mano y se vuelve a mirar el reloj: no debe repetirse hoy
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r1", "aviso", ""), ids.base);
await page.evaluate(() => window.__nookStore.getState().correrAutosDeFecha());
await page.waitForTimeout(500);
lista = await filas(ids.base);
check(
  "mirar el reloj dos veces el mismo día no repite la acción",
  lista.find((r) => r.id === "r1")?.aviso === "",
  JSON.stringify(lista.find((r) => r.id === "r1")),
);

/* ====================================================================== */
console.log("\n[5] crear una fila desde una automatización");
const antes = (await filas(ids.base)).length;
await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  const id = st.addAuto(b, "Alta de control");
  st.patchAuto(b, id, {
    disparador: { tipo: "propiedad_cambiada", propId: "aviso", valor: "vence hoy" },
    accion: { tipo: "crear_fila" },
  });
}, ids.base);
await page.waitForTimeout(300);
await page.evaluate((b) => window.__nookStore.getState().updateCell(b, "r2", "aviso", "vence hoy"), ids.base);
await page.waitForTimeout(600);
const despues = (await filas(ids.base)).length;
check("la automatización crea exactamente una fila", despues === antes + 1, `${antes} → ${despues}`);

/* ====================================================================== */
console.log("\n[6] el panel de la base");
await page.locator("[data-autos-btn]").click();
await page.waitForTimeout(400);
check("el panel abre", (await page.locator("[data-auto]").count()) >= 3, String(await page.locator("[data-auto]").count()));
check("muestra el resumen en criollo", (await page.locator("[data-auto-resumen]").first().innerText()).includes("→"));
check("y el registro de lo que pasó", (await page.locator("[data-auto-evento]").count()) > 0);

await page.locator("[data-auto-nueva]").click();
await page.waitForTimeout(400);
check("se puede crear una automatización desde el panel", (await page.locator("[data-auto]").count()) >= 4);

// apagar la primera desde la interfaz
const primerAuto = await page.locator("[data-auto]").first().getAttribute("data-auto");
await page.locator(`[data-auto="${primerAuto}"] [data-auto-activa]`).click();
await page.waitForTimeout(400);
check(
  "el interruptor apaga la automatización",
  (await page.evaluate(({ b, id }) => window.__nookStore.getState().pages[b].database.auto.find((a) => a.id === id).activa, { b: ids.base, id: primerAuto })) === false,
);

await page.locator(`[data-auto="${primerAuto}"] [data-auto-borrar]`).click();
await page.waitForTimeout(400);
check(
  "y borrarla la saca",
  (await page.evaluate(({ b, id }) => !window.__nookStore.getState().pages[b].database.auto.some((a) => a.id === id), { b: ids.base, id: primerAuto })),
);

/* ====================================================================== */
console.log("\n[7] recarga y saneado");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate((b) => window.__nookStore.getState().selectPage(b), ids.base);
await page.waitForTimeout(600);
const trasCarga = await page.evaluate((b) => {
  const db = window.__nookStore.getState().pages[b].database;
  return { autos: db.auto.length, activos: db.auto.filter((a) => a.activa).length, log: (db.autoLog ?? []).length };
}, ids.base);
check("las automatizaciones sobreviven", trasCarga.autos >= 3, JSON.stringify(trasCarga));
check("y el registro también", trasCarga.log > 0);

// una automatización que apunta a una propiedad inexistente se descarta al sanear
const saneado = await page.evaluate((b) => {
  const st = window.__nookStore.getState();
  st.patchAuto(b, st.pages[b].database.auto[0].id, {
    disparador: { tipo: "propiedad_cambiada", propId: "prop_que_no_existe" },
  });
  return true;
}, ids.base);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const trasSaneo = await page.evaluate((b) => {
  const db = window.__nookStore.getState().pages[b].database;
  return db.auto.map((a) => a.disparador.propId ?? "sin-propiedad");
}, ids.base);
check("una automatización con propiedad inexistente se descarta", saneado && !trasSaneo.includes("prop_que_no_existe"), JSON.stringify(trasSaneo));

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
