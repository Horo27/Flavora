/** Fusul orar după care se socotesc limitele calendaristice (ex. „3 sfaturi utile pe lună”). */
export const APP_TIME_ZONE = 'Europe/Bucharest';

/** Diferența (ms) dintre ora locală din `timeZone` și UTC, la momentul `at`. */
function zoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * Momentul (UTC) în care a început luna calendaristică curentă, după ora din `timeZone`:
 * pe 1 decembrie la 00:30 ora României, luna curentă e decembrie, deși în UTC e încă 30 noiembrie.
 */
export function startOfMonth(now = new Date(), timeZone = APP_TIME_ZONE): Date {
  const local = new Date(now.getTime() + zoneOffsetMs(now, timeZone));
  const midnightAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
  // Ora de vară nu se schimbă niciodată pe 1 ale lunii la miezul nopții, deci offsetul de atunci e corect.
  return new Date(midnightAsUtc - zoneOffsetMs(new Date(midnightAsUtc), timeZone));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Începutul ferestrei glisante de 24 de ore folosite la limitele zilnice („Am gătit-o”, aprecieri):
 * nu ziua calendaristică, ca să nu poți strânge dublul limitei în jurul miezului nopții.
 */
export function last24Hours(now = new Date()): Date {
  return new Date(now.getTime() - DAY_MS);
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('ro-RO', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: APP_TIME_ZONE,
});

/** „12 decembrie 2026 la 14:30”, după ora României (ex. până când e suspendat un cont). */
export function formatDateTime(at: Date): string {
  return DATE_TIME_FORMAT.format(at);
}
