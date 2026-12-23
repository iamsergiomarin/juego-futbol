import type { Metadata, Viewport } from "next";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import { leerOpciones } from "@/servidor/indicePartidas";
import "./globals.css";

// El aspecto elegido en Opciones se lee en cada visita, no al compilar.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mánager de fútbol",
  description: "Juego online de gestión de clubes de fútbol.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" data-tema={leerOpciones().tema}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
