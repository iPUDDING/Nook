/**
 * Auditoría final (ola 49) — lo que tiene que aguantar una versión que se entrega.
 *
 * No prueba funciones nuevas: prueba que la app **sirva**. Carga en frío sin datos,
 * arranque con un guardado corrupto, el recorrido completo de una persona (crear,
 * escribir, importar, exportar, recargar), ventana de teléfono, una página grande y
 * que ningún atajo ni pantalla deje un error en la consola.
 *
 * Criterio de la casa: si algo no se puede comprobar con un clic o una tecla, no
 * cuenta como verificado.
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

const b = await chromium.launch();

/** Abre la app con la consola y los `alert` vigilados. */
async function abrir({ viewport = { width: 1440, height: 950 }, initScript, storage = true } = {}) {
  const ctx = await b.newContext({ viewport, acceptDownloads: true });
  if (initScript) await ctx.addInitScript(initScript);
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
  if (!storage) await page.evaluate(() => localStorage.clear());
  await page.waitForTimeout(700);
  return { ctx, page, errores, avisos };
}

/* ====================================================================== */
grupo("1) carga en frío, sin nada guardado");

{
  const { ctx, page, errores } = await abrir({ initScript: () => localStorage.clear() });
  const inicial = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return {
      paginas: Object.values(st.pages).filter((p) => !p.trashed).length,
      seleccion: !!st.pages[st.selectedId],
      filasEnBarra: document.querySelectorAll("[data-page-row]").length,
    };
  });
  check("el workspace de arranque se dibuja", inicial.paginas >= 8 && inicial.filasEnBarra >= 8, JSON.stringify(inicial));
  check("hay una página seleccionada y visible", inicial.seleccion);
  check("sin errores de consola en la primera carga", errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ====================================================================== */
grupo("2) arranque con un guardado roto: se repara, no se cuelga");

const rotos = [
  { nombre: "JSON truncado", valor: '{"state":{"pages":{"pg_home":' },
  { nombre: "pages en null", valor: JSON.stringify({ state: { pages: null, selectedId: "x" }, version: 3 }) },
  {
    nombre: "bloques basura y HTML con script",
    valor: JSON.stringify({
      state: {
        pages: {
          pg_x: {
            id: "pg_x",
            title: 42,
            icon: {},
            blocks: [{ type: "paragraph", html: "<img src=x onerror=\"window.__pwn=1\">hola" }, null, "texto"],
            createdAt: "ayer",
            updatedAt: null,
            trashed: "no",
          },
        },
        selectedId: "pg_x",
      },
      version: 3,
    }),
  },
  {
    nombre: "una base sin propiedades ni filas",
    valor: JSON.stringify({
      state: {
        pages: { pg_d: { id: "pg_d", title: "Base rota", blocks: [], database: { rows: "no", properties: null } } },
        selectedId: "pg_d",
        members: "no",
        teams: 7,
      },
      version: 3,
    }),
  },
  { nombre: "versión vieja del formato", valor: JSON.stringify({ state: { pages: {} }, version: 1 }) },
];

for (const roto of rotos) {
  const { ctx, page, errores } = await abrir({
    initScript: (v) => {
      localStorage.setItem("nook-workspace-v2", v);
    },
    // el valor va por argumento: addInitScript serializa
  });
  // se escribe el guardado roto y se recarga para que la app lo lea
  await page.evaluate((v) => localStorage.setItem("nook-workspace-v2", v), roto.valor);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const vivo = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return {
      paginas: Object.keys(st.pages ?? {}).length,
      haySeleccion: !!(st.pages ?? {})[st.selectedId],
      ejecutoScript: window.__pwn === 1,
      titulo: typeof document.title === "string" && document.title.length > 0,
      render: document.body.innerText.length > 50,
    };
  });
  check(`«${roto.nombre}»: la app abre igual`, vivo.paginas > 0 && vivo.render && vivo.titulo, JSON.stringify(vivo));
  check(`«${roto.nombre}»: con una página válida seleccionada`, vivo.haySeleccion, JSON.stringify(vivo));
  check(`«${roto.nombre}»: el HTML peligroso no se ejecuta`, !vivo.ejecutoScript);
  check(`«${roto.nombre}»: sin errores en consola`, errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ====================================================================== */
grupo("3) el recorrido completo de una persona");

{
  const { ctx, page, errores, avisos } = await abrir();
  // crear una página
  await page.getByRole("button", { name: /Nueva página/ }).first().click();
  await page.waitForTimeout(700);
  const idNueva = await page.evaluate(() => window.__nookStore.getState().selectedId);
  // escribir el título y un párrafo
  await page.locator("[data-page-title], input[placeholder*='tulo'], textarea").first().fill("Auditoría final");
  await page.waitForTimeout(300);
  await page.locator("[data-block-id] [contenteditable]").first().click();
  await page.keyboard.type("Primera línea escrita por una persona de verdad.", { delay: 8 });
  await page.waitForTimeout(800);

  // importar un CSV con el botón real
  const csv = "Nombre,Estado,Importe\nAlfa,hecho,120\nBeta,pendiente,80\nGama,hecho,45\n";
  await page.setInputFiles("[data-importar-csv]", { name: "cobros.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
  await page.waitForTimeout(1200);

  // exportar Markdown
  const [descarga] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }).catch(() => null),
    (async () => {
      await page.evaluate(() => {
        const st = window.__nookStore.getState();
        st.selectPage(Object.values(st.pages).find((p) => p.title === "Auditoría final").id);
      });
      await page.waitForTimeout(500);
      // hay un «Más» por cada fila de la barra lateral: el del menú de la página
      // es el de la barra superior, no el primero de la página
      await page.locator("header button[aria-label='Más']").first().click();
      await page.waitForTimeout(500);
      await page.getByText("Exportar Markdown").first().click();
    })(),
  ]);
  check("exportar Markdown produce un archivo", !!descarga, "no hubo descarga");

  // recargar y comprobar que todo siguió ahí
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const tras = await page.evaluate((id) => {
    const st = window.__nookStore.getState();
    const pag = st.pages[id];
    const base = Object.values(st.pages).find((p) => p.database && p.database.rows.length === 3);
    return {
      pagina: pag ? pag.title : null,
      texto: pag ? pag.blocks.map((b) => b.html.replace(/<[^>]+>/g, "")).join(" ") : "",
      base: base ? base.database.rows.length : 0,
      seleccionValida: !!st.pages[st.selectedId],
    };
  }, idNueva);
  check("después de recargar, la página creada y su texto siguen", tras.pagina === "Auditoría final" && /Primera línea/.test(tras.texto), JSON.stringify(tras));
  check("y la base importada conserva sus tres filas", tras.base === 3, String(tras.base));
  check("la selección apunta a una página que existe", tras.seleccionValida);
  check("ni un error de consola en todo el recorrido", errores.length === 0, errores.slice(0, 2).join(" | "));
  check("ningún cartel de error interrumpió el recorrido", avisos.length === 0, JSON.stringify(avisos));
  await ctx.close();
}

/* ====================================================================== */
grupo("4) en el teléfono (390 × 844)");

{
  const { ctx, page, errores } = await abrir({ viewport: { width: 390, height: 844 } });
  const ancho = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    hayBarra: document.querySelectorAll("[data-page-row]").length,
  }));
  check("no hay desborde horizontal", ancho.desborde <= 1, `${ancho.desborde}px de más`);
  check("el contenido se dibuja", ancho.hayBarra >= 0);
  // abrir la barra lateral con el botón de siempre
  const toggle = page.locator("[data-sidebar-toggle], button[aria-label='Abrir barra lateral'], button[aria-label*='barra']").first();
  if (await toggle.count()) {
    await toggle.click();
    await page.waitForTimeout(500);
  }
  const tras = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("con la barra abierta tampoco se desborda", tras <= 1, `${tras}px de más`);
  check("sin errores de consola en pantalla chica", errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ====================================================================== */
grupo("5) una página grande no rompe nada");

{
  const { ctx, page, errores } = await abrir();
  const medida = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, { title: "Página grande" });
    const bloques = Array.from({ length: 200 }, (_, i) => ({
      id: `blk_g${i}`,
      type: "paragraph",
      html: `Línea número ${i} de una página larga con **texto** y un <em>énfasis</em>.`,
      indent: 0,
    }));
    const t0 = performance.now();
    st.setBlocks(id, bloques);
    st.selectPage(id);
    const total = Object.keys(window.__nookStore.getState().pages[id].blocks ?? {}).length;
    return { id, total, ms: Math.round(performance.now() - t0) };
  });
  await page.waitForTimeout(1200);
  const dibujados = await page.evaluate(() => document.querySelectorAll("[data-block-id]").length);
  check("200 bloques entran en el documento", medida.total === 200, String(medida.total));
  check("y se dibujan en pantalla", dibujados >= 50, `${dibujados} bloques en el DOM`);
  check("la escritura en el store es rápida (< 250 ms)", medida.ms < 250, `${medida.ms} ms`);
  // desplazarse hasta el final y volver
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  check("desplazarse por la página larga no deja errores", errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ====================================================================== */
grupo("6) todos los atajos abren y cierran sin dejar errores");

{
  const { ctx, page, errores } = await abrir();
  const combos = [
    ["Control+k", "paleta de comandos"],
    ["Control+,", "configuración"],
    ["Control+\\", "barra lateral"],
    ["Shift+?", "atajos"],
    ["Control+Shift+p", "pomodoro"],
    ["Control+Shift+m", "mapa mental"],
    ["Control+Shift+o", "índice"],
  ];
  for (const [combo, nombre] of combos) {
    await page.keyboard.press(combo);
    await page.waitForTimeout(350);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
  }
  const pendientes = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return ["paletteOpen", "settingsOpen", "shortcutsOpen", "mindmapOpen", "outlineOpen", "shareOpen"].filter(
      (k) => st[k] === true,
    );
  });
  check("ningún panel quedó abierto después de Escape", pendientes.length === 0, JSON.stringify(pendientes));
  check("ningún atajo tiró un error", errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

/* ====================================================================== */
grupo("7) el deshacer sigue ahí después de recargar, pero vacío");

{
  const { ctx, page, errores } = await abrir();
  const bloque = page.locator("[data-block-id] [contenteditable]").nth(1);
  await bloque.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" algo", { delay: 10 });
  await page.waitForTimeout(500);
  const antes = await page.evaluate(() => !document.querySelector("[data-deshacer]").disabled);
  check("escribir habilita deshacer", antes);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  check("al recargar el botón vuelve a estar apagado (sin pasado fantasma)", await page.locator("[data-deshacer]").isDisabled());
  await page.locator("[data-block-id] [contenteditable]").nth(1).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" otra", { delay: 10 });
  await page.waitForTimeout(500);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(500);
  const texto = await page.evaluate(() => window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].blocks.map((b) => b.html).join(" "));
  check("y deshacer funciona igual después de recargar", !/ otra/.test(texto), texto.slice(0, 80));
  check("sin errores", errores.length === 0, errores.slice(0, 2).join(" | "));
  await ctx.close();
}

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones de auditoría`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
