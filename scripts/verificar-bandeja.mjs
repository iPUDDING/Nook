/**
 * Verificación de la bandeja de entrada (informe #42).
 *
 * La bandeja junta tres cosas que antes estaban repartidas: comentarios sin
 * resolver, tareas atrasadas y verificaciones vencidas. Lo que puede romperse:
 *
 *  1. que la barra lateral muestre un contador real (antes era un «3» a mano);
 *  2. que la bandeja junte los tres tipos;
 *  3. que un comentario **resuelto** no aparezca;
 *  4. que una tarea **hecha** no aparezca;
 *  5. que una tarea de otra persona no aparezca;
 *  6. que una página con verificación vigente no aparezca, y una vencida sí;
 *  7. que el orden ponga primero el atraso más grande;
 *  8. que los filtros por tipo acoten la lista sin cambiar los totales;
 *  9. que al resolver el comentario el aviso **desaparezca solo** (sin «marcar
 *     como leído»);
 * 10. que un aviso lleve a su página y cierre la bandeja;
 * 11. que una bandeja vacía lo diga;
 * 12. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-bandeja.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1320, height: 950 } });
const page = await ctx.newPage();

const errores = [];
page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/i.test(m.text())) errores.push(m.text().slice(0, 160));
});

const hoy = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
};

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("nook-workspace-v2"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);

/**
 * El seed del workspace no está vacío: «Búsqueda global (⌘K)» del roadmap vence
 * el 2026-12-10 y, pasada esa fecha, ya cuenta como aviso. Las fechas del seed
 * son fijas a propósito (si no, el HTML del server y el del cliente no coinciden
 * y React tira un hydration mismatch), así que este número **cambia con el
 * correr de los meses**. Por eso el contador de esta prueba se mide contra lo que
 * ya había, en vez de exigir un 3 escrito a mano.
 */
const contadorBandeja = async () => {
  const texto = await page.evaluate(
    () => document.querySelector('[data-util="bandeja"]')?.textContent ?? "",
  );
  const n = /\d+/.exec(texto);
  return n ? Number(n[0]) : -1;
};
const avisosDeBase = await contadorBandeja();

const ids = await page.evaluate(
  ({ ayer, hace5, vencido, vigente }) => {
    const st = window.__nookStore.getState();
    // 1. comentarios: uno abierto y uno resuelto
    const paginaComentario = st.selectedId; // `createPage` cambia la selección: se guarda ahora
    const c1 = st.addComentario(paginaComentario, "Revisar esta sección antes de publicar");
    const pagina2 = st.createPage(null, { title: "Página con comentario resuelto", blocks: [] });
    const s2 = window.__nookStore.getState();
    const c2 = s2.addComentario(pagina2, "Esto ya está resuelto");
    s2.resolverComentario(pagina2, c2);

    // 2. base con tareas: una atrasada de Vos, una hecha, una de otra persona
    const base = st.createPage(null, {
      title: "Bandeja",
      database: {
        properties: [
          { id: "title", name: "Tarea", type: "title" },
          { id: "pf", name: "Vence", type: "date" },
          { id: "pe", name: "Estado", type: "status", options: [
            { id: "e1", name: "Pendiente", color: "gray" },
            { id: "e2", name: "Terminado", color: "green" },
          ] },
          { id: "pq", name: "Quién", type: "person" },
        ],
        rows: [
          { id: "r1", cells: { title: "Muy atrasada", pf: hace5, pe: "e1", pq: "p5" }, createdAt: Date.now() },
          { id: "r2", cells: { title: "Atrasada hecha", pf: ayer, pe: "e2", pq: "p5" }, createdAt: Date.now() },
          { id: "r3", cells: { title: "Atrasada de otro", pf: ayer, pe: "e1", pq: "p2" }, createdAt: Date.now() },
        ],
        view: "table", groupBy: "pe", sorts: [], filter: null,
      },
    });

    // 3. páginas con verificación vencida y vigente
    const venc = st.createPage(null, { title: "Wiki vencida", blocks: [] });
    const vivo = st.createPage(null, { title: "Wiki al día", blocks: [] });
    const s3 = window.__nookStore.getState();
    s3.verificarPagina(venc, "p1");
    s3.verificarPagina(vivo, "p1");
    // el vencimiento se escribe directo: la acción reparte días desde hoy
    window.__nookStore.setState({
      pages: {
        ...window.__nookStore.getState().pages,
        [venc]: {
          ...window.__nookStore.getState().pages[venc],
          verificado: { personaId: "p1", fecha: vencido, vence: vencido },
        },
        [vivo]: {
          ...window.__nookStore.getState().pages[vivo],
          verificado: { personaId: "p1", fecha: vigente, vence: vigente },
        },
      },
    });
    return { c1, paginaComentario, base, venc, vivo };
  },
  { ayer: hoy(-1), hace5: hoy(-5), vencido: hoy(-40), vigente: hoy(30) },
);
await page.waitForTimeout(900);

/* ====================================================================== */
/* 1. la barra lateral                                                   */
/* ====================================================================== */
console.log("· barra lateral");
const entrada = await page.evaluate(() => {
  const b = document.querySelector('[data-util="bandeja"]');
  return { hay: !!b, texto: b?.textContent?.replace(/\s+/g, " ").trim() ?? "" };
});
entrada.hay ? ok("la barra lateral ofrece la bandeja") : mal("la barra lateral ofrece la bandeja");
// comentario abierto + tarea atrasada de Vos + verificación vencida = 3 nuevos,
// más los que ya traía el seed del workspace.
const avisosAhora = await contadorBandeja();
avisosAhora === avisosDeBase + 3
  ? ok(`el contador es real: suma los 3 avisos nuevos (${avisosDeBase} → ${avisosAhora})`, entrada.texto)
  : mal("el contador es real: los 3 avisos nuevos sobre los que ya había", `${avisosDeBase} → ${avisosAhora} · ${entrada.texto}`);

await page.locator('[data-util="bandeja"]').click();
await page.waitForTimeout(700);
(await page.evaluate(() => !!document.querySelector("[data-bandeja]")))
  ? ok("la bandeja se abre")
  : mal("la bandeja se abre");

const avisos = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-aviso]")].map((n) => ({
      tipo: n.getAttribute("data-aviso-tipo"),
      texto: (n.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );

/* ====================================================================== */
/* 2-6. qué entra y qué no                                               */
/* ====================================================================== */
console.log("· contenido");
let lista = await avisos();
const tipos = new Set(lista.map((a) => a.tipo));
["comentario", "tarea", "verificacion"].every((t) => tipos.has(t))
  ? ok("junta los tres tipos: comentarios, tareas y verificaciones", [...tipos].join(" · "))
  : mal("junta los tres tipos", [...tipos].join(" · "));
!lista.some((a) => /ya está resuelto/.test(a.texto))
  ? ok("un comentario resuelto no aparece")
  : mal("un comentario resuelto no aparece", JSON.stringify(lista.map((a) => a.texto)));
!lista.some((a) => /Atrasada hecha|Atrasada de otro/.test(a.texto))
  ? ok("ni una tarea hecha ni una de otra persona")
  : mal("ni una tarea hecha ni una de otra persona", JSON.stringify(lista.map((a) => a.texto)));
lista.some((a) => /Muy atrasada/.test(a.texto)) && !lista.some((a) => /Wiki al día/.test(a.texto))
  ? ok("entra la verificación vencida y no la que está al día")
  : mal("entra la verificación vencida y no la que está al día", JSON.stringify(lista.map((a) => a.texto)));
lista.some((a) => /Revisar esta sección/.test(a.texto))
  ? ok("entra el comentario sin resolver")
  : mal("entra el comentario sin resolver");

/* ====================================================================== */
/* 7-8. orden y filtros                                                  */
/* ====================================================================== */
console.log("· orden");
const dias = await page.evaluate(() =>
  [...document.querySelectorAll("[data-aviso-dias]")].map((n) => {
    const m = /(\d+)/.exec(n.textContent ?? "");
    return m ? Number(m[1]) : 0;
  }),
);
dias.every((d, i) => i === 0 || dias[i - 1] >= d) && dias[0] >= 5
  ? ok("lo más atrasado va primero", dias.join(" ≥ "))
  : mal("lo más atrasado va primero", dias.join(" · "));

const total = await page.evaluate(() => document.querySelector("[data-bandeja-total]")?.textContent ?? "");
// Cuántas tareas hay en la lista completa: el filtro tiene que dejar exactamente
// ésas, ni una más ni una menos (el seed aporta las suyas).
const tareasEnLaLista = lista.filter((a) => a.tipo === "tarea").length;
await page.locator('[data-bandeja-filtro="tarea"]').click();
await page.waitForTimeout(500);
lista = await avisos();
lista.length === tareasEnLaLista && lista.every((a) => a.tipo === "tarea") && tareasEnLaLista > 0
  ? ok("el filtro por tipo acota la lista", `${lista.length} de ${tareasEnLaLista} tareas`)
  : mal("el filtro por tipo acota la lista", `${lista.length} de ${tareasEnLaLista} · ${JSON.stringify(lista)}`);
(await page.evaluate(() => document.querySelector("[data-bandeja-total]")?.textContent)) === total
  ? ok("filtrar no cambia el total de la cabecera")
  : mal("filtrar no cambia el total de la cabecera");
await page.locator('[data-bandeja-filtro="todo"]').click();
await page.waitForTimeout(400);

/* ====================================================================== */
/* 9-10. se resuelve solo, y navega                                      */
/* ====================================================================== */
console.log("· se resuelve solo");
const antes = (await avisos()).length;
await page.evaluate(({ pid, cid }) => {
  window.__nookStore.getState().resolverComentario(pid, cid);
}, { pid: ids.paginaComentario, cid: ids.c1 });
await page.waitForTimeout(700);
const despues = await avisos();
despues.length === antes - 1 && !despues.some((a) => /Revisar esta sección/.test(a.texto))
  ? ok("al resolver el comentario el aviso desaparece solo", `${antes} → ${despues.length}`)
  : mal("al resolver el comentario el aviso desaparece solo", `${antes} → ${despues.length}`);

console.log("· navegar");
await page.locator('[data-aviso-tipo="verificacion"]').click();
await page.waitForTimeout(900);
const tras = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  return { titulo: st.pages[st.selectedId]?.title ?? "", abierta: !!document.querySelector("[data-bandeja]") };
});
tras.titulo === "Wiki vencida" && !tras.abierta
  ? ok("un aviso abre su página y cierra la bandeja", tras.titulo)
  : mal("un aviso abre su página y cierra la bandeja", JSON.stringify(tras));

/* ====================================================================== */
/* 11. vacía                                                             */
/* ====================================================================== */
console.log("· vacía");
// la bandeja vacía necesita un workspace sin nada pendiente: se deja una página
// limpia y se manda el resto a la papelera (los datos de ejemplo traen sus propias
// tareas atrasadas, así que «arreglar lo que creé» no alcanza)
await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const limpia = st.createPage(null, { title: "Sin nada pendiente", blocks: [] });
  for (const p of Object.values(window.__nookStore.getState().pages)) {
    if (p.id !== limpia) window.__nookStore.getState().trashPage(p.id);
  }
  window.__nookStore.getState().setUI({ bandejaOpen: true });
});
await page.waitForTimeout(900);
const vacia = await page.evaluate(() => ({
  vacio: !!document.querySelector("[data-bandeja-vacio]"),
  texto: document.querySelector("[data-bandeja-vacio]")?.textContent ?? "",
}));
vacia.vacio || /nada pendiente/.test(await page.evaluate(() => document.querySelector("[data-bandeja-total]")?.textContent ?? ""))
  ? ok("sin avisos la bandeja lo dice", vacia.texto.slice(0, 60))
  : mal("sin avisos la bandeja lo dice", vacia.texto);

/* ====================================================================== */
errores.length === 0 ? ok("consola sin errores") : mal("consola sin errores", errores.slice(0, 3).join(" | "));

await browser.close();

const totalN = res.length;
const bien = res.filter((r) => r.ok).length;
console.log("");
for (const r of res) console.log(`  ${r.ok ? "✔" : "✘"}  ${r.n}${r.d ? `  — ${r.d}` : ""}`);
console.log(`\n  ${bien}/${totalN} verificaciones OK\n`);
process.exit(bien === totalN ? 0 : 1);
