#!/usr/bin/env node
// The "Exports" section of a GitHub release: what changed in Frontile's
// committed exports since the previous `v*` tag.
//
//   node site/lib/release/exports-diff.mjs [--from <ref>] [--to <ref>] [--repo owner/name]
//
// It diffs the committed design tokens (`packages/theme/tokens/tokens.dtcg.json`)
// and component manifest (`packages/frontile/manifest.json`: args, variants,
// defaults, deprecations) between the two refs, lists the files that changed
// under `skills/frontile/`, and prints Markdown. With no `--to` it compares
// HEAD; with no `--from`, the `v*` tag before `--to` (skipping a tag on `--to`
// itself, so it works on the release commit). The Release Drafter workflow
// passes the output as the draft's footer.
//
// Node built-ins and git only, so CI can run it straight after checkout.

import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOKENS_PATH = 'packages/theme/tokens/tokens.dtcg.json';
export const MANIFEST_PATH = 'packages/frontile/manifest.json';
export const SKILL_PATH = 'skills/frontile';

// ---------------------------------------------------------------- tokens

function displayValue(type, value) {
  if (value === null || value === undefined) return String(value);
  if (type === 'color' && typeof value === 'object' && value.hex) {
    return value.alpha === undefined || value.alpha === 1
      ? value.hex
      : `${value.hex} / ${value.alpha}`;
  }
  if (typeof value === 'object' && 'value' in value && 'unit' in value) {
    return `${value.value}${value.unit}`;
  }
  if (Array.isArray(value)) {
    return value
      .map((v) => (typeof v === 'string' ? v : JSON.stringify(v)))
      .join(', ');
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function walkTokens(node, prefix, inheritedType, context, out) {
  for (const [key, child] of Object.entries(node ?? {})) {
    if (key.startsWith('$') || !child || typeof child !== 'object') continue;
    const name = prefix ? `${prefix}.${key}` : key;
    const type = child.$type ?? inheritedType;
    if ('$value' in child) {
      const entry = out.get(name) ?? { type, values: {} };
      entry.type ??= type;
      entry.values[context] = displayValue(type, child.$value);
      out.set(name, entry);
    } else {
      walkTokens(child, name, type, context, out);
    }
  }
}

/**
 * A DTCG resolver document as a map of token name to its type and one display
 * value per context: `base` for the sets, `<modifier>:<context>` for modifiers.
 */
export function flattenTokens(doc) {
  const out = new Map();
  for (const set of Object.values(doc?.sets ?? {})) {
    for (const source of set.sources ?? []) {
      walkTokens(source, '', undefined, 'base', out);
    }
  }
  for (const [modifier, def] of Object.entries(doc?.modifiers ?? {})) {
    for (const [context, sources] of Object.entries(def.contexts ?? {})) {
      for (const source of sources ?? []) {
        walkTokens(source, '', undefined, `${modifier}:${context}`, out);
      }
    }
  }
  return out;
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export function diffTokens(beforeDoc, afterDoc) {
  const before = flattenTokens(beforeDoc);
  const after = flattenTokens(afterDoc);
  const added = [];
  const removed = [];
  const changed = [];
  for (const [name, a] of after) {
    const b = before.get(name);
    if (!b) {
      added.push({ name, ...a });
      continue;
    }
    const contexts = [
      ...new Set([...Object.keys(b.values), ...Object.keys(a.values)]),
    ];
    const changes = contexts
      .filter((c) => b.values[c] !== a.values[c])
      .map((c) => ({
        context: c,
        from: b.values[c] ?? 'none',
        to: a.values[c] ?? 'none',
      }));
    if (b.type !== a.type) {
      changes.unshift({
        context: 'type',
        from: b.type ?? 'none',
        to: a.type ?? 'none',
      });
    }
    if (changes.length) changed.push({ name, changes });
  }
  for (const [name, b] of before) {
    if (!after.has(name)) removed.push({ name, ...b });
  }
  return {
    added: added.sort(byName),
    removed: removed.sort(byName),
    changed: changed.sort(byName),
  };
}

// -------------------------------------------------------------- manifest

const code = (s) => `\`${s}\``;
const json = (v) =>
  v === null || v === undefined ? 'none' : JSON.stringify(v);
const plain = (v) => (v === null || v === undefined ? 'none' : String(v));
const list = (xs) => xs.map(code).join(', ');
const minus = (xs, ys) => xs.filter((x) => !ys.includes(x));

// A deprecated alias is `{arg, values}`: the old arg name and how its old
// values map onto the current arg's (`{default: 'neutral'}`).
function aliasLabel(alias) {
  if (typeof alias === 'string') return code('@' + alias);
  const map = Object.entries(alias.values ?? {})
    .map(([from, to]) => `${code(from)} → ${code(to)}`)
    .join(', ');
  return code('@' + alias.arg) + (map ? ` (${map})` : '');
}

function argChanges(beforeArgs = [], afterArgs = []) {
  const before = new Map(beforeArgs.map((a) => [a.name, a]));
  const after = new Map(afterArgs.map((a) => [a.name, a]));
  const out = [];
  for (const [name, a] of after) {
    if (before.has(name)) continue;
    const bits = [code(a.type ?? 'unknown')];
    if (a.required) bits.push('required');
    if (a.default !== null && a.default !== undefined)
      bits.push(`default ${code(json(a.default))}`);
    out.push(`Arg ${code('@' + name)} added (${bits.join(', ')})`);
  }
  for (const name of before.keys()) {
    if (!after.has(name)) out.push(`Arg ${code('@' + name)} removed`);
  }
  for (const [name, a] of after) {
    const b = before.get(name);
    if (!b) continue;
    const arg = code('@' + name);
    if ((b.type ?? null) !== (a.type ?? null))
      out.push(`Arg ${arg} type: ${code(b.type)} → ${code(a.type)}`);
    if (json(b.default) !== json(a.default))
      out.push(
        `Arg ${arg} default: ${code(json(b.default))} → ${code(json(a.default))}`,
      );
    if (b.deprecated !== a.deprecated) {
      if (a.deprecated) out.push(`Arg ${arg} deprecated: ${a.deprecated}`);
      else out.push(`Arg ${arg} no longer deprecated`);
    }
    const ba = (b.deprecatedAliases ?? []).map(aliasLabel);
    const aa = (a.deprecatedAliases ?? []).map(aliasLabel);
    const aliasAdded = minus(aa, ba);
    const aliasRemoved = minus(ba, aa);
    if (aliasAdded.length)
      out.push(`Arg ${arg} deprecated aliases added: ${aliasAdded.join(', ')}`);
    if (aliasRemoved.length)
      out.push(
        `Arg ${arg} deprecated aliases removed: ${aliasRemoved.join(', ')}`,
      );
    if (!!b.required !== !!a.required)
      out.push(
        a.required
          ? `Arg ${arg} is now required`
          : `Arg ${arg} is now optional`,
      );
  }
  return out;
}

function variantChanges(before = {}, after = {}) {
  const out = [];
  for (const [name, v] of Object.entries(after)) {
    if (name in before) continue;
    const def =
      v.default === null || v.default === undefined
        ? ''
        : ` (default ${code(v.default)})`;
    out.push(`Variant ${code(name)} added: ${list(v.values ?? [])}${def}`);
  }
  for (const name of Object.keys(before)) {
    if (!(name in after)) out.push(`Variant ${code(name)} removed`);
  }
  for (const [name, a] of Object.entries(after)) {
    const b = before[name];
    if (!b) continue;
    const added = minus(a.values ?? [], b.values ?? []);
    const removed = minus(b.values ?? [], a.values ?? []);
    if (added.length)
      out.push(`Variant ${code(name)} values added: ${list(added)}`);
    if (removed.length)
      out.push(`Variant ${code(name)} values removed: ${list(removed)}`);
    if (plain(b.default) !== plain(a.default))
      out.push(
        `Variant ${code(name)} default: ${code(plain(b.default))} → ${code(plain(a.default))}`,
      );
  }
  return out;
}

function importChanges(before = [], after = []) {
  return [
    ...minus(after, before).map((i) => `Deprecated import added: ${code(i)}`),
    ...minus(before, after).map((i) => `Deprecated import removed: ${code(i)}`),
  ];
}

/**
 * Per component: added, removed, or the changes to its args, variants,
 * defaults and deprecations. Descriptions, sources and `frontileVersion` are
 * not compared.
 */
export function diffManifest(beforeDoc, afterDoc) {
  const before = new Map((beforeDoc?.components ?? []).map((c) => [c.name, c]));
  const after = new Map((afterDoc?.components ?? []).map((c) => [c.name, c]));
  const out = [];
  for (const [name, a] of after) {
    const b = before.get(name);
    if (!b) {
      out.push({ name, status: 'added', changes: [] });
      continue;
    }
    const changes = [
      ...argChanges(b.args, a.args),
      ...variantChanges(b.variants, a.variants),
      ...importChanges(b.deprecatedImports, a.deprecatedImports),
    ];
    if (changes.length) out.push({ name, status: 'changed', changes });
  }
  for (const name of before.keys()) {
    if (!after.has(name)) out.push({ name, status: 'removed', changes: [] });
  }
  return out.sort(byName);
}

// ---------------------------------------------------------------- render

const STATUS = { A: 'Added', M: 'Modified', D: 'Deleted', R: 'Renamed' };

/**
 * The Markdown "Exports" section. `maxLines` caps the bullet lines so a large
 * change cannot outgrow the release body; the comparison link covers the rest.
 */
export function renderExports({
  from,
  to,
  repo = 'josemarluedke/frontile',
  tokens = { added: [], removed: [], changed: [] },
  manifest = [],
  skill = [],
  maxLines = 400,
}) {
  const head = ['## Exports', ''];
  if (!from) {
    return [
      ...head,
      `No earlier \`v*\` tag to compare \`${to}\` with: this is the first release with exports.`,
      '',
    ].join('\n');
  }

  const sections = [];
  const tokenLines = [
    ...tokens.added.map(
      (t) =>
        `- Added: ${code(t.name)} (${t.type ?? 'token'}) ${Object.entries(
          t.values,
        )
          .map(([c, v]) => (c === 'base' ? code(v) : `${c} ${code(v)}`))
          .join(', ')}`,
    ),
    ...tokens.removed.map((t) => `- Removed: ${code(t.name)}`),
    ...tokens.changed.map(
      (t) =>
        `- ${code(t.name)}: ${t.changes
          .map((c) => `${c.context} ${code(c.from)} → ${code(c.to)}`)
          .join('; ')}`,
    ),
  ];
  if (tokenLines.length) sections.push(['### Design tokens', tokenLines]);

  const componentLines = manifest.flatMap((c) =>
    c.status === 'changed'
      ? [`- **${c.name}**`, ...c.changes.map((x) => `  - ${x}`)]
      : [`- **${c.name}** ${c.status}`],
  );
  if (componentLines.length) sections.push(['### Components', componentLines]);

  const skillLines = skill.map(
    (s) => `- ${STATUS[s.status[0]] ?? s.status} ${code(s.path)}`,
  );
  if (skillLines.length) sections.push(['### Skill', skillLines]);

  const compare = `https://github.com/${repo}/compare/${from}...${to}`;
  const out = [
    ...head,
    `What changed in Frontile's generated exports since \`${from}\`: the design tokens (\`${TOKENS_PATH}\`), the component manifest (\`${MANIFEST_PATH}\`) and the agent skill (\`${SKILL_PATH}/\`).`,
    '',
  ];
  if (!sections.length) {
    out.push(
      'No changes to the design tokens, the component manifest or the skill.',
      '',
    );
  }
  let budget = maxLines;
  for (const [title, lines] of sections) {
    out.push(title, '');
    const kept = lines.slice(0, Math.max(budget, 0));
    out.push(...kept);
    if (kept.length < lines.length)
      out.push(
        `- …and ${lines.length - kept.length} more: see [the comparison](${compare})`,
      );
    budget -= kept.length;
    out.push('');
  }
  const label = (ref) => (/^[0-9a-f]{40}$/.test(ref) ? ref.slice(0, 8) : ref);
  out.push(`Full diff: [${label(from)}...${label(to)}](${compare})`, '');
  // Release Drafter substitutes `$NAME` variables in its footer; a `$` from a
  // type or value must not be read as one, so swap in a fullwidth dollar.
  return out.join('\n').replace(/\$(?=[A-Z_])/g, '＄');
}

// ------------------------------------------------------------------- git

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

function tryGit(cwd, ...args) {
  try {
    return git(cwd, ...args);
  } catch {
    return null;
  }
}

/**
 * The refs to compare. `to` defaults to HEAD; `from`, when not given, is the
 * nearest `v*` tag reachable from `to` that does not point at `to` itself.
 */
export function resolveRange({ from, to = 'HEAD', cwd = process.cwd() } = {}) {
  if (from) return { from, to };
  const own = new Set(
    (tryGit(cwd, 'tag', '--points-at', to, '--list', 'v*') ?? '')
      .split('\n')
      .filter(Boolean),
  );
  const excludes = [...own].flatMap((t) => ['--exclude', t]);
  const base = tryGit(
    cwd,
    'describe',
    '--tags',
    '--abbrev=0',
    '--match',
    'v*',
    ...excludes,
    to,
  );
  // On a tagged commit, name the tag: it reads better and links cleanly.
  const name = own.size && !own.has(to) ? [...own].sort().at(-1) : to;
  return { from: base || null, to: name };
}

function readJsonAt(cwd, ref, path) {
  const text = tryGit(cwd, 'show', `${ref}:${path}`);
  return text === null ? null : JSON.parse(text);
}

/** Everything `renderExports` needs, read from git. */
export function collectExports({ from, to, cwd = process.cwd() }) {
  const skill = (
    git(
      cwd,
      'diff',
      '--name-status',
      '--no-renames',
      from,
      to,
      '--',
      SKILL_PATH,
    ) || ''
  )
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [status, path] = line.split('\t');
      return { status, path };
    });
  return {
    tokens: diffTokens(
      readJsonAt(cwd, from, TOKENS_PATH),
      readJsonAt(cwd, to, TOKENS_PATH),
    ),
    manifest: diffManifest(
      readJsonAt(cwd, from, MANIFEST_PATH),
      readJsonAt(cwd, to, MANIFEST_PATH),
    ),
    skill,
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      from: { type: 'string' },
      to: { type: 'string', default: 'HEAD' },
      repo: {
        type: 'string',
        default: process.env.GITHUB_REPOSITORY || 'josemarluedke/frontile',
      },
    },
  });
  const range = resolveRange({ from: values.from, to: values.to });
  const parts = range.from ? collectExports(range) : {};
  process.stdout.write(
    renderExports({ ...range, ...parts, repo: values.repo }),
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
