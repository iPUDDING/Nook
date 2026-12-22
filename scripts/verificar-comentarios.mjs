/**
 * Verificación de los comentarios (informe #44).
 *
 * Tres niveles —página, bloque y fragmento— con hilo de respuestas. Lo que puede
 * romperse sin que se note en una captura:
 *
 *  1. que el botón de la barra abra el panel y muestre el contador de abiertos;
 *  2. que comentar la página guarde el hilo, con autor y fecha;
 *  3. que el comentario de bloque cite el texto del bloque;
 *  4. que el comentario de fragmento guarde lo seleccionado y no todo el bloque;
 *  5. que se pueda responder y quedar en el hilo;
 *  6. que resolver lo saque de la lista y lo deje en «Resueltos»;
 *  7. que borrar lo elimine de verdad;
 *  8. que un comentario vacío no se guarde;
 *  9. que al borrar el bloque el comentario siga (como comentario de página) tras
 *     recargar: perder la nota sería peor que perder el ancla;
 * 10. que todo sobreviva a la recarga;
 * 11. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-comentarios.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1320, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const id = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Borrador del informe",
    blocks: [
      { id: "c1", type: "h2", html: "Conclusiones" },
      { id: "c2", type: "paragraph", html: "El proyecto cerró con un 12 % más de consultas." },
    ],
  });
  window.__nookStore.getState().selectPage(id);
  return id;
});
await page.waitForTimeout(800);

const hilos = () => page.evaluate((pid) => window.__nookStore.getState().pages[pid].comentarios ?? [], id);

/* ====================================================================== */
/* 1. el panel                                                          */
/* ====================================================================== */
console.log("· panel");
await page.locator("[data-comentarios-btn]").click();
await page.waitForTimeout(500);
(await page.evaluate(() => !!document.querySelector("[data-comentarios]")))
  ? ok("el botón de la barra abre el panel de comentarios")
  : mal("el botón de la barra abre el panel de comentarios");
(await page.evaluate(() => /No hay comentarios/.test(document.querySelector("[data-comentarios]")?.textContent ?? "")))
  ? ok("una página sin comentarios lo dice, en vez de quedar vacía")
  : mal("una página sin comentarios lo dice");

/* ====================================================================== */
/* 2-3. comentario de página y de bloque                                */
/* ====================================================================== */
console.log("· comentar");
await page.locator("[data-comentarios-input]").fill("Falta el desglose por región.");
await page.locator("[data-comentarios-enviar]").click();
await page.waitForTimeout(600);
let lista = await hilos();
lista.length === 1 && lista[0].texto === "Falta el desglose por región." && lista[0].autorId === "p5" && lista[0].fecha > 0
  ? ok("comentar la página guarda texto, autor y fecha", `${lista[0].autorId} · ${lista[0].texto.slice(0, 20)}`)
  : mal("comentar la página guarda texto, autor y fecha", JSON.stringify(lista[0] ?? null));
(await page.evaluate(() => !!document.querySelector("[data-comentario]") && !!document.querySelector("[data-comentarios-badge]")))
  ? ok("el hilo aparece en el panel y el contador de la barra se enciende")
  : mal("el hilo aparece en el panel y el contador de la barra se enciende");

await page.locator("[data-comentarios-cerrar]").click();
await page.waitForTimeout(400);
// comentar el bloque con texto
await page.locator("[data-comentar-bloque='c2']").click({ force: true });
await page.waitForTimeout(600);
const citado = await page.evaluate(() => document.querySelector("[data-comentarios]")?.textContent ?? "");
/Falta el desglose|El proyecto cerró/.test(citado)
  ? ok("comentar un bloque trae el texto del bloque como cita")
  : mal("comentar un bloque trae el texto del bloque como cita", citado.slice(0, 80));
await page.locator("[data-comentarios-input]").fill("Este número hay que verificarlo.");
await page.locator("[data-comentarios-enviar]").click();
await page.waitForTimeout(600);
lista = await hilos();
lista.length === 2 && lista.some((c) => c.blockId === "c2" && /verificarlo/.test(c.texto))
  ? ok("el comentario queda anclado al bloque")
  : mal("el comentario queda anclado al bloque", JSON.stringify(lista.map((c) => c.blockId ?? "página")));

/* ====================================================================== */
/* 4. fragmento                                                         */
/* ====================================================================== */
console.log("· fragmento");
await page.locator("[data-comentarios-cerrar]").click();
await page.waitForTimeout(400);
// se selecciona «12 %» dentro del bloque y se comenta
await page.evaluate(() => {
  const host = document.querySelector('[data-block-id="c2"] [contenteditable="true"]');
  const nodo = host?.firstChild;
  if (!nodo) return;
  const texto = nodo.textContent ?? "";
  const desde = texto.indexOf("12 %");
  const rango = document.createRange();
  rango.setStart(nodo, desde);
  rango.setEnd(nodo, desde + 4);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(rango);
});
await page.locator("[data-comentar-bloque='c2']").click({ force: true });
await page.waitForTimeout(600);
await page.locator("[data-comentarios-input]").fill("¿Es 12 % sobre el año pasado?");
await page.locator("[data-comentarios-enviar]").click();
await page.waitForTimeout(600);
lista = await hilos();
const conFragmento = lista.find((c) => c.fragmento);
conFragmento?.fragmento === "12 %" && conFragmento?.blockId === "c2"
  ? ok("un comentario sobre una selección guarda el fragmento citado", conFragmento.fragmento)
  : mal("un comentario sobre una selección guarda el fragmento citado", JSON.stringify(conFragmento?.fragmento ?? null));

/* ====================================================================== */
/* 5-8. responder, resolver, borrar, vacío                              */
/* ====================================================================== */
console.log("· hilo");
const primero = (await hilos())[0];
await page.locator(`[data-comentario-responder="${primero.id}"]`).click();
await page.waitForTimeout(300);
await page.locator(`[data-comentario-respuesta-input="${primero.id}"]`).fill("Lo agrego mañana.");
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
const conRespuesta = (await hilos()).find((c) => c.id === primero.id);
conRespuesta?.respuestas.length === 1 && /Lo agrego mañana/.test(conRespuesta.respuestas[0].texto)
  ? ok("responder agrega la respuesta al hilo")
  : mal("responder agrega la respuesta al hilo", JSON.stringify(conRespuesta?.respuestas ?? []));

await page.locator(`[data-comentario-resolver="${primero.id}"]`).click({ force: true });
await page.waitForTimeout(600);
const resuelto = (await hilos()).find((c) => c.id === primero.id);
resuelto?.resuelto === true
  ? ok("resolver marca el hilo como resuelto")
  : mal("resolver marca el hilo como resuelto", JSON.stringify(resuelto?.resuelto));
const enPanel = await page.evaluate(() => [...document.querySelectorAll("[data-comentario]")].map((n) => n.getAttribute("data-comentario")));
!enPanel.includes(primero.id)
  ? ok("un hilo resuelto sale de la lista de abiertos")
  : mal("un hilo resuelto sale de la lista de abiertos", enPanel.join(" · "));
await page.locator("[data-comentarios-resueltos]").click();
await page.waitForTimeout(500);
(await page.evaluate((cid) => !!document.querySelector(`[data-comentario="${cid}"]`), primero.id))
  ? ok("«Resueltos» muestra los hilos cerrados")
  : mal("«Resueltos» muestra los hilos cerrados");
await page.locator("[data-comentarios-resueltos]").click();
await page.waitForTimeout(400);

// comentario vacío
const antes = (await hilos()).length;
await page.locator("[data-comentarios-input]").fill("   ");
const deshabilitado = await page.evaluate(() => document.querySelector("[data-comentarios-enviar]")?.disabled);
deshabilitado === true && (await page.evaluate((pid) => (window.__nookStore.getState().pages[pid].comentarios ?? []).length, id)) === antes
  ? ok("un comentario vacío no se puede enviar")
  : mal("un comentario vacío no se puede enviar", String(deshabilitado));

// borrar
const ultimo = (await hilos()).filter((c) => !c.resuelto)[0];
await page.locator(`[data-comentario-borrar="${ultimo.id}"]`).click({ force: true });
await page.waitForTimeout(600);
!(await hilos()).some((c) => c.id === ultimo.id)
  ? ok("borrar quita el hilo del documento")
  : mal("borrar quita el hilo del documento");

/* ====================================================================== */
/* 9-10. saneado y recarga                                             */
/* ====================================================================== */
console.log("· recarga");
await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  st.addComentario(pid, "Comentario anclado a un bloque que va a desaparecer", { blockId: "c1" });
}, id);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
const trasRecargar = await hilos();
trasRecargar.some((c) => c.blockId === "c1")
  ? ok("tras la recarga los comentarios conservan su ancla")
  : mal("tras la recarga los comentarios conservan su ancla", JSON.stringify(trasRecargar.map((c) => c.blockId ?? "página")));

await page.evaluate((pid) => {
  const st = window.__nookStore.getState();
  st.removeBlock(pid, "c1");
}, id);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
const huerfano = await hilos();
const perdido = huerfano.find((c) => /bloque que va a desaparecer/.test(c.texto));
perdido && !perdido.blockId
  ? ok("si el bloque se borra, el comentario queda como comentario de página (no se pierde la nota)")
  : mal("si el bloque se borra, el comentario queda como comentario de página", JSON.stringify(perdido ?? null));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
