/**
 * Plugin contract.
 *
 * A plugin is a plain object that can `render()` into one of the picker's slots
 * and/or `extendValue()` the selection with extra fields. That is the whole
 * surface — a time picker, a timezone selector and a quick-ranges sidebar are
 * all the same shape, and none requires this package to know they exist.
 *
 * The contract is structural, so a plugin package can declare a matching
 * interface of its own and never depend on this one at runtime.
 */
import type { ReactNode } from 'react';

import type { CalendarView, JalaliDate, JalaliRange } from '../core/types';
import type {
  CommitMode,
  JalaliSelection,
  SelectionKind,
} from '../react/useJalaliCalendar';

/**
 * Where a plugin's `render()` output goes: `'header'` above the navigation,
 * `'panel'` between the grid and the footer (the default), `'footer'` below it.
 */
export type PluginSlot = 'header' | 'panel' | 'footer';

/**
 * How the picker arranges its plugins.
 *
 * - `'inline'` — each plugin in its {@link PluginSlot}, all visible. Default.
 * - `'tabs'`   — calendar and plugins as sibling tabs, one at a time.
 * - `'steps'`  — the same, but ordered, with «بعدی»/«قبلی» in the footer and
 *   automatic advance once a date is picked.
 *
 * Only plugins with a `render` become a tab or step; slots are ignored there.
 */
export type PluginLayout = 'inline' | 'tabs' | 'steps';

/** What a plugin is handed on every render. */
export interface PluginContext<TState = unknown> {
  /** This plugin's state, as last set (or its `initialState`). */
  state: TState;
  /** Replace this plugin's state. Accepts a value or an updater, like `useState`. */
  setState: (next: TState | ((current: TState) => TState)) => void;
  /**
   * The *staged* selection — what the grid is currently highlighting. In
   * `'confirm'` mode this is the draft, not the committed value.
   */
  selection: JalaliSelection;
  /** `'single'` or `'range'`, as configured on the picker. */
  selectionMode: SelectionKind;
  /** The sub-view the calendar is showing right now. */
  view: CalendarView;
  /** What the picker treats as today (`null` when the consumer marked no day). */
  today: JalaliDate | null;
  /** `'instant'` commits on click; `'confirm'` stages until تأیید. */
  mode: CommitMode;
  /** True while no day is staged — useful for disabling a plugin's own controls. */
  isEmpty: boolean;
  /** Commit the picker's selection, exactly as pressing تأیید does. */
  confirm: () => void;
  /** Revert to the committed value, exactly as pressing لغو does. */
  cancel: () => void;

  // ----- tabs / steps -----
  /** How the picker is arranging its plugins. */
  layout: PluginLayout;
  /**
   * Whether this plugin is the visible panel — always `true` under `'inline'`.
   * Check it before autofocusing or starting a timer.
   */
  isActive: boolean;
  /** Move to the next panel — the calendar counts as the first. */
  goNext: () => void;
  /** Move to the previous panel. */
  goBack: () => void;
}

/**
 * A picker plugin.
 *
 * @typeParam TState - Whatever this plugin wants to remember between renders.
 *   The picker stores it, keyed by `name`, so the plugin needs no state of its
 *   own and survives the picker re-rendering around it.
 * @typeParam TExtra - The object `extendValue` merges into the emitted value.
 *   It flows into the picker's `onChange` / `onConfirm` types, so a consumer
 *   passing a time plugin gets `{ ...date, hour, minute }` inferred for free.
 */
export interface JalaliDatePickerPlugin<
  TState = unknown,
  TExtra extends object = object,
> {
  /** Stable id; the picker files this plugin's state under it. Must be unique. */
  name: string;
  /** Where `render()` output goes under `'inline'`. Default `'panel'`. */
  slot?: PluginSlot;
  /** Label for the tab or step. Falls back to `name`, which is rarely presentable. */
  title?: string;
  /** Starting state. Pass a function for lazy/expensive initialisation. */
  initialState?: TState | (() => TState);
  /** Draw the plugin's UI. Omit for a plugin that only transforms the value. */
  render?(ctx: PluginContext<TState>): ReactNode;
  /**
   * Merge extra fields into the emitted value, in plugin order — a later plugin
   * wins a shared key. Never called with a null selection.
   */
  extendValue?(value: JalaliDate | JalaliRange, state: TState): TExtra;
}

/**
 * A plugin whose state type the picker need not know. Erasing `TState` is sound
 * (the picker only stores and returns it); `TExtra` shapes the callbacks.
 */
export type AnyJalaliDatePickerPlugin<TExtra extends object = object> =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  JalaliDatePickerPlugin<any, TExtra>;
