import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useStyles } from '@frontile/theme';
import { VisuallyHidden } from '../../utilities/visually-hidden';
import { Button } from '../../buttons/button';
import { IconButton } from '../../buttons/icon-button';
import { guidFor } from '@ember/object/internals';
import type { PressEvent } from '../../../modifiers/press';
import type { TOC } from '@ember/component/template-only';
import type { ModifierLike } from '@glint/template';
import type { CommandSlots, SlotsToClasses } from '@frontile/theme';

export interface CommandInputSignature {
  Args: {
    /** @internal bound by Command */
    value?: string;
    /** @internal bound by Command */
    onInput?: (value: string) => void;
    /** @internal bound by Command */
    controlsId?: string;
    /** @internal bound by Command */
    hasResults?: boolean;
    /** @internal bound by Command */
    activeDescendant?: string;
    /** @internal bound by Command: the `ref` modifier tracking this input. */
    setup?: ModifierLike<{ Element: HTMLInputElement }>;
    /**
     * @internal bound by Command. When set, a plain "Cancel" button follows the
     * input below the `sm` breakpoint, where the dialog is full screen and
     * there is no keyboard hint to say how to leave.
     */
    onCancel?: () => void;

    /**
     * Accessible name for the input.
     *
     * @defaultValue 'Search'
     */
    label?: string;

    placeholder?: string;
    classes?: SlotsToClasses<CommandSlots>;
  };
  Element: HTMLInputElement;
  Blocks: {
    /** Replaces the leading search icon. */
    icon: [];
  };
}

/**
 * The palette's search field.
 *
 * Carries the combobox semantics itself — `role`, `aria-expanded`,
 * `aria-controls` and `aria-activedescendant` all belong on the input, not on a
 * wrapper, so a screen reader announces the active option while focus never
 * leaves the field.
 */
class CommandInput extends Component<CommandInputSignature> {
  inputId = `${guidFor(this)}-input`;

  handleInput = (event: Event) => {
    this.args.onInput?.((event.target as HTMLInputElement).value);
  };

  /** Empties the field and keeps focus in it, so typing can start over. */
  clear = (event: PressEvent) => {
    this.args.onInput?.('');

    event.target
      .closest('[data-part="input-wrapper"]')
      ?.querySelector('input')
      ?.focus();
  };

  get classNames() {
    const { command } = useStyles();
    return command();
  }

  <template>
    <div
      class={{this.classNames.inputWrapper class=@classes.inputWrapper}}
      data-part="input-wrapper"
    >
      {{#if (has-block "icon")}}
        {{yield to="icon"}}
      {{else}}
        <SearchIcon
          class={{this.classNames.inputIcon class=@classes.inputIcon}}
          data-part="input-icon"
        />
      {{/if}}

      <VisuallyHidden>
        <label for={{this.inputId}}>{{if @label @label "Search"}}</label>
      </VisuallyHidden>

      {{! role=combobox is not implicit on a text input }}
      {{! template-lint-disable no-redundant-role require-mandatory-role-attributes }}
      <input
        id={{this.inputId}}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={{if @hasResults "true" "false"}}
        {{! Only while the listbox exists -- otherwise this points at nothing. }}
        aria-controls={{if @hasResults @controlsId}}
        aria-activedescendant={{@activeDescendant}}
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        value={{@value}}
        placeholder={{@placeholder}}
        data-part="input"
        class={{this.classNames.input class=@classes.input}}
        {{@setup}}
        {{on "input" this.handleInput}}
        ...attributes
      />
      {{! template-lint-enable no-redundant-role require-mandatory-role-attributes }}

      {{#if @value}}
        <IconButton
          @label="Clear search"
          @variant="plain"
          @color="neutral"
          @size="sm"
          @type="button"
          @onPress={{this.clear}}
          @class={{this.classNames.clearButton class=@classes.clearButton}}
          data-part="clear-button"
        ><XMarkIcon /></IconButton>
      {{/if}}

      {{#if @onCancel}}
        <Button
          @variant="plain"
          @color="neutral"
          @size="sm"
          @type="button"
          @onPress={{@onCancel}}
          @class={{this.classNames.cancelButton class=@classes.cancelButton}}
          data-part="cancel-button"
        >Cancel</Button>
      {{/if}}
    </div>
  </template>
}

const SearchIcon: TOC<{ Element: SVGElement }> = <template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="1.5"
    stroke="currentColor"
    aria-hidden="true"
    ...attributes
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
    />
  </svg>
</template>;

const XMarkIcon: TOC<{ Element: SVGElement }> = <template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="1.5"
    stroke="currentColor"
    aria-hidden="true"
    ...attributes
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M6 18 18 6M6 6l12 12"
    />
  </svg>
</template>;

export { CommandInput };
export default CommandInput;
