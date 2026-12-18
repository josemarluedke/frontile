#!/usr/bin/env node
// Check a Design System folder: the type's format, the data-frontile tags,
// and that every class a README or other Markdown names is in bundle.css.
//
// It reads only the folder, so it also runs on a folder with an overlay
// merged in after the release was built.
//
// Usage: node lib/design-system/check.mjs <folder>   (the folder holding project/)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { missingClasses } from './classes.mjs';
import { validateFolder } from './validate.mjs';

const TEXT = /\.(md|html|css|json|txt|svg|ts)$/;

export function readFolder(project) {
  const files = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const rel = relative(project, p).split('\\').join('/');
        files[rel] = TEXT.test(name)
          ? readFileSync(p, 'utf8')
          : readFileSync(p);
      }
    }
  };
  walk(project);
  return files;
}

/** Components the folder itself declares, from index.d.ts. */
function declaredComponents(files) {
  const dts = files['components/index.d.ts'];
  if (!dts) return undefined;
  return new Set(
    [...String(dts).matchAll(/^export interface (\w+)Props\b/gm)].map(
      (m) => m[1],
    ),
  );
}

/** @returns {string[]} problems; empty when the folder passes */
export function checkFolder(files) {
  const problems = validateFolder(files, {
    components: declaredComponents(files),
  });
  const css = files['components/bundle.css'];
  if (css !== undefined) {
    const markdown = Object.fromEntries(
      Object.entries(files)
        .filter(([p]) => p.endsWith('.md'))
        .map(([p, v]) => [p, String(v)]),
    );
    for (const { file, className } of missingClasses(markdown, String(css))) {
      problems.push(
        `${file}: names class "${className}", which components/bundle.css does not define`,
      );
    }
  }
  return problems;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node lib/design-system/check.mjs <folder>');
    process.exit(2);
  }
  const project = join(resolve(folder), 'project');
  const problems = checkFolder(readFolder(project));
  if (problems.length) {
    console.error(`${problems.length} problem(s) in ${project}:`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`${project}: ok`);
}
