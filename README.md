# Longrun

**Will the money last? Longrun answers with a hundred futures instead of one average.**

A calculator that assumes 12% every year hides the thing that matters most: the order returns arrive in. Longrun runs a lifetime of earning, saving and spending through 2,000 simulated markets and shows how many of them hold up.

[**Open the tool**](https://abhigyanchaturvedi02.github.io/longrun/)

![A fan of possible futures with life events on the timeline](docs/screenshot.png)

## What it does

- **Drag your life around.** A home deposit, college fees and the age you stop working all sit on the chart. Move one and every future recalculates. Arrow keys work too.
- **A hundred futures you can point at.** Each square is one simulated life. Trace it on the chart to see when, and why, it ran short.
- **A safer pace.** Finds the most you could spend each year while 90 in 100 futures still last.
- **Order of returns.** Runs the same list of returns twice, with the five worst years first or last, to show why early losses hurt.
- **Indian numbers.** Lakh and crore throughout, in today's money.

The starting plan is made up. Yours stays in your browser.

## How it works

- Yearly returns are log-normal, set so their average is exactly the figure you enter. Nothing can lose more than 100%.
- The mix of shares and bonds moves in a straight line from now to the end of the plan.
- **Every plan faces the same 2,000 markets.** The random draws are fixed, so a change in the result comes from your change and not from luck. It also means spending less can never look worse, and there is a test for that.
- The safe-spending figure comes from bisection over full simulations.

## Architecture

```
src/
  life.ts        cash flows, simulation, bands, safe spending, order of returns (pure)
  life.test.ts   10 tests, including a check against the annuity formula
  plan.ts        starting plan, saving, lakh and crore formatting
  Timeline.tsx   the chart and its draggable, keyboard-friendly handles
  App.tsx        state and layout
```

React, TypeScript (strict) and Vite. Simulations use typed arrays on the main thread and finish within a frame or two.

## Run it

```bash
npm install
npm run dev
npm run check    # lint, tests, type check and production build
```

## Limits

Tax isn't modelled, shares and bonds move independently, and each year's market is independent of the last. Real markets have longer bad spells. The return figures are assumptions you should question.

## Licence

MIT. Not financial advice.
