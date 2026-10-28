import type { MetadataRoute } from "next";

// The site is a static export, so the manifest has to be built ahead of time.
export const dynamic = "force-static";

// What a phone reads when the site is added to the home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Budget",
    short_name: "Budget",
    description: "Personal budget tracker",
    start_url: "/",
    display: "standalone",
    background_color: "#f3efe6",
    theme_color: "#f3efe6",
    icons: [
      // The "any" icons are full-bleed; the maskable ones shrink the artwork into the safe zone so
      // Android's round and squircle masks don't clip the "b".
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
