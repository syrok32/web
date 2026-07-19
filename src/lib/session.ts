// session.ts — access-token storage for the real backend.
// Kept separate from auth.tsx (React state) so the non-React http() client and
// the AuthProvider can both read/clear the token without a circular import.

const TOKEN_KEY = 'smip-token-v1'
/** Must stay in sync with auth.tsx STORAGE_KEY. */
const SESSION_KEY = 'smip-session-v1'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable (private mode / SSR) — ignore */
  }
}

/** Clear both the access token and the persisted session user. */
export function clearSession(): void {
  setToken(null)
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}
