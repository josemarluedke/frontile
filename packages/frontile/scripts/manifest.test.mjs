import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  buildManifest,
  collectRenamedArgs,
  defaultConflicts,
  oneLine,
  parseDeprecatedValues,
  parseLiteral,
  pickRecipe,
  readWrapperPackages,
  serializeManifest,
  slotsFromClassesType,
  stylesUsedIn,
  variantsOf
} from './manifest.mjs';

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frontile-manifest-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

describe('helpers', () => {
  test('parseLiteral reads literal defaults and refuses expressions', () => {
    assert.equal(parseLiteral("'solid'"), 'solid');
    assert.equal(parseLiteral('"md"'), 'md');
    assert.equal(parseLiteral('false'), false);
    assert.equal(parseLiteral('200'), 200);
    assert.equal(parseLiteral('null'), null);
    assert.equal(parseLiteral("{name: 'x'}"), undefined);
    assert.equal(parseLiteral("'a' `b` are"), undefined);
    assert.equal(parseLiteral(undefined), undefined);
  });

  test('slotsFromClassesType lists the @classes keys', () => {
    assert.deepEqual(
      slotsFromClassesType('SlotsToClasses<"base" | "header">'),
      ['base', 'header']
    );
    assert.equal(slotsFromClassesType('SlotsToClasses<Slots>'), undefined);
    assert.equal(slotsFromClassesType('string'), undefined);
  });

  test('parseDeprecatedValues reads old=new pairs', () => {
    assert.deepEqual(parseDeprecatedValues('transparent=ghost subtle=soft'), {
      transparent: 'ghost',
      subtle: 'soft'
    });
    assert.deepEqual(parseDeprecatedValues(undefined), {});
  });

  test('oneLine keeps the first sentence of the first paragraph', () => {
    assert.equal(
      oneLine('Does a thing. And more.\n\nSecond.'),
      'Does a thing.'
    );
    assert.equal(
      oneLine('No full stop\nacross lines'),
      'No full stop across lines'
    );
    assert.equal(oneLine(''), '');
  });

  test('pickRecipe prefers the recipe named after the component', () => {
    const styles = {
      button: () => '',
      buttonSpinner: () => '',
      switchInput: () => ''
    };
    assert.equal(
      pickRecipe('Button', ['buttonSpinner', 'button'], styles),
      'button'
    );
    assert.equal(pickRecipe('Switch', ['switchInput'], styles), 'switchInput');
    assert.equal(
      pickRecipe('Thing', ['button', 'switchInput'], styles),
      undefined
    );
    assert.equal(pickRecipe('Thing', ['missing'], styles), undefined);
  });

  test('variantsOf keeps axes, values and defaults but no classes', () => {
    const recipe = {
      variants: {
        size: { sm: 'text-sm', md: 'text-md' },
        isOpen: { true: 'x' }
      },
      defaultVariants: { size: 'md' }
    };
    assert.deepEqual(variantsOf(recipe), {
      size: { values: ['sm', 'md'], default: 'md' },
      isOpen: { values: ['true'], default: null }
    });
    assert.deepEqual(variantsOf(undefined), {});
  });

  test('defaultConflicts reports stated defaults that disagree', () => {
    const manifest = {
      components: [
        {
          name: 'Thing',
          variants: {
            size: { values: ['sm', 'md'], default: 'md' },
            color: { values: ['a'], default: 'a' }
          },
          args: [
            { name: 'size', default: 'sm' },
            { name: 'color', default: null }
          ]
        }
      ]
    };
    assert.deepEqual(defaultConflicts(manifest), [
      'Thing.@size: @defaultValue "sm", recipe default "md"'
    ]);
  });

  test('serializeManifest is stable JSON with a trailing newline', () => {
    assert.equal(serializeManifest({ a: 1 }), '{\n  "a": 1\n}\n');
  });
});

describe('source readers', () => {
  test('collectRenamedArgs reads renamedArgValue calls by component', () => {
    const dir = fixture({
      'src/thing.gts': `
        export default class Thing {
          get color() {
            return renamedArgValue(this.args.color, this.args.intent, { default: 'neutral' } as const, {
              component: 'Thing', from: 'intent', to: 'color', id: 'x'
            });
          }
          <template><div class={{this.color}} /></template>
        }`
    });
    const renamed = collectRenamedArgs(dir, ['src/thing.gts']);
    assert.deepEqual(renamed.get('Thing').get('color'), [
      { arg: 'intent', values: { default: 'neutral' } }
    ]);
  });

  test('stylesUsedIn lists useStyles() destructuring in order', () => {
    const dir = fixture({
      'src/a.gts': `
        class A {
          get one() { const { button } = useStyles(); return button(); }
          get two() { const { buttonSpinner, button } = useStyles(); return 1; }
          <template>{{this.one}}</template>
        }`
    });
    assert.deepEqual(stylesUsedIn(dir, 'src/a.gts'), [
      'button',
      'buttonSpinner'
    ]);
  });

  test('stylesUsedIn also reads useStyles() property access and template lets', () => {
    const dir = fixture({
      'src/b.gts': `
        class B {
          get classes() { return useStyles().appLayout({ part: 'nav' }); }
          <template>{{this.classes}}</template>
        }`,
      'src/c.gts': `
        const C = <template>
          {{#let (useStyles) as |styles|}}
            <div class={{styles.skeleton class=@class}}></div>
          {{/let}}
        </template>;`
    });
    assert.deepEqual(stylesUsedIn(dir, 'src/b.gts'), ['appLayout']);
    assert.deepEqual(stylesUsedIn(dir, 'src/c.gts'), ['skeleton']);
  });

  test('readWrapperPackages reads star and named re-exports of frontile', () => {
    const dir = fixture({
      'buttons/package.json': '{"name":"@frontile/buttons"}',
      'buttons/src/index.ts': "export * from 'frontile/buttons';",
      'notes/package.json': '{"name":"@frontile/notes"}',
      'notes/src/index.ts':
        "export { Card, type CardSignature } from 'frontile';",
      'other/package.json': '{"name":"other"}',
      'other/src/index.ts': "export * from 'somewhere-else';"
    });
    const wrappers = readWrapperPackages(dir);
    assert.deepEqual(
      wrappers.map((wrapper) => ({
        name: wrapper.name,
        category: wrapper.category,
        names: wrapper.names && [...wrapper.names]
      })),
      [
        { name: '@frontile/buttons', category: 'buttons', names: undefined },
        { name: '@frontile/notes', category: undefined, names: ['Card'] }
      ]
    );
  });
});

// These read the built package. CI runs them after `pnpm build`.
const built = fs.existsSync(path.join(packageDir, 'declarations/index.d.ts'));

describe(
  'the committed manifest',
  { skip: !built && 'frontile is not built' },
  () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8')
    );
    const component = (name) =>
      manifest.components.find((entry) => entry.name === name);

    test('has the top-level fields', async () => {
      const { version } = JSON.parse(
        fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')
      );
      assert.equal(manifest.schemaVersion, SCHEMA_VERSION);
      assert.equal(manifest.frontileVersion, version);
    });

    test('matches a fresh build of the manifest', async () => {
      const { useStyles } = await import('@frontile/theme');
      const fresh = buildManifest({ packageDir, styles: useStyles() });
      assert.equal(serializeManifest(fresh), serializeManifest(manifest));
    });

    test('describes Button', () => {
      const button = component('Button');
      assert.equal(button.import, "import { Button } from 'frontile';");
      assert.equal(button.category, 'buttons');
      assert.ok(button.description.length > 0);
      assert.equal(button.recipe, 'button');
      // v0.19 removed the wrapper packages and every deprecated argument.
      assert.deepEqual(button.deprecatedImports, []);
      assert.ok(button.variants.variant.values.includes('outline'));
      assert.equal(button.variants.size.default, 'md');

      const variant = button.args.find((arg) => arg.name === 'variant');
      assert.equal(variant.default, 'solid');
      assert.deepEqual(variant.deprecatedAliases, []);
      assert.ok(!button.args.some((arg) => arg.name === 'intent'));
      assert.deepEqual(
        button.blocks.map((block) => block.name),
        ['default', 'icon', 'loading']
      );
    });

    test('records no deprecated values, and @classes slots', () => {
      const variant = component('CloseButton').args.find(
        (arg) => arg.name === 'variant'
      );
      assert.equal(variant.default, 'ghost');
      assert.deepEqual(variant.deprecatedAliases, []);
      assert.deepEqual(component('Modal').slots, [
        'base',
        'closeButton',
        'header',
        'body',
        'footer'
      ]);
    });

    test('lists the values of an argument typed by a constrained type parameter', () => {
      // `DatePicker<M extends CalendarMode>` and `Calendar<M …>` type `@mode`
      // as `M`; the manifest records CalendarMode's values instead.
      for (const name of ['DatePicker', 'Calendar']) {
        const mode = component(name).args.find((arg) => arg.name === 'mode');
        assert.equal(mode.type, '"single" | "range"', name);
        assert.deepEqual(mode.values, ['single', 'range'], name);
      }
    });

    test('finds recipes however a component reads useStyles()', () => {
      assert.equal(component('Skeleton').recipe, 'skeleton');
      assert.ok(Object.keys(component('Skeleton').variants).length > 0);
      assert.equal(component('Sidebar').recipe, 'appLayout');
    });

    test('marks internal args', () => {
      const onLinkActivate = component('ListboxItem').args.find(
        (arg) => arg.name === 'onLinkActivate'
      );
      assert.equal(onLinkActivate.internal, true);
      const variant = component('Button').args.find(
        (arg) => arg.name === 'variant'
      );
      assert.equal(variant.internal, undefined);
    });

    test('covers only frontile and carries no recipe classes', () => {
      const names = manifest.components.map((entry) => entry.name);
      for (const legacy of ['FormInput', 'FormCheckbox', 'ChangesetForm']) {
        assert.ok(
          !names.includes(legacy),
          `${legacy} is not a frontile component`
        );
      }
      assert.ok(names.includes('Modal'));
      assert.deepEqual(
        names,
        [...names].sort((a, b) => a.localeCompare(b))
      );
      const text = JSON.stringify(manifest);
      assert.ok(
        !text.includes('inline-flex'),
        'recipe class strings leaked in'
      );
      assert.ok(!text.includes('shiki'), 'highlighted HTML leaked in');
    });
  }
);
