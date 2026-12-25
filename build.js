const fs = require("node:fs"),
  p = "dist/peptide-journal/";
fs.mkdirSync(p, { recursive: true });
const source = (k) => fs.readFileSync(k + ".js", "utf8");
const file = `'use strict';\nconst C=(()=>{const module={exports:{}};\n${source("core")}\nreturn module.exports;})();\n${source("calculator")}\n${source("supply")}\n${source("appearance")}\n${source("ui")}\n${source("plugin")}`;
new Function("module", "require", file);
fs.writeFileSync(p + "main.js", file);
for (const k of ["manifest.json", "styles.css"]) fs.copyFileSync(k, p + k);
