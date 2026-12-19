// Standalone: this component receives no store, journal entries or settings.
function renderCalculator(
  root,
  { el, btn, line, hint, group, input, section },
) {
  const page = line(root, "", "pj-calculator");
  function render(mode) {
    const powder = mode === "powder";
    page.replaceChildren();
    root.parentElement.scrollTop = 0;
    const top = group(page);
    el(top, "h2", "", powder ? "Reconstitution" : "Prepared solution");
    btn(top, "Reset", () => render(mode), "pj-link");
    const tabs = line(page, "", "pj-switch");
    for (const [name, key] of [
      ["Powder", "powder"],
      ["Prepared", "ready"],
    ]) {
      const b = btn(tabs, name, () => {
        if (key !== mode) render(key);
      });
      b.setAttribute("aria-pressed", String(mode === key));
    }
    const body = line(page, "", "pj-math");
    const pick = (parent, key, title, choices) =>
      input(parent, key, title, "text", "", [["", "Select"], ...choices]);
    const value = (parent, key, title) => input(parent, key, title, "decimal");
    function presets(f, suffix, options) {
      const g = line(f.parentElement.parentElement, "", "pj-presets");
      for (const n of options)
        btn(g, n + " " + suffix, () => {
          f.value = n;
          f.dispatchEvent(
            new f.ownerDocument.defaultView.Event("input", { bubbles: true }),
          );
        });
    }
    let total, final, strength;
    if (powder) {
      total = value(body, "total", "Peptide in vial (mg)");
      presets(total, "mg", ["1", "5", "10", "15"]);
      final = value(body, "final", "Final volume after mixing (mL)");
      presets(final, "mL", ["0.5", "1", "2", "3"]);
      hint(
        body,
        "Use the total solution volume, which can differ from the liquid added.",
      );
    } else {
      strength = value(body, "strength", "Concentration (mg/mL)");
      hint(body, "For prepared vials only. Not for pens or pen clicks.");
    }
    section(body, "Prescribed amount");
    const pair = group(body),
      amount = value(pair, "amount", "Amount"),
      unit = pick(pair, "unit", "Unit", ["mg", "mcg"]);
    section(body, "U-100 syringe");
    const scale = group(body);
    const capacity = pick(scale, "capacity", "Barrel", [
      ["30", "30 units · 0.3 mL"],
      ["50", "50 units · 0.5 mL"],
      ["100", "100 units · 1 mL"],
    ]);
    const step = pick(scale, "step", "Smallest line", []);
    step.disabled = true;
    function steps() {
      step.replaceChildren();
      el(step, "option", "", "Select").value = "";
      for (const s of C.scalesU100[capacity.value] || [])
        el(step, "option", "", s + (s === "2" ? " units" : " unit")).value = s;
      step.disabled = !capacity.value;
    }
    const output = line(page, "", "pj-output");
    output.setAttribute("aria-live", "polite");
    output.setAttribute("aria-atomic", "true");
    const clean = (a) => a?.value.trim() || "";
    let previousUnit = "";
    function update() {
      if (previousUnit && previousUnit !== unit.value) amount.value = "";
      previousUnit = unit.value;
      output.replaceChildren();
      const data = {
        mode,
        total: clean(total),
        final: clean(final),
        strength: clean(strength),
        amount: clean(amount),
        unit: unit.value,
        capacity: capacity.value,
        step: step.value,
      };
      output.hidden = true;
      if (
        (powder ? !data.total || !data.final : !data.strength) ||
        !data.amount ||
        !data.unit ||
        !data.capacity ||
        !data.step
      )
        return;
      output.hidden = false;
      try {
        const result = C.calculate(data);
        if (!result.mark) {
          line(output, result.warning, "pj-warn");
          return;
        }
        line(
          output,
          `${result.mark} U-100 syringe ${result.mark === "1" ? "unit" : "units"}`,
          "pj-mark-label",
        );
        drawScale(
          output,
          Number(data.capacity),
          Number(data.step),
          result.mark,
        );
      } catch (e) {
        line(output, e.message, "pj-warn");
      }
    }
    function changed(e) {
      if (e.target === capacity) steps();
      update();
    }
    body.addEventListener("input", changed);
    body.addEventListener("change", changed);
    update();
  }
  render("powder");
}
function drawScale(parent, capacity, step, mark) {
  const doc = parent.ownerDocument,
    ns = "http://www.w3.org/2000/svg";
  function add(p, tag, attrs, label) {
    const s = doc.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs))
      s.setAttribute(key, String(value));
    if (label !== undefined) s.textContent = String(label);
    p.append(s);
    return s;
  }
  const svg = add(parent, "svg", {
    class: "pj-drawing",
    viewBox: "0 0 360 112",
    role: "img",
    "aria-label": `U-100, ${capacity} units, ${step} per line. ${mark ? "Highlighted mark " + mark : "No mark selected."}`,
  });
  const x = (n) => 33 + (284 * n) / capacity;
  const major = capacity === 100 ? 10 : 5;
  add(svg, "path", {
    class: "pj-outline",
    d: "M2 48H19 M19 44H26V52H19Z M26 38H33V58H26Z M317 20V77 M317 43H348V53H317 M348 30H354V66H348Z",
  });
  add(svg, "rect", {
    x: 33,
    y: 28,
    width: 284,
    height: 40,
    rx: 2,
    class: "pj-outline",
  });
  if (mark)
    add(svg, "rect", {
      x: 33,
      y: 29,
      width: x(Number(mark)) - 33,
      height: 38,
      class: "pj-liquid",
    });
  for (let i = 0; i <= capacity / step; i++) {
    const n = i * step,
      main = n % major === 0;
    add(svg, "line", {
      x1: x(n),
      x2: x(n),
      y1: main ? 41 : 54,
      y2: 68,
      class: "pj-graduation" + (main ? " pj-major" : ""),
    });
    if (main) add(svg, "text", { x: x(n), y: 86, "text-anchor": "middle" }, n);
  }
  if (mark) {
    const pos = x(Number(mark));
    add(svg, "path", {
      class: "pj-mark",
      d: `M${pos} 24v46 M${pos - 5} 16h10l-5 7Z`,
    });
  }
  add(
    svg,
    "text",
    { x: 175, y: 108, "text-anchor": "middle", class: "pj-caption" },
    `U-100  ·  ${step} ${step === 2 ? "units" : "unit"} per line`,
  );
}
