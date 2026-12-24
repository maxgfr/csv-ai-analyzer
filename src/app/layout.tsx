import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Toaster } from "sonner";
import { ThemeProvider } from "~/lib/theme";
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
        {/* Anti-flash: apply theme class before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("csv-ai-analyzer:theme")||localStorage.getItem("csv-ai-theme")||"auto";var d=m==="dark"||(m==="auto"&&window.matchMedia("(prefers-color-scheme:dark)").matches);document.documentElement.classList.remove("dark","light");document.documentElement.classList.add(d?"dark":"light")}catch(e){}})();`,
          }}
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        <ThemeProvider>
          {/* Background effects */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            <div className="floating-orb floating-orb-1" />
            <div className="floating-orb floating-orb-2" />
            <div className="floating-orb floating-orb-3" />
            <div className="bg-grid-pattern absolute inset-0" />
          </div>

          {/* Main content */}
          <div className="relative z-10">{children}</div>

          {/* Toast notifications */}
          <Toaster position="bottom-right" richColors />
          <VersionGuard />

          {/* Footer with legal link */}
          <footer
            className="relative z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-6 text-center text-sm"
            style={{ color: "var(--text-secondary)" }}
          >
            <Link
              href="/legal"
              className="transition-colors hover:text-violet-400"
            >
              Privacy & Legal
            </Link>
            <span style={{ color: "var(--text-tertiary)" }}>•</span>
            <a
              href="https://github.com/maxgfr/csv-ai-analyzer"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-violet-400"
            >
              GitHub
            </a>
            <span style={{ color: "var(--text-tertiary)" }}>•</span>
            {/* A whole address: only the public site serves the French page */}
            <a
              href="https://csv-ai-analyzer.maxgfr.fr/fr/"
              hrefLang="fr"
              lang="fr"
              className="transition-colors hover:text-violet-400"
            >
              Français
            </a>
            <span style={{ color: "var(--text-tertiary)" }}>•</span>
            <span>
              Related:{" "}
              <a
                href="https://db-schema-viewer.maxgfr.fr/"
                className="transition-colors hover:text-violet-400"
              >
                DB Schema Viewer
              </a>
              ,{" "}
              <a
                href="https://regressio.maxgfr.fr/"
                className="transition-colors hover:text-violet-400"
              >
                Regressio
              </a>
            </span>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
