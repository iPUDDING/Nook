/**
 * Verificación de la ola 43 — equipos/secciones (#38) y permisos por página
 * (#47), los dos en versión local y con el límite declarado en pantalla.
 *
 * Lo que se mide es lo que ve y puede hacer **el miembro activo**: la sección del
 * equipo en la barra lateral, la página que desaparece al sacar a alguien del
 * equipo, la franja de sólo lectura y el editor que deja de aceptar escritura.
 * El límite (no hay servidor que proteja el archivo) se comprueba leyendo lo que
 * la propia interfaz declara, no en un comentario del código.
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
const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
const errores = [];
page.on("console", (m) => {
  const t = m.text();
  if (m.type() === "error" && !/compute-pressure|net::ERR|Failed to load resource/.test(t)) errores.push(t);
});
page.on("pageerror", (e) => errores.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle" });

/* ---------------------------------------------------------------------- */
grupo("1) el workspace trae secciones por equipo");

const estado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return {
    equipos: st.teams.map((t) => ({ id: t.id, name: t.name, miembros: t.members.length, acceso: t.acceso })),
    yo: st.yoId,
    conEquipo: Object.values(st.pages).filter((p) => p.teamId).length,
  };
});
check("hay dos equipos en el ejemplo", estado.equipos.length === 2, JSON.stringify(estado.equipos));
check("cada equipo tiene miembros", estado.equipos.every((e) => e.miembros > 0), JSON.stringify(estado.equipos));
check("y hay páginas asignadas a un equipo", estado.conEquipo >= 3, String(estado.conEquipo));

const secciones = await page.evaluate(() =>
  [...document.querySelectorAll("[data-seccion-equipo]")].map((x) => x.getAttribute("data-seccion-equipo")),
);
check("la barra lateral dibuja una sección por equipo", secciones.includes("team-eng") && secciones.includes("team-design"), JSON.stringify(secciones));

const etiquetas = await page.evaluate(() =>
  [...document.querySelectorAll("[data-seccion-equipo]")].map((x) => (x.textContent ?? "").trim().slice(0, 40)),
);
check("con el nombre del equipo arriba", etiquetas.some((t) => /Ingeniería/.test(t)) && etiquetas.some((t) => /Diseño/.test(t)), JSON.stringify(etiquetas));

/* ---------------------------------------------------------------------- */
grupo("2) crear un equipo y meterle gente");

const nuevo = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const id = st.addTeam("Operaciones");
  return { id, teams: window.__nookStore.getState().teams.length };
});
check("el equipo nuevo queda en el estado", nuevo.id.startsWith("team_") && nuevo.teams === 3, JSON.stringify(nuevo));

await page.waitForTimeout(400);
const seccionNueva = await page.locator(`[data-seccion-equipo='${nuevo.id}']`).count();
check("y aparece en la barra lateral sin recargar", seccionNueva === 1, String(seccionNueva));

await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.alternarMiembroTeam(id, "mem-ana");
  st.renombrarTeam(id, "Operaciones y soporte");
}, nuevo.id);
await page.waitForTimeout(300);
const conGente = await page.evaluate((id) => {
  const t = window.__nookStore.getState().teams.find((x) => x.id === id);
  return { miembros: t.members, name: t.name };
}, nuevo.id);
check("agregar un miembro y renombrar se guarda", conGente.miembros.includes("mem-ana") && conGente.name === "Operaciones y soporte", JSON.stringify(conGente));

/* ---------------------------------------------------------------------- */
grupo("3) una página de equipo se esconde si no sos del equipo");

const pag = await page.evaluate((teamId) => {
  const st = window.__nookStore.getState();
  const id = st.createPage(null, { title: "Sólo para el equipo", space: "team" });
  window.__nookStore.getState().setPageTeam(id, teamId);
  // la abre el dueño, que está en el equipo
  window.__nookStore.getState().selectPage(id);
  return id;
}, nuevo.id);
await page.waitForTimeout(500);

const visibleComoDuenio = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  return {
    enBarra: !!document.querySelector(`[data-page-row='${id}']`) || document.body.innerText.includes("Sólo para el equipo"),
  };
}, pag);
check("el dueño la ve en la barra lateral", visibleComoDuenio.enBarra, JSON.stringify(visibleComoDuenio));

/** Se cambia el miembro activo a alguien que **no** está en el equipo. */
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-diego");
  window.__nookStore.getState().selectPage(Object.values(window.__nookStore.getState().pages).find((p) => p.title === "Inicio").id);
});
await page.waitForTimeout(600);

const oculta = await page.evaluate((id) => {
  const enBarra = !!document.querySelector(`[data-page-row='${id}']`);
  const texto = document.body.innerText.includes("Sólo para el equipo");
  return { enBarra, texto };
}, pag);
check("con otro miembro activo la página desaparece de la barra", !oculta.enBarra && !oculta.texto, JSON.stringify(oculta));

const desdeRuta = await page.evaluate((id) => {
  const st = window.__nookStore.getState();
  st.selectPage(id);
  return window.__nookStore.getState().selectedId;
}, pag);
await page.waitForTimeout(500);
const intento = await page.evaluate(() => ({
  titulo: document.querySelector("[data-tts-title]")?.value ?? "",
  badge: !!document.querySelector("[data-acceso-badge]"),
}));
void desdeRuta;
check(
  "y si se abre igual (por id) queda en sólo lectura, no editable",
  intento.badge === true || intento.titulo === "",
  JSON.stringify(intento),
);

/* ---------------------------------------------------------------------- */
grupo("4) «puede ver» deja la página abierta pero sin escritura");

await page.evaluate(([pageId]) => {
  const st = window.__nookStore.getState();
  st.setYo("mem-owner");
  st.setAccesoPagina(pageId, { nivel: "ver", miembros: [] });
  st.selectPage(pageId);
}, [pag]);
await page.waitForTimeout(600);

const soloVer = await page.evaluate(() => {
  const badge = document.querySelector("[data-acceso-badge]");
  const titulo = document.querySelector("[data-tts-title]");
  const contenido = document.querySelector("[data-tts-title]")?.closest("div");
  return {
    badge: !!badge,
    texto: (badge?.textContent ?? "").replace(/\s+/g, " ").trim(),
    nivel: badge?.getAttribute("data-acceso-nivel") ?? "",
    tituloSoloLectura: titulo?.readOnly ?? null,
    inert: !!contenido,
  };
});
check("aparece la franja de sólo lectura", soloVer.badge, JSON.stringify(soloVer));
check("y dice con qué nivel", soloVer.nivel === "ver" && /Puede ver/.test(soloVer.texto), JSON.stringify(soloVer));
check("el título ya no acepta escritura", soloVer.tituloSoloLectura === true, JSON.stringify(soloVer));

const escribio = await page.evaluate((pageId) => {
  const area = document.querySelector("[data-tts-title]");
  const antes = window.__nookStore.getState().pages[pageId].title;
  if (area) {
    area.value = "intento de cambio";
    area.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return { antes, despues: window.__nookStore.getState().pages[pageId].title };
}, pag);
check("escribir a la fuerza en el título no cambia nada", escribio.antes === escribio.despues, JSON.stringify(escribio));

/* ---------------------------------------------------------------------- */
grupo("5) «puede editar» vuelve a habilitar, y el equipo hereda el nivel");

await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  st.setAccesoPagina(pageId, { nivel: "editar", miembros: [] });
}, pag);
await page.waitForTimeout(500);
const editable = await page.evaluate(() => ({
  badge: !!document.querySelector("[data-acceso-badge]"),
  titulo: document.querySelector("[data-tts-title]")?.readOnly ?? null,
}));
check("sin franja y con el título escribible", !editable.badge && editable.titulo === false, JSON.stringify(editable));

await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  // se borra el acceso propio: la página vuelve a heredar del equipo (total)
  st.setAccesoPagina(pageId, null);
}, pag);
await page.waitForTimeout(400);
const heredado = await page.evaluate((pageId) => {
  const st = window.__nookStore.getState();
  return {
    acceso: st.pages[pageId].acceso ?? null,
    equipo: st.teams.find((t) => t.id === st.pages[pageId].teamId)?.acceso ?? null,
  };
}, pag);
check("sin acceso propio la página hereda el nivel del equipo", heredado.acceso === null && heredado.equipo !== null, JSON.stringify(heredado));

/* ---------------------------------------------------------------------- */
grupo("6) el modal de Compartir muestra el acceso y declara el límite");

await page.evaluate(() => window.__nookStore.getState().setUI({ shareOpen: true }));
await page.waitForTimeout(500);
const modal = await page.evaluate(() => {
  const caja = document.querySelector("[data-acceso-pagina]");
  return {
    abierto: !!caja,
    niveles: [...document.querySelectorAll("[data-acceso-nivel-opcion]")].map((x) => x.getAttribute("data-acceso-nivel-opcion")),
    miembros: [...document.querySelectorAll("[data-acceso-miembro]")].length,
    equipo: !!document.querySelector("[data-acceso-equipo]"),
    nota: (document.querySelector("[data-acceso-nota]")?.textContent ?? "").replace(/\s+/g, " ").trim(),
  };
});
check("el modal tiene el bloque de acceso", modal.abierto, JSON.stringify({ abierto: modal.abierto }));
check("con los cuatro niveles", modal.niveles.length === 4, JSON.stringify(modal.niveles));
check("los miembros del workspace y el equipo", modal.miembros >= 5 && modal.equipo, JSON.stringify({ miembros: modal.miembros, equipo: modal.equipo }));
check("y la nota que dice que no protege el archivo", /respaldo JSON/.test(modal.nota) && /sin servidor/i.test(modal.nota), modal.nota);

/* ---------------------------------------------------------------------- */
grupo("7) borrar un equipo no borra sus páginas");

const antesBorrar = await page.evaluate((teamId) => {
  const st = window.__nookStore.getState();
  return {
    paginas: Object.values(st.pages).filter((p) => p.teamId === teamId).length,
    total: Object.values(st.pages).length,
  };
}, nuevo.id);

await page.evaluate((teamId) => window.__nookStore.getState().borrarTeam(teamId), nuevo.id);
await page.waitForTimeout(500);
const despuesBorrar = await page.evaluate((teamId) => {
  const st = window.__nookStore.getState();
  return {
    paginas: Object.values(st.pages).filter((p) => p.teamId === teamId).length,
    total: Object.values(st.pages).length,
    equipos: st.teams.length,
    sinEquipo: Object.values(st.pages).some((p) => p.title === "Sólo para el equipo" && !p.teamId),
  };
}, nuevo.id);
check("el equipo desaparece", despuesBorrar.equipos === 2, String(despuesBorrar.equipos));
check("las páginas siguen ahí, sin equipo", despuesBorrar.total === antesBorrar.total && despuesBorrar.sinEquipo, JSON.stringify({ antesBorrar, despuesBorrar }));

/* ---------------------------------------------------------------------- */
grupo("8) respaldo roto: el saneador arregla equipos y accesos al recargar");

/**
 * El saneador corre al rehidratar. Se escribe un respaldo imposible en
 * `localStorage` (el mismo lugar donde persiste la app) y se recarga: es el
 * camino real de una copia restaurada, no una llamada interna.
 */
/**
 * El respaldo roto se siembra **antes** de que arranque la app (`addInitScript`),
 * porque la app vuelve a escribir su estado en `localStorage` en cuanto algo
 * cambia: escribir el respaldo con la página ya abierta lo pisa ella misma.
 */
const respaldoRoto = await page.evaluate(() => {
  const sobre = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  const estado = sobre.state ?? {};
  estado.teams = [
    { id: "team-x", name: "Roto", members: ["no-existe", "mem-ana"], acceso: "cualquiera", createdAt: 1 },
    { id: "team-x", name: "Repetido", members: [], acceso: "total", createdAt: 2 },
    { id: "", name: "", members: [] },
  ];
  estado.pages = Object.fromEntries(
    Object.entries(estado.pages ?? {}).map(([id, p]) => [
      id,
      { ...p, teamId: "team-borrado", acceso: { nivel: "ver", miembros: ["fantasma", "mem-bruno"] } },
    ]),
  );
  return JSON.stringify({ ...sobre, state: estado });
});
await page.addInitScript((crudo) => {
  localStorage.setItem("nook-workspace-v2", crudo);
}, respaldoRoto);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const saneado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return {
    equipos: st.teams.map((t) => ({ id: t.id, name: t.name, acceso: t.acceso, members: t.members })),
    conEquipoRoto: Object.values(st.pages).filter((p) => p.teamId === "team-borrado").length,
    accesos: [...new Set(Object.values(st.pages).map((p) => p.acceso?.nivel ?? "sin"))],
    fantasmas: Object.values(st.pages).filter((p) => (p.acceso?.miembros ?? []).includes("fantasma")).length,
    quedanBruno: Object.values(st.pages).filter((p) => (p.acceso?.miembros ?? []).includes("mem-bruno")).length,
  };
});
check("el equipo repetido y el vacío se descartan", saneado.equipos.length === 1 && saneado.equipos[0].id === "team-x", JSON.stringify(saneado.equipos));
check("un nivel de acceso desconocido cae en «total»", saneado.equipos[0]?.acceso === "total" && !saneado.accesos.includes("dios"), JSON.stringify(saneado.accesos));
check("el miembro inexistente se saca del equipo", !saneado.equipos[0]?.members.includes("no-existe"), JSON.stringify(saneado.equipos[0]?.members));
check("el teamId de un equipo que no existe se limpia", saneado.conEquipoRoto === 0, String(saneado.conEquipoRoto));
check(
  "los miembros fantasma del acceso se filtran y los reales quedan",
  saneado.fantasmas === 0 && saneado.quedanBruno > 0 && saneado.accesos.includes("ver"),
  JSON.stringify({ fantasmas: saneado.fantasmas, bruno: saneado.quedanBruno, accesos: saneado.accesos }),
);

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
