/**
 * Suite de la ola 23 — subgrupos y agrupar por fecha (informe #34).
 *
 * Dos cosas que faltaban del agrupado:
 *
 *  1. **Fecha**: una fecha no tiene opciones, así que el agrupado sólo sabía
 *     partir por estados y selecciones. Ahora parte por tramos —día, semana,
 *     mes, año— y los nombra («noviembre 2026», «semana del 23 nov»).
 *  2. **Subagrupar**: un segundo nivel dentro de cada sección. Las claves del
 *     segundo nivel se guardan con el id de su propiedad delante para que plegar
 *     un «noviembre» no pliegue el otro.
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
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
await page.goto(BASE, { waitUntil: "networkidle" });

/**
 * Cinco pedidos: septiembre, dos de noviembre (uno de ellos en la semana del 23),
 * diciembre y uno sin fecha. Dos estados repetidos para que el subgrupo tenga
 * algo que mostrar.
 */
const base = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const id = s.createPage(null, {
    title: "Pedidos del mes",
    icon: "📦",
    database: {
      properties: [
        { id: "title", name: "Pedido", type: "title" },
        {
          id: "est",
          name: "Estado",
          type: "status",
          options: [
            { id: "o1", name: "facturado", color: "green" },
            { id: "o2", name: "a facturar", color: "orange" },
            { id: "o3", name: "enviado", color: "blue" },
          ],
        },
        { id: "ven", name: "Vence", type: "date" },
        { id: "imp", name: "Importe", type: "number", numberFormat: "moneda" },
      ],
      rows: [
        { id: "r1", cells: { title: "Alfa SA", est: "o1", ven: "2026-09-14", imp: 288000 } },
        { id: "r2", cells: { title: "Beta SRL", est: "o2", ven: "2026-11-03", imp: 640000 } },
        { id: "r3", cells: { title: "Gamma", est: "o1", ven: "2026-11-25", imp: 54000 } },
        { id: "r4", cells: { title: "Delta", est: null, ven: null } },
        { id: "r5", cells: { title: "Épsilon", est: "o3", ven: "2026-12-01", imp: 12500 } },
      ],
      view: "table",
      groupBy: "",
      sorts: [],
      filter: null,
    },
  });
  s.selectPage(id);
  return id;
});
await page.waitForTimeout(400);

const claves = (atributo) =>
  page.locator(`[${atributo}]`).evaluateAll((n, a) => n.map((x) => x.getAttribute(a)), atributo);
const nombres = () => page.locator("[data-grupo-nombre]").evaluateAll((n) => n.map((x) => x.textContent));
const filas = () => page.locator("[data-row-id]").evaluateAll((n) => n.map((x) => x.getAttribute("data-row-id")));

/* ====================================================================== */
console.log("\n[1] agrupar por una fecha, por mes");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
const ofrecidas = await page.locator("[data-agrupar-prop]").evaluateAll((n) => n.map((x) => x.getAttribute("data-agrupar-prop")));
check("el menú ofrece la columna de fecha", ofrecidas.includes("ven"), JSON.stringify(ofrecidas));
check("y la de estado", ofrecidas.includes("est"));
await page.locator('[data-agrupar-prop="ven"]').click();
await page.waitForTimeout(300);

check(
  "hay un grupo por mes con filas, en orden cronológico y «sin fecha» al final",
  (await claves("data-grupo-tabla")).join(",") === "f:2026-09,f:2026-11,f:2026-12,none",
  JSON.stringify(await claves("data-grupo-tabla")),
);
check(
  "los meses se llaman por su nombre",
  (await nombres()).join("|") === "septiembre 2026|noviembre 2026|diciembre 2026|Sin fecha",
  JSON.stringify(await nombres()),
);
check(
  "las filas caen en su mes (septiembre, los dos de noviembre, diciembre, sin fecha)",
  (await filas()).join(",") === "r1,r2,r3,r5,r4",
  JSON.stringify(await filas()),
);

/* ====================================================================== */
console.log("\n[2] cambiar el tramo");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
const tramos = await page.locator("[data-granularidad]").evaluateAll((n) => n.map((x) => x.getAttribute("data-granularidad")));
check("con una fecha agrupada se ofrece el tramo", tramos.join(",") === "dia,semana,mes,anio", JSON.stringify(tramos));
check(
  "y el tramo en uso aparece marcado",
  (await page.locator('[data-granularidad="mes"]').getAttribute("aria-pressed")) === "true",
);
await page.locator('[data-granularidad="dia"]').click();
await page.waitForTimeout(300);
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
check(
  "por día hay cinco secciones (cuatro fechas distintas y sin fecha)",
  (await claves("data-grupo-tabla")).length === 5,
  JSON.stringify(await claves("data-grupo-tabla")),
);

await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator('[data-granularidad="semana"]').click();
await page.waitForTimeout(250);
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
const semanas = await nombres();
check(
  "por semana el nombre dice «semana del…»",
  semanas.filter((n) => n.startsWith("semana del")).length === 4,
  JSON.stringify(semanas),
);
check(
  "la semana empieza el lunes: el 25 de noviembre cae en la semana del 23",
  semanas.includes("semana del 23 nov"),
  JSON.stringify(semanas),
);
check(
  "y el 1 de diciembre, en la del 30 de nov",
  semanas.includes("semana del 30 nov"),
  JSON.stringify(semanas),
);

await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator('[data-granularidad="anio"]').click();
await page.waitForTimeout(250);
await page.keyboard.press("Escape");
await page.waitForTimeout(150);
check(
  "por año todo noviembre, septiembre y diciembre caen en 2026",
  (await claves("data-grupo-tabla")).join(",") === "f:2026,none",
  JSON.stringify(await claves("data-grupo-tabla")),
);
check("con dos secciones: 2026 y «sin fecha»", (await nombres()).join("|") === "2026|Sin fecha");

// volver a mes para el resto de la prueba
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator('[data-granularidad="mes"]').click();
await page.waitForTimeout(250);
await page.keyboard.press("Escape");
await page.waitForTimeout(200);

/* ====================================================================== */
console.log("\n[3] subagrupar");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
const subOfrecidas = await page
  .locator("[data-subagrupar-prop]")
  .evaluateAll((n) => n.map((x) => x.getAttribute("data-subagrupar-prop")));
check("el menú ofrece subagrupar por el estado", subOfrecidas.includes("est"), JSON.stringify(subOfrecidas));
check(
  "y no ofrece la misma propiedad del primer nivel",
  !subOfrecidas.includes("ven"),
  JSON.stringify(subOfrecidas),
);
await page.locator('[data-subagrupar-prop="est"]').click();
await page.waitForTimeout(300);

const sub = await claves("data-subgrupo-tabla");
check(
  "aparecen los subgrupos, con la propiedad en la clave",
  sub.every((k) => k.startsWith("s2:est:")),
  JSON.stringify(sub),
);
check(
  "noviembre se parte en dos: facturado y a facturar",
  sub.filter((k) => k.endsWith(":o1")).length === 2 && sub.some((k) => k.endsWith(":o2")),
  JSON.stringify(sub),
);
const nombresSub = await nombres();
check(
  "los subgrupos se muestran con el nombre de su opción",
  nombresSub.includes("facturado") && nombresSub.includes("a facturar"),
  JSON.stringify(nombresSub),
);
check(
  "el primer nivel sigue estando",
  (await claves("data-grupo-tabla")).join(",") === "f:2026-09,f:2026-11,f:2026-12,none",
  JSON.stringify(await claves("data-grupo-tabla")),
);

// plegar un subgrupo no pliega su gemelo del otro mes
const antesPlegar = (await filas()).length;
const claveSeptiembre = (await claves("data-subgrupo-tabla")).find((k) => k.startsWith("s2:est:f:2026-09"));
await page.locator(`[data-grupo-toggle="${claveSeptiembre}"]`).click();
await page.waitForTimeout(250);
const trasPlegar = await filas();
check(
  "plegar «facturado» de septiembre esconde sólo esa fila (no el de noviembre)",
  trasPlegar.length === antesPlegar - 1 && !trasPlegar.includes("r1") && trasPlegar.includes("r3"),
  `${antesPlegar} → ${trasPlegar.length} · ${JSON.stringify(trasPlegar)}`,
);
check(
  "el subgrupo se pliega de verdad (no el grupo del mes)",
  (await claves("data-grupo-tabla")).length === 4,
  JSON.stringify(await claves("data-grupo-tabla")),
);

// plegar el mes entero esconde también sus subcabeceras
await page.locator('[data-grupo-toggle="f:2026-11"]').click();
await page.waitForTimeout(250);
check(
  "plegar el mes esconde sus subgrupos",
  (await claves("data-subgrupo-tabla")).every((k) => !k.startsWith("s2:est:f:2026-11")),
  JSON.stringify(await claves("data-subgrupo-tabla")),
);
await page.locator('[data-grupo-toggle="f:2026-11"]').click();
await page.locator(`[data-grupo-toggle="${claveSeptiembre}"]`).click();
await page.waitForTimeout(250);
check("al desplegar vuelven todas las filas", (await filas()).length === antesPlegar);

/* ====================================================================== */
console.log("\n[4] el «+» de un grupo de fecha");
const nuevaId = await page.evaluate(async () => {
  const antes = new Set(
    Object.values(window.__nookStore.getState().pages).find((p) => p.title === "Pedidos del mes").database.rows.map(
      (r) => r.id,
    ),
  );
  return [...antes].length;
});
await page.locator('[data-grupo-agregar="f:2026-11"]').click();
await page.waitForTimeout(400);
const creada = await page.evaluate((pid) => {
  const db = window.__nookStore.getState().pages[pid].database;
  const nueva = db.rows.find((r) => r.cells.title === "");
  return { total: db.rows.length, vence: nueva?.cells.ven ?? null };
}, base);
check("el «+» del mes crea una fila", creada.total === nuevaId + 1, JSON.stringify(creada));
check(
  "y le pone una fecha del tramo (noviembre de 2026)",
  String(creada.vence ?? "").startsWith("2026-11"),
  JSON.stringify(creada),
);

/* ====================================================================== */
console.log("\n[5] guardado y recarga");
const guardado = await page.evaluate(
  (pid) => {
    const db = window.__nookStore.getState().pages[pid].database;
    return { groupBy: db.groupBy, sub: db.subGroupBy, tramo: db.granularidadFecha };
  },
  base,
);
check(
  "la base guarda fecha + subgrupo + tramo",
  guardado.groupBy === "ven" && guardado.sub === "est" && guardado.tramo === "mes",
  JSON.stringify(guardado),
);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.evaluate((pid) => window.__nookStore.getState().selectPage(pid), base);
await page.waitForTimeout(400);
check("tras recargar sigue agrupada por mes", (await claves("data-grupo-tabla")).length === 4);
check("y con su subgrupo", (await claves("data-subgrupo-tabla")).length > 0);

/* ====================================================================== */
console.log("\n[6] quitar el subgrupo y volver al estado");
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator("[data-subagrupar-quitar]").click();
await page.waitForTimeout(300);
check("sin subagrupar no quedan subcabeceras", (await claves("data-subgrupo-tabla")).length === 0);
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
await page.locator('[data-agrupar-prop="est"]').click();
await page.waitForTimeout(300);
check(
  "agrupar por estado vuelve a las opciones",
  (await claves("data-grupo-tabla")).join(",") === "o1,o2,o3,none",
  JSON.stringify(await claves("data-grupo-tabla")),
);
await page.locator("[data-menu-agrupar-btn]").click();
await page.waitForTimeout(150);
check(
  "y no ofrece tramos (no es una fecha)",
  (await page.locator("[data-granularidad]").count()) === 0,
  String(await page.locator("[data-granularidad]").count()),
);
check(
  "al agrupar por estado tampoco hay subagrupe consigo mismo",
  !(await page
    .locator("[data-subagrupar-prop]")
    .evaluateAll((n) => n.map((x) => x.getAttribute("data-subagrupar-prop")))).includes("est"),
);
await page.keyboard.press("Escape");

/* ====================================================================== */
console.log("\n[7] el tablero con fechas");
await page.keyboard.press("Escape");
await page.evaluate(
  (pid) => {
    const s = window.__nookStore.getState();
    s.patchDatabase(pid, { groupBy: "ven", granularidadFecha: "mes" });
    s.setView(pid, "board");
  },
  base,
);
await page.waitForTimeout(500);
const colBoard = await page.locator("[data-board-columna]").evaluateAll((n) => n.map((x) => x.getAttribute("data-board-columna")));
check(
  "el tablero también agrupa por mes",
  colBoard.join(",") === "f:2026-09,f:2026-11,f:2026-12,none",
  JSON.stringify(colBoard),
);
check(
  "y reparte las tarjetas",
  (await page.locator("[data-board-card]").count()) >= 5,
  String(await page.locator("[data-board-card]").count()),
);
await page.evaluate((pid) => window.__nookStore.getState().setView(pid, "table"), base);
await page.waitForTimeout(300);

console.log("");
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
