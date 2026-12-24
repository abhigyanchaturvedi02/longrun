import { describe, expect, it } from "vitest";
import * as L from "./life";
import { START } from "./plan";

const flat: L.Plan = { ...START, shareVol: 0, bondVol: 0, events: [] };
const N = 600;
const Y = 90;
const m = L.drawMarkets(N, Y);

describe("returns", () => {
  it("average out to the stated mean", () => {
    const z = L.drawMarkets(40000, 1, 3);
    let s = 0;
    for (const x of z) s += L.yearReturn(0.07, 0.18, x);
    expect(s / z.length).toBeCloseTo(0.07, 2);
  });
  it("can't lose more than everything, and are exact without volatility", () => {
    expect(L.yearReturn(0.05, 0.4, -9)).toBeGreaterThan(-1);
    expect(L.yearReturn(0.05, 0, 3)).toBeCloseTo(0.05, 12);
  });
});

describe("cash flow", () => {
  it("applies events only in their years", () => {
    const p = { ...flat, age: 30, endAge: 40, stopWorkAge: 35, income: 100, incomeGrowth: 0, spending: 60, laterSpending: 50, events: [{ id: "a", label: "Course", age: 32, amount: -30, years: 2 }] };
    expect(L.cashFlow(p)).toEqual([40, 40, 10, 10, 40, -50, -50, -50, -50, -50]);
  });
});

describe("simulate", () => {
  it("matches the annuity formula when markets are steady", () => {
    const g = 0.03;
    const p = { ...flat, age: 30, endAge: 50, stopWorkAge: 50, savings: 0, income: 100, incomeGrowth: 0, spending: 0, shareReturn: g, bondReturn: g };
    const r = L.simulate(p, m, 1, Y);
    expect(r.balances[20]).toBeCloseTo((100 * (Math.pow(1 + g, 20) - 1) * (1 + g)) / g, 6);
  });
  it("records the age the money ran out and stays at zero without income", () => {
    const p = { ...flat, age: 60, endAge: 65, stopWorkAge: 60, savings: 100, laterSpending: 60, shareReturn: 0, bondReturn: 0 };
    const r = L.simulate(p, m, 3, Y);
    expect(r.ranOut[0]).toBe(61);
    expect(r.success).toBe(0);
    expect(r.balances[5]).toBe(0);
  });
  it("keeps bands in order", () => {
    const b = L.bands(L.simulate(START, m, N, Y), [0.1, 0.5, 0.9]);
    b[1].forEach((mid, i) => { expect(b[0][i]).toBeLessThanOrEqual(mid); expect(mid).toBeLessThanOrEqual(b[2][i]); });
  });
  it("never does worse when spending falls, because futures are shared", () => {
    const a = L.simulate(START, m, N, Y).success;
    expect(L.simulate({ ...START, laterSpending: START.laterSpending * 0.8 }, m, N, Y).success).toBeGreaterThanOrEqual(a);
  });
});

describe("safeSpending", () => {
  it("lands on the target", () => {
    const s = L.safeSpending(START, m, N, Y, 0.9);
    expect(L.simulate({ ...START, laterSpending: s }, m, N, Y).success).toBeGreaterThanOrEqual(0.9);
    expect(L.simulate({ ...START, laterSpending: s * 1.05 }, m, N, Y).success).toBeLessThan(0.9);
  });
});

describe("orderEffect", () => {
  it("ends lower when the bad years come first", () => {
    const o = L.orderEffect(START, 3e7);
    expect(o.bad.at(-1)!).toBeLessThan(o.good.at(-1)!);
  });
  it("makes no difference when nothing is withdrawn", () => {
    const o = L.orderEffect({ ...START, laterSpending: 0 }, 1e6);
    expect(o.bad.at(-1)! / o.good.at(-1)!).toBeCloseTo(1, 10);
  });
});
