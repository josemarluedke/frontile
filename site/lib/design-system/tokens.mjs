// DTCG (packages/theme/tokens/tokens.dtcg.json) → the Design System artifact's
// list-shaped tokens.json, plus the compiled tokens.css the artifact serves.
//
// Every value is read from the DTCG file; nothing is computed or invented. A
// token whose kind this file does not know fails the build, so a new token
// family cannot be dropped silently.

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  '-apple-system',
  'emoji',
  'math',
]);

/** Set-level tokens: name prefix → artifact family. First match wins. */
const SET_FAMILIES = [
  ['font-size-', 'fontSize'],
  ['font-weight-', 'fontWeight'],
  ['letter-spacing-', 'letterSpacing'],
  ['line-height-', 'lineHeight'],
  ['radius', 'radius'],
  ['shadow-', 'shadow'],
  ['size-icon-', 'iconSize'],
  ['border-width-', 'borderWidth'],
  ['breakpoint-', 'breakpoint'],
  ['modal-', 'modal'],
  ['drawer-', 'drawer'],
];

/** Theme-level tokens that are not colours. */
const THEME_FAMILIES = [['opacity-', 'opacity']];

const familyFor = (table, name) =>
  table.find(([prefix]) => name === prefix || name.startsWith(prefix))?.[1];

export function fontStack(list) {
  return list
    .map((f) => (GENERIC_FAMILIES.has(f) || !/\s/.test(f) ? f : `"${f}"`))
    .join(', ');
}

export function dimension(v) {
  if (typeof v === 'number') return String(v);
  return `${v.value}${v.unit}`;
}

export function colorValue(v) {
  if (v.colorSpace !== 'srgb' || !/^#[0-9a-f]{6}$/i.test(v.hex)) {
    throw new Error(`Unsupported colour value ${JSON.stringify(v)}`);
  }
  const hex = v.hex.toLowerCase();
  if (v.alpha === undefined || v.alpha === 1) return hex;
  return (
    hex +
    Math.round(v.alpha * 255)
      .toString(16)
      .padStart(2, '0')
  );
}

export function shadowValue(layers) {
  return layers
    .map((l) =>
      [
        l.inset ? 'inset' : null,
        dimension(l.offsetX),
        dimension(l.offsetY),
        dimension(l.blur),
        dimension(l.spread),
        colorValue(l.color),
      ]
        .filter(Boolean)
        .join(' '),
    )
    .join(', ');
}

function scalar(token) {
  switch (token.$type) {
    case 'dimension':
      return dimension(token.$value);
    case 'number':
    case 'fontWeight':
      return String(token.$value);
    case 'shadow':
      return shadowValue(token.$value);
    default:
      throw new Error(`Unsupported token type ${token.$type}`);
  }
}

function colorUsage(name) {
  const bare = name.replace(/^color-/, '');
  if (bare.startsWith('on-')) {
    const fill = bare.slice(3);
    return `Text and icons on color-${fill}; black or white, generated for contrast. Tailwind: text-${bare}.`;
  }
  return `Tailwind: bg-${bare}, text-${bare}, border-${bare}.`;
}

function setUsage(family, name) {
  switch (family) {
    case 'radius':
      return `Corner radius. Tailwind: rounded${name === 'radius' ? '' : name.slice('radius'.length)}.`;
    case 'shadow':
      return `Elevation. Tailwind: ${name}.`;
    case 'iconSize':
      return `Icon box. Tailwind: ${name}.`;
    case 'borderWidth':
      return `Border width (--${name}).`;
    default:
      return `--${name}.`;
  }
}

const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * @param {object} dtcg  the parsed tokens.dtcg.json
 * @param {{name: string, fonts: object[], meta: object}} opts
 */
export function toArtifactTokens(dtcg, { name, fonts, meta }) {
  const set = Object.assign({}, ...dtcg.sets.frontile.sources);
  const contexts = dtcg.modifiers.theme.contexts;
  const themeIds = Object.keys(contexts);
  if (themeIds[0] !== 'light')
    throw new Error('The light theme must come first');
  const themes = Object.fromEntries(
    themeIds.map((id) => [id, Object.assign({}, ...contexts[id])]),
  );

  const families = {};
  const typeStyles = [];
  const lists = {};
  const push = (family, entry) => (lists[family] ??= []).push(entry);

  for (const [tokenName, token] of Object.entries(set)) {
    if (token.$type === 'fontFamily') {
      families[tokenName.replace(/^font-/, '')] = fontStack(token.$value);
    } else if (token.$type === 'typography') {
      typeStyles.push([tokenName, token.$value]);
    } else {
      const family = familyFor(SET_FAMILIES, tokenName);
      if (!family) throw new Error(`No artifact family for token ${tokenName}`);
      push(family, {
        name: tokenName,
        value: scalar(token),
        usage: setUsage(family, tokenName),
      });
    }
  }

  // Colours, and the few non-colour tokens that change per theme.
  const colors = [];
  const first = themes[themeIds[0]];
  for (const [tokenName, token] of Object.entries(first)) {
    if (token.$type === 'color') {
      const value = {};
      for (const id of themeIds) {
        const t = themes[id][tokenName];
        if (t) value[id] = colorValue(t.$value);
      }
      colors.push({ name: tokenName, value, usage: colorUsage(tokenName) });
      continue;
    }
    const family = familyFor(THEME_FAMILIES, tokenName);
    if (!family)
      throw new Error(`No artifact family for theme token ${tokenName}`);
    const others = themeIds
      .slice(1)
      .filter((id) => themes[id][tokenName])
      .map((id) => `${scalar(themes[id][tokenName])} in the ${id} theme`);
    push(family, {
      name: tokenName,
      value: scalar(token),
      usage:
        [
          `--${tokenName}: ${scalar(token)} in the ${themeIds[0]} theme`,
          ...others,
        ].join(', ') + '.',
    });
  }

  // Type: one group per role, in order of first appearance.
  const stackToFamily = (stack) =>
    Object.keys(families).find((k) => families[k] === fontStack(stack));
  const groups = new Map();
  for (const [styleName, v] of typeStyles) {
    const m = /^text-([a-z]+)-([0-9a-z]+)$/.exec(styleName);
    if (!m) throw new Error(`Unexpected typography token ${styleName}`);
    const role = m[1];
    const family = role in families ? role : stackToFamily(v.fontFamily);
    if (!family) throw new Error(`No font family for ${styleName}`);
    if (!groups.has(role))
      groups.set(role, { name: titleCase(role), family, styles: [] });
    groups.get(role).styles.push({
      name: styleName,
      fontSize: dimension(v.fontSize),
      lineHeight: v.lineHeight,
      fontWeight: v.fontWeight,
      letterSpacing: dimension(v.letterSpacing),
      usage: `Classes: font-${family} ${styleName}.`,
    });
  }

  const out = {
    name,
    version: 1,
    color: {
      themes: themeIds.map((id) => ({ id, name: titleCase(id) })),
      tokens: colors,
    },
    type: { fonts, families, groups: [...groups.values()] },
  };
  for (const family of Object.keys(lists).sort())
    out[family] = { tokens: lists[family] };
  out.meta = meta;
  return out;
}

/**
 * tokens.css as the artifact compiles it (format.md), minus the per-style type
 * classes: Frontile's own `text-*` utilities in bundle.css are the classes to
 * use, and an unlayered duplicate here would beat their layered `font-*`
 * partners.
 */
export function compileTokensCss(tokens, title) {
  const [firstTheme, ...otherThemes] = tokens.color.themes.map((t) => t.id);
  const themed = (id) =>
    tokens.color.tokens
      .filter((t) => id === firstTheme || t.value[id] !== undefined)
      .map((t) => `  --${t.name}: ${t.value[id] ?? t.value[firstTheme]};`);
  const shadows =
    tokens.shadow?.tokens.map((t) => `  --${t.name}: ${t.value};`) ?? [];

  const plain = Object.entries(tokens)
    .filter(
      ([k, v]) => !['color', 'type', 'shadow', 'meta'].includes(k) && v?.tokens,
    )
    .flatMap(([, v]) => v.tokens.map((t) => `  --${t.name}: ${t.value};`));
  const fontVars = Object.entries(tokens.type.families).map(
    ([k, stack]) => `  --font-${k}: ${stack};`,
  );
  const faces = tokens.type.fonts.map(
    (f) =>
      `@font-face { font-family: "${f.family}"; src: url("${f.file}") format("woff2"); font-weight: ${f.weight}; font-style: ${f.style}; font-display: swap; }`,
  );

  return [
    `/* ${title} — generated from tokens.json */`,
    `:root, [data-theme="${firstTheme}"] {`,
    ...themed(firstTheme),
    ...shadows,
    '}',
    ...otherThemes.flatMap((id) => [
      `[data-theme="${id}"] {`,
      ...themed(id),
      '}',
    ]),
    ':root {',
    ...plain,
    ...fontVars,
    '}',
    ...faces,
    '',
  ].join('\n');
}

/** @font-face rules in packages/theme/src/styles/font-faces.css → type.fonts. */
export function parseFontFaces(css) {
  const fonts = [];
  for (const m of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
    const body = m[1];
    const family = /font-family:\s*['"]?([^;'"]+)/.exec(body)?.[1];
    const file = /url\(['"]?[^)'"]*\/([^/)'"]+\.woff2)/.exec(body)?.[1];
    const weight = /font-weight:\s*([^;]+);/.exec(body)?.[1]?.trim();
    const style = /font-style:\s*([^;]+);/.exec(body)?.[1]?.trim() ?? 'normal';
    if (!family || !file || !weight)
      throw new Error(`Unreadable @font-face: ${body}`);
    fonts.push({ family, file: `fonts/${file}`, weight, style });
  }
  return fonts;
}
