import type { User } from '../../generated/prisma/client.js';
import { RANKS } from '../gamification/rules.js';

const rankLabel = (rank: User['rank']) => RANKS.find((r) => r.rank === rank)?.label ?? rank;

/** Ce vede utilizatorul despre propriul cont. Nu expunem niciodată passwordHash. */
export function toPrivateUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    role: u.role,
    rank: u.rank,
    rankLabel: rankLabel(u.rank),
    points: u.points,
    birthDate: u.birthDate.toISOString().slice(0, 10),
    suspendedUntil: u.suspendedUntil,
    createdAt: u.createdAt,
  };
}

/** Ce văd ceilalți despre un utilizator. */
export function toPublicUser(u: Pick<User, 'id' | 'username' | 'displayName' | 'avatarUrl' | 'rank'> & Partial<User>) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    rank: u.rank,
    rankLabel: rankLabel(u.rank),
    bio: u.bio ?? null,
    points: u.points ?? undefined,
  };
}

export const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  rank: true,
} as const;
