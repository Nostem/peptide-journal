const { test } = require("node:test"),
  assert = require("node:assert/strict");
const C = require("node:fs").existsSync("./core.js") ? require("./core") : {};
const id = (n) => String(n).padStart(32, "0"),
  at = "2025-01-03T16:10";
const m = { kind: "med", id: id(1), name: "Fixture", plan: "From label", at };
const v = {
  kind: "vial",
  id: id(2),
  med: m.id,
  tag: "Amber",
  form: "Multi-dose vial",
  total: "3",
  at,
};
const d = {
  kind: "dose",
  id: id(3),
  vial: v.id,
  amount: "1",
  unit: "mg",
  at,
  site: "Left thigh",
};
const rows = [m, v, d];
test("line endings, final blank lines and BOM allow guarded corrections", () => {
  const s = C.encode(m),
    next = { ...m, notes: "updated" };
  for (const t of [
    "\ufeff" + s,
    s.replace(/\n/g, "\r\n"),
    s + " \n\n",
    s.trimEnd(),
  ]) {
    assert.deepEqual(C.decode(t), m);
    assert.equal(C.replace(t, s, next), C.encode(next));
  }
  assert.throws(() => C.replace(s + "user note", s, next), /changed/i);
});
test("missing concentration asks for the label", () =>
  assert.throws(
    () => C.checkVolume({ amount: "1", unit: "mg", strength: "" }),
    /concentration/i,
  ));
test("parallel independent readings are safe but related changes stop the draft", () => {
  const c = { kind: "check", id: id(8), at, weight: "150", weightUnit: "lb" };
  assert.equal(C.compatible(d, rows, [...rows, c]), true);
  assert.equal(C.compatible(c, rows, [m, v]), true);
  assert.equal(
    C.compatible(c, [...rows, c], [...rows, { ...c, weight: "155" }]),
    false,
  );
  assert.equal(C.compatible(d, rows, [m, { ...v, total: "2" }, d]), false);
  assert.equal(C.compatible(d, rows, [m, v]), false);
});
const check = (x = {}) =>
  C.checkVolume({ amount: "500", unit: "mcg", strength: "2", ...x });
test("converts mass with exact decimal handling", () => {
  assert.equal(check(), "0.25");
  assert.equal(check({ amount: "0.6", unit: "mg", strength: "0.2" }), "3");
});
test("unknown units, blank, negative, exponent, zero, overprecision fail", () => {
  assert.equal(typeof C.checkVolume, "function");
  for (const x of [
    { unit: "IU" },
    { strength: "0" },
    { amount: "-3" },
    { amount: "1e4" },
    { amount: "" },
    { amount: "0.0000001" },
    { amount: "1,5" },
  ])
    assert.throws(() => check(x), /unit|number|decimal|positive/i);
});
test("final volume vs labeled concentration cannot be mixed", () => {
  assert.equal(check({ strength: "", total: "4", final: "2" }), "0.25");
  assert.throws(() => check({ total: "4", final: "2" }), /one/i);
  assert.throws(
    () => check({ strength: "", total: "0.1", final: "2" }),
    /exceeds/i,
  );
});
test("does not silently round a repeating volume", () =>
  assert.throws(() => check({ strength: "3" }), /exact/i));
test("correction replaces previous usage, no cumulative subtraction", () => {
  assert.equal(C.balance(v, rows), "2");
  const x = { ...d, amount: "1500", unit: "mcg" };
  C.validate(x, rows);
  assert.equal(C.balance(v, [m, v, x]), "1.5");
  assert.throws(() => C.validate({ ...x, amount: "5000" }, rows), /stock/i);
});
test("duplicate and single-dose protection", () => {
  assert.throws(() => C.validate({ ...d, id: id(4) }, rows), /already/i);
  const single = { ...v, form: "Single-dose pen" };
  assert.equal(C.balance(single, [m, single, d]), "0");
  assert.throws(
    () =>
      C.validate({ ...d, id: id(4), at: "2025-01-04T18:22" }, [m, single, d]),
    /single/i,
  );
});
test("stale correction cannot overwrite changed text", () => {
  const a = C.encode(m);
  assert.equal(C.replace(a, a, d), C.encode(d));
  assert.throws(() => C.replace(a + "edit", a, d), /changed/i);
});
test("strict markdown roundtrip and no implicit cleanup of external edits", () => {
  const a = { ...m, notes: '---\n<img src=x>\n"quotes"' };
  assert.deepEqual(C.decode(C.encode(a)), a);
  assert.throws(() => C.decode(C.encode(a) + "extra"));
  assert.throws(() => C.decode("xyz"));
});
test("no future logs, impossible dates or mismatched forms", () => {
  assert.throws(
    () => C.validate({ ...d, at: "2099-03-01T10:00" }, rows),
    /future/i,
  );
  assert.throws(
    () => C.validate({ ...v, expires: "2025-02-31" }, rows),
    /date/i,
  );
  assert.throws(
    () => C.validate({ ...v, mixed: "2025-01-03" }, rows),
    /reconstit/i,
  );
  assert.throws(
    () =>
      C.validate({ ...v, form: "Reconstituted vial" }, [
        { ...m, name: "Mounjaro" },
      ]),
    /solution/i,
  );
});
test("A1c survives a journal reload", () => {
  const x = { kind: "check", id: id(9), at, a1c: "5.2" };
  assert.deepEqual(C.decode(C.encode(x)), x);
});
test("manual check-ins allow zero symptoms but not missing readings", () => {
  const x = { kind: "check", id: id(9), at };
  C.validate({ ...x, nausea: "0" }, []);
  assert.throws(() => C.validate(x, []), /enter/i);
  assert.throws(
    () => C.validate({ ...x, weight: "-1" }, []),
    /number|positive/,
  );
});
test("existing logs cannot be silently relabeled", () => {
  assert.throws(
    () =>
      C.validate({ ...v, med: id(5) }, [
        ...rows,
        { ...m, id: id(5), name: "Other" },
      ]),
    /linked/i,
  );
});
test("planned dates stay anchored to provider calendar", () => {
  assert.equal(
    C.nextDate({ start: "2025-02-26", every: "7" }, "2025-03-01"),
    "2025-03-05",
  );
  assert.equal(C.nextDate(m, "2025-03-01"), "");
});
test("concentration alone needs no dose or syringe", () => {
  assert.equal(
    C.concentration({ mode: "powder", total: "5", added: "2", final: "2" }),
    "2.5",
  );
  assert.throws(
    () => C.concentration({ mode: "powder", total: "5", added: "2" }),
    /confirm/i,
  );
});
const powder = (opts = {}) =>
  C.calculate({
    mode: "powder",
    total: "4",
    added: "2",
    final: "2",
    amount: "500",
    unit: "mcg",
    capacity: "30",
    step: "1",
    ...opts,
  });
test("reject conflicting added and final volumes through either confirmation method", () => {
  for (const values of [
    { added: "5", final: "2" },
    { added: "2.000001", final: "2" },
    { added: "2", final: "", strength: "2.000001" },
  ]) {
    assert.throws(() => powder(values), /smaller than the diluent/);
    assert.throws(
      () => C.concentration({ mode: "powder", total: "4", ...values }),
      /smaller than the diluent/,
    );
  }
  assert.equal(
    powder({ added: "1.999999", final: "", strength: "2" }).mark,
    "25",
  );
});
test("count includes only complete amounts, never a fractional or rounded-up administration", () => {
  assert.equal(powder({ amount: "300" }).count, "13");
});
test("direct final volume needs no redundant added volume or confirmation", () => {
  const a = {
    mode: "powder",
    total: "4",
    final: "2",
    amount: "500",
    unit: "mcg",
    capacity: "30",
    step: "1",
  };
  assert.equal(C.calculate(a).mark, "25");
  assert.throws(() => C.calculate({ ...a, final: "" }));
  assert.throws(() => C.calculate({ ...a, final: undefined, added: "2" }));
  assert.throws(() => C.calculate({ ...a, final: "0" }));
  assert.equal(C.calculate({ ...a, capacity: "100", step: "2" }).mark, "");
});
test("powder label check: exact mark, mass units and theoretical count", () => {
  assert.deepEqual(powder(), {
    concentration: "2",
    volume: "0.25",
    count: "8",
    mark: "25",
    warning: "",
  });
  assert.deepEqual(powder({ amount: "0.5", unit: "mg" }), powder());
  assert.equal(powder({ added: "1.9" }).mark, "25");
  assert.equal(powder({ final: "", strength: "2" }).mark, "25");
  assert.equal(powder({ total: "3", final: "2", amount: "300" }).count, "10");
});
test("no implicit final volume or ambiguous source, no prepared inputs in powder fields", () => {
  for (const opts of [
    { final: "" },
    { strength: "2" },
    { added: "" },
    { added: "0" },
    { unit: "IU" },
    { mode: "ready" },
    { mode: "other" },
    { total: "0.1" },
    { amount: "2e2" },
    { capacity: "40" },
    { step: "3" },
    { step: "0.5", capacity: "100" },
  ])
    assert.throws(() => powder(opts), Error);
  assert.equal(
    C.calculate({
      mode: "ready",
      strength: "2",
      unit: "mg",
      amount: "0.5",
      capacity: "50",
      step: "1",
    }).count,
    "",
  );
});
test("half tick, exact full scale, excess, off scale and repeating decimals", () => {
  assert.equal(powder({ amount: "510", step: "0.5" }).mark, "25.5");
  assert.equal(powder({ amount: "600" }).mark, "30");
  assert.equal(
    powder({ amount: "2000", capacity: "100", step: "2" }).mark,
    "100",
  );
  for (const opts of [
    { capacity: "100", step: "2" },
    { amount: "610" },
    { amount: "0.000001" },
    { total: "3" },
  ]) {
    const r = powder(opts);
    assert.equal(r.mark, "");
    assert.ok(r.warning);
  }
  assert.equal(powder({ total: "3" }).volume, "1/3");
  assert.equal(
    powder({ total: "2", final: "3", amount: "100" }).concentration,
    "2/3",
  );
  assert.equal(powder({ total: "2", final: "3", amount: "100" }).mark, "15");
});
test("no scale default: show volume but no mark before choosing both", () => {
  for (const opts of [{ step: "" }, { step: "", capacity: "" }]) {
    const r = powder(opts);
    assert.equal(r.mark, "");
    assert.equal(r.volume, "0.25");
    assert.match(r.warning, /select/i);
  }
});
test("numbering spans archived stock, respects peptide and device, avoids case collisions", () => {
  const old = [
    { ...v, tag: "Vial 01" },
    { ...v, tag: "vial 03", closed: "yes" },
    { ...v, med: id(18), tag: "Vial 88" },
  ];
  assert.deepEqual(C.tags(v, old, "2"), ["Vial 04", "Vial 05"]);
  assert.deepEqual(C.tags({ ...v, form: "Single-dose pen" }, old, "2"), [
    "Pen 01",
    "Pen 02",
  ]);
  for (const n of ["0", "-1", "1.1", "101", "", "1e2"])
    assert.throws(() => C.tags(v, [], n), /quantity/i);
});
test("in use follows opening, preparation and non-void usage, discarded beats depleted", () => {
  assert.equal(C.stock(v, []).state, "Unopened");
  assert.equal(C.stock({ ...v, opened: "2025-01-01" }, []).state, "In use");
  assert.equal(C.stock(v, rows).state, "In use");
  assert.equal(C.stock(v, rows).remaining, "2");
  assert.equal(C.stock(v, rows).fill, 2 / 3);
  assert.equal(C.stock(v, [{ ...d, void: "yes" }]).state, "Unopened");
  const pen = { ...v, form: "Single-dose pen" };
  assert.equal(C.stock(pen, rows).state, "Depleted");
  assert.equal(C.stock(pen, rows).fill, 0);
  assert.equal(C.stock({ ...pen, closed: "yes" }, rows).state, "Discarded");
  assert.equal(C.stock({ ...v, closed: "yes" }, rows).fill, 0);
  assert.equal(C.stock(v, [{ ...d, amount: "3" }]).state, "Depleted");
});
test("powder can be added unopened but not used before preparation", () => {
  const dry = { ...v, form: C.forms[4] };
  C.validate(dry, [m]);
  assert.equal(C.stock(dry, []).waiting, true);
  assert.equal(C.stock(dry, []).state, "Unopened");
  assert.throws(() => C.validate(d, [m, dry]), /reconstitution/);
  const mixed = { ...dry, mixed: "2025-01-01" };
  C.validate(mixed, [m, dry]);
  assert.equal(C.stock(mixed, []).state, "In use");
  assert.equal(C.stock(mixed, []).waiting, false);
  C.validate(d, [m, mixed]);
  assert.throws(
    () => C.validate({ ...mixed, expires: "2024-12-31" }, [m, dry]),
    /label date/i,
  );
});
test("changing either cutoff cannot contradict an unchanged preparation date", () => {
  const old = {
    ...v,
    form: C.forms[4],
    mixed: "2025-01-02",
    expires: "2025-05-30",
  };
  for (const field of ["expires", "discard"])
    assert.throws(
      () => C.validate({ ...old, [field]: "2025-01-01" }, [m, old]),
      /label date/i,
    );
  C.validate({ ...old, discard: "2025-01-02" }, [m, old]);
});
