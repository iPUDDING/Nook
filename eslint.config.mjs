// Configuración de ESLint en formato plano (flat config), la que pide ESLint 9.
//
// Por qué existe este archivo: `npm run lint` era `next lint`, que en Next 15.5
// ya está descontinuado y abre un **asistente interactivo** en vez de lintar. O
// sea: el script "lint" no linteaba nada y en CI se hubiera colgado esperando
// una respuesta. Acá se elige la configuración a mano y se declara el conjunto de
// reglas que el proyecto quiere hacer cumplir.
//
// Criterio: se activa lo que detecta errores de verdad (hooks mal usados, variables
// sin usar, `console` suelto en componentes, claves repetidas en JSX) y se deja
// fuera lo puramente estético, que no aporta y sólo genera ruido en un código de
// 38.000 líneas escrito a mano.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
  {
    // Lo compilado y las dependencias no se lintean.
    ignores: [
      "out/**",
      ".next/**",
      "node_modules/**",
      "desktop/release/**",
      "test-results/**",
      "next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      "@next/next": nextPlugin,
      "react-hooks": reactHooks,
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        window: "readonly",
        document: "readonly",
        localStorage: "readonly",
        sessionStorage: "readonly",
        navigator: "readonly",
        performance: "readonly",
        console: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        fetch: "readonly",
        URL: "readonly",
        Blob: "readonly",
        File: "readonly",
        FileReader: "readonly",
        FormData: "readonly",
        HTMLElement: "readonly",
        HTMLInputElement: "readonly",
        HTMLTextAreaElement: "readonly",
        HTMLDivElement: "readonly",
        HTMLButtonElement: "readonly",
        Element: "readonly",
        Node: "readonly",
        Event: "readonly",
        KeyboardEvent: "readonly",
        MouseEvent: "readonly",
        DragEvent: "readonly",
        CustomEvent: "readonly",
        AbortController: "readonly",
        IntersectionObserver: "readonly",
        ResizeObserver: "readonly",
        MutationObserver: "readonly",
        SpeechSynthesisUtterance: "readonly",
        IndexedDB: "readonly",
        indexedDB: "readonly",
        IDBKeyRange: "readonly",
        crypto: "readonly",
        structuredClone: "readonly",
        Image: "readonly",
        alert: "readonly",
        confirm: "readonly",
        process: "readonly",
      },
    },
    rules: {
      // Las reglas de Next que atajan bugs clásicos (imágenes sin tamaño, enlaces
      // que recargan la página, hooks de cliente mal usados).
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,

      // Los dos errores de hooks que React no perdona.
      "react-hooks/rules-of-hooks": "error",
      // Las dependencias faltantes se dejan como aviso: el proyecto ya usa
      // `eslint-disable-next-line react-hooks/exhaustive-deps` a mano donde hace
      // falta, y convertirlo en error obligaría a tocar decenas de efectos.
      "react-hooks/exhaustive-deps": "warn",

      // TypeScript: el proyecto no tiene `any` ni `@ts-ignore` (verificado), así
      // que se pueden dejar como error sin romper nada.
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": "error",
      // Los `_` delante del nombre son la marca de "esto existe por la firma".
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Un `console.log` olvidado en un componente termina en la consola del
      // usuario. `console.error` y `console.warn` sí se permiten (los usan los
      // manejadores de error a propósito).
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    // Los scripts de verificación y los del build son herramientas de consola:
    // ahí `console.log` es la salida, no un descuido, y el patrón `cond ? ok() :
    // mal()` (una expresión ternaria sin asignar) es cómo reportan cada chequeo.
    // También corren código dentro de `page.evaluate`, así que necesitan los
    // globales del navegador además de los de Node.
    files: ["scripts/**/*.mjs", "scripts/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      "no-console": "off",
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-unused-expressions": "off",
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // El service worker usa el entorno Worker, no el DOM principal.
    files: ["public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    // `desktop/main.cjs` y los scripts del escritorio son CommonJS de Node.
    files: ["desktop/**/*.cjs", "desktop/**/*.mjs"],
    languageOptions: { globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off", "no-console": "off" },
  },
];
