// Inventory is evicted and recomputed with the current journal snapshot.
function renderSupply(
  body,
  rows,
  { el, btn, line, hint, section, group, date, form, schedule, cutoff },
) {
  const meds = rows
    .filter((x) => x.kind === "med")
    .sort((a, b) => a.name.localeCompare(b.name));
  const plans = new Map(meds.map((m) => [m.id, m]));
  const links = group(body);
  btn(links, "Add peptide", () => form("med"));
  if (!meds.length) {
    hint(
      body,
      "Start with the peptide or medication name. Then add the vials or pens you have.",
    );
    return;
  }
  btn(links, "Add vial / pen", () => form("vial"), "pj-main");
  const states = new Map(
    ["In use", "Unopened", "Depleted", "Discarded"].map((k) => [k, []]),
  );
  const vials = rows
    .filter((x) => x.kind === "vial")
    .sort(
      (a, b) =>
        plans.get(a.med).name.localeCompare(plans.get(b.med).name) ||
        a.tag.localeCompare(b.tag, undefined, { numeric: true }),
    );
  const seen = new Set();
  const duplicates = new Set();
  for (const v of vials) {
    const status = C.stock(v, rows);
    states.get(status.state).push({ v, ...status });
    const key = v.med + ":" + v.tag.toLowerCase();
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  if (!vials.length)
    hint(
      body,
      "No stock yet. Add one item or an entire box. Each vial or pen has its own record.",
    );
  if (duplicates.size)
    line(
      body,
      "Repeated names after sync. Edit the labels so you can distinguish the items.",
      "pj-warn",
    );
  for (const [state, entries] of states) {
    const archived = state === "Depleted" || state === "Discarded";
    if (!entries.length) continue;
    const block = el(
      body,
      archived ? "details" : "section",
      archived ? "pj-archive" : "pj-stock-group",
    );
    block.dataset.state = state;
    const heading = el(block, archived ? "summary" : "h3", "", state);
    el(heading, "span", "pj-tally", String(entries.length));
    for (const { v, remaining, waiting, fill } of entries) {
      const m = plans.get(v.med),
        row = el(block, "article", "pj-stock-item");
      const pen = v.form.includes("pen");
      stockArt(row, pen, fill, waiting, state);
      const info = line(row, "", "pj-stock-info");
      line(info, m.name + " · " + v.tag, "pj-strong");
      const kind = waiting ? "Powder vial" : v.form;
      hint(
        info,
        kind +
          (m.paused === "yes" ? " · paused" : "") +
          (v.lot ? " · Lot " + v.lot : ""),
      );
      line(
        info,
        archived
          ? `${v.total} mg originally`
          : waiting
            ? `${v.total} mg · powder`
            : `${remaining} mg of ${v.total} mg · estimated`,
        "pj-good",
      );
      if (v.strength && !waiting) hint(info, v.strength + " mg/mL");
      for (const [k, t] of [
        ["mixed", "Reconstituted"],
        ["opened", "Opened"],
        ["expires", "Expires"],
        ["discard", "Discard"],
      ])
        if (v[k]) hint(info, t + " · " + date(v[k]));
      if (v.notes) hint(info, v.notes);
      if (!archived && cutoff(v)) line(info, cutoff(v), "pj-warn");
      if (!archived && fill <= 0.2)
        line(info, "Low stock · 20% or less", "pj-warn");
      if (Number(remaining) < 0 || (C.single(v) && C.used(v, rows).length > 1))
        line(info, "Conflicting entries. Check History.", "pj-warn");
      const actions = line(info, "", "pj-stock-actions");
      if (waiting && !archived)
        btn(actions, "Reconstitute", () => form("vial", v, true), "pj-prepare");
      btn(actions, "Edit", () => form("vial", v), "pj-link");
    }
  }
  section(body, "Peptides & plans");
  for (const m of meds) {
    const p = line(body, "", "pj-plan");
    const r = group(p);
    line(r, m.name + (m.paused === "yes" ? " · paused" : ""), "pj-strong");
    btn(r, "Edit plan", () => form("med", m), "pj-link");
    if (m.plan) line(p, m.plan);
    if (m.start) hint(p, `Every ${m.every} days from ${date(m.start)}`);
    btn(p, m.start ? "Edit schedule" : "Schedule doses", () => schedule(m), "pj-link");
    if (m.notes) hint(p, m.notes);
  }
  hint(
    body,
    "Fill shows estimated medication remaining, not measured liquid. Single-dose items move to Depleted after one log. Dates come from your label.",
  );
}
function stockArt(parent, pen, fill, dry, state) {
  const doc = parent.ownerDocument,
    ns = "http://www.w3.org/2000/svg";
  function add(p, tag, attrs) {
    const e = doc.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    p.append(e);
    return e;
  }
  const icon = add(parent, "svg", {
    class: "pj-stock-art",
    viewBox: "0 0 48 78",
    "data-fill": fill,
    "aria-hidden": "true",
  });
  const path = (d, cls) => add(icon, "path", { d, class: cls });
  const rect = (x, y, width, height, rx, cls) =>
    add(icon, "rect", { x, y, width, height, rx, class: cls });
  if (pen) {
    rect(18, 3, 12, 7, 2, "pj-case");
    rect(14, 10, 20, 58, 5, "pj-glass");
    rect(14, 10, 20, 18, 4, "pj-cap");
    path("M18 16h12M18 21h12", "pj-engrave");
    rect(18, 32, 12, 30, 2, "pj-case");
    rect(18, 62 - 30 * fill, 12, 30 * fill, 1, "pj-level");
    path("M20 69v5h8v-5", "pj-glass");
  } else {
    path(
      "M14 17h20v8q0 3 5 6q4 2 4 8v28q0 6-6 6H11q-6 0-6-6V39q0-6 4-8q5-3 5-6Z",
      "pj-glass",
    );
    rect(10, 9, 28, 10, 3, "pj-cap");
    path("M14 23h20", "pj-rule");
    if (dry && fill) {
      path("M9 63l7-3 7 2 10-4 6 3v6q0 2-3 2H12q-3 0-3-2Z", "pj-level");
      path("M15 55h2M23 57h2M30 53h2", "pj-rule");
    } else if (fill) {
      rect(
        9,
        69 - 33 * fill,
        30,
        33 * fill,
        Math.min(3, 16 * fill),
        "pj-level",
      );
    }
    path("M29 41h10M33 48h6M29 55h10", "pj-rule");
  }
  if (state === "Discarded") path("M5 65L43 19", "pj-slash");
}
