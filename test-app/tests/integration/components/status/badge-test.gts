import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import { Badge } from 'frontile';
import { useCustomStyles } from '../../../helpers/scoped-styles';
import { badgeStubStyles } from '../../../helpers/badge-stub-styles';
import { realStyles } from '../../../helpers/real-theme-styles';

const COLORS = [
  'neutral',
  'primary',
  'secondary',
  'tertiary',
  'success',
  'warning',
  'danger'
] as const;
const SIZES = ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const;

module('Integration | Component | Badge | @frontile/status', function (hooks) {
  setupRenderingTest(hooks);
  useCustomStyles(hooks, { badge: badgeStubStyles });

  test('it renders', async function (assert) {
    await render(
      <template>
        <Badge data-test-id="badge">Paid</Badge>
      </template>
    );

    assert.dom('[data-test-id="badge"]').hasText('Paid');
  });

  test('it is a span with data-component and no interactive semantics', async function (assert) {
    await render(
      <template>
        <Badge data-test-id="badge">Paid</Badge>
      </template>
    );

    assert.dom('[data-test-id="badge"]').hasTagName('span');
    assert
      .dom('[data-test-id="badge"]')
      .hasAttribute('data-component', 'badge');
    assert.dom('[data-test-id="badge"]').doesNotHaveAttribute('role');
    assert.dom('[data-test-id="badge"]').doesNotHaveAttribute('tabindex');
  });

  module('Content', () => {
    test('it renders a value and unit after the label', async function (assert) {
      await render(
        <template>
          <Badge @value="$24.00" @unit="/mo" data-test-id="badge">Pro</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasText('Pro $24.00 /mo');
      assert.dom('[data-part="value"]').hasText('$24.00');
      assert.dom('[data-part="unit"]').hasText('/mo');
    });

    test('it renders with only a value', async function (assert) {
      await render(
        <template><Badge @value="$24.00" data-test-id="badge" /></template>
      );

      assert.dom('[data-test-id="badge"]').hasText('$24.00');
      assert.dom('[data-part="unit"]').doesNotExist();
    });

    test('it renders start and end icon blocks', async function (assert) {
      await render(
        <template>
          <Badge @value="$24.00" @unit="/mo" data-test-id="badge">
            <:startIcon><svg data-test-icon="start"></svg></:startIcon>
            <:default>Pro</:default>
            <:endIcon><svg data-test-icon="end"></svg></:endIcon>
          </Badge>
        </template>
      );

      assert
        .dom(
          '[data-part="icon"][data-position="start"] svg[data-test-icon="start"]'
        )
        .exists();
      assert
        .dom(
          '[data-part="icon"][data-position="end"] svg[data-test-icon="end"]'
        )
        .exists();

      const parts = Array.from(
        document.querySelectorAll('[data-test-id="badge"] > [data-part]')
      ).map((el) =>
        [el.getAttribute('data-part'), el.getAttribute('data-position')]
          .filter(Boolean)
          .join(':')
      );
      assert.deepEqual(parts, ['icon:start', 'value', 'unit', 'icon:end']);

      const badge = document.querySelector('[data-test-id="badge"]')!;
      const startIcon = badge.querySelector(
        '[data-part="icon"][data-position="start"]'
      )!;
      const label = Array.from(badge.childNodes).find(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes('Pro')
      )!;
      assert.true(
        Boolean(
          startIcon.compareDocumentPosition(label) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
        'start icon precedes the label'
      );
      assert.true(
        Boolean(
          label.compareDocumentPosition(
            badge.querySelector('[data-part="icon"][data-position="end"]')!
          ) & Node.DOCUMENT_POSITION_FOLLOWING
        ),
        'end icon follows the label'
      );
    });

    test('a numeric value renders, including 0', async function (assert) {
      await render(
        <template>
          <Badge @value={{0}} data-test-id="zero">Unread</Badge>
          <Badge @value={{12}} data-test-id="twelve">Unread</Badge>
        </template>
      );

      assert.dom('[data-test-id="zero"] [data-part="value"]').hasText('0');
      assert.dom('[data-test-id="twelve"] [data-part="value"]').hasText('12');
    });

    test('@withDot renders a dot before the label and start icon', async function (assert) {
      await render(
        <template>
          <Badge @withDot={{true}} data-test-id="badge">
            <:startIcon><svg data-test-id="icon"></svg></:startIcon>
            <:default>Active</:default>
          </Badge>
        </template>
      );

      const dot = document.querySelector('[data-part="dot"]') as HTMLElement;
      const icon = document.querySelector('[data-test-id="icon"]') as Element;

      assert.dom(dot).exists();
      assert.dom(dot).hasClass('badge-dot');
      assert.true(
        Boolean(
          dot.compareDocumentPosition(icon) & Node.DOCUMENT_POSITION_FOLLOWING
        ),
        'dot precedes the icon'
      );
    });

    test('no dot unless @withDot is set', async function (assert) {
      await render(
        <template>
          <Badge data-test-id="badge">Active</Badge>
        </template>
      );

      assert.dom('[data-part="dot"]').doesNotExist();
    });

    test('it does not render unit or icon wrappers when absent', async function (assert) {
      await render(
        <template>
          <Badge data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-part="value"]').doesNotExist();
      assert.dom('[data-part="unit"]').doesNotExist();
      assert.dom('[data-part="icon"][data-position="start"]').doesNotExist();
      assert.dom('[data-part="icon"][data-position="end"]').doesNotExist();
    });
  });

  module('Style classes', () => {
    test('variant defaults to solid', async function (assert) {
      await render(
        <template>
          <Badge data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasClass('badge-solid');
      assert.dom('[data-test-id="badge"]').doesNotHaveClass('badge-outline');
    });

    test('it adds class for outline variant', async function (assert) {
      await render(
        <template>
          <Badge @variant="outline" data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasClass('badge-outline');
      assert.dom('[data-test-id="badge"]').doesNotHaveClass('badge-solid');
    });

    test('color defaults to neutral', async function (assert) {
      await render(
        <template>
          <Badge data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasClass('badge-neutral');
    });

    for (const color of COLORS) {
      test(`it adds class for ${color} color`, async function (assert) {
        await render(
          <template>
            <Badge @color={{color}} data-test-id="badge">Paid</Badge>
          </template>
        );

        assert.dom('[data-test-id="badge"]').hasClass(`badge-${color}`);
      });
    }

    test('size defaults to xs', async function (assert) {
      await render(
        <template>
          <Badge data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasClass('badge-xs');
    });

    for (const size of SIZES) {
      test(`it adds class for ${size} size`, async function (assert) {
        await render(
          <template>
            <Badge @size={{size}} data-test-id="badge">Paid</Badge>
          </template>
        );

        assert.dom('[data-test-id="badge"]').hasClass(`badge-${size}`);
      });
    }

    test('@class merges onto the base', async function (assert) {
      await render(
        <template>
          <Badge @class="my-class" data-test-id="badge">Paid</Badge>
        </template>
      );

      assert.dom('[data-test-id="badge"]').hasClass('my-class');
      assert.dom('[data-test-id="badge"]').hasClass('badge');
    });
  });

  module('Shipped theme', () => {
    test('radius tiers by size, never a pill', function (assert) {
      const radius = {
        '2xs': 'rounded-sm',
        xs: 'rounded-sm',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-md',
        xl: 'rounded-lg',
        '2xl': 'rounded-lg'
      } as const;
      for (const size of SIZES) {
        const classes = realStyles.badge({ size }).base().split(' ');
        assert.true(
          classes.includes(radius[size]),
          `${size} is ${radius[size]}`
        );
        assert.false(classes.includes('rounded-full'), `${size} is not a pill`);
      }
    });

    test('solid fills with the DEFAULT level; neutral steps up to -bolder', function (assert) {
      const primary = realStyles
        .badge({ variant: 'solid', color: 'primary' })
        .base();
      assert.true(primary.includes('bg-primary'));
      assert.true(primary.includes('text-on-primary'));
      assert.false(primary.includes('bg-primary-muted'));

      const neutral = realStyles
        .badge({ variant: 'solid', color: 'neutral' })
        .base();
      assert.true(neutral.includes('bg-neutral-bolder'));
      assert.true(neutral.includes('text-on-neutral-bolder'));
    });

    test('solid dot follows the text color', function (assert) {
      const dot = realStyles
        .badge({ variant: 'solid', color: 'success' })
        .dot();
      assert.true(dot.includes('bg-current'));
      assert.false(dot.includes('bg-success'));
    });

    test('soft fill is -muted with on-muted text', function (assert) {
      const base = realStyles
        .badge({ variant: 'soft', color: 'primary' })
        .base();

      assert.true(base.includes('bg-primary-muted'));
      assert.true(base.includes('text-on-primary-muted'));
    });

    test('outline uses border-current with -strong text', function (assert) {
      const base = realStyles
        .badge({ variant: 'outline', color: 'danger' })
        .base();

      assert.true(base.includes('border-current'));
      assert.true(base.includes('text-danger-strong'));
    });

    test('warning is styled like the other status colors in every variant', function (assert) {
      const solid = realStyles
        .badge({ variant: 'solid', color: 'warning' })
        .base()
        .split(' ');
      assert.true(solid.includes('bg-warning'), 'solid fill');
      assert.true(solid.includes('text-on-warning'), 'solid text');

      const soft = realStyles
        .badge({ variant: 'soft', color: 'warning' })
        .base()
        .split(' ');
      assert.true(soft.includes('bg-warning-muted'), 'soft fill');
      assert.true(soft.includes('text-on-warning-muted'), 'soft text');

      const outline = realStyles
        .badge({ variant: 'outline', color: 'warning' })
        .base()
        .split(' ');
      assert.true(outline.includes('border-current'), 'outline border');
      assert.true(outline.includes('text-warning-strong'), 'outline text');

      for (const variant of ['soft', 'outline'] as const) {
        assert.true(
          realStyles
            .badge({ variant, color: 'warning' })
            .dot()
            .split(' ')
            .includes('bg-warning'),
          `${variant} dot`
        );
      }
    });

    test('the value is bold with tabular figures', function (assert) {
      const value = realStyles.badge({}).value().split(' ');

      assert.true(value.includes('font-bold'), 'font-bold');
      assert.true(value.includes('tabular-nums'), 'tabular-nums');
    });

    test('the dot is a colored circle that scales with size', function (assert) {
      assert.true(
        realStyles
          .badge({ variant: 'soft', color: 'success' })
          .dot()
          .includes('bg-success')
      );
      assert.true(realStyles.badge({}).dot().includes('rounded-full'));
      assert.true(realStyles.badge({ size: 'md' }).dot().includes('size-2'));
      assert.true(realStyles.badge({ size: 'lg' }).dot().includes('size-2.5'));
    });

    test('heights grow with size', function (assert) {
      const heights = {
        '2xs': 'h-5',
        xs: 'h-6',
        sm: 'h-7',
        md: 'h-8',
        lg: 'h-10',
        xl: 'h-11',
        '2xl': 'h-14'
      } as const;
      for (const size of SIZES) {
        assert.true(
          realStyles.badge({ size }).base().split(' ').includes(heights[size]),
          `${size} is ${heights[size]}`
        );
      }
    });

    test('label text follows the Button ramp', function (assert) {
      for (const size of SIZES) {
        const classes = realStyles.badge({ size }).base().split(' ');
        assert.true(
          classes.includes(`text-strong-${size}`),
          `${size} is text-strong-${size}`
        );
        assert.false(
          classes.some((c) => /^text-(label|body)-/.test(c)),
          `${size} no longer uses a label or body size`
        );
      }
    });

    test('label keeps the font-label family and weight', function (assert) {
      assert.true(
        realStyles.badge({}).base().split(' ').includes('font-label')
      );
    });

    test('value shares the label size and adds no price size', function (assert) {
      const value = realStyles.badge({ size: 'lg' }).value().split(' ');
      assert.false(
        value.some((c) => /^text-(body|label|strong)/.test(c)),
        'value inherits the label font size'
      );
    });

    test('defaults to xs solid neutral and offers 2xs plus Button sizes', function (assert) {
      assert.strictEqual(
        realStyles.badge({}).base(),
        realStyles
          .badge({ size: 'xs', variant: 'solid', color: 'neutral' })
          .base()
      );
      const sizes = Object.keys(realStyles.badge.variants.size);
      assert.deepEqual(sizes, ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl']);
      const variants = Object.keys(realStyles.badge.variants.variant);
      assert.deepEqual(variants, ['solid', 'soft', 'outline']);
    });
  });
});
