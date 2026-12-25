"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze, render } = require("../core.cjs");
const fixture = require("../examples/fixture.json");
const variant = require("../examples/variant.json");
const config = require("../config.json");

test("the default browser control reproduces the complete published example", () => {
  const expected = require("../examples/fixture.report.json");
  const snapshot = structuredClone(fixture);
  assert.deepEqual(analyze(fixture, config.default), expected);
  assert.deepEqual(fixture, snapshot);
  assert.doesNotMatch(render(expected), /\b(?:NaN|Infinity|undefined)\b/);
  for (const data of [fixture, variant]) {
    for (const arg of config.options?.map(([v]) => v) ?? [config.min, config.default, config.max]) {
      const r = analyze(data, arg);
      assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
      assert.equal(render(r), render(analyze(data, arg)));
    }
  }
});
test("a non-object root or missing required field cannot produce a report", () => {
  for (const d of [null, false, 0, [], "text"]) assert.throws(() => analyze(d));
  for (const field of Object.keys(fixture)) {
    const data = structuredClone(fixture);
    delete data[field];
    assert.throws(() => analyze(data), field);
  }
});

test("a sweep matches direct integer-time counts for nesting, simultaneous starts and idle gaps", () => {
  const rows = [];
  for (let i = 0; i < 40; i++)
    rows.push({ id: String(i), lane: "L", start: 10 + (i % 7), end: 10 + (i % 7) + (i % 4) });
  rows.push({ id: "gap", lane: "L", start: 23, end: 26 });
  const loads = Array.from(
    { length: 16 },
    (_, k) => rows.filter((t) => t.start <= 10 + k && 10 + k < t.end).length,
  );
  const r = analyze({ intervals: rows });
  assert.equal(r.summary.peak_concurrency, Math.max(...loads));
  assert.equal(r.summary.idle, loads.filter((n) => !n).length);
  assert.equal(r.details.lanes[0].overlap, loads.filter((n) => n > 1).length);
  assert.equal(analyze({ intervals: [...rows].reverse() }, "overlap").details.visible.length, 1);
});

test("markers are load-free, labels are escaped, identifiers are unique across lanes", () => {
  const item = { id: "x", lane: "<label>", start: 1, end: 1 };
  const input = (intervals) => analyze({ intervals });
  assert.deepEqual(input([item]).summary, {
    lanes: 1,
    span: 0,
    peak_concurrency: 0,
    busy_any: 0,
    idle: 0,
  });
  assert.match(render(input([item])), /&lt;label&gt;/);
  assert.throws(() => input([item, { ...item, lane: "another" }]));
  for (const value of [-1, Infinity, NaN, true, "1"])
    assert.throws(() => input([{ ...item, start: value }]));
  const many = Array.from({ length: 5000 }, (_, i) => ({ ...item, id: String(i) }));
  assert.equal(input(many).details.lanes[0].intervals.length, 5000);
  assert.throws(() => input([...many, item]));
  assert.throws(() => analyze(fixture, "other"));
});
