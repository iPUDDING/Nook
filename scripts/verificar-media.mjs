/**
 * Verificación de los bloques multimedia dentro de la página (informe #1).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que los cuatro comandos (`/imagen`, `/video`, `/audio`, `/archivo`) estén;
 *  2. que elegir un archivo cree un bloque `media` con su `fileId` y lo dibuje;
 *  3. que el archivo quede también en *Archivos* (una sola copia de los bytes);
 *  4. que el subtítulo se guarde y sobreviva a la recarga;
 *  5. que el control de ancho cambie el ancho y se guarde;
 *  6. que el Markdown exportado diga el nombre del archivo y el pie;
 *  7. que quitar el bloque **no** borre el archivo de *Archivos*;
 *  8. que un bloque con un `fileId` inventado se recupere como párrafo al cargar
 *     (no debe quedar un recuadro roto para siempre);
 *  9. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-media.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

/** PNG de 8×8 rojo, en base64: no dependemos de ningún archivo del disco. */
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGO4Y2ODFTEMLQkAXrdVAdmuFfUAAAAASUVORK5CYII=";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

/** Página de trabajo: un párrafo vacío. */
const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Multimedia",
    blocks: [{ id: "b1", type: "paragraph", html: "", indent: 0 }],
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(500);

const estado = () =>
  page.evaluate((id) => {
    const st = window.__nookStore.getState();
    const p = st.pages[id];
    return {
      bloques: p.blocks,
      archivos: st.files.map((f) => ({ id: f.id, name: f.name, folderId: f.folderId })),
    };
  }, pagina);

/* ====================================================================== */
/* 1. los comandos están                                                 */
/* ====================================================================== */
console.log("· comandos");
await page.locator('[data-block-id="b1"] [contenteditable]').click();
await page.keyboard.type("/", { delay: 20 });
await page.waitForSelector("[data-slash-menu]", { timeout: 5000 });
const comandos = await page.evaluate(() =>
  [...document.querySelectorAll("[data-cmd]")].map((el) => el.getAttribute("data-cmd")),
);
["imagen", "video", "audio", "archivo", "enlace"].every((c) => comandos.includes(c))
  ? ok("los comandos multimedia están en el menú “/”", comandos.join(" "))
  : mal("los comandos multimedia están en el menú “/”", comandos.join(" "));

/* ====================================================================== */
/* 2-3. elegir un archivo crea el bloque y lo registra en Archivos        */
/* ====================================================================== */
console.log("· insertar imagen");
const archivosPrevios = (await estado()).archivos.length;

const [selector] = await Promise.all([
  page.waitForEvent("filechooser"),
  page.locator('[data-cmd="imagen"]').click(),
]);
await selector.setFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
await page.waitForTimeout(900);

const trasInsertar = await estado();
const bloqueMedia = trasInsertar.bloques.find((b) => b.type === "media");
bloqueMedia && bloqueMedia.media?.kind === "image" && /^file_/.test(bloqueMedia.media.fileId)
  ? ok("elegir un archivo crea el bloque multimedia", `${bloqueMedia.media.kind} · ${bloqueMedia.media.fileId}`)
  : mal("elegir un archivo crea el bloque multimedia", JSON.stringify(trasInsertar.bloques.map((b) => b.type)));

trasInsertar.archivos.length === archivosPrevios + 1
  ? ok("el archivo queda registrado una sola vez en Archivos", `${trasInsertar.archivos.length} archivos`)
  : mal("el archivo queda registrado una sola vez en Archivos", `${archivosPrevios} → ${trasInsertar.archivos.length}`);

const dibujado = await page.evaluate(() => {
  const img = document.querySelector("[data-media-img]");
  return img ? { src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "" } : null;
});
dibujado?.src.startsWith("blob:") && dibujado.alt === "foto.png"
  ? ok("la imagen se dibuja desde los bytes guardados", dibujado.alt)
  : mal("la imagen se dibuja desde los bytes guardados", JSON.stringify(dibujado));

/* ====================================================================== */
/* 4. subtítulo                                                          */
/* ====================================================================== */
console.log("· subtítulo");
await page.locator("[data-media-caption]").click();
await page.keyboard.type("Foto del equipo en la oficina", { delay: 8 });
// se sale del pie con el título (clic en el propio pie no dispara el `blur`)
await page.locator("[data-tts-title]").click();
await page.waitForTimeout(500);

const conPie = (await estado()).bloques.find((b) => b.type === "media");
conPie?.media?.caption === "Foto del equipo en la oficina"
  ? ok("el subtítulo se guarda con el bloque", conPie.media.caption)
  : mal("el subtítulo se guarda con el bloque", JSON.stringify(conPie?.media));

/* ====================================================================== */
/* 4 bis. texto alternativo                                              */
/* ====================================================================== */
console.log("· alt");
await page.locator("[data-media-bloque]").hover();
await page.locator("[data-media-alt-btn]").click();
await page.waitForTimeout(200);
await page.locator("[data-media-alt]").fill("Oficina vacía al atardecer");
await page.locator("[data-media-alt]").press("Enter");
await page.waitForTimeout(400);
const conAlt = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const b = Object.values(st.pages)
    .flatMap((p) => p.blocks)
    .find((x) => x.type === "media");
  return {
    guardado: b?.media?.alt ?? "",
    dibujado: document.querySelector("[data-media-img]")?.getAttribute("alt") ?? "",
  };
});
conAlt.guardado === "Oficina vacía al atardecer" && conAlt.dibujado === "Oficina vacía al atardecer"
  ? ok("el texto alternativo se guarda y llega al `alt` de la imagen", conAlt.guardado)
  : mal("el texto alternativo se guarda y llega al `alt` de la imagen", JSON.stringify(conAlt));

/* ====================================================================== */
/* 5. ancho                                                              */
/* ====================================================================== */
console.log("· ancho");
await page.locator("[data-media-bloque]").hover();
await page.locator("[data-media-ancho]").click();
await page.waitForTimeout(400);
const anchoTras = await page.evaluate(() => {
  const el = document.querySelector("[data-media-bloque]");
  return el?.getAttribute("data-media-ancho-actual") ?? "";
});
const anchoGuardado = (await estado()).bloques.find((b) => b.type === "media")?.media?.width;
anchoTras === "25" && anchoGuardado === 25
  ? ok("el ancho se puede cambiar y queda guardado", `${anchoTras}%`)
  : mal("el ancho se puede cambiar y queda guardado", `${anchoTras} · ${String(anchoGuardado)}`);

/* ====================================================================== */
/* 6. Markdown exportado                                                 */
/* ====================================================================== */
console.log("· exportar");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(250);
const descarga = page.waitForEvent("download");
await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
const markdown = await readFile(await (await descarga).path(), "utf8");
/!\[Foto del equipo en la oficina\]\(foto\.png\)/.test(markdown)
  ? ok("el Markdown exportado lleva el pie y el nombre del archivo", markdown.split("\n").find((l) => l.includes("foto.png")) ?? "")
  : mal("el Markdown exportado lleva el pie y el nombre del archivo", markdown.slice(0, 200));

/* ====================================================================== */
/* 7. recarga: el bloque y el pie siguen ahí                             */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const trasRecargar = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  const b = st.pages[id]?.blocks.find((x) => x.type === "media");
  return { tipo: b?.type ?? null, pie: b?.media?.caption ?? "", ancho: b?.media?.width ?? null };
}, pagina);
trasRecargar.tipo === "media" && trasRecargar.pie === "Foto del equipo en la oficina" && trasRecargar.ancho === 25
  ? ok("bloque, pie y ancho sobreviven a la recarga", `${trasRecargar.tipo} · ${trasRecargar.ancho}%`)
  : mal("bloque, pie y ancho sobreviven a la recarga", JSON.stringify(trasRecargar));

const imagenTrasRecarga = await page.evaluate(() => !!document.querySelector("[data-media-img]"));
imagenTrasRecarga
  ? ok("la imagen se vuelve a dibujar tras la recarga")
  : mal("la imagen se vuelve a dibujar tras la recarga");

/* ====================================================================== */
/* 8. quitar el bloque no borra el archivo                               */
/* ====================================================================== */
console.log("· quitar bloque");
await page.locator("[data-media-bloque]").hover();
await page.locator("[data-media-quitar]").click();
await page.waitForTimeout(500);
const trasQuitar = await estado();
!trasQuitar.bloques.some((b) => b.type === "media") && trasQuitar.archivos.length === archivosPrevios + 1
  ? ok("quitar el bloque deja el archivo en Archivos", `${trasQuitar.archivos.length} archivos`)
  : mal(
      "quitar el bloque deja el archivo en Archivos",
      `${trasQuitar.bloques.length} bloques · ${trasQuitar.archivos.length} archivos`,
    );

/* ====================================================================== */
/* 9. un bloque roto se recupera como párrafo al cargar                  */
/* ====================================================================== */
console.log("· recuperación");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setBlocks(id, [
    // `fileId` con forma válida pero inexistente, y otro directamente inválido
    { id: "b1", type: "media", html: "", indent: 0, media: { fileId: "file_inexistente", kind: "image" } },
    { id: "b2", type: "media", html: "", indent: 0, media: { fileId: "../etc/passwd", kind: "image" } },
  ]);
}, pagina);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const recuperado = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return st.pages[id].blocks.map((b) => ({ tipo: b.type, archivo: b.media?.fileId ?? null }));
}, pagina);
recuperado[0]?.tipo === "media" && recuperado[1]?.tipo === "paragraph"
  ? ok("un archivo inexistente se conserva y uno inválido vuelve a párrafo", JSON.stringify(recuperado))
  : mal("un archivo inexistente se conserva y uno inválido vuelve a párrafo", JSON.stringify(recuperado));

const avisoRoto = await page.evaluate(() => {
  const el = document.querySelector("[data-media-bloque]");
  return /no está disponible|cargando/i.test(el?.textContent ?? "") ? (el?.textContent ?? "").slice(0, 60) : null;
});
avisoRoto !== null
  ? ok("un archivo que no está en este dispositivo avisa en vez de romperse")
  : mal("un archivo que no está en este dispositivo avisa en vez de romperse");

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
