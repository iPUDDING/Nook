/**
 * Verificación de «igualar anchos» y de la primera columna fija.
 *
 * Es la idea más votada del tablero de la app de referencia: con siete
 * propiedades y anchos distintos la tabla se vuelve ilegible al desplazarla.
 * Lo que puede fallar acá:
 *
 *  1. que «Igualar anchos» no toque nada, o que deje la última columna distinta;
 *  2. que iguale también las columnas ocultas y ensanche la tabla de más;
 *  3. que no respete los topes (80–560 px) cuando el ancho de origen es absurdo;
 *  4. que el arreglo no sobreviva a la recarga;
 *  5. que la primera columna **no** quede fija al desplazar en horizontal, que es
 *     justo para lo que se pidió;
 *  6. que «Restablecer anchos» deje de funcionar después de igualar.
 *
 * Uso: node scripts/verificar-anchos.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });

const errores = [];
page.on("pageerror", (e) => errores.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector("[data-block-id]", { timeout: 20000 });

const datos = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pagina = Object.values(st.pages).find((p) => p.database && !p.trashed);
  st.patchDatabase(pagina.id, { view: "table", filter: null, ocultas: [], anchos: {} });
  st.selectPage(pagina.id);
  return { paginaId: pagina.id, props: pagina.database.properties.map((p) => ({ id: p.id, name: p.name })) };
});
await page.waitForTimeout(800);

const columnas = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("th[data-col]")].map((th) => ({
      id: th.getAttribute("data-col"),
      ancho: Math.round(th.getBoundingClientRect().width),
    })),
  );

const abrirProps = async () => {
  await page.locator("[data-props-btn]").click();
  await page.waitForTimeout(300);
};

const igualar = async () => {
  await abrirProps();
  await page.getByRole("menuitem", { name: "Igualar anchos" }).click();
  await page.waitForTimeout(500);
};

// ------------------------------------------------ 1. anchos de fábrica distintos
const inicial = await columnas();
const distintos = new Set(inicial.map((c) => c.ancho)).size;
distintos > 1
  ? ok("los anchos arrancan siendo distintos", inicial.map((c) => `${c.ancho}`).join(" / "))
  : mal("los anchos arrancan siendo distintos", JSON.stringify(inicial));

// ------------------------------------------------ 2. igualar toma el ancho de la 1.ª
await igualar();
const parejos = await columnas();
const objetivo = inicial[0].ancho;
const todosIguales = parejos.every((c) => Math.abs(c.ancho - objetivo) <= 2);
todosIguales && parejos.length === inicial.length
  ? ok("«Igualar anchos» deja todas iguales a la primera", `${parejos.length} columnas a ${objetivo} px`)
  : mal("«Igualar anchos» deja todas iguales a la primera", JSON.stringify(parejos.map((c) => c.ancho)));

// ------------------------------------------------ 3. las ocultas no se tocan
const oculta = datos.props[datos.props.length - 1];
await page.evaluate(
  ({ id, prop }) => {
    const st = window.__nookStore.getState();
    st.togglePropiedad(id, prop);
    // le ponemos un ancho propio: igualar no debe pisarlo mientras siga oculta
    st.setAnchoColumna(id, prop, 150);
  },
  { id: datos.paginaId, prop: oculta.id },
);
await page.waitForTimeout(400);
await igualar();
const anchosTrasIgualar = await page.evaluate(
  (id) => ({ ...window.__nookStore.getState().pages[id].database.anchos }),
  datos.paginaId,
);
const visiblesAhora = await columnas();
const visiblesParejos = visiblesAhora.every((c) => Math.abs(c.ancho - objetivo) <= 2);
const ocultaIntacta = anchosTrasIgualar[oculta.id] === 150 && !visiblesAhora.some((c) => c.id === oculta.id);
visiblesParejos && ocultaIntacta
  ? ok("igualar no toca las columnas ocultas", `la oculta sigue en 150 px`)
  : mal("igualar no toca las columnas ocultas", JSON.stringify({ anchosTrasIgualar, visiblesAhora }));

// ------------------------------------------------ 4. topes 80–560
const topes = await page.evaluate(
  ({ id, prop }) => {
    const st = () => window.__nookStore.getState();
    const visibles = () =>
      st()
        .pages[id].database.properties.filter((p) => p.id !== prop)
        .map((p) => st().pages[id].database.anchos?.[p.id]);
    st().igualarAnchos(id, 9999);
    const alto = visibles();
    st().igualarAnchos(id, 10);
    const bajo = visibles();
    return { alto, bajo, oculta: st().pages[id].database.anchos?.[prop] };
  },
  { id: datos.paginaId, prop: oculta.id },
);
const topeOk =
  topes.alto.length > 0 &&
  topes.alto.every((v) => v === 560) &&
  topes.bajo.every((v) => v === 80) &&
  topes.oculta === 150;
topeOk
  ? ok("igualar respeta los topes de 80–560 px", "9999 → 560 · 10 → 80 · la oculta sigue en 150")
  : mal("igualar respeta los topes de 80–560 px", JSON.stringify(topes));

// ------------------------------------------------ 5. «Restablecer anchos» sigue vivo
await abrirProps();
await page.getByRole("menuitem", { name: "Restablecer anchos" }).click();
await page.waitForTimeout(500);
const restablecido = await columnas();
new Set(restablecido.map((c) => c.ancho)).size > 1
  ? ok("«Restablecer anchos» vuelve a los de fábrica", restablecido.map((c) => c.ancho).join(" / "))
  : mal("«Restablecer anchos» vuelve a los de fábrica", JSON.stringify(restablecido));

// ------------------------------------------------ 6. sobrevive a la recarga
await igualar();
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("th[data-col]", { timeout: 20000 });
await page.waitForTimeout(600);
const trasRecarga = await columnas();
new Set(trasRecarga.map((c) => c.ancho)).size === 1
  ? ok("los anchos igualados sobreviven a la recarga", `${trasRecarga[0]?.ancho} px`)
  : mal("los anchos igualados sobreviven a la recarga", JSON.stringify(trasRecarga.map((c) => c.ancho)));

// ------------------------------------------------ 7. primera columna fija
const fija = await page.evaluate(() => {
  const th = document.querySelector("th[data-col]");
  const td = document.querySelector("td[data-col]");
  return {
    th: th ? getComputedStyle(th).position : null,
    td: td ? getComputedStyle(td).position : null,
    left: th ? getComputedStyle(th).left : null,
  };
});

const desplazamiento = await page.evaluate(async () => {
  const th = document.querySelector("th[data-col]");
  const contenedor = th?.closest(".overflow-x-auto");
  if (!contenedor) return null;
  const otra = document.querySelectorAll("th[data-col]")[1];
  const antes = { fija: th.getBoundingClientRect().left, otra: otra.getBoundingClientRect().left };
  contenedor.scrollLeft = 120;
  await new Promise((r) => setTimeout(r, 250));
  const despues = { fija: th.getBoundingClientRect().left, otra: otra.getBoundingClientRect().left };
  const scroll = contenedor.scrollLeft;
  contenedor.scrollLeft = 0;
  return { antes, despues, scroll };
});

const fijoSigue = desplazamiento && Math.abs(desplazamiento.despues.fija - desplazamiento.antes.fija) <= 1;
const otraSeMueve = desplazamiento && desplazamiento.despues.otra < desplazamiento.antes.otra - 50;
if (fija.th === "sticky" && fija.td === "sticky" && fijoSigue && otraSeMueve) {
  ok(
    "la primera columna queda fija al desplazar",
    `columna 1 en ${Math.round(desplazamiento.despues.fija)} px con scroll ${desplazamiento.scroll} px`,
  );
} else {
  mal("la primera columna queda fija al desplazar", JSON.stringify({ fija, desplazamiento }));
}

// ------------------------------------------------ 8. sin errores
errores.length === 0 ? ok("sin errores de consola") : mal("sin errores de consola", errores.slice(0, 3).join(" | "));

await browser.close();

for (const r of res) console.log((r.ok ? "  ok  " : " FALLA") + "  " + r.n + (r.d ? `  ·  ${r.d}` : ""));
const fallas = res.filter((r) => !r.ok);
console.log(`\n${res.length - fallas.length}/${res.length} comprobaciones`);
process.exit(fallas.length ? 1 : 0);
