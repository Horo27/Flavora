import type { RankRule, TechniqueProgress } from '../core/api/models';
import {
  cookFormError,
  nextTier,
  pointsText,
  rankProgress,
  rankProgressText,
  rewardMessage,
  signedPoints,
  techniqueProgressText,
  usefulTipMessage,
} from './gamification';

const RANKS: RankRule[] = [
  { rank: 'INCEPATOR', label: 'Începător', minPoints: 0, unlocks: 'a' },
  { rank: 'AJUTOR_DE_BUCATAR', label: 'Ajutor de bucătar', minPoints: 100, unlocks: 'b' },
  { rank: 'BUCATAR', label: 'Bucătar', minPoints: 300, unlocks: 'c' },
  { rank: 'SOUS_CHEF', label: 'Sous-chef', minPoints: 800, unlocks: 'd' },
  { rank: 'BUCATAR_SEF', label: 'Bucătar-șef', minPoints: 2000, unlocks: 'e' },
];

describe('cookFormError (aceleași reguli ca pe server)', () => {
  it('„Mi-a ieșit” cere poză, nota e opțională', () => {
    expect(cookFormError('SUCCESS', false, 'A ieșit bine')).toBe('Adaugă o fotografie cu ce ai gătit');
    expect(cookFormError('SUCCESS', true, '')).toBeNull();
  });

  it('„Nu a ieșit” cere notă, poza e opțională', () => {
    expect(cookFormError('FAILED', true, '   ')).toBe('Descrie ce nu a ieșit, ca ceilalți să te poată ajuta');
    expect(cookFormError('FAILED', false, 'S-a brânzit smântâna')).toBeNull();
  });

  it('nota are cel mult 1000 de caractere', () => {
    expect(cookFormError('SUCCESS', true, 'a'.repeat(1001))).toBe('Nota poate avea cel mult 1000 de caractere');
  });
});

describe('pointsText / signedPoints', () => {
  it('acordă corect numeralul', () => {
    expect(pointsText(1)).toBe('1 punct');
    expect(pointsText(15)).toBe('15 puncte');
    expect(pointsText(90)).toBe('90 de puncte');
    expect(signedPoints(10)).toBe('+10 puncte');
    expect(signedPoints(-5)).toBe('−5 puncte');
  });
});

describe('rankProgress', () => {
  it('Andrei după primul „Am gătit-o”: 10 puncte, mai are 90 până la Ajutor de bucătar', () => {
    const p = rankProgress(10, RANKS);
    expect(p).toMatchObject({ current: { rank: 'INCEPATOR' }, next: { rank: 'AJUTOR_DE_BUCATAR' }, pointsToGo: 90, percent: 10 });
    expect(rankProgressText(p)).toBe('Mai ai 90 de puncte până la Ajutor de bucătar.');
  });

  it('calculează procentul între rangul curent și următorul', () => {
    expect(rankProgress(425, RANKS)).toMatchObject({ current: { rank: 'BUCATAR' }, next: { rank: 'SOUS_CHEF' }, pointsToGo: 375, percent: 25 });
    expect(rankProgress(100, RANKS)).toMatchObject({ current: { rank: 'AJUTOR_DE_BUCATAR' }, percent: 0 });
    expect(rankProgressText(rankProgress(299, RANKS))).toBe('Mai ai 1 punct până la Bucătar.');
  });

  it('la ultimul rang nu există rang următor', () => {
    const p = rankProgress(2400, RANKS);
    expect(p).toMatchObject({ current: { rank: 'BUCATAR_SEF' }, next: null, pointsToGo: 0, percent: 100 });
    expect(rankProgressText(p)).toBe('Ai ajuns la cel mai înalt rang: Bucătar-șef.');
  });

  it('nu depinde de ordinea rangurilor și tratează punctele negative', () => {
    expect(rankProgress(-5, [...RANKS].reverse())).toMatchObject({ current: { rank: 'INCEPATOR' }, percent: 0, pointsToGo: 105 });
  });
});

describe('progresul pe tehnici', () => {
  const technique = (recipesCooked: number, earned: number): TechniqueProgress => ({
    id: 1,
    name: 'Înăbușire',
    recipesCooked,
    tiers: (['BRONZE', 'SILVER', 'GOLD'] as const).map((tier, i) => ({
      badgeId: i + 1,
      name: `Înăbușire – ${tier}`,
      tier,
      threshold: [1, 5, 15][i],
      awardedAt: i < earned ? '2026-12-09T10:00:00Z' : null,
    })),
  });

  it('arată nivelul următor', () => {
    expect(techniqueProgressText(technique(0, 0))).toBe('0 din 1 pentru bronz');
    expect(techniqueProgressText(technique(2, 1))).toBe('2 din 5 pentru argint');
    expect(nextTier(technique(2, 1))?.tier).toBe('SILVER');
  });

  it('insignele nu se retrag: argint obținut cu doar 4 rețete rămase arată progresul spre aur', () => {
    expect(techniqueProgressText(technique(4, 2))).toBe('4 din 15 pentru aur');
  });

  it('cu toate nivelurile', () => {
    expect(nextTier(technique(20, 3))).toBeNull();
    expect(techniqueProgressText(technique(20, 3))).toBe('Toate nivelurile obținute');
  });
});

describe('rewardMessage', () => {
  it('Scenariul 1: puncte și insigne noi', () => {
    expect(rewardMessage({ points: 10, badges: [{ id: 1, name: 'Înăbușire – bronz' }] })).toBe('+10 puncte · Insignă nouă: Înăbușire – bronz');
    expect(
      rewardMessage({ points: 10, badges: [{ id: 1, name: 'Înăbușire – bronz' }, { id: 2, name: 'Sotare – bronz' }] }),
    ).toBe('+10 puncte · Insigne noi: Înăbușire – bronz, Sotare – bronz');
  });

  it('anunță urcarea în rang', () => {
    expect(rewardMessage({ points: 15, badges: [], rankUp: { rank: 'AJUTOR_DE_BUCATAR', label: 'Ajutor de bucătar' } })).toBe(
      '+15 puncte · Ai urcat la rangul Ajutor de bucătar!',
    );
  });

  it('spune de ce nu ai primit puncte', () => {
    expect(rewardMessage({ points: 0, noPointsReason: 'ALREADY_REWARDED', badges: [] })).toBe('Ai primit deja puncte pentru rețeta asta');
    expect(rewardMessage({ points: 0, noPointsReason: 'OWN_RECIPE', badges: [] })).toBe('Nu primești puncte pentru propria rețetă');
    expect(rewardMessage({ points: 0, noPointsReason: 'DAILY_LIMIT', badges: [{ id: 3, name: 'Coacere – bronz' }] })).toBe(
      'Ai atins limita de rețete punctate în 24 de ore · Insignă nouă: Coacere – bronz',
    );
  });
});

describe('usefulTipMessage', () => {
  const result = { pointsAwarded: 15, limitReached: false, alreadyMarked: false };

  it('Scenariul 2: Ioana primește +15', () => {
    expect(usefulTipMessage(result, 'Ioana', 3)).toBe('Sfatul a fost fixat pe rețetă. Ioana a primit +15 puncte');
  });

  it('la limită: fixat, fără puncte', () => {
    const limited = { ...result, pointsAwarded: 0, limitReached: true };
    expect(usefulTipMessage(limited, 'Ioana', 3)).toBe(
      'Sfatul a fost fixat, dar Ioana a atins limita de 3 sfaturi punctate de la tine luna asta',
    );
    expect(usefulTipMessage(limited, 'Ioana')).toBe('Sfatul a fost fixat, dar Ioana a atins limita de sfaturi punctate de la tine luna asta');
  });

  it('deja marcat', () => {
    expect(usefulTipMessage({ ...result, pointsAwarded: 0, alreadyMarked: true }, 'Ioana', 3)).toBe('Răspunsul era deja marcat ca sfat util');
  });
});
