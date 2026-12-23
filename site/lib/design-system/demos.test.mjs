import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mapDemo, splitPreviewFences } from './demos.mjs';

const components = new Map([
  [
    'Button',
    {
      args: [
        { name: 'variant', type: '"solid" | "outline"' },
        { name: 'color', type: '"neutral" | "primary"' },
        { name: 'size', type: '"sm" | "md"' },
        { name: 'onPress', type: '(event: PressEvent) => void' },
      ],
    },
  ],
]);

// Server-rendered output keeps Glimmer's rehydration markers: every component
// invocation and every block is a `+b:N` … `-b:N` comment range.
const example = (inner) =>
  `<div class="docfy-demo__example not-prose"><!--%|%--><!--%+b:1%-->${inner}<!--%-b:1%--><!--%|%--></div>`;
const button = (cls, label) =>
  `<!--%+b:2%--><!--%+b:3%-->  <button type="button" data-component="button" class="${cls}">\n<!--%|%-->${label}<!--%|%-->\n</button><!--%-b:3%--><!--%-b:2%-->`;

test('static invocations are tagged with their component and literal args', () => {
  const snippet = `import { Button } from 'frontile';

<template>
  <div class='flex gap-3'>
    <Button>Default</Button>
    <Button @variant='outline' @size={{'sm'}} @onPress={{this.save}}>Outline</Button>
  </div>
</template>`;
  const html = example(
    `<div class="flex gap-3">${button('a', 'Default')}${button('b', 'Outline')}</div>`,
  );
  const r = mapDemo({ snippet, html, components });
  assert.equal(r.error, undefined);
  assert.deepEqual(
    r.instances.map((i) => [i.component, i.args]),
    [
      ['Button', {}],
      ['Button', { size: 'sm', variant: 'outline' }],
    ],
  );
  assert.match(
    r.instances[1].markup,
    /^<button data-frontile="Button" data-frontile-args='\{"size":"sm","variant":"outline"\}' type="button" data-component="button" class="b">/,
  );
  assert.doesNotMatch(r.html, /<!--/);
  assert.match(r.html, /data-frontile="Button" data-frontile-args='\{\}'/);
});

test('#each over a literal list binds each item to its rendered block', () => {
  const snippet = `import { Button } from 'frontile';
import { array } from '@ember/helper';

const colors = ['neutral', 'primary'];

<template>
  {{#each (array 'solid' 'outline') as |variant|}}
    <div>
      {{#each colors as |color|}}
        <Button @variant={{variant}} @color={{color}}>{{color}}</Button>
      {{/each}}
    </div>
  {{/each}}
</template>`;
  // An #each is a block holding a list block holding one block per item.
  const each = (items, n) =>
    `<!--%+b:${n}%--><!--%+b:${n + 1}%-->` +
    items.map((i) => `<!--%+b:${n + 2}%-->${i}<!--%-b:${n + 2}%-->`).join('') +
    `<!--%-b:${n + 1}%--><!--%-b:${n}%-->`;
  const row = (variant) =>
    `<div>${each([button(`${variant}-n`, 'neutral'), button(`${variant}-p`, 'primary')], 5)}</div>`;
  const html = example(each([row('solid'), row('outline')], 2));
  const r = mapDemo({ snippet, html, components });
  assert.equal(r.error, undefined);
  assert.deepEqual(
    r.instances.map((i) => [
      i.args.variant,
      i.args.color,
      /class="([^"]+)"/.exec(i.markup)[1],
    ]),
    [
      ['solid', 'neutral', 'solid-n'],
      ['solid', 'primary', 'solid-p'],
      ['outline', 'neutral', 'outline-n'],
      ['outline', 'primary', 'outline-p'],
    ],
  );
});

test('an invocation with a dynamic arg is left untagged', () => {
  const snippet = `import { Button } from 'frontile';
<template><Button @variant={{this.variant}}>A</Button><Button>B</Button></template>`;
  const html = example(`${button('a', 'A')}${button('b', 'B')}`);
  const r = mapDemo({ snippet, html, components });
  assert.deepEqual(
    r.instances.map((i) => i.args),
    [{}],
  );
  assert.equal((r.html.match(/data-frontile=/g) ?? []).length, 1);
});

test('a demo whose DOM does not line up with its template is cut untagged', () => {
  const snippet = `import { Button } from 'frontile';
<template><Button>A</Button><Button>B</Button></template>`;
  const html = example(button('a', 'A'));
  const r = mapDemo({ snippet, html, components });
  assert.match(r.error, /template and DOM/);
  assert.deepEqual(r.instances, []);
  assert.doesNotMatch(r.html, /data-frontile/);
  assert.match(r.html, /class="a"/);
});

test('aliased imports resolve to the manifest name; other components stay untagged', () => {
  const snippet = `import { Button as Btn } from 'frontile';
import { DownloadIcon } from 'site/components/icons';
<template><Btn @color='primary'>A</Btn><DownloadIcon /></template>`;
  const html = example(
    `${button('a', 'A')}<!--%+b:2%--><svg></svg><!--%-b:2%-->`,
  );
  const r = mapDemo({ snippet, html, components });
  assert.deepEqual(
    r.instances.map((i) => [i.component, i.args]),
    [['Button', { color: 'primary' }]],
  );
  assert.doesNotMatch(r.html, /<svg data-frontile/);
});

test('preview fences are found in order with the heading above them', () => {
  const md = `# Button

Lead.

## Sizes

\`\`\`gts preview
<template>A</template>
\`\`\`

Text.

\`\`\`gts preview collapsible
<template>B</template>
\`\`\`

\`\`\`js
not a demo
\`\`\`
`;
  assert.deepEqual(splitPreviewFences(md), [
    { heading: 'Sizes', snippet: '<template>A</template>' },
    { heading: 'Sizes', snippet: '<template>B</template>' },
  ]);
});

test("a wrapper whose first root is another component's element is not tagged", () => {
  const withPopover = new Map([
    ...components,
    [
      'Popover',
      {
        element: 'HTMLUListElement',
        args: [{ name: 'placement', type: 'string' }],
      },
    ],
  ]);
  const snippet = `import { Popover } from 'frontile';
<template><Popover @placement='top'>Trigger</Popover></template>`;
  // Closed, a popover renders only its trigger: a Button.
  const html = example(button('a', 'Trigger'));
  const r = mapDemo({ snippet, html, components: withPopover });
  assert.deepEqual(r.instances, []);
  assert.doesNotMatch(r.html, /data-frontile/);
});
