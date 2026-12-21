import type {
  DatePickerSlots,
  DatePickerVariants,
  SlotsToClasses,
  useStyles
} from '@frontile/theme';
import type {
  PopoverSignature,
  ContentSignature
} from '../../overlays/popover';
import type { CalendarArgs } from '../../collections/calendar/calendar';
import type {
  CalendarLabels,
  CalendarMode,
  CalendarValue,
  DateRange,
  WeekDay
} from '../../collections/calendar/types';
import type { FormControlSharedArgs } from '../form-control';
import type { DatePickerInput, DatePickerRangeInput } from './value';
import type { Granularity, SegmentType } from '../date-input/types';

/**
 * Every text the picker renders itself, its calendar's included. Override any
 * of them with `@labels`, e.g. to translate them; the rest keep their English
 * defaults. The segments' names are `@segmentLabels`.
 */
interface DatePickerLabels extends CalendarLabels {
  /** Accessible name of the clear button (`@isClearable`). */
  clear: string;
  /**
   * Accessible name of the calendar button on a segmented field, given the
   * field's `@label` when it has one. A function, because some languages put
   * the label elsewhere in the sentence.
   *
   * @defaultValue (label) => label ? `Choose date, ${label}` : 'Choose date'
   */
  chooseDate: (label: string | undefined) => string;
  /**
   * Accessible name of the group of time columns beside the calendar, under
   * an `hour` or `minute` granularity. Each column is named by its visible
   * heading, which is `@segmentLabels`.
   *
   * @defaultValue 'Time'
   */
  time: string;
}

interface BaseDatePickerArgs
  extends
    Pick<
      CalendarArgs,
      | 'color'
      | 'minValue'
      | 'maxValue'
      | 'isDateUnavailable'
      | 'locale'
      | 'weekStartsOn'
      | 'visibleMonths'
      | 'captionLayout'
      | 'fixedWeeks'
      | 'showOutsideDays'
      | 'isReadOnly'
    >,
    Pick<
      PopoverSignature['Args'],
      | 'placement'
      | 'flipOptions'
      | 'shiftOptions'
      | 'offsetOptions'
      | 'strategy'
      | 'didClose'
    >,
    Pick<
      ContentSignature['Args'],
      | 'renderInPlace'
      | 'target'
      | 'closeOnOutsideClick'
      | 'closeOnEscapeKey'
      | 'transitionDuration'
      | 'disableTransitions'
    >,
    FormControlSharedArgs {
  /** The unique identifier for the control. */
  id?: string;

  /** The name the value submits under. See the hidden inputs in date-picker.gts. */
  name?: string;

  /**
   * Additional floating-ui middleware for the popover positioning the
   * calendar, beyond what `placement`, `offsetOptions`, `flipOptions`, and
   * `shiftOptions` cover. Forwarded to `Popover`'s own `@middleware`.
   */
  middleware?: PopoverSignature['Args']['middleware'];

  /**
   * Whether the value can be typed into segments. `false` restores the button
   * trigger showing the formatted value, which is what `@placeholder`,
   * `@formatOptions` and the `:value` block describe.
   *
   * `@mode="range"` is segmented too: two groups with a separator between
   * them, one for each end of the range.
   *
   * @defaultValue true
   */
  isEditable?: boolean;

  /**
   * Where ArrowUp on an empty segment starts. Only read on the segmented
   * path.
   *
   * @defaultValue today
   */
  placeholderValue?: Date;

  /**
   * The accessible names of the segments, for localizing them.
   *
   * @defaultValue { year: 'year', month: 'month', day: 'day' }
   */
  segmentLabels?: Partial<Record<SegmentType, string>>;

  /** Text shown in the trigger when there is no value. */
  placeholder?: string;

  /**
   * How the value is rendered in the trigger. Localized with `@locale`.
   *
   * @defaultValue { dateStyle: 'medium' }, plus `timeStyle: 'short'` under an `hour` or `minute` granularity
   */
  formatOptions?: Intl.DateTimeFormatOptions;

  /**
   * The smallest unit the field edits. `hour` and `minute` add time segments
   * after the date ones; picking a day in the calendar keeps the time already
   * entered, or starts at midnight.
   *
   * @defaultValue 'day'
   */
  granularity?: Granularity;

  /**
   * Forces a 12- or 24-hour clock. A 12-hour one adds an AM/PM segment.
   *
   * @defaultValue the locale's
   */
  hourCycle?: 12 | 24;

  /**
   * Whether the popover lists hours and minutes beside the calendar, under
   * an `hour` or `minute` granularity. With them, picking a day leaves the
   * popover open for the time; it closes when an option in the last column
   * is clicked, on Enter in any column, on Escape, or on a click outside.
   * The segments stay editable either way, and both edit the same value.
   *
   * Only on a single, segmented field: `@mode="range"` and
   * `@isEditable={{false}}` show the calendar alone.
   *
   * @defaultValue true
   */
  showTimeColumns?: boolean;

  /**
   * The minutes the minute column offers, as a step from :00. A minute off
   * the step can still be typed into the segments, and then shows as picked.
   *
   * @defaultValue 5
   */
  minuteStep?: number;

  /** The size of the field. Matches Select's `@inputSize`. */
  inputSize?: DatePickerVariants['size'];

  /**
   * Whether a clear button replaces the calendar icon when there is a value.
   *
   * @defaultValue false
   */
  isClearable?: boolean;

  /**
   * The width of the popover holding the calendar.
   *
   * Defaults to `'auto'` -- the calendar's own width is the meaningful one,
   * and it changes with `@visibleMonths`, so a fixed width would clip the
   * grid. `'trigger'` matches the field's width; the named sizes are fixed.
   *
   * @defaultValue 'auto'
   */
  popoverSize?: ContentSignature['Args']['size'];

  /**
   * Whether the cluster at the end of the field (the calendar icon, or the
   * clear button) receives pointer events.
   *
   * Defaults to `'none'` so that a click anywhere in the field -- the icon
   * included -- falls through to the trigger and opens the picker. The clear
   * button opts back in on its own.
   *
   * The segmented path defaults to `'auto'` instead: there is no button
   * trigger for a click to fall through to, and the calendar icon is itself
   * the button that opens the popover.
   *
   * @defaultValue 'none', or 'auto' when the field is segmented
   */
  endContentPointerEvents?: 'none' | 'auto';

  /** Fires when focus leaves the trigger *and* the popover. */
  onBlur?: () => void;

  /**
   * Replaces any of the texts the picker and its calendar render, e.g. to
   * translate them. Anything left out keeps its English default; see
   * `DatePickerLabels`.
   */
  labels?: Partial<DatePickerLabels>;

  classes?: SlotsToClasses<DatePickerSlots>;
}

interface SingleDatePickerArgs extends BaseDatePickerArgs {
  /**
   * Selects a single day. Set `@mode="range"` for a start/end range instead.
   *
   * @defaultValue 'single'
   */
  mode?: 'single' | undefined;

  /**
   * A `Date`, or the same `yyyy-MM-dd` string this component writes to its
   * hidden input.
   *
   * The field keeps its own selection and syncs *from* this argument: setting
   * it replaces what is displayed, while picking a date updates the field
   * immediately rather than waiting for `@value` to come back. `undefined` is
   * ignored, which is why a `<form.Field>`-bound picker — which always passes
   * a `value` key — still honors `@defaultValue` before form data exists.
   */
  value?: DatePickerInput | null;

  /** Seeds the value before any `@value` is supplied. */
  defaultValue?: DatePickerInput | null;

  /** Fires with the picked `Date`, or `null` after clearing. */
  onChange?: (value: Date | null) => void;
}

interface RangeDatePickerArgs extends BaseDatePickerArgs {
  /** Switches the picker, and the calendar it wraps, to range selection. */
  mode: 'range';

  /**
   * A `{ start, end }` pair, each a `Date` or a `yyyy-MM-dd` string; `end` may
   * be `null` while only the anchor is chosen. Synced the same way as single
   * mode's `@value`: setting it replaces the displayed range, `undefined` is
   * ignored, and the field updates on its own as the user picks.
   */
  value?: DatePickerRangeInput | null;

  /** Seeds the range before any `@value` is supplied. */
  defaultValue?: DatePickerRangeInput | null;

  /** Fires with the `{ start, end }` range, or `null` after clearing. */
  onChange?: (value: DateRange | null) => void;
}

/**
 * The picker's arguments for a given mode. `SingleDatePickerArgs` and
 * `RangeDatePickerArgs` describe the two shapes; this merges them into one
 * interface with a fixed set of keys, where only the value types depend on
 * `M`.
 *
 * It must not be a conditional type (`M extends 'range' ? … : …`): a template
 * infers `M` from `@mode`, and Glint normalizes a signature's args through
 * `keyof Args`, which stays unresolved while `M` is still generic. As a
 * conditional, every call site fell back to `'single'`, so `@mode="range"`
 * failed to type-check for consumers.
 */
interface DatePickerArgs<
  M extends CalendarMode = 'single'
> extends BaseDatePickerArgs {
  /**
   * Selects a single day, or with `'range'` a start/end range; the calendar
   * it wraps follows.
   *
   * @defaultValue 'single'
   */
  mode?: M;

  /**
   * In single mode a `Date`, or the same `yyyy-MM-dd` string this component
   * writes to its hidden input; in range mode a `{ start, end }` pair of
   * those, where `end` may be `null` while only the anchor is chosen.
   *
   * The field keeps its own selection and syncs *from* this argument: setting
   * it replaces what is displayed, while picking a date updates the field
   * immediately rather than waiting for `@value` to come back. `undefined` is
   * ignored, which is why a `<form.Field>`-bound picker — which always passes
   * a `value` key — still honors `@defaultValue` before form data exists.
   */
  value?: (M extends 'range' ? DatePickerRangeInput : DatePickerInput) | null;

  /** Seeds the value before any `@value` is supplied. */
  defaultValue?:
    (M extends 'range' ? DatePickerRangeInput : DatePickerInput) | null;

  /**
   * Fires with the picked `Date` (single) or `{ start, end }` range, or
   * `null` after clearing.
   */
  onChange?: (value: (M extends 'range' ? DateRange : Date) | null) => void;
}

/**
 * The resolved Tailwind Variants slot functions, as produced by
 * `useStyles().datePicker(...)`. Passed down to the pieces of the field so
 * every one of them styles itself from the same `tv()` call.
 */
type DatePickerClasses = ReturnType<ReturnType<typeof useStyles>['datePicker']>;

/** What the `:value` block receives. */
interface DatePickerValueBlockArg<M extends CalendarMode = 'single'> {
  /** The current value as `Date`s, whatever form it was passed in. */
  value: CalendarValue<M> | null;
  /** The same value as the trigger would render it. */
  formatted: string;
  /** Whether the placeholder would show. An anchored range is not empty. */
  isEmpty: boolean;
}

/**
 * The args the picker would otherwise have handed `Calendar`, so a `:calendar`
 * block can spread them onto its own calendar rather than re-deriving the
 * selection and focus wiring.
 *
 * `labelledBy` is only set when the consumer passed `@id` to the picker
 * themselves. The default `<Calendar>` rendered in the template instead uses
 * the id `FormControl` yields internally (`c.id`), which is generated when
 * `@id` is absent and is not reachable from this getter — so it is always
 * labelled. A consumer rendering their own calendar from this block must pass
 * `@id` to the picker if they want the grid labelled.
 */
interface DatePickerCalendarArgs<M extends CalendarMode = 'single'> {
  mode: CalendarMode;
  color?: CalendarArgs['color'];
  value: CalendarValue<M> | null;
  onChange: (value: CalendarValue<M>) => void;
  locale: string;
  weekStartsOn?: WeekDay;
  minValue?: Date;
  maxValue?: Date;
  isDateUnavailable?: (date: Date) => boolean;
  visibleMonths?: number;
  captionLayout?: 'label' | 'dropdown';
  labels?: Partial<CalendarLabels>;
  labelledBy?: string;
  autofocus: boolean;
}

/** What the `:footer` block receives. Presets are built from these. */
interface DatePickerFooterArg<M extends CalendarMode = 'single'> {
  /** Sets the value as if the user had picked it, callbacks and all. */
  setValue: (value: CalendarValue<M>) => void;
  /** Closes the popover and returns focus to the trigger. */
  close: () => void;
  value: CalendarValue<M> | null;
  isOpen: boolean;
}

export type {
  DatePickerArgs,
  DatePickerLabels,
  SingleDatePickerArgs,
  RangeDatePickerArgs,
  DatePickerValueBlockArg,
  DatePickerCalendarArgs,
  DatePickerFooterArg,
  DatePickerClasses
};
