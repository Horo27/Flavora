/**
 * Calculele și textele pure ale gamification-ului (U9–U12), fără Angular, ca să poată fi testate direct.
 * Regulile (valori, praguri) vin de la server (GET /gamification/rules), nu sunt dublate aici.
 */
import type { CookOutcome, CookReward, MarkUsefulResult, RankRule, TechniqueProgress } from '../core/api/models';
import { BADGE_TIER_LABELS, countText, NO_POINTS_REASON_LABELS } from './labels';

/** Ca în server (cooking/schemas.ts). */
export const COOK_NOTE_MAX = 1000;

/**
 * Aceleași reguli ca pe server (cooking/service.ts): la „Mi-a ieșit” poza e obligatorie (e dovada
 * că ai gătit), la „Nu a ieșit” nota e obligatorie (descrie problema). Întoarce mesajul sau null.
 */
export function cookFormError(outcome: CookOutcome, hasPhoto: boolean, note: string): string | null {
  if (outcome === 'SUCCESS' && !hasPhoto) return 'Adaugă o fotografie cu ce ai gătit';
  if (outcome === 'FAILED' && !note.trim()) return 'Descrie ce nu a ieșit, ca ceilalți să te poată ajuta';
  if (note.trim().length > COOK_NOTE_MAX) return `Nota poate avea cel mult ${COOK_NOTE_MAX} de caractere`;
  return null;
}

/** „1 punct”, „15 puncte”, „20 de puncte”. */
export const pointsText = (n: number) => countText(n, 'punct', 'puncte');

/** „+15 puncte”, „−5 puncte”. */
export function signedPoints(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return sign + pointsText(Math.abs(n));
}

export interface RankProgress {
  current: RankRule;
  next: RankRule | null;
  pointsToGo: number;
  /** cât din drumul de la rangul curent la următorul ai parcurs, 0–100 */
  percent: number;
}

export function rankProgress(points: number, ranks: RankRule[]): RankProgress {
  const sorted = [...ranks].sort((a, b) => a.minPoints - b.minPoints);
  const index = Math.max(0, sorted.filter((r) => points >= r.minPoints).length - 1);
  const current = sorted[index];
  const next = sorted[index + 1] ?? null;
  if (!next) return { current, next, pointsToGo: 0, percent: 100 };
  const done = (points - current.minPoints) / (next.minPoints - current.minPoints);
  return { current, next, pointsToGo: next.minPoints - points, percent: Math.min(100, Math.max(0, Math.round(done * 100))) };
}

/** „Mai ai 90 de puncte până la Ajutor de bucătar.” */
export function rankProgressText(p: RankProgress): string {
  return p.next
    ? `Mai ai ${pointsText(p.pointsToGo)} până la ${p.next.label}.`
    : `Ai ajuns la cel mai înalt rang: ${p.current.label}.`;
}

/** Primul nivel de insignă încă neobținut la o tehnică, sau null dacă le ai pe toate. */
export function nextTier(t: TechniqueProgress) {
  return t.tiers.find((tier) => !tier.awardedAt) ?? null;
}

/** „2 din 5 pentru argint” sau „Toate nivelurile obținute”. */
export function techniqueProgressText(t: TechniqueProgress): string {
  const next = nextTier(t);
  if (!next) return 'Toate nivelurile obținute';
  return `${Math.min(t.recipesCooked, next.threshold)} din ${next.threshold} pentru ${BADGE_TIER_LABELS[next.tier]}`;
}

/**
 * Mesajul de după „Mi-a ieșit”:
 * „+10 puncte · Insignă nouă: Înăbușire – bronz · Ai urcat la rangul Ajutor de bucătar!”
 * sau, fără puncte, motivul: „Ai primit deja puncte pentru rețeta asta”.
 */
export function rewardMessage(reward: CookReward): string {
  const parts = [
    reward.points > 0
      ? signedPoints(reward.points)
      : reward.noPointsReason
        ? NO_POINTS_REASON_LABELS[reward.noPointsReason]
        : 'Fără puncte de data asta',
  ];
  const names = reward.badges.map((b) => b.name);
  if (names.length === 1) parts.push(`Insignă nouă: ${names[0]}`);
  if (names.length > 1) parts.push(`Insigne noi: ${names.join(', ')}`);
  if (reward.rankUp) parts.push(`Ai urcat la rangul ${reward.rankUp.label}!`);
  return parts.join(' · ');
}

/**
 * Mesajul pentru autorul rețetei, după ce a marcat un sfat util.
 * `limit` vine din reguli (LIMITS.usefulTipsSamePairPerMonth); fără el, mesajul nu spune numărul.
 */
export function usefulTipMessage(result: Pick<MarkUsefulResult, 'pointsAwarded' | 'limitReached' | 'alreadyMarked'>, answerer: string, limit?: number): string {
  if (result.alreadyMarked) return 'Răspunsul era deja marcat ca sfat util';
  if (result.limitReached) {
    const what = limit ? `limita de ${countText(limit, 'sfat punctat', 'sfaturi punctate')}` : 'limita de sfaturi punctate';
    return `Sfatul a fost fixat, dar ${answerer} a atins ${what} de la tine luna asta`;
  }
  return `Sfatul a fost fixat pe rețetă. ${answerer} a primit ${signedPoints(result.pointsAwarded)}`;
}
