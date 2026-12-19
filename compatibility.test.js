const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("./core");
// Generated once with the 1.2.0 encoder from fictional data. Do not regenerate on build.
const saved = require("./fixtures/legacy-1.2.0.json");
test("1.2.0 records retain IDs, links, dates, history, voids and estimated stock without rewriting", () => {
  const rows = saved.map(C.decode);
  const [profile, vial, logged, voided, reading] = rows;
  assert.deepEqual(rows.map(C.encode), saved);
  assert.equal(vial.med, profile.id);
  assert.equal(logged.vial, vial.id);
  assert.equal(voided.vial, vial.id);
  assert.equal(voided.void, "yes");
  assert.equal(reading.notes, "Synthetic only");
  assert.equal(reading.at, "2025-01-02T16:10");
  assert.equal(C.stock(vial, rows).remaining, "2");
  assert.equal(C.stock(vial, rows).state, "In use");
});
