import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { NavigationProgress } from "@/components/navigation-progress";
import "./globals.css";

// The files are stored here because Google can answer a build with font addresses
// that Next.js cannot read. Karla is the only typeface every route needs, so it is
// the only one preloaded. The other three load when a page first uses them.
const bodyFont = localFont({
  src: "./fonts/karla.woff2",
  weight: "300 600",
  variable: "--font-body",
  display: "swap"
});

const bodoniFont = localFont({
  src: [
    { path: "./fonts/bodoni-moda.woff2", weight: "400" },
    { path: "./fonts/bodoni-moda.woff2", weight: "700" }
  ],
  variable: "--font-bodoni",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman"
});

const abrilFont = localFont({
  src: "./fonts/abril-fatface.woff2",
  weight: "400",
  variable: "--font-abril",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman"
});

const monoFont = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-400.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-500.woff2", weight: "500" }
  ],
  variable: "--font-mono",
  display: "swap",
  preload: false
});

export const metadata: Metadata = {
  title: "Garderobe",
  applicationName: "Garderobe",
  description: "Your wardrobe in one place: what you own, what you wear, and what to sell nearby.",
  appleWebApp: { title: "Garderobe" },
  // Prices and times are not phone numbers.
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  // The page runs under a notch, and safe-area insets keep its content clear of one.
  viewportFit: "cover",
  themeColor: "#f3eee6"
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
