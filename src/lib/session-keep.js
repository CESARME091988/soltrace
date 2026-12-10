// "Keep me signed in" is a real session choice: kept, the platform token stays in
// local storage and the device stays signed in; unchecked, the token moves to
// session storage so closing the browser ends the session.
const SESSION_KEY = 'soltrace-session-token';
const PREFERENCE_KEY = 'soltrace-keep-signed-in';
const STORED_KEYS = ['base44_access_token', 'token'];

export function sessionToken() {
  if (typeof window === 'undefined') return null;
  try { return window.sessionStorage.getItem(SESSION_KEY); } catch { return null; }
}

export function keepSignedIn(token, keep) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERENCE_KEY, keep ? 'keep' : 'session');
    if (keep || !token) {
      window.sessionStorage.removeItem(SESSION_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_KEY, token);
    for (const key of STORED_KEYS) window.localStorage.removeItem(key);
  } catch { /* storage unavailable */ }
}

// Applies a saved "session only" choice to a token another sign-in path stored.
export function applySessionPreference() {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(PREFERENCE_KEY) !== 'session') return;
    const token = window.localStorage.getItem('base44_access_token') || window.localStorage.getItem('token');
    if (!token) return;
    window.sessionStorage.setItem(SESSION_KEY, token);
    for (const key of STORED_KEYS) window.localStorage.removeItem(key);
  } catch { /* storage unavailable */ }
}

export function clearSessionToken() {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(SESSION_KEY); } catch { /* storage unavailable */ }
}