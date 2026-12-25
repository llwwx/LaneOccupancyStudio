const assert = require("node:assert/strict");
const { analyze, render } = require("../core.cjs");
const fixture = require("../examples/fixture.json"),
  variant = require("../examples/variant.json");
const test = require("node:test");
test("domain oracle", () => {
  const r = analyze(fixture);
  assert.equal(r.summary.peak_concurrency, 3);
  assert.equal(r.summary.busy_any, 9);
  assert.equal(r.details.lanes[0].overlap, 1);
  assert.equal(r.details.lanes[1].busy, 6);
  assert.equal(analyze(variant, "overlap").details.visible.length, 0);
  assert.equal(analyze(variant).summary.peak_concurrency, 2);
  assert.throws(() => analyze({ intervals: [{ id: "x", lane: "x", start: 1, end: 0 }] }));
});
test("both examples and deterministic output", () => {
  for (const data of [fixture, variant]) {
    const a = analyze(data, "all");
    assert.deepEqual(a, analyze(data, "all"));
    assert.equal(a.schema_version, 1);
    assert.doesNotThrow(() => JSON.stringify(a));
    assert.equal(typeof render(a), "string");
  }
});
test("invalid input", () => {
  assert.throws(() => analyze({}, "all"));
});
