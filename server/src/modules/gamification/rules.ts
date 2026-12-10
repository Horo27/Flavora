/**
 * Regulile sistemului de puncte (U12, DOC3–DOC5). Le explică docs/gamification.md.
 * Deocamdată (A3 este în lista de rezervă) le stabilește echipa direct în acest fișier.
 * Sprint 3 implementează serviciul care le aplică (gamification.service.ts).
 */
import type { Difficulty, Rank, ReportReason } from '../../generated/prisma/enums.js';

export const POINTS = {
  cookedRecipe: { EASY: 10, MEDIUM: 15, HARD: 20 } satisfies Record<Difficulty, number>,
  /** autorul primește puncte când altcineva îi gătește rețeta cu succes */
  recipeCookedByOther: 5,
  usefulTip: 15,
  challengeParticipation: 20,
  challengeWin: 100,
  likeReceived: 1,
} as const;

export const LIMITS = {
  /** același autor poate acorda puncte de „sfat util” aceluiași utilizator de cel mult N ori pe lună */
  usefulTipsSamePairPerMonth: 3,
  /** punctele din aprecieri primite sunt plafonate zilnic (DOC5) */
  likePointsPerDay: 20,
  /** câte „Am gătit-o” punctate pe zi (anti-abuz) */
  cookedRecipesPerDay: 5,
} as const;

/** Pragurile rangurilor, în ordine crescătoare. */
export const RANKS: { rank: Rank; label: string; minPoints: number; unlocks: string }[] = [
  { rank: 'INCEPATOR', label: 'Începător', minPoints: 0, unlocks: 'Publici rețete, gătești și ceri ajutor' },
  { rank: 'AJUTOR_DE_BUCATAR', label: 'Ajutor de bucătar', minPoints: 100, unlocks: 'Poți răspunde la cereri de ajutor cu fotografii' },
  { rank: 'BUCATAR', label: 'Bucătar', minPoints: 300, unlocks: 'Raportările tale au prioritate mai mare' },
  { rank: 'SOUS_CHEF', label: 'Sous-chef', minPoints: 800, unlocks: 'Poți propune rețeta săptămânii' },
  { rank: 'BUCATAR_SEF', label: 'Bucătar-șef', minPoints: 2000, unlocks: 'Poți fi numit Influencer de administrator' },
];

export function rankForPoints(points: number): Rank {
  let current: Rank = 'INCEPATOR';
  for (const r of RANKS) if (points >= r.minPoints) current = r.rank;
  return current;
}

/**
 * Prioritatea unei raportări (M1), calculată la creare: valoarea motivului, plus un bonus dacă
 * raportorul are cel puțin rangul Bucătar (RANKS promite asta). Coada de moderare o ordonează descrescător.
 */
export const REPORT_PRIORITY = {
  reason: { FOOD_SAFETY: 100, COPYRIGHT: 50, ABUSE: 50, SPAM: 20, OTHER: 10 } satisfies Record<ReportReason, number>,
  trustedReporterBonus: 20,
  trustedReporterMinRank: 'BUCATAR' satisfies Rank,
} as const;

export const rankIndex = (rank: Rank) => RANKS.findIndex((r) => r.rank === rank);

export function reportPriority(reason: ReportReason, reporterRank: Rank): number {
  const trusted = rankIndex(reporterRank) >= rankIndex(REPORT_PRIORITY.trustedReporterMinRank);
  return REPORT_PRIORITY.reason[reason] + (trusted ? REPORT_PRIORITY.trustedReporterBonus : 0);
}

/** Câte „Am gătit-o” reușite cu o tehnică sunt necesare pentru fiecare nivel de insignă. */
export const TECHNIQUE_BADGE_THRESHOLDS = { BRONZE: 1, SILVER: 5, GOLD: 15 } as const;

const BADGE_TIER_NAMES = { BRONZE: 'bronz', SILVER: 'argint', GOLD: 'aur' } as const;

/** Cele trei insigne ale unei tehnici (bronz, argint, aur): în seed și la crearea unei tehnici din panou (A2). */
export function techniqueBadges(technique: string) {
  return (Object.keys(TECHNIQUE_BADGE_THRESHOLDS) as (keyof typeof TECHNIQUE_BADGE_THRESHOLDS)[]).map((tier) => {
    const threshold = TECHNIQUE_BADGE_THRESHOLDS[tier];
    return {
      tier,
      data: {
        kind: 'TECHNIQUE' as const,
        name: `${technique} – ${BADGE_TIER_NAMES[tier]}`,
        description: `${threshold === 1 ? '1 rețetă gătită' : `${threshold} rețete gătite`} cu tehnica „${technique}”`,
        threshold,
      },
    };
  });
}
