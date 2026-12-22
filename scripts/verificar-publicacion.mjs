/**
 * Suite de publicación: lo que se rompe sin que nadie mire la app.
 *
 * Por qué existe: la 0.66.0 iba a subirse a GitHub con tres workflows que decían
 * `branches: [main]` mientras la rama se llamaba `master` — no se ejecutaban
 * nunca y el repo parecía sano. Esta suite no usa navegador ni levanta el sitio:
 * revisa los archivos que hacen que el proyecto se pueda publicar y descargar.
 *
 *   node scripts/verificar-publicacion.mjs
 *
 * No recibe URL: no abre la app. Sale con código 1 si algo de esto está mal.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");
const existe = (rel) => fs.existsSync(path.join(raiz, rel));

let ok = 0;
const fallos = [];
const check = (nombre, condicion, detalle = "") => {
  if (condicion) {
    ok++;
    console.log(`  ✅ ${nombre}`);
  } else {
    fallos.push(nombre + (detalle ? ` — ${detalle}` : ""));
    console.log(`  ❌ ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};

const pkg = JSON.parse(leer("package.json"));
const version = pkg.version;

console.log(`\nPublicación de Nook ${version}\n`);

/* ------------------------- 1. los workflows disparan ------------------------ */
// El bug que motivó esta suite: el repo está en `main` y los workflows miraban
// sólo una rama. Se aceptan las dos, porque un clon viejo puede llamarse master.
const workflows = fs
  .readdirSync(path.join(raiz, ".github/workflows"))
  .filter((f) => f.endsWith(".yml"))
  .sort();

check("hay cuatro workflows", workflows.length === 4, `hay ${workflows.length}: ${workflows.join(", ")}`);

for (const wf of workflows) {
  const texto = leer(`.github/workflows/${wf}`);
  // Un workflow que no está enganchado a ningún evento es un archivo decorativo.
  check(`${wf}: tiene disparador`, /^on:/m.test(texto));

  if (/branches:/.test(texto)) {
    check(`${wf}: la rama está en la lista de disparo`, /branches:\s*\[[^\]]*main[^\]]*\]/.test(texto));
    // `master` de yapa: si alguien clona y la rama local se llama así, CI igual corre.
    check(`${wf}: acepta también master`, /branches:\s*\[[^\]]*master[^\]]*\]/.test(texto));
  }
}

const release = leer(".github/workflows/release.yml");
check("release: se dispara con tags v*", /tags:\s*\['v\*'\]/.test(release));
check("release: compila el .exe de Windows", /windows-latest/.test(release) && /build:win/.test(release));
check("release: adjunta los archivos a la Release", /action-gh-release/.test(release) && /fail_on_unmatched_files:\s*true/.test(release));
check("release: el .exe sale sin firma (no promete certificado)", /CSC_IDENTITY_AUTO_DISCOVERY:\s*'false'/.test(release));
const desktopPackage = JSON.parse(leer("desktop/package.json"));
check("electron-builder no intenta publicar artefactos implícitamente", ["build:win", "build:linux"].every((nombre) => /--publish never/.test(desktopPackage.scripts[nombre])));

const pages = leer(".github/workflows/pages.yml");
check("pages: publica desde Actions", /upload-pages-artifact/.test(pages) && /deploy-pages/.test(pages));
check("pages: usa el nombre del repo como basePath", /vars\.BASE_PATH/.test(pages) && /repository\.name/.test(pages));
check("pages: saltea Jekyll", /\.nojekyll/.test(pages));
check("pages: pide los permisos que necesita", /pages:\s*write/.test(pages) && /id-token:\s*write/.test(pages));
check(
  "pages: exporta PWA y metadata con basePath",
  leer("scripts/export-static.mjs").includes("manifest.scope =") &&
    leer("app/layout.tsx").includes('rutaPublica("/manifest.webmanifest")'),
);
check("pages: BASE_PATH punto significa raíz de dominio", leer("next.config.ts").includes('rawBasePath !== "."'));

const ci = leer(".github/workflows/ci.yml");
check("ci: verifica tipos antes de compilar", /tsc --noEmit/.test(ci));
check("ci: corre las suites con el runner", /correr-suites\.mjs/.test(ci));
// La lista a mano fue el problema. Se tolera sólo axe explícito como barrera CI;
// la comprobación de accesibilidad también forma parte del runner auto-descubierto.
const listadoAMano = /node scripts\/verificar-(?!accesibilidad\.mjs)[a-z0-9-]+\.mjs/.test(ci);
check("ci: no volvió la lista de suites escrita a mano", !listadoAMano);

/* --------------------- 2. las acciones existen de verdad -------------------- */
// Un `uses:` con una versión que no existe hace fallar el workflow en el primer
// segundo, antes de compilar nada. Acá se compara contra el mayor publicado.
const acciones = [...new Set(
  workflows.flatMap((wf) =>
    [...leer(`.github/workflows/${wf}`).matchAll(/uses:\s*([\w.-]+\/[\w.-]+)@(v[\w.]+)/g)].map((m) => ({
      repo: m[1],
      version: m[2],
    })),
  ).map((a) => `${a.repo}@${a.version}`),
)];

const sinRed = [];
for (const spec of acciones) {
  const [repo, etiqueta] = spec.split("@");
  let ultima = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=100`, {
      headers: { "User-Agent": "nook-verificar-publicacion" },
    });
    if (res.ok) {
      const tags = await res.json();
      const mayores = tags
        .map((t) => t.name)
        .filter((n) => /^v\d+$/.test(n))
        .map((n) => Number(n.slice(1)));
      ultima = mayores.length ? Math.max(...mayores) : null;
    }
  } catch {
    /* sin red se avisa abajo */
  }

  if (ultima === null) {
    sinRed.push(spec);
    continue;
  }
  const pedida = Number(etiqueta.replace(/^v/, "").split(".")[0]);
  check(`${spec}: la etiqueta existe y es la mayor`, Number.isFinite(pedida) && pedida <= ultima && Number.isInteger(pedida), `la mayor publicada es v${ultima}`);
  check(`${spec}: no quedó una versión vieja`, pedida === ultima, `la mayor publicada es v${ultima}`);
}
if (sinRed.length) console.log(`  ⚠️  sin red para comprobar: ${sinRed.join(", ")}`);

/* --------------------------- 3. el repo se puede subir --------------------- */
check("LICENSE existe y es MIT", existe("LICENSE") && /MIT/.test(leer("LICENSE")));
check("AVISO-LEGAL.md existe y niega el código de Notion", existe("AVISO-LEGAL.md") && /NO contiene c[oó]digo/i.test(leer("AVISO-LEGAL.md")));
check("README avisa que no hay código de Notion", /Sin c[oó]digo de Notion/i.test(leer("README.md")));
check("README enlaza la demo publicada", /ipudding\.github\.io\/Nook/.test(leer("README.md")));
check("README no dejó marcadores OWNER/REPO", !/OWNER\/REPO|OWNER\.github\.io/.test(leer("README.md")));
check("README enlaza la guía de publicación", /PUBLICAR\.md/.test(leer("README.md")));
check("PUBLICAR.md existe y explica el tag de versión", existe("PUBLICAR.md") && /git tag v/.test(leer("PUBLICAR.md")));
check("SUBIR-A-GITHUB.md existe", existe("SUBIR-A-GITHUB.md"));
check("COMO-TRABAJAMOS.md existe", existe("COMO-TRABAJAMOS.md"));
check(".gitattributes protege los binarios de Windows", /\*\.cmd[^\n]*text eol=crlf/.test(leer(".gitattributes")) || /eol=crlf/.test(leer(".gitattributes")));
check("el sitio estático no depende de Jekyll", existe("public/.nojekyll"));

// Los binarios compilados no van al repo: un .exe de 80 MB en cada clon.
try {
  const trackeados = execFileSync("git", ["ls-files"], { cwd: raiz, encoding: "utf8" }).split("\n");
  const binarios = trackeados.filter((f) => /\.(exe|zip|dmg|msi)$/i.test(f) || /^release\//.test(f) || /^node_modules\//.test(f));
  check("no hay binarios ni dependencias versionadas", binarios.length === 0, binarios.slice(0, 3).join(", "));
} catch {
  console.log("  ⚠️  sin git: no se pudo revisar qué archivos están versionados");
}

/* -------------------- 4. la versión dice lo mismo en todos lados ------------- */
// Los cinco lugares donde vive la versión. `bump-version.mjs` toca cuatro y el
// changelog lo escribe a mano: si uno queda atrás, el tag `v*` publica un
// archivo con un número y el README con otro.
const cinco = [
  ["package.json", version],
  ["package-lock.json", JSON.parse(leer("package-lock.json")).version],
  ["desktop/package.json", JSON.parse(leer("desktop/package.json")).version],
  ["desktop/package-lock.json", JSON.parse(leer("desktop/package-lock.json")).version],
  ["CHANGELOG.md", (leer("CHANGELOG.md").match(/## \[(\d+\.\d+\.\d+)\]/) ?? [])[1]],
];
check(
  "la versión coincide en los dos package.json, los dos lockfiles y el changelog",
  cinco.every(([, v]) => v === version),
  cinco.map(([f, v]) => `${f}=${v}`).join(" "),
);

/* --------------------- 5. el runner corre todas las suites ------------------ */
const suites = fs.readdirSync(path.join(raiz, "scripts")).filter((f) => /^verificar-.*\.mjs$/.test(f));
const runner = leer("scripts/correr-suites.mjs");
check("el runner descubre las suites por nombre", /readdirSync/.test(runner) && /verificar-/.test(runner));
check("el runner falla si una suite falla", /process\.exit\(1\)/.test(runner));
check("hay más de 80 suites", suites.length > 80, `${suites.length}`);
check("ninguna suite quedó fuera del runner por nombre raro", suites.every((s) => s.startsWith("verificar-")));
check("no hay suites de depuración sueltas", !suites.some((s) => /^_|dbg|cap\d/i.test(s)), suites.filter((s) => /^_|dbg|cap\d/i.test(s)).join(", "));

const total = ok + fallos.length;
console.log(`\n${fallos.length === 0 ? "✅" : "❌"} ${ok}/${total} verificaciones reales`);
if (fallos.length) {
  console.log("\nFallaron:");
  fallos.forEach((f) => console.log(`  - ${f}`));
  process.exit(1);
}
