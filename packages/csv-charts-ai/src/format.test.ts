import { describe, expect, it } from "vitest";
import { axisFormatter, formatValue, needsSlantedLabels } from "./format";

describe("axisFormatter", () => {
  it("shortens large numbers, and leaves years and small ones alone", () => {
    expect(axisFormatter([0, 1_000_000])(750_000)).toMatch(/^750\s?K$/i);
    expect(axisFormatter([2020, 2024])(2024)).toBe("2024");
    expect(axisFormatter([0.1, 0.3])(0.25)).toBe("0.25");
  });

  it("keeps large numbers apart when they are close", () => {
    const format = axisFormatter([1_000_231, 1_000_240]);
    expect(format(1_000_231)).toBe("1000231");
    expect(format(1_000_235)).not.toBe(format(1_000_231));
  });

  it("writes text and missing values as they are", () => {
    expect(axisFormatter(["a"])("a")).toBe("a");
    expect(axisFormatter([])(null)).toBe("");
  });
});

describe("formatValue", () => {
  it("removes float noise and keeps tiny values", () => {
    expect(formatValue(0.1 + 0.2)).toMatch(/^0[.,]3$/);
    expect(formatValue(0.000012)).toMatch(/0[.,]000012/);
    expect(formatValue("n/a")).toBe("n/a");
  });
});

describe("needsSlantedLabels", () => {
  it("slants many or long labels only", () => {
    expect(needsSlantedLabels(["West", "North", "South", "East"])).toBe(false);
    expect(
      needsSlantedLabels(Array.from({ length: 12 }, (_, i) => `2024-${i}`)),
    ).toBe(true);
  });
});
