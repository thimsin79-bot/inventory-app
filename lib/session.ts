/**
 * Browser-only sign-in flag for the /login screen.
 *
 * A successful `/login` stores a flag here, and `components/AuthGate.tsx`
 * (mounted in the `(app)` layout) redirects to `/login` when the flag is
 * missing. This is a UX entry gate, NOT a security boundary: the flag lives in
 * the user's own browser (they can clear or fake it), and the data is
 * reachable through the server actions regardless. The database knows nothing
 * about it.
 */

export const SESSION_STORAGE_KEY = 'inventory.signedIn'

export type Session = {
  name: string
}

export function readSession(): Session | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed.name === 'string' ? { name: parsed.name } : null
  } catch {
    return null
  }
}

export function writeSession(name: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ name }))
  } catch {
    // Storage can throw when disabled. Nothing to do: the gate will simply
    // send the user back to /login.
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Nothing sensible to do if storage refuses to drop the flag.
  }
}