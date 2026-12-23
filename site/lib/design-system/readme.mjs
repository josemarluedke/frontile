// Generated Markdown and types. Every line states a fact read from the build
// (manifest.json, the component .md, the theme recipes, the tokens); nothing
// here describes planned or proposed API.

const cell = (s) =>
  String(s ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
const code = (s) =>
  s === null || s === undefined || s === ''
    ? ''
    : `\`${String(s).replace(/`/g, "'")}\``;

/** The first paragraph after the `# Title` of a component .md. */
export function leadParagraph(md) {
  const body = md.replace(/^---\n[\s\S]*?\n---\n/, '');
  const lines = body.split('\n');
  const h1 = lines.findIndex((l) => /^# /.test(l));
  const para = [];
  for (let i = h1 + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) {
      if (para.length) break;
      continue;
    }
    if (/^(#|```|<|\||- |\* |> )/.test(l)) break;
    para.push(l.trim());
  }
  // Relative links point into the docs site; keep their text only.
  return para.join(' ').replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1');
}

const argSignature = (args) =>
  Object.entries(args)
    .map(([k, v]) =>
      typeof v === 'string' ? `@${k}="${v}"` : `@${k}={{${JSON.stringify(v)}}}`,
    )
    .join(' ');

/** The utility a class applies, without its variants (`hover:`, `[&_svg]:`). */
export function utilityOf(cls) {
  let depth = 0;
  let cut = 0;
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === '[') depth++;
    else if (cls[i] === ']') depth--;
    else if (cls[i] === ':' && depth === 0) cut = i + 1;
  }
  return cls.slice(cut).replace(/^!/, '');
}

/** The token a utility class reads, if it reads exactly one by name. */
export function tokenOf(cls, tokenNames) {
  const u = utilityOf(cls);
  if (tokenNames.has(u)) return u;
  const radius = /^rounded-(.+)$/.exec(u);
  if (radius && tokenNames.has(`radius-${radius[1]}`))
    return `radius-${radius[1]}`;
  return null;
}

/**
 * size → the token classes each recipe slot gets at that size. Only classes
 * that read a token and change with size are listed: everything else in the
 * markup is reproduced by the rendered markup itself.
 */
export function sizeTable(recipe, variants, tokenNames) {
  const sizes = variants?.size?.values;
  if (!recipe || !sizes?.length) return null;
  const perSize = sizes.map((size) => {
    const r = recipe({ size });
    const slots =
      typeof r === 'string'
        ? { base: r }
        : Object.fromEntries(Object.entries(r).map(([k, fn]) => [k, fn()]));
    return Object.fromEntries(
      Object.entries(slots).map(([slot, classes]) => [
        slot,
        String(classes)
          .split(/\s+/)
          .filter((c) => c && tokenOf(c, tokenNames)),
      ]),
    );
  });
  const slots = Object.keys(perSize[0]).filter((slot) => {
    const sets = perSize.map((row) => (row[slot] ?? []).join(' '));
    return sets.some((s) => s) && new Set(sets).size > 1;
  });
  if (!slots.length) return null;
  const varying = Object.fromEntries(
    slots.map((slot) => {
      const all = perSize.map((row) => new Set(row[slot] ?? []));
      const common = [...all[0]].filter((c) => all.every((s) => s.has(c)));
      return [slot, new Set(common)];
    }),
  );
  return {
    slots,
    rows: sizes.map((size, i) => ({
      size,
      isDefault: size === variants.size.default,
      cells: slots.map((slot) =>
        (perSize[i][slot] ?? []).filter((c) => !varying[slot].has(c)),
      ),
    })),
  };
}

function apiSection(c, level) {
  const h = '#'.repeat(level);
  const out = [];
  const live = c.args.filter((a) => !a.deprecated);
  const deprecated = c.args.filter((a) => a.deprecated);
  if (live.length) {
    out.push(
      `${h} Arguments`,
      '',
      '| Argument | Type | Default | Description |',
      '| --- | --- | --- | --- |',
    );
    for (const a of live) {
      const aliases = a.deprecatedAliases
        .map(
          (d) =>
            `Replaces deprecated \`@${d.arg}\`${
              Object.keys(d.values ?? {}).length
                ? ` (${Object.entries(d.values)
                    .map(([o, n]) => `\`${o}\` → \`${n}\``)
                    .join(', ')})`
                : ''
            }.`,
        )
        .join(' ');
      out.push(
        `| \`@${a.name}\`${a.required ? ' (required)' : ''} | ${code(cell(a.type))} | ${a.default === null || a.default === undefined ? '' : code(JSON.stringify(a.default))} | ${cell([a.description && !/[.!?:]$/.test(a.description.trim()) ? `${a.description.trim()}.` : a.description, aliases].filter(Boolean).join(' '))} |`,
      );
    }
    out.push('');
  }
  if (deprecated.length) {
    out.push(
      `${h} Deprecated arguments`,
      '',
      'Do not design with these; each row names its replacement.',
      '',
      '| Argument | Use instead |',
      '| --- | --- |',
    );
    for (const a of deprecated)
      out.push(`| \`@${a.name}\` | ${cell(a.deprecated)} |`);
    out.push('');
  }
  const axes = Object.entries(c.variants ?? {});
  if (axes.length) {
    out.push(
      `${h} Variant axes`,
      '',
      `From the \`${c.recipe}\` style in \`@frontile/theme\`.`,
      '',
      '| Axis | Values | Default |',
      '| --- | --- | --- |',
    );
    for (const [axis, v] of axes)
      out.push(
        `| ${axis} | ${v.values.map(code).join(' ')} | ${v.default === null ? '' : code(v.default)} |`,
      );
    out.push('');
  }
  if (c.slots?.length) {
    out.push(`${h} Slots`, '', c.slots.map(code).join(' '), '');
  }
  if (c.blocks?.length) {
    out.push(`${h} Blocks`, '', '| Block | Yields |', '| --- | --- |');
    for (const b of c.blocks)
      out.push(`| \`${b.name}\` | ${code(cell(b.yields))} |`);
    out.push('');
  }
  if (c.element)
    out.push(`\`...attributes\` land on its \`${c.element}\`.`, '');
  if (c.deprecatedImports?.length)
    out.push(
      `Deprecated import paths: ${c.deprecatedImports.map(code).join(', ')}.`,
      '',
    );
  return out;
}

function sizeSection(table, level) {
  if (!table) return [];
  const h = '#'.repeat(level);
  return [
    `${h} Sizes`,
    '',
    'The token classes that change with `@size`. Each is a token in `tokens.json`.',
    '',
    `| \`@size\` | ${table.slots.map((s) => (table.slots.length === 1 && s === 'base' ? 'Token classes' : `\`${s}\``)).join(' | ')} |`,
    `| --- | ${table.slots.map(() => '---').join(' | ')} |`,
    ...table.rows.map(
      (r) =>
        `| \`${r.size}\`${r.isDefault ? ' (default)' : ''} | ${r.cells.map((cs) => cs.map(code).join(' ')).join(' | ')} |`,
    ),
    '',
  ];
}

/** A component README is capped at 64 KB; markup gets what the rest leaves. */
const README_BUDGET = 60 * 1024;

/**
 * One rendered example per combination of variant-axis args, in page order;
 * plain variant/size combinations first.
 */
export function pickMarkup(instances, variants) {
  const axes = new Set(Object.keys(variants ?? {}));
  const byKey = new Map();
  for (const inst of instances) {
    const key = Object.fromEntries(
      Object.entries(inst.args).filter(([k]) => axes.has(k)),
    );
    const id = JSON.stringify(key);
    const pure = Object.keys(inst.args).every((k) => axes.has(k));
    const seen = byKey.get(id);
    if (!seen || (!seen.pure && pure))
      byKey.set(id, { key, inst, pure, order: seen?.order ?? byKey.size });
  }
  const basic = (e) =>
    Object.keys(e.key).every((k) => k === 'variant' || k === 'size');
  return [...byKey.values()].sort(
    (a, b) => Number(basic(b)) - Number(basic(a)) || a.order - b.order,
  );
}

function markupSection(name, instances, variants, level, budget) {
  const h = '#'.repeat(level);
  const out = [`${h} Rendered markup`, ''];
  const picked = pickMarkup(instances, variants);
  if (!picked.length) {
    out.push(
      `No demo on the docs page renders \`${name}\` with literal arguments, so no markup is listed. Use the component.`,
      '',
    );
    return out;
  }
  out.push(
    `The exact HTML Frontile renders, cut from the docs demos. \`data-frontile\` names the component and \`data-frontile-args\` the arguments it was rendered with; the demo's label text is kept. Reuse this markup or the component itself. Never restate or guess pixel dimensions: the classes carry them.`,
    '',
  );
  let used = 0;
  let shown = 0;
  for (const p of picked) {
    const block = [
      `${h}# ${Object.keys(p.key).length ? code(argSignature(p.key)) : 'Defaults'}`,
      '',
      '```html',
      p.inst.markup,
      '```',
      '',
    ];
    const size = block.join('\n').length;
    if (budget && used + size > budget.left) break;
    out.push(...block);
    used += size;
    shown++;
  }
  if (budget) budget.left -= used;
  if (shown < picked.length) {
    out.push(
      shown
        ? `${picked.length - shown} further combination(s) are rendered in this component's preview.`
        : `Its markup is too large to list here (over the README size cap); it is rendered in this component's preview.`,
      '',
    );
  }
  return out;
}

/**
 * @param {{title: string, lead: string, parts: object[], instances: object[], recipes: object, tokenNames: Set<string>, page?: string}} opts
 *   parts[0] is the component the folder is named after.
 */
export function componentReadme(opts) {
  const withoutMarkup = renderReadme(opts, { left: 0 });
  return renderReadme(opts, {
    left: README_BUDGET - Buffer.byteLength(withoutMarkup),
  });
}

function renderReadme(
  { title, lead, parts, instances, recipes, tokenNames, page },
  budget,
) {
  const [main] = parts;
  const out = [`# ${title}`, ''];
  out.push(
    lead || main.description || `${main.name} is a Frontile component.`,
    '',
  );
  out.push('```js', main.import, '```', '');
  for (const [i, c] of parts.entries()) {
    const level = i === 0 ? 2 : 3;
    if (i === 1)
      out.push(
        '## Parts',
        '',
        `Components that ${main.name} is built from or used with.`,
        '',
      );
    if (i > 0)
      out.push(
        `### ${c.name}`,
        '',
        c.description ? `${c.description}` : '',
        '```js',
        c.import,
        '```',
        '',
      );
    out.push(...apiSection(c, level + (i > 0 ? 1 : 0)));
    out.push(
      ...sizeSection(
        sizeTable(recipes[c.recipe], c.variants, tokenNames),
        level + (i > 0 ? 1 : 0),
      ),
    );
    const own = instances.filter((x) => x.component === c.name);
    if (i === 0 || own.length)
      out.push(
        ...markupSection(
          c.name,
          own,
          c.variants,
          level + (i > 0 ? 1 : 0),
          budget,
        ),
      );
  }
  out.push(
    `Source: \`packages/frontile/${main.source}\`${page ? ` and \`${page}\`` : ''}.`,
    '',
  );
  return out.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

const tsDoc = (lines) => {
  const body = lines.filter(Boolean).flatMap((l) => l.split('\n'));
  if (!body.length) return [];
  return [
    '  /**',
    ...body.map((l) => `   * ${l.replace(/\*\//g, '*\\/')}`.trimEnd()),
    '   */',
  ];
};

/** components/index.d.ts: one `<Name>Props` interface per component. */
export function indexDts(components, version) {
  const out = [
    `// Generated from frontile@${version} manifest.json. Types as documentation;`,
    '// import components from the package itself, as each README shows.',
    '',
  ];
  for (const c of components) {
    if (c.description)
      out.push(`/** ${c.description.replace(/\*\//g, '*\\/')} */`);
    out.push(`export interface ${c.name}Props {`);
    for (const a of c.args) {
      out.push(
        ...tsDoc([
          a.description,
          a.default !== null && a.default !== undefined
            ? `@default ${JSON.stringify(a.default)}`
            : '',
          a.deprecated ? `@deprecated ${a.deprecated}` : '',
        ]),
      );
      out.push(`  ${a.name}${a.required ? '' : '?'}: ${a.type};`);
    }
    out.push('}', '');
  }
  return out.join('\n');
}

/**
 * How a Design canvas uses the live components in components/bundle.js:
 * installing the files, mounting with x-import, props, overlays, toasts, and
 * what props can't express.
 */
export function consumingSection({ version, live, fonts }) {
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  return [
    '## Consuming',
    '',
    `This system ships Frontile itself, not only pictures of it. \`components/bundle.js\` holds Ember ${live.emberVersion} and every Frontile v${version} component as one classic script that assigns \`window.${live.namespace}\`. On a Design canvas, mount the real components, with Frontile's own keyboard handling, focus, positioning and transitions, instead of drawing look-alikes. The component previews here run from the same bundle.`,
    '',
    `- **Mount them with \`x-import\`.** Each component is \`${live.namespace}.<Name>\`: \`<x-import component-from-global-scope="${live.namespace}.Button" color="primary">Save</x-import>\`. Underneath they are Ember components; the bundle wraps each one so the canvas can mount it with the React it already loads.`,
    '- **Use live components for every control:** buttons, inputs, selects, switches, checkboxes, radios, tabs, modals, drawers, dropdowns, tooltips, popovers, tables, steppers, date pickers and toasts.',
    '- **Keep static markup only for what Frontile lacks:** logos, icons and anything app-specific. Each component README\'s "Rendered markup" is the reference for what a component renders, `data-frontile` tags included. The screen\'s layout and copy stay plain artboard markup.',
    '',
    '### Install it on the canvas',
    '',
    `Install this system the way your canvas instructions say. Copy these files into the canvas's \`project/ds/frontile/\` folder, each at the path it has here. Copy them from this system; never retype the bundle (it is ${mb(live.bundleBytes)} of minified code):`,
    '',
    '- `project/tokens.css`, `project/tokens.json`',
    '- `project/components/bundle.css`, `project/components/bundle.js`',
    "- `project/components/index.d.ts`: the components' types. No artboard loads it, but the canvas's Properties panel reads it to offer a prop's allowed values (Button's `variant`) as a dropdown. Without it those props are free-text fields.",
    `- ${fonts.map((f) => `\`project/${f}\``).join(', ')}: the fonts \`tokens.css\` declares (only the ones the design uses).`,
    '',
    'Each artboard that uses it loads them right after its `support.js` line, in this order:',
    '',
    '```html',
    '<link rel="stylesheet" href="ds/frontile/tokens.css">',
    '<link rel="stylesheet" href="ds/frontile/components/bundle.css">',
    '<script src="ds/frontile/components/bundle.js"></script>',
    '```',
    '',
    'Frontile needs no provider component around the artboard.',
    '',
    '### Props, children and events',
    '',
    '- **Props are the component\'s arguments,** from its README\'s Arguments table. Write the name without the `@`, in kebab-case: `@isRequired` is `is-required`, `@onSelectionChange` is `on-selection-change`. A plain string can be written as is (`color="primary"`); booleans, numbers, arrays, objects and functions go through a `{{ }}` hole from `renderVals()` (`is-open="{{ inviteOpen }}"`, `items="{{ roles }}"`).',
    '- **An argument the component doesn\'t have is ignored,** with a console warning naming it. Check the README. For example, Button has no `@isDisabled`; disable it with the HTML attribute: `disabled="{{ noSelection }}"`.',
    "- **Plain HTML attributes pass through** to the component's element: `aria-label`, `data-*`, `title`, and lowercase attributes such as `disabled` where the component has no argument of that name.",
    "- **Children:** text becomes the component's content (a button's label). Markup and other `x-import`s inside a component render where its content goes.",
    '- **Events:** callbacks are arguments too (`on-press`, `on-input`, `on-change`, `on-close`, `on-selection-change`). Return a handler from `renderVals()` that calls `this.setState(…)`, and pass the current value back in (`value="{{ email }}"` with `on-input="{{ onEmail }}"`).',
    '',
    '### Modals, drawers and toasts',
    '',
    `- **Modal and Drawer** take \`is-open\` and \`on-close\`, and their parts as separate \`x-import\`s inside: \`${live.namespace}.Modal.Header\`, \`${live.namespace}.Modal.Body\`, \`${live.namespace}.Modal.Footer\` (the same on \`${live.namespace}.Drawer\`). Anything placed directly inside the Modal, outside a part, is not shown. The overlay centres itself over the page with its backdrop, and Escape closes it.`,
    `- **Toasts:** put one \`<x-import component-from-global-scope="${live.namespace}.NotificationsContainer" placement="bottom-right"></x-import>\` on the artboard. Then, in a handler, call \`window.${live.namespace}.notify('Invitation sent', { status: 'success' })\`. \`status\` is \`neutral\`, \`primary\`, \`success\`, \`warning\` or \`danger\`.`,
    '',
    "### What props can't express",
    '',
    "Some components take custom content per row or item (a Table cell template, a Select or Listbox item template, a Dropdown item with its own markup). Props can't carry those. Use the component's data-driven form instead: Table takes `columns` (`[{ key, name }]`) and `items`, and row actions become a selection (`selection-mode=\"single\"`) plus a button outside the table. Where that can't express the design, build that one piece as markup from this system's tokens, following the component README's rendered markup, and say so on the specs.",
    '',
    `Links (\`LinkTo\`, \`NavLink\`, \`Breadcrumbs\`) go nowhere; a \`route\` must be one of ${live.routes.map((r) => `\`${r}\``).join(', ')}. Prefer \`href\` where the component takes one.`,
    '',
    '### When something goes wrong',
    '',
    `- **The component shows an error card, or nothing:** \`ds/frontile/components/bundle.js\` didn't load (check the \`<script>\` path and that the file was copied), or the name after \`${live.namespace}.\` is misspelt. \`${live.namespace}.components\` lists every name.`,
    "- **A prop has no effect:** the console names any argument the component doesn't have. Check the README's Arguments table, and pass booleans and lists through `{{ }}` holes, not as strings.",
    '- **Properties shows a prop such as `variant` as a text field, not a dropdown:** `ds/frontile/components/index.d.ts` is missing. Copy it from this system, then reload the canvas.',
    "- **A utility class has no effect:** `components/bundle.css` holds every class Frontile's components render, plus common layout utilities (display, flex and grid, alignment, spacing, sizing, overflow). Anything else (an arbitrary value in square brackets) isn't generated: use an inline `style`.",
    "- **Components work but look unstyled:** `tokens.css` or `components/bundle.css` didn't load. Check the two `<link>` tags and that you copied both files.",
    "- **Live components don't fit something the design needs:** say so on the specs, and only then build that piece as markup from the tokens.",
    '',
  ];
}

/** The top-level README, from tokens.json and the component list. */
export function topReadme({
  title,
  version,
  commit,
  tokens,
  components,
  overlayReadme,
  live,
}) {
  const colorNames = tokens.color.tokens.map((t) =>
    t.name.replace(/^color-/, ''),
  );
  const has = new Set(colorNames);
  const plain = colorNames.filter((n) => !n.startsWith('on-'));
  // A category is a one-word token with `<word>-<level>` siblings; its levels
  // are listed in token order.
  const nonSurface = plain.filter((n) => !n.startsWith('surface-'));
  const categories = nonSurface.filter(
    (n) => !n.includes('-') && nonSurface.some((o) => o.startsWith(`${n}-`)),
  );
  const levelsOf = new Map(categories.map((c) => [c, []]));
  const singles = [];
  for (const n of nonSurface) {
    const cat = categories.find((c) => n === c || n.startsWith(`${c}-`));
    if (cat)
      levelsOf.get(cat).push(n === cat ? 'DEFAULT' : n.slice(cat.length + 1));
    else singles.push(n);
  }
  const surfaces = plain.filter((n) => n.startsWith('surface-'));
  const paired = plain.filter((n) => has.has(`on-${n}`));
  // `background` is the page fill; `focus` and `divider` are rings and rules, not fills.
  const unpairedSurfaces = [
    ...surfaces,
    ...singles.filter((n) => n === 'background'),
  ].filter((n) => !has.has(`on-${n}`));

  const out = [
    `# ${title}`,
    '',
    `Frontile v${version} · commit \`${commit}\``,
    '',
  ];
  if (overlayReadme) out.push(overlayReadme.trim(), '');
  out.push(
    live
      ? 'Generated from the `frontile` and `@frontile/theme` packages. Components are Ember (Glimmer) components imported from `frontile`; previews run the docs demos live from `components/bundle.js`, styled by `components/bundle.css`.'
      : 'Generated from the `frontile` and `@frontile/theme` packages. Components are Ember (Glimmer) components imported from `frontile`; previews are static renditions of the docs demos, styled by `components/bundle.css`.',
    '',
    ...(live
      ? consumingSection({
          version,
          live,
          fonts: tokens.type.fonts.map((f) => f.file),
        })
      : []),
    '## Colour',
    '',
    'Colour tokens are semantic: a category and a level. Use them as Tailwind utilities (`bg-<name>`, `text-<name>`, `border-<name>`) or as CSS variables (`--color-<name>`). Every token has a light and a dark value.',
    '',
    '| Category | Levels, low to high emphasis |',
    '| --- | --- |',
    ...[...levelsOf].map(
      ([cat, lv]) =>
        `| ${cat} | ${lv.map((l) => code(l === 'DEFAULT' ? cat : `${cat}-${l}`)).join(' ')} |`,
    ),
    '',
    `Other colour tokens: ${singles.map((s) => code(`color-${s}`)).join(', ')}.`,
    '',
    `Surfaces: ${surfaces.map((s) => code(`color-${s}`)).join(', ')}.`,
    '',
    '### Text on a fill',
    '',
    `Text and icons on a fill use that fill's \`on-\` token, generated black or white for contrast: ${paired.length ? `\`bg-${paired[0]}\` takes \`text-on-${paired[0]}\`` : 'none are defined'}.`,
    '',
    '| Fill | Text on it |',
    '| --- | --- |',
    ...paired.map((n) => `| \`bg-${n}\` | \`text-on-${n}\` |`),
    '',
    '### Surfaces with no `on-*` token',
    '',
    "These fills have no `on-` partner. Do not borrow another fill's `on-` token for them.",
    '',
    ...unpairedSurfaces.map((n) => `- \`color-${n}\``),
    '',
    '## Typography',
    '',
    'Each role is two classes: `font-<role>` for the family and `text-<role>-<size>` for size, weight, tracking and line height.',
    '',
    '| Role | Family class | Size classes |',
    '| --- | --- | --- |',
    ...tokens.type.groups.map(
      (g) =>
        `| ${g.name} | \`font-${g.family}\` | ${g.styles.map((s) => code(s.name)).join(' ')} |`,
    ),
    '',
    `Families: ${Object.entries(tokens.type.families)
      .map(([k, v]) => `\`font-${k}\` (${v.split(',')[0].replace(/"/g, '')})`)
      .join(', ')}.`,
    '',
  );
  if (tokens.radius) {
    out.push(
      '## Radius',
      '',
      '| Token | Value | Class |',
      '| --- | --- | --- |',
    );
    for (const t of tokens.radius.tokens) {
      out.push(
        `| \`${t.name}\` | ${t.value} | ${t.name === 'radius' ? '' : code(`rounded${t.name.slice('radius'.length)}`)} |`,
      );
    }
    out.push('');
  }
  if (tokens.shadow) {
    out.push(
      '## Elevation',
      '',
      ...tokens.shadow.tokens.map((t) => `- \`${t.name}\``),
      '',
    );
  }
  if (tokens.iconSize) {
    out.push(
      '## Icon sizes',
      '',
      '| Class | Size |',
      '| --- | --- |',
      ...tokens.iconSize.tokens.map((t) => `| \`${t.name}\` | ${t.value} |`),
      '',
    );
  }
  out.push(
    '## Themes',
    '',
    "Frontile switches theme with a `.light` or `.dark` class on an ancestor, and `.theme-inverse` flips a subtree to the opposite scheme. The previews here mirror the page's light/dark toggle onto those classes; nested inversion is not shown.",
    '',
    '## Components',
    '',
    'Each component has a README with its arguments, variant axes, blocks and rendered markup, and a preview.',
    '',
    ...components.map(
      (c) =>
        `- **${c.folder}**: ${c.summary || 'see its README'} (\`components/${c.folder}/README.md\`)`,
    ),
    '',
  );
  return out.join('\n');
}
