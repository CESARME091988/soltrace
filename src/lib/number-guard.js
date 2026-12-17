// What counts as a number in this app.
//
// `Number(null)` is 0, `Number('')` is 0, `Number('  ')` is 0 and `Number(true)`
// is 1, so coercing blindly turns "no price" into a priced leg worth nothing and
// "no date" into Unix zero. Null, undefined, blank strings, whitespace, booleans
// and malformed strings are absent. A real zero stays a real zero.
export const numeric = value => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.trim() !== '' && Number.isFinite(Number(value));
  return false;
};

// An optional figure: absent stays absent, so a caller can tell "unset" from
// "zero" instead of silently receiving a value it never supplied.
export const optionalNumber = value => (numeric(value) ? Number(value) : null);