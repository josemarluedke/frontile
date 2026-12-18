import { module, test } from 'qunit';
import { realStyles } from 'test-app/tests/helpers/real-theme-styles';

// The command palette's geometry is fixed by the v27 design for the global
// search dialog. These assert on the class strings the recipes emit, which is
// the one place the phone layout (below `sm`) can be checked: a test page
// cannot resize the viewport, so a media query there only ever answers for the
// window the suite happens to run in.
//
// A class counts as "applying below `sm`" when it carries no breakpoint prefix,
// and as "from `sm` up" when it is written `sm:`.

const tokens = (value: string): string[] => value.split(/\s+/).filter(Boolean);
const phone = (value: string): string[] =>
  tokens(value).filter((token) => !token.includes(':'));
const fromSm = (value: string): string[] =>
  tokens(value)
    .filter((token) => token.startsWith('sm:'))
    .map((token) => token.slice(3));

module('Unit | Theme | command', function () {
  module('commandDialog', function () {
    test('the panel is 560px wide, 72px from the top and 24px from the sides and bottom', function (assert) {
      const base = tokens(realStyles.commandDialog().base());

      // 560px of panel plus a 24px gutter either side.
      assert.true(
        base.includes('sm:max-w-[38rem]'),
        'max width is 560 + 2 * 24'
      );
      assert.true(base.includes('sm:px-6'), '24px side gutters');
      assert.true(base.includes('sm:mt-18'), 'a fixed 72px from the top');
      assert.true(base.includes('sm:mb-6'), '24px at the bottom');
      assert.false(
        base.some((token) => /vh\]/.test(token)),
        'the offset is not viewport-relative'
      );
    });

    test('the panel is 24px-radius, elevation-4, and has no border or ring', function (assert) {
      const panel = tokens(realStyles.commandDialog().panel());

      assert.true(panel.includes('sm:rounded-3xl'), '24px radius');
      assert.true(panel.includes('sm:shadow-elevation-4'), 'elevation 4');
      assert.true(panel.includes('bg-surface-modal'), 'modal surface');
      assert.false(
        panel.some((token) => /^(border|ring|shadow-2xl)/.test(token)),
        `no border, ring or shadow-2xl (got "${panel.join(' ')}")`
      );
    });

    test('below sm the palette is full screen: no radius, offset, margin or gutter', function (assert) {
      const dialog = realStyles.commandDialog();
      const base = phone(dialog.base());
      const panel = phone(dialog.panel());

      assert.true(base.includes('flex-1'), 'the base fills the overlay');
      assert.true(panel.includes('flex-1'), 'the panel fills the base');
      assert.true(base.includes('w-full'), 'full width');

      for (const [name, list] of [
        ['base', base],
        ['panel', panel]
      ] as const) {
        assert.false(
          list.some((token) =>
            /^(m[trblxy]?-|p[trblxy]?-|rounded|shadow|border|ring)/.test(token)
          ),
          `${name} has no margin, padding, radius, shadow or border below sm (got "${list.join(' ')}")`
        );
      }
    });

    test('the same offset and radius come back from sm up', function (assert) {
      const dialog = realStyles.commandDialog();

      assert.deepEqual(
        fromSm(dialog.base()).filter((token) => /^(mt|mb|px)-/.test(token)),
        ['mt-18', 'mb-6', 'px-6']
      );
    });
  });

  module('command', function () {
    test('the search bar is flush: a divider, not a boxed field', function (assert) {
      const { inputWrapper } = realStyles.command();
      const wrapper = tokens(inputWrapper());

      assert.true(wrapper.includes('border-b'), 'a divider under the bar');
      assert.true(
        wrapper.includes('border-neutral-soft'),
        'the hairline color'
      );
      assert.false(
        wrapper.some((token) => /^(rounded|bg-)/.test(token)),
        `no radius or fill (got "${wrapper.join(' ')}")`
      );
      assert.false(
        wrapper.includes('border'),
        'there is no all-sides border, only the bottom divider'
      );
    });

    test('the search bar pads 10/12/10/20 from sm up and 16/8/8/20 below it', function (assert) {
      const wrapper = realStyles.command().inputWrapper();

      assert.deepEqual(
        fromSm(wrapper).filter((token) => /^p[trb]-/.test(token)),
        ['pt-2.5', 'pr-3', 'pb-2.5'],
        '10px top, 12px right, 10px bottom'
      );
      assert.deepEqual(
        phone(wrapper).filter((token) => /^p[trbl]-/.test(token)),
        ['pt-4', 'pr-2', 'pb-2', 'pl-5'],
        '16px top, 8px right, 8px bottom, 20px left'
      );
    });

    test('the input is 48px tall and text-body-md', function (assert) {
      const input = tokens(realStyles.command().input());

      assert.true(input.includes('h-12'));
      assert.true(input.includes('text-body-md'));
    });

    test('the base has no padding of its own, so the bar and footer run full width', function (assert) {
      const base = tokens(realStyles.command().base());

      assert.false(
        base.some((token) => /^p[trblxy]?-/.test(token)),
        `got "${base.join(' ')}"`
      );
    });

    test('rows are 40px tall, rounded-lg, 8px/10px padded, with a 12px gap', function (assert) {
      const list = tokens(realStyles.command().list());
      const row = (utility: string) =>
        `[&_[data-component=listbox-item]]:${utility}`;

      for (const utility of [
        'min-h-10',
        'rounded-lg',
        'py-2',
        'px-2.5',
        'gap-3'
      ]) {
        assert.true(list.includes(row(utility)), `rows get ${utility}`);
      }
    });

    test('row labels are one truncated line that keeps its descenders', function (assert) {
      const list = tokens(realStyles.command().list());
      const label = (utility: string) =>
        `[&_[data-component=listbox-item]_[data-part=label]]:${utility}`;

      for (const utility of ['text-label-sm', 'truncate', 'leading-5']) {
        assert.true(list.includes(label(utility)), `labels get ${utility}`);
      }
    });

    test('the active row is filled with surface-overlay-soft', function (assert) {
      const list = tokens(realStyles.command().list());

      assert.true(
        list.includes(
          '[&_[data-component=listbox-item][data-active=true]]:bg-surface-overlay-soft'
        )
      );
      assert.false(
        list.some((token) => token.includes('bg-neutral-muted')),
        'the old neutral-muted fill is gone'
      );
    });

    test('group headings are label-xs, neutral-firm and not uppercase', function (assert) {
      const list = tokens(realStyles.command().list());
      const title = (utility: string) =>
        `[&_[data-component=listbox-group]>[data-part=title]]:${utility}`;

      for (const utility of [
        'text-label-xs',
        'text-neutral-firm',
        'pt-1.5',
        'px-2.5',
        'pb-1'
      ]) {
        assert.true(list.includes(title(utility)), `headings get ${utility}`);
      }

      assert.false(list.includes(title('uppercase')));
    });

    test('the footer is hidden below sm, plain, and draws small rounded keycaps', function (assert) {
      const command = realStyles.command();
      const footer = tokens(command.footer());

      assert.true(footer.includes('hidden'), 'hidden below sm');
      assert.true(footer.includes('sm:flex'), 'shown from sm up');
      assert.true(footer.includes('border-t'), 'keeps its top border');
      assert.true(footer.includes('text-body-xs'));
      assert.true(footer.includes('text-neutral-firm'));
      assert.false(
        footer.some((token) => token.startsWith('bg-')),
        'no tint'
      );

      const kbd = tokens(command.kbd());
      assert.true(kbd.includes('border-neutral-mild'));
      assert.true(kbd.includes('rounded-sm'));
    });

    test('the cancel button only shows below sm', function (assert) {
      assert.true(
        tokens(realStyles.command().cancelButton()).includes('sm:hidden')
      );
    });

    test('the empty state is a strong-sm line over a quiet body-xs one', function (assert) {
      const empty = tokens(realStyles.command().empty());

      assert.true(empty.includes('text-strong-sm'));
      assert.true(empty.includes('[&>:not(:first-child)]:text-body-xs'));
    });
  });
});
