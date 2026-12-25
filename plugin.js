const { Plugin, ItemView, Notice, PluginSettingTab } = require("obsidian");
const TYPE = "peptide-journal",
  DIR = "Peptide Journal/Records";
const inside = (p) => p?.startsWith(DIR + "/") && p.endsWith(".md");
class JournalStore {
  constructor(vault) {
    this.v = vault;
    this.busy = false;
  }
  async read() {
    const files = this.v.getMarkdownFiles().filter((f) => inside(f.path));
    const rows = [],
      ids = new Set();
    for (let i = 0; i < files.length; i += 24) {
      const batch = await Promise.all(
        files.slice(i, i + 24).map(async (f) => {
          try {
            const x = C.decode(await this.v.read(f));
            if (f.path !== `${DIR}/${x.id}.md` || ids.has(x.id)) throw Error();
            ids.add(x.id);
            return x;
          } catch {
            throw Error(
              `Check ${f.path} for a sync conflict or manual change. No records were overwritten.`,
            );
          }
        }),
      );
      rows.push(...batch);
    }
    const refs = new Map(rows.map((x) => [x.id, x]));
    for (const x of rows) {
      if (
        !["med", "vial", "check", "dose"].includes(x.kind) ||
        !x.at ||
        (x.kind === "vial" && refs.get(x.med)?.kind !== "med") ||
        (x.kind === "dose" && refs.get(x.vial)?.kind !== "vial")
      )
        throw Error("Incomplete journal. Let sync finish, then retry.");
    }
    return rows.sort(
      (a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id),
    );
  }
  async saveBatch(items, expected) {
    if (this.busy) throw Error("Saving another entry.");
    if (items.length < 2 || items.length > 100) throw Error("Check quantity.");
    this.busy = true;
    try {
      const initial = await this.read();
      if (!C.compatible(items[0], expected, initial))
        throw Error("Supply changed. Reload before adding a batch.");
      const path = (x) => `${DIR}/${x.id}.md`;
      const staged = [...initial];
      for (const x of items) {
        if (
          x.kind !== "vial" ||
          x.med !== items[0].med ||
          x.opened ||
          x.mixed ||
          x.closed === "yes"
        )
          throw Error("Batch entry is for unopened vials or pens only.");
        if (
          staged.some((a) => a.id === x.id) ||
          this.v.getAbstractFileByPath(path(x))
        )
          throw Error("Existing record. Check Supply.");
        C.validate(x, staged);
        staged.push(x);
      }
      // A linked peptide already lives in DIR. Create only, never modify or remove
      // other files to simulate a transaction across synced devices.
      let count = 0;
      try {
        for (const x of items) {
          await this.v.create(path(x), C.encode(x));
          count++;
        }
        const fresh = await this.read();
        for (const x of items) {
          const found = fresh.find((a) => a.id === x.id);
          if (
            !found ||
            C.encode(found) !== C.encode(x) ||
            fresh.some(
              (a) =>
                a.kind === "vial" &&
                a.med === x.med &&
                a.id !== x.id &&
                a.tag.toLowerCase() === x.tag.toLowerCase(),
            )
          )
            throw Error("Check batch");
        }
      } catch {
        const err = Error(
          count === items.length
            ? `All ${count} writes completed, but the journal could not verify the batch. Do not repeat it. Review Supply for sync conflicts or duplicate names.`
            : `Batch interrupted. ${count} of ${items.length} writes acknowledged. Check Supply before adding missing items. No records were removed.`,
        );
        err.reviewSupply = true;
        throw err;
      }
    } finally {
      this.busy = false;
    }
  }
  async save(x, expected) {
    if (this.busy) throw Error("Saving another entry.");
    this.busy = true;
    try {
      const rows = await this.read();
      if (!C.compatible(x, expected, rows))
        throw Error(
          "Related records changed. Nothing saved. Copy your unsaved draft before cancelling. Reopen to review the synced record; cancelling discards this draft.",
        );
      C.validate(x, rows);
      const path = `${DIR}/${x.id}.md`,
        old = rows.find((a) => a.id === x.id);
      const v = this.v;
      if (old) {
        const f = v.getAbstractFileByPath(path);
        if (!f) throw Error("File moved. Reload.");
        await v.process(f, (t) => C.replace(t, C.encode(old), x));
      } else {
        for (const folder of ["Peptide Journal", DIR])
          if (!v.getAbstractFileByPath(folder)) await v.createFolder(folder);
        await v.create(path, C.encode(x));
      }
      if (
        !(await this.read()).some(
          (a) => a.id === x.id && C.encode(a) === C.encode(x),
        )
      )
        throw Error("Cannot verify save. Check History before retrying.");
    } finally {
      this.busy = false;
    }
  }
}
class JournalView extends ItemView {
  constructor(leaf, owner) {
    super(leaf);
    this.owner = owner;
  }
  getViewType() {
    return TYPE;
  }
  getDisplayText() {
    return "Peptide Journal";
  }
  getIcon() {
    return "notebook-pen";
  }
  async onOpen() {
    this.journal = this.owner.openJournal(
      this.contentEl,
      this.owner.calculatorLeaves.delete(this.leaf),
    );
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.journal?.refresh(), 350);
    };
    for (const e of ["modify", "create", "delete", "rename"])
      this.registerEvent(
        this.app.vault.on(e, (f, prev) => {
          if (inside(f.path) || (typeof prev === "string" && inside(prev)))
            refresh();
        }),
      );
    this.register(() => clearTimeout(timer));
    this.registerDomEvent(document, "visibilitychange", () => {
      if (!document.hidden) refresh();
    });
    this.registerInterval(
      window.setInterval(() => this.journal?.tick(), 60000),
    );
  }
  async onClose() {
    this.journal?.close();
    this.journal = null;
    this.contentEl.replaceChildren();
    this.contentEl.classList.remove("pj");
  }
}
module.exports = class PeptideJournal extends Plugin {
  calculatorLeaves = new WeakSet();
  prefs = pjPreferences();
  surfaces = new Set();
  saveQueue = Promise.resolve();
  bindColors(el) {
    this.surfaces.add(el);
    const paint = () => {
      pjApply(el, this.prefs);
      el.querySelector(".pj-appearance")?.refreshAppearance();
    };
    paint();
    const observer = new el.ownerDocument.defaultView.MutationObserver(paint);
    observer.observe(el.ownerDocument.body, { attributes: true, attributeFilter: ["class", "style"] });
    return () => {
      observer.disconnect();
      this.surfaces.delete(el);
    };
  }
  repaint() {
    for (const el of this.surfaces) {
      pjApply(el, this.prefs);
      el.querySelector(".pj-appearance")?.refreshAppearance();
    }
  }
  chooseAppearance(value) {
    const next = pjPreferences(value);
    this.prefs = next;
    this.appearanceError = "";
    this.saveStatus = "Saving…";
    this.repaint();
    this.saveQueue = this.saveQueue.then(async () => {
      try {
        if (this.readFailed) throw Error();
        await this.saveData({ ...this.settings, appearance: next });
        if (this.prefs === next) {
          this.saveStatus = "Appearance saved.";
          this.repaint();
        }
      } catch {
        if (this.prefs !== next) return;
        this.appearanceError = "Preview only. Settings couldn’t be saved. Reload the plugin and try again.";
        this.repaint();
        new Notice(this.appearanceError);
      }
    });
    return this.saveQueue;
  }
  openJournal(el, startCalc = false) {
    const unbind = this.bindColors(el);
    const journal = mount(
      el,
      (this.store ??= new JournalStore(this.app.vault)),
      startCalc,
      this,
    );
    return { ...journal, close() { unbind(); journal.close(); } };
  }
  async activate(action) {
    const w = this.app.workspace;
    let leaf = w.getLeavesOfType(TYPE)[0];
    if (!leaf) {
      leaf = w.getLeaf("tab");
      if (action === "calc") this.calculatorLeaves.add(leaf);
      await leaf.setViewState({ type: TYPE, active: true });
    }
    if (action === "calc" && leaf.isDeferred) {
      this.calculatorLeaves.add(leaf);
      try {
        await leaf.loadIfDeferred();
      } finally {
        this.calculatorLeaves.delete(leaf);
      }
    }
    await w.revealLeaf(leaf);
    if (action) leaf.view.journal?.quick(action);
  }
  async onload() {
    try {
      this.settings = (await this.loadData()) || {};
      this.prefs = pjPreferences(this.settings.appearance);
    } catch {
      this.readFailed = true;
      new Notice("Peptide Journal could not load appearance settings. Using Signature.");
    }
    const plugin = this;
    this.addSettingTab(new class extends PluginSettingTab {
      display() {
        this.hide();
        this.containerEl.replaceChildren();
        const root = this.containerEl.createDiv({ cls: "pj pj-settings" });
        this.cleanup = plugin.bindColors(root);
        pjAppearance(root, plugin);
      }
      hide() { this.cleanup?.(); this.cleanup = null; }
    }(this.app, this));
    this.registerEvent(this.app.workspace.on("css-change", () => this.repaint()));
    this.registerView(TYPE, (leaf) => new JournalView(leaf, this));
    this.addRibbonIcon("notebook-pen", "Peptide Journal", () =>
      this.activate(),
    );
    for (const [id, name, action] of [
      ["open", "Open dashboard"],
      ["check", "Check in", "check"],
      ["dose", "Log dose", "dose"],
      ["calculate", "Open calculator", "calc"],
    ])
      this.addCommand({ id, name, callback: () => this.activate(action) });
    this.registerObsidianProtocolHandler(TYPE, () => this.activate());
  }
};
