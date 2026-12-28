import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  openView,
  setTheme,
  slowWorker,
  storageDump,
  useStaticCatalog,
} from "./storage-dump";
// The catalog comes from public/models.json unless a test serves models.dev
test.beforeEach(({ page }) => useStaticCatalog(page));
const csv = "name,amount,group\nAlice,20,A\nBob,2,B\nAlice,20,A\nEmpty,,B";
async function importCSV(page: Page, content = csv) {
  await page.goto("/");
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "data.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(content),
  });
  await expect(
    page.getByRole("heading", { name: "Import preview — data.csv" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Data", exact: true, selected: true }),
  ).toBeVisible();
}
test("import, quality, search, transforms, reimport and fullscreen", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await importCSV(page);
  await expect(
    page.getByText("4 rows · 1 repeated rows beyond the first occurrence"),
  ).toBeVisible();
  await page.getByLabel("Search visible columns").fill("bob");
  const preview = page
    .getByRole("table")
    .filter({ has: page.getByRole("button", { name: /name string/ }) });
  await expect(preview.getByText("Bob", { exact: true })).toBeVisible();
  await expect(preview.getByText("Alice", { exact: true })).toHaveCount(0);
  await page.getByLabel("Search visible columns").fill("");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("Bob");
  await expect(
    page.getByText("1 rows · 0 repeated rows beyond the first occurrence"),
  ).toBeVisible();
  await expect(preview.getByText("Alice", { exact: true })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("transformed-data.csv");
  // Without the byte order mark Excel shows "é" as "Ã©"
  const exported = readFileSync((await (await download).path())!, "utf8");
  expect(exported).toMatch(/^\ufeff"name"/);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page
    .getByRole("button", { name: "Reimport with different settings" })
    .click();
  await expect(
    page.getByRole("button", { name: "Import data", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Data", exact: true, selected: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("large-file worker completes and finds the last row", async ({ page }) => {
  await importCSV(
    page,
    "name,amount\n" +
      Array.from({ length: 100000 }, (_, i) => `item-${i},${i}`).join("\n"),
  );
  await page.getByLabel("Search visible columns").fill("item-99999");
  await expect(
    page.getByRole("cell", { name: "item-99999", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("1-1 of 1", { exact: true })).toBeVisible();
});
test("Excel sheet selection and Latin-1 decoding", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Choose CSV or Excel file")
    .setInputFiles("e2e/fixtures/sheets.xlsx");
  await page.getByLabel("Excel sheet").selectOption("Second");
  await expect(
    page.getByRole("cell", { name: "second sheet value" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "second sheet value" }),
  ).toBeVisible();
  await page.goto("/");
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "latin.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name\ncafé", "latin1"),
  });
  await page.getByLabel("Import encoding").selectOption("Windows-1252");
  await expect(page.getByRole("cell", { name: "café" })).toBeVisible();
});
test("manual charts, chart exports, PDF, theme and keyboard fullscreen", async ({
  page,
}, testInfo) => {
  await importCSV(page);
  await openView(page, "Charts");
  await page.getByRole("button", { name: "Pick columns" }).click();
  await page.getByLabel("Chart Title *", { exact: true }).fill("Rows by name");
  await page.getByLabel("Aggregation", { exact: true }).selectOption("count");
  await page
    .getByLabel("X Axis (Categories) *", { exact: true })
    .selectOption("name");
  await page.getByRole("button", { name: "Create Chart", exact: true }).click();
  await expect(page.locator(".recharts-surface").first()).toBeVisible();
  for (const [title, extension] of [
    ["Export chart data as CSV", ".csv"],
    ["Export chart as PNG image", ".png"],
  ]) {
    const download = page.waitForEvent("download");
    await page.getByTitle(title!).click();
    expect((await download).suggestedFilename()).toContain(extension!);
  }
  const fullscreen = page
    .getByRole("button", { name: "Enter Fullscreen" })
    .first();
  await fullscreen.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Fullscreen view" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Fullscreen view" }),
  ).toHaveCount(0);
  await setTheme(page, "Switch to Light theme");
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("light.png"),
    fullPage: testInfo.project.name !== "mobile",
  });
  await setTheme(page, "Switch to Dark theme");
  await page.screenshot({
    path: testInfo.outputPath("dark.png"),
    fullPage: testInfo.project.name !== "mobile",
  });
  await page
    .getByRole("heading", { name: "Charts", exact: true })
    .scrollIntoViewIfNeeded();
  if (testInfo.project.name === "mobile")
    await page.screenshot({ path: testInfo.outputPath("charts-mobile.png") });
  // The charts are in the report even when another view is on screen
  await openView(page, "Data");
  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByTitle("Export full report as PDF").click();
  const file = await pdf;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const report = Buffer.concat(chunks).toString("latin1");
  expect(report.slice(0, 4)).toBe("%PDF");
  expect(report).toContain("/Subtype /Image");
});
test("comparison preserves duplicate keys and extra occurrences", async ({
  page,
}, testInfo) => {
  await importCSV(page, "id,value\nx,1\nx,2\nx,3");
  await openView(page, "Compare");
  const input = page.getByLabel("Choose CSV or Excel file");
  await page
    .getByText("Choose a file", { exact: true })
    .scrollIntoViewIfNeeded();
  await input.focus();
  await expect(input).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("compare-upload.png") });
  const chooser = page.waitForEvent("filechooser");
  await input.press("Enter");
  await (
    await chooser
  ).setFiles({
    name: "compare.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("id,value\nx,1\nx,4"),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await page.getByRole("button", { name: "Key column", exact: true }).click();
  await expect(page.getByText(/Repeated keys: 2 in A, 1 in B/)).toBeVisible();
});

test("comparison shows no average for a column without numbers", async ({
  page,
}) => {
  await importCSV(page, "amount\n10");
  await openView(page, "Compare");
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "compare.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("amount\nN/A"),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await page.getByRole("button", { name: /^Column statistics/ }).click();
  // The data and its quality have "amount" rows too; only the statistics have a "Change"
  const statistics = page.getByRole("table").filter({
    has: page.getByRole("columnheader", { name: "Change", exact: true }),
  });
  await expect(
    statistics.getByRole("row", { name: /^amount/ }).getByRole("cell"),
  ).toHaveText([/^amount/, "10.00", "n/a", "n/a"]);
});

test("sample data works and settings persist across reloads", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sales data", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Data", exact: true, selected: true }),
  ).toBeVisible();
  await setTheme(page, "Switch to Light theme");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/light/);
});

test("Escape closes the reimport and API settings", async ({ page }) => {
  await importCSV(page);
  const reimport = page.getByRole("button", {
    name: "Reimport with different settings",
  });
  await reimport.click();
  await expect(
    page.getByRole("dialog", { name: "Reimport data.csv" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Reimport data.csv" }),
  ).toHaveCount(0);
  // The keyboard goes back to where it was
  await expect(reimport).toBeFocused();
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "API Configuration" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "API Configuration" }),
  ).toHaveCount(0);
});

test("the model list loads only in the settings and can be retried", async ({
  page,
}) => {
  let catalogRequests = 0;
  let fail = true;
  await page.route("**/models.json", async (route) => {
    catalogRequests++;
    if (fail) await route.fulfill({ status: 503, body: "unavailable" });
    else await route.continue();
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(catalogRequests).toBe(0);

  await page.getByRole("button", { name: "API settings", exact: true }).click();
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  // A failure must not loop
  await page.waitForTimeout(500);
  expect(catalogRequests).toBe(1);

  fail = false;
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(
    page.getByLabel("Provider", { exact: true }).locator("option", {
      hasText: "Anthropic",
    }),
  ).toHaveCount(1);
});

test("changing provider saves a model of that provider", async ({ page }) => {
  const catalog = JSON.parse(
    readFileSync("public/models.json", "utf8"),
  ) as Record<string, { models: Record<string, unknown> }>;
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByLabel("Provider", { exact: true }).selectOption("openai");
  await page.getByLabel("Provider", { exact: true }).selectOption("anthropic");
  await page.getByLabel("Provider API Key", { exact: true }).fill("sk-test");
  await page
    .getByRole("button", { name: "Save Configuration", exact: true })
    .click();
  const readSaved = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("csv-ai-analyzer:settings") ?? "{}"),
    );
  // PQBox initializes asynchronously before encrypted settings are committed.
  await expect
    .poll(async () => (await readSaved()).providerId)
    .toBe("anthropic");
  const saved = await readSaved();
  expect(Object.keys(catalog.anthropic!.models)).toContain(saved.model);
});

test("an API key is never stored in clear text, and forgotten in a new tab unless remembered", async ({
  page,
  context,
}) => {
  const openSettings = (tab: Page) =>
    tab.getByRole("button", { name: "API settings", exact: true }).click();
  const keyField = (tab: Page) =>
    tab.getByLabel("Provider API Key", { exact: true });
  const saveKey = async (remember: boolean) => {
    await openSettings(page);
    await keyField(page).fill("sk-tab-secret");
    const box = page.getByLabel("Remember on this device");
    if (remember) await box.check();
    else await box.uncheck();
    await page
      .getByRole("button", { name: /GPT|gpt/ })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Save Configuration", exact: true })
      .click();
    // Saved once the toast shows: encrypting first loads pqbox (WebAssembly)
    await expect(page.getByText("Settings Saved").first()).toBeVisible();
  };
  /** The settings of a fresh tab show this key. It is decrypted after the page loads. */
  const expectKeyInNewTab = async (key: string) => {
    const tab = await context.newPage();
    await useStaticCatalog(tab);
    await tab.goto("/");
    await expect(
      tab.getByRole("button", { name: "API settings", exact: true }),
    ).toBeVisible();
    await tab.waitForLoadState("networkidle");
    await openSettings(tab);
    await expect(keyField(tab)).toHaveValue(key);
    await tab.close();
  };
  await page.goto("/");
  await saveKey(false);
  expect(await storageDump(page, context)).not.toContain("sk-tab-secret");
  await expectKeyInNewTab("");
  // Reloading the same tab keeps it
  await page.reload();
  await openSettings(page);
  await expect(keyField(page)).toHaveValue("sk-tab-secret");
  await page.keyboard.press("Escape");

  await saveKey(true);
  const dump = await storageDump(page, context);
  expect(dump).not.toContain("sk-tab-secret");
  // The key sealed by pqbox (XChaCha20-Poly1305) under a 256-bit key
  expect(dump).toContain("sealed v3 PQB");
  expect(dump).toContain("key v3 32 bytes");
  await expectKeyInNewTab("sk-tab-secret");
  expect(await context.cookies()).toEqual([]);

  // Clear forgets everything
  await openSettings(page);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByText("Settings cleared")).toBeVisible();
  await expectKeyInNewTab("");
});

const liveModel = (id: string, name: string) => ({
  id,
  name,
  attachment: false,
  reasoning: false,
  tool_call: true,
  open_weights: false,
  release_date: "2026-01-01",
  last_updated: "2026-01-01",
  modalities: { input: ["text"], output: ["text"] },
  limit: { context: 200000, output: 8192 },
});
const liveProvider = (
  id: string,
  name: string,
  npm: string,
  model: string,
) => ({
  id,
  name,
  npm,
  doc: "",
  env: [],
  models: { [model]: liveModel(model, `${name} Live`) },
});

test("the model catalog is built live from models.dev, with models.json as fallback", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route("**/models.json", (route) => {
    requests.push("models.json");
    return route.continue();
  });
  await page.route("https://openrouter.ai/**", (route) =>
    route.fulfill({ status: 503, body: "down" }),
  );
  await page.route("https://models.dev/**", (route) => {
    requests.push(route.request().url());
    return route.fulfill({
      json: {
        openai: liveProvider("openai", "OpenAI", "@ai-sdk/openai", "gpt-live"),
        anthropic: liveProvider(
          "anthropic",
          "Anthropic",
          "@ai-sdk/anthropic",
          "claude-live",
        ),
        google: liveProvider(
          "google",
          "Google",
          "@ai-sdk/google",
          "gemini-live",
        ),
        mistral: liveProvider(
          "mistral",
          "Mistral",
          "@ai-sdk/mistral",
          "mistral-live",
        ),
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByLabel("Provider", { exact: true }).selectOption("anthropic");
  await expect(
    page.getByRole("button", { name: /Anthropic Live/ }).first(),
  ).toBeVisible();
  expect(requests).toEqual(["https://models.dev/api.json"]);
});

test("a remote plain-http endpoint is refused, a local one is saved", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByText("Use Custom Endpoint", { exact: true }).click();
  await page.getByLabel("API Base URL").fill("http://192.168.1.10/v1");
  await page.getByLabel("Model Name", { exact: true }).fill("llama3.2");
  await page
    .getByRole("button", { name: "Save Configuration", exact: true })
    .click();
  await expect(
    page.getByText("Plain http is only allowed to this computer"),
  ).toBeVisible();
  // The refusal must not sit on the buttons needed to correct the address
  const save = page.getByRole("button", {
    name: "Save Configuration",
    exact: true,
  });
  const refusal = page.locator("[data-sonner-toast][data-mounted=true]");
  await refusal.evaluate((toast) =>
    Promise.all(toast.getAnimations().map((animation) => animation.finished)),
  );
  const message = (await refusal.boundingBox())!;
  const button = (await save.boundingBox())!;
  const apart =
    message.y + message.height <= button.y ||
    message.y >= button.y + button.height ||
    message.x + message.width <= button.x ||
    message.x >= button.x + button.width;
  expect(apart).toBe(true);
  await page.getByRole("button", { name: "Ollama", exact: true }).click();
  await save.click();
  await expect(page.getByText("Settings Saved")).toBeVisible();
});

test("transform fields are named and large enough for a phone", async ({
  page,
}, testInfo) => {
  await importCSV(page);
  for (const name of ["Columns", "Sort", "Filters"]) {
    const section = page.getByRole("button", { name, exact: true });
    await expect(section).toHaveAttribute("aria-expanded", "false");
    await section.click();
    await expect(section).toHaveAttribute("aria-expanded", "true");
  }
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByLabel("Filter 1 column").selectOption("amount");
  await page.getByLabel("Filter 1 condition").selectOption("gt");
  await page.getByLabel("Filter 1 value").fill("10");
  await page.getByLabel("Sort by").selectOption("amount");
  await expect(page.getByLabel("Sort direction")).toBeVisible();
  await expect(page.getByLabel("Rows per page")).toBeVisible();
  if (testInfo.project.name !== "mobile") return;
  const sizes = await page
    .locator("input:visible, select:visible")
    .evaluateAll((fields) =>
      fields.map((field) => parseFloat(getComputedStyle(field).fontSize)),
    );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
});

test("a file read again too late does not replace the one opened since", async ({
  page,
}) => {
  const worker = await slowWorker(page, "import");
  await importCSV(page);
  await worker.hold();
  await page
    .getByRole("button", { name: "Reimport with different settings" })
    .click();
  await worker.pass();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Load a different file" }).click();
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "second.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("city\nParis"),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "second.csv",
  );

  await worker.release();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "second.csv",
  );
});

test("each view keeps its state, and the page never scrolls sideways", async ({
  page,
}) => {
  await importCSV(page);
  const fits = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
  await page.getByLabel("Search visible columns").fill("bob");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByLabel("Filter 1 value").fill("B");
  expect(await fits()).toBe(true);

  await openView(page, "Compare");
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "compare.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv.replace("Bob,2", "Bob,3")),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  const change = page.getByRole("row", { name: /Modified/ });
  await expect(change).toHaveCount(1);
  expect(await fits()).toBe(true);

  await openView(page, "Charts");
  await expect(change).toBeHidden();
  await page.getByRole("button", { name: "Pick columns" }).click();
  await page.getByLabel("Chart Title *", { exact: true }).fill("Unfinished");
  expect(await fits()).toBe(true);

  await openView(page, "Data");
  await expect(page.getByLabel("Search visible columns")).toHaveValue("bob");
  await expect(page.getByLabel("Filter 1 value")).toHaveValue("B");
  await openView(page, "Compare");
  await expect(change).toHaveCount(1);
  await openView(page, "Charts");
  await expect(page.getByLabel("Chart Title *", { exact: true })).toHaveValue(
    "Unfinished",
  );
  await openView(page, "AI");
  expect(await fits()).toBe(true);
});

test("the color theme is kept after a reload, in both modes", async ({
  page,
}) => {
  await page.goto("/");
  const accent = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--accent"),
    );
  await setTheme(page, "Switch to Light theme");
  const before = await accent();
  await setTheme(page, "Forest theme");
  const light = await accent();
  expect(light).not.toBe(before);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "forest");
  expect(await accent()).toBe(light);
  await setTheme(page, "Switch to Dark theme");
  expect(await accent()).not.toBe(light);
});

test("a page older than the last deployment reloads itself", async ({
  page,
}) => {
  let visits = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest()) visits++;
  });
  // A script asked for by the page is gone, as after a deployment
  await page.route("**/_next/static/chunks/*.js*", (route) =>
    visits === 1 ? route.fulfill({ status: 404, body: "" }) : route.continue(),
  );
  await page.goto("/");
  await expect.poll(() => visits).toBe(2);
  await page.getByRole("button", { name: "Sales data", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Data", exact: true, selected: true }),
  ).toBeVisible();
  expect(visits).toBe(2);
});
