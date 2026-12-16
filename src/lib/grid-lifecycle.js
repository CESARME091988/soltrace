// Which introduction a run gets. A saved route is not the same thing as a
// reopened investigation: only a run that has read no pages yet is new, so the
// cinematic can never replay over finished results.
export const INTRO = { CINEMATIC: 'cinematic', RECONNECT: 'reconnect', NONE: 'none' };

export function introFor({ fresh, pages, busy }) {
  const read = pages ?? 0;
  // A run that is actually reading and already holds pages is a reconnection.
  if (busy && read > 0) return INTRO.RECONNECT;
  if (read > 0) return INTRO.NONE;
  return fresh ? INTRO.CINEMATIC : INTRO.NONE;
}