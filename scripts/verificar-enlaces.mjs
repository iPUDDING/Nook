/**
 * Verificación de los enlaces entre páginas y los backlinks (informe #4 y #5).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que `[[` abra el buscador de páginas y que escribir filtre;
 *  2. que Enter inserte un enlace interno de verdad (`?p=<id>`), sin dejar `[[`;
 *  3. que Escape cancele y no ensucie el texto;
 *  4. que el comando `/enlace` haga lo mismo;
 *  5. que al hacer clic se navegue **sin recargar** la aplicación;
 *  6. que la página destino muestre «Vinculado desde» con la página origen;
 *  7. que el backlink desaparezca al borrar el enlace del documento;
 *  8. que el enlace sobreviva a la recarga;
 *  9. que el saneador conserve `?p=<id>` y descarte enlaces internos inventados
 *     y `javascript:`;
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-enlaces.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

/** Dos páginas propias: origen (con un párrafo) y destino. */
const { origen, destino } = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const destino = st.createPage(null, { title: "Destino del enlace", blocks: [{ id: "d1", type: "paragraph", html: "", indent: 0 }] });
  const origen = st.createPage(null, { title: "Página origen", blocks: [{ id: "b1", type: "paragraph", html: "", indent: 0 }] });
  st.selectPage(origen);
  return { origen, destino };
});
await page.waitForTimeout(500);

const htmlDelBloque = () =>
  page.evaluate((id) => {
    const st = window.__nookStore.getState();
    return st.pages[id].blocks[0]?.html ?? "";
  }, origen);

const seleccionada = () => page.evaluate(() => window.__nookStore.getState().selectedId);

/* ====================================================================== */
/* 1-2. `[[` abre el buscador y Enter inserta el enlace                  */
/* ====================================================================== */
console.log("· [[");
await page.locator('[data-block-id="b1"] [contenteditable]').click();
await page.keyboard.type("[[", { delay: 40 });
const abierto = await page.waitForSelector("[data-enlace-menu]", { timeout: 4000 }).catch(() => null);
abierto ? ok("escribir “[[” abre el buscador de páginas") : mal("escribir “[[” abre el buscador de páginas");

const items = await page.evaluate(() => document.querySelectorAll("[data-enlace-pagina]").length);
items > 1 ? ok("el buscador lista páginas para enlazar", `${items} páginas`) : mal("el buscador lista páginas para enlazar", `${items}`);

// la consulta se escribe en el buscador, no en el bloque
await page.keyboard.type("Destino", { delay: 40 });
await page.waitForTimeout(300);
const filtrados = await page.evaluate(() =>
  [...document.querySelectorAll("[data-enlace-pagina]")].map((el) => el.getAttribute("data-enlace-pagina")),
);
const consultaEnBloque = await htmlDelBloque();
filtrados.length === 1 && filtrados[0] === destino
  ? ok("escribir filtra la lista", `1 resultado`)
  : mal("escribir filtra la lista", `${filtrados.length} resultados`);
consultaEnBloque === "[["
  ? ok("la búsqueda no ensucia el texto del bloque", consultaEnBloque)
  : mal("la búsqueda no ensucia el texto del bloque", consultaEnBloque);

await page.keyboard.press("Enter");
await page.waitForTimeout(400);
const conEnlace = await htmlDelBloque();
new RegExp(`<a href="\\?p=${destino}">Destino del enlace</a>`).test(conEnlace) && !conEnlace.includes("[[")
  ? ok("Enter inserta el enlace interno", conEnlace.slice(0, 70))
  : mal("Enter inserta el enlace interno", conEnlace);

/* ====================================================================== */
/* 3. Escape cancela                                                     */
/* ====================================================================== */
console.log("· cancelar");
await page.locator('[data-block-id="b1"] [contenteditable]').click();
await page.keyboard.press("Control+End");
await page.keyboard.type(" [[", { delay: 40 });
await page.waitForSelector("[data-enlace-menu]", { timeout: 4000 });
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
const trasCancelar = await htmlDelBloque();
const menuCerrado = (await page.locator("[data-enlace-menu]").count()) === 0;
menuCerrado && !trasCancelar.includes("[[")
  ? ok("Escape cierra el buscador y quita el “[[”", trasCancelar.slice(-40))
  : mal("Escape cierra el buscador y quita el “[[”", `${menuCerrado} · ${trasCancelar}`);

/* ====================================================================== */
/* 4. navegación sin recarga                                             */
/* ====================================================================== */
console.log("· navegar");
await page.evaluate(() => {
  window.__marcaNavegacion = "vivo";
});
await page.locator(`[data-block-id="b1"] a[href="?p=${destino}"]`).click();
await page.waitForTimeout(600);
const trasClic = await seleccionada();
const marca = await page.evaluate(() => window.__marcaNavegacion ?? null);
const titulo = await page.evaluate(() => document.querySelector("[data-tts-title]")?.value ?? "");
trasClic === destino && marca === "vivo"
  ? ok("el clic navega sin recargar la aplicación", `selectedId = destino`)
  : mal("el clic navega sin recargar la aplicación", `${trasClic} · marca ${marca}`);
titulo === "Destino del enlace"
  ? ok("la página destino queda abierta", titulo)
  : mal("la página destino queda abierta", titulo);

/* ====================================================================== */
/* 5. backlinks                                                          */
/* ====================================================================== */
console.log("· backlinks");
const backlinksVisibles = await page.evaluate(() =>
  [...document.querySelectorAll("[data-backlink]")].map((el) => el.getAttribute("data-backlink")),
);
const cuenta = await page.evaluate(() => document.querySelector("[data-backlinks-cuenta]")?.textContent ?? "");
backlinksVisibles.includes(origen) && cuenta.trim() === "1"
  ? ok("la página destino muestra «Vinculado desde»", `${cuenta.trim()} origen`)
  : mal("la página destino muestra «Vinculado desde»", `${JSON.stringify(backlinksVisibles)} · ${cuenta}`);

const nombreOrigen = await page.evaluate(
  (id) => document.querySelector(`[data-backlink="${id}"]`)?.textContent ?? "",
  origen,
);
nombreOrigen.includes("Página origen")
  ? ok("el backlink muestra el título de la página que enlaza", nombreOrigen.trim())
  : mal("el backlink muestra el título de la página que enlaza", nombreOrigen);

await page.locator(`[data-backlink="${origen}"]`).click();
await page.waitForTimeout(500);
(await seleccionada()) === origen
  ? ok("el backlink navega a la página de origen")
  : mal("el backlink navega a la página de origen");

/* ====================================================================== */
/* 6. el enlace sobrevive a la recarga                                   */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const trasRecargar = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = Object.values(st.pages).find((x) => x.title === "Página origen");
  return p?.blocks[0]?.html ?? "";
});
/^\?p=/.test("") // no-op para mantener el orden de las comprobaciones
new RegExp(`href="\\?p=${destino}"`).test(trasRecargar)
  ? ok("el enlace interno sobrevive a la recarga", trasRecargar.slice(0, 60))
  : mal("el enlace interno sobrevive a la recarga", trasRecargar);

/* ====================================================================== */
/* 7. borrar el enlace borra el backlink                                 */
/* ====================================================================== */
console.log("· borrar enlace");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setBlocks(id, [{ id: "b1", type: "paragraph", html: "Ya no enlazo a nadie", indent: 0 }]);
  st.selectPage(Object.values(st.pages).find((p) => p.title === "Destino del enlace").id);
}, origen);
await page.waitForTimeout(600);
const sinBacklinks = await page.evaluate(() => document.querySelectorAll("[data-backlink]").length);
sinBacklinks === 0
  ? ok("sin enlaces, la sección de backlinks desaparece", "0 backlinks")
  : mal("sin enlaces, la sección de backlinks desaparece", `${sinBacklinks}`);

/* ====================================================================== */
/* 8. el saneador y los enlaces                                          */
/* ====================================================================== */
console.log("· saneador");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setBlocks(id, [
    {
      id: "b1",
      type: "paragraph",
      // tres enlaces: uno interno válido, uno con formato inventado y uno con javascript:
      html: `<a href="?p=${"pg_valido"}">bueno</a> <a href="?x=1">dudoso</a> <a href="javascript:alert(1)">malo</a>`,
      indent: 0,
    },
  ]);
}, origen);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const saneado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = Object.values(st.pages).find((x) => x.title === "Página origen");
  return p?.blocks[0]?.html ?? "";
});
saneado.includes('href="?p=pg_valido"') && !saneado.includes("?x=1") && !/javascript:/i.test(saneado)
  ? ok("el saneador conserva `?p=<id>` y descarta el resto", saneado)
  : mal("el saneador conserva `?p=<id>` y descarta el resto", saneado);

/* ====================================================================== */
/* 9. el comando /enlace                                                 */
/* ====================================================================== */
console.log("· comando /enlace");
await page.evaluate((id) => {
  window.__nookStore.getState().selectPage(id);
}, origen);
await page.waitForTimeout(400);
await page.locator('[data-block-id="b1"] [contenteditable]').click();
await page.keyboard.press("Control+a");
await page.keyboard.press("Delete");
await page.keyboard.type("/", { delay: 30 });
await page.waitForSelector("[data-slash-menu]", { timeout: 4000 });
await page.locator('[data-cmd="enlace"]').click();
await page.waitForTimeout(300);
const menuComando = await page.locator("[data-enlace-menu]").count();
await page.getByRole("menuitem", { name: /Destino del enlace/i }).first().click();
await page.waitForTimeout(400);
const conComando = await htmlDelBloque();
menuComando > 0 && new RegExp(`href="\\?p=${destino}"`).test(conComando)
  ? ok("el comando “/enlace” inserta el enlace", conComando.slice(0, 60))
  : mal("el comando “/enlace” inserta el enlace", `${menuComando} · ${conComando}`);

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
