/**
 * Verificación de la frontera de error.
 *
 * Qué puede fallar y por eso se comprueba:
 *
 *  1. que un error de render deje una **página en blanco** (lo que pasaba hasta la
 *     0.67.0): el usuario no ve mensaje y no puede sacar su trabajo;
 *  2. que la pantalla de rescate no ofrezca el **respaldo** o que el archivo baje
 *     vacío o sin páginas;
 *  3. que «Reintentar» no devuelva la app a la vida cuando el problema ya no está;
 *  4. que el workspace se pierda por el camino (es lo único irreemplazable);
 *  5. que aparezca una petición de red con todo esto en marcha (la app no habla
 *     con nadie, ni siquiera cuando se rompe).
 *
 * Para forzar el fallo se usa el gancho `nook-romper-render` de
 * `components/FronteraDeError.tsx`, que sólo se activa si alguien escribe esa
 * clave a mano: nunca se dispara solo.
 *
 * Uso: node scripts/verificar-errores.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const externas = [];
page.on("request", (r) => {
  const u = new URL(r.url());
  if (!["127.0.0.1", "localhost"].includes(u.hostname) && !u.protocol.startsWith("blob")) {
    externas.push(r.url());
  }
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

/* 0. Punto de partida: la app dibuja y guarda un workspace con páginas. */
const antes = await page.evaluate(() => {
  const ws = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  const paginas = ws.state?.pages ?? {};
  return { paginas: Object.keys(paginas).length, titulo: paginas[ws.state?.selectedId]?.title ?? null };
});
antes.paginas > 0
  ? ok("antes de romper, el workspace tiene páginas", `${antes.paginas} páginas · «${antes.titulo}»`)
  : mal("antes de romper, el workspace tiene páginas", JSON.stringify(antes));

/* 1. Se fuerza el fallo y se recarga. */
await page.evaluate(() => localStorage.setItem("nook-romper-render", "1"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);

const rescate = await page.locator("[data-pantalla-rescate]").count();
rescate === 1
  ? ok("un error de render muestra la pantalla de rescate, no una página en blanco")
  : mal("un error de render muestra la pantalla de rescate, no una página en blanco", `encontrados: ${rescate}`);

// «página en blanco» se mide así: sin la pantalla de rescate, el body no tendría
// ni encabezado ni botones. Si hay rescate, hay texto visible.
const visible = await page.evaluate(() => (document.body.innerText ?? "").trim().length);
visible > 80
  ? ok("la pantalla de rescate explica qué pasó", `${visible} caracteres visibles`)
  : mal("la pantalla de rescate explica qué pasó", `${visible} caracteres`);

const detalle = await page.locator("[data-detalle-error]").innerText().catch(() => "");
/Fallo de prueba|Error/i.test(detalle)
  ? ok("el detalle del error se muestra para copiarlo", detalle.split("\n")[0].slice(0, 60))
  : mal("el detalle del error se muestra para copiarlo", detalle.slice(0, 60));

/* 2. El respaldo se puede bajar desde la pantalla rota. */
const descarga = await Promise.all([
  page.waitForEvent("download", { timeout: 10000 }).catch(() => null),
  page.locator("[data-rescate-respaldo]").click(),
]).then(([d]) => d);

if (!descarga) {
  mal("el botón de respaldo baja un archivo");
} else {
  const nombre = descarga.suggestedFilename();
  const ruta = await descarga.path();
  const fs = await import("node:fs");
  const crudo = fs.readFileSync(ruta, "utf8");
  let json = null;
  try {
    json = JSON.parse(crudo);
  } catch {
    /* se informa abajo */
  }
  const paginas = json ? Object.keys(json.pages ?? {}).length : 0;
  /^nook-respaldo-error-\d{4}-\d{2}-\d{2}\.json$/.test(nombre)
    ? ok("el respaldo se llama con la fecha del día", nombre)
    : mal("el respaldo se llama con la fecha del día", nombre);
  json && paginas === antes.paginas
    ? ok("el respaldo trae todas las páginas", `${paginas} páginas · ${Math.round(crudo.length / 1024)} KB`)
    : mal("el respaldo trae todas las páginas", `${paginas} de ${antes.paginas}`);
  json?.rescatadoTrasError === true
    ? ok("el respaldo queda marcado como rescatado tras un error")
    : mal("el respaldo queda marcado como rescatado tras un error", JSON.stringify(json?.rescatadoTrasError));
}

/* 3. El workspace no se perdió mientras la app estaba rota. */
const despues = await page.evaluate(() => {
  const ws = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  return Object.keys(ws.state?.pages ?? {}).length;
});
despues === antes.paginas
  ? ok("el workspace sobrevive al error", `${despues} páginas intactas`)
  : mal("el workspace sobrevive al error", `${antes.paginas} → ${despues}`);

/* 4. «Reintentar» devuelve la app cuando la causa ya no está. */
await page.evaluate(() => localStorage.removeItem("nook-romper-render"));
await page.locator("[data-rescate-reintentar]").click();
await page.waitForTimeout(1200);
const volvio = await page.locator("[data-pantalla-rescate]").count();
const bloques = await page.locator("[data-block-id]").count();
volvio === 0 && bloques > 0
  ? ok("«Reintentar» devuelve la app sin recargar", `${bloques} bloques dibujados`)
  : mal("«Reintentar» devuelve la app sin recargar", `rescate=${volvio} bloques=${bloques}`);

/* 5. Sin red, ni siquiera en el peor momento. */
externas.length === 0
  ? ok("la app no hace ninguna petición externa ni cuando se rompe")
  : mal("la app no hace ninguna petición externa ni cuando se rompe", externas.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
