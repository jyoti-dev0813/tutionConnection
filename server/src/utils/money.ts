export type CommissionMode = "fixed" | "percentage";

export interface CommissionSettings {
  mode: CommissionMode;
  fixedPaise: number;
  percentBps: number;
  taxPaise: number;
  feePaise: number;
}

export interface TuitionSplit {
  grossPaise: number;
  commissionPaise: number;
  taxPaise: number;
  feePaise: number;
  teacherPayablePaise: number;
}

/**
 * Split a parent payment using configurable commission settings.
 * Commission is never hardcoded in business flows.
 */
export function splitTuition(grossPaise: number, settings: CommissionSettings): TuitionSplit {
  if (!Number.isInteger(grossPaise) || grossPaise <= 0) {
    throw new Error("Gross amount must be a positive integer in paise");
  }

  const commissionPaise =
    settings.mode === "percentage"
      ? Math.round((grossPaise * settings.percentBps) / 10_000)
      : settings.fixedPaise;

  const taxPaise = settings.taxPaise;
  const feePaise = settings.feePaise;
  const teacherPayablePaise = grossPaise - commissionPaise - taxPaise - feePaise;

  if (commissionPaise < 0 || taxPaise < 0 || feePaise < 0 || teacherPayablePaise < 0) {
    throw new Error("Commission, tax and fees cannot exceed the parent payment");
  }

  return {
    grossPaise,
    commissionPaise,
    taxPaise,
    feePaise,
    teacherPayablePaise,
  };
}

export function formatInrFromPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
