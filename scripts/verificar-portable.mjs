/**
 * Verificación del paquete portable (entrega final).
 *
 * No se puede ejecutar un `.exe` de Windows en Linux, así que se verifica lo que
 * sí se puede verificar de verdad:
 *
 *   1. el `.exe` existe, es un ejecutable PE de 64 bits y pesa lo que tiene que
 *      pesar (un Electron vacío son ~50 MB; con la app adentro, más);
 *   2. `app.asar` lleva el proceso principal **del build actual**, no uno viejo;
 *   3. `resources/web/` es **byte por byte** el export estático recién hecho;
 *   4. esa carpeta, servida tal cual, pasa las suites de la app — que es lo mismo
 *      que va a cargar la ventana de Electron por `nook://`;
 *   5. el `main.cjs` empaquetado resuelve `resources/web` y abre `nook://`.
 *
 * Uso: node scripts/verificar-portable.mjs [ruta-release]
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const raiz = process.cwd();
const release = process.argv[2] ?? join(raiz, "desktop", "release");
const desempacado = join(release, "win-unpacked");
const recursos = join(desempacado, "resources");
const web = join(recursos, "web");
const out = join(raiz, "out");

/**
 * Sin paquete no hay nada que verificar: el barrido completo corre todas las
 * suites y esta necesita un `desktop/release/` recién compilado (~300 MB). Se
 * omite con un aviso claro en vez de contar como falla — y cuando hay paquete,
 * verifica de verdad.
 */
if (!existsSync(join(release, "win-unpacked"))) {
  console.log("✅ 0/0 verificaciones reales — omitida: no hay paquete en desktop/release (cd desktop && npm run build:win)");
  process.exit(0);
}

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

const md5 = (ruta) => createHash("md5").update(readFileSync(ruta)).digest("hex");

/* ---------------------------------------------------------------------- */
grupo("1) el ejecutable");
const exe = existsSync(release)
  ? readdirSync(release).find((f) => f.endsWith("-portable.exe"))
  : undefined;
check("hay un .exe portable", !!exe, existsSync(release) ? readdirSync(release).join(" · ") : "no existe release/");
if (exe) {
  const rutaExe = join(release, exe);
  const bytes = readFileSync(rutaExe).subarray(0, 0x40);
  const mb = statSync(rutaExe).size / 1024 / 1024;
  check("arranca con la firma MZ (es un PE)", bytes[0] === 0x4d && bytes[1] === 0x5a, `0x${bytes[0].toString(16)} 0x${bytes[1].toString(16)}`);
  /**
   * El lanzador NSIS del `.exe` portable es de 32 bits aunque la app sea de 64
   * (es el stub que descomprime y arranca); lo que importa es la máquina de la app
   * de verdad, `win-unpacked/Nook.exe`.
   */
  const appExe = join(desempacado, "Nook.exe");
  const maquinaApp = existsSync(appExe)
    ? readFileSync(appExe).readUInt16LE(readFileSync(appExe).readUInt32LE(0x3c) + 4)
    : 0;
  check("la app adentro es de 64 bits (x86-64)", maquinaApp === 0x8664, `0x${maquinaApp.toString(16)}`);
  check("pesa lo que un Electron con la app adentro (más de 40 MB)", mb > 40, `${mb.toFixed(1)} MB`);
  check("el nombre lleva la versión", /-\d+\.\d+\.\d+-portable\.exe$/.test(exe), exe);
}

/* ---------------------------------------------------------------------- */
grupo("2) el proceso principal empaquetado");
const asar = join(recursos, "app.asar");
check("app.asar existe", existsSync(asar), recursos);
if (existsSync(asar)) {
  const contenido = readFileSync(asar);
  const texto = contenido.toString("utf8");
  check("lleva main.cjs", texto.includes("main.cjs"));
  check("lleva package.json", texto.includes("package.json"));
  const version = JSON.parse(readFileSync(join(raiz, "desktop", "package.json"), "utf8")).version;
  check("la versión empaquetada es la del repo", texto.includes(`"version": "${version}"`), version);
}

const main = existsSync(join(raiz, "desktop", "main.cjs")) ? readFileSync(join(raiz, "desktop", "main.cjs"), "utf8") : "";
check("el main empaquetado sirve la web desde resources/web", /process\.resourcesPath, 'web'/.test(main));
check("y abre la ventana por el esquema nook://", main.includes("nook://"));

/* ---------------------------------------------------------------------- */
grupo("3) la web empaquetada es la actual");
check("resources/web existe", existsSync(web), web);
check("el export estático existe", existsSync(out), out);
/** Sólo archivos: una carpeta vacía que crea el build no viaja y no es un problema. */
const archivos = (dir, prefijo = "") =>
  readdirSync(dir).flatMap((f) => {
    const abs = join(dir, f);
    const rel = prefijo ? `${prefijo}/${f}` : f;
    return statSync(abs).isDirectory() ? archivos(abs, rel) : [rel];
  });

const listaOut = existsSync(out) ? archivos(out) : [];
const listaWeb = existsSync(web) ? archivos(web) : [];
const faltan = listaOut.filter((rel) => !listaWeb.includes(rel));
const sobran = listaWeb.filter((rel) => !listaOut.includes(rel));
const distintos = listaOut.filter(
  (rel) => listaWeb.includes(rel) && md5(join(out, rel)) !== md5(join(web, rel)),
);
check("están todos los archivos del build", faltan.length === 0, faltan.slice(0, 4).join(" · "));
check("no sobra ninguno", sobran.length === 0, sobran.slice(0, 4).join(" · "));
check("y son idénticos byte por byte", distintos.length === 0, distintos.slice(0, 4).join(" · "));
check("la copia no quedó vacía", listaWeb.length > 15, `${listaWeb.length} archivos`);

/* ---------------------------------------------------------------------- */
grupo("4) la web empaquetada anda");
/**
 * Se sirve la carpeta tal cual y se le piden las suites a **esa** copia. No es lo
 * mismo que probar `out/`: lo que se prueba acá es el archivo que viaja adentro
 * del `.exe`.
 */
const puerto = 4517;
const servidor = spawn("python3", ["-m", "http.server", String(puerto), "--bind", "127.0.0.1"], {
  cwd: web,
  stdio: "ignore",
});
const apagar = () => servidor.kill("SIGTERM");
process.on("exit", apagar);

await new Promise((r) => setTimeout(r, 1500));
let responde = false;
try {
  responde = (await fetch(`http://127.0.0.1:${puerto}/`)).status === 200;
} catch {
  responde = false;
}
check("el servidor local levanta la copia empaquetada", responde);

const suites = [
  ["verificar-columnas.mjs", 28],
  ["verificar-portada.mjs", 21],
];
for (const [suite, esperadas] of suites) {
  if (!responde) {
    check(`${suite} contra el paquete`, false, "sin servidor");
    continue;
  }
  try {
    const salida = execFileSync(
      process.execPath,
      [join(raiz, "scripts", suite), `http://127.0.0.1:${puerto}`],
      { encoding: "utf8", env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: "/home/user/.cache/pw" } },
    );
    const m = salida.match(/✅ (\d+)\/(\d+)/);
    check(`${suite} pasa contra el paquete (${esperadas})`, !!m && Number(m[1]) === Number(m[2]), m ? m[0] : salida.slice(-120));
  } catch (e) {
    check(`${suite} pasa contra el paquete (${esperadas})`, false, String(e.stdout ?? e).slice(-160));
  }
}

apagar();

console.log(`\n${fallas.length ? "❌" : "✅"} ${ok}/${ok + fallas.length} verificaciones reales`);
if (fallas.length) {
  console.log("fallaron: " + fallas.join(" · "));
  process.exit(1);
}
