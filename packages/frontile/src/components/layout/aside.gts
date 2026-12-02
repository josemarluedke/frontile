import Component from '@glimmer/component';
import { cached, tracked } from '@glimmer/tracking';
import { guidFor } from '@ember/object/internals';
import { service } from '@ember/service';
import { registerDestructor } from '@ember/destroyable';
import { waitForPromise } from '@ember/test-waiters';
import { modifier } from 'ember-modifier';
import { useStyles } from '@frontile/theme';
import Drawer, { type DrawerArgs } from '../overlays/drawer';
import { prefersReducedMotion } from '../../utils/prefers-reduced-motion';
import { AppLayoutState } from './app-layout-state';
import { layoutVariants, type AppLayoutContext } from './context';
import type { AppLayoutVariants } from '@frontile/theme';
import type FrontileLayoutRegionsService from '../../services/frontile-layout-regions';
import type Owner from '@ember/owner';

/** The `Drawer` options an `Aside` lets its consumer set. */
type AsideDrawerArgs = Omit<
  DrawerArgs,
  'isOpen' | 'onOpen' | 'onClose' | 'didClose' | 'placement'
>;

interface AsideArgs {
  /**
   * The accessible name of the `aside` landmark, also the name of the drawer
   * below `lg`.
   *
   * @defaultValue 'Details'
   */
  label?: string;

  /**
   * The layout variant, `inset` or `attached`. Only used when the aside is
   * rendered outside an `AppLayout`; inside one it follows the layout.
   *
   * @defaultValue 'attached'
   */
  variant?: AppLayoutVariants['variant'];

  /**
   * The state that drives it. Only used when the aside is rendered outside
   * an `AppLayout`; inside one it follows the layout's state.
   */
  state?: AppLayoutState;

  /**
   * Fill the aside from `<InLayoutRegion @name="…">` with this name, from
   * any template including a route template, instead of from its own block.
   * While nothing fills it, the aside and `AsideToggle` render nothing.
   * Region names are global to the app. Read once.
   */
  region?: string;

  /**
   * Where the drawer opens from below `lg`. `side` is the side the aside sits
   * on; `bottom` is a sheet from the bottom edge. Without it the drawer is a
   * `bottom` sheet on phones, below the layout's `@breakpoint` (where
   * `BottomNav` shows), and a `side` drawer between that and `lg`. Has no
   * effect from `lg` up, where the aside is a column.
   */
  drawerPlacement?: 'side' | 'bottom';

  /**
   * Options for the `Drawer` the aside renders below `lg`: `size`,
   * `allowClosing`, `allowCloseButton`, `closeButtonSize`, `variant`,
   * `allowDragToClose`, `classes` and the rest of `Drawer`'s arguments. Set
   * `allowCloseButton` to `false` when the content has its own header and
   * close button. `isOpen`, `onClose`, `didClose`, `onOpen` and `placement`
   * belong to the aside (see `@drawerPlacement`) and cannot be set here. Has
   * no effect from `lg` up, where there is no drawer.
   *
   * Without `size`, a bottom drawer is as tall as its content, up to the full
   * viewport height, and a side drawer is `xs`. With `size`, the drawer is
   * sized as a plain `Drawer` of that size.
   */
  drawerArgs?: AsideDrawerArgs;

  /**
   * Whether the column from `lg` up animates in and out. Set `false` to have
   * it appear and disappear at once. The motion is also off under
   * `prefers-reduced-motion: reduce`. The drawer below `lg` is not affected.
   *
   * @defaultValue true
   */
  animated?: boolean;

  /**
   * Supplied by `AppLayout`. Not part of the public API.
   *
   * @internal
   */
  layout?: AppLayoutContext;
}

interface AsideSignature {
  Args: AsideArgs;
  Blocks: { default: [] };
  Element: HTMLElement;
}

/**
 * A panel beside `Main`, shown while `asideOpen` is true. From `lg` (64rem)
 * up it is an in-flow column that narrows `Main`, kept mounted while it
 * animates out and carrying `data-state` (`open` or `closed`). Below `lg` the
 * same block renders in a `Drawer`: from the bottom on phones (below the
 * layout's `@breakpoint`), from the aside's side otherwise.
 * Open it with `AsideToggle`. Outside an `AppLayout` it needs `@state` and
 * is always inline.
 */
class Aside extends Component<AsideSignature> {
  @service('frontile-layout-regions')
  declare regions: FrontileLayoutRegionsService;

  fallbackState = new AppLayoutState();
  /** `@region`, read once. */
  region: string | undefined;

  constructor(owner: Owner, args: AsideArgs) {
    super(owner, args);
    const unregister = args.layout?.registerAside(this);
    if (unregister) {
      registerDestructor(this, unregister);
    }
    this.region = args.region;
    if (args.region !== undefined) {
      // A drawer with nothing in it closes, so that content coming back
      // never opens a modal by itself. The inline column is only hidden
      // while empty and keeps its open state.
      registerDestructor(
        this,
        this.regions.onEmpty(args.region, () => {
          if (this.inDrawer) {
            this.state.closeAside();
          }
        })
      );
    }
  }

  /**
   * Always true for a block aside; one with `@region` needs a source. Also
   * read by the layout's `hasAside` (`RegisteredAside`).
   */
  get available(): boolean {
    const region = this.region;
    return region === undefined || this.regions.hasContent(region);
  }

  /** Makes the `aside` element the region's target. Nothing without `@region`. */
  registerTarget = modifier((element: HTMLElement) => {
    const region = this.region;
    return region === undefined
      ? undefined
      : this.regions.registerTarget(region, element);
  });

  get state(): AppLayoutState {
    return this.args.layout?.state ?? this.args.state ?? this.fallbackState;
  }

  /**
   * Below `lg` the content moves into the drawer. Only one of the two is
   * rendered, so the block (and any ids in it) exists once.
   */
  get inDrawer(): boolean {
    return this.args.layout?.belowAsideBreakpoint ?? false;
  }

  get label(): string {
    return this.args.label ?? 'Details';
  }

  get id(): string {
    return this.args.layout?.asideId ?? `${guidFor(this)}-aside`;
  }

  /**
   * The aside sits opposite the sidebar: at the end, or at the start with
   * `sidebarSide="end"`. `Drawer` placements are physical, so that side is
   * resolved against the layout's direction.
   */
  get sidePlacement(): 'left' | 'right' {
    const layout = this.args.layout;
    const atStart = layout?.config.sidebarSide === 'end';
    const rtl = layout?.isRtl() ?? false;
    return atStart !== rtl ? 'left' : 'right';
  }

  get placement(): 'left' | 'right' | 'bottom' {
    const mode =
      this.args.drawerPlacement ??
      (this.args.layout?.belowBreakpoint ? 'bottom' : 'side');
    return mode === 'bottom' ? 'bottom' : this.sidePlacement;
  }

  get drawerArgs(): AsideDrawerArgs {
    return this.args.drawerArgs ?? {};
  }

  get drawerVariant(): NonNullable<AsideDrawerArgs['variant']> {
    return this.drawerArgs.variant ?? 'flat';
  }

  /**
   * The drawer's size. A phone sheet defaults to `full`, which with
   * `drawerClasses` makes it content-sized up to the full height; the side
   * drawer defaults to `xs`.
   */
  get drawerSize(): NonNullable<AsideDrawerArgs['size']> {
    return (
      this.drawerArgs.size ?? (this.placement === 'bottom' ? 'full' : 'xs')
    );
  }

  /**
   * With no size passed, a bottom sheet is content-sized: `h-auto` replaces
   * the drawer's `h-full`, and the `full` size is only its `max-height`.
   */
  @cached
  get drawerClasses(): AsideDrawerArgs['classes'] {
    const classes = this.drawerArgs.classes;
    if (this.drawerArgs.size !== undefined || this.placement !== 'bottom') {
      return classes;
    }
    return {
      ...classes,
      base: this.styles.mobileSheet({
        class: [this.args.layout?.classes?.mobileSheet, classes?.base]
      })
    };
  }

  /**
   * Whether the column stays mounted: while open, and while its exit
   * animation runs after it closes.
   */
  @tracked present = false;

  get renderColumn(): boolean {
    return this.isOpen || this.present;
  }

  get animated(): boolean {
    return this.args.animated !== false;
  }

  get dataState(): 'open' | 'closed' {
    return this.isOpen ? 'open' : 'closed';
  }

  #seen = new WeakSet<HTMLElement>();

  /**
   * Keeps the column mounted after `isOpen` goes false until its animations
   * end, then unmounts it. With no motion (`@animated={{false}}`, reduced
   * motion, or nothing animating) it goes at once. A column that is first
   * rendered closed, such as one coming back from the drawer, never
   * animates out. Reopening during the exit cancels it.
   */
  presence = modifier(
    (element: HTMLElement, [open, animated]: [boolean, boolean]) => {
      const first = !this.#seen.has(element);
      this.#seen.add(element);

      if (open) {
        this.present = true;
        return;
      }

      let cancelled = false;
      const finish = (): void => {
        if (!cancelled && !this.isDestroying) {
          this.present = false;
        }
      };

      if (
        first ||
        !animated ||
        prefersReducedMotion() ||
        typeof element.getAnimations !== 'function'
      ) {
        finish();
        return;
      }

      waitForPromise(
        Promise.allSettled(element.getAnimations().map((a) => a.finished))
      ).then(finish, finish);

      return () => {
        cancelled = true;
      };
    }
  );

  closeDrawer = (): void => {
    this.state.closeAside();
  };

  /**
   * Open only while there is something to show. The drawer stays mounted
   * while empty, so emptying it plays the close transition instead of
   * removing it at once.
   */
  get isOpen(): boolean {
    return this.state.asideOpen && this.available;
  }

  /**
   * A drawer closed because it emptied has no toggle to return focus to
   * (`AsideToggle` is hidden too), so focus goes to `Main` instead of the
   * page body.
   */
  didCloseDrawer = (): void => {
    const active = document.activeElement;
    if (this.available || (active && active !== document.body)) {
      return;
    }
    const mainId = this.args.layout?.mainId;
    const main = mainId ? document.getElementById(mainId) : null;
    main?.focus();
  };

  @cached
  get styles() {
    const layout = this.args.layout;
    return useStyles().appLayout({
      ...layoutVariants(layout?.config),
      variant: layout?.config.variant ?? this.args.variant ?? 'attached',
      standalone: !layout
    });
  }

  @cached
  get classNames(): string {
    return this.styles.aside({ class: this.args.layout?.classes?.aside });
  }

  @cached
  get mobileClassNames(): string {
    return this.styles.mobileAside({
      class: this.args.layout?.classes?.mobileAside
    });
  }

  <template>
    {{#if this.inDrawer}}
      <Drawer
        @isOpen={{this.isOpen}}
        @onClose={{this.closeDrawer}}
        @didClose={{this.didCloseDrawer}}
        @placement={{this.placement}}
        @size={{this.drawerSize}}
        @variant={{this.drawerVariant}}
        @classes={{this.drawerClasses}}
        @allowClosing={{this.drawerArgs.allowClosing}}
        @allowCloseButton={{this.drawerArgs.allowCloseButton}}
        @closeButtonSize={{this.drawerArgs.closeButtonSize}}
        @allowDragToClose={{this.drawerArgs.allowDragToClose}}
        @transition={{this.drawerArgs.transition}}
        @transitionDuration={{this.drawerArgs.transitionDuration}}
        @disableTransitions={{this.drawerArgs.disableTransitions}}
        @animateOnMount={{this.drawerArgs.animateOnMount}}
        @backdrop={{this.drawerArgs.backdrop}}
        @backdropTransition={{this.drawerArgs.backdropTransition}}
        @closeOnOutsideClick={{this.drawerArgs.closeOnOutsideClick}}
        @closeOnEscapeKey={{this.drawerArgs.closeOnEscapeKey}}
        @disableFocusTrap={{this.drawerArgs.disableFocusTrap}}
        @focusTrapOptions={{this.drawerArgs.focusTrapOptions}}
        @preventAutoFocus={{this.drawerArgs.preventAutoFocus}}
        @renderInPlace={{this.drawerArgs.renderInPlace}}
        @target={{this.drawerArgs.target}}
        id={{@layout.asideDrawerId}}
        aria-label={{this.label}}
      >
        <aside
          id={{this.id}}
          aria-label={{this.label}}
          data-part="mobile-aside"
          class={{this.mobileClassNames}}
          {{this.registerTarget}}
          ...attributes
        >
          {{#unless this.region}}{{yield}}{{/unless}}
        </aside>
      </Drawer>
    {{else if this.renderColumn}}
      <aside
        id={{this.id}}
        aria-label={{this.label}}
        data-part="aside"
        data-state={{this.dataState}}
        data-animated={{if this.animated "true" "false"}}
        {{this.presence this.isOpen this.animated}}
        class={{this.classNames}}
        {{this.registerTarget}}
        ...attributes
      >
        {{#unless this.region}}{{yield}}{{/unless}}
      </aside>
    {{/if}}
  </template>
}

export {
  Aside,
  type AsideSignature,
  type AsideArgs,
  type AsideDrawerArgs
};
export default Aside;
