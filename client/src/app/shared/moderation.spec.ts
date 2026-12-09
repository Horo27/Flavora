import { MODERATION_ACTION_LABELS } from './labels';
import { allowedActions, decisionFormError, splitLink } from './moderation';

describe('allowedActions', () => {
  it('conținutul se poate ascunde sau șterge, un profil nu', () => {
    expect(allowedActions('COOK_LOG')).toEqual(['KEEP', 'HIDE', 'DELETE', 'WARN_AUTHOR', 'SUSPEND_USER']);
    expect(allowedActions('USER')).toEqual(['KEEP', 'WARN_AUTHOR', 'SUSPEND_USER']);
  });

  it('dacă ținta nu mai există, raportarea se poate doar închide', () => {
    expect(allowedActions('COMMENT', false)).toEqual(['KEEP']);
  });

  it('fiecare acțiune are etichetă și explicație', () => {
    for (const a of allowedActions('RECIPE')) expect(MODERATION_ACTION_LABELS[a].label && MODERATION_ACTION_LABELS[a].hint).toBeTruthy();
  });
});

describe('decisionFormError', () => {
  it('cere decizia și o justificare de cel puțin 10 caractere', () => {
    expect(decisionFormError(null, 'Justificare lungă', null)).toBe('Alege decizia');
    expect(decisionFormError('HIDE', '   scurt   ', null)).toBe('Justificarea trebuie să aibă cel puțin 10 caractere');
    expect(decisionFormError('HIDE', 'E o reclamă.', null)).toBe('');
  });

  it('la suspendare cere între 1 și 30 de zile', () => {
    const j = 'Insultă alți utilizatori';
    expect(decisionFormError('SUSPEND_USER', j, null)).toBe('Alege pentru câte zile (1–30)');
    expect(decisionFormError('SUSPEND_USER', j, 0)).toBe('Alege pentru câte zile (1–30)');
    expect(decisionFormError('SUSPEND_USER', j, 31)).toBe('Alege pentru câte zile (1–30)');
    expect(decisionFormError('SUSPEND_USER', j, 2.5)).toBe('Alege pentru câte zile (1–30)');
    expect(decisionFormError('SUSPEND_USER', j, 7)).toBe('');
    expect(decisionFormError('KEEP', j, null)).toBe('');
  });
});

describe('splitLink', () => {
  it('desparte calea de parametri', () => {
    expect(splitLink('/recipes/r1?share=abc&tab=gatit')).toEqual({ path: '/recipes/r1', queryParams: { share: 'abc', tab: 'gatit' } });
    expect(splitLink('/u/mihai')).toEqual({ path: '/u/mihai', queryParams: {} });
  });
});
