import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTokens,
  dtcgColor,
  evaluate,
  readCustomProperties,
  replaceFrontmatter,
  substituteVars,
  toCss,
  toDtcg
} from '../scripts/tokens.mjs';

const tokens = buildTokens();
const css = toCss(tokens);
const dtcg = toDtcg(tokens);
const shared = dtcg.sets.frontile.sources[0];
const light = dtcg.modifiers.theme.contexts.light[0];
const dark = dtcg.modifiers.theme.contexts.dark[0];

/** The declarations of the CSS block whose selector is exactly `selector`. */
function block(selector) {
  // Blocks are separated by a blank line, so `.dark` alone does not match the
  // second line of the shared `.light,\n.dark` selector.
  const match = new RegExp(`\\n\\n${selector} \\{\\n([\\s\\S]*?)\\n\\}`).exec(
    css
  );
  assert.ok(match, `no ${selector} block`);
  return readCustomProperties(match[1]);
}

test('a color differs between the light and dark blocks', () => {
  assert.equal(block('\\.light').get('--color-primary'), '#076873');
  assert.equal(block('\\.dark').get('--color-primary'), '#47c1c7');

  assert.equal(light['color-primary'].$value.hex, '#076873');
  assert.equal(dark['color-primary'].$value.hex, '#47c1c7');
});

test('a generated on-* color pairs with its background in each theme', () => {
  // primary-firm is dark in light mode and light in dark mode, so its
  // contrast text flips from white to black.
  assert.equal(block('\\.light').get('--color-primary-firm'), '#01525c');
  assert.equal(block('\\.light').get('--color-on-primary-firm'), '#ffffff');
  assert.equal(block('\\.dark').get('--color-on-primary-firm'), '#000000');

  assert.deepEqual(light['color-on-primary-firm'], {
    $type: 'color',
    $value: { colorSpace: 'srgb', components: [1, 1, 1], hex: '#ffffff' }
  });
});

test('translucent veils get no on-* color', () => {
  assert.ok(light['color-surface-overlay-strong']);
  assert.equal(light['color-on-surface-overlay-strong'], undefined);
});

test('a radius calc() is written out as a plain value', () => {
  const sharedBlock = block('\\.light,\\n\\.dark');
  assert.equal(sharedBlock.get('--radius-xl'), '0.75rem');
  assert.deepEqual(shared['radius-xl'], {
    $type: 'dimension',
    $value: { value: 0.75, unit: 'rem' }
  });
  assert.doesNotMatch(css, /calc\(|var\(/);
});

test('var() references are followed to the value in the same theme', () => {
  // `background` is `var(--color-surface-app)`.
  assert.equal(block('\\.light').get('--color-background'), '#ffffff');
  assert.equal(block('\\.dark').get('--color-background'), '#000000');
});

test('rgba() is kept as authored and carries its alpha into DTCG', () => {
  assert.equal(
    block('\\.light').get('--color-divider'),
    'rgba(17, 17, 17, 0.15)'
  );
  assert.equal(light['color-divider'].$value.alpha, 0.15);
});

test('disabled opacity is per theme', () => {
  assert.equal(block('\\.light').get('--opacity-disabled'), '0.5');
  assert.equal(block('\\.dark').get('--opacity-disabled'), '0.4');
});

test('a type style pairs its role family', () => {
  assert.deepEqual(shared['text-strong-md'].$value.fontFamily, [
    'Open Sans',
    'system-ui',
    '-apple-system',
    'Segoe UI',
    'sans-serif'
  ]);
  assert.equal(shared['text-header-md'].$value.lineHeight, 1.4);
  assert.deepEqual(shared['text-header-md'].$value.letterSpacing, {
    value: -0.03125,
    unit: 'rem'
  });
});

test('scope leaves out the raw palette and Tailwind scales', () => {
  const names = [
    ...Object.keys(shared),
    ...Object.keys(light),
    ...Object.keys(dark)
  ];
  assert.ok(!names.some((name) => /^color-(teal|gray|orange)-/.test(name)));
  assert.ok(!names.some((name) => name.startsWith('spacing')));
  assert.ok(!names.some((name) => name.endsWith('-full')));
  assert.ok(names.includes('breakpoint-md'));
});

test('the DTCG document is a 2025.10 resolver with a theme modifier', () => {
  assert.equal(dtcg.version, '2025.10');
  assert.deepEqual(Object.keys(dtcg.modifiers.theme.contexts), [
    'light',
    'dark'
  ]);
  assert.deepEqual(dtcg.resolutionOrder, [
    { $ref: '#/sets/frontile' },
    { $ref: '#/modifiers/theme' }
  ]);
  for (const name of Object.keys({ ...shared, ...light, ...dark })) {
    assert.doesNotMatch(name, /[{}.]|^\$/, `invalid DTCG name ${name}`);
  }
});

test('evaluate: calc() arithmetic with one unit', () => {
  assert.deepEqual(evaluate('calc(0.5rem * 1.5)'), {
    value: 0.75,
    unit: 'rem'
  });
  assert.deepEqual(evaluate('calc(calc(1rem / 2) + 0.25rem)'), {
    value: 0.75,
    unit: 'rem'
  });
  assert.deepEqual(evaluate('-0.5px'), { value: -0.5, unit: 'px' });
  assert.throws(() => evaluate('calc(1rem + 1px)'), /Mixed units/);
});

test('substituteVars: follows chains and rejects cycles', () => {
  const props = new Map([
    ['--a', 'var(--b)'],
    ['--b', '2px'],
    ['--c', 'var(--d)'],
    ['--d', 'var(--c)']
  ]);
  assert.equal(substituteVars('calc(var(--a) * 2)', props), 'calc(2px * 2)');
  assert.throws(() => substituteVars('var(--c)', props), /Circular/);
});

test('dtcgColor: 8-digit hex becomes srgb with alpha and a 6-digit hex', () => {
  assert.deepEqual(dtcgColor('#00000080'), {
    colorSpace: 'srgb',
    components: [0, 0, 0],
    alpha: 0.50196,
    hex: '#000000'
  });
});

test('replaceFrontmatter: keeps the prose', () => {
  const result = replaceFrontmatter('---\nold: 1\n---\n\n# Prose\n', 'new: 2');
  assert.match(result, /^---\n# Generated[^\n]*\nnew: 2\n---\n\n# Prose\n$/);
});
