/** În română, numerele întregi terminate în 00 sau în 20–99 cer „de”: „20 de rețete”, „101 rețete” (ca în client, labels.ts). */
export function needsDe(n: number): boolean {
  if (!Number.isInteger(n) || n === 0) return false;
  const lastTwo = Math.abs(n) % 100;
  return lastTwo === 0 || lastTwo >= 20;
}

/** „1 rețetă”, „4 rețete”, „20 de rețete”. */
export function countText(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${needsDe(n) ? 'de ' : ''}${many}`;
}
