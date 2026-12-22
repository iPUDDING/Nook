/**
 * Verificación de accesibilidad con axe-core.
 *
 * Qué se comprueba y por qué (auditoría de la 0.66.0): la app tenía 58 nodos con
 * falla en la pantalla de inicio —37 campos de edición sin nombre accesible, 3
 * casillas sin nombre (crítico), 16 textos con contraste 1,95 y 2,19 y ningún
 * <h1>—. Nada de eso se veía en las suites de comportamiento, porque todas
 * comprueban que la app *haga* cosas, no que se pueda *usar* con un lector de
 * pantalla.
 *
 * Criterio: **cero violaciones** en cada pantalla medida (claro, oscuro, base de
 * datos, configuración y móvil). Si una regla no se puede llevar a cero, no se
 * silencia acá: se arregla en el componente o se documenta en el README.
 *
 * Uso: node scripts/verificar-accesibilidad.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const aqui = dirname(fileURLToPath(import.meta.url));
const axeFuente = readFileSync(join(aqui, "..", "node_modules", "axe-core", "axe.min.js"), "utf8");

const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();

/** Corre axe en la página actual y devuelve las violaciones. */
async function medir(page) {
  await page.addScriptTag({ content: axeFuente });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, {
      resultTypes: ["violations"],
      // El chrome de la app usa muchos `div` con rol; no se piden pautas AAA.
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
    });
    return r.violations.map((v) => ({
      id: v.id,
      impacto: v.impact,
      n: v.nodes.length,
      ejemplo: v.nodes[0]?.target?.join(" ") ?? "",
      detalle: (v.nodes[0]?.any?.[0]?.message ?? "").slice(0, 120),
    }));
  });
}

function informar(pantalla, violaciones) {
  if (!violaciones.length) {
    ok(`${pantalla}: sin violaciones de accesibilidad`);
    return;
  }
  const total = violaciones.reduce((a, v) => a + v.n, 0);
  mal(
    `${pantalla}: sin violaciones de accesibilidad`,
    `${total} nodos · ${violaciones.map((v) => `${v.id}(${v.n})`).join(", ")} · ej: ${violaciones[0].ejemplo} · ${violaciones[0].detalle}`,
  );
}

/* ---------------------------------- escritorio --------------------------- */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });
await page.waitForTimeout(400);

informar("inicio (claro)", await medir(page));

// Tema oscuro: los colores son variables CSS, así que hay que medirlos aparte.
await page.evaluate(() => window.__nookStore?.getState().setTheme("dark"));
await page.waitForTimeout(500);
informar("inicio (oscuro)", await medir(page));
await page.evaluate(() => window.__nookStore?.getState().setTheme("light"));
await page.waitForTimeout(400);

// Base de datos: es la pantalla con más controles por metro cuadrado.
const aBase = page.locator("text=Roadmap de producto").first();
if (await aBase.count()) {
  await aBase.click();
  await page.waitForTimeout(900);
  informar("base de datos (tabla)", await medir(page));
} else {
  mal("base de datos (tabla): sin violaciones de accesibilidad", "no se encontró la base de ejemplo");
}

// Configuración: formularios, selectores y textos chicos.
await page.evaluate(() => window.__nookStore?.getState().setUI({ settingsOpen: true }));
await page.waitForTimeout(800);
informar("configuración", await medir(page));
await page.evaluate(() => window.__nookStore?.getState().setUI({ settingsOpen: false }));

/* ------------------------------------ móvil ------------------------------ */
const movil = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
const pm = await movil.newPage();
await pm.goto(BASE, { waitUntil: "networkidle" });
await pm.waitForSelector("[data-block-id]", { timeout: 20000 });
await pm.waitForTimeout(500);
informar("inicio (móvil 390 px)", await medir(pm));

/* ---------------------------------------------------------------------------
   Objetivos táctiles (WCAG 2.5.8): **pendiente**, va en la ola de móvil.
   Medido hoy: 178 de 212 controles de la barra superior están por debajo de
   24×24 px a 390 px de ancho. No se silencia acá: se deja escrito en el README y
   en AUDIT_AND_ROADMAP.md, y lo verificará `verificar-movil.mjs` cuando la barra
   se reorganice.
   ------------------------------------------------------------------------- */

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
