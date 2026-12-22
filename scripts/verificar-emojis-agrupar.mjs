/**
 * Suite de la ola 28 — **más emojis con búsqueda de verdad** y **agrupar por
 * texto y número** (informe #34).
 *
 * Los dos son achiques de los que se notan al usarlos:
 *
 *  - la búsqueda de emojis antes era `e.includes(q)`: sólo encontraba si
 *    escribías el emoji. Ahora hay ~600 con palabras clave en castellano;
 *  - agrupar sólo aceptaba estado, selección, persona, casilla y fecha. Un texto
 *    («Ciudad») o un número («Prioridad») no se podían agrupar.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

/* ====================================================================== */
console.log("\n[1] el selector de emojis: cantidad y búsqueda");
const idPagina = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, { title: "Prueba de emojis" });
  s.selectPage(id);
  return id;
});
await page.waitForTimeout(600);
await page.locator("text=Agregar icono").first().click();
await page.waitForTimeout(400);
const cuenta = await page.locator("[data-emoji-cuenta]").innerText();
const total = Number(cuenta.match(/(\d+) de (\d+)/)?.[2] ?? 0);
check("el selector abre con muchos emojis", total > 400, cuenta);
check("y están agrupados por tema", (await page.locator("[data-emoji-categoria]").count()) >= 6);
check(
  "los grupos se ven con su nombre",
  (await page.locator("[data-emoji-categoria='trabajo']").count()) === 1,
);

const buscar = async (texto) => {
  await page.locator("[data-icon-search]").fill(texto);
  await page.waitForTimeout(250);
  return page.locator("[data-icon-option]").evaluateAll((n) => n.map((x) => x.getAttribute("data-icon-option")));
};

let encontrados = await buscar("plata");
check("busca por palabra en castellano («plata»)", encontrados.length > 0 && encontrados.length < 40, JSON.stringify(encontrados.slice(0, 8)));
check("y encuentra el dinero", encontrados.includes("💰") || encontrados.includes("💵"), JSON.stringify(encontrados.slice(0, 8)));

encontrados = await buscar("musica");
check("busca sin acento («musica» trae música)", encontrados.some((e) => ["🎵", "🎶", "🎸", "🎧"].includes(e)), JSON.stringify(encontrados.slice(0, 8)));

encontrados = await buscar("reunion");
check("una palabra que antes no encontraba nada, ahora sí", encontrados.length > 0, JSON.stringify(encontrados));

encontrados = await buscar("perro");
check("«perro» encuentra el perro", encontrados.includes("🐶") || encontrados.includes("🐕"), JSON.stringify(encontrados));

encontrados = await buscar("zzzz");
check("sin coincidencias lo dice", (await page.locator("[data-emoji-cuenta]").innerText()).includes("Sin coincidencias"));
check("y no deja botones", encontrados.length === 0);

// elegir uno y que quede puesto
await buscar("cohete");
await page.locator("[data-icon-option='🚀']").first().click();
await page.waitForTimeout(500);
check(
  "elegir un emoji lo guarda en la página",
  (await page.evaluate((id) => window.__nookStore.getState().pages[id].icon, idPagina)) === "🚀",
);

/* ====================================================================== */
console.log("\n[2] agrupar por texto y por número (#34)");
const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const base = s.createPage(null, {
    title: "Clientes",
    icon: "👥",
    database: {
      properties: [
        { id: "title", name: "Cliente", type: "title" },
        { id: "ciudad", name: "Ciudad", type: "text" },
        { id: "prioridad", name: "Prioridad", type: "number" },
      ],
      rows: [
        { id: "r1", cells: { title: "Alfa", ciudad: "Córdoba", prioridad: 2 } },
        { id: "r2", cells: { title: "Beta", ciudad: "Rosario", prioridad: 1 } },
        { id: "r3", cells: { title: "Gamma", ciudad: "Córdoba", prioridad: 3 } },
        { id: "r4", cells: { title: "Delta", ciudad: "", prioridad: 2 } },
      ],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(base);
  return { base };
});
await page.waitForTimeout(600);

await page.evaluate((b) => window.__nookStore.getState().patchDatabase(b, { groupBy: "ciudad" }), ids.base);
await page.waitForTimeout(600);
const seccionesTexto = await page.locator("[data-grupo-tabla]").evaluateAll((n) => n.map((x) => x.getAttribute("data-grupo-tabla")));
check("el texto agrupa una sección por valor", seccionesTexto.includes("v:Córdoba") && seccionesTexto.includes("v:Rosario"), JSON.stringify(seccionesTexto));
check("y las filas sin valor van al final", seccionesTexto[seccionesTexto.length - 1] === "none", JSON.stringify(seccionesTexto));
check(
  "el orden es alfabético",
  seccionesTexto.filter((c) => c.startsWith("v:")).join(",") === "v:Córdoba,v:Rosario",
  JSON.stringify(seccionesTexto),
);
check("las filas se reparten en su sección", (await page.locator("[data-row-id]").count()) === 4);

await page.evaluate((b) => window.__nookStore.getState().patchDatabase(b, { groupBy: "prioridad" }), ids.base);
await page.waitForTimeout(1200);
const seccionesNum = await page.locator("[data-grupo-tabla]").evaluateAll((n) => n.map((x) => x.getAttribute("data-grupo-tabla")));
check("el número agrupa por valor", seccionesNum.join(",").includes("v:2"), JSON.stringify(seccionesNum));
check(
  "y en orden numérico, no alfabético",
  seccionesNum.filter((c) => c.startsWith("v:")).join(",") === "v:1,v:2,v:3",
  JSON.stringify(seccionesNum),
);

/* agrupar y ordenar a la vez, y con el tablero: las columnas siguen el agrupado */
await page.evaluate((b) => window.__nookStore.getState().setView(b, "board"), ids.base);
await page.waitForTimeout(700);
const columnas = await page.locator("[data-board-columna]").evaluateAll((n) => n.map((x) => x.getAttribute("data-board-columna")));
check("el tablero arma una columna por valor", columnas.filter((c) => c.startsWith("v:")).length === 3, JSON.stringify(columnas));

await page.evaluate((b) => window.__nookStore.getState().setView(b, "table"), ids.base);
await page.waitForTimeout(500);

/* ====================================================================== */
console.log("\n[3] el saneado y el menú");
const props = await page.evaluate((b) => window.__nookStore.getState().pages[b].database.properties.map((p) => p.type), ids.base);
check("texto y número están entre las propiedades", props.includes("text") && props.includes("number"));

// una base vieja con subGroupBy por texto se conserva al recargar
await page.evaluate((b) => window.__nookStore.getState().patchDatabase(b, { subGroupBy: "ciudad" }), ids.base);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate((b) => window.__nookStore.getState().selectPage(b), ids.base);
await page.waitForTimeout(600);
const tras = await page.evaluate((b) => {
  const db = window.__nookStore.getState().pages[b].database;
  return { groupBy: db.groupBy, subGroupBy: db.subGroupBy };
}, ids.base);
check("agrupar por número sobrevive a la recarga", tras.groupBy === "prioridad", JSON.stringify(tras));
check("y el segundo nivel por texto también", tras.subGroupBy === "ciudad", JSON.stringify(tras));
check("con las dos secciones dibujadas", (await page.locator("[data-grupo-tabla]").count()) >= 2);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
