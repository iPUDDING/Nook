# Subir esta entrega a `iPUDDING/Nook`

El repo ya existe. Esta guía es sólo para **meter los commits nuevos** y dejarlo
listo para publicar (después seguí con [`PUBLICAR.md`](./PUBLICAR.md)).

Hay dos caminos. Los dos terminan igual: los commits nuevos arriba de `main` y la
pestaña Actions corriendo.

---

## Camino A — `.zip` (recomendado, sin terminal)

El `nook-0.66.0-github.zip` de esta entrega **es un repositorio git completo**:
trae la historia entera (57 commits + los nuevos), la rama `main` y todo el código.
No hay que inicializar nada.

1. **Descomprimí fuera de OneDrive / Dropbox / Google Drive.** Esos servicios
   sincronizan la carpeta `.git` mientras git escribe y la corrompen. Algo como
   `C:\proyectos\nook` va bien.
2. Abrí **GitHub Desktop** → *File → Add local repository…* → elegí la carpeta
   `nook` (la que tiene `.git` adentro) → *Add*.
3. Si el repo ya lo tenías publicado en GitHub: *Repository → Repository settings
   → Remote* tiene que apuntar a `https://github.com/iPUDDING/Nook.git`. Si la
   carpeta es nueva, usá **Publish repository** con *Name* `Nook` y destildá
   *Keep this code private* (Pages y las Releases necesitan repo público).
4. **Fetch origin** y, si hay algo, **Pull** — así no pisás nada que hayas hecho
   desde la web (por ejemplo, commits de la propia interfaz de GitHub).
5. **Push origin**.

> **Si venías con la rama `master`**: esta entrega la renombra a `main`, que es la
> que esperan los workflows. Si tu clon local quedó en `master`, en GitHub Desktop
> *Branch → Rename…* → `main`. Y en GitHub → *Settings → Branches* cambiá la rama
> por defecto a `main`, y borrá `master` cuando todo esté verde.

### Si preferís la terminal (en vez de copiar carpetas)

```bash
cd C:/proyectos/nook
git fetch origin
git checkout main          # o: git checkout -b main
git pull --ff-only
# descomprimí el zip en otra carpeta y traé los archivos, o aplicá el .patch del camino B
git push origin main
```

---

## Camino B — `.patch` (si querés ver qué cambia cada commit)

El archivo `publicacion-0.66.0.patch` trae los commits nuevos uno por uno, con su
mensaje. Se aplica sobre el clon que ya tenés:

```bash
cd C:/proyectos/nook
git checkout main
git am publicacion-0.66.0.patch      # si algo falla: git am --abort
git log --oneline | head -3           # ver los commits aplicados
git push origin main
```

Si `git am` se queja de la rama o del estado sucio, primero `git status` y
`git pull --ff-only`; nunca resuelvas a mano un conflicto sobre `.github/` sin
leerlo, son cuatro archivos chicos.

---

## Qué cambia en esta entrega (y por qué importaba)

| Cambio | Por qué |
| --- | --- |
| Los 3 workflows pasan a `branches: [main, master]` | Estaban en `[main]` y la rama era `master`: **CI, Pages y el `.exe` no se ejecutaban nunca** |
| La rama del repo pasa a `main` | Es la que GitHub crea por omisión y la que usan las guías |
| `ci.yml` corre **todas** las suites (`scripts/correr-suites.mjs`) | Antes corría 15 de 84: un verde de CI no probaba la app |
| Acciones de GitHub al día (checkout v7, upload-artifact v7…) | Las viejas quedan sin soporte y fallan al arrancar |
| `PUBLICAR.md` nueva; `docs/GITHUB.md` se va | La guía vieja tenía `OWNER/REPO` de marcador: seguirla publicaba enlaces rotos |
| `verificar-publicacion.mjs` (56 comprobaciones) | Para que esto no vuelva a pasar sin que nadie lo note |

---

## Qué NO va en el repo (y por qué)

| No incluido | Motivo |
| --- | --- |
| `node_modules/` | se regenera con `npm ci`; son cientos de MB |
| `.next/`, `out/` | se regeneran con `npm run build` / `build:static` |
| `desktop/release/`, los `.exe` | binarios de 80 MB; van en *Releases*, no en el historial |
| `test-results/` | capturas temporales de las suites |

Todo eso ya está en `.gitignore`.

---

## Cómo comprobar que quedó bien

En la carpeta del repo:

```bash
git log --oneline | head -3      # el último commit es el de publicación
git status                       # working tree clean
npm ci                           # ~10 s con caché
npx tsc --noEmit                 # 0 errores
npm run build:static             # genera out/
node scripts/correr-suites.mjs http://127.0.0.1:4321 --sin-lockfile   # las 85 suites
```

En GitHub, pestaña **Actions**: tiene que aparecer un run de **build** con los dos
jobs (`web` y `e2e`) y, si ya encendiste Pages, uno de **pages**.

---

## Sobre el contenido: nada de Notion

El repositorio **no contiene código, archivos ni recursos de Notion**. El detalle
—qué se midió, qué no se copió, marcas y licencias de terceros— está en
[`AVISO-LEGAL.md`](./AVISO-LEGAL.md), y el `README` lo dice en la primera
sección. La descripción sugerida del repo también lo aclara.
