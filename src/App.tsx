import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { bands, drawMarkets, orderEffect, safeSpending, simulate, type LifeEvent, type Plan } from "./life";
import { loadPlan, money, savePlan, START } from "./plan";
import { Order, Timeline } from "./Timeline";
import { ThemeToggle } from "./ThemeToggle";

const PATHS = 2000;
const STRIDE = 90;
const markets = drawMarkets(PATHS, STRIDE);

type NumKey = Exclude<keyof Plan, "events">;

function Num({ label, value, onChange, min, max, step = 1, pct = false, hint }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; pct?: boolean; hint?: string }) {
  const k = pct ? 100 : 1;
  const [draft, setDraft] = useState<string | null>(null);
  const n = Number(draft);
  const bad = draft !== null && (draft.trim() === "" || !Number.isFinite(n) || n < min || n > max);
  return (
    <label className="num"><span>{label}</span>
      <span className="entry"><input type="number" step={step} min={min} max={max} aria-invalid={bad} value={draft ?? +(value * k).toFixed(4)} onBlur={() => setDraft(null)}
        onChange={(e) => { setDraft(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== "" && v >= min && v <= max) onChange(v / k); }} />{pct && "%"}</span>
      <small className={bad ? "bad" : ""}>{bad ? `Between ${min.toLocaleString("en-IN")} and ${max.toLocaleString("en-IN")}` : hint ?? (!pct && max > 1000 ? money(value) : "")}</small>
    </label>
  );
}

export function App() {
  const [plan, setPlan] = useState<Plan>(loadPlan);
  const [path, setPath] = useState<number | null>(null);
  const slow = useDeferredValue(plan);
  useEffect(() => { const t = setTimeout(() => savePlan(plan), 300); return () => clearTimeout(t); }, [plan]);

  const result = useMemo(() => simulate(plan, markets, PATHS, STRIDE), [plan]);
  const fan = useMemo(() => bands(result, [0.1, 0.25, 0.5, 0.75, 0.9]), [result]);
  const safe = useMemo(() => safeSpending(slow, markets, PATHS, STRIDE), [slow]);
  const pot = fan[2][Math.max(0, Math.min(result.years, plan.stopWorkAge - plan.age))];
  const order = useMemo(() => orderEffect(plan, pot), [plan, pot]);

  const set = (k: NumKey) => (v: number) => setPlan((p) => {
    const q = { ...p, [k]: v };
    if (q.age >= q.endAge) q.endAge = Math.min(110, q.age + 1);
    q.stopWorkAge = Math.max(q.age, Math.min(q.endAge - 1, q.stopWorkAge));
    return q;
  });
  const setEvent = (id: string, patch: Partial<LifeEvent>) => setPlan((p) => ({ ...p, events: p.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const outOf100 = Math.round(result.success * 100);
  const dots = Array.from({ length: 100 }, (_, i) => i);
  const firstOut = [...result.ranOut].filter(Boolean).sort((a, b) => a - b);
  const typicalOut = firstOut[firstOut.length >> 1];

  return (
    <>
      <header className="bar"><strong>Longrun</strong><nav aria-label="Page"><button type="button" onClick={() => setPlan(START)}>Reset plan</button><ThemeToggle /></nav></header>
      <main>
        <section className="lead">
          <h1>In {outOf100} of 100 futures, the money lasts to {plan.endAge}.</h1>
          <p>{firstOut.length === 0 ? "None of the simulated futures ran out." : `When it does run out, it is usually around age ${typicalOut}.`} Drag the labels under the chart to move a life event, or drag “Stop work”.</p>
        </section>
        <Timeline plan={plan} bands={fan} result={result} path={path} onStop={set("stopWorkAge")} onEvent={(id, age) => setEvent(id, { age })} />
        <div className="key"><span><i className="k-mid" />Halfway outcome</span><span><i className="k-in" />Half of futures</span><span><i className="k-out" />8 in 10 futures</span><span>All amounts are in today’s money, after inflation.</span></div>

        <div className="pair">
          <section>
            <h2>One hundred of those futures</h2>
            <p className="note">Point at one, or tab through them, to trace it on the chart above. In this set of 100, {dots.filter((i) => !result.ranOut[i]).length} last.</p>
            <div className="dots" onPointerLeave={() => setPath(null)}>{dots.map((i) => <button type="button" key={i} className={result.ranOut[i] ? "dot out" : "dot"} aria-label={result.ranOut[i] ? `Future ${i + 1}: ran out at ${result.ranOut[i]}` : `Future ${i + 1}: lasted`} onPointerEnter={() => setPath(i)} onFocus={() => setPath(i)} onBlur={() => setPath(null)} />)}</div>
            <p className="key"><span><i className="k-mid sq" />Lasts</span><span><i className="k-bad" />Runs out</span></p>
          </section>
          <section>
            <h2>{safe >= plan.laterSpending ? `You could spend up to ${money(safe)} a year` : `${money(safe)} a year is a safer pace`}</h2>
            <p className="note">That is the most you can spend each year after work while 90 in 100 futures still last. Your plan says {money(plan.laterSpending)}.</p>
            {Math.abs(safe - plan.laterSpending) > 1000 && <button type="button" className="primary" onClick={() => set("laterSpending")(Math.floor(safe / 1000) * 1000)}>Use {money(safe)} a year</button>}
          </section>
        </div>

        <section className="plan">
          <h2>The plan</h2>
          <div className="cols">
            <fieldset><legend>You</legend>
              <Num label="Age now" value={plan.age} onChange={set("age")} min={16} max={85} />
              <Num label="Plan until age" value={plan.endAge} onChange={set("endAge")} min={plan.age + 1} max={Math.min(105, plan.age + STRIDE)} />
              <Num label="Savings today" value={plan.savings} onChange={set("savings")} min={0} max={1e10} step={50000} />
            </fieldset>
            <fieldset><legend>While working</legend>
              <Num label="Take-home pay a year" value={plan.income} onChange={set("income")} min={0} max={1e9} step={50000} />
              <Num label="Pay rise above inflation" value={plan.incomeGrowth} onChange={set("incomeGrowth")} min={-5} max={12} step={0.5} pct />
              <Num label="Spending a year" value={plan.spending} onChange={set("spending")} min={0} max={1e9} step={50000} />
            </fieldset>
            <fieldset><legend>After work</legend>
              <Num label="Spending a year" value={plan.laterSpending} onChange={set("laterSpending")} min={0} max={1e9} step={50000} />
              <Num label="In shares now" value={plan.sharesNow} onChange={set("sharesNow")} min={0} max={100} step={5} pct hint="The rest is in bonds" />
              <Num label={`In shares by ${plan.endAge}`} value={plan.sharesEnd} onChange={set("sharesEnd")} min={0} max={100} step={5} pct hint="Moves in a straight line" />
            </fieldset>
            <fieldset><legend>Markets, after inflation</legend>
              <Num label="Shares: average year" value={plan.shareReturn} onChange={set("shareReturn")} min={-5} max={15} step={0.5} pct />
              <Num label="Shares: typical swing" value={plan.shareVol} onChange={set("shareVol")} min={0} max={50} step={1} pct />
              <Num label="Bonds: average year" value={plan.bondReturn} onChange={set("bondReturn")} min={-5} max={10} step={0.5} pct />
              <Num label="Bonds: typical swing" value={plan.bondVol} onChange={set("bondVol")} min={0} max={30} step={1} pct />
            </fieldset>
          </div>
        </section>

        <section>
          <h2>Life events</h2>
          {plan.events.length === 0 && <p className="note">None yet. Add a home, a degree, an inheritance or a career break and watch the futures move.</p>}
          <ul className="events">{plan.events.map((e) => (
            <li key={e.id}>
              <label className="num"><span>What</span><input value={e.label} maxLength={28} onChange={(x) => setEvent(e.id, { label: x.target.value })} /></label>
              <Num label="At age" value={e.age} onChange={(age) => setEvent(e.id, { age })} min={plan.age} max={plan.endAge - 1} />
              <Num label="Amount a year" value={e.amount} onChange={(amount) => setEvent(e.id, { amount })} min={-1e9} max={1e9} step={50000} hint={e.amount < 0 ? `${money(-e.amount)} going out` : `${money(e.amount)} coming in`} />
              <Num label="For how many years" value={e.years} onChange={(years) => setEvent(e.id, { years: Math.round(years) })} min={1} max={60} />
              <button type="button" onClick={() => setPlan({ ...plan, events: plan.events.filter((x) => x.id !== e.id) })}>Remove<span className="sr"> {e.label}</span></button>
            </li>))}</ul>
          <div className="row">{([["Add a cost", "New cost", -500000], ["Add money coming in", "Windfall", 500000]] as const).map(([b, label, amount]) => (
            <button type="button" key={b} disabled={plan.events.length >= 8} onClick={() => setPlan({ ...plan, events: [...plan.events, { id: crypto.randomUUID(), label, age: Math.min(plan.endAge - 1, plan.age + 10), amount, years: 1 }] })}>{b}</button>))}</div>
        </section>

        <section className="pair wide">
          <div>
            <h2>The same returns, in a different order</h2>
            <p className="note">Both lines start at {money(pot)}, spend {money(plan.laterSpending)} a year and earn the same list of returns, {(order.average * 100).toFixed(1)}% on average. Only the timing of the five worst years changes.</p>
            <dl><dt><i className="k-mid" />Worst years at the end</dt><dd>{money(order.good.at(-1)!)} left</dd><dt><i className="k-bad line" />Worst years at the start</dt><dd>{order.bad.at(-1)! > 0 ? `${money(order.bad.at(-1)!)} left` : `Runs out after ${order.bad.indexOf(0)} years`}</dd></dl>
            <p className="note">Losses hurt most just after you stop work, because you sell while prices are low. That is why many plans hold fewer shares by then.</p>
          </div>
          <Order good={order.good} bad={order.bad} />
        </section>
      </main>
      <footer>Built by <a href="https://github.com/abhigyanchaturvedi02">Abhigyan Chaturvedi</a>. The market figures are assumptions, not forecasts, tax is not modelled, and this is not financial advice. Your plan stays in this browser. <a href="https://github.com/abhigyanchaturvedi02/longrun">Source</a> · <a href="privacy/">Privacy</a></footer>
    </>
  );
}
