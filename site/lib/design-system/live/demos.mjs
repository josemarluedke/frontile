// Compile a docs demo (a `gts preview` fence of a component .md) into a small
// module the component's preview mounts live with Frontile.mountDemo().
//
// The demo is compiled the way the docs site compiles it: content-tag turns
// its <template> into template() calls, Babel strips the types, compiles the
// templates to wire format and transforms the decorators. Its Frontile,
// Ember and Glimmer imports stay imports, resolved at run time from the
// bundle (`Frontile.modules`), so a demo shares the bundle's single Ember and
// Frontile. Anything else it imports (the site's demo icons and helpers,
// valibot) is bundled into the demo itself.
//
// The result is a function body `(require, module, exports) => …` in CommonJS
// form, minified and ASCII-only, safe to inline in a <script>.

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformAsync } from '@babel/core';
import { Preprocessor } from 'content-tag';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { minify } from 'terser';
import Icons from 'unplugin-icons/rollup';

import { isProvided, safeScript } from './bundle.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SITE = join(here, '../../..');
const require = createRequire(join(SITE, 'package.json'));
const DEMO = '\0frontile-demo.gts';
const preprocessor = new Preprocessor();

/** `site/components/x` → the site's app/components/x.{gts,ts,js}. */
function siteAlias() {
  return {
    name: 'site-alias',
    resolveId(id) {
      if (!id.startsWith('site/')) return null;
      const base = join(SITE, 'app', id.slice('site/'.length));
      for (const ext of ['.gts', '.ts', '.gjs', '.js']) {
        if (existsSync(base + ext)) return base + ext;
      }
      return null;
    },
  };
}

function compileModules() {
  const templatePlugin =
    require.resolve('babel-plugin-ember-template-compilation');
  return {
    name: 'compile-demo',
    async transform(code, id) {
      const isDemo = id === DEMO;
      if (!isDemo && !/\.(gts|gjs|ts)$/.test(id) && !id.includes('~icons/'))
        return null;
      if (!isDemo && id.includes('/node_modules/')) return null;
      const source = /\.g[jt]s$/.test(id)
        ? preprocessor.process(code, { filename: id }).code
        : code;
      const out = await transformAsync(source, {
        filename: isDemo ? 'demo.gts' : id,
        babelrc: false,
        configFile: false,
        sourceMaps: false,
        plugins: [
          [
            '@babel/plugin-transform-typescript',
            {
              allExtensions: true,
              onlyRemoveTypeImports: true,
              allowDeclareFields: true,
            },
          ],
          [templatePlugin, { targetFormat: 'wire' }],
          [
            'module:decorator-transforms',
            { runtime: { import: 'decorator-transforms/runtime-esm' } },
          ],
        ],
      });
      return { code: out.code, map: null };
    },
  };
}

/**
 * @param {string} snippet  the fence's source
 * @param {{cache?: object}} [opts]  a rollup cache shared across demos
 * @returns {Promise<{code: string, imports: string[], cache: object} | {error: string, cache?: object}>}
 */
export async function compileDemo(snippet, { cache } = {}) {
  const imports = new Set();
  let bundle;
  try {
    bundle = await rollup({
      input: DEMO,
      cache,
      treeshake: true,
      external: (id) => {
        if (!isProvided(id)) return false;
        imports.add(id);
        return true;
      },
      plugins: [
        {
          name: 'demo-source',
          resolveId: (id) => (id === DEMO ? DEMO : null),
          load: (id) => (id === DEMO ? snippet : null),
        },
        siteAlias(),
        Icons({ compiler: 'ember' }),
        nodeResolve({
          rootDir: SITE,
          exportConditions: ['browser', 'import', 'default'],
          browser: true,
          preferBuiltins: false,
          extensions: ['.mjs', '.js', '.ts', '.gts'],
        }),
        compileModules(),
      ],
      onwarn(w, warn) {
        if (
          [
            'CIRCULAR_DEPENDENCY',
            'THIS_IS_UNDEFINED',
            // Docs demos import a few names they don't use.
            'UNUSED_EXTERNAL_IMPORT',
          ].includes(w.code)
        )
          return;
        warn(w);
      },
    });
    const { output } = await bundle.generate({
      format: 'cjs',
      exports: 'named',
      interop: 'esModule',
      generatedCode: 'es2015',
      inlineDynamicImports: true,
    });
    // A top-level `var`, so the minifier keeps the otherwise unused function.
    const min = await minify(
      `var __demo = function (require, module, exports) {\n${output[0].code}\n};`,
      {
        ecma: 2020,
        module: false,
        toplevel: false,
        compress: { passes: 2 },
        mangle: true,
        format: { ascii_only: true },
      },
    );
    const fn = /^var __demo\s*=\s*([\s\S]*?);?$/.exec(min.code)?.[1];
    if (!fn) throw new Error('demo did not minify to one function');
    const code = safeScript(fn);
    const newCache = bundle.cache;
    await bundle.close();
    return { code, imports: [...imports].sort(), cache: newCache };
  } catch (e) {
    await bundle?.close();
    return { error: String(e.message ?? e).split('\n')[0] };
  }
}
