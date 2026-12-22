/**
 * Suite de la ola 35 — **recordatorios** (informe #46).
 *
 * Una fecha en una tabla no avisa nada: hay que acordarse de mirarla. Lo que se
 * verifica:
 *
 *  1. que una columna de fecha tenga su botón de recordatorio y sus cinco opciones;
 *  2. que el recordatorio se guarde en la propiedad y sobreviva a la recarga;
 *  3. que la bandeja muestre las filas que vencen dentro de la antelación;
 *  4. que **no** muestre las que vencen más adelante;
 *  5. que diga cuántos días faltan, y «hoy» cuando es hoy;
 *  6. que cuente como atrasado lo que ya venció (hasta una semana);
 *  7. que deje de mostrarlo lo que venció hace más de una semana;
 *  8. que se calcule al leer: al cambiar la fecha, el aviso cambia solo;
 *  9. que una fecha vacía no genere aviso;
 * 10. que sin recordatorio configurado no haya nada;
 * 11. que el saneado acote la antelación y la descarte en columnas que no son fecha;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-recordatorios.mjs http://127.0.0.1:4321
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

/** fechas relativas a hoy, en ISO corto */
const iso = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const id = await page.evaluate(
  (fechas) => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, {
      title: "Vencimientos",
      database: {
        properties: [
          { id: "title", name: "Documento", type: "title" },
          { id: "pf", name: "Vence", type: "date" },
          { id: "pn", name: "Importe", type: "number" },
        ],
        rows: [
          { id: "r1", cells: { title: "Vence en dos días", pf: fechas.dos }, createdAt: Date.now() },
          { id: "r2", cells: { title: "Vence en veinte días", pf: fechas.veinte }, createdAt: Date.now() },
          { id: "r3", cells: { title: "Venció ayer", pf: fechas.ayer }, createdAt: Date.now() },
          { id: "r4", cells: { title: "Venció hace un mes", pf: fechas.mes }, createdAt: Date.now() },
          { id: "r5", cells: { title: "Sin fecha" }, createdAt: Date.now() },
          { id: "r6", cells: { title: "Vence hoy", pf: fechas.hoy }, createdAt: Date.now() },
        ],
        view: "table",
        groupBy: null,
        sorts: [],
        filter: null,
      },
    });
    window.__nookStore.getState().selectPage(id);
    return id;
  },
  { dos: iso(2), veinte: iso(20), ayer: iso(-1), mes: iso(-30), hoy: iso(0) },
);
await page.waitForTimeout(1000);

const bandeja = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    st.setUI({ bandejaOpen: true });
    return true;
  });
const avisosRecordatorio = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-aviso-tipo='recordatorio']")].map((n) => n.textContent?.trim() ?? ""),
  );
const avisosDe = () =>
  page.evaluate(
    (pid) => window.__nookStore.getState().pages[pid].database.properties.find((p) => p.id === "pf")?.recordatorio,
    id,
  );

/* ====================================================================== */
console.log("\n[1] sin recordatorio no hay nada");
/* ====================================================================== */

await bandeja();
await page.waitForTimeout(700);
check("la bandeja arranca sin recordatorios", (await avisosRecordatorio()).length === 0, (await avisosRecordatorio()).join("|"));
await page.locator("[data-bandeja-cerrar]").click();
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[2] el menú de la columna de fecha");
/* ====================================================================== */

await page.getByRole("button", { name: "Propiedades" }).click();
await page.waitForTimeout(400);
check(
  "la columna de fecha ofrece recordatorio",
  (await page.locator("[data-prop-recordatorio='pf']").count()) === 1,
);
check(
  "y la de número no",
  (await page.locator("[data-prop-recordatorio='pn']").count()) === 0,
);
await page.locator("[data-prop-recordatorio='pf']").click();
await page.waitForTimeout(300);
const opciones = await page.evaluate(() =>
  [...document.querySelectorAll("[data-recordatorio]")].map((n) => n.getAttribute("data-recordatorio")),
);
check(
  "hay cinco opciones, de «sin» a una semana",
  opciones.join(",") === "ninguno,0,1,3,7",
  opciones.join(","),
);

/* ====================================================================== */
console.log("\n[3] tres días antes");
/* ====================================================================== */

await page.locator("[data-recordatorio='3']").click();
await page.waitForTimeout(600);
check("queda guardado en la propiedad", (await avisosDe()) === 3, String(await avisosDe()));

await bandeja();
await page.waitForTimeout(700);
let textos = await avisosRecordatorio();
check("aparece lo que vence en dos días", textos.some((t) => t.includes("Vence en dos días")), textos.join("|"));
check("y lo que vence hoy", textos.some((t) => t.includes("Vence hoy")), textos.join("|"));
check("no aparece lo que vence en veinte días", !textos.some((t) => t.includes("veinte")), textos.join("|"));
check("dice cuántos días faltan", textos.some((t) => /vence en 2 días/.test(t)), textos.join("|"));
check("y para hoy dice «vence hoy»", textos.some((t) => /vence hoy/.test(t)), textos.join("|"));
check("no aparece la fila sin fecha", !textos.some((t) => t.includes("Sin fecha")), textos.join("|"));
check("ni la que venció hace un mes", !textos.some((t) => t.includes("hace un mes")), textos.join("|"));
check("la bandeja los cuenta como recordatorios", (await page.locator("[data-bandeja-filtro='recordatorio']").textContent())?.includes("3"), await page.locator("[data-bandeja-filtro='recordatorio']").textContent());

await page.locator("[data-bandeja-cerrar]").click();
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[4] una semana antes: también entra lo atrasado");
/* ====================================================================== */

await page.evaluate(
  ({ pid }) => window.__nookStore.getState().setRecordatorio(pid, "pf", 7),
  { pid: id },
);
await page.waitForTimeout(500);
await bandeja();
await page.waitForTimeout(700);
textos = await avisosRecordatorio();
check("con una semana de antelación entra lo que venció ayer", textos.some((t) => t.includes("Venció ayer")), textos.join("|"));
check("y sigue sin entrar lo de veinte días", !textos.some((t) => t.includes("veinte")), textos.join("|"));
check("ni lo de hace un mes (más de una semana tarde)", !textos.some((t) => t.includes("hace un mes")), textos.join("|"));
await page.locator("[data-bandeja-cerrar]").click();
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[5] se calcula al leer");
/* ====================================================================== */

await page.evaluate(
  ({ pid, fecha }) => window.__nookStore.getState().updateCell(pid, "r2", "pf", fecha),
  { pid: id, fecha: iso(1) },
);
await page.waitForTimeout(600);
await bandeja();
await page.waitForTimeout(700);
textos = await avisosRecordatorio();
check("al adelantar la fecha, su recordatorio aparece solo", textos.some((t) => t.includes("veinte")), textos.join("|"));
await page.locator("[data-bandeja-cerrar]").click();
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[6] quitar el recordatorio");
/* ====================================================================== */

await page.evaluate(({ pid }) => window.__nookStore.getState().setRecordatorio(pid, "pf", null), { pid: id });
await page.waitForTimeout(500);
check("la propiedad queda sin recordatorio", (await avisosDe()) === undefined);
await bandeja();
await page.waitForTimeout(600);
check("y la bandeja no muestra ninguno", (await avisosRecordatorio()).length === 0, (await avisosRecordatorio()).join("|"));
await page.locator("[data-bandeja-cerrar]").click();
await page.waitForTimeout(300);

/* ====================================================================== */
console.log("\n[7] saneado y recarga");
/* ====================================================================== */

await page.evaluate(({ pid }) => window.__nookStore.getState().setRecordatorio(pid, "pf", 5), { pid: id });
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
check("el recordatorio sobrevive a la recarga", (await avisosDe()) === 5, String(await avisosDe()));

await page.evaluate(({ pid }) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(pid, {
    properties: st.pages[pid].database.properties.map((p) =>
      p.id === "pf" ? { ...p, recordatorio: 400 } : p,
    ),
  });
}, { pid: id });
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1300);
const acotado = await avisosDe();
check("al recargar, una antelación absurda se acota a 30", acotado === 30, String(acotado));

await page.evaluate(({ pid }) => window.__nookStore.getState().setRecordatorio(pid, "pn", 3), { pid: id });
await page.waitForTimeout(400);
check(
  "no se puede poner recordatorio a una columna que no es fecha",
  await page.evaluate(
    (pid) => window.__nookStore.getState().pages[pid].database.properties.find((p) => p.id === "pn")?.recordatorio === undefined,
    id,
  ),
);
check("la tabla sigue en pie", (await page.locator("[data-row-id]").count()) > 0);
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
