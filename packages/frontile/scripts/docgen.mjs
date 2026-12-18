// Component docgen shared by the `frontile` package (manifest.json) and the
// docs site (API tables). It parses emitted `.d.ts` declarations with
// glimmer-docgen-typescript, then repairs the `WithBoundArgs` types the plain
// tsc program cannot resolve (see ./bound-args.cjs).
//
// What each caller does with the result differs: the site highlights types and
// renders descriptions as HTML; the manifest keeps them as plain text. That
// presentation stays with the caller, so this module returns plain docgen data.
import docgen from 'glimmer-docgen-typescript';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { collectBoundArgs, applyBoundArgs } = require('./bound-args.cjs');

/**
 * @param {Array<{ root: string, pattern: string }>} sources glob patterns,
 *   each relative to its `root`; `fileName` in the output is relative to the
 *   first source's root.
 * @returns {import('glimmer-docgen-typescript').ComponentDoc[]}
 */
export function parseComponents(sources) {
  const components = docgen.parse(sources);
  const root = sources[0].root;

  const boundArgs = collectBoundArgs(
    [...new Set(components.map((c) => path.join(root, c.fileName)))],
    root
  );

  const tally = components.reduce(
    (total, component) => {
      const { expected, applied } = applyBoundArgs(component, boundArgs);
      return {
        expected: total.expected + expected,
        applied: total.applied + applied
      };
    },
    { expected: 0, applied: 0 }
  );

  if (tally.applied !== tally.expected) {
    throw new Error(
      `bound-args: resolved ${tally.expected} bound components but only rewrote ` +
        `${tally.applied}. glimmer-docgen-typescript's output shape likely changed — ` +
        `the unrewritten entries are rendering as \`never\`.`
    );
  }

  return components;
}
