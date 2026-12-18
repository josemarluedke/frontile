import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lint } from './helpers.mjs';

const RULE = 'frontile/no-unknown-token-class';
const hbs = (s) => lint(RULE, `<template>${s}</template>`);

// Pilot miss: a `type-<role>-<size>` utility that Frontile does not have.
test('rejects an invented type utility and names the real pair', async () => {
  assert.deepEqual(await hbs('<h2 class="type-header-lg">Hi</h2>'), [
    '`type-header-lg` is not a Frontile token class. Use `font-header text-header-lg`.'
  ]);
});

// Pilot miss: `on-surface-card` does not exist; the pilot borrowed the modal's.
test('rejects an on- color for a surface that has none', async () => {
  assert.deepEqual(await hbs('<p class="text-on-surface-card">Hi</p>'), [
    '`text-on-surface-card` is not a Frontile token class. `surface-card` has no `on-` color.'
  ]);
});

test('accepts real semantic colors, with variants and opacity', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="bg-surface-card text-on-surface-modal border-divider hover:bg-primary-soft/50 ring-focus text-on-primary dark:bg-neutral-subtle"></div>'
    ),
    []
  );
});

test('rejects an unknown level of a semantic category', async () => {
  assert.deepEqual(await hbs('<div class="bg-primary-loud"></div>'), [
    '`bg-primary-loud` is not a Frontile token class.'
  ]);
});

// Pilot miss: Tailwind's numbered palette instead of a semantic level.
test('rejects numbered palette colors', async () => {
  const message = (c, p) =>
    `\`${c}\` uses Tailwind's numbered palette. Use a Frontile semantic color instead, such as \`${p}-primary\` or \`${p}-neutral-soft\`.`;
  assert.deepEqual(
    await hbs(
      '<div class="bg-teal-600 text-neutral-500 hover:border-red-50/40"></div>'
    ),
    [
      message('bg-teal-600', 'bg'),
      message('text-neutral-500', 'text'),
      message('hover:border-red-50/40', 'border')
    ]
  );
});

test('rejects arbitrary raw colors', async () => {
  const message = (c) =>
    `\`${c}\` is a raw color. Use a Frontile semantic color instead, or add the color to \`allow\` if the app defines it.`;
  assert.deepEqual(
    await hbs(
      '<div class="bg-[#0f766e] text-[rgb(1,2,3)] border-[color:oklch(0.5_0.1_200)] fill-[hsl(10_20%_30%)]"></div>'
    ),
    [
      message('bg-[#0f766e]'),
      message('text-[rgb(1,2,3)]'),
      message('border-[color:oklch(0.5_0.1_200)]'),
      message('fill-[hsl(10_20%_30%)]')
    ]
  );
});

test('leaves arbitrary values that are not colors alone', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="bg-[url(/a.png)] text-[13px] border-[3px] bg-(--my-color) w-[calc(100%-2rem)]"></div>'
    ),
    []
  );
});

test('accepts real type, shadow and radius tokens beside Tailwind built-ins', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="font-header text-header-lg font-body text-body-md text-strong-md font-semibold font-mono font-regular text-sm text-center shadow-elevation-2 shadow-md rounded rounded-2xl rounded-pill rounded-full rounded-tl-lg rounded-[3px] font-[Inter]"></div>'
    ),
    []
  );
});

test('rejects an unknown size of a type role', async () => {
  assert.deepEqual(await hbs('<p class="text-header-huge text-body"></p>'), [
    '`text-header-huge` is not a Frontile token class.',
    '`text-body` is not a Frontile token class. Type roles need a size, such as `text-body-md`.'
  ]);
});

test('rejects an unknown font role', async () => {
  assert.deepEqual(await hbs('<p class="font-headline"></p>'), [
    '`font-headline` is not a Frontile token class.'
  ]);
});

test('rejects unknown elevations and radii', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="shadow-elevation-9 rounded-huge rounded-t-huge"></div>'
    ),
    [
      '`shadow-elevation-9` is not a Frontile token class.',
      '`rounded-huge` is not a Frontile token class.',
      '`rounded-t-huge` is not a Frontile token class.'
    ]
  );
});

test('allow takes exact classes and `*` prefixes', async () => {
  const config = { allow: ['bg-brand-*', 'text-on-surface-card'] };
  assert.deepEqual(
    await lint(
      RULE,
      '<template><div class="bg-brand-500 hover:bg-brand-600 text-on-surface-card bg-teal-600"></div></template>',
      config
    ),
    [
      "`bg-teal-600` uses Tailwind's numbered palette. Use a Frontile semantic color instead, such as `bg-primary` or `bg-neutral-soft`."
    ]
  );
});

test('rejects a malformed allow option', async () => {
  assert.deepEqual(
    await lint(RULE, '<template><div></div></template>', {
      allow: 'bg-brand-*'
    }),
    [
      'frontile/no-unknown-token-class: expected `true` or `{ allow: string[] }`, got {"allow":"bg-brand-*"}'
    ]
  );
});

test('checks classes in mustache literals, @class and @classes', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="p-2 {{if @on "bg-teal-600" "bg-primary"}}"></div>' +
        '<Card @class="type-body-sm" @classes={{hash base="rounded-huge"}} />' +
        '<div class={{this.styles.base size=@size class="text-on-surface-card"}}></div>'
    ),
    [
      "`bg-teal-600` uses Tailwind's numbered palette. Use a Frontile semantic color instead, such as `bg-primary` or `bg-neutral-soft`.",
      '`type-body-sm` is not a Frontile token class. Use `font-body text-body-sm`.',
      '`rounded-huge` is not a Frontile token class.',
      '`text-on-surface-card` is not a Frontile token class. `surface-card` has no `on-` color.'
    ]
  );
});

test('does not read variant values as classes', async () => {
  assert.deepEqual(
    await hbs('<div class={{this.styles.base color="teal-600"}}></div>'),
    []
  );
});

test('skips class fragments joined to a dynamic part', async () => {
  assert.deepEqual(
    await hbs(
      '<div class="bg-primary-{{@level}} text-on-{{@c}} {{@x}}-soft p-2 bg-teal-600"></div>' +
        '<div class={{concat "bg-primary-" @level}}></div>'
    ),
    [
      "`bg-teal-600` uses Tailwind's numbered palette. Use a Frontile semantic color instead, such as `bg-primary` or `bg-neutral-soft`."
    ]
  );
});

test('accepts a line-height modifier on a type role', async () => {
  assert.deepEqual(
    await hbs('<p class="text-body-md/6 text-header-lg/tight"></p>'),
    []
  );
});
