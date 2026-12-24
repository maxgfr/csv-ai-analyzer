import {
  browserLanguage,
  secureStorage,
  toLanguageCode,
  type LlmSettings,
  type SettingsStorage,
} from "llm-connect";
import { DEFAULT_PROVIDER_ID } from "./ai-models";

export interface StoredSettings extends LlmSettings {
  /**
   * Keep the API key on this device (encrypted in IndexedDB). Otherwise it is
   * kept encrypted in sessionStorage and forgotten when the tab closes.
   */
  rememberKey?: boolean;
}

// The old address, maxgfr.github.io, is one origin for every project page of
// the account: they share localStorage, sessionStorage and IndexedDB, so every
// name carries the app's name. move.html copies them here under the same names.

/** Non-secret preferences, in localStorage. */
const SETTINGS_KEY = "csv-ai-analyzer:settings";
/** The encrypted API key of this tab, in sessionStorage. */
const SESSION_KEY = `${SETTINGS_KEY}-key`;
/** "0" when the chat must not send rows of the file, in localStorage. */
const SEND_ROWS_KEY = "csv-ai-analyzer:chat-rows";
/** IndexedDB database of the encryption key and a remembered API key. */
const DB_NAME = "csv-ai-analyzer-secrets";

// The API key is never stored in clear text: llm-connect's secureStorage
// encrypts it with XChaCha20-Poly1305 through pqbox, under a random 256-bit
// key kept in IndexedDB
const createStorage = () =>
  secureStorage({
    prefsKey: SETTINGS_KEY,
    dbName: DB_NAME,
    sessionKey: SESSION_KEY,
  });
let storage = createStorage();
/** Whether the last save was kept by the browser. */
let lastSaveKept = true;

/** Drops the decrypted key kept in memory, as a page reload would. */
export function resetSettingsCacheForTests() {
  storage = createStorage();
  lastSaveKept = true;
}

// ============ Public API ============

/** Saves the settings; false when the browser did not keep them (storage full or blocked). */
export const saveApiSettings = async (
  settings: StoredSettings,
): Promise<boolean> => {
  if (typeof window === "undefined") return false;
  const { rememberKey, ...rest } = settings;
  const language = rest.language ? toLanguageCode(rest.language) : undefined;
  const kept = await storage
    .save({ ...rest, language }, { rememberKey: !!rememberKey })
    .catch(() => false);
  lastSaveKept = kept !== false;
  return lastSaveKept;
};

/** Whether the last save was kept; when false the settings only last for this page. */
export const wereSettingsKept = () => lastSaveKept;

/** Saved settings that can call a model, or null. */
export const loadApiSettings = async (): Promise<StoredSettings | null> => {
  if (typeof window === "undefined") return null;
  const saved = await storage.load();
  if (!saved) return null;
  return {
    ...saved,
    providerId: saved.providerId ?? DEFAULT_PROVIDER_ID,
    language: saved.language
      ? toLanguageCode(saved.language)
      : browserLanguage(),
    rememberKey: saved.rememberKey === true,
  };
};

export const clearApiSettings = async (): Promise<void> => {
  if (typeof window === "undefined") return;
  await storage.clear();
};

/**
 * Calls back when another tab clears the settings. This tab's copy of the key
 * (in memory and in sessionStorage) is dropped first: "Clear" means everywhere.
 */
export const onSettingsClearedElsewhere = (callback: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SETTINGS_KEY || event.newValue !== null) return;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage is blocked: nothing was kept there
    }
    storage = createStorage();
    callback();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
};

// The choice of this page, when the browser refuses to keep it
let sendChatRows: boolean | null = null;

/** Whether chat questions carry rows of the file (they do by default). */
export const loadSendChatRows = (): boolean => {
  // What another tab chose since counts, unless this choice was never stored
  if (sendChatRows !== null) return sendChatRows;
  try {
    return localStorage.getItem(SEND_ROWS_KEY) !== "0";
  } catch {
    return true;
  }
};

export const saveSendChatRows = (send: boolean): void => {
  try {
    if (send) localStorage.removeItem(SEND_ROWS_KEY);
    else localStorage.setItem(SEND_ROWS_KEY, "0");
    sendChatRows = null;
  } catch {
    // Storage is blocked or full: the choice lasts until the page is closed
    sendChatRows = send;
  }
};

/** These settings as llm-connect's settings storage, under the same keys. */
export const apiSettingsStorage: SettingsStorage = {
  load: loadApiSettings,
  save: (settings, { rememberKey }) =>
    saveApiSettings({ ...settings, rememberKey }),
  clear: clearApiSettings,
};
