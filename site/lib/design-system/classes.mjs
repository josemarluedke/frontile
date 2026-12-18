// "Ship only what exists": every class a README (or overlay Markdown) names
// must be a class bundle.css defines. Tailwind generates a utility only when
// it is real, so an invented class such as `type-header-lg` is absent from the
// build and fails this check.

/** Class names used in the selectors of a stylesheet, unescaped. */
export function classesInCss(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const preludes = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      i++;
    } else if (ch === '{') {
      preludes.push(text.slice(start, i));
      start = i + 1;
    } else if (ch === '}' || ch === ';') {
      start = i + 1;
    }
  }
  const out = new Set();
  for (const p of preludes) {
    if (p.trim().startsWith('@')) continue;
    for (const m of p.matchAll(
      /\.((?:\\[0-9a-fA-F]{1,6} ?|\\.|[A-Za-z0-9_-])+)/g,
    )) {
      if (/^[0-9]/.test(m[1])) continue;
      out.add(unescapeIdent(m[1]));
    }
  }
  return out;
}

function unescapeIdent(s) {
  return s.replace(/\\([0-9a-fA-F]{1,6}) ?|\\(.)/g, (_, hex, ch) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : ch,
  );
}

// Utility roots that inline code is read as a class for. Prose often names
// tokens (`color-primary`, `radius-md`) and args (`@size`); those are not
// classes and do not start with one of these.
const UTILITY_ROOTS = [
  'bg',
  'text',
  'border',
  'rounded',
  'shadow',
  'font',
  'size',
  'ring',
  'outline',
  'fill',
  'stroke',
  'divide',
  'decoration',
  'placeholder',
  'accent',
  'caret',
  'opacity',
  'p',
  'px',
  'py',
  'pt',
  'pb',
  'pl',
  'pr',
  'm',
  'mx',
  'my',
  'mt',
  'mb',
  'ml',
  'mr',
  'gap',
  'w',
  'h',
  'min-w',
  'max-w',
  'min-h',
  'max-h',
  'leading',
  'tracking',
  // Not a Frontile utility: listed so that the planned-but-unbuilt `type-*`
  // classes (the pilot README taught them by mistake) are checked, and fail.
  'type',
];
const UTILITY = new RegExp(
  `^(?:[a-z0-9-]+:|\\[[^\\]\\s]+\\]:)*!?-?(?:${UTILITY_ROOTS.join('|')})-[A-Za-z0-9.\\[\\]/%_#()-]+$`,
);

// Classes Frontile's markup carries that no stylesheet defines, so their
// absence from bundle.css is not a missing class. Keep this list short and
// say why each is here; the last two are dead classes in @frontile/theme.
export const NO_CSS_CLASSES = new Map([
  ['ember-view', 'Ember adds it to classic components as a hook'],
  [
    'tap-highlight-transparent',
    'emitted by the listbox and forms recipes; Tailwind v4 has no such utility',
  ],
  [
    'animate-loading',
    'emitted by the progress-bar recipe; the theme defines no --animate-loading',
  ],
]);

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** The classes a Markdown file names. */
export function namedClasses(md) {
  const out = new Set();
  // class attributes anywhere (rendered markup in html fences, inline HTML)
  for (const m of md.matchAll(/\bclass=(?:"([^"]*)"|'([^']*)')/g)) {
    for (const c of decode(m[1] ?? m[2]).split(/\s+/)) if (c) out.add(c);
  }
  // inline code outside fences
  const prose = md.replace(/^```[\s\S]*?^```\s*$/gm, '');
  for (const m of prose.matchAll(/`([^`\n]+)`/g)) {
    const tokens = m[1].trim().split(/\s+/);
    if (tokens.every((t) => UTILITY.test(t))) tokens.forEach((t) => out.add(t));
  }
  return out;
}

/**
 * @param {Record<string, string>} files  Markdown files by path
 * @param {string} css  bundle.css
 */
export function missingClasses(files, css) {
  const defined = classesInCss(css);
  const missing = [];
  for (const file of Object.keys(files).sort()) {
    for (const className of [...namedClasses(files[file])].sort()) {
      if (!defined.has(className) && !NO_CSS_CLASSES.has(className))
        missing.push({ file, className });
    }
  }
  return missing;
}
