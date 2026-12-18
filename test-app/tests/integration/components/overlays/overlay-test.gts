import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import {
  render,
  settled,
  click,
  triggerKeyEvent,
  triggerEvent,
  focus,
  find
} from '@ember/test-helpers';
import { Overlay } from 'frontile/overlays';
import {
  NotificationsContainer,
  type NotificationsService
} from 'frontile/notifications';
import sinon from 'sinon';
import { tv } from 'tailwind-variants';
import { cell } from 'ember-resources';
import { useCustomStyles } from '../../../helpers/scoped-styles';

module(
  'Integration | Component | @frontile/overlays/Overlay',
  function (hooks) {
    setupRenderingTest(hooks);

    useCustomStyles(hooks, {
      backdrop: tv({ base: 'overlay__backdrop' }),
      overlay: tv({
        base: 'overlay__content',
        variants: {
          inPlace: {
            true: 'overlay--in-place'
          }
        }
      })
    });

    test('it renders the content, into portal and only when opened', async function (assert) {
      const disableTransitions = cell(true);
      const isOpen = cell(true);

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      assert.dom('[data-test-id="overlay"]').exists();
      assert
        .dom('[data-test-id="overlay"]')
        .hasText('My Content Something focusable');

      assert.dom('.overlay__backdrop').exists();

      assert.dom('[data-portal] > [data-test-id="overlay"]').exists();

      isOpen.current = false;
      await settled();
      assert.dom('[data-test-id="overlay"]').doesNotExist();
    });

    test('renders data-component="overlay" on the root only, with data-part="base"', async function (assert) {
      const disableTransitions = cell(true);

      await render(
        <template>
          <Overlay
            @isOpen={{true}}
            @disableTransitions={{disableTransitions.current}}
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      assert
        .dom('[data-component="overlay"]')
        .hasAttribute('data-part', 'base');
      assert.strictEqual(
        document.querySelectorAll('[data-component="overlay"]').length,
        1,
        'data-component="overlay" marks the root only'
      );
    });

    test('when @renderInPlace={{true}} renders in place', async function (assert) {
      const disableTransitions = cell(true);
      const renderInPlace = cell(true);
      const isOpen = cell(true);

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @renderInPlace={{renderInPlace.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      assert
        .dom('[data-portal-target] > [data-test-id="overlay"]')
        .doesNotExist();
      assert.dom('[data-test-id="overlay"]').exists();
      assert.dom('[data-test-id="overlay"]').hasClass('overlay--in-place');
    });

    test('when @backdrop=none does not render backdrop', async function (assert) {
      const disableTransitions = cell(true);
      const isOpen = cell(true);
      const backdrop = cell<'none' | 'faded' | undefined>('none');

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @backdrop={{backdrop.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      assert.dom('.overlay__backdrop').doesNotExist();
    });

    test('it closes overlay when backdrop is clicked', async function (assert) {
      assert.expect(2);

      const disableTransitions = cell(true);
      const isOpen = cell(true);
      const onClose = () => {
        assert.ok(true);
        isOpen.current = false;
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      await click('.overlay__backdrop');
      assert.dom('[data-test-id="overlay"]').doesNotExist();
    });

    test('@focusTrapOptions is merged over the defaults, not swapped for them', async function (assert) {
      assert.expect(2);

      const disableTransitions = cell(true);
      const isOpen = cell(true);
      const onClose = () => {
        assert.ok(true, 'an outside click still closes the overlay');
        isOpen.current = false;
      };

      // Only `initialFocus` is set. Before the merge this replaced the whole
      // default object, taking `clickOutsideDeactivates` and
      // `allowOutsideClick` with it -- so the trap swallowed outside clicks
      // and the overlay could no longer be dismissed by clicking away.
      const focusTrapOptions = { initialFocus: false as const };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @focusTrapOptions={{focusTrapOptions}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      await click('.overlay__backdrop');
      assert.dom('[data-test-id="overlay"]').doesNotExist();
    });

    test('when @closeOnOutsideClick={{false}} does not close overlay', async function (assert) {
      assert.expect(1);

      const disableTransitions = cell(true);
      const closeOnOutsideClick = cell(false);
      const isOpen = cell(true);
      const onClose = () => {
        assert.ok(false, 'should not have been called');
        isOpen.current = false;
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @closeOnOutsideClick={{closeOnOutsideClick.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      await click('.overlay__backdrop');
      assert.dom('[data-test-id="overlay"]').exists();
    });

    test('it closes overlay when pressing Escape', async function (assert) {
      assert.expect(2);

      const disableTransitions = cell(true);
      const isOpen = cell(true);
      const onClose = () => {
        assert.ok(true);
        isOpen.current = false;
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      await triggerKeyEvent(
        find('.overlay__content') as Element,
        'keydown',
        'Escape'
      );
      assert.dom('[data-test-id="overlay"]').doesNotExist();
    });

    test('when @closeOnEscapeKey={{false}} does not close overlay', async function (assert) {
      assert.expect(1);

      const disableTransitions = cell(true);
      const closeOnEscapeKey = cell(false);
      const isOpen = cell(true);
      const onClose = () => {
        assert.ok(false, 'should not have been called');
        isOpen.current = false;
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @closeOnEscapeKey={{closeOnEscapeKey.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      await triggerKeyEvent(document as never, 'keydown', 'Escape');
      assert.dom('[data-test-id="overlay"]').exists();
    });

    test('it calles didClose when closed', async function (assert) {
      const calls: string[] = [];

      const disableTransitions = cell(true);
      const isOpen = cell(true);
      const onClose = () => {
        calls.push('onClose');
        isOpen.current = false;
      };
      const didClose = () => {
        calls.push('didClose');
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @didClose={{didClose}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      await click('.overlay__backdrop');
      assert.deepEqual(calls, ['onClose', 'didClose']);
    });

    test('it adds class to body to disable scroll', async function (assert) {
      const disableTransitions = cell(true);
      const isOpen = cell(true);

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      assert.dom(document.body).hasStyle({ overflow: 'hidden' });
    });

    test('it does not add class to body when renderInPlace', async function (assert) {
      const isOpen = cell(true);
      const renderInPlace = cell(true);
      const disableTransitions = cell(true);

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @renderInPlace={{renderInPlace.current}}
            @disableTransitions={{disableTransitions.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      assert.dom(document.body).doesNotHaveStyle({ overflow: 'hidden' });
    });

    test('it executes onOpen when overlay is opened', async function (assert) {
      assert.expect(2);

      const isOpen = cell<boolean | undefined>(undefined);
      const onOpen = () => {
        assert.ok(true);
      };

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @onOpen={{onOpen}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );
      isOpen.current = true;
      await settled();
      isOpen.current = false;
      await settled();
      isOpen.current = true;
      await settled();
    });

    test('it manages focusing in content and restoration when focusTrap is disabled', async function (assert) {
      const disableTransitions = cell(true);
      const disableFocusTrap = cell(true);
      const isOpen = cell(false);
      const preventFocusRestore = cell<boolean | undefined>(undefined);

      await render(
        <template>
          <button type="button" data-test-id="some-button">Button</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @disableTransitions={{disableTransitions.current}}
            @disableFocusTrap={{disableFocusTrap.current}}
            @preventFocusRestore={{preventFocusRestore.current}}
            data-test-id="overlay"
          >
            My Content
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      (find('[data-test-id="some-button"]') as HTMLButtonElement).focus();
      isOpen.current = true;
      await settled();
      assert.dom('[data-test-id="overlay"]').exists();

      assert
        .dom(document.activeElement)
        .hasAttribute(
          'data-test-id',
          'overlay',
          'should have focused in the overlay'
        );

      isOpen.current = false;
      await settled();
      assert.dom('[data-test-id="overlay"]').doesNotExist();

      assert
        .dom(document.activeElement)
        .hasAttribute(
          'data-test-id',
          'some-button',
          'should have restored the focus'
        );

      // Test when preventFocusRestore is true
      // *************************************

      preventFocusRestore.current = true;
      isOpen.current = true;
      await settled();
      assert
        .dom(document.activeElement)
        .hasAttribute(
          'data-test-id',
          'overlay',
          'should have focused in the overlay'
        );

      isOpen.current = false;
      await settled();
      assert.dom('[data-test-id="overlay"]').doesNotExist();

      assert
        .dom(document.activeElement)
        .doesNotHaveAttribute(
          'data-test-id',
          'should have not restored the focus'
        );
    });

    test('nested overlays keep the body scroll locked until the last one closes', async function (assert) {
      const outerIsOpen = cell(false);
      const innerIsOpen = cell(false);

      await render(
        <template>
          <Overlay
            @isOpen={{outerIsOpen.current}}
            @disableTransitions={{true}}
            data-test-id="outer"
          >
            Outer Content
            <button type="button">Outer focusable</button>

            <Overlay
              @isOpen={{innerIsOpen.current}}
              @disableTransitions={{true}}
              data-test-id="inner"
            >
              Inner Content
              <button type="button">Inner focusable</button>
            </Overlay>
          </Overlay>
        </template>
      );

      outerIsOpen.current = true;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'the outer overlay locks the body scroll'
      );

      innerIsOpen.current = true;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'the nested overlay keeps the body scroll locked'
      );

      innerIsOpen.current = false;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'closing the nested overlay does not unlock the still open outer overlay'
      );

      outerIsOpen.current = false;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        '',
        'closing the last overlay releases the body scroll'
      );
    });

    test('it restores a pre-existing inline body overflow instead of blanking it', async function (assert) {
      document.body.style.overflow = 'scroll';

      try {
        const isOpen = cell(false);

        await render(
          <template>
            <Overlay
              @isOpen={{isOpen.current}}
              @disableTransitions={{true}}
              data-test-id="overlay"
            >
              My Content
              <button type="button">Something focusable</button>
            </Overlay>
          </template>
        );

        isOpen.current = true;
        await settled();
        assert.strictEqual(document.body.style.overflow, 'hidden');

        isOpen.current = false;
        await settled();
        assert.strictEqual(
          document.body.style.overflow,
          'scroll',
          'the value the app had set inline is restored'
        );
      } finally {
        document.body.style.overflow = '';
      }
    });

    test('when @blockScroll={{false}} it neither locks the body nor affects other overlays', async function (assert) {
      const lockingIsOpen = cell(false);
      const nonBlockingIsOpen = cell(false);

      await render(
        <template>
          <Overlay
            @isOpen={{nonBlockingIsOpen.current}}
            @blockScroll={{false}}
            @disableTransitions={{true}}
            data-test-id="non-blocking"
          >
            Non Blocking
            <button type="button">Something focusable</button>
          </Overlay>

          <Overlay
            @isOpen={{lockingIsOpen.current}}
            @disableTransitions={{true}}
            data-test-id="locking"
          >
            Locking
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      nonBlockingIsOpen.current = true;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        '',
        '@blockScroll={{false}} does not lock the body'
      );

      nonBlockingIsOpen.current = false;
      await settled();

      lockingIsOpen.current = true;
      await settled();
      assert.strictEqual(document.body.style.overflow, 'hidden');

      // Open and close a non-locking overlay while the locking one is still
      // open: it must not participate in the reference count.
      nonBlockingIsOpen.current = true;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'still locked while the non-blocking overlay is open'
      );

      nonBlockingIsOpen.current = false;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'closing the non-blocking overlay does not release the lock'
      );

      lockingIsOpen.current = false;
      await settled();
      assert.strictEqual(document.body.style.overflow, '');
    });

    test('when @renderInPlace={{true}} it neither locks the body nor affects other overlays', async function (assert) {
      const lockingIsOpen = cell(false);
      const inPlaceIsOpen = cell(false);

      await render(
        <template>
          <Overlay
            @isOpen={{inPlaceIsOpen.current}}
            @renderInPlace={{true}}
            @disableTransitions={{true}}
            data-test-id="in-place"
          >
            In Place
            <button type="button">Something focusable</button>
          </Overlay>

          <Overlay
            @isOpen={{lockingIsOpen.current}}
            @disableTransitions={{true}}
            data-test-id="locking"
          >
            Locking
            <button type="button">Something focusable</button>
          </Overlay>
        </template>
      );

      inPlaceIsOpen.current = true;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        '',
        '@renderInPlace={{true}} does not lock the body'
      );

      lockingIsOpen.current = true;
      await settled();
      assert.strictEqual(document.body.style.overflow, 'hidden');

      inPlaceIsOpen.current = false;
      await settled();
      assert.strictEqual(
        document.body.style.overflow,
        'hidden',
        'tearing down the in-place overlay does not release the lock'
      );

      lockingIsOpen.current = false;
      await settled();
      assert.strictEqual(document.body.style.overflow, '');
    });

    test('it closes on an outside click even while a nested portal is open', async function (assert) {
      const isOpen = cell(true);
      const isNestedOpen = cell(true);
      const onClose = () => {
        isOpen.current = false;
      };
      const onNestedClose = () => {
        isNestedOpen.current = false;
      };

      await render(
        <template>
          <div id="outside-target">outside</div>

          <Overlay
            @isOpen={{isOpen.current}}
            @onClose={{onClose}}
            @disableTransitions={{true}}
            @disableFocusTrap={{true}}
          >
            <div data-test-id="outer-content">
              outer
              <Overlay
                @isOpen={{isNestedOpen.current}}
                @onClose={{onNestedClose}}
                @disableTransitions={{true}}
                @disableFocusTrap={{true}}
              >
                <div data-test-id="inner-content">inner</div>
              </Overlay>
            </div>
          </Overlay>
        </template>
      );

      assert.dom('[data-test-id="outer-content"]').exists('outer is open');
      assert.dom('[data-test-id="inner-content"]').exists('inner is open');

      // A click inside the nested portal must NOT close the outer overlay.
      await click('[data-test-id="inner-content"]');

      assert.true(
        isOpen.current,
        'a click inside the nested portal keeps outer open'
      );

      // A click genuinely outside everything MUST close the outer overlay, even
      // though a nested portal exists.
      await click('#outside-target');

      assert.false(
        isOpen.current,
        'a click outside closes outer despite the nested portal'
      );
    });
    test('a press inside a nested portal keeps the focus trap active', async function (assert) {
      // A Select inside a Drawer: the list renders in a portal nested in the
      // Drawer's portal, outside its focus-trap container. Pressing an option
      // counted as a click outside the trap, which deactivated it and sent the
      // focus back to where it was before the Drawer opened.
      const isOpen = cell(false);

      await render(
        <template>
          <button type="button" data-test-id="opener">Open</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @disableTransitions={{true}}
            @backdrop="none"
          >
            <input data-test-id="filter" />
            <Overlay
              @isOpen={{true}}
              @disableTransitions={{true}}
              @disableFocusTrap={{true}}
              @preventAutoFocus={{true}}
              @backdrop="none"
            >
              <div data-test-id="option">An option</div>
            </Overlay>
          </Overlay>
        </template>
      );

      await focus('[data-test-id="opener"]');
      isOpen.current = true;
      await settled();
      await focus('[data-test-id="filter"]');
      await triggerEvent('[data-test-id="option"]', 'mousedown');
      await new Promise((resolve) => setTimeout(resolve, 50));
      await settled();

      assert
        .dom('[data-test-id="filter"]')
        .isFocused('the filter input keeps the focus');
    });
    test('a field in a nested portal opened later takes the focus, and the trap holds', async function (assert) {
      // A Popover with a field, opened from inside a Drawer after the Drawer:
      // the trap has to learn about the new portal, and then neither give up
      // nor pull the focus back out of the field.
      const isOpen = cell(false);
      const isNestedOpen = cell(false);

      await render(
        <template>
          <button type="button" data-test-id="opener">Open</button>
          <Overlay
            @isOpen={{isOpen.current}}
            @disableTransitions={{true}}
            @backdrop="none"
          >
            <button type="button" data-test-id="inside">Inside</button>
            <Overlay
              @isOpen={{isNestedOpen.current}}
              @disableTransitions={{true}}
              @disableFocusTrap={{true}}
              @preventAutoFocus={{true}}
              @backdrop="none"
            >
              <input data-test-id="nested-field" />
            </Overlay>
          </Overlay>
        </template>
      );

      await focus('[data-test-id="opener"]');
      isOpen.current = true;
      await settled();
      isNestedOpen.current = true;
      await settled();

      await triggerEvent('[data-test-id="nested-field"]', 'mousedown');
      await focus('[data-test-id="nested-field"]');
      await new Promise((resolve) => setTimeout(resolve, 50));
      await settled();

      assert
        .dom('[data-test-id="nested-field"]')
        .isFocused('the field in the nested portal keeps the focus');

      await focus('[data-test-id="opener"]');
      assert
        .dom('[data-test-id="nested-field"]')
        .isFocused('the trap is still active and holds the focus inside');
    });
    test('Tab reaches an open nested overlay after the content', async function (assert) {
      // The nested portal is part of the trap, so Tab from the last element
      // of the content moves on to the nested overlay (its content element is
      // tabbable) instead of wrapping around.
      await render(
        <template>
          <Overlay
            @isOpen={{true}}
            @disableTransitions={{true}}
            @backdrop="none"
          >
            <button type="button" data-test-id="inside">Inside</button>
            <Overlay
              @isOpen={{true}}
              @disableTransitions={{true}}
              @disableFocusTrap={{true}}
              @preventAutoFocus={{true}}
              @backdrop="none"
              data-test-id="nested-overlay"
            >
              <button type="button">Nested</button>
            </Overlay>
          </Overlay>
        </template>
      );

      await focus('[data-test-id="inside"]');
      await triggerKeyEvent('[data-test-id="inside"]', 'keydown', 'Tab');

      assert.dom('[data-test-id="nested-overlay"]').isFocused();
    });

    test('a field in the dropdown wormhole can take the focus', async function (assert) {
      // A press there isn't an outside click, but unlike a toast press it
      // still has to drop the focus trap, or the trap pulls the focus back.
      await render(
        <template>
          <Overlay @isOpen={{true}} @disableTransitions={{true}}>
            <input data-test-id="field" />
          </Overlay>
          <div id="ember-basic-dropdown-wormhole"><input
              data-test-id="wormhole-input"
            /></div>
        </template>
      );
      await focus('[data-test-id="field"]');
      await click('[data-test-id="wormhole-input"]');
      await new Promise((resolve) => setTimeout(resolve, 50));
      await settled();
      assert.dom('[data-test-id="wormhole-input"]').isFocused();
    });

    module('a press on a notification', function (hooks) {
      // The notifications container renders as a sibling of the overlay's
      // portal, so every press on a toast is "outside" the overlay. A toast
      // is not part of the page behind the overlay, though: dismissing one,
      // or pressing its action, must leave the overlay open. Only toasts with
      // `role="alert"` (warning, danger) used to be ignored; the default
      // statuses render `role="status"` and closed the overlay.
      let notifications: NotificationsService;

      hooks.beforeEach(function () {
        notifications = this.owner.lookup(
          'service:notifications'
        ) as NotificationsService;
      });

      hooks.afterEach(function () {
        notifications.removeAll();
      });

      async function renderOverlay(onClose: () => void): Promise<void> {
        await render(
          <template>
            <Overlay
              @isOpen={{true}}
              @onClose={{onClose}}
              @disableTransitions={{true}}
              data-test-id="overlay"
            >
              <button type="button">Something focusable</button>
            </Overlay>
            <NotificationsContainer />
          </template>
        );
      }

      for (const status of [
        undefined,
        'neutral',
        'primary',
        'success',
        'warning',
        'danger'
      ] as const) {
        test(`closing a ${status ?? 'default'} toast keeps the overlay open`, async function (assert) {
          const onClose = sinon.spy();
          await renderOverlay(onClose);

          notifications.add('Please verify your email address.', {
            status,
            preserve: true
          });
          await settled();

          await click(
            '[data-component="notification-card"] [data-part="close-button"]'
          );

          assert.strictEqual(onClose.callCount, 0, 'onClose is not called');
          assert.dom('[data-test-id="overlay"]').exists();
          assert
            .dom('[data-component="notification-card"]')
            .doesNotExist('the toast is dismissed');
        });
      }

      test('pressing a toast action keeps the overlay open', async function (assert) {
        const onClose = sinon.spy();
        const onAction = sinon.spy();
        await renderOverlay(onClose);

        notifications.add('Please verify your email address.', {
          customActions: [{ label: 'Resend verification', onClick: onAction }],
          preserve: true
        });
        await settled();

        await click('[data-part="custom-action-button"]');

        assert.strictEqual(onAction.callCount, 1, 'the action runs');
        assert.strictEqual(onClose.callCount, 0, 'onClose is not called');
        assert.dom('[data-test-id="overlay"]').exists();
      });

      test('a press on the card itself keeps the overlay open', async function (assert) {
        const onClose = sinon.spy();
        await renderOverlay(onClose);

        notifications.add('Saved', { preserve: true });
        await settled();

        await click('[data-component="notification-card"]');

        assert.strictEqual(onClose.callCount, 0, 'onClose is not called');
      });

      test('a press on a toast keeps the focus trap active', async function (assert) {
        // The trap deactivates on an outside press and sends the focus back to
        // where it was before the overlay opened, behind the overlay. A toast
        // press must not do that either.
        const isOpen = cell(false);
        await render(
          <template>
            <button type="button" data-test-id="opener">Open</button>
            <Overlay @isOpen={{isOpen.current}} @disableTransitions={{true}}>
              <input data-test-id="field" />
            </Overlay>
            <NotificationsContainer />
          </template>
        );
        notifications.add('Saved', { preserve: true });

        await focus('[data-test-id="opener"]');
        isOpen.current = true;
        await settled();
        await focus('[data-test-id="field"]');
        await triggerEvent(
          '[data-component="notification-card"] [data-part="close-button"]',
          'mousedown'
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
        await settled();

        assert
          .dom('[data-test-id="field"]')
          .isFocused('the field keeps the focus');
      });

      test('a press outside both still closes the overlay', async function (assert) {
        const onClose = sinon.spy();
        await render(
          <template>
            <div id="outside-target">outside</div>
            <Overlay
              @isOpen={{true}}
              @onClose={{onClose}}
              @disableTransitions={{true}}
            >
              <button type="button">Something focusable</button>
            </Overlay>
            <NotificationsContainer />
          </template>
        );
        notifications.add('Saved', { preserve: true });
        await settled();

        await click('#outside-target');

        assert.strictEqual(onClose.callCount, 1, 'onClose is called');
      });
    });
  }
);
