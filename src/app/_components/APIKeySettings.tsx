"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Check, Eye, EyeOff, KeyRound } from "lucide-react";
import {
  ENDPOINT_PRESETS,
  isConfigured,
  liveCatalog,
  RESPONSE_LANGUAGES,
} from "llm-connect";
import { useLlmStore } from "llm-connect/react";
import {
  apiSettingsStorage,
  wereSettingsKept,
  type StoredSettings,
} from "~/lib/storage";
import { Badge } from "./ui/Badge";
import { Button, IconButton } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Checkbox, Field, Input, Select } from "./ui/Field";
import { Notice } from "./ui/Notice";
import { cx } from "./ui/cx";

/** Local OpenAI-compatible servers offered as quick setups. */
const LOCAL_PRESETS = [ENDPOINT_PRESETS.ollama, ENDPOINT_PRESETS.lmstudio];

// Built in the browser from models.dev on first open, shared by every dialog;
// the models.json written at build time is the fallback.
const catalog = liveCatalog({
  fallbackUrl: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/models.json`,
});

const INSECURE_ENDPOINT = {
  title: "Plain http is only allowed to this computer",
  description:
    "Use an https URL for a remote server, so your key never travels in clear text. http://localhost works for Ollama and LM Studio.",
};

/**
 * Messages shown while the dialog stays open go to the top: at the bottom of a
 * phone screen they cover its buttons, and a finger or pointer on them keeps
 * them there.
 */
const WHILE_OPEN = { position: "top-center" } as const;

interface APIKeySettingsProps {
  isOpen: boolean;
  onClose: () => void;
  /** New settings, or null once cleared. */
  onSettingsChange: (settings: StoredSettings | null) => void;
  currentSettings: StoredSettings | null;
}

export function APIKeySettings({
  isOpen,
  onClose,
  onSettingsChange,
  currentSettings,
}: APIKeySettingsProps) {
  const { state, store } = useLlmStore({
    catalog,
    storage: apiSettingsStorage,
  });
  const { draft } = state;
  const useCustomEndpoint = draft.custom;

  const [showKey, setShowKey] = useState(false);
  // Every open starts from the page's settings: unsaved edits are discarded,
  // and the catalog is downloaded (once)
  useEffect(() => {
    if (!isOpen) return;
    setShowKey(false);
    store.reset(currentSettings);
    store.open();
  }, [isOpen, currentSettings, store]);

  if (!isOpen) return null;

  const isLoadingCatalog = state.catalogStatus === "loading";
  const catalogError = state.catalogError;

  const handleTestApiKey = async () => {
    const { providerName } = store.settings();
    const result = await store.test();

    if (!result.ok && result.reason === "insecure") {
      toast.error(INSECURE_ENDPOINT.title, {
        ...WHILE_OPEN,
        description: INSECURE_ENDPOINT.description,
      });
      return;
    }

    if (useCustomEndpoint) {
      if (result.ok) {
        toast.success("Connection successful!", {
          ...WHILE_OPEN,
          description: result.modelCount
            ? `${result.modelCount} model(s) available`
            : "Server is reachable",
        });
      } else if (result.reason === "auth" || result.reason === "http") {
        toast.error("Connection failed", {
          ...WHILE_OPEN,
          description: `Server returned status ${result.status}`,
        });
      } else {
        toast.error("CORS error — enable CORS in your server", {
          ...WHILE_OPEN,
          description:
            "LM Studio: Settings > Enable CORS. " +
            "Ollama: set OLLAMA_ORIGINS=* then restart.",
          duration: 10000,
        });
      }
      return;
    }

    if (result.ok) {
      toast.success("API key is valid!", {
        ...WHILE_OPEN,
        description: `Connected to ${providerName}`,
      });
    } else if (result.reason === "config") {
      toast.error("Could not call this model", {
        ...WHILE_OPEN,
        description: result.message,
      });
    } else if (result.reason === "auth") {
      toast.error("Invalid API key", {
        ...WHILE_OPEN,
        description: "The provider rejected your API key.",
      });
    } else if (result.reason === "http") {
      toast.error("Connection issue", {
        ...WHILE_OPEN,
        description: `Server returned status ${result.status}`,
      });
    } else {
      toast.error("Could not reach provider", {
        ...WHILE_OPEN,
        description:
          "Network error or CORS not supported. Your key may still work.",
      });
    }
  };

  const handleSave = async () => {
    const result = await store.save();
    if (!result.ok) {
      if (result.reason === "invalid-endpoint")
        toast.error("Invalid endpoint URL", {
          ...WHILE_OPEN,
          description:
            "Please enter a valid URL (e.g., http://localhost:11434/v1).",
        });
      else if (result.reason === "insecure-endpoint")
        toast.error(INSECURE_ENDPOINT.title, {
          ...WHILE_OPEN,
          description: INSECURE_ENDPOINT.description,
        });
      return;
    }
    const settings = result.settings;
    onSettingsChange(settings);
    // They apply to this page either way; say so when the browser did not keep them
    if (!wereSettingsKept()) {
      toast.warning("Settings not saved on this device", {
        description:
          "Storage for this site is full or blocked: these settings work until you reload, then they are lost.",
      });
      onClose();
      return;
    }
    toast.success("Settings Saved", {
      description: settings.customEndpoint
        ? `Using ${settings.customModel} at ${settings.customEndpoint}`
        : `Using ${settings.providerName} with ${settings.model.split("/").pop() ?? settings.model}`,
    });
    onClose();
  };

  const handleClear = async () => {
    try {
      await store.clear();
    } catch (error) {
      toast.error("Could not clear the settings", {
        ...WHILE_OPEN,
        description: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    onSettingsChange(null);
    toast.success("Settings cleared", {
      ...WHILE_OPEN,
      description:
        "The API key and preferences were removed from this browser.",
    });
  };

  // The name of the model in use, from the catalog when it knows it
  const currentModel =
    currentSettings?.customEndpoint && currentSettings.customModel
      ? currentSettings.customModel
      : currentSettings?.model &&
        (Object.values(state.catalog ?? {})
          .flatMap((provider) => Object.values(provider.models))
          .find((m) => m.id === currentSettings.model)?.name ??
          currentSettings.model);

  const modelRow = (
    model: { id: string; name: string },
    details: React.ReactNode,
  ) => (
    <button
      key={model.id}
      type="button"
      aria-pressed={draft.model === model.id}
      onClick={() => store.selectModel(model.id)}
      className="text-ui hover:bg-hover aria-pressed:bg-accent-soft flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors focus-visible:-outline-offset-2 pointer-coarse:py-2.5"
    >
      <span className="min-w-0 flex-1 truncate">{model.name}</span>
      {details}
      <Check
        className={cx(
          "text-accent size-4 shrink-0",
          draft.model !== model.id && "invisible",
        )}
        aria-hidden="true"
      />
    </button>
  );

  return (
    <Dialog
      title="API Configuration"
      closeLabel="Close API settings"
      onClose={onClose}
      // Fixed height: the footer buttons do not move when the model list arrives
      className="h-[min(100%,48rem)] max-w-lg"
      header={
        <p className="text-muted mt-0.5 truncate pr-3 text-xs">
          {currentModel ? (
            <>
              In use: <span className="text-foreground">{currentModel}</span>
              {currentSettings?.customEndpoint
                ? ` at ${currentSettings.customEndpoint}`
                : currentSettings?.providerName &&
                  `, ${currentSettings.providerName}`}
            </>
          ) : (
            "No model selected yet"
          )}
        </p>
      }
      footer={
        <>
          <Button variant="ghost" onClick={handleClear}>
            Clear
          </Button>
          <Button
            variant="ghost"
            onClick={handleTestApiKey}
            disabled={state.testing || !state.canTest}
            loading={state.testing}
          >
            Test
          </Button>
          <div className="ml-auto flex gap-2">
            <Button onClick={onClose} className="max-sm:hidden">
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={!state.canSave}
            >
              Save Configuration
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div>
          <Checkbox
            className="text-ui font-medium"
            checked={useCustomEndpoint}
            aria-describedby="custom-endpoint-hint"
            onChange={(e) => {
              // The store keeps each key in its own slot
              store.toggleCustom(e.target.checked);
              setShowKey(false);
            }}
          >
            Use Custom Endpoint
          </Checkbox>
          <p id="custom-endpoint-hint" className="text-muted mt-1 pl-6 text-xs">
            Any server that speaks the OpenAI format: Ollama, LM Studio, vLLM…
          </p>
        </div>

        {useCustomEndpoint && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-ui text-muted">Fill in for</span>
              {LOCAL_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="sm"
                  aria-pressed={draft.customEndpoint === preset.endpoint}
                  className="aria-pressed:border-accent"
                  onClick={() => store.applyPreset(preset)}
                >
                  {preset.name}
                </Button>
              ))}
            </div>
            <Field
              label="API Base URL"
              htmlFor="custom-endpoint-input"
              hint="Example: http://localhost:11434/v1 for Ollama"
            >
              <Input
                id="custom-endpoint-input"
                type="text"
                value={draft.customEndpoint}
                onChange={(e) => store.setEndpoint(e.target.value)}
                placeholder="http://localhost:11434/v1"
              />
            </Field>
            <Field
              label="Model Name"
              htmlFor="custom-model-input"
              hint="The model name as configured in your server"
            >
              <Input
                id="custom-model-input"
                type="text"
                value={draft.customModel}
                onChange={(e) => store.setCustomModel(e.target.value)}
                placeholder="llama3.2, mistral, codellama, etc."
              />
            </Field>
            <Notice title="Your server must accept this site (CORS)">
              LM Studio: Settings &gt; Enable CORS. Ollama: set{" "}
              <code className="text-xs">OLLAMA_ORIGINS=*</code> then restart it.
            </Notice>
          </>
        )}

        {!useCustomEndpoint && (
          <>
            {catalogError && (
              <Notice
                tone="danger"
                role="alert"
                action={
                  <Button
                    size="sm"
                    onClick={store.retryCatalog}
                    disabled={isLoadingCatalog}
                  >
                    Retry
                  </Button>
                }
              >
                Could not load the model list. {catalogError}.
              </Notice>
            )}
            <Field label="Provider" htmlFor="provider-select">
              <Select
                id="provider-select"
                value={draft.providerId}
                // Also picks the provider's recommended model: a model of the
                // previous provider would be sent to the new one
                onChange={(e) => store.selectProvider(e.target.value)}
              >
                {state.providers.recommended.length > 0 && (
                  <optgroup label="Recommended">
                    {state.providers.recommended.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {state.providers.others.length > 0 && (
                  <optgroup label="Other Providers">
                    {state.providers.others.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
              {state.providers.others.some(
                (p) => p.id === draft.providerId,
              ) && (
                <Notice tone="warning" className="mt-1">
                  {draft.providerId === "zai" ||
                  draft.providerId === "zai-coding-plan" ? (
                    <>
                      <strong className="font-semibold">
                        Z.ai browser access:
                      </strong>{" "}
                      Z.ai currently blocks direct requests from this site
                      (CORS). Use a server relay you control via Custom
                      Endpoint, or a provider that supports browser requests.
                      GitHub Pages cannot run the relay. Changing your API key
                      will not resolve a CORS block.
                    </>
                  ) : (
                    <>
                      This provider must be OpenAI-compatible and accept
                      requests from a browser (CORS). Server-only APIs do not
                      work here.
                    </>
                  )}
                </Notice>
              )}
            </Field>
          </>
        )}

        <Field
          label={useCustomEndpoint ? "API Key (optional)" : "Provider API Key"}
          htmlFor="api-key-input"
        >
          <div className="relative">
            <Input
              id="api-key-input"
              type={showKey ? "text" : "password"}
              value={state.apiKey}
              onChange={(e) => store.setApiKey(e.target.value)}
              placeholder={
                useCustomEndpoint ? "Leave empty if not required" : "sk-..."
              }
              className="w-full pr-10"
            />
            <IconButton
              label={showKey ? "Hide API key" : "Show API key"}
              aria-pressed={showKey}
              onClick={() => setShowKey(!showKey)}
              className="absolute top-1/2 right-0.5 -translate-y-1/2"
            >
              {showKey ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </IconButton>
          </div>
          <Checkbox
            className="text-ui mt-1"
            checked={draft.rememberKey}
            onChange={(e) => store.setRememberKey(e.target.checked)}
          >
            Remember on this device
          </Checkbox>
          <p id="api-key-storage-hint" className="text-muted text-xs">
            Encrypted (XChaCha20-Poly1305, via pqbox) in this browser,{" "}
            {draft.rememberKey
              ? "and kept on this device until you clear it. "
              : "for this tab only: forgotten when you close it. "}
            It is sent only to the AI provider you choose, never to this site.
          </p>
        </Field>

        {!useCustomEndpoint && (
          <Field label="Model" htmlFor="model-search">
            <div className="border-line-strong overflow-hidden rounded-lg border">
              <input
                id="model-search"
                type="text"
                aria-label="Search models"
                value={state.search}
                onChange={(e) => store.setSearch(e.target.value)}
                placeholder="Search models (name or id)"
                className="border-line bg-background text-ui placeholder:text-faint h-9 w-full border-b px-3 focus-visible:-outline-offset-2"
              />
              <div className="max-h-64 overflow-y-auto">
                {state.recommendedModel &&
                  !state.search.trim() &&
                  modelRow(
                    state.recommendedModel,
                    <Badge tone="accent">Recommended</Badge>,
                  )}
                {state.models
                  .filter(
                    (m) =>
                      state.search.trim() ||
                      m.id !== state.recommendedModel?.id,
                  )
                  .map((m) =>
                    modelRow(
                      m,
                      m.reasoning && (
                        <span className="text-faint shrink-0 text-xs">
                          Reasoning
                        </span>
                      ),
                    ),
                  )}
                {state.models.length === 0 && (
                  <p className="text-ui text-muted px-3 py-3">
                    {isLoadingCatalog
                      ? "Loading models…"
                      : catalogError
                        ? "Models are unavailable until the list loads."
                        : state.search.trim()
                          ? "No model matches your search."
                          : "No models available for this provider."}
                  </p>
                )}
              </div>
            </div>
            {state.models.length > 0 && !draft.model && (
              <p className="text-warning text-xs">
                Select a model to continue.
              </p>
            )}
          </Field>
        )}

        <Field
          label="Response Language"
          htmlFor="language-select"
          hint="The summaries, anomalies and answers are written in this language."
        >
          <Select
            id="language-select"
            value={draft.language}
            onChange={(e) => store.setLanguage(e.target.value)}
          >
            {RESPONSE_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

interface APIKeyButtonProps {
  onSettingsChange: (settings: StoredSettings | null) => void;
  /** Loaded by the page (see loadApiSettings). */
  currentSettings: StoredSettings | null;
  /** The main action of an empty view, instead of a control in a top bar. */
  callToAction?: boolean;
}

export function APIKeyButton({
  onSettingsChange,
  currentSettings,
  callToAction = false,
}: APIKeyButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const model =
    isConfigured(currentSettings) &&
    (currentSettings?.customEndpoint
      ? currentSettings.customModel
      : currentSettings?.model.split("/").pop());

  return (
    <>
      {callToAction ? (
        <Button variant="primary" onClick={() => setIsOpen(true)}>
          Connect a model
        </Button>
      ) : (
        <Button
          aria-label="API settings"
          title={model ? `API settings: ${model}` : "API settings"}
          icon={<KeyRound aria-hidden="true" />}
          onClick={() => setIsOpen(true)}
        >
          <span className="max-w-32 truncate max-xl:sr-only">
            {model || "Connect a model"}
          </span>
        </Button>
      )}
      <APIKeySettings
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSettingsChange={onSettingsChange}
        currentSettings={currentSettings}
      />
    </>
  );
}
