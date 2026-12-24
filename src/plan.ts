import type { Plan } from "./life";

/** A made-up starting plan. Every assumption is on the page and can be changed. */
export const START: Plan = {
  age: 28, endAge: 90, stopWorkAge: 57, savings: 600000, income: 1400000, incomeGrowth: 0.025, spending: 1150000, laterSpending: 1200000,
  sharesNow: 0.75, sharesEnd: 0.3, shareReturn: 0.065, shareVol: 0.19, bondReturn: 0.015, bondVol: 0.05,
  events: [
    { id: "home", label: "Home deposit", age: 35, amount: -2500000, years: 1 },
    { id: "college", label: "College for a child", age: 52, amount: -600000, years: 4 },
  ],
};

const KEY = "longrun-plan";
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export function loadPlan(): Plan {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Plan> | null;
    if (!raw) return START;
    const p = { ...START, ...raw };
    const numbers = (Object.keys(START) as (keyof Plan)[]).filter((k) => k !== "events").every((k) => finite(p[k]));
    const events = Array.isArray(p.events) && p.events.every((e) => typeof e?.label === "string" && finite(e.age) && finite(e.amount) && finite(e.years));
    return numbers && events && p.age < p.endAge && p.stopWorkAge <= p.endAge ? p : START;
  } catch {
    return START;
  }
}

export function savePlan(p: Plan) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* the plan then lasts for this visit */ }
}

const nf = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export function money(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? "−" : "";
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, "")} crore`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, "")} lakh`;
  return `${s}₹${nf.format(Math.round(a))}`;
}
