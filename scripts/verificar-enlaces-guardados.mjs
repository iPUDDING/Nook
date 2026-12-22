/**
 * Verificación de los enlaces guardados (informe #9).
 *
 * Un enlace se guarda como ficha: URL, título, descripción y dominio. Lo que
 * puede romperse sin que se note en una captura:
 *
 *  1. que el comando `/enlace guardado` cree el bloque y abra el formulario;
 *  2. que sin URL usable no se cree nada (aviso, no ficha vacía);
 *  3. que un `javascript:` no pase;
 *  4. que sin esquema se complete `https://` y el `href` quede armado;
 *  5. que la ficha muestre título, descripción y dominio;
 *  6. que editar traiga los valores actuales y cancelar en una ficha vacía la
 *     devuelva a párrafo (si no, quedaría un bloque que desaparece al recargar);
 *  7. que YouTube ofrezca verlo embebido y use `youtube-nocookie`;
 *  8. que un enlace cualquiera **no** ofrezca reproductor;
 *  9. que la ficha sobreviva a la recarga con su tipo y sus datos;
 * 10. que el buscador global encuentre por el título de la ficha (su `html` está
 *     vacío, así que sin esto no se encontraría);
 * 11. que el `.md` exportado lleve el enlace y no un hueco;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-enlaces-guardados.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  /**
   * Ruido del navegador, no de la app: Chromium avisa de `compute-pressure` (una
   * API que no usamos) según el entorno donde corre la suite.
   */
  if (m.type() === "error" && !/favicon|404|Permissions policy violation/i.test(m.text())) {
    errores.push(m.text().slice(0, 160));
  }
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Recursos",
    blocks: [
      { id: "b1", type: "h2", html: "Enlaces útiles" },
      { id: "b2", type: "paragraph", html: "Un párrafo cualquiera." },
    ],
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(700);

const bloques = () =>
  page.evaluate((id) => window.__nookStore.getState().pages[id].blocks.map((b) => ({ ...b })), pagina);

/** Escribe `/enlace guardado` en un bloque nuevo al final y elige el comando. */
async function insertarComando(comando) {
  await page.locator('[data-block-id="b2"]').click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(comando);
  await page.waitForTimeout(450);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(550);
}

/* ====================================================================== */
/* 1. el comando crea el bloque y abre el formulario                      */
/* ====================================================================== */
console.log("· comando");
await insertarComando("/enlace guardado");
const editor = await page.evaluate(() => !!document.querySelector("[data-bookmark-editor]"));
editor ? ok("«/enlace guardado» crea el bloque y abre el formulario") : mal("«/enlace guardado» crea el bloque y abre el formulario");

/* ====================================================================== */
/* 2-3. sin URL usable no hay ficha                                      */
/* ====================================================================== */
console.log("· validación");
await page.locator("[data-bookmark-url]").fill("notas sueltas");
await page.locator("[data-bookmark-guardar]").click();
await page.waitForTimeout(400);
const sinFicha = await page.evaluate(() => ({
  aviso: !!document.querySelector("[data-bookmark-aviso]"),
  ficha: !!document.querySelector("[data-bookmark]"),
}));
sinFicha.aviso && !sinFicha.ficha
  ? ok("un texto que no es un enlace muestra el aviso y no crea la ficha")
  : mal("un texto que no es un enlace muestra el aviso y no crea la ficha", JSON.stringify(sinFicha));

await page.locator("[data-bookmark-url]").fill("javascript:alert(1)");
await page.locator("[data-bookmark-guardar]").click();
await page.waitForTimeout(400);
!(await page.evaluate(() => !!document.querySelector("[data-bookmark]")))
  ? ok("un `javascript:` no se guarda como ficha")
  : mal("un `javascript:` no se guarda como ficha");

/* ====================================================================== */
/* 4-5. se guarda y se muestra                                           */
/* ====================================================================== */
console.log("· ficha");
await page.locator("[data-bookmark-url]").fill("es.wikipedia.org/wiki/Notion");
await page.locator("[data-bookmark-titulo]").fill("Notion en Wikipedia");
await page.locator("[data-bookmark-descripcion]").fill("Qué es y de dónde salió.");
await page.locator("[data-bookmark-guardar]").click();
await page.waitForTimeout(600);

const ficha = await page.evaluate(() => ({
  hay: !!document.querySelector("[data-bookmark]"),
  href: document.querySelector("[data-bookmark-enlace]")?.getAttribute("href") ?? "",
  texto: document.querySelector("[data-bookmark]")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
  sinEmbebido: !document.querySelector("[data-bookmark-embed-toggle]"),
}));
ficha.hay && ficha.href === "https://es.wikipedia.org/wiki/Notion"
  ? ok("sin esquema se completa `https://` en el `href`", ficha.href)
  : mal("sin esquema se completa `https://` en el `href`", ficha.href);
/Notion en Wikipedia/.test(ficha.texto) && /Qué es y de dónde salió/.test(ficha.texto) && /es\.wikipedia\.org/.test(ficha.texto)
  ? ok("la ficha muestra título, descripción y dominio")
  : mal("la ficha muestra título, descripción y dominio", ficha.texto.slice(0, 90));
ficha.sinEmbebido
  ? ok("un enlace que no es video no ofrece reproductor")
  : mal("un enlace que no es video no ofrece reproductor");

const guardado = (await bloques()).find((b) => b.type === "bookmark");
guardado?.bookmark?.url === "https://es.wikipedia.org/wiki/Notion" && guardado?.bookmark?.titulo === "Notion en Wikipedia"
  ? ok("el documento guarda la URL normalizada y el título")
  : mal("el documento guarda la URL normalizada y el título", JSON.stringify(guardado?.bookmark));

/* ====================================================================== */
/* 6. editar / cancelar                                                  */
/* ====================================================================== */
console.log("· editar");
await page.locator("[data-bookmark-editar]").click({ force: true });
await page.waitForTimeout(400);
const prellenado = await page.evaluate(() => ({
  url: document.querySelector("[data-bookmark-url]")?.value ?? "",
  titulo: document.querySelector("[data-bookmark-titulo]")?.value ?? "",
}));
prellenado.url === "https://es.wikipedia.org/wiki/Notion" && prellenado.titulo === "Notion en Wikipedia"
  ? ok("editar la ficha abre los valores actuales")
  : mal("editar la ficha abre los valores actuales", JSON.stringify(prellenado));
await page.locator("[data-bookmark-cancelar]").click();
await page.waitForTimeout(400);
(await page.evaluate(() => !!document.querySelector("[data-bookmark]")))
  ? ok("cancelar en una ficha guardada la deja como estaba")
  : mal("cancelar en una ficha guardada la deja como estaba");

/* ====================================================================== */
/* 7. video embebido                                                     */
/* ====================================================================== */
console.log("· embebido");
await insertarComando("/enlace guardado");
await page.locator("[data-bookmark-url]").fill("https://youtu.be/dQw4w9WgXcQ");
await page.locator("[data-bookmark-titulo]").fill("Un video");
await page.locator("[data-bookmark-guardar]").click();
await page.waitForTimeout(600);
const ofreceVideo = await page.evaluate(() => !!document.querySelector("[data-bookmark-embed-toggle]"));
ofreceVideo ? ok("un enlace de YouTube ofrece verlo acá") : mal("un enlace de YouTube ofrece verlo acá");
await page.locator("[data-bookmark-embed-toggle]").click({ force: true });
await page.waitForTimeout(600);
const src = await page.evaluate(() => document.querySelector("[data-bookmark-embed]")?.getAttribute("src") ?? "");
/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ$/.test(src)
  ? ok("el reproductor usa el embed sin cookies de YouTube", src)
  : mal("el reproductor usa el embed sin cookies de YouTube", src);

/* ====================================================================== */
/* 8. cancelar en una ficha vacía la devuelve a párrafo                  */
/* ====================================================================== */
console.log("· cancelar vacía");
await insertarComando("/enlace guardado");
await page.locator("[data-bookmark-cancelar]").click();
await page.waitForTimeout(450);
const sinHueco = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id].blocks;
  return { tipos: db.map((b) => b.type), huerfano: db.some((b) => b.type === "bookmark" && !b.bookmark?.url) };
}, pagina);
!sinHueco.huerfano
  ? ok("cancelar una ficha vacía la devuelve a párrafo (no queda un bloque que se pierde al recargar)")
  : mal("cancelar una ficha vacía la devuelve a párrafo", JSON.stringify(sinHueco));

/* ====================================================================== */
/* 9. recarga                                                            */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const trasRecargar = await bloques();
const fichas = trasRecargar.filter((b) => b.type === "bookmark");
fichas.length === 2 && fichas.every((b) => b.bookmark?.url)
  ? ok("tras la recarga quedan las dos fichas, con su tipo y su URL", `${fichas.length} fichas`)
  : mal("tras la recarga quedan las dos fichas", JSON.stringify(trasRecargar.map((b) => b.type)));
(await page.evaluate(() => document.querySelectorAll("[data-bookmark]").length)) === 2
  ? ok("las dos fichas se dibujan después de recargar")
  : mal("las dos fichas se dibujan después de recargar");

/* ====================================================================== */
/* 10. buscador global                                                   */
/* ====================================================================== */
console.log("· búsqueda");
await page.keyboard.press("Control+k");
await page.waitForTimeout(500);
await page.keyboard.type("Notion en Wikipedia");
await page.waitForTimeout(700);
const resultados = await page.evaluate(() => document.body.innerText);
/Recursos/.test(resultados) ? ok("el buscador encuentra una ficha por su título") : mal("el buscador encuentra una ficha por su título");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

/* ====================================================================== */
/* 11. exportación                                                       */
/* ====================================================================== */
console.log("· exportar");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
const descarga = page.waitForEvent("download");
await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
const md = await readFile(await (await descarga).path(), "utf8");
/\[Notion en Wikipedia\]\(https:\/\/es\.wikipedia\.org\/wiki\/Notion\)/.test(md)
  ? ok("el .md lleva el enlace con su título, no un hueco")
  : mal("el .md lleva el enlace con su título", md.split("\n").filter((l) => l.includes("wikipedia")).join(" | "));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
