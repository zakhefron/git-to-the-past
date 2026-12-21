import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/figtree";
import "@fontsource/anton/400.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import { currentYear } from "@/types/wrapped";

export function generateMetadata(): Metadata {
  const year = currentYear();
  return {
    title: `GitToThePast — Every commit has a story. Let's rewind ${year}.`,
    description:
      "GitToThePast turns a year of public GitHub work into a six-chapter story that plays full screen. Watch it, download a real MP4 or WebM, or embed the player. Everything is built in your browser.",
    applicationName: "GitToThePast",
    keywords: ["GitHub Wrapped", "GitToThePast", String(year), "year in code", "developer recap", "developer video"],
    openGraph: {
      title: `GitToThePast — Every commit has a story. Let's rewind ${year}.`,
      description:
        "Your public year on GitHub, told in six short chapters. Five switchable scores, one browser-rendered video.",
      type: "website",
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070812" },
    { media: "(prefers-color-scheme: light)", color: "#F7F2E9" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_BOOT = `(function(){try{var k="gittothepast:theme";var s=localStorage.getItem(k);var t=(s==="light"||s==="dark")?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-screen bg-night text-cream antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
