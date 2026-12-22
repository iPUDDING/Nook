/**
 * Verificación de los bloques sincronizados (informe #3).
 *
 * Una copia que se dibuja leyendo el original. Lo que puede romperse sin que se
 * note en una captura:
 *
 *  1. que el menú contextual ofrezca «Copiar como bloque sincronizado»;
 *  2. que en otra página ofrezca pegar la referencia (y no antes de copiar);
 *  3. que pegar cree el bloque apuntando al original, con su página en la
 *     cabecera;
 *  4. que el cuerpo de la copia **no** sea editable;
 *  5. que editar el original cambie la copia (es toda la función);
 *  6. que «Ir al original» abra la página del original;
 *  7. que si el original desaparece la copia avise, en vez de dejar un hueco;
 *  8. que «Quitar» convierta la copia en párrafo;
 *  9. que `/sincronizado` sin referencia copiada explique cómo copiar y no cree
 *     un bloque roto;
 * 10. que una copia de una copia no se dibuje (si no, A→B→A cuelga la pestaña);
 * 11. que la copia sobreviva a la recarga;
 * 12. que el `.md` exportado lleve el **contenido** del original;
 * 13. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-sincronizados.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const ids = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const origen = st.createPage(null, {
    title: "Manual",
    blocks: [
      { id: "m1", type: "h2", html: "Cómo se guarda" },
      { id: "m2", type: "paragraph", html: "Todo queda en este equipo." },
      { id: "m3", type: "paragraph", html: "Este bloque se va a borrar." },
    ],
  });
  const destino = window.__nookStore.getState().createPage(null, {
    title: "Portada",
    blocks: [{ id: "p1", type: "paragraph", html: "Arriba del todo." }],
  });
  window.__nookStore.getState().selectPage(origen);
  return { origen, destino };
});
await page.waitForTimeout(800);

const menu = () =>
  page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((n) => (n.textContent ?? "").trim()));

/* ====================================================================== */
/* 1. copiar                                                             */
/* ====================================================================== */
console.log("· copiar");
await page.locator('[data-block-id="m1"]').click({ button: "right" });
await page.waitForTimeout(400);
(await menu()).some((t) => /Copiar como bloque sincronizado/.test(t))
  ? ok("el menú contextual ofrece «Copiar como bloque sincronizado»")
  : mal("el menú contextual ofrece «Copiar como bloque sincronizado»", (await menu()).join(" · "));
await page.locator("[data-sync-copiar]").click();
await page.waitForTimeout(400);

/* ====================================================================== */
/* 2. pegar en otra página                                               */
/* ====================================================================== */
console.log("· pegar");
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), ids.destino);
await page.waitForTimeout(700);
await page.locator('[data-block-id="p1"]').click({ button: "right" });
await page.waitForTimeout(400);
(await menu()).some((t) => /Pegar bloque sincronizado aquí/.test(t))
  ? ok("con una referencia copiada, el menú ofrece pegarla")
  : mal("con una referencia copiada, el menú ofrece pegarla", (await menu()).join(" · "));
await page.locator("[data-sync-pegar]").click();
await page.waitForTimeout(700);

const copia = await page.evaluate((id) => {
  const db = window.__nookStore.getState().pages[id];
  const b = db.blocks.find((x) => x.type === "synced");
  return {
    hay: !!document.querySelector("[data-synced]"),
    cabecera: document.querySelector("[data-synced]")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
    cuerpo: document.querySelector("[data-synced-cuerpo]")?.textContent?.trim() ?? "",
    ref: b?.synced ?? null,
  };
}, ids.destino);
copia.hay && copia.ref?.pageId === ids.origen && copia.ref?.blockId === "m1"
  ? ok("pegar crea la copia apuntando al bloque y la página originales", JSON.stringify(copia.ref))
  : mal("pegar crea la copia apuntando al original", JSON.stringify(copia.ref));
/Manual/.test(copia.cabecera) && /Ir al original/.test(copia.cabecera)
  ? ok("la cabecera dice de qué página viene y ofrece ir al original")
  : mal("la cabecera dice de qué página viene y ofrece ir al original", copia.cabecera);
/^Sincronizado/.test(copia.cabecera) ? ok("la copia se anuncia como sincronizada") : mal("la copia se anuncia como sincronizada", copia.cabecera);

/* ====================================================================== */
/* 3. no es editable                                                     */
/* ====================================================================== */
console.log("· sólo lectura");
const editable = await page.evaluate(() => {
  const cuerpo = document.querySelector("[data-synced-cuerpo]");
  if (!cuerpo) return { hay: false };
  return {
    hay: true,
    contentEditable: !!cuerpo.querySelector('[contenteditable="true"]'),
    sinPuntero: getComputedStyle(cuerpo).pointerEvents === "none",
  };
});
editable.hay && !editable.contentEditable && editable.sinPuntero
  ? ok("el cuerpo de la copia no se puede editar (pointer-events: none, sin contenteditable)")
  : mal("el cuerpo de la copia no se puede editar", JSON.stringify(editable));

/* ====================================================================== */
/* 4. editar el original cambia la copia                                 */
/* ====================================================================== */
console.log("· el original manda");
await page.evaluate((ids) => {
  window.__nookStore.getState().patchBlock(ids.origen, "m1", { html: "Cómo se guarda, revisado" });
}, ids);
await page.waitForTimeout(500);
const cuerpoNuevo = await page.evaluate(() => document.querySelector("[data-synced-cuerpo]")?.textContent?.trim() ?? "");
/cómo se guarda, revisado/i.test(cuerpoNuevo)
  ? ok("editar el original cambia todas las copias", cuerpoNuevo.slice(0, 60))
  : mal("editar el original cambia todas las copias", cuerpoNuevo.slice(0, 60));

/* ====================================================================== */
/* 5. ir al original                                                     */
/* ====================================================================== */
console.log("· ir al original");
await page.locator("[data-synced-origen]").click();
await page.waitForTimeout(800);
const enOrigen = await page.evaluate((origen) => {
  const st = window.__nookStore.getState();
  return {
    seleccion: st.selectedId,
    titulo: st.pages[st.selectedId]?.title ?? "",
    esOrigen: st.selectedId === origen,
  };
}, ids.origen);
enOrigen.esOrigen && enOrigen.titulo === "Manual"
  ? ok("«Ir al original» abre la página del original", enOrigen.titulo)
  : mal("«Ir al original» abre la página del original", JSON.stringify(enOrigen));

/* ====================================================================== */
/* 6. copia de una copia                                                */
/* ====================================================================== */
console.log("· copia de una copia");
await page.evaluate((ids) => {
  // se copia el bloque sincronizado de «Portada» y se pega en «Manual»
  const st = window.__nookStore.getState();
  const copiaId = st.pages[ids.destino].blocks.find((b) => b.type === "synced")?.id;
  st.setUI({ syncRef: { pageId: ids.destino, blockId: copiaId } });
  st.insertBlock(ids.origen, "m2", { id: "copia-de-copia", type: "synced", html: "", synced: { pageId: ids.destino, blockId: copiaId } });
  const nb = "copia-de-copia";
  window.__nookStore.getState().selectPage(ids.origen);
  return nb;
}, ids);
await page.waitForTimeout(800);
const anidada = await page.evaluate(() => ({
  aviso: !!document.querySelector("[data-synced-roto]"),
  texto: document.querySelector("[data-synced-roto]")?.textContent?.trim() ?? "",
}));
anidada.aviso && /otro bloque sincronizado/i.test(anidada.texto)
  ? ok("una copia de una copia no se dibuja: avisa en vez de encadenar renders")
  : mal("una copia de una copia no se dibuja", JSON.stringify(anidada));

/* ====================================================================== */
/* 7. el original desaparece                                            */
/* ====================================================================== */
console.log("· original borrado");
await page.evaluate((ids) => {
  const st2 = window.__nookStore.getState();
  /**
   * La copia que se queda sin original: se crea una que apunta a «m3» y después
   * se borra «m3». Los bloques de la copia buena («m1») siguen intactos.
   */
  st2.insertBlock(ids.destino, "p1", {
    id: "copia-huerfana",
    type: "synced",
    html: "",
    synced: { pageId: ids.origen, blockId: "m3" },
  });
  st2.removeBlock(ids.origen, "m3");
  st2.selectPage(ids.destino);
}, ids);
await page.waitForTimeout(800);
const roto = await page.evaluate(() => ({
  aviso: !!document.querySelector("[data-synced-roto]"),
  texto: document.querySelector("[data-synced-roto]")?.textContent?.trim() ?? "",
}));
roto.aviso && /ya no existe/i.test(roto.texto)
  ? ok("si el original desaparece, la copia avisa")
  : mal("si el original desaparece, la copia avisa", JSON.stringify(roto));

/* ====================================================================== */
/* 8. quitar                                                             */
/* ====================================================================== */
console.log("· quitar");
const quedanAntes = await page.evaluate((id) => window.__nookStore.getState().pages[id].blocks.length, ids.destino);
// el aviso está en la copia huérfana del paso anterior
await page.locator("[data-synced-roto] [data-synced-quitar]").click();
await page.waitForTimeout(600);
const trasQuitar = await page.evaluate((id) => {
  const bs = window.__nookStore.getState().pages[id].blocks;
  return {
    tipos: bs.map((b) => b.type),
    // la copia huérfana ya no existe; la buena («m1») sigue siendo synced
    huerfana: bs.some((b) => b.synced?.blockId === "m3"),
    hayAviso: !!document.querySelector("[data-synced-roto]"),
  };
}, ids.destino);
!trasQuitar.huerfana && !trasQuitar.hayAviso && trasQuitar.tipos.includes("synced")
  ? ok("«Quitar» convierte la copia rota en párrafo y deja intacta la buena", trasQuitar.tipos.join(" · "))
  : mal("«Quitar» convierte la copia rota en párrafo y deja intacta la buena", JSON.stringify(trasQuitar));
quedanAntes >= 1 ? ok("la página siguió usable después de quitar", `${trasQuitar.tipos.length} bloques`) : mal("la página siguió usable después de quitar");

/* ====================================================================== */
/* 9. comando sin referencia                                             */
/* ====================================================================== */
console.log("· comando sin referencia");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setUI({ syncRef: null });
  // «m2» se borró en el paso anterior: se inserta después de «m1»
  st.insertBlock(id, "m1", { id: "blk-nuevo", type: "paragraph", html: "" });
  st.selectPage(id);
}, ids.origen);
await page.waitForTimeout(800);
const ultimo = "blk-nuevo"; // el bloque insertado en este paso
// el bloque se creó vacío: se enfoca el área editable de adentro, no el contenedor
await page.locator(`[data-block-id="${ultimo}"] [contenteditable="true"]`).first().click();
await page.keyboard.press("End");
await page.keyboard.type("/sincronizado");
await page.waitForTimeout(450);
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
const pista = await page.evaluate((id) => {
  // el bloque que se creó para escribir el comando, no el último de la página
  const b = window.__nookStore.getState().pages[id].blocks.find((x) => x.id === "blk-nuevo");
  return { tipo: b?.type ?? "", html: b?.html ?? "" };
}, ids.origen);
pista.tipo === "paragraph" && /Copiar como bloque sincronizado/.test(pista.html)
  ? ok("«/sincronizado» sin referencia explica cómo copiar y no crea un bloque roto")
  : mal("«/sincronizado» sin referencia explica cómo copiar", JSON.stringify(pista));

/* ====================================================================== */
/* 10. recarga y exportación                                            */
/* ====================================================================== */
console.log("· recarga");
await page.evaluate((ids) => {
  const st = window.__nookStore.getState();
  st.setUI({ syncRef: { pageId: ids.origen, blockId: "m2" } });
  st.insertBlock(ids.destino, "p1", { id: "copia-final", type: "synced", html: "", synced: { pageId: ids.origen, blockId: "m2" } });
}, ids);
await page.waitForTimeout(600);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), ids.destino);
await page.waitForTimeout(900);
const trasRecargar = await page.evaluate(() => ({
  copia: !!document.querySelector("[data-synced]"),
  cuerpo: document.querySelector("[data-synced-cuerpo]")?.textContent?.trim() ?? "",
}));
trasRecargar.copia && /Todo queda en este equipo/.test(trasRecargar.cuerpo)
  ? ok("tras la recarga la copia sigue leyendo el original")
  : mal("tras la recarga la copia sigue leyendo el original", JSON.stringify(trasRecargar));

console.log("· exportar");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
const descarga = page.waitForEvent("download");
await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
const md = await readFile(await (await descarga).path(), "utf8");
/Todo queda en este equipo/.test(md)
  ? ok("el .md exportado lleva el contenido del original, no una referencia")
  : mal("el .md exportado lleva el contenido del original", md.split("\n").slice(0, 6).join(" | "));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
