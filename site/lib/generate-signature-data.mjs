// ESM, not CJS: unified 11 and the remark/rehype packages @docfy/core 0.13
// pulled us up to ship as ES modules only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
// Docgen is shared with the `frontile` package, whose build writes
// manifest.json from the same parse. This script only adds presentation.
import { parseComponents } from '../../packages/frontile/scripts/docgen.mjs';
import { highlightInline } from './shiki-highlight.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// JSDoc descriptions are markdown — inline code especially, which 130+ of the
// argument descriptions rely on. They used to reach the page as raw text, so
// `` `none` `` rendered with its backticks showing. Convert them here, the same
// way types are converted to highlighted HTML above, and keep the docfy
// markdown plugin's stripHtml step as the inverse.
const markdownProcessor = unified()
  .use(remarkParse)
  .use(remarkRehype)
  .use(rehypeStringify);

function renderMarkdown(value, { inline } = {}) {
  if (typeof value !== 'string' || value.trim() === '') {
    return value;
  }

  const html = markdownProcessor.processSync(value).toString().trim();

  // A one-line description becomes a single <p>. Inside a table cell that just
  // contributes stray block margins, so unwrap it; multi-paragraph component
  // descriptions keep their structure.
  if (inline) {
    const single = /^<p>([\s\S]*)<\/p>$/.exec(html);
    if (single && !single[1].includes('<p>')) {
      return single[1];
    }
  }

  return html;
}

const root = path.resolve(path.join(__dirname, '../../'));
const pattern = 'packages/*/declarations/components/**/*.ts';

// The site documents every package, legacy ones included; the manifest covers
// only `frontile`.
const components = parseComponents([{ root, pattern }]);

// Types reach the page as pre-highlighted HTML: the browser-rendered
// `Signature` component drops these strings in with `htmlSafe`, so nothing
// tokenises at runtime. `highlightInline` runs the same Shiki preset the docs
// pages use (see ./shiki-highlight.mjs), which means an argument's type in an
// API table is coloured by exactly the rules that colour it in a code fence,
// in both schemes, from one theme definition.
function highlightType(value) {
  return highlightInline(value.replace(/"/g, "'"), 'ts');
}

function highlight(property) {
  if (!property) {
    return;
  }
  if (property.type) {
    property.type.type = highlightType(property.type.type);

    if (property.type.raw) {
      property.type.raw = highlightType(property.type.raw);
    }

    if (property.type.items && property.type.items.length > 0) {
      property.type.items.forEach(highlight);
    }
  }

  if (property.defaultValue) {
    property.defaultValue = highlightInline(property.defaultValue, 'ts');
  }
}

components.forEach((component) => {
  component.Args.forEach(highlight);
  component.Blocks.forEach(highlight);
  highlight(component.Element);

  component.description = renderMarkdown(component.description);
  for (const property of [...component.Args, ...component.Blocks]) {
    property.description = renderMarkdown(property.description, {
      inline: true,
    });
  }
});

fs.writeFileSync(
  path.join(__dirname, '../app/components/signature-data.ts'),
  `import type { ComponentDoc } from 'glimmer-docgen-typescript';
const data: ComponentDoc[] = ${JSON.stringify(components)};
export type { ComponentDoc };
export default data;`,
);
