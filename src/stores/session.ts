export interface Session {
  householdId: string;
  householdName: string;
  inviteCode: string;
  caregiverId: string;
  nickname: string;
}

const SESSION_KEY = "feedtime.session";
const BABY_KEY = "feedtime.currentBabyId";

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function loadCurrentBabyId(): string | null {
  try {
    return localStorage.getItem(BABY_KEY);
  } catch {
    return null;
  }
}

export function saveCurrentBabyId(id: string): void {
  localStorage.setItem(BABY_KEY, id);
}

export function clearCurrentBabyId(): void {
  localStorage.removeItem(BABY_KEY);
}
