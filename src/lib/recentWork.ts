export interface RecentWorkItem { label: string; path: string; ts: number; }
const KEY = 'recent_work';
export function recordRecentWork(label: string, path: string) {
  try {
    const existing: RecentWorkItem[] = JSON.parse(localStorage.getItem(KEY)||'[]');
    const filtered = existing.filter(i => i.path !== path);
    filtered.unshift({ label, path, ts: Date.now() });
    const trimmed = filtered.slice(0,5);
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {/* ignore */}
}
export function getRecentWork(): RecentWorkItem[] {
  try { return JSON.parse(localStorage.getItem(KEY)||'[]'); } catch { return []; }
}
