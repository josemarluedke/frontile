import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, click, clearRender, settled, find } from '@ember/test-helpers';
import { NotificationCard } from 'frontile';
import {
  Notification,
  type NotificationsService
} from 'frontile/notifications';
import sinon from 'sinon';
import { tv } from 'tailwind-variants';
import { cell } from 'ember-resources';
import { ownParts } from 'frontile/test-support';
import { useCustomStyles } from '../../../helpers/scoped-styles';
import { realStyles } from '../../../helpers/real-theme-styles';
import {
  useResizeObserverStub,
  flushMicrotasks
} from '../../../helpers/resize-observer';

// The *real* production tv() function, for the direct, unmocked assertions
// later in this file (this module swaps `notificationCard` for a stub via
// `useCustomStyles`, and `notificationCard` itself isn't part of the
// package's public value exports, only its type is).
const realNotificationCardStyles = realStyles.notificationCard;

const stubStyles = {
  notificationCard: tv({
    slots: {
      base: '',
      inner: '',
      icon: 'notification-card__icon',
      spinner: 'notification-card__spinner',
      content: '',
      title: 'notification-card__title',
      description: 'notification-card__description',
      customActions: '',
      customActionButton: 'notification-card__custom-action-btn',
      closeButton: 'notification-card__close-btn'
    },
    variants: {
      status: {
        neutral: { base: 'notification-card--neutral-status' },
        primary: { base: 'notification-card--primary' },
        success: { base: 'notification-card--success' },
        warning: { base: 'notification-card--warning' },
        danger: { base: 'notification-card--danger' }
      },
      variant: {
        surface: { base: 'notification-card--surface' },
        soft: { base: 'notification-card--soft' },
        solid: { base: 'notification-card--solid' }
      },
      hasDescription: {
        true: {
          base: 'notification-card--has-description',
          icon: 'notification-card__icon--top-aligned'
        },
        false: {
          base: 'notification-card--centered',
          icon: 'notification-card__icon--centered'
        }
      }
    },
    defaultVariants: {
      status: 'primary',
      variant: 'surface',
      hasDescription: false
    }
  })
};

module(
  'Integration | Component | @frontile/notifications/NotificationCard',
  function (hooks) {
    setupRenderingTest(hooks);
    useCustomStyles(hooks, stubStyles);

    const notification = cell<Notification>(new Notification({}, ''));
    const template = <template>
      <NotificationCard
        data-test-notification
        @placement="top-right"
        @notification={{notification.current}}
      />
    </template>;

    test('it renders the notification content & close button', async function (assert) {
      notification.current = new Notification({}, 'My message');

      await render(template);

      assert.dom('[data-test-notification]').containsText('My message');
      assert
        .dom('[data-test-notification] .notification-card__close-btn')
        .containsText('Close');
    });

    test('it renders the title', async function (assert) {
      notification.current = new Notification({}, 'My message');
      await render(template);

      assert.dom('.notification-card__title').hasText('My message');
      assert.dom('.notification-card__description').doesNotExist();
    });

    test('it renders the description when present', async function (assert) {
      notification.current = new Notification({}, 'Event created', {
        description: 'Starts at 8:00 AM.'
      });
      await render(template);

      assert.dom('.notification-card__title').hasText('Event created');
      assert
        .dom('.notification-card__description')
        .hasText('Starts at 8:00 AM.');
    });

    test('it applies the centered layout when there is no description', async function (assert) {
      notification.current = new Notification({}, 'My message');
      await render(template);

      assert.dom('.notification-card--centered').exists();
      assert.dom('.notification-card--has-description').doesNotExist();
      assert.dom('.notification-card__icon--centered').exists();
    });

    test('it applies the top-aligned layout when there is a description', async function (assert) {
      notification.current = new Notification({}, 'Event created', {
        description: 'Starts at 8:00 AM.'
      });
      await render(template);

      assert.dom('.notification-card--has-description').exists();
      assert.dom('.notification-card--centered').doesNotExist();
      assert.dom('.notification-card__icon--top-aligned').exists();
    });

    test('it switches from centered to top-aligned when a description is added at runtime', async function (assert) {
      notification.current = new Notification({}, 'Saving…', {
        isLoading: true
      });
      await render(template);

      assert.dom('.notification-card--centered').exists();
      assert.dom('.notification-card--has-description').doesNotExist();

      notification.current.update({ description: 'Saved successfully.' });
      await settled();

      assert.dom('.notification-card--has-description').exists();
      assert.dom('.notification-card--centered').doesNotExist();
    });

    test('the neutral status composes with all three variants', async function (assert) {
      // This module's `useCustomStyles` replaces the real
      // `notificationCard` theme classes with plain marker strings, so this
      // exercises the `status`/`variant` plumbing rather than the actual
      // Tailwind color literals — those are reviewed directly in
      // packages/theme/src/components/notification-card.ts and verified by
      // the site build's live demos.
      notification.current = new Notification({}, 'Message');

      await render(
        <template>
          <NotificationCard
            data-test-notification
            @placement="top-right"
            @notification={{notification.current}}
            @variant="surface"
          />
        </template>
      );
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--neutral-status');
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--surface');

      await render(
        <template>
          <NotificationCard
            data-test-notification
            @placement="top-right"
            @notification={{notification.current}}
            @variant="soft"
          />
        </template>
      );
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--neutral-status');
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--soft');

      await render(
        <template>
          <NotificationCard
            data-test-notification
            @placement="top-right"
            @notification={{notification.current}}
            @variant="solid"
          />
        </template>
      );
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--neutral-status');
      assert
        .dom('[data-test-notification]')
        .hasClass('notification-card--solid');
    });

    test('it applies the status class', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        status: 'danger'
      });
      await render(template);

      assert.dom('.notification-card--danger').exists();
    });

    test('the neutral status renders the info icon in neutral styling, distinct from info', async function (assert) {
      notification.current = new Notification({}, 'Message');
      await render(template);

      assert
        .dom('[data-test-notification]')
        .hasAttribute('data-test-status', 'neutral');
      assert
        .dom('.notification-card__icon')
        .hasAttribute(
          'data-test-icon',
          'info',
          'the neutral status reuses the info glyph'
        );
      assert.dom('.notification-card--neutral-status').exists();
      assert.dom('.notification-card--primary').doesNotExist();
    });

    test('an explicit primary status is distinguishable from neutral via data-test-status', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        status: 'primary'
      });
      await render(template);

      assert
        .dom('[data-test-notification]')
        .hasAttribute('data-test-status', 'primary');
      assert.dom('.notification-card--primary').exists();
      assert.dom('.notification-card--neutral-status').doesNotExist();
    });

    test('the neutral status uses role=status', async function (assert) {
      notification.current = new Notification({}, 'Message');
      await render(template);

      assert.dom('[role="status"]').exists();
      assert.dom('[role="alert"]').doesNotExist();
    });

    test('it renders an icon per status', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        status: 'success'
      });
      await render(template);

      assert
        .dom('.notification-card__icon')
        .hasAttribute('data-test-icon', 'success');
    });

    test('it renders a spinner while loading', async function (assert) {
      notification.current = new Notification({}, 'Saving…', {
        isLoading: true
      });
      await render(template);

      // The spinner has its own `spinner` slot now, distinct from `icon` —
      // see the class comment on that slot in
      // packages/theme/src/components/notification-card.ts.
      assert
        .dom('.notification-card__spinner')
        .hasAttribute('data-test-icon', 'loading');
    });

    test('the loading spinner uses a dim track distinct from its accent-coloured arc', async function (assert) {
      // This exercises the *real* Spinner theme (only `notificationCard` is
      // overridden by this module's `useCustomStyles` above;
      // `spinner` is not), so the `fill-*`/`text-*` classes asserted here are
      // the actual Tailwind literals, not test marker strings. Regression
      // target: passing the card's `icon` slot classes to <Spinner> put an
      // status-coloured `text-*` class on the track, which Tailwind-merge let
      // win over the Spinner's own dim `text-neutral-muted`, making arc and
      // track nearly identical.
      notification.current = new Notification({}, 'Saving…', {
        isLoading: true,
        status: 'danger'
      });
      await render(template);

      const spinner = document.querySelector('[data-test-icon="loading"]');
      assert.ok(spinner, 'the spinner renders');

      const classList = Array.from(spinner!.classList);

      assert.true(
        classList.includes('fill-danger'),
        `the arc picks up the danger accent via @status; got classes: ${classList.join(' ')}`
      );
      assert.true(
        classList.includes('text-neutral-muted'),
        `the track stays a dim neutral, not the status color; got classes: ${classList.join(' ')}`
      );
      assert.false(
        classList.includes('fill-neutral-muted'),
        `the track is not also colored via fill-*, which would make it as ` +
          `visible as the arc; got classes: ${classList.join(' ')}`
      );
      assert.false(
        classList.includes('text-danger'),
        `the track does not pick up the status color meant for the arc; ` +
          `got classes: ${classList.join(' ')}`
      );
      assert.true(
        classList.includes('animate-spin'),
        'the spin animation class survives the class merge'
      );
    });

    test('the loading spinner is the same size as the settled status icon, in every variant', function (assert) {
      // This must be checked against the *real* theme, not through render:
      // this module's `useCustomStyles` mock (needed by the
      // rendering tests above, e.g. `.notification-card__icon`) replaces
      // both the `icon` and `spinner` slots with plain marker classes that
      // carry no size utility at all, so a render-based assertion here would
      // pass or fail independently of the real classes — it would not catch
      // a real size mismatch. A mismatch here would resize the card the
      // instant a promise settles and the spinner swaps for an icon,
      // re-triggering the stack's layout (see `measure` in
      // notification-card.gts).
      const variants: ('surface' | 'soft' | 'solid')[] = [
        'surface',
        'soft',
        'solid'
      ];

      for (const variant of variants) {
        const { icon, spinner } = realNotificationCardStyles({
          status: 'danger',
          variant
        });

        assert.true(
          icon().includes('size-5'),
          `${variant}: icon is size-5; got "${icon()}"`
        );
        assert.true(
          spinner().includes('size-5'),
          `${variant}: spinner is size-5; got "${spinner()}"`
        );
      }
    });

    test('the solid variant gives the spinner an accent arc and a dim track drawn from the same contrast ink, distinct from each other', function (assert) {
      // Unlike the surface/soft case above, `solid`'s surface is a
      // saturated `bg-{status}` fill — the same color `@status` would put on
      // the arc via the Spinner's own `fill-{status}`, which would make the
      // arc invisible against its own card. This is verified directly
      // against the real (unmocked) theme object, since this file's
      // module's `useCustomStyles` replaces `notificationCard`'s
      // classes with test markers for rendering tests.
      const cases: {
        status: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
        // The card's own `bg-{cardColor}` surface class — the color the arc
        // must NOT also use, or it would camouflage against its own card.
        cardColor: string;
        arc: string;
        track: string;
      }[] = [
        {
          status: 'neutral',
          cardColor: 'fill-neutral',
          arc: 'fill-on-neutral',
          track: 'text-on-neutral/30'
        },
        {
          status: 'primary',
          cardColor: 'fill-primary',
          arc: 'fill-on-primary',
          track: 'text-on-primary/30'
        },
        {
          status: 'success',
          cardColor: 'fill-success',
          arc: 'fill-on-success',
          track: 'text-on-success/30'
        },
        {
          status: 'warning',
          cardColor: 'fill-warning',
          arc: 'fill-on-warning',
          track: 'text-on-warning/30'
        },
        {
          status: 'danger',
          cardColor: 'fill-danger',
          arc: 'fill-on-danger',
          track: 'text-on-danger/30'
        }
      ];

      for (const { status, cardColor, arc, track } of cases) {
        const { spinner, icon } = realNotificationCardStyles({
          status,
          variant: 'solid'
        });
        const spinnerClass = spinner();
        const iconClass = icon();

        assert.true(
          spinnerClass.includes(arc),
          `solid/${status} spinner includes the arc class "${arc}"; got "${spinnerClass}"`
        );
        assert.true(
          spinnerClass.includes(track),
          `solid/${status} spinner includes the track class "${track}"; got "${spinnerClass}"`
        );
        assert.false(
          spinnerClass.includes(cardColor),
          `solid/${status} arc does not reuse the card's own "${cardColor}" ` +
            `fill, which would camouflage it against the card; got "${spinnerClass}"`
        );
        assert.true(
          spinnerClass.includes('size-5'),
          `solid/${status} spinner is still size-5, matching the icon`
        );
        assert.true(
          iconClass.includes('size-5'),
          `solid/${status} icon is size-5, for parity with the spinner`
        );
      }
    });

    test('hideIcon removes the icon', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        hideIcon: true
      });
      await render(template);

      assert.dom('.notification-card__icon').doesNotExist();
    });

    test('info and success use role=status', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        status: 'success'
      });
      await render(template);

      assert.dom('[role="status"]').exists();
      assert.dom('[role="alert"]').doesNotExist();
    });

    test('warning and danger use role=alert', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        status: 'warning'
      });
      await render(template);

      assert.dom('[role="alert"]').exists();
    });

    test('it hides the close button when closing is not allowed', async function (assert) {
      notification.current = new Notification({}, 'Message', {
        allowClosing: false
      });
      await render(template);

      assert.dom('.notification-card__close-btn').doesNotExist();
    });

    test('it does not render close button when allowClosing=false', async function (assert) {
      notification.current = new Notification({}, 'My message', {
        allowClosing: false
      });

      await render(template);

      assert
        .dom('[data-test-notification] .notification-card__close-btn')
        .doesNotExist();
    });

    test('it calls remove function from service on close-btn click', async function (assert) {
      assert.expect(1);

      notification.current = new Notification({}, 'My message', {
        transitionDuration: 1
      });

      const service = this.owner.lookup(
        'service:notifications'
      ) as NotificationsService;

      sinon.stub(service, 'remove').callsFake((n?: Notification): void => {
        assert.equal(n, notification.current);
      });

      await render(template);

      await click('[data-test-notification] .notification-card__close-btn');

      sinon.restore();
    });

    test('it renders and calls custom actions', async function (assert) {
      assert.expect(5);

      notification.current = new Notification({}, 'My message', {
        transitionDuration: 1,
        customActions: [
          {
            label: 'Undo',
            onClick: () => {
              assert.ok(true);
            }
          },
          {
            label: 'Ok',
            onClick: () => {
              assert.ok(true);
            }
          }
        ]
      });

      const service = this.owner.lookup(
        'service:notifications'
      ) as NotificationsService;

      sinon.stub(service, 'remove').callsFake((n?: Notification): void => {
        assert.equal(n, notification.current);
      });

      await render(template);

      assert
        .dom('[data-test-notification] .notification-card__custom-action-btn')
        .exists({ count: 2 });

      assert
        .dom(
          '[data-test-notification] .notification-card__custom-action-btn:first-child'
        )
        .hasText('Undo');

      assert
        .dom(
          '[data-test-notification] .notification-card__custom-action-btn:last-child'
        )
        .hasText('Ok');

      await click(
        '[data-test-notification] .notification-card__custom-action-btn:first-child'
      );

      sinon.restore();
    });

    test('notification can store metadata', async function (assert) {
      const metadata = {
        userId: 123,
        action: 'delete',
        resourceId: 'abc-123',
        timestamp: 1234567890
      };

      notification.current = new Notification({}, 'My message', {
        metadata
      });

      assert.ok(notification.current.metadata, 'metadata should exist');
      assert.equal(
        notification.current.metadata?.userId,
        123,
        'userId should match'
      );
      assert.equal(
        notification.current.metadata?.action,
        'delete',
        'action should match'
      );
      assert.equal(
        notification.current.metadata?.resourceId,
        'abc-123',
        'resourceId should match'
      );
      assert.equal(
        notification.current.metadata?.timestamp,
        1234567890,
        'timestamp should match'
      );
    });

    test('cancels the pending enter animation frame when destroyed', async function (assert) {
      const rafStub = sinon.stub(window, 'requestAnimationFrame').returns(4242);
      const cafStub = sinon.stub(window, 'cancelAnimationFrame');

      try {
        notification.current = new Notification({}, 'My message');
        await render(template);

        assert.ok(
          rafStub.calledOnce,
          'requestAnimationFrame was scheduled by the enter modifier'
        );

        // Destroy the card before the stubbed frame ever "fires", simulating
        // a card removed mid-enter-transition (e.g. rapid add/remove).
        await clearRender();

        assert.ok(
          cafStub.calledWith(4242),
          'cancelAnimationFrame was called with the pending frame id on teardown'
        );
      } finally {
        sinon.restore();
      }
    });

    test('@transitionDuration only governs the opacity fade, not the fixed 400ms transform/height animation', async function (assert) {
      // The card only sets the `--frontile-toast-fade` custom property
      // inline; the theme owns the full `transition-duration` shorthand
      // (`400ms, var(--frontile-toast-fade, 200ms), 400ms`) — see
      // notification-card.ts. So this asserts the custom property carries
      // `@transitionDuration`'s value, not a literal `transition-duration`
      // string (which now lives entirely in the stylesheet, not inline).
      notification.current = new Notification({}, 'My message', {
        transitionDuration: 1000
      });

      await render(template);

      const style =
        document
          .querySelector('[data-test-notification]')
          ?.getAttribute('style') || '';

      assert.ok(
        style.includes('--frontile-toast-fade: 1000ms'),
        `expected the fade duration to be passed through as the ` +
          `--frontile-toast-fade custom property. Got: "${style}"`
      );
    });

    test('renders data-component="notification-card" on the root only, with data-part on every slot', async function (assert) {
      notification.current = new Notification({}, 'My message', {
        description: 'My description',
        customActions: [{ label: 'Undo', onClick: () => {} }]
      });

      await render(template);

      const root = document.querySelector(
        '[data-component="notification-card"]'
      ) as Element;
      assert.ok(root, 'the notification-card root renders');
      assert.strictEqual(root.getAttribute('data-part'), 'base');

      assert
        .dom('[data-component="notification-card"] [data-part="inner"]')
        .exists();
      // The default close button also renders here (allowClosing defaults
      // true), and its internal fallback svg carries its own
      // `data-part="icon"` -- so the card's own `icon` part must be
      // resolved via `ownParts`, not a plain descendant selector, which
      // would also match the close button's unrelated icon.
      assert.strictEqual(ownParts(root, 'icon').length, 1);
      assert
        .dom('[data-component="notification-card"] [data-part="content"]')
        .exists();
      assert
        .dom('[data-component="notification-card"] [data-part="title"]')
        .exists();
      assert
        .dom('[data-component="notification-card"] [data-part="description"]')
        .exists();
      assert
        .dom(
          '[data-component="notification-card"] [data-part="custom-actions"]'
        )
        .exists();
      assert
        .dom(
          '[data-component="notification-card"] [data-part="custom-action-button"]'
        )
        .exists();
      assert
        .dom('[data-component="notification-card"] [data-part="close-button"]')
        .exists();

      assert.strictEqual(
        document.querySelectorAll('[data-component="notification-card"]')
          .length,
        1,
        'data-component="notification-card" marks the root only, never a part'
      );
    });

    test('renders data-part="spinner" while loading', async function (assert) {
      notification.current = new Notification({}, 'Saving…', {
        isLoading: true
      });

      await render(template);

      const root = document.querySelector(
        '[data-component="notification-card"]'
      ) as Element;
      assert.strictEqual(ownParts(root, 'spinner').length, 1);
      // The spinner and icon slots are mutually exclusive: while loading,
      // the card's own icon part does not render at all. This must check
      // the card's *own* `icon` part, not just "no `[data-part="icon"]`
      // descendant" — `CloseButton` (rendered when the notification is
      // closable) has its own `icon` slot on its internal fallback `<svg>`,
      // and a plain `[data-component="notification-card"] [data-part="icon"]`
      // descendant selector would also match that, unrelated element.
      assert.strictEqual(ownParts(root, 'icon').length, 0);
    });
  }
);

module(
  'Integration | Component | NotificationCard | resize observer timing',
  function (hooks) {
    setupRenderingTest(hooks);
    const resizeObserver = useResizeObserverStub(hooks);

    // See #694: `onMeasure` writes tracked state in the container, so calling
    // it from the ResizeObserver callback renders inside the browser's
    // resize-observation step.
    test('a resize notification does not report inside the observer step', async function (assert) {
      const notification = new Notification({}, 'My message');
      const onMeasure = sinon.spy();

      await render(
        <template>
          <NotificationCard
            @placement="top-right"
            @notification={{notification}}
            @onMeasure={{onMeasure}}
          />
        </template>
      );

      assert.strictEqual(onMeasure.callCount, 1, 'measured on install');

      const inner = find('[data-part="inner"]') as HTMLElement;
      const before = inner.offsetHeight;
      inner.style.minHeight = `${before + 40}px`;
      resizeObserver.notify(inner);
      await flushMicrotasks();

      assert.strictEqual(
        onMeasure.callCount,
        1,
        'nothing reported during the observer step'
      );

      await settled();

      assert.strictEqual(onMeasure.callCount, 2, 'reported once settled');
      assert.strictEqual(
        onMeasure.lastCall.args[0],
        (onMeasure.firstCall.args[0] as number) + 40,
        'reports the new height'
      );
    });
  }
);
