import { readFileSync } from 'fs';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { extensions, classicEmberSupport, ember } from '@embroider/vite';
import { babel } from '@rollup/plugin-babel';
import docfy from '@docfy/ember-vite';
import Icons from 'unplugin-icons/vite';
import { llmsPreamble } from './lib/llms-preamble.mjs';

// Agents and scripts fetching the component inventory shouldn't have to know
// it lives inside an Ember app's module graph - emitting it at dist's root
// makes it fetchable directly, the same way llms.txt is.
function emitComponentInventoryJson() {
  return {
    name: 'emit-component-inventory-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'component-inventory.json',
        source: readFileSync(
          new URL('./app/components/component-inventory.json', import.meta.url),
        ),
      });
    },
  };
}

// The `frontile` package's component manifest, served as the latest copy at
// /component-manifest.json. The copy in each npm release is the version-exact
// one; this is for readers that have no install to look in. Named apart from
// `manifest.json` so it is not mistaken for a web app manifest.
function emitComponentManifestJson() {
  return {
    name: 'emit-component-manifest-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'component-manifest.json',
        source: readFileSync(
          new URL('../packages/frontile/manifest.json', import.meta.url),
        ),
      });
    },
  };
}

// Two builds from one config:
//
//   vite build                        -> dist/      browser bundle + shell
//   vite build --ssr app/ssr-entry.ts -> dist-ssr/   same app, for Node
//
// The Node build renders the HTML that the browser build rehydrates, so both
// must go through the same Ember/babel transform stack. Declaring the plugins
// once is what guarantees that: a stack that drifted would still build cleanly
// and only show up as a rehydration mismatch at runtime. Only genuinely
// environment-specific settings sit behind `isSsrBuild`.
export default defineConfig(({ isSsrBuild }) => ({
  // Vite does not read `PORT` on its own. Honouring it lets a caller assign a
  // free port instead of hardcoding one, which is what keeps several git
  // worktrees from fighting over the same number. Unset falls back to Vite's
  // own default.
  server: process.env.PORT ? { port: Number(process.env.PORT) } : {},
  plugins: [
    docfy(
      /** @type {import('@docfy/ember-vite').DocfyViteOptions} */
      {
        root: process.cwd(),
        hmr: !isSsrBuild,
        // The Markdown mirrors and llms.txt belong to dist/, which the client
        // build owns.
        ...(isSsrBuild
          ? {}
          : {
              staticExport: {
                enabled: true,
                projectName: 'Frontile',
                projectDescription:
                  'A modern, accessible, and extensible component library for Ember.js applications, built with Tailwind CSS and Tailwind Variants.',
                projectPreamble: llmsPreamble,
                sectionNotes: {
                  // These pages are still published because apps on 0.17 need
                  // them, but an agent reading the index has no other way to
                  // tell them apart from the current Forms components, which
                  // sit directly above them under a near-identical heading.
                  'Forms (Legacy)':
                    'Deprecated, removed in 0.19.0. New code should use the Forms components above.',
                },
                // llms-full.txt is ~1.2 MB, past what most agents will load in
                // one go. These are the same content sliced by topic, so an
                // agent working on a component never has to pull the theming
                // and migration prose along with it. Keys are section labels,
                // which is what `sections` below resolves them to.
                llmsSplits: [
                  {
                    name: 'components',
                    sections: [
                      'Components',
                      'Buttons',
                      'Utilities',
                      'Status',
                      'Collections',
                      'Forms',
                      'Notifications',
                      'Overlays',
                      'Navigation',
                      'Disclosure',
                    ],
                  },
                  {
                    name: 'theming',
                    sections: [
                      'Theming & Styles',
                      'Design Tokens',
                      'Configuration',
                    ],
                  },
                  {
                    name: 'migrations',
                    sections: ['Migrations — v0.18'],
                  },
                ],
              },
            }),
      },
    ),
    Icons({ compiler: 'ember' }),

    // The component inventory JSON belongs to dist/, which the client build
    // owns, same as staticExport above.
    ...(isSsrBuild
      ? []
      : [emitComponentInventoryJson(), emitComponentManifestJson()]),

    // Nothing serves CSS out of the Node bundle.
    ...(isSsrBuild ? [] : [tailwindcss()]),
    classicEmberSupport(),
    ember(),
    babel({
      babelHelpers: 'runtime',
      extensions,
    }),
  ],

  ...(isSsrBuild
    ? {
        build: {
          outDir: 'dist-ssr',
          emptyOutDir: true,
          copyPublicDir: false,
          minify: false,
          target: 'node22',
        },
        ssr: {
          // Inline every dependency. The entry is loaded by ssr/prerender.mjs as
          // a plain file, so nothing is left to resolve Ember's virtual modules
          // at runtime.
          noExternal: true,
        },
      }
    : {
        build: {
          // ssr/prerender.mjs reads this to work out which lazy route chunks a
          // page needs, so each prerendered page can preload its own.
          manifest: true,
        },
      }),
}));
