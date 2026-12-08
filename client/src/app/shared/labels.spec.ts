import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './errors';
import { formatMinutes } from './labels';

describe('formatMinutes', () => {
  it('formatează minutele și orele', () => {
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(90)).toBe('1 h 30 min');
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
