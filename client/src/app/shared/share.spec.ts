import { recipeShareLink } from './share';

describe('recipeShareLink', () => {
  const origin = 'https://flavora.ro';

  it('rețetă publică: linkul simplu', () => {
    expect(recipeShareLink(origin, { id: 'r1', visibility: 'PUBLIC', status: 'VISIBLE' })).toBe('https://flavora.ro/recipes/r1');
  });

  it('„doar cu link”: token-ul autorului sau cel din linkul vizitatorului', () => {
    const recipe = { id: 'r1', visibility: 'UNLISTED', status: 'VISIBLE' } as const;
    expect(recipeShareLink(origin, { ...recipe, shareToken: 'abc' })).toBe('https://flavora.ro/recipes/r1?share=abc');
    expect(recipeShareLink(origin, recipe, 'xyz')).toBe('https://flavora.ro/recipes/r1?share=xyz');
    expect(recipeShareLink(origin, recipe)).toBeNull();
  });

  it('nimic de distribuit pentru rețetele private sau ascunse', () => {
    expect(recipeShareLink(origin, { id: 'r1', visibility: 'PRIVATE', status: 'VISIBLE', shareToken: null })).toBeNull();
    expect(recipeShareLink(origin, { id: 'r1', visibility: 'PUBLIC', status: 'HIDDEN' })).toBeNull();
  });
});
