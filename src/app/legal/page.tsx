import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteFooter } from "../_components/SiteFooter";

const description =
  "What CSV AI Analyzer keeps in your browser, what an AI provider receives when you use an AI feature, and how your API key is stored.";

export const metadata: Metadata = {
  // The root layout's template appends " | CSV AI Analyzer"
  title: "Legal & Privacy",
  description,
  alternates: { canonical: "/legal/" },
  // replaces the whole object of the root layout, which describes the home page
  openGraph: {
    title: "Legal & Privacy | CSV AI Analyzer",
    description,
    type: "website",
    locale: "en_US",
    url: "/legal/",
    siteName: "CSV AI Analyzer",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
  },
};

export default function LegalPage() {
  return (
    <>
      <main className="mx-auto max-w-2xl px-4 py-8 text-[0.9375rem] leading-relaxed text-pretty sm:px-6">
        {/* Back Button */}
        <Link
          href="/"
          className="text-ui text-muted hover:bg-hover hover:text-foreground -ml-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to App
        </Link>

        <h1 className="mt-10 mb-10 text-3xl font-semibold tracking-tight">
          Legal & Privacy
        </h1>

        <div className="space-y-10">
          {/* Privacy Section */}
          <section>
            <h2 className="text-lg font-semibold">Privacy Policy</h2>
            <div className="text-muted mt-3 space-y-3">
              <p>
                CSV AI Analyzer is designed with privacy as a core principle. We
                believe your data is yours and should stay that way.
              </p>
              <h3 className="text-foreground font-medium">
                What we DON&apos;T store:
              </h3>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>Your CSV files or any data you upload</li>
                <li>Your API keys on our servers</li>
                <li>Analysis results or chat history</li>
                <li>Any personally identifiable information</li>
              </ul>
            </div>
          </section>

          {/* Data Processing Section */}
          <section>
            <h2 className="text-lg font-semibold">
              How Your Data is Processed
            </h2>
            <div className="text-muted mt-3 space-y-3">
              <p>
                Your file is read, filtered and charted{" "}
                <strong className="text-foreground font-medium">
                  in your browser
                </strong>
                . Only an AI feature sends part of it elsewhere:
              </p>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>You open a file: it stays in your browser&apos;s memory</li>
                <li>
                  When you use an AI feature, a summary and, for some features,
                  rows of the file are sent to the AI provider (listed below)
                </li>
                <li>
                  Your API key stays in your browser (see below): it is sent
                  only to the AI provider you chose, never to us
                </li>
                <li>
                  When you close the browser tab, all data is gone, unless you
                  saved or shared the analysis yourself
                </li>
              </ol>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold">Shared Analyses</h2>
            <div className="text-muted mt-3 space-y-3">
              <p>
                &quot;Copy a link&quot; and &quot;Save as a file&quot; upload
                nothing. The link and the file contain the rows, the charts, the
                answers and the chat, compressed but not encrypted: whoever has
                one can read them. Your API key is never included.
              </p>
              <p>
                The content of a link is in the part of the address after{" "}
                <code className="bg-selected text-foreground rounded px-1 text-xs">
                  #
                </code>
                , which browsers do not send to this site. It does stay in your
                browser history, and in the app you send the link with.
              </p>
            </div>
          </section>

          {/* Third Party Section */}
          <section>
            <h2 className="text-lg font-semibold">Third-Party Services</h2>
            <div className="text-muted mt-3 space-y-3">
              <p>
                When you use AI features, your browser sends requests directly
                to the AI provider you selected in the API settings (OpenAI,
                Anthropic, Google, Mistral, another compatible provider, or your
                own custom endpoint). Depending on the feature, a request
                contains:
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Summary, charts and suggested questions (requested when you
                  open the chat): column names and types, per-column statistics,
                  totals per category and per period, a few example values and
                  the first 5 rows
                </li>
                <li>
                  Anomaly detection: the same summary plus the first 50 rows
                </li>
                <li>
                  Chat: the same summary, your question, your recent questions
                  and answers, and the first rows of the file, up to 20,000
                  characters: a small file is sent whole. The chat shows how
                  many rows before you ask, and lets you leave them out
                </li>
                <li>Your API key, in the request headers</li>
              </ul>
              <p>
                Long cell values are cut to 200 characters. These requests are
                processed under your provider&apos;s own terms and privacy
                policy; review its data retention rules before analyzing
                sensitive data. With a custom endpoint on your own machine,
                nothing leaves it.
              </p>
            </div>
          </section>

          {/* API Key Security */}
          <section>
            <h2 className="text-lg font-semibold">API Key Security</h2>
            <div className="text-muted mt-3 space-y-3">
              <p>This site uses no cookies. What it stores in your browser:</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Your API key, never in clear text: it is encrypted with
                  XChaCha20-Poly1305 (through the pqbox library) under a random
                  256-bit key kept in{" "}
                  <code className="bg-selected text-foreground rounded px-1 text-xs">
                    IndexedDB
                  </code>
                  . The encrypted key stays in{" "}
                  <code className="bg-selected text-foreground rounded px-1 text-xs">
                    sessionStorage
                  </code>{" "}
                  for the current tab only, erased when you close it. If you
                  tick &quot;Remember on this device&quot;, it goes to IndexedDB
                  instead and stays until you press Clear or clear site data
                </li>
                <li>
                  Preferences, in{" "}
                  <code className="bg-selected text-foreground rounded px-1 text-xs">
                    localStorage
                  </code>
                  : provider, model, response language, custom endpoint, theme
                  and its colors, and whether the chat sends rows
                </li>
                <li>
                  The key is never sent to this site: it only travels, over
                  HTTPS, to the AI provider you selected. A custom endpoint must
                  use HTTPS, or plain HTTP on this computer (Ollama, LM Studio)
                </li>
                <li>
                  The key never appears in clear in the browser&apos;s storage,
                  but the encryption key is kept in the same browser: code
                  running in this page, a malicious browser extension, or anyone
                  with a copy of your browser profile can decrypt it. Avoid
                  &quot;Remember&quot; on shared computers
                </li>
              </ul>
            </div>
          </section>

          {/* Contact */}
          <section>
            <h2 className="text-lg font-semibold">Contact</h2>
            <p className="text-muted mt-3">
              If you have any questions about our privacy practices, please open
              an issue on our GitHub repository.
            </p>
          </section>

          <p className="text-ui text-faint pb-10">
            Last updated: December 2026
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
