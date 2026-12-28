import Link from "next/link";

const LINK = "underline-offset-4 hover:text-foreground hover:underline";

export function SiteFooter() {
  return (
    <footer className="border-line text-ui text-muted border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 sm:px-6">
        <Link href="/legal" className={LINK}>
          Privacy & Legal
        </Link>
        <a
          href="https://github.com/maxgfr/csv-ai-analyzer"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          GitHub
        </a>
        {/* A whole address: only the public site serves the French page */}
        <a
          href="https://csv-ai-analyzer.maxgfr.fr/fr/"
          hrefLang="fr"
          lang="fr"
          className={LINK}
        >
          Français
        </a>
        <span className="sm:ml-auto">
          Related:{" "}
          <a href="https://db-schema-viewer.maxgfr.fr/" className={LINK}>
            DB Schema Viewer
          </a>
          ,{" "}
          <a href="https://regressio.maxgfr.fr/" className={LINK}>
            Regressio
          </a>
        </span>
      </div>
    </footer>
  );
}
