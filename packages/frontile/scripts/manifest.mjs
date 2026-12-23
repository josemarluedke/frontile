// Builds the component manifest (manifest.json): a machine-readable record of
// every public `frontile` component's API, for agents, lint rules and tools that
// diff one release against another. docs/get-started/ai/component-manifest.md documents each field and
// the `schemaVersion` rules; change the two together.
//
// Inputs, all read from this package:
// - `declarations/` (emitted by the build) for args, blocks and exports, via
//   the docgen shared with the docs site;
// - `src/` for the deprecation helpers' rename maps and each component's
//   `useStyles()` recipe;
// - the built `@frontile/theme` styles for variant axes, values and defaults;
// - the deprecated wrapper packages' `src/index.ts` for `deprecatedImports`.
//
// Recipe class strings are deliberately left out: they churn with every
// restyle, and the theme source diff already shows them.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseComponents } from './docgen.mjs';

/**
 * Bump only when a field is removed or renamed, or its meaning changes.
 * Adding a field does not bump it. See docs/get-started/ai/component-manifest.md.
 */
export const SCHEMA_VERSION = 1;

/**
 * Category barrels: `frontile/<category>` subpath exports into the built
 * `dist/`. Exports of other files (`./template-lint`, `./manifest.json`) are
 * not component barrels.
 */
function categoriesOf(packageJson) {
  return Object.entries(packageJson.exports)
    .filter(([, target]) => target?.default?.startsWith('./dist/'))
    .map(([key]) => /^\.\/([a-z-]+)$/.exec(key)?.[1])
    .filter((name) => name && name !== 'test-support')
    .sort();
}

function createProgram(files) {
  return ts.createProgram(files, {
    allowJs: false,
    noEmit: true,
    skipLibCheck: true,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ESNext
  });
}

/**
 * Every value export of a barrel `.d.ts`, resolved to the file and local name
 * it was declared under (docgen keys components by those).
 *
 * @returns {Map<string, { fileName: string, localName: string }>} export name -> origin
 */
function exportsOf(program, barrel, packageDir) {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(barrel);
  const result = new Map();
  if (!source) {
    throw new Error(`manifest: ${barrel} is missing; build frontile first`);
  }
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) {
    return result;
  }

  for (const exported of checker.getExportsOfModule(moduleSymbol)) {
    let target =
      exported.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(exported)
        : exported;
    let declaration = target.declarations?.[0];
    // `export { default as Modal }` lands on `export default Modal;`; follow
    // it to the declaration docgen names the component by.
    if (declaration && ts.isExportAssignment(declaration)) {
      const named = checker.getSymbolAtLocation(declaration.expression);
      if (named) {
        target =
          named.flags & ts.SymbolFlags.Alias
            ? checker.getAliasedSymbol(named)
            : named;
        declaration = target.declarations?.[0];
      }
    }
    if (!declaration || !(target.flags & ts.SymbolFlags.Value)) {
      continue;
    }
    result.set(exported.name, {
      fileName: path.relative(packageDir, declaration.getSourceFile().fileName),
      // `export default class Modal` is a symbol named `default`; the
      // declaration keeps the name.
      localName:
        declaration.name && ts.isIdentifier(declaration.name)
          ? declaration.name.text
          : target.name
    });
  }

  return result;
}

/** `'solid'` -> 'solid', `false` -> false, `200` -> 200; anything else -> undefined. */
export function parseLiteral(text) {
  if (typeof text !== 'string') {
    return undefined;
  }
  const value = text.trim();
  if (/^'[^'\\]*'$/.test(value) || /^"[^"\\]*"$/.test(value)) {
    return value.slice(1, -1);
  }
  if (value === 'true' || value === 'false') {
    return value === 'true';
  }
  if (value === 'null') {
    return null;
  }
  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }
  return undefined;
}

/**
 * The string literals a type node allows, in source order, following type
 * aliases (`CalendarMode` -> `'single' | 'range'`); undefined if it allows
 * anything else.
 */
function literalUnion(checker, node, seen = new Set()) {
  if (!node) {
    return undefined;
  }
  if (ts.isParenthesizedTypeNode(node)) {
    return literalUnion(checker, node.type, seen);
  }
  if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) {
    return [node.literal.text];
  }
  if (ts.isUnionTypeNode(node)) {
    const parts = node.types.map((member) =>
      literalUnion(checker, member, seen)
    );
    return parts.every(Boolean) ? parts.flat() : undefined;
  }
  if (ts.isTypeReferenceNode(node) && !node.typeArguments) {
    let symbol = checker.getSymbolAtLocation(node.typeName);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
      symbol = checker.getAliasedSymbol(symbol);
    }
    const alias = symbol?.declarations?.find(ts.isTypeAliasDeclaration);
    if (!alias || alias.typeParameters || seen.has(alias)) {
      return undefined;
    }
    seen.add(alias);
    return literalUnion(checker, alias.type, seen);
  }
  return undefined;
}

/**
 * The component class's type parameters that are constrained to string
 * literals, such as `M extends CalendarMode`. docgen prints an argument typed
 * by one of them as the bare name (`M`), which says nothing to a reader; the
 * constraint is the set of values it takes.
 *
 * @returns {Map<string, string[]>} type parameter name -> its literals
 */
function literalTypeParameters(program, packageDir, origin) {
  const result = new Map();
  const source = program.getSourceFile(path.join(packageDir, origin.fileName));
  if (!source) {
    return result;
  }
  const checker = program.getTypeChecker();
  const declaration = source.statements.find(
    (statement) =>
      ts.isClassDeclaration(statement) &&
      statement.name?.text === origin.localName
  );
  for (const parameter of declaration?.typeParameters ?? []) {
    const values = literalUnion(checker, parameter.constraint);
    if (values?.length) {
      result.set(parameter.name.text, values);
    }
  }
  return result;
}

function typeText(type) {
  if (!type) {
    return 'unknown';
  }
  return (type.raw ?? type.type).replace(/\s+/g, ' ').trim();
}

/** The string literal members of a union type, or undefined if it has others. */
function enumValues(type) {
  if (type?.type !== 'enum' || !Array.isArray(type.items)) {
    return undefined;
  }
  const values = type.items.map((item) => parseLiteral(item));
  return values.every((value) => typeof value === 'string')
    ? values
    : undefined;
}

/** `SlotsToClasses<"base" | "header">` -> ['base', 'header'] */
export function slotsFromClassesType(text) {
  const match = /^SlotsToClasses<(.+)>$/.exec(text ?? '');
  if (!match) {
    return undefined;
  }
  const names = match[1].split('|').map((part) => parseLiteral(part));
  return names.every((name) => typeof name === 'string') ? names : undefined;
}

/** `transparent=ghost subtle=soft` -> { transparent: 'ghost', subtle: 'soft' } */
export function parseDeprecatedValues(text) {
  const map = {};
  for (const pair of String(text ?? '').split(/\s+/)) {
    const match = /^([^=\s]+)=([^=\s]+)$/.exec(pair);
    if (match) {
      map[match[1]] = match[2];
    }
  }
  return map;
}

/** First paragraph, first sentence, single line. */
export function oneLine(text) {
  const paragraph = String(text ?? '')
    .trim()
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  const sentence = /^(.+?[.!?])(\s|$)/.exec(paragraph);
  return sentence ? sentence[1] : paragraph;
}

/** The lead paragraph after a co-located `.md` file's H1, if any. */
function markdownLead(markdownPath) {
  if (!fs.existsSync(markdownPath)) {
    return '';
  }
  const body = fs
    .readFileSync(markdownPath, 'utf8')
    .replace(/^---\n[\s\S]*?\n---\n/, '');
  const afterTitle = body.split(/^# .*$/m)[1] ?? '';
  const paragraph = afterTitle
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .find((part) => part && !/^(#|```|<|\||-|\*|>|import )/.test(part));
  return paragraph ? oneLine(paragraph) : '';
}

/**
 * A component's co-located docs page: `button.gts` -> `button.md`, and for a
 * component in its own folder, `select/select.gts` -> `select.md`. A
 * sub-component's file (`select/trigger.gts`) has no page of its own, and
 * borrowing the parent's lead would describe the wrong thing.
 */
function markdownPathFor(packageDir, source) {
  const sibling = source.replace(/\.g?ts$/, '.md');
  if (fs.existsSync(path.join(packageDir, sibling))) {
    return path.join(packageDir, sibling);
  }
  const directory = path.dirname(source);
  const base = path.basename(source).replace(/\.g?ts$/, '');
  return base === path.basename(directory) || base === 'index'
    ? path.join(packageDir, `${directory}.md`)
    : sibling;
}

function sourceFileFor(declarationFile, packageDir) {
  const base = declarationFile
    .replace(/^declarations\//, 'src/')
    .replace(/\.d\.ts$/, '');
  for (const extension of ['.gts', '.ts', '.gjs', '.js']) {
    if (fs.existsSync(path.join(packageDir, base + extension))) {
      return base + extension;
    }
  }
  return undefined;
}

function readSource(packageDir, relative) {
  const fileName = path.join(packageDir, relative);
  // `.gts` templates are not TypeScript; blank them so the class body parses.
  const text = fs
    .readFileSync(fileName, 'utf8')
    .replace(/<template>[\s\S]*?<\/template>/g, (block) =>
      block.replace(/[^\n]/g, ' ')
    );
  return ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

function unwrapExpression(node) {
  let current = node;
  while (
    current &&
    (ts.isAsExpression(current) ||
      ts.isParenthesizedExpression(current) ||
      ts.isSatisfiesExpression?.(current))
  ) {
    current = current.expression;
  }
  return current;
}

function objectLiteralStrings(node) {
  const object = unwrapExpression(node);
  const result = {};
  if (!object || !ts.isObjectLiteralExpression(object)) {
    return undefined;
  }
  for (const property of object.properties) {
    if (
      ts.isPropertyAssignment(property) &&
      ts.isStringLiteralLike(unwrapExpression(property.initializer))
    ) {
      const key = ts.isIdentifier(property.name)
        ? property.name.text
        : property.name.getText().replace(/^['"]|['"]$/g, '');
      result[key] = unwrapExpression(property.initializer).text;
    }
  }
  return result;
}

/**
 * `renamedArgValue(next, legacy, values, { component, from, to })` calls, the
 * runtime source of truth for renamed args. Keyed `Component -> to -> [alias]`.
 */
export function collectRenamedArgs(packageDir, files) {
  const byComponent = new Map();

  for (const relative of files) {
    const source = readSource(packageDir, relative);
    walk(source, (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isIdentifier(node.expression) ||
        node.expression.text !== 'renamedArgValue' ||
        node.arguments.length < 4
      ) {
        return;
      }
      const options = objectLiteralStrings(node.arguments[3]);
      if (!options?.component || !options.from || !options.to) {
        return;
      }
      const values = objectLiteralStrings(node.arguments[2]) ?? {};
      const args = byComponent.get(options.component) ?? new Map();
      const aliases = args.get(options.to) ?? [];
      if (!aliases.some((alias) => alias.arg === options.from)) {
        aliases.push({ arg: options.from, values });
      }
      args.set(options.to, aliases);
      byComponent.set(options.component, args);
    });
  }

  return byComponent;
}

/** Style names destructured from `useStyles()` in one source file, in order. */
export function stylesUsedIn(packageDir, relative) {
  const names = [];
  const add = (name) => {
    if (!names.includes(name)) {
      names.push(name);
    }
  };
  walk(readSource(packageDir, relative), (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'useStyles' &&
      ts.isObjectBindingPattern(node.name)
    ) {
      for (const element of node.name.elements) {
        add((element.propertyName ?? element.name).getText());
      }
    }
    // `useStyles().appLayout(…)`
    if (
      ts.isPropertyAccessExpression(node) &&
      ts.isCallExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'useStyles'
    ) {
      add(node.name.text);
    }
  });

  // `{{#let (useStyles) as |styles|}} … (styles.skeleton …)` in a template,
  // which readSource blanks out.
  const text = fs.readFileSync(path.join(packageDir, relative), 'utf8');
  for (const [, binding] of text.matchAll(/\(useStyles\)\s+as\s+\|(\w+)\|/g)) {
    for (const [, name] of text.matchAll(
      new RegExp(`\\b${binding}\\.(\\w+)`, 'g')
    )) {
      add(name);
    }
  }
  return names;
}

function camelCase(name) {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** The recipe a component styles its root with, by name, else the only one it uses. */
export function pickRecipe(componentName, used, styles) {
  const available = used.filter((name) => typeof styles[name] === 'function');
  if (available.includes(camelCase(componentName))) {
    return camelCase(componentName);
  }
  return available.length === 1 ? available[0] : undefined;
}

/** Variant axes of a tailwind-variants recipe: values in declared order, plus its default. */
export function variantsOf(recipe) {
  const variants = {};
  for (const [axis, values] of Object.entries(recipe?.variants ?? {})) {
    const defaultValue = recipe.defaultVariants?.[axis];
    variants[axis] = {
      values: Object.keys(values),
      default: defaultValue === undefined ? null : String(defaultValue)
    };
  }
  return variants;
}

function blockOf(block) {
  const items = block.type?.items ?? [];
  return {
    name: block.identifier,
    yields: typeText(block.type),
    params: items.map((item) => {
      const param = { type: typeText(item.type) };
      if (item.type?.type === 'Object' && Array.isArray(item.type.items)) {
        param.properties = item.type.items.map((property) => ({
          name: property.identifier,
          type: typeText(property.type)
        }));
      }
      return param;
    })
  };
}

function argOf(arg, renamed, typeParameters) {
  const entry = {
    name: arg.identifier,
    type: typeText(arg.type),
    required: Boolean(arg.isRequired)
  };

  // `@mode` on `DatePicker<M extends CalendarMode>` is typed `M`: record the
  // constraint's values instead, as if the argument were declared with them.
  const constrained = typeParameters?.get(entry.type);
  if (constrained) {
    entry.type = constrained.map((value) => JSON.stringify(value)).join(' | ');
  }

  const values = constrained ?? enumValues(arg.type);
  if (values) {
    entry.values = values;
  }

  const defaultText = arg.tags?.defaultValue?.value ?? arg.defaultValue;
  const literal = parseLiteral(defaultText);
  entry.default = literal === undefined ? null : literal;
  if (literal === undefined && defaultText) {
    entry.defaultText = defaultText.replace(/\s+/g, ' ').trim();
  }

  entry.description = (arg.description ?? '').trim();

  // Passed only by Frontile's own yielded components (the site labels these
  // "used internally"); not API for consumers.
  if (arg.isInternal) {
    entry.internal = true;
  }

  if (arg.tags?.deprecated) {
    entry.deprecated = (arg.tags.deprecated.value || 'Deprecated.')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const aliases = [...(renamed?.get(arg.identifier) ?? [])].map((alias) => ({
    arg: alias.arg,
    values: alias.values
  }));
  const deprecatedValues = parseDeprecatedValues(
    arg.tags?.deprecatedValues?.value
  );
  for (const [value, replacement] of Object.entries(deprecatedValues)) {
    aliases.push({ value, replacement });
  }
  entry.deprecatedAliases = aliases;

  return entry;
}

/**
 * Wrapper packages (`@frontile/buttons`, …) that re-export `frontile`, read
 * from their own source: `export * from 'frontile/<category>'` or a named list.
 *
 * @returns {Array<{ name: string, category?: string, names?: Set<string> }>}
 */
export function readWrapperPackages(packagesDir) {
  const wrappers = [];
  for (const directory of fs.readdirSync(packagesDir).sort()) {
    const packageJsonPath = path.join(packagesDir, directory, 'package.json');
    const indexPath = path.join(packagesDir, directory, 'src/index.ts');
    if (!fs.existsSync(packageJsonPath) || !fs.existsSync(indexPath)) {
      continue;
    }
    const source = ts.createSourceFile(
      indexPath,
      fs.readFileSync(indexPath, 'utf8'),
      ts.ScriptTarget.Latest,
      true
    );
    const { name } = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        !statement.moduleSpecifier ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      ) {
        continue;
      }
      const match = /^frontile(?:\/([a-z-]+))?$/.exec(
        statement.moduleSpecifier.text
      );
      if (!match) {
        continue;
      }
      if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
        wrappers.push({
          name,
          names: new Set(
            statement.exportClause.elements
              .filter((element) => !element.isTypeOnly)
              .map((element) => (element.propertyName ?? element.name).text)
          )
        });
      } else if (!statement.exportClause) {
        wrappers.push({ name, category: match[1] ?? '*' });
      }
    }
  }
  return wrappers;
}

/**
 * @param {object} options
 * @param {string} options.packageDir absolute path to packages/frontile
 * @param {Record<string, any>} options.styles `useStyles()` of the built theme
 */
export function buildManifest({ packageDir, styles }) {
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')
  );
  const categories = categoriesOf(packageJson);
  const barrel = (name) => path.join(packageDir, `declarations/${name}.d.ts`);
  const program = createProgram([
    barrel('index'),
    ...categories.map((category) => barrel(category))
  ]);

  const rootExports = exportsOf(program, barrel('index'), packageDir);
  const categoryOf = new Map();
  for (const category of categories) {
    for (const name of exportsOf(
      program,
      barrel(category),
      packageDir
    ).keys()) {
      if (!categoryOf.has(name)) {
        categoryOf.set(name, category);
      }
    }
  }

  const docs = parseComponents([
    { root: packageDir, pattern: 'declarations/components/**/*.d.ts' }
  ]);
  const docFor = new Map(
    docs.map((doc) => [`${doc.fileName}#${doc.name}`, doc])
  );

  const sourceFiles = [];
  const collect = (directory) => {
    for (const entry of fs.readdirSync(path.join(packageDir, directory), {
      withFileTypes: true
    })) {
      const relative = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        collect(relative);
      } else if (/\.g?ts$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        sourceFiles.push(relative);
      }
    }
  };
  collect('src');
  sourceFiles.sort();
  const renamed = collectRenamedArgs(packageDir, sourceFiles);
  const wrappers = readWrapperPackages(path.join(packageDir, '..'));

  const exported = new Map([...rootExports]);
  for (const category of categories) {
    for (const [name, origin] of exportsOf(
      program,
      barrel(category),
      packageDir
    )) {
      if (!exported.has(name)) {
        exported.set(name, origin);
      }
    }
  }

  const components = [];
  for (const [name, origin] of [...exported].sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    const doc = docFor.get(`${origin.fileName}#${origin.localName}`);
    if (!doc) {
      continue;
    }

    const category = categoryOf.get(name) ?? null;
    const from = rootExports.has(name) ? 'frontile' : `frontile/${category}`;
    const source = sourceFileFor(origin.fileName, packageDir);
    const recipeName = source
      ? pickRecipe(name, stylesUsedIn(packageDir, source), styles)
      : undefined;
    const recipe = recipeName ? styles[recipeName] : undefined;

    const description =
      (source && markdownLead(markdownPathFor(packageDir, source))) ||
      oneLine(doc.description) ||
      '';

    const typeParameters = literalTypeParameters(program, packageDir, origin);
    const args = doc.Args.filter((arg) => !arg.tags?.ignore)
      .map((arg) => argOf(arg, renamed.get(name), typeParameters))
      .sort((a, b) => a.name.localeCompare(b.name));
    const classesArg = args.find((arg) => arg.name === 'classes');
    const slots =
      slotsFromClassesType(classesArg?.type) ??
      (classesArg ? Object.keys(recipe?.slots ?? {}) : []);

    components.push({
      name,
      import: `import { ${name} } from '${from}';`,
      category,
      description,
      source,
      element: doc.Element ? typeText(doc.Element.type) : null,
      recipe: recipeName ?? null,
      args,
      variants: variantsOf(recipe),
      slots,
      blocks: doc.Blocks.map(blockOf).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
      deprecatedImports: wrappers
        .filter((wrapper) =>
          wrapper.names
            ? wrapper.names.has(name)
            : wrapper.category === '*' || wrapper.category === category
        )
        .map((wrapper) => wrapper.name)
        .filter((value, index, all) => all.indexOf(value) === index)
        .sort()
    });
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    frontileVersion: packageJson.version,
    components
  };
}

/**
 * Args whose documented `@defaultValue` disagrees with the recipe default of
 * the variant axis of the same name. One of the two is wrong, and the manifest
 * cannot tell which, so the build reports them rather than failing.
 */
export function defaultConflicts(manifest) {
  const conflicts = [];
  for (const component of manifest.components) {
    for (const [axis, variant] of Object.entries(component.variants)) {
      const arg = component.args.find((candidate) => candidate.name === axis);
      if (
        arg &&
        arg.default !== null &&
        variant.default !== null &&
        String(arg.default) !== variant.default
      ) {
        conflicts.push(
          `${component.name}.@${axis}: @defaultValue ${JSON.stringify(arg.default)}, recipe default ${JSON.stringify(variant.default)}`
        );
      }
    }
  }
  return conflicts;
}

export function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
