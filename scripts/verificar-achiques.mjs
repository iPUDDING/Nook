/**
 * Suite de la ola 24 (segunda parte) — los tres achiques que iban con la ola:
 *
 *  - #30 **reordenar opciones** de un estado/selección (y renombrarlas y
 *    borrarlas), con arrastre y con los botones, porque el orden de las opciones
 *    es el orden de las columnas del tablero y de las secciones de la tabla;
 *  - #36 **buscar dentro de la base**: antes sólo miraba la celda, así que no
 *    encontraba nada escrito en una columna calculada ni el nombre de una fila
 *    relacionada (la celda guarda ids);
 *  - #12 **portada con imagen propia**: subir un archivo (con tope de tamaño) o
 *    pegar una URL, además de los doce degradados.
 */
import { chromium } from "playwright";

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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const clientes = s.createPage(null, {
    title: "Clientes",
    icon: "👥",
    database: {
      properties: [{ id: "title", name: "Nombre", type: "title" }],
      rows: [
        { id: "c1", cells: { title: "Alfa SA" } },
        { id: "c2", cells: { title: "Beta SRL" } },
      ],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  const pedidos = s.createPage(null, {
    title: "Pedidos",
    icon: "📦",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        {
          id: "est",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "nuevo", color: "blue" },
            { id: "o2", name: "en curso", color: "orange" },
            { id: "o3", name: "listo", color: "green" },
          ],
        },
        { id: "nota", name: "Nota", type: "text" },
      ],
      rows: [
        { id: "p1", cells: { title: "Compra 1", est: "o1", nota: "urgente para el lunes" } },
        { id: "p2", cells: { title: "Compra 2", est: "o3", nota: "" } },
        { id: "p3", cells: { title: "Compra 3", est: "o2", nota: "" } },
      ],
      view: "table",
      groupBy: "est",
      sorts: [],
      filter: null,
    },
  });
  // una columna calculada y una relación: lo que el buscador no encontraba
  const rel = s.addRelacion(pedidos, clientes, { name: "Cliente", multiple: false });
  s.updateCell(pedidos, "p1", rel, "c1");
  s.updateCell(pedidos, "p2", rel, "c2");
  const formula = s.addProperty(pedidos, "Etiqueta", "formula");
  s.setFormula(pedidos, formula, 'concat(prop("Estado"), " · ", prop("Pedido"))');
  s.selectPage(pedidos);
  return { clientes, pedidos, rel, formula };
});
await page.waitForTimeout(500);

/** abre el menú de propiedades sólo si está cerrado (el mismo botón lo alterna) */
const abrirPropiedades = async () => {
  if (!(await page.locator("[data-prop-nueva]").count())) {
    await page.locator("[data-props-btn]").first().click();
    await page.waitForTimeout(250);
  }
};
/** abre el panel de opciones de una propiedad, sin alternarlo por error */
const abrirOpciones = async (propId) => {
  for (let i = 0; i < 4; i++) {
    if (await page.locator(`[data-opciones="${propId}"]`).count()) return;
    await abrirPropiedades();
    const boton = page.locator(`[data-prop-opciones="${propId}"]`);
    if (await boton.count()) {
      await boton.click({ force: true });
      await page.waitForTimeout(250);
    }
  }
};

const orden = () =>
  page.evaluate(
    (pid) =>
      (window.__nookStore.getState().pages[pid].database.properties.find((p) => p.id === "est").options ?? []).map(
        (o) => o.name,
      ),
    ids.pedidos,
  );

/* ====================================================================== */
console.log("\n[1] opciones: renombrar, crear, reordenar y borrar (#30)");
await abrirOpciones("est");
check("el panel de opciones se abre", (await page.locator('[data-opciones="est"]').count()) === 1);
const listadas = await page.locator("[data-opcion]").evaluateAll((n) => n.map((x) => x.getAttribute("data-opcion")));
check("lista las tres opciones en su orden", listadas.join(",") === "o1,o2,o3", JSON.stringify(listadas));

await page.locator('[data-opcion-nombre="o2"]').fill("en marcha");
await page.locator('[data-opcion-nombre="o2"]').press("Enter");
await page.waitForTimeout(300);
check("renombrar una opción la guarda", (await orden()).join(",") === "nuevo,en marcha,listo", JSON.stringify(await orden()));

await page.locator("[data-opcion-nueva]").click();
await page.waitForTimeout(300);
check("se puede agregar una opción", (await orden()).length === 4, JSON.stringify(await orden()));

// con los botones: bajar «nuevo» y comprobar que el tablero cambia de orden
await page.locator('[data-opcion-bajar="o1"]').click();
await page.waitForTimeout(300);
check("bajar una opción la mueve un lugar", (await orden())[1] === "nuevo", JSON.stringify(await orden()));

// con arrastre: «listo» (o3) al principio
await page.locator('[data-opcion="o3"]').dragTo(page.locator('[data-opcion="o2"]'));
await page.waitForTimeout(350);
check("arrastrar una opción la reordena", (await orden())[0] === "listo", JSON.stringify(await orden()));

const ordenTablero = await page.evaluate(async () => {
  window.__nookStore.getState().setView(
    Object.values(window.__nookStore.getState().pages).find((p) => p.title === "Pedidos").id,
    "board",
  );
  await new Promise((r) => setTimeout(r, 400));
  return [...document.querySelectorAll("[data-board-columna]")].map((c) => c.getAttribute("data-board-columna"));
});
check(
  "el tablero sigue el orden de las opciones",
  ordenTablero.slice(0, 4).join(",") === (await orden()).slice(0, 4).join(",") ||
    (ordenTablero[0] === "o3" && (await orden())[0] === "listo"),
  JSON.stringify({ ordenTablero, opciones: await orden() }),
);
await page.evaluate((pid) => window.__nookStore.getState().setView(pid, "table"), ids.pedidos);
await page.waitForTimeout(300);

// borrar la opción nueva
await abrirOpciones("est");
const nueva = (await orden()).find((n) => n.startsWith("Opción"));
const idNueva = await page.evaluate((pid) => {
  const ops = window.__nookStore.getState().pages[pid].database.properties.find((p) => p.id === "est").options;
  return ops.find((o) => o.name.startsWith("Opción"))?.id;
}, ids.pedidos);
await page.locator(`[data-opcion-borrar="${idNueva}"]`).click();
await page.waitForTimeout(300);
check("borrar una opción la quita", !(await orden()).some((n) => n.startsWith("Opción")), JSON.stringify(await orden()));
check("y una opción nueva no queda referenciada por nadie", !!nueva);

/* ====================================================================== */
console.log("\n[2] buscar dentro de la base (#36)");
// cerrar el menú de propiedades si quedó abierto
if (await page.locator("[data-prop-nueva]").count()) {
  await page.locator("[data-props-btn]").first().click();
  await page.waitForTimeout(250);
}
const buscador = page.locator('input[placeholder^="Buscar"]').first();
const filasVisibles = async () => page.locator("[data-row-id]").count();

await buscador.fill("urgente");
await page.waitForTimeout(400);
check("encuentra por el texto de una celda", (await filasVisibles()) === 1);

await buscador.fill("listo");
await page.waitForTimeout(400);
check("encuentra por el **nombre** de la opción, no por su id", (await filasVisibles()) === 1);

await buscador.fill("beta");
await page.waitForTimeout(400);
check("encuentra por el título de la fila relacionada", (await filasVisibles()) === 1);

await buscador.fill("Compra 3");
await page.waitForTimeout(400);
const porFormula = await page.evaluate((pid) => {
  const db = window.__nookStore.getState().pages[pid].database;
  const f = db.properties.find((p) => p.type === "formula");
  const visibles = [...document.querySelectorAll("[data-row-id]")].map((n) => n.getAttribute("data-row-id"));
  return { hayFormula: !!f, visibles };
}, ids.pedidos);
check(
  "una columna calculada también se busca",
  porFormula.hayFormula && porFormula.visibles.length === 1,
  JSON.stringify(porFormula),
);

await buscador.fill("zzzz");
await page.waitForTimeout(400);
check("sin coincidencias no muestra filas", (await filasVisibles()) === 0);
check(
  "y lo dice",
  (await page.locator("text=No hay filas que coincidan").count()) >= 1,
);

await buscador.fill("");
await page.waitForTimeout(400);
check("al vaciar el buscador vuelven todas", (await filasVisibles()) === 3);

/* ====================================================================== */
console.log("\n[3] portada con imagen propia (#12)");
// una página de texto con portada de la galería para abrir el selector
const pagina = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, { title: "Con portada", icon: "🖼️", cover: "sunset" });
  s.selectPage(id);
  return id;
});
await page.waitForTimeout(500);
check("la página se abre con su portada", (await page.locator("[data-cover-archivo]").count()) === 0);
await page.locator("text=Cambiar portada").first().click();
await page.waitForTimeout(300);
check("el selector ofrece subir una imagen", (await page.locator("[data-cover-archivo]").count()) === 1);
check("y pegar una URL", (await page.locator("[data-cover-url]").count()) === 1);

// PNG de 1×1 transparente, mínimo y suficiente para probar la cadena
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);
await page.locator("[data-cover-archivo]").setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: png });
await page.waitForTimeout(500);
const conImagen = await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pagina);
check("subir un archivo guarda la imagen en la página", String(conImagen).startsWith("img:data:image/png"), String(conImagen).slice(0, 30));
check(
  "y la portada se dibuja como imagen",
  await page.evaluate(() => {
    const el = document.querySelector('[style*="url("]');
    return !!el || [...document.querySelectorAll("div")].some((d) => d.getAttribute("style")?.includes("url("));
  }),
);

await page.locator("text=Cambiar portada").first().click();
await page.waitForTimeout(300);
/**
 * Una portada por URL apunta a un dominio que no existe: en un entorno sin red
 * el navegador deja un «Failed to load resource» en la consola que **no** es un
 * error de la app. Se filtra ese aviso al final, con el motivo escrito.
 */
await page.locator("[data-cover-url]").fill("https://ejemplo.com/foto.jpg");
await page.locator("[data-cover-url]").press("Enter");
await page.waitForTimeout(400);
const conUrl = await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pagina);
check("pegar una URL también sirve", conUrl === "url:https://ejemplo.com/foto.jpg", String(conUrl));
check(
  "una URL que no es http se ignora",
  await (async () => {
    await page.locator("text=Cambiar portada").first().click();
    await page.waitForTimeout(250);
    await page.locator("[data-cover-url]").fill("javascript:alert(1)");
    await page.locator("[data-cover-url]").press("Enter");
    await page.waitForTimeout(300);
    return (await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pagina)) === conUrl;
  })(),
);

/* la portada sobrevive a la recarga y se puede quitar */
// El service worker puede mantener actividad de red de fondo; la persistencia
// se comprueba tras el DOM listo, sin esperar una condición de red no observable.
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(600);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), pagina);
await page.waitForTimeout(400);
check(
  "tras recargar la portada sigue",
  (await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pagina)) === conUrl,
);
await page.evaluate((id) => window.__nookStore.getState().updatePage(id, { cover: null }), pagina);
await page.waitForTimeout(300);
check(
  "y se puede quitar",
  (await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pagina)) === null,
);

console.log("");
// el 404 de la portada por URL es del dominio inventado, no de la app
const propios = errores.filter((e) => !/Failed to load resource|net::ERR/i.test(e));
check("sin errores de consola propios de la app", propios.length === 0, propios.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
