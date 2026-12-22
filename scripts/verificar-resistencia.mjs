/**
 * Verificación de resistencia: datos rotos, disco lleno y fechas.
 *
 * Son los casos que no se ven en una captura y que en la app de referencia se
 * resuelven con un «algo salió mal». Cada bloque comprueba un modo de falla real
 * que se encontró en la auditoría de la 0.15.1:
 *
 *  1. **estado persistido corrupto** (`{"pages": null}`, listas donde van
 *     objetos, HTML con `<img onerror>`, ciclos de padres): la app tiene que
 *     abrir igual, reparar lo reparable y **no** ejecutar lo que venga en un
 *     bloque. Antes, `pages: null` dejaba una pantalla de «Application error».
 *  2. **disco lleno**: cuando `localStorage` rechaza la escritura debe aparecer
 *     el aviso, y lo último escrito tiene que poder recuperarse al liberar
 *     espacio (antes se descartaba en silencio: pérdida de datos invisible).
 *  3. **fechas de repetición**: una tarea mensual no puede correrse de día según
 *     la zona horaria del equipo. Se comprueba en cuatro zonas.
 *  4. **enlace compartido** `/?p=<id>`: los tres botones de «Copiar enlace»
 *     generaban ese formato y nadie lo leía.
 *  5. **blobs huérfanos**: bytes en IndexedDB sin ficha en el workspace se
 *     barren; si no, nadie los ve y ocupan cuota para siempre.
 *  6. **orden de hermanos**: mover páginas al mismo destino no puede dejar dos
 *     con el mismo `order` (el árbol cambiaba de orden solo entre recargas).
 *  7. **⌘E** sobre una selección con `<` y `>` no debe interpretar etiquetas.
 *  8. **operaciones al azar**: 600 altas, bajas y movimientos mezclados sin orden
 *     no pueden dejar invariantes rotos ni perder nada al recargar.
 *  9. **página bloqueada**: se puede buscar, pero no reemplazar (la barra de
 *     búsqueda se dibuja fuera de la zona `inert` del documento).
 * 10. **borrar de a una**: sacar una página de la papelera tiene que liberar su
 *     historial, su posición de lectura y su despliegue, igual que «Vaciar».
 * 11. **Markdown importado**: un `[texto](javascript:…)` de un archivo ajeno no
 *     puede quedar como enlace ejecutable.
 * 12. **enlace de «Compartir»**: tiene que apuntar a esta app y no a un dominio
 *     inventado (`https://nook.local`, que no resolvía en ningún lado).
 * 13. **miembros repetidos**: un respaldo con dos veces la misma persona no puede
 *     dejar la lista duplicada (React repetía `key` y no se podía reinvitar).
 *
 * Uso: node scripts/verificar-resistencia.mjs http://127.0.0.1:4321
 */

import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:4321";
const res = [];
const ok = (n, d = "") => res.push({ n, ok: true, d });
const mal = (n, d = "") => res.push({ n, ok: false, d });

const browser = await chromium.launch();

/** Abre la app con un `localStorage` sembrado antes de que corra el bundle. */
async function conAlmacen(entradas, { zona = "America/Argentina/Buenos_Aires", url = BASE } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: zona });
  const page = await ctx.newPage();
  const errores = [];
  const escucha = () => {
    page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/favicon|404/i.test(m.text())) errores.push(m.text().slice(0, 140));
    });
  };
  // `entradas` ya es una lista de pares: `Object.entries` la convertía en
  // [["0", ["clave", "valor"]]] y sembraba la clave "0" (¡y el caso pasaba por el
  // motivo equivocado: caía a la semilla sin haber leído nada!)
  await ctx.addInitScript((pares) => {
    for (const [clave, valor] of pares) {
      try {
        localStorage.setItem(clave, valor);
      } catch {
        // si no entra, el caso se cae por su propio peso y la comprobación lo dice
      }
    }
  }, entradas);
  // después de sembrar, cualquier escritura de la app sigue funcionando normal
  escucha();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  return { ctx, page, errores };
}

/** Invariantes del workspace: lo que nunca debería quedar roto después de nada. */
const invariantes = (page) =>
  page.evaluate(() => {
    const st = window.__nookStore?.getState?.();
    if (!st) return ["sin store"];
    const out = [];
    const pages = st.pages ?? {};
    if (!pages[st.selectedId]) out.push(`selectedId inexistente: ${st.selectedId}`);
    const porPadre = new Map();
    for (const [id, pg] of Object.entries(pages)) {
      if (typeof pg.title !== "string") out.push(`título no-texto en ${id}`);
      if (typeof pg.createdAt !== "number") out.push(`createdAt no-numérico en ${id}`);
      if (pg.parentId && !pages[pg.parentId]) out.push(`padre inexistente ${pg.parentId} de ${id}`);
      const bloques = new Set();
      for (const bl of pg.blocks ?? []) {
        if (!bl || typeof bl.id !== "string") out.push(`bloque sin id en ${id}`);
        else if (bloques.has(bl.id)) out.push(`bloque repetido ${bl.id} en ${id}`);
        else bloques.add(bl.id);
        if (bl && typeof bl.html !== "string") out.push(`html no-texto en ${bl.id}`);
      }
      // ciclos
      let actual = pg;
      const vistos = new Set([id]);
      let vueltas = 0;
      while (actual?.parentId && vueltas++ < 80) {
        if (vistos.has(actual.parentId)) {
          out.push(`ciclo de padres en ${id}`);
          break;
        }
        vistos.add(actual.parentId);
        actual = pages[actual.parentId];
        if (!actual) break;
      }
      const clave = String(pg.parentId);
      porPadre.set(clave, [...(porPadre.get(clave) ?? []), pg.order]);
    }
    for (const [padre, ordenes] of porPadre) {
      if (new Set(ordenes).size !== ordenes.length) out.push(`order repetido entre hermanos de ${padre || "raíz"}`);
    }
    for (const f of st.files ?? []) {
      if (f.folderId && !pages[f.folderId]) out.push(`archivo en carpeta inexistente: ${f.name}`);
    }
    return out;
  });

/* ====================================================================== */
/* 1. estado persistido corrupto                                          */
/* ====================================================================== */
const bloque = (extra = {}) => ({
  id: "b1",
  type: "paragraph",
  html: "hola",
  indent: 0,
  ...extra,
});
const paginaBase = (extra = {}) => ({
  id: "pg_a",
  title: "A",
  icon: null,
  cover: null,
  parentId: null,
  order: 0,
  space: "private",
  blocks: [bloque()],
  database: null,
  favorite: false,
  trashed: false,
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const casos = [
  ["json roto", "{ esto no es json"],
  ["pages null", JSON.stringify({ state: { pages: null }, version: 3 })],
  ["pages array", JSON.stringify({ state: { pages: [] }, version: 3 })],
  ["workspace vacío", JSON.stringify({ state: { pages: {} }, version: 3 })],
  [
    "campos con el tipo equivocado",
    JSON.stringify({
      state: {
        pages: { pg_a: paginaBase({ title: 42, blocks: "no es lista", icon: 7, createdAt: "ayer" }) },
        selectedId: "no-existe",
        members: "no es lista",
        expanded: [1, 2],
        reading: { positions: { pg_a: "arriba" } },
        pomodoro: { work: "mucho" },
      },
      version: 3,
    }),
  ],
  [
    "html peligroso en un bloque",
    JSON.stringify({
      state: {
        pages: {
          pg_a: paginaBase({
            blocks: [
              bloque({ html: '<img src=x onerror="window.__xss = 1">después' }),
              bloque({ id: "b2", html: '<a href="javascript:window.__xss=1">link</a>' }),
            ],
          }),
        },
        selectedId: "pg_a",
      },
      version: 3,
    }),
  ],
  [
    "ciclo de padres",
    JSON.stringify({
      state: {
        pages: { pg_a: paginaBase({ parentId: "pg_b" }), pg_b: paginaBase({ id: "pg_b", title: "B", parentId: "pg_a" }) },
        selectedId: "pg_a",
      },
      version: 3,
    }),
  ],
  [
    "base sin propiedades y con filas basura",
    JSON.stringify({
      state: {
        pages: {
          pg_a: paginaBase({ database: { properties: [], rows: [{}, null], view: "inexistente" } }),
        },
        selectedId: "pg_a",
      },
      version: 3,
    }),
  ],
];

console.log(`· rehidratación: ${casos.length} casos`);
for (const [nombre, crudo] of casos) {
  const { ctx, page, errores } = await conAlmacen([["nook-workspace-v2", crudo]]);
  const estado = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    return {
      paginas: Object.keys(st.pages).length,
      seleccionada: !!st.pages[st.selectedId],
      bloques: document.querySelectorAll("[data-block-id]").length,
      pantallaDeError: /Application error/i.test(document.body.innerText ?? ""),
      xss: !!window.__xss || !!document.querySelector('[data-block-id] img, [data-block-id] a[href^="javascript"]'),
    };
  });
  const problemas = await invariantes(page);

  const bien =
    !estado.pantallaDeError && estado.paginas > 0 && estado.seleccionada && estado.bloques > 0 && !estado.xss && problemas.length === 0 && errores.length === 0;
  bien
    ? ok(`rehidratar «${nombre}»`, `${estado.paginas} páginas · ${estado.bloques} bloques · sin XSS`)
    : mal(`rehidratar «${nombre}»`, JSON.stringify({ estado, problemas, errores: errores.slice(0, 2) }));
  await ctx.close();
}

/* ====================================================================== */
/* 2. disco lleno: aviso y recuperación de lo pendiente                   */
/* ====================================================================== */
console.log("· disco lleno");
{
  const { ctx, page, errores } = await conAlmacen([]);
  // el almacenamiento empieza a rechazar escrituras, como una cuota llena
  await page.evaluate(() => {
    window.__setItemOriginal = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
  });
  await page.locator("[data-block-id] [contenteditable]").first().click();
  await page.keyboard.type("esto no se tiene que perder");
  await page.waitForTimeout(700);
  const aviso = await page.locator("[data-aviso-guardado]").count();

  await page.locator("[data-liberar-espacio]").click();
  await page.waitForTimeout(300);

  // vuelve a andar el almacenamiento: el reintento tiene que rescatar el texto
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__setItemOriginal;
  });
  await page.locator("[data-reintentar-guardado]").click();
  await page.waitForTimeout(500);
  const avisoFinal = await page.locator("[data-aviso-guardado]").count();
  const guardado = await page.evaluate(() => /esto no se tiene que perder/.test(localStorage.getItem("nook-workspace-v2") ?? ""));

  if (aviso === 1 && avisoFinal === 0 && guardado && errores.length === 0) {
    ok("disco lleno: avisa y recupera lo escrito", "aviso → liberar → reintentar → guardado");
  } else {
    mal("disco lleno: avisa y recupera lo escrito", JSON.stringify({ aviso, avisoFinal, guardado, errores: errores.slice(0, 2) }));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 3. fechas de repetición, en cuatro zonas horarias                      */
/* ====================================================================== */
/** fecha → próxima aparición mensual, tal como la guarda el store */
const proximaMensual = (page) =>
  page.evaluate(() => {
    const st = () => window.__nookStore.getState();
    const base = Object.values(st().pages).find((x) => x.database);
    const prop = base.database.properties.find((x) => x.type === "date");
    const fila = base.database.rows[0];
    st().setRowRepeat(base.id, fila.id, { cada: 1, unidad: "mes" });
    const salida = {};
    /**
     * Fechas **futuras** a propósito: «la próxima que viene» depende del día de
     * hoy, así que una fecha pasada da resultados distintos según la zona cuando
     * en una ya pasó la medianoche (eso hacía fallar esta comprobación alrededor
     * de las 00:00 UTC, no el código).
     */
    for (const fecha of ["2027-01-31", "2027-03-31", "2027-12-31"]) {
      st().updateCell(base.id, fila.id, prop.id, fecha);
      st().avanzarRepeticion(base.id, fila.id);
      salida[fecha] = st().pages[base.id].database.rows[0].cells[prop.id];
    }
    return salida;
  });

console.log("· fechas de repetición");
const zonas = ["America/Argentina/Buenos_Aires", "Europe/Madrid", "Pacific/Auckland", "UTC"];
const resultados = [];
for (const zona of zonas) {
  const { ctx, page } = await conAlmacen([], { zona });
  resultados.push({ zona, fechas: await proximaMensual(page) });
  await ctx.close();
}
const referencia = JSON.stringify(resultados[0].fechas);
const iguales = resultados.every((r) => JSON.stringify(r.fechas) === referencia);
const f = resultados[0].fechas;
const esperado =
  f["2027-01-31"] === "2027-02-28" && // 31 de enero → 28 de febrero (recorte al último día)
  f["2027-03-31"] === "2027-04-30" && // 31 de marzo → 30 de abril
  f["2027-12-31"] === "2028-01-31"; // fin de año → enero del siguiente
if (iguales && esperado) {
  ok("repetición mensual igual en todas las zonas", `31 ene → ${f["2027-01-31"]} · 31 mar → ${f["2027-03-31"]} · 31 dic → ${f["2027-12-31"]}`);
} else {
  mal("repetición mensual igual en todas las zonas", JSON.stringify(resultados));
}

/* ====================================================================== */
/* 4. enlace compartido ?p=<id>                                          */
/* ====================================================================== */
console.log("· enlace compartido");
{
  const { ctx, page } = await conAlmacen([]);
  const anidada = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const hija = Object.values(st.pages).find((p) => p.parentId && !p.trashed);
    // que el árbol la tenga plegada: el enlace tiene que desplegar los ancestros
    return { id: hija.id, padre: hija.parentId };
  });
  await page.goto(`${BASE}/?p=${anidada.id}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const enlace = await page.evaluate((padre) => {
    const st = window.__nookStore.getState();
    return {
      seleccionada: st.selectedId,
      desplegado: st.expanded[padre] === true,
      url: location.search,
      tituloEnPantalla: document.querySelector("h1, [data-page-title]")?.textContent ?? "",
    };
  }, anidada.padre);

  if (enlace.seleccionada === anidada.id && enlace.desplegado && enlace.url === "") {
    ok("el enlace compartido abre su página", `«${enlace.tituloEnPantalla.trim()}» · ancestros desplegados`);
  } else {
    mal("el enlace compartido abre su página", JSON.stringify(enlace));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 5. blobs huérfanos                                                     */
/* ====================================================================== */
const clavesDeBlobs = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("nook-files");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("blobs")) return resolve([]);
          const g = db.transaction("blobs", "readonly").objectStore("blobs").getAllKeys();
          g.onsuccess = () => resolve(g.result.map(String));
          g.onerror = () => resolve([]);
        };
        req.onerror = () => resolve([]);
      }),
  );

console.log("· blobs huérfanos");
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  // un blob sin ficha, como el que deja una restauración vieja
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("nook-files");
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("blobs")) db.createObjectStore("blobs");
        };
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction("blobs", "readwrite");
            tx.objectStore("blobs").put(new Blob(["x"]), "huerfano_de_prueba");
            tx.oncomplete = () => resolve(true);
            tx.onabort = () => resolve(false);
          } catch {
            resolve(false);
          }
        };
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(false);
      }),
  );
  await page.reload({ waitUntil: "networkidle" });
  // el barrido corre a los 4 s de arrancar
  await page.waitForTimeout(6000);
  const restantes = await clavesDeBlobs(page);
  if (!restantes.includes("huerfano_de_prueba")) {
    ok("los adjuntos sin ficha se barren", `quedan ${restantes.length} blob(s) con ficha`);
  } else {
    mal("los adjuntos sin ficha se barren", JSON.stringify(restantes));
  }

  // y restaurar un respaldo sin el archivo tampoco deja bytes colgando
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(250);
  await page.keyboard.type("Nueva carpeta");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  await page.setInputFiles('[data-testid="input-archivos"]', [
    { name: "con-ficha.txt", mimeType: "text/plain", buffer: Buffer.from("hola") },
  ]);
  await page.waitForTimeout(1200);
  const antes = await clavesDeBlobs(page);
  await page.evaluate(() => {
    const st = () => window.__nookStore.getState();
    const s = st();
    st().restoreBackup({
      version: 3,
      exportedAt: new Date().toISOString(),
      pages: {
        pg_x: {
          id: "pg_x",
          title: "Otra",
          icon: null,
          cover: null,
          parentId: null,
          order: 0,
          space: "private",
          blocks: [{ id: "bx", type: "paragraph", html: "x", indent: 0 }],
          database: null,
          favorite: false,
          trashed: false,
          createdAt: 1,
          updatedAt: 1,
        },
      },
      members: s.members,
      selectedId: "pg_x",
    });
  });
  await page.waitForTimeout(900);
  const despues = await clavesDeBlobs(page);
  if (antes.length > 0 && despues.length === 0) {
    ok("restaurar un respaldo suelta los adjuntos que no trae", `${antes.length} blob(s) → 0`);
  } else {
    mal("restaurar un respaldo suelta los adjuntos que no trae", JSON.stringify({ antes, despues, errores }));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 6. orden de hermanos al mover                                          */
/* ====================================================================== */
console.log("· orden de hermanos");
{
  const { ctx, page } = await conAlmacen([]);
  const ordenes = await page.evaluate(() => {
    const st = () => window.__nookStore.getState();
    const ids = Object.keys(st().pages).filter((id) => !st().pages[id].trashed);
    for (const id of ids.slice(0, 6)) st().movePage(id, null);
    const raiz = Object.values(st().pages).filter((p) => p.parentId === null);
    return raiz.map((p) => p.order).sort((a, b) => a - b);
  });
  const sinRepetir = new Set(ordenes).size === ordenes.length;
  const consecutivos = ordenes.every((v, i) => v === i);
  sinRepetir && consecutivos
    ? ok("mover páginas no repite el orden", `${ordenes.length} hermanos: ${ordenes.join(" ")}`)
    : mal("mover páginas no repite el orden", JSON.stringify(ordenes));
  await ctx.close();
}

/* ====================================================================== */
/* 7. ⌘E no interpreta etiquetas                                          */
/* ====================================================================== */
console.log("· ⌘E");
{
  const { ctx, page } = await conAlmacen([]);
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, {
      title: "Código",
      blocks: [{ id: "b-unico", type: "paragraph", html: "a &lt; b &amp; c &gt; d", indent: 0 }],
    });
    st.selectPage(id);
  });
  await page.waitForTimeout(600);
  await page.locator('[data-block-id="b-unico"] [contenteditable]').click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+e");
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const bloque = st.pages[st.selectedId].blocks.find((b) => b.id === "b-unico");
    return {
      html: bloque?.html ?? "",
      texto: document.querySelector('[data-block-id="b-unico"]')?.textContent ?? "",
      etiquetas: [...document.querySelectorAll('[data-block-id="b-unico"] [contenteditable] *')]
        .filter((el) => !["CODE", "BR"].includes(el.tagName))
        .map((el) => el.tagName),
    };
  });
  const textoOk = /a < b & c > d/.test(r.texto.replace(/\s+/g, " "));
  if (textoOk && r.etiquetas.length === 0) {
    ok("⌘E escapa la selección", "el texto con <, & y > queda intacto");
  } else {
    mal("⌘E escapa la selección", JSON.stringify(r));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 8. operaciones al azar sobre el workspace                              */
/* ====================================================================== */
console.log("· operaciones al azar");
{
  const { ctx, page, errores } = await conAlmacen([]);
  /**
   * Mezcla de todas las acciones del store con una semilla fija.
   *
   * Es el bloque que encontró el `order` repetido en `movePageTo` (renumeraba
   * sólo los hermanos vivos, así que una página en la papelera quedaba empatada)
   * y las referencias colgadas al borrar de a una. Con 600 operaciones al azar
   * se recorren combinaciones que a mano no se le ocurren a nadie.
   */
  const r = await page.evaluate(async (OPS) => {
    const st = () => window.__nookStore.getState();
    const fallos = [];
    const anotar = (op, msg) => {
      if (fallos.length < 12) fallos.push(`${op}: ${msg}`);
    };
    let semilla = 20261126;
    const azar = () => {
      semilla = (semilla * 1103515245 + 12345) & 0x7fffffff;
      return semilla / 0x7fffffff;
    };
    const uno = (arr) => arr[Math.floor(azar() * arr.length)];
    const canonica = (html) => {
      const t = document.createElement("template");
      t.innerHTML = html;
      return t.innerHTML;
    };
    const digesto = () => {
      const s2 = st();
      return Object.keys(s2.pages)
        .sort()
        .map((id) => {
          const p = s2.pages[id];
          return [
            id,
            p.title,
            p.parentId ?? "-",
            p.order,
            p.space,
            p.trashed ? 1 : 0,
            p.locked ? 1 : 0,
            p.blocks.map((b) => b.type + ":" + canonica(b.html)).join("|"),
            p.database ? p.database.rows.map((x) => x.id + "=" + JSON.stringify(x.cells)).join(",") : "",
          ].join("~");
        })
        .join("\n");
    };

    const chequear = (op) => {
      const s = st();
      const ids = Object.keys(s.pages);
      const porPadre = new Map();
      for (const id of ids) {
        const p = s.pages[id];
        if (p.id !== id) anotar(op, `clave ${id} ≠ page.id ${p.id}`);
        if (p.parentId && !s.pages[p.parentId]) anotar(op, `${id} cuelga de ${p.parentId}, que no existe`);
        if (p.database) {
          const props = new Set(p.database.properties.map((x) => x.id));
          if (props.size !== p.database.properties.length) anotar(op, `propiedad repetida en ${id}`);
          const filas = new Set();
          for (const fila of p.database.rows) {
            if (filas.has(fila.id)) anotar(op, `fila repetida ${fila.id} en ${id}`);
            filas.add(fila.id);
            for (const k of Object.keys(fila.cells ?? {})) {
              if (!props.has(k)) anotar(op, `${id}/${fila.id} guarda datos de la propiedad borrada ${k}`);
            }
          }
        }
        const clave = String(p.parentId);
        porPadre.set(clave, [...(porPadre.get(clave) ?? []), p.order]);
      }
      for (const [padre, ordenes] of porPadre) {
        if (new Set(ordenes).size !== ordenes.length) anotar(op, `orden repetido en ${padre}`);
      }
      if (!s.pages[s.selectedId]) anotar(op, `selectedId ${s.selectedId} no existe`);
      for (const id of Object.keys(s.expanded ?? {})) if (!s.pages[id]) anotar(op, `expanded guarda ${id}`);
      for (const id of Object.keys(s.reading?.positions ?? {})) if (!s.pages[id]) anotar(op, `reading guarda ${id}`);
      for (const id of Object.keys(s.versions ?? {})) if (!s.pages[id]) anotar(op, `historial de ${id}`);
      for (const f of s.files ?? []) if (f.folderId && !s.pages[f.folderId]) anotar(op, `archivo ${f.id} en carpeta muerta`);
    };

    const vivas = () => Object.keys(st().pages).filter((id) => !st().pages[id].trashed);
    const conBase = () => vivas().filter((id) => st().pages[id].database);
    const carpetas = () => [null, ...vivas().filter((id) => st().pages[id].isFolder)];

    const operaciones = {
      crear: () => st().createPage(null),
      crearHija: () => st().createPage(uno(vivas())),
      crearCarpeta: () => st().createFolder(null, "carpeta"),
      mover: () => st().movePage(uno(vivas()), uno([null, ...vivas()])),
      moverA: () => st().movePageTo(uno(vivas()), uno([null, ...vivas()]), Math.floor(azar() * 4)),
      basura: () => st().trashPage(uno(vivas())),
      restaurar: () => {
        const t = Object.keys(st().pages).filter((id) => st().pages[id].trashed);
        if (t.length) st().restorePage(uno(t));
      },
      borrarDef: () => {
        const t = Object.keys(st().pages).filter((id) => st().pages[id].trashed);
        if (t.length) st().deletePermanently(uno(t));
      },
      duplicar: () => st().duplicatePage(uno(vivas())),
      bloques: () => st().setBlocks(uno(vivas()), [{ id: "blk" + Math.random(), type: "paragraph", html: "texto", indent: 0 }]),
      patch: () => {
        const id = uno(vivas());
        const b = st().pages[id].blocks[0];
        if (b) st().patchBlock(id, b.id, { html: "editado" });
      },
      insertar: () => {
        const id = uno(vivas());
        const b = st().pages[id].blocks[0];
        st().insertBlock(id, b?.id ?? null, { id: "n" + Math.random(), type: "paragraph", html: "x", indent: 0 });
      },
      quitar: () => {
        const id = uno(vivas());
        const p = st().pages[id];
        if (p.blocks.length > 1) st().removeBlock(id, uno(p.blocks).id);
      },
      moverBloque: () => {
        const id = uno(vivas());
        if (st().pages[id].blocks.length > 1) st().moveBlock(id, 0, 1);
      },
      sangrar: () => {
        const id = uno(vivas());
        const b = st().pages[id].blocks[0];
        if (b) st().indentBlock(id, b.id, 1);
      },
      fila: () => {
        const id = uno(conBase());
        if (id) st().addRow(id, {});
      },
      celda: () => {
        const id = uno(conBase());
        if (!id) return;
        const db = st().pages[id].database;
        const prop = db.properties.find((x) => x.type !== "title");
        const fila = uno(db.rows);
        if (prop && fila) st().updateCell(id, fila.id, prop.id, "valor");
      },
      borrarFila: () => {
        const id = uno(conBase());
        if (!id) return;
        const db = st().pages[id].database;
        if (db.rows.length) st().deleteRow(id, uno(db.rows).id);
      },
      vista: () => {
        const id = uno(conBase());
        if (id) st().setView(id, uno(["table", "board", "list", "gallery", "calendar", "timeline"]));
      },
      agrupar: () => {
        const id = uno(conBase());
        if (!id) return;
        const db = st().pages[id].database;
        st().patchDatabase(id, { groupBy: uno([null, ...db.properties.map((x) => x.id)]) });
      },
      ocultar: () => {
        const id = uno(conBase());
        if (!id) return;
        st().togglePropiedad(id, uno(st().pages[id].database.properties).id);
      },
      ancho: () => {
        const id = uno(conBase());
        if (!id) return;
        st().setAnchoColumna(id, uno(st().pages[id].database.properties).id, 100 + Math.floor(azar() * 300));
      },
      igualar: () => {
        const id = uno(conBase());
        if (id) st().igualarAnchos(id, 160);
      },
      repetir: () => {
        const id = uno(conBase());
        if (!id) return;
        const db = st().pages[id].database;
        if (db.rows.length) st().setRowRepeat(id, uno(db.rows).id, uno([null, { cada: "semana", n: 1 }, { cada: "mes", n: 1 }]));
      },
      avanzar: () => {
        const id = uno(conBase());
        if (!id) return;
        const fila = st().pages[id].database.rows.find((x) => x.repeat);
        if (fila) st().avanzarRepeticion(id, fila.id);
      },
      opcion: () => {
        const id = uno(conBase());
        if (!id) return;
        const prop = st().pages[id].database.properties.find((x) => ["select", "status"].includes(x.type));
        if (prop) st().addSelectOption(id, prop.id, "opción " + Math.floor(azar() * 50));
      },
      grupo: () => {
        const id = uno(conBase());
        if (!id) return;
        const db = st().pages[id].database;
        const prop = db.properties.find((x) => ["select", "status"].includes(x.type));
        if (prop?.options?.length && db.rows.length) st().moveRowToGroup(id, uno(db.rows).id, prop.id, uno(prop.options).id);
      },
      favorito: () => st().toggleFavorite(uno(vivas())),
      bloqueo: () => st().toggleLock(uno(vivas())),
      posicion: () => st().savePosition(uno(vivas()), Math.floor(azar() * 3000)),
      expandir: () => st().toggleExpanded(uno(Object.keys(st().pages))),
      seleccionar: () => st().selectPage(uno(Object.keys(st().pages))),
      miembro: () => st().inviteMember({ email: `p${Math.floor(azar() * 5)}@ejemplo.com` }),
      rol: () => {
        const m = st().members;
        if (m.length) st().setMemberRole(uno(m).id, uno(["admin", "editor", "viewer"]));
      },
      quitarMiembro: () => {
        const m = st().members;
        if (m.length) st().removeMember(uno(m).id);
      },
      plan: () => st().setPlanTier(uno(["free", "plus", "pro"])),
      regla: () => st().addRule(uno(["a", "b"]), uno(["e", "the"])),
      quitarRegla: () => {
        const r2 = st().rules;
        if (r2.length) st().removeRule(uno(r2).id);
      },
      version: () => st().captureVersion(uno(vivas())),
      archivo: () => void st().addFile(new File(["x"], "a.txt", { type: "text/plain" }), uno(carpetas())),
      renombrar: () => {
        const f = st().files;
        if (f.length) st().renameFile(uno(f).id, "renombrado.txt");
      },
      moverArchivo: () => {
        const f = st().files;
        if (f.length) st().moveFile(uno(f).id, uno(carpetas()));
      },
      borrarArchivo: () => {
        const f = st().files;
        if (f.length) void st().deleteFile(uno(f).id);
      },
      respaldo: () => {
        if (azar() < 0.15) {
          const id = uno(vivas());
          st().restoreBackup({ version: 3, exportedAt: new Date().toISOString(), pages: { [id]: st().pages[id] } });
        }
      },
      restablecer: () => {
        if (azar() < 0.07) st().resetWorkspace();
      },
    };
    const nombres = Object.keys(operaciones);

    for (let i = 0; i < OPS; i++) {
      const op = uno(nombres);
      try {
        operaciones[op]();
      } catch (e) {
        anotar(op, "EXCEPCIÓN " + String(e).slice(0, 120));
      }
      chequear(op);
    }
    return { fallos, digesto: digesto(), paginas: Object.keys(st().pages).length };
  }, 600);

  // lo que quedó tiene que volver igual después de recargar
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const tras = await page.evaluate(() => {
    const canonica = (html) => {
      const t = document.createElement("template");
      t.innerHTML = html;
      return t.innerHTML;
    };
    const s = window.__nookStore.getState();
    return {
      paginas: Object.keys(s.pages).length,
      digesto: Object.keys(s.pages)
        .sort()
        .map((id) => {
          const p = s.pages[id];
          return [
            id,
            p.title,
            p.parentId ?? "-",
            p.order,
            p.space,
            p.trashed ? 1 : 0,
            p.locked ? 1 : 0,
            p.blocks.map((b) => b.type + ":" + canonica(b.html)).join("|"),
            p.database ? p.database.rows.map((x) => x.id + "=" + JSON.stringify(x.cells)).join(",") : "",
          ].join("~");
        })
        .join("\n"),
    };
  });
  /**
   * El HTML se compara en forma canónica: el saneador reescribe `&` como `&amp;`
   * en la primera carga (y queda estable), así que comparar el texto crudo daba
   * una diferencia fantasma en cada bloque con un «&».
   */
  const igual = tras.digesto === r.digesto && tras.paginas === r.paginas;
  if (r.fallos.length === 0 && igual) {
    ok("600 operaciones al azar mantienen los invariantes", `${r.paginas} páginas · idénticas al recargar`);
  } else {
    mal(
      "600 operaciones al azar mantienen los invariantes",
      r.fallos.slice(0, 3).join(" | ") || `al recargar cambió el estado (${r.paginas} → ${tras.paginas})`,
    );
  }
  if (errores.length) mal("las operaciones al azar no ensucian la consola", errores.slice(0, 2).join(" | "));
  else ok("las operaciones al azar no ensucian la consola", "0 errores");
  await ctx.close();
}

/* ====================================================================== */
/* 9. página bloqueada: buscar sí, reemplazar no                          */
/* ====================================================================== */
console.log("· página bloqueada");
{
  const { ctx, page } = await conAlmacen([]);
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, {
      title: "Bloqueada",
      blocks: [{ id: "b1", type: "paragraph", html: "hola mundo hola", indent: 0 }],
    });
    st.toggleLock(id);
    st.selectPage(id);
  });
  await page.waitForTimeout(400);
  await page.keyboard.press("Control+f");
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const barra = document.querySelector("[data-find-bar]");
    const toggle = barra?.querySelector("[data-find-toggle-replace]");
    return {
      abrio: !!barra,
      reemplazoVisible: !!barra?.querySelector("[data-find-replace]"),
      toggleDeshabilitado: toggle ? !!toggle.disabled : null,
      html: window.__nookStore.getState().pages[window.__nookStore.getState().selectedId].blocks[0].html,
    };
  });
  await page.keyboard.press("Escape");

  // y el historial tampoco puede escribir en una página bloqueada
  const historial = await page.evaluate(() => {
    const st = () => window.__nookStore.getState();
    const id = st().selectedId;
    const antes = st().pages[id].blocks[0].html;
    st().captureVersion(id);
    st().patchBlock(id, "b1", { html: "cambio posterior" });
    st().captureVersion(id);
    const version = (st().versions[id] ?? []).find((v) => v.blocks[0]?.html === antes);
    const resultado = version ? st().restoreVersion(id, version.id) : null;
    return { resultado, html: st().pages[id].blocks[0].html, bloqueada: !!st().pages[id].locked };
  });

  if (r.abrio && r.reemplazoVisible === false && r.toggleDeshabilitado === true) {
    ok("en una página bloqueada se busca pero no se reemplaza", "barra abierta · reemplazo cerrado");
  } else {
    mal("en una página bloqueada se busca pero no se reemplaza", JSON.stringify(r));
  }
  if (historial.resultado === false && historial.html === "cambio posterior") {
    ok("una página bloqueada no se restaura desde el historial", "restoreVersion → false · texto intacto");
  } else {
    mal("una página bloqueada no se restaura desde el historial", JSON.stringify(historial));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 10. borrar de a una libera historial, posición y despliegue            */
/* ====================================================================== */
console.log("· borrar de a una");
{
  const { ctx, page } = await conAlmacen([]);
  const r = await page.evaluate(() => {
    const st = () => window.__nookStore.getState();
    const id = st().createPage(null, {
      title: "Con historial",
      blocks: [{ id: "h1", type: "paragraph", html: "versión 1", indent: 0 }],
    });
    st().selectPage(id);
    st().captureVersion(id);
    st().patchBlock(id, "h1", { html: "versión 2" });
    st().captureVersion(id);
    st().savePosition(id, 420);
    st().toggleExpanded(id);
    const antes = Object.keys(st().versions).includes(id);
    st().trashPage(id);
    st().deletePermanently(id);
    const ahora = st();
    return {
      antes,
      versiones: Object.keys(ahora.versions).filter((x) => x === id).length,
      posicion: id in ahora.reading.positions,
      expandido: id in ahora.expanded,
      enDisco: (localStorage.getItem("nook-versions-v1") ?? "").includes(id),
    };
  });
  if (r.antes && r.versiones === 0 && !r.posicion && !r.expandido && !r.enDisco) {
    ok("borrar una página de la papelera libera su historial y sus punteros", "historial en memoria y en disco: 0");
  } else {
    mal("borrar una página de la papelera libera su historial y sus punteros", JSON.stringify(r));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 11. Markdown importado: sin enlaces ejecutables                        */
/* ====================================================================== */
console.log("· Markdown importado");
{
  const { ctx, page, errores } = await conAlmacen([]);
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const id = st.createPage(null, { title: "Pegado", blocks: [{ id: "b1", type: "paragraph", html: "", indent: 0 }] });
    st.selectPage(id);
    window.__pagina = id;
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const p = window.__nookStore.getState().pages[window.__pagina];
    const b = p.blocks[0];
    const host =
      document.querySelector(`[data-block-id="${b.id}"] [contenteditable]`) ??
      document.querySelector(`[data-block-id="${b.id}"]`);
    host.focus();
    const dt = new DataTransfer();
    dt.setData("text/plain", "- uno\n- [tocado](javascript:window.__pwn=1)\n- [bien](https://ejemplo.com)");
    host.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const p = window.__nookStore.getState().pages[window.__pagina];
    const htmls = p.blocks.map((b) => b.html);
    return {
      htmls,
      anclaPeligrosa: htmls.some((h) => /<a[^>]+href\s*=\s*"\s*javascript:/i.test(h)),
      anclaSegura: htmls.some((h) => /<a href="https:\/\/ejemplo\.com">bien<\/a>/.test(h)),
      pwn: window.__pwn ?? null,
    };
  });
  if (!r.anclaPeligrosa && r.anclaSegura && r.pwn === null && errores.length === 0) {
    ok("un enlace `javascript:` pegado queda como texto", "el enlace https sigue siendo enlace");
  } else {
    mal("un enlace `javascript:` pegado queda como texto", JSON.stringify({ ...r, errores }).slice(0, 300));
  }
  await ctx.close();
}

/* ====================================================================== */
/* 12. el enlace que copia «Compartir» es el de esta app                  */
/* ====================================================================== */
console.log("· enlace de compartir");
{
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__nookStore.getState().setUI({ shareOpen: true }));
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /Copiar enlace/i }).first().click();
  await page.waitForTimeout(400);
  const r = await page.evaluate(async () => ({
    copiado: await navigator.clipboard.readText(),
    id: window.__nookStore.getState().selectedId,
  }));
  const copiado = r.copiado;
  const esperado = `${BASE}/?p=${r.id}`;
  if (copiado === esperado) ok("«Compartir» copia el enlace de esta app", copiado);
  else mal("«Compartir» copia el enlace de esta app", `copió «${copiado}», se esperaba «${esperado}»`);
  await ctx.close();
}

/* ====================================================================== */
/* 13. respaldo con miembros y adjuntos repetidos                         */
/* ====================================================================== */
console.log("· miembros repetidos");
{
  const persona = (id, email) => ({
    id,
    name: "Persona " + id,
    email,
    initials: "PP",
    color: "blue",
    role: "editor",
    joinedAt: "2026-01-01T00:00:00.000Z",
  });
  const crudo = JSON.stringify({
    state: {
      pages: { pg_a: paginaBase() },
      selectedId: "pg_a",
      members: [
        persona("m1", "ana@ejemplo.com"),
        persona("m1", "ana@ejemplo.com"),
        persona("m2", "ana@ejemplo.com"),
        persona("m3", "beto@ejemplo.com"),
      ],
      files: [
        { id: "f1", name: "a.txt", mime: "text/plain", size: 1, folderId: null, createdAt: 1 },
        { id: "f1", name: "a.txt", mime: "text/plain", size: 1, folderId: null, createdAt: 1 },
      ],
    },
    version: 3,
  });
  const { ctx, page, errores } = await conAlmacen([["nook-workspace-v2", crudo]]);
  await page.evaluate(() => window.__nookStore.getState().setUI({ settingsOpen: true }));
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const s = window.__nookStore.getState();
    return { miembros: s.members.map((m) => m.email), archivos: s.files.length };
  });
  const sinRepetidos = new Set(r.miembros).size === r.miembros.length && r.archivos === 1;
  if (sinRepetidos && r.miembros.length === 2 && errores.length === 0) {
    ok("un respaldo con miembros repetidos se abre sin duplicados", `${r.miembros.join(", ")} · ${r.archivos} archivo`);
  } else {
    mal("un respaldo con miembros repetidos se abre sin duplicados", JSON.stringify({ ...r, errores }));
  }
  await ctx.close();
}

await browser.close();

for (const r of res) console.log((r.ok ? "  ok  " : " FALLA") + "  " + r.n + (r.d ? `  ·  ${r.d}` : ""));
const fallas = res.filter((r) => !r.ok);
console.log(`\n${res.length - fallas.length}/${res.length} comprobaciones`);
process.exit(fallas.length ? 1 : 0);
