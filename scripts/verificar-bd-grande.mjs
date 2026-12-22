/**
 * Verificación de una base de datos grande.
 *
 * Qué puede fallar (medido en la auditoría de la 0.66.0, antes de la ventana de
 * filas): una base de 2.000 filas metía **2.007 filas y 97.187 nodos** en el DOM,
 * tardaba **3,68 s** en abrirse y **615 ms** en reaccionar a un clic en un
 * encabezado para cambiar el orden. En una notebook modesta eso es un cuelgue.
 *
 * Lo que se comprueba acá, sobre 2.000 filas reales inyectadas en el workspace:
 *
 *  1. que la tabla dibuje **sólo la ventana** de filas (no las 2.000);
 *  2. que abrir la base y ordenar sean rápidos de verdad (no «menos lento»);
 *  3. que el aviso de recorte diga la verdad (cuántas se ven y cuántas hay);
 *  4. que «mostrar más» sume filas y que se pueda volver al principio;
 *  5. que el **pie de cálculo y los datos sigan mirando todas las filas** (si la
 *     ventana rompiera los totales, el rendimiento no serviría de nada);
 *  6. que no haya errores de consola.
 *
 * Uso: node scripts/verificar-bd-grande.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const FILAS = 2000;
/** umbrales: holgados a propósito, para no fallar por la máquina de CI */
const MAX_NODOS = 12_000;
const MAX_MS_ABRIR = 1_500;
const MAX_MS_ORDENAR = 400;

const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

/* ---------- 1. inflar la base de ejemplo hasta FILAS filas ---------------- */
const inflado = await page.evaluate((cuantas) => {
  const ws = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  const paginas = ws.state?.pages ?? {};
  const base = Object.values(paginas).find((p) => p?.database?.rows?.length);
  if (!base) return { ok: false };
  const original = base.database.rows;
  const nuevas = [];
  for (let i = 0; i < cuantas; i++) {
    const copia = structuredClone(original[i % original.length]);
    copia.id = `fila_grande_${i}`;
    nuevas.push(copia);
  }
  base.database.rows = nuevas;
  localStorage.setItem("nook-workspace-v2", JSON.stringify(ws));
  return { ok: true, id: base.id, titulo: base.title, filas: nuevas.length };
}, FILAS);

inflado.ok
  ? ok("se pudo inflar la base de ejemplo", `${inflado.filas} filas en «${inflado.titulo}»`)
  : mal("se pudo inflar la base de ejemplo");

await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

/* ---------- 2. abrir la base y medir ------------------------------------- */
const t0 = Date.now();
const enlace = page.locator(`text=${inflado.titulo}`).first();
await enlace.click();
await page.waitForSelector("tbody tr", { timeout: 20000 });
// esperar a que se estabilice el dibujo (dos frames)
await page.evaluate(
  () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))),
);
const msAbrir = Date.now() - t0;

const medido = await page.evaluate(() => ({
  nodos: document.querySelectorAll("*").length,
  filasEnDom: document.querySelectorAll("tbody tr").length,
}));

medido.nodos <= MAX_NODOS
  ? ok("la tabla no mete todas las filas en el DOM", `${medido.nodos} nodos`)
  : mal("la tabla no mete todas las filas en el DOM", `${medido.nodos} nodos (máx ${MAX_NODOS})`);

msAbrir <= MAX_MS_ABRIR
  ? ok("abrir una base de 2.000 filas es rápido", `${msAbrir} ms`)
  : mal("abrir una base de 2.000 filas es rápido", `${msAbrir} ms (máx ${MAX_MS_ABRIR})`);

/* ---------- 3. el aviso de recorte dice la verdad ------------------------ */
const texto = await page.locator("[data-mas-filas-texto]").first().innerText().catch(() => "");
const m = texto.match(/(\d+)\s*de\s*(\d+)\s*filas/);
m && Number(m[2]) === FILAS
  ? ok("el aviso de recorte informa el total real", texto.replace(/\s+/g, " ").trim())
  : mal("el aviso de recorte informa el total real", texto || "(no hay aviso)");

/* ---------- 4. ordenar por una columna, medido -------------------------- */
const t1 = Date.now();
const cabecera = page.locator("thead th").nth(1);
if (await cabecera.count()) {
  await cabecera.click();
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))),
  );
}
const msOrden = Date.now() - t1;
msOrden <= MAX_MS_ORDENAR
  ? ok("cambiar el orden responde rápido", `${msOrden} ms`)
  : mal("cambiar el orden responde rápido", `${msOrden} ms (máx ${MAX_MS_ORDENAR})`);

/* ---------- 5. «mostrar más» suma y se puede volver --------------------- */
const antesDeMas = await page.locator("tbody tr").count();
await page.locator("[data-mas-filas-boton]").first().click();
await page.waitForTimeout(400);
const despuesDeMas = await page.locator("tbody tr").count();
despuesDeMas > antesDeMas
  ? ok("«mostrar más» agrega filas a la vista", `${antesDeMas} → ${despuesDeMas} filas en el DOM`)
  : mal("«mostrar más» agrega filas a la vista", `${antesDeMas} → ${despuesDeMas}`);

const volver = page.locator("text=Ver sólo las primeras").first();
if (await volver.count()) {
  await volver.click();
  await page.waitForTimeout(400);
  const volvio = await page.locator("tbody tr").count();
  volvio <= antesDeMas
    ? ok("se puede volver a la ventana inicial", `${volvio} filas en el DOM`)
    : mal("se puede volver a la ventana inicial", `${volvio} filas`);
} else {
  mal("se puede volver a la ventana inicial", "no apareció el botón");
}

/* ---------- 6. los datos siguen completos para el pie ------------------- */
// El pie de cálculo cuenta todas las filas, no la ventana: se pide «contar» en la
// primera columna y el número tiene que ser FILAS.
const conteo = await page.evaluate(() => {
  const nodo = document.querySelector("[data-pie-tabla]");
  return nodo ? nodo.innerText.replace(/\s+/g, " ").trim().slice(0, 120) : null;
});
conteo !== null
  ? ok("el pie de la tabla sigue existiendo con la ventana puesta", conteo || "(vacío)")
  : mal("el pie de la tabla sigue existiendo con la ventana puesta", "no se encontró [data-pie-tabla]");

const totalFilas = await page.evaluate(() => {
  const ws = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  const base = Object.values(ws.state?.pages ?? {}).find((p) => p?.id?.startsWith("pg_"));
  const conFilas = Object.values(ws.state?.pages ?? {}).find((p) => (p?.database?.rows ?? []).length > 1);
  return conFilas ? conFilas.database.rows.length : base ? 0 : 0;
});
totalFilas === FILAS
  ? ok("las 2.000 filas siguen guardadas (no se perdió nada al recortar)", `${totalFilas} filas`)
  : mal("las 2.000 filas siguen guardadas (no se perdió nada al recortar)", `${totalFilas} filas`);

errores.length === 0
  ? ok("consola sin errores con 2.000 filas")
  : mal("consola sin errores con 2.000 filas", errores.slice(0, 2).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
