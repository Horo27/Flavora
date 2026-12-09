import type { AuditEntry } from '../core/api/models';
import { auditSummary, canBeInfluencer, catalogFormError, suspensionFormError } from './admin';

const entry = (over: Partial<AuditEntry>): AuditEntry => ({
  id: 'a1',
  action: 'ROLE_CHANGED',
  actor: { id: 'u0', username: 'admin', displayName: 'Administrator Flavora' },
  targetType: 'User',
  targetId: 'u1',
  target: { title: 'Cristina', author: null, link: '/u/cristina' },
  metadata: null,
  createdAt: '2026-12-09T12:00:00Z',
  ...over,
});

describe('canBeInfluencer', () => {
  it('doar de la rangul Bucătar-șef', () => {
    expect(canBeInfluencer('BUCATAR_SEF')).toBe(true);
    expect(canBeInfluencer('SOUS_CHEF')).toBe(false);
    expect(canBeInfluencer('INCEPATOR')).toBe(false);
  });
});

describe('suspensionFormError', () => {
  it('cere 1–30 de zile și un motiv de cel puțin 10 caractere', () => {
    expect(suspensionFormError(null, 'Spam repetat')).toBe('Alege pentru câte zile (1–30)');
    expect(suspensionFormError(31, 'Spam repetat')).toBe('Alege pentru câte zile (1–30)');
    expect(suspensionFormError(3, '  spam  ')).toBe('Motivul trebuie să aibă cel puțin 10 caractere');
    expect(suspensionFormError(3, 'Spam repetat')).toBe('');
  });
});

describe('catalogFormError', () => {
  it('validează numele și câmpurile de conversie ca serverul', () => {
    expect(catalogFormError({ name: ' a ' })).toBe('Numele trebuie să aibă cel puțin 2 caractere');
    expect(catalogFormError({ name: '!!' })).toBe('Numele trebuie să conțină litere sau cifre');
    expect(catalogFormError({ name: 'Șuncă' })).toBe('');
    expect(catalogFormError({ name: 'Miere', gramsPerMl: 0 })).toBe('Densitatea (g/ml) trebuie să fie mai mare decât 0');
    expect(catalogFormError({ name: 'Miere', gramsPerMl: 12 })).toBe('Densitatea (g/ml) poate fi cel mult 10');
    expect(catalogFormError({ name: 'Ou', gramsPerPiece: 6000 })).toBe('Greutatea unei bucăți poate fi cel mult 5000');
    expect(catalogFormError({ name: 'Ou', gramsPerMl: null, gramsPerPiece: 55 })).toBe('');
  });
});

describe('auditSummary', () => {
  it('decizia de moderare: acțiunea, ținta și motivul', () => {
    const e = entry({
      action: 'MODERATION_DECISION',
      targetType: 'COOK_LOG',
      target: { title: 'Shakshuka', author: 'Mihai', link: '/recipes/r1?tab=gatit' },
      metadata: { decision: 'HIDE', justification: 'E o reclamă, nu o poză cu rețeta.' },
    });
    expect(auditSummary(e)).toEqual({
      title: 'Decizie de moderare: Ascunde',
      detail: '„Am gătit-o”: „Shakshuka” de Mihai. Motiv: E o reclamă, nu o poză cu rețeta.',
    });
  });

  it('rolul, suspendarea și ridicarea ei', () => {
    expect(auditSummary(entry({ metadata: { from: 'USER', to: 'INFLUENCER' } }))).toEqual({ title: 'Rol schimbat: Utilizator → Influencer', detail: 'Cristina' });
    expect(auditSummary(entry({ action: 'USER_SUSPENDED', metadata: { days: 1, reason: 'Spam repetat' } })).title).toBe('Cont suspendat pentru 1 zi');
    expect(auditSummary(entry({ action: 'USER_SUSPENDED', metadata: { days: 20, reason: 'Spam repetat' } })).title).toBe('Cont suspendat pentru 20 de zile');
    expect(auditSummary(entry({ action: 'USER_UNSUSPENDED', target: null })).detail).toBe('Cont necunoscut');
  });

  it('catalogul, cu acordul potrivit', () => {
    const catalog = (action: AuditEntry['action'], targetType: string, metadata: Record<string, unknown>) =>
      auditSummary(entry({ action, targetType, target: { title: String(metadata['name']), author: null, link: null }, metadata })).title;
    expect(catalog('CATALOG_CREATED', 'Category', { name: 'Băuturi' })).toBe('Categoria „Băuturi” a fost adăugată');
    expect(catalog('CATALOG_DELETED', 'Ingredient', { name: 'Tofu' })).toBe('Ingredientul „Tofu” a fost șters');
    expect(catalog('CATALOG_UPDATED', 'Technique', { name: 'Afumare la rece', previousName: 'Afumare' })).toBe('Tehnica „Afumare” a fost redenumită „Afumare la rece”');
    expect(catalog('CATALOG_UPDATED', 'Ingredient', { name: 'Miere', previousName: 'Miere' })).toBe('Ingredientul „Miere” a fost modificat');
  });

  it('ștergerea unui cont, doar cu cifre', () => {
    const e = entry({ action: 'ACCOUNT_DELETED', target: { title: 'Cont șters', author: null, link: null }, metadata: { recipesKept: 1, privateRecipesDeleted: 0 } });
    expect(auditSummary(e)).toEqual({ title: 'Un utilizator și-a șters contul', detail: '1 rețetă publică păstrată, 0 rețete private șterse' });
  });
});
