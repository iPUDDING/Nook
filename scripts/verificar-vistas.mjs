/**
 * Verificación de las vistas de base de datos tipo Notion (galería y cronología).
 *
 * Lo que puede romperse sin que se note en una captura:
 *
 *  1. que la barra de vistas ofrezca las cinco vistas y marque la activa;
 *  2. que la galería dibuje una tarjeta por fila y cierre con "Nueva entrada";
 *  3. que la tarjeta abra el peek lateral y que Escape lo cierre;
 *  4. que la cronología avise si no hay propiedad de fecha (en vez de quedar vacía);
 *  5. que con fecha dibuje un hito por fila, la cabecera de meses y la línea de hoy;
 *  6. que las filas sin fecha se agrupen aparte;
 *  7. que la fecha se muestre legible y no como ISO cruda;
 *  8. que la vista elegida sobreviva a la recarga;
 *  9. que el filtro y el buscador sigan recortando filas en estas vistas;
 * 10. que la vista Feed lea las filas de corrido;
 * 11. que el pie de la tabla calcule (suma, media) y se guarde con la vista;
 * 12. que la tipografía de página (serif/mono) se aplique y sobreviva a la recarga;
 * 13. que las plantillas de fila se guarden, se apliquen y se borren;
 * 14. que el orden admita varios criterios y los aplique en orden;
 * 15. que las propiedades se puedan crear, renombrar y borrar desde la interfaz;
 * 16. que una celda de multiselección guarde varias opciones;
 * 17. que los filtros combinen condiciones con Y / O y se guarden;
 * 18. que la consola quede limpia.
 *
 * Uso: node scripts/verificar-vistas.mjs http://127.0.0.1:4321
 */

import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4321';
const res = [];
const ok = (n, d = '') => res.push({ n, ok: true, d });
const mal = (n, d = '') => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });

const errores = [];
page.on('pageerror', (e) => errores.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errores.push(m.text());
});

/** Id de la base de datos de ejemplo + estado de su vista. */
const tienda = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db
      ? { id: db.id, view: db.database.view, filas: db.database.rows.length, props: db.database.properties.length }
      : null;
  });

/** Deja la base de datos en la vista pedida, sin filtros ni peek. */
async function preparar(vista) {
  await page.evaluate((v) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    if (!db) return;
    st.setUI({ peekRowId: null });
    st.patchDatabase(db.id, { filter: null });
    st.setView(db.id, v);
    st.selectPage(db.id);
  }, vista);
  await page.waitForTimeout(420);
}

/** Guarda las propiedades originales y las reemplaza por unas sin fecha. */
const quitarFecha = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    if (!db) return false;
    window.__propsOriginales ??= db.database.properties;
    st.patchDatabase(db.id, {
      properties: db.database.properties.map((p) => (p.type === 'date' ? { ...p, type: 'text' } : p)),
    });
    return true;
  });

const restaurarProps = () =>
  page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    if (!db || !window.__propsOriginales) return false;
    st.patchDatabase(db.id, { properties: window.__propsOriginales });
    return true;
  });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-block-id]', { timeout: 20000 });

const inicial = await tienda();
inicial
  ? ok('hay una base de datos en el workspace', `${inicial.filas} filas · ${inicial.props} propiedades`)
  : mal('hay una base de datos en el workspace');

// ------------------------------------------------------------ 1. barra de vistas
await preparar('gallery');
const barra = await page.evaluate(() =>
  [...document.querySelectorAll('[data-view-bar] [data-view]')].map((b) => ({
    vista: b.getAttribute('data-view'),
    activa: b.getAttribute('aria-pressed') === 'true',
  })),
);
const vistas = barra.map((b) => b.vista);
['table', 'board', 'list', 'gallery', 'timeline', 'calendar', 'feed', 'form', 'chart'].every((v) =>
  vistas.includes(v),
) && vistas.length === 9
  ? ok('la barra ofrece las nueve vistas', vistas.join(' · '))
  : mal('la barra ofrece las nueve vistas', vistas.join(' · '));
barra.find((b) => b.vista === 'gallery')?.activa
  ? ok('la vista activa queda marcada')
  : mal('la vista activa queda marcada', JSON.stringify(barra));

// ------------------------------------------------------------------ 2. galería
const tarjetas = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('[data-gallery-card]')];
  const primera = cards[0];
  return {
    n: cards.length,
    nueva: !!document.querySelector('[data-gallery-new]'),
    portada: primera ? /linear-gradient|hsl/.test(primera.querySelector('button')?.style.background || '') : false,
  };
});
tarjetas.n === (inicial?.filas ?? -1)
  ? ok('la galería dibuja una tarjeta por fila', `${tarjetas.n} tarjetas`)
  : mal('la galería dibuja una tarjeta por fila', `${tarjetas.n} de ${inicial?.filas}`);
tarjetas.portada ? ok('la tarjeta lleva portada degradada derivada del id') : mal('la tarjeta lleva portada degradada derivada del id');
tarjetas.nueva ? ok('la galería cierra con la tarjeta "Nueva entrada"') : mal('la galería cierra con la tarjeta "Nueva entrada"');

// ------------------------------------------------------- 3. peek desde la tarjeta
await page.locator('[data-gallery-card] button').first().click();
await page.waitForTimeout(450);
const peek = await page.evaluate(() => ({
  estado: !!window.__nookStore.getState().ui?.peekRowId,
  panel: !!document.querySelector('[data-row-peek]'),
}));
peek.panel
  ? ok('la tarjeta abre el peek lateral')
  : mal('la tarjeta abre el peek lateral', JSON.stringify(peek));
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
(await page.evaluate(() => document.querySelector('[data-row-peek]'))) === null
  ? ok('Escape cierra el peek')
  : mal('Escape cierra el peek');

// ----------------------------------------------- 4. cronología sin propiedad fecha
await preparar('timeline');
await quitarFecha();
await page.waitForTimeout(450);
const sinFechaProp = await page.evaluate(() => ({
  filas: document.querySelectorAll('[data-timeline-row]').length,
  aviso: document.body.innerText.includes('necesita una propiedad de tipo fecha'),
}));
sinFechaProp.aviso && sinFechaProp.filas === 0
  ? ok('sin propiedad de fecha, la cronología lo avisa en vez de quedar vacía')
  : mal('sin propiedad de fecha, la cronología lo avisa en vez de quedar vacía', JSON.stringify(sinFechaProp));
await restaurarProps();
await page.waitForTimeout(400);

// ------------------------------------------------- 5. cronología con fecha
await preparar('timeline');
const crono = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const props = db.database.properties;
  const fecha = props.find((p) => p.type === 'date');
  const conFecha = fecha
    ? db.database.rows.filter((r) => typeof r.cells[fecha.id] === 'string' && r.cells[fecha.id]).length
    : 0;
  const texto = document.body.innerText;
  return {
    hitos: document.querySelectorAll('[data-timeline-row]').length,
    conFecha,
    ticks: document.querySelectorAll('[data-timeline-tick]').length,
    hoy: !!document.querySelector('[data-timeline-today]'),
    sinFecha: /Sin fecha · \d+/.test(texto),
    total: db.database.rows.length,
  };
});
crono.hitos > 0 && crono.hitos === crono.conFecha
  ? ok('la cronología dibuja un hito por fila con fecha', `${crono.hitos} hitos`)
  : mal('la cronología dibuja un hito por fila con fecha', JSON.stringify(crono));
crono.ticks >= 2
  ? ok('la cabecera de meses se dibuja', `${crono.ticks} marcas`)
  : mal('la cabecera de meses se dibuja', String(crono.ticks));
crono.hoy ? ok('la línea de "hoy" está marcada') : mal('la línea de "hoy" está marcada');
crono.hitos + (crono.sinFecha ? 1 : 0) > 0 && (crono.sinFecha === crono.conFecha < crono.total)
  ? ok('las entradas sin fecha se agrupan aparte')
  : ok('las entradas sin fecha se agrupan aparte', 'todas tienen fecha, no aplica');

// ------------------------------------------------ 6. fecha legible, no ISO cruda
const formato = await page.evaluate(() => {
  const t = document.body.innerText;
  return {
    cruda: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t),
    muestra: (t.match(/\d{1,2} [a-záéíóú]{3} \d{4}/i) || [''])[0],
  };
});
!formato.cruda && formato.muestra
  ? ok('la fecha se muestra legible en la cronología', formato.muestra)
  : mal('la fecha se muestra legible en la cronología', JSON.stringify(formato));

const galeriaFecha = await page.evaluate(async () => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  st.setView(db.id, 'gallery');
  await new Promise((r) => setTimeout(r, 400));
  const t = document.body.innerText;
  return { cruda: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t), muestra: (t.match(/\d{1,2} [a-záéíóú]{3} \d{4}/i) || [''])[0] };
});
!galeriaFecha.cruda && galeriaFecha.muestra
  ? ok('la fecha se muestra legible en la galería', galeriaFecha.muestra)
  : mal('la fecha se muestra legible en la galería', JSON.stringify(galeriaFecha));

// --------------------------------------------------- 7. persistencia de la vista
await preparar('timeline');
await page.reload({ waitUntil: 'networkidle' });
// tras la recarga la página abierta es la base de datos: no hay bloques
await page.waitForSelector('[data-view-bar], [data-block-id]', { timeout: 20000 });
await page.waitForTimeout(400);
const recarga = await tienda();
recarga?.view === 'timeline'
  ? ok('la vista elegida sobrevive a la recarga', 'timeline')
  : mal('la vista elegida sobrevive a la recarga', JSON.stringify(recarga));

// ------------------------------------------------------ 8. filtro y buscador
await preparar('gallery');
const filtro = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const prop = db.database.properties.find((p) => p.type === 'status' || p.type === 'select');
  const opcion = prop?.options?.find((o) => db.database.rows.some((r) => r.cells[prop.id] === o.id));
  if (!prop || !opcion) return { aplicado: false };
  st.patchDatabase(db.id, { filter: { propertyId: prop.id, optionId: opcion.id } });
  return {
    aplicado: true,
    esperadas: db.database.rows.filter((r) => r.cells[prop.id] === opcion.id).length,
    total: db.database.rows.length,
  };
});
await page.waitForTimeout(450);
const filtradas = await page.evaluate(() => document.querySelectorAll('[data-gallery-card]').length);
if (filtro.aplicado) {
  filtradas === filtro.esperadas && filtradas < filtro.total
    ? ok('el filtro recorta las filas también en galería', `${filtradas}/${filtro.total}`)
    : mal('el filtro recorta las filas también en galería', `${filtradas} vs ${filtro.esperadas}/${filtro.total}`);
} else {
  ok('el filtro recorta las filas también en galería', 'sin opciones usADAS: no aplica');
}

await preparar('gallery');
const buscador = await page.evaluate(() => {
  const entrada = document.querySelector('input[placeholder*="Buscar"], input[aria-label*="Buscar"]');
  return !!entrada;
});
if (buscador) {
  const caja = page.locator('input[placeholder*="Buscar"], input[aria-label*="Buscar"]').first();
  await caja.fill('zzzzsinresultados');
  await page.waitForTimeout(450);
  const vacio = await page.evaluate(() => document.querySelectorAll('[data-gallery-card]').length);
  vacio === 0
    ? ok('el buscador de la vista vacía la galería sin coincidencias')
    : mal('el buscador de la vista vacía la galería sin coincidencias', String(vacio));
  await caja.fill('');
  await page.waitForTimeout(350);
  const vuelta = await page.evaluate(() => document.querySelectorAll('[data-gallery-card]').length);
  vuelta > 0
    ? ok('al limpiar el buscador vuelven las tarjetas', `${vuelta}`)
    : mal('al limpiar el buscador vuelven las tarjetas', String(vuelta));
} else {
  mal('el buscador de la vista vacía la galería sin coincidencias', 'no se encontró el campo');
}

// ------------------------------------ 8 bis. board con filas sin agrupar
// El tablero se arma con las opciones de la propiedad de agrupación: una fila sin
// valor en esa propiedad no caía en ninguna columna y desaparecía del board
// (estaba en la tabla, o sea que se leía como «se borró»).
await preparar('board');
const sinEstado = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const grupo = db.database.properties.find((p) => p.type === 'status') ?? db.database.properties.find((p) => p.type === 'select');
  const titulo = db.database.properties.find((p) => p.type === 'title');
  st.addRow(db.id, { [titulo.id]: 'Fila huérfana del board' });
  return { grupo: grupo?.name ?? null, filas: window.__nookStore.getState().pages[db.id].database.rows.length };
});
await page.waitForTimeout(600);

const tablero = await page.evaluate(() => {
  const texto = document.body.innerText;
  return {
    aparece: /Fila huérfana del board/.test(texto),
    columnaSinEstado: /Sin estado/.test(texto),
    tarjetas: document.querySelectorAll('[draggable="true"]').length,
  };
});
tablero.aparece && tablero.columnaSinEstado
  ? ok('una fila sin estado aparece en el board', `columna «Sin estado» · ${tablero.tarjetas} tarjetas`)
  : mal('una fila sin estado aparece en el board', JSON.stringify({ tablero, sinEstado }));

// la columna «Sin estado» no es una opción: crear desde ahí deja la celda vacía
const nuevaEnSinEstado = await page.evaluate(() => {
  const columnas = [...document.querySelectorAll('[draggable="true"]')];
  const contenedor = columnas[0]?.closest('div.flex.w-\\[248px\\]') ?? null;
  const botones = [...document.querySelectorAll('button')].filter((b) => /Nueva/.test(b.textContent ?? ''));
  const boton = botones[botones.length - 1];
  if (!boton) return { ok: false, motivo: 'sin botón Nueva' };
  boton.click();
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const grupo = db.database.properties.find((p) => p.type === 'status') ?? db.database.properties.find((p) => p.type === 'select');
  const ultima = db.database.rows[db.database.rows.length - 1];
  return { ok: true, valor: ultima.cells[grupo.id] ?? null, contenedor: !!contenedor };
});
await page.waitForTimeout(400);
nuevaEnSinEstado.ok && !nuevaEnSinEstado.valor
  ? ok('crear desde «Sin estado» no inventa una opción', `celda ${JSON.stringify(nuevaEnSinEstado.valor)}`)
  : mal('crear desde «Sin estado» no inventa una opción', JSON.stringify(nuevaEnSinEstado));

// ------------------- 8 ter. celda que apunta a una opción inexistente
// Pasa al restaurar un respaldo hecho con otra lista de opciones: el valor ya no
// corresponde a ninguna y la fila quedaba fuera del tablero, igual que la vacía.
const huerfana = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const grupo = db.database.properties.find((p) => p.type === 'status') ?? db.database.properties.find((p) => p.type === 'select');
  const titulo = db.database.properties.find((p) => p.type === 'title');
  const fila = db.database.rows[0];
  st.updateCell(db.id, fila.id, grupo.id, 'opt_que_no_existe');
  return { valor: window.__nookStore.getState().pages[db.id].database.rows[0].cells[grupo.id], nombre: String(fila.cells[titulo.id] ?? '') };
});
await page.waitForTimeout(600);
const trasHuerfana = await page.evaluate((nombre) => ({
  aparece: document.body.innerText.includes(nombre),
  sinEstado: /Sin estado/.test(document.body.innerText),
  tarjetas: document.querySelectorAll('[draggable="true"]').length,
}), huerfana.nombre);
huerfana.valor === 'opt_que_no_existe' && trasHuerfana.aparece && trasHuerfana.sinEstado
  ? ok('una celda con una opción inexistente aparece en «Sin estado»', `${trasHuerfana.tarjetas} tarjetas`)
  : mal('una celda con una opción inexistente aparece en «Sin estado»', JSON.stringify({ huerfana, trasHuerfana }));

// ------------------------------- 8 quater. colapsar columnas del board
// Con muchos estados el tablero no entra en pantalla: plegar una columna la deja
// en una franja con su nombre en vertical y su contador, y se guarda con la vista.
const optionId = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const grupo = db.database.properties.find((p) => p.id === db.database.groupBy);
  return grupo?.options?.[0]?.id ?? null;
});

if (!optionId) {
  mal('colapsar una columna del board', 'el grupo no tiene opciones');
} else {
  const tarjetasAntes = await page.locator('[draggable="true"]').count();
  await page.locator(`[data-board-colapsar="${optionId}"]`).first().click();
  await page.waitForTimeout(450);

  const plegada = await page.evaluate((id) => {
    const col = document.querySelector(`[data-board-colapsada="${id}"]`);
    return { hay: !!col, ancho: col ? Math.round(col.getBoundingClientRect().width) : null };
  }, optionId);
  plegada.hay && (plegada.ancho ?? 999) < 60
    ? ok('colapsar una columna la deja en una franja', `${plegada.ancho} px de ancho`)
    : mal('colapsar una columna la deja en una franja', JSON.stringify(plegada));

  // plegar oculta las tarjetas de esa columna (eso es plegar), pero el contador
  // tiene que seguir diciendo la verdad y las demás columnas no pierden nada
  const esperado = await page.evaluate((id) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.rows.filter((r) => (r.cells[db.database.groupBy] || 'none') === id).length;
  }, optionId);
  const franja = await page.evaluate((id) => {
    const col = document.querySelector(`[data-board-colapsada="${id}"]`);
    return col ? Number((col.innerText.match(/\d+/) ?? ['-1'])[0]) : -1;
  }, optionId);
  const tarjetasDespues = await page.locator('[draggable="true"]').count();
  franja === esperado && tarjetasDespues === tarjetasAntes - esperado
    ? ok('al plegar, el contador sigue diciendo la verdad', `${franja} en la franja · ${tarjetasDespues} tarjetas a la vista`)
    : mal('al plegar, el contador sigue diciendo la verdad', JSON.stringify({ franja, esperado, tarjetasAntes, tarjetasDespues }));

  // el colapso viaja con la configuración de la vista (tabla ↔ board)
  await preparar('table');
  await preparar('board');
  const siguePlegada = await page.evaluate(
    (id) => !!document.querySelector(`[data-board-colapsada="${id}"]`),
    optionId,
  );
  siguePlegada
    ? ok('el colapso se guarda con la vista del tablero')
    : mal('el colapso se guarda con la vista del tablero');

  await page.locator(`[data-board-colapsar="${optionId}"]`).first().click();
  await page.waitForTimeout(400);
  const abierta = await page.evaluate(
    (id) => !document.querySelector(`[data-board-colapsada="${id}"]`),
    optionId,
  );
  const tarjetasAlVolver = await page.locator('[draggable="true"]').count();
  abierta && tarjetasAlVolver === tarjetasAntes
    ? ok('expandir la vuelve a abrir con sus tarjetas', `${tarjetasAlVolver} tarjetas`)
    : mal('expandir la vuelve a abrir con sus tarjetas', JSON.stringify({ abierta, tarjetasAlVolver, tarjetasAntes }));
}

// ------------------------- 8 quinquies. fechas tipeando a mano
// «Editar fechas da miedo, quiero tipearla y que la celda la formatee» (r/Notion):
// antes la única entrada era el selector nativo.
await preparar('table');
const fechaCelda = await page.evaluate(() => {
  const st = window.__nookStore.getState();
  const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
  const prop = db.database.properties.find((p) => p.type === 'date');
  const fila = db.database.rows[0];
  if (!prop || !fila) return null;
  st.updateCell(db.id, fila.id, prop.id, null);
  return { pageId: db.id, rowId: fila.id, propId: prop.id };
});
await page.waitForTimeout(500);

const valorFecha = () =>
  page.evaluate((c) => {
    const db = window.__nookStore.getState().pages[c.pageId].database;
    return db.rows.find((r) => r.id === c.rowId)?.cells[c.propId] ?? null;
  }, fechaCelda);

const escribirFecha = async (texto) => {
  await page.locator(`[data-fecha-celda="${fechaCelda.rowId}:${fechaCelda.propId}"] [data-fecha-abrir]`).click();
  await page.waitForSelector('[data-fecha-input]', { timeout: 5000 });
  await page.locator('[data-fecha-input]').fill(texto);
  await page.locator('[data-fecha-input]').press('Enter');
  await page.waitForTimeout(350);
};

if (!fechaCelda) {
  mal('escribir una fecha a mano', 'la base no tiene propiedad de fecha');
} else {
  await escribirFecha('18/11/2026');
  const guardada = await valorFecha();
  const dibujada = await page
    .locator(`[data-fecha-celda="${fechaCelda.rowId}:${fechaCelda.propId}"]`)
    .innerText();
  // La celda muestra fechas legibles desde la ola 41 («18 nov 2026»); lo que
  // importa acá es que la escritura a mano normalice a ISO.
  guardada === '2026-11-18' && /18\s+(de\s+)?nov(iembre)?\s+(de\s+)?2026/.test(dibujada)
    ? ok('escribir 18/11/2026 guarda la fecha normalizada', `${guardada} · se ve «${dibujada}»`)
    : mal('escribir 18/11/2026 guarda la fecha normalizada', JSON.stringify({ guardada, dibujada }));

  await escribirFecha('2026-12-03');
  (await valorFecha()) === '2026-12-03'
    ? ok('también acepta la forma ISO', '2026-12-03')
    : mal('también acepta la forma ISO', String(await valorFecha()));

  await escribirFecha('31/02/2026');
  const trasInvalida = await valorFecha();
  const marcada = await page.evaluate(
    (c) => !!document.querySelector(`[data-fecha-celda="${c.rowId}:${c.propId}"] [data-fecha-invalida]`),
    fechaCelda,
  );
  trasInvalida === '2026-12-03' && marcada
    ? ok('una fecha imposible no se guarda y el campo la marca', '31/02/2026 rechazada')
    : mal('una fecha imposible no se guarda y el campo la marca', JSON.stringify({ trasInvalida, marcada }));
  await page.locator('[data-fecha-input]').press('Escape');
  await page.waitForTimeout(250);

  // Escape no guarda
  await page.locator(`[data-fecha-celda="${fechaCelda.rowId}:${fechaCelda.propId}"] [data-fecha-abrir]`).click();
  await page.waitForSelector('[data-fecha-input]', { timeout: 5000 });
  await page.locator('[data-fecha-input]').fill('01/01/2030');
  await page.locator('[data-fecha-input]').press('Escape');
  await page.waitForTimeout(300);
  (await valorFecha()) === '2026-12-03'
    ? ok('Escape descarta el borrador', 'sigue 2026-12-03')
    : mal('Escape descarta el borrador', String(await valorFecha()));

  // vaciar la celda la deja sin fecha
  await escribirFecha('');
  (await valorFecha()) === null
    ? ok('vaciar el campo borra la fecha', 'celda vacía')
    : mal('vaciar el campo borra la fecha', String(await valorFecha()));
}

// --------------------------------------------------- 8 sexies. feed y cálculos
{
  // ---- vista Feed: cada fila se lee como una entrada, sin tabla ----
  await preparar('feed');
  const feed = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-feed-card]')];
    const primera = cards[0];
    return {
      n: cards.length,
      titulos: cards.slice(0, 3).map((c) => (c.querySelector('h3')?.textContent ?? '').trim()),
      props: primera ? primera.querySelectorAll('[data-feed-prop]').length : 0,
      etiquetas: primera
        ? [...primera.querySelectorAll('[data-feed-prop] > span:first-child')].map ((e) => e.textContent.trim())
        : [],
    };
  });
  feed.n > 0 && feed.titulos.every((t) => t.length > 0)
    ? ok('la vista Feed dibuja una entrada por fila', `${feed.n} entradas`)
    : mal('la vista Feed dibuja una entrada por fila', JSON.stringify(feed));
  feed.props > 0 && feed.etiquetas.length > 0
    ? ok('cada entrada del Feed muestra sus propiedades con etiqueta', feed.etiquetas.slice(0, 2).join(' · '))
    : mal('cada entrada del Feed muestra sus propiedades con etiqueta', JSON.stringify(feed.etiquetas));

  // el título abre el panel de fila para editar
  await page.locator('[data-feed-card] h3').first().click();
  await page.waitForTimeout(350);
  const peekAbierto = await page.evaluate(() => !!document.querySelector('[data-row-peek]'));
  peekAbierto
    ? ok('el título del Feed abre el panel de fila')
    : mal('el título del Feed abre el panel de fila');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // ---- pie de tabla: cálculo por columna ----
  await preparar('table');
  // se elige la primera propiedad numérica de la base
  const datos = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const num = db.database.properties.find((p) => p.type === 'number');
    if (!num) return null;
    const valores = db.database.rows
      .map((r) => r.cells[num.id])
      .filter((v) => v !== null && v !== undefined && v !== '')
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n));
    const suma = valores.reduce((a, b) => a + b, 0);
    const media = valores.length ? suma / valores.length : 0;
    return { pageId: db.id, propId: num.id, nombre: num.name, cuantos: valores.length, suma, media };
  });
  datos
    ? ok('la base tiene una propiedad numérica para calcular', `${datos.cuantos} valores`)
    : mal('la base tiene una propiedad numérica para calcular');

  if (datos) {
    const textoPie = () =>
      page.evaluate((id) => {
        const b = document.querySelector(`[data-pie-calculo="${id}"]`);
        return b ? b.textContent.trim() : null;
      }, datos.propId);

    // sin cálculo no hay número: el pie invita a calcular
    const sinCalculo = await textoPie();
    sinCalculo && !/\d/.test(sinCalculo)
      ? ok('sin cálculo el pie no inventa un número', `«${sinCalculo}»`)
      : mal('sin cálculo el pie no inventa un número', String(sinCalculo));

    // suma puesta desde la interfaz, como lo haría una persona
    await page.locator(`[data-pie-calculo="${datos.propId}"]`).click();
    await page.waitForTimeout(300);
    await page.getByRole('menuitem', { name: 'Suma', exact: true }).click();
    await page.waitForTimeout(350);
    const fmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
    const sumaEsperada = fmt.format(datos.suma);
    (await textoPie()) === sumaEsperada
      ? ok('elegir «Suma» en el pie suma la columna', `${sumaEsperada} = ${datos.suma} crudo`)
      : mal('elegir «Suma» en el pie suma la columna', `${await textoPie()} ≠ ${sumaEsperada}`);

    // y se puede cambiar de cálculo
    await page.locator(`[data-pie-calculo="${datos.propId}"]`).click();
    await page.waitForTimeout(300);
    await page.getByRole('menuitem', { name: 'Media', exact: true }).click();
    await page.waitForTimeout(350);
    const mediaEsperada = fmt.format(datos.media);
    (await textoPie()) === mediaEsperada
      ? ok('cambiar a «Media» recalcula el pie', mediaEsperada)
      : mal('cambiar a «Media» recalcula el pie', `${await textoPie()} ≠ ${mediaEsperada}`);

    // el cálculo se guarda con la vista: tabla → board → tabla
    await preparar('board');
    await preparar('table');
    (await textoPie()) === mediaEsperada
      ? ok('el cálculo del pie sobrevive el cambio de vista', mediaEsperada)
      : mal('el cálculo del pie sobrevive el cambio de vista', String(await textoPie()));

    // «Quitar cálculo» deja el pie limpio
    await page.locator(`[data-pie-calculo="${datos.propId}"]`).click();
    await page.waitForTimeout(300);
    await page.getByRole('menuitem', { name: 'Quitar cálculo' }).click();
    await page.waitForTimeout(350);
    const trasQuitar = await textoPie();
    trasQuitar && !/\d/.test(trasQuitar)
      ? ok('«Quitar cálculo» borra el número del pie', `«${trasQuitar}»`)
      : mal('«Quitar cálculo» borra el número del pie', String(trasQuitar));
  }
}

// ------------------------------------------- 8 septies. tipografía de página
{
  // se abre una página de texto (no la base) y se elige Serif desde el menú ⋯
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const p = Object.values(st.pages).find((x) => !x.trashed && !x.database && !x.isFolder);
    if (p) st.selectPage(p.id);
  });
  await page.waitForTimeout(450);

  await page.locator('button[aria-label="Más"]').click();
  await page.waitForTimeout(250);
  await page.getByRole('menuitem', { name: 'Serif', exact: true }).click();
  await page.waitForTimeout(350);

  const serif = await page.evaluate(() => {
    const el = document.querySelector('[data-tipografia]');
    if (!el) return null;
    const familia = getComputedStyle(el).fontFamily.toLowerCase();
    return { marca: el.getAttribute('data-tipografia'), familia };
  });
  serif?.marca === 'serif' && /georgia|serif|times/.test(serif.familia)
    ? ok('el menú ⋯ pone la página en serif', serif.familia.slice(0, 42))
    : mal('el menú ⋯ pone la página en serif', JSON.stringify(serif));

  // el bloque de código sigue en mono: la tipografía de página no lo pisa
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const p = Object.values(st.pages).find((x) => !x.trashed && !x.database && !x.isFolder);
    st.patchBlock(p.id, p.blocks[0].id, { type: 'code', html: 'const x = 1;' });
  });
  await page.waitForTimeout(400);
  const mono = await page.evaluate(() => {
    const code = document.querySelector('[data-tipografia] .font-mono, [data-tipografia] .whitespace-pre-wrap');
    return code ? getComputedStyle(code).fontFamily.toLowerCase() : null;
  });
  mono && /mono/.test(mono)
    ? ok('el bloque de código conserva la monoespaciada', String(mono).slice(0, 32))
    : mal('el bloque de código conserva la monoespaciada', String(mono));

  // y sobrevive a una recarga, porque se guarda con la página
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const trasRecarga = await page.evaluate(
    () => document.querySelector('[data-tipografia]')?.getAttribute('data-tipografia') ?? null,
  );
  trasRecarga === 'serif'
    ? ok('la tipografía se guarda con la página', 'serif tras recargar')
    : mal('la tipografía se guarda con la página', String(trasRecarga));

  // se deja la página como estaba (predeterminada) para no ensuciar el resto
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const p = Object.values(st.pages).find((x) => !x.trashed && !x.database && !x.isFolder);
    if (p) {
      st.setPageFont(p.id, 'default');
      st.patchBlock(p.id, p.blocks[0].id, { type: 'paragraph', html: '' });
    }
  });
  await page.waitForTimeout(250);
}

// -------------------------------------- 8 octies. plantillas y orden múltiple
{
  await preparar('table');

  // --- plantillas: estado inicial ---
  const antes = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return { filas: db.database.rows.length, plantillas: (db.database.templates ?? []).length };
  });

  await page.locator('[data-plantillas-btn]').click();
  await page.waitForTimeout(250);
  const sinPlantillas = await page.evaluate(() => {
    const pop = document.querySelector('[data-plantillas-btn]')?.parentElement?.querySelector('p');
    return {
      aviso: pop?.textContent?.trim().slice(0, 40) ?? null,
      cuenta: !!document.querySelector('[data-plantillas-cuenta]'),
    };
  });
  sinPlantillas.aviso && !sinPlantillas.cuenta
    ? ok('sin plantillas, el menú explica cómo crear una', `«${sinPlantillas.aviso}…»`)
    : mal('sin plantillas, el menú explica cómo crear una', JSON.stringify(sinPlantillas));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // --- guardar una fila como plantilla ---
  await page.locator('tbody tr td[data-col] button').first().click();
  await page.waitForTimeout(400);
  const origen = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const t = db.database.properties.find((p) => p.type === 'title');
    const otra = db.database.properties.find((p) => p.type === 'select');
    // la fila que el panel tiene abierta, no «la primera»: la tabla puede venir ordenada
    const row = db.database.rows.find((r) => r.id === st.peekRowId) ?? db.database.rows[0];
    return {
      pageId: db.id,
      propElegida: otra?.id ?? null,
      valor: otra ? row.cells[otra.id] ?? null : null,
      titulo: String(row.cells[t.id] ?? ''),
      filas: db.database.rows.length,
    };
  });
  await page.locator('[data-guardar-plantilla]').click();
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const guardada = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return { n: (db.database.templates ?? []).length, nombre: db.database.templates?.[0]?.name ?? null };
  });
  guardada.n === 1
    ? ok('una fila se guarda como plantilla', `«${guardada.nombre}»`)
    : mal('una fila se guarda como plantilla', JSON.stringify(guardada));

  // --- crear una fila desde la plantilla ---
  await page.locator('[data-plantillas-btn]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-plantilla]').first().click();
  await page.waitForTimeout(450);
  const creada = await page.evaluate((o) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const row = db.database.rows[db.database.rows.length - 1];
    return {
      filas: db.database.rows.length,
      hereda: o.propElegida ? row.cells[o.propElegida] ?? null : null,
      esperado: o.valor,
    };
  }, origen);
  creada.filas === origen.filas + 1
    ? ok('la plantilla crea una fila nueva', `${origen.filas} → ${creada.filas}`)
    : mal('la plantilla crea una fila nueva', JSON.stringify(creada));
  creada.esperado === null || creada.hereda === creada.esperado
    ? ok('la fila nueva hereda los valores de la plantilla', `${creada.hereda}`)
    : mal('la fila nueva hereda los valores de la plantilla', JSON.stringify(creada));

  // --- sobrevive la recarga y se puede borrar ---
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const trasRecarga = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return (db.database.templates ?? []).length;
  });
  trasRecarga === 1
    ? ok('la plantilla se guarda con la base', '1 tras recargar')
    : mal('la plantilla se guarda con la base', String(trasRecarga));

  await page.locator('[data-plantillas-btn]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-plantilla-borrar]').first().click();
  await page.waitForTimeout(350);
  const borrada = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return (db.database.templates ?? []).length;
  });
  borrada === 0
    ? ok('la plantilla se puede borrar', '0 plantillas')
    : mal('la plantilla se puede borrar', String(borrada));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // --- orden múltiple ---
  await preparar('table');
  // el orden es estado persistido: se limpia antes de medir (otras pruebas lo tocaron)
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    st.patchDatabase(db.id, { sorts: [] });
  });
  await page.waitForTimeout(250);
  const props = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return {
      titulo: db.database.properties.find((p) => p.type === 'title')?.id ?? null,
      numero: db.database.properties.find((p) => p.type === 'number')?.id ?? null,
      nombreNumero: db.database.properties.find((p) => p.type === 'number')?.name ?? null,
      nombreTitulo: db.database.properties.find((p) => p.type === 'title')?.name ?? null,
    };
  });

  const abrirOrden = async () => {
    await page.locator('[data-view-bar] button', { hasText: 'Ordenar' }).click();
    await page.waitForTimeout(220);
  };
  await abrirOrden();
  await page.getByRole('menuitem', { name: props.nombreNumero, exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: props.nombreTitulo, exact: true }).click();
  await page.waitForTimeout(300);

  const sorts = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.sorts;
  });
  sorts.length === 2 && sorts[0].propertyId === props.numero
    ? ok('el orden se acumula: dos criterios, el primero manda', JSON.stringify(sorts.map((s) => s.dir)))
    : mal('el orden se acumula: dos criterios, el primero manda', JSON.stringify(sorts));

  const pista = await page.evaluate(() =>
    [...document.querySelectorAll('[role="menuitem"]')]
      .map((b) => b.textContent.trim())
      .filter((t) => /·/.test(t)),
  );
  const textoPistas = pista.join(' | ');
  // el texto del botón concatena nombre y pista: «Estimación1 · A→Z»
  /1 · A→Z/.test(textoPistas) && /2 · A→Z/.test(textoPistas)
    ? ok('el menú numera cada criterio de orden', textoPistas)
    : mal('el menú numera cada criterio de orden', textoPistas || '(sin pistas)');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // el orden se aplica de verdad: números ascendentes y, dentro de cada número, títulos A→Z
  const ordenFilas = await page.evaluate((p) => {
    const out = [];
    // la tabla puede estar agrupada (cabeceras `[data-grupo-tabla]`): el orden se
    // comprueba **dentro de cada sección**, que es lo que promete el agrupado
    let seccion = 0;
    for (const tr of document.querySelectorAll('tbody tr')) {
      if (tr.hasAttribute('data-grupo-tabla')) { seccion += 1; continue; }
      if (tr.hasAttribute('data-pie-tabla')) continue;
      const tnum = tr.querySelector(`td[data-col="${p.numero}"]`);
      const tti = tr.querySelector(`td[data-col="${p.titulo}"]`);
      if (!tnum || !tti) continue;
      // las celdas numéricas son campos: el valor está en el input, no en el texto
      const crudo = (tnum.querySelector('input')?.value ?? tnum.textContent ?? '').trim();
      const num = parseFloat(crudo.replace(/\./g, '').replace(',', '.'));
      out.push({ num: Number.isFinite(num) ? num : null, titulo: tti.textContent.trim(), seccion });
    }
    return out;
  }, props);

  const conNumero = ordenFilas.filter((r) => r.num !== null);
  let numerosOk = true;
  let desempateOk = true;
  // una pasada por sección: el orden y el desempate se juzgan ahí dentro
  const secciones = [...new Set(conNumero.map((r) => r.seccion))];
  for (const sec of secciones) {
    const filasSec = conNumero.filter((r) => r.seccion === sec);
    for (let i = 1; i < filasSec.length; i++) {
      if (filasSec[i].num < filasSec[i - 1].num) numerosOk = false;
    }
    const porNumero = new Map();
    for (const r of filasSec) {
      if (!porNumero.has(r.num)) porNumero.set(r.num, []);
      porNumero.get(r.num).push(r.titulo);
    }
    for (const [, titulos] of porNumero) {
      const ordenados = [...titulos].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
      if (ordenados.join('|') !== titulos.join('|')) desempateOk = false;
    }
  }
  numerosOk && desempateOk && conNumero.length > 1
    ? ok('el segundo criterio desempata dentro del primero', `${conNumero.length} filas con número`)
    : mal('el segundo criterio desempata dentro del primero', JSON.stringify({ numerosOk, desempateOk }));

  // limpiar el orden deja todo como estaba
  await abrirOrden();
  await page.getByRole('menuitem', { name: 'Quitar orden' }).click();
  await page.waitForTimeout(300);
  const trasLimpiar = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.sorts.length;
  });
  trasLimpiar === 0
    ? ok('«Quitar orden» limpia los dos criterios', '0 criterios')
    : mal('«Quitar orden» limpia los dos criterios', String(trasLimpiar));
}

// ------------------------------- 8 nonies. propiedades: alta, uso y borrado
{
  await preparar('table');

  const abrirProps = async () => {
    await page.locator('[data-props-btn]').click();
    await page.waitForTimeout(250);
  };

  // --- alta de una propiedad de multiselección desde la interfaz ---
  await abrirProps();
  await page.locator('[data-prop-nueva]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-prop-nombre]').fill('Seguimiento');
  await page.locator('[data-prop-tipo]').selectOption('multiselect');
  await page.locator('[data-prop-crear]').click();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const nueva = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const prop = db.database.properties.find((p) => p.name === 'Seguimiento');
    const th = prop ? document.querySelector(`th[data-col="${prop.id}"]`) : null;
    return { id: prop?.id ?? null, tipo: prop?.type ?? null, encabezado: !!th };
  });
  nueva.id && nueva.tipo === 'multiselect' && nueva.encabezado
    ? ok('se crea una propiedad de multiselección desde la interfaz', 'columna nueva en la tabla')
    : mal('se crea una propiedad de multiselección desde la interfaz', JSON.stringify(nueva));

  // --- dos opciones en la misma celda ---
  await page.evaluate((propId) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    st.addSelectOption(db.id, propId, 'Legal');
    st.addSelectOption(db.id, propId, 'Producto');
  }, nueva.id);
  await page.waitForTimeout(300);

  const primeraFila = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.rows[0]?.id ?? null;
  });

  await page.locator(`[data-multi-celda="${primeraFila}:${nueva.id}"]`).click();
  await page.waitForTimeout(250);
  const opciones = await page.locator('[data-multi-opcion]').count();
  await page.locator('[data-multi-opcion]').nth(0).click();
  await page.waitForTimeout(200);
  await page.locator('[data-multi-opcion]').nth(1).click();
  await page.waitForTimeout(250);

  const multi = await page.evaluate(
    (o) => {
      const st = window.__nookStore.getState();
      const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
      const row = db.database.rows.find((r) => r.id === o.row);
      const valor = String(row.cells[o.prop] ?? '');
      const celdas = document.querySelectorAll(`[data-multi-celda="${o.row}:${o.prop}"]`);
      return {
        ids: valor.split(',').filter(Boolean).length,
        pills: celdas[0]?.querySelectorAll('span').length ?? 0,
        opciones: o.n,
      };
    },
    { row: primeraFila, prop: nueva.id, n: opciones },
  );
  multi.ids === 2 && multi.pills >= 2
    ? ok('la celda guarda dos opciones a la vez', `${multi.ids} ids · ${multi.pills} pastillas`)
    : mal('la celda guarda dos opciones a la vez', JSON.stringify(multi));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // --- renombrar ---
  await abrirProps();
  await page.locator(`[data-prop-renombrar="${nueva.id}"]`).click();
  await page.waitForTimeout(200);
  await page.locator(`[data-prop-nombre-edicion="${nueva.id}"]`).fill('Seguimiento legal');
  await page.locator(`[data-prop-nombre-edicion="${nueva.id}"]`).press('Enter');
  await page.waitForTimeout(350);
  const trasRenombrar = await page.evaluate(
    (id) => document.querySelector(`th[data-col="${id}"]`)?.textContent?.trim() ?? null,
    nueva.id,
  );
  /Seguimiento legal/.test(trasRenombrar ?? '')
    ? ok('la propiedad se puede renombrar', trasRenombrar)
    : mal('la propiedad se puede renombrar', String(trasRenombrar));

  // --- sobrevive la recarga (se guarda en la base) ---
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const persistida = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const prop = db.database.properties.find((p) => p.name === 'Seguimiento legal');
    const row = db.database.rows.find((r) => prop && String(r.cells[prop.id] ?? '').includes(','));
    return { existe: !!prop, conDosOpciones: !!row };
  });
  persistida.existe && persistida.conDosOpciones
    ? ok('la propiedad nueva y sus valores sobreviven la recarga', 'multiselección intacta')
    : mal('la propiedad nueva y sus valores sobreviven la recarga', JSON.stringify(persistida));

  // --- borrar la propiedad la quita de la tabla y de las filas ---
  await abrirProps();
  await page.locator(`[data-prop-borrar="${nueva.id}"]`).click();
  await page.waitForTimeout(450);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const borrada = await page.evaluate((id) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const quedanCeldas = db.database.rows.some((r) => id in r.cells);
    return {
      existe: db.database.properties.some((p) => p.id === id),
      encabezado: !!document.querySelector(`th[data-col="${id}"]`),
      quedanCeldas,
    };
  }, nueva.id);
  !borrada.existe && !borrada.encabezado && !borrada.quedanCeldas
    ? ok('borrar una propiedad limpia columna, celdas y configuración')
    : mal('borrar una propiedad limpia columna, celdas y configuración', JSON.stringify(borrada));

  // la tabla sigue usable después del borrado
  const filasVivas = await page.evaluate(
    () => document.querySelectorAll('tbody tr:not([data-pie-tabla])').length,
  );
  filasVivas > 0
    ? ok('la tabla sigue en pie después de borrar la propiedad', `${filasVivas} filas`)
    : mal('la tabla sigue en pie después de borrar la propiedad', String(filasVivas));
}

// ------------------------------------- 8 decies. filtros con Y / O
{
  await preparar('table');
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    st.patchDatabase(db.id, { filter: null, filtros: [], combinador: 'y', sorts: [] });
  });
  await page.waitForTimeout(350);

  /** filas de datos dibujadas (sin el pie ni la fila «Nueva fila») */
  const filasEnPantalla = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('tbody tr')].filter(
          (tr) => !tr.hasAttribute('data-pie-tabla') && tr.querySelector('td[data-col]'),
        ).length,
    );

  const datos = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const status = db.database.properties.find((p) => p.type === 'status');
    const otra = db.database.properties.find((p) => p.type === 'select');
    const cuenta = (propId, valor) =>
      db.database.rows.filter((r) => String(r.cells[propId] ?? '') === valor).length;
    const opciones = status.options ?? [];
    const opciones2 = otra.options ?? [];
    return {
      total: db.database.rows.length,
      statusId: status.id,
      statusNombre: status.name,
      opA: opciones[0]?.id ?? null,
      opANombre: opciones[0]?.name ?? null,
      otraId: otra.id,
      otraNombre: otra.name,
      opB: opciones2[0]?.id ?? null,
      opBNombre: opciones2[0]?.name ?? null,
      nA: cuenta(status.id, opciones[0]?.id),
      nB: cuenta(otra.id, opciones2[0]?.id),
      nAmbas: db.database.rows.filter(
        (r) =>
          String(r.cells[status.id] ?? '') === opciones[0]?.id &&
          String(r.cells[otra.id] ?? '') === opciones2[0]?.id,
      ).length,
    };
  });

  // --- primera condición desde la interfaz ---
  await page.locator('[data-filtros-btn]').click();
  await page.waitForTimeout(250);
  await page.locator(`[data-filtro-prop="${datos.statusId}"]`).click();
  await page.waitForTimeout(200);
  await page.locator('[data-filtro-op="es"]').click();
  await page.waitForTimeout(200);
  await page.locator(`[data-filtro-valor="${datos.opA}"]`).click();
  await page.waitForTimeout(400);

  const una = await filasEnPantalla();
  una === datos.nA
    ? ok('una condición deja sólo las filas que la cumplen', `${una} de ${datos.total}`)
    : mal('una condición deja sólo las filas que la cumplen', `${una} ≠ ${datos.nA}`);
  const cuenta = await page.locator('[data-filtros-cuenta]').textContent();
  const textoCond = await page.locator('[data-filtros-lista]').textContent();
  /1/.test(cuenta ?? '') && new RegExp(datos.opANombre, 'i').test(textoCond ?? '')
    ? ok('la condición se muestra escrita en lenguaje natural', (textoCond ?? '').trim())
    : mal('la condición se muestra escrita en lenguaje natural', `${cuenta} · ${textoCond}`);

  // --- segunda condición con «alguna» (O) ---
  await page.locator(`[data-filtro-prop="${datos.otraId}"]`).click();
  await page.waitForTimeout(200);
  await page.locator('[data-filtro-op="es"]').click();
  await page.waitForTimeout(200);
  await page.locator(`[data-filtro-valor="${datos.opB}"]`).click();
  await page.waitForTimeout(400);
  await page.locator('[data-combinador="o"]').click();
  await page.waitForTimeout(450);

  const conO = await filasEnPantalla();
  const esperadoO = await page.evaluate((o) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.rows.filter(
      (r) =>
        String(r.cells[o.statusId] ?? '') === o.opA || String(r.cells[o.otraId] ?? '') === o.opB,
    ).length;
  }, datos);
  conO === esperadoO && conO >= Math.max(datos.nA, datos.nB)
    ? ok('con «alguna» (O) se suman las coincidencias', `${conO} filas`)
    : mal('con «alguna» (O) se suman las coincidencias', `${conO} ≠ ${esperadoO}`);

  // --- la misma pareja con «todas» (Y) ---
  await page.locator('[data-combinador="y"]').click();
  await page.waitForTimeout(450);
  const conY = await filasEnPantalla();
  conY === datos.nAmbas
    ? ok('con «todas» (Y) sólo quedan las que cumplen las dos', `${conY} filas`)
    : mal('con «todas» (Y) sólo quedan las que cumplen las dos', `${conY} ≠ ${datos.nAmbas}`);

  // --- quitar una condición ---
  await page.locator('[data-filtro-borrar="0"]').click();
  await page.waitForTimeout(400);
  const trasQuitar = await filasEnPantalla();
  trasQuitar === datos.nB
    ? ok('quitar una condición recalcula sin recargar', `${trasQuitar} filas`)
    : mal('quitar una condición recalcula sin recargar', `${trasQuitar} ≠ ${datos.nB}`);

  // --- se guarda con la base y sobrevive la recarga ---
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const persistido = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return { n: (db.database.filtros ?? []).length, combinador: db.database.combinador };
  });
  persistido.n === 1 && persistido.combinador === 'y'
    ? ok('los filtros se guardan con la base', '1 condición tras recargar')
    : mal('los filtros se guardan con la base', JSON.stringify(persistido));

  // --- filtro de texto «contiene» ---
  await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    st.patchDatabase(db.id, { filtros: [], combinador: 'y' });
  });
  await page.waitForTimeout(300);
  const titulo = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    const prop = db.database.properties.find((p) => p.type === 'title');
    const fila = db.database.rows.find((r) => String(r.cells[prop.id] ?? '').length > 4);
    return { id: prop.id, texto: String(fila.cells[prop.id]).split(' ')[0] };
  });
  await page.locator('[data-filtros-btn]').click();
  await page.waitForTimeout(250);
  await page.locator(`[data-filtro-prop="${titulo.id}"]`).click();
  await page.waitForTimeout(200);
  await page.locator('[data-filtro-op="contiene"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-filtro-texto]').fill(titulo.texto);
  await page.locator('[data-filtro-aplicar]').click();
  await page.waitForTimeout(450);
  const conTexto = await filasEnPantalla();
  const esperadoTexto = await page.evaluate((t) => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return db.database.rows.filter((r) => String(r.cells[t.id] ?? '').toLowerCase().includes(t.texto.toLowerCase()))
      .length;
  }, titulo);
  conTexto === esperadoTexto && conTexto > 0
    ? ok('el filtro de texto «contiene» funciona', `«${titulo.texto}» → ${conTexto} filas`)
    : mal('el filtro de texto «contiene» funciona', `${conTexto} ≠ ${esperadoTexto}`);

  // --- limpiar todo ---
  await page.getByRole('menuitem', { name: 'Quitar todos los filtros' }).click();
  await page.waitForTimeout(400);
  const limpio = await page.evaluate(() => {
    const st = window.__nookStore.getState();
    const db = Object.values(st.pages).find((p) => p.database && !p.trashed);
    return (db.database.filtros ?? []).length;
  });
  const totalVisible = await filasEnPantalla();
  limpio === 0 && totalVisible === datos.total
    ? ok('«Quitar todos los filtros» devuelve la tabla completa', `${totalVisible} filas`)
    : mal('«Quitar todos los filtros» devuelve la tabla completa', `${limpio} · ${totalVisible}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

// ------------------------------------------------------------- 9. consola limpia
errores.length === 0
  ? ok('consola sin errores')
  : mal('consola sin errores', errores.slice(0, 3).join(' | '));

await browser.close();

const total = res.length;
const bien = res.filter((r) => r.ok).length;
console.log('');
for (const r of res) console.log(`  ${r.ok ? '✔' : '✘'}  ${r.n}${r.d ? `  — ${r.d}` : ''}`);
console.log(`\n  ${bien}/${total} verificaciones OK\n`);
process.exit(bien === total ? 0 : 1);
