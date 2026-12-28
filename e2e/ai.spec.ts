import { test, expect, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  openView,
  setTheme,
  slowWorker,
  storageDump,
  useStaticCatalog,
} from "./storage-dump";
// The catalog comes from public/models.json
test.beforeEach(({ page }) => useStaticCatalog(page));
async function configure(page: Page, csv = "name,amount\nAlice,20\nBob,2") {
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByText("Use Custom Endpoint", { exact: true }).click();
  await page
    .getByLabel("API Base URL")
    .fill("http://127.0.0.1:3100/mock-ai/v1");
  await page.getByLabel("Model Name", { exact: true }).fill("test-model");
  await page
    .getByRole("button", { name: "Save Configuration", exact: true })
    .click();
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "ai.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Run Complete Analysis" }),
  ).toBeEnabled();
}
async function objectResponse(route: Route, value: unknown) {
  await route.fulfill({
    json: {
      id: "mock",
      object: "chat.completion",
      created: 1,
      model: "test-model",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: JSON.stringify(value) },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    },
  });
}

test("GLM catalog selection generates a summary through the compatible provider", async ({
  page,
}) => {
  const catalog = JSON.parse(readFileSync("public/models.json", "utf8"));
  const zai = catalog.zai;
  await page.route("**/models.json", (route) =>
    route.fulfill({
      json: {
        zai: { ...zai, models: { "glm-4.7": zai.models["glm-4.7"] } },
      },
    }),
  );
  let requests = 0;
  await page.route(`${zai.api}/**`, async (route) => {
    requests++;
    expect(route.request().url()).toBe(`${zai.api}/chat/completions`);
    expect(route.request().headers().authorization).toBe(
      "Bearer test-placeholder",
    );
    expect(route.request().postDataJSON()).toMatchObject({
      model: "glm-4.7",
      response_format: { type: "json_object" },
    });
    await objectResponse(route, {
      summary: "GLM summary verified",
      keyInsights: ["Two rows"],
      dataQuality: "Complete",
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByLabel("Provider", { exact: true }).selectOption("zai");
  await expect(
    page.getByText("Z.ai browser access:", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Provider API Key", { exact: true })
    .fill("test-placeholder");
  await page.getByRole("button", { name: /GLM-4\.7/ }).click();
  await page
    .getByRole("button", { name: "Save Configuration", exact: true })
    .click();
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "glm.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,amount\nA,1\nB,2"),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await openView(page, "AI");
  await page
    .getByRole("button", { name: "Generate Summary", exact: true })
    .click();
  await expect(
    page.getByText("GLM summary verified", { exact: true }),
  ).toBeVisible();
  expect(requests).toBe(1);
});
test("custom endpoint uses chat completions, handles partial failure and retries summary", async ({
  page,
}) => {
  let fail = true;
  await page.route("**/mock-ai/v1/**", async (route) => {
    expect(route.request().url()).toContain("/chat/completions");
    const body = route.request().postDataJSON();
    const schema = JSON.stringify(body.response_format);
    if (schema.includes("keyInsights")) {
      if (fail)
        await route.fulfill({
          status: 401,
          json: {
            error: {
              message: "Test authentication failure",
              type: "authentication_error",
            },
          },
        });
      else
        await objectResponse(route, {
          summary: "Verified summary",
          keyInsights: ["One insight"],
          dataQuality: "Two complete rows",
        });
    } else if (schema.includes("anomalies"))
      await objectResponse(route, { anomalies: [] });
    else await objectResponse(route, { charts: [] });
  });
  await configure(page);
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  await expect(
    page.getByText("Error generating summary", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Run Complete Analysis" }),
  ).toBeEnabled();
  fail = false;
  await openView(page, "AI");
  await page
    .getByRole("button", { name: "Generate Summary", exact: true })
    .click();
  await expect(
    page.getByText("Verified summary", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Error generating summary", { exact: true }),
  ).toHaveCount(0);
});
test("cancel and reimport reject late analysis results", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route("**/mock-ai/v1/**", async (route) => {
    started = true;
    await pending;
    await objectResponse(route, {
      summary: "STALE RESULT",
      keyInsights: [],
      dataQuality: "Old data",
    }).catch(() => {});
  });
  await configure(page);
  await openView(page, "AI");
  await page
    .getByRole("button", { name: "Generate Summary", exact: true })
    .click();
  await expect.poll(() => started).toBe(true);
  await page
    .getByRole("button", { name: "Stop analysis", exact: true })
    .click();
  await openView(page, "Data");
  await page
    .getByRole("button", { name: "Reimport with different settings" })
    .click();
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  release();
  await openView(page, "AI");
  await expect(
    page.getByRole("button", { name: "Generate Summary", exact: true }),
  ).toBeEnabled();
  await expect(page.getByText("STALE RESULT", { exact: true })).toHaveCount(0);
});

test("network failures explain browser access instead of showing Failed to fetch", async ({
  page,
}) => {
  await page.route("**/mock-ai/v1/**", (route) => route.abort("failed"));
  await configure(page);
  await openView(page, "AI");
  await page
    .getByRole("button", { name: "Generate Summary", exact: true })
    .click();
  const analysis = page.getByRole("main");
  await expect(
    analysis.getByText(/Network error: the AI provider could not be reached/),
  ).toBeVisible({ timeout: 30000 });
  await expect(
    analysis.getByText(/use a server relay you control/),
  ).toBeVisible();
  await expect(
    analysis.getByText("Failed to fetch", { exact: true }),
  ).toHaveCount(0);
});
test("streamed chat completes and is cleared on data change", async ({
  page,
}) => {
  await page.route("**/mock-ai/v1/**", async (route) => {
    const body = route.request().postDataJSON();
    if (!body.stream) {
      await objectResponse(route, { questions: [] });
      return;
    }
    const chunks = [
      { role: "assistant", content: "Hello " },
      { content: "from the dataset." },
    ].map((delta) => ({
      id: "chat",
      object: "chat.completion.chunk",
      created: 1,
      model: "test-model",
      choices: [{ index: 0, delta, finish_reason: null }],
    }));
    const done = {
      id: "chat",
      object: "chat.completion.chunk",
      created: 1,
      model: "test-model",
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    };
    await route.fulfill({
      contentType: "text/event-stream",
      body:
        [...chunks, done]
          .map((chunk) => "data: " + JSON.stringify(chunk) + "\n\n")
          .join("") + "data: [DONE]\n\n",
    });
  });
  await configure(page);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Describe these rows");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("Hello from the dataset.", { exact: true }),
  ).toBeVisible();
  await openView(page, "Data");
  const reimport = page.getByRole("button", {
    name: "Reimport with different settings",
  });
  await reimport.click();
  // The chat would be lost: refused at first, then accepted
  const importData = page.getByRole("button", {
    name: "Import data",
    exact: true,
  });
  page.once("dialog", (dialog) => dialog.dismiss());
  await importData.click();
  await page.keyboard.press("Escape");
  await openView(page, "AI");
  await expect(
    page.getByText("Hello from the dataset.", { exact: true }),
  ).toBeVisible();
  await openView(page, "Data");
  await reimport.click();
  page.once("dialog", (dialog) => dialog.accept());
  await importData.click();
  await expect(
    page.getByText("Hello from the dataset.", { exact: true }),
  ).toHaveCount(0);
});

test("anomalies remain readable in light and dark themes", async ({
  page,
}, testInfo) => {
  await page.route("**/mock-ai/v1/**", async (route) =>
    objectResponse(route, {
      anomalies: [
        {
          row: 1,
          column: "PageViews",
          value: "1016",
          severity: "medium",
          issue:
            "Valeur basse à vérifier dans le contexte du jeu de données. Comparez cette observation avec les autres périodes avant de la modifier.",
        },
        {
          row: 2,
          column: "BounceRate",
          value: "35.3",
          severity: "low",
          issue:
            "Cette valeur est inférieure à la moyenne. Une variation habituelle peut expliquer cet écart.",
        },
        {
          row: 2,
          column: "VeryLongColumnNameWithoutSpacesToCheckSmallScreenWrapping",
          value: "MissingValueWithALongUnbrokenIdentifierToCheckWrapping",
          severity: "high",
          issue:
            "Vérifiez la valeur source et le format de cette colonne avant de poursuivre l’analyse.",
        },
      ],
    }),
  );
  await configure(page);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Anomalies", exact: true }).click();
  await page
    .getByRole("button", { name: "Detect Anomalies", exact: true })
    .click();
  const list = page.getByRole("list", { name: "Detected anomalies" });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  for (const theme of ["Light", "Dark"]) {
    await setTheme(page, `Switch to ${theme} theme`);
    const contrasts = await list.evaluate((element) => {
      // Painted, to read any notation (oklch, color-mix…) as red, green and blue
      const context = document.createElement("canvas").getContext("2d")!;
      const luminance = (color: string) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const rgb = Array.from(context.getImageData(0, 0, 1, 1).data)
          .slice(0, 3)
          .map((v) => {
            v /= 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
        return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
      };
      return Array.from(
        element.querySelectorAll(".anomaly-card, .anomaly-severity"),
      ).map((card) => {
        const style = getComputedStyle(card);
        const a = luminance(style.color),
          b = luminance(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
    });
    expect(contrasts).toHaveLength(6);
    for (const contrast of contrasts)
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    expect(
      await list.evaluate(
        (element) => element.scrollWidth <= element.clientWidth + 1,
      ),
    ).toBe(true);
    await list.screenshot({
      path: testInfo.outputPath(`anomalies-${theme.toLowerCase()}.png`),
    });
  }
});

/** Answer every mocked AI request from its JSON schema (or stream `chat`). */
async function mockAI(
  page: Page,
  answers: {
    charts?: unknown[];
    chart?: unknown;
    repair?: unknown;
    chat?: string;
    /** Why the chat answer ends (default "stop"). */
    chatFinish?: string;
  } = {},
) {
  const calls: string[] = [];
  await page.route("**/mock-ai/v1/**", async (route) => {
    const body = route.request().postDataJSON();
    if (body.stream) {
      calls.push("chat");
      const chunk = {
        id: "chat",
        object: "chat.completion.chunk",
        created: 1,
        model: "test-model",
        choices: [
          {
            index: 0,
            delta: { role: "assistant", content: answers.chat ?? "OK" },
            finish_reason: null,
          },
        ],
      };
      const done = {
        ...chunk,
        choices: [
          {
            index: 0,
            delta: {},
            finish_reason: answers.chatFinish ?? "stop",
          },
        ],
      };
      await route.fulfill({
        contentType: "text/event-stream",
        body:
          [chunk, done].map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") +
          "data: [DONE]\n\n",
      });
      return;
    }
    const schema = JSON.stringify(body.response_format);
    const prompt = JSON.stringify(body.messages);
    if (schema.includes("keyInsights")) {
      calls.push("summary");
      await objectResponse(route, {
        summary: "Verified summary",
        keyInsights: ["One insight"],
        dataQuality: "Good",
      });
    } else if (schema.includes("anomalies")) {
      calls.push("anomalies");
      await objectResponse(route, { anomalies: [] });
    } else if (schema.includes("questions")) {
      calls.push("questions");
      await objectResponse(route, { questions: [] });
    } else if (schema.includes('"charts"')) {
      calls.push("charts");
      await objectResponse(route, { charts: answers.charts ?? [] });
    } else if (prompt.includes("failed to render")) {
      calls.push("repair");
      await objectResponse(route, { chart: answers.repair });
    } else {
      calls.push("chart");
      await objectResponse(route, { chart: answers.chart });
    }
  });
  return calls;
}

test("sorting the data keeps AI results; filtering clears them", async ({
  page,
}) => {
  await mockAI(page);
  await configure(page);
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  await expect(
    page.getByText("Verified summary", { exact: true }),
  ).toBeVisible();

  await openView(page, "Data");
  await page.getByRole("button", { name: "Sort", exact: true }).click();
  await page
    .getByRole("combobox")
    .filter({ hasText: "No sort" })
    .selectOption("amount");
  await expect(
    page.getByRole("button", { name: "Reset", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await openView(page, "AI");
  await expect(
    page.getByText("Verified summary", { exact: true }),
  ).toBeVisible();

  await openView(page, "Data");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("Bob");
  await expect(page.getByText("Verified summary", { exact: true })).toHaveCount(
    0,
  );
});

test("the chat says which rows it sends, and can leave them out", async ({
  page,
}) => {
  const prompts: string[] = [];
  await mockAI(page, { chat: "Noted." });
  page.on("request", (request) => {
    if (!request.url().includes("/mock-ai/v1/")) return;
    const body = request.postDataJSON();
    if (body.stream) prompts.push(JSON.stringify(body.messages));
  });
  const people = Array.from({ length: 60 }, (_, i) => `person-${i + 1},${i}`);
  await configure(page, `name,amount\n${people.join("\n")}`);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  const ask = async (question: string) => {
    const sent = prompts.length;
    await page
      .getByPlaceholder("Ask a question about your data...")
      .fill(question);
    await page.getByRole("button", { name: "Send question" }).click();
    await expect(page.getByText("Noted.", { exact: true })).toHaveCount(
      sent + 1,
    );
    return prompts[sent]!;
  };

  const disclosure = page.getByText(/^Sent to your custom endpoint/);
  await expect(disclosure).toContainText("all its rows (60)");
  expect(await ask("Who is last?")).toContain("person-55,54");

  await page.getByLabel(/^Send rows with my questions/).uncheck();
  await expect(disclosure).not.toContainText("all its rows");
  await expect(disclosure).toContainText("its first 5 rows");
  expect(await ask("What is the average?")).not.toContain("person-55");
});

test("the privacy page says that rows of the file are sent", async ({
  page,
}) => {
  await page.goto("/legal");
  await expect(page.getByText(/only a summary is sent/)).toHaveCount(0);
  await expect(page.getByText(/^Chat: the same summary/)).toContainText(
    "the first rows of the file",
  );
});

test("dollar amounts in answers are shown as text", async ({ page }) => {
  await mockAI(page, { chat: "Prices go from $1,200 to $5,000." });
  await configure(page);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("What are the prices?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("Prices go from $1,200 to $5,000.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".katex")).toHaveCount(0);
});

test("an answer cut by the length limit is not called complete", async ({
  page,
}) => {
  await mockAI(page, { chat: "The three largest are", chatFinish: "length" });
  await configure(page);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Which are the largest?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("The three largest are", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^Incomplete — the model stopped/)).toBeVisible();
  await expect(page.getByText("Answer Incomplete")).toBeVisible();
  await expect(page.getByText("Query Complete")).toHaveCount(0);
});

test("a regenerated chart stays fixed after reselecting it", async ({
  page,
}) => {
  const broken = {
    type: "bar",
    title: "Broken chart",
    description: "",
    xColumn: "name",
    yColumn: "name",
    aggregation: "sum",
    reasoning: "",
  };
  await mockAI(page, {
    charts: [broken],
    repair: { ...broken, title: "Fixed chart", yColumn: "amount" },
  });
  await configure(page);
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  await openView(page, "Charts");
  await expect(page.getByText("Unable to generate this chart")).toBeVisible();
  await page.getByRole("button", { name: "Regenerate with AI" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Fixed chart", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Unable to generate this chart")).toHaveCount(0);

  // Deselect then reselect the suggestion: the fixed version must come back
  const suggestion = page.getByRole("button", { name: /Fixed chart/ }).first();
  await suggestion.click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Fixed chart", exact: true }),
  ).toHaveCount(0);
  await suggestion.click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Fixed chart", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Unable to generate this chart")).toHaveCount(0);
});

test("AI tabs stay on screen on small viewports", async ({ page }) => {
  await mockAI(page);
  await configure(page);
  await openView(page, "AI");
  const width = page.viewportSize()!.width;
  for (const name of ["Summary", "Anomalies", "Chat"]) {
    const tab = page.getByRole("tab", { name, exact: true });
    await tab.scrollIntoViewIfNeeded();
    const box = (await tab.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
});

test("a chart in the chat opens fullscreen over the whole screen", async ({
  page,
}) => {
  await mockAI(page, {
    chat: "Here is the breakdown.",
    chart: {
      type: "bar",
      title: "Amount by name",
      description: "",
      xColumn: "name",
      yColumn: "amount",
      aggregation: "sum",
      reasoning: "",
    },
  });
  await configure(page);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Show a chart of amount by name");
  await page.getByRole("button", { name: "Send question" }).click();
  const chart = page.locator("[data-chart-id]").filter({
    hasText: "Amount by name",
  });
  await expect(chart).toBeVisible();
  const card = chart.locator(
    "xpath=ancestor::div[contains(@class,'group')][1]",
  );
  await card.hover();
  await card.getByRole("button", { name: "Enter Fullscreen" }).click();
  const dialog = page.getByRole("dialog", { name: "Fullscreen view" });
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(Math.round(box.x)).toBe(0);
  expect(Math.round(box.y)).toBe(0);
  expect(Math.round(box.width)).toBe(viewport.width);
  expect(Math.round(box.height)).toBe(viewport.height);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(chart).toBeVisible();
});

/** Sort the table by amount through Data Transform (a sort keeps AI results). */
async function sortByAmount(page: Page) {
  await openView(page, "Data");
  // The section of Data Transform: a chart has a "Sort" button too
  await page
    .getByRole("button", { name: "Sort", exact: true })
    .and(page.locator("[aria-expanded]"))
    .click();
  await page
    .getByRole("combobox")
    .filter({ hasText: "No sort" })
    .selectOption("amount");
}

test("requests cancelled by a sort release their spinners and keep the question", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/mock-ai/v1/**", async (route) => {
    const body = route.request().postDataJSON();
    const schema = JSON.stringify(body.response_format ?? "");
    if (schema.includes("questions"))
      return objectResponse(route, { questions: [] });
    // Chart suggestions and chat answers never arrive before the sort
    await held;
    await route.abort().catch(() => undefined);
  });
  await configure(page);

  await openView(page, "Charts");
  await page.getByRole("button", { name: "Generate Charts" }).first().click();
  await expect(
    page.getByRole("button", { name: "Generating..." }).first(),
  ).toBeVisible();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Which name has the most?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByText("Analyzing...", { exact: true })).toBeVisible();

  await sortByAmount(page);

  await openView(page, "Charts");
  await expect(
    page.getByRole("button", { name: "Generate Charts" }).first(),
  ).toBeEnabled();
  await openView(page, "AI");
  await expect(
    page.getByText("Which name has the most?", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/^Cancelled — this answer was stopped/),
  ).toBeVisible();
  await expect(page.getByText("Analyzing...", { exact: true })).toHaveCount(0);
  release();
});

test("a remembered key is stored encrypted and still sent after a reload", async ({
  page,
  context,
}) => {
  const auth: (string | undefined)[] = [];
  await page.route("**/mock-ai/v1/**", async (route) => {
    const schema = JSON.stringify(
      route.request().postDataJSON().response_format,
    );
    if (!schema.includes("keyInsights")) return route.fulfill({ status: 500 });
    auth.push(route.request().headers().authorization);
    await objectResponse(route, {
      summary: "Answered with the decrypted key",
      keyInsights: ["One insight"],
      dataQuality: "Complete",
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "API settings", exact: true }).click();
  await page.getByText("Use Custom Endpoint", { exact: true }).click();
  await page
    .getByLabel("API Base URL")
    .fill("http://127.0.0.1:3100/mock-ai/v1");
  await page.getByLabel("Model Name", { exact: true }).fill("test-model");
  await page.getByLabel("API Key (optional)").fill("sk-e2e-secret");
  await page.getByLabel("Remember on this device").check();
  await page
    .getByRole("button", { name: "Save Configuration", exact: true })
    .click();
  // Saved once the toast shows: encrypting first loads pqbox (WebAssembly)
  await expect(page.getByText("Settings Saved").first()).toBeVisible();
  expect(await storageDump(page, context)).not.toContain("sk-e2e-secret");

  await page.reload();
  await page.getByLabel("Choose CSV or Excel file").setInputFiles({
    name: "ai.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,amount\nAlice,20\nBob,2"),
  });
  await page.getByRole("button", { name: "Import data", exact: true }).click();
  await openView(page, "AI");
  await page
    .getByRole("button", { name: "Generate Summary", exact: true })
    .click();
  await expect(
    page.getByText("Answered with the decrypted key", { exact: true }),
  ).toBeVisible();
  expect(auth).toContain("Bearer sk-e2e-secret");
});

const amountByName = {
  type: "bar",
  title: "Amount by name",
  description: "",
  xColumn: "name",
  yColumn: "amount",
  aggregation: "sum",
  reasoning: "",
};

test("clearing the settings in one tab stops the other tabs", async ({
  page,
  context,
}) => {
  await mockAI(page);
  await configure(page);
  const other = await context.newPage();
  await useStaticCatalog(other);
  await other.goto("/");
  await other
    .getByRole("button", { name: "API settings", exact: true })
    .click();
  await other.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(other.getByText("Settings cleared")).toBeVisible();

  await expect(
    page.getByRole("button", { name: "Run Complete Analysis" }),
  ).toBeDisabled();
  await expect(
    page.getByText(/They were cleared in another tab/),
  ).toBeVisible();
});

test("undoing a filter brings the AI results, charts and chat back", async ({
  page,
}) => {
  const calls = await mockAI(page, {
    chat: "Two people are listed.",
    charts: [amountByName],
  });
  await configure(page);
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  const summary = page.getByText("Verified summary", { exact: true });
  const chart = page.getByRole("heading", {
    level: 3,
    name: "Amount by name",
    exact: true,
  });
  await expect(summary).toBeVisible();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Who is listed?");
  await page.getByRole("button", { name: "Send question" }).click();
  const answer = page.getByText("Two people are listed.", { exact: true });
  await expect(answer).toBeVisible();

  await openView(page, "Data");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("Bob");
  await openView(page, "Charts");
  await expect(chart).toHaveCount(0);
  await expect(page.getByText("AI results set aside")).toBeVisible();
  const paid = calls.filter((call) => call !== "questions").length;

  await openView(page, "Data");
  await page.getByRole("button", { name: "Remove filter 1" }).click();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await expect(answer).toBeVisible();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Summary", exact: true }).click();
  await expect(summary).toBeVisible();
  expect(calls.filter((call) => call !== "questions")).toHaveLength(paid);
});

test("undoing a filter brings back the chart suggestions and the selection", async ({
  page,
}) => {
  await mockAI(page, {
    charts: [amountByName, { ...amountByName, title: "Rows by name" }],
  });
  await configure(page);
  await openView(page, "Charts");
  await page.getByRole("button", { name: "Generate Charts" }).first().click();
  const suggestion = (name: string) =>
    page.getByRole("heading", { level: 4, name, exact: true });
  const chart = (name: string) =>
    page.getByRole("heading", { level: 3, name, exact: true });
  await expect(chart("Amount by name")).toBeVisible();
  await expect(chart("Rows by name")).toBeVisible();

  const filterAndUndo = async () => {
    await openView(page, "Data");
    await page.getByRole("button", { name: "Add filter" }).click();
    await page.getByPlaceholder("Value...").fill("Bob");
    await openView(page, "Charts");
    await expect(suggestion("Amount by name")).toHaveCount(0);
    await openView(page, "Data");
    await page.getByRole("button", { name: "Remove filter 1" }).click();
    await openView(page, "Charts");
    await expect(suggestion("Amount by name")).toBeVisible();
    await expect(suggestion("Rows by name")).toBeVisible();
  };

  // One chart left out: a sort and an undone filter keep it out
  await suggestion("Rows by name").click();
  await expect(chart("Rows by name")).toHaveCount(0);
  await openView(page, "Data");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await filterAndUndo();
  await expect(chart("Amount by name")).toBeVisible();
  await expect(chart("Rows by name")).toHaveCount(0);
  await sortByAmount(page);
  await expect(
    page.getByRole("button", { name: "Reset", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await openView(page, "Charts");
  await expect(chart("Rows by name")).toHaveCount(0);

  // None selected: the suggestions still come back
  await suggestion("Amount by name").click();
  await expect(chart("Amount by name")).toHaveCount(0);
  await filterAndUndo();
  await expect(chart("Amount by name")).toHaveCount(0);
});

test("cancelling a second analysis keeps the results of the first", async ({
  page,
}) => {
  await mockAI(page, { charts: [amountByName] });
  await configure(page);
  const run = page.getByRole("button", { name: "Run Complete Analysis" });
  await run.click();
  const summary = page.getByText("Verified summary", { exact: true });
  const chart = page.getByRole("heading", {
    level: 3,
    name: "Amount by name",
    exact: true,
  });
  await expect(summary).toBeVisible();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  await expect(run).toBeEnabled();

  // The second run never gets an answer
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let started = false;
  await page.route("**/mock-ai/v1/**", async (route) => {
    started = true;
    await held;
    await route.abort().catch(() => undefined);
  });
  await run.click();
  await expect.poll(() => started).toBe(true);
  await expect(summary).toBeVisible();
  await page.getByRole("button", { name: "Cancel analysis" }).click();
  await expect(run).toBeEnabled();
  await expect(summary).toBeVisible();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  release();
});

test("a first answer still streaming is protected like a finished one", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/mock-ai/v1/**", async (route) => {
    if (!route.request().postDataJSON().stream)
      return objectResponse(route, { questions: [] });
    await held;
    await route.abort().catch(() => undefined);
  });
  await configure(page);
  /** Whether closing or reloading the tab now would ask first. */
  const asksBeforeLeaving = () =>
    page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await asksBeforeLeaving()).toBe(false);

  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Who has the most?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByText("Analyzing...", { exact: true })).toBeVisible();
  expect(await asksBeforeLeaving()).toBe(true);

  // A filter stops the answer; undoing it brings the question back
  await openView(page, "Data");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("Bob");
  const question = page.getByText("Who has the most?", { exact: true });
  await expect(question).toHaveCount(0);
  await page.getByRole("button", { name: "Remove filter 1" }).click();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await expect(question).toBeVisible();
  release();
});

test("a reload asks before the AI results are lost", async ({ page }) => {
  await mockAI(page);
  await configure(page);
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  await expect(
    page.getByText("Verified summary", { exact: true }),
  ).toBeVisible();
  await page.reload();
  expect(dialogs).toEqual(["beforeunload"]);
  // Nothing to lose any more: no question
  await page.reload();
  expect(dialogs).toHaveLength(1);
});

/** Enough rows for the transforms to run in a worker. */
const largeCSV = `name,secret\n${Array.from({ length: 10_000 }, (_, i) => `person-${i},hidden-${i}`).join("\n")}`;

test("a column being hidden is not sent with the suggested questions", async ({
  page,
}) => {
  const worker = await slowWorker(page, "transform");
  const sent: string[] = [];
  await mockAI(page);
  page.on("request", (request) => {
    if (request.url().includes("/mock-ai/v1/"))
      sent.push(request.postData() ?? "");
  });
  await configure(page, largeCSV);
  await worker.hold();
  await openView(page, "Data");
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByRole("button", { name: "secret", exact: true }).click();
  await expect(page.getByText("Applying transforms…")).toBeVisible();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(0);

  await worker.release();
  await expect(page.getByText("Applying transforms…")).toHaveCount(0);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toContain("person-1");
  expect(sent[0]).not.toContain("hidden-1");
});

test("an answer stopped by a filter on a large file comes back with an undo", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/mock-ai/v1/**", async (route) => {
    if (!route.request().postDataJSON().stream)
      return objectResponse(route, { questions: [] });
    await held;
    await route.abort().catch(() => undefined);
  });
  await configure(page, largeCSV);
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await page
    .getByPlaceholder("Ask a question about your data...")
    .fill("Who has the most?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByText("Analyzing...", { exact: true })).toBeVisible();

  await openView(page, "Data");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("person-12");
  const question = page.getByText("Who has the most?", { exact: true });
  await expect(page.getByText("AI results set aside")).toBeVisible();
  await expect(question).toHaveCount(0);
  await page.getByRole("button", { name: "Remove filter 1" }).click();
  await openView(page, "AI");
  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await expect(question).toBeVisible();
  release();
});

test("charts on screen stay when new suggestions are unusable", async ({
  page,
}) => {
  const answers = { charts: [amountByName] };
  await mockAI(page, answers);
  await configure(page);
  const chart = page.getByRole("heading", {
    level: 3,
    name: "Amount by name",
    exact: true,
  });
  const run = page.getByRole("button", { name: "Run Complete Analysis" });
  await run.click();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  await expect(run).toBeEnabled();

  answers.charts = [{ ...amountByName, xColumn: "invented" }];
  await run.click();
  await expect(page.getByText("Some analyses failed.")).toBeVisible();
  await openView(page, "Charts");
  await expect(chart).toBeVisible();
  await page
    .getByRole("button", { name: /Generate Charts|Regenerate/ })
    .first()
    .click();
  await expect(
    page.getByText("Generation Failed", { exact: true }),
  ).toBeVisible();
  await expect(chart).toBeVisible();
});

test("a link and a file bring back the data, the results and the chat", async ({
  page,
  context,
}) => {
  await page.route("**/mock-ai/v1/chat/completions", (route) => {
    const body = JSON.stringify(route.request().postDataJSON().response_format);
    if (body.includes("keyInsights"))
      return objectResponse(route, {
        summary: "Two people and their amounts",
        keyInsights: ["Alice has the most"],
        dataQuality: "Clean",
      });
    if (body.includes("anomalies"))
      return objectResponse(route, { anomalies: [] });
    return objectResponse(route, {
      charts: ["Amounts", "Hidden amounts"].map((title) => ({
        type: "bar",
        title,
        xColumn: "name",
        yColumn: "amount",
      })),
    });
  });
  await configure(page, "name,amount\nAlice,20\nBob,2\nCarol,7");
  // What is shared is what the filters keep
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByPlaceholder("Value...").fill("o");
  await expect(page.getByText("2 rows ·")).toBeVisible();
  await page.getByRole("button", { name: "Run Complete Analysis" }).click();
  await expect(page.getByText("Two people and their amounts")).toBeVisible();
  await openView(page, "Charts");
  await page.getByRole("button", { name: /^Hidden amounts/ }).click();
  await expect(page.getByText("1 of 2 shown")).toBeVisible();

  const share = page.getByRole("button", { name: "Share", exact: true });
  await share.click();
  await page.getByRole("button", { name: /^Copy a link/ }).click();
  await expect(page).toHaveURL(/#share=/);
  await share.click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Save as a file/ }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("ai.csvai");

  const expectAnalysis = async (opened: Page) => {
    await expect(
      opened.getByRole("tab", { name: "Data", exact: true, selected: true }),
    ).toBeVisible();
    await expect(opened.getByText("2 rows ·")).toBeVisible();
    await expect(
      opened.getByRole("cell", { name: "Alice", exact: true }),
    ).toHaveCount(0);
    await openView(opened, "AI");
    await expect(
      opened.getByText("Two people and their amounts"),
    ).toBeVisible();
    await openView(opened, "Charts");
    await expect(opened.getByText("1 of 2 shown")).toBeVisible();
    await expect(opened.locator(".recharts-surface").first()).toBeVisible();
  };

  // Someone else's browser: no key, no model
  const other = await context.browser()!.newContext();
  try {
    const visitor = await other.newPage();
    await useStaticCatalog(visitor);
    await visitor.goto(page.url());
    await expectAnalysis(visitor);
    // Another file takes its place: the address must not bring it back
    visitor.on("dialog", (dialog) => void dialog.accept());
    await openView(visitor, "Data");
    await visitor
      .getByRole("button", { name: "Load a different file" })
      .click();
    await expect(visitor).not.toHaveURL(/#share=/);
    await visitor.getByLabel("Choose CSV or Excel file").setInputFiles({
      name: saved.suggestedFilename(),
      mimeType: "application/octet-stream",
      buffer: readFileSync(await saved.path()),
    });
    await expectAnalysis(visitor);

    const broken = await other.newPage();
    await broken.goto(page.url().slice(0, -30));
    await expect(
      broken.getByText("Unable to open this analysis"),
    ).toBeVisible();
    await expect(broken).not.toHaveURL(/#share=/);
  } finally {
    await other.close();
  }
});
