import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartToolbar } from "./ChartToolbar";

const noop = () => undefined;
const render = (props: object) =>
  renderToStaticMarkup(
    createElement(ChartToolbar, {
      chartType: "bar",
      sortOrder: "asc",
      limitResults: 20,
      showBrush: false,
      showTrendline: false,
      isRegenerating: false,
      hasRegenerate: true,
      onToggleSort: noop,
      onLimitChange: noop,
      onToggleBrush: noop,
      onToggleTrendline: noop,
      onExportCSV: noop,
      onExportSVG: noop,
      onExportPNG: noop,
      onRegenerate: noop,
      ...props,
    }),
  );
const classNames = {
  toolbar: "my-bar",
  button: "my-button",
  buttonActive: "is-on",
  select: "my-select",
  limit: "my-limit",
};

describe("classNames", () => {
  it("replaces the built-in classes with unstyled", () => {
    const html = render({ unstyled: true, classNames });
    expect(html).not.toContain("violet");
    expect(html).toContain('class="my-bar"');
    expect(html).toContain('class="my-select"');
    expect(html).toContain('class="my-limit"');
    // Sort, zoom, average, three exports, regenerate
    expect(html.match(/my-button/g)).toHaveLength(7);
    // Only the sort is on
    expect(html.match(/is-on/g)).toHaveLength(1);
  });

  it("adds to the built-in classes otherwise", () => {
    const html = render({ classNames });
    expect(html).toContain("bg-violet-500/20");
    expect(html).toContain("my-button");
    expect(render({})).not.toContain("undefined");
  });
});
