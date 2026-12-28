# AGENTS.md

## Project Overview

CSV AI Analyzer — a Next.js app for analyzing CSV and Excel (.xlsx) files with AI. The core logic lives in the standalone npm package `csv-charts-ai` in `packages/csv-charts-ai/`.

## Commands

```bash
pnpm dev              # Start dev server (Turbopack)
pnpm build            # Production build (Next.js)
pnpm lint             # Run ESLint
pnpm lint:fix         # Auto-fix lint + prettier issues
pnpm typecheck        # TypeScript type checking (tsc --noEmit)

# Package (csv-charts-ai)
cd packages/csv-charts-ai
pnpm build            # Build package with tsup
pnpm test             # Run vitest tests (208 tests)
pnpm test:watch       # Run tests in watch mode
```

## Before Committing

Always run before committing to catch issues early:

```bash
pnpm lint             # Must pass with 0 errors
pnpm build            # Must compile successfully (includes TypeScript check)
```

The project uses prettier via eslint (`prettier/prettier` rule). Use `pnpm lint:fix` to auto-format.

## Architecture

- **App**: Next.js 16 (App Router) in `src/`
- **Package** (`csv-charts-ai`): The "brain" of the project — bundles core deps (`ai`, `zod`, `read-excel-file`) and provides a **pluggable provider registry** (`registerProvider` / `fromSDK`) so consumers install only the AI SDKs they need (`@ai-sdk/openai`, `@ai-sdk/anthropic`, etc.) as optional peer deps. Chart components use a pluggable icon system (`ChartIconProvider`) — no `lucide-react` dependency. Only `react` and `recharts` remain as optional peer deps (for chart components).
- **State**: React local state + page-level props drilling + external store for AI chat (`src/lib/chat-store.ts`)
- **File parsing**: App uses PapaParse for CSV (`src/lib/csv-parser.ts`) and delegates to the package for XLSX. The package has its own zero-dep CSV parser.
- **AI service**: `src/lib/ai-service.ts` registers AI providers (`openai`, `anthropic`, `google`, `mistral`) at import time, then bridges app settings to the package's `createAppModel()`. All AI logic is delegated to the package.
- **Layout**: `src/app/page.tsx` holds the state and the logic; `src/app/_components/workspace/` draws an open file (`Workspace`: top bar, one view at a time among Data, Charts and Compare, and the AI panel, which becomes a fourth view under 1024px). Every view stays mounted and the hidden ones use `visibility: hidden`, never `display: none`: Recharts draws nothing without a width, and the PDF report captures the charts from any view
- **Fullscreen**: `FullscreenCard` uses CSS `position: fixed` (not portals) to preserve child component state. An ancestor with a `transform`, `filter` or `backdrop-filter` breaks it
- **Styling**: TailwindCSS v4. Colors are semantic tokens defined for both themes in `src/styles/globals.css` (`bg-panel`, `text-muted`, `border-line`, `text-accent`…): no palette class such as `gray-400` in components. Controls come from `src/app/_components/ui/`. White or dark panels on a frame tinted with the theme (`bg-chrome`), 1px lines, no gradient or glow; the accent marks focus, selection, links, primary buttons and data (column overview). Icons are lucide, never emoji. Charts get their colors from `ChartDisplay.tsx` and their classes from the `classNames` prop of the package
- **Messages**: toasts tell what just happened; what is still running shows where it happens (button, skeleton), so that nothing covers the chat field for long
- **Theming**: `src/lib/theme.tsx` provides `ThemeProvider` with localStorage persistence (`csv-ai-analyzer:theme`; the older `csv-ai-theme` key and cookie are migrated once) + system preference detection. Anti-flash script in `layout.tsx` applies the theme class before first paint. The five color themes are listed in `src/lib/palettes.ts` and stored under `csv-ai-analyzer:palette`; each one sets `--hue`, `--tint` and two accents on `html[data-palette]` in `globals.css`, from which every other color follows. Their chart colors are in `src/lib/chart-themes.ts`: check a change with a color-blindness validator, and add the dark color to the light one it becomes in PDFs
- **Sharing**: `src/lib/share.ts` packs an open file and its results as gzipped JSON, either in the address after `#share=` (30,000 characters at most) or in a `.csvai` file. Nothing is uploaded and the API key is never included. What is opened is validated with zod: raise `version` when the format changes, and keep reading the older ones
- **Stale pages**: GitHub Pages caches the HTML for 10 minutes while a deployment deletes the old scripts, so an inline script in `layout.tsx` reloads the page once when one of them is missing

## Key Conventions

- All components are client-side (`"use client"`)
- CSV and XLSX both produce the same `CSVData` type (structurally identical to the package's `TabularData`) — the rest of the app is format-agnostic
- The `csv-charts-ai` package is the central library: AI functions, model resolution, CSV diff, data summary, chart components all live there
- App-specific concerns (settings storage, PapaParse parsing, chat state, UI components) stay in `src/lib/`
- **Origin**: GitHub Pages serves the app from the root of `csv-ai-analyzer.maxgfr.fr`, an origin of its own. The address before it, `maxgfr.github.io`, is shared with every other project page of the account (one localStorage quota, one IndexedDB namespace, one cookie jar); `public/move.html` copies the data left there, so storage names must not change. Every storage name starts with `csv-ai-analyzer` (`csv-ai-analyzer:settings`, `csv-ai-analyzer-secrets`, `csv-ai-analyzer:theme`). No cookies are written. `saveApiSettings` reports a write the browser refused (llm-connect's `save` resolves to false) and the dialog warns when the settings only last for the page
- **Cryptography**: none in the app itself. The API key is encrypted by llm-connect's `secureStorage`, which uses pqbox (XChaCha20-Poly1305 under a random 256-bit key in IndexedDB); pqbox runs as WebAssembly, so the CSP in `layout.tsx` keeps `'wasm-unsafe-eval'`. Older storage formats are not read (there is nothing to migrate)
- **webslm**: llm-connect imports its optional peer `webslm/ai-sdk` for models that run in the page. The app does not offer them, so `next.config.js` aliases that import to `src/lib/webslm-unavailable.ts` (Turbopack refuses an unresolvable import even when it never runs)
- Delimiter/encoding settings only apply to CSV files; XLSX files are parsed automatically

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
