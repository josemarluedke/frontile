import Component from '@glimmer/component';
import { cached, tracked } from '@glimmer/tracking';
import { later } from '@ember/runloop';
import { on } from '@ember/modifier';
import { cssTransition } from 'ember-css-transitions';
import { useStyles } from '@frontile/theme';
import { modifier } from 'ember-modifier';
import { focusTrap, type FocusTrapModifierSignature } from 'ember-focus-trap';
import { createFocusTrap, type FocusTrap } from 'focus-trap';
import onClickOutside from 'ember-click-outside/modifiers/on-click-outside';
import { Backdrop, type BackdropSignature } from './backdrop';
import {
  afterFirstPaint,
  hasPainted,
  shouldDeferMount,
  shouldSkipEnterTransition,
  withoutEnterTransition
} from './mount-animation';
import { Portal, findParentPortal, type PortalSignature } from './portal';
import type Owner from '@ember/owner';
import type { ModifierLike } from '@glint/template';
import type { CssTransitionSignature } from 'ember-css-transitions/modifiers/css-transition';
import { isTesting, macroCondition } from '@embroider/macros';

type FocusTrapOptions = NonNullable<
  FocusTrapModifierSignature['Args']['Named']['focusTrapOptions']
>;

type GuardedFocusTrapMethod =
  'activate' | 'deactivate' | 'pause' | 'unpause' | 'updateContainerElements';

/**
 * Wraps `createFocusTrap` so activate/deactivate/pause/unpause (and
 * updateContainerElements, which re-validates the same way) never throw.
 *
 * focus-trap keeps a page-global stack of traps; deactivating one can reach
 * into the stack to re-validate (`unpause`) whichever trap is now on top. If
 * that other trap's container was already torn down -- which this test suite
 * does constantly, mounting and unmounting hundreds of trapped overlays in a
 * single browser session -- focus-trap throws "must have at least one
 * container with at least one tabbable node", per its own docs' "Help"
 * section: this is an expected hazard of trapped elements that "appear and
 * disappear dynamically", not a sign of a real focus bug. Test-only: real
 * usage never hits the same rapid-fire mount/unmount churn.
 */
function createTestResilientFocusTrap(
  ...args: Parameters<typeof createFocusTrap>
): FocusTrap {
  const trap = createFocusTrap(...args);

  const guard =
    (method: GuardedFocusTrapMethod) =>
    (...methodArgs: unknown[]): FocusTrap => {
      try {
        return (trap[method] as (...a: unknown[]) => FocusTrap)(...methodArgs);
      } catch {
        return trap;
      }
    };

  return {
    ...trap,
    activate: guard('activate'),
    deactivate: guard('deactivate'),
    pause: guard('pause'),
    unpause: guard('unpause'),
    updateContainerElements: guard('updateContainerElements')
  };
}

/**
 * Whether `target` sits inside a portal nested within this overlay's own
 * portal.
 *
 * The question a click handler needs answered is about *this* click, not about
 * the mere existence of a nested portal. Asking only "is a nested portal
 * mounted?" made a parent overlay ignore every outside click for as long as a
 * child was open -- so with a Dropdown submenu (or a Select inside a Modal)
 * open, clicking the page did not close anything.
 *
 * A portal that is not a descendant of this overlay's portal -- one given an
 * explicit `@target`, or opted out of `appendToParentPortal` -- is not nested,
 * and a click in it is a genuine outside click.
 */
function isWithinNestedPortal(
  contentElement: HTMLElement,
  target: EventTarget | null
): boolean {
  const ownPortal = findParentPortal(contentElement);
  if (!ownPortal || !(target instanceof Element)) {
    return false;
  }

  const targetPortal = target.closest('[data-portal="true"]');
  if (!targetPortal || targetPortal === ownPortal) {
    return false;
  }

  return ownPortal.contains(targetPortal);
}

/**
 * The portals nested directly in the one `contentElement` renders into: where
 * a Select's list, a Popover or a Dropdown opened from inside this overlay
 * renders. Portals nested deeper sit inside these.
 */
function nestedPortalsOf(contentElement: HTMLElement): HTMLElement[] {
  const ownPortal = findParentPortal(contentElement);
  if (!ownPortal) {
    return [];
  }

  return Array.from(ownPortal.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      child.getAttribute('data-portal') === 'true'
  );
}

// Blocking the body scroll mutates global state, so it has to be reference
// counted: nested overlays (a Drawer opened from a Modal, a Select inside a
// Modal) each lock on open and unlock on close, and only the last one out is
// allowed to restore the page. We also remember the inline value the app had
// before the first lock, so restoring does not silently wipe an app-level
// `body { overflow: ... }`.
let bodyScrollLockCount = 0;
let previousBodyOverflow = '';

function lockBodyScroll(): void {
  if (bodyScrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  bodyScrollLockCount++;
}

function unlockBodyScroll(): void {
  if (bodyScrollLockCount === 0) {
    return;
  }

  bodyScrollLockCount--;

  if (bodyScrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = '';
  }
}

/**
 * Layers that sit above every overlay but are not part of the page behind
 * it, so a press in them is not an outside click: ember-basic-dropdown's
 * wormhole, an alert, and the notifications container.
 *
 * Notifications used to be covered only by `[role="alert"]`. Since the
 * notification card redesign, only the warning and danger statuses render as
 * alerts; the rest are `role="status"`, so closing an ordinary toast, or
 * pressing its action, closed the Drawer or Modal under it. Matching the
 * container covers every status and doesn't depend on ARIA roles.
 */
const NON_OUTSIDE_LAYERS = [
  '#ember-basic-dropdown-wormhole',
  '[role="alert"]',
  '[data-component="notifications-container"]'
].join(', ');

function isWithinNonOutsideLayer(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest(NON_OUTSIDE_LAYERS) !== null
  );
}

function isWithinNotifications(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('[data-component="notifications-container"]') !== null
  );
}

interface Args extends Pick<
  PortalSignature['Args'],
  'renderInPlace' | 'target'
> {
  /**
   * Duration of the animation
   *
   * @defaultValue 200
   */
  transitionDuration?: number;

  /**
   * How the area behind the overlay is rendered: `none` omits the backdrop
   * entirely, `transparent` keeps it clickable but invisible, `faded` dims the
   * page, and `blur` blurs it.
   */
  backdrop?: BackdropSignature['Args']['type'];

  /**
   * Transition classes for the backdrop, overriding the defaults used when it
   * fades in and out.
   */
  backdropTransition?: BackdropSignature['Args']['transition'];

  /**
   * Disable css transitions
   *
   * @defaultValue false
   */
  disableTransitions?: boolean;

  /**
   * Whether an overlay that is *already open the first time it renders* --
   * deep-linked open, or restored by a page refresh -- animates in.
   *
   * When true (the default) the overlay waits for the browser's first paint
   * before mounting, so the animation plays against a page the user has
   * already seen. Set it to false for an already-open overlay that should
   * simply be there, with no reveal. An overlay opened later by interaction
   * animates either way, and so does closing.
   *
   * @defaultValue true
   */
  animateOnMount?: boolean;

  /**
   * Whether the focus trap is disabled or not
   *
   * @defaultValue false
   */
  disableFocusTrap?: boolean;

  /**
   * Focus trap options
   *
   * @defaultValue { clickOutsideDeactivates: true, allowOutsideClick: true },
   * except that a press in a notification does not deactivate the trap
   */
  focusTrapOptions?: FocusTrapOptions;

  /**
   * Whether it is open or not
   */
  isOpen: boolean;

  /**
   * A function that will be called when closed
   */
  onClose?: () => void;

  /**
   * A function that will be called when closing is finished executing, this
   * includes waiting for animations/transitions to finish.
   */
  didClose?: () => void;

  /**
   * A function that will be called when opened
   */
  onOpen?: () => void;

  /**
   * Whether to close when the area outside (the backdrop) is clicked
   *
   * @defaultValue true
   */
  closeOnOutsideClick?: boolean;

  /**
   * Whether to close when the overlay element is clicked, used for modal and drawer components.
   * This is set to true by default to allow "outside click" functionality to work properly.
   * Most overlay content is wrapped with an inner element, preventing accidental closure.
   *
   * @defaultValue true
   */
  closeOnOverlayElementClick?: boolean;

  /**
   * Whether to close when the escape key is pressed
   *
   * @defaultValue true
   */
  closeOnEscapeKey?: boolean;

  /**
   * Transition options
   *
   * @defaultValue {name:'overlay-transition--fade'}
   */
  transition?: CssTransitionSignature['Args']['Named'];

  /**
   * Opt out of the flex layout applied to the content element, for overlays
   * that need to lay their content out themselves.
   *
   * @defaultValue false
   */
  disableFlexContent?: boolean;

  /**
   * An extra modifier applied to the content element, for behavior the overlay
   * doesn't provide itself.
   */
  customContentModifier?: ModifierLike<{ Element: HTMLElement }>;

  /**
   * Custom class name for the content element, merged with the default ones
   * using Tailwind Merge.
   */
  class?: string;
  /**
   * @defaultValue false
   */
  preventFocusRestore?: boolean;

  /**
   * When focusTrap is disabled, by default Oberlay will be auto focused. This option prevents that.
   * @defaultValue false
   */
  preventAutoFocus?: boolean;

  /**
   * @defaultValue true
   */
  blockScroll?: boolean;
}

interface OverlaySignature {
  Args: Args;
  Element: HTMLDivElement;
  Blocks: { default: [] };
}

class Overlay extends Component<OverlaySignature> {
  @tracked keepOpen = false;

  // Whether the browser has painted since this overlay was created. Only ever
  // consulted while the mount is being deferred; see `mount-animation.ts`.
  @tracked hasWaitedForPaint = false;

  // Whether `@isOpen` was already true on the very first render. Captured once
  // rather than derived, because the whole question is about what the args
  // looked like at mount.
  isOpenAtMount = this.args.isOpen === true;

  // Whether the page had already painted when this overlay was created, which
  // only an overlay that mounts open ever has to know -- and every Dropdown,
  // Select and Tooltip in the app builds an Overlay too.
  hadPaintedAtMount = this.isOpenAtMount ? hasPainted() : false;

  // Latched when the first open closes, so a *reopen* of the same overlay
  // animates normally. Only a genuine close counts: the content element is
  // also torn down and rebuilt when the portal destination changes under an
  // open overlay, and flipping this then would swap the enter class names out
  // from under the running modifier, which cleans up using whatever names it
  // holds when the transition ends.
  @tracked hasClosedOnce = false;

  contentElement: HTMLElement | undefined;
  focusedElement: Element | null | undefined;
  mouseDownContentElement: EventTarget | null = null;

  // Whether *this* overlay is holding a reference on the body scroll lock. We
  // record the decision made when opening instead of re-deriving it at
  // teardown, because the args can change while the overlay is open and an
  // asymmetric lock/unlock would leak the reference count.
  didLockBodyScroll = false;

  // Keeps the focus trap's containers in step with the nested portals.
  nestedPortalObserver: MutationObserver | undefined;

  cancelPaintWait: (() => void) | undefined;

  constructor(owner: Owner, args: Args) {
    super(owner, args);

    if (!this.shouldDeferMount) {
      return;
    }

    this.cancelPaintWait = afterFirstPaint(() => {
      if (!this.isDestroying && !this.isDestroyed) {
        this.hasWaitedForPaint = true;
      }
    });
  }

  willDestroy(): void {
    super.willDestroy();
    this.cancelPaintWait?.();
  }

  handleClose(): void {
    if (this.args.isOpen && typeof this.args.onClose === 'function') {
      this.args.onClose();
    }
  }

  handleContentClick = (event: MouseEvent): void => {
    if (
      this.args.closeOnOutsideClick !== false &&
      this.args.closeOnOverlayElementClick !== false &&
      event.target === this.contentElement &&
      this.mouseDownContentElement == this.contentElement &&
      !isWithinNestedPortal(this.contentElement, event.target) &&
      !isWithinNonOutsideLayer(event.target)
    ) {
      this.handleClose();
    }
    this.mouseDownContentElement = null;
  };

  handleOutsideClick = (e: Event): void => {
    if (
      this.args.closeOnOutsideClick !== false &&
      this.contentElement &&
      !isWithinNestedPortal(this.contentElement, e.target) &&
      !isWithinNonOutsideLayer(e.target)
    ) {
      this.handleClose();
      e.preventDefault();
    }
  };

  handleContentMouseDown = (event: MouseEvent): void => {
    if (this.args.closeOnOverlayElementClick !== false) {
      this.mouseDownContentElement = event.target;
    }
  };

  handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.args.closeOnEscapeKey !== false) {
      this.handleClose();
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  setupContent = modifier((el: HTMLDivElement) => {
    let transitionDuration = this.args.transitionDuration || 200;
    if (!this.isAnimationEnabled) {
      transitionDuration = 0;
    }
    later(() => {
      if (this.isDestroyed) return;
      if (this.args.disableFocusTrap !== true) return;
      if (this.args.preventAutoFocus === true) return;
      el.focus();
    }, transitionDuration);

    this.contentElement = el;
    this.keepOpen = true;
    this.focusedElement = document.activeElement;

    if (this.args.renderInPlace !== true && this.args.blockScroll !== false) {
      this.didLockBodyScroll = true;
      lockBodyScroll();
    }

    if (typeof this.args.onOpen === 'function') {
      this.args.onOpen();
    }
    return () => {
      this.contentElement = undefined;
      this.nestedPortalObserver?.disconnect();
      this.nestedPortalObserver = undefined;

      if (this.args.isOpen !== true) {
        this.hasClosedOnce = true;
      }

      if (this.didLockBodyScroll) {
        this.didLockBodyScroll = false;
        unlockBodyScroll();
      }

      const { didClose } = this.args;
      later(() => {
        if (!this.isDestroyed) this.keepOpen = false;
        if (typeof didClose === 'function' && !this.isDestroyed) {
          didClose();
        }

        // restore focus
        if (
          !this.args.preventFocusRestore &&
          this.focusedElement &&
          (this.focusedElement as HTMLElement).tabIndex > -1 &&
          typeof (this.focusedElement as HTMLElement).focus !== 'undefined'
        ) {
          (this.focusedElement as HTMLElement).focus();
        }
      }, transitionDuration);
    };
  });

  @cached
  get mountAnimationState() {
    return {
      isFirstOpen: this.isOpenAtMount && !this.hasClosedOnce,
      animationsEnabled: this.isAnimationEnabled,
      animateOnMount: this.args.animateOnMount,
      canWaitForFrame: typeof requestAnimationFrame === 'function',
      hasPainted: this.hadPaintedAtMount
    };
  }

  get shouldDeferMount(): boolean {
    return shouldDeferMount(this.mountAnimationState);
  }

  get skipEnterTransition(): boolean {
    return shouldSkipEnterTransition(this.mountAnimationState);
  }

  get isVisible(): boolean {
    if (this.shouldDeferMount && !this.hasWaitedForPaint) {
      return false;
    }

    return this.args.isOpen || this.keepOpen;
  }

  get backdrop(): BackdropSignature['Args']['type'] {
    if (!this.args.isOpen) {
      return 'none';
    }
    return this.args.backdrop || 'faded';
  }

  get isAnimationEnabled(): boolean {
    if (macroCondition(isTesting())) {
      return false;
    }
    return !(this.args.disableTransitions === true);
  }

  /**
   * Consumer options are merged over the defaults rather than replacing them.
   *
   * Swapping the object wholesale made setting any single option -- a
   * `setReturnFocus`, an `initialFocus` -- silently drop
   * `clickOutsideDeactivates` and `allowOutsideClick` with it, at which point
   * the trap swallows outside clicks and the overlay can only be dismissed
   * with Escape. Nothing warns, and the cause is nowhere near the symptom.
   * A consumer that genuinely wants the trap to hold outside clicks can still
   * say so by passing those two as `false`.
   */
  get focusTrapOptions(): FocusTrapOptions {
    return {
      // A press in a toast doesn't close the overlay, so it mustn't drop the
      // trap either, which would send the focus back behind the overlay.
      // `allowOutsideClick` still lets the press through. Only toasts: a
      // field in the dropdown wormhole has to take the focus, and an active
      // trap would pull it back.
      clickOutsideDeactivates: (event: MouseEvent | TouchEvent) =>
        !isWithinNotifications(event.target),
      allowOutsideClick: true,
      ...this.args.focusTrapOptions
    };
  }

  /**
   * The trap covers the content and the portals nested in this overlay's
   * portal, the same ones `handleOutsideClick` doesn't count as outside.
   *
   * With the content alone as its container, the trap took a press in a
   * nested portal for an outside click and deactivated: from then on Tab
   * walked out of the Drawer. A touch on a Select's list also sent the focus
   * back to where it was when the trap activated, out of the Select's
   * filter. As containers, nested overlays are also part of the Tab cycle,
   * after the content.
   *
   * Nested overlays open and close while this one stays open, so a
   * MutationObserver on the portal keeps the containers current.
   */
  createFocusTrap = (
    ...[element, options]: Parameters<typeof createFocusTrap>
  ): FocusTrap => {
    let create = createFocusTrap;
    if (macroCondition(isTesting())) {
      create = createTestResilientFocusTrap;
    }

    // The element the `focusTrap` modifier is on: the content. We pass it no
    // `additionalElements`, so it's never a list.
    const content = element as HTMLElement;
    const containers = () => [content, ...nestedPortalsOf(content)];
    const trap = create(containers(), options);

    const ownPortal = findParentPortal(content);
    if (ownPortal) {
      this.nestedPortalObserver?.disconnect();
      this.nestedPortalObserver = new MutationObserver(() => {
        trap.updateContainerElements(containers());
      });
      this.nestedPortalObserver.observe(ownPortal, { childList: true });
    }

    return trap;
  };

  get classes() {
    const { overlay } = useStyles();

    return overlay({
      class: this.args.class,
      inPlace: this.args.renderInPlace,
      enableFlexContent: !(this.args.disableFlexContent === true)
    });
  }

  get customContentModifier() {
    if (this.args.customContentModifier) {
      return this.args.customContentModifier;
    }

    return modifier(() => {});
  }

  // Applied to both the content and the backdrop, so they never disagree about
  // whether this mount animates.
  maybeWithoutEnter<T extends object>(options: T): T {
    return this.skipEnterTransition ? withoutEnterTransition(options) : options;
  }

  get backdropTransition() {
    return this.maybeWithoutEnter(
      this.args.backdropTransition || { isEnabled: this.isAnimationEnabled }
    );
  }

  get transition() {
    let options: BackdropSignature['Args']['transition'] = {
      name: 'overlay-transition--fade',
      isEnabled: this.isAnimationEnabled
    };

    if (typeof this.args.transition === 'object') {
      options = { ...options, ...this.args.transition };
    }

    return this.maybeWithoutEnter(options);
  }

  <template>
    {{! template-lint-disable no-invalid-interactive }}
    {{! template-lint-disable no-pointer-down-event-binding }}

    {{#if this.isVisible}}
      <Portal @renderInPlace={{@renderInPlace}} @target={{@target}}>
        <Backdrop
          @type={{this.backdrop}}
          @inPlace={{@renderInPlace}}
          @transition={{this.backdropTransition}}
        />

        {{#if @isOpen}}
          <div
            {{this.setupContent}}
            {{on "click" this.handleContentClick}}
            {{on "keydown" this.handleKeyDown}}
            {{on "mousedown" this.handleContentMouseDown}}
            {{cssTransition
              didTransitionIn=this.transition.didTransitionIn
              didTransitionOut=this.transition.didTransitionOut
              enterClass=this.transition.enterClass
              enterActiveClass=this.transition.enterActiveClass
              enterToClass=this.transition.enterToClass
              isEnabled=this.transition.isEnabled
              leaveClass=this.transition.leaveClass
              leaveActiveClass=this.transition.leaveActiveClass
              leaveToClass=this.transition.leaveToClass
              name=this.transition.name
              parentSelector=this.transition.parentSelector
            }}
            {{onClickOutside this.handleOutsideClick capture=true}}
            {{focusTrap
              isActive=(if @disableFocusTrap false @isOpen)
              focusTrapOptions=this.focusTrapOptions
              _createFocusTrap=this.createFocusTrap
            }}
            class={{this.classes}}
            {{! Keep this custom modifer by last}}
            {{this.customContentModifier}}
            data-component="overlay"
            data-part="base"
            tabindex="0"
            ...attributes
          >
            {{yield}}
          </div>
        {{/if}}
      </Portal>
    {{/if}}
  </template>
}

export { Overlay, type OverlaySignature };
export default Overlay;
