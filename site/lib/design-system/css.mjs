// bundle.css: Frontile's theme CSS and Tailwind plugin, generating only the
// utilities named in the content it is given (the cut previews and the
// Markdown). No site chrome, and no @font-face: the artifact declares fonts
// from tokens.json.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

/**
 * The theme's own entry (packages/theme/src/index.css) minus its two
 * site-wide lines: `@source './'`, which would pull every recipe class in,
 * and the font faces.
 */
export function themeEntry(themeDir) {
  const index = readFileSync(join(themeDir, 'src/index.css'), 'utf8');
  const drop = ["@source './';", "@import './styles/font-faces.css';"];
  const themeImport = "@import './styles/theme.css';";
  for (const line of [...drop, themeImport]) {
    if (!index.includes(line)) {
      throw new Error(
        `packages/theme/src/index.css no longer contains ${line}; update site/lib/design-system/css.mjs`,
      );
    }
  }
  let css = index;
  for (const line of drop) css = css.replace(`${line}\n`, '');
  css = css.replace(
    themeImport,
    `@import ${JSON.stringify(join(themeDir, 'src/styles/theme.css'))};`,
  );
  return [
    '@import "tailwindcss" source(none);',
    `@plugin ${JSON.stringify(join(themeDir, 'dist/plugin/default.js'))};`,
    css,
  ].join('\n');
}

/**
 * The docs demos draw their icons with the site's `site/components/icons`,
 * sized by one base rule in the site's stylesheet. The cut previews keep
 * those icons, so that one rule comes along; nothing else of the site does.
 */
export function demoIconRule(siteCss) {
  const rule = /\.demo-icon\s*\{[^}]*\}/.exec(siteCss)?.[0];
  if (!rule)
    throw new Error(
      'site/app/styles/app.css no longer defines .demo-icon; update site/lib/design-system/css.mjs',
    );
  return `@layer base {\n  ${rule}\n}`;
}

/**
 * @param {{themeDir: string, base: string, siteCss: string, contents: {content: string, extension: string}[]}} opts
 */
export async function buildBundleCss({ themeDir, base, siteCss, contents }) {
  const entry = `${themeEntry(themeDir)}\n${demoIconRule(siteCss)}\n`;
  const compiler = await compile(entry, { base, onDependency() {} });
  const scanner = new Scanner({ sources: [] });
  const candidates = [...new Set(scanner.scanFiles(contents))].sort();
  const css = optimize(compiler.build(candidates), { minify: false }).code;
  if (/@font-face/.test(css))
    throw new Error('bundle.css must not declare @font-face');
  return css;
}
