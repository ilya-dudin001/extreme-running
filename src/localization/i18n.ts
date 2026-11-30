import { STRINGS, type Lang } from './strings';
import { MISSION_STRINGS } from './missions.generated';

let current: Lang = 'ru';
const listeners = new Set<() => void>();

export function setLang(l: Lang): void {
  current = l;
  listeners.forEach((f) => f());
}
export function getLang(): Lang { return current; }
export function onLangChange(f: () => void): () => void { listeners.add(f); return () => listeners.delete(f); }

/** Translate a key with {param} substitution. Missing keys fall back to English, then the key itself. */
export function t(key: string, params?: Record<string, string | number>): string {
  let s = STRINGS[current][key] ?? MISSION_STRINGS[current][key] ?? STRINGS.en[key] ?? MISSION_STRINGS.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function hasKey(key: string): boolean {
  return key in STRINGS.en || key in MISSION_STRINGS.en;
}
