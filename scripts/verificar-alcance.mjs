/**
 * Verificación de la ola 48 — «Qué no hay, y por qué».
 *
 * El informe comparativo cierra con ocho funciones que piden plataforma. Esta
 * suite comprueba que estén **en la app**, abiertas con clics de verdad, con su
 * motivo y con lo que hay en su lugar; y que no se pueda confundir con una lista
 * de deseos: no se promete nada.
 */
import { chromium } from "playwright";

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
const page = await (await b.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForTimeout(600);

/* ---------------------------------------------------------------------- */
grupo("1) se llega desde Configuración con un clic");

await page.keyboard.press("Control+,");
await page.waitForTimeout(600);
// Configuración abre en «Apariencia»: hay que ir a «Datos»
await page.getByRole("button", { name: /^Datos$/ }).first().click();
await page.waitForTimeout(400);
check("el botón está en la pestaña Datos", (await page.locator("[data-alcance-abrir]").count()) === 1);

await page.click("[data-alcance-abrir]");
await page.waitForTimeout(600);
const abierto = await page.evaluate(() => {
  const modal = document.querySelector("[data-alcance-lista]")?.closest("[role=dialog]");
  return {
    abierto: !!modal,
    titulo: modal?.textContent?.includes("Qué no hay, y por qué") ?? false,
    items: [...document.querySelectorAll("[data-alcance-item]")].map((n) => n.getAttribute("data-alcance-item")),
    conMotivo: [...document.querySelectorAll("[data-alcance-item]")].every(
      (n) => (n.querySelectorAll("p")[0]?.textContent ?? "").length > 60,
    ),
    suLugar: document.querySelectorAll("[data-alcance-en-su-lugar]").length,
    promesas: /próximamente|proximamente|coming soon/i.test(modal?.textContent ?? ""),
  };
});
check("el panel se abre", abierto.abierto && abierto.titulo);
check("lista las ocho funciones que no entran", abierto.items.length === 8, JSON.stringify(abierto.items));
check("con los números del informe", ["#24", "#35", "#43", "#48", "#49", "#52", "#55", "#57"].every((n) => abierto.items.includes(n)), JSON.stringify(abierto.items));
check("cada una con su motivo escrito", abierto.conMotivo);
check("y con lo que hay en su lugar cuando lo hay", abierto.suLugar >= 6, String(abierto.suLugar));
check("nada dice «próximamente»: no se promete fecha", !abierto.promesas);

/* ---------------------------------------------------------------------- */
grupo("2) el panel cierra como cualquier otro");

await page.keyboard.press("Escape");
await page.waitForTimeout(400);
check("Escape lo cierra", (await page.locator("[data-alcance-lista]").count()) === 0);
check("y Configuración también quedó cerrada", (await page.locator("[data-settings]").count()) === 0);

/* ---------------------------------------------------------------------- */
grupo("3) lo que dice es coherente con lo que hay");

const promesas = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const todos = Object.values(st.pages);
  // ninguna de las ocho debería existir como pantalla: si aparece una, la lista miente
  return {
    paginas: todos.length,
    hayMapa: todos.some((p) => /mapa con direcciones|incidentes|chat del equipo/i.test(p.title)),
  };
});
check("no hay una página de «mapas», «incidentes» ni «chat» que contradiga la lista", !promesas.hayMapa, JSON.stringify(promesas));

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
