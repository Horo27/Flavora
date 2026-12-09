import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './errors';
import { cookedCountText, countText, formatMinutes, missingIngredientsText } from './labels';

describe('formatMinutes', () => {
  it('formatează minutele și orele', () => {
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(90)).toBe('1 h 30 min');
  });
});

describe('acordul cu numeralul', () => {
  it('„1 a gătit-o”, „2 au gătit-o”', () => {
    expect(cookedCountText(0)).toBe('0 au gătit-o');
    expect(cookedCountText(1)).toBe('1 a gătit-o');
    expect(cookedCountText(2)).toBe('2 au gătit-o');
  });

  it('„1 rețetă publică”, „3 rețete publice”, „20 de urmăritori”', () => {
    expect(countText(1, 'rețetă publică', 'rețete publice')).toBe('1 rețetă publică');
    expect(countText(3, 'rețetă publică', 'rețete publice')).toBe('3 rețete publice');
    expect(countText(20, 'urmăritor', 'urmăritori')).toBe('20 de urmăritori');
    expect(countText(0, 'urmăritor', 'urmăritori')).toBe('0 urmăritori');
  });
});

describe('missingIngredientsText', () => {
  const items = (...names: string[]) => names.map((name, id) => ({ id, name }));

  it('spune când ai tot, ce lipsește și câte lipsesc', () => {
    expect(missingIngredientsText({ missingCount: 0, missing: [] })).toBe('Ai toate ingredientele');
    expect(missingIngredientsText({ missingCount: 1, missing: items('ardei gras') })).toBe('Îți lipsește: ardei gras');
    expect(missingIngredientsText({ missingCount: 2, missing: items('ardei gras', 'usturoi') })).toBe(
      'Îți lipsesc 2: ardei gras, usturoi',
    );
  });

  it('scurtează listele lungi', () => {
    expect(missingIngredientsText({ missingCount: 6, missing: items('a', 'b', 'c', 'd', 'e', 'f') })).toBe(
      'Îți lipsesc 6: a, b, c, d și încă 2',
    );
  });
});

describe('apiErrorMessage', () => {
  it('preferă primul mesaj de validare', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { error: { code: 'VALIDATION_ERROR', message: 'Date invalide', details: { birthDate: ['Trebuie să ai cel puțin 16 ani'] } } },
    });
    expect(apiErrorMessage(err)).toBe('Trebuie să ai cel puțin 16 ani');
  });

  it('folosește mesajul erorii când nu există detalii', () => {
    const err = new HttpErrorResponse({ status: 401, error: { error: { code: 'UNAUTHORIZED', message: 'Parolă greșită' } } });
    expect(apiErrorMessage(err)).toBe('Parolă greșită');
  });

  it('semnalează serverul indisponibil', () => {
    expect(apiErrorMessage(new HttpErrorResponse({ status: 0 }))).toBe('Serverul nu răspunde. Verifică conexiunea.');
  });
});
