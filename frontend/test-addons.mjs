import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildSync } from "esbuild";

const frontendDir = import.meta.dirname;
const consoleDir = path.resolve(frontendDir, "../src/tacacs_appliance/console");
const addonsDir = path.resolve(frontendDir, "src/addons");

const bundle = fs.readFileSync(path.join(consoleDir, "web-admins.js"), "utf8");
const consoleBundle = fs.readFileSync(path.join(consoleDir, "console.js"), "utf8");

// 1. Verify all expected global addon hooks are present in the built bundle
for (const sym of [
  "TnacInfoTip",
  "TnacWebAdmins",
  "TnacUserWebAccessCell",
  "TnacAlertsPanel",
  "TnacOverviewDashboard",
  "TnacConfigBackupsPanel",
  "TnacDocumentationPanel",
  "TnacComplianceReportPanel",
]) {
  assert.ok(bundle.includes(sym), `Missing exported addon symbol: ${sym}`);
}

// 2. Verify shipped console.js and web-admins.js match frontend/src byte-for-byte
const builtAddons = buildSync({
  entryPoints: [path.join(addonsDir, "index.ts")],
  bundle: true,
  format: "iife",
  target: "es2022",
  write: false,
  absWorkingDir: frontendDir,
});
assert.equal(
  bundle,
  builtAddons.outputFiles[0].text,
  "web-admins.js is out of sync with frontend/src/addons/index.ts; run `npm --prefix frontend run build:addons`",
);

const builtConsole = buildSync({
  entryPoints: [path.join(frontendDir, "src/main.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
  absWorkingDir: frontendDir,
});
assert.equal(
  consoleBundle,
  builtConsole.outputFiles[0].text,
  "console.js is out of sync with frontend/src/main.tsx; run `npm --prefix frontend run build`",
);

// 3. Verify no hardcoded private IPs leaked into Documentation source or bundle
const docSrc = fs.readFileSync(path.join(addonsDir, "documentation.ts"), "utf8");
assert.ok(docSrc.includes("192.0.2.10"), "Expected RFC 5737 example IP in documentation.ts");
assert.ok(!docSrc.includes("172.20."), "Private lab IP must not appear in documentation.ts");

// 4. Compile & invoke TnacInfoTip and TnacDocumentationPanel directly in Node
const out = buildSync({
  entryPoints: [path.join(addonsDir, "info-tip.ts"), path.join(addonsDir, "documentation.ts")],
  bundle: true,
  format: "esm",
  write: false,
  outdir: "out",
  absWorkingDir: frontendDir,
});
assert.equal(out.outputFiles.length, 2);

const jsx = (type, props) => ({ type, props });
const fakeHooks = {
  useState: (init) => [typeof init === "function" ? init() : init, () => {}],
  useEffect: () => {},
  useRef: (v) => ({ current: v }),
  useId: () => "test-id",
};

const tipMod = await import(
  "data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64")
);
const tipTree = tipMod.TnacInfoTip({
  hooks: fakeHooks,
  jsx,
  jsxs: jsx,
  text: "Short operator hint",
});
assert.equal(tipTree.props.className, "info-anchor");
assert.equal(tipTree.props.children[0].props.className, "info-button");
assert.equal(tipTree.props.children[0].props.children, "i");

const docMod = await import(
  "data:text/javascript;base64," + Buffer.from(out.outputFiles[1].text).toString("base64")
);
const docEn = JSON.stringify(
  docMod.TnacDocumentationPanel({ hooks: fakeHooks, jsx, jsxs: jsx, vietnamese: false }),
);
const docVi = JSON.stringify(
  docMod.TnacDocumentationPanel({ hooks: fakeHooks, jsx, jsxs: jsx, vietnamese: true }),
);
assert.ok(docEn.includes("Quick Start (5 Steps)"));
assert.ok(docVi.includes("Bắt đầu nhanh (5 bước)"));
assert.ok(docEn.includes("192.0.2.21"));

console.log("Modular TypeScript addons (InfoTip, Documentation, bundle parity) verified.");
