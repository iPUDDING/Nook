/**
 * Verificación del mapa de enlaces (informe #41).
 *
 * El grafo se deriva de los enlaces del HTML y de las celdas de tabla. Lo que
 * puede romperse sin que se note en una captura:
 *
 *  1. que el mapa se abra desde el menú del espacio;
 *  2. que cuente nodos y enlaces como corresponde;
 *  3. que un enlace repetido no duplique la flecha;
 *  4. que un enlace a sí misma no dibuje un bucle;
 *  5. que un enlace a una página borrada no aparezca (el mapa es del workspace vivo);
 *  6. que un enlace dentro de una celda de tabla cuente;
 *  7. que las páginas sin enlaces queden marcadas como sueltas y se puedan ocultar;
 *  8. que «más enlazada» señale la que recibe enlaces;
 *  9. que el buscador resalte sin borrar el resto;
 * 10. que un clic en un nodo abra esa página y cierre el mapa;
 * 11. que las flechas tengan punta (una arista no es una línea suelta);
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-grafo.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 980 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const ids = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  // el formato canónico de enlace interno de la app: `?p=<id>` (lib/backlinks.ts)
  const enlace = (id, texto) => `<a href="?p=${id}">${texto}</a>`;
  const a = st.createPage(null, { title: "Mapa A", blocks: [] });
  const b = st.createPage(null, { title: "Mapa B", blocks: [] });
  const c = st.createPage(null, { title: "Mapa C", blocks: [] });
  const suelta = st.createPage(null, { title: "Suelta sin enlaces", blocks: [] });
  const borrada = st.createPage(null, { title: "Va a la papelera", blocks: [] });
  const s = window.__nookStore.getState();

  // A → B (dos veces: una sola flecha) y A → A (bucle: no es arista)
  s.insertBlock(a, null, { id: "gb1", type: "paragraph", html: `${enlace(b, "B")} y de nuevo ${enlace(b, "B")} y ${enlace(a, "yo")}` });
  // B → C, y C dentro de una celda de tabla
  s.insertBlock(b, null, { id: "gb2", type: "paragraph", html: enlace(c, "C") });
  s.insertBlock(c, null, {
    id: "gb3",
    type: "table",
    html: "",
    table: { header: ["Nota"], rows: [[enlace(a, "A desde la tabla")]] },
  });
  // A también enlaza a la que se va a la papelera
  s.insertBlock(a, null, { id: "gb4", type: "paragraph", html: enlace(borrada, "borrada") });
  s.trashPage(borrada);
  return { a, b, c, suelta };
});
await page.waitForTimeout(900);

/* ====================================================================== */
/* 1. abrir                                                              */
/* ====================================================================== */
console.log("· abrir");
await page.locator("[data-root-drop]").first().click();
await page.waitForTimeout(500);
await page.locator('[data-menu="mapa"]').click();
await page.waitForTimeout(800);
(await page.evaluate(() => !!document.querySelector("[data-grafo]")))
  ? ok("el mapa se abre desde el menú del espacio de trabajo")
  : mal("el mapa se abre desde el menú del espacio de trabajo");

const nodos = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-grafo-nodo]")].map((n) => ({
      id: n.getAttribute("data-grafo-nodo"),
      grado: Number(n.getAttribute("data-grafo-grado") ?? 0),
    })),
  );
const aristas = () =>
  page.evaluate(() => [...document.querySelectorAll("[data-grafo-arista]")].map((n) => n.getAttribute("data-grafo-arista")));

/* ====================================================================== */
/* 2-6. contenido                                                        */
/* ====================================================================== */
console.log("· contenido");
const ar = await aristas();
const esperadas = [`${ids.a}>${ids.b}`, `${ids.b}>${ids.c}`, `${ids.c}>${ids.a}`];
esperadas.every((e) => ar.includes(e))
  ? ok("dibuja las tres aristas esperadas", ar.length + " aristas en total")
  : mal("dibuja las tres aristas esperadas", ar.filter((e) => esperadas.includes(e)).join(" · ") || "ninguna");
ar.filter((e) => e === `${ids.a}>${ids.b}`).length === 1
  ? ok("un enlace repetido no duplica la flecha")
  : mal("un enlace repetido no duplica la flecha", String(ar.filter((e) => e === `${ids.a}>${ids.b}`).length));
!ar.some((e) => e.startsWith(`${ids.a}>${ids.a}`) || e.endsWith(`>${ids.a}`) && e.startsWith(`${ids.a}`))
  ? ok("un enlace a sí misma no dibuja un bucle")
  : mal("un enlace a sí misma no dibuja un bucle");
ar.some((e) => e.startsWith(`${ids.c}>${ids.a}`))
  ? ok("un enlace dentro de una celda de tabla cuenta como arista")
  : mal("un enlace dentro de una celda de tabla cuenta como arista");
!(await nodos()).some((n) => n.id === undefined)
  ? ok("todos los nodos tienen id")
  : mal("todos los nodos tienen id");

const network = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const papelera = Object.values(st.pages).filter((p) => p.trashed).map((p) => p.id);
  const nodos = [...document.querySelectorAll("[data-grafo-nodo]")].map((n) => n.getAttribute("data-grafo-nodo"));
  return { papelera, nodos, apuntaAPapelera: nodos.some((id) => papelera.includes(id)) };
});
!network.apuntaAPapelera
  ? ok("una página en la papelera no aparece en el mapa")
  : mal("una página en la papelera no aparece en el mapa", network.papelera.join(" · "));

const resumen = await page.evaluate(() => document.querySelector("[data-grafo-resumen]")?.textContent ?? "");
/nodos|páginas/.test(resumen) && /enlaces/.test(resumen)
  ? ok("el encabezado resume páginas, enlaces y sueltas", resumen.replace(/\s+/g, " ").trim())
  : mal("el encabezado resume páginas, enlaces y sueltas", resumen);

/* ====================================================================== */
/* 7-8. sueltas y más enlazada                                          */
/* ====================================================================== */
console.log("· sueltas");
const conSueltas = (await nodos()).length;
await page.locator("[data-grafo-aisladas]").click();
await page.waitForTimeout(600);
const sinSueltas = await nodos();
sinSueltas.length < conSueltas && !sinSueltas.some((n) => n.id === ids.suelta)
  ? ok("«Ocultar sueltas» saca del mapa las páginas sin enlaces", `${conSueltas} → ${sinSueltas.length}`)
  : mal("«Ocultar sueltas» saca del mapa las páginas sin enlaces", `${conSueltas} → ${sinSueltas.length}`);
await page.locator("[data-grafo-aisladas]").click();
await page.waitForTimeout(500);

// el workspace de ejemplo ya trae enlaces propios, así que la más enlazada se
// calcula desde el store y se compara, en vez de fijar un título a mano
const mas = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const contar = (p) => {
    let salen = 0;
    const entran = new Set();
    for (const otra of Object.values(st.pages)) {
      if (otra.trashed) continue;
      const ids = [];
      for (const b of otra.blocks ?? []) {
        const re = /href\s*=\s*["']\?p=([A-Za-z0-9_-]{1,64})["']/g;
        let m;
        while ((m = re.exec(b.html ?? ""))) ids.push(m[1]);
      }
      if (otra.id === p.id) salen += new Set(ids.filter((i) => i !== p.id)).size;
      else if (ids.includes(p.id)) entran.add(otra.id);
    }
    return salen + entran.size;
  };
  const vivas = Object.values(st.pages).filter((p) => !p.trashed);
  const top = vivas.map((p) => ({ t: p.title, g: contar(p) })).sort((a, b) => b.g - a.g)[0];
  return { top: top?.t ?? "", texto: document.querySelector("[data-grafo-mas-enlazada]")?.textContent ?? "" };
});
mas.texto.includes(mas.top) && mas.top !== ""
  ? ok("«más enlazada» coincide con la de mayor grado", mas.top)
  : mal("«más enlazada» coincide con la de mayor grado", `${mas.texto.trim()} ≠ ${mas.top}`);

/* ====================================================================== */
/* 9-11. buscar, punta, navegar                                         */
/* ====================================================================== */
console.log("· buscar");
await page.locator("[data-grafo-buscar]").fill("Mapa C");
await page.waitForTimeout(600);
const atenuados = await page.evaluate(() =>
  [...document.querySelectorAll("[data-grafo-nodo]")].filter((n) => Number(n.getAttribute("opacity") ?? 1) < 0.5).length,
);
atenuados > 0
  ? ok("el buscador atenúa el resto sin borrarlo", `${atenuados} atenuados`)
  : mal("el buscador atenúa el resto sin borrarlo", String(atenuados));
await page.locator("[data-grafo-buscar]").fill("");
await page.waitForTimeout(400);

const conPunta = await page.evaluate(() =>
  [...document.querySelectorAll("[data-grafo-arista]")].every((n) => n.getAttribute("marker-end") === "url(#punta-grafo)"),
);
conPunta
  ? ok("las aristas llevan punta de flecha: se ve el sentido del enlace")
  : mal("las aristas llevan punta de flecha");

console.log("· navegar");
// el <g> incluye la etiqueta: su caja no es el círculo, así que se despacha el
// clic sobre el nodo en vez de dejar que Playwright apunte al centro de la caja
await page.evaluate((id) => {
  document.querySelector(`[data-grafo-nodo="${id}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}, ids.b);
await page.waitForTimeout(900);
const tras = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return { titulo: st.pages[st.selectedId]?.title ?? "", abierto: !!document.querySelector("[data-grafo]") };
});
tras.titulo === "Mapa B" && !tras.abierto
  ? ok("un clic en un nodo abre esa página y cierra el mapa", tras.titulo)
  : mal("un clic en un nodo abre esa página y cierra el mapa", JSON.stringify(tras));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
