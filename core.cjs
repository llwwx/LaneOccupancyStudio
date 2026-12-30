"use strict";
const need = (condition, message) => {
  if (!condition) throw Error(message);
};
const finite = (x) => typeof x === "number" && Number.isFinite(x);
const str = (x) => typeof x === "string" && x.trim().length > 0;
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const result = (summary, details, artifact = null) => ({
  schema_version: 1,
  summary,
  details,
  artifact,
});
function table(headers, rows, heat = null) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    headers.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r, i) =>
          "<tr>" +
          r
            .map(
              (v, j) =>
                "<td" +
                (heat && heat[i]?.[j] !== null
                  ? ' style="background:rgba(71,202,180,' +
                    Math.max(0, Math.min(0.75, heat[i][j] * 0.75)) +
                    ')"'
                  : "") +
                ">" +
                esc(v === null ? "—" : v) +
                "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function bars(rows, scale) {
  return (
    '<div class="barlist">' +
    rows
      .slice(0, 100)
      .map(
        (r) =>
          '<div class="barrow"><span>' +
          esc(r.label) +
          '</span><div class="track"><i style="left:' +
          (100 * r.start) / scale +
          "%;width:" +
          (100 * (r.end - r.start)) / scale +
          '%"></i></div><b>' +
          esc(r.value) +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
}

function analyze(d, mode = "all") {
  const a = d.intervals;
  need(
    Array.isArray(a) && a.length > 0 && a.length <= 5000 && ["all", "overlap"].includes(mode),
    "Invalid intervals",
  );
  const seen = new Set(),
    groups = new Map();
  for (const t of a) {
    need(
      str(t.id) &&
        !seen.has(t.id) &&
        str(t.lane) &&
        finite(t.start) &&
        finite(t.end) &&
        t.start >= 0 &&
        t.end >= t.start,
      "Invalid interval",
    );
    seen.add(t.id);
    if (!groups.has(t.lane)) groups.set(t.lane, []);
    groups.get(t.lane).push(t);
  }
  const begin = Math.min(...a.map((x) => x.start)),
    end = Math.max(...a.map((x) => x.end)),
    duration = end - begin;
  function stats(rows) {
    const ev = new Map();
    for (const x of rows)
      if (x.end > x.start) {
        ev.set(x.start, (ev.get(x.start) || 0) + 1);
        ev.set(x.end, (ev.get(x.end) || 0) - 1);
      }
    let prev = begin,
      load = 0,
      busy = 0,
      overlap = 0,
      peak = 0;
    for (const [t, delta] of [...ev].sort((a, b) => a[0] - b[0])) {
      if (load > 0) busy += t - prev;
      if (load > 1) overlap += t - prev;
      load += delta;
      peak = Math.max(peak, load);
      prev = t;
    }
    return { busy, overlap, peak };
  }
  const lanes = [...groups].map(([lane, rows]) => ({ lane, ...stats(rows), intervals: rows }));
  const total = stats(a);
  return result(
    {
      lanes: lanes.length,
      span: duration,
      peak_concurrency: total.peak,
      busy_any: total.busy,
      idle: duration - total.busy,
    },
    { lanes, visible: lanes.filter((x) => mode === "all" || x.overlap > 0), begin, end },
  );
}
function render(r) {
  const a = r.details.visible.flatMap((l) =>
    l.intervals.map((t) => ({
      label: l.lane + " · " + t.id,
      start: t.start - r.details.begin,
      end: t.end - r.details.begin,
      value: t.end - t.start + " duration",
    })),
  );
  return (
    bars(a, Math.max(1, r.summary.span)) +
    table(
      ["Lane", "Busy", "Overlapping", "Peak"],
      r.details.visible.map((l) => [l.lane, l.busy, l.overlap, l.peak]),
    )
  );
}

// Apply all changes at a boundary before testing the next half-open interval.
function contentionWindows(d) {
  return scanWindows(analyze(d));
}
function scanWindows(report) {
  const windows = [];
  for (const { lane, intervals } of report.details.lanes) {
    const events = new Map();
    for (const { start, end, id } of intervals) {
      if (start === end) continue;
      for (const [time, enter] of [
        [start, true],
        [end, false],
      ]) {
        if (!events.has(time)) events.set(time, []);
        events.get(time).push({ id, enter });
      }
    }
    const times = [...events.keys()].sort((a, b) => a - b),
      active = new Set();
    let window = null;
    for (let i = 0; i + 1 < times.length; i++) {
      const t = times[i];
      for (const { id, enter } of events.get(t)) {
        if (enter) active.add(id);
        else active.delete(id);
      }
      if (active.size < 2) {
        window = null;
        continue;
      }
      if (!window) {
        window = { lane, start: t, end: t, peak: 0, peak_at: t, witnesses: [] };
        windows.push(window);
      }
      window.end = times[i + 1];
      if (active.size > window.peak) {
        window.peak = active.size;
        window.peak_at = t;
        const ids = active.values();
        window.witnesses = [ids.next().value, ids.next().value];
      }
    }
  }
  windows.sort((a, b) => a.start - b.start);
  return { count: windows.length, windows };
}
function renderWindows(x) {
  if (!x.count) return "<p>No simultaneous work within any lane.</p>";
  return (
    '<div class="insight"><strong>' +
    x.count +
    "</strong> continuous overlap window" +
    (x.count === 1 ? "" : "s") +
    "</div>" +
    table(
      ["Lane", "Window [start, end)", "Peak", "First peak", "Two active tasks"],
      x.windows
        .slice(0, 30)
        .map((w) => [
          w.lane,
          "[" + w.start + ", " + w.end + ")",
          w.peak,
          w.peak_at,
          w.witnesses.join(" + "),
        ]),
    ) +
    '<p class="helper">' +
    (x.count > 30 ? "Showing first 30. " : "") +
    "Touching endpoints and zero-duration markers add no load.</p>"
  );
}

if (typeof module !== "undefined")
  module.exports = { analyze, render, contentionWindows, renderWindows };
