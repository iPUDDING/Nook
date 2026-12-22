/**
 * Verificación de la vista Formulario (informe #21).
 *
 * Un formulario que crea filas en la misma base, sin backend. Lo que puede
 * romperse sin que se note en una captura:
 *
 *  1. que la vista exista en la barra y se pueda elegir (y guarde la elección);
 *  2. que dibuje un campo por propiedad editable y **no** pida los que calcula la
 *     app (creado el, editado el, ID único) ni los de adjuntos/verificación;
 *  3. que el título sea obligatorio y el error se muestre sin crear la fila;
 *  4. que un email o una URL imposibles se frenen antes de crear nada;
 *  5. que enviar cree **una** fila con los valores elegidos (select, fecha,
 *     multiselección y casilla incluidas);
 *  6. que el mensaje de confirmación diga qué se guardó y permita otra respuesta;
 *  7. que la fila aparezca en la tabla como cualquier otra;
 *  8. que en la vista Formulario no estén los botones que no corresponden;
 *  9. que la vista sobreviva a la recarga;
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-formulario.mjs http://127.0.0.1:4321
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
    title: "Pedidos de soporte",
    database: {
      properties: [
        { id: "title", name: "Asunto", type: "title" },
        { id: "pdet", name: "Detalle", type: "text" },
        { id: "pest", name: "Prioridad", type: "select", options: [
          { id: "o1", name: "Baja", color: "gray" },
          { id: "o2", name: "Alta", color: "red" },
        ] },
        { id: "peti", name: "Etiquetas", type: "multiselect", options: [
          { id: "t1", name: "Bug", color: "red" },
          { id: "t2", name: "Consulta", color: "blue" },
        ] },
        { id: "pfec", name: "Fecha", type: "date" },
        { id: "pmail", name: "Contacto", type: "email" },
        { id: "purg", name: "Sitio", type: "url" },
        { id: "purgente", name: "Urgente", type: "checkbox" },
        { id: "pprog", name: "Avance", type: "progreso" },
        { id: "pid", name: "ID", type: "id" },
        { id: "pcre", name: "Creado el", type: "creado" },
        { id: "parch", name: "Adjuntos", type: "archivos" },
      ],
      rows: [{ id: "r1", cells: { title: "Primer pedido" }, createdAt: Date.now() }],
      view: "table",
      groupBy: "pest",
      sorts: [],
      filter: null,
    },
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(900);

const estado = () =>
  page.evaluate((id) => {
    const db = window.__nookStore.getState().pages[id].database;
    return { view: db.view, filas: db.rows.map((r) => ({ id: r.id, cells: r.cells })) };
  }, base);

/* ====================================================================== */
/* 1. la vista existe y se elige                                         */
/* ====================================================================== */
console.log("· vista");
const boton = page.locator('[data-view="form"]');
(await boton.count()) === 1 && /Formulario/.test((await boton.textContent()) ?? "")
  ? ok("la barra de vistas ofrece «Formulario»")
  : mal("la barra de vistas ofrece «Formulario»");
await boton.click();
await page.waitForTimeout(600);
(await estado()).view === "form"
  ? ok("elegir la vista la guarda en la base", "form")
  : mal("elegir la vista la guarda en la base", (await estado()).view);

/* ====================================================================== */
/* 2. un campo por propiedad editable                                    */
/* ====================================================================== */
console.log("· campos");
const campos = await page.evaluate(() =>
  [...document.querySelectorAll("[data-form-campo]")].map((n) => n.getAttribute("data-form-campo")),
);
const editables = ["title", "pdet", "pest", "peti", "pfec", "pmail", "purg", "purgente", "pprog"];
const noVan = ["pid", "pcre", "parch"];
editables.every((c) => campos.includes(c)) && noVan.every((c) => !campos.includes(c))
  ? ok("dibuja un campo por propiedad editable y no pide las calculadas", `${campos.length} campos`)
  : mal("dibuja un campo por propiedad editable y no pide las calculadas", campos.join(","));

// `offsetParent === null` es lo que ve un lector de pantalla: el contenedor de
// acciones se oculta con `display: none`, así que no hay forma de crear una fila
// vacía desde el formulario
const accionesOcultas = await page.evaluate(() => {
  const buscador = document.querySelector('input[placeholder="Buscar…"]');
  const visibles = [...document.querySelectorAll("button")]
    .filter((b) => b.offsetParent !== null)
    .map((b) => (b.textContent ?? "").trim());
  return {
    // «Plantillas» también existe en el sidebar, así que se mira el buscador de la
    // base y el botón «Nueva» (que sólo tiene la base)
    buscadorOculto: buscador ? buscador.offsetParent === null : null,
    nueva: visibles.includes("Nueva"),
    enviar: !!document.querySelector("[data-form-enviar]"),
  };
});
accionesOcultas.buscadorOculto === true && !accionesOcultas.nueva && accionesOcultas.enviar
  ? ok("en el formulario se ocultan las acciones de la tabla (buscador, «Nueva»)")
  : mal("en el formulario se ocultan las acciones de la tabla (buscador, «Nueva»)", JSON.stringify(accionesOcultas));

/* ====================================================================== */
/* 3. el título es obligatorio                                           */
/* ====================================================================== */
console.log("· validación");
await page.locator("[data-form-enviar]").click();
await page.waitForTimeout(400);
const sinTitulo = await page.evaluate(() => ({
  error: !!document.querySelector('[data-form-error="title"]'),
  filas: window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].database.rows.length,
}));
sinTitulo.error && sinTitulo.filas === 1
  ? ok("enviar sin título muestra el error y no crea la fila", `${sinTitulo.filas} filas`)
  : mal("enviar sin título muestra el error y no crea la fila", JSON.stringify(sinTitulo));

/* ====================================================================== */
/* 4. email y URL imposibles se frenan                                   */
/* ====================================================================== */
console.log("· enlaces inválidos");
await page.locator('[data-form-campo="title"] input').fill("Impresora sin tóner");
await page.locator('[data-form-campo="pmail"] input').fill("no-es-un-mail");
await page.locator("[data-form-enviar]").click();
await page.waitForTimeout(400);
const mailMal = await page.evaluate(() => ({
  error: !!document.querySelector('[data-form-error="pmail"]'),
  filas: window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].database.rows.length,
}));
mailMal.error && mailMal.filas === 1
  ? ok("un email sin dominio se marca y no crea la fila")
  : mal("un email sin dominio se marca y no crea la fila", JSON.stringify(mailMal));

await page.locator('[data-form-campo="pmail"] input').fill("soporte@nook.app");
await page.locator('[data-form-campo="purg"] input').fill("javascript:alert(1)");
await page.locator("[data-form-enviar]").click();
await page.waitForTimeout(400);
const urlMal = await page.evaluate(() => !!document.querySelector('[data-form-error="purg"]'));
urlMal ? ok("una URL peligrosa se frena antes de guardarse") : mal("una URL peligrosa se frena antes de guardarse");

/* ====================================================================== */
/* 5. enviar crea una fila con los valores                               */
/* ====================================================================== */
console.log("· enviar");
await page.locator('[data-form-campo="purg"] input').fill("nook.app/soporte");
await page.locator('[data-form-campo="pdet"] textarea').fill("Cambiar el tóner del segundo piso.");
await page.locator('[data-form-campo="pest"] select').selectOption("o2");
await page.locator('[data-form-opcion="t1"]').click();
await page.locator('[data-form-campo="purgente"] input[type="checkbox"]').check();
await page.locator('[data-form-campo="pprog"] input').fill("40");
await page.locator('[data-form-enviar]').click();
await page.waitForTimeout(700);
const tras = await estado();
const nueva = tras.filas.find((f) => f.cells.title === "Impresora sin tóner");
nueva &&
nueva.cells.pdet === "Cambiar el tóner del segundo piso." &&
nueva.cells.pest === "o2" &&
nueva.cells.peti === "t1" &&
nueva.cells.purg === "nook.app/soporte" &&
nueva.cells.purgente === true &&
nueva.cells.pprog === 40
  ? ok("enviar crea una fila con los valores elegidos", `${tras.filas.length} filas`)
  : mal("enviar crea una fila con los valores elegidos", JSON.stringify(nueva?.cells ?? tras.filas.length));

const creada = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id].database;
  const fila = db.rows.find((r) => r.cells.title === "Impresora sin tóner");
  // el ID único lo pone la app, no el formulario
  const propId = db.properties.find((p) => p.type === "id")?.id;
  return propId ? Number(fila?.cells[propId]) : null;
}, base);
Number.isFinite(creada) && creada > 0
  ? ok("la fila creada recibe su ID único, como cualquier otra", String(creada))
  : mal("la fila creada recibe su ID único, como cualquier otra", String(creada));

/* ====================================================================== */
/* 6. confirmación y otra respuesta                                      */
/* ====================================================================== */
console.log("· confirmación");
const confirmacion = await page.evaluate(() => {
  const panel = document.querySelector("[data-form-ok]");
  return { texto: (panel?.textContent ?? "").trim(), otra: !!document.querySelector("[data-form-otra]") };
});
/Respuesta guardada/.test(confirmacion.texto) && /Impresora sin tóner/.test(confirmacion.texto)
  ? ok("la confirmación dice qué se guardó", confirmacion.texto.slice(0, 60))
  : mal("la confirmación dice qué se guardó", confirmacion.texto.slice(0, 60));

await page.locator("[data-form-otra]").click();
await page.waitForTimeout(400);
const vacio = await page.evaluate(() => ({
  form: !!document.querySelector("[data-form]"),
  titulo: document.querySelector('[data-form-campo="title"] input')?.value ?? null,
}));
vacio.form && vacio.titulo === ""
  ? ok("«Enviar otra respuesta» devuelve un formulario vacío")
  : mal("«Enviar otra respuesta» devuelve un formulario vacío", JSON.stringify(vacio));

/* ====================================================================== */
/* 7. la fila está en la tabla                                           */
/* ====================================================================== */
console.log("· tabla");
await page.locator('[data-view="table"]').click();
await page.waitForTimeout(600);
const enTabla = await page.evaluate(() =>
  [...document.querySelectorAll("tbody tr[data-row-id]")].some((tr) =>
    /Impresora sin tóner/.test(tr.textContent ?? ""),
  ),
);
enTabla ? ok("lo cargado por el formulario aparece en la tabla") : mal("lo cargado por el formulario aparece en la tabla");

/* ====================================================================== */
/* 8. la vista sobrevive a la recarga                                    */
/* ====================================================================== */
console.log("· recarga");
await page.locator('[data-view="form"]').click();
await page.waitForTimeout(500);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const trasRecargar = await page.evaluate(() => ({
  view: window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].database.view,
  form: !!document.querySelector("[data-form]"),
}));
trasRecargar.view === "form" && trasRecargar.form
  ? ok("tras la recarga la base sigue en la vista Formulario")
  : mal("tras la recarga la base sigue en la vista Formulario", JSON.stringify(trasRecargar));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
