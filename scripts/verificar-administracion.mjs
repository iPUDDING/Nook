/**
 * Verificación de la ola 44 — administración (#50): roles con dientes, registro
 * de auditoría y retención del historial, todo local.
 *
 * Lo que se mide: que el rol del **miembro activo** frene lo que tiene que frenar
 * (invitar, cambiar roles, sacar gente), que el registro anote quién hizo qué, y
 * que la retención elegida no pueda superar el techo del plan.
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
grupo("1) el dueño puede invitar y el registro lo anota");

const invite = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const antes = window.__nookStore.getState().auditoria.length;
  const res = window.__nookStore.getState().inviteMember({ email: "nueva@acme.dev", role: "editor" });
  const despues = window.__nookStore.getState();
  return {
    res,
    antes,
    despues: despues.auditoria.length,
    evento: despues.auditoria[0],
    miembros: despues.members.length,
  };
});
check("invitar como propietario funciona", invite.res.ok === true, JSON.stringify(invite.res));
check("y queda un evento de auditoría", invite.despues === invite.antes + 1 && invite.evento?.tipo === "miembro_invitado", JSON.stringify(invite.evento));
check("con el detalle del invitado y su rol", /nueva@acme\.dev/.test(invite.evento?.detalle ?? ""), invite.evento?.detalle);
check("firmado por el miembro activo", invite.evento?.quien === "mem-owner", String(invite.evento?.quien));

/* ---------------------------------------------------------------------- */
grupo("2) otro rol no puede administrar");

const sinPermiso = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-caro"); // comentarista
  const res = window.__nookStore.getState().inviteMember({ email: "otra@acme.dev", role: "editor" });
  const antes = window.__nookStore.getState().members.length;
  // cambiar un rol y sacar a alguien tampoco
  window.__nookStore.getState().setMemberRole("mem-diego", "admin");
  const rolDiego = window.__nookStore.getState().members.find((m) => m.id === "mem-diego")?.role;
  window.__nookStore.getState().removeMember("mem-diego");
  const sigue = window.__nookStore.getState().members.some((m) => m.id === "mem-diego");
  return {
    res,
    antes,
    despues: window.__nookStore.getState().members.length,
    rolDiego,
    sigue,
  };
});
check("como comentarista no puede invitar", sinPermiso.res.ok === false, JSON.stringify(sinPermiso.res));
check("y el mensaje dice por qué", /rol|Propietario|administrador/i.test(sinPermiso.res.error ?? ""), sinPermiso.res.error);
check("no cambia el rol de nadie", sinPermiso.rolDiego === "viewer", String(sinPermiso.rolDiego));
check("ni saca a nadie del workspace", sinPermiso.sigue === true, String(sinPermiso.sigue));

const editor = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-bruno"); // editor
  const res = window.__nookStore.getState().inviteMember({ email: "bruno2@acme.dev" });
  return { res };
});
check("un «puede editar» tampoco administra miembros", editor.res.ok === false, JSON.stringify(editor.res));

const admin = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-ana"); // administradora
  return { res: window.__nookStore.getState().inviteMember({ email: "ana2@acme.dev" }) };
});
check("una administradora sí", admin.res.ok === true, JSON.stringify(admin.res));

/* ---------------------------------------------------------------------- */
grupo("3) la interfaz de Compartir respeta el rol");

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-diego"); // puede ver
  st.setUI({ shareOpen: true });
});
await page.waitForTimeout(600);
const uiVisitante = await page.evaluate(() => {
  const boton = document.querySelector("[data-invitar]");
  return {
    deshabilitado: boton?.hasAttribute("disabled") ?? null,
    aviso: (document.querySelector("[data-sin-admin]")?.textContent ?? "").replace(/\s+/g, " ").trim(),
  };
});
check("con un rol sin permisos el botón de invitar está apagado", uiVisitante.deshabilitado === true, JSON.stringify(uiVisitante));
check("y el aviso explica el motivo", /rol es/i.test(uiVisitante.aviso), uiVisitante.aviso);

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setYo("mem-owner");
});
await page.waitForTimeout(500);
const uiDuenio = await page.evaluate(() => {
  const boton = document.querySelector("[data-invitar]");
  return {
    deshabilitado: boton?.hasAttribute("disabled") ?? null,
    aviso: !!document.querySelector("[data-sin-admin]"),
  };
});
check("volviendo al propietario se habilita y el aviso desaparece", uiDuenio.deshabilitado === false && uiDuenio.aviso === false, JSON.stringify(uiDuenio));

/* ---------------------------------------------------------------------- */
grupo("4) el registro anota las acciones que importan, y no las de texto");

const eventos = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setUI({ shareOpen: false });
  const id = st.createPage(null, { title: "Acta de la reunión" });
  window.__nookStore.getState().updatePage(id, { title: "Acta de la reunión de equipo" });
  window.__nookStore.getState().trashPage(id);
  const lista = window.__nookStore.getState().auditoria;
  return {
    tipos: lista.slice(0, 3).map((e) => e.tipo),
    primeros: lista.slice(0, 3).map((e) => e.detalle),
    total: lista.length,
  };
});
check("crear una página queda registrado", eventos.tipos.includes("pagina_creada"), JSON.stringify(eventos.tipos));
check("mandarla a la papelera también", eventos.tipos.includes("pagina_borrada"), JSON.stringify(eventos.tipos));
check("cambiarle el título no llena el registro", eventos.total < 12, String(eventos.total));
check("el detalle lleva el título de la página", eventos.primeros.some((d) => /Acta/.test(d)), JSON.stringify(eventos.primeros));

const version = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const pageId = Object.values(st.pages).find((p) => p.title === "Inicio").id;
  window.__nookStore.getState().selectPage(pageId);
  const antes = window.__nookStore.getState().auditoria.length;
  const hist = window.__nookStore.getState().versions[pageId] ?? [];
  return { pageId, antes, hayHistorial: hist.length };
});
void version;

/* ---------------------------------------------------------------------- */
grupo("5) el registro se abre, se filtra y se vacía");

await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setUI({ settingsOpen: true, settingsTab: "Datos" });
});
await page.waitForTimeout(600);
const panel = await page.evaluate(() => ({
  admin: !!document.querySelector("[data-admin]"),
  boton: !!document.querySelector("[data-auditoria-abrir]"),
  retencion: [...document.querySelectorAll("[data-retencion]")].map((x) => x.getAttribute("data-retencion")),
}));
check("Configuración → Datos tiene el bloque de administración", panel.admin, JSON.stringify(panel));
check("con el botón del registro", panel.boton, String(panel.boton));
check("y las opciones de retención", panel.retencion.length === 4, JSON.stringify(panel.retencion));

await page.locator("[data-auditoria-abrir]").click();
await page.waitForTimeout(500);
const lista = await page.evaluate(() => ({
  filas: document.querySelectorAll("[data-auditoria-evento]").length,
  tipos: [...new Set([...document.querySelectorAll("[data-auditoria-evento]")].map((x) => x.getAttribute("data-auditoria-tipo")))],
  filtros: [...document.querySelectorAll("[data-auditoria-filtro]")].length,
}));
check("el registro muestra los eventos", lista.filas > 0, JSON.stringify(lista));
check("con un filtro por tipo", lista.filtros >= 3, String(lista.filtros));

await page.locator("[data-auditoria-filtro='pagina_creada']").click();
await page.waitForTimeout(400);
const filtrado = await page.evaluate(() =>
  [...document.querySelectorAll("[data-auditoria-evento]")].map((x) => x.getAttribute("data-auditoria-tipo")),
);
check("filtrar deja sólo los de ese tipo", filtrado.length > 0 && filtrado.every((t) => t === "pagina_creada"), JSON.stringify(filtrado));

await page.locator("[data-auditoria-limpiar]").click();
await page.waitForTimeout(500);
const vaciado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return { total: st.auditoria.length, tipos: st.auditoria.map((e) => e.tipo) };
});
check("vaciar deja constancia en un solo evento", vaciado.total === 1 && vaciado.tipos[0] === "auditoria_limpiada", JSON.stringify(vaciado));

/* ---------------------------------------------------------------------- */
grupo("6) la retención no puede superar el techo del plan");

const retenciones = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  st.setRetencion(7);
  const siete = window.__nookStore.getState().retencionDias;
  st.setRetencion(null);
  const plan = window.__nookStore.getState().retencionDias;
  st.setRetencion(99999);
  const enorme = window.__nookStore.getState().retencionDias;
  st.setRetencion(-3);
  const negativo = window.__nookStore.getState().retencionDias;
  return { siete, plan, enorme, negativo };
});
check("elegir 7 días se guarda", retenciones.siete === 7, JSON.stringify(retenciones));
check("«la del plan» vuelve a null", retenciones.plan === null, JSON.stringify(retenciones));
check("un valor absurdo se recorta al techo del plan", retenciones.enorme === null || retenciones.enorme <= 90, JSON.stringify(retenciones));
check("un número negativo se ignora", retenciones.negativo === retenciones.enorme, JSON.stringify(retenciones));

await page.evaluate(() => window.__nookStore.getState().setRetencion(30));
await page.waitForTimeout(400);
const uiRetencion = await page.evaluate(() => ({
  valor: (document.querySelector("[data-retencion-valor]")?.textContent ?? "").trim(),
  activo: [...document.querySelectorAll("[data-retencion]")].find((x) => x.getAttribute("aria-pressed") === "true")?.getAttribute("data-retencion") ?? null,
}));
check("la pantalla muestra la retención efectiva", /30 días/.test(uiRetencion.valor), JSON.stringify(uiRetencion));
check("y marca la elegida", uiRetencion.activo === "30", JSON.stringify(uiRetencion));

/* ---------------------------------------------------------------------- */
grupo("7) respaldo: el registro y la retención se sanean al recargar");

const respaldo = await page.evaluate(() => {
  const sobre = JSON.parse(localStorage.getItem("nook-workspace-v2") ?? "{}");
  const estado = sobre.state ?? {};
  estado.auditoria = [
    ...Array.from({ length: 420 }, (_, i) => ({ id: `ev-${i}`, at: Date.now(), tipo: "pagina_creada", detalle: "relleno" })),
    { id: "", at: "ayer", tipo: "", detalle: 42 },
    "no soy un evento",
  ];
  estado.retencionDias = 5000;
  return JSON.stringify({ ...sobre, state: estado });
});
await page.addInitScript((crudo) => localStorage.setItem("nook-workspace-v2", crudo), respaldo);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

const saneado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return {
    total: st.auditoria.length,
    tiposVacios: st.auditoria.filter((e) => !e.tipo).length,
    detalleNumerico: st.auditoria.filter((e) => typeof e.detalle !== "string").length,
    retencion: st.retencionDias,
  };
});
check("el registro se recorta a 400 eventos", saneado.total === 400, String(saneado.total));
check("y descarta lo que no es un evento", saneado.tiposVacios === 0 && saneado.detalleNumerico === 0, JSON.stringify(saneado));
check("una retención imposible se acota", saneado.retencion === null || saneado.retencion <= 3650, String(saneado.retencion));

check("sin errores de consola en toda la suite", errores.length === 0, errores.slice(0, 3).join(" | "));

console.log(`\n${fallas.length === 0 ? "✅" : "❌"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) console.log(`fallaron: ${fallas.join(", ")}`);
await b.close();
process.exit(fallas.length ? 1 : 0);
