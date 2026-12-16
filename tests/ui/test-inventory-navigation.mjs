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
const bundle = fs.readFileSync(path.join(root, 'src/tacacs_appliance/console/console.js'), 'utf8');

function loadTsModule(filename, deps = {}) {
  const code = fs.readFileSync(path.join(frontendSrc, filename), 'utf8');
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

const nav = loadTsModule('navigation.ts');
assert.equal(nav.resolvePage('#/users?status=locked'), 'users');
assert.equal(nav.resolvePage('#/devices?status=enabled'), 'devices');
assert.equal(nav.resolvePage('#/invalid?status=locked'), 'overview');
assert.equal(nav.resolvePage('#/device-syslog'), 'device-syslog');
assert.equal(nav.resolvePage('#/config-backups'), 'config-backups');
assert.equal(nav.resolvePage('#/documentation'), 'documentation');

const users = [
  {id: '1', username: 'locked-user', locked: true, enabled: true, editable: true, groups: []},
  {id: '2', username: 'active-user', locked: false, enabled: true, editable: true, groups: []},
];
const hooksReact = {
  ...React,
  useState(initial) {
    return React.useState(Array.isArray(initial) && initial.length === 0 ? users : initial);
  },
};
const {UserDirectory} = loadTsModule('user-directory.tsx', {
  react: hooksReact,
  'react/jsx-runtime': jsxRuntime,
  './pagination': {PagedTable: ({children}) => React.createElement('table', null, children)},
  './i18n': {useI18n: () => ({t: (value) => value})},
  './info-tip': {InfoTip: () => null},
  './group-name-input': {GroupNameInput: () => null},
  './device-group-model': {groupPath: () => ''},
});

const html = renderToStaticMarkup(
  React.createElement(UserDirectory, {
    actions: {list: async () => ({users, next_after: null})},
  }),
);
assert.match(html, /locked-user/);
assert.match(html, /active-user/);
assert.match(html, /<h2>Local users/);
assert.doesNotMatch(html, /<select|Search users|Command policy \(optional\)/);
assert.doesNotMatch(bundle, /window\.location\.hash="\/users\?status=locked"/);
assert.ok(bundle.includes('TnacUserWebAccessCell'), 'Shipped console.js mounts TnacUserWebAccessCell');

console.log('PASS: Users retains locked and enabled accounts from dashboard and legacy links; no filter controls');
