import { REPORT_REASON_LABELS, REPORT_REASONS } from './labels';
import { REPORT_DETAILS_MAX, reportFormError } from './reports';

describe('reportFormError', () => {
  it('cere un motiv', () => {
    expect(reportFormError(null, '')).toBe('Alege motivul raportării');
    expect(reportFormError('SPAM', '')).toBe('');
  });

  it('la „Altceva” detaliile sunt obligatorii', () => {
    expect(reportFormError('OTHER', '   ')).toBe('Descrie problema');
    expect(reportFormError('OTHER', 'Pozele sunt copiate')).toBe('');
  });

  it(`detaliile au cel mult ${REPORT_DETAILS_MAX} de caractere`, () => {
    expect(reportFormError('ABUSE', 'a'.repeat(REPORT_DETAILS_MAX))).toBe('');
    expect(reportFormError('ABUSE', 'a'.repeat(REPORT_DETAILS_MAX + 1))).toBe('Detaliile pot avea cel mult 1000 de caractere');
  });
});

describe('motivele raportării', () => {
  it('apar în dialog de la cel mai grav, cu „Altceva” la final', () => {
    expect(REPORT_REASONS[0]).toBe('FOOD_SAFETY');
    expect(REPORT_REASONS.at(-1)).toBe('OTHER');
    expect(REPORT_REASONS.every((r) => REPORT_REASON_LABELS[r].label && REPORT_REASON_LABELS[r].hint)).toBe(true);
  });
});
