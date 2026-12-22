/**
 * Verificación del índice de la página.
 *
 * Sale del pedido más repetido de las comunidades del rubro: «me cuesta navegar
 * las páginas largas, agreguen un índice con enlaces» (y el índice nativo, que
 * además no ve los encabezados de adentro de un toggle cerrado). Lo que puede
 * fallar acá:
 *
 *  1. que el panel no abra desde la barra superior;
 *  2. que no liste un ítem por encabezado (o que liste los que no son);
 *  3. que respete mal la jerarquía: el nivel tiene que venir del tipo de bloque;
 *  4. que al hacer clic no desplace la página hasta el bloque;
 *  5. que no marque como activa la sección en la que está parado el lector;
 *  6. que cuente encabezados que están dentro de un toggle cerrado;
 *  7. que no avise cuando la página no tiene encabezados;
 *  8. que el atajo ⌘⇧O no abra y cierre.
 *
 * Uso: node scripts/verificar-indice.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });

const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

const panel = "[data-indice]";
const items = `${panel} [data-indice-item]`;

/* ------------------- 0. una página larga con jerarquía ------------------- */
const creada = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = st.createPage(null, { title: "Manual de operaciones" });
  const relleno = (id, texto) => ({ id, type: "paragraph", html: texto, indent: 0 });
  st.setBlocks(p, [
    { id: "ix-h1", type: "h1", html: "Introducción", indent: 0 },
    relleno("ix-r1", "Primer párrafo de la introducción, con su texto de relleno."),
    { id: "ix-h2", type: "h2", html: "Alcance del <strong>manual</strong>", indent: 0 },
    relleno("ix-r2", "Otro párrafo para dar altura a la página."),
    relleno("ix-r3", "Un párrafo más, también de relleno, para que haya que desplazar."),
    { id: "ix-toggle", type: "toggle", html: "Anexos", indent: 0, collapsed: true },
    { id: "ix-h3-oculto", type: "h3", html: "Anexo escondido", indent: 1 },
    { id: "ix-h1-2", type: "h1", html: "Procedimientos", indent: 0 },
    // varias filas de relleno: sin altura no hay adónde desplazar y el salto no
    // se puede medir
    ...Array.from({ length: 14 }, (_, i) =>
      relleno(`ix-r4-${i}`, `Paso ${i + 1} del procedimiento, con su texto de relleno.`),
    ),
  ]);
  st.selectPage(p);
  st.setUI({ outlineOpen: false });
  return p;
});
await page.waitForTimeout(900);

/* ----------------------- 1. abre desde la barra -------------------------- */
(await page.locator(panel).count()) === 0
  ? ok("el índice arranca cerrado")
  : mal("el índice arranca cerrado");

await page.locator("[data-outline-toggle]").click();
await page.waitForSelector(panel, { timeout: 10000 });
await page.waitForTimeout(300);
ok("el botón de la barra abre el índice");

/* --------------------- 2 y 3. ítems y jerarquía ------------------------- */
const listado = await page.evaluate((p) => {
  const nodos = [...document.querySelectorAll(`${p} [data-indice-item]`)];
  return nodos.map((n) => ({
    id: n.getAttribute("data-indice-item"),
    nivel: Number(n.getAttribute("data-indice-nivel")),
    texto: n.textContent?.trim() ?? "",
  }));
}, panel);

listado.length === 3
  ? ok("lista un ítem por encabezado visible", listado.map((s) => s.texto).join(" · "))
  : mal("lista un ítem por encabezado visible", JSON.stringify(listado));

listado.map((s) => s.nivel).join(",") === "1,2,1"
  ? ok("el nivel de cada sección sale del tipo de bloque", listado.map((s) => s.nivel).join(","))
  : mal("el nivel de cada sección sale del tipo de bloque", listado.map((s) => s.nivel).join(","));

listado.some((s) => s.texto === "Alcance del manual")
  ? ok("el texto sale limpio, sin el HTML del bloque", "Alcance del manual")
  : mal("el texto sale limpio, sin el HTML del bloque", JSON.stringify(listado.map((s) => s.texto)));

/* ------------- 6. un encabezado dentro de un toggle cerrado ------------- */
listado.some((s) => s.id === "ix-h3-oculto")
  ? mal("no cuenta los encabezados de un toggle cerrado")
  : ok("no cuenta los encabezados de un toggle cerrado");

await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchBlock(id, "ix-toggle", { collapsed: false });
}, creada);
await page.waitForTimeout(500);
const conToggleAbierto = await page.evaluate(
  (p) => [...document.querySelectorAll(`${p} [data-indice-item]`)].map((n) => n.getAttribute("data-indice-item")),
  panel,
);
conToggleAbierto.includes("ix-h3-oculto")
  ? ok("al abrir el toggle, su encabezado entra al índice", `${conToggleAbierto.length} secciones`)
  : mal("al abrir el toggle, su encabezado entra al índice", JSON.stringify(conToggleAbierto));

/* ------------------- 4 y 5. salto y sección activa ---------------------- */
const distancia = () =>
  page.evaluate(() => {
    const contenedor = document.getElementById("page-scroll");
    const bloque = document.querySelector('[data-block-id="ix-h1-2"]');
    if (!contenedor || !bloque) return null;
    return Math.round(bloque.getBoundingClientRect().top - contenedor.getBoundingClientRect().top);
  });

const antesDelSalto = await distancia();
await page.locator(`${panel} [data-indice-item="ix-h1-2"]`).click();
await page.waitForTimeout(1200);
const despuesDelSalto = await distancia();

antesDelSalto !== null && despuesDelSalto !== null && despuesDelSalto < antesDelSalto && Math.abs(despuesDelSalto) <= 140
  ? ok("el clic lleva la sección al principio de la ventana", `${antesDelSalto} px → ${despuesDelSalto} px`)
  : mal("el clic lleva la sección al principio de la ventana", JSON.stringify({ antesDelSalto, despuesDelSalto }));

const activa = await page.evaluate(
  (p) => document.querySelector(`${p} [data-indice-activo]`)?.getAttribute("data-indice-item") ?? null,
  panel,
);
activa === "ix-h1-2"
  ? ok("la sección donde está el lector queda marcada", activa)
  : mal("la sección donde está el lector queda marcada", String(activa));

/* ------------------------- 8. el atajo ⌘⇧O ----------------------------- */
await page.keyboard.press("Control+Shift+o");
await page.waitForTimeout(400);
(await page.locator(panel).count()) === 0
  ? ok("⌘⇧O cierra el índice")
  : mal("⌘⇧O cierra el índice");

await page.keyboard.press("Control+Shift+o");
await page.waitForTimeout(400);
(await page.locator(panel).count()) === 1
  ? ok("⌘⇧O lo vuelve a abrir")
  : mal("⌘⇧O lo vuelve a abrir");

/* --------------------- 7. página sin encabezados ----------------------- */
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = st.createPage(null, { title: "Sin títulos" });
  st.setBlocks(p, [{ id: "ix-plano", type: "paragraph", html: "Sólo un párrafo suelto.", indent: 0 }]);
  st.selectPage(p);
});
await page.waitForTimeout(800);
const vacio = await page.evaluate((p) => ({
  panel: !!document.querySelector(p),
  mensaje: !!document.querySelector(`${p} [data-indice-vacio]`),
  cuenta: document.querySelector(`${p} [data-indice-cuenta]`)?.textContent?.trim() ?? null,
}), panel);
vacio.panel && vacio.mensaje && vacio.cuenta === "0"
  ? ok("avisa cuando la página no tiene encabezados", `contador ${vacio.cuenta}`)
  : mal("avisa cuando la página no tiene encabezados", JSON.stringify(vacio));

/* ------------------------- cerrar con la ✕ ----------------------------- */
await page.locator(`${panel} button[aria-label="Cerrar índice"]`).click();
await page.waitForTimeout(300);
(await page.locator(panel).count()) === 0 ? ok("la ✕ cierra el índice") : mal("la ✕ cierra el índice");

errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
