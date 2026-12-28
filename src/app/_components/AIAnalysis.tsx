"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  lazy,
  Suspense,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  ArrowUp,
  ChartLine,
  Check,
  Copy,
  Download,
  GitCompareArrows,
  Lightbulb,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ScanText,
  ScatterChart,
  Square,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  type CSVData,
  generateDataSummary as generateCSVSummary,
} from "~/lib/csv-parser";
import { MarkdownRenderer } from "./MarkdownRenderer";
import {
  generateDataSummary,
  detectAnomalies,
  streamCustomAnalysis,
  generateCustomChart,
  fetchSuggestedQuestions,
  countChatRows,
  type DataSummaryResult,
  type AnomalyResult,
  type AIServiceConfig,
  type SuggestedQuestion,
  ANOMALY_SAMPLE_ROWS,
} from "~/lib/ai-service";
import {
  loadSendChatRows,
  saveSendChatRows,
  type StoredSettings,
} from "~/lib/storage";
import {
  getChatStore,
  incompleteNote,
  toModelHistory,
  useChatStore,
} from "~/lib/chat-store";
// Recharts is only downloaded when a chat answer has a chart
const ChartDisplay = lazy(() =>
  import("./ChartDisplay").then((m) => ({ default: m.ChartDisplay })),
);
import { useRequestScope } from "~/lib/use-request-scope";
import { useAIConfig } from "~/lib/use-ai-config";
import { downloadBlob } from "~/lib/download";
import { Badge } from "./ui/Badge";
import { Button, IconButton } from "./ui/Button";
import { Checkbox } from "./ui/Field";
import { Notice } from "./ui/Notice";
import { Tabs } from "./ui/Tabs";

interface AIAnalysisProps {
  data: CSVData;
  apiSettings: StoredSettings | null;
  externalSummary?: DataSummaryResult | null;
  externalAnomalies?: AnomalyResult[] | null;
  externalSummaryError?: string | null;
  externalAnomaliesError?: string | null;
  disabled?: boolean;
  /** The complete analysis started from the top bar is running. */
  analyzing?: boolean;
  /** Button that opens the AI settings, shown while no model is set. */
  connectAction?: ReactNode;
  onSummaryChange?: (
    result: DataSummaryResult | null,
    error: string | null,
  ) => void;
  onAnomaliesChange?: (
    result: AnomalyResult[] | null,
    error: string | null,
  ) => void;
}

const QUESTION_ICONS: Record<SuggestedQuestion["category"], LucideIcon> = {
  trend: ChartLine,
  comparison: GitCompareArrows,
  correlation: ScatterChart,
  anomaly: TriangleAlert,
  insight: Lightbulb,
};

const SEVERITY = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "warning" },
  high: { label: "High", tone: "danger" },
} as const;

export function AIAnalysis({
  data,
  apiSettings,
  externalSummary,
  externalAnomalies,
  externalSummaryError,
  externalAnomaliesError,
  disabled = false,
  analyzing = false,
  connectAction,
  onSummaryChange,
  onAnomaliesChange,
}: AIAnalysisProps) {
  const requests = useRequestScope(data, apiSettings);
  // Independent loading states for each analysis type
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [isLoadingAnomalies, setIsLoadingAnomalies] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [anomaliesError, setAnomaliesError] = useState<string | null>(null);

  // Summary state
  const [summaryResult, setSummaryResult] = useState<DataSummaryResult | null>(
    null,
  );

  // Anomalies state
  const [anomaliesResult, setAnomaliesResult] = useState<
    AnomalyResult[] | null
  >(null);

  // Custom analysis state and active tab - using global store to persist across fullscreen toggle
  const {
    history: customHistory,
    streamingResponse,
    currentPrompt: customPrompt,
    activeTab,
    isLoading: isLoadingCustom,
    pendingPrompt,
    addMessage,
    updateMessageAt,
    setStreaming,
    appendStreaming,
    setPrompt: setCustomPrompt,
    setActiveTab,
    setLoading: setLoadingCustom,
    clearChat,
  } = useChatStore();
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  // Suggested questions state
  const [suggestedQuestions, setSuggestedQuestions] = useState<
    SuggestedQuestion[]
  >([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const suggestionsLoadedRef = useRef(false);

  useEffect(
    () => () => {
      ["summary-toast", "anomalies-toast", "custom-query-toast"].forEach((id) =>
        toast.dismiss(id),
      );
    },
    [requests],
  );

  useEffect(() => {
    if (disabled) {
      requests.cancelAll();
      // Keep the interrupted question, with what was streamed so far
      const { isLoading, pendingPrompt, streamingResponse } = getChatStore();
      if (isLoading && pendingPrompt)
        addMessage({
          prompt: pendingPrompt,
          response: streamingResponse,
          cancelled: true,
        });
      setIsLoadingSummary(false);
      setIsLoadingAnomalies(false);
      setLoadingCustom(false);
      setStreaming("");
    }
  }, [disabled, requests, addMessage, setLoadingCustom, setStreaming]);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight;
    }
  }, [customHistory, streamingResponse]);

  // A new dataset remounts this component (keyed by the parent), which resets
  // the suggested questions; a sorted view of the same data keeps them.

  // Mirror the parent's results, including when they are cleared
  useEffect(() => {
    setSummaryResult(externalSummary ?? null);
  }, [externalSummary]);

  useEffect(() => {
    setAnomaliesResult(externalAnomalies ?? null);
  }, [externalAnomalies]);

  // Compute effective errors: use external error (from page.tsx "Run All") if available,
  // otherwise fall back to local error (from individual button clicks)
  const effectiveSummaryError = externalSummaryError || summaryError;
  const effectiveAnomaliesError = externalAnomaliesError || anomaliesError;

  const handleCopy = useCallback(async (text: string, index: number) => {
    // navigator.clipboard is missing outside secure contexts (plain http)
    if (!navigator.clipboard) {
      toast.error("Copy unavailable", {
        description:
          "The clipboard needs a secure (https) page. Select the text to copy it.",
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      toast.error("Copy failed", {
        description: "The browser blocked clipboard access.",
      });
    }
  }, []);

  const handleExportReport = useCallback(() => {
    const sections: string[] = [];
    sections.push("# AI Analysis Report\n");

    if (summaryResult) {
      sections.push("## Dataset Description\n");
      sections.push(summaryResult.summary + "\n");

      if (summaryResult.keyInsights?.length) {
        sections.push("## Key Insights\n");
        summaryResult.keyInsights.forEach((insight) => {
          sections.push(`- ${insight}`);
        });
        sections.push("");
      }

      if (summaryResult.dataQuality) {
        sections.push("## Data Quality\n");
        sections.push(summaryResult.dataQuality + "\n");
      }
    }

    if (anomaliesResult && anomaliesResult.length > 0) {
      sections.push("## Anomalies Detected\n");
      sections.push(`| Row | Column | Value | Issue | Severity |`);
      sections.push(`|-----|--------|-------|-------|----------|`);
      anomaliesResult.forEach((a) => {
        sections.push(
          `| ${a.row} | ${a.column} | ${a.value} | ${a.issue} | ${a.severity} |`,
        );
      });
      sections.push("");
    }

    if (customHistory.length > 0) {
      sections.push("## Chat History\n");
      customHistory.forEach((item) => {
        sections.push(`### Q: ${item.prompt}\n`);
        sections.push(item.response + "\n");
        const note = incompleteNote(item);
        if (note) sections.push(`_${note}_\n`);
      });
    }

    const markdown = sections.join("\n");
    downloadBlob(
      new Blob([markdown], { type: "text/markdown" }),
      "ai-analysis-report.md",
    );
    toast.success("Report exported as Markdown");
  }, [summaryResult, anomaliesResult, customHistory]);

  // What a question sends to the provider, shown before it is asked
  const [sendRows, setSendRows] = useState(loadSendChatRows);
  const chatRowCount = useMemo(() => countChatRows(data), [data]);

  const ai = useAIConfig(apiSettings);
  // Starting a request replaces the previous one of the same action
  const getConfig = (action: string): AIServiceConfig | null =>
    ai.ready ? ai.configFor(requests.start(action)) : null;

  // Auto-fetch suggested questions when custom tab is first shown
  useEffect(() => {
    // While a filter or a hidden column is applied, `data` is still the old one
    if (
      disabled ||
      activeTab !== "custom" ||
      suggestionsLoadedRef.current ||
      customHistory.length > 0 ||
      isLoadingSuggestions
    )
      return;

    const config = getConfig("suggestions");
    if (!config) return;
    const signal = config.signal!;

    suggestionsLoadedRef.current = true;
    setIsLoadingSuggestions(true);

    // The request scope cancels this when the data or settings change
    const csvSummary = generateCSVSummary(data);
    void fetchSuggestedQuestions(config, csvSummary)
      .then((questions) => {
        if (!signal.aborted) setSuggestedQuestions(questions);
      })
      .catch(() => {
        // Non-critical — silently ignore
      })
      .finally(() => {
        // A cancelled fetch may run again next time the tab is shown
        if (signal.aborted) suggestionsLoadedRef.current = false;
        if (requests.isLatest("suggestions", signal))
          setIsLoadingSuggestions(false);
      });
  }, [activeTab, data, apiSettings, disabled]);

  const handleGenerateSummary = async () => {
    const config = getConfig("summary");
    if (!config) {
      setSummaryError("Please configure your API settings");
      toast.error("Configuration Required", {
        description: "Please configure your API settings",
      });
      return;
    }

    onSummaryChange?.(summaryResult, null);
    setIsLoadingSummary(true);
    setSummaryError(null);

    try {
      const csvSummary = generateCSVSummary(data);
      const result = await generateDataSummary(config, csvSummary);
      setSummaryResult(result);
      onSummaryChange?.(result, null);
      setSummaryError(null);
      toast.success("Summary Generated", {
        description: "Data summary is ready!",
        id: "summary-toast",
      });
    } catch (err) {
      if (config.signal?.aborted) {
        return;
      }
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Unable to analyze data. Please try again.";
      setSummaryError(errorMessage);
      // Keep the previous summary on screen next to the error
      onSummaryChange?.(summaryResult, errorMessage);
      console.error("Data summary failed:", err);
      toast.error("Summary Failed", {
        description: errorMessage,
        id: "summary-toast",
      });
    } finally {
      // Always clear the spinner unless a newer summary request owns it
      if (requests.isLatest("summary", config.signal!))
        setIsLoadingSummary(false);
    }
  };

  const handleDetectAnomalies = async () => {
    const config = getConfig("anomalies");
    if (!config) {
      setAnomaliesError("Please configure your API settings");
      toast.error("Configuration Required", {
        description: "Please configure your API settings",
      });
      return;
    }

    onAnomaliesChange?.(anomaliesResult, null);
    setIsLoadingAnomalies(true);
    setAnomaliesError(null);

    try {
      const csvSummary = generateCSVSummary(data);

      const result = await detectAnomalies(config, csvSummary, data);
      setAnomaliesResult(result);
      onAnomaliesChange?.(result, null);
      setAnomaliesError(null);
      toast.success("Anomalies Detected", {
        description: `Found ${result.length} potential anomal${result.length === 1 ? "y" : "ies"}`,
        id: "anomalies-toast",
      });
    } catch (err) {
      if (config.signal?.aborted) {
        return;
      }
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Unable to detect anomalies. Please try again.";
      setAnomaliesError(errorMessage);
      onAnomaliesChange?.(anomaliesResult, errorMessage);
      console.error("Anomaly detection failed:", err);
      toast.error("Detection Failed", {
        description: errorMessage,
        id: "anomalies-toast",
      });
    } finally {
      if (requests.isLatest("anomalies", config.signal!))
        setIsLoadingAnomalies(false);
    }
  };

  const handleCustomAnalysis = async () => {
    if (!customPrompt.trim()) return;

    const config = getConfig("chat");
    if (!config) {
      setError("Please configure your API settings");
      toast.error("Configuration Required", {
        description: "Please configure your API settings",
      });
      return;
    }

    const currentPrompt = customPrompt;
    setLoadingCustom(true, currentPrompt);
    setStreaming("");
    setCustomPrompt("");

    try {
      const csvSummary = generateCSVSummary(data);

      await streamCustomAnalysis(
        config,
        currentPrompt,
        csvSummary,
        // onChunk - called for each text chunk
        (chunk) => {
          appendStreaming(chunk);
        },
        // onComplete - called when streaming is done
        (fullText, { truncated }) => {
          // Add message immediately
          addMessage({
            prompt: currentPrompt,
            response: fullText,
            ...(truncated && { truncated }),
          });
          // Capture the index of the message we just added (it's the last one right now)
          const messageIndex = customHistory.length; // history before addMessage had this length, so new msg is at this index
          setStreaming("");
          setLoadingCustom(false);
          if (truncated)
            toast.warning("Answer Incomplete", {
              description: "The model stopped before the end of its answer",
              id: "custom-query-toast",
            });
          else
            toast.success("Query Complete", {
              description: "AI has finished analyzing your request",
              id: "custom-query-toast",
            });

          // Try to generate a chart if the query seems chart-related (async, non-blocking)
          const chartKeywords =
            /chart|graph|plot|visuali[sz]e|trend|distribution|histogram|pie|bar|scatter|compare|courbe|camembert|diagram|gr[aá]fic|grafi[ck]/i;
          if (chartKeywords.test(currentPrompt)) {
            void generateCustomChart(
              config,
              csvSummary,
              currentPrompt,
              data.headers,
            )
              .then((result) => {
                if (result && !config.signal?.aborted) {
                  updateMessageAt(messageIndex, { chart: result });
                }
              })
              .catch(() => {
                // Chart generation is optional — silently ignore
              });
          }
        },
        toModelHistory(customHistory),
        sendRows ? data : undefined,
      );
    } catch (err) {
      if (config.signal?.aborted) {
        return;
      }
      let errorMessage = "Unable to analyze. Please try again.";
      if (err instanceof Error && err.message && err.message.trim() !== "") {
        errorMessage = err.message;
      } else if (typeof err === "string" && err.trim() !== "") {
        errorMessage = err;
      }

      const errorResponse = `[ERROR] ${errorMessage}`;
      // Add error directly to history and stop loading
      addMessage({
        prompt: currentPrompt,
        response: errorResponse,
      });
      setStreaming("");
      setLoadingCustom(false);
      toast.error("Query Failed", {
        description: errorMessage,
        id: "custom-query-toast",
      });
    } finally {
      // A cancelled answer must not leave the chat stuck in "Analyzing...".
      // Keep the question (and what was streamed) unless the chat was cleared
      // or Stop already recorded it.
      if (config.signal?.aborted && requests.isLatest("chat", config.signal)) {
        const chat = getChatStore();
        if (chat.isLoading && chat.pendingPrompt === currentPrompt)
          addMessage({
            prompt: currentPrompt,
            response: chat.streamingResponse,
            cancelled: true,
          });
        setLoadingCustom(false);
        setStreaming("");
      }
    }
  };

  const stopAll = () => {
    requests.cancelAll();
    // Keep the interrupted question, with what was streamed so far
    if (isLoadingCustom && pendingPrompt)
      addMessage({
        prompt: pendingPrompt,
        response: streamingResponse,
        cancelled: true,
      });
    setIsLoadingSummary(false);
    setIsLoadingAnomalies(false);
    setLoadingCustom(false);
    setStreaming("");
    setIsLoadingSuggestions(false);
  };

  const isBusy = isLoadingSummary || isLoadingAnomalies || isLoadingCustom;
  const hasReport =
    !!summaryResult || !!anomaliesResult || customHistory.length > 0;
  const errorDot = (
    <span className="bg-danger size-1.5 rounded-full" title="Error" />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line flex h-12 shrink-0 items-center justify-between gap-2 border-b pr-11 pl-3">
        <Tabs
          label="AI analysis"
          idPrefix="ai"
          singlePanel
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: "summary",
              label: "Summary",
              icon: <ScanText aria-hidden="true" />,
              badge: effectiveSummaryError && errorDot,
            },
            {
              id: "anomalies",
              label: "Anomalies",
              icon: <TriangleAlert aria-hidden="true" />,
              badge: effectiveAnomaliesError && errorDot,
            },
            {
              id: "custom",
              label: "Chat",
              icon: <MessageSquareText aria-hidden="true" />,
            },
          ]}
        />
        {hasReport && (
          <IconButton
            label="Export report as Markdown"
            onClick={handleExportReport}
          >
            <Download aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {isBusy && (
        <div className="border-line text-muted flex shrink-0 items-center justify-between gap-2 border-b py-1.5 pr-3 pl-4 text-xs">
          <span className="flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Waiting for the model
          </span>
          <Button
            size="sm"
            icon={<Square aria-hidden="true" />}
            onClick={stopAll}
          >
            Stop analysis
          </Button>
        </div>
      )}

      <div
        id="ai-panel"
        role="tabpanel"
        aria-labelledby={`ai-tab-${activeTab}`}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col"
      >
        {!ai.ready && !hasReport ? (
          <Panel>
            <Empty
              icon={MessageSquareText}
              title="Connect a model to analyze this file"
              action={connectAction}
            >
              Use an API key from OpenAI, Anthropic, Google, Mistral or another
              provider, or a model running on your computer. Nothing is sent
              before you ask for an analysis.
            </Empty>
          </Panel>
        ) : activeTab === "summary" ? (
          <Panel>
            {effectiveSummaryError && (
              <Notice tone="danger" title="Error generating summary">
                {effectiveSummaryError}
              </Notice>
            )}
            {summaryResult ? (
              <>
                <section>
                  <h3 className="text-ui mb-1 font-semibold">
                    Dataset Description
                  </h3>
                  <MarkdownRenderer content={summaryResult.summary} />
                </section>
                {summaryResult.keyInsights?.length > 0 && (
                  <section>
                    <h3 className="text-ui mb-1.5 font-semibold">
                      Key Insights
                    </h3>
                    <ul className="marker:text-accent list-disc space-y-1.5 pl-4">
                      {summaryResult.keyInsights.map((insight, i) => (
                        <li key={`insight-${i}`}>
                          <MarkdownRenderer content={insight} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {summaryResult.dataQuality && (
                  <section>
                    <h3 className="text-ui mb-1 font-semibold">Data Quality</h3>
                    <MarkdownRenderer content={summaryResult.dataQuality} />
                  </section>
                )}
                <Button
                  className="self-start"
                  onClick={handleGenerateSummary}
                  disabled={disabled || isLoadingSummary}
                  loading={isLoadingSummary}
                  icon={<RefreshCw aria-hidden="true" />}
                >
                  Regenerate Analysis
                </Button>
              </>
            ) : isLoadingSummary || analyzing ? (
              <Skeleton />
            ) : (
              <Empty
                icon={ScanText}
                title="What is in this file"
                action={
                  <Button
                    variant="primary"
                    onClick={handleGenerateSummary}
                    disabled={disabled || !ai.ready}
                  >
                    Generate Summary
                  </Button>
                }
              >
                The model describes the data, points out the main findings, and
                comments on its quality.
              </Empty>
            )}
          </Panel>
        ) : activeTab === "anomalies" ? (
          <Panel>
            {effectiveAnomaliesError && (
              <Notice tone="danger" title="Error detecting anomalies">
                {effectiveAnomaliesError}
              </Notice>
            )}
            {anomaliesResult ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-ui pt-1.5 text-pretty">
                    {anomaliesResult.length === 0
                      ? "No anomalies detected"
                      : `${anomaliesResult.length} anomal${anomaliesResult.length > 1 ? "ies" : "y"} detected`}
                    <span className="text-muted">
                      {data.rowCount > ANOMALY_SAMPLE_ROWS
                        ? ` in the first ${ANOMALY_SAMPLE_ROWS} of ${data.rowCount} rows`
                        : ` in ${data.rowCount} rows`}
                    </span>
                  </p>
                  <Button
                    onClick={handleDetectAnomalies}
                    disabled={disabled || isLoadingAnomalies}
                    loading={isLoadingAnomalies}
                    icon={<RefreshCw aria-hidden="true" />}
                  >
                    Run Again
                  </Button>
                </div>
                {anomaliesResult.length > 0 && (
                  <ol
                    aria-label="Detected anomalies"
                    className="divide-line border-line divide-y border-y"
                  >
                    {anomaliesResult.map((anomaly, i) => {
                      const { label, tone } = SEVERITY[anomaly.severity];
                      return (
                        <li
                          key={`anomaly-${i}`}
                          className="anomaly-card bg-background text-ui py-3"
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="text-muted shrink-0 tabular-nums">
                              Row {anomaly.row}
                            </span>
                            <h4 className="min-w-0 flex-1 font-medium wrap-anywhere">
                              {anomaly.column}
                            </h4>
                            <Badge tone={tone} className="anomaly-severity">
                              {label}
                            </Badge>
                          </div>
                          <p className="mt-1 max-w-prose text-pretty wrap-anywhere">
                            {anomaly.issue}
                          </p>
                          <dl className="mt-1.5 flex items-baseline gap-1.5 text-xs">
                            <dt className="text-muted">Value:</dt>
                            <dd className="bg-selected min-w-0 rounded px-1.5 py-0.5 wrap-anywhere tabular-nums">
                              {anomaly.value || "(empty)"}
                            </dd>
                          </dl>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </>
            ) : isLoadingAnomalies || analyzing ? (
              <Skeleton />
            ) : (
              <Empty
                icon={TriangleAlert}
                title="Values that look wrong"
                action={
                  <Button
                    variant="primary"
                    onClick={handleDetectAnomalies}
                    disabled={disabled || !ai.ready}
                  >
                    Detect Anomalies
                  </Button>
                }
              >
                The model checks the first {ANOMALY_SAMPLE_ROWS} rows, with
                column statistics of the whole file as context. Rows beyond them
                are not inspected one by one.
              </Empty>
            )}
          </Panel>
        ) : (
          <>
            <div
              ref={chatContainerRef}
              className="min-h-0 flex-1 overflow-y-auto p-4"
            >
              {customHistory.length === 0 && !isLoadingCustom ? (
                <div className="flex min-h-full flex-col justify-end gap-2">
                  {isLoadingSuggestions ? (
                    <p className="text-muted text-xs">
                      Loading suggested questions...
                    </p>
                  ) : suggestedQuestions.length > 0 ? (
                    <>
                      <p className="text-muted mb-1 text-xs">
                        Try one of these questions:
                      </p>
                      {suggestedQuestions.map((q, i) => {
                        const Icon = QUESTION_ICONS[q.category];
                        return (
                          <button
                            key={`suggestion-${i}`}
                            type="button"
                            onClick={() => setCustomPrompt(q.question)}
                            className="border-line text-ui hover:border-accent-line hover:bg-accent-soft flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-pretty transition-colors"
                          >
                            <Icon
                              className="text-accent mt-0.5 size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {q.question}
                          </button>
                        );
                      })}
                    </>
                  ) : (
                    <p className="text-ui text-muted">
                      Ask any question about your data, for example &quot;What
                      is the sales trend?&quot;
                    </p>
                  )}
                </div>
              ) : (
                <ol className="space-y-6">
                  {customHistory.map((item, i) => {
                    const isError = item.response.startsWith("[ERROR]");
                    return (
                      <li key={`history-${i}`} className="space-y-3">
                        <Question>{item.prompt}</Question>
                        {isError ? (
                          <Notice tone="danger">
                            <span className="whitespace-pre-wrap">
                              {item.response.replace(/^\[ERROR\]\s*/, "")}
                            </span>
                          </Notice>
                        ) : (
                          <div>
                            {item.response && (
                              <MarkdownRenderer content={item.response} />
                            )}
                            {item.chart && (
                              <div className="mt-3">
                                <Suspense
                                  fallback={
                                    <p className="text-muted text-xs">
                                      Loading chart…
                                    </p>
                                  }
                                >
                                  <ChartDisplay
                                    bare
                                    data={data}
                                    charts={[item.chart]}
                                  />
                                </Suspense>
                              </div>
                            )}
                            {item.cancelled && (
                              <p className="text-muted mt-1 text-xs">
                                Cancelled — this answer was stopped before it
                                finished.
                              </p>
                            )}
                            {item.truncated && (
                              <p className="text-warning mt-1 text-xs">
                                Incomplete — the model stopped before the end of
                                this answer. Ask it to continue, or ask a
                                narrower question.
                              </p>
                            )}
                            {item.response && (
                              <IconButton
                                label="Copy answer to clipboard"
                                className="mt-1 -ml-2"
                                onClick={() =>
                                  void handleCopy(item.response, i)
                                }
                              >
                                {copiedIndex === i ? (
                                  <Check
                                    className="text-success"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Copy aria-hidden="true" />
                                )}
                              </IconButton>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {isLoadingCustom && (
                    <li className="space-y-3">
                      {pendingPrompt && <Question>{pendingPrompt}</Question>}
                      {streamingResponse ? (
                        <MarkdownRenderer
                          content={streamingResponse}
                          isStreaming
                        />
                      ) : (
                        <p className="text-ui text-muted animate-pulse">
                          Analyzing...
                        </p>
                      )}
                    </li>
                  )}
                </ol>
              )}
            </div>

            <div className="shrink-0 px-3 pb-3">
              {error && (
                <Notice tone="danger" className="mb-2">
                  {error}
                </Notice>
              )}
              <form
                className="border-line-strong bg-panel focus-within:border-accent rounded-xl border transition-colors"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCustomAnalysis();
                }}
              >
                <label htmlFor="custom-query-input" className="sr-only">
                  Ask a question about your data
                </label>
                <textarea
                  id="custom-query-input"
                  rows={2}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter also validates a word being composed (Japanese, Chinese…)
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void handleCustomAnalysis();
                    }
                  }}
                  placeholder="Ask a question about your data..."
                  aria-describedby={ai.ready ? "chat-disclosure" : undefined}
                  className="text-ui placeholder:text-faint block field-sizing-content max-h-40 min-h-14 w-full resize-none bg-transparent px-3 pt-2.5 outline-none disabled:opacity-50"
                  disabled={disabled || isLoadingCustom || !ai.ready}
                />
                <div className="flex items-center justify-between gap-2 p-1.5 pl-3">
                  <Checkbox
                    className="text-muted items-center text-xs [&_input]:mt-0"
                    checked={sendRows}
                    disabled={isLoadingCustom}
                    aria-describedby="chat-rows-hint"
                    onChange={(e) => {
                      setSendRows(e.target.checked);
                      saveSendChatRows(e.target.checked);
                    }}
                  >
                    Send rows with my questions
                  </Checkbox>
                  <div className="flex items-center gap-1">
                    {customHistory.length > 0 && !isLoadingCustom && (
                      <IconButton
                        variant="danger"
                        label="Clear chat history"
                        onClick={() => {
                          requests.cancel("chat");
                          clearChat();
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </IconButton>
                    )}
                    <IconButton
                      type="submit"
                      variant="primary"
                      label="Send question"
                      disabled={
                        disabled ||
                        isLoadingCustom ||
                        !customPrompt.trim() ||
                        !ai.ready
                      }
                    >
                      <ArrowUp aria-hidden="true" />
                    </IconButton>
                  </div>
                </div>
              </form>
              {ai.ready && (
                <div className="text-muted mt-2 space-y-1 px-1 text-[11px] leading-4">
                  <p id="chat-disclosure">
                    Sent to{" "}
                    {apiSettings?.customEndpoint
                      ? "your custom endpoint"
                      : (apiSettings?.providerName ?? "your AI provider")}{" "}
                    with each question: a summary of the file (statistics,
                    totals, example values and its first 5 rows)
                    {sendRows &&
                      (chatRowCount < data.rowCount
                        ? `, the first ${chatRowCount} of its ${data.rowCount} rows`
                        : `, all its rows (${data.rowCount})`)}
                    , and your recent questions and answers.
                  </p>
                  <p id="chat-rows-hint">
                    Totals, averages and counts do not need the rows; questions
                    about one row or value do.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Scrolling content of a tab. */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      {children}
    </div>
  );
}

function Empty({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-4">
      <Icon
        className="text-accent size-6"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <div className="max-w-prose">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-ui text-muted mt-1 text-pretty">{children}</p>
      </div>
      {action}
    </div>
  );
}

function Question({ children }: { children: ReactNode }) {
  return (
    <p className="bg-accent-soft text-ui ml-auto w-fit max-w-[85%] rounded-xl px-3 py-2 wrap-anywhere whitespace-pre-wrap">
      {children}
    </p>
  );
}

/** Lines standing for the text to come. */
function Skeleton() {
  return (
    <div role="status" className="animate-pulse space-y-2.5">
      <span className="sr-only">Analysis in progress</span>
      {["w-1/3", "w-full", "w-11/12", "w-3/5", "w-1/4", "w-full", "w-4/5"].map(
        (width, i) => (
          <div key={i} className={`bg-selected h-3 rounded ${width}`} />
        ),
      )}
    </div>
  );
}
