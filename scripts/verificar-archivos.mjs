/**
 * Verificación de la propiedad de **Archivos** en una base de datos (informe #28,
 * la tanda que faltaba después de multiselección).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que «Archivos» esté en el selector de tipo al crear una propiedad;
 *  2. que la columna nueva aparezca y acepte adjuntos desde la celda;
 *  3. que el chip muestre el **nombre** del archivo (la celda sólo guarda ids);
 *  4. que el archivo quede en *Archivos* una sola vez;
 *  5. que el chip abra el visor;
 *  6. que quitar un chip no borre el archivo de *Archivos*;
 *  7. que la celda sobreviva a la recarga (id + nombre);
 *  8. que el filtro «tiene algo / está vacío» funcione con este tipo;
 *  9. que la vista lista cuente los adjuntos y el Feed diga «N archivo(s)»;
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-archivos.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

/** PNG de 8×8, en memoria: la prueba no depende de ningún archivo del disco. */
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGO4Y2ODFTEMLQkAXrdVAdmuFfUAAAAASUVORK5CYII=";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

const datos = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pagina = Object.values(st.pages).find((p) => p.database && !p.trashed);
  st.patchDatabase(pagina.id, { view: "table", filter: null, ocultas: [], filtros: [] });
  st.setUI({ peekRowId: null });
  st.selectPage(pagina.id);
  return {
    paginaId: pagina.id,
    filas: pagina.database.rows.length,
    archivos: st.files.length,
  };
});
await page.waitForTimeout(800);

/* ====================================================================== */
/* 1-2. crear la propiedad desde la interfaz                             */
/* ====================================================================== */
console.log("· crear la propiedad");
await page.locator("[data-props-btn]").click();
await page.waitForTimeout(250);
await page.locator("[data-prop-nueva]").click();
await page.waitForTimeout(250);
const tipos = await page.evaluate(() =>
  [...document.querySelectorAll("[data-prop-tipo] option")].map((o) => o.getAttribute("value")),
);
tipos.includes("archivos")
  ? ok("«Archivos» está en el selector de tipo", tipos.join(" "))
  : mal("«Archivos» está en el selector de tipo", tipos.join(" "));

await page.locator("[data-prop-nombre]").fill("Adjuntos");
await page.locator("[data-prop-tipo]").selectOption("archivos");
await page.locator("[data-prop-crear]").click();
await page.waitForTimeout(500);

const nueva = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return st.pages[id].database.properties.find((p) => p.name === "Adjuntos") ?? null;
}, datos.paginaId);
nueva?.type === "archivos"
  ? ok("la columna se crea con el tipo correcto", `${nueva.id} · ${nueva.type}`)
  : mal("la columna se crea con el tipo correcto", JSON.stringify(nueva));

await page.keyboard.press("Escape");
await page.waitForTimeout(300);

const celda = page.locator(`[data-archivos-celda]`).first();
(await celda.count()) === 1
  ? ok("la celda de archivos se dibuja en la tabla")
  : mal("la celda de archivos se dibuja en la tabla", String(await celda.count()));

/* ====================================================================== */
/* 3-4. adjuntar desde la celda                                          */
/* ====================================================================== */
console.log("· adjuntar");
const [selector] = await Promise.all([
  page.waitForEvent("filechooser"),
  celda.locator("[data-archivo-add]").click(),
]);
await selector.setFiles({ name: "contrato.pdf", mimeType: "application/pdf", buffer: Buffer.from(PNG, "base64") });
await page.waitForTimeout(900);

const trasAdjuntar = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const db = st.pages[id].database;
  const prop = db.properties.find((p) => p.name === "Adjuntos");
  const fila = db.rows.find((r) => r.cells[prop.id]);
  return {
    celda: fila ? String(fila.cells[prop.id]) : "",
    archivos: st.files.map((f) => f.name),
  };
}, datos.paginaId);

/^file_[A-Za-z0-9]+$/.test(trasAdjuntar.celda)
  ? ok("la celda guarda el id del archivo", trasAdjuntar.celda)
  : mal("la celda guarda el id del archivo", trasAdjuntar.celda);
trasAdjuntar.archivos.includes("contrato.pdf") && trasAdjuntar.archivos.length === datos.archivos + 1
  ? ok("el archivo queda registrado una vez en Archivos", trasAdjuntar.archivos.join(", "))
  : mal("el archivo queda registrado una vez en Archivos", trasAdjuntar.archivos.join(", "));

const chip = await page.evaluate(() => {
  const el = document.querySelector("[data-archivo-chip]");
  return el ? { id: el.getAttribute("data-archivo-chip"), texto: el.textContent ?? "" } : null;
});
chip?.texto.includes("contrato.pdf")
  ? ok("el chip muestra el nombre del archivo", chip.texto.trim())
  : mal("el chip muestra el nombre del archivo", JSON.stringify(chip));

/* ====================================================================== */
/* 5. el chip abre el visor                                              */
/* ====================================================================== */
console.log("· visor");
await page.locator("[data-archivo-chip] button").first().click();
await page.waitForTimeout(600);
const visor = await page.evaluate(() => {
  const dialogo = document.querySelector('[role="dialog"]');
  return dialogo ? (dialogo.textContent ?? "").slice(0, 80) : null;
});
visor !== null
  ? ok("el chip abre el visor del archivo", visor.replace(/\s+/g, " ").trim().slice(0, 40))
  : mal("el chip abre el visor del archivo");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

/* ====================================================================== */
/* 8. filtro por archivos                                                */
/* ====================================================================== */
console.log("· filtro");
await page.locator("[data-filtros-btn]").click();
await page.waitForTimeout(250);
await page.locator(`[data-filtro-prop="${nueva.id}"]`).click();
await page.waitForTimeout(250);
const operadores = await page.evaluate(() =>
  [...document.querySelectorAll("[data-filtro-op]")].map((el) => el.getAttribute("data-filtro-op")),
);
operadores.join(",") === "vacio,no_vacio"
  ? ok("el filtro ofrece «está vacío / tiene algo»", operadores.join(","))
  : mal("el filtro ofrece «está vacío / tiene algo»", operadores.join(","));

await page.locator('[data-filtro-op="no_vacio"]').click();
await page.waitForTimeout(500);
const filasConArchivo = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = st.pages[st.selectedId].database;
  const prop = db.properties.find((p) => p.name === "Adjuntos");
  return db.rows.filter((r) => r.cells[prop.id]).length;
});
const visibles = await page.evaluate(
  () =>
    [...document.querySelectorAll("tbody tr")].filter(
      (tr) => !tr.hasAttribute("data-pie-tabla") && tr.querySelector("td[data-col]"),
    ).length,
);
filasConArchivo === 1 && visibles === 1
  ? ok("el filtro deja sólo las filas con adjuntos", `${visibles} fila`)
  : mal("el filtro deja sólo las filas con adjuntos", `${filasConArchivo} · ${visibles}`);

await page.locator("[data-filtros-btn]").click();
await page.waitForTimeout(200);
await page.getByRole("menuitem", { name: /Quitar todos los filtros/i }).click();
await page.waitForTimeout(400);

/* ====================================================================== */
/* 9. listas y feed                                                      */
/* ====================================================================== */
console.log("· vistas");
await page.evaluate((id) => window.__nookStore.getState().setView(id, "list"), datos.paginaId);
await page.waitForTimeout(500);
const enLista = await page.evaluate(() => {
  const iconos = [...document.querySelectorAll(".lucide, svg")].length;
  const texto = document.body.textContent ?? "";
  return { texto: texto.includes("📄"), iconos };
});
enLista.texto ? ok("la vista lista se dibuja con el contador de adjuntos") : mal("la vista lista se dibuja con el contador de adjuntos");

await page.evaluate((id) => window.__nookStore.getState().setView(id, "feed"), datos.paginaId);
await page.waitForTimeout(500);
const enFeed = await page.evaluate(() => {
  const nodos = [...document.querySelectorAll("[data-feed-prop]")];
  const adjunto = nodos.find((n) => (n.textContent ?? "").includes("archivo"));
  return adjunto ? (adjunto.textContent ?? "").replace(/\s+/g, " ").trim() : null;
});
enFeed?.includes("1 archivo")
  ? ok("el Feed dice cuántos archivos tiene la fila", enFeed)
  : mal("el Feed dice cuántos archivos tiene la fila", String(enFeed));

await page.evaluate((id) => window.__nookStore.getState().setView(id, "table"), datos.paginaId);
await page.waitForTimeout(400);

/* ====================================================================== */
/* 7. recarga                                                            */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);
const trasRecargar = await page.evaluate(() => {
  const el = document.querySelector("[data-archivo-chip]");
  return el ? (el.textContent ?? "").trim() : null;
});
trasRecargar?.includes("contrato.pdf")
  ? ok("la celda sobrevive a la recarga con su nombre", trasRecargar)
  : mal("la celda sobrevive a la recarga con su nombre", String(trasRecargar));

/* ====================================================================== */
/* 6. quitar el chip no borra el archivo                                 */
/* ====================================================================== */
console.log("· quitar");
await page.locator("[data-archivo-quitar]").first().click();
await page.waitForTimeout(600);
const trasQuitar = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const db = st.pages[id].database;
  const prop = db.properties.find((p) => p.name === "Adjuntos");
  return {
    conValor: db.rows.filter((r) => r.cells[prop.id]).length,
    archivos: st.files.map((f) => f.name),
  };
}, datos.paginaId);
trasQuitar.conValor === 0 && trasQuitar.archivos.includes("contrato.pdf")
  ? ok("quitar el adjunto vacía la celda y deja el archivo en Archivos", trasQuitar.archivos.join(", "))
  : mal("quitar el adjunto vacía la celda y deja el archivo en Archivos", JSON.stringify(trasQuitar));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
