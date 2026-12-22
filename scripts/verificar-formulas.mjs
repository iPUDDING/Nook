/**
 * Verificación de fórmulas en línea (`$…$`).
 *
 * El caso que la originó: escribir
 *
 *     **$< 0{,}15\text{ mA/cm}^2$**
 *
 * dejaba el LaTeX **a la vista** dentro del documento y parecía que la app no
 * convertía nada. Había tres causas y hay una comprobación para cada una:
 *
 *  1. no existía ninguna noción de fórmula (`$…$` era texto);
 *  2. pegar una **sola línea** con formato en línea no se reconocía como Markdown
 *     (`looksLikeMarkdown` sólo miraba marcadores de bloque);
 *  3. cualquier `/` abría el menú de comandos, así que `mA/cm` se cortaba en la
 *     barra y se perdía lo escrito después.
 *
 * Uso: node scripts/verificar-formulas.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();

/** Abre la app con la página de prueba ya creada y seleccionada. */
async function abrir(bloques) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.evaluate((bloquesIniciales) => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, { title: "Fórmulas", blocks: bloquesIniciales });
    st.selectPage(id);
  }, bloques);
  await page.waitForTimeout(400);
  return { ctx, page, errores };
}

const html = (page, indice = 0) =>
  page.evaluate(
    (i) => {
      const st = window.__nookStore.getState();
      return st.pages[st.selectedId].blocks[i]?.html ?? "";
    },
    indice,
  );

const vacio = (id) => ({ id, type: "paragraph", html: "", indent: 0 });

/* ====================================================================== */
/* 1. escribir una fórmula a mano                                        */
/* ====================================================================== */
console.log("· escribir");
{
  const { ctx, page, errores } = await abrir([vacio("b1")]);
  await page.locator('[data-block-id="b1"] [contenteditable]').click();

  // x^2 y después un espacio: la fórmula se dibuja y el caret queda afuera
  await page.keyboard.type("$x^2$", { delay: 8 });
  const antesDelEspacio = await html(page);
  await page.keyboard.type(" fin", { delay: 8 });
  await page.waitForTimeout(400);
  const despues = await html(page);

  antesDelEspacio === "$x^2$"
    ? ok("mientras se escribe, el texto queda literal", "$x^2$")
    : mal("mientras se escribe, el texto queda literal", antesDelEspacio);

  /data-math="x\^2"/.test(despues) && /<sup>2<\/sup>/.test(despues)
    ? ok("al cerrar la fórmula se dibuja con exponente", despues.slice(0, 90))
    : mal("al cerrar la fórmula se dibuja con exponente", despues);

  /fin/.test(despues) && !/<sup>[^<]*fin/.test(despues)
    ? ok("seguir escribiendo no entra en el exponente", "«fin» queda fuera del <sup>")
    : mal("seguir escribiendo no entra en el exponente", despues);

  await ctx.close();
}

/* ====================================================================== */
/* 2. la fórmula del reporte, tal cual                                   */
/* ====================================================================== */
console.log("· la fórmula del reporte");
{
  const { ctx, page, errores } = await abrir([vacio("b1")]);
  await page.locator('[data-block-id="b1"] [contenteditable]').click();
  await page.keyboard.type("La densidad es $< 0{,}15\\text{ mA/cm}^2$ de corriente", { delay: 6 });
  await page.waitForTimeout(500);
  const h = await html(page);
  const texto = await page.evaluate(() => document.querySelector('[data-block-id="b1"]')?.textContent ?? "");

  /data-math="&lt; 0\{,\}15\\text\{ mA\/cm\}\^2"/.test(h)
    ? ok("la fórmula se guarda con su LaTeX original", "data-math conserva la fuente")
    : mal("la fórmula se guarda con su LaTeX original", h.slice(0, 160));

  /&lt; 0,15/.test(h) && /<span data-math-texto[^>]*>mA\/cm<\/span>/.test(h) && /<sup>2<\/sup>/.test(h)
    ? ok("se dibuja: «< 0,15», la unidad en redonda y el 2 arriba", "&lt; 0,15 · mA/cm · ²")
    : mal("se dibuja: «< 0,15», la unidad en redonda y el 2 arriba", h.slice(0, 200));

  /La densidad es .*de corriente/.test(texto) && !/\$/.test(texto)
    ? ok("no queda ningún dólar a la vista", texto)
    : mal("no queda ningún dólar a la vista", texto);

  // y sobrevive a recargar
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const trasRecargar = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId].blocks[0].html;
  });
  trasRecargar === h
    ? ok("la fórmula sobrevive a la recarga", "HTML idéntico")
    : mal("la fórmula sobrevive a la recarga", `${h.slice(0, 80)} → ${trasRecargar.slice(0, 80)}`);

  if (errores.length) mal("escribir fórmulas no ensucia la consola", errores.slice(0, 2).join(" | "));
  else ok("escribir fórmulas no ensucia la consola", "0 errores");
  await ctx.close();
}

/* ====================================================================== */
/* 3. lo que ya estaba guardado se tipografía al cargar                  */
/* ====================================================================== */
console.log("· migración");
{
  const pagina = {
    id: "pg_a",
    title: "Vieja",
    icon: null,
    cover: null,
    parentId: null,
    order: 0,
    space: "private",
    database: null,
    favorite: false,
    trashed: false,
    createdAt: 1,
    updatedAt: 1,
    blocks: [
      { id: "b1", type: "paragraph", html: "antigua $E=mc^2$ y precio $5", indent: 0 },
      { id: "b2", type: "paragraph", html: "ya lista <span data-math=\"x^2\">x<sup>2</sup></span>", indent: 0 },
      {
        id: "b3",
        type: "table",
        html: "",
        indent: 0,
        table: { header: ["", ""], rows: [["$a^2$ m/s", ""], ["", ""]], align: ["left", "left"] },
      },
    ],
  };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await ctx.addInitScript(
    (crudo) => {
      try {
        localStorage.setItem("nook-workspace-v2", crudo);
      } catch {
        /* si no entra, la comprobación lo va a decir */
      }
    },
    JSON.stringify({ state: { pages: { pg_a: pagina }, selectedId: "pg_a" }, version: 3 }),
  );
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const r = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const bloques = st.pages.pg_a.blocks;
    return [...bloques.map((b) => b.html), bloques.find((b) => b.type === "table")?.table?.rows?.[0]?.[0] ?? ""];
  });
  /data-math="E=mc\^2"/.test(r[0]) && /<sup>2<\/sup>/.test(r[0]) && /precio \$5/.test(r[0])
    ? ok("un texto ya guardado se tipografía al abrir y el precio queda intacto", r[0].slice(0, 90))
    : mal("un texto ya guardado se tipografía al abrir y el precio queda intacto", r[0]);
  r[1] === pagina.blocks[1].html
    ? ok("una fórmula ya convertida no se vuelve a tocar", "idempotente")
    : mal("una fórmula ya convertida no se vuelve a tocar", r[1]);
  /data-math="a\^2"/.test(r[3]) && /<sup>2<\/sup>/.test(r[3])
    ? ok("una fórmula guardada dentro de una celda también se tipografía", r[3].slice(0, 70))
    : mal("una fórmula guardada dentro de una celda también se tipografía", r[3] || "(celda vacía)");
  await ctx.close();
}

/* ====================================================================== */
/* 4. pegar: una sola línea y dentro de un documento                     */
/* ====================================================================== */
console.log("· pegar");
{
  const { ctx, page } = await abrir([vacio("b1"), vacio("b2")]);
  const pegar = (blockId, texto) =>
    page.evaluate(
      ({ id, t }) => {
        const host = document.querySelector(`[data-block-id="${id}"] [contenteditable]`);
        host.focus();
        const dt = new DataTransfer();
        dt.setData("text/plain", t);
        host.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      },
      { id: blockId, t: texto },
    );

  await pegar("b1", "**$< 0{,}15\\text{ mA/cm}^2$**");
  await page.waitForTimeout(500);
  const unaLinea = await html(page, 0);
  /<strong><span data-math=/.test(unaLinea)
    ? ok("pegar una sola línea con negrita y fórmula la convierte", unaLinea.slice(0, 80))
    : mal("pegar una sola línea con negrita y fórmula la convierte", unaLinea);

  await pegar("b2", "- antes\n- **$< 0{,}15\\text{ mA/cm}^2$**\n- después");
  await page.waitForTimeout(500);
  const documento = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId].blocks.map((b) => `${b.type}:${b.html}`);
  });
  const conFormula = documento.filter((x) => /data-math=/.test(x));
  const sinDolares = documento.every((x) => !/\$/.test(x));
  documento.length === 4 && conFormula.length === 2 && sinDolares && documento.some((x) => /^bulleted:antes/.test(x))
    ? ok("pegar un documento con viñetas y una fórmula convierte todo", `${documento.length} bloques · 1 fórmula`)
    : mal("pegar un documento con viñetas y una fórmula convierte todo", JSON.stringify(documento).slice(0, 240));
  await ctx.close();
}

/* ====================================================================== */
/* 5. lo que no es fórmula no se toca                                    */
/* ====================================================================== */
console.log("· lo que no es fórmula");
{
  const { ctx, page } = await abrir([vacio("b1")]);
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.selectedId;
    st.setBlocks(id, [
      { id: "p1", type: "paragraph", html: "", indent: 0 },
      { id: "p2", type: "paragraph", html: "", indent: 0 },
    ]);
  });
  await page.waitForTimeout(300);
  const escribir = async (blockId, texto) => {
    await page.locator(`[data-block-id="${blockId}"] [contenteditable]`).click();
    await page.keyboard.type(texto, { delay: 6 });
    await page.waitForTimeout(300);
  };
  await escribir("p1", "cuesta $5 y $10, o sea $9,50");
  await escribir("p2", "un dólar \\$x^2$ literal");
  const [p1, p2] = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId].blocks.map((b) => b.html);
  });
  p1 === "cuesta $5 y $10, o sea $9,50"
    ? ok("los precios con dólares quedan como están", p1)
    : mal("los precios con dólares quedan como están", p1);
  /\\\$x\^2\$/.test(p2)
    ? ok("un `\\$` escapado no se convierte", p2)
    : mal("un `\\$` escapado no se convierte", p2);
  await ctx.close();
}

/* ====================================================================== */
/* 6. las piezas: fracción, raíz, griega, redonda                        */
/* ====================================================================== */
console.log("· las piezas");
{
  const { ctx, page } = await abrir([vacio("b1")]);
  await page.locator('[data-block-id="b1"] [contenteditable]').click();
  await page.keyboard.type("$\\frac{a}{b} + \\sqrt{2} + \\alpha \\approx 1$ y fin", { delay: 6 });
  await page.waitForTimeout(500);
  const h = await html(page);
  const piezas = {
    fraccion: /data-math-frac/.test(h) && /data-math-num[^>]*>a</.test(h) && /data-math-den[^>]*>b</.test(h),
    raiz: /data-math-sqrt/.test(h),
    griega: /α/.test(h),
    operador: /≈/.test(h),
  };
  const faltan = Object.entries(piezas).filter(([, v]) => !v).map(([k]) => k);
  faltan.length === 0
    ? ok("fracción, raíz, griega y operadores se dibujan", "\\frac · \\sqrt · α · ≈")
    : mal("fracción, raíz, griega y operadores se dibujan", `falta ${faltan.join(", ")} · ${h.slice(0, 200)}`);
  await ctx.close();
}

/* ====================================================================== */
/* 7. exportar vuelve a `$…$`                                            */
/* ====================================================================== */
console.log("· exportar");
{
  const { ctx, page } = await abrir([vacio("b1")]);
  await page.locator('[data-block-id="b1"] [contenteditable]').click();
  await page.keyboard.type("La densidad es $< 0{,}15\\text{ mA/cm}^2$ de corriente", { delay: 6 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.waitForTimeout(300);
  const descarga = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
  const archivo = await descarga;
  const ruta = await archivo.path();
  const { readFile } = await import("node:fs/promises");
  const markdown = await readFile(ruta, "utf8");
  /\$< 0\{,\}15\\text\{ mA\/cm\}\^2\$/.test(markdown)
    ? ok("el Markdown exportado devuelve el `$…$` original", markdown.trim().split("\n").pop()?.slice(0, 80) ?? "")
    : mal("el Markdown exportado devuelve el `$…$` original", markdown.slice(0, 200));

  // una desplegada tiene que volver como `$$…$$`, no como `$…$`
  await page.locator('[data-block-id="b1"] [contenteditable]').click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" ", { delay: 10 });
  await page.keyboard.type("$$E=mc^2$$", { delay: 6 });
  await page.keyboard.type(" ", { delay: 20 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.waitForTimeout(300);
  const segunda = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Exportar Markdown/i }).click();
  const md2 = await readFile(await (await segunda).path(), "utf8");
  /\$\$E=mc\^2\$\$/.test(md2)
    ? ok("una fórmula desplegada vuelve como `$$…$$`", md2.trim().split("\n").pop()?.slice(0, 80) ?? "")
    : mal("una fórmula desplegada vuelve como `$$…$$`", md2.slice(0, 200));
  await ctx.close();
}

/* ====================================================================== */
/* 8. la barra de una ruta ya no abre el menú de comandos                */
/* ====================================================================== */
console.log("· la barra");
{
  const { ctx, page } = await abrir([vacio("b1")]);
  await page.locator('[data-block-id="b1"] [contenteditable]').click();
  await page.keyboard.type("mA/cm en /home/user", { delay: 8 });
  await page.waitForTimeout(400);
  const h = await html(page);
  const menuAbierto = await page.locator("[data-slash-menu], [data-command-menu]").count();
  h === "mA/cm en /home/user" && menuAbierto === 0
    ? ok("una `/` en medio de una frase escribe una barra", h)
    : mal("una `/` en medio de una frase escribe una barra", `«${h}» · menús abiertos: ${menuAbierto}`);
  await ctx.close();
}

/* ====================================================================== */
/* 9. el comando `/formula`: se escribe adentro y se cierra con Esc o Enter */
/* ====================================================================== */
console.log("· el comando /formula");
{
  const { ctx, page } = await abrir([vacio("f1"), vacio("f2")]);
  /** abre el menú «/», filtra y elige «Fórmula» */
  const insertarFormula = async (blockId) => {
    await page.locator(`[data-block-id="${blockId}"] [contenteditable]`).click();
    await page.keyboard.type("/", { delay: 25 });
    await page.waitForTimeout(250);
    await page.keyboard.type("formula", { delay: 25 });
    await page.waitForTimeout(250);
    await page.getByRole("menuitem", { name: /Fórmula/i }).first().click();
    await page.waitForTimeout(300);
  };
  await insertarFormula("f1");
  const recien = await html(page, 0);
  const caret = await page.evaluate(() => {
    const s = window.getSelection();
    return s.rangeCount ? { texto: s.getRangeAt(0).startContainer.textContent, offset: s.getRangeAt(0).startOffset } : null;
  });
  recien === "$ $" && caret?.offset === 1
    ? ok("el comando deja `$ $` con el caret en el medio", `«${recien}» · offset ${caret.offset}`)
    : mal("el comando deja `$ $` con el caret en el medio", `«${recien}» · ${JSON.stringify(caret)}`);
  const menuCerrado = (await page.locator("[data-slash-menu]").count()) === 0;

  // escribir adentro no convierte a mitad de camino (los espacios de `$a + b$` son normales)
  await page.keyboard.type("E=mc^2", { delay: 25 });
  await page.waitForTimeout(400);
  const aMedias = await html(page, 0);
  aMedias === "$E=mc^2 $" && menuCerrado
    ? ok("escribir adentro no la dibuja a mitad de camino", aMedias)
    : mal("escribir adentro no la dibuja a mitad de camino", `«${aMedias}» · menú cerrado: ${menuCerrado}`);

  // Esc la cierra y el caret queda afuera
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const cerrada = await html(page, 0);
  await page.keyboard.type("y fin", { delay: 20 });
  await page.waitForTimeout(400);
  const seguido = await html(page, 0);
  /^<span data-math="E=mc\^2">E=mc<sup>2<\/sup><\/span>&nbsp;y fin$/.test(seguido)
    ? ok("Esc la cierra y lo que sigue se escribe afuera", seguido)
    : mal("Esc la cierra y lo que sigue se escribe afuera", `cerrada «${cerrada}» · después «${seguido}»`);

  // Enter también la cierra, sin dejar un `$` suelto en el bloque nuevo
  await insertarFormula("f2");
  await page.keyboard.type("\\frac{a}{b}", { delay: 25 });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  const [, bloqueF = "", resto = ""] = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId].blocks.map((b) => b.html);
  });
  /data-math-frac/.test(bloqueF) && !resto.includes("$")
    ? ok("Enter la cierra y el bloque nuevo arranca limpio", `bloque: ${bloqueF.slice(0, 60)}… · nuevo: ${JSON.stringify(resto)}`)
    : mal("Enter la cierra y el bloque nuevo arranca limpio", `bloque «${bloqueF}» · nuevo «${resto}»`);
  await ctx.close();
}

/* ====================================================================== */
/* 10. `$$…$$`: fórmula desplegada y centrada                             */
/* ====================================================================== */
console.log("· fórmula desplegada");
{
  const { ctx, page } = await abrir([vacio("d1")]);
  await page.locator('[data-block-id="d1"] [contenteditable]').click();
  await page.keyboard.type("$$E=mc^2$$", { delay: 8 });
  await page.keyboard.type(" ", { delay: 20 });
  await page.waitForTimeout(500);
  const h = await html(page);
  const estilo = await page.evaluate(() => {
    const el = document.querySelector('[data-block-id="d1"] [data-math-bloque]');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { display: cs.display, align: cs.textAlign };
  });
  /data-math-bloque/.test(h) && estilo?.display === "block" && estilo?.align === "center"
    ? ok("`$$…$$` se dibuja desplegada y centrada", `display:${estilo.display} · text-align:${estilo.align}`)
    : mal("`$$…$$` se dibuja desplegada y centrada", `${JSON.stringify(estilo)} · ${h.slice(0, 160)}`);
  await ctx.close();
}

/* ====================================================================== */
/* 11. el HTML exportado también dibuja las fórmulas                      */
/* ====================================================================== */
console.log("· HTML exportado");
{
  const { ctx, page } = await abrir([vacio("h1")]);
  await page.locator('[data-block-id="h1"] [contenteditable]').click();
  await page.keyboard.type("La densidad es $< 0{,}15\\text{ mA/cm}^2$ de corriente", { delay: 6 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Más", exact: true }).click();
  await page.waitForTimeout(300);
  const descarga = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Exportar HTML/i }).click();
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(await (await descarga).path(), "utf8");
  const dibuja = html.includes("data-math=") && /\[data-math\][^{]*\{/.test(html) && !html.includes("$<");
  dibuja
    ? ok("el HTML exportado trae la fórmula dibujada y su estilo", "span[data-math] + reglas")
    : mal("el HTML exportado trae la fórmula dibujada y su estilo", html.slice(0, 200));
  await ctx.close();
}

/* ====================================================================== */
/* 12. también en títulos y en celdas de tabla                            */
/* ====================================================================== */
console.log("· títulos y tablas");
{
  const { ctx, page } = await abrir([vacio("t1"), vacio("t2")]);
  // un título con fórmula
  await page.locator('[data-block-id="t1"] [contenteditable]').click();
  await page.keyboard.type("# Energía $E=mc^2$ y fin", { delay: 8 });
  await page.waitForTimeout(500);
  const titulo = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const b = st.pages[st.selectedId].blocks[0];
    return { tipo: b.type, html: b.html };
  });
  titulo.tipo === "h1" && /<span data-math="E=mc\^2">E=mc<sup>2<\/sup><\/span>&nbsp;y fin$/.test(titulo.html)
    ? ok("un título con fórmula queda como título y con la fórmula dibujada", titulo.html.slice(0, 70))
    : mal("un título con fórmula queda como título y con la fórmula dibujada", `${titulo.tipo} · ${titulo.html}`);

  // una tabla con fórmula en una celda
  await page.locator('[data-block-id="t2"] [contenteditable]').click();
  await page.keyboard.type("/tabla", { delay: 20 });
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  await page.locator('[data-cell="0:0"]').click();
  await page.keyboard.type("$\\alpha^2$ m/s", { delay: 8 });
  await page.waitForTimeout(500);
  const celda = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const b = st.pages[st.selectedId].blocks.find((x) => x.type === "table");
    // la tabla vive en `block.table` y sus celdas son HTML en una matriz
    return b?.table?.rows?.[0]?.[0] ?? "";
  });
  /data-math="\\alpha\^2"/.test(celda) && /<sup>2<\/sup>/.test(celda) && /α/.test(celda)
    ? ok("una fórmula dentro de una celda de tabla también se dibuja", celda.slice(0, 90))
    : mal("una fórmula dentro de una celda de tabla también se dibuja", celda || "(celda vacía)");
  await ctx.close();
}

/* ====================================================================== */
/* 13. buscar y reemplazar no rompen el dibujo de una fórmula             */
/* ====================================================================== */
console.log("· buscar y reemplazar");
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const original =
    'La densidad es <span data-math="&lt; 0{,}15\\text{ mA/cm}^2">&lt; 0,15<span data-math-texto="">mA/cm</span><sup>2</sup></span>&nbsp;de corriente y la densidad otra vez';
  await page.evaluate((html) => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, {
      title: "Buscar",
      blocks: [{ id: "b1", type: "paragraph", html, indent: 0 }],
    });
    st.selectPage(id);
  }, original);
  await page.waitForTimeout(400);
  await page.keyboard.press("Control+f");
  await page.waitForTimeout(400);
  const cuenta = () => page.locator("[data-find-count]").innerText();
  await page.locator("[data-find-input]").fill("0,15");
  await page.waitForTimeout(400);
  const dentro = await cuenta();
  await page.locator("[data-find-input]").fill("densidad");
  await page.waitForTimeout(400);
  const fuera = await cuenta();
  /Sin resultados/i.test(dentro) && /de 2/i.test(fuera)
    ? ok("buscar no entra al dibujo de la fórmula", `«0,15» → ${dentro.trim()} · «densidad» → ${fuera.trim()}`)
    : mal("buscar no entra al dibujo de la fórmula", `«0,15» → ${dentro} · «densidad» → ${fuera}`);

  await page.locator("[data-find-toggle-replace]").click();
  await page.waitForTimeout(200);
  await page.locator("[data-find-replace]").fill("concentración");
  await page.locator("[data-find-replace-all]").click();
  await page.waitForTimeout(500);
  const despues = await html(page);
  const formulaIntacta = despues.includes('data-math="&lt; 0{,}15\\text{ mA/cm}^2"') && despues.includes("<sup>2</sup>");
  const textoCambiado = (despues.match(/concentración/g) ?? []).length === 2;
  formulaIntacta && textoCambiado
    ? ok("reemplazar en el texto deja la fórmula tal cual", despues.slice(0, 80))
    : mal("reemplazar en el texto deja la fórmula tal cual", `fórmula intacta: ${formulaIntacta} · texto: ${textoCambiado} · ${despues.slice(0, 90)}`);
  await ctx.close();
}

/* ====================================================================== */
/* 14. el visor de Markdown reconoce el LaTeX                             */
/* ====================================================================== */
console.log("· visor de Markdown");
{
  /**
   * Lo que reportó el usuario: en el **visor de Markdown** el LaTeX no se
   * reconocía del todo. Eran cuatro cosas: `$$ … $$` en varias líneas se partía
   * en tres párrafos, `$50\%$` no pasaba el filtro de «esto es una fórmula»,
   * `\begin{cases}` y `\begin{pmatrix}` se dibujaban como el texto «begin» y
   * `\mathbb{R}` perdía el conjunto. Todo junto, en el archivo real.
   */
  const md = String.raw`# LaTeX

Casos: $f(x) = \begin{cases} x^2 & x > 0 \\ -x & x \le 0 \end{cases}$

Matriz: $A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}$

\[ E = mc^2 \]

En línea: \( \frac{a}{b} \) y $50\%$ y $x \in \mathbb{R}$ y $\sin x$ y $3^\circ$.

Desplegada en varias líneas:

$$
f(x) = \begin{cases}
  0 & x < 0 \\
  1 & x \ge 0
\end{cases}
$$
`;

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-block-id]");

  // una carpeta propia para no mezclar con lo que haya
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(250);
  await page.keyboard.type("Nueva carpeta");
  await page.waitForTimeout(200);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  await page.setInputFiles('[data-testid="input-archivos"]', [
    { name: "latex.md", mimeType: "text/markdown", buffer: Buffer.from(md, "utf8") },
  ]);
  await page.waitForTimeout(1600);
  await page.locator('button[aria-label="Abrir latex.md"]').first().click();
  await page.waitForTimeout(900);
  const doc = await page.evaluate(
    () => document.querySelector("[data-vista-markdown]")?.getAttribute("srcdoc") ?? "",
  );
  const cuerpo = doc.replace(/<style>[\s\S]*?<\/style>/g, "");

  // 1. `$$` de varias líneas: una sola fórmula desplegada, no tres párrafos
  const desplegadas = (cuerpo.match(/data-math-bloque/g) ?? []).length;
  const parrafosDolar = (cuerpo.match(/<p>\$\$<\/p>/g) ?? []).length;
  // dos desplegadas: el `\[…\]` de una línea y el `$$ … $$` de varias
  desplegadas === 2 && parrafosDolar === 0 && /data-math-matriz="cases"/.test(cuerpo)
    ? ok("`$$ … $$` en varias líneas es una fórmula desplegada", `${desplegadas} desplegadas · 0 párrafos «$$»`)
    : mal("`$$ … $$` en varias líneas es una fórmula desplegada", `${desplegadas} desplegadas · ${parrafosDolar} párrafos «$$»`);

  // 2. entornos: casos y matriz
  /data-math-matriz="pmatrix"/.test(cuerpo) && /data-math-delim/.test(cuerpo) && !/data-math-texto>begin/.test(cuerpo)
    ? ok("`\\begin{cases}` y `\\begin{pmatrix}` se dibujan como grilla", "cases + pmatrix con paréntesis")
    : mal("`\\begin{cases}` y `\\begin{pmatrix}` se dibujan como grilla", cuerpo.slice(0, 200));

  // 3. lo que antes se perdía: `\%`, `\mathbb`, función, grado, `\(…\)` y `\[…\]`
  const piezas = {
    porcentaje: cuerpo.includes('data-math="50\\%">50%'),
    reales: cuerpo.includes("ℝ"),
    funcion: /data-math-texto>sin</.test(cuerpo),
    grado: /3°/.test(cuerpo),
    parentesis: cuerpo.includes('data-math="\\frac{a}{b}"'),
    corchetes: cuerpo.includes('data-math="E = mc^2" data-math-bloque'),
  };
  const faltan = Object.entries(piezas).filter(([, v]) => !v).map(([k]) => k);
  faltan.length === 0
    ? ok("porcentaje, conjunto, función, grado y las cuatro formas de delimitar", "50% · ℝ · sin · ° · \\(…\\) · \\[…\\]")
    : mal("porcentaje, conjunto, función, grado y las cuatro formas de delimitar", `falta ${faltan.join(", ")}`);

  // 4. nada de LaTeX crudo a la vista (fuera del atributo que guarda la fuente)
  const crudo = /\$\$|\\begin|\\end\{|\\frac|\\mathbb/.test(cuerpo.replace(/data-math="[^"]*"/g, ""));
  !crudo ? ok("en el visor no queda LaTeX crudo", "sin comandos a la vista") : mal("en el visor no queda LaTeX crudo", cuerpo.slice(0, 200));

  if (errores.length) mal("el visor no ensucia la consola", errores.slice(0, 2).join(" | "));
  else ok("el visor no ensucia la consola", "0 errores");
  await ctx.close();
}

/* ====================================================================== */
/* 15. los entornos también en el editor, y sobreviven a recargar          */
/* ====================================================================== */
console.log("· entornos en el editor");
{
  const { ctx, page } = await abrir([vacio("e1")]);
  await page.locator('[data-block-id="e1"] [contenteditable]').click();
  await page.keyboard.type("$A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$ fin", { delay: 6 });
  await page.waitForTimeout(600);
  const h = await html(page);
  /data-math-matriz="pmatrix"/.test(h) && /data-math-delim/.test(h) && /data-math-celda/.test(h) && /&nbsp;fin$/.test(h)
    ? ok("una matriz se dibuja escribiendo en el editor", "pmatrix · celdas · paréntesis")
    : mal("una matriz se dibuja escribiendo en el editor", h.slice(0, 220));

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const despues = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId]?.blocks?.[0]?.html ?? "";
  });
  despues === h
    ? ok("los atributos del entorno pasan el saneador y la recarga", "HTML idéntico")
    : mal("los atributos del entorno pasan el saneador y la recarga", `${h.slice(0, 90)} → ${despues.slice(0, 90)}`);

  // `aligned` con `&` al principio: la celda vacía tiene que existir para alinear
  await page.locator('[data-block-id="e1"] [contenteditable]').click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" $\\begin{aligned} a &= b \\\\ &= c \\end{aligned}$ ", { delay: 6 });
  await page.waitForTimeout(600);
  const alineado = (await html(page)).split('data-math-matriz="plano"')[1] ?? "";
  const filas = (alineado.match(/data-math-fila/g) ?? []).length;
  const vacia = /<span data-math-celda[^>]*><\/span>/.test(alineado);
  filas >= 2 && vacia
    ? ok("`aligned` conserva la columna de alineación", "2 filas · celda vacía del `&`")
    : mal("`aligned` conserva la columna de alineación", `${filas} filas · vacía: ${vacia} · ${alineado.slice(-200)}`);
  await ctx.close();
}

/** HTML guardado del bloque `r1` (el helper global se llama `html`). */
const htmlEnBloque = (page) =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    return st.pages[st.selectedId].blocks[0]?.html ?? "";
  });

/* ====================================================================== */
/* 16. los comandos raros no dejan su nombre a la vista                   */
/* ====================================================================== */
console.log("· comandos raros");
{
  /**
   * La otra mitad del reporte: «no reconoce por completo el código LaTeX».
   * `\not=`, `\hspace{}`, `\mathcal{}`, `\SI{}{}`, `\textcolor{}{}`, `\left.` y un
   * comando inventado dejaban su nombre en redonda adentro de la fórmula
   * («not», «hspace», «mathcal»…) o un punto suelto.
   */
  const fuente = String.raw`$a \not= b$, $x \not\in A$, $\hspace{1cm}y$, $\mathcal{L}$, $\SI{9,8}{m/s^2}$, $\foo{x}$, $\textcolor{red}{z}$, $\left\{ q \right.$, $\overrightarrow{AB}$, $\binom{5}{2}$ `;
  const { ctx, page } = await abrir([vacio("r1")]);
  await page.locator('[data-block-id="r1"] [contenteditable]').click();
  await page.keyboard.type(fuente, { delay: 4 });
  await page.waitForTimeout(700);
  const guardado = await htmlEnBloque(page);
  const texto = await page.evaluate(() => document.querySelector('[data-block-id="r1"]')?.textContent ?? "");

  const fugas = ["not", "hspace", "mathcal", "SI", "foo", "textcolor", "left", "right", "overrightarrow", "binom"]
    .filter((c) => new RegExp(`data-math-texto[^>]*>${c}<`).test(guardado));
  fugas.length === 0
    ? ok("ningún comando deja su nombre adentro de la fórmula", "0 fugas")
    : mal("ningún comando deja su nombre adentro de la fórmula", fugas.join(", "));

  const signos = { negado: /≠/.test(texto), noPertenece: /∉/.test(texto), llaveInvisible: /\{ q ,/.test(texto) };
  const faltan = Object.entries(signos).filter(([, v]) => !v).map(([k]) => k);
  faltan.length === 0
    ? ok("`\\not=`, `\\not\\in` y `\\right.` se resuelven", "≠ · ∉ · sin punto suelto")
    : mal("`\\not=`, `\\not\\in` y `\\right.` se resuelven", `${faltan.join(", ")} · «${texto}»`);

  // `\hspace{1cm}` no tiene que dejar «1cm» ni «hspace»
  !/1cm/.test(texto) && /9,8/.test(texto) && /m\/s/.test(texto)
    ? ok("`\\hspace` se descarta y `\\SI{}{}` se lee como número y unidad", "sin «1cm» · 9,8 m/s")
    : mal("`\\hspace` se descarta y `\\SI{}{}` se lee como número y unidad", texto.slice(0, 120));

  // y lo escrito se conserva completo en `data-math` (para exportar y reeditar)
  (guardado.match(/data-math="/g) ?? []).length === 10
    ? ok("las diez fórmulas de la batería quedan guardadas", "10 fórmulas")
    : mal("las diez fórmulas de la batería quedan guardadas", String((guardado.match(/data-math="/g) ?? []).length));
  await ctx.close();
}

await browser.close();

for (const r of res) console.log((r.ok ? "  ok  " : " FALLA") + "  " + r.n + (r.d ? `  ·  ${r.d}` : ""));
const fallas = res.filter((r) => !r.ok);
console.log(`\n${res.length - fallas.length}/${res.length} comprobaciones`);
process.exit(fallas.length ? 1 : 0);
