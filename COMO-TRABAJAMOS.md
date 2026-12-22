# Cómo trabajo sobre el repo `iPUDDING/Nook`

## El problema, en una línea

El agente de este chat **no tiene conexión con GitHub**: en este entorno no existe el
conector de GitHub (lo consulté y responde «unsupported»), no hay credenciales
guardadas y el repo `iPUDDING/Nook` **no es público** (da 404 sin sesión), así que no
puedo ni leerlo. Por eso no puedo hacer `git push` por mi cuenta: lo que sí puedo
hacer es **escribir el código y entregarte el cambio empaquetado** para que lo suba
GitHub Desktop con dos clics.

## Estado del repo que tenés en tus manos

Mi copia de trabajo está limpia y en este commit:

```
8021a61d6c67bbc9bddf9f860589b2e51cc6133f   «guia: no fijar el numero de commits»
57 commits · rama master · sin archivo pendiente
```

**Comprobalo en tu clon** (GitHub Desktop → pestaña *History*, o en una terminal):

```bash
git rev-parse HEAD      # tiene que dar 8021a61d6c67bbc9bddf9f860589b2e51cc6133f
git log --oneline | wc -l   # 57
```

Si coincide, subiste todo bien. Si no coincide o hay menos commits, lo que subiste
está incompleto o es otro árbol, y conviene rehacer la publicación desde el `.zip`.

## Cómo me pasás un cambio (el circuito que funciona hoy)

1. **Yo edito** en el workspace de este chat y verifico con las suites (clics reales,
   `tsc`, build).
2. **Te entrego un `.patch`** (o un `.zip`, si preferís el árbol entero). Cada `.patch`
   es un commit con mensaje, autor y fecha.
3. **Vos lo aplicás** en tu clon local:

   ```bash
   cd ruta\a\nook
   git am ruta\a\nook-ola51.patch     # aplica el commit tal cual
   ```

   Si el patch no aplica (porque editaste lo mismo por tu lado), se cancela con
   `git am --abort` y no queda nada a medias.
4. **GitHub Desktop** detecta los commits nuevos → *Push origin*.

Para varios commits, te doy un `.patch` por commit y los aplicás en orden, o te doy un
solo `.bundle`:

```bash
git fetch ruta\a\nook.bundle master:cambios
git merge cambios
```

## Si querés que yo empuje directo

Sólo hay dos maneras, y las dos tienen costo:

### A. Que el repo sea público — sirve para leer, no para escribir

Con el repo público yo puedo **leer** lo que subiste (comparar archivos, revisar el
`README` renderizado, ver si falta algo). **No** me habilita a escribir: GitHub no
permite escribir sin un token o una sesión, y yo no tengo ninguna.

### B. Un token con permisos mínimos — última opción, y con reglas

Si de verdad necesitás que yo haga los commits y los push, se puede con un **token de
acceso personal *fine-grained***:

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained
   tokens → Generate new token**.
2. **Repository access:** *Only select repositories* → `iPUDDING/Nook`.
3. **Permissions → Repository permissions → Contents: Read and write**. Nada más.
   (No hace falta *Administration*, ni *Workflows*, ni *Secrets*.)
4. **Expiration:** 7 días.
5. Generá el token y pasámelo en el chat.

Y las reglas, dichas claras:

- El token **queda escrito en esta conversación**. No es un lugar seguro para un
  secreto de larga vida: por eso 7 días y un solo repo.
- **Revocalo** cuando terminemos, en la misma pantalla donde lo creaste
  (*Revoke*). No esperes a que expire.
- Con ese permiso yo puedo **leer y reescribir el contenido del repo**. No puedo
  tocar los *workflows*, ni los *secrets*, ni la configuración del repo, ni otros
  repos tuyos.
- Si preferís no exponerlo, no pasa nada: el circuito del patch de arriba hace lo
  mismo con dos clics de tu parte y cero secretos compartidos.

## Lo que NO hace falta

- No hace falta que me agregues como colaborador: yo no soy una cuenta de GitHub.
- No hace falta pagar nada ni cambiar permisos del repo.
- No hace falta que me pases tu contraseña de GitHub. Nunca.

## Resumen para decidir

| Querés | Camino |
| --- | --- |
| Que yo edite y vos subas (2 clics) | **Patch / zip** — sin secretos, funciona ya |
| Que yo lea lo que subiste | Poné el repo **público** y avisame |
| Que yo haga el `push` | Token *fine-grained* de 7 días, un repo, sólo *Contents*, y lo revocás al final |
