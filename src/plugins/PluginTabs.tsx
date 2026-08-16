'use client';

/**
 * The strip at the top of the card under `'tabs'` and `'steps'`. One component
 * for both: they differ only in that steps disables panels the user has not
 * reached, which a disabled tab conveys to assistive tech too.
 */
import type { PluginLayout } from './types';
import type { PluginPanel } from './usePlugins';
import { toPersianDigits } from '../format/digits';
import { cn } from '../utils/cn';
import styles from '../components/JalaliDatePicker.module.css';

interface PluginTabsProps {
  panels: readonly PluginPanel[];
  layout: PluginLayout;
}

export function PluginTabs({ panels, layout }: PluginTabsProps) {
  if (panels.length < 2) return null;

  return (
    <div
      className={styles.pluginTabs}
      role="tablist"
      aria-label={layout === 'steps' ? 'مراحل انتخاب' : 'نمای انتخاب'}
    >
      {panels.map((panel, index) => (
        <button
          key={panel.key}
          type="button"
          role="tab"
          aria-selected={panel.isActive}
          disabled={!panel.isReachable}
          className={cn(
            styles.pluginTab,
            panel.isActive && styles.pluginTabActive,
          )}
          onClick={panel.select}
        >
          {/* Numbered, so the order reads as an order. */}
          {layout === 'steps' && (
            <span className={styles.pluginTabIndex} aria-hidden="true">
              {toPersianDigits(index + 1)}
            </span>
          )}
          {panel.label}
        </button>
      ))}
    </div>
  );
}
