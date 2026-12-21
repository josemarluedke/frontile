import Component from '@glimmer/component';
import type Owner from '@ember/owner';
import { hash } from '@ember/helper';
import { guidFor } from '@ember/object/internals';
import { useStyles } from '@frontile/theme';
import { assertRemovedArg } from '../../../-private/removed-args';
import { Divider } from '../../utilities/divider';
import { ListboxItem } from './item';
import type { ListManager } from '../../../utils/listManager';
import type { ListboxItemSignature } from './item';
import type { WithBoundArgs } from '@glint/template';

type ItemCompBounded = WithBoundArgs<
  typeof ListboxItem,
  'manager' | 'type' | 'variant' | 'color' | 'shortcutVariant'
>;

export interface ListboxGroupSignature {
  Args: {
    manager: ListManager;

    /**
     * The heading rendered above the group's options. When omitted, the group
     * still groups its options but renders no heading — and carries no
     * `aria-labelledby`, since there would be nothing to point at.
     */
    title?: string;

    class?: string;
    classes?: {
      base?: string;
      title?: string;
      list?: string;
    };

    /**
     * Render a divider after the group. Groups in a palette are usually
     * separated visually; the divider is a sibling of the group rather than a
     * child so it does not sit inside the group's labelled region.
     */
    withDivider?: boolean;

    type?: ListboxItemSignature['Args']['type'];
    variant?: ListboxItemSignature['Args']['variant'];
    color?: ListboxItemSignature['Args']['color'];
    shortcutVariant?: ListboxItemSignature['Args']['shortcutVariant'];
  };
  Element: HTMLLIElement;
  Blocks: {
    default: [{ Item: ItemCompBounded }];
  };
}

/**
 * A labelled section of options within a `Listbox`.
 *
 * The markup nests the options one level deeper than an ungrouped listbox, so
 * the intervening list is marked `role="none"` to keep the
 * `listbox` -> `option` ownership chain intact.
 *
 * Grouping deliberately adds no concepts to `ListManager`: navigation order is
 * derived from the live DOM via `compareDocumentPosition`, so nesting options
 * inside a group leaves keyboard traversal across group boundaries correct by
 * construction.
 */
class ListboxGroup extends Component<ListboxGroupSignature> {
  titleId = `${guidFor(this)}-title`;

  constructor(owner: Owner, args: ListboxGroupSignature['Args']) {
    super(owner, args);
    assertRemovedArg('Listbox.Group', args, 'appearance', 'variant');
    assertRemovedArg('Listbox.Group', args, 'intent', 'color');
  }

  get classNames() {
    const { listboxGroup } = useStyles();
    const { base, title, list, divider } = listboxGroup();

    return {
      base: base({ class: [this.args.class, this.args.classes?.base] }),
      title: title({ class: this.args.classes?.title }),
      list: list({ class: this.args.classes?.list }),
      divider: divider()
    };
  }

  <template>
    <li
      role="group"
      aria-labelledby={{if @title this.titleId}}
      data-component="listbox-group"
      data-part="base"
      class={{this.classNames.base}}
      ...attributes
    >
      {{#if @title}}
        <span
          id={{this.titleId}}
          data-part="title"
          class={{this.classNames.title}}
        >{{@title}}</span>
      {{/if}}

      <ul
        {{! template-lint-disable no-invalid-role }}
        {{! role="none" is deliberate: the group is role="group" inside a
        role="listbox", whose only valid children are options and groups,
        so the list's own semantics must be removed. }}
        role="none"
        data-part="list"
        class={{this.classNames.list}}
      >
        {{yield
          (hash
            Item=(component
              ListboxItem
              manager=@manager
              variant=@variant
              color=@color
              shortcutVariant=@shortcutVariant
              type=@type
            )
          )
        }}
      </ul>
    </li>

    {{#if @withDivider}}
      <Divider
        @as="li"
        @class={{this.classNames.divider}}
        data-part="divider"
      />
    {{/if}}
  </template>
}

export { ListboxGroup };
export default ListboxGroup;
