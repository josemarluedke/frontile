/**
 * Frontile's design tokens as static data.
 *
 * Reads the same sources the theme renders from -- the semantic colors and
 * per-theme layout in `src/` (through the plugin's own `resolveConfig` and
 * `generateOnColors`), and the `@theme` / `:root` custom properties in the CSS
 * -- and writes every token out as a plain value: `var()` references followed,
 * `calc()` evaluated, colors as authored (hex, or `rgba()` where the source
 * uses it) rather than the plugin's rounded `oklch()`.
 *
 * Scope is Frontile's semantic and design-scale tokens. The raw hue palette
 * (`@frontile/theme/colors`) and Tailwind's own scales (spacing, ...) are left
 * out; breakpoints are the exception, because Frontile's layout depends on
 * the ones Tailwind ships, so they are read from the installed `tailwindcss`.
 *
 * `generate-tokens.mjs` writes the outputs; this module only computes them, so
 * the tests can call it directly.
 */

import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'culori';

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// `src/` is TypeScript with extensionless relative imports. Node strips the
// types itself; this lets it find `./semantic` as `./semantic.ts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && error.code === 'ERR_MODULE_NOT_FOUND') {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  }
});

const { resolveConfig, flattenThemeObject, generateOnColors } = await import(
  join(PACKAGE_DIR, 'src/plugin/resolve.ts')
);

export const THEMES = ['light', 'dark'];

// Each type role and the family it is set in. `strong` has no family token of
// its own: it is the header face, the pairing `type-strong-*` applies.
const ROLE_FAMILIES = {
  marquee: 'font-marquee',
  header: 'font-header',
  strong: 'font-header',
  body: 'font-body',
  code: 'font-code',
  caption: 'font-caption',
  label: 'font-label'
};
const TYPE_ROLES = Object.keys(ROLE_FAMILIES);

/* ------------------------------------------------------------------------ */
/* Reading the CSS                                                          */
/* ------------------------------------------------------------------------ */

/**
 * Every `--name: value;` declaration in `css`, in source order. Comments are
 * dropped first; values are whitespace-collapsed.
 */
export function readCustomProperties(css) {
  const props = new Map();
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, name, value] of stripped.matchAll(
    /(--[\w-]+)\s*:\s*([^;{}]+);/g
  )) {
    props.set(name, value.trim().replace(/\s+/g, ' '));
  }
  return props;
}

function readThemeCss() {
  const read = (path) => readFileSync(join(PACKAGE_DIR, path), 'utf8');
  return new Map([
    ...readCustomProperties(read('src/styles/typography.css')),
    ...readCustomProperties(read('src/styles/theme.css')),
    ...readCustomProperties(read('src/index.css'))
  ]);
}

function readTailwindBreakpoints() {
  const css = readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8');
  return [...readCustomProperties(css)].filter(([name]) =>
    name.startsWith('--breakpoint-')
  );
}

/* ------------------------------------------------------------------------ */
/* Resolving values                                                         */
/* ------------------------------------------------------------------------ */

/** Replace every `var(--x)` in `value` with `--x`'s own resolved value. */
export function substituteVars(value, props, seen = []) {
  return value.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    if (seen.includes(name)) {
      throw new Error(`Circular reference: ${[...seen, name].join(' -> ')}`);
    }
    if (!props.has(name)) {
      throw new Error(`Unknown custom property ${name} in "${value}"`);
    }
    return substituteVars(props.get(name), props, [...seen, name]);
  });
}

/**
 * Evaluate a `calc()` expression (or a bare length or number) of `+ - * /`
 * over numbers with at most one unit. Returns `{ value, unit }`, where `unit`
 * is `''` for a plain number.
 */
export function evaluate(expression) {
  const tokens = expression.match(
    /-?\d*\.?\d+(?:e-?\d+)?[a-z%]*|[-+*/()]|calc/gi
  );
  if (!tokens) throw new Error(`Cannot evaluate "${expression}"`);
  let i = 0;

  const peek = () => tokens[i];
  const expect = (token) => {
    if (tokens[i] !== token) {
      throw new Error(`Expected "${token}" in "${expression}"`);
    }
    i++;
  };

  function primary() {
    const token = tokens[i++];
    if (token === 'calc') {
      expect('(');
      const inner = sum();
      expect(')');
      return inner;
    }
    if (token === '(') {
      const inner = sum();
      expect(')');
      return inner;
    }
    const match = /^(-?\d*\.?\d+(?:e-?\d+)?)([a-z%]*)$/i.exec(token ?? '');
    if (!match) throw new Error(`Unexpected "${token}" in "${expression}"`);
    return { value: Number(match[1]), unit: match[2] };
  }

  function product() {
    let left = primary();
    while (peek() === '*' || peek() === '/') {
      const op = tokens[i++];
      const right = primary();
      if (op === '*') {
        if (left.unit && right.unit) {
          throw new Error(`Cannot multiply two lengths in "${expression}"`);
        }
        left = {
          value: left.value * right.value,
          unit: left.unit || right.unit
        };
      } else {
        if (right.unit) {
          throw new Error(`Cannot divide by a length in "${expression}"`);
        }
        left = { value: left.value / right.value, unit: left.unit };
      }
    }
    return left;
  }

  function sum() {
    let left = product();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[i++];
      const right = product();
      if (left.unit !== right.unit) {
        throw new Error(`Mixed units in "${expression}"`);
      }
      left = {
        value: op === '+' ? left.value + right.value : left.value - right.value,
        unit: left.unit
      };
    }
    return left;
  }

  const result = sum();
  if (i !== tokens.length) {
    throw new Error(`Trailing input in "${expression}"`);
  }
  return result;
}

/** Round to 5 decimals (exact for every authored literal) and drop the noise. */
export function round(value) {
  return Number(value.toFixed(5)) || 0;
}

/** A custom property, resolved to `{ value, unit }`. */
function measure(name, props) {
  return evaluate(substituteVars(props.get(name), props));
}

function cssLength({ value, unit }) {
  return `${round(value)}${unit}`;
}

function dtcgDimension({ value, unit }, name) {
  if (unit !== 'px' && unit !== 'rem') {
    throw new Error(`${name}: DTCG dimensions are px or rem, got "${unit}"`);
  }
  return { value: round(value), unit };
}

/** A font stack as a list of family names, quotes removed. */
function fontFamilies(stack) {
  return stack
    .split(',')
    .map((family) => family.trim().replace(/^["']|["']$/g, ''));
}

/* ------------------------------------------------------------------------ */
/* Colors                                                                   */
/* ------------------------------------------------------------------------ */

function hexByte(channel) {
  return Math.round(channel * 255)
    .toString(16)
    .padStart(2, '0');
}

/** A color as DTCG 2025.10 `srgb`, with its 6-digit hex. */
export function dtcgColor(authored) {
  const color = parse(authored);
  if (!color || color.mode !== 'rgb') {
    throw new Error(`Not an sRGB color: "${authored}"`);
  }
  const { r, g, b, alpha = 1 } = color;
  return {
    colorSpace: 'srgb',
    components: [r, g, b].map(round),
    ...(alpha < 1 ? { alpha: round(alpha) } : {}),
    hex: `#${hexByte(r)}${hexByte(g)}${hexByte(b)}`
  };
}

/** A color as one hex string: 6 digits, or 8 when it is translucent. */
export function hexColor(authored) {
  const { alpha, hex } = dtcgColor(authored);
  return alpha === undefined ? hex : `${hex}${hexByte(alpha)}`;
}

/**
 * A theme's colors by name (`primary-firm`, `on-primary-firm`), as authored,
 * with `var(--color-*)` references followed to their value in the same theme.
 */
function themeColors(colors) {
  const flat = flattenThemeObject(colors);
  const all = { ...flat, ...generateOnColors(flat) };

  const resolve = (value, seen = []) => {
    const ref = /^var\(--color-([\w-]+)\)$/.exec(value);
    if (!ref) return value.toLowerCase();
    if (seen.includes(ref[1]) || !(ref[1] in all)) {
      throw new Error(`Cannot resolve color "${value}"`);
    }
    return resolve(all[ref[1]], [...seen, ref[1]]);
  };

  return Object.fromEntries(
    Object.entries(all)
      .filter(([, value]) => value)
      .map(([name, value]) => [name, resolve(value)])
  );
}

/* ------------------------------------------------------------------------ */
/* Shadows                                                                  */
/* ------------------------------------------------------------------------ */

/** Split on commas that are not inside parentheses. */
function splitTopLevel(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ')') depth--;
    else if (value[i] === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

function dtcgShadow(value, name) {
  return splitTopLevel(value).map((layer) => {
    const color = /(rgba?|hsla?|oklch)\([^)]*\)|#[0-9a-f]+/i.exec(layer);
    if (!color)
      throw new Error(`${name}: shadow layer has no color: "${layer}"`);
    const lengths = layer
      .replace(color[0], '')
      .trim()
      .split(/\s+/)
      .map((length) => dtcgDimension(evaluate(length), name));
    const [offsetX, offsetY, blur, spread] = lengths;
    if (lengths.length !== 4) {
      throw new Error(`${name}: expected 4 lengths in shadow "${layer}"`);
    }
    return { color: dtcgColor(color[0]), offsetX, offsetY, blur, spread };
  });
}

/* ------------------------------------------------------------------------ */
/* Building the token set                                                   */
/* ------------------------------------------------------------------------ */

/**
 * A token: its CSS custom properties (`css`, name -> plain value; more than
 * one for a composite type style) and its DTCG `$type` / `$value`.
 */
function token(name, type, cssValue, dtcgValue, extraCss = {}) {
  return {
    name,
    type,
    css: { [`--${name}`]: cssValue, ...extraCss },
    value: dtcgValue
  };
}

function dimensionToken(name, props) {
  const measured = measure(`--${name}`, props);
  return token(
    name,
    'dimension',
    cssLength(measured),
    dtcgDimension(measured, name)
  );
}

/**
 * Every theme-independent token, in a fixed order: typography, shape and
 * depth, sizing.
 */
function sharedTokens(props, breakpoints) {
  const names = [...props.keys()].map((name) => name.slice(2));
  const matching = (pattern) => names.filter((name) => pattern.test(name));
  const tokens = [];

  // Typography: role families, the typescale, weights, tracking, leading.
  for (const name of new Set(Object.values(ROLE_FAMILIES))) {
    const stack = props.get(`--${name}`);
    tokens.push(token(name, 'fontFamily', stack, fontFamilies(stack)));
  }
  for (const name of matching(/^font-size-\d+$/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const name of matching(/^font-weight-/)) {
    const weight = measure(`--${name}`, props).value;
    tokens.push(token(name, 'fontWeight', String(weight), weight));
  }
  for (const name of matching(/^letter-spacing-/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const name of matching(/^line-height-/)) {
    const height = round(measure(`--${name}`, props).value);
    tokens.push(token(name, 'number', String(height), height));
  }

  // Type styles: each `text-<role>-<size>` with its family paired in, as
  // `type-<role>-<size>` will apply it (see the typography decision).
  const styleNames = matching(
    new RegExp(`^text-(${TYPE_ROLES.join('|')})-[\\w]+$`)
  ).filter((name) => !name.includes('--'));
  for (const name of styleNames) {
    const role = name.split('-')[1];
    const size = measure(`--${name}`, props);
    const weight = measure(`--${name}--font-weight`, props).value;
    const tracking = measure(`--${name}--letter-spacing`, props);
    const leading = round(measure(`--${name}--line-height`, props).value);
    tokens.push(
      token(
        name,
        'typography',
        cssLength(size),
        {
          fontFamily: fontFamilies(props.get(`--${ROLE_FAMILIES[role]}`)),
          fontSize: dtcgDimension(size, name),
          fontWeight: weight,
          letterSpacing: dtcgDimension(tracking, name),
          lineHeight: leading
        },
        {
          [`--${name}--font-weight`]: String(weight),
          [`--${name}--letter-spacing`]: cssLength(tracking),
          [`--${name}--line-height`]: String(leading)
        }
      )
    );
  }

  // Shape and depth.
  tokens.push(dimensionToken('radius', props));
  for (const name of matching(/^radius-/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const name of matching(/^border-width-/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const name of matching(/^shadow-elevation-/)) {
    const value = props.get(`--${name}`);
    tokens.push(token(name, 'shadow', value, dtcgShadow(value, name)));
  }

  // Sizing. `-full` (100%) is a stretch, not a size on the scale, and the
  // vertical drawer heights are viewport `clamp()`s with no single value.
  for (const name of matching(/^size-icon-/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const name of matching(/^(modal|drawer)-(?!full$|vertical-)[\w]+$/)) {
    tokens.push(dimensionToken(name, props));
  }
  for (const [name, value] of breakpoints) {
    const measured = evaluate(value);
    tokens.push(
      token(
        name.slice(2),
        'dimension',
        cssLength(measured),
        dtcgDimension(measured, name)
      )
    );
  }

  return tokens;
}

/** The tokens that differ per theme: every color, and disabled opacity. */
function themedTokens(theme) {
  const tokens = Object.entries(themeColors(theme.colors)).map(
    ([name, value]) => token(`color-${name}`, 'color', value, dtcgColor(value))
  );
  const disabled = theme.layout?.opacity?.disabled;
  if (disabled === undefined) {
    throw new Error('Theme has no disabled opacity');
  }
  tokens.push(token('opacity-disabled', 'number', String(disabled), disabled));
  return tokens;
}

/**
 * Every token: `shared` (the same in both themes) and `themed.light` /
 * `themed.dark`, each a list in output order.
 */
export function buildTokens() {
  const { themes } = resolveConfig({});
  return {
    shared: sharedTokens(readThemeCss(), readTailwindBreakpoints()),
    themed: Object.fromEntries(
      THEMES.map((name) => [name, themedTokens(themes[name])])
    )
  };
}

/* ------------------------------------------------------------------------ */
/* Output                                                                   */
/* ------------------------------------------------------------------------ */

const GENERATED_NOTE =
  'Generated by @frontile/theme (scripts/generate-tokens.mjs). Do not edit.';

function cssBlock(selector, tokens) {
  const lines = tokens.flatMap((t) =>
    Object.entries(t.css).map(([prop, value]) => `  ${prop}: ${value};`)
  );
  return `${selector} {\n${lines.join('\n')}\n}\n`;
}

/** `tokens.css`: shared tokens once, then a `.light` and a `.dark` block. */
export function toCss({ shared, themed }) {
  return [
    `/* ${GENERATED_NOTE}\n\n   Every value is plain: references followed, arithmetic done. */\n`,
    cssBlock('.light,\n.dark', shared),
    cssBlock('.light', themed.light),
    cssBlock('.dark', themed.dark)
  ].join('\n');
}

function dtcgTokens(tokens) {
  return Object.fromEntries(
    tokens.map((t) => [t.name, { $type: t.type, $value: t.value }])
  );
}

/**
 * `tokens.dtcg.json`: a DTCG 2025.10 resolver document. The shared tokens are
 * one set; light and dark are the contexts of a `theme` modifier.
 */
export function toDtcg({ shared, themed }) {
  return {
    $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json',
    name: 'Frontile',
    version: '2025.10',
    description: GENERATED_NOTE,
    sets: {
      frontile: { sources: [dtcgTokens(shared)] }
    },
    modifiers: {
      theme: {
        description: 'Color scheme; matches the .light and .dark classes.',
        contexts: Object.fromEntries(
          THEMES.map((name) => [name, [dtcgTokens(themed[name])]])
        ),
        default: 'light'
      }
    },
    resolutionOrder: [
      { $ref: '#/sets/frontile' },
      { $ref: '#/modifiers/theme' }
    ]
  };
}

/* ------------------------------------------------------------------------ */
/* DESIGN.md frontmatter                                                    */
/* ------------------------------------------------------------------------ */

// The DESIGN.md type roles and the Frontile text style each one stands for.
const DESIGN_MD_TYPOGRAPHY = {
  display: 'text-marquee-2xl',
  headline: 'text-header-2xl',
  title: 'text-header-md',
  body: 'text-body-md',
  label: 'text-label-xs',
  code: 'text-code-md'
};

const DESIGN_MD_COMPONENTS = {
  'button-primary': {
    backgroundColor: '{colors.primary}',
    textColor: '{colors.on-primary}'
  },
  'button-primary-hover': { backgroundColor: '{colors.primary-firm}' },
  'surface-card': {
    backgroundColor: '{colors.surface-card}',
    textColor: '{colors.neutral-firm}'
  }
};

function yamlValue(value) {
  return typeof value === 'number' ? String(value) : JSON.stringify(value);
}

function yaml(object, indent = '') {
  return Object.entries(object)
    .map(([key, value]) =>
      value && typeof value === 'object'
        ? `${indent}${key}:\n${yaml(value, `${indent}  `)}`
        : `${indent}${key}: ${yamlValue(value)}`
    )
    .join('\n');
}

function cssFontStack(families) {
  return families
    .map((family) => (/\s/.test(family) ? `'${family}'` : family))
    .join(', ');
}

/**
 * The frontmatter (between the `---` lines) for the repo-root DESIGN.md:
 * light colors by name, dark ones suffixed `-dark`, the type roles, the
 * radius scale and a few component pairings.
 */
export function toDesignMdFrontmatter({ shared, themed }) {
  const colors = {};
  for (const theme of THEMES) {
    for (const t of themed[theme]) {
      if (t.type !== 'color') continue;
      const name = t.name.replace(/^color-/, '');
      colors[theme === 'light' ? name : `${name}-dark`] = hexColor(
        t.css[`--${t.name}`]
      );
    }
  }

  const byName = new Map(shared.map((t) => [t.name, t]));
  const typography = Object.fromEntries(
    Object.entries(DESIGN_MD_TYPOGRAPHY).map(([role, style]) => {
      const { value } = byName.get(style);
      return [
        role,
        {
          fontFamily: cssFontStack(value.fontFamily),
          fontSize: `${value.fontSize.value}${value.fontSize.unit}`,
          fontWeight: value.fontWeight,
          lineHeight: value.lineHeight,
          letterSpacing: `${value.letterSpacing.value}${value.letterSpacing.unit}`
        }
      ];
    })
  );

  const rounded = Object.fromEntries(
    shared
      .filter((t) => t.name.startsWith('radius-'))
      .map((t) => [t.name.replace(/^radius-/, ''), t.css[`--${t.name}`]])
  );

  return yaml({
    name: 'Frontile',
    description:
      'Accessible, Glint-typed Ember.js components on a semantic token system that inverts per subtree.',
    colors,
    typography,
    rounded,
    components: DESIGN_MD_COMPONENTS
  });
}

/** Swap `markdown`'s frontmatter for `frontmatter`, keeping the prose. */
export function replaceFrontmatter(markdown, frontmatter) {
  const match = /^---\n[\s\S]*?\n---\n/.exec(markdown);
  if (!match) throw new Error('DESIGN.md has no frontmatter');
  return `---\n# ${GENERATED_NOTE}\n${frontmatter}\n---\n${markdown.slice(match[0].length)}`;
}
