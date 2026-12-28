import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist } from "next/font/google";
import { ThemeProvider } from "~/lib/theme";
import { Toasts } from "./_components/ui/Toasts";
import { VersionGuard } from "./_components/VersionGuard";

const siteUrl = "https://csv-ai-analyzer.maxgfr.fr";
const title = "CSV AI Analyzer: analyze CSV and Excel files with AI";
const description =
  "Open a CSV or Excel file in your browser, get a summary, charts and anomalies, and ask questions about it. Works with your own AI key or a local model.";

export const metadata: Metadata = {
  title: {
    default: title,
    template: "%s | CSV AI Analyzer",
  },
  description,
  icons: [
    { rel: "icon", url: "/icon.svg", type: "image/svg+xml" },
    { rel: "icon", url: "/favicon.ico", sizes: "48x48" },
  ],
  keywords: [
    "CSV analyzer",
    "AI data analysis",
    "CSV to chart",
    "data visualization",
    "OpenAI GPT",
    "free CSV tool",
    "online CSV viewer",
    "data anomaly detection",
    "chart generator",
    "privacy-first analytics",
  ],
  authors: [{ name: "Maxime Golfier", url: "https://maxgfr.fr/" }],
  creator: "Maxime Golfier",
  metadataBase: new URL(siteUrl),
  alternates: {
    canonical: "/",
    languages: { en: "/", fr: "/fr/", "x-default": "/" },
  },
  openGraph: {
    title,
    description,
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "CSV AI Analyzer",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

// JSON-LD structured data for SEO
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "CSV AI Analyzer",
  url: `${siteUrl}/`,
  description,
  image: `${siteUrl}/og.png`,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  inLanguage: ["en"],
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "EUR",
  },
  featureList: [
    "Summary of a CSV or Excel file",
    "Chart suggestions: bar, line, pie, scatter and area",
    "Anomaly and outlier detection",
    "Questions about the data in plain language",
    "Your own API key, or a model on your own machine",
  ],
  browserRequirements:
    "Requires JavaScript. Works on Chrome, Firefox, Safari, Edge.",
  sameAs: "https://github.com/maxgfr/csv-ai-analyzer",
  author: {
    "@type": "Person",
    name: "Maxime Golfier",
    url: "https://maxgfr.fr/",
  },
  softwareVersion: process.env.NEXT_PUBLIC_APP_VERSION,
};

// 'unsafe-eval' is only needed by the dev server (React Refresh / Turbopack);
// 'wasm-unsafe-eval' lets pqbox, which encrypts the API key, run its WebAssembly
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // AI calls go straight to the provider (https) or to a local server
  "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "form-action 'self'",
].join("; ");

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`dark ${geist.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Security: restrict script, style and form sources (frame-ancestors is ignored in <meta>) */}
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* The page can come from a cache older than the last deployment, whose
            scripts are gone: without them nothing answers. Reload it once. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&t.src.indexOf("/_next/")>0)try{var k="csv-ai-analyzer:reloaded",n=Date.now();if(n-(+sessionStorage.getItem(k)||0)>60000){sessionStorage.setItem(k,n);location.reload()}}catch(x){}},true);`,
          }}
        />
        {/* Anti-flash: apply the mode and the theme before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("csv-ai-analyzer:theme")||localStorage.getItem("csv-ai-theme")||"auto";var d=m==="dark"||(m==="auto"&&window.matchMedia("(prefers-color-scheme:dark)").matches);document.documentElement.classList.remove("dark","light");document.documentElement.classList.add(d?"dark":"light");var p=localStorage.getItem("csv-ai-analyzer:palette");if(p)document.documentElement.dataset.palette=p}catch(e){}})();`,
          }}
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        <ThemeProvider>
          {children}
          <Toasts />
          <VersionGuard />
        </ThemeProvider>
      </body>
    </html>
  );
}
