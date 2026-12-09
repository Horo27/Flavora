import { COLLECTION_NAME_MAX, collectionNameError } from './collection-name';

describe('collectionNameError', () => {
  it('cere un nume care nu e doar spații', () => {
    expect(collectionNameError('')).toBe('Dă un nume colecției');
    expect(collectionNameError('   ')).toBe('Dă un nume colecției');
  });

  it(`acceptă cel mult ${COLLECTION_NAME_MAX} de caractere, fără spațiile de la capete`, () => {
    expect(collectionNameError('  Deserturi  ')).toBe('');
    expect(collectionNameError('a'.repeat(COLLECTION_NAME_MAX))).toBe('');
    expect(collectionNameError('a'.repeat(COLLECTION_NAME_MAX + 1))).toBe('Numele poate avea cel mult 60 de caractere');
  });
});
