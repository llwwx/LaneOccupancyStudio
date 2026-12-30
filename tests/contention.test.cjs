"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze, contentionWindows, renderWindows } = require("../core.cjs");
const fixture = require("../examples/fixture.json");
const variant = require("../examples/variant.json");
const config = require("../config.json");
test("side report is reproducible, serializable and leaves the input unchanged", () => {
  for (const d of [fixture, variant]) {
    const copy = structuredClone(d);
    const x = contentionWindows(d, config.default);
    assert.deepEqual(d, copy);
    assert.deepEqual(x, JSON.parse(JSON.stringify(x)));
    assert.deepEqual(x, contentionWindows(copy, config.default));
    assert.doesNotMatch(renderWindows(x), /\b(?:undefined|NaN|Infinity)\b/);
  }
  assert.throws(() => contentionWindows(null));
});

test("only same-lane concurrent intervals contribute", () => {
  assert.deepEqual(contentionWindows(fixture).windows, [
    { lane: "GPU", start: 3, end: 4, peak: 2, peak_at: 3, witnesses: ["read", "fit"] },
  ]);
  assert.equal(contentionWindows(variant).count, 0);
});
test("adjacent overloads form one window and keep the first peak", () => {
  const data = {
    intervals: [
      [0, 8],
      [1, 3],
      [3, 6],
      [4, 5],
      [5, 6],
      [4, 4],
      [7, 8],
    ].map(([start, end], i) => ({ lane: "a", id: String(i), start, end })),
  };
  const { windows } = contentionWindows(data);
  assert.deepEqual(
    windows.map((w) => [w.start, w.end, w.peak, w.peak_at]),
    [
      [1, 6, 3, 4],
      [7, 8, 2, 7],
    ],
  );
  assert.deepEqual(windows[0].witnesses, ["0", "2"]);
  assert.throws(() => contentionWindows({ intervals: [data.intervals[0], data.intervals[0]] }));
});
test("duration conservation and valid witness IDs for dense overlaps", () => {
  const data = {
    intervals: Array.from({ length: 5000 }, (_, i) => ({
      lane: "L",
      id: String(i),
      start: i,
      end: 10000 - i,
    })),
  };
  const x = contentionWindows(data);
  assert.equal(x.count, 1);
  const w = x.windows[0];
  assert.equal(w.peak, 5000);
  assert.equal(w.end - w.start, analyze(data).details.lanes[0].overlap);
  for (const id of w.witnesses) {
    const t = data.intervals[Number(id)];
    assert.ok(t.start <= w.peak_at && w.peak_at < t.end);
  }
});

test("documented diagnostic matches the complete standalone export", () => {
  const expected = require("../examples/contention.json");
  assert.deepEqual(contentionWindows(fixture, config.default), expected);
});
