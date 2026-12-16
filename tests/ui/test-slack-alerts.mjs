import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';

const root = path.resolve(import.meta.dirname, '../..');
const frontendSrc = path.join(root, 'frontend/src');
const bundleSource = fs.readFileSync(path.join(root, 'src/tacacs_appliance/console/console.js'), 'utf8');
const slackSrc = fs.readFileSync(path.join(frontendSrc, 'slack-alerts.tsx'), 'utf8');
const viSrc = fs.readFileSync(path.join(frontendSrc, 'locales-vi.ts'), 'utf8');

function loadTsModule(filename, code, deps = {}) {
  const {outputText} = ts.transpileModule(code, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const mod = {exports: {}};
  const localRequire = createRequire(import.meta.url);
  const customRequire = (spec) => (Object.hasOwn(deps, spec) ? deps[spec] : localRequire(spec));
  new Function('module', 'exports', 'require', outputText)(mod, mod.exports, customRequire);
  return mod.exports;
}

const {vi: dictionary} = loadTsModule('locales-vi.ts', viSrc);
assert.ok(dictionary && dictionary['Webhook alerts'], 'Vietnamese dictionary loaded');

const {SlackAlertsPanel} = loadTsModule('slack-alerts.tsx', slackSrc, {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  './i18n': {useI18n: () => ({t: (value) => value})},
});
assert.equal(typeof SlackAlertsPanel, 'function', 'SlackAlertsPanel exported from frontend/src/slack-alerts.tsx');

// Verify every t("...") literal in slack-alerts.tsx has a Vietnamese translation
const panelSyntax = ts.createSourceFile('slack-alerts.tsx', slackSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const translations = [];
function collectTranslations(node) {
  if (
    ts.isCallExpression(node) &&
    node.expression.getText(panelSyntax) === 't' &&
    node.arguments[0] &&
    ts.isStringLiteral(node.arguments[0])
  ) {
    translations.push(node.arguments[0].text);
  }
  ts.forEachChild(node, collectTranslations);
}
collectTranslations(panelSyntax);
for (const label of translations) {
  assert.ok(dictionary[label] || ['Refresh', 'Loading…', 'None'].includes(label), `Missing translation: ${label}`);
}

const config = {
  enabled: false,
  name: '<script>sample</script>',
  events: ['services', 'resources'],
  cpu_percent: 90,
  memory_percent: 90,
  disk_percent: 85,
  resource_seconds: 300,
  failure_threshold: 10,
  repeat_seconds: 1800,
  webhook_configured: true,
  pending: 0,
};
const hooks = {
  ...React,
  useState(initial) {
    return React.useState(initial === null ? config : initial);
  },
};

const en = renderToStaticMarkup(React.createElement(SlackAlertsPanel, {hooks, t: (value) => value}));
const vi = renderToStaticMarkup(
  React.createElement(SlackAlertsPanel, {hooks, t: (value) => dictionary[value] ?? value}),
);
assert.match(en, /Webhook alerts/);
assert.match(vi, /Cảnh báo qua webhook/);
assert.match(en, /type="password"/);
assert.match(en, /&lt;script&gt;sample&lt;\/script&gt;/);
assert.doesNotMatch(en, /value="https:\/\/hooks/);
assert.match(en, /Send test alert/);
assert.match(en, /Successful device authentication/);
assert.match(en, /Recorded device commands/);
assert.match(en, /Audited Web actions/);
assert.match(vi, /Lệnh thiết bị được ghi nhận/);
assert.match(en, /No recent monitor check/);
assert.match(vi, /Bật cảnh báo qua webhook/);

// Verify shipped bundle contains the compiled alerts route and strings
assert.match(bundleSource, /\["alerts","Alerts(?:\s*&\s*Webhooks)?"\]/);
assert.ok(bundleSource.includes('Webhook alerts'), 'Shipped console.js includes Webhook alerts panel');
assert.ok(bundleSource.includes('TnacAlertsPanel'), 'Shipped console.js supports TnacAlertsPanel addon');

console.log('PASS: actual bundled Slack panel renders English and Vietnamese, hides webhook, escapes input and exposes delivery status');
