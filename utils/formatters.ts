import { format, formatDistanceToNow, parseISO } from 'date-fns';

/**
 * Format an ISO date string to a human-readable format.
 * e.g. "Jun 12, 2026"
 */
export function formatDate(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
  return format(date, 'MMM d, yyyy');
}

/**
 * Format a date as relative time, e.g. "2 days ago"
 */
export function formatRelative(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
  return formatDistanceToNow(date, { addSuffix: true });
}

/**
 * Format bytes to a human-readable string.
 * e.g. 1048576 → "1.0 MB"
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Truncate text to a max length with ellipsis.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Convert enum value to a display label.
 * e.g. "FULL_STACK" → "Full Stack"
 */
export function enumToLabel(value: string): string {
  return value
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Pluralize a word based on count.
 */
export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural ?? singular + 's'}`;
}

/**
 * Generate initials from a name.
 * e.g. "Prince Dubey" → "PD"
 */
export function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Detect the browser's local IANA timezone using Intl.DateTimeFormat.
 */
export function getUserTimeZone(): string | undefined {
  if (typeof Intl === 'undefined' || typeof Intl.DateTimeFormat !== 'function') {
    return undefined;
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Calculate the 24-hour local hour (0-23) for a given Date in the specified or detected timezone.
 */
export function getLocalHour(date: Date = new Date(), timeZone?: string): number {
  const tz = timeZone ?? getUserTimeZone();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hourPart = parts.find((p) => p.type === 'hour')?.value;
  const hour = hourPart !== undefined ? Number(hourPart) : date.getHours();
  return Number.isNaN(hour) ? date.getHours() : hour % 24;
}

/**
 * Return a time-of-day greeting based on the user's local timezone:
 * - 05:00 – 11:59: Good morning
 * - 12:00 – 16:59: Good afternoon
 * - 17:00 – 23:59: Good evening
 * - 00:00 – 04:59: Hello
 */
export function getTimeBasedGreeting(date: Date = new Date(), timeZone?: string): string {
  const hour = getLocalHour(date, timeZone);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17) return 'Good evening';
  return 'Hello';
}
