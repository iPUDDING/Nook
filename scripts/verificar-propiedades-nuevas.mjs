/**
 * Verificación de las propiedades nuevas de una base (informe #28, resto):
 * URL, email, teléfono, barra de progreso, verificación con responsable,
 * creado el, editado el e ID único.
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que los ocho tipos se puedan crear desde el menú de propiedades;
 *  2. que un enlace se guarde como **texto** y su `href` se arme al dibujar;
 *  3. que un `javascript:` **no** se convierta en enlace;
 *  4. que email y teléfono armen `mailto:` y `tel:` como corresponde;
 *  5. que la barra de progreso guarde 0–100, acote fuera de rango y se vea;
 *  6. que el pie de la columna sepa promediar la barra;
 *  7. que la verificación guarde quién y cuándo, y se pueda quitar;
 *  8. que filtros y orden entiendan los tipos nuevos (progreso y verificación);
 *  9. que «creado el» y «editado el» salgan de la fila y **no** de una celda;
 * 10. que el ID único sea correlativo, no se repita al borrar y aumente solo;
 * 11. que todo sobreviva a la recarga (incluido el contador del ID);
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-propiedades-nuevas.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

const ayer = Date.now() - 24 * 3600 * 1000;
const base = await page.evaluate((ayer) => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Seguimiento de tareas",
    database: {
      properties: [
        { id: "title", name: "Tarea", type: "title" },
        { id: "pur", name: "Enlace", type: "url" },
        { id: "pmail", name: "Mail", type: "email" },
        { id: "ptel", name: "Teléfono", type: "telefono" },
        { id: "pprog", name: "Avance", type: "progreso" },
        { id: "pver", name: "Verificado", type: "verificacion" },
        { id: "pcre", name: "Creado el", type: "creado" },
        { id: "pedi", name: "Editado el", type: "editado" },
        { id: "pid", name: "ID", type: "id" },
      ],
      rows: [
        { id: "f1", cells: { title: "Documentar la API" }, createdAt: ayer },
        { id: "f2", cells: { title: "Revisar permisos" }, createdAt: ayer },
        { id: "f3", cells: { title: "Publicar la guía" }, createdAt: ayer },
      ],
      view: "table",
      groupBy: "title",
      sorts: [],
      filter: null,
      idSeq: 0,
    },
  });
  st.selectPage(id);
  return id;
}, ayer);
await page.waitForTimeout(900);

/** Estado de la base en el almacén. */
const estado = () =>
  page.evaluate((id) => {
    const db = window.__nookStore.getState().pages[id].database;
    return {
      props: db.properties.map((p) => ({ id: p.id, tipo: p.type, nombre: p.name })),
      filas: db.rows.map((r) => ({ id: r.id, cells: r.cells, createdAt: r.createdAt, updatedAt: r.updatedAt ?? null })),
      idSeq: db.idSeq ?? 0,
      calculos: db.calculos ?? {},
    };
  }, base);

/* ====================================================================== */
/* 1. los tipos nuevos se ofrecen al crear una propiedad                 */
/* ====================================================================== */
console.log("· menú de tipos");
await page.getByRole("button", { name: /Propiedades/ }).first().click();
await page.waitForTimeout(300);
await page.locator("[data-prop-nueva]").click();
await page.waitForTimeout(300);
const tipos = await page.evaluate(() =>
  [...document.querySelectorAll("[data-prop-tipo] option")].map((o) => o.value),
);
["url", "email", "telefono", "progreso", "verificacion", "creado", "editado", "id"].every((t) =>
  tipos.includes(t),
)
  ? ok("el menú ofrece los ocho tipos nuevos", `${tipos.length} tipos`)
  : mal("el menú ofrece los ocho tipos nuevos", tipos.join(","));

// se crea una propiedad de verdad desde la interfaz (URL) para probar el alta
await page.locator("[data-prop-nombre]").fill("Ficha");
await page.locator("[data-prop-tipo]").selectOption("url");
await page.locator("[data-prop-crear]").click();
await page.waitForTimeout(600);
const trasCrear = await estado();
const ficha = trasCrear.props.find((p) => p.nombre === "Ficha");
ficha?.tipo === "url"
  ? ok("crear una propiedad URL desde el menú funciona", ficha.id)
  : mal("crear una propiedad URL desde el menú funciona", JSON.stringify(ficha));
await page.keyboard.press("Escape");

/* ====================================================================== */
/* 2. URL: texto guardado, href armado al dibujar                        */
/* ====================================================================== */
console.log("· enlace");
await page.locator('[data-enlace-celda="f1:pur"]').click();
await page.waitForTimeout(200);
await page.locator("[data-enlace-input]").fill("nook.app/guia");
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
const guardadoUrl = (await estado()).filas.find((f) => f.id === "f1")?.cells.pur;
const dibujadoUrl = await page.evaluate(() => {
  const a = document.querySelector('[data-enlace-celda="f1:pur"] [data-enlace]');
  return a ? {
    texto: (a.textContent ?? "").trim(),
    href: a.getAttribute("href"),
    blank: a.getAttribute("target"),
    rel: a.getAttribute("rel"),
  } : null;
});
guardadoUrl === "nook.app/guia" && !String(guardadoUrl).includes("<")
  ? ok("la celda guarda texto plano, no HTML", String(guardadoUrl))
  : mal("la celda guarda texto plano, no HTML", String(guardadoUrl));
dibujadoUrl?.href === "https://nook.app/guia" && dibujadoUrl.blank === "_blank" && /noopener/.test(dibujadoUrl.rel ?? "")
  ? ok("el `href` se arma al dibujar, sin esquema en lo guardado", `${dibujadoUrl.href} · ${dibujadoUrl.rel}`)
  : mal("el `href` se arma al dibujar, sin esquema en lo guardado", JSON.stringify(dibujadoUrl));

/* ====================================================================== */
/* 3. un `javascript:` no es un enlace                                   */
/* ====================================================================== */
console.log("· enlace peligroso");
await page.locator('[data-enlace-celda="f2:pur"]').click();
await page.waitForTimeout(200);
await page.locator("[data-enlace-input]").fill("javascript:alert(1)");
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
const peligro = await page.evaluate(() => {
  const celda = document.querySelector('[data-enlace-celda="f2:pur"]');
  return {
    enlaces: celda?.querySelectorAll("a").length ?? -1,
    texto: (celda?.textContent ?? "").trim(),
    valido: celda?.hasAttribute("data-enlace-valido") ?? null,
  };
});
peligro.enlaces === 0 && peligro.valido === false
  ? ok("un `javascript:` se muestra como texto, sin `href`", peligro.texto.slice(0, 24))
  : mal("un `javascript:` se muestra como texto, sin `href`", JSON.stringify(peligro));

/* ====================================================================== */
/* 4. email y teléfono                                                   */
/* ====================================================================== */
console.log("· email y teléfono");
await page.locator('[data-enlace-celda="f1:pmail"]').click();
await page.waitForTimeout(200);
await page.locator("[data-enlace-input]").fill("ana@nook.app");
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
await page.locator('[data-enlace-celda="f1:ptel"]').click();
await page.waitForTimeout(200);
await page.locator("[data-enlace-input]").fill("+54 11 5555-1234");
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
const enlaces = await page.evaluate(() => ({
  mail: document.querySelector('[data-enlace-celda="f1:pmail"] a')?.getAttribute("href") ?? null,
  tel: document.querySelector('[data-enlace-celda="f1:ptel"] a')?.getAttribute("href") ?? null,
}));
enlaces.mail === "mailto:ana@nook.app" && enlaces.tel === "tel:+541155551234"
  ? ok("email y teléfono arman `mailto:` y `tel:`", `${enlaces.mail} · ${enlaces.tel}`)
  : mal("email y teléfono arman `mailto:` y `tel:`", JSON.stringify(enlaces));

/* ====================================================================== */
/* 5. barra de progreso                                                  */
/* ====================================================================== */
console.log("· progreso");
await page.locator('[data-progreso-celda="f1:pprog"] [data-progreso-input]').fill("60");
await page.waitForTimeout(500);
const conProgreso = await page.evaluate(() => {
  const celda = document.querySelector('[data-progreso-celda="f1:pprog"]');
  const barra = celda?.querySelector("[data-progreso-barra]");
  const carril = barra?.parentElement ?? null;
  return {
    valor: celda?.getAttribute("data-valor") ?? null,
    ancho: barra ? Math.round(parseFloat(getComputedStyle(barra).width)) : null,
    carril: carril ? Math.round(parseFloat(getComputedStyle(carril).width)) : null,
  };
});
(await estado()).filas.find((f) => f.id === "f1")?.cells.pprog === 60 && conProgreso.valor === "60"
  ? ok("la barra guarda el número y lo refleja", conProgreso.valor)
  : mal("la barra guarda el número y lo refleja", JSON.stringify(conProgreso));
conProgreso.ancho && conProgreso.carril && Math.abs(conProgreso.ancho / conProgreso.carril - 0.6) < 0.06
  ? ok("la barra se dibuja al 60 % del ancho", `${conProgreso.ancho}/${conProgreso.carril}px`)
  : mal("la barra se dibuja al 60 % del ancho", `${conProgreso.ancho}/${conProgreso.carril}px`);

await page.locator('[data-progreso-celda="f2:pprog"] [data-progreso-input]').fill("150");
await page.waitForTimeout(500);
const acotado = (await estado()).filas.find((f) => f.id === "f2")?.cells.pprog;
acotado === 100 ? ok("un valor fuera de rango se acota a 100", String(acotado)) : mal("un valor fuera de rango se acota a 100", String(acotado));

/* ====================================================================== */
/* 6. el pie promedia la barra                                           */
/* ====================================================================== */
console.log("· pie");
await page.evaluate((id) => window.__nookStore.getState().setCalculoColumna(id, "pprog", "media"), base);
await page.waitForTimeout(600);
const pie = await page.evaluate(() => {
  const fila = document.querySelector("[data-pie-tabla]");
  return (fila?.textContent ?? "").trim();
});
pie.includes("80")
  ? ok("el pie sabe promediar la barra (60 y 100 → 80)", pie.slice(0, 40))
  : mal("el pie sabe promediar la barra (60 y 100 → 80)", pie.slice(0, 60) || "(sin pie)");

/* ====================================================================== */
/* 7. verificación con responsable                                       */
/* ====================================================================== */
console.log("· verificación");
const sinVerificar = await page.evaluate(
  () => (document.querySelector('[data-verificacion-celda="f1:pver"]')?.textContent ?? "").trim(),
);
/verificar/i.test(sinVerificar)
  ? ok("una fila sin verificar lo dice", sinVerificar)
  : mal("una fila sin verificar lo dice", sinVerificar);

await page.locator('[data-verificacion-celda="f1:pver"]').click();
await page.waitForTimeout(300);
await page.getByRole("menuitem", { name: /Ana Duarte|Diego Paz|Bruno Sosa|Caro Ferreyra|Vos/i }).first().click();
await page.waitForTimeout(500);
const verificada = (await estado()).filas.find((f) => f.id === "f1")?.cells.pver;
const dibujoVer = await page.evaluate(() => {
  const celda = document.querySelector('[data-verificacion-celda="f1:pver"]');
  return {
    texto: (celda?.textContent ?? "").trim(),
    marcada: celda?.hasAttribute("data-verificado") ?? null,
    // la fecha completa vive en el tooltip (en 150 px no entra al lado del nombre)
    pista: celda?.getAttribute("title") ?? "",
  };
});
/^[^|]+[|]\d{4}-\d{2}-\d{2}$/.test(String(verificada)) && dibujoVer.marcada === true
  ? ok("verificar guarda responsable y fecha", String(verificada))
  : mal("verificar guarda responsable y fecha", JSON.stringify({ verificada, dibujoVer }));
/Ana Duarte/.test(dibujoVer.texto) && /Verificado por Ana Duarte el \d{1,2} de \w+ de \d{4}/.test(dibujoVer.pista)
  ? ok("la celda muestra quién verificó (con la fecha en la pista)", `${dibujoVer.texto} · ${dibujoVer.pista.slice(0, 34)}`)
  : mal("la celda muestra quién verificó (con la fecha en la pista)", JSON.stringify(dibujoVer));

/* ====================================================================== */
/* 8. filtros y orden con los tipos nuevos                               */
/* ====================================================================== */
console.log("· filtros");
await page.evaluate((id) => window.__nookStore.getState().setFiltro(id, { propertyId: "pprog", op: "mayor", valor: "50" }), base);
await page.waitForTimeout(600);
const filtradas = await page.evaluate(() => document.querySelectorAll("tbody tr[data-row-id]").length);
filtradas === 2
  ? ok("filtrar por progreso «es mayor que 50» deja 2 filas", String(filtradas))
  : mal("filtrar por progreso «es mayor que 50» deja 2 filas", String(filtradas));
await page.evaluate((id) => window.__nookStore.getState().limpiarFiltros(id), base);
await page.waitForTimeout(400);

await page.evaluate((id) => window.__nookStore.getState().setFiltro(id, { propertyId: "pver", op: "marcado" }), base);
await page.waitForTimeout(600);
const verificadas = await page.evaluate(() => document.querySelectorAll("tbody tr[data-row-id]").length);
verificadas === 1
  ? ok("filtrar por «está verificado» deja 1 fila", String(verificadas))
  : mal("filtrar por «está verificado» deja 1 fila", String(verificadas));
await page.evaluate((id) => window.__nookStore.getState().limpiarFiltros(id), base);
await page.waitForTimeout(400);

// una condición con «contiene» sobre la URL
await page.evaluate((id) => window.__nookStore.getState().setFiltro(id, { propertyId: "pur", op: "contiene", valor: "nook" }), base);
await page.waitForTimeout(600);
const porTexto = await page.evaluate(() => document.querySelectorAll("tbody tr[data-row-id]").length);
porTexto === 1 ? ok("filtrar por URL «contiene nook» deja 1 fila") : mal("filtrar por URL «contiene nook» deja 1 fila", String(porTexto));
await page.evaluate((id) => window.__nookStore.getState().limpiarFiltros(id), base);
await page.waitForTimeout(400);

/* ====================================================================== */
/* 9. creado / editado el salen de la fila                               */
/* ====================================================================== */
console.log("· fechas de sistema");
const fechas = await page.evaluate(() => ({
  creado: (document.querySelector('[data-valor-celda="f1:pcre"]')?.textContent ?? "").trim(),
  editado: (document.querySelector('[data-valor-celda="f1:pedi"]')?.textContent ?? "").trim(),
}));
fechas.creado !== "—" && fechas.editado !== "—"
  ? ok("«creado el» y «editado el» muestran una fecha", `${fechas.creado} · ${fechas.editado}`)
  : mal("«creado el» y «editado el» muestran una fecha", JSON.stringify(fechas));
const celdaCreado = (await estado()).filas.find((f) => f.id === "f1")?.cells.pcre;
celdaCreado === undefined
  ? ok("la fecha de creación no ocupa una celda")
  : mal("la fecha de creación no ocupa una celda", JSON.stringify(celdaCreado));

const antesEditado = (await estado()).filas.find((f) => f.id === "f1")?.updatedAt;
await page.waitForTimeout(40);
await page.evaluate((id) => window.__nookStore.getState().updateCell(id, "f1", "title", "Documentar la API v2"), base);
await page.waitForTimeout(500);
const editada = (await estado()).filas.find((f) => f.id === "f1");
editada.updatedAt && (!antesEditado || editada.updatedAt > antesEditado)
  ? ok("editar la fila mueve «editado el»", `${antesEditado ?? "—"} → ${editada.updatedAt}`)
  : mal("editar la fila mueve «editado el»", `${antesEditado} → ${editada.updatedAt}`);
editada.createdAt === ayer
  ? ok("«creado el» no se mueve al editar")
  : mal("«creado el» no se mueve al editar", String(editada.createdAt));

/* ====================================================================== */
/* 10. ID único correlativo                                              */
/* ====================================================================== */
console.log("· ID único");
const ids = await page.evaluate(() =>
  [...document.querySelectorAll("[data-id-celda]")]
    .map((n) => (n.textContent ?? "").trim())
    .filter(Boolean),
);
const numeros = ids.map((t) => Number(t.split("-").pop()));
numeros.join(",") === "1,2,3" && ids.every((t) => /^[A-Z]{1,6}-\d+$/.test(t))
  ? ok("el ID arranca en 1, 2, 3 con prefijo del título", ids.join(" "))
  : mal("el ID arranca en 1, 2, 3 con prefijo del título", ids.join(" ") || "(sin IDs)");

const seq = (await estado()).idSeq;
seq === 3 ? ok("el contador del ID queda guardado", String(seq)) : mal("el contador del ID queda guardado", String(seq));

const nuevaFila = await page.evaluate((id) => window.__nookStore.getState().addRow(id, { title: "Cuarta" }), base);
await page.waitForTimeout(600);
const id4 = await page.evaluate((fila) => document.querySelector(`[data-id-celda="${fila}:pid"]`)?.textContent?.trim() ?? null, nuevaFila);
/-\d+$/.test(id4 ?? "") && id4?.endsWith("-4")
  ? ok("una fila nueva recibe el correlativo siguiente", String(id4))
  : mal("una fila nueva recibe el correlativo siguiente", String(id4));

await page.evaluate(({ id, fila }) => window.__nookStore.getState().deleteRow(id, fila), { id: base, fila: nuevaFila });
await page.waitForTimeout(400);
const quinta = await page.evaluate((id) => window.__nookStore.getState().addRow(id, { title: "Quinta" }), base);
await page.waitForTimeout(600);
const id5 = await page.evaluate((fila) => document.querySelector(`[data-id-celda="${fila}:pid"]`)?.textContent?.trim() ?? null, quinta);
id5?.endsWith("-5")
  ? ok("borrar una fila no hace que el próximo ID repita el número", String(id5))
  : mal("borrar una fila no hace que el próximo ID repita el número", String(id5));

/* ====================================================================== */
/* 11. sobrevive a la recarga                                            */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const tras = await estado();
const f1 = tras.filas.find((f) => f.id === "f1");
f1?.cells.pur === "nook.app/guia" && f1?.cells.pprog === 60 && /^[^|]+[|]\d{4}-\d{2}-\d{2}$/.test(String(f1?.cells.pver))
  ? ok("URL, progreso y verificación sobreviven a la recarga")
  : mal("URL, progreso y verificación sobreviven a la recarga", JSON.stringify(f1?.cells));
tras.idSeq === 5
  ? ok("el contador del ID sobrevive a la recarga", String(tras.idSeq))
  : mal("el contador del ID sobrevive a la recarga", String(tras.idSeq));
// el saneador tiene que conservar el tipo de cada columna: si perdiera «title»
// la base se quedaría sin columna de título (y sin filas con nombre)
const tiposTras = tras.props.map((p) => p.tipo);
tiposTras.includes("title") && tiposTras.includes("url") && tiposTras.includes("progreso") && tiposTras.includes("id")
  ? ok("tras la recarga cada columna conserva su tipo", tiposTras.join(","))
  : mal("tras la recarga cada columna conserva su tipo", tiposTras.join(","));
const dibujoTras = await page.evaluate(() => ({
  enlace: document.querySelector('[data-enlace-celda="f1:pur"] a')?.getAttribute("href") ?? null,
  ids: [...document.querySelectorAll("[data-id-celda]")].map((n) => (n.textContent ?? "").trim()).filter(Boolean),
}));
dibujoTras.enlace === "https://nook.app/guia" && dibujoTras.ids.length === 4
  ? ok("tras la recarga los enlaces y los IDs se siguen dibujando", dibujoTras.ids.join(" "))
  : mal("tras la recarga los enlaces y los IDs se siguen dibujando", JSON.stringify(dibujoTras));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
