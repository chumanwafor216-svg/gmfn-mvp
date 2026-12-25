export type RepaymentScheduleItem = {
  number?: number | string | null;
  amount?: number | string | null;
  due_at?: string | null;
};

export type RepaymentScheduleRow = {
  number: number;
  plannedAmount: number;
  appliedAmount: number;
  remainingAmount: number;
  dueAt: string;
  status: "paid" | "partial" | "arrears" | "upcoming";
};

export type RepaymentScheduleState = {
  rows: RepaymentScheduleRow[];
  next: RepaymentScheduleRow | null;
  paidCount: number;
  arrearsCount: number;
  totalPlanned: number;
  totalApplied: number;
};

function amount(value: unknown): number {
  const parsed = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function cents(value: number): number {
  return Math.round(value * 100);
}

function money(value: number): number {
  return cents(value) / 100;
}

export function buildRepaymentScheduleState(
  items: unknown,
  authoritativePaidAmount: unknown,
  now = new Date(),
  clockStarted = true
): RepaymentScheduleState {
  const planned = Array.isArray(items) ? (items as RepaymentScheduleItem[]) : [];
  let unappliedCents = cents(amount(authoritativePaidAmount));
  const nowMs = now.getTime();

  const rows = planned.map((item, index) => {
    const plannedCents = cents(amount(item?.amount));
    const appliedCents = Math.min(plannedCents, Math.max(0, unappliedCents));
    unappliedCents -= appliedCents;
    const remainingCents = Math.max(0, plannedCents - appliedCents);
    const dueAt = String(item?.due_at ?? "").trim();
    const dueAtMs = dueAt ? new Date(dueAt).getTime() : Number.NaN;
    const status =
      remainingCents === 0
        ? "paid"
        : appliedCents > 0
        ? "partial"
        : clockStarted && Number.isFinite(dueAtMs) && dueAtMs <= nowMs
        ? "arrears"
        : "upcoming";

    return {
      number: Number(item?.number || index + 1) || index + 1,
      plannedAmount: money(plannedCents / 100),
      appliedAmount: money(appliedCents / 100),
      remainingAmount: money(remainingCents / 100),
      dueAt,
      status,
    } satisfies RepaymentScheduleRow;
  });

  const totalPlanned = money(rows.reduce((total, row) => total + row.plannedAmount, 0));
  const totalApplied = money(rows.reduce((total, row) => total + row.appliedAmount, 0));

  return {
    rows,
    next: rows.find((row) => row.status !== "paid") || null,
    paidCount: rows.filter((row) => row.status === "paid").length,
    arrearsCount: rows.filter((row) => row.status === "arrears").length,
    totalPlanned,
    totalApplied,
  };
}
