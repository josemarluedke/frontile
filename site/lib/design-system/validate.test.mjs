import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BUNDLE_BUDGET, validateFolder } from './validate.mjs';

const index = {
  v: 3,
  layout: 'files',
  createdOnFiles: { v: 1, at: '2026-12-18T00:00:00Z' },
  title: 'Frontile',
  namespace: 'Frontile',
  libraries: [],
  sections: {},
  groups: [],
  assetGroups: {},
  blobs: {},
  docs: { readme: 'project/README.md', sections: [] },
  editing: 'code',
};
const tokens = {
  name: 'Frontile',
  version: 1,
  color: {
    themes: [
      { id: 'light', name: 'Light' },
      { id: 'dark', name: 'Dark' },
    ],
    tokens: [
      {
        name: 'color-primary',
        value: { light: '#0d9488', dark: '#5eead4' },
        usage: 'x',
      },
    ],
  },
  type: {
    fonts: [
      {
        family: 'Open Sans',
        file: 'fonts/open-sans.woff2',
        weight: '300 800',
        style: 'normal',
      },
    ],
    families: { body: 'x' },
    groups: [],
  },
  radius: { tokens: [{ name: 'radius-md', value: '0.375rem', usage: 'x' }] },
};
const preview =
  '<!-- @dsCard group="Buttons" height=480 -->\n<!doctype html><html><body><div id="root"></div><script></script></body></html>\n';

function folder(over = {}) {
  return {
    'design-system.json': JSON.stringify(index),
    'tokens.json': JSON.stringify(tokens),
    'README.md': '# Frontile\n',
    'components/Cover/preview.html':
      '<!-- @dsCard height=300 -->\n<!doctype html>',
    'components/Button/README.md': '# Button\n',
    'components/Button/preview.html': preview,
    'components/bundle.css': '.a{}',
    'components/index.d.ts': 'export interface ButtonProps {}',
    'fonts/open-sans.woff2': Buffer.from('wOF2'),
    ...over,
  };
}

test('a well-formed folder passes', () => {
  assert.deepEqual(validateFolder(folder()), []);
});

test('format rules a folder can break are reported', () => {
  const bad = folder({
    'tokens.json': JSON.stringify({
      ...tokens,
      color: {
        ...tokens.color,
        tokens: [
          ...tokens.color.tokens,
          { name: 'color-bad', value: { light: 'var(--x)' }, usage: 'x' },
          { name: 'color-primary', value: '#000000', usage: 'dupe' },
        ],
      },
    }),
    'components/Button/preview.html': '<!doctype html><iframe></iframe>',
    'components/bundle.js': 'window.X = {}',
    'components/my-thing/README.md': '# x',
    '../escape.md': 'x',
    'design-system.json': JSON.stringify({
      ...index,
      editing: undefined,
      createdOnFiles: undefined,
    }),
  });
  delete bad['fonts/open-sans.woff2'];
  const problems = validateFolder(bad).join('\n');
  assert.match(problems, /color-bad.*colour value/);
  assert.match(problems, /color-primary.*more than once/);
  assert.match(problems, /Button\/preview\.html.*line 1/);
  assert.match(problems, /Button\/preview\.html.*<iframe>/);
  assert.match(problems, /bundle\.js/);
  assert.match(problems, /my-thing.*identifier/);
  assert.match(problems, /\.\.\/escape\.md.*path/);
  assert.match(problems, /createdOnFiles/);
  assert.match(problems, /editing/);
  assert.match(problems, /fonts\/open-sans\.woff2.*missing/);
});

test('a data-frontile tag must name a known component with JSON args', () => {
  const problems = validateFolder(
    folder({
      'components/Button/README.md':
        '```html\n<button data-frontile="Buton" data-frontile-args=\'{"a":1}\'></button>\n<b data-frontile="Button" data-frontile-args=\'{oops}\'></b>\n```',
    }),
    { components: new Set(['Button']) },
  ).join('\n');
  assert.match(problems, /unknown component "Buton"/);
  assert.match(problems, /data-frontile-args.*JSON/);
});

test('components/bundle.js: header, namespace, script-safe, ASCII, budget', () => {
  const header = `/* @ds-bundle: {"format":4,"namespace":"${index.namespace}"} */\n`;
  assert.deepEqual(
    validateFolder(folder({ 'components/bundle.js': `${header}var a=1;` })),
    [],
  );
  const problems = (js) =>
    validateFolder(folder({ 'components/bundle.js': js })).join('\n');
  assert.match(problems('var a=1;'), /line 1 must be the/);
  assert.match(
    problems('/* @ds-bundle: {"format":4,"namespace":"Other"} */\nvar a;'),
    /namespace "Other"/,
  );
  assert.match(problems(`${header}"</script>"`), /<\/script/);
  assert.match(problems(`${header}"<!--"`), /<!--/);
  assert.match(problems(`${header}"\u00e9"`), /ASCII/);
  assert.match(
    problems(`${header}${' '.repeat(BUNDLE_BUDGET)}`),
    /over Frontile's \d+-byte budget/,
  );
});
