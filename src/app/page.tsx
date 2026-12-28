"use client";

import { useState, useEffect, useCallback, useRef, lazy } from "react";
import { toast } from "sonner";
import { FullscreenCard } from "./_components/FullscreenCard";
import { APIKeyButton } from "~/app/_components/APIKeySettings";
import { ClientOnly } from "./_components/ClientOnly";
import { LandingPage } from "./_components/landing/LandingPage";
import { ShareMenu } from "./_components/ShareMenu";
import { DataView } from "./_components/workspace/DataView";
import { Workspace } from "./_components/workspace/Workspace";

// Lazy-load heavy components to reduce initial bundle size
const ChartsView = lazy(() =>
  import("./_components/workspace/ChartsView").then((m) => ({
    default: m.ChartsView,
  })),
);
const AIAnalysis = lazy(() =>
  import("~/app/_components/AIAnalysis").then((m) => ({
    default: m.AIAnalysis,
  })),
);
const CSVCompare = lazy(() =>
  import("~/app/_components/CSVCompare").then((m) => ({
    default: m.CSVCompare,
  })),
);
import {
  type CSVData,
  type CSVSettings,
  DEFAULT_CSV_SETTINGS,
  generateDataSummary as generateCSVSummary,
} from "~/lib/csv-parser";
import {
  type ChartSuggestion,
  type DataSummaryResult,
  type AnomalyResult,
  generateDataSummary,
  detectAnomalies,
  generateChartSuggestions,
  repairChartSuggestion,
} from "~/lib/ai-service";
import {
  loadApiSettings,
  onSettingsClearedElsewhere,
  type StoredSettings,
} from "~/lib/storage";
import {
  chatWithPendingAnswer,
  clearChatStore,
  getChatStore,
  restoreChatHistory,
  useChatIsLoading,
} from "~/lib/chat-store";
import { NO_USABLE_CHART } from "~/lib/chart-validation";
import { useRequestScope } from "~/lib/use-request-scope";
import { useAIConfig } from "~/lib/use-ai-config";
import type { ImportSource } from "~/lib/data-tasks";
import {
  hasSharedAnalysis,
  openAnalysisFile,
  openAnalysisLink,
  type SharedAnalysis,
} from "~/lib/share";

export default function HomePage() {
  const [sourceVersion, setSourceVersion] = useState(0);
  const [source, setSource] = useState<ImportSource>();
  const [dataVersion, setDataVersion] = useState(0);
  const [isTransforming, setIsTransforming] = useState(false);
  const [csvData, setCsvData] = useState<CSVData | null>(null);
  const [currentFileName, setCurrentFileName] = useState<string | undefined>(
    undefined,
  );
  const [csvSettings, setCsvSettings] =
    useState<CSVSettings>(DEFAULT_CSV_SETTINGS);
  const [apiSettings, setApiSettings] = useState<StoredSettings | null>(null);
  const [generatedCharts, setGeneratedCharts] = useState<ChartSuggestion[]>([]);
  // Every suggestion, the deselected ones included
  const suggestionsRef = useRef<ChartSuggestion[]>([]);
  const handleCharts = useCallback(
    (selected: ChartSuggestion[], all: ChartSuggestion[]) => {
      suggestionsRef.current = all;
      setGeneratedCharts(selected);
    },
    [],
  );
  const [workingData, setWorkingData] = useState<CSVData | null>(null);

  // Parallel Analysis State
  const [isAnalyzingAll, setIsAnalyzingAll] = useState(false);
  const [analysisResults, setAnalysisResults] = useState<{
    summary: DataSummaryResult | null;
    anomalies: AnomalyResult[] | null;
    charts: ChartSuggestion[] | null;
    /** Ids of the charts that were selected, when `charts` comes back from an undo. */
    selectedCharts?: string[];
  }>({
    summary: null,
    anomalies: null,
    charts: null,
  });
  const [chartGenerationError, setChartGenerationError] = useState<
    string | null
  >(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [anomaliesError, setAnomaliesError] = useState<string | null>(null);
  const chartsRootRef = useRef<HTMLDivElement>(null);
  // A complete analysis would replace results while a chat answer streams
  const isChatStreaming = useChatIsLoading();

  // The key is decrypted asynchronously (see storage.ts)
  useEffect(() => {
    let cancelled = false;
    loadApiSettings()
      .then((settings) => {
        if (!cancelled && settings) setApiSettings(settings);
      })
      .catch((error: unknown) => {
        console.error("Failed to load AI settings:", error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // "Clear" in another tab: this one must not go on calling the provider
  useEffect(
    () =>
      onSettingsClearedElsewhere(() => {
        setApiSettings(null);
        toast.info("API settings cleared", {
          description:
            "They were cleared in another tab, so this one stopped using them too.",
        });
      }),
    [],
  );

  // Data used for analysis — transformed data if available, otherwise raw
  const effectiveData = workingData ?? csvData;
  // In-flight requests are cancelled when the data or the AI settings change;
  // results are kept unless the data itself changed (see resetAnalysis)
  const requests = useRequestScope(effectiveData, apiSettings);
  const [repairedCharts, setRepairedCharts] = useState<
    Record<string, ChartSuggestion>
  >({});

  /** Forget every AI result: they describe data that is no longer analysed. */
  const resetAnalysis = useCallback(() => {
    requests.cancelAll();
    setIsAnalyzingAll(false);
    suggestionsRef.current = [];
    setGeneratedCharts([]);
    setRepairedCharts({});
    setAnalysisResults({ summary: null, anomalies: null, charts: null });
    setSummaryError(null);
    setAnomaliesError(null);
    setChartGenerationError(null);
    clearChatStore();
    setDataVersion((v) => v + 1);
    toast.dismiss("analysis-toast");
  }, [requests]);

  const hasAnalysisResults = () => {
    const chat = getChatStore();
    return (
      !!analysisResults.summary ||
      !!analysisResults.anomalies ||
      suggestionsRef.current.length > 0 ||
      chat.history.length > 0 ||
      // The first answer is not in the history until it is complete
      chat.isLoading
    );
  };

  // Results set aside by a filter or a hidden column, by the content they
  // describe: undoing the change brings them back instead of paying for them again.
  const setAsideRef = useRef(
    new Map<
      string,
      {
        results: typeof analysisResults;
        history: ReturnType<typeof getChatStore>["history"];
      }
    >(),
  );
  const swapResults = (from: string, to: string) => {
    const kept = setAsideRef.current;
    const hadResults = hasAnalysisResults();
    if (hadResults)
      kept.set(from, {
        results: {
          ...analysisResults,
          charts: suggestionsRef.current,
          selectedCharts: generatedCharts.map((chart) => chart.id),
        },
        history: chatWithPendingAnswer(),
      });
    else kept.delete(from);
    const { activeTab } = getChatStore();
    resetAnalysis();
    const previous = kept.get(to);
    if (previous) {
      setAnalysisResults(previous.results);
      // An undo applies a moment after the click: the tab opened since stays open
      restoreChatHistory(previous.history, activeTab);
    } else if (hadResults)
      toast.info("AI results set aside", {
        description:
          "They describe the data before this change. Undo it to get them back.",
      });
  };

  // Results live in memory only: ask before a reload or a closed tab drops them
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (
        isAnalyzingAll ||
        hasAnalysisResults() ||
        setAsideRef.current.size > 0
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  });

  // Filters and hidden columns change what the AI saw; a sort alone does not
  const [transformKey, setTransformKey] = useState("");
  const handleTransformed = useCallback(
    (next: CSVData | null, contentKey: string) => {
      setWorkingData((previous) => (previous === next ? previous : next));
      setTransformKey(contentKey);
    },
    [],
  );
  const appliedTransformKey = useRef(transformKey);
  useEffect(() => {
    const previousKey = appliedTransformKey.current;
    if (previousKey === transformKey) return;
    appliedTransformKey.current = transformKey;
    swapResults(previousKey, transformKey);
  });

  const handleClearFile = () => {
    dropSharedLink();
    setAsideRef.current.clear();
    resetAnalysis();
    setSource(undefined);
    setCsvData(null);
    setCurrentFileName(undefined);
    setWorkingData(null);
    toast.info("File Cleared", {
      description: "Ready to upload a new file",
    });
  };

  const confirmLosingResults = (question: string) =>
    (!hasAnalysisResults() && setAsideRef.current.size === 0) ||
    window.confirm(
      `${question} Your AI analysis, charts and chat will be lost.`,
    );

  /** The address holds a shared analysis: it goes away with it. */
  const dropSharedLink = () => {
    if (hasSharedAnalysis(window.location.hash))
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
  };

  const getSharedAnalysis = (): SharedAnalysis => ({
    fileName: currentFileName ?? "analysis",
    data: effectiveData!,
    summary: analysisResults.summary,
    anomalies: analysisResults.anomalies,
    charts: suggestionsRef.current,
    selectedCharts: generatedCharts.map((chart) => chart.id),
    chat: chatWithPendingAnswer(),
  });

  const showSharedAnalysis = (shared: SharedAnalysis) => {
    setAsideRef.current.clear();
    resetAnalysis();
    setSource(undefined);
    setSourceVersion((v) => v + 1);
    setWorkingData(null);
    // The filters start again: without this, their change would set aside
    // the results that are being opened
    setTransformKey("");
    appliedTransformKey.current = "";
    setCsvData(shared.data);
    setCurrentFileName(shared.fileName);
    setAnalysisResults({
      summary: shared.summary,
      anomalies: shared.anomalies,
      charts: shared.charts,
      selectedCharts: shared.selectedCharts,
    });
    restoreChatHistory(shared.chat, shared.summary ? "summary" : "custom");
    toast.success("Analysis opened", {
      description: `${shared.fileName}, ${shared.data.rowCount} rows`,
    });
  };

  const handleOpenAnalysis = async (opening: Promise<SharedAnalysis>) => {
    try {
      showSharedAnalysis(await opening);
    } catch (error) {
      dropSharedLink();
      toast.error("Unable to open this analysis", {
        description: error instanceof Error ? error.message : undefined,
        duration: 10_000,
        id: "open-analysis",
      });
    }
  };

  // A shared link: opened with the page, or pasted in a tab already on it
  const openLinkRef = useRef<() => void>(() => {});
  openLinkRef.current = () => {
    if (hasSharedAnalysis(window.location.hash))
      void handleOpenAnalysis(openAnalysisLink(window.location.hash));
  };
  useEffect(() => {
    openLinkRef.current();
    const onHashChange = () => {
      if (!hasSharedAnalysis(window.location.hash)) return;
      if (confirmLosingResultsRef.current("Open the shared analysis?"))
        openLinkRef.current();
      else dropSharedLink();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const handleBack = () => {
    if (confirmLosingResults("Load a different file?")) handleClearFile();
  };

  const confirmLosingResultsRef = useRef(confirmLosingResults);
  confirmLosingResultsRef.current = confirmLosingResults;

  /** False when the user prefers to keep the results they have. */
  const handleReimport = (...loaded: Parameters<typeof handleDataLoaded>) => {
    if (!confirmLosingResults("Read the file again?")) return false;
    handleDataLoaded(...loaded);
    return true;
  };

  const handleDataLoaded = (
    data: CSVData,
    fileName: string,
    imported?: ImportSource,
  ) => {
    dropSharedLink();
    setAsideRef.current.clear();
    resetAnalysis();
    setSource(imported);
    if (imported) setCsvSettings(imported.settings);
    setSourceVersion((v) => v + 1);
    setCsvData(data);
    setCurrentFileName(fileName);
    setWorkingData(null);
    toast.success("Data Loaded", {
      description: `${fileName} loaded with ${data.rows.length} rows`,
    });
  };

  const ai = useAIConfig(apiSettings);
  const hasValidConfig = ai.ready;

  const handleRunAllAnalysis = async () => {
    const analysisData = effectiveData ?? csvData;
    if (!analysisData || !hasValidConfig) return;

    const signal = requests.start("all");
    setIsAnalyzingAll(true);
    // The previous results stay until new ones replace them: a cancelled or
    // failed run must not cost the ones already paid for
    setSummaryError(null);
    setAnomaliesError(null);
    setChartGenerationError(null);

    const config = ai.configFor(signal)!;

    const csvSummary = generateCSVSummary(analysisData);

    const summaryPromise = generateDataSummary(config, csvSummary)
      .then((summary) => {
        if (signal.aborted) return null;
        setSummaryError(null);
        setAnalysisResults((prev) => ({ ...prev, summary }));
        return summary;
      })
      .catch((error: unknown) => {
        if (signal.aborted) return null;
        let errorMessage = "Unable to generate summary. Please try again.";
        if (
          error instanceof Error &&
          error.message &&
          error.message.trim() !== ""
        ) {
          errorMessage = error.message;
        } else if (typeof error === "string" && error.trim() !== "") {
          errorMessage = error;
        }

        toast.error("Summary Failed", {
          description: errorMessage,
          id: "summary-error",
        });
        setSummaryError(errorMessage);
        return null;
      });

    const anomaliesPromise = detectAnomalies(config, csvSummary, analysisData)
      .then((anomalies) => {
        if (signal.aborted) return null;
        setAnomaliesError(null);
        setAnalysisResults((prev) => ({ ...prev, anomalies }));
        return anomalies;
      })
      .catch((error: unknown) => {
        if (signal.aborted) return null;
        let errorMessage = "Unable to detect anomalies. Please try again.";
        if (
          error instanceof Error &&
          error.message &&
          error.message.trim() !== ""
        ) {
          errorMessage = error.message;
        } else if (typeof error === "string" && error.trim() !== "") {
          errorMessage = error;
        }

        toast.error("Anomalies Failed", {
          description: errorMessage,
          id: "anomalies-error",
        });
        setAnomaliesError(errorMessage);
        return null;
      });

    const chartsPromise = generateChartSuggestions(
      config,
      csvSummary,
      analysisData.headers,
    )
      .then((charts) => {
        if (signal.aborted) return null;
        // Nothing to replace the charts on screen with: they stay
        if (charts.length === 0 && suggestionsRef.current.length > 0)
          throw new Error(NO_USABLE_CHART);
        setChartGenerationError(null);
        setAnalysisResults((prev) => ({
          ...prev,
          charts,
          selectedCharts: undefined,
        }));
        if (charts && charts.length > 0) {
          const validCharts = charts.filter((chart) => {
            const hasValidX = analysisData.headers.includes(chart.xAxis);
            const hasValidY = analysisData.headers.includes(chart.yAxis);
            return hasValidX && hasValidY;
          });
          setGeneratedCharts(validCharts);
        }
        return charts;
      })
      .catch((error: unknown) => {
        if (signal.aborted) return null;
        let errorMessage = "Unable to generate charts. Please try again.";
        if (
          error instanceof Error &&
          error.message &&
          error.message.trim() !== ""
        ) {
          errorMessage = error.message;
        } else if (typeof error === "string" && error.trim() !== "") {
          errorMessage = error;
        }

        toast.error("Chart Generation Failed", {
          description: errorMessage,
          id: "charts-error",
        });
        setChartGenerationError(errorMessage);
        return null;
      });

    const completed = await Promise.all([
      summaryPromise,
      anomaliesPromise,
      chartsPromise,
    ]);
    if (signal.aborted) {
      // Cancelled (settings changed, Cancel clicked): unless a newer run owns the spinner
      if (requests.isLatest("all", signal)) {
        setIsAnalyzingAll(false);
      }
      return;
    }
    setIsAnalyzingAll(false);

    toast[completed.every((result) => result !== null) ? "success" : "warning"](
      "Analysis Complete",
      {
        description: completed.every((result) => result !== null)
          ? "Your analysis is ready."
          : "Some analyses failed. Retry them one by one.",
        id: "analysis-toast",
      },
    );
  };

  const handleGlobalPDFExport = async () => {
    if (!csvData) return;
    try {
      const { exportToPDF, captureChartImages, PDF_UNSUPPORTED_WARNING } =
        await import("~/lib/pdf-export");
      const chatStore = getChatStore();
      // Capture chart images from the DOM if charts are rendered
      const chartImages =
        generatedCharts.length > 0 && chartsRootRef.current
          ? await captureChartImages(generatedCharts, chartsRootRef.current)
          : undefined;
      const report = await exportToPDF({
        fileName: currentFileName ?? "analysis",
        data: effectiveData ?? csvData,
        summary: analysisResults.summary,
        anomalies: analysisResults.anomalies,
        chatHistory: chatStore.history,
        charts: generatedCharts.length > 0 ? generatedCharts : undefined,
        chartImages,
      });
      toast.success("PDF report exported");
      if (report.unsupportedCharacters) toast.warning(PDF_UNSUPPORTED_WARNING);
    } catch (e) {
      console.error("PDF export failed:", e);
      toast.error("PDF export failed");
    }
  };

  const handleRegenerateChart = async (failedChart: ChartSuggestion) => {
    if (!csvData || !ai.ready) return;

    const signal = requests.start(`repair-${failedChart.id}`);
    const config = ai.configFor(signal)!;

    try {
      const repairedChart = await repairChartSuggestion(
        config,
        failedChart,
        (effectiveData ?? csvData).headers,
        "Failed to render chart with current configuration",
      );

      if (signal.aborted) return;
      if (repairedChart) {
        setGeneratedCharts((prev) =>
          prev.map((c) => (c.id === failedChart.id ? repairedChart : c)),
        );
        // Also replace it in the suggestion list, which drives the displayed charts
        setRepairedCharts((prev) => ({
          ...prev,
          [failedChart.id]: repairedChart,
        }));
        toast.success("Chart Regenerated", {
          description: "The chart has been successfully fixed!",
          id: "regenerate-chart-toast",
        });
      } else {
        toast.error("Regeneration Failed", {
          description: "Could not repair this chart automatically.",
          id: "regenerate-chart-toast",
        });
      }
    } catch (error) {
      if (signal.aborted) return;
      const message =
        error instanceof Error ? error.message : "Failed to regenerate chart";
      toast.error("Regeneration Error", {
        description: message,
        id: "regenerate-chart-toast",
      });
    }
  };

  // Rendered on the server too, so it is in the exported HTML
  if (!csvData)
    return (
      <LandingPage
        csvSettings={csvSettings}
        apiSettings={apiSettings}
        onApiSettingsChange={setApiSettings}
        onClearFile={handleClearFile}
        onDataLoaded={handleDataLoaded}
        onOpenAnalysis={(file) =>
          void handleOpenAnalysis(openAnalysisFile(file))
        }
      />
    );

  const data = effectiveData ?? csvData;
  const aiDisabled = isAnalyzingAll || isTransforming || !data.rowCount;
  const connectAction = (
    <APIKeyButton
      callToAction
      onSettingsChange={setApiSettings}
      currentSettings={apiSettings}
    />
  );

  return (
    <ClientOnly>
      <Workspace
        fileName={currentFileName}
        rowCount={csvData.rowCount}
        columnCount={csvData.headers.length}
        chartCount={generatedCharts.length}
        onBack={handleBack}
        share={
          <ShareMenu
            getAnalysis={getSharedAnalysis}
            onExportPDF={() => void handleGlobalPDFExport()}
            disabled={isTransforming}
          />
        }
        run={{
          running: isAnalyzingAll,
          disabled: aiDisabled || isChatStreaming || !hasValidConfig,
          hint: !hasValidConfig
            ? "Configure your API settings first"
            : isChatStreaming
              ? "Wait for the chat answer to finish"
              : "Run the summary, the anomalies and the charts at once",
          onStart: () => void handleRunAllAnalysis(),
          onCancel: () => {
            requests.cancelAll();
            setIsAnalyzingAll(false);
          },
        }}
        settings={
          <APIKeyButton
            onSettingsChange={setApiSettings}
            currentSettings={apiSettings}
          />
        }
        data={
          <DataView
            original={csvData}
            data={data}
            version={sourceVersion}
            source={source}
            csvSettings={csvSettings}
            onReimport={handleReimport}
            onTransformed={handleTransformed}
            onPendingChange={setIsTransforming}
          />
        }
        charts={
          <ChartsView
            version={dataVersion}
            data={data}
            apiSettings={apiSettings}
            charts={generatedCharts}
            chartsRef={chartsRootRef}
            fileName={currentFileName}
            onRegenerate={hasValidConfig ? handleRegenerateChart : undefined}
            onChartsGenerated={handleCharts}
            externalSuggestions={analysisResults.charts}
            externalSelection={analysisResults.selectedCharts}
            externalError={chartGenerationError}
            onErrorChange={setChartGenerationError}
            repairedCharts={repairedCharts}
            analyzing={isAnalyzingAll}
            disabled={aiDisabled}
            connectAction={connectAction}
          />
        }
        compare={
          <FullscreenCard className="min-h-0 flex-1 overflow-y-auto">
            <CSVCompare
              key={sourceVersion}
              primaryData={csvData}
              primaryFileName={currentFileName}
              csvSettings={csvSettings}
            />
          </FullscreenCard>
        }
        ai={
          <FullscreenCard className="min-h-0 flex-1">
            <AIAnalysis
              key={dataVersion}
              data={data}
              apiSettings={apiSettings}
              onSummaryChange={(summary, error) => {
                setAnalysisResults((prev) => ({ ...prev, summary }));
                setSummaryError(error);
              }}
              onAnomaliesChange={(anomalies, error) => {
                setAnalysisResults((prev) => ({ ...prev, anomalies }));
                setAnomaliesError(error);
              }}
              externalSummary={analysisResults.summary}
              externalAnomalies={analysisResults.anomalies}
              externalSummaryError={summaryError}
              externalAnomaliesError={anomaliesError}
              analyzing={isAnalyzingAll}
              disabled={aiDisabled}
              connectAction={connectAction}
            />
          </FullscreenCard>
        }
      />
    </ClientOnly>
  );
}
