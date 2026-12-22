/**
 * Auditoría de superficies: abre todo y anota lo que se rompe.
 *
 * No es una suite de aceptación (no afirma nada): es el barrido que se corre
 * cuando hay que buscar problemas en vez de comprobar lo que ya se sabe. Deja un
 * informe por consola con los errores de cada superficie.
 *
 * Uso: node scripts/auditar-superficies.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
const page = await ctx.newPage();

let errores = [];
let superficie = "inicio";
page.on("pageerror", (e) => errores.push(`[${superficie}] pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(`[${superficie}] console: ${m.text().slice(0, 140)}`);
});
page.on("dialog", async (d) => {
  errores.push(`[${superficie}] dialog inesperado: ${d.message()}`);
  await d.dismiss();
});

const informe = [];
const anotar = (nombre, dato) => informe.push({ nombre, ...dato });

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);

/* ---------------------------- 1. las 9 vistas ---------------------------- */
const baseId = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Auditoría",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        { id: "pe", name: "Estado", type: "status", options: [
          { id: "e1", name: "Pendiente", color: "gray" },
          { id: "e2", name: "En curso", color: "blue" },
          { id: "e3", name: "Hecho", color: "green" },
        ] },
        { id: "pn", name: "Monto", type: "number", numberFormat: "moneda" },
        { id: "pf", name: "Vence", type: "date" },
        { id: "pq", name: "Quién", type: "person" },
        { id: "pp", name: "Avance", type: "progreso" },
      ],
      rows: [1, 2, 3, 4].map((n) => ({
        id: `a${n}`,
        cells: {
          title: `Fila ${n}`,
          pe: ["e1", "etotal".slice(0, 2), "e3", "e1"][n - 1],
          pn: 1000 * n,
          pf: `2026-12-0${n}`,
          pq: ["p2", "p3", "p2", "p4"][n - 1],
          pp: 25 * n,
        },
        createdAt: Date.now() - n * 86400000,
      })),
      view: "table",
      groupBy: "pe",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(900);

const VISTAS = ["table", "board", "list", "gallery", "timeline", "calendar", "feed", "form", "chart"];
for (const vista of VISTAS) {
  superficie = `vista ${vista}`;
  errores = errores.slice();
  const antes = errores.length;
  await page.evaluate(({ id, vista }) => window.__nookStore.getState().setView(id, vista), { id: baseId, vista });
  await page.waitForTimeout(700);
  const medida = await page.evaluate(() => ({
    filas: document.querySelectorAll("[data-row-id]").length,
    tarjetas: document.querySelectorAll("[data-card-id], [data-board-card], [data-gallery-card]").length,
    texto: (document.getElementById("page-scroll")?.textContent ?? "").replace(/\s+/g, " ").length,
    vacio: /No hay (filas|nada|resultados)/i.test(document.getElementById("page-scroll")?.textContent ?? ""),
  }));
  anotar(`vista ${vista}`, { ...medida, erroresNuevos: errores.length - antes });
}

/* -------------------- 2. formato de número con moneda -------------------- */
superficie = "formato de número";
await page.evaluate((id) => window.__nookStore.getState().setView(id, "table"), baseId);
await page.waitForTimeout(600);
const montos = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const prop = st.pages[id].database.properties.find((p) => p.name === "Monto");
  const texto = document.getElementById("page-scroll")?.textContent ?? "";
  return { formatos: ["1000", "2.000", "2000", "$", "1.000"].filter((f) => texto.includes(f)), prop: prop?.numberFormat };
}, baseId);
anotar("formato de número (moneda)", { ...montos, esperado: "1000 → «1.000» con numberFormat=moneda" });

/* --------------------------- 3. los paneles ----------------------------- */
const PANELES = [
  ["comentarios", "[data-comentarios-btn]"],
  ["mis tareas", '[data-util="mis-tareas"]'],
  ["bandeja", '[data-util="bandeja"]'],
  ["plantillas", '[data-util="plantillas"]'],
];
for (const [nombre, selector] of PANELES) {
  superficie = `panel ${nombre}`;
  const antes = errores.length;
  await page.locator(selector).first().click({ force: true });
  await page.waitForTimeout(700);
  const abierto = await page.evaluate(
    () => !!document.querySelector("[data-comentarios],[data-mis-tareas],[data-bandeja],[data-plantillas]"),
  );
  anotar(`panel ${nombre}`, { abierto, erroresNuevos: errores.length - antes });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  // el panel lateral de comentarios no se cierra con esc: se cierra por su botón
  await page.locator("[data-comentarios-cerrar], [data-mis-tareas-cerrar], [data-bandeja-cerrar], [data-plantillas-cerrar]").first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(300);
}

superficie = "mapa de enlaces";
{
  const antes = errores.length;
  await page.locator("[data-root-drop]").first().click();
  await page.waitForTimeout(400);
  await page.locator('[data-menu="mapa"]').click();
  await page.waitForTimeout(800);
  const nodos = await page.evaluate(() => document.querySelectorAll("[data-grafo-nodo]").length);
  anotar("mapa de enlaces", { nodos, erroresNuevos: errores.length - antes });
  await page.locator("[data-grafo-cerrar]").click();
  await page.waitForTimeout(300);
}

/* -------------------------- 4. paleta y ajustes -------------------------- */
superficie = "paleta ⌘K";
{
  const antes = errores.length;
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);
  await page.keyboard.type("auditoria");
  await page.waitForTimeout(500);
  const items = await page.evaluate(() => document.querySelectorAll("[data-item-id]").length);
  anotar("paleta ⌘K", { items, erroresNuevos: errores.length - antes });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
}

superficie = "configuración";
{
  const antes = errores.length;
  await page.evaluate(() => window.__nookStore.getState().setUI({ settingsOpen: true }));
  await page.waitForTimeout(700);
  const pestanas = await page.evaluate(() => [...document.querySelectorAll("[data-ajustes-tab], [data-settings-tab]")].map((n) => n.getAttribute("data-ajustes-tab") ?? n.getAttribute("data-settings-tab")));
  const abierto = await page.evaluate(() => !!document.querySelector("[data-settings], [role='dialog'][aria-label*='justes']"));
  anotar("configuración", { abierto, pestanas: pestanas.length, erroresNuevos: errores.length - antes });
  await page.evaluate(() => window.__nookStore.getState().setUI({ settingsOpen: false }));
  await page.waitForTimeout(300);
}

/* ------------------------- 5. editor: lo básico -------------------------- */
superficie = "editor";
{
  const antes = errores.length;
  // una base no tiene editor: se busca una página de texto de las de ejemplo
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const texto = Object.values(st.pages).find((p) => !p.database && !p.trashed && p.blocks.length > 1);
    if (texto) st.selectPage(texto.id);
  });
  await page.waitForTimeout(800);
  const edit = page.locator('[data-block-id] [contenteditable="true"]').first();
  await edit.click();
  await page.keyboard.type("Probando el editor ");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("en negrita");
  await page.waitForTimeout(400);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+Shift+z");
  await page.waitForTimeout(300);
  const guardado = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const p = st.pages[st.selectedId];
    return (p.blocks[0]?.html ?? "").slice(0, 80);
  });
  anotar("editor: escribir, negrita, deshacer", { guardado, erroresNuevos: errores.length - antes });
}

await browser.close();

/* ------------------------------- informe -------------------------------- */
console.log("\n=== AUDITORÍA DE SUPERFICIES ===\n");
for (const i of informe) {
  const { nombre, ...resto } = i;
  console.log(`${nombre}: ${JSON.stringify(resto)}`);
}
console.log("\n--- errores de consola / página ---");
if (errores.length === 0) console.log("  (ninguno)");
else for (const e of [...new Set(errores)]) console.log(`  ${e}`);
console.log("");
