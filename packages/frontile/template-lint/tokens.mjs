// Decides whether a utility in one of Frontile's namespaces names a real token.
// Each check returns `null` (fine, or not Frontile's namespace) or the rest of
// a message: "is not a Frontile token class. …".

const UNKNOWN = 'is not a Frontile token class.';

/** Type roles, read from the `font-<role>` / `text-<role>-<size>` tokens. */
function typeRoles(tokenNames) {
  const roles = new Set();
  for (const name of tokenNames) {
    const match = /^text-([a-z]+)-/.exec(name);
    if (match) roles.add(match[1]);
  }
  return roles;
}

/** `null` if fine, otherwise the message tail. */
export function checkUtility(utility, tokenNames) {
  // A trailing modifier (`text-body-md/6`, `bg-primary/50`) is not part of
  // the token name.
  const base = utility.replace(/\/[^/\]]*$/, '');
  return (
    checkColor(utility, tokenNames) ??
    checkType(base, tokenNames) ??
    checkTextRole(base, tokenNames) ??
    checkFont(base, tokenNames) ??
    checkElevation(base, tokenNames) ??
    checkRadius(base, tokenNames)
  );
}

function checkTextRole(utility, tokenNames) {
  const match = /^text-([a-z]+)(-.+)?$/.exec(utility);
  if (!match || !typeRoles(tokenNames).has(match[1])) return null;
  if (tokenNames.has(utility)) return null;
  if (!match[2]) {
    const sizes = [...tokenNames].filter((n) => n.startsWith(`${utility}-`));
    const example = sizes.find((n) => n.endsWith('-md')) ?? sizes[0];
    return `${UNKNOWN} Type roles need a size, such as \`${example}\`.`;
  }
  return UNKNOWN;
}

// Tailwind's own `font-*` utilities: weights, families, and the prefixes of
// other properties that start with `font-`.
const TAILWIND_FONT =
  /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|sans|serif|mono|stretch-.+|features-.+|[[(].*)$/;

function checkFont(utility, tokenNames) {
  if (!utility.startsWith('font-') || TAILWIND_FONT.test(utility)) return null;
  const name = utility.slice('font-'.length);
  // Families are `--font-<role>`; weights are `--font-weight-<name>`.
  if (tokenNames.has(utility) || tokenNames.has(`font-weight-${name}`)) {
    return null;
  }
  return UNKNOWN;
}

function checkElevation(utility, tokenNames) {
  if (!utility.startsWith('shadow-elevation-')) return null;
  return tokenNames.has(utility) ? null : UNKNOWN;
}

const RADIUS =
  /^rounded(?:-(?:tl|tr|br|bl|ss|se|es|ee|t|r|b|l|s|e|x|y))?(?:-(.+))?$/;

function checkRadius(utility, tokenNames) {
  const match = RADIUS.exec(utility);
  if (!match) return null;
  const size = match[1];
  if (!size || size === 'full' || /^[[(]/.test(size)) return null;
  return tokenNames.has(`radius-${size}`) ? null : UNKNOWN;
}

// Tailwind utilities that take a color, longest first so `ring-offset-`
// wins over `ring-`.
const COLOR_PREFIXES = [
  'inset-shadow',
  'inset-ring',
  'drop-shadow',
  'ring-offset',
  'placeholder',
  'decoration',
  'border-x',
  'border-y',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'border-s',
  'border-e',
  'outline',
  'divide',
  'border',
  'accent',
  'stroke',
  'shadow',
  'caret',
  'text',
  'fill',
  'ring',
  'from',
  'via',
  'bg',
  'to'
];

/** Colour categories, read from the `color-<category>…` tokens. */
function colorCategories(tokenNames) {
  const categories = new Set();
  for (const name of tokenNames) {
    const match = /^color-([a-z]+)/.exec(name);
    if (match) categories.add(match[1]);
  }
  return categories;
}

function splitColorUtility(utility) {
  for (const prefix of COLOR_PREFIXES) {
    if (utility.startsWith(`${prefix}-`)) {
      // Drop an opacity modifier: `bg-primary/50`, `bg-primary/[.3]`.
      const value = utility.slice(prefix.length + 1).replace(/\/[^/]*$/, '');
      return { prefix, value };
    }
  }
  return null;
}

const PALETTE =
  /^(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|[1-9]00|950)$/;

// `[#0f766e]`, `[rgb(…)]`, `[color:oklch(…)]`: a color written inline.
const RAW_COLOR =
  /^\[(color:)?(#[0-9a-f]{3,8}|(rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\()/i;

function checkColor(utility, tokenNames) {
  const parts = splitColorUtility(utility);
  if (!parts) return null;
  const { prefix, value } = parts;
  if (PALETTE.test(value)) {
    return `uses Tailwind's numbered palette. Use a Frontile semantic color instead, such as \`${prefix}-primary\` or \`${prefix}-neutral-soft\`.`;
  }
  if (RAW_COLOR.test(value)) {
    return 'is a raw color. Use a Frontile semantic color instead, or add the color to `allow` if the app defines it.';
  }
  const category = value.split('-')[0];
  if (!colorCategories(tokenNames).has(category)) return null;
  if (tokenNames.has(`color-${value}`)) return null;
  const onSurface = /^on-(surface-.+)$/.exec(value);
  if (onSurface && tokenNames.has(`color-${onSurface[1]}`)) {
    return `${UNKNOWN} \`${onSurface[1]}\` has no \`on-\` color.`;
  }
  return UNKNOWN;
}

function checkType(utility, tokenNames) {
  const match =
    /^type-([a-z]+)-(.+)$/.exec(utility) ?? /^type-(.+)$/.exec(utility);
  if (!match) return null;
  if (tokenNames.has(utility)) return null;
  const [, role, size] = match;
  const text = `text-${role}-${size}`;
  if (size && tokenNames.has(text)) {
    const font = tokenNames.has(`font-${role}`) ? `font-${role} ` : '';
    return `${UNKNOWN} Use \`${font}${text}\`.`;
  }
  return UNKNOWN;
}
