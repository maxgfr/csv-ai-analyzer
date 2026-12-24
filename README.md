<div align="center">

<img width="110" src="public/icon.svg" alt="CSV AI Analyzer icon">

# CSV AI Analyzer

Ask questions about a CSV or Excel file and chart it.

[![Release](https://img.shields.io/github/v/release/maxgfr/csv-ai-analyzer?style=flat&color=6d28d9&labelColor=2e1065)](https://github.com/maxgfr/csv-ai-analyzer/releases)
[![npm](https://img.shields.io/npm/v/csv-charts-ai.svg?style=flat&color=6d28d9&labelColor=2e1065&label=csv-charts-ai)](https://www.npmjs.com/package/csv-charts-ai)
[![Next.js](https://img.shields.io/badge/Next.js-16-6d28d9?style=flat&labelColor=2e1065&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-6d28d9?style=flat&labelColor=2e1065&logo=docker&logoColor=white)](#run-it-yourself)
[![MIT](https://img.shields.io/badge/license-MIT-6d28d9?style=flat&labelColor=2e1065)](LICENSE)

<a href="https://csv-ai-analyzer.maxgfr.fr/"><img height="58" src=".github/assets/open-app.png" alt="Open the app"></a>

[What it does](#what-it-does) | [AI providers](#ai-providers) | [Privacy](#privacy) | [Run it yourself](#run-it-yourself) | [Library](#the-csv-charts-ai-library) | [Limits](#good-to-know)

<img width="860" src=".github/assets/app.gif" alt="Loading a sample file, finding anomalies and creating charts">

</div>

It opens CSV and Excel (`.xlsx`) files in your browser, finds anomalies, draws charts and answers questions about the data. You bring your own AI provider, a cloud one or a local model. The app itself has no server that stores your data.

## What it does

| Part | What you can do |
|---|---|
| Import | Detects the delimiter (comma, semicolon, tab), encoding and column types. The first 20 rows are shown before you confirm, and Excel files let you choose the sheet |
| Table | Sort, search and page through the data, transform it, or compare two files |
| Quality check | Counts missing values, wrong types and repeated rows, without AI |
| Analysis | Summary, anomalies and answers to your own questions, streamed as formatted text |
| Charts | Bar, line, pie, scatter and area, suggested by the AI or made by hand without an API key |

**Run Complete Analysis** starts the summary, the anomaly search and the chart suggestions together. You can stop it at any time, finished parts stay, and failed parts can be retried one by one.

## AI providers

Open the settings, choose OpenAI, Anthropic, Google, Mistral or another provider and enter your API key. The list of models is loaded live from [models.dev](https://models.dev) and OpenRouter.

For a local model, turn on **Use Custom Endpoint** and enter the address and the model name. Most local servers need no key, but they must allow requests from the app (CORS).

| Server | Base URL | Model, for example |
|---|---|---|
| Ollama | `http://localhost:11434/v1` | `llama3.2`, `mistral`, `codellama` |
| LM Studio | `http://localhost:1234/v1` | Name shown in LM Studio |
| vLLM | `http://localhost:8000/v1` | The model you loaded |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o`, `anthropic/claude-3` |

## Privacy

```mermaid
flowchart LR
    F[CSV or Excel file] --> B[Your browser<br>parsing, table, charts,<br>quality check]
    B -- only for AI features --> P[Provider you chose]
    B -. or .-> L[Your local model]
```

- The app does not store your data, and there is no tracking and no third-party cookie
- AI requests go straight from your browser to the provider you chose. With a local model, your data stays on your own network
- The API key is stored encrypted in your browser

<details>
<summary>How the API key is encrypted</summary>

The app does no cryptography of its own. The key is encrypted by [llm-connect](https://github.com/maxgfr/llm-models/tree/main/packages/llm-connect)'s `secureStorage` with [pqbox](https://github.com/maxgfr/pqbox): XChaCha20-Poly1305 under a random 256-bit key kept in IndexedDB, a fresh nonce on every save, the record bound to its name (`llm-connect/v3/sealed-value`) and prefixed with a format version byte. A key saved by an earlier version is not read: the settings ask for it again.

The encryption key sits next to the ciphertext, so script running in the page could decrypt it. The Content-Security-Policy is what keeps foreign script out. pqbox runs as WebAssembly, hence `'wasm-unsafe-eval'` in that policy.

What stays outside pqbox:

- TLS: requests to the AI providers and to the model catalog use the browser's HTTPS.
- Provider authentication: the API key travels in the provider's own header, as its API defines.
- `crypto.randomUUID()` names manual charts: an identifier, not a secret.

</details>

## Run it yourself

With Docker:

```bash
git clone https://github.com/maxgfr/csv-ai-analyzer.git
cd csv-ai-analyzer
docker compose up -d
```

For development, with [pnpm](https://pnpm.io):

```bash
pnpm install
pnpm dev
```

Both run on [http://localhost:3000](http://localhost:3000).

<details>
<summary>Docker without Compose</summary>

```bash
docker build -t csv-ai-analyzer .
docker run -p 3000:3000 csv-ai-analyzer
```

</details>

<details>
<summary>The models catalog</summary>

The settings build the catalog in the browser when they open: the providers the app can call and their non-deprecated models, with a recommended model per provider ([`llm-models`](https://www.npmjs.com/package/llm-models), loaded on demand by llm-connect's `liveCatalog`). Nothing to commit or schedule.

`public/models.json` is the offline fallback. It is not committed: `pnpm build` writes it first (`prebuild`), and a failure there does not stop the build. To write it by hand:

```bash
pnpm run fetch-models
```

</details>

<details>
<summary>Tests and checks</summary>

```sh
pnpm install --frozen-lockfile
pnpm test:all
pnpm typecheck
pnpm lint
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
pnpm benchmark
```

Development, production build and application tests build the workspace library automatically. Browser tests cover desktop and mobile layouts and use simulated AI responses, without credentials or billable requests. See [the verification report](docs/verification-2026-09-08.md) for measured results and compatibility notes.

</details>

## The csv-charts-ai library

The core of the app is on npm as [`csv-charts-ai`](https://www.npmjs.com/package/csv-charts-ai), for React apps, Node.js scripts, APIs and command line tools.

```bash
pnpm add csv-charts-ai @ai-sdk/openai
```

```ts
import { registerProvider, fromSDK, parseCSV, analyzeData } from "csv-charts-ai";
import { createOpenAI } from "@ai-sdk/openai";

// once, at app startup
registerProvider("openai", fromSDK(createOpenAI));

// detects the delimiter and the column types
const data = parseCSV(csvString);

// summary, anomalies and charts in parallel
const result = await analyzeData({
  model: { apiKey: "sk-...", model: "gpt-4o" },
  data,
});

console.log(result.summary.keyInsights);
console.log(`Found ${result.anomalies.length} anomalies`);
console.log(`Generated ${result.charts.length} chart suggestions`);
```

The React charts have their own entry point, so the core stays free of React. They need `react` and `recharts`:

```tsx
import { ChartDisplay, defaultDarkTheme } from "csv-charts-ai/charts";

// with a toolbar for zoom, sorting, trendline and export
<ChartDisplay data={data} charts={charts} theme={defaultDarkTheme} />

// without the Tailwind classes, to style it yourself
<ChartDisplay data={data} charts={charts} unstyled className="my-charts" />
```

<details>
<summary>More than one provider</summary>

Install only the providers you use (`@ai-sdk/openai`, `@ai-sdk/anthropic` and so on), then pass config objects or `LanguageModel` instances:

```ts
import { registerProvider, fromSDK } from "csv-charts-ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";

registerProvider("openai", fromSDK(createOpenAI));
registerProvider("anthropic", fromSDK(createAnthropic));

// OpenAI (default)
{ apiKey: "sk-...", model: "gpt-4o" }

// Anthropic
{ apiKey: "sk-ant-...", model: "claude-sonnet-4-20250514", provider: "anthropic" }

// Ollama / vLLM / LM Studio (local, uses openai provider)
{ apiKey: "", model: "llama3", baseURL: "http://localhost:11434/v1" }

// Any Vercel AI SDK LanguageModel instance (no registration needed)
const anthropic = createAnthropic({ apiKey: "sk-ant-..." });
suggestCharts({ model: anthropic("claude-sonnet-4-20250514"), data });
```

</details>

<details>
<summary>All functions and components</summary>

| AI function | Description |
|---|---|
| `analyzeData()` | Summary, anomalies and charts in parallel |
| `suggestCharts()` | 2 to 4 chart suggestions from the data |
| `suggestCustomChart()` | One chart from a text prompt |
| `repairChart()` | Fix a chart config that failed to render |
| `summarizeData()` | Data summary with key insights |
| `detectAnomalies()` | Outliers, missing values, type mismatches |
| `askAboutData()` | Questions about the data in natural language |
| `streamAskAboutData()` | Streaming version with an `onChunk` callback |
| `suggestQuestions()` | Questions worth asking about the data |

| Component (`csv-charts-ai/charts`) | Description |
|---|---|
| `ChartDisplay` | Several charts with optional card wrapper and theme |
| `SingleChart` | One chart with toolbar (sort, zoom, trendline, CSV/PNG export) |
| `ChartToolbar` | The toolbar alone |
| `ChartThemeProvider` | React context for the theme |
| `ChartIconProvider` | React context for your own icons (default: built-in SVGs) |
| `defaultDarkTheme` / `defaultLightTheme` | Built-in themes |

| Utility | Description |
|---|---|
| `parseCSV(csv, options?)` | CSV string to `TabularData`, detects the delimiter |
| `parseXLSX(file, options?)` | XLSX file to `TabularData` (browser) |
| `computeDiff(dataA, dataB, options)` | Compare two datasets by index, key or content |
| `generateDataSummary(data)` | Detailed summary in plain text |
| `registerProvider()` / `fromSDK()` | Register AI providers |
| `createModel()` / `createAppModel()` | Create a `LanguageModel` from a config |
| `processChartData()` | Process and aggregate chart data |
| `COLORS` | Default palette with 8 colors |

Chart types: `bar`, `line`, `area`, `scatter`, `pie`. Aggregations: `sum`, `avg`, `count`, `min`, `max`, `none`. Several series with `groupBy`.

</details>

The full documentation with all options is in [`packages/csv-charts-ai`](packages/csv-charts-ai/README.md).

## Good to know

- **Large files:** import, quality checks and comparisons run in Web Workers, table operations from 10,000 rows. Tested with 100,000 rows, very wide files need more browser memory
- **Numbers:** `1,234.50`, `1 234.50` and `12,50` are understood. A comma followed by exactly three digits counts as a thousands separator
- **Dates:** ambiguous local dates are read as day/month/year, Excel dates become ISO strings
- **Search:** it only filters the preview, exports and AI analyses always use the complete data
- **Z.ai:** its public API rejected requests from the browser (2026-09-08), so it needs a relay that you host yourself

<details>
<summary>More about import and analysis</summary>

- The original file stays in memory, so **Reimport with different settings** can read it again. That resets transforms, comparison, charts and AI results.
- Extra cells in a CSV are kept under generated headers, and irregular row widths and renamed headers are reported.
- Types are inferred from up to 1,000 rows, quality checks scan the whole file.
- **Manual column selection** makes charts without an API key and accepts complete finite numbers only. Normalize ambiguous input before the analysis.
- Stopping cancels running requests and retry delays. Changing the data invalidates dependent results, and late answers cannot end up in the new analysis.
- Custom endpoints that are compatible with OpenAI use Chat Completions.
- Catalog providers that use `@ai-sdk/openai-compatible`, including Z.ai/GLM and Zhipu, use their catalog API URL and Chat Completions. Structured analyses send the expected schema as instructions with JSON-object mode and check the returned JSON locally. A missing catalog API URL gives a configuration error.
- Network errors cannot tell whether an API key is valid.

</details>

## Project structure

| Folder | Content |
|---|---|
| `src/app/_components/` | React components of the app |
| `src/lib/` | Services, parsers, storage and Web Worker |
| `packages/csv-charts-ai/` | The npm package |
| `e2e/` | Browser tests |
| `docs/` | Verification report |

Built with [Next.js](https://nextjs.org/), [TailwindCSS](https://tailwindcss.com/), PapaParse, read-excel-file, Recharts, react-markdown, rehype-highlight, Lucide, llm-connect and pqbox. The library is bundled with tsup and published by semantic-release.

<div align="center"><sub>

[MIT License](LICENSE) | [Changelog](CHANGELOG.md) | [Issues](https://github.com/maxgfr/csv-ai-analyzer/issues)

</sub></div>
