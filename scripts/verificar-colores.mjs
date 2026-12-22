/**
 * Verificación del color de texto y del resaltado por fragmento (informe #7).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que al seleccionar texto aparezca la barra de formato;
 *  2. que la negrita de la barra use `<b>` y no un `style` que el saneador tira;
 *  3. que el color de texto se aplique al fragmento y se guarde;
 *  4. que el resaltado se aplique y se guarde;
 *  5. que «sin color» vuelva a heredar el color del tema;
 *  6. que los colores sobrevivan a la recarga (saneador de por medio);
 *  7. que el saneador descarte `style` peligroso (`url()`, `background-image`,
 *     `expression`) aunque venga pegado de otra aplicación;
 *  8. que la barra no aparezca sin selección;
 *  9. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-colores.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  /**
   * `ERR_NAME_NOT_RESOLVED` se ignora a propósito: la prueba de saneador mete a
   * mano un `background-image: url(http://malo/1.png)` para comprobar que el
   * saneador lo tira, y el navegador intenta resolver el dominio **antes** de
   * recargar. El error es de la prueba, no de la app.
   */
  if (m.type() === "error" && !/favicon|404|ERR_NAME_NOT_RESOLVED/i.test(m.text())) {
    errores.push(m.text().slice(0, 160));
  }
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Colores",
    blocks: [{ id: "b1", type: "paragraph", html: "La densidad del texto importa", indent: 0 }],
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(500);

const html = () =>
  page.evaluate((id) => {
    const st = window.__nookStore.getState();
    return st.pages[id].blocks[0]?.html ?? "";
  }, pagina);

/** Selecciona un tramo del texto del bloque (0-based) y espera la barra. */
async function seleccionar(desde, hasta) {
  await page.evaluate(
    ({ desde, hasta }) => {
      const el = document.querySelector('[data-block-id="b1"] [contenteditable]');
      /**
       * Los desplazamientos son de **texto**, no de nodos: después de aplicar
       * negrita el bloque tiene varios hijos (`<b>` + texto) y `firstChild`
       * dejaba de ser el nodo con el que se armaba el rango.
       */
      const nodos = [];
      const caminante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = caminante.nextNode(); n; n = caminante.nextNode()) nodos.push(n);
      const punto = (objetivo) => {
        let acumulado = 0;
        for (const nodo of nodos) {
          const fin = acumulado + nodo.data.length;
          if (objetivo <= fin) return { nodo, offset: Math.max(0, objetivo - acumulado) };
          acumulado = fin;
        }
        const ultimo = nodos[nodos.length - 1];
        return { nodo: ultimo, offset: ultimo.data.length };
      };
      const inicio = punto(desde);
      const fin = punto(hasta);
      const rango = document.createRange();
      rango.setStart(inicio.nodo, inicio.offset);
      rango.setEnd(fin.nodo, fin.offset);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rango);
    },
    { desde, hasta },
  );
  await page.waitForTimeout(300);
}

/* ====================================================================== */
/* 1. la barra aparece al seleccionar                                    */
/* ====================================================================== */
console.log("· barra");
const sinSeleccion = await page.locator("[data-barra-formato]").count();
sinSeleccion === 0 ? ok("sin selección, la barra no aparece") : mal("sin selección, la barra no aparece", `${sinSeleccion}`);

await seleccionar(0, 11);
const conSeleccion = await page.locator("[data-barra-formato]").count();
conSeleccion === 1 ? ok("al seleccionar aparece la barra de formato") : mal("al seleccionar aparece la barra de formato", `${conSeleccion}`);

/* ====================================================================== */
/* 2. negrita con la barra                                               */
/* ====================================================================== */
console.log("· negrita");
await page.locator('[data-formato="bold"]').click();
await page.waitForTimeout(400);
const conNegrita = await html();
/<b>La densidad<\/b>/.test(conNegrita)
  ? ok("la negrita se aplica con `<b>` (sobrevive al saneador)", conNegrita.slice(0, 60))
  : mal("la negrita se aplica con `<b>` (sobrevive al saneador)", conNegrita.slice(0, 120));

/* ====================================================================== */
/* 3. color de texto                                                     */
/* ====================================================================== */
console.log("· color");
await seleccionar(7, 13);
await page.locator("[data-paleta-texto]").click();
await page.waitForTimeout(200);
const paletaVisible = await page.locator("[data-paleta]").count();
await page.locator('[data-paleta-color="red"]').click();
await page.waitForTimeout(400);
const conColor = await html();
// El valor exacto cambió en la 0.67.0: el rojo de la paleta se oscureció a
// #B8423E para pasar WCAG AA (documentado en lib/utils.ts). La prueba sigue
// pidiendo lo que importa: que el color de la paleta se aplique al fragmento.
paletaVisible === 1 && /color:\s*rgb\(184,\s*66,\s*62\)|color:\s*#B8423E/i.test(conColor)
  ? ok("el color de texto se aplica al fragmento seleccionado", conColor.slice(0, 120))
  : mal("el color de texto se aplica al fragmento seleccionado", `${paletaVisible} · ${conColor.slice(0, 160)}`);

/* ====================================================================== */
/* 4. resaltado                                                          */
/* ====================================================================== */
console.log("· resaltado");
await seleccionar(14, 19);
await page.locator("[data-paleta-fondo]").click();
await page.waitForTimeout(200);
await page.locator('[data-paleta-color="yellow"]').click();
await page.waitForTimeout(400);
const conFondo = await html();
/background-color:\s*rgb\(251,\s*243,\s*219\)|background-color:\s*#FBF3DB/i.test(conFondo)
  ? ok("el resaltado se aplica y se guarda", conFondo.slice(0, 160))
  : mal("el resaltado se aplica y se guarda", conFondo.slice(0, 200));

/* ====================================================================== */
/* 5. sin color                                                          */
/* ====================================================================== */
console.log("· sin color");
await seleccionar(7, 13);
await page.locator("[data-paleta-texto]").click();
await page.waitForTimeout(200);
await page.locator("[data-paleta-quitar]").click();
await page.waitForTimeout(400);
const sinColor = await html();
/color:\s*inherit/i.test(sinColor)
  ? ok("«sin color» devuelve el fragmento al color del tema", sinColor.slice(0, 160))
  : mal("«sin color» devuelve el fragmento al color del tema", sinColor.slice(0, 200));

/* ====================================================================== */
/* 6. recarga: el color sigue                                  */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const persistido = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return st.pages[id].blocks[0]?.html ?? "";
}, pagina);
/<b>/.test(persistido) && /background-color:\s*rgb\(251,\s*243,\s*219\)/i.test(persistido)
  ? ok("negrita y resaltado sobreviven a la recarga", persistido.slice(0, 120))
  : mal("negrita y resaltado sobreviven a la recarga", persistido.slice(0, 200));

/* ====================================================================== */
/* 7. el saneador descarta `style` peligroso                             */
/* ====================================================================== */
console.log("· saneador");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.setBlocks(id, [
    {
      id: "b1",
      type: "paragraph",
      html:
        '<span style="color: #D44C47; background-color: #FBF3DB">queda</span> ' +
        '<span style="background-image: url(http://malo/1.png)">fuera</span> ' +
        '<span style="color: expression(alert(1))">fuera</span> ' +
        '<span style="color: var(--x)">fuera</span>',
      indent: 0,
    },
  ]);
}, pagina);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const saneado = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return st.pages[id].blocks[0]?.html ?? "";
}, pagina);
/color: #D44C47/.test(saneado) &&
!saneado.includes("url(") &&
!saneado.includes("expression") &&
!saneado.includes("var(")
  ? ok("el saneador conserva color y resaltado y descarta lo peligroso", saneado)
  : mal("el saneador conserva color y resaltado y descarta lo peligroso", saneado);

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
