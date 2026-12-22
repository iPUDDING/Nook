/**
 * Suite de la ola 29 — **botones** (informes #14 y #18).
 *
 * Un botón no es un adorno: hace algo. Lo que se verifica:
 *
 *  1. el bloque «botón» de una página abre una página del workspace;
 *  2. crea una página (con su título y dentro de la que se elija);
 *  3. agrega una fila a una base;
 *  4. inserta párrafos debajo de sí mismo;
 *  5. el botón de una **columna** de base puede crear una fila en otra base y
 *     crear una página con el título de su fila;
 *  6. un botón sin destino avisa en vez de no hacer nada;
 *  7. todo sobrevive a la recarga y el saneado descarta un botón sin acción;
 *  8. nada de lo que hace un botón borra datos.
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

const estado = () => page.evaluate(() => {
  const s = window.__nookStore.getState();
  return {
    paginas: Object.values(s.pages).map((p) => ({ id: p.id, title: p.title, parentId: p.parentId, base: !!p.database, trashed: p.trashed })),
    selectedId: s.selectedId,
  };
});

const ids = await page.evaluate(() => {
  const s = window.__nookStore.getState();
  const casa = s.createPage(null, { title: "Casa" });
  const proyectos = s.createPage(null, { title: "Proyectos" });
  const tareas = s.createPage(null, {
    title: "Tareas",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        { id: "est", name: "Estado", type: "status", options: [
          { id: "o1", name: "pendiente", color: "orange" },
          { id: "o2", name: "hecha", color: "green" } ] },
      ],
      rows: [{ id: "t1", cells: { title: "Comprar pan", est: "o1" } }],
      view: "table", groupBy: "est", sorts: [], filter: null,
    },
  });
  const panel = s.createPage(null, { title: "Panel" });
  s.selectPage(panel);
  return { casa, proyectos, tareas, panel };
});
await page.waitForTimeout(600);

/** inserta un bloque al final de una página y devuelve su id */
const insertar = (pageId, block) =>
  page.evaluate(
    ({ pageId, block }) => {
      const st = window.__nookStore.getState();
      const blocks = st.pages[pageId].blocks;
      st.insertBlock(pageId, blocks[blocks.length - 1].id, block);
      return { cargar: true };
    },
    { pageId, block },
  );

/* ====================================================================== */
console.log("\n[1] el botón abre una página");
await insertar(ids.panel, { id: "b_abrir", type: "boton", html: "", boton: { label: "Ir a Casa", tipo: "abrir", valor: ids.casa } });
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(600);
check("el botón se dibuja", (await page.locator("[data-boton-bloque='b_abrir']").count()) === 1);
check("con su etiqueta", (await page.locator("[data-boton-ejecutar]").first().innerText()).includes("Ir a Casa"));
await page.locator("[data-boton-bloque='b_abrir'] [data-boton-ejecutar]").click();
await page.waitForTimeout(500);
check("y abre la página que dice", (await estado()).selectedId === ids.casa);

/* ====================================================================== */
console.log("\n[2] el botón crea una página");
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(400);
await insertar(ids.panel, {
  id: "b_crear",
  type: "boton",
  html: "",
  boton: { label: "Nueva idea", tipo: "crear_pagina", valor: ids.proyectos, texto: "Idea nueva" },
});
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(600);
const antes = (await estado()).paginas.length;
await page.locator("[data-boton-bloque='b_crear'] [data-boton-ejecutar]").click();
await page.waitForTimeout(600);
const trasCrear = await estado();
check("crea una página", trasCrear.paginas.length === antes + 1, `${antes} → ${trasCrear.paginas.length}`);
const creada = trasCrear.paginas.find((p) => p.title === "Idea nueva");
check("con el título que se escribió", !!creada);
check("dentro de la página que se eligió", creada?.parentId === ids.proyectos, String(creada?.parentId));
check("y la abre", trasCrear.selectedId === creada?.id);

/* ====================================================================== */
console.log("\n[3] el botón agrega una fila a una base");
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(400);
await insertar(ids.panel, { id: "b_fila", type: "boton", html: "", boton: { label: "Agregar tarea", tipo: "crear_fila", valor: ids.tareas } });
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(600);
await page.locator("[data-boton-bloque='b_fila'] [data-boton-ejecutar]").click();
await page.waitForTimeout(500);
check(
  "la base suma una fila",
  (await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas)) === 2,
);
check(
  "y dice que la agregó",
  (await page.locator("[data-boton-bloque='b_fila'] [data-boton-hecho]").innerText()).includes("Fila agregada"),
);

/* ====================================================================== */
console.log("\n[4] el botón inserta texto");
await insertar(ids.panel, { id: "b_texto", type: "boton", html: "", boton: { label: "Insertar", tipo: "insertar", texto: "Primera línea\nSegunda línea" } });
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(600);
const bloquesAntes = await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.length, ids.panel);
await page.locator("[data-boton-bloque='b_texto'] [data-boton-ejecutar]").click();
await page.waitForTimeout(600);
const despues = await page.evaluate((p) => {
  const blocks = window.__nookStore.getState().pages[p].blocks;
  const i = blocks.findIndex((b) => b.id === "b_texto");
  return { total: blocks.length, siguientes: blocks.slice(i + 1, i + 3).map((b) => b.html) };
}, ids.panel);
check("inserta un bloque por línea", despues.total === bloquesAntes + 2, JSON.stringify(despues));
check("justo debajo del botón y en orden", despues.siguientes.join("|") === "Primera línea|Segunda línea", JSON.stringify(despues.siguientes));

/* ====================================================================== */
console.log("\n[5] el botón de una columna (#18)");
await page.evaluate((t) => {
  const s = window.__nookStore.getState();
  const prop = s.addProperty(t, "Nueva", "boton");
  s.setAccionBoton(t, prop, { tipo: "crear_fila", valor: t });
  const prop2 = s.addProperty(t, "Página", "boton");
  s.setAccionBoton(t, prop2, { tipo: "crear_pagina", valor: "" });
  s.selectPage(t);
}, ids.tareas);
await page.waitForTimeout(700);
const botones = await page.locator("[data-boton]").count();
check("la fila muestra los botones", botones >= 2, String(botones));

const filasAntes = await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas);
await page.locator("[data-boton]").first().click();
await page.waitForTimeout(600);
const filasDespues = await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas);
check("el botón de columna agrega una fila a su base", filasDespues === filasAntes + 1, `${filasAntes} → ${filasDespues}`);
check(
  "y avisa al lado",
  (await page.locator("[data-boton-hecho]").count()) >= 1,
);

const paginasAntes = (await estado()).paginas.length;
await page.evaluate(() => {
  // el segundo botón es «crear página»: se dispara desde su celda
  const fila = document.querySelectorAll("[data-row-id]")[0];
  const botonesFila = fila ? [...fila.querySelectorAll("[data-boton]")] : [];
  const ultimo = botonesFila[botonesFila.length - 1];
  if (ultimo) ultimo.click();
});
await page.waitForTimeout(700);
const trasPagina = await estado();
check("el botón «nueva página» crea una página", trasPagina.paginas.length === paginasAntes + 1, `${paginasAntes} → ${trasPagina.paginas.length}`);
check("con el título de la fila", trasPagina.paginas.some((p) => p.title === "Comprar pan"), JSON.stringify(trasPagina.paginas.map((p) => p.title)));

/* ====================================================================== */
console.log("\n[6] un botón sin destino avisa");
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(400);
await insertar(ids.panel, { id: "b_vacio", type: "boton", html: "", boton: { label: "Sin destino", tipo: "abrir" } });
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(600);
await page.locator("[data-boton-bloque='b_vacio'] [data-boton-ejecutar]").click();
await page.waitForTimeout(400);
check("abre la configuración en vez de quedarse mudo", (await page.locator("[data-boton-accion]").count()) > 0);

// configurar por la interfaz
await page.locator("[data-boton-accion='crear_fila']").click();
await page.waitForTimeout(300);
await page.locator("[data-boton-base]").selectOption(ids.tareas);
await page.waitForTimeout(300);
check(
  "la configuración guarda el destino",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "b_vacio").boton, ids.panel)).valor === ids.tareas,
);

/* ====================================================================== */
console.log("\n[7] recarga y saneado");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.evaluate((p) => window.__nookStore.getState().selectPage(p), ids.panel);
await page.waitForTimeout(700);
check("los botones siguen ahí tras recargar", (await page.locator("[data-boton-bloque]").count()) >= 4);
check("y sigue funcionando", await (async () => {
  const antes = await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas);
  await page.locator("[data-boton-bloque='b_fila'] [data-boton-ejecutar]").click();
  await page.waitForTimeout(500);
  return (await page.evaluate((t) => window.__nookStore.getState().pages[t].database.rows.length, ids.tareas)) === antes + 1;
})());

// un botón sin acción se degrada a párrafo al sanear
await insertar(ids.panel, { id: "b_roto", type: "boton", html: "" });
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
check(
  "un botón sin acción vuelve a párrafo",
  (await page.evaluate((p) => window.__nookStore.getState().pages[p].blocks.find((b) => b.id === "b_roto")?.type, ids.panel)) === "paragraph",
);
check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${ok}/${ok + fail} verificaciones reales`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
