import { countText } from './labels';
import { equivalent, formatAmount, scaleQuantity } from './units';

const FLOUR = { gramsPerMl: 0.53, gramsPerPiece: null };
const SUGAR = { gramsPerMl: 0.85, gramsPerPiece: null };
const SALT = { gramsPerMl: 1.2, gramsPerPiece: null };
const WATER = { gramsPerMl: 1, gramsPerPiece: null };
const EGG = { gramsPerMl: null, gramsPerPiece: 55 };
const NO_DENSITY = { gramsPerMl: null, gramsPerPiece: null };

describe('scaleQuantity', () => {
  it('scalează proporțional cu porțiile', () => {
    expect(scaleQuantity(6, 4, 2)).toBe(3);
    expect(scaleQuantity(200, 4, 6)).toBe(300);
    expect(scaleQuantity(null, 4, 2)).toBeNull();
  });
});

describe('formatAmount', () => {
  it('Scenariul 1: Shakshuka de la 4 la 2 porții', () => {
    expect(formatAmount(scaleQuantity(6, 4, 2), 'PIECE')).toBe('3 buc.'); // ouă
    expect(formatAmount(scaleQuantity(1, 4, 2), 'PIECE')).toBe('½ buc.'); // ceapă
    expect(formatAmount(scaleQuantity(2, 4, 2), 'TBSP')).toBe('1 lingură'); // ulei de măsline
    expect(formatAmount(scaleQuantity(1, 4, 2), 'TSP')).toBe('½ linguriță'); // boia
    expect(formatAmount(scaleQuantity(100, 4, 2), 'G')).toBe('50 g'); // telemea
  });

  it('rotunjește bucățile la ½, fără să ajungă la 0', () => {
    expect(formatAmount(1.5, 'PIECE')).toBe('1½ buc.');
    expect(formatAmount(1.3, 'PIECE')).toBe('1½ buc.');
    expect(formatAmount(0.2, 'PIECE')).toBe('½ buc.');
  });

  it('folosește pluralul corect la unitățile uzuale', () => {
    expect(formatAmount(1, 'CUP')).toBe('1 cană');
    expect(formatAmount(2, 'CUP')).toBe('2 căni');
    expect(formatAmount(1, 'TBSP')).toBe('1 lingură');
    expect(formatAmount(2, 'TBSP')).toBe('2 linguri');
    expect(formatAmount(1, 'TSP')).toBe('1 linguriță');
    expect(formatAmount(2, 'TSP')).toBe('2 lingurițe');
    expect(formatAmount(1, 'GLASS')).toBe('1 pahar');
    expect(formatAmount(2, 'GLASS')).toBe('2 pahare');
    expect(formatAmount(20, 'TBSP')).toBe('20 de linguri');
  });

  it('rotunjește unitățile uzuale la ¼', () => {
    expect(formatAmount(0.5, 'CUP')).toBe('½ cană');
    expect(formatAmount(1.5, 'CUP')).toBe('1½ căni');
    expect(formatAmount(0.75, 'TSP')).toBe('¾ linguriță');
    expect(formatAmount(2 / 3, 'CUP')).toBe('¾ cană');
  });

  it('afișează g și ml cu precizia potrivită și trece la kg / l', () => {
    expect(formatAmount(7, 'G')).toBe('7 g');
    expect(formatAmount(3.5, 'G')).toBe('3,5 g');
    expect(formatAmount(66.7, 'G')).toBe('67 g');
    expect(formatAmount(333.3, 'G')).toBe('335 g');
    expect(formatAmount(1500, 'G')).toBe('1,5 kg');
    expect(formatAmount(997.6, 'G')).toBe('1 kg');
    expect(formatAmount(0.5, 'KG')).toBe('500 g');
    expect(formatAmount(0.25, 'L')).toBe('250 ml');
    expect(formatAmount(330, 'ML')).toBe('330 ml');
  });

  it('„după gust” și „vârf de cuțit” nu au cantitate', () => {
    expect(formatAmount(null, 'TO_TASTE')).toBe('după gust');
    expect(formatAmount(null, 'PINCH')).toBe('vârf de cuțit');
  });
});

describe('equivalent', () => {
  it('cană ↔ grame pentru făină (0,53 g/ml)', () => {
    expect(equivalent(1, 'CUP', FLOUR)).toBe('240 ml ≈ 125 g');
    expect(equivalent(1, 'TBSP', FLOUR)).toBe('15 ml ≈ 8 g');
    expect(equivalent(250, 'G', FLOUR)).toBe('≈ 2 căni');
    expect(equivalent(500, 'G', FLOUR)).toBe('≈ 4 căni');
    expect(equivalent(1, 'KG', FLOUR)).toBeNull(); // peste 1 l, cana nu mai ajută
  });

  it('alege lingura sau lingurița pentru cantitățile mici', () => {
    expect(equivalent(30, 'G', SUGAR)).toBe('≈ 2¼ linguri');
    expect(equivalent(5, 'G', SALT)).toBe('≈ ¾ linguriță');
  });

  it('dă doar volumul când ingredientul nu are densitate', () => {
    expect(equivalent(1, 'CUP', NO_DENSITY)).toBe('240 ml');
    expect(equivalent(2, 'TBSP', NO_DENSITY)).toBe('30 ml');
    expect(equivalent(100, 'G', NO_DENSITY)).toBeNull();
  });

  it('transformă ml în unități uzuale', () => {
    expect(equivalent(330, 'ML', WATER)).toBe('≈ 1½ căni');
    expect(equivalent(5, 'ML', WATER)).toBe('≈ 1 linguriță');
    expect(equivalent(3, 'L', WATER)).toBeNull();
  });

  it('dă greutatea bucăților', () => {
    expect(equivalent(6, 'PIECE', EGG)).toBe('≈ 330 g');
    expect(equivalent(scaleQuantity(6, 4, 2), 'PIECE', EGG)).toBe('≈ 165 g');
    expect(equivalent(1, 'PIECE', NO_DENSITY)).toBeNull();
  });

  it('nu are sens fără cantitate', () => {
    expect(equivalent(null, 'TO_TASTE', SALT)).toBeNull();
    expect(equivalent(null, 'PINCH', SALT)).toBeNull();
  });
});

describe('countText', () => {
  it('acordă numărul de porții', () => {
    expect(countText(1, 'porție', 'porții')).toBe('1 porție');
    expect(countText(4, 'porție', 'porții')).toBe('4 porții');
    expect(countText(20, 'porție', 'porții')).toBe('20 de porții');
    expect(countText(50, 'porție', 'porții')).toBe('50 de porții');
  });
});
