import { BotonSubir } from "@/components/ui/BotonSubir";
import { TituloPestana } from "@/components/ui/TituloPestana";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "@/components/ui/avisos.css";
import "@/components/ui/efectos.css";
import { DataProvider } from "@/app/contexts/data-context";
import { BotonAlertas } from "@/components/alertas/BotonAlertas";
import { BotonAyuda } from "@/components/ayuda/BotonAyuda";
import { PageExportButton } from "@/components/page-export-button";
import { ThemeProvider } from "@/components/theme-provider";
import { DEFAULT_THEME, THEME_COLOR, THEME_STORAGE_KEY } from "@/lib/theme";
import { MenuFlotante } from "@/components/ui/MenuFlotante";
import { HerramientasGrafico } from "@/components/ui/HerramientasGrafico";
import { Paleta } from "@/components/ui/Paleta";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemedToaster } from "@/components/themed-toaster";
import { Dialogos } from "@/components/ui/Dialogos";
import { ServiceWorker } from "@/components/service-worker";
import { SinConexion } from "@/components/sin-conexion";
import { TrabajoPdfs } from "@/components/abp/pizarra/TrabajoPdfs";
import { TrabajoExportar } from "@/components/abp/pizarra/TrabajoExportar";
import { TrabajoInformes } from "@/components/informes/TrabajoInformes";
import { AvisoEncargos } from "@/components/ui/AvisoEncargos";
import { AvisoExternos } from "@/components/abp-lab/AvisoExternos";
import { ResaltaAncla } from "@/components/ui/ResaltaAncla";
import { IrAlPunto } from "@/components/ui/IrAlPunto";
import { FocoLuz } from "@/components/ui/FocoLuz";
import { ChuletaAtajos } from "@/components/ui/ChuletaAtajos";
import { DescargasEnSegundoPlano } from "@/components/ui/DescargasEnSegundoPlano";
import { AvisoTareasPendientes } from "@/components/portada/AvisoTareasPendientes";
import { AvisoBaseDatos } from "@/components/ui/AvisoBaseDatos";
import { LanzaderaGlobal } from "@/components/video/LanzaderaGlobal";
import { DictadoGlobal } from "@/components/ui/DictadoGlobal";
import { BotonDictado } from "@/components/ui/BotonDictado";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Real Madrid CF Castilla",
  description: "Plataforma Real Madrid CF Castilla",
  manifest: "/manifest.json",
  /* Los pinta `scripts/app-icons.mjs` desde el escudo de la barra superior.
     El de la pestaña sigue siendo `app/favicon.ico`, que Next enlaza solo. */
  icons: {
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  /* El proveedor de tema reescribe esta etiqueta al cambiar de modo. */
  themeColor: THEME_COLOR[DEFAULT_THEME],
  /* 01/12/2026 (el analista, Samsung S23): la web tiene su modo día y su modo
     noche; con esto el «modo oscuro para webs» de Samsung Internet / Chrome no
     la repinta por su cuenta (invertía colores y descuadraba pantallas). */
  colorScheme: "light dark",
};

/**
 * Fija `data-theme` antes de que el navegador pinte nada, para que al recargar
 * en modo día no se vea un fogonazo oscuro. Va en línea a propósito: cualquier
 * script externo llegaría tarde.
 */
const themeInitScript = `
(function(){
  try {
    var stored = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    var theme = stored === "light" || stored === "dark" ? stored : ${JSON.stringify(DEFAULT_THEME)};
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {
    document.documentElement.setAttribute("data-theme", ${JSON.stringify(DEFAULT_THEME)});
  }
})();
`;

/*
| Los tres sitios de fuera a los que la app llama nada más abrir cualquier
| pantalla: las hojas publicadas, el Apps Script que las escribe y el
| almacén de fotos. Abrir la conexión aquí —DNS, TCP y TLS— adelanta entre
| una y tres décimas por cada uno, que hasta ahora se pagaban dentro de la
| primera petición, con la pantalla ya en blanco esperando sus datos.
|
| `crossOrigin` no es adorno: una conexión abierta sin él no le sirve a un
| `fetch()`, que sí va con CORS, y el navegador tendría que abrir otra.
*/
const PRECONECTAR: { url: string; cors?: boolean }[] = [
  { url: "https://docs.google.com", cors: true },
  { url: "https://script.google.com", cors: true },
  ...(process.env.NEXT_PUBLIC_SUPABASE_URL
    ? [{ url: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin }]
    : []),
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {PRECONECTAR.map(({ url, cors }) => (
          <link
            key={url}
            rel="preconnect"
            href={url}
            crossOrigin={cors ? "anonymous" : undefined}
          />
        ))}
      </head>

      <body className="min-h-screen flex flex-col overflow-x-hidden">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />

        <ThemeProvider>
          <DataProvider>
            {children}
            {/* 17/12/2026: en el móvil, un hueco al final para que lo último de cada pantalla suba por encima de la píldora de avisos y del menú ⋮. */}
            <div aria-hidden data-export-hide className="h-16 shrink-0 sm:hidden print:hidden" />

            {/*
            | Las cuatro herramientas, detrás de un solo botón.
            |
            | Eran cuatro flotantes apilados en el borde derecho, 250 px de
            | pantalla ocupados en todas las páginas para cosas que no se usan
            | a menudo. El orden es el de uso: primero entender la pantalla,
            | luego lo pendiente, y al final lo que cambia cómo se ve o se
            | lleva. La ayuda se quita sola en las pantallas que no tienen.
            */}
            <MenuFlotante>
              <BotonAyuda />
              <BotonAlertas />
              <ThemeToggle />
              <BotonDictado />
              <PageExportButton />
            </MenuFlotante>

            {/* PNG HD, pantalla completa y vídeo por jornadas en la esquina de cada gráfico (18/11/2026). */}
            <HerramientasGrafico />

            {/* Ctrl+K: ir a cualquier pantalla tecleando. Una vez para toda la app. */}
            <Paleta />
            <ThemedToaster />
            {/* Confirmar y pedir texto con el estilo del club, en vez de las ventanas del navegador (04/11/2026). */}
            <Dialogos />
            <ServiceWorker />
            <SinConexion />
            {/* Los PDF de ABP por jugador siguen preparándose al cambiar de pantalla. */}
            <TrabajoPdfs />
            {/* Y las demás exportaciones de la pizarra de ABP, que tampoco se cortan al navegar (31/10/2026). */}
            <TrabajoExportar />
            {/* Y los vídeos de los informes PRE y POST del partido y de ABP, y sus envíos por correo o WhatsApp (02/11/2026). */}
            <TrabajoInformes />
            {/* Y TODAS las demás descargas de la app (PDF, PPT, PNG, ZIP): siguen al cambiar de pantalla y avisan al terminar (08/11/2026). */}
            <DescargasEnSegundoPlano />
            {/* Los encargos de Ajustes avisan al terminar, estés donde estés (29/10/2026). */}
            <AvisoEncargos />
            {/* Y los análisis externos de ABP nuevos, para el dueño del laboratorio (23/11/2026). */}
            <AvisoExternos />
            {/* El enlace de una idea de X baja hasta lo nuevo y lo resalta (22/11/2026). */}
            <ResaltaAncla />
            {/* Lo que se busca en Ctrl+K baja hasta su bloque y lo resalta (#ir=…, 08/12/2026). */}
            <IrAlPunto />
            <FocoLuz />
            <ChuletaAtajos />
            {/* Al entrar, lo que quedó sin hacer de días anteriores en «Mis tareas» (31/10/2026). */}
            <AvisoTareasPendientes />
            <AvisoBaseDatos />
            {/* Volver arriba en las pantallas largas, en todas (14/11/2026). */}
            <BotonSubir />
            <TituloPestana />
            {/* Dos dedos en el mousepad sobre cualquier vídeo: más rápido o más lento (31/10/2026). */}
            <LanzaderaGlobal />
            {/* Un micro junto a cada campo de texto para dictar en vez de teclear, sobre todo en el móvil (26/12/2026). */}
            <DictadoGlobal />
          </DataProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}