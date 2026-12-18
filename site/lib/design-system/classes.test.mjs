import { test } from 'node:test';
import assert from 'node:assert/strict';

import { classesInCss, namedClasses, missingClasses } from './classes.mjs';

const css = `
@layer utilities {
  .bg-primary { background-color: var(--color-primary); }
  .text-strong-md { font-size: 1.067rem; }
  .hover\\:bg-primary-mild:hover { background-color: x; }
  .\\[\\&_svg\\]\\:size-\\[1em\\] svg { width: 1em; }
  @media (width >= 40rem) { .sm\\:px-4 { padding-inline: calc(var(--spacing) * 4); } }
  .px-0\\.5 { padding-inline: 0.5rem; }
}
.dark, .light .theme-inverse { --x: 1; }
`;

test('class names come out of selectors, unescaped, and never out of values', () => {
  const set = classesInCss(css);
  for (const c of [
    'bg-primary',
    'text-strong-md',
    'hover:bg-primary-mild',
    '[&_svg]:size-[1em]',
    'sm:px-4',
    'px-0.5',
    'dark',
    'light',
    'theme-inverse',
  ]) {
    assert.ok(set.has(c), c);
  }
  assert.ok(!set.has('067rem'));
  assert.ok(!set.has('5rem'));
});

test('a README names classes in class attributes and in utility-shaped inline code', () => {
  const md = `# Button

Use \`font-header text-strong-md\` for the label, \`@variant="solid"\` for the arg,
and \`bg-<category>\` as a pattern. The token is \`color-primary\`.

\`\`\`html
<button data-frontile="Button" class="inline-flex [&_svg]:size-[1em] bg-primary">Go</button>
\`\`\`

\`\`\`js
const notHtml = 'bg-not-scanned';
\`\`\`
`;
  assert.deepEqual([...namedClasses(md)].sort(), [
    '[&_svg]:size-[1em]',
    'bg-primary',
    'font-header',
    'inline-flex',
    'text-strong-md',
  ]);
});

test('missing classes are reported per file', () => {
  const files = {
    'README.md': 'Use `bg-primary` and `type-header-lg`.',
    'components/Button/README.md':
      '```html\n<b class="text-strong-md sm:px-4 made-up">x</b>\n```',
  };
  assert.deepEqual(missingClasses(files, css), [
    { file: 'README.md', className: 'type-header-lg' },
    { file: 'components/Button/README.md', className: 'made-up' },
  ]);
});
