// components/bundle.js: entry.js and canvas-adapter.js, Ember's runtime and
// template compiler and Frontile's built dist, rolled into one classic script.
//
// Ember's @ember/* and @glimmer/* modules come from ember-source's own ES
// build, as Embroider maps them. Frontile's dist still calls
// precompileTemplate(); those templates are compiled to wire format here, and
// Embroider's macros are evaluated the way an app build would, with the site
// as the app.
//
// The Design System type requires the script be a classic script with no
// literal `</script` or `<!--`. It is also written ASCII-only: a page that
// does not declare UTF-8 would otherwise mis-decode its strings.

import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { babel } from '@rollup/plugin-babel';
import { minify } from 'terser';
import { buildMacros } from '@embroider/macros/babel';

const here = dirname(fileURLToPath(import.meta.url));
const SITE = join(here, '../../..');
const REPO = join(SITE, '..');
const FRONTILE = join(REPO, 'packages/frontile');
const require = createRequire(join(SITE, 'package.json'));

export { BUNDLE_BUDGET } from '../validate.mjs';

export const BUNDLE_HEADER = (namespace) =>
  `/* @ds-bundle: {"format":4,"namespace":"${namespace}"} */\n`;

const EMBER_DIR = realpathSync(join(SITE, 'node_modules/ember-source'));
const EMBER_PACKAGES = join(EMBER_DIR, 'dist/prod/packages');
export const EMBER_VERSION = JSON.parse(
  readFileSync(join(EMBER_DIR, 'package.json'), 'utf8'),
).version;

const EMBER_ID =
  /^(@ember\/[^/]+|@glimmer\/[^/]+|@simple-dom\/[^/]+|ember|rsvp|backburner\.js|dag-map|route-recognizer|router_js|ember-testing)(\/.*)?$/;

/** A module the bundle can provide to a compiled demo, by specifier. */
export const isProvided = (id) =>
  id === 'frontile' ||
  id.startsWith('frontile/') ||
  EMBER_ID.test(id) ||
  id === 'ember-modifier' ||
  id === 'decorator-transforms/runtime' ||
  id === 'decorator-transforms/runtime-esm';

function emberResolver() {
  return {
    name: 'ember-source',
    resolveId(id) {
      if (id === 'frontile') return join(FRONTILE, 'dist/index.js');
      if (id.startsWith('frontile/'))
        return join(FRONTILE, 'dist', `${id.slice('frontile/'.length)}.js`);
      if (
        id === 'decorator-transforms/runtime' ||
        id === 'decorator-transforms/runtime-esm'
      )
        return require.resolve('decorator-transforms/runtime-esm');
      const m = EMBER_ID.exec(id);
      if (!m) return null;
      const base = join(EMBER_PACKAGES, m[1], ...(m[2] ? [m[2].slice(1)] : []));
      for (const cand of [`${base}.js`, join(base, 'index.js')]) {
        try {
          if (statSync(cand).isFile()) return cand;
        } catch {
          // not this candidate
        }
      }
      return null;
    },
  };
}

/** `virtual:frontile-args` and `virtual:frontile-modules`, generated. */
function virtuals({ args, modules }) {
  // Resolved inside packages/frontile, so their imports resolve as Frontile's do.
  const ids = {
    'virtual:frontile-args': join(FRONTILE, '\0frontile-args.js'),
    'virtual:frontile-modules': join(FRONTILE, '\0frontile-modules.js'),
  };
  const sources = {
    [ids['virtual:frontile-args']]: `export default ${JSON.stringify(args)};\n`,
    [ids['virtual:frontile-modules']]: [
      ...modules.map((m, i) => `import * as m${i} from ${JSON.stringify(m)};`),
      `export default {${modules.map((m, i) => `${JSON.stringify(m)}: m${i}`).join(', ')}};`,
      '',
    ].join('\n'),
  };
  return {
    name: 'frontile-virtuals',
    resolveId: (id) => ids[id] ?? null,
    load: (id) => sources[id] ?? null,
  };
}

/**
 * @param {{
 *   args: Record<string, string[]>,
 *   modules: string[],
 *   namespace?: string,
 *   frontileVersion: string,
 *   minifyCode?: boolean,
 * }} opts
 * @returns {Promise<{code: string, bytes: number, gzipBytes: number}>}
 */
export async function buildBundle({
  args,
  modules,
  namespace = 'Frontile',
  frontileVersion,
  minifyCode = true,
}) {
  const unknown = modules.filter((m) => !isProvided(m));
  if (unknown.length)
    throw new Error(`bundle: cannot provide ${unknown.join(', ')}`);

  const templatePlugin =
    require.resolve('babel-plugin-ember-template-compilation');
  const cwd = process.cwd();
  // buildMacros reads the app's package.json from the working directory too.
  process.chdir(SITE);
  let output;
  try {
    const macros = buildMacros({ dir: SITE });
    const bundle = await rollup({
      input: join(here, 'entry.js'),
      plugins: [
        virtuals({ args, modules }),
        emberResolver(),
        nodeResolve({
          rootDir: FRONTILE,
          exportConditions: ['browser', 'import', 'default'],
          browser: true,
          preferBuiltins: false,
        }),
        babel({
          babelHelpers: 'bundled',
          babelrc: false,
          configFile: false,
          // Frontile's dist and its dependencies; Ember's own build is final.
          include: [join(FRONTILE, '**'), '**/node_modules/**'],
          exclude: [join(EMBER_PACKAGES, '**')],
          extensions: ['.js', '.mjs'],
          plugins: [
            [
              templatePlugin,
              { targetFormat: 'wire', transforms: [...macros.templateMacros] },
            ],
            ...macros.babelMacros,
          ],
        }),
        {
          name: 'defines',
          transform(code) {
            if (
              !code.includes('__FRONTILE_VERSION__') &&
              !code.includes('process.env')
            )
              return null;
            return code
              .replace('__FRONTILE_VERSION__', JSON.stringify(frontileVersion))
              .replace('__EMBER_VERSION__', JSON.stringify(EMBER_VERSION))
              .replace(/process\.env\.NODE_ENV/g, '"production"')
              .replace(/\bprocess\.env\b/g, '({})');
          },
        },
      ],
      onwarn(w, warn) {
        if (w.code === 'CIRCULAR_DEPENDENCY' || w.code === 'THIS_IS_UNDEFINED')
          return;
        warn(w);
      },
    });
    ({ output } = await bundle.generate({
      format: 'iife',
      name: namespace,
      inlineDynamicImports: true,
      generatedCode: 'es2015',
      // The canvas wrappers go on the global itself, so x-import finds Frontile.Button.
      footer: `Object.keys(${namespace}.ui).forEach(function (k) { ${namespace}[k] = ${namespace}.ui[k]; });`,
    }));
    await bundle.close();
  } finally {
    process.chdir(cwd);
  }
  let code = output[0].code;
  if (minifyCode) {
    code = (
      await minify(code, {
        ecma: 2020,
        module: false,
        compress: { passes: 2 },
        mangle: true,
        format: { ascii_only: true },
      })
    ).code;
  }
  code = `${BUNDLE_HEADER(namespace)}${safeScript(code)}\n`;
  if (!minifyCode && /[\u0080-\uffff]/.test(code))
    code = code.replace(
      /[\u0080-\uffff]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
    );
  return {
    code,
    bytes: Buffer.byteLength(code),
    gzipBytes: gzipSync(code).length,
  };
}

/** No literal `</script` or `<!--`, so the code is safe inline and as a classic script. */
export function safeScript(code) {
  return code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3C!--');
}
