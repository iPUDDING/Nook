/**
 * Verificación de la ola 50 — **abrir y leer PDFs dentro de la app**.
 *
 * Se sube un PDF de verdad (tres páginas, generado acá mismo byte por byte), por el
 * botón de importar, por el comando `/pdf` del editor y arrastrándolo sobre la barra
 * lateral. Después se comprueba lo que importa: que el archivo llegue **entero** a
 * IndexedDB, que el visor lo dibuje, que los botones de página cambien de página, y
 * que se pueda abrir aparte y descargar.
 *
 * Lo que **no** se prueba acá —y está declarado en la interfaz— es convertir el texto
 * del PDF en bloques: eso no existe.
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

/**
 * Un PDF mínimo válido de `paginas` páginas.
 *
 * Se arma a mano —sin librerías— porque lo que se quiere probar es el camino real:
 * un archivo con la cabecera `%PDF-1.4`, un árbol de páginas y una tabla de
 * referencias que el visor acepte. Cada página dibuja su número, así que si el visor
 * muestra la página equivocada se ve.
 */
function pdfDe(paginas) {
  const objetos = [];
  const idsPaginas = [];
  // 1 = catálogo, 2 = árbol de páginas, 3 = fuente, después una página y su contenido por hoja
  let siguiente = 4;
  for (let i = 1; i <= paginas; i++) {
    idsPaginas.push(siguiente);
    siguiente += 2;
  }
  objetos[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objetos[2] = `<< /Type /Pages /Kids [${idsPaginas.map((n) => `${n} 0 R`).join(" ")}] /Count ${paginas} >>`;
  objetos[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (let i = 0; i < paginas; i++) {
    const idPagina = idsPaginas[i];
    const idContenido = idPagina + 1;
    const texto = `BT /F1 36 Tf 72 700 Td (Pagina ${i + 1}) Tj ET`;
    objetos[idPagina] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idContenido} 0 R >>`;
    objetos[idContenido] = `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`;
  }

  let salida = "%PDF-1.4\n";
  const offsets = [];
  for (let i = 1; i < objetos.length; i++) {
    if (!objetos[i]) continue;
    offsets[i] = salida.length;
    salida += `${i} 0 obj\n${objetos[i]}\nendobj\n`;
  }
  const inicioXref = salida.length;
  salida += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objetos.length; i++) {
    salida += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  salida += `trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(salida, "latin1");
}

const PDF = pdfDe(3);
const NOMBRE = "manual-de-uso.pdf";

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
const errores = [];
const avisos = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));
page.on("dialog", (d) => {
  avisos.push(d.message());
  void d.dismiss();
});
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

/* ====================================================================== */
grupo("1) importar un PDF con el botón crea su página con visor");

await page.setInputFiles("[data-importar-archivos]", {
  name: NOMBRE,
  mimeType: "application/pdf",
  buffer: PDF,
});
await page.waitForTimeout(1500);

const importado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pag = Object.values(st.pages).find((p) => p.title === "manual-de-uso");
  if (!pag) return null;
  const bloque = pag.blocks.find((b) => b.type === "media");
  const ficha = bloque?.media ? st.files.find((f) => f.id === bloque.media.fileId) : null;
  return {
    titulo: pag.title,
    icono: pag.icon,
    bloques: pag.blocks.length,
    kind: bloque?.media?.kind ?? null,
    fileId: bloque?.media?.fileId ?? null,
    nombre: ficha?.name ?? null,
    mime: ficha?.mime ?? null,
    bytes: ficha?.size ?? 0,
    seleccionada: st.selectedId === pag.id,
  };
});
check("el PDF crea su propia página con el nombre del archivo", importado?.titulo === "manual-de-uso", JSON.stringify(importado));
check("con un bloque de tipo PDF, no una tarjeta de descarga", importado?.kind === "pdf", String(importado?.kind));
check("la ficha del archivo guarda nombre y tipo", importado?.nombre === NOMBRE && importado?.mime === "application/pdf", JSON.stringify(importado));
check("y el tamaño es el del archivo subido", importado?.bytes === PDF.length, `${importado?.bytes} vs ${PDF.length}`);
check("la página queda abierta", importado?.seleccionada === true);

const visor = await page.evaluate(() => {
  const marco = document.querySelector("[data-pdf-visor]");
  return {
    hay: !!marco,
    src: marco?.getAttribute("src") ?? "",
    alto: marco?.getBoundingClientRect().height ?? 0,
    pagina: document.querySelector("[data-pdf-pagina]")?.textContent?.trim() ?? "",
    abrir: document.querySelector("[data-pdf-abrir]")?.getAttribute("href") ?? "",
    descargar: document.querySelector("[data-pdf-descargar]")?.getAttribute("download") ?? "",
  };
});
check("el visor está dibujado en la página", visor.hay);
check("apunta al archivo guardado, no a una ruta de internet", visor.src.startsWith("blob:"), visor.src.slice(0, 40));
check("abre en la página 1", visor.src.endsWith("#page=1&view=FitH") && visor.pagina === "1", `${visor.src.slice(-24)} · ${visor.pagina}`);
check("el marco tiene alto de verdad (no un recuadro de 0 px)", visor.alto > 150, `${Math.round(visor.alto)} px`);
check("el nombre del archivo aparece en la barra del visor", (await page.locator("[data-pdf-bloque]").innerText()).includes(NOMBRE));

/**
 * El Chromium de las pruebas no trae el visor de PDF (es un plugin): el `iframe`
 * queda en blanco y no dispara ningún error. La app lo detecta con
 * `navigator.pdfViewerEnabled` y lo dice; esto comprueba que el aviso sea coherente
 * con lo que el navegador declara, en vez de dar por hecho un dibujo que acá no pasa.
 */
const visorDisponible = await page.evaluate(() => navigator.pdfViewerEnabled !== false);
const avisoSinVisor = await page.locator("[data-pdf-sin-visor]").count();
check(
  visorDisponible ? "con visor en el navegador no aparece ningún aviso de fallback" : "sin visor, la app lo avisa en el bloque",
  visorDisponible ? avisoSinVisor === 0 : avisoSinVisor === 1,
  `pdfViewerEnabled=${visorDisponible} · aviso=${avisoSinVisor}`,
);

/* ====================================================================== */
grupo("2) el archivo llega entero al almacenamiento");

const integridad = await page.evaluate(async () => {
  // la dirección del blob sale del visor (el botón de «abrir en grande» es un botón,
  // no un enlace: un `blob:` en `target="_blank"` lo bloquea el navegador)
  const url = (document.querySelector("[data-pdf-visor]")?.getAttribute("src") ?? "").split("#")[0];
  if (!url) return null;
  const r = await fetch(url);
  const buf = new Uint8Array(await r.arrayBuffer());
  const cabecera = String.fromCharCode(...buf.slice(0, 8));
  const texto = new TextDecoder("latin1").decode(buf);
  return {
    bytes: buf.length,
    cabecera,
    paginas: /\/Count (\d+)/.exec(texto)?.[1] ?? "",
    tieneEof: texto.includes("%%EOF"),
  };
});
check("los bytes del blob son los del PDF subido", integridad?.bytes === PDF.length, `${integridad?.bytes} vs ${PDF.length}`);
check("empieza con la cabecera %PDF", (integridad?.cabecera ?? "").startsWith("%PDF-"), integridad?.cabecera);
check("y declara sus tres páginas", integridad?.paginas === "3", integridad?.paginas);
check("termina con %%EOF (no se cortó al guardar)", integridad?.tieneEof === true);

/* ====================================================================== */
grupo("3) los botones de página mueven el visor");

check("«anterior» arranca apagado en la página 1", await page.locator("[data-pdf-anterior]").isDisabled());
await page.click("[data-pdf-siguiente]");
await page.waitForTimeout(300);
const dos = await page.evaluate(() => ({
  src: document.querySelector("[data-pdf-visor]")?.getAttribute("src") ?? "",
  n: document.querySelector("[data-pdf-pagina]")?.textContent?.trim() ?? "",
}));
check("siguiente lleva a la página 2", dos.n === "2" && dos.src.endsWith("#page=2&view=FitH"), JSON.stringify(dos));
await page.click("[data-pdf-siguiente]");
await page.waitForTimeout(300);
check("y otra vez a la 3", (await page.locator("[data-pdf-pagina]").innerText()).trim() === "3");
await page.click("[data-pdf-anterior]");
await page.waitForTimeout(300);
check("«anterior» vuelve a la 2", (await page.locator("[data-pdf-pagina]").innerText()).trim() === "2");
check("y «anterior» ya está habilitado", !(await page.locator("[data-pdf-anterior]").isDisabled()));

const altoAntes = await page.evaluate(() => document.querySelector("[data-pdf-visor]").getBoundingClientRect().height);
await page.click("[data-pdf-alto]");
await page.waitForTimeout(400);
const altoDespues = await page.evaluate(() => document.querySelector("[data-pdf-visor]").getBoundingClientRect().height);
check("el botón de alto agranda el visor", altoDespues > altoAntes, `${Math.round(altoAntes)} → ${Math.round(altoDespues)}`);

/* ====================================================================== */
grupo("4) se puede abrir aparte y descargar");

await page.click("[data-pdf-abrir]");
await page.waitForTimeout(900);
const grande = await page.evaluate(() => {
  const marco = document.querySelector("[data-vista-pdf]");
  return { hay: !!marco, src: marco?.getAttribute("src") ?? "", alto: marco?.getBoundingClientRect().height ?? 0 };
});
/**
 * No se prueba «pestaña nueva» a propósito: un `blob:` con `target="_blank"` lo
 * bloquea Chromium y Electron cancela la navegación. El botón abre el visor grande
 * adentro, que es lo que de verdad funciona.
 */
check("«abrir en grande» abre el visor del modal", grande.hay && grande.src.startsWith("blob:"), JSON.stringify(grande));
check("y el visor grande es más alto que el del bloque", grande.alto > 300, `${Math.round(grande.alto)} px`);
await page.keyboard.press("Escape");
await page.waitForTimeout(500);

const [descarga] = await Promise.all([
  page.waitForEvent("download", { timeout: 8000 }).catch(() => null),
  page.click("[data-pdf-descargar]"),
]);
check("«descargar» baja el archivo con su nombre", descarga?.suggestedFilename() === NOMBRE, descarga?.suggestedFilename() ?? "sin descarga");

/* ====================================================================== */
grupo("5) el comando /pdf inserta un PDF en una página cualquiera");

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.selectPage(Object.values(st.pages).find((p) => p.title === "Inicio").id);
});
await page.waitForTimeout(500);
await page.locator("[data-block-id] [contenteditable]").nth(1).click();
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/pdf", { delay: 40 });
await page.waitForTimeout(600);
const menu = await page.evaluate(() => document.body.innerText.includes("PDF"));
check("el menú de comandos ofrece «PDF»", menu);
const [selector] = await Promise.all([
  page.waitForEvent("filechooser", { timeout: 6000 }).catch(() => null),
  page.getByText("PDF", { exact: true }).first().click(),
]);
if (selector) {
  await selector.setFiles({ name: "anexo.pdf", mimeType: "application/pdf", buffer: pdfDe(1) });
} else {
  // sin filechooser nativo (headless), se usa el input del editor
  await page.setInputFiles("[data-media-input]", { name: "anexo.pdf", mimeType: "application/pdf", buffer: pdfDe(1) });
}
await page.waitForTimeout(1500);
const enPagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pag = st.pages[Object.values(st.pages).find((p) => p.title === "Inicio").id];
  const bloque = pag.blocks.find((b) => b.type === "media" && b.media?.kind === "pdf");
  return { hay: !!bloque, nombre: bloque ? st.files.find((f) => f.id === bloque.media.fileId)?.name : null };
});
check("el bloque PDF queda dentro de la página", enPagina.hay && enPagina.nombre === "anexo.pdf", JSON.stringify(enPagina));

/* ====================================================================== */
grupo("6) arrastrar un PDF sobre la barra lateral también lo abre");

const antesArrastre = await page.evaluate(() => Object.values(window.__nookStore.getState().pages).filter((p) => p.title === "arrastrado").length);
await page.evaluate(async (b64) => {
  // un arrastre real desde el sistema no se puede simular del todo: se arma un
  // DataTransfer con un File y se dispara el mismo evento `drop` que escucha la barra
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const archivo = new File([bytes], "arrastrado.pdf", { type: "application/pdf" });
  const dt = new DataTransfer();
  dt.items.add(archivo);
  const barra = document.querySelector("[data-page-row]")?.closest("aside, div");
  const destino = document.querySelector("aside") ?? barra ?? document.body;
  destino.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
  destino.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
}, PDF.toString("base64"));
await page.waitForTimeout(1800);
const trasArrastre = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pag = Object.values(st.pages).find((p) => p.title === "arrastrado");
  return { cuantas: Object.values(st.pages).filter((p) => p.title === "arrastrado").length, kind: pag?.blocks.find((b) => b.type === "media")?.media?.kind ?? null };
});
check("soltar un PDF en la barra lateral crea su página", trasArrastre.cuantas === antesArrastre + 1, JSON.stringify(trasArrastre));
check("y también como bloque PDF", trasArrastre.kind === "pdf", String(trasArrastre.kind));

/* ====================================================================== */
grupo("7) el PDF sigue ahí después de recargar, y la app no lo confunde con texto");

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.selectPage(Object.values(st.pages).find((p) => p.title === "manual-de-uso").id);
});
await page.waitForTimeout(1000);
const trasRecarga = await page.evaluate(() => {
  const marco = document.querySelector("[data-pdf-visor]");
  return { hay: !!marco, src: marco?.getAttribute("src") ?? "" };
});
check("después de recargar el visor sigue dibujado", trasRecarga.hay && trasRecarga.src.startsWith("blob:"), JSON.stringify(trasRecarga));

const declarado = await page.evaluate(() => document.body.innerText);
check("la interfaz dice que el texto del PDF no entra en la búsqueda", /no lee el texto del PDF/i.test(declarado), "no aparece el aviso");

const busqueda = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  // el título de la página sí es buscable; el contenido del PDF no promete estarlo
  const r = Object.values(st.pages).filter((p) => /manual-de-uso/i.test(p.title));
  return r.length;
});
check("la página del PDF se encuentra por su nombre", busqueda === 1, String(busqueda));

check("ningún cartel de error interrumpió nada", avisos.length === 0, JSON.stringify(avisos));
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
