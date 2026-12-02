import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import {
  render,
  find,
  click,
  settled,
  waitFor,
  triggerKeyEvent
} from '@ember/test-helpers';
import { cell } from 'ember-resources';
import { hash } from '@ember/helper';
import { tv } from 'tailwind-variants';
import { AppLayout, AppLayoutState, AsideToggle } from 'frontile';
import { setPrefersReducedMotion } from 'frontile/test-support';
import {
  mockMatchMedia,
  type MatchMediaMock
} from 'test-app/tests/helpers/match-media';
import { useCustomStyles } from 'test-app/tests/helpers/scoped-styles';

const MOBILE = 500;
const TABLET = 900;
const DESKTOP = 1200;

/** Waits out the column's enter animation, so it is measured at rest. */
async function animationsDone(selector: string): Promise<void> {
  await Promise.allSettled(
    find(selector)!
      .getAnimations()
      .map((a) => a.finished)
  );
}

function width(selector: string): number {
  return find(selector)!.getBoundingClientRect().width;
}

module('Integration | Component | Aside | frontile/layout', function (hooks) {
  setupRenderingTest(hooks);

  let media: MatchMediaMock | undefined;

  hooks.afterEach(function () {
    media?.restore();
    media = undefined;
  });

  test('renders in flow beside Main from lg up and narrows it', async function (assert) {
    media = mockMatchMedia(DESKTOP);
    const state = new AppLayoutState();
    await render(
      <template>
        <AppLayout @state={{state}} as |layout|>
          <layout.Navbar>Nav</layout.Navbar>
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details here</layout.Aside>
        </AppLayout>
      </template>
    );

    assert.dom('[data-part="aside"]').doesNotExist('closed: nothing rendered');
    const closedWidth = width('main');

    state.asideOpen = true;
    await settled();
    await animationsDone('[data-part="aside"]');

    assert.dom('[data-part="aside"]').exists({ count: 1 });
    assert.dom('[role="dialog"]').doesNotExist('no drawer at lg and up');
    const aside = find('[data-part="aside"]')!.getBoundingClientRect();
    const main = find('main')!.getBoundingClientRect();
    assert.true(
      aside.left >= main.right - 0.5,
      'aside is beside Main, after it'
    );
    assert.true(main.width < closedWidth - 100, 'Main narrows when it opens');
    assert.true(
      aside.right <=
        find('[data-part="main-card"]')!.getBoundingClientRect().right + 0.5,
      'inside the card'
    );
  });

  test('below lg it renders in a right Drawer, once', async function (assert) {
    media = mockMatchMedia(TABLET);
    const state = new AppLayoutState({ asideOpen: true });
    await render(
      <template>
        <AppLayout @state={{state}} as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside><span id="payload">Details</span></layout.Aside>
        </AppLayout>
      </template>
    );

    assert.dom('[role="dialog"]').exists({ count: 1 });
    assert.dom('[data-part="aside"]').doesNotExist('no inline copy');
    assert.dom('#payload').exists({ count: 1 }, 'content rendered once');
    const names = [...find('[role="dialog"]')!.classList];
    assert.true(
      names.some((n) => n.includes('right')) &&
        !names.some((n) => n.includes('left')),
      'placed right'
    );
    assert.dom('[role="dialog"] aside').exists({ count: 1 });
  });

  // The aside sits opposite the sidebar, so its drawer slides in from that
  // side too: the start (left) edge with sidebarSide=end, mirrored in RTL.
  for (const [side, dir, expected] of [
    ['start', 'ltr', 'right'],
    ['end', 'ltr', 'left'],
    ['start', 'rtl', 'left'],
    ['end', 'rtl', 'right']
  ] as const) {
    test(`below lg the drawer opens from the ${expected} with sidebarSide=${side} in ${dir}`, async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <div dir={{dir}}>
            <AppLayout @state={{state}} @sidebarSide={{side}} as |layout|>
              <layout.Main>Content</layout.Main>
              <layout.Aside>Details</layout.Aside>
            </AppLayout>
          </div>
        </template>
      );
      const other = expected === 'left' ? 'right' : 'left';
      const names = [...find('[role="dialog"]')!.classList];
      assert.true(
        names.some((n) => n.includes(expected)) &&
          !names.some((n) => n.includes(other)),
        `placed ${expected}`
      );
    });
  }

  test('narrowing below lg closes an open aside instead of popping a drawer', async function (assert) {
    media = mockMatchMedia(DESKTOP);
    const changes: boolean[] = [];
    const onChange = (value: boolean) => changes.push(value);
    await render(
      <template>
        <AppLayout
          @defaultAsideOpen={{true}}
          @onAsideOpenChange={{onChange}}
          as |layout|
        >
          <layout.Navbar><layout.AsideToggle /></layout.Navbar>
          <layout.Main>Content</layout.Main>
          <layout.Aside><span class="payload">Details</span></layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('[data-part="aside"]').exists();

    media.setWidth(MOBILE);
    await settled();
    assert.dom('[data-part="aside"]').doesNotExist();
    assert.dom('[role="dialog"]').doesNotExist('no drawer opens by itself');
    assert
      .dom('[data-component="app-layout"]')
      .hasAttribute('data-aside-open', 'false');
    assert.deepEqual(changes, [false]);

    await click('[data-part="aside-toggle"]');
    assert
      .dom('[role="dialog"] .payload')
      .exists({ count: 1 }, 'the toggle still opens the drawer below lg');

    await triggerKeyEvent('[role="dialog"]', 'keydown', 'Escape');
    media.setWidth(DESKTOP);
    await settled();
    assert
      .dom('[data-part="aside"]')
      .doesNotExist('stays closed when widening');
    await click('[data-part="aside-toggle"]');
    assert.dom('[data-part="aside"] .payload').exists({ count: 1 });
    assert.dom('[role="dialog"]').doesNotExist();
  });

  test('the aside breakpoint is lg whatever @breakpoint is', async function (assert) {
    media = mockMatchMedia(800);
    const state = new AppLayoutState({ asideOpen: true });
    await render(
      <template>
        <AppLayout @state={{state}} @breakpoint="sm" as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details</layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('[role="dialog"] aside').exists('800px is below lg');
  });

  test('AsideToggle toggles asideOpen with aria-expanded', async function (assert) {
    media = mockMatchMedia(DESKTOP);
    await render(
      <template>
        <AppLayout as |layout|>
          <layout.Navbar>
            <layout.AsideToggle />
          </layout.Navbar>
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details</layout.Aside>
        </AppLayout>
      </template>
    );

    const toggle = '[data-part="aside-toggle"]';
    assert.dom(toggle).hasAria('label', 'Toggle details');
    assert.dom(toggle).hasAria('expanded', 'false');
    await click(toggle);
    assert.dom(toggle).hasAria('expanded', 'true');
    assert
      .dom('[data-component="app-layout"]')
      .hasAttribute('data-aside-open', 'true');
    assert.dom('[data-part="aside"]').exists();
    assert
      .dom(toggle)
      .hasAttribute('aria-controls', find('[data-part="aside"]')!.id);
    await click(toggle);
    assert.dom(toggle).hasAria('expanded', 'false');
    assert.dom('[data-part="aside"]').doesNotExist();
  });

  test('has the aside landmark, named by @label (default Details)', async function (assert) {
    media = mockMatchMedia(DESKTOP);
    await render(
      <template>
        <AppLayout @defaultAsideOpen={{true}} as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details</layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('aside').hasAria('label', 'Details');

    await render(
      <template>
        <AppLayout @defaultAsideOpen={{true}} as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside @label="Filters">Details</layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('aside').hasAria('label', 'Filters');
  });

  test('below lg @defaultAsideOpen does not open the drawer on load', async function (assert) {
    media = mockMatchMedia(MOBILE);
    await render(
      <template>
        <AppLayout @defaultAsideOpen={{true}} as |layout|>
          <layout.Navbar><layout.AsideToggle /></layout.Navbar>
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details</layout.Aside>
        </AppLayout>
      </template>
    );
    assert
      .dom('[role="dialog"]', document.body)
      .doesNotExist('no modal drawer opens by itself');
    assert.dom('[data-part="aside-toggle"]').hasAria('expanded', 'false');
  });

  test('the drawer has an aside landmark and a name', async function (assert) {
    media = mockMatchMedia(MOBILE);
    const state = new AppLayoutState({ asideOpen: true });
    await render(
      <template>
        <AppLayout @state={{state}} as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside @label="Filters">Details</layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('[role="dialog"]').hasAria('label', 'Filters');
    assert.dom('[role="dialog"] aside').hasAria('label', 'Filters');
  });

  test('closing the drawer with Escape sets asideOpen false', async function (assert) {
    media = mockMatchMedia(MOBILE);
    const state = new AppLayoutState({ asideOpen: true });
    await render(
      <template>
        <AppLayout @state={{state}} as |layout|>
          <layout.Main>Content</layout.Main>
          <layout.Aside><button type="button" id="in">x</button></layout.Aside>
        </AppLayout>
      </template>
    );
    assert.dom('[role="dialog"]').exists();
    await triggerKeyEvent('#in', 'keydown', 'Escape');

    assert.false(state.asideOpen);
    assert.dom('[role="dialog"]').doesNotExist();
  });

  module('backdrop', function (hooks) {
    // A marker class to click; the shipped backdrop has no selector of its own.
    useCustomStyles(hooks, {
      backdrop: tv({ base: 'overlay__backdrop' }) as never
    });

    test('closing the drawer by its backdrop sets asideOpen false', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      await click('.overlay__backdrop');
      assert.false(state.asideOpen);
    });
  });

  test('the drawer toggle returns focus to AsideToggle on close', async function (assert) {
    media = mockMatchMedia(MOBILE);
    await render(
      <template>
        <AppLayout as |layout|>
          <layout.Navbar>
            <layout.AsideToggle class="lg:inline-flex" />
          </layout.Navbar>
          <layout.Main>Content</layout.Main>
          <layout.Aside><button type="button" id="in">x</button></layout.Aside>
        </AppLayout>
      </template>
    );
    await click('[data-part="aside-toggle"]');
    assert.dom('[role="dialog"]').exists();
    await triggerKeyEvent('#in', 'keydown', 'Escape');

    assert.dom('[data-part="aside-toggle"]').isFocused();
  });

  test('sidebarSide=end keeps the aside on the opposite (start) side', async function (assert) {
    media = mockMatchMedia(DESKTOP);
    await render(
      <template>
        <AppLayout @sidebarSide="end" @defaultAsideOpen={{true}} as |layout|>
          <layout.Navbar>Nav</layout.Navbar>
          <layout.Sidebar />
          <layout.Main>Content</layout.Main>
          <layout.Aside>Details</layout.Aside>
        </AppLayout>
      </template>
    );
    const aside = find('[data-part="aside"]')!.getBoundingClientRect();
    const main = find('main')!.getBoundingClientRect();
    const sidebar = find('[data-part="sidebar"]')!.getBoundingClientRect();
    const card = find('[data-part="main-card"]')!.getBoundingClientRect();
    assert.true(aside.right <= main.left + 0.5, 'aside before Main');
    assert.true(main.right <= sidebar.left + 0.5, 'sidebar after Main');
    assert.true(aside.left >= card.left - 0.5, 'aside inside the card');
    const header = find('header')!.getBoundingClientRect();
    assert.true(header.left <= aside.left + 0.5, 'navbar spans over the aside');
    assert.true(
      header.right <= sidebar.left + 0.5,
      'navbar stops at the sidebar'
    );
  });

  test('AsideToggle renders nothing in a layout with no Aside', async function (assert) {
    await render(
      <template>
        <AppLayout as |layout|>
          <layout.Navbar><layout.AsideToggle /></layout.Navbar>
          <layout.Main>Content</layout.Main>
        </AppLayout>
      </template>
    );

    assert.dom('[data-part="aside-toggle"]').doesNotExist();
  });

  test('AsideToggle follows the Aside as it comes and goes', async function (assert) {
    const shown = cell(true);
    await render(
      <template>
        <AppLayout as |layout|>
          <layout.Navbar><layout.AsideToggle /></layout.Navbar>
          <layout.Main>Content</layout.Main>
          {{#if shown.current}}
            <layout.Aside>Details</layout.Aside>
          {{/if}}
        </AppLayout>
      </template>
    );

    assert.dom('[data-part="aside-toggle"]').exists('shown with an Aside');

    shown.current = false;
    await settled();
    assert.dom('[data-part="aside-toggle"]').doesNotExist('gone without one');

    shown.current = true;
    await settled();
    assert.dom('[data-part="aside-toggle"]').exists('back with it');
  });

  module('drawer placement', function () {
    test('opens from the bottom on phones, below the layout breakpoint', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--vertical-full');
    });

    test('opens from the side between the breakpoint and lg', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--horizontal-xs');
    });

    test('@drawerPlacement overrides it either way', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside @drawerPlacement="side">Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--horizontal-xs');
    });

    test('@drawerPlacement="bottom" holds between the breakpoint and lg', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside @drawerPlacement="bottom">Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--vertical-full');
    });
  });

  module('drawer options', function () {
    function dialog(): HTMLElement {
      return find('[role="dialog"]') as HTMLElement;
    }

    // The `full` cap is `calc(100% - 1rem)` of the drawer's containing block.
    function cap(): number {
      return (dialog().offsetParent as HTMLElement).clientHeight - 16;
    }

    test('the drawer shows its own close button by default', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[data-part="close-button"]').exists({ count: 1 });
    });

    test('@drawerArgs allowCloseButton=false removes it, on either placement', async function (assert) {
      const state = new AppLayoutState({ asideOpen: true });
      for (const width of [TABLET, MOBILE]) {
        media?.restore();
        media = mockMatchMedia(width);
        await render(
          <template>
            <AppLayout @state={{state}} as |layout|>
              <layout.Main>Content</layout.Main>
              <layout.Aside
                @drawerArgs={{hash allowCloseButton=false}}
              >Details</layout.Aside>
            </AppLayout>
          </template>
        );
        assert.dom('[role="dialog"]').exists();
        assert.dom('[data-part="close-button"]').doesNotExist(`${width}px`);
      }
    });

    test('closeButtonSize reaches the drawer close button', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      const defaultClass = find('[data-part="close-button"]')!.className;

      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside
              @drawerArgs={{hash closeButtonSize="xs"}}
            >Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.notStrictEqual(
        find('[data-part="close-button"]')!.className,
        defaultClass
      );
    });

    test('allowClosing=false removes the close button and Escape does not close', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside @drawerArgs={{hash allowClosing=false}}><button
                type="button"
                id="in"
              >x</button></layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[data-part="close-button"]').doesNotExist();
      await triggerKeyEvent('#in', 'keydown', 'Escape');
      assert.true(state.asideOpen);
    });

    test('variant, classes and a passed size reach the drawer', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      const classes = { base: 'my-drawer-base' };
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside
              @drawerArgs={{hash variant="sectioned" classes=classes size="lg"}}
            >Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('my-drawer-base');
      assert.dom('[role="dialog"]').hasClass('drawer--horizontal-lg');
      assert.dom('[role="dialog"]').doesNotHaveClass('drawer--horizontal-xs');
      assert.dom('[role="dialog"]').hasClass('bg-surface-drawer');
    });

    test('the default variant is flat', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('bg-surface-modal');
    });

    test('drag-to-close can be turned off for the bottom sheet', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[data-part="drag-handle"]').exists();

      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside
              @drawerArgs={{hash allowDragToClose=false}}
            >Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[data-part="drag-handle"]').doesNotExist();
    });

    test('the side drawer keeps the xs size by default', async function (assert) {
      media = mockMatchMedia(TABLET);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--horizontal-xs');
      assert.dom('[role="dialog"]').hasClass('w-full');
    });

    test('a phone sheet defaults to the full cap and is content-sized', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--vertical-full');
      assert.dom('[role="dialog"]').doesNotHaveClass('drawer--vertical-xs');
      assert.dom('[role="dialog"]').hasClass('h-auto');
      assert.dom('[role="dialog"]').doesNotHaveClass('h-full');
    });

    test('a passed size on a phone sheet wins and sizes it as a plain Drawer', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside @drawerArgs={{hash size="sm"}}>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[role="dialog"]').hasClass('drawer--vertical-sm');
      assert.dom('[role="dialog"]').hasClass('h-full');
      assert.dom('[role="dialog"]').doesNotHaveClass('h-auto');
    });

    test('short content makes the sheet shorter than the cap', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.true(cap() > 200, `cap resolves (${cap()})`);
      assert.true(
        dialog().offsetHeight < cap() / 2,
        `short sheet ${dialog().offsetHeight} is well under the cap ${cap()}`
      );
    });

    test('long content reaches the cap, scrolls, and keeps the footer in view', async function (assert) {
      media = mockMatchMedia(MOBILE);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside>
              <div id="cart" class="flex min-h-0 flex-1 flex-col">
                <div id="cart-header">Cart</div>
                <div id="cart-body" class="min-h-0 flex-1 overflow-y-auto"><div
                    style="height: 3000px"
                  >Lines</div></div>
                <div id="cart-footer">Checkout</div>
              </div>
            </layout.Aside>
          </AppLayout>
        </template>
      );
      assert.true(
        Math.abs(dialog().offsetHeight - cap()) <= 1,
        `sheet ${dialog().offsetHeight} reaches the cap ${cap()}`
      );
      const body = find('#cart-body') as HTMLElement;
      assert.true(body.scrollHeight > body.clientHeight, 'the body scrolls');
      const sheet = dialog().getBoundingClientRect();
      const footer = find('#cart-footer')!.getBoundingClientRect();
      assert.true(
        footer.bottom <= sheet.bottom + 0.5 && footer.height > 0,
        'the footer stays inside the sheet'
      );
    });
  });

  module('column motion', function (hooks) {
    // A real 100ms animation on the column, so the exit has something to wait
    // for whatever stylesheet the test app carries.
    hooks.beforeEach(function () {
      setPrefersReducedMotion(false);
    });
    hooks.afterEach(function () {
      setPrefersReducedMotion(undefined);
    });
    const css = `
      @keyframes test-aside-out { to { opacity: 0; } }
      .test-aside[data-animated="true"][data-state="closed"] {
        animation: test-aside-out 100ms forwards;
      }`;

    test('stays mounted as data-state=closed until the exit ends', async function (assert) {
      media = mockMatchMedia(DESKTOP);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          {{! template-lint-disable no-forbidden-elements }}
          <style>{{css}}</style>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside class="test-aside">Details</layout.Aside>
          </AppLayout>
        </template>
      );
      assert.dom('[data-part="aside"]').hasAttribute('data-state', 'open');

      state.asideOpen = false;
      await waitFor('[data-part="aside"][data-state="closed"]');
      assert.dom('[data-part="aside"]').exists('still mounted while exiting');

      await settled();
      assert.dom('[data-part="aside"]').doesNotExist('gone once it ends');
    });

    test('reopening during the exit keeps it', async function (assert) {
      media = mockMatchMedia(DESKTOP);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          {{! template-lint-disable no-forbidden-elements }}
          <style>{{css}}</style>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside class="test-aside">Details</layout.Aside>
          </AppLayout>
        </template>
      );
      state.asideOpen = false;
      await waitFor('[data-part="aside"][data-state="closed"]');
      state.asideOpen = true;
      await settled();
      assert.dom('[data-part="aside"]').hasAttribute('data-state', 'open');
    });

    test('@animated={{false}} removes it at once', async function (assert) {
      media = mockMatchMedia(DESKTOP);
      const state = new AppLayoutState({ asideOpen: true });
      await render(
        <template>
          {{! template-lint-disable no-forbidden-elements }}
          <style>{{css}}</style>
          <AppLayout @state={{state}} as |layout|>
            <layout.Main>Content</layout.Main>
            <layout.Aside
              class="test-aside"
              @animated={{false}}
            >Details</layout.Aside>
          </AppLayout>
        </template>
      );
      state.asideOpen = false;
      await settled();
      assert.dom('[data-part="aside"]').doesNotExist();
    });

    test('reduced motion removes it at once', async function (assert) {
      media = mockMatchMedia(DESKTOP);
      setPrefersReducedMotion(true);
      try {
        const state = new AppLayoutState({ asideOpen: true });
        await render(
          <template>
            {{! template-lint-disable no-forbidden-elements }}
            <style>{{css}}</style>
            <AppLayout @state={{state}} as |layout|>
              <layout.Main>Content</layout.Main>
              <layout.Aside class="test-aside">Details</layout.Aside>
            </AppLayout>
          </template>
        );
        state.asideOpen = false;
        await settled();
        assert.dom('[data-part="aside"]').doesNotExist();
      } finally {
        setPrefersReducedMotion(undefined);
      }
    });
  });

  test('a standalone AsideToggle still renders', async function (assert) {
    const state = new AppLayoutState();
    await render(<template><AsideToggle @state={{state}} /></template>);

    assert.dom('[data-part="aside-toggle"]').exists();
  });
});
