// The TRACE entity's behaviour.
//
// One table decides how the entity moves in each state, so the entity is the same
// identity on the homepage, the wallet setup screen, during capture, in the
// workspace and in the report, and a state means the same thing everywhere.
//
// A state only ever reflects something the application already knows: a capture
// that is running, an external wait, a pause, a finished run, a failure, a
// selection, an open dialogue. The table carries motion parameters, never data,
// and the geometry never encodes a wallet, a count or a finding.

export const ENTITY_STATES = {
  idle: { breath: 0.30, spin: 1.00, converge: 0.00, speed: 1.00, glow: 0.55, wave: 0.00, tone: 'mint' },
  attentive: { breath: 0.42, spin: 1.08, converge: 0.35, speed: 1.05, glow: 0.70, wave: 0.00, tone: 'mint' },
  listening: { breath: 0.30, spin: 0.92, converge: 0.30, speed: 0.90, glow: 0.85, wave: 0.30, tone: 'cyan' },
  processing: { breath: 0.18, spin: 1.60, converge: 0.55, speed: 1.55, glow: 0.80, wave: 0.00, tone: 'cyan' },
  discovery: { breath: 0.24, spin: 1.35, converge: 0.30, speed: 1.30, glow: 0.95, wave: 0.20, tone: 'violet' },
  explaining: { breath: 0.36, spin: 0.95, converge: 0.18, speed: 0.95, glow: 0.75, wave: 0.55, tone: 'cyan' },
  focusing: { breath: 0.26, spin: 1.05, converge: 0.62, speed: 1.05, glow: 0.85, wave: 0.00, tone: 'violet' },
  waiting: { breath: 0.14, spin: 0.55, converge: 0.10, speed: 0.55, glow: 0.45, wave: 0.00, tone: 'cyan' },
  paused: { breath: 0.00, spin: 0.30, converge: 0.05, speed: 0.30, glow: 0.30, wave: 0.00, tone: 'dim' },
  complete: { breath: 0.20, spin: 0.85, converge: 0.00, speed: 0.85, glow: 1.00, wave: 0.00, tone: 'mint' },
  error: { breath: 0.10, spin: 0.60, converge: 0.15, speed: 0.60, glow: 0.60, wave: 0.00, tone: 'amber' },
};

// The entity keeps its palette in every state; a state shifts the balance toward
// one of these rather than introducing a new colour language.
export const ENTITY_TONES = {
  mint: { hue: 166, alt: 181 },
  cyan: { hue: 190, alt: 205 },
  violet: { hue: 265, alt: 288 },
  amber: { hue: 38, alt: 24 },
  dim: { hue: 200, alt: 215 },
};

// Which state wins when several apply at once. A failure outranks everything,
// then a pause, then an external wait, then retrieval in progress. A completed
// run is only shown when nothing else is happening.
const PRECEDENCE = ['error', 'paused', 'waiting', 'processing', 'discovery', 'listening', 'focusing', 'explaining', 'complete', 'attentive'];

export function entityState(signals = {}) {
  for (const state of PRECEDENCE) if (signals[state]) return state;
  return 'idle';
}

export function entityMotion(state) {
  return ENTITY_STATES[state] ?? ENTITY_STATES.idle;
}

// The state a capture is in, from the facts the run already holds. `busy` is
// retrieval in progress, `wait` an external rate limit, `stopped` a pause the
// investigator made, `complete` a run that finished with its pages read.
export function stateFromRun({ error = false, stopped = false, wait = false, busy = false, complete = false } = {}) {
  return entityState({ error, paused: stopped && !busy, waiting: wait, processing: busy && !wait, complete: complete && !busy });
}

// With reduced motion the shape stays and the movement does not: no breathing,
// no orbit, no pulse. The glow keeps the state readable.
export const REDUCED_MOTION_STATE = { breath: 0, spin: 0, converge: 0, speed: 0, glow: 0.6, wave: 0, tone: 'mint' };