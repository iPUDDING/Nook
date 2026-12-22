/**
 * Verificación de la «wiki con verificación» (informe #39): el tilde azul de las
 * páginas verificadas, con responsable y vencimiento.
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que una página sin verificar ofrezca verificarla y no muestre tilde;
 *  2. que elegir un responsable guarde quién y cuándo en la página;
 *  3. que el vencimiento elegido se guarde y se muestre;
 *  4. que el tilde azul aparezca también en el árbol del sidebar;
 *  5. que todo sobreviva a la recarga;
 *  6. que una verificación vencida se muestre en ámbar con su aviso (sin
 *     desverificarse sola: la marca es un hecho, no un permiso);
 *  7. que quitar la verificación limpie página, chip y árbol;
 *  8. que el saneador descarte una verificación con fecha imposible o sin dueño;
 *  9. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-wiki.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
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
    title: "Manual de operaciones",
    blocks: [
      { id: "w1", type: "h1", html: "Cómo se despliega", indent: 0 },
      { id: "w2", type: "paragraph", html: "Un paso a paso que conviene revisar cada tanto.", indent: 0 },
    ],
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(800);

const verDe = (id) =>
  page.evaluate((pid) => {
    const p = window.__nookStore.getState().pages[pid];
    return p?.verificado ?? null;
  }, id);

const hoy = await page.evaluate(() => {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
});

/* ====================================================================== */
/* 1. sin verificar                                                      */
/* ====================================================================== */
console.log("· sin verificar");
const inicial = await page.evaluate((id) => ({
  boton: !!document.querySelector(`[data-verificar-pagina="${id}"]`),
  chip: !!document.querySelector(`[data-verificacion-pagina="${id}"]`),
  tilde: !!document.querySelector(`[data-page-verificada="${id}"]`),
}), pagina);
inicial.boton && !inicial.chip && !inicial.tilde
  ? ok("una página sin verificar ofrece verificarla y no muestra tilde")
  : mal("una página sin verificar ofrece verificarla y no muestra tilde", JSON.stringify(inicial));

/* ====================================================================== */
/* 2-3. verificar con responsable y vencimiento                          */
/* ====================================================================== */
console.log("· verificar");
await page.locator(`[data-verificar-pagina="${pagina}"]`).click();
await page.waitForTimeout(300);
await page.locator('[data-validez="90"]').click();
await page.waitForTimeout(250);
await page.locator('[data-verificar-persona="p1"]').click();
await page.waitForTimeout(600);

const ver = await verDe(pagina);
ver?.personaId === "p1" && ver?.fecha === hoy
  ? ok("verificar guarda quién y cuándo en la página", `${ver.personaId} · ${ver.fecha}`)
  : mal("verificar guarda quién y cuándo en la página", JSON.stringify(ver));

const dias = ver?.vence
  ? Math.round((new Date(`${ver.vence}T00:00:00`) - new Date(`${hoy}T00:00:00`)) / 86400000)
  : null;
dias === 90
  ? ok("el vencimiento elegido se guarda a 90 días", String(ver.vence))
  : mal("el vencimiento elegido se guarda a 90 días", `${ver?.vence} (${dias} días)`);

const chip = await page.evaluate((id) => {
  const n = document.querySelector(`[data-verificacion-pagina="${id}"]`);
  return n ? { texto: (n.textContent ?? "").trim(), vencida: n.hasAttribute("data-vencida") } : null;
}, pagina);
/Ana Duarte/.test(chip?.texto ?? "") && chip?.vencida === false
  ? ok("el chip muestra el responsable y no está vencido", chip.texto.slice(0, 60))
  : mal("el chip muestra el responsable y no está vencido", JSON.stringify(chip));
/vence el \d{4}-\d{2}-\d{2}/.test(chip?.texto ?? "")
  ? ok("el chip dice hasta cuándo vale", chip.texto.slice(0, 70))
  : mal("el chip dice hasta cuándo vale", chip?.texto ?? "");

/* ====================================================================== */
/* 4. tilde azul en el árbol                                             */
/* ====================================================================== */
console.log("· árbol");
const tilde = await page.evaluate((id) => {
  const n = document.querySelector(`[data-page-verificada="${id}"]`);
  return n ? { color: getComputedStyle(n).color, vencida: n.hasAttribute("data-vencida") } : null;
}, pagina);
tilde?.color === "rgb(35, 131, 226)" && tilde?.vencida === false
  ? ok("el árbol del sidebar muestra el tilde azul", tilde.color)
  : mal("el árbol del sidebar muestra el tilde azul", JSON.stringify(tilde));

/* ====================================================================== */
/* 5. sobrevive a la recarga                                             */
/* ====================================================================== */
console.log("· recarga");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const trasRecargar = await verDe(pagina);
trasRecargar?.personaId === "p1" && trasRecargar?.vence === ver?.vence
  ? ok("la verificación sobrevive a la recarga", `${trasRecargar.fecha} → ${trasRecargar.vence}`)
  : mal("la verificación sobrevive a la recarga", JSON.stringify(trasRecargar));
const chipTras = await page.evaluate((id) => !!document.querySelector(`[data-verificacion-pagina="${id}"]`), pagina);
chipTras ? ok("el chip se vuelve a dibujar tras la recarga") : mal("el chip se vuelve a dibujar tras la recarga");

/* ====================================================================== */
/* 6. verificación vencida                                               */
/* ====================================================================== */
console.log("· vencida");
const otra = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Procedimiento viejo",
    blocks: [{ id: "v1", type: "paragraph", html: "Se revisaba cada año.", indent: 0 }],
    verificado: { personaId: "p2", fecha: "2024-01-10", vence: "2025-01-10" },
  });
  st.selectPage(id);
  return id;
});
await page.waitForTimeout(800);
const vencida = await page.evaluate((id) => {
  const chip = document.querySelector(`[data-verificacion-pagina="${id}"]`);
  const tilde = document.querySelector(`[data-page-verificada="${id}"]`);
  return {
    texto: (chip?.textContent ?? "").trim(),
    marcada: chip?.hasAttribute("data-vencida") ?? null,
    aviso: !!document.querySelector("[data-verificacion-aviso]"),
    colorTilde: tilde ? getComputedStyle(tilde).color : null,
  };
}, otra);
vencida.marcada === true && /vencida el 2025-01-10/.test(vencida.texto)
  ? ok("una verificación vencida avisa en el chip", vencida.texto.slice(0, 60))
  : mal("una verificación vencida avisa en el chip", JSON.stringify(vencida));
vencida.colorTilde === "rgb(192, 138, 42)"
  ? ok("en el árbol el tilde vencido deja de ser azul", vencida.colorTilde)
  : mal("en el árbol el tilde vencido deja de ser azul", String(vencida.colorTilde));
vencida.aviso ? ok("junto al chip vencido hay un aviso de revisión") : mal("junto al chip vencido hay un aviso de revisión");
const sigueVencida = await verDe(otra);
sigueVencida?.vence === "2025-01-10"
  ? ok("vencida no es borrada: la marca es un hecho, no un permiso")
  : mal("vencida no es borrada: la marca es un hecho, no un permiso", JSON.stringify(sigueVencida));

/* ====================================================================== */
/* 7. quitar la verificación                                             */
/* ====================================================================== */
console.log("· quitar");
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), pagina);
await page.waitForTimeout(600);
await page.locator(`[data-verificacion-pagina="${pagina}"]`).click();
await page.waitForTimeout(300);
await page.locator("[data-verificacion-quitar]").click();
await page.waitForTimeout(600);
const quitada = await page.evaluate((id) => ({
  ver: window.__nookStore.getState().pages[id].verificado ?? null,
  chip: !!document.querySelector(`[data-verificacion-pagina="${id}"]`),
  boton: !!document.querySelector(`[data-verificar-pagina="${id}"]`),
  tilde: !!document.querySelector(`[data-page-verificada="${id}"]`),
}), pagina);
quitada.ver === null && !quitada.chip && quitada.boton && !quitada.tilde
  ? ok("quitar la verificación limpia página, chip y árbol")
  : mal("quitar la verificación limpia página, chip y árbol", JSON.stringify(quitada));

/* ====================================================================== */
/* 8. saneado                                                            */
/* ====================================================================== */
console.log("· saneado");
const saneado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, {
    title: "Con datos rotos",
    blocks: [{ id: "s1", type: "paragraph", html: "", indent: 0 }],
    verificado: { personaId: "p1", fecha: "2026-13-45", vence: "2025-01-10" },
  });
  const id2 = st.createPage(null, {
    title: "Sin responsable",
    blocks: [{ id: "s2", type: "paragraph", html: "", indent: 0 }],
    verificado: { personaId: "", fecha: new Date().toISOString().slice(0, 10) },
  });
  return { rota: id, sinDueno: id2 };
});
await page.waitForTimeout(700);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1400);
const limpio = await page.evaluate(({ rota, sinDueno }) => {
  const st = window.__nookStore.getState();
  return {
    rota: st.pages[rota]?.verificado ?? null,
    sinDueno: st.pages[sinDueno]?.verificado ?? null,
  };
}, saneado);
limpio.rota === null
  ? ok("una fecha imposible descarta la verificación al cargar")
  : mal("una fecha imposible descarta la verificación al cargar", JSON.stringify(limpio.rota));
limpio.sinDueno === null
  ? ok("una verificación sin responsable se descarta al cargar")
  : mal("una verificación sin responsable se descarta al cargar", JSON.stringify(limpio.sinDueno));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
