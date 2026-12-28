import type { BrowserContext, Page } from "@playwright/test";

/**
 * Everything the browser keeps for the page: cookies, localStorage,
 * sessionStorage and IndexedDB (values, and the bytes of keys and sealed
 * records read as text).
 */
export async function storageDump(page: Page, context: BrowserContext) {
  const pageData = await page.evaluate(async () => {
    const web = [localStorage, sessionStorage]
      .flatMap((s) =>
        Array.from({ length: s.length }, (_, i) => {
          const key = s.key(i)!;
          return `${key}=${s.getItem(key)}`;
        }),
      )
      .join("\n");
    const idb: string[] = [];
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      for (const store of Array.from(db.objectStoreNames)) {
        const values = await new Promise<unknown[]>((resolve, reject) => {
          const request = db
            .transaction(store, "readonly")
            .objectStore(store)
            .getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        for (const value of values) {
          // llm-connect's sealed store: the key record (0x03 ‖ 32 bytes) or
          // a sealed value (0x03 ‖ pqbox ciphertext, which starts with "PQB")
          if (value instanceof Uint8Array) {
            const kind =
              value.length === 33
                ? `key v${value[0]} ${value.length - 1} bytes`
                : `sealed v${value[0]} ${String.fromCharCode(...value.subarray(1, 4))}`;
            idb.push(`${kind}: ${new TextDecoder().decode(value)}`);
          } else {
            idb.push(JSON.stringify(value));
          }
        }
      }
      db.close();
    }
    return { web, idb: idb.join("\n") };
  });
  const cookies = (await context.cookies())
    .map((c) => `${c.name}=${c.value}`)
    .join("\n");
  return `${cookies}\n${pageData.web}\n${pageData.idb}`;
}

/**
 * Block models.dev and OpenRouter, so the settings use public/models.json, and
 * the video of the home page: while it plays, the network is never idle.
 */
export async function useStaticCatalog(page: Page) {
  await page.route("**/demo.mp4", (route) => route.abort());
  await page.route(/^https:\/\/(models\.dev|openrouter\.ai)\//, (route) =>
    route.abort(),
  );
}

/**
 * Keep the messages of one kind from the data workers while `hold` is on, as a
 * large file would, until `release` lets them through.
 */
export async function slowWorker(page: Page, kind: "import" | "transform") {
  await page.addInitScript((held) => {
    const waiting: (() => void)[] = [];
    const control = {
      hold: false,
      release: () => waiting.splice(0).forEach((send) => send()),
    };
    Object.assign(window, { slowWorker: control });
    window.Worker = class extends Worker {
      postMessage(message: unknown) {
        if (control.hold && (message as { kind?: string }).kind === held)
          waiting.push(() => super.postMessage(message));
        else super.postMessage(message);
      }
    };
  }, kind);
  const run = (action: "hold" | "pass" | "release") =>
    page.evaluate((wanted) => {
      const { slowWorker } = window as unknown as {
        slowWorker: { hold: boolean; release: () => void };
      };
      if (wanted === "release") slowWorker.release();
      else slowWorker.hold = wanted === "hold";
    }, action);
  return {
    hold: () => run("hold"),
    pass: () => run("pass"),
    release: () => run("release"),
  };
}

/**
 * Show a view of an open file. The AI panel is always beside the others on a
 * wide screen, and has a tab of its own on a phone.
 */
export async function openView(
  page: Page,
  name: "Data" | "Charts" | "Compare" | "AI",
) {
  const tab = page.getByRole("tab", { name, exact: true });
  if (name === "AI" && page.viewportSize()!.width >= 1024) return;
  await tab.click();
}

/** Light or dark, or a color theme, from the menu in the top bar. */
export async function setTheme(page: Page, name: string) {
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  // The home page has the color themes a second time, further down
  await page.getByRole("button", { name }).first().click();
  await page.keyboard.press("Escape");
}
