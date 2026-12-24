// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiSettingsStorage,
  clearApiSettings,
  loadApiSettings,
  loadSendChatRows,
  onSettingsClearedElsewhere,
  resetSettingsCacheForTests,
  saveApiSettings,
  saveSendChatRows,
  wereSettingsKept,
  type StoredSettings,
} from "./storage";

const base: StoredSettings = {
  apiKey: "sk-test",
  model: "gpt-5-mini",
  providerId: "openai",
  language: "fr",
};

/** Everything IndexedDB holds for the app. */
function readSecrets(dbName = "csv-ai-analyzer-secrets"): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(dbName);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("kv")) {
        db.close();
        resolve([]);
        return;
      }
      const request = db
        .transaction("kv", "readonly")
        .objectStore("kv")
        .getAll();
      request.onsuccess = () => {
        db.close();
        resolve(request.result as unknown[]);
      };
      request.onerror = () => reject(request.error);
    };
  });
}

/** Whether the key can be read in clear anywhere the browser keeps data. */
async function keyInClear(key: string) {
  const webStorage = [localStorage, sessionStorage]
    .flatMap((storage) =>
      Array.from({ length: storage.length }, (_, i) =>
        storage.getItem(storage.key(i)!),
      ),
    )
    .join("\n");
  const secrets = await readSecrets();
  const bytes = secrets
    .map((v) => new TextDecoder().decode(v as Uint8Array))
    .join("\n");
  return [document.cookie, webStorage, JSON.stringify(secrets), bytes].some(
    (text) => text.includes(key),
  );
}

/** A page reload: the decrypted key is no longer in memory. */
const reload = () => resetSettingsCacheForTests();

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  reload();
});

afterEach(async () => {
  await clearApiSettings();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("API settings storage", () => {
  it("keeps the key encrypted for the tab unless remembered", async () => {
    await saveApiSettings(base);
    expect(await keyInClear("sk-test")).toBe(false);
    // The sealed record in base64: llm-connect's format version byte (3) first
    expect(
      atob(sessionStorage.getItem("csv-ai-analyzer:settings-key")!).charCodeAt(
        0,
      ),
    ).toBe(3);
    reload();
    expect(await loadApiSettings()).toMatchObject({
      ...base,
      rememberKey: false,
    });

    // A new tab has an empty sessionStorage: the key is forgotten
    sessionStorage.clear();
    reload();
    expect(await loadApiSettings()).toBeNull();
  });

  it("keeps a remembered key encrypted in IndexedDB with pqbox (XChaCha20-Poly1305)", async () => {
    await saveApiSettings({ ...base, rememberKey: true });
    expect(await keyInClear("sk-test")).toBe(false);
    expect(sessionStorage.length).toBe(0);
    const secrets = await readSecrets();
    // The key record (0x03 ‖ 32 bytes) and the sealed key (0x03 ‖ pqbox ciphertext)
    const record = secrets.find(
      (v) => (v as Uint8Array).length !== 33,
    ) as Uint8Array;
    expect(record[0]).toBe(3);
    // A pqbox AEAD ciphertext: "PQB" magic, AEAD type 0x31, XChaCha20-Poly1305
    expect([...record.subarray(1, 4), record[5], record[6]]).toEqual([
      0x50, 0x51, 0x42, 0x31, 0x01,
    ]);
    reload();
    expect(await loadApiSettings()).toMatchObject({
      apiKey: "sk-test",
      rememberKey: true,
    });
  });

  it("never writes cookies", async () => {
    await saveApiSettings({ ...base, rememberKey: true });
    expect(document.cookie).toBe("");
  });

  it("forgets a key whose ciphertext was tampered with", async () => {
    await saveApiSettings(base);
    const bytes = Uint8Array.from(
      atob(sessionStorage.getItem("csv-ai-analyzer:settings-key")!),
      (c) => c.charCodeAt(0),
    );
    bytes[bytes.length - 1]! ^= 1;
    sessionStorage.setItem(
      "csv-ai-analyzer:settings-key",
      btoa(String.fromCharCode(...bytes)),
    );
    reload();
    expect(await loadApiSettings()).toBeNull();
  });

  it("does not read a key stored by earlier versions (AES-GCM): asks for it again", async () => {
    // What v1.17 left in sessionStorage
    localStorage.setItem(
      "csv-ai-analyzer:settings",
      JSON.stringify({ model: "gpt-5-mini", providerId: "openai" }),
    );
    sessionStorage.setItem(
      "csv-ai-analyzer:settings-key",
      JSON.stringify({ v: 2, iv: "AAAAAAAAAAAAAAAA", ciphertext: "AAAA" }),
    );
    reload();
    expect(await loadApiSettings()).toBeNull();
    expect(await keyInClear("sk-test")).toBe(false);
  });

  it("forgets a key sealed under another encryption key", async () => {
    await saveApiSettings(base);
    const sealed = sessionStorage.getItem("csv-ai-analyzer:settings-key")!;
    // Clearing removes the encryption key; a new save creates another one
    await clearApiSettings();
    await saveApiSettings({ ...base, apiKey: "sk-other" });
    sessionStorage.setItem("csv-ai-analyzer:settings-key", sealed);
    reload();
    expect(await loadApiSettings()).toBeNull();
  });

  it("falls back to a known language and ignores corrupted preferences", async () => {
    await saveApiSettings(base);
    const prefs = JSON.parse(localStorage.getItem("csv-ai-analyzer:settings")!);
    localStorage.setItem(
      "csv-ai-analyzer:settings",
      JSON.stringify({ ...prefs, language: "xx", model: 42 }),
    );
    reload();
    const settings = await loadApiSettings();
    expect(settings?.language).toBe("en");
    expect(settings?.model).toBe("");
  });

  it("clears the preferences, the ciphertext and the encryption key", async () => {
    await saveApiSettings({ ...base, rememberKey: true });
    await clearApiSettings();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    expect(await readSecrets()).toEqual([]);
    expect(await loadApiSettings()).toBeNull();
  });

  it("survives storage that throws", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    await expect(saveApiSettings(base)).resolves.toBe(false);
    reload();
    expect(await loadApiSettings()).toBeNull();
  });
});

describe("a save the browser refuses", () => {
  it("is reported, not taken as saved", async () => {
    expect(await saveApiSettings(base)).toBe(true);
    expect(wereSettingsKept()).toBe(true);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(await saveApiSettings({ ...base, model: "gpt-5" })).toBe(false);
    expect(wereSettingsKept()).toBe(false);
  });
});

describe("settings cleared in another tab", () => {
  const change = (key: string, newValue: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

  it("drops this tab's copy of the key and tells the page", async () => {
    await saveApiSettings(base);
    const cleared = vi.fn();
    const stop = onSettingsClearedElsewhere(cleared);

    // Another project of the same origin, then a save in another tab
    change("another-project:settings", null);
    change("csv-ai-analyzer:settings", "{}");
    expect(cleared).not.toHaveBeenCalled();
    expect(await loadApiSettings()).toMatchObject({ apiKey: "sk-test" });

    localStorage.removeItem("csv-ai-analyzer:settings");
    change("csv-ai-analyzer:settings", null);
    expect(cleared).toHaveBeenCalledOnce();
    expect(sessionStorage.length).toBe(0);
    expect(await loadApiSettings()).toBeNull();

    stop();
    change("csv-ai-analyzer:settings", null);
    expect(cleared).toHaveBeenCalledOnce();
  });
});

describe("the choice to send rows with a question", () => {
  it("follows what another tab chose last", () => {
    saveSendChatRows(false);
    saveSendChatRows(true);
    expect(loadSendChatRows()).toBe(true);
    localStorage.setItem("csv-ai-analyzer:chat-rows", "0");
    expect(loadSendChatRows()).toBe(false);
  });

  it("lasts for the page when the browser refuses to keep it", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    saveSendChatRows(false);
    expect(loadSendChatRows()).toBe(false);
  });
});

describe("llm-connect storage adapter", () => {
  it("saves with the dialog's remember choice under the same keys", async () => {
    await apiSettingsStorage.save(base, { rememberKey: true });
    expect(
      JSON.parse(localStorage.getItem("csv-ai-analyzer:settings")!),
    ).toMatchObject({
      language: "fr",
      rememberKey: true,
    });
    expect(await apiSettingsStorage.load()).toMatchObject({
      ...base,
      rememberKey: true,
    });

    await apiSettingsStorage.clear();
    expect(localStorage.getItem("csv-ai-analyzer:settings")).toBeNull();
    expect(await apiSettingsStorage.load()).toBeNull();
  });
});
