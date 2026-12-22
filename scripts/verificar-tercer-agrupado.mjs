/**
 * Suite de la ola 32 — **tercer nivel de agrupado** (informe #34, lo que faltaba).
 *
 * La tabla agrupaba en dos niveles. Tres es el tope útil: estado → equipo → mes es
 * la forma en que se mira un tablero de verdad. Lo que se verifica:
 *
 *  1. que el menú «Agrupar» ofrezca un tercer nivel sólo si hay segundo;
 *  2. que se dibujen las cabeceras de los tres niveles con su atributo propio;
 *  3. que cada nivel cuente **sus** filas y el primero cuente todas las suyas;
 *  4. que las filas queden dentro de su tercer nivel, en orden;
 *  5. que plegar un tercer nivel no pliegue el mismo nombre de otra rama;
 *  6. que plegar el primero esconda a los otros dos;
 *  7. que el «+» de un tercer nivel cree la fila con los **tres** valores (antes
 *     escribía la clave compuesta en la celda);
 *  8. que quitar el tercer nivel deje el segundo intacto;
 *  9. que el saneado descarte un tercer nivel repetido o inexistente;
 * 10. que sobreviva a la recarga y que el tablero no dibuje niveles;
 * 11. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-tercer-agrupado.mjs http://127.0.0.1:4321
 */
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
let ok = 0;
let fail = 0;
const check = (nombre, cond, extra = "") => {
  if (cond) {
    ok++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fail++;
    console.log(`  ✗ ${nombre}${extra ? ` — ${extra}` : ""}`);
  }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

/* ====================================================================== */
console.log("\n[1] la base: estado, equipo y mes");
/* ====================================================================== */

const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Sprint",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        {
          id: "pe",
          name: "Estado",
          type: "status",
          options: [
            { id: "e1", name: "Pendiente", color: "gray" },
            { id: "e2", name: "En curso", color: "blue" },
            { id: "e3", name: "Listo", color: "green" },
          ],
        },
        {
          id: "pq",
          name: "Equipo",
          type: "select",
          options: [
            { id: "q1", name: "Frontend", color: "purple" },
            { id: "q2", name: "Backend", color: "orange" },
          ],
        },
        { id: "pf", name: "Fecha", type: "date" },
      ],
      rows: [
        { id: "r1", cells: { title: "Uno", pe: "e1", pq: "q1", pf: "2026-11-05" }, createdAt: Date.now() },
        { id: "r2", cells: { title: "Dos", pe: "e1", pq: "q2", pf: "2026-11-12" }, createdAt: Date.now() },
        { id: "r3", cells: { title: "Tres", pe: "e2", pq: "q1", pf: "2026-12-01" }, createdAt: Date.now() },
        { id: "r4", cells: { title: "Cuatro", pe: "e2", pq: "q2", pf: "2026-11-20" }, createdAt: Date.now() },
        { id: "r5", cells: { title: "Cinco", pe: "e3", pq: "q2", pf: "2026-12-03" }, createdAt: Date.now() },
        { id: "r6", cells: { title: "Seis", pe: "e3", pq: "q2", pf: "2026-12-15" }, createdAt: Date.now() },
      ],
      view: "table",
      groupBy: "pe",
      subGroupBy: "pq",
      granularidadFecha: "mes",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(1000);

/** los bloques del cuerpo, en orden: cabeceras con su nivel y filas con su título */
const bloques = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("tbody tr")].map((tr) => {
      const g = tr.getAttribute("data-grupo-tabla");
      const s2 = tr.getAttribute("data-subgrupo-tabla");
      const s3 = tr.getAttribute("data-subgrupo2-tabla");
      const cuenta = tr.querySelector("[data-grupo-nombre]")?.parentElement?.querySelector(".tabular-nums")
        ?.textContent;
      return {
        tipo: g ? 1 : s2 ? 2 : s3 ? 3 : 0,
        clave: g ?? s2 ?? s3 ?? "",
        nombre: tr.querySelector("[data-grupo-nombre]")?.textContent?.trim() ?? "",
        cuenta: cuenta ? Number(cuenta) : null,
        fila: tr.getAttribute("data-row-id") ?? "",
      };
    }),
  );

const db = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].database, id);
const patch = (p) => page.evaluate(({ pid, p }) => window.__nookStore.getState().patchDatabase(pid, p), { pid: id, p });

let b = await bloques();
check("con dos niveles hay tres cabeceras de nivel 1", b.filter((x) => x.tipo === 1).length === 3, String(b.filter((x) => x.tipo === 1).length));
check("y cinco de nivel 2", b.filter((x) => x.tipo === 2).length === 5, String(b.filter((x) => x.tipo === 2).length));
check("todavía no hay tercer nivel", b.every((x) => x.tipo !== 3));

/* ====================================================================== */
console.log("\n[2] el menú ofrece el tercer nivel");
/* ====================================================================== */

await page.getByRole("button", { name: "Agrupar" }).click();
await page.waitForTimeout(300);
check(
  "el menú muestra el bloque de tercer nivel",
  (await page.locator("[data-subagrupar2-prop]").count()) > 0,
  String(await page.locator("[data-subagrupar2-prop]").count()),
);
await page.locator("[data-subagrupar2-prop='pf']").click();
await page.waitForTimeout(900);
b = await bloques();
check("aparecen cinco cabeceras de tercer nivel", b.filter((x) => x.tipo === 3).length === 5, JSON.stringify(b.filter((x) => x.tipo === 3).map((x) => x.nombre)));
check(
  "la fecha se agrupa por mes",
  b.filter((x) => x.tipo === 3).every((x) => /f:\d{4}-\d{2}$/.test(x.clave)),
  JSON.stringify(b.filter((x) => x.tipo === 3).map((x) => x.clave)),
);

/* ====================================================================== */
console.log("\n[3] los contadores de cada nivel");
/* ====================================================================== */

const n1 = b.filter((x) => x.tipo === 1);
check("el primer nivel cuenta todas sus filas", n1.map((x) => x.cuenta).join("|") === "2|2|2", JSON.stringify(n1.map((x) => x.cuenta)));
const listo = b.filter((x) => x.tipo === 3 && x.cuenta === 2)[0];
check("el tercer nivel cuenta las suyas", !!listo && listo.cuenta === 2, JSON.stringify(listo));
check(
  "y una sola cabecera de tercer nivel por rama",
  new Set(b.filter((x) => x.tipo === 3).map((x) => x.clave)).size === 5,
);

/* ====================================================================== */
console.log("\n[4] las filas están donde corresponde");
/* ====================================================================== */

/** las filas que vienen después de una cabecera, hasta la próxima del mismo nivel o menor */
const filasDe = (clave) => {
  const i = b.findIndex((x) => x.clave === clave);
  const nivel = b[i].tipo;
  const out = [];
  for (let j = i + 1; j < b.length; j++) {
    if (b[j].tipo > 0 && b[j].tipo <= nivel) break;
    if (b[j].tipo === 0 && b[j].fila) out.push(b[j].fila);
  }
  return out;
};
const pendiente = b.find((x) => x.tipo === 1 && x.nombre === "Pendiente");
const frontPend = b.find((x) => x.tipo === 2 && b.indexOf(x) > b.indexOf(pendiente) && x.nombre === "Frontend");
check("la fila de Frontend/Pendiente cuelga de su rama", filasDe(frontPend.clave).join(",") === "r1", filasDe(frontPend.clave).join(","));
const listoRama = b.find((x) => x.tipo === 2 && x.nombre === "Backend" && b.indexOf(x) > b.indexOf(b.find((y) => y.tipo === 1 && y.nombre === "Listo")));
check("y la de Listo/Backend tiene sus dos filas", filasDe(listoRama.clave).join(",") === "r5,r6", filasDe(listoRama.clave).join(","));

/* ====================================================================== */
console.log("\n[5] plegar un tercer nivel no toca el de al lado");
/* ====================================================================== */

const claveListo = listo.clave;
await page.locator(`[data-grupo-toggle='${claveListo}']`).first().click();
await page.waitForTimeout(600);
b = await bloques();
check("se esconden las filas del grupo plegado", !b.some((x) => x.fila === "r5") && !b.some((x) => x.fila === "r6"));
check("pero la cabecera sigue ahí", b.some((x) => x.clave === claveListo));
check(
  "y el resto de los terceros niveles sigue abierto",
  b.filter((x) => x.tipo === 3).length === 5 && b.some((x) => x.fila === "r1"),
  String(b.filter((x) => x.fila).length),
);
const colapsadas = (await db()).colapsadas;
check("la clave guardada lleva el camino completo", colapsadas.some((c) => c.startsWith("s3:pf:")), JSON.stringify(colapsadas));

/* ====================================================================== */
console.log("\n[6] plegar el primer nivel esconde los otros dos");
/* ====================================================================== */

const clavePend = pendiente.clave;
await page.locator(`[data-grupo-toggle='${clavePend}']`).first().click();
await page.waitForTimeout(600);
b = await bloques();
check("no quedan cabeceras de nivel 2 del grupo plegado", b.filter((x) => x.tipo === 2).length === 3, String(b.filter((x) => x.tipo === 2).length));
check("ni filas suyas", !b.some((x) => x.fila === "r1" || x.fila === "r2"));
check("las de los otros grupos siguen", b.some((x) => x.fila === "r3"));
// se despliegan de nuevo para el resto de la suite
await page.locator(`[data-grupo-toggle='${clavePend}']`).first().click();
await page.locator(`[data-grupo-toggle='${claveListo}']`).first().click();
await page.waitForTimeout(700);

/* ====================================================================== */
console.log("\n[7] el «+» de un tercer nivel crea la fila con los tres valores");
/* ====================================================================== */

b = await bloques();
const tercero = b.filter((x) => x.tipo === 3).pop();
await page.locator(`[data-grupo-agregar='${tercero.clave}']`).first().click();
await page.waitForTimeout(1000);
const filas = (await db()).rows;
const nueva = filas[filas.length - 1];
check(
  "la fila nueva trae estado, equipo y mes",
  nueva.cells.pe === "e3" && nueva.cells.pq === "q2" && String(nueva.cells.pf ?? "").startsWith("2026-12"),
  JSON.stringify(nueva.cells),
);
check(
  "y ningún valor es una clave compuesta",
  !Object.values(nueva.cells).some((v) => typeof v === "string" && (v.startsWith("s2:") || v.startsWith("s3:"))),
  JSON.stringify(nueva.cells),
);
check("la fila aparece en el grupo", (await bloques()).some((x) => x.fila === nueva.id));

/* ====================================================================== */
console.log("\n[8] quitar el tercer nivel deja el segundo");
/* ====================================================================== */

await page.getByRole("button", { name: "Agrupar" }).click();
await page.waitForTimeout(300);
await page.locator("[data-subagrupar2-quitar]").click();
await page.waitForTimeout(800);
b = await bloques();
check("no quedan cabeceras de tercer nivel", b.every((x) => x.tipo !== 3));
check("y el segundo nivel sigue", b.filter((x) => x.tipo === 2).length === 5, String(b.filter((x) => x.tipo === 2).length));
check("el saneado borró la configuración", !(await db()).subGroupBy2);

/* ====================================================================== */
console.log("\n[9] saneado del tercer nivel");
/* ====================================================================== */

await patch({ subGroupBy2: "pe" });
await page.waitForTimeout(700);
check("un tercer nivel igual al primero no dibuja nada", (await bloques()).every((x) => x.tipo !== 3));

await patch({ subGroupBy2: "pq" });
await page.waitForTimeout(700);
check("uno igual al segundo tampoco", (await bloques()).every((x) => x.tipo !== 3));

await patch({ subGroupBy2: "noexiste" });
await page.waitForTimeout(700);
check("ni una propiedad que no existe", (await bloques()).every((x) => x.tipo !== 3));

// el saneado de verdad pasa al cargar: lo inválido no se guarda
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
check("al recargar, el tercer nivel inválido se descarta", !(await db()).subGroupBy2, JSON.stringify((await db()).subGroupBy2));
check("y el segundo nivel sigue en pie", (await db()).subGroupBy === "pq");

await patch({ subGroupBy2: "pf" });
await page.waitForTimeout(900);

/* ====================================================================== */
console.log("\n[10] recarga y otras vistas");
/* ====================================================================== */

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1500);
b = await bloques();
check("el tercer nivel sobrevive a la recarga", b.filter((x) => x.tipo === 3).length === 5, String(b.filter((x) => x.tipo === 3).length));

await page.locator("[data-view='board']").first().click();
await page.waitForTimeout(900);
check("el tablero no dibuja cabeceras de grupo de tabla", (await page.locator("[data-grupo-tabla]").count()) === 0);
await page.locator("[data-view='table']").first().click();
await page.waitForTimeout(900);
b = await bloques();
check("y al volver a la tabla los tres niveles siguen", b.filter((x) => x.tipo === 3).length === 5);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
