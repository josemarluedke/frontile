import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { lint, lintFile } from './helpers.mjs';
import { readFileSync } from 'node:fs';
import { useManifestForTesting } from '../data.mjs';

// v0.19 removed every deprecated argument and wrapper package, so the installed
// manifest has nothing left for this rule to flag. Lint against the v0.18.19
// manifest's buttons components instead: what an app on 0.18 lints against.
useManifestForTesting(
  JSON.parse(
    readFileSync(
      new URL('./fixtures/manifest-0.18.json', import.meta.url),
      'utf8'
    )
  )
);

const RULE = 'frontile/no-deprecated-args';
const hbs = (s) => lint(RULE, `<template>${s}</template>`);

// Pilot miss: the pre-0.18 argument names.
test('rejects a renamed argument with the manifest’s guidance', async () => {
  assert.deepEqual(await hbs('<Button @intent="primary">Go</Button>'), [
    '`@intent` on `<Button>` is deprecated. Use `color`. `default` is now `neutral`.'
  ]);
});

test('accepts the current argument names', async () => {
  assert.deepEqual(
    await hbs('<Button @color="primary" @variant="outline">Go</Button>'),
    []
  );
});

test('rejects a deprecated value of a current argument', async () => {
  assert.deepEqual(
    await hbs(
      '<CloseButton @variant="transparent" /><CloseButton @variant={{"subtle"}} />'
    ),
    [
      '`@variant="transparent"` on `<CloseButton>` is deprecated. Use `@variant="ghost"`.',
      '`@variant="subtle"` on `<CloseButton>` is deprecated. Use `@variant="soft"`.'
    ]
  );
});

test('ignores elements that are not Frontile components', async () => {
  assert.deepEqual(await hbs('<MyButton @intent="primary" />'), []);
});

test('rejects imports from the deprecated wrapper packages, once per file', async () => {
  const file = fileURLToPath(
    new URL('./fixtures/deprecated-import.gts', import.meta.url)
  );
  assert.deepEqual(await lintFile(RULE, file), [
    {
      message:
        "`@frontile/buttons` is deprecated. Import from `frontile` instead: import { Button, ButtonGroup } from 'frontile';",
      line: 2
    }
  ]);
});

test('ignores a same-named component imported from elsewhere', async () => {
  const file = fileURLToPath(
    new URL('./fixtures/own-button.gts', import.meta.url)
  );
  assert.deepEqual(await lintFile(RULE, file), []);
});

test('still checks Frontile components imported under another name or from a wrapper', async () => {
  const file = fileURLToPath(
    new URL('./fixtures/frontile-button.gts', import.meta.url)
  );
  assert.deepEqual(
    (await lintFile(RULE, file)).map((r) => r.message),
    [
      "`@frontile/buttons` is deprecated. Import from `frontile` instead: import { Chip } from 'frontile';",
      '`@intent` on `<FButton>` is deprecated. Use `color`. `default` is now `neutral`.',
      '`@appearance` on `<Chip>` is deprecated. Use `variant`. `default` is now `solid`, `outlined` is `outline`, and `faded` is `soft`.'
    ]
  );
});
