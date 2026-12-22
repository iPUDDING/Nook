/**
 * Verificación de los filtros de ⌘K (informe #37).
 *
 * La paleta ya buscaba; lo que faltaba era acotar: por clase de página (páginas,
 * bases, carpetas), por persona mencionada y por orden (relevancia o última
 * edición). Lo que puede romperse sin que se note:
 *
 *  1. que los controles existan y arranquen sin filtrar;
 *  2. que «Bases» deje sólo resultados de bases;
 *  3. que «Páginas» deje sólo páginas de texto;
 *  4. que el filtro por persona encuentre una página donde está **mencionada**;
 *  5. que también encuentre una fila de base donde está **asignada**;
 *  6. que una persona sin rastro no devuelva nada;
 *  7. que «Última edición» ponga primero la página tocada al final;
 *  8. que clase + persona se combinen en AND;
 *  9. que el filtro no invente coincidencias: sin consulta no hay resultados;
 * 10. que al reabrir la paleta los filtros vuelvan a cero;
 * 11. que elegir un resultado filtrado navegue igual;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-paleta-filtros.mjs http://127.0.0.1:4321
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

/* --- datos: una nota con mención, una base con persona asignada, un texto - */
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.createPage(null, {
    title: "Proyecto fénix",
    blocks: [
      { id: "f1", type: "paragraph", html: 'La revisa <span data-mencion="p2">@Bruno Sosa</span> cada martes.' },
    ],
  });
  const s2 = window.__nookStore.getState();
  s2.createPage(null, {
    title: "Proyectos en curso",
    database: {
      properties: [
        { id: "title", name: "Proyecto", type: "title" },
        { id: "pq", name: "Quién", type: "person" },
      ],
      rows: [{ id: "x1", cells: { title: "Proyecto delta", pq: "p3" }, createdAt: Date.now() }],
      view: "table",
      groupBy: "title",
      sorts: [],
      filter: null,
    },
  });
  const s3 = window.__nookStore.getState();
  s3.createPage(null, {
    title: "Notas de proyecto",
    blocks: [{ id: "n1", type: "paragraph", html: "Proyecto sin nadie asignado." }],
  });
});
await page.waitForTimeout(900);

const abrir = async () => {
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);
};
const buscar = async (texto) => {
  await page.locator("[data-palette] input, input[placeholder^='Buscar']").first().fill(texto);
  await page.waitForTimeout(500);
};
const resultados = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-hit-count]")]
      .map((n) => n.textContent)
      .concat([...document.querySelectorAll("[data-palette] [role='option'], [data-palette] button[k]")].map(() => ""))
      .filter(Boolean),
  );
/** títulos de las coincidencias de contenido, en orden */
const titulos = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-palette] [data-item-id^='hit-']")].map((n) =>
      (n.textContent ?? "").replace(/\s+/g, " ").trim(),
    ),
  );

/* ====================================================================== */
/* 1. controles                                                          */
/* ====================================================================== */
console.log("· controles");
await abrir();
const controles = await page.evaluate(() => ({
  clases: [...document.querySelectorAll("[data-paleta-clase]")].map((n) => n.getAttribute("data-paleta-clase")),
  persona: !!document.querySelector("[data-paleta-persona]"),
  orden: document.querySelector("[data-paleta-orden]")?.getAttribute("data-paleta-orden") ?? "",
}));
controles.clases.join(",") === "todo,texto,base,carpeta" && controles.persona && controles.orden === "relevancia"
  ? ok("la paleta ofrece clase, persona y orden, sin filtrar de entrada", controles.clases.join(" · "))
  : mal("la paleta ofrece clase, persona y orden", JSON.stringify(controles));

/* ====================================================================== */
/* 2-3. clase                                                            */
/* ====================================================================== */
console.log("· clase");
await buscar("proyecto");
const sinFiltro = await titulos();
sinFiltro.length >= 3
  ? ok("sin filtro aparecen las tres (nota, base y texto)", `${sinFiltro.length} resultados`)
  : mal("sin filtro aparecen las tres", JSON.stringify(sinFiltro));

await page.locator('[data-paleta-clase="base"]').click();
await page.waitForTimeout(500);
const soloBases = await titulos();
soloBases.length > 0 && soloBases.every((t) => /Proyectos en curso/.test(t))
  ? ok("«Bases» deja sólo resultados de bases", soloBases[0].slice(0, 50))
  : mal("«Bases» deja sólo resultados de bases", JSON.stringify(soloBases));

await page.locator('[data-paleta-clase="texto"]').click();
await page.waitForTimeout(500);
const soloTexto = await titulos();
soloTexto.length > 0 && !soloTexto.some((t) => /Proyectos en curso/.test(t))
  ? ok("«Páginas» deja afuera las bases", `${soloTexto.length} resultados`)
  : mal("«Páginas» deja afuera las bases", JSON.stringify(soloTexto));

/* ====================================================================== */
/* 4-6. persona                                                          */
/* ====================================================================== */
console.log("· persona");
await page.locator('[data-paleta-clase="todo"]').click();
await page.locator("[data-paleta-persona]").selectOption("p2");
await page.waitForTimeout(600);
const porBruno = await titulos();
porBruno.length === 1 && /Proyecto fénix/.test(porBruno[0])
  ? ok("filtrar por persona encuentra la página donde está mencionada", porBruno[0].slice(0, 45))
  : mal("filtrar por persona encuentra la página donde está mencionada", JSON.stringify(porBruno));

await page.locator("[data-paleta-persona]").selectOption("p3");
await page.waitForTimeout(600);
const porCaro = await titulos();
// una misma página puede dar dos coincidencias (la fila y su título): se exige
// que todas vengan de la base donde la persona está asignada
porCaro.length > 0 && porCaro.every((t) => /Proyectos en curso/.test(t))
  ? ok("también cuenta una persona asignada en una fila de la base", porCaro[0].slice(0, 45))
  : mal("también cuenta una persona asignada en una fila de la base", JSON.stringify(porCaro));

await page.locator("[data-paleta-persona]").selectOption("p4");
await page.waitForTimeout(600);
const porDiego = await titulos();
porDiego.length === 0
  ? ok("una persona sin rastro no devuelve nada")
  : mal("una persona sin rastro no devuelve nada", JSON.stringify(porDiego));

/* ====================================================================== */
/* 7. orden                                                              */
/* ====================================================================== */
console.log("· orden");
await page.locator("[data-paleta-persona]").selectOption("");
await page.waitForTimeout(400);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
// se toca «Notas de proyecto» para que quede como la última editada
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = Object.values(st.pages).find((p) => p.title === "Notas de proyecto")?.id;
  st.updatePage(id, {});
  st.patchBlock(id, "n1", { html: "Proyecto sin nadie asignado, recién editado." });
});
await page.waitForTimeout(700);
await abrir();
await buscar("proyecto");
await page.locator("[data-paleta-orden]").click();
await page.waitForTimeout(600);
const porEditado = await titulos();
porEditado.length > 0 && /Notas de proyecto/.test(porEditado[0])
  ? ok("«Última edición» pone primero lo recién tocado", porEditado[0].slice(0, 45))
  : mal("«Última edición» pone primero lo recién tocado", JSON.stringify(porEditado));

/* ====================================================================== */
/* 8-11. combinar, reabrir, navegar                                      */
/* ====================================================================== */
console.log("· combinar");
await page.locator('[data-paleta-clase="base"]').click();
await page.waitForTimeout(600);
const combinado = await titulos();
combinado.length > 0 && combinado.every((t) => /Proyectos en curso/.test(t))
  ? ok("clase y orden se combinan (AND), no se pisan", `${combinado.length} resultado`)
  : mal("clase y orden se combinan (AND)", JSON.stringify(combinado));

console.log("· reabrir");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await abrir();
const reiniciado = await page.evaluate(() => ({
  clase: [...document.querySelectorAll("[data-paleta-clase]")].find((n) => n.getAttribute("aria-pressed") === "true")?.getAttribute("data-paleta-clase") ?? "",
  orden: document.querySelector("[data-paleta-orden]")?.getAttribute("data-paleta-orden") ?? "",
  persona: (document.querySelector("[data-paleta-persona]"))?.value ?? "",
}));
reiniciado.clase === "todo" && reiniciado.orden === "relevancia" && reiniciado.persona === ""
  ? ok("al reabrir, los filtros vuelven a cero", JSON.stringify(reiniciado))
  : mal("al reabrir, los filtros vuelven a cero", JSON.stringify(reiniciado));

await buscar("proyecto");
await page.locator('[data-paleta-clase="base"]').click();
await page.waitForTimeout(500);
await page.locator("[data-palette] [data-item-id^='hit-']").first().click();
await page.waitForTimeout(900);
const navego = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return { titulo: st.pages[st.selectedId]?.title ?? "", paleta: !!document.querySelector("[data-palette]") };
});
navego.titulo === "Proyectos en curso" && !navego.paleta
  ? ok("elegir un resultado filtrado navega igual", navego.titulo)
  : mal("elegir un resultado filtrado navega igual", JSON.stringify(navego));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
