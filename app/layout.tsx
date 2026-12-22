import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegistroServiceWorker from "@/components/RegistroServiceWorker";

// El export de GitHub Pages vive bajo /<repo>; los metadatos públicos también
// necesitan ese prefijo porque Next no lo agrega a URLs de recursos en metadata.
const basePath = (process.env.BASE_PATH ?? "").trim();
const prefijoPublico =
  basePath && basePath !== "." && basePath !== "/"
    ? `/${basePath.replace(/^\/+|\/+$/g, "")}`
    : "";
const rutaPublica = (ruta: string) => `${prefijoPublico}${ruta}`;

export const metadata: Metadata = {
  title: "Nook — notas, páginas y bases de datos en local",
  description:
    "Workspace personal offline: páginas, editor de bloques y bases de datos guardadas en este dispositivo. Sin agentes de IA, sin nube y sin cuenta obligatoria.",
  category: "productivity",
  keywords: ["notas", "workspace", "bases de datos", "offline", "local-first"],
  openGraph: {
    type: "website",
    siteName: "Nook",
    title: "Nook — notas y bases de datos en local",
    description: "Tu workspace local, privado y disponible sin conexión.",
  },
  applicationName: "Nook",
  /**
   * Instalable desde el navegador (informe #53). No hay apps nativas —eso pediría
   * Xcode, Android Studio y dos publicaciones en tiendas—, pero un **manifiesto**
   * hace que la web responsive se pueda agregar a la pantalla de inicio en el
   * teléfono y abra sin barra del navegador. Es lo más cerca de una app que se
   * puede estar sin plataforma, y no cuesta una dependencia.
   */
  manifest: rutaPublica("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "Nook", statusBarStyle: "default" },
  icons: { icon: rutaPublica("/icono.svg"), apple: rutaPublica("/icono.svg") },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#191919" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <RegistroServiceWorker />
        {children}
      </body>
    </html>
  );
}
