import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toArtifactTokens, compileTokensCss } from './tokens.mjs';

const rgb = (hex, components, alpha) => ({
  colorSpace: 'srgb',
  components,
  hex,
  ...(alpha === undefined ? {} : { alpha }),
});

const dtcg = {
  sets: {
    frontile: {
      sources: [
        {
          'font-header': {
            $type: 'fontFamily',
            $value: ['Open Sans', 'system-ui', 'sans-serif'],
          },
          'font-marquee': { $type: 'fontFamily', $value: ['Domine', 'serif'] },
          'font-size-2': {
            $type: 'dimension',
            $value: { value: 0.5, unit: 'rem' },
          },
          'text-header-md': {
            $type: 'typography',
            $value: {
              fontFamily: ['Open Sans', 'system-ui', 'sans-serif'],
              fontSize: { value: 1.067, unit: 'rem' },
              fontWeight: 600,
              letterSpacing: { value: -0.03125, unit: 'rem' },
              lineHeight: 1.4,
            },
          },
          'text-strong-md': {
            $type: 'typography',
            $value: {
              fontFamily: ['Open Sans', 'system-ui', 'sans-serif'],
              fontSize: { value: 1.067, unit: 'rem' },
              fontWeight: 700,
              letterSpacing: { value: 0, unit: 'rem' },
              lineHeight: 1.4,
            },
          },
          'radius-md': {
            $type: 'dimension',
            $value: { value: 0.375, unit: 'rem' },
          },
          'shadow-elevation-1': {
            $type: 'shadow',
            $value: [
              {
                color: rgb('#000000', [0, 0, 0], 0.04),
                offsetX: { value: 0, unit: 'px' },
                offsetY: { value: 2, unit: 'px' },
                blur: { value: 4, unit: 'px' },
                spread: { value: 0, unit: 'px' },
              },
            ],
          },
          'size-icon-md': {
            $type: 'dimension',
            $value: { value: 1, unit: 'rem' },
          },
        },
      ],
    },
  },
  modifiers: {
    theme: {
      contexts: {
        light: [
          {
            'color-primary': {
              $type: 'color',
              $value: rgb('#0d9488', [0.05, 0.58, 0.53]),
            },
            'color-divider': {
              $type: 'color',
              $value: rgb('#111111', [0.07, 0.07, 0.07], 0.15),
            },
            'color-on-primary': {
              $type: 'color',
              $value: rgb('#ffffff', [1, 1, 1]),
            },
            'opacity-disabled': { $type: 'number', $value: 0.5 },
          },
        ],
        dark: [
          {
            'color-primary': {
              $type: 'color',
              $value: rgb('#5eead4', [0.37, 0.92, 0.83]),
            },
            'color-divider': {
              $type: 'color',
              $value: rgb('#ffffff', [1, 1, 1], 0.2),
            },
            'color-on-primary': {
              $type: 'color',
              $value: rgb('#000000', [0, 0, 0]),
            },
            'opacity-disabled': { $type: 'number', $value: 0.4 },
          },
        ],
      },
    },
  },
};

const fonts = [
  {
    family: 'Open Sans',
    file: 'fonts/open-sans-variable.woff2',
    weight: '300 800',
    style: 'normal',
  },
];
const meta = { frontileVersion: '1.2.3', frontileCommit: 'abc1234' };

test('colours become one flat list with light and dark values and color- names', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  assert.deepEqual(t.color.themes, [
    { id: 'light', name: 'Light' },
    { id: 'dark', name: 'Dark' },
  ]);
  const primary = t.color.tokens.find((x) => x.name === 'color-primary');
  assert.deepEqual(primary.value, { light: '#0d9488', dark: '#5eead4' });
  assert.match(primary.usage, /bg-primary/);
});

test('a colour with alpha becomes 8-digit hex', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  const divider = t.color.tokens.find((x) => x.name === 'color-divider');
  assert.deepEqual(divider.value, { light: '#11111126', dark: '#ffffff33' });
});

test('type groups come from text-<role>-<size>, families from font-<role>', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  assert.equal(t.type.families.header, '"Open Sans", system-ui, sans-serif');
  assert.equal(t.type.families.marquee, 'Domine, serif');
  const strong = t.type.groups.find((g) => g.name === 'Strong');
  // strong has no font-strong; it takes the first family with the same stack
  assert.equal(strong.family, 'header');
  assert.deepEqual(strong.styles[0], {
    name: 'text-strong-md',
    fontSize: '1.067rem',
    lineHeight: 1.4,
    fontWeight: 700,
    letterSpacing: '0rem',
    usage: 'Classes: font-header text-strong-md.',
  });
  assert.deepEqual(t.type.fonts, fonts);
});

test('dimensions, shadows and per-theme numbers land in list families', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  assert.deepEqual(
    t.radius.tokens.map((x) => [x.name, x.value]),
    [['radius-md', '0.375rem']],
  );
  assert.equal(t.shadow.tokens[0].value, '0px 2px 4px 0px #0000000a');
  assert.equal(t.iconSize.tokens[0].name, 'size-icon-md');
  assert.equal(t.fontSize.tokens[0].value, '0.5rem');
  assert.deepEqual(
    t.opacity.tokens.map((x) => [x.name, x.value]),
    [['opacity-disabled', '0.5']],
  );
  assert.match(t.opacity.tokens[0].usage, /0\.4 in the dark theme/);
});

test('meta is stamped and version stays the format integer', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  assert.equal(t.version, 1);
  assert.equal(t.meta.frontileVersion, '1.2.3');
  assert.equal(t.meta.frontileCommit, 'abc1234');
});

test('every token name is valid and used once', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  const names = Object.entries(t)
    .filter(([k, v]) => k !== 'type' && v && Array.isArray(v.tokens))
    .flatMap(([, v]) => v.tokens.map((x) => x.name));
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.match(n, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/);
});

test('tokens.css carries the generated marker, both themes and the font faces', () => {
  const t = toArtifactTokens(dtcg, { name: 'Frontile', fonts, meta });
  const css = compileTokensCss(t, 'Frontile');
  assert.equal(
    css.split('\n')[0],
    '/* Frontile — generated from tokens.json */',
  );
  assert.match(
    css,
    /:root, \[data-theme="light"\] \{[^}]*--color-primary: #0d9488;/,
  );
  assert.match(css, /\[data-theme="dark"\] \{[^}]*--color-primary: #5eead4;/);
  assert.match(css, /--radius-md: 0\.375rem;/);
  assert.match(css, /--font-header: "Open Sans", system-ui, sans-serif;/);
  assert.match(
    css,
    /@font-face \{ font-family: "Open Sans"; src: url\("fonts\/open-sans-variable\.woff2"\)/,
  );
});
