<div align="center">

<img src="assets/banner.svg" width="100%" alt="LaneOccupancyStudio · Catch the moment two tasks overlap.">

**English** · [简体中文](README.zh-CN.md) · [Download ZIP](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip) · [CI](https://github.com/llwwx/LaneOccupancyStudio/actions/workflows/ci.yml) · [Issues](https://github.com/llwwx/LaneOccupancyStudio/issues)

**Inspect CPU and GPU timelines offline. Find overlapping tasks, their first peak and the intervals that prove it.**

</div>

> **One-minute demo** · [Download and extract the ZIP](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip), open [index.html](index.html) and select **Example A · GPU contention**. Everything runs offline.
>
> In a pipeline trace, `read` occupies the GPU from 0 to 4 and `fit` from 3 to 9. Example A isolates **[3, 4)** as a conflict. Example B has touching endpoints and no same-lane conflict.

One time unit throughout. Overlap reveals simultaneous activity, without assuming a capacity limit. [See the input](examples/fixture.json) · [Check the result](examples/contention.json)

<a href="assets/demo.png"><img src="assets/demo.png" alt="The GPU tasks read and fit overlap from 3 to 4 while scan uses the CPU." width="100%"></a>

<div align="center">

[Why it helps](#why-it-helps) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Input and output](#input-and-output) · [Limits](#limits) · [Development](#development) · [License](#license)

</div>

## Why it helps

Two tasks may share a device for only part of their duration. Example A keeps at least one lane busy throughout the trace.

- Adding durations counts overlaps twice.
- A task ending exactly when another starts can look like a collision.
- A global peak can occur even when each lane handles just one task.

<img src="assets/concept.svg" alt="From 3 to 4, read and fit share the GPU while scan runs on the CPU." width="960">

## Quick start

1. [Download and extract the ZIP](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip). Open [index.html](index.html) **from the extracted folder**. The single page runs offline without Node.js, an account or a server.
2. Choose **Overlapping lanes**. In **Example A** only GPU remains. **Example B** has a global peak of 2 and no same-lane overlap, so its filtered table is empty.
3. Use **Open JSON** or edit the JSON directly, then click **Analyze**. **Download report** saves `report.json`.

**Reading the view** · Read the tracks from left to right. In the highlighted interval, two GPU jobs share a lane while a third job runs on the CPU.

[Example A](examples/fixture.json) · [Example B](examples/variant.json) · [Browser screenshot](assets/demo.png)

<img src="assets/demo.svg" alt="Node.js · fixture.json · Peak concurrency · Example A" width="960">

### Where work overlaps

On **Example A**, click **Save contention.json** for the [separate diagnostic file](examples/contention.json). **Download report** still exports the original v1 report.

For each lane the sweep joins adjacent spans whose concurrency is at least two. `peak_at` marks the first instant of the maximum and `witnesses` names two tasks active there, even for higher peaks. The display filter never removes windows from the download. Zero-duration events carry no load.

From the project root with Node.js 22 or newer, check `windows[0].peak` for Example A using `contentionWindows`. Expected output is `2`.

```sh
node -p "require('./core.cjs').contentionWindows(require('./examples/fixture.json')).windows[0].peak"
```

## How it works

Intervals are half-open, `[start, end)`. At each timestamp the sweep adds all starts and subtracts all ends together. Time with positive load contributes to busy time. Load above one contributes to overlap.

The global span runs from the earliest start to the latest end. Zero-duration events can extend the span while adding no load. Filtering changes only `details.visible`.

Run the following from the repository root using Node.js 22 or newer.

```sh
node -p "JSON.stringify(require('./core.cjs').analyze(require('./examples/fixture.json'), 'all').summary)"
```

A small CI check for Example A can use the same analyzer. Save this as `check.cjs` in the repository root and run `node check.cjs`. The condition is specific to this example.

```js
const { analyze } = require('./core.cjs');
const data = require('./examples/fixture.json');
const r = analyze(data, 'all');
console.log(r.summary);
if (r.summary.peak_concurrency !== 3 || r.summary.busy_any !== 9) process.exitCode = 1;
```

## Input and output

| Field | Contract |
| --- | --- |
| `intervals` | 1–5,000 records in a common time unit. |
| `id / lane` | Nonblank strings. IDs must be unique across all lanes. |
| `start / end` | Finite numbers with `0 ≤ start ≤ end`. |

**Display** · `all` · `overlap`. The browser starts at `'all'`. The API default is `'all'`.

Example A is a complete input object. Pass the control value as the second argument to `analyze`.

```json
{
  "intervals": [
    {
      "id": "read",
      "lane": "GPU",
      "start": 0,
      "end": 4
    },
    {
      "id": "fit",
      "lane": "GPU",
      "start": 3,
      "end": 9
    },
    {
      "id": "scan",
      "lane": "CPU",
      "start": 1,
      "end": 5
    },
    {
      "id": "save",
      "lane": "CPU",
      "start": 7,
      "end": 9
    }
  ]
}
```

The [expected report](examples/fixture.report.json) uses `schema_version: 1` and contains `summary`, `details` and `artifact`. `summary` contains span, peak concurrency, busy time on any lane and idle time. `details.lanes` keeps all intervals and per-lane totals. The timeline draws up to 100 intervals. This tool exports the report only (`artifact: null`).

## Limits

Overlap shows simultaneous work in your trace. It cannot identify queue causes or hardware utilization. Define a lane for each resource you want to measure.

The examples are synthetic. Files opened in the browser are limited to 3,000,000 bytes. Data stays in the tab until you save a report. Reports may contain your input values. Use distinct JSON keys and finite numbers. The editor uses JavaScript `JSON.parse` and duplicate keys keep the last value.

## Development

<img src="assets/badges.svg" alt="Node.js 22+ · 0BSD">

[CI](.github/workflows/ci.yml) covers Node.js 22 and 24 on Linux, Windows and macOS. No packages are required.

```sh
npm test
npm run build
git diff --exit-code -- index.html
npm pack --dry-run
```

Edit [core.cjs](core.cjs) or [src](src/) and rebuild before committing [index.html](index.html). The diff check detects a stale generated page on a clean checkout. Include a minimal synthetic example in a bug report.

[Tests](tests/) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## License

[0BSD](LICENSE)
