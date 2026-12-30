import { OfflineShell } from "@/components/providers/OfflineShell";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Noto_Sans_Myanmar } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

const notoMyanmar = Noto_Sans_Myanmar({
  subsets: ["myanmar"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-myanmar",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "SountKyi — Earth Intelligence for Myanmar",
    template: "%s · SountKyi",
  },
  description:
    "SountKyi is Myanmar's national Earth-intelligence platform — satellite imagery, land cover and climate Big Data turned into nationwide crop, yield, pest and hazard predictions.",
  applicationName: "SountKyi",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#11151b" },
    { media: "(prefers-color-scheme: light)", color: "#f2f4f7" },
  ],
};

const prefsScript = `(function(){try{var raw=localStorage.getItem('sountkyi-prefs');var s=raw?(JSON.parse(raw).state||{}):{};var theme=s.theme==='light'?'light':'dark';var lang=s.locale==='my'?'my':'en';var scale=Number(s.uiScale);if(![1,1.15,1.3].includes(scale)){scale=1;}var r=document.documentElement;r.dataset.theme=theme;r.dataset.lang=lang;r.style.setProperty('--ui-scale',String(scale));}catch(e){document.documentElement.dataset.theme='dark';document.documentElement.dataset.lang='en';}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      data-lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${plexMono.variable} ${notoMyanmar.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body>
        <OfflineShell/>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
