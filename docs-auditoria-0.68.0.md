# Verificación de regresión 0.68.0 — resultados

## Compilación y calidad estática

- `npx tsc --noEmit`: ✅ salida 0.
- `npm run lint`: ✅ salida 0; **0 errores, 4 advertencias** de hooks (no bloquean).
- `npm run build:static`: ✅ salida 0.
- `verificar-publicacion.mjs`: ✅ **40/40** (incluida la coherencia de versión 0.68.0 en ambos `package.json`, lockfiles y changelog).

## Accesibilidad y volumen

- `verificar-accesibilidad.mjs`: ✅ **5/5**: inicio claro, inicio oscuro, tabla, Configuración y móvil 390 px; axe no reporta violaciones.
- `verificar-bd-grande.mjs`: ✅ **10/10** sobre 2.000 filas (tabla, lista y feed con ventana).

## Regresión amplia — corrida final

`correr-suites.mjs` contra el build 0.68.0: **87/87 suites verdes, 1.744/1.744
comprobaciones, 17,6 minutos**, 2 suites salteadas (`verificar-desktop.mjs` y
`verificar-lockfile.mjs`). 0 fallas. El conteo anterior de 1.745/85 pertenece al
build previo, antes de agregar estas suites; README y comparativa se actualizan a
los números de esta corrida.