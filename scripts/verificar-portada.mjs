/**
 * Verificación de la ola 38 — portada: galería de degradados y patrones, imagen
 * propia, encuadre vertical (informe #12).
 *
 * Todo se mide sobre la app servida en `http://127.0.0.1:4321`. Los patrones se
 * comprueban mirando el `background` real del bloque de portada: si el SVG no se
 * armó bien, la cadena sale vacía aunque el botón exista.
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

/** Una imagen de 4×4 en data URL: portada chica y real, sin salir a la red. */
const IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='400' height='400' fill='%23a1c4fd'/%3E%3Ccircle cx='200' cy='80' r='40' fill='%23fff'/%3E%3C/svg%3E";

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle" });

const crear = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, { title: "Con portada" });
    window.__nookStore.getState().selectPage(id);
    return id;
  });
const pid = await crear();
await page.waitForTimeout(600);

const ponerPortada = (cover) =>
  page.evaluate(
    ([id, cover]) => {
      window.__nookStore.getState().updatePage(id, { cover });
    },
    [pid, cover],
  );
const fondo = () =>
  page.evaluate(() => {
    const el = document.querySelector("[data-portada]");
    return el ? getComputedStyle(el).backgroundImage : null;
  });
/** El encuadre no vive en `background-image` sino en `background-position`. */
const encuadre = () =>
  page.evaluate(() => {
    const el = document.querySelector("[data-portada]");
    return el ? getComputedStyle(el).backgroundPosition.split(" ")[1] : null;
  });

/* ---------------------------------------------------------------------- */
grupo("1) la galería");
await ponerPortada("ocean");
await page.waitForTimeout(300);
const sinSelector = await page.locator("[data-cover-galeria]").count();
check("cerrada, la galería no está en el documento", sinSelector === 0, String(sinSelector));

await page.locator("[data-portada]").hover();
await page.getByRole("button", { name: "Cambiar portada" }).click();
await page.waitForTimeout(300);
const opciones = await page.locator("[data-cover-galeria]").count();
check("abierta, hay degradados y patrones", opciones === 18, String(opciones));
const patrones = await page.locator("[data-cover-galeria='olas']").count();
check("los patrones están en la galería", patrones === 1);

/* ---------------------------------------------------------------------- */
grupo("2) patrones sin red");
await page.locator("[data-cover-galeria='olas']").click();
await page.waitForTimeout(300);
const fOlas = await fondo();
check("la portada queda con el patrón", /data:image\/svg\+xml/.test(fOlas ?? ""), String(fOlas).slice(0, 40));
check("y el SVG viaja adentro de la hoja", /%3Csvg|svg%20|<svg/i.test(fOlas ?? ""));
const guardado = await page.evaluate((id) => window.__nookStore.getState().pages[id].cover, pid);
check("el workspace guarda el id del patrón", guardado === "olas", String(guardado));

/* ---------------------------------------------------------------------- */
grupo("3) una imagen propia y su encuadre");
await ponerPortada(`img:${IMG}`);
await page.waitForTimeout(300);
const fImg = await fondo();
check("la imagen se dibuja de fondo", /data:image\/svg/.test(fImg ?? ""), String(fImg).slice(0, 40));
check("centrada por defecto", (await encuadre()) === "50%", String(await encuadre()));

await page.locator("[data-portada]").hover();
await page.getByRole("button", { name: "Cambiar portada" }).click();
await page.waitForTimeout(300);
const haySlider = await page.locator("[data-cover-pos]").count();
check("con imagen aparece el encuadre", haySlider === 1, String(haySlider));

await page.locator("[data-cover-pos]").fill("10");
await page.waitForTimeout(300);
const posArriba = await page.evaluate((id) => window.__nookStore.getState().pages[id].coverPos, pid);
check("el encuadre se guarda", posArriba === 10, String(posArriba));
check("y la portada se mueve arriba", (await encuadre()) === "10%", String(await encuadre()));

await page.locator("[data-cover-pos]").fill("90");
await page.waitForTimeout(300);
check("abajo también", (await encuadre()) === "90%", String(await encuadre()));
check("el rótulo sigue al control", (await page.locator("[data-cover-pos-valor]").innerText()).includes("90"));

/* ---------------------------------------------------------------------- */
grupo("4) el encuadre no toca los degradados");
await page.locator("[data-cover-galeria='forest']").click();
await page.waitForTimeout(300);
const fDeg = await fondo();
check("se vuelve al degradado", /linear-gradient/.test(fDeg ?? ""), String(fDeg).slice(0, 40));

await page.locator("[data-portada]").hover();
await page.getByRole("button", { name: "Cambiar portada" }).click();
await page.waitForTimeout(300);
const sliderDeg = await page.locator("[data-cover-pos]").count();
check("con degradado no hay control de encuadre", sliderDeg === 0, String(sliderDeg));

/* ---------------------------------------------------------------------- */
grupo("5) quitar la portada");
await page.getByRole("menuitem", { name: "Quitar portada" }).click();
await page.waitForTimeout(300);
const hay = await page.locator("[data-portada]").count();
check("la portada desaparece", hay === 0, String(hay));
const limpio = await page.evaluate((id) => {
  const p = window.__nookStore.getState().pages[id];
  return { cover: p.cover, pos: p.coverPos ?? null };
}, pid);
check("y queda limpia en el documento", limpio.cover === null, JSON.stringify(limpio));

/* ---------------------------------------------------------------------- */
grupo("6) saneado y persistencia");
await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.updatePage(id, { cover: "ocean" });
  // un valor fuera de rango escrito a mano no debe romper el dibujo
  st.updatePage(id, { coverPos: 480 });
}, pid);
await page.waitForTimeout(300);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
const raro = await page.evaluate((id) => window.__nookStore.getState().pages[id].coverPos, pid);
check("un encuadre imposible se acota al cargar", raro === 100, String(raro));

await ponerPortada(`img:${IMG}`);
await page.evaluate((id) => window.__nookStore.getState().updatePage(id, { coverPos: 25 }), pid);
await page.waitForTimeout(400);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.evaluate((id) => window.__nookStore.getState().selectPage(id), pid);
await page.waitForTimeout(600);
const fFinal = await fondo();
check("la portada sobrevive a la recarga", /data:image\/svg/.test(fFinal ?? ""), String(fFinal).slice(0, 40));
check("y el encuadre también", (await encuadre()) === "25%", String(await encuadre()));

check("sin errores de consola en toda la suite", errores.length === 0, errores[0] ?? "");

await b.close();
console.log(`\n${fallas.length ? "❌" : "✅"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) {
  console.log("fallaron: " + fallas.join(" · "));
  process.exit(1);
}
