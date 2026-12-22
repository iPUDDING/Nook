/**
 * Verificación del mapa mental (el módulo que no tenía suite).
 *
 * Lo que puede fallar acá, y que se comprueba abajo:
 *
 *  1. que el mapa no dibuje un nodo por entrada del contorno;
 *  2. que la rueda haga zoom **sin** frenar el evento: React registra `wheel`
 *     como pasivo, así que la pinza del trackpad (que llega como `wheel` con
 *     `ctrlKey`) terminaba haciendo zoom a toda la app y no sólo al mapa;
 *  3. que la rueda no respete el tope de 240 %;
 *  4. que los botones + y − no coincidan con el porcentaje que muestran;
 *  5. que «Colapsar todas las ramas» no deje el árbol en la raíz, o que
 *     «Expandir todo» no lo recupere;
 *  6. que la búsqueda no cuente ni cicle las coincidencias;
 *  7. que «Aplicar» en el editor de contornos no cambie el mapa, o que sí
 *     cambie la página (no debe tocarla);
 *  8. que exportar a Markdown no descargue el contorno;
 *  9. que cerrar no cierre.
 *
 * Uso: node scripts/verificar-mapa-mental.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

const dialogo = '[role="dialog"][aria-label="Mapa mental"]';
const nodos = `${dialogo} [data-content] > g`;
const zoomTxt = async () => page.locator(`${dialogo} [data-mapa-zoom]`).innerText();

/** 1 borrador. La página tiene 1 título + 1 idea + 2 sub-ideas = 4 nodos. */
const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = st.createPage(null, { title: "Lanzamiento" });
  st.setBlocks(p, [
    { id: "mm1", type: "heading", html: "Objetivo", indent: 0 },
    { id: "mm2", type: "paragraph", html: "Primera idea", indent: 0 },
    { id: "mm3", type: "paragraph", html: "Detalle fino", indent: 1 },
    { id: "mm4", type: "paragraph", html: "Otra idea", indent: 0 },
  ]);
  st.selectPage(p);
  st.setUI({ mindmapOpen: true });
  return p;
});
await page.waitForSelector(dialogo, { timeout: 10000 });
await page.waitForTimeout(800);

const cuantos = await page.locator(nodos).count();
cuantos === 5
  ? ok("dibuja un nodo por entrada del contorno", `${cuantos} nodos`)
  : mal("dibuja un nodo por entrada del contorno", `esperaba 5, hay ${cuantos}`);

/* ------------------------- 2 y 3: rueda y sus topes ---------------------- */
const rueda = (deltaY, ctrlKey = false) =>
  page.evaluate(
    ({ deltaY, ctrlKey }) =>
      new Promise((resolve) => {
        const svg = document.querySelector("[data-canvas] svg");
        window.addEventListener(
          "wheel",
          (e) => resolve({ defaultPrevented: e.defaultPrevented }),
          { once: true, passive: false },
        );
        svg.dispatchEvent(new WheelEvent("wheel", { deltaY, ctrlKey, bubbles: true, cancelable: true }));
      }),
    { deltaY, ctrlKey },
  );

const antes = await zoomTxt();
const visto = await rueda(-240, true);
await page.waitForTimeout(250);
const despues = await zoomTxt();

antes !== despues
  ? ok("la rueda hace zoom", `${antes} → ${despues}`)
  : mal("la rueda hace zoom", `se quedó en ${antes}`);

visto.defaultPrevented
  ? ok("la rueda frena el evento (no hace zoom a toda la app)")
  : mal("la rueda frena el evento (no hace zoom a toda la app)", "defaultPrevented=false");

// 20 giros hacia adentro: tiene que quedar clavado en 240 %
for (let i = 0; i < 20; i += 1) await rueda(-400, true);
await page.waitForTimeout(250);
(await zoomTxt()) === "240%"
  ? ok("la rueda respeta el tope de 240 %", "240%")
  : mal("la rueda respeta el tope de 240 %", `quedó en ${await zoomTxt()}`);

/* ---------------------------- 4: botones +/− ---------------------------- */
await page.click(`${dialogo} button[aria-label="Alejar"]`);
await page.waitForTimeout(200);
(await zoomTxt()) === "200%"
  ? ok("el botón − divide el zoom y el número lo refleja", "240% → 200%")
  : mal("el botón − divide el zoom y el número lo refleja", `quedó en ${await zoomTxt()}`);

await page.click(`${dialogo} button[aria-label="Acercar"]`);
await page.waitForTimeout(200);
(await zoomTxt()) === "240%"
  ? ok("el botón + multiplica el zoom y el número lo refleja", "200% → 240%")
  : mal("el botón + multiplica el zoom y el número lo refleja", `quedó en ${await zoomTxt()}`);

/* --------------------------- 5: colapsar/expandir ------------------------ */
await page.click(`${dialogo} button[aria-label="Colapsar todas las ramas"]`);
await page.waitForTimeout(350);
const colapsado = await page.locator(nodos).count();
colapsado === 1
  ? ok("colapsar todo deja sólo la raíz", `${colapsado} nodo`)
  : mal("colapsar todo deja sólo la raíz", `quedan ${colapsado}`);

await page.click(`${dialogo} button[aria-label="Expandir todo"]`);
await page.waitForTimeout(350);
const expandido = await page.locator(nodos).count();
expandido === 5
  ? ok("expandir todo recupera el árbol", `${expandido} nodos`)
  : mal("expandir todo recupera el árbol", `quedan ${expandido}`);

/* -------- 5 bis: el clic sobre un nodo y el arrastre del lienzo ---------- */
// El nodo raíz es el ÚLTIMO en el DOM: el layout se arma en post-orden.
const raiz = page.locator(nodos).last();
await raiz.click();
await page.waitForTimeout(350);
const trasClic = await page.locator(nodos).count();
trasClic === 1
  ? ok("el clic en un nodo con hijos lo colapsa", `${trasClic} nodo`)
  : mal("el clic en un nodo con hijos lo colapsa", `quedan ${trasClic} nodos`);

await raiz.click();
await page.waitForTimeout(350);
const trasSegundoClic = await page.locator(nodos).count();
trasSegundoClic === 5
  ? ok("el segundo clic lo vuelve a expandir", `${trasSegundoClic} nodos`)
  : mal("el segundo clic lo vuelve a expandir", `quedan ${trasSegundoClic}`);

const transform = () =>
  page.evaluate((d) => document.querySelector(`${d} [data-content]`).getAttribute("transform"), dialogo);
const panAntes = await transform();
const caja = await page.locator("[data-canvas]").boundingBox();
await page.mouse.move(caja.x + caja.width - 120, caja.y + caja.height - 160);
await page.mouse.down();
await page.mouse.move(caja.x + caja.width - 200, caja.y + caja.height - 220, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
const panDespues = await transform();
panAntes !== panDespues
  ? ok("arrastrar el lienzo lo panea", `${panAntes} → ${panDespues}`)
  : mal("arrastrar el lienzo lo panea", `se quedó en ${panAntes}`);

/* ------------------------------ 6: búsqueda ----------------------------- */
const buscador = page.locator(`${dialogo} input[placeholder="Buscar en el mapa…"]`);
await buscador.fill("idea");
await page.waitForTimeout(350);
const contador1 = await page.locator(`${dialogo} input[placeholder="Buscar en el mapa…"] ~ span`).innerText();
contador1 === "1/2"
  ? ok("la búsqueda cuenta las coincidencias", contador1)
  : mal("la búsqueda cuenta las coincidencias", `mostró «${contador1}»`);

await buscador.press("Enter");
await page.waitForTimeout(350);
const contador2 = await page.locator(`${dialogo} input[placeholder="Buscar en el mapa…"] ~ span`).innerText();
contador2 === "2/2"
  ? ok("Enter cicla las coincidencias", contador2)
  : mal("Enter cicla las coincidencias", `mostró «${contador2}»`);

const resaltados = await page.locator(`${dialogo} [data-content] rect[stroke="#f5b400"]`).count();
resaltados === 2
  ? ok("marca las coincidencias en el dibujo", `${resaltados} resaltadas`)
  : mal("marca las coincidencias en el dibujo", `${resaltados} resaltadas`);

// se limpia con fill: Escape lo toma el atajo global y cierra el mapa entero
await buscador.fill("");
await page.waitForTimeout(250);

/* ------------------- 7: editor de contorno no toca la página ------------- */
const area = page.locator(`${dialogo} aside textarea`);
await area.fill("# Lanzamiento\n- Rama A\n  - Hoja A1\n- Rama B\n");
await page.click(`${dialogo} aside button:has-text("Aplicar")`);
await page.waitForTimeout(450);

const nodosTrasEditar = await page.locator(nodos).count();
nodosTrasEditar === 4
  ? ok("«Aplicar» reconstruye el mapa con el contorno editado", `${nodosTrasEditar} nodos`)
  : mal("«Aplicar» reconstruye el mapa con el contorno editado", `${nodosTrasEditar} nodos`);

const textos = await page.evaluate(
  (d) => [...document.querySelectorAll(`${d} [data-content] > g text`)].map((t) => t.textContent),
  dialogo,
);
textos.includes("Hoja A1")
  ? ok("el nodo nuevo se dibuja con su texto", "Hoja A1")
  : mal("el nodo nuevo se dibuja con su texto", textos.slice(0, 6).join(" | "));

const bloquesIntactos = await page.evaluate((id) => {
  const p = window.__nookStore.getState().pages[id];
  return p.blocks.map((b) => b.id).join(",");
}, pagina);
bloquesIntactos === "mm1,mm2,mm3,mm4"
  ? ok("editar el contorno no toca los bloques de la página", bloquesIntactos)
  : mal("editar el contorno no toca los bloques de la página", bloquesIntactos);

/* --------------------- 8: exportar el contorno a Markdown ---------------- */
await page.click(`${dialogo} button:has-text("Exportar")`);
await page.waitForTimeout(300);
const [descarga] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.click(`${dialogo} button:has-text("Markdown (.md)")`),
]);
const nombreMd = descarga.suggestedFilename();
const ruta = await descarga.path();
let md = "";
if (ruta) {
  const fs = await import("node:fs/promises");
  md = await fs.readFile(ruta, "utf8");
}
nombreMd.endsWith(".md")
  ? ok("el archivo exportado se llama .md", nombreMd)
  : mal("el archivo exportado se llama .md", nombreMd);
md.startsWith("# Lanzamiento") && md.includes("Hoja A1")
  ? ok("el Markdown exportado trae el contorno", md.split("\n")[0])
  : mal("el Markdown exportado trae el contorno", JSON.stringify(md.slice(0, 60)));

/* ------------------------------- 9: cerrar ------------------------------ */
await page.click(`${dialogo} button[aria-label="Cerrar mapa"]`);
await page.waitForTimeout(400);
(await page.locator(dialogo).count()) === 0
  ? ok("el botón de cerrar cierra el mapa")
  : mal("el botón de cerrar cierra el mapa");

const sigueLaPagina = await page.locator("[data-block-id]").count();
sigueLaPagina > 0
  ? ok("al cerrar, la página sigue abierta detrás", `${sigueLaPagina} bloques`)
  : mal("al cerrar, la página sigue abierta detrás");

errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
