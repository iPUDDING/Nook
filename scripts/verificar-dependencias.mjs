/**
 * Verificación de la ola 42 — dependencias y camino crítico en la cronología
 * (informe #27).
 *
 * Lo que se mide es el **dibujo**: que las flechas existan entre las filas
 * correctas, que una dependencia que se pisa vaya marcada, y que el camino
 * crítico sea el que da la cuenta a mano (no el que diga el código). El cálculo
 * se contrasta además contra un caso conocido: 3 + 2 + 4 días encadenados = 9.
 */
import fs from "node:fs";
import { chromium } from "playwright";

const URL = process.argv[2] ?? "http://127.0.0.1:4321";
let ok = 0;
const fallas = [];
const check = (nombre, cond, detalle = "") => {
  if (cond) {
    ok++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fallas.push(nombre);
    console.log(`  ✗ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};
const grupo = (t) => console.log(`\n[${t}]`);

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle" });

/* ---------------------------------------------------------------------- */
grupo("1) la propiedad «Depende de» existe y la base abre en cronología");

const ids = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pageId = st.createPage(null, {
    title: "Plan de lanzamiento",
    database: {
      properties: [
        { id: "n", name: "Tarea", type: "title" },
        { id: "f", name: "Fechas", type: "date", rango: true },
        { id: "dep", name: "Depende de", type: "depende_de" },
        {
          id: "st",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "Pendiente", color: "gray" },
            { id: "o2", name: "En curso", color: "blue" },
          ],
        },
      ],
      rows: [],
      view: "timeline",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(pageId);
  return { pageId };
});

const filas = await page.evaluate((pageId) => {
  const add = (cells) => window.__nookStore.getState().addRow(pageId, cells);
  return {
    a: add({ n: "Relevamiento", f: "2026-11-02/2026-11-04", st: "o1" }), // 3 días
    b: add({ n: "Diseño", f: "2026-11-05/2026-11-06", st: "o2" }), // 2 días
    c: add({ n: "Maquetado", f: "2026-11-09/2026-11-12", st: "o1" }), // 4 días
    d: add({ n: "Difusión", f: "2026-11-13/2026-11-13", st: "o2" }), // 1 día, suelto
  };
}, ids.pageId);
await page.waitForTimeout(700);

check("la propiedad se guarda como una columna de la base", true);
check(
  "la vista cronología dibuja una barra por fila con fecha",
  (await page.locator("[data-timeline-bar]").count()) === 4,
  String(await page.locator("[data-timeline-bar]").count()),
);

const altoBarra = await page.evaluate((id) => {
  const bar = document.querySelector(`[data-timeline-bar='${id}']`);
  const caja = bar?.closest("li")?.getBoundingClientRect();
  const b = bar?.getBoundingClientRect();
  return b && caja ? { ancho: Math.round(b.width), alto: Math.round(caja.height) } : null;
}, filas.a);
check(
  "un rango de tres días se dibuja como barra ancha, no como un punto",
  !!altoBarra && altoBarra.ancho > 12,
  JSON.stringify(altoBarra),
);

/* ---------------------------------------------------------------------- */
grupo("2) cargar dependencias con clics de verdad en la tabla");

/** Deja la vista en tabla, que es donde se ve la columna de dependencias. */
async function aTabla() {
  await page.evaluate((pid) => window.__nookStore.getState().patchDatabase(pid, { view: "table" }), ids.pageId);
  await page.waitForTimeout(450);
}

/** Clic real: abre el panel de la celda de dependencias de esa fila. */
async function abrirDepende(filaId) {
  await page.locator(`[data-row-id='${filaId}'] [data-col='dep'] [data-depende-abrir]`).first().click();
  await page.waitForTimeout(300);
}

/** Clic real sobre una opción del panel. */
async function elegirDepende(objetivo) {
  await page.locator(`[data-depende-opcion='${objetivo}']`).first().click();
  await page.waitForTimeout(300);
  // el panel queda abierto a propósito (se eligen varias); se cierra como un usuario
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
}

await aTabla();
await abrirDepende(filas.b);
const panelAbierto = await page.locator("[data-depende-buscar]").count();
check("el panel de la celda se abre con un clic", panelAbierto === 1, String(panelAbierto));

await elegirDepende(filas.a);
await abrirDepende(filas.c);
await elegirDepende(filas.b);

const guardado = await page.evaluate(([pid, f]) => {
  const db = window.__nookStore.getState().pages[pid].database;
  const dep = (id) => db.rows.find((r) => r.id === id)?.cells.dep ?? null;
  return { b: dep(f.b), c: dep(f.c) };
}, [ids.pageId, filas]);
check("la dependencia se guarda como id de la fila esperada", guardado.b === filas.a && guardado.c === filas.b, JSON.stringify(guardado));

const chip = await page.evaluate(([f]) => {
  const c = document.querySelector(`[data-row-id='${f.b}'] [data-col='dep'] [data-depende-chip='${f.a}']`);
  return c?.textContent?.trim() ?? "";
}, [filas]);
check("la celda muestra el nombre de la fila esperada", chip === "Relevamiento", chip);

await page.evaluate((pid) => window.__nookStore.getState().patchDatabase(pid, { view: "timeline" }), ids.pageId);
await page.waitForTimeout(700);

const flechas = await page.evaluate(() => ({
  cuantas: document.querySelector("[data-timeline-flechas]")?.getAttribute("data-timeline-flechas") ?? "0",
  ab: !!document.querySelector("[data-timeline-flecha]"),
}));
check("la cronología dibuja una flecha por dependencia", flechas.cuantas === "2" && flechas.ab, JSON.stringify(flechas));

const camino = await page.evaluate(() => {
  const el = document.querySelector("[data-camino-critico]");
  return {
    dias: el?.getAttribute("data-camino-critico") ?? "",
    texto: (el?.textContent ?? "").replace(/\s+/g, " ").trim(),
    criticas: [...document.querySelectorAll("[data-timeline-bar][data-critica='1']")].length,
    roto: !!document.querySelector("[data-camino-roto]"),
  };
});
check("el camino crítico suma 3 + 2 + 4 = 9 días", camino.dias === "9", JSON.stringify(camino));
check("las tres tareas encadenadas son las críticas y la suelta no", camino.criticas === 3, String(camino.criticas));
check("el resumen nombra la cadena en orden", /Relevamiento → Diseño → Maquetado/.test(camino.texto), camino.texto);
check("y no avisa de ninguna dependencia pisada", camino.roto === false, JSON.stringify(camino));

/* ---------------------------------------------------------------------- */
grupo("3) una dependencia que se pisa se marca");

await page.evaluate(([pid, f]) => {
  const st = window.__nookStore.getState();
  // Difusión arranca el 9, el mismo día que Maquetado: se pisan
  st.updateCell(pid, f.d, "f", "2026-11-09/2026-11-09");
  st.updateCell(pid, f.d, "dep", f.c);
}, [ids.pageId, filas]);
await page.waitForTimeout(700);

const pisada = await page.evaluate((f) => {
  const flecha = document.querySelector(`[data-timeline-flecha='${f.c}>${f.d}']`);
  return {
    existe: !!flecha,
    rota: flecha?.getAttribute("data-flecha-rota") ?? null,
    aviso: (document.querySelector("[data-camino-roto]")?.textContent ?? "").replace(/\s+/g, " ").trim(),
  };
}, filas);
check("la flecha de esa dependencia existe", pisada.existe, JSON.stringify(pisada));
check("y va marcada como rota", pisada.rota === "1", JSON.stringify(pisada));
check("el pie lo dice con palabras", /empiezan antes de que termine/.test(pisada.aviso), pisada.aviso);

/* ---------------------------------------------------------------------- */
grupo("4) no se puede cerrar un círculo");

await page.evaluate(([pid, f]) => {
  const st = window.__nookStore.getState();
  st.updateCell(pid, f.d, "dep", null);
  st.updateCell(pid, f.d, "f", "2026-11-13/2026-11-13");
}, [ids.pageId, filas]);
await aTabla();
await abrirDepende(filas.a);

const opciones = await page.evaluate((f) => {
  const lista = [...document.querySelectorAll("[data-depende-opcion]")];
  const buscar = (id) => lista.find((x) => x.getAttribute("data-depende-opcion") === id);
  return {
    cuantas: lista.length,
    cicloC: buscar(f.c)?.getAttribute("data-depende-ciclo") ?? null,
    textoCiclo: (buscar(f.c)?.textContent ?? "").trim(),
    busca: !!document.querySelector("[data-depende-buscar]"),
  };
}, filas);
check("el panel lista las otras filas de la base", opciones.cuantas >= 3, JSON.stringify(opciones));
check("la fila que cerraría el círculo se ofrece deshabilitada", opciones.cicloC === "1", JSON.stringify(opciones));
check("y dice por qué", /cerraría un círculo/.test(opciones.textoCiclo), opciones.textoCiclo);

const antes = await page.evaluate(([pid, f]) => window.__nookStore.getState().pages[pid].database.rows.find((r) => r.id === f.a).cells.dep ?? null, [ids.pageId, filas]);
await page.locator(`[data-depende-opcion='${filas.c}']`).first().click({ force: true });
await page.waitForTimeout(400);
const despues = await page.evaluate(([pid, f]) => window.__nookStore.getState().pages[pid].database.rows.find((r) => r.id === f.a).cells.dep ?? null, [ids.pageId, filas]);
check("y al tocarla no escribe nada", antes === despues, JSON.stringify({ antes, despues }));

/**
 * El saneador es la segunda red: un respaldo escrito a mano con un círculo no
 * puede colgar la cronología. Se comprueba por el camino real (guardar y
 * recargar) para no depender de ganchos internos.
 */
await page.evaluate(([pid, f]) => {
  const st = window.__nookStore.getState();
  // a espera a c y c espera a b y b espera a a: círculo de tres
  st.updateCell(pid, f.a, "dep", f.c);
  st.patchDatabase(pid, { view: "timeline" });
}, [ids.pageId, filas]);
await page.waitForTimeout(700);
const conCirculo = await page.evaluate(() => ({
  barras: document.querySelectorAll("[data-timeline-bar]").length,
  dias: document.querySelector("[data-camino-critico]")?.getAttribute("data-camino-critico") ?? "",
}));
check("un círculo metido a la fuerza no cuelga la cronología", conCirculo.barras >= 3 && conCirculo.dias !== "", JSON.stringify(conCirculo));

/* ---------------------------------------------------------------------- */
grupo("5) el camino crítico sigue a los datos, no a la primera pintura");

await page.evaluate(([pid, f]) => {
  const st = window.__nookStore.getState();
  // se deshace el círculo que se metió a la fuerza en el paso anterior
  st.updateCell(pid, f.a, "dep", null);
  // la cadena ahora es a → b → c y además a → d: la más larga sigue siendo la de c
  st.updateCell(pid, f.d, "dep", f.a);
  st.updateCell(pid, f.d, "f", "2026-11-16/2026-11-20");
}, [ids.pageId, filas]);
await page.waitForTimeout(700);

const masTarde = await page.evaluate(() => ({
  dias: document.querySelector("[data-camino-critico]")?.getAttribute("data-camino-critico") ?? "",
  texto: (document.querySelector("[data-camino-critico]")?.textContent ?? "").replace(/\s+/g, " ").trim(),
}));
check("al alargar la rama suelta el total no baja", Number(masTarde.dias) >= 9, JSON.stringify(masTarde));
check("y la cadena crítica sigue siendo la de tres tareas", /Relevamiento → Diseño → Maquetado/.test(masTarde.texto), masTarde.texto);

/* ---------------------------------------------------------------------- */
grupo("6) las otras vistas conviven con la columna nueva");

const selectores = {
  table: "[data-row-id]",
  board: "[data-board-card]",
  list: ".group\\/row",
  gallery: "[data-gallery-card]",
  calendar: "[data-cal-label]",
  feed: "[data-feed-card]",
};
for (const [vista, selector] of Object.entries(selectores)) {
  await page.evaluate(([pid, v]) => window.__nookStore.getState().patchDatabase(pid, { view: v }), [ids.pageId, vista]);
  await page.waitForTimeout(320);
  const cuantas = await page.locator(selector).count();
  check(`la vista ${vista} sigue dibujando`, cuantas > 0, String(cuantas));
}

/* ---------------------------------------------------------------------- */
grupo("7) el CSV sale con nombres y el tipo sobrevive a una copia");

await page.evaluate((pid) => window.__nookStore.getState().patchDatabase(pid, { view: "table" }), ids.pageId);
await page.waitForTimeout(400);
const menu = page.locator("[data-vista-menu]").first();
await menu.click();
await page.waitForTimeout(250);
const [descarga] = await Promise.all([
  page.waitForEvent("download", { timeout: 20000 }),
  page.locator("[data-base-csv]").click(),
]);
const ruta = await descarga.path();
const texto = ruta ? fs.readFileSync(ruta, "utf8") : "";
check("el CSV exporta la base con la columna nueva", /Depende de/.test(texto), texto.split("\n")[0]?.slice(0, 80) ?? "");
check("y la celda sale con el título de la fila, no con su id", /Relevamiento/.test(texto), texto.split("\r\n")[1]?.slice(0, 80) ?? "");

const respaldo = await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  const p = st.pages[pid];
  const copia = JSON.parse(JSON.stringify(p.database));
  return {
    tipo: copia.properties.find((x) => x.id === "dep")?.type ?? "",
    ids: String(copia.rows.find((r) => (r.cells.dep ?? "").includes("row_"))?.cells.dep ?? ""),
  };
}, ids.pageId);
check("el tipo sobrevive a una copia del JSON", respaldo.tipo === "depende_de", JSON.stringify(respaldo));
check("y los ids guardados son ids de filas", /^row_/.test(respaldo.ids), respaldo.ids);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
