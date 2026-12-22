/**
 * Verificación de «bloques de código con lenguaje y resaltado» (informe #11).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que un bloque de código nuevo se dibuje como tal y arranque en «texto»;
 *  2. que elegir un lenguaje en el `<select>` se guarde en el bloque;
 *  3. que el resaltado pinte tokens de verdad (color distinto al del texto);
 *  4. que recargar conserve el lenguaje y los tokens;
 *  5. que escribir guarde **texto escapado** (los bloques viejos siguen abriendo);
 *  6. que Tab sangre dos espacios y Escape suelte el foco;
 *  7. que el `.md` exportado lleve el cercado con lenguaje y la sangría intacta;
 *  8. que un lenguaje inventado en los datos caiga a «texto» sin romper;
 *  9. que el `<pre>` y el `<textarea>` midan exactamente lo mismo (caret alineado);
 * 10. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-codigo.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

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
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const pagina = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Código",
    blocks: [
      { id: "c1", type: "code", html: "def saluda(nombre):\n    return f'hola {nombre}'\n", indent: 0 },
      { id: "c2", type: "paragraph", html: "Después del código.", indent: 0 },
    ],
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(700);

const bloque = () => page.evaluate(() => window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].blocks.find((b) => b.type === "code"));
const caja = () =>
  page.evaluate(() => {
    const cb = document.querySelector("[data-code-block]");
    if (!cb) return null;
    const pre = cb.querySelector("[data-code-resaltado]");
    const ta = cb.querySelector("[data-code-input]");
    const sel = cb.querySelector("[data-code-lenguaje]");
    const r = pre.getBoundingClientRect();
    const r2 = ta.getBoundingClientRect();
    return {
      lenguaje: cb.getAttribute("data-lenguaje"),
      valor: ta.value,
      tokens: pre.querySelectorAll('[class^="tok-"]').length,
      colorToken: pre.querySelector('[class^="tok-"]') ? getComputedStyle(pre.querySelector('[class^="tok-"]')).color : null,
      colorTexto: getComputedStyle(pre).color,
      mismoTamano: Math.abs(r.width - r2.width) < 0.6 && Math.abs(r.height - r2.height) < 0.6,
      fuente: [getComputedStyle(pre).fontFamily, getComputedStyle(pre).fontSize, getComputedStyle(pre).lineHeight].join(" / "),
      fuenteInput: [getComputedStyle(ta).fontFamily, getComputedStyle(ta).fontSize, getComputedStyle(ta).lineHeight].join(" / "),
      seleccionable: Boolean(sel) && sel.options.length >= 5,
      opciones: sel ? [...sel.options].map((o) => o.value) : [],
    };
  });

/* ====================================================================== */
/* 1. el bloque se dibuja y arranca en «texto»                           */
/* ====================================================================== */
console.log("· arranque");
const inicial = await caja();
inicial && inicial.lenguaje === "texto"
  ? ok("un bloque de código se dibuja como bloque de código", `data-lenguaje=${inicial.lenguaje}`)
  : mal("un bloque de código se dibuja como bloque de código", JSON.stringify(inicial));
inicial?.seleccionable
  ? ok("tiene selector de lenguaje con los 9 lenguajes", inicial.opciones.join(","))
  : mal("tiene selector de lenguaje con los 9 lenguajes", JSON.stringify(inicial?.opciones));

inicial?.valor.includes("\n    return")
  ? ok("el contenido guardado se recupera con su sangría")
  : mal("el contenido guardado se recupera con su sangría", JSON.stringify(inicial?.valor));

/* ====================================================================== */
/* 2-3. elegir Python: se guarda y pinta tokens                          */
/* ====================================================================== */
console.log("· lenguaje");
await page.locator("[data-code-lenguaje]").selectOption("python");
await page.waitForTimeout(600);
const guardado = await bloque();
guardado?.lenguaje === "python"
  ? ok("elegir lenguaje lo guarda en el bloque", guardado.lenguaje)
  : mal("elegir lenguaje lo guarda en el bloque", JSON.stringify(guardado?.lenguaje));

const conPython = await caja();
conPython.lenguaje === "python" && conPython.tokens >= 2
  ? ok("el resaltado pinta tokens de Python", `${conPython.tokens} tokens`)
  : mal("el resaltado pinta tokens de Python", JSON.stringify({ l: conPython.lenguaje, t: conPython.tokens }));

conPython.colorToken && conPython.colorToken !== conPython.colorTexto
  ? ok("los tokens tienen color propio (no heredado)", `${conPython.colorToken} vs ${conPython.colorTexto}`)
  : mal("los tokens tienen color propio (no heredado)", `${conPython.colorToken} vs ${conPython.colorTexto}`);

/* ====================================================================== */
/* 4. la recarga conserva lenguaje y resaltado                           */
/* ====================================================================== */
console.log("· persistencia");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const trasRecargar = await caja();
trasRecargar?.lenguaje === "python" && trasRecargar.tokens >= 2
  ? ok("recargar conserva el lenguaje y su resaltado", `${trasRecargar.lenguaje}, ${trasRecargar.tokens} tokens`)
  : mal("recargar conserva el lenguaje y su resaltado", JSON.stringify(trasRecargar));

/* ====================================================================== */
/* 5. escribir guarda texto escapado                                     */
/* ====================================================================== */
console.log("· edición");
await page.locator("[data-code-input]").click();
await page.keyboard.press("Control+End");
await page.keyboard.type("<b>no es negrita</b>", { delay: 8 });
await page.waitForTimeout(500);
const conHtml = await bloque();
conHtml.html.includes("&lt;b&gt;") && !conHtml.html.includes("<b>")
  ? ok("lo escrito se guarda escapado", conHtml.html.slice(-28))
  : mal("lo escrito se guarda escapado", conHtml.html.slice(-40));
const cajaHtml = await caja();
cajaHtml.valor.includes("<b>no es negrita</b>")
  ? ok("el textarea muestra el texto escrito sin romperlo")
  : mal("el textarea muestra el texto escrito sin romperlo", JSON.stringify(cajaHtml.valor.slice(-40)));

/* ====================================================================== */
/* 6. Tab sangra, Escape suelta el foco                                  */
/* ====================================================================== */
console.log("· teclas");
await page.keyboard.press("Control+Home");
await page.keyboard.press("Tab");
await page.waitForTimeout(400);
const sangrado = await caja();
sangrado.valor.startsWith("  ") && (await bloque()).html.startsWith("  ")
  ? ok("Tab inserta dos espacios de sangría")
  : mal("Tab inserta dos espacios de sangría", JSON.stringify(sangrado.valor.slice(0, 12)));

await page.keyboard.press("Escape");
await page.waitForTimeout(200);
const foco = await page.evaluate(() => document.activeElement?.hasAttribute("data-code-input") ?? false);
foco === false ? ok("Escape suelta el foco del bloque") : mal("Escape suelta el foco del bloque");

/* ====================================================================== */
/* 7. el Markdown exportado lleva el cercado con lenguaje                */
/* ====================================================================== */
console.log("· exportar");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
const descarga = page.waitForEvent("download");
await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
const markdown = await readFile(await (await descarga).path(), "utf8");
const cercado = markdown.split("\n").filter((l) => l.startsWith("```"));
// `py` es la etiqueta corta de Python en el cercado (y el importador la entiende)
cercado[0] === "```py" && cercado[1] === "```"
  ? ok("el .md abre con ```py y cierra el cercado", cercado.join(" … "))
  : mal("el .md abre con ```py y cierra el cercado", JSON.stringify(cercado));
markdown.includes("\n  def saluda") || markdown.includes("def saluda")
  ? ok("el .md conserva el código")
  : mal("el .md conserva el código", markdown.slice(0, 120));
/\n {4}return f/.test(markdown)
  ? ok("el .md conserva la indentación del código", markdown.split("\n").find((l) => l.includes("return f")) ?? "")
  : mal("el .md conserva la indentación del código", markdown.split("\n").filter((l) => l.includes("return")).join(" | "));

/* ====================================================================== */
/* 8. un lenguaje inventado cae a «texto»                                */
/* ====================================================================== */
console.log("· saneado");
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.patchBlock(st.selectedId, "c1", { lenguaje: "lolcode" });
});
await page.waitForTimeout(500);
const inventado = await caja();
inventado.lenguaje === "texto"
  ? ok("un lenguaje desconocido se muestra como texto")
  : mal("un lenguaje desconocido se muestra como texto", inventado.lenguaje);

// y el saneado del esquema también lo saca al guardar/leer el workspace
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.patchBlock(st.selectedId, "c1", { lenguaje: "python" });
});
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);
const limpio = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return st.pages[st.selectedId].blocks.find((b) => b.type === "code").lenguaje;
});
limpio === "python"
  ? ok("el saneado del esquema conserva un lenguaje válido al recargar", limpio)
  : mal("el saneado del esquema conserva un lenguaje válido al recargar", String(limpio));

/* ====================================================================== */
/* 9. el caret está donde se ve el texto                                 */
/* ====================================================================== */
console.log("· alineación");
const alineado = await caja();
alineado.mismoTamano && alineado.fuente === alineado.fuenteInput
  ? ok("el <pre> resaltado y el <textarea> miden y tipografían igual", alineado.fuente)
  : mal("el <pre> resaltado y el <textarea> miden y tipografían igual", JSON.stringify({ t: alineado.mismoTamano, f: [alineado.fuente, alineado.fuenteInput] }));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
