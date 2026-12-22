/**
 * Suite de la ola 36 — **importar .docx y .html** (informe #58).
 *
 * Hasta acá entraban Markdown, texto y CSV. Lo que se verifica:
 *
 *  1. que un `.docx` real (ZIP + XML) se abra como página, con su título;
 *  2. que los títulos de Word se conviertan en bloques de título;
 *  3. que la negrita del original llegue como negrita;
 *  4. que una lista de Word entre como viñetas;
 *  5. que funcione igual con el ZIP **comprimido** (deflate) y sin comprimir;
 *  6. que un `.docx` sin documento adentro se rechace con un motivo;
 *  7. que el HTML de Notion entre con su título, párrafos, listas y tabla;
 *  8. que el HTML no arrastre `<script>` ni `<style>`;
 *  9. que un PDF o un `.doc` viejo se rechacen **diciendo por qué**;
 * 10. que el Markdown de siempre siga entrando;
 * 11. que las páginas importadas sobrevivan a la recarga;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-importar-docx.mjs http://127.0.0.1:4321
 */
import { chromium } from "playwright";
import zlib from "node:zlib";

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

/* -------------------------------------------------------------------------- */
/*  un ZIP mínimo, para armar un .docx de verdad                               */
/* -------------------------------------------------------------------------- */

function zip(entradas, comprimir) {
  const partes = [];
  const central = [];
  let offset = 0;
  for (const { nombre, contenido } of entradas) {
    const datos = Buffer.from(contenido, "utf8");
    const cuerpo = comprimir ? zlib.deflateRawSync(datos) : datos;
    const metodo = comprimir ? 8 : 0;
    const nombreBuf = Buffer.from(nombre, "utf8");

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(metodo, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(cuerpo.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(nombreBuf.length, 26);
    local.writeUInt16LE(0, 28);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0, 8);
    cen.writeUInt16LE(metodo, 10);
    cen.writeUInt32LE(0, 12);
    cen.writeUInt32LE(0, 16);
    cen.writeUInt32LE(cuerpo.length, 20);
    cen.writeUInt32LE(datos.length, 24);
    cen.writeUInt16LE(nombreBuf.length, 28);
    cen.writeUInt16LE(0, 30);
    cen.writeUInt16LE(0, 32);
    cen.writeUInt16LE(0, 34);
    cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38);
    cen.writeUInt32LE(offset, 42);

    partes.push(local, nombreBuf, cuerpo);
    central.push(cen, nombreBuf);
    offset += local.length + nombreBuf.length + cuerpo.length;
  }
  const dir = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(0, 4);
  fin.writeUInt16LE(0, 6);
  fin.writeUInt16LE(entradas.length, 8);
  fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(dir.length, 12);
  fin.writeUInt32LE(offset, 16);
  fin.writeUInt16LE(0, 20);
  return Buffer.concat([...partes, dir, fin]);
}

const XML_DOCX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Informe trimestral</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Resultados</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Vendimos </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>más</w:t></w:r><w:r><w:t xml:space="preserve"> que el año pasado.</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Primer punto</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Segundo punto</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Quote"/></w:pPr><w:r><w:t>Una cita al pasar</w:t></w:r></w:p>
</w:body></w:document>`;

const HTML_NOTION = `<!DOCTYPE html><html><head><style>.x{color:red}</style><script>alert("no")</script></head>
<body><article class="page"><h1>Notas de la reunión</h1>
<p>Estuvimos con <strong>Ana</strong> y con <em>Beto</em>.</p>
<ul><li>Primero<ul><li>sub punto</li></ul></li><li>Segundo</li></ul>
<h2>Decisiones</h2>
<table><tr><th>Tema</th><th>Dueño</th></tr><tr><td>Precio</td><td>Ana</td></tr></table>
<blockquote>Nos vemos el martes</blockquote>
</article></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const errores = [];
const dialogos = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/favicon/i.test(m.text()) && errores.push(m.text().slice(0, 160)));
page.on("dialog", async (d) => {
  dialogos.push(d.message());
  await d.dismiss();
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const paginas = () =>
  page.evaluate(() => Object.values(window.__nookStore.getState().pages).map((p) => ({ id: p.id, title: p.title })));
const bloquesDe = (title) =>
  page.evaluate(
    (title) => {
      const p = Object.values(window.__nookStore.getState().pages).find((x) => x.title === title);
      return p ? p.blocks.map((b) => ({ type: b.type, html: b.html, table: b.table ?? null })) : null;
    },
    title,
  );

/* ====================================================================== */
console.log("\n[1] importar un .docx comprimido");
/* ====================================================================== */

const antes = (await paginas()).length;
await page.locator("[data-importar-archivos]").setInputFiles({
  name: "informe.docx",
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buffer: zip([{ nombre: "word/document.xml", contenido: XML_DOCX }], true),
});
await page.waitForTimeout(1500);

const luego = await paginas();
check("se creó una página", luego.length === antes + 1, `${antes} → ${luego.length}`);
const nueva = luego.find((p) => p.title === "Informe trimestral");
check("con el título del documento de Word", !!nueva, JSON.stringify(luego.map((p) => p.title)));

let bloques = nueva ? await bloquesDe("Informe trimestral") : [];
check("el H1 de Word es un bloque de título", bloques[0]?.type === "h1", JSON.stringify(bloques.slice(0, 2)));
check("el H2 también", bloques[1]?.type === "h2", JSON.stringify(bloques[1]));
check("y los párrafos son párrafos", bloques.some((b) => b.type === "paragraph"), JSON.stringify(bloques.map((b) => b.type)));
const parrafo = bloques.find((b) => b.type === "paragraph")?.html ?? "";
check("la negrita del original sobrevive", /<strong>más<\/strong>/.test(parrafo), parrafo);
check("la cita se reconoce como cita", bloques.some((b) => b.type === "quote"), JSON.stringify(bloques.map((b) => b.type)));
check(
  "la lista de Word entra como viñetas",
  bloques.filter((b) => b.type === "bulleted").length === 2,
  JSON.stringify(bloques.map((b) => b.type)),
);

/* ====================================================================== */
console.log("\n[2] el mismo .docx sin comprimir");
/* ====================================================================== */

await page.locator("[data-importar-archivos]").setInputFiles({
  name: "informe2.docx",
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buffer: zip([{ nombre: "word/document.xml", contenido: XML_DOCX }], false),
});
await page.waitForTimeout(1500);
const sinComprimir = (await paginas()).filter((p) => p.title === "Informe trimestral").length;
check("un ZIP sin comprimir también se lee", sinComprimir === 2, String(sinComprimir));

/* ====================================================================== */
console.log("\n[3] un .docx roto se rechaza con motivo");
/* ====================================================================== */

const paginasAntes = (await paginas()).length;
await page.locator("[data-importar-archivos]").setInputFiles({
  name: "roto.docx",
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buffer: zip([{ nombre: "word/otros.xml", contenido: "<x/>" }], true),
});
await page.waitForTimeout(1200);
check("no crea una página vacía", (await paginas()).length === paginasAntes);
check(
  "y dice qué pasó",
  dialogos.some((m) => /no tiene el documento|dañado/i.test(m)),
  dialogos.join(" | "),
);

/* ====================================================================== */
console.log("\n[4] HTML de Notion");
/* ====================================================================== */

dialogos.length = 0;
await page.locator("[data-importar-archivos]").setInputFiles({
  name: "notas.html",
  mimeType: "text/html",
  buffer: Buffer.from(HTML_NOTION, "utf8"),
});
await page.waitForTimeout(1500);
const html = await bloquesDe("Notas de la reunión");
check("el H1 del export es el título de la página", !!html, JSON.stringify((await paginas()).map((p) => p.title)));
check("los párrafos conservan negrita y cursiva", !!html?.find((b) => /<strong>Ana<\/strong>/.test(b.html) && /<em>Beto<\/em>/.test(b.html)), JSON.stringify(html?.map((b) => b.html)));
check(
  "la lista anidada no duplica el sub-punto dentro del padre",
  html?.filter((b) => b.type === "bulleted").length === 3,
  JSON.stringify(html?.filter((b) => b.type === "bulleted").map((b) => b.html)),
);
check("el H2 entra como título", !!html?.find((b) => b.type === "h2" && b.html === "Decisiones"));
check("la tabla entra como tabla", !!html?.find((b) => b.type === "table" && b.table?.header?.[0] === "Tema"), JSON.stringify(html?.find((b) => b.type === "table")));
check("la cita entra como cita", !!html?.find((b) => b.type === "quote"));
const todo = JSON.stringify(html);
check("no quedan scripts ni estilos", !/alert\(|color:red/.test(todo), todo.slice(0, 120));

/* ====================================================================== */
console.log("\n[5] lo que no entra, con el motivo");
/* ====================================================================== */

dialogos.length = 0;
await page.locator("[data-importar-archivos]").setInputFiles({
  name: "viejo.doc",
  mimeType: "application/msword",
  buffer: Buffer.from("no soy un docx", "utf8"),
});
await page.waitForTimeout(900);
check("un .doc se rechaza explicando", dialogos.some((m) => /binarios de Word/i.test(m)), dialogos.join(" | "));

dialogos.length = 0;
/**
 * El PDF ya **no** se rechaza (ola 50): entra como documento con su visor. Lo que
 * sigue sin entrar es cualquier adjunto raro como página de texto, y eso es lo que
 * se comprueba acá. El camino del PDF tiene su propia suite (`verificar-pdf.mjs`).
 */
const paginasAntesPdf = await page.evaluate(
  () => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length,
);
await page.locator("[data-importar-archivos]").setInputFiles({
  name: "contrato.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
    "latin1",
  ),
});
await page.waitForTimeout(1500);
const paginasTrasPdf = await page.evaluate(
  () => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length,
);
check("un PDF ya entra como documento con visor", paginasTrasPdf === paginasAntesPdf + 1, `${paginasAntesPdf} → ${paginasTrasPdf}`);
check("y sin cartel de error", dialogos.length === 0, dialogos.join(" | "));

/* ====================================================================== */
console.log("\n[6] el Markdown de siempre y la recarga");
/* ====================================================================== */

await page.locator("[data-importar-archivos]").setInputFiles({
  name: "viejas-notas.md",
  mimeType: "text/markdown",
  buffer: Buffer.from("# Título\n\nUn párrafo con **negrita**.\n\n- uno\n- dos\n", "utf8"),
});
await page.waitForTimeout(1300);
check("el Markdown sigue entrando", (await paginas()).some((p) => p.title.includes("viejas-notas") || p.title === "Título"), JSON.stringify((await paginas()).map((p) => p.title)));

await page.waitForTimeout(600);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const tras = await paginas();
check("las páginas importadas sobreviven a la recarga", tras.some((p) => p.title === "Informe trimestral") && tras.some((p) => p.title === "Notas de la reunión"), JSON.stringify(tras.map((p) => p.title)));
const blocksTras = await bloquesDe("Notas de la reunión");
check("y sus bloques están intactos", blocksTras?.length === html?.length, `${blocksTras?.length} vs ${html?.length}`);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 2).join(" · "));

await browser.close();
console.log(`\n${fail === 0 ? "✅" : "❌"} ${ok}/${ok + fail} verificaciones reales`);
process.exit(fail === 0 ? 0 : 1);
