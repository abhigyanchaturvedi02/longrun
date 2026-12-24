/** Lifetime money simulator. Everything is in today's rupees, so returns are after inflation. Pure functions, no DOM. */

export interface LifeEvent {
  id: string;
  label: string;
  age: number;
  /** Negative costs money, positive brings it in. Per year if it repeats. */
  amount: number;
  /** 1 for a one-off. */
  years: number;
}

export interface Plan {
  age: number;
  endAge: number;
  stopWorkAge: number;
  savings: number;
  /** Take-home pay a year. */
  income: number;
  incomeGrowth: number;
  spending: number;
  laterSpending: number;
  /** Share of savings in shares, now and at the end. It moves in a straight line between the two. */
  sharesNow: number;
  sharesEnd: number;
  shareReturn: number;
  shareVol: number;
  bondReturn: number;
  bondVol: number;
  events: LifeEvent[];
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal draws, two per year per path. Fixed for a seed, so two plans are always tested against the same futures. */
export function drawMarkets(paths: number, years: number, seed = 11): Float64Array {
  const r = rng(seed);
  const out = new Float64Array(paths * years * 2);
  for (let i = 0; i < out.length; i += 2) {
    const m = Math.sqrt(-2 * Math.log(1 - r()));
    const t = 2 * Math.PI * r();
    out[i] = m * Math.cos(t);
    out[i + 1] = m * Math.sin(t);
  }
  return out;
}

/** Log-normal yearly return whose average is exactly `mean` and which can never lose more than everything. */
export function yearReturn(mean: number, vol: number, z: number): number {
  const s2 = Math.log(1 + (vol * vol) / ((1 + mean) * (1 + mean)));
  return Math.exp(Math.log(1 + mean) - s2 / 2 + Math.sqrt(s2) * z) - 1;
}

/** Money in minus money out for each year of the plan, before any market return. */
export function cashFlow(p: Plan): number[] {
  return Array.from({ length: p.endAge - p.age }, (_, y) => {
    const age = p.age + y;
    const base = age < p.stopWorkAge ? p.income * Math.pow(1 + p.incomeGrowth, y) - p.spending : -p.laterSpending;
    return p.events.reduce((s, e) => (age >= e.age && age < e.age + e.years ? s + e.amount : s), base);
  });
}

export const shareMix = (p: Plan, y: number): number => {
  const n = p.endAge - p.age;
  return n <= 1 ? p.sharesNow : p.sharesNow + ((p.sharesEnd - p.sharesNow) * y) / (n - 1);
};

export interface Result {
  years: number;
  paths: number;
  /** Balance at the start of each year, plus the end. Row per path, years + 1 columns. */
  balances: Float64Array;
  /** Age at which each path ran out, or 0 if it lasted. */
  ranOut: Uint8Array;
  success: number;
}

export function simulate(p: Plan, markets: Float64Array, paths: number, stride: number): Result {
  const years = p.endAge - p.age;
  const flow = cashFlow(p);
  const mix = Array.from({ length: years }, (_, y) => shareMix(p, y));
  const balances = new Float64Array(paths * (years + 1));
  const ranOut = new Uint8Array(paths);
  let lasted = 0;
  for (let i = 0; i < paths; i++) {
    let b = p.savings;
    balances[i * (years + 1)] = b;
    for (let y = 0; y < years; y++) {
      // Cash moves at the start of the year, then what is left is invested.
      b += flow[y];
      if (b < 0) {
        if (!ranOut[i]) ranOut[i] = p.age + y;
        b = 0;
      }
      const k = (i * stride + y) * 2;
      b *= 1 + mix[y] * yearReturn(p.shareReturn, p.shareVol, markets[k]) + (1 - mix[y]) * yearReturn(p.bondReturn, p.bondVol, markets[k + 1]);
      balances[i * (years + 1) + y + 1] = b;
    }
    if (!ranOut[i]) lasted++;
  }
  return { years, paths, balances, ranOut, success: lasted / paths };
}

export function bands(r: Result, levels: number[]): number[][] {
  const out: number[][] = levels.map(() => []);
  const col = new Float64Array(r.paths);
  for (let y = 0; y <= r.years; y++) {
    for (let i = 0; i < r.paths; i++) col[i] = r.balances[i * (r.years + 1) + y];
    col.sort();
    levels.forEach((l, j) => out[j].push(col[Math.min(r.paths - 1, Math.floor(l * r.paths))]));
  }
  return out;
}

/** The most that can be spent each year after stopping work with at least `target` of futures lasting. */
export function safeSpending(p: Plan, markets: Float64Array, paths: number, stride: number, target = 0.9): number {
  const ok = (laterSpending: number) => simulate({ ...p, laterSpending }, markets, paths, stride).success >= target;
  if (!ok(0)) return 0;
  let lo = 0;
  let hi = 100000;
  while (ok(hi) && hi < 1e10) hi *= 2;
  for (let n = 0; n < 26; n++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid; else hi = mid;
  }
  return lo;
}

/** Runs a withdrawal plan through one list of returns. Stops at zero. */
export function drawDown(start: number, spend: number, returns: number[]): number[] {
  const out = [start];
  for (const r of returns) out.push(Math.max(0, out[out.length - 1] - spend) * (1 + r));
  return out;
}

export function orderEffect(p: Plan, start: number, seed = 5): { good: number[]; bad: number[]; average: number } {
  const n = Math.max(2, p.endAge - p.stopWorkAge);
  const r = rng(seed);
  const mix = shareMix(p, p.stopWorkAge - p.age);
  const mean = mix * p.shareReturn + (1 - mix) * p.bondReturn;
  const vol = Math.sqrt((mix * p.shareVol) ** 2 + ((1 - mix) * p.bondVol) ** 2);
  const z = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const returns = Array.from({ length: n }, () => yearReturn(mean, vol, z())).sort((a, b) => a - b);
  // Same returns both times. Only the five worst years move, from the end to the start.
  const worst = returns.slice(0, Math.min(5, n >> 1));
  const rest = returns.slice(worst.length);
  const mixed = rest.filter((_, i) => i % 2 === 0).concat(rest.filter((_, i) => i % 2 === 1).reverse());
  return {
    good: drawDown(start, p.laterSpending, [...mixed, ...worst]),
    bad: drawDown(start, p.laterSpending, [...worst, ...mixed]),
    average: returns.reduce((s, x) => s + x, 0) / n,
  };
}
