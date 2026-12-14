import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildSync } from "esbuild";

const bundle = fs.readFileSync(
  path.resolve("../src/tacacs_appliance/console/web-admins.js"),
  "utf8",
);

// 1. Verify all expected global addon hooks are present in the built bundle
for (const sym of [
  "TnacInfoTip",
  "TnacWebAdmins",
  "TnacUserWebAccessCell",
  "TnacAlertsPanel",
  "TnacOverviewDashboard",
  "TnacConfigBackupsPanel",
  "TnacDocumentationPanel",
]) {
  assert.ok(bundle.includes(sym), `Missing exported addon symbol: ${sym}`);
}

// 2. Verify no hardcoded private IPs leaked into Documentation source or bundle
const docSrc = fs.readFileSync(path.resolve("src/addons/documentation.ts"), "utf8");
assert.ok(docSrc.includes("192.0.2.10"), "Expected RFC 5737 example IP in documentation.ts");
assert.ok(!docSrc.includes("172.20."), "Private lab IP must not appear in documentation.ts");

// 3. Compile & invoke TnacInfoTip and TnacDocumentationPanel directly in Node
const out = buildSync({
  entryPoints: ["src/addons/info-tip.ts", "src/addons/documentation.ts"],
  bundle: true,
  format: "esm",
  write: false,
  outdir: "out",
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

console.log("Modular TypeScript addons (InfoTip, Documentation, bundle exports) verified.");
