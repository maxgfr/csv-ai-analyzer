"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ChartArea,
  ChartColumn,
  ChartLine,
  ChartPie,
  ChartScatter,
  Check,
  type LucideIcon,
  Pencil,
  Plus,
  RefreshCw,
  Square,
  X,
} from "lucide-react";
import { useRequestScope } from "~/lib/use-request-scope";
import { useAIConfig } from "~/lib/use-ai-config";
import { NO_USABLE_CHART, validateChart } from "~/lib/chart-validation";
import { type CSVData, generateDataSummary } from "~/lib/csv-parser";
import {
  generateChartSuggestions,
  generateCustomChart,
  type ChartSuggestion,
  type AIServiceConfig,
  type ChartType,
  type AggregationType,
} from "~/lib/ai-service";
import type { StoredSettings } from "~/lib/storage";
import { Button, IconButton } from "./ui/Button";
import { Field, Input, Select } from "./ui/Field";
import { Notice } from "./ui/Notice";
import { cx } from "./ui/cx";

interface ChartSuggestionsProps {
  data: CSVData;
  apiSettings: StoredSettings | null;
  /** The displayed charts, and every suggestion they were picked from. */
  onChartsGenerated: (
    charts: ChartSuggestion[],
    suggestions: ChartSuggestion[],
  ) => void;
  externalSuggestions?: ChartSuggestion[] | null;
  /** Ids to select among `externalSuggestions`; every valid one when omitted. */
  externalSelection?: string[];
  externalError?: string | null;
  /** Called to clear the parent's error when a new generation starts. */
  onErrorChange?: (error: string | null) => void;
  /** Charts fixed by "Regenerate with AI", by id: they replace the broken ones. */
  repairedCharts?: Record<string, ChartSuggestion>;
  disabled?: boolean;
  /** The complete analysis started from the top bar is running. */
  analyzing?: boolean;
  /** Button that opens the AI settings, shown while no model is set. */
  connectAction?: ReactNode;
}

const CHART_ICONS: Record<string, LucideIcon> = {
  bar: ChartColumn,
  line: ChartLine,
  pie: ChartPie,
  scatter: ChartScatter,
  area: ChartArea,
};

const CHART_TYPES: { id: ChartType; name: string }[] = [
  { id: "bar", name: "Bar Chart" },
  { id: "line", name: "Line Chart" },
  { id: "pie", name: "Pie Chart" },
  { id: "scatter", name: "Scatter Plot" },
  { id: "area", name: "Area Chart" },
];

const AGGREGATION_TYPES: {
  id: AggregationType;
  name: string;
  description: string;
}[] = [
  { id: "none", name: "None", description: "Raw values" },
  { id: "sum", name: "Sum", description: "Total" },
  { id: "avg", name: "Average", description: "Mean value" },
  { id: "count", name: "Count", description: "Number of items" },
  { id: "min", name: "Min", description: "Minimum value" },
  { id: "max", name: "Max", description: "Maximum value" },
];

interface ManualChartConfig {
  type: ChartType;
  title: string;
  xColumn: string;
  yColumn: string;
  aggregation: AggregationType;
}

export function ChartSuggestions({
  data,
  apiSettings,
  onChartsGenerated,
  externalSuggestions,
  externalSelection,
  externalError,
  onErrorChange,
  repairedCharts,
  disabled = false,
  analyzing = false,
  connectAction,
}: ChartSuggestionsProps) {
  const requests = useRequestScope(data, apiSettings);
  const [isLoading, setIsLoading] = useState(false);
  const [isCustomLoading, setIsCustomLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<ChartSuggestion[]>([]);
  const [selectedCharts, setSelectedCharts] = useState<Set<string>>(new Set());
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [showManualCreate, setShowManualCreate] = useState(false);
  const [manualConfig, setManualConfig] = useState<ManualChartConfig>({
    type: "bar",
    title: "",
    xColumn: "",
    yColumn: "",
    aggregation: "sum",
  });

  useEffect(
    () => () => {
      toast.dismiss("chart-gen-toast");
      toast.dismiss("custom-chart-toast");
    },
    [requests],
  );

  useEffect(() => {
    if (disabled) {
      requests.cancelAll();
      setIsLoading(false);
      setIsCustomLoading(false);
    }
  }, [disabled, requests]);

  // A new dataset remounts this component (keyed by the parent); a sorted
  // view of the same data keeps the suggestions.

  // A repaired chart replaces the broken one, so re-selecting does not bring it back
  useEffect(() => {
    if (!repairedCharts) return;
    setSuggestions((prev) =>
      prev.some((c) => repairedCharts[c.id] && repairedCharts[c.id] !== c)
        ? prev.map((c) => repairedCharts[c.id] ?? c)
        : prev,
    );
  }, [repairedCharts]);

  // Sync with external suggestions, once per list: a sort renews data.headers and
  // must not select everything again or drop the charts added since
  const syncedSuggestions = useRef<ChartSuggestion[] | null>(null);
  useEffect(() => {
    if (
      externalSuggestions &&
      syncedSuggestions.current !== externalSuggestions
    ) {
      syncedSuggestions.current = externalSuggestions;
      setSuggestions(externalSuggestions);
      if (externalSelection) {
        setSelectedCharts(new Set(externalSelection));
        return;
      }
      // Auto-select ALL valid charts
      const validCharts = externalSuggestions.filter((chart) => {
        const hasValidX = data.headers.includes(chart.xAxis);
        const hasValidY = data.headers.includes(chart.yAxis);
        return hasValidX && hasValidY;
      });
      setSelectedCharts(new Set(validCharts.map((c) => c.id)));
    }
  }, [externalSuggestions, externalSelection, data.headers]);

  // Compute effective error: use external error (from page.tsx "Run All") if available,
  // otherwise fall back to local error (from individual button clicks)
  const effectiveError = externalError || error;

  // Auto-apply charts whenever selection or suggestions change
  useEffect(() => {
    const selected = suggestions.filter((s) => selectedCharts.has(s.id));
    onChartsGenerated(selected, suggestions);
  }, [selectedCharts, suggestions, onChartsGenerated]);

  const ai = useAIConfig(apiSettings);
  const getConfig = (action: string): AIServiceConfig | null =>
    ai.ready ? ai.configFor(requests.start(action)) : null;

  const handleGenerate = async () => {
    const config = getConfig("charts");
    if (!config) {
      setError("Please configure your API settings first");
      toast.error("Configuration Required", {
        description: "Please configure your API settings first",
      });
      return;
    }

    setIsLoading(true);
    setError(null);
    onErrorChange?.(null);

    try {
      const dataSummary = generateDataSummary(data);
      const charts = await generateChartSuggestions(
        config,
        dataSummary,
        data.headers,
      );

      // Filter out charts with invalid columns
      const validCharts = charts.filter((chart) => {
        const hasValidX = data.headers.includes(chart.xAxis);
        const hasValidY = data.headers.includes(chart.yAxis);
        return hasValidX && hasValidY;
      });

      // Nothing to replace the charts on screen with: they stay
      if (validCharts.length === 0 && suggestions.length > 0)
        throw new Error(NO_USABLE_CHART);

      setSuggestions(validCharts);
      // Auto-select all valid charts
      setSelectedCharts(new Set(validCharts.map((c) => c.id)));
      toast.success("Charts Generated", {
        description: `Created ${validCharts.length} chart suggestion${validCharts.length === 1 ? "" : "s"}`,
        id: "chart-gen-toast",
      });
    } catch (err) {
      if (config.signal?.aborted) {
        return;
      }
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Unable to generate charts. Please try again.";
      setError(errorMessage);
      console.error("Chart generation failed:", err);
      toast.error("Generation Failed", {
        description: errorMessage,
        id: "chart-gen-toast",
      });
    } finally {
      // Always clear the spinner unless a newer request owns it
      if (requests.isLatest("charts", config.signal!)) setIsLoading(false);
    }
  };

  const handleCustomChart = async () => {
    if (!customPrompt.trim()) return;

    const config = getConfig("custom");
    if (!config) {
      setError("Please configure your API settings first");
      toast.error("Configuration Required", {
        description: "Please configure your API settings first",
      });
      return;
    }

    setIsCustomLoading(true);
    setError(null);
    onErrorChange?.(null);

    try {
      const dataSummary = generateDataSummary(data);
      const chart = await generateCustomChart(
        config,
        dataSummary,
        customPrompt,
        data.headers,
      );

      if (chart) {
        // Validate columns
        const hasValidX = data.headers.includes(chart.xAxis);
        const hasValidY = data.headers.includes(chart.yAxis);

        if (hasValidX && hasValidY) {
          setSuggestions((prev) => [...prev, chart]);
          setSelectedCharts((prev) => new Set([...prev, chart.id]));
          setCustomPrompt("");
          setShowCustomInput(false);
          toast.success("Custom Chart Created", {
            description: chart.title,
            id: "custom-chart-toast",
          });
        } else {
          setError(`Invalid columns. Available: ${data.headers.join(", ")}`);
          toast.error("Invalid Columns", {
            description: "Chart uses columns not in your data",
            id: "custom-chart-toast",
          });
        }
      } else {
        const errMsg =
          "Could not generate chart from your description. Please try rephrasing your request.";
        setError(errMsg);
        toast.error("Chart Creation Failed", {
          description: errMsg,
          id: "custom-chart-toast",
        });
      }
    } catch (err) {
      if (config.signal?.aborted) {
        return;
      }
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Unable to generate custom chart. Please try again.";
      setError(errorMessage);
      console.error("Custom chart generation failed:", err);
      toast.error("Generation Error", {
        description: errorMessage,
        id: "custom-chart-toast",
      });
    } finally {
      if (requests.isLatest("custom", config.signal!))
        setIsCustomLoading(false);
    }
  };

  const toggleChart = (chartId: string) => {
    setSelectedCharts((prev) => {
      const next = new Set(prev);
      if (next.has(chartId)) {
        next.delete(chartId);
      } else {
        next.add(chartId);
      }
      return next;
    });
  };

  const removeChart = (chartId: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== chartId));
    setSelectedCharts((prev) => {
      const next = new Set(prev);
      next.delete(chartId);
      return next;
    });
  };

  const handleManualCreate = () => {
    if (!manualConfig.title.trim() || !manualConfig.xColumn) {
      setError("Please fill in all required fields");
      toast.error("Missing Fields", {
        description: "Please fill in all required fields",
      });
      return;
    }

    // For count aggregation, yColumn can be same as xColumn
    const yColumn =
      manualConfig.aggregation === "count"
        ? manualConfig.yColumn || manualConfig.xColumn
        : manualConfig.yColumn;

    if (!yColumn) {
      setError("Please select a Y column");
      toast.error("Missing Y Column", {
        description: "Please select a Y column",
      });
      return;
    }

    const newChart: ChartSuggestion = {
      id: `chart-manual-${crypto.randomUUID()}`,
      type: manualConfig.type,
      title: manualConfig.title,
      description: `${manualConfig.type} chart showing ${yColumn} by ${manualConfig.xColumn}`,
      xAxis: manualConfig.xColumn,
      yAxis: yColumn,
      aggregation: manualConfig.aggregation,
      dataConfig: {
        xColumn: manualConfig.xColumn,
        yColumn: yColumn,
      },
    };

    const validationError = validateChart(data, newChart);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);

    // Add to suggestions and select it (auto-apply via useEffect)
    setSuggestions((prev) => [...prev, newChart]);
    setSelectedCharts((prev) => new Set([...prev, newChart.id]));

    toast.success("Chart Created", {
      description: manualConfig.title,
    });

    setShowManualCreate(false);
    setManualConfig({
      type: "bar",
      title: "",
      xColumn: "",
      yColumn: "",
      aggregation: "sum",
    });
  };

  const hasSuggestions = suggestions.length > 0;
  return (
    <div className="flex flex-col">
      <div className="border-line flex flex-wrap items-center gap-1.5 border-b px-3 py-2">
        <Button
          variant={hasSuggestions ? "secondary" : "primary"}
          onClick={handleGenerate}
          disabled={disabled || isLoading || !ai.ready}
          loading={isLoading}
          icon={
            hasSuggestions ? (
              <RefreshCw aria-hidden="true" />
            ) : (
              <ChartColumn aria-hidden="true" />
            )
          }
        >
          {isLoading
            ? "Generating..."
            : hasSuggestions
              ? "Regenerate all"
              : "Generate Charts"}
        </Button>
        <Button
          variant="ghost"
          disabled={disabled || !ai.ready}
          icon={<Pencil aria-hidden="true" />}
          aria-expanded={showCustomInput}
          onClick={() => {
            setShowCustomInput(!showCustomInput);
            setShowManualCreate(false);
          }}
        >
          Describe a chart
        </Button>
        <Button
          variant="ghost"
          disabled={disabled}
          icon={<Plus aria-hidden="true" />}
          aria-expanded={showManualCreate}
          onClick={() => {
            setShowManualCreate(!showManualCreate);
            setShowCustomInput(false);
          }}
        >
          Pick columns
        </Button>
        {(isLoading || isCustomLoading) && (
          <Button
            variant="ghost"
            icon={<Square aria-hidden="true" />}
            onClick={() => {
              requests.cancelAll();
              setIsLoading(false);
              setIsCustomLoading(false);
            }}
          >
            Stop chart generation
          </Button>
        )}
        {hasSuggestions && (
          <span className="text-muted ml-auto text-xs tabular-nums">
            {selectedCharts.size} of {suggestions.length} shown
          </span>
        )}
      </div>

      {showCustomInput && (
        <form
          className="animate-appear border-line bg-panel flex flex-col gap-2 border-b px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCustomChart();
          }}
        >
          <div className="flex flex-wrap gap-2">
            <Input
              type="text"
              aria-label="Describe your chart"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="e.g., Bar chart showing sales by region..."
              className="min-w-48 flex-1"
              disabled={isCustomLoading}
            />
            <Button
              type="submit"
              variant="primary"
              disabled={isCustomLoading || !customPrompt.trim()}
              loading={isCustomLoading}
            >
              Create from description
            </Button>
          </div>
          <p className="text-muted line-clamp-2 text-xs">
            Available columns: {data.headers.join(", ")}
          </p>
        </form>
      )}

      {showManualCreate && (
        <form
          className="animate-appear border-line bg-panel flex flex-col gap-4 border-b px-4 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleManualCreate();
          }}
        >
          <div className="grid max-w-4xl gap-x-4 gap-y-3 sm:grid-cols-2">
            <Field
              label="Chart Title *"
              htmlFor="manual-title"
              className="sm:col-span-2"
            >
              <Input
                type="text"
                id="manual-title"
                value={manualConfig.title}
                onChange={(e) =>
                  setManualConfig((prev) => ({
                    ...prev,
                    title: e.target.value,
                  }))
                }
                placeholder="e.g., Sales by Region"
              />
            </Field>
            <Field label="Chart Type" htmlFor="manual-type">
              <Select
                id="manual-type"
                value={manualConfig.type}
                onChange={(e) =>
                  setManualConfig((prev) => ({
                    ...prev,
                    type: e.target.value as ChartType,
                  }))
                }
              >
                {CHART_TYPES.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Aggregation" htmlFor="manual-aggregation">
              <Select
                id="manual-aggregation"
                value={manualConfig.aggregation}
                onChange={(e) =>
                  setManualConfig((prev) => ({
                    ...prev,
                    aggregation: e.target.value as AggregationType,
                  }))
                }
              >
                {AGGREGATION_TYPES.map((agg) => (
                  <option key={agg.id} value={agg.id}>
                    {agg.name} - {agg.description}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="X Axis (Categories) *" htmlFor="manual-x">
              <Select
                id="manual-x"
                value={manualConfig.xColumn}
                onChange={(e) =>
                  setManualConfig((prev) => ({
                    ...prev,
                    xColumn: e.target.value,
                  }))
                }
              >
                <option value="">Select column...</option>
                {data.headers.map((header) => (
                  <option key={header} value={header}>
                    {header}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={`Y Axis (Values)${manualConfig.aggregation === "count" ? "" : " *"}`}
              htmlFor="manual-y"
              hint={
                manualConfig.aggregation === "count" &&
                "Leave empty to count the rows of each X value."
              }
            >
              <Select
                id="manual-y"
                value={manualConfig.yColumn}
                onChange={(e) =>
                  setManualConfig((prev) => ({
                    ...prev,
                    yColumn: e.target.value,
                  }))
                }
              >
                <option value="">
                  {manualConfig.aggregation === "count"
                    ? "(Optional for count)"
                    : "Select column..."}
                </option>
                {data.headers.map((header) => (
                  <option key={header} value={header}>
                    {header}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex gap-2">
            <Button
              type="submit"
              variant="primary"
              disabled={
                !manualConfig.title.trim() ||
                !manualConfig.xColumn ||
                (manualConfig.aggregation !== "count" && !manualConfig.yColumn)
              }
            >
              Create Chart
            </Button>
            <Button variant="ghost" onClick={() => setShowManualCreate(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {effectiveError && (
        <Notice
          tone="danger"
          role="alert"
          title="Error generating charts"
          className="mx-4 mt-4"
        >
          {effectiveError}
        </Notice>
      )}

      {hasSuggestions ? (
        <ul aria-label="Suggested charts" className="border-line border-b p-2">
          {suggestions.map((suggestion) => {
            const Icon = CHART_ICONS[suggestion.type] ?? ChartColumn;
            const shown = selectedCharts.has(suggestion.id);
            return (
              <li
                key={suggestion.id}
                className="hover:bg-hover flex items-center rounded-lg"
              >
                <button
                  type="button"
                  aria-pressed={shown}
                  onClick={() => toggleChart(suggestion.id)}
                  className="group/pick flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left"
                >
                  <span className="border-line-strong group-aria-pressed/pick:border-accent group-aria-pressed/pick:bg-accent flex size-4 shrink-0 items-center justify-center rounded border">
                    {shown && (
                      <Check
                        className="text-background size-3"
                        strokeWidth={3}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <Icon
                    className="text-accent size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                    <h4
                      className={cx(
                        "text-ui truncate font-medium sm:shrink-0",
                        !shown && "text-muted",
                      )}
                    >
                      {suggestion.title}
                    </h4>
                    <span className="text-muted block truncate text-xs">
                      {suggestion.description}
                    </span>
                  </span>
                  <span className="text-faint hidden max-w-60 shrink-0 truncate text-xs md:block">
                    {suggestion.yAxis} by {suggestion.xAxis}
                    {suggestion.aggregation &&
                      suggestion.aggregation !== "none" &&
                      `, ${suggestion.aggregation}`}
                  </span>
                </button>
                <IconButton
                  variant="danger"
                  label={`Remove chart ${suggestion.title}`}
                  onClick={() => removeChart(suggestion.id)}
                >
                  <X aria-hidden="true" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      ) : (
        !showManualCreate &&
        !showCustomInput && (
          <div className="flex flex-col items-start gap-4 px-4 py-10 sm:px-8 sm:py-14">
            <div className="max-w-prose">
              <h2 className="font-semibold">
                {isLoading || analyzing ? "Choosing charts" : "No chart yet"}
              </h2>
              <p className="text-ui text-muted mt-1 text-pretty">
                {isLoading || analyzing
                  ? "Your model is picking the charts that suit this file."
                  : ai.ready
                    ? "Generate Charts asks your model which charts suit this file. You can also describe the one you want, or pick its columns yourself."
                    : "Pick columns draws a chart right away. Connect a model to get suggestions, or to describe a chart in plain words."}
              </p>
            </div>
            {!ai.ready && connectAction}
            {!isLoading && !analyzing && (
              <div className="w-full max-w-2xl">
                <p className="text-ui text-muted mb-2">
                  Or start from a type of chart:
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {CHART_TYPES.map((type) => {
                    const Icon = CHART_ICONS[type.id] ?? ChartColumn;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setManualConfig((prev) => ({
                            ...prev,
                            type: type.id,
                          }));
                          setShowManualCreate(true);
                        }}
                        className="border-line hover:border-accent-line hover:bg-accent-soft text-ui flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left font-medium transition-colors disabled:opacity-45 sm:flex-col sm:items-start"
                      >
                        <Icon
                          className="text-accent size-5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {type.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
