/**
 * Suite de la ola 21 — defectos que la auditoría encontró en la app ya hecha.
 *
 * Tres cosas que estaban mal y que aquí se miden de punta a punta (no en el
 * módulo aislado, sino en el navegador, con el almacén real):
 *
 *  1. `numberFormat` existía como campo (`lib/csv.ts` lo escribía) y **nadie lo
 *     leía**: un importe de 48000 se veía «48000». Ahora la propiedad Número
 *     tiene formato (número / moneda / porcentaje / compacto), se elige en el
 *     menú de propiedades, se guarda y sobrevive a la recarga.
 *  2. El menú «Ordenar por» ofrecía sólo texto/número/fecha/título, así que no
 *     se podía ordenar por estado — justo lo que uno ordena en un tablero — y
 *     en cambio sí ofrecía botones y fórmulas en el filtro, que no tienen valor.
 *  3. El importador de CSV ponía `groupBy` en la **primera** columna: si el
 *     primer campo era el título o un importe, el tablero quedaba con una sola
 *     columna «sin grupo».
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

const FORMATOS_ESPERADOS = 4;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

/** base de prueba: tres números grandes para que el formato se note */
const base = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, {
    title: "Ventas del trimestre",
    icon: "💵",
    database: {
      properties: [
        { id: "title", name: "Cliente", type: "title" },
        { id: "imp", name: "Importe", type: "number" },
        { id: "est", name: "Estado", type: "status", options: [
          { id: "o1", name: "cerrado", color: "green" },
          { id: "o2", name: "abierto", color: "blue" },
        ] },
        // una acción válida: con una inventada el saneador degrada la columna a texto
        { id: "bot", name: "Abrir", type: "boton", accion: { tipo: "url", valor: "https://ejemplo.com" } },
        { id: "f", name: "Doble", type: "formula", formula: "prop(imp) * 2" },
      ],
      rows: [
        { id: "r1", cells: { title: "Alfa", imp: 48000, est: "o1" } },
        { id: "r2", cells: { title: "Beta", imp: 1250000, est: "o2" } },
        { id: "r3", cells: { title: "Gamma", imp: 1500.5, est: "o1" } },
      ],
      view: "table",
      groupBy: "est",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(id);
  return id;
});
await page.waitForTimeout(300);

/* ---------------------------------------------------------------- 1. formato */
console.log("\n[1] numberFormat se aplica de verdad");
check("la base de prueba se abrió", (await page.locator("[data-row-id]").count()) === 3);

// el menú de propiedades hay que abrirlo: los botones por columna viven dentro
await page.locator("[data-props-btn], [data-prop-menu]").first().click();
await page.waitForTimeout(200);

/**
 * Celda de una fila concreta. La tabla puede estar agrupada, así que leer «la
 * segunda celda de la tabla» es leer la fila que no es: se busca por fila.
 */
const celdaDe = (rid) => page.locator(`[data-row-id="${rid}"] [data-celda-cruda="imp"]`);
const formatoDe = (rid) => page.locator(`[data-row-id="${rid}"] [data-numero-formateado="imp"]`);
const celdaImp = celdaDe("r1");
check("la celda de número guarda el valor crudo «48000»", (await celdaImp.inputValue()) === "48000");
check(
  "sin formato elegido el número se ve tal cual (48000)",
  (await page.locator(`[data-numero-formateado="imp"]`).count()) === 0,
);

// el botón de formato sólo aparece en columnas de número
check(
  "el menú de propiedades ofrece formato en la columna Número",
  (await page.locator('[data-prop-formato="imp"]').count()) === 1,
);
check(
  "y no lo ofrece en una columna de texto ni en el título",
  (await page.locator('[data-prop-formato="title"]').count()) === 0,
);

await page.locator('[data-prop-formato="imp"]').first().click();
await page.waitForTimeout(120);
check("el panel de formatos se abre", (await page.locator('[data-formatos="imp"]').count()) === 1);
check(
  "ofrece los cuatro formatos",
  (await page.locator('[data-formatos="imp"] [data-formato]').count()) === FORMATOS_ESPERADOS,
);
await page.locator('[data-formato="moneda"]').click();
await page.waitForTimeout(200);

const textoMoneda = await formatoDe("r1").innerText();
check(
  "con «moneda» la celda muestra $ 48.000,00",
  textoMoneda.includes("48.000") && textoMoneda.includes("$"),
  textoMoneda,
);
check("y el valor crudo sigue siendo editable (48000)", (await celdaImp.inputValue()) === "48000");
check(
  "las otras filas también se formatean",
  (await formatoDe("r2").innerText()).includes("1.250.000"),
  await formatoDe("r2").innerText(),
);

const guardado = await page.evaluate(
  (id) => window.__nookStore.getState().pages[id].database.properties.find((p) => p.id === "imp").numberFormat,
  base,
);
check("el formato quedó guardado en la propiedad", guardado === "moneda", String(guardado));

// porcentaje y compacto, cambiando desde el mismo panel
await page.locator('[data-prop-formato="imp"]').first().click();
await page.locator('[data-formato="porcentaje"]').click();
await page.waitForTimeout(200);
check(
  "con «porcentaje» se ve 48.000 %",
  (await formatoDe("r1").innerText()).includes("48.000 %"),
  await formatoDe("r1").innerText(),
);
await page.locator('[data-prop-formato="imp"]').first().click();
await page.locator('[data-formato="compacto"]').click();
await page.waitForTimeout(200);
check(
  "con «compacto» 1.250.000 se abrevia (1,3 M)",
  /1,3\s*M/.test(await formatoDe("r2").innerText()),
  await formatoDe("r2").innerText(),
);
await page.locator('[data-prop-formato="imp"]').first().click();
await page.locator('[data-formato="moneda"]').click();
await page.waitForTimeout(150);

/* la recarga: el saneador no debe tirar el campo nuevo */
await page.evaluate(() => window.__nookStore.getState().flush?.());
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), base);
await page.waitForTimeout(300);
check("tras recargar, el formato sigue aplicándose", (await formatoDe("r1").innerText()).includes("$"));
const trasRecarga = await page.evaluate(
  (id) => window.__nookStore.getState().pages[id]?.database?.properties.find((p) => p.id === "imp")?.numberFormat,
  base,
);
check("el saneador conserva numberFormat", trasRecarga === "moneda", String(trasRecarga));

// un formato inventado (respaldo viejo, edición a mano) no rompe la celda:
// el saneador lo devuelve a «numero» al cargar
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.patchDatabase(id, {
    properties: st.pages[id].database.properties.map((p) => (p.id === "imp" ? { ...p, numberFormat: "dolares" } : p)),
  });
}, base);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), base);
await page.waitForTimeout(300);
check(
  "un formato desconocido se sanea a «numero»",
  (await page.evaluate(
    (id) => window.__nookStore.getState().pages[id].database.properties.find((p) => p.id === "imp").numberFormat,
    base,
  )) === "numero",
);
check(
  "y la celda vuelve a mostrar el número pelado",
  (await page.locator(`[data-numero-formateado="imp"]`).count()) === 0,
);

/* ----------------------------------------------------- 2. ordenar y filtrar */
console.log("\n[2] ordenar por estado, filtrar sin botones ni fórmulas");
await page.keyboard.press("Escape");
await page.locator("[data-menu-orden]").first().click();
await page.waitForTimeout(200);
const propsOrden = await page
  .locator("[data-ordenar-prop]")
  .evaluateAll((n) => n.map((x) => x.getAttribute("data-ordenar-prop")));
check("el menú de orden incluye el estado", propsOrden.includes("est"), JSON.stringify(propsOrden));
check("y no incluye la fórmula (no tiene valor guardado)", !propsOrden.includes("f"), JSON.stringify(propsOrden));
await page.keyboard.press("Escape");

await page.locator("[data-filtros-btn]").first().click();
await page.waitForTimeout(200);
const filtros = await page
  .locator("[data-filtro-prop]")
  .evaluateAll((n) => n.map((x) => x.getAttribute("data-filtro-prop")));
check("el filtro ofrece texto, número y estado", ["title", "imp", "est"].every((x) => filtros.includes(x)), JSON.stringify(filtros));
check("el filtro ya no ofrece el botón", !filtros.includes("bot"), JSON.stringify(filtros));
check("el filtro ya no ofrece la fórmula", !filtros.includes("f"), JSON.stringify(filtros));
check("ofrece 3 columnas filtrables de 5", filtros.length === 3, JSON.stringify(filtros));
await page.keyboard.press("Escape");

/* -------------------------------------------------- 3. groupBy del importador */
console.log("\n[3] el CSV agrupa por una columna que sirve");
/* por la ruta real: el input de archivo de la barra lateral */
const csvTexto = "Cliente;Importe;Estado\nAlfa;48000;cerrado\nBeta;1200;abierto\nGamma;900;cerrado";
await page.keyboard.press("Escape");
const importada = await page.evaluate(
  async (texto) => {
    const antes = new Set(Object.keys(window.__nookStore.getState().pages));
    const input = document.querySelector("[data-importar-csv]");
    if (!input) return { error: "no hay input de CSV" };
    const dt = new DataTransfer();
    dt.items.add(new File([texto], "ventas.csv", { type: "text/csv" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const nuevo = Object.keys(window.__nookStore.getState().pages).find((k) => !antes.has(k));
      if (nuevo) return { id: nuevo };
    }
    return { error: "no se creó la página" };
  },
  csvTexto,
);
check("el CSV se importó y creó una base", !!importada.id, JSON.stringify(importada));

if (importada.id) {
  const info = await page.evaluate((id) => {
    const p = window.__nookStore.getState().pages[id];
    const gb = p.database.groupBy;
    const prop = p.database.properties.find((x) => x.id === gb);
    return { groupBy: gb, tipo: prop?.type, nombre: prop?.name, columnas: p.database.properties.map((x) => x.type) };
  }, importada.id);
  // el conversor de CSV deduce «selección» para una columna de texto con pocos
  // valores repetidos; las dos son agrupables
  check(
    "la base importada tiene una columna de selección/estado",
    info.columnas.includes("status") || info.columnas.includes("select"),
    JSON.stringify(info.columnas),
  );
  check("groupBy NO apunta a la primera columna (el título)", info.groupBy !== "title", String(info.groupBy));
  check(
    "groupBy apunta a esa columna (no a un número ni a la fecha)",
    info.tipo === "status" || info.tipo === "select",
    JSON.stringify(info),
  );

  await page.evaluate((id) => {
    const s = window.__nookStore.getState();
    s.selectPage(id);
    s.setView(id, "board");
  }, importada.id);
  await page.waitForTimeout(500);
  const tarjetas = await page.locator("[data-board-card]").count();
  check("el tablero del import muestra las 3 filas como tarjetas", tarjetas === 3, String(tarjetas));
  const columnas = await page.locator("[data-board-columna]").count();
  check("y muestra 2 columnas de grupo (cerrado / abierto)", columnas === 2, String(columnas));
  const nombres = await page.locator("[data-board-grupo]").evaluateAll((n) => n.map((x) => x.textContent));
  check(
    "con los nombres de estado del CSV",
    nombres.some((n) => n.startsWith("cerrado")) && nombres.some((n) => n.startsWith("abierto")),
    JSON.stringify(nombres),
  );
  const porColumna = await page.evaluate(() =>
    [...document.querySelectorAll("[data-board-columna]")].map((c) => c.querySelectorAll("[data-board-card]").length),
  );
  check("el reparto es 2 + 1", porColumna.sort().join(",") === "1,2", JSON.stringify(porColumna));
}

/* ------------------------------------------- 4. la configuración es medible */
console.log("\n[4] la configuración se puede encontrar y recorrer");
await page.keyboard.press("Escape");
await page.evaluate(() => window.__nookStore.getState().setUI({ settingsOpen: true }));
await page.waitForTimeout(300);
check("el diálogo de configuración se identifica", (await page.locator("[data-settings]").count()) === 1);
check(
  "y lleva el nombre de la pantalla en aria-label",
  (await page.locator("[data-settings]").getAttribute("aria-label")) === "Configuración",
);
const tabs = await page.locator("[data-ajustes-tab]").evaluateAll((n) => n.map((x) => x.getAttribute("data-ajustes-tab")));
check("sus pestañas son localizables", tabs.length === 7, JSON.stringify(tabs));
await page.locator('[data-ajustes-tab="Lectura"]').click();
await page.waitForTimeout(200);
check(
  "al cambiar de pestaña el diálogo lo refleja",
  (await page.locator("[data-settings]").getAttribute("data-ajustes-activa")) === "Lectura",
  await page.locator("[data-settings]").getAttribute("data-ajustes-activa"),
);
await page.evaluate(() => window.__nookStore.getState().setUI({ settingsOpen: false }));

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
