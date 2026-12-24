import { useEffect, useRef, useState } from "react";
import type { LifeEvent, Plan, Result } from "./life";
import { money } from "./plan";

const FLOOR = 292;

/** The fan of futures, with life events hanging off the same age axis so they can be dragged. */
export function Timeline({ plan, bands, result, path, onStop, onEvent }: { plan: Plan; bands: number[][]; result: Result; path: number | null; onStop: (age: number) => void; onEvent: (id: string, age: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [at, setAt] = useState<number | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const small = w < 560;
  const n = result.years;
  const line = path === null ? null : Array.from(result.balances.subarray(path * (n + 1), (path + 1) * (n + 1)));
  const top = Math.max(...bands[4], 1) * 1.04;
  const x = (y: number) => 2 + (y / n) * (w - 4);
  const y = (v: number) => FLOOR - (Math.min(v, top) / top) * (FLOOR - 26);
  const area = (lo: number[], hi: number[]) => `${hi.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}${[...lo].reverse().map((v, i) => `L${x(n - i).toFixed(1)},${y(v).toFixed(1)}`).join("")}Z`;
  const stroke = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ageAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.round(((clientX - r.left) / r.width) * n) + plan.age;
  };
  const step = [1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9, 2e9, 5e9, 1e10].find((s) => top / s <= 4.5) ?? top / 4;
  const grid = Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step);
  const every = small ? 15 : 10;
  const ages = Array.from({ length: n + 1 }, (_, i) => plan.age + i).filter((a) => a % every === 0);

  const move = (id: string, age: number) => {
    if (id === "stop") onStop(Math.max(plan.age, Math.min(plan.endAge - 1, age)));
    else onEvent(id, Math.max(plan.age, Math.min(plan.endAge - 1, age)));
  };
  const handle = (id: string, age: number) => ({
    role: "slider" as const, tabIndex: 0, "aria-valuemin": plan.age, "aria-valuemax": plan.endAge - 1, "aria-valuenow": age,
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(id); },
    onPointerMove: (e: React.PointerEvent) => { if (drag === id) move(id, ageAt(e.clientX)); },
    onPointerUp: () => setDrag(null), onPointerCancel: () => setDrag(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
      if (d) { e.preventDefault(); move(id, age + d); }
    },
  });
  // Give each label the first row where it doesn't touch the one before it.
  const rows: number[] = [];
  const placed = [...plan.events].sort((a, b) => a.age - b.age).filter((e) => e.age >= plan.age && e.age < plan.endAge).map((e: LifeEvent) => {
    const px = x(e.age - plan.age);
    const width = Math.min(220, e.label.length * 8.4 + 26);
    const left = Math.max(0, Math.min(w - width, px - 11));
    let row = rows.findIndex((end) => end < left);
    if (row < 0) { row = Math.min(rows.length, 2); }
    rows[row] = left + width;
    return { e, px, left, row, width };
  });
  const H = FLOOR + 34 + Math.max(1, rows.length) * 34;
  const sx = x(plan.stopWorkAge - plan.age);
  const idx = at === null ? null : Math.max(0, Math.min(n, at - plan.age));

  return (
    <div className="timeline" ref={box} style={{ height: H }} onPointerMove={(e) => setAt(ageAt(e.clientX))} onPointerLeave={() => setAt(null)}>
      <svg width={w} height={H} role="img" aria-label={`Range of money by age. Halfway outcome at ${plan.endAge}: ${money(bands[2][n])}.`}>
        {grid.map((g) => <g key={g}><line className="rule" x1={0} x2={w} y1={y(g)} y2={y(g)} /><text className="axis" x={2} y={y(g) - 5}>{money(g)}</text></g>)}
        <path className="band outer" d={area(bands[0], bands[4])} />
        <path className="band inner" d={area(bands[1], bands[3])} />
        <path className="mid" d={stroke(bands[2])} />
        {line && <path className={result.ranOut[path!] ? "one out" : "one"} d={stroke(line)} />}
        <line className="floor" x1={0} x2={w} y1={FLOOR} y2={FLOOR} />
        {ages.map((a) => <text className="axis" key={a} x={x(a - plan.age)} y={FLOOR + 18} textAnchor={a === plan.age ? "start" : a >= plan.endAge ? "end" : "middle"}>{a}</text>)}
        <line className="stop" x1={sx} x2={sx} y1={26} y2={FLOOR} />
        {placed.map(({ e, px, row }) => <line key={e.id} className={e.amount < 0 ? "stem cost" : "stem gain"} x1={px} x2={px} y1={FLOOR} y2={FLOOR + 32 + row * 32} />)}
        {idx !== null && drag === null && <line className="cursor" x1={x(idx)} x2={x(idx)} y1={26} y2={FLOOR} />}
      </svg>
      <div className="handle stop-handle" {...handle("stop", plan.stopWorkAge)} aria-label="Age you stop working" style={{ left: Math.max(0, Math.min(w - 132, sx - 66)) }}>Stop work at {plan.stopWorkAge}</div>
      {placed.map(({ e, left, row, width }) => (
        <div key={e.id} className={`handle ${e.amount < 0 ? "cost" : "gain"}`} {...handle(e.id, e.age)} aria-label={`${e.label}, age`} style={{ left, top: FLOOR + 28 + row * 34, maxWidth: width }}>{e.label}</div>
      ))}
      {idx !== null && drag === null && <p className="tip" style={x(idx) > w - 230 ? { right: w - x(idx) + 10 } : { left: x(idx) + 10 }}><b>Age {plan.age + idx}</b>Halfway {money(bands[2][idx])}<br />8 in 10 between {money(bands[0][idx])} and {money(bands[4][idx])}{line && <><br />This future {money(line[idx])}</>}</p>}
    </div>
  );
}

export function Order({ good, bad }: { good: number[]; bad: number[] }) {
  const w = 560;
  const h = 220;
  const top = Math.max(...good, ...bad);
  const p = (v: number[]) => v.map((b, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * w).toFixed(1)},${(h - 8 - (b / top) * (h - 20)).toFixed(1)}`).join("");
  return (
    <svg className="order" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`Bad years last ends with ${money(good.at(-1)!)}. Bad years first ends with ${money(bad.at(-1)!)}.`}>
      <line className="floor" x1={0} x2={w} y1={h - 8} y2={h - 8} /><path className="mid" d={p(good)} /><path className="one out" d={p(bad)} />
    </svg>
  );
}
