'use client';

/**
 * Plugin host: owns per-plugin state, renders the slots or panels, and folds
 * every `extendValue` into the emitted selection.
 *
 * State lives here so a plugin stays a plain object — no hooks, no identity to
 * preserve, and nothing lost when the picker re-renders or switches views.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { CalendarView, JalaliDate, JalaliRange } from '../core/types';
import type {
  CommitMode,
  JalaliSelection,
  SelectionKind,
} from '../react/useJalaliCalendar';
import styles from '../components/JalaliDatePicker.module.css';
import type {
  AnyJalaliDatePickerPlugin,
  PluginLayout,
  PluginSlot,
} from './types';

const NO_PLUGINS: readonly AnyJalaliDatePickerPlugin<never>[] = [];

function resolveInitialState(
  plugin: AnyJalaliDatePickerPlugin<never>,
): unknown {
  const initial = plugin.initialState;
  return typeof initial === 'function' ? (initial as () => unknown)() : initial;
}

interface UsePluginsOptions<TExtra extends object> {
  plugins?: readonly AnyJalaliDatePickerPlugin<TExtra>[];
  layout?: PluginLayout;
  /** The tab/step label for the calendar itself. */
  calendarTitle?: string;
  selection: JalaliSelection;
  selectionMode: SelectionKind;
  view: CalendarView;
  today: JalaliDate | null;
  mode: CommitMode;
  confirm: () => void;
  cancel: () => void;
  /**
   * Called when a plugin changes its state while the picker is in `'instant'`
   * mode, so the consumer sees the newly extended value without waiting for a
   * تأیید that instant mode never asks for.
   */
  onInstantChange: () => void;
}

/** One entry in the tab strip / step indicator. Index 0 is always the calendar. */
export interface PluginPanel {
  key: string;
  label: string;
  isActive: boolean;
  /** False for a step the user has not reached yet (steps only). */
  isReachable: boolean;
  select: () => void;
}

interface UsePluginsResult<TExtra extends object> {
  /** True when at least one plugin is configured. */
  active: boolean;
  /** Fold every plugin's `extendValue` into a selection. Null passes through. */
  extend: <T extends JalaliDate | JalaliRange>(
    value: T | null,
  ) => (T & TExtra) | null;
  /** Render everything assigned to one slot (null when that slot is empty). */
  renderSlot: (slot: PluginSlot) => ReactNode;

  // ----- tabs / steps -----
  /** True when the layout shows one panel at a time. */
  isPaged: boolean;
  /** The panels, calendar first. Empty unless paged. */
  panels: PluginPanel[];
  /** 0 = calendar, 1..n = the nth renderable plugin. */
  activeIndex: number;
  /** True when the calendar itself is the visible panel. */
  isCalendarActive: boolean;
  /** Render the active plugin's panel (null while the calendar is showing). */
  renderActivePanel: () => ReactNode;
  goNext: () => void;
  goBack: () => void;
  /** There is a panel after this one — i.e. this is not the last step. */
  hasNextPanel: boolean;
  /** …and the user is allowed to move to it right now. */
  canGoNext: boolean;
  canGoBack: boolean;
  /**
   * Tell the host a date was just picked, so `'steps'` can advance on its own.
   * A no-op in every other layout.
   */
  notifyDatePicked: () => void;
}

export function usePlugins<TExtra extends object>({
  plugins = NO_PLUGINS as readonly AnyJalaliDatePickerPlugin<TExtra>[],
  layout = 'inline',
  calendarTitle = 'تاریخ',
  selection,
  selectionMode,
  view,
  today,
  mode,
  confirm,
  cancel,
  onInstantChange,
}: UsePluginsOptions<TExtra>): UsePluginsResult<TExtra> {
  const [store, setStore] = useState<Record<string, unknown>>({});

  // Read through to `initialState` rather than seeding up front, so a plugin
  // added after mount needs no effect and no extra render.
  const stateOf = (plugin: AnyJalaliDatePickerPlugin<TExtra>): unknown =>
    plugin.name in store
      ? store[plugin.name]
      : resolveInitialState(plugin as AnyJalaliDatePickerPlugin<never>);

  const setStateOf = useCallback(
    (plugin: AnyJalaliDatePickerPlugin<TExtra>, next: unknown) => {
      setStore((current) => {
        const previous =
          plugin.name in current
            ? current[plugin.name]
            : resolveInitialState(plugin as AnyJalaliDatePickerPlugin<never>);
        const value =
          typeof next === 'function'
            ? (next as (state: unknown) => unknown)(previous)
            : next;
        if (Object.is(previous, value)) return current;
        return { ...current, [plugin.name]: value };
      });
    },
    [],
  );

  // In a ref so a new handler identity never re-fires the effect.
  const notifyRef = useRef(onInstantChange);
  notifyRef.current = onInstantChange;
  const isInstant = mode === 'instant';
  const mounted = useRef(false);

  useEffect(() => {
    // Skip mount: firing onChange here would emit a value nobody picked.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (isInstant) notifyRef.current();
  }, [store, isInstant]);

  const extend = <T extends JalaliDate | JalaliRange>(
    value: T | null,
  ): (T & TExtra) | null => {
    if (!value) return null;
    let extended: JalaliDate | JalaliRange = value;
    for (const plugin of plugins) {
      if (!plugin.extendValue) continue;
      extended = { ...extended, ...plugin.extendValue(value, stateOf(plugin)) };
    }
    return extended as T & TExtra;
  };

  // ----- paging (tabs / steps) ---------------------------------------------

  // Only plugins that draw something can be a tab or a step.
  const pageable = plugins.filter((plugin) => plugin.render);
  const isPaged = layout !== 'inline' && pageable.length > 0;
  // Index 0 is the calendar; 1..n are `pageable`.
  const pageCount = pageable.length + 1;

  const [requestedIndex, setRequestedIndex] = useState(0);
  // Clamped, not stored blindly: the array can shrink and blank the card.
  const activeIndex = isPaged ? Math.min(requestedIndex, pageCount - 1) : 0;

  // How far the user is allowed to jump ahead in `'steps'`. Tabs are free.
  const furthestReached =
    layout === 'steps' && selection == null ? 0 : pageCount - 1;

  const goTo = useCallback((index: number) => {
    setRequestedIndex(Math.max(0, index));
  }, []);

  const goNext = useCallback(
    () => setRequestedIndex((current) => Math.min(current + 1, pageCount - 1)),
    [pageCount],
  );
  const goBack = useCallback(
    () => setRequestedIndex((current) => Math.max(current - 1, 0)),
    [],
  );

  /**
   * `'steps'` moves on by itself once a date exists — that is the point of the
   * mode. Only from the calendar and only forwards, so re-picking a day from a
   * later step does not yank the panel around.
   */
  const notifyDatePicked = useCallback(() => {
    if (layout !== 'steps') return;
    setRequestedIndex((current) => (current === 0 ? 1 : current));
  }, [layout]);

  const contextFor = (
    plugin: AnyJalaliDatePickerPlugin<TExtra>,
    isActive: boolean,
  ) => ({
    state: stateOf(plugin),
    setState: (next: unknown) => setStateOf(plugin, next),
    selection,
    selectionMode,
    view,
    today,
    mode,
    isEmpty: selection == null,
    confirm,
    cancel,
    layout,
    isActive,
    goNext,
    goBack,
  });

  const renderSlot = (slot: PluginSlot): ReactNode => {
    // Under tabs/steps a plugin is a panel; rendering it here too would double it.
    if (isPaged) return null;
    const inSlot = plugins.filter(
      (plugin) => (plugin.slot ?? 'panel') === slot && plugin.render,
    );
    if (inSlot.length === 0) return null;
    return (
      <div className={styles.pluginSlot}>
        {inSlot.map((plugin) => (
          <div key={plugin.name} className={styles.plugin}>
            {plugin.render?.(contextFor(plugin, true))}
          </div>
        ))}
      </div>
    );
  };

  const renderActivePanel = (): ReactNode => {
    if (!isPaged || activeIndex === 0) return null;
    const plugin = pageable[activeIndex - 1];
    if (!plugin) return null;
    return (
      <div className={styles.pluginPanel}>
        {plugin.render?.(contextFor(plugin, true))}
      </div>
    );
  };

  const panels: PluginPanel[] = isPaged
    ? [
        {
          key: '__calendar__',
          label: calendarTitle,
          isActive: activeIndex === 0,
          isReachable: true,
          select: () => goTo(0),
        },
        ...pageable.map((plugin, index) => ({
          key: plugin.name,
          label: plugin.title ?? plugin.name,
          isActive: activeIndex === index + 1,
          isReachable: index + 1 <= furthestReached,
          select: () => goTo(index + 1),
        })),
      ]
    : [];

  return {
    active: plugins.length > 0,
    extend,
    renderSlot,
    isPaged,
    panels,
    activeIndex,
    isCalendarActive: !isPaged || activeIndex === 0,
    renderActivePanel,
    goNext,
    goBack,
    hasNextPanel: isPaged && activeIndex < pageCount - 1,
    canGoNext:
      isPaged && activeIndex < pageCount - 1 && activeIndex < furthestReached,
    canGoBack: isPaged && activeIndex > 0,
    notifyDatePicked,
  };
}
