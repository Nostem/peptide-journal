const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  C = require("./core"),
  fs = require("node:fs"),
  vm = require("node:vm");
// Use the shipped store with an isolated Vault boundary, not any user files.
const Store = vm.runInNewContext(
  fs.readFileSync("dist/peptide-journal/main.js", "utf8") + "\n;JournalStore;",
  { module: {}, require: () => ({ Plugin: class {}, ItemView: class {} }) },
);
const m = {
  id: "a".repeat(32),
  kind: "med",
  at: "2025-01-01T09:30",
  name: "Example",
};
const make = (n) => ({
  id: String(n).padStart(32, "0"),
  kind: "vial",
  tag: "Vial " + n,
  med: m.id,
  at: m.at,
  total: "4",
  lot: "Synthetic",
  form: C.forms[4],
});
const path = (x) => "Peptide Journal/Records/" + x.id + ".md";
function setup(fail = 0) {
  let creates = 0;
  const files = new Map([[path(m), C.encode(m)]]);
  const vault = {
    getMarkdownFiles: () => Array.from(files.keys(), (path) => ({ path })),
    read: async (f) => files.get(f.path),
    getAbstractFileByPath: (p) => (files.has(p) ? { path: p } : null),
    create: async (p, t) => {
      if (++creates === fail) throw Error("offline");
      assert(!files.has(p));
      files.set(p, t);
    },
  };
  return { store: new Store(vault), files };
}
test("batch creates independent Markdown notes with per-item mass and lot", async () => {
  const { store, files } = setup();
  await store.saveBatch([make(1), make(2)], [m]);
  assert.equal(files.size, 3);
  for (const n of [1, 2])
    assert.deepEqual(C.decode(files.get(path(make(n)))), make(n));
});
test("preflight rejects invalid later rows, IDs, duplicates, or an outdated snapshot before any write", async () => {
  const { store, files } = setup();
  for (const x of [
    make(1),
    { ...make(2), id: m.id },
    { ...make(2), total: "0" },
    { ...make(2), tag: "VIAL 1" },
    { ...make(2), mixed: "2025-01-01" },
  ])
    await assert.rejects(store.saveBatch([make(1), x], [m]));
  assert.equal(files.size, 1);
  await assert.rejects(store.saveBatch([make(1), make(2)], []), /changed/i);
  assert.equal(files.size, 1);
});
test("interrupted batch reports progress, never deletes earlier notes and rejects stale retry", async () => {
  const { store, files } = setup(2);
  await assert.rejects(
    store.saveBatch([make(1), make(2), make(3)], [m]),
    /1 of 3/,
  );
  assert.equal(files.size, 2);
  assert.equal(files.get(path(make(1))), C.encode(make(1)));
  await assert.rejects(
    store.saveBatch([make(1), make(2), make(3)], [m]),
    /changed/i,
  );
  assert.equal(files.size, 2);
});
test("a post-save sync collision reports verification failure, not a request to retry", async () => {
  const { store, files } = setup();
  const original = store.v.create;
  store.v.create = async (p, t) => {
    await original(p, t);
    if (p === path(make(2)))
      files.set(path(make(3)), C.encode({ ...make(3), tag: "Vial 2" }));
  };
  await assert.rejects(
    store.saveBatch([make(1), make(2)], [m]),
    /could not verify.*do not repeat/i,
  );
  assert.equal(files.size, 4);
  assert.equal(store.busy, false);
});
