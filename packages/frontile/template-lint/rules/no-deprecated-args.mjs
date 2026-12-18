import fs from 'node:fs';
import path from 'node:path';
import { Rule } from 'ember-template-lint';
import { loadData } from '../data.mjs';

/**
 * Per component name: `args` maps a deprecated argument to its guidance, and
 * `values` maps `arg` → deprecated value → replacement value.
 */
function deprecations(manifest) {
  const byComponent = new Map();
  for (const component of manifest.components) {
    const args = new Map();
    const values = new Map();
    for (const arg of component.args ?? []) {
      if (arg.deprecated) args.set(arg.name, arg.deprecated);
      for (const alias of arg.deprecatedAliases ?? []) {
        if ('value' in alias) {
          if (!values.has(arg.name)) values.set(arg.name, new Map());
          values.get(arg.name).set(alias.value, alias.replacement);
        }
      }
    }
    if (args.size || values.size) {
      byComponent.set(component.name, { args, values });
    }
  }
  return byComponent;
}

/** The deprecated wrapper packages, such as `@frontile/buttons`. */
function deprecatedPackages(manifest) {
  const packages = new Set();
  for (const component of manifest.components) {
    for (const pkg of component.deprecatedImports ?? []) packages.add(pkg);
  }
  return packages;
}

function staticValue(value) {
  if (value.type === 'TextNode') return value.chars;
  if (
    value.type === 'MustacheStatement' &&
    value.path.type === 'StringLiteral'
  ) {
    return value.path.value;
  }
  return null;
}

const IMPORT = /^import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/gm;
const DEFAULT_IMPORT =
  /^import\s+([\w$]+)\s*(?:,|\s+from\s+['"]([^'"]+)['"])/gm;

/** Local name → `{ name, source }`, from the file's named and default imports. */
function importsOf(text) {
  const imports = new Map();
  for (const [, names, source] of text.matchAll(IMPORT)) {
    for (const entry of names.split(',')) {
      const [name, local = name] = entry.trim().split(/\s+as\s+/);
      if (name) imports.set(local, { name, source });
    }
  }
  for (const [, local, source] of text.matchAll(DEFAULT_IMPORT)) {
    if (local !== 'type') {
      imports.set(local, { name: 'default', source: source ?? '' });
    }
  }
  return imports;
}

/**
 * The Frontile component name a tag renders, or `null`. In a `.gts`/`.gjs`
 * file that is the name it was imported under from `frontile` or a wrapper
 * package, so an app's own `Button` is left alone and `Button as FButton` is
 * still checked. Without the file (loose-mode `.hbs`, unsaved source) the tag
 * is taken as the name.
 */
function frontileNameResolver(text, packages) {
  if (text === null) return (tag) => tag;
  const imports = importsOf(text);
  return (tag) => {
    const entry = imports.get(tag);
    if (!entry) return null;
    const { name, source } = entry;
    const fromFrontile =
      source === 'frontile' ||
      source.startsWith('frontile/') ||
      packages.has(source);
    return fromFrontile ? name : null;
  };
}

export default class NoDeprecatedArgs extends Rule {
  visitor() {
    const { manifest } = loadData();
    const byComponent = deprecations(manifest);
    const packages = deprecatedPackages(manifest);
    const text = this.savedFile();
    if (text !== null) this.checkImports(text, packages);
    const frontileName = frontileNameResolver(text, packages);

    return {
      ElementNode: (node) => {
        const component = byComponent.get(frontileName(node.tag));
        if (!component) return;
        for (const attr of node.attributes) {
          if (!attr.name.startsWith('@')) continue;
          const arg = attr.name.slice(1);
          if (component.args.has(arg)) {
            this.report(
              attr,
              `\`@${arg}\` on \`<${node.tag}>\` is deprecated. ${component.args.get(arg)}`
            );
            continue;
          }
          const value = staticValue(attr.value);
          const replacement = component.values.get(arg)?.get(value);
          if (replacement) {
            this.report(
              attr,
              `\`@${arg}="${value}"\` on \`<${node.tag}>\` is deprecated. Use \`@${arg}="${replacement}"\`.`
            );
          }
        }
      }
    };
  }

  report(node, message) {
    this.log({ message, node, source: this.sourceForNode(node) });
  }

  /**
   * Imports live outside the template, so the rule reads the saved `.gts` or
   * `.gjs` file; `null` for other files or when it is not on disk.
   */
  savedFile() {
    if (!/\.g[jt]s$/.test(this.filePath ?? '')) return null;
    const file = path.resolve(this.workingDir ?? '', this.filePath);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  }

  /** Reports wrapper-package imports once per file, from its first template. */
  checkImports(text, packages) {
    const open = text.indexOf('<template>');
    if (open === -1) return;
    const bodyStart = open + '<template>'.length;
    const body = text.slice(bodyStart, text.indexOf('</template>', bodyStart));
    if (body !== this.source.join('')) return;
    // The linter adds the template's own line offset to reported lines.
    const offset = text.slice(0, bodyStart).split('\n').length - 1;

    for (const match of text.matchAll(IMPORT)) {
      const [statement, names, pkg] = match;
      if (!packages.has(pkg)) continue;
      const list = names
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .join(', ');
      const line = text.slice(0, match.index).split('\n').length;
      this.log({
        message: `\`${pkg}\` is deprecated. Import from \`frontile\` instead: import { ${list} } from 'frontile';`,
        line: line - offset,
        column: 0,
        endLine: line - offset,
        endColumn: statement.length,
        source: statement
      });
    }
  }
}
