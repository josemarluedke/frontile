import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Linter from 'ember-template-lint';
import plugin from '../index.mjs';
import { lint } from './helpers.mjs';
import { useManifestForTesting } from '../data.mjs';

const RULE = 'frontile/prefer-frontile-component';
const hbs = (s) => lint(RULE, `<template>${s}</template>`);
const message = (el, name) =>
  `A raw \`<${el}>\` rebuilds a Frontile component. Use \`${name}\`: import { ${name} } from 'frontile';`;

// Pilot miss: a hand-styled <select> where Frontile has one.
test('names the Frontile component for a raw select', async () => {
  assert.deepEqual(await hbs('<select><option>A</option></select>'), [
    message('select', 'Select')
  ]);
});

test('covers button, textarea and table', async () => {
  assert.deepEqual(
    await hbs(
      '<button type="button">Go</button><textarea></textarea><table></table>'
    ),
    [
      message('button', 'Button'),
      message('textarea', 'Textarea'),
      message('table', 'Table')
    ]
  );
});

test('picks the component by input type', async () => {
  assert.deepEqual(
    await hbs(
      '<input /><input type="email" /><input type="checkbox" /><input type="checkbox" role="switch" /><input type="radio" /><input type="submit" />'
    ),
    [
      message('input', 'Input'),
      message('input', 'Input'),
      message('input', 'Checkbox'),
      message('input', 'Switch'),
      message('input', 'Radio'),
      message('input', 'Button')
    ]
  );
});

test('leaves inputs Frontile has no component for alone', async () => {
  assert.deepEqual(
    await hbs(
      '<input type="hidden" /><input type="file" /><input type="range" /><input type="color" />'
    ),
    []
  );
});

test('leaves Frontile components and other elements alone', async () => {
  assert.deepEqual(await hbs('<Button>Go</Button><Select /><div></div>'), []);
});

test('recommended config: warnings for raw elements, errors for tokens and args', async () => {
  // v0.19's manifest has no deprecated arguments; see no-deprecated-args.test.mjs.
  const restore = useManifestForTesting(
    JSON.parse(
      readFileSync(
        new URL('./fixtures/manifest-0.18.json', import.meta.url),
        'utf8'
      )
    )
  );
  try {
    const linter = new Linter({
      config: { plugins: [plugin], extends: ['frontile:recommended'] }
    });
    const results = await linter.verify({
      source:
        '<template><select></select><div class="bg-teal-600"></div><Button @intent="primary" /></template>',
      filePath: 'app/components/example.gts',
      moduleId: 'app/components/example'
    });
    assert.deepEqual(results.map((r) => [r.rule, r.severity]).sort(), [
      ['frontile/no-deprecated-args', 2],
      ['frontile/no-unknown-token-class', 2],
      ['frontile/prefer-frontile-component', 1]
    ]);
  } finally {
    restore();
  }
});
