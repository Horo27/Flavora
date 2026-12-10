/**
 * Textele și linkurile notificărilor (U15), în afară de deciziile de moderare (moderation/messages.ts).
 * Linkurile sunt rute din client: ?tab= deschide tabul potrivit de pe pagina rețetei, iar /profil
 * duce la profilul propriu (rămâne valid și dacă utilizatorul își schimbă numele de utilizator).
 */
import type { Rank } from '../../generated/prisma/enums.js';
import { countText } from '../../lib/text.js';
import { RANKS } from '../gamification/rules.js';

/** Cât dintr-un comentariu sau dintr-o cerere apare în notificare. */
export const SNIPPET_MAX = 80;

export function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= SNIPPET_MAX ? flat : `${flat.slice(0, SNIPPET_MAX - 1).trimEnd()}…`;
}

export const links = {
  comments: (recipeId: string) => `/recipes/${recipeId}?tab=comentarii`,
  helpRequest: (recipeId: string, helpRequestId: string) => `/recipes/${recipeId}?tab=ajutor&cerere=${helpRequestId}`,
  progress: () => '/profil?tab=progres',
  recipe: (recipeId: string) => `/recipes/${recipeId}`,
  profile: (username: string) => `/u/${username}`,
};

export function commentMessage(actor: string, recipeTitle: string, text: string): string {
  return `${actor} a comentat la rețeta ta „${recipeTitle}”: „${snippet(text)}”`;
}

export function helpRequestMessage(actor: string, recipeTitle: string, description: string): string {
  return `${actor} cere ajutor la rețeta ta „${recipeTitle}”: „${snippet(description)}”`;
}

export function helpAnswerMessage(actor: string, recipeTitle: string, text: string): string {
  return `${actor} ți-a răspuns la cererea de ajutor de pe rețeta „${recipeTitle}”: „${snippet(text)}”`;
}

/** Peste limita lunară sfatul e fixat, dar fără puncte: atunci mesajul nu le pomenește. */
export function usefulTipMessage(recipeAuthor: string, recipeTitle: string, points: number): string {
  const reward = points ? ` Ai primit ${countText(points, 'punct', 'puncte')}.` : '';
  return `${recipeAuthor} a marcat răspunsul tău de pe rețeta „${recipeTitle}” ca sfat util; acum e fixat pe rețetă.${reward}`;
}

export function badgeMessage(badgeName: string): string {
  return `Ai primit insigna „${badgeName}”.`;
}

export function rankUpMessage(rank: Rank): string {
  const r = RANKS.find((x) => x.rank === rank)!;
  return `Ai ajuns la rangul ${r.label}! ${r.unlocks}.`;
}

export function followMessage(follower: string): string {
  return `${follower} te urmărește acum. Rețetele și „Am gătit-o”-urile tale îi apar în flux.`;
}

export function newRecipeMessage(author: string, recipeTitle: string): string {
  return `${author} a publicat o rețetă nouă: „${recipeTitle}”.`;
}
