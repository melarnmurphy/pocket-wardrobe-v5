import type { Metadata } from "next";
import { Abril_Fatface, Bodoni_Moda, IBM_Plex_Mono, Karla } from "next/font/google";
import { NavigationProgress } from "@/components/navigation-progress";
import "./globals.css";

// Karla is the only typeface every route needs, so it is the only one preloaded.
// The other three load when a page first uses them.
const bodyFont = Karla({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-body",
  display: "swap"
});

const bodoniFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-bodoni",
  display: "swap",
  preload: false
});

const abrilFont = Abril_Fatface({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-abril",
  display: "swap",
  preload: false
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
  preload: false
});

export const metadata: Metadata = {
  title: "Pocket Wardrobe",
  description: "A wardrobe operating system for explainable styling, wear tracking, and trend matching."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU">
      <body
        className={`${bodyFont.variable} ${bodoniFont.variable} ${abrilFont.variable} ${monoFont.variable}`}
      >
        <NavigationProgress />
        {children}
      </body>
    </html>
  );
}
