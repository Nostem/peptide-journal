function mount(root, store, startCalc = false, plugin) {
  const doc = root.ownerDocument;
  function el(parent, tag, cls = "", text = "") {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    e.textContent = text;
    parent.append(e);
    return e;
  }
  function btn(p, t, fn, c = "") {
    const b = el(p, "button", c, t);
    b.type = "button";
    b.onclick = fn;
    return b;
  }
  const line = (p, t, c = "") => el(p, "div", c, t),
    hint = (p, t) => line(p, t, "pj-hint"),
    section = (p, t) => el(p, "h3", "", t),
    group = (p) => line(p, "", "pj-row");
  function svg(p, view, paths) {
    const n = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    n.setAttribute("viewBox", view);
    n.setAttribute("aria-hidden", "true");
    for (const d of paths) {
      const path = doc.createElementNS(n.namespaceURI, "path");
      path.setAttribute("d", d);
      n.append(path);
    }
    p.append(n);
    return n;
  }
  function input(p, k, label, type = "text", value = "", options = []) {
    const w = el(p, "label", "pj-label");
    el(w, "span", "", label);
    const a = el(
      w,
      options.length ? "select" : type === "area" ? "textarea" : "input",
    );
    a.name = k;
    if (options.length) {
      for (const o of options) {
        const [v, t] = Array.isArray(o) ? o : [o, o];
        el(a, "option", "", t).value = v;
      }
    } else if (type !== "area") {
      a.type = type === "decimal" ? "text" : type;
      if (type === "decimal") a.inputMode = "decimal";
    }
    a.value = value || "";
    a.autocomplete = "off";
    a.spellcheck = false;
    return a;
  }
  const date = (t) =>
    t
      ? new Date(t.slice(0, 10) + "T12:00").toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "—";
  const stamp = (t) => date(t) + " · " + t.slice(11, 16),
    today = () => C.now().slice(0, 10);
  const names = {
    med: "peptide",
    vial: "vial / pen",
    dose: "dose",
    check: "check-in",
  };
  const navNames = ["Today", "Supply", "History", "Trends", "Calculate"];
  const icons = [
    "M3 10L12 3L21 10V21H15V14H9V21H3Z",
    "M7 3H17V7H7Z M8 7V10L6 12V21H18V12L16 10V7 M7 14H17",
    "M3 11A9 9 0 1 1 5 18 M3 5V11H9 M12 7V12L16 15",
    "M3 4V20H21 M6 15L11 10L14 13L21 5",
    "M5 2H19V22H5Z M8 6H16 M9 11H10 M14 11H15 M9 15H10 M14 15H15 M9 19H10 M14 19H15",
  ];
  let rows = [],
    tab = 0,
    inForm = false,
    saving = false,
    ready = false,
    stopped = false,
    seq = 0,
    lastDay = today(),
    calendarDay = null,
    pending,
    dirty = false;
  const list = (k) => rows.filter((x) => x.kind === k),
    find = (id) => rows.find((x) => x.id === id),
    doses = () => list("dose").filter((d) => d.void !== "yes"),
    medOf = (d) => find(find(d.vial).med),
    title = (v) => find(v.med).name + " · " + v.tag;
  const active = (v) =>
    v.closed !== "yes" &&
    find(v.med).paused !== "yes" &&
    Number(C.balance(v, rows)) > 0;
  const loggable = (v) => active(v) && !C.stock(v, rows).waiting;
  root.replaceChildren();
  root.classList.add("pj");
  const scroller = line(root, "", "pj-body"),
    body = line(scroller, "", "pj-wrap"),
    nav = el(root, "nav", "pj-nav");
  nav.setAttribute("aria-label", "Journal");
  const buttons = navNames.map((name, i) => {
    const b = btn(nav, "", () => leave(() => go(i), i === 4));
    svg(b, "0 0 24 24", [icons[i]]);
    el(b, "span", "", name);
    return b;
  });
  function leave(fn, independent = false) {
    if (saving || (!ready && !independent)) return;
    if (inForm && dirty) {
      const box = line(body, "", "pj-confirm");
      line(box, "Discard unsaved changes?");
      btn(box, "Keep editing", () => box.remove());
      btn(box, "Discard", () => {
        dirty = false;
        fn();
      }, "pj-danger");
      box.scrollIntoView({ block: "nearest" });
      return;
    }
    fn();
  }
  function clear(t) {
    body.oninput = null;
    body.replaceChildren();
    scroller.scrollTop = 0;
    const h = group(body);
    el(h, "h2", "", t);
    return h;
  }
  function go(n) {
    tab = n;
    inForm = false;
    dirty = false;
    if (n === 4) {
      ++seq;
      pending = null;
      ready = true;
      rows = [];
      buttons.forEach((b, i) =>
        b.setAttribute("aria-current", i === 4 ? "page" : "false"),
      );
      calculator();
      return;
    }
    ready = false;
    load();
  }
  async function load(silent = false) {
    if (stopped || inForm || saving) return;
    const serial = ++seq;
    const y = scroller.scrollTop;
    try {
      const data = await store.read();
      if (serial !== seq || stopped || inForm) return;
      rows = data;
      ready = true;
      if (!silent || lastDay !== today()) calendarDay = null;
      lastDay = today();
      buttons.forEach((b, i) => {
        b.disabled = false;
        b.setAttribute("aria-current", tab === i ? "page" : "false");
      });
      const panel = silent && tab === 0 && body.querySelector(".pj-appearance");
      const focusIndex = panel ? Array.from(panel.querySelectorAll("input,button"))
        .indexOf(doc.activeElement) : -1;
      [home, supply, history, trends, calculator][tab]();
      if (panel) {
        body.querySelector(".pj-appearance-toggle").click();
        body.querySelector(".pj-appearance").querySelectorAll("input,button")[focusIndex]
          ?.focus({ preventScroll: true });
      }
      if (silent) scroller.scrollTop = y;
      if (pending) {
        const a = pending;
        pending = null;
        quick(a);
      }
    } catch (err) {
      if (serial !== seq || stopped || inForm) return;
      ready = false;
      clear("Check your journal");
      line(body, err.message, "pj-warn");
      btn(body, "Retry", () => load());
      helpFeedback();
    }
  }
  function quick(a) {
    if (a === "calc") {
      leave(() => go(4), true);
      return;
    }
    if (tab === 4 && !saving) {
      pending = a;
      go(0);
      return;
    }
    if (!ready) {
      pending = a;
      return;
    }
    leave(() => form(a));
  }
  function readings(x) {
    return Object.keys(C.fields)
      .filter((k) => x[k])
      .map((k) => [
        k === "weight"
          ? "Weight (" + x.weightUnit + ")"
          : k === "custom"
            ? x.marker + " (" + x.units + ")"
            : C.fields[k],
        x[k],
      ]);
  }
  function summary(x) {
    if (x.kind === "dose")
      return `${x.void === "yes" ? "Voided · " : ""}${title(find(x.vial))} · ${x.amount} ${x.unit}${x.site ? " · " + x.site : ""}`;
    return (
      readings(x)
        .map(([k, v]) => k + ": " + v)
        .join(" · ") || "Note"
    );
  }
  function item(x, edit = true) {
    const p = line(body, "", "pj-entry");
    hint(p, stamp(x.at));
    line(p, summary(x), "pj-strong");
    if (x.notes) line(p, x.notes, "pj-note");
    if (edit && x.void !== "yes")
      btn(p, "Edit " + names[x.kind], () => form(x.kind, x), "pj-link");
  }
  // UTC here represents calendar days, not instants. The journal stores local dates.
  function dayOffset(iso, days) {
    const d = new Date(iso + "T00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function doseCalendar(plans) {
    const now = today();
    const cal = el(body, "section", "pj-calendar");
    cal.setAttribute("aria-label", "Dose calendar");
    const header = group(cal);
    const heading = section(header, "");
    heading.setAttribute("aria-live", "polite");
    function arrow(n, label) {
      const b = btn(header, n < 0 ? "‹" : "›", () => shift(n), "pj-month-arrow");
      b.setAttribute("aria-label", label);
      return b;
    }
    const prev = arrow(-1, "Previous month"), next = arrow(1, "Next month");
    const grid = line(cal, "", "pj-month");
    const legend = line(cal, "", "pj-legend");
    el(legend, "span", "pj-planned-key", "Scheduled");
    el(legend, "span", "pj-logged-key", "Logged");
    const reset = btn(legend, "Today", () => draw(now, true), "pj-link");
    reset.setAttribute("aria-label", "Back to today");
    const info = line(cal, "", "pj-day-info");
    info.setAttribute("aria-live", "polite");
    const logs = new Map();
    for (const d of doses()) {
      const key = d.at.slice(0, 10);
      if (!logs.has(key)) logs.set(key, []);
      logs.get(key).push(d);
    }
    const activePlans = plans.filter((m) => m.start && m.every);
    const monthFormat = new Intl.DateTimeFormat(undefined, {
      month: "long", year: "numeric", timeZone: "UTC", calendar: "gregory",
    });
    const weekFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
    let selected;
    function shift(n, focus = false) {
      const d = new Date(selected.slice(0, 7) + "-01T00:00Z");
      d.setUTCMonth(d.getUTCMonth() + n);
      if (d.getUTCFullYear() < 1 || d.getUTCFullYear() > 9999) return;
      const first = d.toISOString().slice(0, 10);
      d.setUTCMonth(d.getUTCMonth() + 1, 0);
      draw(dayOffset(first, Math.min(+selected.slice(8), d.getUTCDate()) - 1), focus);
    }
    function draw(key, focus = false) {
      selected = calendarDay = key;
      const month = key.slice(0, 7);
      const first = new Date(month + "-01T00:00Z");
      heading.textContent = monthFormat.format(first);
      reset.disabled = key === now;
      prev.disabled = month === "0001-01";
      next.disabled = month === "9999-12";
      grid.replaceChildren();
      info.replaceChildren();
      for (let i = 0; i < 7; i++) {
        const label = el(grid, "span", "", weekFormat.format(Date.UTC(2023, 0, 1 + i)));
        label.setAttribute("aria-hidden", "true");
      }
      const offset = first.getUTCDay();
      for (let i = 0; i < offset; i++) el(grid, "span");
      first.setUTCMonth(first.getUTCMonth() + 1, 0);
      for (let i = 1; i <= first.getUTCDate(); i++) {
        const iso = month + "-" + String(i).padStart(2, "0");
        const planned = activePlans.filter((m) => C.nextDate(m, iso) === iso);
        const recorded = logs.get(iso) || [];
        const b = btn(grid, String(i), () => draw(iso, true), "pj-day");
        b.classList.toggle("is-planned", !!planned.length);
        b.classList.toggle("is-logged", !!recorded.length);
        if (iso === now) b.setAttribute("aria-current", "date");
        b.setAttribute("aria-pressed", String(iso === key));
        b.setAttribute("aria-label", `${date(iso)}, ${planned.length} scheduled, ${recorded.length} logged`);
        b.tabIndex = iso === key ? 0 : -1;
        if (iso !== key) continue;
        line(info, date(iso), "pj-strong");
        for (const m of planned) line(info, `Scheduled · ${m.name}`);
        for (const d of recorded)
          line(info, `Logged ${d.at.slice(11, 16)} · ${medOf(d).name} · ${d.amount} ${d.unit}`);
        if (!planned.length && !recorded.length)
          hint(info, "No doses scheduled or logged.");
      }
      if (focus) grid.querySelector('[tabindex="0"]').focus({ preventScroll: true });
    }
    grid.onkeydown = (e) => {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!delta && !["PageUp", "PageDown", "Home"].includes(e.key)) return;
      e.preventDefault();
      if (e.key === "Home") return draw(now, true);
      if (!delta) return shift(e.key === "PageUp" ? -1 : 1, true);
      const key = dayOffset(selected, delta);
      if (key >= "0001-01-01" && key <= "9999-12-31") draw(key, true);
    };
    draw(calendarDay || now);
  }
  function home() {
    const h = clear("Today");
    hint(
      h,
      new Date().toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    );
    const toggle = btn(h, "Appearance", () => {
      const open = slot.hidden;
      slot.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      slot.replaceChildren();
      if (open) pjAppearance(slot, plugin, () => { toggle.click(); toggle.focus(); });
    }, "pj-link pj-appearance-toggle");
    toggle.setAttribute("aria-expanded", "false");
    const slot = line(body, "");
    slot.hidden = true;
    const meds = list("med").filter((m) => m.paused !== "yes"),
      vs = list("vial");
    const actions = group(body);
    if (!meds.length) {
      btn(actions, "Add peptide", () => form("med"), "pj-main");
    } else if (!vs.some(active))
      btn(actions, "Add vial / pen", () => form("vial"), "pj-main");
    else if (!vs.some(loggable))
      btn(actions, "View supply", () => go(1), "pj-main");
    else btn(actions, "Log dose", () => form("dose"), "pj-main");
    btn(actions, "Check in", () => form("check"));
    if (!meds.length) {
      section(body, "Your journal");
      hint(
        body,
        "Add a prescription from its label, then register each pen or vial. Use Check in for weight, symptoms and labs, even on days without an injection.",
      );
      hint(
        body,
        "Records are plain Markdown in this vault. Review sync and plugin access before logging.",
      );
    } else {
      section(body, "Medication plan");
      for (const m of meds) {
        const p = line(body, "", "pj-entry");
        line(p, m.name, "pj-strong");
        if (m.plan) line(p, m.plan);
        const ds = doses().filter((d) => medOf(d).id === m.id),
          d = ds[0];
        const next = C.nextDate(m, today());
        if (next)
          line(
            p,
            `Next scheduled · ${next === today() ? "Today" : date(next)}${ds.some((x) => x.at.startsWith(next)) ? " · logged" : ""}`,
            "pj-good",
          );
        hint(
          p,
          d
            ? `Last logged ${stamp(d.at)} · ${d.amount} ${d.unit}${d.site ? " · " + d.site : ""}`
            : "No dose logged",
        );
        const count = vs.filter((v) => v.med === m.id && active(v)).length;
        hint(
          p,
          count
            ? `${count} container${count === 1 ? "" : "s"} in use or on hand`
            : "No active stock",
        );
      }
      for (const v of vs.filter(active)) {
        const text = cutoff(v);
        if (text) line(body, title(v) + " · " + text, "pj-warn");
      }
    }
    doseCalendar(meds);
    const weights = list("check").filter((x) => x.weight);
    if (weights.length) {
      const u = weights[0].weightUnit;
      section(body, "Weight · " + u);
      chart(
        body,
        weights
          .filter((x) => x.weightUnit === u)
          .map((x) => [x.at, x.weight])
          .reverse(),
        [],
        `Weight (${u})`,
      );
    }
    const recent = rows
      .filter((x) => ["dose", "check"].includes(x.kind) && x.void !== "yes")
      .slice(0, 3);
    if (recent.length) {
      section(body, "Recent entries");
      recent.forEach((x) => item(x, false));
      btn(body, "See history", () => go(2), "pj-link");
    }
    helpFeedback();
  }
  function helpFeedback() {
    const panel = el(body, "details", "pj-help");
    el(panel, "summary", "", "Help & Feedback");
    hint(
      panel,
      "Use fictional examples only. Never share health data, vault files or screenshots of your records. Nothing is attached automatically.",
    );
    const repo = "https://github.com/Nostem/peptide-journal";
    const email = "peptide-journal@agentmail.to";
    function link(label, url) {
      const a = el(panel, "a", "", label);
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    hint(panel, "GitHub reports are public and require sign-in.");
    link("Report a bug", repo + "/issues/new?template=bug.yml");
    link("Suggest a feature", repo + "/issues/new?template=feature.yml");
    hint(panel, "No GitHub account? Open a draft or copy the address into webmail.");
    link("Send private feedback", "mailto:" + email);
    const address = el(panel, "input");
    address.readOnly = true;
    address.setAttribute("aria-label", "Feedback email address");
    address.value = email;
    address.onfocus = address.onclick = () => address.select();
    hint(panel, "Optional support · GitHub and Ko-fi");
    link("Star on GitHub", repo);
    link("Support development", "https://ko-fi.com/nostem");
  }
  function cutoff(v) {
    const end = [v.expires, v.discard].filter(Boolean).sort()[0];
    if (!end) return "";
    const days = (Date.parse(end) - Date.parse(today())) / 86400000;
    return days <= 7
      ? (days < 0
          ? "Past label date"
          : days === 0
            ? "Label date today"
            : "Label date approaching") +
          " · " +
          date(end)
      : "";
  }
  function supply() {
    clear("Supply");
    renderSupply(body, rows, {
      el,
      btn,
      line,
      hint,
      section,
      group,
      date,
      form,
      schedule(m) {
        form("med", m);
        body.querySelector('[name="start"]')?.scrollIntoView({ block: "center" });
      },
      cutoff,
    });
  }
  function history() {
    clear("History");
    const f = input(body, "filter", "Show", "text", "All", [
      "All",
      "Doses",
      "Check-ins",
      ...list("med").map((m) => [m.id, m.name]),
    ]);
    const target = line(body, "");
    function draw() {
      while (target.nextSibling) target.nextSibling.remove();
      const a = rows.filter((x) =>
        x.kind === "dose"
          ? f.value === "All" || f.value === "Doses" || f.value === medOf(x).id
          : x.kind === "check" &&
            (f.value === "All" || f.value === "Check-ins"),
      );
      if (!a.length) hint(body, "No matching entries.");
      a.forEach((x) => item(x));
    }
    f.onchange = draw;
    draw();
  }
  function chart(p, pts, events, metricLabel) {
    if (!pts.length) return hint(p, "No readings in this range.");
    const wrap = line(p, "", "pj-plot"),
      top = group(wrap);
    const last = pts[pts.length - 1];
    line(top, last[1], "pj-value");
    hint(top, date(last[0]));
    if (pts.length < 2) {
      hint(wrap, "Add another reading to see a trend.");
      return;
    }
    const first = pts[0][0], lastTime = last[0];
    const time = (t) => Date.parse(t + "Z");
    const start = time(first), duration = time(lastTime) - start;
    const values = pts.map((point) => Number(point[1]));
    const lo = values.reduce((a, b) => Math.min(a, b));
    const hi = values.reduce((a, b) => Math.max(a, b));
    const x = (t) => 10 + 280 * (time(t) - start) / duration;
    // A shared timestamp has no elapsed time: separate readings by order instead.
    const points = pts.map(([t], i) => [
      duration ? x(t) : 10 + 280 * i / (pts.length - 1),
      hi === lo ? 50 : 78 - 56 * (values[i] - lo) / (hi - lo),
    ]);
    const frame = line(wrap, "", "pj-chart");
    const scale = line(frame, "", "pj-axis");
    for (const value of hi === lo ? [hi] : [hi, lo])
      line(scale, String(value), "pj-scale");
    const field = line(frame, "", "pj-field");
    const dot = ([a, b]) => `M${a} ${b}h0.01`;
    const s = svg(field, "0 0 300 100", [
      hi === lo ? "M10 50H290" : "M10 22H290 M10 78H290",
      "M" + points.join(" L"),
      points.length <= 32 ? points.map(dot).join(" ") : "",
      "", "",
    ]);
    s.classList.add("pj-trace");
    s.setAttribute("preserveAspectRatio", "none");
    const classes = ["guide", "series", "dots", "ring", "selected"];
    Array.from(s.children).forEach((path, i) => path.classList.add("pj-" + classes[i]));
    const dates = line(field, "", "pj-dates");
    for (const t of [first, lastTime]) {
      const label = !duration ? (dates.childElementCount ? "Last" : "First")
        : first.slice(0, 10) === lastTime.slice(0, 10) ? t.slice(11, 16)
        : new Date(t.slice(0, 10) + "T12:00").toLocaleDateString(undefined, {
            month: "short", day: "numeric",
            year: first.slice(0, 4) === lastTime.slice(0, 4) ? undefined : "numeric",
          });
      el(dates, "span", "", label);
    }
    const controls = line(wrap, "", "pj-inspect");
    const prev = btn(controls, "‹", () => select(index - 1));
    const count = line(controls, "", "pj-position");
    const next = btn(controls, "›", () => select(index + 1));
    prev.setAttribute("aria-label", "Previous reading");
    next.setAttribute("aria-label", "Next reading");
    top.setAttribute("aria-live", "polite");
    top.setAttribute("aria-atomic", "true");
    field.tabIndex = 0;
    field.setAttribute("role", "slider");
    field.setAttribute("aria-label", "Inspect reading");
    field.setAttribute("aria-valuemin", "1");
    field.setAttribute("aria-valuemax", String(pts.length));
    let index;
    function select(i) {
      index = Math.max(0, Math.min(i, pts.length - 1));
      const [t, value] = pts[index];
      top.firstChild.textContent = value;
      top.lastChild.textContent = stamp(t);
      count.textContent = `${index + 1} of ${pts.length} readings`;
      prev.disabled = index === 0;
      next.disabled = index === pts.length - 1;
      field.setAttribute("aria-valuenow", String(index + 1));
      field.setAttribute("aria-valuetext", `${metricLabel}: ${value}, ${stamp(t)}, ${count.textContent}`);
      s.children[3].setAttribute("d", dot(points[index]));
      s.children[4].setAttribute("d", dot(points[index]));
    }
    select(pts.length - 1);
    field.onkeydown = (e) => {
      const keys = { ArrowLeft: index - 1, ArrowDown: index - 1,
        ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: pts.length - 1 };
      if (typeof keys[e.key] !== "number") return;
      e.preventDefault();
      select(keys[e.key]);
    };
    function inspect(e) {
      const rect = s.getBoundingClientRect();
      const target = 300 * (e.clientX - rect.left) / rect.width;
      const height = 100 * (e.clientY - rect.top) / rect.height;
      let nearest = 0;
      for (let i = 1; i < points.length; i++) {
        const [px, py] = points[i], [nx, ny] = points[nearest];
        // Time determines the reading; use height to resolve simultaneous entries.
        if (Math.abs(px - target) < Math.abs(nx - target) ||
            (px === nx && Math.abs(py - height) < Math.abs(ny - height)))
          nearest = i;
      }
      if (nearest !== index) select(nearest);
    }
    field.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      field.setPointerCapture(e.pointerId);
      inspect(e);
    };
    field.onpointermove = (e) => {
      if (field.hasPointerCapture(e.pointerId)) inspect(e);
    };
    const dosesInView = events.filter(({ at }) => duration && at >= first && at <= lastTime);
    if (dosesInView.length) {
      const detail = el(wrap, "details", "pj-dose-key");
      const n = dosesInView.length;
      el(detail, "summary", "", `${n} logged dose${n === 1 ? "" : "s"} in this period`);
      hint(detail, "Each vertical line shows a recorded dose time.");
      const marks = svg(field, "0 0 300 100", [
        dosesInView.map(({ at }) => `M${x(at)} 5V95`).join(" "),
      ]);
      marks.setAttribute("preserveAspectRatio", "none");
      marks.classList.add("pj-dose-times");
      for (const d of dosesInView) hint(detail, stamp(d.at) + " · " + medOf(d).name);
    }
  }
  function trends() {
    clear("Trends");
    const f = group(body),
      period = input(f, "period", "Period", "text", "30", [
        ["7", "7 days"],
        ["30", "30 days"],
        ["90", "90 days"],
        ["all", "All time"],
      ]);
    const keys = [
      ...new Set(list("check").flatMap((x) => readings(x).map((a) => a[0]))),
    ];
    const metric = input(
      f,
      "metric",
      "Reading",
      "text",
      keys[0],
      keys.length ? keys : ["Weight"],
    );
    const graph = line(body, ""),
      report = line(body, "");
    const filtered = () =>
      rows.filter(
        (x) =>
          ["dose", "check"].includes(x.kind) &&
          x.void !== "yes" &&
          (period.value === "all" ||
            Date.parse(x.at.slice(0, 10)) >=
              Date.parse(today()) - (Number(period.value) - 1) * 86400000),
      );
    function draw() {
      graph.replaceChildren();
      report.replaceChildren();
      const a = filtered();
      const pts = a
        .filter((x) => x.kind === "check")
        .flatMap((x) =>
          readings(x)
            .filter((r) => r[0] === metric.value)
            .map((r) => [x.at, r[1]]),
        )
        .reverse();
      chart(
        graph,
        pts,
        a.filter((x) => x.kind === "dose"),
        metric.value,
      );
      btn(graph, "Visit summary", show, "pj-main");
      if (!pts.length) btn(graph, "Check in", () => form("check"));
    }
    function show() {
      report.replaceChildren();
      const log = filtered();
      const text = [
        "Peptide Journal · " + date(today()),
        period.selectedOptions[0].textContent,
        "Recorded plans",
        ...list("med").map(
          (m) =>
            m.name +
            (m.paused === "yes" ? " (paused)" : "") +
            " · " +
            (m.plan || "Not entered") +
            (m.every ? " · every " + m.every + " days from " + m.start : ""),
        ),
        "",
        "Recorded events",
        ...log.map(
          (x) =>
            stamp(x.at) + " — " + summary(x) + (x.notes ? " — " + x.notes : ""),
        ),
      ].join("\n");
      section(report, "Visit summary");
      line(report, text, "pj-note");
      btn(report, "Copy summary", async (e) => {
        try {
          await navigator.clipboard.writeText(text);
          e.target.textContent = "Copied";
        } catch {
          hint(report, "Select the text above and copy manually.");
        }
      });
      hint(
        report,
        "Review before sharing. Copied text may sync via your device clipboard.",
      );
    }
    period.onchange = metric.onchange = draw;
    draw();
  }
  function calculator() {
    inForm = true;
    body.oninput = null;
    body.replaceChildren();
    renderCalculator(body, { el, btn, line, hint, group, input, section });
  }
  function newId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  }
  function form(kind, old, preparing = false) {
    if (saving) return;
    const edit = !!old;
    const x = old || {
      kind,
      at: C.now(),
      id: newId(),
    };
    inForm = true;
    dirty = false;
    const h = clear(
      preparing
        ? "Reconstitute"
        : edit
          ? "Edit " + names[kind]
          : {
              dose: "Log dose",
              check: "Check in",
              med: "Add peptide",
              vial: "Add vial / pen",
            }[kind],
    );
    btn(h, "Cancel", () => leave(() => go(tab)), "pj-link");
    const box = line(body, ""),
      controls = {};
    box.oninput = box.onchange = () => {
      dirty = true;
      review.replaceChildren();
    };
    function field(k, t, type = "text", opts = [], d = "", p = box) {
      return (controls[k] = input(p, k, t, type, x[k] ?? d, opts));
    }
    function choose(k, t, options, p = box) {
      return field(
        k,
        t,
        "text",
        options.length === 1 ? options : [["", "Choose"], ...options],
        options.length === 1 ? options[0][0] : "",
        p,
      );
    }
    const toggle = (k, t) =>
      field(
        k,
        t,
        "text",
        [
          ["no", "No"],
          ["yes", "Yes"],
        ],
        "no",
      );
    let batch = null;
    if (preparing) {
      line(box, title(x), "pj-strong");
      hint(box, `${x.total} mg` + (x.lot ? " · Lot " + x.lot : ""));
      hint(box, "Record preparation already completed for this vial only.");
      field("mixed", "Reconstituted on", "date").value = x.mixed || today();
      field("strength", "Final concentration (mg/mL), if known", "decimal");
      field("opened", "First opened, if known", "date");
      field("discard", "Discard date from label or pharmacy", "date");
    } else if (kind === "med") {
      const n = field("name", "Medication or peptide");
      if (edit && list("vial").some((v) => v.med === x.id)) n.readOnly = true;
      field("plan", "Prescribed dose & instructions", "area");
      section(box, "Dose schedule (optional)");
      hint(
        box,
        "Only for a fixed schedule from your provider. This is not a reminder or a recommendation.",
      );
      const start = field("start", "First scheduled date", "date");
      const every = field("every", "Repeat every (days)", "decimal");
      every.inputMode = "numeric";
      const preview = hint(box, "");
      preview.setAttribute("role", "status");
      const clearPlan = btn(box, "Clear schedule", () => {
        start.value = every.value = "";
        dirty = true;
        updatePreview();
      }, "pj-link");
      const paused = edit && toggle("paused", "Pause plan");
      function updatePreview() {
        clearPlan.hidden = !start.value && !every.value;
        if (clearPlan.hidden) {
          preview.textContent = "No schedule. Logged doses stay in History.";
        } else if (!/^\d{4}-\d{2}-\d{2}$/.test(start.value) || !/^[1-9]\d{0,2}$/.test(every.value)) {
          preview.textContent = "Enter a start date and a whole number of days (1–999).";
        } else if (paused && paused.value === "yes") {
          preview.textContent = "Paused plans are hidden on the calendar.";
        } else {
          const next = C.nextDate({ start: start.value, every: every.value }, today());
          preview.textContent = "Next dates: " + [0, 1, 2]
            .map((n) => date(dayOffset(next, n * Number(every.value)))).join(" · ");
        }
      }
      for (const control of [start, every, paused].filter(Boolean))
        control.oninput = control.onchange = updatePreview;
      updatePreview();
    } else if (kind === "vial") {
      const med = choose(
        "med",
        "Peptide",
        list("med").map((m) => [m.id, m.name]),
      );
      const type = field("form", "Type", "text", [
        ["", "Choose"],
        ...C.forms.map((s, i) => [s, i === 4 ? "Powder vial" : s]),
      ]);
      const qty = edit ? null : input(box, "qty", "Quantity", "text", "1");
      if (qty) qty.inputMode = "numeric";
      const preview = edit ? null : line(box, "", "pj-batch-preview");
      if (preview) preview.setAttribute("aria-live", "polite");
      const tag = field("tag", "Name (optional override)");
      const total = field("total", "Total per item (mg)", "decimal");
      field("lot", "Lot number");
      const strength = field(
        "strength",
        "Final concentration (mg/mL), if known",
        "decimal",
      );
      const mixed = field("mixed", "Reconstituted on", "date");
      const opened = field("opened", "First opened", "date");
      field("expires", "Printed expiration", "date");
      field("discard", "Discard date from label or pharmacy", "date");
      if (edit) toggle("closed", "Discarded");
      const help = hint(box, "");
      if (edit && list("dose").some((d) => d.vial === x.id))
        type.disabled = med.disabled = true;
      const quantity = () => qty.value.trim().replace(/^0+(?=\d)/, "");
      const designations = () =>
        C.tags({ med: med.value, form: type.value }, rows, quantity());
      function sync() {
        const brand = /mounjaro/i.test(find(med.value)?.name || "");
        type.lastElementChild.disabled = brand;
        if (brand && type.value === C.forms[4]) type.value = "";
        const powder = type.value === C.forms[4],
          pen = type.value.includes("pen"),
          multiple = !!qty && quantity() !== "1";
        tag.parentElement.hidden = multiple;
        strength.parentElement.hidden = pen || (powder && multiple);
        mixed.parentElement.hidden = !powder || multiple;
        opened.parentElement.hidden = multiple;
        help.textContent = multiple
          ? "One record per unopened item. Lot, dates, notes and mass per item apply to all."
          : powder
            ? "For unopened powder, leave the preparation date blank. Record it later with Reconstitute."
            : "Leave unknown dates blank.";
        if (edit) return;
        let labels = [];
        try {
          labels = designations();
          preview.textContent =
            !type.value || !med.value
              ? "Choose a peptide and type for automatic names."
              : multiple
                ? `${labels[0]} – ${labels.at(-1)}`
                : "Automatic name: " + labels[0];
          tag.placeholder = type.value && med.value ? labels[0] : "";
        } catch (e) {
          preview.textContent = e.message;
        }
        submitButton.textContent =
          multiple && labels.length > 1 && type.value
            ? `Add ${labels.length} ${pen ? "pens" : "vials"}`
            : "Save vial / pen";
      }
      batch = {
        sync,
        items(a) {
          for (const c of [mixed, opened, strength])
            if (c.parentElement.hidden) a[c.name] = "";
          if (edit) return [a];
          const labels = designations();
          if (labels.length === 1) return [{ ...a, tag: a.tag || labels[0] }];
          return labels.map((name, i) => ({
            ...a,
            id: i ? newId() : a.id,
            tag: name,
          }));
        },
      };
      for (const ctrl of [med, type, qty].filter(Boolean)) {
        ctrl.addEventListener("change", sync);
        ctrl.addEventListener("input", sync);
      }
    } else if (kind === "dose") {
      const eligible = list("vial").filter(
        (v) => loggable(v) || v.id === x.vial,
      );
      if (!eligible.length) {
        hint(
          box,
          "Add a vial or pen, or record reconstitution for powder in Supply.",
        );
        btn(box, "Supply", () => go(1));
        return;
      }
      const v = choose(
        "vial",
        "Container",
        eligible.map((a) => [a.id, title(a)]),
      );
      const preview = hint(box, "");
      const sync = () => {
        const a = find(v.value);
        preview.textContent = a
          ? [a.form, find(a.med).plan, cutoff(a)].filter(Boolean).join(" · ")
          : "";
      };
      v.onchange = sync;
      sync();
      field("at", "Actually taken at", "datetime-local");
      const pair = group(box);
      field("amount", "Logged amount", "decimal", [], "", pair);
      field("unit", "Unit", "text", [["", "Choose"], "mg", "mcg"], "", pair);
      section(box, "Injection site");
      hint(
        box,
        "Your left and right, shown from the front. For recording only.",
      );
      const sites = [
        "Right arm",
        "Left arm",
        "Right abdomen",
        "Left abdomen",
        "Right thigh",
        "Left thigh",
      ];
      const map = line(box, "", "pj-map");
      svg(map, "0 0 240 256", [
        "M104 31Q94 17 105 7Q120 -3 135 7Q146 17 136 31L134 39L162 48Q173 52 178 70L196 137Q197 147 186 148L164 99L156 86L151 118Q165 150 156 183L148 246L128 246L120 163L112 246L92 246L84 183Q75 150 89 118L84 86L76 99L54 148Q43 147 44 137L62 70Q67 52 78 48L106 39Z",
      ]);
      const site = field("site", "Selected site", "text", [
        ["", "Not recorded"],
        ...sites,
        "Other",
      ]);
      const spots = sites.map((s, i) => {
        const b = btn(map, i % 2 ? "L" : "R", () => {
          site.value = s;
          site.dispatchEvent(new Event("change", { bubbles: true }));
        });
        b.setAttribute("aria-label", s);
        b.title = s;
        return b;
      });
      const previous = hint(box, "");
      site.onchange = () => {
        spots.forEach((b, i) =>
          b.setAttribute("aria-pressed", String(site.value === sites[i])),
        );
        const prior = doses().find(
          (d) => d.id !== x.id && d.site && d.site === site.value,
        );
        previous.textContent = prior
          ? "Also logged here: " + stamp(prior.at)
          : "";
      };
      site.onchange();
    } else {
      const r = group(box);
      field("weight", "Weight", "decimal", [], "", r);
      field(
        "weightUnit",
        "Unit",
        "text",
        ["lb", "kg"],
        list("check").find((a) => a.weight)?.weightUnit || "lb",
        r,
      );
      field("at", "Measured at", "datetime-local");
      for (const [label, keys] of [
        ["Symptoms & energy", C.scales],
        ["Body & vitals", ["waist", "fat", "sys", "dia", "pulse"]],
        ["Glucose & labs", ["glucose", "a1c", "insulin", "ldl", "hdl", "tg"]],
        ["Custom biomarker", ["custom"]],
      ]) {
        const det = el(box, "details");
        el(det, "summary", "", label);
        if (keys === C.scales)
          hint(
            det,
            "0 = none / lowest, 5 = highest. Blank means not recorded.",
          );
        if (keys[0] === "custom") {
          field("marker", "Marker name", "text", [], "", det);
          field("units", "Units", "text", [], "", det);
        }
        for (const k of keys) {
          field(
            k,
            C.fields[k],
            "decimal",
            C.scales.includes(k)
              ? [["", "Not recorded"], "0", "1", "2", "3", "4", "5"]
              : [],
            "",
            det,
          );
          if (x[k]) det.open = true;
        }
      }
    }
    field(
      "notes",
      kind === "check" ? "Symptoms, context or notes" : "Notes",
      "area",
    );
    const error = line(body, "", "pj-warn");
    error.setAttribute("role", "alert");
    const action = group(body),
      review = line(body, "", "pj-review");
    function fail(e) {
      error.textContent = e.message;
      error.scrollIntoView({ block: "nearest" });
    }
    async function save(a) {
      if (saving) return;
      saving = true;
      box.inert = true;
      action.inert = true;
      review.inert = true;
      try {
        if (Array.isArray(a)) await store.saveBatch(a, rows);
        else await store.save(a, rows);
        saving = false;
        go(kind === "med" || kind === "vial" ? 1 : 0);
      } catch (e) {
        saving = false;
        box.inert = action.inert = review.inert = false;
        fail(e);
        if (e.reviewSupply) {
          action.inert = box.inert = true;
          review.replaceChildren();
          btn(review, "Check Supply", () => go(1), "pj-main");
          review.scrollIntoView({ block: "nearest" });
        }
      }
    }
    function submit() {
      error.textContent = "";
      review.replaceChildren();
      const a = { ...x, updated: new Date().toISOString() };
      for (const [key, c] of Object.entries(controls)) a[key] = c.value.trim();
      try {
        if (preparing && !a.mixed)
          throw Error("Enter the date this vial was reconstituted.");
        if (batch) {
          const items = batch.items(a);
          C.validate(items[0], rows);
          return save(items.length === 1 ? items[0] : items);
        }
        C.validate(a, rows);
        if (kind !== "dose") return save(a);
        section(review, "Confirm the record");
        line(review, summary(a), "pj-strong");
        hint(review, stamp(a.at));
        const near = doses().find(
          (d) =>
            d.id !== x.id &&
            medOf(d).id === medOf(a).id &&
            Math.abs(Date.parse(d.at + "Z") - Date.parse(a.at + "Z")) <
              86400000,
        );
        if (near)
          line(
            review,
            "Another entry within 24 hours: " +
              stamp(near.at) +
              " · " +
              near.amount +
              " " +
              near.unit +
              ". Check for a duplicate.",
            "pj-warn",
          );
        hint(review, "Only confirm an amount already taken.");
        btn(review, "Confirm logged dose", () => save(a), "pj-main");
        review.scrollIntoView({ block: "nearest" });
      } catch (e) {
        fail(e);
      }
    }
    const submitButton = btn(
      action,
      preparing
        ? "Save reconstitution"
        : kind === "dose"
          ? "Review dose"
          : "Save " + names[kind],
      submit,
      "pj-main",
    );
    batch?.sync();
    if (edit && kind === "dose")
      btn(
        body,
        "Void this log",
        () => {
          review.replaceChildren();
          hint(
            review,
            "Only void an entry recorded by mistake. This reverses the inventory deduction and keeps the original in History.",
          );
          btn(review, "Confirm void",
            () => save({ ...x, void: "yes", updated: new Date().toISOString() }),
            "pj-danger",
          );
          review.scrollIntoView({ block: "nearest" });
        },
        "pj-danger",
      );
  }
  if (startCalc) go(4);
  else load();
  return {
    quick,
    refresh: () => load(true),
    tick: () => {
      if (today() !== lastDay) load(true);
    },
    close: () => {
      stopped = true;
      seq++;
    },
  };
}
