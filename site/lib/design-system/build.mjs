#!/usr/bin/env node
// Frontile → Design System folder.
//
// Turns a Frontile build into the folder a claude.ai Design System artifact
// is published from (`<out>/project/…`, the type's own layout). It publishes
// nothing. The same inputs give byte-identical output: no clock, no network.
//
// Inputs, all from the repository after a full build (`pnpm build`, then
// `pnpm --filter site build`):
//   - the prerendered docs site (site/dist) for the demos' static renditions,
//   - the component .md files, whose demos are compiled to run live,
//   - packages/frontile/manifest.json for every component's API,
//   - packages/theme/tokens/tokens.dtcg.json for the tokens,
//   - @frontile/theme's CSS and plugin for bundle.css,
//   - Frontile's dist and ember-source for bundle.js (see live/).
//
// Usage:
//   node lib/design-system/build.mjs [--out dir] [--overlay dir] [--title T]
//                                    [--commit sha] [--overlay-rev rev]
//
// See README.md beside this file for the overlay contract.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseHTML } from 'linkedom';

import { buildBundleCss } from './css.mjs';
import { frontileImports, mapDemo, splitPreviewFences } from './demos.mjs';
import { componentPreview, coverPreview } from './preview.mjs';
import {
  componentReadme,
  indexDts,
  leadParagraph,
  topReadme,
} from './readme.mjs';
import {
  compileTokensCss,
  parseFontFaces,
  toArtifactTokens,
} from './tokens.mjs';
import { checkFolder } from './check.mjs';
import { BUNDLE_BUDGET, EMBER_VERSION, buildBundle } from './live/bundle.mjs';
import { ROUTES } from './live/routes.mjs';
import { compileDemo } from './live/demos.mjs';
import { LAYOUT_SAFELIST } from './live/safelist.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '../../..');
const SITE = resolve(here, '../..');

const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function listFiles(dir, filter = () => true) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, filter));
    else if (filter(p)) out.push(p);
  }
  return out;
}

const git = (...args) =>
  execFileSync('git', ['-C', REPO, ...args])
    .toString()
    .trim();

/** Component docs pages and the prerendered HTML Docfy wrote for each. */
function docsPages(siteDist) {
  const sources = [
    ...listFiles(join(REPO, 'packages/frontile/src/components'), (p) =>
      p.endsWith('.md'),
    ).map((p) => ({
      md: p,
      category: relative(
        join(REPO, 'packages/frontile/src/components'),
        p,
      ).split('/')[0],
    })),
    ...listFiles(join(REPO, 'packages/frontile/docs'), (p) =>
      p.endsWith('.md'),
    ).map((p) => ({ md: p, category: 'notifications' })),
  ];
  return sources.map(({ md, category }) => {
    const text = readFileSync(md, 'utf8');
    const url = /^---\n[\s\S]*?^url:\s*(\S+)[\s\S]*?\n---/m
      .exec(text)?.[1]
      ?.replace(/^\/|\/$/g, '');
    const slug = url || basename(md, '.md');
    const html = join(siteDist, 'docs/components', category, `${slug}.html`);
    return { md, rel: relative(REPO, md), text, category, slug, html };
  });
}

function hashOverlay(files) {
  const h = createHash('sha256');
  for (const p of Object.keys(files).sort()) {
    h.update(p).update('\0').update(files[p]).update('\0');
  }
  return h.digest('hex').slice(0, 12);
}

function readOverlay(dir) {
  if (!dir) return null;
  const root = resolve(dir);
  const files = {};
  for (const p of listFiles(root)) {
    const rel = relative(root, p).split('\\').join('/');
    if (rel.split('/').some((s) => s.startsWith('.'))) continue;
    files[rel] = readFileSync(p);
  }
  return files;
}

/** Overlay tokens.json: its lists are appended to the generated ones. */
function mergeTokens(base, extra) {
  const out = structuredClone(base);
  for (const [family, v] of Object.entries(extra)) {
    if (['name', 'version', 'meta'].includes(family)) continue;
    if (family === 'type') {
      out.type.fonts.push(...(v.fonts ?? []));
      for (const [k, stack] of Object.entries(v.families ?? {})) {
        if (k in out.type.families)
          throw new Error(
            `overlay tokens.json: type family "${k}" already exists`,
          );
        out.type.families[k] = stack;
      }
      out.type.groups.push(...(v.groups ?? []));
    } else if (family === 'color') {
      out.color.tokens.push(...(v.tokens ?? []));
    } else {
      out[family] ??= { tokens: [] };
      out[family].tokens.push(...(v.tokens ?? []));
    }
  }
  return out;
}

export async function build({
  out,
  overlayDir,
  title = 'Frontile',
  commit,
  overlayRev,
  siteDist = join(SITE, 'dist'),
}) {
  const manifest = JSON.parse(
    readFileSync(join(REPO, 'packages/frontile/manifest.json'), 'utf8'),
  );
  const version = JSON.parse(
    readFileSync(join(REPO, 'packages/frontile/package.json'), 'utf8'),
  ).version;
  if (manifest.frontileVersion !== version) {
    throw new Error(
      `manifest.json is for frontile@${manifest.frontileVersion}, the package is ${version}: rebuild frontile`,
    );
  }
  const sha = commit ?? git('rev-parse', 'HEAD');
  const short = sha.slice(0, 8);
  const committedAt = git('show', '-s', '--format=%cI', sha).replace(
    /([+-]\d\d:\d\d|Z)$/,
    (z) => z,
  );
  const at = new Date(committedAt).toISOString().replace(/\.\d{3}Z$/, 'Z');

  const components = new Map(manifest.components.map((c) => [c.name, c]));
  const { useStyles } = await import(
    pathToFileURL(join(REPO, 'packages/theme/dist/index.js')).href
  );
  const recipes = useStyles();
  const dtcg = JSON.parse(
    readFileSync(join(REPO, 'packages/theme/tokens/tokens.dtcg.json'), 'utf8'),
  );
  const tokenNames = new Set([
    ...Object.keys(Object.assign({}, ...dtcg.sets.frontile.sources)),
    ...Object.values(dtcg.modifiers.theme.contexts).flatMap((ctx) =>
      Object.keys(Object.assign({}, ...ctx)),
    ),
  ]);

  const overlay = readOverlay(overlayDir);
  const files = {};
  const report = {
    pages: 0,
    demos: 0,
    untagged: [],
    tagged: 0,
    droppedDemos: [],
    live: 0,
    staticOnly: [],
    bundle: null,
  };
  const demoImports = new Set();
  let demoCache;

  // --- which page documents which components ------------------------------
  const pages = docsPages(siteDist);
  const ownerOf = new Map();
  for (const c of manifest.components) {
    const src = join(REPO, 'packages/frontile', c.source);
    const page = pages.find((p) => {
      const base = p.md.replace(/\.md$/, '');
      return (
        src === `${base}.gts` ||
        src === `${base}.ts` ||
        src.startsWith(`${base}/`)
      );
    });
    if (page) ownerOf.set(c.name, page);
  }
  const fencesOf = new Map(pages.map((p) => [p, splitPreviewFences(p.text)]));
  for (const c of manifest.components) {
    if (ownerOf.has(c.name)) continue;
    const page = pages.find((p) =>
      fencesOf
        .get(p)
        .some((f) => [...frontileImports(f.snippet).values()].includes(c.name)),
    );
    if (page) ownerOf.set(c.name, page);
  }

  const folders = [];
  const allInstances = [];
  for (const page of pages) {
    const owned = manifest.components.filter(
      (c) => ownerOf.get(c.name) === page,
    );
    if (!owned.length) continue;
    const main =
      owned.find(
        (c) =>
          basename(c.source).replace(/\.g?ts$/, '') ===
          basename(page.md, '.md'),
      ) ?? owned[0];
    const parts = [main, ...owned.filter((c) => c !== main)];
    const folder = main.name;

    const { document } = parseHTML(readFileSync(page.html, 'utf8'));
    const examples = [
      ...document.querySelectorAll('.docfy-demo .docfy-demo__example'),
    ];
    const fences = fencesOf.get(page);
    if (examples.length !== fences.length) {
      throw new Error(
        `${page.rel}: ${fences.length} preview fences but ${examples.length} prerendered demos in ${relative(REPO, page.html)}; rebuild the site`,
      );
    }
    const demos = fences.map((f, i) => {
      const r = mapDemo({
        snippet: f.snippet,
        html: examples[i].outerHTML,
        components,
      });
      if (r.error)
        report.untagged.push(`${page.rel} demo ${i + 1}: ${r.error}`);
      return { heading: f.heading, ...r };
    });
    // Each demo also runs live, compiled from its source; one that does not
    // compile keeps its static rendition only.
    for (const [i, d] of demos.entries()) {
      const r = await compileDemo(fences[i].snippet, { cache: demoCache });
      if (r.error) {
        report.staticOnly.push(`${page.rel} demo ${i + 1}: ${r.error}`);
        continue;
      }
      demoCache = r.cache;
      d.live = r.code;
      for (const id of r.imports) demoImports.add(id);
      report.live++;
    }
    const instances = demos.flatMap((d) => d.instances);
    report.pages++;
    report.demos += demos.length;
    report.tagged += instances.length;
    allInstances.push(...instances);

    const group = titleCase(page.category);
    const preview = componentPreview({ group, title: folder, demos });
    if (preview.dropped)
      report.droppedDemos.push(
        `${folder}: ${preview.dropped} demo(s) over the preview budget`,
      );
    if (preview.staticOnly)
      report.staticOnly.push(
        `${folder}: ${preview.staticOnly} demo(s) static, their live scripts over the preview's cap`,
      );
    if (demos.length) files[`components/${folder}/preview.html`] = preview.html;
    const lead = leadParagraph(page.text);
    files[`components/${folder}/README.md`] = componentReadme({
      title: folder,
      lead,
      parts,
      instances,
      recipes,
      tokenNames,
      page: relative(join(REPO, 'packages/frontile'), page.md),
    });
    folders.push({
      folder,
      summary: (lead || main.description).split(/(?<=\.)\s/)[0],
      names: parts.map((p) => p.name),
    });
  }
  // Components with no page and no demo: API only.
  for (const c of manifest.components) {
    if (ownerOf.has(c.name)) continue;
    files[`components/${c.name}/README.md`] = componentReadme({
      title: c.name,
      lead: c.description,
      parts: [c],
      instances: [],
      recipes,
      tokenNames,
    });
    folders.push({ folder: c.name, summary: c.description, names: [c.name] });
  }
  folders.sort((a, b) => a.folder.localeCompare(b.folder));

  // --- tokens ---------------------------------------------------------------
  const fonts = parseFontFaces(
    readFileSync(
      join(REPO, 'packages/theme/src/styles/font-faces.css'),
      'utf8',
    ),
  );
  for (const f of fonts)
    files[f.file] = readFileSync(join(REPO, 'packages/theme/public', f.file));
  const meta = {
    source: 'github',
    repo: 'josemarluedke/frontile',
    ref: `v${version}@${short}`,
    package: 'packages/theme',
    paths: {
      tokens: ['packages/theme/tokens/tokens.dtcg.json'],
      fonts: ['packages/theme/public/fonts'],
      components: ['packages/frontile/manifest.json'],
    },
    synced: at.slice(0, 10),
    frontileVersion: version,
    frontileCommit: sha,
    overlayHash: overlay ? hashOverlay(overlay) : null,
    ...(overlayRev ? { overlayRev } : {}),
    generator: 'frontile site/lib/design-system/build.mjs',
  };
  let tokens = toArtifactTokens(dtcg, { name: title, fonts, meta });

  // --- overlay --------------------------------------------------------------
  let overlayReadme = null;
  for (const [p, content] of Object.entries(overlay ?? {})) {
    if (p === 'README.md') overlayReadme = content.toString('utf8');
    else if (p === 'tokens.json')
      tokens = mergeTokens(tokens, JSON.parse(content.toString('utf8')));
    else if (p === 'design-system.json')
      throw new Error(
        'overlay: design-system.json is generated; pass --title instead',
      );
    else if (p in files)
      throw new Error(`overlay: ${p} would replace a generated file`);
    else
      files[p] = /\.(md|html|css|json|txt|svg|d\.ts)$/.test(p)
        ? content.toString('utf8')
        : content;
  }
  for (const f of tokens.type.fonts) {
    if (!(f.file in files))
      throw new Error(
        `tokens.json lists ${f.file}, which is not in the folder`,
      );
  }

  // --- bundle.js: Ember, Frontile and the canvas adapter ---------------------
  const bundle = await buildBundle({
    args: Object.fromEntries(
      manifest.components.map((c) => [c.name, c.args.map((a) => a.name)]),
    ),
    modules: [...demoImports].sort(),
    frontileVersion: version,
  });
  files['components/bundle.js'] = bundle.code;
  report.bundle = {
    bytes: bundle.bytes,
    gzipBytes: bundle.gzipBytes,
    budget: BUNDLE_BUDGET,
  };

  files['README.md'] = topReadme({
    title,
    version,
    commit: short,
    tokens,
    components: folders,
    overlayReadme,
    live: {
      namespace: 'Frontile',
      emberVersion: EMBER_VERSION,
      bundleBytes: bundle.bytes,
      routes: ROUTES,
    },
  });
  files['tokens.json'] = `${JSON.stringify(tokens, null, 2)}\n`;
  files['tokens.css'] = compileTokensCss(tokens, title);
  files['components/index.d.ts'] = indexDts(manifest.components, version);
  files['components/Cover/preview.html'] = coverPreview({
    title,
    tagline: `Frontile v${version}: ${folders.length} components, ${tokens.color.tokens.length} colour tokens.`,
  });
  files['design-system.json'] = `${JSON.stringify(
    {
      v: 3,
      layout: 'files',
      createdOnFiles: { v: 1, at },
      title,
      namespace: 'Frontile',
      libraries: [],
      sections: {},
      groups: [],
      assetGroups: {},
      blobs: {},
      docs: { readme: 'project/README.md', sections: [] },
      editing: 'code',
      lastChange: {
        by: 'Frontile',
        at,
        via: `Frontile v${version}`,
        note: `Generated from frontile@${version} (${short})`,
        frontileVersion: version,
        frontileCommit: sha,
        ...(meta.overlayHash ? { overlayHash: meta.overlayHash } : {}),
        ...(overlayRev ? { overlayRev } : {}),
      },
    },
    null,
    2,
  )}\n`;

  // --- bundle.css: the full theme -------------------------------------------
  // Every class Frontile's components can render (its dist, the theme's
  // recipes), whatever the previews happen to show, so components that open
  // (modals, popovers) and live demos are styled; the classes the previews and
  // the Markdown name; and the layout safelist for pages built around them.
  const scanned = (dir, keep) =>
    listFiles(dir, (p) => keep.test(p) && !p.endsWith('.d.ts')).map((p) => ({
      content: readFileSync(p, 'utf8'),
      extension: p.split('.').pop(),
    }));
  const SCAN = /\.(js|mjs|ts|css)$/;
  const contents = Object.entries(files)
    .filter(
      ([p]) => /\.(md|html)$/.test(p) && p !== 'components/Cover/preview.html',
    )
    .sort(([a], [b]) => a.localeCompare(b))
    // Serialized markup writes `content-[""]` as `content-[&quot;&quot;]`;
    // the scanner reads the class as it is in the DOM.
    .map(([p, content]) => ({
      content: String(content)
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&'),
      extension: p.endsWith('.md') ? 'md' : 'html',
    }))
    .concat(
      scanned(join(REPO, 'packages/frontile/dist'), SCAN),
      scanned(join(REPO, 'packages/theme/src'), SCAN),
      scanned(join(REPO, 'packages/theme/dist'), SCAN),
      [{ content: LAYOUT_SAFELIST.join(' '), extension: 'html' }],
    );
  files['components/bundle.css'] = await buildBundleCss({
    themeDir: join(REPO, 'packages/theme'),
    base: SITE,
    siteCss: readFileSync(join(SITE, 'app/styles/app.css'), 'utf8'),
    contents,
  });

  // --- write ------------------------------------------------------------------
  const project = join(resolve(out), 'project');
  rmSync(project, { recursive: true, force: true });
  for (const p of Object.keys(files).sort()) {
    mkdirSync(dirname(join(project, p)), { recursive: true });
    writeFileSync(join(project, p), files[p]);
  }
  return { project, files, report, problems: checkFolder(files) };
}

async function main() {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: join(SITE, 'dist-design-system') },
      overlay: { type: 'string' },
      title: { type: 'string', default: 'Frontile' },
      commit: { type: 'string' },
      'overlay-rev': { type: 'string' },
      'site-dist': { type: 'string', default: join(SITE, 'dist') },
    },
  });
  const { project, files, report, problems } = await build({
    out: values.out,
    overlayDir: values.overlay,
    title: values.title,
    commit: values.commit,
    overlayRev: values['overlay-rev'],
    siteDist: values['site-dist'],
  });
  console.log(
    `Design System folder: ${relative(process.cwd(), project)} (${Object.keys(files).length} files; ${report.pages} pages, ${report.demos} demos, ${report.tagged} tagged invocations)`,
  );
  for (const line of [...report.untagged, ...report.droppedDemos])
    console.log(`  note: ${line}`);
  for (const line of report.staticOnly) console.log(`  static only: ${line}`);
  const mb = (n) => `${(n / 1048576).toFixed(2)} MB`;
  console.log(
    `components/bundle.js: ${mb(report.bundle.bytes)} (${mb(report.bundle.gzipBytes)} gzipped; budget ${mb(report.bundle.budget)}); ${report.live} of ${report.demos} demos compiled live`,
  );
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
