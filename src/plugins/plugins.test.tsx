// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { JalaliDatePicker } from '../components/JalaliDatePicker';
import type { JalaliDatePickerPlugin } from './types';

const TODAY = { year: 1405, month: 5, day: 17 };

// These tests drive real state updates (plugin setState, then confirm), so
// React has to be told this is an act() environment or it warns and batches
// differently than the browser does.
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement | null = null;

afterEach(() => {
  container?.remove();
  container = null;
});

/** Mount into a real DOM so clicks and plugin state updates actually run. */
function render(ui: React.ReactElement): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  return container;
}

function click(el: Element | null | undefined) {
  act(() => {
    (el as HTMLElement).click();
  });
}

/** The button for a given day key in the grid. */
const dayButton = (host: HTMLElement, key: string) =>
  host.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);

/** The first button whose label is exactly `text`. */
const buttonText = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === text);

/** The footer's تأیید button (last button in the card). */
const confirmButton = (host: HTMLElement) => buttonText(host, 'تأیید');

interface TimeState {
  hour: number;
}

/** A minimal stand-in for a real add-on: renders a control, extends the value. */
function fakeTimePlugin(
  slot: 'header' | 'panel' | 'footer' = 'panel',
): JalaliDatePickerPlugin<TimeState, { hour: number }> {
  return {
    name: 'fake-time',
    slot,
    initialState: { hour: 9 },
    render: (ctx) => (
      <button
        type="button"
        data-testid="bump-hour"
        onClick={() => ctx.setState({ hour: ctx.state.hour + 1 })}
      >
        {ctx.state.hour}
      </button>
    ),
    extendValue: (_value, state) => ({ hour: state.hour }),
  };
}

describe('plugin rendering', () => {
  it('renders a plugin into the panel slot', () => {
    const html = renderToStaticMarkup(
      <JalaliDatePicker today={TODAY} plugins={[fakeTimePlugin()]} />,
    );
    expect(html).toContain('data-testid="bump-hour"');
  });

  it('renders nothing extra when no plugins are passed', () => {
    const html = renderToStaticMarkup(<JalaliDatePicker today={TODAY} />);
    expect(html).not.toMatch(/pluginSlot/);
  });

  it.each(['header', 'panel', 'footer'] as const)(
    'places the plugin in the %s slot',
    (slot) => {
      const host = render(
        <JalaliDatePicker today={TODAY} plugins={[fakeTimePlugin(slot)]} />,
      );
      const wrapper = host.querySelector('[class*="pluginSlot"]');
      expect(wrapper).not.toBeNull();
      expect(
        wrapper?.querySelector('[data-testid="bump-hour"]'),
      ).not.toBeNull();
    },
  );
});

describe('plugin state', () => {
  it('stores state on the plugin’s behalf and re-renders on setState', () => {
    const host = render(
      <JalaliDatePicker today={TODAY} plugins={[fakeTimePlugin()]} />,
    );
    const button = host.querySelector('[data-testid="bump-hour"]')!;
    expect(button.textContent).toBe('9');
    click(button);
    expect(host.querySelector('[data-testid="bump-hour"]')!.textContent).toBe(
      '10',
    );
  });

  it('survives a view switch, since the picker owns the state', () => {
    const host = render(
      <JalaliDatePicker today={TODAY} plugins={[fakeTimePlugin('footer')]} />,
    );
    click(host.querySelector('[data-testid="bump-hour"]'));
    // Header label toggles the month view, unmounting the grid but not the slot.
    click(host.querySelector('[class*="headerLabel"]'));
    expect(host.querySelector('[data-testid="bump-hour"]')!.textContent).toBe(
      '10',
    );
  });
});

describe('extendValue', () => {
  it('merges plugin fields into the confirmed value', () => {
    const onConfirm = vi.fn();
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        defaultValue={TODAY}
        plugins={[fakeTimePlugin()]}
        onConfirm={onConfirm}
      />,
    );
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith({ ...TODAY, hour: 9 });
  });

  it('reflects updated plugin state at confirm time', () => {
    const onConfirm = vi.fn();
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        defaultValue={TODAY}
        plugins={[fakeTimePlugin()]}
        onConfirm={onConfirm}
      />,
    );
    click(host.querySelector('[data-testid="bump-hour"]'));
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith({ ...TODAY, hour: 10 });
  });

  it('extends the value passed to onChange in instant mode', () => {
    const onChange = vi.fn();
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        mode="instant"
        plugins={[fakeTimePlugin()]}
        onChange={onChange}
      />,
    );
    click(dayButton(host, '1405-5-20'));
    expect(onChange).toHaveBeenCalledWith({
      year: 1405,
      month: 5,
      day: 20,
      hour: 9,
    });
  });

  it('re-emits in instant mode when only the plugin state changed', () => {
    const onChange = vi.fn();
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        mode="instant"
        defaultValue={TODAY}
        plugins={[fakeTimePlugin()]}
        onChange={onChange}
      />,
    );
    onChange.mockClear();
    click(host.querySelector('[data-testid="bump-hour"]'));
    expect(onChange).toHaveBeenCalledWith({ ...TODAY, hour: 10 });
  });

  it('does not fire onChange for the initial plugin state', () => {
    const onChange = vi.fn();
    render(
      <JalaliDatePicker
        today={TODAY}
        mode="instant"
        defaultValue={TODAY}
        plugins={[fakeTimePlugin()]}
        onChange={onChange}
      />,
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('applies plugins in order, later ones winning a shared key', () => {
    const onConfirm = vi.fn();
    const first: JalaliDatePickerPlugin<undefined, { tag: string }> = {
      name: 'first',
      extendValue: () => ({ tag: 'first' }),
    };
    const second: JalaliDatePickerPlugin<undefined, { tag: string }> = {
      name: 'second',
      extendValue: () => ({ tag: 'second' }),
    };
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        defaultValue={TODAY}
        plugins={[first, second]}
        onConfirm={onConfirm}
      />,
    );
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith({ ...TODAY, tag: 'second' });
  });

  it('hands onConfirm null when nothing is selected, without calling extendValue', () => {
    const onConfirm = vi.fn();
    const extendValue = vi.fn(() => ({ hour: 1 }));
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        plugins={[{ name: 'x', extendValue }]}
        onConfirm={onConfirm}
      />,
    );
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith(null);
    expect(extendValue).not.toHaveBeenCalled();
  });
});

/** The tab/step strip entries. */
const tabs = (host: HTMLElement) => [
  ...host.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
];

const tabByLabel = (host: HTMLElement, label: string) =>
  tabs(host).find((el) => el.textContent?.includes(label));

/** True when the calendar grid is on screen. */
const gridVisible = (host: HTMLElement) =>
  host.querySelector('[data-key]') !== null;

const pluginVisible = (host: HTMLElement) =>
  host.querySelector('[data-testid="bump-hour"]') !== null;

const named = (slot: 'header' | 'panel' | 'footer' = 'panel') => ({
  ...fakeTimePlugin(slot),
  title: 'ساعت',
});

describe('layout: inline (default)', () => {
  it('shows the calendar and the plugin at once, with no tabs', () => {
    const host = render(<JalaliDatePicker today={TODAY} plugins={[named()]} />);
    expect(gridVisible(host)).toBe(true);
    expect(pluginVisible(host)).toBe(true);
    expect(tabs(host)).toHaveLength(0);
  });
});

describe('layout: tabs', () => {
  it('renders one tab per panel, calendar first', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named()]}
      />,
    );
    expect(tabs(host).map((el) => el.textContent)).toEqual(['تاریخ', 'ساعت']);
  });

  it('takes a custom calendar title', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        calendarTitle="روز"
        plugins={[named()]}
      />,
    );
    expect(tabs(host)[0].textContent).toBe('روز');
  });

  it('shows the calendar first and the plugin only once selected', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named()]}
      />,
    );
    expect(gridVisible(host)).toBe(true);
    expect(pluginVisible(host)).toBe(false);

    click(tabByLabel(host, 'ساعت'));
    expect(gridVisible(host)).toBe(false);
    expect(pluginVisible(host)).toBe(true);
  });

  it('lets the user switch back and forth freely, with no date picked', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named()]}
      />,
    );
    // No selection at all — tabs are not gated on one.
    expect(tabByLabel(host, 'ساعت')!.disabled).toBe(false);
    click(tabByLabel(host, 'ساعت'));
    click(tabByLabel(host, 'تاریخ'));
    expect(gridVisible(host)).toBe(true);
  });

  it('marks the active tab with aria-selected', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named()]}
      />,
    );
    expect(tabs(host)[0].getAttribute('aria-selected')).toBe('true');
    click(tabByLabel(host, 'ساعت'));
    expect(tabs(host)[1].getAttribute('aria-selected')).toBe('true');
  });

  it('keeps plugin state across a tab switch', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named()]}
      />,
    );
    click(tabByLabel(host, 'ساعت'));
    click(host.querySelector('[data-testid="bump-hour"]'));
    click(tabByLabel(host, 'تاریخ'));
    click(tabByLabel(host, 'ساعت'));
    expect(host.querySelector('[data-testid="bump-hour"]')!.textContent).toBe(
      '10',
    );
  });

  it('still merges the plugin value on confirm', () => {
    const onConfirm = vi.fn();
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        defaultValue={TODAY}
        plugins={[named()]}
        onConfirm={onConfirm}
      />,
    );
    click(tabByLabel(host, 'ساعت'));
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith({ ...TODAY, hour: 9 });
  });

  it('ignores the slot, rendering the plugin once as a panel', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="tabs"
        plugins={[named('footer')]}
      />,
    );
    click(tabByLabel(host, 'ساعت'));
    expect(host.querySelectorAll('[data-testid="bump-hour"]')).toHaveLength(1);
  });
});

describe('layout: steps', () => {
  const stepsPicker = (extra: Record<string, unknown> = {}) => (
    <JalaliDatePicker
      today={TODAY}
      pluginLayout="steps"
      plugins={[named()]}
      {...extra}
    />
  );

  it('numbers the steps', () => {
    const host = render(stepsPicker());
    expect(tabs(host)[0].textContent).toBe('۱تاریخ');
    expect(tabs(host)[1].textContent).toBe('۲ساعت');
  });

  it('locks the later step until a date exists', () => {
    const host = render(stepsPicker());
    expect(tabs(host)[1].disabled).toBe(true);
    click(dayButton(host, '1405-5-20'));
    expect(tabs(host)[1].disabled).toBe(false);
  });

  it('advances by itself once a day is picked', () => {
    const host = render(stepsPicker());
    expect(gridVisible(host)).toBe(true);
    click(dayButton(host, '1405-5-20'));
    expect(gridVisible(host)).toBe(false);
    expect(pluginVisible(host)).toBe(true);
  });

  it('does not advance when a day is re-picked from a later step', () => {
    const host = render(stepsPicker({ defaultValue: TODAY }));
    // Already advanced past the calendar…
    click(tabs(host)[1]);
    expect(pluginVisible(host)).toBe(true);
    // …and going back then picking again lands on the time step once more,
    // rather than bouncing further forward.
    click(tabs(host)[0]);
    click(dayButton(host, '1405-5-20'));
    expect(pluginVisible(host)).toBe(true);
  });

  it('waits for the end of a range before advancing', () => {
    const host = render(
      <JalaliDatePicker
        today={TODAY}
        pluginLayout="steps"
        selectionMode="range"
        plugins={[named()]}
      />,
    );
    click(dayButton(host, '1405-5-10'));
    expect(gridVisible(host)).toBe(true); // still picking the end
    click(dayButton(host, '1405-5-14'));
    expect(pluginVisible(host)).toBe(true);
  });

  it('offers بعدی instead of تأیید until the last step', () => {
    const host = render(stepsPicker());
    expect(buttonText(host, 'بعدی')).toBeDefined();
    expect(buttonText(host, 'تأیید')).toBeUndefined();
    click(dayButton(host, '1405-5-20'));
    expect(buttonText(host, 'تأیید')).toBeDefined();
    expect(buttonText(host, 'بعدی')).toBeUndefined();
  });

  it('disables بعدی until the step is satisfied', () => {
    const host = render(stepsPicker());
    expect(buttonText(host, 'بعدی')!.disabled).toBe(true);
  });

  it('swaps لغو for قبلی past the first step, and goes back', () => {
    const host = render(stepsPicker());
    expect(buttonText(host, 'لغو')).toBeDefined();
    click(dayButton(host, '1405-5-20'));
    expect(buttonText(host, 'لغو')).toBeUndefined();
    click(buttonText(host, 'قبلی'));
    expect(gridVisible(host)).toBe(true);
  });

  it('hides امروز while a plugin panel is showing', () => {
    const host = render(stepsPicker());
    expect(buttonText(host, 'امروز')).toBeDefined();
    click(dayButton(host, '1405-5-20'));
    expect(buttonText(host, 'امروز')).toBeUndefined();
  });

  it('confirms the merged value from the last step', () => {
    const onConfirm = vi.fn();
    const host = render(stepsPicker({ onConfirm }));
    click(dayButton(host, '1405-5-20'));
    click(confirmButton(host));
    expect(onConfirm).toHaveBeenCalledWith({
      year: 1405,
      month: 5,
      day: 20,
      hour: 9,
    });
  });
});

describe('plugin context', () => {
  it('exposes the staged selection and can drive confirm/cancel', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const seen: Array<string | null> = [];
    const probe: JalaliDatePickerPlugin<undefined> = {
      name: 'probe',
      render: (ctx) => {
        const selection = ctx.selection as { day: number } | null;
        seen.push(selection ? String(selection.day) : null);
        return (
          <>
            <button
              type="button"
              data-testid="plugin-confirm"
              onClick={ctx.confirm}
            >
              ok
            </button>
            <button
              type="button"
              data-testid="plugin-cancel"
              onClick={ctx.cancel}
              disabled={ctx.isEmpty}
            >
              no
            </button>
          </>
        );
      },
    };

    const host = render(
      <JalaliDatePicker
        today={TODAY}
        plugins={[probe]}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    // Empty at first, so the plugin's cancel button is disabled.
    expect(
      host.querySelector<HTMLButtonElement>('[data-testid="plugin-cancel"]')!
        .disabled,
    ).toBe(true);

    click(dayButton(host, '1405-5-20'));
    expect(seen.at(-1)).toBe('20');

    click(host.querySelector('[data-testid="plugin-confirm"]'));
    expect(onConfirm).toHaveBeenCalledWith({ year: 1405, month: 5, day: 20 });

    click(host.querySelector('[data-testid="plugin-cancel"]'));
    expect(onCancel).toHaveBeenCalled();
  });
});
