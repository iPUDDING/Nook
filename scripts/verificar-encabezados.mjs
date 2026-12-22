/**
 * Verificación de «encabezados plegables» (informe #6).
 *
 * Un encabezado H1/H2/H3 se pliega como en la app de referencia: esconde su
 * sección (todo lo que sigue hasta el próximo encabezado del mismo nivel o
 * menor). Lo que puede romperse en silencio:
 *
 *  1. que el chevron aparezca **sólo** si el encabezado tiene sección;
 *  2. que plegar esconda los hijos y desplegar los devuelva;
 *  3. que un encabezado del mismo nivel vuelva a abrir la sección (no se coma
 *     el resto de la página);
 *  4. que `collapsed` se guarde en el bloque y sobreviva a la recarga;
 *  5. que un H2 dentro de un H1 plegado también quede oculto;
 *  6. que el índice no liste lo que está plegado, y sí lo que está a la vista;
 *  7. que el Markdown exportado no lleve lo plegado;
 *  8. que un `collapsed` en un tipo que no pliega (párrafo) se descarte al cargar;
 *  9. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-encabezados.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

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

const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Encabezados",
    blocks: [
      { id: "h1", type: "h1", html: "Capítulo uno", indent: 0 },
      { id: "a1", type: "paragraph", html: "Párrafo del capítulo uno.", indent: 0 },
      { id: "h2", type: "h2", html: "Sección 1.1", indent: 0 },
      { id: "a2", type: "paragraph", html: "Párrafo de la sección.", indent: 0 },
      { id: "h3", type: "h1", html: "Capítulo dos", indent: 0 },
      { id: "a3", type: "paragraph", html: "Párrafo del capítulo dos.", indent: 0 },
      { id: "h4", type: "h3", html: "Último apartado sin hijos", indent: 0 },
    ],
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(700);

/** Qué bloques se ven en el editor, por id. */
const aLaVista = () =>
  page.evaluate(() => [...document.querySelectorAll(".editor-body [data-block-id]")].map((n) => n.getAttribute("data-block-id")));

const chevrones = () =>
  page.evaluate(() => [...document.querySelectorAll("[data-heading-toggle]")].map((n) => n.getAttribute("data-heading-toggle")));

/* ====================================================================== */
/* 1. el chevron aparece sólo donde hay sección                          */
/* ====================================================================== */
console.log("· chevron");
const marcas = await chevrones();
["h1", "h2", "h3"].every((id) => marcas.includes(id)) && !marcas.includes("h4")
  ? ok("el chevron aparece en los encabezados con sección", marcas.join(","))
  : mal("el chevron aparece en los encabezados con sección", marcas.join(","));

const flecha = await page.evaluate(() => {
  const b = document.querySelector('[data-heading-toggle="h1"]');
  return b ? { expanded: b.getAttribute("aria-expanded"), label: b.getAttribute("aria-label") } : null;
});
flecha?.expanded === "true" && /Plegar/.test(flecha?.label ?? "")
  ? ok("arranca desplegado y se anuncia como tal", `${flecha.expanded} · ${flecha.label}`)
  : mal("arranca desplegado y se anuncia como tal", JSON.stringify(flecha));

/* ====================================================================== */
/* 2. plegar esconde los hijos                                           */
/* ====================================================================== */
console.log("· plegar");
await page.locator('[data-heading-toggle="h1"]').click();
await page.waitForTimeout(600);
const plegado = await aLaVista();
!plegado.includes("a1")
  ? ok("plegar esconde el párrafo del capítulo")
  : mal("plegar esconde el párrafo del capítulo", plegado.join(","));
!plegado.includes("h2") && !plegado.includes("a2")
  ? ok("plegar un H1 esconde también su H2 y el párrafo de éste")
  : mal("plegar un H1 esconde también su H2 y el párrafo de éste", plegado.join(","));
plegado.includes("h1") && plegado.includes("h3") && plegado.includes("a3")
  ? ok("el capítulo siguiente del mismo nivel queda a la vista")
  : mal("el capítulo siguiente del mismo nivel queda a la vista", plegado.join(","));

const guardado = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return st.pages[id].blocks.find((b) => b.id === "h1")?.collapsed ?? null;
}, pagina);
guardado === true ? ok("el estado de plegado se guarda en el bloque") : mal("el estado de plegado se guarda en el bloque", String(guardado));

/* ====================================================================== */
/* 6. el índice respeta lo plegado                                       */
/* ====================================================================== */
console.log("· índice");
await page.locator("[data-outline-toggle]").click();
await page.waitForTimeout(500);
const items = await page.evaluate(() =>
  [...document.querySelectorAll("[data-indice] [data-indice-item]")].map((n) => n.getAttribute("data-indice-item")),
);
items.length === 0
  ? mal("el índice no lista lo plegado y sí lo visible", "el panel no se abrió")
  : !items.includes("h2") && items.includes("h1") && items.includes("h3")
    ? ok("el índice no lista lo plegado y sí lo visible", items.join(","))
    : mal("el índice no lista lo plegado y sí lo visible", items.join(","));
// se cierra el panel para que no tape el menú «Más» de la exportación
await page.locator("[data-outline-toggle]").click();
await page.waitForTimeout(400);

/* ====================================================================== */
/* 7. el Markdown exportado no lleva lo plegado                          */
/* ====================================================================== */
console.log("· exportar");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
const descarga = page.waitForEvent("download");
await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
const markdown = await readFile(await (await descarga).path(), "utf8");
/## Capítulo uno/.test(markdown) && !/Párrafo del capítulo uno/.test(markdown) && /## Capítulo dos/.test(markdown)
  ? ok("el Markdown exportado respeta lo plegado")
  : mal("el Markdown exportado respeta lo plegado", markdown.replace(/\n/g, " ⏎ ").slice(0, 160));

/* ====================================================================== */
/* 4. sobrevive a la recarga                                             */
/* ====================================================================== */
console.log("· persistencia");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const trasRecargar = await aLaVista();
!trasRecargar.includes("a1") && trasRecargar.includes("h1")
  ? ok("el plegado sobrevive a la recarga")
  : mal("el plegado sobrevive a la recarga", trasRecargar.join(","));
const flechaTras = await page.evaluate(() => document.querySelector('[data-heading-toggle="h1"]')?.getAttribute("aria-expanded"));
flechaTras === "false"
  ? ok("el chevron se anuncia plegado tras la recarga", flechaTras)
  : mal("el chevron se anuncia plegado tras la recarga", String(flechaTras));

/* ====================================================================== */
/* 2b. desplegar los devuelve                                            */
/* ====================================================================== */
console.log("· desplegar");
await page.locator('[data-heading-toggle="h1"]').click();
await page.waitForTimeout(600);
const desplegado = await aLaVista();
["a1", "h2", "a2"].every((id) => desplegado.includes(id))
  ? ok("desplegar devuelve todos los hijos")
  : mal("desplegar devuelve todos los hijos", desplegado.join(","));

/* ====================================================================== */
/* 8. `collapsed` en un tipo que no pliega se descarta                   */
/* ====================================================================== */
console.log("· saneado");
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.selectedId;
  st.setBlocks(id, [
    { id: "z1", type: "paragraph", html: "Un párrafo con collapsed de más.", indent: 0, collapsed: true },
    { id: "z2", type: "paragraph", html: "El siguiente sigue a la vista.", indent: 0 },
  ]);
});
await page.waitForTimeout(600);
const conBasura = await aLaVista();
conBasura.includes("z2")
  ? ok("un `collapsed` en un párrafo no esconde nada")
  : mal("un `collapsed` en un párrafo no esconde nada", conBasura.join(","));

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);
const limpio = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const b = st.pages[id].blocks.find((x) => x.id === "z1");
  return b ? Object.prototype.hasOwnProperty.call(b, "collapsed") : null;
}, pagina);
limpio === false
  ? ok("el saneado del esquema saca `collapsed` de un párrafo")
  : mal("el saneado del esquema saca `collapsed` de un párrafo", String(limpio));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
