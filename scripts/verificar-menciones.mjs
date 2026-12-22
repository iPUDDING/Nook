/**
 * Verificación de las menciones en el texto (informe #45).
 *
 * Dos clases de mención inline: persona (`@Bruno Sosa`) y fecha (`@hoy`,
 * `@mañana`, `@ayer`). Lo que puede romperse sin que se note en una captura:
 *
 *  1. que `@` abra el menú de menciones y `usuario@dominio` **no**;
 *  2. que ofrezca personas y las tres fechas rápidas;
 *  3. que insertar una persona guarde `data-mencion` con el id;
 *  4. que insertar `@hoy` guarde la fecha **de hoy** en formato ISO;
 *  5. que el texto visible de la fecha sea legible («26 nov 2026»), no el ISO;
 *  6. que la mención sobreviva a la recarga (el saneador conserva los atributos);
 *  7. que un id de persona inventado se descarte al sanear, sin perder el texto;
 *  8. que `@` + búsqueda filtre la lista;
 *  9. que `esc` cierre el menú y **no** deje el `@` ni la búsqueda en el texto;
 * 10. que la mención conserve color y fondo (lo único que el saneador acepta);
 * 11. que dos menciones seguidas queden las dos (no se pisa la anterior);
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-menciones.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const isoHoy = () => {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1320, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Notas con menciones",
    blocks: [{ id: "mb1", type: "paragraph", html: "" }],
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(800);

const bloque = page.locator('[data-block-id="mb1"] [contenteditable="true"]').first();
const html = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].blocks[0].html, id);

/* ====================================================================== */
/* 1-2. abrir el menú                                                   */
/* ====================================================================== */
console.log("· abrir");
await bloque.click();
await page.keyboard.type("@");
await page.waitForTimeout(500);
const menu = await page.evaluate(() => {
  const m = document.querySelector("[data-mencion-menu]");
  return {
    hay: !!m,
    opciones: [...document.querySelectorAll("[data-mencion-opcion]")].map((n) => n.getAttribute("data-mencion-opcion")),
  };
});
menu.hay ? ok("`@` abre el menú de menciones") : mal("`@` abre el menú de menciones");
menu.opciones.includes("f:hoy") && menu.opciones.includes("p:p5") && menu.opciones.some((o) => o.startsWith("p:"))
  ? ok("ofrece las tres fechas rápidas y las personas del workspace", `${menu.opciones.length} opciones`)
  : mal("ofrece fechas y personas", menu.opciones.join(" · "));
const tresFechas = ["f:hoy", "f:manana", "f:ayer"].every((f) => menu.opciones.includes(f));
tresFechas ? ok("están hoy, mañana y ayer") : mal("están hoy, mañana y ayer", menu.opciones.join(" · "));

/* ====================================================================== */
/* 3-5. insertar persona y fecha                                        */
/* ====================================================================== */
console.log("· insertar");
await page.keyboard.type("brun");
await page.waitForTimeout(400);
const trasFiltrar = await page.evaluate(() =>
  [...document.querySelectorAll("[data-mencion-opcion]")].map((n) => n.getAttribute("data-mencion-opcion")),
);
trasFiltrar.length === 1 && trasFiltrar[0] === "p:p2"
  ? ok("escribir filtra la lista", trasFiltrar.join(" · "))
  : mal("escribir filtra la lista", trasFiltrar.join(" · "));
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
let h = await html();
/data-mencion="p2"/.test(h) && /@Bruno Sosa/.test(h)
  ? ok("insertar una persona guarda `data-mencion` con su id", h.slice(0, 90))
  : mal("insertar una persona guarda `data-mencion` con su id", h.slice(0, 120));
!/@brun/.test(h)
  ? ok("el `@` y la búsqueda no quedan en el texto")
  : mal("el `@` y la búsqueda no quedan en el texto", h.slice(0, 90));

await page.keyboard.type(" el ");
await page.keyboard.type("@hoy");
await page.waitForTimeout(500);
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
h = await html();
new RegExp(`data-fecha="${isoHoy()}"`).test(h)
  ? ok("`@hoy` guarda la fecha de hoy en ISO", isoHoy())
  : mal("`@hoy` guarda la fecha de hoy en ISO", h.slice(0, 140));
const visible = await page.evaluate(() => document.querySelector("[data-block-id='mb1'] [data-fecha]")?.textContent ?? "");
/^\d{1,2} [a-z]{3} \d{4}$/.test(visible.trim())
  ? ok("el texto visible de la fecha es legible", visible.trim())
  : mal("el texto visible de la fecha es legible", visible);
const estilo = await page.evaluate(() => {
  const n = document.querySelector("[data-block-id='mb1'] [data-mencion]");
  const cs = n ? getComputedStyle(n) : null;
  return cs ? { color: cs.color, fondo: cs.backgroundColor, radio: cs.borderRadius } : null;
});
estilo && estilo.color !== "rgb(0, 0, 0)" && estilo.fondo !== "rgba(0, 0, 0, 0)" && estilo.radio !== "0px"
  ? ok("la mención se ve como pill: color, fondo y redondeo", `${estilo.color} · ${estilo.fondo}`)
  : mal("la mención se ve como pill", JSON.stringify(estilo));

/* ====================================================================== */
/* 6-7. saneado y recarga                                               */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
h = await html();
/data-mencion="p2"/.test(h) && new RegExp(`data-fecha="${isoHoy()}"`).test(h)
  ? ok("las dos menciones sobreviven a la recarga")
  : mal("las dos menciones sobreviven a la recarga", h.slice(0, 140));

const saneado = await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const b = st.pages[pid].blocks[0];
  st.patchBlock(pid, b.id, {
    html: `${b.html}<span data-mencion="javascript:alert(1)">@malo</span><span data-fecha="ayer">ayer</span>`,
  });
  return true;
}, id);
await page.evaluate(() => localStorage.setItem("nook-ping", "1"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
h = await html();
saneado && !/data-mencion="javascript/.test(h) && /@malo/.test(h)
  ? ok("un id de persona inventado se descarta y el texto queda", h.slice(-90))
  : mal("un id de persona inventado se descarta y el texto queda", h.slice(-120));
!/data-fecha="ayer"/.test(h)
  ? ok("una fecha sin forma ISO tampoco se conserva como mención")
  : mal("una fecha sin forma ISO tampoco se conserva como mención", h.slice(-120));

/* ====================================================================== */
/* 8-11. esc, dos menciones seguidas                                    */
/* ====================================================================== */
console.log("· cerrar y repetir");
const bloque2 = page.locator('[data-block-id="mb1"] [contenteditable="true"]').first();
await bloque2.click();
await page.keyboard.press("End");
// con un espacio antes: pegado a una palabra (`ayer@ejemplo`) no es mención
await page.keyboard.type(" @car");
await page.waitForTimeout(400);
await page.keyboard.press("Escape");
await page.waitForTimeout(500);
h = await html();
!/@car/.test(h) && !(await page.evaluate(() => !!document.querySelector("[data-mencion-menu]")))
  ? ok("`esc` cierra el menú y no deja restos en el texto")
  : mal("`esc` cierra el menú y no deja restos en el texto", h.slice(-60));

const contar = () =>
  page.evaluate(() => document.querySelectorAll("[data-block-id='mb1'] [data-mencion]").length);
const antesDe = await contar();
await page.keyboard.type(" @bru");
await page.waitForTimeout(400);
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
await page.keyboard.type(" @bru");
await page.waitForTimeout(400);
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
const dos = await contar();
dos === antesDe + 2
  ? ok("dos menciones seguidas quedan las dos (no se pisa la anterior)", `${antesDe} → ${dos}`)
  : mal("dos menciones seguidas quedan las dos", `${antesDe} → ${dos}`);

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
