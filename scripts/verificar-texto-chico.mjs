/**
 * Verificación de «texto pequeño» por página (informe #8, la mitad que faltaba
 * después de serif/mono).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que por defecto la página use el tamaño normal;
 *  2. que el atajo ⌘⇧. lo active y el cuerpo se encoja de verdad;
 *  3. que los **títulos** también se encojan (en `rem` no lo hacían);
 *  4. que se guarde con la página y sobreviva a la recarga;
 *  5. que el menú «Más → Texto pequeño» lo active y muestre el tilde;
 *  6. que sea **por página**: la otra página no cambia;
 *  7. que en modo lectura también aplique;
 *  8. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-texto-chico.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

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

const { chica, grande } = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const chica = st.createPage(null, {
    title: "Texto pequeño",
    blocks: [
      { id: "b1", type: "h1", html: "Un título", indent: 0 },
      { id: "b2", type: "paragraph", html: "Un párrafo cualquiera para medir.", indent: 0 },
    ],
  });
  const grande = st.createPage(null, {
    title: "Texto normal",
    blocks: [{ id: "b1", type: "paragraph", html: "Otro párrafo para comparar.", indent: 0 }],
  });
  st.selectPage(chica);
  return { chica, grande };
});
await page.waitForTimeout(600);

/** Tamaño en px del cuerpo del editor y de un encabezado. */
const medidas = () =>
  page.evaluate(() => {
    const cuerpo = document.querySelector(".editor-body");
    // primer y último bloque editables: el encabezado y el párrafo de la página
    const bloques = [...document.querySelectorAll(".editor-body [contenteditable]")];
    const h1 = bloques[0] ?? null;
    const parrafo = bloques[bloques.length - 1] ?? null;
    const px = (el) => (el ? Math.round(parseFloat(getComputedStyle(el).fontSize) * 100) / 100 : null);
    return {
      cuerpo: px(cuerpo),
      h1: px(h1),
      parrafo: px(parrafo),
      marca: document.querySelector("[data-texto-chico]")?.getAttribute("data-texto-chico") ?? null,
    };
  });

/* ====================================================================== */
/* 1. por defecto, normal                                                */
/* ====================================================================== */
console.log("· por defecto");
const normal = await medidas();
normal.cuerpo === 16 && normal.marca === null
  ? ok("una página nueva usa el tamaño normal", `${normal.cuerpo}px`)
  : mal("una página nueva usa el tamaño normal", JSON.stringify(normal));

/* ====================================================================== */
/* 2-3. atajo ⌘⇧. y encogido real                                        */
/* ====================================================================== */
console.log("· atajo");
await page.locator("body").click({ position: { x: 900, y: 600 } });
await page.keyboard.press("Control+Shift+Period");
await page.waitForTimeout(600);
const chico = await medidas();
chico.marca === "true" && chico.cuerpo < normal.cuerpo && chico.parrafo < normal.parrafo
  ? ok("⌘⇧. activa el texto pequeño y el cuerpo se encoje", `${normal.parrafo}px → ${chico.parrafo}px`)
  : mal("⌘⇧. activa el texto pequeño y el cuerpo se encoje", JSON.stringify(chico));

chico.h1 < normal.h1
  ? ok("los títulos también se encojen", `${normal.h1}px → ${chico.h1}px`)
  : mal("los títulos también se encojen", `${normal.h1}px → ${chico.h1}px`);

/* ====================================================================== */
/* 4. se guarda con la página                                            */
/* ====================================================================== */
console.log("· persistencia");
const guardado = await page.evaluate((id) => window.__nookStore.getState().pages[id].textoChico, chica);
guardado === true ? ok("la preferencia se guarda en la página") : mal("la preferencia se guarda en la página", String(guardado));

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);
const trasRecargar = await medidas();
trasRecargar.marca === "true" && trasRecargar.parrafo < 16
  ? ok("sobrevive a la recarga", `${trasRecargar.parrafo}px`)
  : mal("sobrevive a la recarga", JSON.stringify(trasRecargar));

/* ====================================================================== */
/* 5. el menú «Más»                                                      */
/* ====================================================================== */
console.log("· menú");
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
const enMenu = await page.evaluate(() => {
  const item = document.querySelector("[data-texto-chico-toggle]");
  return item ? { texto: (item.textContent ?? "").trim(), activo: item.classList.contains("is-active") || (item.getAttribute("data-active") ?? "") !== "" } : null;
});
enMenu?.texto.includes("Texto pequeño")
  ? ok("el menú ofrece «Texto pequeño»", enMenu.texto)
  : mal("el menú ofrece «Texto pequeño»", JSON.stringify(enMenu));

// apagarlo desde el menú devuelve el tamaño normal
await page.getByRole("menuitem", { name: /Texto pequeño/i }).click();
await page.waitForTimeout(600);
const apagado = await medidas();
apagado.marca === null && apagado.parrafo === normal.parrafo
  ? ok("desde el menú también se apaga", `${apagado.parrafo}px`)
  : mal("desde el menú también se apaga", JSON.stringify(apagado));

// y volver a prenderlo para las comprobaciones que siguen
await page.getByRole("button", { name: "Más", exact: true }).click();
await page.waitForTimeout(300);
await page.getByRole("menuitem", { name: /Texto pequeño/i }).click();
await page.waitForTimeout(600);

/* ====================================================================== */
/* 6. es por página                                                      */
/* ====================================================================== */
console.log("· por página");
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), grande);
await page.waitForTimeout(700);
const otra = await medidas();
otra.marca === null && otra.parrafo === normal.parrafo
  ? ok("la otra página sigue en tamaño normal", `${otra.parrafo}px`)
  : mal("la otra página sigue en tamaño normal", JSON.stringify(otra));

/* ====================================================================== */
/* 7. modo lectura                                                       */
/* ====================================================================== */
console.log("· modo lectura");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.selectPage(id);
  st.setReading({ mode: true });
}, chica);
await page.waitForTimeout(800);
const lectura = await medidas();
lectura.marca === "true" && lectura.parrafo < 16
  ? ok("en modo lectura el texto pequeño sigue aplicando", `${lectura.parrafo}px`)
  : mal("en modo lectura el texto pequeño sigue aplicando", JSON.stringify(lectura));
await page.evaluate(() => window.__nookStore.getState().setReading({ mode: false }));

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
