/**
 * [INPUT]: none (pure local calendar date parsing and formatting helpers)
 * [OUTPUT]: exports resolvePosterDate, formatTodayIso, and formatSlashDate
 * [POS]: shared local-date resolver inside src/core/, preventing UTC drift across calendar, film-date, and author footers
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Resolves an optional `YYYY-MM-DD` custom date string in local time without UTC offset drift.
 * Falls back to `fallback` (or current local `Date`) when omitted or malformed.
 */
export function resolvePosterDate(customDate?: string, fallback?: Date): Date {
  const trimmed = customDate?.trim();
  if (trimmed) {
    const match = ISO_DATE_RE.exec(trimmed);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const candidate = new Date(year, month - 1, day, 12, 0, 0, 0);
        if (
          candidate.getFullYear() === year &&
          candidate.getMonth() === month - 1 &&
          candidate.getDate() === day
        ) {
          return candidate;
        }
      }
    }
  }
  return fallback ?? new Date();
}

/** Formats a local Date as `YYYY-MM-DD` for `<input type="date">` defaults. */
export function formatTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
