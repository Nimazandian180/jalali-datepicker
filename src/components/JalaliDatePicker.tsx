'use client';

import { useRef } from 'react';

import type { JalaliDate, JalaliRange } from '../core/types';
import { todayJalali } from '../core/calendar';
import type { CommitMode, EnrichedDayCell } from '../react/useJalaliCalendar';
import { useJalaliCalendar } from '../react/useJalaliCalendar';
import type { HolidayConfig } from '../holidays/types';
import type { DayEvent } from '../events/types';
import type { AnyJalaliDatePickerPlugin, PluginLayout } from '../plugins/types';
import { usePlugins } from '../plugins/usePlugins';
import { PluginTabs } from '../plugins/PluginTabs';
import type { DayClickInfo } from './dayClick';
import { cn } from '../utils/cn';
import { CalendarFooter } from './CalendarFooter';
import { CalendarHeader } from './CalendarHeader';
import { DayGrid } from './DayGrid';
import { MonthView } from './MonthView';
import { YearView } from './YearView';
import styles from './JalaliDatePicker.module.css';

export type { DayClickInfo };

interface CommonProps<TExtra extends object> {
  className?: string;
  /**
   * Add-ons that render into the picker's slots and/or extend the emitted
   * value. Whatever `extendValue` returns is merged into `onChange` /
   * `onConfirm` — and shows up in their types.
   *
   * Hoist or memoize the array: a new identity re-renders the slots.
   */
  plugins?: readonly AnyJalaliDatePickerPlugin<TExtra>[];
  /** How plugins are arranged. See {@link PluginLayout}. Default `'inline'`. */
  pluginLayout?: PluginLayout;
  /** The tab/step label for the calendar under `'tabs'`/`'steps'`. Default «تاریخ». */
  calendarTitle?: string;
  /** Render the footer (امروز / لغو / تأیید). Default `true`. */
  showFooter?: boolean;
  /** Render the "امروز" shortcut inside the footer. Default `true`. */
  showToday?: boolean;
  /** Fired when لغو is pressed (after the draft is reverted). */
  onCancel?: () => void;
  minDate?: JalaliDate | null;
  maxDate?: JalaliDate | null;
  disabledDate?: (date: JalaliDate) => boolean;
  holidays?: HolidayConfig;
  /**
   * What counts as today: the ringed cell, the "current" month/year markers, and
   * where امروز jumps to. Defaults to the ambient timezone, which is wrong for a
   * calendar that means a fixed locale but is viewed from elsewhere, and unstable
   * when a server and a browser disagree. `null` marks no day.
   */
  today?: JalaliDate | null;
  /**
   * Whether weekend days are tinted with `--jdp-off-fg`. Default `true`.
   * Set `false` to keep the package's weekend knowledge (`isWeekend` stays
   * accurate, the `weekends` config still applies) while styling weekends
   * yourself. Holidays are tinted regardless.
   */
  tintWeekends?: boolean;
  /**
   * Days to mark with badges. Each event on a day draws one circle beneath the
   * day number; style them with the `--jdp-badge-*` variables, or per-event via
   * `color` / `className`. Hoist or memoize the array.
   */
  events?: readonly DayEvent[];
  /** Badges drawn per day before truncating (labels still reach the tooltip). Default `3`. */
  maxBadgesPerDay?: number;
  /**
   * Fired on every day click, before/independent of selection, with that day's
   * events and holiday labels attached — so a consumer can open an event detail
   * panel, fetch, or log without tracking its own day→data map. Never fires for
   * disabled days. Does not affect selection; return value is ignored.
   */
  onDayClick?: (info: DayClickInfo) => void;
  /** `'instant'` commits on click; `'confirm'` (default) stages until تأیید. */
  mode?: CommitMode;
}

interface SingleModeProps<TExtra extends object> extends CommonProps<TExtra> {
  selectionMode?: 'single';
  value?: JalaliDate | null;
  defaultValue?: JalaliDate | null;
  onChange?: (value: JalaliDate & TExtra) => void;
  onConfirm?: (value: (JalaliDate & TExtra) | null) => void;
}

interface RangeModeProps<TExtra extends object> extends CommonProps<TExtra> {
  selectionMode: 'range';
  value?: JalaliRange | null;
  defaultValue?: JalaliRange | null;
  onChange?: (value: JalaliRange & TExtra) => void;
  onConfirm?: (value: (JalaliRange & TExtra) | null) => void;
}

/**
 * @typeParam TExtra - Inferred from `plugins`: the fields they merge into the
 *   emitted value. With no plugins it is `object`, so `JalaliDate & TExtra` is
 *   just `JalaliDate` and every existing call site keeps its old types.
 */
export type JalaliDatePickerProps<TExtra extends object = object> =
  | SingleModeProps<TExtra>
  | RangeModeProps<TExtra>;

/**
 * Whether this click closes a range. Read against the selection as it stood
 * *before* the click, which React has not applied yet.
 */
function completesRange(selected: JalaliDate | JalaliRange | null): boolean {
  if (!selected || !('start' in selected)) return false;
  return selected.end == null;
}

/**
 * Inline Jalali calendar (single date or range). Self-contained and RTL by
 * construction (`dir="rtl"` is set on the root, independent of the host's
 * direction). Pair it with any popover/dialog/sheet to make a field — the
 * calendar itself takes no opinion on how it is presented.
 */
export function JalaliDatePicker<TExtra extends object = object>(
  props: JalaliDatePickerProps<TExtra>,
) {
  const {
    className,
    showFooter = true,
    showToday = true,
    maxBadgesPerDay = 3,
    tintWeekends = true,
    plugins,
    pluginLayout = 'inline',
    calendarTitle,
  } = props;

  // Declared before the hook so `onChange` can fold plugin contributions in,
  // assigned once the host exists. A ref, so no render-ordering games.
  const extendRef = useRef<
    <T extends JalaliDate | JalaliRange>(value: T | null) => (T & TExtra) | null
  >((value) => value as never);

  const cal = useJalaliCalendar({
    selectionMode: props.selectionMode,
    value: props.value,
    defaultValue: props.defaultValue,
    onChange: ((value: JalaliDate | JalaliRange) => {
      const extended = extendRef.current(value);
      if (extended) {
        (props.onChange as ((v: typeof extended) => void) | undefined)?.(
          extended,
        );
      }
    }) as ((value: JalaliDate | JalaliRange) => void) | undefined,
    minDate: props.minDate,
    maxDate: props.maxDate,
    disabledDate: props.disabledDate,
    holidays: props.holidays,
    events: props.events,
    today: props.today,
    mode: props.mode,
  });

  const handleConfirm = () => {
    const result = cal.confirm();
    const extended = extendRef.current(result);
    if (props.selectionMode === 'range') {
      props.onConfirm?.((extended as (JalaliRange & TExtra) | null) ?? null);
    } else {
      props.onConfirm?.((extended as (JalaliDate & TExtra) | null) ?? null);
    }
  };

  const handleCancel = () => {
    cal.reset();
    props.onCancel?.();
  };

  const pluginHost = usePlugins<TExtra>({
    plugins,
    layout: pluginLayout,
    calendarTitle,
    selection: cal.selected,
    selectionMode: cal.selectionMode,
    view: cal.view,
    today: props.today !== undefined ? props.today : todayJalali(),
    mode: props.mode ?? 'confirm',
    confirm: handleConfirm,
    cancel: handleCancel,
    // Instant mode has no تأیید to wait for, so a plugin state change has to
    // push the newly extended value out itself.
    onInstantChange: () => {
      const extended = pluginHost.extend(cal.selected);
      if (extended) {
        (props.onChange as ((v: typeof extended) => void) | undefined)?.(
          extended,
        );
      }
    },
  });
  extendRef.current = pluginHost.extend;

  const handleDaySelect = (cell: EnrichedDayCell) => {
    cal.selectDay(cell);
    // In range mode wait for the *end*: leaving after the first click would
    // strand a half-picked range on a panel that cannot finish it.
    const completesSelection =
      props.selectionMode === 'range' ? completesRange(cal.selected) : true;
    if (completesSelection && !cell.isDisabled) pluginHost.notifyDatePicked();
    props.onDayClick?.({
      date: cell.date,
      events: cell.events,
      holidayLabels: cell.holidayLabels,
      holidayCategories: cell.holidayCategories,
      isWeekend: cell.isWeekend,
      isHoliday: cell.isHoliday,
      isOff: cell.isOff,
      isToday: cell.isToday,
      isOutside: cell.isOutside,
    });
  };

  return (
    <div dir="rtl" lang="fa" className={cn(styles.root, className)}>
      {pluginHost.renderSlot('header')}

      {pluginHost.isPaged && (
        <PluginTabs panels={pluginHost.panels} layout={pluginLayout} />
      )}

      {/* Under tabs/steps the calendar is one panel among several. */}
      {pluginHost.isCalendarActive && (
        <>
          <CalendarHeader cal={cal} />

          {cal.view === 'day' && (
            <DayGrid
              weeks={cal.weeks}
              weekdayLabels={cal.weekdayLabels}
              maxBadgesPerDay={maxBadgesPerDay}
              weekends={cal.weekends}
              tintWeekends={tintWeekends}
              onSelect={handleDaySelect}
              onHover={cal.selectionMode === 'range' ? cal.hoverDay : undefined}
            />
          )}
          {cal.view === 'month' && (
            <MonthView options={cal.monthOptions} onSelect={cal.selectMonth} />
          )}
          {cal.view === 'year' && (
            <YearView options={cal.yearOptions} onSelect={cal.selectYear} />
          )}
        </>
      )}

      {pluginHost.renderActivePanel()}

      {pluginHost.renderSlot('panel')}

      {showFooter && (
        <CalendarFooter
          // «امروز» would jump a grid the user cannot see.
          showToday={showToday && pluginHost.isCalendarActive}
          onToday={cal.goToToday}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
          // Steps: بعدی until the last panel, قبلی once past the first.
          onNext={
            pluginLayout === 'steps' && pluginHost.hasNextPanel
              ? pluginHost.goNext
              : undefined
          }
          onBack={
            pluginLayout === 'steps' && pluginHost.canGoBack
              ? pluginHost.goBack
              : undefined
          }
          canGoNext={pluginHost.canGoNext}
        />
      )}

      {pluginHost.renderSlot('footer')}
    </div>
  );
}
