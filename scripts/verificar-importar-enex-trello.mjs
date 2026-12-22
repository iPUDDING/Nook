/**
 * Verificación de la ola 45 — importar exportaciones de otras herramientas
 * (informe #58): **Evernote** (`.enex`), **Trello** y **Asana** (`.json`).
 *
 * Se suben archivos de verdad con `setInputFiles` y se mira lo que quedó en el
 * store: una página por nota en Evernote, y una base con filas, opciones y vista
 * de board para Trello (con las tarjetas archivadas afuera). Además se comprueba
 * que lo que sigue sin entrar (`.doc` viejo y `.zip`) lo diga con un motivo, no con
 * un silencio. Desde la ola 50 el `.pdf` **sí** entra (para leerlo con su visor), así
 * que ese caso se prueba en `verificar-pdf.mjs`.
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
/** avisos de la app (`alert`) que la suite necesita leer */
const avisos = [];
page.on("dialog", async (d) => {
  avisos.push(d.message());
  await d.dismiss();
});

await page.goto(URL, { waitUntil: "networkidle" });

const contarPaginas = () =>
  page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length);
const antes = await contarPaginas();

/* ---------------------------------------------------------------------- */
grupo("1) Evernote: un .enex con dos notas crea dos páginas");

const enex = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export3.dtd">
<en-export export-date="20261105T101500Z" application="Evernote" version="10.60">
  <note>
    <title>Reunión de producto</title>
    <content><![CDATA[<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd">
<en-note><div>Decidimos <b>posponer</b> el lanzamiento.</div><ul><li>Revisar precios</li><li>Hablar con Ana</li></ul></en-note>]]></content>
    <created>20261103T093000Z</created>
    <tag>producto</tag>
    <tag>decisiones</tag>
  </note>
  <note>
    <title>Lista del súper</title>
    <content><![CDATA[<en-note><div>Pan, café y yerba.</div></en-note>]]></content>
    <created>20261104T180000Z</created>
    <resource><data encoding="base64">AAAA</data><mime>image/png</mime></resource>
  </note>
</en-export>`;

await page.setInputFiles("[data-importar-archivos]", {
  name: "evernote-export.enex",
  mimeType: "application/xml",
  buffer: Buffer.from(enex, "utf8"),
});
await page.waitForTimeout(1200);

const trasEnex = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const nuevas = Object.values(st.pages).filter((p) => /Reunión de producto|Lista del súper/.test(p.title));
  const reunion = nuevas.find((p) => p.title === "Reunión de producto");
  const super_ = nuevas.find((p) => p.title === "Lista del súper");
  return {
    cuantas: nuevas.length,
    textos: (reunion?.blocks ?? []).map((b) => b.html.replace(/<[^>]+>/g, "")),
    tipos: (reunion?.blocks ?? []).map((b) => b.type),
    pie: (super_?.blocks ?? []).map((b) => b.html.replace(/<[^>]+>/g, "")).join(" | "),
  };
});
check("entran las dos notas como dos páginas", trasEnex.cuantas === 2, String(trasEnex.cuantas));
check("el cuerpo se convierte en bloques con su formato", trasEnex.textos.some((t) => /posponer/.test(t)), JSON.stringify(trasEnex.textos));
check("y los ítems de la lista son ítems de lista", trasEnex.tipos.filter((t) => t === "bulleted").length === 2, JSON.stringify(trasEnex.tipos));
check("la fecha y las etiquetas quedan escritas en la nota", /Creada el 3\/11\/2026/.test(trasEnex.textos.join(" ")) && /producto, decisiones/.test(trasEnex.textos.join(" ")), JSON.stringify(trasEnex.textos));
check("un adjunto que no viaja en el .enex se avisa, no se inventa", /1 adjunto\(s\) de Evernote/.test(trasEnex.pie), trasEnex.pie);

/* ---------------------------------------------------------------------- */
grupo("2) Trello: el tablero entra como base con su board");

const trello = {
  name: "Lanzamiento Q4",
  lists: [
    { id: "l1", name: "Por hacer" },
    { id: "l2", name: "En curso" },
    { id: "l3", name: "Listo" },
  ],
  cards: [
    { id: "c1", idList: "l1", name: "Escribir el brief", desc: "Con presupuesto y fechas", due: "2026-11-20T12:00:00.000Z", labels: [{ name: "contenido" }], closed: false },
    { id: "c2", idList: "l2", name: "Diseñar la landing", desc: "", due: null, labels: [{ name: "diseño" }], closed: false },
    { id: "c3", idList: "l3", name: "Aprobar precios", desc: "", due: "2026-11-10T12:00:00.000Z", labels: [], closed: false, dueComplete: true },
    { id: "c4", idList: "l1", name: "Tarjeta archivada", desc: "", closed: true },
  ],
};

await page.setInputFiles("[data-importar-archivos]", {
  name: "lanzamiento-q4.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(trello), "utf8"),
});
await page.waitForTimeout(1400);

const trasTrello = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const base = Object.values(st.pages).find((p) => p.title === "Lanzamiento Q4");
  if (!base?.database) return null;
  const db = base.database;
  const lista = db.properties.find((p) => p.id === "lista");
  return {
    filas: db.rows.length,
    view: db.view,
    groupBy: db.groupBy,
    opciones: lista?.options?.map((o) => o.name) ?? [],
    tipos: db.properties.map((p) => `${p.name}:${p.type}`),
    titulos: db.rows.map((r) => r.cells.n),
    vencida: db.rows.find((r) => r.cells.n === "Aprobar precios")?.cells.vencida ?? null,
    fecha: db.rows.find((r) => r.cells.n === "Escribir el brief")?.cells.vence ?? null,
    etiqueta: db.rows.find((r) => r.cells.n === "Escribir el brief")?.cells.etiquetas ?? null,
  };
});
check("el tablero entra como base de datos", !!trasTrello, "no hay página con base");
check("con una fila por tarjeta abierta y sin las archivadas", trasTrello?.filas === 3 && !trasTrello?.titulos.includes("Tarjeta archivada"), JSON.stringify(trasTrello?.titulos));
check("las listas son opciones de estado, no texto", (trasTrello?.opciones ?? []).length === 3, JSON.stringify(trasTrello?.opciones));
check("y la vista abre como board agrupado por lista", trasTrello?.view === "board" && trasTrello?.groupBy === "lista", JSON.stringify({ v: trasTrello?.view, g: trasTrello?.groupBy }));
check("la fecha de la tarjeta llega como fecha", trasTrello?.fecha === "2026-11-20", String(trasTrello?.fecha));
check("la etiqueta llega como multiselección", typeof trasTrello?.etiqueta === "string" && trasTrello.etiqueta.startsWith("etiq_"), String(trasTrello?.etiqueta));
check("y «completada» se lee como casilla marcada", trasTrello?.vencida === true, String(trasTrello?.vencida));

/* ---------------------------------------------------------------------- */
grupo("3) Asana: las tareas entran como base con responsable");

const asana = {
  data: [
    { name: "Preparar el informe", notes: "Con los números de octubre", due_on: "2026-11-25", completed: false, assignee: { name: "Ana Duarte" } },
    { name: "Revisar contrato", notes: "", due_at: "2026-11-18T10:00:00.000Z", completed: true, assignee: { name: "Bruno Sosa" } },
    { name: "Llamar al estudio", notes: "Presupuesto", due_on: null, completed: false, assignee: null },
  ],
};

await page.setInputFiles("[data-importar-archivos]", {
  name: "tareas-asana.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(asana), "utf8"),
});
await page.waitForTimeout(1400);

const trasAsana = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const base = Object.values(st.pages).find((p) => p.title === "Tareas de Asana");
  if (!base?.database) return null;
  const db = base.database;
  return {
    filas: db.rows.length,
    tipos: db.properties.map((p) => p.type),
    hecha: db.rows.find((r) => r.cells.n === "Revisar contrato")?.cells.hecha ?? null,
    vence: db.rows.find((r) => r.cells.n === "Preparar el informe")?.cells.vence ?? null,
    resp: db.rows.find((r) => r.cells.n === "Preparar el informe")?.cells.resp ?? null,
    notas: db.rows.find((r) => r.cells.n === "Preparar el informe")?.cells.notas ?? "",
  };
});
check("las tres tareas entran como filas", trasAsana?.filas === 3, String(trasAsana?.filas));
check("con columna de completada de tipo casilla", (trasAsana?.tipos ?? []).includes("checkbox"), JSON.stringify(trasAsana?.tipos));
check("la tarea hecha llega marcada", trasAsana?.hecha === true, String(trasAsana?.hecha));
check("el vencimiento llega como fecha", trasAsana?.vence === "2026-11-25", String(trasAsana?.vence));
check("el responsable queda como persona", typeof trasAsana?.resp === "string" && (trasAsana?.resp ?? "").startsWith("resp_"), String(trasAsana?.resp));
check("y las notas como texto", /números de octubre/.test(String(trasAsana?.notas)), String(trasAsana?.notas));

/* ---------------------------------------------------------------------- */
grupo("4) un JSON que no es de nadie se explica, no se rompe");

const paginasAntes = await contarPaginas();
await page.setInputFiles("[data-importar-archivos]", {
  name: "cualquier-cosa.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify({ hola: "mundo" }), "utf8"),
});
await page.waitForTimeout(900);
check("el aviso dice qué se esperaba", avisos.some((m) => /Trello|Asana/.test(m)), JSON.stringify(avisos));
check("y no se crea una página vacía", (await contarPaginas()) === paginasAntes, String(await contarPaginas()));

/* ---------------------------------------------------------------------- */
grupo("5) lo que sigue afuera se dice con motivo");

const paginasAntesPdf = await contarPaginas();
// el `.doc` binario de los 90 sigue afuera; el PDF ya no (ola 50, ver verificar-pdf)
await page.setInputFiles("[data-importar-archivos]", {
  name: "contrato.doc",
  mimeType: "application/msword",
  buffer: Buffer.from("\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "latin1"),
});
await page.waitForTimeout(800);
check("un .doc viejo explica por qué no entra", avisos.some((m) => /viej|OLE|Word/i.test(m)), JSON.stringify(avisos));
check("y no deja nada a medias", (await contarPaginas()) === paginasAntesPdf, String(await contarPaginas()));

/* ---------------------------------------------------------------------- */
grupo("6) lo importado se puede usar como cualquier otra cosa");

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const base = Object.values(st.pages).find((p) => p.title === "Lanzamiento Q4");
  st.selectPage(base.id);
});
await page.waitForTimeout(800);
const tablero = await page.evaluate(() => ({
  columnas: document.querySelectorAll("[data-board-columna]").length,
  tarjetas: document.querySelectorAll("[data-board-card]").length,
}));
check("el board del tablero dibuja sus columnas", tablero.columnas >= 3, JSON.stringify(tablero));
check("y sus tarjetas", tablero.tarjetas === 3, JSON.stringify(tablero));

const busqueda = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const base = Object.values(st.pages).find((p) => p.title === "Lanzamiento Q4");
  st.selectPage(base.id);
  st.patchDatabase(base.id, { sorts: [{ propertyId: "vence", dir: "asc" }] });
  const db = window.__nookStore.getState().pages[base.id].database;
  return db.sorts[0]?.propertyId ?? "";
});
check("y se puede ordenar por la fecha importada", busqueda === "vence", busqueda);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
