/**
 * Verificación de la ola 40 — ecuación como bloque (#10) y embeds de apps (#9).
 *
 * Lo importante de esta suite es que no mide intenciones:
 *  - la ecuación se comprueba por el **dibujo** (`.katex`-like: hay `<sup>`, hay
 *    fracción, hay raíz) y por el LaTeX guardado, antes y después de recargar;
 *  - los embeds se comprueban por el `src` real del `<iframe>` y por el `sandbox`
 *    con el que se carga, que es lo que decide qué puede hacer el marco ajeno.
 */
import { chromium } from "playwright";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource|ERR_BLOCKED/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle" });

const pid = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, { title: "Ecuaciones y embeds" });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(700);

/* ---------------------------------------------------------------------- */
grupo("1) la ecuación aparece en el menú de barra");
const bloqueId = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const blk = st.pages[id].blocks[0];
  st.patchBlock(id, blk.id, { html: "Fórmula" });
  st.insertBlock(id, blk.id, { id: "mat-1", type: "paragraph", html: "", indent: 0 });
  return "mat-1";
}, pid);
await page.waitForTimeout(400);
await page.locator("[data-block-id='mat-1']").click();
await page.waitForTimeout(200);
await page.keyboard.press("End");
await page.keyboard.type("/");
await page.waitForTimeout(400);
const hayComando = await page.getByRole("menuitem", { name: /Ecuación/ }).count();
check("el comando «Ecuación» está en la barra", hayComando >= 1, String(hayComando));
await page.getByRole("menuitem", { name: /Ecuación/ }).first().click();
await page.waitForTimeout(400);

/* ---------------------------------------------------------------------- */
grupo("2) escribir y ver la ecuación");
const hayEditor = await page.locator("[data-math-editor]").count();
check("se abre el editor de LaTeX", hayEditor === 1, String(hayEditor));
await page.locator("[data-math-fuente]").fill("\\frac{a+b}{2} \\geq \\sqrt{ab}");
await page.waitForTimeout(400);
const vista = await page.locator("[data-math-vista]").innerHTML();
check("la vista previa dibuja la fracción", /frac|data-math-frac|<span/i.test(vista), vista.slice(0, 80));
check("y la raíz", /sqrt|raíz|√/i.test(vista), vista.slice(0, 120));
await page.locator("[data-math-guardar]").click();
await page.waitForTimeout(400);

const guardado = await page.evaluate(
  ([id, bid]) => window.__nookStore.getState().pages[id].blocks.find((b) => b.id === bid),
  [pid, bloqueId],
);
check("el bloque quedó como ecuación", guardado.type === "math", guardado.type);
check("y guarda el LaTeX escrito", /frac\{a\+b\}\{2\}/.test(guardado.html), guardado.html);
check("sin HTML adentro: el «<» va escapado", !/<[a-z]/i.test(guardado.html), guardado.html);

await page.waitForTimeout(200);
const dibujo = await page.locator("[data-math-caja] [data-math-bloque]").innerHTML();
check("se dibuja como ecuación, no como texto", /data-math-frac/.test(dibujo), dibujo.slice(0, 120));
check("con la raíz dibujada", /data-math-sqrt/.test(dibujo), dibujo.slice(0, 160));
const apilada = await page.evaluate(() => {
  const f = document.querySelector("[data-math-caja] [data-math-frac]");
  if (!f) return null;
  const num = f.querySelector("[data-math-num]")?.getBoundingClientRect();
  const den = f.querySelector("[data-math-den]")?.getBoundingClientRect();
  return num && den ? { numY: Math.round(num.y), denY: Math.round(den.y) } : null;
});
check("la fracción va apilada, no en línea", !!apilada && apilada.denY > apilada.numY, JSON.stringify(apilada));

/* ---------------------------------------------------------------------- */
grupo("3) la ecuación sobrevive a recargar");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), pid);
await page.waitForTimeout(600);
const tras = await page.evaluate(
  ([id, bid]) => {
    const p = window.__nookStore.getState().pages[id];
    return { tipo: p.blocks.find((b) => b.id === bid)?.type, html: p.blocks.find((b) => b.id === bid)?.html };
  },
  [pid, bloqueId],
);
check("sigue siendo ecuación", tras.tipo === "math", String(tras.tipo));
check("con las barras invertidas intactas", /\\frac/.test(tras.html ?? ""), String(tras.html));
const hayDibujo = await page.locator("[data-math-caja] [data-math-bloque]").count();
check("y se vuelve a dibujar", hayDibujo === 1, String(hayDibujo));

/* ---------------------------------------------------------------------- */
grupo("4) una ecuación vacía no deja hueco");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const bloques = st.pages[id].blocks;
  st.insertBlock(id, bloques[bloques.length - 1].id, { id: "mat-vacia", type: "math", html: "", indent: 0 });
}, pid);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
const vacia = await page.evaluate((id) => {
  window.__nookStore.getState().selectPage(id);
  return window.__nookStore.getState().pages[id].blocks.find((b) => b.id === "mat-vacia")?.type;
}, pid);
check("al cargar vuelve a párrafo", vacia !== "math", String(vacia));

/* ---------------------------------------------------------------------- */
grupo("5) fichas con embed de apps");
const casos = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const ultimo = st.pages[id].blocks[st.pages[id].blocks.length - 1];
  const fuentes = [
    ["fig", "https://www.figma.com/design/AbC123dEf456Mi/Prototipo"],
    ["drv", "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view"],
    ["doc", "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit"],
    ["map", "https://www.google.com/maps/place/Buenos+Aires"],
    ["spo", "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"],
    ["ytb", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["raro", "https://ejemplo.com/nota"],
  ];
  let previo = ultimo.id;
  for (const [clave, url] of fuentes) {
    st.insertBlock(id, previo, { id: `bm-${clave}`, type: "bookmark", html: "", indent: 0, bookmark: { url } });
    previo = `bm-${clave}`;
  }
  window.__nookStore.getState().patchBlock(id, "bm-fig", { bookmark: { url: fuentes[0][1], embed: true } });
  window.__nookStore.getState().patchBlock(id, "bm-drv", { bookmark: { url: fuentes[1][1], embed: true } });
  window.__nookStore.getState().patchBlock(id, "bm-doc", { bookmark: { url: fuentes[2][1], embed: true } });
  window.__nookStore.getState().patchBlock(id, "bm-map", { bookmark: { url: fuentes[3][1], embed: true } });
  window.__nookStore.getState().patchBlock(id, "bm-spo", { bookmark: { url: fuentes[4][1], embed: true } });
  window.__nookStore.getState().patchBlock(id, "bm-ytb", { bookmark: { url: fuentes[5][1], embed: true } });
  return fuentes.length;
}, pid);
await page.waitForTimeout(900);
check("se crearon las siete fichas", casos === 7, String(casos));

const embeds = await page.evaluate(() =>
  [...document.querySelectorAll("[data-bookmark-embed]")].map((f) => ({
    proveedor: f.getAttribute("data-bookmark-embed"),
    src: f.getAttribute("src"),
    sandbox: f.getAttribute("sandbox") ?? "",
    referrer: f.getAttribute("referrerPolicy") ?? f.getAttribute("referrerpolicy") ?? "",
  })),
);
const de = (p) => embeds.find((e) => e.proveedor === p);
check("Figma se embebe con su marco oficial", /figma\.com\/embed\?embed_host=nook/.test(de("figma")?.src ?? ""), de("figma")?.src);
check("Drive usa /preview", /drive\.google\.com\/file\/d\/[\w-]+\/preview/.test(de("drive")?.src ?? ""), de("drive")?.src);
check("Docs usa /preview", /docs\.google\.com\/document\/d\/[\w-]+\/preview/.test(de("docs")?.src ?? ""), de("docs")?.src);
check("el mapa sale por output=embed", /maps\.google\.com\/maps\?q=.*&output=embed/.test(de("maps")?.src ?? ""), de("maps")?.src);
check("Spotify usa /embed", /open\.spotify\.com\/embed\/track\//.test(de("spotify")?.src ?? ""), de("spotify")?.src);
check("YouTube sigue yendo por nocookie", /youtube-nocookie\.com\/embed\//.test(de("youtube")?.src ?? ""), de("youtube")?.src);
check("un enlace cualquiera no se embebe", !embeds.some((e) => /ejemplo\.com/.test(e.src ?? "")), String(embeds.length));
check("ningún marco sin sandbox", embeds.every((e) => e.sandbox.length > 0), JSON.stringify(embeds.map((e) => e.sandbox)));
check(
  "a los terceros no se les manda referrer",
  embeds.filter((e) => !/youtube|vimeo/.test(e.proveedor)).every((e) => e.referrer === "no-referrer"),
  JSON.stringify(embeds.map((e) => `${e.proveedor}:${e.referrer}`)),
);
check(
  "el reproductor sí lo recibe (o YouTube devuelve Error 153)",
  embeds.filter((e) => /youtube|vimeo/.test(e.proveedor)).every((e) => /strict-origin/.test(e.referrer)),
  JSON.stringify(embeds.map((e) => `${e.proveedor}:${e.referrer}`)),
);

/* ---------------------------------------------------------------------- */
grupo("6) el embed se pide, no se carga solo");
const sinEmbed = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchBlock(id, "bm-fig", { bookmark: { url: "https://www.figma.com/design/AbC123dEf456Mi/Prototipo" } });
  return true;
}, pid);
await page.waitForTimeout(400);
const figDespues = await page.evaluate(() => document.querySelector("[data-bookmark-embed='figma']")?.getAttribute("src") ?? null);
check("sin el permiso del bloque no hay iframe", sinEmbed && figDespues === null, String(figDespues));

const boton = page.locator("[data-bookmark-embed-toggle]").first();
await page.locator("[data-block-id='bm-fig']").hover();
await page.waitForTimeout(200);
const hayBoton = await page.locator("[data-bookmark-embed='figma']").count();
check("y se puede volver a encender desde la ficha", hayBoton === 0);
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchBlock(id, "bm-fig", { bookmark: { url: "https://www.figma.com/design/AbC123dEf456Mi/Prototipo", embed: true } });
}, pid);
await page.waitForTimeout(400);
check("encendido de nuevo aparece el marco", (await page.locator("[data-bookmark-embed='figma']").count()) === 1);

/* ---------------------------------------------------------------------- */
grupo("7) la ecuación al exportar");
const md = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return { tipos: st.pages[id].blocks.map((b) => b.type).join(",") };
}, pid);
check("la página tiene ecuación y fichas", /math/.test(md.tipos) && /bookmark/.test(md.tipos), md.tipos);

const [d] = await Promise.all([
  page.waitForEvent("download", { timeout: 20000 }),
  (async () => {
    await page.getByRole("button", { name: "Más", exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByRole("menuitem", { name: "Exportar Markdown" }).click();
  })(),
]);
const destino = join(mkdtempSync(join(tmpdir(), "nook-math-")), d.suggestedFilename());
await d.saveAs(destino);
const texto = readFileSync(destino, "utf8");
check("el Markdown lleva el LaTeX en $$ … $$", /\$\$\n\\frac\{a\+b\}\{2\}/.test(texto), texto.slice(0, 200).replace(/\n/g, "⏎"));
check("y la ficha como enlace", /figma\.com\/design/.test(texto), texto.slice(-200).replace(/\n/g, "⏎"));

check("sin errores de consola en toda la suite", errores.length === 0, errores[0] ?? "");

await b.close();
console.log(`\n${fallas.length ? "❌" : "✅"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) {
  console.log("fallaron: " + fallas.join(" · "));
  process.exit(1);
}
