import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  flattenTokens,
  diffTokens,
  diffManifest,
  renderExports,
  resolveRange,
  collectExports,
  TOKENS_PATH,
  MANIFEST_PATH,
} from './exports-diff.mjs';

const color = (hex, alpha) => ({
  $type: 'color',
  $value: {
    colorSpace: 'srgb',
    components: [0, 0, 0],
    hex,
    ...(alpha === undefined ? {} : { alpha }),
  },
});

function dtcg({ base = {}, light = {}, dark = {} } = {}) {
  return {
    name: 'Frontile',
    sets: { frontile: { sources: [base] } },
    modifiers: { theme: { contexts: { light: [light], dark: [dark] } } },
    resolutionOrder: [
      { $ref: '#/sets/frontile' },
      { $ref: '#/modifiers/theme' },
    ],
  };
}

const tokensBefore = dtcg({
  base: {
    'font-body': { $type: 'fontFamily', $value: ['Open Sans', 'sans-serif'] },
    'font-size-1': { $type: 'dimension', $value: { value: 0.75, unit: 'rem' } },
    'radius-sm': { $type: 'dimension', $value: { value: 2, unit: 'px' } },
  },
  light: {
    'color-primary': color('#111111'),
    'color-divider': color('#111111', 0.15),
  },
  dark: {
    'color-primary': color('#eeeeee'),
    'color-divider': color('#eeeeee', 0.15),
  },
});
const tokensAfter = dtcg({
  base: {
    'font-body': { $type: 'fontFamily', $value: ['Inter', 'sans-serif'] },
    'font-size-1': { $type: 'dimension', $value: { value: 0.75, unit: 'rem' } },
    'radius-md': { $type: 'dimension', $value: { value: 4, unit: 'px' } },
  },
  light: {
    'color-primary': color('#222222'),
    'color-divider': color('#111111', 0.15),
  },
  dark: {
    'color-primary': color('#eeeeee'),
    'color-divider': color('#eeeeee', 0.2),
  },
});

test('flattenTokens keys each token by name with one display value per context', () => {
  const flat = flattenTokens(tokensBefore);
  assert.deepEqual(flat.get('font-body'), {
    type: 'fontFamily',
    values: { base: 'Open Sans, sans-serif' },
  });
  assert.deepEqual(flat.get('font-size-1').values, { base: '0.75rem' });
  assert.deepEqual(flat.get('color-primary'), {
    type: 'color',
    values: { 'theme:light': '#111111', 'theme:dark': '#eeeeee' },
  });
  assert.equal(
    flat.get('color-divider').values['theme:light'],
    '#111111 / 0.15',
  );
});

test('flattenTokens walks nested groups into dotted names', () => {
  const flat = flattenTokens(
    dtcg({
      base: {
        space: { $type: 'dimension', sm: { $value: { value: 4, unit: 'px' } } },
      },
    }),
  );
  assert.deepEqual(flat.get('space.sm'), {
    type: 'dimension',
    values: { base: '4px' },
  });
});

test('diffTokens reports added, removed and per-context changes', () => {
  const d = diffTokens(tokensBefore, tokensAfter);
  assert.deepEqual(
    d.added.map((t) => t.name),
    ['radius-md'],
  );
  assert.deepEqual(
    d.removed.map((t) => t.name),
    ['radius-sm'],
  );
  assert.deepEqual(d.changed, [
    {
      name: 'color-divider',
      changes: [
        { context: 'theme:dark', from: '#eeeeee / 0.15', to: '#eeeeee / 0.2' },
      ],
    },
    {
      name: 'color-primary',
      changes: [{ context: 'theme:light', from: '#111111', to: '#222222' }],
    },
    {
      name: 'font-body',
      changes: [
        {
          context: 'base',
          from: 'Open Sans, sans-serif',
          to: 'Inter, sans-serif',
        },
      ],
    },
  ]);
});

test('diffTokens treats a missing side as empty', () => {
  const d = diffTokens(null, tokensBefore);
  assert.equal(d.added.length, 5);
  assert.equal(d.removed.length, 0);
});

const arg = (name, extra = {}) => ({
  name,
  type: 'string',
  required: false,
  default: null,
  description: '',
  deprecatedAliases: [],
  ...extra,
});

const button = {
  name: 'Button',
  description: 'A button.',
  args: [
    arg('color'),
    arg('size', { default: 'md' }),
    arg('intent', {}),
    arg('label', { required: false }),
  ],
  variants: {
    color: { values: ['neutral', 'primary'], default: 'primary' },
    size: { values: ['sm', 'md', 'lg'], default: 'md' },
    isLoading: { values: ['true'], default: null },
  },
  deprecatedImports: ['@frontile/buttons'],
};

const manifestBefore = {
  schemaVersion: 1,
  frontileVersion: '0.18.18',
  components: [
    button,
    { name: 'Legacy', args: [], variants: {}, deprecatedImports: [] },
  ],
};

const manifestAfter = {
  schemaVersion: 1,
  frontileVersion: '0.18.19',
  components: [
    {
      name: 'Avatar',
      args: [arg('name')],
      variants: {},
      deprecatedImports: [],
    },
    {
      ...button,
      description: 'A button, reworded.',
      args: [
        arg('color', { type: '"neutral" | "primary" | "danger"' }),
        arg('size', { default: 'sm' }),
        arg('intent', {
          deprecated: 'Use `color`.',
          deprecatedAliases: [{ arg: 'tone', values: { default: 'neutral' } }],
        }),
        arg('label', { required: true }),
        arg('variant', { default: 'solid' }),
      ],
      variants: {
        color: { values: ['neutral', 'primary', 'danger'], default: 'neutral' },
        size: { values: ['sm', 'md'], default: 'md' },
        variant: { values: ['solid', 'outline'], default: 'solid' },
      },
      deprecatedImports: ['@frontile/buttons', '@frontile/core'],
    },
  ],
};

test('diffManifest lists components added and removed', () => {
  const d = diffManifest(manifestBefore, manifestAfter);
  assert.deepEqual(
    d.map((c) => [c.name, c.status]),
    [
      ['Avatar', 'added'],
      ['Button', 'changed'],
      ['Legacy', 'removed'],
    ],
  );
});

test('diffManifest reports args, variants, defaults and deprecations, not descriptions', () => {
  const buttonDiff = diffManifest(manifestBefore, manifestAfter).find(
    (c) => c.name === 'Button',
  );
  assert.deepEqual(buttonDiff.changes, [
    'Arg `@variant` added (`string`, default `"solid"`)',
    'Arg `@color` type: `string` → `"neutral" | "primary" | "danger"`',
    'Arg `@size` default: `"md"` → `"sm"`',
    'Arg `@intent` deprecated: Use `color`.',
    'Arg `@intent` deprecated aliases added: `@tone` (`default` → `neutral`)',
    'Arg `@label` is now required',
    'Variant `variant` added: `solid`, `outline` (default `solid`)',
    'Variant `isLoading` removed',
    'Variant `color` values added: `danger`',
    'Variant `color` default: `primary` → `neutral`',
    'Variant `size` values removed: `lg`',
    'Deprecated import added: `@frontile/core`',
  ]);
});

test('diffManifest ignores frontileVersion and unchanged components', () => {
  const same = { ...manifestBefore, frontileVersion: '9.9.9' };
  assert.deepEqual(diffManifest(manifestBefore, same), []);
});

test('diffManifest reports an arg that is no longer deprecated, and removed args', () => {
  const before = {
    components: [
      {
        name: 'X',
        args: [arg('a', { deprecated: 'old' }), arg('b')],
        variants: {},
        deprecatedImports: [],
      },
    ],
  };
  const after = {
    components: [
      { name: 'X', args: [arg('a')], variants: {}, deprecatedImports: [] },
    ],
  };
  assert.deepEqual(diffManifest(before, after)[0].changes, [
    'Arg `@b` removed',
    'Arg `@a` no longer deprecated',
  ]);
});

test('renderExports writes an Exports section with every part', () => {
  const md = renderExports({
    from: 'v0.18.18',
    to: 'v0.18.19',
    repo: 'josemarluedke/frontile',
    tokens: diffTokens(tokensBefore, tokensAfter),
    manifest: diffManifest(manifestBefore, manifestAfter),
    skill: [
      { status: 'M', path: 'skills/frontile/SKILL.md' },
      { status: 'A', path: 'skills/frontile/references/tokens.md' },
    ],
  });
  assert.match(md, /^## Exports$/m);
  assert.match(md, /since `v0\.18\.18`/);
  assert.match(md, /### Design tokens/);
  assert.match(md, /- Added: `radius-md` \(dimension\) `4px`/);
  assert.match(md, /- Removed: `radius-sm`/);
  assert.match(md, /- `color-primary`: theme:light `#111111` → `#222222`/);
  assert.match(md, /### Components/);
  assert.match(md, /- \*\*Avatar\*\* added/);
  assert.match(md, /- \*\*Legacy\*\* removed/);
  assert.match(md, /- \*\*Button\*\*\n {2}- Arg `@variant` added/);
  assert.match(md, /### Skill/);
  assert.match(md, /- Modified `skills\/frontile\/SKILL\.md`/);
  assert.match(md, /- Added `skills\/frontile\/references\/tokens\.md`/);
  assert.match(
    md,
    /https:\/\/github\.com\/josemarluedke\/frontile\/compare\/v0\.18\.18\.\.\.v0\.18\.19/,
  );
});

test('renderExports says so when nothing changed', () => {
  const md = renderExports({
    from: 'v1.0.0',
    to: 'HEAD',
    repo: 'o/r',
    tokens: { added: [], removed: [], changed: [] },
    manifest: [],
    skill: [],
  });
  assert.match(
    md,
    /No changes to the design tokens, the component manifest or the skill\./,
  );
  assert.doesNotMatch(md, /### /);
});

test('renderExports with no previous tag says it has nothing to compare against', () => {
  const md = renderExports({ from: null, to: 'v0.1.0', repo: 'o/r' });
  assert.match(md, /## Exports/);
  assert.match(md, /No earlier `v\*` tag/);
});

test('renderExports cuts a long list and points at the comparison', () => {
  const many = Array.from({ length: 500 }, (_, i) => ({
    name: `color-x-${i}`,
    type: 'color',
    values: { 'theme:light': '#000000' },
  }));
  const md = renderExports({
    from: 'v1.0.0',
    to: 'v1.1.0',
    repo: 'o/r',
    tokens: { added: many, removed: [], changed: [] },
    manifest: [],
    skill: [],
    maxLines: 50,
  });
  assert.ok(
    md.split('\n').length < 80,
    `too long: ${md.split('\n').length} lines`,
  );
  assert.match(md, /…and 4\d\d more/);
});

test('renderExports leaves no `$` for Release Drafter to substitute', () => {
  const md = renderExports({
    from: 'v1.0.0',
    to: 'v1.1.0',
    repo: 'o/r',
    tokens: { added: [], removed: [], changed: [] },
    manifest: [
      {
        name: 'X',
        status: 'changed',
        changes: ['Arg `@a` type: `$CHANGES` → `string`'],
      },
    ],
    skill: [],
  });
  assert.doesNotMatch(md, /\$CHANGES/);
  assert.match(md, /＄CHANGES/);
});

// A throwaway repo with two tagged releases, to test the git side end to end.
function fixtureRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'exports-diff-'));
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@example.com',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@example.com',
        GIT_CONFIG_GLOBAL: '/dev/null',
      },
    }).trim();
  const write = (path, content) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(
      join(dir, path),
      typeof content === 'string' ? content : JSON.stringify(content),
    );
  };
  git('init', '-q', '-b', 'main');
  write(TOKENS_PATH, tokensBefore);
  write(MANIFEST_PATH, manifestBefore);
  write('skills/frontile/SKILL.md', 'one');
  git('add', '-A');
  git('commit', '-q', '-m', 'v0.1.0');
  git('tag', '-a', 'v0.1.0', '-m', 'v0.1.0');
  write('README.md', 'unrelated');
  git('add', '-A');
  git('commit', '-q', '-m', 'docs');
  git('tag', 'not-a-release');
  write(TOKENS_PATH, tokensAfter);
  write(MANIFEST_PATH, manifestAfter);
  write('skills/frontile/SKILL.md', 'two');
  write('skills/frontile/references/new.md', 'new');
  git('add', '-A');
  git('commit', '-q', '-m', 'v0.2.0');
  git('tag', '-a', 'v0.2.0', '-m', 'v0.2.0');
  return {
    dir,
    git,
    write,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

test('resolveRange compares a tagged commit with the v* tag before it', (t) => {
  const repo = fixtureRepo();
  t.after(repo.cleanup);
  assert.deepEqual(resolveRange({ to: 'v0.2.0', cwd: repo.dir }), {
    from: 'v0.1.0',
    to: 'v0.2.0',
  });
  // HEAD is the v0.2.0 commit: its own tag is not its base, and names it.
  assert.deepEqual(resolveRange({ cwd: repo.dir }), {
    from: 'v0.1.0',
    to: 'v0.2.0',
  });
});

test('resolveRange compares an untagged HEAD with the latest v* tag', (t) => {
  const repo = fixtureRepo();
  t.after(repo.cleanup);
  repo.write('other.txt', 'x');
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', 'after release');
  assert.deepEqual(resolveRange({ cwd: repo.dir }), {
    from: 'v0.2.0',
    to: 'HEAD',
  });
});

test('resolveRange has no base before the first tag', (t) => {
  const repo = fixtureRepo();
  t.after(repo.cleanup);
  assert.deepEqual(resolveRange({ to: 'v0.1.0', cwd: repo.dir }), {
    from: null,
    to: 'v0.1.0',
  });
});

test('collectExports diffs the committed files and lists skill changes', (t) => {
  const repo = fixtureRepo();
  t.after(repo.cleanup);
  const out = collectExports({ from: 'v0.1.0', to: 'v0.2.0', cwd: repo.dir });
  assert.deepEqual(
    out.tokens.added.map((x) => x.name),
    ['radius-md'],
  );
  assert.deepEqual(
    out.manifest.map((c) => c.name),
    ['Avatar', 'Button', 'Legacy'],
  );
  assert.deepEqual(out.skill, [
    { status: 'M', path: 'skills/frontile/SKILL.md' },
    { status: 'A', path: 'skills/frontile/references/new.md' },
  ]);
});

test('collectExports treats a file missing at the base as all-new', (t) => {
  const repo = fixtureRepo();
  t.after(repo.cleanup);
  repo.git('rm', '-q', MANIFEST_PATH);
  repo.git('commit', '-q', '-m', 'drop manifest');
  repo.git('tag', 'v0.2.1');
  repo.write(MANIFEST_PATH, manifestBefore);
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', 'restore');
  const out = collectExports({ from: 'v0.2.1', to: 'HEAD', cwd: repo.dir });
  assert.deepEqual(
    out.manifest.map((c) => [c.name, c.status]),
    [
      ['Button', 'added'],
      ['Legacy', 'added'],
    ],
  );
});

test('renderExports shortens a commit sha in the link text, not the link', () => {
  const sha = 'b615aba609af075734f9de487b32e877040e8780';
  const md = renderExports({ from: 'v1.0.0', to: sha, repo: 'o/r' });
  assert.match(
    md,
    new RegExp(
      `\\[v1\\.0\\.0\\.\\.\\.b615aba6\\]\\(https://github\\.com/o/r/compare/v1\\.0\\.0\\.\\.\\.${sha}\\)`,
    ),
  );
});
