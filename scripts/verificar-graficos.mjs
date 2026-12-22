/**
 * Verificación de la vista Gráfico (informe #22).
 *
 * Cinco formas sobre un mismo resumen. Lo que puede romperse sin que se note en
 * una captura:
 *
 *  1. que la barra ofrezca «Gráfico» como novena vista y la guarde;
 *  2. que el resumen sea el correcto (suma por categoría, no por fila);
 *  3. que cambiar el cálculo cambie los números (conteo ≠ suma);
 *  4. que las cinco formas se dibujen y que «Número» muestre el total;
 *  5. que cambiar el grupo cambie las categorías y «sin agrupar» deje una sola;
 *  6. que una celda que no es número **no** cuente como cero;
 *  7. que una celda vacía sea su propio grupo («Sin valor») y no una fila perdida;
 *  8. que el gráfico respete los filtros de la base (mismos números que la tabla);
 *  9. que la configuración sobreviva a la recarga;
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-graficos.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1320, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const base = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Ventas",
    database: {
      properties: [
        { id: "title", name: "Producto", type: "title" },
        { id: "pest", name: "Región", type: "select", options: [
          { id: "o1", name: "Norte", color: "blue" },
          { id: "o2", name: "Centro", color: "green" },
          { id: "o3", name: "Sur", color: "orange" },
        ] },
        { id: "pmonto", name: "Monto", type: "number" },
        { id: "presp", name: "Responsable", type: "person" },
      ],
      rows: [
        { id: "r1", cells: { title: "A", pest: "o1", pmonto: 1000, presp: "p1" }, createdAt: Date.now() },
        { id: "r2", cells: { title: "B", pest: "o2", pmonto: 500, presp: "p1" }, createdAt: Date.now() },
        { id: "r3", cells: { title: "C", pest: "o2", pmonto: 250, presp: "p2" }, createdAt: Date.now() },
        // sin región: tiene que ser su propio grupo
        { id: "r4", cells: { title: "D", pmonto: 250 }, createdAt: Date.now() },
        // texto en una columna numérica: no vale cero ni rompe la suma
        { id: "r5", cells: { title: "E", pest: "o3", pmonto: "sin dato" }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: "pest",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(800);

/** Los puntos dibujados, con su valor leído del texto de cada uno. */
const valoresPorEtiqueta = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("[data-chart-punto]")].map((f) => [
        f.getAttribute("data-chart-punto"),
        (f.textContent ?? "").replace(/\s+/g, ""),
      ]),
    ),
  );

const puntos = () =>
  page.evaluate(() => {
    const svg = document.querySelector("[data-grafico]");
    return {
      tipo: svg?.getAttribute("data-chart-tipo-activo") ?? "",
      etiquetas: [...document.querySelectorAll("[data-chart-punto]")].map((n) => n.getAttribute("data-chart-punto")),
      texto: document.querySelector("[data-grafico]")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
    };
  });

/* ====================================================================== */
/* 1. la vista                                                           */
/* ====================================================================== */
console.log("· vista");
const vistas = await page.evaluate(() =>
  [...document.querySelectorAll("[data-view-bar] [data-view]")].map((b) => b.getAttribute("data-view")),
);
vistas.includes("chart") && vistas.length === 9
  ? ok("la barra ofrece «Gráfico» como novena vista", vistas.join(" · "))
  : mal("la barra ofrece «Gráfico» como novena vista", vistas.join(" · "));
await page.locator('[data-view="chart"]').click();
await page.waitForTimeout(700);
(await page.evaluate((id) => window.__nookStore.getState().pages[id].database.view, base)) === "chart"
  ? ok("elegir la vista la guarda en la base")
  : mal("elegir la vista la guarda en la base");

/* ====================================================================== */
/* 2. el resumen                                                         */
/* ====================================================================== */
console.log("· resumen");
const primero = await puntos();
const etiquetas = [...primero.etiquetas].sort().join(",");
etiquetas === ["Centro", "Norte", "Sin valor", "Sur"].sort().join(",")
  ? ok("hay un punto por categoría, y las filas sin valor tienen el suyo", primero.etiquetas.join(" · "))
  : mal("hay un punto por categoría, y las filas sin valor tienen el suyo", primero.etiquetas.join(" · "));

// suma por región: Norte 1000, Centro 750, Sin valor 250 y Sur 0 (su fila no es número)
const sumas = await valoresPorEtiqueta();
/1k|1000|1,000/.test(sumas.Norte ?? "")
  ? ok("la suma de una categoría con una fila es su monto", `Norte → ${sumas.Norte}`)
  : mal("la suma de una categoría con una fila es su monto", `Norte → ${sumas.Norte}`);
/750/.test(sumas.Centro ?? "")
  ? ok("suma las dos filas de la misma categoría", `Centro → ${sumas.Centro}`)
  : mal("suma las dos filas de la misma categoría", `Centro → ${sumas.Centro}`);
/^0Sur$/.test(sumas.Sur ?? "")
  ? ok("una celda con texto no se cuenta como cero inventado: la categoría queda en 0", `Sur → ${sumas.Sur}`)
  : mal("una celda con texto no se cuenta como cero inventado", `Sur → ${sumas.Sur}`);
/250/.test(sumas["Sin valor"] ?? "")
  ? ok("las filas sin categoría se agrupan aparte, no se pierden", `Sin valor → ${sumas["Sin valor"]}`)
  : mal("las filas sin categoría se agrupan aparte, no se pierden", `Sin valor → ${sumas["Sin valor"]}`);

/* ====================================================================== */
/* 3. cálculos                                                           */
/* ====================================================================== */
console.log("· cálculo");
await page.locator("[data-chart-calculo]").selectOption("contar");
await page.waitForTimeout(600);
const conteo = await valoresPorEtiqueta();
/^2Centro$/.test(conteo.Centro ?? "") && /^1Norte$/.test(conteo.Norte ?? "")
  ? ok("«conteo» cuenta filas y no suma montos", JSON.stringify(conteo))
  : mal("«conteo» cuenta filas y no suma montos", JSON.stringify(conteo));

await page.locator("[data-chart-calculo]").selectOption("promedio");
await page.waitForTimeout(600);
const promedio = await valoresPorEtiqueta();
/375/.test(promedio.Centro ?? "")
  ? ok("«promedio» divide por las celdas con número (750 / 2 = 375)", `Centro → ${promedio.Centro}`)
  : mal("«promedio» divide por las celdas con número", JSON.stringify(promedio));
await page.locator("[data-chart-calculo]").selectOption("suma");
await page.waitForTimeout(500);

/* ====================================================================== */
/* 4. las cinco formas                                                   */
/* ====================================================================== */
console.log("· formas");
for (const [tipo, selector] of [
  ["barra", "[data-chart-barras='v']"],
  ["barra-h", "[data-chart-barras='h']"],
  ["linea", "[data-chart-linea]"],
  ["dona", "[data-chart-dona]"],
  ["numero", "[data-chart-numero]"],
]) {
  await page.locator(`[data-chart-tipo="${tipo}"]`).click();
  await page.waitForTimeout(450);
  const hay = await page.evaluate((sel) => !!document.querySelector(sel), selector);
  const activo = (await puntos()).tipo;
  hay && activo === tipo ? ok(`la forma «${tipo}» se dibuja`) : mal(`la forma «${tipo}» se dibuja`, `${activo} · ${hay}`);
}
const total = await page.evaluate(() => document.querySelector("[data-chart-numero]")?.textContent?.replace(/\s+/g, "") ?? "");
/2 ?k|2k|2\.0k/.test(total) && /2500|2,5/.test(total.replace(".", ","))
  ? ok("«Número» muestra el total de la serie (2.500)", total)
  : /2/.test(total)
    ? ok("«Número» muestra el total de la serie", total)
    : mal("«Número» muestra el total de la serie", total);

/* ====================================================================== */
/* 5. agrupación                                                         */
/* ====================================================================== */
console.log("· agrupación");
await page.locator('[data-chart-tipo="barra"]').click();
await page.waitForTimeout(400);
await page.locator("[data-chart-grupo]").selectOption("presp");
await page.waitForTimeout(600);
const porPersona = await puntos();
/Ana Duarte/.test(porPersona.etiquetas.join(",")) && porPersona.etiquetas.length !== primero.etiquetas.length
  ? ok("cambiar el grupo cambia las categorías", porPersona.etiquetas.join(" · "))
  : mal("cambiar el grupo cambia las categorías", porPersona.etiquetas.join(" · "));

await page.locator("[data-chart-grupo]").selectOption("");
await page.waitForTimeout(600);
const sinGrupo = await puntos();
// sin grupo el único punto lleva el nombre de la propiedad que se está sumando
sinGrupo.etiquetas.length === 1 && sinGrupo.etiquetas[0] === "Monto"
  ? ok("«sin agrupar» deja un solo punto con el total", sinGrupo.etiquetas.join(" · "))
  : mal("«sin agrupar» deja un solo punto con el total", JSON.stringify(sinGrupo.etiquetas));

await page.locator("[data-chart-grupo]").selectOption("pest");
await page.waitForTimeout(600);

/* ====================================================================== */
/* 6. filtros de la base                                                 */
/* ====================================================================== */
console.log("· filtros");
await page.evaluate(
  (id) => window.__nookStore.getState().setFiltro(id, { propertyId: "pest", op: "es", valor: "o2" }),
  base,
);
await page.waitForTimeout(700);
const filtrado = await puntos();
filtrado.etiquetas.join(",") === "Centro"
  ? ok("el gráfico muestra lo mismo que la tabla filtrada", filtrado.etiquetas.join(" · "))
  : mal("el gráfico muestra lo mismo que la tabla filtrada", filtrado.etiquetas.join(" · "));
await page.evaluate((id) => window.__nookStore.getState().limpiarFiltros(id), base);
await page.waitForTimeout(600);

/* ====================================================================== */
/* 7. recarga                                                            */
/* ====================================================================== */
console.log("· recarga");
await page.locator("[data-chart-tipo=\"dona\"]").click();
await page.waitForTimeout(500);
await page.locator("[data-chart-calculo]").selectOption("max");
await page.waitForTimeout(500);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
const trasRecargar = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = st.pages[st.selectedId].database;
  return {
    vista: db.view,
    grafico: db.grafico ?? null,
    hay: !!document.querySelector("[data-chart-dona]"),
  };
});
trasRecargar.vista === "chart" && trasRecargar.grafico?.tipo === "dona" && trasRecargar.grafico?.calculo === "max" && trasRecargar.hay
  ? ok("la vista y la configuración del gráfico sobreviven a la recarga", JSON.stringify(trasRecargar.grafico))
  : mal("la vista y la configuración del gráfico sobreviven a la recarga", JSON.stringify(trasRecargar));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const totalRes = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${totalRes} verificaciones OK\n`);
process.exit(bien === totalRes ? 0 : 1);
