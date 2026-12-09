import { describe, expect, it } from 'vitest';
import { startOfMonth } from './dates.js';

describe('startOfMonth (ora României)', () => {
  it('iarna (UTC+2): începutul lunii e la 22:00 UTC în ziua precedentă', () => {
    expect(startOfMonth(new Date('2026-12-15T10:00:00Z')).toISOString()).toBe('2026-11-30T22:00:00.000Z');
  });

  it('vara (UTC+3): începutul lunii e la 21:00 UTC în ziua precedentă', () => {
    expect(startOfMonth(new Date('2026-07-15T10:00:00Z')).toISOString()).toBe('2026-06-30T21:00:00.000Z');
  });

  it('pe 1 decembrie la 00:30 ora României e deja decembrie, deși în UTC e 30 noiembrie', () => {
    expect(startOfMonth(new Date('2026-11-30T22:30:00Z')).toISOString()).toBe('2026-11-30T22:00:00.000Z');
  });

  it('pe 30 noiembrie la 23:59 ora României e încă noiembrie', () => {
    expect(startOfMonth(new Date('2026-11-30T21:59:00Z')).toISOString()).toBe('2026-10-31T22:00:00.000Z');
  });

  it('luna în care se schimbă ora (martie: începe iarna, se termină vara)', () => {
    expect(startOfMonth(new Date('2026-03-31T12:00:00Z')).toISOString()).toBe('2026-02-28T22:00:00.000Z');
    expect(startOfMonth(new Date('2026-04-01T00:30:00Z')).toISOString()).toBe('2026-03-31T21:00:00.000Z');
  });
});
