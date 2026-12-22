/**
 * Verificación de la ola 39 — ZIP del workspace (informe #59).
 *
 * Se hace el clic de verdad, se espera la descarga real y después se **abre el
 * archivo** con Node (directorio central del ZIP) y con `unzip -t` si está en el
 * sistema: lo que se prueba es el archivo que recibiría el usuario, no el estado
 * interno de la app.
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

/* ------------------------ leer un ZIP sin dependencias ------------------- */
function leerZip(buffer) {
  // fin del directorio central: se busca hacia atrás la firma 0x06054b50
  let fin = -1;
  for (let i = buffer.length - 22; i >= 0; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("sin directorio central");
  const total = buffer.readUInt16LE(fin + 10);
  let p = buffer.readUInt32LE(fin + 16);
  const salida = [];
  for (let n = 0; n < total; n++) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error("entrada central rara");
    const metodo = buffer.readUInt16LE(p + 10);
    const crc = buffer.readUInt32LE(p + 16);
    const comprimido = buffer.readUInt32LE(p + 20);
    const crudo = buffer.readUInt32LE(p + 24);
    const largoNombre = buffer.readUInt16LE(p + 28);
    const largoExtra = buffer.readUInt16LE(p + 30);
    const largoComentario = buffer.readUInt16LE(p + 32);
    const local = buffer.readUInt32LE(p + 42);
    const nombre = buffer.toString("utf8", p + 46, p + 46 + largoNombre);
    const largoLocal = buffer.readUInt16LE(local + 26);
    const extraLocal = buffer.readUInt16LE(local + 28);
    const desde = local + 30 + largoLocal + extraLocal;
    salida.push({
      nombre,
      metodo,
      crc,
      comprimido,
      crudo,
      datos: buffer.subarray(desde, desde + comprimido),
    });
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return salida;
}

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle" });

/* ------------------------------ contenido ------------------------------- */
await page.evaluate(async () => {
  const st = window.__nookStore.getState();
  const hacer = (titulo, texto) => {
    const id = window.__nookStore.getState().createPage(null, { title: titulo });
    const s2 = window.__nookStore.getState();
    const b0 = s2.pages[id].blocks[0];
    s2.patchBlock(id, b0.id, { type: "paragraph", html: texto });
    return id;
  };
  hacer("Reunión de los martes", "Se habló del <strong>presupuesto</strong> y de las fechas.");
  hacer("Notas sueltas", "Una idea para el <em>cierre</em> del trimestre.");
  // dos páginas con el mismo título: en el ZIP no se pueden pisar
  hacer("Plan", "Primer plan.");
  hacer("Plan", "Segundo plan, distinto.");
  const basura = hacer("Borrador viejo", "Esto va a la papelera.");
  window.__nookStore.getState().trashPage(basura);
  // un adjunto real, guardado en el almacén de blobs de la app
  await window.__nookStore.getState().addFile(new File(["hola adjunto"], "nota.txt", { type: "text/plain" }));
  st.selectPage(Object.keys(window.__nookStore.getState().pages)[0]);
});
await page.waitForTimeout(700);

/* ------------------------------- interfaz ------------------------------- */
grupo("1) el botón y la descarga");
await page.getByRole("button", { name: "Configuración" }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Datos", exact: true }).click();
await page.waitForTimeout(400);
const hayBoton = await page.locator("[data-exportar-zip]").count();
check("Configuración · Datos tiene el botón del ZIP", hayBoton === 1, String(hayBoton));

const dir = mkdtempSync(join(tmpdir(), "nook-zip-"));
const [descarga] = await Promise.all([
  page.waitForEvent("download", { timeout: 30000 }),
  page.locator("[data-exportar-zip]").click(),
]);
const ruta = join(dir, descarga.suggestedFilename());
await descarga.saveAs(ruta);
await page.waitForTimeout(400);
check("el nombre lleva la fecha", /^nook-workspace-\d{4}-\d{2}-\d{2}\.zip$/.test(descarga.suggestedFilename()), descarga.suggestedFilename());
check("el archivo se descargó", existsSync(ruta));

const buffer = readFileSync(ruta);
check("tiene bytes", buffer.length > 200, String(buffer.length));

/* --------------------------- abrir el archivo --------------------------- */
grupo("2) el ZIP como archivo");
let validoUnzip = false;
try {
  execFileSync("unzip", ["-t", ruta], { stdio: "pipe" });
  validoUnzip = true;
} catch {
  validoUnzip = false;
}
check("`unzip -t` lo da por bueno", validoUnzip);

const vivas = await page.evaluate(
  () => Object.values(window.__nookStore.getState().pages).filter((p) => !p.trashed).length,
);
const entradas = leerZip(buffer);
const nombres = entradas.map((e) => e.nombre);
check("todas las entradas van guardadas (sin comprimir)", entradas.every((e) => e.metodo === 0));
check("hay índice", nombres.includes("indice.md"));
check("hay respaldo JSON", nombres.includes("nook-workspace.json"));
const paginas = nombres.filter((n) => n.startsWith("paginas/"));
check(
  "una entrada por página viva (las del seed incluidas)",
  paginas.length === vivas,
  `${paginas.length} archivos y ${vivas} páginas`,
);
check("la papelera no viaja", !nombres.some((n) => /Borrador/.test(n)), nombres.join(" · "));
check("los títulos repetidos no se pisan", new Set(paginas).size === paginas.length, paginas.join(" · "));

/* ------------------------------ contenido ------------------------------- */
grupo("3) el contenido de cada archivo");
const texto = (nombre) => entradas.find((e) => e.nombre === nombre)?.datos.toString("utf8") ?? "";
const reunion = paginas.find((n) => /Reunión de los martes/.test(n));
check("la ruta lleva número y título", !!reunion, paginas.join(" · "));
const md = texto(reunion ?? "");
check("el markdown tiene el título", md.startsWith("# Reunión de los martes"), md.slice(0, 40));
check("y el texto del bloque", md.includes("presupuesto"), md.slice(0, 120));
check("sin etiquetas HTML sueltas", !/<strong>/.test(md), md.slice(0, 120));

const json = JSON.parse(texto("nook-workspace.json"));
check("el respaldo es un respaldo de verdad", json.version === 3 && !!json.pages, String(json.version));
check("con las páginas adentro", Object.keys(json.pages).length >= 5, String(Object.keys(json.pages).length));

const indice = texto("indice.md");
check("el índice nombra a las páginas", indice.includes("Reunión de los martes") && indice.includes("Notas sueltas"));
check("y enlaza a su archivo", indice.includes(`(${reunion})`), indice.slice(0, 200));
check("dice dónde está el respaldo", indice.includes("nook-workspace.json"));

grupo("4) los adjuntos");
const adjunto = nombres.find((n) => n.startsWith("adjuntos/"));
check("el adjunto viaja como archivo", !!adjunto && adjunto.endsWith("nota.txt"), nombres.join(" · "));
check("con sus bytes intactos", texto(adjunto ?? "") === "hola adjunto", JSON.stringify(texto(adjunto ?? "")));

/* -------------------------------- aviso --------------------------------- */
grupo("5) el aviso en pantalla");
const aviso = await page.locator("body").innerText();
check(
  "avisa cuántas páginas llevó",
  new RegExp(`ZIP con ${vivas} página\\(s\\)`).test(aviso),
  aviso.slice(0, 120).replace(/\n/g, " "),
);
check("y avisa el adjunto", /1 adjunto\(s\)/.test(aviso));

/* ------------------------------ base a CSV ------------------------------- */
grupo("6) una base a CSV");
// el modal de Configuración sigue abierto: tapa la base y los clics no llegan
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
const base = await page.evaluate(() => {
  const pages = Object.values(window.__nookStore.getState().pages);
  const conBase = pages.find((p) => p.database && !p.trashed);
  if (!conBase) return null;
  window.__nookStore.getState().selectPage(conBase.id);
  return {
    id: conBase.id,
    vista: conBase.database.vistas?.[0]?.id ?? null,
    propiedades: conBase.database.properties.filter((p) => !["boton", "formula", "rollup"].includes(p.type)).length,
    filas: conBase.database.rows.length,
    primera: conBase.database.properties[0]?.name ?? "",
  };
});
check("hay una base para probar", !!base, JSON.stringify(base));
if (base) {
  await page.waitForTimeout(700);
  await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    (async () => {
      const tab = page.locator("[data-vista-tab]").first();
      await tab.click();
      await page.waitForTimeout(200);
      await page.locator("[data-vista-menu]").first().click();
      await page.waitForTimeout(200);
      await page.locator("[data-base-csv]").click();
    })(),
  ]).then(async ([d]) => {
    const destino = join(dir, d.suggestedFilename());
    await d.saveAs(destino);
    check("el CSV se llama como la página", /\.csv$/.test(d.suggestedFilename()), d.suggestedFilename());
    const csv = readFileSync(destino, "utf8").replace(/\r\n$/, "");
    const lineas = csv.split("\r\n");
    check("una línea de encabezado más una por fila", lineas.length === base.filas + 1, `${lineas.length} líneas y ${base.filas} filas`);
    check("el encabezado lleva las propiedades", lineas[0].split(";").length === base.propiedades, lineas[0].slice(0, 80));
    check("el encabezado empieza por el nombre", lineas[0].startsWith(base.primera), lineas[0].slice(0, 40));
    check("separa con punto y coma", lineas[0].includes(";"), lineas[0].slice(0, 80));
    check("no deja columnas de botón ni fórmula", !/Acción|Botón/.test(lineas[0]), lineas[0].slice(0, 120));
  }).catch((e) => {
    check("el CSV se descarga", false, String(e).slice(0, 120));
  });
}

check("sin errores de consola en toda la suite", errores.length === 0, errores[0] ?? "");

await b.close();
console.log(`\n${fallas.length ? "❌" : "✅"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) {
  console.log("fallaron: " + fallas.join(" · "));
  process.exit(1);
}
