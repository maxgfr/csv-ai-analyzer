# CSV AI Analyzer

[![CI](https://github.com/maxgfr/csv-ai-analyzer/actions/workflows/ci.yml/badge.svg)](https://github.com/maxgfr/csv-ai-analyzer/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/csv-charts-ai.svg?label=csv-charts-ai)](https://www.npmjs.com/package/csv-charts-ai)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Open a CSV or Excel file in your browser, clean it up, chart it, and ask questions about it to the AI model you choose. No account and no upload server: the file is read on your computer.

**[Open the app](https://csv-ai-analyzer.maxgfr.fr/)** (sample datasets included) · [Watch the video](https://csv-ai-analyzer.maxgfr.fr/demo.mp4) (47 seconds)

[![Demo: a year of coffee sales is imported, summed up, checked for mistakes, charted, then questioned in the chat](.github/assets/demo.webp)](https://csv-ai-analyzer.maxgfr.fr/)

## What you can do

**Without any API key**

- Open `.csv` and `.xlsx` files. A preview of the first 20 rows lets you correct the delimiter, encoding, header row or Excel sheet before you confirm.
- Sort, filter and search the table, and save the result as CSV.
- See the shape of every column under its name: a small histogram, the most frequent values, the empty cells.
- See missing values, repeated rows, and cells that do not fit the type of their column.
- Compare two files row by row, by content, or by a key column.
- Build bar, line, area, pie and scatter charts, and save them as SVG, PNG or CSV.
- Pick one of five color themes, each in light and dark.

**With an AI provider**

- Get a summary with the main findings, a list of anomalies, and suggested charts.
- Describe a chart in plain words and have it drawn.
- Chat about the data, with answers written as they arrive.
- Read the answers in one of 16 languages, and save the report as PDF or Markdown.

Any analysis can be stopped: the parts already finished stay, and a part that failed can be run again on its own.

## Save and share an analysis

Closing the tab forgets everything. To keep an analysis or send it to someone, open **Share**:

- **Copy a link** puts the rows, the charts, the answers and the chat in the address itself. It suits small files: past 30,000 characters the app offers a file instead.
- **Save as a file** writes the same content to a `.csvai` file, of any size. Drop it on the home page to open it again.
- **Export as PDF** makes a report to read or print.

Nothing is uploaded. The link and the file hold the rows themselves, so whoever has one can read them. Rows hidden by your filters are left out, and so is your API key.

## What leaves your browser

Nothing, until you use an AI feature or send someone a [link or a file](#save-and-share-an-analysis). With an AI feature, your browser talks directly to the provider you selected, and this is what it sends:

| Feature | Data sent |
| --- | --- |
| Summary, charts, suggested questions | Column names and types, statistics and totals per column, a few example values, the first 5 rows |
| Anomalies | The same, plus the first 50 rows |
| Chat | The same, plus your question, the recent messages, and the first rows of the file up to 20,000 characters |

A small file therefore fits entirely in a chat question. The chat shows how many rows it will send, and you can choose to send none. Suggested questions are requested when you open the chat. Long cells are cut at 200 characters.

To keep everything on your machine, use a [local model](#use-a-local-model).

Your API key is encrypted before it is stored, and it is forgotten when you close the tab unless you tick **Remember on this device**. The key that decrypts it is kept in the same browser, so do not use that option on a shared computer. The [privacy page](https://csv-ai-analyzer.maxgfr.fr/legal/) has the details.

## Choose a model

Open the settings, pick a provider (OpenAI, Anthropic, Google, Mistral and others) and a model, then paste your API key. The list of models is refreshed from [models.dev](https://models.dev) and OpenRouter each time the settings open.

### Use a local model

Turn on **Use Custom Endpoint** and enter the address of any server that speaks the OpenAI Chat Completions format. The server must accept calls from the app's web address:

| Server | Base URL | How to accept the app |
| --- | --- | --- |
| Ollama | `http://localhost:11434/v1` | Start it with `OLLAMA_ORIGINS=https://csv-ai-analyzer.maxgfr.fr` |
| LM Studio | `http://localhost:1234/v1` | Settings > Enable CORS |
| vLLM | `http://localhost:8000/v1` | Start it with `--allowed-origins '["https://csv-ai-analyzer.maxgfr.fr"]'` |

If you run the app yourself, put its own address instead. Most local servers need no API key. An address that is not on your own computer must use HTTPS.

## Run it yourself

With Docker:

```bash
docker run --rm -p 3000:3000 ghcr.io/maxgfr/csv-ai-analyzer
```

Or from the sources, with Node.js 26 and pnpm:

```bash
git clone https://github.com/maxgfr/csv-ai-analyzer.git
cd csv-ai-analyzer
pnpm install
pnpm dev
```

Both open on [http://localhost:3000](http://localhost:3000). `docker compose up -d` builds and starts the image from the sources. There is nothing to configure on the server: each visitor enters their own API key in the settings.

For a static host, `pnpm build:export` writes the whole site to `out/`.

## Use the library in your own project

The analysis and the charts are published on npm as [`csv-charts-ai`](packages/csv-charts-ai/README.md). The main entry works in Node.js and in the browser; the React charts are in `csv-charts-ai/charts`.

```bash
npm install csv-charts-ai @ai-sdk/openai
```

```ts
import { analyzeData, fromSDK, parseCSV, registerProvider } from "csv-charts-ai";
import { createOpenAI } from "@ai-sdk/openai";

registerProvider("openai", fromSDK(createOpenAI));

const { summary, anomalies, charts } = await analyzeData({
  model: { apiKey: process.env.OPENAI_API_KEY!, model: "your-model" },
  data: parseCSV("city,sales\nParis,120\nLyon,80"),
});
```

Its [README](packages/csv-charts-ai/README.md) covers the other providers, every function and the chart components.

## Good to know

- `1,234` is read as one thousand two hundred thirty-four, and `12,50` as twelve and a half.
- When the order of a date such as `03/04/2026` cannot be deduced from its column, it is read as day/month/year.
- Column types are guessed from up to 1,000 rows spread over the file; the quality check then reads every row.
- Large files are processed in background workers. The app is tested with 100,000 rows; beyond that, the limit is the memory of your browser.
- Z.ai refuses calls made from a web page, so it needs a relay server of your own.

## Development

The repository is a pnpm workspace: the Next.js app is in `src/`, the library in `packages/csv-charts-ai/`.

```bash
pnpm test:all      # unit tests of the library and the app
pnpm typecheck
pnpm lint
pnpm test:e2e      # browser tests; run "pnpm exec playwright install" once first
pnpm benchmark     # timings on large files
```

The browser tests simulate the AI answers, so they need no key and cost nothing. [AGENTS.md](AGENTS.md) describes the architecture, and [docs/](docs) keeps the verification reports.

Bug reports and pull requests are welcome in the [issues](https://github.com/maxgfr/csv-ai-analyzer/issues).

## License

[MIT](LICENSE)
