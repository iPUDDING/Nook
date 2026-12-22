/**
 * Corre TODAS las suites de `scripts/verificar-*.mjs` contra una URL.
 *
 * Por qué existe: el job `e2e` de CI tenía una lista escrita a mano con 15 (después
 * 22) de las 85 suites. Un verde de CI no significaba nada: si una suite nueva
 * rompía el editor y nadie la agregaba a mano, el semáforo seguía en verde. Este
 * runner las descubre solo, así que agregar una suite nueva la mete en CI sin
 * tocar el workflow.
 *
 *   node scripts/correr-suites.mjs http://127.0.0.1:4321
 *   node scripts/correr-suites.mjs http://127.0.0.1:4321 --sin-lockfile
 *   node scripts/correr-suites.mjs http://127.0.0.1:4321 --solo=pdf,deshacer
 *
 * Sale con código 1 si alguna suite falla, y al final imprime qué falló.
 * Cada suite se lleva su propio navegador; se corren de a una para que dos suites
 * no se peleen por el mismo perfil ni por el mismo puerto.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:4321";
const sinLockfile = args.includes("--sin-lockfile");
const soloArg = args.find((a) => a.startsWith("--solo="));
const solo = soloArg ? soloArg.slice("--solo=".length).split(",").map((s) => s.trim()).filter(Boolean) : null;

// Las que no se pueden correr sin preparar algo más. Se saltean avisando, en vez
// de contar como fallas: una suite que necesita otra cosa no dice nada malo de la
// app, y una roja por el entorno entrena a ignorar el semáforo.
const SALTEADAS = new Map([
  ["verificar-lockfile.mjs", "--sin-lockfile (necesita el registro de npm)"],
  ["verificar-desktop.mjs", "pide la ruta del binario: node scripts/verificar-desktop.mjs <binario>"],
]);

let suites = readdirSync(aqui)
  .filter((f) => f.startsWith("verificar-") && f.endsWith(".mjs"))
  .sort();

const todas = suites.length;
const salteadas = [];
suites = suites.filter((f) => {
  if (SALTEADAS.has(f) && (f === "verificar-lockfile.mjs" ? sinLockfile : true)) {
    salteadas.push(f);
    return false;
  }
  return true;
});

if (solo) suites = suites.filter((f) => solo.some((s) => f.includes(s)));

// Estas no abren navegador, así que no quieren una URL como argumento.
const SIN_URL = new Set(["verificar-lockfile.mjs", "verificar-publicacion.mjs"]);
const conUrl = (f) => !SIN_URL.has(f);

console.log(`Corriendo ${suites.length} suites contra ${base}`);
if (salteadas.length) {
  console.log(`Salteadas (${salteadas.length} de ${todas}):`);
  salteadas.forEach((f) => console.log(`  · ${f} — ${SALTEADAS.get(f)}`));
}
console.log("");

const fallaron = [];
let checksBien = 0;
let checksTotal = 0;
const empezado = Date.now();

suites.forEach((suite, i) => {
  const etiqueta = `[${String(i + 1).padStart(2, "0")}/${suites.length}] ${suite}`;
  const t0 = Date.now();
  const res = spawnSync(
    process.execPath,
    conUrl(suite) ? [join(aqui, suite), base] : [join(aqui, suite)],
    { cwd: raiz, encoding: "utf8", timeout: 15 * 60 * 1000, env: process.env },
  );
  const seg = Math.round((Date.now() - t0) / 1000);
  const salida = `${res.stdout ?? ""}${res.stderr ?? ""}`;
  const ok = res.status === 0;

  // La última línea con checks («33/33») es el resumen de la suite.
  const resumen = salida
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /\d+\s*\/\s*\d+/.test(l))
    .pop();

  // Del resumen se sacan los dos números para poder sumar el total de la corrida
  // y escribirlo en el README sin que nadie lo copie a mano (se desincronizaba).
  const conteo = resumen?.match(/(\d+)\s*\/\s*(\d+)/);
  if (conteo) {
    checksBien += Number(conteo[1]);
    checksTotal += Number(conteo[2]);
  }

  console.log(`${ok ? "OK  " : "FALLA"} ${etiqueta}  (${seg}s)${resumen ? `  ·  ${resumen}` : ""}`);
  if (!ok) {
    fallaron.push(suite);
    // Guardamos el final de la salida para poder diagnosticar sin volver a correr.
    // Playwright escupe las flags de Chromium en una línea de 2000 caracteres:
    // la recortamos para que el log de CI se pueda leer.
    const cola = salida
      .trim()
      .split("\n")
      .filter((l) => l.length < 300)
      .slice(-12)
      .join("\n");
    console.log(cola.replace(/^/gm, "      "));
  }
});

const minutos = ((Date.now() - empezado) / 60000).toFixed(1);
console.log(`\n${suites.length - fallaron.length}/${suites.length} suites en verde en ${minutos} min`);
if (salteadas.length) console.log(`(${salteadas.length} salteada${salteadas.length > 1 ? "s" : ""}: ${salteadas.join(", ")})`);

/* ------------------------------------------------------------------ */
/* Reporte de la corrida                                             */
/* ------------------------------------------------------------------ */
// Se guarda el resultado en JSON para que el README y la documentación puedan
// citar números reales en vez de números escritos a mano (el README decía 1735
// comprobaciones en 85 suites cuando el runner ejecutaba 84 y sumaban 1747).
const reporte = {
  fecha: new Date().toISOString(),
  base,
  suites: suites.length,
  salteadas,
  checksBien,
  checksTotal,
  minutos: Number(minutos),
  fallaron,
};
try {
  const destino = join(raiz, "test-results");
  await mkdir(destino, { recursive: true });
  await writeFile(join(destino, "ultima-corrida.json"), JSON.stringify(reporte, null, 2) + "\n", "utf8");
  console.log(`\n  ${checksBien}/${checksTotal} comprobaciones en ${suites.length} suites`);
} catch (e) {
  console.warn("No se pudo escribir test-results/ultima-corrida.json:", e.message);
}

if (fallaron.length) {
  console.log(`\nFallaron:\n${fallaron.map((f) => ` - ${f}`).join("\n")}`);
  process.exit(1);
}
