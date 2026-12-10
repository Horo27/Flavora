import type { NotificationType } from '../core/api/models';
import { countText, formatDate } from './labels';

/** Iconița Material a fiecărui tip de notificare (U15). */
export const NOTIFICATION_ICONS: Record<NotificationType, string> = {
  COMMENT: 'chat',
  HELP_REQUEST: 'help',
  HELP_ANSWER: 'forum',
  USEFUL_TIP: 'push_pin',
  BADGE: 'military_tech',
  RANK_UP: 'trending_up',
  REPORT_DECISION: 'gavel',
  CHALLENGE: 'emoji_events',
  FOLLOW: 'person_add',
  NEW_RECIPE: 'restaurant_menu',
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** „acum”, „acum 5 minute”, „acum o oră”, „ieri”, „acum 3 zile”, apoi data: „2 decembrie 2026”. */
export function timeAgo(iso: string, now = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  if (diff < MINUTE) return 'acum';
  if (diff < HOUR) {
    const m = Math.floor(diff / MINUTE);
    return m === 1 ? 'acum un minut' : `acum ${countText(m, 'minut', 'minute')}`;
  }
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    return h === 1 ? 'acum o oră' : `acum ${countText(h, 'oră', 'ore')}`;
  }
  const d = Math.floor(diff / DAY);
  if (d === 1) return 'ieri';
  if (d < 7) return `acum ${d} zile`;
  return formatDate(iso);
}

/** „9+” peste 9, ca insigna clopoțelului să rămână mică. */
export function unreadBadge(n: number): string | null {
  if (n <= 0) return null;
  return n > 9 ? '9+' : String(n);
}
