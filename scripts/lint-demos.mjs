#!/usr/bin/env node
// Lints the code blocks of the co-located component docs with the consumer
// plugin, `frontile/template-lint`, as an app would see them.
//
// Docfy renders these blocks as live demos, and agents copy them, so a demo
// that uses an unknown token class or a deprecated argument teaches it. Plain
// `ember-template-lint` does not read Markdown, so this script extracts every
// `gts`, `gjs` and `hbs` block, lints each one as its own file, and reports
// problems at their line in the `.md`. Errors fail the check; warnings (a raw
// element where a Frontile component exists) are listed but do not.
//
//   pnpm lint:demos [files…]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Linter from 'ember-template-lint';
import plugin from '../packages/frontile/template-lint/index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsRoot = path.join(root, 'packages/frontile/src/components');

const EXTENSIONS = { gts: 'gts', gjs: 'gjs', hbs: 'hbs', handlebars: 'hbs' };

/** The lintable code blocks of a Markdown file, with the line each starts on. */
export function codeBlocks(markdown) {
  const blocks = [];
  const lines = markdown.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = /^```(\w+)/.exec(lines[i]);
    if (!open) continue;
    const end = lines.findIndex((line, j) => j > i && line.startsWith('```'));
    if (end === -1) break;
    const ext = EXTENSIONS[open[1]];
    if (ext) {
      blocks.push({
        ext,
        line: i + 1,
        source: lines.slice(i + 1, end).join('\n')
      });
    }
    i = end;
  }
  return blocks;
}

function markdownFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith('.md'))
    .map((file) => path.join(dir, file))
    .sort();
}

async function main(files) {
  const linter = new Linter({
    config: { plugins: [plugin], extends: ['frontile:recommended'] }
  });
  // The deprecated-import check reads the saved file, so each block is
  // written out before it is linted.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frontile-demos-'));
  let errors = 0;
  let warnings = 0;

  try {
    for (const file of files) {
      const blocks = codeBlocks(fs.readFileSync(file, 'utf8'));
      for (const [index, block] of blocks.entries()) {
        const filePath = path.join(tmp, `block-${index}.${block.ext}`);
        fs.writeFileSync(filePath, block.source);
        const results = await linter.verify({
          source: block.source,
          filePath,
          moduleId: filePath
        });
        for (const result of results) {
          const level = result.severity === 2 ? 'error' : 'warning';
          if (result.severity === 2) errors++;
          else warnings++;
          const where = `${path.relative(root, file)}:${block.line + result.line}`;
          console.log(
            `${where}  ${level}  ${result.message}  ${result.rule ?? ''}`
          );
        }
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(
    `\n${errors} errors, ${warnings} warnings in ${files.length} files`
  );
  return errors === 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const files = args.length
    ? args.map((file) => path.resolve(file))
    : markdownFiles(docsRoot);
  process.exitCode = (await main(files)) ? 0 : 1;
}
