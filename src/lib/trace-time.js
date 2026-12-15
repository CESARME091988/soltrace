// One time zone per investigation: UTC everywhere by default, with an optional
// local reading. Every time shown on the document carries its zone label, so
// two sections can never look hours apart without saying why.
export const ZONE_OPTIONS = [['utc', 'UTC'], ['local', 'Local']];

export const zoneLabel = zone => (zone === 'local' ? 'Local' : 'UTC');

const pad = value => String(value).padStart(2, '0');

// "2026-12-14" in the chosen zone.
export function dayKey(seconds, zone = 'utc') {
  if (!(seconds > 0)) return null;
  const date = new Date(seconds * 1000);
  if (zone === 'local') return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return date.toISOString().slice(0, 10);
}

// "2026-12-14 18:32 UTC" — the zone is always part of the text.
export function timeText(seconds, zone = 'utc') {
  if (!(seconds > 0)) return 'Time unavailable';
  const date = new Date(seconds * 1000);
  const stamp = zone === 'local'
    ? `${dayKey(seconds, zone)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    : date.toISOString().slice(0, 16).replace('T', ' ');
  return `${stamp} ${zoneLabel(zone)}`;
}

// "18:32 UTC" for a row that already shows its date beside it.
export function clockText(seconds, zone = 'utc') {
  if (!(seconds > 0)) return 'Time unavailable';
  const date = new Date(seconds * 1000);
  const hours = zone === 'local' ? date.getHours() : date.getUTCHours();
  const minutes = zone === 'local' ? date.getMinutes() : date.getUTCMinutes();
  return `${pad(hours)}:${pad(minutes)} ${zoneLabel(zone)}`;
}