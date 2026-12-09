import type { User } from '../../generated/prisma/client.js';
import { RANKS } from '../gamification/rules.js';

const rankLabel = (rank: User['rank']) => RANKS.find((r) => r.rank === rank)?.label ?? rank;

/** Un cont, așa cum îl vede administratorul (A1). E-mailul apare doar aici. */
export function toAdminUser(u: User, now = new Date()) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    email: u.email,
    role: u.role,
    rank: u.rank,
    rankLabel: rankLabel(u.rank),
    points: u.points,
    /** null dacă nu e suspendat sau dacă suspendarea a expirat */
    suspendedUntil: u.suspendedUntil && u.suspendedUntil > now ? u.suspendedUntil : null,
    createdAt: u.createdAt,
  };
}
