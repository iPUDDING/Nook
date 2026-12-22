/**
 * Verificación de «Mis tareas» (informe #40).
 *
 * Una consulta transversal a todas las bases. Lo que puede romperse sin que se
 * note en una captura:
 *
 *  1. que la barra lateral ofrezca el panel y muestre sólo las atrasadas;
 *  2. que el panel junte filas de **varias** bases, no de la abierta;
 *  3. que sólo traiga lo asignado a *Vos* (no a otra persona);
 *  4. que lo «hecho» no aparezca por defecto y sí con «Incluir hechas»
 *     (última opción del estado, o casilla marcada);
 *  5. que el orden sea por vencimiento: atrasadas, hoy, después, sin fecha;
 *  6. que el buscador del panel filtre por título y por base;
 *  7. que una fila lleve a su base;
 *  8. que una base sin propiedad Persona no aporte nada (ni rompa);
 *  9. que la fecha vacía quede en «Sin fecha» y no en «Atrasadas»;
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-mis-tareas.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const hoy = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1320, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

/**
 * El seed trae una tarea vencida propia («Búsqueda global (⌘K)», vence el
 * 2026-12-10) y sus fechas son fijas a propósito —con `Date.now()` el server y el
 * cliente no coinciden y React tira un hydration mismatch—, así que el número del
 * aviso cambia según el día en que se corre la prueba. Se mide contra lo que ya
 * había en vez de exigir un 1 a mano.
 */
const contadorMisTareas = async () => {
  const texto = await page.evaluate(
    () => document.querySelector('[data-util="mis-tareas"]')?.textContent ?? "",
  );
  const n = /\d+/.exec(texto);
  return n ? Number(n[0]) : 0; // sin número = 0 atrasadas
};
const atrasadasDeBase = await contadorMisTareas();

await page.evaluate(
  ({ ayer, hoyDia, luego }) => {
    const st = window.__nookStore.getState();
    const props = (estado) => [
      { id: "title", name: "Tarea", type: "title" },
      { id: "pdia", name: "Vence", type: "date" },
      { id: "pest", name: "Estado", type: "status", options: [
        { id: "s1", name: "Pendiente", color: "gray" },
        { id: "s2", name: "En curso", color: "blue" },
        { id: "s3", name: "Terminado", color: "green" },
      ] },
      { id: "pquien", name: "Asignada a", type: "person" },
      ...(estado === "casilla" ? [{ id: "phecho", name: "Hecho", type: "checkbox" }] : []),
    ];
    st.createPage(null, {
      title: "Lanzamiento",
      database: {
        properties: props(),
        rows: [
          { id: "t1", cells: { title: "Cerrar el presupuesto", pdia: ayer, pest: "s1", pquien: "p5" }, createdAt: Date.now() },
          { id: "t2", cells: { title: "Revisar el copy", pdia: hoyDia, pest: "s2", pquien: "p5" }, createdAt: Date.now() },
          { id: "t3", cells: { title: "Ya está listo", pdia: hoyDia, pest: "s3", pquien: "p5" }, createdAt: Date.now() },
          { id: "t4", cells: { title: "De otra persona", pdia: ayer, pest: "s1", pquien: "p2" }, createdAt: Date.now() },
          { id: "t5", cells: { title: "Sin fecha asignada", pest: "s1", pquien: "p5" }, createdAt: Date.now() },
        ],
        view: "table",
        groupBy: "pest",
        sorts: [],
        filter: null,
      },
    });
    const s2 = window.__nookStore.getState();
    s2.createPage(null, {
      title: "Soporte",
      database: {
        properties: props("casilla"),
        rows: [
          { id: "s1", cells: { title: "Responder el ticket", pdia: luego, pest: "s1", pquien: "p5" }, createdAt: Date.now() },
          { id: "s2", cells: { title: "Ticket cerrado", pdia: luego, pest: "s3", pquien: "p5", phecho: true }, createdAt: Date.now() },
        ],
        view: "table",
        groupBy: "pest",
        sorts: [],
        filter: null,
      },
    });
    // una base sin propiedad Persona: no debe aportar nada ni romper
    window.__nookStore.getState().createPage(null, {
      title: "Sin personas",
      database: {
        properties: [{ id: "title", name: "Nota", type: "title" }],
        rows: [{ id: "n1", cells: { title: "No es una tarea" }, createdAt: Date.now() }],
        view: "table",
        groupBy: "title",
        sorts: [],
        filter: null,
      },
    });
  },
  { ayer: hoy(-3), hoyDia: hoy(0), luego: hoy(2) },
);
await page.waitForTimeout(900);

/* ====================================================================== */
/* 1. la barra lateral                                                   */
/* ====================================================================== */
console.log("· barra lateral");
const marca = await page.evaluate(() => {
  const b = document.querySelector('[data-util="mis-tareas"]');
  return { hay: !!b, texto: b?.textContent?.replace(/\s+/g, " ").trim() ?? "" };
});
marca.hay ? ok("la barra lateral ofrece «Mis tareas»") : mal("la barra lateral ofrece «Mis tareas»");
// Una sola tarea nueva está atrasada (la de hace 3 días); las demás son de hoy,
// de dentro de dos días o no tienen persona.
const atrasadasAhora = await contadorMisTareas();
atrasadasAhora === atrasadasDeBase + 1
  ? ok(`el aviso cuenta sólo las atrasadas (${atrasadasDeBase} → ${atrasadasAhora})`, marca.texto)
  : mal("el aviso cuenta sólo las atrasadas", `${atrasadasDeBase} → ${atrasadasAhora} · ${marca.texto}`);

await page.locator('[data-util="mis-tareas"]').click();
await page.waitForTimeout(700);
(await page.evaluate(() => !!document.querySelector("[data-mis-tareas]")))
  ? ok("el panel se abre")
  : mal("el panel se abre");

const tareas = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-mis-tarea]")].map((n) => ({
      id: n.getAttribute("data-mis-tarea"),
      texto: (n.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
const grupos = () =>
  page.evaluate(() => [...document.querySelectorAll("[data-mis-tareas-grupo]")].map((n) => n.getAttribute("data-mis-tareas-grupo")));

/* ====================================================================== */
/* 2-5. qué trae y en qué orden                                          */
/* ====================================================================== */
console.log("· contenido");
let lista = await tareas();
// el workspace de ejemplo ya trae tareas de «Vos»: se comprueba que estén las
// creadas acá (de dos bases distintas), no que la lista sea exactamente ésta
const ids = new Set(lista.map((t) => t.id));
["t1", "t2", "t5", "s1"].every((id) => ids.has(id))
  ? ok("junta las dos bases nuevas en una sola lista", [...ids].join(" · "))
  : mal("junta las dos bases nuevas en una sola lista", [...ids].join(" · "));
!lista.some((t) => /De otra persona|Ya está listo|Ticket cerrado|No es una tarea/.test(t.texto))
  ? ok("no trae filas de otra persona, ni hechas, ni de bases sin persona")
  : mal("no trae filas de otra persona, ni hechas, ni de bases sin persona", JSON.stringify(lista.map((t) => t.texto)));
/**
 * El orden se mide **sólo entre las tareas de esta suite**.
 *
 * Antes se comparaba `lista[0]`, y eso ataba la prueba al calendario: el
 * workspace de ejemplo trae tareas con fecha fija, así que en cuanto una de ellas
 * quedaba vencida se ordenaba primero y la suite se ponía roja sin que la app
 * tuviera nada roto. Pasó de verdad (con el reloj en diciembre de 2026 fallaba
 * «lo atrasado va primero» por una tarea del seed vencida hacía 12 días).
 */
const propias = lista.filter((t) => ["t1", "t2", "t5", "s1"].includes(t.id));
propias[0]?.id === "t1"
  ? ok("lo atrasado va primero", propias[0]?.texto.slice(0, 40))
  : mal("lo atrasado va primero", JSON.stringify(propias.map((t) => t.id)));
(await grupos()).join(" · ")
  ? ok("el panel agrupa por vencimiento", (await grupos()).join(" · "))
  : mal("el panel agrupa por vencimiento");
const grupoSinFecha = await page.evaluate(() =>
  [...document.querySelectorAll("[data-mis-tareas-grupo]")]
    .find((n) => n.getAttribute("data-mis-tareas-grupo") === "Sin fecha")
    ?.textContent?.replace(/\s+/g, " ")
    .trim() ?? "",
);
/Sin fecha asignada/.test(grupoSinFecha) && !/Atrasadas/.test(grupoSinFecha)
  ? ok("una fila sin fecha queda en «Sin fecha», no en atrasadas", grupoSinFecha.slice(0, 50))
  : mal("una fila sin fecha queda en «Sin fecha»", grupoSinFecha.slice(0, 60));

/* ====================================================================== */
/* 4. incluir hechas                                                     */
/* ====================================================================== */
console.log("· hechas");
await page.locator("[data-mis-tareas-hechas]").click();
await page.waitForTimeout(600);
lista = await tareas();
const hechas = lista.filter((t) => /Ya está listo|Ticket cerrado/.test(t.texto));
hechas.length === 2
  ? ok("«Incluir hechas» muestra lo terminado por estado y por casilla", `${hechas.length} hechas`)
  : mal("«Incluir hechas» muestra lo terminado por estado y por casilla", JSON.stringify(lista.map((t) => t.texto)));
await page.locator("[data-mis-tareas-hechas]").click();
await page.waitForTimeout(500);

/* ====================================================================== */
/* 6. buscador y navegación                                              */
/* ====================================================================== */
console.log("· filtro");
await page.locator("[data-mis-tareas-buscar]").fill("ticket");
await page.waitForTimeout(500);
lista = await tareas();
lista.length === 1 && lista[0].id === "s1"
  ? ok("el buscador filtra por título", lista[0].texto.slice(0, 40))
  : mal("el buscador filtra por título", JSON.stringify(lista.map((t) => t.id)));
await page.locator("[data-mis-tareas-buscar]").fill("");
await page.waitForTimeout(400);

console.log("· navegar");
await page.locator('[data-mis-tarea="t2"]').click();
await page.waitForTimeout(900);
const navegacion = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return {
    titulo: st.pages[st.selectedId]?.title ?? "",
    panel: !!document.querySelector("[data-mis-tareas]"),
  };
});
navegacion.titulo === "Lanzamiento" && !navegacion.panel
  ? ok("hacer clic en una tarea abre su base y cierra el panel", navegacion.titulo)
  : mal("hacer clic en una tarea abre su base y cierra el panel", JSON.stringify(navegacion));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
