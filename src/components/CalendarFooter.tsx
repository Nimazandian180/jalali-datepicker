'use client';

import { cn } from '../utils/cn';
import styles from './JalaliDatePicker.module.css';

interface CalendarFooterProps {
  showToday: boolean;
  onToday: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** `'steps'` only: offers «بعدی» instead of «تأیید». */
  onNext?: () => void;
  /** `'steps'` only. When set, «قبلی» replaces «لغو». */
  onBack?: () => void;
  /** Greys out «بعدی» until the current step has what it needs (a date). */
  canGoNext?: boolean;
}

export function CalendarFooter({
  showToday,
  onToday,
  onConfirm,
  onCancel,
  onNext,
  onBack,
  canGoNext = true,
}: CalendarFooterProps) {
  return (
    <div className={styles.footer}>
      {/* Under dir="rtl" امروز sits right; the pair on the left is ordered so
          the primary action lands furthest left. */}
      {showToday && (
        <button
          type="button"
          className={cn(styles.button, styles.buttonGhost)}
          onClick={onToday}
        >
          امروز
        </button>
      )}
      <span className={styles.footerGrow} />

      {/* Past the first step the useful escape is "go back", not "cancel". */}
      {onBack ? (
        <button
          type="button"
          className={cn(styles.button, styles.buttonGhost)}
          onClick={onBack}
        >
          قبلی
        </button>
      ) : (
        <button
          type="button"
          className={cn(styles.button, styles.buttonGhost)}
          onClick={onCancel}
        >
          لغو
        </button>
      )}

      {onNext ? (
        <button
          type="button"
          className={cn(styles.button, styles.buttonPrimary)}
          disabled={!canGoNext}
          onClick={onNext}
        >
          بعدی
        </button>
      ) : (
        <button
          type="button"
          className={cn(styles.button, styles.buttonPrimary)}
          onClick={onConfirm}
        >
          تأیید
        </button>
      )}
    </div>
  );
}
