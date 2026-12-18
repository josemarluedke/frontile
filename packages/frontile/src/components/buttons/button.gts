import Component from '@glimmer/component';
import { cached, tracked } from '@glimmer/tracking';
import { modifier } from 'ember-modifier';
import type { TOC } from '@ember/component/template-only';
import { useStyles } from '@frontile/theme';
import { press, type PressEvent } from '../../modifiers/press';
import { Spinner } from '../utilities/spinner';
import { renamedArgValue } from '../../-private/deprecated-args';

/**
 * Keeps the element disabled while `loading` is true, then hands `disabled`
 * back to the consumer. This is a modifier rather than a plain attribute
 * because splattributes are applied last: `disabled={{@isLoading}}` written
 * before `...attributes` is clobbered by a consumer's own `disabled`, and
 * written after it a consumer's `disabled={{false}}` would erase ours.
 * Modifiers run after attributes, so neither ordering problem applies.
 *
 * The consumer's `disabled` binding can change while loading is in flight,
 * and this modifier re-runs only when `loading` changes. Glimmer applies such
 * a change as `el.disabled = value` (followed by `removeAttribute('disabled')`
 * when the value is null or undefined). Left alone, that write would enable a
 * loading button (true → false), and a false → true change would be
 * invisible, since the element is already disabled, and lost when loading
 * ends. So while loading, both writes are shadowed on the instance: they
 * record what the binding wants instead of touching the element, and
 * teardown applies the latest recorded value.
 *
 * Only those two writes are intercepted, since they are the only ones Glimmer
 * makes for a button's `disabled`. Imperative code calling `setAttribute` or
 * `toggleAttribute('disabled')` mid-load is not recorded.
 */
const disableWhile = modifier((el: HTMLButtonElement, [loading]: [boolean]) => {
  if (!loading) {
    return;
  }

  // Looked up here rather than at module scope, which also runs during SSR.
  const nativeDisabled = Object.getOwnPropertyDescriptor(
    HTMLButtonElement.prototype,
    'disabled'
  )!;
  let wanted = el.disabled;
  el.disabled = true;

  const setDisabled = (value: unknown) => {
    wanted = Boolean(value);
  };
  Object.defineProperty(el, 'disabled', {
    configurable: true,
    get() {
      return nativeDisabled.get!.call(el) as boolean;
    },
    set: setDisabled
  });

  const removeAttribute = el.removeAttribute;
  const shadowRemoveAttribute = function (
    this: HTMLButtonElement,
    name: string
  ) {
    if (String(name).toLowerCase() === 'disabled') {
      wanted = false;
      return;
    }
    removeAttribute.call(this, name);
  };
  el.removeAttribute = shadowRemoveAttribute;

  return () => {
    // Remove only our own shadows, in case something replaced them since.
    if (Object.getOwnPropertyDescriptor(el, 'disabled')?.set === setDisabled) {
      delete (el as { disabled?: boolean }).disabled;
    }
    if (el.removeAttribute === shadowRemoveAttribute) {
      delete (el as { removeAttribute?: unknown }).removeAttribute;
    }
    el.disabled = wanted;
  };
});

/**
 * The spinner stands in for the icon while loading, on whichever side
 * `@iconPlacement` puts it. Extracted so the spinner-or-icon choice is written
 * once; the caller passes the icon through as this component's default block.
 *
 * The invocation below is still written twice, once per side, and that is
 * deliberate: the block contains `{{yield to="icon"}}`, and Glimmer has no way
 * to hoist a block-yielding invocation into a `{{#let}}` or a helper. Only the
 * choice was deduplicated, not the two call sites.
 */
const SpinnerOrIcon: TOC<{
  Args: {
    isLoading: boolean;
    spinnerClass: string;
  };
  Blocks: {
    default: [];
  };
}> = <template>
  {{#if @isLoading}}
    <Spinner @class={{@spinnerClass}} />
  {{else}}
    {{yield}}
  {{/if}}
</template>;

export interface ButtonArgs {
  /**
   * The HTML type of the button
   *
   * @defaultValue 'button'
   */
  type?: 'button' | 'submit' | 'reset';

  /**
   * The button variant. `glass` is a translucent, color-less fill (it ignores
   * `color`) for use over a colored or imaged surface. `link` is inline, with
   * no fill or side padding, and underlines on hover.
   *
   * @defaultValue 'solid'
   */
  variant?:
    | 'solid'
    | 'soft'
    | 'subtle'
    | 'outline'
    | 'ghost'
    | 'plain'
    | 'custom'
    | 'glass'
    | 'link';

  /**
   * @deprecated Use `variant`. `default` is now `solid`, `outlined` is
   * `outline`, and `minimal` is `plain`.
   */
  appearance?: 'default' | 'soft' | 'outlined' | 'minimal' | 'tonal' | 'custom';

  /**
   * The color of the button
   *
   * @defaultValue 'neutral'
   */
  color?:
    | 'neutral'
    | 'primary'
    | 'secondary'
    | 'tertiary'
    | 'success'
    | 'warning'
    | 'danger';

  /**
   * @deprecated Use `color`. `default` is now `neutral`.
   */
  intent?:
    | 'default'
    | 'primary'
    | 'secondary'
    | 'tertiary'
    | 'success'
    | 'warning'
    | 'danger';

  /**
   * The size of the button
   *
   * @defaultValue 'md'
   */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

  /**
   * Disable rendering the button element. It yields an object with classNames instead.
   */
  isRenderless?: boolean;

  /**
   * Custom class name, it will override the default ones using Tailwind Merge library.
   */
  class?: string;

  /**
   * If button is part of a group. Most of the time, this is automatically set
   * when using the ButtonGroup component.
   */
  isInGroup?: boolean;

  /**
   * Renders a spinner in place of the icon and disables the button.
   *
   * @defaultValue false
   */
  isLoading?: boolean;

  /**
   * Which side the `icon` block — and the loading spinner that replaces it —
   * sits on.
   *
   * @defaultValue 'start'
   */
  iconPlacement?: 'start' | 'end';

  /**
   * Callback for when the button is pressed.
   */
  onPress?: (event: PressEvent) => void;
}

interface ButtonSignature {
  Args: ButtonArgs;
  Blocks: {
    default: [{ classNames: string; isLoading: boolean }];
    icon?: [];
    loading?: [];
  };
  Element: HTMLButtonElement;
}

class Button extends Component<ButtonSignature> {
  @tracked isPressed = false;

  get type(): string {
    if (this.args.type) {
      return this.args.type;
    }
    return 'button';
  }

  get isLoading(): boolean {
    return this.args.isLoading === true;
  }

  get isIconAtEnd(): boolean {
    return this.args.iconPlacement === 'end';
  }

  get isIconAtStart(): boolean {
    return !this.isIconAtEnd;
  }

  @cached
  get classNames(): string {
    const { button } = useStyles();

    return button({
      color:
        renamedArgValue(
          this.args.color,
          this.args.intent,
          { default: 'neutral' } as const,
          {
            component: 'Button',
            from: 'intent',
            to: 'color',
            id: 'frontile.button.intent'
          }
        ) || 'neutral',
      size: this.args.size,
      variant:
        renamedArgValue(
          this.args.variant,
          this.args.appearance,
          {
            default: 'solid',
            outlined: 'outline',
            minimal: 'plain',
            soft: 'subtle',
            tonal: 'soft'
          } as const,
          {
            component: 'Button',
            from: 'appearance',
            to: 'variant',
            id: 'frontile.button.appearance'
          }
        ) || 'solid',
      isInGroup: this.args.isInGroup,
      isLoading: this.isLoading,
      class: this.args.class
    });
  }

  @cached
  get spinnerClassNames(): string {
    const { buttonSpinner } = useStyles();

    return buttonSpinner();
  }

  /**
   * The object yielded to the default block (and, when `@isRenderless`, in
   * place of rendering). Hoisted so the shape is written once — it's part of
   * this component's public contract, asserted on directly by tests.
   */
  @cached
  get yieldedHash(): { classNames: string; isLoading: boolean } {
    return { classNames: this.classNames, isLoading: this.isLoading };
  }

  handlePressChange = (isPressed: boolean): void => {
    this.isPressed = isPressed;
  };

  onPress = (event: PressEvent) => {
    if (typeof this.args.onPress === 'function') {
      this.args.onPress(event);
    }
  };

  <template>
    {{#if @isRenderless}}
      {{yield this.yieldedHash}}
    {{else}}
      <button
        type={{this.type}}
        class={{this.classNames}}
        aria-busy={{if this.isLoading "true"}}
        data-loading={{if this.isLoading "true"}}
        data-pressed={{if this.isPressed "true"}}
        data-component="button"
        data-part="base"
        {{press this.onPress onPressChange=this.handlePressChange}}
        ...attributes
        {{disableWhile this.isLoading}}
      >
        {{#if this.isIconAtStart}}
          <SpinnerOrIcon
            @isLoading={{this.isLoading}}
            @spinnerClass={{this.spinnerClassNames}}
          >
            {{yield to="icon"}}
          </SpinnerOrIcon>
        {{/if}}

        {{#if this.isLoading}}
          {{#if (has-block "loading")}}
            {{yield to="loading"}}
          {{else}}
            {{yield this.yieldedHash}}
          {{/if}}
        {{else}}
          {{yield this.yieldedHash}}
        {{/if}}

        {{#if this.isIconAtEnd}}
          <SpinnerOrIcon
            @isLoading={{this.isLoading}}
            @spinnerClass={{this.spinnerClassNames}}
          >
            {{yield to="icon"}}
          </SpinnerOrIcon>
        {{/if}}
      </button>
    {{/if}}
  </template>
}

export { Button, type ButtonSignature };
export default Button;
