import type { MetadataRoute } from "next";

/** What a phone uses when somebody adds Garderobe to the home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Garderobe",
    short_name: "Garderobe",
    description: "Your wardrobe in one place: what you own, what you wear, and what to sell nearby.",
    lang: "en-AU",
    start_url: "/today",
    display: "standalone",
    background_color: "#faf7f2",
    theme_color: "#f3eee6",
    icons: [
      { src: "/icons/garderobe-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/garderobe-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/garderobe-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
