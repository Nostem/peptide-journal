"use strict";
const forms = [
  "Single-dose pen",
  "Single-dose vial",
  "Multi-dose pen",
  "Multi-dose vial",
  "Reconstituted vial",
];
const fields = {
  weight: "Weight",
  waist: "Waist (in)",
  fat: "Body fat (%)",
  sys: "Systolic (mmHg)",
  dia: "Diastolic (mmHg)",
  pulse: "Pulse (bpm)",
  glucose: "Glucose (mg/dL)",
  a1c: "A1c (%)",
  insulin: "Insulin (µIU/mL)",
  ldl: "LDL (mg/dL)",
  hdl: "HDL (mg/dL)",
  tg: "Triglycerides (mg/dL)",
  appetite: "Appetite",
  energy: "Energy",
  nausea: "Nausea",
  custom: "Other result",
};
const scales = ["appetite", "energy", "nausea"];
function need(condition, msg) {
  if (!condition) throw Error(msg);
}
function now() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function day(s) {
  const d = new Date(s + "T00:00Z");
  need(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      isFinite(+d) &&
      d.toISOString().slice(0, 10) === s,
    "Check the date.",
  );
  return +d;
}
function nextDate(m, today) {
  if (!m.start || !m.every) return "";
  const a = day(m.start),
    step = 86400000 * Number(m.every);
  return new Date(a + Math.max(0, Math.ceil((day(today) - a) / step)) * step)
    .toISOString()
    .slice(0, 10);
}
// Decimal inputs are millionths. Mass is additionally scaled to mcg. Never round a volume.
const S = 1000000n;
function num(x, zero = false) {
  need(
    typeof x === "string" && /^\d{1,8}(\.\d{1,6})?$/.test(x),
    "Enter a positive number with a leading digit and up to 6 decimal places.",
  );
  const [a, b = ""] = x.split(".");
  const n = BigInt(a) * S + BigInt(b.padEnd(6, "0"));
  need(zero || n > 0n, "Enter a positive number.");
  return n;
}
function mass(a, u) {
  need(["mg", "mcg"].includes(u), "Choose mg or mcg as the unit.");
  return num(a) * (u === "mg" ? 1000n : 1n);
}
function decimal(n, digits) {
  const str = (n < 0n ? -n : n).toString().padStart(digits + 1, "0");
  return (
    (n < 0n ? "-" : "") +
    str.slice(0, -digits) +
    ("." + str.slice(-digits)).replace(/0+$/, "").replace(/\.$/, "")
  );
}
function checkVolume({ amount, unit, strength, total, final }) {
  let top = mass(amount, unit),
    bottom;
  if (strength) {
    need(!total && !final, "Use one concentration source.");
    bottom = num(strength) * 1000n;
    top *= S;
  } else {
    need(
      total && final,
      "Enter the label concentration or both total mass and confirmed final volume.",
    );
    bottom = num(total) * 1000n;
    need(top <= bottom, "Amount exceeds total vial content.");
    top *= num(final);
  }
  need(
    top % bottom === 0n,
    "No exact result within six decimals. Ask your pharmacist; do not round.",
  );
  return decimal(top / bottom, 6);
}
// All calculations stay rational until display. A U-100 mark is a volume
// graduation, never the mass of a peptide. No float rounding or clamping.
const scalesU100 = Object.freeze({
  30: ["0.5", "1"],
  50: ["1"],
  100: ["1", "2"],
});
function exact(n, d) {
  if ((n * S) % d === 0n) return decimal((n * S) / d, 6);
  let a = n,
    b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  return `${n / a}/${d / a}`;
}
function concentrationRatio({ mode, total, added, final, strength }) {
  need(
    mode === "ready" || mode === "powder",
    "Choose powder or prepared solution.",
  );
  if (mode === "ready") {
    need(
      !added && !total && !final,
      "Use only a confirmed concentration for a prepared vial.",
    );
    return [num(strength), S];
  }
  const vial = num(total);
  const diluent = added === undefined ? null : num(added);
  need(
    Boolean(final) !== Boolean(strength),
    "Confirm either the final volume or the final concentration.",
  );
  const ratio = final ? [vial, num(final)] : [num(strength), S];
  // Conservative consistency check for both explicit and implied final volume.
  need(
    diluent === null || vial * ratio[1] >= diluent * ratio[0],
    "Final volume is smaller than the diluent added. Check the label and amounts with your pharmacist.",
  );
  return ratio;
}
function concentration(x) {
  return exact(...concentrationRatio(x));
}
function calculate(x) {
  const [nc, dc] = concentrationRatio(x),
    dose = mass(x.amount, x.unit),
    vial = x.mode === "powder" ? mass(x.total, "mg") : null;
  need(
    !vial || dose <= vial,
    "Prescribed amount exceeds the total vial mass. Check the label and units.",
  );
  const n = dose * dc,
    d = S * 1000n * nc;
  const result = {
    concentration: exact(nc, dc),
    volume: exact(n, d),
    count: vial ? String(vial / dose) : "",
    mark: "",
    warning: "",
  };
  if (!x.capacity || !x.step) {
    result.warning =
      "Select both the U-100 barrel and the smallest printed interval.";
    return result;
  }
  need(
    Object.hasOwn(scalesU100, x.capacity) &&
      scalesU100[x.capacity].includes(x.step),
    "Check the syringe capacity and printed interval.",
  );
  const marks = 100n * n;
  if (marks > d * BigInt(x.capacity))
    result.warning =
      "Volume exceeds this barrel. No mark shown. Check with your pharmacist.";
  else if ((marks * S) % (d * num(x.step)) !== 0n)
    result.warning =
      "Between printed marks. Do not round. Check with your pharmacist.";
  else result.mark = exact(marks, d);
  return result;
}
function used(v, rows) {
  return rows.filter(
    (x) => x.kind === "dose" && x.vial === v.id && x.void !== "yes",
  );
}
function single(v) {
  return v.form.startsWith("Single");
}
function balance(v, rows) {
  const ds = used(v, rows);
  if (single(v) && ds.length) return "0";
  return decimal(
    mass(v.total, "mg") -
      ds.reduce((sum, x) => sum + mass(x.amount, x.unit), 0n),
    9,
  );
}
function stock(v, rows) {
  const remaining = balance(v, rows);
  const state =
    v.closed === "yes"
      ? "Discarded"
      : Number(remaining) <= 0
        ? "Depleted"
        : v.opened || v.mixed || used(v, rows).length
          ? "In use"
          : "Unopened";
  return {
    state,
    remaining,
    waiting: v.form === forms[4] && !v.mixed,
    fill:
      state === "Discarded"
        ? 0
        : Math.max(0, Math.min(1, Number(remaining) / Number(v.total))),
  };
}
function tags(v, rows, quantity) {
  need(/^(?:[1-9]\d?|100)$/.test(quantity), "Enter a quantity from 1 to 100.");
  const prefix = v.form?.includes("pen") ? "Pen" : "Vial";
  const re = new RegExp("^" + prefix + " (\\d+)$", "i");
  let top = 0n;
  for (const a of rows) {
    if (a.kind !== "vial" || a.med !== v.med) continue;
    const match = re.exec(a.tag);
    if (match && BigInt(match[1]) > top) top = BigInt(match[1]);
  }
  return Array.from(
    { length: Number(quantity) },
    () => prefix + " " + String(++top).padStart(2, "0"),
  );
}
function validate(x, rows) {
  need(
    /^[0-9a-f]{32}$/.test(x.id) &&
      ["med", "vial", "dose", "check"].includes(x.kind),
    "Invalid record.",
  );
  const old = rows.find((a) => a.id === x.id),
    rest = rows.filter((a) => a.id !== x.id),
    find = (id) => rest.find((a) => a.id === id);
  need(!old || old.kind === x.kind, "Record type changed.");
  need(
    /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(x.at),
    "Check date and time.",
  );
  day(x.at.slice(0, 10));
  if (["check", "dose"].includes(x.kind))
    need(x.at <= now(), "Cannot log a future event.");
  if (x.kind === "med") {
    need(x.name?.trim(), "Enter a medication name.");
    need(
      !rest.some(
        (a) =>
          a.kind === "med" && a.name.toLowerCase() === x.name.toLowerCase(),
      ),
      "That name already exists.",
    );
    if (old && rest.some((a) => a.med === x.id))
      need(old.name === x.name, "Name locked for linked containers.");
    if (x.start || x.every) {
      day(x.start);
      need(
        /^[1-9]\d{0,2}$/.test(x.every),
        "Enter an interval in whole days and a start date, or leave both blank.",
      );
    }
  }
  if (x.kind === "vial") {
    const m = find(x.med);
    need(m?.kind === "med", "Choose a medication.");
    need(
      x.tag?.trim() && forms.includes(x.form),
      "Enter a unique container name and type.",
    );
    need(
      !rest.some(
        (a) =>
          a.kind === "vial" &&
          a.med === x.med &&
          a.tag.toLowerCase() === x.tag.toLowerCase(),
      ),
      "That container name already exists.",
    );
    const ds = used(x, rows);
    if (old && rows.some((a) => a.vial === x.id))
      need(
        x.med === old.med && x.form === old.form,
        "Medication and type are locked for linked records.",
      );
    num(x.total);
    if (x.strength) num(x.strength);
    const mixed = x.form === forms[4];
    need(
      !mixed || !/mounjaro/i.test(m.name),
      "Mounjaro is supplied as a solution.",
    );
    need(
      mixed || !x.mixed,
      "Only record reconstitution for a reconstituted vial.",
    );
    for (const k of ["mixed", "opened", "expires", "discard"])
      if (x[k]) day(x[k]);
    for (const k of ["mixed", "opened"])
      if (x[k])
        need(
          x[k] <= now().slice(0, 10),
          "Opening and mixing cannot be in the future.",
        );
    need(
      Number(balance(x, rows)) >= 0 &&
        ds.every((a) => mass(a.amount, a.unit) <= mass(x.total, "mg")),
      "Total below logged usage.",
    );
    if (
      x.mixed &&
      (x.mixed !== old?.mixed ||
        x.expires !== old?.expires ||
        x.discard !== old?.discard)
    ) {
      for (const k of ["expires", "discard"])
        if (x[k])
          need(
            x.mixed <= x[k],
            "Reconstitution is after a label date. Check the dates.",
          );
    }
    for (const a of ds) dates(x, a);
  }
  if (x.kind === "dose") {
    const v = find(x.vial);
    need(v?.kind === "vial", "Select a container.");
    const m = find(v.med);
    need(m?.kind === "med", "Missing medication.");
    if (x.void === "yes") {
      need(old, "Cannot void a new entry.");
      return;
    }
    const ds = used(v, rest);
    const n = mass(x.amount, x.unit);
    need(
      !rest.some(
        (a) =>
          a.kind === "dose" &&
          a.void !== "yes" &&
          a.at === x.at &&
          find(a.vial)?.med === v.med,
      ),
      "Already logged this medication at that time. Check History.",
    );
    if (!old || old.vial !== x.vial || old.void === "yes")
      need(
        v.closed !== "yes" && m.paused !== "yes",
        "This container or medication is inactive.",
      );
    need(!single(v) || !ds.length, "Single-dose container already used.");
    need(
      n <= mass(v.total, "mg") && Number(balance(v, [...rest, x])) >= 0,
      "Amount exceeds available stock. Check mass and unit.",
    );
    dates(v, x);
  }
  if (x.kind === "check") {
    need(
      Object.keys(fields).some((k) => x[k]) || x.notes?.trim(),
      "Enter a reading or note.",
    );
    for (const k of Object.keys(fields))
      if (x[k]) {
        num(x[k], scales.includes(k) || k === "custom");
        if (scales.includes(k)) need(/^[0-5]$/.test(x[k]), "Use 0 to 5.");
      }
    if (x.weight) need(["lb", "kg"].includes(x.weightUnit), "Choose lb or kg.");
    if (x.custom)
      need(x.marker?.trim() && x.units?.trim(), "Name the marker and unit.");
    if (x.sys || x.dia)
      need(x.sys && x.dia, "Enter both blood pressure readings.");
  }
}
function dates(v, d) {
  const t = d.at.slice(0, 10);
  if (v.form === forms[4])
    need(v.mixed, "Record the reconstitution date first.");
  for (const k of ["opened", "mixed"])
    if (v[k]) need(t >= v[k], "Entry predates opening or preparation.");
  for (const k of ["expires", "discard"])
    if (v[k])
      need(
        t <= v[k],
        "Entry after a label cutoff. Check dates; record exceptions as a note.",
      );
}
function encode(x) {
  return (
    "---\n" +
    Object.entries(x)
      .map(([k, v]) => "pj_" + k + ": " + JSON.stringify(v))
      .join("\n") +
    "\n---\n# Peptide Journal · " +
    x.kind +
    "\n\nEdit using the Peptide Journal dashboard.\n"
  );
}
function canonical(text) {
  return (
    text
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .trimEnd() + "\n"
  );
}
function compatible(x, expected, current) {
  // A measurement is self-contained. Medication data forms one linked ledger.
  const dependencies = (entries) =>
    entries.filter(
      (a) => a.id === x.id || (x.kind !== "check" && a.kind !== "check"),
    );
  return (
    JSON.stringify(dependencies(expected)) ===
    JSON.stringify(dependencies(current))
  );
}
function decode(text) {
  text = canonical(text);
  const x = {};
  for (const line of text.split("\n").slice(1)) {
    if (line === "---") break;
    const a = /^pj_([a-zA-Z][a-zA-Z0-9]*): (.+)$/.exec(line);
    need(a, "Unexpected field.");
    const value = JSON.parse(a[2]);
    need(typeof value === "string", "Invalid value.");
    x[a[1]] = value;
  }
  need(
    text === encode(x) && /^[a-f0-9]{32}$/.test(x.id),
    "Record changed outside the journal.",
  );
  return x;
}
function replace(current, expected, x) {
  need(
    canonical(current) === canonical(expected),
    "Record changed. Keep a copy of the unsaved draft before you cancel and reopen.",
  );
  return encode(x);
}
module.exports = {
  forms,
  fields,
  scales,
  now,
  nextDate,
  checkVolume,
  scalesU100,
  concentration,
  calculate,
  balance,
  stock,
  tags,
  single,
  used,
  validate,
  encode,
  decode,
  compatible,
  replace,
};
