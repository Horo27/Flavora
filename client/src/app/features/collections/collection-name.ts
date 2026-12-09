/** Ca în server (collections/schemas.ts). */
export const COLLECTION_NAME_MAX = 60;

/** Mesajul de eroare pentru numele unei colecții, sau '' dacă e valid. */
export function collectionNameError(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Dă un nume colecției';
  if (trimmed.length > COLLECTION_NAME_MAX) return `Numele poate avea cel mult ${COLLECTION_NAME_MAX} de caractere`;
  return '';
}
