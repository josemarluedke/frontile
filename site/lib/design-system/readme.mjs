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

/** The top-level README, from tokens.json and the component list. */
export function topReadme({
  title,
  version,
  commit,
  tokens,
  components,
  overlayReadme,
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
    'Generated from the `frontile` and `@frontile/theme` packages. Components are Ember (Glimmer) components imported from `frontile`; previews are static renditions of the docs demos, styled by `components/bundle.css`.',
    '',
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
