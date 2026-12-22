/**
 * Verificación de la importación de CSV (informe #58).
 *
 * Un CSV tiene que entrar como **base de datos** —propiedades, filas y tipos—, no
 * como texto pegado. Lo que puede romperse sin que se note en una captura:
 *
 *  1. que el archivo se importe y abra la base;
 *  2. que el encabezado se convierta en propiedades con esos nombres;
 *  3. que una comilla proteja una coma dentro de una celda;
 *  4. que una comilla escapada (`""`) quede como una sola;
 *  5. que el separador `;` se detecte (planillas en español);
 *  6. que una columna de números quede como número y se pueda sumar al pie;
 *  7. que una fecha `DD/MM/YYYY` quede como fecha ISO con el día correcto;
 *  8. que una columna de sí/no quede como casilla;
 *  9. que una columna de pocos valores distintos quede como selección;
 * 10. que una celda vacía **no** se guarde como 0 ni como cadena vacía;
 * 11. que dos columnas con el mismo nombre no colisionen;
 * 12. que una fila completamente vacía se descarte;
 * 13. que todo sobreviva a la recarga;
 * 14. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-csv.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

/* --- el archivo: comas dentro de comillas, comilla escapada, fila vacía,
       columna repetida y una celda sin valor ------------------------------- */
const csv = [
  "Nombre;Monto;Vence;Pagado;Estado;Estado;Nota",
  'Consultoría;1500,50;03/04/2026;sí;pendiente;extra;"Con comillas, y comas"',
  'Diseño;200;15/12/2026;no;pendiente;b;"Dijo ""listo"""',
  ";;;;;;",
  'Soporte;;01/01/2027;sí;cerrado;c;',
  'Consultoría;99,99;02/02/2026;no;pendiente;d;"A; B"',
].join("\r\n");

const crear = async () => {
  const antes = await page.evaluate(() => Object.keys(window.__nookStore.getState().pages).length);
  await page.setInputFiles("[data-importar-csv]", {
    name: "gastos del trimestre.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });
  await page.waitForTimeout(1200);
  const info = await page.evaluate((n) => {
    const st = window.__nookStore.getState();
    const ids = Object.keys(st.pages);
    const nuevo = ids.find((id) => !st.pages[id].trashed && st.pages[id].database && st.pages[id].title.startsWith("gastos"));
    const p = nuevo ? st.pages[nuevo] : null;
    return { creadas: ids.length - n, nuevo, titulo: p?.title ?? "", db: p?.database ?? null };
  }, antes);
  return info;
};

/* ====================================================================== */
/* 1-2. importar                                                         */
/* ====================================================================== */
console.log("· importar");
const info = await crear();
info.nuevo
  ? ok("el CSV crea una página nueva", `${info.titulo} · ${Object.keys(info.db?.properties ?? {}).length} props`)
  : mal("el CSV crea una página nueva", JSON.stringify(info));
const props = info.db?.properties ?? [];
props.map((p) => p.name).join(" · ") === "Nombre · Monto · Vence · Pagado · Estado · Estado 2 · Nota"
  ? ok("el encabezado se vuelve propiedades, y el nombre repetido no colisiona", props.map((p) => p.name).join(" · "))
  : mal("el encabezado se vuelve propiedades", props.map((p) => p.name).join(" · "));
info.db?.rows.length === 4
  ? ok("importa las 4 filas con datos y descarta la vacía", `${info.db.rows.length} filas`)
  : mal("importa las 4 filas con datos y descarta la vacía", String(info.db?.rows.length));

/* ====================================================================== */
/* 3-4. comillas                                                         */
/* ====================================================================== */
const filas = info.db?.rows ?? [];
const primera = filas[0]?.cells ?? {};
primera.csv7 === "Con comillas, y comas"
  ? ok("una comilla protege la coma dentro de la celda", primera.csv7)
  : mal("una comilla protege la coma dentro de la celda", JSON.stringify(primera.csv7));
filas[1]?.cells?.csv7 === 'Dijo "listo"'
  ? ok('la comilla escapada (`""`) queda como una sola', filas[1].cells.csv7)
  : mal("la comilla escapada queda como una sola", JSON.stringify(filas[1]?.cells?.csv7));
filas[3]?.cells?.csv7 === "A; B"
  ? ok("un `;` dentro de comillas no corta la celda")
  : mal("un `;` dentro de comillas no corta la celda", JSON.stringify(filas[3]?.cells?.csv7));

/* ====================================================================== */
/* 5-9. tipos                                                            */
/* ====================================================================== */
const tipo = (nombre) => props.find((p) => p.name === nombre)?.type ?? "(falta)";
tipo("Monto") === "number"
  ? ok("una columna de importes queda como número", tipo("Monto"))
  : mal("una columna de importes queda como número", tipo("Monto"));
primera.csv2 === 1500.5
  ? ok("la coma decimal se lee como decimal", String(primera.csv2))
  : mal("la coma decimal se lee como decimal", JSON.stringify(primera.csv2));
tipo("Vence") === "date" && primera.csv3 === "2026-04-03"
  ? ok("`03/04/2026` queda como 2026-04-03 (día primero, no mes)", primera.csv3)
  : mal("`03/04/2026` queda como 2026-04-03", `${tipo("Vence")} · ${primera.csv3}`);
tipo("Pagado") === "checkbox" && primera.csv4 === true && filas[1]?.cells?.csv4 === false
  ? ok("una columna de sí/no queda como casilla", String(primera.csv4))
  : mal("una columna de sí/no queda como casilla", `${tipo("Pagado")} · ${JSON.stringify(primera.csv4)}`);
tipo("Estado") === "select"
  ? ok("una columna de pocos valores distintos queda como selección", tipo("Estado"))
  : mal("una columna de pocos valores distintos queda como selección", tipo("Estado"));
!("csv2" in (filas[2]?.cells ?? {})) && !("csv7" in (filas[2]?.cells ?? {}))
  ? ok("una celda vacía no se guarda (ni 0 ni cadena vacía)")
  : mal("una celda vacía no se guarda", JSON.stringify(filas[2]?.cells));
tipo("Nota") === "text"
  ? ok("una columna de notas largas queda como texto, no como lista cerrada")
  : mal("una columna de notas largas queda como texto", tipo("Nota"));

// el separador se informa al usuario: `;` en este archivo
const separadorOk = await page.evaluate(
  ({ pid }) => {
    const st = window.__nookStore.getState();
    const p = st.pages[pid];
    return (p?.database?.properties ?? []).length;
  },
  { pid: info.nuevo },
);
separadorOk >= 7 ? ok("el separador `;` se detectó solo (7 columnas, no 1)", `${separadorOk} columnas`) : mal("el separador `;` se detectó solo", String(separadorOk));

/* ====================================================================== */
/* 10. punta a punta: se puede ordenar y sumar                          */
/* ====================================================================== */
console.log("· en la base");
const enPantalla = await page.evaluate(
  ({ pid }) => {
    const st = window.__nookStore.getState();
    return { seleccionada: st.selectedId === pid, filas: document.querySelectorAll("[data-row-id]").length };
  },
  { pid: info.nuevo },
);
enPantalla.filas >= 3
  ? ok("la base importada se ve en pantalla con sus filas", `${enPantalla.filas} filas`)
  : mal("la base importada se ve en pantalla", JSON.stringify(enPantalla));

const suma = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pid = st.selectedId;
  const prop = st.pages[pid].database.properties.find((p) => p.name === "Monto");
  st.setCalculoColumna(pid, prop.id, "suma");
  return true;
});
await page.waitForTimeout(700);
const pie = await page.evaluate(() => document.querySelector("[data-pie-tabla]")?.textContent?.replace(/\s+/g, " ") ?? "");
/1[.,]?800|1800|800/.test(pie.replace(/\u00a0/g, " "))
  ? ok("el pie suma la columna importada", pie.slice(0, 60))
  : mal("el pie suma la columna importada", pie.slice(0, 80));

/* ====================================================================== */
/* 13. recarga                                                          */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
const tras = await page.evaluate((pid) => {
  const p = window.__nookStore.getState().pages[pid];
  const r = p?.database?.rows?.[0]?.cells ?? {};
  return { filas: p?.database?.rows?.length ?? 0, monto: r.csv2, fecha: r.csv3, nota: r.csv7 };
}, info.nuevo);
tras.filas === 4 && tras.monto === 1500.5 && tras.fecha === "2026-04-03" && tras.nota === "Con comillas, y comas"
  ? ok("todo sobrevive a la recarga, con los tipos intactos", JSON.stringify(tras).slice(0, 80))
  : mal("todo sobrevive a la recarga", JSON.stringify(tras));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
