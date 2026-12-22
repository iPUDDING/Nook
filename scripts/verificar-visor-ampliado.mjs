/**
 * Verificación del visor ampliado y de las tres mejoras que pidieron usuarios.
 *
 * Lo que puede romperse de verdad y no se ve en una captura:
 *
 *  1. que cada familia de archivo caiga en su visor (Markdown, CSV, JSON,
 *     código) y no en el «no se puede mostrar» genérico;
 *  2. que el Markdown se pinte en un `iframe` **sin** scripts ni mismo origen:
 *     si se quita el sandbox, un archivo ajeno puede ejecutar código en la app;
 *  3. que el CSV respete las comillas (una coma dentro de una celda no puede
 *     partir la fila) y el JSON salga indentado;
 *  4. que un `.docx` diga claramente que se descarga, en vez de mostrar basura;
 *  5. que girar, espejar y recortar una imagen **reescriban el blob** con las
 *     dimensiones correctas y actualicen el peso en los metadatos;
 *  6. que el contador de selección cuente sólo lo que está dentro del contenido
 *     de la página (seleccionar la barra lateral no debe mostrarlo).
 *
 * Uso: node scripts/verificar-visor-ampliado.mjs http://127.0.0.1:4321
 */

import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4321';
const res = [];
const ok = (n, d = '') => res.push({ n, ok: true, d });
const mal = (n, d = '') => res.push({ n, ok: false, d });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });

const errores = [];
page.on('pageerror', (e) => errores.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errores.push(m.text());
});
page.on('dialog', (d) => void d.accept());

/** PNG de 40×20 con un degradé, para saber con certeza qué dimensiones tiene. */
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAFYUlEQVR42hXUEd+CMRTG4YeiUTSKRtEoGkWjaBSNolH0p2gUjaJRNIpG0SgaRaNo1Kd43/YFrt/Oue+zLAurBbGwXpALmwW1sF3QC7sFs7BfsAuHBbdwXPALp4WwcF5g4bIQF64LaeG2kBfuC2XhsVAXngtt4bXQF94LY+GzMBe+C8siWAmEYC2Qgo1ACbYCLdgJjGAvsIKDwAmOAi84CYLgLEBwEUTBVZAEN0EW3AVF8BBUwVPQBC9BF7wFQ/ARTMFX/MOSlURI1hIp2UiUZCvRkp3ESPYSKzlInOQo8ZKTJEjOEiQXSZRcJUlyk2TJXVIkD0mVPCVN8pJ0yVsyJB/JlHzlP6xYKYRirZCKjUIptgqt2CmMYq+wioPCKY4KrzgpguKsQHFRRMVVkRQ3RVbcFUXxUFTFU9EUL0VXvBVD8VFMxVf9w5qVRmjWGqnZaJRmq9GancZo9hqrOWic5qjxmpMmaM4aNBdN1Fw1SXPTZM1dUzQPTdU8NU3z0nTNWzM0H83UfPU/bFgZhGFtkIaNQRm2Bm3YGYxhb7CGg8EZjgZvOBmC4WzAcDFEw9WQDDdDNtwNxfAwVMPT0AwvQze8DcPwMUzD1/zDlpVFWNYWadlYlGVr0ZadxVj2Fms5WJzlaPGWkyVYzhYsF0u0XC3JcrNky91SLA9LtTwtzfKydMvbMiwfy7R87T/sWDmEY+2Qjo1DObYO7dg5jGPvsI6DwzmODu84OYLj7MBxcUTH1ZEcN0d23B3F8XBUx9PRHC9Hd7wdw/FxTMfX/cOelUd41h7p2XiUZ+vRnp3HePYe6zl4nOfo8Z6TJ3jOHjwXT/RcPclz82TP3VM8D0/1PD3N8/J0z9szPB/P9Hz9PxxYBURgHZCBTUAFtgEd2AVMYB+wgUPABY4BHzgFQuAcIHAJxMA1kAK3QA7cAyXwCNTAM9ACr0APvAMj8AnMwDf8w7D6XQLWv1qy+XWE7S+w7H7pYf9bJYffXDn+PsnpJ3Lm9y4Q4QoJbpDhDgUeUOEJDV7Q4Q0DPjDh+3/0lsgqIiLriIxsIiqyjejILmIi+4iNHCIucoz4yCkSIuf4My+RGLlGUuQWyZF7pEQekRp5RlrkFemRd2REPpEZ+cZ/OLFKiMQ6IRObhEpsEzqxS5jEPmETh4RLHBM+cUqExDn9vnlJxMQ1kRK3RE7cEyXxSNTEM9ESr0RPvBMj8UnMxDf9w5lVRmTWGZnZZFRmm9GZXcZk9hmbOWRc5pjxmVMmZM75N9lLJmaumZS5ZXLmnimZR6ZmnpmWeWV65p0ZmU9mZr75Hy6sCqKwLsjCpqAK24Iu7AqmsC/YwqHgCseCL5wKoXAuv2VeCrFwLaTCrZAL90IpPAq18Cy0wqvQC+/CKHwKs/At/3BlVRGVdUVWNhVV2VZ0ZVcxlX3FVg4VVzlWfOVUCZVz/eXnUomVayVVbpVcuVdK5VGplWelVV6VXnlXRuVTmZVv/Ycbq4ZorBuysWmoxrahG7uGaewbtnFouMax4RunRmic2y+yl0ZsXBupcWvkxr1RGo9GbTwbrfFq9Ma7MRqfxmx82z/cWXVEZ92RnU1HdbYd3dl1TGffsZ1Dx3WOHd85dULn3H8tuXRi59pJnVsnd+6d0nl0aufZaZ1Xp3fendH5dGbn2//hwWogBuuBHGwGarAd6MFuYAb7gR0cBm5wHPjBaRAG5/Er5mUQB9dBGtwGeXAflMFjUAfPQRu8Bn3wHozBZzAH3/EPT1YTMVlP5GQzUZPtRE92EzPZT+zkMHGT48RPTpMwOc/fLbhM4uQ6SZPbJE/ukzJ5TOrkOWmT16RP3pMx+Uzm5Dv5A98uSR04ZfdvAAAAAElFTkSuQmCC', 'base64');

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-block-id]');

/* ---------------------------------------------------------------------- */
/* 0. una carpeta con un archivo de cada familia                           */
/* ---------------------------------------------------------------------- */
await page.keyboard.press('Control+k');
await page.waitForTimeout(250);
await page.keyboard.type('Nueva carpeta');
await page.waitForTimeout(200);
await page.keyboard.press('Enter');
await page.waitForTimeout(700);

await page.setInputFiles('[data-testid="input-archivos"]', [
  {
    name: 'nota.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Título\n\nUn párrafo con **negrita**.\n\n- uno\n- dos\n'),
  },
  {
    name: 'datos.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nombre,ciudad\nAna,"San Luis, AR"\nBeto,Córdoba\n'),
  },
  { name: 'config.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1,"b":[2,3]}') },
  {
    name: 'script.ts',
    mimeType: 'text/plain',
    buffer: Buffer.from('const a = 1;\nexport const b = a + 1;\n'),
  },
  { name: 'informe.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK\u0003\u0004falso') },
  { name: 'foto.png', mimeType: 'image/png', buffer: FOTO },
]);
await page.waitForTimeout(1500);

const carpeta = await page.evaluate(() => window.__nookStore.getState().selectedId);

/** Abre un archivo del listado y devuelve lo que hay dentro del diálogo. */
async function abrir(nombre) {
  await page.locator(`button[aria-label="Abrir ${nombre}"]`).first().click();
  await page.waitForTimeout(700);
}

async function cerrar() {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
}

/* ---------------------------------------------------------------------- */
/* 1. Markdown: render en iframe y con sandbox                             */
/* ---------------------------------------------------------------------- */
await abrir('nota.md');
const md = await page.evaluate(() => {
  const f = document.querySelector('[data-vista-markdown]');
  return {
    hay: !!f,
    sandbox: f?.getAttribute('sandbox'),
    doc: f?.getAttribute('srcdoc') ?? '',
    generico: /no se puede mostrar/i.test(document.querySelector('[role="dialog"]')?.innerText ?? ''),
  };
});
if (md.hay && md.sandbox === '' && /Título/.test(md.doc) && /<strong>/.test(md.doc) && !md.generico) {
  ok('Markdown en su visor', 'iframe con sandbox="" y HTML generado');
} else {
  mal('Markdown en su visor', JSON.stringify({ hay: md.hay, sandbox: md.sandbox, generico: md.generico }));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 2. CSV: tabla real, comillas respetadas                                 */
/* ---------------------------------------------------------------------- */
await abrir('datos.csv');
const csv = await page.evaluate(() => {
  const caja = document.querySelector('[data-vista-tabla]');
  const filas = [...(caja?.querySelectorAll('tbody tr') ?? [])].map((tr) =>
    [...tr.querySelectorAll('td')].map((td) => td.textContent),
  );
  const cabecera = [...(caja?.querySelectorAll('thead th') ?? [])].map((th) => th.textContent);
  return { hay: !!caja, filas, cabecera };
});
const comillaOk = csv.filas.length === 2 && csv.filas[0]?.[1] === 'San Luis, AR' && csv.filas[0]?.length === 2;
if (csv.hay && csv.cabecera.join('|') === 'nombre|ciudad' && comillaOk) {
  ok('CSV como tabla', `${csv.filas.length} filas · la coma entre comillas no parte la celda`);
} else {
  mal('CSV como tabla', JSON.stringify(csv));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 3. JSON indentado                                                       */
/* ---------------------------------------------------------------------- */
await abrir('config.json');
const json = await page.evaluate(() => {
  const pre = document.querySelector('[data-vista-json]');
  return { hay: !!pre, texto: pre?.textContent ?? '' };
});
if (json.hay && /\n {2}"a": 1/.test(json.texto)) {
  ok('JSON con sangría de 2 espacios');
} else {
  mal('JSON con sangría de 2 espacios', JSON.stringify(json));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 4. Código con número de línea                                           */
/* ---------------------------------------------------------------------- */
await abrir('script.ts');
const codigo = await page.evaluate(() => {
  const caja = document.querySelector('[data-vista-codigo]');
  const lineas = [...(caja?.querySelectorAll(':scope > div') ?? [])].map((d) => d.innerText.replace(/\n/g, ' '));
  return { hay: !!caja, lineas };
});
if (codigo.hay && codigo.lineas.length === 2 && /^1\s+const a = 1;/.test(codigo.lineas[0] ?? '') && /^2\s+export/.test(codigo.lineas[1] ?? '')) {
  ok('código con numeración de líneas', codigo.lineas.length + ' líneas');
} else {
  mal('código con numeración de líneas', JSON.stringify(codigo));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 5. Office: mensaje honesto en vez de basura                             */
/* ---------------------------------------------------------------------- */
await abrir('informe.docx');
const docx = await page.evaluate(() => {
  const dlg = document.querySelector('[role="dialog"]');
  return {
    texto: dlg?.innerText ?? '',
    pre: !!dlg?.querySelector('[data-vista-codigo]'),
  };
});
if (/se abren con tu/i.test(docx.texto) && /descargalos/i.test(docx.texto) && !docx.pre) {
  ok('archivo de oficina avisado sin inventar contenido');
} else {
  mal('archivo de oficina avisado sin inventar contenido', docx.texto.slice(0, 160));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 6. Imagen: girar reescribe el blob con las dimensiones dadas vuelta      */
/* ---------------------------------------------------------------------- */
/** Lee el blob guardado y devuelve sus dimensiones reales. */
const medir = (id) =>
  page.evaluate(
    (clave) =>
      new Promise((resolve) => {
        const req = indexedDB.open('nook-files');
        req.onsuccess = () => {
          const db = req.result;
          const get = db.transaction('blobs', 'readonly').objectStore('blobs').get(clave);
          get.onsuccess = async () => {
            const blob = get.result;
            if (!blob) return resolve(null);
            const bmp = await createImageBitmap(blob);
            resolve({ w: bmp.width, h: bmp.height, tipo: blob.type, bytes: blob.size });
          };
          get.onerror = () => resolve(null);
        };
        req.onerror = () => resolve(null);
      }),
    id,
  );

const idFoto = await page.evaluate(
  (c) => window.__nookStore.getState().files.find((f) => f.folderId === c && f.name === 'foto.png')?.id,
  carpeta,
);

await abrir('foto.png');
const antes = await medir(idFoto);

// el botón de zoom tiene que agrandar la imagen dibujada, no sólo el número
const anchoBase = (await page.locator('[data-vista-imagen]').boundingBox())?.width ?? 0;
await page.locator('[data-img-zoom-in]').click();
await page.waitForTimeout(300);
const anchoZoom = (await page.locator('[data-vista-imagen]').boundingBox())?.width ?? 0;
await page.locator('[data-img-zoom-out]').click();
await page.waitForTimeout(300);
// volver a 100 % para que el recorte se mida sobre la imagen entera
const volvio = (await page.locator('[data-vista-imagen]').boundingBox())?.width ?? 0;

// Ctrl + rueda sobre la imagen no puede agrandar la página que está detrás: los
// dos visores compartían el mismo atributo de alcance y los dos escuchaban en
// `window`, así que un solo gesto movía las dos cosas.
const zoomPagina = () =>
  page.evaluate(() => document.querySelector('[data-page-zoom]')?.getAttribute('data-page-zoom') ?? null);
const paginaAntes = await zoomPagina();
const centro = await page.locator('[data-vista-imagen]').first().boundingBox();
await page.mouse.move(centro.x + centro.width / 2, centro.y + centro.height / 2);
await page.keyboard.down('Control');
await page.mouse.wheel(0, -120);
await page.keyboard.up('Control');
await page.waitForTimeout(400);
const paginaDespues = await zoomPagina();
const imgDespues = (await page.locator('[data-vista-imagen]').boundingBox())?.width ?? 0;
paginaAntes === paginaDespues
  ? ok('Ctrl + rueda sobre la imagen no agranda la página de atrás', `página en ${paginaDespues}%`)
  : mal('Ctrl + rueda sobre la imagen no agranda la página de atrás', `${paginaAntes}% → ${paginaDespues}%`);
imgDespues > volvio
  ? ok('Ctrl + rueda sobre la imagen sí agranda la imagen', `${Math.round(volvio)} px → ${Math.round(imgDespues)} px`)
  : mal('Ctrl + rueda sobre la imagen sí agranda la imagen', `${Math.round(volvio)} px → ${Math.round(imgDespues)} px`);

if (anchoZoom > anchoBase * 1.15 && Math.abs(volvio - anchoBase) < 2) {
  ok('el zoom del visor agranda la imagen', `${Math.round(anchoBase)} px → ${Math.round(anchoZoom)} px → ${Math.round(volvio)} px`);
} else {
  mal('el zoom del visor agranda la imagen', JSON.stringify({ anchoBase, anchoZoom, volvio }));
}
await page.locator('[data-img-rotate-right]').click();
await page.waitForTimeout(900);
const girada = await medir(idFoto);
const pesoGirada = await page.evaluate(
  (id) => window.__nookStore.getState().files.find((f) => f.id === id)?.size,
  idFoto,
);

if (antes?.w === 40 && antes?.h === 20 && girada?.w === 20 && girada?.h === 40) {
  ok('girar imagen', `40×20 → ${girada.w}×${girada.h} (blob reescrito)`);
} else {
  mal('girar imagen', JSON.stringify({ antes, girada }));
}

if (pesoGirada === girada?.bytes) {
  ok('el peso del archivo se actualiza', `${pesoGirada} B`);
} else {
  mal('el peso del archivo se actualiza', JSON.stringify({ pesoGirada, blob: girada?.bytes }));
}

/* ---------------------------------------------------------------------- */
/* 7. Imagen: recortar arrastrando                                         */
/* ---------------------------------------------------------------------- */
await page.locator('[data-img-crop]').click();
await page.waitForTimeout(300);
const cajaImg = await page.locator('[data-vista-imagen]').first().boundingBox();
if (!cajaImg) {
  mal('recortar imagen', 'no se encontró la imagen en pantalla');
} else {
  // mitad izquierda de la imagen dibujada (con 2 px de margen)
  const x0 = cajaImg.x + 2;
  const y0 = cajaImg.y + 2;
  const x1 = cajaImg.x + cajaImg.width / 2;
  const y1 = cajaImg.y + cajaImg.height - 2;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const cajaDibujada = await page.locator('[data-img-crop-box]').count();
  await page.locator('[data-img-crop-apply]').click();
  await page.waitForTimeout(900);
  const recortada = await medir(idFoto);

  // la imagen ya venía girada (20×40): el trozo marcado es la mitad izquierda
  const anchoEsperado = Math.round(((x1 - x0) / cajaImg.width) * 20);
  const altoEsperado = Math.round(((y1 - y0) / cajaImg.height) * 40);
  const cerca = (a, b) => Math.abs(a - b) <= 2;
  if (cajaDibujada === 1 && cerca(recortada?.w ?? -99, anchoEsperado) && cerca(recortada?.h ?? -99, altoEsperado)) {
    ok('recortar imagen', `20×40 → ${recortada.w}×${recortada.h} (se esperaba ${anchoEsperado}×${altoEsperado})`);
  } else {
    mal('recortar imagen', JSON.stringify({ cajaDibujada, recortada, anchoEsperado, altoEsperado }));
  }
}
/* ---------------------------------------------------------------------- */
/* 7 bis. Recorte "al revés" (de abajo-derecha hacia arriba-izquierda)      */
/* ---------------------------------------------------------------------- */
// Acá se medía contra el rectángulo anterior en vez de contra el punto donde se
// apretó: arrastrar hacia arriba o a la izquierda dejaba una franja de 4 % en
// lugar del área marcada, y la caja se redibujaba al pasar el mouse sin apretar.
const antesReves = await medir(idFoto);
await page.locator('[data-img-crop]').click();
await page.waitForTimeout(300);

/**
 * Punto de la imagen que de verdad se ve en pantalla y que recibe el puntero.
 * La imagen puede ser más alta que el modal y su esquina inferior quedar tapada
 * por el borde: se prueban márgenes cada vez más grandes hasta dar con la `<img>`.
 */
const puntoEnImagen = (fx, fy) =>
  page.evaluate(
    ({ fx, fy }) => {
      const img = document.querySelector('[data-vista-imagen]')?.getBoundingClientRect();
      const zona = document.querySelector('[data-img-zoom-scope]')?.getBoundingClientRect();
      if (!img || !zona) return { ok: false };
      const x0 = Math.max(img.x, zona.x);
      const x1 = Math.min(img.right, zona.right);
      const y0 = Math.max(img.y, zona.y);
      const y1 = Math.min(img.bottom, zona.bottom);
      for (const margen of [6, 20, 40, 80, 120, 160, 200, 260]) {
        const x = Math.min(Math.max(x0 + (x1 - x0) * fx, x0 + margen), x1 - margen);
        const y = Math.min(Math.max(y0 + (y1 - y0) * fy, y0 + margen), y1 - margen);
        const el = document.elementFromPoint(x, y);
        if (el && el.hasAttribute('data-vista-imagen')) return { ok: true, x, y };
      }
      return { ok: false };
    },
    { fx, fy },
  );

const cajaRevés = await page.evaluate(() => {
  const img = document.querySelector('[data-vista-imagen]').getBoundingClientRect();
  return { w: img.width, h: img.height };
});
const ini = await puntoEnImagen(0.97, 0.97);
const fin = await puntoEnImagen(0.45, 0.45);

if (!ini.ok || !fin.ok || !cajaRevés.w) {
  mal('recortar hacia atrás', JSON.stringify({ ini, fin, cajaRevés }));
} else {
  await page.mouse.move(ini.x, ini.y);
  await page.mouse.down();
  await page.mouse.move(fin.x, fin.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(250);

  const leerCaja = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-img-crop-box]');
      if (!el) return null;
      return {
        w: Number.parseFloat(el.style.width) / 100,
        h: Number.parseFloat(el.style.height) / 100,
      };
    });

  const cerca = (a, b) => Math.abs(a - b) <= 0.03;
  const marcada = await leerCaja();
  const wEsperado = Math.abs(ini.x - fin.x) / cajaRevés.w;
  const hEsperado = Math.abs(ini.y - fin.y) / cajaRevés.h;
  if (marcada && cerca(marcada.w, wEsperado) && cerca(marcada.h, hEsperado)) {
    ok('recortar arrastrando hacia arriba y a la izquierda toma el área marcada',
      `${Math.round(marcada.w * 100)} % × ${Math.round(marcada.h * 100)} %`);
  } else {
    mal('recortar arrastrando hacia arriba y a la izquierda toma el área marcada',
      JSON.stringify({ marcada, wEsperado, hEsperado, ini, fin }));
  }

  // mover el mouse sin apretar no puede redibujar la caja elegida
  const suelto = await puntoEnImagen(0.2, 0.2);
  if (suelto.ok) await page.mouse.move(suelto.x, suelto.y, { steps: 6 });
  await page.waitForTimeout(200);
  const trasMover = await leerCaja();
  trasMover && marcada && cerca(trasMover.w, marcada.w) && cerca(trasMover.h, marcada.h)
    ? ok('el recorte no se redibuja al mover el mouse suelto',
      `${Math.round(trasMover.w * 100)} % × ${Math.round(trasMover.h * 100)} %`)
    : mal('el recorte no se redibuja al mover el mouse suelto', JSON.stringify({ marcada, trasMover }));

  const hayAplicar = await page.locator('[data-img-crop-apply]').count();
  if (hayAplicar) await page.locator('[data-img-crop-apply]').click();
  await page.waitForTimeout(900);
  const recortadaReves = await medir(idFoto);
  const wBien = Math.abs((recortadaReves?.w ?? 0) - Math.round(wEsperado * (antesReves?.w ?? 0))) <= 2;
  const hBien = Math.abs((recortadaReves?.h ?? 0) - Math.round(hEsperado * (antesReves?.h ?? 0))) <= 2;
  hayAplicar && wBien && hBien
    ? ok('el recorte hacia atrás se guarda con el tamaño marcado',
      `${antesReves?.w}×${antesReves?.h} → ${recortadaReves?.w}×${recortadaReves?.h}`)
    : mal('el recorte hacia atrás se guarda con el tamaño marcado',
      JSON.stringify({ hayAplicar, antesReves, recortadaReves, wEsperado, hEsperado }));
}
await cerrar();

/* ---------------------------------------------------------------------- */
/* 8. Contador de la selección                                             */
/* ---------------------------------------------------------------------- */
await page.evaluate(() => {
  const st = () => window.__nookStore.getState();
  st().createPage(null, {
    title: 'Contador',
    blocks: [{ id: 'b-texto', type: 'text', html: 'uno dos tres cuatro cinco' }],
  });
});
await page.waitForTimeout(800);

const seleccionar = (selector) =>
  page.evaluate((sel) => {
    const nodo = document.querySelector(sel);
    if (!nodo) return false;
    const rango = document.createRange();
    rango.selectNodeContents(nodo);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(rango);
    return true;
  }, selector);

const seleccionado = await seleccionar('[data-zoom-scope] [data-block-id]');
await page.waitForTimeout(450);
const chip = await page.evaluate(() => {
  const el = document.querySelector('[data-seleccion]');
  return {
    hay: !!el,
    palabras: Number(el?.getAttribute('data-seleccion-palabras')),
    texto: el?.innerText ?? '',
  };
});

if (seleccionado && chip.hay && chip.palabras === 5) {
  ok('contador de la selección', chip.texto.replace(/\n/g, ' '));
} else {
  mal('contador de la selección', JSON.stringify({ seleccionado, chip }));
}

// seleccionar la barra lateral no debe mostrarlo
await seleccionar('aside');
await page.waitForTimeout(450);
const enBarra = await page.locator('[data-seleccion]').count();
if (enBarra === 0) {
  ok('el contador ignora la barra lateral');
} else {
  mal('el contador ignora la barra lateral', String(enBarra));
}

/* ---------------------------------------------------------------------- */
/* 9. sin errores de consola                                               */
/* ---------------------------------------------------------------------- */
if (errores.length === 0) {
  ok('sin errores de consola');
} else {
  mal('sin errores de consola', errores.slice(0, 3).join(' | '));
}

await browser.close();

for (const r of res) console.log((r.ok ? '  ok  ' : ' FALLA') + '  ' + r.n + (r.d ? `  ·  ${r.d}` : ''));
const fallas = res.filter((r) => !r.ok);
console.log(`\n${res.length - fallas.length}/${res.length} comprobaciones`);
process.exit(fallas.length ? 1 : 0);
