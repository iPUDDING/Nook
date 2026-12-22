/**
 * Verificación de la ola 41 — fechas con rango, hora y zona (#60) y «creado por /
 * editado por» (#28).
 *
 * Lo que se mide es el **texto guardado** y el **texto que se ve**: un rango que se
 * guarda bien y se muestra mal (o al revés) es la mitad de la función.
 */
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
grupo("1) la columna se pone con rango y hora");
const ids = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  /**
   * La base se crea **con la página**: una página nueva no tiene base y
   * `patchDatabase` sólo edita una que exista.
   */
  const pageId = st.createPage(null, {
    title: "Calendario del equipo",
    database: {
      properties: [
        { id: "pr-name", name: "Campaña", type: "title" },
        { id: "pr-dur", name: "Duración", type: "date", rango: true },
        { id: "pr-reu", name: "Reunión", type: "date", hora: true, zona: "America/Argentina/Buenos_Aires" },
      ],
      rows: [],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  window.__nookStore.getState().selectPage(pageId);
  return { pageId };
});
await page.waitForTimeout(700);

const datos = await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(pageId, {
    properties: [
      { id: "pr-name", name: "Campaña", type: "title" },
      { id: "pr-dur", name: "Duración", type: "date", rango: true },
      { id: "pr-reu", name: "Reunión", type: "date", hora: true, zona: "America/Argentina/Buenos_Aires" },
      { id: "pr-cre", name: "Creado por", type: "creado_por" },
      { id: "pr-edi", name: "Editado por", type: "editado_por" },
    ],
    rows: [
      { id: "r1", cells: { "pr-name": "Verano", "pr-dur": "2026-11-03/2026-11-07" }, createdAt: 1 },
      { id: "r2", cells: { "pr-name": "Invierno", "pr-dur": "2026-11-20/2026-12-02" }, createdAt: 2 },
      { id: "r3", cells: { "pr-name": "Kickoff", "pr-reu": "2026-11-05T14:30" }, createdAt: 3 },
      { id: "r4", cells: { "pr-name": "Sin nada" }, createdAt: 4 },
    ],
  });
  return { props: window.__nookStore.getState().pages[pageId].database.properties.map((p) => p.id) };
}, ids.pageId);
await page.waitForTimeout(800);
check("las cinco propiedades quedaron", datos.props.length === 5, datos.props.join(","));

/* ---------------------------------------------------------------------- */
grupo("2) cómo se ve la fecha");
const textos = await page.evaluate(() => {
  const filas = [...document.querySelectorAll("[data-row-id]")];
  const salida = {};
  for (const f of filas) {
    const id = f.getAttribute("data-row-id");
    salida[id] = [...f.querySelectorAll("[data-fecha-celda]")].map((c) => c.innerText.trim());
  }
  return salida;
});
const deFila = (id) => (textos[id] ?? []).join(" | ");
check("el rango se ve «3 – 7 nov 2026»", /3 – 7 nov 2026/.test(deFila("r1")), deFila("r1"));
check("un rango que cruza el mes muestra los dos meses", /20 nov 2026 – 2 dic/.test(deFila("r2")), deFila("r2"));
check("con hora y zona: «5 nov 2026 · 14:30", /5 nov 2026 · 14:30/.test(deFila("r3")), deFila("r3"));
check("y la zona aparece con su abreviatura", /\(ART\)|\(GMT-3\)/.test(deFila("r3")), deFila("r3"));
check("una fila sin fecha no inventa nada", deFila("r4").includes("—") || deFila("r4") === "", deFila("r4"));

/* ---------------------------------------------------------------------- */
grupo("3) editar: rango al revés y horas");
await page.locator("[data-row-id='r1'] [data-fecha-celda] [data-fecha-abrir]").first().click();
await page.waitForTimeout(300);
check("el editor muestra dos campos", (await page.locator("[data-fecha-hasta]").count()) === 1);
await page.locator("[data-fecha-input]").fill("29/11/2026");
await page.locator("[data-fecha-hasta]").fill("21/11/2026");
await page.locator("[data-fecha-hasta]").press("Enter");
await page.waitForTimeout(400);
const invertido = await page.evaluate((pageId) => window.__nookStore.getState().pages[pageId].database.rows.find((r) => r.id === "r1").cells["pr-dur"], ids.pageId);
check("un rango al revés se da vuelta", invertido === "2026-11-21/2026-11-29", String(invertido));

await page.evaluate((pageId) => {
  window.__nookStore.getState().updateCell(pageId, "r3", "pr-reu", "2026-11-05T09:00/2026-11-05T11:00");
}, ids.pageId);
await page.waitForTimeout(400);
const conHoras = await page.evaluate(() => {
  const f = document.querySelector("[data-row-id='r3']");
  return f ? f.innerText.replace(/\s+/g, " ") : "";
});
check("un rango con hora muestra las dos horas", /9:00–11:00/.test(conHoras), conHoras.slice(0, 120));

/* ---------------------------------------------------------------------- */
grupo("4) orden, filtro y agrupación por el inicio");
await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  // se vuelve al rango original para comparar con el otro, que empieza el 20
  st.updateCell(pageId, "r1", "pr-dur", "2026-11-03/2026-11-07");
  st.patchDatabase(pageId, { sorts: [{ propertyId: "pr-dur", dir: "asc" }] });
}, ids.pageId);
await page.waitForTimeout(600);
const filasOrden = await page.evaluate(() =>
  [...document.querySelectorAll("[data-row-id]")].map((f) => f.getAttribute("data-row-id")),
);
check(
  "ordenar por rango usa el inicio (3 antes que 20)",
  filasOrden.indexOf("r1") < filasOrden.indexOf("r2"),
  filasOrden.join(","),
);

await page.evaluate((pageId) => {
  window.__nookStore.getState().setFiltro(pageId, { propertyId: "pr-dur", op: "menor", valor: "2026-11-10" });
}, ids.pageId);
await page.waitForTimeout(600);
const visiblesFiltro = await page.evaluate(() =>
  [...document.querySelectorAll("[data-row-id]")].map((f) => f.getAttribute("data-row-id")),
);
check(
  "filtrar «antes del 10» deja el rango que empieza el 3",
  visiblesFiltro.includes("r1") && !visiblesFiltro.includes("r2"),
  visiblesFiltro.join(","),
);

await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(pageId, { filter: null, filtros: [], sorts: [], groupBy: "pr-cre" });
}, ids.pageId);
await page.waitForTimeout(700);
const grupos = await page.evaluate(() => document.body.innerText);
check("agrupar por «creado por» usa el nombre, no el id", !/mem-/.test(grupos), grupos.match(/mem-\w+/g)?.join(",") ?? "");

grupo("5) quién soy y las firmas de la fila");
const filaAna = await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(pageId, { groupBy: "" });
  st.setYo("mem-ana");
  return window.__nookStore.getState().addRow(pageId, { "pr-name": "Fila de Ana" });
}, ids.pageId);
await page.waitForTimeout(600);
const firmas = await page.evaluate((pageId) => {
  const db = window.__nookStore.getState().pages[pageId].database;
  const fila = db.rows.find((r) => r.cells["pr-name"] === "Fila de Ana");
  return { createdBy: fila?.createdBy, updatedBy: fila?.updatedBy, yo: window.__nookStore.getState().yoId };
}, ids.pageId);
check("la fila nueva queda firmada por quien soy", firmas.createdBy === "mem-ana" && firmas.yo === "mem-ana", JSON.stringify(firmas));

await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.setYo("mem-bruno");
  const fila = st.pages[pageId].database.rows.find((r) => r.cells["pr-name"] === "Fila de Ana");
  st.updateCell(pageId, fila.id, "pr-dur", "2026-12-10/2026-12-12");
}, ids.pageId);
await page.waitForTimeout(500);
const editada = await page.evaluate((pageId) => {
  const db = window.__nookStore.getState().pages[pageId].database;
  const fila = db.rows.find((r) => r.cells["pr-name"] === "Fila de Ana");
  return { createdBy: fila.createdBy, updatedBy: fila.updatedBy };
}, ids.pageId);
check("editar cambia «editado por» y no «creado por»", editada.createdBy === "mem-ana" && editada.updatedBy === "mem-bruno", JSON.stringify(editada));

const celda = await page.evaluate((filaId) => {
  const f = document.querySelector(`[data-row-id='${filaId}']`);
  return f ? [...f.querySelectorAll("[data-miembro-celda]")].map((c) => c.innerText.trim()) : [];
}, filaAna);
check(
  "las dos celdas muestran nombres de verdad",
  celda.some((t) => /Ana Duarte/.test(t)) && celda.some((t) => /Bruno Sosa/.test(t)),
  JSON.stringify(celda),
);

/* ---------------------------------------------------------------------- */
grupo("6) se puede filtrar por quién");
await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.setFiltro(pageId, { propertyId: "pr-cre", op: "es", valor: "mem-ana" });
}, ids.pageId);
await page.waitForTimeout(500);
const filtrado = await page.evaluate(() =>
  [...document.querySelectorAll("[data-row-id]")].map((f) => f.innerText.replace(/\s+/g, " ")),
);
check("el filtro por persona deja lo de Ana", filtrado.every((t) => /Ana Duarte/.test(t)), filtrado.join(" · ").slice(0, 120));

/* ---------------------------------------------------------------------- */
grupo("7) sobrevive a recargar");
await page.evaluate((pageId) => window.__nookStore.getState().patchDatabase(pageId, { filter: null, filtros: [] }), ids.pageId);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate((pageId) => window.__nookStore.getState().selectPage(pageId), ids.pageId);
await page.waitForTimeout(700);
const tras = await page.evaluate((pageId) => {
  const db = window.__nookStore.getState().pages[pageId].database;
  const r1 = db.rows.find((r) => r.id === "r1");
  return {
    rango: db.properties.find((p) => p.id === "pr-dur")?.rango,
    hora: db.properties.find((p) => p.id === "pr-reu")?.hora,
    zona: db.properties.find((p) => p.id === "pr-reu")?.zona,
    valor: r1.cells["pr-dur"],
    yo: window.__nookStore.getState().yoId,
  };
}, ids.pageId);
check("el rango y la hora siguen puestos", tras.rango === true && tras.hora === true, JSON.stringify(tras));
check("la zona sigue puesta", tras.zona === "America/Argentina/Buenos_Aires", String(tras.zona));
check("y el valor guardado no se tocó", tras.valor === "2026-11-03/2026-11-07", String(tras.valor));
check("quién soy también sobrevive", tras.yo === "mem-bruno", String(tras.yo));

/* ---------------------------------------------------------------------- */
grupo("8) saneado de un respaldo raro");
const raro = await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(pageId, {
    properties: [
      { id: "pr-name", name: "Campaña", type: "title" },
      { id: "pr-x", name: "Con zona inventada", type: "date", zona: "Marte/Olympus", rango: "sí" },
    ],
    rows: [{ id: "r9", cells: { "pr-name": "x", "pr-x": "no-es-fecha" }, createdAt: 9, createdBy: 42 }],
  });
  return true;
}, ids.pageId);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const saneado = await page.evaluate((pageId) => {
  window.__nookStore.getState().selectPage(pageId);
  const db = window.__nookStore.getState().pages[pageId].database;
  const prop = db.properties.find((p) => p.id === "pr-x");
  return { zona: prop?.zona ?? null, rango: prop?.rango ?? null, createdBy: db.rows[0]?.createdBy ?? null, yo: window.__nookStore.getState().yoId };
}, ids.pageId);
check("una zona inexistente se descarta", saneado.zona === null, String(saneado.zona));
check("un rango escrito como texto no se toma", saneado.rango === null, String(saneado.rango));
check("una firma que no es un id se descarta", saneado.createdBy === null, String(saneado.createdBy));
check("y siempre hay alguien que soy", typeof saneado.yo === "string" && saneado.yo.length > 0, String(saneado.yo));

check("sin errores de consola en toda la suite", errores.length === 0, errores[0] ?? "");

await b.close();
console.log(`\n${fallas.length ? "❌" : "✅"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) {
  console.log("fallaron: " + fallas.join(" · "));
  process.exit(1);
}
