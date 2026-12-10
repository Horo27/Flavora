import { timeAgo, unreadBadge } from './notifications';

describe('timeAgo', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const min = 60_000;

  it('minute și ore, cu acordul corect', () => {
    expect(timeAgo(ago(20_000), now)).toBe('acum');
    expect(timeAgo(ago(min), now)).toBe('acum un minut');
    expect(timeAgo(ago(5 * min), now)).toBe('acum 5 minute');
    expect(timeAgo(ago(20 * min), now)).toBe('acum 20 de minute');
    expect(timeAgo(ago(60 * min), now)).toBe('acum o oră');
    expect(timeAgo(ago(3 * 60 * min), now)).toBe('acum 3 ore');
    expect(timeAgo(ago(21 * 60 * min), now)).toBe('acum 21 de ore');
  });

  it('zile, apoi data', () => {
    expect(timeAgo(ago(25 * 60 * min), now)).toBe('ieri');
    expect(timeAgo(ago(3 * 24 * 60 * min), now)).toBe('acum 3 zile');
    expect(timeAgo('2026-11-02T12:00:00Z', now)).toBe('2 noiembrie 2026');
  });
});

describe('unreadBadge', () => {
  it('nimic la 0, „9+” peste 9', () => {
    expect(unreadBadge(0)).toBeNull();
    expect(unreadBadge(3)).toBe('3');
    expect(unreadBadge(10)).toBe('9+');
  });
});
