/**
 * Verificación de la galería de plantillas (informe #51).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que «Plantillas» abra la galería (antes abría la paleta de comandos);
 *  2. que la galería muestre todas las plantillas con nombre y para qué sirven;
 *  3. que aplicar cree una página con el título y los bloques;
 *  4. que una plantilla con base cree la base con sus propiedades y una fila;
 *  5. que la página nueva quede abierta y la galería cerrada;
 *  6. que aplicar la misma dos veces dé **dos páginas** independientes;
 *  7. que los ids de bloque no se repitan entre dos aplicaciones;
 *  8. que el buscador de la galería filtre;
 *  9. que cerrar sin elegir no cree nada;
 * 10. que la página quede en el árbol lateral;
 * 11. que todo sobreviva a la recarga;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-plantillas.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const cuantas = () => page.evaluate(() => Object.keys(window.__nookStore.getState().pages).length);

/* ====================================================================== */
/* 1-2. abrir                                                            */
/* ====================================================================== */
console.log("· abrir");
await page.locator('[data-util="plantillas"]').click();
await page.waitForTimeout(700);
(await page.evaluate(() => !!document.querySelector("[data-plantillas]")))
  ? ok("«Plantillas» abre la galería")
  : mal("«Plantillas» abre la galería");
const tarjetas = await page.evaluate(() =>
  [...document.querySelectorAll("[data-plantilla]")].map((n) => ({
    id: n.getAttribute("data-plantilla"),
    texto: (n.textContent ?? "").replace(/\s+/g, " ").trim(),
  })),
);
tarjetas.length >= 6
  ? ok("la galería muestra las plantillas", `${tarjetas.length} tarjetas`)
  : mal("la galería muestra las plantillas", String(tarjetas.length));
tarjetas.every((t) => t.texto.length > 20)
  ? ok("cada plantilla dice para qué sirve, no sólo el nombre")
  : mal("cada plantilla dice para qué sirve", JSON.stringify(tarjetas.map((t) => t.texto)));

/* ====================================================================== */
/* 3-5. aplicar                                                         */
/* ====================================================================== */
console.log("· aplicar");
const antes = await cuantas();
await page.locator('[data-plantilla="acta"]').click();
await page.waitForTimeout(900);
const acta = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = st.pages[st.selectedId];
  return {
    titulo: p?.title ?? "",
    bloques: p?.blocks?.length ?? 0,
    todos: (p?.blocks ?? []).filter((b) => b.type === "todo").length,
    galeria: !!document.querySelector("[data-plantillas]"),
    paginas: Object.keys(st.pages).length,
  };
});
acta.titulo === "Acta de reunión" && acta.bloques >= 8
  ? ok("aplicar crea la página con su contenido", `${acta.bloques} bloques, ${acta.todos} to-do`)
  : mal("aplicar crea la página con su contenido", JSON.stringify(acta));
!acta.galeria && acta.paginas === antes + 1
  ? ok("la página nueva queda abierta y la galería cerrada")
  : mal("la página nueva queda abierta y la galería cerrada", JSON.stringify(acta));

await page.locator('[data-util="plantillas"]').click();
await page.waitForTimeout(500);
await page.locator('[data-plantilla="lectura"]').click();
await page.waitForTimeout(900);
const base = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const p = st.pages[st.selectedId];
  const db = p?.database;
  return {
    id: p?.id ?? "",
    titulo: p?.title ?? "",
    props: (db?.properties ?? []).map((x) => `${x.name}:${x.type}`),
    filas: db?.rows?.length ?? 0,
    vista: db?.view ?? "",
    agrupa: db?.groupBy ?? "",
  };
});
base.titulo === "Lista de lectura" && base.props.length === 4 && base.filas === 1
  ? ok("una plantilla con base crea la base, sus propiedades y una fila de ejemplo", base.props.join(" · "))
  : mal("una plantilla con base crea la base y sus propiedades", JSON.stringify(base));
base.vista === "table" && base.agrupa === "estado"
  ? ok("la base arranca en tabla agrupada por estado", `${base.vista} · ${base.agrupa}`)
  : mal("la base arranca en tabla agrupada por estado", `${base.vista} · ${base.agrupa}`);

/* ====================================================================== */
/* 6-7. dos aplicaciones                                                */
/* ====================================================================== */
console.log("· dos veces");
await page.locator('[data-util="plantillas"]').click();
await page.waitForTimeout(500);
await page.locator('[data-plantilla="acta"]').click();
await page.waitForTimeout(900);
const dos = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const actas = Object.values(st.pages).filter((p) => p.title === "Acta de reunión");
  const idsPrimera = new Set(actas[0]?.blocks.map((b) => b.id) ?? []);
  const repetidos = (actas[1]?.blocks ?? []).filter((b) => idsPrimera.has(b.id)).length;
  return { actas: actas.length, repetidos, paginas: new Set(actas.map((p) => p.id)).size };
});
dos.actas === 2 && dos.paginas === 2
  ? ok("aplicar la misma plantilla dos veces da dos páginas distintas")
  : mal("aplicar la misma plantilla dos veces da dos páginas distintas", JSON.stringify(dos));
dos.repetidos === 0
  ? ok("los ids de bloque no se repiten entre las dos copias")
  : mal("los ids de bloque no se repiten entre las dos copias", String(dos.repetidos));

/* ====================================================================== */
/* 8-10. buscar, cerrar, árbol                                          */
/* ====================================================================== */
console.log("· buscar y cerrar");
await page.locator('[data-util="plantillas"]').click();
await page.waitForTimeout(500);
await page.locator("[data-plantillas-buscar]").fill("riesgo");
await page.waitForTimeout(500);
const filtradas = await page.evaluate(() =>
  [...document.querySelectorAll("[data-plantilla]")].map((n) => n.getAttribute("data-plantilla")),
);
filtradas.length === 1 && filtradas[0] === "proyecto"
  ? ok("el buscador filtra por descripción, no sólo por nombre", filtradas.join(" · "))
  : mal("el buscador filtra por descripción", filtradas.join(" · "));
await page.locator("[data-plantillas-buscar]").fill("");
await page.waitForTimeout(400);
const antesDeCerrar = await cuantas();
await page.locator("[data-plantillas-cerrar]").click();
await page.waitForTimeout(500);
(await cuantas()) === antesDeCerrar && !(await page.evaluate(() => !!document.querySelector("[data-plantillas]")))
  ? ok("cerrar sin elegir no crea nada")
  : mal("cerrar sin elegir no crea nada");

const enArbol = await page.evaluate(() =>
  [...document.querySelectorAll("aside [role='treeitem'], aside a, aside button")].some((n) =>
    /Acta de reunión|Lista de lectura/.test(n.textContent ?? ""),
  ),
);
enArbol
  ? ok("las páginas creadas aparecen en el árbol lateral")
  : mal("las páginas creadas aparecen en el árbol lateral");

/* ====================================================================== */
/* 11. recarga                                                          */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
// se busca por id y no por título: el ejemplo del workspace ya tiene su propia
// «Lista de lectura» y dos páginas con el mismo nombre son legítimas
const tras = await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const lectura = st.pages[pid];
  return {
    actas: Object.values(st.pages).filter((p) => p.title === "Acta de reunión").length,
    props: lectura?.database?.properties.length ?? 0,
    filas: lectura?.database?.rows.length ?? 0,
    bloques: lectura?.blocks.length ?? 0,
  };
}, base.id);
tras.actas === 2 && tras.props === 4 && tras.filas === 1 && tras.bloques >= 1
  ? ok("todo sobrevive a la recarga", JSON.stringify(tras))
  : mal("todo sobrevive a la recarga", JSON.stringify(tras));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
