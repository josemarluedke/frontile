// Loads the two generated files the rules check against, from the install the
// app is linting with. Nothing is copied into the plugin, so the allowlists move
// with the installed version:
//
// - `frontile/manifest.json`, which sits beside this folder in the package;
// - `@frontile/theme/tokens/tokens.dtcg.json`, resolved from `frontile` itself,
//   the way the app's bundler resolves the theme.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let cache;

/** `{ manifest, tokenNames }`, read once per process. */
export function loadData() {
  cache ??= {
    manifest: readJson(path.join(here, '..', 'manifest.json')),
    tokenNames: readTokenNames(
      path.join(themePackageDir(), 'tokens', 'tokens.dtcg.json')
    )
  };
  return cache;
}

/**
 * Tests only: lint against `manifest` in place of the installed one, until the
 * returned function restores it. v0.19 removed every deprecated argument and
 * wrapper package, so the rules that act on deprecations need a manifest from
 * a release that still had them, the way an app on that release lints.
 */
export function useManifestForTesting(manifest) {
  const previous = loadData();
  cache = { ...previous, manifest };
  return () => {
    cache = previous;
  };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * The theme's `exports` map exposes neither `package.json` nor `tokens/`, so
 * resolve `addon-main.js` (exported, and present before a build) and walk up to the package root.
 */
function themePackageDir() {
  let dir = path.dirname(require.resolve('@frontile/theme/addon-main.js'));
  for (;;) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg) && readJson(pkg).name === '@frontile/theme') {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error('frontile/template-lint: cannot find @frontile/theme');
    }
    dir = parent;
  }
}

/**
 * Every token name in the DTCG resolver document: the base set and every
 * theme context. Names are the CSS custom property without its `--`, such as
 * `color-primary-soft`, `text-header-lg` or `radius-pill`.
 */
function readTokenNames(file) {
  const doc = readJson(file);
  const names = new Set();
  const add = (group) => {
    for (const key of Object.keys(group)) {
      if (!key.startsWith('$')) names.add(key);
    }
  };
  for (const set of Object.values(doc.sets ?? {})) {
    for (const source of set.sources ?? []) add(source);
  }
  for (const modifier of Object.values(doc.modifiers ?? {})) {
    for (const context of Object.values(modifier.contexts ?? {})) {
      for (const source of context) add(source);
    }
  }
  return names;
}
