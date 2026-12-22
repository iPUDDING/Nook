/**
 * Verificación de la ola 46 — lo que cruza el borde de la app (informes #47, #53 y
 * #56), con lo que se puede hacer de verdad sin servidor ni tiendas:
 *
 *  - **Publicar**: descargar la página como HTML autónomo (el interruptor falso
 *    «Publicar en la web» ya no está, porque no publicaba nada).
 *  - **Instalable**: el manifiesto web existe, se sirve y dice `standalone`.
 *  - **Recorte de la web**: pegar el HTML de una página y que quede como bloques,
 *    con el origen anotado y el límite dicho en pantalla.
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const URL = process.argv[2] ?? "http://127.0.0.1:4321";
let ok = 0;
const fallas = [];
const check = (nombre, cond, detalle = "") => {
  if (cond) {
    ok++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fallas.push(nombre);
    console.log(`  ✗ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};
const grupo = (t) => console.log(`\n[${t}]`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));
await page.goto(URL, { waitUntil: "networkidle" });

/* ---------------------------------------------------------------------- */
grupo("1) el interruptor que no publicaba nada ya no está");

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.selectPage(Object.values(st.pages).find((p) => p.title === "Wiki del equipo").id);
});
await page.waitForTimeout(500);
await page.locator("button", { hasText: /^Compartir$/ }).first().click();
await page.waitForTimeout(600);

const falso = await page.evaluate(() => {
  const enModal = [...document.querySelectorAll("[role=dialog], .fixed")].map((n) => n.textContent ?? "").join(" ");
  return {
    textoPublicarEnWeb: /Publicar en la web/.test(enModal),
    interruptores: document.querySelectorAll('[role="switch"][aria-checked]').length,
    hayBotonDescarga: !!document.querySelector("[data-publicar-archivo]"),
    limite: /No hay dominio propio/.test(enModal),
  };
});
check("ya no dice «Publicar en la web» con un interruptor", !falso.textoPublicarEnWeb, JSON.stringify(falso));
check("en su lugar hay un botón que descarga", falso.hayBotonDescarga);
check("y el límite está escrito en el modal", falso.limite, JSON.stringify(falso));

/* ---------------------------------------------------------------------- */
grupo("2) el archivo publicado se abre solo y trae la página");

const [descarga] = await Promise.all([
  page.waitForEvent("download"),
  page.click("[data-publicar-archivo]"),
]);
const ruta = "/tmp/nook-publicado.html";
await descarga.saveAs(ruta);
const html = readFileSync(ruta, "utf8");
check("se descarga con el nombre de la página", /\.html$/.test(descarga.suggestedFilename()), descarga.suggestedFilename());
check("el archivo trae el título", /Wiki del equipo/.test(html), html.slice(0, 120));
check("y el contenido real, no un enlace a la app", /<h1|<p|<h2/.test(html), "sin etiquetas de bloque");
check("sin pedir nada a la red (nada de src=http)", !/src="https?:\/\//.test(html.replace(/src="data:/g, "")), "hay recursos remotos");
check("el aviso de «no se actualiza solo» aparece", await page.locator("[data-publicado-aviso]").count() === 1);

const abierto = await ctx.newPage();
await abierto.goto("file://" + ruta, { waitUntil: "load" });
const texto = await abierto.evaluate(() => document.body.innerText);
check("y abierto en otro lado se lee igual", /Wiki del equipo/.test(texto) && texto.trim().length > 100, texto.slice(0, 80));
await abierto.close();

/* ---------------------------------------------------------------------- */
grupo("3) la app se puede instalar desde el navegador");

const manifiesto = await page.evaluate(async () => {
  const r = await fetch("/manifest.webmanifest");
  const json = await r.json().catch(() => null);
  const link = document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? "";
  return { status: r.status, json, link };
});
check("el manifiesto se sirve", manifiesto.status === 200 && !!manifiesto.json, String(manifiesto.status));
check("y está enlazado desde el documento", manifiesto.link.includes("manifest"), manifiesto.link);
check("dice nombre y que abre sin barra del navegador", manifiesto.json?.name === "Nook" && manifiesto.json?.display === "standalone", JSON.stringify(manifiesto.json?.display));
check("trae ícono", Array.isArray(manifiesto.json?.icons) && manifiesto.json.icons.length > 0);
const icono = await page.evaluate(async () => (await fetch("/icono.svg")).status);
check("y el ícono existe", icono === 200, String(icono));

// cerrar el modal de compartir
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

/* ---------------------------------------------------------------------- */
grupo("4) recortar una página web pegando su HTML");

const antes = await page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length);
await page.getByRole("button", { name: "Pegar Markdown" }).click();
await page.waitForTimeout(500);
check("el panel abre en Markdown y ofrece la otra pestaña", (await page.locator("[data-recorte-modo='web']").count()) === 1);

await page.click("[data-recorte-modo='web']");
await page.waitForTimeout(300);
const htmlRecorte = `<article>
  <h1>Diez reglas para escribir mejor</h1>
  <p>La primera es <b>leer en voz alta</b>.</p>
  <h2>Reglas</h2>
  <ul><li>Cortar adverbios</li><li>Una idea por párrafo</li></ul>
  <blockquote>Si dudás, borrá.</blockquote>
</article>`;
await page.getByLabel("HTML a convertir").fill(htmlRecorte);
await page.fill("[data-recorte-origen]", "https://ejemplo.com/reglas");
await page.waitForTimeout(400);
check("el límite del recorte se dice en la propia pantalla", (await page.locator("[data-recorte-limite]").count()) === 1);

await page.getByRole("button", { name: "Crear página" }).click();
await page.waitForTimeout(1000);

const recorte = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pag = Object.values(st.pages).filter((p) => !p.trashed).find((p) => /reglas para escribir/.test(p.title));
  if (!pag) return null;
  return {
    titulo: pag.title,
    tipos: pag.blocks.map((b) => b.type),
    textos: pag.blocks.map((b) => b.html.replace(/<[^>]+>/g, "")),
    origen: pag.blocks[pag.blocks.length - 1]?.html ?? "",
    seleccionada: st.selectedId === pag.id,
  };
});
check("se crea una página con el título de la página recortada", !!recorte && /reglas para escribir mejor/i.test(recorte.titulo), JSON.stringify(recorte?.titulo));
check("el cuerpo entra como bloques, no como un bloque de texto", (recorte?.tipos ?? []).includes("bulleted") && (recorte?.tipos ?? []).includes("quote"), JSON.stringify(recorte?.tipos));
check("con los ítems de la lista", (recorte?.textos ?? []).some((t) => /Cortar adverbios/.test(t)), JSON.stringify(recorte?.textos));
check("y la dirección de origen al pie", /Recortado de https:\/\/ejemplo\.com\/reglas/.test(recorte?.origen ?? ""), recorte?.origen);
check("la página queda abierta", recorte?.seleccionada === true);
check("se sumó una sola página", (await page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length)) === antes + 1);

/* ---------------------------------------------------------------------- */
grupo("5) un HTML sin contenido no crea una página vacía");

const antesVacio = await page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length);
await page.getByRole("button", { name: "Pegar Markdown" }).click();
await page.waitForTimeout(400);
await page.click("[data-recorte-modo='web']");
await page.getByLabel("HTML a convertir").fill("<script>nada()</script>");
await page.getByRole("button", { name: "Crear página" }).click();
await page.waitForTimeout(600);
const avisoVacio = await page.evaluate(() => document.body.innerText.includes("Pegá algo de Markdown primero"));
check("avisa en vez de crear vacío", avisoVacio || (await page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length)) === antesVacio);
await page.keyboard.press("Escape");

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
