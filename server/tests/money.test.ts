import { describe, expect, it } from "vitest";
import { splitTuition } from "../src/utils/money.js";

describe("splitTuition", () => {
  it("keeps gross, commission and teacher payable separate", () => {
    const split = splitTuition(150_000, {
      mode: "fixed",
      fixedPaise: 50_000,
      percentBps: 0,
      taxPaise: 0,
      feePaise: 0,
    });

    expect(split).toEqual({
      grossPaise: 150_000,
      commissionPaise: 50_000,
      taxPaise: 0,
      feePaise: 0,
      teacherPayablePaise: 100_000,
    });
  });

  it("uses percentage commission from settings rather than a hardcoded amount", () => {
    const split = splitTuition(200_000, {
      mode: "percentage",
      fixedPaise: 50_000,
      percentBps: 2000,
      taxPaise: 0,
      feePaise: 0,
    });

    expect(split.commissionPaise).toBe(40_000);
    expect(split.teacherPayablePaise).toBe(160_000);
  });
});
