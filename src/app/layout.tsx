import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "@phosphor-icons/web/regular";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Loaded as a variable font, like Inter: listing fixed weights made two @font-face rules share one
// file, which broke the Cloudflare Pages build. The 500 and 600 the design uses are still there.
const space = Space_Grotesk({ subsets: ["latin"], variable: "--font-space", display: "swap" });

// Runs before the first paint so the page never flashes the wrong theme: the saved choice, else the system's.
const setTheme = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="dark"?"#111410":"#f1f2ef")}catch(e){}`;

export const metadata: Metadata = {
  title: "Budget",
  description: "Personal budget tracker",
  // The tab icon follows the system light/dark setting; the iPhone home-screen icon is src/app/apple-icon.png.
  icons: {
    icon: [
      { url: "/icons/icon-light.svg", type: "image/svg+xml", media: "(prefers-color-scheme: light)" },
      { url: "/icons/icon-dark.svg", type: "image/svg+xml", media: "(prefers-color-scheme: dark)" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  // Opens like an app, with its own name, when added to an iPhone's home screen.
  appleWebApp: { capable: true, title: "Budget", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f1f2ef",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set by the script below before React hydrates, so the server markup can't match it.
    <html lang="en" className={`${inter.variable} ${space.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: setTheme }} />
      </head>
      <body className="font-sans min-h-screen">{children}</body>
    </html>
  );
}
