// Front-to-back surface roles are shared by the dashboard, chart and settings.
const PJ_THEMES = {
  signature: ["Signature", "f8faf7 ffffff 172f2b 526860 d6e1da 006853 dfefe8", "142321 1c302e f3f8f5 b0c8bf 39534c 88e3c4 25453e"],
  obsidian: ["Match Obsidian"],
  midnight: ["Midnight", "f8f8fd ffffff 171726 535269 d9d9e7 5441ac eceafb", "000000 101016 f8f7ff bbbaca 343342 bbadff 1b192d"],
  ocean: ["Ocean", "f2f8fb ffffff 102e44 415f73 cedee7 006394 dfedf6", "091b2d 102941 eaf6ff a5c4db 304e68 70ceff 163957"],
  slate: ["Slate", "f7f8f9 ffffff 202326 515861 d8dce1 38444f e8ebef", "1b1d20 25282c f5f6f7 bfc5cb 454a51 d5dce3 33383e"],
  rose: ["Rose", "fff8f8 fffefe 421e2b 73515d ebd6de 973053 f8e5eb", "28151e 351f2a fff2f6 dcbac8 61384c ffa1bf 492738"],
};
const PJ_ROLES = ["paper", "surface", "ink", "sub", "edge", "tone", "wash"];
function pjPreferences(value) {
  return {
    theme: typeof value?.theme === "string" && Object.hasOwn(PJ_THEMES, value.theme)
      ? value.theme : "signature",
    accent: typeof value?.accent === "string" && /^#[0-9a-f]{6}$/i.test(value.accent)
      ? value.accent.toLowerCase() : "",
  };
}
function pjRGB(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function pjMix(a, b, fraction) {
  const to = pjRGB(b);
  return "#" + pjRGB(a).map((v, i) => Math.round(v + (to[i] - v) * fraction)
    .toString(16).padStart(2, "0")).join("");
}
function pjLight(hex) {
  const [r, g, b] = pjRGB(hex).map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Keep the chosen hue as close as possible while protecting small text and icons.
function pjReadable(color, backgrounds, dark, min = 4.5) {
  const levels = backgrounds.map(pjLight);
  const target = dark ? "#ffffff" : "#000000";
  for (let i = 0; i <= 100; i++) {
    const trial = pjMix(color, target, i / 100), y = pjLight(trial);
    if (levels.every((v) => (Math.max(y, v) + 0.05) / (Math.min(y, v) + 0.05) >= min))
      return trial;
  }
  return target;
}
function pjPalette(doc, prefs) {
  const dark = doc.body.classList.contains("theme-dark");
  const colors = PJ_THEMES[prefs.theme][dark ? 2 : 1] || PJ_THEMES.signature[dark ? 2 : 1];
  const p = Object.fromEntries(colors.split(" ").map((c, i) => [PJ_ROLES[i], "#" + c]));
  if (prefs.theme === "obsidian") {
    const style = doc.defaultView.getComputedStyle(doc.body);
    const canvas = doc.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    function host(key, fallback) {
      const value = style.getPropertyValue("--" + key).trim();
      if (!value || !ctx || !doc.defaultView.CSS.supports("color", value)) return fallback;
      ctx.fillStyle = fallback;
      ctx.fillStyle = value;
      if (/^#[a-f0-9]{6}$/i.test(ctx.fillStyle)) return ctx.fillStyle;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      const rgba = ctx.getImageData(0, 0, 1, 1).data;
      return rgba[3] !== 255 ? fallback : "#" + Array.from(rgba.slice(0, 3),
        (v) => v.toString(16).padStart(2, "0")).join("");
    }
    p.paper = host("background-primary", p.paper);
    p.surface = host("background-secondary", p.paper);
    p.ink = host("text-normal", p.ink);
    p.sub = host("text-muted", pjMix(p.ink, p.paper, .24));
    p.tone = host("interactive-accent", host("text-accent", p.tone));
    p.edge = host("background-modifier-border", pjMix(p.paper, p.ink, .22));
    p.wash = pjMix(p.paper, p.tone, dark ? .18 : .10);
  }
  const bg = [p.paper, p.surface, p.wash];
  p.tone = pjReadable(prefs.accent || p.tone, bg, dark);
  p.on = pjLight(p.tone) > .179 ? "#000000" : "#ffffff";
  p.ink = pjReadable(p.ink, bg, dark);
  p.sub = pjReadable(p.sub, bg, dark);
  p.warn = pjReadable(dark ? "#ffbe88" : "#924718", bg, dark);
  const red = dark ? "#ffabb3" : "#a32238";
  p["danger-bg"] = pjMix(p.paper, red, dark ? .13 : .09);
  p.danger = pjReadable(red, [p["danger-bg"]], dark);
  p.control = pjReadable(p.edge, bg, dark, 3);
  return p;
}
function pjApply(root, prefs) {
  const palette = pjPalette(root.ownerDocument, prefs);
  root.dataset.pjTheme = prefs.theme;
  for (const [name, value] of Object.entries(palette)) root.style.setProperty("--" + name, value);
  return palette;
}
function pjAppearance(parent, plugin, done) {
  const doc = parent.ownerDocument;
  function add(p, tag, cls, text = "") {
    const node = doc.createElement(tag);
    node.className = cls;
    node.textContent = text;
    p.append(node);
    return node;
  }
  const panel = add(parent, "div", "pj-appearance");
  const group = add(panel, "fieldset", "pj-choices");
  add(group, "legend", "", "Theme");
  const id = "pj-theme-" + Math.random().toString(36).slice(2);
  for (const [key, [name]] of Object.entries(PJ_THEMES)) {
    const label = add(group, "label", "pj-choice");
    const radio = add(label, "input", "");
    radio.type = "radio";
    radio.name = id;
    radio.value = key;
    radio.setAttribute("aria-label", name);
    const sample = add(label, "span", "pj-swatch");
    sample.setAttribute("aria-hidden", "true");
    add(label, "span", "", name);
    radio.onchange = () => plugin.chooseAppearance({ ...plugin.prefs, theme: key });
  }
  add(panel, "div", "pj-hint", "Light and dark modes follow Obsidian.");
  const row = add(panel, "div", "pj-row pj-colors");
  const label = add(row, "label", "", "Accent color");
  const picker = add(label, "input", "");
  picker.type = "color";
  const auto = add(row, "button", "pj-link", "Use theme accent");
  auto.type = "button";
  auto.onclick = () => {
    picker.focus({ preventScroll: true });
    plugin.chooseAppearance({ ...plugin.prefs, accent: "" });
  };
  picker.onchange = () => plugin.chooseAppearance({ ...plugin.prefs, accent: picker.value });
  const note = add(panel, "div", "pj-hint pj-applied");
  note.setAttribute("aria-live", "polite");
  const status = add(panel, "div", "pj-warn");
  status.setAttribute("role", "status");
  const footer = add(panel, "div", "pj-row pj-pref-footer");
  const reset = add(footer, "button", "pj-link", "Reset appearance");
  reset.type = "button";
  reset.onclick = () => plugin.chooseAppearance(pjPreferences());
  if (done) {
    const close = add(footer, "button", "pj-main", "Done");
    close.type = "button";
    close.onclick = done;
    panel.onkeydown = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); done(); }
    };
  }
  panel.refreshAppearance = () => {
    const { theme, accent } = plugin.prefs;
    for (const radio of group.querySelectorAll("input")) {
      radio.checked = radio.value === theme;
      pjApply(radio.nextElementSibling, { theme: radio.value, accent: "" });
    }
    const actual = pjPalette(doc, plugin.prefs).tone;
    picker.value = accent || actual;
    auto.hidden = !accent;
    note.textContent = accent ? (actual !== accent ? "Applied accent · adjusted for contrast" : "Custom accent · all themes")
      : "Theme accent · tap the swatch to customize";
    status.className = plugin.appearanceError ? "pj-warn" : "pj-saved";
    status.textContent = plugin.appearanceError || plugin.saveStatus || "Changes save automatically.";
  };
  panel.refreshAppearance();
  return panel;
}
